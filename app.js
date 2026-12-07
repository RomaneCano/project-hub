/* ===== Romy's Hub ===== */
const $ = (s, e = document) => e.querySelector(s);
const $$ = (s, e = document) => [...e.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
const ext = u => `href="${esc(u)}" target="_blank" rel="noopener noreferrer"`;
const DAY = 864e5, REDUCE = matchMedia("(prefers-reduced-motion: reduce)").matches;
const ageDays = iso => iso ? (Date.now() - new Date(iso)) / DAY : 999;
const rel = iso => {
  if (!iso) return "—";
  const d = ageDays(iso);
  if (d < 1 / 24) return "il y a moins d'1 h";
  if (d < 1) return `il y a ${Math.floor(d * 24)} h`;
  if (d < 2) return "hier";
  if (d < 30) return `il y a ${Math.floor(d)} j`;
  if (d < 365) return `il y a ${Math.floor(d / 30)} mois`;
  return `il y a ${Math.floor(d / 365)} an(s)`;
};
const fdate = iso => iso ? new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" }) : "—";
const STATUS = { active: "Actif", recent: "Récent", dormant: "Endormi", paused: "En pause", pending: "En construction" };
const STCOL = { active: "var(--mint)", recent: "var(--warn)", dormant: "#8d8ab8", paused: "#8d8ab8", pending: "var(--violet)" };
const MODE = { work: "Au travail", stroll: "Se promène", sleep: "Dort" };

/* ---------- couleurs ---------- */
function hex2hsl(hex) { const n = parseInt(hex.slice(1), 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b); let h = 0, s = 0; const l = (mx + mn) / 2;
  if (mx !== mn) { const d = mx - mn; s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; } return [h, s, l]; }
function hsl2hex(h, s, l) { const a = s * Math.min(l, 1 - l), f = n => { const k = (n + h / 30) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  const x = v => Math.round(v * 255).toString(16).padStart(2, "0"); return "#" + x(f(0)) + x(f(8)) + x(f(4)); }
const tune = hex => { const [h, s, l] = hex2hsl(/^#[0-9a-f]{6}$/i.test(hex) ? hex : "#8b6bff"); return hsl2hex(h, Math.min(.82, Math.max(.6, s)), Math.min(.62, Math.max(.54, l))); };
const shade = (hex, f) => { const n = parseInt(hex.slice(1), 16); const r = n >> 16, g = n >> 8 & 255, b = n & 255, t = f < 0 ? 0 : 255, k = Math.abs(f);
  return `rgb(${Math.round(r + (t - r) * k)},${Math.round(g + (t - g) * k)},${Math.round(b + (t - b) * k)})`; };
const lerp = (a, b, t) => { const A = parseInt(a.slice(1), 16), B = parseInt(b.slice(1), 16), m = s => Math.round((A >> s & 255) * (1 - t) + (B >> s & 255) * t); return `rgb(${m(16)},${m(8)},${m(0)})`; };
const hashStr = s => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

/* ---------- icônes d'interface ---------- */
const IC = {
  commit: '<circle cx="12" cy="12" r="3.5"/><path d="M3 12h5.5M15.5 12H21"/>',
  flame: '<path d="M12 3c1 3.5 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3.2 2-4.2.3 1.4 1 2 1.6 2.2C10.3 8 10.5 5.5 12 3z"/>',
  pr: '<circle cx="6" cy="6" r="2.2"/><circle cx="6" cy="18" r="2.2"/><circle cx="18" cy="18" r="2.2"/><path d="M6 8.2v7.6M18 15.8V10a3 3 0 0 0-3-3h-3"/>',
  pulse: '<path d="M3 12h4l2.5-6 4 12 2.5-6H21"/>', users: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6M16 5a3 3 0 0 1 0 6M18 14.5c1.8.8 3 2.6 3 5.5"/>', edit: '<path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4"/>', gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>', alert: '<path d="M12 3l10 18H2zM12 10v5M12 18h.01"/>', spark: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/>', chat: '<path d="M4 5h16v11H9l-5 4z"/>',
  box: '<path d="M3 8l9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8"/>', repo: '<path d="M5 4h12a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2zM5 18a2 2 0 0 1 2-2h12"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="m20 20-4.5-4.5"/>', play: '<path d="M8 5v14l11-7z"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01"/>',
  out: '<path d="M9 4H5v16h4M16 8l4 4-4 4M20 12H9"/>', close: '<path d="M6 6l12 12M18 6 6 18"/>', ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  palette: '<path d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 1.5-2s0-2 1.5-2h2a3 3 0 0 0 3-3c0-5-4-11-8-11z"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
};
const ic = (n, c = "") => `<svg class="ic ${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n]}</svg>`;

/* ---------- logos de projets (pixel-art 12×12) ---------- */
const EMB = {
  medic: ["............", ".wwwwwwwwww.", ".wwwwrrwwww.", ".wwwwrrwwww.", ".wwrrrrrrww.", ".wwrrrrrrww.", ".wwwwrrwwww.", ".wwwwrrwwww.", ".wwwwwwwwww.", ".kkkkkkkkkk.", ".kgkgkgkgkgk", "............"],
  rings: ["............", ".....p......", "....ppp.....", ".....p......", "............", "..ggg.ggg...", ".g...g...g..", ".g...g...g..", ".g...g...g..", "..ggg.ggg...", "............", "............"],
  clap: ["............", ".wwkkwwkkww.", ".kkwwkkwwkk.", "............", ".kkkkkkkkkk.", ".kkgkkkkkkk.", ".kkggkkkkkk.", ".kkgggkkkkk.", ".kkggkkkkkk.", ".kkgkkkkkkk.", ".kkkkkkkkkk.", "............"],
  house: ["............", ".....rr.....", "....rrrr....", "...rrrrrr...", "..rrrrrrrr..", ".rrrrrrrrrr.", "..wwwwwwww..", "..wwggwwww..", "..wwggwkkw..", "..wwwwwkkw..", "..wwwwwkkw..", "............"],
  rocket: ["............", ".....kk.....", "....kwwk....", "....kwwk....", "....kbbk....", "...kkwwkk...", "...kwwwwk...", "..rkwwwwkr..", "..r..gg..r..", ".....gg.....", "............", "............"],
  heart: ["............", "..rr....rr..", ".rrrr..rrrr.", ".rwrrrrrrrr.", ".rrrrrrrrrr.", "..rrrrrrrr..", "...rrrrrr...", "....rrrr....", ".....rr.....", "............", "............", "............"],
  star: ["............", ".....gg.....", "....gggg....", "gggggggggggg", ".gggggggggg.", "..gggggggg..", "..gggggggg..", ".gggg..gggg.", ".ggg....ggg.", "............", "............", "............"],
  book: ["............", "............", ".bbbbbbbbbb.", ".bwwwwwwwwb.", ".bwkkkkkkwb.", ".bwwwwwwwwb.", ".bwkkkkkwwb.", ".bwwwwwwwwb.", ".bbbbbbbbbb.", "............", "............", "............"],
  camera: ["............", "....kkkk....", ".kkkkkkkkkk.", ".kwwkkkkkkk.", ".kkkkbbkkkk.", ".kkkbwwbkkk.", ".kkkbwwbkkk.", ".kkkkbbkkkk.", ".kkkkkkkkkk.", "............", "............", "............"],
  code: ["............", ".bbbbbbbbbb.", ".bkkkkkkkkb.", ".bkgkkkkkkb.", ".bkkgkkwwkb.", ".bkgkkkkkkb.", ".bkkkkkkkkb.", ".bbbbbbbbbb.", "....bbbb....", "...bbbbbb...", "............", "............"],
  shop: ["............", ".rwrwrwrwrw.", ".rwrwrwrwrw.", "..wwwwwwww..", "..wkkwwbbw..", "..wkkwwbbw..", "..wkkwwwww..", "..wwwwwwww..", "............", "............", "............", "............"],
  music: ["............", "....bbbbbb..", "....bwwwwb..", "....b....b..", "....b....b..", "....b....b..", "..bbb..bbb..", ".bbbb.bbbb..", "..bb...bb...", "............", "............", "............"],
};
const EMBNAME = { medic: "Santé", rings: "Mariage", clap: "Cinéma", house: "Maison", rocket: "Fusée", heart: "Cœur", star: "Étoile", book: "Livre", camera: "Photo", code: "Code", shop: "Boutique", music: "Musique" };
const EMBCOL = { w: "#ffffff", r: "#ff5a6e", k: "#3b3475", g: "#ffc857", p: "#ff7ab6", b: "#4aa8ff", n: "#46e6a8" };
const embKey = p => {
  if (p.logo === "initial") return null; if (p.logo && EMB[p.logo]) return p.logo;
  const s = (p.id + " " + p.name).toLowerCase();
  return /care|sant[eé]|m[eé]dic|health/.test(s) ? "medic" : /mariage|wedding|noces/.test(s) ? "rings" : /cin[eé]|film|movie/.test(s) ? "clap" : null;
};
const useSite = p => !!p.favicon && (p.logo === "site" || !EDITS[p.id]?.logo);   // le vrai logo du site, sauf choix contraire fait sur l'appareil
const SITEIMG = {};
const siteImg = p => { let im = SITEIMG[p.id]; if (!im || im.src !== p.favicon) { im = SITEIMG[p.id] = new Image(); im.src = p.favicon; } return im.complete && im.naturalWidth ? im : null; };
function emb(p, px = 24) {
  if (p.id !== "x" && useSite(p) || p.logo === "site" && p.favicon) return `<span class="emb embimg" style="width:${px}px;height:${px}px;border-radius:${Math.round(px * .24)}px"><img src="${p.favicon}" alt="" width="${px}" height="${px}" draggable="false"></span>`;
  const e = EMB[embKey(p)];
  if (!e) return `<svg class="emb" width="${px}" height="${px}" viewBox="0 0 12 12" aria-hidden="true"><rect width="12" height="12" rx="3" fill="${p.col}"/><text x="6" y="8.6" text-anchor="middle" font-family="'Press Start 2P',monospace" font-size="6.5" fill="#fff">${esc((p.name.trim()[0] || "?").toUpperCase())}</text></svg>`;
  let r = ""; e.forEach((row, y) => [...row].forEach((c, x) => { if (c !== ".") r += `<rect x="${x}" y="${y}" width="1" height="1" fill="${EMBCOL[c]}"/>`; }));
  return `<svg class="emb" width="${px}" height="${px}" viewBox="0 0 12 12" shape-rendering="crispEdges" aria-hidden="true"><rect width="12" height="12" rx="2" fill="${p.col}" fill-opacity=".28"/>${r}</svg>`;
}
function drawEmblem(p, x, y) {   // enseigne sur le toit (canvas, 14×14)
  R(x, y, 14, 14, "#1b1740"); R(x, y, 14, 1, p.col); R(x, y + 13, 14, 1, p.col); R(x, y, 1, 14, p.col); R(x + 13, y, 1, 14, p.col);
  if (useSite(p)) { const im = siteImg(p); if (im) { R(x + 1, y + 1, 12, 12, "#fff"); G.imageSmoothingEnabled = true; G.drawImage(im, x + 1, y + 1, 12, 12); G.imageSmoothingEnabled = false; return; } }
  const e = EMB[embKey(p)];
  if (!e) { G.font = '8px "Press Start 2P",monospace'; G.textBaseline = "top"; G.fillStyle = "#fff"; G.fillText((p.name.trim()[0] || "?").toUpperCase(), x + 3, y + 3); return; }
  e.forEach((row, j) => [...row].forEach((c, i) => { if (c !== ".") R(x + 1 + i, y + 1 + j, 1, 1, EMBCOL[c]); }));
}

/* ---------- données ---------- */
const lower = s => String(s || "").toLowerCase();
const zeros = n => Array(n).fill(0);
const NW = D.weeks;
const P = [...D.projects].sort((a, b) => (b.pushed || "").localeCompare(a.pushed || ""));
P.forEach(p => { p.repos.sort((a, b) => (b.pushed || "").localeCompare(a.pushed || "")); });
// modifications faites sur cet appareil (nom, logo, couleur…) : appliquées tout de suite, exportables dans la configuration
let EDITS = {}; try { EDITS = JSON.parse(lsGet("rph.edits", "{}")); } catch {}
const saveEdits = () => lsSet("rph.edits", JSON.stringify(EDITS));
function applyEdit(p) {
  if (!p.orig) p.orig = { name: p.name, color: p.color, logo: p.logo, logoUrl: p.logoUrl, description: p.description, deadline: p.deadline, renewals: p.renewals, usage: p.usage };
  Object.assign(p, p.orig); const e = EDITS[p.id];
  if (e) { if (e.name) p.name = e.name; if (e.color) p.color = e.color; if (e.logo) p.logo = e.logo; if (e.logoUrl !== undefined) p.logoUrl = e.logoUrl || undefined; if (e.description !== undefined) p.description = e.description; if ("deadline" in e) p.deadline = e.deadline || undefined; if (e.renewals) p.renewals = e.renewals; if (e.usage) p.usage = e.usage; }
}
// qui contribue : moi, équipe, externe ou agent IA
let LOCALTEAM = []; try { LOCALTEAM = JSON.parse(lsGet("rph.team", "[]")); } catch {}
const ME = new Set((D.me || []).map(lower));
const KIND = { me: "Moi", team: "Équipe", ext: "Externe", ia: "Agent IA" };
function kindOf(a, p) {
  if (a.bot) return "ia";
  const ks = [lower(a.login), lower(a.name)].filter(Boolean);
  if (ks.some(x => ME.has(x))) return "me";
  const team = new Set([...(D.team || []), ...(p.team || []), ...LOCALTEAM].map(lower));
  return ks.some(x => team.has(x)) ? "team" : "ext";
}
const sum = (arr, n, off = 0) => (arr || []).slice(Math.max(0, 84 - n - off), 84 - off).reduce((s, v) => s + v, 0);
function mergeAuthors(list) {
  const m = new Map();
  list.forEach(a => { const key = lower(a.login || a.name), e = m.get(key); if (!e) m.set(key, { ...a, days: [...(a.days || zeros(84))] }); else { e.n += a.n; if (a.last > e.last) e.last = a.last; if (!e.avatar && a.avatar) e.avatar = a.avatar; (a.days || []).forEach((v, i) => { e.days[i] += v; }); } });
  return [...m.values()].sort((x, y) => y.n - x.n);
}
// période des statistiques
let PERIOD = +lsGet("rph.period", "7"); if (![7, 30, 84].includes(PERIOD)) PERIOD = 7;
const PLABEL = { 7: "7 jours", 30: "30 jours", 84: "12 semaines" };
const cP = d => sum(d, PERIOD), cPrev = d => PERIOD * 2 <= 84 ? sum(d, PERIOD, PERIOD) : null;
function prep(p) {
  applyEdit(p);
  p.col = tune(p.color || "#8b6bff");
  const h = hex2hsl(p.col); p.roof = hsl2hex((h[0] + 22) % 360, h[1] * .8, .32);
  p.total = p.series.reduce((a, b) => a + b, 0);
  p.lvl = 1 + Math.floor(Math.sqrt(p.total));
  p.xp = p.pending ? 0 : (p.total - (p.lvl - 1) ** 2) / (p.lvl ** 2 - (p.lvl - 1) ** 2);
  p.ciFail = p.repos.filter(r => r.ci?.status === "failure").length;
  p.days = Array.from({ length: 84 }, (_, i) => p.repos.reduce((s, r) => s + ((r.days && r.days[i]) || 0), 0));
  p.authors = mergeAuthors(p.repos.flatMap(r => r.authors || [])).map(a => ({ ...a, kind: kindOf(a, p) }));
  p.door = hsl2hex((h[0] + 170) % 360, .5, .32); p.shut = hsl2hex((h[0] + 200) % 360, .6, .5); p.mail = hsl2hex((h[0] + 120) % 360, .65, .55); p.lampc = ["#ffe58a", "#ffb5d6", "#b8f0ff", "#d6ffb0"][hashStr(p.id) % 4];
  p.exts = p.authors.filter(a => a.kind === "ext");
  p.ud = p.usageData?.ok ? p.usageData : null;
  p.rel = p.repos.map(r => r.release).filter(Boolean).sort((a, b) => b.date.localeCompare(a.date))[0] || null;
  p.ciRun = p.repos.map(r => r.ci?.date).filter(Boolean).sort().at(-1) || null;
  p.ciOk = p.repos.some(r => r.ci) && p.ciFail === 0;
  p.pulls = p.repos.flatMap(r => (r.pulls || []).map(x => ({ ...x, repo: r.name, full: r.full }))).sort((a, b) => a.created.localeCompare(b.created));
  p.issuesL = p.repos.flatMap(r => (r.issuesList || []).map(x => ({ ...x, repo: r.name, full: r.full }))).sort((a, b) => b.updated.localeCompare(a.updated));
}
// projets ajoutés depuis la page, en attente du prochain rafraîchissement
let PENDING = []; try { PENDING = JSON.parse(lsGet("rph.pending", "[]")); } catch {}
PENDING = PENDING.filter(q => !P.some(p => p.id === q.id));
lsSet("rph.pending", JSON.stringify(PENDING));
const mkPending = q => ({ id: q.id, name: q.name, emoji: q.emoji, color: q.color, logo: q.logo, deadline: q.deadline, renewals: q.renewals, description: q.description || "", repos: [], wanted: q.repos, pending: true, status: "pending",
  series: zeros(NW), c7: 0, c30: 0, issues: 0, prs: 0, sites: [], sessions: [], pushed: null, created: null, links: [] });
PENDING.forEach(q => P.push(mkPending(q)));
P.forEach(prep);
const REAL = () => P.filter(p => !p.pending);
const SESS = () => REAL().flatMap(p => p.sessions.map(s => ({ ...s, p }))).sort((a, b) => b.date.localeCompare(a.date));
const gSeries = Array.from({ length: NW }, (_, i) => REAL().reduce((s, p) => s + p.series[i], 0));
const streak = (() => { let n = 0; for (let i = NW - 1; i >= 0 && gSeries[i] > 0; i--) n++; return n; })();
const nActive = REAL().filter(p => p.status === "active").length;
const trendPct = (a, b) => b ? Math.round((a - b) / b * 100) : (a ? 100 : 0);
const trendHTML = (a, b, inv) => { if (b == null) return ""; const t = trendPct(a, b); return t === 0 ? "" : `<span class="tr ${(t > 0) !== !!inv ? "up" : "down"}">${t > 0 ? "▲" : "▼"} ${Math.abs(t)}%</span>`; };
const HUBREPO = (() => { const m = location.hostname.match(/^([^.]+)\.github\.io$/), r = location.pathname.split("/")[1]; return m && r ? `${m[1]}/${r}` : "RomaneCano/project-hub"; })();
// conversation principale : choisie sur l'appareil > définie dans la configuration > la plus active > la plus récente
function mainOf(p) {
  const loc = lsGet("rph.main." + p.id, ""), url = loc || p.main || p.mainAuto || p.sessions[0]?.url; if (!url) return null;
  const s = p.sessions.find(x => x.url === url);
  return { url, title: s?.title, n: s?.n, src: loc ? "choisie sur cet appareil" : p.main ? "définie dans la configuration" : p.mainAuto === url ? "détectée : la plus active" : "la plus récente" };
}
const parseRepos = txt => {   // accepte liens, « owner/nom », commandes git clone, adresses SSH…
  const out = [], bad = [], seen = new Set();
  txt.split(/[\s,;"'<>()]+/).filter(Boolean).forEach(tok => {
    if (/^(git|clone|-.*|https?:|ssh:)$/i.test(tok)) return;
    const t = tok.replace(/^git@github\.com:/i, "").replace(/^(?:https?:\/\/)?(?:www\.)?github\.com\//i, "");
    const m = t.match(/^([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:[\/?#].*)?$/);
    if (m && !/^\.+$/.test(m[2])) { const f = m[1] + "/" + m[2]; if (!seen.has(f.toLowerCase())) { seen.add(f.toLowerCase()); out.push(f); } } else if (/github\.com|\//.test(tok)) bad.push(tok);
  });
  return { out, bad };
};

/* ---------- ambiance (heure du jour) ---------- */
const PHASES = ["auto", "dawn", "day", "dusk", "night"], PHN = { auto: "Auto (selon l'heure)", dawn: "Aube", day: "Jour", dusk: "Crépuscule", night: "Nuit" };
let PHASE = lsGet("rph.phase", "auto"); if (!PHASES.includes(PHASE)) PHASE = "auto";
const curPhase = () => { if (PHASE !== "auto") return PHASE; const h = new Date().getHours(); return h >= 6 && h < 9 ? "dawn" : h >= 9 && h < 18 ? "day" : h >= 18 && h < 21 ? "dusk" : "night"; };
/* ---------- saisons : les couleurs du village suivent la date ---------- */
let DETAIL = lsGet("rph.detail", "0") === "1";   // « simple » par défaut : l'essentiel seulement
const SEASONS = ["auto", "spring", "summer", "autumn", "winter"], SEAN = { auto: "Auto (selon la date)", spring: "Printemps", summer: "Été", autumn: "Automne", winter: "Hiver" }, SEAI = { spring: "🌸", summer: "☀️", autumn: "🍂", winter: "❄️" };
let SEASON = lsGet("rph.season", "auto"); if (!SEASONS.includes(SEASON)) SEASON = "auto";
const curSeason = () => { if (SEASON !== "auto") return SEASON; const d = new Date(), v = (d.getMonth() + 1) * 100 + d.getDate(); return v >= 321 && v < 621 ? "spring" : v >= 621 && v < 923 ? "summer" : v >= 923 && v < 1221 ? "autumn" : "winter"; };
function seasonBtn() { const b = $("#btnSeason"); if (!b) return; b.textContent = SEAI[curSeason()]; b.title = b.ariaLabel = "Saison du village : " + SEAN[SEASON === "auto" ? curSeason() : SEASON] + (SEASON === "auto" ? " (selon la date)" : ""); }
const PAL = {
  day: { sky: ["#2f86f0", "#5cb6ff", "#a6e3ff", "#eafcff"], hill: ["#6cc58a", "#57b273", "#9ad3c2"], grass: "#5ec45c", tuft: "#49a94b", trunk: "#6b4a2b", path: "#e8d4a0", water: "#58b8ff", cloud: "#ffffff", glass: "#7fb2d9", lit: false, dark: 0 },
  dawn: { sky: ["#5b4fc4", "#c46fd0", "#ff9fb6", "#ffd9a8"], hill: ["#78b38d", "#66a07b", "#b9a4d9"], grass: "#69b55f", tuft: "#52a050", trunk: "#6b4a2b", path: "#e6caa0", water: "#79b9e8", cloud: "#ffd6e0", glass: "#f3b9b0", lit: false, dark: .06 },
  dusk: { sky: ["#2a1f66", "#8f3f9e", "#e0587f", "#ffa36b"], hill: ["#3d6a78", "#335c68", "#6a4f9a"], grass: "#3d8c5a", tuft: "#2f7649", trunk: "#4d3822", path: "#c2a77d", water: "#5a86c9", cloud: "#e59ab8", glass: "#ffcf7a", lit: true, dark: .3 },
  night: { sky: ["#050722", "#0f1a52", "#25358a", "#4a4aa0"], hill: ["#16355f", "#112d4f", "#1b2a6a"], grass: "#1b5a44", tuft: "#144a38", trunk: "#3a2a1c", path: "#82745a", water: "#2d68ab", cloud: "#34437f", glass: "#ffe58a", lit: true, stars: true, dark: .5 },
};
const TREEC = { green: ["#42b86b", "#2f9e57", "#237a45"], lime: ["#8fd45a", "#6bbf3f", "#4a9a2c"], pine: ["#2d8a5a", "#1f7049", "#155538"], cherry: ["#ffc2dc", "#ff8fbf", "#d95f9a"], orange: ["#ffb347", "#f08a24", "#c1581a"], red: ["#ff7a6b", "#d9473a", "#a62f29"], yellow: ["#ffe066", "#f2c230", "#c99a1b"], snowpine: ["#3d8a68", "#2a6f50", "#1c523b"], bare: ["#6b4a2b", "#6b4a2b", "#4a321c"] };
const SEAS = {
  spring: { grass: ["#9be66f", .3], hill: ["#8fe0a8", .3], flower: ["#ff7aa8", "#ffe066", "#ffffff", "#c084fc", "#ff9f6b", "#7ab8ff"], trees: ["green", "cherry", "lime", "pine"], kinds: ["round", "round", "round", "pine"], amb: "petal" },
  summer: { grass: null, hill: null, flower: ["#ff7aa8", "#ffd34a", "#ffffff", "#b57bff", "#ff7a45", "#5cb6ff"], trees: ["green", "lime", "green", "pine"], kinds: ["round", "round", "round", "pine"], amb: null },
  autumn: { grass: ["#c9b04a", .45], hill: ["#d49a45", .45], flower: ["#ff9f43", "#ffd34a", "#e0562a", "#e8c07a", "#b5651d", "#ffb7a0"], trees: ["orange", "red", "yellow", "pine"], kinds: ["round", "round", "round", "pine"], amb: "leaf" },
  winter: { grass: ["#f2f7fb", .75], hill: ["#e6eef6", .6], flower: ["#ffffff", "#bfe3ff", "#e8d8ff", "#ffe9a8", "#ffd6e0", "#cfe9ff"], trees: ["snowpine", "bare", "snowpine", "snowpine"], kinds: ["pine", "bare", "pine", "pine"], snow: true, amb: "snow" },
};
const toRGB = c => c[0] === "#" ? [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)] : c.match(/\d+/g).slice(0, 3).map(Number);
const mix = (a, b, t) => { const A = toRGB(a), B = toRGB(b); return `rgb(${[0, 1, 2].map(i => Math.round(A[i] * (1 - t) + B[i] * t)).join(",")})`; };
const dk = (c, d) => d ? mix(c, "#000000", d) : c;
const PALC = {};
function palFor(ph) {
  const sea = curSeason(), key = ph + sea; if (PALC[key]) return PALC[key];
  const pal = PAL[ph], S = SEAS[sea], d = pal.dark, tint = (c, t, k = 1) => t ? mix(c, dk(t[0], d), Math.min(1, t[1] * k)) : c, out = { ...pal };
  out.grass = tint(pal.grass, S.grass); out.tuft = tint(pal.tuft, S.grass, .8); out.hill = pal.hill.map((c, i) => tint(c, S.hill, i === 2 ? .7 : 1));
  out.flower = S.flower.map(c => dk(c, d * .5)); out.path = sea === "winter" ? mix(pal.path, "#ffffff", .3) : pal.path; out.water = sea === "winter" ? mix(pal.water, "#cfe9ff", .55) : pal.water;
  out.tv = S.trees.map(n => TREEC[n].map(c => dk(c, d))); out.tk = S.kinds; out.snow = !!S.snow; out.amb = S.amb || null; out.season = sea;
  return PALC[key] = out;
}

/* ---------- barre du haut ---------- */
$("#brand").innerHTML = `${LOGO}<span class="bt"><b>Romy's</b><i>Projects Hub</i></span>`;
const PHICON = { auto: "clock", dawn: "sun", day: "sun", dusk: "moon", night: "moon" };
let THEME = lsGet("rph.theme", "auto");
function applyTheme() { if (THEME === "auto") document.documentElement.removeAttribute("data-theme"); else document.documentElement.setAttribute("data-theme", THEME); }
applyTheme();
$("#tools").innerHTML = `
  <button class="tb primary" id="btnConvs" title="Conversations principales de chaque projet">${ic("chat")}<span>Conversations</span></button>
  <button class="tb" id="btnInbox" title="Demandes en attente : propositions et tâches">${ic("pr")}<span>Demandes</span><i class="badge2" id="inboxN" hidden></i></button>
  <button class="tb" id="btnAdd">${ic("plus")}<span>Projet</span></button>
  <button class="tb ico" id="btnSearch" aria-label="Rechercher (Ctrl+K)" title="Rechercher (Ctrl+K)">${ic("search")}</button>
  <button class="tb" id="btnHub" title="Modifier ce hub avec Claude">${ic("spark")}<span>Modifier le hub</span></button>
  <button class="tb ico" id="btnSettings" aria-label="Réglages" title="Réglages : affichage, heure, saison, thème, déconnexion">${ic("gear")}</button>
  <button class="tb ico" id="btnHelp" aria-label="Aide et tutoriel" title="Aide et tutoriel">${ic("help")}</button>`;
$("#per").innerHTML = `<span class="pl">Période</span>` + [[7, "7 j"], [30, "30 j"], [84, "12 sem."]].map(([n, l]) => `<button data-p="${n}" aria-pressed="${n === PERIOD}" title="Statistiques sur ${PLABEL[n]}">${l}</button>`).join("");
function phaseBtn() { const b = $("#btnPhase"); if (!b) return; b.innerHTML = ic(PHICON[PHASE === "auto" ? curPhase() : PHASE]); b.title = b.ariaLabel = "Ambiance du village : " + PHN[PHASE]; }
phaseBtn(); seasonBtn();
$("#helpfab").innerHTML = `<button class="tb" id="btnGuide">${ic("help")}<span>Comment lire le village ?</span></button><button class="tb" id="btnWalk" aria-pressed="false" title="Marcher dans le village">🚶<span>Me balader</span></button><button class="tb" id="btnDetail" aria-pressed="false" title="Basculer entre l'affichage simple et détaillé"><span></span></button>`;

/* ---------- HUD ---------- */
function chip(icon, col, val, label, extra = "", title = "", act = "") { const tag = act ? "button" : "div"; return `<${tag} class="chip" data-k="${icon}" ${act ? `data-act="${act}"` : ""} style="--a:${col}" title="${esc(title)}"><div class="ibub">${ic(icon)}</div><div><b>${val}${extra}</b><small>${label}</small></div></${tag}>`; }
const gDays = () => Array.from({ length: 84 }, (_, i) => REAL().reduce((s, p) => s + p.days[i], 0));
function extHumans() { const m = new Map(); REAL().forEach(p => p.exts.forEach(a => { const k = lower(a.login || a.name), e = m.get(k); if (!e) m.set(k, { ...a, projects: [p.name], c: sum(a.days, PERIOD) }); else { e.projects.push(p.name); e.c += sum(a.days, PERIOD); } })); return [...m.values()]; }
function renderHud() {
  const gd = gDays(), cur = cP(gd), prv = cPrev(gd), prs = REAL().reduce((s, p) => s + p.prs, 0), A = alerts(), al = A.length, UU = REAL().map(usageOf).filter(Boolean), uConn = UU.length, uAct = UU.some(u => u.a7 != null) ? UU.reduce((s, u) => s + (u.a7 || 0), 0) : null, uEv = UU.reduce((s, u) => s + u.evP, 0);
  $("#hud").innerHTML = chip("commit", "var(--gold)", cur, `commits sur ${PLABEL[PERIOD]}`, trendHTML(cur, prv), "Sauvegardes de code sur la période choisie, comparées à la période précédente")
    + chip("pulse", "var(--mint)", `${nActive}<small style="display:inline;font-size:13px">/${REAL().length}</small>`, "projets actifs", "", "Projets modifiés ces 7 derniers jours")
    + chip("pr", "var(--coral)", prs, "demandes à traiter", "", "Propositions de modifications (pull requests) en attente. Cliquez pour répondre.", "inbox")
    + chip("alert", al ? (A[0].sev === "high" ? "var(--bad)" : "var(--warn)") : "var(--mint)", al, al ? "à surveiller" : "rien à signaler", "", "Tests en échec, site injoignable, propositions qui traînent, échéances, usage…", "alerts")
    + (uConn ? chip("users", "var(--mint)", uConn ? (uAct != null ? uAct : fmtN(uEv)) : "—", uConn ? (uAct != null ? "utilisateurs actifs (7 j)" : `événements mesurés (${PLABEL[PERIOD]})`) : "usage non connecté", "", "Qui utilise vos sites : utilisateurs actifs et données saisies. Cliquez pour le détail.", "usage") : "")
    + chip("flame", "var(--violet)", streak, "semaines d'affilée", "", "Semaines consécutives avec au moins un commit");
  if (!DETAIL) $$("#hud .chip").forEach(c => { if (!["commit", "pr", "alert"].includes(c.dataset.k)) c.remove(); });
  const n = $("#inboxN"); n.textContent = prs; n.hidden = !prs;
  $$("#hud [data-act]").forEach(b => b.onclick = () => b.dataset.act === "inbox" ? openInbox() : b.dataset.act === "alerts" ? (alerts().length === 1 ? goAlert(alerts()[0]) : openAlerts()) : openUsage());
}

/* ===================== VILLAGE ===================== */
const stage = $("#stage"), cv = $("#cv"), ctx = cv.getContext("2d"), tip = $("#tip");
let G = ctx, k = 3, cols = 1, rows = 1, PW = 170, PH = 140, LW = 0, LH = 0, hz = 70, plots = [], chars = [], T = REDUCE ? 999 : 0;
let SEL = null;
const R = (x, y, w, h, c) => { G.fillStyle = c; G.fillRect(Math.round(x), Math.round(y), w, h); };
const FAKEREPO = { name: "chantier", ci: null, sessions: [], pushed: new Date().toISOString(), full: "chantier" };

const HAIR = ["#2b1d12", "#6b3f1d", "#d6a73a", "#c8431f", "#222", "#8b8b8b", "#ff7ab6", "#4aa8ff", "#9b5de5", "#2fbf8f"], ACC = ["#ffc857", "#ff7a9c", "#46e6a8", "#4aa8ff", "#b57bff", "#ff9f43"];
function layout() {
  const W = stage.clientWidth, H = stage.clientHeight, n = P.length;
  const kk = W < 560 ? 2 : (W > 1700 && H > 1000 ? 4 : 3), vis = W < 560 ? 1 : W < 1000 ? 2 : 3, hzMin = Math.ceil(44 + 116 / kk);
  k = kk; rows = 1; cols = n; PW = Math.max(150, Math.floor(W / kk / Math.min(n, vis))); PH = Math.max(Math.floor(H / kk), hzMin + 64);
  LW = PW * cols; LH = PH * rows; hz = Math.max(Math.round(PH * .44), hzMin);
  cv.width = LW * k; cv.height = LH * k; cv.style.width = cv.width + "px"; cv.style.height = cv.height + "px";
  plots = P.map((p, i) => {
    const rnd = mulberry(hashStr(p.id + "x")), hw = 40 + Math.min(p.repos.length || 3, 13) * 2, cx = Math.round(PW / 2), hy = hz + 14;
    const trees = [], tufts = [];
    const nT = Math.max(DETAIL ? 3 : 2, Math.round(PW * (PH - hz) / (DETAIL ? 2600 : 6000)));
    for (let j = 0, g = 0; j < nT && g < 90; g++) { const x = 8 + rnd() * (PW - 16), y = hz + 26 + rnd() * (PH - hz - 34); if (Math.abs(x - cx) < hw / 2 + 16 && y < hy + 36) continue; if (Math.abs(x - cx) < 9) continue; trees.push({ x: Math.round(x), y: Math.round(y), s: rnd() < .3 ? 1 : 0, v: Math.floor(rnd() * 4) }); j++; }
    for (let j = 0; j < Math.round(PW * (PH - hz) / (DETAIL ? 150 : 420)); j++) tufts.push({ x: rnd() * PW, y: hz + 4 + rnd() * (PH - hz - 6), f: rnd() < (DETAIL ? .22 : .05) ? Math.floor(rnd() * 6) : -1 });
    let pond = null; if (false && rnd() < .65) { const sx = rnd() < .5 ? -1 : 1; pond = { x: Math.max(26, Math.min(PW - 26, Math.round(cx + sx * (hw / 2 + 34 + rnd() * 8)))), y: Math.round(hy + 46 + rnd() * 18) }; }
    return { p, i, ox: (i % cols) * PW, oy: Math.floor(i / cols) * PH, hw, cx, hx: cx - Math.round(hw / 2), hy, trees, tufts, pond, born: i * 10, flies: Array.from({ length: 7 }, () => ({ x: rnd() * PW, y: hy + rnd() * (PH - hy), p: rnd() * 6 })) };
  });
  chars = [];
  P.forEach((p, pi) => {
    const list = p.pending ? [FAKEREPO] : (DETAIL ? p.repos : p.repos.slice(0, 5));
    list.forEach((r, ri) => {
      const rnd = mulberry(hashStr(r.full || r.name)), age = ageDays(r.pushed);
      chars.push({ p, pi, r, rnd, mode: age < 2 ? "work" : age < 14 ? "stroll" : "sleep", x: 14 + rnd() * (PW - 28), y: hy0() + rnd() * (PH - hy0() - 10), tx: 14 + rnd() * (PW - 28), ty: hy0() + rnd() * (PH - hy0() - 10),
        skin: ["#f5c9a0", "#e0a97a", "#b9784a", "#8a5a3a"][Math.floor(rnd() * 4)], hair: HAIR[Math.floor(rnd() * HAIR.length)],
        tone: [-0.2, 0.15, 0, 0.3][ri % 4], pause: rnd() * 30, f: Math.floor(rnd() * 20), dir: 1, moving: false, hop: 0 });
    });
    (DETAIL ? (p.exts || []).slice(0, 1) : []).forEach(a => {
      const rnd = mulberry(hashStr("v" + (a.login || a.name))), age = ageDays(a.last);
      chars.push({ p, pi, r: { name: a.name || a.login, ci: null, sessions: [], pushed: a.last, full: "v:" + (a.login || a.name) }, vis: a, rnd, mode: age < 2 ? "work" : "stroll", x: 14 + rnd() * (PW - 28), y: hy0() + rnd() * (PH - hy0() - 10), tx: 14 + rnd() * (PW - 28), ty: hy0() + rnd() * (PH - hy0() - 10),
        skin: ["#f5c9a0", "#e0a97a", "#b9784a", "#8a5a3a"][Math.floor(rnd() * 4)], hair: ["#2b1d12", "#6b3f1d", "#d6a73a", "#222"][Math.floor(rnd() * 4)], tone: 0, pause: rnd() * 30, f: Math.floor(rnd() * 20), dir: 1, moving: false, hop: 0 });
    });
    const us = usageOf(p), nU = DETAIL && us && us.st !== "none" && us.st !== "na" ? Math.min(3, us.crowd) : 0;
    for (let ui = 0; ui < nU; ui++) {   // utilisateurs du site, d'après la base de l'application
      const rnd = mulberry(hashStr("u" + p.id + ui));
      chars.push({ p, pi, r: { name: "Utilisateur", ci: null, sessions: [], pushed: null, full: "u:" + p.id + ui }, usr: true, rnd, mode: "stroll", x: 14 + rnd() * (PW - 28), y: hy0() + rnd() * (PH - hy0() - 10), tx: 14 + rnd() * (PW - 28), ty: hy0() + rnd() * (PH - hy0() - 10),
        skin: ["#f5c9a0", "#e0a97a", "#b9784a", "#8a5a3a"][Math.floor(rnd() * 4)], hair: ["#8b8b8b", "#c9c9c9", "#6b3f1d"][Math.floor(rnd() * 3)], tone: 0, pause: rnd() * 30, f: Math.floor(rnd() * 20), dir: 1, moving: false, hop: 0 });
    }
  });
  buildPlates(); if ($("#navL")) updateNav();
}
const hy0 = () => hz + 14 + 24;

function buildPlates() {
  $("#plates").innerHTML = plots.map(pl => {
    const p = pl.p, left = (pl.ox + pl.cx) * k, top = (pl.oy + pl.hy - 58) * k, m = mainOf(p), nx = p.exts.length, us = usageOf(p), dl = p.deadline?.date ? daysTo(p.deadline.date) : null;
    return `<div class="plw" style="left:${left}px;top:${top}px;animation-delay:${REDUCE ? 0 : 350 + pl.i * 160}ms">
      ${p.prs > 0 ? `<button class="plmini plreq" data-req="${esc(p.id)}" title="${p.prs} proposition(s) en attente : cliquer pour répondre" aria-label="Répondre aux ${p.prs} demandes de ${esc(p.name)}">${ic("pr")}<b>${p.prs}</b></button>` : ""}
      <button class="plate${SEL && SEL.p === p && !SEL.r ? " sel" : ""}" data-id="${esc(p.id)}" style="--c:${p.col};max-width:${PW * k * .94}px" aria-label="Projet ${esc(p.name)}, niveau ${p.lvl}">
        ${p.news ? '<span class="nw" title="Nouveautés depuis votre dernière visite">NEW</span>' : ""}
        <span class="hrow"><span class="st s-${p.status}" title="${STATUS[p.status]} · dernière activité ${rel(p.pushed)}"></span>${emb(p, 20)}<span class="nm">${esc(p.name)}</span>${!DETAIL ? "" : `<span class="hlv" title="Niveau ${p.lvl} : 1 + racine carrée du nombre de commits des 12 dernières semaines">NIV ${p.lvl}</span>`}</span>
        ${p.pending ? '<span class="pend">EN CONSTRUCTION</span>' : true ? "" : `<i class="xp" title="Progression vers le niveau ${p.lvl + 1}"><b style="width:${Math.round(p.xp * 100)}%"></b></i>`}
        ${DETAIL && us ? `<span class="ut" style="--uc:${UST[us.st][1]}" title="Usage du site mesuré dans la base de l'application">● ${UST[us.st][0]}${us.a7 != null ? ` · ${us.a7} actifs` : ""}</span>` : ""}
        ${dl != null && dl <= (DETAIL ? 60 : 14) ? `<span class="hdl ${dl <= 7 ? "hot" : ""}" title="${esc(p.deadline.label || "Échéance")}">${esc(p.deadline.label || "Échéance")} · ${dueTxt(dl)}</span>` : ""}
        ${false && nx ? `<span class="xt" title="Personnes extérieures à l'équipe qui ont écrit du code">👥 ${nx} contributeur${nx > 1 ? "s" : ""} externe${nx > 1 ? "s" : ""}</span>` : ""}</button>
      ${m ? `<a class="plmini plchat" ${ext(m.url)} title="Conversation principale de ${esc(p.name)}" aria-label="Ouvrir la conversation principale de ${esc(p.name)}">${ic("chat")}</a>` : ""}</div>`;
  }).join("");
  $("#plates").insertAdjacentHTML("beforeend", plots.filter(pl => !pl.p.pending).map(pl => `<button class="mbx" data-req="${esc(pl.p.id)}" style="left:${(pl.ox + pl.hx - 23) * k}px;top:${(pl.oy + pl.hy - 8) * k}px;width:${13 * k}px;height:${22 * k}px" title="Boîte aux lettres de ${esc(pl.p.name)} : ${pl.p.prs} proposition(s), ${pl.p.issues} tâche(s). Cliquez pour répondre." aria-label="Ouvrir la boîte aux lettres de ${esc(pl.p.name)}">${pl.p.prs ? `<b>${pl.p.prs}</b>` : ""}</button>`).join(""));
  $$(".plate").forEach(b => b.onclick = () => select(P.find(p => p.id === b.dataset.id), null));
  $$(".plreq, .mbx").forEach(b => b.onclick = () => openInbox(b.dataset.req, "pr"));
}

/* --- dessin --- */
const AMBC = { leaf: ["#ff9f43", "#e0562a", "#ffd34a", "#c1581a"], petal: ["#ffb7d5", "#ffffff", "#ff8fbf"], snow: ["#ffffff", "#e8f4ff"] };
function drawAmb(pal) {   // feuilles, pétales ou neige selon la saison
  if (true) return; const a = pal.amb, n = Math.round(LW / (DETAIL ? 6 : 20)), cols = AMBC[a], sp = a === "snow" ? .35 : a === "petal" ? .3 : .45; ctx.globalAlpha = .85;
  for (let i = 0; i < n; i++) { const x = (i * 97.3 + Math.sin(T / 28 + i) * (a === "snow" ? 4 : 10) + LW) % LW, y = (T * sp + i * 53.7) % LH; R(x, y, a === "snow" ? 1 : 2, a === "snow" ? 1 : 2, cols[i % cols.length]); }
  ctx.globalAlpha = 1;
}
function band(r, pal, ph) {
  const oy = r * PH;
  for (let y = 0; y < hz; y += 4) { const f = y / hz, n = pal.sky.length - 1, q = Math.min(n - 1, Math.floor(f * n)); R(0, oy + y, LW, 4, lerp(pal.sky[q], pal.sky[q + 1], f * n - q)); }
  if (pal.stars) for (let i = 0; i < LW / 5; i++) { const x = (i * 97 + r * 31) % LW, y = (i * 53 + r * 17) % (hz - 24); if ((Math.floor(T / 6) + i) % 9) R(x, oy + y, 1, 1, "#fff"); }
  const sx = ph === "night" ? LW * .84 : ph === "dawn" ? LW * .14 : ph === "dusk" ? LW * .86 : LW * .8, sy = ph === "day" ? 16 : ph === "night" ? 14 : hz - 30;
  DYN.push({ x: sx + 6, y: oy + sy + 6, r: 10, tipHtml: hotTip(ph === "night" ? "🌙 Lune" : "☀️ Soleil", `l'heure du village suit celle de votre appareil (ambiance : ${PHN[PHASE]}). Cliquez pour dire bonjour et changer d'ambiance.`), act: m => { egg("sun", "☀️ Coucou !", m); PHASE = PHASES[(PHASES.indexOf(PHASE) + 1) % PHASES.length]; lsSet("rph.phase", PHASE); phaseBtn(); } });
  if (ph === "night") { R(sx, oy + sy, 12, 12, "#fdf3c4"); R(sx + 4, oy + sy, 8, 12, pal.sky[1]); } else { R(sx - 2, oy + sy - 2, 16, 16, ph === "day" ? "rgba(255,230,120,.3)" : "rgba(255,150,100,.35)"); R(sx, oy + sy, 12, 12, ph === "day" ? "#ffe27a" : "#ff9a52"); }
  for (let i = 0; i < Math.max(2, Math.round(LW / 130)); i++) { const x = ((T * .1 + i * 140 + r * 40) % (LW + 60)) - 30, y = oy + 12 + (i * 17) % 30; ctx.globalAlpha = pal.lit && ph === "night" ? .5 : .92; R(x, y, 24, 5, pal.cloud); R(x + 4, y - 3, 14, 4, pal.cloud); ctx.globalAlpha = 1; }
  if (false) for (let i = 0; i < 3; i++) { const x = ((T * .35 + i * 90 + r * 20) % (LW + 30)) - 15, y = oy + 16 + i * 9 + Math.sin(T / 9 + i) * 2, fl = Math.floor(T / 5) % 2; R(x, y, 2, 1, "#2a2f45"); R(x + 2, y + (fl ? -1 : 1), 2, 1, "#2a2f45"); R(x + 4, y, 2, 1, "#2a2f45"); DYN.push({ x: x + 3, y, r: 6, tipHtml: hotTip("Oiseau", "il survole le village. Qui sait ce qu'il pense ?"), act: m => { spawn("feather", x + 3, y, 6); egg("bird", "🐦 Piou !", m); } }); }
  for (let x = 0; x < LW; x += 2) { const c = 19 + 8 * Math.sin(x / 41 + r * 2) + 3 * Math.sin(x / 13); R(x, oy + hz - c, 2, c + 2, pal.hill[2]); }
  for (let x = 0; x < LW; x += 2) { const a = 11 + 6 * Math.sin(x / 23 + r) + 4 * Math.sin(x / 9); R(x, oy + hz - a, 2, a + 2, pal.hill[0]); const b = 5 + 4 * Math.sin(x / 15 + 2 + r); R(x, oy + hz - b, 2, b + 1, pal.hill[1]); }
  R(0, oy + hz, LW, PH - hz, pal.grass); R(0, oy + PH - 1, LW, 1, "rgba(0,0,0,.18)");
}
function tree(x, y, s, pal, v = 0) {
  const q = v % 4, [c1, c2, c3] = pal.tv[q], kind = pal.tk[q];
  R(x - 4, y, 9, 2, "rgba(0,0,0,.2)"); R(x - 1, y - 6, 3, 6, pal.trunk);
  if (kind === "pine") { [[-26, 2], [-23, 4], [-20, 6], [-17, 8], [-14, 10], [-11, 12], [-8, 8]].forEach(([dy, w], j) => { R(x - w / 2, y + dy, w, 3, j % 2 ? c2 : c1); R(x + w / 2 - 2, y + dy, 2, 3, c3); if (pal.snow) R(x - w / 2, y + dy, w, 1, "#fff"); }); return; }
  if (kind === "bare") { R(x - 1, y - 16, 3, 10, pal.trunk); [[-7, -14, 4], [3, -15, 4], [-4, -19, 3], [2, -19, 3]].forEach(([dx, dy, w]) => R(x + dx, y + dy, w, 1, pal.trunk)); if (pal.snow) { R(x - 8, y - 15, 4, 1, "#fff"); R(x + 3, y - 16, 4, 1, "#fff"); R(x - 4, y - 20, 3, 1, "#fff"); } return; }
  const rows = s ? [[-18, 8], [-15, 12], [-12, 14], [-9, 12], [-6, 8]] : [[-15, 6], [-12, 10], [-9, 12], [-6, 8]];
  rows.forEach(([dy, w], i) => { R(x - w / 2, y + dy, w, 3, i % 3 === 0 ? c1 : c2); R(x - w / 2, y + dy, 2, 3, c1); R(x + w / 2 - 2, y + dy, 2, 3, c3); });
  if (pal.snow) R(x - rows[0][1] / 2, y + rows[0][0], rows[0][1], 1, "#fff");
}
function lamp(x, y, lit, lc = "#ffe58a") { R(x, y - 14, 1, 14, "#2b2b3a"); R(x - 2, y - 17, 5, 3, "#2b2b3a"); R(x - 1, y - 16, 3, 2, lit ? lc : "#9aa"); if (lit) { ctx.globalAlpha = .18; R(x - 9, y - 24, 19, 20, lc); ctx.globalAlpha = 1; } }
function drawHouse(pl, pal, ph) {
  const p = pl.p, { hw, cx, hx, hy, ox, oy } = pl, X = x => ox + x, Y = y => oy + y;
  const f = Math.max(0, Math.min(1, (T - pl.born) / 36)), age = ageDays(p.pushed), busy = age < 2, lit = pal.lit || busy;
  R(X(hx) + 3, Y(hy), hw, 3, "rgba(0,0,0,.22)");
  if (p.pending) { drawSite(pl, f); return; }
  ctx.save(); ctx.beginPath(); ctx.rect(X(hx) - 22, Y(hy) + 3 - 70 * f, hw + 44, 70 * f); ctx.clip();
  if (busy) for (let j = 0, nj = Math.min(6, 2 + Math.floor(sum(p.days, 2) / 10)); j < nj; j++) { const o = (T * .5 + j * 8) % 30; ctx.globalAlpha = 1 - o / 30; R(X(hx + hw - 14) + Math.sin((o + j) / 3) * 2, Y(hy - 54) - o, 3 + o / 8, 3 + o / 8, pal.lit ? "#aab" : "#fff"); ctx.globalAlpha = 1; }
  R(X(hx + hw - 16), Y(hy - 54), 6, 18, shade(p.roof, -.35));
  R(X(hx), Y(hy - 38), hw, 38, p.col); R(X(hx + hw - 5), Y(hy - 38), 5, 38, shade(p.col, -.24)); R(X(hx), Y(hy - 38), hw, 2, shade(p.col, .28)); R(X(hx), Y(hy - 3), hw, 3, shade(p.col, -.32));
  for (let j = 0; j < 16; j++) { const half = Math.round((j + 1) / 16 * (hw / 2 + 5)); R(X(cx - half), Y(hy - 54 + j), half * 2, 1, j % 4 === 3 ? shade(p.roof, -.2) : p.roof); R(X(cx - half), Y(hy - 54 + j), 1, 1, shade(p.roof, .25)); }
  drawEmblem(p, X(cx - 7), Y(hy - 51));
  R(X(cx - 5), Y(hy - 17), 10, 17, p.door); R(X(cx - 4), Y(hy - 18), 8, 1, p.door); R(X(cx - 3), Y(hy - 14), 6, 5, shade(p.door, .18)); R(X(cx + 2), Y(hy - 9), 1, 1, "#ffd34a"); R(X(cx - 7), Y(hy - 1), 14, 2, "#9a8a6a");
  [hx + 6, hx + hw - 16].forEach(wx => { R(X(wx), Y(hy - 30), 10, 9, "#3a2c20"); R(X(wx + 1), Y(hy - 29), 8, 7, lit ? "#ffe58a" : pal.glass); R(X(wx + 4), Y(hy - 29), 1, 7, "#3a2c20"); if (lit && pal.lit) { ctx.globalAlpha = .16; R(X(wx - 3), Y(hy - 33), 16, 15, "#ffe58a"); ctx.globalAlpha = 1; } });
  if (false) [hx + 6, hx + hw - 16].forEach((wx, wi) => {   // volets colorés et jardinières fleuries
    R(X(wx - 2), Y(hy - 30), 2, 9, p.shut); R(X(wx + 10), Y(hy - 30), 2, 9, p.shut);
    R(X(wx - 1), Y(hy - 21), 12, 2, shade(p.door, -.1)); for (let j = 0; j < 4; j++) R(X(wx) + j * 3, Y(hy - 23), 2, 2, pal.flower[(hashStr(p.id) + j + wi * 2) % 6]);
  });
  if (false && age < 7) {   // guirlande : projet actif cette semaine
    for (let j = 0; j <= 12; j++) { const gx = hx - 1 + j * ((hw + 2) / 12), gy = hy - 37 + Math.sin(j / 12 * Math.PI) * 5 + Math.sin(T / 9 + j) * .6; R(X(gx), Y(gy), 1, 1, "#e8e0f0"); R(X(gx) - 1, Y(gy) + 1, 3, 2, RAINBOW[j % 6]); R(X(gx), Y(gy) + 3, 1, 1, RAINBOW[j % 6]); }
  }
  ctx.restore();
  if (ageDays(p.pushed) > 30) {   // projet endormi : volets fermés et toiles d'araignée
    [hx + 6, hx + hw - 16].forEach(wx => { R(X(wx), Y(hy - 30), 10, 9, "#5a3a22"); for (let j = 0; j < 3; j++) R(X(wx), Y(hy - 29 + j * 3), 10, 1, "#3a2c20"); });
    ctx.globalAlpha = .55; for (let j = 0; j < 7; j++) { R(X(hx + 1) + j, Y(hy - 37) + j, 1, 1, "#fff"); R(X(hx + hw - 2) - j, Y(hy - 37) + j, 1, 1, "#fff"); } ctx.globalAlpha = 1;
  }
  // drapeau d'état
  const fc = { active: "#2fd37a", recent: "#f0a823", dormant: "#8d8ab8", paused: "#8d8ab8" }[p.status] || "#8d8ab8", wv = Math.round(Math.sin(T * .2 * (1 + Math.min(3, sum(p.days, 7) / 60))));
  R(X(hx - 14), Y(hy - 32), 2, 32, "#6b5a45"); R(X(hx - 12), Y(hy - 31), 12, 7, fc); R(X(hx) - 0 + wv - 2, Y(hy - 30), 2, 5, fc);
  // boîte aux lettres (PR) et colis (issues)
  const mx = X(hx - 24), my = Y(hy + 14); R(mx, my - 8, 2, 8, "#6b5a45"); R(mx - 3, my - 13, 8, 5, p.mail); R(mx - 3, my - 13, 8, 1, shade(p.mail, .35));
  if (p.prs > 0) { R(mx + 5, my - 17, 2, 7, "#ff4d6a"); R(mx + 5, my - 17, 4, 2, "#ff4d6a"); }
  if (false && p.prs >= 10) { R(mx - 2, my - 16, 3, 3, "#fff"); R(mx + 1, my - 17, 3, 3, "#ffe9a8"); R(mx - 1, my - 18, 3, 2, "#fff"); }
  const nc = 0; for (let j = 0; j < nc; j++) { const bx = X(hx + hw + 6) + (j % 3) * 7, by = Y(hy + 3) - Math.floor(j / 3) * 6; R(bx, by - 6, 6, 6, "#b9824a"); R(bx, by - 6, 6, 1, "#d9a366"); R(bx + 2, by - 6, 1, 6, "#8a5a2c"); }
  if (p.ciFail) { ctx.globalAlpha = .95; R(X(cx - 12), Y(hy - 70), 24, 6, "#6b7391"); R(X(cx - 8), Y(hy - 73), 16, 4, "#6b7391"); ctx.globalAlpha = 1; for (let j = 0; j < 6; j++) R(X(cx - 10 + j * 4), Y(hy - 63) + ((T + j * 3) % 10), 1, 3, "#7fb2ff"); }
  if (SEL && SEL.p === p && !SEL.r) { ctx.strokeStyle = Math.floor(T / 8) % 2 ? "#ffc857" : "#fff"; ctx.lineWidth = 1; ctx.strokeRect(X(hx) - 3.5, Y(hy - 56) - .5, hw + 7, 60); }
  if (f < 1) for (let j = 0; j < 8; j++) R(X(hx) + ((j * 37 + T * 3) % hw), Y(hy) - ((T + j * 5) % 12), 2, 2, "rgba(255,255,255,.7)");
}
function drawSite(pl, f) {   // chantier : projet ajouté, en attente du prochain rafraîchissement
  const { hw, cx, hx, hy, ox, oy, p } = pl, X = x => ox + x, Y = y => oy + y;
  R(X(hx), Y(hy - 2), hw, 4, "#8a7a5a"); R(X(hx + 4), Y(hy - 14), hw - 8, 12, shade(p.col, -.1)); R(X(hx + 4), Y(hy - 14), hw - 8, 2, shade(p.col, .3));
  for (let j = 0; j < 3; j++) { R(X(hx + 2 + j * (hw - 6) / 2), Y(hy - 40), 2, 40, "#b9824a"); }
  R(X(hx), Y(hy - 26), hw, 2, "#d9a366"); R(X(hx), Y(hy - 40), hw, 2, "#d9a366"); R(X(hx + 2), Y(hy - 40), 2, 40, "#8a5a2c");
  R(X(cx + hw / 2 - 4), Y(hy - 60), 2, 60, "#f0a823"); R(X(cx + hw / 2 - 4), Y(hy - 60), 26, 2, "#f0a823"); const sw = Math.round(Math.sin(T / 9) * 3); R(X(cx + hw / 2 + 22) + sw, Y(hy - 58), 1, 14, "#6b5a45"); R(X(cx + hw / 2 + 19) + sw, Y(hy - 44), 7, 5, "#8a5a2c");
  R(X(cx - 14), Y(hy - 36), 28, 9, "#f0a823"); for (let j = 0; j < 7; j++) R(X(cx - 14 + j * 4), Y(hy - 36), 2, 9, "#2a2230");
}
function drawChar(c, t, night) {
  const X = Math.round(c.x), Y = Math.round(c.y) - Math.round(Math.abs(Math.sin(c.hop / 3)) * (c.hop > 0 ? 6 : 0)), body = c.vis ? "#ff9f43" : c.usr ? "#dbe6ff" : shade(c.p.col, c.tone);
  R(X - 3, Math.round(c.y) - 1, 7, 2, "rgba(0,0,0,.25)");
  if (c.mode === "sleep" && !(c.wake > t)) {
    R(X - 3, Y - 5, 7, 5, body); R(X - 2, Y - 9, 5, 4, c.skin); R(X - 2, Y - 10, 5, 2, c.hair); R(X - 1, Y - 7, 1, 1, "#222"); R(X + 1, Y - 7, 1, 1, "#222");
    const q = (t / 14 + c.pi) % 3; G.globalAlpha = 1 - q / 3; G.font = '5px "Press Start 2P",monospace'; G.textBaseline = "top"; G.fillStyle = night ? "#dfe8ff" : "#fff"; G.fillText("z", X + 4, Y - 14 - q * 3); G.globalAlpha = 1;
  } else {
    const alt = c.moving && Math.floor(c.f / 3) % 2;
    R(X - 2, Y - 3 + (alt ? 1 : 0), 2, 3 - (alt ? 1 : 0), "#2a2f45"); R(X, Y - 3 + (alt ? 0 : 1), 2, 3 - (alt ? 0 : 1), "#2a2f45");
    R(X - 3, Y - 8, 6, 5, body);
    const hammer = c.mode === "work" && !c.moving && c.pause > 0, up = hammer && Math.floor(c.f / 4) % 2;
    R(X - 4, Y - 8, 1, 3, c.skin); R(X + 3, Y - (up ? 11 : 8), 1, 3, c.skin);
    if (hammer) { R(X + 3, Y - (up ? 13 : 7), 3, 2, "#9aa4b2"); if (!up && c.f % 8 === 4) { R(X + 6, Y - 6, 1, 1, "#ffd34a"); R(X + 7, Y - 8, 1, 1, "#ffd34a"); } }
    R(X - 2, Y - 12, 5, 4, c.skin); R(X - 2, Y - 13, 5, 2, c.hair); R(X - 1 + (c.dir > 0 ? 1 : 0), Y - 11, 1, 1, "#222"); R(X + (c.dir > 0 ? 1 : 0), Y - 11, 1, 1, "#222");
  }
  if (c.usr) { R(X - 3, Y - 14, 7, 2, "#4aa8ff"); R(X + 2, Y - 13, 3, 1, "#4aa8ff"); }
  if (c.wake > t) { R(X, Y - 20, 1, 3, "#ffc857"); R(X, Y - 16, 1, 1, "#ffc857"); }
  if (!c.vis && !c.usr && c.mode !== "sleep") R(X - 3, Y - 4, 6, 1, ACC[(c.hair.charCodeAt(2) + c.skin.charCodeAt(3)) % ACC.length]);
  if (c.vis) { const hy = c.mode === "sleep" ? 11 : 14; R(X - 3, Y - hy, 7, 2, "#ffd84a"); R(X - 2, Y - hy - 1, 5, 1, "#ffd84a"); }
  if (c.r.ci?.status === "failure") { if (Math.floor(t / 8) % 2) { R(X, Y - 21, 2, 4, "#ff3b3b"); R(X, Y - 16, 2, 2, "#ff3b3b"); } }
  else if (c.r.sessions?.length && c.mode !== "sleep") { R(X - 4, Y - 20, 9, 5, "#fff"); R(X - 1, Y - 15, 2, 1, "#fff"); [-2, 0, 2].forEach(o => R(X + o, Y - 18, 1, 1, "#4a5568")); }
  if (SEL && SEL.r && SEL.r === c.r && SEL.p === c.p) { const b = Math.round(Math.sin(t / 4)); R(X - 1, Y - 26 + b, 3, 1, "#ffc857"); R(X, Y - 25 + b, 1, 1, "#ffc857"); }
}
function stepChar(c) {
  c.f++; if (c.hop > 0) c.hop--;
  if (c.mode === "sleep") { c.moving = false; return; }
  if (c.pause > 0) { c.pause--; c.moving = false; return; }
  const dx = c.tx - c.x, dy = c.ty - c.y, d = Math.hypot(dx, dy);
  if (d < 1) { c.pause = c.mode === "work" ? 18 + c.rnd() * 35 : 30 + c.rnd() * 90; c.tx = 14 + c.rnd() * (PW - 28); c.ty = hy0() + c.rnd() * (PH - hy0() - 10); c.moving = false; return; }
  const sp = c.mode === "work" ? .5 : .22; c.x += dx / d * sp; c.y += dy / d * sp; c.dir = dx >= 0 ? 1 : -1; c.moving = true;
}
/* --- éléments visuels dont chacun reflète une vraie donnée --- */
const RAINBOW = ["#ff5a5a", "#ff9f43", "#ffd84a", "#46e6a8", "#4aa8ff", "#8b6bff"];
function fxGeom(pl) {   // où sont le camion (pipeline réussi) et le ballon (version publiée)
  const p = pl.p, g = {}, { cx, hx, hw, hy } = pl; if (!DETAIL) return g;
  if (p.ciRun && Date.now() - new Date(p.ciRun) < 864e5 && p.repos.some(r => r.ci?.status === "success")) g.van = { x: cx + 20, y: hy + 26, w: 20, h: 10, text: `Dernier pipeline automatique réussi il y a ${rel(p.ciRun).replace("il y a ", "")}` };
  if (p.rel && ageDays(p.rel.date) < 3) g.balloon = { x: hx + hw + 6, y: hy - 84, r: 7, text: `Version ${p.rel.v} publiée ${rel(p.rel.date)}` };
  return g;
}
function drawRainbow(pl, pal, ph) {   // arc-en-ciel : tests au vert et projet actif cette semaine
  const p = pl.p; if (!DETAIL || ph === "night" || p.pending || !p.ciOk || ageDays(p.pushed) > 7) return;
  ctx.globalAlpha = ph === "day" ? .36 : .28;
  RAINBOW.forEach((c, k) => { const r = 58 + k * 2.4; for (let x = -r; x <= r; x += 1) R(pl.ox + pl.cx + x, pl.oy + hz + 8 - Math.sqrt(r * r - x * x), 1, 3, c); });
  ctx.globalAlpha = 1;
}
function drawFx(pl, pal, ph) {
  if (!DETAIL) return;
  const p = pl.p, g = fxGeom(pl), { ox, oy } = pl;
  if ((ph === "day" || ph === "dawn") && (pal.season === "spring" || pal.season === "summer")) {   // papillons
    for (let b = 0; b < 3; b++) { const bx = ox + (pl.i * 53 + b * 61 + Math.sin(T / 17 + b) * 20 + T * .12) % PW, by = oy + pl.hy + 16 + ((b * 29 + Math.cos(T / 13 + b) * 10 + 60) % Math.max(20, PH - pl.hy - 28)), fl = Math.floor(T / 3 + b) % 2, c = ["#ff9f43", "#ff7ab6", "#5cb6ff"][b]; R(bx - fl, by, 1, 2, c); R(bx + 1, by, 1, 2, c); R(bx, by, 1, 2, "#2a2f45"); }
  }
  if (g.balloon) {   // ballon : une version vient d'être publiée
    const b = g.balloon, sx = Math.sin(T / 22) * 3, bx = ox + b.x + sx, by = oy + b.y + Math.sin(T / 17) * 2, x0 = ox + pl.hx + pl.hw - 13, y0 = oy + pl.hy - 54;
    for (let t = 0; t <= 1; t += .05) R(x0 + (bx - x0) * t, y0 + (by + 10 - y0) * t, 1, 1, "rgba(255,255,255,.7)");
    [[-2, 4], [0, 8], [2, 10], [4, 10], [6, 8], [8, 4]].forEach(([dy, w]) => R(bx - w / 2, by + dy - 4, w, 2, "#ff5a6e")); R(bx - 3, by - 2, 2, 2, "#ff9aa8"); R(bx - 1, by + 10, 3, 2, "#b73b4a");
  }
  if (g.van) {   // camion de livraison : un pipeline automatique a réussi ces dernières 24 h
    const v = g.van, off = Math.max(0, 90 - T * 1.6), vx = ox + v.x + off, vy = oy + v.y, sp = off > 0 ? Math.floor(T / 3) % 2 : 0;
    R(vx - 1, vy, v.w + 2, 2, "rgba(0,0,0,.25)"); R(vx, vy - 9, 14, 8, shade(p.col, .25)); R(vx + 14, vy - 6, 6, 5, shade(p.col, -.1)); R(vx + 15, vy - 5, 4, 2, "#bfe3ff"); R(vx + 1, vy - 7, 8, 2, "#fff"); R(vx + 4, vy - 6, 2, 4, "#ff5a6e"); R(vx + 3, vy - 2 + sp, 4, 4, "#222"); R(vx + 13, vy - 2 + sp, 4, 4, "#222");
  }
  const live = !p.pending && (ageDays(p.pushed) < 1 / 24 || (p.ud?.last && ageDays(p.ud.last) < 1 / 24));
  if (live) {        // étoile filante et onde : activité en direct (moins d'une heure)
    const t2 = (T + pl.i * 47) % 200;
    if (t2 < 26) { const f = t2 / 26, x0 = ox + 24 + (pl.i * 37) % 50, y0 = oy + 8; for (let k = 0; k < 7; k++) { ctx.globalAlpha = (1 - k / 7) * .9; R(x0 + f * 70 - k * 3, y0 + f * 26 - k * 1.1, 2, 1, "#fff"); } ctx.globalAlpha = 1; R(x0 + f * 70, y0 + f * 26 - 1, 2, 2, "#fff6c2"); }
    const pr = (T % 70) / 70; ctx.globalAlpha = (1 - pr) * .5; ctx.strokeStyle = "#46e6a8"; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(ox + pl.cx, oy + pl.hy - 18, 14 + pr * 30, 0, 6.3); ctx.stroke(); ctx.globalAlpha = 1;
  }
}

/* ===================== SIGNIFICATION AU SURVOL, BALADE, ÉASTER EGGS ===================== */
let DYN = [], FXP = [], FISH = null, PARTY = 0, WALK = false, HERO = null, ROBOT = null, LAMPOFF = {}, CAUGHT = {};
const KEYS = new Set(), LS = n => lsGet("rph." + n, "");
const EGGS = {
  konami: ["Code secret", "Un très vieux code de jeu vidéo…"], sun: ["Bonjour, soleil", "Dire bonjour à l'astre du jour"], bird: ["Piou !", "Quelque chose vole très haut"],
  fish: ["Poisson sauteur", "Quelque chose bouge dans la mare"], lamp: ["Clac !", "Un lampadaire qui n'en fait qu'à sa tête"], firefly: ["Luciole attrapée", "Elles ne brillent qu'à la tombée du jour"],
  snooze: ["Encore 5 minutes", "Déranger quelqu'un qui dort"], claude: ["Appel à Claude", "Écrire un certain prénom au clavier"], tree: ["Secouer l'arbre", "Les arbres cachent parfois des surprises"], door: ["Visite surprise", "Frapper trois fois à une porte"],
};
let FOUND = new Set(); try { FOUND = new Set(JSON.parse(lsGet("rph.eggs", "[]"))); } catch {}
const fxLayer = () => { let l = $("#fx"); if (!l) { stage.insertAdjacentHTML("beforeend", '<div id="fx"></div>'); l = $("#fx"); } return l; };
function say(text, at, ms = 2600, big = false) {
  const el = document.createElement("div"); el.className = "say" + (big ? " big" : ""); el.textContent = text;
  el.style.left = Math.max(60, at.x * k) + "px"; el.style.top = Math.max(30, at.y * k - 26) + "px"; fxLayer().appendChild(el); setTimeout(() => el.remove(), ms);
}
function egg(id, msg, at) {
  if (!FOUND.has(id)) { FOUND.add(id); lsSet("rph.eggs", JSON.stringify([...FOUND])); say(`🏆 Trouvé : ${EGGS[id][0]} (${FOUND.size}/${Object.keys(EGGS).length})`, at, 4600, true); } else if (msg) say(msg, at);
}
function spawn(kind, x, y, n = 12) {
  for (let i = 0; i < n; i++) FXP.push({ kind, x: x + (Math.random() - .5) * 8, y, vx: (Math.random() - .5) * (kind === "confetti" ? 1.6 : 1), vy: kind === "splash" ? -1.2 - Math.random() * 1.4 : kind === "heart" ? -.5 : kind === "confetti" ? Math.random() * .5 : .25 + Math.random() * .3, life: kind === "confetti" ? 140 : 70, c: kind === "leaf" ? ["#46b86b", "#2f9e57", "#9bd45a"][i % 3] : kind === "splash" ? "#8fd3ff" : kind === "heart" ? "#ff7ab6" : kind === "feather" ? "#fff" : RAINBOW[i % 6] });
}
function drawFxp() {
  FXP = FXP.filter(p => --p.life > 0);
  FXP.forEach(p => { p.x += p.vx + (p.kind === "leaf" || p.kind === "feather" ? Math.sin(T / 6 + p.y) * .4 : 0); p.y += p.vy; if (p.kind === "splash") p.vy += .12; if (p.kind === "confetti") p.vy = Math.min(1.4, p.vy + .02);
    G.globalAlpha = Math.min(1, p.life / 30); R(p.x, p.y, p.kind === "heart" ? 3 : 2, 2, p.c); G.globalAlpha = 1; });
  if (FISH) { const f = (T - FISH.t0) / 26; if (f > 1) FISH = null; else { const x = FISH.x + f * 14, y = FISH.y - Math.sin(f * Math.PI) * 14; R(x, y, 6, 3, "#ff9f43"); R(x + 6, y - 1, 2, 5, "#ff9f43"); R(x + 1, y, 1, 1, "#222"); } }
  if (T < PARTY && T % 3 === 0) spawn("confetti", Math.random() * LW, 0, 2);
  if (ROBOT) { const r = ROBOT; r.x += 1.1; if (r.x > LW + 14) ROBOT = null; else { const X = Math.round(r.x), Y = r.y, s = Math.floor(T / 4) % 2;
    R(X - 3, Y - 1, 7, 2, "rgba(0,0,0,.25)"); R(X - 2, Y - 3 + s, 2, 3 - s, "#59607a"); R(X, Y - 3 + (1 - s), 2, 3 - (1 - s), "#59607a"); R(X - 3, Y - 9, 7, 6, "#aab4d4"); R(X - 3, Y - 9, 7, 1, "#d6dcf2"); R(X - 2, Y - 14, 5, 5, "#d6dcf2"); R(X - 1, Y - 12, 1, 1, "#4aa8ff"); R(X + 1, Y - 12, 1, 1, "#4aa8ff"); R(X, Y - 17, 1, 3, "#8d8ab8"); R(X - 1, Y - 18, 3, 1, Math.floor(T / 6) % 2 ? "#ff5a6e" : "#ffc857"); } }
}
function party() { PARTY = T + 220; chars.forEach(c => { c.hop = 12 + Math.floor(Math.random() * 18); }); spawn("confetti", LW / 2, 0, 40); egg("konami", "🎉", { x: LW / 2, y: 40 }); }

/* --- ce que signifie chaque élément du village (infobulle au survol) --- */
const hotTip = (t, x) => `<b>${t}</b>${x}`;
function statics(pl, pal) {
  const p = pl.p, { hx, hw, hy, cx } = pl, busy = ageDays(p.pushed) < 2, out = [], age = ageDays(p.pushed);
  const flag = { active: ["Drapeau vert", `projet actif : du code a été enregistré ces 7 derniers jours (dernier ${rel(p.pushed)}).`], recent: ["Drapeau orange", `projet récent : activité ces 30 derniers jours, mais pas cette semaine (dernier ${rel(p.pushed)}).`], dormant: ["Drapeau gris", `projet endormi : rien depuis plus de 30 jours (dernier ${rel(p.pushed)}).`], paused: ["Drapeau gris", "projet mis en pause."] }[p.status] || ["Drapeau", ""];
  if (p.pending) return out;
  out.push({ x: hx - 15, y: hy - 33, w: 17, h: 34, tip: hotTip(flag[0], flag[1]) });
  out.push({ x: hx + hw - 18, y: hy - 80, w: 10, h: 44, tip: hotTip(busy ? "Cheminée qui fume" : "Cheminée éteinte", busy ? `du code a été enregistré il y a moins de 2 jours : ${sum(p.days, 2)} commit(s). Plus il y en a, plus ça fume.` : "rien n'a été enregistré depuis 2 jours.") });
  [hx + 6, hx + hw - 16].forEach(wx => out.push({ x: wx, y: hy - 30, w: 10, h: 9, tip: hotTip(age > 30 ? "Volets fermés et toiles d'araignée" : (pal.lit || busy) ? "Fenêtres allumées" : "Fenêtres éteintes", age > 30 ? `aucune activité depuis plus de 30 jours (${Math.floor(age)} j).` : busy ? "activité très récente (moins de 2 jours)." : pal.lit ? "c'est la nuit au village (heure de votre appareil)." : "calme plat depuis plus de 2 jours.") }));
  out.push({ x: cx - 7, y: hy - 51, w: 14, h: 14, tip: hotTip("Logo du projet", "affiché sur le toit. Modifiable avec le crayon de la fiche du projet.") });
  out.push({ x: cx - 5, y: hy - 17, w: 10, h: 17, tip: hotTip("Porte", `cliquez pour ouvrir la fiche de ${esc(p.name)}.`), act: () => select(p, null) });
  if (p.ciFail) out.push({ x: cx - 12, y: hy - 74, w: 24, h: 11, tip: hotTip("Nuage de pluie", `les tests automatiques échouent sur ${p.ciFail} dépôt(s) de ce projet.`) });
  if (DETAIL) out.push({ x: cx + 11, y: hy + 13, w: 5, h: 18, tip: hotTip("Lampadaire", "s'allume au crépuscule et la nuit, selon l'heure de votre appareil."), act: (m) => { LAMPOFF[pl.i] = T + 50; egg("lamp", "💡 Clac !", m); } });
  if (pl.pond) out.push({ x: pl.pond.x - 13, y: pl.pond.y - 2, w: 26, h: 10, tip: hotTip("Mare", "pur décor… mais quelque chose y vit peut-être."), act: (m) => { FISH = { x: pl.ox + pl.pond.x - 8, y: pl.oy + pl.pond.y + 2, t0: T }; spawn("splash", pl.ox + pl.pond.x, pl.oy + pl.pond.y + 2, 8); egg("fish", "🐟 Plouf !", m); } });
  pl.trees.forEach(t => out.push({ x: t.x - 5, y: t.y - 18, w: 10, h: 18, tip: "", act: (m) => { spawn("leaf", pl.ox + t.x, pl.oy + t.y - 14, 14); egg("tree", "🍃", m); } }));
  return out;
}

/* --- balade : un personnage que l'on dirige --- */
const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
function startWalk() {
  if (WALK) return; WALK = true; deselect(); const pl = plots[0];
  HERO = { x: pl.ox + pl.cx + 14, y: pl.oy + PH - 14, dir: 1, moving: false, f: 0, goal: null };
  $("#vv").classList.add("walking"); $("#btnWalk").setAttribute("aria-pressed", "true");
  fxLayer(); let h = $("#walkhint"); if (!h) { $("#vv").insertAdjacentHTML("beforeend", '<div id="walkhint"></div><button id="walkprompt" hidden></button>'); h = $("#walkhint"); $("#walkprompt").onclick = () => interact(); }
  h.innerHTML = "🚶 <b>Mode balade</b> · flèches ou ZQSD (ou un clic au sol) pour marcher · <kbd>Entrée</kbd> pour interagir · <kbd>Échap</kbd> pour sortir"; h.hidden = false;
}
function stopWalk() { WALK = false; HERO = null; KEYS.clear(); $("#vv").classList.remove("walking"); $("#btnWalk").setAttribute("aria-pressed", "false"); const h = $("#walkhint"); if (h) h.hidden = true; const p = $("#walkprompt"); if (p) p.hidden = true; }
function interactives() {
  const L = [];
  plots.forEach(pl => { const p = pl.p, { ox, oy } = pl;
    L.push({ x: ox + pl.cx, y: oy + pl.hy + 6, label: `Entrer chez ${p.name}`, act: () => select(p, null) });
    if (!p.pending) { L.push({ x: ox + pl.hx - 22, y: oy + pl.hy + 14, label: `Boîte aux lettres : ${p.prs} proposition(s)`, act: () => openInbox(p.id, "pr") });
      if (p.issues) L.push({ x: ox + pl.hx + pl.hw + 14, y: oy + pl.hy + 2, label: `Colis : ${p.issues} tâche(s)`, act: () => openInbox(p.id, "is") }); }
    if (DETAIL) L.push({ x: ox + pl.cx + 13, y: oy + pl.hy + 30, label: "Allumer ou éteindre le lampadaire", act: () => { LAMPOFF[pl.i] = T + 50; egg("lamp", "💡 Clac !", { x: ox + pl.cx + 13, y: oy + pl.hy + 14 }); } });
    if (pl.pond) L.push({ x: ox + pl.pond.x, y: oy + pl.pond.y + 12, label: "Regarder dans la mare", act: () => { FISH = { x: ox + pl.pond.x - 8, y: oy + pl.pond.y + 2, t0: T }; spawn("splash", ox + pl.pond.x, oy + pl.pond.y + 2, 8); egg("fish", "🐟 Plouf !", { x: ox + pl.pond.x, y: oy + pl.pond.y }); } });
    pl.trees.forEach(t => L.push({ x: ox + t.x, y: oy + t.y + 2, label: "Secouer l'arbre", act: () => { spawn("leaf", ox + t.x, oy + t.y - 14, 14); egg("tree", "🍃", { x: ox + t.x, y: oy + t.y - 18 }); } }));
  });
  chars.forEach(c => { if (c.usr || !plots[c.pi]) return; const pl = plots[c.pi]; L.push({ x: pl.ox + c.x, y: pl.oy + c.y, label: c.vis ? `Saluer ${c.vis.name || c.vis.login}` : `Voir le dépôt ${c.r.name}`, act: () => { c.hop = 12; spawn("heart", pl.ox + c.x, pl.oy + c.y - 14, 3); if (c.mode === "sleep") { c.wake = T + 60; egg("snooze", "😴 Encore 5 minutes…", { x: pl.ox + c.x, y: pl.oy + c.y - 14 }); } if (!c.vis) select(c.p, c.r); } }); });
  return L;
}
let NEAR = null;
function stepMe() {
  if (!HERO) return;
  let dx = (KEYS.has("ArrowRight") || KEYS.has("d") ? 1 : 0) - (KEYS.has("ArrowLeft") || KEYS.has("q") || KEYS.has("a") ? 1 : 0), dy = (KEYS.has("ArrowDown") || KEYS.has("s") ? 1 : 0) - (KEYS.has("ArrowUp") || KEYS.has("z") || KEYS.has("w") ? 1 : 0);
  if (dx || dy) { HERO.goal = null; const l = Math.hypot(dx, dy); dx /= l; dy /= l; }
  else if (HERO.goal) { const gx = HERO.goal.x - HERO.x, gy = HERO.goal.y - HERO.y, d = Math.hypot(gx, gy); if (d < 2.4) HERO.goal = null; else { dx = gx / d; dy = gy / d; } }
  HERO.moving = !!(dx || dy); HERO.f++;
  if (HERO.moving) {
    HERO.x = clampN(HERO.x + dx * 2.2, 6, LW - 6); HERO.y += dy * 2.2; if (dx) HERO.dir = dx > 0 ? 1 : -1;
    let row = clampN(Math.floor(HERO.y / PH), 0, rows - 1); const top = row * PH + hz + 12, bot = (row + 1) * PH - 6;
    if (HERO.y > bot) { if (row < rows - 1) { row++; HERO.y = row * PH + hz + 12; } else HERO.y = bot; } else if (HERO.y < top) { if (row > 0) { row--; HERO.y = (row + 1) * PH - 8; } else HERO.y = top; }
  }
  if (HERO.moving) { const target = HERO.x * k - stage.clientWidth / 2; stage.scrollLeft += (target - stage.scrollLeft) * .15; }
  const L = interactives(); let best = null, bd = 17; L.forEach(i => { const d = Math.hypot(i.x - HERO.x, i.y - HERO.y); if (d < bd) { bd = d; best = i; } }); NEAR = best;
  const pr = $("#walkprompt"); if (pr) { pr.hidden = !best; if (best) { pr.textContent = "↵ " + best.label; pr.style.left = clampN(HERO.x * k - stage.scrollLeft, 90, stage.clientWidth - 90) + "px"; pr.style.top = Math.max(40, (HERO.y - 26) * k - stage.scrollTop) + "px"; } }
}
function interact() { if (NEAR) NEAR.act(); }
function drawMe() {
  if (!HERO) return; const X = Math.round(HERO.x), Y = Math.round(HERO.y);
  drawChar({ p: { col: "#ff7ab6" }, pi: 0, r: { ci: null, sessions: [] }, mode: "stroll", x: X, y: Y, skin: "#f5c9a0", hair: "#6b3f1d", tone: 0, f: HERO.f, dir: HERO.dir, moving: HERO.moving, pause: 0, hop: 0 }, T, pal0().lit);
  R(X - 2, Y - 17, 5, 1, "#ffc857"); R(X - 2, Y - 18, 1, 1, "#ffc857"); R(X, Y - 19, 1, 2, "#ffc857"); R(X + 2, Y - 18, 1, 1, "#ffc857");
}
const pal0 = () => PAL[curPhase()];

/* --- trophées --- */
function openEggs() {
  const ids = Object.keys(EGGS);
  modal(`${shead("Trophées")}<p class="hint">Le village cache de petites surprises. Promenez-vous, cliquez partout, essayez des choses. <b>${FOUND.size} sur ${ids.length}</b> trouvées.</p>
    <ul class="list">${ids.map(id => `<li><div class="who"><span class="eggi">${FOUND.has(id) ? "🏆" : "❔"}</span><span class="t"><b>${FOUND.has(id) ? esc(EGGS[id][0]) : "???"}</b><small>${esc(FOUND.has(id) ? "Trouvé !" : EGGS[id][1])}</small></span></div></li>`).join("")}</ul>`);
}

/* --- clavier : code secret, mot « claude », marche --- */
const KONAMI = ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "b", "a"]; let kseq = [], typed = "";
document.addEventListener("keydown", e => {
  if (typeof e.key !== "string" || !e.key) return; /* touche automatique du navigateur (remplissage, autocomplétion) : pas de e.key */
  const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || "") || !!document.activeElement?.isContentEditable || !!e.target?.isContentEditable; if (typing || e.ctrlKey || e.metaKey) return;
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  kseq.push(key); kseq = kseq.slice(-10); if (kseq.join() === KONAMI.join() && !$("#vv").hidden) party();
  if (e.key.length === 1) { typed = (typed + key).slice(-6); if (typed === "claude" && !$("#vv").hidden && !ROBOT) { ROBOT = { x: -10, y: Math.min(LH - 10, hz + 40) }; say("🤖 Besoin d'une modification du hub ? Cliquez sur moi.", { x: 120, y: ROBOT.y - 6 }, 5200); egg("claude", "", { x: 120, y: ROBOT.y - 16 }); } }
  if (WALK) {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(e.key)) e.preventDefault();
    if (e.key === "Enter" || key === "e" || e.key === " ") interact(); else if (e.key === "Escape") { stopWalk(); e.stopImmediatePropagation(); } else KEYS.add(key);
  }
}, true);
document.addEventListener("keyup", e => { if (typeof e.key !== "string" || !e.key) return; KEYS.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key); });
addEventListener("blur", () => KEYS.clear());

let DOORC = [];
function frame() {
  DYN = []; G = ctx; ctx.setTransform(k, 0, 0, k, 0, 0); ctx.imageSmoothingEnabled = false;
  const ph = curPhase(), pal = palFor(ph); stage.style.background = pal.grass;
  for (let r = 0; r < rows; r++) band(r, pal, ph);
  plots.forEach(pl => {
    const { ox, oy, cx, hy, hw } = pl; ctx.save(); ctx.translate(ox, oy); ctx.beginPath(); ctx.rect(0, 0, PW, PH); ctx.clip(); ctx.translate(-ox, -oy);
    pl.tufts.forEach(u => { R(ox + u.x, oy + u.y, 2, 1, pal.tuft); if (u.f >= 0) { R(ox + u.x, oy + u.y - 1, 1, 1, "#2f9e57"); R(ox + u.x - 1, oy + u.y - 3, 3, 2, pal.flower[u.f]); R(ox + u.x, oy + u.y - 2, 1, 1, "#ffe9a8"); } });
    R(ox + cx - 5, oy + hy, 10, PH - hy, pal.path); R(ox + cx - 5, oy + hy, 1, PH - hy, "rgba(0,0,0,.08)"); for (let j = 0; j < 14; j++) R(ox + cx - 4 + ((j * 7) % 8), oy + hy + 6 + j * ((PH - hy - 8) / 14), 2, 1, ["#c9b27a", "#b5a384", "#d9c08e", "#c98f7a"][j % 4]);
    if (pl.pond && DETAIL) { const { x, y } = pl.pond; [[-2, 14], [0, 22], [2, 26], [4, 22], [6, 14]].forEach(([dy, w]) => R(ox + x - w / 2, oy + y + dy, w, 2, pal.water)); R(ox + x - 6, oy + y + 1, 6, 1, "rgba(255,255,255,.5)"); }
    drawRainbow(pl, pal, ph);
    drawHouse(pl, pal, ph);
    const items = pl.trees.map(t => ({ y: t.y, d: () => tree(ox + t.x, oy + t.y, t.s, pal, t.v) }));
    if (false) items.push({ y: hy + 30, d: () => lamp(ox + cx + 13, oy + hy + 30, pal.lit && !(LAMPOFF[pl.i] > T && Math.floor(T / 4) % 2), pl.p.lampc) });
    const alive = T >= pl.born + 36;
    if (alive) chars.filter(c => c.pi === pl.i).forEach(c => items.push({ y: c.y, d: () => { ctx.save(); ctx.translate(ox, oy); drawChar(c, T, pal.lit); ctx.restore(); } }));
    items.sort((a, b) => a.y - b.y).forEach(it => it.d());
    drawFx(pl, pal, ph);
    if (false) pl.flies.forEach((f, j) => {
      const key = pl.i + "-" + j; if (CAUGHT[key] > T) return; const fx_ = ox + f.x + Math.sin(T / 17 + f.p) * 9, fy_ = oy + f.y + Math.cos(T / 13 + f.p) * 6;
      if (Math.floor(T / 5 + j * 3) % 4) R(fx_, fy_, 1, 1, ["#d8ff7a", "#8ff0ff", "#ffb5e0"][j % 3]);
      DYN.push({ x: fx_, y: fy_, r: 4, tipHtml: hotTip("Luciole", "elles apparaissent à la tombée de la nuit. Essayez d'en attraper une."), act: m => { CAUGHT[key] = T + 500; const n = (+lsGet("rph.flies", "0")) + 1; lsSet("rph.flies", String(n)); spawn("heart", fx_, fy_, 2); egg("firefly", `✨ ${n} luciole${n > 1 ? "s" : ""} attrapée${n > 1 ? "s" : ""}`, m); } });
    });
    ctx.restore();
  });
  drawAmb(pal); drawMe(); drawFxp();
}
function tick() { T++; stepMe(); if (T < PARTY && T % 20 === 0) chars.forEach(c => { if (Math.random() < .5) c.hop = 12; }); chars.forEach(c => { if (T >= (plots[c.pi]?.born || 0) + 36) stepChar(c); }); }
let last = 0, rafId = 0;
function loop(ts) { rafId = requestAnimationFrame(loop); if (ts - last < 1000 / 20) return; last = ts; if (document.hidden || $("#vv").hidden) return; tick(); frame(); }

/* --- interactions village --- */
const cpos = e => { const b = cv.getBoundingClientRect(); return { x: (e.clientX - b.left) / k, y: (e.clientY - b.top) / k, px: e.clientX - $("#vv").getBoundingClientRect().left, py: e.clientY - $("#vv").getBoundingClientRect().top }; };
function hit(m) {
  const i = Math.floor(m.y / PH) * cols + Math.floor(m.x / PW); if (m.x < 0 || m.y < 0 || i >= P.length || i < 0) return null;
  if (ROBOT && Math.abs(m.x - ROBOT.x) < 7 && m.y < ROBOT.y + 2 && m.y > ROBOT.y - 20) return { p: P[0], tipHtml: hotTip("🤖 Robot", "je suis là pour modifier le hub. Cliquez !"), act: () => openHubMenu() };
  const dyn = DYN.find(d => Math.hypot(m.x - d.x, m.y - d.y) < d.r); if (dyn) return { p: P[Math.min(P.length - 1, i)], tipHtml: dyn.tipHtml, act: dyn.act };
  const pl = plots[i], lx = m.x % PW, ly = m.y % PH;
  const c = chars.filter(c => c.pi === i && T >= pl.born + 36 && Math.abs(lx - c.x) < 6 && ly < c.y + 2 && ly > c.y - 15).sort((a, b) => b.y - a.y)[0];
  if (c) return { p: c.p, r: c.vis || c.usr || c.p.pending ? null : c.r, c };
  if (!pl.p.pending && lx > pl.hx - 28 && lx < pl.hx - 14 && ly > pl.hy - 5 && ly < pl.hy + 15) return { p: pl.p, inbox: "pr" };
  if (!pl.p.pending && pl.p.issues > 0 && lx > pl.hx + pl.hw + 4 && lx < pl.hx + pl.hw + 28 && ly > pl.hy - 14 && ly < pl.hy + 5) return { p: pl.p, inbox: "is" };
  const g = fxGeom(pl);
  if (g.van && lx > g.van.x - 2 && lx < g.van.x + 22 && ly > g.van.y - 12 && ly < g.van.y + 3) return { p: pl.p, tipHtml: hotTip("🚚 Pipeline réussi", esc(g.van.text) + ".") };
  if (g.balloon && Math.hypot(lx - g.balloon.x, ly - g.balloon.y) < 11) return { p: pl.p, tipHtml: hotTip("🎈 Nouvelle version", esc(g.balloon.text) + ".") };
  if (!pl.p.pending && !PAL[curPhase()].stars && pl.p.ciOk && ageDays(pl.p.pushed) < 7) { const d = Math.hypot(lx - pl.cx, ly - (hz + 8)); if (d > 57 && d < 73 && ly < hz + 6) return { p: pl.p, tipHtml: hotTip("🌈 Arc-en-ciel", "tous les tests automatiques sont au vert et le projet a été modifié cette semaine.") }; }
  for (const st of statics(pl, PAL[curPhase()])) if (lx >= st.x && lx <= st.x + st.w && ly >= st.y && ly <= st.y + st.h) return { p: pl.p, tipHtml: st.tip, act: st.act };
  if (lx > pl.hx - 4 && lx < pl.hx + pl.hw + 4 && ly > pl.hy - 58 && ly < pl.hy + 4) return { p: pl.p, r: null };
  return null;
}
cv.onpointermove = e => {
  const m = cpos(e), h = hit(m); cv.style.cursor = h ? (h.tipHtml && !h.act && !h.inbox ? "help" : "pointer") : "default";
  if (!h) { tip.style.display = "none"; return; }
  if (h.tipHtml === "") { tip.style.display = "none"; return; }
  tip.innerHTML = h.tipHtml ? h.tipHtml : h.inbox ? `<b>${h.inbox === "pr" ? "Boîte aux lettres" : "Colis à traiter"}</b>${h.inbox === "pr" ? h.p.prs + " proposition(s) en attente" : h.p.issues + " tâche(s) ouverte(s)"}<small>Cliquez pour répondre</small>` : h.c?.usr ? `<b>Utilisateur du site</b>quelqu'un qui a utilisé l'application récemment (anonyme).` : h.c?.vis ? `<b>${esc(h.c.vis.name || h.c.vis.login)}</b>Collaborateur externe · ${sum(h.c.vis.days, PERIOD)} commit(s) sur ${PLABEL[PERIOD]}` : h.r ? `<b>${esc(h.r.name)}</b>${esc(MODE[h.c?.mode] || "")} · ${rel(h.r.pushed)}<small>${esc(h.r.recent?.[0]?.msg || "")}</small>` : `<b>${esc(h.p.name)}</b>${h.p.pending ? "En construction" : `${h.p.repos.length} dépôt(s) · ${rel(h.p.pushed)}`}`;
  tip.style.display = "block"; tip.style.left = Math.min(m.px + 14, $("#vv").clientWidth - 270) + "px"; tip.style.top = m.py + 16 + "px";
};
cv.onpointerleave = () => { tip.style.display = "none"; };
cv.onclick = e => { const m = cpos(e), h = hit(m); if (!h) { if (WALK && HERO) { HERO.goal = { x: clampN(m.x, 6, LW - 6), y: m.y }; return; } if (SEL) deselect(); return; } if (h.act) { h.act(m); return; } if (h.inbox) { openInbox(h.p.id, h.inbox); return; } if (h.c) h.c.hop = 12; if (h.c?.mode === "sleep") { h.c.wake = T + 60; egg("snooze", "😴 Encore 5 minutes…", m); }
  if (!h.c && !h.r) { const now = Date.now(); DOORC = DOORC.filter(t => now - t < 700); DOORC.push(now); if (DOORC.length >= 3) { DOORC = []; spawn("heart", m.x, m.y, 5); egg("door", "👋 Coucou !", m); } }
  select(h.p, h.r); if (h.c?.vis) setTimeout(() => openSec("code"), 60); };
function select(p, r) { SEL = { p, r }; $$(".plate").forEach(b => b.classList.toggle("sel", !r && b.dataset.id === p.id)); renderDrawer(); if (REDUCE) frame(); }
function deselect() { SEL = null; $$(".plate").forEach(b => b.classList.remove("sel")); $("#drawer").hidden = true; if (REDUCE) frame(); }

/* ===================== TIROIR DE DÉTAILS ===================== */
function bars(series, color, h = 56) {
  const w = 240, n = series.length, bw = w / n, mx = Math.max(1, ...series);
  return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="Commits par semaine : ${series.join(", ")}"><line x1="0" x2="${w}" y1="${h - .5}" y2="${h - .5}" stroke="var(--line)"/>
    ${series.map((v, i) => { const bh = v ? Math.max(3, v / mx * (h - 6)) : 0; return `<rect x="${i * bw + 2}" y="${h - bh - 1}" width="${bw - 4}" height="${bh}" rx="2" fill="${color}" opacity="${i === n - 1 ? 1 : .55}"><title>${v} commit(s)</title></rect>`; }).join("")}</svg>`;
}
function badgesOf(p) {
  const b = [], a = ageDays(p.pushed);
  if (a < 1) b.push("⚡ Actif aujourd'hui"); if (sum(p.days, 7) >= 100) b.push("🔥 En feu"); if (p.ciFail) b.push(`🚨 ${p.ciFail} dépôt(s) avec tests en échec`);
  if (!p.prs && !p.issues && !p.pending) b.push("✨ Rien en attente"); if (p.sessions.length >= 5) b.push("💬 Beaucoup de conversations");
  if (p.series.filter(v => v > 0).length >= 8) b.push("🏅 Régulier"); if (a > 30) b.push("😴 Endormi depuis un moment"); if (p.exts.length) b.push(`👥 ${p.exts.length} contributeur${p.exts.length > 1 ? "s" : ""} externe${p.exts.length > 1 ? "s" : ""} au code`);
  return b.map(x => `<span class="badge">${x}</span>`).join("");
}
const tile = (v, l) => `<div class="htile"><b>${v}</b><span>${l}</span></div>`;
const av = a => { const nm = a.name || a.login || "?", ini = nm.split(/[\s._-]+/).filter(Boolean).slice(0, 2).map(x => x[0]).join("").toUpperCase() || "?"; return `<span class="av" style="--bg:${a.avatar ? `url('${esc(a.avatar)}')` : "none"}"><i>${esc(ini)}</i></span>`; };
function contribHTML(authors, p, title) {
  const rows = authors.map(a => ({ ...a, k: a.kind || kindOf(a, p), c: sum(a.days, PERIOD) })).filter(a => a.c > 0).sort((x, y) => y.c - x.c);
  const tot = rows.reduce((s, a) => s + a.c, 0), ex = rows.filter(a => a.k === "ext"), ec = ex.reduce((s, a) => s + a.c, 0);
  const msg = !tot ? `Aucun commit sur ${PLABEL[PERIOD]}.` : ex.length ? `🧑‍🤝‍🧑 <b>Code écrit en partie par ${ex.length} personne${ex.length > 1 ? "s" : ""} externe${ex.length > 1 ? "s" : ""}</b> : ${Math.round(ec / tot * 100)} % des commits sur ${PLABEL[PERIOD]}.` : `✅ Aucune personne externe dans le code sur ${PLABEL[PERIOD]}.`;
  return `<section id="contrib"><h3>${title || "Qui écrit le code ?"}</h3><p class="hint ${ex.length ? "extmsg" : ""}">${msg}</p>
    <ul class="list">${rows.slice(0, 8).map(a => { const key = esc(lower(a.login || a.name)); return `<li class="two"><div class="who">${av(a)}<span class="t"><b>${esc(a.name || a.login)}</b><small>${a.c} commit${a.c > 1 ? "s" : ""} · ${rel(a.last)}</small></span><span class="kind k-${a.k}">${KIND[a.k]}</span></div>${a.k === "ext" ? `<button class="hmini" data-team="${key}" title="Compter cette personne dans votre équipe">C'est l'équipe</button>` : LOCALTEAM.includes(lower(a.login || a.name)) ? `<button class="hmini" data-unteam="${key}">Retirer de l'équipe</button>` : ""}</li>`; }).join("")}</ul>
    <p class="hint">« Externe » : ni vous, ni votre équipe, ni un robot. Classement d'après les commits des 12 dernières semaines.</p></section>`;
}
const reqRow = (x, kind) => `<li><a ${ext(x.url)}><span class="t"><b>${kind === "pr" ? "🔀" : "📌"} ${esc(x.title)}</b><small>${esc(x.repo)}#${x.n} · par ${esc(x.by || "?")} · ${kind === "pr" ? "attend depuis " + esc(rel(x.created).replace("il y a ", "")) : "maj " + esc(rel(x.updated))}${x.draft ? " · brouillon" : ""}${x.reviewers?.some(r => ME.has(lower(r))) ? " · <b class=\"warnt\">votre avis est demandé</b>" : ""}</small></span>${ic("ext")}</a></li>`;
function reqBlock(p, pulls, issues, nPR, nIS) {
  const has = pulls.length || issues.length;
  return `<section><h3>Demandes en attente</h3>${has ? `<ul class="list">${pulls.slice(0, 4).map(x => reqRow(x, "pr")).join("")}${issues.slice(0, 3).map(x => reqRow(x, "is")).join("")}</ul>` : '<p class="hint">Rien en attente. 🎉</p>'}
    ${nPR + nIS ? `<button class="btn main" data-inbox="${esc(p.id)}">Tout voir et répondre (${nPR} proposition${nPR > 1 ? "s" : ""} · ${nIS} tâche${nIS > 1 ? "s" : ""})</button>` : ""}</section>`;
}
function mainBlock(p) {
  const m = mainOf(p), loc = lsGet("rph.main." + p.id, "");
  return `<section class="mainc" id="mainc"><h3>Conversation principale</h3>
    ${m ? `<a class="btn main big" ${ext(m.url)}>${ic("chat")}<span><b>Ouvrir la conversation principale</b><small>${m.title ? "Dernier travail : " + esc(m.title) : "Conversation Claude"} · ${esc(m.src)}${m.n ? ` · ${m.n} commit${m.n > 1 ? "s" : ""}` : ""}</small></span></a>` : '<p class="hint">Aucune conversation principale pour le moment. Collez le lien de la conversation Claude de ce projet ci-dessous.</p>'}
    <details ${m ? "" : "open"}><summary class="hint" style="cursor:pointer">Choisir ou changer</summary><div class="field" style="margin-top:8px"><input id="mainurl" class="fi" type="text" placeholder="https://claude.ai/code/session_…" value="${esc(loc)}">
      <div class="acts"><button class="btn" id="mainsave">Enregistrer</button>${loc ? '<button class="btn" id="mainreset">Revenir à l\'automatique</button>' : ""}<button class="btn" id="mainperm">Rendre permanent</button></div><p class="hint" id="mainmsg">Enregistré sur cet appareil. Vous pouvez aussi cliquer « ☆ Principale » sur une conversation de la liste plus bas.</p></div></details></section>`;
}
function convList(p) {
  const m = mainOf(p);
  return `<h3>Conversations avec Claude (${p.sessions.length})</h3>${p.sessions.length ? `<ul class="list">${p.sessions.map(s => `<li class="two"><a ${ext(s.url)}><span class="t"><b>${esc(s.title)}</b><small>${esc(s.repo)} · ${rel(s.date)}${s.n ? ` · ${s.n} commit${s.n > 1 ? "s" : ""}` : ""}</small></span>${ic("ext")}</a><button class="hmini" data-setmain="${esc(s.url)}">${m?.url === s.url ? "★ Principale" : "☆ Principale"}</button></li>`).join("")}</ul>` : '<p class="hint">Aucune trouvée dans les commits des 12 dernières semaines.</p>'}`;
}
const sec = (id, icon, title, badge, body) => `<details class="acc" data-sec="${id}"${lsGet("rph.open." + id, id === "req" && badge ? "1" : "0") === "1" ? " open" : ""}><summary><span class="at">${title}</span>${badge ? `<span class="ab">${badge}</span>` : ""}</summary><div class="abody">${body}</div></details>`;
function openSec(id) { const a = $(`details.acc[data-sec="${id}"]`); if (a) { a.open = true; setTimeout(() => a.scrollIntoView({ block: "start", behavior: "smooth" }), 40); } }
const repoList = p => `<ul class="list">${p.repos.map(r => { const nx = (r.authors || []).filter(a => kindOf(a, p) === "ext").length; return `<li><button data-r="${esc(r.full)}"><span class="st s-${ageDays(r.pushed) < 7 ? "active" : ageDays(r.pushed) < 30 ? "recent" : "dormant"}"></span><span class="t"><b>${esc(r.name)}${nx ? ` <span class="xt">👥 ${nx}</span>` : ""}</b><small>${rel(r.pushed)} · ${esc(r.recent?.[0]?.msg || "—")}</small></span></button></li>`; }).join("")}</ul>`;
function ovHTML(p, us) {   // aperçu : l'essentiel d'un coup d'œil
  const lc = p.repos.map(r => r.recent?.[0] && { ...r.recent[0], repo: r.name }).filter(Boolean).sort((x, y) => String(y.date).localeCompare(String(x.date)))[0], ck = p.checks?.[0];
  const dl = p.deadline?.date ? Math.ceil((new Date(p.deadline.date + "T12:00") - Date.now()) / 864e5) : null;
  const rows = [
    ck && ["Site", ck.ok ? `En ligne · ${(ck.ms / 1000).toFixed(1)} s${ck.certDays != null && ck.certDays < 30 ? ` · certificat ${ck.certDays} j` : ""}` : "Injoignable"],
    dl != null && ["Échéance", `${p.deadline.label || "Échéance"} · ${dueTxt(dl)}`],
    lc && ["Dernier commit", `${String(lc.msg).split("\n")[0].slice(0, 70)}${String(lc.msg).split("\n")[0].length > 70 ? "…" : ""} · ${rel(lc.date)}`],
    us && us.st !== "na" && ["Usage du site", UST[us.st][0]],
    p.exts.length ? ["Externes", `${p.exts.length} personne${p.exts.length > 1 ? "s" : ""}`] : null,
  ].filter(Boolean);
  return rows.length ? `<div class="ov">${rows.map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join("")}</div>` : "";
}
function projHTML(p) {
  const m = mainOf(p), main = p.repos[0], cur = cP(p.days), h = health(p), al = alerts().filter(a => a.p === p), us = usageOf(p), nt = todoGet(p.id).filter(x => !x.d).length, noteV = lsGet("rph.note." + p.id, p.next || "");
  const nd = (p.deadline?.date ? 1 : 0) + (p.renewals || []).length, up = p.checks?.length ? (p.checks.every(c => c.ok) ? "en ligne" : "problème") : "";
  return `<div class="dh"><div class="dt">${emb(p, 46)}<div style="min-width:0"><h2>${esc(p.name)}</h2><span class="pill" style="--pc:${STCOL[p.status]}"><span class="st s-${p.status}"></span>${STATUS[p.status]} · Niveau ${p.lvl}</span></div></div><div class="dbtn"><button class="x" id="dedit" aria-label="Modifier le projet" title="Modifier le nom, le logo, les dépôts">${ic("edit")}</button><button class="x" id="dx" aria-label="Fermer">${ic("close")}</button></div></div>
  <p class="hint">${esc(p.description)}</p>
  <div class="acts">${m ? `<a class="btn main" ${ext(m.url)}>${ic("chat")}Conversation principale</a>` : `<button class="btn main" data-opensec="conv">${ic("chat")}Choisir la conversation</button>`}${p.sites[0] ? `<a class="btn" ${ext(p.sites[0])}>${ic("ext")}Ouvrir le site</a>` : ""}${main ? `<a class="btn" ${ext(main.url)}>${ic("repo")}Code</a>` : ""}${(p.links || []).map(l => `<a class="btn" ${ext(l.url)}>${esc(l.label)}</a>`).join("")}</div>
  <div class="htiles tiles3">${tile(rel(p.pushed), "Dernière activité")}${tile(`${cur} ${trendHTML(cur, cPrev(p.days))}`, `Commits · ${PLABEL[PERIOD]}`)}${tile(`${p.prs} · ${p.issues}`, "Propositions · tâches")}${tile(`${h.score}/100`, "Santé du projet")}</div>
  ${ovHTML(p, us)}
  ${al.length ? `<div class="astrip">${al.slice(0, 2).map(a => a.url ? `<a class="al ${a.sev}" ${ext(a.url)}>${esc(a.title)}</a>` : `<div class="al ${a.sev}">${esc(a.title)}</div>`).join("")}${al.length > 2 ? `<small class="hint">+ ${al.length - 2} autre(s) dans « À surveiller »</small>` : ""}</div>` : ""}
  <div class="accs">
    ${sec("req", "📬", "Demandes en attente", p.prs + p.issues ? `${p.prs} · ${p.issues}` : "", reqBlock(p, p.pulls, p.issuesL, p.prs, p.issues))}
    ${false ? `
    ${sec("health", "❤️", "Santé du projet", `${h.score}/100`, healthBlock(p))}
    ${p.sites.length ? sec("site", "🌐", "Disponibilité du site", up, sitesBlock(p)) : ""}
    ${sec("usage", "📈", "Usage et fiabilité", us ? UST[us.st][0] : "", usageBlock(p))}
    ${sec("act", "📊", "Activité", "", `<div class="spark">${bars(p.series, p.col)}</div><div class="badges">${badgesOf(p)}</div>`)}` : sec("health", "❤️", "Santé et usage", `${h.score}/100`, `<div class="sub">Santé</div>${healthBlock(p)}${p.sites.length ? `<div class="sub">Site</div>${sitesBlock(p)}` : ""}${us ? `<div class="sub">Usage</div>${usageBlock(p)}` : ""}<div class="sub">Activité</div><div class="spark">${bars(p.series, p.col)}</div>`)}
    ${sec("repos", "🧑‍💻", "Dépôts de code", `${p.repos.length}`, repoList(p))}
    ${sec("conv", "💬", "Conversations", `${p.sessions.length}`, mainBlock(p) + convList(p))}
    ${DETAIL && p.exts.length ? sec("code", "👥", "Collaborateurs externes", `${p.exts.length}`, contribHTML(p.authors, p)) : ""}
    ${sec("note", "📝", "Mes notes et échéances", nt + nd ? `${nt + nd}` : "", `<div class="sub">Échéances</div>${datesBlock(p)}<div class="sub">Tâches</div>${todoBlock(p)}<div class="sub">Note</div><div class="field"><textarea id="note" rows="3" aria-label="Ma note" placeholder="Ma prochaine étape…">${esc(noteV)}</textarea></div>`)}
  </div>`;
}
function repoHTML(p, r) {
  const c = chars.find(c => c.r === r), cur = cP(r.days), m = mainOf(p);
  const au = (r.authors || []).map(a => ({ ...a, kind: kindOf(a, p) }));
  return `<div class="dh"><div class="dt">${emb(p, 46)}<div style="min-width:0"><h2>${esc(r.name)}</h2><span class="pill" style="--pc:${STCOL[ageDays(r.pushed) < 7 ? "active" : ageDays(r.pushed) < 30 ? "recent" : "dormant"]}">${esc(MODE[c?.mode] || "")} · ${esc(p.name)}</span></div></div><div class="dbtn"><button class="x" id="dx" aria-label="Fermer">${ic("close")}</button></div></div>
  <p class="hint">${esc(r.description || "Dépôt de code du projet " + p.name)}</p>
  <div class="acts">${m ? `<a class="btn main" ${ext(m.url)}>${ic("chat")}Conversation principale</a>` : ""}<a class="btn ${m ? "" : "main"}" ${ext(r.url)}>${ic("repo")}Ouvrir le dépôt</a>${r.site ? `<a class="btn" ${ext(r.site)}>${ic("ext")}Site</a>` : ""}${r.ci?.url ? `<a class="btn" ${ext(r.ci.url)}>Tests</a>` : ""}</div>
  <div class="htiles tiles3">${tile(rel(r.pushed), "Dernière activité")}${tile(`${cur} ${trendHTML(cur, cPrev(r.days))}`, `Commits · ${PLABEL[PERIOD]}`)}${tile(`${r.prs ?? 0} · ${r.issues ?? 0}`, "Propositions · tâches")}</div>
  <div class="badges"><span class="badge ${r.ci?.status === "failure" ? "ko" : ""}">${r.ci ? (r.ci.status === "success" ? "✅ Tests OK" : r.ci.status === "failure" ? "❗ Tests en échec" : "⏳ Tests en cours") : "Pas de tests automatiques"}</span>${r.private ? '<span class="badge">🔒 Privé</span>' : '<span class="badge">🌍 Public</span>'}${r.language ? `<span class="badge">${esc(r.language)}</span>` : ""}</div>
  <div class="accs">
    ${sec("rreq", "📬", "Demandes en attente", (r.prs ?? 0) + (r.issues ?? 0) ? `${r.prs ?? 0} · ${r.issues ?? 0}` : "", reqBlock(p, (r.pulls || []).map(x => ({ ...x, repo: r.name })), (r.issuesList || []).map(x => ({ ...x, repo: r.name })), r.prs ?? 0, r.issues ?? 0))}
    ${sec("rcom", "📝", "Derniers commits", "", `<ul class="list">${(r.recent || []).map(mm => `<li><a ${ext(mm.url)}><span class="t"><b>${esc(mm.msg)}</b><small>${esc(mm.author)} · ${rel(mm.date)}</small></span></a></li>`).join("") || '<li><span class="hint">Aucun commit récent.</span></li>'}</ul>`)}
    ${sec("rcode", "👥", "Qui écrit le code", "", contribHTML(au, p, "Qui écrit le code de ce dépôt ?"))}
    ${sec("ract", "📊", "Activité", "", `<div class="spark">${bars(r.series, p.col)}</div>`)}
  </div>
  <button class="btn" data-back>← Retour à ${esc(p.name)}</button>`;
}
function pendingHTML(p) {
  return `<div class="dh"><div class="dt">${emb(p, 46)}<div style="min-width:0"><h2>${esc(p.name)}</h2><span class="pill" style="--pc:var(--violet)">🚧 En construction</span></div></div><div class="dbtn"><button class="x" id="dx" aria-label="Fermer">${ic("close")}</button></div></div>
  <p class="hint">Ce projet a été ajouté depuis cette page, mais ses données ne sont pas encore lues. Pour que la maison soit terminée :</p>
  <ol class="steps"><li><span>Copiez la nouvelle configuration (bouton « Revoir les étapes »).</span></li><li><span>Collez-la dans le secret <b>HUB_PROJECTS</b> sur GitHub.</span></li><li><span>Lancez « Run workflow » : le village se met à jour en 1 à 2 minutes.</span></li></ol>
  <p class="hint">Dépôts prévus : ${(p.wanted || []).map(esc).join(", ") || "—"}</p>
  <div class="acts"><button class="btn main" id="reopenAdd">${ic("plus")}Revoir les étapes</button><button class="btn" data-rm="${esc(p.id)}">Retirer ce chantier</button></div>`;
}
function renderDrawer() {
  const d = $("#drawer"); if (!SEL) { d.hidden = true; return; }
  const { p, r } = SEL; d.hidden = false; d.style.setProperty("--c", p.col); const keep = d.scrollTop;
  d.innerHTML = p.pending ? pendingHTML(p) : r ? repoHTML(p, r) : projHTML(p); d.scrollTop = keep;
  $("#dx", d).onclick = deselect;
  const ed = $("#dedit", d); if (ed) ed.onclick = () => openEdit(p);
  $$("[data-r]", d).forEach(b => b.onclick = () => { const rr = p.repos.find(x => x.full === b.dataset.r); const c = chars.find(c => c.r === rr); if (c) c.hop = 12; select(p, rr); });
  $$("[data-back]", d).forEach(b => b.onclick = () => select(p, null));
  const note = $("#note", d); if (note) note.oninput = () => lsSet("rph.note." + p.id, note.value);
  $$("[data-rm]", d).forEach(b => b.onclick = () => { PENDING = PENDING.filter(q => q.id !== b.dataset.rm); lsSet("rph.pending", JSON.stringify(PENDING)); const i = P.findIndex(x => x.id === b.dataset.rm); if (i >= 0) P.splice(i, 1); SEL = null; d.hidden = true; layout(); renderHud(); });
  $$("[data-inbox]", d).forEach(b => b.onclick = () => openInbox(b.dataset.inbox, "pr"));
  $$("[data-team]", d).forEach(b => b.onclick = () => { if (!LOCALTEAM.includes(b.dataset.team)) LOCALTEAM.push(b.dataset.team); lsSet("rph.team", JSON.stringify(LOCALTEAM)); reclassify(); });
  $$("[data-unteam]", d).forEach(b => b.onclick = () => { LOCALTEAM = LOCALTEAM.filter(x => x !== b.dataset.unteam); lsSet("rph.team", JSON.stringify(LOCALTEAM)); reclassify(); });
  $$("details.acc", d).forEach(x => x.addEventListener("toggle", () => lsSet("rph.open." + x.dataset.sec, x.open ? "1" : "0")));
  $$("[data-opensec]", d).forEach(b => b.onclick = () => openSec(b.dataset.opensec));
  bindTodo(d, p); $$("[data-usage]", d).forEach(b => b.onclick = () => openUsageChoice(p));
  const ms = $("#mainsave", d);
  if (ms) {
    ms.onclick = () => { const v = $("#mainurl", d).value.trim(); if (v && !/^https?:\/\//i.test(v)) { $("#mainmsg", d).textContent = "Collez un lien complet, qui commence par https://"; return; } lsSet("rph.main." + p.id, v); refreshAll(); };
    const mr = $("#mainreset", d); if (mr) mr.onclick = () => { lsSet("rph.main." + p.id, ""); refreshAll(); };
    $("#mainperm", d).onclick = () => openConfig("Votre conversation principale est enregistrée sur cet appareil. Pour la retrouver partout, mettez à jour la configuration :");
  }
  $$("[data-setmain]", d).forEach(b => b.onclick = () => { lsSet("rph.main." + p.id, b.dataset.setmain); refreshAll(); });
}
document.addEventListener("click", e => { if (e.target.closest("#reopenAdd") && SEL) openAdd(SEL.p); });

/* ===================== FENÊTRES ===================== */
const layer = $("#layer");
function closeModal() { $$(".modal", layer).forEach(m => m.remove()); }
function modal(html) { closeModal(); const m = document.createElement("div"); m.className = "modal"; m.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">${html}</div>`; m.addEventListener("mousedown", e => { if (e.target === m) closeModal(); }); layer.appendChild(m); const x = $("[data-close]", m); if (x) x.onclick = closeModal; return m.firstElementChild; }
const shead = t => `<div class="sh"><h2>${t}</h2><button class="x" data-close aria-label="Fermer">${ic("close")}</button></div>`;
function openLink(url) { const a = document.createElement("a"); a.href = url; a.target = "_blank"; a.rel = "noopener noreferrer"; document.body.appendChild(a); a.click(); a.remove(); }

/* --- recherche --- */
function openSearch() {
  const items = [...P.map(p => ({ k: "p", t: p.name, s: p.pending ? "En construction" : `${p.repos.length} dépôt(s)`, p, h: p.name + " " + p.id })),
    ...REAL().flatMap(p => p.repos.map(r => ({ k: "r", t: r.name, s: p.name + " · " + rel(r.pushed), p, r, h: r.name + " " + p.name }))),
    ...REAL().flatMap(p => p.pulls.map(x => ({ k: "q", t: x.title, s: "Proposition · " + x.repo + "#" + x.n, url: x.url, p, h: x.title + " " + x.repo + " proposition demande pr" }))),
    ...SESS().map(s => ({ k: "s", t: s.title, s: "Conversation · " + s.p.name, url: s.url, p: s.p, h: s.title + " " + s.p.name + " conversation" }))];
  const sh = modal(`${shead("Rechercher")}<input id="q" class="fi" type="text" placeholder="Un projet, un dépôt, une conversation…" autocomplete="off"><div class="sr" id="sr" role="listbox"></div><p class="hint">↑ ↓ pour naviguer, Entrée pour ouvrir, Échap pour fermer.</p>`);
  const q = $("#q", sh), box = $("#sr", sh); let on = 0, list = [];
  const IC2 = { p: "🏠", r: "🧑‍💻", s: "💬", q: "🔀" };
  const draw = () => { const w = q.value.toLowerCase().split(/\s+/).filter(Boolean); list = items.filter(i => w.every(x => i.h.toLowerCase().includes(x))).slice(0, 40); on = Math.min(on, Math.max(0, list.length - 1));
    box.innerHTML = list.map((i, n) => `<button role="option" class="${n === on ? "on" : ""}" data-n="${n}"><span>${IC2[i.k]}</span><b>${esc(i.t)}</b><small>${esc(i.s)}</small></button>`).join("") || '<p class="hint">Aucun résultat.</p>';
    $$("button", box).forEach(b => b.onclick = () => go(list[+b.dataset.n])); const a = $(".on", box); if (a) a.scrollIntoView({ block: "nearest" }); };
  const go = i => { if (!i) return; closeModal(); if (i.k === "p") select(i.p, null); else if (i.k === "r") select(i.p, i.r); else openLink(i.url); };
  q.oninput = () => { on = 0; draw(); };
  q.onkeydown = e => { if (e.key === "ArrowDown") { on = Math.min(list.length - 1, on + 1); draw(); e.preventDefault(); } else if (e.key === "ArrowUp") { on = Math.max(0, on - 1); draw(); e.preventDefault(); } else if (e.key === "Enter") go(list[on]); };
  draw(); q.focus();
}

/* --- aide / légende --- */
function miniSprite(canvas, mode, extra) {
  const g = canvas.getContext("2d"); canvas.width = 24; canvas.height = 24; const prev = G; G = g; g.imageSmoothingEnabled = false;
  const fake = { p: { col: "#8b6bff" }, pi: 0, r: { ci: extra === "ci" ? { status: "failure" } : null, sessions: extra === "chat" ? [1] : [] }, mode, x: 12, y: 21, skin: "#f5c9a0", hair: "#6b3f1d", tone: 0, f: 4, dir: 1, moving: mode === "stroll", pause: mode === "work" ? 5 : 0, hop: 0 };
  drawChar(fake, 8, false); G = prev;
}
function openHelp() {
  const sh = modal(`${shead("Comment lire le village")}
    <p class="hint">Chaque <b>maison</b> est un projet. Chaque <b>petit personnage</b> est un « dépôt », c'est-à-dire un dossier de code de ce projet. Son comportement montre à quand remonte la dernière modification.</p>
    <div class="acts"><button class="btn main" id="goTour">${ic("play")}Lancer la visite guidée</button></div>
    <div class="legrow"><canvas data-m="work"></canvas><div><b>Il travaille, marteau en main</b><span>Du code a été enregistré il y a moins de 2 jours.</span></div></div>
    <div class="legrow"><canvas data-m="stroll"></canvas><div><b>Il se promène</b><span>Dernière modification il y a entre 2 et 14 jours.</span></div></div>
    <div class="legrow"><canvas data-m="sleep"></canvas><div><b>Il dort, avec des « z »</b><span>Rien depuis plus de 14 jours.</span></div></div>
    <div class="legrow"><canvas data-m="work" data-x="ci"></canvas><div><b>Point d'exclamation rouge</b><span>Les tests automatiques de ce dépôt échouent. Il faut y jeter un œil.</span></div></div>
    <div class="legrow"><canvas data-m="stroll" data-x="chat"></canvas><div><b>Bulle « … »</b><span>Une conversation avec Claude est liée à ce dépôt. Cliquez le personnage pour la reprendre.</span></div></div>
    <div class="legrow"><div class="ico">🦺</div><div><b>Visiteur au gilet orange et casque jaune</b><span>Un collaborateur externe a contribué au code de ce projet. Survolez-le pour voir son nom.</span></div></div>
    <div class="legrow"><div class="ico">💬</div><div><b>Bouton de conversation à droite de la plaque</b><span>Ouvre directement la conversation principale du projet. Vous la choisissez dans la fiche du projet.</span></div></div>
    <div class="legrow"><div class="ico">🔀</div><div><b>Bouton rose à gauche de la plaque</b><span>Nombre de propositions de modifications en attente. Cliquez pour les ouvrir et y répondre. La boîte aux lettres et les colis sont aussi cliquables.</span></div></div>
    <div class="legrow"><div class="ico">⭐</div><div><b>NIV et barre sous le nom</b><span>Le niveau monte avec le nombre de commits (sauvegardes de code) des 12 dernières semaines. La barre montre la progression vers le niveau suivant.</span></div></div>
    <div class="legrow"><div class="ico">📬</div><div><b>Boîte aux lettres, drapeau levé</b><span>Des propositions de modifications (pull requests) attendent une relecture.</span></div></div>
    <div class="legrow"><div class="ico">📦</div><div><b>Colis devant la maison</b><span>Un colis pour environ 3 tâches ouvertes (issues).</span></div></div>
    <div class="legrow"><div class="ico">🍂</div><div><b>Les couleurs du village changent avec la saison</b><span>Printemps rose et fleuri, été vert, automne orange avec des feuilles qui tombent, hiver enneigé. Elles suivent la date ; le bouton 🍂 en haut force une saison.</span></div></div>
    <div class="legrow"><div class="ico">🎏</div><div><b>Guirlande colorée sur la maison</b><span>Le projet a été modifié cette semaine.</span></div></div>
    <div class="legrow"><div class="ico">🌈</div><div><b>Arc-en-ciel</b><span>Tous les tests automatiques du projet sont au vert et il a été modifié cette semaine.</span></div></div>
    <div class="legrow"><div class="ico">🚚</div><div><b>Camion devant la porte</b><span>Un pipeline automatique a réussi ces dernières 24 heures.</span></div></div>
    <div class="legrow"><div class="ico">🎈</div><div><b>Ballon attaché à la cheminée</b><span>Une nouvelle version a été publiée ces 3 derniers jours.</span></div></div>
    <div class="legrow"><div class="ico">🌠</div><div><b>Étoile filante et onde verte</b><span>Activité en direct : du code ou une action d'utilisateur il y a moins d'une heure.</span></div></div>
    <div class="legrow"><div class="ico">🕸️</div><div><b>Volets fermés et toiles d'araignée</b><span>Aucune activité depuis plus de 30 jours.</span></div></div>
    <div class="legrow"><div class="ico">🧑</div><div><b>Personnages bleu clair à casquette</b><span>Utilisateurs de votre site, d'après la base de l'application (une fois l'usage connecté).</span></div></div>
    <div class="legrow"><div class="ico">✨</div><div><b>Étiquette NEW sur une plaque</b><span>Du nouveau depuis votre dernière visite.</span></div></div>
    <p class="hint">Survolez n'importe quel élément du village (drapeau, cheminée, fenêtres, lampadaire…) : une bulle explique ce qu'il signifie.</p>
    <div class="legrow"><div class="ico">🚩</div><div><b>Drapeau et fumée</b><span>Drapeau vert : actif cette semaine. Orange : actif ce mois-ci. Gris : endormi. Fumée et fenêtres allumées : activité très récente.</span></div></div>
    <div class="legrow"><div class="ico">🌧️</div><div><b>Nuage de pluie sur la maison</b><span>Au moins un dépôt du projet a des tests automatiques en échec.</span></div></div>
    <p class="hint">Astuces : Ctrl+K pour chercher, ← → pour passer d'un projet à l'autre, le bouton 🌗 change l'heure de la journée dans le village.</p>`);
  $$("canvas[data-m]", sh).forEach(c => miniSprite(c, c.dataset.m, c.dataset.x)); $("#goTour", sh).onclick = () => startTour();
}

/* --- visite guidée --- */
const TOUR_STEPS = {
  village: [
    { sel: ".plate", t: "Une maison = un projet", x: "La plaque donne le nom du projet. À gauche, ses demandes en attente ; à droite, sa conversation principale. Un clic sur la maison ouvre sa fiche." },
    { sel: "#hud", t: "Les chiffres du moment", x: "Commits, demandes à traiter et points à surveiller. Les pastilles cliquables ouvrent le détail." },
    { sel: "#btnDetail", t: "Simple ou détaillé", x: "Le village s'ouvre en mode simple. Le mode détaillé ajoute les petits repères liés à vos données." },
    { sel: "#btnHelp", t: "Besoin d'aide ?", x: "Ce bouton relance la visite de l'onglet où vous êtes. Les onglets Stats et Pro ont la leur." },
  ],
  stats: [
    { sel: "#per", t: "Choisir la période", x: "7 jours, 30 jours ou 12 semaines : tous les chiffres de la page s'adaptent." },
    { sel: ".kpis", t: "Les chiffres clés", x: "Commits, projets actifs, demandes en attente et dépôts suivis, en un coup d'œil." },
    { sel: ".hsrow", t: "Activité et alertes", x: "À gauche, les commits par jour. À droite, ce qui mérite votre attention." },
    { sel: "#stMore", t: "Plus de détails", x: "Calendrier, classement des dépôts, équipe, usage des sites et langages : tout est dans cette fenêtre." },
  ],
  pro: [
    { sel: ".ptabs", t: "Votre espace de travail", x: "Chaque onglet regroupe un métier : pilotage, commercial, stratégie, finance, documents…" },
    { sel: '.ptabs button[title="Pilotage"]', t: "Commencez par Pilotage", x: "« Aujourd'hui » n'affiche que l'urgent. Le reste attend sans vous surcharger." },
    { sel: '.ptabs button[title="Commercial"]', t: "Aucun mail ne part sans vous", x: "Les mails sont préparés, vous les validez, puis ils vont dans vos brouillons Gmail." },
  ],
};
let TOURING = false, TOUR_END = null;
const curView = () => document.body.classList.contains("inpro") ? "pro" : $("#sv") && !$("#sv").hidden ? "stats" : "village";
function maybeTour(v) {   // une seule fois par onglet, à la première visite
  if (TOURING || lsGet("rph.tour." + v, "") === "1" || (v === "village" && lsGet("rph.tour", "") === "1")) return;
  setTimeout(() => { if (!TOURING && curView() === v && !$(".modal", layer)) startTour(v); }, v === "village" ? 2200 : 900);
}
function startTour(view) {
  if (typeof view !== "string") view = curView();
  if (TOURING) return; TOURING = true; closeModal(); deselect();
  const steps = TOUR_STEPS[view] || TOUR_STEPS.village;
  let i = 0; const spot = document.createElement("div"), dim = document.createElement("div"), card = document.createElement("div");
  spot.className = "spot"; dim.className = "tdim"; card.className = "tcard"; layer.append(dim, spot, card);
  const finish = silent => { spot.remove(); dim.remove(); card.remove(); document.removeEventListener("keydown", key, true); if (!silent) { lsSet("rph.tour." + view, "1"); if (view === "village") lsSet("rph.tour", "1"); } TOURING = false; TOUR_END = null; }, end = () => finish(false); TOUR_END = () => finish(true);
  const key = e => { if (e.key === "Escape") { end(); e.stopPropagation(); } else if (e.key === "ArrowRight") go(1); else if (e.key === "ArrowLeft") go(-1); };
  document.addEventListener("keydown", key, true);
  function go(d) { i = Math.max(0, Math.min(steps.length - 1, i + d)); show(); }
  function show() {
    while (steps[i].sel && !($(steps[i].sel)?.getClientRects().length) && i < steps.length - 1) i++;
    const s = steps[i], el = s.sel && $(s.sel), last = i === steps.length - 1;
    card.innerHTML = `<h3>${esc(s.t)}</h3><p>${esc(s.x)}</p><div class="tnav"><div class="dots">${steps.map((_, n) => `<i class="${n === i ? "on" : ""}"></i>`).join("")}</div><button class="btn" id="ts">${last ? "Fermer" : "Passer"}</button>${i ? '<button class="btn" id="tp">Précédent</button>' : ""}<button class="btn main" id="tn">${last ? "Terminer" : "Suivant"}</button></div>`;
    $("#tn", card).onclick = () => last ? end() : go(1); const p = $("#tp", card); if (p) p.onclick = () => go(-1); const sk = $("#ts", card); if (sk) sk.onclick = end;
    const W = innerWidth, H = innerHeight, cw = card.offsetWidth || 340, ch = card.offsetHeight || 160;
    if (el) { const r = el.getBoundingClientRect(), pad = 6; dim.style.display = "none"; spot.style.display = "block"; Object.assign(spot.style, { left: r.left - pad + "px", top: r.top - pad + "px", width: r.width + pad * 2 + "px", height: r.height + pad * 2 + "px" });
      const below = r.bottom + ch + 24 < H, top = below ? r.bottom + 16 : Math.max(12, r.top - ch - 16); card.style.top = top + "px"; card.style.left = Math.max(12, Math.min(W - cw - 12, r.left + r.width / 2 - cw / 2)) + "px"; card.style.transform = "";
    } else { spot.style.display = "none"; dim.style.display = "block"; card.style.top = Math.max(12, H / 2 - ch / 2) + "px"; card.style.left = Math.max(12, W / 2 - cw / 2) + "px"; }
  }
  show();
}

/* --- demandes en attente : une boîte aux lettres par projet --- */
function openInbox(pid = "all", tab = "pr", opt = {}) {
  const one = REAL().find(p => p.id === pid);
  if (one && tab === "pr" && !one.prs && one.issues) tab = "is";
  const st = { pid, tab, only: opt.min ? 30 : 0, lim: {} }, sh = modal(`<div id="inb" class="inbx"></div>`), box = $("#inb", sh);
  const PRB = [["old", "Plus de 30 jours", d => d > 30], ["mid", "De 1 à 4 semaines", d => d > 7 && d <= 30], ["new", "Moins d'une semaine", d => d <= 7]];
  const ISB = [["new", "Actives cette semaine", d => d <= 7], ["mid", "Actives ce mois-ci", d => d > 7 && d <= 30], ["old", "Sans activité depuis plus de 30 jours", d => d > 30]];
  const dayOf = x => ageDays(st.tab === "pr" ? x.created : x.updated), age = x => st.tab === "pr" ? rel(x.created).replace("il y a ", "") : "maj " + rel(x.updated);
  const rowHTML = (x, p, showP) => `<li><a ${ext(x.url)} style="--c:${p.col}">${emb(p, 22)}<span class="t"><b>${esc(x.title)}</b><small><span>${showP ? `${esc(p.name)} · ` : ""}<span class="iq-repo">${esc(x.repo)} #${x.n}</span> · <span class="iq-age${st.tab === "pr" && ageDays(x.created) > 30 ? " old" : ""}">${esc(age(x))}</span>${x.by && !ME.has(lower(x.by)) ? ` · par ${esc(x.by)}` : ""}${x.draft ? " · brouillon" : ""}${x.reviewers?.some(r => ME.has(lower(r))) ? ' · <b class="warnt">votre avis est demandé</b>' : ""}${x.comments ? ` · ${x.comments} commentaire${x.comments > 1 ? "s" : ""}` : ""}</span></small></span>${ic("ext")}</a></li>`;
  const draw = () => {
    const RP = REAL(), cnt = p => st.tab === "pr" ? p.prs : p.issues, tot = RP.reduce((s, p) => s + cnt(p), 0), cur = RP.find(p => p.id === st.pid);
    const all = (cur ? [cur] : RP).flatMap(p => (st.tab === "pr" ? p.pulls : p.issuesL).map(x => ({ ...x, _p: p }))), B = st.tab === "pr" ? PRB : ISB;
    const groups = B.map(([k, label, f]) => ({ k, label, items: all.filter(x => f(dayOf(x))).sort((x, y) => st.tab === "pr" ? x.created.localeCompare(y.created) : y.updated.localeCompare(x.updated)) })).filter(g => g.items.length);
    const shownG = st.only && st.tab === "pr" ? groups.filter(g => g.k === "old") : groups;
    const hidden = cur ? Math.max(0, cnt(cur) - all.length) : 0;
    const secHTML = g => { const n = st.lim[g.k] || 10; return `<section class="ig"><h3>${esc(g.label)} <span>${g.items.length}</span></h3><ul class="list wrapt">${g.items.slice(0, n).map(x => rowHTML(x, x._p, !cur)).join("")}</ul>${g.items.length > n ? `<button class="hmini" data-more="${g.k}">Afficher la suite (${g.items.length - n})</button>` : ""}</section>`; };
    const nav = `<nav class="inav" aria-label="Projets"><button data-pid="all" aria-current="${st.pid === "all"}"><span class="nm">Tous les projets</span><b>${tot}</b></button>${RP.map(p => `<button data-pid="${esc(p.id)}" aria-current="${st.pid === p.id}">${emb(p, 18)}<span class="nm">${esc(p.name)}</span><b>${cnt(p)}</b></button>`).join("")}</nav>
      <select class="isel" aria-label="Projet"><option value="all"${st.pid === "all" ? " selected" : ""}>Tous les projets (${tot})</option>${RP.map(p => `<option value="${esc(p.id)}"${st.pid === p.id ? " selected" : ""}>${esc(p.name)} (${cnt(p)})</option>`).join("")}</select>`;
    box.innerHTML = `${shead(cur ? esc(cur.name) : "Demandes en attente")}
      <div class="ibody">${nav}<div class="imain">
        <div class="itabs" role="tablist"><button role="tab" data-t="pr" aria-selected="${st.tab === "pr"}">Propositions <b>${cur ? cur.prs : RP.reduce((s, p) => s + p.prs, 0)}</b></button><button role="tab" data-t="is" aria-selected="${st.tab === "is"}">Tâches <b>${cur ? cur.issues : RP.reduce((s, p) => s + p.issues, 0)}</b></button></div>
        ${st.only && st.tab === "pr" ? `<p class="ihint">Seules les propositions de plus de 30 jours sont affichées. <button class="hlnk" id="iall">Voir toutes les propositions</button></p>` : ""}
        ${shownG.map(secHTML).join("") || '<p class="hint">Rien en attente ici.</p>'}
        ${cur && hidden && !st.only ? `<p class="hint">${hidden} autre(s) non listée(s) ici (seules ${st.tab === "pr" ? "les 15 plus anciennes propositions" : "les 15 tâches les plus récentes"} de chaque dépôt sont chargées). Tout voir sur GitHub : ${cur.repos.filter(r => (st.tab === "pr" ? r.prs : r.issues) > 0).map(r => `<a ${ext(r.url + (st.tab === "pr" ? "/pulls" : "/issues"))}>${esc(r.name)}</a>`).join(", ")}.</p>` : ""}
      </div></div>`;
    $("[data-close]", box).onclick = closeModal;
    $$("[data-t]", box).forEach(b => b.onclick = () => { st.tab = b.dataset.t; st.lim = {}; draw(); });
    $$(".inav [data-pid]", box).forEach(b => b.onclick = () => { st.pid = b.dataset.pid; st.lim = {}; draw(); });
    const sl = $(".isel", box); sl.onchange = () => { st.pid = sl.value; st.lim = {}; draw(); };
    $$("[data-more]", box).forEach(b => b.onclick = () => { st.lim[b.dataset.more] = (st.lim[b.dataset.more] || 10) + 15; draw(); });
    const ia = $("#iall", box); if (ia) ia.onclick = () => { st.only = 0; draw(); };
  };
  draw();
}

/* --- collaborateurs externes --- */
function reclassify() { P.forEach(prep); layout(); refreshAll(); if (REDUCE) frame(); }
function openContrib() {
  const ex = extHumans().sort((a, b) => b.c - a.c);
  const sh = modal(`${shead("Contributeurs externes au code")}
    <p class="hint">Personnes qui ne sont ni vous, ni dans votre équipe, ni des robots, et qui ont écrit du code ces 12 dernières semaines. Les commits indiqués couvrent ${PLABEL[PERIOD]}.</p>
    ${ex.length ? `<ul class="list">${ex.map(a => `<li class="two"><div class="who">${av(a)}<span class="t"><b>${esc(a.name || a.login)}</b><small>${a.c} commit${a.c > 1 ? "s" : ""} sur ${PLABEL[PERIOD]} · ${esc([...new Set(a.projects)].join(", "))} · ${rel(a.last)}</small></span></div><button class="hmini" data-team="${esc(lower(a.login || a.name))}">C'est l'équipe</button></li>`).join("")}</ul>` : '<p class="warn" style="--w:var(--mint)">✅ Aucun collaborateur externe détecté : tout est écrit par vous, votre équipe ou des robots.</p>'}
    <div class="acts"><button class="btn" id="cperm">Rendre l'équipe permanente</button></div>`);
  $$("[data-team]", sh).forEach(b => b.onclick = () => { if (!LOCALTEAM.includes(b.dataset.team)) LOCALTEAM.push(b.dataset.team); lsSet("rph.team", JSON.stringify(LOCALTEAM)); reclassify(); openContrib(); });
  $("#cperm", sh).onclick = () => openConfig("Les personnes marquées « équipe » sont enregistrées sur cet appareil. Pour les garder partout :");
}

/* --- conversations --- */
function openConvs() {
  const sh = modal(`${shead("Conversations")}
    <h3>Principale de chaque projet</h3>
    <ul class="list">${REAL().map(p => { const m = mainOf(p), inner = `${emb(p, 26)}<span class="t"><b>${esc(p.name)}</b><small>${m ? esc((m.title || "Conversation Claude") + " · " + m.src) : "Aucune conversation principale : cliquez pour en choisir une"}</small></span>${m ? ic("ext") : ""}`;
      return `<li class="two">${m ? `<a ${ext(m.url)} style="--c:${p.col}">${inner}</a>` : `<button data-def="${esc(p.id)}" style="--c:${p.col}">${inner}</button>`}<button class="hmini" data-def="${esc(p.id)}">Changer</button></li>`; }).join("")}</ul>
    <h3>Dernières conversations, tous agents</h3>
    <ul class="list">${SESS().slice(0, 6).map(s => `<li><a ${ext(s.url)} style="--c:${s.p.col}">${emb(s.p, 22)}<span class="t"><b>${esc(s.title)}</b><small>${esc(s.p.name)} · ${rel(s.date)}</small></span>${ic("ext")}</a></li>`).join("") || '<li><span class="hint">Aucune conversation détectée.</span></li>'}</ul>`);
  $$("[data-def]", sh).forEach(b => b.onclick = () => { closeModal(); $("#tabVillage").click(); select(P.find(p => p.id === b.dataset.def), null); setTimeout(() => { const m = $("#mainc"); if (m) { const ac = m.closest("details.acc"); if (ac) ac.open = true; m.scrollIntoView({ block: "start" }); const dt = $("details", m); if (dt) dt.open = true; } }, 80); });
}

/* --- configuration (rendre permanent) --- */
function fullConfig(extra) {
  const team = [...new Set([...(D.team || []), ...LOCALTEAM])];
  const strip = p => { const e = EDITS[p.id] || {}, o = { id: p.id, name: p.name, emoji: p.emoji || "🚀", color: p.color, description: p.description || "", next: p.next || "", links: p.links || [], repos: e.repos || p.repos.map(r => r.full) };
    if (p.logo) o.logo = p.logo; if (p.logoUrl) o.logoUrl = p.logoUrl; if (p.usage) o.usage = p.usage; if (p.deadline) o.deadline = p.deadline; if (p.renewals?.length) o.renewals = p.renewals; const mn = lsGet("rph.main." + p.id, "") || p.main; if (mn) o.main = mn; if (p.team?.length) o.team = p.team; return o; };
  const pend = PENDING.filter(q => q.id !== extra?.id).map(q => ({ id: q.id, name: q.name, emoji: q.emoji || "🚀", color: q.color, description: q.description || "", next: "", links: [], repos: q.repos, ...(q.logo ? { logo: q.logo } : {}), ...(q.deadline ? { deadline: q.deadline } : {}), ...(q.renewals?.length ? { renewals: q.renewals } : {}) }));
  return { ...(D.me?.length ? { me: D.me } : {}), ...(team.length ? { team } : {}), ...(D.hub && Object.keys(D.hub).length ? { hub: D.hub } : {}), projects: [...REAL().map(strip), ...pend, ...(extra ? [extra] : [])] };
}
const stepsHTML = (cfg, unk = []) => `<ol class="steps"><li><span>Copiez la configuration complète</span><button class="btn" id="acopy">${ic("copy")}Copier</button></li>
  <li><span>Collez-la dans le secret <b>HUB_PROJECTS</b></span><a class="btn" ${ext(`https://github.com/${HUBREPO}/settings/secrets/actions/HUB_PROJECTS`)}>${ic("ext")}Ouvrir</a></li>
  <li><span>Lancez la mise à jour (Run workflow)</span><a class="btn" ${ext(`https://github.com/${HUBREPO}/actions/workflows/sync.yml`)}>${ic("ext")}Ouvrir</a></li></ol>
  ${unk.length ? `<p class="warn">Le propriétaire <b>${unk.map(esc).join(", ")}</b> n'est pas encore lu par le hub. Créez un token en lecture seule pour lui et ajoutez-le comme secret <b>HUB_TOKEN_${esc(unk[0].split("-")[0].toUpperCase())}</b>, puis déclarez-le dans le workflow (le README explique comment).</p>` : ""}
  <pre class="json" id="ajson">${esc(cfg)}</pre>`;
function bindSteps(sh, cfg) {
  const copy = $("#acopy", sh); if (!copy) return;
  copy.onclick = async () => { try { await navigator.clipboard.writeText(cfg); copy.textContent = "Copié ✓"; } catch { const r = document.createRange(); r.selectNodeContents($("#ajson", sh)); const s = getSelection(); s.removeAllRanges(); s.addRange(r); copy.textContent = "Sélectionné, faites Ctrl+C"; } };
}
function openConfig(intro) {
  const cfg = JSON.stringify(fullConfig(), null, 2);
  const sh = modal(`${shead("Rendre permanent")}<p class="hint">${esc(intro || "Ces réglages sont enregistrés sur cet appareil. Pour les garder partout, mettez à jour la configuration :")}</p>${stepsHTML(cfg)}`); bindSteps(sh, cfg);
}

/* --- choix des dépôts : liste, collage de liens, puces --- */
function repoPicker(host, initial, selfId) {
  let sel = [...initial]; const cat = D.catalog || [], owner = new Map();
  REAL().forEach(p => p.repos.forEach(r => owner.set(lower(r.full), p)));
  host.innerHTML = `<div class="rchips" id="rpc"></div>
    <input id="rpi" class="fi" type="text" autocomplete="off" placeholder="Collez un lien, « propriétaire/nom » ou une commande git clone, puis Entrée">
    <p class="hint" id="rpe" role="status"></p>
    ${cat.length ? `<details open><summary class="hint" style="cursor:pointer">Choisir dans mes dépôts (${cat.length})</summary><input id="rps" class="fi" type="text" placeholder="Filtrer la liste…" style="margin:8px 0"><div class="rplist" id="rpl"></div></details>` : '<p class="hint">Astuce : après la prochaine mise à jour, la liste de tous vos dépôts apparaîtra ici pour choisir d\'un clic.</p>'}`;
  const chips = $("#rpc", host), err = $("#rpe", host), inp = $("#rpi", host), has = f => sel.some(x => lower(x) === lower(f));
  function drawChips() {
    chips.innerHTML = sel.map(f => `<span class="rchip" title="${esc(f)}">${esc(f.split("/")[0])}/<b>${esc(f.split("/")[1])}</b><button type="button" data-x="${esc(f)}" aria-label="Retirer ${esc(f)}">×</button></span>`).join("") || '<span class="hint">Aucun dépôt choisi pour l\'instant.</span>';
    $$("[data-x]", chips).forEach(b => b.onclick = () => { sel = sel.filter(x => x !== b.dataset.x); drawChips(); drawList(); });
  }
  function add(txt) { const { out, bad } = parseRepos(txt); let n = 0; out.forEach(f => { if (!has(f)) { sel.push(f); n++; } }); err.textContent = bad.length ? "Non reconnu : " + bad.join(", ") : out.length && !n ? "Déjà dans la liste." : ""; drawChips(); drawList(); return n; }
  inp.addEventListener("paste", e => { const t = (e.clipboardData || window.clipboardData)?.getData("text"); if (t) { e.preventDefault(); add(t); inp.value = ""; } });
  inp.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); add(inp.value); inp.value = ""; } });
  inp.addEventListener("blur", () => { if (inp.value.trim()) { add(inp.value); inp.value = ""; } });
  function drawList() {
    const l = $("#rpl", host); if (!l) return; const q = lower($("#rps", host).value);
    l.innerHTML = cat.filter(r => !r.archived && (!q || lower(r.full + " " + r.desc).includes(q))).slice(0, 80).map(r => { const on = has(r.full), o = owner.get(lower(r.full)), dis = o && o.id !== selfId;
      return `<button type="button" class="rp${on ? " on" : ""}" data-f="${esc(r.full)}" ${dis ? "disabled" : ""}><span class="rpm">${on ? "✓" : "+"}</span><span class="t"><b>${esc(r.full)}</b><small>${r.private ? "🔒 " : ""}${esc(r.desc || r.language || "")}${dis ? " · déjà dans " + esc(o.name) : ""}</small></span></button>`; }).join("") || '<p class="hint">Aucun dépôt ne correspond.</p>';
    $$("[data-f]", l).forEach(b => b.onclick = () => { const f = b.dataset.f; sel = has(f) ? sel.filter(x => lower(x) !== lower(f)) : [...sel, f]; drawChips(); drawList(); });
  }
  const rs = $("#rps", host); if (rs) rs.oninput = drawList;
  drawChips(); drawList();
  return { get: () => { if (inp.value.trim()) { add(inp.value); inp.value = ""; } return sel; } };
}

/* --- formulaire projet (ajout et modification) --- */
const SWATCH = ["#19c3b1", "#ff7ab6", "#ffb23f", "#8b6bff", "#4aa8ff", "#7ae25c", "#ff6b6b", "#c084fc"];
const LOGOS = ["site", "initial", ...Object.keys(EMB)];
const formHTML = init => `<div class="field"><label for="fn">Nom du projet</label><input id="fn" class="fi" type="text" value="${esc(init.name || "")}" placeholder="Ex. Mon appli de recettes" maxlength="60"></div>
  <div class="field"><label>Logo</label><div class="logos" id="flogos"></div></div>
  <div class="field"><label>Couleur de la maison</label><div class="hsw" id="fsw"></div></div>
  <div class="field"><label for="flu">Adresse du logo (facultatif)</label><input id="flu" class="fi" type="url" inputmode="url" value="${esc(init.logoUrl || "")}" placeholder="https://mon-site.fr/logo.png"><p class="hint">Un lien vers l'image, ou vers le site. Sans adresse, le hub utilise l'icône du site déclaré sur GitHub. Le logo apparaît à la prochaine mise à jour.</p></div>
  <div class="field"><label for="fd">Description (facultatif)</label><input id="fd" class="fi" type="text" value="${esc(init.description || "")}"></div>
  <div class="field"><label for="fdd">Échéance importante (facultatif)</label><div class="row3"><input id="fdd" class="fi" type="date" value="${esc(init.deadline?.date || "")}"><input id="fdl" class="fi" type="text" placeholder="Ex. Mariage, lancement" value="${esc(init.deadline?.label || "")}"></div></div>
  <div class="field"><label for="frn">Renouvellements (un par ligne : libellé | AAAA-MM-JJ | coût)</label><textarea id="frn" rows="2" placeholder="Domaine mon-site.fr | 2027-03-01 | 12 €">${esc((init.renewals || []).map(r => [r.label, r.date, r.cost || ""].filter((x, i) => i < 2 || x).join(" | ")).join("\n"))}</textarea></div>
  <div class="field"><label>Dépôts GitHub du projet</label><div id="frepos"></div></div>`;
function bindForm(sh, init, selfId, repos) {
  let color = init.color || SWATCH[3], logo = init.logo || (init.favicon ? "site" : "initial");
  const drawLogos = () => { $("#flogos", sh).innerHTML = LOGOS.filter(kk => kk !== "site" || init.favicon).map(kk => { const nm = kk === "initial" ? "Initiale" : kk === "site" ? "Logo du site" : EMBNAME[kk]; return `<button type="button" data-l="${kk}" aria-pressed="${kk === logo}" title="${nm}">${emb({ id: "x", name: $("#fn", sh).value || "?", col: tune(color), logo: kk, favicon: init.favicon }, 34)}<span>${nm}</span></button>`; }).join("");
    $$("[data-l]", sh).forEach(b => b.onclick = () => { logo = b.dataset.l; drawLogos(); }); };
  const drawSw = () => { const all = SWATCH.includes(color) ? SWATCH : [color, ...SWATCH]; $("#fsw", sh).innerHTML = all.map((c, n) => `<button type="button" style="background:${c}" data-c="${c}" aria-label="Couleur ${n + 1}" aria-pressed="${c === color}"></button>`).join("");
    $$("[data-c]", sh).forEach(b => b.onclick = () => { color = b.dataset.c; drawSw(); drawLogos(); }); };
  drawLogos(); drawSw(); $("#fn", sh).addEventListener("input", drawLogos);
  const picker = repoPicker($("#frepos", sh), repos, selfId);
  return { values: () => ({ name: $("#fn", sh).value.trim(), color, logo, logoUrl: /^https:\/\//i.test($("#flu", sh).value.trim()) ? $("#flu", sh).value.trim() : "", description: $("#fd", sh).value.trim(), deadline: $("#fdd", sh).value ? { date: $("#fdd", sh).value, label: $("#fdl", sh).value.trim() } : null, renewals: parseRenewals($("#frn", sh).value), repos: picker.get() }) };
}
function openAdd(existing) {
  const init = existing ? { id: existing.id, name: existing.name, color: existing.orig?.color || existing.color, logo: useSite(existing) ? "site" : existing.logo, logoUrl: existing.logoUrl, favicon: existing.favicon, description: existing.description } : {};
  const sh = modal(`${shead(existing ? "Revoir l'ajout du projet" : "Ajouter un projet")}
    <p class="hint">Pour votre sécurité, cette page ne peut pas modifier vos secrets GitHub. Elle prépare la configuration, vous la collez en 3 clics, et un chantier apparaît dans le village en attendant.</p>
    ${formHTML(init)}<p id="aerr" class="warn" hidden></p><div class="acts"><button class="btn main" id="agen">Préparer la configuration</button></div><div id="aout"></div>`);
  const F = bindForm(sh, init, existing?.id, existing?.wanted || []);
  $("#agen", sh).onclick = () => {
    const v = F.values(), err = $("#aerr", sh); err.hidden = true;
    if (!v.name) { err.textContent = "Donnez un nom au projet."; err.hidden = false; return; }
    if (!v.repos.length) { err.textContent = "Ajoutez au moins un dépôt (choisissez-en un dans la liste ou collez un lien)."; err.hidden = false; return; }
    let id = existing?.id || v.name.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "projet";
    if (!existing) { let n = 2; const b = id; while (P.some(p => p.id === id)) id = b + "-" + n++; }
    const proj = { id, name: v.name, emoji: "🚀", color: v.color, logo: v.logo, ...(v.logoUrl ? { logoUrl: v.logoUrl } : {}), description: v.description, next: "", links: [], repos: v.repos, ...(v.deadline ? { deadline: v.deadline } : {}), ...(v.renewals.length ? { renewals: v.renewals } : {}) };
    const cfg = JSON.stringify(fullConfig(proj), null, 2), known = new Set(REAL().flatMap(p => p.repos.map(r => r.full.split("/")[0].toLowerCase())));
    const unk = [...new Set(v.repos.map(r => r.split("/")[0]))].filter(o => !known.has(o.toLowerCase()));
    $("#aout", sh).innerHTML = `${stepsHTML(cfg, unk)}<p class="hint">🚧 Un chantier a été posé dans le village en attendant la mise à jour. Vous pouvez le retirer depuis sa fiche.</p>`; bindSteps(sh, cfg);
    PENDING = PENDING.filter(q => q.id !== id); PENDING.push({ id, name: v.name, emoji: "🚀", color: v.color, logo: v.logo, description: v.description, repos: v.repos, deadline: v.deadline || undefined, renewals: v.renewals }); lsSet("rph.pending", JSON.stringify(PENDING));
    const np = mkPending(PENDING[PENDING.length - 1]); prep(np); const pi = P.findIndex(p => p.id === id && p.pending); if (pi >= 0) P[pi] = np; else P.push(np); layout(); renderHud(); if (REDUCE) frame();
    $("#aout", sh).scrollIntoView({ behavior: "smooth", block: "nearest" });
  };
  $("#fn", sh).focus();
}
function openEdit(p) {
  const o = p.orig, auto = embKey({ id: p.id, name: o.name, logo: o.logo }) || "initial", init = { id: p.id, name: p.name, color: p.color, logo: useSite(p) ? "site" : embKey(p) || "initial", logoUrl: p.logoUrl, favicon: p.favicon, description: p.description || "", deadline: p.deadline, renewals: p.renewals };
  const repos0 = EDITS[p.id]?.repos || p.repos.map(r => r.full);
  const sh = modal(`${shead("Modifier le projet")}
    <p class="hint">Le nom, le logo et la couleur changent tout de suite sur cet appareil. La liste des dépôts, elle, se met à jour au prochain rafraîchissement. Pour tout garder partout, mettez ensuite la configuration à jour.</p>
    ${formHTML(init)}<p id="aerr" class="warn" hidden></p><div class="acts"><button class="btn main" id="esave">Enregistrer</button><button class="btn" id="ereset">Rétablir l'original</button></div><div id="aout"></div>`);
  const F = bindForm(sh, init, p.id, repos0);
  $("#esave", sh).onclick = () => {
    const v = F.values(), err = $("#aerr", sh); err.hidden = true;
    if (!v.name) { err.textContent = "Le nom ne peut pas être vide."; err.hidden = false; return; }
    if (!v.repos.length) { err.textContent = "Un projet doit garder au moins un dépôt."; err.hidden = false; return; }
    const e = {}; if (v.name !== o.name) e.name = v.name; if (v.color !== o.color) e.color = v.color; if (v.logo !== auto) e.logo = v.logo; if ((v.logoUrl || "") !== (o.logoUrl || "")) e.logoUrl = v.logoUrl; if (v.description !== (o.description || "")) e.description = v.description;
    if (JSON.stringify(v.deadline || null) !== JSON.stringify(o.deadline || null)) e.deadline = v.deadline; if (JSON.stringify(v.renewals) !== JSON.stringify(o.renewals || [])) e.renewals = v.renewals;
    const r0 = p.repos.map(r => r.full); if (JSON.stringify([...v.repos].map(lower).sort()) !== JSON.stringify([...r0].map(lower).sort())) e.repos = v.repos;
    if (Object.keys(e).length) EDITS[p.id] = e; else delete EDITS[p.id]; saveEdits(); reclassify();
    const cfg = JSON.stringify(fullConfig(), null, 2);
    $("#aout", sh).innerHTML = `<p class="hint">✅ Enregistré sur cet appareil.${e.repos ? " Les dépôts ajoutés ou retirés apparaîtront après la mise à jour de la configuration." : ""}</p>${stepsHTML(cfg)}`; bindSteps(sh, cfg);
    $("#aout", sh).scrollIntoView({ behavior: "smooth", block: "nearest" });
  };
  $("#ereset", sh).onclick = () => { delete EDITS[p.id]; saveEdits(); reclassify(); closeModal(); };
}

/* ===================== USAGE, SANTÉ, ALERTES, ÉCHÉANCES ===================== */
const fmtN = n => new Intl.NumberFormat("fr-FR").format(n);
const fmtB = b => b > 1e9 ? (b / 1e9).toFixed(1) + " Go" : b > 1e6 ? (b / 1e6).toFixed(1) + " Mo" : Math.max(1, Math.round(b / 1e3)) + " Ko";
const UST = { used: ["Utilisé", "var(--mint)"], low: ["Peu utilisé", "var(--warn)"], none: ["Pas utilisé", "#8d8ab8"], na: ["Surveillé", "#8d8ab8"] };
const UERR = { "no-key": "La clé de lecture (secret GitHub HUB_USAGE_KEY) est absente.", "http-400": "La base a refusé la clé de lecture, ou la fonction hub_stats est incomplète.", "http-401": "La clé publique du site est refusée.", "http-403": "Accès refusé par la base.", "http-404": "La fonction hub_stats n'existe pas encore dans la base : exécutez le script SQL.", fetch: "Connexion à la base impossible." };
const onlyNoKey = d => { const e = d?.errors ? Object.values(d.errors) : d?.error ? [d.error] : []; return e.length > 0 && e.every(x => x === "no-key"); };
const usageState = p => !p.usage ? "none" : !p.usageData ? "wait" : p.usageData.ok ? "ok" : onlyNoKey(p.usageData) ? "none" : "error";
const cap = x => x.charAt(0).toUpperCase() + x.slice(1);
const SRCN = { supabase: "Base Supabase", endpoint: "API", uptimerobot: "UptimeRobot", sentry: "Sentry", betterstack: "Better Stack" };
const NOKEY = { supabase: "le secret HUB_USAGE_KEY", endpoint: "le secret HUB_USAGE_TOKEN", uptimerobot: "le secret HUB_UPTIMEROBOT_KEY", sentry: "le secret HUB_SENTRY_TOKEN", betterstack: "les secrets HUB_BETTERSTACK_USER et HUB_BETTERSTACK_PASS" };
const srcErr = (k, e) => `${SRCN[k] || k} : ` + (e === "no-key" ? `il manque ${NOKEY[k] || "la clé"}.` : e === "http-401" || e === "http-403" ? "accès refusé, vérifiez la clé et ses droits." : e === "http-404" ? (k === "supabase" ? "la fonction hub_stats n'existe pas encore dans la base : exécutez le script SQL." : "adresse introuvable, vérifiez la configuration.") : e === "http-400" ? (k === "supabase" ? "clé de lecture refusée ou fonction incomplète." : "requête refusée, vérifiez la configuration (adresse, nom de la source).") : /^api-/.test(e || "") ? `refus de l'API (${e.slice(4)}).` : "connexion impossible.");
const usageErrText = p => { const d = p.usageData; const errs = d?.errors || (d?.error ? { [Object.keys(p.usage || {})[0] || "supabase"]: d.error } : {}); return Object.entries(errs).filter(([, e]) => e !== "no-key").map(([k, e]) => srcErr(k, e)); };
const uptAvg = u => { const r = (u.upt || []).map(m => m.ratio30).filter(x => x != null); return r.length ? r.reduce((a, b) => a + b, 0) / r.length : null; };
const UPST = { 2: ["En ligne", "var(--mint)"], 8: ["Semble hors ligne", "var(--warn)"], 9: ["Hors ligne", "var(--bad)"], 0: ["En pause", "#8d8ab8"], 1: ["Pas encore vérifié", "#8d8ab8"] };
function usageOf(p) {
  const u = p.ud; if (!u) return null;
  const ev = u.events || zeros(84), us = u.users, S = u.sources || {}, has = u.hasEvents !== false && (u.hasEvents || !!us || (u.tables || []).length > 0);
  const ev7 = sum(ev, 7), ev30 = sum(ev, 30), a7 = us ? us.active7 : null, a30 = us ? us.active30 : null;
  return { ev, ev7, ev30, evP: cP(ev), evPrev: cPrev(ev), evLabel: u.eventsLabel || "données saisies", has, a7, a30, users: us, last: u.last, src: S, errs: u.errors || {},
    st: !has ? "na" : (ev7 > 0 || a7 > 0) ? "used" : (ev30 > 0 || a30 > 0) ? "low" : "none", days30: ev.slice(-30).filter(v => v > 0).length,
    tables: [...(u.tables || [])].sort((a, b) => b.rows - a.rows), bytes: u.dbBytes || 0, total: (u.tables || []).reduce((s, t) => s + t.rows, 0),
    upt: S.uptimerobot?.monitors || null, sen: S.sentry || null, bs: S.betterstack || null, crowd: us ? Math.min(14, a7) : (S.supabase || S.endpoint) ? Math.min(8, Math.ceil(ev7 / 3)) : 0 };
}
function copyTo(btn, text, pre) {
  btn.onclick = async () => { try { await navigator.clipboard.writeText(text); btn.textContent = "Copié ✓"; } catch { if (pre) { const r = document.createRange(); r.selectNodeContents(pre); const s = getSelection(); s.removeAllRanges(); s.addRange(r); } btn.textContent = "Sélectionné, faites Ctrl+C"; } };
}
const miniBars = (arr, col, w = 90, h = 22) => { const mx = Math.max(1, ...arr), bw = w / arr.length; return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true">${arr.map((v, i) => v ? `<rect x="${(i * bw).toFixed(1)}" y="${(h - Math.max(2, v / mx * h)).toFixed(1)}" width="${Math.max(1, bw - .6).toFixed(1)}" height="${Math.max(2, v / mx * h).toFixed(1)}" fill="${col}"/>` : "").join("")}</svg>`; };

/* --- usage d'un site --- */
function usageBlock(p) {
  const st = usageState(p), btn = label => `<button class="btn" data-usage="${esc(p.id)}">${ic("plus")}${label}</button>`; let inner;
  if (st === "none") inner = `<p class="hint">Qui utilise ce projet, quelles erreurs il rencontre, s'il est disponible : ce n'est pas encore connecté. Le hub lit uniquement des totaux (base Supabase, Sentry, Better Stack, UptimeRobot), jamais de données personnelles.</p>${btn("Connecter l'usage de ce projet")}`;
  else if (st === "wait") inner = `<p class="hint">Sources configurées. Les chiffres arrivent après la prochaine mise à jour.</p>${btn("Revoir la connexion")}`;
  else if (st === "error") inner = `${usageErrText(p).map(m => `<p class="warn">${esc(m)}</p>`).join("")}${btn("Revoir la connexion")}`;
  else {
    const u = usageOf(p), [lab, col] = UST[u.st], n = PERIOD <= 30 ? 30 : 84, tl = [], bl = [];
    if (u.users) tl.push(tile(fmtN(u.users.total), "Utilisateurs inscrits"), tile(`${u.a7} · ${u.a30}`, "Actifs sur 7 j · 30 j"));
    if (u.has) tl.push(tile(`${fmtN(u.evP)} ${trendHTML(u.evP, u.evPrev)}`, `${cap(u.evLabel)} sur ${PLABEL[PERIOD]}`), tile(`${u.days30}/30`, "Jours avec activité (30 j)"));
    if (u.sen) { const eP = cP(u.sen.errors), ePv = cPrev(u.sen.errors); tl.push(tile(`${fmtN(eP)} ${trendHTML(eP, ePv, true)}`, `Erreurs sur ${PLABEL[PERIOD]}`)); if (u.sen.tx && u.evLabel !== "requêtes tracées") tl.push(tile(fmtN(cP(u.sen.tx)), `Requêtes tracées sur ${PLABEL[PERIOD]}`)); if (u.sen.unresolved != null) tl.push(tile(fmtN(u.sen.unresolved), "Problèmes non résolus")); }
    if (u.upt?.length) { const r = uptAvg(u); if (r != null) tl.push(tile(`${r.toFixed(2)} %`, "Disponibilité sur 30 jours")); }
    if (u.last) tl.push(tile(rel(u.last), "Dernière activité")); if (u.total) tl.push(tile(fmtN(u.total), `Lignes en base · ${fmtB(u.bytes)}`));
    if (u.has) bl.push(`<div class="spark"><h3>${cap(u.evLabel)} par jour (${n} derniers jours)</h3>${bars(u.ev.slice(-n), col)}</div>`);
    if (u.sen) bl.push(`<div class="spark"><h3>Erreurs par jour (${n} derniers jours)</h3>${bars(u.sen.errors.slice(-n), "var(--bad)")}</div>`);
    const mons = (u.upt || []).map(m => { const [ml, mc] = UPST[m.status] || ["?", "#8d8ab8"]; return `<li><a ${ext("https://uptimerobot.com/dashboard")}><span class="st" style="background:${mc}"></span><span class="t"><b>${esc(m.name)}</b><small>${ml}${m.ratio7 != null ? ` · ${m.ratio7} % sur 7 j` : ""}${m.ratio30 != null ? ` · ${m.ratio30} % sur 30 j` : ""}${m.avgMs ? ` · réponse ~${m.avgMs} ms` : ""}${m.interval ? ` · contrôle toutes les ${m.interval >= 120 ? Math.round(m.interval / 60) + " min" : m.interval + " s"}` : ""}${m.lastDown ? ` · dernière panne ${rel(m.lastDown)}` : ""}</small></span>${ic("ext")}</a></li>`; }).join("");
    const errs = Object.entries(u.errs).filter(([, e]) => e !== "no-key").map(([k, e]) => `<p class="warn">${esc(srcErr(k, e))}</p>`).join("");
    inner = `<div class="pill" style="--pc:${col};justify-self:start"><span class="st" style="background:${col}"></span>${lab}</div>${errs}
      <div class="htiles">${tl.join("")}</div>${bl.join("")}${mons ? `<ul class="list">${mons}</ul>` : ""}
      ${u.tables.length ? `<ul class="list">${u.tables.slice(0, 6).map(t => `<li><div class="who"><span class="t"><b>${esc(t.name)}</b><small>${fmtN(t.rows)} lignes · +${t.n7} sur 7 j · +${t.n30} sur 30 j · ${t.last ? "dernière " + rel(t.last) : "sans date"}</small></span></div></li>`).join("")}</ul>` : ""}
      ${u.sen ? `<div class="acts"><a class="btn" ${ext(u.sen.url)}>${ic("ext")}Ouvrir Sentry</a></div>` : ""}
      <p class="hint">Mesuré ${rel(p.ud.at)} à partir de : ${Object.keys(u.src).map(k => SRCN[k] || k).join(", ")}.</p>${btn("Revoir la connexion")}`;
  }
  return `<section id="usage"><h3>Usage et fiabilité</h3>${inner}</section>`;
}
function usageTable() {
  return `<div class="tbl"><table><thead><tr><th>Projet</th><th>Statut</th><th>Utilisateurs</th><th>Actifs 7 j · 30 j</th><th>Données (${PLABEL[PERIOD]})</th><th>Jours actifs / 30</th><th>Dernière activité</th><th>Activité</th></tr></thead><tbody>${REAL().map(p => {
    const u = usageOf(p), st = usageState(p);
    if (!u) return `<tr><td>${emb(p, 18)} ${esc(p.name)}</td><td colspan="7"><span class="hint">${st === "none" ? "Non connecté" : st === "wait" ? "En attente de la première lecture" : esc(usageErrText(p).join(" ") || "Erreur de lecture")}</span> <button class="hmini" data-usage="${esc(p.id)}">${st === "none" ? "Connecter" : "Revoir"}</button></td></tr>`;
    const [lab, col] = UST[u.st];
    return `<tr><td>${emb(p, 18)} ${esc(p.name)}</td><td><span class="pill" style="--pc:${col}">${lab}</span></td><td class="n">${u.users ? fmtN(u.users.total) : "—"}</td><td class="n">${u.users ? `${u.a7} · ${u.a30}` : "—"}</td><td class="n">${u.has ? `${fmtN(u.evP)} ${trendHTML(u.evP, u.evPrev)}` : "—"}</td><td class="n">${u.has ? u.days30 + "/30" : "—"}</td><td class="n">${u.last ? rel(u.last) : "—"}</td><td>${u.has ? miniBars(u.ev.slice(-30), col) : ""}</td></tr>`; }).join("")}</tbody></table></div>`;
}
function openUsage() {
  const sh = modal(`${shead("Usage des sites")}<p class="hint">Qui utilise vos applications et à quelle fréquence : utilisateurs, données saisies, jours d'activité. Lecture de totaux uniquement.</p>${usageTable()}`);
  $$("[data-usage]", sh).forEach(b => b.onclick = () => openUsageChoice(P.find(p => p.id === b.dataset.usage)));
}
const genKey = () => { const a = new Uint8Array(24); crypto.getRandomValues(a); return [...a].map(b => b.toString(16).padStart(2, "0")).join(""); };
function openUsageChoice(p) {
  const sh = modal(`${shead("Connecter l'usage · " + esc(p.name))}
    <p class="hint">D'où viennent les données d'usage de ce projet ? Vous pouvez en combiner plusieurs. Dans tous les cas, le hub ne lit que des totaux, avec des clés en lecture seule.</p>
    <button class="btn big" id="ucMon"><span><b>Sentry, Better Stack, UptimeRobot</b><small>Erreurs et requêtes, logs (vrai trafic), disponibilité des sites</small></span></button>
    <button class="btn big" id="ucSb"><span><b>Base de données Supabase</b><small>Utilisateurs inscrits et actifs, données saisies par jour</small></span></button>`);
  $("#ucMon", sh).onclick = () => openMonitorSetup(p); $("#ucSb", sh).onclick = () => openUsageSetup(p);
}
function openMonitorSetup(p) {
  const u0 = p.usage || {};
  const sh = modal(`${shead("Sentry, Better Stack, UptimeRobot · " + esc(p.name))}
    <p class="hint">Cochez les outils que ce projet utilise. Les clés vont dans les secrets GitHub, jamais dans la page.</p>
    <label class="chk2"><input type="checkbox" id="mxUr" ${u0.uptimerobot ? "checked" : ""}> <b>UptimeRobot</b> · disponibilité, temps de réponse, fréquence des contrôles</label>
    <div class="field"><label for="mxUrM">Moniteurs à suivre (facultatif : noms ou numéros séparés par des virgules, sinon tous)</label><input id="mxUrM" class="fi" type="text" value="${esc((u0.uptimerobot?.monitors || []).join(", "))}"></div>
    <label class="chk2"><input type="checkbox" id="mxSe" ${u0.sentry ? "checked" : ""}> <b>Sentry</b> · erreurs par jour, requêtes tracées, problèmes non résolus</label>
    <div class="field"><label for="mxSeO">Organisation Sentry (le début de l'adresse : https://<b>mon-organisation</b>.sentry.io)</label><input id="mxSeO" class="fi" type="text" placeholder="mon-organisation" value="${esc(u0.sentry?.org || "")}"></div>
    <label class="chk2"><input type="checkbox" id="mxBs" ${u0.betterstack ? "checked" : ""}> <b>Better Stack</b> · volume de logs par jour (vrai trafic)</label>
    <div class="field"><label for="mxBsH">Adresse du connecteur (carte « ClickHouse HTTP » dans Integrations)</label><input id="mxBsH" class="fi" type="text" placeholder="eu-nbg-2-connect.betterstackdata.com" value="${esc(u0.betterstack?.host || "")}"></div>
    <div class="field"><label for="mxBsS">Nom de la source (de la forme t123456_mon_app)</label><input id="mxBsS" class="fi" type="text" placeholder="t123456_mon_app" value="${esc(u0.betterstack?.source || "")}"></div>
    <p id="aerr" class="warn" hidden></p><div class="acts"><button class="btn main" id="mxGo">Préparer les étapes</button></div><div id="aout"></div>`);
  $("#mxGo", sh).onclick = () => {
    const err = $("#aerr", sh), fail = m => { err.textContent = m; err.hidden = false; }; err.hidden = true;
    const usage = { ...(u0.supabase ? { supabase: u0.supabase } : {}), ...(u0.ignore ? { ignore: u0.ignore } : {}), ...(u0.endpoint ? { endpoint: u0.endpoint } : {}) }, need = [];
    if ($("#mxUr", sh).checked) { const mons = $("#mxUrM", sh).value.split(",").map(x => x.trim()).filter(Boolean); usage.uptimerobot = mons.length ? { monitors: mons } : {}; need.push(["HUB_UPTIMEROBOT_KEY", "UptimeRobot : clé API en lecture seule (My Settings, API Settings)", "https://uptimerobot.com/dashboard#mySettings"]); }
    if ($("#mxSe", sh).checked) { const org = $("#mxSeO", sh).value.trim().toLowerCase(); if (!/^[a-z0-9][a-z0-9-]*$/.test(org)) return fail("Indiquez l'organisation Sentry (par exemple mon-organisation)."); usage.sentry = { ...(u0.sentry || {}), org }; need.push(["HUB_SENTRY_TOKEN", "Sentry : token d'authentification avec les droits org:read, project:read et event:read", `https://${org}.sentry.io/settings/auth-tokens/`]); }
    if ($("#mxBs", sh).checked) { const host = $("#mxBsH", sh).value.trim().replace(/^https?:\/\//, "").replace(/\/.*$/, ""), source = $("#mxBsS", sh).value.trim();
      if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(host)) return fail("Collez l'adresse du connecteur Better Stack (sans https://)."); if (!/^t\d+_[a-z0-9_]+$/i.test(source)) return fail("Le nom de la source ressemble à t123456_mon_app.");
      usage.betterstack = { host, source }; need.push(["HUB_BETTERSTACK_USER", "Better Stack : nom d'utilisateur ClickHouse HTTP (Integrations, Connect ClickHouse HTTP client)", "https://betterstack.com/docs/logs/query-api/connect-remotely"], ["HUB_BETTERSTACK_PASS", "Better Stack : mot de passe associé (affiché une seule fois à la création)", "https://betterstack.com/docs/logs/query-api/connect-remotely"]); }
    if (!need.length && !Object.keys(usage).length) return fail("Cochez au moins un outil.");
    EDITS[p.id] = { ...(EDITS[p.id] || {}), usage }; saveEdits(); P.forEach(prep); refreshAll();
    const cfg = JSON.stringify(fullConfig(), null, 2);
    $("#aout", sh).innerHTML = `<ol class="steps">
      ${need.map(([name, why, link]) => `<li><span>Créez le secret GitHub <b>${name}</b><br><small class="hint">${esc(why)}</small></span><a class="btn" ${ext(link)}>${ic("ext")}Où le trouver</a></li>`).join("")}
      <li><span>Ajoutez les secrets dans GitHub</span><a class="btn" ${ext(`https://github.com/${HUBREPO}/settings/secrets/actions/new`)}>${ic("ext")}Ouvrir</a></li>
      <li><span>Copiez la configuration, collez-la dans le secret <b>HUB_PROJECTS</b></span><button class="btn" id="cpcfg">${ic("copy")}Copier</button></li>
      <li><span>Lancez la mise à jour (Run workflow)</span><a class="btn" ${ext(`https://github.com/${HUBREPO}/actions/workflows/sync.yml`)}>${ic("ext")}Ouvrir</a></li></ol>
      <pre class="json" id="ajson">${esc(cfg)}</pre>`;
    copyTo($("#cpcfg", sh), cfg, $("#ajson", sh)); $("#aout", sh).scrollIntoView({ behavior: "smooth", block: "nearest" });
  };
}
function openUsageSetup(p) {
  const u0 = p.usage?.supabase || {}, sh = modal(`${shead("Connecter l'usage · " + esc(p.name))}
    <p class="hint">Le hub lit uniquement des <b>totaux</b> dans la base de l'application : lignes par table, lignes ajoutées par jour, nombre d'utilisateurs inscrits et actifs. Jamais de noms, d'e-mails ni de contenus. Pour les applications Supabase.</p>
    <div class="field"><label for="usu">Adresse du projet Supabase</label><input id="usu" class="fi" type="text" placeholder="https://xxxxxxxx.supabase.co" value="${esc(u0.url || "")}"></div>
    <div class="field"><label for="usa">Clé publique du site (anon ou publishable)</label><input id="usa" class="fi" type="text" placeholder="Celle qui est déjà dans le code du site" value="${esc(u0.anon || "")}"><p class="hint">Cette clé est publique : elle est déjà visible dans le code de votre site (Supabase, Project Settings, API).</p></div>
    <div class="field"><label for="usk">Clé de lecture des statistiques</label><input id="usk" class="fi" type="text" value="${genKey()}"><p class="hint">Inventée ici. Gardez la même pour tous vos sites : ce sera le secret GitHub <b>HUB_USAGE_KEY</b>.</p></div>
    <div class="field"><label for="usi">Tables à ne pas compter (facultatif, séparées par des virgules)</label><input id="usi" class="fi" type="text" placeholder="textes, faq_extra" value="${esc((p.usage?.ignore || []).join(", "))}"></div>
    <p id="aerr" class="warn" hidden></p><div class="acts"><button class="btn main" id="usgo">Préparer les étapes</button></div><div id="aout"></div>`);
  $("#usgo", sh).onclick = () => {
    const url = $("#usu", sh).value.trim().replace(/\/$/, ""), anon = $("#usa", sh).value.trim(), key = $("#usk", sh).value.trim(), err = $("#aerr", sh); err.hidden = true;
    const bad = !/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url) ? "L'adresse doit ressembler à https://xxxxxxxx.supabase.co" : anon.length < 20 ? "Collez la clé publique du site." : key.length < 24 ? "La clé de lecture doit faire au moins 24 caractères." : "";
    if (bad) { err.textContent = bad; err.hidden = false; return; }
    const ignore = $("#usi", sh).value.split(",").map(x => x.trim()).filter(Boolean);
    EDITS[p.id] = { ...(EDITS[p.id] || {}), usage: { supabase: { url, anon }, ...(ignore.length ? { ignore } : {}) } }; saveEdits(); P.forEach(prep); refreshAll();
    const sql = HUB_SQL_TPL.replace("REMPLACEZ_PAR_VOTRE_CLE", key.replace(/'/g, "''")), cfg = JSON.stringify(fullConfig(), null, 2), ref = new URL(url).hostname.split(".")[0];
    $("#aout", sh).innerHTML = `<ol class="steps">
      <li><span>Copiez le script SQL</span><button class="btn" id="cpsql">${ic("copy")}Copier</button></li>
      <li><span>Collez-le dans Supabase (SQL Editor) puis « Run »</span><a class="btn" ${ext(`https://supabase.com/dashboard/project/${ref}/sql/new`)}>${ic("ext")}Ouvrir</a></li>
      <li><span>Créez le secret GitHub <b>HUB_USAGE_KEY</b> avec la clé ci-dessus</span><a class="btn" ${ext(`https://github.com/${HUBREPO}/settings/secrets/actions/new`)}>${ic("ext")}Ouvrir</a></li>
      <li><span>Copiez la configuration, collez-la dans le secret <b>HUB_PROJECTS</b></span><button class="btn" id="cpcfg">${ic("copy")}Copier</button></li>
      <li><span>Lancez la mise à jour (Run workflow)</span><a class="btn" ${ext(`https://github.com/${HUBREPO}/actions/workflows/sync.yml`)}>${ic("ext")}Ouvrir</a></li></ol>
      <pre class="json" id="ajson">${esc(sql)}</pre>`;
    copyTo($("#cpsql", sh), sql, $("#ajson", sh)); copyTo($("#cpcfg", sh), cfg);
    $("#aout", sh).scrollIntoView({ behavior: "smooth", block: "nearest" });
  };
}

/* --- disponibilité des sites --- */
function sitesBlock(p) {
  const cs = p.checks || [];
  if (!p.sites.length) return "";
  return `<section><h3>Disponibilité du site</h3>${cs.length ? `<ul class="list">${cs.map(c => { let host = c.url; try { const uu = new URL(c.url); host = uu.hostname + (uu.pathname.length > 1 ? uu.pathname.replace(/\/$/, "") : ""); } catch {} const cert = c.certDays == null ? "" : c.certDays < 0 ? " · certificat expiré" : ` · certificat valide ${c.certDays} j`;
    return `<li><a ${ext(c.url)}><span class="st" style="background:${c.ok ? "var(--mint)" : "var(--bad)"}"></span><span class="t"><b>${esc(host)}</b><small>${c.ok ? `En ligne · HTTP ${c.status} · ${c.ms} ms` : `Injoignable${c.status ? " · HTTP " + c.status : ""}`}${cert}</small></span>${ic("ext")}</a></li>`; }).join("")}</ul>` : '<p class="hint">Pas encore vérifié : le contrôle se fait à chaque mise à jour.</p>'}</section>`;
}

/* --- échéances et renouvellements --- */
const daysTo = d => Math.ceil((Date.parse(d + "T23:59:59") - Date.now()) / DAY);
const dueTxt = n => n < 0 ? `dépassé de ${-n} j` : n === 0 ? "aujourd'hui" : `J-${n}`;
function datesBlock(p) {
  const rows = [...(p.deadline?.date ? [{ label: p.deadline.label || "Échéance", date: p.deadline.date, deadline: true }] : []), ...(p.renewals || [])].filter(x => x.date).sort((a, b) => a.date.localeCompare(b.date));
  return `<section><h3>Échéances et renouvellements</h3>${rows.length ? `<ul class="list">${rows.map(x => { const n = daysTo(x.date); return `<li><div class="who"><span class="t"><b>${x.deadline ? "📅" : "🔁"} ${esc(x.label)}</b><small>${fdate(x.date)}${x.cost ? " · " + esc(x.cost) : ""}</small></span><span class="kind ${n < 0 || n <= 7 ? "k-ext" : n <= 30 ? "k-team" : "k-ia"}">${dueTxt(n)}</span></div></li>`; }).join("")}</ul>` : '<p class="hint">Aucune échéance. Ajoutez une date de lancement, le renouvellement d\'un domaine ou d\'un abonnement avec le crayon.</p>'}</section>`;
}
const parseRenewals = txt => txt.split("\n").map(l => l.split("|").map(x => x.trim())).filter(a => a[0] && /^\d{4}-\d{2}-\d{2}$/.test(a[1] || "")).map(a => ({ label: a[0], date: a[1], ...(a[2] ? { cost: a[2] } : {}) }));

/* --- tâches à moi, par projet (enregistrées sur l'appareil) --- */
const todoGet = id => { try { return JSON.parse(lsGet("rph.todo." + id, "[]")); } catch { return []; } };
function todoBlock(p) {
  const l = todoGet(p.id), left = l.filter(x => !x.d).length;
  return `<section id="todo"><h3>Mes tâches${l.length ? ` (${left} à faire)` : ""}</h3><ul class="list">${l.map((x, i) => `<li class="two"><label class="who todo ${x.d ? "done" : ""}"><input type="checkbox" data-tdone="${i}" ${x.d ? "checked" : ""}><span class="t"><b>${esc(x.t)}</b></span></label><button class="hmini" data-tdel="${i}" aria-label="Supprimer">×</button></li>`).join("")}</ul>
    <div class="acts"><input id="tnew" class="fi" type="text" placeholder="Ajouter une tâche, puis Entrée" style="flex:1;min-width:0"></div></section>`;
}
function bindTodo(d, p) {
  const save = l => { lsSet("rph.todo." + p.id, JSON.stringify(l)); renderDrawer(); };
  $$("[data-tdone]", d).forEach(b => b.onchange = () => { const l = todoGet(p.id); l[+b.dataset.tdone].d = b.checked; save(l); });
  $$("[data-tdel]", d).forEach(b => b.onclick = () => { const l = todoGet(p.id); l.splice(+b.dataset.tdel, 1); save(l); });
  const t = $("#tnew", d); if (t) t.onkeydown = e => { if (e.key === "Enter" && t.value.trim()) { const l = todoGet(p.id); l.push({ t: t.value.trim().slice(0, 140), d: false }); save(l); setTimeout(() => $("#tnew")?.focus(), 30); } };
}

/* --- santé d'un projet (0 à 100) et alertes --- */
function health(p) {
  const parts = []; let got = 0, max = 0; const add = (name, pts, g, why) => { max += pts; got += g; parts.push({ name, pts, g, why }); };
  const a = ageDays(p.pushed); add("Activité", 25, a < 7 ? 25 : a < 30 ? 15 : a < 90 ? 5 : 0, a < 7 ? "modifié cette semaine" : a < 30 ? "modifié ce mois-ci" : `rien depuis ${Math.floor(a)} jours`);
  if (p.repos.some(r => r.ci)) add("Tests automatiques", 25, Math.max(0, 25 - p.ciFail * 10), p.ciFail ? `${p.ciFail} dépôt(s) en échec` : "tous au vert");
  const stale = p.pulls.filter(x => ageDays(x.created) > 30).length; add("Propositions en attente", 20, stale === 0 ? 20 : stale < 3 ? 12 : 4, stale ? `${stale} attendent depuis plus de 30 jours` : "aucune ne traîne");
  if (p.checks?.length) { const down = p.checks.filter(c => !c.ok).length, cert = p.checks.some(c => c.certDays != null && c.certDays < 14); add("Site en ligne", 20, down ? 0 : cert ? 10 : 20, down ? "site injoignable" : cert ? "certificat bientôt expiré" : "en ligne"); }
  const u = usageOf(p); if (u && u.has) add("Usage", 10, u.st === "used" ? 10 : u.st === "low" ? 5 : 0, UST[u.st][0].toLowerCase());
  if (u?.upt?.length && uptAvg(u) != null) { const r = uptAvg(u); add("Disponibilité", 20, r >= 99.5 ? 20 : r >= 99 ? 14 : r >= 97 ? 8 : 0, `${r.toFixed(2)} % sur 30 jours (UptimeRobot)`); }
  if (u?.sen) { const e7 = sum(u.sen.errors, 7), e14 = sum(u.sen.errors, 7, 7); add("Erreurs applicatives", 15, e7 === 0 ? 15 : e7 <= e14 ? 10 : e7 > e14 * 2 + 20 ? 2 : 6, e7 === 0 ? "aucune erreur cette semaine" : `${e7} erreurs cette semaine (${e14} la semaine d'avant)`); }
  const score = max ? Math.round(got / max * 100) : 0; return { score, parts, col: score >= 80 ? "var(--mint)" : score >= 55 ? "var(--warn)" : "var(--bad)" };
}
function healthBlock(p) {
  const h = health(p), R_ = 26, C = 2 * Math.PI * R_;
  return `<section><h3>Santé du projet</h3><div class="hl"><svg viewBox="0 0 64 64" width="72" height="72" role="img" aria-label="Santé ${h.score} sur 100"><circle cx="32" cy="32" r="${R_}" fill="none" stroke="var(--bg2)" stroke-width="8"/><circle cx="32" cy="32" r="${R_}" fill="none" stroke="${h.col}" stroke-width="8" stroke-linecap="round" stroke-dasharray="${(C * h.score / 100).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 32 32)"/><text x="32" y="37" text-anchor="middle" font-size="16" font-weight="800" fill="var(--fg)">${h.score}</text></svg>
    <ul class="hlist">${h.parts.map(x => `<li><b>${esc(x.name)}</b> <span class="${x.g === x.pts ? "ok" : x.g === 0 ? "ko" : ""}">${x.g}/${x.pts}</span> <small>${esc(x.why)}</small></li>`).join("")}</ul></div></section>`;
}
function alerts() {
  const A = [], add = (sev, p, title, detail, extra = {}) => A.push({ sev, p, title, detail, ...extra });
  REAL().forEach(p => {
    p.repos.filter(r => r.ci?.status === "failure").forEach(r => add("high", p, `Tests en échec : ${r.name}`, "Le dernier pipeline automatique a échoué.", { url: r.ci.url }));
    (p.checks || []).forEach(c => { let h = c.url; try { const uu = new URL(c.url); h = uu.hostname + (uu.pathname.length > 1 ? uu.pathname.replace(/\/$/, "") : ""); } catch {} if (!c.ok) add("high", p, `Site injoignable : ${h}`, c.status ? `Réponse HTTP ${c.status}.` : "Aucune réponse.", { url: c.url }); else if (c.certDays != null && c.certDays < 14) add(c.certDays < 5 ? "high" : "med", p, `Certificat bientôt expiré : ${h}`, `Expire dans ${Math.max(0, c.certDays)} jour(s).`, { url: c.url }); });
    const stale = p.pulls.filter(x => ageDays(x.created) > 30); if (stale.length) add("med", p, `${stale.length} proposition${stale.length > 1 ? "s" : ""} en attente depuis plus de 30 jours`, "À relire, fusionner ou fermer.", { inbox: true });
    const mine = p.pulls.filter(x => x.reviewers?.some(r => ME.has(lower(r)))); if (mine.length) add("med", p, `Votre avis est demandé sur ${mine.length} proposition${mine.length > 1 ? "s" : ""}`, mine[0].title, { url: mine[0].url });
    if (ageDays(p.pushed) > 30 && p.prs) add("low", p, "Projet endormi avec des propositions ouvertes", `Aucune activité depuis ${Math.floor(ageDays(p.pushed))} jours.`, { inbox: true });
    const st = usageState(p); if (st === "error") add("med", p, "Lecture de l'usage impossible", usageErrText(p).join(" "), { usage: true });
    const U = usageOf(p);
    (U?.upt || []).forEach(m => { if ([8, 9].includes(m.status)) add("high", p, `Hors ligne selon UptimeRobot : ${m.name}`, m.lastDown ? "Dernière panne " + rel(m.lastDown) : "", { url: "https://uptimerobot.com/dashboard" }); else if (m.ratio30 != null && m.ratio30 < 99) add("med", p, `Disponibilité faible : ${m.name}`, `${m.ratio30} % sur 30 jours.`, { url: "https://uptimerobot.com/dashboard" }); });
    if (U?.sen) { const e7 = sum(U.sen.errors, 7), e14 = sum(U.sen.errors, 7, 7); if (e7 >= 20 && e7 > e14 * 2) add("med", p, "Hausse des erreurs applicatives", `${e7} erreurs cette semaine contre ${e14} la semaine d'avant.`, { url: U.sen.url }); if (U.sen.unresolved > 50) add("low", p, `${U.sen.unresolved} problèmes non résolus dans Sentry`, "", { url: U.sen.url }); }
    if (st === "ok") Object.entries(U.errs).filter(([, e]) => e !== "no-key").forEach(([k, e]) => add("med", p, `Lecture impossible : ${SRCN[k] || k}`, srcErr(k, e).replace(/^[^:]+ : /, ""), { usage: true }));
    const u = usageOf(p); if (u && u.st === "none") add("low", p, "Aucune activité utilisateur depuis 30 jours", "Le site ne semble plus utilisé.", { usage: true });
    if (p.deadline?.date) { const n = daysTo(p.deadline.date); if (n <= 14) add(n <= 3 ? "high" : "med", p, `${p.deadline.label || "Échéance"} : ${dueTxt(n)}`, fdate(p.deadline.date)); }
    (p.renewals || []).forEach(x => { const n = daysTo(x.date); if (n <= 30) add(n <= 7 ? "high" : "med", p, `Renouvellement : ${x.label} (${dueTxt(n)})`, fdate(x.date) + (x.cost ? " · " + x.cost : "")); });
  });
  const o = { high: 0, med: 1, low: 2 }; return A.sort((a, b) => o[a.sev] - o[b.sev]);
}
function goAlert(a) {   // ouvre directement l'élément concerné, sans passer par la liste
  if (a.url) { window.open(a.url, "_blank", "noopener"); return; }
  if (a.inbox) {
    const stale = /plus de 30/.test(a.title), list = stale ? a.p.pulls.filter(x => ageDays(x.created) > 30) : a.p.pulls, one = list.length === 1 ? list[0] : null;
    if (one?.url) { window.open(one.url, "_blank", "noopener"); return; }
    openInbox(a.p.id, "pr", stale ? { min: 30 } : {}); return;
  }
  if (a.usage) { openUsageChoice(a.p); return; }
  $("#tabVillage").click(); select(a.p, null);
}
const SEVN = { high: ["Urgent", "var(--bad)"], med: ["À voir", "var(--warn)"], low: ["Info", "#8d8ab8"] };
function openAlerts() {
  const A = alerts(), sh = modal(`${shead("À surveiller")}<p class="hint">Ce qui demande votre attention, tous projets confondus : tests en échec, site injoignable, certificats, propositions qui traînent, échéances, usage.</p>
    ${A.length ? `<ul class="list">${A.map((a, i) => `<li class="two">${a.url ? `<a ${ext(a.url)} style="--c:${a.p.col}">` : `<button data-al="${i}" style="--c:${a.p.col}">`}${emb(a.p, 24)}<span class="t"><b>${esc(a.title)}</b><small>${esc(a.p.name)} · ${esc(a.detail || "")}</small></span><span class="kind" style="--kc:${SEVN[a.sev][1]}">${SEVN[a.sev][0]}</span>${a.url ? "</a>" : "</button>"}</li>`).join("")}</ul>` : '<p class="warn" style="--w:var(--mint)">✅ Rien à signaler. Tout est au vert.</p>'}
    <div class="acts"><button class="btn" id="alsum">${ic("copy")}Copier le résumé de la semaine</button></div>`);
  $$("[data-al]", sh).forEach(b => b.onclick = () => { const a = A[+b.dataset.al]; closeModal(); goAlert(a); });
  copyTo($("#alsum", sh), weeklySummary());
}
function weeklySummary() {
  const A = alerts(), gd = gDays(), L = [`# Résumé · ${PLABEL[PERIOD]} · ${new Date().toLocaleDateString("fr-FR")}`, "", `Commits : ${cP(gd)} · Demandes à traiter : ${REAL().reduce((s, p) => s + p.prs, 0)} · À surveiller : ${A.length}`, ""];
  REAL().forEach(p => { const u = usageOf(p), h = health(p); L.push(`## ${p.name} · santé ${h.score}/100`, `- Commits : ${cP(p.days)} · Propositions : ${p.prs} · Tâches : ${p.issues} · Dernière activité : ${rel(p.pushed)}`);
    if (u) L.push(`- Usage : ${UST[u.st][0]}${u.users ? ` · ${u.a7} actifs sur 7 j (${u.users.total} inscrits)` : ""} · ${fmtN(u.evP)} données saisies`); const m = mainOf(p); if (m) L.push(`- Conversation : ${m.url}`);
    A.filter(a => a.p === p).forEach(a => L.push(`- ⚠ ${a.title}`)); L.push(""); });
  return L.join("\n");
}

/* --- sauvegarde des réglages de cet appareil --- */
function openBackup() {
  const data = {}; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith("rph.")) data[k] = localStorage.getItem(k); } } catch {}
  const txt = JSON.stringify(data, null, 1), sh = modal(`${shead("Sauvegarder mes réglages")}
    <p class="hint">Vos notes, tâches, conversations principales, logos modifiés et équipe sont enregistrés sur cet appareil. Copiez cette sauvegarde pour les retrouver sur un autre appareil, ou collez-en une pour les importer.</p>
    <div class="acts"><button class="btn main" id="bkcopy">${ic("copy")}Copier la sauvegarde</button></div><pre class="json" id="bkpre">${esc(txt)}</pre>
    <div class="field"><label for="bkin">Importer une sauvegarde</label><textarea id="bkin" rows="3" placeholder="Collez ici une sauvegarde copiée depuis un autre appareil"></textarea></div><p id="aerr" class="warn" hidden></p><div class="acts"><button class="btn" id="bkgo">Importer et recharger</button></div>`);
  copyTo($("#bkcopy", sh), txt, $("#bkpre", sh));
  $("#bkgo", sh).onclick = () => { try { const o = JSON.parse($("#bkin", sh).value); if (!o || typeof o !== "object" || Object.keys(o).some(k => !k.startsWith("rph."))) throw 0; Object.entries(o).forEach(([k, v]) => lsSet(k, String(v))); location.reload(); } catch { const e = $("#aerr", sh); e.textContent = "Ce texte n'est pas une sauvegarde valide."; e.hidden = false; } };
}

/* --- lien vers Claude pour modifier le hub --- */
const hubProj = () => REAL().find(p => p.repos.some(r => lower(r.full) === lower(HUBREPO)));
const hubConv = () => lsGet("rph.hubconv", "") || D.hub?.claude || (hubProj() ? mainOf(hubProj())?.url : "") || "";
function openHubMenu() {
  const c = hubConv(), sh = modal(`${shead("Modifier ce hub")}
    <p class="hint">Pour changer l'apparence ou ajouter des fonctions à ce tableau de bord, ouvrez la conversation avec Claude dédiée au hub et décrivez ce que vous voulez.</p>
    ${c ? `<a class="btn main big" ${ext(c)}>${ic("chat")}<span><b>Parler à Claude pour modifier le hub</b><small>Ouvre la conversation dans un nouvel onglet</small></span></a><details><summary class="hint" style="cursor:pointer">Changer le lien</summary><div class="field" style="margin-top:8px"><input id="hc" class="fi" type="text" value="${esc(c)}"><div class="acts"><button class="btn" id="hcs">Enregistrer sur cet appareil</button></div></div></details>`
      : `<div class="field"><label for="hc">Lien de la conversation avec Claude</label><input id="hc" class="fi" type="text" placeholder="https://claude.ai/code/session_…"><div class="acts"><button class="btn main" id="hcs">Enregistrer sur cet appareil</button></div><p class="hint">Pour le retrouver partout, ajoutez <code>"hub": {"claude": "…"}</code> à la configuration.</p></div>`}
    <p class="hint">Version affichée : <b>${esc(D.build || "?")}</b> · données du ${esc(new Date(D.generated).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" }))}. Si l'affichage semble ancien, rechargez sans cache (Ctrl+Maj+R).</p>
    <h3>Accès rapides</h3><div class="acts"><a class="btn" ${ext(`https://github.com/${HUBREPO}`)}>${ic("repo")}Code du hub</a><a class="btn" ${ext(`https://github.com/${HUBREPO}/actions/workflows/sync.yml`)}>${ic("play")}Lancer la mise à jour</a><a class="btn" ${ext(`https://github.com/${HUBREPO}/settings/secrets/actions`)}>${ic("ext")}Secrets</a></div>
    <div class="acts"><button class="btn" id="hct">${ic("help")}Visite guidée</button><button class="btn" id="hbk">Sauvegarder mes réglages</button><button class="btn" id="hsum">${ic("copy")}Copier le résumé</button></div>`);
  const hs = $("#hcs", sh); if (hs) hs.onclick = () => { const v = $("#hc", sh).value.trim(); if (v && !/^https?:\/\//i.test(v)) return; lsSet("rph.hubconv", v); openHubMenu(); };
  $("#hct", sh).onclick = () => startTour(); $("#hbk", sh).onclick = openBackup; copyTo($("#hsum", sh), weeklySummary());
}

/* --- nouveautés depuis la dernière visite --- */
function sinceLast() {
  let prev = null; try { prev = JSON.parse(lsGet("rph.visit", "null")); } catch {}
  const now = Date.now(); lsSet("rph.visit", JSON.stringify({ t: now, prs: Object.fromEntries(REAL().map(p => [p.id, p.prs])) }));
  if (!prev || now - prev.t < 3600e3) return null;
  const days = Math.max(1, Math.ceil((now - prev.t) / DAY));
  const lines = REAL().map(p => ({ p, c: sum(p.days, days), dp: p.prs - (prev.prs?.[p.id] ?? p.prs) })).filter(x => x.c > 0 || x.dp !== 0);
  lines.forEach(x => { if (x.c > 0) x.p.news = true; });
  return lines.length ? { since: prev.t, lines } : null;
}
function showToast(n) {
  const el = document.createElement("div"); el.className = "toast"; el.setAttribute("role", "status");
  el.innerHTML = `<b>Depuis votre dernière visite</b> <small>(${esc(rel(new Date(n.since).toISOString()))})</small><ul>${n.lines.map(x => `<li><span class="dotc" style="background:${x.p.col}"></span>${esc(x.p.name)} : ${x.c ? `+${x.c} commit${x.c > 1 ? "s" : ""}` : ""}${x.c && x.dp ? " · " : ""}${x.dp ? `${x.dp > 0 ? "+" : ""}${x.dp} demande${Math.abs(x.dp) > 1 ? "s" : ""}` : ""}</li>`).join("")}</ul><button class="hmini" aria-label="Fermer">OK</button>`;
  document.body.appendChild(el); $("button", el).onclick = () => el.remove(); setTimeout(() => el.remove(), 9000);
}

/* ===================== STATS ===================== */
function spark(series, col) { const w = 84, h = 30, mx = Math.max(1, ...series), pts = series.map((v, i) => `${(i / (series.length - 1) * w).toFixed(1)},${(h - 3 - v / mx * (h - 6)).toFixed(1)}`).join(" ");
  return `<svg class="hsp" viewBox="0 0 ${w} ${h}" aria-hidden="true"><polygon points="0,${h} ${pts} ${w},${h}" fill="${col}" opacity=".2"/><polyline points="${pts}" fill="none" stroke="${col}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`; }
function kpi(icon, col, val, label, extra, series) { return `<div class="kpi" style="--a:${col}"><div class="ibub">${ic(icon)}</div><b>${val}${extra || ""}</b><small>${label}</small>${series ? spark(series, col) : ""}</div>`; }
function stacked() {
  const RP = REAL(), daily = PERIOD <= 30, n = daily ? PERIOD : 12, w = 560, h = 150, pad = 24, bw = (w - pad) / n;
  const val = (p, i) => daily ? p.days[84 - n + i] : sum(p.days, 7, (n - 1 - i) * 7);
  const tot = Array.from({ length: n }, (_, i) => RP.reduce((s, p) => s + val(p, i), 0)), mx = Math.max(1, ...tot), sc = (h - 20) / mx; let g = "";
  [0, .5, 1].forEach(f => { const y = h - 4 - f * (h - 20); g += `<line x1="${pad}" x2="${w}" y1="${y}" y2="${y}" stroke="var(--line)"/><text x="${pad - 4}" y="${y + 3}" text-anchor="end" font-size="9" fill="var(--muted)">${Math.round(mx * f)}</text>`; });
  for (let i = 0; i < n; i++) {
    let y = h - 4; RP.forEach(p => { const v = val(p, i) * sc; if (!v) return; y -= v; g += `<rect x="${pad + i * bw + (daily && n > 14 ? 1 : 3)}" y="${y}" width="${Math.max(1, bw - (daily && n > 14 ? 2 : 6))}" height="${v}" rx="${daily && n > 14 ? 1 : 2}" fill="${p.col}"><title>${esc(p.name)} : ${val(p, i)}</title></rect>`; });
    const back = n - 1 - i, show = daily ? back % (n > 14 ? 5 : 1) === 0 : back % 2 === 0;
    if (show) g += `<text x="${pad + i * bw + bw / 2}" y="${h + 10}" text-anchor="middle" font-size="9" fill="var(--muted)">${back === 0 ? (daily ? "auj." : "ces 7 j") : daily ? new Date(Date.now() - back * DAY).getDate() : "S-" + back}</text>`;
  }
  return `<svg viewBox="0 0 ${w} ${h + 14}" style="width:100%;height:auto" role="img" aria-label="Commits par ${daily ? "jour" : "semaine"}, tous projets">${g}</svg>`;
}
function heatmap() {
  const days = gDays(), mx = Math.max(1, ...days), cw = 16, gap = 3; let c = "";
  days.forEach((v, i) => { const col = Math.floor(i / 7), row = i % 7, lvl = v === 0 ? 0 : Math.ceil(v / mx * 4), inP = i >= 84 - PERIOD, d = new Date(Date.now() - (83 - i) * DAY).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" });
    c += `<rect x="${col * (cw + gap)}" y="${row * (cw + gap)}" width="${cw}" height="${cw}" rx="4" fill="${lvl ? "var(--violet)" : "var(--bg2)"}" fill-opacity="${(lvl ? .25 + lvl * .19 : 1) * (inP ? 1 : .3)}"><title>${d} : ${v} commit(s)</title></rect>`; });
  return `<div style="overflow-x:auto"><svg viewBox="0 0 ${12 * (cw + gap)} ${7 * (cw + gap)}" style="min-width:420px;width:100%;height:auto" role="img" aria-label="Calendrier d'activité sur 12 semaines">${c}</svg></div><p class="hint">Chaque case est un jour (les plus anciens à gauche). Les cases pâles sont hors de la période choisie.</p>`;
}
const LCOL = ["#8b6bff", "#ff7a9c", "#ffc857", "#46e6a8", "#4aa8ff", "#ff9f6b", "#c084fc", "#7ae25c"], KCOL = { me: "var(--violet)", team: "var(--mint)", ext: "var(--ext)", ia: "#8d8ab8" };
function whoBar(p) {
  const c = { me: 0, team: 0, ext: 0, ia: 0 }; p.authors.forEach(a => { c[a.kind] += sum(a.days, PERIOD); }); const t = Object.values(c).reduce((s, v) => s + v, 0);
  return `<div class="bar2"><span class="n">${emb(p, 18)} ${esc(p.name)}</span>${t ? `<span class="tr2">${Object.entries(c).filter(([, v]) => v).map(([k, v]) => `<b title="${KIND[k]} : ${v} commit(s)" style="width:${v / t * 100}%;background:${KCOL[k]}"></b>`).join("")}</span>` : '<span class="hint">aucun commit</span>'}<span class="v">${p.exts.length ? `👥 ${p.exts.length}` : "—"}</span></div>`;
}
function renderStats() {
  const all = REAL().flatMap(p => p.repos.map(r => ({ ...r, p }))), top = [...all].sort((a, b) => cP(b.days) - cP(a.days)).slice(0, 8), mx = Math.max(1, cP(top[0]?.days) || 1);
  const lg = {}; all.forEach(r => { const l = r.language || "Autre"; lg[l] = (lg[l] || 0) + 1; }); const lgs = Object.entries(lg).sort((a, b) => b[1] - a[1]);
  const prs = REAL().reduce((s, p) => s + p.prs, 0), iss = REAL().reduce((s, p) => s + p.issues, 0), conv = SESS().length, gd = gDays(), cur = cP(gd), ex = extHumans(), UU = REAL().map(usageOf).filter(Boolean), uAct = UU.some(u => u.a7 != null) ? UU.reduce((s, u) => s + (u.a7 || 0), 0) : null;
  const nA = alerts().length, more = `
    <div class="g2"><section class="panel"><h2>Calendrier d'activité</h2>${heatmap()}</section>
      <section class="panel"><h2>Dépôts les plus actifs sur ${PLABEL[PERIOD]}</h2><div class="bars">${top.map(r => `<div class="hbar"><span class="n" title="${esc(r.name)}">${esc(r.name)}</span><span class="tr"><b style="width:${cP(r.days) / mx * 100}%;background:${r.p.col}"></b></span><span class="v">${cP(r.days)}</span></div>`).join("")}</div></section></div>
    <section class="panel"><h2>Qui écrit le code ?</h2><div class="bars2">${REAL().map(whoBar).join("")}</div>
      <div class="hlegend">${Object.keys(KIND).map(k => `<span><i style="background:${KCOL[k]}"></i>${KIND[k]}</span>`).join("")}</div>
      ${ex.length ? `<p class="hint" style="margin-top:8px">Externes : ${ex.sort((a, b) => b.c - a.c).slice(0, 5).map(a => `<b>${esc(a.name || a.login)}</b> (${a.c})`).join(", ")}. <button class="hmini" id="stc">Voir et classer</button></p>` : '<p class="hint" style="margin-top:8px">✅ Aucun contributeur externe au code détecté.</p>'}</section>
    <section class="panel"><h2>Usage des sites</h2>${usageTable()}</section>
    <section class="panel"><h2>Langages (par dépôt)</h2><div class="langs">${lgs.map(([l, n], i) => `<span title="${esc(l)} : ${n}" style="width:${n / all.length * 100}%;background:${LCOL[i % LCOL.length]}"></span>`).join("")}</div><div class="hlegend">${lgs.map(([l, n], i) => `<span><i style="background:${LCOL[i % LCOL.length]}"></i>${esc(l)} · ${n}</span>`).join("")}</div></section>
    ${DETAIL ? `<div class="cards">${REAL().map(projCard).join("")}</div>` : ""}`;
  $("#sv").innerHTML = `<div class="wrap sgrid">
    <div class="kpis k4">${kpi("commit", "var(--gold)", cur, `commits sur ${PLABEL[PERIOD]}`, trendHTML(cur, cPrev(gd)), gd.slice(-Math.max(PERIOD, 14)))}${kpi("pulse", "var(--mint)", `${nActive}/${REAL().length}`, "projets actifs")}${kpi("pr", "var(--coral)", prs, "propositions en attente")}${uAct != null ? kpi("users", "var(--mint)", uAct, "utilisateurs actifs (7 j)") : kpi("repo", "var(--violet)", all.length, "dépôts suivis")}</div>
    <div class="hsrow"><section class="panel"><h2>Commits par ${PERIOD <= 30 ? "jour" : "semaine"}</h2>${stacked()}<div class="hlegend">${REAL().map(p => `<span><i style="background:${p.col}"></i>${esc(p.name)}</span>`).join("")}</div></section>
      ${alertsPanel()}</div>
    <div class="mini-cards">${REAL().map(miniCard).join("")}</div>
    <div class="smore"><button class="btn" id="stMore">Plus de statistiques</button></div></div>`;
  $("#stMore").onclick = () => {
    const sh = modal(`${shead("Plus de statistiques")}<div class="morebody">${more}</div>`);
    $$("[data-usage]", sh).forEach(b => b.onclick = () => openUsageChoice(P.find(p => p.id === b.dataset.usage)));
    const st = $("#stc", sh); if (st) st.onclick = openContrib;
  };
  $$("[data-go]", $("#sv")).forEach(b => b.onclick = () => { $("#tabVillage").click(); select(P.find(p => p.id === b.dataset.go), null); });
  $$("[data-usage]", $("#sv")).forEach(b => b.onclick = () => openUsageChoice(P.find(p => p.id === b.dataset.usage)));
  const aa = $("#alall"); if (aa) aa.onclick = openAlerts;
  $$("[data-al]", $("#sv")).forEach(b => b.onclick = () => goAlert(alerts()[+b.dataset.al]));
  $$("[data-inb]", $("#sv")).forEach(b => b.onclick = () => openInbox(b.dataset.inb, "pr"));
}
function alertsPanel() {
  const A = alerts();
  return `<section class="panel"><h2>À surveiller${A.length ? ` · ${A.length}` : ""}</h2>${A.length ? `<ul class="list wrapt">${A.slice(0, 3).map((a, i) => `<li class="two"><button data-al="${i}" style="--c:${a.p.col}">${emb(a.p, 22)}<span class="t"><b>${esc(a.title)}</b><small>${esc(a.p.name)} · ${esc(a.detail || "")}</small></span><span class="kind" style="--kc:${SEVN[a.sev][1]}">${SEVN[a.sev][0]}</span></button></li>`).join("")}</ul><div class="acts"><button class="btn" id="alall">Tout voir</button></div>` : '<p class="hint">✅ Rien à signaler. Tout est au vert.</p>'}</section>`;
}
function miniCard(p) {
  const m = mainOf(p), cur = cP(p.days);
  return `<article class="mc" style="--c:${p.col}"><div class="hmh">${emb(p, 34)}<div style="min-width:0"><h3>${esc(p.name)}</h3><span class="pill" style="--pc:${STCOL[p.status]}"><span class="st s-${p.status}"></span>${STATUS[p.status]}</span></div></div>
    <div class="mn"><span><b>${cur}</b> commits</span><span><b>${p.prs}</b> demandes</span><span><b>${rel(p.pushed)}</b></span></div>
    <div class="acts"><button class="btn" data-go="${esc(p.id)}">Voir</button>${m ? `<a class="btn ico" ${ext(m.url)} title="Conversation principale" aria-label="Conversation principale">${ic("chat")}</a>` : ""}</div></article>`;
}
function projCard(p) {
  const m = mainOf(p), cur = cP(p.days);
  return `<article class="hpc" style="--c:${p.col}"><header><div style="display:flex;gap:12px;align-items:center;min-width:0">${emb(p, 42)}<div style="min-width:0"><h2>${esc(p.name)}</h2><span class="pill" style="--pc:${STCOL[p.status]}"><span class="st s-${p.status}"></span>${STATUS[p.status]} · NIV ${p.lvl}</span></div></div><button class="btn" data-go="${esc(p.id)}">Voir au village</button></header>
    <p class="hint" style="margin:0">${esc(p.description)}</p>
    <div class="htiles" style="grid-template-columns:repeat(auto-fit,minmax(120px,1fr))">${tile(rel(p.pushed), "Dernière activité")}${tile(`${cur} ${trendHTML(cur, cPrev(p.days))}`, `Commits sur ${PLABEL[PERIOD]}`)}${tile(`${p.prs} · ${p.issues}`, "PR · tâches")}${tile(p.exts.length ? `👥 ${p.exts.length}` : "Aucun", "Collaborateurs externes")}</div>
    <div class="spark">${bars(p.series, p.col)}</div>
    <div class="acts">${m ? `<a class="btn main" ${ext(m.url)}>${ic("chat")}Conversation principale</a>` : ""}${p.prs ? `<button class="btn" data-inb="${esc(p.id)}">${ic("pr")}${p.prs} à traiter</button>` : ""}${p.sites.map(u => `<a class="btn" ${ext(u)}>${ic("ext")}Site</a>`).join("")}${p.repos[0] ? `<a class="btn" ${ext(p.repos[0].url)}>${ic("repo")}${esc(p.repos[0].name)}</a>` : ""}</div>
    <details><summary class="hint" style="cursor:pointer">Dépôts (${p.repos.length})</summary><div class="tbl"><table><thead><tr><th>Dépôt</th><th>Activité</th><th>Tests</th><th>PR · tâches</th><th>Dernier commit</th></tr></thead><tbody>
      ${p.repos.map(r => `<tr><td><a ${ext(r.url)}>${esc(r.name)}</a>${r.private ? " 🔒" : ""}${r.error ? `<div class="ko">Erreur de lecture</div>` : ""}</td><td class="n">${rel(r.pushed)}</td><td>${r.ci ? `<a class="${r.ci.status === "success" ? "ok" : r.ci.status === "failure" ? "ko" : ""}" ${ext(r.ci.url)}>${r.ci.status === "success" ? "●" : r.ci.status === "failure" ? "✕" : "◐"}</a>` : "○"}</td><td class="n">${r.prs ?? 0} · ${r.issues ?? 0}</td><td class="hm">${esc(r.recent?.[0]?.msg || "—")}</td></tr>`).join("")}</tbody></table></div></details></article>`;
}

/* ===================== VUES & ÉVÉNEMENTS ===================== */
const panBy = d => stage.scrollBy({ left: d * PW * k * .9, behavior: "smooth" });
function updateNav() {
  const L = $("#navL"), Rr = $("#navR"); if (!L) return;
  const max = stage.scrollWidth - stage.clientWidth, x = stage.scrollLeft;
  L.hidden = x < 4; Rr.hidden = max < 4 || x > max - 4;
  $("#vdots").innerHTML = max < 4 ? "" : plots.map((pl, i) => { const on = Math.abs(pl.ox * k + PW * k / 2 - x - stage.clientWidth / 2) < PW * k / 2; return `<button class="vd${on ? " on" : ""}" data-i="${i}" style="--c:${pl.p.col}" aria-label="Aller à ${esc(pl.p.name)}" title="${esc(pl.p.name)}"></button>`; }).join("");
  $$("#vdots .vd").forEach(b => b.onclick = () => { const pl = plots[+b.dataset.i]; stage.scrollTo({ left: pl.ox * k + PW * k / 2 - stage.clientWidth / 2, behavior: "smooth" }); });
}
function ensureNav() {
  if ($("#navL")) return;
  $("#vv").insertAdjacentHTML("beforeend", '<button id="navL" class="navb" aria-label="Défiler vers la gauche" hidden>‹</button><button id="navR" class="navb" aria-label="Défiler vers la droite" hidden>›</button><div id="vdots"></div>');
  $("#navL").onclick = () => panBy(-1); $("#navR").onclick = () => panBy(1); stage.addEventListener("scroll", updateNav, { passive: true });
  stage.addEventListener("wheel", e => { if (!e.shiftKey && Math.abs(e.deltaY) > Math.abs(e.deltaX) && stage.scrollWidth > stage.clientWidth && stage.scrollHeight <= stage.clientHeight + 2) { stage.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
  updateNav();
}
function detailBtn() { document.body.classList.toggle("simple", !DETAIL); const b = $("#btnDetail"); if (!b) return; $("span", b).textContent = DETAIL ? "Mode détaillé" : "Mode simple"; b.setAttribute("aria-pressed", DETAIL); }
function setDetail(v) { DETAIL = !!v; lsSet("rph.detail", DETAIL ? "1" : "0"); detailBtn(); layout(); refreshAll(); frame(); }
function openSettings() {
  const seg = (id, opts, cur) => `<div class="hseg" id="${id}">${opts.map(([v, l]) => `<button data-v="${v}" aria-pressed="${String(v) === String(cur)}">${l}</button>`).join("")}</div>`;
  const sh = modal(`${shead("Réglages")}
    <div class="field"><label>Affichage du village</label>${seg("stDetail", [["0", "Simple"], ["1", "Détaillé"]], DETAIL ? 1 : 0)}<p class="hint">Simple : l'essentiel. Détaillé : ajoute les repères liés aux données (niveau, usage du site, arc-en-ciel, camion, ballon, utilisateurs, collaborateurs externes).</p></div>
    <div class="field"><label>Heure du village</label>${seg("stPhase", [["auto", "Auto"], ["dawn", "Aube"], ["day", "Jour"], ["dusk", "Soir"], ["night", "Nuit"]], PHASE)}</div>
    <div class="field"><label>Saison</label>${seg("stSeason", [["auto", "Auto"], ["spring", "Printemps"], ["summer", "Été"], ["autumn", "Automne"], ["winter", "Hiver"]], SEASON)}</div>
    <div class="field"><label>Thème de l'interface</label>${seg("stTheme", [["auto", "Auto"], ["dark", "Sombre"], ["light", "Clair"]], THEME)}</div>
    <div class="acts"><button class="btn" id="stAdd">Ajouter un projet</button><button class="btn" id="stHub">Modifier le hub avec Claude</button><button class="btn" id="stEggs">Trophées</button><button class="btn" id="stBk">Sauvegarder mes réglages</button><button class="btn" id="stOut">${ic("out")}Se déconnecter</button></div>`);
  const bind = (id, fn) => $$(`#${id} button`, sh).forEach(b => b.onclick = () => { $$(`#${id} button`, sh).forEach(x => x.setAttribute("aria-pressed", x === b)); fn(b.dataset.v); });
  bind("stDetail", v => setDetail(v === "1"));
  bind("stPhase", v => { PHASE = v; lsSet("rph.phase", v); phaseBtn(); frame(); });
  bind("stSeason", v => { SEASON = v; lsSet("rph.season", v); seasonBtn(); frame(); });
  bind("stTheme", v => { THEME = v; lsSet("rph.theme", v); applyTheme(); });
  $("#stEggs", sh).onclick = openEggs; $("#stAdd", sh).onclick = () => { closeModal && closeModal(); openAdd(); }; $("#stHub", sh).onclick = () => { closeModal && closeModal(); openHubMenu(); }; $("#stBk", sh).onclick = openBackup;
  $("#stOut", sh).onclick = () => { try { const r = indexedDB.deleteDatabase("rph"); r.onsuccess = r.onerror = r.onblocked = () => location.reload(); } catch { location.reload(); } };
}
function refreshAll() { renderHud(); buildPlates(); if (!$("#sv").hidden) renderStats(); if (SEL) renderDrawer(); if (REDUCE) frame(); }
function showView(v) {
  if (TOUR_END) TOUR_END();
  const vil = v === "village"; $("#per").hidden = vil; $("#vv").hidden = !vil; $("#sv").hidden = vil; $("#tabVillage").setAttribute("aria-pressed", vil); $("#tabStats").setAttribute("aria-pressed", !vil);
  try { history.replaceState(null, "", "#" + v); } catch {}
  if (vil) { layout(); ensureNav(); frame(); } else renderStats();
  maybeTour(v);
}
$("#tabVillage").onclick = () => showView("village"); $("#tabStats").onclick = () => showView("stats"); $("#brand").onclick = () => { showView("village"); deselect(); };
$$("#per [data-p]").forEach(b => b.onclick = () => { PERIOD = +b.dataset.p; lsSet("rph.period", String(PERIOD)); $$("#per [data-p]").forEach(x => x.setAttribute("aria-pressed", x === b)); refreshAll(); });
$("#btnConvs").onclick = openConvs; $("#btnHub").onclick = openHubMenu; $("#btnWalk").onclick = () => WALK ? stopWalk() : startWalk(); $("#btnSettings").onclick = openSettings; $("#btnDetail").onclick = () => setDetail(!DETAIL); detailBtn(); $("#btnInbox").onclick = () => openInbox();
$("#btnAdd").onclick = () => openAdd(); $("#btnSearch").onclick = openSearch; $("#btnHelp").onclick = openHelp; $("#btnGuide").onclick = openHelp;
document.addEventListener("keydown", e => {
  if (typeof e.key !== "string" || !e.key) return;
  const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || "") || !!document.activeElement?.isContentEditable || !!e.target?.isContentEditable;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); openSearch(); }
  else if (e.key === "/" && !typing) { e.preventDefault(); openSearch(); }
  else if (e.key === "Escape") { if ($(".modal", layer)) closeModal(); else if (SEL) deselect(); }
  else if ((e.key === "ArrowRight" || e.key === "ArrowLeft") && !typing && !$(".modal", layer) && !$("#vv").hidden && !$(".tcard", layer) && !WALK) { e.preventDefault(); panBy(e.key === "ArrowRight" ? 1 : -1); }
});
new ResizeObserver(() => { if (!$("#vv").hidden) { layout(); frame(); } }).observe(stage);
const SINCE = sinceLast();
renderHud();
showView(location.hash === "#stats" ? "stats" : "village");
if (!REDUCE) rafId = requestAnimationFrame(loop);
if (SINCE) setTimeout(() => showToast(SINCE), 2600);
maybeTour(curView());
