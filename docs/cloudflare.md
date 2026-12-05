# Deploying on Cloudflare (Pages + D1 + R2)

Everything runs on Cloudflare: static site on Pages, `/api/*` as Pages Functions (`functions/`), data in D1, homework uploads in R2. No Supabase, no build step.

## One-time setup

```bash
npm i -g wrangler && wrangler login

# 1. Database and bucket
wrangler d1 create abairlegend            # copy the database_id into wrangler.toml
wrangler r2 bucket create abairlegend-homework

# 2. Schema
wrangler d1 migrations apply abairlegend --remote

# 3. Pages project (connect the GitHub repo ABairLegend/site in the dashboard,
#    build command: none, output directory: /)  or:
wrangler pages project create abairlegend-site --production-branch main
```

In the dashboard, Pages project > Settings > Functions, add bindings (they are also read from wrangler.toml):
- D1 database binding `DB` -> `abairlegend`
- R2 bucket binding `FILES` -> `abairlegend-homework`

Set the session secret (32+ random characters, keep it private):

```bash
openssl rand -base64 48 | wrangler pages secret put SESSION_SECRET --project-name abairlegend-site
```

## Make Amr the teacher

Nobody can become a teacher through the API. Register the teacher account on the site like a student, then:

```bash
wrangler d1 execute abairlegend --remote --command "UPDATE profiles SET role='teacher' WHERE phone='01XXXXXXXXX'"
```

## Deploy

Push to `main` (if the repo is connected) or `wrangler pages deploy .`.

## API token (only if deploying from CI)
Create a token with: Account > Cloudflare Pages: Edit, D1: Edit, Workers R2 Storage: Edit. You also need the Account ID.

## Demo mode
On `*.github.io`, or when `/api` does not answer, the site runs in demo mode (local browser data). Force it anywhere with `localStorage.abl_force_demo = 1`.

## Security notes
- Passwords: PBKDF2-SHA256 (100,000 iterations, the Workers limit), random salt per user, stored in `credentials`, never returned.
- Session: random id in D1 plus HMAC-signed cookie (HttpOnly, Secure, SameSite=Lax, 30 days).
- Rate limits (D1): login 8 failures/15 min per phone and 30 per IP; code redeem 10 failures/hour per user; register 10/hour per IP.
- Writes require same-origin plus the `x-abl` header.
- Activation codes are stored as SHA-256 hashes; plain codes are shown once at creation.
- Authorization is in `functions/_lib/authz.js` and `policies.js`, enforced per request. Tables `credentials`, `sessions`, `rate_limits`, `activation_codes`, `code_attempts` are not reachable through the table API.

## Test plan (after deploy)
1. `GET /api/health` returns `{ok:true}`.
2. Register a student, log out, log in, wrong password 9 times -> 429.
3. As teacher: create course, lesson, generate codes; as student redeem one (second redeem fails).
4. Student cannot read another student's profile/submissions, cannot read `exam_answer_keys`, cannot set `role` or `score`.
5. Exam: start, submit, score is server-calculated; a second submit fails.
6. Homework upload as student, download as the course teacher, 403 for another student.

## Current deployment
Pages project `abairlegend-site` (direct upload, https://abairlegend-site.pages.dev), D1 `abairlegend` (id in wrangler.toml), SESSION_SECRET set. R2 is not enabled yet: homework upload/download return 503 until the `FILES` binding exists. To redeploy: `wrangler pages deploy . --project-name abairlegend-site --branch main` from a copy without .git.
