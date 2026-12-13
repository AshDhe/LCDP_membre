import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const lire = nom => readFileSync(new URL("../ESPACE-PARC/"+nom,import.meta.url),"utf8");
const ctx = {window:{},URL};
vm.runInNewContext(lire("publicite-parc.js"),ctx);
const api=ctx.window.LCDP_publiciteParc;
const parc="11111111-2222-4333-8444-555555555555";
const autre="aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const pub="12345678-1234-4234-8234-123456789abc";
const categories=["publicite","benevolat","dfa"];
const ligne=(categorie,mod={})=>({idpublicite:pub,idparc:parc,categorie,texte:"Un texte",datecreation:"2026-12-13T00:00:00Z",datemodification:"2026-12-13T00:00:00Z",...mod});
const liste=(categorie,publicites=[ligne(categorie)])=>({success:true,categorie,publicites});
test("Trois titres, même module et même service",()=>{
  assert.equal(api.categories.publicite,"Publicité");
  assert.equal(api.categories.benevolat,"Bénévolat");
  assert.equal(api.categories.dfa,"DFA");
  for(const c of categories){
    const page=lire(c+"-parc.html");
    assert.ok(page.includes('data-lcdp-rubrique-parc="'+c+'"'));
    assert.ok(page.includes('src="./publicite-parc.js"'));
    assert.ok(page.includes('"lcdp-liste-card.css"'));
    assert.ok(lire("accueil-parc.html").includes('data-lcdp-parc-action="'+c+'"'));
    assert.ok(lire("mes-informations-parc.html").includes('data-lcdp-compte-parc-rubrique="'+c+'"'));
    const u=new URL(api.urlPublication("https://publicite-parc-api.example",parc,c,pub,"/image"));
    assert.equal(u.pathname,"/publicites/"+pub+"/image");
    assert.equal(u.searchParams.get("idparc"),parc);
    assert.equal(u.searchParams.get("categorie"),c);
  }
  assert.ok(lire("rubrique-parc.js").includes("LCDP_publiciteParc.afficher(parc, contenu, nav, type)"));
});
test("Le service doit confirmer la catégorie et le parc, même pour une liste vide",()=>{
  for(const c of categories) {
    assert.equal(api.normaliserListe(liste(c),parc,c).length,1);
    assert.equal(api.normaliserListe(liste(c,[]),parc,c).length,0);
    assert.throws(()=>api.normaliserListe({success:true,publicites:[]},parc,c),/non confirmée/);
    assert.throws(()=>api.normaliserListe(liste(c,[ligne(c,{idparc:autre})]),parc,c),/invalide/);
    assert.throws(()=>api.normaliserListe(liste(c,[ligne(c,{categorie:"autre"})]),parc,c),/invalide/);
  }
  assert.throws(()=>api.normaliserListe(liste("dfa"),parc,"benevolat"),/non confirmée/);
  assert.throws(()=>api.urlPublication("https://example.test",parc,"inconnue"),/invalide/);
});
test("Les 20 mots, dates, identifiants et doublons sont contrôlés",()=>{
  assert.equal(api.normaliserListe(liste("dfa",[ligne("dfa",{texte:Array(20).fill("mot").join(" ")})]),parc,"dfa").length,1);
  for(const p of [
    ligne("dfa",{texte:Array(21).fill("mot").join(" ")}),
    ligne("dfa",{texte:" "}),
    ligne("dfa",{datecreation:"invalide"}),
    ligne("dfa",{datemodification:"2026-12-12T00:00:00Z"}),
    ligne("dfa",{idpublicite:"invalide"})
  ]) assert.throws(()=>api.normaliserListe(liste("dfa",[p]),parc,"dfa"),/invalide/);
  assert.throws(()=>api.normaliserListe(liste("dfa",[ligne("dfa"),ligne("dfa")]),parc,"dfa"),/invalide/);
});

test("Les dates nulles et les identifiants de parc invalides sont refusés",()=>{
  assert.throws(()=>api.normaliserListe(liste("dfa",[ligne("dfa",{datecreation:null})]),parc,"dfa"),/invalide/);
  assert.throws(()=>api.normaliserListe(liste("dfa",[]),"invalide","dfa"),/non confirmée/);
});

test("Les publications utilisent les objets et en-têtes de référence",()=>{
  const js=lire("publicite-parc.js");
  for(const fragment of ["04-liste-card.html","03-formulaire.html","03-champ-formulaire.html","04-card-publicite.html"])assert.ok(js.includes("/HTMLBASE/"+fragment));
  for(const c of categories){const page=lire(c+"-parc.html");assert.ok(page.includes('class="lcdp-boxtext__title lcdp-boxtext__title--center"'));assert.ok(page.includes('id="lcdp-publication-nom-parc" class="lcdp-text-muted"'));}
  assert.ok(js.includes("ajouter.disabled=!serviceDisponible"));
  assert.ok(js.includes("await chargerListe()"));
  assert.ok(!js.includes("lcdp-title-section"));
});

test("Les titres de référence restent ceux du Membre et le diagnostic distingue HTTP et réseau",()=>{
  const ref=readFileSync(new URL("../ESPACE-MEMBRE/mes-factures-membre.html",import.meta.url),"utf8");
  assert.ok(ref.includes('class="lcdp-boxtext__title lcdp-boxtext__title--center"'));
  assert.ok(lire("publicite-parc.js").includes('heading.classList.replace("lcdp-box-liste-card__title","lcdp-boxtext__title")'));
  for(const c of categories){
    const page=lire(c+"-parc.html");
    assert.ok(page.includes('id="lcdp-cgv-titre" class="lcdp-boxtext__title lcdp-boxtext__title--center"'));
    assert.ok(page.includes('id="lcdp-publication-nom-parc" class="lcdp-text-muted"'));
  }
  const js=lire("publicite-parc.js");
  assert.ok(js.includes("réseau ou CORS"));
  assert.ok(js.includes('" (HTTP "+r.status+")"'));
});

test("Carte et titres : gabarit unique, dates horodatées et sous-titre éditorial",()=>{
  const js=lire("publicite-parc.js");
  assert.ok(js.includes('nav.fragment(nav.objet("/HTMLBASE/04-card-publicite.html"))'));
  assert.ok(js.includes('q(modele.cloneNode(true),"[data-lcdp-publication-card]")'));
  assert.ok(!js.includes("carte.innerHTML"));
  assert.ok(!js.includes('heading.classList.add("lcdp-boxtext__title")'));
  assert.ok(js.includes('el("h2","lcdp-boxtext__title lcdp-boxtext__title--center"'));
  assert.ok(js.includes('ancienTitre.replaceWith(h)'));
  assert.ok(js.includes('horodatage.dateTime=valeur'));
  for(const c of categories){
    const page=lire(c+"-parc.html");
    assert.ok(!page.includes('id="lcdp-cgv-titre" class="lcdp-mention-connexion"'));
    assert.ok(page.includes('id="lcdp-rubrique-parc-statut" class="lcdp-text-muted"'));
  }
});
