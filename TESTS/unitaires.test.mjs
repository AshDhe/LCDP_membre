import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve, dirname } from "node:path";
import vm from "node:vm";

// Les tests exécutent le module réel dans un environnement isolé sans appel réseau.
const racine = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const code = readFileSync(resolve(racine, "ESPACE-MEMBRE/origine-commande.js"), "utf8");

function chargerOrigineCommande(recherche = "") {
  const adresse = new URL("https://membre.example/ESPACE-MEMBRE/masque-commande.html" + recherche);
  const valeurs = new Map();
  const environnement = {
    URL,
    URLSearchParams,
    location: { href: adresse.href, search: adresse.search, replace() {} },
    sessionStorage: {
      getItem: cle => valeurs.get(cle) ?? null,
      setItem: (cle, valeur) => valeurs.set(cle, valeur)
    },
    performance: { getEntriesByType: () => [] },
    window: {
      SITE_CONFIG: { membreBaseUrl: "https://membre.example", publicBaseUrl: "https://public.example" },
      history: { state: null }
    }
  };
  vm.runInNewContext(code, environnement, { filename: "origine-commande.js" });
  assert.ok(environnement.window.LCDP_origineCommande, "API d'origine de commande absente");
  return environnement.window.LCDP_origineCommande;
}

test("MEMBRE : une origine non autorisée ne définit aucune destination", () => {
  const api = chargerOrigineCommande();
  assert.equal(api.destination({ origine: "site-externe" }), null);
  assert.equal(api.destination(null), null);
});

test("MEMBRE : le retour Mon compte respecte le contexte du versement", () => {
  const api = chargerOrigineCommande();
  assert.equal(
    api.destination({ origine: "mon-compte", vue: "versement" }),
    "https://membre.example/ESPACE-MEMBRE/mes-informations.html#lcdp-compte-dfa"
  );
});

test("MEMBRE : aucun contexte de commande ne fuit vers un site extérieur", () => {
  const api = chargerOrigineCommande();
  const url = "https://paiement.example/payer?commande=1";
  assert.equal(api.transmettre(url, { origine: "planifier", planning: { annee: 2026, mois: 12, idparc: "parc-1" } }), url);
});

test("MEMBRE : la transmission du planning conserve uniquement les données valides", () => {
  const api = chargerOrigineCommande();
  const lien = new URL(api.transmettre(
    "https://membre.example/ESPACE-MEMBRE/reserver-membre.html",
    { origine: "planifier", planning: { annee: 2026, mois: 12, idparc: "parc-1", departement: "75" } }
  ));
  assert.equal(lien.searchParams.get("origine"), "planifier");
  assert.equal(lien.searchParams.get("anneeOrigine"), "2026");
  assert.equal(lien.searchParams.get("moisOrigine"), "12");
  assert.equal(lien.searchParams.get("parcOrigine"), "parc-1");
  assert.equal(lien.searchParams.get("departementOrigine"), "75");
});

test("MEMBRE : les mois et années hors limites ne sont pas transmis", () => {
  const api = chargerOrigineCommande();
  const lien = new URL(api.transmettre(
    "https://membre.example/ESPACE-MEMBRE/reserver-membre.html",
    { origine: "planifier", planning: { annee: 1999, mois: 13, idparc: "parc-1" } }
  ));
  assert.equal(lien.searchParams.get("origine"), "planifier");
  assert.equal(lien.searchParams.has("anneeOrigine"), false);
  assert.equal(lien.searchParams.has("moisOrigine"), false);
  assert.equal(lien.searchParams.has("parcOrigine"), false);
});

test("MEMBRE : le contexte explicite de l'URL est correctement relu", () => {
  const api = chargerOrigineCommande("?origine=planifier&anneeOrigine=2026&moisOrigine=12&parcOrigine=parc-1");
  const lu = api.lire();
  assert.equal(lu.origine, "planifier");
  assert.equal(lu.planning.annee, 2026);
  assert.equal(lu.planning.mois, 12);
  assert.equal(lu.planning.idparc, "parc-1");
});


test("MEMBRE : les versements DFA retournent à la page publique indépendante", () => {
  const api = chargerOrigineCommande();
  for (const origine of ["dfa", "boutique"]) {
    assert.equal(api.destination({ origine, vue: "versement" }), "https://public.example/ESPACE-PUBLIC/dfa.html?retour=dfa");
    assert.equal(api.destination({ origine, vue: "dfa" }), "https://public.example/ESPACE-PUBLIC/dfa.html?retour=bienfaiteur");
  }
  assert.equal(api.destination({ origine: "boutique", vue: "abonnement" }), "https://public.example/ESPACE-PUBLIC/boutique.html?retour=abonnement#boutique");
  const lien = new URL(api.transmettre("https://membre.example/ESPACE-MEMBRE/dfa-membre.html", {origine:"dfa",vue:"versement"}));
  assert.equal(lien.searchParams.get("origine"), "dfa");
  assert.equal(lien.searchParams.get("vue"), "versement");
});
