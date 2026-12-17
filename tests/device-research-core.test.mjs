import test from "node:test";
import assert from "node:assert/strict";
import {
  allResearchSourcesPermanentlyBlocked,
  compareDeviceSignals,
  exactModelCodeMatch,
  extractDeviceFacts,
  isAllowedResearchUrl,
  parseRetryAfter,
  researchCacheKey,
  retryDelaySeconds,
  sourceRequestRetryable,
  validateCandidateValue,
} from "../src/lib/device-research-core.mjs";

const wikitext = `{{Infobox mobile phone
| model = SM-S928B
| manufacturer = Samsung
| chipset = Qualcomm Snapdragon 8 Gen 3
| cpu = octa-core
| gpu = Adreno 750
| ram = 12 GB
| internal storage = 256 GB, 512 GB
| display resolution = 1440 × 3120 pixels
| pixel density = 505 ppi
}}`;

test("research queue blocks only when every configured source is permanently blocked", () => {
  const expectedKeys = ["wikipedia_en", "wikidata_wdqs", "gsmarena", "techapi"];
  const blocked = expectedKeys.map((source_key) => ({
    source_key,
    availability: "blocked",
  }));

  assert.equal(allResearchSourcesPermanentlyBlocked(blocked, expectedKeys), true);
  for (const availability of ["active", "paused", "error", "missing"]) {
    assert.equal(
      allResearchSourcesPermanentlyBlocked(
        blocked.map((source) =>
          source.source_key === "gsmarena" ? { ...source, availability } : source,
        ),
        expectedKeys,
      ),
      false,
    );
  }
  assert.equal(
    allResearchSourcesPermanentlyBlocked(blocked.slice(0, 2), expectedKeys),
    false,
  );
  assert.equal(
    allResearchSourcesPermanentlyBlocked(
      [...blocked, { source_key: "gsmarena", availability: "blocked" }],
      expectedKeys,
    ),
    false,
  );
  assert.equal(
    allResearchSourcesPermanentlyBlocked(
      blocked.map((source) =>
        source.source_key === "wikidata_wdqs"
          ? { ...source, availability: "error" }
          : source,
      ),
      expectedKeys,
    ),
    false,
  );
  assert.equal(
    allResearchSourcesPermanentlyBlocked(
      blocked.map((source) =>
        source.source_key === "techapi"
          ? { ...source, availability: "active" }
          : source,
      ),
      expectedKeys,
    ),
    false,
  );
});

test("exact model token matching rejects substrings and suffix collisions", () => {
  assert.equal(exactModelCodeMatch("Model SM-S928B build", "SM-S928B"), true);
  assert.equal(exactModelCodeMatch("XSM-S928B", "SM-S928B"), false);
  assert.equal(exactModelCodeMatch("SM-S928BA", "SM-S928B"), false);
  assert.equal(exactModelCodeMatch("SM-S928B", "not-a-model"), false);
});

test("research parser extracts only explicit infobox facts after exact model match", () => {
  const result = extractDeviceFacts("Samsung Galaxy S24 Ultra", wikitext, "SM-S928B");
  assert.equal(result.matched, true);
  assert.equal(result.fields.brand, "Samsung");
  assert.equal(result.fields.device_name, "Samsung Galaxy S24 Ultra");
  assert.equal(result.fields.cpu_cores, 8);
  assert.equal(result.fields.gpu, "Adreno 750");
  assert.deepEqual(result.fields.ram_options, [12]);
  assert.deepEqual(result.fields.storage_options, ["256 GB", "512 GB"]);
  assert.deepEqual(result.fields.screen_resolution_px, {
    width: 1440,
    height: 3120,
    source_confirmed: true,
  });
  assert.equal(result.fields.ppi, 505);
  assert.equal(result.fields.release_date, undefined);
});

test("research parser returns honest empty when exact model code is absent", () => {
  const result = extractDeviceFacts(
    "Samsung Galaxy S24 Ultra",
    wikitext.replace("SM-S928B", "SM-S928C"),
    "SM-S928B",
  );
  assert.equal(result.matched, false);
  assert.deepEqual(result.fields, {});
});

test("research parser does not infer CPU cores from chipset marketing text", () => {
  const source = `{{Infobox
| model = SM-S928B
| chipset = Octa-core marketing name Snapdragon
| processor = Qualcomm
}}`;
  const result = extractDeviceFacts("Device", source, "SM-S928B");
  assert.equal(result.fields.cpu_cores, undefined);
});

test("fixed source allowlist accepts only HTTPS routes for all four configured sources", () => {
  assert.equal(isAllowedResearchUrl("https://en.wikipedia.org/robots.txt"), true);
  assert.equal(
    isAllowedResearchUrl(
      "https://en.wikipedia.org/w/rest.php/v1/search/page?q=SM-S928B",
    ),
    true,
  );
  assert.equal(
    isAllowedResearchUrl("https://en.wikipedia.org/wiki/Samsung_Galaxy"),
    true,
  );
  assert.equal(isAllowedResearchUrl("http://en.wikipedia.org/wiki/Samsung"), false);
  assert.equal(isAllowedResearchUrl("https://evil.example/w/rest.php/v1/page"), false);
  assert.equal(
    isAllowedResearchUrl("https://en.wikipedia.org.evil.example/wiki/A"),
    false,
  );
  assert.equal(
    isAllowedResearchUrl("https://user:pass@en.wikipedia.org/wiki/A"),
    false,
  );
  assert.equal(isAllowedResearchUrl("https://en.wikipedia.org:8443/wiki/A"), false);
  assert.equal(isAllowedResearchUrl("https://en.wikipedia.org/w/index.php"), false);
  assert.equal(
    isAllowedResearchUrl("https://www.wikidata.org/w/api.php?action=wbsearchentities"),
    false,
  );
  assert.equal(isAllowedResearchUrl("https://www.wikidata.org/wiki/Q12345"), true);
  assert.equal(isAllowedResearchUrl("https://query.wikidata.org/sparql"), true);
  assert.equal(isAllowedResearchUrl("https://query.wikidata.org/evil"), false);
  assert.equal(isAllowedResearchUrl("https://www.gsmarena.com/model-13610.php"), true);
  assert.equal(isAllowedResearchUrl("https://www.gsmarena.com/search.php"), false);
  assert.equal(
    isAllowedResearchUrl(
      "https://gettechapi.github.io/TechAPI/v1/smartphones/search.json",
    ),
    true,
  );
  assert.equal(
    isAllowedResearchUrl(
      "http://gettechapi.github.io/TechAPI/v1/smartphones/search.json",
    ),
    false,
  );
});

test("research cache key normalizes model code and pins source adapter version", () => {
  assert.equal(
    researchCacheKey(" sm-s928b ", "Wikipedia_EN", "mediawiki-rest-v1"),
    "SM-S928B|wikipedia_en|mediawiki-rest-v1",
  );
  assert.throws(() => researchCacheKey("SM/S928B", "wikipedia_en", "v1"));
});

test("retry backoff is exponential, capped, and never undercuts Retry-After", () => {
  assert.equal(retryDelaySeconds(1), 60);
  assert.equal(retryDelaySeconds(2), 120);
  assert.equal(retryDelaySeconds(3, 900), 900);
  assert.equal(retryDelaySeconds(12), 86_400);
  assert.equal(parseRetryAfter("15"), 15);
  assert.equal(parseRetryAfter("invalid"), 0);
  assert.equal(sourceRequestRetryable(429), true);
  assert.equal(sourceRequestRetryable(503), true);
  assert.equal(sourceRequestRetryable(404), false);
});

test("candidate validation enforces catalog field types and bounds", () => {
  assert.deepEqual(validateCandidateValue("cpu_cores", 8), { ok: true, value: 8 });
  assert.equal(validateCandidateValue("cpu_cores", 999).ok, false);
  assert.equal(validateCandidateValue("model_code", "SM-S928B").ok, false);
  assert.equal(validateCandidateValue("brand", "Samsung\nInjected").ok, false);
  assert.deepEqual(
    validateCandidateValue("screen_resolution_px", {
      width: 1440,
      height: 3120,
      source_confirmed: true,
    }),
    { ok: true, value: { width: 1440, height: 3120, source_confirmed: true } },
  );
  assert.equal(
    validateCandidateValue("screen_resolution_px", {
      width: 1440,
      height: 3120,
      estimate: true,
    }).ok,
    false,
  );
});

const sourceBackedCandidateCatalog = {
  cpu_cores: 8,
  gpu: "Adreno 750",
  ram_options: [12],
  screen_resolution_px: { width: 1440, height: 3120, source_confirmed: true },
  field_evidence: Object.fromEntries(
    ["cpu_cores", "gpu", "ram_options", "screen_resolution_px"].map((field) => [
      field,
      { source_url: "https://en.wikipedia.org/wiki/Device", grade: "candidate" },
    ]),
  ),
  evidence_grade_per_field: {
    cpu_cores: "candidate",
    gpu: "candidate",
    ram_options: "candidate",
    screen_resolution_px: "candidate",
  },
};

test("signal matching needs two independent compatible observations and caps candidate confidence", () => {
  const result = compareDeviceSignals(sourceBackedCandidateCatalog, {
    cpu: [{ value: 8, count: 4 }],
    gpu: [{ value: "Adreno 750", count: 4 }],
    ram: [{ value: 12, count: 4 }],
    screen: [{ value: { width: 1440, height: 3120 }, count: 4 }],
  });
  assert.equal(result.status, "corroborated");
  assert.equal(result.compatible_count, 4);
  assert.equal(result.confidence, 55);
  assert.equal(result.candidate_only, true);
  assert.equal(result.model_match_suggested, false);
});

test("signal matching detects GPU and display conflicts for admin review", () => {
  const result = compareDeviceSignals(sourceBackedCandidateCatalog, {
    cpu: [{ value: 8, count: 4 }],
    gpu: [{ value: "Mali-G715", count: 4 }],
    ram: [{ value: 12, count: 4 }],
    screen: [{ value: { width: 1080, height: 2400 }, count: 4 }],
  });
  assert.equal(result.status, "needs_review");
  assert.equal(result.conflict_count, 2);
  assert.equal(result.model_match_suggested, false);
});

test("signal matching treats browser CPU and RAM hints conservatively", () => {
  const result = compareDeviceSignals(sourceBackedCandidateCatalog, {
    cpu: [{ value: 4, count: 3 }],
    ram: [{ value: 8, count: 3 }],
  });
  assert.equal(result.comparisons.cpu_cores.state, "ambiguous");
  assert.equal(result.comparisons.ram_options.state, "ambiguous");
  assert.equal(result.status, "insufficient");
});

test("signal matching ignores visitor-only and estimated catalog values without a source URL", () => {
  const catalog = {
    cpu_cores: 8,
    gpu: "Adreno 750",
    ram_options: [8],
    screen_resolution_px: { width: 1440, height: 3120, estimate: true },
    field_evidence: {},
    evidence_grade_per_field: {
      cpu_cores: "candidate",
      gpu: "candidate",
      ram_options: "candidate",
      screen_resolution_px: "derived",
    },
  };
  const result = compareDeviceSignals(catalog, {
    cpu: [{ value: 8, count: 3 }],
    gpu: [{ value: "Adreno 750", count: 3 }],
    ram: [{ value: 8, count: 3 }],
    screen: [{ value: { width: 1440, height: 3120 }, count: 3 }],
  });
  assert.equal(result.compared_signal_count, 0);
  assert.equal(result.model_match_suggested, false);
});
