# Multi-LLM Comparison

Chat with multiple LLMs at once via [OpenRouter](https://openrouter.ai/docs/api/reference/overview), compare their responses side by side, and inspect per-message cost/latency/token metrics. Single shared PIN for auth, Supabase for persistence, deployable to Vercel out of the box.

## Stack

- Next.js 16 (App Router, TypeScript, Route Handlers)
- Supabase (Postgres, accessed only from server-side route handlers via the service role key — no Supabase Auth)
- OpenRouter for chat completions across many model providers
- Tailwind CSS v4, soft-gradient design system

## How it works

- **Auth**: a single PIN (`APP_PIN`) gates the whole app. `/api/auth/login` checks the PIN and sets an HttpOnly, signed session cookie (JWT via `jose`, secret from `SESSION_SECRET`). `src/proxy.ts` (Next.js 16's successor to `middleware.ts` — same request-interception behavior, new file/export name) redirects any request without a valid session to `/login`.
- **Fan-out**: sending a message POSTs to `/api/chat`, which saves the user message, then calls OpenRouter's `/chat/completions` for every selected model **in parallel** via `Promise.allSettled` so one model failing never blocks the others. Each model's response streams back over a single multiplexed Server-Sent-Events connection (`route.ts` tags every chunk with its model id; the client demuxes them into separate cards). If OpenRouter doesn't stream for a given call, the same code path still works — the UI just receives the full text as one chunk.
- **Shared history, per-model divergence**: conversation history sent to each model includes that model's own prior answers for earlier turns, falling back to another model's answer for turns it didn't itself respond to (e.g. it was added mid-conversation, or previously errored). This keeps every model's context roughly consistent while tolerating partial failures. See `buildHistoryForModel` in `src/app/api/chat/route.ts`.
- **Metrics**: each OpenRouter request sets `usage: { include: true }`, which makes OpenRouter return token counts and cost directly in the final streamed chunk — no extra `/generation` lookup needed. Latency is measured server-side from request start to stream completion. Metrics are stored per message (`message_metrics` table) and shown via the "ⓘ" icon on each response card.
- **Persistence**: every user message and every model's response (plus its metrics) is written to Supabase. On page load, the most recent conversation is hydrated from Supabase so history survives reloads.

## Local setup

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Create a Supabase project** at [supabase.com](https://supabase.com), then run the migration in `supabase/migrations/0001_init.sql` via the Supabase SQL editor (or `supabase db push` if you use the CLI). This creates `conversations`, `messages`, `message_metrics`, and `logs`.

3. **Get an OpenRouter API key** at [openrouter.ai/keys](https://openrouter.ai/keys).

4. **Copy `.env.example` to `.env.local`** and fill in:

   | Variable | Where it's used | Exposed to browser? |
   |---|---|---|
   | `APP_PIN` | PIN checked in `/api/auth/login` | No |
   | `SESSION_SECRET` | Signs the session cookie — generate with `openssl rand -base64 32` | No |
   | `SUPABASE_URL` | Supabase project URL | No |
   | `SUPABASE_SERVICE_ROLE_KEY` | Supabase service role key, server-only DB access | No |
   | `OPENROUTER_API_KEY` | Auth for OpenRouter chat completions + model list | No |
   | `APP_URL` | Sent as `HTTP-Referer` to OpenRouter | No |

   Only variables explicitly prefixed `NEXT_PUBLIC_*` are ever sent to the browser — this app currently defines none, since all OpenRouter/Supabase calls happen in route handlers.

5. **Run the dev server**

   ```bash
   npm run dev
   ```

   Visit [http://localhost:3000](http://localhost:3000) — you'll be redirected to `/login` until you enter the PIN.

## Deploying to Vercel

1. Push this repo to GitHub and import it in Vercel, or run `vercel` from the project root.
2. In the Vercel project's **Settings → Environment Variables**, add every variable from `.env.example` (`APP_PIN`, `SESSION_SECRET`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `OPENROUTER_API_KEY`, `APP_URL` — set `APP_URL` to your production URL, e.g. `https://your-app.vercel.app`).
3. Deploy. The chat and auth route handlers run on the Node.js runtime (`export const runtime = "nodejs"`) since they use `jose`, the Supabase SDK, and long-lived streaming responses; the `/api/chat` route also sets `export const maxDuration = 120` to give slower models room to finish within Vercel's function limits — raise it further in `src/app/api/chat/route.ts` if you routinely select very slow models (check your Vercel plan's max allowed duration).
4. No custom `vercel.json` is required — per-route `runtime`/`maxDuration` exports are sufficient. Add one only if you need to pin a function to a specific region.

## Project structure

```
src/
  app/
    login/page.tsx            PIN entry screen
    page.tsx                  Main chat UI (renders ChatShell)
    api/
      auth/login/route.ts     Verifies PIN, sets session cookie
      auth/logout/route.ts    Clears session cookie
      models/route.ts         Lists OpenRouter models (cached, with a curated fallback)
      conversations/route.ts  Hydrates/creates conversations
      chat/route.ts           Fans out a message to selected models, streams SSE, persists results
  components/                 ChatShell, ModelPicker, TurnRow, ModelResponseCard, MetricsPopover, Composer
  lib/
    session.ts                JWT session sign/verify
    openrouter.ts              OpenRouter models + streaming chat completion
    supabase/server.ts         Service-role Supabase client
    supabase/persistence.ts    DB read/write helpers
  proxy.ts                      Redirects unauthenticated requests to /login (Next.js 16 middleware)
supabase/migrations/0001_init.sql
```

## Notes / known trade-offs

- Row Level Security is left disabled on the Supabase tables since the browser never talks to Supabase directly (only server route handlers do, using the service role key). If you later query Supabase from the client with the anon key, enable RLS and add policies first.
- The model list is fetched live from OpenRouter's `/models` endpoint and cached in memory for 30 minutes; if `OPENROUTER_API_KEY` is missing or the call fails, a small curated static list is used instead so the UI never breaks.
- Conversations are single-threaded per "current" conversation (`New chat` starts a fresh one); multi-conversation history browsing is not implemented in v1.
