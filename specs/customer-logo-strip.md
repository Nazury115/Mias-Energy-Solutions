# Customers and partners strip refresh

Status: **Approved by Henry, 30 November 2026,** with one change: logos keep their own colours (no single tone). Single row.

## Findings

Henry compared the homepage strip with Brevo's. Brevo uses the same technique as ours: a continuous left-to-right slide, 50 seconds per loop (ours is 44). The difference is presentation:

- Ours mixes full-colour logos of different visual weights with a text-only name (Plumbfix) and an emblem without a name.
- Logos are cut off at the hard left and right edges.
- The heading and a "Pause motion" checkbox sit on their own row above the strip.
- Brevo's strip is calmer: logos are a single tone and a similar size, and the heading sits beside the strip.

## Requirements

| ID | Requirement |
| --- | --- |
| LOGO-1 | On desktop, the heading sits on the left and the moving strip on the right. On phones, the heading stays above the strip. |
| LOGO-2 | Logos keep their own colours (Henry, 30 November). They sit at an even optical height on a consistent card, so mixed shapes look like one set. Text-only customers use a matching card and type style, so they look intentional. |
| LOGO-3 | The strip fades softly at both edges instead of cutting logos off. |
| LOGO-4 | Motion stays a slow, continuous left-to-right slide (about 50–60 s per loop). It pauses while hovered or focused. A small labelled pause button replaces the checkbox; with reduced motion, the static layout is unchanged. |
| LOGO-5 | Only confirmed customers and partners, with the existing logo files and names; no logos are added or altered beyond colour filtering. Each name stays available to screen readers. |
| LOGO-6 | No horizontal overflow from 320 to 1440 px. Existing browser checks for the strip still pass. |

## Decision for Henry

Keep a single row (recommended), or show two rows sliding in opposite directions on desktop?
