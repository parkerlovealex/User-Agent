import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Download, Search } from "lucide-react";
import { AdminRecordCard } from "@/components/admin-record-card";
import { AdminShell } from "@/components/admin-shell";
import { AdminUnavailable } from "@/components/admin-unavailable";
import styles from "@/components/admin.module.css";
import { getAdminRecords } from "@/lib/admin-data";
import {
  buildFilterQuery,
  parseAdminFilters,
  type SearchParameterRecord,
} from "@/lib/admin-filters";
import { getAdminSession } from "@/lib/admin-auth";

export const metadata: Metadata = {
  alternates: { canonical: "/admin/records" },
  title: "Visitor records",
  description:
    "Search, inspect, delete and export consented User-Agent visitor sessions, including browser and network details.",
  openGraph: {
    type: "website",
    title: "Visitor records",
    description:
      "Search, inspect, delete and export consented User-Agent visitor sessions, including browser and network details.",
    url: "/admin/records",
    images: ["/og-image.png"],
  },
  twitter: {
    card: "summary_large_image",
    title: "Visitor records",
    description:
      "Search, inspect, delete and export consented User-Agent visitor sessions, including browser and network details.",
    images: ["/og-image.png"],
  },
};

type RecordsPageProps = { searchParams: Promise<SearchParameterRecord> };

function RecordFilters({ filters }: { filters: ReturnType<typeof parseAdminFilters> }) {
  return (
    <form className={styles["filter-panel"]} action="/admin/records" method="get">
      <div className={styles["filter-grid"]}>
        <div className={styles["filter-field"]}>
          <label htmlFor="record-search">Search IP, User-Agent, country or app</label>
          <input
            id="record-search"
            name="q"
            type="search"
            maxLength={100}
            defaultValue={filters.q}
          />
        </div>
        <div className={styles["filter-field"]}>
          <label htmlFor="record-country">Country code</label>
          <input
            id="record-country"
            name="country"
            maxLength={2}
            defaultValue={filters.country}
          />
        </div>
        <div className={styles["filter-field"]}>
          <label htmlFor="record-app">In-app browser</label>
          <input id="record-app" name="app" maxLength={60} defaultValue={filters.app} />
        </div>
        <div className={styles["filter-field"]}>
          <label htmlFor="record-traffic">Traffic class</label>
          <select id="record-traffic" name="traffic" defaultValue={filters.traffic}>
            <option value="">All traffic</option>
            <option value="human">Human</option>
            <option value="bot">Bot</option>
            <option value="link_preview">Link preview</option>
            <option value="unknown">Unknown</option>
          </select>
        </div>
        <div className={styles["filter-field"]}>
          <label htmlFor="record-from">From</label>
          <input id="record-from" name="from" type="date" defaultValue={filters.from} />
        </div>
        <div className={styles["filter-field"]}>
          <label htmlFor="record-to">To</label>
          <input id="record-to" name="to" type="date" defaultValue={filters.to} />
        </div>
        <div className={styles["filter-actions"]}>
          <button className={styles["admin-button"]} type="submit">
            <Search size={16} aria-hidden="true" />
            Apply filters
          </button>
          <Link
            className={`${styles["admin-button"]} ${styles["secondary-button"]}`}
            href="/admin/records"
          >
            Reset
          </Link>
        </div>
      </div>
    </form>
  );
}

export default async function AdminRecordsPage({ searchParams }: RecordsPageProps) {
  if (!(await getAdminSession())) redirect("/admin/login");
  const filters = parseAdminFilters(await searchParams);

  let result: Awaited<ReturnType<typeof getAdminRecords>> | null;
  try {
    result = await getAdminRecords(filters);
  } catch {
    result = null;
  }

  if (!result) {
    return (
      <AdminShell active="records">
        <AdminUnavailable retryHref="/admin/records" />
      </AdminShell>
    );
  }

  const pageCount = Math.max(1, Math.ceil(result.total / result.pageSize));
  const start = result.records.length ? (filters.page - 1) * result.pageSize + 1 : 0;
  const end = result.records.length ? start + result.records.length - 1 : 0;
  const exportQuery = buildFilterQuery(filters);

  return (
    <AdminShell active="records">
      <div className={styles["admin-heading"]}>
        <div>
          <h1 className={styles["admin-title"]}>Visitor records</h1>
          <p className={styles["admin-description"]}>
            Search, inspect and remove stored visitor sessions. CSV downloads include up
            to 10,000 matching sessions.
          </p>
        </div>
        <Link
          className={`${styles["admin-button"]} ${styles["secondary-button"]}`}
          href={`/api/admin/export?${exportQuery}`}
        >
          <Download size={16} aria-hidden="true" />
          Export CSV
        </Link>
      </div>
      <RecordFilters filters={filters} />
      <p className={styles["pagination-label"]}>
        Showing {start.toLocaleString("en-US")}–{end.toLocaleString("en-US")} of{" "}
        {result.total.toLocaleString("en-US")} sessions
      </p>
      {result.records.length ? (
        <div className={styles["records-list"]}>
          {result.records.map((record) => (
            <AdminRecordCard key={record.id} record={record} />
          ))}
        </div>
      ) : (
        <section className={styles["empty-state"]}>
          <h2>No visitor records found</h2>
          <p>Try a broader search or change the selected date range.</p>
        </section>
      )}
      <nav className={styles.pagination} aria-label="Visitor record pages">
        <span className={styles["pagination-label"]}>
          Page {filters.page} of {pageCount}
        </span>
        <div className={styles["filter-actions"]}>
          {filters.page > 1 ? (
            <Link
              className={`${styles["admin-button"]} ${styles["secondary-button"]}`}
              href={`/admin/records?${buildFilterQuery(filters, filters.page - 1)}`}
            >
              Previous
            </Link>
          ) : null}
          {filters.page < pageCount ? (
            <Link
              className={styles["admin-button"]}
              href={`/admin/records?${buildFilterQuery(filters, filters.page + 1)}`}
            >
              Next
            </Link>
          ) : null}
        </div>
      </nav>
    </AdminShell>
  );
}
