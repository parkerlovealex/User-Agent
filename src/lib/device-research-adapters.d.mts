export type ResearchSourceKey =
  "wikipedia_en" | "wikidata_wdqs" | "gsmarena" | "techapi";

export interface ExtractedResearchFacts {
  matched: boolean;
  fields: Record<string, unknown>;
  notes: Record<string, string>;
  sourceTitle: string | null;
}

export interface ExtractedWikidataFacts extends ExtractedResearchFacts {
  sourceDate: string | null;
  entityId: string | null;
  gsmarenaId: string | null;
}

/** Matches a model code as a complete token, not as a substring. */
export function exactModelCodeMatch(text: string, modelCode: string): boolean;

/**
 * Checks an HTTPS URL against the fixed host/path policy for one research source.
 * When sourceKey is omitted, checks whether the URL belongs to any supported source.
 */
export function isAllowedResearchUrl(
  input: string,
  sourceKey?: ResearchSourceKey,
): boolean;

/** Extracts GSMArena candidate facts only after an exact model-code match. */
export function extractGsmaFacts(
  html: string,
  modelCode: string,
): ExtractedResearchFacts;

/** Builds the fixed Wikidata Query Service query for an exact model number. */
export function buildWikidataQuery(modelCode: string): string;

/** Parses a Wikidata SPARQL JSON response; untrusted payloads are validated at runtime. */
export function extractWikidataFacts(
  modelCode: string,
  payload: unknown,
): ExtractedWikidataFacts;

export function techApiCollectionUrl(
  collection: "smartphones" | "socs" | "gpus" | "device-catalog",
): string;
export function isAllowedTechApiUrl(input: string): boolean;
export function isTechApiSearchPayload(payload: unknown): boolean;
export function extractTechApiExactFacts(
  modelCode: string,
  smartphonePayload: unknown,
  socPayload?: unknown,
  gpuPayload?: unknown,
  deviceCatalogPayload?: unknown,
): {
  matched: boolean;
  ambiguous: boolean;
  fields: Record<string, unknown>;
  notes: Record<string, string>;
  sourceTitle: string | null;
  sourceDate: string | null;
  sourceUrl?: string;
};

export function isAllowedTechApiSourceUrl(input: string): boolean;
