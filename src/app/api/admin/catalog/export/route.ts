import { getAdminSessionFromRequest } from "@/lib/admin-auth";
import { issue } from "@/lib/http";
import { logApiError } from "@/lib/diagnostics";
import {
  catalogFieldsForSection,
  exportDeviceCatalogBatch,
  validCatalogModelCode,
  validCatalogSection,
} from "@/lib/device-catalog";
import {
  catalogDataFields,
  type CatalogSectionKey,
} from "@/lib/device-catalog-fields";
import { protectCsvValue } from "@/lib/admin-csv";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

type CatalogRow = Record<string, unknown> & {
  model_code: string;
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
  completeness_score: number;
  missing_fields: string[];
  active_capture_sessions: number;
  strict_bound_sessions: number;
};

function safeUrl(value: string | null | undefined) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

function sectionObject(record: CatalogRow, section: string) {
  const fields =
    section === "proof"
      ? []
      : section === "all"
        ? catalogDataFields
        : catalogFieldsForSection(section as CatalogSectionKey);
  const fieldValues = Object.fromEntries(
    fields.map((field) => {
      const evidence = record.field_evidence?.[field] ?? {};
      return [
        field,
        {
          value: record[field] ?? null,
          source_url: safeUrl(evidence.source_url),
          source_date: evidence.source_date ?? null,
          evidence_grade:
            record.evidence_grade_per_field?.[field] ??
            evidence.grade ??
            "empty",
          note: evidence.note ?? null,
        },
      ];
    }),
  );
  const proofFields =
    section === "all" || section === "proof" ? catalogDataFields : fields;
  const proof = {
    source_url_and_date_per_field: Object.fromEntries(
      proofFields.map((field) => {
        const evidence = record.field_evidence?.[field] ?? {};
        return [
          field,
          {
            source_url: safeUrl(evidence.source_url),
            source_date: evidence.source_date ?? null,
            note: evidence.note ?? null,
          },
        ];
      }),
    ),
    evidence_grade_per_field: Object.fromEntries(
      proofFields.map((field) => [
        field,
        record.evidence_grade_per_field?.[field] ?? "empty",
      ]),
    ),
    capture_session_binding: {
      ...record.capture_session_binding,
      active_capture_sessions: record.active_capture_sessions,
      strict_bound_sessions: record.strict_bound_sessions,
      raw_session_ids_exported: false,
    },
  };
  return {
    model_code: record.model_code,
    section,
    completeness_score: record.completeness_score,
    missing_fields: record.missing_fields,
    fields: section === "proof" ? {} : fieldValues,
    proof,
  };
}

function csvRows(record: CatalogRow, section: string) {
  const fields =
    section === "proof" || section === "all"
      ? catalogDataFields
      : catalogFieldsForSection(section as CatalogSectionKey);
  const rows = fields.map((field) => {
    const evidence = record.field_evidence?.[field] ?? {};
    const value = section === "proof" ? "" : record[field] ?? null;
    return [
      record.model_code,
      section,
      field,
      value === null || value === undefined
        ? ""
        : typeof value === "object"
          ? JSON.stringify(value)
          : String(value),
      safeUrl(evidence.source_url) ?? "",
      evidence.source_date ?? "",
      record.evidence_grade_per_field?.[field] ?? evidence.grade ?? "empty",
      String(record.completeness_score),
      String(record.active_capture_sessions),
      String(record.strict_bound_sessions),
    ];
  });
  if (section === "proof" || section === "all") {
    rows.push([
      record.model_code,
      "proof",
      "capture_session_binding",
      JSON.stringify({
        ...record.capture_session_binding,
        active_capture_sessions: record.active_capture_sessions,
        strict_bound_sessions: record.strict_bound_sessions,
        raw_session_ids_exported: false,
      }),
      "",
      "",
      record.strict_bound_sessions > 0 ? "verified" : "empty",
      String(record.completeness_score),
      String(record.active_capture_sessions),
      String(record.strict_bound_sessions),
    ]);
  }
  return rows;
}

const csvHeader = [
  "model_code",
  "section",
  "field",
  "value",
  "source_url",
  "source_date",
  "evidence_grade",
  "completeness_score",
  "active_capture_sessions",
  "strict_bound_sessions",
];

export async function GET(request: Request) {
  if (!(await getAdminSessionFromRequest(request)))
    return issue("Authentication required.", 401);
  const params = new URL(request.url).searchParams;
  const format = params.get("format") ?? "json";
  const section = params.get("section") ?? "all";
  const modelCode = params.get("modelCode") ?? undefined;
  if (format !== "json" && format !== "csv")
    return issue("Choose JSON or CSV.", 400);
  if (section !== "all" && !validCatalogSection(section))
    return issue("Choose a valid catalog section.", 400);
  if (modelCode && !validCatalogModelCode(modelCode))
    return issue("Invalid model code.", 400);

  try {
    const filename = `smartlink-device-catalog-${section}.${format}`;
    let batch = await exportDeviceCatalogBatch(undefined, modelCode);
    let started = false;
    let finished = false;
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      async pull(controller) {
        if (finished) {
          controller.close();
          return;
        }
        let chunk =
          started
            ? ""
            : format === "csv"
              ? "\ufeff" + csvHeader.map(protectCsvValue).join(",") + "\r\n"
              : "[";
        for (const record of batch as CatalogRow[]) {
          if (format === "csv") {
            chunk += csvRows(record, section)
              .map((row) => row.map((value) => protectCsvValue(value)).join(","))
              .join("\r\n") + "\r\n";
          } else {
            chunk +=
              (started ? "," : "") +
              JSON.stringify(sectionObject(record, section));
          }
          started = true;
        }
        const last = batch.at(-1);
        if (batch.length < 250 || !last) {
          if (format === "json") chunk += "]";
          finished = true;
        }
        controller.enqueue(encoder.encode(chunk));
        if (!finished && last)
          batch = await exportDeviceCatalogBatch(
            String((last as CatalogRow).model_code),
            modelCode,
          );
      },
    });
    return new Response(stream, {
      headers: {
        "Content-Type":
          format === "csv"
            ? "text/csv; charset=utf-8"
            : "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    logApiError("admin.catalog.export", error);
    return issue("Device catalog export is temporarily unavailable.", 503);
  }
}
