import "server-only";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { loadProjectContent } from "@/content/projects";
import { business, operatingHours, sectors, serviceFamilies } from "@/content/site";
import { inquiryServices } from "@/lib/inquiry";
import { jobStages, type JobStage } from "@/lib/jobs";
import { customerDocumentSummaries } from "@/server/commercial-documents";
import { getDb } from "@/server/db/client";
import { jobEvents, jobs } from "@/server/db/schema";
import { inquiriesForUser } from "@/server/inquiries";
import { jobAccess, listJobs } from "@/server/jobs";
import { whatsNew } from "@/server/job-updates";
import type { Viewer } from "@/server/session";

export const publicAssistantSources = ["business", "services", "projects"] as const;
export const assistantSources = [...publicAssistantSources, "inquiries", "jobs", "progress", "documents", "updates"] as const;
type Source = (typeof assistantSources)[number];
const rowLimit = 8;
const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lusaka", dateStyle: "medium" });
const recent = <T,>(rows: T[]) => ({ rows: rows.slice(0, rowLimit), more: rows.length > rowLimit });

async function progressForJob(viewer: Viewer, reference: string) {
  const matches = await listJobs(viewer, "", "", { reference, limit: rowLimit + 1 });
  if (matches.length === 0) return null;
  if (matches.length > 1) return { chooseJob: recent(matches.map(job => ({ reference: job.reference, scope: job.scope }))) };

  const db = await getDb();
  const [job] = matches;
  const updates = await db.select({ body: sql<string>`left(${jobEvents.body}, 1200)`, date: jobEvents.createdAt })
    .from(jobEvents).innerJoin(jobs, eq(jobEvents.jobId, jobs.id))
    .where(and(jobAccess(viewer), eq(jobs.reference, job.reference), eq(jobEvents.audience, "customer"),
      inArray(jobEvents.kind, ["created", "progress", "update"])))
    .orderBy(desc(jobEvents.createdAt), desc(jobEvents.id)).limit(rowLimit + 1);
  return { ...job, stage: jobStages[job.stage as JobStage], updatedAt: date.format(job.updatedAt),
    recentUpdates: recent(updates.map(update => ({ ...update, date: date.format(update.date) }))) };
}

export async function lookupAssistantContext(viewer: Viewer | null, source: Source, reference: string) {
  const record = reference.toUpperCase();
  if (source === "business") {
    return { ...business, hours: operatingHours?.label ?? null,
      sectors: sectors.map(({ name, response }) => ({ name, services: response })) };
  }
  if (source === "services") {
    return { services: serviceFamilies.filter(family => !record || family.slug.toUpperCase() === record)
      .map(({ title, description, services }) => ({ title, description, services })) };
  }
  if (source === "projects") {
    const { projects } = await loadProjectContent();
    const verified = projects.filter(project => !project.fictional && project.approval && (!record || project.slug.toUpperCase() === record));
    return recent(verified.map(({ slug, title, summary, area, province, outcome }) => ({ slug, title, summary, area, province, outcome })));
  }

  if (viewer?.role !== "customer") return { signInRequired: true };
  switch (source) {
    case "inquiries": {
      const rows = await inquiriesForUser(viewer.id, { reference: record, limit: rowLimit + 1 });
      return recent(rows.map(row => ({ reference: row.reference,
        service: inquiryServices[row.service as keyof typeof inquiryServices], submitted: date.format(row.createdAt) })));
    }
    case "jobs": {
      const rows = await listJobs(viewer, "", "", { reference: record, limit: rowLimit + 1 });
      return recent(rows.map(job => ({ ...job, stage: jobStages[job.stage as JobStage], updatedAt: date.format(job.updatedAt) })));
    }
    case "progress":
      return progressForJob(viewer, record);
    case "updates": {
      const jobsWithNews = await whatsNew(viewer);
      return { jobsWithNewItems: jobsWithNews, nothingNew: jobsWithNews.length === 0 };
    }
    case "documents": {
      const rows = await customerDocumentSummaries(viewer, record, rowLimit + 1);
      return recent(rows.map(row => ({ ...row, currency: "ZMW" })));
    }
  }
}
