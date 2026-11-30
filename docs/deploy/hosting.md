# Hosting the test site: Vercel + Supabase + Brevo

Prepared 30 November 2026 for Henry's test deployment. The test site stays hidden from search engines (`robots.txt` disallows everything and pages are `noindex`), and sample content stays labelled because `MIAS_PUBLIC_LAUNCH` is not set.

## What is already done

- **Supabase:** the project **Mias Energy Solutions** (`ffjipxgjcpyzbspevhrq`, Frankfurt, free plan) holds all 23 tables from migrations 0000–0011.
  - The migrations are recorded in `drizzle.__drizzle_migrations`, so future migrations continue from 0012.
  - Row-level security is on for every table with no policies, so Supabase's automatic Data API cannot read or change anything. The website connects as the database owner and is unaffected.
- **Code:**
  - `DATABASE_URL` switches the site from local PGlite to hosted Postgres.
  - `MIAS_EMAIL_TRANSPORT=brevo` sends real email through Brevo.
  - `vercel.json` pins the site to Frankfurt (`fra1`, next to the database) and runs the daily job summary at 16:00 UTC, which is 18:00 in Zambia.

## Henry's steps

1. **Brevo:**
   - Confirm the sender `miasenergysolutions@gmail.com` (Senders → Add a sender, then click the link in the Gmail).
   - Create an API key under **SMTP & API → API keys**.
2. **Supabase:** open the project → **Connect** → **Transaction pooler**. Copy the URI (port `6543`) and replace `[YOUR-PASSWORD]` with the database password. If you don't have it, use **Project Settings → Database → Reset database password**.
3. **Vercel:** **Add New → Project → Import** `Nazury115/Mias-Energy-Solutions`. Before deploying, open **Environment Variables** and add the values below.
4. Deploy. Send Claude the site address (for example `https://mias-energy-solutions.vercel.app`) so `MIAS_SITE_URL` can be checked and Israel's Owner invitation created.

## Environment variables (Vercel → Settings → Environment Variables)

Values marked **secret** are pasted by Henry only. Never put them in chat, email or Git.

| Name | Value | Secret |
| --- | --- | --- |
| `DATABASE_URL` | Supabase transaction pooler URI (port 6543) with the database password | **secret** |
| `BETTER_AUTH_SECRET` | A new random value (see below) | **secret** |
| `MIAS_FORM_SECRET` | Another new random value | **secret** |
| `CRON_SECRET` | Another new random value (Vercel sends it to the daily summary job) | **secret** |
| `BREVO_API_KEY` | The Brevo API key | **secret** |
| `DEEPSEEK_API_KEY` | The same key as in your local `.env` | **secret** |
| `MIAS_EMAIL_TRANSPORT` | `brevo` | no |
| `MIAS_EMAIL_FROM` | `miasenergysolutions@gmail.com` | no |
| `MIAS_EMAIL_FROM_NAME` | `Mias Energy Solutions` | no |
| `MIAS_TEAM_EMAIL` | `miasenergysolutions@gmail.com` | no |
| `MIAS_INQUIRY_RECIPIENT` | `miasenergysolutions@gmail.com` | no |
| `MIAS_SITE_URL` | The Vercel address, e.g. `https://mias-energy-solutions.vercel.app` (no trailing slash) | no |
| `MIAS_TRUST_PROXY` | `true` (Vercel supplies the visitor address used for rate limits) | no |

To make each random secret, run this in PowerShell, once per secret:

```powershell
[Convert]::ToBase64String((1..48 | ForEach-Object { Get-Random -Maximum 256 }))
```

## Known limits on the free test setup

- **Uploads over about 4 MB fail on Vercel.** Vercel limits a single request to 4.5 MB, while the site allows files up to 5 MiB.
- **Rate limits** for Ask Mias and sign-in attempts are kept per server instance, so they are looser when Vercel runs several instances.
- **Daily summaries** run once a day (Vercel's free plan allows daily cron jobs).
- **`/dev/inbox` does not exist online.** Emails go out for real, so test with addresses you control.

## Releasing changes later

1. Build and test locally as usual.
2. Push a branch: Vercel builds a private preview link.
3. If a change adds a migration, apply it to Supabase **before** merging. Claude can do this through the Supabase connection, recording it in `drizzle.__drizzle_migrations`.
4. Merge into `main`. The live site updates automatically. **Instant Rollback** in Vercel restores the previous version if needed.
