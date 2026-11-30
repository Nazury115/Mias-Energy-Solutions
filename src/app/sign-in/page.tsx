import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { safeNextPath } from "@/lib/accounts";
import { pageMetadata } from "@/lib/site-metadata";
import { SignInForm } from "@/components/account-forms";
import { accountsReady } from "@/server/auth";
import { getViewer } from "@/server/session";

export const metadata: Metadata = pageMetadata("Sign in | Mias Energy Solutions", "Sign in to follow your Mias jobs, message the team and download quotations and invoices.", "/sign-in");

export default async function SignIn({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const { next } = await searchParams;
  const viewer = await getViewer();
  if (viewer) redirect(viewer.role === "customer" ? "/account" : "/staff");
  return <main id="main-content" className="account-page" tabIndex={-1}><div className="account-shell">
    <p className="eyebrow">YOUR ACCOUNT</p><h1>Sign in</h1>
    <p>Follow your job’s progress, message Mias, and download your quotations, invoices and files. The Mias team signs in here too.</p>
    <div className="account-card">{accountsReady() ? <SignInForm next={safeNextPath(typeof next === "string" ? next : "") ?? ""} /> : <p>Accounts aren’t switched on for this version of the site.</p>}</div>
  </div></main>;
}
