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
  assert.match(html,/id="lcdp-frequentation-accordeon"/);
  assert.doesNotMatch(html,/box-bar-chart\.js/);
  assert.ok(js.includes('/CSSBASE/bar-chart-dynamique/bar-chart-dynamique.js'));
  assert.match(js,/await afficherFrequentationParc\(parc, contenu, nav\)/);
  assert.match(js,/lecture.mettreAJour\(jour.detail.map/);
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


const frequentation=js.slice(js.indexOf("async function afficherFrequentationParc"),js.indexOf("// Les effectifs",js.indexOf("async function afficherFrequentationParc")));

test("Fréquentation : accordéon officiel fermé initialement et graphique alternatif",()=>{
  assert.ok(html.indexOf('id="lcdp-frequentation-accordeon"')<html.indexOf('id="lcdp-frequentation-mois"'));
  assert.ok(frequentation.includes('/JSBASE/01-accordeon.js'));
  assert.match(frequentation,/LCDP_ACCORDEON\.afficher\(zoneAccordeon,.*ouvrirPremier:false/);
  assert.match(frequentation,/zoneMois.hidden=ouvert;zoneMois.inert=ouvert/);
  assert.match(frequentation,/if\(panneau.hidden\)repli.click\(\)/);
  assert.doesNotMatch(frequentation,/panneau\.hidden\s*=|aria-expanded|lcdp-faq|boutonSimulation|modeTest/);
  const planning=readFileSync(new URL("../ESPACE-PARC/planning-parc.html",import.meta.url),"utf8");
  const feuilles=source=>source.match(/"\/CSSBASE\/[^"]+\.css"/g);
  assert.deepEqual(feuilles(html),feuilles(planning));
  assert.equal(html.match(/data-lcdp-css="([^"]+)"/)[1],planning.match(/data-lcdp-css="([^"]+)"/)[1]);
  assert.match(html,/<body[^>]+class="lcdp-app-page lcdp-mes-acces-page">/);
  assert.doesNotMatch(html,/<style\b|\sstyle=|lcdp-faq|data-lcdp-box-calendrier-mois/i);
});

test("Fréquentation : objets autonomes, sans extraction de navigation de calendrier ni formulaire détourné",()=>{
  for(const path of ["01-navigation-droite-gauche.html","05-table-lecture.html","01-text.html"]){
    assert.ok(frequentation.includes("/HTMLBASE/"+path));
  }
  assert.doesNotMatch(frequentation,/04-calendrier-mois\.html|data-lcdp-calendrier-mois|lcdp-box-champ-formulaire|\.innerHTML|\.style\b/);
  assert.ok(frequentation.includes("parent.append(racine)"));
  assert.ok(frequentation.includes("zoneMois.replaceChildren(boite)"));
  assert.ok(frequentation.includes("corpsJour.append(zoneTable,bilanJour.zone)"));
  assert.ok(frequentation.includes("corpsMois.append(graphique,bilanMois.zone)"));
});

test("Fréquentation : notes de confirmation après les objets et titre sans suffixe",()=>{
  assert.ok(frequentation.includes('note.className="lcdp-box-formulaire__note"'));
  assert.ok(js.includes("Aucune personne attendue ce jour."));
  assert.ok(js.includes("1 personne attendue ce jour."));
  assert.ok(js.includes('total+" personnes attendues ce jour."'));
  assert.ok(js.includes("Aucune fréquentation prévue ce mois-ci."));
  assert.match(html,/<h1 id="lcdp-cgv-titre" class="lcdp-title-page-center">Fréquentation<\/h1>/);
  assert.ok(js.includes('document.getElementById("lcdp-cgv-titre").textContent = "Fréquentation";'));
  assert.ok(!js.includes('"Fréquentation – " + parc.nom'));
});

test("Fréquentation : table de lecture compacte, sans titre Liste ni cartes horaires",()=>{
  assert.ok(frequentation.includes("/JSBASE/05-table-lecture.js"));
  assert.match(frequentation,/LCDP_TABLE_LECTURE\.initialiser\(/);
  assert.match(frequentation,/personnes:p\.abonnes\+p\.invites/);
  assert.doesNotMatch(frequentation,/04-liste-card\.html|04-card-heure-in-calendrier-jour\.html|creerCartePlanningParc/);
  assert.ok(frequentation.includes("zone.append(note)"));
  assert.ok(frequentation.includes("return {zone,note}"));
  assert.ok(frequentation.includes('boite.querySelector("[data-lcdp-boxtext-title]").remove()'));
  assert.doesNotMatch(frequentation,/corpsJour.append\([^)]*jourMessage|corpsMois.append\([^)]*moisMessage/);
});
