const RESEARCHABLE_FIELDS = new Set([
  "brand",
  "device_name",
  "codename",
  "release_date",
  "markets_regions",
  "chipset",
  "cpu_cores",
  "gpu",
  "ram_options",
  "storage_options",
  "screen_resolution_px",
  "ppi",
  "android_versions_supported",
  "build_ids_per_version",
  "firmware_pda_version",
  "security_patch_level",
  "sku_csc_region_code",
]);

const FIELD_TYPES = {
  brand: "text",
  device_name: "text",
  codename: "text",
  release_date: "date",
  markets_regions: "string_array",
  chipset: "text",
  cpu_cores: "integer",
  gpu: "text",
  ram_options: "number_array",
  storage_options: "string_array",
  screen_resolution_px: "resolution",
  ppi: "number",
  android_versions_supported: "string_array",
  build_ids_per_version: "object",
  firmware_pda_version: "text",
  security_patch_level: "date",
  sku_csc_region_code: "text",
};
const TEXT_LIMITS = {
  brand: 80,
  device_name: 160,
  codename: 120,
  chipset: 160,
  gpu: 240,
  firmware_pda_version: 120,
  sku_csc_region_code: 80,
};

export function exactModelCodeMatch(text, modelCode) {
  if (
    typeof text !== "string" ||
    typeof modelCode !== "string" ||
    !/^[A-Z0-9][A-Z0-9._-]{1,39}$/i.test(modelCode)
  )
    return false;
  const escaped = modelCode.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^A-Z0-9])${escaped}(?=$|[^A-Z0-9])`, "i").test(text);
}

export { isAllowedResearchUrl } from "./device-research-adapters.mjs";

export function researchCacheKey(modelCode, sourceKey, sourceVersion) {
  const model = String(modelCode ?? "")
    .trim()
    .toUpperCase();
  const source = String(sourceKey ?? "")
    .trim()
    .toLowerCase();
  const version = String(sourceVersion ?? "").trim();
  if (
    !/^[A-Z0-9][A-Z0-9._-]{1,39}$/.test(model) ||
    !/^[a-z0-9_-]{2,40}$/.test(source) ||
    !/^[A-Za-z0-9._-]{1,60}$/.test(version)
  ) {
    throw new Error("Invalid research cache key components.");
  }
  return `${model}|${source}|${version}`;
}

export function allResearchSourcesPermanentlyBlocked(sourceStates, expectedSourceKeys) {
  if (
    !Array.isArray(sourceStates) ||
    !Array.isArray(expectedSourceKeys) ||
    expectedSourceKeys.length === 0
  ) {
    return false;
  }

  const expectedKeys = new Set(expectedSourceKeys);
  if (
    expectedKeys.size !== expectedSourceKeys.length ||
    sourceStates.length !== expectedKeys.size
  ) {
    return false;
  }

  const availabilityByKey = new Map();
  for (const sourceState of sourceStates) {
    if (
      !sourceState ||
      typeof sourceState.source_key !== "string" ||
      typeof sourceState.availability !== "string" ||
      availabilityByKey.has(sourceState.source_key)
    ) {
      return false;
    }
    availabilityByKey.set(sourceState.source_key, sourceState.availability);
  }

  return [...expectedKeys].every(
    (sourceKey) => availabilityByKey.get(sourceKey) === "blocked",
  );
}

export function retryDelaySeconds(attempt, retryAfterSeconds = 0) {
  const safeAttempt = Math.max(1, Math.min(12, Number(attempt) || 1));
  const backoff = Math.min(86_400, 60 * 2 ** (safeAttempt - 1));
  const requested = Math.max(0, Math.min(86_400, Number(retryAfterSeconds) || 0));
  return Math.max(backoff, requested);
}

export function parseRetryAfter(value, nowMs = Date.now()) {
  if (!value) return 0;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0)
    return Math.min(86_400, Math.ceil(seconds));
  const date = Date.parse(value);
  return Number.isFinite(date)
    ? Math.max(0, Math.min(86_400, Math.ceil((date - nowMs) / 1000)))
    : 0;
}

function stripWikiMarkup(value) {
  return String(value ?? "")
    .replace(/<ref\b[^>]*>[\s\S]*?<\/ref>/gi, " ")
    .replace(/<ref\b[^/]*\/>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\{\{[^{}]*\}\}/g, " ")
    .replace(/\[\[([^|\]]+\|)?([^\]]+)\]\]/g, "$2")
    .replace(/\[https?:\/\/[^\s\]]+\s+([^\]]+)\]/g, "$1")
    .replace(/'''?/g, "")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&ndash;/gi, "–")
    .replace(/&times;/gi, "×")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/\s+/g, " ")
    .trim();
}

function infoboxValue(source, labels) {
  const names = labels
    .map((label) => label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|");
  const expression = new RegExp(`^\\s*\\|\\s*(?:${names})\\s*=\\s*(.*?)\\s*$`, "im");
  const match = expression.exec(source);
  if (!match?.[1]) return null;
  const value = stripWikiMarkup(match[1])
    .replace(/\s*\{\{.*$/, "")
    .trim();
  return value && value.length <= 240 ? value : null;
}

function numbersWithUnit(value, units) {
  if (!value) return [];
  const unitPattern = units.join("|");
  const regex = new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(?:${unitPattern})\\b`, "gi");
  const result = [];
  for (const match of value.matchAll(regex)) {
    const number = Number(match[1]);
    if (
      Number.isFinite(number) &&
      number > 0 &&
      number <= 4096 &&
      !result.includes(number)
    ) {
      result.push(number);
    }
  }
  return result.slice(0, 12);
}

function parseResolution(value) {
  if (!value) return null;
  const match = /(\d{3,5})\s*[×x]\s*(\d{3,5})/i.exec(value);
  if (!match) return null;
  const width = Number(match[1]);
  const height = Number(match[2]);
  if (width < 240 || height < 240 || width > 30000 || height > 30000) return null;
  return { width, height, source_confirmed: true };
}

function parsePpi(value) {
  if (!value) return null;
  const match = /(?:~\s*)?(\d{2,4}(?:\.\d+)?)\s*(?:ppi|pixels?\s+per\s+inch)/i.exec(
    value,
  );
  if (!match) return null;
  const number = Number(match[1]);
  return number >= 40 && number <= 2000 ? number : null;
}

function parseCpuCores(value) {
  if (!value) return null;
  const explicit = /\b(\d{1,3})\s*(?:physical\s+)?cores?\b/i.exec(value);
  if (explicit) {
    const number = Number(explicit[1]);
    return number >= 1 && number <= 128 ? number : null;
  }
  const word = /\b(dual|quad|hexa|hex|octa|deca)-core\b/i
    .exec(value)?.[1]
    ?.toLowerCase();
  const map = { dual: 2, quad: 4, hexa: 6, hex: 6, octa: 8, deca: 10 };
  return word ? (map[word] ?? null) : null;
}

export function extractDeviceFacts(title, wikitext, modelCode) {
  if (
    typeof title !== "string" ||
    typeof wikitext !== "string" ||
    !exactModelCodeMatch(`${title}\n${wikitext}`, modelCode)
  ) {
    return { matched: false, fields: {}, notes: {}, sourceTitle: null };
  }

  const fields = {};
  const notes = {};
  const put = (key, value, note) => {
    if (
      value !== null &&
      value !== undefined &&
      !(Array.isArray(value) && value.length === 0)
    ) {
      fields[key] = value;
      notes[key] = note;
    }
  };
  const sourceNote =
    "Candidate extracted from an exact model-code match in a public Wikipedia article. Secondary source; human review required; not manufacturer-verified.";

  // Only explicit infobox labels are accepted. No model-name inference or spec guessing.
  const manufacturer = infoboxValue(wikitext, ["manufacturer", "brand"]);
  put(
    "brand",
    manufacturer,
    `${sourceNote} Explicit manufacturer/brand infobox label.`,
  );
  const deviceName = stripWikiMarkup(title).slice(0, 160);
  if (deviceName && !exactModelCodeMatch(deviceName, modelCode)) {
    put(
      "device_name",
      deviceName,
      `${sourceNote} Article title; exact model code also occurs in the article.`,
    );
  }
  put(
    "codename",
    infoboxValue(wikitext, ["codename", "device codename"]),
    `${sourceNote} Explicit codename label.`,
  );
  const release = infoboxValue(wikitext, [
    "released",
    "release date",
    "first released",
  ]);
  const releaseDate = release && /\b\d{4}-\d{2}-\d{2}\b/.exec(release)?.[0];
  put(
    "release_date",
    releaseDate ?? null,
    `${sourceNote} Exact ISO date in release field.`,
  );
  const markets = infoboxValue(wikitext, ["markets", "market"]);
  if (markets) {
    const values = markets
      .split(/[,;/]/)
      .map((v) => v.trim())
      .filter((v) => v.length > 1 && v.length <= 60)
      .slice(0, 12);
    put(
      "markets_regions",
      values.length ? values : null,
      `${sourceNote} Explicit markets label.`,
    );
  }

  put(
    "chipset",
    infoboxValue(wikitext, ["chipset", "system-on-chip", "soc"]),
    `${sourceNote} Explicit chipset/SoC label.`,
  );
  const cpuText = infoboxValue(wikitext, ["cpu", "central processing unit"]);
  put(
    "cpu_cores",
    parseCpuCores(cpuText),
    `${sourceNote} Core count parsed only from an explicit CPU field.`,
  );
  put(
    "gpu",
    infoboxValue(wikitext, ["gpu", "graphics processing unit"]),
    `${sourceNote} Explicit GPU label.`,
  );

  const ramText = infoboxValue(wikitext, ["memory", "ram"]);
  put(
    "ram_options",
    numbersWithUnit(ramText, ["gb", "gib"]),
    `${sourceNote} Explicit RAM/memory label; values are GiB/GB as written.`,
  );
  const storageText = infoboxValue(wikitext, [
    "internal storage",
    "storage",
    "flash memory",
  ]);
  if (storageText) {
    const storage = [];
    for (const match of storageText.matchAll(/(\d+(?:\.\d+)?)\s*(GB|TB)\b/gi)) {
      const number = Number(match[1]);
      const unit = match[2].toUpperCase();
      if (number > 0 && number <= 4096) storage.push(`${number} ${unit}`);
    }
    put(
      "storage_options",
      [...new Set(storage)].slice(0, 12),
      `${sourceNote} Explicit storage label.`,
    );
  }

  const resolutionText = infoboxValue(wikitext, [
    "display resolution",
    "resolution",
    "display",
  ]);
  put(
    "screen_resolution_px",
    parseResolution(resolutionText),
    `${sourceNote} Explicit pixel dimensions; manufacturer page must still be checked.`,
  );
  put(
    "ppi",
    parsePpi(infoboxValue(wikitext, ["pixel density", "ppi"])),
    `${sourceNote} Explicit pixel-density label.`,
  );

  return {
    matched: true,
    fields,
    notes,
    sourceTitle: stripWikiMarkup(title).slice(0, 160),
  };
}

function numericValue(value) {
  const number = typeof value === "number" ? value : Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
}

function signalTop(values) {
  if (!Array.isArray(values)) return null;
  const valid = values
    .filter((entry) => entry && typeof entry === "object")
    .map((entry) => ({
      value: entry.value,
      count: Math.max(0, Number(entry.count) || 0),
    }))
    .filter(
      (entry) => entry.count >= 2 && entry.value !== null && entry.value !== undefined,
    )
    .sort((a, b) => b.count - a.count)[0];
  return valid ?? null;
}

function gpuFamily(value) {
  const text = String(value ?? "").toLowerCase();
  if (/adreno|qualcomm/.test(text)) return "qualcomm";
  if (/\bmali\b|arm\b/.test(text)) return "arm";
  if (/powervr|imagination/.test(text)) return "powervr";
  if (/apple\s*(?:gpu|a\d|m\d)|apple gpu/.test(text)) return "apple";
  if (/nvidia|geforce/.test(text)) return "nvidia";
  if (/amd|radeon/.test(text)) return "amd";
  if (/intel|iris|uhd graphics/.test(text)) return "intel";
  if (/vivante/.test(text)) return "vivante";
  return null;
}

function gpuNumbers(value) {
  return (String(value ?? "").match(/\b\d{2,4}\b/g) ?? []).slice(-3);
}

function compareGpu(observed, catalog) {
  const observedFamily = gpuFamily(observed);
  const catalogFamily = gpuFamily(catalog);
  if (!observedFamily || !catalogFamily) return "ambiguous";
  if (observedFamily !== catalogFamily) return "conflict";
  const left = gpuNumbers(observed);
  const right = gpuNumbers(catalog);
  if (left.length && right.length && left.some((value) => right.includes(value)))
    return "match";
  return "ambiguous";
}

function compareCpu(observed, catalog) {
  const value = numericValue(observed);
  const target = numericValue(catalog);
  if (!value || !target) return "ambiguous";
  if (value === target) return "match";
  // hardwareConcurrency is a browser logical-processor hint; physical/logical core
  // counts can differ and browsers may reduce the exposed value.
  if (value <= target) return "ambiguous";
  return value > target + 2 ? "conflict" : "ambiguous";
}

function compareRam(observed, catalog) {
  const value = numericValue(observed);
  const options = Array.isArray(catalog)
    ? catalog.map(numericValue).filter(Boolean)
    : [];
  if (!value || !options.length) return "ambiguous";
  if (options.includes(value)) return "match";
  const maximum = Math.max(...options);
  if (value <= maximum) return "ambiguous";
  return "conflict";
}

function compareScreen(observed, catalog) {
  if (
    !observed ||
    typeof observed !== "object" ||
    !catalog ||
    typeof catalog !== "object"
  )
    return "ambiguous";
  const observedWidth = numericValue(observed.width);
  const observedHeight = numericValue(observed.height);
  const targetWidth = numericValue(catalog.width);
  const targetHeight = numericValue(catalog.height);
  if (!observedWidth || !observedHeight || !targetWidth || !targetHeight)
    return "ambiguous";
  const a = [
    Math.min(observedWidth, observedHeight),
    Math.max(observedWidth, observedHeight),
  ];
  const b = [Math.min(targetWidth, targetHeight), Math.max(targetWidth, targetHeight)];
  const difference = Math.max(
    Math.abs(a[0] - b[0]) / b[0],
    Math.abs(a[1] - b[1]) / b[1],
  );
  if (difference <= 0.05) return "match";
  if (difference <= 0.15) return "ambiguous";
  return "conflict";
}

export function compareDeviceSignals(catalog, observed) {
  const comparisons = {};
  const evidence = catalog?.field_evidence ?? {};
  const grades = catalog?.evidence_grade_per_field ?? {};
  const sourceBacked = (field) =>
    Boolean(evidence[field]?.source_url) &&
    ["candidate", "derived", "verified"].includes(
      grades[field] ?? evidence[field]?.grade,
    );

  const targets = {
    cpu_cores: catalog?.cpu_cores,
    gpu: catalog?.gpu,
    ram_options: catalog?.ram_options,
    screen_resolution_px: catalog?.screen_resolution_px,
  };
  const sources = {
    cpu_cores: sourceBacked("cpu_cores"),
    gpu: sourceBacked("gpu"),
    ram_options: sourceBacked("ram_options"),
    screen_resolution_px:
      sourceBacked("screen_resolution_px") &&
      catalog?.screen_resolution_px?.source_confirmed === true,
  };

  const specs = [
    ["cpu_cores", "cpu", compareCpu],
    ["gpu", "gpu", compareGpu],
    ["ram_options", "ram", compareRam],
    ["screen_resolution_px", "screen", compareScreen],
  ];
  for (const [field, key, compare] of specs) {
    const top = signalTop(observed?.[key]);
    if (
      !sources[field] ||
      !top ||
      targets[field] === null ||
      targets[field] === undefined
    )
      continue;
    const state = compare(top.value, targets[field]);
    comparisons[field] = {
      state,
      observed: top.value,
      observation_count: top.count,
      catalog_value: targets[field],
      catalog_grade: grades[field] ?? evidence[field]?.grade ?? "empty",
      source_url: evidence[field]?.source_url ?? null,
      caveat:
        field === "cpu_cores"
          ? "Browser logical CPU concurrency is not necessarily the physical CPU core count."
          : field === "ram_options"
            ? "navigator.deviceMemory is a coarse bucket and may be capped below installed RAM."
            : field === "gpu"
              ? "WebGL renderer strings may be masked, translated, or driver-specific."
              : "Screen dimensions are browser estimates and can differ due to display scaling, orientation, or viewport behavior.",
    };
  }

  const states = Object.values(comparisons).map((item) => item.state);
  const matchCount = states.filter((state) => state === "match").length;
  const conflictCount = states.filter((state) => state === "conflict").length;
  const ambiguousCount = states.filter((state) => state === "ambiguous").length;
  const sourceGrades = Object.values(comparisons).map((item) => item.catalog_grade);
  const candidateOnly =
    sourceGrades.length > 0 && sourceGrades.every((grade) => grade === "candidate");
  const rawConfidence = Math.max(
    0,
    Math.min(100, matchCount * 30 + ambiguousCount * 8 - conflictCount * 28),
  );
  const confidence = candidateOnly ? Math.min(55, rawConfidence) : rawConfidence;
  const status =
    conflictCount > 0
      ? "needs_review"
      : matchCount >= 2
        ? "corroborated"
        : "insufficient";

  return {
    comparisons,
    compared_signal_count: states.length,
    compatible_count: matchCount,
    ambiguous_count: ambiguousCount,
    conflict_count: conflictCount,
    confidence,
    status,
    candidate_only: candidateOnly,
    model_match_suggested: false,
  };
}

export function validateCandidateValue(field, value) {
  if (!RESEARCHABLE_FIELDS.has(field)) return { ok: false, value: null };
  const type = FIELD_TYPES[field];
  if (type === "text") {
    if (
      typeof value !== "string" ||
      !value.trim() ||
      value.length > (TEXT_LIMITS[field] ?? 240) ||
      /[\u0000-\u001f\u007f]/.test(value)
    )
      return { ok: false, value: null };
    return { ok: true, value: value.trim() };
  }
  if (type === "date") {
    if (
      typeof value !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      Number.isNaN(Date.parse(`${value}T00:00:00Z`))
    )
      return { ok: false, value: null };
    return { ok: true, value };
  }
  if (type === "integer") {
    const number = numericValue(value);
    return number && Number.isInteger(number) && number <= 128
      ? { ok: true, value: number }
      : { ok: false, value: null };
  }
  if (type === "number") {
    const number = numericValue(value);
    return number && number <= 2000
      ? { ok: true, value: number }
      : { ok: false, value: null };
  }
  if (type === "string_array") {
    if (
      !Array.isArray(value) ||
      value.length < 1 ||
      value.length > 20 ||
      value.some((item) => typeof item !== "string" || !item.trim() || item.length > 80)
    ) {
      return { ok: false, value: null };
    }
    return { ok: true, value: [...new Set(value.map((item) => item.trim()))] };
  }
  if (type === "number_array") {
    if (
      !Array.isArray(value) ||
      value.length < 1 ||
      value.length > 12 ||
      value.some((item) => !numericValue(item) || Number(item) > 4096)
    )
      return { ok: false, value: null };
    return { ok: true, value: [...new Set(value.map(Number))] };
  }
  if (type === "resolution") {
    if (
      !value ||
      typeof value !== "object" ||
      !Number.isInteger(value.width) ||
      !Number.isInteger(value.height) ||
      value.width < 240 ||
      value.height < 240 ||
      value.width > 30000 ||
      value.height > 30000 ||
      value.source_confirmed !== true
    )
      return { ok: false, value: null };
    return {
      ok: true,
      value: { width: value.width, height: value.height, source_confirmed: true },
    };
  }
  if (type === "object") {
    if (
      !value ||
      typeof value !== "object" ||
      Array.isArray(value) ||
      Object.keys(value).length > 30
    )
      return { ok: false, value: null };
    return { ok: true, value };
  }
  return { ok: false, value: null };
}

export function sourceRequestRetryable(status) {
  return status === 408 || status === 425 || status === 429 || status >= 500;
}
