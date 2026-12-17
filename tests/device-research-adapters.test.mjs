import assert from "node:assert/strict";
import test from "node:test";
import {
  buildWikidataQuery,
  exactModelCodeMatch,
  extractGsmaFacts,
  extractWikidataFacts,
  isAllowedResearchUrl,
  extractTechApiExactFacts,
  isAllowedTechApiUrl,
  isAllowedTechApiSourceUrl,
  isTechApiSearchPayload,
  techApiCollectionUrl,
} from "../src/lib/device-research-adapters.mjs";

const gsmarenaHtml = `<!doctype html>
<html><head><title>Google Pixel 9 - Full phone specifications</title></head>
<body><table id="specs-list">
<tr><th>Models</th><td class="ttl">Models</td><td class="nfo" data-spec="models">G2YBB, GUR25, G1B60</td></tr>
<tr><th>Chipset</th><td class="ttl">Chipset</td><td class="nfo" data-spec="chipset">Google Tensor G4 (4 nm)</td></tr>
<tr><th>CPU</th><td class="ttl">CPU</td><td class="nfo" data-spec="cpu">Octa-core (1x3.1 GHz + 3x2.6 GHz + 4x1.9 GHz)</td></tr>
<tr><th>GPU</th><td class="ttl">GPU</td><td class="nfo" data-spec="gpu">Mali-G715 MC7</td></tr>
<tr><th>Internal</th><td class="ttl">Internal</td><td class="nfo" data-spec="internalmemory">128GB 8GB RAM, 256GB 12GB RAM</td></tr>
<tr><th>Resolution</th><td class="ttl">Resolution</td><td class="nfo" data-spec="displayresolution">1080 x 2424 pixels (~422 ppi density)</td></tr>
</table></body></html>`;

test("GSMArena adapter requires an exact model token in the models row", () => {
  assert.equal(exactModelCodeMatch("G2YBB, GUR25", "G2YBB"), true);
  assert.equal(exactModelCodeMatch("G2YBB1, GUR25", "G2YBB"), false);
  assert.equal(extractGsmaFacts(gsmarenaHtml, "G2YBB").matched, true);
  assert.equal(extractGsmaFacts(gsmarenaHtml, "G2YBB1").matched, false);
});

test("GSMArena adapter maps only explicit spec rows and does not infer identity proof", () => {
  const result = extractGsmaFacts(gsmarenaHtml, "G2YBB");
  assert.equal(result.fields.device_name, "Google Pixel 9");
  assert.equal(result.fields.chipset, "Google Tensor G4 (4 nm)");
  assert.equal(result.fields.cpu_cores, 8);
  assert.equal(result.fields.gpu, "Mali-G715 MC7");
  assert.deepEqual(result.fields.ram_options, [8, 12]);
  assert.deepEqual(result.fields.storage_options, ["128 GB", "256 GB"]);
  assert.deepEqual(result.fields.screen_resolution_px, {
    width: 1080,
    height: 2424,
    source_confirmed: true,
  });
  assert.equal(result.fields.ppi, 422);
  assert.equal("firmware_pda_version" in result.fields, false);
  assert.equal("build_ids_per_version" in result.fields, false);
  assert.match(result.notes.screen_resolution_px, /not logical DPI\/DPR/i);
  assert.match(result.notes.cpu_cores, /candidate/i);
});

test("GSMArena adapter returns honest empty when models row is missing", () => {
  const noModels = gsmarenaHtml.replace(/<tr><th>Models[\s\S]*?<\/tr>/, "");
  const result = extractGsmaFacts(noModels, "G2YBB");
  assert.equal(result.matched, false);
  assert.deepEqual(result.fields, {});
});

test("Wikidata query is exact on P13351 and rejects query injection", () => {
  const query = buildWikidataQuery("SM-S931B");
  assert.match(query, /wdt:P13351 "SM-S931B"/);
  assert.match(query, /wdt:P4723/);
  assert.match(query, /P13525/);
  assert.throws(
    () => buildWikidataQuery('SM"; SERVICE <https://evil.example> {}'),
    /Invalid model code/,
  );
});

test("Wikidata adapter accepts one exact model-number item and keeps CC0 facts explicit", () => {
  const payload = {
    results: {
      bindings: [
        {
          item: { value: "http://www.wikidata.org/entity/Q12345" },
          itemLabel: { value: "Samsung Galaxy S25" },
          manufacturerLabel: { value: "Samsung" },
          gpuLabel: { value: "Adreno 830" },
          ram: { value: "12" },
          ramUnit: { value: "http://www.wikidata.org/entity/Q79738" },
          storage: { value: "256" },
          storageUnit: { value: "http://www.wikidata.org/entity/Q79738" },
          displayLabel: { value: "1080 × 2340 pixels" },
          commercializationDate: { value: "2025-02-07T00:00:00Z" },
          gsmarenaId: { value: "13610" },
          modified: { value: "2026-11-20T12:00:00Z" },
        },
      ],
    },
  };
  const result = extractWikidataFacts("SM-S931B", payload);
  assert.equal(result.matched, true);
  assert.equal(result.entityId, "Q12345");
  assert.equal(result.sourceTitle, "Samsung Galaxy S25");
  assert.equal(result.sourceDate, "2026-11-20");
  assert.equal(result.gsmarenaId, "13610");
  assert.equal(result.fields.brand, "Samsung");
  assert.equal(result.fields.gpu, "Adreno 830");
  assert.deepEqual(result.fields.ram_options, [12]);
  assert.deepEqual(result.fields.storage_options, ["256 GB"]);
  assert.deepEqual(result.fields.screen_resolution_px, {
    width: 1080,
    height: 2340,
    source_confirmed: true,
  });
  assert.equal(result.fields.release_date, "2025-02-07");
  assert.equal("cpu_cores" in result.fields, false);
  assert.equal("ppi" in result.fields, false);
  assert.match(result.notes.ram_options, /P13525/);
});

test("Wikidata adapter refuses ambiguous exact model-number items", () => {
  const payload = {
    results: {
      bindings: [
        {
          item: { value: "http://www.wikidata.org/entity/Q1" },
          itemLabel: { value: "Device A" },
        },
        {
          item: { value: "http://www.wikidata.org/entity/Q2" },
          itemLabel: { value: "Device B" },
        },
      ],
    },
  };
  const result = extractWikidataFacts("SM-S931B", payload);
  assert.equal(result.matched, false);
  assert.deepEqual(result.fields, {});
});

test("Wikidata adapter refuses a capped result set that could hide ambiguous QIDs", () => {
  const bindings = Array.from({ length: 100 }, (_, index) => ({
    item: { value: `http://www.wikidata.org/entity/Q${index + 1}` },
    itemLabel: { value: `Device ${index + 1}` },
  }));
  const result = extractWikidataFacts("SM-S931B", { results: { bindings } });
  assert.equal(result.matched, false);
  assert.deepEqual(result.fields, {});
});

test("Wikidata adapter does not normalize RAM from a non-gigabyte unit", () => {
  const payload = {
    results: {
      bindings: [
        {
          item: { value: "http://www.wikidata.org/entity/Q12345" },
          itemLabel: { value: "Device" },
          ram: { value: "12" },
          ramUnit: { value: "http://www.wikidata.org/entity/Q8799" },
        },
      ],
    },
  };
  const result = extractWikidataFacts("SM-S931B", payload);
  assert.equal("ram_options" in result.fields, false);
});

test("source URL policies pin every adapter to its fixed HTTPS host and route", () => {
  assert.equal(
    isAllowedResearchUrl("https://www.gsmarena.com/model-13610.php", "gsmarena"),
    true,
  );
  assert.equal(
    isAllowedResearchUrl(
      "https://www.gsmarena.com/google_pixel_9-13219.php",
      "gsmarena",
    ),
    true,
  );
  assert.equal(
    isAllowedResearchUrl("https://www.gsmarena.com/robots.txt", "gsmarena"),
    true,
  );
  assert.equal(
    isAllowedResearchUrl("https://www.gsmarena.com/search.php?q=x", "gsmarena"),
    false,
  );
  assert.equal(
    isAllowedResearchUrl("https://evil.example/model-13610.php", "gsmarena"),
    false,
  );
  assert.equal(
    isAllowedResearchUrl("http://www.gsmarena.com/model-13610.php", "gsmarena"),
    false,
  );

  assert.equal(
    isAllowedResearchUrl(
      "https://query.wikidata.org/sparql?query=SELECT",
      "wikidata_wdqs",
    ),
    true,
  );
  assert.equal(
    isAllowedResearchUrl("https://www.wikidata.org/wiki/Q12345", "wikidata_wdqs"),
    true,
  );
  assert.equal(
    isAllowedResearchUrl(
      "https://www.wikidata.org/w/api.php?action=query",
      "wikidata_wdqs",
    ),
    false,
  );
  assert.equal(
    isAllowedResearchUrl("https://query.wikidata.org/evil", "wikidata_wdqs"),
    false,
  );

  assert.equal(
    isAllowedResearchUrl(
      "https://en.wikipedia.org/w/rest.php/v1/search/page",
      "wikipedia_en",
    ),
    true,
  );
  assert.equal(
    isAllowedResearchUrl(
      "https://en.wikipedia.org/wiki/Google_Pixel_9",
      "wikipedia_en",
    ),
    true,
  );
  assert.equal(
    isAllowedResearchUrl("https://en.wikipedia.org/w/api.php", "wikipedia_en"),
    false,
  );
});

const techPhone = {
  fields: [
    "slug",
    "name",
    "model_numbers",
    "soc_slug",
    "gpu_slug",
    "ram_options",
    "storage_options",
    "display_resolution",
    "release_date",
  ],
  data: [
    [
      "pixel-9-pro-g2ybb",
      "Google Pixel 9 Pro",
      "G2YBB",
      "tensor-g4",
      "mali-g715-mc7",
      ["16 GB"],
      ["128 GB", "256 GB"],
      "1280 x 2856",
      "2024-09-09",
    ],
  ],
};
const techSocs = {
  fields: ["slug", "name"],
  data: [["tensor-g4", "Google Tensor G4"]],
};
const techGpus = {
  fields: ["slug", "name"],
  data: [["mali-g715-mc7", "ARM Mali-G715 MC7"]],
};

test("TechAPI only permits fixed-host collection search JSON URLs", () => {
  assert.equal(
    techApiCollectionUrl("smartphones"),
    "https://gettechapi.github.io/TechAPI/v1/smartphones/search.json",
  );
  assert.equal(isAllowedTechApiUrl(techApiCollectionUrl("socs")), true);
  assert.equal(isAllowedTechApiUrl(techApiCollectionUrl("device-catalog")), true);
  assert.equal(
    isAllowedTechApiSourceUrl(
      "https://gettechapi.github.io/TechAPI/v1/smartphones/pixel-9-pro-g2ybb/index.json",
    ),
    true,
  );
  assert.equal(
    isAllowedTechApiSourceUrl(
      "https://gettechapi.github.io/TechAPI/v1/smartphones/../../evil/index.json",
    ),
    false,
  );
  assert.equal(isAllowedResearchUrl(techApiCollectionUrl("gpus")), true);
  assert.equal(isAllowedResearchUrl(techApiCollectionUrl("gpus"), "techapi"), true);
  assert.equal(
    isAllowedTechApiUrl("https://evil.example/TechAPI/v1/smartphones/search.json"),
    false,
  );
  assert.equal(
    isAllowedTechApiUrl(
      "https://gettechapi.github.io.evil.example/TechAPI/v1/smartphones/search.json",
    ),
    false,
  );
  assert.equal(
    isAllowedTechApiUrl(
      "http://gettechapi.github.io/TechAPI/v1/smartphones/search.json",
    ),
    false,
  );
  assert.equal(
    isAllowedTechApiUrl("https://gettechapi.github.io/TechAPI/v1/../../evil.json"),
    false,
  );
  assert.equal(
    isAllowedTechApiUrl(
      "https://gettechapi.github.io/TechAPI/v1/smartphones/search.json?url=https://evil.example",
    ),
    false,
  );
  assert.equal(
    techApiCollectionUrl("device-catalog"),
    "https://gettechapi.github.io/TechAPI/v1/device-catalog/search.json",
  );
});

test("TechAPI exact variant maps only explicit smartphone, SoC and GPU facts", () => {
  assert.equal(isTechApiSearchPayload(techPhone), true);
  const result = extractTechApiExactFacts("G2YBB", techPhone, techSocs, techGpus);
  assert.equal(result.matched, true);
  assert.equal(result.ambiguous, false);
  assert.equal(result.fields.chipset, "Google Tensor G4");
  assert.equal(result.fields.gpu, "ARM Mali-G715 MC7");
  assert.deepEqual(result.fields.ram_options, ["16 GB"]);
  assert.deepEqual(result.fields.storage_options, ["128 GB", "256 GB"]);
  assert.deepEqual(result.fields.screen_resolution_px, {
    width: 1280,
    height: 2856,
    source_confirmed: true,
  });
  assert.equal(result.fields.release_date, "2024-09-09");
  assert.equal(
    result.sourceUrl,
    "https://gettechapi.github.io/TechAPI/v1/smartphones/pixel-9-pro-g2ybb/index.json",
  );
  assert.match(result.notes.chipset, /exact G2YBB variant identity/i);
  assert.doesNotMatch(JSON.stringify(result.fields), /firmware|build_id|verified/i);
});

test("TechAPI rejects partial, family and ambiguous model matches", () => {
  const partial = {
    ...techPhone,
    data: [
      [
        "pixel",
        "Google Pixel 9 Pro",
        "G2YBB1",
        "tensor-g4",
        "mali-g715-mc7",
        ["16 GB"],
        ["128 GB"],
        "1280 x 2856",
        "2024-09-09",
      ],
    ],
  };
  assert.equal(
    extractTechApiExactFacts("G2YBB", partial, techSocs, techGpus).matched,
    false,
  );
  const ambiguous = {
    ...techPhone,
    data: [
      techPhone.data[0],
      [
        "pixel-9-pro-alt",
        "Google Pixel 9 Pro variant 2",
        "G2YBB",
        "tensor-g4",
        "mali-g715-mc7",
        ["16 GB"],
        ["128 GB"],
        "1280 x 2856",
        "2024-09-09",
      ],
    ],
  };
  const result = extractTechApiExactFacts("G2YBB", ambiguous, techSocs, techGpus);
  assert.equal(result.matched, false);
  assert.equal(result.ambiguous, true);
  assert.deepEqual(result.fields, {});
  assert.equal(
    extractTechApiExactFacts("SM-X999", techPhone, techSocs, techGpus).matched,
    false,
  );
});

test("TechAPI source attribution is CC-BY-SA and source URL remains fixed-host", () => {
  const result = extractTechApiExactFacts("G2YBB", techPhone, techSocs, techGpus);
  assert.match(result.notes.ram_options, /CC-BY-SA 4.0/);
  assert.match(
    techApiCollectionUrl("smartphones"),
    /^https:\/\/gettechapi\.github\.io\//,
  );
});

test("TechAPI source is disabled by default and cache/toggle/attribution patterns are wired", async () => {
  const fs = await import("node:fs");
  const path = await import("node:path");
  const root = process.cwd();
  const migration = fs.readFileSync(
    path.join(root, "db/migrations/0020_techapi_device_research.sql"),
    "utf8",
  );
  const researchSchema = fs.readFileSync(
    path.join(root, "db/migrations/0012_device_research_matching.sql"),
    "utf8",
  );
  const worker = fs.readFileSync(path.join(root, "src/lib/device-research.ts"), "utf8");
  const admin = fs.readFileSync(
    path.join(root, "src/app/admin/(console)/catalog/research/page.tsx"),
    "utf8",
  );
  const privacy = fs.readFileSync(path.join(root, "src/app/privacy/page.tsx"), "utf8");
  assert.match(migration, /techapi[\s\S]*?false/);
  assert.match(migration, /techapi_collection_cache/);
  assert.match(worker, /enabled=true/);
  assert.match(worker, /techapi_collection_cache/);
  assert.match(worker, /expires_at>now\(\)/);
  assert.match(worker, /ON CONFLICT\(collection\) DO UPDATE/);
  assert.match(worker, /cached && isTechApiSearchPayload\(cached.payload\)/);
  assert.match(worker, /result.sourceKey === "techapi"/);
  assert.match(worker, /verified catalog field is immutable/);
  assert.match(worker, /source_url,source_title,source_date,source_license/);
  assert.match(worker, /source_content_hash,extraction_note,status,grade/);
  assert.match(worker, /candidate_id,field_name,candidate_value,extraction_note,grade/);
  assert.match(researchSchema, /grade varchar\(16\) NOT NULL DEFAULT 'candidate'/);
  assert.match(worker, /Data is CC-BY-SA 4\.0; candidate-grade only/);
  assert.match(worker, /parseRetryAfter\(response.retryAfter\)/);
  assert.match(worker, /response.status === 429 \|\| response.status >= 500/);
  assert.match(admin, /techapi_cache_collections/);
  assert.match(admin, /techapi_fresh_cache_collections/);
  assert.match(admin, /Data from TechAPI/);
  assert.match(privacy, /CC BY-SA 4\.0/);
  assert.match(privacy, /github\.com\/GetTechAPI\/TechAPI/);
});

test("TechAPI device-catalog identity bridge requires one exact code and one exact smartphone slug", () => {
  const identities = {
    fields: ["slug", "name", "model_number", "smartphone_slug"],
    data: [["pixel-9-pro-g2ybb", "Google Pixel 9 Pro", "G2YBB", "pixel-9-pro-g2ybb"]],
  };
  const linkedPhone = {
    fields: ["slug", "name", "soc_slug", "gpu_slug"],
    data: [["pixel-9-pro-g2ybb", "Google Pixel 9 Pro", "tensor-g4", "mali-g715-mc7"]],
  };
  const result = extractTechApiExactFacts(
    "G2YBB",
    linkedPhone,
    techSocs,
    techGpus,
    identities,
  );
  assert.equal(result.matched, true);
  assert.match(result.notes.chipset, /device-catalog identity collection/);
  const ambiguous = {
    ...identities,
    data: [
      ...identities.data,
      ["pixel-9-pro-alt", "Google Pixel 9 Pro variant", "G2YBB", "pixel-9-pro-g2ybb"],
    ],
  };
  assert.equal(
    extractTechApiExactFacts("G2YBB", linkedPhone, techSocs, techGpus, ambiguous)
      .matched,
    false,
  );
  const family = {
    ...identities,
    data: [["pixel-family", "Google Pixel 9 family", "G2Y", "pixel-9-pro-g2ybb"]],
  };
  assert.equal(
    extractTechApiExactFacts("G2YBB", linkedPhone, techSocs, techGpus, family).matched,
    false,
  );
});
