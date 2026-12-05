// Admin panel API. Admin = phone listed in the ADMIN_PHONES secret (see core.js).
// Admins can promote/demote teacher<->student and deactivate/reactivate accounts.
// They can never touch themselves, and never another admin (admins are env-defined,
// so the last admin cannot be removed through the API).
import { fail, json, rateCheck, rateHit, isAdminPhone } from "./core.js";
import { requireUser } from "./authz.js";

function requireAdmin(u) {
  requireUser(u);
  if (!u.is_admin) fail(403, "مش مسموحلك بالعملية دي");
  return u;
}
const COLS = "id, role, full_name, phone, created_at, active";

export async function adminUsers(env, u, q) {
  requireAdmin(u);
  q = String(q || "").trim().slice(0, 60);
  const like = "%" + q.replace(/[\\%_]/g, (c) => "\\" + c) + "%";
  const { results } = await env.DB.prepare(
    `SELECT ${COLS} FROM profiles ${q ? "WHERE phone LIKE ? ESCAPE '\\' OR full_name LIKE ? ESCAPE '\\'" : ""} ORDER BY created_at DESC LIMIT 500`
  ).bind(...(q ? [like, like] : [])).all();
  return json({ users: results.map((r) => ({ ...r, is_admin: isAdminPhone(env, r.phone) })) });
}

async function target(env, u, id) {
  if (typeof id !== "string" || !id) fail(400, "طلب غير صحيح");
  if (id === u.id) fail(400, "مينفعش تعدّل حسابك أنت");
  const t = await env.DB.prepare(`SELECT ${COLS} FROM profiles WHERE id = ?`).bind(id).first();
  if (!t) fail(404, "المستخدم مش موجود");
  if (isAdminPhone(env, t.phone)) fail(403, "مينفعش تعدّل حساب أدمن");
  return t;
}
async function limit(env, u) {
  await rateCheck(env, "admin:" + u.id, 60, 600);
  await rateHit(env, "admin:" + u.id, 600);
}

export async function adminSetRole(env, u, b) {
  requireAdmin(u); await limit(env, u);
  if (b.role !== "teacher" && b.role !== "student") fail(400, "الدور غير صحيح");
  const t = await target(env, u, b.id);
  await env.DB.prepare("UPDATE profiles SET role = ? WHERE id = ?").bind(b.role, t.id).run();
  return json({ user: { ...t, role: b.role, is_admin: false } });
}

export async function adminSetActive(env, u, b) {
  requireAdmin(u); await limit(env, u);
  if (typeof b.active !== "boolean") fail(400, "طلب غير صحيح");
  const t = await target(env, u, b.id);
  const stmts = [env.DB.prepare("UPDATE profiles SET active = ? WHERE id = ?").bind(b.active ? 1 : 0, t.id)];
  if (!b.active) stmts.push(env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(t.id));
  await env.DB.batch(stmts);
  return json({ user: { ...t, active: b.active ? 1 : 0, is_admin: false } });
}
