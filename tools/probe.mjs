// فحص سريع: هل مشغّل يوتيوب بيبدأ فعلاً في هذا المتصفح؟
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const targetUrl = process.argv[2];
const headed = process.argv.includes("--headed");
const port = 9850 + Math.floor(Math.random() * 120);
const userDir = fs.mkdtempSync(path.join(os.tmpdir(), "probe-"));
const args = [
  "--no-first-run", "--mute-audio", "--remote-allow-origins=*",
  `--remote-debugging-port=${port}`, `--user-data-dir=${userDir}`,
  ...(headed ? ["--window-size=1000,700"] : ["--headless=new", "--disable-gpu"]),
  "about:blank",
];
spawn(CHROME, args, { stdio: "ignore", detached: false });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let targets;
for (let i = 0; i < 100; i++) {
  try { const r = await fetch(`http://127.0.0.1:${port}/json/list`); if (r.ok) { targets = await r.json(); break; } } catch {}
  await sleep(250);
}
const pg = targets.find((t) => t.type === "page");
const ws = new WebSocket(pg.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0;
const pending = new Map();
const errors = [];
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.method === "Runtime.exceptionThrown") errors.push((m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).slice(0, 200));
  if (m.method === "Network.loadingFailed") errors.push("NETFAIL " + (m.params.errorText || "") + " " + (m.params.blockedReason || ""));
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id); }
};
const send = (method, params = {}) => new Promise((resolve) => {
  const msgId = ++id; pending.set(msgId, resolve);
  ws.send(JSON.stringify({ id: msgId, method, params }));
});
await send("Runtime.enable");
await send("Network.enable");

await send("Page.navigate", { url: targetUrl });
for (const wait of [3000, 4000, 5000]) {
  await sleep(wait);
  const r = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(function(){
      try {
        var v = document.querySelector('video');
        return JSON.stringify({
          t: Math.round(performance.now()/1000),
          hasMoviePlayer: !!document.querySelector('#movie_player'),
          hasPlayButton: !!document.querySelector('.ytp-play-button'),
          video: !!v,
          readyState: v ? v.readyState : null,
          networkState: v ? v.networkState : null,
          duration: v ? Math.round(v.duration || 0) : 0,
          paused: v ? v.paused : null,
          src: v && v.src ? 'set' : 'empty',
          err: v && v.error ? v.error.code : null
        });
      } catch (e) { return 'EX:' + e.message; }
    })()`
  });
  console.log(r.result?.value);
}
console.log("أخطاء:", errors.slice(0, 6));
ws.close();
process.exit(0);
