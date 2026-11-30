import "server-only";
import { and, asc, desc, eq, gt, inArray, isNull, lte, max, or, sql } from "drizzle-orm";
import { notFound } from "next/navigation";
import { customerNewsKinds, isUpdateStyle, newsLabels } from "@/lib/job-updates";
import { jobStages } from "@/lib/jobs";
import { siteUrl } from "@/lib/site-metadata";
import { getDb } from "@/server/db/client";
import { auditLog, jobContacts, jobEvents, jobViews, jobs, notificationPreferences, notifications, user } from "@/server/db/schema";
import { deliverRows, type Simulation } from "@/server/mail/outbox";
import type { Viewer } from "@/server/session";

// Spec: Ask Mias conversation and job updates (NOTE-1 to NOTE-8).
type Db = Awaited<ReturnType<typeof getDb>>;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
export class UpdateProblem extends Error {}

const staffRoles = ["staff", "owner"];
const summaryKinds = ["message", "update", "progress", "attachment"];
const teamEmail = () => process.env.MIAS_TEAM_EMAIL?.trim() || "miasenergysolutions@gmail.com";
const clip = (text: string, length: number) => text.length > length ? `${text.slice(0, length - 1).trimEnd()}…` : text;
const lusakaParts = (now: Date) => Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lusaka",
  year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(now).map(part => [part.type, part.value]));
const when = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lusaka", dateStyle: "medium", timeStyle: "short" });

// Same grant rule as jobs.ts (kept local to avoid a circular import).
const grantedTo = (userId: unknown) => or(eq(jobs.customerId, sql`${userId}`),
  sql`exists (select 1 from ${jobContacts} where ${jobContacts.jobId} = ${jobs.id} and ${jobContacts.userId} = ${userId})`);
const requireStaff = (viewer: Viewer) => { if (!staffRoles.includes(viewer.role)) notFound(); };

/** Customers who can see the job, have a confirmed active account and have not switched job emails off. */
async function customerRecipients(db: Db | Tx, jobId: string) {
  return db.select({ id: user.id, name: user.name, email: user.email }).from(user)
    .innerJoin(jobs, eq(jobs.id, jobId))
    .leftJoin(notificationPreferences, eq(notificationPreferences.userId, user.id))
    .where(and(eq(user.role, "customer"), eq(user.status, "active"), eq(user.emailVerified, true),
      or(isNull(notificationPreferences.jobEmails), eq(notificationPreferences.jobEmails, true)), grantedTo(user.id)))
    .orderBy(user.email);
}

function customerEmail(name: string, job: { reference: string; scope: string }, lines: string[]) {
  return `Hello ${name},\n\n${lines.join("\n\n")}\n\nView the job: ${siteUrl}/account/jobs/${job.reference}\n\n`
    + "You can switch off job update emails from My account.\nMias Energy Solutions";
}

/**
 * Queues the emails for one job event inside the caller's transaction and returns their ids,
 * which the caller delivers after commit. Private staff events never queue anything.
 */
export async function queueJobActivity(tx: Tx, eventId: string): Promise<string[]> {
  const [row] = await tx.select({ event: jobEvents, job: jobs, actorRole: user.role }).from(jobEvents)
    .innerJoin(jobs, eq(jobs.id, jobEvents.jobId)).leftJoin(user, eq(user.id, jobEvents.actorId)).where(eq(jobEvents.id, eventId));
  if (!row || row.event.audience !== "customer" || !(customerNewsKinds as readonly string[]).includes(row.event.kind)) return [];
  const { event, job } = row, label = newsLabels[event.kind];

  if (!staffRoles.includes(row.actorRole ?? "")) {
    if (!["message", "attachment"].includes(event.kind)) return [];
    const inserted = await tx.insert(notifications).values({ jobId: job.id, kind: "team-job-activity", recipient: teamEmail(), eventKey: `team:${event.id}`,
      subject: `Customer ${event.kind === "message" ? "message" : "file"} on ${job.reference}`,
      body: `${event.actorName} wrote on ${job.reference} (${clip(job.scope, 160)}):\n\n${clip(event.body, 1500)}\n\nOpen the job: ${siteUrl}/staff/jobs/${job.reference}` })
      .onConflictDoNothing().returning({ id: notifications.id });
    return inserted.map(note => note.id);
  }

  if (job.updateStyle === "daily" && event.kind !== "document") return [];
  const recipients = await customerRecipients(tx, job.id);
  if (!recipients.length) return [];
  const inserted = await tx.insert(notifications).values(recipients.map(person => ({ jobId: job.id, kind: "job-update", recipient: person.email,
    eventKey: `job-update:${event.id}:${person.id}`, subject: `Mias update on ${job.reference}: ${label}`,
    body: customerEmail(person.name, job, [`There is a new update on your job ${job.reference} (${clip(job.scope, 160)}).`, `${label}:\n${clip(event.body, 1200)}`]) })))
    .onConflictDoNothing().returning({ id: notifications.id });
  return inserted.map(note => note.id);
}

/** Tells the company inbox about a customer upload that was not shared in the conversation. */
export async function queueCustomerFileNotice(tx: Tx, jobId: string, actorId: string, fileId: string, fileName: string): Promise<string[]> {
  const [actor] = await tx.select({ role: user.role, name: user.name }).from(user).where(eq(user.id, actorId));
  if (!actor || staffRoles.includes(actor.role)) return [];
  const [job] = await tx.select({ reference: jobs.reference }).from(jobs).where(eq(jobs.id, jobId));
  const inserted = await tx.insert(notifications).values({ jobId, kind: "team-job-activity", recipient: teamEmail(), eventKey: `team-file:${fileId}`,
    subject: `Customer file on ${job.reference}`, body: `${actor.name} uploaded ${fileName} to ${job.reference}.\n\nOpen the job: ${siteUrl}/staff/jobs/${job.reference}` })
    .onConflictDoNothing().returning({ id: notifications.id });
  return inserted.map(note => note.id);
}

export const deliverJobNotices = (ids: string[], simulate: Simulation = null) => deliverRows(ids, simulate);

/** Summaries go out from 18:00 Zambia time. */
export const summaryDue = (now: Date) => Number(lusakaParts(now).hour) >= 18;

/** Sends at most one summary per daily-style job, customer and Zambia calendar day. Returns how many were queued. */
export async function sendDailySummaries({ now = new Date(), force = false, simulate = null }: { now?: Date; force?: boolean; simulate?: Simulation } = {}) {
  if (!force && !summaryDue(now)) return 0;
  const db = await getDb(), parts = lusakaParts(now), day = `${parts.year}-${parts.month}-${parts.day}`, ids: string[] = [];
  for (const job of await db.select().from(jobs).where(eq(jobs.updateStyle, "daily"))) {
    for (const person of await customerRecipients(db, job.id)) {
      const [last] = await db.select({ at: max(notifications.createdAt) }).from(notifications)
        .where(and(eq(notifications.jobId, job.id), eq(notifications.recipient, person.email), eq(notifications.kind, "job-digest")));
      const since = last?.at ?? new Date(now.getTime() - 24 * 3_600_000);
      const events = await db.select({ kind: jobEvents.kind, body: jobEvents.body, at: jobEvents.createdAt }).from(jobEvents)
        .innerJoin(user, eq(user.id, jobEvents.actorId))
        .where(and(eq(jobEvents.jobId, job.id), eq(jobEvents.audience, "customer"), inArray(jobEvents.kind, summaryKinds),
          inArray(user.role, staffRoles), gt(jobEvents.createdAt, since), lte(jobEvents.createdAt, now)))
        .orderBy(asc(jobEvents.createdAt)).limit(40);
      if (!events.length) continue;
      const list = events.map(item => `• ${when.format(item.at)} — ${newsLabels[item.kind]}: ${clip(item.body.replace(/\s+/g, " "), 300)}`);
      const [note] = await db.insert(notifications).values({ jobId: job.id, kind: "job-digest", recipient: person.email,
        eventKey: `job-digest:${job.id}:${person.id}:${day}`, subject: `Today on your Mias job ${job.reference}`,
        body: customerEmail(person.name, job, [`Here is today's summary for ${job.reference} (${clip(job.scope, 160)}).`, list.join("\n")]) })
        .onConflictDoNothing().returning({ id: notifications.id });
      if (note) ids.push(note.id);
    }
  }
  await deliverRows(ids, simulate);
  return ids.length;
}

let lastSummaryCheck = 0;
/** Cheap trigger called from regular site traffic; at most one check every 10 minutes per server process. */
export function maybeSendDailySummaries() {
  if (Date.now() - lastSummaryCheck < 10 * 60_000) return;
  lastSummaryCheck = Date.now();
  void sendDailySummaries().catch(() => 0);
}

export async function setUpdateStyle(viewer: Viewer, reference: string, style: string) {
  requireStaff(viewer);
  if (!isUpdateStyle(style)) throw new UpdateProblem("Choose a valid update style.");
  const db = await getDb();
  await db.transaction(async tx => {
    const [job] = await tx.update(jobs).set({ updateStyle: style }).where(eq(jobs.reference, reference.trim().toUpperCase())).returning({ reference: jobs.reference });
    if (!job) notFound();
    await tx.insert(auditLog).values({ actorId: viewer.id, action: "job.update-style", detail: `${job.reference}: ${style}` });
  });
}

export async function jobEmailsOn(userId: string) {
  const [row] = await (await getDb()).select({ on: notificationPreferences.jobEmails }).from(notificationPreferences).where(eq(notificationPreferences.userId, userId));
  return row?.on ?? true;
}

export async function setJobEmails(userId: string, on: boolean) {
  await (await getDb()).insert(notificationPreferences).values({ userId, jobEmails: on })
    .onConflictDoUpdate({ target: notificationPreferences.userId, set: { jobEmails: on, updatedAt: new Date() } });
}

function portalScope(viewer: Viewer, portal: "customer" | "staff") {
  if (portal === "staff") { requireStaff(viewer); return undefined; }
  return grantedTo(viewer.id);
}

export async function markJobSeen(viewer: Viewer, reference: string, portal: "customer" | "staff") {
  const db = await getDb();
  const [job] = await db.select({ id: jobs.id }).from(jobs).where(and(eq(jobs.reference, reference.trim().toUpperCase()), portalScope(viewer, portal)));
  if (!job) notFound();
  await db.insert(jobViews).values({ jobId: job.id, userId: viewer.id })
    .onConflictDoUpdate({ target: [jobViews.jobId, jobViews.userId], set: { seenAt: new Date() } });
}

/** Customer portal: items Mias added since the customer's last visit. Staff portal: customer messages and files since the staff member's last visit. */
function newsFilter(viewer: Viewer, portal: "customer" | "staff") {
  return and(portalScope(viewer, portal), eq(jobEvents.audience, "customer"),
    portal === "customer" ? and(inArray(jobEvents.kind, [...customerNewsKinds]), inArray(user.role, staffRoles))
      : and(inArray(jobEvents.kind, ["message", "attachment"]), eq(user.role, "customer")),
    or(isNull(jobViews.seenAt), gt(jobEvents.createdAt, jobViews.seenAt)));
}

function newsQuery(db: Db, viewer: Viewer, portal: "customer" | "staff") {
  return db.select({ reference: jobs.reference, scope: jobs.scope, stage: jobs.stage, kind: jobEvents.kind, body: jobEvents.body, at: jobEvents.createdAt })
    .from(jobEvents).innerJoin(jobs, eq(jobs.id, jobEvents.jobId)).innerJoin(user, eq(user.id, jobEvents.actorId))
    .leftJoin(jobViews, and(eq(jobViews.jobId, jobs.id), eq(jobViews.userId, viewer.id)))
    .where(newsFilter(viewer, portal));
}

export async function newActivityCounts(viewer: Viewer, portal: "customer" | "staff"): Promise<Record<string, number>> {
  const db = await getDb();
  const rows = await db.select({ reference: jobs.reference, count: sql<number>`count(*)::int` })
    .from(jobEvents).innerJoin(jobs, eq(jobs.id, jobEvents.jobId)).innerJoin(user, eq(user.id, jobEvents.actorId))
    .leftJoin(jobViews, and(eq(jobViews.jobId, jobs.id), eq(jobViews.userId, viewer.id)))
    .where(newsFilter(viewer, portal)).groupBy(jobs.reference);
  return Object.fromEntries(rows.map(row => [row.reference, row.count]));
}

/** What changed on the customer's jobs since their last visit, for Ask Mias (customer-visible items only). */
export async function whatsNew(viewer: Viewer) {
  if (viewer.role !== "customer") return [];
  const rows = await newsQuery(await getDb(), viewer, "customer").orderBy(desc(jobEvents.createdAt)).limit(40);
  const byJob = new Map<string, { reference: string; scope: string; stage: string; newItems: { type: string; date: string; text: string }[] }>();
  for (const row of rows) {
    const entry = byJob.get(row.reference) ?? { reference: row.reference, scope: clip(row.scope, 200), stage: jobStages[row.stage as keyof typeof jobStages] ?? row.stage, newItems: [] };
    if (entry.newItems.length < 5) entry.newItems.push({ type: newsLabels[row.kind], date: when.format(row.at), text: clip(row.body, 300) });
    byJob.set(row.reference, entry);
  }
  return Array.from(byJob.values()).slice(0, 8);
}
