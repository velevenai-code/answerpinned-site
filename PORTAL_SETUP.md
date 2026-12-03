# AnswerPinned client portal — setup

Phase 1 is a static portal at `/portal/` plus a Supabase project (Auth, Postgres, Edge Functions) and Stripe **test mode**. GitHub Pages still cannot run the backend. This pull request does **not** change `.github/workflows/deploy-pages.yml`, so merging it does not publish `/portal/` and does not change the live site except for the Keep Pinned Plus wording already in this branch.

Preview the UI with no keys:

```bash
npm test
npm run demo
```

Open http://localhost:8080/portal/ . `portal/config.js` ships with `demo: true`. Sign-in, checkout, and the assistant all stay in the browser. The score stays **Pending** until audit checks exist. Nothing is charged.

## Why this stack

Supabase on the free plan covers magic-link and Google sign-in, a Postgres database with row-level security, and the three Edge Functions. The pages stay on the existing GitHub Pages site, so there is no second host. Cloudflare Pages + Workers would mean moving the site and still adding a database and an auth product. That is not clearly better for this phase.

## Blockers (owner)

The portal code is in the repo. It cannot take a real payment or send a real magic link until you do these:

1. Create a Supabase project and paste the project URL and anon key into `portal/config.js`.
2. Turn on Google sign-in (consent screen, client id, client secret, redirect URL below).
3. Create Stripe **test** products and prices for the $260 fix, $99/month, and $249/month. Put the secret key, price ids, and webhook signing secret in Supabase secrets. The free audit has no Stripe price.
4. **Model API key** (`MODEL_API_KEY`). The dashboard, sign-in, and Stripe flow do not need it. The assistant (phase 1b) answers with “not configured” until this secret is set.
5. Custom SMTP. Supabase’s built-in mailer is only for trying magic links. It is rate-limited and is not for customers.
6. Deploy the three Edge Functions (commands below).
7. When you want the portal on answerpinned.com, add `portal` to the Pages copy step. That edit is written at the bottom and is **not** in this PR.
8. There is no staff screen. Add deliverables, audit checks, and staff replies in the Supabase SQL editor.
9. A free Supabase project pauses after about a week of low activity. A few real visits per day usually prevent that. Paid projects do not pause.
10. The public pricing page uses “10 or more employees.” The 2-minute check still switches plans at 2+ locations or the 16–50 team bucket, because that form has no “10 employees” choice. Its suggestion logic was left as-is.

## 1. Supabase project

1. Go to https://supabase.com/dashboard and sign in.
2. New project. Organization plan: **Free**. Name it `answerpinned`. Pick a region close to your customers. Save the database password in a password manager.
3. Wait until the project status is healthy.
4. **Project Settings → API** (or API Keys).
   - Copy **Project URL** (`https://YOUR_PROJECT_REF.supabase.co`).
   - Copy the **anon public** key. Do not copy the `service_role` key into the website.
5. Edit `portal/config.js`:

```js
window.ANSWERPINNED_PORTAL_CONFIG = {
  demo: false,
  supabaseUrl: "https://YOUR_PROJECT_REF.supabase.co",
  supabaseAnonKey: "YOUR_ANON_KEY",
  stripePublishableKey: "pk_test_...",
};
```

Leave `demo: true` until both Supabase values are real. An empty URL forces preview mode even if `demo` is false. `?demo=1` forces preview mode anyway.

6. Install the CLI and apply the migration. From the repo root, after `supabase login`:

```bash
supabase link --project-ref YOUR_PROJECT_REF
supabase db push
```

That runs `supabase/migrations/20261203120000_portal_phase1.sql`.

You can also paste that file into **SQL Editor → New query → Run**. Run it once.

Tables: `profiles`, `plans`, `audits`, `audit_checks`, `deliverables`, `requests`, `assistant_messages`, `assistant_usage`, `stripe_events`. Row-level security is on. A signed-in user can read only their rows. They can insert a free-audit plan and their own change requests. They cannot mark a paid plan active, edit deliverables, or write assistant replies. Edge Functions use the service role for that.

## 2. Auth: magic link and Google

**Authentication → URL configuration**

- Site URL: `https://answerpinned.com/portal/`
- Redirect URLs, add each of these:

```text
https://answerpinned.com/portal/
https://answerpinned.com/portal/index.html
http://localhost:8080/portal/
http://localhost:8080/portal/index.html
http://127.0.0.1:8080/portal/
http://127.0.0.1:8080/portal/index.html
```

**Authentication → Sign In / Providers → Email**

- Enable Email.
- Confirm email can stay on. Magic links create the user.
- For a real customer, set **Authentication → Emails → SMTP Settings** to your mailbox (Zoho, since hello@answerpinned.com already lives there). Host, port, username, and password come from Zoho’s SMTP settings. Sender: `AnswerPinned <hello@answerpinned.com>`.
- Until SMTP is set, send test magic links only to an address that Supabase allows on the built-in mailer (your own login). Do not promise customers the link will arrive.

**Google Cloud console** (https://console.cloud.google.com)

1. Create a project named AnswerPinned, or use an existing one you control.
2. **APIs & Services → OAuth consent screen**.
   - User type: External.
   - App name: `AnswerPinned`
   - User support email: `hello@answerpinned.com`
   - Authorized domain: `answerpinned.com`
   - Developer contact: `hello@answerpinned.com`
   - Scopes: leave the defaults (`openid`, `email`, `profile`). Do not add extra scopes.
   - While the app is in Testing, add yourself as a test user.
3. **APIs & Services → Credentials → Create credentials → OAuth client ID**.
   - Type: Web application.
   - Name: `AnswerPinned portal`
   - Authorized JavaScript origins:
     - `https://answerpinned.com`
     - `http://localhost:8080`
   - Authorized redirect URI — this is the Supabase callback, **not** the portal URL:

```text
https://YOUR_PROJECT_REF.supabase.co/auth/v1/callback
```

4. Copy the client id and client secret.
5. In Supabase: **Authentication → Sign In / Providers → Google**. Enable it. Paste the client id and secret. Save.

Publishing the Google consent screen (so any Gmail address can sign in) is a later step. Google may ask you to verify the app. Testing mode is enough to try your own account.

## 3. Stripe test mode

Use **test mode** (the switch in the Stripe Dashboard). Do not paste `sk_live_` or `pk_live_` for this phase. The checkout function rejects a secret key that is not `sk_test_` or `rk_test_`.

**Product catalog → Add product**, three times:

| Product | Price | Stripe price type | Secret name |
| --- | --- | --- | --- |
| Google identity fix | $260 one time | One time | `STRIPE_PRICE_FIX` |
| Keep Pinned | $99 monthly | Recurring, monthly | `STRIPE_PRICE_KEEP` |
| Keep Pinned Plus | $249 monthly | Recurring, monthly | `STRIPE_PRICE_PLUS` |

The free audit does not get a product. Copy each `price_...` id.

**Developers → API keys** (test mode): copy the secret key `sk_test_...`. The publishable key `pk_test_...` goes in `portal/config.js` only. Checkout does not require it, because the browser is sent to Stripe’s hosted page.

**Developers → Webhooks → Add endpoint**

- URL: `https://YOUR_PROJECT_REF.supabase.co/functions/v1/stripe-webhook`
- Events:
  - `checkout.session.completed`
  - `customer.subscription.updated`
  - `customer.subscription.deleted`
  - `invoice.payment_failed`
- Copy the signing secret `whsec_...`.

There is no separate test card form on our site. Stripe’s test card `4242 4242 4242 4242`, any future date, any CVC, works on their page.

What the webhook does:

- `checkout.session.completed` stores the Stripe customer on the profile and marks that tier active when the payment is paid. The $260 fix is `payment` mode. $99 and $249 are `subscription` mode.
- `customer.subscription.updated` maps Stripe’s status onto the plan (`active`, `past_due`, `canceled`, `pending`, `inactive`).
- `customer.subscription.deleted` sets the plan to `canceled`.
- `invoice.payment_failed` sets the plan to `past_due`. The dashboard shows **Payment failed**. It does not keep calling the plan active.
- The signature is checked. A bad signature gets HTTP 400. The raw body is what Stripe signed.
- Events are stored in `stripe_events` so a retry does not apply twice.

The browser success URL does not by itself mark a plan active. The webhook does.

## 4. Supabase secrets and deploy

From the repo root, linked to the project:

```bash
supabase secrets set \
  STRIPE_SECRET_KEY=sk_test_REPLACE \
  STRIPE_WEBHOOK_SECRET=whsec_REPLACE \
  STRIPE_PRICE_FIX=price_REPLACE \
  STRIPE_PRICE_KEEP=price_REPLACE \
  STRIPE_PRICE_PLUS=price_REPLACE \
  PORTAL_ORIGIN=https://answerpinned.com \
  ASSISTANT_MONTHLY_MESSAGE_LIMIT=40

# Phase 1b, only after you have a model key. Leave this unset until then.
# supabase secrets set MODEL_API_KEY=YOUR_KEY MODEL_PROVIDER=openai-compatible \
#   MODEL_BASE_URL=https://api.openai.com/v1 MODEL_NAME=gpt-5-nano

supabase functions deploy create-checkout-session --no-verify-jwt
supabase functions deploy stripe-webhook --no-verify-jwt
supabase functions deploy assistant --no-verify-jwt
```

`--no-verify-jwt` matches `supabase/config.toml`. The webhook has no Supabase user token. The other two check the user’s access token inside the function, which also lets the browser’s preflight through. Do not put these secrets in git.

`PORTAL_ORIGIN` is optional. Localhost and `https://answerpinned.com` are already allowed. Add a preview origin here if you use one. Any other `Origin` falls back to `https://answerpinned.com`.

Stripe’s CLI can forward test events before the function is public:

```bash
stripe listen --forward-to http://localhost:54321/functions/v1/stripe-webhook
```

That path only works if you also run `supabase start` locally. The hosted URL above is the one to register in the Stripe Dashboard.

## 5. Phase 1b — account assistant

This is separate from sign-in, checkout, and the dashboard. If the model key is missing, those still work. The assistant panel shows an error and the client can still save a change request.

The function `supabase/functions/assistant` loads **only that user’s** plan, audit, checks, deliverables, and requests, using the service role after it has checked their JWT. The browser sends the question, not the records. The system prompt tells the model to use that JSON only, never invent a number, and say “I don’t have that yet” when a fact is missing. If `visibility_score` is null and the reply still states a score, the function replaces the reply with the pending sentence.

Provider adapter (`supabase/functions/_shared/model.ts`):

- Default `MODEL_PROVIDER=openai-compatible`. That covers OpenAI and any host with the same Chat Completions API, including Groq.
- `MODEL_PROVIDER=gemini` uses Google’s generateContent API instead.
- Default model is `gpt-5-nano` at `https://api.openai.com/v1`.

**Cost, checked against OpenAI’s pricing page on 3 December 2026.** gpt-5-nano standard prices were **$0.05 per 1M input tokens** and **$0.40 per 1M output tokens**. A reply in this portal is about 2,000 input tokens (the account context) and 400 output tokens, about **$0.00026 per message**, or **about $0.26 per 1,000 messages**. The cap of 40 messages is about one cent per client per month at that rate. Prices change. Read the provider’s page again before you turn this on for customers.

A cheaper OpenAI-compatible option is Groq `openai/gpt-oss-20b`:

```bash
supabase secrets set \
  MODEL_PROVIDER=openai-compatible \
  MODEL_BASE_URL=https://api.groq.com/openai/v1 \
  MODEL_NAME=openai/gpt-oss-20b \
  MODEL_API_KEY=YOUR_GROQ_KEY
```

Usage is logged in `assistant_messages` (the text) and `assistant_usage` (count and token totals for the UTC month). The default cap is 40 user messages per calendar month. Change it with `ASSISTANT_MONTHLY_MESSAGE_LIMIT`. Over the cap, the client gets a plain message and is told to email hello@answerpinned.com.

Preview mode does not call the model. It uses the same “only stored rows” rules locally, including the pending score and the 40-message cap.

**Blocker:** no `MODEL_API_KEY` is in the repo. The assistant stays off until you set one.

## 6. What you do by hand (no staff UI yet)

Open **SQL Editor**. Replace the user id with the uuid from **Authentication → Users**.

Score stays pending until every check is `pass` or `fail`. This example is still pending, because one row is `unknown`:

```sql
insert into public.audits (user_id, status, summary)
values ('USER_UUID', 'in_progress', 'Hours and the phone number are the open items.')
on conflict (user_id) do update
set status = excluded.status, summary = excluded.summary;

insert into public.audit_checks (user_id, check_key, label, status, weight) values
  ('USER_UUID', 'nap', 'Name, phone, and address match', 'pass', 2),
  ('USER_UUID', 'hours', 'Hours are current', 'unknown', 1)
on conflict (user_id, check_key) do update
set status = excluded.status, weight = excluded.weight;
```

When hours are actually checked, set that row to `pass` or `fail`. Two pass-weight and one fail-weight (`2` and `1`) score **67**. The page calculates that from the rows. It does not store a separate score, and it will not show 67 while any row is `unknown`.

```sql
insert into public.deliverables (user_id, title, kind, url)
values ('USER_UUID', 'Before and after screenshots', 'link', 'https://example.com/proof');

insert into public.requests (user_id, body, author_role, status)
values ('USER_UUID', 'We updated Saturday hours.', 'staff', 'done');
```

Clients can insert their own requests (`author_role` client, status open). They cannot insert deliverables or checks. Run those inserts as the database owner in the SQL editor.

## 7. Try the real path

1. `npm run demo` is not enough for this step. Serve the repo the same way, but with `demo: false` and real keys in `portal/config.js`.
2. Open http://localhost:8080/portal/ (the redirect URL must be listed in Supabase).
3. Email yourself a magic link, or use Google.
4. Choose **Free audit**. You should land on the dashboard with plan Active, audit Pending, score **Pending**, and no deliverables.
5. Choose **Keep Pinned** or **Keep Pinned Plus**. Stripe test checkout opens. Pay with `4242 4242 4242 4242`.
6. You return to the portal. Within a few seconds the webhook should mark the plan active. If it stays pending, open the function log: `supabase functions logs stripe-webhook`.
7. Save a request (“Saturday hours should be 9 to 2”). Confirm the row in `requests`.
8. After `MODEL_API_KEY` is set, ask “What is my visibility score?”. With no completed checks the answer must be that it does not have that yet.

## 8. Go live later

Do this only when you mean to charge real cards. Not part of this phase.

1. In Stripe **live** mode, create the same three products ($260 once, $99/month, $249/month).
2. Add a **live** webhook endpoint with the same four events. Put the live `whsec_`, live `sk_live_`, and live price ids in the Supabase secrets. The checkout function as written **refuses** `sk_live_`. Remove that test-mode check in `supabase/functions/_shared/stripe.ts` in a later change, on purpose, and redeploy `create-checkout-session`.
3. Put `pk_live_...` in `portal/config.js` only after that. The browser also refuses a `pk_live_` key today.
4. Finish Google consent-screen publishing if customers other than test users will use Google.
5. Confirm SMTP sends from hello@answerpinned.com.
6. Consider Supabase Pro so the project does not pause.
7. Publish the folder. In `.github/workflows/deploy-pages.yml`, change the copy step from:

```bash
cp -a assets checkout _site/
```

to:

```bash
cp -a assets checkout portal _site/
```

Do not change anything else in that workflow for the portal. `.nojekyll` is already at the site root, so `/portal/` will be served as files. The portal URL is `https://answerpinned.com/portal/`.

8. Redeploy functions after any secret or code change.

## Files

| Path | Role |
| --- | --- |
| `portal/` | Static UI. Hash routes. Preview mode by default. |
| `assets/brand-tokens.css` | Shared color tokens. Marketing pages do not link it yet. |
| `supabase/migrations/20261203120000_portal_phase1.sql` | Tables, RLS, visibility score function. |
| `supabase/functions/create-checkout-session` | Phase 1. Test Checkout, reused customer id. |
| `supabase/functions/stripe-webhook` | Phase 1. Signature check and plan status. |
| `supabase/functions/assistant` | Phase 1b. Grounded assistant, monthly cap, usage log. |
| `portal/config.js` | URL, anon key, publishable key. No secrets. |
