import { neon } from "@neondatabase/serverless";
import { createHmac, randomUUID } from "node:crypto";
import {
  accept,
  authenticateAdmin,
  expect,
  expectApiStatus,
  newLink,
  opening,
  same,
  test,
} from "./helpers";
import { totpCode } from "../src/lib/totp-core";

const sql = () => neon(process.env.SMARTLINK_TEST_DATABASE_URL!);

test.beforeEach(async ({ request, baseURL }) => {
  await authenticateAdmin(request, baseURL ?? undefined);
});
const ownerEmail = "owner@example.test";

function recoveryCodeHash(code: string) {
  const sessionSecret = process.env.SMARTLINK_TEST_ADMIN_SESSION_SECRET;
  if (!sessionSecret) throw new Error("Missing test administrator session secret.");
  const key = createHmac("sha256", sessionSecret)
    .update("cpa-smartlink-recovery-code-v1")
    .digest();
  return createHmac("sha256", key)
    .update(code.replace(/-/g, "").toUpperCase())
    .digest("hex");
}

test.describe("2.4.0 Stage C — Security Center workflows", () => {
  test("public remote inspector rejects loopback and metadata targets before network access", async ({
    request,
  }) => {
    for (const url of [
      "http://127.0.0.1/",
      "http://169.254.169.254/latest/meta-data/",
      "http://[::1]/",
    ]) {
      const response = await request.post("/api/tools/remote", {
        headers: same,
        data: { mode: "expand", url },
      });
      await expectApiStatus(response, 400, "Reject private remote-inspector target");
    }
  });

  test("blocked-domain recheck quarantines a matching subdomain, restore is audited, and audit search finds it", async ({
    request,
  }) => {
    const link = await newLink(request);
    const db = sql();
    let domainId: number | null = null;
    try {
      const destination = "https://sub.blocked-cpa-test.example/path";
      const update = await request.patch(`/api/admin/smartlinks/${link.id}`, {
        headers: same,
        data: {
          name: link.name,
          destination_url: destination,
          fallback_url: destination,
          status: "active",
        },
      });
      await expectApiStatus(update, 204, "Update destination before blocklist");

      const added = await request.post("/api/admin/security/domains", {
        headers: same,
        data: {
          kind: "blocked",
          domain: "blocked-cpa-test.example",
          note: "Stage C security test",
        },
      });
      await expectApiStatus(added, 201, "Create blocked-domain rule");
      domainId = Number((await added.json()).domain.id);

      const check = await request.post("/api/admin/security/checks", {
        headers: same,
        data: { linkId: link.id },
      });
      await expectApiStatus(check, 200, "Run destination security check");
      expect((await check.json()).classification).toBe("blocked");

      const state = (
        await db`SELECT security_status,status FROM smartlinks WHERE id=${link.id}`
      )[0];
      expect(state).toMatchObject({ security_status: "quarantined", status: "active" });
      const quarantine = (
        await db`SELECT id,status FROM smartlink_quarantine WHERE smartlink_id=${link.id}`
      )[0];
      expect(quarantine.status).toBe("pending");

      const history = await request.get(`/api/admin/security/checks?linkId=${link.id}`);
      await expectApiStatus(history, 200, "Read security check history");
      expect((await history.json()).checks[0].classification).toBe("blocked");

      const audit = await request.get(
        `/api/admin/audit?action=security_check_run&link=${link.id}`,
      );
      await expectApiStatus(audit, 200, "Read security audit events");
      expect((await audit.json()).events.length).toBeGreaterThan(0);

      const restored = await request.patch(
        `/api/admin/security/quarantine/${quarantine.id}`,
        {
          headers: same,
          data: { action: "restore" },
        },
      );
      await expectApiStatus(restored, 200, "Restore quarantined link");
      const restoredState = (
        await db`SELECT security_status,status FROM smartlinks WHERE id=${link.id}`
      )[0];
      expect(restoredState).toMatchObject({
        security_status: "unknown",
        status: "active",
      });
    } finally {
      if (domainId)
        await request.delete("/api/admin/security/domains", {
          headers: same,
          data: { kind: "blocked", id: domainId },
        });
      await request.delete(`/api/admin/smartlinks/${link.id}`, {
        headers: same,
        data: { confirm: link.id },
      });
    }
  });

  test("TOTP enrollment, one-time recovery codes and administrator session revocation work", async ({
    request,
    baseURL,
  }) => {
    const setup = await request.post("/api/admin/security/mfa", {
      headers: same,
      data: { action: "setup" },
    });
    await expectApiStatus(setup, 200, "Start MFA enrollment");
    const setupBody = await setup.json();
    const staleSecret = String(setupBody.secret);
    let secret = staleSecret;
    expect(String(setupBody.uri)).toContain("otpauth://totp/");
    const db = sql();
    try {
      const rotatedSetup = await request.post("/api/admin/security/mfa", {
        headers: same,
        data: { action: "setup" },
      });
      await expectApiStatus(rotatedSetup, 200, "Rotate pending MFA setup");
      const rotatedBody = await rotatedSetup.json();
      secret = String(rotatedBody.secret);
      expect(secret).not.toBe(staleSecret);
      const staleEnable = await request.post("/api/admin/security/mfa", {
        headers: same,
        data: { action: "enable", code: totpCode(staleSecret) },
      });
      await expectApiStatus(staleEnable, 400, "Reject superseded authenticator setup");
      const pending = (
        await db`
        SELECT secret_ciphertext,pending_secret_ciphertext,enabled_at
        FROM admin_mfa WHERE actor_email=${ownerEmail}
      `
      )[0] as {
        secret_ciphertext: string | null;
        pending_secret_ciphertext: string | null;
        enabled_at: Date | string | null;
      };
      expect(pending.pending_secret_ciphertext).toMatch(/^v1\./);
      expect(pending.pending_secret_ciphertext).not.toBe(secret);

      const enabled = await request.post("/api/admin/security/mfa", {
        headers: same,
        data: { action: "enable", code: totpCode(secret) },
      });
      await expectApiStatus(enabled, 200, "Enable MFA");
      const recoveryCodes = (await enabled.json()).recoveryCodes as string[];
      expect(recoveryCodes).toHaveLength(10);
      expect(
        recoveryCodes.every((code) =>
          /^[A-Fa-f0-9]{4}(?:-[A-Fa-f0-9]{4}){2}$/.test(code),
        ),
      ).toBe(true);
      const enabledRow = (
        await db`
        SELECT secret_ciphertext,pending_secret_ciphertext,enabled_at,failed_attempts
        FROM admin_mfa WHERE actor_email=${ownerEmail}
      `
      )[0] as {
        secret_ciphertext: string | null;
        pending_secret_ciphertext: string | null;
        enabled_at: Date | string | null;
        failed_attempts: number;
      };
      expect(enabledRow.secret_ciphertext).toMatch(/^v1\./);
      expect(enabledRow.secret_ciphertext).not.toBe(secret);
      expect(enabledRow.pending_secret_ciphertext).toBeNull();
      expect(enabledRow.enabled_at).toBeTruthy();
      expect(Number(enabledRow.failed_attempts)).toBe(0);
      const storedRecoveryCodes = await db`
        SELECT code_hash,used_at FROM admin_mfa_recovery_codes
        WHERE actor_email=${ownerEmail} ORDER BY id
      `;
      expect(storedRecoveryCodes).toHaveLength(10);
      expect(
        storedRecoveryCodes.every(
          (row) => /^[a-f0-9]{64}$/.test(row.code_hash) && row.used_at === null,
        ),
      ).toBe(true);

      const totpLoginHeaders = {
        Origin: baseURL!,
        "x-smartlink-test-login-scope": `security-db-totp-${randomUUID()}`,
      };
      const rejectedLogin = await request.post("/api/admin/login", {
        headers: totpLoginHeaders,
        data: {
          email: ownerEmail,
          password: process.env.SMARTLINK_TEST_ADMIN_PASSWORD,
          website: "",
          otp: "not-a-valid-code",
        },
      });
      await expectApiStatus(rejectedLogin, 401, "Reject an invalid TOTP");
      expect(
        Number(
          (
            await db`
        SELECT failed_attempts FROM admin_mfa WHERE actor_email=${ownerEmail}
      `
          )[0].failed_attempts,
        ),
      ).toBe(1);

      const totpLogin = await request.post("/api/admin/login", {
        headers: totpLoginHeaders,
        data: {
          email: ownerEmail,
          password: process.env.SMARTLINK_TEST_ADMIN_PASSWORD,
          website: "",
          otp: totpCode(secret),
        },
      });
      await expectApiStatus(totpLogin, 200, "Login with TOTP");
      expect(
        Number(
          (
            await db`
        SELECT failed_attempts FROM admin_mfa WHERE actor_email=${ownerEmail}
      `
          )[0].failed_attempts,
        ),
      ).toBe(0);
      const mfaAudit = await db`
        SELECT action FROM admin_audit_events
        WHERE actor_email=${ownerEmail} AND action IN ('mfa_enabled','sessions_revoked')
        ORDER BY id DESC LIMIT 2
      `;
      expect(mfaAudit.map((row) => row.action)).toEqual(
        expect.arrayContaining(["mfa_enabled", "sessions_revoked"]),
      );

      const recoveryLogin = await request.post("/api/admin/login", {
        headers: totpLoginHeaders,
        data: {
          email: ownerEmail,
          password: process.env.SMARTLINK_TEST_ADMIN_PASSWORD,
          website: "",
          otp: recoveryCodes[0],
        },
      });
      await expectApiStatus(recoveryLogin, 200, "Login with recovery code");
      const consumedHash = recoveryCodeHash(recoveryCodes[0]);
      const consumed = (
        await db`
        SELECT used_at FROM admin_mfa_recovery_codes
        WHERE actor_email=${ownerEmail} AND code_hash=${consumedHash}::char(64)
      `
      )[0] as { used_at: Date | string | null } | undefined;
      expect(consumed?.used_at).toBeTruthy();

      const reusedRecovery = await request.post("/api/admin/login", {
        headers: totpLoginHeaders,
        data: {
          email: ownerEmail,
          password: process.env.SMARTLINK_TEST_ADMIN_PASSWORD,
          website: "",
          otp: recoveryCodes[0],
        },
      });
      await expectApiStatus(reusedRecovery, 401, "Reject reused recovery code");

      const sessionList = await request.get("/api/admin/sessions");
      await expectApiStatus(sessionList, 200, "Read admin sessions");
      const sessions = (await sessionList.json()).sessions as Array<{
        id: string;
        isCurrent: boolean;
      }>;
      const other = sessions.find((session) => !session.isCurrent);
      if (other) {
        const revoked = await request.post("/api/admin/sessions", {
          headers: same,
          data: { action: "revoke", sessionId: other.id },
        });
        await expectApiStatus(revoked, 200, "Revoke admin session");
      }

      const disabled = await request.post("/api/admin/security/mfa", {
        headers: same,
        data: { action: "disable", code: totpCode(secret) },
      });
      await expectApiStatus(disabled, 200, "Disable MFA");
      const disabledRow = (
        await db`
        SELECT secret_ciphertext,pending_secret_ciphertext,enabled_at
        FROM admin_mfa WHERE actor_email=${ownerEmail}
      `
      )[0] as {
        secret_ciphertext: string | null;
        pending_secret_ciphertext: string | null;
        enabled_at: Date | string | null;
      };
      expect(disabledRow).toEqual({
        secret_ciphertext: null,
        pending_secret_ciphertext: null,
        enabled_at: null,
      });
      expect(
        Number(
          (
            await db`
        SELECT count(*)::int AS count FROM admin_mfa_recovery_codes
        WHERE actor_email=${ownerEmail}
      `
          )[0].count,
        ),
      ).toBe(0);
      expect(
        Number(
          (
            await db`
        SELECT count(*)::int AS count FROM admin_audit_events
        WHERE actor_email=${ownerEmail} AND action='mfa_disabled'
      `
          )[0].count,
        ),
      ).toBeGreaterThan(0);
    } finally {
      const status = await request.get("/api/admin/security/mfa");
      if (status.ok() && (await status.json()).enabled) {
        await request.post("/api/admin/security/mfa", {
          headers: same,
          data: { action: "disable", code: totpCode(secret) },
        });
      }
    }
  });

  test("visitor deletion request with a first-party browser cookie enters verified owner review", async ({
    request,
  }) => {
    const link = await newLink(request);
    try {
      const token = await opening(request, link.slug);
      await accept(request, token);
      const cookie = (await request.storageState()).cookies.find(
        (item) => item.name === "smartlink_visitor",
      );
      expect(cookie).toBeTruthy();
      const submitted = await request.post("/api/privacy/deletion-requests", {
        headers: same,
        data: {
          email: "privacy-request@example.test",
          note: "Stage C cookie-bound deletion workflow test.",
        },
      });
      await expectApiStatus(submitted, 201, "Submit visitor deletion request");
      const body = await submitted.json();
      expect(body.status).toBe("verified");
      const completed = await request.patch(
        `/api/admin/security/deletion-requests/${body.requestId}`,
        {
          headers: same,
          data: { action: "complete", recordIds: [] },
        },
      );
      await expectApiStatus(completed, 200, "Complete verified deletion request");
      expect((await completed.json()).completed).toBe(true);
    } finally {
      await request.delete(`/api/admin/smartlinks/${link.id}`, {
        headers: same,
        data: { confirm: link.id },
      });
    }
  });
});
