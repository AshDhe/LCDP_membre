import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const code=readFileSync(new URL("../ESPACE-PARC/rubrique-parc.js",import.meta.url),"utf8");
const html=readFileSync(new URL("../ESPACE-PARC/rdv-parc.html",import.meta.url),"utf8");
const planning=readFileSync(new URL("../ESPACE-PARC/planning-parc.html",import.meta.url),"utf8");
class Element {
  constructor(selectors=[]){this.nodes=new Map(selectors.map(s=>[s,new Element()]));this.children=[];this.dataset={};this.attrs={};this.events={};this.classes=[];this.classList={add:(...c)=>this.classes.push(...c)};}
  querySelector(s){return this.nodes.get(s)||null;}
  cloneNode(){return new Element([...this.nodes.keys()]);}
  append(...els){this.children.push(...els);}
  replaceChildren(...els){this.children=els.flatMap(e=>e.fragment?e.children:[e]);}
  setAttribute(k,v){this.attrs[k]=v;}
  removeAttribute(k){delete this.attrs[k];}
  remove(){}
  addEventListener(k,f){this.events[k]=f;}
  focus(){}
  contains(e){return this.children.includes(e);}
}
test("RDV : même liste de CSS et même hôte que le planning",()=>{
  const css=s=>s.match(/\/CSSBASE\/[\w-]+\.css/g);
  assert.deepEqual(css(html),css(planning));
  assert.match(html,/data-lcdp-rubrique-parc="rdv"/);
  assert.match(html,/id="lcdp-planifier-calendrier-slot"/);
});
test("RDV : navigation et consultation vierges, sans accès aux réservations",async()=>{
  const cal=new Element(["[data-lcdp-calendrier-mois-grid]","[data-lcdp-calendrier-mois-current]","[data-lcdp-calendrier-mois-message]","[data-lcdp-calendrier-mois-prev]","[data-lcdp-calendrier-mois-next]",".lcdp-box-calendrier-mois__body"]);
  const modele=new Element(["[data-lcdp-card-jour-mois-number]",".lcdp-box-card-jour-in-calendrier-mois__slots"]);
  const detail=new Element(["[data-lcdp-calendrier-jour-title]","[data-lcdp-calendrier-jour-meta]","[data-lcdp-calendrier-jour-grid]","[data-lcdp-calendrier-jour-close]",".lcdp-box-calendrier-jour__body","[data-lcdp-box-liste-card]"]);
  const overlay=new Element(), contenu=new Element(["#lcdp-planifier-calendrier-slot"]);
  const appels=[];
  const templates=new Map([
    ["/HTMLBASE/04-calendrier-mois.html",cal],
    ["/HTMLBASE/04-card-jour-in-calendrier-mois.html",modele],
    ["/HTMLBASE/04-calendrier-jour.html",detail]
  ]);
  const env={window:{},document:{body:{dataset:{}},getElementById:id=>id==="lcdp-lightbox-slot"?overlay:null,createElement:()=>new Element(),createTextNode:s=>s,createDocumentFragment:()=>Object.assign(new Element(),{fragment:true}),addEventListener(){},removeEventListener(){}},fetch:()=>{throw Error("Aucun appel de données autorisé");}};
  vm.runInNewContext(code,env);
  const nav={objet:s=>s,fragment:async s=>{appels.push(s);assert.ok(templates.has(s));return {querySelector:()=>templates.get(s)};}};
  assert.equal(await env.window.LCDP_RUBRIQUES_PARC.rendreVue("rdv",{parc:{idparc:"test"},contenu,nav}),true);
  assert.equal(appels.length,3);
  const grille=cal.querySelector("[data-lcdp-calendrier-mois-grid]");
  const jours=()=>grille.children.filter(c=>c.dataset.date);
  assert.ok(jours().length>=28&&jours().length<=31);
  assert.ok(jours().every(c=>!c.disabled&&c.children.length===0));
  const mois=cal.querySelector("[data-lcdp-calendrier-mois-current]");
  const initial=mois.textContent;
  cal.querySelector("[data-lcdp-calendrier-mois-next]").events.click();
  assert.notEqual(mois.textContent,initial);
  cal.querySelector("[data-lcdp-calendrier-mois-prev]").events.click();
  assert.equal(mois.textContent,initial);
  jours()[0].events.click();
  const dialogue=overlay.children[0];
  assert.equal(dialogue.querySelector("[data-lcdp-calendrier-jour-grid]").children.length,0);
  assert.equal(dialogue.querySelector("[data-lcdp-calendrier-jour-meta]").textContent,"");
  dialogue.querySelector("[data-lcdp-calendrier-jour-close]").events.click();
  assert.equal(overlay.children.length,0);
  assert.equal(cal.querySelector("[data-lcdp-calendrier-mois-message]").hidden,true);
  assert.equal(cal.querySelector(".lcdp-box-calendrier-mois__body").children.length,0);
});
