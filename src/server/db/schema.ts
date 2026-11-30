import { boolean, customType, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";
import type { PublicationDraft } from "@/lib/publishing";
import type { DocumentDraft, DocumentSnapshot, DocumentTemplate } from "@/lib/commercial-documents";
import type { SavedLoadSummary } from "@/lib/saved-load-summary";

// Better Auth tables (spec 007). Column names follow Better Auth's model; role/phone/status are our additions.
export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  role: text("role").notNull().default("customer"),
  phone: text("phone"),
  status: text("status").notNull().default("active"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  token: text("token").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
}, table => [index("session_user_idx").on(table.userId)]);

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, table => [index("account_user_idx").on(table.userId)]);

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, table => [index("verification_identifier_idx").on(table.identifier)]);

// Staff/Owner invitations; only a SHA-256 hash of the emailed token is stored (INV-01, SEC-02).
export const invitations = pgTable("invitations", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull(),
  name: text("name").notNull(),
  role: text("role").notNull(),
  tokenHash: text("token_hash").notNull().unique(),
  invitedBy: text("invited_by").references(() => user.id, { onDelete: "set null" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  acceptedAt: timestamp("accepted_at", { withTimezone: true }),
  cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Failed sign-ins and reset/confirmation requests, for lockout and limits (AUTH-03). Keys are an account or a hashed network.
export const authAttempts = pgTable("auth_attempts", {
  id: uuid("id").primaryKey().defaultRandom(),
  kind: text("kind").notNull(),
  key: text("key").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, table => [index("auth_attempts_lookup_idx").on(table.kind, table.key, table.createdAt)]);

// Who changed which account or invitation, and when (INV-03).
export const auditLog = pgTable("audit_log", {
  id: uuid("id").primaryKey().defaultRandom(),
  actorId: text("actor_id").references(() => user.id, { onDelete: "set null" }),
  action: text("action").notNull(),
  targetUserId: text("target_user_id").references(() => user.id, { onDelete: "set null" }),
  detail: text("detail").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Inquiries from the contact form. Increment 008 will link these to customer accounts and jobs.
export const inquiries = pgTable("inquiries", {
  id: uuid("id").primaryKey().defaultRandom(),
  reference: text("reference").notNull().unique(),
  idempotencyKey: text("idempotency_key").notNull().unique(),
  name: text("name").notNull(),
  phone: text("phone"),
  email: text("email"),
  preferredReply: text("preferred_reply").notNull(),
  service: text("service").notNull(),
  area: text("area"),
  message: text("message").notNull(),
  sourcePath: text("source_path"),
  solarPlan: jsonb("solar_plan").$type<SavedLoadSummary>(),
  networkHash: text("network_hash").notNull(),
  userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
  reviewStatus: text("review_status").notNull().default("received"),
  reviewReason: text("review_reason"),
  version: integer("version").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, table => [
  index("inquiries_network_created_idx").on(table.networkHash, table.createdAt),
  index("inquiries_phone_idx").on(table.phone),
  index("inquiries_email_idx").on(table.email),
]);

// One outbox row per event/channel, including company, account and customer notifications.
// Pending/failed rows are claimed as sending; sent currently means captured locally.
export const notifications = pgTable("notifications", {
  id: uuid("id").primaryKey().defaultRandom(),
  inquiryId: uuid("inquiry_id").references(() => inquiries.id, { onDelete: "cascade" }),
  kind: text("kind").notNull().default("inquiry"),
  channel: text("channel").notNull().default("email"),
  eventKey: text("event_key").unique(),
  jobId: uuid("job_id").references(() => jobs.id, { onDelete: "cascade" }),
  recipient: text("recipient").notNull(),
  replyTo: text("reply_to"),
  subject: text("subject").notNull(),
  body: text("body").notNull(),
  status: text("status").notNull().default("pending"),
  attempts: integer("attempts").notNull().default(0),
  lastError: text("last_error"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  sentAt: timestamp("sent_at", { withTimezone: true }),
}, table => [index("notifications_status_idx").on(table.status, table.attempts)]);

// A conversion creates exactly one job. Retain the inquiry while the job exists.
export const jobs = pgTable("jobs", {
  id: uuid("id").primaryKey().defaultRandom(),
  reference: text("reference").notNull().unique(),
  inquiryId: uuid("inquiry_id").notNull().unique().references(() => inquiries.id, { onDelete: "restrict" }),
  scope: text("scope").notNull(),
  nextStep: text("next_step").notNull(),
  stage: text("stage").notNull().default("assessment"),
  assigneeId: text("assignee_id").notNull().references(() => user.id, { onDelete: "restrict" }),
  customerId: text("customer_id").references(() => user.id, { onDelete: "set null" }),
  company: text("company"),
  // standard: email customers about each update; daily: one summary a day (documents still immediate).
  updateStyle: text("update_style").notNull().default("standard"),
  version: integer("version").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, table => [index("jobs_customer_idx").on(table.customerId)]);

// Existing individual grants stay in jobs.customer_id. New grants are per contact and job.
export const jobContacts = pgTable("job_contacts", {
  jobId: uuid("job_id").notNull().references(() => jobs.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
}, table => [primaryKey({ columns: [table.jobId, table.userId] }), index("job_contacts_user_idx").on(table.userId)]);

const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });
export const jobFiles = pgTable("job_files", {
  id: uuid("id").primaryKey().defaultRandom(),
  jobId: uuid("job_id").notNull().references(() => jobs.id, { onDelete: "cascade" }),
  submission: text("submission").notNull().unique(),
  name: text("name").notNull(),
  mime: text("mime").notNull(),
  size: integer("size").notNull(),
  uploader: text("uploader").notNull(),
  bytes: bytea("bytes").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, table => [index("job_files_job_idx").on(table.jobId)]);

// Queries for customer pages select only customer-visible rows, never private note payloads.
export const jobEvents = pgTable("job_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  jobId: uuid("job_id").notNull().references(() => jobs.id, { onDelete: "cascade" }),
  actorId: text("actor_id").references(() => user.id, { onDelete: "set null" }),
  attachmentId: uuid("attachment_id").references(() => jobFiles.id, { onDelete: "set null" }),
  actorName: text("actor_name").notNull(),
  audience: text("audience").notNull(),
  kind: text("kind").notNull(),
  body: text("body").notNull(),
  eventKey: text("event_key").unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, table => [index("job_events_job_idx").on(table.jobId, table.createdAt)]);

// Absence of a row means no view has been recorded, including for older messages.
export const messageReads = pgTable("job_message_reads", {
  eventId: uuid("event_id").notNull().references(() => jobEvents.id, { onDelete: "cascade" }),
  readerId: text("reader_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  readerName: text("reader_name").notNull(),
  readAt: timestamp("read_at", { withTimezone: true }).notNull().defaultNow(),
}, table => [primaryKey({ columns: [table.eventId, table.readerId] })]);

export const customerInvitations = pgTable("customer_invitations", {
  id: uuid("id").primaryKey().defaultRandom(),
  jobId: uuid("job_id").notNull().references(() => jobs.id, { onDelete: "cascade" }),
  email: text("email").notNull(), name: text("name").notNull(),
  tokenHash: text("token_hash").notNull().unique(),
  invitedBy: text("invited_by").notNull().references(() => user.id, { onDelete: "restrict" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  acceptedAt: timestamp("accepted_at", { withTimezone: true }),
  cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const publications = pgTable("publications", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  kind: text("kind").notNull(),
  sourceSlug: text("source_slug").unique(),
  repositoryHero: jsonb("repository_hero").$type<{src:string;alt:string}>(),
  repositoryHidden: boolean("repository_hidden").notNull().default(false),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  sample: boolean("sample").notNull(),
  draft: jsonb("draft").$type<PublicationDraft>().notNull(),
  published: jsonb("published").$type<PublicationDraft>(),
  approvedBy: text("approved_by"),
  approvedAt: timestamp("approved_at", { withTimezone: true }),
  version: integer("version").notNull().default(1),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// The private inventory holds provenance/permission evidence, never the public image response.
export const publicationImages = pgTable("publication_images", {
  id: uuid("id").primaryKey().defaultRandom(),
  publicationId: uuid("publication_id").notNull().references(() => publications.id, { onDelete: "cascade" }),
  alt: text("alt").notNull(),
  source: text("source").notNull(),
  permission: text("permission").notNull(),
  bytes: bytea("bytes").notNull(),
  uploadedBy: text("uploaded_by").notNull().references(() => user.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const documentSettings = pgTable("document_settings", {
  id: text("id").primaryKey(),
  data: jsonb("data").$type<DocumentTemplate>().notNull(),
  version: integer("version").notNull().default(1),
  approvedBy: text("approved_by").notNull(),
});
export const documentCounters = pgTable("document_counters", {
  kind: text("kind").primaryKey(),
  nextNumber: integer("next_number").notNull().default(1),
});
export const commercialDocuments = pgTable("commercial_documents", {
  id: uuid("id").primaryKey().defaultRandom(),
  jobId: uuid("job_id").notNull().references(() => jobs.id, { onDelete: "restrict" }),
  kind: text("kind").notNull(),
  status: text("status").notNull().default("draft"),
  draft: jsonb("draft").$type<DocumentDraft>().notNull(),
  snapshot: jsonb("snapshot").$type<DocumentSnapshot>(),
  reviewSnapshot: jsonb("review_snapshot").$type<DocumentSnapshot>(),
  reviewReason: text("review_reason"),
  submittedAt: timestamp("submitted_at", { withTimezone: true }),
  submittedBy: text("submitted_by"),
  reference: text("reference").unique(),
  revisionOf: uuid("revision_of"),
  pdf: bytea("pdf"),
  xlsx: bytea("xlsx"),
  version: integer("version").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, table => [index("commercial_documents_job_idx").on(table.jobId)]);

// When each person last opened a job, so both portals can show what is new since then.
export const jobViews = pgTable("job_views", {
  jobId: uuid("job_id").notNull().references(() => jobs.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  seenAt: timestamp("seen_at", { withTimezone: true }).notNull().defaultNow(),
}, table => [primaryKey({ columns: [table.jobId, table.userId] })]);

// Absence of a row means job update emails are on.
export const notificationPreferences = pgTable("notification_preferences", {
  userId: text("user_id").primaryKey().references(() => user.id, { onDelete: "cascade" }),
  jobEmails: boolean("job_emails").notNull().default(true),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// Ask Mias conversations saved to a signed-in account (latest 60 messages); deleted with the account.
export const assistantMessages = pgTable("assistant_messages", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  role: text("role").notNull(),
  body: text("body").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, table => [index("assistant_messages_user_idx").on(table.userId, table.createdAt)]);
