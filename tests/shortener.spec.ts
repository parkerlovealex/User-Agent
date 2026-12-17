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
import {
  appNameForDestination,
  buildTemplateLink,
  inspectUniversalDestination,
  LINK_TEMPLATES,
  resolveExternalFallback,
} from "../src/lib/universal-links";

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
  expect(isReservedRoute("open-app")).toBe(true);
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

test("universal destination parser accepts only reviewed public routes", () => {
  const supported = [
    "https://example.com/path?q=1",
    "mailto:person@example.com?subject=Hello",
    "tel:+8801700000000",
    "sms:+8801700000000",
    "geo:23.8103,90.4125",
    "tg://resolve?domain=telegram",
    "spotify:track:0123456789012345678901",
    "market://details?id=com.android.chrome",
    "itms-apps://itunes.apple.com/app/id535886823",
    "intent://example.com/path?q=1#Intent;scheme=https;package=com.android.chrome;action=android.intent.action.VIEW;end;",
    "googlechromes://example.com/path",
    "https://wa.me/8801700000000",
    "https://t.me/telegram",
    "https://www.google.com/maps/search/?api=1&query=Dhaka",
    "https://maps.apple.com/?q=Dhaka",
    "https://www.youtube.com/watch?v=abcdefghijk",
  ];
  for (const value of supported)
    expect(inspectUniversalDestination(value), value).not.toBeNull();
});

test("universal destination parser blocks dangerous and unsupported schemes", () => {
  for (const value of [
    "javascript:alert(1)",
    "data:text/html,hello",
    "file:///etc/passwd",
    "content://provider/item",
    "blob:https://example.com/id",
    "ftp://example.com/file",
    "ssh://user@example.com",
    "otpauth://totp/user?secret=ABC",
    "upi://pay?pa=merchant@example",
    "wc:pairing-token",
    "bitcoin:address",
    "https://example.com/%0d%0aHeader:injected",
    "https://example.com/%",
    "tel:*21%23",
    "mailto:person@example.com?bcc=secret@example.com",
    "geo:91,181",
  ]) {
    expect(inspectUniversalDestination(value), value).toBeNull();
  }
});

test("Android intent nested web targets and embedded fallbacks receive public HTTPS checks", () => {
  const privateTarget = inspectUniversalDestination(
    "intent://127.0.0.1/admin#Intent;scheme=https;end;",
  );
  expect(privateTarget?.nestedWebUrl).toBe("https://127.0.0.1/admin");
  expect(publicDestinationUrl(privateTarget?.nestedWebUrl)).toBeNull();

  const privateFallback = inspectUniversalDestination(
    "intent://example.com/#Intent;scheme=https;S.browser_fallback_url=https%3A%2F%2F127.0.0.1%2Fadmin;end;",
  );
  expect(privateFallback?.embeddedFallbackUrl).toBe("https://127.0.0.1/admin");
  expect(publicDestinationUrl(privateFallback?.embeddedFallbackUrl)).toBeNull();

  const safeFallback = inspectUniversalDestination(
    "intent://example.com/#Intent;scheme=https;S.browser_fallback_url=https%3A%2F%2Ffallback.example%2F;end;",
  );
  expect(safeFallback?.embeddedFallbackUrl).toBe("https://fallback.example/");
});

test("allowlisted destinations resolve a clear app name for the opening notice", () => {
  expect(inspectUniversalDestination("https://example.com/path")?.hasAppRoute).toBe(
    false,
  );
  expect(inspectUniversalDestination("https://t.me/telegram")?.hasAppRoute).toBe(true);
  expect(appNameForDestination("https://t.me/telegram", "telegram-profile")).toBe(
    "Telegram",
  );
  expect(appNameForDestination("mailto:person@example.com", "email-compose")).toBe(
    "Default email app",
  );
  expect(appNameForDestination("tg://resolve?domain=telegram", "telegram-native")).toBe(
    "Telegram",
  );
  expect(
    appNameForDestination(
      "intent://example.com/#Intent;scheme=https;package=com.android.chrome;end;",
      "android-browser-intent",
    ),
  ).toBe("Google Chrome");
  expect(
    appNameForDestination(
      "intent://example.com/#Intent;scheme=https;end;",
      "android-browser-intent",
    ),
  ).toBe("Default browser");
});

test("Android intent parser rejects duplicate and privileged fields", () => {
  for (const value of [
    "intent://example.com/#Intent;scheme=https;package=com.android.chrome;package=org.mozilla.firefox;end;",
    "intent://example.com/#Intent;scheme=https;component=com.bad/.Activity;end;",
    "intent://example.com/#Intent;scheme=https;launchFlags=0x10000000;end;",
    "intent://example.com/#Intent;scheme=javascript;end;",
    "intent://example.com/#Intent;scheme=https;S.browser_fallback_url=http%3A%2F%2Fexample.com;end;",
    "intent://example.com/#Intent;scheme=https;package=com.unknown.browser;end;",
  ]) {
    expect(inspectUniversalDestination(value), value).toBeNull();
  }
});

test("generator builds exact deterministic links and validates contextual fields", () => {
  expect(
    buildTemplateLink("android-browser-intent", {
      url: "https://example.com/path?q=1",
      browser: "com.android.chrome",
      fallbackUrl: "https://example.com/fallback",
    }),
  ).toMatchObject({
    ok: true,
    destination:
      "intent://example.com/path?q=1#Intent;scheme=https;package=com.android.chrome;action=android.intent.action.VIEW;S.browser_fallback_url=https%3A%2F%2Fexample.com%2Ffallback;end;",
    fallbackUrl: "https://example.com/fallback",
    templateId: "android-browser-intent",
  });
  expect(
    buildTemplateLink("email-compose", {
      recipient: "person@example.com",
      subject: "Hello",
      body: "Good morning",
    }),
  ).toMatchObject({
    ok: true,
    destination: "mailto:person@example.com?subject=Hello&body=Good+morning",
  });
  expect(buildTemplateLink("telegram-native", { username: "telegram" })).toMatchObject({
    ok: true,
    destination: "tg://resolve?domain=telegram",
  });
  expect(
    buildTemplateLink("whatsapp-chat", {
      phone: "8801700000000",
      action: "Prefill message",
      message: "Hello",
    }),
  ).toMatchObject({
    ok: true,
    destination: "https://wa.me/8801700000000?text=Hello",
  });
  expect(buildTemplateLink("phone-dialer", { phone: "*21#" })).toMatchObject({
    ok: false,
  });
  expect(
    buildTemplateLink("android-browser-intent", {
      url: "https://example.com/#fragment",
      browser: "com.android.chrome",
    }),
  ).toMatchObject({ ok: false });
});

test("2.8.0 popular app templates build safe destinations with honest handoff status", () => {
  const fixtures: Record<string, Record<string, string>> = {
    "snapchat-profile": { username: "snapchat" },
    "instagram-profile": { username: "openai" },
    "instagram-post": { shortcode: "C0abc123XYZ" },
    "instagram-reel": { shortcode: "C0abc123XYZ" },
    "facebook-profile": { username: "facebook" },
    "facebook-post": { username: "facebook", postId: "123456789012345" },
    "messenger-chat": { username: "example.page" },
    "tiktok-profile": { username: "tiktok" },
    "tiktok-video": { username: "tiktok", videoId: "1234567890123456789" },
    "x-profile": { username: "OpenAI" },
    "x-post": { postId: "1234567890123456789" },
    "linkedin-profile": { slug: "jane-doe" },
    "linkedin-company": { slug: "microsoft" },
    "discord-user": { userId: "123456789012345678" },
    "discord-invite": { inviteCode: "abcDEF123" },
    "reddit-profile": { username: "spez" },
    "reddit-community": { subreddit: "technology" },
    "reddit-post": { postId: "abc123" },
    "pinterest-profile": { username: "pinterest" },
    "pinterest-pin": { pinId: "123456789012345678" },
    "signal-chat": { phone: "+8801700000000" },
    "viber-chat": { phone: "+8801700000000" },
    "netflix-title": { titleId: "80057281" },
    "twitch-channel": { channel: "twitch" },
    "soundcloud-profile": { username: "soundcloud" },
    "soundcloud-track": { username: "artist", track: "track-name" },
    "waze-navigation": { latitude: "23.8103", longitude: "90.4125", label: "Dhaka" },
    "uber-destination": { latitude: "23.8103", longitude: "90.4125", label: "Airport" },
    "zoom-meeting": { meetingId: "123456789" },
    "teams-chat": { email: "person@example.com" },
    "slack-channel": { workspace: "acme", channelId: "C0123456789" },
    "notion-page": {
      pageUrl: "https://www.notion.so/workspace/0123456789abcdef0123456789abcdef",
    },
    "amazon-product": { asin: "B0XXXXXXXX" },
    "steam-app": { appId: "730" },
    "steam-profile": { vanity: "gaben" },
    "whatsapp-share-link": { url: "https://example.com/whatsapp-destination" },
  };

  expect(LINK_TEMPLATES).toHaveLength(52);
  expect(Object.keys(fixtures)).toHaveLength(36);

  for (const [templateId, values] of Object.entries(fixtures)) {
    const template = LINK_TEMPLATES.find((item) => item.id === templateId);
    expect(template, templateId).toBeDefined();
    expect(template?.brandIcon, templateId).toBeTruthy();
    expect(template?.linkStatus, templateId).toBe(
      templateId === "viber-chat" ? "not-verified" : "fallback-only",
    );

    const built = buildTemplateLink(templateId, values);
    expect(built.ok, templateId).toBe(true);
    if (!built.ok) continue;

    const inspected = inspectUniversalDestination(built.destination, templateId);
    expect(inspected?.templateId, templateId).toBe(templateId);
    expect(inspected?.hasAppRoute, templateId).toBe(true);
    expect(appNameForDestination(built.destination, templateId), templateId).not.toBe(
      "Compatible app",
    );
    if (templateId === "viber-chat") {
      expect(built.destination).toMatch(/^viber:\/\/chat\?number=/);
      expect(built.fallbackUrl).toBe("https://www.viber.com/");
    } else if (templateId === "whatsapp-share-link") {
      expect(built.destination).toBe(
        `https://wa.me/?text=${encodeURIComponent("https://example.com/whatsapp-destination")}`,
      );
      expect(built.fallbackUrl).toBe("https://example.com/whatsapp-destination");
      expect(inspected?.embeddedFallbackUrl).toBe(
        "https://example.com/whatsapp-destination",
      );
      expect(appNameForDestination(built.destination, templateId)).toBe("WhatsApp");
    } else {
      expect(built.destination.startsWith("https://")).toBe(true);
    }
  }
});

test("2.8.0 app templates reject malformed identifiers and non-public Notion destinations", () => {
  expect(
    buildTemplateLink("instagram-profile", { username: "bad name" }),
  ).toMatchObject({ ok: false });
  expect(buildTemplateLink("discord-user", { userId: "123" })).toMatchObject({
    ok: false,
  });
  expect(buildTemplateLink("viber-chat", { phone: "*21#" })).toMatchObject({
    ok: false,
  });
  expect(
    buildTemplateLink("whatsapp-share-link", { url: "http://example.com" }),
  ).toMatchObject({ ok: false });
  expect(
    buildTemplateLink("whatsapp-in-app-browser", { url: "https://example.com/legacy" }),
  ).toMatchObject({ ok: true, templateId: "whatsapp-share-link" });
  expect(
    buildTemplateLink("notion-page", { pageUrl: "https://evil.example/private" }),
  ).toMatchObject({ ok: false });
  expect(
    inspectUniversalDestination("viber://chat?number=%2B8801700000000&extra=1"),
  ).toBeNull();
});

test("HTTPS app links retain their own web destination as fallback; custom URIs use explicit or site fallback", () => {
  expect(
    resolveExternalFallback(
      "https://www.instagram.com/openai/",
      "web",
      null,
      "https://short.example/",
      "https://short.example/",
    ),
  ).toBe("https://www.instagram.com/openai/");

  expect(
    resolveExternalFallback(
      "viber://chat?number=%2B8801700000000",
      "custom_uri",
      "https://www.viber.com/",
      "https://short.example/",
      "https://short.example/",
    ),
  ).toBe("https://www.viber.com/");

  expect(
    resolveExternalFallback(
      "tg://resolve?domain=telegram",
      "custom_uri",
      null,
      "https://short.example/",
      "https://short.example/",
    ),
  ).toBe("https://short.example/");
});
