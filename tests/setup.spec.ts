import { mkdir } from "node:fs/promises";
import { test, expect } from "@playwright/test";
import { resetTestAdminLoginBuckets } from "./support/admin-login-rate-limit";

test(
  "owner login issues a protected session in the active isolated test bucket",
  async ({ request, baseURL }) => {
    if (!process.env.SMARTLINK_TEST_DATABASE_URL) {
      throw new Error(
        "Configure a disposable SMARTLINK_TEST_DATABASE_URL or run npm run test:local.",
      );
    }

    // Clear only this run's hashed login buckets. The real five-attempt limit
    // remains active inside this namespace and production buckets are untouched.
    await resetTestAdminLoginBuckets({ required: true });

    const response = await request.post("/api/admin/login", {
      headers: { Origin: baseURL! },
      data: {
        email: "owner@example.test",
        password: process.env.SMARTLINK_TEST_ADMIN_PASSWORD,
        website: "",
      },
    });

    expect(
      response.headers()["x-smartlink-test-login-rate-limit-scope"],
    ).toBe(
      `playwright:${process.env.SMARTLINK_TEST_LOGIN_RATE_LIMIT_RUN}:`,
    );
    expect(response.status(), await response.text()).toBe(200);
    const cookie = response.headers()["set-cookie"];
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=strict/i);
    await mkdir("test-results/.auth", { recursive: true });
    await request.storageState({ path: "test-results/.auth/owner.json" });
  },
);

