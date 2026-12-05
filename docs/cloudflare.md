# Deploying on Cloudflare (Pages + D1 + KV)

Everything runs on Cloudflare: static site on Pages, `/api/*` as Pages Functions (`functions/`), data in D1, homework uploads in Workers KV (free plan, hard quota, no card). No Supabase, no build step.

## One-time setup

```bash
npm i -g wrangler && wrangler login

# 1. Database and bucket
wrangler d1 create abairlegend            # copy the database_id into wrangler.toml
wrangler kv namespace create FILES          # copy the id into wrangler.toml

# 2. Schema
wrangler d1 migrations apply abairlegend --remote

# 3. Pages project (connect the GitHub repo ABairLegend/site in the dashboard,
#    build command: none, output directory: /)  or:
wrangler pages project create abairlegend-site --production-branch main
```

In the dashboard, Pages project > Settings > Functions, add bindings (they are also read from wrangler.toml):
- D1 database binding `DB` -> `abairlegend`
- KV namespace binding `FILES` -> the namespace created above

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
Create a token with: Account > Cloudflare Pages: Edit, D1: Edit, Workers KV Storage: Edit. You also need the Account ID.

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
Pages project `abairlegend-site` (direct upload, https://abairlegend-site.pages.dev), D1 `abairlegend`, SESSION_SECRET set. Homework files use the KV binding `FILES` (max 20 MiB per file). Until it is bound, upload/download return 503. Redeploy: `wrangler pages deploy . --project-name abairlegend-site --branch main` from a copy without .git.

## Admin panel
`/admin.html` (admin only). Admin is not a database role: an account is an admin when its phone is listed in the `ADMIN_PHONES` secret (comma-separated, `01xxxxxxxxx` or `+20 1xxxxxxxxx`). The person registers normally, then the panel works for them. Set or change it:

```bash
echo "+201070835168" | wrangler pages secret put ADMIN_PHONES --project-name abairlegend-site
```

Admins can list/search users, promote to teacher, demote to student, and deactivate/reactivate (deactivation ends their sessions and blocks login). They cannot change themselves or another admin, so admins can only be added or removed by editing the secret (the last admin cannot be removed through the API). Migration `0002_admin.sql` adds `profiles.active`: `wrangler d1 migrations apply abairlegend --remote`. The `UPDATE profiles SET role='teacher'` bootstrap still works too.
