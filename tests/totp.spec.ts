import { test, expect } from "@playwright/test";
import { encodeBase32, totpCode, verifyTotp } from "../src/lib/totp-core";

test.describe("2.4.0 Stage C — administrator TOTP", () => {
  test("base32 encoding follows RFC 4648", () => {
    expect(encodeBase32(Buffer.from("foobar"))).toBe("MZXW6YTBOI");
  });

  test("TOTP uses RFC 6238 SHA-1 six-digit truncation and accepts only a one-step drift", () => {
    const secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
    expect(totpCode(secret, 59_000)).toBe("287082");
    expect(verifyTotp(secret, "287082", 59_000)).toBe(true);
    expect(verifyTotp(secret, "287082", 59_000 + 30_000)).toBe(true);
    expect(verifyTotp(secret, "000000", 59_000)).toBe(false);
    expect(verifyTotp(secret, "287082x", 59_000)).toBe(false);
  });
});
