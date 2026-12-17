import { getAdminSessionFromRequest } from "@/lib/admin-auth";
import { recordFilter } from "@/lib/admin-filters";
import { exportBatch, type DeviceRecord } from "@/lib/admin-data";
import { fieldNames } from "@/lib/device-fields";
import { protectCsvValue } from "@/lib/admin-csv";
import { issue } from "@/lib/http";
import { logApiError } from "@/lib/diagnostics";
export const dynamic = "force-dynamic";
export const maxDuration = 300;
const columns: (keyof DeviceRecord)[] = [
  "id",
  "click_reference",
  "smartlink_id",
  "smartlink_name",
  "smartlink_source",
  "clicked_at",
  "consent_status",
  "consented_at",
  "collected_at",
  "user_agent",
  "notice_revision",
  "consent_notice",
  "fingerprint_hash",
  "fingerprint_version",
  "fingerprint_v2_version",
  "fingerprint_v2_available",
  "fingerprint_v2_duplicate_candidate",
  "fingerprint_v2_match_count",
  "fingerprint_v2_signal_count",
  "duplicate_device",
  "trust_score",
  "trust_score_version",
  "trust_evidence_categories",
  "risk_level",
  "positive_reasons",
  "negative_reasons",
  "risk_explanation",
  "ip_address",
  "raw_payload",
  "normalized_signals",
  ...fieldNames,
  "client_hints",
  "detection_sources",
  "detection_confidence",
  "availability",
  "advanced_signals",
  "deep_ua_signals",
  "vercel_metadata",
  "visitor_cookie_grouped",
  "request_metadata",
  "expires_at",
];
function csvRow(row: DeviceRecord) {
  return columns
    .map((key) => {
      const v = row[key];
      if (
        v === null ||
        typeof v === "string" ||
        typeof v === "number" ||
        typeof v === "boolean"
      ) {
        return protectCsvValue(v);
      }
      if (v instanceof Date) return protectCsvValue(v.toISOString());
      if (v === undefined) return protectCsvValue(null);
      return protectCsvValue(JSON.stringify(v) ?? null);
    })
    .join(",");
}
export async function GET(request: Request) {
  if (!(await getAdminSessionFromRequest(request)))
    return issue("Authentication required.", 401);
  const params = new URL(request.url).searchParams,
    format = params.get("format") ?? "csv";
  if (format !== "csv" && format !== "json") return issue("Choose CSV or JSON.", 400);
  let filter;
  try {
    filter = recordFilter(params);
  } catch (error) {
    return issue((error as Error).message, 400);
  }
  const selection = filter,
    csv = format === "csv";
  try {
    let batch = await exportBatch(selection),
      started = false,
      finished = false;
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      async pull(controller) {
        if (finished) {
          controller.close();
          return;
        }
        let chunk = started
          ? ""
          : csv
            ? "\ufeff" + columns.map(protectCsvValue).join(",") + "\r\n"
            : "[";
        for (const { cursor_time: cursorTime, ...row } of batch) {
          void cursorTime;
          chunk += csv
            ? csvRow(row) + "\r\n"
            : (started ? "," : "") + JSON.stringify(row);
          started = true;
        }
        const last = batch.at(-1);
        if (batch.length < 250 || !last) {
          if (!csv) chunk += "]";
          finished = true;
        }
        controller.enqueue(encoder.encode(chunk));
        if (!finished && last)
          batch = await exportBatch(selection, { time: last.cursor_time, id: last.id });
      },
    });
    return new Response(stream, {
      headers: {
        "Content-Type": csv
          ? "text/csv; charset=utf-8"
          : "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="smartlink-records.${format}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    logApiError("admin.export.get", error);
    return issue("Export is temporarily unavailable.", 503);
  }
}
