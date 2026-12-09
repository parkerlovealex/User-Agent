import { SubnetForm } from "@/components/subnet-form";
import { ToolPage, toolMetadata } from "@/components/tool-page";

const title = "Subnet calculator";
const description =
  "Calculate IPv4 and IPv6 CIDR network ranges, address counts and IPv4 subnet masks and usable host ranges directly in your browser.";
const path = "/tools/subnet-calculator";
export const metadata = toolMetadata(title, description, path);

export default function SubnetCalculatorPage() {
  return (
    <ToolPage title={title} description={description} path={path}>
      <p>
        The calculation does not send the entered address or prefix to a server. Normal
        consented page-view collection still applies.
      </p>
      <SubnetForm />
    </ToolPage>
  );
}
