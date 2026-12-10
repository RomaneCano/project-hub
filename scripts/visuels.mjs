// Génère les visuels de marque manquants (visuels/<key>.png) depuis visuels/specs.json.
// Usage : node scripts/visuels.mjs [--force]. Nécessite Playwright. Un visuel existant n'est jamais écrasé sans --force.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = createRequire(import.meta.url)("playwright");
const LOGO = "data:image/png;base64," + readFileSync(join(root, "visuels/logo-careway.png")).toString("base64");
const specs = JSON.parse(readFileSync(join(root, "visuels/specs.json"), "utf8")), force = process.argv.includes("--force");
const B = "#0B6FD9", N = "#0B2545", G = "#1FA971", L = "#E3F0FE";
const S = (d, extra = "") => `<svg width="300" height="300" viewBox="0 0 120 120" fill="none" stroke="${B}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" ${extra}>${d}</svg>`;
const ICON = {
  award: S(`<circle cx="60" cy="48" r="26"/><path d="M46 70l-8 34 22-12 22 12-8-34"/><path d="M50 48l8 8 14-16" stroke="${G}"/>`),
  people: S(`<circle cx="42" cy="40" r="14"/><circle cx="82" cy="46" r="11"/><path d="M14 98c2-22 14-32 28-32s26 10 28 32"/><path d="M74 72c14-4 28 4 32 26"/>`),
  chat: S(`<path d="M16 24h88v60H56L32 102V84H16z"/><path d="M34 46h52M34 62h34" stroke="${G}"/>`),
  screen: S(`<rect x="12" y="22" width="96" height="64" rx="8"/><path d="M44 104h32M60 86v18"/><path d="M28 62l16-14 14 10 22-20" stroke="${G}"/>`),
  pin: S(`<path d="M60 108S26 76 26 50a34 34 0 0 1 68 0c0 26-34 58-34 58z"/><circle cx="60" cy="50" r="12" stroke="${G}"/>`),
  cal: S(`<rect x="14" y="24" width="92" height="82" rx="10"/><path d="M14 46h92M38 14v20M82 14v20"/><path d="M36 72l14 14 34-30" stroke="${G}"/>`),
  mic: S(`<rect x="44" y="12" width="32" height="56" rx="16"/><path d="M28 56c0 20 14 32 32 32s32-12 32-32M60 88v20M44 108h32" stroke="${B}"/>`),
  truck: S(`<path d="M8 84V40h56l20 20h28v24z"/><circle cx="34" cy="88" r="10" fill="#fff"/><circle cx="90" cy="88" r="10" fill="#fff"/><path d="M34 52v22M23 63h22" stroke="${G}"/>`),
  heart: S(`<path d="M60 104S14 76 14 44a24 24 0 0 1 46-10 24 24 0 0 1 46 10c0 32-46 60-46 60z"/><path d="M34 52h18l8-14 10 26 8-12h10" stroke="${G}"/>`),
  check: S(`<circle cx="60" cy="60" r="46"/><path d="M38 62l16 16 30-34" stroke="${G}"/>`),
  road: S(`<path d="M40 112L52 8M80 112L68 8"/><path d="M60 16v16M60 48v18M60 82v18" stroke="${G}"/>`),
};
const steps = a => `<div style="position:absolute;left:70px;top:270px;display:flex;align-items:center;gap:14px">${a.map((t, i) => `<div style="min-width:170px;padding:22px 16px;border:3px solid ${i == 2 ? B : N};border-radius:20px;font-weight:700;font-size:24px;text-align:center;color:${i == 2 ? B : N}">${t}</div>${i < a.length - 1 ? `<svg width="40" height="30"><path d="M3 15H30M20 5l12 10-12 10" fill="none" stroke="${B}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>` : ""}`).join("")}</div>`;
const html = s => `<html><head><link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;700;800&display=swap" rel="stylesheet"><style>*{box-sizing:border-box;margin:0}body{width:1200px;height:627px;font-family:'Plus Jakarta Sans',Arial,sans-serif;color:${N};background:#fff;position:relative;overflow:hidden}b{color:${B};font-weight:800}</style></head><body>
<div style="position:absolute;left:0;top:0;width:14px;height:627px;background:${B}"></div>
<div style="position:absolute;left:70px;top:54px;padding:8px 18px;border-radius:999px;background:${L};color:#0A4FA6;font-weight:800;font-size:20px;letter-spacing:.06em;text-transform:uppercase">${s.tag}</div>
<div style="position:absolute;left:70px;top:150px;width:${s.icon === "steps" ? 1060 : 700}px;font-weight:800;font-size:${s.icon === "steps" ? 58 : 60}px;line-height:1.12;letter-spacing:-1px">${s.title}</div>
<div style="position:absolute;left:70px;top:${s.icon === "steps" ? 420 : 400}px;width:${s.icon === "steps" ? 1000 : 640}px;font-weight:500;font-size:26px;line-height:1.35;color:#3d4f68">${s.sub}</div>
<div style="position:absolute;left:72px;top:${s.icon === "steps" ? 395 : 372}px;width:120px;height:8px;background:${G};border-radius:4px"></div>
${s.icon === "steps" ? steps(s.steps) : `<div style="position:absolute;right:80px;top:150px;opacity:.95">${ICON[s.icon] || ""}</div>`}
<img src="${LOGO}" style="position:absolute;left:70px;bottom:36px;width:230px"><div style="position:absolute;right:70px;bottom:46px;font-weight:700;font-size:24px">carewaytransport.fr</div></body></html>`;
const b = await chromium.launch();
for (const s of specs) {
  const out = join(root, "visuels", s.key + ".png"); if (existsSync(out) && !force) continue;
  const p = await b.newPage({ viewport: { width: 1200, height: 627 } }); await p.setContent(html(s)); await p.waitForLoadState("networkidle").catch(() => {}); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300);
  writeFileSync(out, await p.screenshot()); await p.close(); console.log("ok", s.key);
}
await b.close();
