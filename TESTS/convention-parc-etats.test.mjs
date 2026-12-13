import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const page=readFileSync(new URL('../ESPACE-PARC/convention-parc.html',import.meta.url),'utf8');
const reference=readFileSync(new URL('../ESPACE-MEMBRE/mes-factures-membre.html',import.meta.url),'utf8');
const source=readFileSync(new URL('../ESPACE-PARC/convention-parc.js',import.meta.url),'utf8');
const debut=source.indexOf('  function afficherEtatConvention('),fin=source.indexOf('  const pdfUrls',debut);
assert.ok(debut>=0&&fin>debut);
function element(tag,texte,classe){
  return {tag,classe,children:texte===undefined?[]:[texte],append(...v){this.children.push(...v);},replaceChildren(...v){this.children=v;},setAttribute(){}};
}
const afficher=vm.runInNewContext(source.slice(debut,fin)+'\nafficherEtatConvention',{elem:element,document:{createTextNode:v=>v}});
const texte=n=>typeof n==='string'?n:n.children.map(texte).join('');
test('Titre de la convention : même classe que Mes factures',()=>{
  const classe='lcdp-boxtext__title lcdp-boxtext__title--center';
  assert.ok(reference.includes('class="'+classe+'"'));
  assert.ok(page.includes('id="lcdp-convention-titre" class="'+classe+'"'));
});
test('Le compteur reflète la nouvelle révision, sans conserver le total précédent',()=>{
  const n=element('span');
  afficher(n,{statut:'en_cours',articles_total:23,articles_acceptes:21,a_valider:true},true);
  assert.equal(texte(n),'En cours · 21 / 23 À valider');
  afficher(n,{statut:'en_cours',articles_total:19,articles_acceptes:16,a_valider:true},true);
  assert.equal(texte(n),'En cours · 16 / 19 À valider');
  assert.match(n.children[2].classe,/lcdp-ui-badge--green/);
});
test('Un brouillon non soumis ou un document validé ne porte pas le label vert',()=>{
  const n=element('span');
  afficher(n,{statut:'en_cours',articles_total:null,articles_acceptes:0,a_valider:false},true);
  assert.equal(texte(n),'En cours · Non publié');
  afficher(n,{statut:'valide',articles_total:19,articles_acceptes:19,a_valider:false},true);
  assert.equal(texte(n),'✓ Validé · 19 / 19');
});
test('Le statut global dépend des propositions en attente',()=>{
  const n=element('span');
  afficher(n,{statut:'en_cours',composants:[{a_valider:false},{a_valider:true}]});
  assert.equal(texte(n),'En cours À valider');
  afficher(n,{statut:'en_cours',composants:[{a_valider:false}]});
  assert.equal(texte(n),'En cours');
});

test('Une réponse incohérente ne présente pas un compteur ou un label trompeur',()=>{
  const n=element('span');
  afficher(n,{statut:'en_cours',articles_total:19,articles_acceptes:21,a_valider:true},true);
  assert.equal(texte(n),'Statut indisponible');
});

test('Date de validation réelle, en heure de Paris, uniquement pour une version validée',()=>{
 const n=element('span');
 const etat={statut:'valide',articles_total:19,articles_acceptes:19,valide_le:'2026-12-12T23:30:00Z'};
 afficher(n,etat,true);assert.equal(texte(n),'✓ Validé · 19 / 19 13/12/2026');
 assert.equal(n.children[2].tag,'small');
 afficher(n,{...etat,statut:'en_cours',articles_acceptes:16},true);assert.equal(texte(n),'En cours · 16 / 19');
 afficher(n,{...etat,valide_le:'invalide'},true);assert.equal(texte(n),'✓ Validé · 19 / 19');
});
test('Le PDF disponible utilise le badge vert standard, sinon le badge neutre',()=>{
 assert.ok(source.includes('lien.className = "lcdp-ui-badge--action";'));
 assert.ok(source.includes('lien.className = "lcdp-ui-badge--action lcdp-ui-badge--neutral";'));
 assert.ok(!source.includes('lien.className = "lcdp-ui-badge--action lcdp-ui-badge--red";'));
});

test('Convention Parc : active le profil typographique de lecture du membre',()=>{
 const cgv=readFileSync(new URL('../ESPACE-MEMBRE/cgv-lcdp.html',import.meta.url),'utf8');
 const tokens=html=>html.match(/data-lcdp-css="([^"]+)"/)[1].split(/\s+/);
 assert.ok(tokens(cgv).includes('c032'));
 assert.ok(tokens(reference).includes('c032'));
 assert.ok(tokens(page).includes('c032'));
 assert.doesNotMatch(page,/<style\b|\sstyle\s*=/i);
});
