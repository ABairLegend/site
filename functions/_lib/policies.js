// Table API with authorization (the replacement for Row Level Security).
// Each table declares: which columns exist, who may read which rows (select
// scope), what an insert may contain, which columns an update may touch and
// for which rows, and who may delete. Anything not declared is denied.
import { fail, uuid, nowIso, str, reqStr, num, bool01, PHONE_RE } from "./core.js";
import { requireUser, requireTeacher, teachesCourse, isEnrolled, courseOfHomework, courseOfExam, courseOfLesson, mustTeach, teachesSql, enrolledSql, or, DENY } from "./authz.js";

const ALL = "id";
const own = (col, u) => [`${col} = ?`, [u.id]];

export const TABLES = {
  profiles: {
    cols: ["id", "role", "full_name", "phone", "parent_phone", "grade", "created_at"],
    select: (u) => {
      if (!u) return DENY;
      if (u.role === "teacher") return or(own("id", u), ["id IN (SELECT e.student_id FROM enrollments e JOIN courses c ON c.id = e.course_id WHERE c.teacher_id = ?)", [u.id]]);
      return own("id", u);
    },
    updateCols: () => ["full_name", "parent_phone", "grade"],       // never role / phone / id
    updateScope: (u) => (u ? own("id", u) : DENY),
    clean: { full_name: (v) => reqStr(v, 120, "الاسم"), parent_phone: (v) => { const s = str(v, 11, "رقم ولي الأمر"); if (s && !PHONE_RE.test(s)) fail(400, "رقم ولي الأمر غير صحيح"); return s || null; }, grade: (v) => str(v, 20, "الصف") },
  },

  courses: {
    cols: ["id", "teacher_id", "slug", "title", "description", "grade", "price_egp", "is_published", "created_at"],
    bool: ["is_published"], anon: true,
    select: (u) => (u && u.role === "teacher" ? or(["is_published = 1", []], own("teacher_id", u)) : ["is_published = 1", []]),
    insert: async (env, u, r) => {
      requireTeacher(u);
      return { teacher_id: u.id, slug: str(r.slug, 80, "الرابط") || null, title: reqStr(r.title, 200, "اسم الكورس"), description: str(r.description, 5000, "الوصف") || "", grade: str(r.grade, 20, "الصف"), price_egp: num(r.price_egp ?? 0, "السعر", { min: 0, max: 1e7 }), is_published: bool01(r.is_published) };
    },
    updateCols: (u) => (u && u.role === "teacher" ? ["title", "slug", "description", "grade", "price_egp", "is_published"] : []),
    updateScope: (u) => (u && u.role === "teacher" ? own("teacher_id", u) : DENY),
    clean: { title: (v) => reqStr(v, 200, "اسم الكورس"), slug: (v) => str(v, 80, "الرابط") || null, description: (v) => str(v, 5000, "الوصف") || "", grade: (v) => str(v, 20, "الصف"), price_egp: (v) => num(v, "السعر", { min: 0, max: 1e7 }), is_published: bool01 },
    deleteScope: (u) => (u && u.role === "teacher" ? own("teacher_id", u) : DENY),
  },

  lessons: {
    cols: ["id", "course_id", "title", "youtube_id", "position", "duration_sec", "is_free_preview", "created_at"],
    bool: ["is_free_preview"], anon: true,
    // The outline (titles, order) of published courses is public; the video id is only
    // returned to enrolled students, the course teacher, or for free-preview lessons.
    select: (u) => {
      const pub = ["course_id IN (SELECT id FROM courses WHERE is_published = 1)", []];
      return u && u.role === "teacher" ? or(pub, teachesSql("course_id", u)) : pub;
    },
    colExprs: (u) => {
      const open = ["is_free_preview = 1", []];
      const gate = u ? or(open, u.role === "teacher" ? teachesSql("course_id", u) : DENY, enrolledSql("course_id", u)) : open;
      return { youtube_id: [`CASE WHEN ${gate[0]} THEN youtube_id END AS youtube_id`, gate[1]] };
    },
    insert: async (env, u, r) => {
      await mustTeach(env, u, r.course_id);
      const yt = str(r.youtube_id, 11, "الفيديو");
      if (yt && !/^[\w-]{11}$/.test(yt)) fail(400, "رابط يوتيوب غير صحيح");
      return { course_id: r.course_id, title: reqStr(r.title, 200, "عنوان الدرس"), youtube_id: yt || null, position: Math.trunc(num(r.position ?? 0, "الترتيب", { min: 0, max: 100000 })), duration_sec: r.duration_sec == null ? null : Math.trunc(num(r.duration_sec, "المدة", { min: 0 })), is_free_preview: bool01(r.is_free_preview) };
    },
    updateCols: (u) => (u && u.role === "teacher" ? ["title", "youtube_id", "position", "duration_sec", "is_free_preview"] : []),
    updateScope: (u) => (u && u.role === "teacher" ? teachesSql("course_id", u) : DENY),
    clean: { title: (v) => reqStr(v, 200, "عنوان الدرس"), youtube_id: (v) => { const s = str(v, 11); if (s && !/^[\w-]{11}$/.test(s)) fail(400, "رابط يوتيوب غير صحيح"); return s || null; }, position: (v) => Math.trunc(num(v, "الترتيب", { min: 0 })), duration_sec: (v) => (v == null ? null : Math.trunc(num(v, "المدة", { min: 0 }))), is_free_preview: bool01 },
    deleteScope: (u) => (u && u.role === "teacher" ? teachesSql("course_id", u) : DENY),
  },

  enrollments: {
    cols: ["id", "student_id", "course_id", "source", "enrolled_at", "expires_at"],
    select: (u) => (u ? or(own("student_id", u), u.role === "teacher" ? teachesSql("course_id", u) : DENY) : DENY),
    insert: async (env, u, r) => {
      await mustTeach(env, u, r.course_id);
      const s = await env.DB.prepare("SELECT id FROM profiles WHERE id = ? AND role = 'student'").bind(r.student_id).first();
      if (!s) fail(400, "الطالب غير موجود");
      return { student_id: r.student_id, course_id: r.course_id, source: "teacher", expires_at: str(r.expires_at, 40) || null };
    },
    updateCols: (u) => (u && u.role === "teacher" ? ["expires_at"] : []),
    updateScope: (u) => (u && u.role === "teacher" ? teachesSql("course_id", u) : DENY),
    clean: { expires_at: (v) => str(v, 40) || null },
    deleteScope: (u) => (u && u.role === "teacher" ? teachesSql("course_id", u) : DENY),
  },

  // activation_codes and code_attempts: no table access at all (see rpc.js).

  lesson_progress: {
    cols: ["student_id", "lesson_id", "watched_sec", "completed", "updated_at"],
    bool: ["completed"], pk: ["student_id", "lesson_id"],
    select: (u) => (u ? or(own("student_id", u), u.role === "teacher" ? ["lesson_id IN (SELECT l.id FROM lessons l JOIN courses c ON c.id = l.course_id WHERE c.teacher_id = ?)", [u.id]] : DENY) : DENY),
    insert: async (env, u, r) => {
      requireUser(u);
      const cid = await courseOfLesson(env, r.lesson_id);
      if (!cid || !((await isEnrolled(env, u, cid)) || (await teachesCourse(env, u, cid)))) fail(403, "مش مسموحلك بالعملية دي");
      return { student_id: u.id, lesson_id: r.lesson_id, watched_sec: Math.trunc(num(r.watched_sec ?? 0, "الوقت", { min: 0, max: 1e6 })), completed: bool01(r.completed), updated_at: nowIso() };
    },
    updateCols: () => ["watched_sec", "completed"],
    updateScope: (u) => (u ? own("student_id", u) : DENY),
    clean: { watched_sec: (v) => Math.trunc(num(v, "الوقت", { min: 0, max: 1e6 })), completed: bool01 },
    touch: "updated_at",
  },

  homework: {
    cols: ["id", "course_id", "lesson_id", "title", "details", "due_at", "max_score", "created_at"],
    select: (u) => (u ? or(u.role === "teacher" ? teachesSql("course_id", u) : DENY, enrolledSql("course_id", u)) : DENY),
    insert: async (env, u, r) => {
      await mustTeach(env, u, r.course_id);
      return { course_id: r.course_id, lesson_id: r.lesson_id || null, title: reqStr(r.title, 200, "عنوان الواجب"), details: str(r.details, 5000, "التعليمات") || "", due_at: str(r.due_at, 40) || null, max_score: num(r.max_score ?? 10, "الدرجة", { min: 0.5, max: 10000 }) };
    },
    updateCols: (u) => (u && u.role === "teacher" ? ["title", "details", "due_at", "max_score"] : []),
    updateScope: (u) => (u && u.role === "teacher" ? teachesSql("course_id", u) : DENY),
    clean: { title: (v) => reqStr(v, 200, "العنوان"), details: (v) => str(v, 5000) || "", due_at: (v) => str(v, 40) || null, max_score: (v) => num(v, "الدرجة", { min: 0.5, max: 10000 }) },
    deleteScope: (u) => (u && u.role === "teacher" ? teachesSql("course_id", u) : DENY),
  },

  homework_submissions: {
    cols: ["id", "homework_id", "student_id", "answer_text", "file_url", "submitted_at", "score", "feedback", "graded_at"],
    unique: ["homework_id", "student_id"],
    select: (u) => (u ? or(own("student_id", u), u.role === "teacher" ? ["homework_id IN (SELECT h.id FROM homework h JOIN courses c ON c.id = h.course_id WHERE c.teacher_id = ?)", [u.id]] : DENY) : DENY),
    insert: async (env, u, r) => {
      requireUser(u);
      const cid = await courseOfHomework(env, r.homework_id);
      if (!cid || !(await isEnrolled(env, u, cid))) fail(403, "مش مسموحلك بالعملية دي");
      const file = str(r.file_url, 300, "الملف");
      if (file && !file.startsWith(u.id + "/" + r.homework_id + "/")) fail(400, "الملف غير صحيح");
      return { homework_id: r.homework_id, student_id: u.id, answer_text: str(r.answer_text, 10000, "الحل") || "", file_url: file || null };   // score/feedback can never be set here
    },
    // Students edit their own text/file; the course teacher grades (score + feedback).
    updateCols: (u, row, env) => (u && u.role === "teacher" ? ["score", "feedback"] : ["answer_text", "file_url"]),
    updateScope: (u) => (u ? (u.role === "teacher" ? ["homework_id IN (SELECT h.id FROM homework h JOIN courses c ON c.id = h.course_id WHERE c.teacher_id = ?)", [u.id]] : own("student_id", u)) : DENY),
    clean: { answer_text: (v) => str(v, 10000) || "", file_url: (v) => str(v, 300) || null, score: (v) => num(v, "الدرجة", { min: 0, max: 10000 }), feedback: (v) => str(v, 2000) || "" },
    beforeUpdate: (u, patch) => { if (u.role === "teacher") patch.graded_at = nowIso(); else patch.submitted_at = nowIso(); },
  },

  exams: {
    cols: ["id", "course_id", "title", "max_score", "duration_min", "opens_at", "closes_at", "created_at"],
    select: (u) => (u ? or(u.role === "teacher" ? teachesSql("course_id", u) : DENY, enrolledSql("course_id", u)) : DENY),
    insert: async (env, u, r) => {
      await mustTeach(env, u, r.course_id);
      return { course_id: r.course_id, title: reqStr(r.title, 200, "عنوان الامتحان"), max_score: num(r.max_score ?? 100, "الدرجة", { min: 1, max: 10000 }), duration_min: r.duration_min == null ? null : Math.trunc(num(r.duration_min, "المدة", { min: 1, max: 600 })), opens_at: str(r.opens_at, 40) || null, closes_at: str(r.closes_at, 40) || null };
    },
    updateCols: (u) => (u && u.role === "teacher" ? ["title", "max_score", "duration_min", "opens_at", "closes_at"] : []),
    updateScope: (u) => (u && u.role === "teacher" ? teachesSql("course_id", u) : DENY),
    clean: { title: (v) => reqStr(v, 200, "العنوان"), max_score: (v) => num(v, "الدرجة", { min: 1, max: 10000 }), duration_min: (v) => (v == null ? null : Math.trunc(num(v, "المدة", { min: 1, max: 600 }))), opens_at: (v) => str(v, 40) || null, closes_at: (v) => str(v, 40) || null },
    deleteScope: (u) => (u && u.role === "teacher" ? teachesSql("course_id", u) : DENY),
  },

  exam_questions: {
    cols: ["id", "exam_id", "position", "prompt", "choices"], json: ["choices"],
    // students only see questions after they started the exam (exam_attempts row exists)
    select: (u) => (u ? or(u.role === "teacher" ? ["exam_id IN (SELECT e.id FROM exams e JOIN courses c ON c.id = e.course_id WHERE c.teacher_id = ?)", [u.id]] : DENY,
      ["exam_id IN (SELECT a.exam_id FROM exam_attempts a JOIN exams e ON e.id = a.exam_id WHERE a.student_id = ? AND e.course_id IN (SELECT course_id FROM enrollments WHERE student_id = ?))", [u.id, u.id]]) : DENY),
    insert: async (env, u, r) => {
      requireTeacher(u);
      const cid = await courseOfExam(env, r.exam_id);
      await mustTeach(env, u, cid);
      if (!Array.isArray(r.choices) || r.choices.length < 2 || r.choices.length > 8 || r.choices.some((c) => typeof c !== "string" || !c.trim() || c.length > 300)) fail(400, "الاختيارات غير صحيحة");
      return { exam_id: r.exam_id, position: Math.trunc(num(r.position ?? 0, "الترتيب", { min: 0, max: 1000 })), prompt: reqStr(r.prompt, 2000, "السؤال"), choices: JSON.stringify(r.choices.map((c) => c.trim())) };
    },
    updateCols: () => [],
    updateScope: () => DENY,
    deleteScope: (u) => (u && u.role === "teacher" ? ["exam_id IN (SELECT e.id FROM exams e JOIN courses c ON c.id = e.course_id WHERE c.teacher_id = ?)", [u.id]] : DENY),
  },

  exam_answer_keys: {
    cols: ["question_id", "correct_index"], pk: ["question_id"],
    select: (u) => (u && u.role === "teacher" ? ["question_id IN (SELECT q.id FROM exam_questions q JOIN exams e ON e.id = q.exam_id JOIN courses c ON c.id = e.course_id WHERE c.teacher_id = ?)", [u.id]] : DENY),
    insert: async (env, u, r) => {
      requireTeacher(u);
      const q = await env.DB.prepare("SELECT q.choices, e.course_id FROM exam_questions q JOIN exams e ON e.id = q.exam_id WHERE q.id = ?").bind(r.question_id).first();
      if (!q) fail(400, "السؤال غير موجود");
      await mustTeach(env, u, q.course_id);
      const idx = Math.trunc(num(r.correct_index, "الإجابة", { min: 0, max: 7 }));
      if (idx >= JSON.parse(q.choices).length) fail(400, "رقم الإجابة غير صحيح");
      return { question_id: r.question_id, correct_index: idx };
    },
    updateCols: () => [], updateScope: () => DENY,
    deleteScope: (u) => (u && u.role === "teacher" ? ["question_id IN (SELECT q.id FROM exam_questions q JOIN exams e ON e.id = q.exam_id JOIN courses c ON c.id = e.course_id WHERE c.teacher_id = ?)", [u.id]] : DENY),
  },

  exam_attempts: {   // written only by start_exam / submit_exam
    cols: ["exam_id", "student_id", "started_at", "finished_at", "answers"], json: ["answers"], pk: ["exam_id", "student_id"],
    select: (u) => (u ? or(own("student_id", u), u.role === "teacher" ? ["exam_id IN (SELECT e.id FROM exams e JOIN courses c ON c.id = e.course_id WHERE c.teacher_id = ?)", [u.id]] : DENY) : DENY),
    updateCols: () => [], updateScope: () => DENY,
  },

  exam_results: {
    cols: ["id", "exam_id", "student_id", "score", "taken_at", "notes"],
    unique: ["exam_id", "student_id"],
    select: (u) => (u ? or(own("student_id", u), u.role === "teacher" ? ["exam_id IN (SELECT e.id FROM exams e JOIN courses c ON c.id = e.course_id WHERE c.teacher_id = ?)", [u.id]] : DENY) : DENY),
    insert: async (env, u, r) => {
      requireTeacher(u);
      await mustTeach(env, u, await courseOfExam(env, r.exam_id));
      return { exam_id: r.exam_id, student_id: r.student_id, score: num(r.score, "الدرجة", { min: 0, max: 10000 }), notes: str(r.notes, 1000) || null };
    },
    updateCols: (u) => (u && u.role === "teacher" ? ["score", "notes"] : []),
    updateScope: (u) => (u && u.role === "teacher" ? ["exam_id IN (SELECT e.id FROM exams e JOIN courses c ON c.id = e.course_id WHERE c.teacher_id = ?)", [u.id]] : DENY),
    clean: { score: (v) => num(v, "الدرجة", { min: 0, max: 10000 }), notes: (v) => str(v, 1000) || null },
    deleteScope: (u) => (u && u.role === "teacher" ? ["exam_id IN (SELECT e.id FROM exams e JOIN courses c ON c.id = e.course_id WHERE c.teacher_id = ?)", [u.id]] : DENY),
  },

  announcements: {
    cols: ["id", "course_id", "author_id", "title", "body", "created_at"],
    select: (u) => (u ? or(["course_id IS NULL", []], u.role === "teacher" ? teachesSql("course_id", u) : DENY, enrolledSql("course_id", u)) : DENY),
    insert: async (env, u, r) => {
      requireTeacher(u);
      if (r.course_id) await mustTeach(env, u, r.course_id);
      return { course_id: r.course_id || null, author_id: u.id, title: reqStr(r.title, 200, "العنوان"), body: reqStr(r.body, 5000, "النص") };
    },
    updateCols: (u) => (u && u.role === "teacher" ? ["title", "body"] : []),
    updateScope: (u) => (u && u.role === "teacher" ? own("author_id", u) : DENY),
    clean: { title: (v) => reqStr(v, 200, "العنوان"), body: (v) => reqStr(v, 5000, "النص") },
    deleteScope: (u) => (u && u.role === "teacher" ? own("author_id", u) : DENY),
  },

  attendance: {
    cols: ["id", "course_id", "student_id", "session_date", "status", "note"],
    unique: ["course_id", "student_id", "session_date"],
    select: (u) => (u ? or(own("student_id", u), u.role === "teacher" ? teachesSql("course_id", u) : DENY) : DENY),
    insert: async (env, u, r) => {
      await mustTeach(env, u, r.course_id);
      const st = r.status || "present";
      if (!["present", "absent", "late", "excused"].includes(st)) fail(400, "الحالة غير صحيحة");
      const d = reqStr(r.session_date, 10, "التاريخ");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) fail(400, "التاريخ غير صحيح");
      return { course_id: r.course_id, student_id: r.student_id, session_date: d, status: st, note: str(r.note, 500) || null };
    },
    updateCols: (u) => (u && u.role === "teacher" ? ["status", "note"] : []),
    updateScope: (u) => (u && u.role === "teacher" ? teachesSql("course_id", u) : DENY),
    clean: { status: (v) => { if (!["present", "absent", "late", "excused"].includes(v)) fail(400, "الحالة غير صحيحة"); return v; }, note: (v) => str(v, 500) || null },
    deleteScope: (u) => (u && u.role === "teacher" ? teachesSql("course_id", u) : DENY),
  },

  payments: {
    cols: ["id", "student_id", "course_id", "amount_egp", "method", "reference", "proof_url", "status", "created_at", "reviewed_at"],
    select: (u) => (u ? or(own("student_id", u), u.role === "teacher" ? teachesSql("course_id", u) : DENY) : DENY),
    insert: async (env, u, r) => {
      requireUser(u);
      if (!["vodafone_cash", "instapay", "cash", "other"].includes(r.method)) fail(400, "طريقة الدفع غير صحيحة");
      const c = await env.DB.prepare("SELECT 1 FROM courses WHERE id = ? AND is_published = 1").bind(r.course_id).first();
      if (!c) fail(400, "الكورس غير موجود");
      return { student_id: u.id, course_id: r.course_id, amount_egp: num(r.amount_egp, "المبلغ", { min: 0, max: 1e7 }), method: r.method, reference: str(r.reference, 200) || null, proof_url: null, status: "pending" };
    },
    updateCols: (u) => (u && u.role === "teacher" ? ["status"] : []),     // teacher may only review
    updateScope: (u) => (u && u.role === "teacher" ? teachesSql("course_id", u) : DENY),
    clean: { status: (v) => { if (!["pending", "confirmed", "rejected"].includes(v)) fail(400, "الحالة غير صحيحة"); return v; } },
    beforeUpdate: (u, patch) => { patch.reviewed_at = nowIso(); },
    afterUpdate: async (env, rows) => {
      for (const p of rows) {
        if (p.status === "confirmed") {
          await env.DB.prepare("INSERT OR IGNORE INTO enrollments (id, student_id, course_id, source) VALUES (?,?,?,'payment')").bind(uuid(), p.student_id, p.course_id).run();
        }
      }
    },
  },

  subscriptions: {
    cols: ["id", "student_id", "course_id", "starts_at", "ends_at", "active", "payment_id"],
    bool: ["active"],
    select: (u) => (u ? or(own("student_id", u), u.role === "teacher" ? teachesSql("course_id", u) : DENY) : DENY),
    insert: async (env, u, r) => {
      await mustTeach(env, u, r.course_id);
      return { student_id: r.student_id, course_id: r.course_id, ends_at: reqStr(r.ends_at, 40, "تاريخ الانتهاء"), active: bool01(r.active ?? 1), payment_id: r.payment_id || null };
    },
    updateCols: (u) => (u && u.role === "teacher" ? ["ends_at", "active"] : []),
    updateScope: (u) => (u && u.role === "teacher" ? teachesSql("course_id", u) : DENY),
    clean: { ends_at: (v) => reqStr(v, 40, "تاريخ الانتهاء"), active: bool01 },
    deleteScope: (u) => (u && u.role === "teacher" ? teachesSql("course_id", u) : DENY),
  },
};

/* ---------- generic engine ---------- */
function spec(table) {
  const s = Object.prototype.hasOwnProperty.call(TABLES, table) ? TABLES[table] : null;
  if (!s) fail(404, "غير موجود");
  return s;
}
function outRow(s, row) {
  if (!row) return row;
  for (const c of s.json || []) if (typeof row[c] === "string") { try { row[c] = JSON.parse(row[c]); } catch { /* keep */ } }
  return row;
}
// eq filter: { col: value | [values] } validated against declared columns
function filterSql(s, eq) {
  const parts = [], params = [];
  for (const [col, v] of Object.entries(eq || {})) {
    if (!s.cols.includes(col)) fail(400, "فلتر غير صحيح");
    if (Array.isArray(v)) {
      if (!v.length || v.length > 200) { parts.push("0"); continue; }
      parts.push(`${col} IN (${v.map(() => "?").join(",")})`); params.push(...v.map(norm));
    } else { parts.push(`${col} = ?`); params.push(norm(v)); }
  }
  return [parts.join(" AND ") || "1", params];
}
const norm = (v) => (v === true ? 1 : v === false ? 0 : v);
const colsSql = (s) => s.cols.join(", ");

export async function tSelect(env, u, table, q) {
  const s = spec(table);
  if (!u && !s.anon) fail(401, "لازم تسجل دخولك الأول");
  const scope = s.select(u);
  const f = filterSql(s, q.eq);
  let order = "";
  if (q.order && s.cols.includes(q.order[0])) order = ` ORDER BY ${q.order[0]} ${q.order[1] === false ? "DESC" : "ASC"}`;
  let colSql = colsSql(s), colParams = [];
  if (s.colExprs) {
    const ex = s.colExprs(u);
    colSql = s.cols.map((c) => (ex[c] ? ex[c][0] : c)).join(", ");
    colParams = s.cols.flatMap((c) => (ex[c] ? ex[c][1] : []));
  }
  const { results } = await env.DB.prepare(`SELECT ${colSql} FROM ${table} WHERE (${scope[0]}) AND (${f[0]})${order} LIMIT 2000`).bind(...colParams, ...scope[1], ...f[1]).all();
  return results.map((r) => outRow(s, r));
}

async function getById(env, s, table, id) {
  return outRow(s, await env.DB.prepare(`SELECT ${colsSql(s)} FROM ${table} WHERE ${s.pk ? s.pk.map((k) => k + " = ?").join(" AND ") : "id = ?"}`).bind(...(Array.isArray(id) ? id : [id])).first());
}

export async function tInsert(env, u, table, body) {
  const s = spec(table);
  requireUser(u);
  if (!s.insert) fail(403, "مش مسموحلك بالعملية دي");
  const rows = Array.isArray(body) ? body : [body];
  if (!rows.length || rows.length > 100) fail(400, "عدد الصفوف غير صحيح");
  const out = [];
  for (const raw of rows) {
    if (!raw || typeof raw !== "object") fail(400, "بيانات غير صحيحة");
    const row = await s.insert(env, u, raw);
    const cols = Object.keys(row);
    const hasId = s.cols.includes("id") && !s.pk;
    const id = hasId ? uuid() : null;
    await env.DB.prepare(`INSERT INTO ${table} (${hasId ? "id, " : ""}${cols.join(", ")}) VALUES (${hasId ? "?, " : ""}${cols.map(() => "?").join(", ")})`)
      .bind(...(hasId ? [id] : []), ...cols.map((c) => norm(row[c]))).run();
    out.push(await getById(env, s, table, hasId ? id : s.pk.map((k) => row[k])));
  }
  return out;
}

export async function tUpdate(env, u, table, eq, patch) {
  const s = spec(table);
  requireUser(u);
  const allowed = s.updateCols ? s.updateCols(u) : [];
  if (!patch || typeof patch !== "object") fail(400, "بيانات غير صحيحة");
  const keys = Object.keys(patch);
  if (!keys.length) fail(400, "مفيش تعديل");
  for (const k of keys) if (!allowed.includes(k)) fail(403, "مش مسموحلك تعدّل الحقل ده");
  const clean = {};
  for (const k of keys) clean[k] = s.clean && s.clean[k] ? s.clean[k](patch[k]) : norm(patch[k]);
  if (s.beforeUpdate) s.beforeUpdate(u, clean);
  if (s.touch) clean[s.touch] = nowIso();
  const scope = s.updateScope(u);
  const f = filterSql(s, eq);
  if (f[0] === "1") fail(400, "لازم تحدد الصف");
  const cols = Object.keys(clean);
  // fetch target rows first (scoped), then update exactly those rows
  const sel = await env.DB.prepare(`SELECT rowid AS rid FROM ${table} WHERE (${scope[0]}) AND (${f[0]})`).bind(...scope[1], ...f[1]).all();
  if (!sel.results.length) return [];
  const ids = sel.results.map((r) => r.rid);
  await env.DB.prepare(`UPDATE ${table} SET ${cols.map((c) => c + " = ?").join(", ")} WHERE rowid IN (${ids.map(() => "?").join(",")})`).bind(...cols.map((c) => clean[c]), ...ids).run();
  const { results } = await env.DB.prepare(`SELECT ${colsSql(s)} FROM ${table} WHERE rowid IN (${ids.map(() => "?").join(",")})`).bind(...ids).all();
  const rows = results.map((r) => outRow(s, r));
  if (s.afterUpdate) await s.afterUpdate(env, rows);
  return rows;
}

export async function tDelete(env, u, table, eq) {
  const s = spec(table);
  requireUser(u);
  if (!s.deleteScope) fail(403, "مش مسموحلك بالعملية دي");
  const scope = s.deleteScope(u);
  const f = filterSql(s, eq);
  if (f[0] === "1") fail(400, "لازم تحدد الصف");
  const r = await env.DB.prepare(`DELETE FROM ${table} WHERE (${scope[0]}) AND (${f[0]})`).bind(...scope[1], ...f[1]).run();
  return { deleted: r.meta ? r.meta.changes : 0 };
}

// upsert for rows with a natural key (progress, submissions, results, attendance)
export async function tUpsert(env, u, table, body, keys) {
  const s = spec(table);
  requireUser(u);
  const key = s.pk || s.unique;
  if (!key || keys.join() !== key.join()) fail(400, "مفتاح غير صحيح");
  // existing row visible to the caller?
  const eq = {};
  const forced = table === "lesson_progress" || table === "homework_submissions" ? { student_id: u.id } : {};
  for (const k of keys) eq[k] = forced[k] !== undefined ? forced[k] : body[k];
  const existing = await tSelect(env, u, table, { eq });
  if (existing.length) {
    const patch = { ...body };
    for (const k of keys) delete patch[k];
    const allowed = s.updateCols(u);
    for (const k of Object.keys(patch)) if (!allowed.includes(k)) delete patch[k];
    if (!Object.keys(patch).length) return existing;
    return tUpdate(env, u, table, eq, patch);
  }
  return tInsert(env, u, table, body);
}
