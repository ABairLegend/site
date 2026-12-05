// Homework uploads in Workers KV (binding FILES, value = file bytes, metadata = content type). Keys look like <studentId>/<homeworkId>/<ts>-<name>.
import { fail, json } from "./core.js";
import { requireUser, isEnrolled, teachesCourse, courseOfHomework } from "./authz.js";

const TYPES = { "application/pdf": 1, "image/jpeg": 1, "image/png": 1, "image/webp": 1, "image/heic": 1 };
const MAX = 20 * 1024 * 1024;   // KV allows 25 MiB per value

export async function uploadHomework(env, u, request) {
  requireUser(u);
  if (!env.FILES) fail(503, "تخزين الملفات مش مربوط بالسيرفر");
  const hw = request.headers.get("x-homework-id") || "";
  const name = (decodeURIComponent(request.headers.get("x-filename") || "file") || "file").replace(/[^\w.\-]+/g, "_").slice(-80);
  const type = (request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (!TYPES[type]) fail(400, "نوع الملف غير مدعوم. ارفع صورة أو PDF.");
  const len = Number(request.headers.get("content-length") || 0);
  if (!len || len > MAX) fail(400, "الملف أكبر من 20 ميجا");
  const cid = await courseOfHomework(env, hw);
  if (!cid || !(await isEnrolled(env, u, cid))) fail(403, "مش مسموحلك بالعملية دي");
  const body = await request.arrayBuffer();
  if (body.byteLength > MAX) fail(400, "الملف أكبر من 20 ميجا");
  const key = `${u.id}/${hw}/${Date.now()}-${name}`;
  try { await env.FILES.put(key, body, { metadata: { contentType: type } }); }
  catch (e) { console.error(e && e.stack || e); fail(502, "فشل حفظ الملف. جرب تاني بعد شوية."); }
  return json({ key });
}

export async function downloadFile(env, u, url) {
  requireUser(u);
  if (!env.FILES) fail(503, "تخزين الملفات مش مربوط بالسيرفر");
  const key = url.searchParams.get("key") || "";
  const [owner, hw] = key.split("/");
  if (!owner || !hw || key.includes("..")) fail(400, "ملف غير صحيح");
  const cid = await courseOfHomework(env, hw);
  const ok = owner === u.id || (cid && (await teachesCourse(env, u, cid)));
  if (!ok) fail(403, "مش مسموحلك بالعملية دي");
  let obj;
  try { obj = await env.FILES.getWithMetadata(key, "arrayBuffer"); }
  catch (e) { console.error(e && e.stack || e); fail(502, "مقدرناش نفتح الملف. جرب تاني."); }
  if (!obj || obj.value == null) fail(404, "الملف مش موجود");
  return new Response(obj.value, { headers: {
    "content-type": obj.metadata?.contentType || "application/octet-stream",
    "content-disposition": "attachment",
    "x-content-type-options": "nosniff", "cache-control": "private, no-store",
  } });
}
