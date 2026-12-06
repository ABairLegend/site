// Single entry point for /api/*. Every request is authenticated here and
// every handler authorizes inside functions/_lib (see authz.js, policies.js).
import { HttpError, json, getUser, fail } from "../_lib/core.js";
import * as A from "../_lib/auth.js";
import { RPC } from "../_lib/rpc.js";
import { tSelect, tInsert, tUpdate, tDelete, tUpsert } from "../_lib/policies.js";
import { adminUsers, adminSetRole, adminSetActive } from "../_lib/admin.js";
import { publicSettings, adminSaveSettings } from "../_lib/settings.js";
import { uploadHomework, downloadFile } from "../_lib/files.js";

const jparse = (s, d) => { if (s == null || s === "") return d; try { return JSON.parse(s); } catch { fail(400, "طلب غير صحيح"); } };

async function body(request) {
  try { const b = await request.json(); return b && typeof b === "object" ? b : {}; } catch { fail(400, "طلب غير صحيح"); }
}

export async function onRequest({ request, env, params }) {
  try {
    if (!env.DB) fail(503, "قاعدة البيانات غير مربوطة");
    const url = new URL(request.url);
    const route = [].concat(params.route || []);
    const m = request.method;
    if (m !== "GET" && m !== "HEAD") {
      // CSRF: same-origin browser requests only, with a custom header a cross-site form cannot send
      const origin = request.headers.get("origin");
      if (!origin || new URL(origin).host !== url.host) fail(403, "طلب مرفوض");
      if (request.headers.get("x-abl") !== "1") fail(403, "طلب مرفوض");
    }
    const [a, b2] = route;

    if (a === "health") return json({ ok: true });
    if (a === "settings" && m === "GET") return await publicSettings(env);
    if (a === "auth") {
      if (b2 === "register" && m === "POST") return await A.register(env, request, await body(request));
      if (b2 === "login" && m === "POST") return await A.login(env, request, await body(request));
      if (b2 === "logout" && m === "POST") return await A.logout(env, request);
      const u = await getUser(env, request);
      if (b2 === "me" && m === "GET") return json({ profile: u });
      if (b2 === "change-password" && m === "POST") return await A.changePassword(env, request, u, await body(request));
      if (b2 === "reset-password" && m === "POST") return await A.resetPassword(env, u, await body(request));
      fail(404, "غير موجود");
    }
    const u = await getUser(env, request);
    if (a === "admin") {
      if (b2 === "users" && m === "GET") return await adminUsers(env, u, url.searchParams.get("q") || "");
      if (b2 === "settings" && m === "POST") return await adminSaveSettings(env, u, await body(request));
      if (b2 === "set-role" && m === "POST") return await adminSetRole(env, u, await body(request));
      if (b2 === "set-active" && m === "POST") return await adminSetActive(env, u, await body(request));
      fail(404, "غير موجود");
    }
    if (a === "rpc" && m === "POST") {
      if (!Object.prototype.hasOwnProperty.call(RPC, b2)) fail(404, "غير موجود");
      return json({ data: await RPC[b2](env, u, await body(request)) });
    }
    if (a === "files") {
      if (b2 === "homework" && m === "POST") return await uploadHomework(env, u, request);
      if (!b2 && m === "GET") return await downloadFile(env, u, url);
      fail(404, "غير موجود");
    }
    if (a === "t" && b2) {
      if (m === "GET") return json({ data: await tSelect(env, u, b2, { eq: jparse(url.searchParams.get("eq"), {}), order: jparse(url.searchParams.get("order"), null) }) });
      const b = await body(request);
      if (m === "POST") return json({ data: await tInsert(env, u, b2, b.rows ?? b.row) });
      if (m === "PATCH") return json({ data: await tUpdate(env, u, b2, b.eq, b.patch) });
      if (m === "PUT") return json({ data: await tUpsert(env, u, b2, b.row, b.keys) });
      if (m === "DELETE") return json({ data: await tDelete(env, u, b2, b.eq) });
    }
    fail(404, "غير موجود");
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    console.error(e && e.stack || e);
    return json({ error: "حصل خطأ في السيرفر" }, 500);
  }
}
