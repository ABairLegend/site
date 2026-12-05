// صور للصفحات وهي شغّالة فعلاً (بتضغط تشغيل الفيديو قبل التصوير)
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const url = process.argv[2];
const out = process.argv[3];
const mode = process.argv[4] || "play";
const width = Number(process.argv[5] || 1440);
const height = Number(process.argv[6] || 900);
const port = 9900 + Math.floor(Math.random() * 90);
const userDir = fs.mkdtempSync(path.join(os.tmpdir(), "cap-"));
spawn(CHROME, ["--headless=new", "--disable-gpu", "--no-first-run", "--mute-audio", "--hide-scrollbars", "--remote-allow-origins=*", `--remote-debugging-port=${port}`, `--user-data-dir=${userDir}`, "about:blank"], { stdio: "ignore" });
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
await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 700 });
await send("Page.navigate", { url });
await sleep(1800);

if (mode === "play") {
  // ضغطة حقيقية على زرار التشغيل الكبير بتاع Plyr
  const r = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(function(){
      var b=document.querySelector('.plyr__control--overlaid');
      if(!b) return 'null';
      b.scrollIntoView({block:'center',behavior:'instant'});
      var r=b.getBoundingClientRect();
      return JSON.stringify({x:r.left+r.width/2,y:r.top+r.height/2});
    })()`
  });
  await sleep(400);
  const again = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(function(){var b=document.querySelector('.plyr__control--overlaid');if(!b)return 'null';var r=b.getBoundingClientRect();return JSON.stringify({x:r.left+r.width/2,y:r.top+r.height/2});})()`
  });
  const pt = JSON.parse(again.result.value || "null");
  if (pt) {
    for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) {
      await send("Input.dispatchMouseEvent", { type, x: pt.x, y: pt.y, button: "left", clickCount: 1 });
      await sleep(60);
    }
  }
  await sleep(7000);
}

const shot = await send("Page.captureScreenshot", { format: "png" });
fs.writeFileSync(out, Buffer.from(shot.data, "base64"));
console.log("saved", out);
ws.close();
process.exit(0);
