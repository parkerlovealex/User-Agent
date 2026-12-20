import test from "node:test";
import assert from "node:assert/strict";
import { matchRedirectRule } from "../src/lib/redirect-rules-core.mjs";

const rules = [
  {
    id: "first",
    position: 0,
    deviceType: "mobile",
    os: null,
    country: "US",
    language: null,
    destinationUrl: "https://mobile.example/path",
  },
  {
    id: "second",
    position: 1,
    deviceType: null,
    os: "android",
    country: null,
    language: null,
    destinationUrl: "https://android.example/",
  },
];
test("redirect rules are first-match-wins and preserve rule order", () => {
  const result = matchRedirectRule(rules, {
    deviceType: "mobile",
    os: "android",
    country: "US",
    language: "en",
  });
  assert.equal(result.rule?.id, "first");
  assert.equal(result.destinationUrl, "https://mobile.example/path");
});
test("redirect simulator falls back to default when no rule matches", () => {
  const result = matchRedirectRule(rules, {
    deviceType: "desktop",
    os: "windows",
    country: "GB",
    language: "en",
  });
  assert.equal(result.rule, null);
  assert.equal(result.destinationUrl, null);
  assert.match(result.reason, /default destination/);
});
