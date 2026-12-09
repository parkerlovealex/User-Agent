import { NextResponse, type NextRequest } from "next/server";
import { getDatabase } from "@/lib/database";
import { getIpIntelligence } from "@/lib/ip-intelligence";
import { allowToolLookup } from "@/lib/rate-limit";
import {
  CONSENT_COOKIE_NAME,
  CONSENT_SIGNATURE_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  getClientIp,
  hasValidConsent,
  isPublicIp,
  isSameOrigin,
} from "@/lib/request-security";
import { lookupDns, readBoundedJson } from "@/lib/tool-dns";
import { parseToolLookup, type ToolLookup } from "@/lib/tool-input";
import type { ToolResult } from "@/lib/tool-results";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 10;

function respond(body: object, status: number) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

async function readInput(request: NextRequest): Promise<ToolLookup | null> {
  try {
    if (Number(request.headers.get("content-length") ?? 0) > 1024) return null;
    return parseToolLookup(await readBoundedJson(request, 1024));
  } catch {
    return null;
  }
}

async function runLookup(input: ToolLookup): Promise<ToolResult> {
  if (input.kind === "dns") return lookupDns(input.target, input.recordType);
  const sql = getDatabase();
  const [intelligence, ptr] = await Promise.all([
    getIpIntelligence(sql, input.target, new Headers()),
    lookupDns(input.target, "PTR")
      .then((result) =>
        result.status === 0 && !result.truncated
          ? result.answers
              .filter((answer) => answer.type === 12)
              .map((answer) => answer.data)
          : result.status === 3
            ? []
            : null,
      )
      .catch(() => null),
  ]);
  return { kind: "ip", target: input.target, intelligence, ptr };
}

export async function POST(request: NextRequest) {
  if (
    !hasValidConsent(
      request.cookies.get(CONSENT_COOKIE_NAME)?.value,
      request.cookies.get(CONSENT_SIGNATURE_COOKIE_NAME)?.value,
      request.cookies.get(SESSION_COOKIE_NAME)?.value,
    )
  )
    return respond({ error: "Consent is required before lookup." }, 403);
  if (!isSameOrigin(request))
    return respond({ error: "Request origin rejected." }, 403);
  if (
    request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !==
    "application/json"
  )
    return respond({ error: "JSON content type is required." }, 415);
  const input = await readInput(request);
  if (!input)
    return respond({ error: "Enter a valid IP address or public DNS name." }, 400);
  if ((input.kind === "ip" || input.recordType === "PTR") && !isPublicIp(input.target))
    return respond(
      { error: "Only public IP addresses can be looked up remotely." },
      400,
    );
  try {
    if (!(await allowToolLookup(getDatabase(), getClientIp(request.headers))))
      return respond({ error: "Lookup limit reached. Please retry later." }, 429);
    return respond(await runLookup(input), 200);
  } catch {
    return respond(
      { error: "Lookup service is unavailable. Please retry later." },
      503,
    );
  }
}
