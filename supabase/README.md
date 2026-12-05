# Backend setup (Supabase free tier)

The site works in **demo mode** (local browser data, any valid phone logs in) until you add two values. Once you do, it switches to real accounts, a real database and real protection on its own.

## 1. Create the project (about 5 minutes)

1. Go to https://supabase.com and sign in (GitHub login works).
2. Click **New project**. Name: `abairlegend`. Pick a region close to Egypt (for example **Frankfurt** or **London**). Set a **database password** and save it in a password manager. Plan: **Free**.
3. Wait until the project finishes starting.

## 2. Turn off email confirmation (required)

Students sign in with a phone number. The site turns it into an internal email (`01xxxxxxxxx@phone.abairlegend.app`) that cannot receive mail, so email confirmation must be off.

**Authentication > Sign In / Providers > Email**: turn **Confirm email** OFF. Leave **Enable Email provider** ON. Save.

Also in **Authentication > Sign In / Providers**, set the minimum password length to 6 (the site asks for 6).

## 3. Run the schema

1. Open **SQL Editor > New query**.
2. Paste the whole content of `supabase/schema.sql` and click **Run**.
3. It is safe to run again later (it is idempotent).

It creates the tables, the Row Level Security rules, the activation code functions, the exam functions and a private `homework` storage bucket.

## 4. The two values to put in the site

**Project Settings > API** (or the **Connect** button):

| Value | Where it goes |
| --- | --- |
| **Project URL** (`https://xxxx.supabase.co`) | `SUPABASE_URL` |
| **anon / publishable key** | `SUPABASE_ANON_KEY` |

Both go in one place: the `CONFIG` block at the top of `assets/js/db.js`. Send them to whoever deploys the site, or edit that block and push to `main`. GitHub Pages republishes in about a minute.

## 5. Make the teacher account

1. Open the site, go to **register**, and create the teacher's account with the teacher's phone number like a normal student.
2. In the SQL Editor run (use the teacher's phone):

```sql
update public.profiles set role = 'teacher' where phone = '01XXXXXXXXX';
```

3. Sign in again. The account now opens `teacher.html`. The role can only be set this way. A user cannot give it to themselves from the website.

## 6. Forgot password

There is no email, so reset is manual: the student messages the teacher on WhatsApp (the forgot page opens that chat), then in **Authentication > Users** open the user (`01xxxxxxxxx@phone.abairlegend.app`) and set a new password.

## What to keep secret

- **Database password**: never put it in the site or in git.
- **`service_role` key** (Project Settings > API): never put it in the site. It bypasses all security rules.
- The **anon / publishable key and the project URL are public by design**. They are visible in the browser. Safety comes from the Row Level Security rules in `schema.sql`, not from hiding them.

## Security notes

- `teacher.html` and `dashboard.html` hide themselves from signed-out users, but that is only convenience. The real lock is in the database: a student can never read other students' data, activation codes, exam answers or grades.
- Activation codes are stored only as SHA-256 hashes. The plain codes are shown once, when the teacher generates them. Each code works once, is tied to one course, and a student gets blocked for an hour after 10 wrong tries.
- Exam answers are never sent to the browser. Grading runs on the server.

## Not connected yet

- `course.html` still plays its built-in demo lessons. Lessons the teacher adds are saved (and counted) but the player page does not list them yet.
- Lesson "completed" buttons on `course.html` are visual only for now.
- Announcements, attendance, payments and subscriptions have tables and security rules but no screens yet.
