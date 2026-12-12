(() => {
  "use strict";
  const nav = window.LCDP_navigationParc;
  const type = document.body.dataset.lcdpRubriqueParc;
  const statut = document.getElementById("lcdp-rubrique-parc-statut");
  const contenu = document.getElementById("lcdp-rubrique-parc-contenu");
  const retour = document.getElementById("lcdp-rubrique-parc-retour");

  async function script(url) {
    await new Promise((resolve, reject) => {
      const n = document.createElement("script");
      n.src = url;
      n.onload = resolve;
      n.onerror = () => reject(Error("Composant commun indisponible."));
      document.head.append(n);
    });
  }

  async function chargerFiche(parc) {
    if (!window.LCDP_ajouterGalerie) await script(nav.objet("/JSBASE/03-galerie.js"));
    if (!window.LCDP_FicheParc) await script(nav.publicUrl("/ESPACE-PUBLIC/fiche-parc.js"));
    // Lecture du même service Fiche Parc, dans le contexte professionnel explicite.
    // Ne jamais transmettre de jeton de partage ou utiliser une session Membre de secours.
    const cfg = window.SITE_CONFIG || {};
    const endpoint = String(cfg.workerFicheParcUrl || cfg.WORKER_FICHE_PARC_URL ||
      (typeof cfg.apiUrl === "function" ? cfg.apiUrl("fiche-parc-api") : "")).replace(/\/+$/, "");
    if (!endpoint) throw Error("Service Fiche Parc non configuré.");
    const url = new URL(endpoint + "/fiche-parc");
    url.searchParams.set("idparc", parc.idparc);
    url.searchParams.set("contexte", "parc");
    const reponse = await fetch(url.href, {credentials:"include",cache:"no-store",headers:{Accept:"application/json"},signal:AbortSignal.timeout(15000)});
    const fiche = await reponse.json().catch(() => null);
    if (!reponse.ok || fiche?.success !== true) throw Error(fiche?.message || "Fiche du parc indisponible.");
    if (fiche.contexte !== "parc") throw Error("Le service Fiche Parc ne confirme pas encore l’autorisation professionnelle.");
    if (!fiche.parc || String(fiche.parc.idparc || "") !== parc.idparc) {
      throw Error("La fiche retournée ne correspond pas au parc sélectionné.");
    }
    return fiche;
  }

  async function afficherPresentation(parc, contenu, nav, chargeur, options = {}) {
    const fiche = await chargeur(parc);
    await window.LCDP_FicheParc.rendreDansConteneur(contenu, { ...fiche.parc, parcsDepartement: [fiche.parc], localitesCarte: Array.isArray(fiche.localites) ? fiche.localites : [] }, {
      modeUsage: "reservation-membre",
      masquerBoutonFermer: true,
      nomDepartement: fiche.nomDepartement,
      chargerFragmentObjet: chemin => nav.fragment(nav.objet(chemin)),
      construireUrlObjet: nav.objet,
      appliquerRoutes: nav.appliquerRoutes,
      ...options
    });
    // La consultation du propriétaire ne déclenche ni réservation ni partage.
    contenu.querySelector("[data-lcdp-fiche-parc-action-partager]")?.remove();
  }

  async function afficherGalerie(parc, contenu, nav, chargeur) {
    if (!window.LCDP_ajouterGalerie) await script(nav.objet("/JSBASE/03-galerie.js"));
    let identite = parc;
    if (!identite.dptmt && !identite.departement) identite = (await chargeur(parc)).parc;
    const images = await window.LCDP_inventorierImagesParc(identite.dptmt || identite.departement, identite.nom, nav.objet);
    // Le même composant Galerie, sans ouverture d'onglet ni action d'écriture.
    await window.LCDP_ajouterGalerie(contenu, {
      titre: identite.nom,
      ariaLabel: "Galerie du parc",
      cartes: images.map(({lienImage, ...image}) => ({...image, sansImageSecours:true}))
    });
    if (!images.length) {
      const p = document.createElement("p");
      p.textContent = "Aucune photographie trouvée dans la galerie de ce parc.";
      contenu.append(p);
    }
  }

  async function preparerPlanning(parc, contenu, nav) {
    const fragment = await nav.fragment(nav.objet("/HTMLBASE/04-calendrier-mois.html"));
    const calendrier = fragment.querySelector("[data-lcdp-box-calendrier-mois]");
    if (!calendrier) throw Error("Gabarit du planning indisponible.");
    calendrier.removeAttribute("role");
    calendrier.removeAttribute("aria-modal");
    calendrier.classList.add("lcdp-box-calendrier-mois--mes-acces", "lcdp-box-calendrier-mois--inline");
    calendrier.querySelector("[data-lcdp-calendrier-mois-close]")?.remove();
    calendrier.querySelector("[data-lcdp-calendrier-mois-commande]")?.remove();
    const titre = calendrier.querySelector("[data-lcdp-calendrier-mois-title]");
    if (titre) {
      titre.textContent = "";
      titre.hidden = true;
    }
    calendrier.querySelector("[data-lcdp-calendrier-mois-prev]").disabled = true;
    calendrier.querySelector("[data-lcdp-calendrier-mois-next]").disabled = true;
    const message = calendrier.querySelector("[data-lcdp-calendrier-mois-message]");
    message.textContent = "Les réservations des membres et des coachs ne sont pas encore reliées à ce planning.";
    message.hidden = false;
    contenu.append(calendrier);
  }

  // Même inventaire et mêmes composants de rendu dans PARC et dans la consultation ADMIN.
  // Les chargeurs sont fournis par chaque espace : aucune session PARC simulée.
  const vues = Object.freeze([
    ["frequentation","Fréquentation"],["planning","Planning"],["presentation","Présentation"],
    ["galerie","Galerie"],["publicite","Publicité"],["dfa","DFA"],["convention","Convention"],
    ["rdv","RDV"],["reclamation","Réclamation"],["sinistre","Sinistre"]
  ].map(([key,label]) => Object.freeze({key,label})));
  async function rendreVue(type, {parc, contenu, nav, chargerFiche: chargeur, optionsFiche = {}}) {
    if (!vues.some(v => v.key === type)) throw Error("Rubrique Parc inconnue.");
    if (!contenu || !parc?.idparc || !nav) throw Error("Contexte de rubrique Parc incomplet.");
    if (type === "presentation") {
      await afficherPresentation(parc, contenu, nav, chargeur, optionsFiche);
      return true;
    }
    if (type === "galerie") { await afficherGalerie(parc, contenu, nav, chargeur); return true; }
    if (type === "planning") { await preparerPlanning(parc, contenu, nav); return true; }
    // Convention dispose de son propre contrôleur. Les autres rubriques n'ont
    // actuellement aucun contenu métier dans l'Espace Parc.
    return false;
  }
  window.LCDP_RUBRIQUES_PARC = Object.freeze({vues, rendreVue});

  async function demarrer() {
    if (!nav?.endpoint || !Object.hasOwn(nav.rubriques, type)) throw Error("Rubrique Parc indisponible.");
    const r = await fetch(nav.endpoint + "/session", {credentials:"include",cache:"no-store",headers:{Accept:"application/json"},signal:AbortSignal.timeout(15000)});
    if (r.status === 401 || r.status === 403) {nav.rediriger();return;}
    const session = await r.json().catch(() => null);
    if (!r.ok || session?.success !== true || !(session.idresp || session.id) || !Array.isArray(session.parcs)) throw Error("Session Parc indisponible.");
    const parc = nav.parcCourant(session);

    // Le lien de retour reprend le composant éditorial de MES FACTURES.
    nav.initialiserRetourAccueil(retour, parc);
    contenu.replaceChildren();
    await Promise.all([nav.bandeau(session), nav.footer()]);
    if (!parc) throw Error("Parc non défini ou non accessible.");
    if (!nav.peutAccederRubrique(session, type)) throw Error("Cette rubrique est réservée au compte maître.");
    document.title = nav.rubriques[type] + " – " + parc.nom + " - La Clé du Parc";
    await rendreVue(type, {parc, contenu, nav, chargerFiche});
    contenu.hidden = false;
    statut.hidden = true;
  }
  if (!type) return; // Import du moteur de rendu seul, notamment dans ADMIN.
  window.addEventListener("pageshow", e => { if(e.persisted) location.reload(); });
  demarrer().catch(e => {statut.textContent = e.message || "Rubrique Parc indisponible.";}).finally(() => window.LCDP_terminerAttentePageMembre?.());
})();
