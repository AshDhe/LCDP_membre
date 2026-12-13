import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const lire = nom => readFileSync(new URL("../ESPACE-COACH/" + nom, import.meta.url), "utf8");
test("COACH : les deux accès Mon compte ouvrent la même page", () => {
  assert.match(lire("accueil-coach.html"), /href="\.\/mes-informations-coach\.html"/);
  assert.match(lire("box-menu-burger-coach.js"), /\["Mon compte",ctx\.urlEspace\("\/ESPACE-COACH\/mes-informations-coach\.html"\)\]/);
  assert.doesNotMatch(lire("accueil-coach.js"), /La page Mon compte de l’espace COACH sera créée/);
});
test("COACH : compte masqué, session dédiée et gabarit commun", () => {
  const page = lire("mes-informations-coach.html"), controle = lire("accueil-coach.js");
  assert.match(page, /id="lcdp-accueil-contenu" hidden/);
  assert.match(page, /\/CSSBASE\/moncompte\.css/);
  assert.doesNotMatch(page, /LCDP_chargerControleOuverture\(/);
  assert.doesNotMatch(page, /<style\b|\sstyle=/i);
  assert.match(controle, /workerConnexionCoachUrl/);
  assert.match(controle, /endpoint \+ "\/session"/);
  assert.ok(controle.indexOf("session?.success !== true") < controle.indexOf("afficherInformationsCoach(session);"));
  assert.doesNotThrow(() => new vm.Script(controle));
  assert.doesNotThrow(() => new vm.Script(lire("box-menu-burger-coach.js")));
});

test("COACH : adresse et sécurité issues de la session, écriture sans identifiant fourni par le navigateur", () => {
  const code = lire("accueil-coach.js");
  for (const champ of ["adressecoach","coda_configure","codr_configure","telephone_confirme","dptmtcoach"])
    assert.ok(code.includes(champ));
  assert.match(code, /endpoint \+ "\/adresse"/);
  assert.match(code, /JSON\.stringify\(\{ adresse: input\.value\.trim\(\) \}\)/);
  assert.match(code, /data\?\.success !== true/);
  assert.match(code, /r\.status === 401/);
  assert.doesNotMatch(code, /mon-compte-membre-api/);
});

test("COACH : reconnaissance du téléphone distincte de l'authentification initiale", () => {
  const code = lire("accueil-coach.js");
  const debut = code.indexOf("  function afficherEtatCompteCoach(");
  const fin = code.indexOf("  function afficherInformationsCoach(", debut);
  assert.ok(debut >= 0 && fin > debut);
  const formater = vm.runInNewContext(code.slice(debut, fin) + "\n afficherEtatCompteCoach");
  assert.equal(formater("telephone_courant","reconnu"),"Téléphone reconnu");
  assert.equal(formater("telephone_courant","non_reconnu"),"Téléphone non reconnu");
  assert.equal(formater("telephone_courant","non_applicable"),"Connexion hors téléphone");
  assert.equal(formater("telephone_courant","indisponible"),"Vérification indisponible");
  assert.equal(formater("telephone_courant",null),"Non disponible");
  assert.equal(formater("telephone_confirme",true),"Authentifié");
  assert.equal(formater("dateoptin","2026-12-12T23:10:00Z"),"Enregistré le 13/12/2026");
  assert.equal(formater("dateoptin",null),"Non renseigné");
  assert.match(code, /Object\.hasOwn\(session, cle\) \? afficherEtatCompteCoach/);
});
