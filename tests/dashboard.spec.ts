import { expect, test } from "@playwright/test";

test("admin dashboard exposes the 2.4.0 operational metrics", async ({ page }) => {
  await page.goto("/admin");
  await expect(
    page.getByRole("heading", { name: "Dashboard", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Platform operations" }),
  ).toBeVisible();

  const labels = [
    "Expired links",
    "Archived links",
    "Completed visits",
    "QR-attributed completed visits",
    "QR codes created",
    "QR downloads",
    "Public creations today",
    "Bulk import jobs",
    "Bulk jobs in progress",
    "Suspicious / quarantined links",
    "Security events (90 days)",
    "Database health",
    "Database size",
  ];
  for (const label of labels) {
    await expect(page.getByText(label, { exact: true })).toBeVisible();
  }

  await expect(page.locator(".dashboard-metrics .metric")).toHaveCount(16);
  await expect(
    page.locator(".dashboard-platform-metrics .metric"),
  ).toHaveCount(13);
});
