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
  assert.ok(code.includes('/JSBASE/03-formulaire.js'));
  assert.ok(code.includes('await window.LCDP_creerFormulaire(hote,'));
  assert.ok(code.includes('reutiliserModeleChamp:true'));
  assert.ok(code.includes('type:"text",required:true,maxlength:80'));
  assert.ok(code.includes('type:"textarea",required:true,maxlength:300'));
  assert.ok(code.includes('validationNative:true'));
  assert.ok(code.includes('await afficherDeclarationParc(type,parc,contenu,nav)'));
});

test("PARC : les déclarations reprennent les composants de l’espace membre, sans CSS local",()=>{
  const compte=readFileSync(new URL("../ESPACE-MEMBRE/mes-informations.html",import.meta.url),"utf8");
  const compteJs=readFileSync(new URL("../ESPACE-MEMBRE/mes-informations.js",import.meta.url),"utf8");
  const factures=readFileSync(new URL("../ESPACE-MEMBRE/mes-factures-membre.html",import.meta.url),"utf8");
  const da=readFileSync(new URL("../ESPACE-MEMBRE/da-membre.js",import.meta.url),"utf8");
  const dfa=readFileSync(new URL("../ESPACE-MEMBRE/dfa-membre.html",import.meta.url),"utf8");
  const convention=readFileSync(new URL("../ESPACE-PARC/convention-parc.html",import.meta.url),"utf8");
  const titreClasse="lcdp-boxtext__title lcdp-boxtext__title--center";
  assert.ok(factures.includes('class="'+titreClasse+'"'));
  assert.match(compte,/\blcdp-formulaire-unifie\b/);
  assert.ok(compteJs.includes("window.LCDP_creerFormulaire("));
  assert.ok(compteJs.includes("lcdp-text-muted lcdp-boxtext__text--center"));
  assert.ok(da.includes('style: "lcdp-button-primary lcdp-button--haut-etroit"'));
  assert.ok(da.includes('formClassName: "lcdp-box-formulaire--lecture"'));
  assert.ok(dfa.includes("lcdp-central-mobile-first.css"));
  assert.match(convention,/id="lcdp-convention-titre" class="lcdp-boxtext__title lcdp-boxtext__title--center"/);
  assert.match(convention,/id="lcdp-convention-nom-parc" class="lcdp-editorial-page-subtitle"/);
  assert.doesNotMatch(convention,/<style\b|\sstyle\s*=/i);
  const cssCompte=compte.match(/data-lcdp-css="([^"]+)"/)?.[1];
  assert.ok(cssCompte);
  for(const nature of ["reclamation","sinistre"]){
    const html=readFileSync(new URL("../ESPACE-PARC/"+nature+"-parc.html",import.meta.url),"utf8");
    assert.match(html,/class="lcdp-app-page lcdp-formulaire-unifie"/);
    assert.ok(html.includes('data-lcdp-css="'+cssCompte+'"'));
    assert.ok(html.includes('id="lcdp-cgv-titre" class="'+titreClasse+'"'));
    assert.match(html,/id="lcdp-declaration-nom-parc" class="lcdp-boxtext__text--center lcdp-text-muted"/);
    assert.match(html,/id="lcdp-rubrique-parc-contenu" class="lcdp-stack-large"/);
    assert.ok(html.includes("lcdp-central-mobile-first.css"));
    assert.doesNotMatch(html,/<style\b|\sstyle\s*=/i);
  }
  assert.ok(code.includes('formClassName:"lcdp-box-formulaire--lecture"'));
  assert.ok(code.includes('style:"lcdp-button-primary lcdp-button--haut-etroit"'));
  assert.ok(code.includes('contenu.append(hote,historique)'));
});
