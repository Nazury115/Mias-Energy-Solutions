# Ask Mias for the company workspace

Status: **Approved by Henry, 30 November 2026,** with the recommended order (summaries, updates and messages, job changes, project stories, quotations) and staff conversations saved to the account.

Builds on: [customer AI assistant](customer-ai-assistant.md), [Ask Mias conversation and job updates](ask-mias-conversation-and-job-updates.md), [008 jobs](008-requests-jobs-and-progress.md), [009 staff publishing](009-staff-publishing.md), [010 quotations and invoices](010-quotations-and-invoices.md).

## Why

Israel runs Mias alone. Inside the company workspace, Ask Mias should save him typing and catch him up quickly. For example:
- "What happened on my jobs this week?"
- "Draft an update for JOB-26-… saying the pump arrives Thursday."
- "Start a project story for the Gwembe job."

Today, staff and the Owner get only the public assistant.

## Principles

- **The assistant drafts; a person saves.** Every change appears as a filled-in, editable form, with the same fields, checks and buttons the workspace already uses. Nothing is saved, sent to a customer or published until Israel presses the normal save button. This keeps the existing rules intact: version checks, private notes, Owner-only publishing and document approval.
- **Same access as the person asking.** Lookups use the staff member's session and the existing server checks. The assistant can never issue a quotation or invoice, publish a project, change access or delete anything.
- **Private stays private.** Staff conversations are saved to the staff account, as for customers, and are never shown in the customer portal. Staff notes can be read by the assistant only when a staff member asks.

## Requirements

| ID | Requirement |
| --- | --- |
| STAFF-AI-1 | In the company workspace, Ask Mias opens in **staff mode**, labelled as such. Customer and visitor behaviour is unchanged. |
| STAFF-AI-2 | **Summaries:** answer questions about inquiries, jobs, stages, recent messages, customer activity since the staff member's last visit, files, and draft or issued documents, across all jobs, with references and dates. |
| STAFF-AI-3 | **Draft a customer update or message** for a named job. It opens the job's existing update form pre-filled for review. |
| STAFF-AI-4 | **Draft a job change**: stage, next step or agreed work. It opens the existing Manage job form pre-filled; a reason is still required, and the version check still applies. |
| STAFF-AI-5 | **Draft a project story** from a completed job and its customer-visible facts. It opens a new draft in staff publishing; it never invents figures, customers or outcomes, and leaves unknown fields empty. Publishing stays Owner-only. |
| STAFF-AI-6 | **Draft a quotation**: line items only when they are stated in the request. Prices are never guessed. It opens the existing draft editor. |
| STAFF-AI-7 | Every draft shows "Drafted by Ask Mias — check before saving". The audit log records saves as the staff member, with "drafted with Ask Mias". |
| STAFF-AI-8 | Rate limits and provider settings follow the customer assistant. The privacy page names staff use. |

## Implementation and test plan

Tests come first:
- **Lookup scope:** staff can read across jobs; customers still cannot.
- **Draft tools:** they return form values only and never write to the database.
- **Forms:** each pre-filled form saves through its existing action and checks.
- **Isolation:** a customer session cannot reach staff tools, even by a crafted request.

Browser journeys, with the provider mocked:
- "summarise this week" lists the right jobs
- a drafted update appears in the form, and nothing is saved until Save is pressed

## Decisions for Henry

1. Which actions first? Recommended order: summaries, updates and messages, job changes, project stories, quotations.
2. Should staff conversations be saved to the account (recommended), or kept per tab?
