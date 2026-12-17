import "server-only";
import { getDatabase } from "./database";
import {
  catalogDataFields,
  catalogSections,
  catalogSectionKeys,
  type CatalogSectionKey,
} from "./device-catalog-fields";

export const catalogPageSize = 50;
export const catalogExportBatchSize = 250;

export function validCatalogModelCode(value: string) {
  return /^[A-Za-z0-9][A-Za-z0-9._-]{1,39}$/.test(value);
}

export function normalizeCatalogSearch(value: string | null | undefined) {
  const q = (value ?? "").trim();
  if (q.length > 80 || /[\p{Cc}\p{Cs}]/u.test(q))
    throw new Error("Check the model-code search.");
  return q;
}

const catalogProjection = `
  c.*,
  (SELECT count(*)::int FROM device_catalog_capture_bindings b
    WHERE b.model_code=c.model_code) AS active_capture_sessions,
  (SELECT count(*)::int FROM device_catalog_capture_bindings b
    WHERE b.model_code=c.model_code AND b.has_fingerprint) AS strict_bound_sessions
`;

export async function listDeviceCatalog(q: string, page: number) {
  const sql = getDatabase();
  const pattern = q ? `%${q.toLowerCase()}%` : "";
  const [counts, rows] = await sql.transaction(
    [
      sql.query(
        `SELECT count(*)::int AS total FROM device_catalog
         WHERE $1::text='' OR
           lower(concat_ws(' ',model_code,brand,device_name,codename)) LIKE $2::text`,
        [q, pattern],
      ),
      sql.query(
        `SELECT ${catalogProjection} FROM device_catalog c
         WHERE $1::text='' OR
           lower(concat_ws(' ',c.model_code,c.brand,c.device_name,c.codename)) LIKE $2::text
         ORDER BY c.last_seen_at DESC,c.model_code
         LIMIT ${catalogPageSize} OFFSET $3::integer`,
        [q, pattern, (page - 1) * catalogPageSize],
      ),
    ],
    { isolationLevel: "RepeatableRead", readOnly: true },
  );
  return { total: Number(counts[0].total), devices: rows as CatalogRecord[] };
}

export async function getDeviceCatalog(modelCode: string) {
  const rows = (await getDatabase().query(
    `SELECT ${catalogProjection} FROM device_catalog c WHERE c.model_code=$1::varchar(40)`,
    [modelCode.toUpperCase()],
  )) as CatalogRecord[];
  return rows[0] ?? null;
}

export async function exportDeviceCatalogBatch(
  cursor?: string,
  modelCode?: string,
) {
  const rows = (await getDatabase().query(
    `SELECT ${catalogProjection} FROM device_catalog c
     WHERE ($1::varchar(40) IS NULL OR c.model_code>$1::varchar(40))
       AND ($2::varchar(40) IS NULL OR c.model_code=$2::varchar(40))
     ORDER BY c.model_code LIMIT ${catalogExportBatchSize}`,
    [cursor ?? null, modelCode?.toUpperCase() ?? null],
  )) as CatalogRecord[];
  return rows;
}

export function catalogFieldsForSection(section: CatalogSectionKey) {
  if (section === "proof") return [...catalogDataFields];
  const found = catalogSections.find((item) => item.key === section);
  return found ? found.fields.map((field) => field[0]) : [];
}

export function validCatalogSection(value: string): value is CatalogSectionKey {
  return (catalogSectionKeys as readonly string[]).includes(value);
}

export type CatalogRecord = Record<string, unknown> & {
  model_code: string;
  brand: string | null;
  device_name: string | null;
  codename: string | null;
  release_date: string | Date | null;
  markets_regions: string[] | null;
  chipset: string | null;
  cpu_cores: number | null;
  gpu: string | null;
  ram_options: unknown;
  storage_options: unknown;
  screen_resolution_px: unknown;
  ppi: number | null;
  dpr: number | null;
  logical_dpi: number | null;
  android_versions_supported: unknown;
  build_ids_per_version: unknown;
  firmware_pda_version: string | null;
  security_patch_level: string | Date | null;
  security_patch_month: string | null;
  sku_csc_region_code: string | null;
  chrome_version_pairing: unknown;
  webview_version: string | null;
  client_hints: unknown;
  app_token_format: string | null;
  app_version_build_pairing: unknown;
  vendor_chipset_token: string | null;
  webview_marker_by_app: unknown;
  field_evidence: Record<
    string,
    {
      source_url?: string | null;
      source_date?: string | null;
      grade?: string;
      note?: string | null;
    }
  >;
  evidence_grade_per_field: Record<string, string>;
  capture_session_binding: Record<string, unknown>;
  model_suffix: string | null;
  completeness_score: number;
  missing_fields: string[];
  lookup_status: string;
  observation_count: number;
  first_seen_at: string | Date;
  last_seen_at: string | Date;
  active_capture_sessions: number;
  strict_bound_sessions: number;
};
