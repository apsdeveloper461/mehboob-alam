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

## Settings on Vercel

| Name | Purpose |
| --- | --- |
| `ADMIN_PASSWORD_HASH` | Set by `npm run admin:password` |
| `ANALYTICS_TOKEN`, `ANALYTICS_PROJECT_ID`, `ANALYTICS_TEAM_ID` | Set by `npm run admin:analytics` |
| `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `CAL_WEBHOOK_SECRET`, `CRON_SECRET` | Set by `npm run admin:crm` |
| `NEXT_PUBLIC_SITE_URL` | Optional. Set it if you move to your own domain. |
