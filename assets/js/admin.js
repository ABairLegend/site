/* لوحة الأدمن: قائمة المستخدمين + ترقية/رجوع/إيقاف. الصلاحيات كلها في السيرفر. */
(function () {
  "use strict";
  var $ = function (s) { return document.querySelector(s); };
  var body, count, search, timer, me = null;
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function toast(m) { if (window.UI && UI.toast) UI.toast(m); }
  var ROLE = { student: "طالب", teacher: "مدرس" };
  function dateAr(iso) { try { return new Date(iso).toLocaleDateString("ar-EG", { year: "numeric", month: "short", day: "numeric" }); } catch (e) { return ""; } }

  function row(u) {
    var self = me && u.id === me.id, locked = self || u.is_admin;
    var role = u.is_admin ? "أدمن" : (ROLE[u.role] || u.role);
    var chip = u.is_admin ? "chip--dark" : (u.role === "teacher" ? "chip--success" : "chip--brand");
    var state = u.active ? '<span class="chip chip--success">نشط</span>' : '<span class="chip">موقوف</span>';
    var acts = "";
    if (!locked) {
      acts = (u.role === "teacher"
        ? '<button class="link-btn" type="button" data-act="role" data-role="student" data-id="' + esc(u.id) + '">رجّعه طالب</button> '
        : '<button class="link-btn" type="button" data-act="role" data-role="teacher" data-id="' + esc(u.id) + '">رقّيه مدرس</button> ') +
        '<button class="link-btn" type="button" data-act="active" data-active="' + (u.active ? "0" : "1") + '" data-id="' + esc(u.id) + '">' + (u.active ? "إيقاف" : "تفعيل") + "</button>";
    }
    return "<tr><td><b>" + esc(u.full_name) + "</b></td><td><bdi>" + esc(u.phone) + '</bdi></td><td><span class="chip ' + chip + '">' + esc(role) + "</span></td><td>" + dateAr(u.created_at) + "</td><td>" + state + "</td><td>" + acts + "</td></tr>";
  }
  function load() {
    return DB.api.admin.users(search.value).then(function (rows) {
      count.textContent = "(" + rows.length + ")";
      body.innerHTML = rows.length ? rows.map(row).join("") : '<tr><td colspan="6" class="muted" style="text-align:center;padding:22px">مفيش نتائج</td></tr>';
    }).catch(function (e) { body.innerHTML = '<tr><td colspan="6" class="muted" style="text-align:center;padding:22px">' + esc(e.message || "حصل خطأ") + "</td></tr>"; });
  }
  function init() {
    body = $("#usersBody"); count = $("#usersCount"); search = $("#userSearch");
    search.addEventListener("input", function () { clearTimeout(timer); timer = setTimeout(load, 250); });
    body.addEventListener("click", function (e) {
      var b = e.target.closest("[data-act]");
      if (!b || b.disabled) return;
      var id = b.getAttribute("data-id"), p;
      if (b.getAttribute("data-act") === "role") {
        var role = b.getAttribute("data-role");
        if (!confirm(role === "teacher" ? "ترقية الحساب ده لمدرس؟" : "رجوع الحساب ده لطالب؟")) return;
        p = DB.api.admin.setRole(id, role);
      } else {
        var on = b.getAttribute("data-active") === "1";
        if (!on && !confirm("إيقاف الحساب ده؟ هيتسجل خروجه فوراً.")) return;
        p = DB.api.admin.setActive(id, on);
      }
      b.disabled = true;
      p.then(function () { toast("تم"); return load(); }).catch(function (err) { b.disabled = false; toast(err.message || "حصل خطأ"); });
    });
    var out = $("[data-logout]");
    if (out) out.addEventListener("click", function (e) { e.preventDefault(); DB.auth.signOut().then(function () { location.href = "login.html"; }); });
    DB.auth.me().then(function (p) {
      me = p;
      if (DB.live && (!p || !p.is_admin)) { location.replace("dashboard.html"); return; }
      load();
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
