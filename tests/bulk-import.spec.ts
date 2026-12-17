import { randomUUID } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { authenticateAdmin, expect, expectApiStatus, same, test } from "./helpers";

const sql = () => neon(process.env.SMARTLINK_TEST_DATABASE_URL!);

test.beforeEach(async ({ request, baseURL }) => {
  await authenticateAdmin(request, baseURL ?? undefined);
});
async function cleanupJob(id: string) {
  const db = sql();
  await db`DELETE FROM smartlinks WHERE bulk_job_id=${id}::uuid`;
  await db`DELETE FROM smartlink_bulk_jobs WHERE id=${id}::uuid`;
}

test.describe("2.4.0 Stage B — bulk import jobs", () => {
  test("job creation is idempotent and rejects key reuse with a different payload", async ({
    request,
  }) => {
    const idempotencyKey = randomUUID().replace(/-/g, "");
    const rows = ["https://bulk-a.example/path", "https://bulk-b.example/path"];
    const first = await request.post("/api/admin/bulk/jobs", {
      headers: same,
      data: { idempotencyKey, rows },
    });
    await expectApiStatus(first, 201, "Create bulk import job");
    const firstBody = await first.json();
    try {
      const repeated = await request.post("/api/admin/bulk/jobs", {
        headers: same,
        data: { idempotencyKey, rows },
      });
      await expectApiStatus(repeated, 200, "Idempotent bulk import replay");
      expect((await repeated.json()).job.id).toBe(firstBody.job.id);
      const conflict = await request.post("/api/admin/bulk/jobs", {
        headers: same,
        data: { idempotencyKey, rows: ["https://different.example/"] },
      });
      await expectApiStatus(conflict, 409, "Bulk import idempotency conflict");
    } finally {
      await cleanupJob(firstBody.job.id as string);
    }
  });

  test("concurrent identical submissions share one job and do not race the idempotency lookup", async ({
    request,
  }) => {
    const idempotencyKey = randomUUID().replace(/-/g, "");
    const rows = [`https://bulk-concurrent-${randomUUID().slice(0, 8)}.example/path`];
    const submissions = await Promise.all([
      request.post("/api/admin/bulk/jobs", {
        headers: same,
        data: { idempotencyKey, rows },
      }),
      request.post("/api/admin/bulk/jobs", {
        headers: same,
        data: { idempotencyKey, rows },
      }),
    ]);
    const statuses = submissions.map((response) => response.status()).sort();
    const responseBodies = await Promise.all(
      submissions.map((response) => response.text()),
    );
    const bodies = responseBodies.map((raw) => {
      try {
        return JSON.parse(raw) as { job?: { id?: string } };
      } catch {
        return {};
      }
    });
    const jobIds = [
      ...new Set(bodies.flatMap((body) => (body.job?.id ? [body.job.id] : []))),
    ];
    try {
      expect(statuses, responseBodies.join("\n")).toEqual([200, 201]);
      expect(jobIds).toHaveLength(1);
      expect(bodies.every((body) => body.job?.id === jobIds[0])).toBe(true);
    } finally {
      for (const jobId of jobIds) await cleanupJob(jobId);
    }
  });

  test("CSV upload preview and job submission use the same validated parser", async ({
    request,
  }) => {
    const idempotencyKey = randomUUID().replace(/-/g, "");
    const csv = [
      "destination_url,slug,description,tags",
      `https://csv-${randomUUID().slice(0, 8)}.example/path,CsvA,CSV imported,"stage-b;csv"`,
    ].join("\n");
    const file = {
      name: "smartlinks.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(csv),
    };
    const preview = await request.post("/api/admin/bulk/preview", {
      headers: same,
      multipart: { file },
    });
    await expectApiStatus(preview, 200, "CSV bulk preview");
    expect((await preview.json()).total).toBe(1);
    const created = await request.post("/api/admin/bulk/jobs", {
      headers: same,
      multipart: { file, idempotencyKey },
    });
    await expectApiStatus(created, 201, "Create bulk import job");
    const jobId = (await created.json()).job.id as string;
    try {
      const processed = await request.post(`/api/admin/bulk/jobs/${jobId}/process`, {
        headers: same,
      });
      await expectApiStatus(processed, 200, "Process bulk import job");
      const job = await (
        await request.get(`/api/admin/bulk/jobs/${jobId}`, { headers: same })
      ).json();
      expect(job.status, JSON.stringify(job)).toBe("completed");
      expect(job.successful_rows).toBe(1);
    } finally {
      await cleanupJob(jobId);
    }
  });

  test("bounded processing updates job progress and creates each row once", async ({
    request,
  }) => {
    const idempotencyKey = randomUUID().replace(/-/g, "");
    const created = await request.post("/api/admin/bulk/jobs", {
      headers: same,
      data: {
        idempotencyKey,
        rows: [
          {
            destination: `https://bulk-${randomUUID().slice(0, 8)}.example/a`,
            slug: "BulkA",
          },
          {
            destination: `https://bulk-${randomUUID().slice(0, 8)}.example/b`,
            slug: "BulkB",
          },
        ],
      },
    });
    await expectApiStatus(created, 201, "Create bulk import job");
    const jobId = (await created.json()).job.id as string;
    try {
      const processed = await request.post(`/api/admin/bulk/jobs/${jobId}/process`, {
        headers: same,
      });
      await expectApiStatus(processed, 200, "Process bulk import job");
      const state = await request.get(`/api/admin/bulk/jobs/${jobId}`, {
        headers: same,
      });
      await expectApiStatus(state, 200, "Read bulk import job");
      const job = await state.json();
      expect(job.status, JSON.stringify(job)).toBe("completed");
      expect(job.processed_rows).toBe(2);
      expect(job.successful_rows).toBe(2);
      expect(job.failed_rows).toBe(0);
      const db = sql();
      const links = await db`
        SELECT count(*)::int AS count,
          count(*) FILTER (WHERE q.smartlink_id IS NOT NULL)::int AS qr_count,
          count(*) FILTER (WHERE e.event_type='created')::int AS qr_created_count
        FROM smartlinks s
        LEFT JOIN smartlink_qr_designs q ON q.smartlink_id=s.id
        LEFT JOIN smartlink_qr_events e ON e.smartlink_id=s.id AND e.event_type='created'
        WHERE s.bulk_job_id=${jobId}::uuid
      `;
      expect(Number(links[0].count)).toBe(2);
      expect(Number(links[0].qr_count)).toBe(2);
      expect(Number(links[0].qr_created_count)).toBe(2);
    } finally {
      await cleanupJob(jobId);
    }
  });

  test("retry after a post-insert worker interruption reuses the same short link", async ({
    request,
  }) => {
    const idempotencyKey = randomUUID().replace(/-/g, "");
    const created = await request.post("/api/admin/bulk/jobs", {
      headers: same,
      data: {
        idempotencyKey,
        rows: [`https://resume-${randomUUID().slice(0, 8)}.example/`],
      },
    });
    await expectApiStatus(created, 201, "Create bulk import job");
    const jobId = (await created.json()).job.id as string;
    const db = sql();
    try {
      await request.post(`/api/admin/bulk/jobs/${jobId}/process`, { headers: same });
      await db`
        UPDATE smartlink_bulk_job_rows
        SET result_status='processing',smartlink_id=NULL,processed_at=NULL,
          processing_started_at=now()-interval '3 minutes'
        WHERE job_id=${jobId}::uuid
      `;
      await db`
        UPDATE smartlink_bulk_jobs SET status='failed',worker_token=NULL,locked_until=NULL
        WHERE id=${jobId}::uuid
      `;
      const retry = await request.post(`/api/admin/bulk/jobs/${jobId}/retry`, {
        headers: same,
      });
      await expectApiStatus(retry, 200, "Retry bulk import job");
      await request.post(`/api/admin/bulk/jobs/${jobId}/process`, { headers: same });
      const links =
        await db`SELECT count(*)::int AS count FROM smartlinks WHERE bulk_job_id=${jobId}::uuid`;
      expect(Number(links[0].count)).toBe(1);
      const final = await (
        await request.get(`/api/admin/bulk/jobs/${jobId}`, { headers: same })
      ).json();
      expect(final.successful_rows).toBe(1);
      expect(final.status, JSON.stringify(final)).toBe("completed");
    } finally {
      await cleanupJob(jobId);
    }
  });

  test("cancel preserves pending rows and retry resumes the same job", async ({
    request,
  }) => {
    const idempotencyKey = randomUUID().replace(/-/g, "");
    const created = await request.post("/api/admin/bulk/jobs", {
      headers: same,
      data: {
        idempotencyKey,
        rows: ["https://retry-one.example/", "https://retry-two.example/"],
      },
    });
    await expectApiStatus(created, 201, "Create bulk import job");
    const jobId = (await created.json()).job.id as string;
    try {
      const cancelled = await request.post(`/api/admin/bulk/jobs/${jobId}/cancel`, {
        headers: same,
      });
      await expectApiStatus(cancelled, 200, "Cancel bulk import job");
      const retry = await request.post(`/api/admin/bulk/jobs/${jobId}/retry`, {
        headers: same,
      });
      await expectApiStatus(retry, 200, "Retry bulk import job");
      const process = await request.post(`/api/admin/bulk/jobs/${jobId}/process`, {
        headers: same,
      });
      await expectApiStatus(process, 200, "Process retried bulk import job");
      const final = await (
        await request.get(`/api/admin/bulk/jobs/${jobId}`, { headers: same })
      ).json();
      expect(final.status, JSON.stringify(final)).toBe("completed");
      expect(final.successful_rows).toBe(2);
    } finally {
      await cleanupJob(jobId);
    }
  });

  test("failed rows are exported as spreadsheet-safe CSV", async ({ request }) => {
    const idempotencyKey = randomUUID().replace(/-/g, "");
    const created = await request.post("/api/admin/bulk/jobs", {
      headers: same,
      data: { idempotencyKey, rows: ['=HYPERLINK("https://evil.example")'] },
    });
    await expectApiStatus(created, 201, "Create bulk import job");
    const jobId = (await created.json()).job.id as string;
    try {
      await request.post(`/api/admin/bulk/jobs/${jobId}/process`, { headers: same });
      const response = await request.get(`/api/admin/bulk/jobs/${jobId}/failed.csv`, {
        headers: same,
      });
      await expectApiStatus(response, 200, "Export failed bulk import rows");
      expect(response.headers()["content-type"]).toContain("text/csv");
      const csv = await response.text();
      expect(csv).toContain("invalid");
      expect(csv).toContain("'=HYPERLINK");
    } finally {
      await cleanupJob(jobId);
    }
  });
});
