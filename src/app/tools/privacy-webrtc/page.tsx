import { PrivacyDiagnostics } from "@/components/privacy-diagnostics";
import { ToolPage, toolMetadata } from "@/components/tool-page";

const title = "Privacy and WebRTC";
const description =
  "Inspect browser privacy signals and locally exposed WebRTC connection candidates with an explicit, browser-only diagnostic test.";
const path = "/tools/privacy-webrtc";
export const metadata = toolMetadata(title, description, path);

export default function PrivacyWebRtcPage() {
  return (
    <ToolPage title={title} description={description} path={path}>
      <p>
        Diagnostic results stay in this page&apos;s memory and are not submitted or
        stored by the application. Normal consented page-view collection still applies.
      </p>
      <PrivacyDiagnostics />
    </ToolPage>
  );
}
