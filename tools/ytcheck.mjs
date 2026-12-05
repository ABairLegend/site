// التحقق من أن فيديو يوتيوب قابل للتضمين فعلاً (يفتح مشغّل، مش رسالة خطأ)
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const ids = process.argv.slice(2);
const port = 9500 + Math.floor(Math.random() * 200);
const userDir = fs.mkdtempSync(path.join(os.tmpdir(), "yt-"));
spawn(CHROME, ["--headless=new", "--disable-gpu", "--no-first-run", "--mute-audio", "--remote-allow-origins=*", `--remote-debugging-port=${port}`, `--user-data-dir=${userDir}`, "about:blank"], { stdio: "ignore" });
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
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id); }
};
const send = (method, params = {}) => new Promise((resolve) => {
  const msgId = ++id; pending.set(msgId, resolve);
  ws.send(JSON.stringify({ id: msgId, method, params }));
});
await send("Page.enable");
await send("Runtime.enable");

for (const vid of ids) {
  await send("Page.navigate", { url: `https://www.youtube-nocookie.com/embed/${vid}?autoplay=0&hl=ar` });
  await sleep(3200);
  const r = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(function(){
      var pr = window.ytInitialPlayerResponse || null;
      var status = pr && pr.playabilityStatus ? pr.playabilityStatus.status : 'no-pr';
      var reason = pr && pr.playabilityStatus && pr.playabilityStatus.reason ? pr.playabilityStatus.reason : '';
      var err = document.querySelector('.ytp-error');
      var video = document.querySelector('video');
      return JSON.stringify({
        status: status,
        reason: reason,
        errorLayer: !!err,
        hasVideo: !!video,
        duration: video ? Math.round(video.duration || 0) : 0,
        title: pr && pr.videoDetails ? pr.videoDetails.title : ''
      });
    })()`
  });
  console.log(vid, "=>", r.result.value);
}
ws.close();
process.exit(0);
