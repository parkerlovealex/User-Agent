import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminShell } from "@/components/admin-shell";
import { AdminStatCard } from "@/components/admin-stat-card";
import { AdminTopList } from "@/components/admin-top-list";
import { AdminUnavailable } from "@/components/admin-unavailable";
import { getAdminDashboard } from "@/lib/admin-data";
import { parseAdminFilters, type SearchParameterRecord } from "@/lib/admin-filters";
import { getAdminSession } from "@/lib/admin-auth";
import styles from "@/components/admin.module.css";

export const metadata: Metadata = {
  alternates: { canonical: "/admin" },
  title: "Admin overview",
  description:
    "Review consented visitor sessions, unique IP addresses, page views and browser analytics for User-Agent.",
  openGraph: {
    type: "website",
    title: "Admin overview",
    description:
      "Review consented visitor sessions, unique IP addresses, page views and browser analytics for User-Agent.",
    url: "/admin",
    images: ["/og-image.png"],
  },
  twitter: {
    card: "summary_large_image",
    title: "Admin overview",
    description:
      "Review consented visitor sessions, unique IP addresses, page views and browser analytics for User-Agent.",
    images: ["/og-image.png"],
  },
};

type AdminPageProps = { searchParams: Promise<SearchParameterRecord> };

function DateRange({ from, to }: { from: string; to: string }) {
  return (
    <form className={styles["filter-panel"]} action="/admin" method="get">
      <div className={styles["filter-grid"]}>
        <div className={styles["filter-field"]}>
          <label htmlFor="overview-from">From</label>
          <input id="overview-from" name="from" type="date" defaultValue={from} />
        </div>
        <div className={styles["filter-field"]}>
          <label htmlFor="overview-to">To</label>
          <input id="overview-to" name="to" type="date" defaultValue={to} />
        </div>
        <div className={styles["filter-actions"]}>
          <button className={styles["admin-button"]} type="submit">
            Apply range
          </button>
          <Link
            className={`${styles["admin-button"]} ${styles["secondary-button"]}`}
            href="/admin"
          >
            Last 7 days
          </Link>
        </div>
      </div>
    </form>
  );
}

export default async function AdminOverviewPage({ searchParams }: AdminPageProps) {
  if (!(await getAdminSession())) redirect("/admin/login");
  const filters = parseAdminFilters(await searchParams);

  let data: Awaited<ReturnType<typeof getAdminDashboard>> | null;
  try {
    data = await getAdminDashboard(filters);
  } catch {
    data = null;
  }

  if (!data) {
    return (
      <AdminShell active="overview">
        <AdminUnavailable />
      </AdminShell>
    );
  }

  return (
    <AdminShell active="overview">
      <div className={styles["admin-heading"]}>
        <div>
          <h1 className={styles["admin-title"]}>Overview</h1>
          <p className={styles["admin-description"]}>
            Consented visitor activity from {filters.from} through {filters.to}.
          </p>
        </div>
        <Link
          className={`${styles["admin-button"]} ${styles["secondary-button"]}`}
          href="/admin/records"
        >
          View visitor records
        </Link>
      </div>
      <DateRange from={filters.from} to={filters.to} />
      <div className={styles["stat-grid"]}>
        <AdminStatCard
          label="Total visits"
          value={data.totalSessions}
          note="Visitor sessions last seen in this date range"
        />
        <AdminStatCard
          label="Unique IP addresses"
          value={data.uniqueIps}
          note="Distinct stored IP addresses"
        />
        <AdminStatCard
          label="Page views"
          value={data.pageViews}
          note="Page views in the selected range"
        />
        <AdminStatCard
          label="Today's visits"
          value={data.todayVisits}
          note="New visitor sessions today (UTC)"
        />
      </div>
      <div className={styles["analytics-grid"]}>
        <AdminTopList
          title="Top browsers"
          rows={data.browsers}
          emptyText="No browser data in this date range."
        />
        <AdminTopList
          title="Top in-app browsers"
          rows={data.apps}
          emptyText="No in-app browser data in this date range."
        />
        <AdminTopList
          title="Top countries"
          rows={data.countries}
          emptyText="No country data in this date range."
        />
        <AdminTopList
          title="Traffic classification"
          rows={data.traffic}
          emptyText="No classified traffic in this date range."
        />
      </div>
      <p className={styles["admin-footer-note"]}>
        Analytics include only application records created after visitor consent.
      </p>
    </AdminShell>
  );
}
