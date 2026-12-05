/* =========================================================
   منصة أ. عمرو وحيد: طبقة البيانات الوحيدة (Supabase أو وضع تجريبي)
   ---------------------------------------------------------
   كل الصفحات بتكلم window.DB بس. لو مفاتيح Supabase فاضية،
   الموقع بيشتغل في الوضع التجريبي (بيانات محلية في المتصفح) زي ما كان.
   ========================================================= */
(function () {
  "use strict";

  /* ---------- الإعدادات: القيمتين دول بس اللي بتتغيّر ---------- */
  var CONFIG = {
    SUPABASE_URL: "",       // مثال: https://abcdxyz.supabase.co
    SUPABASE_ANON_KEY: "",  // مفتاح anon / publishable (عام وآمن يتحط في الموقع)
    PHONE_EMAIL_DOMAIN: "phone.abairlegend.app", // لا تغيّره بعد أول تسجيل
    SUPABASE_JS: "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js"
  };

  var LIVE = /^https:\/\/[a-z0-9-]+\.supabase\.(co|in)\/?$/i.test((CONFIG.SUPABASE_URL || "").trim()) &&
    (CONFIG.SUPABASE_ANON_KEY || "").trim().length > 20;

  var page = (location.pathname.split("/").pop() || "index.html").toLowerCase();
  var guard = document.documentElement.getAttribute("data-guard") || "";

  // جلسة محفوظة محلياً؟ (بدون أي اتصال بالشبكة)
  function hasStoredSession() {
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && /^sb-.*-auth-token$/.test(k)) return true;
      }
    } catch (e) { /* ignore */ }
    return false;
  }
  var hideStyle = null;
  var storedSession = LIVE && hasStoredSession();
  // صفحة محمية ومفيش جلسة: حوّل فوراً قبل ما الصفحة تترسم
  if (LIVE && guard && !storedSession) {
    location.replace("login.html?next=" + encodeURIComponent(page));
  }

  function uid() {
    return "id-" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  }
  function nowISO() { return new Date().toISOString(); }
  function daysAgo(n) { return new Date(Date.now() - n * 864e5).toISOString(); }
  function daysAhead(n) { return new Date(Date.now() + n * 864e5).toISOString(); }
  function phoneOk(p) { return /^01[0-9]{9}$/.test(p || ""); }
  function sha256Hex(str) {
    var buf = new TextEncoder().encode(str);
    return crypto.subtle.digest("SHA-256", buf).then(function (h) {
      return Array.prototype.map.call(new Uint8Array(h), function (b) { return ("0" + b.toString(16)).slice(-2); }).join("");
    });
  }
  function randomCode() {
    var chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", out = "";
    var arr = new Uint8Array(10);
    crypto.getRandomValues(arr);
    for (var i = 0; i < 10; i++) out += chars.charAt(arr[i] % 32);
    return out;
  }
  function fail(msg) { var e = new Error(msg); e.userMessage = msg; return e; }

  /* =========================================================
     السواق المحلي (الوضع التجريبي): بيانات في localStorage
     ========================================================= */
  var LS_KEY = "abl_demo_db_v1";
  var LS_SESSION = "abl_demo_session_v1";

  function seed() {
    var T = "t-amr", S1 = "s-yousef";
    var db = { profiles: [], courses: [], lessons: [], enrollments: [], activation_codes: [], lesson_progress: [],
      homework: [], homework_submissions: [], exams: [], exam_questions: [], exam_answer_keys: [], exam_attempts: [],
      exam_results: [], announcements: [], attendance: [], payments: [], subscriptions: [] };
    function prof(id, role, name, phone, grade) {
      db.profiles.push({ id: id, role: role, full_name: name, phone: phone, parent_phone: null, grade: grade, created_at: daysAgo(30) });
    }
    prof(T, "teacher", "أ. عمرو وحيد", "01000000000", null);
    prof(S1, "student", "يوسف أحمد محمود", "01012345678", "sec3");
    prof("s-salma", "student", "سلمى محمد علي", "01022222222", "prep3");
    prof("s-omar", "student", "عمر خالد حسن", "01033333333", "sec1");
    prof("s-nour", "student", "نور الدين مصطفى", "01044444444", "sec2");
    var courses = [
      ["c-algebra", "الجبر والهندسة: الترم الأول", "prep3", 350, true, 9],
      ["c-calculus", "التفاضل والتكامل: منهج كامل", "sec3", 500, true, 36],
      ["c-trig", "حساب المثلثات من الصفر", "sec1", 400, true, 18],
      ["c-review", "مراجعة ليلة الامتحان", "sec3", 600, false, 12],
      ["c-statics", "الاستاتيكا: القوى والاتزان", "sec3", 450, true, 22]
    ];
    courses.forEach(function (c, i) {
      db.courses.push({ id: c[0], teacher_id: T, slug: c[0].slice(2), title: c[1], description: "", grade: c[2], price_egp: c[3], is_published: c[4], created_at: daysAgo(40 - i) });
      for (var n = 1; n <= c[5]; n++) {
        db.lessons.push({ id: c[0] + "-l" + n, course_id: c[0], title: "الدرس " + n, youtube_id: null, position: n, duration_sec: null, is_free_preview: n === 1, created_at: daysAgo(30) });
      }
    });
    function enr(s, c, d) { db.enrollments.push({ id: uid(), student_id: s, course_id: c, source: "activation_code", enrolled_at: daysAgo(d), expires_at: null }); }
    enr(S1, "c-calculus", 20); enr(S1, "c-statics", 12); enr("s-salma", "c-algebra", 3);
    enr("s-omar", "c-trig", 4); enr("s-nour", "c-algebra", 5);
    for (var i = 1; i <= 24; i++) db.lesson_progress.push({ student_id: S1, lesson_id: "c-calculus-l" + i, watched_sec: 600, completed: true, updated_at: daysAgo(10) });
    for (i = 1; i <= 10; i++) db.lesson_progress.push({ student_id: S1, lesson_id: "c-statics-l" + i, watched_sec: 600, completed: true, updated_at: daysAgo(5) });
    ["A7K2M9Q4Z1:c-calculus", "W3S7DF5G9H:c-calculus", "Q1Z9XC3V7B:c-calculus", "K5P8RT2Y6C:c-algebra"].forEach(function (x) {
      var p = x.split(":");
      db.activation_codes.push({ id: uid(), course_id: p[1], plain: p[0], created_at: daysAgo(6), expires_at: null, redeemed_by: null, redeemed_at: null });
    });
    db.activation_codes.push({ id: uid(), course_id: "c-calculus", plain: "N4B8RT2Y6C", created_at: daysAgo(8), expires_at: null, redeemed_by: S1, redeemed_at: daysAgo(3) });
    db.activation_codes.push({ id: uid(), course_id: "c-trig", plain: "T6Y2LM8N5P", created_at: daysAgo(8), expires_at: null, redeemed_by: "s-omar", redeemed_at: daysAgo(4) });
    // امتحانات
    function exam(id, course, title, mins, qs) {
      db.exams.push({ id: id, course_id: course, title: title, max_score: 100, duration_min: mins, opens_at: null, closes_at: null, created_at: daysAgo(14) });
      qs.forEach(function (q, k) {
        var qid = id + "-q" + k;
        db.exam_questions.push({ id: qid, exam_id: id, position: k + 1, prompt: q[0], choices: q[1] });
        db.exam_answer_keys.push({ question_id: qid, correct_index: q[2] });
      });
    }
    exam("e-calc4", "c-calculus", "امتحان التفاضل: الوحدة الرابعة", 45, [
      ["مشتقة الدالة x²", ["x", "2x", "x²", "2"], 1],
      ["مشتقة sin(x)", ["cos(x)", "-cos(x)", "sin(x)", "-sin(x)"], 0],
      ["مشتقة ثابت", ["1", "الثابت نفسه", "صفر", "غير موجودة"], 2]
    ]);
    exam("e-stat", "c-statics", "امتحان شامل: الاستاتيكا", 30, [
      ["وحدة قياس القوة في النظام الدولي", ["جول", "نيوتن", "واط", "باسكال"], 1],
      ["شرط اتزان جسم تحت تأثير قوى متلاقية", ["محصلة القوى = صفر", "القوى متساوية فقط", "الجسم ساكن دائمًا", "لا شرط"], 0]
    ]);
    [["e-r1", "امتحان الباب الثالث", 92, 3], ["e-r2", "امتحان الاستاتيكا 1", 85, 8], ["e-r3", "امتحان الوحدة الثانية", 74, 15], ["e-r4", "امتحان تجريبي شامل", 68, 22]].forEach(function (r) {
      db.exams.push({ id: r[0], course_id: "c-calculus", title: r[1], max_score: 100, duration_min: 30, opens_at: null, closes_at: daysAgo(r[3] - 1), created_at: daysAgo(r[3] + 5) });
      db.exam_results.push({ id: uid(), exam_id: r[0], student_id: S1, score: r[2], taken_at: daysAgo(r[3]), notes: null });
    });
    // واجبات
    db.homework.push({ id: "h-1", course_id: "c-calculus", lesson_id: null, title: "واجب الوحدة الثالثة: مشتقات الدوال المثلثية", details: "", due_at: daysAgo(10), max_score: 20, created_at: daysAgo(16) });
    db.homework.push({ id: "h-2", course_id: "c-statics", lesson_id: null, title: "واجب الاستاتيكا: اتزان القوى المتلاقية", details: "حل المسائل من 1 إلى 5 وارفع صورة الحل.", due_at: daysAhead(7), max_score: 20, created_at: daysAgo(2) });
    db.homework_submissions.push({ id: "sub-1", homework_id: "h-1", student_id: S1, answer_text: "", file_url: null, submitted_at: daysAgo(12), score: 18, feedback: "ممتاز، راجع بس إشارة السالب في السؤال 4", graded_at: daysAgo(10) });
    db.homework_submissions.push({ id: "sub-2", homework_id: "h-1", student_id: "s-salma", answer_text: "", file_url: null, submitted_at: daysAgo(3), score: null, feedback: null, graded_at: null });
    return db;
  }

  var localDriver = (function () {
    var cache = null;
    function load() {
      if (cache) return cache;
      try { cache = JSON.parse(localStorage.getItem(LS_KEY) || "null"); } catch (e) { cache = null; }
      if (!cache) { cache = seed(); save(); }
      return cache;
    }
    function save() { try { localStorage.setItem(LS_KEY, JSON.stringify(cache)); } catch (e) { /* ممتلئ */ } }
    function match(row, eq) {
      for (var k in eq) {
        if (Object.prototype.hasOwnProperty.call(eq, k)) {
          var v = eq[k];
          if (Array.isArray(v)) { if (v.indexOf(row[k]) === -1) return false; }
          else if (row[k] !== v) return false;
        }
      }
      return true;
    }
    function currentUser() {
      var s = null;
      try { s = JSON.parse(localStorage.getItem(LS_SESSION) || "null"); } catch (e) { s = null; }
      if (guard === "teacher") return "t-amr"; // الوضع التجريبي: صفحة المدرس مفتوحة زي ما كانت
      return s ? s.id : "s-yousef";
    }
    var d = {
      select: function (table, o) {
        o = o || {};
        var rows = (load()[table] || []).filter(function (r) { return match(r, o.eq || {}); });
        if (o.order) {
          var col = o.order[0], asc = o.order[1] !== false;
          rows = rows.slice().sort(function (a, b) { return (a[col] > b[col] ? 1 : a[col] < b[col] ? -1 : 0) * (asc ? 1 : -1); });
        }
        return Promise.resolve(JSON.parse(JSON.stringify(rows)));
      },
      insert: function (table, row) {
        var list = Array.isArray(row) ? row : [row];
        var out = list.map(function (r) {
          var x = Object.assign({ id: uid(), created_at: nowISO() }, r);
          load()[table].push(x);
          return x;
        });
        save();
        return Promise.resolve(JSON.parse(JSON.stringify(out)));
      },
      update: function (table, eq, patch) {
        var n = [];
        load()[table].forEach(function (r) { if (match(r, eq)) { Object.assign(r, patch); n.push(r); } });
        save();
        return Promise.resolve(JSON.parse(JSON.stringify(n)));
      },
      upsert: function (table, row, keys) {
        var t = load()[table], eq = {};
        keys.forEach(function (k) { eq[k] = row[k]; });
        var found = t.filter(function (r) { return match(r, eq); })[0];
        if (found) { Object.assign(found, row); save(); return Promise.resolve([JSON.parse(JSON.stringify(found))]); }
        return d.insert(table, row);
      },
      remove: function (table, eq) {
        var db = load();
        db[table] = db[table].filter(function (r) { return !match(r, eq); });
        // حذف متتالي زي on delete cascade
        if (table === "courses") {
          var gone = function (t, f) { var ids = db.courses.map(function (c) { return c.id; }); db[t] = db[t].filter(function (r) { return ids.indexOf(r[f]) !== -1; }); };
          ["lessons", "enrollments", "activation_codes", "homework", "exams", "announcements", "attendance", "payments", "subscriptions"].forEach(function (t) { gone(t, "course_id"); });
          var ls = db.lessons.map(function (l) { return l.id; });
          db.lesson_progress = db.lesson_progress.filter(function (p) { return ls.indexOf(p.lesson_id) !== -1; });
        }
        save();
        return Promise.resolve([]);
      },
      rpc: function (name, a) {
        var db = load(), me = currentUser();
        if (name === "create_activation_codes") {
          var out = [];
          for (var i = 0; i < a.p_count; i++) {
            var c = randomCode();
            db.activation_codes.push({ id: uid(), course_id: a.p_course_id, plain: c, created_at: nowISO(), expires_at: null, redeemed_by: null, redeemed_at: null });
            out.push({ code: c });
          }
          save();
          return Promise.resolve(out);
        }
        if (name === "list_activation_codes") {
          return Promise.resolve(db.activation_codes.filter(function (x) { return x.course_id === a.p_course_id; }).map(function (x) {
            var who = db.profiles.filter(function (p) { return p.id === x.redeemed_by; })[0];
            return { id: x.id, code: x.plain, created_at: x.created_at, redeemed_at: x.redeemed_at, redeemed_by_name: who ? who.full_name : null };
          }).sort(function (p, q) { return p.created_at < q.created_at ? 1 : -1; }));
        }
        if (name === "list_all_activation_codes") {
          return Promise.resolve(db.activation_codes.map(function (x) { return { id: x.id, course_id: x.course_id, code: x.plain, created_at: x.created_at, redeemed_at: x.redeemed_at, redeemed_by_name: null }; }));
        }
        if (name === "revoke_activation_code") {
          db.activation_codes = db.activation_codes.filter(function (x) { return !(x.id === a.p_code_id && !x.redeemed_by); });
          save(); return Promise.resolve(null);
        }
        if (name === "redeem_activation_code") {
          var code = (a.p_code || "").trim().toUpperCase();
          var row = db.activation_codes.filter(function (x) { return x.plain === code; })[0];
          if (!row || row.redeemed_by) return Promise.reject(fail("الكود غلط أو مستخدم قبل كده. تواصل مع الدعم لو متأكد إنه صح."));
          row.redeemed_by = me; row.redeemed_at = nowISO();
          if (!db.enrollments.some(function (e) { return e.student_id === me && e.course_id === row.course_id; })) {
            db.enrollments.push({ id: uid(), student_id: me, course_id: row.course_id, source: "activation_code", enrolled_at: nowISO(), expires_at: null });
          }
          save(); return Promise.resolve(row.course_id);
        }
        if (name === "start_exam") {
          var at = db.exam_attempts.filter(function (x) { return x.exam_id === a.p_exam_id && x.student_id === me; })[0];
          if (!at) { at = { exam_id: a.p_exam_id, student_id: me, started_at: nowISO(), finished_at: null, answers: null }; db.exam_attempts.push(at); save(); }
          return Promise.resolve(at.started_at);
        }
        if (name === "submit_exam") {
          var ex = db.exams.filter(function (x) { return x.id === a.p_exam_id; })[0];
          var att = db.exam_attempts.filter(function (x) { return x.exam_id === a.p_exam_id && x.student_id === me; })[0];
          if (!ex || !att || att.finished_at) return Promise.reject(fail("الامتحان ده اتسلم قبل كده"));
          var qs = db.exam_questions.filter(function (q) { return q.exam_id === a.p_exam_id; });
          var right = qs.filter(function (q) {
            var k = db.exam_answer_keys.filter(function (x) { return x.question_id === q.id; })[0];
            return k && String(a.p_answers[q.id]) === String(k.correct_index);
          }).length;
          var sc = qs.length ? Math.round(ex.max_score * right / qs.length * 100) / 100 : 0;
          att.finished_at = nowISO(); att.answers = a.p_answers;
          db.exam_results.push({ id: uid(), exam_id: ex.id, student_id: me, score: sc, taken_at: nowISO(), notes: null });
          save(); return Promise.resolve(sc);
        }
        if (name === "student_dashboard" || name === "teacher_dashboard") {
          var me2 = db.profiles.filter(function (p) { return p.id === me; })[0] || null;
          var out2 = { profile: me2 };
          if (name === "student_dashboard") {
            out2.courses = db.courses.slice();
            out2.enrollments = db.enrollments.filter(function (e) { return e.student_id === me; });
            out2.lessons = db.lessons.map(function (l) { return { id: l.id, course_id: l.course_id }; });
            out2.progress = db.lesson_progress.filter(function (x) { return x.student_id === me; });
            out2.exams = db.exams.slice();
            out2.results = db.exam_results.filter(function (x) { return x.student_id === me; });
            out2.attempts = db.exam_attempts.filter(function (x) { return x.student_id === me; });
            out2.homework = db.homework.slice();
            out2.submissions = db.homework_submissions.filter(function (x) { return x.student_id === me; });
          } else {
            out2.courses = db.courses.filter(function (c) { return c.teacher_id === me; });
            var ids = out2.courses.map(function (c) { return c.id; });
            out2.enrollments = db.enrollments.filter(function (e) { return ids.indexOf(e.course_id) !== -1; }).sort(function (a, b) { return a.enrolled_at < b.enrolled_at ? 1 : -1; });
            out2.profiles = db.profiles.slice();
            out2.lessons = db.lessons.filter(function (l) { return ids.indexOf(l.course_id) !== -1; });
            out2.homework = db.homework.filter(function (h) { return ids.indexOf(h.course_id) !== -1; });
            var hids = out2.homework.map(function (h) { return h.id; });
            out2.submissions = db.homework_submissions.filter(function (x) { return hids.indexOf(x.homework_id) !== -1; });
            out2.exams = db.exams.filter(function (x) { return ids.indexOf(x.course_id) !== -1; });
            out2.codes = db.activation_codes.filter(function (x) { return ids.indexOf(x.course_id) !== -1; }).map(function (x) {
              var who = db.profiles.filter(function (p) { return p.id === x.redeemed_by; })[0];
              return { id: x.id, course_id: x.course_id, code: x.plain, created_at: x.created_at, redeemed_at: x.redeemed_at, redeemed_by_name: who ? who.full_name : null };
            });
          }
          return Promise.resolve(JSON.parse(JSON.stringify(out2)));
        }
        return Promise.reject(fail("عملية غير معروفة: " + name));
      }
    };
    return d;
  })();

  /* =========================================================
     سواق Supabase
     ========================================================= */
  var sb = null;
  var sbReady = null;
  function loadSupabase() {
    if (sbReady) return sbReady;
    sbReady = new Promise(function (resolve, reject) {
      function make() {
        sb = window.supabase.createClient(CONFIG.SUPABASE_URL.trim(), CONFIG.SUPABASE_ANON_KEY.trim(), {
          auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
        });
        resolve(sb);
      }
      if (window.supabase && window.supabase.createClient) return make();
      var s = document.createElement("script");
      s.src = CONFIG.SUPABASE_JS;
      s.onload = make;
      s.onerror = function () { reject(fail("مقدرناش نحمّل مكتبة الاتصال. تأكد من الإنترنت وجرب تاني.")); };
      document.head.appendChild(s);
    });
    return sbReady;
  }
  function unwrap(res) {
    if (res.error) {
      var msg = res.error.message || "حصل خطأ";
      throw fail(mapError(msg));
    }
    return res.data || [];
  }
  function mapError(msg) {
    if (/invalid or used code/i.test(msg)) return "الكود غلط أو مستخدم قبل كده. تواصل مع الدعم لو متأكد إنه صح.";
    if (/too many attempts/i.test(msg)) return "محاولات كتير غلط. استنى ساعة وجرب تاني.";
    if (/Invalid login credentials/i.test(msg)) return "رقم الموبايل أو كلمة المرور غلط.";
    if (/already registered|already been registered/i.test(msg)) return "الرقم ده مسجل قبل كده. سجل دخولك.";
    if (/Email not confirmed/i.test(msg)) return "الحساب محتاج تأكيد. راجع إعدادات Supabase (Confirm email لازم تكون مقفولة).";
    if (/not allowed|permission denied|row-level security/i.test(msg)) return "مش مسموحلك بالعملية دي.";
    if (/time is over/i.test(msg)) return "وقت الامتحان خلص.";
    if (/already submitted/i.test(msg)) return "الامتحان ده اتسلم قبل كده.";
    if (/exam not open/i.test(msg)) return "الامتحان لسه ما فتحش.";
    if (/exam closed/i.test(msg)) return "الامتحان اتقفل.";
    if (/failed to fetch|networkerror|load failed/i.test(msg)) return "مفيش اتصال بالسيرفر. تأكد من الإنترنت وجرب تاني.";
    return msg;
  }
  var remoteDriver = {
    select: function (table, o) {
      o = o || {};
      return loadSupabase().then(function () {
        var q = sb.from(table).select("*");
        var eq = o.eq || {};
        Object.keys(eq).forEach(function (k) { q = Array.isArray(eq[k]) ? q.in(k, eq[k]) : q.eq(k, eq[k]); });
        if (o.order) q = q.order(o.order[0], { ascending: o.order[1] !== false });
        return q;
      }).then(unwrap);
    },
    insert: function (table, row) {
      return loadSupabase().then(function () { return sb.from(table).insert(row).select(); }).then(unwrap);
    },
    update: function (table, eq, patch) {
      return loadSupabase().then(function () {
        var q = sb.from(table).update(patch);
        Object.keys(eq).forEach(function (k) { q = q.eq(k, eq[k]); });
        return q.select();
      }).then(unwrap);
    },
    upsert: function (table, row, keys) {
      return loadSupabase().then(function () { return sb.from(table).upsert(row, { onConflict: keys.join(",") }).select(); }).then(unwrap);
    },
    remove: function (table, eq) {
      return loadSupabase().then(function () {
        var q = sb.from(table).delete();
        Object.keys(eq).forEach(function (k) { q = q.eq(k, eq[k]); });
        return q.select();
      }).then(unwrap);
    },
    rpc: function (name, args) {
      return loadSupabase().then(function () { return sb.rpc(name, args); }).then(function (res) {
        if (res.error) throw fail(mapError(res.error.message || ""));
        return res.data;
      });
    }
  };
  var driver = LIVE ? remoteDriver : localDriver;
  // حمّل مكتبة supabase-js بالتوازي مع تحميل الصفحة، بس في الصفحات اللي محتاجاها
  // (لوحات، دخول/تسجيل، تفعيل) أو لو في جلسة محفوظة. الصفحات العامة من غير جلسة مبتحمّلهاش.
  if (LIVE && (storedSession || /^(login|register|dashboard|teacher|course|activate)\.html$/.test(page))) {
    loadSupabase().catch(function () { });
  }

  /* =========================================================
     الحساب والجلسة
     ========================================================= */
  function phoneToEmail(phone) { return phone + "@" + CONFIG.PHONE_EMAIL_DOMAIN; }
  var profileCache = null;

  var auth = {
    // { id, ...profile } أو null
    me: function () {
      if (profileCache) return Promise.resolve(profileCache);
      if (!LIVE) {
        var s = null;
        try { s = JSON.parse(localStorage.getItem(LS_SESSION) || "null"); } catch (e) { s = null; }
        if (!s) return Promise.resolve(null);
        return driver.select("profiles", { eq: { id: s.id } }).then(function (r) { profileCache = r[0] || null; return profileCache; });
      }
      if (!storedSession) return Promise.resolve(null);
      return loadSupabase().then(function () { return sb.auth.getSession(); }).then(function (res) {
        var sess = res.data && res.data.session;
        if (!sess) return null;
        return sb.from("profiles").select("*").eq("id", sess.user.id).maybeSingle().then(function (r) {
          profileCache = r.data || null;
          return profileCache;
        });
      });
    },
    signUp: function (f) {
      if (!phoneOk(f.phone)) return Promise.reject(fail("رقم الموبايل لازم 11 رقم ويبدأ بـ 01"));
      if (!LIVE) {
        localStorage.setItem(LS_SESSION, JSON.stringify({ id: "s-yousef" }));
        profileCache = null;
        return Promise.resolve();
      }
      return loadSupabase().then(function () {
        return sb.auth.signUp({
          email: phoneToEmail(f.phone), password: f.password,
          options: { data: { full_name: f.fullName, phone: f.phone, parent_phone: f.parentPhone || "", grade: f.grade || "" } }
        });
      }).then(function (res) {
        if (res.error) throw fail(mapError(res.error.message));
        if (!res.data.session) throw fail("الحساب اتعمل بس محتاج تأكيد. اقفل Confirm email من إعدادات Supabase وجرب تاني.");
        profileCache = null;
      });
    },
    signIn: function (f) {
      if (!phoneOk(f.phone)) return Promise.reject(fail("رقم الموبايل لازم 11 رقم ويبدأ بـ 01"));
      if (!LIVE) {
        localStorage.setItem(LS_SESSION, JSON.stringify({ id: "s-yousef" }));
        profileCache = null;
        return Promise.resolve();
      }
      return loadSupabase().then(function () {
        return sb.auth.signInWithPassword({ email: phoneToEmail(f.phone), password: f.password });
      }).then(function (res) {
        if (res.error) throw fail(mapError(res.error.message));
        profileCache = null;
      });
    },
    signOut: function () {
      profileCache = null;
      if (!LIVE) { localStorage.removeItem(LS_SESSION); return Promise.resolve(); }
      return loadSupabase().then(function () { return sb.auth.signOut(); }).then(function () { return null; });
    },
    // الوضع التجريبي بس: الطالب التجريبي لو مفيش جلسة (زي ما الموقع كان بيفتح لوحة الطالب مباشرة)
    demoUser: function () {
      if (LIVE) return Promise.resolve(null);
      return driver.select("profiles", { eq: { id: "s-yousef" } }).then(function (r) { return r[0] || null; });
    },
    resetPassword: function (phone) {
      // لا يوجد بريد حقيقي: إعادة التعيين بتتم بالمدرس (واتساب). نرجّع رسالة واضحة.
      return Promise.resolve({ manual: true });
    },
    changePassword: function (newPassword) {
      if (!LIVE) return Promise.resolve();
      return loadSupabase().then(function () { return sb.auth.updateUser({ password: newPassword }); }).then(function (res) {
        if (res.error) throw fail(mapError(res.error.message));
      });
    }
  };

  /* حارس الصفحات: الصفحة بتظهر فوراً والدور بيتأكد في الخلفية (الحماية الحقيقية في قاعدة البيانات) */
  function runGuard() {
    if (!LIVE || !guard) return Promise.resolve(true);
    if (!storedSession) return Promise.resolve(false);
    var next = encodeURIComponent(page);
    return auth.me().then(function (p) {
      if (!p) { location.replace("login.html?next=" + next); return false; }
      if (guard === "teacher" && p.role !== "teacher") { location.replace("dashboard.html"); return false; }
      return true;
    }).catch(function () { location.replace("login.html?next=" + next); return false; });
  }
  var guardPromise = (page === "dashboard.html" || page === "teacher.html") ? Promise.resolve(true) : runGuard();

  /* =========================================================
     واجهة البيانات (نفس الدوال في الوضعين)
     ========================================================= */
  function byId(rows) { var m = {}; rows.forEach(function (r) { m[r.id] = r; }); return m; }
  function requireMe() {
    return auth.me().then(function (p) { if (!p) throw fail("لازم تسجل دخولك الأول"); return p; });
  }

  var api = {
    courses: {
      list: function (o) {
        return driver.select("courses", { order: ["created_at", true] }).then(function (rows) {
          if (o && o.published) rows = rows.filter(function (c) { return c.is_published; });
          return rows;
        });
      },
      save: function (c) {
        var row = { title: (c.title || "").trim(), grade: c.grade || null, price_egp: Number(c.price_egp) || 0, is_published: !!c.is_published, description: c.description || "" };
        if (!row.title) return Promise.reject(fail("اكتب اسم الكورس"));
        if (c.id) return driver.update("courses", { id: c.id }, row).then(function (r) { return r[0]; });
        return requireMe().then(function (me) {
          row.teacher_id = me ? me.id : "t-amr";
          return driver.insert("courses", row).then(function (r) { return r[0]; });
        });
      },
      remove: function (id) { return driver.remove("courses", { id: id }); }
    },
    lessons: {
      list: function (courseId) { return driver.select("lessons", { eq: { course_id: courseId }, order: ["position", true] }); },
      all: function () { return driver.select("lessons"); },
      add: function (courseId, f) {
        var vid = youtubeId(f.youtube);
        if (!f.title || !f.title.trim()) return Promise.reject(fail("اكتب عنوان الدرس"));
        if (f.youtube && !vid) return Promise.reject(fail("رابط يوتيوب غير صحيح"));
        return api.lessons.list(courseId).then(function (ls) {
          var pos = ls.length ? Math.max.apply(null, ls.map(function (l) { return l.position; })) + 1 : 1;
          return driver.insert("lessons", { course_id: courseId, title: f.title.trim(), youtube_id: vid, position: pos, is_free_preview: !!f.preview });
        }).then(function (r) { return r[0]; });
      },
      remove: function (id) { return driver.remove("lessons", { id: id }); }
    },
    students: {
      // طلاب كورسات المدرس مع بيانات الكورس
      list: function () {
        return Promise.all([driver.select("enrollments", { order: ["enrolled_at", false] }), driver.select("profiles"), driver.select("courses")]).then(function (r) {
          var pm = byId(r[1]), cm = byId(r[2]);
          return r[0].filter(function (e) { return pm[e.student_id] && cm[e.course_id] && pm[e.student_id].role === "student"; }).map(function (e) {
            return { enrollment_id: e.id, enrolled_at: e.enrolled_at, student: pm[e.student_id], course: cm[e.course_id] };
          });
        });
      },
      remove: function (enrollmentId) { return driver.remove("enrollments", { id: enrollmentId }); }
    },
    codes: {
      generate: function (courseId, n) {
        n = Math.max(1, Math.min(100, Number(n) || 10));
        return driver.rpc("create_activation_codes", { p_course_id: courseId, p_count: n, p_valid_days: null }).then(function (rows) {
          return rows.map(function (r) { return r.code; });
        });
      },
      list: function (courseId) { return driver.rpc("list_activation_codes", { p_course_id: courseId }); },
      revoke: function (id) { return driver.rpc("revoke_activation_code", { p_code_id: id }); },
      redeem: function (code) { return requireMe().then(function () { return driver.rpc("redeem_activation_code", { p_code: code }); }); }
    },
    homework: {
      list: function () { return driver.select("homework", { order: ["created_at", false] }); },
      create: function (f) {
        if (!f.title || !f.title.trim()) return Promise.reject(fail("اكتب عنوان الواجب"));
        if (!f.course_id) return Promise.reject(fail("اختار الكورس"));
        return driver.insert("homework", {
          course_id: f.course_id, title: f.title.trim(), details: f.details || "", max_score: Number(f.max_score) || 10,
          due_at: f.due_at ? new Date(f.due_at).toISOString() : null
        }).then(function (r) { return r[0]; });
      },
      remove: function (id) { return driver.remove("homework", { id: id }); },
      submissions: function () { return driver.select("homework_submissions", { order: ["submitted_at", false] }); },
      submit: function (hw, f) {
        return requireMe().then(function (me) {
          var file = f.file || null;
          var up = Promise.resolve(null);
          if (file) {
            if (file.size > 10 * 1024 * 1024) return Promise.reject(fail("الملف أكبر من 10 ميجا"));
            if (LIVE) {
              var path = me.id + "/" + hw.id + "/" + Date.now() + "-" + file.name.replace(/[^\w.\-]+/g, "_");
              up = loadSupabase().then(function () { return sb.storage.from("homework").upload(path, file, { upsert: false }); }).then(function (res) {
                if (res.error) throw fail("فشل رفع الملف: " + res.error.message);
                return path;
              });
            } else {
              up = Promise.resolve("demo/" + file.name);
            }
          }
          return up.then(function (path) {
            if (!path && !(f.text || "").trim()) throw fail("اكتب الحل أو ارفع ملف");
            var row = { homework_id: hw.id, student_id: me.id, answer_text: f.text || "" };
            if (path) row.file_url = path;
            return driver.upsert("homework_submissions", row, ["homework_id", "student_id"]);
          });
        });
      },
      grade: function (submissionId, score, feedback) {
        return driver.update("homework_submissions", { id: submissionId }, { score: Number(score), feedback: feedback || "", graded_at: nowISO() });
      },
      fileUrl: function (path) {
        if (!path) return Promise.resolve(null);
        if (!LIVE) return Promise.resolve(null);
        return loadSupabase().then(function () { return sb.storage.from("homework").createSignedUrl(path, 300); }).then(function (res) {
          if (res.error) throw fail("مقدرناش نفتح الملف");
          return res.data.signedUrl;
        });
      }
    },
    exams: {
      list: function () { return driver.select("exams", { order: ["created_at", false] }); },
      create: function (f, questions) {
        if (!f.title || !f.title.trim()) return Promise.reject(fail("اكتب عنوان الامتحان"));
        if (!f.course_id) return Promise.reject(fail("اختار الكورس"));
        if (!questions.length) return Promise.reject(fail("اكتب سؤال واحد على الأقل"));
        return driver.insert("exams", { course_id: f.course_id, title: f.title.trim(), duration_min: Number(f.duration_min) || 30, max_score: 100 }).then(function (r) {
          var exam = r[0];
          return driver.insert("exam_questions", questions.map(function (q, i) {
            return { exam_id: exam.id, position: i + 1, prompt: q.prompt, choices: q.choices };
          })).then(function (qs) {
            return driver.insert("exam_answer_keys", qs.map(function (row, i) { return { question_id: row.id, correct_index: questions[i].correct }; }));
          }).then(function () { return exam; });
        });
      },
      remove: function (id) { return driver.remove("exams", { id: id }); },
      start: function (examId) {
        return driver.rpc("start_exam", { p_exam_id: examId }).then(function (startedAt) {
          return Promise.all([driver.select("exams", { eq: { id: examId } }), driver.select("exam_questions", { eq: { exam_id: examId }, order: ["position", true] })]).then(function (r) {
            return { exam: r[0][0], questions: r[1].map(function (q) { return { id: q.id, prompt: q.prompt, choices: q.choices }; }), started_at: startedAt };
          });
        });
      },
      submit: function (examId, answers) { return driver.rpc("submit_exam", { p_exam_id: examId, p_answers: answers }); },
      results: function () { return driver.select("exam_results", { order: ["taken_at", false] }); },
      attempts: function () { return driver.select("exam_attempts"); }
    },
    progress: { list: function () { return driver.select("lesson_progress"); } },
    // طلب واحد لكل لوحة (RPC). لو الدالة مش موجودة في القاعدة نرجع لطلبات متوازية.
    boot: {
      student: function () {
        return driver.rpc("student_dashboard", {}).catch(function () {
          return Promise.all([auth.me(), driver.select("courses"), driver.select("enrollments"), driver.select("lessons"), driver.select("lesson_progress"),
            driver.select("exams"), driver.select("exam_results"), driver.select("exam_attempts"), driver.select("homework"), driver.select("homework_submissions")]).then(function (r) {
            var id = r[0] && r[0].id;
            var own = function (rows) { return rows.filter(function (x) { return x.student_id === id; }); };
            return { profile: r[0], courses: r[1], enrollments: own(r[2]), lessons: r[3], progress: own(r[4]), exams: r[5], results: own(r[6]), attempts: own(r[7]), homework: r[8], submissions: own(r[9]) };
          });
        });
      },
      teacher: function () {
        return driver.rpc("teacher_dashboard", {}).catch(function () {
          return Promise.all([auth.me(), driver.select("courses"), driver.select("enrollments", { order: ["enrolled_at", false] }), driver.select("profiles"), driver.select("lessons"),
            driver.select("homework", { order: ["created_at", false] }), driver.select("homework_submissions", { order: ["submitted_at", false] }), driver.select("exams", { order: ["created_at", false] }),
            driver.rpc("list_all_activation_codes", {}).catch(function () { return []; })]).then(function (r) {
            var mine = r[1].filter(function (c) { return !r[0] || c.teacher_id === r[0].id; });
            return { profile: r[0], courses: mine, enrollments: r[2], profiles: r[3], lessons: r[4], homework: r[5], submissions: r[6], exams: r[7], codes: r[8] };
          });
        });
      }
    },
    // وصول عام لباقي الجداول (إعلانات، حضور، مدفوعات، اشتراكات) والـ RLS بيحمي الصلاحيات
    table: function (name) {
      return {
        select: function (o) { return driver.select(name, o); },
        insert: function (r) { return driver.insert(name, r); },
        update: function (eq, p) { return driver.update(name, eq, p); },
        remove: function (eq) { return driver.remove(name, eq); }
      };
    }
  };

  function youtubeId(s) {
    s = (s || "").trim();
    if (!s) return null;
    if (/^[\w-]{11}$/.test(s)) return s;
    var m = s.match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/);
    return m ? m[1] : null;
  }

  window.DB = {
    live: LIVE,
    mode: LIVE ? "live" : "demo",
    config: { phoneEmailDomain: CONFIG.PHONE_EMAIL_DOMAIN },
    auth: auth,
    api: api,
    guardReady: guardPromise,
    resetDemo: function () { localStorage.removeItem(LS_KEY); localStorage.removeItem(LS_SESSION); location.reload(); }
  };
})();
