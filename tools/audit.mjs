// فحص شامل: تجاوز أفقي، روابط مكسورة، أخطاء JS، وعناصر خارج الشاشة
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const root = process.argv[2];
const pages = ["index.html", "courses.html", "course.html", "activate.html", "login.html", "register.html", "dashboard.html", "teacher.html"];
const widths = [360, 390, 430, 768, 1024, 1440];

const port = 9100 + Math.floor(Math.random() * 300);
const userDir = fs.mkdtempSync(path.join(os.tmpdir(), "audit-"));
spawn(CHROME, ["--headless=new", "--disable-gpu", "--no-first-run", "--remote-allow-origins=*", `--remote-debugging-port=${port}`, `--user-data-dir=${userDir}`, "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let targets;
for (let i = 0; i < 80; i++) {
  try { const r = await fetch(`http://127.0.0.1:${port}/json/list`); if (r.ok) { targets = await r.json(); break; } } catch {}
  await sleep(200);
}
const page = targets.find((t) => t.type === "page");
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

let id = 0;
const pending = new Map();
const consoleErrors = [];
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.method === "Runtime.exceptionThrown") {
    consoleErrors.push(msg.params.exceptionDetails.text + " :: " + (msg.params.exceptionDetails.exception?.description || ""));
  }
  if (msg.method === "Log.entryAdded" && msg.params.entry.level === "error") {
    consoleErrors.push(msg.params.entry.text);
  }
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg.result); pending.delete(msg.id); }
};
const send = (method, params = {}) => new Promise((resolve) => {
  const msgId = ++id;
  pending.set(msgId, resolve);
  ws.send(JSON.stringify({ id: msgId, method, params }));
});

await send("Page.enable");
await send("Runtime.enable");
await send("Log.enable");

const report = [];
for (const pg of pages) {
  const url = `file:///${root.replace(/\\/g, "/")}/${pg}`;
  for (const w of widths) {
    consoleErrors.length = 0;
    await send("Emulation.setDeviceMetricsOverride", { width: w, height: 900, deviceScaleFactor: 1, mobile: w < 700 });
    await send("Page.navigate", { url });
    await sleep(1100);
    const res = await send("Runtime.evaluate", {
      returnByValue: true,
      expression: `(function(){
        var de = document.documentElement;
        var over = [];
        var vw = de.clientWidth;
        document.querySelectorAll('body *').forEach(function(el){
          if (el.closest('.drawer')) return;
          var sc = el.parentElement, clipped = false;
          while (sc && sc !== document.body) {
            var sx = getComputedStyle(sc).overflowX;
            if (sx === 'auto' || sx === 'scroll' || sx === 'hidden') { clipped = true; break; }
            sc = sc.parentElement;
          }
          if (clipped) return;
          var r = el.getBoundingClientRect();
          if (r.width === 0 && r.height === 0) return;
          if (r.right > vw + 1.5 || r.left < -1.5) {
            over.push(el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\\s+/).slice(0,2).join('.') : '') + ' [' + Math.round(r.left) + ',' + Math.round(r.right) + ']');
          }
        });
        var missing = [];
        document.querySelectorAll('a[href]').forEach(function(a){
          var h = a.getAttribute('href');
          if (!h || h.startsWith('#') || h.startsWith('http') || h.startsWith('mailto')) return;
          missing.push(h);
        });
        return JSON.stringify({
          sw: de.scrollWidth, cw: vw,
          overflowCount: over.length, overflow: over.slice(0, 6),
          links: Array.from(new Set(missing)),
          title: document.title
        });
      })()`
    });
    const data = JSON.parse(res.result.value);
    report.push({ page: pg, width: w, ...data, errors: consoleErrors.slice(0, 3) });
  }
}

// التحقق من وجود الملفات المرتبطة
const allLinks = new Set();
report.forEach((r) => r.links.forEach((l) => allLinks.add(l)));
const missingLinks = [...allLinks].filter((l) => !fs.existsSync(path.join(root, l.split("#")[0].split("?")[0])));

const problems = report.filter((r) => r.sw > r.cw + 1 || r.overflowCount > 0 || r.errors.length);
console.log("=== صفحات × عروض:", report.length);
if (missingLinks.length) console.log("!! روابط لملفات غير موجودة:", missingLinks.join(", "));
else console.log("✓ كل الروابط الداخلية موجودة (" + allLinks.size + " رابط)");
if (!problems.length) console.log("✓ مفيش تجاوز أفقي ولا أخطاء JS");
else {
  console.log("!! مشاكل:");
  problems.forEach((p) => console.log(`  ${p.page} @${p.width} sw=${p.sw} cw=${p.cw} overflow=${p.overflowCount} ${JSON.stringify(p.overflow)} ${JSON.stringify(p.errors)}`));
}
fs.writeFileSync(path.join(os.tmpdir(), "audit.json"), JSON.stringify(report, null, 2));
ws.close();
process.exit(0);
