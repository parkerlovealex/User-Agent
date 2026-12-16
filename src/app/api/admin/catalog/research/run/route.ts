import { adminWrite, issue } from "@/lib/http";
import {
  processDeviceResearchBatch,
  runDeviceSignalMatching,
} from "@/lib/device-research";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  const auth = await adminWrite(request);
  if (auth instanceof Response) return auth;
  try {
    const research = await processDeviceResearchBatch(3);
    const matching = await runDeviceSignalMatching(100);
    const url = new URL("/admin/catalog/research", request.url);
    url.searchParams.set("ran", "1");
    url.searchParams.set("research", String(research.completed));
    url.searchParams.set("matches", String(matching.matchesWritten));
    return Response.redirect(url, 303);
  } catch {
    return issue("Could not run the device research batch.", 503);
  }
}
