// تغيير رابط الموقع الأساسي في canonical / og:url / og:image / twitter:image
// الاستخدام: node tools/set-site-url.mjs https://example.com/site/
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OLD = "https://abairlegend.github.io/site/";
let next = process.argv[2];
if (!next || !/^https?:\/\//.test(next)) { console.error("اكتب الرابط الجديد كامل، مثال: https://example.com/"); process.exit(1); }
if (!next.endsWith("/")) next += "/";
for (const f of fs.readdirSync(root).filter((n) => n.endsWith(".html"))) {
  const p = path.join(root, f);
  const s = fs.readFileSync(p, "utf8");
  if (s.includes(OLD)) { fs.writeFileSync(p, s.split(OLD).join(next)); console.log("updated", f); }
}
console.log("ملحوظة: الأداة بتستبدل الرابط الافتراضي بس. لو غيّرت مرة، عدّل قيمة OLD في الأداة قبل التغيير التاني.");
