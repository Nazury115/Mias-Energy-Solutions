export type OutgoingEmail = { to: string; replyTo: string | null; subject: string; body: string; idempotencyKey?: string };
export type MailTransport = { name: string; send(email: OutgoingEmail): Promise<void> };

// Development inbox: nothing leaves the computer. The stored notification row is the delivered message,
// readable at /dev/inbox. The hosted site sets MIAS_EMAIL_TRANSPORT=brevo to send real email.
const developmentInbox: MailTransport = { name: "dev-inbox", async send() {} };

// Brevo transactional email API. The sender address must be confirmed in Brevo first.
const brevo: MailTransport = {
  name: "brevo",
  async send(email) {
    const key = process.env.BREVO_API_KEY, from = process.env.MIAS_EMAIL_FROM;
    if (!key || !from) throw new Error("Brevo is not configured: set BREVO_API_KEY and MIAS_EMAIL_FROM.");
    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": key, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        sender: { email: from, name: process.env.MIAS_EMAIL_FROM_NAME ?? "Mias Energy Solutions" },
        to: [{ email: email.to }],
        ...(email.replyTo ? { replyTo: { email: email.replyTo } } : {}),
        subject: email.subject,
        textContent: email.body,
        ...(email.idempotencyKey ? { headers: { "X-Mias-Event": email.idempotencyKey.slice(0, 200) } } : {}),
      }),
      signal: AbortSignal.timeout(15_000),
    });
    // The response body is not logged: it can echo addresses. The outbox records only that delivery failed.
    if (!response.ok) throw new Error(`Brevo rejected the email (status ${response.status}).`);
  },
};

export function getTransport(): MailTransport {
  const choice = process.env.MIAS_EMAIL_TRANSPORT ?? "dev-inbox";
  if (choice === "dev-inbox") return developmentInbox;
  if (choice === "brevo") return brevo;
  throw new Error("Email transport is not set up yet.");
}
