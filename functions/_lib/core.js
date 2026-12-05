// Shared helpers: responses, crypto, sessions, rate limiting.
// Everything here runs on Cloudflare Workers (Web Crypto only, no Node APIs).

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
export const fail = (status, message) => { throw new HttpError(status, message); };

export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff", ...headers },
  });
}

export const nowIso = () => new Date().toISOString();
export const uuid = () => crypto.randomUUID();
const enc = new TextEncoder();

export function b64(buf) {
  let s = ""; const a = new Uint8Array(buf);
  for (let i = 0; i < a.length; i++) s += String.fromCharCode(a[i]);
  return btoa(s);
}
export function unb64(str) {
  const bin = atob(str); const a = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
  return a;
}
export const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
export const randomHex = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));

export async function sha256Hex(str) {
  return hex(await crypto.subtle.digest("SHA-256", enc.encode(str)));
}

// Constant-time comparison of two equal-purpose byte strings.
export function timingSafeEqual(a, b) {
  const x = typeof a === "string" ? enc.encode(a) : a;
  const y = typeof b === "string" ? enc.encode(b) : b;
  let diff = x.length ^ y.length;
  const n = Math.max(x.length, y.length);
  for (let i = 0; i < n; i++) diff |= (x[i] || 0) ^ (y[i] || 0);
  return diff === 0;
}

/* ---------- passwords: PBKDF2-SHA256, per-user random salt ---------- */
// Workers cap PBKDF2 at 100,000 iterations.
export const PBKDF2_ITERATIONS = 100000;

async function pbkdf2(password, salt, iterations) {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  return crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256);
}
export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const bits = await pbkdf2(password, salt, PBKDF2_ITERATIONS);
  return { pw_hash: b64(bits), salt: b64(salt), iterations: PBKDF2_ITERATIONS };
}
export async function verifyPassword(password, cred) {
  const bits = await pbkdf2(password, unb64(cred.salt), cred.iterations);
  return timingSafeEqual(new Uint8Array(bits), unb64(cred.pw_hash));
}
// Burn the same CPU for unknown phones so response time does not reveal accounts.
let dummyCred = null;
export async function dummyVerify(password) {
  dummyCred = dummyCred || await hashPassword("dummy-password-for-timing");
  await verifyPassword(password, dummyCred);
}

/* ---------- sessions: random id in D1 + HMAC-signed cookie ---------- */
export const COOKIE = "abl_session";
export const SESSION_DAYS = 30;

async function hmacKey(env) {
  if (!env.SESSION_SECRET || env.SESSION_SECRET.length < 32) fail(500, "SESSION_SECRET is not configured (min 32 chars)");
  return crypto.subtle.importKey("raw", enc.encode(env.SESSION_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}
async function sign(env, value) {
  const sig = await crypto.subtle.sign("HMAC", await hmacKey(env), enc.encode(value));
  return hex(sig);
}
export async function createSession(env, request, userId) {
  const id = randomHex(16);
  const expires = new Date(Date.now() + SESSION_DAYS * 864e5).toISOString();
  await env.DB.prepare("INSERT INTO sessions (id, user_id, expires_at, ip, user_agent) VALUES (?,?,?,?,?)")
    .bind(id, userId, expires, clientIp(request), (request.headers.get("user-agent") || "").slice(0, 200)).run();
  // opportunistic cleanup of expired sessions
  await env.DB.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(nowIso()).run();
  const token = id + "." + await sign(env, id);
  return `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}`;
}
export const clearCookie = () => `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;

function readCookie(request, name) {
  const raw = request.headers.get("cookie") || "";
  for (const part of raw.split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}
export function sessionIdFromRequest(request) {
  const t = readCookie(request, COOKIE);
  if (!t) return null;
  const [id, sig] = t.split(".");
  return id && sig ? { id, sig } : null;
}

// Admins come only from the ADMIN_PHONES secret (comma-separated 01xxxxxxxxx or +20 1xxxxxxxxx numbers).
export function normPhone(v) {
  let d = String(v || "").replace(/[^\d]/g, "");
  if (d.startsWith("0020")) d = d.slice(4); else if (d.startsWith("20") && d.length === 12) d = d.slice(2);
  if (d.length === 10 && d.startsWith("1")) d = "0" + d;
  return d;
}
export function isAdminPhone(env, phone) {
  const p = normPhone(phone);
  return !!p && String(env.ADMIN_PHONES || "").split(",").map(normPhone).filter(Boolean).includes(p);
}
export const withAdmin = (env, p) => (p ? { ...p, is_admin: isAdminPhone(env, p.phone) } : p);

// Returns { id, role, full_name, phone, parent_phone, grade, created_at } or null.
export async function getUser(env, request) {
  const t = sessionIdFromRequest(request);
  if (!t) return null;
  const good = await sign(env, t.id);
  if (!timingSafeEqual(good, t.sig)) return null;
  const row = await env.DB.prepare(
    "SELECT p.id, p.role, p.full_name, p.phone, p.parent_phone, p.grade, p.created_at FROM sessions s JOIN profiles p ON p.id = s.user_id WHERE s.id = ? AND s.expires_at > ? AND p.active = 1"
  ).bind(t.id, nowIso()).first();
  return row ? withAdmin(env, row) : null;
}

export function clientIp(request) {
  return request.headers.get("cf-connecting-ip") || "unknown";
}

/* ---------- rate limiting (D1 counters) ---------- */
// check(): throws 429 when `key` already failed >= max times inside the window.
export async function rateCheck(env, key, max, windowSec) {
  const now = Math.floor(Date.now() / 1000);
  const row = await env.DB.prepare("SELECT count, window_start FROM rate_limits WHERE key = ?").bind(key).first();
  if (row && now - row.window_start < windowSec && row.count >= max) {
    fail(429, "محاولات كتير. استنى شوية وجرب تاني.");
  }
}
// hit(): records one attempt (opens a new window if the old one expired).
export async function rateHit(env, key, windowSec) {
  const now = Math.floor(Date.now() / 1000);
  await env.DB.prepare(
    `INSERT INTO rate_limits (key, count, window_start) VALUES (?, 1, ?)
     ON CONFLICT(key) DO UPDATE SET
       count = CASE WHEN ? - window_start >= ? THEN 1 ELSE count + 1 END,
       window_start = CASE WHEN ? - window_start >= ? THEN ? ELSE window_start END`
  ).bind(key, now, now, windowSec, now, windowSec, now).run();
}
export async function rateClear(env, key) {
  await env.DB.prepare("DELETE FROM rate_limits WHERE key = ?").bind(key).run();
}

/* ---------- validation helpers ---------- */
export const PHONE_RE = /^01[0-9]{9}$/;
export function str(v, max, name = "قيمة") {
  if (v == null) return null;
  if (typeof v !== "string") fail(400, `${name} غير صحيحة`);
  const s = v.trim();
  if (s.length > max) fail(400, `${name} طويلة جدًا`);
  return s;
}
export function reqStr(v, max, name) {
  const s = str(v, max, name);
  if (!s) fail(400, `${name} مطلوبة`);
  return s;
}
export function num(v, name, { min = -Infinity, max = Infinity } = {}) {
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) fail(400, `${name} غير صحيحة`);
  return n;
}
export const bool01 = (v) => (v === true || v === 1 || v === "1" || v === "true" ? 1 : 0);
