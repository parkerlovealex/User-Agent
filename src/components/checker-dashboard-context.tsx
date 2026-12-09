import { Clock, Monitor } from "lucide-react";
import type { CollectionResponse } from "@/lib/collection-types";
import { DetailList, display, hasVisibleEntries } from "./checker-dashboard-shared";
import styles from "./checker-dashboard.module.css";

function formatTime(timestamp: string | undefined, zone: string | null): string {
  if (!timestamp || !zone) return "Not available";
  try {
    return new Intl.DateTimeFormat("en-GB", {
      dateStyle: "medium",
      timeStyle: "long",
      timeZone: zone,
    }).format(new Date(timestamp));
  } catch {
    return "Not available";
  }
}

function timezoneComparison(browser: string | null, network: string | null): string {
  if (!browser || !network) return "Not available";
  try {
    const canonical = (zone: string) =>
      new Intl.DateTimeFormat("en", { timeZone: zone }).resolvedOptions().timeZone;
    return canonical(browser) === canonical(network) ? "Same zone" : "Different zones";
  } catch {
    return "Not available";
  }
}

export function BrowserContext({ data }: { data: CollectionResponse }) {
  const info = data.diagnostics;
  const hints = info?.clientHints;
  const brands = hints?.fullVersionList.length ? hints.fullVersionList : hints?.brands;
  const contextEntries = [
    ["Language", display(data.language)],
    ["Screen width (CSS pixels)", display(data.screenWidth)],
    ["Screen height (CSS pixels)", display(data.screenHeight)],
    ["Accept-Language", display(info?.acceptLanguage)],
    ["Accept-Encoding", display(info?.acceptEncoding)],
  ] as const;
  const hintEntries = [
    [
      "Reported brands",
      display(brands?.map((brand) => `${brand.brand} ${brand.version}`).join(", ")),
    ],
    ["Platform", display(hints?.platform)],
    ["Platform version", display(hints?.platformVersion)],
    ["Architecture", display(hints?.architecture)],
    ["Bitness", display(hints?.bitness)],
    ["Model", display(hints?.model)],
    [
      "Mobile flag",
      hints?.mobile == null ? "Not available" : hints.mobile ? "Yes" : "No",
    ],
  ] as const;
  const hasContextData = hasVisibleEntries(contextEntries);
  const hasHintData = hasVisibleEntries(hintEntries);

  if (!hasContextData && !hasHintData) return null;

  return (
    <section className={styles.section} aria-labelledby="context-title">
      <div className={styles["section-heading"]}>
        <Monitor size={20} strokeWidth={2} aria-hidden="true" />
        <h2 id="context-title">Browser context</h2>
      </div>
      {hasContextData ? <DetailList entries={contextEntries} /> : null}
      {hasHintData ? (
        <>
          <h3 className={styles.subheading}>Client Hints</h3>
          <DetailList entries={hintEntries} />
          <p className={styles["provider-note"]}>
            Some browsers omit or reduce these values. They are reported signals, not
            independently verified hardware information.
          </p>
        </>
      ) : null}
    </section>
  );
}

export function TimeDetails({ data }: { data: CollectionResponse }) {
  const timestamp = data.diagnostics?.observedAt;
  const networkZone = data.diagnostics?.ipTimezone ?? null;
  const entries = [
    ["Observed UTC time", formatTime(timestamp, "UTC")],
    ["Browser timezone", display(data.timezone)],
    ["Observed time in browser zone", formatTime(timestamp, data.timezone)],
    ["IP timezone", display(networkZone)],
    ["Observed time in IP zone", formatTime(timestamp, networkZone)],
    ["Timezone comparison", timezoneComparison(data.timezone, networkZone)],
  ] as const;

  if (!hasVisibleEntries(entries)) return null;

  return (
    <section className={styles.section} aria-labelledby="time-title">
      <div className={styles["section-heading"]}>
        <Clock size={20} strokeWidth={2} aria-hidden="true" />
        <h2 id="time-title">Time information</h2>
      </div>
      <DetailList entries={entries} />
      <p className={styles["provider-note"]}>
        Times are a snapshot of the server observation, not a running clock. A timezone
        difference alone does not establish use of a VPN or proxy.
      </p>
    </section>
  );
}
