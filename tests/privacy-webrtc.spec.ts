import { expect, test, type Page } from "@playwright/test";
import { readCandidate } from "../src/lib/privacy-diagnostics";

async function installPeerFixture(page: Page, mode: "complete" | "pending" | "failed") {
  await page.addInitScript((scenario) => {
    class PeerFixture {
      onicecandidate:
        ((event: { candidate: { candidate: string } | null }) => void) | null = null;
      onicegatheringstatechange: (() => void) | null = null;
      signalingState = "stable";
      constructor(config: RTCConfiguration) {
        document.documentElement.dataset.peerCreated = "yes";
        document.documentElement.dataset.iceServers = JSON.stringify(config.iceServers);
      }
      createDataChannel() {
        return {};
      }
      async createOffer() {
        if (scenario === "failed") throw new Error("Fixture failure");
        return { type: "offer", sdp: "" };
      }
      async setLocalDescription() {
        if (scenario !== "complete") return;
        const candidate = "candidate:1 1 udp 123 192.0.2.1 5000 typ host";
        this.onicecandidate?.({ candidate: { candidate } });
        this.onicecandidate?.({ candidate: { candidate } });
        this.onicecandidate?.({ candidate: null });
      }
      close() {
        this.signalingState = "closed";
        document.documentElement.dataset.peerClosed = "yes";
      }
    }
    Object.defineProperty(window, "RTCPeerConnection", {
      configurable: true,
      value: PeerFixture,
    });
  }, mode);
}

async function openTool(page: Page) {
  await page.goto("/tools/privacy-webrtc");
  await page.getByRole("button", { name: "Agree & Continue" }).click();
  await expect(
    page.getByRole("heading", { name: "Privacy and WebRTC", exact: true }),
  ).toBeVisible();
}

test("candidate parser validates addresses and preserves mDNS names without resolution", () => {
  expect(readCandidate("candidate:1 1 udp 123 192.0.2.1 5000 typ host")).toEqual({
    address: "192.0.2.1",
    kind: "host / IPv4",
  });
  expect(
    readCandidate("candidate:1 1 udp 123 2001:0db8:0:0:0:0:0:1 5000 typ host"),
  ).toEqual({ address: "2001:db8::1", kind: "host / IPv6" });
  expect(readCandidate("candidate:1 1 udp 123 hidden-id.local 5000 typ host")).toEqual({
    address: "hidden-id.local",
    kind: "host / mDNS name",
  });
  expect(readCandidate("candidate:1 1 udp 123 example.com 5000 typ host")).toBeNull();
  expect(readCandidate("candidate:1 1 udp 123 999.0.0.1 5000 typ host")).toBeNull();
  expect(readCandidate("candidate:1 1 udp 123 192.0.2.1 5000 typ unknown")).toBeNull();
});

test("consent and explicit activation are required before WebRTC probing", async ({
  page,
}) => {
  const outgoing: string[] = [];
  page.on("request", (request) => {
    outgoing.push(`${request.url()} ${request.postData() ?? ""}`);
  });
  await installPeerFixture(page, "complete");
  await page.goto("/tools/privacy-webrtc");
  await expect(
    page.getByRole("heading", { name: "Before you use the checker" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Run privacy diagnostics" }),
  ).toHaveCount(0);
  await expect(page.locator("html")).not.toHaveAttribute("data-peer-created", "yes");
  await page.getByRole("button", { name: "Agree & Continue" }).click();
  await expect(page.locator("#ice-status")).toHaveText("Not tested");
  await expect(page.locator("html")).not.toHaveAttribute("data-peer-created", "yes");
  await page.getByRole("button", { name: "Run privacy diagnostics" }).click();
  await expect(page.locator("#ice-status")).toHaveText("Gathering completed");
  await expect(page.locator("html")).toHaveAttribute("data-ice-servers", "[]");
  await expect(page.locator("html")).toHaveAttribute("data-peer-closed", "yes");
  await expect(page.getByText("192.0.2.1", { exact: true })).toHaveCount(1);
  await expect(
    page
      .getByRole("region", { name: "Tests requiring external infrastructure" })
      .getByText("Not tested", { exact: true }),
  ).toHaveCount(3);
  for (const width of [320, 360, 768, 1280, 1536, 2560]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    ).toBe(true);
  }
  expect(outgoing.some((request) => request.includes("192.0.2.1"))).toBe(false);
});

test("pending gathering can be cancelled and closes the peer", async ({ page }) => {
  await installPeerFixture(page, "pending");
  await openTool(page);
  await page.getByRole("button", { name: "Run privacy diagnostics" }).click();
  await page.getByRole("button", { name: "Cancel test" }).click();
  await expect(page.locator("#ice-status")).toHaveText("Test cancelled");
  await expect(page.locator("html")).toHaveAttribute("data-peer-closed", "yes");
});

test("failed gathering is inconclusive and closes the peer", async ({ page }) => {
  await installPeerFixture(page, "failed");
  await openTool(page);
  await page.getByRole("button", { name: "Run privacy diagnostics" }).click();
  await expect(page.locator("#ice-status")).toHaveText(
    "Gathering failed — result inconclusive",
  );
  await expect(page.locator("html")).toHaveAttribute("data-peer-closed", "yes");
});

test("timeout reports incomplete observations rather than a clean result", async ({
  page,
}) => {
  await installPeerFixture(page, "pending");
  await openTool(page);
  await page.getByRole("button", { name: "Run privacy diagnostics" }).click();
  await expect(page.locator("#ice-status")).toHaveText(
    "Timed out — partial observations only",
  );
  await expect(page.locator("html")).toHaveAttribute("data-peer-closed", "yes");
});

test("unavailable API is reported without inventing addresses", async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, "RTCPeerConnection", {
      configurable: true,
      value: undefined,
    }),
  );
  await openTool(page);
  await page.getByRole("button", { name: "Run privacy diagnostics" }).click();
  await expect(page.locator("#ice-status")).toHaveText("WebRTC API unavailable");
  await expect(page.getByText("Exposed address or name", { exact: true })).toHaveCount(
    0,
  );
});

test("leaving the tool cancels gathering and does not retain results on return", async ({
  page,
}) => {
  await installPeerFixture(page, "pending");
  await openTool(page);
  await page.getByRole("button", { name: "Run privacy diagnostics" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-peer-created", "yes");
  const navigation = page.getByRole("navigation", { name: "Diagnostic tools" });
  await navigation.getByRole("link", { name: "Subnet calculator" }).click();
  await expect(page.getByRole("heading", { name: "Subnet calculator" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-peer-closed", "yes");
  await navigation.getByRole("link", { name: "Privacy and WebRTC" }).click();
  await expect(page.locator("#ice-status")).toHaveText("Not tested");
});
