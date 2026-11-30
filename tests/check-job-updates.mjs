import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { randomUUID } from "node:crypto";
import { test, before, after } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";

// Resolve Next's TypeScript aliases for the Node test process (same hooks as check-ai-assistant.mjs).
const src = new URL("../src/", import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "server-only") return next("data:text/javascript,", context);
    if (specifier === "next/navigation" || specifier === "next/headers") return next(`${specifier}.js`, context);
    if (specifier.startsWith("@/")) return next(new URL(`${specifier.slice(2)}.ts`, src).href, context);
    if (specifier.startsWith(".") && context.parentURL?.startsWith(src.href)) {
      const candidate = new URL(`${specifier}.ts`, context.parentURL);
      if (existsSync(candidate)) return next(candidate.href, context);
    }
    return next(specifier, context);
  },
});

process.env.MIAS_TEAM_EMAIL = "team@example.test";
const schema = await import("../src/server/db/schema.ts");
const { addJobMessage, updateJob } = await import("../src/server/jobs.ts");
const updates = await import("../src/server/job-updates.ts");

const person = (id, role, email) => ({ id, role, name: id, email, phone: null, emailVerified: true });
const owner = person("owner", "owner", "owner@example.test");
const alice = person("alice", "customer", "alice@example.test");
const carol = person("carol", "customer", "carol@example.test");
const bob = person("bob", "customer", "bob@example.test");
const viewer = ({ id, role, name, email }) => ({ id, role, name, email, phone: null });
const database = await PGlite.create();
const db = drizzle({ client: database, schema });
const jobIds = {};

before(async () => {
  await migrate(db, { migrationsFolder: "drizzle" });
  globalThis.miasDatabase = Promise.resolve(db);
  await db.insert(schema.user).values([owner, alice, carol, bob]);
  for (const label of ["ALPHA", "BRAVO"]) {
    const [inquiry] = await db.insert(schema.inquiries).values({ reference: `MES-26-${label}`, idempotencyKey: label, name: label,
      email: `${label}@example.test`, preferredReply: "email", service: "water", message: "Help", networkHash: "test" }).returning({ id: schema.inquiries.id });
    const [job] = await db.insert(schema.jobs).values({ reference: `JOB-26-${label}`, inquiryId: inquiry.id, scope: `${label} pump repair`,
      nextStep: "Visit", assigneeId: owner.id, customerId: label === "BRAVO" ? bob.id : null }).returning({ id: schema.jobs.id });
    jobIds[label] = job.id;
  }
  await db.insert(schema.jobContacts).values([{ jobId: jobIds.ALPHA, userId: alice.id }, { jobId: jobIds.ALPHA, userId: carol.id }]);
  await updates.setJobEmails(carol.id, false);
});

after(async () => database.close());

const notes = async kind => db.select().from(schema.notifications).where(eq(schema.notifications.kind, kind));
const clearNotes = () => db.delete(schema.notifications);
const post = (who, body, kind = "update", reference = "JOB-26-ALPHA") => addJobMessage(viewer(who), reference, body, kind, randomUUID());

test("standard jobs email each linked customer who wants updates, never for private notes", async () => {
  await clearNotes();
  await post(owner, "PRIVATE-NOTE-SENTINEL", "note");
  assert.equal((await db.select().from(schema.notifications)).length, 0);

  await post(owner, "The pump parts have arrived.");
  const sent = await notes("job-update");
  assert.deepEqual(sent.map(note => note.recipient), ["alice@example.test"]);
  assert.equal(sent[0].status, "sent");
  assert.match(sent[0].subject, /JOB-26-ALPHA/);
  assert.match(sent[0].body, /pump parts have arrived/);
  assert.match(sent[0].body, /\/account\/jobs\/JOB-26-ALPHA/);
  assert.doesNotMatch(JSON.stringify(await db.select().from(schema.notifications)), /PRIVATE-NOTE-SENTINEL|bob@example/);
});

test("a customer message emails the company inbox, not other customers", async () => {
  await clearNotes();
  await post({ ...alice, role: "customer" }, "Can you come on Friday?", "message");
  const team = await notes("team-job-activity");
  assert.equal(team.length, 1);
  assert.equal(team[0].recipient, "team@example.test");
  assert.match(team[0].body, /Can you come on Friday\?/);
  assert.match(team[0].body, /\/staff\/jobs\/JOB-26-ALPHA/);
  assert.equal((await notes("job-update")).length, 0);
});

test("daily-summary jobs hold routine updates for one evening email but send documents straight away", async () => {
  await clearNotes();
  await updates.setUpdateStyle(viewer(owner), "JOB-26-ALPHA", "daily");
  await post(owner, "Trenching finished today.");
  assert.equal((await notes("job-update")).length, 0);

  const [event] = await db.insert(schema.jobEvents).values({ jobId: jobIds.ALPHA, actorId: owner.id, actorName: owner.name,
    audience: "customer", kind: "document", body: "Quotation TEST-Q-2026-000001 issued" }).returning({ id: schema.jobEvents.id });
  await updates.deliverJobNotices(await db.transaction(tx => updates.queueJobActivity(tx, event.id)));
  const immediate = await notes("job-update");
  assert.equal(immediate.length, 1);
  assert.match(immediate[0].body, /TEST-Q-2026-000001/);

  const afternoon = new Date();
  afternoon.setUTCHours(15, 0, 0, 0); // 17:00 in Lusaka
  assert.equal(updates.summaryDue(afternoon), false);
  assert.equal(updates.summaryDue(new Date(afternoon.getTime() + 90 * 60_000)), true); // 18:30 in Lusaka
  const evening = new Date(Date.now() + 60_000);
  assert.equal(await updates.sendDailySummaries({ now: evening, force: true }), 1);
  assert.equal(await updates.sendDailySummaries({ now: evening, force: true }), 0, "one summary per job, person and day");
  const [summary] = await notes("job-digest");
  assert.equal(summary.recipient, "alice@example.test");
  assert.match(summary.body, /Trenching finished today/);
  assert.doesNotMatch(summary.body, /PRIVATE-NOTE-SENTINEL/);
  await updates.setUpdateStyle(viewer(owner), "JOB-26-ALPHA", "standard");
});

test("only staff can choose the update style, and only from the known styles", async () => {
  await assert.rejects(updates.setUpdateStyle(viewer(alice), "JOB-26-ALPHA", "daily"));
  await assert.rejects(updates.setUpdateStyle(viewer(owner), "JOB-26-ALPHA", "hourly"));
});

test("new-item counts follow each person's last visit and stay within their own jobs", async () => {
  const before = await updates.newActivityCounts(viewer(alice), "customer");
  assert.ok(before["JOB-26-ALPHA"] > 0);
  assert.equal(before["JOB-26-BRAVO"], undefined);
  await updates.markJobSeen(viewer(alice), "JOB-26-ALPHA", "customer");
  assert.equal((await updates.newActivityCounts(viewer(alice), "customer"))["JOB-26-ALPHA"] ?? 0, 0);
  await post(owner, "Next visit on Monday.");
  assert.equal((await updates.newActivityCounts(viewer(alice), "customer"))["JOB-26-ALPHA"], 1);
  await assert.rejects(updates.markJobSeen(viewer(bob), "JOB-26-ALPHA", "customer"));

  await updates.markJobSeen(viewer(owner), "JOB-26-ALPHA", "staff");
  assert.equal((await updates.newActivityCounts(viewer(owner), "staff"))["JOB-26-ALPHA"] ?? 0, 0);
  await post({ ...alice, role: "customer" }, "Monday works.", "message");
  assert.equal((await updates.newActivityCounts(viewer(owner), "staff"))["JOB-26-ALPHA"], 1);
});

test("what's new for Ask Mias lists customer-visible items only", async () => {
  const news = JSON.stringify(await updates.whatsNew(viewer(alice)));
  assert.match(news, /JOB-26-ALPHA/);
  assert.doesNotMatch(news, /PRIVATE-NOTE-SENTINEL|BRAVO/);
  assert.equal((await updates.whatsNew(viewer(owner))).length, 0);
});

test("switching emails off and revoking access both stop further emails", async () => {
  await clearNotes();
  await updates.setJobEmails(alice.id, false);
  await post(owner, "Muted update.");
  assert.equal((await notes("job-update")).length, 0);
  await updates.setJobEmails(alice.id, true);
  assert.equal(await updates.jobEmailsOn(alice.id), true);

  await db.delete(schema.jobContacts).where(and(eq(schema.jobContacts.jobId, jobIds.ALPHA), eq(schema.jobContacts.userId, alice.id)));
  await post(owner, "After revocation.");
  assert.equal((await notes("job-update")).length, 0);
});

test("stage changes on standard jobs email the customer with the new stage", async () => {
  await clearNotes();
  const [job] = await db.select().from(schema.jobs).where(eq(schema.jobs.id, jobIds.BRAVO));
  await updateJob(viewer(owner), "JOB-26-BRAVO", { scope: job.scope, nextStep: "Install the new pump", assigneeId: owner.id,
    reason: "Quotation accepted", expectedVersion: String(job.version), stage: "scheduled" });
  const [sent] = await notes("job-update");
  assert.equal(sent.recipient, "bob@example.test");
  assert.match(sent.body, /Install the new pump/);
});
