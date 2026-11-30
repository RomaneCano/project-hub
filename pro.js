// Espace « Pro » du Hub : tâches, planning, prospection, contacts, stratégie, veille, échéances, trésorerie, agent.
// Stockage local par défaut (aucune donnée dans le dépôt) ; synchronisation Supabase facultative (table pro_items, voir pro/schema.sql).
(() => {
const KINDS = ["task", "event", "contact", "mail", "strategy", "deadline", "msg", "competitor", "doc", "cash"];
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const today = () => new Date().toISOString().slice(0, 10);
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
  else { it = { id: uid(), kind, data, ts: Date.now() }; items.push(it); }
  saveLocal(); if (CFG.sb && SESSION) { pushQ.push(it); clearTimeout(pushT); pushT = setTimeout(() => { const q = pushQ; pushQ = []; sbPush(q).then(() => render(true)); }, 600); }
  return it;
}
const del = id => { const it = items.find(i => i.id === id); if (it) { it.deleted = true; it.ts = Date.now(); saveLocal(); if (CFG.sb && SESSION) { pushQ.push(it); clearTimeout(pushT); pushT = setTimeout(() => { const q = pushQ; pushQ = []; sbPush(q); }, 600); } } };

// ---------- interface ----------
const SECTIONS = [["today", "Aujourd'hui"], ["plan", "Planning"], ["pros", "Prospection"], ["contacts", "Interlocuteurs"], ["strat", "Stratégie"], ["veille", "Veille"], ["dead", "Échéances"], ["treso", "Trésorerie"], ["agent", "Agent"], ["set", "Réglages"]];
let SEC = "today", MAIL_SEL = new Set(), MAIL_FILTER = "draft";
const allProjects = () => (typeof D !== "undefined" && D?.projects ? D.projects : []).map(x => ({ id: x.id, name: x.name }));
// L'espace Pro ne concerne pour l'instant que CareWay : pour ajouter un projet, ajouter son nom dans PRO_NAMES.
const PRO_NAMES = [/careway/i];
const projects = () => { const a = allProjects(), p = a.filter(x => PRO_NAMES.some(r => r.test(x.name) || r.test(x.id))); return p.length ? p : a.length ? [a[0]] : [{ id: "careway", name: "CareWay" }]; };
const curProj = () => { const p = projects(); return p.some(x => x.id === CFG.project) ? CFG.project : p[0].id; };
// un élément sans projet appartient au premier projet de l'espace Pro (CareWay)
const inProj = x => (x.data.project || projects()[0].id) === curProj();
const pname = id => projects().find(p => p.id === id)?.name || "";

const css = document.createElement("style");
css.textContent = `
#pv{flex:1;min-height:0;display:grid;grid-template-columns:210px 1fr;background:var(--bg)}
#pv[hidden]{display:none}
#pnav{background:var(--solid);border-right:2px solid var(--line);padding:12px 8px;display:flex;flex-direction:column;gap:4px;overflow:auto}
#pnav select{width:100%;margin-bottom:8px;padding:9px 10px}
body.inpro #per,body.inpro #tools{display:none}
#pnav button{border:0;background:none;color:var(--muted);text-align:left;padding:10px 12px;border-radius:10px;cursor:pointer;font-weight:800;display:flex;justify-content:space-between;gap:8px}
#pnav button:hover{background:var(--bg2);color:var(--fg)}
#pnav button[aria-current="page"]{background:var(--violet);color:#fff}
#pnav .n{font-size:11px;background:var(--coral);color:#fff;border-radius:99px;padding:1px 7px}
#pmain{overflow:auto;padding:22px clamp(14px,3vw,34px) 60px}
#pmain h2{margin:0 0 4px;font:800 24px var(--body);letter-spacing:-.01em}
#pmain .sub{color:var(--muted);margin:0 0 18px}
.pcards{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:14px}
.pc{background:var(--solid);border:1.5px solid var(--line);border-radius:14px;padding:14px 16px;display:grid;gap:8px;align-content:start}
.pc h3{margin:0;font:800 15px var(--body)}
.pc.wide{grid-column:1/-1}
.row{display:flex;gap:10px;align-items:center;padding:8px 0;border-bottom:1px solid var(--line)}
.row:last-child{border:0}.row .t{flex:1;min-width:0}.row .t b{display:block;overflow:hidden;text-overflow:ellipsis}
.row .m{color:var(--muted);font-size:12px;font-weight:600}
.done .t b{text-decoration:line-through;color:var(--muted)}
.pb{border:1.5px solid var(--line);background:var(--bg2);color:var(--fg);border-radius:9px;padding:6px 11px;cursor:pointer;font-weight:800;font-size:13px}
.pb:hover{border-color:var(--violet)}
.pb.pri{background:var(--violet);border-color:var(--violet);color:#fff}
.pb.ok{background:var(--mint);border-color:var(--mint);color:#06281c}
.pb.no{color:var(--bad)}
.pb.sm{padding:3px 8px;font-size:12px}
.bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:14px}
.pin,#pmain input,#pmain select,#pmain textarea,.modal input,.modal textarea,.modal select{font:600 14px var(--body);background:var(--bg2);color:var(--fg);border:1.5px solid var(--line);border-radius:9px;padding:7px 10px}
#pmain textarea,.modal textarea{width:100%;min-height:110px;resize:vertical}
.tag{font-size:11px;font-weight:800;border-radius:99px;padding:2px 8px;background:var(--bg2);border:1px solid var(--line);color:var(--muted)}
.tag.draft{color:var(--gold)}.tag.approved,.tag.sent{color:var(--mint)}.tag.rejected{color:var(--bad)}.tag.queued,.tag.doing{color:var(--violet)}
table.pt{width:100%;border-collapse:collapse}
table.pt th{text-align:left;color:var(--muted);font-size:12px;padding:6px 8px;border-bottom:2px solid var(--line)}
table.pt td{padding:8px;border-bottom:1px solid var(--line);vertical-align:top}
.chart{width:100%;height:auto;max-height:260px}
.chat{display:grid;gap:8px;max-height:52vh;overflow:auto;padding:4px}
.bub{max-width:78%;padding:9px 13px;border-radius:14px;white-space:pre-wrap}
.bub.user{justify-self:end;background:var(--violet);color:#fff}
.bub.agent{justify-self:start;background:var(--solid2);border:1px solid var(--line)}
.bub small{display:block;opacity:.7;font-size:11px;margin-top:3px}
.empty{color:var(--muted);padding:16px;text-align:center;border:1.5px dashed var(--line);border-radius:12px}
.pmodal{position:fixed;inset:0;background:rgba(0,0,0,.55);display:grid;place-items:center;z-index:60;padding:14px}
.pmodal>form{background:var(--solid);border:2px solid var(--line);border-radius:16px;padding:20px;width:min(560px,100%);max-height:90dvh;overflow:auto;display:grid;gap:10px}
.pmodal label{display:grid;gap:3px;font-size:12px;color:var(--muted)}
#pbtn{font-weight:800}
@media(max-width:760px){#pv{grid-template-columns:1fr;grid-template-rows:auto 1fr}#pnav{flex-direction:row;overflow:auto;border-right:0;border-bottom:2px solid var(--line)}#pnav select{width:auto;margin:0}#pnav button{white-space:nowrap}}
@media print{body{overflow:visible}#top,#pnav,.noprint,#layer{display:none!important}#app{display:block;height:auto}#pv{display:block;background:#fff;color:#000}#pmain{overflow:visible;padding:0}.pc{break-inside:avoid;border-color:#bbb;background:#fff;color:#000}}
`;
document.head.appendChild(css);

// onglet + vue
const tabs = $(".tabs");
tabs.insertAdjacentHTML("beforeend", '<button id="tabPro" aria-pressed="false">Pro</button>');
$("#app").insertBefore(Object.assign(document.createElement("main"), { id: "pv", hidden: true }), $("#layer"));
const pv = $("#pv");
const _show = showView;
showView = function (v) {
  if (v === "pro") {
    $("#vv").hidden = true; $("#sv").hidden = true; pv.hidden = false; document.body.classList.add('inpro');
    $("#tabVillage").setAttribute("aria-pressed", false); $("#tabStats").setAttribute("aria-pressed", false); $("#tabPro").setAttribute("aria-pressed", true);
    try { history.replaceState(null, "", "#pro"); } catch {} render(); return;
  }
  pv.hidden = true; document.body.classList.remove('inpro'); $("#tabPro").setAttribute("aria-pressed", false); _show(v);
};
$("#tabPro").onclick = () => showView("pro");
$("#tabVillage").onclick = () => showView("village"); $("#tabStats").onclick = () => showView("stats");
$("#brand").onclick = () => { showView("village"); deselect(); };

const pendingMsgs = () => of("msg").filter(m => m.data.role === "user" && m.data.status === "pending").length;
function nav() {
  const badge = { pros: of("mail").filter(m => m.data.status === "draft").length, agent: pendingMsgs(), today: of("task").filter(t => !t.data.done && t.data.due && t.data.due <= today()).length };
  return (projects().length > 1 ? `<select id="pproj" aria-label="Projet">${projects().map(p => `<option value="${esc(p.id)}"${curProj() === p.id ? " selected" : ""}>${esc(p.name)}</option>`).join("")}</select>` : `<div class="m" style="padding:2px 12px 10px;font-weight:800">${esc(projects()[0].name)}</div>`) +
    SECTIONS.map(([k, l]) => `<button data-sec="${k}"${SEC === k ? ' aria-current="page"' : ""}>${l}${badge[k] ? `<span class="n">${badge[k]}</span>` : ""}</button>`).join("");
}

// ---------- graphiques SVG ----------
function chart(c) {
  const L = c.labels || [], V = (c.values || []).map(Number), max = Math.max(1, ...V), W = 520, H = 220, p = 28;
  const col = ["#8b6bff", "#ff7a9c", "#ffc857", "#46e6a8", "#ff9f43", "#6ec1ff"];
  if (c.type === "donut") {
    const tot = V.reduce((a, b) => a + b, 0) || 1; let a0 = -Math.PI / 2, s = "";
    V.forEach((v, i) => { const a1 = a0 + v / tot * 2 * Math.PI, R = 80, r = 48, cx = 100, cy = 110, big = a1 - a0 > Math.PI ? 1 : 0;
      const P = (R2, a) => `${cx + R2 * Math.cos(a)},${cy + R2 * Math.sin(a)}`;
      s += `<path d="M${P(R, a0)} A${R},${R} 0 ${big} 1 ${P(R, a1 - .001)} L${P(r, a1 - .001)} A${r},${r} 0 ${big} 0 ${P(r, a0)}Z" fill="${col[i % 6]}"/>`; a0 = a1; });
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img">${s}${L.map((l, i) => `<g transform="translate(230 ${40 + i * 24})"><rect width="12" height="12" rx="3" fill="${col[i % 6]}"/><text x="20" y="11" fill="currentColor" font-size="13">${esc(l)} — ${V[i]}</text></g>`).join("")}</svg>`;
  }
  const bw = (W - 2 * p) / Math.max(1, L.length);
  if (c.type === "line") {
    const pts = V.map((v, i) => [p + bw * (i + .5), H - p - (H - 2 * p) * v / max]);
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img"><polyline fill="none" stroke="#8b6bff" stroke-width="3" points="${pts.map(q => q.join(",")).join(" ")}"/>${pts.map((q, i) => `<circle cx="${q[0]}" cy="${q[1]}" r="4" fill="#ff7a9c"/><text x="${q[0]}" y="${H - 8}" font-size="11" text-anchor="middle" fill="currentColor">${esc(L[i])}</text><text x="${q[0]}" y="${q[1] - 8}" font-size="11" text-anchor="middle" fill="currentColor">${V[i]}</text>`).join("")}</svg>`;
  }
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img">${V.map((v, i) => { const h = (H - 2 * p) * v / max; return `<rect x="${p + bw * i + 6}" y="${H - p - h}" width="${bw - 12}" height="${h}" rx="5" fill="${col[i % 6]}"/><text x="${p + bw * (i + .5)}" y="${H - 8}" font-size="11" text-anchor="middle" fill="currentColor">${esc(L[i])}</text><text x="${p + bw * (i + .5)}" y="${H - p - h - 5}" font-size="11" text-anchor="middle" fill="currentColor">${v}</text>`; }).join("")}</svg>`;
}


function parseCash(text) {
  const t = text.replace(/^\ufeff/, "").trim(), first = t.split(/\r?\n/)[0] || "", sep = (first.match(/;/g) || []).length >= (first.match(/,/g) || []).length ? ";" : ",";
  const rows = []; let cur = [], cell = "", q = false;
  for (let i = 0; i < t.length; i++) { const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true; else if (c === sep) { cur.push(cell); cell = ""; }
    else if (c === "\n") { cur.push(cell.replace(/\r$/, "")); rows.push(cur); cur = []; cell = ""; } else cell += c; }
  if (cell || cur.length) { cur.push(cell.replace(/\r$/, "")); rows.push(cur); }
  const norm = h => h.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim(), H = (rows.shift() || []).map(norm);
  const ix = re => H.findIndex(h => re.test(h)), iD = ix(/date/), iL = ix(/libell|label|description|intitule|objet|nom/), iM = ix(/^montant|amount|somme|valeur/), iC = ix(/categ|type|poste/), iIn = ix(/entree|credit|recette/), iOut = ix(/sortie|debit|depense/);
  const num = v => { let x = String(v ?? "").replace(/[€\s\u00a0]/g, ""); if (!x) return NaN; if (x.includes(",") && x.includes(".")) x = x.replace(/\./g, "").replace(",", "."); else x = x.replace(",", "."); return parseFloat(x); };
  const dt = v => { v = String(v || "").trim(); let m = v.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return m[0]; m = v.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})/); if (m) return (m[3].length === 2 ? "20" + m[3] : m[3]) + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0"); return ""; };
  const out = []; let skipped = 0;
  if (iD < 0 || (iM < 0 && iIn < 0 && iOut < 0)) return { rows: [], skipped: rows.length };
  rows.forEach(r => { if (r.every(c => !String(c).trim())) return; const date = dt(r[iD]); let amount = iM >= 0 ? num(r[iM]) : (num(r[iIn]) || 0) - Math.abs(num(r[iOut]) || 0);
    if (!date || !isFinite(amount)) { skipped++; return; } out.push({ date, label: (iL >= 0 ? r[iL] : "") || "Sans libellé", amount: Math.round(amount * 100) / 100, cat: iC >= 0 ? r[iC] || "" : "" }); });
  return { rows: out, skipped };
}

// ---------- sections ----------
const taskRow = t => `<div class="row${t.data.done ? " done" : ""}"><input type="checkbox" data-act="tdone" data-id="${t.id}"${t.data.done ? " checked" : ""} aria-label="Fait"><div class="t"><b>${esc(t.data.title)}</b><span class="m">${esc(pname(t.data.project))}${t.data.due ? " · " + fmtD(t.data.due) : ""}${t.data.from === "agent" ? " · proposée par l'agent" : ""}</span></div>${t.data.delegated ? `<span class="tag ${esc(t.data.agentStatus || "queued")}">${esc({ queued: "confiée à l'agent", doing: "en cours", done: "faite par l'agent" }[t.data.agentStatus || "queued"] || "agent")}</span>` : t.data.done ? "" : `<button class="pb sm" data-act="delegate" data-id="${t.id}">Déléguer</button>`}<button class="pb sm no" data-act="rm" data-id="${t.id}" aria-label="Supprimer">✕</button></div>`;

const V = {
  today() {
    const ts = of("task").filter(inProj), open = ts.filter(t => !t.data.done).sort((a, b) => (a.data.due || "9").localeCompare(b.data.due || "9")), td = today();
    const ev = of("event").filter(inProj).filter(e => (e.data.start || "").slice(0, 10) === td).sort((a, b) => a.data.start.localeCompare(b.data.start));
    const dl = of("deadline").filter(inProj).filter(d => d.data.date >= td).sort((a, b) => a.data.date.localeCompare(b.data.date)).slice(0, 4);
    const md = of("mail").filter(inProj).filter(m => m.data.status === "draft").length;
    return `<h2>Aujourd'hui</h2><p class="sub">${new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}</p>
    <div class="pcards"><div class="pc"><h3>À valider</h3><div class="m">${md} mail(s) de prospection · ${of("task").filter(t => t.data.from === "agent" && !t.data.done).length} tâche(s) proposée(s)</div><button class="pb pri" data-go="pros">Ouvrir la prospection</button></div>
    <div class="pc"><h3>Rendez-vous du jour</h3>${ev.length ? ev.map(e => `<div class="row"><div class="t"><b>${fmtT(e.data.start)} ${esc(e.data.title)}</b></div>${safeUrl(e.data.link) ? `<a class="pb sm" target="_blank" rel="noopener" href="${esc(e.data.link)}">Rejoindre</a>` : ""}</div>`).join("") : '<div class="m">Rien de prévu.</div>'}</div>
    <div class="pc"><h3>Prochaines échéances</h3>${dl.length ? dl.map(d => `<div class="row"><div class="t"><b>${esc(d.data.label)}</b></div><span class="m">${fmtD(d.data.date)}</span></div>`).join("") : '<div class="m">Aucune.</div>'}</div>
    <div class="pc wide"><h3>Mes tâches</h3><form class="bar noprint" data-form="task"><input name="title" class="pin" placeholder="Nouvelle tâche…" required style="flex:1;min-width:180px"><input name="due" type="date"><button class="pb pri">Ajouter</button></form>${open.length ? open.map(taskRow).join("") : '<div class="empty">Aucune tâche en cours.</div>'}${ts.some(t => t.data.done) ? `<details><summary class="m">Historique (${ts.filter(t => t.data.done).length})</summary>${ts.filter(t => t.data.done).slice(-30).reverse().map(taskRow).join("")}</details>` : ""}</div></div>`;
  },
  plan() {
    const evs = of("event").filter(inProj).sort((a, b) => (a.data.start || "").localeCompare(b.data.start || "")), td = today();
    const by = {}; evs.filter(e => (e.data.start || "").slice(0, 10) >= td).forEach(e => (by[e.data.start.slice(0, 10)] ||= []).push(e));
    return `<h2>Planning</h2><p class="sub">Vos rendez-vous, avec les liens de réunion.</p>
    <form class="bar noprint" data-form="event"><input name="title" placeholder="Rendez-vous" required><input name="start" type="datetime-local" required><input name="link" placeholder="Lien de réunion (https://…)" style="min-width:220px"><button class="pb pri">Ajouter</button></form>
    ${Object.keys(by).length ? Object.entries(by).map(([d, l]) => `<div class="pc" style="margin-bottom:12px"><h3>${fmtD(d)}</h3>${l.map(e => `<div class="row"><div class="t"><b>${fmtT(e.data.start)} · ${esc(e.data.title)}</b><span class="m">${esc(pname(e.data.project))}</span></div>${safeUrl(e.data.link) ? `<a class="pb sm" target="_blank" rel="noopener" href="${esc(e.data.link)}">Rejoindre</a>` : ""}<button class="pb sm no" data-act="rm" data-id="${e.id}">✕</button></div>`).join("")}</div>`).join("") : '<div class="empty">Aucun rendez-vous à venir.</div>'}`;
  },
  pros() {
    const all = of("mail").filter(inProj), shown = all.filter(m => MAIL_FILTER === "all" || m.data.status === MAIL_FILTER), cnt = s => all.filter(m => m.data.status === s).length;
    return `<h2>Prospection</h2><p class="sub">Les mails préparés par l'agent. Rien ne part sans votre validation.</p>
    <div class="bar noprint">${[["draft", "À valider"], ["approved", "Validés"], ["sent", "Envoyés"], ["rejected", "Refusés"], ["all", "Tous"]].map(([k, l]) => `<button class="pb${MAIL_FILTER === k ? " pri" : ""}" data-act="mfilter" data-v="${k}">${l}${k !== "all" ? " (" + cnt(k) + ")" : ""}</button>`).join("")}<span style="flex:1"></span>
    <button class="pb" data-act="msel">Tout sélectionner</button><button class="pb ok" data-act="mbulk" data-v="approved">Valider la sélection (${MAIL_SEL.size})</button><button class="pb no" data-act="mbulk" data-v="rejected">Refuser</button><button class="pb" data-act="mcsv">Exporter CSV</button></div>
    ${shown.length ? `<div class="pc wide"><table class="pt"><thead><tr><th></th><th>Destinataire</th><th>Objet</th><th>Statut</th><th></th></tr></thead><tbody>${shown.map(m => `<tr><td><input type="checkbox" data-act="msel1" data-id="${m.id}"${MAIL_SEL.has(m.id) ? " checked" : ""} aria-label="Sélectionner"></td><td><b>${esc(m.data.name || m.data.to)}</b><div class="m">${esc(m.data.org || "")} ${esc(m.data.to || "")}</div></td><td>${esc(m.data.subject)}</td><td><span class="tag ${esc(m.data.status)}">${esc({ draft: "à valider", approved: "validé", sent: "envoyé", rejected: "refusé" }[m.data.status] || m.data.status)}</span></td><td style="white-space:nowrap"><button class="pb sm" data-act="medit" data-id="${m.id}">Lire / modifier</button></td></tr>`).join("")}</tbody></table></div>` : '<div class="empty">Aucun mail dans cette liste.</div>'}
    <p class="m noprint">Les mails validés sont transformés en brouillons Gmail par l'agent à son prochain passage : vous gardez le clic sur « Envoyer ».</p>`;
  },
  contacts() {
    const cs = of("contact").filter(inProj);
    return `<h2>Interlocuteurs</h2><p class="sub">Contacts ajoutés à la main ou repérés par l'agent dans vos mails.</p>
    <form class="bar noprint" data-form="contact"><input name="name" placeholder="Nom" required><input name="org" placeholder="Organisation"><input name="email" type="email" placeholder="E-mail"><input name="role" placeholder="Fonction"><button class="pb pri">Ajouter</button></form>
    ${cs.length ? `<div class="pcards">${cs.map(c => `<div class="pc"><h3>${esc(c.data.name)}</h3><div class="m">${esc(c.data.role || "")} ${esc(c.data.org ? "· " + c.data.org : "")}</div>${c.data.email ? `<a href="mailto:${esc(c.data.email)}">${esc(c.data.email)}</a>` : ""}${c.data.notes ? `<div class="m">${esc(c.data.notes)}</div>` : ""}<div>${c.data.source ? `<span class="tag">${esc(c.data.source)}</span> ` : ""}<button class="pb sm no" data-act="rm" data-id="${c.id}">Supprimer</button></div></div>`).join("")}</div>` : '<div class="empty">Aucun interlocuteur.</div>'}`;
  },
  strat() {
    const ss = of("strategy").filter(inProj), docs = of("doc").filter(inProj);
    return `<h2>Stratégie</h2><p class="sub">Les analyses et axes de l'agent, avec graphiques.</p><div class="bar noprint"><button class="pb pri" data-act="print">Imprimer / PDF</button><button class="pb" data-act="export">Exporter (JSON)</button></div>
    ${ss.length ? ss.map(s => `<div class="pc wide" style="margin-bottom:14px"><h3>${esc(s.data.title)}</h3><div>${esc(s.data.summary || "")}</div>${(s.data.axes || []).length ? `<ul>${s.data.axes.map(a => `<li>${esc(a)}</li>`).join("")}</ul>` : ""}${s.data.chart ? chart(s.data.chart) : ""}<div class="noprint"><button class="pb sm no" data-act="rm" data-id="${s.id}">Supprimer</button></div></div>`).join("") : '<div class="empty">L\'agent n\'a pas encore publié de stratégie. Demandez-lui dans l\'onglet Agent.</div>'}
    ${docs.map(d => `<div class="pc wide" style="margin-bottom:14px"><h3>${esc(d.data.title)} <span class="tag">${esc(d.data.type || "document")}</span></h3><div style="white-space:pre-wrap">${esc(d.data.body || "")}</div><div class="noprint"><button class="pb sm" data-act="copy" data-id="${d.id}">Copier</button> <button class="pb sm no" data-act="rm" data-id="${d.id}">Supprimer</button></div></div>`).join("")}`;
  },
  veille() {
    const cs = of("competitor").filter(inProj);
    return `<h2>Veille concurrentielle</h2><p class="sub">Mise à jour en continu par l'agent.</p>
    <form class="bar noprint" data-form="competitor"><input name="name" placeholder="Concurrent" required><input name="url" placeholder="https://…"><input name="note" placeholder="Remarque" style="min-width:240px"><button class="pb pri">Ajouter</button></form>
    ${cs.length ? `<div class="pc wide"><table class="pt"><thead><tr><th>Concurrent</th><th>Positionnement / tarifs</th><th>Mis à jour</th><th></th></tr></thead><tbody>${cs.map(c => `<tr><td><b>${safeUrl(c.data.url) ? `<a target="_blank" rel="noopener" href="${esc(c.data.url)}">${esc(c.data.name)}</a>` : esc(c.data.name)}</b></td><td>${esc(c.data.note || "")}${c.data.pricing ? `<div class="m">${esc(c.data.pricing)}</div>` : ""}</td><td class="m">${fmtD(new Date(c.ts))}</td><td><button class="pb sm no" data-act="rm" data-id="${c.id}">✕</button></td></tr>`).join("")}</tbody></table></div>` : '<div class="empty">Aucun concurrent suivi.</div>'}`;
  },
  dead() {
    const ds = of("deadline").filter(inProj).sort((a, b) => a.data.date.localeCompare(b.data.date)), td = today();
    return `<h2>Échéances</h2><p class="sub">Dates à ne pas manquer.</p>
    <form class="bar noprint" data-form="deadline"><input name="label" placeholder="Échéance" required><input name="date" type="date" required><button class="pb pri">Ajouter</button></form>
    ${ds.length ? `<div class="pc wide">${ds.map(d => { const n = Math.round((Date.parse(d.data.date) - Date.parse(td)) / 864e5); return `<div class="row"><div class="t"><b>${esc(d.data.label)}</b><span class="m">${fmtD(d.data.date)} · ${n < 0 ? "dépassée" : n === 0 ? "aujourd'hui" : "dans " + n + " j"}</span></div><button class="pb sm no" data-act="rm" data-id="${d.id}">✕</button></div>`; }).join("")}</div>` : '<div class="empty">Aucune échéance.</div>'}`;
  },
  treso() {
    const eur = n => (+n || 0).toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
    const all = of("cash").filter(inProj), asc = [...all].sort((a, b) => a.data.date.localeCompare(b.data.date)), td = today(), mk = td.slice(0, 7);
    const bal = asc.filter(c => c.data.date <= td).reduce((a, c) => a + (+c.data.amount || 0), 0), flow = c => c.data.cat !== "Solde initial";
    const months = []; for (let k = 5; k >= 0; k--) { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - k); months.push(d.toISOString().slice(0, 7)); }
    const inM = m => asc.filter(c => flow(c) && c.data.date.slice(0, 7) === m && c.data.amount > 0).reduce((a, c) => a + +c.data.amount, 0);
    const outM = m => -asc.filter(c => flow(c) && c.data.date.slice(0, 7) === m && c.data.amount < 0).reduce((a, c) => a + +c.data.amount, 0);
    const endBal = m => asc.filter(c => c.data.date.slice(0, 7) <= m && c.data.date <= td).reduce((a, c) => a + (+c.data.amount || 0), 0);
    const burn = [1, 2, 3].map(k => months[5 - k]).map(outM).reduce((a, b) => a + b, 0) / 3, runway = burn > 0 && bal > 0 ? Math.floor(bal / burn) : null;
    const cats = {}; asc.filter(c => flow(c) && c.data.amount < 0 && c.data.date.slice(0, 7) === mk).forEach(c => { const k = c.data.cat || "Autre"; cats[k] = (cats[k] || 0) + -c.data.amount; });
    const catKeys = Object.keys(cats).sort((a, b) => cats[b] - cats[a]).slice(0, 6);
    const shown = [...all].sort((a, b) => b.data.date.localeCompare(a.data.date)).slice(0, 200);
    return `<h2>Trésorerie</h2><p class="sub">Vos entrées et sorties d'argent, calculées dans le Hub.</p>
    <div class="pcards"><div class="pc"><h3>Solde</h3><div style="font:800 28px var(--body)">${eur(bal)}</div><div class="m">au ${fmtD(td)}</div></div>
    <div class="pc"><h3>Ce mois-ci</h3><div>Entrées : <b>${eur(inM(mk))}</b></div><div>Sorties : <b>${eur(outM(mk))}</b></div></div>
    <div class="pc"><h3>Autonomie</h3><div style="font:800 28px var(--body)">${runway === null ? "—" : runway + " mois"}</div><div class="m">${burn > 0 ? "dépense moyenne " + eur(burn) + " / mois (3 derniers mois)" : "pas assez de dépenses pour estimer"}</div></div></div>
    ${all.length ? `<div class="pcards" style="margin-top:14px"><div class="pc"><h3>Solde fin de mois</h3>${chart({ type: "line", labels: months.map(m => m.slice(5)), values: months.map(m => Math.round(endBal(m))) })}</div>
    <div class="pc"><h3>Entrées / sorties par mois</h3>${chart({ type: "bar", labels: months.map(m => m.slice(5)), values: months.map(m => Math.round(inM(m) - outM(m))) })}<div class="m">Net du mois (entrées moins sorties)</div></div>
    ${catKeys.length ? `<div class="pc"><h3>Dépenses du mois par catégorie</h3>${chart({ type: "donut", labels: catKeys, values: catKeys.map(k => Math.round(cats[k])) })}</div>` : ""}</div>` : ""}
    <h3 style="margin:20px 0 8px">Ajouter un mouvement</h3>
    <form class="bar noprint" data-form="cash"><input name="date" type="date" value="${td}" required><input name="label" placeholder="Libellé" required style="min-width:180px"><input name="amount" type="number" step="0.01" min="0" placeholder="Montant €" required style="width:120px"><select name="sign"><option value="-1">Sortie</option><option value="1">Entrée</option></select><input name="cat" placeholder="Catégorie" list="cashcats" style="width:150px"><datalist id="cashcats">${[...new Set(all.map(c => c.data.cat).filter(Boolean))].map(c => `<option value="${esc(c)}">`).join("")}</datalist><button class="pb pri">Ajouter</button></form>
    <div class="bar noprint"><label class="pb">Importer un CSV<input type="file" accept=".csv,text/csv,text/plain" data-act="cashimport" hidden></label><button class="pb" data-act="cashcsv">Exporter CSV</button><button class="pb" data-act="print">Imprimer / PDF</button><span class="m">CSV : colonnes date, libellé, montant (négatif = sortie), catégorie. Séparateur , ou ; accepté.</span></div>
    ${shown.length ? `<div class="pc wide"><table class="pt"><thead><tr><th>Date</th><th>Libellé</th><th>Catégorie</th><th style="text-align:right">Montant</th><th></th></tr></thead><tbody>${shown.map(c => `<tr><td>${fmtD(c.data.date)}</td><td>${esc(c.data.label)}</td><td class="m">${esc(c.data.cat || "")}</td><td style="text-align:right;font-weight:800;color:${c.data.amount < 0 ? "var(--bad)" : "var(--mint)"}">${eur(c.data.amount)}</td><td><button class="pb sm no noprint" data-act="rm" data-id="${c.id}">✕</button></td></tr>`).join("")}</tbody></table></div>` : '<div class="empty">Aucun mouvement. Ajoutez-en un ou importez un CSV exporté de votre ancienne trésorerie.</div>'}`;
  },
  agent() {
    const ms = of("msg").sort((a, b) => a.ts - b.ts).slice(-60);
    return `<h2>Agent</h2><p class="sub">Discutez avec votre agent commercial. Il répond à chacun de ses passages (toutes les heures, ou à la demande depuis votre Claude).</p>
    <div class="pc wide"><div class="chat" id="chat">${ms.length ? ms.map(m => `<div class="bub ${m.data.role}">${esc(m.data.text)}<small>${new Date(m.ts).toLocaleString("fr-FR")}${m.data.status === "pending" ? " · en attente de l'agent" : ""}</small></div>`).join("") : '<div class="empty">Écrivez votre première consigne : « Prépare le business plan », « Cherche 30 prospects EHPAD en Île-de-France »…</div>'}</div>
    <form class="bar noprint" data-form="msg" style="margin:10px 0 0"><input name="text" placeholder="Votre message à l'agent…" required style="flex:1;min-width:200px"><button class="pb pri">Envoyer</button></form></div>
    <div class="bar noprint" style="margin-top:12px">${["Prépare le business plan", "Fais un point sur les concurrents", "Propose 20 prospects et leurs mails", "Quelles sont mes priorités cette semaine ?"].map(s => `<button class="pb" data-act="quick" data-v="${esc(s)}">${esc(s)}</button>`).join("")}</div>`;
  },
  set() {
    return `<h2>Réglages</h2><p class="sub">Tout reste sur cet appareil sauf si vous activez la synchronisation.</p><div class="pcards">
    <div class="pc"><h3>Synchronisation Supabase</h3><form data-form="sb"><input name="url" placeholder="https://xxxx.supabase.co" value="${esc(CFG.sb?.url || "")}" style="width:100%"><input name="anon" placeholder="Clé publique (anon / publishable)" value="${esc(CFG.sb?.anon || "")}" style="width:100%"><input name="email" type="email" placeholder="E-mail du compte" style="width:100%"><input name="pass" type="password" placeholder="Mot de passe" style="width:100%"><button class="pb pri">Se connecter et synchroniser</button></form><div class="m">${esc(syncMsg || (SESSION ? "Connecté" : "Non connecté : mode local"))}</div>${SESSION ? '<button class="pb sm" data-act="syncnow">Synchroniser maintenant</button> <button class="pb sm no" data-act="logout">Se déconnecter</button>' : ""}<div class="m">Le script <code>pro/schema.sql</code> crée la table à exécuter une fois dans Supabase.</div></div>
    <div class="pc"><h3>Données</h3><button class="pb" data-act="export">Exporter tout (JSON)</button><label class="pb">Importer<input type="file" accept="application/json" data-act="import" hidden></label></div></div>`;
  },
};

function render(keepScroll) {
  if (pv.hidden) return;
  const sc = $("#pmain")?.scrollTop || 0;
  pv.innerHTML = `<nav id="pnav" aria-label="Espace pro">${nav()}</nav><div id="pmain">${V[SEC]()}</div>`;
  if (keepScroll) $("#pmain").scrollTop = sc;
  const ch = $("#chat"); if (ch) ch.scrollTop = ch.scrollHeight;
}

// ---------- modale mail ----------
function mailModal(id) {
  const m = items.find(i => i.id === id); if (!m) return;
  const w = document.createElement("div"); w.className = "pmodal";
  w.innerHTML = `<form><h3 style="margin:0">Mail pour ${esc(m.data.name || m.data.to)}</h3><label>À<input name="to" value="${esc(m.data.to || "")}"></label><label>Objet<input name="subject" value="${esc(m.data.subject || "")}"></label><label>Message<textarea name="body" style="min-height:240px">${esc(m.data.body || "")}</textarea></label>${m.data.why ? `<div class="m">Pourquoi cette cible : ${esc(m.data.why)}</div>` : ""}<div class="bar" style="margin:0"><button class="pb ok" data-s="approved">Valider</button><button class="pb" data-s="draft">Enregistrer</button><button class="pb no" data-s="rejected" type="button">Refuser</button><button class="pb" type="button" data-s="x">Fermer</button></div></form>`;
  document.body.appendChild(w);
  const f = w.querySelector("form");
  f.onclick = e => { const b = e.target.closest("button[data-s]"); if (!b) return; e.preventDefault(); const s = b.dataset.s; if (s !== "x") { const fd = new FormData(f); put("mail", { to: fd.get("to"), subject: fd.get("subject"), body: fd.get("body"), status: s }, id); } w.remove(); render(true); };
  w.onclick = e => { if (e.target === w) w.remove(); };
}

// ---------- événements ----------
pv.addEventListener("submit", e => {
  const f = e.target.closest("form[data-form]"); if (!f) return; e.preventDefault();
  const fd = Object.fromEntries(new FormData(f)), k = f.dataset.form, proj = curProj();
  if (k === "task") put("task", { title: fd.title, due: fd.due, project: proj, done: false, from: "me" });
  else if (k === "event") put("event", { title: fd.title, start: fd.start, link: fd.link, project: proj });
  else if (k === "contact") put("contact", { ...fd, project: proj, source: "manuel" });
  else if (k === "competitor") put("competitor", { ...fd, project: proj });
  else if (k === "deadline") put("deadline", { ...fd, project: proj });
  else if (k === "msg") put("msg", { role: "user", text: fd.text, status: "pending", project: proj });
  else if (k === "cash") { const n = Math.abs(parseFloat(fd.amount)) * (+fd.sign || -1); if (!isFinite(n)) return; put("cash", { date: fd.date, label: fd.label, amount: Math.round(n * 100) / 100, cat: fd.cat || "", project: proj }); }
  else if (k === "sb") {
    CFG.sb = { url: fd.url.trim(), anon: fd.anon.trim() }; saveCfg(); syncMsg = "Connexion…"; render(true);
    sbLogin(fd.email, fd.pass).then(sbPull).then(() => render(true)).catch(err => { syncMsg = err.message; render(true); }); return;
  }
  render(true);
});
pv.addEventListener("click", e => {
  const s = e.target.closest("[data-sec]"); if (s) { SEC = s.dataset.sec; render(); return; }
  const g = e.target.closest("[data-go]"); if (g) { SEC = g.dataset.go; render(); return; }
  const b = e.target.closest("[data-act]"); if (!b) return;
  const a = b.dataset.act, id = b.dataset.id;
  if (a === "tdone") { put("task", { done: b.checked, doneAt: b.checked ? new Date().toISOString() : null }, id); }
  else if (a === "rm") { if (confirm("Supprimer cet élément ?")) del(id); }
  else if (a === "delegate") { const t = items.find(i => i.id === id); put("task", { delegated: true, agentStatus: "queued" }, id); put("msg", { role: "user", text: "Tâche déléguée : " + t.data.title + (t.data.due ? " (pour le " + t.data.due + ")" : ""), status: "pending", taskId: id, project: t.data.project }); }
  else if (a === "mfilter") MAIL_FILTER = b.dataset.v;
  else if (a === "msel") { const ids = of("mail").filter(inProj).filter(m => MAIL_FILTER === "all" || m.data.status === MAIL_FILTER).map(m => m.id); MAIL_SEL = MAIL_SEL.size === ids.length ? new Set() : new Set(ids); }
  else if (a === "msel1") { b.checked ? MAIL_SEL.add(id) : MAIL_SEL.delete(id); }
  else if (a === "mbulk") { if (!MAIL_SEL.size) return; MAIL_SEL.forEach(i => put("mail", { status: b.dataset.v }, i)); MAIL_SEL = new Set(); }
  else if (a === "medit") { mailModal(id); return; }
  else if (a === "mcsv") { const q = v => '"' + String(v ?? "").replace(/"/g, '""') + '"'; dl("prospection.csv", "text/csv", "﻿" + ["nom,organisation,email,objet,statut,message", ...of("mail").filter(inProj).map(m => [m.data.name, m.data.org, m.data.to, m.data.subject, m.data.status, m.data.body].map(q).join(","))].join("\n")); return; }
  else if (a === "cashcsv") { const q = v => '"' + String(v ?? "").replace(/"/g, '""') + '"'; dl("tresorerie.csv", "text/csv", "\ufeff" + ["date,libelle,montant,categorie", ...of("cash").filter(inProj).sort((x, y) => x.data.date.localeCompare(y.data.date)).map(c => [c.data.date, c.data.label, c.data.amount, c.data.cat].map(q).join(","))].join("\n")); return; }
  else if (a === "print") { window.print(); return; }
  else if (a === "export") { dl("hub-pro.json", "application/json", JSON.stringify(items, null, 1)); return; }
  else if (a === "copy") { navigator.clipboard?.writeText(items.find(i => i.id === id)?.data.body || ""); return; }
  else if (a === "quick") { put("msg", { role: "user", text: b.dataset.v, status: "pending", project: curProj() }); }
  else if (a === "syncnow") { sbPull().then(() => render(true)); return; }
  else if (a === "logout") { SESSION = null; lsSet("rph.pro.session", ""); syncMsg = ""; }
  else return;
  render(true);
});
pv.addEventListener("change", e => {
  if (e.target.id === "pproj") { CFG.project = e.target.value; saveCfg(); render(); }
  else if (e.target.dataset?.act === "import") { const f = e.target.files[0]; if (!f) return; f.text().then(t => { try { const a = JSON.parse(t), m = new Map(items.map(i => [i.id, i])); a.filter(i => i?.id && KINDS.includes(i.kind)).forEach(i => { const c = m.get(i.id); if (!c || c.ts < i.ts) m.set(i.id, i); }); items = [...m.values()]; saveLocal(); render(); } catch { alert("Fichier invalide"); } }); }
  else if (e.target.dataset?.act === "cashimport") { const f = e.target.files[0]; if (!f) return; f.text().then(t => { const r = parseCash(t); if (!r.rows.length) { alert("Aucune ligne reconnue. Colonnes attendues : date, libellé, montant (ou entrée / sortie), catégorie."); return; } if (confirm(r.rows.length + " mouvement(s) à importer" + (r.skipped ? " (" + r.skipped + " ligne(s) ignorée(s))" : "") + ". Continuer ?")) { r.rows.forEach(x => put("cash", { ...x, project: curProj() })); } render(true); }); }
  else if (e.target.dataset?.act === "msel1") { const id = e.target.dataset.id; e.target.checked ? MAIL_SEL.add(id) : MAIL_SEL.delete(id); render(true); }
  else if (e.target.dataset?.act === "tdone") { put("task", { done: e.target.checked, doneAt: e.target.checked ? new Date().toISOString() : null }, e.target.dataset.id); render(true); }
});
function dl(name, type, text) { const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([text], { type })), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }

// synchro périodique + ouverture directe
if (CFG.sb && SESSION) { sbPull().then(() => render(true)).catch(() => {}); setInterval(() => { if (!document.hidden) sbPull().then(() => render(true)).catch(() => {}); }, 60000); }
if (location.hash === "#pro") showView("pro");
})();
