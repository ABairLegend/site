/* =========================================================
   منصة أ. عمرو وحيد — سكربت الواجهة (بدون مكتبات)
   ========================================================= */
(function () {
  "use strict";

  /* =========================================================
     إعدادات التواصل — الحاجة الوحيدة اللي محتاج تعدّلها
     ---------------------------------------------------------
     كل أزرار واتساب والسوشيال والتطبيقات في الموقع بتقرا من هنا.
     سيب القيمة فاضية ("") وهيظهر للطالب رسالة «هيتضاف قريبًا».
     اكتب القيمة الحقيقية وهتشتغل في كل الصفحات.
       whatsapp  : رقم واتساب بالصيغة الدولية بدون + ولا مسافات (مثال الشكل: 20XXXXXXXXXX)
       whatsappText : رسالة افتراضية اختيارية بتتفتح مع المحادثة
       facebook / instagram / youtube / telegram / tiktok : رابط الصفحة كامل (https://...)
       appstore / playstore : رابط التطبيق لما يتنشر
     ========================================================= */
  var SITE_CONFIG = {
    whatsapp: "",        // TODO: رقم واتساب المدرس (مطلوب)
    whatsappText: "السلام عليكم، عندي استفسار بخصوص المنصة",
    facebook: "",        // TODO
    instagram: "",       // TODO
    youtube: "",         // TODO
    telegram: "",        // TODO
    tiktok: "",          // TODO
    appstore: "",        // TODO: لما التطبيق يتنشر
    playstore: ""        // TODO: لما التطبيق يتنشر
  };

  /* ---------- أيقونات (SVG sprite) ---------- */
  var SPRITE = `
<svg xmlns="http://www.w3.org/2000/svg" style="display:none" aria-hidden="true">
  <symbol id="i-menu" viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></symbol>
  <symbol id="i-x" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></symbol>
  <symbol id="i-home" viewBox="0 0 24 24"><path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z"/></symbol>
  <symbol id="i-book" viewBox="0 0 24 24"><path d="M12 6.5C10.5 5 8.5 4.2 5 4.2v13.6c3.5 0 5.5.8 7 2.2 1.5-1.4 3.5-2.2 7-2.2V4.2c-3.5 0-5.5.8-7 2.3z"/><path d="M12 6.5v13.5"/></symbol>
  <symbol id="i-user" viewBox="0 0 24 24"><circle cx="12" cy="8" r="3.6"/><path d="M4.5 20c.8-3.6 3.8-5.6 7.5-5.6s6.7 2 7.5 5.6"/></symbol>
  <symbol id="i-login" viewBox="0 0 24 24"><path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4"/><path d="M10 8l-4 4 4 4"/><path d="M6 12h9"/></symbol>
  <symbol id="i-arrow" viewBox="0 0 24 24"><path d="M19 12H5"/><path d="M12 19l-7-7 7-7"/></symbol>
  <symbol id="i-check" viewBox="0 0 24 24"><path d="M5 12.5 10 17.5 19.5 7"/></symbol>
  <symbol id="i-check-circle" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M8.5 12.2l2.4 2.4 4.7-4.9"/></symbol>
  <symbol id="i-lock" viewBox="0 0 24 24"><rect x="4.5" y="10.5" width="15" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/></symbol>
  <symbol id="i-play" viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="none"/></symbol>
  <symbol id="i-phone" viewBox="0 0 24 24"><path d="M6.5 3.5h3l1.5 4-2 1.5a11 11 0 0 0 5.5 5.5l1.5-2 4 1.5v3a2 2 0 0 1-2 2A15.5 15.5 0 0 1 4.5 5.5a2 2 0 0 1 2-2z"/></symbol>
  <symbol id="i-whatsapp" viewBox="0 0 24 24"><path d="M20.5 11.6a8.5 8.5 0 0 1-12.6 7.5L3.5 20.5l1.4-4.3A8.5 8.5 0 1 1 20.5 11.6z"/><path d="M9 8.4c.2-.4.4-.4.7-.4h.5c.2 0 .4 0 .6.5l.8 1.8c.1.3 0 .5-.1.7l-.6.7c-.1.2-.2.4 0 .7a6 6 0 0 0 2.8 2.4c.3.1.5 0 .7-.1l.6-.7c.2-.2.4-.2.7-.1l1.8.9c.3.2.4.3.4.6v.5c0 .6-.4 1.4-1 1.7"/></symbol>
  <symbol id="i-mail" viewBox="0 0 24 24"><rect x="3.5" y="5.5" width="17" height="13" rx="2.5"/><path d="m4 7 8 6 8-6"/></symbol>
  <symbol id="i-download" viewBox="0 0 24 24"><path d="M12 4v10"/><path d="m8 10.5 4 4 4-4"/><path d="M5 19h14"/></symbol>
  <symbol id="i-chevron-down" viewBox="0 0 24 24"><path d="m6 9.5 6 6 6-6"/></symbol>
  <symbol id="i-chevron-left" viewBox="0 0 24 24"><path d="m14.5 6-6 6 6 6"/></symbol>
  <symbol id="i-clock" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></symbol>
  <symbol id="i-calendar" viewBox="0 0 24 24"><rect x="4" y="5.5" width="16" height="15" rx="2.5"/><path d="M8 3.5v4M16 3.5v4M4 10h16"/></symbol>
  <symbol id="i-file" viewBox="0 0 24 24"><path d="M14 3.5H7a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8.5z"/><path d="M14 3.5v5h5"/><path d="M9 13h6M9 16.5h4"/></symbol>
  <symbol id="i-upload" viewBox="0 0 24 24"><path d="M12 20V9"/><path d="m7.5 13.5 4.5-4.5 4.5 4.5"/><path d="M5 4.5h14"/></symbol>
  <symbol id="i-trash" viewBox="0 0 24 24"><path d="M4.5 7h15"/><path d="M9.5 7V5.5A1.5 1.5 0 0 1 11 4h2a1.5 1.5 0 0 1 1.5 1.5V7"/><path d="M6.5 7l.8 12a2 2 0 0 0 2 1.9h5.4a2 2 0 0 0 2-1.9l.8-12"/><path d="M10 11v6M14 11v6"/></symbol>
  <symbol id="i-search" viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></symbol>
  <symbol id="i-star" viewBox="0 0 24 24"><path d="m12 3.6 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" fill="currentColor" stroke="none"/></symbol>
  <symbol id="i-shield" viewBox="0 0 24 24"><path d="M12 3.5 5 6v5.5c0 4.3 3 7.4 7 9 4-1.6 7-4.7 7-9V6z"/><path d="m9 12 2 2 4-4"/></symbol>
  <symbol id="i-chart" viewBox="0 0 24 24"><path d="M4 20V4"/><path d="M4 20h16"/><path d="M8 16v-4M12.5 16V8M17 16v-6"/></symbol>
  <symbol id="i-wallet" viewBox="0 0 24 24"><rect x="3.5" y="6" width="17" height="13" rx="3"/><path d="M3.5 10h17"/><path d="M16.5 14.5h1.5"/></symbol>
  <symbol id="i-copy" viewBox="0 0 24 24"><rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M15 5.5A2.5 2.5 0 0 0 12.5 3H6.5A2.5 2.5 0 0 0 4 5.5v6A2.5 2.5 0 0 0 6.5 14"/></symbol>
  <symbol id="i-edit" viewBox="0 0 24 24"><path d="M16.5 4.5a2.1 2.1 0 0 1 3 3L9 18l-4 1 1-4z"/></symbol>
  <symbol id="i-plus" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></symbol>
  <symbol id="i-logout" viewBox="0 0 24 24"><path d="M9 4H5.5A1.5 1.5 0 0 0 4 5.5v13A1.5 1.5 0 0 0 5.5 20H9"/><path d="M15 8l4 4-4 4"/><path d="M9.5 12H19"/></symbol>
  <symbol id="i-grid" viewBox="0 0 24 24"><rect x="4" y="4" width="7" height="7" rx="1.6"/><rect x="13" y="4" width="7" height="7" rx="1.6"/><rect x="4" y="13" width="7" height="7" rx="1.6"/><rect x="13" y="13" width="7" height="7" rx="1.6"/></symbol>
  <symbol id="i-award" viewBox="0 0 24 24"><circle cx="12" cy="9" r="5.5"/><path d="m8.5 13.5-1.5 7 5-2.6 5 2.6-1.5-7"/></symbol>
  <symbol id="i-alert" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 8v4.5"/><path d="M12 16h.01"/></symbol>
  <symbol id="i-info" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 11v5"/><path d="M12 8h.01"/></symbol>
  <symbol id="i-eye" viewBox="0 0 24 24"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/></symbol>
  <symbol id="i-eye-off" viewBox="0 0 24 24"><path d="M4 4l16 16"/><path d="M9.9 5.9A9.7 9.7 0 0 1 12 5.7c6 0 9.5 6.3 9.5 6.3a17 17 0 0 1-2.8 3.6"/><path d="M6.6 8.3A16.6 16.6 0 0 0 2.5 12S6 18.3 12 18.3a9.6 9.6 0 0 0 4.1-.9"/><path d="M10.3 10.3a2.4 2.4 0 0 0 3.4 3.4"/></symbol>
  <symbol id="i-users" viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.4"/><path d="M3 19.5c.7-3.1 3.1-4.9 6-4.9s5.3 1.8 6 4.9"/><path d="M16 5.2a3.4 3.4 0 0 1 0 6.6"/><path d="M18 14.9c2 .5 3.3 2 3.8 4.1"/></symbol>
  <symbol id="i-video" viewBox="0 0 24 24"><rect x="3" y="6" width="12" height="12" rx="2.5"/><path d="m15 10.5 5-3v10l-5-3z"/></symbol>
  <symbol id="i-card" viewBox="0 0 24 24"><rect x="3" y="5.5" width="18" height="13" rx="3"/><path d="M3 10h18"/><path d="M7 14.5h4"/></symbol>
  <symbol id="i-globe" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17"/><path d="M12 3.5c2.4 2.4 3.6 5.3 3.6 8.5s-1.2 6.1-3.6 8.5c-2.4-2.4-3.6-5.3-3.6-8.5S9.6 5.9 12 3.5z"/></symbol>
  <symbol id="i-phone-device" viewBox="0 0 24 24"><rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 18h2"/></symbol>
  <symbol id="i-filter" viewBox="0 0 24 24"><path d="M4 6h16l-6 7v5l-4 2v-7z"/></symbol>
  <symbol id="i-tag" viewBox="0 0 24 24"><path d="M4 5.5V11l8.5 8.5a2 2 0 0 0 2.8 0l4.2-4.2a2 2 0 0 0 0-2.8L11 4H5.5A1.5 1.5 0 0 0 4 5.5z"/><circle cx="8" cy="8" r="1.2"/></symbol>
  <symbol id="i-trophy" viewBox="0 0 24 24"><path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 5.5H5.5A2.5 2.5 0 0 0 8 10M16 5.5h2.5A2.5 2.5 0 0 1 16 10"/><path d="M12 13v4M8.5 20.5h7"/></symbol>
  <symbol id="i-facebook" viewBox="0 0 24 24"><path d="M13.5 21v-7.5h2.5l.4-3h-2.9V8.6c0-.9.3-1.5 1.6-1.5h1.4V4.4c-.6-.1-1.5-.2-2.5-.2-2.4 0-4 1.5-4 4.1v2.2H7.5v3H10V21z" fill="currentColor" stroke="none"/></symbol>
  <symbol id="i-instagram" viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="5"/><circle cx="12" cy="12" r="3.6"/><circle cx="17" cy="7" r="1.1" fill="currentColor" stroke="none"/></symbol>
  <symbol id="i-youtube" viewBox="0 0 24 24"><rect x="2.5" y="6" width="19" height="12.5" rx="4" fill="currentColor" stroke="none"/><path d="m10.5 9.8 4.5 2.7-4.5 2.7z" fill="#fff" stroke="none"/></symbol>
  <symbol id="i-telegram" viewBox="0 0 24 24"><path d="M21 4 3 11.2l5.4 2 2.1 5.3 3-3.5 5 3.2z" fill="currentColor" stroke="none"/></symbol>
  <symbol id="i-tiktok" viewBox="0 0 24 24"><path d="M14.5 3.5v10.2a3.7 3.7 0 1 1-3.7-3.7c.2 0 .4 0 .6.1"/><path d="M14.5 3.5c.4 2.4 2 3.7 4.3 3.9"/></symbol>
  <symbol id="i-apple" viewBox="0 0 24 24"><path d="M16.2 12.6c0-2.3 1.9-3.4 2-3.5-1.1-1.6-2.8-1.8-3.4-1.8-1.4-.2-2.8.8-3.5.8s-1.8-.8-3-.8c-1.5 0-3 .9-3.8 2.3-1.6 2.8-.4 7 1.2 9.3.8 1.1 1.7 2.3 3 2.2 1.2 0 1.6-.8 3.1-.8s1.9.8 3.1.8 2.1-1.1 2.9-2.2c.9-1.3 1.3-2.5 1.3-2.6-.1 0-2.9-1.1-2.9-3.7z" fill="currentColor" stroke="none"/><path d="M14 5.3c.6-.8 1-1.9.9-3-.9 0-2 .6-2.7 1.4-.6.7-1.1 1.8-.9 2.9 1 .1 2-.5 2.7-1.3z" fill="currentColor" stroke="none"/></symbol>
  <symbol id="i-play-store" viewBox="0 0 24 24"><path d="M4 3.5 15.5 12 4 20.5z" fill="currentColor" stroke="none"/><path d="M4 3.5 15.5 12l3.6-2.6c.8-.6.8-2.2 0-2.8L15.5 4z" fill="currentColor" opacity=".55" stroke="none"/><path d="M4 20.5 15.5 12l3.6 2.6c.8.6.8 2.2 0 2.8L15.5 20z" fill="currentColor" opacity=".55" stroke="none"/></symbol>
</svg>`;

  function injectSprite() {
    if (document.getElementById("svg-sprite")) return;
    var holder = document.createElement("div");
    holder.id = "svg-sprite";
    holder.innerHTML = SPRITE;
    document.body.insertBefore(holder, document.body.firstChild);
  }

  /* ---------- أدوات ---------- */
  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }
  function on(el, ev, fn) { if (el) el.addEventListener(ev, fn); }

  function toast(msg, type) {
    var box = $(".toast");
    if (!box) {
      box = document.createElement("div");
      box.className = "toast";
      document.body.appendChild(box);
    }
    var item = document.createElement("div");
    item.className = "toast__item" + (type === "error" ? " is-error" : "");
    item.innerHTML = '<svg class="icon"><use href="#' + (type === "error" ? "i-alert" : "i-check-circle") + '"/></svg><span></span>';
    $("span", item).textContent = msg;
    box.appendChild(item);
    requestAnimationFrame(function () { item.classList.add("is-in"); });
    setTimeout(function () {
      item.classList.remove("is-in");
      setTimeout(function () { item.remove(); }, 350);
    }, 3200);
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function () { toast("تم النسخ"); }, fallback);
    } else { fallback(); }
    function fallback() {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); toast("تم النسخ"); }
      catch (e) { toast("مش قادر أنسخ، انسخ الرقم يدوي", "error"); }
      ta.remove();
    }
  }

  /* ---------- الهيدر ---------- */
  function initHeader() {
    var header = $("[data-header]");
    if (!header) return;
    var onScroll = function () {
      header.classList.toggle("is-scrolled", window.scrollY > 12);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
  }

  /* ---------- القائمة الجانبية ---------- */
  function initDrawer() {
    var drawer = $("#drawer");
    if (!drawer) return;
    var lastFocus = null;
    function open() {
      lastFocus = document.activeElement;
      drawer.classList.add("is-open");
      drawer.setAttribute("aria-hidden", "false");
      document.body.classList.add("is-locked");
      var first = $(".drawer__item", drawer);
      if (first) setTimeout(function () { first.focus(); }, 120);
    }
    function close() {
      drawer.classList.remove("is-open");
      drawer.setAttribute("aria-hidden", "true");
      document.body.classList.remove("is-locked");
      if (lastFocus) lastFocus.focus();
    }
    $$("[data-drawer-open]").forEach(function (b) { on(b, "click", open); });
    $$("[data-drawer-close]").forEach(function (b) { on(b, "click", close); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && drawer.classList.contains("is-open")) close();
    });
    $$("a", drawer).forEach(function (a) {
      on(a, "click", function () { if (!a.hasAttribute("data-keep")) close(); });
    });
  }

  /* ---------- الظهور عند التمرير ---------- */
  function initReveal() {
    var items = $$(".reveal");
    if (!items.length) return;
    document.documentElement.classList.add("has-reveal");
    if (!("IntersectionObserver" in window)) {
      items.forEach(function (el) { el.classList.add("is-in"); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var el = entry.target;
        var siblings = el.parentElement ? Array.prototype.indexOf.call(el.parentElement.children, el) : 0;
        el.style.transitionDelay = Math.min(siblings * 60, 240) + "ms";
        el.classList.add("is-in");
        io.unobserve(el);
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
    items.forEach(function (el) { io.observe(el); });
  }

  /* ---------- روابط التواصل (من SITE_CONFIG) ---------- */
  function initContacts() {
    $$("[data-contact]").forEach(function (el) {
      var key = el.getAttribute("data-contact");
      var val = (SITE_CONFIG[key] || "").trim();
      if (key === "whatsapp" && val) {
        var digits = val.replace(/\D/g, "");
        var text = el.getAttribute("data-wa-text") || SITE_CONFIG.whatsappText || "";
        val = "https://wa.me/" + digits + (text ? "?text=" + encodeURIComponent(text) : "");
      }
      if (/^https?:\/\//.test(val)) {
        el.setAttribute("href", val);
        el.setAttribute("target", "_blank");
        el.setAttribute("rel", "noopener");
        return;
      }
      el.setAttribute("data-contact-pending", "");
      on(el, "click", function (e) {
        e.preventDefault();
        toast("الرابط ده هيتضاف قريبًا", "error");
      });
    });
  }

  /* ---------- روابط قيد الإنشاء ---------- */
  function initSoon() {
    $$("[data-soon]").forEach(function (el) {
      on(el, "click", function (e) {
        e.preventDefault();
        toast("الصفحة دي هتتضاف في المرحلة الجاية", "error");
      });
    });
  }

  /* ---------- كلمة المرور ---------- */
  function initPasswords() {
    $$("[data-toggle-pass]").forEach(function (btn) {
      on(btn, "click", function () {
        var input = btn.parentElement.querySelector("input");
        if (!input) return;
        var show = input.type === "password";
        input.type = show ? "text" : "password";
        btn.innerHTML = '<svg class="icon"><use href="#' + (show ? "i-eye-off" : "i-eye") + '"/></svg>';
        btn.setAttribute("aria-label", show ? "إخفاء كلمة المرور" : "إظهار كلمة المرور");
      });
    });
  }

  /* ---------- تنسيق الموبايل ---------- */
  function initPhones() {
    $$("[data-phone]").forEach(function (input) {
      on(input, "input", function () {
        var v = input.value.replace(/\D/g, "").slice(0, 11);
        input.value = v;
      });
    });
  }

  /* ---------- كود التفعيل ---------- */
  function initCodeInput() {
    $$("[data-code]").forEach(function (input) {
      on(input, "input", function () {
        input.value = input.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10);
        input.classList.remove("is-ok", "is-bad");
      });
    });
  }

  /* ---------- النسخ ---------- */
  function initCopy() {
    $$("[data-copy]").forEach(function (btn) {
      on(btn, "click", function (e) {
        e.preventDefault();
        var val = btn.getAttribute("data-copy");
        if (val === "target") {
          var t = $(btn.getAttribute("data-copy-target"));
          if (t) val = t.value;
        }
        copyText(val || "");
      });
    });
  }

  /* ---------- التحقق من النماذج ---------- */
  function setError(field, message) {
    if (!field) return;
    field.classList.add("has-error");
    var err = field.querySelector(".err");
    if (err && message) {
      err.innerHTML = '<svg class="icon"><use href="#i-alert"/></svg><span>' + message + "</span>";
    }
  }
  function clearError(field) {
    if (!field) return;
    field.classList.remove("has-error");
  }
  function fieldOf(input) { return input.closest(".field") || input.parentElement; }

  function initForms() {
    $$("form[data-validate]").forEach(function (form) {
      var inputs = $$("input, select", form);
      inputs.forEach(function (inp) {
        on(inp, "input", function () { clearError(fieldOf(inp)); });
        on(inp, "change", function () { clearError(fieldOf(inp)); });
      });

      on(form, "submit", function (e) {
        e.preventDefault();
        var bad = [];
        inputs.forEach(function (inp) {
          var f = fieldOf(inp);
          clearError(f);
          var val = (inp.value || "").trim();
          if (inp.required && !val) { setError(f, "الحقل ده مطلوب"); bad.push(inp); return; }
          if (inp.type === "tel") {
            if (!/^01[0-9]{9}$/.test(val)) { setError(f, "رقم الموبايل لازم 11 رقم ويبدأ بـ 01"); bad.push(inp); return; }
          }
          if (inp.type === "password" && inp.dataset.min) {
            if (val.length < Number(inp.dataset.min)) { setError(f, "كلمة المرور لازم " + inp.dataset.min + " حروف على الأقل"); bad.push(inp); return; }
          }
          if (inp.dataset.match) {
            var other = $(inp.dataset.match, form);
            if (other && other.value !== val) { setError(f, "كلمتا المرور مش متطابقتين"); bad.push(inp); }
          }
        });
        var terms = form.querySelector("[data-terms]");
        if (terms && !terms.checked) {
          toast("لازم توافق على الشروط وسياسة الخصوصية", "error");
          bad.push(terms);
        }
        if (bad.length) {
          if (bad[0].focus) bad[0].focus();
          return;
        }
        var go = form.getAttribute("data-success");
        var msg = form.getAttribute("data-message") || "تم بنجاح";
        toast(msg);
        setTimeout(function () {
          if (go) window.location.href = go;
          else form.reset();
        }, 650);
      });
    });
  }

  /* ---------- صفحة تفعيل الكود ---------- */
  function initActivate() {
    var form = $("[data-activate]");
    if (!form) return;
    var codeInput = $("#activationCode", form);
    var errorBox = $("#activateError");
    var successBox = $("#activateSuccess");
    var valid = ["A7K2M9Q4Z1", "AMR2025MATH"];

    function showError(message) {
      if (!errorBox) return;
      var span = errorBox.querySelector("span");
      if (span) span.textContent = message;
      else errorBox.textContent = message;
      errorBox.style.display = "flex";
    }

    on(form, "submit", function (e) {
      e.preventDefault();
      var code = (codeInput.value || "").trim().toUpperCase();
      if (code.length !== 10) {
        codeInput.classList.add("is-bad");
        codeInput.classList.remove("is-ok");
        showError("الكود لازم يكون 10 حروف أو أرقام — راجع الكود اللي وصلك.");
        return;
      }
      if (valid.indexOf(code) === -1) {
        codeInput.classList.add("is-bad");
        codeInput.classList.remove("is-ok");
        showError("الكود غلط أو مستخدم قبل كده. تواصل مع الدعم لو متأكد إنه صح.");
        return;
      }
      codeInput.classList.remove("is-bad");
      codeInput.classList.add("is-ok");
      errorBox.style.display = "none";
      form.style.display = "none";
      successBox.classList.add("is-visible");
      toast("اتفعّل الكورس بنجاح");
    });
  }

  /* ---------- فلاتر الكورسات ---------- */
  function initCourseFilters() {
    var page = $("[data-courses-page]");
    if (!page) return;
    var rows = $$("[data-course]", page);
    var search = $("#courseSearch", page);
    var sort = $("#courseSort", page);
    var countEl = $("#resultsCount", page);
    var empty = $("#coursesEmpty", page);
    var list = $("#coursesList", page);
    var grade = "all";

    function apply() {
      var q = (search && search.value || "").trim();
      var shown = 0;
      rows.forEach(function (row) {
        var okGrade = grade === "all" || row.dataset.grade === grade;
        var okText = !q || row.dataset.title.indexOf(q) !== -1;
        var visible = okGrade && okText;
        row.style.display = visible ? "" : "none";
        if (visible) shown++;
      });
      if (countEl) countEl.textContent = shown;
      if (empty) empty.style.display = shown ? "none" : "block";
      if (list && sort) {
        var arr = rows.slice();
        var mode = sort.value;
        arr.sort(function (a, b) {
          if (mode === "price-asc") return Number(a.dataset.price) - Number(b.dataset.price);
          if (mode === "price-desc") return Number(b.dataset.price) - Number(a.dataset.price);
          return Number(b.dataset.new) - Number(a.dataset.new);
        });
        arr.forEach(function (r) { list.appendChild(r); });
      }
    }

    $$("[data-grade]", page).forEach(function (btn) {
      on(btn, "click", function () {
        $$("[data-grade]", page).forEach(function (b) { b.classList.remove("is-active"); });
        btn.classList.add("is-active");
        grade = btn.dataset.grade;
        apply();
      });
    });
    on(search, "input", apply);
    on(sort, "change", apply);
  }

  /* ---------- الدروس ---------- */
  function initLessons() {
    var list = $("[data-lessons]");
    if (!list) return;
    var bar = $("#courseProgressBar");
    var pctEl = $("#courseProgressText");

    $$(".lesson__head", list).forEach(function (head) {
      on(head, "click", function () {
        var lesson = head.closest(".lesson");
        lesson.classList.toggle("is-open");
      });
      on(head, "keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          head.click();
        }
      });
    });

    $$("[data-complete]", list).forEach(function (btn) {
      on(btn, "click", function (e) {
        e.stopPropagation();
        var lesson = btn.closest(".lesson");
        lesson.classList.toggle("is-done");
        var done = lesson.classList.contains("is-done");
        btn.textContent = done ? "تم إنهاء الدرس" : "خلصت الدرس";
        btn.classList.toggle("btn--soft", !done);
        btn.classList.toggle("btn--primary", done);
        var total = Number(list.dataset.total) || $$(".lesson", list).length;
        var completed = $$(".lesson.is-done", list).length;
        var pct = Math.round((completed / total) * 100);
        if (bar) bar.style.width = pct + "%";
        if (pctEl) pctEl.textContent = completed + " من " + total + " دروس (" + pct + "%)";
        toast(done ? "تم تسجيل الدرس في تقدمك" : "تم إلغاء تسجيل الدرس");
      });
    });

    $$("[data-locked]", list).forEach(function (el) {
      on(el, "click", function (e) {
        e.preventDefault();
        toast("الدرس ده مقفول — فعّل الكورس الأول", "error");
      });
    });
  }

  /* ---------- التابات ---------- */
  function initTabs() {
    $$("[data-tabs]").forEach(function (wrap) {
      var buttons = $$("[data-tab]", wrap);
      function activate(btn) {
        buttons.forEach(function (b) { b.classList.remove("is-active"); });
        btn.classList.add("is-active");
        var scope = wrap.getAttribute("data-tabs");
        var panels = $$("[data-panel]", scope ? document.querySelector(scope) : wrap.parentElement);
        panels.forEach(function (p) {
          p.classList.toggle("is-active", p.dataset.panel === btn.dataset.tab);
        });
      }
      buttons.forEach(function (btn) {
        on(btn, "click", function () { activate(btn); });
      });

      // فتح تاب مباشرة من الرابط: ?tab=codes أو #codes
      var wanted = new URLSearchParams(location.search).get("tab") ||
        (location.hash ? location.hash.slice(1) : "");
      if (wanted) {
        var match = buttons.filter(function (b) { return b.dataset.tab === wanted; })[0];
        if (match) activate(match);
      }
    });
  }

  /* ---------- المودال ---------- */
  function openModal(id) {
    var m = document.getElementById(id);
    if (!m) return;
    m.classList.add("is-open");
    m.setAttribute("aria-hidden", "false");
    document.body.classList.add("is-locked");
  }
  function closeModal(el) {
    var m = el.closest ? el.closest(".modal") : null;
    if (!m) m = el;
    m.classList.remove("is-open");
    m.setAttribute("aria-hidden", "true");
    document.body.classList.remove("is-locked");
  }
  function initModals() {
    $$("[data-modal-open]").forEach(function (b) {
      on(b, "click", function () { openModal(b.dataset.modalOpen); });
    });
    $$("[data-modal-close]").forEach(function (b) {
      on(b, "click", function () { closeModal(b); });
    });
    document.addEventListener("keydown", function (e) {
      if (e.key !== "Escape") return;
      var open = $(".modal.is-open");
      if (open) closeModal(open);
    });
  }

  /* ---------- لوحة المدرس: توليد الأكواد ---------- */
  function randomCode() {
    var chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    var out = "";
    for (var i = 0; i < 10; i++) out += chars.charAt(Math.floor(Math.random() * chars.length));
    return out;
  }

  function initCodes() {
    var body = $("#codesBody");
    if (!body) return;
    var generateBtn = $("#generateCodes");
    var countInput = $("#codesCount");
    var courseSelect = $("#codesCourse");
    var downloadBtn = $("#downloadCodes");

    on(generateBtn, "click", function () {
      var count = Math.max(1, Math.min(100, Number(countInput.value) || 10));
      var course = courseSelect ? courseSelect.options[courseSelect.selectedIndex].text : "الكورس";
      body.innerHTML = "";
      for (var i = 0; i < count; i++) {
        var code = randomCode();
        var tr = document.createElement("tr");
        tr.innerHTML =
          '<td><bdi style="font-weight:800;letter-spacing:1px">' + code + "</bdi></td>" +
          "<td>" + course + "</td>" +
          '<td><span class="tag tag--gray">غير مستخدم</span></td>' +
          '<td class="muted">—</td>' +
          '<td><button class="link-btn" type="button" data-code-copy>نسخ</button></td>';
        (function (btn, value) {
          on(btn, "click", function () { copyText(value); });
        })($("[data-code-copy]", tr), code);
        body.appendChild(tr);
      }
      toast("تم توليد " + count + " كود للكورس");
    });

    on(downloadBtn, "click", function () {
      var rows = $$("tr", body);
      if (!rows.length) { toast("مفيش أكواد تتنزّل، ولّد أكواد الأول", "error"); return; }
      var lines = ["code,course,status,used_by"];
      rows.forEach(function (tr) {
        var cells = $$("td", tr);
        lines.push(['"' + cells[0].textContent + '"', '"' + cells[1].textContent + '"', '"' + cells[2].textContent + '"', '""'].join(","));
      });
      var blob = new Blob(["\ufeff" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "activation-codes.csv";
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast("تم تنزيل ملف الـ CSV");
    });
  }

  /* ---------- لوحة المدرس: المساحة ---------- */
  function initStorage() {
    var wrap = $("[data-storage]");
    if (!wrap) return;
    var rows = $$("[data-file]", wrap);
    var checkAll = $("#checkAll");
    var countEl = $("#selCount");
    var sizeEl = $("#selSize");
    var deleteBtn = $("#deleteSelected");
    var meterFill = $("#storageFill");
    var meterEl = $("#storageMeter");
    var usedText = $("#storageUsedText");
    var banner = $("#storageBanner");
    var totalGB = 10;
    var baseMB = Number(wrap.dataset.base || 0);
    var pending = [];

    function mbToText(mb) {
      if (mb < 1) return Math.round(mb * 1024) + " كيلو";
      if (mb < 1024) return (Math.round(mb * 10) / 10).toFixed(1) + " ميجا";
      return (mb / 1024).toFixed(2) + " جيجا";
    }

    function selectedRows() {
      return rows.filter(function (r) {
        var c = $(".file-check", r);
        return c && c.checked;
      });
    }

    function sumMB(list) {
      return list.reduce(function (sum, r) { return sum + Number(r.dataset.size); }, 0);
    }

    function refresh() {
      var selected = selectedRows();
      var size = sumMB(selected);
      if (countEl) countEl.textContent = selected.length;
      if (sizeEl) sizeEl.textContent = mbToText(size);
      if (deleteBtn) deleteBtn.disabled = selected.length === 0;
      if (checkAll) {
        var visible = rows.filter(function (r) { return r.style.display !== "none"; });
        var visibleSelected = visible.filter(function (r) { return $(".file-check", r).checked; });
        checkAll.checked = visible.length > 0 && visibleSelected.length === visible.length;
        checkAll.indeterminate = visibleSelected.length > 0 && visibleSelected.length < visible.length;
      }
      var usedMB = baseMB + sumMB(rows);
      var pct = Math.min(100, (usedMB / (totalGB * 1024)) * 100);
      if (meterFill) meterFill.style.width = pct.toFixed(1) + "%";
      if (meterEl) {
        meterEl.classList.toggle("is-warn", pct > 60 && pct <= 85);
        meterEl.classList.toggle("is-danger", pct > 85);
      }
      if (usedText) usedText.textContent = mbToText(usedMB) + " من " + totalGB + " جيجا (" + pct.toFixed(0) + "%)";
      if (banner) {
        banner.classList.toggle("is-over", pct >= 80);
        var label = banner.querySelector("span");
        if (label && pct < 80) {
          label.textContent = "المساحة تحت الحد الآمن. لما تتخطى 80% هيظهرلك تنبيه — وتقدر تحذف الملفات القديمة من هنا.";
        }
        if (label && pct >= 80) {
          label.textContent = "المساحة وصلت " + pct.toFixed(0) + "% من 10 جيجا — احذف ملفات قديمة عشان ما تقفش عن الرفع.";
        }
      }
    }

    function openDelete(list) {
      if (!list.length) return;
      pending = list;
      $("#delCount").textContent = list.length;
      $("#delSize").textContent = mbToText(sumMB(list));
      openModal("deleteModal");
    }

    $$(".file-check", wrap).forEach(function (c) { on(c, "change", refresh); });

    on(checkAll, "change", function () {
      rows.forEach(function (r) {
        var c = $(".file-check", r);
        if (c && r.style.display !== "none") c.checked = checkAll.checked;
      });
      refresh();
    });

    on($("#selectAllFiles"), "click", function () {
      rows.forEach(function (r) {
        var c = $(".file-check", r);
        if (c && r.style.display !== "none") c.checked = true;
      });
      refresh();
    });

    on($("#clearSelection"), "click", function () {
      $$(".file-check", wrap).forEach(function (c) { c.checked = false; });
      if (checkAll) checkAll.checked = false;
      refresh();
    });

    on(deleteBtn, "click", function () { openDelete(selectedRows()); });

    $$("[data-delete-one]", wrap).forEach(function (btn) {
      on(btn, "click", function () {
        var row = btn.closest("[data-file]");
        if (row) openDelete([row]);
      });
    });

    on($("#confirmDelete"), "click", function () {
      if (!pending.length) return;
      var count = pending.length;
      var freed = sumMB(pending);
      pending.forEach(function (r) { r.remove(); });
      pending = [];
      rows = $$("[data-file]", wrap);
      closeModal($("#deleteModal"));
      refresh();
      toast("تم حذف " + count + " ملف — اترجع " + mbToText(freed) + " من المساحة");
    });

    var filter = $("#storageFilter");
    on(filter, "change", function () {
      var v = filter.value;
      rows.forEach(function (r) {
        var size = Number(r.dataset.size);
        var age = Number(r.dataset.age);
        var type = r.dataset.type;
        var show = true;
        if (v === "old30") show = age > 30;
        if (v === "old60") show = age > 60;
        if (v === "big") show = size > 1024;
        if (v === "pdf") show = type === "pdf";
        r.style.display = show ? "" : "none";
      });
      $$(".file-check", wrap).forEach(function (c) { c.checked = false; });
      refresh();
    });

    refresh();
  }

  /* ---------- مشغّل الفيديو (Plyr + يوتيوب) ---------- */
  function initPlayer() {
    var root = $("[data-player]");
    if (!root) return;

    var titleEl = $("[data-player-title]", root);
    var ytLink = $("[data-player-yt]", root);
    var fallback = $(".player__fallback", root);
    var demoNote = $(".player__demo");
    var player = null;
    var current = {
      id: root.dataset.video || "",
      title: root.dataset.title || ""
    };

    // لو الصفحة مفتوحة بالدبل كليك (file://) يوتيوب بيمنع التشغيل — ننبّه
    if (location.protocol === "file:") {
      if (demoNote) {
        demoNote.innerHTML = '<svg class="icon" style="flex:none"><use href="#i-alert"></use></svg>' +
          '<span>الفيديو محتاج يفتح من السيرفر المحلي مش بالدبل كليك. شغّل <bdi style="font-weight:800">tools/server.mjs</bdi> وافتح <bdi style="font-weight:800">http://127.0.0.1:5178</bdi>.</span>';
        demoNote.style.background = "#fdecef";
        demoNote.style.borderColor = "#f6c9ce";
        demoNote.style.color = "#a02a33";
      }
    }

    function updateChrome(videoId, title) {
      if (titleEl) titleEl.textContent = title || "فيديو الدرس";
      var watch = "https://www.youtube.com/watch?v=" + videoId;
      if (ytLink) ytLink.href = watch;
      var fbLink = fallback ? $("a", fallback) : null;
      if (fbLink) fbLink.href = watch;
    }

    function showFallback(on) {
      if (fallback) fallback.classList.toggle("is-visible", !!on);
    }

    function setSource(videoId, title) {
      if (!videoId) { root.classList.add("is-locked"); return false; }
      root.classList.remove("is-locked");
      showFallback(false);
      current.id = videoId;
      current.title = title || "";
      updateChrome(videoId, title);
      if (player) {
        player.source = {
          type: "video",
          title: title || "",
          sources: [{ src: videoId, provider: "youtube" }]
        };
      }
      return true;
    }

    // تهيئة Plyr — نفس إعدادات الموقع المرجعي
    function boot() {
      if (typeof Plyr === "undefined") {
        if (demoNote) {
          demoNote.innerHTML = '<svg class="icon" style="flex:none"><use href="#i-alert"></use></svg>' +
            '<span>مكتبة المشغّل مش محمّلة. اتأكد إن مجلد assets/vendor/plyr موجود.</span>';
        }
        return;
      }

      player = new Plyr("#coursePlayer", {
        controls: ["play-large", "play", "progress", "current-time", "mute", "volume", "settings", "fullscreen"],
        settings: ["speed"],
        speed: { selected: 1, options: [0.75, 1, 1.25, 1.5, 2] },
        seekTime: 10,
        youtube: {
          noCookie: true,
          rel: 0,
          showinfo: 0,
          iv_load_policy: 3,
          modestbranding: 1
        }
      });

      // إتاحة المشغل للاختبار/التوسّع
      window.amrPlayer = player;

      player.on("ready", function () {
        updateChrome(current.id, current.title);
      });
      player.on("error", function () { showFallback(true); });
    }

    function playLesson(lesson) {
      var videoId = lesson.dataset.video;
      if (!videoId) {
        toast("الدرس ده مقفول — فعّل الكورس الأول", "error");
        return false;
      }
      $$(".lesson.is-current").forEach(function (el) { el.classList.remove("is-current"); });
      lesson.classList.add("is-current");
      setSource(videoId, lesson.dataset.lessonTitle || "");
      if (player) {
        try { player.play(); } catch (e) { /* المتصفح ممكن يمنع التشغيل التلقائي */ }
      }
      var wrap = $(".player-wrap", root);
      if (wrap) wrap.scrollIntoView({ behavior: "smooth", block: "center" });
      return true;
    }

    $$("[data-play-lesson]").forEach(function (btn) {
      on(btn, "click", function (e) {
        e.stopPropagation();
        var lesson = btn.closest(".lesson");
        if (lesson) playLesson(lesson);
      });
    });

    // أيقونة التشغيل في صف الدرس تشغّل الفيديو على طول
    $$(".lesson__state").forEach(function (state) {
      var lesson = state.closest(".lesson");
      if (!lesson || !lesson.dataset.video) return;
      state.setAttribute("role", "button");
      state.setAttribute("tabindex", "0");
      state.setAttribute("title", "تشغيل الدرس");
      state.classList.add("is-playable");
      on(state, "click", function (e) {
        e.stopPropagation();
        playLesson(lesson);
      });
      on(state, "keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          playLesson(lesson);
        }
      });
    });

    var dead = $("[data-player-dead]", root);
    on(dead, "click", function () { showFallback(!fallback || !fallback.classList.contains("is-visible")); });

    // علامة مائية متحركة باسم ورقم الطالب (منع التسريب)
    (function startWatermark() {
      var wm = $("#movingWatermark");
      if (!wm) return;
      var move = function () {
        var top = 10 + Math.floor(Math.random() * 66);
        var left = 8 + Math.floor(Math.random() * 52);
        wm.style.top = top + "%";
        wm.style.left = left + "%";
      };
      move();
      setInterval(move, 4500);
    })();

    boot();
    updateChrome(current.id, current.title);
  }

  /* ---------- تشغيل ---------- */
  injectSprite();
  document.addEventListener("DOMContentLoaded", function () {
    initHeader();
    initDrawer();
    initReveal();
    initContacts();
    initSoon();
    initPasswords();
    initPhones();
    initCodeInput();
    initCopy();
    initForms();
    initActivate();
    initCourseFilters();
    initLessons();
    initTabs();
    initModals();
    initPlayer();
    initCodes();
    initStorage();
  });
})();
