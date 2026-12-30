# mehboobalam.vercel.app

Mehboob Alam's portfolio, with its own CMS. Built with Next.js 16, React 19, Tailwind CSS 4 and Motion.

## Run it

```bash
npm install
npm run dev
```

The site opens on http://localhost:3000 and the CMS on http://localhost:3000/admin. On your own computer the CMS saves to the git-ignored `.data` folder, so nothing you try there touches the live site.

## Set or change the CMS sign-in

```bash
npm run admin:password
```

It asks for your email and a password, saves one hash of the two for this computer and for the live site, then redeploys. Changing it signs out every device. Add `-- --local` to change it only here.

## Connect the Analytics page

Vercel Web Analytics counts visits to the public pages. Work in the CMS isn't counted. To show the numbers at `/admin/analytics`:

1. Make a token at https://vercel.com/account/settings/tokens. Under Scope, choose the team and then only this project.
2. Run `npm run admin:analytics` and paste it.

It checks the token, saves it for this computer and for the live site, then redeploys. Add `-- --local` to set it only here. Vercel's free plan keeps 31 days and has no campaign (UTM) or custom event data.

## Where things are

| Path | What it is |
| --- | --- |
| `app/(site)` | Public pages |
| `app/admin` | The CMS |
| `content/seed.ts` | The content the site started with. Once you save in the CMS, Supabase takes over. |
| `lib/content` | Content shape, storage, versions |
| `lib/supabase.ts`, `supabase/*.sql` | The Supabase project behind the CMS and the CRM, and its tables |
| `lib/analytics.ts` | Asks Vercel for the numbers on the Analytics page |
| `components/site/effects.tsx` | Scroll and pointer motion. Its header lists the attributes that switch each effect on. |
| `app/globals.css`, `lib/theme.ts` | Colours for the light and dark themes, and the script that picks one |
| `public/projects/<slug>` | A project's cover and screenshots |
| `scripts/covers/build.mjs` | Makes the covers: `npm run covers -- <slug>` |

## Where the data lives

Everything saved in the CMS lives in the Supabase project: content, its history, messages and the CRM in tables, uploaded pictures and PDFs in the private `site-uploads` bucket. Only the server reaches it, with the secret key. Running locally, the CMS keeps its own copy in the git-ignored `.data` folder; add `SITE_STORAGE=supabase` to `.env.local` to work on the live data instead.

A free Supabase project pauses after about a week without use, which would take the site down. `.github/workflows/keep-awake.yml` reads one row through `/hooks/keep-awake` every 6 hours, and Vercel's cron does it once a day as a backup.

## CRM email

The CRM sends and receives email through [Resend](https://resend.com) (free plan: 3,000 a month, 100 a day). Set it up once:

1. Buy a domain and add it to Cloudflare. Turn on Cloudflare Email Routing to forward `hello@` the domain to Gmail.
2. In Resend, add the outreach subdomain (for example `hello.yourdomain.dev`), copy its DNS records into Cloudflare, and turn on receiving for it.
3. Run `npm run admin:email`. It asks for the Resend key, the From address and the webhook secret, saves them here and in Vercel, and gives GitHub the `CRON_SECRET`.
4. Open **Sales → Email** in the CMS: every set-up line and domain record should say Ready or Found.

`.github/workflows/crm-automation.yml` calls `/hooks/crm-run` every hour. It sends sequence and rule emails inside the lead's office hours and under the daily limit, and applies the follow-up rules. Replies, bounces and spam reports come back through `/hooks/resend`. Unsubscribes go through `/unsubscribe/<token>`, and those addresses are never emailed again.

## CRM agents

The agents read and draft; you approve. Every email they write waits in **Sales → Approve emails** until you send it.

- **Research**: reads a lead's website (public addresses only), lists what could be better (speed, phones, online booking, contact), suggests an opening line and scores the fit.
- **Writer**: drafts first emails and follow-ups from the lead's page.
- **Replies**: sorts each reply (interested, question, not now, unsubscribe, away, referral, not a fit), drafts the answer and sets the next step. Away messages move the sequence past the return date; unsubscribe requests go on the do-not-contact list.
- **Call briefs**: a one-page brief on the lead's page the day before each booked call.
- **Morning brief**: one email a day with follow-ups due, drafts to approve, today's calls and the month against the targets.
- **Faster lead entry**: CSV import that skips leads already in the CRM, and an Add to CRM bookmark (Sales → Add leads faster).

Turn them on with `npm run admin:agents`, which asks for an Anthropic API key from the Claude Console and saves it here and in Vercel. Each agent can be switched off under **Sales → Email → Agents**. They use `claude-opus-5-6`, which needs the Console organization to keep 30-day data retention. Set a monthly spend limit in the Console.

## CRM after the first reply

- **Free website check** on `/hire#check`: a visitor enters their site and gets a score and what to fix, on the page and by email. They're added as a lead with the score, and the research agent reads their site on the next hourly pass. Limited to three checks an hour per visitor; only public addresses are fetched.
- **Personal links**: `/r/<token>` opens the prices page (or `?to=/work`) and notes the visit on the lead's history. A prices visit puts "follow up" on today's list. Use `{{prices_link}}` and `{{work_link}}` in templates. Mail scanners and link previews aren't counted.
- **Proposals**: on a lead's page, start one from a package, edit it (or let the writer agent rewrite it), mark it sent and email the link. `/proposal/<token>` shows what, when and how much with an Accept button. Accepting plans the payments; no money is taken on the site.
- **Payments** (Sales → Payments): owed, late, still to invoice and paid this month. Late invoices get a polite reminder draft in Approve emails, at most once a week. The first payment moves the lead to Won.
- **After the project**: "Mark as delivered" invoices what's left and plans a testimonial ask (3 days), a referral ask (2 weeks) and a check-in (3 months), each as a draft to approve.

## Settings on Vercel

| Name | Purpose |
| --- | --- |
| `ADMIN_PASSWORD_HASH` | Set by `npm run admin:password` |
| `ANALYTICS_TOKEN`, `ANALYTICS_PROJECT_ID`, `ANALYTICS_TEAM_ID` | Set by `npm run admin:analytics` |
| `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `CAL_WEBHOOK_SECRET`, `CRON_SECRET` | Set by `npm run admin:crm` |
| `RESEND_API_KEY`, `MAIL_FROM`, `RESEND_WEBHOOK_SECRET` | Set by `npm run admin:email` |
| `ANTHROPIC_API_KEY` | Set by `npm run admin:agents` |
| `NEXT_PUBLIC_SITE_URL` | Optional. Set it if you move to your own domain. |
