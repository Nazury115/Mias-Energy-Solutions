import { timingSafeEqual } from "node:crypto";
import { sendDailySummaries } from "@/server/job-updates";

export const dynamic = "force-dynamic";

// For a hosting scheduler at launch: POST with "Authorization: Bearer <MIAS_CRON_SECRET>". Inert until the secret is set.
export async function POST(request: Request) {
  const secret = process.env.MIAS_CRON_SECRET;
  const given = Buffer.from(request.headers.get("authorization") ?? ""), expected = Buffer.from(`Bearer ${secret}`);
  if (!secret || given.length !== expected.length || !timingSafeEqual(given, expected)) return new Response(null, { status: 404 });
  return Response.json({ queued: await sendDailySummaries() }, { headers: { "Cache-Control": "no-store" } });
}
