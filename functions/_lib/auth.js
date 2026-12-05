import { withAdmin, fail, json, uuid, hashPassword, verifyPassword, dummyVerify, createSession, clearCookie, sessionIdFromRequest, clientIp, rateCheck, rateHit, rateClear, str, reqStr, PHONE_RE } from "./core.js";
import { requireUser, requireTeacher } from "./authz.js";

const PUBLIC = "id, role, full_name, phone, parent_phone, grade, created_at";
const pwOk = (p) => { if (typeof p !== "string" || p.length < 8 || p.length > 200) fail(400, "كلمة المرور لازم 8 حروف على الأقل"); return p; };
const phoneOf = (v) => { const p = typeof v === "string" ? v.trim() : ""; if (!PHONE_RE.test(p)) fail(400, "رقم الموبايل لازم 11 رقم ويبدأ بـ 01"); return p; };

export async function register(env, request, b) {
  const ip = clientIp(request);
  await rateCheck(env, "register:" + ip, 10, 3600);
  const phone = phoneOf(b.phone), pw = pwOk(b.password);
  const name = reqStr(b.fullName, 120, "الاسم");
  if (name.length < 2) fail(400, "الاسم قصير");
  const parent = str(b.parentPhone, 11, "رقم ولي الأمر") || null;
  if (parent && !PHONE_RE.test(parent)) fail(400, "رقم ولي الأمر غير صحيح");
  await rateHit(env, "register:" + ip, 3600);
  if (await env.DB.prepare("SELECT 1 FROM profiles WHERE phone = ?").bind(phone).first()) fail(409, "الرقم ده مسجل قبل كده. سجل دخولك.");
  const id = uuid(), c = await hashPassword(pw);
  try {
    // role is always 'student' here; teacher is set only by an operator via wrangler d1 execute
    await env.DB.batch([
      env.DB.prepare("INSERT INTO profiles (id, role, full_name, phone, parent_phone, grade) VALUES (?, 'student', ?, ?, ?, ?)").bind(id, name, phone, parent, str(b.grade, 20, "الصف") || null),
      env.DB.prepare("INSERT INTO credentials (user_id, pw_hash, salt, iterations) VALUES (?,?,?,?)").bind(id, c.pw_hash, c.salt, c.iterations),
    ]);
  } catch (e) { fail(409, "الرقم ده مسجل قبل كده. سجل دخولك."); }
  const cookie = await createSession(env, request, id);
  const profile = await env.DB.prepare(`SELECT ${PUBLIC} FROM profiles WHERE id = ?`).bind(id).first();
  return json({ profile: withAdmin(env, profile) }, 200, { "set-cookie": cookie });
}

export async function login(env, request, b) {
  const ip = clientIp(request), phone = phoneOf(b.phone);
  const pw = typeof b.password === "string" ? b.password.slice(0, 200) : "";
  await rateCheck(env, "login-ip:" + ip, 30, 900);
  await rateCheck(env, "login-phone:" + phone, 8, 900);
  const row = await env.DB.prepare("SELECT p.id, p.active, c.pw_hash, c.salt, c.iterations FROM profiles p JOIN credentials c ON c.user_id = p.id WHERE p.phone = ?").bind(phone).first();
  let ok = false;
  if (row) ok = await verifyPassword(pw, row); else await dummyVerify(pw);
  if (!ok) { await rateHit(env, "login-ip:" + ip, 900); await rateHit(env, "login-phone:" + phone, 900); fail(401, "رقم الموبايل أو كلمة المرور غلط."); }
  if (!row.active) fail(403, "الحساب ده موقوف. تواصل مع الدعم.");
  await rateClear(env, "login-phone:" + phone);
  const cookie = await createSession(env, request, row.id);
  const profile = await env.DB.prepare(`SELECT ${PUBLIC} FROM profiles WHERE id = ?`).bind(row.id).first();
  return json({ profile: withAdmin(env, profile) }, 200, { "set-cookie": cookie });
}

export async function logout(env, request) {
  const t = sessionIdFromRequest(request);
  if (t) await env.DB.prepare("DELETE FROM sessions WHERE id = ?").bind(t.id).run();
  return json({ ok: true }, 200, { "set-cookie": clearCookie() });
}

export async function changePassword(env, request, u, b) {
  requireUser(u);
  const row = await env.DB.prepare("SELECT pw_hash, salt, iterations FROM credentials WHERE user_id = ?").bind(u.id).first();
  await rateCheck(env, "chpw:" + u.id, 8, 900);
  if (!row || !(await verifyPassword(typeof b.current === "string" ? b.current : "", row))) { await rateHit(env, "chpw:" + u.id, 900); fail(401, "كلمة المرور الحالية غلط."); }
  const c = await hashPassword(pwOk(b.password));
  const keep = sessionIdFromRequest(request);
  await env.DB.batch([
    env.DB.prepare("UPDATE credentials SET pw_hash=?, salt=?, iterations=?, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE user_id=?").bind(c.pw_hash, c.salt, c.iterations, u.id),
    env.DB.prepare("DELETE FROM sessions WHERE user_id = ? AND id <> ?").bind(u.id, keep ? keep.id : ""),
  ]);
  return json({ ok: true });
}

// Teacher resets a student's password (students get a one-time password to pass on).
export async function resetPassword(env, u, b) {
  requireTeacher(u);
  const phone = phoneOf(b.phone), pw = pwOk(b.password);
  const s = await env.DB.prepare("SELECT p.id FROM profiles p WHERE p.phone = ? AND p.role = 'student' AND p.id IN (SELECT e.student_id FROM enrollments e JOIN courses c ON c.id = e.course_id WHERE c.teacher_id = ?)").bind(phone, u.id).first();
  if (!s) fail(404, "الطالب ده مش مسجل في كورساتك");
  const c = await hashPassword(pw);
  await env.DB.batch([
    env.DB.prepare("UPDATE credentials SET pw_hash=?, salt=?, iterations=?, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE user_id=?").bind(c.pw_hash, c.salt, c.iterations, s.id),
    env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(s.id),
  ]);
  return json({ ok: true });
}
