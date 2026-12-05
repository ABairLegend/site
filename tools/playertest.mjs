// اختبار شامل للمشغّل: يفتح صفحة الكورس، يضغط تشغيل بضغطة حقيقية، ويتأكد أن يوتيوب بدأ فعلاً
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const root = process.argv[2];
const port = 9700 + Math.floor(Math.random() * 200);
const userDir = fs.mkdtempSync(path.join(os.tmpdir(), "ptest-"));
spawn(CHROME, ["--headless=new", "--disable-gpu", "--no-first-run", "--mute-audio", "--remote-allow-origins=*", `--remote-debugging-port=${port}`, `--user-data-dir=${userDir}`, "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let targets;
for (let i = 0; i < 80; i++) {
  try { const r = await fetch(`http://127.0.0.1:${port}/json/list`); if (r.ok) { targets = await r.json(); break; } } catch {}
  await sleep(200);
}
const main = targets.find((t) => t.type === "page");
const ws = new WebSocket(main.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

let id = 0;
const pending = new Map();
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id); }
};
const send = (method, params = {}, sessionId) => new Promise((resolve) => {
  const msgId = ++id;
  pending.set(msgId, resolve);
  ws.send(JSON.stringify({ id: msgId, method, params, ...(sessionId ? { sessionId } : {}) }));
});

await send("Page.enable");
await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });

const url = process.argv[2]?.startsWith("http")
  ? process.argv[2]
  : `file:///${root.replace(/\\/g, "/")}/course.html`;
await send("Page.navigate", { url });
await sleep(1500);

async function trustedClick(x, y) {
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
  await sleep(40);
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
}

async function pointOf(selector, index = 0) {
  await send("Runtime.evaluate", {
    expression: `(function(){var el=document.querySelectorAll('${selector}')[${index}];if(el)el.scrollIntoView({block:'center',behavior:'instant'});})()`
  });
  await sleep(450);
  const r = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(function(){
      var el=document.querySelectorAll('${selector}')[${index}];
      if(!el) return 'null';
      var r=el.getBoundingClientRect();
      var x=r.left+r.width/2, y=r.top+r.height/2;
      var hit=document.elementFromPoint(x,y);
      return JSON.stringify({x:x,y:y,hit:hit?hit.tagName.toLowerCase()+'.'+(hit.className||'').toString().split(' ')[0]:'none'});
    })()`
  });
  const p = JSON.parse(r.result.value);
  console.log("   نقطة الضغط:", JSON.stringify(p));
  return p;
}

async function readEmbedded() {
  const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const frame = list.find((t) => t.url.includes("youtube-nocookie.com/embed/"));
  if (!frame) return { found: false };
  const attached = await send("Target.attachToTarget", { targetId: frame.id, flatten: true });
  if (!attached || !attached.sessionId) return { found: true, attach: false };
  const session = attached.sessionId;
  await send("Runtime.enable", {}, session);
  await sleep(600);
  const st = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(function(){
      var v = document.querySelector('video');
      return JSON.stringify({
        url: location.href.split('?')[0],
        videoTag: !!v,
        duration: v ? Math.round(v.duration || 0) : 0,
        currentTime: v ? Math.round(v.currentTime || 0) : 0,
        paused: v ? v.paused : null,
        readyState: v ? v.readyState : null,
        networkState: v ? v.networkState : null,
        src: v && v.src ? v.src.slice(0, 60) : '',
        mediaError: v && v.error ? v.error.code : null,
        playerState: (function(){
          try { return document.querySelector('.ytp-play-button') ? 'ui-ready' : 'no-ui'; } catch(e) { return 'err'; }
        })(),
        errorBox: !!document.querySelector('.ytp-error')
      });
    })()`
  }, session);
  await send("Target.detachFromTarget", { sessionId: session });
  return { found: true, data: JSON.parse(st.result.value) };
}

// 1) قبل الضغط
const before = await send("Runtime.evaluate", {
  returnByValue: true,
  expression: `JSON.stringify({
    poster: !!document.querySelector('.player__poster'),
    playVisible: !!document.querySelector('[data-play]'),
    frameEmpty: document.querySelector('.player__frame').children.length === 0,
    title: document.querySelector('[data-player-title]').textContent.trim()
  })`
});
console.log("1) قبل التشغيل:", before.result.value);

// 2) ضغطة حقيقية على زرار التشغيل
const playPoint = await pointOf("[data-play]");
await trustedClick(playPoint.x, playPoint.y);
await sleep(6000);

const after = await send("Runtime.evaluate", {
  returnByValue: true,
  expression: `(function(){
    var f = document.querySelector('.player__frame iframe');
    return JSON.stringify({
      hasIframe: !!f,
      nocookie: f ? f.src.indexOf('youtube-nocookie.com') !== -1 : false,
      autoplay: f ? f.src.indexOf('autoplay=1') !== -1 : false,
      allowFullscreen: f ? f.allowFullscreen : false,
      ytLink: document.querySelector('[data-player-link]').href
    });
  })()`
});
console.log("2) بعد التشغيل:", after.result.value);

// 3) هل يوتيوب بدأ فعلاً؟
const embedded1 = await readEmbedded();
console.log("3) داخل المشغّل:", JSON.stringify(embedded1));

// 4) تبديل الدرس بضغطة حقيقية على أيقونة التشغيل في صف الدرس الثاني
const switchPoint = await pointOf(".lesson:nth-of-type(2) .lesson__state", 0);
await trustedClick(switchPoint.x, switchPoint.y);
await sleep(9000);

const switched = await send("Runtime.evaluate", {
  returnByValue: true,
  expression: `(function(){
    var f = document.querySelector('.player__frame iframe');
    return JSON.stringify({
      src: f ? f.src.split('?')[0] : '',
      title: document.querySelector('[data-player-title]').textContent.trim(),
      currentLesson: (document.querySelector('.lesson.is-current .lesson__title b') || {}).textContent || '',
      sameFrameReused: !!f
    });
  })()`
});
console.log("4) تبديل الدرس:", switched.result.value);

const embedded2 = await readEmbedded();
console.log("5) المشغّل بعد التبديل:", JSON.stringify(embedded2));

ws.close();
process.exit(0);
