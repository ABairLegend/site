// Authorization helpers shared by policies and RPCs. D1 has no RLS, so every
// check that RLS used to do is one of these functions.
import { fail, nowIso } from "./core.js";

export function requireUser(u) { if (!u) fail(401, "لازم تسجل دخولك الأول"); return u; }
export function requireTeacher(u) { requireUser(u); if (u.role !== "teacher") fail(403, "مش مسموحلك بالعملية دي"); return u; }

export async function teachesCourse(env, u, courseId) {
  if (!u || u.role !== "teacher" || !courseId) return false;
  return !!(await env.DB.prepare("SELECT 1 FROM courses WHERE id = ? AND teacher_id = ?").bind(courseId, u.id).first());
}
export async function isEnrolled(env, u, courseId) {
  if (!u || !courseId) return false;
  return !!(await env.DB.prepare("SELECT 1 FROM enrollments WHERE course_id = ? AND student_id = ? AND (expires_at IS NULL OR expires_at > ?)").bind(courseId, u.id, nowIso()).first());
}
export async function courseOfHomework(env, id) {
  const r = await env.DB.prepare("SELECT course_id FROM homework WHERE id = ?").bind(id).first();
  return r ? r.course_id : null;
}
export async function courseOfExam(env, id) {
  const r = await env.DB.prepare("SELECT course_id FROM exams WHERE id = ?").bind(id).first();
  return r ? r.course_id : null;
}
export async function courseOfLesson(env, id) {
  const r = await env.DB.prepare("SELECT course_id FROM lessons WHERE id = ?").bind(id).first();
  return r ? r.course_id : null;
}
export async function mustTeach(env, u, courseId) {
  requireTeacher(u);
  if (!(await teachesCourse(env, u, courseId))) fail(403, "مش مسموحلك بالعملية دي");
}

// SQL scope fragments (return [sql, params]) used in WHERE clauses.
export const teachesSql = (col, u) => [`${col} IN (SELECT id FROM courses WHERE teacher_id = ?)`, [u.id]];
export const enrolledSql = (col, u) => [`${col} IN (SELECT course_id FROM enrollments WHERE student_id = ? AND (expires_at IS NULL OR expires_at > ?))`, [u.id, nowIso()]];
export const or = (...parts) => [parts.map((p) => `(${p[0]})`).join(" OR "), parts.flatMap((p) => p[1])];
export const DENY = ["0", []];
