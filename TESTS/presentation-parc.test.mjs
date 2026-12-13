import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const code = readFileSync(new URL("../ESPACE-PARC/box-navigation-parc.js", import.meta.url), "utf8");
const idparc = "11111111-2222-4333-8444-555555555555";
const window = {SITE_CONFIG:{
  publicUrl: path => "https://public.example" + path,
  parcUrl: path => "https://membre.example" + path
}};
vm.runInNewContext(code, {window, document:{getElementById:()=>null}});
const nav = window.LCDP_navigationParc;
test("Présentation Parc : page publique unique avec le parc sélectionné", () => {
  const url = new URL(nav.urlRubrique("presentation", idparc));
  assert.equal(url.origin, "https://public.example");
  assert.equal(url.pathname, "/ESPACE-PUBLIC/fiche-parc.html");
  assert.equal(url.searchParams.get("idparc"), idparc);
  assert.equal(url.searchParams.get("contexte"), "parc");
  assert.throws(() => nav.urlRubrique("presentation", "invalide"));
});
test("Présentation Parc : droits du maître et du délégué inchangés", () => {
  assert.equal(nav.peutAccederRubrique({success:true,idresp:"resp",maitre:true},"presentation"),true);
  assert.equal(nav.peutAccederRubrique({success:true,idresp:"resp",maitre:false},"presentation"),true);
  assert.equal(nav.peutAccederRubrique({success:false,idresp:"resp"},"presentation"),false);
});
test("Les autres rubriques restent dans leur espace", () => {
  assert.equal(nav.urlRubrique("planning", idparc), "https://membre.example/ESPACE-PARC/planning-parc.html?idparc=" + idparc);
  assert.equal(nav.urlRubrique("parc", idparc), "https://membre.example/ESPACE-PARC/accueil-parc.html?idparc=" + idparc);
});
