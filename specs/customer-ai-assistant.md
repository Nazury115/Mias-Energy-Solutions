# Customer AI assistant

Ask Mias is a read-only chat available throughout the site. Visitors can ask about published Mias services, sectors, contact details and verified case studies. Signed-in customers can also ask about their submitted inquiries, granted jobs and progress updates, and issued quotation or invoice summaries. The current job page can supply a reference for questions about that job.

- Use the OpenAI SDK from the server for the selected provider’s Responses API. Apply the same customer access checks as the portal. Match missing and inaccessible references with the same empty result.
- Use approved business information and the customer-visible facts retrieved for the current question. Answer in the customer’s language. Ask one short follow-up when needed and say when the records are insufficient.
- Keep assistant instructions in one editable file and API keys in the backend environment. Explain that the selected AI provider receives questions and relevant records.
- Default to DeepSeek Flash and use only `DEEPSEEK_API_KEY` for it. `DEEPSEEK_MODEL` selects a different DeepSeek model. `MIAS_AI_PROVIDER=openai` selects OpenAI explicitly. OpenAI keeps its GPT‑6.1 Terra default, GPT‑5.4 mini model fallback and `OPENAI_MODEL` override. Each turn stays with its selected provider.
- Show a usable unavailable state when the key is missing or a request fails. Keep typed questions available for retry.
- Show a fixed launcher and a keyboard-accessible chat dialog on desktop and mobile. Keep the account chat page as a direct entry point. Keep the transcript in the page and use only recent customer questions as context for the next request.
- Check the session for every chat message. Visitors and staff have the same public lookup scope. Limit requests per visitor network or customer account and per site process.

## Implementation and test plan

Write tests against the real database queries with the SDK transport mocked. Cover a grounded answer, clarification, unavailable configuration and API failure. Give two customers separate inquiries, jobs and documents. Check what reaches the model for a direct attempt to look up the other customer’s records, and for an existing job contact before and after access is revoked.

Exercise guest requests with the mocked SDK, including a fabricated private lookup. Check the launcher and keyboard behavior on public pages and the job-aware request on a granted job. Verify both providers’ endpoints and credential selection through the mocked SDK transport, including missing and rejected DeepSeek keys. Run the mocked tests, TypeScript checks and the production build before review.
