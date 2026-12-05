// اختبار مشغّل Plyr: التهيئة، التشغيل الحقيقي، العلامة المائية، تبديل الدرس
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const pageUrl = process.argv[2];
const port = 9750 + Math.floor(Math.random() * 150);
const userDir = fs.mkdtempSync(path.join(os.tmpdir(), "plyr-"));
spawn(CHROME, ["--headless=new", "--disable-gpu", "--no-first-run", "--mute-audio", "--hide-scrollbars", "--remote-allow-origins=*", `--remote-debugging-port=${port}`, `--user-data-dir=${userDir}`, "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let targets;
for (let i = 0; i < 90; i++) {
  try { const r = await fetch(`http://127.0.0.1:${port}/json/list`); if (r.ok) { targets = await r.json(); break; } } catch {}
  await sleep(220);
}
const pg = targets.find((t) => t.type === "page");
const ws = new WebSocket(pg.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

let id = 0;
const pending = new Map();
const errors = [];
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.method === "Runtime.exceptionThrown") {
    errors.push((m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text || "").slice(0, 240));
  }
  if (m.method === "Log.entryAdded" && m.params.entry.level === "error") errors.push(("LOG " + m.params.entry.text).slice(0, 200));
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id); }
};
const send = (method, params = {}, sessionId) => new Promise((resolve) => {
  const msgId = ++id;
  pending.set(msgId, resolve);
  ws.send(JSON.stringify({ id: msgId, method, params, ...(sessionId ? { sessionId } : {}) }));
});

await send("Runtime.enable");
await send("Log.enable");
await send("Page.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
await send("Page.navigate", { url: pageUrl });
await sleep(2600);

const evalJs = async (expr, session) => {
  const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }, session);
  if (r.exceptionDetails) return "EX: " + (r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result?.value;
};

console.log("1) تهيئة Plyr:", await evalJs(`JSON.stringify({
  plyrGlobal: typeof Plyr,
  instance: !!window.amrPlayer,
  mediaEl: !!document.querySelector('.plyr'),
  iframe: !!document.querySelector('.plyr__video-embed iframe'),
  iframeSrc: (document.querySelector('.plyr__video-embed iframe')||{}).src ? 'set' : 'empty',
  controls: document.querySelectorAll('.plyr__controls button').length,
  hasPlayLarge: !!document.querySelector('.plyr__control--overlaid'),
  watermark: (document.querySelector('#movingWatermark')||{}).textContent,
  wmTop: (document.querySelector('#movingWatermark')||{style:{}}).style.top
})`));

const wm1 = await evalJs(`JSON.stringify({t:(document.querySelector('#movingWatermark')||{style:{}}).style.top, l:(document.querySelector('#movingWatermark')||{style:{}}).style.left})`);

// ضغطة حقيقية على زرار التشغيل الكبير
const rectJson = await evalJs(`(function(){
  var b=document.querySelector('.plyr__control--overlaid');
  if(!b) return 'null';
  b.scrollIntoView({block:'center',behavior:'instant'});
  var r=b.getBoundingClientRect();
  return JSON.stringify({x:r.left+r.width/2,y:r.top+r.height/2});
})()`);
await sleep(400);
const rect = JSON.parse(await evalJs(`(function(){
  var b=document.querySelector('.plyr__control--overlaid');
  if(!b) return 'null';
  var r=b.getBoundingClientRect();
  return JSON.stringify({x:r.left+r.width/2,y:r.top+r.height/2});
})()`) ?? "null");

if (rect && rect.x) {
  for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) {
    await send("Input.dispatchMouseEvent", { type, x: rect.x, y: rect.y, button: "left", clickCount: 1 });
    await sleep(60);
  }
} else {
  console.log("!! زرار التشغيل الكبير مش موجود");
}
await sleep(7000);

console.log("2) حالة Plyr:", await evalJs(`(function(){
  var p = window.amrPlayer;
  return JSON.stringify({
    paused: p ? p.paused : null,
    playing: p ? p.playing : null,
    currentTime: p ? Math.round(p.currentTime) : null,
    duration: p ? Math.round(p.duration) : null,
    volume: p ? p.volume : null
  });
})()`));

// اقرأ داخل iframe يوتيوب
const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const frame = list.find((t) => t.url.includes("youtube") && t.url.includes("embed"));
if (frame) {
  const attached = await send("Target.attachToTarget", { targetId: frame.id, flatten: true });
  if (attached?.sessionId) {
    const s = attached.sessionId;
    await send("Runtime.enable", {}, s);
    await sleep(500);
    console.log("3) داخل يوتيوب:", await evalJs(`(function(){
      var v=document.querySelector('video');
      return JSON.stringify({
        video: !!v,
        paused: v?v.paused:null,
        currentTime: v?Math.round(v.currentTime):null,
        duration: v?Math.round(v.duration):null,
        readyState: v?v.readyState:null,
        src: location.href.split('/embed/')[1]?.split('?')[0]
      });
    })()`, s));
    await send("Target.detachFromTarget", { sessionId: s });
  }
}

const wm2 = await evalJs(`JSON.stringify({t:(document.querySelector('#movingWatermark')||{style:{}}).style.top, l:(document.querySelector('#movingWatermark')||{style:{}}).style.left})`);
console.log("4) العلامة المائية:", wm1, "=>", wm2, "| اتحركت:", wm1 !== wm2);

// تبديل الدرس
await evalJs(`(function(){
  var s=document.querySelectorAll('.lesson:nth-of-type(2) .lesson__state');
  if(s.length) s[0].click();
})()`);
await sleep(5000);
console.log("5) بعد تبديل الدرس:", await evalJs(`JSON.stringify({
  title: document.querySelector('[data-player-title]').textContent.trim(),
  ytLink: document.querySelector('[data-player-yt]').href,
  current: (document.querySelector('.lesson.is-current .lesson__title b')||{}).textContent || '',
  plyrSrc: (document.querySelector('.plyr__video-embed iframe')||{}).src?.slice(0,60) || ''
})`));

console.log("أخطاء الصفحة:", errors.length ? errors.slice(0, 5) : "مفيش");
ws.close();
process.exit(0);
