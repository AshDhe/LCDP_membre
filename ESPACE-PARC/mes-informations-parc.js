(() => {
  "use strict";

  function formaterInscription(value) {
    if (!value) return "–";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Non renseigné";
    const morceaux = date.toLocaleDateString("fr-FR").match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    return morceaux ? Number(morceaux[1]) + "-" + Number(morceaux[2]) + "-" + morceaux[3] : date.toLocaleDateString("fr-FR");
  }

  function afficherIdentite(session) {
    for (const el of document.querySelectorAll("[data-lcdp-compte-parc-valeur]")) {
      const cle = el.dataset.lcdpCompteParcValeur;
      const valeur = session[cle];
      el.textContent = cle === "datecreation" ? formaterInscription(valeur) : String(valeur ?? "").trim() || "Non renseigné";
    }
  }

  async function afficherAssocies(nav, session) {
    const bloc = document.getElementById("lcdp-compte-parc-associes");
    const liste = document.getElementById("lcdp-compte-parc-associes-liste");
    const etat = document.getElementById("lcdp-compte-parc-associes-etat");
    if (session.maitre !== true) return;
    bloc.hidden = false;
    liste.replaceChildren();
    if (!Array.isArray(session.comptes_associes)) {
      etat.textContent = "Liste des comptes associés indisponible.";
      return;
    }
    if (!session.comptes_associes.length) {
      etat.textContent = "Aucun compte associé.";
      return;
    }
    try {
      const modele = await nav.fragment(nav.objet("/HTMLBASE/04-card-membre.html"));
      const resultat = document.createDocumentFragment();
      for (const compte of session.comptes_associes) {
        const card = modele.cloneNode(true);
        const identite = card.querySelector(".lcdp-box-card-membre__identite");
        const nom = card.querySelector("[data-lcdp-card-membre-nom]");
        const prenom = card.querySelector("[data-lcdp-card-membre-prenom]");
        if (!identite || !nom || !prenom) throw Error("Card membre incomplète.");
        nom.textContent = String(compte.nomresp || "").trim();
        prenom.textContent = String(compte.prenomresp || "").trim();
        nom.hidden = !nom.textContent;
        prenom.hidden = !prenom.textContent;
        const email = document.createElement("span");
        email.className = "lcdp-box-card-mail__valeur";
        email.textContent = String(compte.emailresp || "").trim() || "E-mail non renseigné";
        identite.append(email);
        resultat.append(card);
      }
      liste.replaceChildren(resultat);
      etat.textContent = "";
    } catch (error) {
      console.error("Comptes associés Parc :", error);
      etat.textContent = "Impossible de charger les comptes associés.";
    }
  }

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
    afficherIdentite(session);
    await afficherAssocies(nav, session);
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
