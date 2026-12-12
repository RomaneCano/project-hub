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
const { roiCalc, roiTrust, roiVals, roiEff, ROI_LIST } = new Function(src.slice(a, b) + "\nreturn { roiCalc, roiTrust, roiVals, roiEff, ROI_LIST };")();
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

console.log("Simulateurs : tous les tests passent (" + ROI_LIST.length + " champs).");
