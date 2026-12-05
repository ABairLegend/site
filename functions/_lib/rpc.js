// Server-side procedures: activation codes, exams, dashboards.
import { fail, uuid, nowIso, sha256Hex, rateCheck, rateHit, num } from "./core.js";
import { requireUser, requireTeacher, mustTeach, teachesCourse, isEnrolled, courseOfExam } from "./authz.js";
import { tSelect } from "./policies.js";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function makeCode() {
  const out = [];
  const buf = new Uint8Array(40);
  crypto.getRandomValues(buf);
  for (const b of buf) { if (b < 224) out.push(ALPHABET[b % 32]); if (out.length === 10) break; } // 224 = 7*32, no modulo bias
  return out.length === 10 ? out.join("") : makeCode();
}
const normCode = (c) => String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, "");

async function codeRows(env, u, courseId) {
  const where = courseId ? "AND a.course_id = ?" : "";
  const { results } = await env.DB.prepare(
    `SELECT a.id, a.course_id, a.created_at, a.expires_at, a.redeemed_by, a.redeemed_at FROM activation_codes a
     JOIN courses c ON c.id = a.course_id WHERE c.teacher_id = ? ${where} ORDER BY a.created_at DESC LIMIT 1000`
  ).bind(u.id, ...(courseId ? [courseId] : [])).all();
  return results.map((r) => ({ ...r, code: null }));
}

export const RPC = {
  async create_activation_codes(env, u, a) {
    requireTeacher(u);
    await mustTeach(env, u, a.p_course_id);
    const n = Math.trunc(num(a.p_count ?? 10, "العدد", { min: 1, max: 100 }));
    const days = a.p_valid_days == null ? null : Math.trunc(num(a.p_valid_days, "المدة", { min: 1, max: 3650 }));
    const exp = days ? new Date(Date.now() + days * 864e5).toISOString() : null;
    const codes = [], stmts = [];
    for (let i = 0; i < n; i++) {
      const code = makeCode();
      codes.push({ code });
      stmts.push(env.DB.prepare("INSERT INTO activation_codes (id, course_id, code_hash, created_by, expires_at) VALUES (?,?,?,?,?)").bind(uuid(), a.p_course_id, await sha256Hex(code), u.id, exp));
    }
    await env.DB.batch(stmts);
    return codes;    // plaintext only here, once. The DB keeps the hash.
  },
  async list_activation_codes(env, u, a) { requireTeacher(u); return codeRows(env, u, a.p_course_id || null); },
  async list_all_activation_codes(env, u) { requireTeacher(u); return codeRows(env, u, null); },
  async revoke_activation_code(env, u, a) {
    requireTeacher(u);
    const r = await env.DB.prepare("DELETE FROM activation_codes WHERE id = ? AND redeemed_by IS NULL AND course_id IN (SELECT id FROM courses WHERE teacher_id = ?)").bind(a.p_code_id, u.id).run();
    return { revoked: r.meta.changes };
  },
  async redeem_activation_code(env, u, a) {
    requireUser(u);
    const key = "redeem:" + u.id;
    await rateCheck(env, key, 10, 3600);
    const hash = await sha256Hex(normCode(a.p_code));
    const now = nowIso();
    const row = await env.DB.prepare("SELECT id, course_id FROM activation_codes WHERE code_hash = ? AND redeemed_by IS NULL AND (expires_at IS NULL OR expires_at > ?)").bind(hash, now).first();
    const bad = async () => { await rateHit(env, key, 3600); await env.DB.prepare("INSERT INTO code_attempts (user_id, success) VALUES (?,0)").bind(u.id).run(); fail(400, "الكود غلط أو مستخدم قبل كده. تواصل مع الدعم لو متأكد إنه صح."); };
    if (!row) return bad();
    // atomic claim: only one redeemer can flip redeemed_by from NULL
    const [claim] = await env.DB.batch([
      env.DB.prepare("UPDATE activation_codes SET redeemed_by = ?, redeemed_at = ? WHERE id = ? AND redeemed_by IS NULL").bind(u.id, now, row.id),
      env.DB.prepare("INSERT OR IGNORE INTO enrollments (id, student_id, course_id, source) SELECT ?, ?, ?, 'activation_code' WHERE EXISTS (SELECT 1 FROM activation_codes WHERE id = ? AND redeemed_by = ?)").bind(uuid(), u.id, row.course_id, row.id, u.id),
      env.DB.prepare("INSERT INTO code_attempts (user_id, success) VALUES (?,1)").bind(u.id),
    ]);
    if (!claim.meta.changes) return bad();
    return { course_id: row.course_id };
  },

  async start_exam(env, u, a) {
    requireUser(u);
    const ex = await env.DB.prepare("SELECT id, course_id, opens_at, closes_at FROM exams WHERE id = ?").bind(a.p_exam_id).first();
    if (!ex || !(await isEnrolled(env, u, ex.course_id))) fail(403, "مش مسموحلك بالعملية دي");
    const now = nowIso();
    if (ex.opens_at && ex.opens_at > now) fail(400, "الامتحان لسه ما فتحش.");
    if (ex.closes_at && ex.closes_at < now) fail(400, "الامتحان اتقفل.");
    await env.DB.prepare("INSERT OR IGNORE INTO exam_attempts (exam_id, student_id, started_at) VALUES (?,?,?)").bind(ex.id, u.id, now).run();
    const at = await env.DB.prepare("SELECT started_at, finished_at FROM exam_attempts WHERE exam_id = ? AND student_id = ?").bind(ex.id, u.id).first();
    if (at.finished_at) fail(400, "الامتحان ده اتسلم قبل كده.");
    return at.started_at;
  },
  async submit_exam(env, u, a) {
    requireUser(u);
    const ex = await env.DB.prepare("SELECT id, max_score, duration_min FROM exams WHERE id = ?").bind(a.p_exam_id).first();
    const at = ex && await env.DB.prepare("SELECT started_at, finished_at FROM exam_attempts WHERE exam_id = ? AND student_id = ?").bind(ex.id, u.id).first();
    if (!at) fail(400, "ابدأ الامتحان الأول");
    if (at.finished_at) fail(400, "الامتحان ده اتسلم قبل كده.");
    if (ex.duration_min && Date.now() > Date.parse(at.started_at) + (ex.duration_min + 2) * 60000) fail(400, "وقت الامتحان خلص.");
    const answers = a.p_answers && typeof a.p_answers === "object" ? a.p_answers : {};
    const { results: keys } = await env.DB.prepare("SELECT q.id, k.correct_index FROM exam_questions q JOIN exam_answer_keys k ON k.question_id = q.id WHERE q.exam_id = ?").bind(ex.id).all();
    const { results: all } = await env.DB.prepare("SELECT COUNT(*) AS n FROM exam_questions WHERE exam_id = ?").bind(ex.id).all();
    const total = all[0].n || 1;
    let right = 0;
    for (const k of keys) if (Number(answers[k.id]) === k.correct_index) right++;
    const score = Math.round((right / total) * ex.max_score * 100) / 100;
    const now = nowIso();
    const [fin] = await env.DB.batch([
      env.DB.prepare("UPDATE exam_attempts SET finished_at = ?, answers = ? WHERE exam_id = ? AND student_id = ? AND finished_at IS NULL").bind(now, JSON.stringify(answers), ex.id, u.id),
      env.DB.prepare("INSERT OR IGNORE INTO exam_results (id, exam_id, student_id, score, taken_at) SELECT ?,?,?,?,? WHERE EXISTS (SELECT 1 FROM exam_attempts WHERE exam_id = ? AND student_id = ? AND finished_at = ?)").bind(uuid(), ex.id, u.id, score, now, ex.id, u.id, now),
    ]);
    if (!fin.meta.changes) fail(400, "الامتحان ده اتسلم قبل كده.");
    return { score, correct: right, total, max_score: ex.max_score };
  },

  async student_dashboard(env, u) {
    requireUser(u);
    const [courses, enrollments, lessons, progress, exams, results, attempts, homework, submissions] = await Promise.all(
      ["courses", "enrollments", "lessons", "lesson_progress", "exams", "exam_results", "exam_attempts", "homework", "homework_submissions"].map((t) => tSelect(env, u, t, {})));
    return { profile: u, courses, enrollments, lessons, progress, exams, results, attempts, homework, submissions };
  },
  async teacher_dashboard(env, u) {
    requireTeacher(u);
    const [courses, enrollments, profiles, lessons, homework, submissions, exams, codes] = await Promise.all([
      tSelect(env, u, "courses", { eq: { teacher_id: u.id } }), tSelect(env, u, "enrollments", { order: ["enrolled_at", false] }), tSelect(env, u, "profiles", {}),
      tSelect(env, u, "lessons", {}), tSelect(env, u, "homework", { order: ["created_at", false] }), tSelect(env, u, "homework_submissions", { order: ["submitted_at", false] }),
      tSelect(env, u, "exams", { order: ["created_at", false] }), codeRows(env, u, null)]);
    return { profile: u, courses, enrollments, profiles, lessons, homework, submissions, exams, codes };
  },
};
