// Ã˜Â£Ã˜Â¯Ã˜Â§Ã˜Â© Ã˜ÂªÃ˜ÂµÃ™Ë†Ã™Å Ã˜Â± Ã˜Â§Ã™â€žÃ˜ÂµÃ™ÂÃ˜Â­Ã˜Â§Ã˜Âª Ã˜Â¹Ã˜Â¨Ã˜Â± Chrome DevTools Protocol
// Ã˜Â§Ã™â€žÃ˜Â§Ã˜Â³Ã˜ÂªÃ˜Â®Ã˜Â¯Ã˜Â§Ã™â€¦: node tools/shot.mjs <url> <out.png> [width] [height] [mobile] [fullHeight]
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const [, , url, out, wArg = "390", hArg = "844", mobileArg = "1", fullArg = "0"] = process.argv;
const width = Number(wArg);
const height = Number(hArg);
const mobile = mobileArg === "1";
const full = fullArg === "1";
const port = 9300 + Math.floor(Math.random() * 400);
const userDir = fs.mkdtempSync(path.join(os.tmpdir(), "cdp-"));

const chrome = spawn(CHROME, [
  "--headless=new",
  "--disable-gpu",
  "--hide-scrollbars",
  "--no-first-run",
  "--no-default-browser-check",
  "--remote-allow-origins=*",
  `--remote-debugging-port=${port}`,
  `--user-data-dir=${userDir}`,
  "about:blank",
], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJson(p) {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}${p}`);
      if (res.ok) return await res.json();
    } catch { /* retry */ }
    await sleep(200);
  }
  throw new Error("Chrome did not start");
}

const targets = await getJson("/json/list");
const page = targets.find((t) => t.type === "page");
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

let id = 0;
const pending = new Map();
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(JSON.stringify(msg.error)));
    else resolve(msg.result);
  }
};
function send(method, params = {}) {
  const msgId = ++id;
  ws.send(JSON.stringify({ id: msgId, method, params }));
  return new Promise((resolve, reject) => pending.set(msgId, { resolve, reject }));
}

await send("Page.enable");
await send("Emulation.setDeviceMetricsOverride", {
  width, height, deviceScaleFactor: 1, mobile,
});
await send("Page.navigate", { url });
await sleep(2200);
await send("Runtime.evaluate", {
  expression: "document.querySelectorAll('.reveal').forEach(function(e){e.classList.add('is-in')});window.scrollTo(0,0);",
});
await sleep(900);

const metrics = await send("Runtime.evaluate", {
  expression: "JSON.stringify({sw:document.documentElement.scrollWidth,sh:document.documentElement.scrollHeight,cw:document.documentElement.clientWidth})",
  returnByValue: true,
});
const { sw, sh, cw } = JSON.parse(metrics.result.value);
const clipH = full ? Math.min(sh, 11000) : height;
const shot = await send("Page.captureScreenshot", {
  format: "png",
  captureBeyondViewport: full,
  clip: { x: 0, y: 0, width: Math.max(sw, cw), height: clipH, scale: 1 },
});
fs.writeFileSync(out, Buffer.from(shot.data, "base64"));
console.log(`saved ${out} viewport=${width}x${height} page=${sw}x${sh} mobile=${mobile}`);
ws.close();
chrome.kill();
process.exit(0);


