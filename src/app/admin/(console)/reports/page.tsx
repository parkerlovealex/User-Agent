import { dateTime } from "@/lib/display";
import { listAbuseReports } from "@/lib/smartlinks";
import { requireAdmin } from "@/lib/require-admin";
import { AbuseReportActions } from "@/components/abuse-report-actions";
import { getDatabase } from "@/lib/database";

export const metadata = { title: "Abuse reports" };

export default async function ReportsPage() {
  await requireAdmin();
  const [reports, conversionSummary] = await Promise.all([
    listAbuseReports(),
    getDatabase()`SELECT count(*)::int AS total, count(*) FILTER (WHERE converted_at>=now()-interval '30 days')::int AS last_30_days FROM smartlink_conversions`,
  ]);
  const pending = reports.filter((report) => report.status === "pending").length;

  return (
    <>
      <header className="page-heading">
        <div>
          <h1>Abuse reports</h1>
          <p className="small muted">
            Review public-link reports and disable links that require immediate action.
          </p>
        </div>
        <div className="actions">
          <span className="count">{pending} pending</span>
          <span className="count">{conversionSummary[0]?.total ?? 0} conversions</span>
          <span className="count">
            {conversionSummary[0]?.last_30_days ?? 0} in 30 days
          </span>
        </div>
      </header>

      {reports.length === 0 ? (
        <section className="panel empty">
          No abuse reports are currently available for review.
        </section>
      ) : (
        <div className="report-list">
          {reports.map((report) => (
            <article
              className="panel report-card"
              key={report.id}
              data-report-id={report.id}
            >
              <div className="report-heading">
                <div>
                  <p className="eyebrow">/{report.slug_snapshot}</p>
                  <h2>{report.reason.replaceAll("_", " ")}</h2>
                </div>
                <span
                  className={
                    report.status === "pending" ? "pill inactive" : "pill active"
                  }
                >
                  {report.status}
                </span>
              </div>
              <dl className="report-details">
                <div>
                  <dt>Internal link name</dt>
                  <dd>{report.smartlink_name}</dd>
                </div>
                <div>
                  <dt>Link status</dt>
                  <dd>{report.link_status}</dd>
                </div>
                <div>
                  <dt>Submitted</dt>
                  <dd>{dateTime(report.created_at)}</dd>
                </div>
              </dl>
              <p className="report-description">
                {report.details || "No additional details supplied."}
              </p>
              <AbuseReportActions id={report.id} />
            </article>
          ))}
        </div>
      )}
    </>
  );
}
