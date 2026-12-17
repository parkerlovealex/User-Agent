const MODEL_CODE_PATTERN = /^[A-Z0-9][A-Z0-9._-]{1,39}$/i;

export function exactModelCodeMatch(text, modelCode) {
  if (typeof text !== "string" || typeof modelCode !== "string" || !MODEL_CODE_PATTERN.test(modelCode)) {
    return false;
  }
  const escaped = modelCode.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^A-Z0-9])${escaped}(?=$|[^A-Z0-9])`, "i").test(text);
}

export function isAllowedResearchUrl(input, sourceKey) {
  try {
    const url = new URL(input);
    if (url.protocol !== "https:" || url.username || url.password || (url.port && url.port !== "443")) {
      return false;
    }
    const host = url.hostname.toLowerCase();
    const path = url.pathname;
    const policies = {
      wikipedia_en: host === "en.wikipedia.org" &&
        (path === "/robots.txt" || path.startsWith("/w/rest.php/v1/") || path.startsWith("/wiki/")),
      wikidata_wdqs: (
        (host === "query.wikidata.org" && (path === "/robots.txt" || path === "/sparql")) ||
        (host === "www.wikidata.org" && /^\/wiki\/Q[1-9]\d{0,11}$/.test(path))
      ),
      gsmarena: host === "www.gsmarena.com" &&
        (path === "/robots.txt" || /^\/(?:[a-z0-9_]+-[1-9]\d{0,9}|model-[1-9]\d{0,9})\.php$/i.test(path)),
    };
    if (sourceKey) return policies[sourceKey] === true;
    return Object.values(policies).some(Boolean);
  } catch {
    return false;
  }
}

function decodeHtml(value) {
  return String(value ?? "")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#x([0-9a-f]{1,6});/gi, (_, hex) => {
      const point = Number.parseInt(hex, 16);
      return point <= 0x10ffff && !(point >= 0xd800 && point <= 0xdfff)
        ? String.fromCodePoint(point)
        : " ";
    })
    .replace(/&#(\d{1,7});/g, (_, decimal) => {
      const point = Number.parseInt(decimal, 10);
      return point <= 0x10ffff && !(point >= 0xd800 && point <= 0xdfff)
        ? String.fromCodePoint(point)
        : " ";
    });
}

function textOnly(value) {
  return decodeHtml(String(value ?? "")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 1_000);
}

function attr(tag, name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`\\b${escaped}\\s*=\\s*(["'])(.*?)\\1`, "i").exec(tag);
  return match?.[2] ? decodeHtml(match[2]) : null;
}

function rowValue(row) {
  const cells = [...row.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)];
  const infoCell = cells.find((cell) => {
    const open = /<td\b[^>]*>/i.exec(cell[0])?.[0] ?? "";
    return /\bnfo\b/i.test(attr(open, "class") ?? "");
  });
  return infoCell?.[1] ? textOnly(infoCell[1]) : "";
}

function rowSpec(row) {
  const cell = /<td\b[^>]*class\s*=\s*(["'])[^"']*\bnfo\b[^"']*\1[^>]*>/i.exec(row)?.[0];
  if (!cell) return null;
  return attr(cell, "data-spec");
}

function parseSpecRows(html) {
  const table = /<table\b[^>]*id\s*=\s*(["'])specs-list\1[^>]*>([\s\S]*?)<\/table>/i.exec(html);
  if (!table?.[2]) return new Map();
  const rows = new Map();
  for (const match of table[2].matchAll(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi)) {
    const key = rowSpec(match[0]);
    if (!key || !/^[a-z][a-z0-9_-]{0,39}$/i.test(key)) continue;
    const value = rowValue(match[0]);
    if (value) {
      const existing = rows.get(key) ?? [];
      existing.push(value);
      rows.set(key, existing);
    }
  }
  return rows;
}

function uniqueValues(values) {
  return [...new Set(values.map((value) => String(value).trim()).filter(Boolean))];
}

function parseCoreCount(value) {
  const explicit = /\b(\d{1,3})\s*(?:physical\s+)?cores?\b/i.exec(value);
  if (explicit) {
    const count = Number(explicit[1]);
    return count >= 1 && count <= 128 ? count : undefined;
  }
  const word = /\b(dual|quad|hexa|hex|octa|deca)-core\b/i.exec(value)?.[1]?.toLowerCase();
  const map = { dual: 2, quad: 4, hexa: 6, hex: 6, octa: 8, deca: 10 };
  return word ? map[word] : undefined;
}

function parseResolution(value) {
  const match = /(?:^|[^\d])(\d{3,5})\s*[×x]\s*(\d{3,5})(?:[^\d]|$)/i.exec(value);
  if (!match) return undefined;
  const width = Number(match[1]);
  const height = Number(match[2]);
  if (width < 240 || height < 240 || width > 30000 || height > 30000) return undefined;
  return { width, height, source_confirmed: true };
}

function parsePpi(value) {
  const match = /\b(\d{2,4}(?:\.\d+)?)\s*(?:ppi|pixels?\s+per\s+inch)\b/i.exec(value);
  if (!match) return undefined;
  const number = Number(match[1]);
  return number >= 40 && number <= 2000 ? number : undefined;
}

function parseMemory(value) {
  const ram = [];
  const storage = [];
  const capacityPattern = /(\d+(?:\.\d+)?)\s*(GB|GiB|TB|TiB)\b/gi;
  for (const match of value.matchAll(capacityPattern)) {
    const amount = Number(match[1]);
    const unit = match[2].toUpperCase();
    const before = value.slice(Math.max(0, match.index - 18), match.index);
    const after = value.slice(match.index + match[0].length, match.index + match[0].length + 18);
    const isRam = /^\s*RAM\b/i.test(after) || /\bRAM\s*$/i.test(before);
    if (isRam) {
      if ((unit === "GB" || unit === "GIB") && amount > 0 && amount <= 128) ram.push(amount);
    } else if (amount > 0 && amount <= 4096) {
      storage.push(`${amount} ${unit}`);
    }
  }
  return {
    ram: [...new Set(ram)].slice(0, 12),
    storage: [...new Set(storage)].slice(0, 12),
  };
}

export function extractGsmaFacts(html, modelCode) {
  if (typeof html !== "string" || html.length > 512 * 1024) {
    return { matched: false, fields: {}, notes: {}, sourceTitle: null };
  }
  const rows = parseSpecRows(html);
  const modelValues = rows.get("models") ?? [];
  const modelText = modelValues.join(" | ");
  if (!exactModelCodeMatch(modelText, modelCode)) {
    return { matched: false, fields: {}, notes: {}, sourceTitle: null };
  }

  const titleMatch = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const title = textOnly(titleMatch?.[1] ?? "").replace(/\s*-\s*Full phone specifications\s*$/i, "").trim();
  const fields = {};
  const notes = {};
  const note = (property) =>
    `Candidate from GSMArena's HAR-taught API-Anything tier-1 HTML operation; exact ${modelCode} token matched in the explicit models row. GSMArena is a secondary specification source; manual review required. ${property}`;
  const putUnique = (field, values, property) => {
    const unique = uniqueValues(values);
    if (unique.length === 1) {
      fields[field] = unique[0];
      notes[field] = note(`Explicit data-spec="${property}" row.`);
    }
  };

  if (title) {
    fields.device_name = title.slice(0, 160);
    notes.device_name = note("Device page title; exact model code was separately confirmed in the models row.");
  }
  putUnique("brand", rows.get("brand") ?? [], "brand");
  putUnique("chipset", rows.get("chipset") ?? [], "chipset");
  putUnique("gpu", rows.get("gpu") ?? [], "gpu");

  const cpuRows = uniqueValues(rows.get("cpu") ?? []);
  if (cpuRows.length === 1) {
    const cores = parseCoreCount(cpuRows[0]);
    if (cores !== undefined) {
      fields.cpu_cores = cores;
      notes.cpu_cores = note("Core count parsed only from the explicit CPU row.");
    }
  }

  const memoryRows = uniqueValues(rows.get("internalmemory") ?? []);
  if (memoryRows.length === 1) {
    const memory = parseMemory(memoryRows[0]);
    if (memory.ram.length) {
      fields.ram_options = memory.ram;
      notes.ram_options = note("RAM capacities parsed only from explicit RAM-marked values.");
    }
    if (memory.storage.length) {
      fields.storage_options = memory.storage;
      notes.storage_options = note("Storage capacities parsed only from explicit storage/ROM/UFS/eMMC context.");
    }
  }

  const resolutionRows = uniqueValues(rows.get("displayresolution") ?? []);
  if (resolutionRows.length === 1) {
    const resolution = parseResolution(resolutionRows[0]);
    if (resolution) {
      fields.screen_resolution_px = resolution;
      notes.screen_resolution_px = note("Physical pixel resolution parsed from displayresolution; not logical DPI/DPR.");
    }
    const ppi = parsePpi(resolutionRows[0]);
    if (ppi !== undefined) {
      fields.ppi = ppi;
      notes.ppi = note("PPI parsed only when explicitly printed in the displayresolution row.");
    }
  }
  const densityRows = uniqueValues(rows.get("density") ?? []);
  if (densityRows.length === 1 && fields.ppi === undefined) {
    const ppi = parsePpi(densityRows[0]);
    if (ppi !== undefined) {
      fields.ppi = ppi;
      notes.ppi = note("PPI parsed only from the explicit density row.");
    }
  }

  return {
    matched: true,
    fields,
    notes,
    sourceTitle: title || `GSMArena specifications for ${modelCode}`,
  };
}

function bindingValue(row, key) {
  const value = row?.[key]?.value;
  return typeof value === "string" ? value : "";
}

function uniqueBindingValues(rows, key) {
  return uniqueValues(rows.map((row) => bindingValue(row, key)));
}

function isoDate(value) {
  const date = String(value ?? "").slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(`${date}T00:00:00Z`))
    ? date
    : undefined;
}

export function buildWikidataQuery(modelCode) {
  if (typeof modelCode !== "string" || !MODEL_CODE_PATTERN.test(modelCode)) {
    throw new Error("Invalid model code for Wikidata query.");
  }
  const literal = modelCode.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  return [
    "PREFIX wdt: <http://www.wikidata.org/prop/direct/>",
    "PREFIX p: <http://www.wikidata.org/prop/>",
    "PREFIX psv: <http://www.wikidata.org/prop/statement/value/>",
    "PREFIX wikibase: <http://wikiba.se/ontology#>",
    "PREFIX bd: <http://www.bigdata.com/rdf#>",
    "PREFIX schema: <http://schema.org/>",
    "SELECT ?item ?itemLabel ?manufacturerLabel ?gpuLabel ?ram ?ramUnit ?storage ?storageUnit ?displayLabel ?commercializationDate ?gsmarenaId ?modified WHERE {",
    `  ?item wdt:P13351 "${literal}".`,
    "  OPTIONAL { ?item wdt:P176 ?manufacturer. }",
    "  OPTIONAL { ?item wdt:P2560 ?gpu. }",
    "  OPTIONAL { ?item p:P13525/psv:P13525 ?ramValue. ?ramValue wikibase:quantityAmount ?ram; wikibase:quantityUnit ?ramUnit. }",
    "  OPTIONAL { ?item p:P2928/psv:P2928 ?storageValue. ?storageValue wikibase:quantityAmount ?storage; wikibase:quantityUnit ?storageUnit. }",
    "  OPTIONAL { ?item wdt:P13886 ?display. }",
    "  OPTIONAL { ?item wdt:P5204 ?commercializationDate. }",
    "  OPTIONAL { ?item wdt:P4723 ?gsmarenaId. }",
    "  OPTIONAL { ?item schema:dateModified ?modified. }",
    "  SERVICE wikibase:label { bd:serviceParam wikibase:language \"en\". }",
    "}",
    "LIMIT 100",
  ].join("\n");
}

export function extractWikidataFacts(modelCode, payload) {
  if (!MODEL_CODE_PATTERN.test(String(modelCode ?? "")) ||
      !payload || typeof payload !== "object" ||
      !payload.results || !Array.isArray(payload.results.bindings)) {
    return { matched: false, fields: {}, notes: {}, sourceTitle: null, sourceDate: null, entityId: null, gsmarenaId: null };
  }
  const rows = payload.results.bindings;
  if (rows.length >= 100) {
    return { matched: false, fields: {}, notes: {}, sourceTitle: null, sourceDate: null, entityId: null, gsmarenaId: null };
  }
  const entityIds = uniqueValues(rows.map((row) => bindingValue(row, "item").match(/\/(Q[1-9]\d{0,11})$/)?.[1] ?? ""));
  if (entityIds.length !== 1) {
    return { matched: false, fields: {}, notes: {}, sourceTitle: null, sourceDate: null, entityId: null, gsmarenaId: null };
  }
  const entityId = entityIds[0];
  const entityRows = rows.filter((row) => bindingValue(row, "item").endsWith(`/${entityId}`));
  const fields = {};
  const notes = {};
  const note = (property, detail) =>
    `Wikidata exact model-number statement P13351 matched ${modelCode}; ${property}. Structured data is CC0; candidate-grade and requires human review. ${detail}`;
  const addText = (field, key, property, detail = "") => {
    const values = uniqueBindingValues(entityRows, key);
    if (values.length === 1) {
      fields[field] = values[0].slice(0, field === "device_name" ? 160 : 240);
      notes[field] = note(property, detail);
    }
  };

  addText("device_name", "itemLabel", "item label");
  addText("brand", "manufacturerLabel", "P176 manufacturer");
  addText("gpu", "gpuLabel", "P2560 GPU");

  const ram = uniqueValues(entityRows
    .filter((row) => bindingValue(row, "ramUnit").endsWith("/Q79738"))
    .map((row) => bindingValue(row, "ram")));
  if (ram.length === 1 && Number(ram[0]) > 0 && Number(ram[0]) <= 128) {
    fields.ram_options = [Number(ram[0])];
    notes.ram_options = note("P13525 RAM capacity", "Only explicit gigabyte (Q79738) quantities are mapped.");
  }

  const storage = uniqueValues(entityRows
    .filter((row) => bindingValue(row, "storageUnit").endsWith("/Q79738"))
    .map((row) => bindingValue(row, "storage")));
  if (storage.length === 1 && Number(storage[0]) > 0 && Number(storage[0]) <= 4096) {
    fields.storage_options = [`${Number(storage[0])} GB`];
    notes.storage_options = note("P2928 storage capacity", "Only explicit gigabyte (Q79738) quantities are mapped.");
  }

  const displayLabels = uniqueBindingValues(entityRows, "displayLabel");
  if (displayLabels.length === 1) {
    const match = /(?:^|[^\d])(\d{3,5})\s*[×x]\s*(\d{3,5})(?:[^\d]|$)/i.exec(displayLabels[0]);
    if (match) {
      const width = Number(match[1]);
      const height = Number(match[2]);
      if (width >= 240 && height >= 240 && width <= 30000 && height <= 30000) {
        fields.screen_resolution_px = { width, height, source_confirmed: true };
        notes.screen_resolution_px = note("P13886 display device resolution", "Resolution label explicitly contains pixel dimensions.");
      }
    }
  }

  const dates = uniqueBindingValues(entityRows, "commercializationDate")
    .map(isoDate)
    .filter(Boolean);
  if (dates.length === 1) {
    fields.release_date = dates[0];
    notes.release_date = note("P5204 date of commercialization", "Exact calendar date only; no year-only date was expanded.");
  }

  const modified = uniqueBindingValues(entityRows, "modified");
  const sourceDate = modified.length === 1 ? isoDate(modified[0]) ?? null : null;
  const gsmarenaIds = uniqueBindingValues(entityRows, "gsmarenaId")
    .filter((value) => /^[1-9]\d{0,9}$/.test(value));
  return {
    matched: true,
    fields,
    notes,
    sourceTitle: uniqueBindingValues(entityRows, "itemLabel")[0] ?? `Wikidata ${entityId}`,
    sourceDate,
    entityId,
    gsmarenaId: gsmarenaIds.length === 1 ? gsmarenaIds[0] : null,
  };
}
