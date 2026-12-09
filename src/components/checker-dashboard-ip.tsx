import { Code, Globe } from "lucide-react";
import type { CollectionResponse } from "@/lib/collection-types";
import { CheckerCopy } from "./checker-copy";
import { DetailList, display } from "./checker-dashboard-shared";
import styles from "./checker-dashboard.module.css";

export function UserAgentSummary({ data }: { data: CollectionResponse }) {
  return (
    <section
      className={styles["primary-card"]}
      aria-labelledby="user-agent-title"
      data-testid="user-agent-summary"
      data-checker-primary-card="user-agent"
    >
      <div className={styles["card-heading"]}>
        <Code size={20} strokeWidth={2} aria-hidden="true" />
        <h2 id="user-agent-title">Your User-Agent</h2>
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

export function IpSummary({ data }: { data: CollectionResponse }) {
  const info = data.diagnostics;
  const title =
    info?.ipScope === "public" ? "Public IP address" : "Observed IP address";
  const otherVersion = info?.ipVersion === "IPv4" ? "IPv6" : "IPv4";

  return (
    <section
      className={styles["primary-card"]}
      aria-labelledby="ip-title"
      data-testid="ip-summary"
      data-checker-primary-card="ip"
    >
      <div className={styles["card-heading"]}>
        <Globe size={20} strokeWidth={2} aria-hidden="true" />
        <h2 id="ip-title">{title}</h2>
      </div>
      <p className={styles["ip-address"]}>{display(data.ipAddress)}</p>
      <CheckerCopy
        key={data.ipAddress}
        label="Copy IP address"
        value={data.ipAddress}
      />
      <DetailList
        entries={[
          ["Observed protocol", display(info?.ipVersion)],
          ["Address scope", info?.ipScope ?? "Unknown"],
          [
            "Other IP protocol",
            info?.ipVersion ? `${otherVersion} not tested` : "Not tested",
          ],
          ["Internet provider", display(data.network.isp)],
        ]}
      />
      <p className={styles["provider-note"]}>
        Only the address used for this request is observed. A missing second address
        does not mean your connection lacks that protocol.
      </p>
    </section>
  );
}
