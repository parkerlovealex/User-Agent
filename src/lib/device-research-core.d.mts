import type { ResearchSourceKey } from "./device-research-adapters.mjs";

export type SignalValue = { value: unknown; count: number };
export type SignalObservationSet = {
  cpu?: SignalValue[];
  gpu?: SignalValue[];
  ram?: SignalValue[];
  screen?: SignalValue[];
};
export type SignalComparison = {
  comparisons: Record<
    string,
    {
      state: "match" | "ambiguous" | "conflict";
      observed: unknown;
      observation_count: number;
      catalog_value: unknown;
      catalog_grade: string;
      source_url: string | null;
      caveat: string;
    }
  >;
  compared_signal_count: number;
  compatible_count: number;
  ambiguous_count: number;
  conflict_count: number;
  confidence: number;
  status: "needs_review" | "corroborated" | "insufficient";
  candidate_only: boolean;
  model_match_suggested: false;
};
export function exactModelCodeMatch(text: string, modelCode: string): boolean;
export function isAllowedResearchUrl(
  input: string,
  sourceKey?: ResearchSourceKey,
): boolean;
export function researchCacheKey(
  modelCode: string,
  sourceKey: string,
  sourceVersion: string,
): string;
export function retryDelaySeconds(attempt: number, retryAfterSeconds?: number): number;
export function parseRetryAfter(value: string | null, nowMs?: number): number;
export function extractDeviceFacts(
  title: string,
  wikitext: string,
  modelCode: string,
): {
  matched: boolean;
  fields: Record<string, unknown>;
  notes: Record<string, string>;
  sourceTitle: string | null;
};
export function compareDeviceSignals(
  catalog: Record<string, unknown>,
  observed: SignalObservationSet,
): SignalComparison;
export function validateCandidateValue(
  field: string,
  value: unknown,
): { ok: boolean; value: unknown };
export function sourceRequestRetryable(status: number): boolean;

export type ResearchSourceAvailability =
  "active" | "paused" | "blocked" | "error" | "missing";

export interface ResearchSourceState {
  source_key: string;
  availability: ResearchSourceAvailability;
}

export function allResearchSourcesPermanentlyBlocked(
  sourceStates: readonly ResearchSourceState[],
  expectedSourceKeys: readonly string[],
): boolean;
