import { Brand } from "@/components/brand";
export const metadata = { title: "Device data and privacy" };
export default function Privacy() {
  return (
    <main id="main" className="public-page">
      <article className="panel notice">
        <Brand />
        <h1>Device data and privacy</h1>
        <h2>Your choice</h2>
        <p>
          Each Smartlink asks for permission before reading device information.
          Declining saves the link, time and choice, then opens the operator’s fallback
          page. Accepting opens the destination after the server saves the visit.
        </p>
        <h2>What the operator receives</h2>
        <p>
          Consented records may include your IP address, User-Agent and Client Hints,
          browser and app, operating system, approximate model, screen and viewport, CPU
          count, memory bucket, touch support, language, time zone, graphics renderer
          and browser automation indicators. Some browsers withhold these values.
        </p>
        <h2>How records are linked</h2>
        <p>
          The server hashes a combination of available device characteristics and uses
          it to link consenting visits across this operator’s Smartlinks. Devices with
          similar hardware can match and changes to a device can break a match. A
          visit’s trust score describes signal consistency. It can be inaccurate and
          cannot establish fraud.
        </p>
        <h2>Access and retention</h2>
        <p>
          The administrator can review, export and delete records. The consent screen
          shows the current retention period. Expired data is hidden immediately and
          removed by scheduled cleanup. Contact the link operator to request deletion.
          The hosting provider handles connection information to deliver the page.
          Short-lived abuse counters protect the service.
        </p>
      </article>
    </main>
  );
}
