import { Monitor, ShieldCheck, Smartphone } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { CollectionResponse } from "@/lib/collection-types";
import {
  DetailList,
  confidenceLabel,
  display,
  hasVisibleEntries,
  sourceLabel,
} from "./checker-dashboard-shared";
import { NetworkDetails, PrivacySignals } from "./checker-dashboard-network";
import { BrowserContext, TimeDetails } from "./checker-dashboard-context";
import { IpSummary, UserAgentSummary } from "./checker-dashboard-ip";
import styles from "./checker-dashboard.module.css";

type SummaryCard = {
  title: string;
  value: string;
  confidence: string;
  Icon: LucideIcon;
};

function BrowserSummary({ data }: { data: CollectionResponse }) {
  const browserValue = [display(data.browser.name), data.browser.version ?? ""]
    .filter(Boolean)
    .join(" ");
  const osValue = [display(data.os.name), data.os.version ?? ""]
    .filter(Boolean)
    .join(" ");
  const cards: SummaryCard[] = [
    {
      title: "Browser",
      value: browserValue,
      confidence: confidenceLabel(data.browser.confidence),
      Icon: Monitor,
    },
    {
      title: "Operating system",
      value: osValue,
      confidence: confidenceLabel(data.os.confidence),
      Icon: ShieldCheck,
    },
    {
      title: "Device",
      value: display(data.device.type),
      confidence: confidenceLabel(data.device.confidence),
      Icon: data.device.type === "Mobile" ? Smartphone : Monitor,
    },
  ].filter((card) => card.value !== "Not available");

  if (cards.length === 0) return null;

  const summaryClass =
    cards.length === 1
      ? styles["summary-one"]
      : cards.length === 2
        ? styles["summary-two"]
        : styles["summary-three"];

  return (
    <section
      className={`${styles.summary} ${summaryClass}`}
      aria-label="Browser and device summary"
    >
      {cards.map(({ title, value, confidence, Icon }) => (
        <article className={styles.card} key={title}>
          <div className={styles["card-heading"]}>
            <Icon size={20} strokeWidth={2} aria-hidden="true" />
            <h2>{title}</h2>
          </div>
          <p className={styles["card-value"]}>{value}</p>
          <p className={styles["card-meta"]}>{confidence}</p>
        </article>
      ))}
    </section>
  );
}

function DetectionDetails({ data }: { data: CollectionResponse }) {
  const entries = [
    ["In-app browser", data.inAppBrowser.name ?? "Not detected"],
    ["App detection confidence", confidenceLabel(data.inAppBrowser.confidence)],
    ["Device vendor", display(data.device.vendor)],
    ["Device model", display(data.device.model)],
    ["Browser source", sourceLabel(data.browser.source)],
    ["OS source", sourceLabel(data.os.source)],
    ["Device source", sourceLabel(data.device.source)],
    ["In-app browser source", sourceLabel(data.inAppBrowser.source)],
    ["Traffic classification", data.traffic.classification.replaceAll("_", " ")],
    ["Traffic confidence", confidenceLabel(data.traffic.confidence)],
    ["Traffic signal", data.traffic.reason.replaceAll("_", " ")],
  ] as const;

  if (!hasVisibleEntries(entries)) return null;

  return (
    <section className={styles.section} aria-labelledby="detection-title">
      <div className={styles["section-heading"]}>
        <ShieldCheck size={20} strokeWidth={2} aria-hidden="true" />
        <h2 id="detection-title">Detection details</h2>
      </div>
      <DetailList entries={entries} />
      <p className={styles["provider-note"]}>
        Scores are heuristic signal-strength estimates on a 0–100 scale, not statistical
        probabilities or identity verification. User-Agent values can be modified.
      </p>
    </section>
  );
}

export function ResultState({ data }: { data: CollectionResponse }) {
  return (
    <>
      <UserAgentSummary data={data} />
      <IpSummary data={data} />
      <NetworkDetails data={data} />
      <BrowserSummary data={data} />
      <DetectionDetails data={data} />
      <BrowserContext data={data} />
      <PrivacySignals data={data} />
      <TimeDetails data={data} />
    </>
  );
}
