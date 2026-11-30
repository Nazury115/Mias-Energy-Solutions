import "server-only";
import { and, desc, eq, gt, inArray } from "drizzle-orm";
import { jobStages, requestStages, type JobStage } from "@/lib/jobs";
import { inquiryServices } from "@/lib/inquiry";
import { newsLabels } from "@/lib/job-updates";
import { documentList } from "@/server/commercial-documents";
import { getDb } from "@/server/db/client";
import { auditLog, jobEvents, jobs } from "@/server/db/schema";
import { searchInquiries } from "@/server/inquiries";
import { newActivityCounts } from "@/server/job-updates";
import { listJobs } from "@/server/jobs";
import type { Viewer } from "@/server/session";

// Spec: Ask Mias for the company workspace (STAFF-AI-1 to STAFF-AI-8).
export const staffAssistantSources = ["business", "services", "projects", "staff-jobs", "staff-activity", "staff-notes", "staff-inquiries", "staff-documents"] as const;
export type StaffSource = (typeof staffAssistantSources)[number];
export const isStaff = (viewer: Viewer | null): viewer is Viewer => viewer?.role === "staff" || viewer?.role === "owner";

const rowLimit = 12;
const day = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lusaka", dateStyle: "medium" });
const when = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lusaka", dateStyle: "medium", timeStyle: "short" });
const clip = (text: string, length: number) => text.length > length ? `${text.slice(0, length - 1)}…` : text;
const recent = <T,>(rows: T[]) => ({ rows: rows.slice(0, rowLimit), more: rows.length > rowLimit });
const stageLabel = (stage: string) => jobStages[stage as JobStage] ?? stage;
const eventLabels: Record<string, string> = { ...newsLabels, created: "Job created", note: "Private staff note", "change-reason": "Private change reason",
  "access-invited": "Customer invited", "access-accepted": "Customer accepted access", "access-revoked": "Customer access revoked", "invitation-cancelled": "Invitation cancelled" };

/** Workspace-wide facts for staff; the caller has already checked that the viewer is staff (lookups recheck through the shared server checks). */
export async function lookupStaffContext(viewer: Viewer, source: StaffSource, reference: string) {
  const record = reference.trim().toUpperCase();
  const db = await getDb();
  switch (source) {
    case "staff-jobs": {
      const [rows, fresh] = await Promise.all([listJobs(viewer, record.startsWith("JOB-") ? "" : reference.trim(), "",
        record.startsWith("JOB-") ? { reference: record, limit: rowLimit + 1 } : { limit: 40 }), newActivityCounts(viewer, "staff")]);
      return recent(rows.map(job => ({ reference: job.reference, scope: clip(job.scope, 300), stage: stageLabel(job.stage), nextStep: job.nextStep,
        updated: day.format(job.updatedAt), newFromCustomer: fresh[job.reference] ?? 0 })));
    }
    case "staff-activity": {
      // Customer-visible activity plus customer messages; private notes come only from staff-notes.
      const since = new Date(Date.now() - 14 * 24 * 3_600_000);
      const rows = await db.select({ reference: jobs.reference, kind: jobEvents.kind, actor: jobEvents.actorName, body: jobEvents.body, at: jobEvents.createdAt })
        .from(jobEvents).innerJoin(jobs, eq(jobs.id, jobEvents.jobId))
        .where(and(eq(jobEvents.audience, "customer"), gt(jobEvents.createdAt, since), record.startsWith("JOB-") ? eq(jobs.reference, record) : undefined))
        .orderBy(desc(jobEvents.createdAt)).limit(30);
      return { period: "last 14 days", ...recent(rows.map(row => ({ job: row.reference, type: eventLabels[row.kind] ?? row.kind, by: row.actor, at: when.format(row.at), text: clip(row.body, 300) }))) };
    }
    case "staff-notes": {
      if (!record.startsWith("JOB-")) return { referenceRequired: "Private notes are read one job at a time. Ask which job." };
      const rows = await db.select({ kind: jobEvents.kind, actor: jobEvents.actorName, body: jobEvents.body, at: jobEvents.createdAt })
        .from(jobEvents).innerJoin(jobs, eq(jobs.id, jobEvents.jobId))
        .where(and(eq(jobs.reference, record), eq(jobEvents.audience, "staff")))
        .orderBy(desc(jobEvents.createdAt)).limit(rowLimit + 1);
      return { privateStaffOnly: true, ...recent(rows.map(row => ({ type: eventLabels[row.kind] ?? row.kind, by: row.actor, at: when.format(row.at), text: clip(row.body, 400) }))) };
    }
    case "staff-inquiries": {
      const rows = await searchInquiries(record.startsWith("MES-") ? record : "", rowLimit + 1);
      const linked = rows.length ? await db.select({ inquiryId: jobs.inquiryId, reference: jobs.reference }).from(jobs)
        .where(inArray(jobs.inquiryId, rows.map(row => row.inquiry.id))) : [];
      return recent(rows.map(({ inquiry }) => ({ reference: inquiry.reference, from: inquiry.name, service: inquiryServices[inquiry.service as keyof typeof inquiryServices] ?? inquiry.service,
        received: day.format(inquiry.createdAt), review: requestStages[inquiry.reviewStatus as keyof typeof requestStages] ?? inquiry.reviewStatus,
        job: linked.find(job => job.inquiryId === inquiry.id)?.reference ?? null, request: clip(inquiry.message, 300) })));
    }
    case "staff-documents": {
      const rows = await documentList(viewer, record.startsWith("JOB-") ? record : undefined);
      return recent(rows.filter(row => !record || record.startsWith("JOB-") || row.reference === record)
        .map(row => ({ reference: row.reference ?? "Unissued draft", kind: row.kind, status: row.status, job: row.jobReference, total: row.total, currency: "ZMW", issued: row.issueDate })));
    }
    default:
      return null;
  }
}

/** Validates a drafted action against current data. Drafts are never saved here (STAFF-AI-3, STAFF-AI-4). */
export type StaffDraft = { action: "customer-update" | "customer-message" | "job-change"; reference: string; body?: string; stage?: string; nextStep?: string; scope?: string; reason?: string };
export async function checkStaffDraft(viewer: Viewer, input: Record<string, unknown>): Promise<{ draft: StaffDraft } | { problem: string }> {
  const text = (name: string, limit: number) => typeof input[name] === "string" && (input[name] as string).trim() ? (input[name] as string).trim().slice(0, limit) : undefined;
  const action = input.action, reference = text("reference", 80)?.toUpperCase();
  if (action !== "customer-update" && action !== "customer-message" && action !== "job-change") return { problem: "Unknown draft type." };
  if (!reference) return { problem: "Ask which job this is for." };
  const [job] = await listJobs(viewer, "", "", { reference, limit: 1 });
  if (!job) return { problem: `No job ${reference} was found.` };
  if (["completed", "cancelled"].includes(job.stage) && action === "job-change") return { problem: "This job is closed and cannot be changed." };
  if (action === "job-change") {
    const stage = text("stage", 40);
    if (stage && !Object.hasOwn(jobStages, stage)) return { problem: `Use one of these stages: ${Object.keys(jobStages).join(", ")}.` };
    const draft: StaffDraft = { action, reference: job.reference, stage, nextStep: text("nextStep", 500), scope: text("scope", 1500), reason: text("reason", 500) };
    if (!draft.stage && !draft.nextStep && !draft.scope) return { problem: "Say what should change: stage, next step or agreed work." };
    return { draft };
  }
  const body = text("body", 2000);
  if (!body) return { problem: "Write the text of the update or message." };
  return { draft: { action, reference: job.reference, body } };
}

export const staffInstructions = `
You are helping Mias staff inside the company workspace, not a customer. Staff see all jobs. Use the staff lookups for summaries: staff-jobs (jobs, stages, next steps and new customer activity), staff-activity (recent customer-visible updates and customer messages), staff-notes (private notes for one named job, only when asked), staff-inquiries and staff-documents. Give references and dates.
When staff ask you to write, post, send, change or update something, never claim it is done. Use draft_action to prepare it: customer-update for a progress update, customer-message for a message to the customer, job-change for a stage, next step or agreed work change (include a short reason). The staff member reviews and saves the draft in the job's own form. Say that the draft is ready to check. Do not draft project stories or quotations yet; say they are not available in Ask Mias yet. Never invent prices, dates, figures or facts that are not in the request or the records.
`;

/** STAFF-AI-7: a save that started from an Ask Mias draft is recorded against the staff member who saved it. */
export async function recordAssistedSave(viewer: Viewer, reference: string, what: string) {
  if (!isStaff(viewer)) return;
  await (await getDb()).insert(auditLog).values({ actorId: viewer.id, action: "assistant.draft-saved", detail: `${reference.trim().toUpperCase().slice(0, 80)}: ${what} (drafted with Ask Mias)` });
}
