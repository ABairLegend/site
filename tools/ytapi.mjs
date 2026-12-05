// Ø§Ø®ØªØ¨Ø§Ø± ØªØ´ØºÙŠÙ„ ÙÙŠØ¯ÙŠÙˆÙ‡Ø§Øª Ø¹Ø¨Ø± YouTube IFrame API ÙˆÙ‚Ø±Ø§Ø¡Ø© onReady / onError
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const ids = process.argv.slice(2);
const port = 9600 + Math.floor(Math.random() * 200);
const userDir = fs.mkdtempSync(path.join(os.tmpdir(), "ytapi-"));
spawn(CHROME, ["--headless=new", "--disable-gpu", "--no-first-run", "--mute-audio", "--autoplay-policy=no-user-gesture-required", "--remote-allow-origins=*", `--remote-debugging-port=${port}`, `--user-data-dir=${userDir}`, "about:blank"], { stdio: "ignore" });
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

// Ù†Ø³ØªØ®Ø¯Ù… Ø£ØµÙ„ https Ø­ØªÙ‰ ØªØ¹Ù…Ù„ postMessage Ù…Ø¹ ÙŠÙˆØªÙŠÙˆØ¨
await send("Page.navigate", { url: "https://example.com/" });
await sleep(2500);

const script = (vid) => `(function(){
  return new Promise(function(resolve){
    window.__result = null;
    var host = document.createElement('div');
    host.id = 'yt-test-host';
    host.style.cssText = 'position:fixed;left:-9999px;width:480px;height:270px';
    document.body.appendChild(host);
    var inner = document.createElement('div');
    inner.id = 'yt-test-' + Date.now();
    host.appendChild(inner);
    function done(v){ if (!window.__result) { window.__result = v; resolve(v); } }
    setTimeout(function(){ done('TIMEOUT'); }, 6500);
    function create(){
      new YT.Player(inner.id, {
        height: '270', width: '480', videoId: '${vid}',
        playerVars: { playsinline: 1, rel: 0, modestbranding: 1 },
        events: {
          onReady: function(e){
            try { e.target.playVideo(); } catch (err) {}
            setTimeout(function(){
              var st = -1;
              try { st = e.target.getPlayerState(); } catch (err) {}
              var dur = 0;
              try { dur = e.target.getDuration(); } catch (err) {}
              if (dur > 0) done(JSON.stringify({ok:true, state:st, duration:Math.round(dur)}));
            }, 2200);
          },
          onError: function(e){ done(JSON.stringify({ok:false, code:e.data})); },
          onStateChange: function(e){ if (e.data === 1) done(JSON.stringify({ok:true, playing:true})); }
        }
      });
    }
    if (window.YT && window.YT.Player) { create(); return; }
    var t = document.createElement('script');
    t.src = 'https://www.youtube.com/iframe_api';
    t.onload = function(){ var iv = setInterval(function(){ if (window.YT && window.YT.Player) { clearInterval(iv); create(); } }, 200); };
    document.head.appendChild(t);
  });
})()`;

for (const vid of ids) {
  await send("Page.navigate", { url: "https://example.com/?t=" + vid });
  await sleep(700);
  const r = await send("Runtime.evaluate", { expression: script(vid), returnByValue: true, awaitPromise: true });
  const val = r.result?.value;
  let note = "";
  if (typeof val === "string" && val.startsWith("{")) {
    const o = JSON.parse(val);
    if (o.ok === false) {
      note = o.code === 101 || o.code === 150 ? "Ø§Ù„ØªØ¶Ù…ÙŠÙ† Ù…Ù‚ÙÙˆÙ„" : o.code === 100 ? "Ø§Ù„ÙÙŠØ¯ÙŠÙˆ ØºÙŠØ± Ù…ÙˆØ¬ÙˆØ¯/Ø®Ø§Øµ" : "Ø®Ø·Ø£ " + o.code;
    } else note = o.playing ? "Ø´ØºÙ‘Ø§Ù„ âœ“" : o.duration ? "Ø´ØºÙ‘Ø§Ù„ (Ù…Ø¯Ø© " + o.duration + " Ø«) âœ“" : "Ø§Ø³ØªØ¬Ø§Ø¨Ø© Ø¨Ø¯ÙˆÙ† Ù…Ø¯Ø©";
  } else note = val === "TIMEOUT" ? "Ù…ÙÙŠØ´ Ø§Ø³ØªØ¬Ø§Ø¨Ø©" : String(val);
  console.log(vid, "=>", note, "|", val);
}
ws.close();
process.exit(0);


