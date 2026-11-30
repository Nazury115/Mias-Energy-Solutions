"use server";

import { markJobSeen } from "@/server/job-updates";
import { requireViewer } from "@/server/session";

/** Records that the signed-in person has seen a job, so "new" markers clear (NOTE-5). Access is rechecked. */
export async function markJobViewed(reference: string, portal: "customer" | "staff") {
  const path = portal === "staff" ? `/staff/jobs/${reference}` : `/account/jobs/${reference}`;
  if (portal === "staff") {
    const viewer = await requireViewer(["staff", "owner"], path);
    await markJobSeen(viewer, String(reference).slice(0, 80), "staff");
  } else {
    const viewer = await requireViewer(["customer", "staff", "owner"], path);
    await markJobSeen({ ...viewer, role: "customer" }, String(reference).slice(0, 80), "customer");
  }
}
