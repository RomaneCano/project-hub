// Espace « Pro » du Hub : tâches, planning, prospection, contacts, stratégie, veille, échéances, trésorerie, agent.
// Stockage local par défaut (aucune donnée dans le dépôt) ; synchronisation Supabase facultative (table pro_items, voir pro/schema.sql).
(() => {
const KINDS = ["task", "event", "contact", "mail", "strategy", "deadline", "msg", "competitor", "doc", "cash"];
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const pad2 = n => String(n).padStart(2, "0"), ymd = d => d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()), today = () => ymd(new Date());
const evT = s => (s || "").length > 10 ? fmtT(s) : "";
const J = (k, d) => { try { return JSON.parse(lsGet(k, "")) ?? d; } catch { return d; } };
const fmtD = s => { if (!s) return ""; const d = new Date(s); return isNaN(d) ? esc(s) : d.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" }); };
const fmtT = s => { const d = new Date(s); return isNaN(d) ? "" : d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }); };
const safeUrl = u => /^https?:\/\//i.test(u || "") ? u : "";

// ---------- stockage ----------
let items = J("rph.pro.items", []);
let CFG = J("rph.pro.cfg", { sb: null, treso: "", project: "" });
const saveLocal = () => lsSet("rph.pro.items", JSON.stringify(items));
const saveCfg = () => lsSet("rph.pro.cfg", JSON.stringify(CFG));
const of = k => items.filter(i => i.kind === k && !i.deleted);
let SESSION = J("rph.pro.session", null), syncMsg = "";

const sbH = () => ({ apikey: CFG.sb.anon, Authorization: "Bearer " + (SESSION?.access_token || CFG.sb.anon), "Content-Type": "application/json" });
async function sbLogin(email, pass) {
  const r = await fetch(CFG.sb.url.replace(/\/$/, "") + "/auth/v1/token?grant_type=password", { method: "POST", headers: { apikey: CFG.sb.anon, "Content-Type": "application/json" }, body: JSON.stringify({ email, password: pass }) });
  if (!r.ok) throw new Error("Connexion refusée (" + r.status + ")");
  const s = await r.json(); SESSION = { access_token: s.access_token, refresh_token: s.refresh_token, exp: Date.now() + s.expires_in * 1000, user: s.user?.id };
  lsSet("rph.pro.session", JSON.stringify(SESSION));
}
async function sbFresh() {
  if (!CFG.sb || !SESSION) return false;
  if (SESSION.exp - Date.now() < 60000) {
    const r = await fetch(CFG.sb.url.replace(/\/$/, "") + "/auth/v1/token?grant_type=refresh_token", { method: "POST", headers: { apikey: CFG.sb.anon, "Content-Type": "application/json" }, body: JSON.stringify({ refresh_token: SESSION.refresh_token }) });
    if (!r.ok) { SESSION = null; lsSet("rph.pro.session", ""); return false; }
    const s = await r.json(); SESSION = { access_token: s.access_token, refresh_token: s.refresh_token, exp: Date.now() + s.expires_in * 1000, user: s.user?.id }; lsSet("rph.pro.session", JSON.stringify(SESSION));
  }
  return true;
}
const row = i => ({ id: i.id, kind: i.kind, data: i.data, deleted: !!i.deleted, updated_at: new Date(i.ts).toISOString(), user_id: SESSION.user });
async function sbPush(list) {
  if (!list.length || !(await sbFresh())) return;
  const r = await fetch(CFG.sb.url.replace(/\/$/, "") + "/rest/v1/pro_items?on_conflict=id", { method: "POST", headers: { ...sbH(), Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(list.map(row)) });
  syncMsg = r.ok ? "Synchronisé " + new Date().toLocaleTimeString("fr-FR") : "Erreur de synchro (" + r.status + ")";
}
async function sbPull() {
  if (!(await sbFresh())) return;
  const r = await fetch(CFG.sb.url.replace(/\/$/, "") + "/rest/v1/pro_items?select=id,kind,data,deleted,updated_at&order=updated_at.desc&limit=5000", { headers: sbH() });
  if (!r.ok) { syncMsg = "Lecture impossible (" + r.status + ")"; return; }
  const byId = new Map(items.map(i => [i.id, i])); const toPush = [];
  for (const x of await r.json()) {
    const ts = Date.parse(x.updated_at), cur = byId.get(x.id);
    if (!cur || cur.ts < ts) byId.set(x.id, { id: x.id, kind: x.kind, data: x.data, deleted: x.deleted, ts });
  }
  const remote = new Set(); // éléments locaux plus récents ou inconnus du serveur -> envoyés
  const ids = new Set((await (await fetch(CFG.sb.url.replace(/\/$/, "") + "/rest/v1/pro_items?select=id,updated_at", { headers: sbH() })).json()).map(x => x.id + "|" + Date.parse(x.updated_at)));
  items = [...byId.values()]; items.forEach(i => { if (!ids.has(i.id + "|" + i.ts)) toPush.push(i); });
  saveLocal(); await sbPush(toPush); syncMsg = "Synchronisé " + new Date().toLocaleTimeString("fr-FR");
}
let pushQ = [], pushT = 0;
function put(kind, data, id) {
  let it = id && items.find(i => i.id === id);
  if (it) { it.data = { ...it.data, ...data }; it.ts = Date.now(); it.deleted = false; }
  else { it = { id: id || uid(), kind, data, ts: Date.now() }; items.push(it); }
  saveLocal(); if (CFG.sb && SESSION) { pushQ.push(it); clearTimeout(pushT); pushT = setTimeout(() => { const q = pushQ; pushQ = []; sbPush(q).then(() => render(true)); }, 600); }
  return it;
}
const del = id => { const it = items.find(i => i.id === id); if (it) { it.deleted = true; it.ts = Date.now(); saveLocal(); if (CFG.sb && SESSION) { pushQ.push(it); clearTimeout(pushT); pushT = setTimeout(() => { const q = pushQ; pushQ = []; sbPush(q); }, 600); } } };

// ---------- interface ----------
const ICONS = {
  plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
  edit: '<path d="M17 3a2.83 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/>',
  trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  checkc: '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>',
  x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
  send: '<line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>',
  clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  video: '<polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2"/>',
  mail: '<path d="M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/><polyline points="22,6 12,13 2,6"/>',
  user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  flag: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/>',
  search: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
  print: '<polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  ext: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>',
  alert: '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
  bolt: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
  chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  brief: '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',
  trend: '<polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/>',
  sliders: '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>',
  home: '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
  eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
  target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  dollar: '<line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
  db: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/>',
  sort: '<path d="M3 6h13M3 12h9M3 18h5"/><polyline points="17 15 20 18 23 15"/><line x1="20" y1="8" x2="20" y2="18"/>',
  doc: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  refresh: '<polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
  chevl: '<polyline points="15 18 9 12 15 6"/>', chevr: '<polyline points="9 18 15 12 9 6"/>',
};
const I = (n, s = 18) => `<svg class="pi" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ""}</svg>`;
const tg = (txt, c = "muted", ic = "") => `<span class="tg" style="--c:var(--${c})">${ic ? I(ic, 12) : ""}${esc(txt)}</span>`;
const ib = (ic, act, id, title, cls = "", extra = "") => `<button type="button" class="ib ${cls}" data-act="${act}"${id ? ` data-id="${id}"` : ""} ${extra} title="${esc(title)}" aria-label="${esc(title)}">${I(ic, 16)}</button>`;
const eur = n => (+n || 0).toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
const nrm = v => String(v || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const dd = s => Math.round((Date.parse(String(s).slice(0, 10) + "T00:00:00") - Date.parse(today() + "T00:00:00")) / 864e5);
const rel = s => { const n = dd(s); return n === 0 ? "aujourd'hui" : n === 1 ? "demain" : n === -1 ? "hier" : n > 1 ? (n >= 60 ? "dans " + Math.round(n / 30) + " mois" : "dans " + n + " j") : (n <= -60 ? "il y a " + Math.round(-n / 30) + " mois" : "il y a " + -n + " j"); };
const urg = s => { const n = dd(s); return n < 0 ? "bad" : n <= 2 ? "coral" : n <= 7 ? "warn" : n <= 30 ? "gold" : "blue"; };
const dueTag = (s, done) => !s ? "" : done ? tg(fmtD(s), "muted", "check") : tg(fmtD(s) + " · " + rel(s), urg(s), "calendar");
const jBadge = s => { const n = dd(s); return `<span class="jb" style="--c:var(--${urg(s)})"><b>${n === 0 ? "J" : n > 0 ? "J-" + n : "J+" + -n}</b></span>`; };
const hue = v => ["violet", "coral", "gold", "mint", "blue", "warn"][[...String(v || "")].reduce((a, c) => a + c.charCodeAt(0), 0) % 6];
const initials = n => String(n || "?").split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join("").toUpperCase();

// ---------- préférences ----------
const PD = { density: "comfort", zoom: "1", home: "today", weekStart: "1", calView: "month", weekends: true, showDone: true, defTime: "09:00", alertBal: "", alertMonths: "3" };
const PREF = () => ({ ...PD, ...(CFG.prefs || {}) });
const AG_ID = "6f1f1c0e-0000-4000-8000-0000000000a9";
const AG_D = { instant: "on", model: "claude-sonnet-5-5", passMin: "43", tone: "vous", maxMails: "10", signature: "", optout: "Si vous ne souhaitez plus recevoir de message de notre part, répondez simplement « stop » et nous ne vous écrirons plus.", avoid: "", segments: ["EHPAD", "Cliniques", "Dialyse", "Hôpitaux / GHT", "Transporteurs sanitaires", "CPTS"] };
const SEGS = ["EHPAD", "Cliniques", "Dialyse", "Hôpitaux / GHT", "Transporteurs sanitaires", "CPTS", "Médecins de ville", "Collectivités et CCAS"];
const nextPass = () => { const m = Math.min(59, Math.max(0, +agentCfg().passMin || 43)), n = new Date(), t = new Date(n); t.setSeconds(0, 0); t.setMinutes(m); if (t <= n) t.setHours(t.getHours() + 1); return { at: t, min: Math.round((t - n) / 60000) }; };
const fmtIn = min => min < 60 ? min + " min" : Math.floor(min / 60) + " h " + String(min % 60).padStart(2, "0");
const agentCfg = () => ({ ...AG_D, ...(items.find(i => i.id === AG_ID && !i.deleted)?.data || {}) });
const saveAgent = patch => put("doc", { type: "reglages-agent", title: "Réglages de l'agent (ne pas supprimer)", project: "", ...agentCfg(), ...patch }, AG_ID);
function toast(msg) { const t = Object.assign(document.createElement("div"), { className: "toast", textContent: msg }); document.body.appendChild(t); setTimeout(() => t.remove(), 1800); }


// ---------- réponse instantanée (fonction Supabase agent-chat) ----------
let TYPING = false, INSTANT = null, INSTANT_ERR = "";
const fnUrl = () => CFG.sb.url.replace(/\/$/, "") + "/functions/v1/agent-chat";
async function pingAgent() {
  if (!(CFG.sb && SESSION) || !(await sbFresh())) { INSTANT = null; return; }
  try { const r = await fetch(fnUrl(), { method: "POST", headers: sbH(), body: JSON.stringify({ ping: true }) }); const j = await r.json().catch(() => ({})); INSTANT = r.ok ? { hasKey: !!j.hasKey } : { hasKey: false, http: r.status }; }
  catch { INSTANT = { hasKey: false, http: 0 }; }
  render(true);
}
async function askNow(it) {
  if (!(CFG.sb && SESSION) || agentCfg().instant === "off") return;
  TYPING = true; INSTANT_ERR = ""; render(true);
  try {
    await sbPush([it]);
    if (!(await sbFresh())) throw new Error("session expirée");
    const r = await fetch(fnUrl(), { method: "POST", headers: sbH(), body: JSON.stringify({ message_id: it.id }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { INSTANT_ERR = j.error || ("erreur " + r.status); if (j.error === "no_api_key") INSTANT = { hasKey: false }; }
    await sbPull();
  } catch (e) { INSTANT_ERR = String(e.message || e); }
  TYPING = false; render(true);
}

// ---------- projets, état ----------
const allProjects = () => (typeof D !== "undefined" && D?.projects ? D.projects : []).map(x => ({ id: x.id, name: x.name }));
const PRO_NAMES = [/careway/i];
const projects = () => { const a = allProjects(), p = a.filter(x => PRO_NAMES.some(r => r.test(x.name) || r.test(x.id))); return p.length ? p : a.length ? [a[0]] : [{ id: "careway", name: "CareWay" }]; };
const curProj = () => { const p = projects(); return p.some(x => x.id === CFG.project) ? CFG.project : p[0].id; };
const inProj = x => (x.data.project || projects()[0].id) === curProj();
let SEC = PREF().home || "today", MAIL_SEL = new Set(), MAIL_FILTER = "draft";
const CAL = { y: new Date().getFullYear(), m: new Date().getMonth(), view: PREF().calView, sel: today() };
const CT = { q: "", g: "all" };
const UI = { tf: "all", ts: "due", ms: "recent", cs: "name", ws: "name", ds: "date", ys: "date", yc: "all", dt: true };
const KC = { ev: "violet", tk: "coral", dl: "gold" }, KL = { ev: "Rendez-vous", tk: "Tâche", dl: "Échéance" };
const CT_GROUPS = { accompagnement: "Accompagnement", terrain: "Santé et terrain", institution: "Institutions", interop: "Interopérabilité", industrie: "Industrie", recherche: "Recherche", financement: "Financement", mail: "Repérés dans vos mails", manuel: "Ajoutés à la main" };
const CT_COL = { accompagnement: "violet", terrain: "mint", institution: "blue", interop: "coral", industrie: "gold", recherche: "warn", financement: "mint", mail: "muted", manuel: "muted" };
const ctGroup = c => { const m = (c.data.source || "").match(/\((\w+)\)/); if (m && CT_GROUPS[m[1]]) return m[1]; return c.data.source === "mail" ? "mail" : "manuel"; };
const MS = { draft: ["à valider", "gold", "clock"], approved: ["validé", "mint", "check"], sent: ["brouillon créé", "blue", "mail"], rejected: ["refusé", "bad", "x"] };
const GM = "https://mail.google.com/mail/?authuser=carewaypro@gmail.com#all/";
const srcChip = x => !x ? "" : x.url && /^https:\/\/(www\.)?google\.com\/calendar\//.test(x.url) ? `<a class="tg src" href="${esc(x.url)}" target="_blank" rel="noopener" title="Ouvrir l'événement dans Google Agenda">${I("calendar", 12)}${esc(x.label || "Google Agenda")}</a>` : x.id ? `<a class="tg src" href="${GM}${encodeURIComponent(x.id)}" target="_blank" rel="noopener" title="Ouvrir le mail d'origine">${I("mail", 12)}${esc(x.label || "mail d'origine")}</a>` : "";
const PRIO = { high: ["Haute", "bad"], normal: ["Normale", "muted"], low: ["Basse", "blue"] };

// ---------- styles ----------
const css = document.createElement("style");
css.textContent = `
:root{--blue:#5ab0ff}@media (prefers-color-scheme:light){:root:not([data-theme="dark"]){--blue:#1f78d1}}:root[data-theme="light"]{--blue:#1f78d1}
#pv,.pmodal,.toast{--body:ui-sans-serif,system-ui,-apple-system,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;font-family:var(--body)}
#pv{flex:1;min-height:0;display:grid;grid-template-columns:232px 1fr;background:var(--bg);font-weight:500;letter-spacing:-.003em}#pv[hidden]{display:none}
body.inpro #per,body.inpro #tools{display:none}
.pi{flex:none;vertical-align:-3px}
#pnav{background:var(--solid);border-right:2px solid var(--line);padding:14px 10px;display:flex;flex-direction:column;gap:2px;overflow:auto}
#pnav .proj{display:flex;align-items:center;gap:10px;padding:8px 10px 14px;font-weight:700}
#pnav .proj i{width:34px;height:34px;border-radius:9px;display:grid;place-items:center;background:var(--violet);color:#fff;font-style:normal}
#pnav select{width:100%;margin-bottom:8px;padding:9px 10px}
#pnav .gl{font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:var(--muted);padding:14px 12px 4px;font-weight:700}
#pnav button{border:0;background:none;color:var(--muted);text-align:left;padding:9px 12px;border-radius:11px;cursor:pointer;font-weight:700;display:flex;align-items:center;gap:11px}
#pnav button:hover{background:var(--bg2);color:var(--fg)}#pnav button[aria-current="page"]{background:color-mix(in srgb,var(--violet) 16%,transparent);color:var(--violet);box-shadow:inset 3px 0 0 var(--violet)}
#pnav .n{margin-left:auto;font-size:11px;border-radius:99px;padding:1px 8px;color:#fff;background:var(--c,var(--coral))}
#pmain{overflow:auto;padding:24px clamp(14px,3vw,36px) 96px;font-size:calc(14px * var(--pz,1))}
#pmain h2{margin:0;font:700 24px var(--body);letter-spacing:-.02em;display:flex;align-items:center;gap:12px}
#pmain h2 .hi{width:40px;height:40px;border-radius:10px;display:grid;place-items:center;color:var(--c,var(--violet));background:color-mix(in srgb,var(--c,var(--violet)) 14%,transparent)}
#pmain .sub{color:var(--muted);margin:6px 0 18px}
body.dens-compact #pmain .row{padding:4px 0}body.dens-compact .pc{padding:10px 12px}body.dens-compact .ct summary{padding:5px 6px}
.pcards{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:14px}
.pc{background:var(--solid);border:1px solid var(--line);border-radius:12px;padding:16px 18px;display:grid;gap:10px;align-content:start;box-shadow:0 1px 2px var(--shadow)}
.pc h3{margin:0;font:700 12px var(--body);display:flex;align-items:center;gap:8px;text-transform:uppercase;letter-spacing:.07em;color:var(--muted)}
.pc.wide{grid-column:1/-1}
.tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(168px,1fr));gap:12px;margin-bottom:16px}
.tile{--c:var(--violet);border:1px solid var(--line);border-left:4px solid var(--c);background:var(--solid);border-radius:12px;padding:14px 16px;text-align:left;cursor:pointer;display:grid;gap:2px;color:var(--fg);font:inherit;position:relative;box-shadow:0 1px 2px var(--shadow)}
.tile:hover{border-color:var(--c);box-shadow:0 4px 14px var(--shadow)}.tile .ti{width:32px;height:32px;border-radius:9px;display:grid;place-items:center;color:var(--c);background:color-mix(in srgb,var(--c) 14%,transparent);margin-bottom:6px}
.tile b{font:700 24px/1.15 var(--body);letter-spacing:-.02em;overflow:hidden;text-overflow:ellipsis}.tile span:not(.ti){color:var(--muted);font-weight:600;font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.row{display:flex;gap:12px;align-items:center;padding:10px 0;border-bottom:1px solid var(--line)}.row:last-child{border:0}.row .t{flex:1;min-width:0}.row .t b{display:block}
.row .m,.m{color:var(--muted);font-size:12px;font-weight:600}.done .t b{text-decoration:line-through;color:var(--muted)}
.trow{--c:var(--line);border-left:4px solid var(--c);padding-left:12px}
.tags{display:flex;gap:6px;flex-wrap:wrap;margin-top:5px}
.tg{--c:var(--muted);display:inline-flex;align-items:center;gap:5px;font-size:11px;font-weight:700;border-radius:99px;padding:2px 9px;color:var(--c);background:color-mix(in srgb,var(--c) 11%,transparent);border:1px solid color-mix(in srgb,var(--c) 30%,transparent);white-space:nowrap}
.jb{--c:var(--blue);display:grid;place-items:center;min-width:54px;height:38px;border-radius:9px;color:var(--c);background:color-mix(in srgb,var(--c) 11%,transparent);border:1px solid color-mix(in srgb,var(--c) 35%,transparent);font-size:14px}
.ib{width:32px;height:32px;border-radius:9px;border:1.5px solid transparent;background:none;color:var(--muted);display:inline-grid;place-items:center;cursor:pointer;padding:0}
.ib:hover{background:var(--bg2);color:var(--violet);border-color:var(--line)}.ib.no:hover{color:var(--bad)}.ib.ok:hover{color:var(--mint)}
.pb{border:1px solid var(--line);background:var(--solid);color:var(--fg);border-radius:9px;padding:7px 13px;cursor:pointer;font-weight:600;font-size:13px;display:inline-flex;align-items:center;gap:7px}
.pb:hover{border-color:var(--violet)}.pb.pri{background:var(--violet);border-color:var(--violet);color:#fff}.pb.ok{background:var(--mint);border-color:var(--mint);color:#06281c}.pb.no{color:var(--bad)}.pb.sm{padding:4px 9px;font-size:12px}
.bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:14px}
.sortb{display:inline-flex;align-items:center;gap:6px;color:var(--muted);font-weight:700;font-size:12px}
#pmain input,#pmain select,#pmain textarea,.pmodal input,.pmodal textarea,.pmodal select{font:600 14px var(--body);background:var(--bg2);color:var(--fg);border:1.5px solid var(--line);border-radius:10px;padding:8px 11px}
#pmain input:focus,#pmain select:focus,#pmain textarea:focus,.pmodal input:focus,.pmodal textarea:focus,.pmodal select:focus{outline:2px solid color-mix(in srgb,var(--violet) 55%,transparent);border-color:var(--violet)}
#pmain textarea,.pmodal textarea{width:100%;min-height:96px;resize:vertical}
table.pt{width:100%;border-collapse:collapse}table.pt th{text-align:left;color:var(--muted);font-size:11px;text-transform:uppercase;letter-spacing:.06em;padding:8px;border-bottom:2px solid var(--line)}table.pt td{padding:10px 8px;border-bottom:1px solid var(--line);vertical-align:middle}
table.pt tr:hover td{background:color-mix(in srgb,var(--violet) 5%,transparent)}
.chart{width:100%;height:auto;max-height:260px}
.chat{display:grid;gap:10px;max-height:56vh;overflow:auto;padding:4px}.msg{display:flex;gap:10px;align-items:flex-end}.msg.user{flex-direction:row-reverse}
.msg .av{width:30px;height:30px;border-radius:50%;display:grid;place-items:center;color:#fff;background:var(--coral);flex:none}.msg.agent .av{background:var(--violet)}
.bub{max-width:76%;padding:10px 14px;border-radius:16px;white-space:pre-wrap}.bub.user{background:var(--violet);color:#fff;border-bottom-right-radius:4px}.bub.agent{background:var(--solid2);border:1px solid var(--line);border-bottom-left-radius:4px}
.typing{display:inline-flex;gap:4px;padding:4px 2px}.typing b{width:7px;height:7px;border-radius:50%;background:var(--muted);animation:tp 1s infinite}.typing b:nth-child(2){animation-delay:.15s}.typing b:nth-child(3){animation-delay:.3s}@keyframes tp{0%,60%,100%{opacity:.25;transform:none}30%{opacity:1;transform:translateY(-3px)}}
.tplbody{white-space:pre-wrap;font-size:13px;line-height:1.55;background:var(--bg);border:1px solid var(--line);border-radius:10px;padding:12px 14px;max-height:260px;overflow:auto}.tplbody mark{background:color-mix(in srgb,var(--gold) 30%,transparent);color:inherit;border-radius:4px;padding:0 3px}

.rep{display:grid;gap:18px;max-width:1100px}
.rmeta{display:flex;gap:8px;flex-wrap:wrap}
.rsum{background:var(--solid);border:1px solid var(--line);border-left:5px solid var(--violet);border-radius:12px;padding:18px 22px;box-shadow:0 1px 2px var(--shadow)}
.rsum h3{margin:0 0 10px;font:700 12px var(--body);text-transform:uppercase;letter-spacing:.08em;color:var(--violet);display:flex;gap:8px;align-items:center}
.rsum ol{margin:0;padding-left:0;list-style:none;counter-item:s;display:grid;gap:10px}.rsum li{counter-increment:s;position:relative;padding-left:42px;font-size:1.04em;line-height:1.55;min-height:28px}
.rsum li::before{content:counter(s);position:absolute;left:0;top:0;width:28px;height:28px;border-radius:50%;background:color-mix(in srgb,var(--violet) 16%,transparent);color:var(--violet);display:grid;place-items:center;font-weight:700;font-size:13px}
.rep .tile b{white-space:normal;font-size:21px;overflow:visible}
.rsec{background:var(--solid);border:1px solid var(--line);border-radius:12px;padding:20px 22px;box-shadow:0 1px 2px var(--shadow);display:grid;gap:12px}
.rsec h3{margin:0;font:700 17px var(--body);display:flex;gap:12px;align-items:center;color:var(--fg);text-transform:none;letter-spacing:-.01em}
.rsec h3 i{width:28px;height:28px;border-radius:8px;background:color-mix(in srgb,var(--violet) 14%,transparent);color:var(--violet);display:grid;place-items:center;font-style:normal;font-size:13px;font-weight:700}
.rsec p{margin:0;line-height:1.6}.rsec ul{margin:0;padding-left:20px;display:grid;gap:6px;line-height:1.55}
.tscroll{overflow-x:auto;border:1px solid var(--line);border-radius:10px}.tscroll table{min-width:620px}
table.rt th{background:var(--bg2);position:sticky;top:0}table.rt td{font-size:13.5px;line-height:1.45;vertical-align:top}table.rt td.fc{font-weight:600;min-width:150px}
table.rt.res td{text-align:right}table.rt.res td.fc{text-align:left}table.rt tr.tot td{font-weight:700;background:color-mix(in srgb,var(--violet) 6%,transparent)}
.sim input[type=number]{width:110px;text-align:right}
.callout{--c:var(--gold);display:flex;gap:12px;align-items:flex-start;padding:12px 16px;border-radius:10px;background:color-mix(in srgb,var(--c) 10%,transparent);border:1px solid color-mix(in srgb,var(--c) 35%,transparent);border-left:4px solid var(--c);line-height:1.5}
.canvas{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:12px}
.cv{--c:var(--violet);border:1px solid var(--line);border-top:4px solid var(--c);border-radius:10px;padding:12px 14px;background:var(--bg)}.cv h4{margin:0 0 6px;font:700 12px var(--body);text-transform:uppercase;letter-spacing:.07em;color:var(--c)}.cv ul{margin:0;padding-left:18px;display:grid;gap:4px;font-size:13.5px}
.recos{display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:14px}
.reco{--c:var(--violet);border:1px solid var(--line);border-left:5px solid var(--c);border-radius:12px;padding:14px 16px;background:var(--bg);display:grid;gap:9px;align-content:start}
.reco .rh{display:flex;gap:10px;align-items:flex-start}.reco .rp{background:var(--c);color:#fff;font-weight:700;font-size:12px;border-radius:7px;padding:3px 8px}.reco .rh b{line-height:1.35}
.reco .rw{display:grid;grid-template-columns:96px 1fr;gap:10px;font-size:13.5px;line-height:1.5}.reco .rw span{color:var(--muted);font-weight:700;font-size:11px;text-transform:uppercase;letter-spacing:.06em;padding-top:2px}
a.cite,span.cite{display:inline-grid;place-items:center;min-width:26px;height:19px;padding:0 5px;margin:0 1px;border-radius:6px;font-size:11px;font-weight:700;color:var(--blue);background:color-mix(in srgb,var(--blue) 13%,transparent);text-decoration:none;vertical-align:1px}
a.cite:hover{background:var(--blue);color:#fff}tr.flash td{background:color-mix(in srgb,var(--gold) 30%,transparent)!important;transition:background 2s}
.legend2{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
@media print{.rsec,.rsum,.reco{break-inside:avoid;box-shadow:none}.tscroll{overflow:visible}.tscroll table{min-width:0}}

.slw{container-type:inline-size;aspect-ratio:16/9;position:relative;width:100%;border-radius:10px;overflow:hidden;box-shadow:0 2px 14px rgba(0,0,0,.25);background:#fff}
.sl{position:absolute;inset:0;font-size:1.55cqw;display:flex;flex-direction:column;padding:5cqw 6cqw 3.4cqw;background:var(--bg);color:var(--fg);font-family:var(--fb);line-height:1.35;--ico:var(--ac)}
.sl h1,.sl h2,.sl h3,.sl p,.sl ul{margin:0}.sl h2{font:var(--fhw) 2.4em/1.1 var(--fh);color:var(--hc);text-transform:var(--tt);letter-spacing:var(--ls);margin-bottom:.9em}
.sl h1{font:var(--fhw) 4.1em/1.05 var(--fh);color:var(--hc);text-transform:var(--tt);letter-spacing:var(--ls)}.sl h3{font:700 1.18em/1.2 var(--fh2);color:var(--c3)}
.sl footer{margin-top:auto;display:flex;justify-content:space-between;font-size:.62em;opacity:.8;padding-top:.8em}
.sl .big{font-size:1.9em;line-height:1.3;font-weight:600;max-width:34em}.sl .cap{margin-top:auto;font-size:.95em;opacity:.9;padding-top:.8em}
.sl .wm{font:800 1.6em var(--fh2);letter-spacing:-.02em;background:#fff;border-radius:99px;padding:.15em .7em;display:inline-block}.wm i{font-style:normal;color:#1A73E8}.wm b{color:#43B02A}
.sl .cvr,.sl .cls{display:flex;flex-direction:column;gap:.9em;justify-content:center;height:100%}.sl .tag{font-size:1.5em;opacity:.95}.sl .by{font-size:1.15em;font-weight:700}.sl .url{margin-top:auto;font-weight:700}
.ly-cover,.ly-closing{padding-bottom:3cqw}
.stg{display:grid;gap:1.4em;margin-top:.4em}
.stg,.cdg,.clg,.stp{flex:1;align-content:center}.stg.c1{grid-template-columns:1fr}.stg.c2{grid-template-columns:1fr 1fr}.stg.c3{grid-template-columns:repeat(3,1fr)}.stg.c4{grid-template-columns:repeat(4,1fr)}
.sx{background:var(--card);color:var(--cf);border-radius:1.2em;padding:1.1em 1.2em;display:grid;gap:.3em;border-left:.35em solid var(--ac)}.sx b{font:var(--fhw) 2.9em/1 var(--fh);color:var(--num)}.sx span{font-weight:700}.sx small{opacity:.75;font-size:.78em}
.cdg,.clg{display:grid;gap:1.1em}.cdg.c2,.clg.c2{grid-template-columns:repeat(2,1fr)}.cdg.c3,.clg.c3{grid-template-columns:repeat(3,1fr)}.cdg.c4,.clg.c4{grid-template-columns:repeat(4,1fr)}
.cd2{background:var(--card);color:var(--cf);border-radius:1em;padding:1em 1.1em;border-top:.32em solid var(--kc);display:grid;gap:.4em;align-content:start;--kc:var(--ac)}.cd2[style*="--k:1"]{--kc:var(--ac2)}.cd2[style*="--k:2"]{--kc:var(--ac3)}.cd2[style*="--k:3"]{--kc:var(--ac4)}
.cd2 .ico{width:2.4em;height:2.4em;border-radius:50%;display:grid;place-items:center;color:var(--kc);background:color-mix(in srgb,var(--kc) 16%,transparent)}.cd2 h3,.cl h3{color:var(--cf)}.cd2 p{font-size:.95em}
.stp{display:grid;gap:.9em;grid-auto-flow:column;grid-auto-columns:1fr}.stp.s5,.stp.s6,.stp.s7,.stp.s8{grid-auto-flow:row;grid-template-columns:repeat(4,1fr)}
.sp{background:var(--card);color:var(--cf);border-radius:1em;padding:.9em 1em;display:grid;gap:.3em;align-content:start;position:relative;padding-top:1.7em}.sp .num{position:absolute;top:-.8em;left:.9em;width:1.9em;height:1.9em;border-radius:50%;background:var(--ac);color:var(--acf);display:grid;place-items:center;font-weight:800}.sp h3{color:var(--cf)}.sp p{font-size:.92em}
.cl{background:var(--card);color:var(--cf);border-radius:1em;padding:1em 1.1em;display:grid;gap:.5em;align-content:start}.cl .bd{justify-self:start;background:color-mix(in srgb,var(--ac) 18%,transparent);color:var(--c3);border-radius:99px;padding:.15em .8em;font-weight:700;font-size:.85em}.cl ul{padding-left:1.1em;display:grid;gap:.25em;font-size:.92em}
.sltb{width:100%;border-collapse:collapse;background:var(--card);color:var(--cf);border-radius:.8em;overflow:hidden;font-size:.95em}.sltb th{background:var(--ac);color:var(--acf);text-align:left;padding:.6em .8em}.sltb td{padding:.55em .8em;border-top:1px solid color-mix(in srgb,var(--cf) 12%,transparent)}
.chw{background:var(--card);color:var(--cf);border-radius:1em;padding:.8em;flex:1;min-height:0;display:grid;place-items:center}.chw .chart{max-height:100%;max-width:70%}
.tlw{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:1em;position:relative;margin-top:1.2em}.tlw::before{content:"";position:absolute;left:0;right:0;top:2.55em;height:.2em;background:var(--ac);opacity:.6}
.tl{display:grid;gap:.5em;justify-items:start;position:relative}.tl .dt{font:700 1.15em var(--fh2);color:var(--hc)}.tl i{width:1.1em;height:1.1em;border-radius:50%;background:var(--ac);border:.2em solid var(--bg);margin-top:.2em;z-index:1}.tl p{font-size:.95em}
.sl blockquote{margin:auto 0;font:600 2.3em/1.3 var(--fh2);max-width:24em}.sl cite{font-style:normal;font-weight:700;opacity:.9}.sl .bl{padding-left:1.2em;margin-top:.8em;display:grid;gap:.3em;font-size:1.25em}
.ctc{display:flex;gap:1.5em;flex-wrap:wrap;margin-top:.6em}.ctc span{display:grid;font-weight:700}.ctc em{font-style:normal;font-weight:600;font-size:.75em;opacity:.8}
.op{display:grid;grid-template-columns:30% 1fr;margin:-5cqw -6cqw -3.4cqw;height:calc(100% + 8.4cqw)}.op aside{background:#0A2A6B;color:#fff;padding:3.2cqw 2.4cqw;display:flex;flex-direction:column;gap:1em}.op aside .ctc{flex-direction:column;gap:.3em;margin-top:auto}.op .who{background:#1d4fb4;border-radius:1em;padding:1em;display:grid;gap:.2em}.op main{padding:3.2cqw 3cqw;display:flex;flex-direction:column;gap:.8em;background:#f7fafd;color:#0A2A6B}.op main h2{color:#0A2A6B}.op main .stg{flex:0 0 auto}.op main .big{font-size:1.7em;margin:auto 0 1.6em;line-height:1.25}.op main .sx b{font-size:2.2em}
.th-vert{--bg:#66B8A8;--fg:#1F4F46;--hc:#fff;--tt:uppercase;--ls:0;--fh:'Playfair Display',serif;--fh2:'Playfair Display',serif;--fhw:700;--fb:'Bree Serif',serif;--card:#fff;--cf:#1F4F46;--c3:#1F4F46;--ac:#2A8C85;--ac2:#43B02A;--ac3:#1A73E8;--ac4:#E8A33D;--acf:#fff;--num:#2A8C85}
.th-bleu{--bg:linear-gradient(135deg,#3C82C9,#1D5FA3);--fg:#fff;--hc:#fff;--tt:uppercase;--ls:.01em;--fh:'Anton',sans-serif;--fh2:'Anton',sans-serif;--fhw:400;--fb:'Open Sans',sans-serif;--card:#fff;--cf:#0B3A6E;--c3:#fff;--ac:#C0152B;--ac2:#2A8C85;--ac3:#E8A33D;--ac4:#1A73E8;--acf:#fff;--num:#C0152B}
.th-clair{--bg:#F8FBFC;--fg:#33414B;--hc:#2A8C85;--tt:none;--ls:-.01em;--fh:'Montserrat',sans-serif;--fh2:'Montserrat',sans-serif;--fhw:800;--fb:'Open Sans',sans-serif;--card:#fff;--cf:#33414B;--c3:#2A8C85;--ac:#2A8C85;--ac2:#1A73E8;--ac3:#C0152B;--ac4:#E8A33D;--acf:#fff;--num:#1F3B4D}
.th-marine{--bg:#0A2A6B;--fg:#DCE8FF;--hc:#fff;--tt:uppercase;--ls:.01em;--fh:'Montserrat',sans-serif;--fh2:'Montserrat',sans-serif;--fhw:800;--fb:'Open Sans',sans-serif;--card:#123A8C;--cf:#fff;--c3:#fff;--ac:#43B02A;--ac2:#1A73E8;--ac3:#66B8A8;--ac4:#E8A33D;--acf:#fff;--num:#7FD6FF}
.sx{align-content:start}.th-clair .sx,.th-clair .cd2,.th-clair .sp,.th-clair .cl{box-shadow:0 2px 10px rgba(30,60,80,.1)}.th-vert .chw .chart,.th-bleu .chw .chart{color:#1F4F46}
.deckbar{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:12px}.dtitle{font-size:1.1em}.deckw{display:grid;grid-template-columns:150px minmax(0,1fr);gap:16px;align-items:start}
.rail{display:grid;gap:8px;max-height:72vh;overflow:auto;padding-right:4px}.rt{position:relative;border:2px solid transparent;border-radius:12px;cursor:pointer}.rt.on{border-color:var(--violet)}.rt span{position:absolute;left:5px;top:3px;z-index:2;font-size:11px;font-weight:700;background:rgba(0,0,0,.55);color:#fff;border-radius:6px;padding:0 5px}
.mini{pointer-events:none}.stage{display:grid;gap:10px}.sbar{display:flex;gap:6px;align-items:center}
.swg{display:grid;gap:8px}.sw2{display:flex;align-items:center;gap:10px;font-weight:600}.sw2 i{width:28px;height:28px;border-radius:8px;border:1px solid var(--line)}.sw2 small{color:var(--muted);margin-left:auto}.plist{margin:0;padding-left:20px;display:grid;gap:6px;line-height:1.5}
.present{position:fixed;inset:0;background:#000;z-index:100;display:grid;place-items:center}.pstage{width:min(100vw,calc(100vh * 16 / 9))}.pstage .slw{border-radius:0;box-shadow:none}.phud{position:fixed;bottom:14px;left:50%;transform:translateX(-50%);display:flex;gap:10px;align-items:center;background:rgba(20,20,30,.8);color:#fff;border-radius:99px;padding:6px 12px;opacity:.25;transition:.2s}.phud:hover{opacity:1}.pnotes{position:fixed;left:14px;bottom:14px;max-width:360px;background:rgba(20,20,30,.85);color:#fff;border-radius:10px;padding:10px 14px;font-size:13px;opacity:.25}.pnotes:hover{opacity:1}
#deckprint{display:none}
@media(max-width:900px){.deckw{grid-template-columns:1fr}.rail{grid-auto-flow:column;grid-auto-columns:150px;max-height:none;overflow-x:auto}}
@media print{@page{size:297mm 167mm;margin:0}body.pd #app,body.pd .pmodal,body.pd .toast{display:none!important}body.pd #deckprint{display:block}body.pd #deckprint .slw{width:297mm;height:167mm;border-radius:0;box-shadow:none;page-break-after:always;break-after:page}body.pd{background:#fff;overflow:visible}}
.bub small{display:block;opacity:.7;font-size:11px;margin-top:4px}
.empty{color:var(--muted);padding:22px;text-align:center;border:1.5px dashed var(--line);border-radius:14px}
.alertb{display:flex;gap:10px;align-items:center;padding:12px 16px;border-radius:14px;margin-bottom:14px;font-weight:700;color:var(--bad);background:color-mix(in srgb,var(--bad) 12%,transparent);border:1.5px solid color-mix(in srgb,var(--bad) 40%,transparent)}
.pmodal{position:fixed;inset:0;background:rgba(8,6,24,.6);backdrop-filter:blur(3px);display:grid;place-items:center;z-index:60;padding:14px}
.pmodal>form{background:var(--solid);border:1px solid var(--line);border-top:4px solid var(--c,var(--violet));border-radius:14px;padding:22px;width:min(560px,100%);max-height:90dvh;overflow:auto;display:grid;gap:12px;box-shadow:0 20px 60px rgba(0,0,0,.45)}
.pmodal h3{margin:0;display:flex;align-items:center;gap:10px;font:700 17px var(--body)}.pmodal label{display:grid;gap:4px;font-size:12px;color:var(--muted);font-weight:700}
.seg{display:flex;gap:6px;flex-wrap:wrap}.seg button{flex:1;justify-content:center}
.fab{position:fixed;right:26px;bottom:26px;width:54px;height:54px;border-radius:50%;border:0;background:var(--violet);color:#fff;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,.28);z-index:45;display:grid;place-items:center}
.fab:hover{filter:brightness(1.1)}
.toast{position:fixed;left:50%;bottom:28px;transform:translateX(-50%);background:var(--fg);color:var(--bg);padding:10px 18px;border-radius:99px;font-weight:700;z-index:80;box-shadow:0 6px 20px rgba(0,0,0,.35)}
/* calendrier */
.cal-wrap{display:grid;grid-template-columns:minmax(0,1fr) 330px;gap:16px;align-items:start}
.cal-top{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:12px}.cal-top h3{margin:0 8px;font:700 20px var(--body);text-transform:capitalize;min-width:170px;color:var(--fg);letter-spacing:0}
.cal{display:grid;border:1px solid var(--line);border-radius:12px;overflow:hidden;background:var(--solid);box-shadow:0 1px 2px var(--shadow)}
.cal .dh{padding:8px 4px;font-size:12px;color:var(--muted);text-align:center;font-weight:700;border-bottom:1.5px solid var(--line);background:var(--bg2);text-transform:uppercase;letter-spacing:.05em}
.cd{min-height:108px;border-right:1px solid var(--line);border-bottom:1px solid var(--line);padding:5px;cursor:pointer;display:flex;flex-direction:column;gap:3px;overflow:hidden;min-width:0}
.cd.out{opacity:.4}.cd.we{background:color-mix(in srgb,var(--muted) 7%,transparent)}.cd.sel{outline:2px solid var(--violet);outline-offset:-2px}
.cd .n{font-size:12px;font-weight:700;align-self:flex-start;padding:1px 7px}.cd.today .n{background:var(--violet);color:#fff;border-radius:99px}
.cch{--c:var(--violet);font-size:11px;font-weight:700;border-radius:6px;padding:1px 6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;border-left:3px solid var(--c);background:color-mix(in srgb,var(--c) 17%,transparent);line-height:1.55}
.cch.done{text-decoration:line-through;opacity:.5}.more{font-size:11px;color:var(--muted);font-weight:700;padding-left:4px}
.legend{display:flex;gap:14px;font-size:12px;color:var(--muted);font-weight:700;flex-wrap:wrap;margin-bottom:10px}.legend i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:5px}
.dayp{position:sticky;top:0}.dot{width:10px;height:10px;border-radius:3px;flex:none;background:var(--c)}
/* interlocuteurs */
.ctbar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px}.ctbar input[type=search]{flex:1;min-width:200px}
.ct{border-bottom:1px solid var(--line)}.ct summary{display:grid;grid-template-columns:40px minmax(150px,1.1fr) minmax(0,2fr) minmax(0,1.3fr) auto;gap:12px;align-items:center;padding:9px 6px;cursor:pointer;list-style:none}
.ct summary::-webkit-details-marker{display:none}.ct summary:hover,.ct[open] summary{background:var(--bg2)}.ct .nm{font-weight:700}.ct .m{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ct .bd{padding:6px 12px 14px 58px;display:grid;gap:8px}
.av2{--c:var(--violet);width:36px;height:36px;border-radius:50%;display:grid;place-items:center;font-weight:700;font-size:13px;color:var(--c);background:color-mix(in srgb,var(--c) 18%,transparent);border:1.5px solid color-mix(in srgb,var(--c) 45%,transparent)}
.gh{margin:20px 0 4px;font:700 12px var(--body);text-transform:uppercase;letter-spacing:.08em;color:var(--muted)}
/* réglages */
.set-wrap{display:grid;grid-template-columns:200px minmax(0,1fr);gap:24px;max-width:1080px}
.set-nav{position:sticky;top:0;align-self:start;display:grid;gap:3px}.set-nav button{border:0;background:none;color:var(--muted);text-align:left;padding:9px 12px;border-radius:10px;cursor:pointer;font-weight:700;display:flex;gap:10px;align-items:center}.set-nav button:hover{background:var(--bg2);color:var(--fg)}
.scard{background:var(--solid);border:1px solid var(--line);border-radius:12px;padding:4px 22px 8px;margin-bottom:18px;box-shadow:0 1px 2px var(--shadow);scroll-margin-top:10px}
.scard>header{display:flex;align-items:center;gap:12px;padding:16px 0 10px;border-bottom:1px solid var(--line)}.scard>header i{width:36px;height:36px;border-radius:9px;display:grid;place-items:center;color:var(--c,var(--violet));background:color-mix(in srgb,var(--c,var(--violet)) 14%,transparent)}
.scard>header h3{margin:0;font:700 16px var(--body);color:var(--fg);text-transform:none;letter-spacing:0}.scard>header p{margin:0;color:var(--muted);font-size:12px}
.srow{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:20px;align-items:center;padding:14px 0;border-bottom:1px solid color-mix(in srgb,var(--line) 60%,transparent)}.srow:last-child{border:0}
.srow b{display:block}.hint{display:block;color:var(--muted);font-size:12px;font-weight:600;margin-top:2px}.sc{display:flex;gap:8px;align-items:center;flex-wrap:wrap;justify-content:flex-end}.srow.col{grid-template-columns:1fr}.srow.col .sc{justify-content:flex-start}
.segc{display:inline-flex;background:var(--bg2);border:1.5px solid var(--line);border-radius:11px;padding:3px;gap:2px}.segc button{border:0;background:none;padding:6px 13px;border-radius:8px;cursor:pointer;font-weight:700;color:var(--muted);font-size:13px}.segc button[aria-pressed="true"]{background:var(--violet);color:#fff}
.sw{position:relative;display:inline-block;width:46px;height:26px}.sw input{opacity:0;width:0;height:0;position:absolute}.sw i{position:absolute;inset:0;border-radius:99px;background:var(--line);transition:.2s;cursor:pointer}
.sw i::after{content:"";position:absolute;left:3px;top:3px;width:20px;height:20px;border-radius:50%;background:#fff;transition:.2s;box-shadow:0 1px 4px rgba(0,0,0,.3)}.sw input:checked+i{background:var(--mint)}.sw input:checked+i::after{transform:translateX(20px)}.sw input:disabled+i{opacity:.6;cursor:not-allowed}
.chips{display:flex;gap:7px;flex-wrap:wrap}.chips label{display:inline-flex;align-items:center;gap:6px;font-size:13px;color:var(--fg);padding:5px 11px;border-radius:99px;border:1.5px solid var(--line);cursor:pointer;background:var(--bg2)}.chips label:has(input:checked){background:color-mix(in srgb,var(--violet) 18%,transparent);border-color:var(--violet)}.chips input{accent-color:var(--violet)}
.stat{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:700;border-radius:99px;padding:4px 12px}.stat.on{color:var(--mint);background:color-mix(in srgb,var(--mint) 15%,transparent)}.stat.off{color:var(--muted);background:var(--bg2)}
.tl{list-style:none;display:flex;gap:18px;flex-wrap:wrap;padding:0;margin:6px 0}.tl li{display:flex;align-items:center;gap:7px;color:var(--muted);font-weight:700}.tl li span{width:12px;height:12px;border-radius:50%;border:2px solid var(--line)}.tl li.on{color:var(--fg)}.tl li.on span{background:var(--mint);border-color:var(--mint)}.how{padding-left:20px;display:grid;gap:6px}
.pipe{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:12px}.more{text-align:center;padding:8px 0}.pcol{background:var(--bg2);border:1px solid var(--line);border-top:3px solid var(--c);border-radius:12px;padding:10px;display:grid;gap:8px;align-content:start}.pcol h4{display:flex;justify-content:space-between;font-size:12px;text-transform:uppercase;letter-spacing:.06em;color:var(--muted)}.pcard{background:var(--solid);border:1px solid var(--line);border-left:3px solid var(--c);border-radius:10px;padding:10px;display:grid;gap:6px}
.tg.src{max-width:min(300px,100%);text-decoration:none;cursor:pointer}.tg.src:hover{border-color:var(--violet)}.tg{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#pmain .cal-wrap>*,#pmain .twocol>*,#pmain .pc,#pmain .tile,#pmain .row .t{min-width:0}
#pmain .bar{flex-wrap:wrap}
#pmain .rep,#pmain .rep>*{min-width:0;max-width:100%}
@media(max-width:760px){#pmain table.rt{display:block;overflow-x:auto;max-width:100%}}
#pmain .tg{max-width:100%}#pmain .tags,#pmain .row{min-width:0}
#pmain .tiles{grid-template-columns:repeat(auto-fit,minmax(min(100%,150px),1fr))}
@media(max-width:760px){#pmain input,#pmain select{min-width:0;max-width:100%}}
.post{white-space:pre-wrap;line-height:1.55;max-height:260px;overflow:auto}.grp{margin:18px 0 8px}.cards2{display:grid;grid-template-columns:repeat(auto-fill,minmax(340px,1fr));gap:14px}
.twocol{grid-template-columns:minmax(0,1.6fr) minmax(0,1fr)}
@media(max-width:900px){.cal-wrap{grid-template-columns:1fr}.twocol{grid-template-columns:minmax(0,1fr)}.dayp{position:static}.set-wrap{grid-template-columns:1fr}.set-nav{position:static;grid-auto-flow:column;overflow:auto}}
@media(max-width:760px){#pv{grid-template-columns:1fr;grid-template-rows:auto 1fr}#pnav{flex-direction:row;overflow:auto;border-right:0;border-bottom:2px solid var(--line);padding:8px}#pnav .gl,#pnav .proj{display:none}#pnav button{white-space:nowrap}
.cd{min-height:56px}.cch{font-size:0;height:5px;padding:0;border-left-width:0;border-radius:99px}.cal .dh{font-size:11px}.ct summary{grid-template-columns:40px 1fr auto}.ct summary .m,.ct summary .tg{grid-column:2/-1}.ct .bd{padding-left:12px}.fab{right:16px;bottom:16px}.srow{grid-template-columns:1fr}.sc{justify-content:flex-start}}
@media print{body{overflow:visible}#top,#pnav,.noprint,#layer,.fab,.ib{display:none!important}#app{display:block;height:auto}#pv{display:block;background:#fff;color:#000}#pmain{overflow:visible;padding:0}.pc,.tile{break-inside:avoid;border-color:#bbb;background:#fff;color:#000;box-shadow:none}}
`;
document.head.appendChild(css);


const css2 = document.createElement("style");
css2.textContent = `
#pv{display:flex;flex-direction:column;grid-template-columns:none}
#phead{background:var(--solid);border-bottom:1px solid var(--line);position:relative;z-index:5}
.ptop{display:flex;align-items:center;gap:18px;padding:0 clamp(12px,2.4vw,28px);overflow:hidden}
.ptop .proj{display:flex;align-items:center;gap:10px;font-weight:700;padding:10px 0;white-space:nowrap}
.ptop .proj i{width:30px;height:30px;border-radius:8px;display:grid;place-items:center;background:var(--violet);color:#fff;font-style:normal}
.ptabs{display:flex;gap:2px;overflow-x:auto;scrollbar-width:none;flex:1}.ptabs::-webkit-scrollbar{display:none}
.ptabs button{border:0;background:none;color:var(--muted);padding:14px 14px;cursor:pointer;font-weight:600;font-size:14px;display:flex;align-items:center;gap:8px;border-bottom:3px solid transparent;margin-bottom:-1px;white-space:nowrap}
.ptabs button:hover{color:var(--fg)}.ptabs button[aria-selected="true"]{color:var(--violet);border-bottom-color:var(--violet)}
.ptabs .n,.psub .n{font-size:11px;border-radius:99px;padding:0 7px;color:#fff;background:var(--c,var(--coral));font-weight:700}
.psub{display:flex;gap:6px;padding:8px clamp(12px,2.4vw,28px);background:var(--bg2);border-top:1px solid var(--line);overflow-x:auto;scrollbar-width:none}
.psub button{border:1px solid transparent;background:none;color:var(--muted);padding:6px 13px;border-radius:99px;cursor:pointer;font-weight:600;font-size:13px;white-space:nowrap;display:flex;gap:7px;align-items:center}
.psub button:hover{color:var(--fg);background:color-mix(in srgb,var(--violet) 8%,transparent)}.psub button[aria-selected="true"]{background:var(--violet);color:#fff}
#pmain{flex:1;min-height:0}
.ph{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;flex-wrap:wrap}.ph .sub{margin-top:6px}
.printhead{display:none}
@media(max-width:760px){.ptop .proj span,.ptop .proj select{display:none}.ptabs button{padding:12px 10px}}
@media print{.printhead{display:block;font-weight:700;border-bottom:2px solid #000;padding-bottom:6px;margin-bottom:14px}#phead,.phr{display:none!important}#pv{display:block}}
`;
document.head.appendChild(css2);


const css3 = document.createElement("style");
css3.textContent = `
.ctr{display:grid;grid-template-columns:40px minmax(170px,1.3fr) minmax(0,1.2fr) auto auto auto;gap:12px;align-items:center;padding:9px 8px;border-bottom:1px solid var(--line);cursor:pointer;border-radius:8px}
.ctr:hover,.ctr:focus-visible{background:var(--bg2);outline:none}.ctr .nm{display:grid;font-weight:700;min-width:0}.ctr .nm .m{font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ctr .org{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ctr .ra{display:flex;gap:2px}.ctr .tg-col{min-width:0}
.fiche{background:var(--solid);border:1px solid var(--line);border-top:4px solid var(--c,var(--violet));border-radius:14px;width:min(860px,100%);max-height:92dvh;overflow:auto;box-shadow:0 20px 60px rgba(0,0,0,.45)}
.fiche>header{display:flex;gap:16px;align-items:center;padding:20px 22px 12px}.fiche .fh{flex:1;min-width:0}.fiche h3{margin:0;font:600 22px var(--body);letter-spacing:-.01em;text-transform:none;color:var(--fg)}.fiche h3 b{font-weight:800}
.av2.big{width:64px;height:64px;font-size:22px}.fx{display:flex;gap:2px}
.fq{display:flex;gap:8px;flex-wrap:wrap;padding:0 22px 14px;border-bottom:1px solid var(--line)}
.fgrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;padding:18px 22px 22px}
.fgrid section{--c:var(--muted);border:1px solid var(--line);border-left:4px solid var(--c);border-radius:12px;padding:14px 16px;background:var(--bg)}.fgrid section.wide{grid-column:1/-1}
.fgrid h4{margin:0 0 8px;font:700 11px var(--body);text-transform:uppercase;letter-spacing:.08em;color:var(--muted);display:flex;gap:7px;align-items:center}.fgrid p{margin:0 0 8px;line-height:1.5;white-space:pre-wrap}
.kv{display:flex;justify-content:space-between;gap:12px;padding:5px 0;border-bottom:1px dashed var(--line)}.kv:last-child{border:0}.kv span{color:var(--muted);font-size:12px}.kv b{font-weight:600;text-align:right;overflow-wrap:anywhere}
@media(max-width:760px){.ctr{grid-template-columns:40px 1fr auto}.ctr .org,.ctr .tg-col{grid-column:2/-1}.fgrid{grid-template-columns:1fr}}
@media print{body.pm #app{display:none!important}body.pm .pmodal{position:static;background:none;display:block;padding:0;backdrop-filter:none}body.pm .fiche{box-shadow:none;border:1px solid #888;max-height:none;overflow:visible;background:#fff;color:#000}.noprint{display:none!important}}
`;
document.head.appendChild(css3);

// ---------- onglet et vue ----------
$(".tabs").insertAdjacentHTML("beforeend", '<button id="tabPro" aria-pressed="false">Pro</button>');
$("#app").insertBefore(Object.assign(document.createElement("main"), { id: "pv", hidden: true }), $("#layer"));
const pv = $("#pv");
const _show = showView;
showView = function (v) {
  if (v === "pro") {
    $("#vv").hidden = true; $("#sv").hidden = true; pv.hidden = false; document.body.classList.add("inpro");
    $("#tabVillage").setAttribute("aria-pressed", false); $("#tabStats").setAttribute("aria-pressed", false); $("#tabPro").setAttribute("aria-pressed", true);
    try { history.replaceState(null, "", "#pro"); } catch {} render(); return;
  }
  pv.hidden = true; document.body.classList.remove("inpro"); $("#tabPro").setAttribute("aria-pressed", false); _show(v);
};
$("#tabPro").onclick = () => showView("pro");
$("#tabVillage").onclick = () => showView("village"); $("#tabStats").onclick = () => showView("stats");
$("#brand").onclick = () => { showView("village"); deselect(); };
function applyPrefs() { const p = PREF(); document.body.classList.toggle("dens-compact", p.density === "compact"); pv.style.setProperty("--pz", p.zoom); }
applyPrefs();

// ---------- graphiques SVG ----------
function chart(c) {
  const L = c.labels || [], Vv = (c.values || []).map(Number), max = Math.max(1, ...Vv), W = 520, H = 220, p = 28;
  const col = ["#8b6bff", "#ff7a9c", "#ffc857", "#46e6a8", "#ff9f43", "#6ec1ff"];
  if (c.type === "donut") {
    const tot = Vv.reduce((a, b) => a + b, 0) || 1; let a0 = -Math.PI / 2, s = "";
    Vv.forEach((v, i) => { const a1 = a0 + v / tot * 2 * Math.PI, R = 80, r = 48, cx = 100, cy = 110, big = a1 - a0 > Math.PI ? 1 : 0;
      const Pt = (R2, a) => `${cx + R2 * Math.cos(a)},${cy + R2 * Math.sin(a)}`;
      s += `<path d="M${Pt(R, a0)} A${R},${R} 0 ${big} 1 ${Pt(R, a1 - .001)} L${Pt(r, a1 - .001)} A${r},${r} 0 ${big} 0 ${Pt(r, a0)}Z" fill="${col[i % 6]}"/>`; a0 = a1; });
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img">${s}${L.map((l, i) => `<g transform="translate(230 ${40 + i * 24})"><rect width="12" height="12" rx="3" fill="${col[i % 6]}"/><text x="20" y="11" fill="currentColor" font-size="13">${esc(l)} — ${Vv[i]}</text></g>`).join("")}</svg>`;
  }
  const bw = (W - 2 * p) / Math.max(1, L.length);
  if (c.type === "line") {
    const pts = Vv.map((v, i) => [p + bw * (i + .5), H - p - (H - 2 * p) * v / max]);
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img"><polyline fill="none" stroke="#8b6bff" stroke-width="3" points="${pts.map(q => q.join(",")).join(" ")}"/>${pts.map((q, i) => `<circle cx="${q[0]}" cy="${q[1]}" r="4" fill="#ff7a9c"/><text x="${q[0]}" y="${H - 8}" font-size="11" text-anchor="middle" fill="currentColor">${esc(L[i])}</text><text x="${q[0]}" y="${q[1] - 8}" font-size="11" text-anchor="middle" fill="currentColor">${Vv[i]}</text>`).join("")}</svg>`;
  }
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img">${Vv.map((v, i) => { const h = (H - 2 * p) * v / max; return `<rect x="${p + bw * i + 6}" y="${H - p - h}" width="${bw - 12}" height="${h}" rx="5" fill="${col[i % 6]}"/><text x="${p + bw * (i + .5)}" y="${H - 8}" font-size="11" text-anchor="middle" fill="currentColor">${esc(L[i])}</text><text x="${p + bw * (i + .5)}" y="${H - p - h - 5}" font-size="11" text-anchor="middle" fill="currentColor">${v}</text>`; }).join("")}</svg>`;
}
function parseCash(text) {
  const t = text.replace(/^﻿/, "").trim(), first = t.split(/\r?\n/)[0] || "", sep = (first.match(/;/g) || []).length >= (first.match(/,/g) || []).length ? ";" : ",";
  const rows = []; let cur = [], cell = "", q = false;
  for (let i = 0; i < t.length; i++) { const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true; else if (c === sep) { cur.push(cell); cell = ""; }
    else if (c === "\n") { cur.push(cell.replace(/\r$/, "")); rows.push(cur); cur = []; cell = ""; } else cell += c; }
  if (cell || cur.length) { cur.push(cell.replace(/\r$/, "")); rows.push(cur); }
  const norm = h => nrm(h).trim(), H = (rows.shift() || []).map(norm);
  const ix = re => H.findIndex(h => re.test(h)), iD = ix(/date/), iL = ix(/libell|label|description|intitule|objet|nom/), iM = ix(/^montant|amount|somme|valeur/), iC = ix(/categ|type|poste/), iIn = ix(/entree|credit|recette/), iOut = ix(/sortie|debit|depense/);
  const num = v => { let x = String(v ?? "").replace(/[€\s ]/g, ""); if (!x) return NaN; if (x.includes(",") && x.includes(".")) x = x.replace(/\./g, "").replace(",", "."); else x = x.replace(",", "."); return parseFloat(x); };
  const dt = v => { v = String(v || "").trim(); let m = v.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return m[0]; m = v.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})/); if (m) return (m[3].length === 2 ? "20" + m[3] : m[3]) + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0"); return ""; };
  const out = []; let skipped = 0;
  if (iD < 0 || (iM < 0 && iIn < 0 && iOut < 0)) return { rows: [], skipped: rows.length };
  rows.forEach(r => { if (r.every(c => !String(c).trim())) return; const date = dt(r[iD]); let amount = iM >= 0 ? num(r[iM]) : (num(r[iIn]) || 0) - Math.abs(num(r[iOut]) || 0);
    if (!date || !isFinite(amount)) { skipped++; return; } out.push({ date, label: (iL >= 0 ? r[iL] : "") || "Sans libellé", amount: Math.round(amount * 100) / 100, cat: iC >= 0 ? r[iC] || "" : "" }); });
  return { rows: out, skipped };
}

// ---------- données dérivées ----------
const cashBal = () => of("cash").filter(inProj).filter(c => c.data.date <= today()).reduce((a, c) => a + (+c.data.amount || 0), 0);
const PRN = { high: 3, normal: 2, low: 1 };
const taskSort = { due: (a, b) => (a.data.due || "9999").localeCompare(b.data.due || "9999") || b.ts - a.ts, recent: (a, b) => b.ts - a.ts, prio: (a, b) => PRN[b.data.prio || "normal"] - PRN[a.data.prio || "normal"] || taskSort.due(a, b), title: (a, b) => (a.data.title || "").localeCompare(b.data.title || "", "fr") };
const taskFilter = t => { const td = today(), d = t.data.due; switch (UI.tf) { case "late": return !t.data.done && d && d < td; case "today": return !t.data.done && d === td; case "week": return !t.data.done && d && dd(d) >= 0 && dd(d) <= 7; case "nodate": return !t.data.done && !d; case "done": return t.data.done; default: return !t.data.done; } };
function calItems() {
  const m = {}, add = (d, x) => { if (d) (m[d] ||= []).push(x); }, p = PREF();
  of("event").filter(inProj).forEach(e => { const st = e.data.start || ""; add(st.slice(0, 10), { k: "ev", id: e.id, t: evT(st), label: e.data.title, link: e.data.link, notes: e.data.notes, src: e.data.src, o: st.length > 10 ? st.slice(11, 16) : "00:00" }); });
  of("task").filter(inProj).filter(t => p.showDone || !t.data.done).forEach(t => add(t.data.due, { k: "tk", id: t.id, label: t.data.title, done: !!t.data.done, notes: t.data.notes, src: t.data.src, o: "99:98" }));
  of("deadline").filter(inProj).forEach(d => add(d.data.date, { k: "dl", id: d.id, label: d.data.label, notes: d.data.notes, src: d.data.src, o: "99:99" }));
  Object.values(m).forEach(a => a.sort((x, y) => x.o.localeCompare(y.o)));
  return m;
}
const sortSel = (key, opts) => `<label class="sortb noprint">${I("sort", 15)}<select data-sort="${key}" aria-label="Trier">${opts.map(([v, l]) => `<option value="${v}"${UI[key] === v ? " selected" : ""}>${l}</option>`).join("")}</select></label>`;
const head = (ic, c, title, sub) => `<div class="ph"><div><h2><span class="hi" style="--c:var(--${c})">${I(ic, 22)}</span>${title}</h2><p class="sub">${sub}</p></div><div class="phr noprint"><button class="pb" data-act="print" title="Imprimer cette page">${I("print", 15)}Imprimer</button></div></div>`;
const taskRow = t => { const d = t.data, td = today(), late = !d.done && d.due && d.due < td, c = d.done ? "var(--line)" : d.prio === "high" ? "var(--bad)" : d.due ? `var(--${urg(d.due)})` : "var(--line)";
  return `<div class="row trow${d.done ? " done" : ""}" style="--c:${c}"><input type="checkbox" data-act="tdone" data-id="${t.id}"${d.done ? " checked" : ""} aria-label="Fait"><div class="t" data-act="otask" data-id="${t.id}" style="cursor:pointer" title="Ouvrir la fiche de la tâche"><b>${esc(d.title)}</b><div class="tags">${dueTag(d.due, d.done)}${d.prio && d.prio !== "normal" ? tg(PRIO[d.prio][0], PRIO[d.prio][1], "flag") : ""}${d.from === "agent" ? tg("proposée par l'agent", "violet", "bolt") : ""}${d.delegated ? tg({ queued: "confiée à l'agent", doing: "en cours", done: "faite par l'agent" }[d.agentStatus || "queued"] || "agent", "violet", "send") : ""}${late ? tg("en retard", "bad", "alert") : ""}${srcChip(d.src)}</div></div>${!d.done && !d.delegated ? ib("send", "delegate", t.id, "Déléguer à l'agent") : ""}${ib("edit", "edit", t.id, "Modifier")}${ib("trash", "rm", t.id, "Supprimer", "no")}</div>`; };


// ---------- rapports de stratégie ----------
const CONF = { H: ["Confiance haute", "mint"], M: ["Confiance moyenne", "gold"], L: ["Confiance faible", "bad"], F: ["Confiance faible", "bad"] };
const fmt = t => esc(t).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")
  .replace(/\[([A-Z]\d{1,2})\]/g, (m, id) => `<a class="cite" data-act="src" data-id="${id}" href="#">${id}</a>`)
  .replace(/\{F\}/g, tg("Fait", "mint")).replace(/\{D\}/g, tg("Déclaratif", "blue")).replace(/\{E\}/g, tg("Estimation", "gold"))
  .replace(/\{H\}/g, tg("Confiance haute", "mint")).replace(/\{M\}/g, tg("Confiance moyenne", "gold")).replace(/\{L\}/g, tg("Confiance faible", "bad"));
const PRIOC = { 1: "bad", 2: "gold", 3: "blue" }, IMPC = { Fort: "mint", Moyen: "gold", Faible: "muted" }, EFFC = { Faible: "mint", Moyen: "gold", Élevé: "bad" };
function reportHtml(r) {
  const d = r.data, sec = (x, i) => `<section class="rsec"><h3><i>${i + 1}</i>${esc(x.h)}</h3>${x.p ? `<p>${fmt(x.p)}</p>` : ""}${x.bullets ? `<ul>${x.bullets.map(b => `<li>${fmt(b)}</li>`).join("")}</ul>` : ""}
    ${x.canvas ? `<div class="canvas">${x.canvas.map(c => `<div class="cv" style="--c:var(--${c.c || "violet"})"><h4>${esc(c.h)}</h4><ul>${c.items.map(b => `<li>${fmt(b)}</li>`).join("")}</ul></div>`).join("")}</div>` : ""}
    ${x.table ? `<div class="tscroll"><table class="pt rt"><thead><tr>${x.table.cols.map(c => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${x.table.rows.map(rw => `<tr>${rw.map((c, j) => `<td${j === 0 ? ' class="fc"' : ""}>${fmt(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>` : ""}
    ${x.chart ? `<div class="pc" style="max-width:640px">${x.chartTitle ? `<h3>${esc(x.chartTitle)}</h3>` : ""}${chart(x.chart)}</div>` : ""}
    ${x.sim ? simHtml() : ""}
    ${x.note ? `<div class="callout" style="--c:var(--${x.note.tone || "gold"})">${I(x.note.tone === "bad" ? "alert" : "bolt", 16)}<div>${fmt(x.note.text)}</div></div>` : ""}</section>`;
  const rec = c => `<div class="reco" style="--c:var(--${PRIOC[c.prio] || "violet"})"><div class="rh"><span class="rp">P${c.prio || "?"}</span><b>${fmt(c.t)}</b></div><div class="tags">${tg("Impact " + c.impact, IMPC[c.impact] || "muted", "trend")}${tg("Effort " + c.effort, EFFC[c.effort] || "muted", "clock")}</div><div class="rw"><span>Pourquoi</span><div>${fmt(c.why)}</div></div>${c.risk ? `<div class="rw"><span>Risque</span><div>${fmt(c.risk)}</div></div>` : ""}<div class="rw"><span>Prochaine étape</span><div>${fmt(c.next)}</div></div></div>`;
  return `<article class="rep">
    <div class="rmeta noprint">${tg(d.status || "À jour", d.status === "À vérifier" ? "gold" : "mint", d.status === "À vérifier" ? "alert" : "check")}${tg("Mis à jour le " + (d.asof || ""), "muted", "clock")}${d.next ? tg("Prochaine révision : " + d.next, "blue", "refresh") : ""}</div>
    ${d.summary ? `<div class="rsum"><h3>${I("target", 16)}À retenir</h3><ol>${d.summary.map(x => `<li>${fmt(x)}</li>`).join("")}</ol></div>` : ""}
    ${d.kpis ? `<div class="tiles">${d.kpis.map(k => `<div class="tile" style="--c:var(--${k.tone || "violet"});cursor:default"><b>${esc(k.v)}</b><span style="white-space:normal">${fmt(k.l)}</span></div>`).join("")}</div>` : ""}
    ${(d.sections || []).map(sec).join("")}
    ${d.recos ? `<section class="rsec"><h3><i>${I("check", 14)}</i>Recommandations</h3><div class="recos">${d.recos.map(rec).join("")}</div></section>` : ""}
    <p class="m legend2">Lecture : ${tg("Fait", "mint")} source lue, ${tg("Déclaratif", "blue")} affirmation de l'émetteur, ${tg("Estimation", "gold")} jugement à valider. Les numéros entre crochets renvoient à l'onglet Sources.</p></article>`;
}
const SIM_PRE = {
  prudent: { pilots: [1, 1, 2], pilotPrice: [15000, 20000, 20000], vehEnd: [0, 15, 60], vehPrice: 35, trips: [0, 5000, 30000], tripFee: 0.3, salary: [0, 0, 24000] },
  central: { pilots: [1, 2, 3], pilotPrice: [20000, 25000, 25000], vehEnd: [0, 40, 150], vehPrice: 45, trips: [0, 15000, 90000], tripFee: 0.4, salary: [0, 24000, 36000] },
  ambitieux: { pilots: [2, 3, 5], pilotPrice: [25000, 30000, 30000], vehEnd: [20, 100, 400], vehPrice: 55, trips: [2000, 40000, 250000], tripFee: 0.5, salary: [0, 30000, 48000] },
};
const SIM_BASE = { hosting: [21, 250, 250], tools: [100, 100, 100], security: [8000, 0, 0], legal: [2400, 2400, 2400], funding: [12250, 0, 0] };
const simP = () => ({ sc: "central", ...SIM_BASE, ...SIM_PRE.central, ...(CFG.plan || {}) });
function simCalc(p) {
  let prev = 0, cash = 0; const out = [];
  for (let i = 0; i < 3; i++) {
    const pil = p.pilots[i] * p.pilotPrice[i], sub = ((prev + p.vehEnd[i]) / 2) * p.vehPrice * 12, vr = p.trips[i] * p.tripFee, ca = pil + sub + vr;
    const ch = p.hosting[i] * 12 + p.tools[i] * 12 + p.security[i] + p.legal[i] + p.salary[i], res = ca - ch; cash += res + p.funding[i]; prev = p.vehEnd[i];
    out.push({ y: 2027 + i, pil, sub, vr, ca, ch, res, cash });
  }
  return out;
}
function simHtml() {
  const p = simP(), o = simCalc(p), arr = (k, l, hint, step = 1) => `<tr><td class="fc">${l}${hint ? `<div class="m">${hint}</div>` : ""}</td>${[0, 1, 2].map(i => `<td><input type="number" step="${step}" min="0" data-plan="${k}" data-i="${i}" value="${p[k][i]}"></td>`).join("")}</tr>`;
  const one = (k, l, hint, step = 1) => `<tr><td class="fc">${l}${hint ? `<div class="m">${hint}</div>` : ""}</td><td colspan="3"><input type="number" step="${step}" min="0" data-plan="${k}" value="${p[k]}"></td></tr>`;
  const be = o.find(x => x.res > 0);
  return `<div class="sim"><div class="bar noprint" style="margin-bottom:8px"><b style="margin-right:6px">Scénario</b>${["prudent", "central", "ambitieux"].map(k => `<button class="pb${p.sc === k ? " pri" : ""}" data-act="simsc" data-v="${k}">${k[0].toUpperCase() + k.slice(1)}</button>`).join("")}<span class="m">Chaque case est modifiable. Ce sont des hypothèses, pas une prévision.</span></div>
  <div class="tscroll"><table class="pt rt"><thead><tr><th>Hypothèse</th><th>2027</th><th>2028</th><th>2029</th></tr></thead><tbody>
  ${arr("pilots", "Sites pilotes en prestation", "Contrats sous 60 000 € HT : dispense de procédure [M1]")}${arr("pilotPrice", "Prix d'un pilote (€ HT)", "Hypothèse : repère devis reçus 4 000 à 40 000 €", 500)}${arr("vehEnd", "Véhicules abonnés fin d'année", "À valider avec 3 transporteurs")}${one("vehPrice", "Prix par véhicule et par mois (€ HT)", "Repère : à partir de 60 € chez Drivesoft [B4]", 1)}${arr("trips", "Courses tracées par an", "Part variable, hypothèse", 500)}${one("tripFee", "Forfait par course tracée (€)", "Hypothèse, sans commission sur le transporteur", 0.05)}
  ${arr("hosting", "Hébergement (€ par mois)", "VPS actuel 21 € [C1] ; HDS estimé 200 à 300 € [D1]")}${arr("tools", "Outils et IA (€ par mois)", "À renseigner : abonnements réels")}${arr("security", "Audit de sécurité (€)", "Hypothèse, devis à obtenir")}${arr("legal", "Juridique, comptabilité, société (€ par an)", "Hypothèse")}${arr("salary", "Rémunération de la fondatrice (€ par an)", "Choix à faire")}${arr("funding", "Financements non dilutifs (€)", "Dotations déjà obtenues : 12 250 € [D1]")}
  </tbody></table></div>
  <div class="tscroll"><table class="pt rt res"><thead><tr><th>Résultat du modèle</th>${o.map(x => `<th>${x.y}</th>`).join("")}</tr></thead><tbody>
  <tr><td class="fc">Chiffre d'affaires pilotes</td>${o.map(x => `<td>${eur(x.pil)}</td>`).join("")}</tr><tr><td class="fc">Chiffre d'affaires abonnements</td>${o.map(x => `<td>${eur(x.sub)}</td>`).join("")}</tr><tr><td class="fc">Chiffre d'affaires variable</td>${o.map(x => `<td>${eur(x.vr)}</td>`).join("")}</tr>
  <tr class="tot"><td class="fc">Chiffre d'affaires total</td>${o.map(x => `<td>${eur(x.ca)}</td>`).join("")}</tr><tr><td class="fc">Charges</td>${o.map(x => `<td>${eur(x.ch)}</td>`).join("")}</tr>
  <tr class="tot"><td class="fc">Résultat d'exploitation</td>${o.map(x => `<td style="color:var(--${x.res < 0 ? "bad" : "mint"})">${eur(x.res)}</td>`).join("")}</tr><tr class="tot"><td class="fc">Trésorerie cumulée, financements inclus</td>${o.map(x => `<td style="color:var(--${x.cash < 0 ? "bad" : "mint"})">${eur(x.cash)}</td>`).join("")}</tr></tbody></table></div>
  <div class="pcards"><div class="pc"><h3>Résultat par année</h3>${chart({ type: "bar", labels: o.map(x => x.y), values: o.map(x => Math.round(x.res)) })}</div><div class="pc"><h3>Trésorerie cumulée</h3>${chart({ type: "line", labels: o.map(x => x.y), values: o.map(x => Math.round(x.cash)) })}</div></div>
  <div class="callout" style="--c:var(--${be ? "mint" : "gold"})">${I("bolt", 16)}<div>${be ? `Dans ce scénario, le résultat d'exploitation devient positif en <b>${be.y}</b>.` : "Dans ce scénario, le résultat d'exploitation reste négatif jusqu'en 2029 : la trésorerie dépend des financements non dilutifs."} ${p.pilotPrice.some(v => v > 60000) ? "Un prix de pilote au-dessus de 60 000 € HT sort de la dispense de procédure [M1]." : ""}</div></div></div>`;
}
function srcTable() {
  const m = of("strategy").find(x => x.data.master); const L = (m?.data.sources || []).slice().sort((a, b) => a.id.localeCompare(b.id, "fr", { numeric: true }));
  return L.length ? `<div class="pc wide"><div class="tscroll"><table class="pt"><thead><tr><th>N°</th><th>Source</th><th>Date</th><th>Fiabilité</th><th>Rapport</th></tr></thead><tbody>${L.map(x => `<tr id="src-${x.id}"><td><span class="cite">${x.id}</span></td><td><b>${safeUrl(x.url) ? `<a target="_blank" rel="noopener" href="${esc(x.url)}">${esc(x.label)} ${I("ext", 12)}</a>` : esc(x.label)}</b></td><td class="m">${esc(x.date || "date non visible")}</td><td>${tg(...(CONF[x.conf] || CONF.M))}</td><td class="m">${esc(x.origin || "")}</td></tr>`).join("")}</tbody></table></div></div>` : '<div class="empty">Aucune source enregistrée.</div>';
}


// ---------- supports de présentation ----------
const LAY = { cover: "Couverture", statement: "Message clé", stats: "Chiffres clés", cards: "Cartes", steps: "Étapes", columns: "Colonnes par acteur", table: "Tableau", chart: "Graphique", timeline: "Frise", quote: "Citation", closing: "Clôture", onepager: "Fiche une page" };
const THEMES = { vert: ["Vert CareWay", "#66B8A8"], bleu: ["Bleu illustré", "#2F78BE"], clair: ["Clair institutionnel", "#2A8C85"], marine: ["Marine pitch", "#0A2A6B"] };
const ICN = ["target", "users", "check", "bolt", "link", "flag"];
const sf = t => esc(t ?? "").replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
const ln = t => String(t || "").split("\n").map(x => x.trim()).filter(Boolean);
const logo = '<span class="wm"><i>Care</i><b>Way</b></span>';
function slideInner(sl, n) {
  const it = sl.items || [], st = sl.stats || [], ttl = sl.title ? `<h2>${sf(sl.title)}</h2>` : "";
  switch (sl.layout) {
    case "cover": return `<div class="cvr">${logo}<h1>${sf(sl.title)}</h1>${sl.sub ? `<p class="tag">${sf(sl.sub)}</p>` : ""}${sl.text ? `<p class="by">${sf(sl.text)}</p>` : ""}<div class="url">${esc(sl.src || "carewaytransport.fr")}</div></div>`;
    case "statement": return `${ttl}<p class="big">${sf(sl.text)}</p>${it.length ? `<ul class="bl">${it.map(x => `<li>${sf(x.h)}${x.t ? " : " + sf(x.t) : ""}</li>`).join("")}</ul>` : ""}`;
    case "stats": return `${ttl}<div class="stg c${st.length}">${st.map(x => `<div class="sx"><b>${sf(x.v)}</b><span>${sf(x.l)}</span>${x.s ? `<small>${sf(x.s)}</small>` : ""}</div>`).join("")}</div>${sl.text ? `<p class="cap">${sf(sl.text)}</p>` : ""}`;
    case "cards": return `${ttl}<div class="cdg c${it.length}">${it.map((x, i) => `<div class="cd2" style="--k:${i % 4}"><div class="ico">${I(x.ic || ICN[i % ICN.length], 26)}</div><h3>${sf(x.h)}</h3><p>${sf(x.t)}</p></div>`).join("")}</div>${sl.text ? `<p class="cap">${sf(sl.text)}</p>` : ""}`;
    case "steps": return `${ttl}<div class="stp s${it.length}">${it.map((x, i) => `<div class="sp"><span class="num">${i + 1}</span><h3>${sf(x.h)}</h3><p>${sf(x.t)}</p></div>`).join("")}</div>${sl.text ? `<p class="cap">${sf(sl.text)}</p>` : ""}`;
    case "columns": return `${ttl}<div class="clg c${it.length}">${it.map(x => `<div class="cl">${x.v ? `<span class="bd">${sf(x.v)}</span>` : ""}<h3>${sf(x.h)}</h3><ul>${String(x.t || "").split(" ; ").map(b => `<li>${sf(b)}</li>`).join("")}</ul></div>`).join("")}</div>`;
    case "table": return `${ttl}<table class="sltb"><thead><tr>${(sl.table?.cols || []).map(c => `<th>${sf(c)}</th>`).join("")}</tr></thead><tbody>${(sl.table?.rows || []).map(r => `<tr>${r.map(c => `<td>${sf(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>${sl.text ? `<p class="cap">${sf(sl.text)}</p>` : ""}`;
    case "chart": return `${ttl}<div class="chw">${sl.chart ? chart(sl.chart) : ""}</div>${sl.text ? `<p class="cap">${sf(sl.text)}</p>` : ""}`;
    case "timeline": return `${ttl}<div class="tlw c${it.length}">${it.map((x, i) => `<div class="tl"><span class="dt">${sf(x.h)}</span><i></i><p>${sf(x.t)}</p></div>`).join("")}</div>${sl.text ? `<p class="cap">${sf(sl.text)}</p>` : ""}`;
    case "quote": return `${ttl}<blockquote>${sf(sl.text)}</blockquote>${sl.sub ? `<cite>${sf(sl.sub)}</cite>` : ""}`;
    case "closing": return `<div class="cls">${logo}<h1>${sf(sl.title)}</h1><p class="big">${sf(sl.text)}</p><div class="ctc">${(it.length ? it : [{ h: "Site", t: "carewaytransport.fr" }, { h: "Contact", t: "contact@carewaytransport.fr" }]).map(x => `<span><em>${sf(x.h)}</em>${sf(x.t)}</span>`).join("")}</div></div>`;
    case "onepager": return `<div class="op"><aside>${logo}<p class="tag">${sf(sl.sub)}</p><div class="who"><b>${sf(sl.title)}</b><span>${sf(sl.text)}</span></div><div class="ctc">${it.map(x => `<span>${sf(x.t)}</span>`).join("")}</div></aside><main><h2>${sf(sl.head || "")}</h2><div class="stg c${st.length}">${st.map(x => `<div class="sx"><b>${sf(x.v)}</b><span>${sf(x.l)}</span>${x.s ? `<small>${sf(x.s)}</small>` : ""}</div>`).join("")}</div><p class="big">${sf(sl.foot || "")}</p></main></div>`;
  }
  return ttl;
}
const slideHtml = (sl, theme, n, tot, big) => `<div class="slw${big ? " big" : ""}"><div class="sl th-${theme} ly-${sl.layout}">${slideInner(sl, n)}${sl.layout !== "cover" ? `<footer><span>${sl.src ? "Source : " + sf(sl.src) : ""}</span><span>${n} / ${tot}</span></footer>` : ""}</div></div>`;
const DECK = { id: null, i: 0 };
const decks = () => of("doc").filter(d => d.data.type === "deck");
function fontsOnce() { if (document.getElementById("pfonts")) return; const l = Object.assign(document.createElement("link"), { id: "pfonts", rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Anton&family=Bree+Serif&family=Montserrat:wght@500;700;800&family=Open+Sans:wght@400;600;700&family=Playfair+Display:wght@600;700&display=swap" }); document.head.appendChild(l); }
const itemsTxt = a => (a || []).map(x => [x.h, x.t, x.v].filter((v, i) => v !== undefined && (i < 2 || v)).join(" | ")).join("\n");
const itemsFrom = t => ln(t).map(l => { const [h, tt, v] = l.split("|").map(x => x.trim()); return { h, t: tt || "", ...(v ? { v } : {}) }; });
const statsTxt = a => (a || []).map(x => [x.v, x.l, x.s].filter((v, i) => v !== undefined && (i < 2 || v)).join(" | ")).join("\n");
const statsFrom = t => ln(t).map(l => { const [v, l2, s2] = l.split("|").map(x => x.trim()); return { v, l: l2 || "", ...(s2 ? { s: s2 } : {}) }; });
function slideEditor(deckId, i) {
  const dk = items.find(x => x.id === deckId); if (!dk) return; const sl = dk.data.slides[i];
  const w = document.createElement("div"); w.className = "pmodal";
  w.innerHTML = `<form style="--c:var(--violet)"><h3><span class="hi" style="width:36px;height:36px;border-radius:11px;display:grid;place-items:center;color:var(--violet);background:color-mix(in srgb,var(--violet) 14%,transparent)">${I("edit", 19)}</span>Diapositive ${i + 1}</h3>
  <label>Type de diapositive<select name="layout">${Object.entries(LAY).map(([k, l]) => `<option value="${k}"${sl.layout === k ? " selected" : ""}>${l}</option>`).join("")}</select></label>
  <label>Titre<input name="title" value="${esc(sl.title || "")}"></label><label>Sous-titre ou accroche<input name="sub" value="${esc(sl.sub || "")}"></label>
  <label>Texte principal<textarea name="text" style="min-height:70px">${esc(sl.text || "")}</textarea></label>
  <label>Éléments, une ligne par élément : titre | texte | badge (cartes, étapes, colonnes, frise, contacts ; dans une colonne, séparez les puces par « ; »)<textarea name="items" style="min-height:90px">${esc(itemsTxt(sl.items))}</textarea></label>
  <label>Chiffres clés, une ligne par chiffre : valeur | libellé | précision<textarea name="stats" style="min-height:70px">${esc(statsTxt(sl.stats))}</textarea></label>
  <label>Tableau : première ligne = colonnes, puis une ligne par rangée, cellules séparées par |<textarea name="table" style="min-height:70px">${esc(sl.table ? [sl.table.cols, ...sl.table.rows].map(r => r.join(" | ")).join("\n") : "")}</textarea></label>
  <label>Graphique : type (bar, line ou donut) puis une ligne par valeur : libellé | nombre<textarea name="chart" style="min-height:60px">${esc(sl.chart ? sl.chart.type + "\n" + sl.chart.labels.map((l2, k) => l2 + " | " + sl.chart.values[k]).join("\n") : "")}</textarea></label>
  <label>Source du chiffre (affichée en bas de la diapositive)<input name="src" value="${esc(sl.src || "")}"></label><label>Notes de l'orateur (non affichées)<textarea name="notes" style="min-height:60px">${esc(sl.notes || "")}</textarea></label>
  <div class="bar" style="margin:0"><button class="pb pri">${I("check", 15)}Enregistrer</button><button type="button" class="pb" data-x="1">Annuler</button></div></form>`;
  document.body.appendChild(w);
  const f = w.querySelector("form"), close = () => w.remove();
  f.onclick = e => { if (e.target.closest("[data-x]")) close(); }; w.onclick = e => { if (e.target === w) close(); };
  f.onsubmit = e => { e.preventDefault(); const v = Object.fromEntries(new FormData(f)), n2 = { layout: v.layout, title: v.title, sub: v.sub, text: v.text, src: v.src, notes: v.notes };
    const it2 = itemsFrom(v.items), st2 = statsFrom(v.stats), tb = ln(v.table).map(l => l.split("|").map(x => x.trim())), ch = ln(v.chart);
    if (it2.length) n2.items = it2; if (st2.length) n2.stats = st2; if (tb.length > 1) n2.table = { cols: tb[0], rows: tb.slice(1) };
    if (ch.length > 1) { const rows = ch.slice(1).map(l => l.split("|").map(x => x.trim())); n2.chart = { type: ["bar", "line", "donut"].includes(ch[0]) ? ch[0] : "bar", labels: rows.map(r => r[0]), values: rows.map(r => parseFloat(String(r[1]).replace(",", ".")) || 0) }; }
    ["head", "foot"].forEach(k => { if (sl[k]) n2[k] = sl[k]; });
    const sls = [...dk.data.slides]; sls[i] = n2; put("doc", { slides: sls }, dk.id); close(); render(true); toast("Enregistré"); };
}
function presentDeck(deckId, start) {
  const dk = items.find(x => x.id === deckId); if (!dk) return; fontsOnce(); let i = start || 0; const sls = dk.data.slides;
  const w = document.createElement("div"); w.className = "present"; document.body.appendChild(w);
  const draw = () => { w.innerHTML = `<div class="pstage">${slideHtml(sls[i], dk.data.theme, i + 1, sls.length, true)}</div><div class="phud noprint"><button class="pb" data-d="-1">${I("chevl", 15)}</button><span>${i + 1} / ${sls.length}</span><button class="pb" data-d="1">${I("chevr", 15)}</button><button class="pb" data-d="x">${I("x", 15)}Quitter</button></div>${sls[i].notes ? `<div class="pnotes noprint">${esc(sls[i].notes)}</div>` : ""}`; };
  const key = e => { if (e.key === "Escape") quit(); else if (e.key === "ArrowRight" || e.key === " ") { i = Math.min(sls.length - 1, i + 1); draw(); } else if (e.key === "ArrowLeft") { i = Math.max(0, i - 1); draw(); } };
  const quit = () => { w.remove(); document.removeEventListener("keydown", key); document.exitFullscreen?.().catch(() => {}); };
  document.addEventListener("keydown", key); w.onclick = e => { const b = e.target.closest("[data-d]"); if (!b) return; if (b.dataset.d === "x") quit(); else { i = Math.max(0, Math.min(sls.length - 1, i + +b.dataset.d)); draw(); } };
  draw(); w.requestFullscreen?.().catch(() => {});
}
function printDeck(deckId) {
  const dk = items.find(x => x.id === deckId); if (!dk) return; fontsOnce();
  const box = document.createElement("div"); box.id = "deckprint"; box.innerHTML = dk.data.slides.map((sl, i) => slideHtml(sl, dk.data.theme, i + 1, dk.data.slides.length, true)).join(""); document.body.appendChild(box); document.body.classList.add("pd");
  const done = () => { box.remove(); document.body.classList.remove("pd"); window.removeEventListener("afterprint", done); }; window.addEventListener("afterprint", done); setTimeout(() => window.print(), 400);
}
function newDeck(tplId, brief) {
  const t = TEMPLATES.find(x => x.id === tplId); if (!t) return;
  const d = put("doc", { type: "deck", title: t.name + (brief ? " : " + brief : ""), template: t.id, theme: t.theme, slides: JSON.parse(JSON.stringify(t.slides)), status: "brouillon", project: curProj() });
  DECK.id = d.id; DECK.i = 0; goSec("sup:decks"); render(true); toast("Support créé depuis le modèle");
}
const miniSlide = (sl, th) => `<div class="mini">${slideHtml(sl, th, 1, 1)}</div>`;


const CV = (title, sub, text) => ({ layout: "cover", title, sub, text, src: "carewaytransport.fr" });
const CLOSE = (title, text) => ({ layout: "closing", title, text, items: [{ h: "Site", t: "carewaytransport.fr" }, { h: "Contact", t: "contact@carewaytransport.fr" }, { h: "Téléphone", t: "07 82 91 56 93" }] });
const CHARLES = { layout: "quote", title: "L'histoire de Charles", text: "Charles, 67 ans, doit se rendre trois fois par semaine à sa chimiothérapie. Chaque trajet est une source d'angoisse : annulations de dernière minute, attentes interminables, incertitudes constantes.", sub: "Un combat invisible", notes: "Raconter l'histoire du grand-père de la fondatrice en une phrase, puis enchaîner sur le constat." };
const KEYS = { layout: "stats", title: "Un système fragmenté, un coût qui augmente", stats: [{ v: "6,9 Md€", l: "de dépenses de transport sanitaire en 2024", s: "+2,3 % sur un an" }, { v: "+3,7 %", l: "de croissance par an sur dix ans", s: "tendance 2014 à 2024" }, { v: "21,7 %", l: "des VSL partagés en 2024", s: "cible implicite de 36 % en 2027" }], src: "DREES, fiche 13 (2025) ; Cour des comptes via Synovo (juin 2026)" };
const FLOW4 = { layout: "steps", title: "Comment ça marche", items: [{ h: "Médecin", t: "Prescrit le transport en quelques clics, sans papier." }, { h: "CareWay", t: "Identifie le transporteur adapté au besoin du patient." }, { h: "Transporteur", t: "Confirme en un clic et prouve chaque étape du trajet." }, { h: "Patient", t: "Reçoit des notifications et suit son trajet." }] };
const FLOW8 = { layout: "steps", title: "Parcours de A à Z", items: [{ h: "Consultation", t: "Prescription médicale justifiée." }, { h: "Bon numérique", t: "Document horodaté et signé." }, { h: "Orchestration", t: "Attribution automatique du transporteur." }, { h: "Notification", t: "Transporteur informé instantanément." }, { h: "Suivi patient", t: "Confirmation et suivi en temps réel." }, { h: "Jour J", t: "QR code validé à chaque étape." }, { h: "Facturation", t: "Données structurées automatiquement." }, { h: "Remboursement", t: "Dossier complet pour l'Assurance Maladie." }] };
const BENEF = { layout: "columns", title: "Des bénéfices pour chaque acteur", items: [{ v: "Objectif", h: "Patient et aidant", t: "Moins d'incertitude ; Suivi du trajet ; Moins de démarches" }, { v: "Objectif", h: "Établissement", t: "Prescription semi-automatique ; Suivi des demandes ; Intégration aux logiciels existants" }, { v: "Objectif", h: "Transporteur", t: "Planification facilitée ; Preuves de réalisation ; Facturation fiabilisée" }, { v: "Objectif", h: "Assurance Maladie", t: "Justificatifs systématiques ; Alignement avec la mutualisation ; Traçabilité de l'activité" }], notes: "Les gains chiffrés des anciens supports (moins de 1 % de rejets, plus de 90 % de ponctualité, 50 M€ d'économies) ne sont pas sourcés : ne les citer qu'en tant qu'objectifs, ou après mesure sur le pilote." };
const UNIQ = { layout: "cards", title: "Pourquoi CareWay est différent", items: [{ h: "Flux unique", t: "Du médecin au remboursement, une chaîne numérique sans rupture." }, { h: "Interopérabilité", t: "Standard FHIR R4, connexion aux logiciels existants." }, { h: "Conformité en préparation", t: "HDS et Ségur sont des objectifs de la feuille de route, pas des acquis." }], src: "Dossier technique CareWay, 2026" };
const TRACT = { layout: "stats", title: "Une traction déjà reconnue", stats: [{ v: "5", l: "distinctions depuis 2025", s: "Trophées e-santé, CRECE, Étudiants Créateurs, Pépite régional et national" }, { v: "12 250 €", l: "de dotations obtenues", s: "dont 5 000 € versés à la société" }, { v: "1", l: "démonstrateur fonctionnel", s: "sans donnée de santé réelle" }], src: "Dossier juridique CareWay, octobre 2026" };
const ROAD = { layout: "timeline", title: "Prochaines étapes", items: [{ h: "Fin 2026", t: "Rencontres avec les premiers partenaires" }, { h: "Début 2027", t: "Création de la société" }, { h: "2027", t: "Pilote dans un établissement en Occitanie" }, { h: "Ensuite", t: "Généralisation à plusieurs sites" }] };
const TEMPLATES = [
  { id: "pitch5", name: "Pitch de 5 minutes", audience: "Jury, concours", duration: "5 min", theme: "vert", desc: "L'histoire, le problème chiffré, la solution, la preuve, la demande. Reprend votre pitch CRECE.", slides: [CV("CareWay", "Coordonner pour mieux soigner.", "Romane Cano, fondatrice"), CHARLES, KEYS, { layout: "cards", title: "Le quotidien aujourd'hui", items: [{ h: "Transport vital", t: "Maillon essentiel entre le patient et son soin." }, { h: "Processus manuel", t: "Formulaires papier et appels à répétition." }, { h: "Impact médical", t: "Une annulation tardive peut faire perdre une séance." }] }, FLOW4, BENEF, UNIQ, TRACT, ROAD, CLOSE("Parce que derrière chaque trajet, il y a une vie.", "Aidez-nous à construire le premier pilote.")] },
  { id: "general", name: "Présentation générale", audience: "Partenaires, institutions", duration: "10 min", theme: "vert", desc: "La présentation complète de CareWay : histoire, problème, solution, parcours, bénéfices, feuille de route.", slides: [CV("CareWay", "Coordonner pour mieux soigner.", "Romane Cano, fondatrice"), CHARLES, KEYS, { layout: "statement", title: "La solution numérique intégrée", text: "Une coordination fluide, de la prescription à la facturation, entre médecin, établissement, transporteur, patient et Assurance Maladie, sans retour à zéro.", notes: "Chiffres Occitanie du support existant (517 entreprises, 300 établissements, 25 000 transports par jour, 642 M€) : non sourcés, à vérifier avant reprise." }, FLOW8, BENEF, UNIQ, TRACT, ROAD, CLOSE("Parce que derrière chaque trajet, il y a une vie.", "Construisons ensemble le premier pilote.")] },
  { id: "ars", name: "Rendez-vous ARS ou institution", audience: "ARS, CPAM, fédérations", duration: "15 min", theme: "clair", desc: "Contexte, chiffres clés sourcés, défis du terrain, cadre officiel, demande précise. Reprend votre support ARS et ADRU 31.", slides: [CV("Coordination numérique du transport sanitaire", "Du médecin au remboursement : fluidité, traçabilité et maîtrise", "Réunion [institution], [date]"), { layout: "cards", title: "Pourquoi CareWay ?", items: [{ h: "Une histoire familiale", t: "Un grand-père, son combat contre le cancer et les trajets répétés.", ic: "users" }, { h: "Le constat vécu", t: "Paperasse, appels, retards : le stress au pire moment.", ic: "alert" }, { h: "Notre conviction", t: "Le transport est essentiel, mais c'est souvent le maillon fragile.", ic: "link" }, { h: "Notre ambition", t: "Remettre de la sérénité et de la maîtrise pour tous.", ic: "target" }] }, { ...KEYS, title: "Chiffres clés 2024" }, { layout: "cards", title: "Défis opérationnels des transporteurs", items: [{ h: "Coordination morcelée", t: "Appels, SMS et papier : ressaisies constantes et risques d'erreur.", ic: "sort" }, { h: "Incertitudes et instabilité", t: "Retards, no-shows et litiges faute de preuves tangibles.", ic: "clock" }, { h: "Charge mentale invisible", t: "Gestion administrative non valorisée et stress permanent.", ic: "alert" }] }, { ...FLOW8, title: "Parcours de A à Z : un patient, un trajet" }, { layout: "cards", title: "Le cadre officiel et ses attentes", items: [{ h: "Rejets de factures", t: "Dossiers complets et conformes dès l'origine.", ic: "doc" }, { h: "Traçabilité", t: "Contrôle du service fait par horodatage et géolocalisation.", ic: "flag" }, { h: "Mutualisation", t: "Plus de 30 % de transports partagés visés fin 2027.", ic: "users" }], src: "Journal officiel du 30/09/2025" }, { layout: "statement", title: "Ce que nous vous demandons", text: "Votre éclairage sur les réalités du terrain et, si cela vous semble pertinent, une mise en relation avec [structure ou personne]." }, CLOSE("Merci de votre attention", "Je serais heureuse d'échanger sur vos retours.")] },
  { id: "transporteur", name: "Démo pour transporteurs", audience: "Transporteurs sanitaires", duration: "15 min", theme: "bleu", desc: "Leurs défis, la preuve de passage en quatre étapes, le calendrier réglementaire 2027, l'enjeu financier estimé.", slides: [CV("Moins de papier, plus de preuves", "CareWay pour les transporteurs sanitaires", "Romane Cano, fondatrice"), { layout: "cards", title: "Vos défis aujourd'hui", items: [{ h: "Coordination morcelée", t: "Appels, SMS et papier : ressaisies constantes et risques d'erreur." }, { h: "Incertitudes et instabilité", t: "Retards, no-shows et litiges faute de preuves tangibles." }, { h: "Charge mentale invisible", t: "Gestion administrative non valorisée et stress permanent." }] }, { layout: "steps", title: "La preuve de passage en quatre étapes", items: [{ h: "Départ", t: "Scan du QR code au domicile." }, { h: "Arrivée", t: "Scan à l'établissement." }, { h: "Fin du rendez-vous", t: "Scan à la sortie du soin." }, { h: "Retour", t: "Scan au domicile, horodaté et géolocalisé." }], src: "Dossier technique CareWay, 2026" }, { layout: "timeline", title: "Le calendrier qui s'impose", items: [{ h: "01/01/2027", t: "Géolocalisation certifiée et facturation électronique obligatoires pour les ambulances et taxis conventionnés." }, { h: "01/07/2027", t: "Tarifs majorés réservés aux flux certifiés de niveaux 3 à 5." }, { h: "Maintenant", t: "Se préparer et tester avec un partenaire." }], src: "Service-public (30/06/2026) ; Journal officiel du 30/09/2025" }, { layout: "stats", title: "Ce que cela peut changer pour vous", stats: [{ v: "environ 7 €", l: "de plus par course VSL certifiée de 15 km", s: "Estimation, à vérifier" }, { v: "environ 15 €", l: "de plus par course en ambulance certifiée", s: "Estimation, à vérifier" }], src: "Estimation CareWay d'après les tarifs d'octobre 2025", notes: "Écart entre tarif majoré et tarif socle ; tarifs majorés issus d'un site tiers, à confirmer dans l'avenant 11." }, { layout: "statement", title: "Ce que nous cherchons", text: "Quelques transporteurs pour tester CareWay avec nous et nous dire ce qui compte vraiment sur le terrain." }, CLOSE("Parlons de votre quotidien", "Une démonstration de 30 minutes, en visio ou chez vous.")] },
  { id: "pilote", name: "Proposition de pilote", audience: "Établissement pilote", duration: "15 min", theme: "clair", desc: "Objectifs, périmètre, planning, indicateurs mesurés, gouvernance, conformité, budget sous 60 000 € HT.", slides: [CV("Proposition de pilote", "CareWay et [établissement]", "[date]"), { layout: "statement", title: "Objectifs du pilote", text: "Mesurer, sur un périmètre limité, ce que la coordination numérique change pour vos équipes et vos patients.", items: [{ h: "Objectif 1", t: "[à préciser]" }, { h: "Objectif 2", t: "[à préciser]" }] }, { layout: "cards", title: "Périmètre", items: [{ h: "Qui", t: "[services et transporteurs concernés]" }, { h: "Quoi", t: "Prescription, attribution, preuve de passage, dossier de facturation." }, { h: "Où", t: "[site et zone géographique]" }] }, { layout: "timeline", title: "Planning", items: [{ h: "Semaines 1 et 2", t: "Cadrage, accès et formation." }, { h: "Semaines 3 à 8", t: "Pilote en conditions de démonstration." }, { h: "Semaine 9", t: "Bilan chiffré et décision." }] }, { layout: "stats", title: "Indicateurs mesurés", stats: [{ v: "[x] %", l: "de dossiers complets dès la première transmission", s: "à mesurer" }, { v: "[x] min", l: "de coordination par transport", s: "à mesurer" }, { v: "[x]", l: "transports suivis par preuve de passage", s: "à mesurer" }] }, { layout: "columns", title: "Gouvernance", items: [{ h: "CareWay", t: "Plateforme ; Formation ; Support" }, { h: "Établissement", t: "Un référent ; Accès aux équipes ; Retours d'usage" }, { h: "Transporteurs", t: "Participation ; Retours terrain" }] }, { layout: "cards", title: "Données et conformité", items: [{ h: "Données", t: "Comptes de démonstration : aucune donnée de santé réelle tant que l'hébergement HDS n'est pas certifié." }, { h: "Sécurité", t: "Audit externe prévu avant toute donnée réelle." }, { h: "Cadre juridique", t: "Convention de pilote à signer, relue par un juriste." }], src: "Dossier technique CareWay, 2026" }, { layout: "table", title: "Budget et modalités", table: { cols: ["Poste", "Montant", "Remarque"], rows: [["Prestation de pilote", "[montant] € HT", "Sous 60 000 € HT : dispense de procédure"], ["Hébergement", "Inclus", "Environnement de démonstration"], ["Formation", "[x] séances", "Incluses"]] }, src: "Seuils de la commande publique (avis du 26/12/2025)" }, CLOSE("Décision attendue", "Votre accord de principe pour lancer le cadrage.")] },
  { id: "financeurs", name: "Financeurs et investisseurs", audience: "Prêt d'honneur, Bpifrance, business angels", duration: "10 min", theme: "marine", desc: "Problème, marché, traction, modèle économique, plan à trois ans en hypothèses, besoin et usage des fonds.", slides: [CV("CareWay", "Coordonner pour mieux soigner.", "Présentation aux financeurs"), { layout: "statement", title: "Le problème", text: "Le transport sanitaire programmé repose sur des appels, du papier et des ressaisies. Les établissements vont être pénalisés ou récompensés sur leurs transports dès le 01/01/2027.", src: "LFSS 2026 via Synovo (juin 2026)" }, { ...KEYS, title: "Un marché de 6,9 milliards d'euros" }, { layout: "cards", title: "La solution", items: [{ h: "Un flux unique", t: "De la prescription à la facturation." }, { h: "Preuve de passage", t: "QR code, horodatage, géolocalisation." }, { h: "Interopérable", t: "FHIR R4, logiciels existants." }] }, TRACT, { layout: "cards", title: "Modèle économique", items: [{ h: "Prestation de pilote", t: "Audit puis brique sur mesure, sous 60 000 € HT." }, { h: "Abonnement par véhicule", t: "Repère public : 60 € HT par mois." }, { h: "Forfait par course", t: "Part variable, sans commission." }], src: "Seuils de la commande publique ; Drivesoft (2026)" }, { layout: "chart", title: "Plan à trois ans : scénario central", chart: { type: "bar", labels: ["2027", "2028", "2029"], values: [20000, 66800, 162300] }, text: "Chiffre d'affaires en euros. Hypothèses modifiables dans l'onglet Stratégie, Business plan. Ce n'est pas une prévision.", src: "Simulateur CareWay, hypothèses par défaut" }, { layout: "chart", title: "Usage des fonds : hypothèses de la première année", chart: { type: "donut", labels: ["Audit de sécurité", "Hébergement HDS", "Juridique et société", "Outils"], values: [8000, 3000, 2400, 1200] }, text: "À ajuster selon le besoin de financement retenu.", src: "Simulateur CareWay, hypothèses par défaut" }, { layout: "table", title: "Risques et parades", table: { cols: ["Risque", "Parade"], rows: [["Plateforme publique qui se substitue", "Couche d'intégration ouverte et preuve de passage"], ["Coût et délai de l'HDS", "Pilote sans donnée réelle, devis comparés"], ["Aucun client à ce jour", "Un pilote documenté en priorité"]] } }, CLOSE("Besoin de financement : [montant]", "Pour [usage] et atteindre [jalon].")] },
  { id: "etape", name: "Point d'étape", audience: "Technopole, comité d'accompagnement", duration: "10 min", theme: "clair", desc: "Réalisations, indicateurs, risques et parades, décisions à prendre, plan à 30 jours.", slides: [CV("Point d'étape", "CareWay", "[date]"), { layout: "cards", title: "Ce qui a été réalisé", items: [{ h: "[Réalisation 1]", t: "[résultat concret]" }, { h: "[Réalisation 2]", t: "[résultat concret]" }, { h: "[Réalisation 3]", t: "[résultat concret]" }] }, { layout: "stats", title: "Indicateurs", stats: [{ v: "[x]", l: "[indicateur]", s: "[période]" }, { v: "[x]", l: "[indicateur]", s: "[période]" }, { v: "[x]", l: "[indicateur]", s: "[période]" }] }, { layout: "table", title: "Difficultés et parades", table: { cols: ["Difficulté", "Parade", "Échéance"], rows: [["[difficulté]", "[parade]", "[date]"]] } }, { layout: "steps", title: "Décisions à prendre", items: [{ h: "Décision 1", t: "[à préciser]" }, { h: "Décision 2", t: "[à préciser]" }, { h: "Décision 3", t: "[à préciser]" }] }, { layout: "timeline", title: "Plan des 30 prochains jours", items: [{ h: "Semaine 1", t: "[action]" }, { h: "Semaine 2", t: "[action]" }, { h: "Semaine 3", t: "[action]" }, { h: "Semaine 4", t: "[action]" }] }, CLOSE("Merci", "Vos retours sont les bienvenus.")] },
  { id: "conference", name: "Conférence ou webinaire", audience: "Public large", duration: "20 min", theme: "vert", desc: "Une narration : l'histoire de Charles, le constat, la vision, la démonstration, l'appel à agir.", slides: [CV("Un parcours de soins, pas un parcours du combattant", "Coordonner pour mieux soigner", "Romane Cano, fondatrice de CareWay"), CHARLES, KEYS, { layout: "statement", title: "Notre conviction", text: "Le transport est essentiel, mais c'est souvent le maillon fragile. Nous voulons y remettre de la sérénité et de la maîtrise pour tous." }, FLOW4, { layout: "cards", title: "Ce que cela change", items: [{ h: "Pour les patients", t: "Moins d'incertitude, un trajet qu'on peut suivre." }, { h: "Pour les soignants", t: "Moins de temps passé au téléphone." }, { h: "Pour les transporteurs", t: "Des preuves, des dossiers complets." }] }, CLOSE("Parce que derrière chaque trajet, il y a une vie.", "Rejoignez la démarche.")] },
  { id: "onepager", name: "Fiche une page", audience: "Concours, salons, QR code", duration: "1 diapositive", theme: "marine", desc: "Une seule diapositive dense et lisible : accroche, trois chiffres sourcés, contact. Reprend votre support de pitch CRECE.", slides: [{ layout: "onepager", title: "ROMANE CANO", text: "Fondatrice de CareWay", sub: "COORDONNER POUR MIEUX SOIGNER", items: [{ t: "carewaytransport.fr" }, { t: "contact@carewaytransport.fr" }], head: "Le transport sanitaire en France", stats: [{ v: "6,9 Md€", l: "de dépenses en 2024", s: "DREES" }, { v: "21,7 %", l: "des VSL partagés en 2024", s: "Cour des comptes" }, { v: "5", l: "distinctions depuis 2025" }], foot: "Parce que derrière chaque trajet, il y a une vie.", src: "DREES 2025 ; Cour des comptes 2026" }] },
];

// ---------- vues ----------
const V = {
  today() {
    const td = today(), ts = of("task").filter(inProj), open = ts.filter(t => !t.data.done), late = open.filter(t => t.data.due && t.data.due < td);
    const evs = of("event").filter(inProj).filter(e => (e.data.start || "").slice(0, 10) >= td).sort((a, b) => a.data.start.localeCompare(b.data.start));
    const dls = of("deadline").filter(inProj).filter(d => d.data.date >= td).sort((a, b) => a.data.date.localeCompare(b.data.date));
    const md = of("mail").filter(inProj).filter(m => m.data.status === "draft").length, hasCash = of("cash").filter(inProj).length;
    const list = ts.filter(taskFilter).sort(taskSort[UI.ts]), fl = [["all", "À faire", open.length], ["late", "En retard", late.length], ["today", "Aujourd'hui", open.filter(t => t.data.due === td).length], ["week", "7 jours", open.filter(t => t.data.due && dd(t.data.due) >= 0 && dd(t.data.due) <= 7).length], ["nodate", "Sans date", open.filter(t => !t.data.due).length], ["done", "Faites", ts.length - open.length]];
    const ne = evs[0], nd = dls[0];
    return `${head("home", "violet", "Aujourd'hui", new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }))}
    <div class="tiles"><button class="tile" data-go="today" style="--c:var(--violet)"><span class="ti">${I("checkc", 18)}</span><b>${open.length}</b><span>tâches à faire</span></button>
    <button class="tile" data-act="tfset" data-v="late" style="--c:var(--${late.length ? "bad" : "mint"})"><span class="ti">${I("alert", 18)}</span><b>${late.length}</b><span>en retard</span></button>
    <button class="tile" data-go="pros" style="--c:var(--gold)"><span class="ti">${I("mail", 18)}</span><b>${md}</b><span>mails à valider</span></button>
    <button class="tile" data-go="plan" style="--c:var(--blue)"><span class="ti">${I("calendar", 18)}</span><b>${ne ? rel(ne.data.start) : "—"}</b><span>${ne ? esc(ne.data.title) : "aucun rendez-vous"}</span></button>
    <button class="tile" data-go="dead" style="--c:var(--${nd ? urg(nd.data.date) : "muted"})"><span class="ti">${I("flag", 18)}</span><b>${nd ? "J" + (dd(nd.data.date) ? "-" + dd(nd.data.date) : "") : "—"}</b><span>${nd ? esc(nd.data.label) : "aucune échéance"}</span></button>
    ${hasCash ? `<button class="tile" data-go="treso" style="--c:var(--${cashBal() < 0 ? "bad" : "mint"})"><span class="ti">${I("dollar", 18)}</span><b>${eur(cashBal())}</b><span>solde de trésorerie</span></button>` : ""}</div>
    ${actFeed()}
    <div class="cal-wrap twocol"><div class="pc"><h3>${I("checkc", 16)}Mes tâches</h3>
      <form class="bar noprint" data-form="qtask" style="margin:0"><input name="title" placeholder="Nouvelle tâche…" required style="flex:1;min-width:160px"><input name="due" type="date" aria-label="Échéance"><button class="pb pri">${I("plus", 15)}Ajouter</button></form>
      <div class="bar noprint" style="margin:0;justify-content:space-between"><div class="bar" style="margin:0">${fl.map(([k, l, n]) => `<button class="pb sm${UI.tf === k ? " pri" : ""}" data-act="tfset" data-v="${k}">${l} ${n}</button>`).join("")}</div>${sortSel("ts", [["due", "Échéance"], ["prio", "Priorité"], ["recent", "Récentes"], ["title", "Titre"]])}</div>
      ${list.length ? paged("tk", list, taskRow, 6) : '<div class="empty">Rien dans cette liste.</div>'}</div>
    <div style="display:grid;gap:14px;align-content:start"><div class="pc"><h3>${I("calendar", 16)}Prochains rendez-vous</h3>${evs.slice(0, 5).map(e => `<div class="row"><span class="dot" style="--c:var(--violet)"></span><div class="t"><b>${esc(e.data.title)}</b><div class="tags">${tg(fmtD(e.data.start) + (evT(e.data.start) ? " · " + evT(e.data.start) : ""), urg(e.data.start), "clock")}</div></div>${safeUrl(e.data.link) ? `<a class="ib" target="_blank" rel="noopener" href="${esc(e.data.link)}" title="Rejoindre">${I("video", 16)}</a>` : ""}</div>`).join("") || '<div class="m">Rien de prévu.</div>'}</div>
    <div class="pc"><h3>${I("flag", 16)}Prochaines échéances</h3>${dls.slice(0, 5).map(d => `<div class="row">${jBadge(d.data.date)}<div class="t"><b>${esc(d.data.label)}</b><span class="m">${fmtD(d.data.date)}</span></div></div>`).join("") || '<div class="m">Aucune.</div>'}</div></div></div>`;
  },
  plan() {
    const td = today(), by = calItems(), mon = new Date(CAL.y, CAL.m, 1), title = mon.toLocaleDateString("fr-FR", { month: "long", year: "numeric" }), p = PREF(), ws = p.weekStart === "0";
    const nosd = of("task").filter(inProj).filter(t => !t.data.due && !t.data.done);
    const chipH = x => `<div class="cch${x.done ? " done" : ""}" style="--c:var(--${KC[x.k]})" data-act="edit" data-id="${x.id}" title="${esc((x.t ? x.t + " " : "") + x.label)}">${esc((x.t ? x.t + " " : "") + x.label)}</div>`;
    let grid = "";
    if (CAL.view === "month") {
      const off = ws ? mon.getDay() : (mon.getDay() + 6) % 7, names = ["lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."], hdr = ws ? [names[6], ...names.slice(0, 6)] : names;
      const cells = Array.from({ length: 42 }, (_, i) => new Date(CAL.y, CAL.m, 1 - off + i)).filter(d => p.weekends || (d.getDay() !== 0 && d.getDay() !== 6));
      const cols = p.weekends ? 7 : 5;
      grid = `<div class="cal" style="grid-template-columns:repeat(${cols},minmax(0,1fr))">${hdr.filter((_, i) => p.weekends || (ws ? i > 0 && i < 6 : i < 5)).map(d => `<div class="dh">${d}</div>`).join("")}` + cells.map(d => { const k = ymd(d), xs = by[k] || [];
        return `<div class="cd${d.getMonth() !== CAL.m ? " out" : ""}${d.getDay() === 0 || d.getDay() === 6 ? " we" : ""}${k === td ? " today" : ""}${k === CAL.sel ? " sel" : ""}" data-act="cal-sel" data-d="${k}"><span class="n">${d.getDate()}</span>${xs.slice(0, 3).map(chipH).join("")}${xs.length > 3 ? `<span class="more">+${xs.length - 3}</span>` : ""}</div>`; }).join("") + "</div>";
    } else {
      const days = Object.keys(by).filter(k => k >= td).sort().slice(0, 60);
      grid = days.length ? days.map(k => `<div class="pc" style="margin-bottom:10px"><h3>${I("calendar", 15)}${fmtD(k)} ${tg(rel(k), urg(k))}</h3>${by[k].map(x => `<div class="row"><span class="dot" style="--c:var(--${KC[x.k]})"></span><div class="t"><b>${esc((x.t ? x.t + " " : "") + x.label)}</b><span class="m">${KL[x.k]}${x.notes ? " · " + esc(x.notes) : ""}</span></div>${safeUrl(x.link) ? `<a class="ib" target="_blank" rel="noopener" href="${esc(x.link)}" title="Rejoindre">${I("video", 16)}</a>` : ""}${ib("edit", "edit", x.id, "Modifier")}</div>`).join("")}</div>`).join("") : '<div class="empty">Rien à venir. Utilisez le bouton + pour ajouter un événement.</div>';
    }
    const sel = by[CAL.sel] || [];
    const panel = `<div class="pc dayp"><h3>${I("calendar", 15)}${fmtD(CAL.sel)}</h3><div>${tg(rel(CAL.sel), urg(CAL.sel))}</div>${sel.length ? sel.map(x => `<div class="row${x.done ? " done" : ""}"><span class="dot" style="--c:var(--${KC[x.k]})"></span><div class="t"><b>${esc((x.t ? x.t + " " : "") + x.label)}</b><span class="m">${KL[x.k]}${x.notes ? " · " + esc(x.notes) : ""}</span>${srcChip(x.src)}</div>${x.k === "tk" ? `<input type="checkbox" data-act="tdone" data-id="${x.id}"${x.done ? " checked" : ""} aria-label="Fait">` : ""}${safeUrl(x.link) ? `<a class="ib" target="_blank" rel="noopener" href="${esc(x.link)}" title="Rejoindre">${I("video", 16)}</a>` : ""}${ib("edit", "edit", x.id, "Modifier")}</div>`).join("") : '<div class="m">Rien ce jour-là.</div>'}<button class="pb pri" data-act="fab" data-k="event" data-d="${CAL.sel}">${I("plus", 15)}Ajouter ce jour</button></div>`;
    return `${head("calendar", "blue", "Planning", "Rendez-vous, tâches et échéances au même endroit.")}
    <div class="cal-top noprint">${ib("chevl", "cal-prev", "", "Mois précédent", "", 'style="border-color:var(--line)"')}${ib("chevr", "cal-next", "", "Mois suivant", "", 'style="border-color:var(--line)"')}<h3>${esc(title)}</h3><button class="pb" data-act="cal-today">Aujourd'hui</button><span style="flex:1"></span><button class="pb${CAL.view === "month" ? " pri" : ""}" data-act="cal-view" data-v="month">Mois</button><button class="pb${CAL.view === "list" ? " pri" : ""}" data-act="cal-view" data-v="list">Agenda</button></div>
    <div class="legend"><span><i style="background:var(--violet)"></i>Rendez-vous</span><span><i style="background:var(--coral)"></i>Tâches</span><span><i style="background:var(--gold)"></i>Échéances</span></div>
    <div class="cal-wrap"><div>${grid}</div>${panel}</div>
    ${nosd.length ? `<details class="pc" style="margin-top:14px"><summary style="cursor:pointer;font-weight:700">Tâches sans date (${nosd.length})</summary>${nosd.map(t => `<div class="row"><input type="checkbox" data-act="tdone" data-id="${t.id}" aria-label="Fait"><div class="t"><b>${esc(t.data.title)}</b></div>${ib("calendar", "edit", t.id, "Donner une date")}</div>`).join("")}</details>` : ""}`;
  },
  dead() {
    const td = today(), tasks = UI.dt ? of("task").filter(inProj).filter(t => t.data.due && !t.data.done) : [];
    const all = [...of("deadline").filter(inProj).map(d => ({ id: d.id, k: "dl", label: d.data.label, date: d.data.date, notes: d.data.notes, src: d.data.src })), ...tasks.map(t => ({ id: t.id, k: "tk", label: t.data.title, date: t.data.due, notes: t.data.notes, src: t.data.src }))];
    all.sort((a, b) => UI.ds === "date-desc" ? b.date.localeCompare(a.date) : UI.ds === "type" ? a.k.localeCompare(b.k) || a.date.localeCompare(b.date) : a.date.localeCompare(b.date));
    const bucket = x => { const n = dd(x.date); return n < 0 ? 0 : n <= 7 ? 1 : n <= 31 ? 2 : 3; }, B = [["En retard", "bad", "alert"], ["Cette semaine", "warn", "bolt"], ["Ce mois-ci", "gold", "calendar"], ["Plus tard", "blue", "clock"]];
    const row = x => `<div class="row">${jBadge(x.date)}<div class="t"><b>${esc(x.label)}</b><div class="tags">${tg(fmtD(x.date), "muted", "calendar")}${tg(rel(x.date), urg(x.date))}${tg(KL[x.k], KC[x.k])}${srcChip(x.src)}</div>${x.notes ? `<span class="m">${esc(x.notes)}</span>` : ""}</div>${ib("edit", "edit", x.id, "Modifier")}${ib("trash", "rm", x.id, "Supprimer", "no")}</div>`;
    const groups = B.map((b, i) => ({ b, l: all.filter(x => bucket(x) === i) })).filter(g => g.l.length);
    return `${head("flag", "coral", "Échéances", "Dates à ne pas manquer, avec le compte à rebours.")}
    <div class="tiles">${B.map((b, i) => `<div class="tile" style="--c:var(--${b[1]});cursor:default"><span class="ti">${I(b[2], 18)}</span><b>${all.filter(x => bucket(x) === i).length}</b><span>${b[0]}</span></div>`).join("")}</div>
    <div class="bar noprint"><label class="pb"><input type="checkbox" data-act="dtoggle"${UI.dt ? " checked" : ""} style="accent-color:var(--violet)"> Inclure les tâches datées</label><span style="flex:1"></span>${sortSel("ds", [["date", "Date croissante"], ["date-desc", "Date décroissante"], ["type", "Type"]])}</div>
    ${groups.length ? (UI.ds === "date" ? groups.map(g => `<div class="pc" style="margin-bottom:14px"><h3 style="color:var(--${g.b[1]})">${I(g.b[2], 16)}${g.b[0]} (${g.l.length})</h3>${paged("dl" + g.b[0], g.l, row, 3)}</div>`).join("") : `<div class="pc">${paged("dl", all, row, 8)}</div>`) : '<div class="empty">Aucune échéance. Utilisez le bouton + pour en ajouter.</div>'}`;
  },
  pros() {
    const all = of("mail").filter(inProj), cnt = s => all.filter(m => m.data.status === s).length;
    const shown = all.filter(m => MAIL_FILTER === "all" || m.data.status === MAIL_FILTER).sort((a, b) => UI.ms === "org" ? (a.data.org || "").localeCompare(b.data.org || "", "fr") : UI.ms === "name" ? (a.data.name || "").localeCompare(b.data.name || "", "fr") : UI.ms === "subject" ? (a.data.subject || "").localeCompare(b.data.subject || "", "fr") : b.ts - a.ts);
    return `${head("mail", "gold", "Prospection", "Les mails préparés par l'agent. Rien ne part sans votre validation.")}
    <div class="tiles">${["draft", "approved", "sent", "rejected"].map(s => `<button class="tile" data-act="mfilter" data-v="${s}" style="--c:var(--${MS[s][1]});${MAIL_FILTER === s ? "outline:2px solid var(--" + MS[s][1] + ")" : ""}"><span class="ti">${I(MS[s][2], 18)}</span><b>${cnt(s)}</b><span>${MS[s][0]}</span></button>`).join("")}</div>
    <div class="bar noprint"><button class="pb${MAIL_FILTER === "all" ? " pri" : ""}" data-act="mfilter" data-v="all">Tous (${all.length})</button><span style="flex:1"></span>${sortSel("ms", [["recent", "Plus récents"], ["org", "Organisation"], ["name", "Destinataire"], ["subject", "Objet"]])}
    <button class="pb" data-act="msel">${I("check", 15)}Tout sélectionner</button><button class="pb ok" data-act="mbulk" data-v="approved">${I("check", 15)}Valider (${MAIL_SEL.size})</button><button class="pb no" data-act="mbulk" data-v="rejected">${I("x", 15)}Refuser</button><button class="pb" data-act="mcsv">${I("download", 15)}CSV</button></div>
    ${shown.length ? `<div class="pc wide"><table class="pt"><thead><tr><th style="width:30px"></th><th>Destinataire</th><th>Objet</th><th>Statut</th><th></th></tr></thead><tbody>${paged("ml", shown, m => `<tr><td><input type="checkbox" data-act="msel1" data-id="${m.id}"${MAIL_SEL.has(m.id) ? " checked" : ""} aria-label="Sélectionner"></td><td><b>${esc(m.data.name || m.data.to)}</b><div class="m">${m.data.org ? tg(m.data.org, hue(m.data.org), "brief") + " " : ""}${esc(m.data.to || "")}</div></td><td>${esc(m.data.subject)}</td><td>${tg(MS[m.data.status]?.[0] || m.data.status, MS[m.data.status]?.[1] || "muted", MS[m.data.status]?.[2])}</td><td style="white-space:nowrap;text-align:right">${ib("edit", "medit", m.id, "Lire ou modifier")}${m.data.status !== "approved" && m.data.status !== "sent" ? ib("check", "mset", m.id, "Valider", "ok", 'data-v="approved"') : ""}${m.data.status !== "rejected" && m.data.status !== "sent" ? ib("x", "mset", m.id, "Refuser", "no", 'data-v="rejected"') : ""}</td></tr>`, 10)}</tbody></table></div>` : '<div class="empty">Aucun mail dans cette liste.</div>'}
    <p class="m noprint">${I("lock", 13)} Les mails validés deviennent des brouillons Gmail créés par l'agent : vous gardez le clic sur « Envoyer ».</p>`;
  },
  com() {
    const ps = of("doc").filter(d => d.data.type === "post").sort((a, b) => b.ts - a.ts), ST = { brouillon: ["À valider", "warn"], valide: ["Validé", "mint"], publie: ["Publié", "muted"] };
    const card = d => { const x = d.data, st = ST[x.status || "brouillon"] || ST.brouillon; return `<div class="pc"><div class="tags">${tg(x.channel || "LinkedIn", "violet", "chat")}${tg(st[0], st[1])}${x.bestDate ? tg("à publier vers le " + fmtD(x.bestDate), "blue", "calendar") : ""}</div><h3>${esc(x.title || "Publication")}</h3><p class="post">${esc(x.text || "")}</p>${x.visual ? `<p class="m"><b>Visuel suggéré :</b> ${esc(x.visual)}</p>` : ""}${(x.sources || []).length ? `<div class="tags">${x.sources.map(z => z.url ? `<a class="tg src" href="${esc(z.url)}" target="_blank" rel="noopener">${I("link", 12)}${esc(z.label || z.url)}</a>` : tg(z.label || "source", "muted", "link")).join("")}</div>` : '<p class="m">Aucune source citée : à vérifier avant publication.</p>'}<div class="bar noprint"><button class="pb sm pri" data-act="pcopy" data-id="${d.id}">${I("copy", 14)}Copier le texte</button>${x.status === "publie" ? "" : `<button class="pb sm ok" data-act="pstat" data-id="${d.id}" data-v="${x.status === "valide" ? "publie" : "valide"}">${x.status === "valide" ? "Marquer publié" : "Valider"}</button>`}${ib("trash", "rm", d.id, "Supprimer", "no")}</div></div>`; };
    const g = k => ps.filter(d => (d.data.status || "brouillon") === k);
    return `${head("chat", "violet", "Communication", "Publications préparées par l'agent. Rien n'est publié sans votre validation.")}
    <div class="tiles"><div class="tile" style="--c:var(--warn);cursor:default"><span class="ti">${I("edit", 18)}</span><b>${g("brouillon").length}</b><span>à valider</span></div><div class="tile" style="--c:var(--mint);cursor:default"><span class="ti">${I("check", 18)}</span><b>${g("valide").length}</b><span>validées</span></div><div class="tile" style="--c:var(--muted);cursor:default"><span class="ti">${I("send", 18)}</span><b>${g("publie").length}</b><span>publiées</span></div></div>
    ${ps.length ? ["brouillon", "valide", "publie"].map(k => g(k).length ? `<h3 class="grp">${ST[k][0]} (${g(k).length})</h3><div class="cards2">${paged("po" + k, g(k), card, 4)}</div>` : "").join("") : '<div class="empty">Aucune publication pour le moment. L\'agent en prépare à chaque passage ; vous pouvez aussi lui demander un sujet dans l\'onglet Agent.</div>'}`;
  },
  pipe() {
    const all = of("contact"), cs = all.filter(c => c.data.stage), out = all.length - cs.length;
    const n = k => cs.filter(c => c.data.stage === k).length, contacted = cs.filter(c => c.data.stage !== "a-contacter").length, resp = cs.filter(c => ["reponse", "rdv", "pilote", "partenaire"].includes(c.data.stage)).length, late = cs.filter(isLate).sort((a, b) => lateDays(b) - lateDays(a));
    const card = c => `<div class="pcard" style="--c:var(--${STAGES[stageIdx(c)][2]})"><b data-act="ofiche" data-id="${c.id}" style="cursor:pointer">${esc(fullName(c.data) || c.data.name)}</b><span class="m">${esc(c.data.org || "")}${c.data.role ? " · " + esc(c.data.role) : ""}</span><div class="tags">${c.data.lastActionDate ? tg("dernier échange " + fmtD(c.data.lastActionDate), isLate(c) ? "warn" : "muted", "clock") : ""}${isLate(c) ? tg("relance J+" + lateDays(c), "warn", "alert") : ""}</div>${c.data.nextAction ? `<span class="m">Suite : ${esc(c.data.nextAction)}</span>` : ""}<div class="bar noprint"><button class="pb sm" data-act="stgp" data-id="${c.id}"${stageIdx(c) === 0 ? " disabled" : ""}>Précédent</button><button class="pb sm" data-act="stgn" data-id="${c.id}"${stageIdx(c) === STAGES.length - 1 ? " disabled" : ""}>Suivant</button></div></div>`;
    return `${head("target", "violet", "Pipeline de prospection", "Chaque prospect, son étape, et ce qu'il faut relancer.")}
    <div class="tiles"><div class="tile" style="--c:var(--violet);cursor:default"><span class="ti">${I("users", 18)}</span><b>${cs.length}</b><span>prospects dans le pipeline</span></div>
    <div class="tile" style="--c:var(--blue);cursor:default"><span class="ti">${I("mail", 18)}</span><b>${contacted}</b><span>déjà contactés</span></div>
    <div class="tile" style="--c:var(--mint);cursor:default"><span class="ti">${I("chat", 18)}</span><b>${contacted ? Math.round(resp / contacted * 100) + " %" : "Non renseigné"}</b><span>ont répondu (${resp} sur ${contacted})</span></div>
    <div class="tile" style="--c:var(--${late.length ? "warn" : "mint"});cursor:default"><span class="ti">${I("alert", 18)}</span><b>${late.length}</b><span>à relancer (sans nouvelle depuis 7 jours)</span></div></div>
    ${late.length ? `<div class="pc"><h3>${I("alert", 16)}À relancer</h3>${paged("rl", late, c => `<div class="row"><div class="t"><b>${esc(fullName(c.data) || c.data.name)}</b><span class="m">${esc(c.data.org || "")} · sans nouvelle depuis ${lateDays(c)} jours</span></div><button class="pb sm pri noprint" data-act="relancer" data-id="${c.id}">${I("edit", 14)}Préparer la relance</button></div>`, 3)}</div>` : ""}
    <div class="pipe">${STAGES.filter(([k]) => n(k)).map(([k, l, col]) => `<section class="pcol" style="--c:var(--${col})"><h4>${l} <span class="n">${n(k)}</span></h4>${paged("pc" + k, cs.filter(c => c.data.stage === k), card, 3) || '<p class="m">Aucun prospect.</p>'}</section>`).join("")}</div>
    <p class="m">Étapes vides : ${STAGES.filter(([k]) => !n(k)).map(x => x[1]).join(", ") || "aucune"}. ${out} interlocuteur(s) hors pipeline. Pour en ajouter un, ouvrez sa fiche, puis Modifier, champ « Étape du pipeline ».</p>`;
  },
  contacts() {
    const cs = of("contact").filter(inProj), cnt = g => cs.filter(c => g === "all" || ctGroup(c) === g).length;
    return `${head("users", "mint", "Interlocuteurs", `${cs.length} personnes. Cherchez par nom, organisation ou fonction, ou filtrez par catégorie.`)}
    <div class="ctbar noprint"><div style="position:relative;flex:1;min-width:200px"><input type="search" id="ctq" placeholder="Rechercher…" value="${esc(CT.q)}" aria-label="Rechercher" style="width:100%"></div>${sortSel("cs", [["name", "Nom"], ["org", "Organisation"], ["group", "Catégorie"], ["recent", "Récents"]])}</div>
    <div class="ctbar noprint">${[["all", "Tous"], ...Object.entries(CT_GROUPS)].filter(([g]) => g === "all" || cnt(g)).map(([g, l]) => `<button class="pb${CT.g === g ? " pri" : ""}" data-act="ctg" data-v="${g}">${esc(l)} <b>${cnt(g)}</b></button>`).join("")}</div>
    <div class="pc wide" id="ctlist">${ctList()}</div>`;
  },
  sup(sub) {
    sub = sub || "decks"; fontsOnce();
    const T = { decks: ["Mes supports", "doc", "violet", "Vos présentations, prêtes à présenter ou à imprimer en PDF."], models: ["Modèles en stock", "target", "mint", "Neuf trames construites à partir de vos supports CareWay. Un clic crée un support à adapter."], charte: ["Charte graphique et principes", "eye", "blue", "Ce que l'agent respecte pour que chaque support soit lisible et cohérent."] }[sub];
    const h = head(T[1], T[2], T[0], T[3]);
    if (sub === "models") return h + `<div class="pcards" style="grid-template-columns:repeat(auto-fill,minmax(330px,1fr))">${TEMPLATES.map(t => `<div class="pc">${miniSlide(t.slides[0], t.theme)}<h3 style="color:var(--${{ vert: "mint", bleu: "blue", clair: "violet", marine: "coral" }[t.theme]})">${I("doc", 15)}${esc(t.name)}</h3><div class="tags">${tg(t.audience, "muted", "users")}${tg(t.slides.length + " diapositives", "blue", "calendar")}${tg(THEMES[t.theme][0], "violet", "eye")}${tg(t.duration, "gold", "clock")}</div><div class="m">${esc(t.desc)}</div><div class="noprint"><button class="pb pri" data-act="usedeck" data-id="${t.id}">${I("plus", 15)}Utiliser ce modèle</button> <button class="pb" data-act="askdeck" data-id="${t.id}">${I("bolt", 15)}Faire personnaliser par l'agent</button></div></div>`).join("")}</div>`;
    if (sub === "charte") return h + `<div class="pcards" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr))"><div class="pc"><h3>${I("eye", 15)}Couleurs</h3><div class="swg">${[["Bleu CareWay", "#1A73E8"], ["Vert CareWay", "#43B02A"], ["Vert d'eau", "#66B8A8"], ["Marine", "#0A2A6B"], ["Teal institutionnel", "#2A8C85"], ["Alerte", "#C0152B"]].map(([n, c]) => `<span class="sw2"><i style="background:${c}"></i>${n}<small>${c}</small></span>`).join("")}</div></div>
    <div class="pc"><h3>${I("doc", 15)}Typographies</h3><div>Titres : Playfair Display, Anton ou Montserrat selon le thème. Corps : Open Sans ou Bree Serif.</div><div class="tags">${Object.entries(THEMES).map(([k, v]) => tg(v[0], "muted")).join("")}</div></div>
    <div class="pc wide"><h3>${I("check", 15)}Principes UX et UI suivis par l'agent</h3><ul class="plist"><li>**Un message par diapositive.** Le titre énonce la conclusion, pas le sujet.</li><li>**Moins de 25 mots de corps**, trois chiffres au maximum, un visuel ou une icône par idée.</li><li>**Hiérarchie nette** : titre, chiffre clé, légende. Contraste de texte d'au moins 4,5 contre 1.</li><li>**Chaque chiffre a sa source** en pied de diapositive, ou la mention « objectif » ou « estimation ».</li><li>**Jamais un objectif présenté comme un acquis** : HDS, Ségur, SEFI, taux de rejet.</li><li>**Un seul jeu de chiffres** dans tous les supports, tiré de l'onglet Stratégie.</li><li>**Adaptation au public** : décideur, court et chiffré ; institution, contexte et cadre ; terrain, parcours concret.</li><li>**Parcours de lecture** : problème, solution, preuve, demande.</li></ul></div></div>`;
    const dk = decks().filter(inProj).find(x => x.id === DECK.id);
    if (dk) { const sls = dk.data.slides, i = Math.min(DECK.i, sls.length - 1), sl = sls[i];
      return `<div class="deckbar noprint"><button class="pb" data-act="deckback">${I("chevl", 15)}Mes supports</button><b class="dtitle">${esc(dk.data.title)}</b>${tg(dk.data.status, dk.data.status === "validé" ? "mint" : dk.data.status === "à relire" ? "gold" : "muted")}<span style="flex:1"></span>
      <select data-deck="theme" aria-label="Thème">${Object.entries(THEMES).map(([k, v]) => `<option value="${k}"${dk.data.theme === k ? " selected" : ""}>${v[0]}</option>`).join("")}</select><select data-deck="status" aria-label="Statut">${["brouillon", "à relire", "validé"].map(x => `<option${dk.data.status === x ? " selected" : ""}>${x}</option>`).join("")}</select>
      <button class="pb" data-act="deckpresent">${I("video", 15)}Présenter</button><button class="pb pri" data-act="deckprint">${I("print", 15)}PDF</button></div>
      <div class="deckw"><div class="rail noprint">${sls.map((x, k) => `<div class="rt${k === i ? " on" : ""}" data-act="decksel" data-i="${k}"><span>${k + 1}</span>${miniSlide(x, dk.data.theme)}</div>`).join("")}<button class="pb" data-act="deckadd">${I("plus", 15)}Ajouter</button></div>
      <div class="stage">${slideHtml(sl, dk.data.theme, i + 1, sls.length)}<div class="sbar noprint"><button class="pb" data-act="deckprev">${I("chevl", 15)}</button><span class="m">${i + 1} / ${sls.length} · ${LAY[sl.layout]}</span><button class="pb" data-act="decknext">${I("chevr", 15)}</button><span style="flex:1"></span>${ib("edit", "deckedit", "", "Modifier la diapositive")}${ib("copy", "deckdup", "", "Dupliquer")}${ib("sort", "deckup", "", "Monter")}${ib("trash", "deckdel", "", "Supprimer la diapositive", "no")}</div>${sl.notes ? `<div class="m noprint">Notes : ${esc(sl.notes)}</div>` : ""}</div></div>`; }
    const list = decks().filter(inProj).sort((a, b) => b.ts - a.ts);
    return h + (list.length ? `<div class="pcards" style="grid-template-columns:repeat(auto-fill,minmax(330px,1fr))">${list.map(d => `<div class="pc" data-act="deckopen" data-id="${d.id}" style="cursor:pointer">${miniSlide(d.data.slides[0], d.data.theme)}<h3 style="color:var(--violet)">${I("doc", 15)}${esc(d.data.title)}</h3><div class="tags">${tg(d.data.status, d.data.status === "validé" ? "mint" : d.data.status === "à relire" ? "gold" : "muted")}${tg(d.data.slides.length + " diapositives", "blue", "calendar")}${tg(THEMES[d.data.theme]?.[0] || "", "violet", "eye")}${tg("modifié " + rel(new Date(d.ts).toISOString()), "muted", "clock")}</div><div class="noprint">${ib("copy", "deckclone", d.id, "Dupliquer ce support")}${ib("trash", "rm", d.id, "Supprimer", "no")}</div></div>`).join("")}</div>` : `<div class="empty">Aucun support pour l'instant. Choisissez un modèle dans l'onglet Modèles, ou demandez-en un à l'agent.</div>`) + `<div class="bar noprint" style="margin-top:14px"><button class="pb pri" data-go="sup" data-act="gomodels">${I("plus", 15)}Nouveau support</button><button class="pb" data-act="askdeck">${I("bolt", 15)}Demander un support à l'agent</button></div>`;
  },
  strat(sub) {
    sub = sub || "synthese";
    const T = { synthese: ["Synthèse décisionnelle", "target", "violet", "L'essentiel pour décider, en une page."], marche: ["Marché et benchmark", "eye", "blue", "Moteurs du marché, réglementation et concurrents, mis à jour en continu."], prix: ["Étude des prix", "dollar", "gold", "Tarifs réglementés, prix du marché et corridor de prix proposé."], modele: ["Business model", "brief", "mint", "Qui paie, pour quoi, et pourquoi ce modèle."], plan: ["Business plan", "trend", "coral", "Hypothèses explicites, scénarios et simulateur."], reco: ["Recommandations", "check", "violet", "Ce qu'il faut faire, dans quel ordre, et pourquoi."], sources: ["Sources", "link", "muted", "Toutes les données sont rattachées à une source datée et notée en fiabilité."], docs: ["Documents", "doc", "muted", "Dossiers de travail et historique."] }[sub] || ["Stratégie", "target", "violet", ""];
    const head2 = head(T[1], T[2], T[0], T[3]);
    if (sub === "sources") return head2 + srcTable();
    if (sub === "docs") { const docs = of("doc").filter(inProj).filter(d => !["reglages-agent", "modele-mail", "guide-mail"].includes(d.data.type)); const DT = { "business-plan": ["Business plan", "gold"], "instructions-dev": ["Pour le développement", "blue"], autre: ["Document", "muted"] }; return head2 + (docs.length ? docs.sort((a, b) => b.ts - a.ts).map(d => `<details class="pc wide" style="margin-bottom:12px"><summary style="cursor:pointer;display:flex;align-items:center;gap:10px;font-weight:700">${I("doc", 17)}${esc(d.data.title)} ${tg(...(DT[d.data.type] || DT.autre))}</summary><div style="white-space:pre-wrap;margin-top:12px;line-height:1.55">${esc(d.data.body || "")}</div><div class="noprint" style="margin-top:8px">${ib("copy", "copy", d.id, "Copier le texte")}${ib("trash", "rm", d.id, "Supprimer", "no")}</div></details>`).join("") : '<div class="empty">Aucun document.</div>'); }
    const rep = of("strategy").filter(inProj).filter(x => x.data.cat === sub).sort((a, b) => b.ts - a.ts);
    let html = head2 + (rep.length ? rep.map(reportHtml).join("") : `<div class="empty">Ce rapport n'est pas encore rédigé. Demandez-le à l'agent dans l'onglet Agent.</div>`);
    if (sub === "synthese") { const old = of("strategy").filter(inProj).filter(x => !x.data.cat && !x.data.master); if (old.length) html += `<div class="gh">Analyses complémentaires</div>` + old.map(s2 => `<div class="pc wide" style="margin-bottom:14px"><h3>${I("target", 15)}${esc(s2.data.title)}</h3><div>${esc(s2.data.summary || "")}</div>${(s2.data.axes || []).length ? `<ul style="margin:0;padding-left:20px;display:grid;gap:4px">${s2.data.axes.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}${s2.data.chart ? chart(s2.data.chart) : ""}</div>`).join(""); }
    return html;
  },
  models() {
    const tpl = of("doc").filter(d => d.data.type === "modele-mail"), guide = of("doc").find(d => d.data.type === "guide-mail");
    const AC = { institution: "blue", décideur: "violet", partenaire: "mint", "partenaire de terrain": "mint", "éditeur, industriel": "gold", tous: "muted", accompagnateur: "mint", transporteur: "coral" };
    return `${head("mail", "gold", "Modèles de mails", "Vos mails réels, adaptés à chaque interlocuteur. Un clic crée un brouillon à valider dans Prospection.")}
    ${guide ? `<details class="pc wide" style="margin-bottom:14px"><summary style="cursor:pointer;font-weight:700;display:flex;gap:10px;align-items:center">${I("doc", 17)}Guide de style et règles d'adaptation</summary><div style="white-space:pre-wrap;margin-top:12px;line-height:1.55">${esc(guide.data.body)}</div></details>` : ""}
    ${tpl.length ? `<div class="pcards" style="grid-template-columns:repeat(auto-fill,minmax(340px,1fr))">${tpl.sort((a, b) => (a.data.title || "").localeCompare(b.data.title || "", "fr")).map(t => `<div class="pc"><h3 style="color:var(--${AC[t.data.audience] || "violet"})">${I("mail", 15)}${esc(t.data.title)}</h3><div class="tags">${tg(t.data.audience, AC[t.data.audience] || "muted", "user")}${tg(t.data.tone, "muted", "chat")}${tg(t.data.length, "blue", "clock")}</div><div class="m"><b>Objet :</b> ${esc(t.data.subject)}</div><div class="tplbody">${esc(t.data.body).replace(/\[[^\]]+\]/g, m => `<mark>${m}</mark>`)}</div><div class="m">${esc(t.data.notes || "")}</div><div class="noprint"><button class="pb pri" data-act="usetpl" data-id="${t.id}">${I("edit", 15)}Utiliser ce modèle</button> ${ib("copy", "copy", t.id, "Copier le texte")}</div></div>`).join("")}</div>` : '<div class="empty">Aucun modèle. Ils se synchronisent depuis la base.</div>'}`;
  },
  veille() {
    const cs = of("competitor").filter(inProj).sort((a, b) => UI.ws === "recent" ? b.ts - a.ts : (a.data.name || "").localeCompare(b.data.name || "", "fr"));
    return `${head("eye", "blue", "Veille concurrentielle", `${cs.length} acteurs suivis. Mise à jour en continu par l'agent.`)}
    <div class="bar noprint"><span style="flex:1"></span>${sortSel("ws", [["name", "Nom"], ["recent", "Mis à jour"]])}</div>
    ${cs.length ? `<div class="pc wide"><table class="pt"><thead><tr><th>Concurrent</th><th>Positionnement et tarifs</th><th>Mis à jour</th><th></th></tr></thead><tbody>${paged("vl", cs, c => `<tr><td><b>${safeUrl(c.data.url) ? `<a target="_blank" rel="noopener" href="${esc(c.data.url)}" style="text-decoration:none">${esc(c.data.name)} ${I("ext", 12)}</a>` : esc(c.data.name)}</b></td><td>${esc(c.data.note || "")}${c.data.pricing ? `<div class="tags">${tg(c.data.pricing, "gold", "dollar")}</div>` : ""}</td><td>${tg(rel(new Date(c.ts).toISOString()), "muted", "clock")}</td><td style="white-space:nowrap">${ib("edit", "edit", c.id, "Modifier")}${ib("trash", "rm", c.id, "Supprimer", "no")}</td></tr>`, 8)}</tbody></table></div>` : '<div class="empty">Aucun concurrent suivi. Utilisez le bouton +.</div>'}`;
  },
  treso() {
    const p = PREF(), td = today(), all = of("cash").filter(inProj), asc = [...all].sort((a, b) => a.data.date.localeCompare(b.data.date)), mk = td.slice(0, 7);
    const bal = cashBal(), flow = c => c.data.cat !== "Solde initial";
    const months = []; for (let k = 5; k >= 0; k--) { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - k); months.push(ymd(d).slice(0, 7)); }
    const inM = m => asc.filter(c => flow(c) && c.data.date.slice(0, 7) === m && c.data.amount > 0).reduce((a, c) => a + +c.data.amount, 0);
    const outM = m => -asc.filter(c => flow(c) && c.data.date.slice(0, 7) === m && c.data.amount < 0).reduce((a, c) => a + +c.data.amount, 0);
    const endBal = m => asc.filter(c => c.data.date.slice(0, 7) <= m && c.data.date <= td).reduce((a, c) => a + (+c.data.amount || 0), 0);
    const burn = [1, 2, 3].map(k => months[5 - k]).map(outM).reduce((a, b) => a + b, 0) / 3, runway = burn > 0 && bal > 0 ? Math.floor(bal / burn) : null;
    const cats = {}; asc.filter(c => flow(c) && c.data.amount < 0 && c.data.date.slice(0, 7) === mk).forEach(c => { const k = c.data.cat || "Autre"; cats[k] = (cats[k] || 0) + -c.data.amount; });
    const catKeys = Object.keys(cats).sort((a, b) => cats[b] - cats[a]).slice(0, 6), allCats = [...new Set(all.map(c => c.data.cat).filter(Boolean))].sort();
    const alerts = []; if (p.alertBal !== "" && bal < +p.alertBal) alerts.push(`Solde (${eur(bal)}) sous le seuil d'alerte de ${eur(p.alertBal)}`); if (runway !== null && runway < +p.alertMonths) alerts.push(`Autonomie de ${runway} mois, sous le minimum de ${p.alertMonths} mois`);
    const shown = all.filter(c => UI.yc === "all" || (c.data.cat || "") === UI.yc).sort((a, b) => UI.ys === "amount" ? Math.abs(b.data.amount) - Math.abs(a.data.amount) : UI.ys === "cat" ? (a.data.cat || "").localeCompare(b.data.cat || "", "fr") : UI.ys === "date-asc" ? a.data.date.localeCompare(b.data.date) : b.data.date.localeCompare(a.data.date)).slice(0, 300);
    return `${head("dollar", "mint", "Trésorerie", "Vos entrées et sorties d'argent, calculées dans le Hub.")}
    ${alerts.map(a => `<div class="alertb">${I("alert", 18)}${esc(a)}</div>`).join("")}
    <div class="tiles"><div class="tile" style="--c:var(--${bal < 0 ? "bad" : "mint"});cursor:default"><span class="ti">${I("dollar", 18)}</span><b>${eur(bal)}</b><span>solde au ${fmtD(td)}</span></div>
    <div class="tile" style="--c:var(--mint);cursor:default"><span class="ti">${I("trend", 18)}</span><b>${eur(inM(mk))}</b><span>entrées ce mois-ci</span></div>
    <div class="tile" style="--c:var(--coral);cursor:default"><span class="ti">${I("download", 18)}</span><b>${eur(outM(mk))}</b><span>sorties ce mois-ci</span></div>
    <div class="tile" style="--c:var(--${runway !== null && runway < +p.alertMonths ? "bad" : "blue"});cursor:default"><span class="ti">${I("clock", 18)}</span><b>${runway === null ? "—" : runway + " mois"}</b><span>${burn > 0 ? "autonomie · " + eur(burn) + " / mois" : "autonomie (pas assez de dépenses)"}</span></div></div>
    ${all.length ? `<div class="pcards" style="margin-bottom:16px"><div class="pc"><h3>${I("trend", 15)}Solde fin de mois</h3>${chart({ type: "line", labels: months.map(m => m.slice(5)), values: months.map(m => Math.round(endBal(m))) })}</div>
    <div class="pc"><h3>${I("sort", 15)}Net par mois</h3>${chart({ type: "bar", labels: months.map(m => m.slice(5)), values: months.map(m => Math.round(inM(m) - outM(m))) })}</div>
    ${catKeys.length ? `<div class="pc"><h3>${I("target", 15)}Dépenses du mois</h3>${chart({ type: "donut", labels: catKeys, values: catKeys.map(k => Math.round(cats[k])) })}</div>` : ""}</div>` : ""}
    <div class="bar noprint"><label class="pb">${I("upload", 15)}Importer un CSV<input type="file" accept=".csv,text/csv,text/plain" data-act="cashimport" hidden></label><button class="pb" data-act="cashcsv">${I("download", 15)}Exporter</button><button class="pb" data-act="print">${I("print", 15)}Imprimer</button><span style="flex:1"></span>
    <label class="sortb">${I("tag" in ICONS ? "tag" : "sort", 15)}<select data-sort="yc" aria-label="Catégorie"><option value="all">Toutes les catégories</option>${allCats.map(c => `<option value="${esc(c)}"${UI.yc === c ? " selected" : ""}>${esc(c)}</option>`).join("")}</select></label>${sortSel("ys", [["date", "Date (récentes)"], ["date-asc", "Date (anciennes)"], ["amount", "Montant"], ["cat", "Catégorie"]])}</div>
    ${shown.length ? `<div class="pc wide"><table class="pt"><thead><tr><th>Date</th><th>Libellé</th><th>Catégorie</th><th style="text-align:right">Montant</th><th></th></tr></thead><tbody>${shown.map(c => `<tr><td>${fmtD(c.data.date)}${c.data.date > td ? " " + tg("à venir", "blue") : ""}</td><td><b>${esc(c.data.label)}</b></td><td>${c.data.cat ? tg(c.data.cat, hue(c.data.cat)) : ""}</td><td style="text-align:right;font-weight:700;color:var(--${c.data.amount < 0 ? "bad" : "mint"})">${eur(c.data.amount)}</td><td style="white-space:nowrap">${ib("edit", "edit", c.id, "Modifier")}${ib("trash", "rm", c.id, "Supprimer", "no")}</td></tr>`).join("")}</tbody></table></div>` : '<div class="empty">Aucun mouvement. Ajoutez-en un avec le bouton + ou importez un CSV.</div>'}`;
  },
  agent() {
    const ms = of("msg").sort((a, b) => a.ts - b.ts).slice(-(PG.chat || 12)), pend = pendingMsgs(), np = nextPass(), ag = agentCfg(), live = ag.instant !== "off" && !!(CFG.sb && SESSION) && INSTANT?.hasKey === true;
    const lastAg = Math.max(0, ...items.filter(i => !i.deleted && ((i.kind === "msg" && i.data.role === "agent") || i.data.from === "agent" || i.data.source === "mail")).map(i => i.ts));
    const hh = d => d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
    const ago = lastAg ? Math.round((Date.now() - lastAg) / 60000) : null;
    return `${head("chat", "violet", "Agent", "Discutez avec votre agent commercial. Il lit vos messages à chacun de ses passages.")}
    <div class="tiles">${live ? `<div class="tile" style="--c:var(--mint);cursor:default"><span class="ti">${I("bolt", 18)}</span><b>Instantané</b><span>l'agent répond dès que vous écrivez</span></div>` : `<div class="tile" style="--c:var(--blue);cursor:default"><span class="ti">${I("clock", 18)}</span><b>${hh(np.at)}</b><span>prochain passage de l'agent, dans ${fmtIn(np.min)}</span></div>`}
    <div class="tile" style="--c:var(--${pend ? "gold" : "mint"});cursor:default"><span class="ti">${I("chat", 18)}</span><b>${pend}</b><span>message(s) en attente de réponse</span></div>
    <div class="tile" style="--c:var(--${ago !== null && ago > 150 ? "warn" : "mint"});cursor:default"><span class="ti">${I("bolt", 18)}</span><b>${ago === null ? "—" : ago < 90 ? ago + " min" : Math.round(ago / 60) + " h"}</b><span>depuis la dernière activité de l'agent</span></div>
    <div class="tile" style="--c:var(--gold);cursor:default"><span class="ti">${I("mail", 18)}</span><b>${of("mail").filter(m => m.data.status === "draft").length}</b><span>mails à valider</span></div></div>
    ${(() => { const dl = of("task").filter(x => x.data.delegated).sort((x, y) => y.ts - x.ts).slice(0, 12); return `<div class="pc wide"><h3>${I("send", 16)}Délégations (${dl.length})</h3>${dl.length ? dl.map(x => `<div class="row trow" data-act="otask" data-id="${x.id}" style="cursor:pointer"><div class="t"><b>${esc(x.data.title)}</b><div class="tags">${tg(AST[x.data.agentStatus || "queued"][0], AST[x.data.agentStatus || "queued"][1], "send")}${dueTag(x.data.due, x.data.done)}</div>${x.data.agentNote ? `<span class="m">${esc(x.data.agentNote)}</span>` : ""}</div></div>`).join("") : '<p class="m">Aucune tâche déléguée. Ouvrez une tâche et choisissez Déléguer à l\'agent.</p>'}</div>`; })()}
    ${INSTANT_ERR && INSTANT_ERR !== "no_api_key" ? `<div class="alertb">${I("alert", 18)}Réponse instantanée indisponible : ${esc(INSTANT_ERR)}. Votre message reste pris en charge au prochain passage de l'agent.</div>` : ""}${!live && ag.instant !== "off" && CFG.sb && SESSION ? `<div class="pc wide" style="border-left:4px solid var(--gold)"><h3 style="color:var(--gold)">${I("bolt", 15)}Activer la réponse instantanée</h3><div>Aujourd'hui l'agent répond à son passage horaire. Pour qu'il réponde à la seconde, il faut une clé API Anthropic, que vous ajoutez vous-même dans Supabase (je ne la vois jamais).</div><ol style="margin:0;padding-left:20px;display:grid;gap:4px"><li>Créez une clé sur console.anthropic.com, rubrique API Keys.</li><li>Dans Supabase, projet « hub » : Edge Functions, puis Secrets.</li><li>Ajoutez le secret <code>ANTHROPIC_API_KEY</code> avec votre clé.</li><li>Revenez ici et cliquez sur le bouton ci-dessous.</li></ol><div class="noprint"><button class="pb pri" data-act="pingagent">${I("refresh", 15)}Tester la connexion</button></div></div>` : ""}
    <div class="pc wide"><div class="m">${I("clock", 13)} ${live ? "Réponse instantanée active. Les recherches sur le web et la lecture de vos mails sont confiées à l'agent de fond, qui passe à la minute " + esc(String(ag.passMin)) + " de chaque heure." : "L'agent est une routine automatique : il passe à la minute " + esc(String(ag.passMin)) + " de chaque heure. Une réponse n'est donc pas instantanée (au plus une heure)."}</div>
    ${of("msg").length > (PG.chat || 12) ? `<div class="more noprint"><button class="pb sm" data-act="more" data-k="chat" data-step="12">Messages précédents</button></div>` : ""}<div class="chat" id="chat">${ms.length ? ms.map(m => `<div class="msg ${m.data.role}"><span class="av">${I(m.data.role === "agent" ? "bolt" : "user", 15)}</span><div class="bub ${m.data.role}">${esc(m.data.text)}<small>${new Date(m.ts).toLocaleString("fr-FR")}${m.data.instant ? " · réponse instantanée" : ""}${m.data.status === "pending" ? ` · en attente, réponse attendue vers ${hh(np.at)}` : ""}</small></div></div>`).join("") + (TYPING ? `<div class="msg agent"><span class="av">${I("bolt", 15)}</span><div class="bub agent"><i class="typing"><b></b><b></b><b></b></i></div></div>` : "") : '<div class="empty">Écrivez votre première consigne : « Prépare le business plan », « Cherche 30 prospects EHPAD en Occitanie »…</div>'}</div>
    <form class="bar noprint" data-form="msg" style="margin:12px 0 0"><input name="text" placeholder="Votre message à l'agent…" required style="flex:1;min-width:200px"><button class="pb pri">${I("send", 15)}Envoyer</button></form></div>
    <div class="bar noprint" style="margin-top:12px">${["Prépare le business plan", "Fais un point sur les concurrents", "Propose 20 prospects et leurs mails", "Quelles sont mes priorités cette semaine ?"].map(s => `<button class="pb" data-act="quick" data-v="${esc(s)}">${I("bolt", 14)}${esc(s)}</button>`).join("")}</div>`;
  },
  set(sub) {
    sub = sub || "compte"; const p = PREF(), ag = agentCfg(), n = k => of(k).filter(x => x.kind !== "doc" || x.data.type !== "reglages-agent").length;
    const row = (l, h, c, cls = "") => `<div class="srow ${cls}"><div><b>${l}</b>${h ? `<span class="hint">${h}</span>` : ""}</div><div class="sc">${c}</div></div>`;
    const seg = (k, opts, cur, act = "setp") => `<div class="segc">${opts.map(([v, l]) => `<button type="button" data-act="${act}" data-k="${k}" data-v="${v}" aria-pressed="${String(cur) === String(v)}">${l}</button>`).join("")}</div>`;
    const sw = (a, on, dis = "") => `<label class="sw"><input type="checkbox" ${a}${on ? " checked" : ""}${dis}><i></i></label>`;
    const card = (id, ic, c, t, d, body) => id !== "s-" + sub ? "" : `<section class="scard" id="${id}"><header><i style="--c:var(--${c})">${I(ic, 19)}</i><div><h3>${t}</h3><p>${d}</p></div></header>${body}</section>`;
    const on = !!SESSION;
    return `${head("sliders", "violet", "Réglages", "Personnalisez l'espace Pro, l'agent et vos alertes.")}
    <div style="max-width:980px"><div>
    ${card("s-compte", "db", "violet", "Compte et synchronisation", "Partagez vos données avec l'agent via Supabase.", `
      ${row("État", esc(syncMsg || (on ? "Connecté à la base" : "Mode local : les données restent sur cet appareil")), `<span class="stat ${on ? "on" : "off"}">${I(on ? "check" : "lock", 13)}${on ? "Connecté" : "Non connecté"}</span>`)}
      <form data-form="sb" class="srow col"><div><b>Connexion</b><span class="hint">L'adresse et la clé publique restent sur cet appareil. Le mot de passe n'est jamais enregistré.</span></div><div class="sc" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));width:100%;gap:10px"><input name="url" placeholder="https://xxxx.supabase.co" value="${esc(CFG.sb?.url || "")}"><input name="anon" placeholder="Clé publique (anon / publishable)" value="${esc(CFG.sb?.anon || "")}"><input name="email" type="email" placeholder="E-mail du compte"><input name="pass" type="password" placeholder="Mot de passe"><button class="pb pri" style="justify-content:center">${I("refresh", 15)}Se connecter et synchroniser</button></div></form>
      ${on ? row("Actions", "", `<button class="pb" data-act="syncnow">${I("refresh", 15)}Synchroniser maintenant</button><button class="pb no" data-act="logout">${I("logout", 15)}Se déconnecter</button>`) : ""}`)}
    ${card("s-aspect", "eye", "coral", "Apparence", "Thème, densité et taille du texte.", `
      ${row("Thème", "Suit l'appareil par défaut.", seg("theme", [["auto", "Auto"], ["light", "Clair"], ["dark", "Sombre"]], THEME))}
      ${row("Densité", "Compact affiche plus d'éléments à l'écran.", seg("density", [["comfort", "Confortable"], ["compact", "Compact"]], p.density))}
      ${row("Taille du texte", "", seg("zoom", [["0.92", "Petite"], ["1", "Normale"], ["1.1", "Grande"], ["1.2", "Très grande"]], p.zoom))}
      ${row("Page d'ouverture", "L'écran affiché en arrivant dans Pro.", `<select data-set="home">${[["today", "Aujourd'hui"], ["plan", "Planning"], ["dead", "Échéances"], ["pros", "Prospection"], ["contacts", "Interlocuteurs"], ["treso", "Trésorerie"], ["agent", "Agent"]].map(([v, l]) => `<option value="${v}"${p.home === v ? " selected" : ""}>${l}</option>`).join("")}</select>`)}`)}
    ${card("s-plan", "calendar", "blue", "Planning", "Affichage du calendrier et valeurs par défaut.", `
      ${row("Vue par défaut", "", seg("calView", [["month", "Mois"], ["list", "Agenda"]], p.calView))}
      ${row("Premier jour de la semaine", "", seg("weekStart", [["1", "Lundi"], ["0", "Dimanche"]], p.weekStart))}
      ${row("Afficher les week-ends", "", sw('data-set="weekends"', p.weekends))}
      ${row("Afficher les tâches terminées", "Elles apparaissent barrées dans le calendrier.", sw('data-set="showDone"', p.showDone))}
      ${row("Heure par défaut d'un rendez-vous", "Laissez vide pour des événements sur la journée.", `<input type="time" data-set="defTime" value="${esc(p.defTime)}">`)}`)}
    ${card("s-agent", "bolt", "gold", "Agent et prospection", "Ces consignes sont lues par l'agent à chacun de ses passages.", `
      ${row("Réponse instantanée", "L'agent répond à la seconde dans le Hub (clé API Anthropic requise, voir la page Agent).", sw('data-ag="instant"', ag.instant !== "off") + `<button class="pb" data-act="pingagent">${I("refresh", 15)}Tester</button><span class="stat ${INSTANT?.hasKey ? "on" : "off"}">${INSTANT?.hasKey ? "Clé détectée" : "Clé absente"}</span>`)}
      ${row("Modèle de l'agent instantané", "Sonnet : meilleure rédaction. Haiku : plus rapide et moins cher.", seg("model", [["claude-sonnet-5-5", "Sonnet"], ["claude-haiku-5-5", "Haiku"]], ag.model, "agp"))}
      ${row("Minute de passage de l'agent", "Celle de la routine dans claude.ai (Routines). Sert à afficher le prochain passage.", `<input type="number" min="0" max="59" data-ag="passMin" value="${esc(ag.passMin)}" style="width:90px">`)}
      ${row("Validation avant envoi", "Obligatoire : l'agent ne peut que préparer des brouillons.", sw("disabled", true, " checked disabled"))}
      ${row("Ton des messages", "", seg("tone", [["vous", "Vouvoiement"], ["tu", "Tutoiement"]], ag.tone, "agp"))}
      ${row("Mails préparés par passage", "Plafond pour garder une boîte maîtrisable.", seg("maxMails", [["5", "5"], ["10", "10"], ["20", "20"], ["30", "30"]], ag.maxMails, "agp"))}
      ${row("Segments prioritaires", "Les cibles que l'agent travaille en premier.", `<div class="chips">${SEGS.map(sg => `<label><input type="checkbox" data-agseg="${esc(sg)}"${ag.segments.includes(sg) ? " checked" : ""}>${esc(sg)}</label>`).join("")}</div>`, "col")}
      ${row("Signature des mails", "Ajoutée en bas de chaque brouillon.", `<textarea data-ag="signature" placeholder="Romane Cano, fondatrice de CareWay">${esc(ag.signature)}</textarea>`, "col")}
      ${row("Mention de désinscription", "Recommandée en prospection professionnelle.", `<textarea data-ag="optout">${esc(ag.optout)}</textarea>`, "col")}
      ${row("Organisations à ne pas contacter", "Une par ligne : l'agent les exclura de la prospection.", `<textarea data-ag="avoid" placeholder="Nom d'organisation ou domaine">${esc(ag.avoid)}</textarea>`, "col")}`)}
    ${card("s-treso", "dollar", "mint", "Trésorerie", "Seuils qui déclenchent une alerte rouge.", `
      ${row("Seuil d'alerte du solde", "Alerte si le solde passe sous ce montant.", `<input type="number" data-set="alertBal" value="${esc(p.alertBal)}" placeholder="ex. 500" style="width:120px"> €`)}
      ${row("Autonomie minimale", "Alerte si l'autonomie estimée est plus courte.", `<input type="number" min="0" data-set="alertMonths" value="${esc(p.alertMonths)}" style="width:90px"> mois`)}`)}
    ${card("s-data", "download", "blue", "Données", "Exports, import et nettoyage.", `
      <div class="tiles" style="margin:14px 0 4px">${[["task", "Tâches", "checkc", "violet"], ["event", "Rendez-vous", "calendar", "blue"], ["deadline", "Échéances", "flag", "coral"], ["contact", "Interlocuteurs", "users", "mint"], ["mail", "Mails", "mail", "gold"], ["competitor", "Concurrents", "eye", "blue"], ["cash", "Mouvements", "dollar", "mint"], ["doc", "Documents", "doc", "muted"]].map(([k, l, ic, c]) => `<div class="tile" style="--c:var(--${c});cursor:default"><span class="ti">${I(ic, 16)}</span><b>${n(k)}</b><span>${l}</span></div>`).join("")}</div>
      ${row("Sauvegarde", "Toutes vos données en un fichier.", `<button class="pb" data-act="export">${I("download", 15)}Exporter (JSON)</button><label class="pb">${I("upload", 15)}Importer<input type="file" accept="application/json" data-act="import" hidden></label>`)}
      ${row("Vider cet appareil", "Efface les données locales. Si la synchronisation est active, elles reviendront depuis la base.", `<button class="pb no" data-act="wipe">${I("trash", 15)}Vider</button>`)}`)}
    </div></div>`;
  },
};

function ctList() {
  const q = nrm(CT.q), all = of("contact").filter(inProj).filter(c => (CT.g === "all" || ctGroup(c) === CT.g) && (!q || nrm([c.data.name, c.data.org, c.data.role, c.data.notes].join(" ")).includes(q)));
  const byName = (a, b) => (a.data.name || "").localeCompare(b.data.name || "", "fr");
  const cmp = UI.cs === "org" ? (a, b) => (a.data.org || "").localeCompare(b.data.org || "", "fr") || byName(a, b) : UI.cs === "group" ? (a, b) => ctGroup(a).localeCompare(ctGroup(b)) || byName(a, b) : UI.cs === "recent" ? (a, b) => b.ts - a.ts : byName;
  const row = c => { const d = c.data, g = ctGroup(c), col = CT_COL[g], nt = d.nextAction ? tg(d.nextActionDate ? rel(d.nextActionDate) : "à planifier", d.nextActionDate ? urg(d.nextActionDate) : "violet", "flag") : "";
    return `<div class="ctr" data-act="fiche" data-id="${c.id}" tabindex="0" role="button" aria-label="Ouvrir la fiche de ${esc(d.name)}"><span class="av2" style="--c:var(--${col})">${esc(initials(d.name))}</span><span class="nm">${esc(fullName(d))}<span class="m">${esc(d.role || "")}</span></span><span class="m org">${esc(d.org || "")}</span><span class="tg-col">${tg(CT_GROUPS[g], col)}</span><span class="tg-col">${nt}</span><span class="ra">${d.email ? `<a class="ib" data-noact href="mailto:${esc(d.email)}" title="Écrire" aria-label="Écrire">${I("mail", 16)}</a>` : ""}${d.phone ? `<a class="ib" data-noact href="tel:${esc(d.phone)}" title="Appeler" aria-label="Appeler">${I("link", 16)}</a>` : ""}${ib("edit", "edit", c.id, "Modifier")}</span></div>`; };
  if (!all.length) return '<div class="empty">Aucun interlocuteur trouvé.</div>';
  if (CT.g !== "all" || q || UI.cs !== "name") return paged("ct", all.sort(cmp), row, 12);
  return Object.keys(CT_GROUPS).map(g => { const l = all.filter(c => ctGroup(c) === g).sort(byName); return l.length ? `<div class="gh">${esc(CT_GROUPS[g])} (${l.length})</div>` + paged("ct" + g, l, row, 6) : ""; }).join("");
}

// ---------- menu, rendu ----------
const pendingMsgs = () => of("msg").filter(m => m.data.role === "user" && m.data.status === "pending").length;

const STAGES = [["a-contacter", "À contacter", "muted"], ["contacte", "Contacté", "blue"], ["relance", "À relancer", "warn"], ["reponse", "Réponse reçue", "violet"], ["rdv", "Rendez-vous", "violet"], ["pilote", "Pilote", "mint"], ["partenaire", "Partenaire", "mint"], ["perdu", "Perdu", "bad"]];
const stageIdx = c => STAGES.findIndex(x => x[0] === c.data.stage);
const lateDays = c => c.data.lastActionDate ? -dd(c.data.lastActionDate) : null;
const isLate = c => ["contacte", "relance"].includes(c.data.stage) && lateDays(c) !== null && lateDays(c) >= 7;
const TABS = [
  { id: "pilot", label: "Pilotage", icon: "home", subs: [["today", "Aujourd'hui"], ["plan", "Planning"], ["dead", "Échéances"]] },
  { id: "comm", label: "Commercial", icon: "mail", subs: [["pros", "Prospection"], ["pipe", "Pipeline"], ["com", "Communication"], ["contacts", "Interlocuteurs"], ["models", "Modèles de mails"], ["veille", "Veille concurrentielle"]] },
  { id: "strat", label: "Stratégie", icon: "target", subs: [["strat:synthese", "Synthèse"], ["strat:marche", "Marché et benchmark"], ["strat:prix", "Étude des prix"], ["strat:modele", "Business model"], ["strat:plan", "Business plan"], ["strat:reco", "Recommandations"], ["strat:sources", "Sources"], ["strat:docs", "Documents"]] },
  { id: "sup", label: "Supports", icon: "doc", subs: [["sup:decks", "Mes supports"], ["sup:models", "Modèles"], ["sup:charte", "Charte graphique"]] },
  { id: "fin", label: "Finance", icon: "dollar", subs: [["treso", "Trésorerie"]] },
  { id: "agent", label: "Agent", icon: "chat", subs: [["agent", "Discussion"]] },
  { id: "set", label: "Réglages", icon: "sliders", subs: [["set:compte", "Compte"], ["set:aspect", "Apparence"], ["set:plan", "Planning"], ["set:agent", "Agent et prospection"], ["set:treso", "Trésorerie"], ["set:data", "Données"]] },
];
const leafOf = sec => String(sec).split(":")[0];
const tabOf = sec => TABS.find(t => t.subs.some(([id]) => id === sec)) || TABS.find(t => t.subs.some(([id]) => leafOf(id) === leafOf(sec))) || TABS[0];
const LAST = {};
function goSec(sec) { const t = TABS.find(t => t.subs.some(([id]) => id === sec || leafOf(id) === sec)); const e = t && t.subs.find(([id]) => id === sec || leafOf(id) === sec); SEC = e ? e[0] : sec; if (t) LAST[t.id] = SEC; }
goSec(SEC);
const FAB = { today: ["task", "Ajouter une tâche"], plan: ["event", "Ajouter un événement"], dead: ["deadline", "Ajouter une échéance"], contacts: ["contact", "Ajouter un interlocuteur"], veille: ["competitor", "Ajouter un concurrent"], treso: ["cash", "Ajouter un mouvement"] };
const TITLES = { today: "Aujourd'hui", plan: "Planning", dead: "Échéances", pros: "Prospection", pipe: "Pipeline", com: "Communication", contacts: "Interlocuteurs", veille: "Veille concurrentielle", models: "Modèles de mails", strat: "Stratégie", sup: "Supports de présentation", treso: "Trésorerie", agent: "Agent", set: "Réglages" };
function badgeOf(sec) { const td = today(), l = leafOf(sec); if (l === "today") return [of("task").filter(inProj).filter(t => !t.data.done && t.data.due && t.data.due < td).length, "bad"]; if (l === "pros") return [of("mail").filter(inProj).filter(m => m.data.status === "draft").length, "gold"]; if (l === "agent") return [pendingMsgs(), "violet"]; return [0, ""]; }
function nav() {
  const cur = tabOf(SEC), pr = projects();
  const bd = id => { const t = TABS.find(x => x.id === id), n = t.subs.reduce((a, [sid]) => a + badgeOf(sid)[0], 0); return n ? `<span class="n" style="--c:var(--${t.subs.map(([sid]) => badgeOf(sid)).find(b => b[0])[1]})">${n}</span>` : ""; };
  return `<div class="ptop"><div class="proj"><i>${I("brief", 16)}</i>${pr.length > 1 ? `<select id="pproj" aria-label="Projet" style="margin:0">${pr.map(p => `<option value="${esc(p.id)}"${curProj() === p.id ? " selected" : ""}>${esc(p.name)}</option>`).join("")}</select>` : `<span>${esc(pr[0].name)}</span>`}</div>
  <div class="ptabs" role="tablist">${TABS.map(t => `<button role="tab" data-sec="${LAST[t.id] || t.subs[0][0]}" aria-selected="${t === cur}">${I(t.icon, 16)}${t.label}${bd(t.id)}</button>`).join("")}</div></div>
  ${cur.subs.length > 1 ? `<div class="psub" role="tablist">${cur.subs.map(([id, l]) => { const b = badgeOf(id); return `<button role="tab" data-sec="${id}" aria-selected="${SEC === id}">${l}${b[0] ? `<span class="n" style="--c:var(--${b[1]})">${b[0]}</span>` : ""}</button>`; }).join("")}</div>` : ""}`;
}
function render(keepScroll) {
  if (pv.hidden) return;
  const sc = $("#pmain")?.scrollTop || 0, [leaf, sub] = SEC.split(":");
  pv.innerHTML = `<div id="phead">${nav()}</div><div id="pmain"><div class="printhead">${esc(projects()[0].name)} · ${esc(TITLES[leaf] || "")} · ${new Date().toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}</div>${V[leaf](sub)}${FAB[leaf] ? `<button class="fab noprint" data-act="fab" data-k="${FAB[leaf][0]}" data-d="${leaf === "plan" ? CAL.sel : ""}" aria-label="${FAB[leaf][1]}" title="${FAB[leaf][1]}">${I("plus", 28)}</button>` : ""}</div>`;
  if (keepScroll) $("#pmain").scrollTop = sc;
  const ch = $("#chat"); if (ch) ch.scrollTop = ch.scrollHeight;
}

// ---------- fenêtre d'ajout et de modification ----------
const FORMS = {
  event: [["title", "Titre", "text", 1], ["date", "Date", "date", 1], ["time", "Heure (vide = journée entière)", "time"], ["link", "Lien de réunion", "url"], ["notes", "Remarques", "area"]],
  task: [["title", "Tâche", "text", 1], ["date", "Échéance (facultatif)", "date"], ["prio", "Priorité", "sel:high=Haute|normal=Normale|low=Basse"], ["notes", "Remarques", "area"]],
  deadline: [["title", "Échéance", "text", 1], ["date", "Date", "date", 1], ["notes", "Remarques", "area"]],
  contact: [["first", "Prénom", "text", 1], ["last", "Nom", "text", 1], ["role", "Fonction", "text"], ["org", "Entreprise ou structure", "text"], ["email", "E-mail", "email"], ["phone", "Téléphone", "tel"], ["context", "Contexte de rencontre (résumé)", "area"], ["stage", "Étape du pipeline", "sel:=Hors pipeline|a-contacter=À contacter|contacte=Contacté|relance=À relancer|reponse=Réponse reçue|rdv=Rendez-vous|pilote=Pilote|partenaire=Partenaire|perdu=Perdu"], ["lastAction", "Dernière action", "text"], ["lastActionDate", "Date de la dernière action", "date"], ["nextAction", "Prochaine action prévue", "text"], ["nextActionDate", "Date de la prochaine action", "date"], ["notes", "Notes", "area"]],
  competitor: [["name", "Concurrent", "text", 1], ["url", "Site web", "url"], ["pricing", "Tarifs", "text"], ["note", "Positionnement, remarques", "area"]],
  cash: [["label", "Libellé", "text", 1], ["date", "Date", "date", 1], ["amount", "Montant (€)", "number", 1], ["sign", "Type", "sel:-1=Sortie|1=Entrée"], ["cat", "Catégorie", "text"]],
};
const FK = { event: ["calendar", "violet", "Rendez-vous"], task: ["checkc", "coral", "Tâche"], deadline: ["flag", "gold", "Échéance"], contact: ["user", "mint", "Interlocuteur"], competitor: ["eye", "blue", "Concurrent"], cash: ["dollar", "mint", "Mouvement"] };
const toForm = {
  event: d => ({ title: d.title, date: (d.start || "").slice(0, 10), time: (d.start || "").length > 10 ? d.start.slice(11, 16) : "", link: d.link, notes: d.notes }),
  task: d => ({ title: d.title, date: d.due, prio: d.prio || "normal", notes: d.notes }),
  deadline: d => ({ title: d.label, date: d.date, notes: d.notes }),
  contact: d => { const [f, l] = nameParts(d); return { ...d, first: f, last: l }; }, competitor: d => d,
  cash: d => ({ label: d.label, date: d.date, amount: Math.abs(d.amount), sign: d.amount < 0 ? "-1" : "1", cat: d.cat }),
};
const fromForm = {
  event: v => ({ title: v.title, start: v.time ? v.date + "T" + v.time : v.date, link: v.link, notes: v.notes }),
  task: v => ({ title: v.title, due: v.date || "", prio: v.prio, notes: v.notes }),
  deadline: v => ({ label: v.title, date: v.date, notes: v.notes }),
  contact: v => ({ name: (v.first + " " + v.last).trim(), first: v.first, last: v.last, org: v.org, role: v.role, email: v.email, phone: v.phone, context: v.context, lastAction: v.lastAction, lastActionDate: v.lastActionDate, nextAction: v.nextAction, nextActionDate: v.nextActionDate, notes: v.notes }),
  competitor: v => ({ name: v.name, url: v.url, pricing: v.pricing, note: v.note }),
  cash: v => ({ label: v.label, date: v.date, amount: Math.round(Math.abs(parseFloat(v.amount)) * (+v.sign || -1) * 100) / 100, cat: v.cat }),
};
const NEWD = { task: { done: false, from: "me" }, contact: { source: "manuel" } };
function openEditor(kind, id, dateDef, carry) {
  const it = id && items.find(i => i.id === id); kind = it ? it.kind : kind;
  const v0 = it ? toForm[kind](it.data) : { date: dateDef || (kind === "cash" ? today() : ""), sign: "-1", prio: "normal", time: kind === "event" ? PREF().defTime : "", ...(carry || {}) };
  const [ic, c, lab] = FK[kind], cats = [...new Set(of("cash").map(x => x.data.cat).filter(Boolean))];
  const fld = ([k, l, t, req]) => { const val = v0[k] ?? ""; if (t === "area") return `<label>${l}<textarea name="${k}" style="min-height:70px">${esc(val)}</textarea></label>`; if (t.startsWith("sel:")) return `<label>${l}<select name="${k}">${t.slice(4).split("|").map(o => { const [a, b] = o.split("="); return `<option value="${a}"${String(val) === a ? " selected" : ""}>${b}</option>`; }).join("")}</select></label>`; return `<label>${l}<input name="${k}" type="${t}"${req ? " required" : ""}${t === "number" ? ' step="0.01" min="0"' : ""}${k === "cat" ? ' list="pcats"' : ""} value="${esc(val)}"></label>`; };
  const w = document.createElement("div"); w.className = "pmodal";
  w.innerHTML = `<form style="--c:var(--${c})"><h3><span class="hi" style="width:36px;height:36px;border-radius:11px;display:grid;place-items:center;color:var(--${c});background:color-mix(in srgb,var(--${c}) 14%,transparent)">${I(ic, 19)}</span>${it ? "Modifier" : "Ajouter"} · ${lab}</h3>
  ${!it && ["event", "task", "deadline"].includes(kind) ? `<div class="seg">${["event", "task", "deadline"].map(k => `<button type="button" class="pb${kind === k ? " pri" : ""}" data-t="${k}">${FK[k][2]}</button>`).join("")}</div>` : ""}
  ${FORMS[kind].map(fld).join("")}<datalist id="pcats">${cats.map(x => `<option value="${esc(x)}">`).join("")}</datalist>
  <div class="bar" style="margin:0"><button class="pb pri">${I("check", 15)}Enregistrer</button><button type="button" class="pb" data-x="1">Annuler</button>${it ? `<span style="flex:1"></span><button type="button" class="pb no" data-del="1">${I("trash", 15)}Supprimer</button>` : ""}</div></form>`;
  document.body.appendChild(w);
  const f = w.querySelector("form"), close = () => { w.remove(); document.removeEventListener("keydown", kd); }, kd = e => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", kd); setTimeout(() => f.querySelector("input,textarea")?.focus(), 30);
  f.onclick = e => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.t) { const cur = Object.fromEntries(new FormData(f)); close(); openEditor(b.dataset.t, null, cur.date || dateDef, { title: cur.title, notes: cur.notes, date: cur.date }); } else if (b.dataset.x) close(); else if (b.dataset.del) { ask("Supprimer cet élément ?", () => { del(id); close(); render(true); }); } };
  w.onclick = e => { if (e.target === w) close(); };
  f.onsubmit = e => {
    e.preventDefault(); const v = Object.fromEntries(new FormData(f)), data = fromForm[kind](v);
    if (kind === "cash" && !isFinite(data.amount)) return;
    put(kind, { ...data, ...(it ? {} : { project: curProj(), ...(NEWD[kind] || {}) }) }, id);
    const dtv = v.date; if (dtv) { const d2 = new Date(dtv + "T12:00"); CAL.sel = dtv; CAL.y = d2.getFullYear(); CAL.m = d2.getMonth(); }
    close(); render(true); toast("Enregistré");
  };
}

const nameParts = d => { if (d.first || d.last) return [d.first || "", d.last || ""]; const t = String(d.name || "").trim().split(/\s+/); return [t[0] || "", t.slice(1).join(" ")]; };
const fullName = d => { const [f, l] = nameParts(d); return (f + " " + (l ? l.toUpperCase() : "")).trim(); };
function actFeed() {
  const now = Date.now(), ago = ts => { const m = Math.round((now - ts) / 60000); return m < 2 ? "à l'instant" : m < 90 ? "il y a " + m + " min" : m < 2880 ? "il y a " + Math.round(m / 60) + " h" : "il y a " + Math.round(m / 1440) + " j"; };
  const ev = [];
  items.filter(i => !i.deleted).forEach(i => { const d = i.data; let t = "", c = "violet", ic = "bolt", go = "";
    if (i.kind === "msg" && d.role === "agent") { t = "L'agent a répondu : " + String(d.text || "").slice(0, 90); ic = "chat"; go = "agent"; }
    else if (i.kind === "mail" && d.status === "draft") { t = "Mail préparé pour " + (d.name || d.org || "un destinataire") + " : à valider"; c = "warn"; ic = "mail"; go = "pros"; }
    else if (i.kind === "mail" && d.status === "sent") { t = "Mail " + (d.sentAt ? "envoyé" : "traité") + " : " + (d.name || d.org || d.subject || ""); c = "mint"; ic = "send"; go = "pros"; }
    else if (i.kind === "doc" && d.type === "post" && (d.status || "brouillon") === "brouillon") { t = "Publication préparée : " + (d.title || ""); c = "warn"; ic = "edit"; go = "com"; }
    else if (i.kind === "task" && d.delegated && d.agentStatus === "done") { t = "Tâche traitée par l'agent : " + d.title; c = "mint"; ic = "check"; go = "agent"; }
    else if (i.kind === "task" && d.from === "agent" && !d.done) { t = "Tâche proposée : " + d.title; ic = "flag"; go = "today"; }
    else if (i.kind === "contact" && (d.source === "agent" || d.stage === "relance")) { t = (d.stage === "relance" ? "À relancer : " : "Nouveau prospect : ") + (d.name || ""); c = "blue"; ic = "user"; go = "pipe"; }
    if (t) ev.push({ ts: i.ts, t, c, ic, go }); });
  ev.sort((a, b) => b.ts - a.ts);
  const top = ev.slice(0, 5);
  return `<div class="pc" style="margin-bottom:14px"><h3>${I("bolt", 16)}Activité de l'agent</h3>${top.length ? top.map(e => `<div class="row" ${e.go ? `data-go="${e.go}" style="cursor:pointer"` : ""}><span class="dot" style="--c:var(--${e.c})"></span><div class="t"><b>${esc(e.t)}</b></div><span class="m">${ago(e.ts)}</span></div>`).join("") : '<p class="m">Aucune activité pour le moment. L\'agent travaille à chaque passage horaire.</p>'}</div>`;
}

const PG = {}; let PGALL = false;
function paged(key, arr, fn, step = 8) {
  const n = PGALL ? arr.length : (PG[key] || step), html = arr.slice(0, n).map(fn).join("");
  if (arr.length > n) return html + `<div class="more noprint"><button class="pb sm" data-act="more" data-k="${key}" data-step="${step}">Afficher ${Math.min(step, arr.length - n)} de plus (${arr.length - n} restants)</button></div>`;
  return html + (n > step && arr.length > step && !PGALL ? `<div class="more noprint"><button class="pb sm" data-act="less" data-k="${key}">Réduire la liste</button></div>` : "");
}
function ask(msg, yes, label = "Confirmer") {
  const w = document.createElement("div"); w.className = "pmodal";
  w.innerHTML = `<div class="fiche" role="alertdialog" aria-label="Confirmation" style="max-width:440px"><div style="padding:22px;display:grid;gap:16px"><p style="font-weight:700;font-size:16px;line-height:1.4">${esc(msg)}</p><div class="bar"><button class="pb" data-r="0">Annuler</button><button class="pb pri" data-r="1">${esc(label)}</button></div></div></div>`;
  document.body.appendChild(w);
  const close = () => { w.remove(); document.removeEventListener("keydown", kd); }, kd = e => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", kd);
  w.onclick = e => { if (e.target === w) return close(); const r = e.target.closest("[data-r]")?.dataset.r; if (r === "1") { close(); yes(); } else if (r === "0") close(); };
  w.querySelector('[data-r="1"]').focus();
}

const AST = { queued: ["Confiée", "gold"], doing: ["En cours", "violet"], done: ["Terminée", "mint"] };
function delegateTask(id) {
  const t = items.find(i => i.id === id); if (!t) return;
  put("task", { delegated: true, agentStatus: "queued", delegatedAt: new Date().toISOString() }, id);
  const it = put("msg", { role: "user", text: "Tâche déléguée (id " + id + ") : " + t.data.title + (t.data.due ? ", pour le " + t.data.due : "") + (t.data.notes ? ". Notes : " + t.data.notes : "") + ". Traite-la si tu peux avec les données du Hub, puis mets à jour la tâche avec update_item {agentStatus:'done', agentNote:'résumé de ce que tu as fait'}. Si elle exige le web ou la boîte mail, utilise queue_for_background_agent et mets agentStatus:'doing'. Ne marque jamais un mail comme validé.", status: "pending", taskId: id, project: t.data.project });
  toast("Confiée à l'agent"); render(true); askNow(it);
}
function taskLinks(t) {
  const txt = nrm([t.data.title, t.data.notes].join(" ")), out = [], seen = new Set();
  const add = i => { const k = i.kind + ":" + nrm(i.data.name || i.data.title || i.data.label || i.data.subject); if (!seen.has(k)) { seen.add(k); out.push(i); } };
  (t.data.refs || []).forEach(r => { const i = items.find(x => x.id === r && !x.deleted); if (i) add(i); });
  for (const i of items) {
    if (i.deleted || i.id === t.id || !inProj(i)) continue;
    if (i.kind === "contact") { const [fn, ln] = nameParts(i.data), k = nrm(ln || fn), o = nrm(i.data.org); if ((k.length > 3 && txt.includes(k)) || (o.length > 5 && txt.includes(o))) add(i); }
    else if (i.kind === "mail") { const k = nrm(i.data.name), o = nrm(i.data.org); if ((k.length > 4 && txt.includes(k)) || (o.length > 5 && txt.includes(o))) add(i); }
    else if (["event", "deadline"].includes(i.kind)) { const k = nrm(i.data.title || i.data.label); const w = k.split(/\W+/).filter(x => x.length > 5); if (w.length && w.filter(x => txt.includes(x)).length >= 2) add(i); }
  }
  return out.slice(0, 8);
}
function openTask(id) {
  const t = items.find(i => i.id === id); if (!t) return;
  const d = t.data, links = taskLinks(t), st = d.delegated ? (d.agentStatus || "queued") : null;
  const dm = items.filter(i => !i.deleted && i.kind === "msg" && i.data.taskId === id).sort((a, b) => a.ts - b.ts)[0];
  const reply = dm ? items.filter(i => !i.deleted && i.kind === "msg" && i.data.role === "agent" && i.ts > dm.ts).sort((a, b) => a.ts - b.ts)[0] : null;
  const KL = { contact: ["Interlocuteur", "user"], mail: ["Mail", "mail"], event: ["Rendez-vous", "calendar"], deadline: ["Échéance", "flag"] };
  const step = (k, label, on) => `<li class="${on ? "on" : ""}"><span></span>${label}</li>`;
  const ag = agentCfg(), live = ag.instant !== "off" && !!(CFG.sb && SESSION) && INSTANT?.hasKey === true;
  const w = document.createElement("div"); w.className = "pmodal";
  w.innerHTML = `<div class="fiche" style="--c:var(--${d.done ? "mint" : d.due ? urg(d.due) : "violet"})" role="dialog" aria-label="Fiche de la tâche">
  <header><span class="av2 big">${I("checkc", 22)}</span><div class="fh"><h3>${esc(d.title)}</h3><div class="tags">${dueTag(d.due, d.done)}${d.prio && d.prio !== "normal" ? tg(PRIO[d.prio][0], PRIO[d.prio][1], "flag") : ""}${d.from === "agent" ? tg("proposée par l'agent", "violet", "bolt") : tg("créée par vous", "muted", "user")}${st ? tg(AST[st][0], AST[st][1], "send") : ""}${d.done ? tg("faite", "mint", "check") : ""}</div></div>
  <div class="fx noprint">${ib("print", "t-print", id, "Imprimer")}${ib("edit", "t-edit", id, "Modifier")}${ib("x", "t-close", id, "Fermer")}</div></header>
  <div class="fgrid">
   <section class="wide"><h4>${I("doc", 14)}Ce qu'il y a à faire</h4><p>${esc(d.notes || "Aucune précision enregistrée. Utilisez Modifier pour ajouter le contexte : pourquoi, pour qui, ce qui est attendu.")}</p></section>
   ${d.src ? `<section class="wide"><h4>${I("mail", 14)}Source de l'information</h4><div class="tags">${srcChip(d.src)}</div></section>` : ""}
   <section class="wide"><h4>${I("link", 14)}Éléments concernés (${links.length})</h4>${links.length ? links.map(r => `<div class="row"><span class="dot" style="--c:var(--violet)"></span><div class="t"><b>${esc(r.data.title || r.data.label || r.data.subject || fullName(r.data) || r.data.name)}</b><span class="m">${KL[r.kind][0]}${r.data.org ? " · " + esc(r.data.org) : ""}${r.data.date ? " · " + fmtD(r.data.date) : ""}${r.data.start ? " · " + fmtD(r.data.start) : ""}${r.data.status === "draft" ? " · à valider" : ""}</span></div><button class="pb sm" data-f="open" data-k="${r.kind}" data-i="${r.id}">Ouvrir</button></div>`).join("") : '<p class="m">Aucun élément repéré automatiquement (interlocuteur, mail, rendez-vous ou échéance cités dans la tâche).</p>'}</section>
   <section class="wide"><h4>${I("send", 14)}Délégation à l'agent</h4>
   ${st ? `<ol class="tl">${step("q", "Confiée à l'agent", true)}${step("d", "En cours de traitement", st === "doing" || st === "done")}${step("f", "Terminée", st === "done")}</ol>
     ${d.agentNote ? `<p><b>Résultat de l'agent :</b> ${esc(d.agentNote)}</p>` : reply ? `<p><b>Réponse de l'agent :</b> ${esc(reply.data.text)}</p>` : `<p class="m">Pas encore de retour. ${live ? "L'agent instantané traite les demandes en quelques secondes ; les recherches web et mails attendent son passage horaire (minute " + esc(String(ag.passMin)) + ")." : "Prochain passage de l'agent : minute " + esc(String(ag.passMin)) + " de chaque heure."}</p>`}
     <p class="m">Suivi : ici, et dans l'onglet Agent, rubrique Délégations.</p>
     <div class="bar noprint"><button class="pb" data-f="undel">${I("undo" in ICONS ? "undo" : "x", 15)}Reprendre la main</button><button class="pb" data-f="chat">${I("chat", 15)}Voir la conversation</button></div>`
   : `<p>Si vous déléguez, voici ce qui se passe :</p><ol class="how"><li>La tâche passe en « Confiée » et l'agent reçoit son titre, son échéance et ses notes.</li><li>${live ? "L'agent instantané la traite tout de suite avec les données du Hub : brouillon de mail, échéance, résumé, fiche interlocuteur." : "L'agent la traite à son prochain passage (minute " + esc(String(ag.passMin)) + " de chaque heure)."} Ce qui demande le web ou vos mails est confié à l'agent de fond.</li><li>Les mails sont toujours des brouillons à valider dans Prospection : rien ne part sans votre validation.</li><li>Le résultat s'affiche ici et dans Agent, Délégations. Vous pouvez reprendre la main à tout moment.</li></ol>
     ${d.done ? "" : `<div class="bar noprint"><button class="pb pri" data-f="del">${I("send", 15)}Déléguer à l'agent</button></div>`}`}</section>
  </div>
  <div class="bar noprint" style="padding:0 18px 16px">${d.done ? `<button class="pb" data-f="reopen">Rouvrir la tâche</button>` : `<button class="pb ok" data-f="done">${I("check", 15)}Marquer comme faite</button>`}</div></div>`;
  document.body.appendChild(w);
  const close = () => { w.remove(); document.removeEventListener("keydown", kd); }, kd = e => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", kd);
  w.onclick = e => {
    if (e.target === w) return close();
    const a = e.target.closest("[data-act]")?.dataset.act, b = e.target.closest("[data-f]"), f = b?.dataset.f;
    if (a === "t-close") close(); else if (a === "t-print") window.print(); else if (a === "t-edit") { close(); openEditor(null, id); }
    else if (f === "open") { const k = b.dataset.k, i = b.dataset.i; close(); if (k === "contact") openFiche(i); else openEditor(null, i); }
    else if (f === "del") { close(); delegateTask(id); }
    else if (f === "undel") { put("task", { delegated: false, agentStatus: "", agentNote: "" }, id); close(); render(true); toast("Vous avez repris la main"); }
    else if (f === "chat") { close(); goSec("agent"); render(true); }
    else if (f === "done") { put("task", { done: true }, id); close(); render(true); toast("Tâche faite"); }
    else if (f === "reopen") { put("task", { done: false }, id); close(); render(true); }
  };
}

function openFiche(id) {
  const c = items.find(i => i.id === id); if (!c) return;
  const d = c.data, [fn, ln] = nameParts(d), g = ctGroup(c), col = CT_COL[g], nm = fullName(d), key = nrm(ln || fn);
  const related = items.filter(i => !i.deleted && i.id !== id && ["task", "event", "deadline", "mail"].includes(i.kind) && key.length > 2 && nrm([i.data.title, i.data.label, i.data.notes, i.data.name, i.data.subject, i.data.to].join(" ")).includes(key)).slice(0, 6);
  const dtag = (dt, cl) => dt ? tg(fmtD(dt) + " · " + rel(dt), cl ? cl(dt) : "muted", "calendar") : "";
  const kv = (l, v) => v ? `<div class="kv"><span>${l}</span><b>${v}</b></div>` : "";
  const w = document.createElement("div"); w.className = "pmodal";
  w.innerHTML = `<div class="fiche" style="--c:var(--${col})" role="dialog" aria-label="Fiche de ${esc(nm)}">
  <header><span class="av2 big" style="--c:var(--${col})">${esc(initials(d.name))}</span><div class="fh"><h3>${esc(fn)} <b>${esc(ln.toUpperCase())}</b></h3><div class="m">${esc(d.role || "Fonction non renseignée")}${d.org ? " · " + esc(d.org) : ""}</div><div class="tags">${tg(CT_GROUPS[g], col)}${d.org ? tg(d.org, "muted", "brief") : ""}${d.source ? tg(d.source.replace(/\s*\(.*\)/, ""), "muted", "link") : ""}</div></div>
  <div class="fx noprint">${ib("print", "f-print", id, "Imprimer la fiche")}${ib("edit", "f-edit", id, "Modifier")}${ib("x", "f-close", id, "Fermer")}</div></header>
  <div class="fq noprint">${d.email ? `<a class="pb pri" href="mailto:${esc(d.email)}?subject=${encodeURIComponent("CareWay : ")}">${I("mail", 15)}Écrire</a>` : `<span class="pb" style="opacity:.55" title="Ajoutez une adresse e-mail">${I("mail", 15)}Pas d'e-mail</span>`}${d.phone ? `<a class="pb" href="tel:${esc(d.phone)}">${I("link", 15)}Appeler</a>` : ""}<button class="pb" data-f="draft">${I("edit", 15)}Rédiger via la prospection</button><button class="pb" data-f="agent">${I("bolt", 15)}Demander un mail à l'agent</button><button class="pb" data-f="rdv">${I("calendar", 15)}Planifier un RDV</button><button class="pb" data-f="task">${I("checkc", 15)}Tâche de relance</button><button class="pb" data-f="copy">${I("copy", 15)}Copier</button></div>
  <div class="fgrid">
   <section><h4>${I("user", 14)}Coordonnées</h4>${kv("Prénom", esc(fn))}${kv("Nom", esc(ln))}${kv("Fonction", esc(d.role))}${kv("Entreprise", esc(d.org))}${kv("E-mail", d.email ? `<a href="mailto:${esc(d.email)}">${esc(d.email)}</a>` : "")}${kv("Téléphone", d.phone ? `<a href="tel:${esc(d.phone)}">${esc(d.phone)}</a>` : "")}${!d.email && !d.phone ? '<div class="m">Aucune coordonnée enregistrée. Utilisez Modifier pour les ajouter.</div>' : ""}</section>
   <section><h4>${I("chat", 14)}Contexte de rencontre</h4><p>${esc(d.context || d.notes || "À renseigner : où, quand et pourquoi vous vous êtes rencontrés, ce qui a été dit.")}</p></section>
   <section><h4>${I("clock", 14)}Dernière action</h4>${d.lastAction ? `<p><b>${esc(d.lastAction)}</b></p><div class="tags">${dtag(d.lastActionDate)}</div>` : '<p class="m">Aucune action enregistrée.</p>'}</section>
   <section style="--c:var(--${d.nextAction ? (d.nextActionDate ? urg(d.nextActionDate) : "violet") : "muted"})"><h4>${I("flag", 14)}Prochaine action</h4>${d.nextAction ? `<p><b>${esc(d.nextAction)}</b></p><div class="tags">${d.nextActionDate ? dtag(d.nextActionDate, urg) : tg("date à fixer", "violet", "clock")}</div>` : '<p class="m">Aucune action prévue.</p>'}</section>
   ${d.notes && d.context ? `<section class="wide"><h4>${I("doc", 14)}Notes</h4><p>${esc(d.notes)}</p></section>` : ""}
   ${(d.sources || []).length || (d.history || []).length ? `<section class="wide"><h4>${I("mail", 14)}Sources et historique des échanges</h4>${(d.history || []).map(h => `<p class="m"><b>${fmtD(h.date)}</b> : ${esc(h.text)}</p>`).join("")}<div class="tags">${(d.sources || []).map(srcChip).join("")}</div></section>` : ""}
   ${related.length ? `<section class="wide"><h4>${I("link", 14)}Éléments liés</h4>${related.map(r => `<div class="row"><span class="dot" style="--c:var(--${{ task: "coral", event: "violet", deadline: "gold", mail: "gold" }[r.kind]})"></span><div class="t"><b>${esc(r.data.title || r.data.label || r.data.subject || r.data.name)}</b><span class="m">${{ task: "Tâche", event: "Rendez-vous", deadline: "Échéance", mail: "Mail" }[r.kind]}</span></div></div>`).join("")}</section>` : ""}
  </div></div>`;
  document.body.appendChild(w);
  const close = () => { w.remove(); document.removeEventListener("keydown", kd); }, kd = e => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", kd);
  w.onclick = e => {
    if (e.target === w) return close();
    const a = e.target.closest("[data-act]")?.dataset.act, f = e.target.closest("[data-f]")?.dataset.f;
    if (a === "f-close") close();
    else if (a === "f-edit") { close(); openEditor("contact", id); }
    else if (a === "f-print") { document.body.classList.add("pm"); const done = () => { document.body.classList.remove("pm"); window.removeEventListener("afterprint", done); }; window.addEventListener("afterprint", done); window.print(); }
    else if (f === "copy") { navigator.clipboard?.writeText([nm, d.role, d.org, d.email, d.phone, "Contexte : " + (d.context || d.notes || ""), "Dernière action : " + (d.lastAction || "") + " " + (d.lastActionDate || ""), "Prochaine action : " + (d.nextAction || "") + " " + (d.nextActionDate || "")].filter(Boolean).join("\n")); toast("Fiche copiée"); }
    else if (f === "agent") { const it = put("msg", { role: "user", text: "Prépare un mail pour " + nm + (d.org ? " (" + d.org + ")" : "") + (d.nextAction ? ". Contexte : " + d.nextAction : ""), status: "pending", project: curProj() }); toast("Demande envoyée à l'agent"); askNow(it); }
    else if (f === "draft") { const m = put("mail", { name: nm, org: d.org || "", to: d.email || "", subject: "", body: "", status: "draft", project: curProj() }); close(); render(true); mailModal(m.id); }
    else if (f === "rdv") { close(); openEditor("event", null, today(), { title: "RDV " + nm }); }
    else if (f === "task") { close(); openEditor("task", null, "", { title: "Relancer " + nm }); }
  };
}
const hasHoles = id => /\[[^\]]{2,}\]/.test((items.find(i => i.id === id)?.data.body || "") + (items.find(i => i.id === id)?.data.subject || ""));
function mailModal(id) {
  const m = items.find(i => i.id === id); if (!m) return;
  const w = document.createElement("div"); w.className = "pmodal";
  w.innerHTML = `<form style="--c:var(--gold)"><h3><span class="hi" style="width:36px;height:36px;border-radius:11px;display:grid;place-items:center;color:var(--gold);background:color-mix(in srgb,var(--gold) 14%,transparent)">${I("mail", 19)}</span>Mail pour ${esc(m.data.name || m.data.to)}</h3><label>À<input name="to" value="${esc(m.data.to || "")}"></label><label>Objet<input name="subject" value="${esc(m.data.subject || "")}"></label><label>Message<textarea name="body" style="min-height:240px">${esc(m.data.body || "")}</textarea></label>${m.data.why ? `<div class="m">${I("target", 13)} Pourquoi cette cible : ${esc(m.data.why)}</div>` : ""}<div class="bar" style="margin:0"><button class="pb ok" data-s="approved">${I("check", 15)}Valider</button><button class="pb" data-s="draft">Enregistrer</button><button class="pb no" type="button" data-s="rejected">${I("x", 15)}Refuser</button><button class="pb" type="button" data-s="x">Fermer</button></div></form>`;
  document.body.appendChild(w);
  const f = w.querySelector("form");
  f.onclick = e => { const b = e.target.closest("button[data-s]"); if (!b) return; e.preventDefault(); const s = b.dataset.s; if (s === "approved" && /\[[^\]]{2,}\]/.test(f.body.value + f.subject.value)) { toast("Complétez d'abord les champs entre crochets, puis validez."); return; } if (s !== "x") { const fd = new FormData(f); put("mail", { to: fd.get("to"), subject: fd.get("subject"), body: fd.get("body"), status: s }, id); } w.remove(); render(true); };
  w.onclick = e => { if (e.target === w) w.remove(); };
}
function dl(name, type, text) { const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([text], { type })), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }

// ---------- événements ----------
pv.addEventListener("submit", e => {
  const f = e.target.closest("form[data-form]"); if (!f) return; e.preventDefault();
  const fd = Object.fromEntries(new FormData(f)), k = f.dataset.form, proj = curProj();
  if (k === "qtask") put("task", { title: fd.title, due: fd.due, project: proj, done: false, from: "me" });
  else if (k === "msg") { const it = put("msg", { role: "user", text: fd.text, status: "pending", project: proj }); render(true); askNow(it); return; }
  else if (k === "sb") { CFG.sb = { url: fd.url.trim(), anon: fd.anon.trim() }; saveCfg(); syncMsg = "Connexion…"; render(true); sbLogin(fd.email, fd.pass).then(sbPull).then(() => render(true)).catch(err => { syncMsg = err.message; render(true); }); return; }
  render(true);
});
function setPref(k, v) { if (k === "theme") { THEME = v; lsSet("rph.theme", THEME); applyTheme(); } else { CFG.prefs = { ...(CFG.prefs || {}), [k]: v }; saveCfg(); if (k === "calView") CAL.view = v; applyPrefs(); } toast("Enregistré"); render(true); }
pv.addEventListener("click", e => {
  if (e.target.closest("[data-noact]")) return;
  const s = e.target.closest("[data-sec]"); if (s) { SEC = s.dataset.sec; LAST[tabOf(SEC).id] = SEC; render(); const m = $("#pmain"); if (m) m.scrollTop = 0; return; }
  const g = e.target.closest("[data-go]"); if (g) { goSec(g.dataset.go); render(); return; }
  const b = e.target.closest("[data-act]"); if (!b || b.tagName === "INPUT" && b.type === "file") return;
  const a = b.dataset.act, id = b.dataset.id;
  if (a === "tdone") put("task", { done: b.checked, doneAt: b.checked ? new Date().toISOString() : null }, id);
  else if (a === "rm") { ask("Supprimer cet élément ?", () => del(id)); return; }
  else if (a === "more") { PG[b.dataset.k] = (PG[b.dataset.k] || +b.dataset.step) + +b.dataset.step; render(true); return; }
  else if (a === "less") { delete PG[b.dataset.k]; render(true); return; }
  else if (a === "pcopy") { const x = items.find(i => i.id === id)?.data; if (x) { navigator.clipboard?.writeText(x.text || "").then(() => toast("Texte copié"), () => toast("Copie impossible")); } return; }
  else if (a === "pstat") { put("doc", { status: b.dataset.v }, id); }
  else if (a === "ofiche") { openFiche(id); return; }
  else if (a === "stgp" || a === "stgn") { const c = items.find(i => i.id === id), i = stageIdx(c) + (a === "stgn" ? 1 : -1); if (STAGES[i]) put("contact", { stage: STAGES[i][0] }, id); }
  else if (a === "relancer") { const c = items.find(i => i.id === id), d = c.data; const it = put("msg", { role: "user", text: "Prépare une relance courte pour " + fullName(d) + (d.org ? " (" + d.org + ")" : "") + ", sans nouvelle depuis " + lateDays(c) + " jours. Dernier échange : " + (d.lastAction || "non renseigné") + ". Utilise mon style, propose un créneau précis, crée un brouillon à valider.", status: "pending", project: d.project }); put("contact", { stage: "relance" }, id); toast("Relance demandée à l'agent"); render(true); askNow(it); return; }
  else if (a === "delegate") { delegateTask(id); return; }
  else if (a === "otask") { openTask(id); return; }
  else if (a === "edit") { openEditor(null, id); return; }
  else if (a === "fiche") { openFiche(id); return; }
  else if (a === "fab") { openEditor(b.dataset.k, null, b.dataset.d); return; }
  else if (a === "tfset") { UI.tf = b.dataset.v; goSec("today"); }
  else if (a === "mfilter") MAIL_FILTER = b.dataset.v;
  else if (a === "msel") { const ids = of("mail").filter(inProj).filter(m => MAIL_FILTER === "all" || m.data.status === MAIL_FILTER).map(m => m.id); MAIL_SEL = MAIL_SEL.size === ids.length ? new Set() : new Set(ids); }
  else if (a === "msel1") { b.checked ? MAIL_SEL.add(id) : MAIL_SEL.delete(id); }
  else if (a === "mbulk") { if (!MAIL_SEL.size) return; if (b.dataset.v === "approved" && [...MAIL_SEL].some(hasHoles)) { toast("Complétez d'abord les champs entre crochets, puis validez."); return; } MAIL_SEL.forEach(i => put("mail", { status: b.dataset.v }, i)); MAIL_SEL = new Set(); toast("Mis à jour"); }
  else if (a === "usedeck") { newDeck(id); return; }
  else if (a === "gomodels") { goSec("sup:models"); }
  else if (a === "askdeck") { const t = TEMPLATES.find(x => x.id === id); const it = put("msg", { role: "user", text: "Prépare un support de présentation" + (t ? " à partir du modèle « " + t.name + " »" : "") + ". Public : [à préciser]. Objectif : [à préciser].", status: "pending", project: curProj() }); goSec("agent"); render(true); toast("Précisez le public et l'objectif dans le message, puis envoyez"); const inp = document.querySelector("form[data-form=msg] input[name=text]"); if (inp) { inp.value = it.data.text; inp.focus(); } return; }
  else if (a === "deckopen") { DECK.id = id; DECK.i = 0; }
  else if (a === "deckback") { DECK.id = null; }
  else if (a === "deckclone") { const d = items.find(x => x.id === id); put("doc", { ...JSON.parse(JSON.stringify(d.data)), title: d.data.title + " (copie)", status: "brouillon" }); toast("Support dupliqué"); }
  else if (a === "decksel") { DECK.i = +b.dataset.i; }
  else if (a === "deckprev") { DECK.i = Math.max(0, DECK.i - 1); }
  else if (a === "decknext") { const d = items.find(x => x.id === DECK.id); DECK.i = Math.min(d.data.slides.length - 1, DECK.i + 1); }
  else if (a === "deckedit") { slideEditor(DECK.id, DECK.i); return; }
  else if (a === "deckadd") { const d = items.find(x => x.id === DECK.id), sls = [...d.data.slides]; sls.splice(DECK.i + 1, 0, { layout: "statement", title: "Nouveau titre", text: "Votre message clé en une phrase." }); put("doc", { slides: sls }, d.id); DECK.i++; slideEditor(DECK.id, DECK.i); render(true); return; }
  else if (a === "deckdup") { const d = items.find(x => x.id === DECK.id), sls = [...d.data.slides]; sls.splice(DECK.i + 1, 0, JSON.parse(JSON.stringify(sls[DECK.i]))); put("doc", { slides: sls }, d.id); DECK.i++; }
  else if (a === "deckup") { const d = items.find(x => x.id === DECK.id), sls = [...d.data.slides]; if (DECK.i > 0) { [sls[DECK.i - 1], sls[DECK.i]] = [sls[DECK.i], sls[DECK.i - 1]]; DECK.i--; put("doc", { slides: sls }, d.id); } }
  else if (a === "deckdel") { const d = items.find(x => x.id === DECK.id); if (d.data.slides.length > 1) { ask("Supprimer cette diapositive ?", () => { const sls = d.data.slides.filter((_, k) => k !== DECK.i); DECK.i = Math.max(0, DECK.i - 1); put("doc", { slides: sls }, d.id); render(true); }); return; } }
  else if (a === "deckpresent") { presentDeck(DECK.id, DECK.i); return; }
  else if (a === "deckprint") { printDeck(DECK.id); return; }
  else if (a === "usetpl") { const t = items.find(i => i.id === id); const m = put("mail", { name: "", org: "", to: "", subject: t.data.subject, body: t.data.body, status: "draft", project: curProj(), campaign: "modèle : " + t.data.title }); SEC = "pros"; goSec("pros"); render(true); mailModal(m.id); return; }
  else if (a === "src") { e.preventDefault(); goSec("strat:sources"); render(true); setTimeout(() => { const el = document.getElementById("src-" + b.dataset.id); if (el) { el.scrollIntoView({ block: "center" }); el.classList.add("flash"); setTimeout(() => el.classList.remove("flash"), 2200); } }, 50); return; }
  else if (a === "simsc") { CFG.plan = { ...(CFG.plan || {}), ...SIM_PRE[b.dataset.v], sc: b.dataset.v }; saveCfg(); }
  else if (a === "mset") { if (b.dataset.v === "approved" && hasHoles(id)) { toast("Complétez d'abord les champs entre crochets, puis validez."); return; } put("mail", { status: b.dataset.v }, id); }
  else if (a === "medit") { mailModal(id); return; }
  else if (a === "mcsv") { const q = v => '"' + String(v ?? "").replace(/"/g, '""') + '"'; dl("prospection.csv", "text/csv", "﻿" + ["nom,organisation,email,objet,statut,message", ...of("mail").filter(inProj).map(m => [m.data.name, m.data.org, m.data.to, m.data.subject, m.data.status, m.data.body].map(q).join(","))].join("\n")); return; }
  else if (a === "cashcsv") { const q = v => '"' + String(v ?? "").replace(/"/g, '""') + '"'; dl("tresorerie.csv", "text/csv", "﻿" + ["date,libelle,montant,categorie", ...of("cash").filter(inProj).sort((x, y) => x.data.date.localeCompare(y.data.date)).map(c => [c.data.date, c.data.label, c.data.amount, c.data.cat].map(q).join(","))].join("\n")); return; }
  else if (a === "print") { window.print(); return; }
  else if (a === "export") { dl("hub-pro.json", "application/json", JSON.stringify(items, null, 1)); return; }
  else if (a === "copy") { navigator.clipboard?.writeText(items.find(i => i.id === id)?.data.body || ""); toast("Copié"); return; }
  else if (a === "quick") { const it = put("msg", { role: "user", text: b.dataset.v, status: "pending", project: curProj() }); render(true); askNow(it); return; }
  else if (a === "pingagent") { toast("Test en cours…"); pingAgent().then(() => toast(INSTANT?.hasKey ? "Réponse instantanée active" : "Clé API absente")); return; }
  else if (a === "syncnow") { sbPull().then(() => render(true)); return; }
  else if (a === "logout") { SESSION = null; lsSet("rph.pro.session", ""); syncMsg = ""; }
  else if (a === "wipe") { ask("Effacer les données de cet appareil ?", () => { items = []; saveLocal(); toast("Appareil vidé"); render(true); }); return; }
  else if (a === "setgo") { document.getElementById(b.dataset.v)?.scrollIntoView({ behavior: "smooth", block: "start" }); return; }
  else if (a === "setp") { setPref(b.dataset.k, b.dataset.v); return; }
  else if (a === "agp") { saveAgent({ [b.dataset.k]: b.dataset.v }); toast("Enregistré"); }
  else if (a === "ctg") CT.g = b.dataset.v;
  else if (a === "cal-sel") { CAL.sel = b.dataset.d; const d = new Date(b.dataset.d + "T12:00"); if (d.getMonth() !== CAL.m) { CAL.y = d.getFullYear(); CAL.m = d.getMonth(); } }
  else if (a === "cal-prev" || a === "cal-next") { const d = new Date(CAL.y, CAL.m + (a === "cal-next" ? 1 : -1), 1); CAL.y = d.getFullYear(); CAL.m = d.getMonth(); }
  else if (a === "cal-today") { const n = new Date(); CAL.y = n.getFullYear(); CAL.m = n.getMonth(); CAL.sel = today(); }
  else if (a === "cal-view") CAL.view = b.dataset.v;
  else return;
  render(true);
});
pv.addEventListener("change", e => {
  const t = e.target, d = t.dataset || {};
  if (t.id === "pproj") { CFG.project = t.value; saveCfg(); render(); }
  else if (d.sort) { UI[d.sort] = t.value; render(true); }
  else if (d.deck) { put("doc", { [d.deck]: t.value }, DECK.id); render(true); }
  else if (d.act === "dtoggle") { UI.dt = t.checked; render(true); }
  else if (d.act === "tdone") { put("task", { done: t.checked, doneAt: t.checked ? new Date().toISOString() : null }, d.id); render(true); }
  else if (d.act === "msel1") { t.checked ? MAIL_SEL.add(d.id) : MAIL_SEL.delete(d.id); render(true); }
  else if (d.plan) { const p = simP(), i = d.i; const v = parseFloat(t.value) || 0; CFG.plan = { ...(CFG.plan || {}), sc: "perso" }; if (i === undefined) CFG.plan[d.plan] = v; else { const arr = [...p[d.plan]]; arr[+i] = v; CFG.plan[d.plan] = arr; } saveCfg(); render(true); }
  else if (d.set) setPref(d.set, t.type === "checkbox" ? t.checked : t.value);
  else if (d.ag) { saveAgent({ [d.ag]: t.type === "checkbox" ? (t.checked ? "on" : "off") : t.value }); toast("Enregistré"); render(true); }
  else if (d.agseg) { const cur = new Set(agentCfg().segments); t.checked ? cur.add(d.agseg) : cur.delete(d.agseg); saveAgent({ segments: [...cur] }); toast("Enregistré"); }
  else if (d.act === "import") { const f = t.files[0]; if (!f) return; f.text().then(x => { try { const arr = JSON.parse(x), m = new Map(items.map(i => [i.id, i])); arr.filter(i => i?.id && KINDS.includes(i.kind)).forEach(i => { const c = m.get(i.id); if (!c || c.ts < i.ts) m.set(i.id, i); }); items = [...m.values()]; saveLocal(); toast("Importé"); render(); } catch { toast("Fichier invalide"); } }); }
  else if (d.act === "cashimport") { const f = t.files[0]; if (!f) return; f.text().then(x => { const r = parseCash(x); if (!r.rows.length) { toast("Aucune ligne reconnue. Colonnes attendues : date, libellé, montant (ou entrée / sortie), catégorie."); return; } ask(r.rows.length + " mouvement(s) à importer" + (r.skipped ? " (" + r.skipped + " ligne(s) ignorée(s))" : "") + ". Continuer ?", () => { r.rows.forEach(y => put("cash", { ...y, project: curProj() })); render(true); }, "Importer"); }); }
});
pv.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.classList?.contains("ctr")) openFiche(e.target.dataset.id); });
window.addEventListener("beforeprint", () => { if (!$("#pv").hidden) { PGALL = true; render(true); } });
window.addEventListener("afterprint", () => { if (PGALL) { PGALL = false; render(true); } });
pv.addEventListener("input", e => { if (e.target.id === "ctq") { CT.q = e.target.value; const l = $("#ctlist"); if (l) l.innerHTML = ctList(); } });

// synchro périodique + ouverture directe
if (CFG.sb && SESSION) { pingAgent(); sbPull().then(() => render(true)).catch(() => {}); setInterval(() => { if (!document.hidden) sbPull().then(() => render(true)).catch(() => {}); }, 60000); }
if (location.hash === "#pro") showView("pro");
})();
