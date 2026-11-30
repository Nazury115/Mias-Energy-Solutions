import type { Metadata } from "next";
import { inquiryServices } from "@/lib/inquiry";
import { displayPhone } from "@/lib/inquiry-submission";
import { pageMetadata } from "@/lib/site-metadata";
import { ChangePasswordForm, JobEmailsForm, ProfileForm, SignOutOthersForm } from "@/components/account-forms";
import { OpenAskMias } from "@/components/open-ask-mias";
import { inquiriesForUser } from "@/server/inquiries";
import { jobEmailsOn, newActivityCounts } from "@/server/job-updates";
import { requireViewer } from "@/server/session";
import { listJobs } from "@/server/jobs";
import { jobStages, requestStages } from "@/lib/jobs";
import { signOut } from "./actions";

// Signed-in content must never be pre-rendered at build time (found in production verification, 007).
export const dynamic = "force-dynamic";
export const metadata: Metadata = pageMetadata("My account | Mias Energy Solutions", "Follow your Mias jobs, messages, quotations and invoices.", "/account");
const date = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lusaka", dateStyle: "medium" });

export default async function Account({ searchParams }: { searchParams: Promise<{ notice?: string | string[] }> }) {
  const viewer = await requireViewer(["customer", "staff", "owner"], "/account");
  const { notice } = await searchParams;
  const customer = { ...viewer, role: "customer" as const };
  const [sent, ownJobs, fresh, emailsOn] = await Promise.all([inquiriesForUser(viewer.id), listJobs(customer),
    newActivityCounts(customer, "customer"), jobEmailsOn(viewer.id)]);
  const closed = (stage: string) => stage === "completed" || stage === "cancelled";
  const orderedJobs = [...ownJobs.filter(job => !closed(job.stage)), ...ownJobs.filter(job => closed(job.stage))];
  const accessible = new Set(ownJobs.map(job => job.reference));
  const totalNew = Object.values(fresh).reduce((sum, count) => sum + count, 0);

  const inquiries = (
    <section className="account-card" aria-labelledby="inquiries-heading"><h2 id="inquiries-heading">Your inquiries</h2>
      {sent.length
        ? <div className="table-scroll"><table className="data-table"><thead><tr><th>Reference</th><th>Service</th><th>Sent</th><th>Status</th></tr></thead>
          <tbody>{sent.map(item => {
            const job = item.jobReference && accessible.has(item.jobReference) ? item.jobReference : null;
            return <tr key={item.reference}><td><strong>{item.reference}</strong></td><td>{inquiryServices[item.service as keyof typeof inquiryServices]}</td>
              <td>{date.format(item.createdAt)}</td>
              <td>{item.jobReference ? <>Accepted{job && <> · <a className="inline-link" href={`/account/jobs/${job}`}>View job</a></>}</>
                : requestStages[item.reviewStatus as keyof typeof requestStages] ?? "Received"}</td></tr>;
          })}</tbody></table></div>
        : <p className="muted">None yet. <a className="inline-link" href="/contact">Send an inquiry</a> while signed in and it will appear here.</p>}
      <p className="field-hint">Inquiries sent before you created an account aren’t listed. Mias can link them for you.</p>
    </section>
  );

  return <main id="main-content" className="account-page" tabIndex={-1}><div className="account-shell customer-account">
    <h1>My account</h1>
    <p>Signed in as <strong>{viewer.name}</strong> ({viewer.email}){viewer.phone ? ` · ${displayPhone(viewer.phone)}` : ""}.</p>
    {ownJobs.length > 0 && <p className="account-summary" role="status">{totalNew
      ? <><strong>{totalNew} new {totalNew === 1 ? "item" : "items"}</strong> on your jobs since your last visit.</>
      : "You’re up to date with your jobs."}</p>}
    <div className="account-actions">
      <a className="button" href="/contact">Start a new request</a>
      <OpenAskMias />
      {viewer.role !== "customer" && <a className="button button-light" href="/staff">Company workspace</a>}
    </div>

    {!ownJobs.length && inquiries}
    <section className="account-card" aria-labelledby="jobs-heading"><h2 id="jobs-heading">Your jobs</h2>
      {ownJobs.length ? <ul className="account-jobs">{orderedJobs.map(job =>
        <li key={job.reference}>
          <span className="portal-stage">{jobStages[job.stage as keyof typeof jobStages]}</span>
          {fresh[job.reference] ? <span className="new-count" data-new-count={fresh[job.reference]}>{fresh[job.reference]} new</span> : null}
          <a href={`/account/jobs/${job.reference}`}>{job.scope}</a>
          <p><strong>Next step</strong> {job.nextStep}</p>
          <small>{job.reference} · Updated {date.format(job.updatedAt)}</small>
        </li>
      )}</ul>
        : <p className="muted">No jobs linked yet. After Mias accepts your request, the team can email you an invitation to view your job here.</p>}
    </section>

    {ownJobs.length > 0 && inquiries}
    <section className="account-card" aria-labelledby="emails-heading"><h2 id="emails-heading">Email updates</h2>
      <JobEmailsForm on={emailsOn} />
      <p className="field-hint">Invitations and sign-in emails are always sent.</p>
    </section>
    <details className="account-card portal-profile">
      <summary>Edit contact details</summary>
      <ProfileForm name={viewer.name} phone={viewer.phone ? displayPhone(viewer.phone) : ""} />
    </details>
    {/* A section rather than a collapsed panel, so the result of a password change stays visible. */}
    <section className="account-card" aria-labelledby="security-heading"><h2 id="security-heading" tabIndex={-1}>Password and devices</h2>
      {notice === "password-changed" && <p role="status" className="form-success">Password changed. Any other devices have been signed out.</p>}
      <ChangePasswordForm />
      <h3 className="spaced">Other devices</h3>
      <p className="field-hint">Signed in on a shared or lost phone? Sign it out from here.</p>
      <SignOutOthersForm />
    </section>
    <form action={signOut} className="account-links"><button className="button button-light" type="submit">Sign out</button></form>
  </div></main>;
}
