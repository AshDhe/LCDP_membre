import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const code = readFileSync(new URL("../ESPACE-MEMBRE/box-menu-burger-membre.js", import.meta.url), "utf8");
const accueil = "https://membre.lacleduparc.fr/ESPACE-PARC/accueil-parc.html";
const connexion = compte => "https://lacleduparc.fr/ESPACE-PUBLIC/connexion-" + compte + ".html";
const debut = code.indexOf("  async function redirigerCompteBurger(compte)");
const fin = code.indexOf("  async function ouvrirDialogueChangerCompteBurger()", debut);
assert.ok(debut >= 0 && fin > debut);

async function choisir(compte, reponse, routeur = "https://user-routeur-api.lacleduparc.fr") {
  const destinations = [], appels = [];
  const ctx = {
    construireUrlMembre: path => "https://membre.lacleduparc.fr" + path,
    construireUrlConnexionBurger: connexion,
    obtenirWorkerUserRouteurUrlBurger: () => routeur,
    naviguerAvecSpinnerBurger: url => destinations.push(url),
    CONFIG_BURGER_MEMBRE: {},
    console: {error() {}},
    fetch: async (url, opts) => {
      appels.push({url, opts});
      if (reponse instanceof Error) throw reponse;
      return reponse;
    }
  };
  vm.runInNewContext(code.slice(debut, fin) + "\nglobalThis.choisir = redirigerCompteBurger;", ctx);
  await ctx.choisir(compte);
  return {destinations, appels};
}

test("Parc : une session reconnue conserve la redirection du routeur", async () => {
  const r = await choisir("parc", {ok:true, json:async()=>({success:true, connected:true, redirectUrl:accueil})});
  assert.deepEqual(r.destinations,[accueil]);
  assert.equal(r.appels[0].opts.credentials,"include");
  assert.deepEqual(JSON.parse(r.appels[0].opts.body),{compte:"parc"});
});
test("Parc : une session non reconnue doit être vérifiée par l'accueil Parc", async () => {
  const r = await choisir("parc", {ok:true, json:async()=>({success:true, connected:false, redirectUrl:connexion("parc")})});
  assert.deepEqual(r.destinations,[accueil]);
});
test("Parc : indisponibilité, réponse invalide ou routeur non configuré", async () => {
  for (const reponse of [new Error("réseau"),{ok:false},{ok:true,json:async()=>null},{ok:true,json:async()=>{throw Error("JSON");}}]) {
    assert.deepEqual((await choisir("parc",reponse)).destinations,[accueil]);
  }
  assert.deepEqual((await choisir("parc",null,"")).destinations,[accueil]);
});
test("Membre et Coach : redirections habituelles préservées", async () => {
  for(const compte of ["membre","coach"]){
    assert.deepEqual((await choisir(compte,new Error("réseau"))).destinations,[connexion(compte)]);
    assert.deepEqual((await choisir(compte,{ok:true,json:async()=>({redirectUrl:connexion(compte)})})).destinations,[connexion(compte)]);
  }
});
