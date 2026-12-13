import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const ctx={window:{}};
vm.runInNewContext(readFileSync(new URL("../ESPACE-PARC/galerie-parc.js",import.meta.url),"utf8"),ctx);
const {estImage,normaliser}=ctx.window.LCDP_galerieParc;
const id="e783f168-702a-4c8f-bcf7-617be1c4d2ec";
const image=nom=>({nom,chemin:"OBJET/IMAG/PARC/41/LA_NOUE/"+nom,sha:"a".repeat(40)});
const liste=images=>({success:true,idparc:id,nom:"LA NOUE",minimum:6,modifiable:true,images});

test("Galerie : seuls les fichiers de galerie courants sont recensés",()=>{
  for(const n of ["01.jpg","photo.webp","images (1).jpg","Photo.PNG"])assert.equal(estImage(n),true,n);
  for(const n of ["card1.webp","CARD2.jpg","acc01.jpg","photo-v1.jpg","README.md","../photo.jpg","a/b.webp"])assert.equal(estImage(n),false,n);
});
test("Galerie : inventaire valide, y compris avec moins de six photos",()=>{
  assert.equal(normaliser(liste([image("01.jpg")]),id).images.length,1);
  assert.equal(normaliser(liste([]),id).images.length,0);
});
test("Galerie : rejette un autre parc, un fichier réservé et les doublons",()=>{
  assert.throws(()=>normaliser({...liste([]),idparc:"autre"},id));
  assert.throws(()=>normaliser(liste([image("card1.webp")]),id));
  assert.throws(()=>normaliser(liste([image("photo.jpg"),image("photo.jpg")]),id));
  assert.throws(()=>normaliser(liste([{...image("photo.jpg"),chemin:"OBJET/IMAG/PARC/41/LA_NOUE/ailleurs/photo.jpg"}]),id));
  assert.throws(()=>normaliser({...liste([]),minimum:5},id));
});


test("Galerie : plus actif à six images, suppression inactive à six ou moins",()=>{
  const droits=ctx.window.LCDP_galerieParc.commandesDisponibles;
  for(const n of [0,5,6,7]){const e=liste(Array.from({length:n},(_,i)=>image("photo"+i+".jpg")));assert.equal(droits(e).ajouter,true);assert.equal(droits(e).supprimer,n>6);assert.equal(droits(e,true).ajouter,false);assert.equal(droits(e,false,"",true).supprimer,false);assert.equal(droits({...e,modifiable:false}).ajouter,false);}
});


test("Galerie : Liste Card commune, images du bandeau et pictogrammes de Mon compte",()=>{
  const code=readFileSync(new URL("../ESPACE-PARC/galerie-parc.js",import.meta.url),"utf8");
  assert.ok(code.includes("/HTMLBASE/04-liste-card.html"));
  assert.ok(code.includes("[data-lcdp-box-liste-card]"));
  assert.ok(code.includes("[data-lcdp-liste-card-list]"));
  assert.ok(code.includes("[data-lcdp-liste-card-commande]"));
  assert.ok(code.includes("commande.replaceChildren(entete)"));
  assert.ok(!code.includes("lcdp-bandeau-image__galerie-liste"));
  assert.ok(!code.includes("showModal("));
  assert.ok(!code.includes("lcdp-bandeau-galerie-ouverte"));
  assert.ok(code.includes("lcdp-bandeau-image__galerie-photo"));
  assert.ok(code.includes("lcdp-button lcdp-button-secondary lcdp-button-mini lcdp-button-mini--picto"));
  assert.ok(!code.includes("lcdp-box-facture-a4"));
  assert.ok(!code.includes("lcdp-box-galerie__card"));
  assert.ok(!code.includes("titre.textContent=etat.nom"));
});


test("Galerie : titre Membre, sous-titre Parc et compteur de référence sans relance technique",()=>{
 const code=readFileSync(new URL("../ESPACE-PARC/galerie-parc.js",import.meta.url),"utf8");
 const html=readFileSync(new URL("../ESPACE-PARC/galerie-parc.html",import.meta.url),"utf8");
 assert.ok(html.includes('class="lcdp-boxtext__title lcdp-boxtext__title--center">GALERIE'));
 assert.ok(html.includes('id="lcdp-galerie-nom-parc" class="lcdp-editorial-page-subtitle"'));
 assert.ok(code.includes("lcdp-pastille-compteur"));
 assert.ok(!code.includes('const reessayer='));
 assert.ok(!code.includes("Consultation seule"));
 assert.ok(!code.includes('const reprendre='));
});
