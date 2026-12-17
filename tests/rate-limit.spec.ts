import { expect, test } from "@playwright/test";
import {
  adminLoginRateLimitBucketKey,
  getPublicShortenerTestRateLimitScope,
  publicShortenerRateLimitBucketKey,
} from "../src/lib/rate-limit";

const runA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const runB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

test("admin login rate-limit keys are isolated by the active test-run UUID", () => {
  const key = "admin-ip:unknown";
  const first = adminLoginRateLimitBucketKey(key, {
    SMARTLINK_TEST_MODE: "1",
    SMARTLINK_TEST_LOGIN_RATE_LIMIT_RUN: runA,
  });
  const second = adminLoginRateLimitBucketKey(key, {
    SMARTLINK_TEST_MODE: "1",
    SMARTLINK_TEST_LOGIN_RATE_LIMIT_RUN: runB,
  });

  expect(first).toBe(`playwright:${runA}:${key}`);
  expect(second).toBe(`playwright:${runB}:${key}`);
  expect(first).not.toBe(second);
});

test("production login rate-limit keys ignore test namespace variables", () => {
  expect(
    adminLoginRateLimitBucketKey("admin-account:owner@example.test", {
      SMARTLINK_TEST_MODE: undefined,
      SMARTLINK_TEST_LOGIN_RATE_LIMIT_RUN: runA,
    }),
  ).toBe("admin-account:owner@example.test");
});

test("test mode fails closed when the per-run UUID is missing or invalid", () => {
  expect(() =>
    adminLoginRateLimitBucketKey("admin-ip:unknown", {
      SMARTLINK_TEST_MODE: "1",
      SMARTLINK_TEST_LOGIN_RATE_LIMIT_RUN: undefined,
    }),
  ).toThrow(/requires a valid SMARTLINK_TEST_LOGIN_RATE_LIMIT_RUN UUID/);
});

test("test-only login scopes isolate workflows without changing production keys", () => {
  const key = "admin-account:owner@example.test";
  const scoped = adminLoginRateLimitBucketKey(
    key,
    {
      SMARTLINK_TEST_MODE: "1",
      SMARTLINK_TEST_LOGIN_RATE_LIMIT_RUN: runA,
    },
    "security-db-totp",
  );
  expect(scoped).toBe(`playwright:${runA}:case:security-db-totp:${key}`);
  expect(
    adminLoginRateLimitBucketKey(
      key,
      {
        SMARTLINK_TEST_MODE: undefined,
        SMARTLINK_TEST_LOGIN_RATE_LIMIT_RUN: runA,
      },
      "security-db-totp",
    ),
  ).toBe(key);
  expect(() =>
    adminLoginRateLimitBucketKey(
      key,
      {
        SMARTLINK_TEST_MODE: "1",
        SMARTLINK_TEST_LOGIN_RATE_LIMIT_RUN: runA,
      },
      "invalid scope with spaces",
    ),
  ).toThrow(/Invalid test-only administrator login scope/);
});

test(
  "public shortener rate-limit keys are isolated by the active test-run UUID",
  () => {
    const key = "public-shortener-create:unknown";
    const first = publicShortenerRateLimitBucketKey(key, {
      SMARTLINK_TEST_MODE: "1",
      SMARTLINK_TEST_PUBLIC_SHORTENER_RATE_LIMIT_RUN: runA,
    });
    const second = publicShortenerRateLimitBucketKey(key, {
      SMARTLINK_TEST_MODE: "1",
      SMARTLINK_TEST_PUBLIC_SHORTENER_RATE_LIMIT_RUN: runB,
    });

    expect(first).toBe(`playwright:${runA}:${key}`);
    expect(second).toBe(`playwright:${runB}:${key}`);
    expect(first).not.toBe(second);
    expect(
      publicShortenerRateLimitBucketKey("public-shortener-availability:unknown", {
        SMARTLINK_TEST_MODE: "1",
        SMARTLINK_TEST_PUBLIC_SHORTENER_RATE_LIMIT_RUN: runA,
      }),
    ).toBe(`playwright:${runA}:public-shortener-availability:unknown`);
    expect(
      publicShortenerRateLimitBucketKey("public-shortener-report:unknown", {
        SMARTLINK_TEST_MODE: "1",
        SMARTLINK_TEST_PUBLIC_SHORTENER_RATE_LIMIT_RUN: runA,
      }),
    ).toBe(`playwright:${runA}:public-shortener-report:unknown`);
  },
);

test("public shortener rate-limit keys isolate each Playwright project/test scope", () => {
  const key = "public-shortener-create:unknown";
  const env = {
    SMARTLINK_TEST_MODE: "1",
    SMARTLINK_TEST_PUBLIC_SHORTENER_RATE_LIMIT_RUN: runA,
  };
  const iosScope = publicShortenerRateLimitBucketKey(key, env, "ios-qr-test");
  const chromiumScope = publicShortenerRateLimitBucketKey(
    key,
    env,
    "chromium-qr-test",
  );

  expect(iosScope).toBe(`playwright:${runA}:case:ios-qr-test:${key}`);
  expect(chromiumScope).toBe(`playwright:${runA}:case:chromium-qr-test:${key}`);
  expect(iosScope).not.toBe(chromiumScope);
  expect(() => publicShortenerRateLimitBucketKey(key, env, "invalid scope"))
    .toThrow(/Invalid test-only public shortener rate-limit scope/);
});

test("public shortener scope header is required only in explicit test mode", () => {
  const testEnv = {
    SMARTLINK_TEST_MODE: "1",
    SMARTLINK_TEST_PUBLIC_SHORTENER_RATE_LIMIT_RUN: runA,
  };
  expect(
    getPublicShortenerTestRateLimitScope(
      new Headers({ "x-smartlink-test-public-shortener-scope": "ios-qr-test" }),
      testEnv,
    ),
  ).toBe("ios-qr-test");
  expect(() => getPublicShortenerTestRateLimitScope(new Headers(), testEnv)).toThrow(
    /requires a valid x-smartlink-test-public-shortener-scope header/,
  );
  expect(
    getPublicShortenerTestRateLimitScope(
      new Headers({ "x-smartlink-test-public-shortener-scope": "ios-qr-test" }),
      {
        SMARTLINK_TEST_MODE: undefined,
        SMARTLINK_TEST_PUBLIC_SHORTENER_RATE_LIMIT_RUN: runA,
      },
    ),
  ).toBeUndefined();
});

test(
  "production public shortener rate-limit keys ignore test namespace variables",
  () => {
    expect(
      publicShortenerRateLimitBucketKey(
        "public-shortener-create:unknown",
        {
          SMARTLINK_TEST_MODE: undefined,
          SMARTLINK_TEST_PUBLIC_SHORTENER_RATE_LIMIT_RUN: runA,
        },
        "ios-qr-test",
      ),
    ).toBe("public-shortener-create:unknown");
  },
);

test("public shortener test mode fails closed without a valid run UUID", () => {
  expect(() =>
    publicShortenerRateLimitBucketKey("public-shortener-create:unknown", {
      SMARTLINK_TEST_MODE: "1",
      SMARTLINK_TEST_PUBLIC_SHORTENER_RATE_LIMIT_RUN: undefined,
    }),
  ).toThrow(
    /requires a valid SMARTLINK_TEST_PUBLIC_SHORTENER_RATE_LIMIT_RUN UUID/,
  );
  expect(() =>
    publicShortenerRateLimitBucketKey("public-shortener-create:unknown", {
      SMARTLINK_TEST_MODE: "1",
      SMARTLINK_TEST_PUBLIC_SHORTENER_RATE_LIMIT_RUN: "not-a-uuid",
    }),
  ).toThrow(
    /requires a valid SMARTLINK_TEST_PUBLIC_SHORTENER_RATE_LIMIT_RUN UUID/,
  );
});
