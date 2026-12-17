import { test, expect } from "@playwright/test";
import {
  advanceRedirect,
  createPinnedLookup,
  extractOpenGraph,
  isPublicIpAddress,
  parsePublicHttpUrl,
  parseRedirectTarget,
  robotsAllows,
  validateResolvedAddresses,
} from "../src/lib/safe-remote-url";
import { domainMatches, normalizeDomain } from "../src/lib/security-domain-core";

test.describe("2.4.0 Stage C — SSRF and domain policy", () => {
  test("rejects private, loopback, link-local, shared, documentation and multicast IPv4 ranges", () => {
    for (const ip of [
      "0.0.0.0",
      "10.1.2.3",
      "100.64.0.1",
      "127.0.0.1",
      "169.254.169.254",
      "172.16.0.1",
      "172.31.255.255",
      "192.0.2.10",
      "192.168.1.1",
      "198.18.0.1",
      "198.51.100.8",
      "203.0.113.8",
      "224.0.0.1",
      "240.0.0.1",
    ])
      expect(isPublicIpAddress(ip), ip).toBe(false);
    expect(isPublicIpAddress("8.8.8.8")).toBe(true);
    expect(isPublicIpAddress("1.1.1.1")).toBe(true);
  });

  test("accepts only global-unicast IPv6 and rejects mapped/private/documentation ranges", () => {
    for (const ip of [
      "::",
      "::1",
      "::ffff:127.0.0.1",
      "fc00::1",
      "fd12::1",
      "fe80::1",
      "ff02::1",
      "2001:db8::1",
      "2002::1",
      "3fff::1",
    ])
      expect(isPublicIpAddress(ip), ip).toBe(false);
    expect(isPublicIpAddress("2606:4700:4700::1111")).toBe(true);
    expect(isPublicIpAddress("2001:4860:4860::8888")).toBe(true);
  });

  test("rejects unsafe URL schemes, credentials, localhost, private IPs and non-standard ports", () => {
    expect(parsePublicHttpUrl("https://example.com/path").hostname).toBe("example.com");
    for (const url of [
      "file:///etc/passwd",
      "ftp://example.com/",
      "http://localhost/",
      "http://127.0.0.1/",
      "http://10.0.0.1/",
      "http://169.254.169.254/latest/meta-data/",
      "https://user:pass@example.com/",
      "https://example.com:8443/",
      "https://service.internal/",
      "https://printer.local/",
      "http://intranet/",
    ])
      expect(() => parsePublicHttpUrl(url)).toThrow();
  });

  test("normalizes domain rules and matches exact hosts or subdomains only", () => {
    expect(normalizeDomain(" Example.COM. ")).toBe("example.com");
    expect(normalizeDomain("https://example.com/path")).toBeNull();
    expect(normalizeDomain("localhost")).toBeNull();
    expect(normalizeDomain("127.0.0.1")).toBeNull();
    expect(domainMatches("example.com", "example.com")).toBe(true);
    expect(domainMatches("a.b.example.com", "example.com")).toBe(true);
    expect(domainMatches("badexample.com", "example.com")).toBe(false);
    expect(domainMatches("example.com.evil.test", "example.com")).toBe(false);
  });

  test("pins the vetted DNS answer so a later DNS rebinding cannot change the connection target", async () => {
    const lookup = createPinnedLookup([
      { address: "8.8.8.8", family: 4 },
    ]) as unknown as (
      hostname: string,
      options: unknown,
      callback: (error: Error | null, address: string, family: number) => void,
    ) => void;
    const result = await new Promise<{ address: string; family: number }>(
      (resolve, reject) => {
        lookup("rebinding.example", { family: 4 }, (error, address, family) => {
          if (error) reject(error);
          else resolve({ address, family });
        });
      },
    );
    expect(result).toEqual({ address: "8.8.8.8", family: 4 });
  });

  test("rejects mixed public/private DNS answers and validates every redirect target", () => {
    expect(() =>
      validateResolvedAddresses([
        { address: "8.8.8.8", family: 4 },
        { address: "127.0.0.1", family: 4 },
      ]),
    ).toThrow(/private|reserved/);
    expect(validateResolvedAddresses([{ address: "8.8.8.8", family: 4 }])).toHaveLength(
      1,
    );
    const current = new URL("https://example.com/path");
    expect(parseRedirectTarget(current, "/next").href).toBe("https://example.com/next");
    expect(() => parseRedirectTarget(current, "http://127.0.0.1/")).toThrow();
    expect(() => parseRedirectTarget(current, "file:///etc/passwd")).toThrow();
  });

  test("redirect loops terminate at the configured hop limit", () => {
    let current = new URL("https://example.com/loop");
    current = advanceRedirect(current, current.href, 0, 2);
    current = advanceRedirect(current, current.href, 1, 2);
    expect(current.href).toBe("https://example.com/loop");
    expect(() => advanceRedirect(current, current.href, 2, 2)).toThrow(
      /redirect-hop limit/,
    );
  });

  test("robots.txt disallow rules are respected with longest-match allow precedence", () => {
    const rules = [
      "User-agent: *",
      "Disallow: /private",
      "Allow: /private/public",
      "Disallow: /secret/*",
    ].join("\n");
    expect(robotsAllows(rules, "/private/item")).toBe(false);
    expect(robotsAllows(rules, "/private/public/page")).toBe(true);
    expect(robotsAllows(rules, "/secret/key")).toBe(false);
    expect(robotsAllows(rules, "/public")).toBe(true);
  });

  test("extracts Open Graph and Twitter metadata without executing remote markup", () => {
    const metadata = extractOpenGraph(`
      <html><head><title>Fallback title</title>
      <meta property="og:title" content="A &amp; B">
      <meta property="og:description" content="Description">
      <meta property="og:image" content="https://example.com/card.png">
      <meta name="twitter:card" content="summary_large_image">
      </head><body><script>window.bad = true</script></body></html>
    `);
    expect(metadata.title).toBe("A & B");
    expect(metadata.description).toBe("Description");
    expect(metadata.image).toBe("https://example.com/card.png");
    expect(metadata.twitterCard).toBe("summary_large_image");
    expect(metadata.title).not.toContain("script");
    expect(
      extractOpenGraph('<meta property="og:title" content="bad &#9999999;">').title,
    ).toContain("�");
  });
});
