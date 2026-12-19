# Nexora

All-in-one business workspace: finances, projects, tasks, CRM, inventory, team, analytics, documents and an AI assistant, in one multi-tenant app.

**Stack:** Next.js 16 (App Router, Cache Components) · React 19 · TypeScript · Tailwind CSS v4 · shadcn/ui (radix-nova) · Supabase (Auth + Postgres with row-level security) · pnpm

## What works today

- Email + password sign-up with email confirmation, sign-in, password reset
- Google and GitHub sign-in (once enabled in Supabase, see below)
- Workspaces (tenants) with roles: owner, admin, member, viewer
- Onboarding to create a first workspace, workspace switcher, create more workspaces
- App shell: collapsible sidebar (Ctrl/Cmd + B), mobile drawer, light / dark / system theme
- Settings: profile name, workspace rename (owner/admin), member list, theme
- Module pages (Finances, Projects, Tasks, CRM, Inventory, Team, Analytics, Documents) show an honest "in development" state
- AI Assistant (Business and up): chat that answers questions about tasks, projects and CRM data and can create or update tasks and log notes, using Claude with tool calls that run under the signed-in user's permissions. See "AI assistant" below
- Stripe subscriptions per workspace (Free, Pro, Business, Enterprise): public `/pricing` page, Checkout, customer portal, plan changes with proration, webhook sync, and plan gates on CRM, Inventory and AI Assistant
- Inventory (Business plan and up): products, stock per location from an append-only movement ledger (receive, issue, transfer, count), low-stock alerts, suppliers as CRM companies, reorder tasks
- Team: member roles on every plan; employee directory, departments, managers and time off requests with approvals on Pro and up

## Run it locally (Windows)

Prerequisites: Node.js 22+, pnpm (`npm install -g pnpm`), and either a Supabase cloud project or Docker Desktop for the local Supabase stack.

1. Install dependencies:
   ```powershell
   pnpm install
   ```
2. Create your env file:
   ```powershell
   Copy-Item .env.example .env.local
   ```
3. Pick a database:
   - **Supabase cloud (simplest):** create a project at supabase.com. In **Project Settings > API Keys** copy the Project URL and the publishable key into `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Then apply the schema:
     ```powershell
     pnpm supabase login
     pnpm supabase link --project-ref <your-project-ref>
     pnpm supabase db push
     ```
     (Or paste `supabase/migrations/20261219000000_foundation.sql` into the SQL editor and run it.)
     In **Authentication > URL Configuration**, set Site URL to `http://localhost:3000` and add `http://localhost:3000/**` to Redirect URLs.
   - **Local stack (Docker Desktop running):**
     ```powershell
     pnpm db:start
     ```
     It prints the API URL and publishable key; put them in `.env.local`. Confirmation emails land in Mailpit at http://127.0.0.1:54324.
4. Start the app:
   ```powershell
   pnpm dev
   ```
   Open http://localhost:3000, create an account, confirm your email, then create a workspace.

If the Supabase variables are missing, every page redirects to `/setup` with these steps.

## Google / GitHub sign-in

1. Create OAuth apps (Google Cloud Console, GitHub Developer settings) with the callback URL `https://<project-ref>.supabase.co/auth/v1/callback` (local stack: `http://127.0.0.1:54321/auth/v1/callback`).
2. Enable the providers in Supabase **Authentication > Sign In / Providers** (local: set `enabled: true` in `supabase/config.jsonc` and fill the `SUPABASE_AUTH_EXTERNAL_*` variables).
3. Set `NEXT_PUBLIC_AUTH_PROVIDERS=google,github` in `.env.local` so the buttons appear.

## Project structure

```
src/
  app/
    (auth)/            login, signup, forgot-password, reset-password
    (app)/             authenticated app shell + one folder per module
    auth/callback      OAuth / PKCE code exchange
    auth/confirm       token-hash email verification
    onboarding/        create a workspace
    setup/             shown when Supabase env vars are missing
  components/
    ui/                shadcn/ui components
    shell/             sidebar, header, workspace switcher, user menu
  config/navigation.ts sidebar items and module descriptions
  lib/
    supabase/          server.ts, client.ts, admin.ts (service role), proxy.ts
    auth.ts            getCurrentUser / requireUser (data access layer)
    workspace/         getCurrentWorkspace, roles
    actions/           Server Actions (auth, workspace, profile)
    validation/        zod schemas
  proxy.ts             session refresh + auth redirects (Next 16 "proxy", formerly middleware)
supabase/
  migrations/          SQL schema with RLS
  tests/               RLS test script (pnpm db:test)
```

## Billing (Stripe, test mode)

Plans, prices, limits and which features each plan includes live in `src/lib/billing/plans.ts`. Change them there and every gate follows. Billing is per workspace; owners and admins manage it.

1. In the Stripe Dashboard, switch to **Test mode**, open **Developers > API keys**, and copy the secret key (`sk_test_...`) into `STRIPE_SECRET_KEY` in `.env.local`. The app refuses live keys outside production.
2. Apply the billing migration (`pnpm supabase db push`, or run `supabase/migrations/20261219100000_billing.sql` in the SQL editor). Make sure `SUPABASE_SECRET_KEY` is set: the webhook writes subscriptions with it.
3. Create the products, prices and portal settings:
   ```powershell
   pnpm stripe:setup
   ```
   It prints `STRIPE_PORTAL_CONFIGURATION_ID=...`; add that line to `.env.local`. Safe to re-run.
4. Forward webhooks locally. Install the Stripe CLI (`winget install Stripe.StripeCli`), run `stripe login` once, then in a second terminal:
   ```powershell
   pnpm stripe:listen
   ```
   Copy the printed `whsec_...` into `STRIPE_WEBHOOK_SECRET` and restart `pnpm dev`.
5. Open **Settings > Plan & billing**, pick a plan, and pay with test card `4242 4242 4242 4242`, any future date, any CVC. The plan, renewal date and feature access update, and CRM unlocks. Switch plans or downgrade from the same page.

Deployed: add a webhook endpoint at `https://<your-domain>/api/stripe/webhook` in **Developers > Webhooks** with the events `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `customer.subscription.paused` and `customer.subscription.resumed`, and use its signing secret.

**Gating a feature:** wrap the page in `<PlanGate feature="crm">` to show an upgrade prompt, and call `await requireFeature("crm")` (or `requireWithinLimit("members", n)`) in every server action or route handler for it. In SQL policies, `public.workspace_plan(workspace_id)` returns the effective plan.

## AI assistant

The assistant runs on either Google Gemini (free tier, no credit card) or Claude (paid). Set one key in `.env.local` and restart `pnpm dev`. Keys stay on the server.

1. **Free:** create a key at [Google AI Studio](https://aistudio.google.com/apikey) and set `GEMINI_API_KEY`. The free tier has low rate limits (check yours at aistudio.google.com/rate-limit; the daily quota resets at midnight Pacific), and Google may use free-tier prompts and answers to improve its products, with human reviewers. Use a paid key for real customer data.
   **Paid:** create a key in the Claude Console (**Settings > API keys**) and set `ANTHROPIC_API_KEY`.
2. Put the workspace on the Business or Enterprise plan (see Billing), then open **AI Assistant**.

If both keys are set, new conversations use Claude unless `AI_PROVIDER=gemini`. Each conversation remembers its provider (`ai_conversations.provider`) and continues on it, because stored messages are in that provider's format.

How it works: `POST /api/assistant/chat` checks the plan (`aiAssistant`) and the monthly `aiRequestsPerMonth` limit, then runs a tool loop with the conversation's provider (`src/features/assistant/providers/`: Gemini `gemini-3.8-flash`, override with `GEMINI_MODEL`; Claude `claude-opus-5-5`, override with `ANTHROPIC_MODEL`) and streams the answer. Every tool queries Supabase with the user's own session, so RLS limits it to data that user can see; viewers get read-only tools. Conversations are private to each user (`ai_conversations`, `ai_messages`), and each question adds a row to `ai_usage_events`.

**Giving the assistant a new module:** add `src/features/assistant/tools/<module>.ts` exporting an array of `defineTool({...})` tools (Zod input schema, `kind: "read" | "write"`, optional plan `feature`), then add it to `ALL_TOOLS` in `src/features/assistant/tools/index.ts`.

## Multi-tenancy rules for new modules

- Every business table gets `workspace_id uuid not null references public.workspaces(id) on delete cascade`.
- Grant privileges explicitly (new Supabase projects don't auto-grant on new tables): `grant select, insert, update, delete on public.<table> to authenticated; grant all on public.<table> to service_role;` and nothing to `anon`. Without this every query fails with "permission denied for table".
- Enable RLS and use the helpers in policies: `public.is_workspace_member(workspace_id)` for reads, `public.has_workspace_role(workspace_id, array['owner','admin','member'])` for writes.
- In server code, get the active workspace with `getCurrentWorkspace()` and always filter by `workspace.id`; RLS is the safety net, not the only check.
- With Cache Components on, anything that reads cookies or the session must render inside `<Suspense>`. Each page under `(app)` wraps its data-reading content in its own `<Suspense fallback={<PageSkeleton />}>` (see `dashboard/page.tsx`); the layout's boundary does not cover client navigations between pages, and the dev overlay flags it as an "Instant" error.

## Scripts

| Command | What it does |
| --- | --- |
| `pnpm dev` | Dev server on http://localhost:3000 |
| `pnpm build` / `pnpm start` | Production build / serve |
| `pnpm lint` / `pnpm typecheck` | ESLint / TypeScript |
| `pnpm db:start` / `pnpm db:stop` | Local Supabase stack (Docker) |
| `pnpm db:reset` | Re-apply migrations locally |
| `pnpm db:types` | Regenerate `database.types.ts` from the local DB |
| `pnpm db:test` | Run the RLS test scripts against the local DB |
| `pnpm test` | Unit tests (Vitest) |
| `pnpm stripe:setup` | Create Stripe test products, prices and portal config |
| `pnpm stripe:listen` | Forward Stripe webhooks to localhost (Stripe CLI) |
