# Ask Mias verification — 29 November 2026

Henry asked for the uncommitted [customer AI assistant](../../specs/customer-ai-assistant.md) to be verified, recorded and committed. The spec file does not record a dated approval; this record covers verification only.

All checks used synthetic data. Browser checks ran against an isolated development server on port 3100 with its own `MIAS_DB_DIR`, and `MIAS_BUILD_DIR=.next-verification`. The normal `.data/pglite` database was not opened. No real AI provider was called; provider behavior was exercised through a mocked SDK transport.

## Results

| Check | Result |
| --- | --- |
| TypeScript (`tsc --noEmit`) | Passed |
| Optimized production build (`next build --webpack`) | Passed |
| Assistant checks (`pnpm test:assistant`, mocked transport, in-memory database) | 10 of 10 passed |
| Unit tests (`pytest -m unit`) | 193 passed |
| Ask Mias browser check (`tests/test_ask_mias.py`) | Passed |
| Full browser suite | 125 of 126 passed across the runs below; the remaining failure also fails on the committed baseline |

The assistant checks cover a grounded answer in the customer's language, a clarifying follow-up, missing configuration and provider errors, the OpenAI model fallback and `OPENAI_MODEL` override, DeepSeek as default with missing and rejected keys, and rate limits. Guests, Staff and Owners receive only public facts. One customer's direct reference to another customer's inquiry, job or document returns the same empty result as a missing record.

The browser check opens the launcher on Home, Services and Contact at 320 px, confirms the dialog fits the viewport, closes it with Escape and confirms focus returns to the launcher.

## Full browser suite

The first full run passed 119 of 126 browser checks. All seven failures were 30-second page-load or screenshot timeouts, not assertion failures, and occurred in the last files of a 48-minute run. The development server had grown to about 8.5 GB of memory by then.

- After a server restart, three of the seven passed.
- Stopping the server mid-write corrupted the reused verification database (`could not open file "base/5/6104"`). It was replaced with a fresh one.
- On a fresh database, the publishing draft review check passed. The document-submission check passed all functional steps and timed out on its final screenshot, then passed on the next run.
- The remaining two were compared against commit `eeae10a` (without the assistant) on its own server and fresh database. Both failed there in the same way: the mobile-preview check never reaches network idle on `/dev/mobile`, and the project check's final screenshot hangs. The project check later passed on the working copy.

`test_live_mobile_preview_validates_frame_and_keeps_login_protection` therefore fails with and without the assistant, and is not caused by this change. The final-screenshot timeouts are intermittent in this environment.

## Code review

Reviewed `src/server/assistant-context.ts`, `src/app/assistant-actions.ts`, the launcher and chat components, and the shared query changes in `inquiries.ts`, `jobs.ts` and `commercial-documents.ts`.

- Private sources (inquiries, jobs, progress, documents) are used only when the session viewer is a customer. The chat input and job reference never grant access.
- Inquiries filter by the viewer's user id. Jobs, progress and documents use the shared `jobAccess` filter in SQL. Customers see only issued documents.
- Progress lookups select only `audience = "customer"` events, so private staff notes do not reach the provider.
- Shared query changes add an optional reference and row limit, and move the existing customer document visibility rule into one helper without changing it.
- The launcher mounts the chat form only when opened and sends no requests until a question is submitted.

## Not covered

- No browser test asks a job-specific question from a job page; job-aware lookups are covered only by the mocked checks.
- No live DeepSeek or OpenAI response was tested.

## Environment notes

This copy is at `C:\Users\nazur\Documents\PROJECTS\AI Projects`; its `ddrive` remote had no newer commits. Node from `C:\Program Files\nodejs` (v26.13.1) was used because the bundled Node path in AGENTS.md is absent. The project `.venv` points at a missing interpreter, so the pinned `requirements-test.txt` was installed into a temporary Python 3.14 environment. `next-env.d.ts` was restored after the verification server rewrote its type-import paths.
