import { timingSafeEqual } from "node:crypto";
import { sendDailySummaries } from "@/server/job-updates";

export const dynamic = "force-dynamic";

// Vercel Cron calls GET with "Authorization: Bearer <CRON_SECRET>"; other schedulers can POST with MIAS_CRON_SECRET.
// Inert (404) until one of the secrets is set.
function authorized(request: Request) {
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  return [process.env.CRON_SECRET, process.env.MIAS_CRON_SECRET].some(secret => {
    if (!secret) return false;
    const expected = Buffer.from(`Bearer ${secret}`);
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
}

async function run(request: Request) {
  if (!authorized(request)) return new Response(null, { status: 404 });
  return Response.json({ queued: await sendDailySummaries() }, { headers: { "Cache-Control": "no-store" } });
}

export const GET = run;
export const POST = run;
