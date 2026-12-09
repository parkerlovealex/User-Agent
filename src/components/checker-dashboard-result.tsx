import { Monitor, ShieldCheck, Smartphone } from "lucide-react";
import type { CollectionResponse } from "@/lib/collection-types";
import {
  DetailList,
  confidenceLabel,
  display,
  sourceLabel,
} from "./checker-dashboard-shared";
import { NetworkDetails, PrivacySignals } from "./checker-dashboard-network";
import { BrowserContext, TimeDetails } from "./checker-dashboard-context";
import { IpSummary } from "./checker-dashboard-ip";
import { CheckerCopy } from "./checker-copy";
import styles from "./checker-dashboard.module.css";

function BrowserSummary({ data }: { data: CollectionResponse }) {
  const DeviceIcon = data.device.type === "Mobile" ? Smartphone : Monitor;
  return (
    <section className={styles.summary} aria-label="Browser and device summary">
      <article className={styles.card}>
        <div className={styles["card-heading"]}>
          <Monitor size={20} strokeWidth={2} aria-hidden="true" />
          <h2>Browser</h2>
        </div>
        <p className={styles["card-value"]}>
          {display(data.browser.name)} {data.browser.version ?? ""}
        </p>
        <p className={styles["card-meta"]}>
          {confidenceLabel(data.browser.confidence)}
        </p>
      </article>
      <article className={styles.card}>
        <div className={styles["card-heading"]}>
          <ShieldCheck size={20} strokeWidth={2} aria-hidden="true" />
          <h2>Operating system</h2>
        </div>
        <p className={styles["card-value"]}>
          {display(data.os.name)} {data.os.version ?? ""}
        </p>
        <p className={styles["card-meta"]}>{confidenceLabel(data.os.confidence)}</p>
      </article>
      <article className={styles.card}>
        <div className={styles["card-heading"]}>
          <DeviceIcon size={20} strokeWidth={2} aria-hidden="true" />
          <h2>Device</h2>
        </div>
        <p className={styles["card-value"]}>{display(data.device.type)}</p>
        <p className={styles["card-meta"]}>{confidenceLabel(data.device.confidence)}</p>
      </article>
    </section>
  );
}

function DetectionDetails({ data }: { data: CollectionResponse }) {
  return (
    <section className={styles.section} aria-labelledby="detection-title">
      <div className={styles["section-heading"]}>
        <ShieldCheck size={20} strokeWidth={2} aria-hidden="true" />
        <h2 id="detection-title">Detection details</h2>
      </div>
      <DetailList
        entries={[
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
        ]}
      />
      <p className={styles["provider-note"]}>
        Scores are heuristic signal-strength estimates on a 0–100 scale, not statistical
        probabilities or identity verification. User-Agent values can be modified.
      </p>
    </section>
  );
}

function UserAgentDetails({ data }: { data: CollectionResponse }) {
  return (
    <section className={styles.section} aria-labelledby="agent-title">
      <div className={styles["section-heading"]}>
        <h2 id="agent-title">Full User-Agent string</h2>
      </div>
      <code className={styles["raw-agent"]}>{display(data.userAgent)}</code>
      <CheckerCopy
        key={data.userAgent}
        label="Copy User-Agent"
        value={data.userAgent || null}
      />
    </section>
  );
}

export function ResultState({ data }: { data: CollectionResponse }) {
  return (
    <>
      <IpSummary data={data} />
      <NetworkDetails data={data} />
      <BrowserSummary data={data} />
      <UserAgentDetails data={data} />
      <DetectionDetails data={data} />
      <BrowserContext data={data} />
      <PrivacySignals data={data} />
      <TimeDetails data={data} />
    </>
  );
}
