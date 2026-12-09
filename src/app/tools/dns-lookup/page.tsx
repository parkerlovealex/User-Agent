import { ToolLookupForm } from "@/components/tool-lookup-form";
import { ToolPage, toolMetadata } from "@/components/tool-page";

const title = "DNS lookup";
const description =
  "Query public DNS records for a domain name or reverse lookup for a public IP address, with record values, TTL and resolver status.";
const path = "/tools/dns-lookup";
export const metadata = toolMetadata(title, description, path);

export default function DnsLookupPage() {
  return (
    <ToolPage title={title} description={description} path={path}>
      <p>
        Submitting sends the requested name and record type to Cloudflare&apos;s public
        DNS resolver over HTTPS. Do not enter confidential hostnames.
      </p>
      <ToolLookupForm kind="dns" />
    </ToolPage>
  );
}
