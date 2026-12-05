// اختبار تفاعلي: القائمة، الفلاتر، التفعيل، الدروس، لوحة المدرس، المودال
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const root = process.argv[2];
const base = `file:///${root.replace(/\\/g, "/")}`;
const port = 9400 + Math.floor(Math.random() * 300);
const userDir = fs.mkdtempSync(path.join(os.tmpdir(), "itest-"));
spawn(CHROME, ["--headless=new", "--disable-gpu", "--no-first-run", "--remote-allow-origins=*", `--remote-debugging-port=${port}`, `--user-data-dir=${userDir}`, "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let targets;
for (let i = 0; i < 80; i++) {
  try { const r = await fetch(`http://127.0.0.1:${port}/json/list`); if (r.ok) { targets = await r.json(); break; } } catch {}
  await sleep(200);
}
const pg = targets.find((t) => t.type === "page");
const ws = new WebSocket(pg.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0;
const pending = new Map();
const errors = [];
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.text + " " + (m.params.exceptionDetails.exception?.description || ""));
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id); }
};
const send = (method, params = {}) => new Promise((resolve) => {
  const msgId = ++id; pending.set(msgId, resolve);
  ws.send(JSON.stringify({ id: msgId, method, params }));
});
await send("Runtime.enable");

const results = [];
async function check(name, url, expression, width = 390) {
  await send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: width < 700 });
  await send("Page.navigate", { url });
  await sleep(1000);
  const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  const val = r.result && "value" in r.result ? r.result.value : undefined;
  const ex = r.exceptionDetails;
  results.push({ name, ok: ex ? false : val, err: ex ? ex.text : null });
}

// 1) القائمة الجانبية
await check("القائمة تفتح وتتقفل", `${base}/index.html`, `(function(){
  var d=document.querySelector('#drawer');
  document.querySelector('[data-drawer-open]').click();
  var opened=d.classList.contains('is-open') && d.getAttribute('aria-hidden')==='false' && document.body.classList.contains('is-locked');
  document.querySelector('[data-drawer-close]').click();
  var closed=!d.classList.contains('is-open') && d.getAttribute('aria-hidden')==='true';
  return opened && closed;
})()`);

// 2) البحث في الكورسات
await check("البحث يفلتر الكورسات", `${base}/courses.html`, `(function(){
  var s=document.querySelector('#courseSearch');
  s.value='هندسة'; s.dispatchEvent(new Event('input',{bubbles:true}));
  var visible=[].filter.call(document.querySelectorAll('[data-course]'),function(r){return r.style.display!=='none';});
  return visible.length;
})()`);

// 3) فلتر الصف
await check("فلتر الصف الدراسي", `${base}/courses.html`, `(function(){
  document.querySelector('[data-grade="sec3"]').click();
  var visible=[].filter.call(document.querySelectorAll('[data-course]'),function(r){return r.style.display!=='none';});
  return visible.length + ':' + visible.every(function(r){return r.dataset.grade==='sec3';});
})()`);

// 4) التحقق من رقم الموبايل الغلط
await check("رفض رقم موبايل غير صالح", `${base}/login.html`, `(function(){
  var f=document.querySelector('form[data-validate]');
  document.querySelector('#phone').value='123';
  document.querySelector('#password').value='123456';
  f.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
  var field=document.querySelector('#phone').closest('.field');
  return field.classList.contains('has-error') && document.querySelector('.err span') !== null;
})()`);

// 5) تفعيل كود صحيح
await check("تفعيل كود صحيح", `${base}/activate.html`, `(function(){
  var i=document.querySelector('#activationCode');
  i.value='a7k2m9q4z1'; i.dispatchEvent(new Event('input',{bubbles:true}));
  var upper = i.value === 'A7K2M9Q4Z1';
  i.value='A7K2M9Q4Z1';
  document.querySelector('form[data-activate]').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
  var box=document.querySelector('#activateSuccess');
  return upper && box.classList.contains('is-visible') && document.querySelector('form[data-activate]').style.display==='none';
})()`);

// 6) كود غلط
await check("رفض كود غلط", `${base}/activate.html`, `(function(){
  var i=document.querySelector('#activationCode');
  i.value='ZZZZZZZZZZ';
  document.querySelector('form[data-activate]').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
  var e=document.querySelector('#activateError');
  return e.style.display==='flex' && i.classList.contains('is-bad') && !document.querySelector('#activateSuccess').classList.contains('is-visible');
})()`);

// 7) إكمال درس + شريط التقدم
await check("إنهاء درس يحدّث التقدم", `${base}/course.html`, `(function(){
  var btn=document.querySelector('[data-complete]');
  btn.click();
  var pct=document.querySelector('#courseProgressText').textContent;
  var bar=document.querySelector('#courseProgressBar').style.width;
  return pct + '|' + bar;
})()`);

// 8) فتح/غلق درس
await check("فتح وإغلاق الدرس", `${base}/course.html`, `(function(){
  var heads=document.querySelectorAll('.lesson__head');
  var second=heads[1].closest('.lesson');
  heads[1].click();
  var opened=second.classList.contains('is-open');
  heads[1].click();
  return opened && !second.classList.contains('is-open');
})()`);

// 9) التابات
await check("تبديل التابات", `${base}/course.html`, `(function(){
  document.querySelector('[data-tab="exams"]').click();
  var p=document.querySelector('[data-panel="exams"]');
  return p.classList.contains('is-active') && !document.querySelector('[data-panel="content"]').classList.contains('is-active');
})()`);

// 10) توليد أكواد
await check("توليد أكواد التفعيل", `${base}/teacher.html`, `(function(){
  document.querySelector('[data-tab="codes"]').click();
  document.querySelector('#codesCount').value='12';
  document.querySelector('#generateCodes').click();
  var rows=document.querySelectorAll('#codesBody tr');
  var first=rows[0].querySelector('bdi').textContent;
  return rows.length + '|' + /^[A-Z0-9]{10}$/.test(first);
})()`);

// 11) المساحة: تحديد وحذف + شريط المساحة
await check("تحديد ملفات وحذفها يرجّع المساحة", `${base}/teacher.html`, `(function(){
  document.querySelector('[data-tab="storage"]').click();
  var before=document.querySelector('#storageUsedText').textContent;
  var boxes=document.querySelectorAll('.file-check');
  boxes[0].checked=true; boxes[0].dispatchEvent(new Event('change',{bubbles:true}));
  boxes[1].checked=true; boxes[1].dispatchEvent(new Event('change',{bubbles:true}));
  var count=document.querySelector('#selCount').textContent;
  document.querySelector('#deleteSelected').click();
  var modal=document.querySelector('#deleteModal');
  var opened=modal.classList.contains('is-open');
  var shown=document.querySelector('#delCount').textContent;
  document.querySelector('#confirmDelete').click();
  var after=document.querySelector('#storageUsedText').textContent;
  var left=document.querySelectorAll('[data-file]').length;
  return JSON.stringify({count:count,opened:opened,shown:shown,before:before,after:after,left:left});
})()`);

// 12) فلتر المساحة
await check("فلتر PDF في المساحة", `${base}/teacher.html`, `(function(){
  document.querySelector('[data-tab="storage"]').click();
  var f=document.querySelector('#storageFilter');
  f.value='pdf'; f.dispatchEvent(new Event('change',{bubbles:true}));
  var vis=[].filter.call(document.querySelectorAll('[data-file]'),function(r){return r.style.display!=='none';});
  return vis.length + ':' + vis.every(function(r){return r.dataset.type==='pdf';});
})()`);

// 13) تسجيل: كلمتا مرور مختلفتان
await check("رفض كلمتي مرور مختلفتين", `${base}/register.html`, `(function(){
  document.querySelector('#fullName').value='أحمد محمود';
  document.querySelector('#regPhone').value='01012345678';
  document.querySelector('#parentPhone').value='01112345678';
  document.querySelector('#grade').value='sec3';
  document.querySelector('#regPassword').value='123456';
  document.querySelector('#confirmPassword').value='654321';
  document.querySelector('form[data-validate]').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
  var f=document.querySelector('#confirmPassword').closest('.field');
  return f.classList.contains('has-error');
})()`);

// 14) إظهار كلمة المرور
await check("إظهار/إخفاء كلمة المرور", `${base}/login.html`, `(function(){
  var p=document.querySelector('#password');
  document.querySelector('[data-toggle-pass]').click();
  var shown=p.type==='text';
  document.querySelector('[data-toggle-pass]').click();
  return shown && p.type==='password';
})()`);

// 15) زر «قريباً» يعرض توست
await check("أزرار غير المفعّلة تعرض تنبيهاً", `${base}/index.html`, `(function(){
  document.querySelector('[data-soon]').click();
  var t=document.querySelector('.toast__item');
  return !!t && t.textContent.length>5;
})()`);

let failed = 0;
for (const r of results) {
  const bad = r.ok === false || r.ok === null || r.ok === undefined || r.err;
  if (bad) failed++;
  console.log((bad ? "✗ " : "✓ ") + r.name + " → " + JSON.stringify(r.ok) + (r.err ? " ERR:" + r.err : ""));
}
if (errors.length) console.log("\nأخطاء JS:", errors.slice(0, 5));
console.log(`\n${results.length - failed}/${results.length} اختبار ناجح`);
ws.close();
process.exit(0);
