/* Pont Gmail du Hub (version 3). À coller dans script.google.com, puis Déployer > Application Web (exécuter en tant que moi, accès : tout le monde).
   Services avancés à activer une fois : « Gmail API ». Changer CLE ci-dessous (le même mot de passe que dans Réglages > Pont Gmail du Hub).
   Cette version : crée le brouillon avec la signature Gmail « Signature CareWay » (réglée comme signature par défaut des nouveaux messages
   dans Gmail > Paramètres > Signature), n'ajoute JAMAIS de pièce jointe, laisse le lien du site tel quel. */
var CLE = "CHANGER-MOI";
function sig_() { try { var s = Gmail.Users.Settings.SendAs.list("me").sendAs, d = s.filter(function (x) { return x.isDefault; })[0] || s[0]; return (d && d.signature) || ""; } catch (e) { return ""; } }
function doPost(e) {
  var p = JSON.parse(e.postData.contents);
  if (p.key !== CLE) return ContentService.createTextOutput(JSON.stringify({ ok: false })).setMimeType(ContentService.MimeType.JSON);
  var sg = sig_(), html = sg ? (p.htmlNoSig || p.html) + '<br><div class="gmail_signature">' + sg + "</div>" : p.html;
  var o = { htmlBody: html }; if (p.cc) o.cc = p.cc; if (p.bcc) o.bcc = p.bcc;
  var d = GmailApp.createDraft(p.to || "", p.subject || "", p.body || "", o);
  return ContentService.createTextOutput(JSON.stringify({ ok: true, id: d.getId() })).setMimeType(ContentService.MimeType.JSON);
}
function doGet(e) {
  var q = e.parameter || {};
  if (q.key !== CLE) return ContentService.createTextOutput(JSON.stringify({ ok: false })).setMimeType(ContentService.MimeType.JSON);
  var ds = GmailApp.getDrafts().filter(function (d) { var m = d.getMessage(); return m.getSubject() === (q.subject || "") && String(m.getTo()).indexOf(q.to || "") >= 0; });
  return ContentService.createTextOutput(JSON.stringify({ ok: true, existe: ds.length > 0, id: ds.length ? ds[0].getId() : "" })).setMimeType(ContentService.MimeType.JSON);
}
