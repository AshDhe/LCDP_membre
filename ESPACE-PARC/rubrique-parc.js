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
    const fiche = await window.LCDP_FicheParc.chargerFicheParc(parc.idparc);
    if (!fiche?.parc || String(fiche.parc.idparc || fiche.parc.id || "") !== parc.idparc) {
      throw Error("La fiche retournée ne correspond pas au parc sélectionné.");
    }
    return fiche;
  }

  async function afficherPresentation(parc) {
    const fiche = await chargerFiche(parc);
    await window.LCDP_FicheParc.rendreDansConteneur(contenu, fiche.parc, {
      modeUsage: "reservation-membre",
      masquerBoutonFermer: true,
      nomDepartement: fiche.nomDepartement,
      chargerFragmentObjet: chemin => nav.fragment(nav.objet(chemin)),
      construireUrlObjet: nav.objet,
      appliquerRoutes: nav.appliquerRoutes
    });
    // La consultation du propriétaire ne déclenche ni réservation ni partage.
    contenu.querySelector("[data-lcdp-fiche-parc-action-partager]")?.remove();
  }

  async function afficherGalerie(parc) {
    if (!window.LCDP_ajouterGalerie) await script(nav.objet("/JSBASE/03-galerie.js"));
    let identite = parc;
    if (!identite.dptmt && !identite.departement) identite = (await chargerFiche(parc)).parc;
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

  async function preparerPlanning(parc) {
    const fragment = await nav.fragment(nav.objet("/HTMLBASE/04-calendrier-mois.html"));
    const calendrier = fragment.querySelector("[data-lcdp-box-calendrier-mois]");
    if (!calendrier) throw Error("Gabarit du planning indisponible.");
    calendrier.removeAttribute("role");
    calendrier.removeAttribute("aria-modal");
    calendrier.classList.add("lcdp-box-calendrier-mois--mes-acces", "lcdp-box-calendrier-mois--inline");
    calendrier.querySelector("[data-lcdp-calendrier-mois-close]")?.remove();
    calendrier.querySelector("[data-lcdp-calendrier-mois-commande]")?.remove();
    calendrier.querySelector("[data-lcdp-calendrier-mois-title]").textContent = parc.nom;
    calendrier.querySelector("[data-lcdp-calendrier-mois-prev]").disabled = true;
    calendrier.querySelector("[data-lcdp-calendrier-mois-next]").disabled = true;
    const message = calendrier.querySelector("[data-lcdp-calendrier-mois-message]");
    message.textContent = "Les réservations des membres et des coachs ne sont pas encore reliées à ce planning.";
    message.hidden = false;
    contenu.append(calendrier);
  }

  async function demarrer() {
    if (!nav?.endpoint || !Object.hasOwn(nav.rubriques, type)) throw Error("Rubrique Parc indisponible.");
    const r = await fetch(nav.endpoint + "/session", {credentials:"include",cache:"no-store",headers:{Accept:"application/json"},signal:AbortSignal.timeout(15000)});
    if (r.status === 401 || r.status === 403) {nav.rediriger();return;}
    const session = await r.json().catch(() => null);
    if (!r.ok || session?.success !== true || !(session.idresp || session.id) || !Array.isArray(session.parcs)) throw Error("Session Parc indisponible.");
    const parc = nav.parcCourant(session);

    // Reprendre le lien de retour déjà maquetté dans les pages Parc,
    // avant le titre et hors du contenu métier.
    retour.removeAttribute("data-lcdp-retour");
    contenu.parentElement.prepend(retour);
    nav.initialiserRetourAccueil(retour, parc);
    contenu.replaceChildren();
    await Promise.all([nav.bandeau(session), nav.footer()]);
    if (!parc) throw Error("Parc non défini ou non accessible.");
    if (!nav.peutAccederRubrique(session, type)) throw Error("Cette rubrique est réservée au compte maître.");
    document.title = nav.rubriques[type] + " – " + parc.nom + " - La Clé du Parc";
    if (type === "presentation") await afficherPresentation(parc);
    else if (type === "galerie") await afficherGalerie(parc);
    else if (type === "planning") await preparerPlanning(parc);
    contenu.hidden = false;
    statut.hidden = true;
  }
  window.addEventListener("pageshow", e => { if(e.persisted) location.reload(); });
  demarrer().catch(e => {statut.textContent = e.message || "Rubrique Parc indisponible.";}).finally(() => window.LCDP_terminerAttentePageMembre?.());
})();
