import { expect, test } from "@playwright/test";
import { GET as echo } from "../src/app/api/nexora-echo/route";
import { GET as serviceWorker } from "../src/app/nexora-sw.js/route";

test("nexora echo echoes a bounded request id and never caches", async () => {
  const response = echo(
    new Request("https://ua-checker.vercel.app/api/nexora-echo?id=page-abc_123"),
  );
  expect(response.headers.get("cache-control")).toContain("no-store");
  const body = await response.json();
  expect(body.id).toBe("page-abc_123");
  // Outside Vercel there is no trusted egress header, so ip stays null
  // rather than trusting a caller-supplied forwarding header.
  expect(body.ip).toBeNull();
  expect(typeof body.ts).toBe("string");

  const rejected = echo(
    new Request("https://ua-checker.vercel.app/api/nexora-echo?id=<script>"),
  );
  expect((await rejected.json()).id).toBeNull();
});

test("nexora service worker script only answers echo messages", async () => {
  const response = serviceWorker();
  expect(response.headers.get("content-type")).toContain("text/javascript");
  expect(response.headers.get("cache-control")).toContain("no-store");
  const script = await response.text();
  expect(script).toContain("/api/nexora-echo");
  expect(script).not.toContain('addEventListener("fetch"');
});
