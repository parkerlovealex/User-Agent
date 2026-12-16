import { expect, test } from "@playwright/test";
import {
  isValidAutomaticSlug,
  isValidCustomAlias,
  PUBLIC_AUTO_SLUG_CAPACITY,
  PUBLIC_SLUG_ALPHABET,
  isReservedRoute,
} from "../src/lib/shortener-shared";
import {
  generateAutomaticSlug,
  publicDestinationUrl,
} from "../src/lib/shortener-rules";

test("the approved alphabet and four-character capacity are exact", () => {
  expect(PUBLIC_SLUG_ALPHABET).toBe("34679CdfHjKmnPrUvWxY");
  expect(PUBLIC_AUTO_SLUG_CAPACITY).toBe(67_200);
});

test("automatic slugs are four characters with all three character classes", () => {
  for (let index = 0; index < 500; index++) {
    const slug = generateAutomaticSlug();
    expect(isValidAutomaticSlug(slug)).toBe(true);
    expect(slug).toHaveLength(4);
    expect(slug).toMatch(/[A-Z]/);
    expect(slug).toMatch(/[a-z]/);
    expect(slug).toMatch(/[0-9]/);
    expect(
      [...slug].every((character) => PUBLIC_SLUG_ALPHABET.includes(character)),
    ).toBe(true);
  }
});

test("custom aliases accept 4–7 ASCII letters or numbers and reject invalid values", () => {
  expect(isValidCustomAlias("adjd")).toBe(true);
  expect(isValidCustomAlias("Jdjd")).toBe(true);
  expect(isValidCustomAlias("Cdf3HjK")).toBe(true);
  expect(isValidCustomAlias("Cdf")).toBe(false);
  expect(isValidCustomAlias("Cdf3HjKx")).toBe(false);
  expect(isValidCustomAlias("a_dj")).toBe(false);
  expect(isValidCustomAlias("ad j")).toBe(false);
  expect(isValidCustomAlias(" adjd")).toBe(false);
  expect(isValidCustomAlias("adjd ")).toBe(false);
  expect(isValidCustomAlias("ad!j")).toBe(false);
  expect(isValidCustomAlias("admin")).toBe(false);
  expect(isValidCustomAlias("API")).toBe(false);
  expect(isReservedRoute("API")).toBe(true);
});

test("public destination validation rejects local and private targets", () => {
  for (const url of [
    "http://localhost",
    "http://printer.local",
    "http://127.0.0.1",
    "http://10.0.0.1",
    "http://172.16.0.1",
    "http://192.168.1.1",
    "http://192.0.2.1",
    "http://203.0.113.1",
    "http://168.63.129.16",
    "http://169.254.169.254/latest/meta-data",
    "http://[::1]/",
    "http://[fc00::1]/",
    "http://[2001:db8::1]/",
    "http://[2002:7f00:1::1]/",
    "http://metadata.google.internal/",
    "file:///etc/passwd",
    "https://user:pass@example.com/",
  ]) {
    expect(publicDestinationUrl(url), url).toBeNull();
  }
  expect(publicDestinationUrl("https://example.com/path")).toBe(
    "https://example.com/path",
  );
});
