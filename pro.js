// Espace « Pro » du Hub : tâches, planning, prospection, contacts, stratégie, veille, échéances, trésorerie, agent.
// Stockage local par défaut (aucune donnée dans le dépôt) ; synchronisation Supabase facultative (table pro_items, voir pro/schema.sql).
(() => {
const KINDS = ["task", "event", "contact", "mail", "strategy", "deadline", "msg", "competitor", "doc", "cash"];
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const pad2 = n => String(n).padStart(2, "0"), ymd = d => d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()), today = () => ymd(new Date());
const evT = s => (s || "").length > 10 ? fmtT(s) : "";
const J = (k, d) => { try { return JSON.parse(lsGet(k, "")) ?? d; } catch { return d; } };
const fmtD = s => { if (!s) return ""; const d = new Date(s); return isNaN(d) ? esc(s) : d.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short", year: "numeric" }); };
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
  if (it) { if (kind === "mail" && !it.data.orig && it.data.status === "draft" && ("body" in data || "subject" in data) && ((data.body ?? it.data.body) !== it.data.body || (data.subject ?? it.data.subject) !== it.data.subject)) data = { ...data, orig: { subject: it.data.subject || "", body: it.data.body || "" } };
    it.data = { ...it.data, ...data }; it.ts = Date.now(); it.deleted = false; }
  else { it = { id: id || uid(), kind, data, ts: Date.now() }; items.push(it); }
  saveLocal(); if (CFG.sb && SESSION) { pushQ.push(it); clearTimeout(pushT); pushT = setTimeout(() => { const q = pushQ; pushQ = []; sbPush(q).then(() => render(true)); }, 600); }
  try { journalOf(kind, data, it, !!id); } catch (e) { /* le journal ne doit jamais bloquer une action */ }
  return it;
}
function journalOf(kind, d, it, isUpdate) {
  if (kind === "doc" && (it.data.type === "journal" || it.data.type === "agent-file")) return;
  let t = null, ic = "edit", c = "muted";
  const nm = it.data.title || it.data.name || it.data.label || it.data.subject || "";
  if (kind === "msg" && it.data.role === "user" && !isUpdate) { t = "Message à " + agOf(it.data.agent || "lia").name + " : " + String(it.data.shown || it.data.text || "").slice(0, 140); ic = "chat"; c = "violet"; }
  else if (kind === "task" && d.done === true) { t = "Tâche faite : " + nm; ic = "check"; c = "mint"; }
  else if (kind === "task" && d.dropped) { t = "Tâche abandonnée : " + nm; ic = "x"; c = "muted"; }
  else if (kind === "task" && d.chosen) { t = "Choix pour « " + nm + " » : " + d.chosen; ic = "flag"; c = "gold"; }
  else if (kind === "task" && d.delegated === true && d.agentStatus === "queued") { t = "Tâche confiée à l'agent : " + nm; ic = "send"; c = "blue"; }
  else if (kind === "task" && !isUpdate) { t = "Tâche créée : " + nm; ic = "plus"; c = "blue"; }
  else if (kind === "mail" && d.status === "approved") { t = "Mail validé pour Gmail : " + (it.data.name || "") + " · " + (it.data.subject || ""); ic = "check"; c = "mint"; }
  else if (kind === "mail" && d.status === "rejected") { t = "Mail refusé : " + (it.data.name || "") + " · " + (it.data.subject || ""); ic = "x"; c = "bad"; }
  else if (kind === "deadline" && d.done === true) { t = "Échéance retirée : " + nm; ic = "check"; c = "muted"; }
  if (!t) return;
  const j = { id: uid(), kind: "doc", data: { type: "journal", at: new Date().toISOString(), text: t, ic, c, ref: it.id, of: kind }, ts: Date.now() };
  items.push(j); saveLocal(); if (CFG.sb && SESSION) pushQ.push(j);
}
const undel = id => { const it = items.find(i => i.id === id); if (it) { it.deleted = false; it.ts = Date.now(); saveLocal(); if (CFG.sb && SESSION) { pushQ.push(it); clearTimeout(pushT); pushT = setTimeout(() => { const q = pushQ; pushQ = []; sbPush(q); }, 600); } } };
let HIDDEN = new Set(); try { HIDDEN = new Set(JSON.parse(localStorage.getItem("rph.hidden") || "[]")); } catch {}
const hideSave = () => { try { localStorage.setItem("rph.hidden", JSON.stringify([...HIDDEN])); } catch {} };
function undoToast(msg, undo) { const t = document.createElement("div"); t.className = "ptoast"; t.innerHTML = esc(msg) + ` <button type="button" style="margin-left:12px;border:0;background:none;color:inherit;text-decoration:underline;font:inherit;font-weight:800;cursor:pointer">Annuler</button>`; t.querySelector("button").onclick = () => { undo(); t.remove(); }; document.body.appendChild(t); setTimeout(() => t.remove(), 6000); }
function quickDel(id) {
  const it = items.find(i => i.id === id);
  if (it) { del(id); render(true); undoToast("Supprimé", () => { undel(id); render(true); }); }
  else { HIDDEN.add(id); hideSave(); render(true); undoToast("Masqué (événement importé)", () => { HIDDEN.delete(id); hideSave(); render(true); }); }
}
function ctxMenu(e) {
  const el = e.target.closest('[data-act="oev"],[data-act="otask"],[data-act="odl"],[data-act="ocr"],[data-act="omail"],[data-act="ofiche"]'); if (!el || el.matches("input")) return;
  e.preventDefault(); document.querySelector(".ctxm")?.remove();
  const id = el.dataset.id, a = el.dataset.act, it = items.find(i => i.id === id), d = it ? it.data : {}, m = document.createElement("div"); m.className = "ctxm";
  const url = it ? safeUrl(extUrl(it)) : "", L = [["o", "Ouvrir", "eye"]];
  if (a === "otask" && it) { if (!d.done) L.push(["done", "Marquer faite", "check"], ["snz", "Repousser", "clock"], [d.prio === "high" ? "norm" : "high", d.prio === "high" ? "Priorité normale" : "Priorité haute", "flag"], ["memo", "Garder en mémo", "clip"], [d.delegated ? "x" : "deleg", "Confier à l'agent", "send"], ["drop", "Abandonner", "x"]); else L.push(["reopen", "Rouvrir", "check"]); }
  if (a === "odl" && it) L.push(["dl", d.done ? "Remettre à faire" : "Marquer faite", "check"]);
  if ((a === "oev" || a === "ocr") && !url) { /* rien de plus */ }
  if (url) L.push(["url", "Ouvrir le lien", "link"], ["cp", "Copier le lien", "copy"]);
  if (a === "omail" && it) { if (d.status === "draft") L.push(["ok", "Valider", "check"], ["no", "Refuser", "x"]); if (d.to) L.push(["mail", "Copier l'adresse", "copy"]); }
  if (a === "ofiche" && it && d.email) L.push(["mail2", "Copier l'e-mail", "copy"]);
  L.push(["d", a === "ocr" || !it ? "Masquer" : "Supprimer", "trash"]);
  m.innerHTML = L.filter(x => x[0] !== "x").map(([c, l, ic]) => `<button type="button" data-c="${c}"${c === "d" || c === "drop" || c === "no" ? ' class="bad"' : ""}>${I(ic, 14)}${l}</button>`).join("");
  m.style.left = Math.min(e.clientX, innerWidth - 230) + "px"; m.style.top = Math.min(e.clientY, innerHeight - (L.length * 40 + 20)) + "px";
  m.onclick = ev => { const c = ev.target.closest("[data-c]")?.dataset.c; if (!c) return; m.remove();
    if (c === "o") { if (a === "oev" || a === "ocr") openEvent(id); else if (a === "otask") openTask(id); else if (a === "omail") openMail(id); else if (a === "ofiche") openFiche(id); else openDeadline(id); }
    else if (c === "d") quickDel(id);
    else if (c === "done") { put("task", { done: true, doneAt: new Date().toISOString() }, id); render(true); undoToast("Tâche faite", () => { put("task", { done: false, doneAt: null }, id); render(true); }); }
    else if (c === "reopen") { put("task", { done: false, dropped: "" }, id); render(true); }
    else if (c === "snz") snoozeTask(id);
    else if (c === "high" || c === "norm") { put("task", { prio: c === "high" ? "high" : "normal" }, id); render(true); toast(c === "high" ? "Priorité haute" : "Priorité normale"); }
    else if (c === "memo") { put("task", { memo: true, due: "", prio: "normal" }, id); render(true); toast("Gardée en mémo, sans date"); }
    else if (c === "deleg") { delegateTask(id); render(true); }
    else if (c === "drop") dropTask(id);
    else if (c === "dl") { put("deadline", { done: !d.done }, id); render(true); }
    else if (c === "url") window.open(url, "_blank", "noopener");
    else if (c === "cp") { copyTxt(url); toast("Lien copié"); }
    else if (c === "ok") approveMail(id);
    else if (c === "no") { put("mail", { status: "rejected" }, id); render(true); }
    else if (c === "mail") { copyTxt(d.to); toast("Adresse copiée"); }
    else if (c === "mail2") { copyTxt(d.email); toast("E-mail copié"); } };
  document.body.appendChild(m); const off = () => { m.remove(); document.removeEventListener("click", off, true); document.removeEventListener("keydown", offk, true); }, offk = k => { if (k.key === "Escape") off(); }; setTimeout(() => { document.addEventListener("click", off, true); document.addEventListener("keydown", offk, true); }, 0);
}
document.addEventListener("contextmenu", ctxMenu);
const del = id => { const it = items.find(i => i.id === id); if (it) { it.deleted = true; it.ts = Date.now(); saveLocal(); if (CFG.sb && SESSION) { pushQ.push(it); clearTimeout(pushT); pushT = setTimeout(() => { const q = pushQ; pushQ = []; sbPush(q); }, 600); } } };

// ---------- interface ----------
const ICONS = {
  folder: '<path d="M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" fill="currentColor" fill-opacity=".22"/>',
  plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
  edit: '<path d="M17 3a2.83 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/>',
  trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  checkc: '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>',
  x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
  send: '<line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>',
  clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
  phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
  clip: '<path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/>',
  linkedin: '<path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z"/><rect x="2" y="9" width="4" height="12"/><circle cx="4" cy="4" r="2"/>',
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
  dollar: '<path d="M18.5 6.5A7 7 0 0 0 13 4c-3.9 0-7 3.6-7 8s3.1 8 7 8a7 7 0 0 0 5.5-2.5"/><line x1="3.5" y1="10" x2="13.5" y2="10"/><line x1="3.5" y1="14" x2="13.5" y2="14"/>',
  db: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/>',
  sort: '<path d="M3 6h13M3 12h9M3 18h5"/><polyline points="17 15 20 18 23 15"/><line x1="20" y1="8" x2="20" y2="18"/>',
  doc: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  refresh: '<polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
  info: '<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>',
  chevd: '<polyline points="6 9 12 15 18 9"/>',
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
const PD = { density: "comfort", zoom: "1", home: "today", weekStart: "1", calView: "month", weekends: true, showDone: true, defTime: "09:00", alertBal: "", alertMonths: "3", bridgeUrl: "", bridgeKey: "", sigLogo: true };
const PREF = () => ({ ...PD, ...(CFG.prefs || {}) });
const AG_ID = "6f1f1c0e-0000-4000-8000-0000000000a9";
const AG_D = { account: "", linkedin: "", icsUrl: "", visioLink: "", instant: "on", model: "claude-sonnet-5-5", passMin: "43", tone: "vous", maxMails: "30", signature: "", optout: "Si vous ne souhaitez plus recevoir de message de notre part, répondez simplement « stop » et nous ne vous écrirons plus.", avoid: "", segments: ["EHPAD", "Cliniques", "Dialyse", "Hôpitaux / GHT", "Transporteurs sanitaires", "CPTS"] };
const SEGS = ["EHPAD", "Cliniques", "Dialyse", "Hôpitaux / GHT", "Transporteurs sanitaires", "CPTS", "Médecins de ville", "Collectivités et CCAS"];
const nextPass = () => { const m = Math.min(59, Math.max(0, +agentCfg().passMin || 43)), n = new Date(), t = new Date(n); t.setSeconds(0, 0); t.setMinutes(m); if (t <= n) t.setHours(t.getHours() + 1); return { at: t, min: Math.round((t - n) / 60000) }; };
const fmtIn = min => min < 60 ? min + " min" : Math.floor(min / 60) + " h " + String(min % 60).padStart(2, "0");
const agentCfg = () => ({ ...AG_D, ...(items.find(i => i.id === AG_ID && !i.deleted)?.data || {}) });
const saveAgent = patch => put("doc", { type: "reglages-agent", title: "Réglages de l'agent (ne pas supprimer)", project: "", ...agentCfg(), ...patch }, AG_ID);
function toast(msg) { const t = Object.assign(document.createElement("div"), { className: "ptoast", textContent: msg }); document.body.appendChild(t); setTimeout(() => t.remove(), 1800); }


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
    await sbPush([...(it.data.files || []).map(f => items.find(i => i.id === f.id)).filter(Boolean), it]);
    if (!(await sbFresh())) throw new Error("session expirée");
    const r = await fetch(fnUrl(), { method: "POST", headers: sbH(), body: JSON.stringify({ message_id: it.id, agent_name: (agOf(it.data.agent || "lia") || {}).name || "" }) });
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
const HIST = [];
let LASTSIG = "";
let ATT = [];
let SEC = PREF().home || "today", MAIL_SEL = new Set(), MAIL_FILTER = "draft", MAIL_TYPE = "pro";
const mailRep = m => m.data.cat === "reponse" || m.data.cat === "echange" || !!m.data.replyTo || (m.data.cat !== "prospection" && /^\s*(re|ré|tr|fwd?)\s*:|relance|suite à|suite a |rappel|merci /i.test(m.data.subject || ""));
const CAL = { y: new Date().getFullYear(), m: new Date().getMonth(), view: PREF().calView, sel: today() };
const CT = { q: "", g: "all" };
const UI = { hz: "mois", hx: {}, ag: "lia", tf: "now", ts: "due", ms: "recent", cs: "name", ws: "name", ds: "date", ys: "date", yc: "all", dt: true };
const KC = { ev: "violet", tk: "coral", dl: "gold", cr: "blue" }, KL = { ev: "Rendez-vous", tk: "Tâche", dl: "Échéance", cr: "Cours" };
const CT_GROUPS = { accompagnement: "Accompagnement", terrain: "Santé et terrain", institution: "Institutions", interop: "Interopérabilité", industrie: "Industrie", recherche: "Recherche", financement: "Financement", mail: "Repérés dans vos mails", manuel: "Ajoutés à la main" };
const CT_COL = { accompagnement: "violet", terrain: "mint", institution: "blue", interop: "coral", industrie: "gold", recherche: "warn", financement: "mint", mail: "muted", manuel: "muted" };
const ctGroup = c => { const m = (c.data.source || "").match(/\((\w+)\)/); if (m && CT_GROUPS[m[1]]) return m[1]; return c.data.source === "mail" ? "mail" : "manuel"; };
const MS = { draft: ["à valider", "gold", "clock"], approved: ["envoyé", "blue", "send"], drafted: ["envoyé", "blue", "send"], sent: ["envoyé", "blue", "send"], rejected: ["refusé", "bad", "x"] };
const acct = () => agentCfg().account || "";
const gmq = () => acct() ? "authuser=" + encodeURIComponent(acct()) + "&" : "";
const gmBase = () => "https://mail.google.com/mail/" + (acct() ? "?authuser=" + encodeURIComponent(acct()) : "") + "#all/";
const srcChip = x => !x ? "" : x.url && /^https:\/\/(www\.)?google\.com\/calendar\//.test(x.url) ? `<a class="tg src" href="${esc(x.url)}" target="_blank" rel="noopener" title="Ouvrir l'événement dans Google Agenda">${I("calendar", 12)}${esc(x.label || "Google Agenda")}</a>` : x.id ? `<a class="tg src" href="${gmBase()}${encodeURIComponent(x.id)}" target="_blank" rel="noopener" title="Ouvrir le mail d'origine">${I("mail", 12)}${esc(x.label || "mail d'origine")}</a>` : "";
const PRIO = { high: ["Haute", "bad"], normal: ["Normale", "muted"], low: ["Basse", "blue"] };

// ---------- styles ----------
const css = document.createElement("style");
css.textContent = `
:root{--blue:#5ab0ff}@media (prefers-color-scheme:light){:root:not([data-theme="dark"]){--blue:#1f78d1}}:root[data-theme="light"]{--blue:#1f78d1}
#pv,.pmodal,.ptoast{--body:ui-sans-serif,system-ui,-apple-system,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;font-family:var(--body);--bad:light-dark(#9a74bd,#d2b0ea);--coral:light-dark(#b97fb4,#e6b8e0);--gold:light-dark(#6f86d8,#aebcff);--warn:light-dark(#8a78d6,#c3b6f7);--ext:light-dark(#4f9fc4,#8fd0ea)}
#pv{background:light-dark(linear-gradient(160deg,#f4f0ff 0%,#eaf3ff 55%,#e9f8f1 100%),none)}
#pv{flex:1;min-height:0;display:grid;grid-template-columns:232px 1fr;background:var(--bg);font-weight:500;letter-spacing:-.003em}#pv[hidden]{display:none}
body.inpro #per,body.inpro #tools{display:none}
.pi{flex:none;vertical-align:-3px}
#pnav{background:var(--solid);border-right:2px solid var(--line);padding:14px 10px;display:flex;flex-direction:column;gap:2px;overflow:auto}
#pnav .proj{display:flex;align-items:center;gap:10px;padding:8px 10px 14px;font-weight:700}
#pnav .proj i{width:34px;height:34px;border-radius:9px;display:grid;place-items:center;background:var(--violet);color:#fff;font-style:normal}
#pnav select{width:100%;margin-bottom:8px;padding:9px 10px}
#pnav .gl{font-size:12px;text-transform:uppercase;letter-spacing:.08em;color:var(--muted);padding:14px 12px 4px;font-weight:700}
#pnav button{border:0;background:none;color:var(--muted);text-align:left;padding:9px 12px;border-radius:11px;cursor:pointer;font-weight:700;display:flex;align-items:center;gap:11px}
#pnav button:hover{background:var(--bg2);color:var(--fg)}#pnav button[aria-current="page"]{background:color-mix(in srgb,var(--violet) 16%,transparent);color:var(--violet);box-shadow:inset 3px 0 0 var(--violet)}
#pnav .n{margin-left:auto;font-size:12px;border-radius:99px;padding:1px 8px;color:#fff;background:var(--c,var(--coral))}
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
.tg{--c:var(--muted);display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:700;border-radius:99px;padding:2px 9px;color:var(--c);background:color-mix(in srgb,var(--c) 11%,transparent);border:1px solid color-mix(in srgb,var(--c) 30%,transparent);white-space:nowrap}
.jb{--c:var(--blue);display:grid;place-items:center;min-width:54px;height:38px;border-radius:9px;color:var(--c);background:color-mix(in srgb,var(--c) 11%,transparent);border:1px solid color-mix(in srgb,var(--c) 35%,transparent);font-size:14px}
.ib{width:34px;height:34px;border-radius:9px;border:1.5px solid transparent;background:none;color:var(--muted);display:inline-grid;place-items:center;cursor:pointer;padding:0}
.ib:hover{background:var(--bg2);color:var(--violet);border-color:var(--line)}.ib.no:hover{color:var(--bad)}.ib.ok:hover{color:var(--mint)}
.pb{border:1px solid var(--line);background:var(--solid);color:var(--fg);border-radius:9px;padding:8px 14px;min-height:34px;cursor:pointer;font-weight:600;font-size:13px;display:inline-flex;align-items:center;gap:7px}
.pb:hover{border-color:var(--violet)}.pb.pri{background:var(--violet);border-color:var(--violet);color:#fff}.pb.ok{background:var(--mint);border-color:var(--mint);color:#06281c}.pb.no{color:var(--bad)}.pb.sm{padding:6px 12px;font-size:13px;min-height:30px}
.bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:14px}
.sortb{display:inline-flex;align-items:center;gap:6px;color:var(--muted);font-weight:700;font-size:12px}
#pmain input,#pmain select,#pmain textarea,.pmodal input,.pmodal textarea,.pmodal select{font:600 14px var(--body);background:var(--bg2);color:var(--fg);border:1.5px solid var(--line);border-radius:10px;padding:8px 11px}
#pmain input:focus,#pmain select:focus,#pmain textarea:focus,.pmodal input:focus,.pmodal textarea:focus,.pmodal select:focus{outline:2px solid color-mix(in srgb,var(--violet) 55%,transparent);border-color:var(--violet)}
#pmain textarea,.pmodal textarea{width:100%;min-height:96px;resize:vertical}
table.pt{width:100%;border-collapse:collapse}table.pt th{text-align:left;color:var(--muted);font-size:12px;text-transform:uppercase;letter-spacing:.06em;padding:8px;border-bottom:2px solid var(--line)}table.pt td{padding:10px 8px;border-bottom:1px solid var(--line);vertical-align:middle}
table.pt tr:hover td{background:color-mix(in srgb,var(--violet) 5%,transparent)}
.chart{width:100%;height:auto;max-height:340px}.pcards .chart{max-height:300px}
.chat{display:grid;gap:10px;max-height:56vh;overflow:auto;padding:4px}.msg{display:flex;gap:10px;align-items:flex-end}.msg.user{flex-direction:row-reverse}
.msg .av{width:30px;height:30px;border-radius:50%;display:grid;place-items:center;color:#fff;background:var(--coral);flex:none}.msg.agent .av{background:var(--violet)}
.bub{max-width:76%;padding:10px 14px;border-radius:16px;white-space:pre-wrap}.bub.user{background:var(--violet);color:#fff;border-bottom-right-radius:4px}.bub.agent{background:var(--solid2);border:1px solid var(--line);border-bottom-left-radius:4px}
.typing{display:inline-flex;gap:4px;padding:4px 2px}.typing b{width:7px;height:7px;border-radius:50%;background:var(--muted);animation:tp 1s infinite}.typing b:nth-child(2){animation-delay:.15s}.typing b:nth-child(3){animation-delay:.3s}@keyframes tp{0%,60%,100%{opacity:.25;transform:none}30%{opacity:1;transform:translateY(-3px)}}
.tplbody{white-space:pre-wrap;font-size:13px;line-height:1.55;background:var(--bg);border:1px solid var(--line);border-radius:10px;padding:12px 14px;max-height:260px;overflow:auto}.tplbody mark{background:color-mix(in srgb,var(--gold) 30%,transparent);color:inherit;border-radius:4px;padding:0 3px}

.rep{display:grid;gap:18px;max-width:1100px}
.rmeta{display:flex;gap:8px;flex-wrap:wrap}
.rsum{background:var(--solid);border:1px solid var(--line);border-left:5px solid var(--violet);border-radius:12px;padding:18px 22px;box-shadow:0 1px 2px var(--shadow)}
.rsum h3{margin:0 0 10px;font:700 12px var(--body);text-transform:uppercase;letter-spacing:.08em;color:var(--violet);display:flex;gap:8px;align-items:center}
.rsum ol{margin:0;padding-left:0;list-style:none;counter-item:s;display:grid;gap:16px}.rsum li{counter-increment:s;position:relative;padding-left:42px;font-size:1.04em;line-height:1.55;min-height:28px}
.rsum li .sh{font-weight:700;font-size:1.12em;line-height:1.4;max-width:78ch}.rsum li .sm{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px;align-items:center}
body #pv .rsum .sd{margin-top:4px;max-width:78ch;border:0!important;background:none!important;padding:0!important;box-shadow:none!important}body #pv .rsum .sd>summary{display:inline-block!important;padding:0!important;border:0!important;background:none!important;font:600 13px var(--body)!important;min-height:0!important}body #pv .rsum .sd p{border:0}.rsum .sd summary{cursor:pointer;font-size:.85em;color:var(--violet);font-weight:600;list-style:none}.rsum .sd summary::before{content:"+ "}.rsum .sd[open] summary::before{content:"– "}.rsum .sd p{margin:6px 0 0;line-height:1.6;color:var(--fg);opacity:.85;font-size:.95em}
.lnk{font-size:.85em;padding:1px 7px;border-radius:99px;background:color-mix(in srgb,var(--violet) 12%,transparent);color:var(--violet);text-decoration:none;white-space:nowrap;font-weight:600}.tile b{white-space:nowrap}body #pv .tile:not(:has(.ti)){grid-template-columns:minmax(0,1fr)!important}.tile:not(:has(.ti)) span{white-space:normal!important}
.kps{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:14px}
.kp{--c:var(--violet);background:var(--solid);border:1px solid var(--line);border-top:5px solid var(--c);border-radius:14px;padding:16px 18px 14px;display:grid;gap:6px;box-shadow:0 1px 2px var(--shadow)}
.kp b{font:800 38px/1 var(--body);letter-spacing:-.03em;color:var(--c);white-space:nowrap}.kp span{font-size:14.5px;line-height:1.4;font-weight:600;color:var(--fg)}.kp em{font-style:normal;display:flex;gap:6px}
.rsum .sdp{margin:5px 0 0;max-width:78ch;font-size:.95em;line-height:1.55;color:var(--muted)}.racts{border-left-color:var(--mint)}.racts h3{color:var(--mint)}
body #pv .rsum .sd{all:unset;display:block;margin-top:6px;max-width:78ch}body #pv .rsum .sd>summary{all:unset;cursor:pointer;font:600 13px var(--body);color:var(--violet)}body #pv .rsum .sd>summary::before{content:"+ "}body #pv .rsum .sd[open]>summary::before{content:"– "}
.srcsum{display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px}.srcsum>span{padding:7px 14px;border-radius:99px;background:var(--solid);border:1px solid var(--line);font-size:14px}.srcsum b{font-size:17px}
.srcgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,460px),1fr));gap:14px;align-items:start}.srcg h3{display:flex;justify-content:space-between;align-items:center;margin:0 0 8px}.srcg h3 em{font-style:normal;font-size:12px;background:var(--bg2);border-radius:99px;padding:2px 10px}
.srcg ul{list-style:none;margin:0;padding:0}.sq{display:grid;grid-template-columns:44px minmax(0,1fr) auto;gap:10px;align-items:center;padding:8px 0;border-top:1px solid var(--line)}.sq:first-child{border-top:0}.sq .st{display:grid;min-width:0}.sq .st b{font-size:14px;line-height:1.3}.sq .st a{color:var(--fg);text-decoration:none}.sq .st a:hover{text-decoration:underline}.sq small{color:var(--muted);font-size:12px}
.sc{font-size:12px;font-weight:700;white-space:nowrap}.sq .sc{padding:3px 10px;border-radius:99px}.sc-mint{color:#2a7a52;background:color-mix(in srgb,var(--mint) 18%,transparent)}.sc-gold{color:#8a6410;background:color-mix(in srgb,var(--gold) 20%,transparent)}.sc-bad{color:#a3414c;background:color-mix(in srgb,var(--bad) 14%,transparent)}
.dgrid{display:grid;gap:14px}.dgrp h3{display:flex;justify-content:space-between;margin:0 0 8px}.dgrp h3 em{font-style:normal;font-size:12px;background:var(--bg2);border-radius:99px;padding:2px 10px}.dgrp ul{list-style:none;margin:0;padding:0}
.dl{all:unset;box-sizing:border-box;width:100%;display:grid;grid-template-columns:22px minmax(0,1fr) auto;gap:10px;align-items:center;padding:10px 6px;border-top:1px solid var(--line);cursor:pointer;border-radius:8px}.dgrp li:first-child .dl{border-top:0}.dl:hover{background:var(--bg2)}.dl b{font-weight:600;font-size:15px;line-height:1.35}.dl small{color:var(--muted);font-size:12px;white-space:nowrap}
.ex{background:var(--solid);border:1px solid var(--line);border-radius:12px;overflow:hidden}.ex-r{display:grid;grid-template-columns:minmax(0,1fr) 100px 190px 90px auto;gap:10px;align-items:center;padding:6px 12px;border-top:1px solid var(--line);min-height:40px}.ex-r:hover:not(.ex-h){background:var(--bg2)}
.ex-h{border-top:0;background:var(--bg2);font:700 12px var(--body);color:var(--muted);text-transform:uppercase;letter-spacing:.05em;min-height:34px}.ex-n{all:unset;cursor:pointer;display:flex;align-items:center;gap:10px;min-width:0;font-size:14.5px;font-weight:500}.ex-n span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ex-f .ex-n{font-weight:700}.ex-f .ex-n svg,.arm-t button svg+svg{color:#e0a82e}.ex-bc+.ex,.ex-bc{margin-bottom:8px}
.ex-c{font-size:13px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ex-s{text-align:right}.ex-a{display:flex;gap:4px;align-items:center;justify-content:flex-end;min-width:40px}.ex-a select{max-width:110px;font-size:12px}
.ex-bc{display:flex;flex-wrap:wrap;gap:4px;align-items:center;margin:0 0 10px;font-size:14px}.ex-bc button{all:unset;cursor:pointer;padding:3px 8px;border-radius:8px;font-weight:600}.ex-bc button:hover{background:var(--bg2)}.ex-bc span{color:var(--muted)}
.arm-t button svg:first-child{flex:none}.arm-t button .ic{flex:none}
@media(max-width:900px){.ex-r{grid-template-columns:minmax(0,1fr) auto}.ex-r>.ex-c{display:none}.ex-h{display:none}}
.actlink .pb{font-size:16px;padding:12px 18px}.agwork{--c:var(--violet)!important;background:color-mix(in srgb,var(--violet) 8%,var(--bg))!important}
.vei-bar{display:flex;gap:10px;flex-wrap:wrap;margin:10px 0 14px}body #pv .vei-bar .cfl{display:inline-flex!important;align-items:center;gap:10px;padding:11px 20px!important;font-size:16px!important;font-weight:700;border:2px solid color-mix(in srgb,var(--c) 55%,var(--line))!important;border-radius:14px!important;background:color-mix(in srgb,var(--c) 10%,var(--solid))!important;color:var(--fg)!important;cursor:pointer;box-shadow:0 2px 0 color-mix(in srgb,var(--c) 30%,transparent)}
body #pv .vei-bar .cfl b{background:var(--c);color:#fff;border-radius:99px;padding:1px 10px;font-size:14px}body #pv .vei-bar .cfl.on{background:var(--c)!important;color:#fff!important;border-color:var(--c)!important}body #pv .vei-bar .cfl.on b{background:#fff;color:var(--c)}
.cdlg{text-align:center;justify-items:center}.cdlg .snz{justify-content:center;width:100%}.cdlg .snz .pb{text-align:center;align-items:center}.cdlg .bar{justify-content:center}
.hzsw{display:flex;gap:6px;margin:0 0 12px}.hzsw button{border:2px solid var(--line);background:var(--solid);color:var(--fg);border-radius:12px;padding:8px 16px;font:700 14px var(--body);cursor:pointer}.hzsw button.on{background:var(--violet);border-color:var(--violet);color:#fff}
.fe2-more{all:unset;cursor:pointer;color:var(--violet);font:700 13px var(--body);padding:6px 4px}.fe2-more:hover{text-decoration:underline}
.fz-trim .fe2 time,.fz-an .fe2 time{min-width:46px;white-space:nowrap}.fz-trim{grid-template-columns:repeat(4,minmax(0,1fr))!important}.fz-an{grid-template-columns:repeat(4,minmax(0,1fr))!important}
@media(max-width:900px){.fz-trim,.fz-an{grid-template-columns:repeat(2,minmax(0,1fr))!important}}
.freet{margin:0 0 14px;max-width:none;width:100%}.freet h3{display:flex;align-items:center;gap:8px}.freet .n{font-size:12px;background:var(--bg2);border-radius:99px;padding:1px 9px}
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
.recos{display:grid;grid-template-columns:1fr;gap:8px}.reco>summary{list-style:none;cursor:pointer;display:grid;grid-template-columns:auto 1fr auto;gap:10px;align-items:center}.reco>summary::-webkit-details-marker{display:none}.reco[open]{background:color-mix(in srgb,var(--c) 6%,var(--bg))}
.reco{--c:var(--violet);border:1px solid var(--line);border-left:5px solid var(--c);border-radius:12px;padding:14px 16px;background:var(--bg);display:grid;gap:9px;align-content:start}
.reco .rh{display:flex;gap:10px;align-items:flex-start}.reco .rp{background:var(--c);color:#fff;font-weight:700;font-size:12px;border-radius:7px;padding:3px 8px}.reco .rh b{line-height:1.35}
.reco .rw{display:grid;grid-template-columns:96px 1fr;gap:10px;font-size:13.5px;line-height:1.5}.reco .rw span{color:var(--muted);font-weight:700;font-size:12px;text-transform:uppercase;letter-spacing:.06em;padding-top:2px}
a.cite,span.cite{display:inline-grid;place-items:center;min-width:26px;height:19px;padding:0 5px;margin:0 1px;border-radius:6px;font-size:12px;font-weight:700;color:var(--blue);background:color-mix(in srgb,var(--blue) 13%,transparent);text-decoration:none;vertical-align:1px}
a.cite:hover{background:var(--blue);color:#fff}tr.flash td{background:color-mix(in srgb,var(--gold) 30%,transparent)!important;transition:background 2s}
.legend2{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
@media print{.rsec,.rsum,.reco{break-inside:avoid;box-shadow:none}.tscroll{overflow:visible}.tscroll table{min-width:0}}
.syn{--sf:#0B2545;--sm:#5B6B80;--sa:#0B6FD9;--ss:#fff;--sbg:#F3F8FE;--sl:#D5E2F2;--sh:rgba(11,37,69,.08);--ok:#11703A;--okb:#E3F6EA;--wait:#94490A;--waitb:#FDEFD8;--info:#0A4FA6;--infob:#E3F0FE;--neu:#4B5B70;--neub:#EAEFF5;--bad:#C8323A;--badb:#FDECEE;font-family:'Plus Jakarta Sans',var(--body);color:var(--sf);display:grid;gap:12px;font-size:14px;line-height:1.4}
:root[data-theme="dark"] .syn{--sf:#E8F0FA;--sm:#A9B8CB;--sa:#5AA5F5;--ss:#13233A;--sbg:#0D1A2C;--sl:#2A3E5A;--sh:rgba(0,0,0,.35);--ok:#6EDC95;--okb:#12382A;--wait:#F2B35E;--waitb:#3C2A12;--info:#8CC1FF;--infob:#12304F;--neu:#B7C4D4;--neub:#23344B;--bad:#FF9096;--badb:#431B22}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]) .syn{--sf:#E8F0FA;--sm:#A9B8CB;--sa:#5AA5F5;--ss:#13233A;--sbg:#0D1A2C;--sl:#2A3E5A;--sh:rgba(0,0,0,.35);--ok:#6EDC95;--okb:#12382A;--wait:#F2B35E;--waitb:#3C2A12;--info:#8CC1FF;--infob:#12304F;--neu:#B7C4D4;--neub:#23344B;--bad:#FF9096;--badb:#431B22}}
.syn *{box-sizing:border-box}.syn-t-ok{--c:var(--ok);--cb:var(--okb)}.syn-t-wait{--c:var(--wait);--cb:var(--waitb)}.syn-t-info{--c:var(--info);--cb:var(--infob)}.syn-t-neu{--c:var(--neu);--cb:var(--neub)}.syn-t-bad{--c:var(--bad);--cb:var(--badb)}
.syn-band{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-height:30px}.syn-sp{flex:1}.syn-bb{display:flex;gap:6px}
.syn-tag{display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:700;line-height:1;border-radius:99px;padding:5px 10px;color:var(--c);background:var(--cb);white-space:nowrap;flex:none}
.syn-btn{font:700 12px/1 var(--body);font-family:inherit;color:var(--sa);background:var(--ss);border:1px solid var(--sl);border-radius:12px;padding:8px 12px;cursor:pointer;min-height:32px}.syn-btn:hover{border-color:var(--sa);box-shadow:0 2px 8px var(--sh)}
.syn-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;align-items:stretch}
.syn-card{background:var(--ss);border:1px solid var(--sl);border-radius:18px;padding:12px 14px;box-shadow:0 2px 10px var(--sh);display:flex;flex-direction:column;gap:8px;min-width:0}
.syn-card>h3{margin:0;font:700 15px/1.2 var(--body);font-family:inherit;color:var(--sf);display:flex;align-items:center;gap:8px;text-transform:none;letter-spacing:0}.syn-card>h3 .pi{color:var(--sa)}
.syn-n{margin-left:auto;font-size:12px;font-weight:700;color:var(--sm);background:var(--neub);border-radius:99px;padding:3px 9px}
.syn-list{display:grid;gap:4px}
.syn-item,.syn-d{border:1px solid var(--sl);border-radius:12px;background:var(--ss);transition:box-shadow .15s,border-color .15s}.syn-item{border-left:4px solid var(--c)}
.syn-item:hover,.syn-d:hover{box-shadow:0 3px 12px var(--sh);border-color:var(--c,var(--sa))}.syn-item[open],.syn-d[open]{box-shadow:0 3px 12px var(--sh)}
.syn-item>summary,.syn-d>summary{list-style:none;cursor:pointer;display:flex;align-items:center;gap:10px;min-height:36px;padding:4px 10px;border-radius:12px}
.syn-item>summary::-webkit-details-marker,.syn-d>summary::-webkit-details-marker{display:none}
.syn-item>summary:focus-visible,.syn-d>summary:focus-visible,.syn-kpi:focus-visible,.syn-btn:focus-visible,.syn-seg button:focus-visible,.syn-cite:focus-visible{outline:3px solid var(--sa);outline-offset:2px}
.syn-ic{width:28px;height:28px;flex:none;border-radius:9px;display:grid;place-items:center;color:var(--c);background:var(--cb)}
.syn-st,.syn-dt{flex:1;min-width:0;font-weight:600;font-size:14px;line-height:1.3}
.syn-chev{flex:none;color:var(--sm);display:grid;transition:transform .15s}details[open]>summary>.syn-chev{transform:rotate(90deg)}
.syn-body{padding:2px 12px 10px 48px;display:grid;gap:8px;font-size:13.5px;line-height:1.55}.syn-d>.syn-body{padding-left:12px}.syn-body p{margin:0}
.syn-src{display:flex;gap:6px;flex-wrap:wrap;align-items:center}.syn-src span,.syn-row span{font-size:12px;font-weight:700;color:var(--sm)}
.syn-cite,.syn .cite{display:inline-flex;align-items:center;font-size:12px;font-weight:700;color:var(--sa);background:var(--infob);border-radius:8px;padding:2px 7px;text-decoration:none}.syn-cite:hover,.syn .cite:hover{background:var(--sa);color:#fff}
.syn-row{display:grid;grid-template-columns:84px minmax(0,1fr);gap:10px}.syn-more .syn-list{padding:2px 12px 10px}.syn-more .syn-row b{font-size:15px}
.syn-tiles{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-rows:1fr;gap:8px;flex:1}
.syn-kpi{font:inherit;color:var(--sf);text-align:left;cursor:default;border:1px solid var(--sl);border-left:4px solid var(--c);border-radius:12px;background:var(--cb);padding:8px 12px;display:grid;grid-template-columns:auto 1fr;grid-template-rows:auto auto;column-gap:10px;row-gap:0;align-items:center;align-content:center;min-width:0;min-height:56px}
button.syn-kpi{cursor:pointer;transition:box-shadow .15s,transform .15s}button.syn-kpi:hover{box-shadow:0 4px 14px var(--sh);transform:translateY(-1px)}
.syn-kpi .syn-ic{grid-row:1/3;background:var(--ss);width:34px;height:34px}.syn-kpi b{font:800 21px/1.15 var(--body);font-family:inherit;color:var(--c);overflow-wrap:anywhere;letter-spacing:-.02em}.syn-kl{font-size:12px;font-weight:600;color:var(--sf)}
.syn-seg{display:flex;gap:4px;background:var(--sbg);border-radius:12px;padding:4px;overflow-x:auto;scrollbar-width:none}.syn-seg::-webkit-scrollbar{display:none}
.syn-seg button{flex:1;font:700 13px/1.2 var(--body);font-family:inherit;color:var(--sm);background:none;border:0;border-radius:9px;padding:9px 12px;cursor:pointer;white-space:nowrap;min-height:36px}
.syn-seg button:hover{color:var(--sf)}.syn-seg button[aria-selected="true"]{background:var(--ss);color:var(--sa);box-shadow:0 1px 6px var(--sh)}
.syn-panel{display:grid;gap:8px;align-content:start;font-size:13.5px;line-height:1.55}.syn-panel[hidden]{display:none}.syn-panel p{margin:0}.syn-panel ul{margin:0;padding-left:18px;display:grid;gap:4px}.syn-pt{display:none}
.syn-note{display:flex;gap:10px;align-items:flex-start;border-radius:12px;padding:10px 12px;color:var(--c);background:var(--cb);font-weight:600}.syn-note div{color:var(--sf)}
.syn-charts{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px}.syn-chart h4{margin:0 0 6px;font-size:13px}
.syn-dec{min-height:310px}.syn-ana{contain:size}.syn-ana .syn-panel{flex:1;min-height:0;overflow:auto;align-content:start;padding-right:2px}.syn-ana .syn-panel:focus-visible{outline:3px solid var(--sa);outline-offset:2px}
.syn-cols{grid-template-columns:repeat(2,minmax(0,1fr))}.syn-cols .syn-d>summary{align-items:center;padding:4px 10px;min-height:34px}.syn-cols .syn-dt{font-size:13px}.syn-cols .syn-tag{margin-top:1px}
.syn-chart svg{max-height:130px;width:auto;max-width:100%}.syn-charts{grid-template-columns:repeat(2,minmax(0,1fr))}
.syn-leg{margin:0;font-size:12px;color:var(--sm)}
@media (max-width:760px){.syn-ana{contain:none}.syn-ana .syn-panel{overflow:visible}.syn-dec{min-height:0}.syn-cols{grid-template-columns:1fr}.syn-charts{grid-template-columns:1fr}.syn-grid{grid-template-columns:minmax(0,1fr)}.syn-tiles{flex:none}.syn-item>summary,.syn-d>summary{flex-wrap:wrap}.syn-st,.syn-dt{flex-basis:calc(100% - 80px)}.syn-body{padding-left:12px}.syn-row{grid-template-columns:1fr;gap:2px}.syn-band .syn-tag{font-size:12px}}
#pmain:has(.syn){padding-top:14px;padding-bottom:20px}#pmain:has(.syn) .ph{margin-bottom:0}#pmain:has(.syn) .sub{display:none}#pmain:has(.syn) .ph{margin-bottom:6px}
@media print{.syn-ana{contain:none}.syn-ana .syn-panel{overflow:visible}.syn-dec{min-height:0}.syn-panel[hidden]{display:grid!important}.syn-pt{display:block;margin:8px 0 0;font-size:14px}.syn-grid{grid-template-columns:1fr}.syn-card,.syn-item,.syn-d,.syn-kpi{break-inside:avoid;box-shadow:none}.syn-chev{display:none}}

.slw{container-type:inline-size;aspect-ratio:16/9;position:relative;width:100%;border-radius:10px;overflow:hidden;box-shadow:0 2px 14px rgba(0,0,0,.25);background:#fff}
.fsl{margin:4px 0 0;padding-left:18px}.fsl li{margin:3px 0}.hrow{margin:6px 0}.hrow b{font-size:12px;color:var(--muted)}
.dch{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}.dcb{display:flex;flex-direction:column;align-items:flex-start;gap:2px;text-align:left;border-left:4px solid var(--gold)}.dcb:hover{background:color-mix(in srgb,var(--gold) 14%,var(--card,#fff))}
.chls{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.chl{display:inline-flex;align-items:center;gap:5px;border:1px solid var(--violet,#6b46e5);color:var(--violet,#6b46e5);background:#fff;border-radius:999px;padding:4px 10px;font:700 12px var(--body);cursor:pointer}.chl:hover{background:var(--violet,#6b46e5);color:#fff}
.pwrap:has(.agw){max-width:1560px}.pwrap:has(.agw) .ph{margin-bottom:8px}.pwrap:has(.agw) .ph .sub{display:none}.pwrap:has(.agw) .ph h2{font-size:20px}
.agw{grid-template-columns:230px minmax(0,1fr)!important;height:calc(100dvh - 232px)!important;max-height:none!important;min-height:520px}.agw .agt{padding:14px 18px}.agw .agt .chat{font-size:15px}.agw .agt .bub{max-width:78%}
.agw .agi{padding:6px 10px}.agw .agh{padding-bottom:6px;margin-bottom:4px}
@media(max-width:760px){.agw{height:calc(100dvh - 330px)!important}}
.tg.li{--c:#0A66C2;background:color-mix(in srgb,#0A66C2 12%,transparent)}
.sl{position:absolute;inset:0;font-size:1.55cqw;display:flex;flex-direction:column;padding:5cqw 6cqw 3.4cqw;background:var(--bg);color:var(--fg);font-family:var(--fb);line-height:1.35;--ico:var(--ac)}
.sl h1,.sl h2,.sl h3,.sl p,.sl ul{margin:0}.sl h2{font:var(--fhw) 2.4em/1.1 var(--fh);color:var(--hc);text-transform:var(--tt);letter-spacing:var(--ls);margin-bottom:.9em}
.sl h1{font:var(--fhw) 4.1em/1.05 var(--fh);color:var(--hc);text-transform:var(--tt);letter-spacing:var(--ls)}.sl h3{font:700 1.18em/1.2 var(--fh2);color:var(--c3)}
.sl footer{margin-top:auto;display:flex;justify-content:space-between;font-size:.62em;opacity:.8;padding-top:.8em}
.sl .big{font-size:1.9em;line-height:1.3;font-weight:600;max-width:34em}.sl .cap{margin-top:auto;font-size:.95em;opacity:.9;padding-top:.8em}
.sl .lg{height:3.4em;width:auto;display:block;background:#fff;border-radius:.7em;padding:.35em .8em}.sl .wm{font:800 1.6em var(--fh2);letter-spacing:-.02em;background:#fff;border-radius:99px;padding:.15em .7em;display:inline-block}.wm i{font-style:normal;color:#1A73E8}.wm b{color:#43B02A}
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
.rail{display:grid;gap:8px;max-height:72vh;overflow:auto;padding-right:4px}.rt{position:relative;border:2px solid transparent;border-radius:12px;cursor:pointer}.rt.on{border-color:var(--violet)}.rt span{position:absolute;left:5px;top:3px;z-index:2;font-size:12px;font-weight:700;background:rgba(0,0,0,.55);color:#fff;border-radius:6px;padding:0 5px}
.mini{pointer-events:none}.stage{display:grid;gap:10px}.sbar{display:flex;gap:6px;align-items:center}
.swg{display:grid;gap:8px}.sw2{display:flex;align-items:center;gap:10px;font-weight:600}.sw2 i{width:28px;height:28px;border-radius:8px;border:1px solid var(--line)}.sw2 small{color:var(--muted);margin-left:auto}.plist{margin:0;padding-left:20px;display:grid;gap:6px;line-height:1.5}
.present{position:fixed;inset:0;background:#000;z-index:100;display:grid;place-items:center}.pstage{width:min(100vw,calc(100vh * 16 / 9))}.pstage .slw{border-radius:0;box-shadow:none}.phud{position:fixed;bottom:14px;left:50%;transform:translateX(-50%);display:flex;gap:10px;align-items:center;background:rgba(20,20,30,.8);color:#fff;border-radius:99px;padding:6px 12px;opacity:.25;transition:.2s}.phud:hover{opacity:1}.pnotes{position:fixed;left:14px;bottom:14px;max-width:360px;background:rgba(20,20,30,.85);color:#fff;border-radius:10px;padding:10px 14px;font-size:13px;opacity:.25}.pnotes:hover{opacity:1}
#deckprint{display:none}
@media(max-width:900px){.deckw{grid-template-columns:1fr}.rail{grid-auto-flow:column;grid-auto-columns:150px;max-height:none;overflow-x:auto}}
@media print{@page{size:297mm 167mm;margin:0}body.pd #app,body.pd .pmodal,body.pd .ptoast{display:none!important}body.pd #deckprint{display:block}body.pd #deckprint .slw{width:297mm;height:167mm;border-radius:0;box-shadow:none;page-break-after:always;break-after:page}body.pd{background:#fff;overflow:visible}}
.bub small{display:block;opacity:.7;font-size:12px;margin-top:4px}
.empty{color:var(--muted);padding:22px;text-align:center;border:1.5px dashed var(--line);border-radius:14px}
.alertb{display:flex;gap:10px;align-items:center;padding:12px 16px;border-radius:14px;margin-bottom:14px;font-weight:700;color:var(--bad);background:color-mix(in srgb,var(--bad) 12%,transparent);border:1.5px solid color-mix(in srgb,var(--bad) 40%,transparent)}
.pmodal{position:fixed;inset:0;background:rgba(8,6,24,.6);backdrop-filter:blur(3px);display:grid;place-items:center;z-index:60;padding:14px}
.pmodal>form{background:var(--solid);border:1px solid var(--line);border-top:4px solid var(--c,var(--violet));border-radius:14px;padding:22px;width:min(560px,100%);max-height:90dvh;overflow:auto;display:grid;gap:12px;box-shadow:0 20px 60px rgba(0,0,0,.45)}
.pmodal h3{margin:0;display:flex;align-items:center;gap:10px;font:700 17px var(--body)}.pmodal label{display:grid;gap:4px;font-size:12px;color:var(--muted);font-weight:700}
.seg{display:flex;gap:6px;flex-wrap:wrap}.seg button{flex:1;justify-content:center}
.sgh{font-size:14px;padding-bottom:4px;border-bottom:1px solid rgba(120,100,200,.25)}.sgh b{color:var(--violet)}
.wgs{overflow-x:auto}@media(max-width:760px){.wgh,.wgb{min-width:0!important}.wgh>div{font-size:11px!important;padding:4px 0!important;overflow:hidden}.wgh .ld{padding:1px 4px!important;font-size:10px!important}.wgb .wge{font-size:10px!important;padding:3px 3px!important}.wgb .cts,.wgb .ctc{display:none!important}}.wgh,.wgb{display:grid;min-width:480px}.wgh>div{padding:4px 6px;text-align:center;font-size:12px;text-transform:capitalize}.wgh>div.now b{color:var(--violet)}.wgb{position:relative}.wgt{position:relative}.wgt span{position:absolute;right:6px;font-size:12px;opacity:.7}.wgc{position:relative;border-left:1px solid rgba(120,100,200,.2);background-image:linear-gradient(rgba(120,100,200,.16) 1px,transparent 1px)}.wgc.now{background-color:color-mix(in srgb,var(--violet) 6%,transparent)}.wge{position:absolute;overflow:hidden;cursor:pointer;border-radius:8px;padding:3px 6px;font-size:12px;line-height:1.25;background:color-mix(in srgb,var(--blue) 22%,var(--solid,#fff));border-left:3px solid var(--blue);box-sizing:border-box}.wge:hover{filter:brightness(.96)}.wge small{display:block;opacity:.8}.wge b{display:block}.wge span{display:block;opacity:.8}.wge.ad{position:static;margin-top:3px;padding:2px 6px;font-size:12px}
.wkc{display:grid;gap:6px}.wkd{display:grid;grid-template-columns:64px 1fr;gap:8px;align-items:start;padding:6px 8px;border-radius:10px;background:color-mix(in srgb,var(--violet) 6%,transparent)}.wkd.now{outline:2px solid color-mix(in srgb,var(--violet) 55%,transparent)}.wkd b{font-size:12px;text-transform:capitalize}.wkl{display:grid;gap:4px;min-height:20px}.wke{cursor:pointer;font-size:13px;padding:3px 8px;border-radius:8px;background:color-mix(in srgb,var(--blue) 14%,transparent)}.wke small{opacity:.75}.wke:hover{background:color-mix(in srgb,var(--blue) 24%,transparent)}
.fab{position:fixed;right:26px;bottom:26px;width:54px;height:54px;border-radius:50%;border:0;background:var(--violet);color:#fff;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,.28);z-index:45;display:grid;place-items:center}
.fab:hover{filter:brightness(1.1)}
.ctxm{position:fixed;z-index:90;background:var(--solid,#fff);border:1px solid var(--line);border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,.25);padding:6px;display:grid;min-width:180px}.ctxm button{border:0;background:none;text-align:left;padding:10px 14px;font:inherit;font-size:14px;font-weight:600;border-radius:8px;cursor:pointer;color:var(--fg)}.ctxm button:hover{background:color-mix(in srgb,var(--violet) 12%,transparent)}.ctxm .bad{color:#c0392b}
.ptoast{position:fixed;left:50%;bottom:28px;transform:translateX(-50%);background:var(--fg);color:var(--bg);padding:10px 18px;border-radius:99px;font-weight:700;z-index:80;box-shadow:0 6px 20px rgba(0,0,0,.35)}
/* calendrier */
.cal-wrap{display:grid;grid-template-columns:minmax(0,1fr) 330px;gap:16px;align-items:start}
.cal-top{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:12px}.cal-top h3{margin:0 8px;font:700 20px var(--body);text-transform:capitalize;min-width:170px;color:var(--fg);letter-spacing:0}
.cal{display:grid;border:1px solid var(--line);border-radius:12px;overflow:hidden;background:var(--solid);box-shadow:0 1px 2px var(--shadow)}
.cal .dh{padding:8px 4px;font-size:12px;color:var(--muted);text-align:center;font-weight:700;border-bottom:1.5px solid var(--line);background:var(--bg2);text-transform:uppercase;letter-spacing:.05em}
.cd{min-height:108px;border-right:1px solid var(--line);border-bottom:1px solid var(--line);padding:5px;cursor:pointer;display:flex;flex-direction:column;gap:3px;overflow:hidden;min-width:0}
.cd.out{opacity:.4}.cd.we{background:color-mix(in srgb,var(--muted) 7%,transparent)}.cd.sel{outline:2px solid var(--violet);outline-offset:-2px}
.cd .n{font-size:12px;font-weight:700;align-self:flex-start;padding:1px 7px}.cd.today .n{background:var(--violet);color:#fff;border-radius:99px}
.cch{--c:var(--violet);font-size:12px;font-weight:700;border-radius:6px;padding:1px 6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;border-left:3px solid var(--c);background:color-mix(in srgb,var(--c) 17%,transparent);line-height:1.55}
.cch.done{text-decoration:line-through;opacity:.5}.more{font-size:12px;color:var(--muted);font-weight:700;padding-left:4px}
.legend{display:flex;gap:14px;font-size:12px;color:var(--muted);font-weight:700;flex-wrap:wrap;margin-bottom:10px}.legend i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:5px}
.dayp{position:sticky;top:0}.dot{width:10px;height:10px;border-radius:3px;flex:none;background:var(--c)}
/* interlocuteurs */
.ctbar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px}.ctbar input[type=search]{flex:1;min-width:200px}
.ct{border-bottom:1px solid var(--line)}.ct summary{display:grid;grid-template-columns:40px minmax(150px,1.1fr) minmax(0,2fr) minmax(0,1.3fr) auto;gap:12px;align-items:center;padding:9px 6px;cursor:pointer;list-style:none}
.ct summary::-webkit-details-marker{display:none}.ct summary:hover,.ct[open] summary{background:var(--bg2)}.ct .nm{font-weight:700}.ct .m{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ct .bd{padding:6px 12px 14px 58px;display:grid;gap:8px}
.av2{--c:var(--violet);width:36px;height:36px;border-radius:50%;display:grid;place-items:center;font-weight:700;font-size:13px;color:var(--c);background:color-mix(in srgb,var(--c) 18%,transparent);border:1.5px solid color-mix(in srgb,var(--c) 45%,transparent)}
.gh{margin:20px 0 4px;font:700 12px var(--body);text-transform:uppercase;letter-spacing:.08em;color:var(--muted)}
/* réglages */
.set-wrap{display:grid;grid-template-columns:200px minmax(0,1fr);gap:24px}
@media(min-width:99999px){.scard{display:grid;grid-template-columns:1fr 1fr;column-gap:56px}.scard>header,.scard>.srow:has(.chips),.scard>.srow:has(textarea){grid-column:1/-1}}
.set-nav{position:sticky;top:0;align-self:start;display:grid;gap:3px}.set-nav button{border:0;background:none;color:var(--muted);text-align:left;padding:9px 12px;border-radius:10px;cursor:pointer;font-weight:700;display:flex;gap:10px;align-items:center}.set-nav button:hover{background:var(--bg2);color:var(--fg)}
.scard{background:var(--solid);border:1px solid var(--line);border-radius:12px;padding:4px 22px 8px;margin-bottom:18px;box-shadow:0 1px 2px var(--shadow);scroll-margin-top:10px}
.scard{max-width:1280px}.scard>header{display:flex;align-items:center;gap:12px;padding:16px 0 10px;border-bottom:1px solid var(--line)}.scard>header i{width:36px;height:36px;border-radius:9px;display:grid;place-items:center;color:var(--c,var(--violet));background:color-mix(in srgb,var(--c,var(--violet)) 14%,transparent)}
.scard>header h3{margin:0;font:700 16px var(--body);color:var(--fg);text-transform:none;letter-spacing:0}.scard>header p{margin:0;color:var(--muted);font-size:12px}
.srow{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:20px;align-items:center;padding:14px 0;border-bottom:1px solid color-mix(in srgb,var(--line) 60%,transparent)}.srow:last-child{border:0}
.srow b{display:block}.hint{display:block;color:var(--muted);font-size:12px;font-weight:600;margin-top:2px}.sc{display:flex;gap:8px;align-items:center;flex-wrap:wrap;justify-content:flex-end}.srow.col{grid-template-columns:1fr}.srow.col .sc{justify-content:flex-start}
.segc{display:inline-flex;background:var(--bg2);border:1.5px solid var(--line);border-radius:11px;padding:3px;gap:2px}.segc button{border:0;background:none;padding:6px 13px;border-radius:8px;cursor:pointer;font-weight:700;color:var(--muted);font-size:13px}.segc button[aria-pressed="true"]{background:var(--violet);color:#fff}
.sw{position:relative;display:inline-block;width:46px;height:26px}.sw input{opacity:0;width:0;height:0;position:absolute}.sw i{position:absolute;inset:0;border-radius:99px;background:var(--line);transition:.2s;cursor:pointer}
.sw i::after{content:"";position:absolute;left:3px;top:3px;width:20px;height:20px;border-radius:50%;background:#fff;transition:.2s;box-shadow:0 1px 4px rgba(0,0,0,.3)}.sw input:checked+i{background:var(--mint)}.sw input:checked+i::after{transform:translateX(20px)}.sw input:disabled+i{opacity:.6;cursor:not-allowed}
.chips{display:flex;gap:7px;flex-wrap:wrap}.chips label{display:inline-flex;align-items:center;gap:6px;font-size:13px;color:var(--fg);padding:5px 11px;border-radius:99px;border:1.5px solid var(--line);cursor:pointer;background:var(--bg2)}.chips label:has(input:checked){background:color-mix(in srgb,var(--violet) 18%,transparent);border-color:var(--violet)}.chips input{accent-color:var(--violet)}
.stat{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:700;border-radius:99px;padding:4px 12px}.stat.on{color:var(--mint);background:color-mix(in srgb,var(--mint) 15%,transparent)}.stat.off{color:var(--muted);background:var(--bg2)}
.tl{list-style:none;display:flex;gap:18px;flex-wrap:wrap;padding:0;margin:6px 0}.tl li{display:flex;align-items:center;gap:7px;color:var(--muted);font-weight:700}.tl li span{width:12px;height:12px;border-radius:50%;border:2px solid var(--line)}.tl li.on{color:var(--fg)}.tl li.on span{background:var(--mint);border-color:var(--mint)}.how{padding-left:20px;display:grid;gap:6px}
.funnel{display:flex;gap:10px;flex-wrap:wrap;margin:0 0 14px}.fn{border:1.5px solid var(--line);border-top:4px solid var(--c);background:var(--solid);border-radius:12px;padding:10px 16px;min-width:112px;display:grid;gap:2px;text-align:left;cursor:pointer;color:var(--fg);font:inherit}.fn b{font-size:22px;line-height:1.1}.fn span{font-size:12px;font-weight:700;color:var(--muted)}.fn:hover{border-color:var(--c)}.fn.on{background:color-mix(in srgb,var(--c) 13%,var(--solid));border-color:var(--c)}
.prow{display:grid;grid-template-columns:44px minmax(0,1.3fr) minmax(0,1.7fr) 168px auto;gap:14px;align-items:center;padding:12px 2px;border-bottom:1px solid color-mix(in srgb,var(--line) 70%,transparent)}.prow:last-child{border-bottom:0}.prow .pm,.prow .pd{display:grid;gap:2px;min-width:0}.prow .pm b{cursor:pointer}.prow .pm b:hover{color:var(--violet)}.prow .pst{border-radius:99px;font-weight:700;padding:7px 12px;border:1.5px solid var(--c);color:var(--c);background:color-mix(in srgb,var(--c) 10%,transparent)}.prow .pa{display:flex;gap:6px;align-items:center;justify-content:flex-end}
@media(max-width:900px){.prow{grid-template-columns:44px minmax(0,1fr);gap:8px 12px}.prow .pd,.prow .pst,.prow .pa{grid-column:2/-1;justify-content:flex-start}}
.pipe{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:12px}.more{text-align:center;padding:8px 0}.pcol{background:var(--bg2);border:1px solid var(--line);border-top:3px solid var(--c);border-radius:12px;padding:10px;display:grid;gap:8px;align-content:start}.pcol h4{display:flex;justify-content:space-between;font-size:12px;text-transform:uppercase;letter-spacing:.06em;color:var(--muted)}.pcard{background:var(--solid);border:1px solid var(--line);border-left:3px solid var(--c);border-radius:10px;padding:10px;display:grid;gap:6px}
.tg.src{max-width:min(300px,100%);text-decoration:none;cursor:pointer}.tg.src:hover{border-color:var(--violet)}.tg{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#pmain .cal-wrap>*,#pmain .twocol>*,#pmain .pc,#pmain .tile,#pmain .row .t{min-width:0}
#pmain .bar{flex-wrap:wrap}
#pmain .rep,#pmain .rep>*{min-width:0;max-width:100%}
@media(max-width:760px){#pmain table.rt{display:block;overflow-x:auto;max-width:100%}}
#pmain .tg{max-width:100%}#pmain .tags,#pmain .row{min-width:0}
#pmain .tiles{grid-template-columns:repeat(auto-fit,minmax(min(100%,150px),1fr))}
@media(max-width:760px){#pmain input,#pmain select{min-width:0;max-width:100%}}
details.rsec>summary{cursor:pointer;list-style:none}details.rsec>summary::-webkit-details-marker{display:none}details.rsec>summary h3{display:flex;align-items:center;gap:10px;margin:0}details.rsec>summary h3::after{content:"▾";margin-left:auto;color:var(--muted);font-size:14px}details.rsec[open]>summary h3::after{content:"▴"}details.rsec{border:1px solid var(--line);border-radius:12px;padding:12px 18px;background:var(--solid);margin-bottom:10px}details.rsec[open]{padding-bottom:18px}
body:has(#pv:not([hidden])) .toast{left:24px;right:auto;bottom:24px;transform:none;width:min(380px,calc(100vw - 48px))}
.step{padding:12px 0}.step .num{width:32px;height:32px;border-radius:50%;display:grid;place-items:center;font-weight:800;color:#fff;background:var(--c);flex:none}.step .t b{font-size:16px}.clamp2{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}details.tpl{margin:8px 0}details.tpl summary{cursor:pointer;font-weight:700;color:var(--violet)}details.tpl .tplbody{max-height:none;overflow:visible;margin-top:8px}
.post{white-space:pre-wrap;line-height:1.65;font-size:15px;max-height:none;overflow:visible}.grp{margin:18px 0 8px}.cards2{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,560px),1fr));gap:16px;align-items:start}
.twocol{grid-template-columns:minmax(0,1.6fr) minmax(0,1fr)}
@media(max-width:900px){.cal-wrap{grid-template-columns:1fr}.twocol{grid-template-columns:minmax(0,1fr)}.dayp{position:static}.set-wrap{grid-template-columns:1fr}.set-nav{position:static;grid-auto-flow:column;overflow:auto}}
@media(max-width:760px){#pv{grid-template-columns:1fr;grid-template-rows:auto 1fr}#pnav{flex-direction:row;overflow:auto;border-right:0;border-bottom:2px solid var(--line);padding:8px}#pnav .gl,#pnav .proj{display:none}#pnav button{white-space:nowrap}
.cd{min-height:56px}.cch{font-size:0;height:5px;padding:0;border-left-width:0;border-radius:99px}.cal .dh{font-size:12px}.ct summary{grid-template-columns:40px 1fr auto}.ct summary .m,.ct summary .tg{grid-column:2/-1}.ct .bd{padding-left:12px}.fab{right:16px;bottom:16px}.srow{grid-template-columns:1fr}.sc{justify-content:flex-start}}
@media print{body{overflow:visible}#top,#pnav,.noprint,#layer,.fab,.ib{display:none!important}#app{display:block;height:auto}#pv{display:block;background:#fff;color:#000}#pmain{overflow:visible;padding:0}.pc,.tile{break-inside:avoid;border-color:#bbb;background:#fff;color:#000;box-shadow:none}}
`;
document.head.appendChild(css);


const css2 = document.createElement("style");
css2.textContent = `
#pv{display:flex;flex-direction:column;grid-template-columns:none}
#phead{background:var(--solid);border-bottom:1px solid var(--line);position:relative;z-index:5}
.ptop{display:flex;align-items:center;gap:18px;padding:0 clamp(12px,2.4vw,28px);overflow:hidden}
.ptop .proj{display:flex;align-items:center;gap:10px;font-weight:700;padding:10px 0;white-space:nowrap}
.plogo{height:34px;width:auto;display:block}.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}.ptop .proj i{width:30px;height:30px;border-radius:8px;display:grid;place-items:center;background:var(--violet);color:#fff;font-style:normal}
.ptabs{display:flex;gap:2px;overflow-x:auto;scrollbar-width:none;flex:1}.ptabs::-webkit-scrollbar{display:none}
.ptabs button{border:0;background:none;color:var(--muted);padding:14px 14px;cursor:pointer;font-weight:600;font-size:14px;display:flex;align-items:center;gap:8px;border-bottom:3px solid transparent;margin-bottom:-1px;white-space:nowrap}
.ptabs button:hover{color:var(--fg)}.ptabs button[aria-selected="true"]{color:var(--violet);border-bottom-color:var(--violet)}
.ptabs .n,.psub .n{font-size:12px;border-radius:99px;padding:0 7px;color:#fff;background:var(--c,var(--coral));font-weight:700}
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
.ctr{display:grid;grid-template-columns:40px minmax(170px,1.3fr) minmax(0,1.2fr) 150px 250px 108px;gap:12px;align-items:center;padding:9px 8px;border-bottom:1px solid var(--line);cursor:pointer;border-radius:8px}
.ctr:hover,.ctr:focus-visible{background:var(--bg2);outline:none}.ctr .nm{display:grid;font-weight:700;min-width:0}.ctr .nm .m{font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ctr .org{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ctr .ra{display:flex;gap:2px}.ctr .tg-col{min-width:0;display:flex;justify-content:flex-start;align-items:center}.ctr .ra{display:grid;grid-template-columns:repeat(3,32px);gap:2px;justify-content:end}.ib0{width:32px;height:32px}.tg{vertical-align:middle;white-space:nowrap}
.fiche{background:var(--solid);border:1px solid var(--line);border-top:4px solid var(--c,var(--violet));border-radius:14px;width:min(860px,100%);max-height:92dvh;overflow:auto;box-shadow:0 20px 60px rgba(0,0,0,.45)}
.fiche>header{display:flex;gap:16px;align-items:center;padding:20px 22px 12px}.fiche .fh{flex:1;min-width:0}.fiche h3{margin:0;font:600 22px var(--body);letter-spacing:-.01em;text-transform:none;color:var(--fg)}.fiche h3 b{font-weight:800}
.av2.big{width:64px;height:64px;font-size:22px}.fx{display:flex;gap:2px}
.pager{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding:12px 4px 4px}.pgb{display:inline-flex;gap:6px;align-items:center}.pgb .pb{min-width:34px;justify-content:center;padding:6px 8px}.pgb .pb:disabled{opacity:.4;cursor:default}.pgr td{padding:6px 10px!important;border:0!important}
.agw{display:grid;grid-template-columns:260px minmax(0,1fr);gap:14px;align-items:start}.agl{display:grid;gap:6px}
.agi{display:flex;align-items:center;gap:10px;padding:9px 10px;border:1px solid var(--line);border-left:4px solid var(--c);border-radius:12px;background:var(--solid);cursor:pointer;text-align:left;color:var(--fg)}.agi.on{background:color-mix(in srgb,var(--c) 14%,var(--solid));border-color:var(--c)}
.agn{display:grid;flex:1;min-width:0}.agn .m{font-size:12px}.agh{display:flex;align-items:center;gap:12px;padding-bottom:10px;border-bottom:1px solid var(--line);margin-bottom:10px}.agh div{display:grid}
.face{flex:none;border-radius:50%}.agq{margin:8px 0 0;gap:6px}.agq .pb{font-weight:500}
@media(max-width:760px){.agw{grid-template-columns:1fr}.agl{display:flex;overflow-x:auto;gap:8px}.agi{min-width:190px}}
.pwrap{max-width:1180px;margin:0 auto}#pmain>.printhead{max-width:1180px;margin:0 auto}
#pmain .twocol{grid-template-columns:repeat(2,minmax(0,1fr));align-items:stretch}#pmain .twocol>*{min-width:0}#pmain .twocol>div[style*="grid"]{align-content:stretch!important}#pmain .twocol>div>.pc{height:100%}
#pmain .hzg{align-items:stretch}.step{padding:12px 0}
@media(max-width:900px){#pmain .twocol{grid-template-columns:minmax(0,1fr)}}
.sf{display:grid;gap:8px;margin:0 0 16px}.sfr{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.sfr>.m{min-width:96px;font-weight:700}#pv{--rose:#B83280;--sky:#1B84F0}
.rhg{display:grid;grid-template-columns:1fr 1fr;gap:12px;padding:16px 18px}.rhl{display:grid;gap:4px;font-size:13px;font-weight:700}.rhl.wide{grid-column:1/-1}.rhl input,.rhl select,.rhl textarea{font:inherit;font-weight:500;padding:9px 11px;border:1px solid var(--line);border-radius:12px;background:var(--solid);color:var(--fg)}.rhr{display:grid;grid-template-columns:120px 1fr;gap:8px;font-size:13px;padding:3px 0;border-top:1px solid var(--line)}.rhc{border-top:4px solid var(--c)}@media(max-width:640px){.rhg{grid-template-columns:1fr}}
.friz{margin-bottom:16px}.fz{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:10px;margin-top:12px}.fm{display:grid;gap:6px;align-content:start}.fl{display:flex;align-items:center;gap:8px;border-top:3px solid var(--line);padding-top:8px;position:relative}.fl i{position:absolute;top:-8px;left:0;width:13px;height:13px;border-radius:50%;background:var(--c);border:3px solid var(--solid)}.fl b{margin-top:6px;font-size:13px}.fi{display:grid;gap:2px;text-align:left;padding:8px 10px;border:1px solid var(--line);border-left:4px solid var(--c);border-radius:10px;background:var(--solid);cursor:pointer;font:inherit;font-size:12.5px;line-height:1.3;color:var(--fg)}.fi .m{font-weight:700;color:var(--c)}.fe{font-size:12px}@media(max-width:1000px){.fz{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:560px){.fz{grid-template-columns:minmax(0,1fr)}}
.hzs{margin:0 0 18px;font-size:15px}.hzs b{font-size:18px}.hzp{margin:0 0 22px}.hzp>h3{font:800 12px var(--body);text-transform:uppercase;letter-spacing:.08em;color:var(--muted);margin:0 0 10px}.hzp>summary{cursor:pointer;font-weight:700;color:var(--muted)}
.hzo{list-style:none;margin:0;padding:0;display:grid;gap:2px}.hzo li{display:grid;grid-template-columns:34px 1fr auto;gap:12px;align-items:center;padding:14px 12px;border-bottom:1px solid var(--line);cursor:pointer;border-radius:10px}.hzo li:hover,.tlR:hover{background:color-mix(in srgb,var(--c) 8%,transparent)}.hzo b{font-size:17px;line-height:1.35}.hzk{width:30px;height:30px;border-radius:50%;background:var(--c);color:#fff;display:grid;place-items:center;font-weight:800;font-size:14px}.hzw{font-weight:700;color:var(--c);white-space:nowrap}
.tlT{display:grid;gap:0;border-left:0}.tlR{display:grid;grid-template-columns:78px 20px 1fr;gap:10px;align-items:start;padding:9px 8px;cursor:pointer;border-radius:10px;position:relative}.tlD{font-weight:800;font-size:14px;color:var(--c)}.tlR i{width:12px;height:12px;border-radius:50%;background:var(--c);margin-top:4px;position:relative;z-index:1}.tlR::before{content:"";position:absolute;left:96px;top:0;bottom:0;width:2px;background:var(--line)}.tlX{font-size:15px;line-height:1.4}
.pcard{display:flex!important;flex-direction:column;gap:8px;height:100%}.pcard h3{margin:0}.clamp{display:-webkit-box;-webkit-line-clamp:5;-webkit-box-orient:vertical;overflow:hidden;white-space:pre-wrap;margin:0;line-height:1.5;color:var(--fg)}.pfoot{margin-top:auto;padding-top:6px}.cards2{align-items:stretch}
.infod{display:inline-block}.infod[open]{display:block;flex-basis:100%}.infod summary::-webkit-details-marker{display:none}.infod p{margin:8px 0 0;max-width:520px}.syn-dummy{}
.agw{height:calc(100dvh - 330px);min-height:420px;max-height:760px;align-items:stretch}.agw .agl{overflow-y:auto;align-content:start;padding-right:4px}.agw .agt{display:flex!important;flex-direction:column;min-height:0;height:100%;gap:8px}.agw .agt .chat{flex:1 1 auto;min-height:0;max-height:none;overflow-y:auto}.agw .agt .agh,.agw .agt .agq,.agw .agt form{flex:none}
@media(max-width:760px){.agw{height:calc(100dvh - 420px);min-height:300px}.agw .agq{display:none}.agw .agl{overflow-x:auto;overflow-y:hidden;max-height:none}}
#pmain{scrollbar-gutter:stable}
.ctbar{display:flex;gap:6px;flex-wrap:wrap;align-items:center}.cfl{display:inline-flex;align-items:center;gap:6px;border:0;border-radius:99px;padding:5px 11px;font:600 12.5px var(--body);cursor:pointer;color:var(--c);background:color-mix(in srgb,var(--c) 13%,transparent);transition:background .12s}.cfl b{font-weight:800;font-size:12px;background:color-mix(in srgb,var(--c) 22%,transparent);border-radius:99px;padding:1px 7px}.cfl:hover{background:color-mix(in srgb,var(--c) 22%,transparent)}.cfl.on{background:var(--c);color:#fff;box-shadow:0 2px 8px color-mix(in srgb,var(--c) 40%,transparent)}.cfl.on b{background:rgba(255,255,255,.28);color:#fff}
.sfr .pb.sm{border:0;border-radius:99px;background:color-mix(in srgb,var(--violet) 12%,transparent);color:var(--violet);font-weight:600}.sfr .pb.sm.pri{background:var(--violet);color:#fff}
.snz{display:grid;grid-template-columns:1fr 1fr;gap:8px}.snz .pb{flex-direction:column;align-items:flex-start;gap:2px}.hzn{margin-bottom:16px}.tipw:hover::after,.tipw:focus-visible::after{white-space:normal;width:260px;left:auto;right:0;transform:none;font-weight:500;line-height:1.4}.hzt3{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:12px;margin-top:10px}
.hzt{display:grid;gap:6px;text-align:left;padding:14px 16px;border:1px solid var(--line);border-left:5px solid var(--c);border-radius:14px;background:var(--solid);cursor:pointer;color:var(--fg);font:inherit}.hzt b{font-size:16px;line-height:1.35;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}.hzt .m{font-weight:700;color:var(--c)}.hzt .hzi{color:var(--c)}
.hzr b{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.hz4{grid-template-columns:repeat(4,minmax(0,1fr))!important}@media(max-width:1100px){.hz4{grid-template-columns:repeat(2,minmax(0,1fr))!important}}@media(max-width:640px){.hz4{grid-template-columns:minmax(0,1fr)!important}}.hzg{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:14px;margin-bottom:16px}
.hzc{border:1px solid var(--line);border-top:4px solid var(--c);border-radius:12px;padding:14px 16px;background:color-mix(in srgb,var(--c) 5%,var(--bg))}.hzc h3{margin:0 0 2px;font:700 14px var(--body);display:flex;justify-content:space-between;color:var(--c)}
.hzr{display:grid;grid-template-columns:24px 1fr;gap:2px 8px;padding:7px 0;border-top:1px solid var(--line)}.hzr .m{grid-column:2}.hzr b{cursor:pointer;font-size:13px}.hzi{color:var(--c);display:inline-flex}
.hzf{display:grid;grid-template-columns:110px 1fr 24px;gap:8px;align-items:center;font-size:12px;margin:6px 0}.hzf i{display:block;height:12px;border-radius:6px;background:var(--c)}
.ibc{--c:var(--violet);position:relative;width:40px;height:40px;border-radius:50%;border:1px solid color-mix(in srgb,var(--c) 40%,transparent);background:color-mix(in srgb,var(--c) 14%,var(--solid));color:var(--c);display:inline-flex;align-items:center;justify-content:center;cursor:pointer;padding:0;text-decoration:none}
.ibc:hover,.ibc:focus-visible{background:var(--c);color:#fff}.ibc.off{opacity:.45;cursor:not-allowed}
.ibc:hover::after,.ibc:focus-visible::after{content:attr(data-tip);position:absolute;bottom:calc(100% + 8px);left:50%;transform:translateX(-50%);background:#1f1b2e;color:#fff;font:600 12px var(--body);padding:5px 9px;border-radius:7px;white-space:nowrap;z-index:50;pointer-events:none}
.fgrid section{background:color-mix(in srgb,var(--c) 6%,var(--bg))}.fgrid h4{color:var(--c)}
.fq{display:flex;gap:8px;flex-wrap:wrap;padding:0 22px 14px;border-bottom:1px solid var(--line)}
.fgrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;padding:18px 22px 22px}
.fgrid section{--c:var(--muted);border:1px solid var(--line);border-left:4px solid var(--c);border-radius:12px;padding:14px 16px;background:var(--bg)}.fgrid section.wide{grid-column:1/-1}
.fgrid h4{margin:0 0 8px;font:700 11px var(--body);text-transform:uppercase;letter-spacing:.08em;color:var(--muted);display:flex;gap:7px;align-items:center}.fgrid p{margin:0 0 8px;line-height:1.5;white-space:pre-wrap}
.kv{display:flex;justify-content:space-between;gap:12px;padding:5px 0;border-bottom:1px dashed var(--line)}.kv:last-child{border:0}.kv span{color:var(--muted);font-size:12px}.kv b{font-weight:600;text-align:right;overflow-wrap:anywhere}
@media(max-width:760px){.ctr{grid-template-columns:40px 1fr auto}.ctr .org,.ctr .tg-col{grid-column:2/-1}.fgrid{grid-template-columns:1fr}}
@media print{body.pm #app{display:none!important}body.pm .pmodal{position:static;background:none;display:block;padding:0;backdrop-filter:none}body.pm .fiche{box-shadow:none;border:1px solid #888;max-height:none;overflow:visible;background:#fff;color:#000}.noprint{display:none!important}}
.mod-wrap .ph{margin-bottom:10px}.mod-bar{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:12px}.mod-bar .mod-i{margin-left:auto;width:34px;height:34px}
.mod-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.15fr);gap:14px;height:calc(100dvh - 292px);min-height:360px}
.mod-list{display:grid;gap:5px;align-content:start;overflow:auto;padding:2px 4px 2px 2px}
.mod-row{--c:var(--muted);display:grid;grid-template-columns:150px minmax(0,1fr);gap:10px;align-items:center;padding:4px 10px;border-radius:12px;border:1px solid var(--line);border-left:4px solid var(--c);background:var(--solid);cursor:pointer}
.mod-row:hover{background:color-mix(in srgb,var(--c) 7%,var(--solid))}.mod-row.on{background:color-mix(in srgb,var(--c) 14%,var(--solid));border-color:var(--c)}.mod-row:focus-visible{outline:2px solid var(--c);outline-offset:1px}
.mod-pill{font:700 11px var(--body);color:var(--c);background:color-mix(in srgb,var(--c) 13%,transparent);border-radius:99px;padding:3px 8px;text-align:center;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mod-tx{display:grid;min-width:0}.mod-tx b{font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.mod-tx span{font-size:12px;color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mod-prev{--c:var(--violet);display:flex;flex-direction:column;gap:10px;min-height:0;border:1px solid var(--line);border-top:4px solid var(--c);border-radius:14px;background:var(--solid);padding:14px 16px}
.mod-ph h3{margin:8px 0 4px;font:700 16px var(--body);color:var(--c);text-transform:none;letter-spacing:0}.mod-obj{margin:0;font-size:13px;color:var(--muted)}
.mod-body{flex:1;min-height:0;max-height:none;overflow:auto}.mod-notes{font-size:12.5px;color:var(--muted)}.mod-notes summary{cursor:pointer;font-weight:700}.mod-notes p{margin:6px 0 0;line-height:1.45}
.mod-act{display:flex;gap:10px}.mod-print{display:none}
@media(max-width:900px){.mod-grid{grid-template-columns:1fr;height:auto}.mod-list{max-height:300px}.mod-body{max-height:340px}.mod-row{grid-template-columns:112px minmax(0,1fr)}}
@media(max-width:560px){.mod-row{grid-template-columns:1fr;gap:3px}.mod-pill{justify-self:start;padding:2px 10px}}
@media print{.mod-print{display:block}.mod-pr{break-inside:avoid;margin-bottom:12px}.mod-body{max-height:none;overflow:visible}}
#pmain:has(.mod-wrap){padding-top:14px;padding-bottom:16px}#pmain:has(.mod-wrap) .sub{display:none}
.vei-wrap .ph{margin-bottom:10px}.vei-bar{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:12px}
.vei-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.vei-grid .pager{grid-column:1/-1;padding-top:2px}
.vei-card{--c:var(--muted);display:grid;grid-template-rows:auto auto 1fr;gap:8px;height:172px;box-sizing:border-box;padding:12px 14px;border:1px solid var(--line);border-top:4px solid var(--c);border-radius:14px;background:var(--solid);cursor:pointer;min-width:0}
.vei-card:hover{background:color-mix(in srgb,var(--c) 6%,var(--solid))}.vei-card:focus-visible{outline:2px solid var(--c);outline-offset:1px}
.vei-top{display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0}.vei-top b{font-size:15px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.vei-go{width:34px;height:34px;flex:none}
.vei-tags{display:flex;gap:6px;flex-wrap:wrap;min-width:0;align-content:flex-start}.vei-tags>*{min-width:0;max-width:100%}
.vei-take{margin:0;font-size:13px;line-height:1.45;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.vei-full{display:none}
@media(max-width:1000px){.vei-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:620px){.vei-grid{grid-template-columns:1fr}.vei-card{height:auto;min-height:150px}}
@media print{.vei-grid{grid-template-columns:1fr 1fr}.vei-card{height:auto;break-inside:avoid;border-color:#bbb}.vei-take{display:none}.vei-full{display:block;white-space:pre-wrap;font-size:12px;line-height:1.4}}
#pmain:has(.vei-wrap){padding-top:14px;padding-bottom:16px}#pmain:has(.vei-wrap) .sub{display:none}
.pip-wrap .ph{margin-bottom:10px}.pip-bar{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:12px}.pip-late{margin-left:auto;display:flex;gap:6px}
.pip-list{padding:6px 14px 8px}
.pip-row{--c:var(--muted);display:grid;grid-template-columns:40px minmax(0,1.4fr) 170px minmax(0,1fr) 44px;gap:14px;align-items:center;min-height:52px;padding:6px 6px;border-bottom:1px solid color-mix(in srgb,var(--line) 70%,transparent);cursor:pointer;border-radius:10px}
.pip-row:last-of-type{border-bottom:0}.pip-row:hover{background:color-mix(in srgb,var(--c) 6%,transparent)}.pip-row:focus-visible{outline:2px solid var(--c);outline-offset:-2px}
.pip-nm{display:grid;min-width:0}.pip-nm b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:14px}.pip-nm span{font-size:12px;color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pip-st{display:inline-flex;align-items:center;justify-content:space-between;gap:6px;width:100%;box-sizing:border-box;border:1px solid color-mix(in srgb,var(--c) 40%,transparent);border-radius:99px;padding:5px 10px 5px 14px;font:700 12.5px var(--body);color:var(--c);background:color-mix(in srgb,var(--c) 13%,transparent);cursor:pointer}.pip-st:hover,.pip-st:focus-visible{background:var(--c);color:#fff}
.pip-stp{display:none}.pip-dt{min-width:0}.pip-go{display:flex;justify-content:flex-end}
.pip-menu{position:fixed;z-index:70;display:grid;gap:2px;min-width:190px;padding:6px;background:var(--solid);border:1px solid var(--line);border-radius:12px;box-shadow:0 12px 36px rgba(0,0,0,.28)}
.pip-mi{--c:var(--muted);display:flex;align-items:center;gap:10px;border:0;background:none;color:inherit;font:600 13px var(--body);padding:8px 10px;border-radius:8px;cursor:pointer;text-align:left}.pip-mi i{width:10px;height:10px;border-radius:50%;background:var(--c);flex:none}.pip-mi:hover,.pip-mi:focus-visible{background:color-mix(in srgb,var(--c) 14%,transparent)}.pip-mi.on{background:color-mix(in srgb,var(--c) 20%,transparent);font-weight:800}
@media(max-width:900px){.pip-row{grid-template-columns:40px minmax(0,1fr) 44px;gap:6px 12px}.pip-st,.pip-dt{grid-column:2/3}.pip-st{width:auto;justify-self:start;min-width:150px}.pip-go{grid-column:3;grid-row:1}}
@media print{.pip-st{display:none}.pip-stp{display:block;grid-column:auto}.pip-row{break-inside:avoid;grid-template-columns:40px minmax(0,1.4fr) 170px minmax(0,1fr)}}
#pmain:has(.pip-wrap){padding-top:14px;padding-bottom:16px}#pmain:has(.pip-wrap) .sub{display:none}
`;
document.head.appendChild(css3);

const css4 = document.createElement("style");
css4.textContent = `
#pv,.pmodal,.ptoast{--serif:'Libre Baskerville',Georgia,'Times New Roman',serif;--script:'Parisienne',cursive;--bg:light-dark(#f6f3ea,#191a0e);--bg2:light-dark(#ebe7d8,#2a2b1a);--solid:light-dark(#ffffff,#2a2b1b);--solid2:light-dark(#f6f1e2,#33341f);--line:light-dark(#ddd8bf,#55572f);--fg:light-dark(#2f3012,#f1eddc);--muted:light-dark(#6d6e45,#b9b79a);--violet:light-dark(#4f5020,#b7c97e);--blue:light-dark(#5b8bb0,#8cc0e6);--mint:light-dark(#5f9a55,#8fd49a);--gold:light-dark(#d1a42c,#f0c85a);--warn:light-dark(#d1a42c,#f0c85a);--coral:light-dark(#d88a76,#f0a794);--bad:light-dark(#c47a7d,#f0aeb0);--ext:light-dark(#4aa39b,#86ddd5);--shadow:light-dark(rgba(60,60,30,.13),rgba(0,0,0,.5));font-family:var(--serif)}
.hzs{display:flex;gap:12px;flex-wrap:wrap;margin:6px 0 20px}
.dayp{max-height:none;overflow:visible}.dpm{display:flex;gap:6px;flex-wrap:wrap;margin:4px 0 8px}.dpr{display:grid;grid-template-columns:52px 1fr auto;gap:10px;align-items:center;padding:8px 10px;margin:0 0 6px;border-radius:10px;border-left:4px solid var(--c);background:color-mix(in srgb,var(--c) 11%,var(--solid,#fff));cursor:pointer}.dpr:hover{background:color-mix(in srgb,var(--c) 20%,var(--solid,#fff))}.dpt{font-weight:800;font-size:13px;color:var(--c)}.dpb{display:grid;gap:1px;min-width:0}.dpb b{font-size:14px;line-height:1.25;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.dpb small{font-size:12px;opacity:.75}.dpr.done b{text-decoration:line-through;opacity:.6}
.hzk2{min-width:130px;padding:12px 18px;border-radius:16px;background:linear-gradient(135deg,color-mix(in srgb,var(--c) 36%,var(--solid)),color-mix(in srgb,var(--c) 16%,var(--solid)));border:1px solid color-mix(in srgb,var(--c) 45%,var(--line));border-left:6px solid var(--c);box-shadow:0 3px 10px var(--shadow)}
.hzk2 b{display:block;font:700 28px var(--serif);color:var(--c);line-height:1.1}.hzk2 span{font-size:13px;color:var(--fg)}
.hzo{gap:10px!important}.hzo li{border:1px solid color-mix(in srgb,var(--c) 40%,var(--line))!important;border-left:6px solid var(--c)!important;border-radius:14px!important;background:linear-gradient(90deg,color-mix(in srgb,var(--c) 26%,var(--solid)),color-mix(in srgb,var(--c) 8%,var(--solid)));box-shadow:0 4px 12px var(--shadow);padding:14px 16px!important}
.hzo li:hover{transform:translateY(-1px);box-shadow:0 6px 16px var(--shadow)}
.hzk{background:var(--c)!important;color:light-dark(#fff,#1d1e11)!important}
.tlT{display:grid;gap:8px}.tlR{display:grid!important;grid-template-columns:86px 1fr;gap:12px;align-items:center;padding:10px 14px;border-radius:12px;background:color-mix(in srgb,var(--c) 14%,var(--solid));border:1px solid color-mix(in srgb,var(--c) 35%,var(--line));border-left:5px solid var(--c);box-shadow:0 2px 6px var(--shadow);cursor:pointer}
.tlR i{display:none}.tlD{justify-self:start;padding:3px 11px;border-radius:999px;background:var(--c);color:light-dark(#fff,#1d1e11)!important;font-weight:700;font-size:13px}
.tlR:hover{box-shadow:0 5px 14px var(--shadow)}
.hzc{box-shadow:0 3px 10px var(--shadow);background:color-mix(in srgb,var(--c) 10%,var(--solid))!important}
.sortg{display:inline-flex;align-items:center;gap:4px;flex-wrap:wrap;padding:3px 4px 3px 10px;border-radius:999px;background:var(--bg2);border:1px solid var(--line)}.sortg b{display:inline-flex;align-items:center;gap:5px;font-size:12px;color:var(--muted);margin-right:4px}.sortg button{border:0;background:none;color:var(--fg);padding:5px 12px;border-radius:999px;cursor:pointer;font:inherit;font-size:13px;font-weight:700}.sortg button:hover{background:color-mix(in srgb,var(--violet) 12%,transparent)}.sortg button.on{background:var(--violet);color:light-dark(#fff,#1d1e11);box-shadow:0 2px 4px var(--shadow)}
.tdw{display:grid;gap:14px;align-items:start}
@media(min-width:1180px){.tdw{grid-template-columns:minmax(0,5fr) minmax(0,7fr);height:calc(100vh - 380px);min-height:360px}.tdl{display:flex;flex-direction:column;gap:10px;min-height:0;overflow:auto}.tdl>.pc{margin:0!important}.tdr{min-height:0;overflow:auto}.tdr .wg{height:100%;margin:0}.tdl .syncl{margin:0!important;font-size:12px}.tdl details{margin:0!important}.tdt .pbar,.tdt .more{margin:0}}
@media(max-width:1179px){.tdl{display:grid;gap:12px}}
.tdt{gap:6px}
.tdw .step .t b,.tdw .trow .t>b{display:-webkit-box;-webkit-line-clamp:1;-webkit-box-orient:vertical;overflow:hidden;font-size:14px}
.tdw .step{padding:8px 10px}.tdw .step .m{font-size:12px}.tdw .step .num{width:26px;height:26px;font-size:13px}
.tdw .trow{padding:8px 8px}.own{font-size:12px;color:var(--muted)}.own::before{content:"→ "}.tdw .trow .tags{flex-wrap:wrap;gap:2px 12px}.tdw .trow .tg{font-size:12px;padding:1px 8px}
.tdw .trow .ib{width:34px;height:34px}.tdw .trow .ib:nth-last-child(-n+3){opacity:0;pointer-events:none}.tdw .trow:hover .ib{opacity:1;pointer-events:auto}.tdw .sortg b{display:none}.tdw .sortg{padding-left:4px}
.tdw .pc>h3{margin-bottom:0}
.tdf{display:grid;gap:6px}.tdf .syncl{margin:0!important}.tdf details{margin:0!important}
.livre{display:grid;grid-template-columns:1fr 1fr;position:relative;height:calc(100vh - 180px);min-height:420px;border-radius:14px;background:light-dark(#fbf6e8,#2b2a1c);box-shadow:0 10px 30px var(--shadow),0 0 0 1px var(--line);overflow:hidden}
.livre::before{content:"";position:absolute;left:50%;top:0;bottom:0;width:46px;transform:translateX(-50%);background:linear-gradient(90deg,transparent,rgba(60,50,20,.18) 46%,rgba(60,50,20,.26) 50%,rgba(60,50,20,.18) 54%,transparent);pointer-events:none}
.lvp{padding:26px 38px 20px;overflow:auto;min-height:0}.lvl{padding-right:48px}.lvr2{padding-left:48px;display:flex;flex-direction:column;background-image:repeating-linear-gradient(transparent 0 33px,rgba(150,130,70,.16) 33px 34px);background-position:0 70px}
.lvp h3{font:400 30px var(--script)!important;margin:0 0 12px;color:var(--violet)!important;border:0!important;display:flex;align-items:baseline;gap:12px;text-transform:none!important;letter-spacing:0!important}.lvp h3 small{font:600 12px var(--serif);color:var(--muted)}
.lvp h4{font:700 12px var(--serif);text-transform:uppercase;letter-spacing:.1em;color:var(--muted);margin:18px 0 6px}
.lvr{white-space:pre-wrap;font-size:14px;line-height:1.7;margin:0}
.lvs{display:grid;gap:3px}.lvs button{display:flex;justify-content:space-between;border:0;background:none;padding:5px 10px;border-radius:8px;cursor:pointer;font:inherit;color:var(--fg);text-align:left;text-transform:capitalize}.lvs button:hover{background:rgba(150,130,70,.14)}.lvs button.on{background:color-mix(in srgb,var(--violet) 16%,transparent);font-weight:700}.lvs b{color:var(--muted)}
.lvl2{display:grid;grid-template-columns:44px 12px 1fr;gap:10px;align-items:start;min-height:34px;padding:5px 0}.lvl2 time{font-size:12px;color:var(--muted);padding-top:3px;text-align:right}.lvl2 .dot{margin-top:8px}.lvl2 p{margin:0;line-height:1.55;font-size:14px}
.lvn{margin-top:auto;display:flex;justify-content:space-between;align-items:center;padding-top:12px}
@media(max-width:900px){.livre{grid-template-columns:1fr;height:auto}.livre::before{display:none}.lvr2{background-image:none}}
.ptools{display:flex;justify-content:center;gap:8px;flex-basis:100%;margin-top:10px;padding-top:10px;border-top:1px solid var(--line)}
.hero{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,.9fr);align-items:stretch;border-radius:18px;overflow:hidden;background:light-dark(#fbf6e8,#2b2a1c);box-shadow:0 6px 20px var(--shadow),0 0 0 1px var(--line);margin-bottom:14px}
.hero-t{padding:18px 24px;display:grid;gap:8px;align-content:center}.hero-hi{margin:0;font:400 34px var(--script);color:var(--violet)}.hero-d{margin:0;text-transform:capitalize;color:var(--muted);font-size:13px}
.hero-f{display:grid;gap:3px;padding:12px 16px;border-radius:14px;background:color-mix(in srgb,var(--c,var(--violet)) 16%,var(--solid));border-left:6px solid var(--c,var(--violet));box-shadow:0 3px 10px var(--shadow)}.hero-f b{font:700 19px/1.25 var(--serif)}.hero-k{font-size:12px;text-transform:uppercase;letter-spacing:.1em;color:var(--muted)}.hero-f .pb{justify-self:start;margin-top:6px}
.hero-n{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.hero-c{border:1px solid color-mix(in srgb,var(--c) 45%,var(--line));background:color-mix(in srgb,var(--c) 14%,var(--solid));border-radius:999px;padding:4px 12px;font:inherit;font-size:13px;color:var(--fg);cursor:pointer;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hero-i{min-height:150px}.hero-i svg{display:block;width:100%;height:100%;object-fit:cover}
@media(max-width:900px){.hero{grid-template-columns:1fr}.hero-i{display:none}}
.dzb{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}.dzbar{flex:1 1 100%;height:12px;border-radius:99px;background:var(--bg2);overflow:hidden;box-shadow:inset 0 1px 3px var(--shadow)}.dzbar i{display:block;height:100%;border-radius:99px}.dzb b{font:700 22px var(--serif)}
.dzok{padding:8px 12px;border-radius:12px;background:color-mix(in srgb,var(--mint) 22%,var(--solid));border-left:5px solid var(--mint);display:flex;gap:8px;align-items:center;font-weight:700}
.dzf{display:grid;grid-template-columns:minmax(0,2fr) 110px 140px minmax(0,2fr) auto;gap:8px;margin-top:10px;align-items:center}@media(max-width:760px){.dzf{grid-template-columns:1fr 1fr}}
.frise{position:relative;height:430px;margin:6px 6px 0;min-width:720px}
.fr-ax{position:absolute;left:0;right:0;top:50%;height:6px;border-radius:99px;background:linear-gradient(90deg,var(--violet),var(--gold),var(--blue));box-shadow:0 2px 6px var(--shadow);transform:translateY(-50%)}
.fr-m{position:absolute;top:50%;transform:translateX(-50%)}.fr-m i{position:absolute;left:50%;top:-9px;width:2px;height:24px;background:var(--line);transform:translateX(-50%)}.fr-m span{position:absolute;left:50%;top:18px;transform:translateX(-50%);font-size:12px;color:var(--muted);text-transform:uppercase;letter-spacing:.06em;white-space:nowrap;background:var(--bg);padding:0 4px}
.fr-now span{position:absolute;top:12px;left:0;font-size:12px;font-weight:700;color:var(--violet)}
.fr-p{position:absolute;width:15%;min-width:120px;cursor:pointer;transform:translateX(-12px)}.fr-p .st{position:absolute;left:12px;width:2px;background:var(--c);opacity:.7}.fr-p.up{bottom:50%}.fr-p.dn{top:50%}
.fr-p.up .st{bottom:0;height:var(--h)}.fr-p.dn .st{top:0;height:var(--h)}
.fr-p::before{content:"";position:absolute;left:6px;width:14px;height:14px;border-radius:50%;background:var(--c);border:3px solid var(--solid);box-shadow:0 2px 6px var(--shadow)}.fr-p.up::before{bottom:-8px}.fr-p.dn::before{top:-8px}
.fr-p .dt,.fr-p .lb{position:relative;display:block;margin-left:22px}
.fr-p.up .dt{margin-bottom:0}.fr-p.up{padding-bottom:calc(var(--h) - 4px)}.fr-p.dn{padding-top:calc(var(--h) - 4px)}
.fr-p .dt{font-size:12px;color:var(--c);font-weight:700}.fr-p .lb{font-size:13px;line-height:1.25;background:color-mix(in srgb,var(--c) 14%,var(--solid));border:1px solid color-mix(in srgb,var(--c) 40%,var(--line));border-left:4px solid var(--c);border-radius:10px;padding:5px 8px;box-shadow:0 2px 6px var(--shadow);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;margin-left:22px}
.fr-p:hover .lb{box-shadow:0 5px 14px var(--shadow)}
.hzp:has(.frise){overflow-x:auto}.fr-note{position:absolute;left:0;bottom:-6px;font-size:12px}
.cc-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(310px,1fr));gap:14px;margin-top:12px}
.cc-card{display:grid;gap:9px;padding:14px 16px;border-radius:16px;background:linear-gradient(160deg,color-mix(in srgb,var(--c) 14%,var(--solid)),var(--solid) 60%);border:1px solid color-mix(in srgb,var(--c) 35%,var(--line));border-top:5px solid var(--c);box-shadow:0 5px 14px var(--shadow)}.cc-card.over{opacity:.6}
.cc-top b{display:block;font:700 17px/1.25 var(--serif)}.cc-tags{display:flex;gap:6px;flex-wrap:wrap}.cc-cat{padding:2px 10px;border-radius:999px;font-size:12px;font-weight:700;background:color-mix(in srgb,var(--c) 18%,var(--solid));border:1px solid color-mix(in srgb,var(--c) 45%,var(--line));color:var(--fg)}
.cc-kpi{display:grid;grid-template-columns:1fr 1fr;gap:10px}.cc-kpi small{display:block;font-size:12px;text-transform:uppercase;letter-spacing:.08em;color:var(--muted)}.cc-kpi b{font:700 16px var(--serif);display:block}
.cc-why{margin:0;font-size:13px;line-height:1.45;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.cc-foot{display:flex;align-items:center;gap:6px;flex-wrap:wrap}.cc-st{padding:2px 10px;border-radius:999px;background:var(--c);color:light-dark(#fff,#1d1e11);font-size:12px;font-weight:700}.cc-v{display:inline-flex;gap:3px;align-items:center;font-size:12px}
.cfl.sm{padding:3px 10px;font-size:12px}.cc-g{justify-self:start;font-size:12px;text-transform:uppercase;letter-spacing:.08em;font-weight:700;color:var(--c);display:block;margin-bottom:2px}
.agw{gap:0!important;background:var(--solid);border-radius:18px;overflow:hidden;box-shadow:0 8px 24px var(--shadow),0 0 0 1px var(--line);height:calc(100dvh - 190px)!important;max-height:none!important;min-height:440px}
.agw .agl{background:light-dark(#f3efe2,#222313);border-right:1px solid var(--line);padding:6px!important;gap:2px!important;overflow-y:auto}
.agw .agi{border:0!important;border-radius:12px!important;background:none!important;padding:9px 10px!important;box-shadow:none}.agw .agi:hover{background:light-dark(#e9e4d2,#2d2e1c)!important}.agw .agi.on{background:light-dark(#fff,#33341f)!important;box-shadow:0 2px 8px var(--shadow)!important}
.agw .agn{flex:1;min-width:0}.agw .agn b{display:flex;justify-content:space-between;align-items:baseline;font-size:15px}.agw .agn b small{font-weight:400;font-size:12px;color:var(--muted)}.agw .agn .m{display:block;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.agw .agn .m.unr{color:var(--fg);font-weight:700}
.agw .agt{border:0!important;border-radius:0!important;box-shadow:none!important;background:light-dark(#fbf9f3,#25261a)!important}
.agw .agh{border-bottom:1px solid var(--line);padding-bottom:8px!important}.onl{display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--muted);margin-right:6px}.onl.on{background:var(--mint)}
.agw .chat{gap:8px!important;flex:1;max-height:none!important}.agw .bub{border-radius:18px!important;padding:9px 14px!important;box-shadow:0 1px 3px var(--shadow)}.agw .bub.user{background:var(--violet)!important;color:light-dark(#fff,#1d1e11)!important;border-bottom-right-radius:5px!important}.agw .bub.agent{background:var(--solid)!important;border:1px solid var(--line);border-bottom-left-radius:5px!important}.agw .bub small{display:block;opacity:.65;font-size:12px;margin-top:3px}
.agw form.bar{background:var(--solid);border:1px solid var(--line);border-radius:999px;padding:6px 8px 6px 12px;box-shadow:0 2px 8px var(--shadow)}.agw form.bar input[name=text]{border:0!important;background:none!important;outline:0}
.agw .agq{margin:0}
@media(max-width:900px){.agw{grid-template-columns:1fr!important;height:auto!important}}
#phead{overflow-x:hidden!important}
.ptools .ibc:hover::after,.ptools .ibc:focus-visible::after{left:0;right:auto;transform:none;white-space:normal;width:max-content;max-width:150px}
.ptools .ibc:nth-last-child(-n+2):hover::after{left:auto;right:0}
.agw{min-width:0}.agt{min-width:0}.agw .chat{overflow-x:hidden}.agw .bub{overflow-wrap:anywhere}

.ptb-t{display:grid;place-items:center;width:40px;height:40px;border-radius:12px;border:1px solid var(--line);background:var(--solid);color:var(--muted);cursor:pointer;flex:none}.ptb-t:hover{color:var(--violet)}
.ptools{display:flex;flex-wrap:wrap;justify-content:center;gap:8px}.ptools .ibc{width:38px;height:38px;flex:none}
.ptb-m{width:auto!important;border-radius:999px!important;padding:0 16px 0 12px;gap:8px;grid-auto-flow:column;height:44px!important}.ptb-m::after{content:"Messagerie";font-size:14px}
@media(min-width:900px){
 body #pv.navoff{--sw:68px}body #pv.navoff #phead{display:block}
 #pv.navoff .ptop{padding:10px 8px;gap:4px}#pv.navoff .ptabs{width:100%}#pv.navoff .proj,#pv.navoff .psub{display:none}
 #pv.navoff .ptabs>button{font-size:0;justify-content:center;padding:11px 0;position:relative}#pv.navoff .ptabs>button .n{position:absolute;top:2px;right:6px;font-size:12px;padding:0 5px}
 #pv.navoff .ptools{flex-direction:column;align-items:center;flex-wrap:nowrap}
}
@media(max-width:700px){.ptb-m::after{display:none}.ptb-m{padding:0 12px!important}}

.hero-n{display:grid!important;gap:6px}.hero-l{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:8px}
.hero-c{display:flex!important;align-items:center;gap:10px;border-radius:12px!important;padding:8px 12px!important;text-align:left;white-space:normal!important;border-left:5px solid var(--c)!important;background:color-mix(in srgb,var(--c) 9%,var(--solid))!important;box-shadow:0 2px 6px var(--shadow)}
.hero-c:hover{box-shadow:0 4px 12px var(--shadow)}.hero-c i{flex:none;width:24px;height:24px;border-radius:50%;display:grid;place-items:center;font:700 12px var(--body);font-style:normal;background:var(--c);color:#fff}
.hero-c span{flex:1;min-width:0}.hero-c b{display:block;font-weight:700;font-size:14px;line-height:1.3;overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}.hero-c small{display:block;color:var(--muted);font-size:12px;margin-top:1px}
.hero .hero-i{position:relative;overflow:hidden;min-height:180px;max-height:none;height:auto}.hero .hero-i svg{height:100%}.hero-i svg{position:absolute!important;inset:0}
@media(min-width:1180px){.tdr{display:flex;flex-direction:column}.tdr .wg{display:flex;flex-direction:column;flex:1}.tdr .wgs{flex:1;display:flex;flex-direction:column;min-height:0;overflow-y:auto}.tdr .wgb{flex:1 0 auto}}
.progx{height:8px;border-radius:99px;background:var(--bg2);overflow:hidden}.progx i{display:block;height:100%;width:40%;border-radius:99px;background:var(--mint);animation:pgx 1.2s ease-in-out infinite}@keyframes pgx{0%{margin-left:-40%}100%{margin-left:100%}}
.ar-card{min-width:0;grid-template-columns:minmax(0,1fr)}.ar-main{min-width:0;width:100%;box-sizing:border-box}.ar-main b{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}.ar-act{min-width:0;box-sizing:border-box;width:100%}.ar-act select{width:100%;max-width:100%;box-sizing:border-box;text-overflow:ellipsis}.ar-act .ib{flex:none}.arm-m{min-width:0}
.pvbox{padding:0 18px}.pvf{width:100%;height:62vh;border:1px solid var(--line);border-radius:12px;background:#fff}.pvi{display:grid;place-items:center;max-height:62vh;overflow:auto;border:1px solid var(--line);border-radius:12px;background:var(--bg2);padding:10px}.pvi img{max-width:100%;max-height:58vh}.pvt{max-height:62vh;overflow:auto;white-space:pre-wrap;border:1px solid var(--line);border-radius:12px;padding:12px;background:var(--bg2);font:13px/1.5 ui-monospace,monospace}.pvd{max-height:62vh;overflow:auto;border:1px solid var(--line);border-radius:12px;padding:6px 16px;background:var(--bg2)}.pvd h4{margin:14px 0 4px;color:var(--violet)}.pvc{border-left:4px solid var(--violet);padding:4px 10px;font-weight:700}.pvl{margin:2px 0 2px 10px}.pvbox .empty{padding:40px 10px;text-align:center}
.arm-t button.lv2,.arm-t button.lv3,.arm-t button.lv4{font-size:13px}.ar-act .pb.sm{flex:none;padding:5px 10px}
.fd-doc{font-size:14px}.fd-s h3{display:flex;align-items:center;gap:8px;margin:10px 0 8px;padding-bottom:5px;border-bottom:2px solid #e2dfbf;font:700 16px var(--serif)!important;color:#3b3d12}.fd-s h3::before{content:"";width:5px;height:18px;border-radius:3px;background:#4f5020;flex:none}
.fd-s.key{background:#fbf3dc;border:1px solid #ecd9a0;border-radius:12px;padding:10px 16px 6px}.fd-s.key h3{border-bottom-color:#e6cf8a;color:#7a5a00}.fd-s.key h3::before{background:#d1a42c}.fd-s li::marker{color:#4f5020}.fd-s.key li{font-weight:600}
.fd-sum{font-size:14.5px!important;font-weight:600;background:#e8efd8;padding:12px 16px}.fd-sum span{display:block;font:800 10.5px var(--sans,system-ui)!important;letter-spacing:.1em;text-transform:uppercase;color:#4f5020;margin-bottom:4px}.fd-doc b{color:#2a2c08;background:linear-gradient(transparent 62%,#f1e29a 62%)}
.pvbox .fd-doc{border:1px solid var(--line);border-radius:12px;max-height:62vh;overflow:auto}
body #pv .psub button{font-size:17px!important;padding:9px 12px!important;border-radius:10px!important}body #pv .psub{gap:3px!important;margin-left:18px!important}
body #pv .ptabs>button{font-size:18px!important;padding:11px 14px!important}body #pv .ptabs .n,body #pv .psub .n{font-size:13px!important;padding:1px 8px!important}
.wge{font-size:14px!important;padding:5px 8px!important;font-weight:600}.wge small,.wge span{font-size:13px!important}.wgh>div{font-size:15px!important;padding:8px 6px!important}.wgt span{font-size:14px!important;opacity:.85!important}
.pgb .pb{min-width:42px!important;min-height:42px!important;font-size:16px!important;padding:8px 12px!important}.pager{font-size:15px}
body #pv .ptools .ibc{width:48px!important;height:48px!important}body #pv .ptools .ibc svg{width:22px;height:22px}
body #pv [data-act=tfset],body #pv [data-act=tsort],body #pv .chip,body #pv .pill{font-size:15px!important;padding:8px 14px!important}body #pv .seg button,body #pv .sort button{font-size:15px!important;padding:8px 14px!important}
.tabgrp{margin:0 auto 14px;max-width:100%}.tabgrp .ftabs{padding:0;gap:8px;border-bottom:1px solid var(--line);flex-wrap:wrap}.tabgrp .ftab{font-size:16px;padding:10px 16px}.tabgrp .ftask>header{background:linear-gradient(120deg,color-mix(in srgb,var(--c) 20%,transparent),transparent 75%)}.ftask .ftabs{gap:6px;padding:8px 18px 0}.ftask .ftab{--tc:#2f80ed;border-radius:12px 12px 0 0;font-size:15px;color:color-mix(in srgb,var(--tc) 70%,var(--fg));border-bottom:3px solid transparent}.ftask .ftab[data-k=docs]{--tc:#7b4bc4}.ftask .ftab[data-k=links]{--tc:#0aa3b8}.ftask .ftab[data-k=agent]{--tc:#e8761f}.ftask .ftab.on{color:var(--tc);border-bottom-color:var(--tc);background:color-mix(in srgb,var(--tc) 14%,transparent);font-weight:800}.ftask .ftab i{background:var(--tc);color:#fff;border-radius:99px;padding:1px 7px;font-size:11px;font-style:normal}.ftask .fp{--sc:#2f80ed}.ftask .fp[data-p=docs]{--sc:#7b4bc4}.ftask .fp[data-p=links]{--sc:#0aa3b8}.ftask .fp[data-p=agent]{--sc:#e8761f}.ftask .fp section.wide{border:1px solid color-mix(in srgb,var(--sc) 25%,transparent);border-left:5px solid var(--sc);border-radius:12px;background:color-mix(in srgb,var(--sc) 6%,var(--solid));padding:10px 14px}.ftask .fp section.wide h4{color:var(--sc);display:flex;align-items:center;gap:7px}.ftask .fp section.decs{--sc:#e8761f}.ftask .fp section.agwork{--sc:#7b4bc4}.ftask .bar [data-f=snooze]{border-color:#2f80ed;color:#2f80ed}.ftask .bar [data-f=memo]{border-color:#d1a42c;color:#9a7410}.ftask .bar [data-f=drop]{border-color:#e03131;color:#c92a2a}.ftask .bar [data-f=chat]{border-color:#7b4bc4;color:#7b4bc4}
.ftab.on{color:var(--violet);border-bottom-color:var(--violet);background:color-mix(in srgb,var(--violet) 8%,transparent)}.tabgrp .tabpanel{padding:14px 2px 4px}
.wge{background:color-mix(in srgb,var(--c,var(--blue)) 18%,var(--solid,#fff))!important;border-left:4px solid var(--c,var(--blue))!important}.ex-n,.cfl,.pip-st,summary{min-height:30px}a.tg.src,a.cite{padding-block:4px}.wgh>div{min-width:0;overflow:hidden}.wgh .ld{white-space:nowrap}.wge.ad.tkc{text-transform:none;max-width:100%;box-sizing:border-box;position:static;display:block!important;margin:2px 0;font-size:12px!important;padding:2px 6px!important;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:600}.ttag{display:inline-block;font-size:12px;font-weight:700;padding:1px 9px;border-radius:99px;color:var(--c);background:color-mix(in srgb,var(--c) 14%,transparent);border:1px solid color-mix(in srgb,var(--c) 40%,transparent)}.legend i{border-radius:3px}.wgh .ld{display:inline-block;margin:2px 0;padding:2px 8px;border-radius:99px;font-size:12px;font-weight:700;color:#fff;background:var(--c)}.loadc .lbar{height:12px;border-radius:99px;background:rgba(0,0,0,.08);overflow:hidden;margin:8px 0}.loadc .lbar i{display:block;height:100%;background:var(--c);border-radius:99px}.loadc .n{margin-left:auto;background:var(--c);color:#fff}
.dch{display:grid!important;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px}.dcb{display:flex!important;flex-direction:column;align-items:flex-start!important;text-align:left;gap:4px;border-left:5px solid var(--c)!important;background:color-mix(in srgb,var(--c) 11%,var(--solid,#fff))!important;border-radius:14px!important;padding:10px 14px!important;white-space:normal;height:auto}.dcb:hover{background:color-mix(in srgb,var(--c) 20%,var(--solid,#fff))!important}.dcb b{font-size:15px;color:var(--fg)}.dct{display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:800;color:var(--c);text-transform:uppercase;letter-spacing:.04em}.ctxm button{display:flex;align-items:center;gap:8px;width:100%;text-align:left}.wge .wgh>div{display:flex!important;flex-direction:column;align-items:center;gap:6px;padding-bottom:8px!important}.wgh>div>b{font-size:14px}.wgh .ld{display:inline-block;margin:0 0 4px!important;padding:2px 10px!important;font-size:11px!important;letter-spacing:.02em}.wgh .wge.ad{position:static!important;width:100%;white-space:normal!important;display:-webkit-box!important;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:break-word!important;hyphens:none!important;word-break:normal;font-size:12px!important;line-height:1.3;padding:4px 8px!important;margin:0!important;text-align:left;border-radius:8px;font-weight:700;border-left:4px solid var(--c)}.tkmore{display:inline-block;margin-top:2px;padding:2px 10px;border-radius:99px;background:color-mix(in srgb,var(--violet) 14%,transparent);color:var(--violet);font-weight:800;font-size:11px}
.cts{display:flex!important;gap:3px;flex-wrap:wrap;margin-bottom:1px}.ctc{white-space:nowrap;font-style:normal;font-size:12px;font-weight:800;line-height:1;padding:2px 6px;border-radius:99px;background:var(--c);color:#fff}.ctc.ex{background:#c92a2a}.wge.cr:has(.ctc.ex){box-shadow:inset 0 0 0 2px #c92a2a}.wge.past b,.wge.past small{text-decoration:line-through}.wge.past{opacity:.55}
.wge{display:flex!important;flex-direction:column;gap:1px}.wge b,.wge small{flex:none}.wge small{white-space:normal}.wge{overflow-wrap:anywhere;hyphens:auto}.wge b{font-size:13px!important;line-height:1.2;white-space:normal;display:-webkit-box;-webkit-line-clamp:5;-webkit-box-orient:vertical;overflow:hidden}.wge small{font-size:12.5px!important}
.chatfab{position:fixed;left:auto;right:92px;bottom:26px;width:54px;height:54px;border-radius:50%;border:0;background:var(--blue);color:#fff;cursor:pointer;box-shadow:0 6px 18px var(--shadow);z-index:45;display:grid;place-items:center}.chatfab:hover{filter:brightness(1.1)}.chatfab b{position:absolute;top:-4px;right:-4px;min-width:20px;height:20px;border-radius:10px;background:var(--coral);color:#fff;font-size:12px;display:grid;place-items:center;padding:0 5px}
.cv-row{grid-template-columns:minmax(0,1fr) 150px 150px auto!important;display:grid;gap:8px;align-items:center}.cv-res{cursor:pointer;text-align:left;font:inherit;color:var(--fg)}
@media(max-width:900px){.cv-row{grid-template-columns:1fr 1fr!important}}
.tg:not([style*="--bad"]):not([style*="--coral"]):not([style*="--warn"]){background:none!important;border-color:transparent!important;padding:0 6px 0 0;font-weight:600;color:var(--muted)}
.tg:not([style*="--bad"]):not([style*="--coral"]):not([style*="--warn"]) svg{color:var(--muted)}
.cc-cat{background:none!important;border:0!important;padding:0 4px 0 0!important;color:var(--muted)!important;font-weight:600}.cc-cat::before{content:"#"}
.cfl:not(.on){background:none;border-color:transparent}.cfl b{display:none}.cfl.on b{display:inline}
.cc-filters{align-items:center;gap:10px}
.agw .msgin,.msgin{flex:1;min-width:200px;resize:none;overflow-y:auto;max-height:180px;min-height:38px;line-height:1.4;padding:8px 6px!important;border:0!important;background:none!important;outline:0!important;box-shadow:none!important;font:inherit;font-size:15px;color:var(--fg)}
.agw form.bar{align-items:flex-end}
.tile{display:grid!important;grid-template-columns:34px minmax(0,1fr);grid-template-rows:auto auto;column-gap:10px;row-gap:0;align-items:center;padding:8px 12px!important;min-height:0}.tile .ti{grid-row:1/span 2;width:32px;height:32px;margin:0}.tile b{font-size:20px!important;line-height:1.1}.tile>*:not(.ti):not(b){font-size:12px;line-height:1.2}
#pmain .tiles{gap:10px}
#pmain .pc>svg{max-height:220px}
#pmain{padding-bottom:120px!important}
.ctr>:nth-child(4){display:none}
.ptb{position:sticky;top:-14px;z-index:30;display:flex;align-items:center;gap:8px;margin:-14px -4px 12px;padding:10px 4px;background:var(--bg);border-bottom:1px solid var(--line)}
.ptb-s{display:flex;align-items:center;gap:10px;width:min(520px,100%);padding:9px 14px;border-radius:999px;border:1px solid var(--line);background:var(--solid);color:var(--muted);cursor:pointer;font:inherit;font-size:14px;box-shadow:0 2px 6px var(--shadow);text-align:left}.ptb-s span{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ptb-s kbd{border:1px solid var(--line);border-radius:6px;padding:0 6px;font-size:12px}.ptb-s:hover{border-color:var(--violet)}
.ptb-m{position:relative;display:grid;place-items:center;width:46px;height:46px;border-radius:50%;border:0;background:var(--blue);color:#fff;cursor:pointer;font:inherit;font-weight:700;box-shadow:0 3px 8px var(--shadow)}.ptb-m:hover{filter:brightness(1.08)}.ptb-m b{position:absolute;top:-4px;right:-4px;min-width:20px;height:20px;border-radius:10px;background:var(--coral);color:#fff;font-size:12px;display:grid;place-items:center;padding:0 5px}
@media(max-width:700px){.ptb-s span{display:none}.ptb-m span{display:none}}
.hero-t{min-width:0;overflow:hidden}.hero-f{min-width:0}.hero-f b{overflow-wrap:anywhere;word-break:break-word}.hero-n{min-width:0;max-width:100%}.hero-c{max-width:100%}
.hero{grid-template-columns:minmax(0,1.25fr) minmax(0,.75fr)}
@media(max-width:1250px){.hero{grid-template-columns:1fr}.hero-i{display:none}}
.agw{height:calc(100dvh - 150px)!important;min-height:420px;margin-top:0}
.agw .agl{padding:8px!important}.agw .agi{padding:8px 10px!important}.agw .agn b{font-size:14px}.agw .agn .m{font-size:12.5px}
.agw .agt{padding:0!important;gap:0!important;overflow:hidden}
.agw .agh{padding:12px 20px!important;margin:0!important;background:var(--solid);border-bottom:1px solid var(--line)}
.agw .chat{padding:16px 20px!important;gap:6px!important;scroll-behavior:auto!important;background:light-dark(#faf7ef,#222313)}
.agw .msg{max-width:100%}.agw .bub{max-width:min(680px,78%)!important;font-size:15px;line-height:1.5}
.agw .msg.user{justify-content:flex-start}.agw .msg.agent .bub.agent{background:var(--solid)!important}
.dsep{display:flex;align-items:center;gap:12px;margin:14px 0 6px;color:var(--muted);font-size:12px;text-transform:capitalize}.dsep::before,.dsep::after{content:"";flex:1;height:1px;background:var(--line)}
.agw .agq{padding:6px 20px 0!important;flex-wrap:nowrap!important;overflow-x:auto;scrollbar-width:none;gap:6px!important;margin:0!important;background:var(--solid)}.agw .agq::-webkit-scrollbar{display:none}.agw .agq .pb,.agw .agq .m{flex:none;white-space:nowrap}
.agw form.bar{margin:8px 16px 14px!important;border-radius:22px!important;padding:6px 6px 6px 12px!important;align-items:flex-end}
.agw .msgin{min-height:36px!important;max-height:150px;padding:8px 6px!important;resize:none!important;field-sizing:content}
.agw form.bar .pb.pri{border-radius:999px;padding:8px 16px;flex:none}
.agw .chls{padding:0 20px}
@media(max-width:900px){.agw .bub{max-width:90%!important}}
.agw .agt{background:linear-gradient(180deg,color-mix(in srgb,var(--ac,var(--violet)) 9%,light-dark(#fbf9f3,#25261a)),light-dark(#fbf9f3,#25261a) 160px)!important}
.agw .agh{border-bottom:2px solid color-mix(in srgb,var(--ac,var(--violet)) 40%,transparent)!important}.agw .agh b{color:var(--ac,var(--violet));font-size:17px}
.agw .chat{background:linear-gradient(180deg,color-mix(in srgb,var(--ac,var(--violet)) 5%,light-dark(#faf7ef,#222313)),light-dark(#f4efe1,#1d1e10))!important}
.agw .bub{box-shadow:0 2px 8px rgba(40,30,10,.16),0 1px 2px rgba(40,30,10,.12)!important;position:relative}
.agw .bub.user{background:linear-gradient(135deg,color-mix(in srgb,var(--violet) 88%,#fff),color-mix(in srgb,var(--violet) 70%,#000))!important;color:#fff!important}
.agw .msg.agent .bub.agent{background:color-mix(in srgb,var(--ac,var(--violet)) 10%,var(--solid))!important;border:1px solid color-mix(in srgb,var(--ac,var(--violet)) 28%,transparent)!important;border-left:5px solid var(--ac,var(--violet))!important}
.agw .bub.user.k-deleg,.agw .bub.user.k-dec,.agw .bub.user.k-meet,.agw .bub.user.k-urg{color:var(--fg)!important;border:1px solid color-mix(in srgb,var(--k) 35%,transparent)!important;border-right:5px solid var(--k)!important;background:color-mix(in srgb,var(--k) 11%,var(--solid))!important}
.agw .bub.k-deleg{--k:#2f80ed}.agw .bub.k-dec{--k:#e8761f}.agw .bub.k-meet{--k:#7b4bc4}.agw .bub.k-urg{--k:#e03131}
.agw .msg.agent .bub.k-urg{background:color-mix(in srgb,#e03131 11%,var(--solid))!important;color:var(--fg)!important;border-left-color:#e03131!important}.agw .msg.agent .bub.k-prop{border-left-color:#0f9f72!important;background:color-mix(in srgb,#0f9f72 10%,var(--solid))!important}
.agw .bub.user .bl{background:color-mix(in srgb,var(--k,#fff) 18%,transparent);color:var(--k,#fff)}
.agw .decr{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:10px 0 2px;padding:8px 10px;border-radius:10px;background:color-mix(in srgb,#e8761f 12%,var(--solid));border:1px solid color-mix(in srgb,#e8761f 35%,transparent);font-size:12.5px;font-weight:700;color:var(--fg)}.agw .decr span{display:inline-flex;align-items:center;gap:5px;margin-right:auto;color:#b45309}.agw .decr.ok{background:color-mix(in srgb,#0f9f72 12%,var(--solid));border-color:color-mix(in srgb,#0f9f72 35%,transparent);color:#0b6b4d}.agw .decr.no{background:color-mix(in srgb,#e03131 10%,var(--solid));border-color:color-mix(in srgb,#e03131 30%,transparent);color:#a61e1e}.agw .bub.user .chl{background:var(--solid)!important;color:var(--fg)!important;border:1px solid var(--line)!important}
.bl{display:flex;width:max-content;align-items:center;gap:5px;font-size:12px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;background:rgba(255,255,255,.22);padding:2px 9px;border-radius:99px;margin-bottom:6px}
.agw .msg.agent .bl{background:color-mix(in srgb,var(--ac,var(--violet)) 18%,transparent);color:var(--ac,var(--violet))}
.agw .dsep span{background:color-mix(in srgb,var(--ac,var(--violet)) 16%,var(--solid));color:var(--ac,var(--violet));font-weight:700;padding:3px 14px;border-radius:99px;border:1px solid color-mix(in srgb,var(--ac,var(--violet)) 30%,transparent)}
.agw .chl{border-radius:99px!important;font-weight:700;border:1px solid transparent!important;background:color-mix(in srgb,var(--c,#6a6196) 14%,var(--solid))!important;color:var(--fg)!important;box-shadow:0 1px 2px rgba(0,0,0,.1)}.agw .chl svg{color:var(--c,#6a6196)}
.agw .chl[data-act=otask]{--c:#0f9f72}.agw .chl[data-act=omail]{--c:#c98400}.agw .chl[data-act=ofiche]{--c:#2f80ed}.agw .chl[data-act=aropen]{--c:#6a45f0}.agw .chl:hover{filter:brightness(.95);transform:translateY(-1px)}
.agw .agi{box-shadow:0 1px 3px rgba(0,0,0,.08)}.agw .agi.on,.agw .agi[aria-current=true]{box-shadow:0 3px 10px color-mix(in srgb,var(--c) 35%,transparent);background:color-mix(in srgb,var(--c) 12%,var(--solid))}
.agw .agq .pb{border:1px solid color-mix(in srgb,var(--ac,var(--violet)) 35%,transparent);background:color-mix(in srgb,var(--ac,var(--violet)) 8%,var(--solid))}
#pmain:has(.agw) .fab{display:none}
#pmain:has(.agw){overflow:hidden;padding-bottom:10px!important}#pmain:has(.agw) .ph,#pmain:has(.agw) .sub{display:none}
.prop{margin-top:10px;padding:10px 12px;border-radius:14px;background:color-mix(in srgb,var(--mint) 14%,var(--solid));border:1px solid color-mix(in srgb,var(--mint) 40%,var(--line));border-left:5px solid var(--mint);display:grid;gap:4px;font-size:13.5px}.prop>b{display:flex;gap:6px;align-items:center}.prop .kv{display:grid;grid-template-columns:90px 1fr;gap:8px;text-align:left}.prop .kv b{font-weight:600;text-align:left}.prop .kv span{color:var(--muted)}.prop a{overflow-wrap:anywhere}
.hero{margin-bottom:10px}.hero-t{padding:12px 20px;gap:6px}.hero-hi{font-size:26px}.hero-d{display:none}.hero-f{padding:9px 14px}.hero-f b{font-size:17px}
.tdw .trow{min-height:58px;transition:none}.tdw .trow *{transition:none}
.tdw .trow .t>b{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tdw{height:calc(100vh - 330px)!important;min-height:340px}
.nts{display:grid;gap:8px}.nts p{margin:0;font-weight:500!important}.nt{display:grid;grid-template-columns:130px 1fr;gap:12px;padding:9px 12px;border-radius:12px;background:var(--solid);border:1px solid var(--line);border-left:5px solid var(--violet)}.nt b{color:var(--violet);font-size:13px}.nt span{line-height:1.5;font-weight:500}.nt.q{border-left-color:var(--blue)}.nt.q b{color:var(--blue)}.nt.no{border-left-color:var(--coral);background:color-mix(in srgb,var(--coral) 8%,var(--solid))}.nt.no b{color:var(--coral)}.nt.nt{border-left-color:var(--gold)}.nt.nt b{color:var(--gold)}.nt.ob{border-left-color:var(--mint)}.nt.ob b{color:var(--mint)}
@media(max-width:640px){.nt{grid-template-columns:1fr}}
.fiche section.wide p,.fgrid p{font-weight:500}
.arm{display:grid;grid-template-columns:240px minmax(0,1fr);gap:16px;align-items:start}.arm-t{position:sticky;top:70px;display:grid;gap:2px;padding:10px;border-radius:16px;background:var(--solid);border:1px solid var(--line);box-shadow:0 3px 10px var(--shadow);max-height:calc(100vh - 150px);overflow:auto}
.arm-t button{display:flex;align-items:center;gap:8px;border:0;background:none;color:var(--fg);padding:7px 10px;border-radius:10px;cursor:pointer;font:inherit;font-size:14px;text-align:left}.arm-t button b{margin-left:auto;font-size:12px;color:var(--muted)}.arm-t button.lv1{margin-left:16px;font-size:13px;color:var(--muted)}.arm-t button:hover{background:var(--bg2)}.arm-t button.on{background:var(--violet);color:light-dark(#fff,#1d1e11)}.arm-t button.on b{color:inherit}
.arm-q{flex:1;min-width:180px}
.ar-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:12px}.ar-card{display:grid;border-radius:16px;background:var(--solid);border:1px solid var(--line);box-shadow:0 3px 10px var(--shadow);overflow:hidden}
.ar-main{display:grid;gap:4px;text-align:left;border:0;background:none;color:var(--fg);padding:14px;cursor:pointer;font:inherit}.ar-main:hover{background:var(--bg2)}.ar-ic{display:grid;place-items:center;width:42px;height:42px;border-radius:12px;background:color-mix(in srgb,var(--violet) 14%,transparent);color:var(--violet)}.ar-main b{font:700 14px/1.3 var(--serif);overflow-wrap:anywhere}.ar-path{font-size:12px}
.ar-act{display:flex;flex-wrap:wrap;gap:6px;padding:6px 10px 10px;align-items:center}.ar-act select{flex:1 1 120px;min-width:0;font-size:12px}
@media(max-width:900px){.arm{grid-template-columns:1fr}.arm-t{position:static;max-height:none;grid-template-columns:repeat(2,1fr)}}
.fd{max-width:860px;width:min(860px,100%);padding:0;background:var(--bg)}.fd-bar{display:flex;gap:8px;padding:12px 18px;border-bottom:1px solid var(--line);position:sticky;top:0;background:var(--solid);z-index:2}
.fd-doc{padding:22px 34px 30px;display:grid;gap:12px;background:#fffdf8;color:#2f3012;font-family:var(--serif)!important}.fd-doc *{font-family:inherit;font-weight:400}.fd-doc b,.fd-doc th,.fd-doc h2,.fd-doc h3,.fd-t td.k{font-weight:700}.fd-doc h2{margin:0;font:700 24px/1.2 var(--serif)!important;color:#2f3012}.fd-sub{margin:2px 0 0;color:#6d6e45;font-size:13px}
.fd-s h3{margin:6px 0 6px;font:700 15px var(--serif)!important;color:#4f5020}.fd-s p,.fd-s li{font-size:13.5px;line-height:1.55;margin:0 0 6px}.fd-act{display:flex;gap:10px;align-items:flex-start;justify-content:space-between;list-style:none;margin-left:-20px!important;padding:6px 8px;border-radius:9px;background:color-mix(in srgb,var(--k,#d1a42c) 8%,#fff);border:1px solid color-mix(in srgb,var(--k,#d1a42c) 22%,transparent)}.fd-act::marker{content:""}.fd-tx{flex:1}.fd-ck{display:grid;place-items:center;padding-top:2px}.fd-ck input{width:16px;height:16px;accent-color:var(--k,#4f5020)}.fd-s{border:1px solid color-mix(in srgb,var(--k) 28%,transparent);border-left:5px solid var(--k);border-radius:12px;background:color-mix(in srgb,var(--k) 6%,#fffdf8);padding:0;overflow:hidden;box-shadow:0 1px 3px rgba(60,50,10,.08)}.fd-s>summary{display:flex;align-items:center;gap:10px;padding:10px 14px;cursor:pointer;list-style:none;background:color-mix(in srgb,var(--k) 12%,transparent)}.fd-s>summary::-webkit-details-marker{display:none}.fd-s>summary::after{content:"▾";margin-left:auto;color:var(--k);font-size:14px;transition:transform .15s}.fd-s:not([open])>summary::after{transform:rotate(-90deg)}.fd-s .fd-h{font:700 15px var(--serif)!important;color:color-mix(in srgb,var(--k) 55%,#2f3012)}.fd-num{display:grid;place-items:center;min-width:24px;height:24px;border-radius:99px;background:var(--k);color:#fff;font:800 12px system-ui!important}.fd-cnt{font:700 11px system-ui!important;background:color-mix(in srgb,var(--k) 18%,#fff);color:color-mix(in srgb,var(--k) 70%,#000);border-radius:99px;padding:1px 8px}.fd-b{padding:10px 16px 8px}.fd-doc b.ld{color:var(--k,#4f5020);background:none;font-weight:800}.fd-doc .fd-s li::marker{color:var(--k)}.fd-s.key{padding:0;background:color-mix(in srgb,var(--k) 6%,#fffdf8);border:1px solid color-mix(in srgb,var(--k) 28%,transparent);border-left:5px solid var(--k);border-radius:12px}.fd-s.key li{font-weight:400}.fd-toc{display:flex;flex-wrap:wrap;gap:6px}.fd-toc button{border:1px solid color-mix(in srgb,var(--k) 40%,transparent);background:color-mix(in srgb,var(--k) 10%,#fff);color:color-mix(in srgb,var(--k) 70%,#000);border-radius:99px;padding:4px 11px;font:700 12px system-ui;cursor:pointer}.fd-toc button:hover{background:var(--k);color:#fff}.fd-bt{display:flex;gap:6px;flex:none}.fd-bt .pb{padding:3px 9px;font-size:12px}@media(max-width:760px){.fd-act{flex-direction:column;gap:4px}}.fd-s ul{margin:0;padding-left:20px}.fd-n{color:#6d6e45;font-size:12px!important}
.fd-c{padding:10px 14px;border-radius:10px;background:#e8efd8;border-left:4px solid #4f5020;font-size:13.5px;line-height:1.55}.fd-c.warn{background:#f8ecd6;border-left-color:#d1a42c}
.fd-t{width:100%;border-collapse:collapse;font-size:12.5px}.fd-t th{background:#4f5020;color:#fff;text-align:left;padding:6px 8px}.fd-t td{border:1px solid #d6d3b4;padding:6px 8px;vertical-align:top;line-height:1.45}.fd-t td.k{font-weight:700;width:18%}.fd-src a{overflow-wrap:anywhere}
.fd-doc footer{border-top:1px solid #d6d3b4;padding-top:8px;color:#6d6e45;font-size:12px}
@media print{body>*:not(.pmodal.printable){display:none!important}.pmodal.printable{position:static!important;background:none!important;display:block!important;padding:0!important}.pmodal.printable .fd{box-shadow:none!important;border:0!important;max-height:none!important;overflow:visible!important}.fd-bar{display:none!important}.fd-doc{padding:0!important}.fd-s,.fd-t tr{break-inside:avoid}}
.fz2{position:relative;display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:12px;margin-top:6px}.fz2::before{content:"";position:absolute;left:0;right:0;top:34px;height:4px;border-radius:99px;background:linear-gradient(90deg,var(--violet),var(--gold),var(--blue))}
.fm2{display:grid;gap:7px;align-content:start;position:relative}.fm2-h{display:flex;justify-content:space-between;align-items:baseline;font:700 15px var(--serif);text-transform:capitalize;padding:0 2px 12px}.fm2-h span{font-size:12px;color:var(--muted)}.fm2-dot{position:absolute;left:2px;top:28px;width:16px;height:16px;border-radius:50%;background:var(--violet);border:3px solid var(--bg);box-shadow:0 2px 6px var(--shadow)}
.fe2{display:grid;grid-template-columns:30px 1fr;gap:8px;align-items:start;padding:8px 10px;border-radius:12px;background:color-mix(in srgb,var(--c) 14%,var(--solid));border:1px solid color-mix(in srgb,var(--c) 38%,var(--line));border-left:4px solid var(--c);box-shadow:0 2px 6px var(--shadow);cursor:pointer;font-size:13px;line-height:1.3}.fe2:hover{box-shadow:0 5px 14px var(--shadow)}.fe2 time{font:700 15px var(--serif);color:var(--c)}.fe2 span{overflow-wrap:anywhere}.fe2-0{margin:6px 2px;font-size:12px}
@media(max-width:1100px){.fz2{grid-template-columns:repeat(3,minmax(0,1fr))}.fz2::before{display:none}}@media(max-width:700px){.fz2{grid-template-columns:1fr 1fr}}
/* pleine largeur */
.pwrap{max-width:none!important}#pmain>.printhead{max-width:none!important}#pmain{padding-left:clamp(14px,2vw,32px)!important;padding-right:clamp(14px,2vw,32px)!important}
.ptb{margin-left:calc(-1 * clamp(14px,2vw,32px))!important;margin-right:calc(-1 * clamp(14px,2vw,32px))!important;padding-left:clamp(14px,2vw,32px)!important;padding-right:clamp(14px,2vw,32px)!important}
.hero{width:100%}
/* Aujourd'hui : plus de défilement interne */
.tdw{height:auto!important;min-height:0!important}.tdl,.tdr{overflow:visible!important;height:auto!important}.tdr .wg{height:auto!important}
@media(min-width:1100px){.tdw{grid-template-columns:minmax(0,5fr) minmax(0,6fr)!important;align-items:stretch}}
/* Planning : jours plus grands, volet jour plus large */
.cal-wrap{grid-template-columns:minmax(0,1fr) 380px!important}.cd{min-height:104px!important}
@media(max-width:1100px){.cal-wrap{grid-template-columns:1fr!important}}
.agd{margin-bottom:14px}.agd-h{display:flex;gap:10px;align-items:baseline;padding:4px 2px 6px;border-bottom:2px solid var(--line);margin-bottom:6px}.agd-h b{font:700 17px var(--serif);text-transform:capitalize}.agd-h span{font-size:12px;color:var(--muted)}
.agr{display:grid;grid-template-columns:58px 12px 1fr auto auto;gap:10px;align-items:center;padding:7px 8px;border-radius:10px;cursor:pointer}.agr:hover{background:var(--bg2)}.agr.done{opacity:.55;text-decoration:line-through}.agr time{font-size:13px;color:var(--muted);text-align:right}.agr .dot{width:10px;height:10px;border-radius:50%;background:var(--c)}.agr .t b{display:block;font-size:14.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.agr .t .m{display:block;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ftabs{display:flex;gap:6px;padding:10px 22px 0;border-bottom:1px solid var(--line);overflow-x:auto}.ftab{display:inline-flex;align-items:center;gap:6px;border:0;background:none;padding:10px 14px;border-radius:10px 10px 0 0;font:inherit;font-weight:600;color:var(--muted);cursor:pointer;border-bottom:3px solid transparent;white-space:nowrap}.ftab i{font-style:normal;font-size:12px;background:color-mix(in srgb,var(--c) 14%,transparent);color:var(--c);border-radius:99px;padding:1px 7px}.ftab.on{color:var(--c);border-bottom-color:var(--c)}.ftab:hover{background:color-mix(in srgb,var(--c) 7%,transparent)}
.fp:not(.on){display:none}.fgrid h5{margin:12px 0 4px;font-size:12px;letter-spacing:.04em;text-transform:uppercase;color:var(--muted)}
.ftf{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px}.ftfc{border:1px solid var(--line);background:var(--bg);border-radius:99px;padding:5px 12px;font:inherit;font-size:12.5px;cursor:pointer;color:var(--muted)}.ftfc.on{background:var(--c);border-color:var(--c);color:#fff}
.ftl{position:relative}.ftli{display:grid;grid-template-columns:130px 14px 1fr;gap:12px;padding:0 0 16px}.ftw{display:block!important;text-align:right;font-size:12.5px;align-self:start;line-height:1.35}.ftw b{display:block}.ftw span{display:block!important;margin:0!important;color:var(--muted);font-size:12px}.ftd{position:relative;width:12px;height:12px;border-radius:50%;background:var(--c);margin-top:4px;box-shadow:0 0 0 4px color-mix(in srgb,var(--c) 18%,transparent)}.ftli::before{content:"";position:absolute;left:150px;top:18px;bottom:-4px;width:2px;background:var(--line)}.ftli{position:relative}.ftli:last-child::before{display:none}.ftb{background:color-mix(in srgb,var(--c) 6%,var(--bg));border:1px solid var(--line);border-left:3px solid var(--c);border-radius:10px;padding:9px 12px}.ftb>b{display:block;margin-top:4px}.ftx{margin-top:6px}
.ftl[data-k=event] .ftli:not([data-t=event]),.ftl[data-k=mail] .ftli:not([data-t=mail]),.ftl[data-k=doc] .ftli:not([data-t=doc]),.ftl[data-k=task] .ftli:not([data-t=task]),.ftl[data-k=note] .ftli:not([data-t=note]){display:none}
@media(max-width:640px){.tli{grid-template-columns:1fr}.ftli::before,.tld{display:none}.tlw{text-align:left}}
.netw{overflow-x:auto}.netw svg{min-width:640px;max-height:640px}.netw text{font-family:inherit}.seg{display:inline-flex;gap:6px}
#pv{background:var(--bg)}
#pv,.pmodal{color:var(--fg)}
#pv,.pmodal{font-family:ui-sans-serif,system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif}
#pv *:not(svg):not(path){font-family:inherit}
#pmain h2,#pmain h3,.ptabs>button,.psub button,.tile b,.fiche h3,.scard>header h3{font-family:var(--serif)}
#pmain h2{font:400 30px var(--script)}
#pmain h2{letter-spacing:0}#pmain h2 .hi{border-radius:50%}
#pmain h3,.scard>header h3,.fiche h3{font-family:var(--serif)}
.tile{background:linear-gradient(135deg,color-mix(in srgb,var(--c) 24%,var(--solid)),color-mix(in srgb,var(--c) 8%,var(--solid)));box-shadow:0 4px 12px var(--shadow),inset 0 1px 0 rgba(255,255,255,.5);border:1px solid color-mix(in srgb,var(--c) 45%,var(--line));border-left:5px solid var(--c);border-radius:14px}
.tile b{font-size:26px;color:var(--c)}
.pc,.scard,.fiche{border-radius:16px;border-color:color-mix(in srgb,var(--violet) 22%,var(--line));box-shadow:0 4px 14px var(--shadow)}
.row:nth-child(even){background:color-mix(in srgb,var(--violet) 4%,transparent)}
#pmain .pc>h3{color:var(--violet);border-bottom:1px solid var(--line);padding-bottom:8px}
.row{border-radius:12px}
.pb{border-radius:999px;box-shadow:0 2px 0 rgba(0,0,0,.14),0 3px 8px var(--shadow)}.pb:active{transform:translateY(1px);box-shadow:none}.pb.pri{background:var(--violet);color:light-dark(#fff,#1d1e11);border-color:var(--violet)}
.tg{border-radius:999px}
#phead{background:linear-gradient(180deg,light-dark(#cfe0a6,#2c3014),light-dark(#e3ebc8,#22240f));box-shadow:0 3px 10px var(--shadow);border-bottom:1px solid var(--line)}
.psub{background:light-dark(#eef0dd,#2a2c17)!important;border-top:1px solid var(--line)}
.psub button[aria-selected="true"]{background:var(--violet);color:light-dark(#fff,#1d1e11)}
@media(min-width:900px){
 body #pv{display:grid;grid-template-columns:var(--sw,224px) minmax(0,1fr);grid-template-rows:minmax(0,1fr)}
 #pv.navoff{--sw:0px}#pv.navoff #phead{display:none}
 #phead{grid-column:1;height:100%;overflow:auto;border-right:1px solid var(--line);border-bottom:0;background:light-dark(#f8f5ee,#202111);box-shadow:none}
 #pmain{grid-column:2}
 .ptop{flex-direction:row;flex-wrap:wrap;align-items:center;gap:6px;padding:12px 10px;overflow:visible}
 .ptop .proj{flex-basis:100%;padding:2px 4px 6px}.plogo{height:34px}
 .ptabs{flex-basis:100%;flex-direction:column;gap:1px;overflow:visible;flex:none;margin-top:6px}
 .ptabs>button{border:0;border-radius:12px;margin:0;padding:9px 12px;font-size:17px;font-family:var(--serif);color:var(--fg);border-bottom:0;width:100%}
 .ptabs>button:hover{background:light-dark(#ece8dc,#2b2c1b)}
 .ptabs>button[aria-selected="true"]{background:var(--violet);color:light-dark(#fff,#1d1e11);box-shadow:0 3px 8px var(--shadow)}
 .ptabs>button .n{background:color-mix(in srgb,var(--c,var(--coral)) 85%,#000)}
 .psub{flex-direction:column;gap:1px;margin:2px 0 6px 14px;padding:1px 0 1px 8px;border-left:1px solid var(--line);background:none!important;border-top:0;overflow:visible}
 .psub button{border-radius:9px;padding:5px 10px;font-size:15px;font-family:var(--serif);color:var(--fg);width:100%;justify-content:flex-start}
 .psub button[aria-selected="true"]{background:light-dark(#e4e7d4,#33351f);color:var(--violet);font-weight:700}
 .psub button:hover{background:light-dark(#ece8dc,#2b2c1b)}
}
@media(max-width:899px){.ptabs{flex-wrap:wrap;overflow:visible}.psub{flex-basis:100%;background:none!important;border:0;padding:4px 0}}
@media(max-width:760px){#phead .ptop{flex-wrap:nowrap;flex-direction:column;align-items:stretch;padding:6px 8px;gap:2px}#phead .ptop .proj{padding:0 4px}#phead .plogo{height:26px}#phead .ptabs{flex-direction:row!important;flex-wrap:nowrap!important;overflow-x:auto!important;margin-top:0;gap:2px;align-items:center;scrollbar-width:none}#phead .ptabs>button{width:auto;flex:none;padding:7px 11px;font-size:15px}#phead .psub{flex-direction:row!important;flex:none;margin:0 6px 0 0;padding:0 6px;border-left:1px solid var(--line);gap:2px;width:auto;overflow:visible}#phead .psub button{width:auto;flex:none;white-space:nowrap;padding:6px 10px;font-size:14px}#phead .ptools{padding:2px 0}}
/* densité : moins de défilement */
#pmain{padding:14px clamp(12px,2vw,26px) 70px;font-size:13.5px}
#pmain h2{font-size:26px}#pmain .sub{margin:2px 0 10px}
.pc{padding:12px 14px;gap:8px}.tile{padding:10px 12px}.tile b{font-size:22px}
.row{padding-top:7px;padding-bottom:7px}
.hzk2{padding:8px 14px}.hzk2 b{font-size:22px}.hzo li{padding:9px 14px!important}.tlR{padding:7px 12px}
.scard{padding:2px 18px 4px;margin-bottom:12px}.srow{padding:10px 0}

`;
document.head.appendChild(css4);
if (!document.getElementById("pfont2")) document.head.appendChild(Object.assign(document.createElement("link"), { id: "pfont2", rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Libre+Baskerville:ital,wght@0,400;0,700;1,400&family=Parisienne&display=swap" }));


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
  const nf = v => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(v) + " €";
  if (!Vv.length || Vv.every(v => v === 0)) return `<p class="m" style="padding:20px 6px">Rien à afficher pour l'instant.</p>`;
  const W2 = 760, H2 = 300, pl = 24, pr = 24, pt = 40, pb = 40, bw = (W2 - pl - pr) / Math.max(1, L.length);
  if (c.type === "line") {
    const lo = Math.min(...Vv), hi = Math.max(...Vv), span = hi - lo || Math.max(1, Math.abs(hi) * .1), y0 = lo - span * .25, y1 = hi + span * .25;
    const Y = v => pt + (H2 - pt - pb) * (1 - (v - y0) / (y1 - y0)), pts = Vv.map((v, i) => [pl + bw * (i + .5), Y(v)]);
    const area = `M${pts[0][0]},${H2 - pb} L${pts.map(q => q.join(",")).join(" L")} L${pts[pts.length - 1][0]},${H2 - pb}Z`;
    return `<svg class="chart" viewBox="0 0 ${W2} ${H2}" role="img"><path d="${area}" fill="#8b6bff" opacity=".12"/><polyline fill="none" stroke="#6d4cff" stroke-width="3.5" stroke-linejoin="round" points="${pts.map(q => q.join(",")).join(" ")}"/>${pts.map((q, i) => `<circle cx="${q[0]}" cy="${q[1]}" r="${i === pts.length - 1 ? 7 : 5}" fill="${i === pts.length - 1 ? "#e0a45c" : "#6d4cff"}"/><text x="${q[0]}" y="${H2 - 12}" font-size="16" font-weight="600" text-anchor="middle" fill="currentColor" opacity=".75">${esc(L[i])}</text><text x="${q[0]}" y="${i > 0 && Vv[i] < Vv[i - 1] ? q[1] + 30 : q[1] - 14}" font-size="16" font-weight="700" text-anchor="middle" fill="currentColor">${nf(Vv[i])}</text>`).join("")}</svg>`;
  }
  const unit = c.unit === undefined ? " €" : c.unit, nf2 = v => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(v) + unit;
  const mx = Math.max(1, ...Vv.map(Math.abs)), neg = Vv.some(v => v < 0), top = pt, bot = H2 - pb, base = neg ? top + (bot - top) / 2 : bot, half = neg ? (bot - top) / 2 : bot - top, bwid = Math.min(72, bw - 16);
  const grid = [0, 1, 2, 3].map(k => { const y = bot - (bot - top) * k / 3; return neg ? "" : `<line x1="${pl}" x2="${W2 - pr}" y1="${y}" y2="${y}" stroke="currentColor" opacity="${k ? ".08" : ".25"}"/>`; }).join("");
  return `<svg class="chart" viewBox="0 0 ${W2} ${H2}" role="img">${grid}${neg ? `<line x1="${pl}" x2="${W2 - pr}" y1="${base}" y2="${base}" stroke="currentColor" opacity=".25"/>` : ""}${Vv.map((v, i) => { const h = half * Math.abs(v) / mx, up = v >= 0, cx = pl + bw * (i + .5), x = cx - bwid / 2, y = up ? base - h : base, last = i === Vv.length - 1; return `<rect x="${x}" y="${y}" width="${bwid}" height="${Math.max(h, 3)}" rx="8" fill="${up ? (last ? "#6d4cff" : "#9a86ff") : "#d98e6a"}"/><text x="${cx}" y="${H2 - 12}" font-size="14" font-weight="600" text-anchor="middle" fill="currentColor" opacity=".7">${esc(L[i])}</text>${v ? `<text x="${cx}" y="${up ? y - 8 : y + h + 18}" font-size="14" font-weight="700" text-anchor="middle" fill="currentColor">${nf2(v)}</text>` : ""}`; }).join("")}</svg>`;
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
const cashBal = () => of("cash").filter(inProj).filter(c => !c.data.pending && c.data.date <= today()).reduce((a, c) => a + (+c.data.amount || 0), 0);
const PRN = { high: 3, normal: 2, low: 1 };
const taskSort = { due: (a, b) => (a.data.due || "9999").localeCompare(b.data.due || "9999") || b.ts - a.ts, recent: (a, b) => b.ts - a.ts, prio: (a, b) => PRN[b.data.prio || "normal"] - PRN[a.data.prio || "normal"] || taskSort.due(a, b), title: (a, b) => (a.data.title || "").localeCompare(b.data.title || "", "fr") };
const dayAgo = () => Date.now() - 864e5;
const passedPrep = t => { const d = t.data; if (d.done || !/(fiche|prépar|prepar|à relire avant|avant la visio)/i.test(d.title || "") || /compte rendu|suite à|après/i.test(d.title || "")) return false; const ev = taskLinks(t).filter(i => i.kind === "event"); return ev.length > 0 && ev.every(e => evPast(e.data)); };
const extUrl = i => { const d = i.data || {}, u = [d.link, d.url, d.src && d.src.url].find(x => x && safeUrl(x)); return u || (d.src && d.src.id && typeof gmBase === "function" ? gmBase() + encodeURIComponent(d.src.id) : ""); };
const TYP = { cours: ["Cours", "#2f80ed"], visio: ["Visio", "#6a45f0"], evt: ["Événement", "#ae3ec9"], rdv: ["Rendez-vous", "#0f9f72"], dl: ["Échéance", "#c98400"], dec: ["Décision", "#e8761f"], rep: ["Réponse", "#d6336c"], prep: ["Préparation", "#1098ad"], lec: ["Lecture", "#7b8a2d"], suivi: ["Suivi", "#6a6196"], fond: ["Si temps", "#a79fd6"], work: ["Docaposte", "#5c677d"], ferie: ["Férié", "#e03131"], exam: ["Examen", "#c92a2a"] };
const taskTyp = t => { const ti = (t.data.title || "").trim(); return TYP[bgTask(t) ? "fond" : /^(décid|choisir|trancher|arbitrer|candidater)/i.test(ti) || (t.data.choices || []).length ? "dec" : /^(répond|relanc|confirm|envoy|écrire|valider la présence|contacter|appeler|rappeler)/i.test(ti) ? "rep" : /^(prépar|rédiger|construire|élaborer|compléter|remplir|finaliser|préparer)/i.test(ti) ? "prep" : isReadTask(t) ? "lec" : "suivi"]; };
const evTyp = d => TYP[d.kind === "work" ? "work" : d.kind === "ferie" ? "ferie" : d.exam ? "exam" : d.course ? "cours" : /remise|cérémonie|ceremonie|soirée|soiree|trophée|trophee|salon|conférence|conference|webinaire|forum|anniversaire|\b\d+ ans\b|prix\b|inauguration|congrès|congres|atelier|séminaire/i.test(d.title || "") ? "evt" : safeUrl(d.link) || /visio|teams|meet|zoom/i.test(d.title || "") ? "visio" : "rdv"];
const choiceTyp = c => { const l = c.label || "", t = l + " " + (c.detail || "");
  if (/^(ne pas|ne rien|ignorer|laisser)/i.test(l)) return ["Sans réponse", "#6a6196", "x"];
  if (/d[ée]clin|refus|annul|indisponible|^non\b/i.test(l)) return ["Décliner", "#e03131", "x"];
  if (/accept|confirm|particip|^oui|valider|signer|inscri|je viens|proposer un [ée]change/i.test(t)) return ["Accepter", "#0f9f72", "check"];
  if (/contre|reporter|repouss|autre date|autre cr[ée]neau|demander|pr[ée]ciser/i.test(t)) return ["Contre-proposition", "#e8761f", "clock"];
  if (/\d\s?h|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|\b\d{1,2}\s(janv|f[ée]vr|mars|avr|mai|juin|juil|ao[uû]t|sept|oct|nov|d[ée]c)/i.test(t)) return ["Créneau", "#2f80ed", "calendar"];
  return ["Choix", "#6a45f0", "flag"]; };
const ttag = ty => `<span class="ttag" style="--c:${ty[1]}">${ty[0]}</span>`;
const agentJob = t => !!t.data.agentOnly || (!!t.data.from && /^(Rechercher|Trouver|Chercher|Collecter|Compiler)\b/i.test(t.data.title || ""));
const bgTask = t => !!t.data.memo || agentJob(t) || passedPrep(t) || (t.data.prio !== "high" && /(valid|relire|publi|prépar).*(publication|post\b|linkedin|lettre d.information|newsletter|prospection|brouillons? de mails?)|prospection/i.test(t.data.title || ""));
const nowTask = t => { const d = t.data; if (d.done || bgTask(t)) return false; if (d.choices && d.choices.length && !d.chosen) return true; const td = today(); return (d.due && d.due <= td) || (d.from === "mail" && d.prio === "high" && d.due && dd(d.due) <= 3); };
const taskFilter = t => { const td = today(), d = t.data.due; switch (UI.tf) { case "now": return nowTask(t); case "late": return !t.data.done && d && d < td; case "today": return !t.data.done && d === td; case "week": return !t.data.done && d && dd(d) >= 0 && dd(d) <= 7; case "nodate": return !t.data.done && !d; case "done": return t.data.done; default: return !t.data.done; } };
function calItems() {
  const m = {}, add = (d, x) => { if (d) (m[d] ||= []).push(x); }, p = PREF();
  of("event").filter(inProj).forEach(e => { const st = e.data.start || ""; add(st.slice(0, 10), { k: "ev", col: evTyp(e.data)[1], done: evPast(e.data), id: e.id, t: evT(st), label: e.data.title, link: e.data.link, notes: e.data.notes, src: e.data.src, o: st.length > 10 ? st.slice(11, 16) : "00:00" }); });
  of("task").filter(inProj).filter(t => p.showDone || !t.data.done).forEach(t => add(t.data.due, { k: "tk", col: taskTyp(t)[1], id: t.id, label: t.data.title, done: !!t.data.done, notes: t.data.notes, src: t.data.src, o: "99:98" }));
  of("deadline").filter(inProj).filter(d => !d.data.done).forEach(d => add(d.data.date, { k: "dl", col: TYP.dl[1], id: d.id, label: d.data.label, notes: d.data.notes, src: d.data.src, o: "99:99" }));
  { const g = {}; edtEvents().forEach(e => { (g[e.data.start.slice(0, 10) + "|" + (e.data.kind || "cours")] ||= []).push(e); }); Object.entries(g).forEach(([k, a]) => { const [day, kd] = k.split("|"), f = a[0], last = a[a.length - 1], tm = f.data.start.length > 10 ? f.data.start.slice(11, 16) : ""; add(day, { k: "cr", col: evTyp(f.data)[1], id: f.id, t: kd === "work" ? "09:00" : tm, label: kd === "cours" ? "Cours" + (a.length > 1 ? " (" + a.length + ")" : " : " + f.data.title) : kd === "work" ? "Docaposte 9h à 17h" : f.data.title, done: new Date(last.data.end || last.data.start + "T23:59").getTime() < Date.now(), o: kd === "ferie" ? "00:00" : tm }); }); }
  Object.values(m).forEach(a => a.sort((x, y) => x.o.localeCompare(y.o)));
  return m;
}
const sortSel = (key, opts) => `<span class="sortg noprint" role="group" aria-label="Trier"><b>${I("sort", 14)}Trier</b>${opts.map(([v, l], i) => `<button type="button" class="${(UI[key] || opts[0][0]) === v ? "on" : ""}" data-act="sortset" data-k="${key}" data-v="${v}">${l}</button>`).join("")}</span>`;
const head = (ic, c, title, sub) => `<div class="ph"><div><h2><span class="hi" style="--c:var(--${c})">${I(ic, 22)}</span>${title}</h2><p class="sub">${sub}</p></div><div class="phr noprint">${HIST.length ? `<button class="pb" data-act="back" title="Revenir à l'écran précédent">${I("chevl", 15)}Retour</button>` : ""}</div></div>`;
const taskRow = t => { const d = t.data, td = today(), late = !d.done && d.due && d.due < td, c = d.done ? "var(--line)" : d.prio === "high" ? "var(--bad)" : d.due ? `var(--${urg(d.due)})` : "var(--line)";
  return `<div class="row trow${d.done ? " done" : ""}" data-act="otask" data-id="${t.id}" style="--c:${c};cursor:pointer"><input type="checkbox" data-act="tdone" data-id="${t.id}"${d.done ? " checked" : ""} aria-label="Fait"><div class="t" data-act="otask" data-id="${t.id}" style="cursor:pointer" title="Ouvrir la fiche de la tâche"><b>${esc(d.title)}</b><div class="tags">${ttag(taskTyp(t))}${dueTag(d.due, d.done)}${d.prio === "high" && !d.done ? tg("Priorité", "warn", "flag") : ""}${d.choices && d.choices.length && !d.chosen && !d.done ? tg("Décision à prendre", "warn", "flag") : ""}${d.delegated && d.agentStatus === "doing" ? tg("En cours", "muted", "send") : ""}${d.dropped ? tg(d.dropped === "hors-sujet" ? "Non pertinente" : "Abandonnée", "muted", "x") : ""}${d.agent && AGENTS.some(x => x.id === d.agent) && !d.done ? `<span class="own">${esc(agOf(d.agent).name)}</span>` : ""}</div></div>${!d.done ? ib("send", "delegate", t.id, d.delegated ? "Redéléguer à l'agent" : "Déléguer à l'agent") : ""}${!d.done ? ib("clock", "snooze", t.id, "Repousser à plus tard") + ib("x", "drop", t.id, "Abandonner ou non pertinent") : ""}${ib("edit", "edit", t.id, "Modifier")}${ib("trash", "rm", t.id, "Supprimer", "no")}</div>`; };


// ---------- rapports de stratégie ----------
const CONF = { H: ["Confiance haute", "mint"], M: ["Confiance moyenne", "gold"], L: ["Confiance faible", "bad"], F: ["Confiance faible", "bad"] };
const fmt = t => esc(t).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")
  .replace(/https?:\/\/([^\s/<)]+)[^\s<)]*/g, (m, h) => `<a class="lnk" href="${m.replace(/[.,;]$/, "")}" target="_blank" rel="noopener">${h.replace(/^www\./, "")}</a>`)
  .replace(/\[([A-Z]\d{1,2})\]/g, (m, id) => `<a class="cite" data-act="src" data-id="${id}" href="#">${id}</a>`)
  .replace(/\{F\}/g, tg("Fait", "mint")).replace(/\{D\}/g, tg("Déclaratif", "blue")).replace(/\{E\}/g, tg("Estimation", "gold"))
  .replace(/\{H\}/g, tg("Confiance haute", "mint")).replace(/\{M\}/g, tg("Confiance moyenne", "gold")).replace(/\{L\}/g, tg("Confiance faible", "bad"));
const sumItem = x => {
  const TOK = /\[[A-Z]\d{1,2}\]|\{[FDEHML]\}/g, meta = [...new Set(x.match(TOK) || [])].join(" ");
  const t = x.replace(TOK, "").replace(/\s+([.,;:])/g, "$1").replace(/\s{2,}/g, " ").trim();
  let k = t.indexOf(" : "); if (k < 0 || k > 95) { const m = t.match(/^.{25,150}?[.;](\s|$)/); k = m ? m[0].length : -1; }
  const head = k > 0 ? t.slice(0, k).trim().replace(/\s*[:;.]$/, "") : t, rest = k > 0 ? t.slice(k).replace(/^\s*[:;.]?\s*/, "") : "";
  return `<li><div class="sh">${fmt(head)}</div>${rest ? `<p class="sdp">${fmt(rest)}</p>` : ""}${meta ? `<div class="sm">${fmt(meta)}</div>` : ""}</li>`;
};
const PRIOC = { 1: "bad", 2: "gold", 3: "blue" }, IMPC = { Fort: "mint", Moyen: "gold", Faible: "muted" }, EFFC = { Faible: "mint", Moyen: "gold", Élevé: "bad" };
const recHtml = c => `<details class="reco" style="--c:var(--${PRIOC[c.prio] || "violet"})"><summary><span class="rp">P${c.prio || "?"}</span><b>${fmt(c.t)}</b><span class="tags">${tg("Impact " + c.impact, IMPC[c.impact] || "muted", "trend")}${tg("Effort " + c.effort, EFFC[c.effort] || "muted", "clock")}</span></summary><div class="rw"><span>Prochaine étape</span><div>${fmt(c.next)}</div></div><div class="rw"><span>Pourquoi</span><div>${fmt(c.why)}</div></div>${c.risk ? `<div class="rw"><span>Risque</span><div>${fmt(c.risk)}</div></div>` : ""}</details>`;
const tableHtml = t => `<div class="tscroll"><table class="pt rt"><thead><tr>${t.cols.map(c => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${t.rows.map(rw => `<tr>${rw.map((c, j) => `<td${j === 0 ? ' class="fc"' : ""}>${fmt(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
const secBody = (x, syn) => `${x.p ? `<p>${fmt(x.p)}</p>` : ""}${x.bullets ? `<ul>${x.bullets.map(b => `<li>${fmt(b)}</li>`).join("")}</ul>` : ""}
    ${x.canvas ? `<div class="canvas">${x.canvas.map(c => `<div class="cv" style="--c:var(--${c.c || "violet"})"><h4>${esc(c.h)}</h4><ul>${c.items.map(b => `<li>${fmt(b)}</li>`).join("")}</ul></div>`).join("")}</div>` : ""}
    ${x.table ? (syn ? synTable(x.table) : tableHtml(x.table)) : ""}
    ${x.chart ? `<div class="pc" style="max-width:640px">${x.chartTitle ? `<h3>${esc(x.chartTitle)}</h3>` : ""}${chart(x.chart)}</div>` : ""}
    ${x.sim ? simHtml() : ""}
    ${x.note ? (syn ? `<div class="syn-note syn-t-${SYN_TONE[x.note.tone] || "wait"}">${I(x.note.tone === "bad" ? "alert" : "bolt", 16)}<div>${fmt(x.note.text)}</div></div>` : `<div class="callout" style="--c:var(--${x.note.tone || "gold"})">${I(x.note.tone === "bad" ? "alert" : "bolt", 16)}<div>${fmt(x.note.text)}</div></div>`) : ""}`;
function reportHtml(r) {
  const d = r.data, sec = (x, i) => `<details class="rsec" open><summary><h3><i>${i + 1}</i>${esc(x.h)}</h3></summary>${secBody(x)}</details>`;
  const rec = recHtml;
  return `<article class="rep">
    <div class="rmeta noprint">${tg(d.status || "À jour", d.status === "À vérifier" ? "gold" : "mint", d.status === "À vérifier" ? "alert" : "check")}${tg("Mis à jour le " + (d.asof || ""), "muted", "clock")}${d.next ? tg("Prochaine révision : " + d.next, "blue", "refresh") : ""}</div>
    ${d.kpis ? `<div class="kps">${d.kpis.map(k => { const cs = (k.l.match(/\[[A-Z]\d{1,2}\]/g) || []).join(" "); return `<div class="kp" style="--c:var(--${k.tone || "violet"})"><b>${esc(k.v)}</b><span>${fmt(k.l.replace(/\s*\[[A-Z]\d{1,2}\]/g, ""))}</span>${cs ? `<em>${fmt(cs)}</em>` : ""}</div>`; }).join("")}</div>` : ""}
    ${d.summary ? `<div class="rsum"><h3>${I("target", 16)}À retenir</h3><ol>${d.summary.map(sumItem).join("")}</ol></div>` : ""}
    ${d.recos ? `<div class="rsum racts"><h3>${I("check", 16)}Ce qu'on te recommande</h3><div class="recos">${d.recos.map(rec).join("")}</div></div>` : ""}
    ${(d.sections || []).length ? `<div class="bar noprint"><span class="m">Détail du rapport</span><button class="pb sm" data-act="rep-all" data-v="1">Tout déplier</button><button class="pb sm" data-act="rep-all" data-v="0">Tout replier</button></div>` : ""}
    ${(d.sections || []).map(sec).join("")}
    <p class="m legend2">Lecture : ${tg("Fait", "mint")} source lue, ${tg("Déclaratif", "blue")} affirmation de l'émetteur, ${tg("Estimation", "gold")} jugement à valider. Les numéros entre crochets renvoient à l'onglet Sources.</p></article>`;
}
// ---------- synthèse décisionnelle : écran compact, tout d'un coup d'oeil ----------
const SYN_TONE = { gold: "wait", warn: "wait", coral: "wait", bad: "bad", mint: "ok", violet: "info", blue: "info", muted: "neu" };
const SYN_REL = { F: ["Fait", "ok"], D: ["Déclaratif", "info"], E: ["Estimation", "wait"] };
const SYN_THEME = [["info", "flag", "Réglementation"], ["ok", "dollar", "Argent"], ["wait", "eye", "Marché"], ["bad", "alert", "Risque"], ["neu", "target", "Position"]];
const SYN_SHORT = {
  "La demande a une date.": "01/01/2027, géolocalisation et facture obligatoires.",
  "La preuve de passage devient un argument financier.": "Preuve de passage : +7 € VSL, +15 € ambulance.",
  "Un marché occupé mais opaque.": "Seul prix public : 60 € HT par véhicule et mois.",
  "Un risque de substitution à surveiller.": "32 CHU équipés fin 2026, plateforme nationale 2027.",
  "CareWay n'a ni client ni revenu aujourd'hui.": "Zéro client, pilote visé sous 60 000 € HT."
};
const SYN_KPI = { "6,7 à 6,9 Md€": "Transports remboursés en 2024", "21,7 %": "VSL partagés en 2024", "60 €": "Prix logiciel par véhicule", "01/07/2027": "Tarifs majorés réservés certifiés", "0": "Client à ce jour", "12 250 €": "Dotations déjà obtenues" };
const synWords = (t, n) => { const w = String(t).replace(/\[[A-Z]\d{1,2}\]|\{[A-Z]\}|\*\*/g, "").trim().split(/\s+/); return w.slice(0, n).join(" ") + (w.length > n ? "…" : ""); };
const synTab = t => ({ "Positionnement recommandé": "Positionnement", "Risques principaux": "Risques", "Analyses complémentaires": "Analyses" })[t] || synWords(t, 2);
const synCites = t => [...new Set([...String(t).matchAll(/\[([A-Z]\d{1,2})\]/g)].map(m => m[1]))];
const synCiteLinks = ids => ids.map(id => `<a class="syn-cite" data-act="src" data-id="${id}" href="#" title="Voir la source ${id}">${id}</a>`).join("");
const SYN_MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
function synDueDays(txt) {
  const t = String(txt || "").toLowerCase(), now = new Date(); let target = null, m;
  if ((m = t.match(/(début|fin|mi)?[\s-]*(janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre)\s*(\d{4})?/))) {
    const mo = SYN_MOIS.indexOf(m[2]); let y = m[3] ? +m[3] : now.getFullYear();
    const day = m[1] === "début" ? 15 : m[1] === "mi" ? 15 : 28; target = new Date(y, mo, day);
    if (!m[3] && target < now - 30 * 864e5) target = new Date(y + 1, mo, day);
  } else if ((m = t.match(/t([1-4])\s*(\d{4})/))) target = new Date(+m[2], m[1] * 3, 0);
  else if ((m = t.match(/début\s*(\d{4})/))) target = new Date(+m[1], 0, 15);
  return target ? Math.round((target - now) / 864e5) : null;
}
function synDue(due, why) {
  let n = synDueDays(due); if (n === null && /^avant la rencontre/i.test(due || "")) n = synDueDays(why);
  const tone = n === null ? "neu" : n <= 31 ? "bad" : n <= 150 ? "wait" : "info", lead = tone === "bad" ? "Urgent" : tone === "wait" ? "Bientôt" : "";
  return synTag(lead ? lead + " · " + due : (due || "Non renseigné"), tone, "clock");
}
const synTag = (txt, tone, ic) => `<span class="syn-tag syn-t-${tone}">${ic ? I(ic, 12) : ""}${esc(txt)}</span>`;
function synTable(t) {
  const iN = t.cols.findIndex(c => /niveau/i.test(c));
  if (iN < 0) return tableHtml(t);
  const LV = { "élevé": "bad", "moyen": "wait", "faible": "ok" };
  return `<div class="syn-list syn-cols">${t.rows.map(rw => { const lv = String(rw[iN]).replace(/\{[A-Z]\}/g, "").trim(), tone = LV[lv.toLowerCase()] || "neu";
    return `<details class="syn-d"><summary><span class="syn-dt">${fmt(rw[0])}</span>${synTag(lv, tone)}<i class="syn-chev">${I("chevr", 14)}</i></summary><div class="syn-body">${t.cols.map((c, j) => j === 0 ? "" : `<div class="syn-row"><span>${esc(c)}</span><div>${fmt(rw[j])}</div></div>`).join("")}</div></details>`; }).join("")}</div>`;
}
function syntheseHtml(r, old) {
  const d = r.data, secs = d.sections || [];
  const decI = secs.findIndex(x => /décision/i.test(x.h) && x.table), dec = decI >= 0 ? secs[decI] : null, rest = secs.filter((x, i) => i !== decI);
  const stBad = d.status === "À vérifier";
  const band = `<div class="syn-band">${synTag(d.status || "À jour", stBad ? "wait" : "ok", stBad ? "alert" : "check")}${synTag("Mis à jour le " + (d.asof || "Non renseigné"), "neu", "clock")}${d.next ? synTag("Prochaine révision " + d.next, "info", "refresh") : ""}<span class="syn-sp"></span><span class="noprint syn-bb"><button class="syn-btn" data-act="rep-all" data-v="1">Tout déplier</button><button class="syn-btn" data-act="rep-all" data-v="0">Tout replier</button></span></div>`;
  const ess = (d.summary || []).map((x, i) => {
    const lead = (x.match(/^\*\*(.+?)\*\*/) || [])[1] || "", rel = (x.match(/\{([FDE])\}\s*$/) || [])[1], th = SYN_THEME[i % SYN_THEME.length], body = x.replace(/\s*\{[A-Z]\}\s*$/, "");
    const short = SYN_SHORT[lead] || (lead ? lead.replace(/\.$/, "") : synWords(body, 12)), cites = synCites(x);
    return `<details class="syn-item syn-t-${th[0]}"><summary aria-label="${esc(th[2] + " : " + short)}"><span class="syn-ic">${I(th[1], 16)}</span><span class="syn-st">${esc(short)}</span>${rel ? synTag(SYN_REL[rel][0], SYN_REL[rel][1]) : synTag("Non renseigné", "neu")}<i class="syn-chev">${I("chevr", 14)}</i></summary><div class="syn-body"><p>${fmt(body)}</p>${cites.length ? `<div class="syn-src"><span>Sources</span>${synCiteLinks(cites)}</div>` : ""}</div></details>`;
  }).join("");
  const kp = (d.kpis || []).map((k, i) => ({ k, i })), rank = k => ({ warn: 0, bad: 0, coral: 1, gold: 2 }[k.tone] ?? 3);
  const pick = [...kp].sort((a, b) => rank(a.k) - rank(b.k) || a.i - b.i).slice(0, 4).sort((a, b) => a.i - b.i), others = kp.filter(x => !pick.includes(x));
  const kIc = v => /Md|%/.test(v) ? "trend" : /\d\/\d/.test(v) ? "calendar" : /€/.test(v) ? "dollar" : "users";
  const kTile = ({ k }, big) => { const c = synCites(k.l)[0], tone = SYN_TONE[k.tone] || "neu", lab = SYN_KPI[k.v] || synWords(k.l, 4), inner = `<span class="syn-ic">${I(kIc(k.v), 18)}</span><b>${esc(k.v)}</b><span class="syn-kl">${esc(lab)}</span>`, tip = esc(String(k.l).replace(/\[[A-Z]\d{1,2}\]/g, "").trim());
    return c ? `<button type="button" class="syn-kpi syn-t-${tone}" data-act="src" data-id="${c}" title="${tip}. Ouvrir la source ${c}">${inner}</button>` : `<div class="syn-kpi syn-t-${tone}" title="${tip}">${inner}</div>`; };
  const kpiCard = kp.length ? `<section class="syn-card"><h3>${I("trend", 15)}Chiffres clés</h3><div class="syn-tiles">${pick.map(kTile).join("")}</div>${others.length ? `<details class="syn-d syn-more"><summary><span class="syn-dt">${others.length} autre${others.length > 1 ? "s" : ""} chiffre${others.length > 1 ? "s" : ""}</span><i class="syn-chev">${I("chevr", 14)}</i></summary><div class="syn-list">${others.map(o => `<div class="syn-row"><b>${esc(o.k.v)}</b><div>${fmt(o.k.l)}</div></div>`).join("")}</div></details>` : ""}</section>` : "";
  let decCard = "";
  if (dec) { const ci = n => dec.table.cols.findIndex(c => n.test(c)), iD = ci(/décision/i) < 0 ? 0 : ci(/décision/i), iW = ci(/pourquoi/i), iE = ci(/échéance/i), iA = ci(/appui/i);
    decCard = `<section class="syn-card syn-dec"><h3>${I("checkc", 15)}Décisions à prendre<span class="syn-n">${dec.table.rows.length}</span></h3><div class="syn-list">${dec.table.rows.map(rw => `<details class="syn-d"><summary><span class="syn-dt">${fmt(rw[iD])}</span>${iE >= 0 ? synDue(rw[iE], iW >= 0 ? rw[iW] : "") : ""}<i class="syn-chev">${I("chevr", 14)}</i></summary><div class="syn-body">${iW >= 0 ? `<div class="syn-row"><span>Pourquoi</span><div>${fmt(rw[iW])}</div></div>` : ""}${iA >= 0 ? `<div class="syn-row"><span>Appui</span><div>${fmt(rw[iA])}</div></div>` : ""}</div></details>`).join("")}</div></section>`; }
  const tabs = rest.map(x => ({ t: x.h, h: secBody(x, true) }));
  const olds = (old || []).filter(s2 => !s2.data.chart), chs = (old || []).filter(s2 => s2.data.chart);
  if (d.recos) tabs.push({ t: "Recommandations", h: `<div class="recos">${d.recos.map(recHtml).join("")}</div>` });
  if (olds.length) tabs.push({ t: "Analyses complémentaires", h: `<div class="syn-list">${olds.map(s2 => `<details class="syn-d"><summary><span class="syn-dt">${esc(s2.data.title)}</span><i class="syn-chev">${I("chevr", 14)}</i></summary><div class="syn-body"><p>${esc(s2.data.summary || "")}</p>${(s2.data.axes || []).length ? `<ul>${s2.data.axes.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}</div></details>`).join("")}</div>` });
  if (chs.length) tabs.push({ t: "Graphiques", h: `<div class="syn-charts">${chs.map(s2 => `<div class="syn-chart"><h4>${esc(s2.data.title)}</h4>${chart(s2.data.chart)}</div>`).join("")}</div>` });
  const anaCard = tabs.length ? `<section class="syn-card syn-ana"><div class="syn-seg noprint" role="tablist" aria-label="Analyses complémentaires et graphiques">${tabs.map((x, i) => `<button type="button" role="tab" id="syn-t${i}" aria-controls="syn-p${i}" aria-selected="${i === 0}" data-act="syn-tab" data-i="${i}">${esc(synTab(x.t))}</button>`).join("")}</div>${tabs.map((x, i) => `<div class="syn-panel" role="tabpanel" tabindex="0" id="syn-p${i}" aria-labelledby="syn-t${i}"${i ? " hidden" : ""}><h4 class="syn-pt">${esc(x.t)}</h4>${x.h}</div>`).join("")}</section>` : "";
  return `<div class="syn">${band}<div class="syn-grid"><section class="syn-card"><h3>${I("target", 15)}L'essentiel</h3><div class="syn-list">${ess}</div></section>${kpiCard}${decCard}${anaCard}</div><p class="syn-leg">Lecture : Fait, source lue. Déclaratif, affirmation de l'émetteur. Estimation, jugement à valider. Les numéros renvoient à l'onglet Sources.</p></div>`;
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
  if (!L.length) return '<div class="empty">Aucune source enregistrée.</div>';
  const G = {}; L.forEach(x => (G[x.origin || "Autres"] = G[x.origin || "Autres"] || []).push(x));
  const cnt = k => L.filter(x => (CONF[x.conf] || CONF.M)[1] === k).length;
  const row = x => { const c = CONF[x.conf] || CONF.M; return `<li id="src-${x.id}" class="sq"><span class="cite">${x.id}</span><div class="st"><b>${safeUrl(x.url) ? `<a target="_blank" rel="noopener" href="${esc(x.url)}">${esc(x.label)}</a>` : esc(x.label)}</b><small>${esc(x.date || "date non visible")}</small></div><span class="sc sc-${c[1]}">${c[0].replace("Confiance ", "")}</span></li>`; };
  return `<div class="srcsum"><span><b>${L.length}</b> sources</span><span class="sc sc-mint"><b>${cnt("mint")}</b> fiables</span><span class="sc sc-gold"><b>${cnt("gold")}</b> moyennes</span><span class="sc sc-bad"><b>${cnt("bad")}</b> faibles, à confirmer</span></div>
  <div class="srcgrid">${Object.entries(G).map(([g, a]) => `<section class="pc srcg"><h3>${esc(g)} <em>${a.length}</em></h3><ul>${a.map(row).join("")}</ul></section>`).join("")}</div>`;
}


// ---------- supports de présentation ----------
const LAY = { cover: "Couverture", statement: "Message clé", stats: "Chiffres clés", cards: "Cartes", steps: "Étapes", columns: "Colonnes par acteur", table: "Tableau", chart: "Graphique", timeline: "Frise", quote: "Citation", closing: "Clôture", onepager: "Fiche une page" };
const THEMES = { vert: ["Vert CareWay", "#66B8A8"], bleu: ["Bleu illustré", "#2F78BE"], clair: ["Clair institutionnel", "#2A8C85"], marine: ["Marine pitch", "#0A2A6B"] };
const ICN = ["target", "users", "check", "bolt", "link", "flag"];
const sf = t => esc(t ?? "").replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
const ln = t => String(t || "").split("\n").map(x => x.trim()).filter(Boolean);
const LOGO = "data:image/png;base64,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";
const logo = `<img class="lg" src="${LOGO}" alt="CareWay">`;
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
const AGENTS = [
  { id: "lia", name: "Ella", role: "Assistante générale", c: "violet", q: ["Quelles sont mes priorités cette semaine ?", "Prépare ma journée", "Qu'est-ce qui est en retard ?"] },
  { id: "marc", name: "Asher", role: "Prospection", c: "coral", q: ["Propose 10 établissements pilotes", "Prépare 5 mails pour des DSI", "Qui dois-je relancer ?"] },
  { id: "sofia", name: "Iris", role: "Stratégie et business plan", c: "blue", q: ["Fais le point sur la stratégie pilote", "Quels sont les 3 risques majeurs ?", "Prépare le business plan"] },
  { id: "jules", name: "Kai", role: "Communication et LinkedIn", c: "gold", q: ["Propose un post LinkedIn", "Prépare la lettre d'information", "Quelles idées de contenu cette semaine ?"] },
  { id: "ines", name: "Raven", role: "Veille et réglementaire", c: "mint", q: ["Quoi de neuf chez les concurrents ?", "Résume les textes officiels récents", "Quelles échéances réglementaires arrivent ?"] },
  { id: "camille", name: "Luna", role: "Ressources humaines", c: "rose", q: ["Rédige une fiche de poste", "Prépare un contrat de mission", "Quels profils chercher en priorité ?"] },
  { id: "hugo", name: "Dante", role: "Financement et monétisation", c: "sky", q: ["Quels concours et appels à projets cette année ?", "Quelles aides puis-je demander ?", "À quel prix monétiser CareWay ?"] },
  { id: "scribe", name: "Maysilee", role: "Scribe et suivi des échanges", c: "blue", q: ["Où en sont mes délégations ?", "Qu'est-ce que j'ai décidé cette semaine ?", "Qu'est-ce qui traîne sans réponse ?"] },
  { id: "secu", name: "Haymitch", role: "Sécurité et données", c: "coral", q: ["Fais un contrôle de sécurité", "Y a-t-il des secrets en clair ?", "Qui a accès à mes données ?"] },
  { id: "noe", name: "Damien", role: "Trésorerie et tarifs", c: "warn", q: ["Où en est ma trésorerie ?", "Compare nos prix au marché", "Quels prix sont à venir ?"] },
];
const ROUTES = [
  ["secu", /s[ée]curit|faille|vuln[ée]rab|mot de passe|secret|cl[ée] api|rgpd|donn[ée]es sensibles|piratage|en dur/i],
  ["scribe", /d[ée]l[ée]gation|inventaire|qu'est-ce que j'ai d[ée]cid|ce qui tra[iî]ne|journal|suivi des [ée]changes|sans r[ée]ponse/i],
  ["jules", /linkedin|publication|\bpost\b|newsletter|lettre d'information|communication|r[ée]seaux? social/i],
  ["camille", /\bRH\b|fiche de poste|contrat|recrut|stagiaire|freelance|profil de|ressources humaines/i],
  ["noe", /tr[ée]sorerie|solde|tarif|budget|facture|argent|trajet.*prix|prix.*(vsl|ambulance)/i],
  ["hugo", /financement|subvention|concours|appels? [àa] projets?|mon[ée]tis|prix de vente|combien (vendre|facturer)|b[ée]n[ée]fice|\baides?\b/i],
  ["ines", /concurren|veille|r[ée]glementaire|d[ée]cret|\bloi\b|LFSS|arr[êe]t[ée]|texte officiel/i],
  ["sofia", /strat[ée]gie|business plan|sc[ée]nario|risques?\b|mod[èe]le [ée]conomique|forme juridique/i],
  ["marc", /prospect|[ée]tablissement|\bDSI\b|\bCHU\b|relance|mail de prospection|pipeline|contacter (un|des)/i],
];
const routeFor = t => { const r = ROUTES.find(([, re]) => re.test(t)); return r ? r[0] : null; };
const agOf = id => AGENTS.find(a => a.id === id) || AGENTS[0];
const agPhoto = id => of("doc").find(d => d.data.type === "agent-photo" && d.data.agent === id);
const FACE = { scribe: ["#f0cdb1", "#2b2f4a", "#8a7be0"], lia: ["#f1c9a8", "#3b2a52", "#7aa7ff"], marc: ["#e3b48f", "#1d1a24", "#9a7b5c"], sofia: ["#f4d3bb", "#cfd3dc", "#6aa0c9"], jules: ["#c58f68", "#2a1b14", "#d6a24a"], ines: ["#efc8aa", "#15131c", "#4ac28f"], camille: ["#f3d0ba", "#5a3326", "#c986a8"], hugo: ["#e5b997", "#2a2018", "#6f8fb5"], noe: ["#8a5a3c", "#0d0d10", "#e0a93b"], secu: ["#e8c3a4", "#232a38", "#5f8f7a"] };
const faceSvg = (id, z = 40) => { const ph = agPhoto(id); if (ph && ph.data.img) return `<img class="face" src="${ph.data.img}" width="${z}" height="${z}" alt="${esc(agOf(id).name)}" style="object-fit:cover;border:2px solid var(--solid);box-shadow:0 0 0 2px var(--${agOf(id).c})">`; const a = agOf(id), [sk, hr, ey] = FACE[a.id] || FACE.lia, long = ["lia", "sofia", "ines", "camille"].includes(a.id), beard = ["hugo", "marc"].includes(a.id), gl = a.id === "sofia", gid = "g" + a.id + z; return `<svg class="face" width="${z}" height="${z}" viewBox="0 0 40 40" role="img" aria-label="${esc(a.name)}" style="--c:var(--${a.c})"><defs><radialGradient id="${gid}" cx="50%" cy="35%" r="75%"><stop offset="0" stop-color="#2a2f55"/><stop offset="1" stop-color="#0b0f24"/></radialGradient></defs><circle cx="20" cy="20" r="20" fill="url(#${gid})"/><circle cx="20" cy="20" r="19" fill="none" stroke="var(--c)" stroke-width="1.6" opacity=".9"/>${long ? `<path d="M9 36c-2-12 0-26 11-26s13 14 11 26z" fill="${hr}"/>` : ""}<path d="M9 40c1-6 5-8 11-8s10 2 11 8z" fill="#141a3a"/><rect x="17.2" y="26" width="5.6" height="7" rx="2" fill="${sk}"/><ellipse cx="20" cy="19" rx="8.2" ry="9.6" fill="${sk}"/>${beard ? `<path d="M12 21c1 8 5 11 8 11s7-3 8-11c-2 3-4 4-8 4s-6-1-8-4z" fill="${hr}" opacity=".95"/>` : ""}<path d="M11.4 17c-.4-6 3-9.4 8.6-9.4s9 3.4 8.6 9.4c-1.6-3-4-4.6-8.6-4.6s-7 1.6-8.6 4.6z" fill="${hr}"/><ellipse cx="16.4" cy="19.4" rx="1.5" ry="1.1" fill="#fff"/><ellipse cx="23.6" cy="19.4" rx="1.5" ry="1.1" fill="#fff"/><circle cx="16.6" cy="19.5" r=".85" fill="${ey}"/><circle cx="23.8" cy="19.5" r=".85" fill="${ey}"/><path d="M14.4 17.2q2-1 3.8-.2M21.8 17q2-.8 3.8.2" stroke="${hr}" stroke-width=".7" fill="none" stroke-linecap="round"/>${gl ? `<g fill="none" stroke="#e8e8f0" stroke-width=".6"><circle cx="16.4" cy="19.4" r="2.6"/><circle cx="23.6" cy="19.4" r="2.6"/><path d="M19 19.4h2"/></g>` : ""}<path d="M17.4 24.4q2.6 1.5 5.2 0" stroke="#7d3b3b" stroke-width=".9" fill="none" stroke-linecap="round"/></svg>`; };
const RHF = {
  profil: { t: "Profil", c: "violet", ic: "user", name: "name", F: [["name", "Nom", "text", 1], ["role", "Fonction", "text"], ["statut", "Statut", "sel:salarie=Salarié|freelance=Freelance|stagiaire=Stagiaire|candidat=Candidat|partenaire=Partenaire"], ["email", "E-mail", "email"], ["phone", "Téléphone", "tel"], ["tarif", "Prix ou rémunération", "text"], ["dispo", "Disponibilité", "text"], ["skills", "Compétences", "text"], ["notes", "Notes", "area"]] },
  poste: { t: "Fiche de poste", c: "blue", ic: "brief", name: "title", F: [["title", "Intitulé du poste", "text", 1], ["status", "Statut", "sel:ouvert=Ouvert|pourvu=Pourvu|clos=Clos"], ["contrat", "Type de contrat", "sel:CDI|CDD|Stage|Freelance|Convention|Autre"], ["budget", "Budget ou prix", "text"], ["missions", "Missions principales", "area"], ["profil", "Profil recherché", "area"]] },
  mission: { t: "Mission", c: "mint", ic: "target", name: "title", F: [["title", "Mission", "text", 1], ["status", "Statut", "sel:avenir=À venir|encours=En cours|terminee=Terminée"], ["profil", "Personne assignée", "text"], ["start", "Début", "date"], ["end", "Fin", "date"], ["tarif", "Prix", "text"], ["livrables", "Livrables et suivi", "area"]] },
  contrat: { t: "Contrat", c: "gold", ic: "doc", name: "title", F: [["title", "Contrat", "text", 1], ["status", "Statut", "sel:brouillon=Brouillon|signe=Signé|termine=Terminé"], ["profil", "Personne", "text"], ["contrat_type", "Type", "sel:CDI|CDD|Stage|Freelance|Convention|Autre"], ["start", "Début", "date"], ["end", "Fin", "date"], ["montant", "Montant ou prix", "text"], ["notes", "Notes", "area"]] },
};
const RHT = { profils: "profil", postes: "poste", missions: "mission", contrats: "contrat" };
const RHS = { salarie: ["Salarié", "mint"], freelance: ["Freelance", "blue"], stagiaire: ["Stagiaire", "violet"], candidat: ["Candidat", "gold"], partenaire: ["Partenaire", "muted"], ouvert: ["Ouvert", "gold"], pourvu: ["Pourvu", "mint"], clos: ["Clos", "muted"], avenir: ["À venir", "blue"], encours: ["En cours", "violet"], terminee: ["Terminée", "mint"], brouillon: ["Brouillon", "muted"], signe: ["Signé", "mint"], termine: ["Terminé", "muted"] };
const rhOf = t => of("doc").filter(d => d.data.type === "rh-" + t).sort((a, b) => b.ts - a.ts);
const optsOf = sp => sp.slice(4).split("|").map(o => o.includes("=") ? o.split("=") : [o, o]);
function rhForm(t, id) {
  const D = RHF[t], cur = id ? items.find(i => i.id === id)?.data || {} : {};
  const w = document.createElement("div"); w.className = "pmodal";
  const fld = ([k, l, ty, req]) => `<label class="rhl${ty === "area" ? " wide" : ""}"><span>${l}${req ? " *" : ""}</span>${ty === "area" ? `<textarea name="${k}" rows="3">${esc(cur[k] || "")}</textarea>` : ty.startsWith("sel:") ? `<select name="${k}">${optsOf(ty).map(([v, lb]) => `<option value="${esc(v)}"${(cur[k] || optsOf(ty)[0][0]) === v ? " selected" : ""}>${esc(lb)}</option>`).join("")}</select>` : `<input name="${k}" type="${ty}" value="${esc(cur[k] || "")}"${req ? " required" : ""}>`}</label>`;
  w.innerHTML = `<form class="fiche" style="max-width:640px" role="dialog" aria-label="${D.t}"><header><span class="av2 big" style="--c:var(--${D.c})">${I(D.ic, 22)}</span><div class="fh"><h3>${id ? "Modifier" : "Ajouter"} : ${D.t.toLowerCase()}</h3></div></header><div class="rhg">${D.F.map(fld).join("")}</div><div class="bar" style="padding:0 18px 18px"><button class="pb pri" type="submit">${I("check", 15)}Enregistrer</button><button class="pb" type="button" data-x>Annuler</button></div></form>`;
  document.body.appendChild(w);
  const f = w.querySelector("form"), close = () => { w.remove(); document.removeEventListener("keydown", kd); }, kd = e => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", kd);
  w.onclick = e => { if (e.target === w || e.target.closest("[data-x]")) close(); };
  f.onsubmit = e => { e.preventDefault(); const v = Object.fromEntries(new FormData(f)); put("doc", { ...v, type: "rh-" + t, title: v[D.name], project: curProj() }, id); close(); render(true); toast("Enregistré"); };
}
const V = {
  rh(sub) {
    sub = RHT[sub] ? sub : "profils"; const t = RHT[sub], D = RHF[t], all = rhOf(t), fl = UI.rhf && UI.rhf[sub] || "all";
    const T = { profils: ["Profils", "users", "violet", "Les personnes avec qui vous travaillez, ou que vous envisagez : fiches, prix, contacts."], postes: ["Fiches de poste", "brief", "blue", "Les postes à pourvoir, leurs missions et le profil recherché."], missions: ["Missions", "target", "mint", "Qui fait quoi, quand et à quel prix."], contrats: ["Contrats et prix", "doc", "gold", "Contrats, durées et montants, avec leur statut."] }[sub];
    const stOf = d => d.data.status || d.data.statut || "", list = fl === "all" ? all : all.filter(d => stOf(d) === fl), sts = [...new Set(all.map(stOf).filter(Boolean))];
    const line = (l, v) => v ? `<div class="rhr"><span class="m">${l}</span><span>${esc(v)}</span></div>` : "";
    const card = d => { const x = d.data, st = RHS[stOf(d)]; return `<div class="pc rhc" style="--c:var(--${D.c})"><div class="tags">${st ? tg(st[0], st[1]) : ""}${t === "contrat" && x.contrat_type ? tg(x.contrat_type, "muted") : ""}${t === "poste" && x.contrat ? tg(x.contrat, "muted") : ""}</div><h3 style="color:var(--${D.c})">${esc(x[D.name] || "Sans nom")}</h3>
      ${t === "profil" ? line("Fonction", x.role) + line("Prix ou rémunération", x.tarif) + line("Disponibilité", x.dispo) + line("Compétences", x.skills) + (x.email ? `<div class="rhr"><span class="m">E-mail</span><a href="mailto:${esc(x.email)}">${esc(x.email)}</a></div>` : "") + line("Téléphone", x.phone) : ""}
      ${t === "poste" ? line("Budget", x.budget) + line("Missions", x.missions) + line("Profil", x.profil) : ""}
      ${t === "mission" ? line("Personne", x.profil) + line("Période", [x.start && fmtD(x.start), x.end && fmtD(x.end)].filter(Boolean).join(" au ")) + line("Prix", x.tarif) + line("Livrables", x.livrables) : ""}
      ${t === "contrat" ? line("Personne", x.profil) + line("Période", [x.start && fmtD(x.start), x.end && fmtD(x.end)].filter(Boolean).join(" au ")) + line("Montant", x.montant) : ""}
      ${x.notes ? `<p class="m">${esc(x.notes)}</p>` : ""}<div class="bar noprint">${ib("edit", "rhedit", d.id, "Modifier", "", `data-t="${t}"`)}${ib("trash", "rm", d.id, "Supprimer", "no")}</div></div>`; };
    return `${head(T[1], T[2], T[0], T[3])}
    <div class="bar noprint"><button class="pb pri" data-act="rhadd" data-t="${t}">${I("plus", 15)}Ajouter ${D.t.toLowerCase().replace("fiche de poste", "une fiche de poste").replace(/^(profil|mission|contrat)$/, "un $1")}</button><button class="pb" data-act="rhagent">${I("chat", 15)}Demander à Luna</button>${sts.length > 1 ? `<span style="flex:1"></span>${["all", ...sts].map(v => `<button class="pb sm${fl === v ? " pri" : ""}" data-act="rhf" data-k="${sub}" data-v="${v}">${v === "all" ? "Tous" : (RHS[v] || [v])[0]} ${v === "all" ? all.length : all.filter(d => stOf(d) === v).length}</button>`).join("")}` : ""}</div>
    ${list.length ? `<div class="pcards" style="grid-template-columns:repeat(auto-fill,minmax(300px,1fr))">${paged("rh" + sub, list, card, 9)}</div>` : `<div class="empty">Rien pour l'instant. Utilisez « Ajouter », ou demandez à Camille de préparer une première version.</div>`}`;
  },
  journal() {
    const js = of("doc").filter(d => d.data.type === "journal").sort((a, b) => String(b.data.at).localeCompare(String(a.data.at)));
    const rv = of("doc").find(d => d.data.type === "revue-inventaire");
    const day = x => String(x.data.at).slice(0, 10), days = [...new Set(js.map(day))];
    const tm = x => new Date(x.data.at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
    const ix = Math.min(Math.max(UI.jd || 0, 0), Math.max(0, days.length - 1)), cur = days[ix], list = cur ? js.filter(x => day(x) === cur) : [];
    const left = `<div class="lvp lvl"><h3>Revue de Maysilee${rv && rv.data.at ? `<small>${new Date(rv.data.at).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</small>` : ""}</h3>${rv ? `<p class="lvr">${esc(rv.data.body || "")}</p>` : '<p class="m">Maysilee fait une revue de l\'inventaire toutes les heures. Sa première revue apparaîtra ici.</p>'}${days.length ? `<h4>Sommaire</h4><div class="lvs">${days.map((d, i) => `<button type="button" class="${i === ix ? "on" : ""}" data-act="jday" data-v="${i}">${fmtD(d)}<b>${js.filter(x => day(x) === d).length}</b></button>`).join("")}</div>` : ""}</div>`;
    const right = `<div class="lvp lvr2"><h3>${cur ? fmtD(cur) : "Journal"}</h3>${list.length ? list.map(x => `<div class="lvl2"><time>${tm(x)}</time><span class="dot" style="--c:var(--${x.data.c || "muted"})"></span><p>${esc(x.data.text)}</p></div>`).join("") : '<p class="m">Le journal se remplit à chaque action : message, tâche faite ou confiée, choix, mail validé ou refusé.</p>'}<div class="lvn noprint"><button type="button" class="pb sm" data-act="jday" data-v="${ix + 1}"${ix >= days.length - 1 ? " disabled" : ""}>${I("chevl", 14)}Jour précédent</button><span class="m">${days.length ? ix + 1 + " / " + days.length : ""}</span><button type="button" class="pb sm" data-act="jday" data-v="${ix - 1}"${ix <= 0 ? " disabled" : ""}>Jour suivant${I("chevr", 14)}</button></div></div>`;
    return `${head("clock", "blue", "Journal", "Tout ce que vous décidez et faites ici, tracé au fil de l'eau par Maysilee, la scribe.")}
    <div class="livre">${left}${right}</div>`;
  },
  hz() {
    const td = today(), D = (x) => dd(String(x).slice(0, 10));
    const rows = [];
    of("task").filter(inProj).filter(t => !t.data.done).forEach(t => rows.push({ n: t.data.due ? D(t.data.due) : null, ic: "checkc", c: "coral", t: t.data.title, id: t.id, k: "task", p: t.data.prio === "high" ? 40 : 0, ag: t.data.from === "agent" || t.data.from === "mail" }));
    of("event").filter(inProj).filter(e => e.data.start).forEach(e => rows.push({ n: D(e.data.start), ic: "calendar", c: "violet", t: e.data.title, id: e.id, k: "event", p: 30 }));
    of("deadline").filter(inProj).filter(x => !x.data.done).filter(x => x.data.date).forEach(x => rows.push({ n: D(x.data.date), ic: "flag", c: "gold", t: x.data.label, id: x.id, k: "deadline", p: 35 }));
    const wd = t => new Set(String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(/[^a-z0-9]+/).filter(w => w.length > 3));
    const jac = (x, y) => { const i = [...x].filter(w => y.has(w)).length, u = new Set([...x, ...y]).size; return u ? i / u : 0; };
    const seen = []; for (let k = rows.length - 1; k >= 0; k--) { const r = rows[k], w = wd(r.t); if (seen.some(o => o.n === r.n && jac(o.w, w) >= 0.45)) rows.splice(k, 1); else seen.push({ n: r.n, w }); }
    const score = r => (r.p || 0) + (r.n !== null && r.n < 0 ? 60 : 0) + (r.n !== null ? Math.max(0, 14 - Math.abs(r.n)) : 0) - (r.ag ? 10 : 0);
    const top = rows.filter(r => r.n !== null && r.n <= 14 && (r.n >= 0 || r.k === "task")).sort((x, y) => score(y) - score(x) || x.n - y.n).slice(0, 3);
    const nowRow = r => `<button class="hzt" data-act="${r.k === "task" ? "otask" : "edit"}" data-id="${r.id}" style="--c:var(--${r.n !== null && r.n < 0 ? "bad" : r.c})"><span class="hzi">${I(r.ic, 20)}</span><b>${esc(r.t || "")}</b><span class="m">${r.n === null ? "sans date" : r.n < 0 ? "en retard de " + (-r.n) + " j" : r.n === 0 ? "aujourd'hui" : r.n === 1 ? "demain" : "dans " + r.n + " jours"}</span></button>`;
    const late = rows.filter(r => r.n !== null && r.n < 0 && r.k === "task").sort((a, b) => a.n - b.n);
    const rel = of("contact").filter(inProj).filter(isLate).length;
    const col = (title, sub, c, list, empty) => `<section class="hzc" style="--c:var(--${c})"><h3>${title}<span class="n">${list.length}</span></h3><p class="m">${sub}</p>${list.length ? list.slice(0, 4).map(r => `<div class="hzr"><span class="hzi" style="--c:var(--${r.c})">${I(r.ic, 14)}</span><b data-act="${r.k === "task" ? "otask" : "edit"}" data-id="${r.id}">${esc(r.t || "")}</b><span class="m">${r.n === null ? "sans date" : fmtD(new Date(Date.now() + r.n * 864e5))}</span></div>`).join("") : `<p class="m">${empty}</p>`}${list.length > 4 ? `<p class="m">+ ${list.length - 4} autres</p>` : ""}</section>`;
    const inR = (a, b) => rows.filter(r => r.n !== null && r.n >= a && r.n <= b).sort((x, y) => score(y) - score(x) || x.n - y.n);
    const wk = inR(0, 7), mo = inR(8, 31), lt = inR(32, 400), nd = rows.filter(r => r.n === null && r.k === "task");
    // activité : 8 dernières semaines
    const wkOf = s => Math.floor(-D(s) / 7), W = 8, sent = Array(W).fill(0), cont = Array(W).fill(0);
    of("mail").filter(inProj).filter(m => m.data.status === "sent" && m.data.sentAt).forEach(m => { const w = wkOf(m.data.sentAt); if (w >= 0 && w < W) sent[W - 1 - w]++; });
    of("contact").filter(inProj).filter(c => c.data.lastActionDate).forEach(c => { const w = wkOf(c.data.lastActionDate); if (w >= 0 && w < W) cont[W - 1 - w]++; });
    const mx = Math.max(1, ...sent, ...cont), bw = 34, bars = (arr, c) => arr.map((v, i) => `<rect x="${i * bw + 8}" y="${100 - v / mx * 88}" width="22" height="${v / mx * 88}" rx="4" fill="var(--${c})"><title>${v}</title></rect><text x="${i * bw + 19}" y="${96 - v / mx * 88}" text-anchor="middle" font-size="10" fill="var(--muted)">${v || ""}</text>`).join("");
    const lab = Array.from({ length: W }, (_, i) => `<text x="${i * bw + 19}" y="114" text-anchor="middle" font-size="10" fill="var(--muted)">S${i === W - 1 ? "0" : "-" + (W - 1 - i)}</text>`).join("");
    const cs = of("contact").filter(inProj), fn = STAGES.map(([k, l, c]) => [l, c, cs.filter(x => x.data.stage === k).length]).filter(x => x[2]), fmx = Math.max(1, ...fn.map(x => x[2]));
    const totalDone = of("task").filter(inProj).filter(t => t.data.done).length, totalOpen = of("task").filter(inProj).filter(t => !t.data.done).length;
    const mn = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
    const tl = rows.filter(r => r.n !== null && r.n >= 0 && r.n <= 372).sort((x, y) => score(y) - score(x) || x.n - y.n).slice(0, 250).sort((x, y) => x.n - y.n);
    const act = r => `data-act="${r.k === "task" ? "otask" : "edit"}" data-id="${r.id}"`, when = r => r.n === null ? "sans date" : r.n < 0 ? "en retard de " + (-r.n) + " j" : r.n === 0 ? "aujourd'hui" : r.n === 1 ? "demain" : "dans " + r.n + " j";
    return `${head("trend", "violet", "Vue d'ensemble", "Ce qui compte, sans le superflu")}
    <div class="hzs">${[[late.length, "en retard", "coral"], [wk.length, "cette semaine", "violet"], [mo.length, "ce mois-ci", "blue"], ...(rel ? [[rel, "à relancer", "gold"]] : [])].map(([n, l, c]) => `<div class="hzk2" style="--c:var(--${c})"><b>${n}</b><span>${l}</span></div>`).join("")}</div>
    ${top.length ? `<section class="hzp"><h3>À ne pas rater</h3><ol class="hzo">${top.map((r, k) => `<li ${act(r)} style="--c:var(--${r.n !== null && r.n < 0 ? "bad" : r.c})"><span class="hzk">${k + 1}</span><b>${esc(r.t || "")}</b><span class="m hzw">${when(r)}</span></li>`).join("")}</ol></section>` : ""}
    <section class="hzp"><h3>À venir</h3>${tl.length ? friseHtml(tl, mn, act) : '<p class="m">Rien de prévu.</p>'}</section>`;
  },
  today() {
    const td = today(), ts = of("task").filter(inProj), open = ts.filter(t => !t.data.done), late = open.filter(t => t.data.due && t.data.due < td && !bgTask(t));
    const evs = of("event").filter(inProj).filter(e => (e.data.start || "").slice(0, 10) >= td).sort((a, b) => a.data.start.localeCompare(b.data.start));
    const dls = of("deadline").filter(inProj).filter(d => !d.data.done).filter(d => d.data.date >= td).sort((a, b) => a.data.date.localeCompare(b.data.date));
    const md = of("mail").filter(inProj).filter(m => m.data.status === "draft").length, hasCash = of("cash").filter(inProj).length;
    const list = ts.filter(taskFilter).sort(taskSort[UI.ts]), fl = [["now", "À faire maintenant", open.filter(nowTask).length], ["all", "Toutes", open.length], ["done", "Faites", ts.length - open.length]];
    const ne = evs[0], nd = dls[0];
    const steps = [], pubs = of("doc").filter(d => d.data.type === "post" && (d.data.status || "brouillon") === "brouillon").length, rel7 = of("contact").filter(c => c.data.stage && isLate(c)).length;
    [...late].sort((a, b) => a.data.due.localeCompare(b.data.due)).slice(0, 2).forEach(t => steps.push({ ic: "alert", c: "bad", t: t.data.title, s: "En retard depuis le " + fmtD(t.data.due), act: "otask", id: t.id, l: "Ouvrir" }));
    open.filter(t => t.data.from === "mail" && nowTask(t) && !(t.data.due && t.data.due < td)).sort((x, y) => String(x.data.due || "9").localeCompare(String(y.data.due || "9"))).slice(0, 2).forEach(t => steps.push({ ic: "mail", c: "gold", t: t.data.title, s: "Suite à un mail reçu" + (t.data.due ? " · pour le " + fmtD(t.data.due) : ""), act: "otask", id: t.id, l: "Ouvrir" }));
    open.filter(t => t.data.due === td && !bgTask(t)).slice(0, 1).forEach(t => steps.push({ ic: "checkc", c: "violet", t: t.data.title, s: "À faire aujourd'hui", act: "otask", id: t.id, l: "Ouvrir" }));
    const ready = of("mail").filter(inProj).filter(m => m.data.status === "draft" && !noTo(m.id) && !hasHoles(m.id)).length;
    if (ready) steps.push({ ic: "mail", c: "gold", t: "Valider " + ready + " mail" + (ready > 1 ? "s" : "") + " prêt" + (ready > 1 ? "s" : "") + " à partir", s: md > ready ? (md - ready) + " autres attendent une adresse de destinataire" : "Un clic pour lire, un clic pour valider", go: "pros", l: "Voir les mails" });
    if (pubs) steps.push({ ic: "chat", c: "violet", t: "Valider " + pubs + " publication" + (pubs > 1 ? "s" : ""), s: "Préparées par l'agent", go: "com", l: "Voir" });
    if (rel7) steps.push({ ic: "send", c: "warn", t: rel7 + " prospect" + (rel7 > 1 ? "s" : "") + " à relancer", s: "Sans nouvelle depuis plus de 7 jours", go: "pipe", l: "Voir" });
    if (ne && dd(ne.data.start.slice(0, 10)) <= 3) steps.push({ ic: "calendar", c: "blue", t: ne.data.title, s: fmtD(ne.data.start.slice(0, 10)) + " · " + rel(ne.data.start.slice(0, 10)), go: "plan", l: "Planning" });
    const SOFT = /^(com|pipe|pros)$/; steps.sort((a, b) => SOFT.test(a.go || "") - SOFT.test(b.go || ""));
    const plan = `<div class="pc" style="margin-bottom:14px"><h3>${I("target", 16)}Par où commencer</h3>${steps.length ? steps.slice(0, 3).map((x, i) => `<div class="row step" ${x.go ? `data-go="${x.go}"` : `data-act="${x.act}" data-id="${x.id}"`} style="--c:var(--${x.c});cursor:pointer"><span class="num">${i + 1}</span><div class="t"><b>${esc(x.t)}</b><span class="m">${esc(x.s)}</span></div><button class="ibc noprint" style="--c:var(--violet)" ${x.go ? `data-go="${x.go}"` : `data-act="${x.act}" data-id="${x.id}"`} data-tip="${esc(x.l)}" title="${esc(x.l)}" aria-label="${esc(x.l)}">${I("chevr", 18)}</button></div>`).join("") : '<p class="m">Rien d\'urgent aujourd\'hui.</p>'}</div>`;
    return `${head("home", "violet", "Aujourd'hui", new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }))}
    ${heroToday(steps)}
    <div class="tdw"><div class="tdl">
    <div class="pc tdt"><h3>${I("checkc", 16)}Mes tâches</h3>
      <form class="bar noprint" data-form="qtask" style="margin:0"><input name="title" placeholder="Nouvelle tâche…" required style="flex:1;min-width:160px"><input name="due" type="date" aria-label="Échéance"><button class="pb pri">${I("plus", 15)}Ajouter</button></form>
      <div class="bar noprint" style="margin:0;justify-content:space-between"><div class="bar" style="margin:0">${fl.map(([k, l, n]) => `<button class="pb sm${UI.tf === k ? " pri" : ""}" data-act="tfset" data-v="${k}">${l} ${n}</button>`).join("")}</div>${sortSel("ts", [["due", "Échéance"], ["prio", "Priorité"], ["recent", "Récentes"], ["title", "Titre"]])}</div>
      ${list.length ? paged("tk", list, taskRow, 5) : '<div class="empty">Rien dans cette liste.</div>'}</div>
<div class="tdf">
    <p class="m syncl" style="margin:0 auto 12px"><a href="#" data-go="hz">Voir les semaines et mois à venir</a><span class="noprint"> · ${(() => { const st = of("doc").find(d => d.data.type === "sync-status"); const t = st && st.data.lastMailCheck ? new Date(st.data.lastMailCheck) : null; return t ? "Mails relus à " + t.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : "Mails relus chaque heure"; })()}</span> <button class="pb sm noprint" data-act="relire">${I("refresh", 14)}Relire mes mails maintenant</button></p>
    ${loadCard(today())}
    ${(() => { const bg = of("task").filter(inProj).filter(t => !t.data.done && !t.data.dropped && bgTask(t) && !agentJob(t) && !passedPrep(t)); if (!bg.length) return ""; const sh = bg.slice(0, 4); return `<section class="pc freet noprint"><h3>${I("clock", 16)}Si tu as du temps<span class="n">${bg.length}</span></h3><p class="m">Rien d'urgent : à faire quand tu as un moment.</p>${sh.map(t => `<div class="row" data-act="otask" data-id="${t.id}" style="cursor:pointer"><span class="dot" style="--c:var(--violet)"></span><div class="t"><b>${esc(t.data.title)}</b></div></div>`).join("")}${bg.length > sh.length ? `<p class="m">+ ${bg.length - sh.length} autres dans « Toutes ».</p>` : ""}</section>`; })()}
</div>
    </div><div class="tdr">${weekGrid(true)}</div></div>
`;
  },
  plan() {
    const td = today(), by = calItems(), mon = new Date(CAL.y, CAL.m, 1), title = mon.toLocaleDateString("fr-FR", { month: "long", year: "numeric" }), p = PREF(), ws = p.weekStart === "0";
    const nosd = of("task").filter(inProj).filter(t => !t.data.due && !t.data.done);
    const chipH = x => `<div class="cch${x.done ? " done" : ""}" style="--c:${x.col || "var(--" + KC[x.k] + ")"}" data-act="${x.k === "tk" ? "otask" : x.k === "dl" ? "odl" : x.k === "cr" ? "ocr" : "oev"}" data-id="${x.id}" title="${esc((x.t ? x.t + " " : "") + x.label)}">${esc((x.t ? x.t + " " : "") + x.label)}</div>`;
    let grid = "";
    if (CAL.view === "month") {
      const off = ws ? mon.getDay() : (mon.getDay() + 6) % 7, names = ["lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."], hdr = ws ? [names[6], ...names.slice(0, 6)] : names;
      const cells = Array.from({ length: 42 }, (_, i) => new Date(CAL.y, CAL.m, 1 - off + i)).filter(d => p.weekends || (d.getDay() !== 0 && d.getDay() !== 6));
      const cols = p.weekends ? 7 : 5;
      grid = `<div class="cal" style="grid-template-columns:repeat(${cols},minmax(0,1fr))">${hdr.filter((_, i) => p.weekends || (ws ? i > 0 && i < 6 : i < 5)).map(d => `<div class="dh">${d}</div>`).join("")}` + cells.map(d => { const k = ymd(d), xs = by[k] || [];
        return `<div class="cd${d.getMonth() !== CAL.m ? " out" : ""}${d.getDay() === 0 || d.getDay() === 6 ? " we" : ""}${k === td ? " today" : ""}${k === CAL.sel ? " sel" : ""}" data-act="cal-sel" data-d="${k}"><span class="n">${d.getDate()}</span>${xs.slice(0, 3).map(chipH).join("")}${xs.length > 3 ? `<span class="more">+${xs.length - 3}</span>` : ""}</div>`; }).join("") + "</div>";
    } else {
      const days = Object.keys(by).filter(k => k >= td).sort().slice(0, 60);
      grid = days.length ? days.map(k => `<div class="agd"><div class="agd-h"><b>${esc(new Date(k + "T12:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" }))}</b><span>${esc(rel(k))}</span></div>${by[k].map(x => `<div class="agr${x.done ? " done" : ""}" data-act="${x.k === "tk" ? "otask" : x.k === "dl" ? "odl" : x.k === "cr" ? "ocr" : "oev"}" data-id="${x.id}" style="--c:${x.col || "var(--" + KC[x.k] + ")"}"><time>${esc(x.t || (x.k === "ev" ? "" : "journée"))}</time><span class="dot"></span><div class="t"><b>${esc(x.label)}</b>${x.notes ? `<span class="m">${esc(String(x.notes).split(/[.\n]/)[0].slice(0, 90))}</span>` : ""}</div>${safeUrl(x.link) ? `<a class="ib" target="_blank" rel="noopener" href="${esc(x.link)}" title="Rejoindre">${I("video", 16)}</a>` : ""}${x.k === "cr" ? "" : ib("edit", "edit", x.id, "Modifier")}</div>`).join("")}</div>`).join("") : '<div class="empty">Rien à venir. Utilisez le bouton + pour ajouter un événement.</div>';
    }
    const sel = by[CAL.sel] || [];
    let selX = [];
    const panel = `<div class="pc dayp"><h3>${I("calendar", 15)}${fmtD(CAL.sel)}</h3><div class="dpm">${tg(rel(CAL.sel), urg(CAL.sel))}${(() => { const L = dayLoad(CAL.sel); return L.busy || L.tk ? `<span class="ttag" style="--c:var(--${L.c})">Charge ${L.pct} %</span>` : ""; })()}</div>${(() => { selX = sel.flatMap(x => x.k === "cr" ? edtEvents().filter(e => e.data.start.slice(0, 10) === CAL.sel).map(e => ({ k: "cr", col: evTyp(e.data)[1], id: e.id, t: e.data.start.length > 10 ? e.data.start.slice(11, 16) : "", label: e.data.title + (e.data.room ? " · salle " + e.data.room : ""), sub: evTyp(e.data)[0] + (e.data.ct ? " · " + e.data.ct : "") + (e.data.exam && evTyp(e.data)[0] !== "Examen" ? " · Examen" : ""), done: new Date(e.data.end || e.data.start + "T23:59").getTime() < Date.now() })) : [x]).sort((p, q) => (p.t || "99").localeCompare(q.t || "99")); return ""; })()}${selX.length ? selX.map(x => `<div class="dpr${x.done ? " done" : ""}" style="--c:${x.col || "var(--" + KC[x.k] + ")"}" data-act="${x.k === "tk" ? "otask" : x.k === "dl" ? "odl" : x.k === "cr" ? "ocr" : "oev"}" data-id="${x.id}" role="button" tabindex="0"><span class="dpt">${x.t ? esc(x.t) : x.k === "tk" ? "Tâche" : "Journée"}</span><span class="dpb"><b>${esc((x.k === "cr" ? x.label.replace(/^Cours : /, "") : x.label))}</b><small>${esc(x.sub ? x.sub : x.k === "ev" ? evTyp({ title: x.label, link: x.link })[0] : x.k === "tk" ? "Tâche" : KL[x.k])}</small></span>${x.k === "tk" ? `<input type="checkbox" data-act="tdone" data-id="${x.id}"${x.done ? " checked" : ""} aria-label="Fait">` : ""}</div>`).join("") : '<div class="m">Rien ce jour-là.</div>'}<button class="pb pri" data-act="fab" data-k="event" data-d="${CAL.sel}">${I("plus", 15)}Ajouter ce jour</button></div>`;
    return `${head("calendar", "blue", "Planning", "Rendez-vous, tâches et échéances au même endroit.")}
    <div class="cal-top noprint">${ib("chevl", "cal-prev", "", "Mois précédent", "", 'style="border-color:var(--line)"')}${ib("chevr", "cal-next", "", "Mois suivant", "", 'style="border-color:var(--line)"')}<h3>${esc(title)}</h3><button class="pb" data-act="cal-today">Aujourd'hui</button><span style="flex:1"></span><button class="pb${CAL.view === "month" ? " pri" : ""}" data-act="cal-view" data-v="month">Mois</button><button class="pb${CAL.view === "list" ? " pri" : ""}" data-act="cal-view" data-v="list">Agenda</button></div>
    <div class="legend">${["cours", "work", "ferie", "visio", "rdv", "evt", "dl", "dec", "rep", "prep", "lec", "suivi", "fond"].map(k => `<span><i style="background:${TYP[k][1]}"></i>${TYP[k][0]}</span>`).join("")}</div>
    <div class="cal-wrap"><div>${grid}</div>${panel}</div>
    ${nosd.length ? `<details class="pc" style="margin-top:14px"><summary style="cursor:pointer;font-weight:700">Tâches sans date (${nosd.length})</summary>${nosd.map(t => `<div class="row"><input type="checkbox" data-act="tdone" data-id="${t.id}" aria-label="Fait"><div class="t"><b>${esc(t.data.title)}</b></div>${ib("calendar", "edit", t.id, "Donner une date")}</div>`).join("")}</details>` : ""}`;
  },
  dead() {
    const td = today(), tasks = UI.dt ? of("task").filter(inProj).filter(t => t.data.due && !t.data.done && !t.data.memo) : [];
    const all = [...of("deadline").filter(inProj).filter(d => !d.data.done).map(d => ({ id: d.id, k: "dl", label: d.data.label, date: d.data.date, notes: d.data.notes, src: d.data.src })), ...tasks.map(t => ({ id: t.id, k: "tk", label: t.data.title, date: t.data.due, notes: t.data.notes, src: t.data.src }))];
    all.sort((a, b) => UI.ds === "date-desc" ? b.date.localeCompare(a.date) : UI.ds === "type" ? a.k.localeCompare(b.k) || a.date.localeCompare(b.date) : a.date.localeCompare(b.date));
    const bucket = x => { const n = dd(x.date); return n < 0 ? 0 : n <= 7 ? 1 : n <= 31 ? 2 : 3; }, B = [["En retard", "bad", "alert"], ["Cette semaine", "warn", "bolt"], ["Ce mois-ci", "gold", "calendar"], ["Plus tard", "blue", "clock"]];
    const row = x => `<div class="row" data-act="${x.k === "tk" ? "otask" : "odl"}" data-id="${x.id}" style="cursor:pointer" title="Ouvrir le détail"><span data-act="${x.k === "tk" ? "otask" : "odl"}" data-id="${x.id}" style="display:contents">${jBadge(x.date)}</span><div class="t"><b>${esc(x.label)}</b><div class="tags">${tg(fmtD(x.date), "muted", "calendar")}${tg(rel(x.date), urg(x.date))}${srcChip(x.src)}</div>${x.notes ? `<span class="m">${esc(x.notes)}</span>` : ""}</div>${ib("edit", "edit", x.id, "Modifier")}${ib("trash", "rm", x.id, "Supprimer", "no")}</div>`;
    const groups = B.map((b, i) => ({ b, l: all.filter(x => bucket(x) === i) })).filter(g => g.l.length);
    return `${head("flag", "coral", "Échéances", "Dates à ne pas manquer, avec le compte à rebours.")}
    <div class="tiles">${B.map((b, i) => `<div class="tile" style="--c:var(--${b[1]});cursor:default"><span class="ti">${I(b[2], 18)}</span><b>${all.filter(x => bucket(x) === i).length}</b><span>${b[0]}</span></div>`).join("")}</div>
    <div class="bar noprint"><label class="pb"><input type="checkbox" data-act="dtoggle"${UI.dt ? " checked" : ""} style="accent-color:var(--violet)"> Inclure les tâches datées</label><span style="flex:1"></span>${sortSel("ds", [["date", "Date croissante"], ["date-desc", "Date décroissante"], ["type", "Type"]])}</div>
    ${groups.length ? (UI.ds === "date" ? groups.map(g => `<div class="pc" style="margin-bottom:14px"><h3 style="color:var(--${g.b[1]})">${I(g.b[2], 16)}${g.b[0]} (${g.l.length})</h3>${paged("dl" + g.b[0], g.l, row, 3)}</div>`).join("") : `<div class="pc">${paged("dl", all, row, 8)}</div>`) : '<div class="empty">Aucune échéance. Utilisez le bouton + pour en ajouter.</div>'}`;
  },
  pros() {
    const SENT_ST = ["approved", "drafted", "sent"], mfil = (m, f) => f === "all" || (f === "sent" ? SENT_ST.includes(m.data.status) : m.data.status === f), mcat = m => mailRep(m) ? "rep" : m.data.status === "draft" && noTo(m.id) ? "noaddr" : "pro", every = of("mail").filter(inProj), nRep = every.filter(m => mcat(m) === "rep" && m.data.status === "draft").length, nPro = every.filter(m => mcat(m) === "pro" && m.data.status === "draft").length, nNo = every.filter(m => mcat(m) === "noaddr").length, all = every.filter(m => m.data.status !== "rejected" && mcat(m) === MAIL_TYPE), cnt = s => all.filter(m => mfil(m, s)).length;
    const shown = all.filter(m => mfil(m, MAIL_FILTER)).sort((a, b) => UI.ms === "org" ? (a.data.org || "").localeCompare(b.data.org || "", "fr") : UI.ms === "name" ? (a.data.name || "").localeCompare(b.data.name || "", "fr") : UI.ms === "subject" ? (a.data.subject || "").localeCompare(b.data.subject || "", "fr") : b.ts - a.ts);
    return `${head("mail", "gold", "Mails à valider", `${nPro + nRep} à valider : ${nPro} de prospection et ${nRep} réponse${nRep > 1 ? "s" : ""}${nNo ? ". " + nNo + " autres n'ont pas d'adresse (onglet « Sans adresse »)" : ""}. Rien ne part sans votre validation.`)}
    <div class="vei-bar noprint"><button type="button" class="cfl${MAIL_TYPE === "pro" ? " on" : ""}" style="--c:var(--gold)" data-act="mtype" data-v="pro">Prospection<b>${nPro}</b></button><button type="button" class="cfl${MAIL_TYPE === "rep" ? " on" : ""}" style="--c:var(--blue)" data-act="mtype" data-v="rep">Réponses et échanges<b>${nRep}</b></button><button type="button" class="cfl${MAIL_TYPE === "noaddr" ? " on" : ""}" style="--c:var(--coral)" data-act="mtype" data-v="noaddr">Sans adresse<b>${nNo}</b></button></div>
    <div class="tiles">${["draft", "sent"].map(s => `<button class="tile" data-act="mfilter" data-v="${s}" style="--c:var(--${MS[s][1]});${MAIL_FILTER === s ? "outline:2px solid var(--" + MS[s][1] + ")" : ""}"><span class="ti">${I(MS[s][2], 18)}</span><b>${cnt(s)}</b><span>${MS[s][0]}</span></button>`).join("")}</div>
    <div class="bar noprint"><span class="m">${esc(MS[MAIL_FILTER]?.[0] || "Tous")} : ${shown.length} sur ${all.length}</span><span style="flex:1"></span>${sortSel("ms", [["recent", "Plus récents"], ["org", "Organisation"], ["name", "Destinataire"], ["subject", "Objet"]])}
    <button class="pb pri" data-act="mnew">${I("plus", 15)}Nouveau mail</button><button class="pb" data-act="msel">${I("check", 15)}Tout sélectionner</button><button class="pb ok" data-act="mbulk" data-v="approved">${I("check", 15)}Valider (${MAIL_SEL.size})</button><button class="pb no" data-act="mbulk" data-v="rejected">${I("x", 15)}Refuser</button><button class="pb" data-act="mcsv">${I("download", 15)}CSV</button></div>
    ${shown.length ? `<div class="pc wide"><table class="pt"><thead><tr><th style="width:30px"></th><th>Destinataire</th><th>Objet</th><th>Statut</th><th></th></tr></thead><tbody>${paged("ml", shown, m => `<tr data-act="omail" data-id="${m.id}" style="cursor:pointer" title="Ouvrir le mail"><td><input type="checkbox" data-act="msel1" data-id="${m.id}"${MAIL_SEL.has(m.id) ? " checked" : ""} aria-label="Sélectionner"></td><td><b>${esc(m.data.name || m.data.to)}</b><div class="m">${m.data.org ? tg(m.data.org, hue(m.data.org), "brief") + " " : ""}${esc(m.data.to || "")}</div></td><td>${esc(m.data.subject)}${(m.data.attachments || []).length ? " " + tg((m.data.attachments.length) + " pièce" + (m.data.attachments.length > 1 ? "s" : "") + " jointe" + (m.data.attachments.length > 1 ? "s" : ""), "violet", "doc") : ""}</td><td>${mailIssues(m.data).length ? tg("à corriger", "warn", "alert") + " " : ""}${tg(MS[m.data.status]?.[0] || m.data.status, MS[m.data.status]?.[1] || "muted", MS[m.data.status]?.[2])}</td><td style="white-space:nowrap;text-align:right">${ib("edit", "medit", m.id, "Lire ou modifier")}${m.data.status !== "approved" && m.data.status !== "sent" && m.data.status !== "drafted" ? ib("check", "mset", m.id, "Valider", "ok", 'data-v="approved"') : ""}${m.data.status !== "rejected" && m.data.status !== "sent" && m.data.status !== "drafted" ? ib("x", "mset", m.id, "Refuser", "no", 'data-v="rejected"') : ""}</td></tr>`, 10, 5)}</tbody></table></div>` : '<div class="empty">Aucun mail dans cette liste.</div>'}
    <p class="m noprint">${I("lock", 13)} Cliquez sur une ligne pour lire le mail. Un mail validé apparaît dans vos brouillons Gmail au prochain passage horaire de l'agent. Vous l'envoyez vous-même depuis Gmail.</p>`;
  },
  com() {
    const plan = of("doc").filter(d => d.data.type === "com-plan").sort((a, b) => String(a.data.date).localeCompare(String(b.data.date)));
    const press = of("doc").filter(d => d.data.type === "presse"), kits = of("doc").filter(d => d.data.type === "presse-kit");
    const old = of("doc").filter(d => d.data.type === "post").sort((a, b) => b.ts - a.ts);
    const LV = { Public: "mint", Prudent: "warn", Conditionnel: "blue" }, today = new Date().toISOString().slice(0, 10);
    const todo = plan.filter(d => d.data.status !== "fait"), next = todo.find(d => d.data.date >= today);
    const months = {}; plan.forEach(d => { const k = String(d.data.date).slice(0, 7); (months[k] = months[k] || []).push(d); });
    const mlab = k => { const dt = new Date(k + "-01T12:00:00"); const s = dt.toLocaleDateString("fr-FR", { month: "long", year: "numeric" }); return s.charAt(0).toUpperCase() + s.slice(1); };
    const row = d => { const x = d.data, done = x.status === "fait", dt = new Date(x.date + "T12:00:00"), dd = dt.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" });
      return `<div class="pc cpl" style="${done ? "opacity:.55" : ""}"><div class="tags">${tg(dd + " · " + (x.time || "").replace(":", "h"), "blue", "calendar")}${netTag(x.channel)}${tg(x.pillar || "", "violet")}${tg(x.level || "Public", LV[x.level] || "muted")}${done ? tg("Fait", "muted", "check") : ""}</div>
      <h3>${esc(x.title)}</h3><p class="m"><b>Message :</b> ${esc(x.angle || "")}</p><p class="m"><b>Image :</b> ${esc(x.visual || "")}</p>
      <div class="bar noprint"><a class="pb sm" href="${esc(x.link || "")}" target="_blank" rel="noopener">${I("link", 14)}Lien du site</a>${x.logo ? `<a class="pb sm" href="${esc(x.logo)}" target="_blank" rel="noopener">${I("eye", 14)}Logo</a>` : ""}<button class="pb sm ${done ? "" : "ok"}" data-act="cpdone" data-id="${d.id}" data-v="${done ? "planifie" : "fait"}">${done ? "Remettre" : "Marquer fait"}</button>${ib("trash", "rm", d.id, "Supprimer", "no")}</div></div>`; };
    const prow = d => { const x = d.data; return `<div class="pc cpl"><div class="tags">${tg(x.mediaType || "Média", "violet", "chat")}${x.email ? tg("adresse connue", "mint", "check") : tg("adresse à trouver", "warn", "search")}</div><h3>${esc(x.title)}</h3><p class="m">${esc(x.scope || "")}${x.email ? " · " + esc(x.email) : ""}</p><p class="m">${esc(x.note || "")}</p><div class="bar noprint">${x.email ? `<button class="pb sm" data-act="pcopy2" data-v="${esc(x.email)}">${I("copy", 14)}Copier l'adresse</button>` : ""}${ib("trash", "rm", d.id, "Supprimer", "no")}</div></div>`; };
    const kit = d => { const x = d.data; return `<div class="pc cpl"><div class="tags">${tg("Dossier de presse", "gold", "clip")}${tg(x.status === "pret" ? "Prêt" : "À préparer", x.status === "pret" ? "mint" : "warn")}</div><h3>${esc(x.title)}</h3><ul class="m" style="margin:6px 0 6px 18px">${(x.contents || []).map(c => `<li>${esc(c)}</li>`).join("")}</ul><p class="m">${I("lock", 13)} ${esc(x.confidential || "")}</p><div class="bar noprint">${x.assets?.drive ? `<a class="pb sm" href="${esc(x.assets.drive)}" target="_blank" rel="noopener">${I("link", 14)}Photos (Drive)</a>` : ""}${x.assets?.site ? `<a class="pb sm" href="${esc(x.assets.site)}" target="_blank" rel="noopener">${I("link", 14)}Site</a>` : ""}</div></div>`; };
    return `${head("chat", "violet", "Communication", "Calendrier éditorial à partir de janvier 2027 : quoi publier, quand, avec quelle image et quel lien. Aucun texte rédigé, rien n'est publié sans votre validation.")}
    <div class="tiles"><div class="tile" style="--c:var(--violet);cursor:default"><span class="ti">${I("calendar", 18)}</span><b>${todo.length}</b><span>publications planifiées</span></div><div class="tile" style="--c:var(--blue);cursor:default"><span class="ti">${I("clock", 18)}</span><b>${next ? esc(new Date(next.data.date + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "short" })) : "-"}</b><span>prochaine date</span></div><div class="tile" style="--c:var(--gold);cursor:default"><span class="ti">${I("chat", 18)}</span><b>${press.length}</b><span>contacts presse</span></div></div>
    <p class="m">${I("lock", 13)} Règle de confidentialité : on dit que CareWay est là et avance, jamais où en est le produit, ni chiffres, partenaires ou dates non officiels. « Prudent » = pas de capture détaillée. « Conditionnel » = seulement si l'événement a eu lieu.</p>
    ${plan.length ? Object.keys(months).sort().map(k => `<h3 class="grp">${esc(mlab(k))} (${months[k].length})</h3><div class="cards2">${months[k].map(row).join("")}</div>`).join("") : '<div class="empty">Aucune date planifiée.</div>'}
    <h3 class="grp">Presse et dossiers de presse</h3>
    <p class="m">À chaque prix ou événement gagné, l'agent prépare le dossier de presse (communiqué, fiche, visuels, liens) et propose la liste des médias à contacter. Les adresses viennent de vos contacts et mails ou des pages contact officielles, jamais devinées. Un export LinkedIn (Connexions) permettrait d'ajouter les journalistes que vous connaissez.</p>
    <div class="cards2">${kits.map(kit).join("")}${press.map(prow).join("")}</div>
    ${old.length ? `<details class="noprint" style="margin-top:14px"><summary class="m" style="cursor:pointer">Anciens brouillons de publications (${old.length}), à garder ou supprimer</summary><div class="cards2">${old.map(d => `<div class="pc pcard" data-act="opost" data-id="${d.id}" style="cursor:pointer"><div class="tags">${netTag(d.data.channel)}${d.data.bestDate ? tg(d.data.bestDate, "blue", "calendar") : ""}</div><h3>${esc(d.data.title || "Publication")}</h3>${ib("trash", "rm", d.id, "Supprimer", "no")}</div>`).join("")}</div></details>` : ""}`;
  },
  pipe() {
    const all = of("contact"), cs = all.filter(c => c.data.stage), out = all.length - cs.length, sel = UI.ps || "all";
    const n = k => cs.filter(c => c.data.stage === k).length, late = cs.filter(isLate).length;
    const list = (sel === "all" ? [...cs] : cs.filter(c => c.data.stage === sel)).sort((a, b) => String(b.data.lastActionDate || "").localeCompare(String(a.data.lastActionDate || "")));
    const dshort = s => { const d = new Date(s); return isNaN(d) ? "" : d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" }); };
    const row = c => { const d = c.data, st = STAGES[stageIdx(c)] || STAGES[0], col = st[2], lt = isLate(c), dt = dshort(d.lastActionDate); return `<div class="pip-row" data-act="ofiche" data-id="${c.id}" role="button" tabindex="0" style="--c:var(--${col})"><span class="av2">${esc(initials(d.name || fullName(d)))}</span><span class="pip-nm"><b>${esc(fullName(d) || d.name)}</b><span>${esc(d.org || "Non renseigné")}</span></span><button type="button" class="pip-st noprint" data-act="pipmenu" data-id="${c.id}" aria-haspopup="menu" aria-label="Étape : ${esc(st[1])}, changer">${esc(st[1])}${I("chevd", 12)}</button><span class="pip-stp">${tg(st[1], col)}</span><span class="pip-dt">${tg(dt ? "Échange du " + dt : "Date à vérifier", lt ? "warn" : "muted", "calendar")}</span><span class="pip-go noprint">${lt ? `<button type="button" class="ibc" style="--c:var(--warn)" data-act="relancer" data-id="${c.id}" data-tip="Relancer" aria-label="Relancer ${esc(fullName(d) || d.name)}">${I("send", 16)}</button>` : ""}</span></div>`; };
    return `<div class="pip-wrap">${head("target", "violet", "Pipeline de prospection", `${cs.length} prospects suivis.`)}
    <div class="pip-bar"><button type="button" class="cfl${sel === "all" ? " on" : ""}" style="--c:var(--violet)" data-act="pfilter" data-v="all">Tous<b>${cs.length}</b></button>${STAGES.map(([k, l, col]) => `<button type="button" class="cfl${sel === k ? " on" : ""}" style="--c:var(--${col})" data-act="pfilter" data-v="${k}">${l}<b>${n(k)}</b></button>`).join("")}<span class="pip-late">${late ? tg(late + " à relancer", "warn", "clock") : ""}${out ? `<span class="noprint">${tg(out + " hors pipeline", "muted")}</span>` : ""}</span></div>
    <div class="pc pip-list">${list.length ? paged("pr" + sel, list, row, 8) : '<p class="m">Aucun prospect à cette étape.</p>'}</div></div>`;
  },
  contacts() {
    const cs = of("contact").filter(inProj), cnt = g => cs.filter(c => g === "all" || ctGroup(c) === g).length;
    return `${head("users", "mint", "Interlocuteurs", `${cs.length} personnes. Cherchez par nom, organisation ou fonction, ou filtrez par catégorie.`)}
    <div class="ctbar noprint"><div style="position:relative;flex:1;min-width:200px"><input type="search" id="ctq" placeholder="Rechercher…" value="${esc(CT.q)}" aria-label="Rechercher" style="width:100%"></div>${sortSel("cs", [["name", "Nom"], ["org", "Organisation"], ["group", "Catégorie"], ["recent", "Récents"]])}<div class="seg noprint" role="group" aria-label="Affichage"><button type="button" class="cfl${UI.cm === "map" ? "" : " on"}" style="--c:var(--violet)" data-act="ctm" data-v="list">${I("doc", 14)}Liste</button><button type="button" class="cfl${UI.cm === "map" ? " on" : ""}" style="--c:var(--violet)" data-act="ctm" data-v="map">${I("users", 14)}Carte des acteurs</button></div></div>
    <div class="ctbar noprint">${[["all", "Tous"], ...Object.entries(CT_GROUPS)].filter(([g]) => g === "all" || cnt(g)).map(([g, l]) => `<button class="cfl${CT.g === g ? " on" : ""}" style="--c:var(--${g === "all" ? "violet" : CT_COL[g] || "muted"})" data-act="ctg" data-v="${g}">${esc(l)}<b>${cnt(g)}</b></button>`).join("")}</div>
    <div class="pc wide" id="ctlist">${UI.cm === "map" ? networkHtml(cs) : ctList()}</div>`;
  },
  sup(sub) {
    sub = sub || "decks"; fontsOnce();
    const T = { decks: ["Mes supports", "doc", "violet", "Vos présentations, prêtes à présenter ou à imprimer en PDF."], models: ["Modèles en stock", "target", "mint", "Neuf trames construites à partir de vos supports CareWay. Un clic crée un support à adapter."], charte: ["Charte graphique", "eye", "blue", "Issue de la charte CareWay du 1er décembre 2026. Les agents ne s'appuient que sur elle."] }[sub];
    const h = head(T[1], T[2], T[0], T[3]);
    if (sub === "models") return h + `<div class="pcards" style="grid-template-columns:repeat(auto-fill,minmax(330px,1fr))">${TEMPLATES.map(t => `<div class="pc">${miniSlide(t.slides[0], t.theme)}<h3 style="color:var(--${{ vert: "mint", bleu: "blue", clair: "violet", marine: "coral" }[t.theme]})">${I("doc", 15)}${esc(t.name)}</h3><div class="tags">${tg(t.audience, "muted", "users")}${tg(t.slides.length + " diapositives", "blue", "calendar")}${tg(THEMES[t.theme][0], "violet", "eye")}${tg(t.duration, "gold", "clock")}</div><div class="m">${esc(t.desc)}</div><div class="noprint"><button class="pb pri" data-act="usedeck" data-id="${t.id}">${I("plus", 15)}Utiliser ce modèle</button> <button class="pb" data-act="askdeck" data-id="${t.id}">${I("bolt", 15)}Faire personnaliser par l'agent</button></div></div>`).join("")}</div>`;
    if (sub === "charte") return h + `<div class="pcards" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr))"><div class="pc"><h3>${I("eye", 15)}Couleurs, mode clair</h3><div class="swg">${[["Fond de page", "#F3F8FE"], ["Surface", "#FFFFFF"], ["Texte", "#0B2545"], ["Texte secondaire", "#5B6B80"], ["Action", "#0B6FD9"], ["Action, survol", "#0A4FA6"], ["Succès", "#11703A"], ["Attente", "#94490A"], ["Info", "#0A4FA6"], ["Neutre", "#4B5B70"], ["Danger", "#C8323A"], ["Notification", "#E5484D"], ["Vert d'accent, décoratif seulement", "#4ACB3E"]].map(([n, c]) => `<span class="sw2"><i style="background:${c}"></i>${n}<small>${c}</small></span>`).join("")}</div><p class="m">Dégradé héros : 150° de #1B84F0 à #0A4FA6. Le turquoise est retiré. Jamais d'information portée par la couleur seule.</p></div>
    <div class="pc"><h3>${I("doc", 15)}Typographie et formes</h3><div>Plus Jakarta Sans partout. Titre de page 28 px, titre de section 20 px, corps 14 px, rien sous 11 px. Majuscules réservées aux étiquettes de section.</div><div>Cartes : rayon 18, bordure 1 px. Contrôles : hauteur 40, rayon 12. Cible minimale 40 px sur le web, 44 px sur mobile. Une seule famille d'icônes en trait, sans émoji.</div></div>
    <div class="pc"><h3>${I("send", 15)}Logo</h3><ul class="plist"><li>Logo officiel : mot CareWay en bleu et vert avec silhouette de véhicule et croix, sur fond blanc.</li><li>Zone de protection : au moins la moitié de la hauteur du logo de chaque côté.</li><li>Aucun filigrane en production.</li></ul></div>
    <div class="pc wide"><h3>${I("check", 15)}Ton et principes de la charte</h3><ul class="plist"><li>Rassurant, concret, bénéfice d'abord. Vouvoiement. Phrases courtes avec un verbe d'action.</li><li>« Transport médical » ou « transport sanitaire », jamais « médicalisé ».</li><li>Côté patient et aidant : aucun jargon (CPAM, FHIR, horodatage). Côté transporteur : « preuve » plutôt que « justificatif ».</li><li>Pas de tiret cadratin, pas d'émoji, pas de « & » dans un titre.</li><li>L'information principale d'abord, une seule action principale par écran, en bouton plein bleu.</li><li>Guidé : on sait toujours où l'on en est et ce qui suit. Automatisation visible.</li><li>Dates : « 24 déc. 2026 ». Valeur absente : « Non renseigné », jamais « N/A ».</li><li>Signature : « Vivons un parcours de soins, pas un parcours du combattant. » et « Coordonner pour mieux soigner. »</li></ul><p class="m">Source unique : charte graphique CareWay du 1er décembre 2026.</p></div></div>`;
    const dk = decks().filter(inProj).find(x => x.id === DECK.id);
    if (dk) { const sls = dk.data.slides, i = Math.min(DECK.i, sls.length - 1), sl = sls[i];
      return `<div class="deckbar noprint"><button class="pb" data-act="deckback">${I("chevl", 15)}Mes supports</button><b class="dtitle">${esc(dk.data.title)}</b>${tg(dk.data.status, dk.data.status === "validé" ? "mint" : dk.data.status === "à relire" ? "gold" : "muted")}<span style="flex:1"></span>
      <select data-deck="theme" aria-label="Thème">${Object.entries(THEMES).map(([k, v]) => `<option value="${k}"${dk.data.theme === k ? " selected" : ""}>${v[0]}</option>`).join("")}</select><select data-deck="status" aria-label="Statut">${["brouillon", "à relire", "validé"].map(x => `<option${dk.data.status === x ? " selected" : ""}>${x}</option>`).join("")}</select>
      <button class="pb" data-act="deckpresent">${I("video", 15)}Présenter</button><button class="pb pri" data-act="deckprint">${I("print", 15)}PDF</button></div>
      <div class="deckw"><div class="rail noprint">${sls.map((x, k) => `<div class="rt${k === i ? " on" : ""}" data-act="decksel" data-i="${k}"><span>${k + 1}</span>${miniSlide(x, dk.data.theme)}</div>`).join("")}<button class="pb" data-act="deckadd">${I("plus", 15)}Ajouter</button></div>
      <div class="stage">${slideHtml(sl, dk.data.theme, i + 1, sls.length)}<div class="sbar noprint"><button class="pb" data-act="deckprev">${I("chevl", 15)}</button><span class="m">${i + 1} / ${sls.length} · ${LAY[sl.layout]}</span><button class="pb" data-act="decknext">${I("chevr", 15)}</button><span style="flex:1"></span>${ib("edit", "deckedit", "", "Modifier la diapositive")}${ib("copy", "deckdup", "", "Dupliquer")}${ib("sort", "deckup", "", "Monter")}${ib("trash", "deckdel", "", "Supprimer la diapositive", "no")}</div>${sl.notes ? `<div class="m noprint">Notes : ${esc(sl.notes)}</div>` : ""}</div></div>`; }
    const nP = d => d.data.slides ? d.data.slides.length : (d.data.pages || 0), durOf = d => { const n = nP(d); return !n ? "Non classé" : n <= 6 ? "Court, 6 diapositives ou moins" : n <= 10 ? "Moyen, 7 à 10" : "Long, plus de 10"; };
    const catOf = d => d.data.cat || d.data.audience || "Non classé", inOf = d => d.data.intent || "Non classé";
    const base = [...decks().filter(inProj), ...of("doc").filter(d => d.data.type === "canva")].sort((a, b) => b.ts - a.ts), SF = UI.sf || (UI.sf = { cat: "all", dur: "all", intent: "all" });
    const okd = d => (SF.cat === "all" || catOf(d) === SF.cat) && (SF.dur === "all" || durOf(d) === SF.dur) && (SF.intent === "all" || inOf(d) === SF.intent);
    const rowF = (k, label, fn) => { const vals = [...new Set(base.map(fn))].sort(); return vals.length > 1 ? `<div class="sfr"><span class="m">${label}</span><button class="pb sm${SF[k] === "all" ? " pri" : ""}" data-act="sfset" data-k="${k}" data-v="all">Tous</button>${vals.map(v => `<button class="pb sm${SF[k] === v ? " pri" : ""}" data-act="sfset" data-k="${k}" data-v="${esc(v)}">${esc(v)} ${base.filter(d => fn(d) === v).length}</button>`).join("")}</div>` : ""; };
    const shown = base.filter(okd), tags = d => `${tg(catOf(d), "violet", "users")}${tg(durOf(d).split(",")[0] + (nP(d) ? " · " + nP(d) + " diapo." : ""), "blue", "calendar")}${tg(inOf(d), "mint", "target")}`;
    const card = d => d.data.type === "canva" ? `<div class="pc"><div class="tags">${tg("Canva", "violet", "doc")}${tags(d)}</div><h3>${esc(d.data.title)}</h3><p class="m">${esc(d.data.note || "")}</p><div class="bar noprint"><a class="pb pri" href="${esc(d.data.url)}" target="_blank" rel="noopener">${I("link", 15)}Ouvrir dans Canva</a>${ib("trash", "rm", d.id, "Supprimer ce support", "no")}</div></div>` : `<div class="pc" data-act="deckopen" data-id="${d.id}" style="cursor:pointer">${miniSlide(d.data.slides[0], d.data.theme)}<h3 style="color:var(--violet)">${I("doc", 15)}${esc(d.data.title)}</h3><div class="tags">${tg(d.data.status, d.data.status === "validé" ? "mint" : d.data.status === "à relire" ? "gold" : "muted")}${tags(d)}${tg("modifié " + rel(new Date(d.ts).toISOString()), "muted", "clock")}</div><div class="noprint">${ib("copy", "deckclone", d.id, "Dupliquer ce support")}${ib("trash", "rm", d.id, "Supprimer", "no")}</div></div>`;
    return h + (base.length ? `<div class="sf noprint">${rowF("cat", "Interlocuteur", catOf)}${rowF("dur", "Durée", durOf)}${rowF("intent", "Intention", inOf)}</div>` : "") + (shown.length ? `<div class="pcards" style="grid-template-columns:repeat(auto-fill,minmax(330px,1fr))">${shown.map(card).join("")}</div>` : `<div class="empty">${base.length ? "Aucun support ne correspond à ces filtres." : "Aucun support pour l'instant. Choisissez un modèle dans l'onglet Modèles, ou demandez-en un à l'agent."}</div>`) + `<div class="bar noprint" style="margin-top:14px"><button class="pb pri" data-go="sup:models">${I("plus", 15)}Nouveau support</button><button class="pb" data-act="askdeck">${I("bolt", 15)}Demander un support à l'agent</button></div>`;
  },
  strat(sub) {
    sub = sub || "synthese";
    const T = { synthese: ["Synthèse décisionnelle", "target", "violet", "L'essentiel pour décider, en une page."], marche: ["Marché et benchmark", "eye", "blue", "Moteurs du marché, réglementation et concurrents, mis à jour en continu."], prix: ["Étude des prix", "dollar", "gold", "Tarifs réglementés, prix du marché et corridor de prix proposé."], modele: ["Business model", "brief", "mint", "Qui paie, pour quoi, et pourquoi ce modèle."], plan: ["Business plan", "trend", "coral", "Hypothèses explicites, scénarios et simulateur."], reco: ["Recommandations", "check", "violet", "Ce qu'il faut faire, dans quel ordre, et pourquoi."], sources: ["Sources", "link", "muted", "Toutes les données sont rattachées à une source datée et notée en fiabilité."], docs: ["Documents", "doc", "muted", "Dossiers de travail et historique."] }[sub] || ["Stratégie", "target", "violet", ""];
    const head2 = head(T[1], T[2], T[0], T[3]);
    if (sub === "sources") return head2 + srcTable();
    if (sub === "docs") { const docs = of("doc").filter(inProj).filter(d => d.data.title && !["reglages-agent", "modele-mail", "guide-mail", "fichier", "agent-file", "memoire", "dossier"].includes(d.data.type)).sort((a, b) => b.ts - a.ts); const GR = [["Comptes rendus et fiches", d => d.data.type === "fiche"], ["Business plan et développement", d => ["business-plan", "instructions-dev"].includes(d.data.type)], ["Autres notes", () => true]]; const used = new Set(); const blocks = GR.map(([h, f]) => { const a = docs.filter(d => !used.has(d.id) && f(d)); a.forEach(d => used.add(d.id)); return a.length ? `<section class="pc dgrp"><h3>${esc(h)} <em>${a.length}</em></h3><ul>${a.map(d => `<li><button type="button" class="dl" data-act="aropen" data-id="${d.id}">${I("doc", 16)}<b>${esc(d.data.title)}</b><small>${esc(fmtD(d.data.meetingDate || d.ts))}</small></button></li>`).join("")}</ul></section>` : ""; }).join(""); return head2 + (blocks ? `<div class="dgrid">${blocks}</div>` : '<div class="empty">Aucun document.</div>'); }
    const rep = of("strategy").filter(inProj).filter(x => x.data.cat === sub).sort((a, b) => b.ts - a.ts);
    if (sub === "synthese") { const old = of("strategy").filter(inProj).filter(x => !x.data.cat && !x.data.master); return head2 + (rep.length ? syntheseHtml(rep[0], old) + docsSection(rep[0].data) : `<div class="empty">Ce rapport n'est pas encore rédigé. Demandez-le à l'agent dans l'onglet Agent.</div>`); }
    let html = head2 + (rep.length ? rep.map(r => reportHtml(r) + docsSection(r.data)).join("") : `<div class="empty">Ce rapport n'est pas encore rédigé. Demandez-le à l'agent dans l'onglet Agent.</div>`);
    return html;
  },
  models() {
    const tpl = of("doc").filter(d => d.data.type === "modele-mail").sort((a, b) => (/^pilote/i.test(b.data.title || "") - /^pilote/i.test(a.data.title || "")) || (a.data.title || "").localeCompare(b.data.title || "", "fr")), guide = of("doc").find(d => d.data.type === "guide-mail");
    const cnt = k => tpl.filter(t => modProf(t) === k).length, shown = tpl.filter(t => MOD.g === "all" || modProf(t) === MOD.g), cur = shown.find(t => t.id === MOD.id) || shown[0];
    const mark = s => esc(s || "").replace(/\[[^\]]+\]/g, m => `<mark>${m}</mark>`);
    const row = t => { const [pl, pc] = MOD_PROF[modProf(t)]; return `<div class="mod-row${cur && cur.id === t.id ? " on" : ""}" style="--c:var(--${pc})" data-act="modsel" data-id="${t.id}" role="button" tabindex="0" aria-label="${esc(t.data.title)}"><span class="mod-pill">${esc(pl)}</span><span class="mod-tx"><b>${esc(t.data.title)}</b><span>${esc(t.data.subject || "")}</span></span></div>`; };
    const full = t => { const [pl, pc] = MOD_PROF[modProf(t)]; return `<div class="mod-prev" style="--c:var(--${pc})"><div class="mod-ph"><div class="tags">${tg(pl, pc, "user")}${tg(modWords(t.data.body) + " mots", "muted")}</div><h3>${esc(t.data.title)}</h3><p class="mod-obj"><b>Objet :</b> ${esc(t.data.subject || "")}</p></div><div class="tplbody mod-body">${mark(t.data.body)}</div>${t.data.notes ? `<details class="mod-notes"><summary>Pour qui et quand</summary><p>${esc(t.data.notes)}</p></details>` : ""}<div class="mod-act noprint"><button type="button" class="ibc" style="--c:var(--blue)" data-act="usetpl" data-id="${t.id}" data-tip="Utiliser ce modèle" aria-label="Utiliser ce modèle">${I("edit", 17)}</button><button type="button" class="ibc" style="--c:var(--mint)" data-act="copy" data-id="${t.id}" data-tip="Copier le texte" aria-label="Copier le texte">${I("copy", 17)}</button></div></div>`; };
    return `<div class="mod-wrap">${head("mail", "gold", "Modèles de mails", "Un clic sur un modèle l'affiche en entier.")}
    ${tpl.length ? `<div class="mod-bar noprint">${[["all", "Tous", "violet"], ...Object.entries(MOD_PROF).map(([k, v]) => [k, v[0], v[1]])].filter(([k]) => k === "all" || cnt(k)).map(([k, l, c]) => `<button type="button" class="cfl${MOD.g === k ? " on" : ""}" style="--c:var(--${c})" data-act="modg" data-v="${k}">${esc(l)}<b>${k === "all" ? tpl.length : cnt(k)}</b></button>`).join("")}${guide ? `<button type="button" class="ibc mod-i" style="--c:var(--gold)" data-act="modguide" data-id="${guide.id}" data-tip="Guide de style" aria-label="Guide de style des mails">${I("info", 17)}</button>` : ""}</div>
    <div class="mod-grid noprint"><div class="mod-list" role="list">${shown.map(row).join("")}</div>${cur ? full(cur) : ""}</div>
    <div class="mod-print">${tpl.map(t => `<div class="mod-pr">${full(t)}</div>`).join("")}</div>` : '<div class="empty">Aucun modèle. Ils se synchronisent depuis la base.</div>'}</div>`;
  },
  cv() {
    const A = IPARA_AREAS, tk = of("task").filter(inProj), open = tk.filter(t => !t.data.done && !t.data.dropped), pj = of("doc").filter(d => d.data.type === "projet").filter(inProj);
    const inbox = open.filter(t => !t.data.proj && !t.data.area), arch = tk.filter(t => t.data.done || t.data.dropped).sort((a, b) => b.ts - a.ts);
    const sec = UI.cv || "inbox", tabs = [["inbox", "Inbox", "inbox", inbox.length, "coral"], ["proj", "Projets", "target", pj.filter(p => (p.data.status || "actif") === "actif").length, "violet"], ["aire", "Aires", "brief", A.length, "blue"], ["res", "Ressources", "doc", 0, "mint"], ["arch", "Archives", "check", arch.length, "muted"]];
    const opts = (list, cur, ph) => `<option value="">${ph}</option>${list.map(([v, l]) => `<option value="${v}"${cur === v ? " selected" : ""}>${esc(l)}</option>`).join("")}`;
    const row = t => `<div class="row cv-row"><div class="t" data-act="otask" data-id="${t.id}" style="cursor:pointer"><b>${esc(t.data.title)}</b>${t.data.due ? `<span class="m">pour le ${esc(fmtD(t.data.due))}</span>` : ""}</div><select data-ipa="proj" data-id="${t.id}" aria-label="Projet">${opts(pj.map(p => [p.id, p.data.title]), t.data.proj || "", "Projet…")}</select><select data-ipa="area" data-id="${t.id}" aria-label="Aire">${opts(A.map(a => [a[0], a[1]]), t.data.area || "", "Aire…")}</select><button class="pb sm" data-act="cvarch" data-id="${t.id}" title="Archiver">${I("check", 13)}Archiver</button></div>`;
    let body = "";
    if (sec === "inbox") body = `<p class="m">Tout ce qui arrive sans rangement. Classez-le d'un clic dans un projet ou une aire. Maysilee range aussi à chaque passage.</p><form class="bar noprint" data-form="capture" style="margin:6px 0"><input name="title" placeholder="Capturer une idée, une tâche, une note…" required style="flex:1;min-width:200px"><button class="pb pri">${I("plus", 15)}Capturer</button></form>${inbox.length ? paged("cvi", inbox, row, 10) : '<div class="empty">Inbox vide : tout est rangé.</div>'}`;
    else if (sec === "proj") body = `<div class="bar noprint" style="margin:0 0 10px"><button class="pb pri" data-act="cvnewproj">${I("plus", 15)}Nouveau projet</button><span class="m">Un projet a un but et une fin. Ses tâches se rangent depuis l'Inbox.</span></div><div class="cc-grid">${pj.length ? pj.map(p => { const d = p.data, ts = tk.filter(t => t.data.proj === p.id), dn = ts.filter(t => t.data.done).length, pc = ts.length ? Math.round(dn / ts.length * 100) : 0, ar = A.find(a => a[0] === d.area); return `<article class="cc-card" style="--c:var(--${ar ? ar[2] : "violet"})"><div class="cc-top"><span class="cc-g">${ar ? esc(ar[1]) : "Projet"}</span><b>${esc(d.title)}</b>${d.goal ? `<span class="m">${esc(d.goal)}</span>` : ""}</div><div class="dzbar"><i style="width:${pc}%;background:var(--${ar ? ar[2] : "violet"})"></i></div><span class="m">${dn} sur ${ts.length} tâches faites${d.deadline ? " · jusqu'au " + esc(fmtD(d.deadline)) : ""}</span>${ts.filter(t => !t.data.done).slice(0, 4).map(t => `<div class="row" data-act="otask" data-id="${t.id}" style="cursor:pointer"><div class="t"><b>${esc(t.data.title)}</b></div></div>`).join("")}<div class="cc-foot"><span class="cc-st" style="--c:var(--${(d.status || "actif") === "actif" ? "mint" : "muted"})">${esc(d.status || "actif")}</span><span style="flex:1"></span><button class="ib" data-act="cvprojedit" data-id="${p.id}" title="Modifier" aria-label="Modifier">${I("edit", 15)}</button></div></article>`; }).join("") : '<div class="empty">Aucun projet. Créez-en un, par exemple « Prix Pépite 2 000 € ».</div>'}</div>`;
    else if (sec === "aire") body = `<div class="cc-grid">${A.map(a => { const ts = open.filter(t => t.data.area === a[0]), ps = pj.filter(p => p.data.area === a[0]); return `<article class="cc-card" style="--c:var(--${a[2]})"><div class="cc-top"><span class="cc-g">Aire</span><b>${esc(a[1])}</b><span class="m">${esc(a[3])}</span></div><div class="cc-kpi"><div><small>Tâches ouvertes</small><b>${ts.length}</b></div><div><small>Projets</small><b>${ps.length}</b></div></div>${ts.slice(0, 4).map(t => `<div class="row" data-act="otask" data-id="${t.id}" style="cursor:pointer"><div class="t"><b>${esc(t.data.title)}</b></div></div>`).join("") || '<span class="m">Rien d\'ouvert.</span>'}</article>`; }).join("")}</div>`;
    else if (sec === "res") body = `<p class="m">Ce qui sert de référence, sans échéance.</p><div class="cc-grid">${[["Modèles de mails", "models", "mail", "mint"], ["Mes supports", "sup:decks", "doc", "blue"], ["Charte graphique", "sup:charte", "doc", "violet"], ["Stratégie et études", "strat:synthese", "target", "gold"], ["Veille concurrentielle", "veille", "eye", "coral"], ["Concours et appels", "conc", "flag", "gold"], ["Interlocuteurs", "contacts", "users", "blue"], ["Journal", "journal", "clock", "muted"]].map(([l, g, ic, c]) => `<button type="button" class="cc-card cv-res" style="--c:var(--${c})" data-go="${g}"><b>${I(ic, 18)} ${l}</b></button>`).join("")}</div>`;
    else body = arch.length ? paged("cva", arch, t => `<div class="row cv-row"><div class="t"><b>${esc(t.data.title)}</b><span class="m">${t.data.done ? "faite" : "abandonnée"}</span></div><button class="pb sm" data-act="cvopen" data-id="${t.id}">${I("undo" in ICONS ? "undo" : "refresh", 13)}Rouvrir</button></div>`, 12) : '<div class="empty">Rien dans les archives.</div>';
    return `${head("brief", "violet", "Deuxième cerveau", "Inbox, Projets, Aires, Ressources, Archives : une place pour chaque chose.")}
    <div class="vei-bar noprint">${tabs.map(([k, l, ic, n, c]) => `<button type="button" class="cfl${sec === k ? " on" : ""}" style="--c:var(--${c})" data-act="cvsec" data-v="${k}">${I(ic in ICONS ? ic : "doc", 14)}${l}${n ? `<b>${n}</b>` : ""}</button>`).join("")}</div>${body}`;
  },
  conc() {
    const all = of("doc").filter(d => d.data.type === "concours").filter(inProj);
    const cnt = k => all.filter(c => (c.data.cats || []).includes(k)).length;
    let shown = all.filter(c => (CONC.g === "all" || (c.data.genre || "concours") === CONC.g) && (CONC.c === "all" || (c.data.cats || []).includes(CONC.c)) && (CONC.s === "all" || (c.data.status || "a-etudier") === CONC.s));
    const o = UI.cc || "date";
    shown = [...shown].sort((a, b) => o === "prize" ? (+b.data.prizeN || 0) - (+a.data.prizeN || 0) : o === "recent" ? b.ts - a.ts : String(a.data.deadline || "9999").localeCompare(String(b.data.deadline || "9999")));
    const card = c => { const d = c.data, st = CONC_ST[d.status || "a-etudier"], n = d.deadline ? dd(d.deadline) : null, over = n !== null && n < 0;
      return `<article class="cc-card${over ? " over" : ""}" style="--c:var(--${st[1]})"><div class="cc-top"><span class="cc-g" style="--c:var(--${CONC_G[d.genre || "concours"][1]})">${CONC_G[d.genre || "concours"][0]}</span><b>${esc(d.title || "Concours")}</b><span class="m">${esc(d.org || "")}</span></div>
      <div class="cc-tags">${(d.cats || []).map(k => `<span class="cc-cat" style="--c:var(--${CONC_CATS[k] ? CONC_CATS[k][1] : "muted"})">${esc(CONC_CATS[k] ? CONC_CATS[k][0] : k)}</span>`).join("")}</div>
      <div class="cc-kpi"><div><small>Date limite</small><b>${d.deadline ? esc(fmtD(d.deadline)) : "à vérifier"}</b>${n !== null ? `<span class="m">${over ? "terminé" : n === 0 ? "aujourd'hui" : "dans " + n + " j"}</span>` : ""}</div><div><small>Dotation</small><b>${esc(d.prize || "à vérifier")}</b></div></div>
      ${d.why ? `<p class="cc-why">${esc(d.why)}</p>` : ""}
      <div class="cc-foot"><span class="cc-st" style="--c:var(--${st[1]})">${esc(st[0])}</span>${d.verified ? `<span class="m cc-v">${I("check", 12)}source vérifiée</span>` : `<span class="m cc-v">non vérifié</span>`}<span style="flex:1"></span>${safeUrl(d.url) ? `<a class="pb sm" href="${esc(d.url)}" target="_blank" rel="noopener">${I("link", 13)}Règlement</a>` : ""}<button class="pb sm" data-act="concstat" data-id="${c.id}" title="Changer l'état">${I("flag", 13)}État</button><button class="pb sm pri" data-act="concprep" data-id="${c.id}" title="L'agent prépare le dossier">${I("send", 13)}Préparer</button><button class="ib" data-act="concopen" data-id="${c.id}" title="Modifier" aria-label="Modifier">${I("edit", 15)}</button></div></article>`; };
    const cats = Object.entries(CONC_CATS);
    return `${head("flag", "gold", "Concours et appels à projets", all.length + " suivis · " + all.filter(c => (c.data.status || "a-etudier") === "a-etudier").length + " à étudier. L'agent Dante en cherche de nouveaux et surveille les dates à chaque passage.")}
    <div class="vei-bar noprint cc-filters"><span class="sortg" role="group" aria-label="Type">${[["all", "Tous"], ...Object.entries(CONC_G).map(([k, v]) => [k, v[0]])].map(([k, l]) => `<button type="button" class="${CONC.g === k ? "on" : ""}" data-act="concg" data-v="${k}">${l}</button>`).join("")}</span>
    <select data-conc="c" aria-label="Catégorie"><option value="all">Toutes les catégories</option>${cats.map(([k, v]) => `<option value="${k}"${CONC.c === k ? " selected" : ""}>${v[0]} (${cnt(k)})</option>`).join("")}</select>
    <select data-conc="s" aria-label="État"><option value="all">Tous les états</option>${Object.entries(CONC_ST).map(([k, v]) => `<option value="${k}"${CONC.s === k ? " selected" : ""}>${v[0]}</option>`).join("")}</select><span style="flex:1"></span>${sortSel("cc", [["date", "Date limite"], ["prize", "Dotation"], ["recent", "Récents"]])}</div>
    ${shown.length ? `<div class="cc-grid">${paged("cc" + CONC.c + CONC.s, shown, card, 9)}</div>` : '<div class="empty">Aucun concours ici pour le moment. L\'agent Dante en propose à chaque passage, ou ajoutez-en un avec le bouton +.</div>'}`;
  },
  veille() {
    const cs = of("competitor").filter(inProj).sort((a, b) => UI.ws === "recent" ? b.ts - a.ts : (a.data.name || "").localeCompare(b.data.name || "", "fr"));
    const cnt = k => cs.filter(c => veiType(c) === k).length, shown = cs.filter(c => VEI.g === "all" || veiType(c) === VEI.g);
    const card = c => { const d = c.data, [tl, tc] = VEI_TYPES[veiType(c)], pr = veiPrice(d.pricing), take = veiTake(d.note); return `<div class="vei-card" style="--c:var(--${tc})" data-act="ocomp" data-id="${c.id}" role="button" tabindex="0" aria-label="${esc(d.name)}, ouvrir le détail"><div class="vei-top"><b title="${esc(d.name)}">${esc(d.name)}</b><button type="button" class="ibc vei-go noprint" style="--c:var(--blue)" data-act="ocomp" data-id="${c.id}" data-tip="Voir le détail" aria-label="Voir le détail de ${esc(d.name)}">${I("eye", 16)}</button></div><div class="vei-tags"><span title="${esc(VEI_HELP[veiType(c)])}">${tg(tl, tc)}</span></div><p class="vei-take">${esc(take)}</p>${pr ? `<p class="m" style="margin:6px 0 0" title="${esc(d.pricing)}">Tarif : ${esc(pr)}</p>` : ""}<div class="vei-full">${esc(d.note || "")}${d.pricing ? "\nTarif : " + esc(d.pricing) : ""}</div></div>`; };
    return `<div class="vei-wrap">${head("eye", "blue", "Veille concurrentielle", `${cs.length} acteurs suivis.`)}
    ${cs.length ? `<p class="m noprint" style="margin:0 0 8px">${Object.entries(VEI_TYPES).filter(([k]) => cnt(k)).map(([k, v]) => `<b>${v[0]}</b> : ${VEI_HELP[k].toLowerCase()}`).join(" · ")}</p><div class="vei-bar noprint">${[["all", "Tous", "violet"], ...Object.entries(VEI_TYPES).map(([k, v]) => [k, v[0], v[1]])].filter(([k]) => k === "all" || cnt(k)).map(([k, l, c]) => `<button type="button" class="cfl${VEI.g === k ? " on" : ""}" style="--c:var(--${c})" data-act="veig" data-v="${k}">${esc(l)}<b>${k === "all" ? cs.length : cnt(k)}</b></button>`).join("")}<span style="flex:1"></span>${sortSel("ws", [["name", "Nom"], ["recent", "Mis à jour"]])}</div>
    <div class="vei-grid">${paged("vl" + VEI.g, shown, card, 9)}</div>` : '<div class="empty">Aucun concurrent suivi. Utilisez le bouton +.</div>'}</div>`;
  },
  treso() {
    const p = PREF(), td = today(), allc = of("cash").filter(inProj), all = allc.filter(c => !c.data.pending), pend = allc.filter(c => c.data.pending).sort((a, b) => String(a.data.date).localeCompare(String(b.data.date))), asc = [...all].sort((a, b) => a.data.date.localeCompare(b.data.date)), mk = td.slice(0, 7);
    const bal = cashBal(), flow = c => c.data.cat !== "Solde initial", isKind = c => /nature|services/i.test((c.data.note || "") + " " + (c.data.label || ""));
    const ml = m => new Date(m + "-15T12:00").toLocaleDateString("fr-FR", { month: "short" }).replace(".", "");
    const months = []; for (let k = 5; k >= 0; k--) { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - k); months.push(ymd(d).slice(0, 7)); }
    const inM = m => asc.filter(c => flow(c) && c.data.date.slice(0, 7) === m && c.data.amount > 0).reduce((a, c) => a + +c.data.amount, 0);
    const outM = m => -asc.filter(c => flow(c) && c.data.date.slice(0, 7) === m && c.data.amount < 0).reduce((a, c) => a + +c.data.amount, 0);
    const endBal = m => asc.filter(c => c.data.date.slice(0, 7) <= m && c.data.date <= td).reduce((a, c) => a + (+c.data.amount || 0), 0);
    const burn = [1, 2, 3].map(k => months[5 - k]).map(outM).reduce((a, b) => a + b, 0) / 3, runway = burn > 0 && bal > 0 ? Math.floor(bal / burn) : null;
    const cats = {}; asc.filter(c => flow(c) && c.data.amount < 0 && c.data.date.slice(0, 7) === mk).forEach(c => { const k = c.data.cat || "Autre"; cats[k] = (cats[k] || 0) + -c.data.amount; });
    const catKeys = Object.keys(cats).sort((a, b) => cats[b] - cats[a]).slice(0, 6), allCats = [...new Set(all.map(c => c.data.cat).filter(Boolean))].sort();
    const pendKind = pend.filter(isKind).reduce((a, c) => a + (+c.data.amount || 0), 0), pendCash = pend.reduce((a, c) => a + (+c.data.amount || 0), 0) - pendKind;
    const alerts = []; if (p.alertBal !== "" && bal < +p.alertBal) alerts.push(`Solde (${eur(bal)}) sous le seuil d'alerte de ${eur(p.alertBal)}`); if (runway !== null && runway < +p.alertMonths) alerts.push(`Autonomie de ${runway} mois, sous le minimum de ${p.alertMonths} mois`);
    const shown = all.filter(c => UI.yc === "all" || (c.data.cat || "") === UI.yc).sort((a, b) => UI.ys === "amount" ? Math.abs(b.data.amount) - Math.abs(a.data.amount) : UI.ys === "cat" ? (a.data.cat || "").localeCompare(b.data.cat || "", "fr") : UI.ys === "date-asc" ? a.data.date.localeCompare(b.data.date) : b.data.date.localeCompare(a.data.date)).slice(0, 300);
    return `${head("dollar", "mint", "Trésorerie", "Vos entrées et sorties d'argent, calculées dans le Hub.")}
    ${alerts.map(a => `<div class="alertb">${I("alert", 18)}${esc(a)}</div>`).join("")}
    <div class="tiles"><div class="tile" style="--c:var(--${bal < 0 ? "bad" : "mint"});cursor:default"><span class="ti">${I("dollar", 18)}</span><b>${eur(bal)}</b><span>sur le compte aujourd'hui</span></div>
    <div class="tile" style="--c:var(--gold);cursor:default"><span class="ti">${I("flag", 18)}</span><b>${eur(pendCash)}</b><span>à recevoir en argent${pendKind ? ", plus " + eur(pendKind) + " en services" : ""}</span></div>
    <div class="tile" style="--c:var(--coral);cursor:default"><span class="ti">${I("download", 18)}</span><b>${burn > 0 ? eur(burn) : "—"}</b><span>dépensés par mois en moyenne</span></div>
    <div class="tile" style="--c:var(--${runway !== null && runway < +p.alertMonths ? "bad" : "blue"});cursor:default"><span class="ti">${I("clock", 18)}</span><b>${runway === null ? "—" : runway >= 24 ? "plus de 2 ans" : runway + " mois"}</b><span>de trésorerie au rythme actuel</span></div></div>
    ${(() => { const pr = of("doc").filter(d => d.data.type === "procedure"); return pr.length ? pr.map(d => `<details class="pc" style="margin-bottom:16px"><summary style="cursor:pointer;font-weight:800">${I("doc", 16)} ${esc(d.data.title)}</summary><p class="post" style="white-space:pre-wrap;margin-top:10px">${esc(d.data.body || "")}</p></details>`).join("") : ""; })()}
    <div class="bar noprint"><label class="pb">${I("upload", 15)}Importer un CSV<input type="file" accept=".csv,text/csv,text/plain" data-act="cashimport" hidden></label><button class="pb" data-act="cashcsv">${I("download", 15)}Exporter</button><button class="pb" data-act="print">${I("print", 15)}Imprimer</button><span style="flex:1"></span>
    <label class="sortb">${I("tag" in ICONS ? "tag" : "sort", 15)}<select data-sort="yc" aria-label="Catégorie"><option value="all">Toutes les catégories</option>${allCats.map(c => `<option value="${esc(c)}"${UI.yc === c ? " selected" : ""}>${esc(c)}</option>`).join("")}</select></label>${sortSel("ys", [["date", "Date (récentes)"], ["date-asc", "Date (anciennes)"], ["amount", "Montant"], ["cat", "Catégorie"]])}</div>
    ${pend.length ? `<div class="pc" style="margin-bottom:16px"><h3>${I("flag", 16)}Prix gagnés, pas encore versés</h3><p class="m">Ces montants ne sont pas dans le solde du compte.</p>${pend.map(c => { const k = /nature|services/i.test((c.data.note || "") + " " + (c.data.label || "")); return `<div class="row"><span class="dot" style="--c:var(--gold)"></span><div class="t"><b>${esc(c.data.label)}</b><div class="tags">${tg(eur(c.data.amount), k ? "violet" : "mint", "dollar")}${k ? tg("en services, pas de virement", "violet") : ""}${c.data.date ? tg("gagné le " + fmtD(c.data.date), "muted", "calendar") : ""}${c.data.dest ? tg(c.data.dest, "blue", "user") : ""}${srcChip(c.data.src)}${(c.data.srcs || []).map(srcChip).join("")}</div>${c.data.note ? `<span class="m">${esc(c.data.note)}</span>` : ""}</div>${ib("edit", "edit", c.id, "Modifier")}</div>`; }).join("")}</div>` : ""}
    ${all.length ? `<div class="pc" style="margin-bottom:16px"><h3>${I("trend", 15)}Solde du compte, mois par mois</h3>${chart({ type: "line", labels: months.map(ml), values: months.map(m => Math.round(endBal(m))) })}</div>
    ${months.some(m => inM(m) || outM(m)) || catKeys.length ? `<div class="pcards" style="margin-bottom:16px;grid-template-columns:1fr">${months.some(m => inM(m) || outM(m)) ? `<div class="pc"><h3>${I("sort", 15)}Gagné et dépensé chaque mois</h3>${chart({ type: "bar", labels: months.map(ml), values: months.map(m => Math.round(inM(m) - outM(m))) })}</div>` : ""}${catKeys.length ? `<div class="pc"><h3>${I("target", 15)}Dépenses du mois</h3>${chart({ type: "donut", labels: catKeys, values: catKeys.map(k => Math.round(cats[k])) })}</div>` : ""}</div>` : ""}` : ""}
    ${shown.length ? `<div class="pc wide"><table class="pt"><thead><tr><th>Date</th><th>Libellé</th><th>Catégorie</th><th style="text-align:right">Montant</th><th></th></tr></thead><tbody>${shown.map(c => `<tr><td>${fmtD(c.data.date)}${c.data.date > td ? " " + tg("à venir", "blue") : ""}</td><td><b>${esc(c.data.label)}</b></td><td>${c.data.cat ? tg(c.data.cat, hue(c.data.cat)) : ""}</td><td style="text-align:right;font-weight:700;color:var(--${c.data.amount < 0 ? "bad" : "mint"})">${eur(c.data.amount)}</td><td style="white-space:nowrap">${ib("edit", "edit", c.id, "Modifier")}${ib("trash", "rm", c.id, "Supprimer", "no")}</td></tr>`).join("")}</tbody></table></div>` : '<div class="empty">Aucun mouvement. Ajoutez-en un avec le bouton + ou importez un CSV.</div>'}`;
  },
  agent() {
    const sel = AGENTS.some(a => a.id === UI.ag) ? UI.ag : "lia", A = agOf(sel), mine = m => (m.data.agent || "lia") === sel;
    const all = of("msg"), ms = all.filter(mine).sort((a, b) => a.ts - b.ts).slice(-(PG.chat || 12)), np = nextPass(), ag = agentCfg(), live = ag.instant !== "off" && !!(CFG.sb && SESSION) && INSTANT?.hasKey === true;
    const hh = d => d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
    const lst = AGENTS.map(a => { const l = all.filter(m => (m.data.agent || "lia") === a.id).sort((x, y) => y.ts - x.ts), last = l[0], pd = l.filter(m => m.data.role === "user" && m.data.status === "pending").length, un = a.id === sel ? 0 : unreadOf(a.id), pv2 = last ? String((last.data.files && last.data.files.length ? (last.data.shown || "Fichiers envoyés") : last.data.text) || "").replace(/\*\*/g, "").slice(0, 58) : a.role, tm = last ? (new Date(last.ts).toDateString() === new Date().toDateString() ? hh(new Date(last.ts)) : new Date(last.ts).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" })) : ""; return { ts: last ? last.ts : 0, h: `<button class="agi${a.id === sel ? " on" : ""}" data-act="agsel" data-v="${a.id}" style="--c:var(--${a.c})">${faceSvg(a.id, 44)}<span class="agn"><b>${a.name}<small>${tm}</small></b><span class="m ${un ? "unr" : ""}">${last && last.data.role === "user" ? "Vous : " : ""}${esc(pv2)}</span></span>${un ? `<span class="n" style="--c:var(--coral)">${un}</span>` : pd ? `<span class="n" style="--c:var(--gold)">${pd}</span>` : ""}</button>` }; }).sort((x, y) => y.ts - x.ts).map(x => x.h).join("");
    const dl = of("task").filter(x => x.data.delegated).sort((x, y) => y.ts - x.ts).slice(0, 12);
    return `
    ${INSTANT_ERR && INSTANT_ERR !== "no_api_key" ? `<div class="alertb">${I("alert", 18)}Réponse instantanée indisponible : ${esc(INSTANT_ERR)}. Votre message reste pris en charge au prochain passage.</div>` : ""}
    <div class="agw"><div class="agl noprint" role="tablist">${lst}</div>
    <div class="agt pc" style="--ac:var(--${A.c})"><div class="agh">${faceSvg(sel, 46)}<div style="flex:1"><b>${A.name}</b><span class="m"><i class="onl${live ? " on" : ""}"></i>${A.role} · ${live ? "répond tout de suite" : "répond vers " + hh(np.at)}</span></div><span class="noprint" style="display:inline-flex;gap:6px">${ib("upload", "agphoto", sel, "Choisir une photo pour " + A.name)}${agPhoto(sel) ? ib("trash", "agphotodel", sel, "Retirer la photo", "no") : ""}</span></div>
    ${all.filter(mine).length > (PG.chat || 12) ? `<div class="more noprint"><button class="pb sm" data-act="more" data-k="chat" data-step="12">Messages précédents</button></div>` : ""}<div class="chat" id="chat">${ms.length ? ms.map((m, ix) => { const dk = new Date(m.ts).toDateString(), pk = ix ? new Date(ms[ix - 1].ts).toDateString() : "", sep = dk !== pk ? `<div class="dsep"><span>${new Date(m.ts).toDateString() === new Date().toDateString() ? "Aujourd'hui" : new Date(m.ts).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}</span></div>` : ""; return sep + `<div class="msg ${m.data.role}">${m.data.role === "agent" ? faceSvg(sel, 30) : ""}<div class="bub ${m.data.role}${bubKind(m)}">${bubLabel(m)}${esc(bubText(m))}${decRow(m)}${(m.data.files || []).length ? `<div class="chls">${m.data.files.map(f => `<span class="chl" data-act="aropen" data-id="${f.id}" title="Ouvrir" style="cursor:pointer">${I("doc", 13)}${esc(f.name)}</span>`).join("")}</div>` : ""}${m.data.role === "agent" ? chatLinks(m) : ""}${m.data.proposal ? propCard(m) : ""}<small>${new Date(m.ts).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}${m.data.status === "pending" ? ` · réponse vers ${hh(np.at)}` : ""}</small></div></div>`; }).join("") + (TYPING ? `<div class="msg agent">${faceSvg(sel, 30)}<div class="bub agent"><i class="typing"><b></b><b></b><b></b></i></div></div>` : "") : `<div class="empty">Dites bonjour à ${A.name}, ou choisissez une idée ci-dessous.</div>`}</div>
    <div class="bar noprint agq">${A.q.map(q => `<button class="pb sm" data-act="quick" data-v="${esc(q)}">${esc(q)}</button>`).join("")}<button class="pb sm" data-act="fab" data-k="notes" title="Entrer vos notes de réunion : l'agent les met en ordre et met à jour fiches et tâches">Notes de réunion</button><button class="pb sm" data-act="fab" data-k="recap" title="Résumer une visio et préparer le mail de récap">Résumer une visio</button></div>
    ${ATT.length ? `<div class="chls noprint" style="margin-top:8px">${ATT.map((f, k) => `<button type="button" class="chl" data-act="attdel" data-id="${k}" title="Retirer ce fichier">${I("doc", 13)}${esc(f.name)}<b>×</b></button>`).join("")}</div>` : ""}<form class="bar noprint" data-form="msg" style="margin:8px 0 0">${ib("clip", "attadd", "x", "Joindre un fichier")}<textarea name="text" rows="1" class="msgin" placeholder="Écrire à ${A.name}…"${ATT.length ? "" : " required"}></textarea><button class="pb pri">${I("send", 15)}Envoyer</button></form></div></div>
    ${dl.length ? `<details class="noprint" style="margin-top:14px"><summary class="m" style="cursor:pointer">Tâches confiées aux agents (${dl.length})</summary>${dl.map(x => `<div class="row trow" data-act="otask" data-id="${x.id}" style="cursor:pointer"><div class="t"><b>${esc(x.data.title)}</b><div class="tags">${tg(AST[x.data.agentStatus || "queued"][0], AST[x.data.agentStatus || "queued"][1], "send")}</div></div></div>`).join("")}</details>` : ""}`;
  },

  set(sub) {
    sub = sub || "compte"; const p = PREF(), ag = agentCfg(), n = k => of(k).filter(x => x.kind !== "doc" || x.data.type !== "reglages-agent").length;
    const row = (l, h, c, cls = "") => `<div class="srow ${cls}"><div><b>${l}</b>${h ? `<span class="hint">${h}</span>` : ""}</div><div class="sc">${c}</div></div>`;
    const seg = (k, opts, cur, act = "setp") => `<div class="segc">${opts.map(([v, l]) => `<button type="button" data-act="${act}" data-k="${k}" data-v="${v}" aria-pressed="${String(cur) === String(v)}">${l}</button>`).join("")}</div>`;
    const sw = (a, on, dis = "") => `<label class="sw"><input type="checkbox" ${a}${on ? " checked" : ""}${dis}><i></i></label>`;
    const card = (id, ic, c, t, d, body) => id !== "s-" + sub ? "" : `<section class="scard" id="${id}"><header><i style="--c:var(--${c})">${I(ic, 19)}</i><div><h3>${t}</h3><p>${d}</p></div></header>${body}</section>`;
    const on = !!SESSION;
    return `${head("sliders", "violet", "Réglages", "Personnalisez l'espace Pro, l'agent et vos alertes.")}
    <div style="max-width:1500px"><div>
    ${card("s-compte", "db", "violet", "Compte et synchronisation", "Partagez vos données avec l'agent via Supabase.", `
      ${row("État", esc(syncMsg || (on ? "Connecté à la base" : "Mode local : les données restent sur cet appareil")), `<span class="stat ${on ? "on" : "off"}">${I(on ? "check" : "lock", 13)}${on ? "Connecté" : "Non connecté"}</span>`)}
      ${CFG.sb?.url ? `<details class="srow col noprint"><summary class="m" style="cursor:pointer">Se reconnecter ou changer de compte</summary><form data-form="sb" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;width:100%;margin-top:10px"><input type="hidden" name="url" value="${esc(CFG.sb.url)}"><input type="hidden" name="anon" value="${esc(CFG.sb.anon || "")}"><input name="email" type="email" placeholder="E-mail du compte" autocomplete="off"><input name="pass" type="password" placeholder="Mot de passe" autocomplete="off"><button class="pb pri" style="justify-content:center">${I("refresh", 15)}Se connecter et synchroniser</button></form></details>` : `<form data-form="sb" class="srow col"><div><b>Connexion</b><span class="hint">L'adresse et la clé publique restent sur cet appareil. Le mot de passe n'est jamais enregistré.</span></div><div class="sc" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));width:100%;gap:10px"><input name="url" placeholder="https://xxxx.supabase.co"><input name="anon" placeholder="Clé publique (anon / publishable)"><input name="email" type="email" placeholder="E-mail du compte"><input name="pass" type="password" placeholder="Mot de passe"><button class="pb pri" style="justify-content:center">${I("refresh", 15)}Se connecter et synchroniser</button></div></form>`}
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
    ${card("s-gmail", "mail", "blue", "Brouillons Gmail", "Envoi instantané vers vos brouillons, signature et logo.", `
      ${row("Adresse Gmail du Hub", "Le compte Gmail où arrivent les brouillons. Elle reste dans votre base, jamais dans le code.", `<input type="email" data-ag="account" value="${esc(ag.account || "")}" placeholder="vous@gmail.com" style="width:min(300px,100%)">`)}
      ${row("Mon agenda (lien iCal)", "Lien public ou secret de votre agenda (Apple, Google, Outlook), qui finit par .ics. Le Hub l'affiche dans le calendrier et l'agent le relit chaque heure. Il reste dans votre base, jamais dans le code." + (ICS_ERR ? " Lecture directe impossible depuis le navigateur : l'agent prendra le relais." : ICS_EVENTS.length ? " " + ICS_EVENTS.length + " événements lus." : ""), `<input type="url" data-ag="icsUrl" value="${esc(ag.icsUrl || "")}" placeholder="https://… .ics" style="width:min(340px,100%)">`)}
      ${row("Lien LinkedIn", "Votre profil ou la page CareWay. Il s'ajoute à la signature des brouillons et au menu.", `<input type="url" data-ag="linkedin" value="${esc(ag.linkedin || "")}" placeholder="https://www.linkedin.com/…" style="width:min(340px,100%)">`)}
      ${row("Pont Gmail : adresse", "Brouillons Gmail instantanés. Collez ici l'adresse du pont Google. Elle reste dans ce navigateur.", `<input type="url" data-set="bridgeUrl" value="${esc(p.bridgeUrl)}" placeholder="https://script.google.com/macros/s/…/exec" style="width:min(340px,100%)">`)}
      ${row("Pont Gmail : mot de passe", "Le même que dans le script. Il reste dans ce navigateur.", `<input type="password" data-set="bridgeKey" value="${esc(p.bridgeKey)}" autocomplete="off" style="width:min(240px,100%)">`)}
      ${row("Logo CareWay dans la signature", "Ajoute le logo en bas des brouillons créés par le pont Gmail (version du script à jour requise).", sw('data-set="sigLogo"', p.sigLogo !== false))}
      ${row("Signature des mails", "Ajoutée en bas de chaque brouillon.", `<textarea data-ag="signature" placeholder="Romane Cano, fondatrice de CareWay">${esc(ag.signature)}</textarea>`, "col")}`)}
    ${card("s-agent", "bolt", "gold", "Agent", "Rapidité de réponse, ton et validation.", `
      ${row("Notifications", "Un message à l'écran et une notification du navigateur quand un agent vous répond (le Hub doit rester ouvert dans un onglet).", `<span class="stat ${("Notification" in window) && Notification.permission === "granted" ? "on" : "off"}">${!("Notification" in window) ? "indisponible" : Notification.permission === "granted" ? "activées" : Notification.permission === "denied" ? "bloquées" : "désactivées"}</span><button class="pb" data-act="notifon">${I("bolt", 15)}Activer</button>`)}
      ${row("Réponse instantanée", "L'agent répond à la seconde dans le Hub (clé API Anthropic requise, voir la page Agent).", sw('data-ag="instant"', ag.instant !== "off") + `<button class="pb" data-act="pingagent">${I("refresh", 15)}Tester</button><span class="stat ${INSTANT?.hasKey ? "on" : "off"}">${INSTANT?.hasKey ? "Clé détectée" : "Clé absente"}</span>`)}
      ${row("Modèle de l'agent instantané", "Sonnet : meilleure rédaction. Haiku : plus rapide et moins cher.", seg("model", [["claude-sonnet-5-5", "Sonnet"], ["claude-haiku-5-5", "Haiku"]], ag.model, "agp"))}
      ${row("Ton des messages", "", seg("tone", [["vous", "Vouvoiement"], ["tu", "Tutoiement"]], ag.tone, "agp"))}
      ${row("Validation avant envoi", "Toujours obligatoire : un mail ne part qu'après votre validation dans le Hub. L'agent l'envoie ensuite seul.", sw("disabled", true, " checked disabled"))}
      ${row("Minute de passage de l'agent", "Celle de la routine dans claude.ai (Routines). Sert à afficher le prochain passage.", `<input type="number" min="0" max="59" data-ag="passMin" value="${esc(ag.passMin)}" style="width:90px">`)}`)}
    ${card("s-prospect", "target", "coral", "Prospection", "Ce que l'agent prépare à chaque passage.", `
      ${row("Mails préparés par passage", "Plafond pour garder une boîte maîtrisable.", seg("maxMails", [["10", "10"], ["20", "20"], ["30", "30"], ["50", "50"]], ag.maxMails, "agp"))}
      ${row("Segments prioritaires", "Les cibles que l'agent travaille en premier.", `<div class="chips">${SEGS.map(sg => `<label><input type="checkbox" data-agseg="${esc(sg)}"${ag.segments.includes(sg) ? " checked" : ""}>${esc(sg)}</label>`).join("")}</div>`, "col")}
      ${row("Mention de désinscription", "Recommandée en prospection professionnelle.", `<textarea data-ag="optout">${esc(ag.optout)}</textarea>`, "col")}
      ${row("Organisations à ne pas contacter", "Une par ligne : l'agent les exclura de la prospection.", `<textarea data-ag="avoid" placeholder="Nom d'organisation ou domaine">${esc(ag.avoid)}</textarea>`, "col")}`)}
    ${card("s-treso", "dollar", "mint", "Trésorerie", "Seuils qui déclenchent une alerte rouge.", `
      ${row("Seuil d'alerte du solde", "Alerte si le solde passe sous ce montant.", `<input type="number" data-set="alertBal" value="${esc(p.alertBal)}" placeholder="ex. 500" style="width:120px"> €`)}
      ${row("Autonomie minimale", "Alerte si l'autonomie estimée est plus courte.", `<input type="number" min="0" data-set="alertMonths" value="${esc(p.alertMonths)}" style="width:90px"> mois`)}`)}
    ${card("s-data", "download", "blue", "Données", "Exports, import et nettoyage.", `
      <div class="tiles" style="margin:14px 0 4px;grid-column:1/-1;display:grid;grid-template-columns:repeat(4,1fr);gap:12px">${[["task", "Tâches", "checkc", "violet"], ["event", "Rendez-vous", "calendar", "blue"], ["deadline", "Échéances", "flag", "coral"], ["contact", "Interlocuteurs", "users", "mint"], ["mail", "Mails", "mail", "gold"], ["competitor", "Concurrents", "eye", "blue"], ["cash", "Mouvements", "dollar", "mint"], ["doc", "Documents", "doc", "muted"]].map(([k, l, ic, c]) => `<div class="tile" style="--c:var(--${c});cursor:default"><span class="ti">${I(ic, 16)}</span><b>${n(k)}</b><span>${l}</span></div>`).join("")}</div>
      ${row("Sauvegarde", "Toutes vos données en un fichier.", `<button class="pb" data-act="export">${I("download", 15)}Exporter (JSON)</button><label class="pb">${I("upload", 15)}Importer<input type="file" accept="application/json" data-act="import" hidden></label>`)}
      ${row("Vider cet appareil", "Efface les données locales. Si la synchronisation est active, elles reviendront depuis la base.", `<button class="pb no" data-act="wipe">${I("trash", 15)}Vider</button>`)}`)}
    </div></div>`;
  },
};

function ctList() {
  const q = nrm(CT.q), all = of("contact").filter(inProj).filter(c => (CT.g === "all" || ctGroup(c) === CT.g) && (!q || nrm([c.data.name, c.data.org, c.data.role, c.data.notes].join(" ")).includes(q)));
  const byName = (a, b) => (a.data.name || "").localeCompare(b.data.name || "", "fr");
  const cmp = UI.cs === "org" ? (a, b) => (a.data.org || "").localeCompare(b.data.org || "", "fr") || byName(a, b) : UI.cs === "group" ? (a, b) => ctGroup(a).localeCompare(ctGroup(b)) || byName(a, b) : UI.cs === "recent" ? (a, b) => b.ts - a.ts : byName;
  const row = c => { const d = c.data, g = ctGroup(c), col = CT_COL[g], nt = d.nextAction ? tg(d.nextActionDate ? fmtD(d.nextActionDate) + " · " + rel(d.nextActionDate) : "à planifier", d.nextActionDate ? urg(d.nextActionDate) : "violet", "flag") : "";
    return `<div class="ctr" data-act="fiche" data-id="${c.id}" tabindex="0" role="button" aria-label="Ouvrir la fiche de ${esc(d.name)}"><span class="av2" style="--c:var(--${col})">${esc(initials(d.name))}</span><span class="nm">${esc(fullName(d))}<span class="m">${esc(d.role || "")}</span></span><span class="m org">${esc(d.org || "")}</span><span class="tg-col">${tg(CT_GROUPS[g], col)}</span><span class="tg-col">${nt}</span><span class="ra">${d.email ? `<a class="ib" data-noact href="mailto:${esc(d.email)}" title="Écrire" aria-label="Écrire">${I("mail", 16)}</a>` : "<span class=\"ib0\"></span>"}${d.phone ? `<a class="ib" data-noact href="tel:${esc(d.phone)}" title="Appeler" aria-label="Appeler">${I("link", 16)}</a>` : "<span class=\"ib0\"></span>"}${ib("edit", "edit", c.id, "Modifier")}</span></div>`; };
  if (!all.length) return '<div class="empty">Aucun interlocuteur trouvé.</div>';
  if (CT.g !== "all" || q || UI.cs !== "name") return paged("ct", all.sort(cmp), row, 12);
  return Object.keys(CT_GROUPS).map(g => { const l = all.filter(c => ctGroup(c) === g).sort(byName); return l.length ? `<div class="gh">${esc(CT_GROUPS[g])} (${l.length})</div>` + paged("ct" + g, l, row, 6) : ""; }).join("");
}

// ---------- menu, rendu ----------
const pendingMsgs = () => of("msg").filter(m => m.data.role === "user" && m.data.status === "pending").length;

const MOD = { g: "all", id: null };
const MOD_PROF = { decideur: ["Décideur hospitalier", "violet"], cadre: ["Cadre de santé", "sky"], institution: ["Institution", "blue"], editeur: ["Industriel ou éditeur", "gold"], pair: ["Accompagnant ou pair", "mint"], transporteur: ["Transporteur", "coral"], autre: ["Autre", "muted"] };
const modProf = t => { const s = ((t.data.audience || "") + " " + (t.data.title || "")).toLowerCase(); return /transporteur/.test(s) ? "transporteur" : /éditeur|industriel/.test(s) ? "editeur" : /accompagnateur|accompagnant|\bpair\b/.test(s) ? "pair" : /institution/.test(s) ? "institution" : /cadre de santé/.test(s) ? "cadre" : /décideur|dsi|direction de l'innovation/.test(s) ? "decideur" : "autre"; };
const modWords = b => String(b || "").split(/\n\s*\n/).slice(0, -1).join(" ").split(/\s+/).filter(Boolean).length;
const IPARA_AREAS = [["commercial", "Commercial", "gold", "Prospection, relances, échanges avec les établissements"], ["finance", "Finance", "mint", "Trésorerie, factures, prix, aides"], ["rh", "RH", "coral", "Profils, missions, contrats"], ["juridique", "Juridique", "blue", "Statuts, conventions, conformité"], ["communication", "Communication", "violet", "LinkedIn, supports, image"], ["strategie", "Stratégie", "ext", "Business model, plan, marché"], ["admin", "Administration", "muted", "Organismes, démarches, justificatifs"], ["securite", "Sécurité", "coral", "Accès, données, sauvegardes"]];
function openCapture() {
  const w = document.createElement("div"); w.className = "pmodal";
  w.innerHTML = `<div class="fiche" style="max-width:520px" role="dialog" aria-label="Capturer"><header><span class="av2 big">${I("plus", 22)}</span><div class="fh"><h3>Capturer dans l'Inbox</h3></div></header><form style="padding:6px 18px 4px;display:grid;gap:10px"><textarea name="t" rows="3" placeholder="Idée, tâche, note…" required></textarea></form><div class="bar noprint" style="padding:6px 18px 16px"><button class="pb pri" data-f="ok">${I("check", 15)}Capturer</button><button class="pb" data-f="x">Annuler</button></div></div>`;
  document.body.appendChild(w); w.querySelector("textarea").focus();
  w.addEventListener("click", e => { const f = e.target.closest("[data-f]")?.dataset.f; if (e.target === w || f === "x") return w.remove(); if (f !== "ok") return; const v = w.querySelector("textarea").value.trim(); if (!v) return; put("task", { title: v.split("\n")[0].slice(0, 140), notes: v.includes("\n") ? v : "", from: "me", memo: true, project: curProj() }); w.remove(); toast("Capturé dans l'Inbox"); render(true); });
}
function openProj(id) {
  const t = id && items.find(i => i.id === id), d = t ? t.data : { type: "projet", status: "actif" };
  const w = document.createElement("div"); w.className = "pmodal";
  w.innerHTML = `<div class="fiche" style="max-width:560px" role="dialog" aria-label="Projet"><header><span class="av2 big">${I("target", 22)}</span><div class="fh"><h3>${t ? "Modifier le projet" : "Nouveau projet"}</h3></div></header><form class="cf" style="padding:6px 18px 4px;display:grid;gap:10px"><input name="title" placeholder="Nom du projet" value="${esc(d.title || "")}" required><textarea name="goal" rows="2" placeholder="But du projet (ce qui le termine)">${esc(d.goal || "")}</textarea><div style="display:grid;grid-template-columns:1fr 1fr;gap:10px"><input name="deadline" type="date" value="${esc(d.deadline || "")}" aria-label="Fin prévue"><select name="area"><option value="">Aire…</option>${IPARA_AREAS.map(a => `<option value="${a[0]}"${d.area === a[0] ? " selected" : ""}>${a[1]}</option>`).join("")}</select></div><select name="status">${["actif", "en pause", "terminé"].map(x => `<option${(d.status || "actif") === x ? " selected" : ""}>${x}</option>`).join("")}</select></form><div class="bar noprint" style="padding:6px 18px 16px"><button class="pb pri" data-f="save">${I("check", 15)}Enregistrer</button><button class="pb" data-f="x">Annuler</button>${t ? `<button class="pb no" data-f="del">${I("trash", 15)}Supprimer</button>` : ""}</div></div>`;
  document.body.appendChild(w);
  w.addEventListener("click", e => { const f = e.target.closest("[data-f]")?.dataset.f; if (e.target === w || f === "x") return w.remove(); if (!f) return; if (f === "del") { del(id); w.remove(); render(true); return; } const fm = w.querySelector("form"), g = n => fm.querySelector(`[name="${n}"]`).value.trim(); if (!g("title")) { toast("Donnez un nom au projet"); return; } put("doc", { type: "projet", title: g("title"), goal: g("goal"), deadline: g("deadline"), area: g("area"), status: g("status"), project: curProj() }, id || undefined); w.remove(); render(true); });
}
const ARM = { f: "", q: "" };
const ARM_TREE = [["Administratif et juridique", ["Statuts et confidentialité", "Conventions"]], ["Finance", ["Factures", "Justificatifs Pépite", "Procédures"]], ["Commercial", ["Fiches de visio", "Comptes rendus", "Modèles de mails", "Prospection"]], ["Partenaires et institutions", ["CPAM", "ARS", "Technopole", "Université"]], ["Stratégie", []], ["Communication", ["Supports", "LinkedIn"]], ["RH", []], ["Concours et financements", []], ["Veille et réglementaire", []], ["Fichiers reçus", []]];
const armFolderOf = i => { const d = i.data, t = d.type; if (t === "fichier" || t === "fiche") return d.folder || (t === "fiche" ? "Commercial/Fiches de visio" : "Fichiers reçus"); if (t === "modele-mail" || t === "guide-mail") return "Commercial/Modèles de mails"; if (t === "deck") return "Communication/Supports"; if (t === "post") return "Communication/LinkedIn"; if (t === "procedure") return "Finance/Procédures"; if (t === "decision") return "Mémoire/Décisions"; if (t === "concours") return "Concours et financements"; if (/^rh-/.test(t || "")) return "RH"; if (t === "agent-file") return "Fichiers reçus"; if (t === "revue-securite") return "Administratif et juridique"; return ""; };
const ARM_KINDS = { fichier: ["Fichier", "doc"], fiche: ["Fiche", "brief"], "modele-mail": ["Modèle de mail", "mail"], "guide-mail": ["Guide de mail", "mail"], deck: ["Support", "doc"], post: ["Publication", "chat"], procedure: ["Procédure", "doc"], concours: ["Concours", "flag"], decision: ["Décision", "flag"], "agent-file": ["Fichier", "doc"] };
const bytes = n => n > 1e6 ? (n / 1e6).toFixed(1).replace(".", ",") + " Mo" : Math.max(1, Math.round(n / 1e3)) + " Ko";
function armOpenRaw(id) {
  const i = items.find(x => x.id === id); if (!i) return; const d = i.data, t = d.type;
  if (t === "fichier" || t === "agent-file") { if (!d.b64) { toast("Fichier vide"); return; } const bin = atob(d.b64), u8 = Uint8Array.from(bin, c => c.charCodeAt(0)), url = URL.createObjectURL(new Blob([u8], { type: d.mime || "application/octet-stream" })); if (/^(application\/pdf|image\/)/.test(d.mime || "")) window.open(url, "_blank", "noopener"); else { const a = document.createElement("a"); a.href = url; a.download = d.name || "fichier"; a.click(); } setTimeout(() => URL.revokeObjectURL(url), 60000); return; }
  if (t === "fiche") { openFicheDoc(id); return; }
  if (t === "post") { openPost(id); return; } if (t === "concours") { openConc(id); return; }
  if (t === "modele-mail" || t === "guide-mail") goSec("models"); else if (t === "deck") goSec("sup:decks"); else if (t === "procedure") goSec("treso"); else if (/^rh-/.test(t || "")) goSec("rh:profils"); render(true);
}

// ---------- fichiers réels : docx, aperçu, téléchargement ----------
const crcT = (() => { const r = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; r[n] = c >>> 0; } return r; })();
const crc32 = u => { let c = -1; for (let i = 0; i < u.length; i++) c = crcT[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
function zipStore(files) {
  const enc = new TextEncoder(), parts = [], cen = []; let off = 0;
  files.forEach(f => {
    const nm = enc.encode(f.name), data = f.data, crc = crc32(data);
    const lh = new DataView(new ArrayBuffer(30)); lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true); lh.setUint16(10, 0, true); lh.setUint16(12, 0x21, true); lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, nm.length, true); lh.setUint16(28, 0, true);
    parts.push(new Uint8Array(lh.buffer), nm, data);
    const ch = new DataView(new ArrayBuffer(46)); ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(14, 0x21, true); ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, nm.length, true); ch.setUint32(42, off, true);
    cen.push(new Uint8Array(ch.buffer), nm);
    off += 30 + nm.length + data.length;
  });
  const cs = cen.reduce((a, b) => a + b.length, 0), end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, cs, true); end.setUint32(16, off, true);
  return new Blob([...parts, ...cen, new Uint8Array(end.buffer)], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
}
const plain = s => String(s == null ? "" : s).replace(/\*\*(.+?)\*\*/g, "$1").replace(/\s+\n/g, "\n").trim();
// contenu lisible d'un document du Hub, quel que soit son type
function docBlocks(x) {
  const d = x.data, B = [], P = (t, k = "p") => { const s = plain(t); if (s) B.push({ k, t: s }); };
  const LBL = { subject: "Objet", body: "Texte", text: "Texte", org: "Organisme", deadline: "Date limite", prize: "Dotation", url: "Lien", why: "Pourquoi", role: "Fonction", statut: "Statut", status: "Statut", tarif: "Tarif", dispo: "Disponibilité", skills: "Compétences", notes: "Notes", missions: "Missions", profil: "Profil", contrat: "Contrat", budget: "Budget", start: "Début", end: "Fin", email: "E-mail", phone: "Téléphone", livrables: "Livrables", montant: "Montant", audience: "Public", tone: "Ton", goal: "But", area: "Domaine", content: "Contenu", note: "Note" };
  P(d.title || d.name || "Document", "h1"); if (d.sub) P(d.sub, "sub"); if (d.summary) P(d.summary, "call");
  if (Array.isArray(d.sections)) d.sections.forEach(s => { P(s.h, "h2"); P(s.p); P(s.callout, "call"); if (s.table) B.push({ k: "tbl", rows: [s.table.head, ...s.table.rows] }); (s.items || []).forEach(i => P(i, "li")); P(s.note, "sub"); });
  if ((d.checks || []).length) { P("À vérifier", "h2"); d.checks.forEach(c => P("☐ " + c, "li")); }
  if (Array.isArray(d.slides)) d.slides.forEach((s, n) => { P("Diapositive " + (n + 1) + (s.title ? " : " + s.title : ""), "h2"); P(s.sub); P(s.text); (s.items || []).forEach(i => P([i.h, i.t, i.v].filter(Boolean).join(" : "), "li")); });
  if (!d.sections && !d.slides) Object.keys(LBL).forEach(k => { if (typeof d[k] === "string" && d[k] && k !== "title") { if (d[k].length > 90 || /\n/.test(d[k])) { P(LBL[k], "h2"); P(d[k]); } else P(LBL[k] + " : " + d[k]); } });
  if ((d.sources || []).length) { P("Sources", "h2"); d.sources.forEach(u => P(typeof u === "string" ? u : (u.label || "") + (u.url ? " " + u.url : ""), "li")); }
  return B;
}
const xe = s => String(s).replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
function docxBlob(x) {
  const run = (t, o = {}) => `<w:r><w:rPr>${o.b ? "<w:b/>" : ""}${o.i ? "<w:i/>" : ""}${o.c ? `<w:color w:val="${o.c}"/>` : ""}${o.sz ? `<w:sz w:val="${o.sz}"/>` : ""}</w:rPr><w:t xml:space="preserve">${xe(t)}</w:t></w:r>`;
  const para = (t, o = {}, ppr = "") => t.split("\n").map(l => `<w:p><w:pPr>${ppr}</w:pPr>${run(l, o)}</w:p>`).join("");
  const body = docBlocks(x).map(b => b.k === "h1" ? para(b.t, { b: 1, sz: 36 }, '<w:spacing w:after="120"/>') : b.k === "h2" ? para(b.t, { b: 1, sz: 26, c: "5B4B9A" }, '<w:spacing w:before="240" w:after="80"/>') : b.k === "sub" ? para(b.t, { i: 1, c: "666666" }) : b.k === "call" ? para(b.t, { b: 1 }, '<w:pBdr><w:left w:val="single" w:sz="18" w:space="6" w:color="5B4B9A"/></w:pBdr><w:ind w:left="200"/>') : b.k === "li" ? para("• " + b.t, {}, '<w:ind w:left="360" w:hanging="220"/>') : b.k === "tbl" ? `<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/><w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"].map(s => `<w:${s} w:val="single" w:sz="4" w:color="999999"/>`).join("")}</w:tblBorders></w:tblPr>${b.rows.map((r, ri) => `<w:tr>${r.map(c => `<w:tc><w:tcPr><w:tcW w:w="0" w:type="auto"/></w:tcPr>${para(String(c), ri === 0 ? { b: 1 } : {})}</w:tc>`).join("")}</w:tr>`).join("")}</w:tbl>${para("")}` : para(b.t)).join("");
  const enc = new TextEncoder(), f = (name, s) => ({ name, data: enc.encode(s) });
  return zipStore([
    f("[Content_Types].xml", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'),
    f("_rels/.rels", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'),
    f("word/document.xml", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' + body + '<w:sectPr><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/></w:sectPr></w:body></w:document>')]);
}
const fileOf = x => { const d = x.data; if (!d.b64) return null; const bin = atob(d.b64); return new Blob([Uint8Array.from(bin, c => c.charCodeAt(0))], { type: d.mime || "application/octet-stream" }); };
const safeName = s => String(s || "document").replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 90) || "document";
function saveBlob(blob, name) { const url = URL.createObjectURL(blob), a = document.createElement("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000); }
function armDownload(id) {
  const x = items.find(i => i.id === id); if (!x) return; const d = x.data;
  if (d.type === "fichier" || d.type === "agent-file") { const b = fileOf(x); if (!b) { toast("Fichier vide"); return; } saveBlob(b, d.name || "fichier"); return; }
  saveBlob(docxBlob(x), safeName(d.title || d.name) + ".docx"); toast("Document Word téléchargé");
}
const extOf = n => (String(n).match(/\.([A-Za-z0-9]+)$/) || [, ""])[1].toLowerCase();
const MIME_BY_EXT = { pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", txt: "text/plain", md: "text/plain", csv: "text/csv", json: "application/json", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation", doc: "application/msword", xls: "application/vnd.ms-excel" };
function fdMk(id, txt) {
  const x = items.find(i => i.id === id); if (!x) return null; const d = x.data;
  const t = put("task", { title: txt.length > 80 ? txt.slice(0, 77) + "…" : txt, notes: "Issu de la fiche « " + (d.title || "") + " »." + (txt.length > 80 ? "\n\n" + txt : ""), docIds: [id], from: "fiche", prio: "normal", done: false, project: curProj() });
  const f = items.find(i => i.id === id); put("doc", { tasks: { ...(f.data.tasks || {}), [txt]: t.id }, citedIn: [...new Set([...(f.data.citedIn || []), t.id])] }, id);
  return t;
}
function fdAct(fd, b, id, close) {
  const x = items.find(i => i.id === id); if (!x) return; const d = x.data, w = b.closest(".pmodal"), sc = w?.querySelector(".pvbox")?.scrollTop || 0;
  const again = () => { close(); render(true); armOpen(id, sc); };
  if (fd === "otask") { close(); openTask(b.dataset.id); return; }
  if (fd === "toc") { const t = w.querySelector("#fds-" + b.dataset.i); if (t) { t.open = true; t.scrollIntoView({ behavior: "smooth", block: "start" }); } return; }
  if (fd === "all") { const bx = [...w.querySelectorAll("[data-fdsel]")], on = bx.some(c => !c.checked); bx.forEach(c => c.checked = on); return; }
  if (fd === "val") { put("doc", { validated: d.validated ? null : { at: new Date().toISOString() } }, id); toast(d.validated ? "Validation retirée" : "Informations validées"); again(); return; }
  if (fd === "cite") {
    const src = (d.sources || [])[0], dt = d.validated ? new Date(d.validated.at).toLocaleDateString("fr-FR") : "";
    const txt = "Source : " + (d.title || "fiche") + (/fiche de lecture/i.test(d.title || "") ? ", fiche CareWay validée le " : ", fiche de lecture CareWay validée le ") + dt + (src ? ", d'après " + (src.label || "") + (src.url ? " (" + src.url + ")" : "") : "") + ".";
    (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => toast("Citation copiée"), () => toast(txt)); return;
  }
  if (fd === "mk" || fd === "dg") {
    const txt = b.dataset.txt || ""; if (!txt) return; const t = fdMk(id, txt); if (!t) return;
    if (fd === "dg") { delegateTask(t.id, true); toast("Confiée à l'agent"); } else toast("Tâche créée");
    again(); return;
  }
  if (fd === "mkSel" || fd === "dgSel") {
    const txts = [...w.querySelectorAll("[data-fdsel]:checked")].map(c => c.value); if (!txts.length) { toast("Cochez d'abord les actions"); return; }
    txts.forEach(txt => { const t = fdMk(id, txt); if (t && fd === "dgSel") delegateTask(t.id, true); });
    toast(txts.length + (fd === "dgSel" ? " tâches confiées à l'agent" : " tâches créées")); again();
  }
}
// aperçu avant ouverture
function armOpen(id, sc) {
  const x = items.find(i => i.id === id); if (!x) return; const d = x.data, isFile = d.type === "fichier" || d.type === "agent-file";
  const nm = d.name || d.title || "Document", ext = extOf(nm), mime = (d.mime || MIME_BY_EXT[ext] || "").toLowerCase();
  let view = "", url = "";
  if (isFile) {
    const b = fileOf(x);
    if (!b) view = `<div class="empty">Ce fichier est vide.</div>`;
    else if (mime === "application/pdf") { url = URL.createObjectURL(b); view = `<iframe class="pvf" src="${url}" title="Aperçu"></iframe>`; }
    else if (/^image\//.test(mime)) { url = URL.createObjectURL(b); view = `<div class="pvi"><img src="${url}" alt="${esc(nm)}"></div>`; }
    else if (mime.startsWith("text/") || ["txt", "md", "csv", "json"].includes(ext)) { let s = ""; try { s = new TextDecoder().decode(Uint8Array.from(atob(d.b64), c => c.charCodeAt(0))); } catch { s = "(illisible)"; } view = `<pre class="pvt">${esc(s.slice(0, 30000))}${s.length > 30000 ? "\n…" : ""}</pre>`; }
    else view = `<div class="empty"><b>${esc(ext ? ext.toUpperCase() : "Fichier")}</b><br>Pas d'aperçu pour ce format. Téléchargez-le pour l'ouvrir dans son application (Word, Excel…).</div>`;
  } else if (d.type === "fiche") view = ficheArticle(x, true);
  else {
    view = `<div class="pvd">${docBlocks(x).map(b => b.k === "h1" ? "" : b.k === "h2" ? `<h4>${esc(b.t)}</h4>` : b.k === "sub" ? `<p class="m">${esc(b.t)}</p>` : b.k === "call" ? `<p class="pvc">${esc(b.t)}</p>` : b.k === "li" ? `<p class="pvl">• ${esc(b.t)}</p>` : b.k === "tbl" ? `<table class="fd-t">${b.rows.map((r, ri) => `<tr>${r.map(c => ri ? `<td>${esc(c)}</td>` : `<th>${esc(c)}</th>`).join("")}</tr>`).join("")}</table>` : `<p>${esc(b.t).replace(/\n/g, "<br>")}</p>`).join("")}</div>`;
  }
  const w = document.createElement("div"); w.className = "pmodal";
  const editable = !isFile && d.type !== "fiche";
  w.innerHTML = `<div class="fiche" style="max-width:920px" role="dialog" aria-label="Aperçu"><header><span class="av2 big">${I("doc", 22)}</span><div class="fh"><h3>${esc(nm)}</h3><div class="m">${esc((ARM_KINDS[d.type] || ["Document"])[0])}${d.size ? " · " + bytes(d.size) : ""} · ${esc(armFolderOf(x) || "Armoire")}${d.validated ? " · " + tg("Validée le " + new Date(d.validated.at).toLocaleDateString("fr-FR"), "mint", "check") : ""}${(d.citedIn || []).length ? " · rattachée à " + (d.citedIn || []).length + " élément" + ((d.citedIn || []).length > 1 ? "s" : "") : ""}</div></div><div class="fx noprint">${ib("x", "pv-x", "", "Fermer")}</div></header>
  <div class="pvbox">${view}</div>
  <div class="bar noprint" style="padding:10px 18px 16px"><button class="pb pri" data-f="dl">${I("download", 15)}Télécharger${isFile ? "" : " (Word)"}</button>${url ? `<button class="pb" data-f="tab">${I("doc", 15)}Ouvrir dans un onglet</button>` : ""}${!isFile && d.type === "fiche" ? `<button class="pb" data-f="print">${I("print", 15)}Imprimer / PDF</button><button class="pb" data-fd="all">${I("check", 15)}Tout cocher</button><button class="pb" data-fd="mkSel">${I("plus", 15)}Tâches pour les cochés</button><button class="pb" data-fd="dgSel">${I("send", 15)}Déléguer les cochés</button><button class="pb ${d.validated ? "" : "pri"}" data-fd="val" title="Je confirme que les informations de cette fiche sont justes">${I("check", 15)}${d.validated ? "Retirer la validation" : "Valider les informations"}</button>${d.validated ? `<button class="pb" data-fd="cite">${I("copy", 15)}Copier la citation</button>` : ""}<select class="pb" data-fdatt aria-label="Rattacher à…"><option value="">Rattacher à…</option>${[["Tâches", "task", i => !i.data.done, i => i.data.title], ["Interlocuteurs", "contact", () => true, i => fullName(i.data)], ["Échéances", "deadline", i => !i.data.done, i => i.data.label], ["Concurrents", "competitor", () => true, i => i.data.name], ["Rapports de stratégie", "strategy", i => i.data.title, i => i.data.title], ["Concours et appels", "doc", i => i.data.type === "concours", i => i.data.title]].map(([g, k, f2, nm]) => { const l = items.filter(i => i.kind === k && !i.deleted && i.id !== id && f2(i)).sort((a2, b2) => b2.ts - a2.ts).slice(0, 40); return l.length ? `<optgroup label="${g}">${l.map(i => `<option value="${i.id}">${esc(String(nm(i) || "").slice(0, 70))}</option>`).join("")}</optgroup>` : ""; }).join("")}</select>` : ""}${editable ? `<button class="pb" data-f="edit">${I("edit", 15)}Ouvrir l'éditeur</button>` : ""}<button class="pb" data-f="x">Fermer</button></div></div>`;
  document.body.appendChild(w); if (sc) { const pb = w.querySelector(".pvbox"); if (pb) pb.scrollTop = sc; }
  const close = () => { w.remove(); if (url) setTimeout(() => URL.revokeObjectURL(url), 1000); document.removeEventListener("keydown", kd); }, kd = e => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", kd);
  w.onchange = e => { const sel = e.target.closest("[data-fdatt]"); if (!sel || !sel.value) return; const t = items.find(i => i.id === sel.value), fx = items.find(i => i.id === id); if (!t || !fx) return; const sc = w.querySelector(".pvbox")?.scrollTop || 0; linkDoc(t.id, id) ; put("doc", { citedIn: [...new Set([...(fx.data.citedIn || []), t.id])] }, id); toast("Fiche rattachée"); close(); render(true); armOpen(id, sc); };
  w.onclick = e => {
    if (e.target === w) return close(); const b = e.target.closest("[data-f],[data-act],[data-fd]"); if (!b) return; const f = b.dataset.f, a = b.dataset.act, fd = b.dataset.fd;
    if (fd) return fdAct(fd, b, id, close);
    if (a === "pv-x" || f === "x") close(); else if (f === "dl") armDownload(id); else if (f === "tab") window.open(url, "_blank", "noopener");
    else if (f === "print") { close(); openFicheDoc(id); } else if (f === "edit") { close(); armOpenRaw(id); }
  };
}

const MAXF = 4 * 1024 * 1024;
const readB64 = f => new Promise(res => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1] || ""); r.onerror = () => res(""); r.readAsDataURL(f); });
async function importFiles(files, tree) {
  const skipped = []; let n = 0, first = "";
  const dirs = new Set();
  for (const f of files) {
    const rel = tree ? (f.webkitRelativePath || f.name) : f.name, base = rel.split("/").pop();
    if (/^(Thumbs\.db|desktop\.ini|\.DS_Store)$/i.test(base) || /^~\$/.test(base)) continue;
    if (f.size > MAXF) { skipped.push(rel + " (" + bytes(f.size) + ")"); continue; }
    let folder = ARM.f || "Fichiers reçus";
    if (tree) { const dp = rel.split("/").slice(0, -1).join("/"); folder = ARM.f ? ARM.f + "/" + dp : dp; if (!first) first = folder.split("/").slice(0, ARM.f ? ARM.f.split("/").length + 1 : 1).join("/"); folder.split("/").forEach((_, k) => dirs.add(folder.split("/").slice(0, k + 1).join("/"))); }
    const b64 = await readB64(f); if (!b64 && f.size) { skipped.push(rel + " (illisible)"); continue; }
    put("doc", { type: "fichier", name: base, mime: f.type || MIME_BY_EXT[extOf(base)] || "application/octet-stream", size: f.size, b64, folder, project: curProj() }); n++;
  }
  dirs.forEach(p => { if (!items.some(i => !i.deleted && i.kind === "doc" && i.data.type === "dossier" && i.data.path === p)) put("doc", { type: "dossier", path: p, project: curProj() }); });
  if (first) ARM.f = first;
  toast(n + " fichier" + (n > 1 ? "s" : "") + " ajouté" + (n > 1 ? "s" : "") + (skipped.length ? " · " + skipped.length + " trop lourd(s)" : "")); render(true);
  if (skipped.length) { const w = document.createElement("div"); w.className = "pmodal"; w.innerHTML = `<div class="fiche" style="max-width:560px"><header><span class="av2 big">${I("flag", 22)}</span><div class="fh"><h3>${skipped.length} fichier${skipped.length > 1 ? "s" : ""} non copié${skipped.length > 1 ? "s" : ""}</h3><div class="m">Limite : 4 Mo par fichier. Ces fichiers restent sur votre ordinateur.</div></div></header><div class="fgrid"><section class="wide">${skipped.slice(0, 40).map(s => `<p class="m">${esc(s)}</p>`).join("")}</section></div><div class="bar noprint" style="padding:0 18px 16px"><button class="pb pri" data-f="x">Fermer</button></div></div>`; document.body.appendChild(w); w.onclick = e => { if (e.target === w || e.target.closest("[data-f=x]")) w.remove(); }; }
}
function askName(title, ph, cb) {
  const w = document.createElement("div"); w.className = "pmodal";
  w.innerHTML = `<div class="fiche" style="max-width:460px" role="dialog"><header><span class="av2 big">${I("plus", 22)}</span><div class="fh"><h3>${esc(title)}</h3>${ARM.f ? `<div class="m">Dans : ${esc(ARM.f.replace(/\//g, " › "))}</div>` : ""}</div></header><div class="fgrid"><section class="wide"><input class="inp" data-f="nm" placeholder="${esc(ph)}" style="width:100%"></section></div><div class="bar noprint" style="padding:0 18px 16px"><button class="pb pri" data-f="ok">Créer</button><button class="pb" data-f="x">Annuler</button></div></div>`;
  document.body.appendChild(w); const inp = w.querySelector("input"); inp.focus();
  const go = () => { const v = inp.value.trim(); if (!v) return; w.remove(); cb(v); };
  inp.onkeydown = e => { if (e.key === "Enter") go(); };
  w.onclick = e => { if (e.target === w || e.target.closest("[data-f=x]")) w.remove(); else if (e.target.closest("[data-f=ok]")) go(); };
}
function openNewText() {
  const w = document.createElement("div"); w.className = "pmodal";
  w.innerHTML = `<div class="fiche" style="max-width:640px" role="dialog"><header><span class="av2 big">${I("edit", 22)}</span><div class="fh"><h3>Nouveau fichier texte</h3><div class="m">Enregistré en .txt, téléchargeable. Dans : ${esc((ARM.f || "Fichiers reçus").replace(/\//g, " › "))}</div></div></header><div class="fgrid"><section class="wide"><input class="inp" data-f="nm" placeholder="Nom du fichier (ex. Notes réunion)" style="width:100%"><textarea class="inp" data-f="tx" placeholder="Votre texte…" style="width:100%;min-height:220px;margin-top:8px"></textarea></section></div><div class="bar noprint" style="padding:0 18px 16px"><button class="pb pri" data-f="ok">Enregistrer</button><button class="pb" data-f="x">Annuler</button></div></div>`;
  document.body.appendChild(w);
  w.onclick = e => {
    if (e.target === w || e.target.closest("[data-f=x]")) return w.remove(); if (!e.target.closest("[data-f=ok]")) return;
    const nm = w.querySelector('[data-f=nm]').value.trim(), tx = w.querySelector('[data-f=tx]').value; if (!nm) { toast("Donnez un nom au fichier"); return; }
    const name = safeName(nm) + (/\.[A-Za-z0-9]{1,5}$/.test(nm) ? "" : ".txt"), bytesArr = new TextEncoder().encode(tx); let bin = ""; bytesArr.forEach(c => { bin += String.fromCharCode(c); });
    put("doc", { type: "fichier", name, mime: "text/plain", size: bytesArr.length, b64: btoa(bin), folder: ARM.f || "Fichiers reçus", project: curProj() }); w.remove(); toast(name + " créé"); render(true);
  };
}
V.arm = function () {
  const all = items.filter(i => !i.deleted && i.kind === "doc" && armFolderOf(i)).filter(inProj), q = nrm(ARM.q);
  const used = new Set(all.map(armFolderOf)), custom = new Set(), ord = new Map(), fl = [];
  items.filter(i => !i.deleted && i.kind === "doc" && i.data.type === "dossier" && i.data.path).forEach(i => { const ps = i.data.path.split("/"); ps.forEach((_, k) => custom.add(ps.slice(0, k + 1).join("/"))); });
  const addPath = p => { const ps = p.split("/"); ps.forEach((_, k) => { const q = ps.slice(0, k + 1).join("/"); if (!ord.has(q)) ord.set(q, ord.size); }); };
  ARM_TREE.forEach(([top, subs]) => { addPath(top); subs.forEach(sb => addPath(top + "/" + sb)); });
  [...used, ...custom].forEach(addPath);
  const key = p => { const ps = p.split("/"); return ps.map((_, k) => ord.get(ps.slice(0, k + 1).join("/"))); };
  [...ord.keys()].sort((p, q) => { const a1 = key(p), b1 = key(q); for (let k = 0; k < Math.min(a1.length, b1.length); k++) if (a1[k] !== b1[k]) return a1[k] - b1[k]; return a1.length - b1.length; }).forEach(p => fl.push([p, p.split("/").length - 1]));
  const inF = (it, f) => { const p = armFolderOf(it); return !f || p === f || p.startsWith(f + "/"); };
  const cnt = f => all.filter(x => inF(x, f)).length, kids = f => fl.some(([p]) => p.startsWith(f + "/"));
  const par = p => p.split("/").slice(0, -1).join("/");
  const shown = all.filter(x => inF(x, ARM.f)).filter(x => !q || nrm([x.data.name, x.data.title, armFolderOf(x)].join(" ")).includes(q)).sort((a, b) => b.ts - a.ts);
  const fmtM = x => new Date(x.ts).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" });
  const card = x => { const d = x.data, [kl] = ARM_KINDS[d.type] || ["Document"], ed = d.type === "fichier" || d.type === "fiche", nm = d.name || d.title || "Sans nom", ex = (extOf ? extOf(nm) : ""), ic = /pdf/i.test(ex) ? "pdf" : /png|jpe?g|gif|webp/i.test(ex) ? "image" : (ARM_KINDS[d.type] || [0, "doc"])[1];
    return `<div class="ex-r"><button type="button" class="ex-n" data-act="aropen" data-id="${x.id}" title="Ouvrir">${I(ICONS[ic] ? ic : "doc", 17)}<span>${esc(nm)}</span></button><span class="ex-c">${fmtM(x)}</span><span class="ex-c">${esc(ex ? ex.toUpperCase() + " · " + kl : kl)}</span><span class="ex-c ex-s">${d.size ? bytes(d.size) : ""}</span><span class="ex-a noprint"><button type="button" class="ib" data-act="ardl" data-id="${x.id}" title="Télécharger" aria-label="Télécharger">${I("download", 15)}</button>${ed ? `<select data-armmove="${x.id}" aria-label="Déplacer"><option value="">Déplacer…</option>${fl.map(([p]) => `<option value="${esc(p)}">${esc(p)}</option>`).join("")}</select><button class="ib" data-act="ardel" data-id="${x.id}" title="Supprimer" aria-label="Supprimer">${I("trash", 15)}</button>` : ""}</span></div>`; };
  const subs = q ? [] : fl.filter(([p]) => par(p) === ARM.f && (custom.has(p) || cnt(p) > 0 || p.split("/").length === 1));
  const crumbs = `<nav class="ex-bc noprint"><button type="button" data-act="arf" data-v="">Tout CareWay</button>${ARM.f ? ARM.f.split("/").map((n, k, a2) => `<span>›</span><button type="button" data-act="arf" data-v="${esc(a2.slice(0, k + 1).join("/"))}">${esc(n)}</button>`).join("") : ""}</nav>`;
  const frow = ([p]) => `<div class="ex-r ex-f"><button type="button" class="ex-n" data-act="arf" data-v="${esc(p)}">${I("folder", 18)}<span>${esc(p.split("/").pop())}</span></button><span class="ex-c"></span><span class="ex-c">Dossier</span><span class="ex-c ex-s">${cnt(p)} élément${cnt(p) > 1 ? "s" : ""}</span><span class="ex-a"></span></div>`;
  return `${head("doc", "violet", "Armoire de documents", "Tous les documents CareWay, rangés par dossier. Tout se télécharge : Word, PDF, image ou texte.")}
  <input id="armup" type="file" multiple hidden accept=".pdf,.png,.jpg,.jpeg,.docx,.xlsx,.pptx,.txt,.csv">
  <div class="arm"><nav class="arm-t noprint" aria-label="Dossiers"><button type="button" class="${!ARM.f ? "on" : ""}" data-act="arf" data-v="">${I("folder", 16)}Tout CareWay<b>${all.length}</b></button>${fl.filter(([p, lv]) => !lv || custom.has(p) || cnt(p) > 0 || ARM.f === p || ARM.f.startsWith(p + "/") || p.startsWith(ARM.f.split("/")[0] + "/") && ARM.f).map(([p, lv]) => `<button type="button" class="${ARM.f === p ? "on" : ""} lv${lv}" style="padding-left:${10 + lv * 16}px" data-act="arf" data-v="${esc(p)}">${I(kids(p) ? (ARM.f === p || ARM.f.startsWith(p + "/") ? "chevd" : "chevr") : "chevr", 12)}${I("folder", 16)}${esc(p.split("/").pop())}<b>${cnt(p)}</b></button>`).join("")}</nav>
  <section class="arm-m"><div class="bar noprint" style="margin:0 0 10px"><label class="pb pri" for="armup">${I("upload", 15)}Ajouter un fichier</label><button type="button" class="pb" data-act="arnewf">${I("plus", 15)}Nouveau dossier</button><button type="button" class="pb" data-act="arnewt">${I("edit", 15)}Nouveau texte</button><label class="pb" for="armdir">${I("upload", 15)}Importer un dossier</label><input id="armdir" type="file" webkitdirectory multiple hidden><input class="arm-q" data-armq placeholder="Chercher un document…" value="${esc(ARM.q)}"><span class="m">${ARM.f ? esc(ARM.f.replace(/\//g, " › ")) : "Tout CareWay"} · ${shown.length} document${shown.length > 1 ? "s" : ""}</span></div>
  ${crumbs}<div class="ex"><div class="ex-r ex-h"><span>Nom</span><span>Modifié le</span><span>Type</span><span class="ex-s">Taille</span><span></span></div>${subs.map(frow).join("")}${paged("arm" + ARM.f, shown, card, 40)}${!subs.length && !shown.length ? '<div class="empty">Dossier vide. Ajoutez un fichier, ou demandez une fiche à un agent.</div>' : ""}</div></section></div>`;
};
function ficheArticle(x, live) {
  const d = x.data;
  const cell = t => String(t == null ? "" : t).replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c])).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
  const lead = t => { const m = /^([^:<]{3,64}?)\s*:\s+([\s\S]+)$/.exec(t); return m ? `<b class="ld">${m[1]}</b> ${m[2]}` : t; };
  const ACT = /action|propos|à faire|à vérifier|prochaine|décision|recommand/i, li = (it, act) => { const raw = String(it).replace(/^☐\s*/, ""); if (!live || !act) return `<li>${lead(cell(it))}</li>`; const tk = items.find(i => i.id === (d.tasks || {})[raw] && !i.deleted); return `<li class="fd-act">${tk ? "" : `<label class="fd-ck noprint" title="Cocher pour agir sur plusieurs actions à la fois"><input type="checkbox" data-fdsel value="${esc(raw)}"></label>`}<span class="fd-tx">${cell(raw)}</span><span class="fd-bt noprint">${tk ? `<button type="button" class="pb" data-fd="otask" data-id="${tk.id}">${I("check", 13)}Tâche créée, ouvrir</button>` : `<button type="button" class="pb" data-fd="mk" data-txt="${esc(raw)}">${I("plus", 13)}Tâche</button><button type="button" class="pb" data-fd="dg" data-txt="${esc(raw)}">${I("send", 13)}Déléguer</button>`}</span></li>`; };
  const COL = ["#2f80ed", "#0f9f72", "#7b4bc4", "#e8761f", "#e0457b", "#0aa3b8"], KEY = /décision|action|à faire|à vérifier|risque|prochaine|alerte|attention/i;
  let n = 0;
  const sec = s => { const k = KEY.test(s.h || ""), i = n++, col = k ? "#d1a42c" : COL[i % COL.length], m = /^(\d+)\s*[.)]\s*(.*)$/.exec(String(s.h || "")), num = m ? m[1] : "", h = m ? m[2] : s.h, cnt = (s.items || []).length, open = !live || k || i < 2;
    return `<details class="fd-s${k ? " key" : ""}" id="fds-${i}" style="--k:${col}"${open ? " open" : ""}><summary>${num ? `<span class="fd-num">${num}</span>` : `<span class="fd-num">${I(k ? "flag" : "doc", 13)}</span>`}<span class="fd-h">${cell(h)}</span>${cnt ? `<span class="fd-cnt">${cnt}</span>` : ""}</summary><div class="fd-b">${s.p ? `<p>${cell(s.p)}</p>` : ""}${s.callout ? `<div class="fd-c ${s.tone || ""}">${cell(s.callout)}</div>` : ""}${s.table ? `<table class="fd-t"><thead><tr>${s.table.head.map(h2 => `<th>${cell(h2)}</th>`).join("")}</tr></thead><tbody>${s.table.rows.map(r => `<tr>${r.map((c, k2) => `<td${k2 === 0 ? " class=\"k\"" : ""}>${cell(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>` : ""}${cnt ? `<ul>${s.items.map(it => li(it, ACT.test(s.h || ""))).join("")}</ul>` : ""}${s.note ? `<p class="fd-n">${cell(s.note)}</p>` : ""}</div></details>`; };
  const secs = [...(d.sections || []), ...((d.checks || []).length ? [{ h: "À vérifier", items: d.checks.map(c => "☐ " + c) }] : [])], body = secs.map(sec).join("");
  const toc = live && secs.length > 2 ? `<nav class="fd-toc noprint" aria-label="Sections">${secs.map((s2, i) => { const m = /^(\d+)\s*[.)]\s*(.*)$/.exec(String(s2.h || "")); return `<button type="button" data-fd="toc" data-i="${i}" style="--k:${KEY.test(s2.h || "") ? "#d1a42c" : COL[i % COL.length]}">${m ? m[1] + " · " + cell(m[2]).slice(0, 28) : cell(s2.h).slice(0, 28)}</button>`; }).join("")}</nav>` : "";
  return `<article class="fd-doc"><header><h2>${cell(d.title)}</h2>${d.sub ? `<p class="fd-sub">${cell(d.sub)}</p>` : ""}</header>${d.summary ? `<div class="fd-c fd-sum"><span>En bref</span>${cell(d.summary)}</div>` : ""}${toc}${body}${(d.sources || []).length ? `<details class="fd-s" style="--k:#6d6e45" open><summary><span class="fd-num">${I("link", 13)}</span><span class="fd-h">Sources</span></summary><div class="fd-b"><ul class="fd-src">${d.sources.map(u => `<li>${safeUrl(u.url) ? `<a href="${esc(u.url)}" target="_blank" rel="noopener">${cell(u.label || u.url)}</a>` : cell(u.label)}</li>`).join("")}</ul></div></details>` : ""}<footer>Document de travail CareWay · ${esc(new Date(x.ts).toLocaleDateString("fr-FR"))}</footer></article>`;
}
function openFicheDoc(id) {
  const x = items.find(i => i.id === id); if (!x) return; const d = x.data;
  const w = document.createElement("div"); w.className = "pmodal printable";
  w.innerHTML = `<div class="fiche fd" role="dialog" aria-label="${esc(d.title)}"><div class="fd-bar noprint"><button class="pb pri" data-f="print">${I("print", 15)}Imprimer ou enregistrer en PDF</button><button class="pb" data-f="x">Fermer</button></div>${ficheArticle(x)}</div>`;
  document.body.appendChild(w);
  const close = () => { w.remove(); document.removeEventListener("keydown", kd); }, kd = e => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", kd);
  w.addEventListener("click", e => { const f = e.target.closest("[data-f]")?.dataset.f; if (e.target === w || f === "x") close(); else if (f === "print") window.print(); });
}
const CONC = { c: "all", s: "all", g: "all" };
const CONC_G = { concours: ["Concours", "gold"], appel: ["Appel à projets", "blue"] };
const CONC_CATS = { technologie: ["Technologie", "blue"], innovation: ["Innovation", "violet"], sante: ["Santé", "mint"], soin: ["Soin", "ext"], transport: ["Transport", "gold"], femme: ["Femme entrepreneure", "coral"], etudiant: ["Étudiant", "blue"], "etudiant-entrepreneur": ["Étudiant entrepreneur", "violet"], alternant: ["Alternante", "mint"] };
const CONC_ST = { "a-etudier": ["À étudier", "muted"], "en-cours": ["Candidature en cours", "blue"], depose: ["Déposé", "violet"], gagne: ["Gagné", "mint"], "non-eligible": ["Non éligible", "coral"], passe: ["Passé", "muted"] };
function openConc(id) {
  const t = id && items.find(i => i.id === id), d = t ? t.data : { type: "concours", status: "a-etudier", cats: [] };
  const w = document.createElement("div"); w.className = "pmodal";
  w.innerHTML = `<div class="fiche" style="--c:var(--gold);max-width:640px" role="dialog" aria-label="Concours"><header><span class="av2 big">${I("flag", 22)}</span><div class="fh"><h3>${t ? "Modifier" : "Ajouter un concours ou un appel à projets"}</h3></div></header>
  <form class="cf" style="padding:6px 18px 4px;display:grid;gap:10px"><select name="genre"><option value="concours"${(d.genre || "concours") === "concours" ? " selected" : ""}>Concours</option><option value="appel"${d.genre === "appel" ? " selected" : ""}>Appel à projets</option></select><input name="title" placeholder="Nom du concours ou de l'appel" value="${esc(d.title || "")}" required><input name="org" placeholder="Organisateur" value="${esc(d.org || "")}"><div style="display:grid;grid-template-columns:1fr 1fr;gap:10px"><input name="deadline" type="date" value="${esc(d.deadline || "")}" aria-label="Date limite"><input name="prize" placeholder="Dotation (ex. 5 000 €)" value="${esc(d.prize || "")}"></div><input name="url" type="url" placeholder="Lien du règlement (https://…)" value="${esc(d.url || "")}"><textarea name="why" rows="3" placeholder="Pourquoi CareWay peut y entrer">${esc(d.why || "")}</textarea>
  <div class="chips">${Object.entries(CONC_CATS).map(([k, v]) => `<label><input type="checkbox" name="cat" value="${k}"${(d.cats || []).includes(k) ? " checked" : ""}>${v[0]}</label>`).join("")}</div>
  <label class="m" style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="verified"${d.verified ? " checked" : ""}>Source vérifiée (règlement lu)</label></form>
  <div style="padding:0 18px">${docsSection(d)}</div><div class="bar noprint" style="padding:6px 18px 16px"><button class="pb pri" data-f="save">${I("check", 15)}Enregistrer</button><button class="pb" data-f="x">Annuler</button>${t ? `<button class="pb no" data-f="del">${I("trash", 15)}Supprimer</button>` : ""}</div></div>`;
  document.body.appendChild(w);
  w.addEventListener("click", e => {
    const f = e.target.closest("[data-f]")?.dataset.f; if (e.target === w || f === "x") return w.remove(); if (!f) return;
    if (f === "del") { del(id); w.remove(); render(true); return; }
    const fm = w.querySelector("form.cf"), g = n => fm.querySelector(`[name="${n}"]`).value.trim(); if (!g("title")) { toast("Donnez un nom au concours"); return; }
    const prizeN = parseFloat(String(g("prize")).replace(/\s/g, "").replace(",", ".").replace(/[^0-9.]/g, "")) || 0;
    put("doc", { type: "concours", genre: g("genre"), title: g("title"), org: g("org"), deadline: g("deadline"), prize: g("prize"), prizeN, url: g("url"), why: g("why"), cats: [...fm.querySelectorAll('[name="cat"]:checked')].map(x => x.value), verified: fm.querySelector('[name="verified"]').checked, status: d.status || "a-etudier", project: curProj() }, id || undefined);
    w.remove(); render(true);
  });
}
const VEI = { g: "all" };
const VEI_TYPES = { direct: ["Concurrent", "coral"], partenaire: ["Partenaire possible", "mint"], indirect: ["Autre acteur", "blue"], classer: ["À classer", "muted"] };
const VEI_HELP = { direct: "Propose la même chose que CareWay", partenaire: "Éditeur ou outil avec lequel s'associer", indirect: "Acteur voisin, pas un vrai concurrent", classer: "Pas encore classé" };
const veiType = c => { const s = (c.data.note || "") + " " + (c.data.name || ""); return /acquéreur|partenaire potentiel|partenaire plausible|\bERP\b/i.test(s) ? "partenaire" : /concurrent direct|concurrent le plus visible|mêmes établissements|plateforme de coordination des transports/i.test(s) ? "direct" : /peu comparable|peu de recoupement|marketplace|mise en relation|annuaire/i.test(s) ? "indirect" : /côté transporteur|logiciel tout-en-un|dispatch/i.test(s) ? "partenaire" : "classer"; };
const veiClean = t => String(t || "").replace(/\s*\([^)]*\)/g, "").replace(/https?:\/\/\S+/g, "").replace(/\s+[—–]\s+/g, ", ").replace(/\s+/g, " ").replace(/\s+([,.;:])/g, "$1").trim();
const veiTake = n => {
  const note = String(n || ""); let m = note.match(/(?:Lecture(?: pour)? CareWay|Écart avec CareWay)\s*:\s*([^.;]+)/), t;
  if (m) t = m[1]; else { const first = note.split(/\n\s*\n/)[0].replace(/^(?:Veille du \d\d\/\d\d\/\d{4}\s*\([^)]*\)\s*:|Vérifié le \d\d\/\d\d\/\d{4}\s*:)\s*/, ""); t = first.split(/(?<=[.;])\s+/)[0]; }
  t = veiClean(t).replace(/[.;:,]+$/, ""); if (!t) return "Non renseigné";
  t = t[0].toUpperCase() + t.slice(1);
  if (t.length > 89) { const cut = t.slice(0, 89), k = Math.max(cut.lastIndexOf(", "), cut.lastIndexOf(" : ")); t = k >= 45 ? cut.slice(0, k) : cut.slice(0, cut.lastIndexOf(" ")).replace(/[,\s]+$/, "") + "…"; }
  return t + (t.endsWith("…") ? "" : ".");
};
const veiPrice = p => { let t = veiClean(p).split(/;| \+ |\. /)[0].trim(); if (!t) return ""; if (t.length > 34) t = t.slice(0, 33).replace(/\s+\S*$/, "").replace(/[,\s]+$/, "") + "…"; return t; };
const STAGES = [["a-contacter", "À contacter", "muted"], ["contacte", "Contacté", "blue"], ["relance", "À relancer", "warn"], ["reponse", "Réponse reçue", "violet"], ["rdv", "Rendez-vous", "violet"], ["pilote", "Pilote", "mint"], ["partenaire", "Partenaire", "mint"], ["perdu", "Perdu", "bad"]];
const stageIdx = c => STAGES.findIndex(x => x[0] === c.data.stage);
const lateDays = c => c.data.lastActionDate ? -dd(c.data.lastActionDate) : null;
const isLate = c => ["contacte", "relance"].includes(c.data.stage) && lateDays(c) !== null && lateDays(c) >= 7 && lateDays(c) <= 90;
const TABS = [
  { id: "agent", label: "Messagerie", icon: "chat", subs: [["agent", "Discussions"]] },
  { id: "pilot", label: "Pilotage", icon: "home", subs: [["today", "Aujourd'hui"], ["hz", "Vue d'ensemble"], ["plan", "Planning"], ["dead", "Échéances"], ["journal", "Journal"]] },
  { id: "comm", label: "Commercial", icon: "mail", subs: [["pros", "Mails à valider"], ["pipe", "Pipeline"], ["com", "Communication"], ["contacts", "Interlocuteurs"], ["models", "Modèles de mails"], ["veille", "Veille concurrentielle"]] },
  { id: "cerv", label: "Deuxième cerveau", icon: "brief", subs: [["cv", "Mon cerveau"]] },
  { id: "conc", label: "Concours et appels", icon: "flag", subs: [["conc", "À viser"]] },
  { id: "strat", label: "Stratégie", icon: "target", subs: [["strat:synthese", "Synthèse"], ["strat:marche", "Marché et benchmark"], ["strat:prix", "Étude des prix"], ["strat:modele", "Business model"], ["strat:plan", "Business plan"], ["strat:reco", "Recommandations"], ["strat:sources", "Sources"], ["strat:docs", "Documents"]] },
  { id: "arm", label: "Documents", icon: "doc", subs: [["arm", "Armoire"]] },
  { id: "sup", label: "Supports", icon: "doc", subs: [["sup:decks", "Mes supports"], ["sup:models", "Modèles"], ["sup:charte", "Charte graphique"]] },
  { id: "fin", label: "Finance", icon: "dollar", subs: [["treso", "Trésorerie"]] },
  { id: "rh", label: "RH", icon: "users", subs: [["rh:profils", "Profils"], ["rh:postes", "Fiches de poste"], ["rh:missions", "Missions"], ["rh:contrats", "Contrats et prix"]] },
  { id: "set", label: "Réglages", icon: "sliders", subs: [["set:compte", "Compte"], ["set:aspect", "Apparence"], ["set:plan", "Planning"], ["set:gmail", "Gmail"], ["set:agent", "Agent"], ["set:prospect", "Prospection"], ["set:treso", "Trésorerie"], ["set:data", "Données"]] },
];
const leafOf = sec => String(sec).split(":")[0];
const tabOf = sec => TABS.find(t => t.subs.some(([id]) => id === sec)) || TABS.find(t => t.subs.some(([id]) => leafOf(id) === leafOf(sec))) || TABS[0];
const LAST = {};
function goSec(sec) { const t = TABS.find(t => t.subs.some(([id]) => id === sec || leafOf(id) === sec)); const e = t && t.subs.find(([id]) => id === sec || leafOf(id) === sec); const nx = e ? e[0] : sec; if (nx !== SEC) { HIST.push(SEC); if (HIST.length > 30) HIST.shift(); } SEC = nx; if (t) LAST[t.id] = SEC; }
goSec(SEC);
const FAB = { today: ["task", "Ajouter une tâche"], plan: ["event", "Ajouter un événement"], dead: ["deadline", "Ajouter une échéance"], contacts: ["contact", "Ajouter un interlocuteur"], veille: ["competitor", "Ajouter un concurrent"], treso: ["cash", "Ajouter un mouvement"], conc: ["concours", "Ajouter un concours ou un appel à projets"], cv: ["capture", "Capturer dans l'Inbox"], arm: ["armfile", "Ajouter un fichier"], agent: ["recap", "Résumer une visio et préparer le mail de récap"] };
const TITLES = { journal: "Journal", rh: "Ressources humaines", today: "Aujourd'hui", hz: "Vue d'ensemble", plan: "Planning", dead: "Échéances", pros: "Prospection", pipe: "Pipeline", com: "Communication", contacts: "Interlocuteurs", veille: "Veille concurrentielle", arm: "Armoire de documents", conc: "Concours et appels à projets", cv: "Deuxième cerveau", models: "Modèles de mails", strat: "Stratégie", sup: "Supports de présentation", treso: "Trésorerie", agent: "Agent", set: "Réglages" };
function badgeOf(sec) { const td = today(), l = leafOf(sec); if (l === "today") return [of("task").filter(inProj).filter(t => !t.data.done && t.data.due && t.data.due < td && !bgTask(t)).length, "bad"]; if (l === "pros") return [of("mail").filter(inProj).filter(m => m.data.status === "draft" && (m.data.to || "").includes("@")).length, "gold"]; if (l === "agent") return [0, "violet"]; return [0, ""]; }
function topbar() {
  const u = agentUnread().length;
  return `<div class="ptb noprint"><button type="button" class="ptb-t" data-act="navtoggle" aria-label="Replier ou afficher le menu" title="Replier ou afficher le menu">${I("sliders", 18)}</button><button type="button" class="ptb-s" data-act="search" aria-label="Rechercher">${I("search", 16)}<span>Rechercher un nom, un mail, une tâche, un concours…</span><kbd>/</kbd></button><span style="flex:1"></span><button type="button" class="ptb-m" data-go="agent" aria-label="Messagerie" title="Messagerie">${I("chat", 22)}${u ? `<b>${u}</b>` : ""}</button></div>`;
}
const sideTools = () => {
  const ln = /^https:\/\/([a-z]+\.)?linkedin\.com\//i.test(agentCfg().linkedin || "");
  return `<div class="ptools">${ln ? `<a class="ibc" style="--c:#0A66C2" href="${esc(agentCfg().linkedin)}" target="_blank" rel="noopener" data-tip="Ouvrir LinkedIn" aria-label="LinkedIn">${I("linkedin", 18)}</a>` : ""}<button type="button" class="ibc" style="--c:var(--mint)" data-act="fab" data-k="notes" data-tip="Notes de réunion" aria-label="Notes de réunion">${I("edit", 18)}</button><button type="button" class="ibc" style="--c:var(--blue)" data-act="refresh" data-tip="Actualiser (touche R)" aria-label="Actualiser">${I("refresh", 18)}</button><button type="button" class="ibc" style="--c:var(--violet)" data-act="printall" data-tip="Imprimer cette page" aria-label="Imprimer">${I("print", 18)}</button></div>`;
};
function nav() {
  const cur = tabOf(SEC), pr = projects();
  const bd = id => { if (id === "agent") { const u = agentUnread().length; return u && !(SEC.split(":")[0] === "agent") ? `<span class="n" style="--c:var(--coral)">${u}</span>` : ""; } const t = TABS.find(x => x.id === id), n = t.subs.reduce((a, [sid]) => a + badgeOf(sid)[0], 0); return n ? `<span class="n" style="--c:var(--${t.subs.map(([sid]) => badgeOf(sid)).find(b => b[0])[1]})">${n}</span>` : ""; };
  return `<div class="ptop"><div class="proj"><img class="plogo" src="${LOGO}" alt="CareWay" height="34">${pr.length > 1 ? `<select id="pproj" aria-label="Projet" style="margin:0">${pr.map(p => `<option value="${esc(p.id)}"${curProj() === p.id ? " selected" : ""}>${esc(p.name)}</option>`).join("")}</select>` : `<span class="sr">${esc(pr[0].name)}</span>`}</div>
  <div class="ptabs" role="tablist">${TABS.filter(t => t.id !== "agent").map(t => `<button role="tab" title="${t.label}" data-sec="${LAST[t.id] || t.subs[0][0]}" aria-selected="${t === cur}">${I(t.icon, 16)}${t.label}${bd(t.id)}</button>${t === cur && cur.subs.length > 1 ? `<div class="psub" role="tablist">${cur.subs.map(([id, l]) => { const b = badgeOf(id); return `<button role="tab" data-sec="${id}" aria-selected="${SEC === id}">${l}${b[0] ? `<span class="n" style="--c:var(--${b[1]})">${b[0]}</span>` : ""}</button>`; }).join("")}</div>` : ""}`).join("")}</div></div>${sideTools()}</div>`;
}
let NOTIF_LAST = Number(lsGet("rph.notif.last", "0")) || Date.now();
const seenMap = () => { let m = PREF().seenBy; if (!m) { m = {}; AGENTS.forEach(a => { m[a.id] = Date.now(); }); setPref("seenBy", m); } return m; };
const unreadOf = id => of("msg").filter(m => m.data.role === "agent" && (m.data.agent || "lia") === id && m.ts > (seenMap()[id] || 0)).length;
const agentUnread = () => AGENTS.flatMap(a => Array.from({ length: unreadOf(a.id) }, () => a.id));
function notifyAgents() {
  const un = agentUnread(), onChat = !pv.hidden && SEC.split(":")[0] === "agent" && !document.hidden;
  if (onChat) { const sel = AGENTS.some(a => a.id === UI.ag) ? UI.ag : "lia", m = seenMap(); if ((m[sel] || 0) < Date.now() - 1 && unreadOf(sel)) setPref("seenBy", { ...m, [sel]: Date.now() }); }
  const n = onChat ? 0 : un.length; document.title = (n ? "(" + n + ") " : "") + document.title.replace(/^\(\d+\)\s*/, "");
  const fresh = of("msg").filter(m => m.data.role === "agent" && m.ts > NOTIF_LAST).sort((a, b) => a.ts - b.ts);
  if (fresh.length) { NOTIF_LAST = fresh[fresh.length - 1].ts; lsSet("rph.notif.last", String(NOTIF_LAST)); if (!onChat) { const m = fresh[fresh.length - 1], a = (AGENTS.find(x => x.id === (m.data.agent || "lia")) || AGENTS[0]); toast(a.name + " vous a répondu"); try { if ("Notification" in window && Notification.permission === "granted" && PREF().notifOn !== false) new Notification(a.name + " vous a répondu", { body: String(m.data.text || "").slice(0, 120), tag: "agent-" + m.id }); } catch { /* notifications indisponibles */ } } }
}
let CH_BOTTOM = false;

// remplace les « ▶ » (details) de page par de vrais onglets
function tabifyFiche(w) {
  w.querySelectorAll(".fiche .fgrid").forEach(g => {
    if (g.dataset.tabs) return; const secs = [...g.children].filter(e => e.tagName === "SECTION" && e.querySelector(":scope > h4"));
    if (secs.length < 3) return; g.dataset.tabs = "1";
    const box = document.createElement("div"); box.className = "tabgrp"; box.style.gridColumn = "1/-1"; const bar = document.createElement("div"); bar.className = "ftabs"; bar.setAttribute("role", "tablist"); box.appendChild(bar); g.prepend(box); g.style.display = "block";
    const bt = secs.map(sc => { const h = sc.querySelector(":scope > h4"), b = document.createElement("button"); b.type = "button"; b.className = "ftab"; b.setAttribute("role", "tab"); b.innerHTML = h.innerHTML; h.style.display = "none"; bar.appendChild(b); return b; });
    const show = k => secs.forEach((sc, i) => { sc.hidden = i !== k; bt[i].classList.toggle("on", i === k); bt[i].setAttribute("aria-selected", i === k); });
    bt.forEach((b, i) => b.onclick = () => show(i)); show(Math.max(0, secs.findIndex(sc => sc.dataset.def)));
  });
}
new MutationObserver(m => m.forEach(r => r.addedNodes.forEach(n => { if (n.nodeType === 1 && n.matches(".pmodal,.modal-w,[class*=modal]") ) tabifyFiche(n); }))).observe(document.body, { childList: true });
function tabify() {
  const SKIP = ".reco,.rsec,.syn-d,.syn-item,.infod,.srow";
  const cand = [...pv.querySelectorAll("#pmain details")].filter(d => !d.matches(SKIP) && !d.parentElement.closest("details"));
  const groups = [];
  cand.forEach(d => { const g = groups.find(x => x[x.length - 1] === d.previousElementSibling); g ? g.push(d) : groups.push([d]); });
  groups.forEach(g => {
    const box = document.createElement("div"); box.className = "tabgrp" + (g[0].classList.contains("noprint") ? " noprint" : ""); g[0].before(box);
    const bar = document.createElement("div"); bar.className = "ftabs"; bar.setAttribute("role", "tablist"); box.appendChild(bar);
    const items2 = g.map(d => {
      const sm = d.querySelector(":scope > summary"), btn = document.createElement("button"), pan = document.createElement("div");
      btn.type = "button"; btn.className = "ftab"; btn.setAttribute("role", "tab"); btn.innerHTML = sm ? sm.innerHTML : "Détail"; pan.className = "tabpanel"; pan.hidden = true;
      [...d.childNodes].forEach(n => { if (n !== sm) pan.appendChild(n); }); bar.appendChild(btn); box.appendChild(pan); const open = d.open; d.remove(); return { btn, pan, open };
    });
    const show = k => items2.forEach((x, i) => { const on = i === k; x.btn.classList.toggle("on", on); x.btn.setAttribute("aria-selected", on); x.pan.hidden = !on; });
    items2.forEach((x, i) => { x.btn.onclick = () => show(x.pan.hidden ? i : -1); });
    show(items2.findIndex(x => x.open));
  });
}
function render(keepScroll, bg) {
  if (pv.hidden) return;
  if (bg) { const ae = document.activeElement; if (document.querySelector(".pmodal") || (ae && /^(input|textarea|select)$/i.test(ae.tagName) && pv.contains(ae))) return; const sig = items.map(x => x.id + ":" + x.ts + ":" + (x.deleted ? 1 : 0)).join("|"); if (sig === LASTSIG) return; LASTSIG = sig; }
  const openD = [...pv.querySelectorAll("#pmain details")].filter(d => d.open).map(d => (d.querySelector("summary")?.textContent || "").trim()).concat([...pv.querySelectorAll("#pmain .tabgrp .ftab.on")].map(b => b.textContent.trim())), ch0 = $("#chat"), nearEnd = CH_BOTTOM || !ch0 || ch0.scrollHeight - ch0.scrollTop - ch0.clientHeight < 60, chTop = ch0 ? ch0.scrollTop : 0;
  const sc = $("#pmain")?.scrollTop || 0, [leaf, sub] = SEC.split(":");
  pv.innerHTML = `<div id="phead">${nav()}</div><div id="pmain">${topbar()}<div class="printhead">${esc(projects()[0].name)} · ${esc(TITLES[leaf] || "")} · ${new Date().toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}</div><div class="pwrap">${V[leaf](sub)}</div>${FAB[leaf] ? `<button class="fab noprint" data-act="fab" data-k="${FAB[leaf][0]}" data-d="${leaf === "plan" ? CAL.sel : ""}" aria-label="${FAB[leaf][1]}" title="${FAB[leaf][1]}">${I("plus", 28)}</button>` : ""}</div>`;
  pv.classList.toggle("navoff", !!PREF().navOff);
  try { if (agentCfg().icsUrl) loadIcs(); } catch { /* agenda indisponible */ }
  try { notifyAgents(); } catch { /* ne bloque jamais l'écran */ }
  if (keepScroll) $("#pmain").scrollTop = sc;
  pv.querySelectorAll("#pmain details").forEach(d => { if (openD.includes((d.querySelector("summary")?.textContent || "").trim())) d.open = true; });
  tabify();
  CH_BOTTOM = false;
  const ch = $("#chat"); if (ch) { ch.style.scrollBehavior = "auto"; ch.scrollTop = nearEnd ? ch.scrollHeight : chTop; requestAnimationFrame(() => { if (nearEnd) ch.scrollTop = ch.scrollHeight; }); }
}

// ---------- fenêtre d'ajout et de modification ----------
const FORMS = {
  event: [["title", "Titre", "text", 1], ["date", "Date (vide = pas encore fixée, devient une tâche à organiser)", "date"], ["time", "Heure (vide = journée entière)", "time"], ["dur", "Durée en minutes (vide = 60)", "number"], ["link", "Lien de réunion", "url"], ["who", "Participants", "text"], ["notes", "Remarques", "area"]],
  task: [["title", "Tâche", "text", 1], ["date", "Échéance (facultatif)", "date"], ["prio", "Priorité", "sel:high=Haute|normal=Normale|low=Basse"], ["notes", "Remarques", "area"]],
  deadline: [["title", "Échéance", "text", 1], ["date", "Date", "date", 1], ["notes", "Remarques", "area"]],
  contact: [["first", "Prénom", "text", 1], ["last", "Nom", "text", 1], ["role", "Fonction", "text"], ["org", "Entreprise ou structure", "text"], ["email", "E-mail", "email"], ["phone", "Téléphone", "tel"], ["context", "Contexte de rencontre (résumé)", "area"], ["stage", "Étape du pipeline", "sel:=Hors pipeline|a-contacter=À contacter|contacte=Contacté|relance=À relancer|reponse=Réponse reçue|rdv=Rendez-vous|pilote=Pilote|partenaire=Partenaire|perdu=Perdu"], ["lastAction", "Dernière action", "text"], ["lastActionDate", "Date de la dernière action", "date"], ["nextAction", "Prochaine action prévue", "text"], ["nextActionDate", "Date de la prochaine action", "date"], ["notes", "Notes", "area"]],
  competitor: [["name", "Concurrent", "text", 1], ["url", "Site web", "url"], ["pricing", "Tarifs", "text"], ["note", "Positionnement, remarques", "area"]],
  cash: [["label", "Libellé", "text", 1], ["date", "Date", "date", 1], ["amount", "Montant (€)", "number", 1], ["sign", "Type", "sel:-1=Sortie|1=Entrée"], ["cat", "Catégorie", "text"]],
};
const FK = { event: ["calendar", "violet", "Rendez-vous"], task: ["checkc", "coral", "Tâche"], deadline: ["flag", "gold", "Échéance"], contact: ["user", "mint", "Interlocuteur"], competitor: ["eye", "blue", "Concurrent"], cash: ["dollar", "mint", "Mouvement"] };
const toForm = {
  event: d => ({ title: d.title, date: (d.start || "").slice(0, 10), time: (d.start || "").length > 10 ? d.start.slice(11, 16) : "", dur: d.dur || "", link: d.link, who: d.who || "", notes: d.notes }),
  task: d => ({ title: d.title, date: d.due, prio: d.prio || "normal", notes: d.notes }),
  deadline: d => ({ title: d.label, date: d.date, notes: d.notes }),
  contact: d => { const [f, l] = nameParts(d); return { ...d, first: f, last: l }; }, competitor: d => d,
  cash: d => ({ label: d.label, date: d.date, amount: Math.abs(d.amount), sign: d.amount < 0 ? "-1" : "1", cat: d.cat }),
};
const fromForm = {
  event: v => ({ title: v.title, start: v.time ? v.date + "T" + v.time : v.date, dur: v.dur ? Number(v.dur) : "", link: v.link, who: v.who || "", notes: v.notes }),
  task: v => ({ title: v.title, due: v.date || "", prio: v.prio, notes: v.notes }),
  deadline: v => ({ label: v.title, date: v.date, notes: v.notes }),
  contact: v => ({ name: (v.first + " " + v.last).trim(), first: v.first, last: v.last, org: v.org, role: v.role, email: v.email, phone: v.phone, context: v.context, lastAction: v.lastAction, lastActionDate: v.lastActionDate, nextAction: v.nextAction, nextActionDate: v.nextActionDate, notes: v.notes }),
  competitor: v => ({ name: v.name, url: v.url, pricing: v.pricing, note: v.note }),
  cash: v => ({ label: v.label, date: v.date, amount: Math.round(Math.abs(parseFloat(v.amount)) * (+v.sign || -1) * 100) / 100, cat: v.cat }),
};
const NEWD = { task: { done: false, from: "me" }, contact: { source: "manuel" } };
function openEditor(kind, id, dateDef, carry) {
  const it = id && items.find(i => i.id === id); kind = it ? it.kind : kind;
  if (it && !toForm[kind]) { armOpen(it.id); return; }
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
    if (kind === "event" && !v.date) { put("task", { title: "Organiser : " + (v.title || "rendez-vous"), notes: [v.notes, v.link ? "Lien : " + v.link : ""].filter(Boolean).join("\n"), done: false, from: "me", project: curProj() }); if (it) del(id); close(); render(true); toast("Date non fixée : ajouté aux tâches « À organiser »"); return; }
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

const PG = {}, PGP = {}; let PGALL = false;
function paged(key, arr, fn, step = 8, cols = 0) {
  if (PGALL || arr.length <= step) return arr.map(fn).join("");
  const pages = Math.ceil(arr.length / step), pg = Math.min(PGP[key] || 0, pages - 1), a = pg * step;
  const nums = []; for (let k = 0; k < pages; k++) if (k === 0 || k === pages - 1 || Math.abs(k - pg) <= 1) nums.push(k); else if (nums[nums.length - 1] !== "…") nums.push("…");
  const bar = `<nav class="pager noprint" aria-label="Pages"><span class="m">${a + 1} à ${Math.min(a + step, arr.length)} sur ${arr.length}</span><span class="pgb"><button class="pb sm" data-act="pgo" data-k="${key}" data-p="${pg - 1}"${pg === 0 ? " disabled" : ""} aria-label="Page précédente">${I("chevl", 14)}</button>${nums.map(k => k === "…" ? '<span class="m">…</span>' : `<button class="pb sm${k === pg ? " pri" : ""}" data-act="pgo" data-k="${key}" data-p="${k}"${k === pg ? ' aria-current="page"' : ""}>${k + 1}</button>`).join("")}<button class="pb sm" data-act="pgo" data-k="${key}" data-p="${pg + 1}"${pg === pages - 1 ? " disabled" : ""} aria-label="Page suivante">${I("chevr", 14)}</button></span></nav>`;
  return arr.slice(a, a + step).map(fn).join("") + (cols ? `<tr class="pgr"><td colspan="${cols}">${bar}</td></tr>` : bar);
}
function dropTask(id) {
  const t = items.find(i => i.id === id); if (!t) return;
  const w = document.createElement("div"); w.className = "pmodal";
  w.innerHTML = `<div class="fiche" role="dialog" aria-label="Classer la tâche" style="max-width:440px"><div class="cdlg" style="padding:22px;display:grid;gap:14px"><p style="font-weight:700;font-size:16px;line-height:1.4">${esc(t.data.title)}</p><div class="snz"><button class="pb" data-k="hors-sujet"><b>Non pertinent</b><span class="m">Ne me concerne plus ou plus d'intérêt</span></button><button class="pb" data-k="abandon"><b>Abandonner</b><span class="m">Je ne le ferai pas</span></button></div><p class="m">La tâche quitte vos listes et reste visible dans « Faites », où vous pouvez la rouvrir.</p><div class="bar"><button class="pb" data-x>Annuler</button></div></div></div>`;
  document.body.appendChild(w);
  const close = () => { w.remove(); document.removeEventListener("keydown", kd); }, kd = e => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", kd);
  w.onclick = e => { if (e.target === w || e.target.closest("[data-x]")) return close(); const b = e.target.closest("[data-k]"); if (b) { close(); put("task", { done: true, dropped: b.dataset.k, doneAt: new Date().toISOString() }, id); render(true); toast(b.dataset.k === "hors-sujet" ? "Classée non pertinente" : "Tâche abandonnée"); } };
}
const isLI = ch => !ch || /linkedin/i.test(ch);
const netTag = ch => isLI(ch) ? `<span class="tg li">${I("linkedin", 12)}LinkedIn</span>` : tg(ch, "violet", "mail");
function publishDraft(x) {
  const t = x.text || "";
  copyTxt(t);
  if (isLI(x.channel)) { window.open("https://www.linkedin.com/feed/?shareActive=true&text=" + encodeURIComponent(t), "_blank", "noopener"); toast("LinkedIn s'ouvre avec le texte prêt. Il est aussi copié : publie ou enregistre en brouillon"); }
  else { window.open("https://mail.google.com/mail/?" + gmq() + "view=cm&fs=1&su=" + encodeURIComponent(x.title || "") + "&body=" + encodeURIComponent(t), "_blank", "noopener"); toast("Gmail s'ouvre avec la lettre prête. Elle est aussi copiée"); }
}
function openPost(id) {
  const d = items.find(i => i.id === id); if (!d) return; const x = d.data, ST = { brouillon: ["À valider", "warn"], valide: ["Validé", "mint"], publie: ["Publié", "muted"] }, st = ST[x.status || "brouillon"] || ST.brouillon;
  const w = document.createElement("div"); w.className = "pmodal";
  w.innerHTML = `<div class="fiche" style="max-width:720px" role="dialog" aria-label="Publication"><header><span class="av2 big" style="${isLI(x.channel) ? "background:#0A66C2;color:#fff" : ""}">${I(isLI(x.channel) ? "linkedin" : "mail", 22)}</span><div class="fh"><h3>${esc(x.title || "Publication")}</h3><div class="tags">${netTag(x.channel)}${tg(st[0], st[1])}${x.bestDate ? tg("vers le " + fmtD(x.bestDate), "blue", "calendar") : ""}</div></div><div class="fx noprint">${ib("x", "t-close", "", "Fermer")}</div></header>
  <div style="padding:6px 22px 8px"><p class="post" style="white-space:pre-wrap;line-height:1.55">${esc(x.text || "")}</p>${x.visual ? `<p class="m"><b>Visuel suggéré :</b> ${esc(x.visual)}</p>` : ""}${(x.sources || []).length ? `<div class="tags">${x.sources.map(z => z.url ? `<a class="tg src" href="${esc(z.url)}" target="_blank" rel="noopener">${I("link", 12)}${esc(z.label || z.url)}</a>` : tg(z.label || "source", "muted", "link")).join("")}</div>` : '<p class="m">Aucune source citée : à vérifier avant publication.</p>'}</div>
  <div class="bar noprint" style="padding:8px 22px 20px"><button class="pb pri" data-f="copy">${I("copy", 15)}Copier le texte</button>${isLI(x.channel) ? `<button class="pb" data-f="buf">${I("calendar", 15)}Programmer dans Buffer</button>` : ""}${x.status === "publie" ? "" : `<button class="pb ok" data-f="stat">${x.status === "valide" ? "Marquer publié" : "Valider"}</button>`}<button class="pb" data-f="close">Fermer</button></div></div>`;
  document.body.appendChild(w);
  const close = () => { w.remove(); document.removeEventListener("keydown", kd); }, kd = e => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", kd);
  w.onclick = e => { if (e.target === w) return close(); const a = e.target.closest("[data-act]")?.dataset.act, f = e.target.closest("[data-f]")?.dataset.f;
    if (a === "t-close" || f === "close") close(); else if (f === "copy") copyTxt(x.text || ""); else if (f === "buf") { copyTxt(x.text || ""); window.open("https://publish.buffer.com/", "_blank", "noopener"); toast("Texte copié : collez-le dans Buffer et choisissez la date"); } else if (f === "stat") { const nv = x.status === "valide" ? "publie" : "valide"; put("doc", { status: nv }, id); if (nv === "valide") publishDraft(x); close(); render(true); } };
}
function snoozeTask(id) {
  const t = items.find(i => i.id === id); if (!t) return;
  const add = n => { const x = new Date(); x.setDate(x.getDate() + n); return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); };
  const mon = (8 - new Date().getDay()) % 7 || 7;
  const opts = [["Demain", add(1)], ["Lundi prochain", add(mon)], ["Dans 1 semaine", add(7)], ["Dans 1 mois", add(30)]];
  const w = document.createElement("div"); w.className = "pmodal";
  w.innerHTML = `<div class="fiche" role="dialog" aria-label="Repousser la tâche" style="max-width:420px"><div class="cdlg" style="padding:22px;display:grid;gap:14px"><p style="font-weight:700;font-size:16px;line-height:1.4">Repousser : ${esc(t.data.title)}</p><div class="snz">${opts.map(([l, d]) => `<button class="pb" data-d="${d}">${l}<span class="m">${fmtD(d)}</span></button>`).join("")}</div><div class="bar"><input type="date" data-own min="${add(1)}" aria-label="Autre date" style="flex:1"><button class="pb pri" data-go-own>Valider cette date</button><button class="pb" data-x>Annuler</button></div></div></div>`;
  document.body.appendChild(w);
  const close = () => { w.remove(); document.removeEventListener("keydown", kd); }, kd = e => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", kd);
  const apply = d => { if (!d) return; close(); put("task", { due: d }, id); render(true); toast("Tâche repoussée au " + fmtD(d)); };
  w.onclick = e => { if (e.target === w || e.target.closest("[data-x]")) return close(); const b = e.target.closest("[data-d]"); if (b) return apply(b.dataset.d); if (e.target.closest("[data-go-own]")) apply(w.querySelector("[data-own]").value); };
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

function copyTxt(t, done) {
  const ok = () => { toast("Texte copié"); done && done(); };
  const fb = () => { try { const a = document.createElement("textarea"); a.value = t; a.style.cssText = "position:fixed;opacity:0"; document.body.appendChild(a); a.select(); const r = document.execCommand("copy"); a.remove(); r ? ok() : toast("Copie impossible : sélectionnez le texte à la main"); } catch { toast("Copie impossible : sélectionnez le texte à la main"); } };
  try { navigator.clipboard ? navigator.clipboard.writeText(t).then(ok, fb) : fb(); } catch { fb(); }
}

const SIGLOGO = "https://carewaytransport.fr/photos/careway-logo-horizontal.png";
function mailHtml(body) {
  const e = t => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const lk = t => e(t).replace(/(https?:\/\/[^\s<)]+)/g, '<a href="$1">$1</a>');
  const sig = String(agentCfg().signature || "").split("\n").map(x => x.trim()).filter(Boolean), first = sig[0] ? sig[0].replace(/[.*+?^${}()|[\]\\]/g, "\\$&") : "", m = first ? String(body || "").match(new RegExp("\\n\\s*" + first, "i")) : null, main = m ? body.slice(0, m.index) : String(body || "");
  const paras = main.trim().split(/\n{2,}/).map(x => `<p style="margin:0 0 14px">${lk(x).replace(/\n/g, "<br>")}</p>`).join("");
  const sg = `<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:6px;font-family:Arial,sans-serif;font-size:14px;color:#0B2545"><tr><td><img src="${SIGLOGO}" alt="CareWay" width="170" style="display:block;border:0;margin:0 0 8px"></td></tr>${sig.length ? `<tr><td><b>${e(sig[0])}</b>${sig.slice(1).map(x => "<br>" + (/^[^\s@]+@[^\s@]+$/.test(x) ? `<a href="mailto:${e(x)}">${e(x)}</a>` : e(x))).join("")}${/^https:\/\/([a-z]+\.)?linkedin\.com\//i.test(agentCfg().linkedin || "") ? `<br><a href="${e(agentCfg().linkedin)}">LinkedIn</a>` : ""}</td></tr>` : ""}</table>`;
  return `<div style="font-family:Arial,sans-serif;font-size:14px;color:#0B2545;line-height:1.5">${paras}${sg}</div>`;
}
function approveMail(id) {
  const m = items.find(i => i.id === id); if (!m) return; const d = m.data, pf = PREF();
  if (pf.bridgeUrl && pf.bridgeKey && !(d.attachments || []).length) {
    put("mail", { status: "drafted", via: "pont", draftedAt: new Date().toISOString() }, id);
    fetch(pf.bridgeUrl, { method: "POST", mode: "no-cors", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ key: pf.bridgeKey, to: d.to || "", subject: d.subject || "", body: d.body || "", ...(pf.sigLogo !== false ? { html: mailHtml(d.body) } : {}) }) })
      .then(() => toast("Brouillon envoyé à Gmail"), () => { put("mail", { status: "approved", via: "" }, id); render(true); toast("Le pont Gmail ne répond pas : la routine s'en chargera dans l'heure"); });
    toast("Brouillon en cours de création dans Gmail"); return;
  }
  if (!(d.attachments || []).length) {
    const url = "https://mail.google.com/mail/?" + gmq() + "view=cm&fs=1&to=" + encodeURIComponent(d.to || "") + "&su=" + encodeURIComponent(d.subject || "") + "&body=" + encodeURIComponent(d.body || "");
    if (url.length < 7500) { put("mail", { status: "drafted", via: "compose", draftedAt: new Date().toISOString() }, id); window.open(url, "_blank", "noopener"); toast("Gmail s'ouvre avec le mail prêt : il se range dans vos brouillons"); return; }
  }
  put("mail", { status: "approved" }, id); toast("Mail validé : il arrive dans vos brouillons Gmail au prochain passage");
}
function openMail(id) {
  const m = items.find(i => i.id === id); if (!m) return; const d = m.data, st = MS[d.status || "draft"] || MS.draft, holes = hasHoles(id), noAddr = noTo(id);
  const lk = t => esc(t).replace(/(https?:\/\/[^\s<)]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
  const w = document.createElement("div"); w.className = "pmodal";
  w.innerHTML = `<div class="fiche" style="--c:var(--${st[1]});max-width:760px" role="dialog" aria-label="Mail à ${esc(d.name || d.org || "")}">
  <header><span class="av2 big">${I("mail", 22)}</span><div class="fh"><h3>${esc(d.name || "Destinataire")}</h3><div class="m">${esc(d.org || "")}</div><div class="tags">${tg(st[0], st[1], st[2])}${noAddr ? tg("adresse à trouver", "bad", "alert") : ""}${holes ? tg("champs à compléter", "warn", "edit") : ""}${mailIssues(d).map(x => tg(x, "warn", "alert")).join("")}</div></div><div class="fx noprint">${ib("print", "m-print", id, "Imprimer")}${ib("x", "m-close", id, "Fermer")}</div></header>
  <div class="fgrid"><section class="wide"><h4>${I("send", 14)}À</h4><p>${noAddr ? '<span class="m">Aucune adresse officielle trouvée : le mail ne peut pas partir.</span>' : esc(d.to)}</p></section>
  <section class="wide"><h4>${I("doc", 14)}Objet</h4><p><b>${esc(d.subject || "")}</b></p></section>
  <section class="wide" data-def="1"><h4>${I("mail", 14)}Message</h4><p class="m" style="margin:0 0 8px"><b>À :</b> ${noAddr ? "adresse manquante" : esc(d.to)} · <b>Objet :</b> ${esc(d.subject || "")}</p><p class="post" style="max-height:none">${esc(d.body || "")}</p></section>
  ${(d.attachments || []).length ? `<section class="wide"><h4>${I("doc", 14)}Pièces jointes (${d.attachments.length})</h4><div class="tags">${d.attachments.map(x => tg(x.filename || x.name || "Document", "violet", "doc")).join("")}</div><p class="m">Elles partent avec le mail une fois validé.</p></section>` : ""}
  ${d.why ? `<section class="wide"><h4>${I("link", 14)}Pourquoi cette cible et sources</h4><p>${lk(d.why)}</p></section>` : ""}</div>
  <div class="bar noprint" style="padding:0 18px 18px">${d.status === "sent" || d.status === "drafted" ? "" : `<button class="pb ok" data-f="ok"${noAddr || holes || mailIssues(d).length ? " disabled" : ""}>${I("check", 15)}Valider pour Gmail</button><button class="pb" data-f="edit">${I("edit", 15)}Modifier</button><button class="pb no" data-f="no">${I("x", 15)}Refuser</button>`}${noAddr || holes ? '<span class="m">Complétez l\'adresse et les champs entre crochets pour pouvoir valider.</span>' : mailIssues(d).length ? `<span class="m">À corriger avant validation : ${esc(mailIssues(d).join(", "))}. Cliquez sur Modifier.</span>` : ""}</div></div>`;
  document.body.appendChild(w);
  const close = () => { w.remove(); document.removeEventListener("keydown", kd); }, kd = e => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", kd);
  w.onclick = e => { if (e.target === w) return close(); const a = e.target.closest("[data-act]")?.dataset.act, f = e.target.closest("[data-f]")?.dataset.f;
    if (a === "m-close") close(); else if (a === "m-print") window.print();
    else if (f === "edit") { close(); mailModal(id); }
    else if (f === "ok") { approveMail(id); close(); render(true); }
    else if (f === "no") { put("mail", { status: "rejected" }, id); close(); render(true); } };
}

function openGuide(id) {
  const g = items.find(i => i.id === id); if (!g) return;
  const w = document.createElement("div"); w.className = "pmodal";
  w.innerHTML = `<div class="fiche" style="max-width:720px" role="dialog" aria-label="Guide de style"><header><span class="av2 big" style="--c:var(--gold)">${I("info", 22)}</span><div class="fh"><h3>${esc(g.data.title || "Guide de style")}</h3></div><div class="fx noprint">${ib("x", "g-close", "", "Fermer")}</div></header><div style="padding:6px 22px 22px;white-space:pre-wrap;line-height:1.55">${esc(g.data.body || "")}</div></div>`;
  document.body.appendChild(w);
  const close = () => { w.remove(); document.removeEventListener("keydown", kd); }, kd = e => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", kd);
  w.onclick = e => { if (e.target === w || e.target.closest('[data-act="g-close"]')) close(); };
}
function openStageMenu(btn, id) {
  document.querySelectorAll(".pip-menu").forEach(x => x.remove());
  const c = items.find(i => i.id === id); if (!c) return;
  const m = document.createElement("div"); m.className = "pip-menu"; m.setAttribute("role", "menu");
  m.innerHTML = STAGES.map(([k, l, col]) => `<button type="button" role="menuitem" class="pip-mi${k === c.data.stage ? " on" : ""}" style="--c:var(--${col})" data-k="${k}"><i></i>${l}</button>`).join("");
  document.body.appendChild(m);
  const r = btn.getBoundingClientRect(), mh = m.offsetHeight, top = r.bottom + 6 + mh > innerHeight ? Math.max(8, r.top - mh - 6) : r.bottom + 6;
  m.style.top = top + "px"; m.style.left = Math.max(8, Math.min(r.left, innerWidth - m.offsetWidth - 8)) + "px";
  const close = () => { m.remove(); document.removeEventListener("click", away, true); document.removeEventListener("keydown", kd); }, away = e => { if (!m.contains(e.target)) { e.stopPropagation(); e.preventDefault(); close(); } }, kd = e => { if (e.key === "Escape") close(); };
  setTimeout(() => { document.addEventListener("click", away, true); document.addEventListener("keydown", kd); }, 0);
  m.onclick = e => { const b = e.target.closest("[data-k]"); if (!b) return; close(); if (b.dataset.k !== c.data.stage) { put("contact", { stage: b.dataset.k }, id); toast("Étape changée"); render(true); } };
  m.querySelector(".pip-mi.on, .pip-mi")?.focus();
}
function openComp(id) {
  const c = items.find(i => i.id === id); if (!c) return; const d = c.data;
  const lk = t => esc(t).replace(/(https?:\/\/[^\s<)]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
  const w = document.createElement("div"); w.className = "pmodal";
  w.innerHTML = `<div class="fiche" style="max-width:760px" role="dialog" aria-label="${esc(d.name)}"><header><span class="av2 big">${I("eye", 22)}</span><div class="fh"><h3>${esc(d.name)}</h3><div class="tags">${d.pricing ? tg(d.pricing, "gold", "dollar") : tg("Tarif non renseigné", "muted", "dollar")}${tg("mis à jour " + rel(new Date(c.ts).toISOString()), "muted", "clock")}</div></div><div class="fx noprint">${ib("edit", "c-edit", id, "Modifier")}${ib("x", "c-close", id, "Fermer")}</div></header><div class="fgrid">${docsSection(d)}<section class="wide"><h4>${I("doc", 14)}Fiche</h4><p style="white-space:pre-wrap;line-height:1.6">${lk(d.note || "Aucune note.")}</p></section>${safeUrl(d.url) ? `<section class="wide"><h4>${I("link", 14)}Site</h4><p><a href="${esc(d.url)}" target="_blank" rel="noopener">${esc(d.url)}</a></p></section>` : ""}</div></div>`;
  document.body.appendChild(w);
  const close = () => { w.remove(); document.removeEventListener("keydown", kd); }, kd = e => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", kd);
  w.onclick = e => { if (e.target === w) return close(); const a = e.target.closest("[data-act]")?.dataset.act; if (a === "c-close") close(); else if (a === "c-edit") { close(); openEditor(null, id); } };
}

const AST = { queued: ["Confiée", "gold"], doing: ["En cours", "violet"], done: ["Terminée", "mint"] };
const isReadTask = t => /^(lire|relire|consulter|parcourir|étudier|etudier|examiner|analyser|regarder|écouter|ecouter)\b/i.test((t.data.title || "").trim());
const READ_BRIEF = " TÂCHE DE LECTURE : lis tout de suite le document ou le lien cité (source de la tâche, notes, documents liés), puis crée un document type 'fiche' lié à la tâche (docIds) avec ces 4 parties dans cet ordre : 1) Résumé en 5 lignes max ; 2) Pertinent pour CareWay ? oui, non ou en partie, en une phrase ; 3) Si oui, comment l'utiliser concrètement ; 4) Ce que ça change (priorités, échéances, décisions, concurrents) et actions proposées. Ne crée de nouvelles tâches (verbe d'action) que si c'est vraiment utile et jamais urgentes sans échéance réelle. Mets agentStatus:'done' et agentNote avec la conclusion en une ligne.";
function delegateTask(id, quiet) {
  const t = items.find(i => i.id === id); if (!t) return;
  items.filter(m => !m.deleted && m.kind === "msg" && m.data.taskId === id && m.data.status === "pending").forEach(m => put("msg", { status: "done" }, m.id));
  put("task", { delegated: true, agentStatus: "queued", agentNote: "", delegatedAt: new Date().toISOString() }, id);
  const it = put("msg", { role: "user", text: "Tâche déléguée (id " + id + ") : " + t.data.title + (t.data.due ? ", pour le " + t.data.due : "") + (t.data.notes ? ". Notes : " + t.data.notes : "") + ". Traite-la si tu peux avec les données du Hub, puis mets à jour la tâche avec update_item {agentStatus:'done', agentNote:'résumé de ce que tu as fait'}. Si elle exige le web ou la boîte mail, utilise queue_for_background_agent et mets agentStatus:'doing'. Ne marque jamais un mail comme validé." + (isReadTask(t) ? READ_BRIEF : ""), status: "pending", taskId: id, project: t.data.project, ...((t.data.agent || routeFor((t.data.title || "") + " " + (t.data.notes || ""))) ? { agent: t.data.agent || routeFor((t.data.title || "") + " " + (t.data.notes || "")) } : {}) });
  if (!quiet) { toast("Confiée à l'agent"); render(true); askNow(it); }
}
const NORM = t => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const SRCH = { contact: ["Interlocuteur", "users", d => (d.name || "") + (d.org ? " · " + d.org : ""), i => openFiche(i)], mail: ["Mail", "mail", d => (d.name || d.to || "") + " · " + (d.subject || ""), i => openMail(i)], task: ["Tâche", "check", d => d.title, i => openTask(i)], deadline: ["Échéance", "flag", d => d.label, i => openDeadline(i)], competitor: ["Concurrent", "eye", d => d.name, i => openComp(i)], event: ["Événement", "calendar", d => d.title, i => openEditor(null, i)] };
function openSearch() {
  if (document.querySelector(".pmodal.srch")) return;
  const w = document.createElement("div"); w.className = "pmodal srch";
  w.innerHTML = `<div class="fiche" style="max-width:640px" role="dialog" aria-label="Recherche"><div style="padding:16px 18px"><input class="inp" data-f="q" placeholder="Rechercher un nom, un mail, une organisation, un mot..." style="width:100%;font-size:16px" autocomplete="off"><div data-f="res" style="margin-top:12px;max-height:55vh;overflow:auto"><p class="m">Tapez au moins 2 lettres. Échap pour fermer.</p></div></div></div>`;
  document.body.appendChild(w);
  const q = w.querySelector("[data-f=q]"), res = w.querySelector("[data-f=res]"); q.focus();
  const run = () => {
    const t = NORM(q.value.trim()); if (t.length < 2) { res.innerHTML = '<p class="m">Tapez au moins 2 lettres. Échap pour fermer.</p>'; return; }
    const hit = items.filter(i => !i.deleted && SRCH[i.kind] && NORM(JSON.stringify(i.data)).includes(t)).slice(0, 40);
    res.innerHTML = hit.length ? hit.map(i => { const [l, ic, f] = SRCH[i.kind]; return `<div class="row" data-id="${i.id}" data-k="${i.kind}" style="cursor:pointer"><div class="t">${I(ic in ICONS ? ic : "doc", 15)} <b>${esc(String(f(i.data) || "Sans titre").slice(0, 90))}</b><span class="m"> ${l}</span></div></div>`; }).join("") : '<p class="m">Aucun résultat.</p>';
  };
  q.addEventListener("input", run);
  w.addEventListener("click", e => { if (e.target === w) return w.remove(); const r = e.target.closest("[data-id]"); if (!r) return; w.remove(); SRCH[r.dataset.k][3](r.dataset.id); });
  w.addEventListener("keydown", e => { if (e.key === "Escape") w.remove(); if (e.key === "Enter") w.querySelector("[data-id]")?.click(); });
}
UI.wk = UI.wk || 0;
const evPast = d => { const st = String(d.start || ""); if (!st) return false; if (st.length <= 10) return st < today(); const t = new Date(st).getTime(); return !isNaN(t) && t + evDur(d) * 60000 < Date.now(); };
const evDur = d => Number(d.dur) > 0 ? Number(d.dur) : d.end && String(d.start).length > 10 ? Math.max(15, Math.round((new Date(d.end) - new Date(d.start)) / 60000)) : 60;
const hm = m => pad2(Math.floor(m / 60)) + "h" + pad2(m % 60);
const HERO_SVG = `<svg viewBox="0 0 420 190" aria-hidden="true" role="presentation"><defs><linearGradient id="hsk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbe9c6"/><stop offset="1" stop-color="#f3f1df"/></linearGradient></defs><rect width="420" height="190" fill="url(#hsk)"/><circle cx="330" cy="52" r="26" fill="#f3c969" opacity=".9"/><path d="M0 130 Q70 85 150 118 T300 108 T420 120 V190 H0Z" fill="#c9d8a8"/><path d="M0 150 Q90 112 190 142 T420 138 V190 H0Z" fill="#93ad6f"/><path d="M-10 178 Q130 140 250 160 T430 150 V190 H-10Z" fill="#6f8a47"/><path d="M40 190 Q150 150 240 168 T430 160" stroke="#f5f2e6" stroke-width="10" fill="none" stroke-linecap="round" opacity=".9"/><g transform="translate(168 132)"><rect x="0" y="10" width="62" height="30" rx="6" fill="#fff"/><rect x="40" y="2" width="26" height="38" rx="6" fill="#fff"/><rect x="44" y="8" width="16" height="12" rx="3" fill="#a9cfe6"/><rect x="0" y="30" width="66" height="6" fill="#5b8bb0"/><path d="M20 14v14M13 21h14" stroke="#4f8a3a" stroke-width="5" stroke-linecap="round"/><circle cx="16" cy="42" r="7" fill="#2f3012"/><circle cx="52" cy="42" r="7" fill="#2f3012"/><circle cx="16" cy="42" r="3" fill="#fff"/><circle cx="52" cy="42" r="3" fill="#fff"/></g><g fill="#4f5020"><rect x="46" y="112" width="5" height="26"/><circle cx="48" cy="104" r="16" fill="#6f8a47"/><rect x="368" y="116" width="5" height="26"/><circle cx="370" cy="108" r="18" fill="#7d9a55"/></g></svg>`;
function friseHtml(tl, mn, act) {
  const now = new Date(), sc = UI.hz || "mois", NB = sc === "mois" ? 6 : sc === "trim" ? 4 : 12, step = sc === "trim" ? 3 : 1, lim = sc === "mois" ? 6 : sc === "trim" ? 8 : 4;
  const q0 = Math.floor(now.getMonth() / 3) * 3, base = sc === "trim" ? new Date(now.getFullYear(), q0, 1) : new Date(now.getFullYear(), now.getMonth(), 1);
  const cols = Array.from({ length: NB }, (_, i) => new Date(base.getFullYear(), base.getMonth() + i * step, 1)), key = d => d.getFullYear() * 12 + d.getMonth();
  const by = cols.map(() => []);
  tl.forEach(r => { const dt = new Date(Date.now() + r.n * 864e5), k = key(dt), i = cols.findIndex(c => k >= key(c) && k < key(c) + step); if (i >= 0) by[i].push({ r, dt }); });
  const lab = (c, i) => sc === "trim" ? "T" + (Math.floor(c.getMonth() / 3) + 1) + " " + c.getFullYear() : mn[c.getMonth()] + (c.getMonth() === 0 || i === 0 ? " " + c.getFullYear() : "");
  const SW = [["mois", "6 mois"], ["trim", "Trimestres"], ["an", "12 mois"]];
  const sw = `<div class="hzsw noprint" role="tablist">${SW.map(([k, l]) => `<button type="button" class="${sc === k ? "on" : ""}" data-act="hzset" data-v="${k}">${l}</button>`).join("")}</div>`;
  const item = ({ r, dt }) => `<div class="fe2" ${act(r)} style="--c:var(--${r.c})" role="button" tabindex="0"><time>${dt.getDate()}${sc !== "mois" ? "/" + (dt.getMonth() + 1) : ""}</time><span>${esc(r.t || "")}</span></div>`;
  return sw + `<div class="fz2 fz-${sc}">${cols.map((c, i) => { const open = UI.hx[sc + i], L = open ? by[i] : by[i].slice(0, lim);
    return `<div class="fm2"><div class="fm2-h"><b>${lab(c, i)}</b><span>${by[i].length || ""}</span></div><i class="fm2-dot"></i>${L.map(item).join("") + (by[i].length > lim ? `<button type="button" class="fe2-more" data-act="hzmore" data-k="${sc + i}">${open ? "Voir moins" : "Voir les " + (by[i].length - lim) + " autres"}</button>` : "") || '<p class="m fe2-0">Rien de prévu</p>'}</div>`; }).join("")}</div>`;
}
function heroToday(steps) {
  const sg = String(agentCfg().signature || "").split("\n")[0].trim().split(/\s+/)[0], hi = sg ? "Bonjour " + sg : "Bonjour";
  const f = steps[0], rest = steps.slice(1, 3), tgt = x => x.go ? `data-go="${x.go}"` : `data-act="${x.act}" data-id="${x.id}"`;
  return `<section class="hero"><div class="hero-t"><p class="hero-hi">${esc(hi)}</p><p class="hero-d">${esc(new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" }))}</p>${f ? `<div class="hero-f" style="--c:var(--${f.c})"><span class="hero-k">À faire en premier</span><b>${esc(f.t)}</b><span class="m">${esc(f.s)}</span><button class="pb pri" ${tgt(f)}>${esc(f.l || "Ouvrir")}${I("chevr", 14)}</button></div>` : '<div class="hero-f"><b>Rien d\'urgent aujourd\'hui</b><span class="m">Profitez-en pour avancer sur ce qui compte.</span></div>'}${rest.length ? `<div class="hero-n"><span class="hero-k">Ensuite</span><div class="hero-l">${rest.map((x, n) => `<button type="button" class="hero-c" style="--c:var(--${x.c})" ${tgt(x)}><i>${n + 2}</i><span><b>${esc(x.t)}</b>${x.s ? `<small>${esc(x.s)}</small>` : ""}</span>${I("chevr", 14)}</button>`).join("")}</div></div>` : ""}</div><div class="hero-i">${HERO_SVG.replace("<svg ", '<svg preserveAspectRatio="xMidYMax slice" ')}</div></section>`;
}
let ICS_EVENTS = [], ICS_AT = 0, ICS_ERR = "", ICS_BUSY = false;
function parseIcs(txt, from, to) {
  const lines = String(txt).replace(/\r/g, "").replace(/\n[ \t]/g, "").split("\n"), out = []; let cur = null;
  const unesc = v => String(v || "").replace(/\\n/gi, "\n").replace(/\\,/g, ",").replace(/\\;/g, ";").replace(/\\\\/g, "\\");
  const dt = (v, p) => { const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(v || ""); if (!m) return null; if (!m[4]) return { d: new Date(+m[1], +m[2] - 1, +m[3]), all: true }; return { d: m[7] ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0))) : new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)), all: false }; };
  for (const L of lines) {
    if (L === "BEGIN:VEVENT") cur = {}; else if (L === "END:VEVENT") { if (cur && cur.DTSTART) out.push(cur); cur = null; }
    else if (cur) { const i = L.indexOf(":"); if (i < 0) continue; const k = L.slice(0, i).split(";")[0].toUpperCase(); cur[k] = L.slice(i + 1); if (k === "EXDATE") (cur._ex = cur._ex || []).push(...L.slice(i + 1).split(",").map(x => x.slice(0, 8))); }
  }
  const res = [];
  for (const e of out) {
    const s0 = dt(e.DTSTART), e0 = dt(e.DTEND); if (!s0) continue; const durMs = e0 ? Math.max(15 * 6e4, e0.d - s0.d) : 3600e3, uid = e.UID || e.SUMMARY, rr = e.RRULE ? Object.fromEntries(e.RRULE.split(";").map(x => x.split("="))) : null;
    const push = d => { const ymd8 = d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()); if ((e._ex || []).includes(ymd8)) return; if (d < from || d > to) return; const desc = unesc(e.DESCRIPTION), loc = unesc(e.LOCATION), url = (/https?:\/\/[^\s<>")]+/.exec(loc + " " + desc + " " + (e.URL || "")) || [""])[0]; res.push({ id: "ics:" + uid + ":" + ymd8, ics: true, title: unesc(e.SUMMARY) || "Rendez-vous", start: s0.all ? ymd(d) : ymd(d) + "T" + pad2(d.getHours()) + ":" + pad2(d.getMinutes()), dur: s0.all ? 0 : Math.round(durMs / 6e4), link: url, notes: [loc && !/^https?:/.test(loc) ? "Lieu : " + loc : "", desc].filter(Boolean).join("\n").slice(0, 600) }); };
    if (!rr) { push(s0.d); continue; }
    const step = { DAILY: 1, WEEKLY: 7 }[rr.FREQ], iv = +(rr.INTERVAL || 1), until = rr.UNTIL ? dt(rr.UNTIL.slice(0, 15)) : null, cnt = rr.COUNT ? +rr.COUNT : 9999, days = rr.BYDAY ? rr.BYDAY.split(",").map(x => ["SU", "MO", "TU", "WE", "TH", "FR", "SA"].indexOf(x.slice(-2))) : null; let n = 0;
    if (rr.FREQ === "MONTHLY" || rr.FREQ === "YEARLY") { for (let k = 0; k < 400 && n < cnt; k++) { const d = new Date(s0.d); if (rr.FREQ === "MONTHLY") d.setMonth(d.getMonth() + k * iv); else d.setFullYear(d.getFullYear() + k * iv); if (until && d > until.d) break; n++; push(d); if (d > to) break; } continue; }
    if (!step) { push(s0.d); continue; }
    for (let d = new Date(s0.d); d <= to && n < cnt && (!until || d <= until.d); d.setDate(d.getDate() + 1)) { const wk = Math.floor((d - s0.d) / 864e5 / 7), okDay = rr.FREQ === "DAILY" ? Math.floor((d - s0.d) / 864e5) % iv === 0 : wk % iv === 0 && (days ? days.includes(d.getDay()) : d.getDay() === s0.d.getDay()); if (okDay) { n++; push(new Date(d)); } }
  }
  return res.sort((a, b) => a.start.localeCompare(b.start));
}
async function loadIcs(force) {
  const url = String(agentCfg().icsUrl || "").trim().replace(/^webcal:/i, "https:"); if (!/^https:\/\//i.test(url)) { ICS_EVENTS = []; return; }
  if (ICS_BUSY || (!force && Date.now() - ICS_AT < 300000)) return; ICS_BUSY = true;
  try { const r = await fetch(url, { cache: "no-store" }); if (!r.ok) throw new Error("http " + r.status); const t = await r.text(); const from = new Date(); from.setDate(from.getDate() - 14); const to = new Date(); to.setDate(to.getDate() + 120); ICS_EVENTS = parseIcs(t, from, to); ICS_ERR = ""; ICS_AT = Date.now(); try { sessionStorage.setItem("rph.ics", JSON.stringify(ICS_EVENTS)); } catch { /* cache indisponible */ } }
  catch (e) { ICS_ERR = String(e.message || e); ICS_AT = Date.now() - 240000; try { ICS_EVENTS = JSON.parse(sessionStorage.getItem("rph.ics") || "[]"); } catch { ICS_EVENTS = []; } }
  ICS_BUSY = false; render(true, true);
}
const allEvents = () => { const mine = of("event").filter(inProj), seen = new Set(mine.map(e => (e.data.title || "").toLowerCase() + String(e.data.start || "").slice(0, 16))); return [...mine, ...ICS_EVENTS.filter(x => !HIDDEN.has(x.id) && !seen.has(x.title.toLowerCase() + x.start.slice(0, 16))).map(x => ({ id: x.id, kind: "event", ts: 0, data: x }))]; };
const edtRows = () => { const d = items.find(i => !i.deleted && i.kind === "doc" && i.data.type === "edt"); return d && Array.isArray(d.data.rows) ? d.data.rows : []; };
const ALT = [["2026-10-05", "2026-11-15"], ["2026-12-14", "2027-01-17"], ["2027-02-15", "2027-05-02"], ["2027-05-31", "2027-08-31"]];
function feries(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1;
  const E0 = new Date(y, mo - 1, da), pl = n => { const x = new Date(E0); x.setDate(x.getDate() + n); return ymd(x); };
  return [[y + "-01-01", "Jour de l'an"], [pl(1), "Lundi de Pâques"], [y + "-05-01", "Fête du travail"], [y + "-05-08", "Victoire 1945"], [pl(39), "Ascension"], [pl(50), "Lundi de Pentecôte"], [y + "-07-14", "Fête nationale"], [y + "-08-15", "Assomption"], [y + "-11-01", "Toussaint"], [y + "-11-11", "Armistice"], [y + "-12-25", "Noël"]];
}
let AUTO = null;
function autoDays() {
  if (AUTO) return AUTO; const out = [], fer = new Map([...feries(2026), ...feries(2027)]);
  fer.forEach((n, d) => out.push({ id: "fe" + d, kind: "ferie", date: d, title: "Férié : " + n }));
  for (let t = new Date(2026, 8, 1); t < new Date(2027, 8, 2); t.setDate(t.getDate() + 1)) {
    const d = ymd(t), wd = t.getDay(); if (wd === 0 || wd === 6 || fer.has(d) || !ALT.some(([a, b]) => d >= a && d <= b)) continue;
    out.push({ id: "wk" + d + "a", kind: "work", date: d, title: "Docaposte", start: d + "T09:00", end: d + "T12:00" }, { id: "wk" + d + "b", kind: "work", date: d, title: "Docaposte", start: d + "T13:00", end: d + "T17:00" });
  }
  return (AUTO = out);
}
const edtEvents = () => {
  const rows = edtRows(), cd = new Set(rows.map(r => r.s.slice(0, 10)));
  const mk = (id, d) => ({ id, kind: "event", ts: 0, data: { ics: true, course: true, ...d } });
  return [...rows.map(r => mk("cr" + r.s + r.t.length, { kind: "cours", title: r.t.replace(/\s*\((CM|TD|TP)\)\s*$/, ""), ct: (r.t.match(/\((CM|TD|TP)\)\s*$/) || [])[1] || "", exam: !!r.x || /examen|partiel|[ée]preuve/i.test(r.t), start: r.s, end: r.e, dur: Math.max(15, Math.round((new Date(r.e) - new Date(r.s)) / 60000)), who: r.p || "", room: r.l || "", notes: (r.l ? "Salle : " + r.l + "\n" : "") + (r.p ? "Enseignant : " + r.p + "\n" : "") + (r.x ? "EXAMEN. " : "") + "Cours ISIS FIA5 (emploi du temps importé)" })),
    ...autoDays().filter(x => x.kind === "ferie" || !cd.has(x.date)).map(x => x.kind === "ferie" ? mk(x.id, { kind: "ferie", title: x.title, start: x.date, notes: "Jour férié" }) : mk(x.id, { kind: "work", title: x.title, start: x.start, end: x.end, dur: Math.round((new Date(x.end) - new Date(x.start)) / 60000), notes: "Période en entreprise, 9 h à 12 h et 13 h à 17 h." }))].filter(e => !HIDDEN.has(e.id));
};
const hmin = s => Number(s.slice(11, 13)) * 60 + Number(s.slice(14, 16));
function dayLoad(date) {
  const W0 = 480, W1 = 1080, iv = [], add = (a, b) => { a = Math.max(a, W0); b = Math.min(b, W1); if (b > a) iv.push([a, b]); };
  let cours = 0, work = 0; edtEvents().filter(e => e.data.start.length > 10 && e.data.start.slice(0, 10) === date).forEach(e => { const m = Math.max(0, Math.min(hmin(e.data.end), W1) - Math.max(hmin(e.data.start), W0)); add(hmin(e.data.start), hmin(e.data.end)); if (e.data.kind === "work") work += m; else cours += m; });
  allEvents().filter(e => !e.data.course && String(e.data.start || "").length > 10 && e.data.start.slice(0, 10) === date).forEach(e => { const m = hmin(e.data.start); add(m, m + evDur(e.data)); });
  iv.sort((a, b) => a[0] - b[0]); let busy = 0, end = W0; iv.forEach(([a, b]) => { if (b > end) { busy += b - Math.max(a, end); end = b; } });
  const tk = of("task").filter(inProj).filter(t => !t.data.done && !t.data.dropped && t.data.due === date && !bgTask(t)).length, tmin = tk * 30;
  const pct = Math.round((busy + tmin) / 6), free = Math.max(0, 600 - busy - tmin), lv = pct < 60 ? ["Légère", "mint"] : pct < 85 ? ["Chargée", "gold"] : ["Saturée", "coral"];
  return { pct, busy, cours, work, rdv: busy - cours - work, tk, tmin, free, lab: lv[0], c: lv[1] };
}
const durH = m => { m = Math.round(m / 15) * 15; return Math.floor(m / 60) + " h" + (m % 60 ? " " + pad2(m % 60) : ""); };
function loadCard(date) {
  const L = dayLoad(date); if (!L.busy && !L.tk) return "";
  return `<section class="pc loadc noprint" style="--c:var(--${L.c})"><h3>${I("clock", 16)}Ma journée de 8 h à 18 h<span class="n">${L.pct} %</span></h3><div class="lbar"><i style="width:${Math.min(100, L.pct)}%"></i></div><p class="m"><b>${L.lab}</b> · ${L.work ? "Docaposte " + durH(L.work) + " · " : ""}cours ${durH(L.cours)} · rendez-vous ${durH(Math.max(0, L.rdv))} · ${L.tk} tâche${L.tk > 1 ? "s" : ""} (environ ${durH(L.tmin)}) · temps libre ${durH(L.free)}</p></section>`;
}
function weekGrid(compact) {
  const ws = Number(PREF().weekStart || 1), t0 = new Date(); t0.setHours(0, 0, 0, 0); t0.setDate(t0.getDate() - ((t0.getDay() - ws + 7) % 7) + 7 * UI.wk);
  const days = Array.from({ length: 7 }, (_, k) => { const d = new Date(t0); d.setDate(t0.getDate() + k); return d; }).filter(d => PREF().weekends !== false || (d.getDay() !== 0 && d.getDay() !== 6));
  const evs = allEvents().concat(edtEvents()), td = today();
  const onDay = d => evs.filter(e => String(e.data.start || "").slice(0, 10) === ymd(d));
  const timed = e => String(e.data.start || "").length > 10;
  let h0 = 8, h1 = 19;
  days.forEach(d => onDay(d).filter(timed).forEach(e => { const m = Number(e.data.start.slice(11, 13)) * 60 + Number(e.data.start.slice(14, 16)); h0 = Math.min(h0, Math.floor(m / 60)); h1 = Math.max(h1, Math.ceil((m + evDur(e.data)) / 60)); }));
  const PX = compact ? 44 : 64, H = (h1 - h0) * PX, title = days[0].toLocaleDateString("fr-FR", { day: "numeric", month: "short" }) + " au " + days[days.length - 1].toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
  const col = d => { const es = onDay(d).filter(timed).sort((a, b) => a.data.start.localeCompare(b.data.start)), lanes = [];
    const blocks = es.map(e => { const m = Number(e.data.start.slice(11, 13)) * 60 + Number(e.data.start.slice(14, 16)), du = evDur(e.data), vis = Math.max(du, 52 / PX * 60); let l = lanes.findIndex(end => end <= m); if (l < 0) { l = lanes.length; lanes.push(0); } lanes[l] = m + vis; return { e, m, du, vis, l }; });
    let ce = -1, cl = [], cs = []; blocks.forEach(b => { if (b.m >= ce && cs.length) { cl.push(cs); cs = []; } cs.push(b); ce = Math.max(ce, b.m + b.vis); }); if (cs.length) cl.push(cs);
    cl.forEach(c => { const n = Math.max(...c.map(b => b.l)) - Math.min(...c.map(b => b.l)) + 1, l0 = Math.min(...c.map(b => b.l)); c.forEach(b => { b.n = n; b.l -= l0; }); });
    return blocks.map(({ e, m, du, l, n }) => `<div class="wge${e.data.course ? " cr" : ""}${evPast(e.data) ? " past" : ""}" style="--c:${evTyp(e.data)[1]};top:${(m / 60 - h0) / (h1 - h0) * 100}%;height:${du / 60 / (h1 - h0) * 100}%;min-height:52px;left:calc(${l * 100 / n}% + 2px);width:calc(${100 / n}% - 4px)" data-act="oev" data-id="${e.id}" role="button" tabindex="0" title="${esc(e.data.title)} (${hm(m)} à ${hm(m + du)})">${e.data.course ? `<span class="cts">${e.data.ct ? `<i class="ctc">${e.data.ct}</i>` : ""}${e.data.exam ? '<i class="ctc ex">Examen</i>' : ""}</span>` : ""}<b>${esc(e.data.title)}</b><small>${hm(m)}${e.data.room ? " · salle " + esc(e.data.room) : ""}${safeUrl(e.data.link) ? " " + I("video", 11) : ""}</small>${e.data.who && (du >= 75 || e.data.course) ? `<span>${esc(e.data.who)}</span>` : ""}</div>`).join(""); };
  const dayTasks = d => { const k = ymd(d), tk = of("task").filter(inProj).filter(t => !t.data.done && !t.data.dropped && t.data.due === k && !bgTask(t)), dl = of("deadline").filter(inProj).filter(x => !x.data.done && x.data.date === k); return tk.slice(0, 4).map(t => `<div class="wge ad tkc" style="--c:${taskTyp(t)[1]}" data-act="otask" data-id="${t.id}" role="button" tabindex="0" title="${esc(t.data.title)}">${esc(t.data.title)}</div>`).join("") + dl.map(x => `<div class="wge ad tkc" style="--c:${TYP.dl[1]}" data-act="odl" data-id="${x.id}" role="button" tabindex="0">${esc(x.data.label)}</div>`).join("") + (tk.length > 4 ? `<small class="tkmore">+ ${tk.length - 4} autre${tk.length - 4 > 1 ? "s" : ""}</small>` : ""); };
  const allDay = d => dayTasks(d) + onDay(d).filter(e => !timed(e)).map(e => `<div class="wge ad${evPast(e.data) ? " past" : ""}" data-act="oev" data-id="${e.id}" role="button" tabindex="0">${esc(e.data.title)}</div>`).join("");
  return `<div class="pc wg"><div class="bar noprint" style="margin:0 0 8px;justify-content:space-between"><h3 style="margin:0">${I("calendar", 16)}Semaine du ${title}</h3><span class="bar" style="margin:0"><button class="pb sm" data-act="wkn" data-v="-1" aria-label="Semaine précédente">${I("chevl", 14)}</button><button class="pb sm" data-act="wkn" data-v="0">Cette semaine</button><button class="pb sm" data-act="wkn" data-v="1" aria-label="Semaine suivante" >${I("chevr", 14)}</button></span></div>
  <div class="wgs"><div class="wgh" style="grid-template-columns:44px repeat(${days.length},minmax(0,1fr))"><span></span>${days.map(d => `<div class="${ymd(d) === td ? "now" : ""}"><b>${d.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric" })}</b>${(() => { const L = dayLoad(ymd(d)); return L.busy || L.tk ? `<small class="ld" style="--c:var(--${L.c})" title="Charge de 8 h à 18 h : ${L.lab}">${L.pct} %</small>` : ""; })()}${allDay(d)}</div>`).join("")}</div>
  <div class="wgb" style="grid-template-columns:44px repeat(${days.length},minmax(0,1fr));min-height:${H}px"><div class="wgt">${Array.from({ length: h1 - h0 }, (_, i) => `<span style="top:calc(${i / (h1 - h0) * 100}% - 7px)">${pad2(h0 + i)}h</span>`).join("")}</div>${days.map(d => `<div class="wgc${ymd(d) === td ? " now" : ""}" style="background-size:100% ${100 / (h1 - h0)}%">${col(d)}</div>`).join("")}</div></div></div>`;
}
const pickFile = (cb) => { const inp = document.createElement("input"); inp.type = "file"; inp.onchange = () => { const fl = inp.files[0]; if (!fl) return; if (fl.size > 4 * 1024 * 1024) { toast(fl.name + " dépasse 4 Mo"); return; } const r = new FileReader(); r.onload = () => cb({ name: fl.name, mime: fl.type || "application/octet-stream", size: fl.size, b64: String(r.result).split(",")[1] || "" }); r.readAsDataURL(fl); }; inp.click(); };
function openEvent(id) {
  const t = items.find(i => i.id === id) || allEvents().find(i => i.id === id) || edtEvents().find(i => i.id === id); if (!t) return; const d = t.data, timedE = String(d.start || "").length > 10, m = timedE ? Number(d.start.slice(11, 13)) * 60 + Number(d.start.slice(14, 16)) : 0, du = evDur(d);
  const w = document.createElement("div"); w.className = "pmodal";
  w.innerHTML = `<div class="fiche" style="--c:var(--blue);max-width:620px" role="dialog" aria-label="Rendez-vous"><header><span class="av2 big">${I("calendar", 22)}</span><div class="fh"><h3>${esc(d.title)}</h3><div class="tags">${tg(fmtD(d.start), "muted", "calendar")}${timedE ? tg(hm(m) + " à " + hm(m + du) + " · " + du + " min", "blue", "clock") : tg("journée entière", "muted")}</div></div><div class="fx noprint">${d.ics ? "" : ib("edit", "e-edit", id, "Modifier")}${d.course ? "" : ib("trash", "e-del", id, "Supprimer")}${ib("x", "e-close", id, "Fermer")}</div></header>
  <div class="fgrid">${safeUrl(d.link) ? `<section class="wide"><h4>${I("video", 14)}Lien</h4><div class="row"><div class="t"><b style="word-break:break-all">${esc(d.link)}</b></div><a class="pb pri sm" href="${esc(d.link)}" target="_blank" rel="noopener">${I("video", 14)}Rejoindre</a></div></section>` : ""}
  ${!safeUrl(d.link) && !d.ics && (d.start || "") >= today() ? `<section class="wide noprint"><h4>${I("video", 14)}Lien de visio</h4><p class="m">Aucun lien. Un Google Meet est créé automatiquement par l'agent, sans invité.</p><div class="bar" style="margin:6px 0 0"><button class="pb sm" data-act="e-meet">${I("video", 14)}Créer un lien Google Meet</button></div></section>` : ""}
  ${(d.start || "").slice(0, 10) <= today() ? `<section class="wide noprint"><h4>${I("edit", 14)}Compte rendu</h4><p class="m">Après la réunion, entrez vos notes : tout est remis en ordre et rangé dans les fiches.</p><div class="bar" style="margin:6px 0 0"><button class="pb pri sm" data-act="e-notes">${I("edit", 14)}Mes notes de réunion</button></div></section>` : ""}
  ${docsBlock(d)}
  ${d.who ? `<section class="wide"><h4>${I("users", 14)}Participants</h4><p>${esc(d.who)}</p></section>` : ""}
  <section class="wide"><h4>${I("doc", 14)}Informations</h4><p>${esc(d.notes || "Aucune remarque.").replace(/\n/g, "<br>")}</p></section>
  ${d.src ? `<section class="wide"><h4>${I("mail", 14)}Source</h4>${d.src.id ? `<a class="pb sm" href="${gmBase()}${encodeURIComponent(d.src.id)}" target="_blank" rel="noopener">${I("mail", 14)}${esc(d.src.label || "Ouvrir le mail")}</a>` : `<div class="tags">${srcChip(d.src)}</div>`}</section>` : ""}</div></div>`;
  document.body.appendChild(w);
  const close = () => { w.remove(); document.removeEventListener("keydown", kd); }, kd = e => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", kd);
  w.onclick = e => { if (e.target === w) return close(); if (e.target.closest("[data-f=attach]")) { pickFile(a => { const dd = put("doc", { type: "fichier", name: a.name, mime: a.mime, size: a.size, b64: a.b64, folder: "Fichiers reçus", project: curProj() }); linkDoc(t.id, dd.id); toast(a.name + " joint au rendez-vous"); w.remove(); document.removeEventListener("keydown", kd); openEvent(id); }); return; } const b = e.target.closest("[data-act]"); if (!b) return; if (b.dataset.act === "aropen") { armOpen(b.dataset.id); return; } if (b.dataset.act === "e-notes") { close(); openMeetingNotes(id); return; } if (b.dataset.act === "e-meet") { put("msg", { role: "user", text: "Crée un lien Google Meet pour ce rendez-vous du Hub (id " + id + ", « " + d.title + " », " + d.start + (d.who ? ", avec " + d.who : "") + ") : suis la règle LIENS DE VISIO (événement Google Agenda avec Meet, sans invité), puis renseigne le lien dans ce rendez-vous.", status: "pending", urgent: true, agent: "lia", project: curProj() }); toast("Demande envoyée : le lien Meet arrive au prochain passage, dans l'heure"); close(); return; } if (b.dataset.act === "e-close") close(); else if (b.dataset.act === "e-del") { close(); quickDel(id); } else if (b.dataset.act === "e-edit") { close(); openEditor(null, id); } };
}
function networkHtml(cs) {
  const byId = new Map(cs.map(c => [c.id, c])), E = new Map();
  const addE = (a, b, label, kind) => { if (a === b || !byId.has(a) || !byId.has(b)) return; const k = [a, b].sort().join("|") + "|" + kind + "|" + label; if (!E.has(k)) E.set(k, { a, b, label, kind }); };
  cs.forEach(c => (c.data.links || []).forEach(l => { if (!l.inverse) addE(c.id, l.id, l.label, "lien"); }));
  items.filter(i => !i.deleted && i.kind === "doc" && i.data.meeting).forEach(m => { const ps = (m.data.people || []).filter(x => byId.has(x)); for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) addE(ps[i], ps[j], "même réunion", "reunion"); });
  const edges = [...E.values()], deg = new Map(); edges.forEach(e => { deg.set(e.a, (deg.get(e.a) || 0) + 1); deg.set(e.b, (deg.get(e.b) || 0) + 1); });
  const nodes = cs.filter(c => deg.has(c.id)).sort((x, y) => String(x.data.org || "").localeCompare(String(y.data.org || "")) || fullName(x.data).localeCompare(fullName(y.data)));
  const alone = cs.length - nodes.length;
  if (!nodes.length) return `<div class="empty">Aucun lien pour le moment. Entrez vos notes après une réunion (bouton « Notes de réunion ») : les personnes citées et leurs liens apparaissent ici.${alone ? " " + alone + " interlocuteur(s) sans lien." : ""}</div>`;
  const W = 900, H = 560, cx = W / 2, cy = H / 2, R = Math.min(W, H) / 2 - 80, pos = new Map();
  nodes.forEach((c, i) => { const a = -Math.PI / 2 + (i / nodes.length) * Math.PI * 2; pos.set(c.id, { x: cx + R * 1.25 * Math.cos(a), y: cy + R * Math.sin(a), a }); });
  const svgE = edges.map(e => { const p = pos.get(e.a), q = pos.get(e.b); if (!p || !q) return ""; const mx = (p.x + q.x) / 2 + (cx - (p.x + q.x) / 2) * .25, my = (p.y + q.y) / 2 + (cy - (p.y + q.y) / 2) * .25; const nmA = fullName(byId.get(e.a).data), nmB = fullName(byId.get(e.b).data); return `<path d="M${p.x.toFixed(1)},${p.y.toFixed(1)} Q${mx.toFixed(1)},${my.toFixed(1)} ${q.x.toFixed(1)},${q.y.toFixed(1)}" fill="none" stroke="var(--${e.kind === "lien" ? "violet" : "muted"})" stroke-width="${e.kind === "lien" ? 2.2 : 1.2}"${e.kind === "lien" ? "" : ' stroke-dasharray="4 4"'} opacity=".75"><title>${esc(nmA + " : " + e.label + " : " + nmB)}</title></path>`; }).join("");
  const svgN = nodes.map(c => { const p = pos.get(c.id), col = CT_COL[ctGroup(c)] || "muted", right = Math.cos(p.a) >= 0, nm = fullName(c.data); return `<g data-act="ofiche" data-id="${c.id}" style="cursor:pointer" tabindex="0" role="button" aria-label="${esc(nm)}"><circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${10 + Math.min(8, (deg.get(c.id) || 0) * 2)}" fill="var(--${col})" stroke="var(--bg)" stroke-width="3"/><text x="${(p.x + (right ? 20 : -20)).toFixed(1)}" y="${(p.y - 2).toFixed(1)}" text-anchor="${right ? "start" : "end"}" font-size="13" font-weight="700" fill="currentColor">${esc(nm)}</text><text x="${(p.x + (right ? 20 : -20)).toFixed(1)}" y="${(p.y + 13).toFixed(1)}" text-anchor="${right ? "start" : "end"}" font-size="11" fill="var(--muted)">${esc(String(c.data.org || "").slice(0, 28))}</text></g>`; }).join("");
  const rows = edges.filter(e => e.kind === "lien").map(e => { const A = byId.get(e.a), B = byId.get(e.b); return `<div class="row"><div class="t"><b>${esc(fullName(A.data))} <span class="m">${esc(e.label)}</span> ${esc(fullName(B.data))}</b></div></div>`; }).join("");
  return `<div class="netw"><svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Carte des acteurs et de leurs liens">${svgE}${svgN}</svg></div><div class="tags noprint" style="margin:8px 0">${tg("trait plein : lien noté", "violet")}${tg("pointillé : même réunion", "muted")}${alone ? tg(alone + " sans lien", "muted") : ""}</div>${rows ? `<h4 style="margin:10px 0 4px">Liens enregistrés</h4>${rows}` : ""}`;
}
function openMeetingNotes(eid) {
  const td = today(), from = new Date(Date.now() - 21 * 864e5).toISOString().slice(0, 10);
  const evs = allEvents().filter(e => { const d0 = String(e.data.start || "").slice(0, 10); return d0 <= td && d0 >= from; }).sort((a, b) => String(b.data.start).localeCompare(String(a.data.start)));
  const sel0 = eid || (evs[0] && evs[0].id) || "";
  const lab = e => { const q = String(e.data.start || ""); return new Date(q.slice(0, 10) + "T12:00").toLocaleDateString("fr-FR", { day: "numeric", month: "short" }) + (q.length > 10 ? " · " + q.slice(11, 16).replace(":", "h") : "") + " · " + e.data.title; };
  const w = document.createElement("div"); w.className = "pmodal";
  w.innerHTML = `<div class="fiche" style="max-width:680px;--c:var(--mint)" role="dialog" aria-label="Notes de réunion"><header><span class="av2 big">${I("edit", 22)}</span><div class="fh"><h3>Notes de réunion</h3><div class="m">Écrivez en vrac, comme ça vient. L'agent remet en ordre, retient l'essentiel, met à jour les fiches des personnes citées, crée les tâches et relie les acteurs.</div></div></header>
  <div class="fgrid"><section class="wide"><label class="m">Quelle réunion ?</label><select class="inp" data-f="ev" style="width:100%"><option value="">Autre réunion (non planifiée)</option>${evs.map(e => `<option value="${e.id}"${e.id === sel0 ? " selected" : ""}>${esc(lab(e))}</option>`).join("")}</select>
  <input class="inp" data-f="title" placeholder="Titre de la réunion (si autre réunion)" style="width:100%;margin-top:8px;display:${sel0 ? "none" : "block"}">
  <label class="m" style="margin-top:10px;display:block">Vos notes</label><textarea class="inp" data-f="notes" placeholder="Qui était là, ce qui a été dit, ce qui est décidé, ce que chacun doit faire, qui recommande qui…" style="width:100%;min-height:240px"></textarea></section></div>
  <div class="bar noprint" style="padding:0 18px 16px"><button class="pb pri" data-f="go">${I("check", 15)}Mettre en ordre</button><button class="pb" data-f="x">Annuler</button></div></div>`;
  document.body.appendChild(w);
  const g = k => w.querySelector(`[data-f="${k}"]`);
  g("ev").onchange = () => { g("title").style.display = g("ev").value ? "none" : "block"; };
  w.addEventListener("click", e => {
    const f = e.target.closest("[data-f]")?.dataset.f; if (e.target === w || f === "x") return w.remove();
    if (f !== "go") return;
    const notes = g("notes").value.trim(); if (notes.length < 15) { toast("Écrivez au moins quelques lignes"); return; }
    const ev = evs.find(x => x.id === g("ev").value), label = ev ? ev.data.title : (g("title").value.trim() || "Réunion"), date = ev ? String(ev.data.start).slice(0, 10) : td;
    const text = "Compte rendu de réunion à traiter : fais un seul appel à save_meeting_notes. Réunion : " + label + ". Date : " + date + (ev && ev.data.who ? ". Participants prévus : " + ev.data.who : "") + (ev ? ". event_id : " + ev.id : "") + ".\nNotes brutes :\n" + notes.slice(0, 9000);
    const it = put("msg", { role: "user", text, status: "pending", project: curProj(), agent: "scribe", meeting: true, raw: notes.slice(0, 9000), eventId: ev ? ev.id : undefined, shown: "Notes de réunion : " + label });
    // traitement sur place : pas de redirection vers la messagerie
    const box = w.querySelector(".fiche"), t0 = Date.now() - 2000, back = box.innerHTML;
    box.innerHTML = `<header><span class="av2 big">${I("edit", 22)}</span><div class="fh"><h3>Mise en ordre en cours…</h3><div class="m">Quelques secondes. Vous pouvez fermer cette fenêtre : le compte rendu sera rangé dans Documents > Commercial > Comptes rendus.</div></div></header><div class="fgrid"><section class="wide"><div class="progx"><i></i></div></section></div>`;
    const fail = msg => { box.innerHTML = `<header><span class="av2 big">${I("x", 22)}</span><div class="fh"><h3>Pas enregistré</h3><div class="m">${esc(msg)} Vos notes sont gardées.</div></div></header><div class="bar noprint" style="padding:8px 18px 16px"><button class="pb pri" data-f="retry">Réessayer</button><button class="pb" data-f="x">Fermer</button></div>`; };
    const show = () => {
      const doc = items.filter(i => !i.deleted && i.kind === "doc" && i.data.meeting && i.ts >= t0).sort((a, b) => b.ts - a.ts)[0];
      if (!doc) return fail("Le compte rendu n'a pas pu être créé.");
      const d = doc.data, ppl = (d.people || []).map(id => items.find(i => i.id === id)).filter(Boolean), tk = (d.taskIds || []).length;
      box.innerHTML = `<header><span class="av2 big">${I("check", 22)}</span><div class="fh"><h3>Compte rendu prêt</h3><div class="m">${esc(d.title)}</div></div></header><div class="fgrid"><section class="wide"><h4>${I("doc", 14)}Ce qui est retenu</h4><p>${esc(d.summary || "")}</p></section>
      <section class="wide"><h4>${I("folder" in ICONS ? "folder" : "doc", 14)}Où le trouver</h4><div class="row"><div class="t"><b>Compte rendu</b><span class="m">Documents > Commercial > Comptes rendus</span></div><button class="pb pri sm" data-f="odoc">Ouvrir</button></div>
      ${ppl.map(p => `<div class="row"><div class="t"><b>${esc(fullName(p.data) || p.data.name)}</b><span class="m">Fiche mise à jour (onglet Chronologie)</span></div><button class="pb sm" data-f="ofi" data-i="${p.id}">Ouvrir</button></div>`).join("")}
      ${tk ? `<div class="row"><div class="t"><b>${tk} tâche${tk > 1 ? "s" : ""} créée${tk > 1 ? "s" : ""}</b><span class="m">Pilotage > Aujourd'hui > Mes tâches</span></div></div>` : ""}
      ${(d.unknownPeople || []).length ? `<p class="m">Pas encore dans le Hub : ${esc(d.unknownPeople.join(", "))}.</p>` : ""}</section></div><div class="bar noprint" style="padding:0 18px 16px"><button class="pb" data-f="x">Fermer</button></div>`;
      box.onclick = ev => { const b = ev.target.closest("[data-f]"); if (!b) return; if (b.dataset.f === "x") w.remove(); else if (b.dataset.f === "odoc") { w.remove(); armOpen(doc.id); } else if (b.dataset.f === "ofi") { w.remove(); openFiche(b.dataset.i); } };
      render(true);
    };
    (async () => {
      try {
        if (!(CFG.sb && SESSION)) throw new Error("Hors connexion.");
        await sbPush([it]); if (!(await sbFresh())) throw new Error("Session expirée.");
        const r = await fetch(fnUrl(), { method: "POST", headers: sbH(), body: JSON.stringify({ message_id: it.id, agent_name: "Maysilee" }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error ? "Erreur : " + j.error + "." : "Erreur " + r.status + ".");
        await sbPull(); show();
      } catch (e) { fail(String(e.message || e)); }
    })();
    box.onclick = ev => { const b = ev.target.closest("[data-f]"); if (!b) return; if (b.dataset.f === "x") w.remove(); else if (b.dataset.f === "retry") { box.innerHTML = back; box.onclick = null; g("notes").value = notes; g("ev").value = ev ? ev.id : ""; g("title").style.display = ev ? "none" : "block"; g("ev").onchange = () => { g("title").style.display = g("ev").value ? "none" : "block"; }; } };
  });
}
function openRecap() {
  const w = document.createElement("div"); w.className = "pmodal";
  w.innerHTML = `<div class="fiche" style="max-width:560px" role="dialog" aria-label="Résumer une visio"><header><span class="av2 big">${I("chat", 22)}</span><div class="fh"><h3>Résumer une visio</h3><div class="m">Collez le lien de l'enregistrement. L'agent prépare le résumé puis un brouillon de mail de récap.</div></div></header>
  <div class="fgrid"><section class="wide"><label class="m">Lien de l'enregistrement</label><input class="inp" data-f="url" placeholder="https://..." style="width:100%"><label class="m" style="margin-top:10px;display:block">Avec qui (facultatif)</label><input class="inp" data-f="who" placeholder="Nom de l'interlocuteur" style="width:100%"><label class="m" style="margin-top:10px;display:block">Notes ou transcription (facultatif, améliore beaucoup le résultat)</label><textarea class="inp" data-f="notes" rows="5" style="width:100%"></textarea></section></div>
  <div class="bar noprint" style="padding:0 18px 16px"><button class="pb pri" data-f="go">${I("check", 15)}Déléguer</button><button class="pb" data-f="x">Annuler</button></div></div>`;
  document.body.appendChild(w);
  w.addEventListener("click", e => {
    const f = e.target.closest("[data-f]")?.dataset.f; if (e.target === w || f === "x") return w.remove();
    if (f !== "go") return;
    const g = k => w.querySelector(`[data-f="${k}"]`).value.trim(), url = g("url"), notes = g("notes"); if (!url && !notes) { toast("Ajoutez un lien ou des notes"); return; }
    const it = put("msg", { role: "user", status: "pending", project: curProj(), agent: "lia", urgent: true, text: "Résumé de visio à déléguer. Enregistrement : " + (url || "aucun lien") + (g("who") ? ". Interlocuteur : " + g("who") : "") + (notes ? ". Notes ou transcription fournies : " + notes : "") + ". Récupère le contenu (transcription, document Drive, notes) avec les connecteurs disponibles. Si tu ne peux pas lire la vidéo et qu'il n'y a pas de transcription, dis-le clairement et demande-moi les notes, sans rien inventer. Sinon rédige un résumé court (décisions, actions, dates), puis un brouillon de mail de récap (cat reponse, dans le style de cet interlocuteur, tu ou vous selon la fiche, sans rien inventer) à valider dans Mails à valider." });
    w.remove(); toast("Confié à l'agent"); render(true); askNow(it);
  });
}
function decideTask(id, label, other) {
  const t = items.find(i => i.id === id); if (!t) return;
  put("task", { chosen: label, delegated: true, agentStatus: "queued", delegatedAt: new Date().toISOString() }, id);
  put("msg", { role: "user", text: "Décision prise (tâche id " + id + ") : " + t.data.title + ". Mon choix : « " + label + " »" + (other ? " (réponse libre, à reprendre telle quelle)" : "") + ". Rédige maintenant le brouillon de mail de réponse avec ce choix, dans le style propre à cet interlocuteur, sans rien inventer de plus que ce choix et le contenu du mail reçu. Enregistre-le comme brouillon à valider (jamais envoyé), puis mets la tâche à jour avec agentStatus:'done' et agentNote:'brouillon prêt'.", status: "pending", taskId: id, urgent: true, agent: "lia", project: t.data.project });
  toast("Choix enregistré : l'agent rédige le brouillon"); render(true);
}
function openDeadline(id) {
  const t = items.find(i => i.id === id); if (!t) return; const d = t.data, n = dd(d.date);
  const w = document.createElement("div"); w.className = "pmodal";
  w.innerHTML = `<div class="fiche" style="--c:var(--${urg(d.date)});max-width:680px" role="dialog" aria-label="Échéance">
  <header><span class="av2 big">${I("flag", 22)}</span><div class="fh"><h3>${esc(d.label)}</h3><div class="tags">${tg(fmtD(d.date), "muted", "calendar")}${tg(rel(d.date), urg(d.date))}${d.done ? tg("faite ou dépassée", "mint", "check") : ""}</div></div><div class="fx noprint">${ib("edit", "d-edit", id, "Modifier")}${ib("x", "d-close", id, "Fermer")}</div></header>
  <div class="fgrid"><section class="wide"><h4>${I("doc", 14)}Détail</h4><p>${esc(d.notes || "Aucune précision.")}</p></section>${docsSection(d)}
  ${d.src ? `<section class="wide"><h4>${I("mail", 14)}Source</h4>${d.src.id ? `<div class="row"><div class="t"><b>${esc(d.src.label || "Mail")}</b></div><a class="pb pri sm" href="${gmBase()}${encodeURIComponent(d.src.id)}" target="_blank" rel="noopener">${I("mail", 14)}Ouvrir le mail</a></div>` : safeUrl(d.src.url) ? `<div class="row"><div class="t"><b>${esc(d.src.label || "Lien")}</b></div><a class="pb pri sm" href="${esc(d.src.url)}" target="_blank" rel="noopener">${I("link", 14)}Ouvrir le lien</a></div>` : `<div class="tags">${srcChip(d.src)}</div>`}</section>` : ""}</div>
  <div class="bar noprint" style="padding:0 18px 16px">${d.done ? `<button class="pb" data-f="reopen">Rouvrir</button>` : `<button class="pb ok" data-f="done">${I("check", 15)}C'est fait ou dépassé</button>`}<button class="pb no" data-f="del">${I("trash", 15)}Supprimer</button></div></div>`;
  document.body.appendChild(w);
  const close = () => { w.remove(); document.removeEventListener("keydown", kd); }, kd = e => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", kd);
  w.onclick = e => {
    if (e.target === w) return close();
    const a = e.target.closest("[data-act]")?.dataset.act, f = e.target.closest("[data-f]")?.dataset.f;
    if (a === "d-close") close(); else if (a === "d-edit") { close(); openEditor(null, id); }
    else if (f === "done") { put("deadline", { done: true }, id); close(); render(true); toast("Échéance retirée de la liste"); }
    else if (f === "reopen") { put("deadline", { done: false }, id); close(); render(true); }
    else if (f === "del") { close(); ask("Supprimer cette échéance ?", () => del(id)); }
  };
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
const PROP_F = { role: "Fonction", org: "Organisation", context: "Contexte", linkedin: "LinkedIn", email: "E-mail", phone: "Téléphone" };
function propCard(m) {
  const p = m.data.proposal || {}, f = p.fields || {}, ks = Object.keys(f).filter(k => PROP_F[k] && String(f[k] || "").trim());
  if (!ks.length) return "";
  return `<div class="prop noprint"><b>${I("user", 14)}Proposition pour la fiche de ${esc(p.name || "cette personne")}</b>${ks.map(k => `<div class="kv"><span>${PROP_F[k]}</span><b>${k === "linkedin" && safeUrl(f[k]) ? `<a href="${esc(f[k])}" target="_blank" rel="noopener">${esc(f[k])}</a>` : esc(String(f[k]))}</b></div>`).join("")}${(p.sources || []).length ? `<div class="m">Sources : ${p.sources.slice(0, 4).map(u => safeUrl(u) ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(String(u).replace(/^https?:\/\/(www\.)?/, "").slice(0, 38))}</a>` : esc(u)).join(" · ")}</div>` : ""}<div class="bar" style="margin:6px 0 0">${p.applied ? `<span class="m">${I("check", 13)} Ajouté à la fiche</span>${p.contactId ? `<button class="pb sm" data-act="ofiche" data-id="${p.contactId}">Ouvrir la fiche</button>` : ""}` : `<button class="pb sm pri" data-act="applyprop" data-id="${m.id}">${I("plus", 13)}Ajouter à la fiche</button>`}</div></div>`;
}
const decOf = m => { if (m.data.role !== "agent") return ""; const mm = /(?:^|\n)\s*(?:Décision(?: à prendre)?|Recommandation)\s*:\s*([^\n]+)/i.exec(String(m.data.text || "")); return mm ? mm[1].trim() : ""; };
const decRow = m => { const dc = decOf(m); if (!dc) return ""; if (m.data.decided) { const ok = m.data.decided === "validee"; return `<div class="decr ${ok ? "ok" : "no"}">${I(ok ? "check" : "x", 13)}Décision ${ok ? "validée" : "refusée"}, enregistrée dans la mémoire${m.data.decidedAt ? " le " + new Date(m.data.decidedAt).toLocaleDateString("fr-FR") : ""}</div>`; } return `<div class="decr noprint"><span>${I("flag", 13)}Une décision t'attend</span><button class="pb ok sm" data-act="decok" data-id="${m.id}">${I("check", 13)}Valider</button><button class="pb no sm" data-act="decno" data-id="${m.id}">${I("x", 13)}Refuser</button><button class="pb sm" data-act="decdisc" data-id="${m.id}">Discuter</button></div>`; };
function decide(mid, ok) {
  const m = items.find(i => i.id === mid); if (!m) return; const dc = decOf(m); if (!dc) return;
  const ag = m.data.agent || UI.ag || "lia", at = new Date().toISOString();
  const ref = (m.data.taskId && items.find(i => i.id === m.data.taskId)) || null;
  const d = put("doc", { type: "decision", title: dc.length > 90 ? dc.slice(0, 87) + "…" : dc, text: dc, status: ok ? "validee" : "refusee", at, msgId: mid, taskId: m.data.taskId || "", project: curProj() });
  put("msg", { decided: ok ? "validee" : "refusee", decidedAt: at, decisionId: d.id }, mid);
  const um = put("msg", { role: "user", status: "pending", project: curProj(), agent: ag, text: "Décision prise : j'ai " + (ok ? "VALIDÉ" : "REFUSÉ") + " la décision « " + dc + " »" + (ref ? " (tâche id " + ref.id + ")" : "") + ". Elle est déjà enregistrée dans la mémoire (doc type 'decision', id " + d.id + "). Applique-la, RECALCULE la stratégie (synthèse décisionnelle et rapports de stratégie concernés) en tenant compte de cette décision" + (ok ? "" : " et de son refus : n'écris plus rien qui la contredise") + ", puis mets à jour ou crée les tâches qui en découlent. Ne marque jamais un mail comme validé." });
  toast(ok ? "Décision validée : mémoire et stratégie mises à jour" : "Décision refusée : enregistrée dans la mémoire"); render(true); askNow(um);
}
const bubKind = m => { const t = String(m.data.text || ""); return m.data.role === "user" ? (/^Tâche déléguée/.test(t) ? " k-deleg" : /^Décision prise/.test(t) ? " k-dec" : m.data.meeting ? " k-meet" : m.data.urgent ? " k-urg" : "") : (/^(URGENT|Attention)/i.test(t) ? " k-urg" : m.data.proposal ? " k-prop" : ""); };
const bubLabel = m => { const t = String(m.data.text || ""), k = bubKind(m).trim(); const L = { "k-deleg": ["Tâche déléguée", "send"], "k-dec": ["Décision prise", "flag"], "k-meet": ["Notes de réunion", "doc"], "k-urg": ["Urgent", "alert"], "k-prop": ["Proposition", "bolt"] }[k]; return L ? `<span class="bl">${I(L[1], 12)}${L[0]}</span>` : ""; };
const bubText = m => { let t = String(m.data.meeting ? (m.data.shown || "Notes de réunion") : m.data.files && m.data.files.length ? (m.data.shown || "Fichiers envoyés") : m.data.text || "").replace(/\*\*/g, ""); const k = bubKind(m).trim();
  if (k === "k-deleg" && !m.data.shown) { const x = t.match(/^Tâche déléguée \(id [^)]*\) : (.*?)(?:, pour le (\d{4}-\d\d-\d\d))?(?:\. Notes :|\. Traite|$)/s); if (x) t = x[1].trim() + (x[2] ? " (pour le " + x[2].split("-").reverse().join("/") + ")" : ""); }
  else if (k === "k-urg") t = t.replace(/^(URGENT|Attention)\s*:\s*/i, "");
  else if (k === "k-dec") t = t.replace(/^Décision prise \(tâche id [^)]*\)\s*:?\s*/, ""); return t; };
function chatLinks(m) {
  const prev = of("msg").filter(x => x.data.role === "user" && x.ts <= m.ts && (x.data.agent || "lia") === (m.data.agent || "lia")).sort((a, b) => b.ts - a.ts)[0];
  const tid = m.data.taskId || prev?.data.taskId, t = tid ? items.find(i => i.id === tid && !i.deleted) : null, out = [], seen = new Set();
  const add = (act, id, label, ic) => { if (!id || seen.has(act + id)) return; seen.add(act + id); out.push(`<button type="button" class="chl" data-act="${act}" data-id="${id}">${I(ic, 13)}${esc(label)}</button>`); };
  (m.data.refs || []).forEach(r => { const i = items.find(x => x.id === r.id && !x.deleted); if (i) add(i.kind === "mail" ? "omail" : i.kind === "contact" ? "ofiche" : i.kind === "task" ? "otask" : i.kind === "doc" ? "aropen" : "edit", i.id, r.label || "Ouvrir", i.kind === "mail" ? "mail" : i.kind === "contact" ? "user" : i.kind === "doc" ? "doc" : "checkc"); });
  if (t) {
    add("otask", t.id, "Ouvrir la tâche", "checkc");
    taskLinks(t).forEach(r => { if (r.kind === "mail") add("omail", r.id, "Lire le brouillon : " + (r.data.name || r.data.subject || "mail"), "mail"); else if (r.kind === "contact") add("ofiche", r.id, "Fiche de " + (fullName(r.data) || r.data.name), "user"); });
  }
  const txt = nrm(String(m.data.text || ""));
  if (!t && /brouillon|valid/.test(txt)) add("go-pros", "x", "Mails à valider", "mail");
  const sig = w => new Set(nrm(w).split(/[^a-z0-9]+/).filter(x => x.length > 3)), tw = sig(String(m.data.text || ""));
  const LK = i => { const d = i.data; if (i.kind === "doc" && (d.type === "fichier" || d.type === "fiche")) return ["aropen", d.name || d.title, "doc"];
    if (i.kind === "task") return ["otask", d.title, "checkc"]; if (i.kind === "deadline") return ["odl", d.label, "flag"]; if (i.kind === "event") return ["edit", d.title, "calendar"];
    if (i.kind === "contact") return ["ofiche", fullName(d) || d.name, "user"]; if (i.kind === "mail") return ["omail", (d.subject || d.name), "mail"];
    if (i.kind === "doc") { if (d.type === "concours") return ["concopen", d.title, "flag"]; if (d.type === "projet") return ["cvprojedit", d.title, "target"]; if (d.type === "post") return ["opost", d.title, "chat"]; if (d.type === "deck") return ["go-sup", d.title, "doc"]; if (["procedure", "modele-mail", "guide-mail", "rh-profil", "rh-poste", "rh-mission", "rh-contrat"].includes(d.type)) return [d.type === "modele-mail" || d.type === "guide-mail" ? "go-models" : d.type.startsWith("rh-") ? "go-rh" : "go-sup", d.title, "doc"]; }
    return null; };
  const cands = items.filter(i => !i.deleted && LK(i) && LK(i)[1] && !(i.kind === "task" && i.data.done)).map(i => { const [act, lbl, ic] = LK(i), nl = nrm(lbl), iw = [...sig(lbl)]; let sc = 0; if (nl.length >= 6 && nrm(String(m.data.text || "")).includes(nl)) sc = 10 + nl.length; else if (iw.length >= 3) { const hit = iw.filter(x => tw.has(x)).length; if (hit >= 3 && hit / iw.length >= 0.7) sc = hit; } return { i, act, lbl, ic, sc }; }).filter(x => x.sc > 0).sort((x, y) => y.sc - x.sc).slice(0, 5);
  cands.forEach(x => add(x.act, x.i.id, String(x.lbl).slice(0, 48), x.ic));
  (String(m.data.text || "").match(/https?:\/\/[^\s<>")]+/g) || []).slice(0, 3).forEach(u => { if (!seen.has("url" + u)) { seen.add("url" + u); out.push(`<a class="chl" href="${esc(u)}" target="_blank" rel="noopener">${I("link", 13)}${esc(u.replace(/^https?:\/\/(www\.)?/, "").slice(0, 36))}</a>`); } });
  const note = t && t.data.agentNote && !String(m.data.text || "").includes(t.data.agentNote) ? `<p class="m" style="margin:8px 0 0"><b>Résultat :</b> ${esc(t.data.agentNote)}</p>` : "";
  return note + (out.length ? `<div class="chls noprint">${out.join("")}</div>` : "");
}
function dossierHtml(d) {
  if (d.done && !d.dossier) return "";
  const dz = d.dossier;
  if (!dz) return `<section class="wide noprint"><h4>${I("clip", 14)}Dossier de justificatifs</h4><p class="m">Rassemblez petit à petit des justificatifs dans cette tâche, avec un objectif de montant.</p><div class="bar" style="margin:0"><button class="pb" data-f="dnew">${I("plus", 15)}Créer un dossier</button></div></section>`;
  const tot = (dz.items || []).reduce((a, x) => a + (+x.amount || 0), 0), tg2 = +dz.target || 0, pct = tg2 ? Math.min(100, Math.round(tot / tg2 * 100)) : 0, ok = tg2 && tot >= tg2;
  return `<section class="wide dz"><h4>${I("clip", 14)}Dossier de justificatifs</h4>
  <div class="dzb"><div class="dzbar"><i style="width:${pct}%;background:var(--${ok ? "mint" : "gold"})"></i></div><b>${eur(tot)}</b><span class="m"> sur ${eur(tg2)} · ${pct} %</span></div>
  ${ok ? `<div class="dzok">${I("check", 15)}Objectif atteint : le dossier peut être envoyé.</div>` : `<p class="m" style="margin:4px 0">Il manque ${eur(Math.max(0, tg2 - tot))} de justificatifs.</p>`}
  ${(dz.items || []).map((x, i) => `<div class="row"><div class="t"><b>${esc(x.label || "Dépense")}</b><span class="m">${x.date ? esc(fmtD(x.date)) + " · " : ""}${eur(x.amount)}${x.file ? " · " + esc(x.file.name) : " · sans fichier"}</span></div>${x.file ? `<button class="pb sm" data-f="dget" data-i="${i}">${I("download", 14)}Ouvrir</button>` : ""}<button class="ib" data-f="ddel" data-i="${i}" title="Retirer" aria-label="Retirer">${I("trash", 15)}</button></div>`).join("") || '<p class="m">Aucun justificatif pour le moment.</p>'}
  <div class="dzf noprint"><input data-d="label" placeholder="Dépense (ex. hébergement site)"><input data-d="amount" type="number" step="0.01" min="0" placeholder="Montant €"><input data-d="date" type="date"><input data-d="file" type="file" accept="application/pdf,image/*"><button class="pb pri" data-f="dadd">${I("plus", 15)}Ajouter</button></div>
  <div class="bar noprint" style="margin:8px 0 0">${ok ? `<button class="pb ok" data-f="dsent">${I("check", 15)}C'est envoyé, clore la tâche</button>` : ""}<label class="m" style="display:flex;gap:6px;align-items:center">Objectif <input data-d="target" type="number" min="0" value="${tg2}" style="width:90px"> €</label></div></section>`;
}
const docsSection = d => { const ids = (d.docIds || []).map(id => items.find(i => i.id === id && !i.deleted)).filter(Boolean); return ids.length ? `<section class="wide"><h4>${I("doc", 14)}Documents liés</h4>${ids.map(x => `<div class="row"><div class="t"><b>${esc(x.data.name || x.data.title)}</b><span class="m">${esc(armFolderOf(x))}</span></div><button class="pb pri sm" data-act="aropen" data-id="${x.id}">${I("doc", 14)}Ouvrir</button></div>`).join("")}</section>` : ""; };
const docRows = d => (d.docIds || []).map(id => items.find(i => i.id === id && !i.deleted)).filter(Boolean).map(x => `<div class="row"><div class="t"><b>${esc(x.data.name || x.data.title)}</b><span class="m">${esc(armFolderOf(x))} · ajouté le ${esc(new Date(x.ts || Date.now()).toLocaleDateString("fr-FR", { day: "numeric", month: "long" }))}</span></div><button class="pb pri sm" data-act="aropen" data-id="${x.id}">${I("doc", 14)}Ouvrir</button></div>`).join("");
const docsBlock = d => `<section class="wide"><h4>${I("clip", 14)}Fichiers et documents</h4>${docRows(d) || '<p class="m">Aucun fichier. Les PDF envoyés dans la messagerie s\'y rangent automatiquement quand le nom de la personne ou du rendez-vous y figure.</p>'}<div class="bar noprint" style="margin:8px 0 0"><button class="pb sm" data-f="attach">${I("upload", 14)}Joindre un fichier</button></div></section>`;
function linkDoc(tid, docId) {
  const t = items.find(i => i.id === tid), f = items.find(i => i.id === docId); if (!t || !f) return "";
  const ids = t.data.docIds || []; if (ids.includes(docId)) return "";
  put(t.kind, { docIds: [...ids, docId] }, tid);
  const nm = t.kind === "contact" ? fullName(t.data) : (t.data.title || t.data.label || t.data.name || "");
  const j = { id: uid(), kind: "doc", data: { type: "journal", at: new Date().toISOString(), text: "Fichier « " + (f.data.name || f.data.title) + " » joint à " + ({ contact: "la fiche de ", event: "le rendez-vous ", task: "la tâche " }[t.kind] || "") + nm, ic: "clip", c: "violet", ref: tid, of: t.kind }, ts: Date.now() };
  items.push(j); saveLocal(); if (CFG.sb && SESSION) pushQ.push(j);
  return nm;
}
function autoLink(text, docIds) {
  const tx = nrm(text), words = new Set(tx.split(/[^a-z0-9]+/).filter(w => w.length >= 5)), out = [], td = today();
  const hit = t => { const w = nrm(t).split(/[^a-z0-9]+/).filter(x => x.length >= 5); return new Set(w.filter(x => words.has(x))).size >= 2; };
  const targets = [];
  for (const c of of("contact")) { const [fn, ln] = nameParts(c.data), k = nrm(ln || fn); if (k.length >= 4 && tx.includes(k)) targets.push(c); }
  for (const e of of("event")) if ((e.data.start || "") >= td && (hit(e.data.title) || targets.some(c => { const k = nrm(nameParts(c.data)[1] || nameParts(c.data)[0]); return nrm((e.data.title || "") + " " + (e.data.who || "")).includes(k); }))) targets.push(e);
  for (const t of of("task")) if (!t.data.done && hit(t.data.title)) targets.push(t);
  for (const t of targets.slice(0, 5)) for (const id of docIds) { const n = linkDoc(t.id, id); if (n) out.push(n); }
  return out;
}
function notesHtml(t) {
  const txt = String(t || "").trim(); if (!txt) return '<p class="m">Aucune précision.</p>';
  const parts = txt.split(/\n{2,}|(?<=[.!?])\s+(?=(?:Question \d|Q\d|À éviter|À noter|Objectif|Attention|Important)\b)/).map(x => x.trim()).filter(Boolean);
  return `<div class="nts">${parts.map(p => {
    const m = /^(Question \d+[^:.]*|Q\d+[^:.]*|Objectif|À éviter|À noter[^:]*|Attention|Important)\s*[:.]\s*(.*)$/s.exec(p);
    if (!m) return `<p>${esc(p)}</p>`;
    const k = m[1], cls = /^Q/.test(k) ? "q" : /éviter|Attention/.test(k) ? "no" : /noter|Important/.test(k) ? "nt" : "ob";
    return `<div class="nt ${cls}"><b>${esc(k)}</b><span>${esc(m[2])}</span></div>`;
  }).join("")}</div>`;
}
function openTask(id) {
  const t = items.find(i => i.id === id); if (!t) return;
  const d = t.data, links = taskLinks(t), st = d.delegated ? (d.agentStatus || "queued") : null;
  const dm = items.filter(i => !i.deleted && i.kind === "msg" && i.data.taskId === id).sort((a, b) => a.ts - b.ts)[0];
  const reply = dm ? items.filter(i => !i.deleted && i.kind === "msg" && i.data.role === "agent" && i.ts > dm.ts).sort((a, b) => a.ts - b.ts)[0] : null;
  const nDocs = (d.docIds || []).filter(x => items.some(i => i.id === x && !i.deleted)).length, TT = st ? "agent" : "todo";
  const KL = { contact: ["Interlocuteur", "user"], mail: ["Mail", "mail"], event: ["Rendez-vous", "calendar"], deadline: ["Échéance", "flag"] };
  const wk = []; { const seen = new Set(), add = (i, lab, ic, k) => { if (i && !seen.has(i.id)) { seen.add(i.id); wk.push({ i, lab, ic, k }); } };
    items.filter(m => !m.deleted && m.kind === "mail" && (m.data.taskId === id || (d.src?.id && m.data.replyTo === d.src.id))).forEach(m => add(m, "Voir le brouillon", "mail", "mail"));
    links.filter(r => r.kind === "mail").forEach(m => add(m, m.data.status === "draft" ? "Voir le brouillon" : "Voir le mail", "mail", "mail"));
    (d.docIds || []).map(x => items.find(i => i.id === x && !i.deleted)).filter(Boolean).forEach(x => add(x, "Voir le document", "doc", "doc")); }
  const agentWork = wk.length ? `<section class="wide agwork"><h4>${I("send", 14)}Travail de l'agent</h4>${wk.map(w2 => `<div class="row"><div class="t"><b>${esc(w2.i.data.subject || w2.i.data.title || w2.i.data.name || "Document")}</b><span class="m">${w2.i.data.to ? "Pour " + esc(w2.i.data.name || w2.i.data.to) + " · " : ""}${w2.i.data.status === "draft" || w2.i.data.status === "pending" ? "à valider avant envoi" : "prêt"}</span></div><button class="pb pri sm" data-f="open" data-k="${w2.k}" data-i="${w2.i.id}">${I(w2.ic, 14)}${w2.lab}</button></div>`).join("")}</section>` : "";
  const act = d.action && d.action.type === "link" && safeUrl(d.action.url) ? d.action : null;
  const actHtml = act ? `<section class="wide agwork actlink"><h4>${I("link", 14)}À faire en ligne, pas par mail</h4><div class="row"><div class="t"><b>${esc(act.label || "Ouvrir le lien")}</b>${act.note ? `<span class="m">${esc(act.note)}</span>` : ""}</div><a class="pb pri" href="${esc(act.url)}" target="_blank" rel="noopener">${I("link", 15)}Ouvrir le lien</a></div></section>` : "";
  const step = (k, label, on) => `<li class="${on ? "on" : ""}"><span></span>${label}</li>`;
  const ag = agentCfg(), live = ag.instant !== "off" && !!(CFG.sb && SESSION) && INSTANT?.hasKey === true;
  const w = document.createElement("div"); w.className = "pmodal";
  w.innerHTML = `<div class="fiche ftask" style="--c:var(--${d.done ? "mint" : d.due ? urg(d.due) : "violet"})" role="dialog" aria-label="Fiche de la tâche">
  <header><span class="av2 big">${I("checkc", 22)}</span><div class="fh"><h3>${esc(d.title)}</h3><div class="tags">${dueTag(d.due, d.done)}${d.prio && d.prio !== "normal" ? tg(PRIO[d.prio][0], PRIO[d.prio][1], "flag") : ""}${d.from === "agent" ? tg("proposée par l'agent", "violet", "bolt") : tg("créée par vous", "muted", "user")}${st ? tg(AST[st][0], AST[st][1], "send") : ""}${d.dropped ? tg(d.dropped === "hors-sujet" ? "non pertinente" : "abandonnée", "muted", "x") : d.done ? tg("faite", "mint", "check") : ""}</div></div>
  <div class="fx noprint">${ib("print", "t-print", id, "Imprimer")}${ib("edit", "t-edit", id, "Modifier")}${ib("x", "t-close", id, "Fermer")}</div></header>
  <div class="ftabs noprint" role="tablist">${[["todo", "À faire", "doc", ""], ["docs", "Documents", "clip", nDocs || ""], ["links", "Liens", "link", links.length || ""], ["agent", "Agent", "send", st ? "1" : ""]].map(t => `<button type="button" role="tab" class="ftab${TT === t[0] ? " on" : ""}" data-f="ttab" data-k="${t[0]}">${I(t[2], 15)}${t[1]}${t[3] !== "" ? `<i>${t[3]}</i>` : ""}</button>`).join("")}</div>
  <div class="fgrid fp${TT === "todo" ? " on" : ""}" data-p="todo">
   ${actHtml}${agentWork}
   ${d.choices && d.choices.length && !d.done && !act ? `<section class="wide decs"><h4>${I("flag", 14)}${d.chosen ? "Votre choix" : "À vous de choisir"}</h4>${d.chosen ? `<p><b>${esc(d.chosen)}</b></p><p class="m">L'agent rédige le brouillon de réponse avec ce choix. Vous le validez avant tout envoi.</p>` : `<p class="m">Propositions tirées du mail reçu. Un clic suffit, l'agent rédige ensuite.</p><div class="dch noprint">${d.choices.map((c, k) => { const ct = choiceTyp(c); return `<button class="pb dcb" style="--c:${ct[1]}" data-f="choose" data-k="${k}"><span class="dct">${I(ct[2], 13)}${ct[0]}</span><b>${esc(c.label)}</b>${c.detail ? `<span class="m">${esc(c.detail)}</span>` : ""}</button>`; }).join("")}</div><form class="bar noprint" data-f="other" style="margin:8px 0 0"><input name="other" placeholder="Autre réponse, à préciser" style="flex:1;min-width:200px"><button class="pb" data-f="chooseother">${I("send", 14)}Envoyer</button></form>`}</section>` : ""}
   <section class="wide"><h4>${I("doc", 14)}Ce qu'il y a à faire</h4>${notesHtml(d.notes)}</section>
   ${d.src ? `<section class="wide"><h4>${I("mail", 14)}Source de l'information</h4>${d.src.id ? `<div class="row"><div class="t"><b>${esc(d.src.label || "Mail")}</b></div><a class="pb pri sm" href="${gmBase()}${encodeURIComponent(d.src.id)}" target="_blank" rel="noopener">${I("mail", 14)}Ouvrir le mail</a></div>` : `<div class="tags">${srcChip(d.src)}</div>`}</section>` : ""}
  </div>
  <div class="fgrid fp${TT === "docs" ? " on" : ""}" data-p="docs">
   ${docsSection(d)}
   ${dossierHtml(d)}
   ${nDocs || d.dossier ? "" : `<section class="wide"><p class="m">Aucun document lié à cette tâche.</p></section>`}
  </div>
  <div class="fgrid fp${TT === "links" ? " on" : ""}" data-p="links">
   ${links.length ? `<section class="wide"><h4>${I("link", 14)}Éléments concernés (${links.length})</h4>${links.map(r => `<div class="row"><span class="dot" style="--c:var(--violet)"></span><div class="t"><b>${esc(r.data.title || r.data.label || r.data.subject || fullName(r.data) || r.data.name)}</b><span class="m">${KL[r.kind][0]}${r.data.org ? " · " + esc(r.data.org) : ""}${r.data.date ? " · " + fmtD(r.data.date) : ""}${r.data.start ? " · " + fmtD(r.data.start) : ""}${r.data.status === "draft" ? " · à valider" : ""}</span></div>${(() => { const u = extUrl(r); return u ? `<a class="pb sm pri" href="${esc(u)}" target="_blank" rel="noopener">${I("link", 14)}Ouvrir le lien</a><button class="pb sm" data-f="open" data-k="${r.kind}" data-i="${r.id}">Fiche</button>` : `<button class="pb sm" data-f="open" data-k="${r.kind}" data-i="${r.id}">Ouvrir</button>`; })()}</div>`).join("")}</section>` : ""}
   ${links.length ? "" : `<section class="wide"><p class="m">Aucun rendez-vous, mail ou interlocuteur lié.</p></section>`}
  </div>
  <div class="fgrid fp${TT === "agent" ? " on" : ""}" data-p="agent">
   <section class="wide"><h4>${I("send", 14)}Délégation à l'agent</h4>
   ${st ? `<ol class="tl">${step("q", "Confiée à l'agent", true)}${step("d", "En cours de traitement", st === "doing" || st === "done")}${step("f", "Terminée", st === "done")}</ol>
     ${d.agentNote ? `<p><b>Résultat de l'agent :</b> ${esc(d.agentNote)}</p>` : reply ? `<p><b>Réponse de l'agent :</b> ${esc(reply.data.text)}</p>` : `<p class="m">Pas encore de retour. ${live ? "L'agent instantané traite les demandes en quelques secondes ; les recherches web et mails attendent son passage horaire (minute " + esc(String(ag.passMin)) + ")." : "Prochain passage de l'agent : minute " + esc(String(ag.passMin)) + " de chaque heure."}</p>`}
     <p class="m">Suivi : ici, et dans l'onglet Agent, rubrique Délégations.</p>
     <div class="bar noprint"><button class="pb pri" data-f="del">${I("send", 15)}${st === "done" ? "Redéléguer" : "Relancer l'agent"}</button><button class="pb" data-f="undel">${I("undo" in ICONS ? "undo" : "x", 15)}Reprendre la main</button><button class="pb" data-f="chat">${I("chat", 15)}Voir la conversation</button></div>`
   : `${d.done ? "" : `<div class="bar noprint"><button class="pb pri" data-f="del">${I("send", 15)}${isReadTask(t) ? "Résumé + pertinence CareWay" : "Déléguer à l'agent"}</button><details class="infod noprint"><summary class="ibc" style="--c:var(--blue);width:30px;height:30px;cursor:help;list-style:none" aria-label="Comment ça marche">i</summary><p class="m">L'agent reçoit le titre, l'échéance et les notes. Il prépare brouillons et résumés, jamais d'envoi sans votre validation. Résultat ici et dans Agents.</p></details></div>`}`}</section>
  </div>
  <div class="bar noprint" style="padding:0 18px 16px">${d.done ? `<button class="pb" data-f="reopen">Rouvrir la tâche</button>` : `<button class="pb ok" data-f="done">${I("check", 15)}Marquer comme faite</button><button class="pb" data-f="snooze">${I("clock", 15)}Repousser</button>${d.memo ? "" : `<button class="pb" data-f="memo">${I("doc", 15)}Garder en mémo, sans date</button>`}<button class="pb" data-f="drop">${I("x", 15)}Abandonner ou non pertinent</button>`}</div></div>`;
  document.body.appendChild(w);
  const close = () => { w.remove(); document.removeEventListener("keydown", kd); }, kd = e => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", kd);
  w.addEventListener("change", e => { if (e.target.dataset.d === "target") { const dz = { ...(items.find(i => i.id === id)?.data.dossier || {}) }; dz.target = +e.target.value || 0; put("task", { dossier: dz }, id); close(); openTask(id); } });
  w.onclick = e => {
    if (e.target === w) return close();
    const a = e.target.closest("[data-act]")?.dataset.act, b = e.target.closest("[data-f]"), f = b?.dataset.f;
    if (a === "aropen") { armOpen(e.target.closest("[data-act]").dataset.id); return; }
    if (a === "t-close") close(); else if (a === "t-print") window.print(); else if (a === "t-edit") { close(); openEditor(null, id); }
    else if (f === "open") { const k = b.dataset.k, i = b.dataset.i; close(); if (k === "contact") openFiche(i); else if (k === "doc") armOpen(i); else openEditor(null, i); }
    else if (f === "choose" || f === "chooseother") { e.preventDefault(); const lbl = f === "choose" ? d.choices[+b.dataset.k]?.label : (w.querySelector('input[name="other"]')?.value || "").trim(); if (!lbl) return; decideTask(id, lbl, f === "chooseother"); close(); }
    else if (f === "dnew") { put("task", { dossier: { target: 2000, items: [] } }, id); close(); openTask(id); }
    else if (f === "dget") { const x = ((items.find(i => i.id === id)?.data.dossier || {}).items || [])[+b.dataset.i]; if (x && x.file) { const bin = atob(x.file.b64), u8 = Uint8Array.from(bin, ch => ch.charCodeAt(0)), url = URL.createObjectURL(new Blob([u8], { type: x.file.mime || "application/octet-stream" })); window.open(url, "_blank", "noopener"); setTimeout(() => URL.revokeObjectURL(url), 60000); } }
    else if (f === "ddel") { const dz = { ...(items.find(i => i.id === id)?.data.dossier || {}) }; dz.items = (dz.items || []).filter((_, i) => i !== +b.dataset.i); put("task", { dossier: dz }, id); close(); openTask(id); }
    else if (f === "dsent") { put("task", { done: true, doneAt: new Date().toISOString() }, id); close(); toast("Tâche close"); render(true); }
    else if (f === "dadd") {
      const g = k2 => w.querySelector(`[data-d="${k2}"]`), label = g("label").value.trim(), amount = parseFloat(g("amount").value), fl = g("file").files[0];
      if (!label || !(amount > 0)) { toast("Indiquez la dépense et son montant"); return; }
      if (fl && fl.size > 1500000) { toast("Fichier trop lourd (1,5 Mo au plus)"); return; }
      const save = file => { const dz = { ...(items.find(i => i.id === id)?.data.dossier || { target: 2000 }) }; dz.items = [...(dz.items || []), { id: uid(), label, amount, date: g("date").value, ...(file ? { file } : {}) }]; put("task", { dossier: dz }, id); close(); openTask(id); };
      if (fl) { const r = new FileReader(); r.onload = () => save({ name: fl.name, mime: fl.type, size: fl.size, b64: String(r.result).split(",")[1] }); r.readAsDataURL(fl); } else save(null);
    }
    else if (f === "del") { close(); delegateTask(id); }
    else if (f === "undel") { items.filter(m => !m.deleted && m.kind === "msg" && m.data.taskId === id && m.data.status === "pending").forEach(m => put("msg", { status: "done" }, m.id)); put("task", { delegated: false, agentStatus: "", agentNote: "" }, id); close(); render(true); toast("Vous avez repris la main"); }
    else if (f === "ttab") { const k = b.dataset.k; w.querySelectorAll(".ftab").forEach(x => x.classList.toggle("on", x.dataset.k === k)); w.querySelectorAll(".fp").forEach(x => x.classList.toggle("on", x.dataset.p === k)); }
    else if (f === "chat") { close(); const ag = dm?.data.agent || d.agent || "lia"; UI.ag = AGENTS.some(a => a.id === ag) ? ag : "lia"; PG.chat = 0; CH_BOTTOM = true; goSec("agent"); render(false); window.scrollTo(0, 0); }
    else if (f === "done") { put("task", { done: true }, id); close(); render(true); toast("Tâche faite"); }
    else if (f === "memo") { put("task", { memo: true, due: "", prio: "normal" }, id); close(); toast("Gardée en mémo, sans date"); render(true); }
    else if (f === "snooze") { close(); snoozeTask(id); }
    else if (f === "drop") { close(); dropTask(id); }
    else if (f === "reopen") { put("task", { done: false, dropped: "" }, id); close(); render(true); }
  };
}

let FT = "resume";
function openFiche(id, tab) {
  if (tab) FT = tab;
  const c = items.find(i => i.id === id); if (!c) return;
  const d = c.data, [fn, ln] = nameParts(d), g = ctGroup(c), col = CT_COL[g], nm = fullName(d), key = nrm(ln || fn);
  const related = items.filter(i => !i.deleted && i.id !== id && ["task", "event", "deadline", "mail"].includes(i.kind) && key.length > 2 && nrm([i.data.title, i.data.label, i.data.notes, i.data.name, i.data.subject, i.data.to].join(" ")).includes(key)).slice(0, 6);
  const sl = t => { const parts = String(t || "").split(/(?<=[.;!?])\s+(?=[A-ZÀ-ÖØ-Þ«])|\s*;\s+/).map(x => x.trim()).filter(Boolean); return parts.length > 1 ? `<ul class="fsl">${parts.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : `<p>${esc(parts[0] || "")}</p>`; };
const MOIS = ["janv", "févr", "mars", "avr", "mai", "juin", "juil", "août", "sept", "oct", "nov", "déc"];
const srcTs = x => { const l = String(x.label || ""); let m = l.match(/(\d{4})-(\d{2})-(\d{2})/); if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3]); m = l.match(/(\d{1,2})\s+([a-zéû]+)\.?\s+(\d{4})/i); if (m) { const k = MOIS.findIndex(z => m[2].toLowerCase().startsWith(z)); if (k >= 0) return Date.UTC(+m[3], k, +m[1]); } return 0; };
const srcSort = a => [...(a || [])].sort((x, y) => srcTs(y) - srcTs(x));
const dtag = (dt, cl) => dt ? tg(fmtD(dt) + " · " + rel(dt), cl ? cl(dt) : "muted", "calendar") : "";
  const kv = (l, v) => v ? `<div class="kv"><span>${l}</span><b>${v}</b></div>` : "";
  const NOW = Date.now(), tdt = v => { const m = String(v || "").match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/); return m ? { ms: new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)).getTime(), time: m[4] ? m[4] + "h" + m[5] : "" } : { ms: 0, time: "" }; };
  const relAll = items.filter(i => !i.deleted && i.id !== id && ["task", "event", "deadline", "mail"].includes(i.kind) && key.length > 2 && nrm([i.data.title, i.data.label, i.data.notes, i.data.name, i.data.subject, i.data.to, i.data.who].join(" ")).includes(key));
  const evs = relAll.filter(r => r.kind === "event").sort((a, b) => String(b.data.start).localeCompare(String(a.data.start)));
  const TL = [];
  const dl = ms => ms ? new Date(ms).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short", year: "numeric" }) : "Date inconnue";
  const hmm = ms => new Date(ms).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }).replace(":", "h");
  (d.history || []).forEach(h => { const q = tdt(h.date); TL.push({ ms: q.ms, time: q.time, t: "ech", tag: "Échange", c: "violet", title: String(h.text || "").slice(0, 160), sub: "", act: "" }); });
  srcSort(d.sources).forEach(x => TL.push({ ms: srcTs(x), time: "", t: "mail", tag: "Mail", c: "gold", title: x.label, sub: "", act: x.id ? `<a class="pb sm" href="${gmBase()}${encodeURIComponent(x.id)}" target="_blank" rel="noopener">${I("mail", 14)}Ouvrir le mail</a>` : "" }));
  relAll.forEach(r => { if (r.kind === "event") { const q = tdt(r.data.start); TL.push({ ms: q.ms, time: q.time, t: "event", tag: q.ms > NOW ? "Rendez-vous à venir" : "Rendez-vous", c: "blue", title: r.data.title, sub: r.data.notes ? String(r.data.notes).slice(0, 220) : "", act: `<button class="pb sm" data-f="oi" data-k="event" data-i="${r.id}">${I("calendar", 14)}Ouvrir</button>`, docs: docRows(r.data) }); } else if (r.kind === "task") { const q = tdt(r.data.due || new Date(r.ts).toISOString()); TL.push({ ms: r.data.due ? q.ms : r.ts, time: r.data.due ? "" : hmm(r.ts), t: "task", tag: r.data.done ? "Tâche faite" : "Tâche", c: "coral", title: r.data.title, sub: "", act: `<button class="pb sm" data-f="oi" data-k="task" data-i="${r.id}">Ouvrir</button>` }); } else if (r.kind === "deadline") { const q = tdt(r.data.date); TL.push({ ms: q.ms, time: "", t: "task", tag: "Échéance", c: "gold", title: r.data.label, sub: "", act: "" }); } else if (r.kind === "mail") TL.push({ ms: r.ts, time: hmm(r.ts), t: "mail", tag: "Brouillon de mail", c: "gold", title: r.data.subject || r.data.name, sub: "", act: `<button class="pb sm" data-f="oi" data-k="mail" data-i="${r.id}">${I("mail", 14)}Ouvrir</button>` }); });
  (d.docIds || []).map(x => items.find(i => i.id === x && !i.deleted)).filter(Boolean).forEach(x => TL.push({ ms: x.ts || 0, time: hmm(x.ts || 0), t: "doc", tag: x.data.meeting ? "Compte rendu" : "Fichier", c: x.data.meeting ? "mint" : "violet", title: x.data.name || x.data.title, sub: x.data.meeting ? String(x.data.summary || "").slice(0, 240) : armFolderOf(x), act: `<button class="pb pri sm" data-act="aropen" data-id="${x.id}">${I("doc", 14)}Ouvrir</button>` }));
  items.filter(j => !j.deleted && j.kind === "doc" && j.data.type === "journal" && (j.data.ref === id || relAll.some(r => r.id === j.data.ref))).forEach(j => { const ms = new Date(j.data.at).getTime(); TL.push({ ms, time: hmm(ms), t: "note", tag: "Trace", c: "muted", title: j.data.text, sub: "", act: "" }); });
  TL.sort((a, b) => b.ms - a.ms);
  const tlHtml = TL.length ? TL.map(x => `<div class="ftli" data-t="${x.t}" style="--c:var(--${x.c})"><div class="ftw"><b>${esc(dl(x.ms))}</b><span>${x.time ? esc(x.time) : "heure non enregistrée"}</span></div><span class="ftd"></span><div class="ftb"><div class="tags">${tg(x.tag, x.c)}</div><b>${esc(x.title)}</b>${x.sub ? `<p class="m">${esc(x.sub)}</p>` : ""}${x.docs ? `<div class="ftx">${x.docs}</div>` : ""}${x.act ? `<div class="bar noprint" style="margin:6px 0 0">${x.act}</div>` : ""}</div></div>`).join("") : '<p class="m">Rien à afficher pour le moment.</p>';
  const rdvHtml = evs.length ? evs.map(r => { const q = tdt(r.data.start), du = evDur(r.data); return `<section class="wide" style="--c:var(--blue)"><h4>${I("calendar", 14)}${esc(dl(q.ms))}${q.time ? " · " + esc(q.time) + " à " + esc(hm(Number(q.time.slice(0, 2)) * 60 + Number(q.time.slice(3)) + du)) : ""}${q.ms > NOW ? " · à venir" : ""}</h4><b>${esc(r.data.title)}</b>${r.data.who ? `<p class="m">Avec : ${esc(r.data.who)}</p>` : ""}<h5>Résumé</h5>${r.data.notes ? `<p>${esc(r.data.notes).replace(/\n/g, "<br>")}</p>` : '<p class="m">Aucun résumé. Demandez-le à un agent avec « Résumer une visio ».</p>'}<h5>Documents</h5>${docRows(r.data) || '<p class="m">Aucun document.</p>'}<div class="bar noprint" style="margin:8px 0 0"><button class="pb sm" data-f="attach" data-i="${r.id}">${I("upload", 14)}Joindre un fichier</button><button class="pb sm" data-f="oi" data-k="event" data-i="${r.id}">Ouvrir le rendez-vous</button></div></section>`; }).join("") : '<p class="m">Aucun rendez-vous lié à cette personne.</p>';
  const nDocs = (d.docIds || []).length;
  const tabs = [["resume", "Résumé", "user", ""], ["chrono", "Chronologie", "clock", TL.length], ["rdv", "Rendez-vous", "calendar", evs.length], ["docs", "Documents", "clip", nDocs], ["ech", "Échanges", "mail", (d.sources || []).length + (d.history || []).length]];
  const tabHtml = `<div class="ftabs noprint" role="tablist">${tabs.map(t => `<button type="button" role="tab" class="ftab${FT === t[0] ? " on" : ""}" data-f="tab" data-k="${t[0]}">${I(t[2], 15)}${t[1]}${t[3] !== "" ? `<i>${t[3]}</i>` : ""}</button>`).join("")}</div>`;
  const lkRows = (d.links || []).filter(l => items.some(i => i.id === l.id && !i.deleted));
  const mtgs = items.filter(i => !i.deleted && i.kind === "doc" && i.data.meeting && (i.data.people || []).includes(id));
  const mates = [...new Set(mtgs.flatMap(i => i.data.people || []).filter(x => x !== id))].map(x => items.find(i => i.id === x && !i.deleted)).filter(Boolean);
  const linksHtml = lkRows.length || mates.length ? `<section class="wide"><h4>${I("users", 14)}Liens avec d'autres acteurs</h4>${lkRows.map(l => `<div class="row"><div class="t"><b>${esc(l.inverse ? (fullName(items.find(i => i.id === l.id).data) + " " + l.label.replace(/^recommandée par$/i, "a recommandé") + " " + fullName(d)) : (fullName(d) + " " + l.label + " " + fullName(items.find(i => i.id === l.id).data)))}</b><span class="m">noté le ${esc(fmtD(l.date))}</span></div><button class="pb sm" data-act="ofiche" data-id="${l.id}">Ouvrir la fiche</button></div>`).join("")}${mates.length ? `<p class="m" style="margin-top:8px">Rencontrés dans les mêmes réunions :</p><div class="tags">${mates.map(x => `<button type="button" class="tg" data-act="ofiche" data-id="${x.id}" style="cursor:pointer">${esc(fullName(x.data))}</button>`).join("")}</div>` : ""}</section>` : "";
  const P = (k, inner, cls) => `<div class="fgrid fp${FT === k ? " on" : ""}" data-p="${k}"${cls || ""}>${inner}</div>`;
  const w = document.createElement("div"); w.className = "pmodal";
  w.innerHTML = `<div class="fiche" style="--c:var(--${col})" role="dialog" aria-label="Fiche de ${esc(nm)}">
  <header><span class="av2 big" style="--c:var(--${col})">${esc(initials(d.name))}</span><div class="fh"><h3>${esc(fn)} <b>${esc(ln.toUpperCase())}</b></h3><div class="m">${esc(d.role || "Fonction non renseignée")}${d.org ? " · " + esc(d.org) : ""}</div><div class="tags">${tg(CT_GROUPS[g], col)}${d.org ? tg(d.org, "muted", "brief") : ""}${d.source ? tg(d.source.replace(/\s*\(.*\)/, ""), "muted", "link") : ""}</div></div>
  <div class="fx noprint">${safeUrl(d.linkedin) ? `<a class="ib" href="${esc(d.linkedin)}" target="_blank" rel="noopener" title="Voir le profil LinkedIn" aria-label="LinkedIn">${I("linkedin", 16)}</a>` : ""}${ib("print", "f-print", id, "Imprimer la fiche")}${ib("edit", "f-edit", id, "Modifier")}${ib("x", "f-close", id, "Fermer")}</div></header>
  <div class="fq noprint">${srcSort(d.sources)[0] ? `<a class="ibc" style="--c:var(--violet)" data-tip="Lire le dernier mail" title="Lire le dernier mail" aria-label="Lire le dernier mail" href="${gmBase()}${encodeURIComponent(srcSort(d.sources)[0].id)}" target="_blank" rel="noopener">${I("mail", 18)}</a>` : ""}${d.email ? `<a class="ibc" style="--c:var(--blue)" data-tip="Écrire un mail" title="Écrire un mail" aria-label="Écrire un mail" href="mailto:${esc(d.email)}?subject=${encodeURIComponent("CareWay : ")}">${I("send", 18)}</a>` : `<span class="ibc off" data-tip="Pas d'adresse e-mail" title="Pas d'adresse e-mail" aria-label="Pas d'adresse e-mail">${I("send", 18)}</span>`}${d.phone ? `<a class="ibc" style="--c:var(--mint)" data-tip="Appeler" title="Appeler" aria-label="Appeler" href="tel:${esc(d.phone)}">${I("phone", 18)}</a>` : ""}<button class="ibc" style="--c:var(--gold)" data-f="draft" data-tip="Rédiger via la prospection" title="Rédiger via la prospection" aria-label="Rédiger via la prospection">${I("edit", 18)}</button><button class="ibc" style="--c:var(--coral)" data-f="agent" data-tip="Demander un mail à l'agent" title="Demander un mail à l'agent" aria-label="Demander un mail à l'agent">${I("bolt", 18)}</button><button class="ibc" style="--c:var(--blue)" data-f="rdv" data-tip="Planifier un RDV" title="Planifier un RDV" aria-label="Planifier un RDV">${I("calendar", 18)}</button><button class="ibc" style="--c:var(--warn)" data-f="task" data-tip="Tâche de relance" title="Tâche de relance" aria-label="Tâche de relance">${I("checkc", 18)}</button><button class="ibc" style="--c:var(--muted)" data-f="copy" data-tip="Copier la fiche" title="Copier la fiche" aria-label="Copier la fiche">${I("copy", 18)}</button></div>
  ${tabHtml}
  ${P("resume", `${linksHtml}<section><h4>${I("user", 14)}Coordonnées</h4>${kv("Prénom", esc(fn))}${kv("Nom", esc(ln))}${kv("Fonction", esc(d.role))}${kv("Entreprise", esc(d.org))}${kv("E-mail", d.email ? `<a href="mailto:${esc(d.email)}">${esc(d.email)}</a>` : "")}${kv("Téléphone", d.phone ? `<a href="tel:${esc(d.phone)}">${esc(d.phone)}</a>` : "")}${!d.email && !d.phone ? '<div class="m">Aucune coordonnée enregistrée. Utilisez Modifier pour les ajouter.</div>' : ""}</section>
<section><h4>${I("chat", 14)}Contexte de rencontre</h4>${d.context || d.notes ? sl(d.context || d.notes) : '<p class="m">À renseigner : où, quand et pourquoi vous vous êtes rencontrés.</p>'}</section>
<section><h4>${I("clock", 14)}Dernière action</h4>${d.lastAction ? `${sl(d.lastAction)}<div class="tags">${dtag(d.lastActionDate)}</div>` : '<p class="m">Aucune action enregistrée.</p>'}</section>
<section style="--c:var(--${d.nextAction ? (d.nextActionDate ? urg(d.nextActionDate) : "violet") : "muted"})"><h4>${I("flag", 14)}Prochaine action</h4>${d.nextAction ? `${sl(d.nextAction)}<div class="tags">${d.nextActionDate ? dtag(d.nextActionDate, urg) : tg("date à fixer", "violet", "clock")}</div>` : '<p class="m">Aucune action prévue.</p>'}</section>
${d.notes && d.context ? `<section class="wide"><h4>${I("doc", 14)}Notes</h4><p>${esc(d.notes)}</p></section>` : ""}`)}
  ${P("chrono", `<section class="wide"><div class="ftf noprint">${[["all", "Tout"], ["event", "Rendez-vous"], ["mail", "Mails"], ["doc", "Fichiers"], ["task", "Tâches"], ["note", "Traces"]].map(x => `<button type="button" class="ftfc${x[0] === "all" ? " on" : ""}" data-f="tlf" data-k="${x[0]}">${x[1]}</button>`).join("")}</div><div class="ftl" data-k="all">${tlHtml}</div></section>`)}
  ${P("rdv", rdvHtml)}
  ${P("docs", `${docsBlock(d)}`)}
  ${P("ech", `${(d.sources || []).length || (d.history || []).length ? `<section class="wide"><h4>${I("mail", 14)}Sources et historique des échanges</h4>${(d.history || []).map(h => `<div class="hrow"><b>${fmtD(h.date)}</b>${sl(h.text)}</div>`).join("")}${(d.sources || []).length ? `<div class="srcl">${srcSort(d.sources).map(x => `<div class="row"><span class="dot" style="--c:var(--violet)"></span><div class="t"><b>${esc(x.label || "Mail")}</b></div><a class="pb sm" href="${gmBase()}${encodeURIComponent(x.id)}" target="_blank" rel="noopener">${I("mail", 14)}Ouvrir le mail</a></div>`).join("")}</div>` : ""}</section>` : ""}`)}
  </div>`;
  document.body.appendChild(w);
  const close = () => { w.remove(); document.removeEventListener("keydown", kd); }, kd = e => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", kd);
  w.onclick = e => {
    if (e.target === w) return close();
    const a = e.target.closest("[data-act]")?.dataset.act, f = e.target.closest("[data-f]")?.dataset.f;
    if (a === "aropen") armOpen(e.target.closest("[data-act]").dataset.id);
    else if (a === "ofiche") { const oid = e.target.closest("[data-act]").dataset.id; close(); openFiche(oid, FT); }
    else if (f === "tab") { FT = e.target.closest("[data-f]").dataset.k; w.querySelectorAll(".ftab").forEach(x => x.classList.toggle("on", x.dataset.k === FT)); w.querySelectorAll(".fp").forEach(x => x.classList.toggle("on", x.dataset.p === FT)); }
    else if (f === "tlf") { const k = e.target.closest("[data-f]").dataset.k; w.querySelector(".ftl").dataset.k = k; w.querySelectorAll(".ftfc").forEach(x => x.classList.toggle("on", x.dataset.k === k)); }
    else if (f === "oi") { const b = e.target.closest("[data-f]"), k = b.dataset.k, i = b.dataset.i; close(); if (k === "event") openEvent(i); else if (k === "mail") mailModal(i); else openEditor(null, i); }
    else if (f === "attach") { const tid = e.target.closest("[data-f]").dataset.i || id; pickFile(x => { const dd = put("doc", { type: "fichier", name: x.name, mime: x.mime, size: x.size, b64: x.b64, folder: "Fichiers reçus", project: curProj() }); linkDoc(tid, dd.id); if (tid !== id) linkDoc(id, dd.id); toast(x.name + " joint"); close(); openFiche(id); }); }
    else if (a === "f-close") close();
    else if (a === "f-edit") { close(); openEditor("contact", id); }
    else if (a === "f-print") { document.body.classList.add("pm"); const done = () => { document.body.classList.remove("pm"); window.removeEventListener("afterprint", done); }; window.addEventListener("afterprint", done); window.print(); }
    else if (f === "copy") { copyTxt([nm, d.role, d.org, d.email, d.phone, "Contexte : " + (d.context || d.notes || ""), "Dernière action : " + (d.lastAction || "") + " " + (d.lastActionDate || ""), "Prochaine action : " + (d.nextAction || "") + " " + (d.nextActionDate || "")].filter(Boolean).join("\n")); }
    else if (f === "agent") { const it = put("msg", { role: "user", text: "Prépare un mail pour " + nm + (d.org ? " (" + d.org + ")" : "") + (d.nextAction ? ". Contexte : " + d.nextAction : ""), status: "pending", project: curProj() }); toast("Demande envoyée à l'agent"); askNow(it); }
    else if (f === "draft") { const m = put("mail", { name: nm, org: d.org || "", to: d.email || "", subject: "", body: "", status: "draft", project: curProj() }); close(); render(true); mailModal(m.id); }
    else if (f === "rdv") { close(); openEditor("event", null, today(), { title: "RDV " + nm }); }
    else if (f === "task") { close(); openEditor("task", null, "", { title: "Relancer " + nm }); }
  };
}
const noTo = id => !String(items.find(i => i.id === id)?.data.to || "").trim();
const mailIssues = d => {
  if (d && d.cat !== "reponse" && d.cat !== "echange") { const t = String(d.body || ""), o = []; if (/d[ée]licatesse|je me permets|doucement|au cas o[ùu]/i.test(t)) o.push("formule trop appuyée, rester sobre"); if (mailRep({ data: d }) || /^\s*re\s*:|relance/i.test(d.subject || "")) { if (/madame,? monsieur/i.test(t)) o.push("salutation générique : reprendre celle du 1er mail"); if (/je suis romane cano/i.test(t)) o.push("présentation déjà faite"); } if (/bbb\.|Lien de la visio|zoom\.us|teams\.microsoft/i.test(t)) o.push("lien visio trop tôt"); if (/par exemple le (lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)|le (lundi|mardi|mercredi|jeudi|vendredi) \d{1,2} (janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre)/i.test(t)) o.push("créneau donné trop tôt"); return o; }
  if (!d || d.cat !== "reponse" && d.cat !== "echange") return [];
  const body = String(d.body || "").split("\n").filter(l => !/^(Belle|Bien cordialement|Cordialement|Romane|Fondatrice|07 |carewaypro|Bonjour|Hello)/i.test(l.trim())).join(" ").toLowerCase();
  const tu = /\b(tu|toi|te|ton|ta|tes|t')\b|\bt'/.test(body.replace(/\bte (?=[a-zéè]+ (le|la|les)\b)/g, "te ")), vous = /\b(vous|votre|vos)\b/.test(body);
  const out = []; if (tu && vous) out.push("tu et vous mélangés");
  if (/\b20\d\d-\d{2,}\b|\d[\d  ]*(€|euros)|facture n|n° ?\d/.test(body)) out.push("trop de détail");
  if (body.split(/\s+/).filter(Boolean).length > 90) out.push("trop long");
  return out;
};
const mailBlocked = id => mailIssues(items.find(i => i.id === id)?.data).length > 0;
const hasHoles = id => /\[[^\]]{2,}\]/.test((items.find(i => i.id === id)?.data.body || "") + (items.find(i => i.id === id)?.data.subject || ""));
function mailModal(id) {
  const m = items.find(i => i.id === id); if (!m) return;
  const w = document.createElement("div"); w.className = "pmodal";
  w.innerHTML = `<form style="--c:var(--gold)"><h3><span class="hi" style="width:36px;height:36px;border-radius:11px;display:grid;place-items:center;color:var(--gold);background:color-mix(in srgb,var(--gold) 14%,transparent)">${I("mail", 19)}</span>Mail pour ${esc(m.data.name || m.data.to)}</h3><label>À<input name="to" value="${esc(m.data.to || "")}"></label><label>Objet<input name="subject" value="${esc(m.data.subject || "")}"></label><label>Message<textarea name="body" style="min-height:240px">${esc(m.data.body || "")}</textarea></label>${m.data.why ? `<div class="m">${I("target", 13)} Pourquoi cette cible : ${esc(m.data.why)}</div>` : ""}<div class="bar" style="margin:0"><button class="pb ok" data-s="approved">${I("check", 15)}Valider</button><button class="pb" data-s="draft">Enregistrer</button><button class="pb no" type="button" data-s="rejected">${I("x", 15)}Refuser</button>${/meet\.google\.com/.test(m.data.body || "") ? "" : `<button class="pb" type="button" data-s="meet">${I("video", 15)}Créer un lien Google Meet</button>`}<button class="pb" type="button" data-s="x">Fermer</button></div></form>`;
  document.body.appendChild(w);
  const f = w.querySelector("form");
  f.onclick = e => { const b = e.target.closest("button[data-s]"); if (!b) return; e.preventDefault(); const s = b.dataset.s; if (s === "meet") { const dup = of("msg").some(x => x.data.role === "user" && x.data.status === "pending" && x.data.meetFor === id); if (dup) { toast("Déjà demandé : le lien arrive au prochain passage"); return; } put("msg", { role: "user", text: "Crée un lien Google Meet pour ce brouillon de mail (id " + id + ", destinataire " + (m.data.name || m.data.to || "") + ", objet « " + (m.data.subject || "") + " ») : suis la règle LIENS DE VISIO (événement Google Agenda avec Meet, sans invité), puis ajoute « Lien de la visio : [url] » dans le brouillon et dans le rendez-vous du Hub.", status: "pending", urgent: true, agent: "lia", project: curProj(), meetFor: id }); toast("Demande envoyée : le lien Google Meet est ajouté au prochain passage, dans l'heure"); return; } if (s === "approved" && /\[[^\]]{2,}\]/.test(f.body.value + f.subject.value)) { toast("Complétez d'abord les champs entre crochets, puis validez."); return; } if (s !== "x") { const fd = new FormData(f); put("mail", { to: fd.get("to"), subject: fd.get("subject"), body: fd.get("body"), status: s === "approved" ? "draft" : s, _new: false }, id); if (s === "approved") { if (noTo(id)) { toast("Ajoutez d'abord l'adresse du destinataire."); return; } if (mailBlocked(id)) { toast("Ce mail mélange tu et vous, ou donne trop de détail : corrigez-le d'abord."); return; } approveMail(id); } } else if (m.data._new && !String(m.data.to || "").trim() && !String(m.data.subject || "").trim() && !String(m.data.body || "").trim()) del(id); w.remove(); render(true); };
  w.onclick = e => { if (e.target === w) { const cur = items.find(i => i.id === id); if (cur && cur.data._new && !f.to.value.trim() && !f.subject.value.trim() && !f.body.value.trim()) del(id); w.remove(); render(true); } };
}
function dl(name, type, text) { const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([text], { type })), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }

// ---------- événements ----------
pv.addEventListener("submit", e => {
  const f = e.target.closest("form[data-form]"); if (!f) return; e.preventDefault();
  const fd = Object.fromEntries(new FormData(f)), k = f.dataset.form, proj = curProj();
  if (k === "qtask") put("task", { title: fd.title, due: fd.due, project: proj, done: false, from: "me", ...(routeFor(String(fd.title || "")) ? { agent: routeFor(String(fd.title || "")) } : {}) });
  else if (k === "capture") put("task", { title: String(fd.title || "").slice(0, 140), project: proj, done: false, from: "me", memo: true, ...(routeFor(String(fd.title || "")) ? { agent: routeFor(String(fd.title || "")) } : {}) });
  else if (k === "msg") { CH_BOTTOM = true;
    if (ATT.length) {
      const files = ATT.map(a => { const d = put("doc", { type: "agent-file", title: a.name, name: a.name, mime: a.mime, size: a.size, b64: a.b64, agent: UI.ag || "lia", project: proj }); return { id: d.id, name: a.name }; });
      const um = put("msg", { role: "user", text: (fd.text || "").trim() || "Voici un fichier : lis-le et dis-moi ce qu'il contient et ce que je dois en faire.", shown: (fd.text || "").trim() || "", status: "pending", files, project: proj, agent: UI.ag || "lia" });
      const lk = autoLink((fd.text || "") + " " + files.map(x => x.name).join(" "), files.map(x => x.id));
      ATT = []; render(true); if (lk.length) toast("Classé dans : " + [...new Set(lk)].join(", ")); askNow(um); return;
    }
    let target = UI.ag || "lia";
    if (target === "lia") { const r = routeFor(String(fd.text || "")); if (r) { const a = agOf(r), um = put("msg", { role: "user", text: fd.text, status: "pending", project: proj, agent: r, }); put("msg", { role: "agent", text: "Cette demande relève de " + a.name + ", " + a.role.toLowerCase() + ". Je la lui transmets, la suite se passe avec elle ou lui.", status: "done", project: proj, agent: "lia" }); UI.ag = r; render(true); toast("Transmis à " + a.name); askNow(um); return; } }
    const it = put("msg", { role: "user", text: fd.text, status: "pending", project: proj, agent: UI.ag || "lia", }); render(true); askNow(it); return; }
  else if (k === "sb") { CFG.sb = { url: fd.url.trim(), anon: fd.anon.trim() }; saveCfg(); syncMsg = "Connexion…"; render(true); sbLogin(fd.email, fd.pass).then(sbPull).then(() => render(true)).catch(err => { syncMsg = err.message; render(true); }); return; }
  render(true);
});
function setPref(k, v) { if (k === "theme") { THEME = v; lsSet("rph.theme", THEME); applyTheme(); } else { CFG.prefs = { ...(CFG.prefs || {}), [k]: v }; saveCfg(); if (k === "calView") CAL.view = v; applyPrefs(); } toast("Enregistré"); render(true); }
pv.addEventListener("click", e => {
  if (e.target.closest("[data-noact]")) return;
  const s = e.target.closest("[data-sec]"); if (s) { if (s.dataset.sec !== SEC) { HIST.push(SEC); if (HIST.length > 30) HIST.shift(); } SEC = s.dataset.sec; LAST[tabOf(SEC).id] = SEC; render(); const m = $("#pmain"); if (m) m.scrollTop = 0; return; }
  const g = e.target.closest("[data-go]"); if (g) { goSec(g.dataset.go); render(); return; }
  const b = e.target.closest("[data-act]"); if (!b || b.tagName === "INPUT" && b.type === "file") return;
  const a = b.dataset.act, id = b.dataset.id;
  if (a === "tdone") put("task", { done: b.checked, dropped: b.checked ? undefined : "", doneAt: b.checked ? new Date().toISOString() : null }, id);
  else if (a === "rm") { ask("Supprimer cet élément ?", () => del(id)); return; }
  else if (a === "more") { PG[b.dataset.k] = (PG[b.dataset.k] || +b.dataset.step) + +b.dataset.step; render(true); return; }
  else if (a === "pgo") { PGP[b.dataset.k] = Math.max(0, +b.dataset.p); render(true); const m = $("#pmain"); if (m) m.scrollTop = 0; return; }
  else if (a === "less") { delete PG[b.dataset.k]; render(true); return; }
  else if (a === "opost") { openPost(id); return; }
  else if (a === "cpdone") { put("doc", { status: b.dataset.v }, id); render(true); return; }
  else if (a === "pcopy2") { copyTxt(b.dataset.v); toast("Adresse copiée"); return; }
  else if (a === "go-sup") { goSec("sup:decks"); }
  else if (a === "go-models") { goSec("models"); }
  else if (a === "go-rh") { goSec("rh:profils"); }
  else if (a === "pcopy") { const x = items.find(i => i.id === id)?.data; if (x) copyTxt(x.text || ""); return; }
  else if (a === "pstat") { put("doc", { status: b.dataset.v }, id); if (b.dataset.v === "valide") { const px = items.find(i => i.id === id)?.data; if (px) publishDraft(px); } }
  else if (a === "pfilter") { UI.ps = b.dataset.v; render(true); return; }
  else if (a === "ocomp") { openComp(id); return; }
  else if (a === "concopen") { openConc(id); return; }
  else if (a === "aropen") { armOpen(id); return; }
  else if (a === "arf") { ARM.f = b.dataset.v; }
  else if (a === "ardel") { del(id); toast("Supprimé"); }
  else if (a === "ardl") { armDownload(id); return; }
  else if (a === "arnewf") { askName("Nouveau dossier", "Nom du dossier", nm => { const nn = nm.replace(/[\/]+/g, " ").trim(); if (!nn) return; const path = ARM.f ? ARM.f + "/" + nn : nn; put("doc", { type: "dossier", path, project: curProj() }); ARM.f = path; toast("Dossier créé : " + path.replace(/\//g, " › ")); render(true); }); return; }
  else if (a === "arnewt") { openNewText(); return; }
  else if (a === "cvsec") { UI.cv = b.dataset.v; }
  else if (a === "cvnewproj") { openProj(null); return; }
  else if (a === "cvprojedit") { openProj(id); return; }
  else if (a === "cvarch") { put("task", { done: true, doneAt: new Date().toISOString() }, id); }
  else if (a === "cvopen") { put("task", { done: false, dropped: "" }, id); }
  else if (a === "concc") { CONC.c = b.dataset.v; }
  else if (a === "concg") { CONC.g = b.dataset.v; }
  else if (a === "concs") { CONC.s = b.dataset.v; }
  else if (a === "concstat") { const t = items.find(i => i.id === id), ks = Object.keys(CONC_ST), cur = t.data.status || "a-etudier"; put("doc", { status: ks[(ks.indexOf(cur) + 1) % ks.length] }, id); }
  else if (a === "concprep") { const c = items.find(i => i.id === id); if (!c) return; const d = c.data, t = put("task", { title: "Candidature : " + (d.title || "concours"), notes: "Concours " + (d.title || "") + (d.org ? " (" + d.org + ")" : "") + (d.deadline ? ", date limite " + d.deadline : "") + (d.prize ? ", dotation " + d.prize : "") + (d.url ? ". Règlement : " + d.url : "") + (d.why ? ". " + d.why : ""), due: d.deadline ? ymd(new Date(new Date(d.deadline).getTime() - 7 * 864e5)) : "", from: "me", prio: "normal", project: curProj() }); put("doc", { status: "en-cours" }, id); toast("Tâche créée : l'agent peut préparer le dossier"); delegateTask(t.id); return; }
  else if (a === "syn-tab") { const box = b.closest(".syn-ana"); box.querySelectorAll("[role=tab]").forEach(t => t.setAttribute("aria-selected", String(t === b))); box.querySelectorAll(".syn-panel").forEach((p, k) => { p.hidden = k !== +b.dataset.i; }); return; }
  else if (a === "rep-all") { document.querySelectorAll("#pmain details.rsec,#pmain .syn details").forEach(x => { x.open = b.dataset.v === "1"; }); return; }
  else if (a === "jday") { UI.jd = Number(b.dataset.v); }
  else if (a === "sortset") { UI[b.dataset.k] = b.dataset.v; }
  else if (a === "search") { openSearch(); return; }
  else if (a === "printall") { window.print(); return; }
  else if (a === "applyprop") {
    const m = items.find(i => i.id === id); if (!m || !m.data.proposal) return; const p = m.data.proposal, f = p.fields || {};
    let c = p.contactId && items.find(i => i.id === p.contactId && !i.deleted && i.kind === "contact");
    if (!c && p.name) { const key = nrm(p.name); c = of("contact").find(x => nrm(fullName(x.data) || x.data.name || "") === key); }
    const patch = {}; Object.keys(PROP_F).forEach(k => { if (String(f[k] || "").trim() && !(c && c.data[k] && k === "email")) patch[k] = String(f[k]).trim(); });
    const hist = { date: today(), text: "Fiche enrichie par recherche web" + ((p.sources || []).length ? " (" + p.sources.slice(0, 3).join(", ") + ")" : "") + "." };
    if (c) { patch.history = [...(c.data.history || []), hist]; if (patch.context && c.data.context && !c.data.context.includes(patch.context)) patch.context = (c.data.context + " " + patch.context).trim(); put("contact", patch, c.id); }
    else { const parts = String(p.name || "").trim().split(/\s+/); c = put("contact", { ...patch, name: p.name, first: parts[0] || "", last: parts.slice(1).join(" "), stage: "a-contacter", history: [hist], project: curProj() }); }
    put("msg", { proposal: { ...p, applied: true, contactId: c.id } }, m.id); toast("Ajouté à la fiche de " + (p.name || "la personne")); render(true); return; }
  else if (a === "notifon") { if (!("Notification" in window)) { toast("Votre navigateur ne gère pas les notifications"); return; } Notification.requestPermission().then(p => { setPref("notifOn", p === "granted"); toast(p === "granted" ? "Notifications activées" : "Notifications refusées par le navigateur"); render(true); }); return; }
  else if (a === "navtoggle") { setPref("navOff", !PREF().navOff); render(true); return; }
  else if (a === "refresh") { doRefresh(); return; }
  else if (a === "go-pros") { goSec("pros"); render(true); return; }
  else if (a === "omail") { openMail(id); return; }
  else if (a === "ofiche") { openFiche(id); return; }
  else if (a === "stgp" || a === "stgn") { const c = items.find(i => i.id === id), i = stageIdx(c) + (a === "stgn" ? 1 : -1); if (STAGES[i]) put("contact", { stage: STAGES[i][0] }, id); }
  else if (a === "relancer") { const c = items.find(i => i.id === id), d = c.data; const it = put("msg", { role: "user", text: "Prépare une relance courte pour " + fullName(d) + (d.org ? " (" + d.org + ")" : "") + ", sans nouvelle depuis " + lateDays(c) + " jours. Dernier échange : " + (d.lastAction || "non renseigné") + ". Utilise mon style, propose un créneau précis, crée un brouillon à valider.", status: "pending", project: d.project }); put("contact", { stage: "relance" }, id); toast("Relance demandée à l'agent"); render(true); askNow(it); return; }
  else if (a === "delegate") { delegateTask(id); return; }
  else if (a === "otask") { openTask(id); return; }
  else if (a === "odl") { openDeadline(id); return; }
  else if (a === "agsel") { UI.ag = b.dataset.v; PG.chat = 0; CH_BOTTOM = true; render(true); return; }
  else if (a === "drop") { dropTask(id); return; }
  else if (a === "sfset") { (UI.sf = UI.sf || { cat: "all", dur: "all", intent: "all" })[b.dataset.k] = b.dataset.v; render(true); return; }
  else if (a === "rhadd") { rhForm(b.dataset.t); return; }
  else if (a === "rhedit") { rhForm(b.dataset.t, id); return; }
  else if (a === "rhagent") { UI.ag = "camille"; goSec("agent"); render(true); return; }
  else if (a === "rhf") { (UI.rhf = UI.rhf || {})[b.dataset.k] = b.dataset.v; render(true); return; }
  else if (a === "agphoto") { const inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/*"; inp.onchange = () => { const f = inp.files[0]; if (!f) return; const im = new Image(); im.onload = () => { const c = document.createElement("canvas"); c.width = c.height = 192; const x = c.getContext("2d"), m = Math.min(im.width, im.height), sx = (im.width - m) / 2, sy = Math.max(0, (im.height - m) / 4); x.drawImage(im, sx, Math.min(sy, im.height - m), m, m, 0, 0, 192, 192); const old = agPhoto(id); put("doc", { type: "agent-photo", agent: id, title: "Photo de " + agOf(id).name, img: c.toDataURL("image/jpeg", 0.85) }, old && old.id); render(true); toast("Photo enregistrée"); URL.revokeObjectURL(im.src); }; im.src = URL.createObjectURL(f); }; inp.click(); return; }
  else if (a === "attadd") { const inp = document.createElement("input"); inp.type = "file"; inp.multiple = true; inp.onchange = async () => { for (const f of inp.files) { if (f.size > 4 * 1024 * 1024) { toast(f.name + " dépasse 4 Mo"); continue; } if (ATT.reduce((t, x) => t + x.size, 0) + f.size > 8 * 1024 * 1024) { toast("Total limité à 8 Mo"); break; } const b64 = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(String(fr.result).split(",")[1] || ""); fr.readAsDataURL(f); }); ATT.push({ name: f.name, mime: f.type || "application/octet-stream", size: f.size, b64 }); } render(true); }; inp.click(); return; }
  else if (a === "attdel") { ATT.splice(+id, 1); render(true); return; }
  else if (a === "agphotodel") { const old = agPhoto(id); if (old) { del(old.id); render(true); } return; }
  else if (a === "relire") { const pend = of("msg").some(m => m.data.role === "user" && m.data.status === "pending" && m.data.urgent); if (pend) { toast("Déjà demandé : prise en charge au prochain passage"); return; } put("msg", { role: "user", text: "Relis mes mails maintenant et mets le Hub à jour : contacts, tâches, rendez-vous, échéances.", status: "pending", urgent: true, agent: "lia", project: curProj() }); render(true); toast("Demande envoyée : prise en charge au prochain passage, dans l'heure au plus tard"); return; }
  else if (a === "back") { const prev = HIST.pop(); if (prev) { SEC = prev; LAST[tabOf(SEC).id] = SEC; render(); const m = $("#pmain"); if (m) m.scrollTop = 0; } return; }
  else if (a === "snooze") { snoozeTask(id); return; }
  else if (a === "oev" || a === "ocr") { openEvent(id); return; }
  else if (a === "wkn") { UI.wk = b.dataset.v === "0" ? 0 : UI.wk + Number(b.dataset.v); }
  else if (a === "edit") { openEditor(null, id); return; }
  else if (a === "fiche") { openFiche(id); return; }
  else if (a === "fab") { if (b.dataset.k === "notes") { openMeetingNotes(); return; } if (b.dataset.k === "recap") { openRecap(); return; } if (b.dataset.k === "concours") { openConc(null); return; } if (b.dataset.k === "capture") { openCapture(); return; } if (b.dataset.k === "armfile") { document.getElementById("armup")?.click(); return; } openEditor(b.dataset.k, null, b.dataset.d); return; }
  else if (a === "hzset") { UI.hz = b.dataset.v; UI.hx = {}; render(true); }
  else if (a === "hzmore") { UI.hx[b.dataset.k] = !UI.hx[b.dataset.k]; render(true); }
  else if (a === "tfset") { UI.tf = b.dataset.v; goSec("today"); }
  else if (a === "mfilter") MAIL_FILTER = MAIL_FILTER === b.dataset.v ? "draft" : b.dataset.v;
  else if (a === "mtype") { MAIL_TYPE = b.dataset.v; MAIL_SEL = new Set(); }
  else if (a === "msel") { const ids = of("mail").filter(inProj).filter(m => m.data.status !== "rejected" && mfil(m, MAIL_FILTER)).map(m => m.id); MAIL_SEL = MAIL_SEL.size === ids.length ? new Set() : new Set(ids); }
  else if (a === "msel1") { b.checked ? MAIL_SEL.add(id) : MAIL_SEL.delete(id); }
  else if (a === "mbulk") { if (!MAIL_SEL.size) return; if (b.dataset.v === "approved" && [...MAIL_SEL].some(noTo)) { toast("Certains mails n'ont pas d'adresse : ajoutez-la avant de valider."); return; } if (b.dataset.v === "approved" && [...MAIL_SEL].some(mailBlocked)) { toast("Un mail mélange tu et vous, ou donne trop de détail : corrigez-le d'abord."); return; } if (b.dataset.v === "approved" && [...MAIL_SEL].some(hasHoles)) { toast("Complétez d'abord les champs entre crochets, puis validez."); return; } MAIL_SEL.forEach(i => put("mail", { status: b.dataset.v }, i)); MAIL_SEL = new Set(); toast("Mis à jour"); }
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
  else if (a === "mset") { if (b.dataset.v === "approved" && noTo(id)) { toast("Ajoutez d'abord l'adresse du destinataire, puis validez."); return; } if (b.dataset.v === "approved" && mailBlocked(id)) { toast("Ce mail mélange tu et vous, ou donne trop de détail : corrigez-le d'abord."); return; } if (b.dataset.v === "approved" && hasHoles(id)) { toast("Complétez d'abord les champs entre crochets, puis validez."); return; } if (b.dataset.v === "approved") approveMail(id); else put("mail", { status: b.dataset.v }, id); }
  else if (a === "mnew") { const m = put("mail", { name: "", org: "", to: "", subject: "", body: "Bonjour,\n\n\n\nCordialement,\n\n" + (agentCfg().signature || ""), status: "draft", _new: true, project: curProj(), ...(MAIL_TYPE === "rep" ? { cat: "reponse" } : {}) }); render(true); mailModal(m.id); return; }
  else if (a === "medit") { mailModal(id); return; }
  else if (a === "mcsv") { const q = v => '"' + String(v ?? "").replace(/"/g, '""') + '"'; dl("prospection.csv", "text/csv", "﻿" + ["nom,organisation,email,objet,statut,message", ...of("mail").filter(inProj).map(m => [m.data.name, m.data.org, m.data.to, m.data.subject, m.data.status, m.data.body].map(q).join(","))].join("\n")); return; }
  else if (a === "cashcsv") { const q = v => '"' + String(v ?? "").replace(/"/g, '""') + '"'; dl("tresorerie.csv", "text/csv", "﻿" + ["date,libelle,montant,categorie", ...of("cash").filter(inProj).sort((x, y) => x.data.date.localeCompare(y.data.date)).map(c => [c.data.date, c.data.label, c.data.amount, c.data.cat].map(q).join(","))].join("\n")); return; }
  else if (a === "print") { window.print(); return; }
  else if (a === "export") { dl("hub-pro.json", "application/json", JSON.stringify(items, null, 1)); return; }
  else if (a === "copy") { copyTxt(items.find(i => i.id === id)?.data.body || ""); return; }
  else if (a === "decok" || a === "decno") { decide(b.dataset.id, a === "decok"); return; }
  else if (a === "decdisc") { const m = items.find(i => i.id === b.dataset.id); const ta = document.querySelector(".msgin"); if (ta) { ta.value = "Sur la décision « " + decOf(m) + " » : "; ta.focus(); } return; }
  else if (a === "quick") { const it = put("msg", { role: "user", text: b.dataset.v, status: "pending", project: curProj(), agent: UI.ag || "lia" }); render(true); askNow(it); return; }
  else if (a === "pingagent") { toast("Test en cours…"); pingAgent().then(() => toast(INSTANT?.hasKey ? "Réponse instantanée active" : "Clé API absente")); return; }
  else if (a === "syncnow") { sbPull().then(() => render(true)); return; }
  else if (a === "logout") { SESSION = null; lsSet("rph.pro.session", ""); syncMsg = ""; }
  else if (a === "wipe") { ask("Effacer les données de cet appareil ?", () => { items = []; saveLocal(); toast("Appareil vidé"); render(true); }); return; }
  else if (a === "setgo") { document.getElementById(b.dataset.v)?.scrollIntoView({ behavior: "smooth", block: "start" }); return; }
  else if (a === "setp") { setPref(b.dataset.k, b.dataset.v); return; }
  else if (a === "agp") { saveAgent({ [b.dataset.k]: b.dataset.v }); toast("Enregistré"); }
  else if (a === "ctg") CT.g = b.dataset.v;
  else if (a === "ctm") UI.cm = b.dataset.v;
  else if (a === "pipmenu") { openStageMenu(b, id); return; }
  else if (a === "veig") VEI.g = b.dataset.v;
  else if (a === "modg") { MOD.g = b.dataset.v; MOD.id = null; }
  else if (a === "modsel") MOD.id = id;
  else if (a === "modguide") { openGuide(id); return; }
  else if (a === "cal-sel") { CAL.sel = b.dataset.d; const d = new Date(b.dataset.d + "T12:00"); if (d.getMonth() !== CAL.m) { CAL.y = d.getFullYear(); CAL.m = d.getMonth(); } }
  else if (a === "cal-prev" || a === "cal-next") { const d = new Date(CAL.y, CAL.m + (a === "cal-next" ? 1 : -1), 1); CAL.y = d.getFullYear(); CAL.m = d.getMonth(); }
  else if (a === "cal-today") { const n = new Date(); CAL.y = n.getFullYear(); CAL.m = n.getMonth(); CAL.sel = today(); }
  else if (a === "cal-view") CAL.view = b.dataset.v;
  else return;
  render(true);
});
pv.addEventListener("input", e => { const t = e.target; if (t.dataset && t.dataset.armq !== undefined) { ARM.q = t.value; const pos = t.selectionStart; render(true); const n = pv.querySelector("[data-armq]"); if (n) { n.focus(); n.setSelectionRange(pos, pos); } return; } if (t.classList && t.classList.contains("msgin")) { t.style.height = "auto"; t.style.height = Math.min(t.scrollHeight, 180) + "px"; } });
pv.addEventListener("keydown", e => { const t = e.target; if (t.classList && t.classList.contains("msgin") && e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (t.value.trim() || ATT.length) t.form.requestSubmit(); } });
pv.addEventListener("change", e => {
  if (e.target.dataset && e.target.dataset.pstage) { put("contact", { stage: e.target.value }, e.target.dataset.pstage); render(true); return; }
  const t = e.target, d = t.dataset || {};
  if (t.id === "pproj") { CFG.project = t.value; saveCfg(); render(); }
  else if (d.armmove !== undefined) { if (t.value) { put("doc", { folder: t.value }, d.armmove); render(true); } }
  else if (t.id === "armup" || t.id === "armdir") { importFiles([...t.files], t.id === "armdir"); t.value = ""; }
  else if (d.conc) { CONC[d.conc] = t.value; render(true); }
  else if (d.ipa) { put("task", { [d.ipa]: t.value }, d.id); render(true); }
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
let REFRESHING = false;
async function doRefresh() {
  if (REFRESHING) return; REFRESHING = true; toast("Actualisation…");
  try { if (CFG.sb && SESSION) await sbPull(); } catch (e) { syncMsg = String(e.message || e); }
  REFRESHING = false; LASTSIG = ""; render(true); toast("À jour");
}
document.addEventListener("keydown", e => {
  if (!pv.hidden && ((e.key === "k" && (e.ctrlKey || e.metaKey)) || (e.key === "/" && !e.ctrlKey && !e.metaKey && !/^(input|textarea|select)$/i.test(e.target?.tagName || "") && !e.target?.isContentEditable)) && !document.querySelector(".pmodal")) { e.preventDefault(); openSearch(); return; }
  if ((e.key === "r" || e.key === "R") && !e.ctrlKey && !e.metaKey && !e.altKey && !pv.hidden) {
    const t = e.target, tag = (t && t.tagName || "").toLowerCase();
    if (!(tag === "input" || tag === "textarea" || tag === "select" || (t && t.isContentEditable)) && !document.querySelector(".pmodal")) { e.preventDefault(); doRefresh(); return; }
  }
  if (e.key !== "n" && e.key !== "N") return; if (e.ctrlKey || e.metaKey || e.altKey || pv.hidden) return;
  const t = e.target, tag = (t && t.tagName || "").toLowerCase(); if (tag === "input" || tag === "textarea" || tag === "select" || (t && t.isContentEditable)) return;
  if (document.querySelector(".pmodal")) return;
  const f = document.querySelector("#pv .fab"); if (f) { e.preventDefault(); f.click(); }
});
window.addEventListener("beforeprint", () => { if (!$("#pv").hidden) { PGALL = true; render(true); document.querySelectorAll("#pmain details").forEach(x => { x.open = true; }); } });
window.addEventListener("afterprint", () => { if (PGALL) { PGALL = false; render(true); } });
pv.addEventListener("input", e => { if (e.target.id === "ctq") { CT.q = e.target.value; const l = $("#ctlist"); if (l) l.innerHTML = ctList(); } });

// synchro périodique + ouverture directe
if (CFG.sb && SESSION) { pingAgent(); sbPull().then(() => render(true)).catch(() => {}); setInterval(() => { if (!document.hidden) sbPull().then(() => render(true, true)).catch(() => {}); }, 60000); }
showView("pro");
})();
