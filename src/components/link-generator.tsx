"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ANDROID_BROWSER_PACKAGES,
  LINK_CATEGORIES,
  LINK_PLATFORMS,
  LINK_TEMPLATES,
  buildTemplateLink,
  type LinkCategory,
  type LinkPlatform,
  type LinkTemplate,
} from "@/lib/universal-links";

type LinkGeneratorFilters = {
  search: string;
  category: "all" | LinkCategory;
  platform: "auto" | LinkPlatform;
};

function filterTemplates(
  templates: LinkTemplate[],
  { search, category, platform }: LinkGeneratorFilters,
): LinkTemplate[] {
  const query = search.trim().toLowerCase();
  return templates.filter((template) => {
    const categoryMatch = category === "all" || template.category === category;
    const platformMatch =
      platform === "auto" ||
      template.platforms.includes("all") ||
      template.platforms.includes(platform);
    const queryMatch =
      !query ||
      `${template.name} ${template.category} ${template.action} ${template.description}`
        .toLowerCase()
        .includes(query);
    return categoryMatch && platformMatch && queryMatch;
  });
}

function defaultActionFor(template?: LinkTemplate): string {
  return template?.actions?.[0] ?? template?.action ?? "";
}

export type GeneratedLinkDraft = {
  destination: string;
  fallbackUrl?: string;
  templateId: string;
  targetPlatform: LinkPlatform | null;
};

export function LinkGenerator({
  onUse,
}: {
  onUse: (draft: GeneratedLinkDraft) => void;
}) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<"all" | LinkCategory>("all");
  const [platform, setPlatform] = useState<"auto" | LinkPlatform>("auto");
  const [templateId, setTemplateId] = useState("website");
  const [action, setAction] = useState("Open website");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [enabledIds, setEnabledIds] = useState<string[]>(["website"]);
  const [catalogReady, setCatalogReady] = useState(false);
  const [status, setStatus] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/link-templates", {
      cache: "no-store",
      credentials: "omit",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("Template catalogue unavailable.");
        const result = (await response.json()) as { enabledTemplateIds?: unknown };
        if (Array.isArray(result.enabledTemplateIds)) {
          const valid = result.enabledTemplateIds.filter(
            (id): id is string =>
              typeof id === "string" && LINK_TEMPLATES.some((template) => template.id === id),
          );
          setEnabledIds(valid.includes("website") ? valid : ["website"]);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setEnabledIds(["website"]);
      })
      .finally(() => {
        if (!controller.signal.aborted) setCatalogReady(true);
      });
    return () => controller.abort();
  }, []);

  const enabledTemplates = useMemo(
    () => LINK_TEMPLATES.filter((template) => enabledIds.includes(template.id)),
    [enabledIds],
  );

  const filteredTemplates = useMemo(
    () => filterTemplates(enabledTemplates, { search, category, platform }),
    [category, enabledTemplates, platform, search],
  );

  function updateFilters(nextFilters: LinkGeneratorFilters) {
    const nextFilteredTemplates = filterTemplates(enabledTemplates, nextFilters);
    const nextSelected =
      nextFilteredTemplates.find((template) => template.id === templateId) ??
      nextFilteredTemplates[0];
    const nextTemplateId = nextSelected?.id ?? "";

    setSearch(nextFilters.search);
    setCategory(nextFilters.category);
    setPlatform(nextFilters.platform);

    if (nextTemplateId !== templateId) {
      setTemplateId(nextTemplateId);
      setAction(defaultActionFor(nextSelected));
      setFields({});
      setStatus("");
    }
  }

  function selectTemplate(nextTemplate?: LinkTemplate) {
    setTemplateId(nextTemplate?.id ?? "");
    setAction(defaultActionFor(nextTemplate));
    setFields({});
    setStatus("");
  }

  const selected = filteredTemplates.find((template) => template.id === templateId);
  const built = useMemo(
    () =>
      selected
        ? buildTemplateLink(selected.id, { ...fields, action })
        : { ok: false as const, error: "No enabled template matches this filter." },
    [action, fields, selected],
  );

  function updateField(id: string, value: string) {
    setFields((current) => ({ ...current, [id]: value }));
    setStatus("");
  }

  async function copyLink() {
    if (!built.ok) return;
    try {
      await navigator.clipboard.writeText(built.destination);
      setStatus("Link copied.");
    } catch {
      setStatus("Copy is unavailable in this browser.");
    }
  }

  function testLink() {
    if (!built.ok) return;
    // This navigation is deliberately bound to the user's fresh button click.
    window.location.assign(built.destination);
  }

  function useLink() {
    if (!built.ok || !selected) return;
    const chosenPlatform =
      platform === "auto"
        ? built.targetPlatform
        : (platform as LinkPlatform);
    onUse({
      destination: built.destination,
      ...(built.fallbackUrl ? { fallbackUrl: built.fallbackUrl } : {}),
      templateId: built.templateId,
      targetPlatform: chosenPlatform,
    });
    setStatus("Generated link added to the shortener.");
    document.getElementById("shortener-heading")?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }

  return (
    <section className="panel link-generator-panel" aria-labelledby="link-generator-heading">
      <div className="link-generator-heading">
        <div>
          <p className="eyebrow">LINK GENERATOR</p>
          <h2 id="link-generator-heading">Generate an app or web link</h2>
        </div>
        <span className="small muted">Documented formats · device availability varies</span>
      </div>

      <label htmlFor="link-generator-search">Search applications or link types</label>
      <input
        id="link-generator-search"
        type="search"
        value={search}
        onChange={(event) =>
          updateFilters({ search: event.target.value, category, platform })
        }
        placeholder="Search apps, actions or link types"
        maxLength={100}
      />

      <div className="link-category-list" role="group" aria-label="Link categories">
        {LINK_CATEGORIES.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`category-chip${category === item.id ? " active" : ""}`}
            aria-pressed={category === item.id}
            onClick={() => updateFilters({ search, category: item.id, platform })}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="link-generator-selects">
        <label>
          Platform
          <select
            value={platform}
            onChange={(event) =>
              updateFilters({
                search,
                category,
                platform: event.target.value as "auto" | LinkPlatform,
              })
            }
          >
            {LINK_PLATFORMS.map((item) => (
              <option key={item.id} value={item.id}>{item.label}</option>
            ))}
          </select>
        </label>
        <label>
          Application / link type
          <select
            value={templateId}
            onChange={(event) => {
              const nextTemplate = filteredTemplates.find(
                (item) => item.id === event.target.value,
              );
              selectTemplate(nextTemplate);
            }}
          >
            {filteredTemplates.map((template) => (
              <option key={template.id} value={template.id}>{template.name}</option>
            ))}
          </select>
        </label>
        <label>
          Action
          <select
            value={action}
            disabled={!selected?.actions?.length}
            onChange={(event) => setAction(event.target.value)}
            aria-label="Selected action"
          >
            {selected
              ? (selected.actions ?? [selected.action]).map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))
              : <option value="">No action available</option>}
          </select>
        </label>
      </div>

      <div className="link-template-grid" aria-label="Available link templates">
        {filteredTemplates.map((template: LinkTemplate) => (
          <button
            key={template.id}
            type="button"
            className={`link-template-card${template.id === templateId ? " selected" : ""}`}
            aria-pressed={template.id === templateId}
            onClick={() => selectTemplate(template)}
          >
            <strong>{template.name}</strong>
            <span>{template.action}</span>
            <small>Documented · not device-tested</small>
          </button>
        ))}
        {filteredTemplates.length === 0 ? (
          <p className="small muted">No enabled templates match this search.</p>
        ) : null}
      </div>

      {selected ? (
        <div className="link-generator-fields">
          {selected.fields.map((field) => (
            <label key={field.id} htmlFor={`generator-${field.id}`}>
              {field.label}
              <input
                id={`generator-${field.id}`}
                type={field.type ?? "text"}
                inputMode={field.type === "number" ? "decimal" : undefined}
                value={fields[field.id] ?? (field.id === "browser" ? "com.android.chrome" : "")}
                onChange={(event) => updateField(field.id, event.target.value)}
                placeholder={field.placeholder}
                maxLength={field.maxLength ?? 500}
                step={field.step}
                required={field.required}
              />
            </label>
          ))}
          {selected.id === "android-browser-intent" ? (
            <label htmlFor="generator-browser-package">
              Target browser
              <select
                id="generator-browser-package"
                value={fields.browser ?? "com.android.chrome"}
                onChange={(event) => updateField("browser", event.target.value)}
              >
                {ANDROID_BROWSER_PACKAGES.map((item) => (
                  <option key={item.id || "default"} value={item.id}>{item.name}</option>
                ))}
              </select>
            </label>
          ) : null}
          {selected.supportsFallback ? (
            <label htmlFor="generator-fallback">
              Website fallback (optional)
              <input
                id="generator-fallback"
                type="url"
                value={fields.fallbackUrl ?? ""}
                onChange={(event) => updateField("fallbackUrl", event.target.value)}
                placeholder="https://example.com/fallback"
                maxLength={2048}
              />
            </label>
          ) : null}
          <p className="small muted">
            {selected.description}{" "}
            <a
              href={selected.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              Format reference
            </a>
          </p>
          <p className="small muted">
            Short links are shareable. Avoid passwords, OTPs, pairing tokens, private messages and sensitive location details.
          </p>
        </div>
      ) : null}

      <div className="link-generator-preview">
        <label htmlFor="generated-link-preview">Generated link preview</label>
        <textarea
          id="generated-link-preview"
          value={built.ok ? built.destination : ""}
          readOnly
          rows={3}
          placeholder={built.ok ? "" : built.error}
          aria-invalid={!built.ok}
        />
        {!built.ok ? <p className="error" role="alert">{built.error}</p> : null}
      </div>

      <div className="actions wrap link-generator-actions">
        <button className="button secondary" type="button" onClick={() => void copyLink()} disabled={!built.ok}>Copy</button>
        <button className="button secondary" type="button" onClick={testLink} disabled={!built.ok}>Test link</button>
        <button className="button" type="button" onClick={useLink} disabled={!built.ok}>Use generated link</button>
      </div>
      <p className="small muted link-generator-status" role="status" aria-live="polite">
        {status || (catalogReady ? "External destinations show the app and destination during a three-second notice, then attempt to open automatically. A website fallback remains available if launch is blocked." : "Loading enabled link templates…")}
      </p>
    </section>
  );
}
