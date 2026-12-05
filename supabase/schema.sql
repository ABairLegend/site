-- =====================================================================
-- منصة أ. عمرو وحيد: Supabase schema (Postgres + Auth + RLS)
-- Idempotent: safe to run more than once in the Supabase SQL Editor.
--
-- Identity: students sign in with a phone number. The site turns the phone
-- into a synthetic email (<phone>@phone.abairlegend.app) for Supabase Auth,
-- so "Confirm email" must be OFF (see supabase/README.md).
-- Roles: 'student' (default, assigned by trigger) and 'teacher'. The teacher
-- role can only be granted from the SQL Editor / service role, never by a user.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------- enums ----------
do $$ begin create type public.user_role as enum ('student','teacher');
exception when duplicate_object then null; end $$;
do $$ begin create type public.payment_method as enum ('vodafone_cash','instapay','cash','activation_code','other');
exception when duplicate_object then null; end $$;
do $$ begin create type public.payment_status as enum ('pending','confirmed','rejected');
exception when duplicate_object then null; end $$;
do $$ begin create type public.attendance_status as enum ('present','absent','late','excused');
exception when duplicate_object then null; end $$;
do $$ begin create type public.enrollment_source as enum ('activation_code','payment','teacher');
exception when duplicate_object then null; end $$;

-- ---------- tables ----------

-- One row per auth user. id = auth.users.id.
create table if not exists public.profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  role         public.user_role not null default 'student',
  full_name    text not null check (char_length(full_name) between 2 and 120),
  phone        text not null unique check (phone ~ '^01[0-9]{9}$'),
  parent_phone text check (parent_phone is null or parent_phone ~ '^01[0-9]{9}$'),
  grade        text,
  created_at   timestamptz not null default now()
);
comment on table public.profiles is 'Students and teachers. role is never writable by the user (column grants + trigger).';

create table if not exists public.courses (
  id           uuid primary key default gen_random_uuid(),
  teacher_id   uuid not null references public.profiles(id) on delete restrict,
  slug         text unique,
  title        text not null,
  description  text,
  grade        text,
  price_egp    numeric(10,2) not null default 0 check (price_egp >= 0),
  is_published boolean not null default false,
  created_at   timestamptz not null default now()
);

create table if not exists public.lessons (
  id           uuid primary key default gen_random_uuid(),
  course_id    uuid not null references public.courses(id) on delete cascade,
  title        text not null,
  youtube_id   text,
  position     int  not null default 0,
  duration_sec int,
  is_free_preview boolean not null default false,
  created_at   timestamptz not null default now()
);
create index if not exists lessons_course_idx on public.lessons(course_id, position);

create table if not exists public.enrollments (
  id          uuid primary key default gen_random_uuid(),
  student_id  uuid not null references public.profiles(id) on delete cascade,
  course_id   uuid not null references public.courses(id) on delete cascade,
  source      public.enrollment_source not null default 'teacher',
  enrolled_at timestamptz not null default now(),
  expires_at  timestamptz,
  unique (student_id, course_id)
);
create index if not exists enrollments_course_idx on public.enrollments(course_id);
create index if not exists enrollments_student_idx on public.enrollments(student_id);

-- Activation codes: only the SHA-256 hash is stored. The plain code is shown
-- once to the teacher when generated (create_activation_codes) and never again.
create table if not exists public.activation_codes (
  id          uuid primary key default gen_random_uuid(),
  course_id   uuid not null references public.courses(id) on delete cascade,
  code_hash   text not null unique,
  created_by  uuid not null references public.profiles(id),
  created_at  timestamptz not null default now(),
  expires_at  timestamptz,
  redeemed_by uuid references public.profiles(id),
  redeemed_at timestamptz,
  check ((redeemed_by is null) = (redeemed_at is null))
);
create index if not exists activation_codes_course_idx on public.activation_codes(course_id);

-- Failed redemption attempts, used to rate-limit code guessing.
create table if not exists public.code_attempts (
  id         bigserial primary key,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  success    boolean not null,
  created_at timestamptz not null default now()
);
create index if not exists code_attempts_user_idx on public.code_attempts(user_id, created_at desc);

create table if not exists public.lesson_progress (
  student_id   uuid not null references public.profiles(id) on delete cascade,
  lesson_id    uuid not null references public.lessons(id) on delete cascade,
  watched_sec  int not null default 0 check (watched_sec >= 0),
  completed    boolean not null default false,
  updated_at   timestamptz not null default now(),
  primary key (student_id, lesson_id)
);

create table if not exists public.homework (
  id         uuid primary key default gen_random_uuid(),
  course_id  uuid not null references public.courses(id) on delete cascade,
  lesson_id  uuid references public.lessons(id) on delete set null,
  title      text not null,
  details    text,
  due_at     timestamptz,
  max_score  numeric(6,2) not null default 10,
  created_at timestamptz not null default now()
);

create table if not exists public.homework_submissions (
  id          uuid primary key default gen_random_uuid(),
  homework_id uuid not null references public.homework(id) on delete cascade,
  student_id  uuid not null references public.profiles(id) on delete cascade,
  answer_text text,
  file_url    text,
  submitted_at timestamptz not null default now(),
  score       numeric(6,2),
  feedback    text,
  graded_at   timestamptz,
  unique (homework_id, student_id)
);

create table if not exists public.exams (
  id           uuid primary key default gen_random_uuid(),
  course_id    uuid not null references public.courses(id) on delete cascade,
  title        text not null,
  max_score    numeric(6,2) not null default 100,
  duration_min int,
  opens_at     timestamptz,
  closes_at    timestamptz,
  created_at   timestamptz not null default now()
);

create table if not exists public.exam_results (
  id         uuid primary key default gen_random_uuid(),
  exam_id    uuid not null references public.exams(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  score      numeric(6,2) not null check (score >= 0),
  taken_at   timestamptz not null default now(),
  notes      text,
  unique (exam_id, student_id)
);

create table if not exists public.announcements (
  id         uuid primary key default gen_random_uuid(),
  course_id  uuid references public.courses(id) on delete cascade, -- null = for everyone
  author_id  uuid not null references public.profiles(id),
  title      text not null,
  body       text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.attendance (
  id         uuid primary key default gen_random_uuid(),
  course_id  uuid not null references public.courses(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  session_date date not null,
  status     public.attendance_status not null default 'present',
  note       text,
  unique (course_id, student_id, session_date)
);

-- Payments (Vodafone Cash / Instapay / cash). A student records a pending
-- payment; the course's teacher confirms it, which enrolls the student.
create table if not exists public.payments (
  id         uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  course_id  uuid not null references public.courses(id) on delete cascade,
  amount_egp numeric(10,2) not null check (amount_egp >= 0),
  method     public.payment_method not null,
  reference  text,
  proof_url  text,
  status     public.payment_status not null default 'pending',
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);

create table if not exists public.subscriptions (
  id         uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  course_id  uuid not null references public.courses(id) on delete cascade,
  starts_at  timestamptz not null default now(),
  ends_at    timestamptz not null,
  active     boolean not null default true,
  payment_id uuid references public.payments(id) on delete set null
);

-- Exam content. Questions are readable only after the student starts the exam;
-- the answer key lives in a separate teacher-only table and is used by submit_exam().
create table if not exists public.exam_questions (
  id         uuid primary key default gen_random_uuid(),
  exam_id    uuid not null references public.exams(id) on delete cascade,
  position   int not null default 0,
  prompt     text not null,
  choices    jsonb not null check (jsonb_typeof(choices) = 'array')
);
create index if not exists exam_questions_exam_idx on public.exam_questions(exam_id, position);

create table if not exists public.exam_answer_keys (
  question_id   uuid primary key references public.exam_questions(id) on delete cascade,
  correct_index int not null check (correct_index >= 0)
);

-- One attempt per student per exam; created by start_exam(), closed by submit_exam().
create table if not exists public.exam_attempts (
  exam_id     uuid not null references public.exams(id) on delete cascade,
  student_id  uuid not null references public.profiles(id) on delete cascade,
  started_at  timestamptz not null default now(),
  finished_at timestamptz,
  answers     jsonb,
  primary key (exam_id, student_id)
);

-- ---------- helper functions (SECURITY DEFINER avoids RLS recursion) ----------
create or replace function public.is_teacher() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'teacher');
$$;

create or replace function public.teaches_course(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.courses where id = cid and teacher_id = auth.uid());
$$;

create or replace function public.is_enrolled(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.enrollments
                 where course_id = cid and student_id = auth.uid()
                   and (expires_at is null or expires_at > now()));
$$;

-- true if the current teacher teaches any course this student is enrolled in
create or replace function public.teaches_student(sid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.enrollments e join public.courses c on c.id = e.course_id
                 where e.student_id = sid and c.teacher_id = auth.uid());
$$;

create or replace function public.course_of_homework(hid uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select course_id from public.homework where id = hid;
$$;
create or replace function public.course_of_exam(eid uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select course_id from public.exams where id = eid;
$$;
create or replace function public.course_of_lesson(lid uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select course_id from public.lessons where id = lid;
$$;

-- ---------- triggers ----------

-- New auth user -> profile. Role is ALWAYS 'student' here; metadata cannot choose it.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  insert into public.profiles (id, role, full_name, phone, parent_phone, grade)
  values (new.id, 'student',
          coalesce(nullif(trim(m->>'full_name'), ''), 'طالب'),
          m->>'phone',
          nullif(m->>'parent_phone', ''),
          nullif(m->>'grade', ''));
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Belt and braces: nobody signed in through the API can change a role.
create or replace function public.guard_profile_update() returns trigger
language plpgsql as $$
begin
  if new.role is distinct from old.role and auth.uid() is not null then
    raise exception 'role cannot be changed from the client';
  end if;
  if new.phone is distinct from old.phone and auth.uid() is not null then
    raise exception 'phone cannot be changed from the client';
  end if;
  return new;
end $$;
drop trigger if exists profiles_guard on public.profiles;
create trigger profiles_guard before update on public.profiles
  for each row execute function public.guard_profile_update();

-- Students may not grade themselves; only the course teacher sets score/feedback.
create or replace function public.guard_submission_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null
     and not public.teaches_course(public.course_of_homework(new.homework_id)) then
    new.score := old.score;
    new.feedback := old.feedback;
    new.graded_at := old.graded_at;
    new.student_id := old.student_id;
    new.homework_id := old.homework_id;
  elsif auth.uid() is not null and (new.score is distinct from old.score) then
    new.graded_at := now();
  end if;
  return new;
end $$;
drop trigger if exists submissions_guard on public.homework_submissions;
create trigger submissions_guard before update on public.homework_submissions
  for each row execute function public.guard_submission_update();

-- Confirmed payment -> enrollment (and stamp review time).
create or replace function public.on_payment_review() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status then
    new.reviewed_at := now();
    if new.status = 'confirmed' then
      insert into public.enrollments (student_id, course_id, source)
      values (new.student_id, new.course_id, 'payment')
      on conflict (student_id, course_id) do nothing;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists payments_review on public.payments;
create trigger payments_review before update on public.payments
  for each row execute function public.on_payment_review();

-- ---------- activation code RPCs ----------

-- Teacher: generate n single-use codes for one of their courses.
-- Returns the PLAIN codes once; only hashes are stored.
create or replace function public.create_activation_codes(p_course_id uuid, p_count int default 10, p_valid_days int default null)
returns table (code text)
language plpgsql security definer set search_path = public, extensions as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  c text; i int; j int; b bytea;
begin
  if not public.is_teacher() or not public.teaches_course(p_course_id) then
    raise exception 'not allowed';
  end if;
  if p_count < 1 or p_count > 200 then raise exception 'count must be 1..200'; end if;
  for i in 1..p_count loop
    loop
      b := gen_random_bytes(10);
      c := '';
      for j in 0..9 loop
        c := c || substr(alphabet, (get_byte(b, j) % 32) + 1, 1);
      end loop;
      begin
        insert into public.activation_codes (course_id, code_hash, created_by, expires_at)
        values (p_course_id, encode(digest(c, 'sha256'), 'hex'), auth.uid(),
                case when p_valid_days is null then null else now() + make_interval(days => p_valid_days) end);
        exit;
      exception when unique_violation then null; -- regenerate on the (absurdly rare) collision
      end;
    end loop;
    code := c;
    return next;
  end loop;
end $$;

-- Student: redeem a code once. Rate limited: 10 failed tries per hour.
create or replace function public.redeem_activation_code(p_code text)
returns uuid  -- course_id enrolled
language plpgsql security definer set search_path = public, extensions as $$
declare
  uid uuid := auth.uid();
  h text; r public.activation_codes;
begin
  if uid is null then raise exception 'login required'; end if;
  if (select count(*) from public.code_attempts
      where user_id = uid and not success and created_at > now() - interval '1 hour') >= 10 then
    raise exception 'too many attempts, try again later';
  end if;
  h := encode(digest(upper(trim(coalesce(p_code,''))), 'sha256'), 'hex');
  select * into r from public.activation_codes where code_hash = h for update;
  if not found or r.redeemed_by is not null or (r.expires_at is not null and r.expires_at < now()) then
    insert into public.code_attempts (user_id, success) values (uid, false);
    raise exception 'invalid or used code';
  end if;
  update public.activation_codes set redeemed_by = uid, redeemed_at = now() where id = r.id;
  insert into public.enrollments (student_id, course_id, source)
  values (uid, r.course_id, 'activation_code')
  on conflict (student_id, course_id) do nothing;
  insert into public.code_attempts (user_id, success) values (uid, true);
  return r.course_id;
end $$;

-- Teacher: list their codes WITHOUT the secret (hash never leaves the server).
create or replace function public.list_activation_codes(p_course_id uuid)
returns table (id uuid, created_at timestamptz, expires_at timestamptz, redeemed_at timestamptz, redeemed_by_name text)
language sql stable security definer set search_path = public as $$
  select a.id, a.created_at, a.expires_at, a.redeemed_at, p.full_name
  from public.activation_codes a left join public.profiles p on p.id = a.redeemed_by
  where a.course_id = p_course_id and public.is_teacher() and public.teaches_course(p_course_id)
  order by a.created_at desc;
$$;

revoke all on function public.create_activation_codes(uuid,int,int) from public, anon;
revoke all on function public.redeem_activation_code(text) from public, anon;
revoke all on function public.list_activation_codes(uuid) from public, anon;
grant execute on function public.create_activation_codes(uuid,int,int) to authenticated;
grant execute on function public.redeem_activation_code(text) to authenticated;
grant execute on function public.list_activation_codes(uuid) to authenticated;


-- Teacher: revoke (delete) an unused code of their course.
create or replace function public.revoke_activation_code(p_code_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare cid uuid;
begin
  select course_id into cid from public.activation_codes where id = p_code_id;
  if cid is null or not public.is_teacher() or not public.teaches_course(cid) then
    raise exception 'not allowed';
  end if;
  delete from public.activation_codes where id = p_code_id and redeemed_by is null;
end $$;

-- Student: start an exam (once). Returns started_at.
create or replace function public.start_exam(p_exam_id uuid) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare e public.exams; t timestamptz;
begin
  select * into e from public.exams where id = p_exam_id;
  if not found or not public.is_enrolled(e.course_id) then raise exception 'not allowed'; end if;
  if e.opens_at is not null and e.opens_at > now() then raise exception 'exam not open yet'; end if;
  if e.closes_at is not null and e.closes_at < now() then raise exception 'exam closed'; end if;
  insert into public.exam_attempts (exam_id, student_id) values (p_exam_id, auth.uid())
  on conflict (exam_id, student_id) do nothing;
  select started_at into t from public.exam_attempts where exam_id = p_exam_id and student_id = auth.uid();
  return t;
end $$;

-- Student: submit answers {"<question_id>": <choice_index>, ...}. Graded on the server.
create or replace function public.submit_exam(p_exam_id uuid, p_answers jsonb) returns numeric
language plpgsql security definer set search_path = public as $$
declare e public.exams; a public.exam_attempts; total int; right_n int; sc numeric;
begin
  select * into e from public.exams where id = p_exam_id;
  select * into a from public.exam_attempts where exam_id = p_exam_id and student_id = auth.uid() for update;
  if e.id is null or a.exam_id is null or not public.is_enrolled(e.course_id) then raise exception 'not allowed'; end if;
  if a.finished_at is not null then raise exception 'already submitted'; end if;
  if e.duration_min is not null and now() > a.started_at + make_interval(mins => e.duration_min) + interval '2 minutes' then
    raise exception 'time is over';
  end if;
  select count(*) into total from public.exam_questions where exam_id = p_exam_id;
  select count(*) into right_n
    from public.exam_questions q join public.exam_answer_keys k on k.question_id = q.id
   where q.exam_id = p_exam_id and (p_answers ->> q.id::text) = k.correct_index::text;
  sc := case when total = 0 then 0 else round(e.max_score * right_n / total, 2) end;
  update public.exam_attempts set finished_at = now(), answers = p_answers where exam_id = p_exam_id and student_id = auth.uid();
  insert into public.exam_results (exam_id, student_id, score) values (p_exam_id, auth.uid(), sc)
  on conflict (exam_id, student_id) do nothing;
  return sc;
end $$;

revoke all on function public.revoke_activation_code(uuid) from public, anon;
revoke all on function public.start_exam(uuid) from public, anon;
revoke all on function public.submit_exam(uuid, jsonb) from public, anon;
grant execute on function public.revoke_activation_code(uuid) to authenticated;
grant execute on function public.start_exam(uuid) to authenticated;
grant execute on function public.submit_exam(uuid, jsonb) to authenticated;


-- Teacher: ALL their codes in one call (no secret), used by the dashboard.
create or replace function public.list_all_activation_codes()
returns table (id uuid, course_id uuid, created_at timestamptz, expires_at timestamptz, redeemed_at timestamptz, redeemed_by_name text)
language sql stable security definer set search_path = public as $$
  select a.id, a.course_id, a.created_at, a.expires_at, a.redeemed_at, p.full_name
  from public.activation_codes a
  join public.courses c on c.id = a.course_id and c.teacher_id = auth.uid()
  left join public.profiles p on p.id = a.redeemed_by
  where public.is_teacher()
  order by a.created_at desc;
$$;

-- One round trip per dashboard. SECURITY INVOKER: Row Level Security still
-- decides what each row set contains for the caller.
create or replace function public.student_dashboard() returns jsonb
language sql stable security invoker set search_path = public as $$
  select jsonb_build_object(
    'profile',     (select to_jsonb(p) from public.profiles p where p.id = auth.uid()),
    'courses',     coalesce((select jsonb_agg(to_jsonb(c)) from public.courses c), '[]'::jsonb),
    'enrollments', coalesce((select jsonb_agg(to_jsonb(e)) from public.enrollments e where e.student_id = auth.uid()), '[]'::jsonb),
    'lessons',     coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'course_id', l.course_id)) from public.lessons l), '[]'::jsonb),
    'progress',    coalesce((select jsonb_agg(to_jsonb(x)) from public.lesson_progress x where x.student_id = auth.uid()), '[]'::jsonb),
    'exams',       coalesce((select jsonb_agg(to_jsonb(x)) from public.exams x), '[]'::jsonb),
    'results',     coalesce((select jsonb_agg(to_jsonb(x)) from public.exam_results x where x.student_id = auth.uid()), '[]'::jsonb),
    'attempts',    coalesce((select jsonb_agg(to_jsonb(x)) from public.exam_attempts x where x.student_id = auth.uid()), '[]'::jsonb),
    'homework',    coalesce((select jsonb_agg(to_jsonb(x)) from public.homework x), '[]'::jsonb),
    'submissions', coalesce((select jsonb_agg(to_jsonb(x)) from public.homework_submissions x where x.student_id = auth.uid()), '[]'::jsonb)
  );
$$;

create or replace function public.teacher_dashboard() returns jsonb
language sql stable security invoker set search_path = public as $$
  select jsonb_build_object(
    'profile',     (select to_jsonb(p) from public.profiles p where p.id = auth.uid()),
    'courses',     coalesce((select jsonb_agg(to_jsonb(c) order by c.created_at) from public.courses c where c.teacher_id = auth.uid()), '[]'::jsonb),
    'enrollments', coalesce((select jsonb_agg(to_jsonb(e) order by e.enrolled_at desc) from public.enrollments e), '[]'::jsonb),
    'profiles',    coalesce((select jsonb_agg(to_jsonb(p)) from public.profiles p), '[]'::jsonb),
    'lessons',     coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'course_id', l.course_id, 'title', l.title, 'youtube_id', l.youtube_id, 'position', l.position, 'is_free_preview', l.is_free_preview)) from public.lessons l), '[]'::jsonb),
    'homework',    coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from public.homework x), '[]'::jsonb),
    'submissions', coalesce((select jsonb_agg(to_jsonb(x) order by x.submitted_at desc) from public.homework_submissions x), '[]'::jsonb),
    'exams',       coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from public.exams x), '[]'::jsonb),
    'codes',       coalesce((select jsonb_agg(to_jsonb(k)) from public.list_all_activation_codes() k), '[]'::jsonb)
  );
$$;

revoke all on function public.list_all_activation_codes() from public, anon;
revoke all on function public.student_dashboard() from public, anon;
revoke all on function public.teacher_dashboard() from public, anon;
grant execute on function public.list_all_activation_codes() to authenticated;
grant execute on function public.student_dashboard() to authenticated;
grant execute on function public.teacher_dashboard() to authenticated;

-- ---------- Row Level Security ----------
alter table public.profiles             enable row level security;
alter table public.courses              enable row level security;
alter table public.lessons              enable row level security;
alter table public.enrollments          enable row level security;
alter table public.activation_codes     enable row level security;
alter table public.code_attempts        enable row level security;
alter table public.lesson_progress      enable row level security;
alter table public.homework             enable row level security;
alter table public.homework_submissions enable row level security;
alter table public.exams                enable row level security;
alter table public.exam_results         enable row level security;
alter table public.announcements        enable row level security;
alter table public.attendance           enable row level security;
alter table public.payments             enable row level security;
alter table public.subscriptions        enable row level security;

-- profiles: own row, or a teacher sees students enrolled in their courses.
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.teaches_student(id));
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
-- no insert policy (trigger creates rows), no delete policy.

-- courses: published ones are public catalog; teacher owns/manages theirs.
drop policy if exists courses_select on public.courses;
create policy courses_select on public.courses for select to anon, authenticated
  using (is_published or teacher_id = auth.uid());
drop policy if exists courses_insert on public.courses;
create policy courses_insert on public.courses for insert to authenticated
  with check (public.is_teacher() and teacher_id = auth.uid());
drop policy if exists courses_update on public.courses;
create policy courses_update on public.courses for update to authenticated
  using (teacher_id = auth.uid() and public.is_teacher())
  with check (teacher_id = auth.uid() and public.is_teacher());
drop policy if exists courses_delete on public.courses;
create policy courses_delete on public.courses for delete to authenticated
  using (teacher_id = auth.uid() and public.is_teacher());

-- lessons: enrolled students, free previews of published courses, the teacher.
drop policy if exists lessons_select on public.lessons;
create policy lessons_select on public.lessons for select to anon, authenticated
  using (public.teaches_course(course_id)
         or public.is_enrolled(course_id)
         or (is_free_preview and exists (select 1 from public.courses c where c.id = course_id and c.is_published)));
drop policy if exists lessons_write on public.lessons;
create policy lessons_write on public.lessons for all to authenticated
  using (public.teaches_course(course_id)) with check (public.teaches_course(course_id));

-- enrollments: own rows; teacher sees/manages their courses'.
drop policy if exists enrollments_select on public.enrollments;
create policy enrollments_select on public.enrollments for select to authenticated
  using (student_id = auth.uid() or public.teaches_course(course_id));
drop policy if exists enrollments_teacher_write on public.enrollments;
create policy enrollments_teacher_write on public.enrollments for all to authenticated
  using (public.teaches_course(course_id)) with check (public.teaches_course(course_id));
-- Students cannot insert enrollments: only redeem_activation_code() / confirmed payment can.

-- activation_codes: NO policies for students/anon => unreadable. Teachers use
-- create_activation_codes / list_activation_codes. Direct table access revoked below.
-- code_attempts: no policies => server-side only.

-- lesson_progress
drop policy if exists progress_select on public.lesson_progress;
create policy progress_select on public.lesson_progress for select to authenticated
  using (student_id = auth.uid() or public.teaches_course(public.course_of_lesson(lesson_id)));
drop policy if exists progress_write on public.lesson_progress;
create policy progress_write on public.lesson_progress for insert to authenticated
  with check (student_id = auth.uid()
              and (public.is_enrolled(public.course_of_lesson(lesson_id))
                   or public.teaches_course(public.course_of_lesson(lesson_id))));
drop policy if exists progress_update on public.lesson_progress;
create policy progress_update on public.lesson_progress for update to authenticated
  using (student_id = auth.uid()) with check (student_id = auth.uid());

-- homework
drop policy if exists homework_select on public.homework;
create policy homework_select on public.homework for select to authenticated
  using (public.is_enrolled(course_id) or public.teaches_course(course_id));
drop policy if exists homework_write on public.homework;
create policy homework_write on public.homework for all to authenticated
  using (public.teaches_course(course_id)) with check (public.teaches_course(course_id));

-- homework_submissions (grading is protected by the guard trigger)
drop policy if exists submissions_select on public.homework_submissions;
create policy submissions_select on public.homework_submissions for select to authenticated
  using (student_id = auth.uid() or public.teaches_course(public.course_of_homework(homework_id)));
drop policy if exists submissions_insert on public.homework_submissions;
create policy submissions_insert on public.homework_submissions for insert to authenticated
  with check (student_id = auth.uid()
              and public.is_enrolled(public.course_of_homework(homework_id))
              and score is null and feedback is null);
drop policy if exists submissions_update on public.homework_submissions;
create policy submissions_update on public.homework_submissions for update to authenticated
  using (student_id = auth.uid() or public.teaches_course(public.course_of_homework(homework_id)))
  with check (student_id = auth.uid() or public.teaches_course(public.course_of_homework(homework_id)));

-- exams / results
drop policy if exists exams_select on public.exams;
create policy exams_select on public.exams for select to authenticated
  using (public.is_enrolled(course_id) or public.teaches_course(course_id));
drop policy if exists exams_write on public.exams;
create policy exams_write on public.exams for all to authenticated
  using (public.teaches_course(course_id)) with check (public.teaches_course(course_id));
drop policy if exists results_select on public.exam_results;
create policy results_select on public.exam_results for select to authenticated
  using (student_id = auth.uid() or public.teaches_course(public.course_of_exam(exam_id)));
drop policy if exists results_write on public.exam_results;
create policy results_write on public.exam_results for all to authenticated
  using (public.teaches_course(public.course_of_exam(exam_id)))
  with check (public.teaches_course(public.course_of_exam(exam_id)));
-- (students cannot write results; scores are entered by the teacher)

-- announcements: site-wide (course_id null) for any signed-in user, else enrolled/teacher.
drop policy if exists announcements_select on public.announcements;
create policy announcements_select on public.announcements for select to authenticated
  using (course_id is null or public.is_enrolled(course_id) or public.teaches_course(course_id));
drop policy if exists announcements_write on public.announcements;
create policy announcements_write on public.announcements for all to authenticated
  using (public.is_teacher() and author_id = auth.uid()
         and (course_id is null or public.teaches_course(course_id)))
  with check (public.is_teacher() and author_id = auth.uid()
         and (course_id is null or public.teaches_course(course_id)));

-- attendance: teacher writes, student reads own.
drop policy if exists attendance_select on public.attendance;
create policy attendance_select on public.attendance for select to authenticated
  using (student_id = auth.uid() or public.teaches_course(course_id));
drop policy if exists attendance_write on public.attendance;
create policy attendance_write on public.attendance for all to authenticated
  using (public.teaches_course(course_id)) with check (public.teaches_course(course_id));

-- payments: student creates own PENDING record and reads own; course teacher reviews.
drop policy if exists payments_select on public.payments;
create policy payments_select on public.payments for select to authenticated
  using (student_id = auth.uid() or public.teaches_course(course_id));
drop policy if exists payments_insert on public.payments;
create policy payments_insert on public.payments for insert to authenticated
  with check (student_id = auth.uid() and status = 'pending');
drop policy if exists payments_review on public.payments;
create policy payments_review on public.payments for update to authenticated
  using (public.teaches_course(course_id)) with check (public.teaches_course(course_id));

-- subscriptions: read own; teacher manages their courses'.
drop policy if exists subs_select on public.subscriptions;
create policy subs_select on public.subscriptions for select to authenticated
  using (student_id = auth.uid() or public.teaches_course(course_id));
drop policy if exists subs_write on public.subscriptions;
create policy subs_write on public.subscriptions for all to authenticated
  using (public.teaches_course(course_id)) with check (public.teaches_course(course_id));


-- exam content
alter table public.exam_questions   enable row level security;
alter table public.exam_answer_keys enable row level security;
alter table public.exam_attempts    enable row level security;

drop policy if exists questions_select on public.exam_questions;
create policy questions_select on public.exam_questions for select to authenticated
  using (public.teaches_course(public.course_of_exam(exam_id))
         or exists (select 1 from public.exam_attempts a
                    where a.exam_id = exam_questions.exam_id and a.student_id = auth.uid()
                      and public.is_enrolled(public.course_of_exam(exam_questions.exam_id))));
drop policy if exists questions_write on public.exam_questions;
create policy questions_write on public.exam_questions for all to authenticated
  using (public.teaches_course(public.course_of_exam(exam_id)))
  with check (public.teaches_course(public.course_of_exam(exam_id)));

-- answer keys: teacher only, students can never read them
drop policy if exists keys_teacher on public.exam_answer_keys;
create policy keys_teacher on public.exam_answer_keys for all to authenticated
  using (exists (select 1 from public.exam_questions q where q.id = question_id
                 and public.teaches_course(public.course_of_exam(q.exam_id))))
  with check (exists (select 1 from public.exam_questions q where q.id = question_id
                 and public.teaches_course(public.course_of_exam(q.exam_id))));

-- attempts: read own (writes only through start_exam/submit_exam); teacher reads theirs
drop policy if exists attempts_select on public.exam_attempts;
create policy attempts_select on public.exam_attempts for select to authenticated
  using (student_id = auth.uid() or public.teaches_course(public.course_of_exam(exam_id)));
revoke insert, update, delete on public.exam_attempts from authenticated;

-- ---------- Storage: homework uploads (private bucket) ----------
-- Path convention: <student_uuid>/<homework_uuid>/<filename>
insert into storage.buckets (id, name, public, file_size_limit)
values ('homework', 'homework', false, 10485760)
on conflict (id) do nothing;

drop policy if exists homework_files_insert on storage.objects;
create policy homework_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'homework' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists homework_files_select on storage.objects;
create policy homework_files_select on storage.objects for select to authenticated
  using (bucket_id = 'homework' and (
    (storage.foldername(name))[1] = auth.uid()::text
    or exists (select 1 from public.homework_submissions s
               where s.file_url = storage.objects.name
                 and public.teaches_course(public.course_of_homework(s.homework_id)))));
drop policy if exists homework_files_delete on storage.objects;
create policy homework_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'homework' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------- grants (defense in depth on top of RLS) ----------
-- Secret tables: no direct API access at all.
revoke all on public.activation_codes from anon, authenticated;
revoke all on public.code_attempts    from anon, authenticated;
revoke all on public.exam_answer_keys from anon;

-- Logged-out visitors: only the public catalog and free-preview lessons.
revoke all on all tables in schema public from anon;
grant select on public.courses, public.lessons to anon;

-- profiles: users may edit only these columns (role/phone/id are not included).
revoke insert, delete, update on public.profiles from anon, authenticated;
grant update (full_name, parent_phone, grade) on public.profiles to authenticated;

-- payments: students insert; reviewers (teachers) may only change status.
revoke update on public.payments from authenticated;
grant update (status) on public.payments to authenticated;

-- submissions: students never write score fields directly (trigger also enforces).
revoke insert, update on public.homework_submissions from authenticated;
grant insert (homework_id, student_id, answer_text, file_url) on public.homework_submissions to authenticated;
grant update (answer_text, file_url, score, feedback) on public.homework_submissions to authenticated;

-- =====================================================================
-- To make someone the teacher (run in SQL Editor, never from the website):
--   update public.profiles set role = 'teacher' where phone = '01XXXXXXXXX';
-- =====================================================================
