import { SwTestClient } from "./sw-test-client";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "NEXORA service-worker routing test",
  description: "Diagnostic comparing page-fetch and service-worker-fetch egress IPs.",
  robots: { index: false, follow: false },
};

export default function NexoraSwTest() {
  return (
    <main id="main" className="public-page">
      <article className="panel notice">
        <p className="eyebrow">NEXORA diagnostic</p>
        <h1>Service-worker routing test</h1>
        <p>
          This page fetches a project-controlled echo endpoint twice: once from the page
          and once from a temporary service worker. If both requests show the same
          egress IP, service-worker traffic follows the same network route as page
          traffic (for example, the same profile proxy). Nothing is stored; the service
          worker is unregistered after the test.
        </p>
        <SwTestClient />
      </article>
    </main>
  );
}
