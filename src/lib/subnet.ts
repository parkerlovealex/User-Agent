export type ParsedAddress = { version: 4 | 6; value: bigint };

function parseV4(input: string): bigint | null {
  const parts = input.split(".");
  if (parts.length !== 4) return null;
  let value = 0n;
  for (const part of parts) {
    if (!/^(0|[1-9]\d{0,2})$/.test(part) || Number(part) > 255) return null;
    value = (value << 8n) | BigInt(part);
  }
  return value;
}

function expandV6(input: string): string[] | null {
  if (input.includes(".")) {
    const colon = input.lastIndexOf(":");
    if (colon < 0) return null;
    const tail = parseV4(input.slice(colon + 1));
    if (tail === null) return null;
    input = `${input.slice(0, colon + 1)}${(tail >> 16n).toString(16)}:${(tail & 65535n).toString(16)}`;
  }
  const halves = input.split("::");
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(":") : [];
  const right = halves[1] ? halves[1].split(":") : [];
  const missing = 8 - left.length - right.length;
  if (halves.length === 1 ? missing !== 0 : missing < 1) return null;
  const groups = [...left, ...Array<string>(missing).fill("0"), ...right];
  return groups.every((part) => /^[0-9a-f]{1,4}$/i.test(part)) ? groups : null;
}

export function parseAddress(input: string): ParsedAddress | null {
  if (!input || input.length > 45 || input !== input.trim()) return null;
  if (!input.includes(":")) {
    const value = parseV4(input);
    return value === null ? null : { version: 4, value };
  }
  const groups = expandV6(input);
  if (!groups) return null;
  const value = groups.reduce((sum, group) => (sum << 16n) | BigInt(`0x${group}`), 0n);
  return { version: 6, value };
}

export function formatAddress(value: bigint, version: 4 | 6): string {
  if (version === 4) {
    return [24n, 16n, 8n, 0n].map((shift) => String((value >> shift) & 255n)).join(".");
  }
  const groups = Array.from({ length: 8 }, (_, i) =>
    ((value >> BigInt((7 - i) * 16)) & 65535n).toString(16),
  );
  let bestStart = 0;
  let bestLength = 1;
  for (let i = 0; i < groups.length; i++) {
    if (groups[i] !== "0") continue;
    let end = i;
    while (groups[end] === "0") end++;
    if (end - i > bestLength) {
      bestStart = i;
      bestLength = end - i;
    }
    i = end - 1;
  }
  return bestLength > 1
    ? `${groups.slice(0, bestStart).join(":")}::${groups.slice(bestStart + bestLength).join(":")}`
    : groups.join(":");
}

export function calculateSubnet(input: string) {
  const parts = input.trim().split("/");
  if (parts.length !== 2 || !parts[0] || !parts[1] || !/^\d{1,3}$/.test(parts[1])) {
    return null;
  }
  const address = parseAddress(parts[0]);
  if (!address) return null;
  const bits = address.version === 4 ? 32 : 128;
  const prefix = Number(parts[1]);
  if (prefix > bits) return null;
  const count = 1n << BigInt(bits - prefix);
  const first = (address.value / count) * count;
  const last = first + count - 1n;
  const conventional = address.version === 4 && prefix < 31;
  const format = (value: bigint) => formatAddress(value, address.version);
  return {
    version: address.version,
    network: `${format(first)}/${prefix}`,
    first: format(first),
    last: format(last),
    total: count.toString(),
    mask: address.version === 4 ? format((1n << 32n) - count) : null,
    broadcast: conventional ? format(last) : null,
    firstUsable:
      address.version === 4 ? format(first + (conventional ? 1n : 0n)) : null,
    lastUsable: address.version === 4 ? format(last - (conventional ? 1n : 0n)) : null,
    usable:
      address.version === 4 ? (count - (conventional ? 2n : 0n)).toString() : null,
  };
}
