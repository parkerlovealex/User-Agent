"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUp,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  Globe,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Search,
  Smartphone,
  X,
  type LucideIcon,
} from "lucide-react";
import { BrandAppIcon } from "@/components/brand-app-icon";
import { canonicalizeHttpsUrl, detectAppLink } from "@/lib/app-link-detection.mjs";
import {
  ANDROID_BROWSER_PACKAGES,
  LINK_CATEGORIES,
  LINK_PLATFORMS,
  LINK_TEMPLATES,
  buildTemplateLink,
  inspectUniversalDestination,
  type LinkCategory,
  type LinkPlatform,
  type LinkTemplate,
} from "@/lib/universal-links";

type Filter = "quick" | "all" | LinkCategory;

// Use the published templates for every view, including these entry points.
const QUICK_PICKS = [
  "website",
  "whatsapp-chat",
  "instagram-profile",
  "youtube-video",
  "facebook-profile",
  "telegram-profile",
  "tiktok-profile",
  "x-profile",
  "snapchat-profile",
  "spotify-track",
  "google-maps-search",
  "messenger-chat",
];

const SYSTEM_ICONS: Record<string, LucideIcon> = {
  website: Globe,
  "android-browser-intent": Smartphone,
  "email-compose": Mail,
  "phone-dialer": Phone,
  "sms-compose": MessageSquare,
  "android-geo": MapPin,
};

// Short captions fit the phone drawer. Every button keeps its full template name.
const APP_LABELS: Record<string, string> = {
  "android-browser-intent": "Android",
  "ios-chrome": "Chrome",
  "phone-dialer": "Phone",
  "google-maps-search": "Google Maps",
  "apple-maps-search": "Apple Maps",
  "android-geo": "Coordinates",
  "play-store-listing": "Google Play",
  "app-store-listing": "App Store",
  "teams-chat": "Teams",
};

const LINK_TYPES: Record<string, string> = {
  website: "Web",
  "android-browser-intent": "Browser",
  "ios-chrome": "iOS",
  "sms-compose": "Draft",
  "messenger-chat": "Chat",
  "signal-chat": "Chat",
  "viber-chat": "Chat",
  "snapchat-profile": "Profile",
  "spotify-track": "Track",
  "youtube-video": "Video",
  "netflix-title": "Title",
  "twitch-channel": "Channel",
  "play-store-listing": "App",
  "app-store-listing": "App",
  "amazon-product": "Product",
  "whatsapp-chat": "Chat",
  "whatsapp-share-link": "Share link",
  "telegram-profile": "Profile",
  "telegram-native": "App",
  "instagram-profile": "Profile",
  "instagram-post": "Post",
  "instagram-reel": "Reel",
  "facebook-profile": "Profile or page",
  "facebook-post": "Post",
  "tiktok-profile": "Profile",
  "tiktok-video": "Video",
  "x-profile": "Profile",
  "x-post": "Post",
  "linkedin-profile": "Profile",
  "linkedin-company": "Company",
  "discord-user": "User",
  "discord-invite": "Invite",
  "reddit-profile": "Profile",
  "reddit-community": "Community",
  "reddit-post": "Post",
  "pinterest-profile": "Profile",
  "pinterest-pin": "Pin",
  "soundcloud-profile": "Profile",
  "soundcloud-track": "Track",
  "steam-app": "App",
  "steam-profile": "Profile",
};

function appLabel(template: LinkTemplate) {
  return APP_LABELS[template.id] ?? template.name.split(" ")[0];
}

function AppIcon({ template }: { template: LinkTemplate }) {
  const Icon = SYSTEM_ICONS[template.id] ?? Globe;
  return (
    <span className="link-template-icon" aria-hidden="true">
      {template.brandIcon ? (
        <BrandAppIcon name={template.brandIcon} size={48} />
      ) : (
        <Icon size={25} strokeWidth={1.8} />
      )}
    </span>
  );
}

function AppTile({
  template,
  active,
  onChoose,
  quick = false,
}: {
  template: LinkTemplate;
  active: boolean;
  onChoose: (template: LinkTemplate) => void;
  quick?: boolean;
}) {
  const type = LINK_TYPES[template.id];
  return (
    <button
      type="button"
      className={`link-template-card${active ? " selected" : ""}`}
      aria-label={template.name}
      title={template.name}
      aria-pressed={active}
      onClick={() => onChoose(template)}
    >
      <AppIcon template={template} />
      <span className="link-template-name">{appLabel(template)}</span>
      {!quick && type && <span className="link-template-type">{type}</span>}
      {active && (
        <span className="link-template-check">
          <Check size={12} strokeWidth={3} aria-hidden />
        </span>
      )}
    </button>
  );
}

function filterTemplates(templates: LinkTemplate[], filter: Filter, search: string) {
  const words = search.trim().toLowerCase().split(/\s+/);
  return templates.filter((template) => {
    if (filter !== "quick" && filter !== "all" && template.category !== filter)
      return false;
    const text = [
      template.name,
      template.category,
      template.action,
      template.description,
      appLabel(template),
      LINK_TYPES[template.id],
      template.actions?.join(" "),
    ]
      .join(" ")
      .toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

function motion(): ScrollBehavior {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ? "instant"
    : "smooth";
}

function AppRow({
  label,
  templates,
  selectedId,
  onChoose,
}: {
  label: string;
  templates: LinkTemplate[];
  selectedId?: string;
  onChoose: (template: LinkTemplate) => void;
}) {
  const row = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ before: false, after: false });
  useEffect(() => {
    const rail = row.current;
    if (!rail) return;
    function measure() {
      if (!rail) return;
      const before = rail.scrollLeft > 1;
      const after = rail.scrollLeft + rail.clientWidth < rail.scrollWidth - 1;
      setEdges((old) =>
        old.before === before && old.after === after ? old : { before, after },
      );
    }
    const observer = new ResizeObserver(measure);
    observer.observe(rail);
    rail.addEventListener("scroll", measure, { passive: true });
    return () => {
      observer.disconnect();
      rail.removeEventListener("scroll", measure);
    };
  }, [templates]);

  function move(direction: number) {
    const rail = row.current;
    if (!rail) return;
    const tile = rail.firstElementChild;
    const stride = tile
      ? tile.getBoundingClientRect().width +
        parseFloat(getComputedStyle(rail).columnGap)
      : rail.clientWidth;
    rail.scrollBy({
      left: direction * stride * Math.max(1, Math.floor(rail.clientWidth / stride)),
      behavior: motion(),
    });
  }

  return (
    <section
      className="link-template-category-section"
      aria-label={`${label} applications`}
    >
      <div className="link-template-category-heading">
        <h4>{label}</h4>
        {(edges.before || edges.after) && (
          <div className="link-row-controls">
            <button
              type="button"
              aria-label={`Previous ${label} apps`}
              disabled={!edges.before}
              onClick={() => move(-1)}
            >
              <ChevronLeft size={17} aria-hidden />
            </button>
            <button
              type="button"
              aria-label={`More ${label} apps`}
              disabled={!edges.after}
              onClick={() => move(1)}
            >
              <ChevronRight size={17} aria-hidden />
            </button>
          </div>
        )}
      </div>
      <div
        ref={row}
        className="link-template-grid"
        role="group"
        aria-label={`${label} app links`}
      >
        {templates.map((template) => (
          <AppTile
            key={template.id}
            template={template}
            active={template.id === selectedId}
            onChoose={onChoose}
          />
        ))}
      </div>
    </section>
  );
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
  const [filter, setFilter] = useState<Filter>("quick");
  const [platform, setPlatform] = useState<"auto" | LinkPlatform>("auto");
  const [templateId, setTemplateId] = useState("website");
  const [action, setAction] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [enabledIds, setEnabledIds] = useState<string[]>([]);
  const [catalogReady, setCatalogReady] = useState(false);
  const [catalogError, setCatalogError] = useState("");
  const [status, setStatus] = useState("");
  const [edited, setEdited] = useState(false);
  const picker = useRef<HTMLHeadingElement>(null);
  const details = useRef<HTMLHeadingElement>(null);
  const searchBox = useRef<HTMLInputElement>(null);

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

  const categories = LINK_CATEGORIES.filter((item) =>
    enabledTemplates.some((template) => template.category === item.id),
  );
  const picks = QUICK_PICKS.flatMap((id) =>
    enabledTemplates.filter((template) => template.id === id),
  );
  const query = search.trim().toLowerCase();
  const inCategory = filter !== "all" && filter !== "quick";
  const showPicks = filter === "quick" && !query && picks.length > 0;

  // Quick picks are shortcuts, never a limit on search.
  const sections = useMemo(() => {
    const matches = filterTemplates(enabledTemplates, filter, query);
    return LINK_CATEGORIES.flatMap((item) => {
      const templates = matches.filter((template) => template.category === item.id);
      return templates.length ? [{ ...item, templates }] : [];
    });
  }, [enabledTemplates, filter, query]);

  const selected = enabledTemplates.find((template) => template.id === templateId);
  const pickedApp =
    selected?.brandIcon &&
    picks.find((template) => template.brandIcon === selected.brandIcon);
  const variants = selected?.brandIcon
    ? enabledTemplates.filter((template) => template.brandIcon === selected.brandIcon)
    : [];
  const currentAction = action || defaultActionFor(selected);

  function selectTemplate(template: LinkTemplate) {
    if (template.id === templateId) return;
    setTemplateId(template.id);
    setAction(defaultActionFor(template));
    setFields({});
    setEdited(false);
    setPlatform("auto");
    setStatus("");
  }

  function choose(template: LinkTemplate) {
    selectTemplate(template);
    // Move focus out of the scrolling picker without opening the phone keyboard.
    details.current?.focus({ preventScroll: true });
    if (window.matchMedia("(max-width: 899px)").matches) {
      details.current?.scrollIntoView({ block: "start", behavior: motion() });
    }
  }

  function changeApp() {
    picker.current?.focus({ preventScroll: true });
    picker.current?.scrollIntoView({ block: "start", behavior: motion() });
  }

  function browse(next: Filter, text = next === "quick" ? "" : search) {
    setFilter(next);
    setSearch(text);
    // Keep the current draft while it matches. Otherwise show the first result's fields.
    if (next === "quick" && !text.trim() && picks.length) {
      if (!pickedApp && !picks.some((item) => item.id === templateId))
        selectTemplate(picks[0]);
      return;
    }
    const matches = filterTemplates(enabledTemplates, next, text);
    if (matches.length && !matches.some((item) => item.id === templateId)) {
      selectTemplate(matches[0]);
    }
  }

  const built = selected
    ? buildTemplateLink(selected.id, { ...fields, action: currentAction })
    : { ok: false as const, error: "No enabled template matches this search." };
  const safeBuilt =
    built.ok && selected
      ? canonicalGeneratedLink(
          selected.id,
          built.destination,
          built.fallbackUrl,
          fields,
        )
      : null;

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
    // PublicLinkWorkspace scrolls to the panel and the shortener focuses its new draft.
  }

  const needsMessage =
    selected?.id === "whatsapp-chat" && currentAction === "Prefill message";
  const nativeOnly =
    selected && ["email-compose", "phone-dialer", "sms-compose"].includes(selected.id);
  const error = !built.ok && edited ? built.error : "";
  const noShareLink = nativeOnly || (built.ok && !safeBuilt);

  return (
    <section
      className="panel link-generator-panel"
      aria-labelledby="link-generator-heading"
    >
      <div className="link-generator-heading">
        <h2 id="link-generator-heading">Generate an app or web link</h2>
      </div>

      <div className="link-generator-workspace">
        <section className="link-app-picker" aria-labelledby="generator-choose">
          <h3 ref={picker} id="generator-choose" className="link-step" tabIndex={-1}>
            <span>1</span> Choose app
          </h3>

          <div className="link-generator-search-label">
            <Search size={18} aria-hidden />
            <label className="sr-only" htmlFor="link-generator-search">
              Search applications or link types
            </label>
            <input
              ref={searchBox}
              id="link-generator-search"
              type="search"
              value={search}
              onChange={(event) => browse(filter, event.target.value)}
              placeholder="Search apps or link types"
              autoComplete="off"
              maxLength={100}
            />
            {search && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  browse(filter, "");
                  searchBox.current?.focus();
                }}
              >
                <X size={17} aria-hidden />
              </button>
            )}
          </div>

          {selected && (
            <div
              className="link-category-list"
              role="group"
              aria-label="Link categories"
            >
              {picks.length > 0 && (
                <button
                  type="button"
                  className="category-chip"
                  aria-pressed={showPicks}
                  onClick={() => browse("quick")}
                >
                  Quick picks
                </button>
              )}
              <button
                type="button"
                className="category-chip"
                aria-pressed={!showPicks && !inCategory}
                onClick={() => browse("all")}
              >
                All
              </button>
              <label
                className={`category-chip link-category-menu${inCategory ? " chosen" : ""}`}
              >
                <span aria-hidden="true">
                  {categories.find((item) => item.id === filter)?.label ?? "Categories"}
                </span>
                <select
                  aria-label="Filter by category"
                  value={inCategory ? filter : "all"}
                  onChange={(event) => browse(event.target.value as Filter)}
                >
                  <option value="all" disabled>
                    Categories
                  </option>
                  {categories.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
                <ChevronDown size={15} aria-hidden />
              </label>
            </div>
          )}

          {!catalogReady ? (
            <p className="small muted link-template-message" role="status">
              Loading apps…
            </p>
          ) : catalogError ? (
            <p className="error link-template-message" role="alert">
              {catalogError}
            </p>
          ) : showPicks ? (
            <div className="link-quick-picks" role="group" aria-label="Quick picks">
              {picks.map((template) => (
                <AppTile
                  key={template.id}
                  template={
                    template.id === pickedApp?.id && selected ? selected : template
                  }
                  active={template.id === (pickedApp?.id ?? templateId)}
                  onChoose={choose}
                  quick
                />
              ))}
            </div>
          ) : sections.length ? (
            <div className="link-template-sections" key={filter + query}>
              {sections.map((section) => (
                <AppRow
                  key={section.id}
                  label={section.label}
                  templates={section.templates}
                  selectedId={templateId}
                  onChoose={choose}
                />
              ))}
            </div>
          ) : (
            <div className="link-template-message">
              <p className="small muted" role="status">
                No matching apps.
              </p>
              <button
                type="button"
                className="text-button"
                onClick={() => {
                  browse("all", "");
                  searchBox.current?.focus();
                }}
              >
                Show all apps
              </button>
            </div>
          )}
        </section>

        {selected && (showPicks || sections.length > 0) && (
          <div className="link-generator-editor">
            <section
              className="link-generator-selected"
              aria-labelledby="generator-details"
            >
              <div className="link-step-heading">
                <h3
                  ref={details}
                  id="generator-details"
                  className="link-step"
                  tabIndex={-1}
                >
                  <span>2</span> Enter details
                </h3>
                <button
                  type="button"
                  className="text-button link-change-app"
                  onClick={changeApp}
                >
                  <ArrowUp size={15} aria-hidden /> Change app
                </button>
              </div>
              <div className="link-generator-selected-heading">
                <AppIcon template={selected} />
                <div>
                  <h4 id="link-generator-selected-heading">{selected.name}</h4>
                  <p className="link-template-evidence">
                    {selected.id === "website"
                      ? "Standard web link"
                      : nativeOnly
                        ? "Device handler only · No HTTPS link"
                        : selected.linkStatus === "fallback-only"
                          ? "HTTPS fallback · App opening untested"
                          : selected.linkStatus === "verified"
                            ? "Documented app link format"
                            : "App opening unverified"}
                  </p>
                </div>
              </div>
              {variants.length > 1 && (
                <div className="link-type-switch" role="group" aria-label="Link type">
                  {variants.map((template) => (
                    <button
                      key={template.id}
                      type="button"
                      aria-pressed={template.id === selected.id}
                      onClick={() => selectTemplate(template)}
                    >
                      {LINK_TYPES[template.id] ?? template.name}
                    </button>
                  ))}
                </div>
              )}

              <div className="link-generator-fields" key={selected.id}>
                {selected.actions?.length ? (
                  <label htmlFor="generator-action">
                    Action
                    <select
                      id="generator-action"
                      value={currentAction}
                      onChange={(event) => {
                        setAction(event.target.value);
                        setEdited(false);
                        setStatus("");
                      }}
                    >
                      {selected.actions.map((item) => (
                        <option key={item} value={item}>
                          {item}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null}
                {selected.fields.map((field) => {
                  const message =
                    selected.id === "whatsapp-chat" && field.id === "message";
                  if (message && !needsMessage) return null;
                  return (
                    <label key={field.id} htmlFor={`generator-${field.id}`}>
                      {message ? "Message" : field.label}
                      <input
                        id={`generator-${field.id}`}
                        aria-label={
                          field.id === "url" ? `Generate ${field.label}` : undefined
                        }
                        type={field.type ?? "text"}
                        inputMode={field.type === "number" ? "decimal" : undefined}
                        value={fields[field.id] ?? ""}
                        onChange={(event) => updateField(field.id, event.target.value)}
                        onBlur={(event) => {
                          if (event.target.value.trim()) setEdited(true);
                        }}
                        aria-describedby={error ? "link-field-error" : undefined}
                        placeholder={field.placeholder}
                        maxLength={field.maxLength ?? 500}
                        step={field.step}
                        required={message || field.required}
                        autoCapitalize="off"
                        spellCheck={false}
                      />
                    </label>
                  );
                })}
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
                {selected.supportsFallback && (
                  <label htmlFor="generator-fallback">
                    Website fallback (optional)
                    <input
                      id="generator-fallback"
                      type="url"
                      value={fields.fallbackUrl ?? ""}
                      onChange={(event) =>
                        updateField("fallbackUrl", event.target.value)
                      }
                      onBlur={() => setEdited(true)}
                      placeholder="https://example.com/fallback"
                      maxLength={2048}
                    />
                  </label>
                )}
                <label className="link-platform" htmlFor="generator-platform">
                  Platform
                  <select
                    id="generator-platform"
                    value={platform}
                    onChange={(event) => {
                      setPlatform(event.target.value as "auto" | LinkPlatform);
                      setStatus("");
                    }}
                  >
                    {platformOptions.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {error && (
                <p className="small error" id="link-field-error" role="alert">
                  {error}
                </p>
              )}
            </section>

            <section
              className="link-generator-preview"
              aria-labelledby="generator-result"
            >
              <h3 id="generator-result" className="link-step">
                <span>3</span> Copy / Test / Use
              </h3>
              <label htmlFor="generated-link-preview">
                Link preview
                <textarea
                  id="generated-link-preview"
                  value={safeBuilt?.url ?? ""}
                  readOnly
                  rows={2}
                  placeholder={
                    noShareLink
                      ? "No shareable HTTPS link"
                      : "Your link will appear here"
                  }
                  onFocus={(event) => event.target.select()}
                />
              </label>
              <div className="link-generator-actions">
                <button
                  className="button secondary"
                  type="button"
                  onClick={() => void copyLink()}
                  disabled={!safeBuilt}
                >
                  {status === "Link copied." ? (
                    <Check size={16} aria-hidden />
                  ) : (
                    <Copy size={16} aria-hidden />
                  )}{" "}
                  Copy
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
                  aria-label="Use link"
                  aria-describedby="link-use-hint"
                >
                  <ArrowUpRight size={17} aria-hidden /> Use
                </button>
              </div>
              <p className="link-generator-status" id="link-use-hint" role="status">
                {status ||
                  (noShareLink
                    ? "Copy, Test and Use require an HTTPS link."
                    : "Use fills the URL Shortener above.")}
              </p>
            </section>
          </div>
        )}
      </div>
    </section>
  );
}
