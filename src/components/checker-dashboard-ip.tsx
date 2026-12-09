import { Globe } from "lucide-react";
import type { CollectionResponse } from "@/lib/collection-types";
import { CheckerCopy } from "./checker-copy";
import { Detail, display } from "./checker-dashboard-shared";
import styles from "./checker-dashboard.module.css";

export function IpSummary({ data }: { data: CollectionResponse }) {
  const info = data.diagnostics;
  const title =
    info?.ipScope === "public" ? "Public IP address" : "Observed IP address";
  const otherVersion = info?.ipVersion === "IPv4" ? "IPv6" : "IPv4";
  return (
    <section className={styles["primary-card"]} aria-labelledby="ip-title">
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
      <dl className={styles.details}>
        <Detail label="Observed protocol" value={display(info?.ipVersion)} />
        <Detail label="Address scope" value={info?.ipScope ?? "Unknown"} />
        <Detail
          label="Other IP protocol"
          value={info?.ipVersion ? `${otherVersion} not tested` : "Not tested"}
        />
        <Detail label="Internet provider" value={display(data.network.isp)} />
      </dl>
      <p className={styles["provider-note"]}>
        Only the address used for this request is observed. A missing second address
        does not mean your connection lacks that protocol.
      </p>
    </section>
  );
}
