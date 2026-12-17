import { isAuthorizedCron } from "@/lib/cron-security";
import { issue } from "@/lib/http";
import {
  processDeviceResearchBatch,
  runDeviceSignalMatching,
} from "@/lib/device-research";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request) {
  if (!isAuthorizedCron(request)) return issue("Unauthorized.", 401);
  try {
    const research = await processDeviceResearchBatch(3);
    const matching = await runDeviceSignalMatching(100);
    return Response.json(
      {
        research,
        matching,
        note: "Research values remain candidate-grade and require admin review; signal comparisons never auto-merge or prove identity.",
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return issue("Device catalog research maintenance failed.", 503);
  }
}
