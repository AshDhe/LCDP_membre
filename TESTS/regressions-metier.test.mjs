import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import vm from "node:vm";

// Exécution du module de production, sans DOM ni requêtes de service.
const racine = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const code = readFileSync(resolve(racine, "ESPACE-MEMBRE/invites-abonnement.js"), "utf8");
const contexte = { window: {} };
vm.runInNewContext(code, contexte, { filename: "invites-abonnement.js" });
const analyser = contexte.window.LCDP_InvitationsAbonnement?.analyserContexte;
assert.equal(typeof analyser, "function", "Validation DUO/FAMILLE introuvable");

function cas(changements = {}) {
  return {
    contacts: { duo: [{idinviteabo:"d-1",email:"alice@example.org"}], famille: [] },
    selection: { duo: ["d-1"], famille: [] },
    ...changements
  };
}
const privileges = () => ({ maxduo: 3, duoplus: 1, freqduoplus: 1, famille: 2 });
const utilisation = () => ({
  duoCarnet: 1, familleCarnet: 0, duoplusUtilisesMois: 0,
  duoSelectionnesAcces: 1, familleSelectionnesAcces: 0
});
const invalide = contexte => assert.throws(() => analyser(contexte), /invalide/);

test("MEMBRE : un carnet et une sélection cohérents sont acceptés", () => {
  const v = analyser(cas());
  assert.equal(v.selection.duo[0], "d-1");
  assert.equal(v.privileges, null);
  assert.equal(v.utilisation, null);
  assert.equal(v.annulationSeulement, false);
});
test("MEMBRE : l'absence de listes requises est rejetée", () => {
  invalide(cas({ contacts: { duo: [] } }));
  invalide(cas({ selection: { duo: [] } }));
});
test("MEMBRE : les identifiants de contacts absents sont rejetés", () => {
  invalide(cas({ contacts: { duo: [{ idinviteabo: " ", email: "alice@example.org" }], famille: [] } }));
});
test("MEMBRE : une adresse e-mail de contact invalide est rejetée", () => {
  invalide(cas({ contacts: { duo: [{ idinviteabo: "d-1", email: "alice" }], famille: [] } }));
});
test("MEMBRE : deux contacts DUO avec le même e-mail, même en casse différente, sont rejetés", () => {
  invalide(cas({ contacts: { duo: [
    {idinviteabo:"d-1",email:"Alice@Example.org"},
    {idinviteabo:"d-2",email:"alice@example.org"}
  ], famille: [] } }));
});
test("MEMBRE : toute sélection d'un contact absent est rejetée", () => {
  invalide(cas({ selection: {duo:["d-inconnu"], famille:[]} }));
  invalide(cas({ selection: {duo:["d-1"], famille:["f-inconnu"]} }));
});
test("MEMBRE : des quotas et compteurs explicites cohérents sont acceptés", () => {
  const v = analyser(cas({ privileges: privileges(), utilisation: utilisation() }));
  assert.equal(v.privileges.maxduo, 3);
  assert.equal(v.utilisation.duoSelectionnesAcces, 1);
});
test("MEMBRE : des droits incomplets ne sont jamais interprétés comme acquis", () => {
  invalide(cas({ privileges: {maxduo: 3}, utilisation: utilisation() }));
});
test("MEMBRE : des compteurs incomplets ou non numériques sont rejetés", () => {
  const incomplet = utilisation();
  delete incomplet.duoCarnet;
  invalide(cas({ privileges: privileges(), utilisation: incomplet }));
  invalide(cas({ privileges: privileges(), utilisation: {...utilisation(), duoCarnet: "1"} }));
});
test("MEMBRE : les droits et compteurs négatifs sont rejetés", () => {
  invalide(cas({ privileges: {...privileges(), famille: -1}, utilisation: utilisation() }));
  invalide(cas({ privileges: privileges(), utilisation: {...utilisation(), familleCarnet: -1} }));
});
test("MEMBRE : les données de consommation historiques ne recréent pas des droits", () => {
  const v = analyser(cas({ privileges: privileges(), duoplusUtilisesMois: 1 }));
  assert.equal(v.utilisation.duoplusUtilisesMois, 1);
  assert.equal(v.utilisation.duoCarnet, 1);
});
test("MEMBRE : un compteur historique négatif est rejeté sans utilisation complète", () => {
  invalide(cas({ privileges: privileges(), duoplusUtilisesMois: -1 }));
});
test("MEMBRE : l'annulation seule s'applique en cas de suspension", () => {
  assert.equal(analyser(cas({ abonnementSuspendu: true })).annulationSeulement, true);
});
test("MEMBRE : l'annulation seule s'applique quand les ajouts ne sont pas autorisés", () => {
  assert.equal(analyser(cas({ ajoutsAutorises: false })).annulationSeulement, true);
});
test("MEMBRE : l'annulation seule s'applique en cas d'indication explicite", () => {
  assert.equal(analyser(cas({ annulationSeulement: true })).annulationSeulement, true);
});
