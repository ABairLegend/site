/* إعدادات الموقع (الأدمن): بيانات الدفع والتواصل. التحقق الحقيقي في السيرفر. */
(function () {
  "use strict";
  var KEYS = ["vodafone", "instapay", "whatsapp", "email", "facebook", "instagram", "youtube", "telegram", "tiktok", "note"];
  var $ = function (s) { return document.querySelector(s); };
  function toast(m, t) { if (window.UI && UI.toast) UI.toast(m, t); }
  function fill(st) { KEYS.forEach(function (k) { $("#s_" + k).value = st[k] || ""; }); }
  function init() {
    var form = $("#settingsForm"), btn = $("#saveSettings"), status = $("#settingsStatus");
    var out = $("[data-logout]");
    if (out) out.addEventListener("click", function (e) { e.preventDefault(); DB.auth.signOut().then(function () { location.href = "login.html"; }); });
    DB.auth.me().then(function (p) {
      if (DB.live && (!p || !p.is_admin)) { location.replace("dashboard.html"); return; }
      return DB.api.admin.settings().then(fill);
    }).catch(function (e) { status.textContent = (e && e.message) || "حصل خطأ"; });
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      KEYS.forEach(function (k) { var er = $("#e_" + k); er.style.display = "none"; er.textContent = ""; $("#s_" + k).removeAttribute("aria-invalid"); });
      var values = {};
      KEYS.forEach(function (k) { values[k] = $("#s_" + k).value.trim(); });
      btn.disabled = true; status.textContent = "جاري الحفظ…";
      DB.api.admin.saveSettings(values).then(function (st) {
        fill(st); status.textContent = "اتحفظ."; toast("اتحفظت الإعدادات");
      }).catch(function (err) {
        var msg = (err && err.message) || "حصل خطأ، جرب تاني";
        status.textContent = "";
        // السيرفر بيرجّع رسالة بتبدأ باسم الحقل: نعلّمه
        var hit = null;
        KEYS.forEach(function (k) { var l = $('label[for="s_' + k + '"]').textContent.split(" (")[0]; if (!hit && msg.indexOf(l) === 0) hit = k; });
        if (msg.indexOf("الإيميل") === 0) hit = "email";
        if (msg.indexOf("الملاحظة") === 0) hit = "note";
        if (hit) { var er = $("#e_" + hit); er.textContent = msg; er.style.display = "block"; $("#s_" + hit).setAttribute("aria-invalid", "true"); $("#s_" + hit).focus(); }
        toast(msg, "error");
      }).then(function () { btn.disabled = false; });
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
