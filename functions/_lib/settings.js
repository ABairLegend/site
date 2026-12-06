// Site settings: every key here is PUBLIC (shown on the site). Only admins can write.
import { fail, json, rateCheck, rateHit } from "./core.js";
import { requireUser } from "./authz.js";

const SOCIAL_HOSTS = {
  facebook: ["facebook.com", "fb.com", "fb.me"],
  instagram: ["instagram.com"],
  youtube: ["youtube.com", "youtu.be"],
  telegram: ["t.me", "telegram.me", "telegram.org"],
  tiktok: ["tiktok.com"],
};
export const KEYS = ["vodafone", "instapay", "whatsapp", "email", "facebook", "instagram", "youtube", "telegram", "tiktok", "note"];
const LABEL = { vodafone: "رقم فودافون كاش", instapay: "عنوان إنستا باي", whatsapp: "رقم واتساب", email: "الإيميل", facebook: "رابط فيسبوك", instagram: "رابط إنستجرام", youtube: "رابط يوتيوب", telegram: "رابط تليجرام", tiktok: "رابط تيك توك", note: "الملاحظة" };

const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";
const latin = (s) => s.replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d)));

function egMobile(v, key) {
  let d = latin(v).replace(/[\s\-().]/g, "");
  if (d.startsWith("+20")) d = "0" + d.slice(3); else if (d.startsWith("0020")) d = "0" + d.slice(4); else if (/^20\d{10}$/.test(d)) d = "0" + d.slice(2);
  if (!/^01[0125]\d{8}$/.test(d)) fail(400, LABEL[key] + " لازم يكون رقم موبايل مصري صحيح (مثال 01012345678)");
  return d;
}

export function normalize(key, raw) {
  let v = raw == null ? "" : String(raw).replace(/[\u0000-\u001f\u007f]/g, " ").trim();
  if (!v) return "";
  if (v.length > 300) fail(400, LABEL[key] + " طويل أوي");
  if (key === "vodafone") return egMobile(v, key);
  if (key === "whatsapp") {
    let d = latin(v).replace(/[\s\-().]/g, "");
    if (/^01[0125]\d{8}$/.test(d)) return "+20" + d.slice(1);
    if (d.startsWith("00")) d = "+" + d.slice(2);
    if (/^20\d{10}$/.test(d)) d = "+" + d;
    if (!/^\+\d{8,15}$/.test(d)) fail(400, LABEL[key] + " لازم يكون رقم صحيح (مثال 01012345678 أو +201012345678)");
    return d;
  }
  if (key === "instapay") {
    if (/^[\w.\-]{2,40}@[\w.\-]{2,30}$/.test(v)) return v.toLowerCase();
    const d = latin(v).replace(/[\s\-]/g, "");
    if (/^01[0125]\d{8}$/.test(d)) return d;
    fail(400, LABEL[key] + " لازم يكون بالشكل name@bank أو رقم موبايل");
  }
  if (key === "email") {
    if (v.length > 120 || !/^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/.test(v)) fail(400, "الإيميل غير صحيح");
    return v.toLowerCase();
  }
  if (key === "note") {
    if (v.length > 200) fail(400, "الملاحظة أطول من 200 حرف");
    return v;
  }
  if (SOCIAL_HOSTS[key]) {
    let u = v;
    if (!/^https?:\/\//i.test(u)) u = "https://" + u.replace(/^\/+/, "");
    let url;
    try { url = new URL(u); } catch { fail(400, LABEL[key] + " مش رابط صحيح"); }
    const host = url.hostname.toLowerCase().replace(/^(www|m)\./, "");
    if (url.username || url.password || !SOCIAL_HOSTS[key].some((h) => host === h || host.endsWith("." + h))) fail(400, LABEL[key] + " لازم يكون من موقع " + SOCIAL_HOSTS[key][0]);
    url.protocol = "https:";
    return url.toString();
  }
  fail(400, "إعداد غير معروف");
}

export async function publicSettings(env) {
  const { results } = await env.DB.prepare("SELECT key, value FROM settings").all();
  const out = {};
  for (const r of results) if (KEYS.includes(r.key) && r.value) out[r.key] = r.value;
  return json({ settings: out }, 200, { "cache-control": "public, max-age=30" });
}

export async function adminSaveSettings(env, u, b) {
  requireUser(u);
  if (!u.is_admin) fail(403, "مش مسموحلك بالعملية دي");
  await rateCheck(env, "admin:" + u.id, 60, 600);
  await rateHit(env, "admin:" + u.id, 600);
  const vals = b && b.values;
  if (!vals || typeof vals !== "object" || Array.isArray(vals)) fail(400, "طلب غير صحيح");
  for (const k of Object.keys(vals)) if (!KEYS.includes(k)) fail(400, "إعداد غير معروف");
  const clean = {};
  for (const k of Object.keys(vals)) clean[k] = normalize(k, vals[k]);
  const stmts = [];
  for (const [k, v] of Object.entries(clean)) {
    stmts.push(v
      ? env.DB.prepare("INSERT INTO settings (key, value, updated_at) VALUES (?,?,strftime('%Y-%m-%dT%H:%M:%fZ','now')) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at").bind(k, v)
      : env.DB.prepare("DELETE FROM settings WHERE key = ?").bind(k));
  }
  if (stmts.length) await env.DB.batch(stmts);
  return publicSettings(env).then(async (r) => json({ settings: (await r.json()).settings }));
}
