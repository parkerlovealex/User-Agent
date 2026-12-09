import { MapPin, Network, ShieldCheck } from "lucide-react";
import type { CollectionResponse } from "@/lib/collection-types";
import { Detail, display } from "./checker-dashboard-shared";
import styles from "./checker-dashboard.module.css";

function displayBoolean(value: boolean | null): string {
  return value === null ? "Not available" : value ? "Detected" : "Not detected";
}

function reverseDnsLabel(data: CollectionResponse): string {
  const names = data.diagnostics?.reverseDns;
  if (!names) return "Not available";
  return names.length ? names.join(", ") : "No PTR records returned";
}

export function NetworkDetails({ data }: { data: CollectionResponse }) {
  const { location, network } = data;
  return (
    <section className={styles.section} aria-labelledby="network-title">
      <div className={styles["section-heading"]}>
        <Network size={20} strokeWidth={2} aria-hidden="true" />
        <h2 id="network-title">Network information</h2>
      </div>
      <dl className={styles.details}>
        <Detail label="ISP" value={display(network.isp)} />
        <Detail label="Organization" value={display(network.organization)} />
        <Detail label="ASN" value={display(network.asn)} />
        <Detail label="Network domain" value={display(network.domain)} />
        <Detail label="Reverse DNS (PTR)" value={reverseDnsLabel(data)} />
        <Detail
          label="IP location timezone"
          value={display(data.diagnostics?.ipTimezone)}
        />
      </dl>
      <div className={styles["section-heading"]}>
        <MapPin size={20} strokeWidth={2} aria-hidden="true" />
        <h3>Approximate IP location</h3>
      </div>
      <dl className={styles.details}>
        <Detail
          label="Country"
          value={display(location.country ?? location.countryCode)}
        />
        <Detail label="Country code" value={display(location.countryCode)} />
        <Detail label="Region" value={display(location.region)} />
        <Detail label="City" value={display(location.city)} />
        <Detail label="Latitude" value={display(location.latitude)} />
        <Detail label="Longitude" value={display(location.longitude)} />
      </dl>
      <p className={styles["provider-note"]}>
        IP-derived estimates describe a network location, not your exact position.
        Provider status: {network.providerStatus.replaceAll("_", " ")}.
      </p>
    </section>
  );
}

export function PrivacySignals({ data }: { data: CollectionResponse }) {
  return (
    <section className={styles.section} aria-labelledby="signals-title">
      <div className={styles["section-heading"]}>
        <ShieldCheck size={20} strokeWidth={2} aria-hidden="true" />
        <h2 id="signals-title">Network privacy signals</h2>
      </div>
      <dl className={styles.details}>
        <Detail label="Proxy" value={displayBoolean(data.network.proxy)} />
        <Detail label="VPN" value={displayBoolean(data.network.vpn)} />
        <Detail label="Tor" value={displayBoolean(data.network.tor)} />
        <Detail label="Hosting" value={displayBoolean(data.network.hosting)} />
        <Detail label="DNS leak" value="Not tested" />
        <Detail label="WebRTC leak" value="Not tested" />
      </dl>
      <p className={styles["provider-note"]}>
        The free IP provider does not include security classifications. An unavailable
        result is not evidence that a VPN, proxy or leak is absent.
      </p>
    </section>
  );
}
