# Customer sign-in and account improvements

Status: **Approved by Henry, 29 November 2026.** Implemented together with [Ask Mias conversation and job updates](ask-mias-conversation-and-job-updates.md), which supplies the new-item counts. Email change stays with Mias staff for now.

Builds on: [007 accounts and logins](007-accounts-and-logins.md), [008 customer portal usability](008-customer-portal-usability.md).

## Review findings

Reviewed on 29 November by reading the code and walking through sign-up, email confirmation, sign-in and My account as a new test customer at 390 px, on an isolated server with a fresh database.

The security foundations are sound and should stay:
- one message for wrong email or password
- lockout after five failures
- no sign-in from the confirmation link
- 30-day sessions
- protection on every page and action
- messages that never reveal whether an email is registered

The weaknesses are in wording, layout and what a customer sees after signing in.

| # | Finding | Effect |
| --- | --- | --- |
| 1 | The floating **Ask Mias** button covers the password hint and sits over the **Create account** button at 390 px. It also covers **Edit contact details** on My account. | Customers on phones can tap the wrong thing or not see the hint. |
| 2 | Sign-in says customers "see the inquiries they've sent", and sign-up says "keep your inquiries in one place". | It undersells the portal, which now has jobs, progress, messages, files, quotations and invoices. |
| 3 | After **Create account**, the "Check your email" message appears mostly above the visible screen. | It can look as if nothing happened. |
| 4 | There is no way to show the password while typing. | Phone users mistype long passwords and hit the lockout sooner. |
| 5 | My account lists jobs without a last-updated date or anything showing what is new, and lists inquiries with no status ("received" or "accepted, see job"). | Customers cannot tell at a glance whether anything has happened. |
| 6 | **Ask Mias** appears twice on My account: a plain link and the floating button. | Clutter; the plain link is easy to miss anyway. |
| 7 | There is no **Start a new request** action on My account. | Returning customers must find Contact through the menu. |
| 8 | Changing the password or email while signed in is not possible; only the forgotten-password email can change the password. Customers also cannot sign out their other devices. | A customer who suspects someone else knows their password has no direct fix. |
| 9 | Buttons such as **Sign in** carry a ↗ arrow, which usually means "opens another site". | Minor confusion. |

Deliberate and kept: after confirming their email, the customer signs in once more (the link never signs anyone in), and inquiries sent before an account existed are linked by Mias rather than automatically by email.

## Requirements

| ID | Requirement |
| --- | --- |
| ACC-1 | The Ask Mias button never overlaps form fields or buttons from 320 to 1440 px. It is hidden on sign-in, sign-up, password, invitation and profile forms. |
| ACC-2 | Sign-in and sign-up describe what the account gives: following jobs, messaging the team, and downloading quotations, invoices and files. |
| ACC-3 | After sign-up, focus and scroll move to the confirmation message. The email-confirmed page explains that one sign-in is needed. (The email is not pre-filled: carrying it in the sign-in link would put personal data in a URL.) |
| ACC-4 | Password fields have a **Show** toggle that is labelled for screen readers. It is reset to hidden after submission. |
| ACC-5 | My account opens with a short summary: active jobs with stage, next step, last-updated date and new-item count, then **Start a new request** and **Ask Mias** as clear actions. The duplicate Ask Mias link is removed. |
| ACC-6 | Each inquiry shows its status: Received, or Accepted with a link to the job when the customer has access to it. |
| ACC-7 | Signed-in customers can change their password (current password required, other sessions signed out) and sign out all other devices. Email change is out of scope for this increment. |
| ACC-8 | On sign-in, sign-up, password and account pages, buttons no longer carry the ↗ arrow. Public marketing pages are unchanged. |
| ACC-9 | The existing protections stay unchanged: messages never reveal whether an email is registered, lockout rules apply, and every page and action calls `requireViewer`. |

**Later idea, not in this increment:** sign in with a one-time code sent by email, as an alternative to remembering a password. It suits customers who sign in rarely and costs nothing extra, but it needs its own security review.

## Implementation and test plan

Tests come first:
- browser checks that the launcher doesn't overlap form controls at 320, 390 and 768 px
- focus moving to the confirmation message
- the password toggle with keyboard and screen-reader name
- the account summary for a customer with and without jobs
- inquiry status, with no job link without access
- password change signing out a second browser
- two-customer isolation still holding

The full unit and browser suites, TypeScript and the production build run before review.

## Decisions for Henry

1. Should the new-item counts (ACC-5) wait for the notification work in [Ask Mias conversation and job updates](ask-mias-conversation-and-job-updates.md)? Recommended: yes. Ship the wording, layout, launcher and password items first.
2. Include email change in a later increment, or leave email changes to Mias staff?
