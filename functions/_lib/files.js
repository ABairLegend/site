// Homework uploads in R2. Keys look like <studentId>/<homeworkId>/<ts>-<name>.
import { fail, json } from "./core.js";
import { requireUser, isEnrolled, teachesCourse, courseOfHomework } from "./authz.js";

const TYPES = { "application/pdf": 1, "image/jpeg": 1, "image/png": 1, "image/webp": 1, "image/heic": 1 };
const MAX = 10 * 1024 * 1024;

export async function uploadHomework(env, u, request) {
  requireUser(u);
  if (!env.FILES) fail(503, "رفع الملفات لسه مش متفعّل");
  const hw = request.headers.get("x-homework-id") || "";
  const name = (decodeURIComponent(request.headers.get("x-filename") || "file") || "file").replace(/[^\w.\-]+/g, "_").slice(-80);
  const type = (request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (!TYPES[type]) fail(400, "نوع الملف غير مدعوم. ارفع صورة أو PDF.");
  const len = Number(request.headers.get("content-length") || 0);
  if (!len || len > MAX) fail(400, "الملف أكبر من 10 ميجا");
  const cid = await courseOfHomework(env, hw);
  if (!cid || !(await isEnrolled(env, u, cid))) fail(403, "مش مسموحلك بالعملية دي");
  const body = await request.arrayBuffer();
  if (body.byteLength > MAX) fail(400, "الملف أكبر من 10 ميجا");
  const key = `${u.id}/${hw}/${Date.now()}-${name}`;
  await env.FILES.put(key, body, { httpMetadata: { contentType: type } });
  return json({ key });
}

export async function downloadFile(env, u, url) {
  requireUser(u);
  if (!env.FILES) fail(503, "الملفات لسه مش متفعّلة");
  const key = url.searchParams.get("key") || "";
  const [owner, hw] = key.split("/");
  if (!owner || !hw || key.includes("..")) fail(400, "ملف غير صحيح");
  const cid = await courseOfHomework(env, hw);
  const ok = owner === u.id || (cid && (await teachesCourse(env, u, cid)));
  if (!ok) fail(403, "مش مسموحلك بالعملية دي");
  const obj = await env.FILES.get(key);
  if (!obj) fail(404, "الملف مش موجود");
  return new Response(obj.body, { headers: {
    "content-type": obj.httpMetadata?.contentType || "application/octet-stream",
    "content-disposition": "attachment",
    "x-content-type-options": "nosniff", "cache-control": "private, no-store",
  } });
}
