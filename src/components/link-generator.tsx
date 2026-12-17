"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Copy,
  ExternalLink,
  Globe,
  Link2,
  Mail,
  Map,
  MapPin,
  MessageCircle,
  Music,
  Phone,
  Search,
  Send,
  ShoppingBag,
  Smartphone,
  Play,
  type LucideIcon,
} from "lucide-react";
import { BrandAppIcon } from "@/components/brand-app-icon";
import { canonicalizeHttpsUrl, detectAppLink } from "@/lib/app-link-detection.mjs";
import { inspectUniversalDestination } from "@/lib/universal-links";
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
};

const TEMPLATE_ICONS: Record<string, LucideIcon> = {
  website: Globe,
  "android-browser-intent": Globe,
  "ios-chrome": Globe,
  "email-compose": Mail,
  "phone-dialer": Phone,
  "sms-compose": MessageCircle,
  "whatsapp-chat": MessageCircle,
  "telegram-profile": Send,
  "telegram-native": Send,
  "google-maps-search": MapPin,
  "android-geo": MapPin,
  "apple-maps-search": Map,
  "spotify-track": Music,
  "youtube-video": Play,
  "play-store-listing": ShoppingBag,
  "app-store-listing": Smartphone,
};

function filterTemplates(
  templates: LinkTemplate[],
  { search, category }: LinkGeneratorFilters,
): LinkTemplate[] {
  const query = search.trim().toLowerCase();
  return templates.filter((template) => {
    const categoryMatch = category === "all" || template.category === category;
    const queryMatch =
      !query ||
      `${template.name} ${template.category} ${template.action} ${template.description}`
        .toLowerCase()
        .includes(query);
    return categoryMatch && queryMatch;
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

function canonicalGeneratedLink(
  templateId: string,
  destination: string,
  fallbackUrl: string | undefined,
  fields: Record<string, string>,
): { url: string; templateId: string } | null {
  const direct =
    canonicalizeHttpsUrl(destination) ??
    (fallbackUrl ? canonicalizeHttpsUrl(fallbackUrl) : null);
  if (direct) {
    const detected = detectAppLink(direct);
    return detected?.recognized
      ? { url: detected.canonicalUrl, templateId: detected.templateId ?? "" }
      : { url: direct, templateId };
  }
  if (templateId === "android-browser-intent") {
    const nested = inspectUniversalDestination(destination)?.nestedWebUrl;
    const url = nested ? canonicalizeHttpsUrl(nested) : null;
    return url ? { url, templateId: "website" } : null;
  }
  if (templateId === "ios-chrome") {
    const url = canonicalizeHttpsUrl(destination.replace(/^googlechromes:/i, "https:"));
    return url ? { url, templateId: "website" } : null;
  }
  if (templateId === "telegram-native") {
    const username = (fields.username ?? "").replace(/^@/, "");
    const url = canonicalizeHttpsUrl(`https://t.me/${encodeURIComponent(username)}`);
    return url ? { url, templateId: "telegram-profile" } : null;
  }
  if (templateId === "spotify-track") {
    const match = /^spotify:track:([A-Za-z0-9]{22})$/u.exec(destination);
    const url = match
      ? canonicalizeHttpsUrl(`https://open.spotify.com/track/${match[1]}`)
      : null;
    return url ? { url, templateId: "spotify-track" } : null;
  }
  if (templateId === "android-geo") {
    const match = /^geo:([-0-9.]+),([-0-9.]+)/u.exec(destination);
    const url = match
      ? canonicalizeHttpsUrl(
          `https://www.google.com/maps/search/?api=1&query=${match[1]},${match[2]}`,
        )
      : null;
    return url ? { url, templateId: "google-maps-search" } : null;
  }
  if (templateId === "play-store-listing") {
    const packageId = fields.packageId ?? "";
    const url = canonicalizeHttpsUrl(
      `https://play.google.com/store/apps/details?id=${encodeURIComponent(packageId)}`,
    );
    return url ? { url, templateId: "website" } : null;
  }
  if (templateId === "app-store-listing") {
    const url = canonicalizeHttpsUrl(destination.replace(/^itms-apps:/i, "https:"));
    return url ? { url, templateId: "website" } : null;
  }
  return null;
}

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
  const [enabledIds, setEnabledIds] = useState<string[]>([]);
  const [catalogReady, setCatalogReady] = useState(false);
  const [catalogError, setCatalogError] = useState("");
  const [status, setStatus] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/link-templates", {
      cache: "no-store",
      credentials: "omit",
      signal: controller.signal,
    })
      .then(async (response) => {
        const result = (await response.json().catch(() => null)) as {
          enabledTemplateIds?: unknown;
          error?: string;
        } | null;
        if (!response.ok) {
          throw new Error(
            result?.error ?? "The link catalogue is temporarily unavailable.",
          );
        }
        const returnedIds = Array.isArray(result?.enabledTemplateIds)
          ? result.enabledTemplateIds
          : [];
        const validIds = LINK_TEMPLATES.filter((template) =>
          returnedIds.includes(template.id),
        ).map((template) => template.id);
        if (validIds.length === 0) {
          throw new Error(
            "No link templates are currently enabled. Contact the site administrator.",
          );
        }
        setEnabledIds(validIds);
        setTemplateId((current) =>
          validIds.includes(current) ? current : validIds[0],
        );
        setCatalogError("");
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setEnabledIds([]);
        setCatalogError(
          error instanceof Error
            ? error.message
            : "The link catalogue is temporarily unavailable.",
        );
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
    () => filterTemplates(enabledTemplates, { search, category }),
    [category, enabledTemplates, search],
  );

  const templateSections = useMemo(() => {
    const categories: Array<{ id: LinkCategory; label: string }> = [];
    for (const item of LINK_CATEGORIES) {
      const id = item.id;
      if (id === "all") continue;
      if (category === "all" || id === category) {
        categories.push({ id, label: item.label });
      }
    }
    return categories
      .map((item) => ({
        id: item.id,
        label: item.label,
        templates: filteredTemplates.filter(
          (template) => template.category === item.id,
        ),
      }))
      .filter((section) => section.templates.length > 0);
  }, [category, filteredTemplates]);

  function updateFilters(nextFilters: LinkGeneratorFilters) {
    const nextFilteredTemplates = filterTemplates(enabledTemplates, nextFilters);
    const nextSelected =
      nextFilteredTemplates.find((template) => template.id === templateId) ??
      nextFilteredTemplates[0];
    const nextTemplateId = nextSelected?.id ?? "";

    setSearch(nextFilters.search);
    setCategory(nextFilters.category);

    if (nextTemplateId !== templateId) {
      setTemplateId(nextTemplateId);
      setAction(defaultActionFor(nextSelected));
      setFields({});
      setPlatform("auto");
      setStatus("");
    }
  }

  function selectTemplate(nextTemplate?: LinkTemplate) {
    setTemplateId(nextTemplate?.id ?? "");
    setAction(defaultActionFor(nextTemplate));
    setFields({});
    setPlatform("auto");
    setStatus("");
  }

  const selected = filteredTemplates.find((template) => template.id === templateId);
  const built = useMemo(
    () =>
      selected
        ? buildTemplateLink(selected.id, { ...fields, action })
        : { ok: false as const, error: "No enabled template matches this search." },
    [action, fields, selected],
  );

  const safeBuilt = useMemo(
    () =>
      built.ok && selected
        ? canonicalGeneratedLink(
            selected.id,
            built.destination,
            built.fallbackUrl,
            fields,
          )
        : null,
    [built, fields, selected],
  );

  const platformOptions = selected
    ? LINK_PLATFORMS.filter(
        (item) =>
          item.id === "auto" ||
          selected.platforms.includes("all") ||
          selected.platforms.includes(item.id),
      )
    : LINK_PLATFORMS.slice(0, 1);

  function updateField(id: string, value: string) {
    setFields((current) => ({ ...current, [id]: value }));
    setStatus("");
  }

  async function copyLink() {
    if (!safeBuilt) return;
    try {
      await navigator.clipboard.writeText(safeBuilt.url);
      setStatus("Link copied.");
    } catch {
      setStatus("Copy is unavailable in this browser.");
    }
  }

  function testLink() {
    if (!safeBuilt) return;
    // This navigation is deliberately bound to the user's fresh button click.
    window.location.assign(safeBuilt.url);
  }

  function useLink() {
    // `safeBuilt` is derived from the successful build branch, but TypeScript
    // cannot infer that relationship across the separate memoized value. Guard
    // the discriminant here before reading success-only fields.
    if (!built.ok) return;
    if (!safeBuilt || !selected) return;

    const chosenPlatform = platform === "auto" ? built.targetPlatform : platform;
    const canonicalFallback = built.fallbackUrl
      ? canonicalizeHttpsUrl(built.fallbackUrl)
      : null;
    onUse({
      destination: safeBuilt.url,
      ...(canonicalFallback ? { fallbackUrl: canonicalFallback } : {}),
      templateId: safeBuilt.templateId,
      targetPlatform: chosenPlatform,
    });
    setStatus("Generated link added to the shortener.");
    document.getElementById("shortener-heading")?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }

  return (
    <section
      className="panel link-generator-panel"
      aria-labelledby="link-generator-heading"
    >
      <div className="link-generator-heading">
        <div>
          <h2 id="link-generator-heading">Generate an app or web link</h2>
        </div>
      </div>

      <label className="link-generator-search-label" htmlFor="link-generator-search">
        <Search size={17} aria-hidden />
        <span className="sr-only">Search applications or link types</span>
        <input
          id="link-generator-search"
          type="search"
          value={search}
          onChange={(event) => updateFilters({ search: event.target.value, category })}
          placeholder="Search apps and link types"
          maxLength={100}
        />
      </label>

      <div className="link-category-list" role="group" aria-label="Link categories">
        {LINK_CATEGORIES.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`category-chip${category === item.id ? " active" : ""}`}
            aria-pressed={category === item.id}
            onClick={() => updateFilters({ search, category: item.id })}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="link-template-sections">
        {templateSections.map((section) => (
          <section
            className="link-template-category-section"
            key={section.id}
            aria-label={`${section.label} applications`}
          >
            <h3 className="link-template-category-heading">{section.label}</h3>
            <div
              className="link-template-grid"
              role="group"
              aria-label={`${section.label} app links`}
            >
              {section.templates.map((template) => {
                const Icon = TEMPLATE_ICONS[template.id] ?? Globe;
                const isSelected = template.id === templateId;
                return (
                  <button
                    key={template.id}
                    type="button"
                    className={`link-template-card${isSelected ? " selected" : ""}`}
                    aria-label={template.name}
                    title={template.name}
                    aria-pressed={isSelected}
                    onClick={() => selectTemplate(template)}
                  >
                    <span className="link-template-icon" aria-hidden="true">
                      {template.brandIcon ? (
                        <BrandAppIcon name={template.brandIcon} size={30} />
                      ) : (
                        <Icon size={25} strokeWidth={1.8} />
                      )}
                    </span>
                    <span className="link-template-name">{template.name}</span>
                  </button>
                );
              })}
            </div>
          </section>
        ))}
        {!catalogReady ? (
          <p className="small muted link-template-message" role="status">
            Loading enabled templates…
          </p>
        ) : null}
        {catalogReady && catalogError ? (
          <p className="error link-template-message" role="alert">
            {catalogError}
          </p>
        ) : null}
        {catalogReady && !catalogError && filteredTemplates.length === 0 ? (
          <p className="small muted link-template-message" role="status">
            No enabled apps match this search.
          </p>
        ) : null}
      </div>

      {selected ? (
        <div
          className="link-generator-selected"
          aria-labelledby="link-generator-selected-heading"
        >
          <div className="link-generator-selected-heading">
            <span className="link-template-icon" aria-hidden="true">
              {selected.brandIcon ? (
                <BrandAppIcon name={selected.brandIcon} size={28} />
              ) : (
                (() => {
                  const Icon = TEMPLATE_ICONS[selected.id] ?? Globe;
                  return <Icon size={23} strokeWidth={1.8} />;
                })()
              )}
            </span>
            <div>
              <p className="eyebrow">SELECTED</p>
              <h3 id="link-generator-selected-heading">{selected.name}</h3>
              <p className="small muted link-template-evidence">
                {selected.id === "website"
                  ? "Standard web destination"
                  : selected.linkStatus === "fallback-only"
                    ? "Canonical HTTPS link available · app association not device-tested"
                    : selected.linkStatus === "verified"
                      ? "Documented app link format"
                      : "App association not independently verified"}
              </p>
            </div>
          </div>

          <div className="link-generator-fields">
            {selected.fields.map((field) => (
              <label key={field.id} htmlFor={`generator-${field.id}`}>
                {field.label}
                <input
                  id={`generator-${field.id}`}
                  aria-label={
                    field.id === "url" ? `Generate ${field.label}` : undefined
                  }
                  type={field.type ?? "text"}
                  inputMode={field.type === "number" ? "decimal" : undefined}
                  value={
                    fields[field.id] ??
                    (field.id === "browser" ? "com.android.chrome" : "")
                  }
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
                    <option key={item.id || "default"} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            {selected.actions?.length ? (
              <label htmlFor="generator-action">
                Action
                <select
                  id="generator-action"
                  value={action}
                  onChange={(event) => setAction(event.target.value)}
                >
                  {selected.actions.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <label htmlFor="generator-platform">
              Platform
              <select
                id="generator-platform"
                value={platform}
                onChange={(event) =>
                  setPlatform(event.target.value as "auto" | LinkPlatform)
                }
              >
                {platformOptions.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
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
          </div>
        </div>
      ) : null}

      <div className="link-generator-preview">
        <label htmlFor="generated-link-preview">Link preview</label>
        <textarea
          id="generated-link-preview"
          value={safeBuilt?.url ?? ""}
          readOnly
          rows={2}
          placeholder={
            built.ok
              ? "No canonical HTTPS share link is available for this handler."
              : built.error
          }
          aria-invalid={!built.ok}
        />
        {!built.ok && selected ? (
          <p className="error" role="alert">
            {built.error}
          </p>
        ) : null}
        {built.ok && !safeBuilt ? (
          <p className="small muted">
            This handler does not have a canonical HTTPS content link, so it cannot be
            copied or shortened here.
          </p>
        ) : null}
      </div>

      <div className="actions wrap link-generator-actions">
        <button
          className="button secondary"
          type="button"
          onClick={() => void copyLink()}
          disabled={!safeBuilt}
        >
          <Copy size={16} aria-hidden /> Copy
        </button>
        <button
          className="button secondary"
          type="button"
          onClick={testLink}
          disabled={!safeBuilt}
        >
          <ExternalLink size={16} aria-hidden /> Test
        </button>
        <button
          className="button"
          type="button"
          onClick={useLink}
          disabled={!safeBuilt}
        >
          <Link2 size={16} aria-hidden /> Use link
        </button>
      </div>
      <p className="small muted link-generator-status" role="status" aria-live="polite">
        {status}
      </p>
    </section>
  );
}
