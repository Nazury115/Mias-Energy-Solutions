# Ask Mias memory, job updates and account improvements: verification, 29 November 2026

Covers the approved specs [Ask Mias conversation and job updates](../../specs/ask-mias-conversation-and-job-updates.md) and [customer account improvements](../../specs/customer-account-improvements.md). Browser checks ran on isolated development servers (port 3100, fresh `MIAS_DB_DIR` folders in a temporary directory, `MIAS_BUILD_DIR=.next-verification`). The normal `.data/pglite` database was not opened. No real AI provider was called, and email stayed in the local development inbox.

## Tests written first

The new checks were run before the code existed and failed as expected: the missing module, and the old question-only call shape.

- `tests/check-job-updates.mjs` (8 checks, wrapped by `tests/test_job_update_units.py`):
  - standard-style emails, never for private notes
  - customer messages to the company inbox
  - daily summaries held until 18:00 Zambia time, one per job, person and day, with documents still immediate
  - staff-only, validated style changes
  - new-item counts per person and portal, and customer isolation
  - "what's new" data limited to customer-visible items
  - opt-out and revocation
  - stage-change emails
- `tests/check-ai-assistant.mjs` (12 checks):
  - existing checks updated for the new call shape
  - a follow-up sends the earlier question and answer in order, with the newest question last, and the rules say to answer only the newest question
  - saved conversations keep the latest 60 messages per account and clear on request
  - visitor history is accepted only with a valid server signature and is bounded to 6 exchanges and about 6,000 characters
- `tests/test_job_updates.py` (3 browser journeys):
  - the launcher stays off sign-in forms, and the password Show/Hide toggle works
  - end to end:
    - a staff message emails the customer
    - My account shows new counts and the summary
    - viewing the job clears them
    - a customer message emails the company inbox and shows "1 new" on the staff list, cleared by viewing
    - the Daily summary style holds a message until **Send daily summaries now** sends a summary that contains it
    - the customer switches emails off
  - password change: a wrong current password is rejected, a correct change succeeds, and the second browser is signed out

## Results

| Check | Result |
| --- | --- |
| TypeScript | Passed |
| Unit tests (`pytest -m unit`) | 194 passed |
| New browser journeys | 3 passed; Ask Mias launcher check passed |
| Regression browser files: accounts, jobs, conversations, files, documents, Ask Mias, role review, layout/overflow, security headers | 46 of 46 passed after one test-wording fix (below) |
| Production build | Passed (see the Next.js note) |

Defects found and fixed during verification:
- After a successful password change, the new session cookie refreshed the page and the confirmation vanished. Success now returns to My account with a visible "Password changed" notice, in an always-open section.
- `test_sign_out_and_role_boundaries` looked for any button whose name contains "Sign out". My account now also has "Sign out my other devices", so the test matches "Sign out" exactly.
- Browser-test fixes in the new tests: the toggle renames itself to "Hide characters"; the development inbox keeps bodies in a collapsed panel.

## Next.js security notice

The production build stops once, by design, when Next.js detects an AI agent. It reports that **Next.js 16.4.1 is affected by a published security advisory**, then allows the retried build, which passed. Next.js could not fetch which version fixes it. The framework was not upgraded; that needs Henry's approval.

## Not covered

- Ask Mias against a live DeepSeek or OpenAI response; provider behaviour is covered by the mocked checks.
- Saved conversations continuing on a second device in a browser; covered by the database checks.
- Daily summaries sent by an external scheduler; `/api/daily-summaries` stays inert without `MIAS_CRON_SECRET`, and production hosting is part of increment 012.
- Customer files uploaded without sharing in the chat email the company inbox but do not add to the staff "new" count.
- Real email delivery; the company inbox miasenergysolutions@gmail.com is not yet created, and `sent` still means captured locally.
- Full browser suite: only the affected files above were run.
