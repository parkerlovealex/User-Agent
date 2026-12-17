import assert from "node:assert/strict";
import {
  createOpeningClock,
  openingPlatform,
  openingTarget,
} from "../src/lib/opening-navigation.ts";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  buildAndroidIntentUrl,
  buildIosRoute,
  canonicalizeHttpsUrl,
  detectAppLink,
  getAppContentTypes,
  getAppDisplayName,
  getAppRegistrySummary,
  getContentTypeLabel,
  normalizeDetectedTemplateId,
  ownerSafeDestination,
} from "../src/lib/app-link-detection.mjs";
import {
  expandKnownShortLink,
  isPublicIpAddress,
} from "../src/lib/short-link-expansion.mjs";

const supportedExamples = [
  [
    "YouTube",
    "https://www.youtube.com/watch?v=abcdefghijk&t=12",
    "Video",
    "abcdefghijk",
  ],
  ["YouTube", "https://youtu.be/abcdefghijk?si=track", "Video", "abcdefghijk"],
  ["YouTube", "https://www.youtube.com/@examplechannel", "Channel", "@examplechannel"],
  ["YouTube", "https://www.youtube.com/playlist?list=PL12345", "Playlist", "PL12345"],
  ["TikTok", "https://www.tiktok.com/@creator/video/1234567890", "Video", "1234567890"],
  ["TikTok", "https://vm.tiktok.com/ZM123456/", "Share link", "ZM123456"],
  ["Facebook", "https://www.facebook.com/user/posts/123456", "Post", "123456"],
  ["Facebook", "https://www.facebook.com/pages/example/123456", "Page", "123456"],
  ["Messenger", "https://m.me/example.page", "Message or chat", "example.page"],
  ["Instagram", "https://www.instagram.com/p/ABC123/", "Post", "ABC123"],
  ["X", "https://x.com/example/status/123456789", "Post", "123456789"],
  ["LinkedIn", "https://www.linkedin.com/in/jane-doe/", "Profile", "jane-doe"],
  ["Telegram", "https://t.me/publicchannel", "Channel or public post", "publicchannel"],
  [
    "WhatsApp",
    "https://wa.me/15551234567?text=Hello",
    "Chat or message link",
    "15551234567",
  ],
  [
    "WhatsApp",
    "https://chat.whatsapp.com/InviteCode123",
    "Group invite",
    "InviteCode123",
  ],
  ["Discord", "https://discord.gg/abcDEF123", "Server invite", "abcDEF123"],
  [
    "Reddit",
    "https://www.reddit.com/r/technology/comments/abc123/title/",
    "Post",
    "abc123",
  ],
  [
    "Pinterest",
    "https://www.pinterest.com/pin/123456789012345678/",
    "Pin",
    "123456789012345678",
  ],
  ["Snapchat", "https://www.snapchat.com/add/exampleuser", "Profile", "exampleuser"],
  ["Signal", "https://signal.me/#p/+15551234567", "Signal share link", "+15551234567"],
  ["Viber", "https://invite.viber.com/?g2=invite", "Chat invite", null],
  [
    "Spotify",
    "https://open.spotify.com/track/0123456789012345678901",
    "Track",
    "0123456789012345678901",
  ],
  ["Twitch", "https://www.twitch.tv/videos/123456", "Video", "123456"],
  [
    "SoundCloud",
    "https://soundcloud.com/artist/track-name",
    "Track",
    "artist/track-name",
  ],
  ["Netflix", "https://www.netflix.com/title/80057281", "Film or series", "80057281"],
  [
    "Google Maps",
    "https://www.google.com/maps/search/?api=1&query=Dhaka",
    "Place or location",
    "Dhaka",
  ],
  [
    "Google Maps",
    "https://www.google.com/maps/dir/?api=1&destination=Dhaka",
    "Directions",
    "Dhaka",
  ],
  ["Apple Maps", "https://maps.apple.com/?q=Dhaka", "Place or location", "Dhaka"],
  ["Apple Maps", "https://maps.apple.com/?daddr=Dhaka", "Directions", "Dhaka"],
  [
    "Waze",
    "https://www.waze.com/ul?ll=23.8%2C90.4",
    "Navigation destination",
    "23.8,90.4",
  ],
  [
    "Uber",
    "https://m.uber.com/ul/?action=setPickup&dropoff%5Blatitude%5D=23.8",
    "Ride destination",
    "23.8",
  ],
  ["Zoom", "https://zoom.us/j/123456789", "Meeting", "123456789"],
  [
    "Microsoft Teams",
    "https://teams.microsoft.com/l/meetup-join/19%3ameeting",
    "Chat or meeting",
    "meetup-join/19:meeting",
  ],
  ["Slack", "https://acme.slack.com/archives/C0123456789", "Channel", "C0123456789"],
  [
    "Notion",
    "https://www.notion.so/workspace/0123456789abcdef0123456789abcdef",
    "Page",
    "0123456789abcdef0123456789abcdef",
  ],
  ["Amazon", "https://www.amazon.com/dp/B0XXXXXXXX", "Product", "B0XXXXXXXX"],
  ["Steam", "https://store.steampowered.com/app/730", "Store app", "730"],
];

test("the app registry detects supported apps and content types from their URL patterns", () => {
  for (const [appName, url, contentType, contentId] of supportedExamples) {
    const result = detectAppLink(url);
    assert.ok(result, url);
    assert.equal(result.recognized, true, url);
    assert.equal(result.appName, appName, url);
    assert.equal(result.contentType, contentType, url);
    if (contentId !== null) assert.equal(result.contentId, contentId, url);
    assert.ok(result.canonicalUrl.startsWith("https://"), url);
    const androidRoute = buildAndroidIntentUrl(result.canonicalUrl, result.appId);
    const iosRoute = buildIosRoute(result.canonicalUrl, result.appId);
    if (result.appId === "apple-maps" || new URL(result.canonicalUrl).hash) {
      assert.equal(androidRoute, result.canonicalUrl, url);
    } else {
      assert.match(androidRoute, /^intent:\/\//u, url);
      assert.match(androidRoute, /S\.browser_fallback_url=/u, url);
      assert.match(androidRoute, /;end;$/u, url);
    }
    assert.deepEqual(
      iosRoute,
      { universalLink: result.canonicalUrl, customSchemeFallback: null },
      url,
    );
  }
  assert.ok(getAppRegistrySummary().length >= 28);
});

test("unknown and unclassified links remain honest canonical HTTPS links", () => {
  const unknown = detectAppLink(
    "http://unknown.example/path/?utm_source=newsletter&keep=1",
  );
  assert.deepEqual(
    {
      recognized: unknown.recognized,
      appName: unknown.appName,
      templateId: unknown.templateId,
      canonicalUrl: unknown.canonicalUrl,
    },
    {
      recognized: false,
      appName: "Website",
      templateId: "website",
      canonicalUrl: "https://unknown.example/path?keep=1",
    },
  );
  assert.equal(buildAndroidIntentUrl(unknown.canonicalUrl, null), unknown.canonicalUrl);
  assert.equal(
    buildAndroidIntentUrl(unknown.canonicalUrl, "youtube"),
    unknown.canonicalUrl,
  );
  assert.equal(
    buildIosRoute(unknown.canonicalUrl, null).universalLink,
    unknown.canonicalUrl,
  );
  assert.equal(
    detectAppLink("https://youtube.com/feed/subscriptions")?.contentTypeId,
    "unknown",
  );
  assert.equal(
    detectAppLink("https://youtube.com/feed/subscriptions")?.templateId,
    null,
  );
});

test("canonicalization strips tracking while preserving content IDs and meaningful query values", () => {
  assert.equal(
    canonicalizeHttpsUrl(
      "https://www.youtube.com/watch?v=abcdefghijk&si=tracking&feature=share&utm_source=mail&t=42",
    ),
    "https://youtube.com/watch?t=42&v=abcdefghijk",
  );
  assert.equal(
    canonicalizeHttpsUrl("https://youtu.be/abcdefghijk?utm_source=tracking&si=share"),
    "https://youtube.com/watch?v=abcdefghijk",
  );
  assert.equal(
    canonicalizeHttpsUrl(
      "https://www.instagram.com/p/ABC123/?igsh=tracking&utm_campaign=campaign",
    ),
    "https://instagram.com/p/ABC123",
  );
  assert.equal(
    canonicalizeHttpsUrl(
      "https://www.facebook.com/user/posts/123?mibextid=tracking&fbclid=abc",
    ),
    "https://facebook.com/user/posts/123",
  );
  assert.equal(canonicalizeHttpsUrl("javascript:alert(1)"), null);
  assert.equal(canonicalizeHttpsUrl("https://user:pass@example.com/path"), null);
  assert.equal(canonicalizeHttpsUrl("https://127.0.0.1/private"), null);
  assert.equal(canonicalizeHttpsUrl("https://example.com:80/path"), null);
  assert.equal(
    canonicalizeHttpsUrl("http://example.com:80/path"),
    "https://example.com/path",
  );
});

test("Android routes are built only from the static package allowlist and include canonical fallback", () => {
  const detection = detectAppLink("https://youtu.be/abcdefghijk?si=tracking");
  const intent = buildAndroidIntentUrl(detection.canonicalUrl, detection.appId);
  assert.match(intent, /^intent:\/\/youtube\.com\/watch\?v=abcdefghijk#Intent;/);
  assert.match(intent, /package=com\.google\.android\.youtube/);
  assert.match(
    intent,
    /S\.browser_fallback_url=https%3A%2F%2Fyoutube\.com%2Fwatch%3Fv%3Dabcdefghijk/,
  );
  assert.equal(
    buildAndroidIntentUrl("https://evil.example/path", "youtube"),
    "https://evil.example/path",
  );
  assert.equal(
    buildAndroidIntentUrl("https://youtube.com/watch?v=abcdefghijk", "unknown-app"),
    "https://youtube.com/watch?v=abcdefghijk",
  );
});

test("iOS uses Universal Links first and emits no unverified custom scheme", () => {
  const detection = detectAppLink("https://instagram.com/reel/ABC123?igsh=tracking");
  assert.deepEqual(buildIosRoute(detection.canonicalUrl, detection.appId), {
    universalLink: "https://instagram.com/reel/ABC123",
    customSchemeFallback: null,
  });
  assert.equal(buildIosRoute("https://example.com/", null).customSchemeFallback, null);
});

test("owner correction options and WhatsApp legacy-key compatibility are stable", () => {
  const facebookTypes = getAppContentTypes("facebook");
  assert.ok(facebookTypes.some((item) => item.id === "post"));
  assert.ok(facebookTypes.some((item) => item.id === "video"));
  assert.equal(getContentTypeLabel("facebook", "video"), "Video or reel");
  assert.equal(getAppDisplayName("whatsapp"), "WhatsApp");
  assert.equal(
    normalizeDetectedTemplateId("whatsapp-in-app-browser"),
    "whatsapp-share-link",
  );
  assert.equal(normalizeDetectedTemplateId("whatsapp-chat"), "whatsapp-share-link");
  assert.equal(detectAppLink("https://wa.me/15551234567").appName, "WhatsApp");
  assert.equal(detectAppLink("https://wa.me/15551234567").contentTypeId, "message");
  assert.ok(!getAppRegistrySummary().some((app) => /in-app browser/i.test(app.name)));
});

test("known short hosts expand over HTTPS only and preserve original link with an honest failure notice", async () => {
  const youtubeShort = await expandKnownShortLink(
    "https://youtu.be/abcdefghijk?si=tracking",
  );
  assert.equal(youtubeShort.url, "https://youtube.com/watch?v=abcdefghijk");
  assert.equal(youtubeShort.expanded, true);
  assert.equal(youtubeShort.hops, 0);

  const successful = await expandKnownShortLink("https://bit.ly/abc123", {
    resolveHost: async () => [{ address: "93.184.216.34", family: 4 }],
    requestHop: async (url) =>
      url.hostname === "bit.ly"
        ? {
            status: 302,
            location: "https://youtube.com/watch?v=abcdefghijk&utm_source=bitly",
          }
        : { status: 200, location: null },
  });
  assert.deepEqual(successful, {
    url: "https://youtube.com/watch?v=abcdefghijk",
    expanded: true,
    hops: 1,
    notice: null,
  });

  const directTikTok = await expandKnownShortLink("https://vm.tiktok.com/ZM123456", {
    resolveHost: async () => [{ address: "93.184.216.34", family: 4 }],
    requestHop: async (url) =>
      url.hostname === "vm.tiktok.com"
        ? { status: 302, location: "https://www.tiktok.com/@creator/video/1234567890" }
        : { status: 200, location: null },
  });
  assert.equal(directTikTok.url, "https://tiktok.com/@creator/video/1234567890");
  assert.equal(directTikTok.expanded, true);

  const facebook = await expandKnownShortLink("https://fb.watch/short-code", {
    resolveHost: async () => [{ address: "93.184.216.34", family: 4 }],
    requestHop: async (url) =>
      url.hostname === "fb.watch"
        ? { status: 302, location: "https://facebook.com/watch/?v=123456" }
        : { status: 200, location: null },
  });
  assert.equal(facebook.url, "https://facebook.com/watch?v=123456");

  const xLink = await expandKnownShortLink("https://t.co/short-code", {
    resolveHost: async () => [{ address: "93.184.216.34", family: 4 }],
    requestHop: async (url) =>
      url.hostname === "t.co"
        ? { status: 301, location: "https://x.com/example/status/123456" }
        : { status: 200, location: null },
  });
  assert.equal(xLink.url, "https://x.com/example/status/123456");
});

test("short-link expansion blocks private, metadata, raw-scheme, credential and looping redirects", async () => {
  const publicResolver = async () => [{ address: "93.184.216.34", family: 4 }];
  const blockedTargets = [
    "http://127.0.0.1/admin",
    "https://169.254.169.254/latest/meta-data",
    "https://metadata.google.internal/computeMetadata/v1/",
    "intent://example.com/#Intent;scheme=https;end;",
    "https://user:pass@example.com/private",
  ];
  for (const target of blockedTargets) {
    const result = await expandKnownShortLink("https://bit.ly/safe", {
      resolveHost: publicResolver,
      requestHop: async () => ({ status: 302, location: target }),
    });
    assert.equal(result.url, "https://bit.ly/safe", target);
    assert.match(
      result.notice ?? "",
      /could not be safely expanded|original HTTPS link/i,
      target,
    );
  }

  const privateDns = await expandKnownShortLink("https://bit.ly/safe", {
    resolveHost: async (host) =>
      host === "bit.ly"
        ? [{ address: "127.0.0.1", family: 4 }]
        : [{ address: "93.184.216.34", family: 4 }],
    requestHop: async () => ({ status: 302, location: "https://example.com/" }),
  });
  assert.equal(privateDns.url, "https://bit.ly/safe");

  const loop = await expandKnownShortLink("https://bit.ly/loop", {
    resolveHost: publicResolver,
    requestHop: async () => ({ status: 302, location: "https://bit.ly/loop" }),
  });
  assert.equal(loop.url, "https://bit.ly/loop");
  assert.match(loop.notice ?? "", /loop/i);
});

test("short-link expansion enforces hop limit and timeout without unsafe fallback", async () => {
  const publicResolver = async () => [{ address: "93.184.216.34", family: 4 }];
  let hopNumber = 0;
  const tooMany = await expandKnownShortLink("https://bit.ly/start", {
    maxHops: 2,
    resolveHost: publicResolver,
    requestHop: async (url) => ({
      status: 302,
      location: `https://${url.hostname}/next-${++hopNumber}`,
    }),
  });
  assert.equal(tooMany.url, "https://bit.ly/start");
  assert.match(tooMany.notice ?? "", /redirect limit/i);

  const timedOut = await expandKnownShortLink("https://bit.ly/start", {
    resolveHost: publicResolver,
    requestHop: async () => {
      throw new Error("timeout");
    },
  });
  assert.equal(timedOut.url, "https://bit.ly/start");
  assert.match(timedOut.notice ?? "", /safely expanded/i);
});

test("public IP screening blocks private and special-use destinations", () => {
  for (const address of [
    "0.0.0.0",
    "10.0.0.1",
    "127.0.0.1",
    "169.254.169.254",
    "172.16.0.1",
    "192.168.1.1",
    "224.0.0.1",
    "::1",
    "fc00::1",
    "fe80::1",
    "2001:db8::1",
  ]) {
    assert.equal(isPublicIpAddress(address), false, address);
  }
  assert.equal(isPublicIpAddress("8.8.8.8"), true);
  assert.equal(isPublicIpAddress("2606:4700:4700::1111"), true);
});

test("confirmed app/content metadata is persisted while platform routes remain derived from allowlists", async () => {
  const migration = await readFile(
    new URL("../db/migrations/0022_smartlink_app_link_metadata.sql", import.meta.url),
    "utf8",
  );
  const smartlinks = await readFile(
    new URL("../src/lib/smartlinks.ts", import.meta.url),
    "utf8",
  );
  const shortener = await readFile(
    new URL("../src/app/api/shortener/route.ts", import.meta.url),
    "utf8",
  );
  const form = await readFile(
    new URL("../src/components/public-shortener-form.tsx", import.meta.url),
    "utf8",
  );
  assert.match(migration, /app_link_app varchar\(64\)/);
  assert.match(migration, /app_link_content_type varchar\(64\)/);
  assert.match(migration, /app_link_content_id varchar\(256\)/);
  assert.match(smartlinks, /app_link_app,app_link_content_type,app_link_content_id/);
  assert.match(
    smartlinks,
    /app_link_app,s\.app_link_content_type,s\.app_link_content_id/,
  );
  assert.match(shortener, /getAppContentTypes\(detected\.appId\)/);
  assert.match(shortener, /appLinkMetadata = \{/);
  assert.match(shortener, /selectedType !== "unknown"/);
  assert.match(form, /Detected app/);
  assert.match(form, /Website only — no app route/);
  assert.match(form, /app_link_content_type/);
  assert.match(form, /Canonical HTTPS link/);
  assert.doesNotMatch(form, /Content ID/);
  assert.doesNotMatch(shortener, /package\s*:\s*value\./);
});

test("visitor and owner UI guards prevent raw routes, schemes and package IDs from being displayed", async () => {
  const uiFiles = [
    "src/components/opening-notice.tsx",
    "src/components/smartlink-interstitial.tsx",
    "src/components/public-shortener-form.tsx",
    "src/components/link-generator.tsx",
    "src/components/link-editor.tsx",
    "src/app/admin/(console)/smartlinks/page.tsx",
    "src/components/security-center.tsx",
  ];
  for (const file of uiFiles) {
    const source = await readFile(new URL(`../${file}`, import.meta.url), "utf8");
    assert.doesNotMatch(source, /intent:\/\//, file);
    assert.doesNotMatch(source, /S\.browser_fallback_url|package=com\./, file);
    assert.doesNotMatch(source, /\{\s*link\.destination_url\s*\}/, file);
    assert.doesNotMatch(source, /WhatsApp in-app browser/i, file);
  }
  assert.equal(
    ownerSafeDestination(
      "intent://youtube.com/watch?v=abc#Intent;scheme=https;package=com.google.android.youtube;end;",
      "https://youtube.com/watch?v=abc",
    ),
    "https://youtube.com/watch?v=abc",
  );
  assert.equal(
    ownerSafeDestination("https://youtube.com/watch?v=abc"),
    "https://youtube.com/watch?v=abc",
  );
});

test("visitor notice automatically navigates without invoking collection and retains choices", async () => {
  const notice = await readFile(
    new URL("../src/components/opening-notice.tsx", import.meta.url),
    "utf8",
  );
  const interstitial = await readFile(
    new URL("../src/components/smartlink-interstitial.tsx", import.meta.url),
    "utf8",
  );
  const legacyLanding = await readFile(
    new URL("../src/app/open-app/[slug]/page.tsx", import.meta.url),
    "utf8",
  );
  const continuation = await readFile(
    new URL("../src/app/api/continue/route.ts", import.meta.url),
    "utf8",
  );
  const css = await readFile(
    new URL("../src/app/globals.css", import.meta.url),
    "utf8",
  );
  for (const choice of ["Open in app", "Open in browser", "Cancel"])
    assert.ok(notice.includes(choice), choice);
  assert.match(notice, /noticeCountdownMs/);
  assert.match(notice, /recommended/);
  assert.match(notice, /document\.hidden/);
  assert.match(css, /prefers-reduced-motion/);
  const timerPath = notice.slice(
    notice.indexOf("useEffect(() => {"),
    notice.indexOf("const progress ="),
  );
  assert.match(timerPath, /window\.location\.assign\(appTarget\(true\)\)/);
  assert.doesNotMatch(timerPath, /sendChoice\s*\(|readObservations\s*\(|fetch\s*\(/);
  assert.match(timerPath, /pagehide/);
  assert.match(timerPath, /tick\.stopped/);
  assert.match(notice, /onClick=\{cancel\}/);
  assert.doesNotMatch(
    interstitial,
    /httpEquiv=["']refresh|window\.location\.(?:replace|assign)/i,
  );
  assert.match(legacyLanding, /redirect\(`\/\$\{slug\}`\)/);
  assert.match(continuation, /Automatic no-script redirects are retired/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
});

test("automatic routing opens web, recognized HTTPS, custom URIs, system URIs and Android intents", () => {
  const web = {
    browserHref: "https://example.com/",
    androidIntentHref: "intent://example.com/#Intent;scheme=https;end;",
    universalLinkHref: "https://example.com/",
  };
  for (const platform of ["android", "ios", "other"]) {
    assert.equal(openingTarget(web, platform, true), web.browserHref);
    for (const nativeHref of [
      "mailto:person@example.com",
      "tel:+15551234567",
      "sms:+15551234567",
      "smsto:+15551234567",
      "tg://resolve?domain=telegram",
      "viber://chat?number=%2B15551234567",
      "spotify:track:0123456789012345678901",
    ]) {
      assert.equal(openingTarget({ ...web, nativeHref }, platform, true), nativeHref);
      assert.equal(openingTarget({ ...web, nativeHref }, platform, false), nativeHref);
    }
  }
  for (const [nativePlatform, nativeHref] of [
    ["android", web.androidIntentHref],
    ["android", "geo:23.8,90.4"],
    ["android", "market://details?id=com.example.app"],
    ["ios", "googlechromes://example.com/"],
    ["ios", "itms-apps://itunes.apple.com/app/id123456789"],
  ]) {
    for (const platform of ["android", "ios", "other"]) {
      assert.equal(
        openingTarget({ ...web, nativeHref, nativePlatform }, platform, true),
        platform === nativePlatform ? nativeHref : web.browserHref,
      );
    }
  }
  assert.equal(openingTarget(web, "android", false), web.androidIntentHref);
  assert.equal(openingTarget(web, "ios", false), web.universalLinkHref);
  assert.equal(openingPlatform("Android", "Linux", 0), "android");
  assert.equal(openingPlatform("iPhone", "", 1), "ios");
  assert.equal(openingPlatform("Macintosh", "MacIntel", 5), "ios");
  assert.equal(openingPlatform("Desktop", "Win32", 0), "other");
});

test("countdown completes once after three visible seconds and never after cancel or close", () => {
  const clock = createOpeningClock(3000);
  clock.resetClock(0);
  assert.deepEqual(clock.tick(2999, false), {
    elapsed: 2999,
    complete: false,
    stopped: false,
  });
  assert.deepEqual(clock.tick(3000, false), {
    elapsed: 3000,
    complete: true,
    stopped: true,
  });
  assert.equal(clock.tick(6000, false).complete, false);

  for (const reason of ["Cancel", "pagehide", "manual open"]) {
    const stopped = createOpeningClock(3000);
    stopped.resetClock(0);
    assert.equal(stopped.tick(1000, false).complete, false, reason);
    stopped.stop();
    assert.equal(stopped.tick(5000, false).complete, false, reason);
  }
  const hidden = createOpeningClock(3000);
  hidden.resetClock(0);
  hidden.tick(1000, false);
  hidden.resetClock(1000);
  assert.equal(hidden.tick(10000, true).elapsed, 1000);
  hidden.resetClock(10000);
  assert.equal(hidden.tick(11999, false).complete, false);
  assert.equal(hidden.tick(12000, false).complete, true);
});
