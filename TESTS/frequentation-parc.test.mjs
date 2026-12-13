import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const js=readFileSync(new URL("../ESPACE-PARC/rubrique-parc.js",import.meta.url),"utf8");
const html=readFileSync(new URL("../ESPACE-PARC/frequentation-parc.html",import.meta.url),"utf8");
const env={window:{},document:{body:{dataset:{}},getElementById:()=>null}};
vm.runInNewContext(js,env);
const {totalPersonnesAttendues,normaliserPlanningParc,construireSimulationFrequentation}=env.window.LCDP_RUBRIQUES_PARC;

test("Fréquentation : les abonnés et invités déclarés de toutes les plages sont additionnés",()=>{
  assert.equal(totalPersonnesAttendues({detail:[
    {abonnes:2,invites:3},{abonnes:1,invites:4},{abonnes:0,invites:0}
  ]}),10);
  assert.equal(totalPersonnesAttendues({detail:[{abonnes:0,invites:0}]}),0);
  assert.throws(()=>totalPersonnesAttendues({detail:[{abonnes:Number.MAX_SAFE_INTEGER,invites:1}]}),/non conforme/);
});
test("Fréquentation : la source détaillée commune est utilisée, sans indicateur de substitution",()=>{
  assert.equal(typeof normaliserPlanningParc,"function");
  assert.match(js,/nombre:totalPersonnesAttendues\(acces.get\(cle\)\)/);
  assert.match(js,/await chargerPlanningDetailParc\(parc,a,m\)/);
  assert.doesNotMatch(js,/chargerAccesPlanningParc/);
  assert.ok(js.includes('unite:simulationAffichee?"personne(s) fictive(s)":"personne(s) attendue(s)"'));
});
test("Fréquentation : objet graphique centralisé et planning journalier partagé",()=>{
  assert.match(html,/id="lcdp-frequentation-jour-slot"/);
  assert.doesNotMatch(html,/box-bar-chart\.js/);
  assert.ok(js.includes('/CSSBASE/bar-chart-dynamique/bar-chart-dynamique.js'));
  assert.match(js,/await afficherFrequentationParc\(parc, contenu, nav\)/);
  assert.ok(js.includes('ligne.className="lcdp-box-formulaire__options lcdp-box-formulaire__options--lecture"'));
  assert.match(js,/grilleJour.append\(creerCartePlanningParc\(modeleHeure,p\)\)/);
});

test("Simulation Boumois : exactement 15 personnes, 30 jours et cinq plages par jour",()=>{
  const parc={idparc:"test",nom:"Parc de Boumois"};
  const m=construireSimulationFrequentation(parc,2026,11);
  assert.equal(m.size,30);
  assert.equal([...m.values()].reduce((s,j)=>s+totalPersonnesAttendues(j),0),15);
  assert.deepEqual([...m.values()].map(totalPersonnesAttendues).filter(x=>x>0),[2,3,4,1,5]);
  assert.ok([...m.values()].every(j=>j.detail.length===5&&j.ouverte===null));
  assert.equal(totalPersonnesAttendues(m.get("2026-11-12")),4);
});
test("Simulation : exclue des autres parcs, mois et années",()=>{
  const parc={idparc:"test",nom:"Boumois"};
  assert.equal(construireSimulationFrequentation(parc,2026,12),null);
  assert.equal(construireSimulationFrequentation(parc,2025,11),null);
  assert.equal(construireSimulationFrequentation({idparc:"autre",nom:"Autre parc"},2026,11),null);
  assert.match(js,/const simulation=construireSimulationFrequentation\(parc,a,m\)/);
});

test("Fréquentation : accordéon membre fermé par défaut, graphique en vue alternative",()=>{
  assert.match(html,/class="lcdp-faq__question" aria-expanded="false"/);
  assert.match(html,/class="lcdp-faq__panel"[^>]+hidden inert/);
  assert.ok(html.indexOf('id="lcdp-frequentation-jour-slot"')<html.indexOf('id="lcdp-frequentation-mois"'));
  assert.ok(js.includes("zoneMois.hidden=ouvert; zoneMois.inert=ouvert;"));
  assert.ok(js.includes("panneau.hidden=!ouvert; panneau.inert=!ouvert;"));
  assert.ok(js.includes("basculerJour(false);"));
  assert.ok(js.includes("selection=cle; rendreJour(); basculerJour(true);"));
  assert.doesNotMatch(js,/boutonSimulation|modeTest|Activer le test Boumois/);
  const planning=readFileSync(new URL("../ESPACE-PARC/planning-parc.html",import.meta.url),"utf8");
  const feuilles=source=>source.match(/"\/CSSBASE\/[^"]+\.css"/g);
  assert.deepEqual(feuilles(html),feuilles(planning));
  assert.match(html,/<body[^>]+class="lcdp-app-page lcdp-mes-acces-page">/);
  assert.match(html,/<div id="lcdp-mes-acces-slot">/);
  assert.doesNotMatch(html,/<style\b|\sstyle=/i);
});

test("Fréquentation : la navigation utilise le contexte CSS compact de Mes accès",()=>{
  assert.match(html,/<body[^>]+class="[^"]*lcdp-mes-acces-page/);
  const slot=html.indexOf('id="lcdp-planifier-calendrier-slot"');
  assert.ok(slot>=0);
  assert.ok(slot<html.indexOf('id="lcdp-frequentation-navigation-jour"'));
  assert.ok(slot<html.indexOf('id="lcdp-frequentation-navigation-mois"'));
  assert.match(html,/id="lcdp-frequentation-navigation-jour" data-lcdp-box-calendrier-mois/);
  assert.match(html,/id="lcdp-frequentation-navigation-mois" data-lcdp-box-calendrier-mois/);
});

test("Fréquentation : la note de confirmation suit les cinq plages et réutilise le style du planning",()=>{
  assert.ok(html.indexOf('id="lcdp-frequentation-plages"')<html.indexOf('id="lcdp-frequentation-statut-jour"'));
  assert.match(html,/id="lcdp-frequentation-statut-jour" class="lcdp-box-formulaire__note" role="status" aria-live="polite"/);
  assert.ok(js.includes("Aucune personne attendue ce jour."));
  assert.ok(js.includes("1 personne attendue ce jour."));
  assert.ok(js.includes('total+" personnes attendues ce jour."'));
});

test("Fréquentation : titre sans nom du parc et note mensuelle sous le graphique",()=>{
  assert.match(html,/<h1 id="lcdp-cgv-titre" class="lcdp-title-page-center">Fréquentation<\/h1>/);
  assert.ok(js.includes('document.getElementById("lcdp-cgv-titre").textContent = "Fréquentation";'));
  assert.ok(!js.includes('"Fréquentation – " + parc.nom'));
  assert.ok(html.indexOf('id="lcdp-frequentation-graphique"')<html.indexOf('id="lcdp-frequentation-statut-mois"'));
  assert.match(html,/id="lcdp-frequentation-statut-mois" class="lcdp-box-formulaire__note" role="status" aria-live="polite"/);
  assert.ok(js.includes("Aucune fréquentation prévue ce mois-ci."));
});
