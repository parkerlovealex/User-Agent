import assert from "node:assert/strict";
import test from "node:test";
import {
  buildWikidataQuery,
  exactModelCodeMatch,
  extractGsmaFacts,
  extractWikidataFacts,
  isAllowedResearchUrl,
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
  assert.throws(() => buildWikidataQuery('SM"; SERVICE <https://evil.example> {}'), /Invalid model code/);
});

test("Wikidata adapter accepts one exact model-number item and keeps CC0 facts explicit", () => {
  const payload = {
    results: {
      bindings: [{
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
      }],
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
        { item: { value: "http://www.wikidata.org/entity/Q1" }, itemLabel: { value: "Device A" } },
        { item: { value: "http://www.wikidata.org/entity/Q2" }, itemLabel: { value: "Device B" } },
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
      bindings: [{
        item: { value: "http://www.wikidata.org/entity/Q12345" },
        itemLabel: { value: "Device" },
        ram: { value: "12" },
        ramUnit: { value: "http://www.wikidata.org/entity/Q8799" },
      }],
    },
  };
  const result = extractWikidataFacts("SM-S931B", payload);
  assert.equal("ram_options" in result.fields, false);
});

test("source URL policies pin every adapter to its fixed HTTPS host and route", () => {
  assert.equal(isAllowedResearchUrl("https://www.gsmarena.com/model-13610.php", "gsmarena"), true);
  assert.equal(isAllowedResearchUrl("https://www.gsmarena.com/google_pixel_9-13219.php", "gsmarena"), true);
  assert.equal(isAllowedResearchUrl("https://www.gsmarena.com/robots.txt", "gsmarena"), true);
  assert.equal(isAllowedResearchUrl("https://www.gsmarena.com/search.php?q=x", "gsmarena"), false);
  assert.equal(isAllowedResearchUrl("https://evil.example/model-13610.php", "gsmarena"), false);
  assert.equal(isAllowedResearchUrl("http://www.gsmarena.com/model-13610.php", "gsmarena"), false);

  assert.equal(isAllowedResearchUrl("https://query.wikidata.org/sparql?query=SELECT", "wikidata_wdqs"), true);
  assert.equal(isAllowedResearchUrl("https://www.wikidata.org/wiki/Q12345", "wikidata_wdqs"), true);
  assert.equal(isAllowedResearchUrl("https://www.wikidata.org/w/api.php?action=query", "wikidata_wdqs"), false);
  assert.equal(isAllowedResearchUrl("https://query.wikidata.org/evil", "wikidata_wdqs"), false);

  assert.equal(isAllowedResearchUrl("https://en.wikipedia.org/w/rest.php/v1/search/page", "wikipedia_en"), true);
  assert.equal(isAllowedResearchUrl("https://en.wikipedia.org/wiki/Google_Pixel_9", "wikipedia_en"), true);
  assert.equal(isAllowedResearchUrl("https://en.wikipedia.org/w/api.php", "wikipedia_en"), false);
});

