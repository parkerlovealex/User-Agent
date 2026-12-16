import test from "node:test";
import assert from "node:assert/strict";
import {
  robotsAllows,
  robotsCrawlDelaySeconds,
} from "../src/lib/safe-remote-url.ts";

test("robots crawl-delay is read from the wildcard group", () => {
  const policy = "User-agent: *\nDisallow: /private\nCrawl-delay: 12\n";
  assert.equal(robotsAllows(policy, "/w/rest.php/v1/search/page", "CPA-Smartlink-DeviceResearch"), true);
  assert.equal(robotsCrawlDelaySeconds(policy, "CPA-Smartlink-DeviceResearch"), 12);
});

test("specific research-agent crawl-delay is honored over a shorter wildcard delay", () => {
  const policy = [
    "User-agent: *",
    "Crawl-delay: 8",
    "",
    "User-agent: CPA-Smartlink-DeviceResearch",
    "Crawl-delay: 21",
  ].join("\n");
  assert.equal(robotsCrawlDelaySeconds(policy, "CPA-Smartlink-DeviceResearch"), 21);
});

test("robots disallow rule is evaluated for the exact REST endpoint", () => {
  const policy = "User-agent: *\nDisallow: /w/rest.php/v1/page/\n";
  assert.equal(robotsAllows(policy, "/w/rest.php/v1/search/page", "CPA-Smartlink-DeviceResearch"), true);
  assert.equal(robotsAllows(policy, "/w/rest.php/v1/page/Some_Device", "CPA-Smartlink-DeviceResearch"), false);
});

test("missing crawl-delay defaults to zero", () => {
  assert.equal(robotsCrawlDelaySeconds("User-agent: *\nAllow: /\n", "CPA-Smartlink-DeviceResearch"), 0);
});


test(
  "current English Wikipedia robots policy blocks its REST research endpoints",
  () => {
    const policy = [
      "User-agent: *",
      "Allow: /w/api.php?action=mobileview&",
      "Allow: /w/load.php?",
      "Disallow: /w/",
      "Disallow: /api/",
    ].join("\n");
    assert.equal(
      robotsAllows(
        policy,
        "/w/rest.php/v1/search/page",
        "CPA-Smartlink-DeviceResearch",
      ),
      false,
    );
    assert.equal(
      robotsAllows(
        policy,
        "/w/rest.php/v1/page/Some_Device",
        "CPA-Smartlink-DeviceResearch",
      ),
      false,
    );
    assert.equal(
      robotsAllows(policy, "/w/api.php", "CPA-Smartlink-DeviceResearch"),
      false,
    );
    assert.equal(
      robotsAllows(policy, "/wiki/Main_Page", "CPA-Smartlink-DeviceResearch"),
      true,
    );
  },
);
