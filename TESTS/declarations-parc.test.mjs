import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const code=readFileSync(new URL("../ESPACE-PARC/rubrique-parc.js",import.meta.url),"utf8");
const env={window:{},document:{body:{dataset:{}},getElementById:()=>null}};
vm.runInNewContext(code,env);
const construire=env.window.LCDP_RUBRIQUES_PARC.construireDeclarationParc;
const parc="00000000-0000-4000-8000-000000000001",id="00000000-0000-4000-8000-000000000002";
test("PARC : les deux catégories partagent un contrat et une référence de déclaration",()=>{
  for(const nature of ["reclamation","sinistre"]){
    const d=construire(nature,parc,id," Objet "," Description ");
    assert.equal(d.nature,nature);assert.equal(d.idparc,parc);assert.equal(d.iddeclaration,id);
    assert.equal(d.objet,"Objet");assert.equal(d.texte,"Description");
    assert.equal(Object.keys(d).sort().join(","),"iddeclaration,idparc,nature,objet,texte");
  }
});
test("PARC : limites, identité et catégories invalides sont refusées",()=>{
  assert.equal(construire("reclamation",parc,id,"a".repeat(80),"a".repeat(300)).texte.length,300);
  for(const args of [
    ["autre",parc,id,"objet","description"],["sinistre","autre",id,"objet","description"],
    ["sinistre",parc,"autre","objet","description"],["sinistre",parc,id," ","description"],
    ["sinistre",parc,id,"a".repeat(81),"description"],["sinistre",parc,id,"objet"," "],
    ["sinistre",parc,id,"objet","a".repeat(301)],["sinistre",parc,id,"objet\nfaux","description"]
  ])assert.throws(()=>construire(...args));
});
test("PARC : les retours à la ligne du texte sont conservés sans CR",()=>{
  assert.equal(construire("sinistre",parc,id,"Objet","Une ligne\r\nDeux lignes").texte,"Une ligne\nDeux lignes");
});
test("PARC : pages, formulaire de référence et endpoint commun",()=>{
  for(const nature of ["reclamation","sinistre"]){
    const html=readFileSync(new URL("../ESPACE-PARC/"+nature+"-parc.html",import.meta.url),"utf8");
    assert.ok(html.includes('data-lcdp-rubrique-parc="'+nature+'"'));
    assert.ok(html.includes('src="./rubrique-parc.js"'));
  }
  assert.ok(code.includes('cfg.apiUrl("declarations-parc-api")'));
  assert.ok(code.includes('/HTMLBASE/03-formulaire.html'));
  assert.ok(code.includes('/HTMLBASE/03-champ-formulaire.html'));
  assert.ok(code.includes('await afficherDeclarationParc(type,parc,contenu,nav)'));
});

test("PARC : les déclarations reprennent la coque et les titres de référence, sans CSS local",()=>{
  const compte=readFileSync(new URL("../ESPACE-MEMBRE/mes-informations.html",import.meta.url),"utf8");
  const convention=readFileSync(new URL("../ESPACE-PARC/convention-parc.html",import.meta.url),"utf8");
  assert.match(compte,/\blcdp-formulaire-unifie\b/);
  assert.match(convention,/id="lcdp-convention-titre" class="lcdp-boxtext__title lcdp-boxtext__title--center"/);
  assert.match(convention,/id="lcdp-convention-nom-parc" class="lcdp-editorial-page-subtitle"/);
  assert.doesNotMatch(convention,/<style\b|\sstyle\s*=/i);
  for(const nature of ["reclamation","sinistre"]){
    const html=readFileSync(new URL("../ESPACE-PARC/"+nature+"-parc.html",import.meta.url),"utf8");
    assert.match(html,/class="lcdp-app-page lcdp-formulaire-unifie"/);
    assert.match(html,/id="lcdp-cgv-titre" class="lcdp-mention-connexion"/);
    assert.match(html,/id="lcdp-declaration-nom-parc" class="lcdp-text-strong-lead"/);
    assert.match(html,/id="lcdp-rubrique-parc-contenu" class="lcdp-stack-large"/);
    assert.doesNotMatch(html,/<style\b|\sstyle\s*=/i);
  }
  assert.ok(code.includes('enteteFormulaire.remove()'));
  assert.ok(code.includes('contenu.append(page,historique)'));
});
