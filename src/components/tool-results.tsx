import type { DnsResult, IpResult } from "@/lib/tool-results";
import type { calculateSubnet } from "@/lib/subnet";
import { CheckerCopy } from "./checker-copy";
import styles from "./tools.module.css";

type Field = [string, string | number | null];

export function ToolFields({ fields }: { fields: Field[] }) {
  return (
    <dl className={styles.fields}>
      {fields.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value ?? "Not available"}</dd>
        </div>
      ))}
    </dl>
  );
}

export function IpLookupResult({ result }: { result: IpResult }) {
  const data = result.intelligence;
  return (
    <section className={styles.panel} aria-labelledby="ip-result-title">
      <h2 id="ip-result-title">IP lookup result</h2>
      <p className={styles.address}>{result.target}</p>
      <CheckerCopy key={result.target} label="Copy IP address" value={result.target} />
      {data.providerStatus === "not_requested" && (
        <p role="status">IP enrichment was not requested.</p>
      )}
      {data.providerStatus === "unavailable" && (
        <p role="status">
          IP intelligence is unavailable or the provider quota has been reached.
        </p>
      )}
      <ToolFields
        fields={[
          ["Country", data.country],
          ["Country code", data.countryCode],
          ["Region", data.region],
          ["City", data.city],
          ["Latitude", data.latitude],
          ["Longitude", data.longitude],
          ["ISP", data.isp],
          ["Organization", data.organization],
          ["ASN", data.asn],
          ["Network domain", data.domain],
          [
            "Reverse DNS (PTR)",
            result.ptr === null ? null : result.ptr.join(", ") || "No PTR record",
          ],
        ]}
      />
      <p className={styles.note}>
        Location is approximate. Network domain is not a reverse-DNS hostname. VPN,
        proxy, Tor and hosting classification are not supplied by the free lookup
        service.
      </p>
    </section>
  );
}

const DNS_NAMES: Record<number, string> = {
  1: "A",
  28: "AAAA",
  5: "CNAME",
  15: "MX",
  16: "TXT",
  2: "NS",
  6: "SOA",
  257: "CAA",
  12: "PTR",
};

function dnsStatus(status: number): string {
  if (status === 0) return "NOERROR";
  if (status === 3) return "NXDOMAIN — name does not exist";
  if (status === 2) return "SERVFAIL — resolver could not complete the query";
  if (status === 5) return "REFUSED";
  return `DNS response code ${status}`;
}

export function DnsLookupResult({ result }: { result: DnsResult }) {
  return (
    <section className={styles.panel} aria-labelledby="dns-result-title">
      <h2 id="dns-result-title">DNS lookup result</h2>
      <ToolFields
        fields={[
          ["Name or IP", result.target],
          ["Requested type", result.recordType],
          ["Status", dnsStatus(result.status)],
          [
            "DNSSEC authenticated by resolver",
            result.authenticated ? "Yes" : "Not confirmed",
          ],
        ]}
      />
      {result.truncated && (
        <p role="status">The response is incomplete or exceeds the display limit.</p>
      )}
      {result.answers.length === 0 ? (
        <p>No answer records returned for this query.</p>
      ) : (
        <ul className={styles.answers}>
          {result.answers.map((answer, index) => (
            <li key={`${answer.name}-${answer.type}-${index}`}>
              <ToolFields
                fields={[
                  ["Name", answer.name],
                  ["Type", DNS_NAMES[answer.type] ?? String(answer.type)],
                  ["TTL (seconds)", answer.ttl],
                  ["Value", answer.data],
                ]}
              />
              <CheckerCopy label="Copy record value" value={answer.data} />
            </li>
          ))}
        </ul>
      )}
      <p className={styles.note}>
        Source: Cloudflare public recursive DNS. Results may reflect cached answers and
        differ from your local resolver.
      </p>
    </section>
  );
}

export function SubnetResult({
  result,
}: {
  result: NonNullable<ReturnType<typeof calculateSubnet>>;
}) {
  const fields: Field[] = [
    ["IP version", `IPv${result.version}`],
    ["Network", result.network],
    ["First address", result.first],
    ["Last address", result.last],
    ["Total addresses", result.total],
  ];
  if (result.version === 4)
    fields.push(
      ["Subnet mask", result.mask],
      ["Broadcast", result.broadcast ?? "Not applicable"],
      ["First host", result.firstUsable],
      ["Last host", result.lastUsable],
      ["Usable addresses", result.usable],
    );
  return (
    <section className={styles.panel} aria-labelledby="subnet-result-title">
      <h2 id="subnet-result-title">Subnet result</h2>
      <ToolFields fields={fields} />
      <CheckerCopy key={result.network} label="Copy network" value={result.network} />
      <p className={styles.note}>
        {result.version === 6
          ? "IPv6 has no broadcast address. The total is the address-space size, not a count of assignable hosts."
          : "IPv4 /31 is treated as a point-to-point subnet (RFC 3021); /32 is a single address. Other prefixes exclude network and broadcast addresses from usable hosts."}
      </p>
    </section>
  );
}
