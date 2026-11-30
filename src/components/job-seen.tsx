"use client";

import { useEffect } from "react";
import { markJobViewed } from "@/app/job-view-actions";

/** Marks the job as seen whenever newer content is shown on screen. */
export function JobSeen({ reference, portal, marker }: { reference: string; portal: "customer" | "staff"; marker: string }) {
  useEffect(() => { markJobViewed(reference, portal).catch(() => undefined); }, [reference, portal, marker]);
  return null;
}
