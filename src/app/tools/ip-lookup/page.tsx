import { ToolLookupForm } from "@/components/tool-lookup-form";
import { ToolPage, toolMetadata } from "@/components/tool-page";

const title = "IP lookup";
const description =
  "Look up a public IPv4 or IPv6 address to see approximate location, network operator, ASN and reverse DNS information.";
const path = "/tools/ip-lookup";
export const metadata = toolMetadata(title, description, path);

export default function IpLookupPage() {
  return (
    <ToolPage title={title} description={description} path={path}>
      <p>
        Submitting sends the entered IP to ipwho.is when enrichment is enabled and
        needed and to Cloudflare DNS for reverse lookup. Results may be cached for up to
        24 hours.
      </p>
      <ToolLookupForm kind="ip" />
    </ToolPage>
  );
}
