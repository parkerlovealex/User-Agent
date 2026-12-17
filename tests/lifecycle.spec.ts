import { randomUUID } from "node:crypto";
import type { APIResponse } from "@playwright/test";
import { neon } from "@neondatabase/serverless";
import {
  accept,
  authenticateAdmin,
  destination,
  expect,
  expectApiStatus,
  fallback,
  newLink,
  opening,
  openingPattern,
  same,
  test,
} from "./helpers";

const sql = () => neon(process.env.SMARTLINK_TEST_DATABASE_URL!);

test.beforeEach(async ({ request, baseURL }) => {
  await authenticateAdmin(request, baseURL ?? undefined);
});
const lifecycleDefaults = {
  expiresAt: null,
  expiresTimezone: "UTC",
  expirationMessage: "Campaign has ended.",
  expiredDestination: null,
  scheduledStartAt: null,
  scheduledEndAt: null,
  scheduledTimezone: "UTC",
  maxVisits: null,
  maxCompletedVisits: null,
  usageLimitDestination: null,
  usageLimitMessage: "Campaign usage limit reached.",
  singleUse: false,
  isFavorite: false,
  isPinned: false,
  folderName: null,
  tags: [],
  privateNotes: "",
};
async function saveLifecycle(
  request: Parameters<typeof opening>[0],
  id: string,
  changes: Record<string, unknown>,
) {
  const response = await request.patch(`/api/admin/smartlinks/${id}/lifecycle`, {
    headers: same,
    data: { ...lifecycleDefaults, ...changes },
  });
  await expectApiStatus(response, 200, "Save lifecycle settings");
}
async function extractOpening(response: APIResponse) {
  const html = await response.text();
  const token = openingPattern.exec(html)?.[0];
  expect(token).toBeTruthy();
  return token!;
}

test.describe("2.4.0 Stage A — link lifecycle", () => {
  test("expiration and scheduled activation are enforced on the server and recorded", async ({
    request,
  }) => {
    const link = await newLink(request);
    const db = sql();
    try {
      await saveLifecycle(request, link.id, {
        expiresAt: new Date(Date.now() - 60_000).toISOString(),
        expiredDestination: "https://destination.example/expired",
      });
      const expired = await request.get(`/s/${link.slug}`, { maxRedirects: 0 });
      await expectApiStatus(expired, 307, "Expired-link redirect");
      expect(expired.headers().location).toBe("https://destination.example/expired");
      const state = (
        await db`SELECT expired_at FROM smartlinks WHERE id=${link.id}`
      )[0] as { expired_at: Date | string | null };
      expect(state.expired_at).toBeTruthy();
      const event =
        (await db`SELECT action FROM smartlink_lifecycle_events WHERE smartlink_id=${link.id} AND action='expired'`) as Array<{
          action: string;
        }>;
      expect(event.length).toBe(1);

      await saveLifecycle(request, link.id, {
        expiresAt: null,
        expiredDestination: null,
        scheduledStartAt: new Date(Date.now() + 60 * 60_000).toISOString(),
      });
      const scheduled = await request.get(`/s/${link.slug}`);
      expect(await scheduled.text()).toContain("Link not active yet");
      const badTimezone = await request.patch(
        `/api/admin/smartlinks/${link.id}/lifecycle`,
        {
          headers: same,
          data: { ...lifecycleDefaults, expiresTimezone: "Mars/Olympus_Mons" },
        },
      );
      await expectApiStatus(badTimezone, 400, "Invalid lifecycle timezone rejection");
      expect(
        (
          await db`SELECT lifecycle_status FROM (SELECT CASE WHEN scheduled_start_at>now() THEN 'scheduled' END AS lifecycle_status FROM smartlinks WHERE id=${link.id}) s`
        )[0].lifecycle_status,
      ).toBe("scheduled");
    } finally {
      await request.delete(`/api/admin/smartlinks/${link.id}`, {
        headers: same,
        data: { confirm: link.id },
      });
    }
  });

  test("countdown completions and completed-visit caps are separate and atomic", async ({
    request,
  }) => {
    const link = await newLink(request);
    const completionLink = await newLink(request);
    const db = sql();
    try {
      await saveLifecycle(request, link.id, { maxVisits: 2 });
      const firstResponse = await request.get(`/s/${link.slug}`);
      await expectApiStatus(firstResponse, 200, "First opening under visit cap");
      const firstToken = await extractOpening(firstResponse);
      let counts = (
        await db`SELECT notice_openings,completed_visits,cancelled_visits FROM smartlinks WHERE id=${link.id}`
      )[0] as {
        notice_openings: number | string;
        completed_visits: number | string;
        cancelled_visits: number | string;
      };
      expect({
        notice_openings: Number(counts.notice_openings),
        completed_visits: Number(counts.completed_visits),
        cancelled_visits: Number(counts.cancelled_visits),
      }).toEqual({
        notice_openings: 0,
        completed_visits: 0,
        cancelled_visits: 0,
      });

      const firstGrant = await accept(request, firstToken);
      const firstCollected = await request.post("/api/collect", {
        headers: { ...same, "X-Smartlink-Consent": firstGrant },
        data: {},
      });
      await expectApiStatus(firstCollected, 200, "Complete first countdown visit");

      const secondToken = await opening(request, link.slug);
      const secondGrant = await accept(request, secondToken);
      const secondCollected = await request.post("/api/collect", {
        headers: { ...same, "X-Smartlink-Consent": secondGrant },
        data: {},
      });
      await expectApiStatus(secondCollected, 200, "Complete second countdown visit");

      counts = (
        await db`SELECT notice_openings,completed_visits,cancelled_visits FROM smartlinks WHERE id=${link.id}`
      )[0] as {
        notice_openings: number | string;
        completed_visits: number | string;
        cancelled_visits: number | string;
      };
      expect({
        notice_openings: Number(counts.notice_openings),
        completed_visits: Number(counts.completed_visits),
        cancelled_visits: Number(counts.cancelled_visits),
      }).toEqual({
        notice_openings: 2,
        completed_visits: 2,
        cancelled_visits: 0,
      });
      const limited = await request.get(`/s/${link.slug}`);
      expect(await limited.text()).toContain("Usage limit reached");

      await saveLifecycle(request, completionLink.id, { maxCompletedVisits: 1 });
      const completedToken = await opening(request, completionLink.slug);
      const grant = await accept(request, completedToken);
      const collected = await request.post("/api/collect", {
        headers: { ...same, "X-Smartlink-Consent": grant },
        data: {},
      });
      await expectApiStatus(collected, 200, "Complete capped visit");
      counts = (
        await db`SELECT notice_openings,completed_visits,cancelled_visits FROM smartlinks WHERE id=${completionLink.id}`
      )[0] as {
        notice_openings: number | string;
        completed_visits: number | string;
        cancelled_visits: number | string;
      };
      expect(Number(counts.notice_openings)).toBe(1);
      expect(Number(counts.completed_visits)).toBe(1);
      const completedCap = await request.get(`/s/${completionLink.slug}`);
      expect(await completedCap.text()).toContain("Usage limit reached");
    } finally {
      await request.delete(`/api/admin/smartlinks/${link.id}`, {
        headers: same,
        data: { confirm: link.id },
      });
      await request.delete(`/api/admin/smartlinks/${completionLink.id}`, {
        headers: same,
        data: { confirm: completionLink.id },
      });
    }
  });

  test("single-use redemption permits only one completed visit under concurrent submissions", async ({
    request,
  }) => {
    const link = await newLink(request);
    const db = sql();
    try {
      await saveLifecycle(request, link.id, { singleUse: true });
      const tokenA = await opening(request, link.slug);
      const tokenB = await opening(request, link.slug);
      const grantA = await accept(request, tokenA);
      const grantB = await accept(request, tokenB);
      const submissions = await Promise.all(
        [grantA, grantB].map((grant) =>
          request.post("/api/collect", {
            headers: {
              ...same,
              "X-Smartlink-Consent": grant,
              "User-Agent": "Mozilla/5.0 Single-Use",
            },
            data: {},
          }),
        ),
      );
      const submissionBodies = await Promise.all(
        submissions.map((response) => response.text()),
      );
      expect(
        submissions.map((response) => response.status()).sort(),
        submissionBodies.join("\\n"),
      ).toEqual([200, 409]);
      const state = (
        await db`SELECT completed_visits,redeemed_at FROM smartlinks WHERE id=${link.id}`
      )[0] as { completed_visits: number | string; redeemed_at: Date | string | null };
      expect(Number(state.completed_visits)).toBe(1);
      expect(state.redeemed_at).toBeTruthy();
      expect(await (await request.get(`/s/${link.slug}`)).text()).toContain(
        "Link already used",
      );
    } finally {
      await request.delete(`/api/admin/smartlinks/${link.id}`, {
        headers: same,
        data: { confirm: link.id },
      });
    }
  });

  test("password gate hashes passwords, hides destination and keeps the 3-second notice after unlock", async ({
    request,
  }) => {
    const link = await newLink(request);
    const db = sql();
    const password = `Secret-${randomUUID().slice(0, 8)}`;
    try {
      await saveLifecycle(request, link.id, { password });
      const protectedPage = await request.get(`/s/${link.slug}`);
      expect(await protectedPage.text()).toContain("Password required");
      expect(await protectedPage.text()).not.toContain("destination.example");
      const stored = (
        await db`SELECT password_hash FROM smartlinks WHERE id=${link.id}`
      )[0].password_hash as string;
      expect(stored).toMatch(/^scrypt\$16384\$8\$1\$/);
      expect(stored).not.toContain(password);
      const wrong = await request.post("/api/shortlink/password", {
        headers: same,
        data: { slug: link.slug, password: "wrong-password" },
      });
      await expectApiStatus(wrong, 401, "Incorrect shortlink password");
      const right = await request.post("/api/shortlink/password", {
        headers: same,
        data: { slug: link.slug, password },
      });
      await expectApiStatus(right, 200, "Correct shortlink password");
      const unlocked = await request.get(`/s/${link.slug}`);
      expect(await unlocked.text()).toContain("Open your link");
      expect(await unlocked.text()).toContain("destination.example");
      expect(await unlocked.text()).toContain(
        "The three-second countdown automatically opens",
      );
    } finally {
      await request.delete(`/api/admin/smartlinks/${link.id}`, {
        headers: same,
        data: { confirm: link.id },
      });
    }
  });

  test("password attempts are temporarily rate-limited per link and client", async ({
    request,
  }) => {
    const link = await newLink(request);
    try {
      await saveLifecycle(request, link.id, { password: "RateLimit-Password-9" });
      for (let attempt = 0; attempt < 5; attempt++) {
        const response = await request.post("/api/shortlink/password", {
          headers: same,
          data: { slug: link.slug, password: "incorrect-password" },
        });
        await expectApiStatus(response, 401, "Reject incorrect password attempt");
      }
      const locked = await request.post("/api/shortlink/password", {
        headers: same,
        data: { slug: link.slug, password: "RateLimit-Password-9" },
      });
      await expectApiStatus(locked, 429, "Password rate limit");
    } finally {
      await request.delete(`/api/admin/smartlinks/${link.id}`, {
        headers: same,
        data: { confirm: link.id },
      });
    }
  });

  test("archive, recycle, restore, folders, tags, bulk editing and destination rollback work", async ({
    request,
  }) => {
    const first = await newLink(request);
    const second = await newLink(request);
    const db = sql();
    try {
      await saveLifecycle(request, first.id, {
        folderName: "Stage A Campaigns",
        tags: ["stage-a", "spring-launch"],
        isFavorite: true,
        isPinned: true,
        privateNotes: "Internal review note",
      });
      const stored = (
        await db`SELECT s.is_favorite,s.is_pinned,s.private_notes,f.name AS folder FROM smartlinks s LEFT JOIN smartlink_folders f ON f.id=s.folder_id WHERE s.id=${first.id}`
      )[0] as {
        is_favorite: boolean;
        is_pinned: boolean;
        private_notes: string;
        folder: string | null;
      };
      expect(stored).toMatchObject({
        is_favorite: true,
        is_pinned: true,
        private_notes: "Internal review note",
        folder: "Stage A Campaigns",
      });
      const tags =
        (await db`SELECT t.name FROM smartlink_tags t JOIN smartlink_tag_assignments a ON a.tag_id=t.id WHERE a.smartlink_id=${first.id} ORDER BY t.name`) as Array<{
          name: string;
        }>;
      expect(tags.map((tag) => tag.name)).toEqual(["spring-launch", "stage-a"]);

      const bulk = await request.post("/api/admin/smartlinks/bulk", {
        headers: same,
        data: {
          ids: [first.id, second.id],
          changes: { status: "inactive", folderName: "Bulk Group", tags: ["bulk-tag"] },
        },
      });
      await expectApiStatus(bulk, 200, "Bulk lifecycle edit");
      expect((await bulk.json()).updated).toBe(2);
      const bulkFolderCount = (
        await db`SELECT count(*)::int AS total
          FROM smartlinks s
          JOIN smartlink_folders f ON f.id=s.folder_id
          WHERE s.id IN (${first.id},${second.id}) AND f.name='Bulk Group'`
      )[0].total;
      expect(bulkFolderCount).toBe(2);
      const bulkRows =
        (await db`SELECT status FROM smartlinks WHERE id IN (${first.id},${second.id}) ORDER BY id`) as Array<{
          status: string;
        }>;
      expect(bulkRows.every((row) => row.status === "inactive")).toBe(true);
      const bulkFavorite = await request.post("/api/admin/smartlinks/bulk", {
        headers: same,
        data: { ids: [first.id, second.id], action: "favorite" },
      });
      await expectApiStatus(bulkFavorite, 200, "Bulk favorite action");
      expect(
        (
          await db`SELECT count(*)::int AS total FROM smartlinks WHERE id IN (${first.id},${second.id}) AND is_favorite=true`
        )[0].total,
      ).toBe(2);
      const reactivated = await request.patch(`/api/admin/smartlinks/${first.id}`, {
        headers: same,
        data: {
          name: first.name,
          destination_url: destination,
          fallback_url: fallback,
          status: "active",
        },
      });
      await expectApiStatus(
        reactivated,
        204,
        "Reactivate link after bulk deactivation",
      );

      const changed = await request.patch(`/api/admin/smartlinks/${first.id}`, {
        headers: same,
        data: {
          name: first.name,
          destination_url: `${destination}#revision-2`,
          fallback_url: fallback,
          status: "inactive",
          reason: "Stage A rollback test",
        },
      });
      await expectApiStatus(changed, 204, "Destination revision update");
      const revisions =
        (await db`SELECT id,previous_destination,new_destination FROM smartlink_destination_revisions WHERE smartlink_id=${first.id} ORDER BY revision_number DESC`) as Array<{
          id: number | string;
          previous_destination: string;
          new_destination: string;
        }>;
      expect(revisions[0].previous_destination).toBe(destination);
      expect(revisions[0].new_destination).toBe(`${destination}#revision-2`);
      const revisionAudit = (
        await db`
        SELECT actor_email,reason FROM smartlink_destination_revisions WHERE id=${revisions[0].id}
      `
      )[0] as { actor_email: string; reason: string };
      expect(revisionAudit.reason).toBe("Stage A rollback test");
      expect(revisionAudit.actor_email).toBe(
        process.env.SMARTLINK_TEST_ADMIN_EMAIL ?? "owner@example.test",
      );
      const rollback = await request.post(
        `/api/admin/smartlinks/${first.id}/rollback`,
        { headers: same, data: { revisionId: Number(revisions[0].id) } },
      );
      await expectApiStatus(rollback, 200, "Destination rollback");
      expect(
        (await db`SELECT destination_url FROM smartlinks WHERE id=${first.id}`)[0]
          .destination_url,
      ).toBe(destination);
      const reactivatedAfterRollback = await request.patch(
        `/api/admin/smartlinks/${first.id}`,
        {
          headers: same,
          data: {
            name: first.name,
            destination_url: destination,
            fallback_url: fallback,
            status: "active",
          },
        },
      );
      await expectApiStatus(
        reactivatedAfterRollback,
        204,
        "Reactivate link after destination rollback",
      );

      const archived = await request.post(`/api/admin/smartlinks/${first.id}/state`, {
        headers: same,
        data: { action: "archive" },
      });
      await expectApiStatus(archived, 200, "Archive link");
      expect((await request.get(`/s/${first.slug}`)).status()).toBe(404);
      const restoreArchive = await request.post(
        `/api/admin/smartlinks/${first.id}/state`,
        { headers: same, data: { action: "restore_archive" } },
      );
      await expectApiStatus(restoreArchive, 200, "Restore archived link");
      const recycled = await request.post(`/api/admin/smartlinks/${first.id}/state`, {
        headers: same,
        data: { action: "recycle" },
      });
      await expectApiStatus(recycled, 200, "Recycle link");
      expect((await request.get(`/s/${first.slug}`)).status()).toBe(404);
      const restoreRecycle = await request.post(
        `/api/admin/smartlinks/${first.id}/state`,
        { headers: same, data: { action: "restore_recycle" } },
      );
      await expectApiStatus(restoreRecycle, 200, "Restore recycled link");
      expect((await request.get(`/s/${first.slug}`)).status()).toBe(200);

      const duplicate = await request.post(`/api/admin/smartlinks/${first.id}/state`, {
        headers: same,
        data: { action: "duplicate" },
      });
      await expectApiStatus(duplicate, 201, "Duplicate link");
      const duplicated = (await duplicate.json()) as { id: string; slug: string };
      expect(
        (await db`SELECT status,source FROM smartlinks WHERE id=${duplicated.id}`)[0],
      ).toEqual({ status: "inactive", source: "admin_created" });
      await request.delete(`/api/admin/smartlinks/${duplicated.id}`, {
        headers: same,
        data: { confirm: duplicated.id },
      });
    } finally {
      for (const link of [first, second])
        await request.delete(`/api/admin/smartlinks/${link.id}`, {
          headers: same,
          data: { confirm: link.id },
        });
    }
  });

  test("recycled links can be permanently deleted only after moving to recycle bin", async ({
    request,
  }) => {
    const link = await newLink(request);
    try {
      const denied = await request.post(`/api/admin/smartlinks/${link.id}/state`, {
        headers: same,
        data: { action: "permanent_delete" },
      });
      await expectApiStatus(denied, 409, "Reject permanent delete before recycle");
      const recycled = await request.post(`/api/admin/smartlinks/${link.id}/state`, {
        headers: same,
        data: { action: "recycle" },
      });
      await expectApiStatus(recycled, 200, "Recycle link");
      const deleted = await request.post(`/api/admin/smartlinks/${link.id}/state`, {
        headers: same,
        data: { action: "permanent_delete" },
      });
      await expectApiStatus(deleted, 200, "Permanently delete recycled link");
    } finally {
      await request.delete(`/api/admin/smartlinks/${link.id}`, {
        headers: same,
        data: { confirm: link.id },
      });
    }
  });
});
