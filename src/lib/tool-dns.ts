import type { DnsAnswer, DnsResult } from "./tool-results";
import type { DnsType } from "./tool-input";
import { reverseName } from "./tool-input";

function decodeAnswer(value: unknown): DnsAnswer {
  if (
    typeof value !== "object" ||
    value === null ||
    !("name" in value) ||
    !("type" in value) ||
    !("TTL" in value) ||
    !("data" in value)
  ) {
    throw new Error("Invalid DNS response.");
  }
  if (
    typeof value.name !== "string" ||
    typeof value.data !== "string" ||
    typeof value.type !== "number" ||
    typeof value.TTL !== "number" ||
    !Number.isInteger(value.type) ||
    !Number.isInteger(value.TTL) ||
    value.TTL < 0
  ) {
    throw new Error("Invalid DNS answer.");
  }
  return { name: value.name, type: value.type, ttl: value.TTL, data: value.data };
}

export function decodeDnsResult(
  value: unknown,
  target: string,
  recordType: DnsType,
): DnsResult {
  if (
    typeof value !== "object" ||
    value === null ||
    !("Status" in value) ||
    typeof value.Status !== "number" ||
    !Number.isInteger(value.Status) ||
    value.Status < 0 ||
    value.Status > 65535
  ) {
    throw new Error("Invalid DNS response.");
  }
  const rawAnswers = "Answer" in value ? value.Answer : [];
  if (!Array.isArray(rawAnswers)) throw new Error("Invalid DNS answers.");
  const answers = rawAnswers.slice(0, 100).map(decodeAnswer);
  return {
    kind: "dns",
    target,
    recordType,
    status: value.Status,
    truncated: ("TC" in value && value.TC === true) || rawAnswers.length > 100,
    authenticated: "AD" in value && value.AD === true,
    answers,
  };
}

export async function readBoundedJson(
  response: Request | Response,
  limit: number,
): Promise<unknown> {
  const reader = response.body?.getReader();
  if (!reader) throw new Error("Empty response.");
  const decoder = new TextDecoder();
  let text = "";
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw new Error("Response too large.");
    }
    text += decoder.decode(value, { stream: true });
  }
  return JSON.parse(text + decoder.decode()) as unknown;
}

export async function lookupDns(
  target: string,
  recordType: DnsType,
): Promise<DnsResult> {
  const name = recordType === "PTR" ? reverseName(target) : target;
  if (!name) throw new Error("Invalid reverse address.");
  const url = new URL("https://cloudflare-dns.com/dns-query");
  url.searchParams.set("name", name);
  url.searchParams.set("type", recordType);
  const response = await fetch(url, {
    headers: { Accept: "application/dns-json" },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(3000),
  });
  if (!response.ok) throw new Error("DNS resolver unavailable.");
  return decodeDnsResult(await readBoundedJson(response, 65536), target, recordType);
}
