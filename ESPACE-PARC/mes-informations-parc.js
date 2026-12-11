(() => {
  "use strict";

  // Seule la coque existante de l’espace Parc est initialisée.
  // Les slots HTML sont statiques : aucun accès ni écriture de données métier.
  async function demarrer() {
    const nav = window.LCDP_navigationParc;
    if (!nav?.endpoint) throw Error("Connexion Parc indisponible.");
    const r = await fetch(nav.endpoint + "/session", {
      credentials: "include", cache: "no-store", headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(15000)
    });
    if (r.status === 401 || r.status === 403) { nav.rediriger(); return; }
    const session = await r.json().catch(() => null);
    if (!r.ok || session?.success !== true || !(session.idresp || session.id) || !Array.isArray(session.parcs)) {
      throw Error("Session Parc indisponible.");
    }
    const demande = new URLSearchParams(location.search).get("idparc");
    const parc = demande ? session.parcs.find(p => p.idparc === demande) : session.parcs[0];
    if (demande && !parc) {
      const destination = nav.espace("/ESPACE-PARC/accueil-parc.html");
      location.replace(destination + (session.parcs[0] ? "?idparc=" + encodeURIComponent(session.parcs[0].idparc) : ""));
      return;
    }
    await Promise.all([
      nav.bandeau(session), nav.footer(),
      window.LCDP_compteRessources.styles, window.LCDP_compteRessources.formulaire
    ]);
    document.querySelectorAll("[data-lcdp-compte-parc-repli]").forEach(rubrique => {
      window.LCDP_rendreRubriqueRepliable(rubrique, { deployee: false });
    });
    document.getElementById("lcdp-compte-parc-page").hidden = false;
    document.documentElement.classList.add("lcdp-compte-pret");
    document.body.classList.add("lcdp-compte-pret");
    document.getElementById("lcdp-mon-compte-attente-initiale")?.remove();
  }
  demarrer().catch(error => {
    console.error("Mon compte Parc :", error);
    window.LCDP_echecCompteParc();
  });
})();
