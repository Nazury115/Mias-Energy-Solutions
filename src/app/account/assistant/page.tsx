import { AssistantForm } from "@/components/assistant-form";
import { assistantConfigured, assistantUnavailable } from "@/server/ai-manager";
import { requireViewer } from "@/server/session";

export const metadata = { title: "Ask Mias | Mias Energy Solutions", robots: { index: false, follow: false } };

export default async function CustomerAssistant() {
  await requireViewer(["customer"], "/account/assistant");
  return <main id="main-content" className="account-page" tabIndex={-1}><div className="account-shell customer-account">
    <p className="account-links"><a href="/account">← My account</a></p>
    <h1>Ask Mias</h1>
    <p>Ask about Mias services, your inquiries, job progress, quotations or invoices.</p>
    <section className="account-card assistant-page-card" aria-label="Customer assistant">
      {assistantConfigured() ? <AssistantForm /> : <div className="assistant-composer"><p role="status">{assistantUnavailable}</p>
        <a className="inline-link" href="/contact">Contact Mias</a></div>}
    </section>
  </div></main>;
}
