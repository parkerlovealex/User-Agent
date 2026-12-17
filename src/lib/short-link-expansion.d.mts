export const KNOWN_SHORT_LINK_HOSTS: ReadonlySet<string>;
export function isPublicIpAddress(address: string): boolean;
export type ShortLinkExpansion = {
  url: string | null;
  expanded: boolean;
  hops: number;
  notice: string | null;
};
export function expandKnownShortLink(
  value: unknown,
  options?: {
    resolveHost?: (
      hostname: string,
      options?: { all?: boolean; verbatim?: boolean },
    ) => Promise<Array<{ address: string; family: number }>>;
    requestHop?: (
      url: URL,
      address: string,
      timeoutMs: number,
    ) => Promise<{ status: number; location: string | null }>;
    maxHops?: number;
    timeoutMs?: number;
  },
): Promise<ShortLinkExpansion>;
