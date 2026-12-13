import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const code = readFileSync(new URL("../ESPACE-PARC/rubrique-parc.js", import.meta.url), "utf8");
const env = {window:{},document:{body:{dataset:{}},getElementById:()=>null}};
vm.runInNewContext(code,env);
const normaliser=env.window.LCDP_RUBRIQUES_PARC.normaliserPlanningParc;
const id="00000000-0000-4000-8000-000000000001";
function donnees(annee=2028,mois=2){
  return {success:true,idparc:id,annee,mois,planning:Array.from({length:new Date(Date.UTC(annee,mois,0)).getUTCDate()},(_,i)=>({
    date:annee+"-"+String(mois).padStart(2,"0")+"-"+String(i+1).padStart(2,"0"),
    ouverte:true,plages:[],detail:Array.from({length:5},(_,j)=>({plage:"plage"+(j+1),ouverte:j===0,abonnes:0,invites:0,horaires:j===0?[{debut:"06:00",fin:"10:00"}]:[]}))
  }))};
}
test("PARC : ouverture, fermeture et inconnue ne sont pas confondues",()=>{
  const d=donnees(), a=d.planning[0], b=d.planning[1];
  a.ouverte=false; a.detail.forEach(p=>{p.ouverte=false;p.horaires=[];});
  b.ouverte=null; b.detail.forEach(p=>{p.ouverte=null;p.horaires=[];});
  const m=normaliser(d,id,2028,2);
  assert.equal(m.size,29);
  assert.equal(m.get(a.date).ouverte,false);
  assert.equal(m.get(b.date).ouverte,null);
  assert.equal(m.get(d.planning[2].date).ouverte,true);
});
test("PARC : une coche dépend des seuls abonnés, pas de leur nombre d'invités",()=>{
  const d=donnees();d.planning[0].detail[0].abonnes=1;d.planning[0].detail[0].invites=2;
  const m=normaliser(d,id,2028,2);
  assert.equal(m.get(d.planning[0].date).occupe,true);
  assert.equal(m.get(d.planning[1].date).occupe,false);
  assert.equal(m.get(d.planning[0].date).detail[0].invites,2);
});
test("PARC : contrat ancien, données partielles ou invitations orphelines refusés",()=>{
  let d=donnees();delete d.planning[0].detail;assert.throws(()=>normaliser(d,id,2028,2));
  d=donnees();d.planning.pop();assert.throws(()=>normaliser(d,id,2028,2));
  d=donnees();d.planning[0].detail[0].invites=2;assert.throws(()=>normaliser(d,id,2028,2));
  d=donnees();d.planning[0].detail[0].abonnes=-1;assert.throws(()=>normaliser(d,id,2028,2));
  d=donnees();d.planning[0].detail[0].horaires=[];assert.throws(()=>normaliser(d,id,2028,2));
  d=donnees();assert.throws(()=>normaliser(d,"autre-parc",2028,2));
});
test("PARC : le jour fermé conserve les réservations confirmées",()=>{
  const d=donnees();const j=d.planning[0];j.ouverte=false;j.detail.forEach(p=>{p.ouverte=false;p.horaires=[];});
  j.detail[0].abonnes=2;j.detail[0].invites=1;
  const m=normaliser(d,id,2028,2);
  assert.equal(m.get(j.date).ouverte,false);
  assert.equal(m.get(j.date).occupe,true);
});

test("PARC : seuls les jours ouverts avec accès sont marqués et consultables",()=>{
  const etat=env.window.LCDP_RUBRIQUES_PARC.etatJourPlanningParc;
  const verifier=(jour,ouvert,presence)=>{
    const valeur=etat(jour);
    assert.equal(valeur.ouvert,ouvert);
    assert.equal(valeur.presence,presence);
  };
  verifier({ouverte:true,occupe:true},true,true);
  verifier({ouverte:true,occupe:false},true,false);
  verifier({ouverte:false,occupe:true},false,false);
  verifier({ouverte:false,occupe:false},false,false);
  verifier({ouverte:null,occupe:true},false,false);
  verifier(undefined,false,false);
});
