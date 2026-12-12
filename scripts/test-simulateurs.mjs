#!/usr/bin/env node
// Tests des formules des simulateurs de rentabilité (pro.js, entre ROI-CALC-START et ROI-CALC-END).
// Toutes les valeurs ci-dessous sont fictives. Lancer : node scripts/test-simulateurs.mjs
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "pro.js"), "utf8");
const a = src.indexOf("/*ROI-CALC-START*/"), b = src.indexOf("/*ROI-CALC-END*/");
assert(a > 0 && b > a, "bornes du calcul introuvables dans pro.js");
const { roiCalc, roiCalcT, roiCalcM, roiTrust, roiVals, roiEff, ROI_LIST, ROI_RT, ROI_RM } = new Function(src.slice(a, b) + "\nreturn { roiCalc, roiCalcT, roiCalcM, roiTrust, roiVals, roiEff, ROI_LIST, ROI_RT, ROI_RM };")();
const near = (x, y, m) => assert(Math.abs(x - y) < 1e-6, (m || "") + " : attendu " + y + ", obtenu " + x);
const warn = (r, re) => r.W.some(x => re.test(x.t));

// jeu de base fictif (une seule voie de réorientation, un seul payeur, pour des calculs vérifiables à la main)
const base = {
  vol_amb_a80: 10, vol_vsl_a80: 0, vol_taxi_a80: 0, vol_amb_oth: 0, vol_vsl_oth: 0, vol_taxi_oth: 0,
  cost_amb: 100, cost_vsl: 60, cost_taxi: 40, reo_amb_vsl: 50, reo_vsl_taxi: 0, adoption: 80,
  inc_n: 100, inc_red: 50, inc_indem: 50, inc_cost: 20,
  t_dossiers: 1200, t_before: 15, t_after: 10, t_rate: 30, t_overlap: 0,
  sw_cost: 1000, sw_share: 50,
  licence: 1000, c_integ: 0, c_train: 0, c_other: 0, c_maint: 0, c_years: 3, c_tva: 0, roi_target: 0,
  w_direct: 200, w_fixed: 100, w_setup_cost: 0, w_setup_price: 0, w_margin: 20, w_fixed_total: 10000
};

// 1. unités : mensuel -> annuel (x12), pourcentage -> fraction, minutes -> heures
let r = roiCalc(base);
// économie de mode = 12 x 10 transports x 50 % x 80 % x (100 - 60) = 1920
near(r.mode.a80.v, 1920, "économie de mode annuelle");
// incidents = 100 x 50 % x 50 % x 20 = 500 ; recouvrement : réorienté = 12 x 10 x 50 % x 80 % = 48 sur 120 par an = 40 %
near(r.reoShare, 0.4, "part réorientée");
near(r.inc, 500 * 0.6, "incidents sans double comptage");
// tout le volume est en article 80 : l'établissement garde 100 % de l'économie d'incidents
near(r.incEtab, 300, "incidents établissement"); near(r.incAM, 0, "incidents autres payeurs");
// logiciel = 1000 x 50 % = 500
near(r.sw, 500, "logiciel supprimé");
near(r.direct.v, 1920 + 300 + 500, "économies directes");
// temps = 1200 x 80 % x (15 - 10) / 60 = 80 h ; x 30 = 2400
near(r.hours, 80, "heures récupérées"); near(r.timeGross, 2400, "valeur du temps"); near(r.timeCounted, 2400, "valeur du temps comptée");

// 2. coût client, gain, retour (sans TVA ni coûts uniques : coût total = licence)
near(r.costAnnual, 1000, "coût total = licence");
near(r.gainNet, 2720 - 1000, "gain net direct");
near(r.roi, (2720 - 1000) / 1000, "retour sur investissement");
near(r.gainEco, 2720 + 2400 - 1000, "gain économique net");

// 3. première année et années suivantes, coûts uniques annualisés, TVA non récupérable
r = roiCalc({ ...base, c_integ: 3000, c_train: 600, c_other: 0, c_maint: 100, c_tva: 20, c_years: 3 });
near(r.unique, 3600, "coûts uniques");
near(r.costAnnual, (1000 + 3600 / 3 + 100) * 1.2, "coût total annuel avec TVA");
near(r.cost1, (1000 + 3600 + 100) * 1.2, "coût première année");
near(r.costNext, (1000 + 100) * 1.2, "coût années suivantes");
assert(r.roi1 < r.roiNext, "le retour de la première année est inférieur à celui des années suivantes");
near(r.roiNext, (2720 - 1100 * 1.2) / (1100 * 1.2), "retour années suivantes");

// 4. prix plafond : en appliquant ce prix, le retour direct vaut exactement le retour visé
for (const [tgt, tva] of [[0, 0], [30, 0], [30, 20], [100, 20]]) {
  const p = { ...base, c_integ: 3000, c_maint: 100, c_tva: tva, roi_target: tgt };
  const c = roiCalc(p), c2 = roiCalc({ ...p, licence: c.ceil });
  near(c2.roi, tgt / 100, "retour au prix plafond (cible " + tgt + " %, TVA " + tva + " %)");
}
near(roiCalc({ ...base, roi_target: 0, c_integ: 0 }).ceil, 2720, "plafond à retour nul = économies directes");

// 5. données inconnues : jamais assimilées à zéro
let u = { ...base }; delete u.cost_amb;
r = roiCalc(u);
assert(r.mode.a80.partial && r.mode.a80.miss.some(x => /Ambulance/.test(x)), "un coût inconnu rend la réorientation concernée inconnue (partielle)");
assert.notEqual(r.direct.v, null, "les autres lignes restent comptées");
u = { ...base }; delete u.cost_amb; delete u.cost_vsl; delete u.cost_taxi;
assert.equal(roiCalc(u).mode.a80.v, null, "aucun coût connu : économie de mode inconnue, pas nulle");
assert(r.direct.partial && warn(r, /partielles/), "les économies directes sont signalées partielles");
r = roiCalc({});
assert.equal(r.direct.v, null); assert.equal(r.costAnnual, null); assert.equal(r.roi, null); assert.equal(r.ceil, null); assert.equal(r.floor, null);
assert.equal(r.interval.s, "incomplet");
assert(warn(r, /Licence testée non renseignée/) && warn(r, /Aucune donnée fiable/));
// zéro explicite (valeur saisie) différent de vide
r = roiCalc({ ...base, adoption: 0 });
near(r.mode.a80.v, 0, "adoption nulle donne une économie nulle, pas inconnue");
r = roiCalc({ ...base, adoption: null });
assert.equal(r.mode.a80.v, null, "adoption vide donne une économie inconnue");
assert.equal(roiEff({ v: 5, st: "inconnu" }), null, "statut inconnu = vide");
assert.equal(roiEff({ v: "", st: "declare" }), null); assert.equal(roiEff({ v: 0, st: "declare" }), 0);
const vals = roiVals({ licence: { v: 12, st: "declare" }, c_tva: { v: 3, st: "inconnu" } });
assert.equal(vals.licence, 12); assert.equal(vals.c_tva, null);

// 6. valeurs hors plage : ignorées avec avertissement
r = roiCalc({ ...base, adoption: 150, cost_amb: -5 });
assert.equal(r.v.adoption, null); assert.equal(r.v.cost_amb, null); assert(warn(r, /hors plage/));
assert.equal(roiCalc({ ...base, c_years: 0 }).v.c_years, null, "durée nulle refusée");

// 7. temps : valeur non comptée ailleurs
r = roiCalc({ ...base, t_overlap: 25 }); near(r.timeCounted, 2400 * 0.75, "temps déjà compté ailleurs");
r = roiCalc({ ...base, t_overlap: null }); assert.equal(r.timeCounted, null); assert.equal(r.gainEco, null); assert(warn(r, /non comptée ailleurs/));
r = roiCalc({ ...base, t_after: 20 }); assert(r.hours < 0 && warn(r, /supérieur au temps avant/));

// 8. double comptage incidents / réorientation : jamais plus que les incidents bruts, pas de correction sans volumes
r = roiCalc({ ...base, reo_amb_vsl: 100, adoption: 100 }); near(r.inc, 0, "tout réorienté : plus d'incident à compter");
u = { ...base }; delete u.reo_amb_vsl; r = roiCalc(u); near(r.inc, 500, "sans correction possible"); assert(warn(r, /Double comptage possible/));

// 9. ventilation par payeur
r = roiCalc({ ...base, vol_amb_oth: 30, vol_vsl_oth: 0, vol_taxi_oth: 0 });
near(r.mode.oth.v, 12 * 30 * 0.5 * 0.8 * 40, "économie de mode autres payeurs");
near(r.incEtab + r.incAM, r.inc, "incidents répartis sans perte"); near(r.incEtab / r.inc, 10 / 40, "répartition au prorata des volumes");
near(r.direct.v, r.mode.a80.v + r.incEtab + r.sw, "les économies des autres payeurs ne sont pas comptées chez l'établissement");

// 10. rentabilité de CareWay : plancher, marge, contribution, seuil
r = roiCalc(base);
near(r.fullCost, 300, "coût complet"); near(r.floor, 300 / 0.8, "prix plancher");
near(r.contrib, 800, "contribution marginale"); near(r.margeC, 700, "marge complète"); near(r.margeTaux, 0.7, "taux de marge");
assert.equal(r.breakeven, Math.ceil(10000 / 800), "seuil de rentabilité global");
// prestation initiale vendue sous son coût : le manque est reporté sur la licence, annualisé
r = roiCalc({ ...base, w_setup_cost: 3000, w_setup_price: 2100 });
near(r.fullCost, 300 + 900 / 3, "manque de la prestation initiale annualisé");
r = roiCalc({ ...base, w_setup_cost: 3000, w_setup_price: 5000 }); near(r.fullCost, 300, "prestation bénéficiaire : rien à reporter");
r = roiCalc({ ...base, w_setup_cost: 3000, w_setup_price: null }); assert.equal(r.floor, null, "un seul des deux : plancher non calculable");
// marge impossible : jamais de prix arbitraire
for (const m of [100, 100.0]) { r = roiCalc({ ...base, w_margin: m }); assert.equal(r.floor, null); assert(r.margeImpossible && warn(r, /Marge impossible/)); }
r = roiCalc({ ...base, w_margin: 130 }); assert.equal(r.floor, null, "marge supérieure à 100 % refusée");
near(roiCalc({ ...base, w_margin: 0 }).floor, 300, "marge nulle : plancher = coût complet");
r = roiCalc({ ...base, licence: 150 }); assert.equal(r.breakeven, null); assert(warn(r, /Contribution marginale nulle ou négative/));

// 11. intervalle plancher / plafond
r = roiCalc(base); // plancher 375, plafond 2720
assert.equal(r.interval.s, "viable"); near(r.interval.lo, 375); near(r.interval.hi, 2720); assert.equal(r.interval.pos, "dans");
r = roiCalc({ ...base, licence: 100 }); assert.equal(r.interval.pos, "sous");
r = roiCalc({ ...base, licence: 5000 }); assert.equal(r.interval.pos, "au-dessus");
r = roiCalc({ ...base, w_direct: 4000, w_fixed: 1000 }); // plancher 6250 > plafond 2720
assert.equal(r.interval.s, "non-viable"); assert(warn(r, /Offre non viable/), "offre non viable signalée");
assert(!("price" in r.interval) && r.interval.lo > r.interval.hi, "aucun prix proposé");
r = roiCalc({ ...base, sw_cost: 0, vol_amb_a80: 0, inc_n: 0, roi_target: 500, c_maint: 5000 }); assert(r.ceil <= 0); assert.equal(r.interval.s, "non-viable");

// 12. avant / après et approche économique
r = roiCalc(base);
const tr = r.ba.find(x => /article 80/.test(x.l)); near(tr.b, 12 * 10 * 100, "transports avant"); near(tr.a, 12 * 10 * 100 - 1920, "transports après");
near(r.ba[r.ba.length - 1].a, r.costAnnual, "coût de la solution après");
near(r.ceilEco, 2720 + 2400, "plafond économique = économies directes + temps");

// 13. fiabilité des statuts
const t = roiTrust({ licence: { v: 1, st: "mesure" }, adoption: { v: 2, st: "declare" }, inc_n: { v: 3, st: "hypothese" }, c_tva: { v: null, st: "inconnu" }, w_margin: { v: 9, st: "mesure" } });
assert.equal(t.mesure, 1, "les données internes ne comptent pas dans la fiabilité"); assert.equal(t.declare, 1); assert.equal(t.hypothese, 1);
assert.equal(t.mesure + t.declare + t.hypothese + t.inconnu, ROI_LIST.filter(f => !f.int).length);

// ---------------- Phase 2 : simulateur transporteur (par véhicule, par an) ----------------
const tb = {
  veh_n: 10, t_courses: 100, t_adopt: 50, t_before: 6, t_after: 3, t_rate: 30, t_overlap: 0,
  km_before: 1000, km_after: 800, km_cost: 0.5, km_attr: 50, loss_before: 4, loss_after: 2, loss_val: 50, loss_attr: 100,
  ca_month: 6000, dso_before: 60, dso_after: 30, fin_rate: 5,
  sub_month: 50, c_setup: 0, c_equip: 0, c_years: 3, c_tva: 0, roi_target: 0,
  w_support: 100, w_host: 50, w_fixed: 50, w_margin: 20, w_fixed_total: 10000
};
const tT = roiCalcT(tb);
// temps : 100 x 12 x 50 % x 3 min / 60 = 30 h, x 30 = 900
near(tT.hours, 30, "T heures"); near(tT.timeGross, 900, "T valeur du temps"); near(tT.timeCounted, 900, "T temps compté");
// kilomètres à vide : 12 x (1000 - 800) x 50 % x 0,5 = 600 ; pertes : 12 x (4 - 2) x 100 % x 50 = 1200
near(tT.kmSave, 600, "T km à vide évités"); near(tT.lossSave, 1200, "T pertes évitées"); near(tT.direct.v, 1800, "T gains directs");
// abonnement mensuel x 12, aucune commission, gain net, retour
near(tT.priceYear, 600, "T abonnement annuel"); near(tT.costAnnual, 600, "T coût annuel"); near(tT.gainNet, 1200, "T gain net"); near(tT.roi, 2, "T retour");
near(tT.gainEco, 2100, "T gain économique"); near(tT.fleetGain, 12000, "T gain de flotte");
// trésorerie distincte : 6000 x 12 / 365 x (60 - 30) jours ; absente du gain net
near(tT.bfr, 6000 * 12 / 365 * 30, "T besoin en fonds de roulement libéré"); near(tT.finGain, 6000 * 12 / 365 * 30 * 0.05, "T coût de financement évité");
near(roiCalcT({ ...tb, ca_month: 60000 }).gainNet, 1200, "T la trésorerie ne change pas le gain net");
// abonnement annuel prioritaire sur douze mensualités, avec écart
r = roiCalcT({ ...tb, sub_year: 500 }); near(r.priceYear, 500, "T annuel retenu"); near(r.subGap, 100, "T écart annuel / mensuel"); assert(warn(r, /prix annuel est retenu/));
near(r.prepay, 500, "T abonnement annuel payé d'avance");
r = roiCalcT({ ...tb, sub_month: null, sub_year: 480 }); near(r.priceYear, 480); assert.equal(r.subGap, null);
// coûts uniques annualisés, TVA, première année et suivantes
r = roiCalcT({ ...tb, c_setup: 300, c_equip: 60, c_tva: 20 });
near(r.costAnnual, (600 + 100 + 60) * 1.2, "T coût annuel avec TVA"); near(r.cost1, (600 + 300 + 60) * 1.2); near(r.costNext, (600 + 60) * 1.2); assert(r.roi1 < r.roiNext);
// prix plafond : retour exact au prix plafond, par véhicule
for (const [tgt, tva] of [[0, 0], [30, 0], [30, 20], [100, 20]]) {
  const p = { ...tb, sub_month: null, c_setup: 300, c_equip: 60, c_tva: tva, roi_target: tgt }, c = roiCalcT({ ...p, sub_year: 1 }), c2 = roiCalcT({ ...p, sub_year: c.ceil });
  near(c2.roi, tgt / 100, "T retour au prix plafond (cible " + tgt + " %, TVA " + tva + " %)");
}
near(roiCalcT(tb).ceil, 1800, "T plafond à retour nul = gains directs");
// rentabilité de CareWay par véhicule : plancher, contribution, marge, seuil en véhicules
near(tT.fullCost, 200, "T coût complet"); near(tT.floor, 250, "T prix plancher"); near(tT.contrib, 450, "T contribution"); near(tT.margeC, 400, "T marge complète"); assert.equal(tT.breakeven, Math.ceil(10000 / 450));
assert.equal(tT.interval.s, "viable"); near(tT.interval.lo, 250); near(tT.interval.hi, 1800); assert.equal(tT.interval.pos, "dans"); assert.equal(roiCalcT({ ...tb, sub_month: 10 }).interval.pos, "sous"); assert.equal(roiCalcT({ ...tb, sub_month: 200 }).interval.pos, "au-dessus");
r = roiCalcT({ ...tb, w_support: 3000 }); assert.equal(r.interval.s, "non-viable"); assert(warn(r, /Offre non viable/)); assert(!("price" in r.interval), "T aucun prix proposé");
r = roiCalcT({ ...tb, w_margin: 100 }); assert.equal(r.floor, null); assert(r.margeImpossible && warn(r, /Marge impossible/));
// inconnu = vide, jamais zéro
r = roiCalcT({}); assert.equal(r.direct.v, null); assert.equal(r.costAnnual, null); assert.equal(r.roi, null); assert.equal(r.ceil, null); assert.equal(r.floor, null); assert.equal(r.bfr, null); assert.equal(r.interval.s, "incomplet");
assert(warn(r, /Abonnement testé non renseigné/) && warn(r, /Aucune donnée fiable/));
u = { ...tb }; delete u.km_cost; r = roiCalcT(u); assert(r.direct.partial && r.kmSave === null && near(r.direct.v, 1200) === undefined && warn(r, /partiels/), "T un coût au km inconnu rend la ligne inconnue, pas nulle");
u = { ...tb }; delete u.ca_month; r = roiCalcT(u); assert.equal(r.bfr, null); assert.equal(r.finGain, null); near(r.gainNet, 1200, "T trésorerie inconnue sans effet sur le gain");
r = roiCalcT({ ...tb, km_before: 800 }); near(r.kmSave, 0, "T écart nul = économie nulle saisie, pas inconnue");
r = roiCalcT({ ...tb, km_attr: null }); assert.equal(r.kmSave, null);
r = roiCalcT({ ...tb, t_overlap: null }); assert.equal(r.timeCounted, null); assert.equal(r.gainEco, null); assert(warn(r, /non comptée ailleurs/));
r = roiCalcT({ ...tb, t_adopt: 150, km_cost: -1 }); assert.equal(r.v.t_adopt, null); assert.equal(r.v.km_cost, null); assert(warn(r, /hors plage/));
r = roiCalcT({ ...tb, km_after: 1200 }); assert(r.kmSave < 0 && warn(r, /kilomètres à vide après dépassent/));
r = roiCalcT({ ...tb, dso_after: 90 }); assert(r.bfr < 0 && warn(r, /augmente/));
// les coûts internes sont marqués internes (exclus de l'export)
r = roiCalcT({ ...tb, w_support: 3000 }); assert(r.W.filter(x => /non viable/.test(x.t)).every(x => !x.int), "offre non viable visible dans l'export");
assert(roiCalcT({ ...tb, w_margin: 100 }).W.find(x => /Marge impossible/.test(x.t)).int, "marge impossible : avertissement interne");
// avant / après
near(tT.ba[0].b, 12 * 1000 * 0.5); near(tT.ba[0].a, 12 * 1000 * 0.5 - 600); near(tT.ba[tT.ba.length - 1].a, tT.costAnnual);
{ const tt = roiTrust({ sub_month: { v: 1, st: "mesure" }, w_margin: { v: 9, st: "mesure" }, km_cost: { v: 2, st: "declare" } }, ROI_RT.L); assert.equal(tt.mesure, 1); assert.equal(tt.declare, 1); assert.equal(tt.mesure + tt.declare + tt.hypothese + tt.inconnu, ROI_RT.L.filter(f => !f.int).length); }

// ---------------- Phase 2 : simulateur médecin (freemium, par médecin et par an) ----------------
const mb = {
  m_docs: 100, m_use: 50, m_free: 1, m_prem: 3, m_rate: 60, m_conv: 50,
  price_month: 50, hosp_share: 0, c_tva: 0, roi_target: 0,
  ai_unit: 0.1, w_sup: 40, f_ai: 5, f_sup: 5, w_host: 10, w_fixed: 20, w_margin: 20, conv_t: 10, w_fixed_total: 10000
};
const mM = roiCalcM(mb);
// gain incrémental : 100 x 12 x 50 % = 600 dossiers ; (3 - 1) min / 60 = 20 h ; x 60 = 1200 ; x 50 % valorisable = 600
near(mM.hours, 20, "M heures en plus du gratuit"); near(mM.timeGross, 1200, "M valeur du temps en plus"); near(mM.gain, 600, "M gain incrémental");
near(mM.price, 600, "M prix annuel"); near(mM.costAnnual, 600, "M coût annuel"); near(mM.gainNet, 0, "M gain net"); near(mM.roi, 0, "M retour");
near(mM.ba[0].a - mM.ba[0].b, mM.gain, "M avant/après : l'écart est le gain incrémental seul"); near(mM.ba[0].b, 600 * 1 / 60 * 60 * 0.5, "M valeur du temps avec l'offre gratuite");
near(roiCalcM({ ...mb, roi_target: 20, c_tva: 20 }).ceil, 600 / (1.2 * 1.2), "M plafond avec retour visé et TVA");
for (const [tgt, tva] of [[0, 0], [30, 0], [30, 20], [100, 20]]) { const p = { ...mb, c_tva: tva, roi_target: tgt }, c = roiCalcM(p), c2 = roiCalcM({ ...p, price_month: c.ceil / 12 }); near(c2.roi, tgt / 100, "M retour au prix plafond"); }
// coût IA selon l'usage réel : 0,1 x 600 dossiers = 60 ; coûts direct, complet, charge d'un médecin gratuit
near(mM.aiCost, 60, "M coût IA"); near(roiCalcM({ ...mb, m_use: 100 }).aiCost, 120, "M le coût IA suit l'usage"); near(mM.cPd, 110, "M coût direct"); near(mM.fullCost, 130, "M coût complet"); near(mM.freeCost, 20, "M charge du gratuit");
// plancher : le premium porte la charge des médecins gratuits qui ne convertissent pas = (130 + 9 x 20) / 0,8
near(mM.floor, 310 / 0.8, "M prix plancher"); near(roiCalcM({ ...mb, conv_t: 100 }).floor, 130 / 0.8, "M conversion totale : plus de charge gratuite");
assert(roiCalcM({ ...mb, conv_t: 5 }).floor > mM.floor, "plus la conversion visée est basse, plus le plancher monte");
// seuil de conversion à un prix donné : à ce prix, la conversion nécessaire est celle du plancher
near(mM.convMin, 20 / (600 * 0.8 - 130 + 20), "M seuil de conversion");
{ const f = roiCalcM({ ...mb, price_month: mM.floor / 12 }); near(f.convMin, 0.1, "M au prix plancher, le seuil vaut la conversion visée"); }
r = roiCalcM({ ...mb, price_month: 5 }); assert.equal(r.convMin, null); assert(r.convImpossible && warn(r, /ne couvre pas son propre coût complet/));
r = roiCalcM({ ...mb, conv_t: 2 }); assert(warn(r, /inférieur au seuil nécessaire/));
near(mM.contrib, 490); near(mM.margeC, 470); near(mM.contribNet, 490 - 9 * 20); assert.equal(mM.breakeven, Math.ceil(10000 / 310));
assert.equal(mM.interval.s, "viable"); near(mM.interval.lo, 387.5); near(mM.interval.hi, 600); assert.equal(mM.interval.pos, "dans"); assert.equal(roiCalcM({ ...mb, price_month: 80 }).interval.pos, "au-dessus"); assert.equal(roiCalcM({ ...mb, price_month: 20 }).interval.pos, "sous");
r = roiCalcM({ ...mb, w_fixed: 5000 }); assert.equal(r.interval.s, "non-viable"); assert(warn(r, /Offre non viable/));
r = roiCalcM({ ...mb, w_margin: 100 }); assert.equal(r.floor, null); assert(r.margeImpossible && warn(r, /Marge impossible/));
assert.equal(roiCalcM({ ...mb, conv_t: 0 }).floor, null, "conversion nulle : pas de plancher");
// le premium n'apporte rien de plus que le gratuit : aucun prix ne se justifie
r = roiCalcM({ ...mb, m_prem: 1 }); near(r.gain, 0); near(r.ceil, 0); assert.equal(r.interval.s, "non-viable"); assert(warn(r, /ne fait pas gagner plus de temps/));
// hospitaliers : avertir, jamais de double facturation avec la licence de l'établissement
assert(!warn(roiCalcM({ ...mb, hosp_share: 0 }), /hospitaliers/), "aucun hospitalier couvert : pas d'avertissement");
r = roiCalcM({ ...mb, hosp_share: 30 }); near(r.billable, 0.7); assert(warn(r, /Médecins hospitaliers : le premium individuel n'est facturé qu'aux médecins non couverts/));
r = roiCalcM({ ...mb, hosp_share: 100 }); assert.equal(r.interval.s, "sans-objet"); near(r.billable, 0); assert(warn(r, /aucun abonnement individuel/));
r = roiCalcM({ ...mb, hosp_share: null }); assert.equal(r.billable, null); assert(warn(r, /double facturation/));
// inconnu = vide, jamais zéro
r = roiCalcM({}); assert.equal(r.gain, null); assert.equal(r.costAnnual, null); assert.equal(r.roi, null); assert.equal(r.ceil, null); assert.equal(r.floor, null); assert.equal(r.convMin, null); assert.equal(r.aiCost, null); assert.equal(r.interval.s, "incomplet");
assert(warn(r, /Prix du premium testé non renseigné/) && warn(r, /Aucune donnée fiable/));
r = roiCalcM({ ...mb, m_conv: null }); assert.equal(r.gain, null); assert.equal(r.gainNet, null); assert(warn(r, /réellement valorisable non renseignée/));
r = roiCalcM({ ...mb, ai_unit: null }); assert.equal(r.aiCost, null); assert.equal(r.floor, null); assert.equal(r.fullCost, null);
r = roiCalcM({ ...mb, m_use: 0 }); near(r.gain, 0, "M usage nul saisi = gain nul, pas inconnu"); near(r.aiCost, 0);
r = roiCalcM({ ...mb, m_use: 140, m_rate: -1 }); assert.equal(r.v.m_use, null); assert.equal(r.v.m_rate, null); assert(warn(r, /hors plage/));
// coûts internes : avertissements internes exclus de l'export
for (const re of [/Marge impossible/, /propre coût complet/, /inférieur au seuil/]) { const x = re.test("Marge impossible") ? roiCalcM({ ...mb, w_margin: 100 }) : re.test("propre coût complet") ? roiCalcM({ ...mb, price_month: 5 }) : roiCalcM({ ...mb, conv_t: 2 }); assert(x.W.find(y => re.test(y.t)).int, String(re)); }
{ const tt = roiTrust({ price_month: { v: 1, st: "declare" }, conv_t: { v: 9, st: "mesure" }, m_use: { v: 4, st: "hypothese" } }, ROI_RM.L); assert.equal(tt.declare, 1); assert.equal(tt.hypothese, 1); assert.equal(tt.mesure, 0, "les données internes ne comptent pas"); assert.equal(tt.mesure + tt.declare + tt.hypothese + tt.inconnu, ROI_RM.L.filter(f => !f.int).length); }

// ---------------- garde-fous du dépôt public ----------------
const ph2 = src.slice(src.indexOf("// --- Phase 2"), src.indexOf("/*ROI-CALC-END*/")) + src.slice(src.indexOf("const ROI_ROWS_T"), src.indexOf("const roiEF = {"));
assert(!/—|–/.test(ph2), "aucun tiret cadratin dans les textes de la phase 2");
assert(!/[\u{1F300}-\u{1FAFF}☀-➿]/u.test(ph2), "aucun émoji");
assert(!/<h\d[^>]*>[^<]*&[^a-z#]/.test(src.slice(src.indexOf("function roiPage"), src.indexOf("function roiAct"))), "pas de « & » dans un titre");

console.log("Simulateurs : tous les tests passent (" + ROI_LIST.length + " champs établissement, " + ROI_RT.L.length + " transporteur, " + ROI_RM.L.length + " médecin).");
