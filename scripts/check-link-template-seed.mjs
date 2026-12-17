import { readFile } from "node:fs/promises";

const catalogSource = await readFile("src/lib/universal-links.ts", "utf8");
const shortenerRouteSource = await readFile("src/app/api/shortener/route.ts", "utf8");
const smartlinksSource = await readFile("src/lib/smartlinks.ts", "utf8");
const migrationFiles = [
  "db/migrations/0017_reconcile_public_link_templates.sql",
  "db/migrations/0018_add_popular_app_link_templates.sql",
  "db/migrations/0019_whatsapp_in_app_browser_link_template.sql",
  "db/migrations/0021_whatsapp_share_link_naming_and_app_links.sql",
  "db/migrations/0022_smartlink_app_link_metadata.sql",
];
const migrationSources = await Promise.all(
  migrationFiles.map((file) => readFile(file, "utf8")),
);
const migration = migrationSources.join("\n");

const failures = [];

function fail(message) {
  failures.push(message);
}

function skipQuoted(source, index, quote) {
  let cursor = index + 1;
  while (cursor < source.length) {
    const char = source[cursor];
    if (char === "\\") {
      cursor += 2;
      continue;
    }
    if (char === quote) {
      if (quote === "'" && source[cursor + 1] === "'") {
        cursor += 2;
        continue;
      }
      return cursor + 1;
    }
    cursor += 1;
  }
  throw new Error(`Unterminated ${quote} string at offset ${index}.`);
}

function skipComment(source, index) {
  if (source.startsWith("//", index)) {
    const end = source.indexOf("\n", index + 2);
    return end < 0 ? source.length : end + 1;
  }
  if (source.startsWith("/*", index)) {
    const end = source.indexOf("*/", index + 2);
    if (end < 0) throw new Error(`Unterminated block comment at offset ${index}.`);
    return end + 2;
  }
  return index;
}

function findMatchingDelimiter(source, start, open, close, sql = false) {
  if (source[start] !== open) {
    throw new Error(`Expected ${open} at offset ${start}.`);
  }
  let depth = 0;
  for (let cursor = start; cursor < source.length; cursor += 1) {
    const char = source[cursor];
    if (char === "'" || (!sql && (char === '"' || char === "`"))) {
      cursor = skipQuoted(source, cursor, char) - 1;
      continue;
    }
    if (!sql && (source.startsWith("//", cursor) || source.startsWith("/*", cursor))) {
      cursor = skipComment(source, cursor) - 1;
      continue;
    }
    if (sql && source.startsWith("--", cursor)) {
      const end = source.indexOf("\n", cursor + 2);
      cursor = (end < 0 ? source.length : end + 1) - 1;
      continue;
    }
    if (char === open) depth += 1;
    if (char === close) {
      depth -= 1;
      if (depth === 0) return cursor;
    }
  }
  throw new Error(`No matching ${close} for ${open} at offset ${start}.`);
}

function splitTopLevel(source, separator = ",", sql = false) {
  const parts = [];
  const stack = [];
  let start = 0;
  for (let cursor = 0; cursor < source.length; cursor += 1) {
    const char = source[cursor];
    if (char === "'" || (!sql && (char === '"' || char === "`"))) {
      cursor = skipQuoted(source, cursor, char) - 1;
      continue;
    }
    if (!sql && (source.startsWith("//", cursor) || source.startsWith("/*", cursor))) {
      cursor = skipComment(source, cursor) - 1;
      continue;
    }
    if (sql && source.startsWith("--", cursor)) {
      const end = source.indexOf("\n", cursor + 2);
      cursor = (end < 0 ? source.length : end + 1) - 1;
      continue;
    }
    if (char === "(" || char === "[" || char === "{") {
      stack.push(char);
      continue;
    }
    if (char === ")" || char === "]" || char === "}") {
      stack.pop();
      continue;
    }
    if (char === separator && stack.length === 0) {
      parts.push(source.slice(start, cursor).trim());
      start = cursor + 1;
    }
  }
  const tail = source.slice(start).trim();
  if (tail) parts.push(tail);
  return parts;
}

function parseJsString(value, context) {
  const text = value.trim();
  if (!text.startsWith('"') || !text.endsWith('"')) {
    throw new Error(`${context} must be a double-quoted string.`);
  }
  return JSON.parse(text);
}

function parseJsArray(value, parser, context) {
  const text = value.trim();
  if (!text.startsWith("[") || !text.endsWith("]")) {
    throw new Error(`${context} must be an array literal.`);
  }
  const body = text.slice(1, -1);
  if (!body.trim()) return [];
  return splitTopLevel(body).map((item, index) => parser(item, `${context}[${index}]`));
}

function parseJsObject(value, context) {
  const text = value.trim();
  if (!text.startsWith("{") || !text.endsWith("}")) {
    throw new Error(`${context} must be an object literal.`);
  }
  const result = {};
  const members = splitTopLevel(text.slice(1, -1));
  for (const member of members) {
    const separator = splitTopLevel(member, ":");
    if (separator.length < 2)
      throw new Error(`Invalid property in ${context}: ${member}`);
    const key = separator.shift().trim();
    const propertyValue = separator.join(":").trim();
    if (!/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key)) {
      throw new Error(`Invalid property name in ${context}: ${key}`);
    }
    if (Object.hasOwn(result, key))
      throw new Error(`Duplicate ${context}.${key} property.`);
    result[key] = propertyValue;
  }
  return result;
}

function parseCatalog(source) {
  const declaration =
    /export\s+const\s+LINK_TEMPLATES\s*:\s*LinkTemplate\[\]\s*=\s*\[/m.exec(source);
  if (!declaration)
    throw new Error("Could not locate the LINK_TEMPLATES array declaration.");
  const open = declaration.index + declaration[0].lastIndexOf("[");
  const close = findMatchingDelimiter(source, open, "[", "]");
  const entries = splitTopLevel(source.slice(open + 1, close));
  return entries.map((entry, index) => {
    const properties = parseJsObject(entry, `LINK_TEMPLATES[${index}]`);
    const readString = (key) => {
      if (!properties[key])
        throw new Error(`LINK_TEMPLATES[${index}].${key} is missing.`);
      return parseJsString(properties[key], `LINK_TEMPLATES[${index}].${key}`);
    };
    const platforms = parseJsArray(
      properties.platforms ?? "",
      parseJsString,
      `LINK_TEMPLATES[${index}].platforms`,
    );
    const fields = parseJsArray(
      properties.fields ?? "",
      (fieldSource, context) => {
        const field = parseJsObject(fieldSource, context);
        const parsed = {};
        for (const key of ["id", "label", "placeholder"]) {
          if (!field[key]) throw new Error(`${context}.${key} is missing.`);
          parsed[key] = parseJsString(field[key], `${context}.${key}`);
        }
        if (field.type) parsed.type = parseJsString(field.type, `${context}.type`);
        if (field.required) {
          if (!["true", "false"].includes(field.required.trim())) {
            throw new Error(`${context}.required must be boolean.`);
          }
          parsed.required = field.required.trim() === "true";
        }
        if (field.maxLength) {
          if (!/^\d+$/.test(field.maxLength.trim()) || Number(field.maxLength) < 1) {
            throw new Error(`${context}.maxLength must be a positive integer.`);
          }
          parsed.maxLength = Number(field.maxLength);
        }
        if (field.step) parsed.step = parseJsString(field.step, `${context}.step`);
        return parsed;
      },
      `LINK_TEMPLATES[${index}].fields`,
    );
    const actions = properties.actions
      ? parseJsArray(
          properties.actions,
          parseJsString,
          `LINK_TEMPLATES[${index}].actions`,
        )
      : [];
    return {
      id: readString("id"),
      name: readString("name"),
      category: readString("category"),
      platforms,
      action: readString("action"),
      description: readString("description"),
      fields,
      evidence: readString("evidence"),
      sourceUrl: readString("sourceUrl"),
      linkStatus: properties.linkStatus
        ? parseJsString(properties.linkStatus, `LINK_TEMPLATES[${index}].linkStatus`)
        : null,
      brandIcon: properties.brandIcon
        ? parseJsString(properties.brandIcon, `LINK_TEMPLATES[${index}].brandIcon`)
        : null,
      actions,
    };
  });
}

function parseSqlString(value, context) {
  const text = value.trim();
  if (text.length < 2 || !text.startsWith("'") || !text.endsWith("'")) {
    throw new Error(`${context} must be a SQL string literal.`);
  }
  return text.slice(1, -1).replace(/''/g, "'");
}

function parseSqlValue(value, context) {
  const text = value.trim();
  if (text.startsWith("'")) return parseSqlString(text, context);
  const arrayMatch = /^ARRAY\s*\[([\s\S]*)\]$/i.exec(text);
  if (arrayMatch) {
    return splitTopLevel(arrayMatch[1], ",", true).map((item, index) =>
      parseSqlString(item, `${context}[${index}]`),
    );
  }
  if (text === "true") return true;
  if (text === "false") return false;
  if (/^-?\d+$/.test(text)) return Number(text);
  if (text.toUpperCase() === "NULL") return null;
  throw new Error(`${context} has an unsupported SQL value: ${text}`);
}

function parseSeedRows(sql) {
  const insertPattern =
    /INSERT\s+INTO\s+smartlink_link_templates\s*\(([\s\S]*?)\)\s*VALUES\b/gi;
  const rows = [];
  let expectedColumns = null;
  let insert;
  while ((insert = insertPattern.exec(sql)) !== null) {
    const columns = splitTopLevel(insert[1]).map((column) => column.trim());
    if (expectedColumns && columns.join(",") !== expectedColumns.join(",")) {
      throw new Error("Template seed migrations use inconsistent INSERT column lists.");
    }
    expectedColumns ??= columns;
    let cursor = insertPattern.lastIndex;

    while (cursor < sql.length) {
      while (/\s|,/.test(sql[cursor] ?? "")) cursor += 1;
      if (sql.slice(cursor).match(/^ON\s+CONFLICT\b/i)) break;
      if (sql[cursor] !== "(") {
        if (!sql.slice(cursor).trim()) break;
        throw new Error(`Expected a seed row tuple at SQL offset ${cursor}.`);
      }
      const close = findMatchingDelimiter(sql, cursor, "(", ")", true);
      const values = splitTopLevel(sql.slice(cursor + 1, close), ",", true).map(
        (value, index) =>
          parseSqlValue(
            value,
            `seed row ${rows.length + 1} column ${columns[index] ?? index + 1}`,
          ),
      );
      if (values.length !== columns.length) {
        throw new Error(
          `Seed row ${rows.length + 1} has ${values.length} values for ${columns.length} columns.`,
        );
      }
      rows.push(
        Object.fromEntries(columns.map((column, index) => [column, values[index]])),
      );
      cursor = close + 1;
      while (/\s/.test(sql[cursor] ?? "")) cursor += 1;
      if (sql[cursor] === ",") {
        cursor += 1;
        continue;
      }
      if (sql.slice(cursor).match(/^ON\s+CONFLICT\b/i)) break;
      if (!sql.slice(cursor).trim()) break;
      throw new Error(
        `Unexpected SQL after seed row ${rows.length} at offset ${cursor}.`,
      );
    }
    insertPattern.lastIndex = Math.max(insertPattern.lastIndex, cursor);
  }
  if (!expectedColumns)
    throw new Error(
      "Could not locate any smartlink_link_templates INSERT/VALUES statement.",
    );
  return { columns: expectedColumns, rows };
}

function isHttpsUrl(value) {
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      Boolean(url.hostname) &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}

try {
  const templates = parseCatalog(catalogSource);
  const parsedSeeds = parseSeedRows(migration);
  const { columns } = parsedSeeds;
  // The old key remains in migration history and as a DB compatibility row.
  // Exclude that historical alias from the current catalog parity count.
  const rows = parsedSeeds.rows.filter(
    (row) => row.template_id !== "whatsapp-in-app-browser",
  );
  const requiredColumns = [
    "template_id",
    "name",
    "category",
    "mechanism",
    "platforms",
    "action",
    "evidence_status",
    "publication_status",
    "enabled",
    "source_url",
    "policy_version",
  ];
  const allowedCategories = new Set([
    "browser",
    "email",
    "social",
    "messaging",
    "phone",
    "maps",
    "media",
    "productivity",
    "stores",
    "other",
  ]);
  const allowedPlatforms = new Set([
    "android",
    "ios",
    "windows",
    "macos",
    "linux",
    "all",
  ]);
  const allowedMechanisms = new Set([
    "web",
    "android_intent",
    "custom_uri",
    "system_uri",
  ]);
  const expectedFieldIds = {
    website: ["url"],
    "android-browser-intent": ["url"],
    "ios-chrome": ["url"],
    "email-compose": ["recipient", "subject", "body"],
    "phone-dialer": ["phone"],
    "sms-compose": ["phone"],
    "whatsapp-chat": ["phone", "message"],
    "whatsapp-share-link": ["url"],
    "telegram-profile": ["username"],
    "telegram-native": ["username"],
    "google-maps-search": ["query"],
    "android-geo": ["latitude", "longitude", "label"],
    "apple-maps-search": ["query"],
    "spotify-track": ["trackId"],
    "youtube-video": ["videoId"],
    "play-store-listing": ["packageId"],
    "app-store-listing": ["appId"],
    "snapchat-profile": ["username"],
    "instagram-profile": ["username"],
    "instagram-post": ["shortcode"],
    "instagram-reel": ["shortcode"],
    "facebook-profile": ["username"],
    "messenger-chat": ["username"],
    "tiktok-profile": ["username"],
    "tiktok-video": ["username", "videoId"],
    "x-profile": ["username"],
    "x-post": ["postId"],
    "linkedin-profile": ["slug"],
    "linkedin-company": ["slug"],
    "discord-user": ["userId"],
    "discord-invite": ["inviteCode"],
    "reddit-profile": ["username"],
    "reddit-community": ["subreddit"],
    "reddit-post": ["postId"],
    "pinterest-profile": ["username"],
    "pinterest-pin": ["pinId"],
    "signal-chat": ["phone"],
    "viber-chat": ["phone"],
    "netflix-title": ["titleId"],
    "twitch-channel": ["channel"],
    "soundcloud-profile": ["username"],
    "soundcloud-track": ["username", "track"],
    "waze-navigation": ["latitude", "longitude", "label"],
    "uber-destination": ["latitude", "longitude", "label"],
    "zoom-meeting": ["meetingId"],
    "teams-chat": ["email"],
    "slack-channel": ["workspace", "channelId"],
    "notion-page": ["pageUrl"],
    "amazon-product": ["asin"],
    "steam-app": ["appId"],
    "steam-profile": ["vanity"],
    "facebook-post": ["username", "postId"],
  };
  const expectedFieldTypes = {
    website: { url: "url" },
    "android-browser-intent": { url: "url" },
    "ios-chrome": { url: "url" },
    "whatsapp-share-link": { url: "url" },
    "email-compose": { recipient: "email" },
    "phone-dialer": { phone: "tel" },
    "sms-compose": { phone: "tel" },
    "whatsapp-chat": { phone: "tel" },
    "android-geo": { latitude: "number", longitude: "number" },
    "signal-chat": { phone: "tel" },
    "viber-chat": { phone: "tel" },
    "waze-navigation": { latitude: "number", longitude: "number" },
    "uber-destination": { latitude: "number", longitude: "number" },
    "teams-chat": { email: "email" },
    "notion-page": { pageUrl: "url" },
  };
  const requiredFieldIds = {
    website: ["url"],
    "android-browser-intent": ["url"],
    "ios-chrome": ["url"],
    "whatsapp-share-link": ["url"],
    "email-compose": ["recipient"],
    "phone-dialer": ["phone"],
    "sms-compose": ["phone"],
    "whatsapp-chat": ["phone"],
    "telegram-profile": ["username"],
    "telegram-native": ["username"],
    "google-maps-search": ["query"],
    "android-geo": ["latitude", "longitude"],
    "apple-maps-search": ["query"],
    "spotify-track": ["trackId"],
    "youtube-video": ["videoId"],
    "play-store-listing": ["packageId"],
    "app-store-listing": ["appId"],
    "snapchat-profile": ["username"],
    "instagram-profile": ["username"],
    "instagram-post": ["shortcode"],
    "instagram-reel": ["shortcode"],
    "facebook-profile": ["username"],
    "messenger-chat": ["username"],
    "tiktok-profile": ["username"],
    "tiktok-video": ["username", "videoId"],
    "x-profile": ["username"],
    "x-post": ["postId"],
    "linkedin-profile": ["slug"],
    "linkedin-company": ["slug"],
    "discord-user": ["userId"],
    "discord-invite": ["inviteCode"],
    "reddit-profile": ["username"],
    "reddit-community": ["subreddit"],
    "reddit-post": ["postId"],
    "pinterest-profile": ["username"],
    "pinterest-pin": ["pinId"],
    "signal-chat": ["phone"],
    "viber-chat": ["phone"],
    "netflix-title": ["titleId"],
    "twitch-channel": ["channel"],
    "soundcloud-profile": ["username"],
    "soundcloud-track": ["username", "track"],
    "waze-navigation": ["latitude", "longitude"],
    "uber-destination": ["latitude", "longitude"],
    "zoom-meeting": ["meetingId"],
    "teams-chat": ["email"],
    "slack-channel": ["workspace", "channelId"],
    "notion-page": ["pageUrl"],
    "amazon-product": ["asin"],
    "steam-app": ["appId"],
    "steam-profile": ["vanity"],
    "facebook-post": ["postId"],
  };

  if (templates.length !== 52)
    fail(
      `Expected 52 documented templates in the source catalogue; found ${templates.length}.`,
    );
  const columnSet = new Set(columns);
  if (
    columnSet.size !== columns.length ||
    requiredColumns.some((column) => !columnSet.has(column)) ||
    columns.some((column) => !requiredColumns.includes(column))
  ) {
    fail(
      `Migration columns do not match the expected template seed schema: ${columns.join(", ")}.`,
    );
  }

  const templateIds = templates.map((template) => template.id);
  const seedIds = rows.map((row) => row.template_id);
  if (new Set(templateIds).size !== templateIds.length)
    fail("The source template catalogue contains duplicate top-level template IDs.");
  if (new Set(seedIds).size !== seedIds.length)
    fail("The migration contains duplicate template seed IDs.");
  if (rows.length !== 52)
    fail(
      `Expected 52 current SQL seed rows across migrations 0017–0021 (excluding the legacy WhatsApp key); found ${rows.length}.`,
    );

  for (const template of templates) {
    const context = `Template ${template.id}`;
    if (!/^[a-z0-9-]+$/.test(template.id)) fail(`${context}: invalid template ID.`);
    if (!template.name.trim()) fail(`${context}: name is missing.`);
    if (!allowedCategories.has(template.category))
      fail(`${context}: invalid category ${template.category}.`);
    if (
      !template.platforms.length ||
      template.platforms.some((platform) => !allowedPlatforms.has(platform))
    ) {
      fail(`${context}: missing or invalid platforms.`);
    }
    if (!template.action.trim()) fail(`${context}: action is missing.`);
    if (!template.description.trim()) fail(`${context}: description is missing.`);
    if (template.evidence !== "documented")
      fail(`${context}: evidence must be documented.`);
    if (!isHttpsUrl(template.sourceUrl))
      fail(`${context}: sourceUrl must be a valid HTTPS URL.`);
    if (!["verified", "fallback-only", "not-verified"].includes(template.linkStatus)) {
      fail(
        `${context}: linkStatus must explicitly report verified, fallback-only, or not-verified.`,
      );
    }
    const allowedBrandIcons = new Set([
      "snapchat",
      "instagram",
      "facebook",
      "messenger",
      "tiktok",
      "x",
      "linkedin",
      "discord",
      "reddit",
      "pinterest",
      "signal",
      "viber",
      "netflix",
      "twitch",
      "soundcloud",
      "waze",
      "uber",
      "zoom",
      "teams",
      "slack",
      "notion",
      "amazon",
      "steam",
      "whatsapp",
      "telegram",
      "spotify",
      "youtube",
      "google-play",
      "app-store",
      "chrome",
      "google-maps",
      "apple-maps",
    ]);
    if (template.brandIcon && !allowedBrandIcons.has(template.brandIcon)) {
      fail(`${context}: unknown inline brand icon ${template.brandIcon}.`);
    }
    if (
      Object.hasOwn(expectedFieldIds, template.id) &&
      ![
        "website",
        "android-browser-intent",
        "email-compose",
        "phone-dialer",
        "sms-compose",
        "android-geo",
      ].includes(template.id) &&
      !template.brandIcon
    ) {
      fail(`${context}: app template is missing its inline brand icon.`);
    }

    const fieldIds = template.fields.map((field) => field.id);
    if (!template.fields.length) fail(`${context}: fields are missing.`);
    if (new Set(fieldIds).size !== fieldIds.length)
      fail(`${context}: duplicate field IDs.`);
    const expected = expectedFieldIds[template.id];
    if (
      !expected ||
      fieldIds.length !== expected.length ||
      expected.some((id) => !fieldIds.includes(id))
    ) {
      fail(`${context}: parsed fields do not match the documented field contract.`);
    }
    for (const field of template.fields) {
      if (!/^[A-Za-z][A-Za-z0-9]*$/.test(field.id))
        fail(`${context}: invalid field ID ${field.id}.`);
      if (!field.label.trim() || !field.placeholder.trim())
        fail(`${context}.${field.id}: label or placeholder is missing.`);
      if (
        field.type &&
        !["text", "url", "email", "tel", "number"].includes(field.type)
      ) {
        fail(`${context}.${field.id}: invalid input type ${field.type}.`);
      }
      const expectedType = expectedFieldTypes[template.id]?.[field.id];
      if (expectedType && field.type !== expectedType) {
        fail(
          `${context}.${field.id}: expected input type ${expectedType}, found ${field.type ?? "missing"}.`,
        );
      }
      if (
        requiredFieldIds[template.id]?.includes(field.id) &&
        field.required !== true
      ) {
        fail(`${context}.${field.id}: required input flag is missing or false.`);
      }
    }
  }

  const templateById = new Map(templates.map((template) => [template.id, template]));
  const seedById = new Map(rows.map((row) => [row.template_id, row]));
  const missing = templateIds.filter((id) => !seedById.has(id));
  const unexpected = seedIds.filter((id) => !templateById.has(id));
  if (missing.length) fail(`Missing migration seeds: ${missing.join(", ")}.`);
  if (unexpected.length) fail(`Unexpected migration seeds: ${unexpected.join(", ")}.`);

  for (const template of templates) {
    const seed = seedById.get(template.id);
    if (!seed) continue;
    const context = `Seed ${template.id}`;
    if (seed.name !== template.name)
      fail(`${context}: name does not match the source catalogue.`);
    if (seed.category !== template.category)
      fail(`${context}: category does not match the source catalogue.`);
    if (
      seed.platforms.length !== template.platforms.length ||
      template.platforms.some((value, index) => seed.platforms[index] !== value)
    ) {
      fail(`${context}: platforms do not match the source catalogue.`);
    }
    if (seed.action !== template.action)
      fail(`${context}: action does not match the source catalogue.`);
    if (!allowedMechanisms.has(seed.mechanism)) fail(`${context}: invalid mechanism.`);
    const originalTemplateIds = new Set([
      "website",
      "android-browser-intent",
      "ios-chrome",
      "email-compose",
      "phone-dialer",
      "sms-compose",
      "whatsapp-chat",
      "telegram-profile",
      "telegram-native",
      "google-maps-search",
      "android-geo",
      "apple-maps-search",
      "spotify-track",
      "youtube-video",
      "play-store-listing",
      "app-store-listing",
    ]);
    const expectedEvidenceStatus = originalTemplateIds.has(template.id)
      ? "documented"
      : "candidate";
    if (seed.evidence_status !== expectedEvidenceStatus) {
      fail(`${context}: evidence_status must be ${expectedEvidenceStatus}.`);
    }
    if (seed.publication_status !== "enabled")
      fail(`${context}: publication_status must be enabled.`);
    if (seed.enabled !== true) fail(`${context}: enabled must be true.`);
    if (!isHttpsUrl(seed.source_url))
      fail(`${context}: source_url must be a valid HTTPS URL.`);
    if (seed.source_url !== template.sourceUrl)
      fail(`${context}: source_url does not match the source catalogue.`);
    if (!Number.isInteger(seed.policy_version) || seed.policy_version < 1)
      fail(`${context}: policy_version must be a positive integer.`);
  }

  if (!/ON\s+CONFLICT\s*\(template_id\)\s*DO\s+UPDATE\s+SET/i.test(migration)) {
    fail("Template seed must reconcile existing rows with ON CONFLICT DO UPDATE.");
  }
  if (!/publication_status\s*=\s*EXCLUDED\.publication_status/i.test(migration)) {
    fail("Template seed must reconcile publication_status.");
  }
  if (!/enabled\s*=\s*EXCLUDED\.enabled/i.test(migration)) {
    fail("Template seed must reconcile enabled state.");
  }
  if (!templateById.has("telegram-native") || !seedById.has("telegram-native")) {
    fail("Telegram native URI template is not seeded.");
  }
  const whatsappTemplate = templateById.get("whatsapp-share-link");
  if (
    !whatsappTemplate ||
    whatsappTemplate.category !== "messaging" ||
    whatsappTemplate.linkStatus !== "fallback-only" ||
    whatsappTemplate.brandIcon !== "whatsapp" ||
    whatsappTemplate.name !== "WhatsApp share link"
  ) {
    fail(
      "WhatsApp must be named as a messaging/share-link template, not as an in-app browser detector.",
    );
  }
  const whatsappBuilder =
    /case "whatsapp-share-link":\s*\{([\s\S]*?)\n {4}\}/m.exec(catalogSource)?.[1] ??
    "";
  if (
    !whatsappBuilder.includes("safeWebUrl(input, true)") ||
    !whatsappBuilder.includes("fallbackUrl = parsed.href") ||
    !whatsappBuilder.includes("https://wa.me/?text=${encodeURIComponent(parsed.href)}")
  ) {
    fail(
      "WhatsApp browser template must build the official HTTPS wa.me prefill route and retain the original HTTPS destination as fallback.",
    );
  }
  const appDetectionSource = await readFile("src/lib/app-link-detection.mjs", "utf8");
  if (
    !appDetectionSource.includes('"whatsapp-in-app-browser": "whatsapp-share-link"')
  ) {
    fail("Legacy WhatsApp template IDs must map to the WhatsApp share-link key.");
  }
  if (!catalogSource.includes('name: "WhatsApp share link"')) {
    fail("The current UI catalogue must use the WhatsApp share-link label.");
  }
  if (
    !shortenerRouteSource.includes('["whatsapp-share-link", "whatsapp-in-app-browser"]')
  ) {
    fail("The public shortener must preserve legacy WhatsApp fallback compatibility.");
  }
  if (
    !smartlinksSource.includes('["whatsapp-share-link", "whatsapp-in-app-browser"]')
  ) {
    fail(
      "Smartlink creation must preserve the embedded HTTPS fallback for legacy and current WhatsApp share links.",
    );
  }
  if (!migration.includes("whatsapp-share-link")) {
    fail("The 3.0.0 migration must seed the current WhatsApp share-link key.");
  }
  for (const version of [
    "0017_reconcile_public_link_templates",
    "0018_add_popular_app_link_templates",
    "0019_whatsapp_in_app_browser_link_template",
    "0021_whatsapp_share_link_naming_and_app_links",
    "0022_smartlink_app_link_metadata",
  ]) {
    if (!migration.includes(`VALUES ('${version}')`)) {
      fail(
        `Migration ${version} must register its own schema_migrations ledger entry.`,
      );
    }
  }

  if (failures.length) {
    process.stderr.write(`${failures.join("\n")}\n`);
    process.exitCode = 1;
  } else {
    const fieldCount = templates.reduce(
      (total, template) => total + template.fields.length,
      0,
    );
    process.stdout.write(
      `Public Link Generator seed audit passed: ${templates.length} templates, ${fieldCount} nested fields, and ${rows.length} SQL upsert rows matched across migrations 0017–0022; app status, inline brand icons, URLs, field contracts, platform arrays, enablement, Telegram URI, WhatsApp share-link naming compatibility, and migration ledger validated.\n`,
    );
  }
} catch (error) {
  process.stderr.write(
    `Public Link Generator seed audit could not parse the catalogue or migration: ${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exitCode = 1;
}
