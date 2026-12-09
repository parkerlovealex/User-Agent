import type { IpIntelligence } from "./collection-types";
import type { DnsType } from "./tool-input";

export type DnsAnswer = { name: string; type: number; ttl: number; data: string };
export type DnsResult = {
  kind: "dns";
  target: string;
  recordType: DnsType;
  status: number;
  truncated: boolean;
  authenticated: boolean;
  answers: DnsAnswer[];
};
export type IpResult = {
  kind: "ip";
  target: string;
  intelligence: IpIntelligence;
  ptr: string[] | null;
};
export type ToolResult = DnsResult | IpResult;
