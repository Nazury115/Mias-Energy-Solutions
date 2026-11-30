import { maybeSendDailySummaries } from "@/server/job-updates";
import { getViewer } from "@/server/session";

export const dynamic = "force-dynamic";

// Lets the (static) header show "Sign in" or the account links without making every page dynamic (STAFF-02).
export async function GET() {
  const viewer = await getViewer();
  // Every page asks for the session, so this is a light, throttled trigger for the evening job summaries.
  maybeSendDailySummaries();
  return Response.json(viewer ? { name: viewer.name, role: viewer.role } : null, { headers: { "Cache-Control": "no-store" } });
}
