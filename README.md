# Pub 28 Fantasy

A private fantasy football league site: email login, commissioner tools, live snake draft, schedule, standings and live scoring.

**Stack:** Angular 22 (client-rendered) · Express API in `src/server.ts` · Supabase (Postgres, Auth, Realtime) · Tailwind CSS 4 · player data and stats from Sleeper's public API, rankings from FantasyPros ECR via DynastyProcess.

## Layout

| Path | What lives there |
|---|---|
| `src/domain/` | Pure league logic: scoring, roster rules, schedule, snake order, standings, playoffs. No Angular, no DB. Unit-tested. |
| `src/server/` | Express API (`/api/*`). All writes go through here using the Supabase service-role key. |
| `src/app/` | Angular app. Reads come straight from Supabase (RLS limits them to league members). |
| `supabase/migrations/` | Database schema and RLS policies. |

## First-time setup

1. Create a free project at [supabase.com](https://supabase.com).
2. In the Supabase dashboard **SQL Editor**, run `supabase/migrations/0001_init.sql`.
3. **Authentication → URL Configuration**: set Site URL to `http://localhost:4200` and add `http://localhost:4200/login` to Redirect URLs (add your production URL later).
4. Copy `.env.example` to `.env` and fill in the values from **Project Settings → API**. Set `COMMISSIONER_EMAIL` to your email.
5. `npm install`, then `npm start`, and open http://localhost:4200.
6. Sign in with the commissioner email, open **Commish**, and create the league.

> Supabase's built-in email sender is limited to a few emails per hour. Before inviting the league, set up custom SMTP (for example Resend, which is free) under **Authentication → SMTP Settings**.

## Development

```bash
npm start          # dev server with the API at http://localhost:4200
npm test           # unit tests (Vitest)
npm run build      # production build
npm run serve:ssr:pub-28-fantasy   # run the production build
```

For production, add your domain to `security.allowedHosts` in `angular.json`.
