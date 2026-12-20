import test from "node:test";
import assert from "node:assert/strict";
import {
  hashPostbackSecret,
  signPostbackBody,
  verifyPostbackSignature,
} from "../src/lib/postback-security.mjs";
test("postback signature authenticates exact raw body and secret hash", () => {
  const secret = "a".repeat(64),
    body = '{"goalId":"abc","value":12}',
    timestamp = "1797770000",
    hash = hashPostbackSecret(secret),
    sig = signPostbackBody(secret, body, timestamp);
  assert.equal(verifyPostbackSignature(secret, body, timestamp, sig, hash), true);
  assert.equal(
    verifyPostbackSignature(secret, body + " ", timestamp, sig, hash),
    false,
  );
  assert.equal(verifyPostbackSignature(secret, body, "1797770001", sig, hash), false);
  assert.equal(
    verifyPostbackSignature("b".repeat(64), body, timestamp, sig, hash),
    false,
  );
});
test("postback rejects malformed signatures and short secrets", () => {
  assert.equal(
    verifyPostbackSignature("short", "{}", "1797770000", "bad", "0".repeat(64)),
    false,
  );
});
