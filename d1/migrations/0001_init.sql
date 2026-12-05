-- منصة أ. عمرو وحيد: Cloudflare D1 (SQLite) schema.
-- Apply: wrangler d1 migrations apply abairlegend --remote
-- Notes:
--  * D1 has no Row Level Security. Every rule lives in functions/_lib/policies.js
--    and functions/_lib/rpc.js. Nothing talks to D1 except the Pages Functions.
--  * Foreign keys are enforced by D1. Deleting a course cascades to its lessons,
--    enrollments, codes, homework, exams, etc.
--  * Booleans are 0/1. Dates are ISO-8601 UTC text. JSON columns are TEXT.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS profiles (
  id           TEXT PRIMARY KEY,
  role         TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student','teacher')),
  full_name    TEXT NOT NULL CHECK (length(full_name) BETWEEN 2 AND 120),
  phone        TEXT NOT NULL UNIQUE CHECK (length(phone) = 11 AND phone GLOB '01[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]'),
  parent_phone TEXT CHECK (parent_phone IS NULL OR (length(parent_phone) = 11 AND parent_phone GLOB '01[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]')),
  grade        TEXT,
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- Secrets are kept apart from profiles so no generic query can ever return them.
CREATE TABLE IF NOT EXISTS credentials (
  user_id    TEXT PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  pw_hash    TEXT NOT NULL,          -- base64 PBKDF2-SHA256
  salt       TEXT NOT NULL,          -- base64, 16 random bytes per user
  iterations INTEGER NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  id         TEXT PRIMARY KEY,       -- random 128-bit hex (the cookie also carries an HMAC of it)
  user_id    TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  expires_at TEXT NOT NULL,
  ip         TEXT,
  user_agent TEXT
);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions(user_id);
CREATE INDEX IF NOT EXISTS sessions_exp_idx ON sessions(expires_at);

-- D1-backed counters for rate limiting (login, code redeem).
CREATE TABLE IF NOT EXISTS rate_limits (
  key          TEXT PRIMARY KEY,
  count        INTEGER NOT NULL DEFAULT 0,
  window_start INTEGER NOT NULL      -- unix seconds
);

CREATE TABLE IF NOT EXISTS courses (
  id           TEXT PRIMARY KEY,
  teacher_id   TEXT NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  slug         TEXT UNIQUE,
  title        TEXT NOT NULL,
  description  TEXT,
  grade        TEXT,
  price_egp    REAL NOT NULL DEFAULT 0 CHECK (price_egp >= 0),
  is_published INTEGER NOT NULL DEFAULT 0 CHECK (is_published IN (0,1)),
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS courses_teacher_idx ON courses(teacher_id);

CREATE TABLE IF NOT EXISTS lessons (
  id              TEXT PRIMARY KEY,
  course_id       TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  title           TEXT NOT NULL,
  youtube_id      TEXT,
  position        INTEGER NOT NULL DEFAULT 0,
  duration_sec    INTEGER,
  is_free_preview INTEGER NOT NULL DEFAULT 0 CHECK (is_free_preview IN (0,1)),
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS lessons_course_idx ON lessons(course_id, position);

CREATE TABLE IF NOT EXISTS enrollments (
  id          TEXT PRIMARY KEY,
  student_id  TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  course_id   TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  source      TEXT NOT NULL DEFAULT 'teacher' CHECK (source IN ('activation_code','payment','teacher')),
  enrolled_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  expires_at  TEXT,
  UNIQUE (student_id, course_id)
);
CREATE INDEX IF NOT EXISTS enrollments_course_idx ON enrollments(course_id);

-- Only the SHA-256 hash of a code is stored. The plain code is returned once at creation.
CREATE TABLE IF NOT EXISTS activation_codes (
  id          TEXT PRIMARY KEY,
  course_id   TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  code_hash   TEXT NOT NULL UNIQUE,
  created_by  TEXT NOT NULL REFERENCES profiles(id),
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  expires_at  TEXT,
  redeemed_by TEXT REFERENCES profiles(id),
  redeemed_at TEXT,
  CHECK ((redeemed_by IS NULL) = (redeemed_at IS NULL))
);
CREATE INDEX IF NOT EXISTS activation_codes_course_idx ON activation_codes(course_id);

CREATE TABLE IF NOT EXISTS code_attempts (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  success    INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS code_attempts_user_idx ON code_attempts(user_id, created_at);

CREATE TABLE IF NOT EXISTS lesson_progress (
  student_id  TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  lesson_id   TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  watched_sec INTEGER NOT NULL DEFAULT 0 CHECK (watched_sec >= 0),
  completed   INTEGER NOT NULL DEFAULT 0 CHECK (completed IN (0,1)),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (student_id, lesson_id)
);
CREATE INDEX IF NOT EXISTS lesson_progress_lesson_idx ON lesson_progress(lesson_id);

CREATE TABLE IF NOT EXISTS homework (
  id         TEXT PRIMARY KEY,
  course_id  TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  lesson_id  TEXT REFERENCES lessons(id) ON DELETE SET NULL,
  title      TEXT NOT NULL,
  details    TEXT,
  due_at     TEXT,
  max_score  REAL NOT NULL DEFAULT 10,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS homework_course_idx ON homework(course_id);

CREATE TABLE IF NOT EXISTS homework_submissions (
  id           TEXT PRIMARY KEY,
  homework_id  TEXT NOT NULL REFERENCES homework(id) ON DELETE CASCADE,
  student_id   TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  answer_text  TEXT,
  file_url     TEXT,                 -- R2 object key
  submitted_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  score        REAL,
  feedback     TEXT,
  graded_at    TEXT,
  UNIQUE (homework_id, student_id)
);
CREATE INDEX IF NOT EXISTS submissions_student_idx ON homework_submissions(student_id);

CREATE TABLE IF NOT EXISTS exams (
  id           TEXT PRIMARY KEY,
  course_id    TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  title        TEXT NOT NULL,
  max_score    REAL NOT NULL DEFAULT 100,
  duration_min INTEGER,
  opens_at     TEXT,
  closes_at    TEXT,
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS exams_course_idx ON exams(course_id);

CREATE TABLE IF NOT EXISTS exam_questions (
  id       TEXT PRIMARY KEY,
  exam_id  TEXT NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  position INTEGER NOT NULL DEFAULT 0,
  prompt   TEXT NOT NULL,
  choices  TEXT NOT NULL CHECK (json_valid(choices))   -- JSON array of strings
);
CREATE INDEX IF NOT EXISTS exam_questions_exam_idx ON exam_questions(exam_id, position);

CREATE TABLE IF NOT EXISTS exam_answer_keys (
  question_id   TEXT PRIMARY KEY REFERENCES exam_questions(id) ON DELETE CASCADE,
  correct_index INTEGER NOT NULL CHECK (correct_index >= 0)
);

CREATE TABLE IF NOT EXISTS exam_attempts (
  exam_id     TEXT NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  student_id  TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  started_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  finished_at TEXT,
  answers     TEXT,
  PRIMARY KEY (exam_id, student_id)
);

CREATE TABLE IF NOT EXISTS exam_results (
  id         TEXT PRIMARY KEY,
  exam_id    TEXT NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  score      REAL NOT NULL CHECK (score >= 0),
  taken_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  notes      TEXT,
  UNIQUE (exam_id, student_id)
);
CREATE INDEX IF NOT EXISTS exam_results_student_idx ON exam_results(student_id);

CREATE TABLE IF NOT EXISTS announcements (
  id         TEXT PRIMARY KEY,
  course_id  TEXT REFERENCES courses(id) ON DELETE CASCADE,   -- NULL = everyone
  author_id  TEXT NOT NULL REFERENCES profiles(id),
  title      TEXT NOT NULL,
  body       TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS attendance (
  id           TEXT PRIMARY KEY,
  course_id    TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  student_id   TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  session_date TEXT NOT NULL,
  status       TEXT NOT NULL DEFAULT 'present' CHECK (status IN ('present','absent','late','excused')),
  note         TEXT,
  UNIQUE (course_id, student_id, session_date)
);

CREATE TABLE IF NOT EXISTS payments (
  id          TEXT PRIMARY KEY,
  student_id  TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  course_id   TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  amount_egp  REAL NOT NULL CHECK (amount_egp >= 0),
  method      TEXT NOT NULL CHECK (method IN ('vodafone_cash','instapay','cash','activation_code','other')),
  reference   TEXT,
  proof_url   TEXT,
  status      TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','rejected')),
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  reviewed_at TEXT
);
CREATE INDEX IF NOT EXISTS payments_student_idx ON payments(student_id);
CREATE INDEX IF NOT EXISTS payments_course_idx ON payments(course_id);

CREATE TABLE IF NOT EXISTS subscriptions (
  id         TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  course_id  TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  starts_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  ends_at    TEXT NOT NULL,
  active     INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  payment_id TEXT REFERENCES payments(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS subscriptions_student_idx ON subscriptions(student_id);
