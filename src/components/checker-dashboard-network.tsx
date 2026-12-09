import { MapPin, Network, ShieldCheck } from "lucide-react";
import type { CollectionResponse } from "@/lib/collection-types";
import { DetailList, display, hasVisibleEntries } from "./checker-dashboard-shared";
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
  const networkEntries = [
    ["ISP", display(network.isp)],
    ["Organization", display(network.organization)],
    ["ASN", display(network.asn)],
    ["Network domain", display(network.domain)],
    ["Reverse DNS (PTR)", reverseDnsLabel(data)],
    ["IP location timezone", display(data.diagnostics?.ipTimezone)],
  ] as const;
  const locationEntries = [
    ["Country", display(location.country ?? location.countryCode)],
    ["Country code", display(location.countryCode)],
    ["Region", display(location.region)],
    ["City", display(location.city)],
    ["Latitude", display(location.latitude)],
    ["Longitude", display(location.longitude)],
  ] as const;
  const hasNetworkData = hasVisibleEntries(networkEntries);
  const hasLocationData = hasVisibleEntries(locationEntries);

  if (!hasNetworkData && !hasLocationData) return null;

  return (
    <section className={styles.section} aria-labelledby="network-title">
      <div className={styles["section-heading"]}>
        <Network size={20} strokeWidth={2} aria-hidden="true" />
        <h2 id="network-title">Network information</h2>
      </div>
      {hasNetworkData ? <DetailList entries={networkEntries} /> : null}
      {hasLocationData ? (
        <>
          <div className={styles["section-heading"]}>
            <MapPin size={20} strokeWidth={2} aria-hidden="true" />
            <h3>Approximate IP location</h3>
          </div>
          <DetailList entries={locationEntries} />
          <p className={styles["provider-note"]}>
            IP-derived estimates describe a network location, not your exact position.
            Provider status: {network.providerStatus.replaceAll("_", " ")}.
          </p>
        </>
      ) : null}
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
      <DetailList
        entries={[
          ["Proxy", displayBoolean(data.network.proxy)],
          ["VPN", displayBoolean(data.network.vpn)],
          ["Tor", displayBoolean(data.network.tor)],
          ["Hosting", displayBoolean(data.network.hosting)],
          ["DNS leak", "Not tested"],
          ["WebRTC leak", "Not tested"],
        ]}
      />
      <p className={styles["provider-note"]}>
        The free IP provider does not include security classifications. An unavailable
        result is not evidence that a VPN, proxy or leak is absent.
      </p>
    </section>
  );
}
