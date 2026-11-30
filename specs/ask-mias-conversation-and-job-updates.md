# Ask Mias conversation memory and job update notifications

Status: **Approved by Henry, 29 November 2026,** with the decisions recorded at the end. Henry also asked for a better Ask Mias icon.

Builds on: [customer AI assistant](customer-ai-assistant.md), [008 requests, jobs and progress](008-requests-jobs-and-progress.md), [008 job conversations](008-job-conversations.md).

## Problem

### Ask Mias forgets its own answers

Henry reported that each reply repeated text from earlier in the chat and that follow-ups felt like a fresh conversation. The code explains both:

- `assistant-form.tsx` sends only the last four **questions**. `ai-manager.ts` passes them to the model as separate user messages, without Ask Mias's earlier answers. The model sees several unanswered questions in a row, so it often answers all of them again. It also cannot see what it already said, so "and how long will that take?" has nothing to refer to.
- The chat lives inside the dialog. Closing the dialog, or moving to another page (which closes it), discards the conversation.

### Nobody is told when a job changes

Email goes out only for an inquiry receipt, request acceptance and a portal invitation. A customer is not told about a progress update, a staff message or a newly issued quotation or invoice, and staff are not told when a customer writes on a job. Neither the account page nor the staff job list shows what is new.

## Requirements

### Conversation memory (ASK-M)

| ID | Requirement |
| --- | --- |
| ASK-M1 | Each request sends the recent conversation in order, with each earlier question **and** its answer, and the new question last. The rules tell the model to answer only the newest question and to use earlier turns for context. |
| ASK-M2 | For signed-in people, the server reads earlier turns from the saved conversation and ignores any history the browser sends. For visitors, earlier answers are signed by the server when created; the server drops any whose signature does not match, so nobody can plant words in Ask Mias's mouth. |
| ASK-M3 | Context is bounded: at most the last 6 exchanges and about 6,000 characters. Older turns stay visible on screen but are not sent. |
| ASK-M4 | A signed-in person's conversation is saved to their account and continues on any device after sign-in. The latest 60 messages are kept, and **New conversation** deletes the saved conversation. The privacy page says so. |
| ASK-M5 | A visitor's conversation is kept only in that browser tab's session storage. It survives closing the dialog and moving between pages, and is cleared on sign-in, on sign-out and by **New conversation**. A signed-in conversation is never shown after sign-out, so private answers do not reach the next person on a shared phone. |
| ASK-M6 | Private facts are still looked up fresh for every question, using the current session's access. An earlier answer never grants access to a record. |
| ASK-M7 | Only one **Ask Mias** entry point is shown at a time. The floating button never covers form fields or buttons on a phone: it hides on sign-in, sign-up, password and other form-heavy pages, or the page leaves room for it. |

### Job update notifications (NOTE)

| ID | Requirement |
| --- | --- |
| NOTE-1 | Staff choose each job's update style. **Standard** (default, for smaller jobs): a customer with access is emailed straight away when staff post a customer-visible message or progress update, change the stage, or issue a quotation or invoice. **Daily summary** (bigger projects): quotations and invoices are still emailed straight away; messages, progress updates and stage changes are collected into one email per day. Private staff notes never trigger anything. |
| NOTE-2 | Each email names the job reference and scope, says briefly what changed and links to the job. A daily summary lists that day's changes in order and is sent once per day only when something changed. |
| NOTE-3 | Customers can turn job update emails off and on from My account. Portal invitations and security emails are always sent. |
| NOTE-4 | When a customer sends a message or file on a job, the Mias team is emailed at the company inbox (`MIAS_TEAM_EMAIL`, initially miasenergysolutions@gmail.com) and the staff workspace shows an unread marker. The address is server configuration and is not displayed on public pages. |
| NOTE-5 | My account shows a **What's new** summary and an unread count on each job. These come from the existing per-reader message receipts plus a "last seen" time for progress and documents. Staff job lists show the same for customer activity. |
| NOTE-6 | Ask Mias can answer "what's new on my job?" from the same unread information, within the customer's existing access. |
| NOTE-7 | Notifications reuse the existing email outbox, event keys, retry limits and `sent means captured locally` rule. A unique event key per job and time window prevents duplicates, and nothing is retried blindly. No SMS or WhatsApp sending. |
| NOTE-8 | Revoking a contact's job access stops all further emails to that contact about that job, including bundles already waiting. |

## Implementation and test plan

Tests come first. Unit tests cover building the signed conversation, rejecting a tampered answer, bounding context and clearing on account change. They also cover the notification bundling window, event keys, opt-out, revocation and the rule that private notes do not notify.

Browser tests cover:
- a follow-up question that depends on the previous answer, with the provider mocked
- the conversation surviving a page change, and being cleared on sign-out
- the launcher not overlapping form controls at 320 and 390 px
- a staff update producing one customer email in `/dev/inbox`, and a customer message producing one staff email plus unread markers

The existing two-customer isolation tests are extended to the unread counts.

A migration adds the customer's email preference and the "last seen" times. Generated migrations only.

## Decisions (Henry, 29 November 2026)

1. **Customer email timing:** per-job style. Standard sends immediately for smaller jobs; Daily summary is for bigger projects, with quotations and invoices still sent immediately.
2. **Mias-side recipient:** the company inbox miasenergysolutions@gmail.com, which Henry and Israel share. Israel is the only worker and receives everything.
3. **Ask Mias memory:** saved to the account.
4. **Scope:** implement this spec and the [customer account improvements](customer-account-improvements.md) together.
