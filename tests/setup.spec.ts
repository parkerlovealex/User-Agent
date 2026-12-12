import { test, expect } from "@playwright/test";
import { mkdir } from "node:fs/promises";
test("owner login issues a protected session", async ({ request, baseURL }) => {
  if (!process.env.SMARTLINK_TEST_DATABASE_URL)
    throw new Error(
      "Configure a disposable SMARTLINK_TEST_DATABASE_URL or run npm run test:local.",
    );
  const response = await request.post("/api/admin/login", {
    headers: { Origin: baseURL! },
    data: {
      email: "owner@example.test",
      password: process.env.SMARTLINK_TEST_ADMIN_PASSWORD,
      website: "",
    },
  });
  expect(response.status()).toBe(200);
  const cookie = response.headers()["set-cookie"];
  expect(cookie).toMatch(/HttpOnly/i);
  expect(cookie).toMatch(/SameSite=strict/i);
  await mkdir("test-results/.auth", { recursive: true });
  await request.storageState({ path: "test-results/.auth/owner.json" });
});
