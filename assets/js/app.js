/* =========================================================
   منصة أ. عمرو وحيد: واجهة الصفحات المرتبطة بالبيانات (window.DB)
   كل زر هنا بيعمل شغله الحقيقي في الوضعين (تجريبي أو Supabase).
   ========================================================= */
(function () {
  "use strict";

  var DB = window.DB;
  var UI = window.UI || {};
  function $(s, c) { return (c || document).querySelector(s); }
  function $$(s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); }
  function on(el, ev, fn) { if (el) el.addEventListener(ev, fn); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function toast(msg, type) { if (UI.toast) UI.toast(msg, type); }
  function errMsg(e) { return (e && (e.userMessage || e.message)) || "حصل خطأ، جرب تاني"; }
  function fail(e) { toast(errMsg(e), "error"); }
  function fmtDate(iso) {
    if (!iso) return "";
    return new Date(iso).toLocaleDateString("ar-EG", { day: "numeric", month: "long" });
  }
  function fmtDateTime(iso) {
    if (!iso) return "";
    return new Date(iso).toLocaleString("ar-EG", { day: "numeric", month: "long", hour: "numeric", minute: "2-digit" });
  }
  var GRADES = { prep3: "٣ إعدادي", sec1: "١ ثانوي", sec2: "٢ ثانوي", sec3: "٣ ثانوي" };
  var GRADES_LONG = { prep3: "الصف الثالث الإعدادي", sec1: "الصف الأول الثانوي", sec2: "الصف الثاني الثانوي", sec3: "الصف الثالث الثانوي" };
  var COVERS = ["course-algebra", "course-calculus", "course-trig", "course-review", "course-statics", "course-geometry"];
  function cover(c) {
    var s = (c.slug || c.id || "") + "";
    for (var i = 0; i < COVERS.length; i++) if (s.indexOf(COVERS[i].replace("course-", "")) !== -1) return "assets/img/" + COVERS[i] + ".svg";
    var h = 0; for (i = 0; i < s.length; i++) h = (h + s.charCodeAt(i)) % COVERS.length;
    return "assets/img/" + COVERS[h] + ".svg";
  }
  function initials(name) {
    var p = String(name || "").replace(/^أ\.\s*/, "").trim().split(/\s+/);
    return (p[0] ? p[0][0] : "") + "." + (p[1] ? p[1][0] : "");
  }
  function byId(rows) { var m = {}; rows.forEach(function (r) { m[r.id] = r; }); return m; }
  function busy(btn, on_) { if (btn) { btn.disabled = !!on_; btn.style.opacity = on_ ? ".6" : ""; } }

  /* ---------- مودال عام ---------- */
  var modalCount = 0;
  function openDialog(o) {
    var id = "dlg" + (++modalCount);
    var m = document.createElement("div");
    m.className = "modal";
    m.id = id;
    m.setAttribute("role", "dialog");
    m.setAttribute("aria-modal", "true");
    m.setAttribute("aria-hidden", "true");
    var fields = (o.fields || []).map(function (f) {
      var inner;
      var fid = id + "-" + f.name;
      if (f.type === "select") {
        inner = '<select class="select-input" id="' + fid + '" name="' + f.name + '">' + f.options.map(function (op) {
          return '<option value="' + esc(op[0]) + '"' + (String(op[0]) === String(f.value) ? " selected" : "") + ">" + esc(op[1]) + "</option>";
        }).join("") + "</select>";
      } else if (f.type === "textarea") {
        inner = '<textarea class="input" id="' + fid + '" name="' + f.name + '" rows="' + (f.rows || 4) + '" placeholder="' + esc(f.placeholder || "") + '" style="height:auto;padding:12px 14px;line-height:1.7;resize:vertical">' + esc(f.value || "") + "</textarea>";
      } else if (f.type === "checkbox") {
        return '<label class="check" style="margin:0 0 15px"><input type="checkbox" name="' + f.name + '"' + (f.value ? " checked" : "") + "><span>" + esc(f.label) + "</span></label>";
      } else if (f.type === "file") {
        inner = '<input class="input" id="' + fid + '" name="' + f.name + '" type="file" accept="' + esc(f.accept || "") + '" style="padding:12px 14px;height:auto">';
      } else {
        inner = '<input class="input" id="' + fid + '" name="' + f.name + '" type="' + (f.type || "text") + '" value="' + esc(f.value == null ? "" : f.value) + '" placeholder="' + esc(f.placeholder || "") + '"' +
          (f.min != null ? ' min="' + f.min + '"' : "") + (f.max != null ? ' max="' + f.max + '"' : "") + (f.dir ? ' dir="' + f.dir + '" style="text-align:left"' : "") + ">";
      }
      return '<div class="field"><label for="' + fid + '">' + esc(f.label) + "</label>" + inner + (f.hint ? '<span class="hint">' + esc(f.hint) + "</span>" : "") + "</div>";
    }).join("");
    m.innerHTML =
      '<div class="modal__backdrop" data-dlg-close></div>' +
      '<form class="modal__card" novalidate style="' + (o.wide ? "width:min(640px,100%);" : "") + 'max-height:90vh;overflow-y:auto">' +
      '<span class="modal__ico"' + (o.danger === false ? ' style="background:var(--brand-soft);color:var(--brand)"' : "") + '><svg class="icon"><use href="#' + (o.icon || "i-info") + '"></use></svg></span>' +
      "<h3>" + esc(o.title) + "</h3>" +
      (o.text ? "<p>" + esc(o.text) + "</p>" : "") +
      '<div class="dlg-body" style="margin-top:14px">' + fields + (o.html || "") + "</div>" +
      '<div class="modal__actions">' +
      (o.hideCancel ? "" : '<button class="btn btn--ghost" type="button" data-dlg-close style="border-color:var(--line)">' + esc(o.cancelText || "إلغاء") + "</button>") +
      (o.confirmText === null ? "" : '<button class="btn ' + (o.danger ? "btn--danger" : "btn--primary") + '" type="submit">' + esc(o.confirmText || "حفظ") + "</button>") +
      "</div></form>";
    document.body.appendChild(m);
    function close() {
      m.classList.remove("is-open");
      m.setAttribute("aria-hidden", "true");
      if (!$(".modal.is-open")) document.body.classList.remove("is-locked");
      clearInterval(m._timer);
      setTimeout(function () { m.remove(); }, 300);
    }
    $$("[data-dlg-close]", m).forEach(function (b) { on(b, "click", function () { if (!o.noDismiss) close(); }); });
    var form = $("form", m);
    on(form, "submit", function (e) {
      e.preventDefault();
      var values = {};
      $$("input, select, textarea", form).forEach(function (el) {
        if (!el.name) return;
        if (el.type === "checkbox") values[el.name] = el.checked;
        else if (el.type === "file") values[el.name] = el.files[0] || null;
        else values[el.name] = el.value;
      });
      var btn = $("button[type=submit]", form);
      busy(btn, true);
      new Promise(function (res) { res(o.onSubmit ? o.onSubmit(values, close, form) : close()); }).then(function (r) {
        busy(btn, false);
        if (r !== false && !o.keepOpen) close();
      }).catch(function (err) { busy(btn, false); fail(err); });
    });
    requestAnimationFrame(function () {
      m.classList.add("is-open");
      m.setAttribute("aria-hidden", "false");
      document.body.classList.add("is-locked");
      var first = $("input:not([type=checkbox]), select, textarea", form);
      if (first && !o.noFocus) first.focus();
    });
    if (o.onOpen) o.onOpen(m, form, close);
    return { el: m, close: close };
  }
  function confirmDialog(o) {
    return openDialog({ title: o.title, text: o.text, confirmText: o.confirmText || "احذف", danger: o.danger !== false, icon: o.icon || "i-trash", onSubmit: o.onConfirm, noFocus: true });
  }
  UI.openDialog = openDialog;
  UI.confirmDialog = confirmDialog;

  /* =========================================================
     الحساب: دخول / تسجيل / خروج / نسيت كلمة المرور
     ========================================================= */
  function safeNext() {
    var n = new URLSearchParams(location.search).get("next") || "";
    return /^(dashboard|activate|course|courses|teacher)\.html$/.test(n) ? n : "";
  }
  function afterAuth() {
    return DB.auth.me().then(function (p) {
      var next = safeNext();
      var go = p && p.role === "teacher" ? "teacher.html" : (next && next !== "teacher.html" ? next : "dashboard.html");
      toast(DB.live ? "أهلاً بيك" : "تم تسجيل الدخول بنجاح");
      setTimeout(function () { location.href = go; }, 500);
    });
  }
  function initAuthForms() {
    var login = $("form[data-auth=login]");
    on(login, "validated", function () {
      var f = login;
      var btn = $("button[type=submit]", f);
      busy(btn, true);
      DB.auth.signIn({ phone: f.phone.value.trim(), password: f.password.value }).then(afterAuth).catch(function (e) { busy(btn, false); fail(e); });
    });
    var reg = $("form[data-auth=register]");
    on(reg, "validated", function () {
      var f = reg;
      var btn = $("button[type=submit]", f);
      busy(btn, true);
      DB.auth.signUp({
        fullName: f.fullName.value.trim(), phone: f.phone.value.trim(), parentPhone: f.parentPhone.value.trim(),
        grade: f.grade.value, password: f.password.value
      }).then(function () {
        toast("تم إنشاء الحساب بنجاح");
        setTimeout(function () { location.href = "dashboard.html"; }, 500);
      }).catch(function (e) { busy(btn, false); fail(e); });
    });
    var forgot = $("form[data-auth=forgot]");
    on(forgot, "validated", function () {
      var url = UI.contactUrl ? UI.contactUrl("whatsapp", "نسيت كلمة المرور. رقم موبايلي: " + forgot.phone.value.trim()) : "";
      if (url) { window.open(url, "_blank", "noopener"); toast("افتحنا واتساب المدرس عشان يرجّعلك كلمة المرور"); }
      else toast("رقم واتساب المدرس لسه متضافش. كلّمه مباشرة لحد ما يتضاف.", "error");
    });
  }
  function initLogout() {
    $$("[data-logout]").forEach(function (a) {
      on(a, "click", function (e) {
        e.preventDefault();
        DB.auth.signOut().then(function () { location.href = "login.html"; }).catch(fail);
      });
    });
  }
  // الهيدر على الصفحات العامة: لو في جلسة، «دخول» يبقى «لوحتي»
  function initHeaderSession() {
    if (!$(".site-header__actions a[href='login.html']:not([data-logout])")) return;
    if (/^(login|register|forgot|dashboard|teacher)\.html$/.test(location.pathname.split("/").pop())) return;
    DB.auth.me().then(function (p) {
      if (!p) return;
      var dest = p.role === "teacher" ? "teacher.html" : "dashboard.html";
      $$(".site-header__actions a[href='login.html'], .drawer a[href='login.html']").forEach(function (a) { a.setAttribute("href", dest); a.textContent = "لوحتي"; });
      $$(".site-header__actions a[href='register.html'], .drawer a[href='register.html']").forEach(function (a) { a.style.display = "none"; });
    }).catch(function () { });
  }

  /* =========================================================
     صفحة تفعيل الكود
     ========================================================= */
  function initActivate() {
    var form = $("[data-activate]");
    if (!form) return;
    var codeInput = $("#activationCode", form);
    var errorBox = $("#activateError");
    var successBox = $("#activateSuccess");
    function showError(message) {
      if (!errorBox) return;
      var span = errorBox.querySelector("span");
      if (span) span.textContent = message; else errorBox.textContent = message;
      errorBox.style.display = "flex";
    }
    on(form, "submit", function (e) {
      e.preventDefault();
      var code = (codeInput.value || "").trim().toUpperCase();
      if (code.length !== 10) {
        codeInput.classList.add("is-bad"); codeInput.classList.remove("is-ok");
        showError("الكود لازم يكون 10 حروف أو أرقام. راجع الكود اللي وصلك.");
        return;
      }
      var btn = $("button[type=submit]", form);
      busy(btn, true);
      DB.auth.me().then(function (p) {
        if (!p) { location.href = "login.html?next=activate.html"; return null; }
        return DB.api.codes.redeem(code).then(function () {
          codeInput.classList.remove("is-bad"); codeInput.classList.add("is-ok");
          errorBox.style.display = "none";
          form.style.display = "none";
          successBox.classList.add("is-visible");
          toast("اتفعّل الكورس بنجاح");
        });
      }).catch(function (err) {
        codeInput.classList.add("is-bad"); codeInput.classList.remove("is-ok");
        showError(errMsg(err));
      }).then(function () { busy(btn, false); });
    });
  }

  /* =========================================================
     لوحة الطالب
     ========================================================= */
  function initDashboard() {
    var root = $("#dashRoot");
    if (!root) return;
    DB.auth.me().then(function (me) {
      if (!me) { location.href = "login.html?next=dashboard.html"; return; }
      return loadStudent(me);
    }).catch(fail);
  }

  function loadStudent(me) {
    var A = DB.api;
    return Promise.all([A.courses.list(), A.table("enrollments").select(), A.lessons.all(), A.progress.list(),
      A.exams.list(), A.exams.results(), A.exams.attempts(), A.homework.list(), A.homework.submissions()]).then(function (r) {
      var courses = r[0], enrolls = r[1].filter(function (e) { return e.student_id === me.id; });
      var lessons = r[2], progress = r[3].filter(function (p) { return p.student_id === me.id; });
      var exams = r[4], results = r[5].filter(function (x) { return x.student_id === me.id; });
      var attempts = r[6].filter(function (x) { return x.student_id === me.id; });
      var homework = r[7], subs = r[8].filter(function (s) { return s.student_id === me.id; });
      var cm = byId(courses), myCourseIds = enrolls.map(function (e) { return e.course_id; });
      var mine = myCourseIds.map(function (id) { return cm[id]; }).filter(Boolean);
      var done = progress.filter(function (p) { return p.completed; });
      var examById = byId(exams);

      // الهيدر
      $("#dashName").textContent = "أهلاً، " + (me.full_name || "").split(" ")[0];
      $("#dashSub").textContent = GRADES_LONG[me.grade] || "طالب";
      $("#dashAvaName").textContent = me.full_name;
      $("#dashAvaPhone").textContent = me.phone;
      $("#dashAva").textContent = initials(me.full_name);

      // الإحصائيات
      var top = results.reduce(function (m, x) { var e = examById[x.exam_id]; var p = e ? Math.round(x.score / e.max_score * 100) : 0; return Math.max(m, p); }, 0);
      $("#statCourses").textContent = mine.length;
      $("#statDone").textContent = done.length;
      $("#statExams").textContent = results.length;
      $("#statTop").textContent = results.length ? top + "%" : "—";

      // كورساتي
      var cbox = $("#dashCourses");
      if (!mine.length) {
        cbox.innerHTML = '<p class="small muted" style="line-height:1.9">لسه مفعّلتش أي كورس. لو معاك كود من المدرس فعّله من الزر تحت.</p>' +
          '<div style="margin-top:16px"><a class="btn btn--primary btn--block" href="activate.html">تفعيل كورس بالكود</a></div>';
      } else {
        cbox.innerHTML = mine.map(function (c) {
          var total = lessons.filter(function (l) { return l.course_id === c.id; }).length;
          var ids = {}; lessons.forEach(function (l) { if (l.course_id === c.id) ids[l.id] = 1; });
          var d = done.filter(function (p) { return ids[p.lesson_id]; }).length;
          var pct = total ? Math.round(d / total * 100) : 0;
          return '<div class="progress-item"><div class="progress-item__top"><img src="' + cover(c) + '" alt="">' +
            "<div><b>" + esc(c.title) + "</b><span>" + esc(GRADES_LONG[c.grade] || "") + " · " + d + " من " + total + ' درس</span></div><span class="pct">' + pct + '%</span></div>' +
            '<div class="bar"><i style="width:' + pct + '%"></i></div></div>';
        }).join("") + '<div style="margin-top:16px"><a class="btn btn--primary btn--block" href="course.html">كمّل من حيث ما وقفت</a></div>';
      }

      // الامتحانات
      var resByExam = {}; results.forEach(function (x) { resByExam[x.exam_id] = x; });
      var attByExam = {}; attempts.forEach(function (x) { attByExam[x.exam_id] = x; });
      var now = Date.now();
      var openExams = exams.filter(function (e) {
        return myCourseIds.indexOf(e.course_id) !== -1 && !resByExam[e.id] && (!e.closes_at || new Date(e.closes_at) > now);
      });
      var ebox = $("#dashExams");
      ebox.innerHTML = openExams.length ? openExams.map(function (e) {
        var inProg = attByExam[e.id] && !attByExam[e.id].finished_at;
        return '<div class="list-row"><span class="ico"><svg class="icon"><use href="#i-file"></use></svg></span>' +
          "<div><b>" + esc(e.title) + "</b><span>" + (e.duration_min || 30) + " دقيقة · محاولة واحدة" + (e.closes_at ? " · لحد " + fmtDate(e.closes_at) : "") + "</span></div>" +
          '<span class="list-row__end" style="margin-inline-start:auto"><button class="btn btn--soft btn--sm" type="button" data-exam-start="' + esc(e.id) + '">' + (inProg ? "كمّل" : "ابدأ") + "</button></span></div>";
      }).join("") : '<p class="small muted">مفيش امتحانات متاحة دلوقتي.</p>';
      $$("[data-exam-start]", ebox).forEach(function (b) {
        on(b, "click", function () { startExam(b.getAttribute("data-exam-start"), me); });
      });

      // الواجبات
      var subByHw = {}; subs.forEach(function (s) { subByHw[s.homework_id] = s; });
      var hbox = $("#dashHomework");
      var myHw = homework.filter(function (h) { return myCourseIds.indexOf(h.course_id) !== -1; });
      hbox.innerHTML = myHw.length ? myHw.map(function (h) {
        var s = subByHw[h.id];
        if (s && s.score != null) {
          return '<div class="list-row"><span class="ico" style="background:var(--success-soft);color:var(--success)"><svg class="icon"><use href="#i-check"></use></svg></span>' +
            "<div><b>" + esc(h.title) + "</b><span>اتصحح" + (s.feedback ? " · تعليق: " + esc(s.feedback) : "") + '</span></div><span class="list-row__end"><b>' + s.score + " / " + h.max_score + "</b></span></div>";
        }
        if (s) {
          return '<div class="list-row"><span class="ico"><svg class="icon"><use href="#i-clock"></use></svg></span>' +
            "<div><b>" + esc(h.title) + "</b><span>اتسلّم " + fmtDate(s.submitted_at) + ' · في انتظار التصحيح</span></div><span class="list-row__end"><button class="btn btn--soft btn--sm" type="button" data-hw="' + esc(h.id) + '">عدّل التسليم</button></span></div>';
        }
        return '<div class="list-row"><span class="ico" style="background:var(--warn-soft);color:#b8791a"><svg class="icon"><use href="#i-clock"></use></svg></span>' +
          "<div><b>" + esc(h.title) + "</b><span>لسه ماسلمتش" + (h.due_at ? " · آخر ميعاد: " + fmtDate(h.due_at) : "") + '</span></div><span class="list-row__end"><button class="btn btn--primary btn--sm" type="button" data-hw="' + esc(h.id) + '">ارفع الحل</button></span></div>';
      }).join("") : '<p class="small muted">مفيش واجبات حالياً.</p>';
      $$("[data-hw]", hbox).forEach(function (b) {
        on(b, "click", function () { submitHomework(myHw.filter(function (h) { return h.id === b.getAttribute("data-hw"); })[0], subByHw, me); });
      });

      // النتائج
      var rbox = $("#dashResults");
      var shown = results.slice(0, 4);
      rbox.innerHTML = shown.length ? shown.map(function (x) {
        var e = examById[x.exam_id]; var p = e ? Math.round(x.score / e.max_score * 100) : 0;
        return '<div class="result-row"><div><b>' + esc(e ? e.title : "امتحان") + "</b><br><span>" + fmtDate(x.taken_at) + '</span></div><span class="score' + (p < 70 ? " is-low" : "") + '">' + p + "%</span></div>";
      }).join("") : '<p class="small muted">لسه معندكش نتايج.</p>';
      var all = $("#dashAllResults");
      if (all) {
        all.style.display = results.length > 4 ? "" : "none";
        all.onclick = function (e) {
          e.preventDefault();
          openDialog({
            title: "كل نتايجي", icon: "i-trophy", danger: false, confirmText: null, cancelText: "إغلاق", noFocus: true,
            html: results.map(function (x) {
              var ex = examById[x.exam_id]; var p = ex ? Math.round(x.score / ex.max_score * 100) : 0;
              return '<div class="result-row"><div><b>' + esc(ex ? ex.title : "امتحان") + "</b><br><span>" + fmtDate(x.taken_at) + '</span></div><span class="score' + (p < 70 ? " is-low" : "") + '">' + p + "%</span></div>";
            }).join("")
          });
        };
      }
    });
  }

  function submitHomework(h, subByHw, me) {
    var existing = subByHw[h.id];
    openDialog({
      title: h.title, icon: "i-upload", danger: false, confirmText: "تسليم",
      text: h.details || "اكتب حلك أو ارفع صورة/ملف (حد أقصى 10 ميجا).",
      fields: [
        { name: "text", label: "الحل (اختياري لو هترفع ملف)", type: "textarea", value: existing ? existing.answer_text : "", rows: 4 },
        { name: "file", label: "ملف الحل (صورة أو PDF)", type: "file", accept: "image/*,application/pdf" }
      ],
      onSubmit: function (v) {
        return DB.api.homework.submit(h, { text: v.text, file: v.file }).then(function () {
          toast("اتسلّم الواجب بنجاح");
          return loadStudent(me);
        });
      }
    });
  }

  function startExam(examId, me) {
    DB.api.exams.start(examId).then(function (data) {
      var exam = data.exam, qs = data.questions;
      if (!qs.length) { toast("الامتحان ده مفيهوش أسئلة لسه", "error"); return; }
      var deadline = new Date(data.started_at).getTime() + (exam.duration_min || 30) * 60000;
      var body = '<div class="chip chip--brand" id="examTimer" style="margin-bottom:12px;display:inline-flex">--:--</div>' + qs.map(function (q, i) {
        return '<div class="field"><label style="font-size:14px">' + (i + 1) + ". " + esc(q.prompt) + "</label>" +
          q.choices.map(function (c, k) {
            return '<label class="check" style="margin:4px 0"><input type="radio" name="q_' + esc(q.id) + '" value="' + k + '"><span>' + esc(c) + "</span></label>";
          }).join("") + "</div>";
      }).join("");
      var submitted = false;
      var dlg = openDialog({
        title: exam.title, icon: "i-file", danger: false, confirmText: "تسليم الامتحان", wide: true, html: body, hideCancel: true, noDismiss: true, noFocus: true,
        onSubmit: function (v, close, form) {
          if (submitted) return false;
          var answers = {};
          qs.forEach(function (q) {
            var el = form.querySelector('input[name="q_' + q.id + '"]:checked');
            if (el) answers[q.id] = Number(el.value);
          });
          submitted = true;
          return DB.api.exams.submit(examId, answers).then(function (score) {
            toast("اتسلّم الامتحان. درجتك: " + Math.round(score / exam.max_score * 100) + "%");
            return loadStudent(me);
          }).catch(function (e) { submitted = false; throw e; });
        }
      });
      var timer = $("#examTimer", dlg.el);
      dlg.el._timer = setInterval(function () {
        var left = Math.max(0, deadline - Date.now());
        var m = Math.floor(left / 60000), s = Math.floor(left % 60000 / 1000);
        timer.textContent = "الوقت المتبقي: " + m + ":" + ("0" + s).slice(-2);
        if (left <= 0 && !submitted) { clearInterval(dlg.el._timer); $("form", dlg.el).requestSubmit(); }
      }, 1000);
    }).catch(fail);
  }

  /* =========================================================
     لوحة المدرس
     ========================================================= */
  function initTeacher() {
    var root = $("#teacherRoot");
    if (!root) return;
    DB.guardReady.then(function (ok) {
      if (!ok) return;
      if (DB.live) {
        // مفيش تخزين ملفات حقيقي غير ملفات الواجبات (Supabase Storage). شيل الشاشة التجريبية.
        $$('[data-tab="storage"], [data-panel="storage"], #storagePromo').forEach(function (el) { el.remove(); });
      }
      refreshTeacher();
    });
    on($("#newCourseBtn"), "click", function () { editCourse(null); });
    on($("#addCourseBtn"), "click", function () { editCourse(null); });
    on($("#newHwBtn"), "click", function () { editHomework(); });
    on($("#newExamBtn"), "click", function () { editExam(); });
    on($("#generateCodes"), "click", generateCodes);
    on($("#downloadCodes"), "click", downloadCodes);
    on($("#codesCourse"), "change", renderCodes);
    on($("#toggleAllStudents"), "click", function (e) {
      e.preventDefault();
      state.showAll = !state.showAll;
      renderStudents();
    });
  }

  var state = { courses: [], students: [], lessons: [], showAll: false, newCodes: [], codesRows: [], homework: [], subs: [], exams: [], profiles: [] };

  function refreshTeacher() {
    var A = DB.api;
    return Promise.all([A.courses.list(), A.students.list(), A.lessons.all(), A.homework.list(), A.homework.submissions(), A.exams.list(), A.table("profiles").select()]).then(function (r) {
      state.courses = r[0]; state.students = r[1]; state.lessons = r[2]; state.homework = r[3]; state.subs = r[4]; state.exams = r[5]; state.profiles = byId(r[6]);
      // الأكواد: نجمع كل الكورسات
      return Promise.all(state.courses.map(function (c) { return A.codes.list(c.id).then(function (rows) { return rows.map(function (x) { x.course_id = c.id; return x; }); }); }));
    }).then(function (all) {
      state.codesRows = [].concat.apply([], all);
      renderTeacher();
    }).catch(fail);
  }

  function renderTeacher() {
    renderStats(); renderStudents(); renderTopCourses(); renderAlerts(); renderCourses(); renderCodeSelect(); renderCodes(); renderWork();
  }

  function pendingSubs() { return state.subs.filter(function (s) { return s.score == null; }); }

  function renderStats() {
    var uniq = {}; state.students.forEach(function (x) { uniq[x.student.id] = 1; });
    var used = state.codesRows.filter(function (c) { return c.redeemed_at; }).length;
    $("#tStatStudents").textContent = Object.keys(uniq).length;
    $("#tStatCourses").textContent = state.courses.filter(function (c) { return c.is_published; }).length;
    $("#tStatCodes").textContent = used;
    $("#tStatPending").textContent = pendingSubs().length;
  }

  function renderStudents() {
    var list = state.showAll ? state.students : state.students.slice(0, 6);
    var body = $("#studentsBody");
    body.innerHTML = list.length ? list.map(function (x) {
      return "<tr><td>" + esc(x.student.full_name) + "</td><td>" + esc(GRADES[x.student.grade] || "") + "</td><td>" + esc(x.course.title) + "</td><td>" + fmtDate(x.enrolled_at) + "</td>" +
        '<td><span class="tag tag--green">مفعّل</span></td>' +
        '<td><div class="row-actions"><button type="button" class="is-danger" aria-label="إزالة الطالب من الكورس" data-rm-student="' + esc(x.enrollment_id) + '"><svg class="icon"><use href="#i-trash"></use></svg></button></div></td></tr>';
    }).join("") : '<tr><td colspan="6" class="muted" style="text-align:center;padding:22px">مفيش طلاب مسجلين لسه.</td></tr>';
    var t = $("#toggleAllStudents");
    if (t) t.firstChild.textContent = state.showAll ? "عرض الأحدث فقط " : "كل الطلاب ";
    $$("[data-rm-student]", body).forEach(function (b) {
      on(b, "click", function () {
        var x = state.students.filter(function (s) { return s.enrollment_id === b.getAttribute("data-rm-student"); })[0];
        confirmDialog({
          title: "إزالة الطالب من الكورس", text: x.student.full_name + " هيفقد الوصول لكورس «" + x.course.title + "». تقدر ترجّعه بكود جديد.", confirmText: "إزالة",
          onConfirm: function () { return DB.api.students.remove(x.enrollment_id).then(function () { toast("اتشال الطالب من الكورس"); return refreshTeacher(); }); }
        });
      });
    });
  }

  function renderTopCourses() {
    var counts = {}; state.students.forEach(function (x) { counts[x.course.id] = (counts[x.course.id] || 0) + 1; });
    var top = state.courses.slice().sort(function (a, b) { return (counts[b.id] || 0) - (counts[a.id] || 0); }).slice(0, 3);
    var max = Math.max(1, counts[top[0] && top[0].id] || 1);
    $("#topCourses").innerHTML = top.length ? top.map(function (c) {
      var n = counts[c.id] || 0;
      return '<div class="progress-item"><div class="progress-item__top"><img src="' + cover(c) + '" alt=""><div><b>' + esc(c.title) + "</b><span>" + n + ' طالب</span></div><span class="pct">' + n + '</span></div><div class="bar"><i style="width:' + Math.round(n / max * 100) + '%"></i></div></div>';
    }).join("") : '<p class="small muted">أضف كورس عشان يظهر هنا.</p>';
  }

  function renderAlerts() {
    var pend = pendingSubs().length;
    var unused = state.codesRows.filter(function (c) { return !c.redeemed_at; }).length;
    var drafts = state.courses.filter(function (c) { return !c.is_published; }).length;
    $("#alertsBox").innerHTML =
      '<div class="list-row"><span class="ico" style="background:var(--warn-soft);color:#b8791a"><svg class="icon"><use href="#i-alert"></use></svg></span><div><b>' + pend + ' واجب مستني تصحيح</b><span>' + (pend ? "افتح تبويب الواجبات والامتحانات" : "كله متصحح") + "</span></div></div>" +
      '<div class="list-row"><span class="ico"><svg class="icon"><use href="#i-tag"></use></svg></span><div><b>' + unused + ' كود لسه متستخدمش</b><span>من كل الكورسات</span></div></div>' +
      '<div class="list-row"><span class="ico" style="background:var(--success-soft);color:var(--success)"><svg class="icon"><use href="#i-book"></use></svg></span><div><b>' + drafts + ' كورس مسودة</b><span>مش ظاهرين للطلاب لحد ما تنشرهم</span></div></div>';
  }

  /* ----- الكورسات ----- */
  function lessonCount(cid) { return state.lessons.filter(function (l) { return l.course_id === cid; }).length; }

  function renderCourses() {
    var body = $("#coursesBody");
    body.innerHTML = state.courses.length ? state.courses.map(function (c) {
      return '<tr><td><div class="cell-course"><img src="' + cover(c) + '" alt=""><div><b>' + esc(c.title) + "</b><span>أُنشئ: " + fmtDate(c.created_at) + "</span></div></div></td>" +
        "<td>" + esc(GRADES[c.grade] || "") + "</td><td><bdi>" + Number(c.price_egp).toFixed(2) + "</bdi> جنيه</td><td>" + lessonCount(c.id) + "</td>" +
        '<td><span class="tag ' + (c.is_published ? "tag--green" : "tag--gray") + '">' + (c.is_published ? "منشور" : "مسودة") + "</span></td>" +
        '<td><div class="row-actions">' +
        '<button type="button" aria-label="الدروس" data-course-lessons="' + esc(c.id) + '"><svg class="icon"><use href="#i-video"></use></svg></button>' +
        '<button type="button" aria-label="تعديل" data-edit="' + esc(c.id) + '"><svg class="icon"><use href="#i-edit"></use></svg></button>' +
        '<button type="button" class="is-danger" aria-label="حذف" data-del="' + esc(c.id) + '"><svg class="icon"><use href="#i-trash"></use></svg></button></div></td></tr>';
    }).join("") : '<tr><td colspan="6" class="muted" style="text-align:center;padding:22px">لسه مفيش كورسات. اضغط «إضافة كورس».</td></tr>';
    function course(id) { return state.courses.filter(function (c) { return c.id === id; })[0]; }
    $$("[data-edit]", body).forEach(function (b) { on(b, "click", function () { editCourse(course(b.getAttribute("data-edit"))); }); });
    $$("[data-course-lessons]", body).forEach(function (b) { on(b, "click", function () { manageLessons(course(b.getAttribute("data-course-lessons"))); }); });
    $$("[data-del]", body).forEach(function (b) {
      on(b, "click", function () {
        var c = course(b.getAttribute("data-del"));
        confirmDialog({
          title: "حذف الكورس", text: "«" + c.title + "» هيتمسح مع دروسه وأكواده وتسجيلات الطلاب. الحذف نهائي.", confirmText: "احذف الكورس",
          onConfirm: function () { return DB.api.courses.remove(c.id).then(function () { toast("اتحذف الكورس"); return refreshTeacher(); }); }
        });
      });
    });
  }

  function editCourse(c) {
    openDialog({
      title: c ? "تعديل الكورس" : "كورس جديد", icon: "i-book", danger: false, confirmText: c ? "حفظ التعديل" : "إضافة الكورس",
      fields: [
        { name: "title", label: "اسم الكورس", value: c ? c.title : "", placeholder: "مثال: الجبر والهندسة: الترم الأول" },
        { name: "grade", label: "الصف", type: "select", value: c ? c.grade : "prep3", options: Object.keys(GRADES_LONG).map(function (k) { return [k, GRADES_LONG[k]]; }) },
        { name: "price_egp", label: "السعر (جنيه)", type: "number", value: c ? c.price_egp : 0, min: 0 },
        { name: "description", label: "وصف مختصر", type: "textarea", value: c ? c.description : "", rows: 3 },
        { name: "is_published", label: "منشور (ظاهر للطلاب)", type: "checkbox", value: c ? c.is_published : false }
      ],
      onSubmit: function (v) {
        v.id = c ? c.id : null;
        return DB.api.courses.save(v).then(function () { toast(c ? "اتحفظ التعديل" : "اتضاف الكورس"); return refreshTeacher(); });
      }
    });
  }

  function manageLessons(c) {
    function listHtml() {
      var ls = state.lessons.filter(function (l) { return l.course_id === c.id; }).sort(function (a, b) { return a.position - b.position; });
      return ls.length ? ls.map(function (l) {
        return '<div class="list-row" style="padding:8px 0"><div><b>' + esc(l.title) + "</b><span>" + (l.youtube_id ? "يوتيوب: " + esc(l.youtube_id) : "بدون فيديو") + (l.is_free_preview ? " · مجاني" : "") + "</span></div>" +
          '<span class="list-row__end" style="margin-inline-start:auto"><button type="button" class="btn btn--ghost btn--sm" data-lrm="' + esc(l.id) + '" style="border-color:var(--line)">حذف</button></span></div>';
      }).join("") : '<p class="small muted">مفيش دروس لسه.</p>';
    }
    var dlg = openDialog({
      title: "دروس: " + c.title, icon: "i-video", danger: false, wide: true, confirmText: "إضافة الدرس", cancelText: "إغلاق", keepOpen: true,
      html: '<div id="lessonList" style="max-height:200px;overflow:auto;margin-bottom:14px"></div>',
      fields: [
        { name: "title", label: "عنوان الدرس", placeholder: "مثال: الدرس الأول: المعادلات" },
        { name: "youtube", label: "رابط فيديو يوتيوب (غير مدرج)", placeholder: "https://youtu.be/xxxxxxxxxxx", dir: "ltr", hint: "الفيديو بيفضل على يوتيوب. الموقع بيحفظ الرابط بس." },
        { name: "preview", label: "درس مجاني (معاينة بدون تفعيل)", type: "checkbox", value: false }
      ],
      onSubmit: function (v, close, form) {
        return DB.api.lessons.add(c.id, v).then(function () {
          toast("اتضاف الدرس");
          form.reset();
          return refreshTeacher().then(function () { paint(dlg.el); return false; });
        });
      },
      onOpen: function (m) { paint(m); }
    });
    function paint(root) {
      var box = $("#lessonList", root || dlg.el);
      if (!box) return;
      box.innerHTML = listHtml();
      $$("[data-lrm]", box).forEach(function (b) {
        on(b, "click", function () {
          DB.api.lessons.remove(b.getAttribute("data-lrm")).then(function () { toast("اتحذف الدرس"); return refreshTeacher(); }).then(function () { paint(root); }).catch(fail);
        });
      });
    }
  }

  /* ----- الأكواد ----- */
  function renderCodeSelect() {
    var sel = $("#codesCourse");
    var cur = sel.value;
    sel.innerHTML = state.courses.length ? state.courses.map(function (c) { return '<option value="' + esc(c.id) + '">' + esc(c.title) + "</option>"; }).join("") : '<option value="">أضف كورس الأول</option>';
    if (cur && state.courses.some(function (c) { return c.id === cur; })) sel.value = cur;
  }
  function renderCodes() {
    var cid = $("#codesCourse").value;
    var rows = state.codesRows.filter(function (c) { return c.course_id === cid; });
    var total = state.codesRows.length, used = state.codesRows.filter(function (c) { return c.redeemed_at; }).length;
    $("#codesChip").textContent = used + " كود مستخدم من " + total;
    var body = $("#codesBody");
    var fresh = state.newCodes;
    var freshHtml = fresh.length ? '<tr><td colspan="5" style="background:var(--brand-soft);font-weight:700">أكواد اتولدت دلوقتي. انسخها أو نزّلها، مش هتظهر تاني بعد ما تقفل الصفحة:' +
      ' <bdi style="letter-spacing:1px">' + fresh.map(esc).join(" · ") + '</bdi></td></tr>' : "";
    body.innerHTML = freshHtml + (rows.length ? rows.map(function (c) {
      var usedRow = !!c.redeemed_at;
      return '<tr><td><bdi style="font-weight:800;letter-spacing:1px">' + (c.code ? esc(c.code) : "••••••••••") + "</bdi></td><td>" + esc((state.courses.filter(function (x) { return x.id === c.course_id; })[0] || {}).title || "") + "</td>" +
        '<td><span class="tag ' + (usedRow ? "tag--red" : "tag--gray") + '">' + (usedRow ? "مستخدم" : "غير مستخدم") + "</span></td>" +
        "<td>" + (usedRow ? esc(c.redeemed_by_name || "") : '<span class="muted">—</span>') + "</td>" +
        "<td>" + (c.code && !usedRow ? '<button class="link-btn" type="button" data-copy-code="' + esc(c.code) + '">نسخ</button> ' : "") +
        (usedRow ? "" : '<button class="link-btn" type="button" data-revoke="' + esc(c.id) + '" style="color:var(--danger)">إلغاء الكود</button>') + "</td></tr>";
    }).join("") : '<tr><td colspan="5" class="muted" style="text-align:center;padding:22px">مفيش أكواد للكورس ده. ولّد أكواد من فوق.</td></tr>');
    $$("[data-copy-code]", body).forEach(function (b) { on(b, "click", function () { UI.copyText(b.getAttribute("data-copy-code")); }); });
    $$("[data-revoke]", body).forEach(function (b) {
      on(b, "click", function () {
        confirmDialog({
          title: "إلغاء الكود", text: "الكود ده مش هيشتغل تاني. الكود المستخدم مبيتلغيش.", confirmText: "إلغاء الكود",
          onConfirm: function () { return DB.api.codes.revoke(b.getAttribute("data-revoke")).then(function () { toast("اتلغى الكود"); return refreshTeacher(); }); }
        });
      });
    });
  }
  function generateCodes() {
    var cid = $("#codesCourse").value;
    if (!cid) { toast("اختار كورس الأول", "error"); return; }
    var btn = $("#generateCodes"); busy(btn, true);
    DB.api.codes.generate(cid, $("#codesCount").value).then(function (codes) {
      state.newCodes = codes;
      state.newCodesCourse = cid;
      toast("اتولّد " + codes.length + " كود");
      return refreshTeacher();
    }).catch(fail).then(function () { busy(btn, false); });
  }
  function downloadCodes() {
    if (!state.newCodes.length) { toast("ولّد أكواد الأول، الأكواد القديمة مبتتنزلش (محفوظة مشفرة)", "error"); return; }
    var c = state.courses.filter(function (x) { return x.id === state.newCodesCourse; })[0];
    var lines = ["code,course,status"];
    state.newCodes.forEach(function (code) { lines.push('"' + code + '","' + (c ? c.title.replace(/"/g, '""') : "") + '","unused"'); });
    var blob = new Blob(["\ufeff" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "activation-codes.csv";
    document.body.appendChild(a); a.click(); a.remove();
    toast("تم تنزيل ملف الـ CSV");
  }

  /* ----- الواجبات والامتحانات ----- */
  function courseTitle(id) { return (state.courses.filter(function (c) { return c.id === id; })[0] || {}).title || ""; }
  function renderWork() {
    var hb = $("#hwBody");
    hb.innerHTML = state.homework.length ? state.homework.map(function (h) {
      var subs = state.subs.filter(function (s) { return s.homework_id === h.id; });
      var pend = subs.filter(function (s) { return s.score == null; }).length;
      return "<tr><td><b>" + esc(h.title) + "</b></td><td>" + esc(courseTitle(h.course_id)) + "</td><td>" + (h.due_at ? fmtDate(h.due_at) : "—") + "</td><td>" + subs.length + ' <span class="muted">(' + pend + " مستني)</span></td>" +
        '<td><div class="row-actions"><button type="button" aria-label="التسليمات والتصحيح" data-hw-grade="' + esc(h.id) + '"><svg class="icon"><use href="#i-check"></use></svg></button>' +
        '<button type="button" class="is-danger" aria-label="حذف" data-hw-del="' + esc(h.id) + '"><svg class="icon"><use href="#i-trash"></use></svg></button></div></td></tr>';
    }).join("") : '<tr><td colspan="5" class="muted" style="text-align:center;padding:22px">مفيش واجبات. اضغط «واجب جديد».</td></tr>';
    $$("[data-hw-grade]", hb).forEach(function (b) { on(b, "click", function () { gradeDialog(b.getAttribute("data-hw-grade")); }); });
    $$("[data-hw-del]", hb).forEach(function (b) {
      on(b, "click", function () {
        confirmDialog({
          title: "حذف الواجب", text: "الواجب وتسليمات الطلاب هيتمسحوا نهائيًا.", confirmText: "احذف",
          onConfirm: function () { return DB.api.homework.remove(b.getAttribute("data-hw-del")).then(function () { toast("اتحذف الواجب"); return refreshTeacher(); }); }
        });
      });
    });
    var eb = $("#examBody");
    eb.innerHTML = state.exams.length ? state.exams.map(function (e) {
      return "<tr><td><b>" + esc(e.title) + "</b></td><td>" + esc(courseTitle(e.course_id)) + "</td><td>" + (e.duration_min || "—") + ' دقيقة</td><td><div class="row-actions"><button type="button" class="is-danger" aria-label="حذف" data-ex-del="' + esc(e.id) + '"><svg class="icon"><use href="#i-trash"></use></svg></button></div></td></tr>';
    }).join("") : '<tr><td colspan="4" class="muted" style="text-align:center;padding:22px">مفيش امتحانات. اضغط «امتحان جديد».</td></tr>';
    $$("[data-ex-del]", eb).forEach(function (b) {
      on(b, "click", function () {
        confirmDialog({
          title: "حذف الامتحان", text: "الامتحان ونتايجه هيتمسحوا نهائيًا.", confirmText: "احذف",
          onConfirm: function () { return DB.api.exams.remove(b.getAttribute("data-ex-del")).then(function () { toast("اتحذف الامتحان"); return refreshTeacher(); }); }
        });
      });
    });
  }

  function courseOptions() { return state.courses.map(function (c) { return [c.id, c.title]; }); }

  function editHomework() {
    if (!state.courses.length) { toast("أضف كورس الأول", "error"); return; }
    openDialog({
      title: "واجب جديد", icon: "i-file", danger: false, confirmText: "إضافة الواجب",
      fields: [
        { name: "course_id", label: "الكورس", type: "select", options: courseOptions() },
        { name: "title", label: "عنوان الواجب" },
        { name: "details", label: "التعليمات", type: "textarea", rows: 3 },
        { name: "due_at", label: "آخر ميعاد", type: "date" },
        { name: "max_score", label: "الدرجة الكاملة", type: "number", value: 10, min: 1 }
      ],
      onSubmit: function (v) { return DB.api.homework.create(v).then(function () { toast("اتضاف الواجب"); return refreshTeacher(); }); }
    });
  }

  function gradeDialog(hid) {
    var h = state.homework.filter(function (x) { return x.id === hid; })[0];
    var subs = state.subs.filter(function (s) { return s.homework_id === hid; });
    if (!subs.length) { toast("مفيش تسليمات للواجب ده لسه", "error"); return; }
    var html = subs.map(function (s) {
      var p = state.profiles[s.student_id] || {};
      return '<div class="panel" style="padding:14px;margin-bottom:10px" data-sub="' + esc(s.id) + '"><b>' + esc(p.full_name || "طالب") + '</b> <span class="muted small">· ' + fmtDate(s.submitted_at) + "</span>" +
        (s.answer_text ? '<p class="small" style="margin:8px 0;white-space:pre-wrap">' + esc(s.answer_text) + "</p>" : "") +
        (s.file_url ? '<p class="small" style="margin:8px 0"><button class="link-btn" type="button" data-hwfile="' + esc(s.file_url) + '">فتح ملف الحل</button></p>' : "") +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><input class="input" type="number" min="0" max="' + h.max_score + '" step="0.5" placeholder="الدرجة / ' + h.max_score + '" value="' + (s.score == null ? "" : s.score) + '" style="width:130px;height:42px" data-score>' +
        '<input class="input" type="text" placeholder="تعليق (اختياري)" value="' + esc(s.feedback || "") + '" style="flex:1;min-width:160px;height:42px" data-fb>' +
        '<button class="btn btn--primary btn--sm" type="button" data-save>' + (s.score == null ? "تصحيح" : "حفظ") + "</button></div></div>";
    }).join("");
    var dlg = openDialog({
      title: "تصحيح: " + h.title, icon: "i-check", danger: false, wide: true, confirmText: null, cancelText: "إغلاق", html: html, noFocus: true,
      onOpen: function (m) {
        $$("[data-hwfile]", m).forEach(function (b) {
          on(b, "click", function () {
            DB.api.homework.fileUrl(b.getAttribute("data-hwfile")).then(function (u) {
              if (u) window.open(u, "_blank", "noopener"); else toast("الملف ده وضع تجريبي ومش محفوظ فعليًا", "error");
            }).catch(fail);
          });
        });
        $$("[data-sub]", m).forEach(function (card) {
          on($("[data-save]", card), "click", function () {
            var sc = $("[data-score]", card).value;
            if (sc === "" || Number(sc) < 0 || Number(sc) > h.max_score) { toast("اكتب درجة من 0 لـ " + h.max_score, "error"); return; }
            DB.api.homework.grade(card.getAttribute("data-sub"), sc, $("[data-fb]", card).value).then(function () {
              toast("اتحفظت الدرجة"); return refreshTeacher();
            }).catch(fail);
          });
        });
      }
    });
    return dlg;
  }

  function editExam() {
    if (!state.courses.length) { toast("أضف كورس الأول", "error"); return; }
    openDialog({
      title: "امتحان جديد", icon: "i-file", danger: false, wide: true, confirmText: "إضافة الامتحان",
      fields: [
        { name: "course_id", label: "الكورس", type: "select", options: courseOptions() },
        { name: "title", label: "عنوان الامتحان" },
        { name: "duration_min", label: "المدة بالدقايق", type: "number", value: 30, min: 5 },
        {
          name: "questions", label: "الأسئلة", type: "textarea", rows: 7,
          placeholder: "سؤال واحد في كل سطر:\nمشتقة x² | x | 2x | x² | 2 | 2\n(السؤال | الاختيارات | رقم الاختيار الصح)",
          hint: "افصل بـ | . آخر قيمة في السطر هي رقم الإجابة الصحيحة (1 = أول اختيار)."
        }
      ],
      onSubmit: function (v) {
        var qs = [];
        var lines = (v.questions || "").split("\n").map(function (l) { return l.trim(); }).filter(Boolean);
        for (var i = 0; i < lines.length; i++) {
          var parts = lines[i].split("|").map(function (p) { return p.trim(); });
          var correct = parseInt(parts[parts.length - 1], 10);
          var choices = parts.slice(1, -1).filter(Boolean);
          if (parts.length < 4 || choices.length < 2 || !(correct >= 1 && correct <= choices.length)) {
            throw new Error("السطر " + (i + 1) + " غير صحيح. الشكل: سؤال | اختيار | اختيار | رقم الصح");
          }
          qs.push({ prompt: parts[0], choices: choices, correct: correct - 1 });
        }
        return DB.api.exams.create(v, qs).then(function () { toast("اتضاف الامتحان"); return refreshTeacher(); });
      }
    });
  }

  /* ---------- تشغيل ---------- */
  document.addEventListener("DOMContentLoaded", function () {
    if (DB.live) $$("[data-demo-note]").forEach(function (n) { n.remove(); });
    initAuthForms();
    initLogout();
    initHeaderSession();
    initActivate();
    initDashboard();
    initTeacher();
  });
})();
