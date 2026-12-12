(() => {
  "use strict";

  const CONFIG_PAGE = window.SITE_CONFIG || {};
  const SOURCE_PAGE = "planning-membre";

  const ENDPOINT_PLANNING_MEMBRE = construireEndpointApi(
    "workerPlanningMembreUrl",
    "WORKER_PLANNING_MEMBRE_URL",
    "planning-membre-api"
  );

  const ENDPOINT_PLANNING_PARC = construireEndpointApi(
    "workerPlanningParcUrl",
    "WORKER_PLANNING_PARC_URL",
    "planning-parc-api"
  );

  const ENDPOINT_INDEX_MEMBRE = construireEndpointApi(
    "workerIndexMembreUrl",
    "WORKER_INDEX_MEMBRE_URL",
    "index-membre-api"
  );

  const ENDPOINT_INVITER_MEMBRE = construireEndpointApi(
    "workerInviterMembreUrl",
    "WORKER_INVITER_MEMBRE_URL",
    "inviter-membre-api"
  );

  const ENDPOINT_MON_COMPTE_MEMBRE = construireEndpointApi(
    "workerMonCompteMembreUrl", "WORKER_MON_COMPTE_MEMBRE_URL", "mon-compte-membre-api"
  );

  // Même service public de lecture Entrée que la fiche parc.
  const ENDPOINT_PARC_ADMIN_PUBLIC = construireEndpointApi(
    "workerParcAdminUrl",
    "WORKER_PARC_ADMIN_URL",
    "parc-admin-api"
  );

  const PAGE_CONNEXION_MEMBRE = construireUrlPublic("/ESPACE-PUBLIC/connexion-membre.html");
  let pageInitialisee = false;
  let promesseActualisationEtatMembre = null;
  let informationEntreeEnCours = false;
  let ouvertureDuoActifEnCours = false;

  const etat = {
    reservations: [],
    abonnements: [],
    reservationsAvecInvites: new Set(),
    // Compteurs D-ACTIF par acces : réponse vérifiée du service, jamais calcul fictif.
    compteursDuoActif: new Map(),
    requetesCompteursDuoActif: new Map(),
    maxInvitInvitation: 10,
    reservationsParDate: new Map(),
    moisCourant: debutMois(dateAujourdhuiParis()),
    templateJour: null,
    templateReservation: null,
    templateCardAccesPlanifie: null,
    templateListeParcsDiaporama: null,
    workflowPlanning: null,
    contenuWorkflowPlanning: null,
    calendrierMois: null,
    wrapperPlanning: null,
    slotPlanning: null,
    slotCommandeListe: null,
    slotCommandeAgenda: null,
    commandeBar: null,
    modeAffichage: "liste",
    periodeAffichage: "avenir",
    filtres: {mois: "", parc: "", departement: "", recues: true, envoyees: true},
    filtresInitialises: false,
    formulaireFiltres: null,
    membre: {
      abonne: false,
      abonnementSuspendu: false,
      abonnementAnnuleNonPaye: false,
      paiementSuspension: null,
      statuda: null,
      sourceApi: false
    }
  };

  const PLAGES = [
    "plage1",
    "plage2",
    "plage3",
    "plage4",
    "plage5"
  ];
  const cacheHorairesParcMois = new Map();

  const LEGENDE_AGENDA_MEMBRE = [
    {
      libelle: "Réservation",
      classeCouleur:
        "lcdp-box-card-jour-in-calendrier-mois__slot--vert"
    },
    {
      libelle: "Invitation",
      classeCouleur:
        "lcdp-box-card-jour-in-calendrier-mois__slot--orange-fonce"
    },
    {
      libelle: "Invite",
      classeCouleur:
        "lcdp-box-card-jour-in-calendrier-mois__slot--reservation-invitation"
    }
  ];

  /* Limite provisoire : navigation jusqu'à décembre N+1. */

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialiserPage);
  } else {
    initialiserPage();
  }


  async function initialiserPage() {
    if (pageInitialisee) return;
    pageInitialisee = true;

    try {
      // Même autorisation d'ouverture que PLANIFIER, y compris par URL directe.
      const controle = window.LCDP_controleOuverture;
      if (!controle?.verifierOuverture) throw Error("Contrôle du compte indisponible.");
      const resultat = await controle.verifierOuverture({
        origine:"planifier",fonctionnalite:"mes-acces",
        onAffiche:()=>document.documentElement.classList.add("lcdp-mes-acces-ready")
      });
      if (resultat !== "autorise") {
        if (resultat !== "navigation_sortie") {
          window.location.replace(construireUrlMembre("/ESPACE-MEMBRE/accueil-membre.html"));
        }
        return;
      }
      await initialiserBandeau();
      await initialiserFooter();

      // Un seul affichage du statut, après vérification : pas de badge provisoire.
      etat.membre = creerEtatMembreFallback();
      await initialiserPlanningCalendrier();
      document.addEventListener("click", gererClicDocument);

      await Promise.all([
        chargerReservations(),
        lancerActualisationEtatMembrePlanning()
      ]);
      afficherStatutMembrePlanning(etat.membre);
      void chargerDemandesDuoActifMesAcces();
    } catch (error) {
      console.error("Erreur planning membre :", error);
      afficherErreurCalendrier(error.message || "Erreur technique. Merci de réessayer.");
    } finally {
      // Aucun fragment ou cartouche ne doit apparaître isolément pendant l'initialisation.
      document.documentElement.classList.add("lcdp-mes-acces-ready");
    }
  }

  // Demandes distinctes des réservations : aucun impact sur les compteurs ou les filtres.
  async function chargerDemandesDuoActifMesAcces() {
    if (!ENDPOINT_MON_COMPTE_MEMBRE || !etat.slotPlanning) return;
    try {
      const reponse = await fetch(ENDPOINT_MON_COMPTE_MEMBRE+"/duoactif",{
        credentials:"include",cache:"no-store",headers:{Accept:"application/json"}
      });
      if (reponse.status===401) { redirigerConnexionMembre("inactive"); return; }
      const data=await reponse.json().catch(()=>null);
      if (!reponse.ok || data?.ok!==true || !Array.isArray(data.demandes)) throw Error("Demandes DUO ACTIF indisponibles.");
      const ancien=document.getElementById("lcdp-mes-acces-demandes-duoactif");
      if (!data.demandes.length) { ancien?.remove(); return; }
      const section=document.createElement("section");
      section.id="lcdp-mes-acces-demandes-duoactif";
      section.className="lcdp-box-liste-card";
      const titre=document.createElement("h2");
      titre.className="lcdp-title-section";
      titre.textContent="Demandes DUO ACTIF";
      section.appendChild(titre);
      const formatMois=new Intl.DateTimeFormat("fr-FR",{month:"long",year:"numeric",timeZone:"Europe/Paris"});
      const formatDate=new Intl.DateTimeFormat("fr-FR",{day:"2-digit",month:"2-digit",year:"numeric",timeZone:"Europe/Paris"});
      for (const demande of data.demandes) {
        const ligne=document.createElement("p");
        ligne.className="lcdp-box-liste-card__message";
        const mois=/^\d{4}-\d{2}-01$/.test(String(demande.mois_cible||""))
          ? formatMois.format(new Date(demande.mois_cible+"T12:00:00Z")) : null;
        const expiration=new Date(demande.dateexpiration);
        ligne.textContent=String(demande.nomparc||"Parc")+(mois?" — "+mois:Number.isFinite(expiration.getTime())?" — jusqu'au "+formatDate.format(expiration):"");
        section.appendChild(ligne);
      }
      const lien=document.createElement("a");
      lien.className="lcdp-link-secondary";
      lien.href=construireUrlMembre("/ESPACE-MEMBRE/mes-informations.html");
      lien.textContent="Gérer mes demandes dans Mon compte";
      section.appendChild(lien);
      if (ancien) ancien.replaceWith(section);
      else etat.slotPlanning.before(section);
    } catch (erreur) { console.warn("Demandes DUO ACTIF : ",erreur); }
  }

  function creerEtatMembreFallback() {
    return {
      abonne: membreAbonne(),
      abonnementSuspendu: false,
      abonnementAnnuleNonPaye: false,
      paiementSuspension: null,
      sourceApi: false
    };
  }

  function lancerActualisationEtatMembrePlanning() {
    if (!promesseActualisationEtatMembre) {
      promesseActualisationEtatMembre = actualiserEtatMembrePlanningSilencieux()
        .catch((error) => {
          console.warn("Statut membre indisponible sur le planning.", error);
          return false;
        })
        .finally(() => {
          promesseActualisationEtatMembre = null;
        });
    }

    return promesseActualisationEtatMembre;
  }

  async function actualiserEtatMembrePlanningSilencieux() {
    try {
      const membre = await chargerEtatMembrePlanning();

      if (!membre) return false;

      etat.membre = membre;
      afficherStatutMembrePlanning(etat.membre);
      actualiserSouscriptionMesAccesVide();
      return true;
    } catch (error) {
      console.warn("Statut membre indisponible sur le planning.", error);
      return false;
    }
  }

  async function chargerEtatMembrePlanning() {
    if (!ENDPOINT_INDEX_MEMBRE) {
      return {
        abonne: membreAbonne(),
        abonnementSuspendu: false,
        abonnementAnnuleNonPaye: false,
        paiementSuspension: null,
        sourceApi: false
      };
    }

    const reponse = await fetch(ENDPOINT_INDEX_MEMBRE + "/index", {
      method: "GET",
      credentials: "include",
      cache: "no-store",
      headers: {
        "Accept": "application/json"
      }
    });

    const data = await reponse.json().catch(() => null);

    if (reponse.status === 401) {
      redirigerConnexionMembre("inactive");
      return null;
    }

    if (!reponse.ok || !data || !reponseApiOk(data)) {
      throw new Error(messageErreurApi(data, "Impossible de vérifier votre statut membre."));
    }

    return {
      abonne: valeurBooleenneVraie(data.abonne),
      abonnementSuspendu: valeurBooleenneVraie(data.abonnementSuspendu || data.suspendu),
      abonnementAnnuleNonPaye: valeurBooleenneVraie(data.abonnementAnnuleNonPaye || data.abonnementAnnule || data.annuleNonPaye),
      paiementSuspension: data.paiementSuspension || data.paiementRegularisation || null,
      statuda: String(data.statuda || "").trim().toLowerCase(),
      sourceApi: true
    };
  }

  function afficherStatutMembrePlanning(membre) {
    const mention = document.getElementById("mention-statut-membre");

    if (!mention) return;

    mention.textContent = membre && membre.abonne
      ? "MEMBRE ABONNÉ"
      : "MEMBRE INVITÉ";
    mention.hidden = false;
  }

  async function initialiserPlanningCalendrier() {
    const slot = document.getElementById("lcdp-mes-acces-slot");

    if (!slot) {
      throw new Error("Slot planning calendrier introuvable.");
    }

    slot.innerHTML = "";

    const fragmentWorkflow = await chargerFragmentObjet("/HTMLBASE/04-workflow-reservation.html");
    slot.appendChild(fragmentWorkflow);

    const workflow = slot.querySelector("[data-lcdp-box-workflow-reservation]");
    const contenu = slot.querySelector("[data-lcdp-workflow-reservation-content]");

    if (!workflow || !contenu) {
      throw new Error("Structure workflow réservation incomplète.");
    }

    workflow.removeAttribute("role");
    workflow.removeAttribute("aria-modal");
    workflow.classList.add(
      "lcdp-box-workflow-reservation--mes-acces",
      "lcdp-box-workflow-reservation--calendrier-mois",
      "lcdp-workflow-reservation-box"
    );
    const fragmentWrapper = await chargerFragmentObjet("/HTMLBASE/04-liste-card.html");
    contenu.appendChild(fragmentWrapper);

    const wrapperPlanning = contenu.querySelector("[data-lcdp-box-liste-card]");
    const titreWrapper = contenu.querySelector("[data-lcdp-liste-card-title]");
    const slotCommande = contenu.querySelector("[data-lcdp-liste-card-commande]");
    const slotPlanning = contenu.querySelector("[data-lcdp-liste-card-list]");

    if (!wrapperPlanning || !slotCommande || !slotPlanning) {
      throw new Error("Structure wrapper planning membre incomplète.");
    }

    wrapperPlanning.classList.add("lcdp-box-liste-card--mes-acces");

    if (titreWrapper) {
      titreWrapper.textContent = "Mes accès";
      // Style éditorial discret existant dans le CSS central (module c085).
      titreWrapper.classList.add("lcdp-editorial-eyebrow");
      titreWrapper.hidden = false;
    }
    const fragmentCalendrier = await chargerFragmentObjet("/HTMLBASE/04-calendrier-mois.html");
    slotPlanning.appendChild(fragmentCalendrier);

    // Même hôte CSS que le calendrier permanent de PLANIFIER.
    slotPlanning.id = "lcdp-planifier-calendrier-slot";
    const calendrier = slotPlanning.querySelector("[data-lcdp-box-calendrier-mois]");

    if (!calendrier) {
      throw new Error("Structure calendrier mois incomplète.");
    }

    const slotCommandeAgenda = calendrier.querySelector(
      "[data-lcdp-calendrier-mois-commande]"
    );

    if (!slotCommandeAgenda) {
      throw new Error("Slot commande du calendrier mensuel introuvable.");
    }

    const fragmentCommande = await chargerFragmentObjet("/HTMLBASE/04-commande-bar.html");
    slotCommandeAgenda.appendChild(fragmentCommande);

    const commandeBar = slotCommandeAgenda.querySelector("[data-lcdp-box-commande-bar]");
    const actionsCommande = slotCommandeAgenda.querySelector("[data-lcdp-commande-bar-actions]");

    if (!commandeBar || !actionsCommande) {
      throw new Error("Structure commande bar incomplète.");
    }

    ajouterActionsPlanningMembre(actionsCommande);
    actualiserBoutonsPeriodePlanningMembre();

    calendrier.removeAttribute("role");
    calendrier.removeAttribute("aria-modal");

    const boutonFermer = calendrier.querySelector("[data-lcdp-calendrier-mois-close]");
    if (boutonFermer) boutonFermer.hidden = true;

    calendrier.classList.add(
      "lcdp-box-calendrier-mois--mes-acces",
      "lcdp-box-calendrier-mois--inline"
    );

    const titre = calendrier.querySelector("[data-lcdp-calendrier-mois-title]");
    if (titre) {
      titre.textContent = "";
      titre.hidden = true;
    }

    const meta = calendrier.querySelector("[data-lcdp-calendrier-mois-meta]");
    if (meta) {
      await installerLegendeAgendaMembre(meta);
    }

    const boutonPrecedent = calendrier.querySelector("[data-lcdp-calendrier-mois-prev]");
    const boutonSuivant = calendrier.querySelector("[data-lcdp-calendrier-mois-next]");

    if (boutonPrecedent) {
      boutonPrecedent.addEventListener("click", () => {
        const mois = moisAdjacentAvecAccesPlanning(-1);
        if (!mois) return;
        etat.moisCourant = mois;
        afficherCalendrierMois();
      });
    }
    if (boutonSuivant) {
      boutonSuivant.addEventListener("click", () => {
        const mois = moisAdjacentAvecAccesPlanning(1);
        if (!mois) return;
        etat.moisCourant = mois;
        afficherCalendrierMois();
      });
    }

    const fragmentJour = await chargerFragmentObjet("/HTMLBASE/04-card-jour-in-calendrier-mois.html");
    etat.templateJour = fragmentJour.querySelector("[data-lcdp-card-jour-mois]");

    if (!etat.templateJour) {
      throw new Error("Template jour calendrier mois introuvable.");
    }

    const [fragmentCardParc, fragmentListeParcs, fragmentReservation] = await Promise.all([
      chargerFragmentObjet("/HTMLBASE/04-card-acces-planifie.html"),
      chargerFragmentObjet("/HTMLBASE/04-liste-card-diaporama.html"),
      chargerFragmentObjet("/HTMLBASE/04-card-reservation-membre.html")
    ]);
    etat.templateCardAccesPlanifie = fragmentCardParc.querySelector("[data-lcdp-card-acces-planifie]");
    etat.templateListeParcsDiaporama = fragmentListeParcs.querySelector("[data-lcdp-liste-card-diaporama]");
    if (!etat.templateCardAccesPlanifie || !etat.templateListeParcsDiaporama) throw new Error("Gabarits Accès planifié indisponibles.");
    etat.templateReservation = fragmentReservation.querySelector("[data-lcdp-box-card-reservation-membre]");

    if (!etat.templateReservation) {
      throw new Error("Template card réservation membre introuvable.");
    }

    etat.workflowPlanning = workflow;
    etat.contenuWorkflowPlanning = contenu;
    etat.calendrierMois = calendrier;
    etat.wrapperPlanning = wrapperPlanning;
    etat.slotPlanning = slotPlanning;
    etat.slotCommandeListe = slotCommande;
    etat.slotCommandeAgenda = slotCommandeAgenda;
    etat.commandeBar = commandeBar;

    // Barre de navigation permanente : hors du calendrier et de la zone interchangeable.
    slotCommande.appendChild(commandeBar);
    installerFiltresPlanningMembre();
    actualiserModeWrapperPlanning();
    actualiserBoutonAffichagePlanningMembre();
    actualiserBoutonsPeriodePlanningMembre();
    afficherChargementCalendrier("Chargement de votre planning...");
  }

  async function installerLegendeAgendaMembre(meta) {
    if (!meta) return;
    const fragment = await chargerFragmentObjet("/HTMLBASE/04-legende.html");
    const legende = fragment.querySelector("[data-lcdp-box-legende]");
    const contenu = fragment.querySelector("[data-lcdp-legende-contenu]");
    if (!legende || !contenu) throw new Error("Structure Box Légende incomplète.");

    // Libellés et classes de la légende du planning général dans PLANIFIER.
    legende.className = "lcdp-box-legende lcdp-planifier-legende-planning";
    legende.setAttribute("role","group");
    legende.setAttribute("aria-label","Légende du planning");
    contenu.replaceChildren();
    const ligne = document.createElement("div");
    ligne.className = "lcdp-box-legende__ligne";
    for (const [libelle, classe] of [
      ["abonnement en cours", "lcdp-planifier-jour--abonnement-couvert"],
      ["accès planifié dans un parc", "lcdp-box-legende__carre--bleu-fonce"],
      ["invitation reçue pour un parc", "lcdp-box-legende__carre--bleu-clair"]
    ]) {
      const item = document.createElement("span");
      item.className = "lcdp-box-legende__item";
      const carre = document.createElement("span");
      carre.className = "lcdp-box-legende__carre " + classe;
      carre.setAttribute("aria-hidden","true");
      const texte = document.createElement("span");
      texte.className = "lcdp-box-legende__libelle";
      texte.textContent = libelle;
      item.append(carre,document.createTextNode(" "),texte);
      ligne.appendChild(item);
    }
    contenu.appendChild(ligne);
    const corps = meta.closest("[data-lcdp-box-calendrier-mois]")?.querySelector(".lcdp-box-calendrier-mois__body");
    if (!corps) throw new Error("Corps du calendrier introuvable.");
    corps.querySelector(".lcdp-planifier-legende-planning")?.remove();
    corps.appendChild(legende);
    meta.replaceChildren();
    meta.hidden = true;
  }

  function ajouterActionsPlanningMembre(actionsWrapper) {
    if (!actionsWrapper) return;

    actionsWrapper.innerHTML = "";

    const groupePeriodes =
      document.createElement("nav");
    groupePeriodes.className =
      "lcdp-navigation-onglets";
    groupePeriodes.setAttribute(
      "role",
      "group"
    );
    groupePeriodes.setAttribute(
      "aria-label",
      "Vues de Mes accès"
    );

    groupePeriodes.appendChild(
      creerBoutonPeriodePlanningMembre(
        "avenir",
        "Liste"
      )
    );

    const boutonAffichage = document.createElement("button");
    boutonAffichage.type = "button";
    boutonAffichage.className = "lcdp-navigation-onglets__onglet lcdp-mes-acces-affichage-button";
    boutonAffichage.dataset.lcdpPlanningAffichage = "true";
    definirContenuBoutonVue(boutonAffichage, "Planning", 0);
    boutonAffichage.setAttribute("aria-pressed","false");
    boutonAffichage.addEventListener("click", () => {
      if (etat.modeAffichage === "agenda") fermerReservationsJourPlanning();
      else afficherPlanningMembreEnAgenda();
    });
    groupePeriodes.appendChild(boutonAffichage);
    groupePeriodes.appendChild(
      creerBoutonPeriodePlanningMembre(
        "passe",
        "Récent"
      )
    );
    actionsWrapper.appendChild(groupePeriodes);

    actualiserBoutonsPeriodePlanningMembre();
  }

  function creerBoutonPeriodePlanningMembre(
    periode,
    libelle
  ) {
    const bouton =
      document.createElement("button");

    bouton.type = "button";
    bouton.className = "lcdp-navigation-onglets__onglet";
    bouton.dataset.lcdpPlanningPeriode =
      periode;
    definirContenuBoutonVue(bouton, libelle, 0);
    bouton.addEventListener(
      "click",
      () => changerPeriodePlanningMembre(
        periode
      )
    );

    return bouton;
  }

  // Récent : dix derniers accès passés ou annulés, uniquement sur M et M-1.
  function reservationsRecentesPlanningMembre() {
    const moisCourant = debutMois(dateAujourdhuiParis());
    const moisPrecedent = ajouterMois(moisCourant, -1);
    const aujourdHui = dateAujourdhuiParis();
    return filtrerEtTrierReservationsAgenda(etat.reservations, "passe")
      .filter(reservation => {
        const date = extraireDateFranceReservation(reservation.datebookd);
        return date && date >= moisPrecedent && date <= aujourdHui;
      })
      .slice(0, 10);
  }

  function changerPeriodePlanningMembre(periode) {
    const prochainePeriode = periode === "passe" ? "passe" : "avenir";
    const changementPeriode = etat.periodeAffichage !== prochainePeriode;
    const retourDepuisPlanning = etat.modeAffichage === "agenda";

    // Le bouton À venir doit aussi quitter Planning quand la période est déjà avenir.
    if (!changementPeriode && !retourDepuisPlanning) return;

    etat.periodeAffichage = prochainePeriode;
    if (changementPeriode) ajusterMoisCourantSelonPeriode();

    // AfficherPlanningMembreEnListe actualise seul les trois boutons et les filtres.
    afficherPlanningMembreEnListe();
  }

  function definirContenuBoutonVue(bouton, libelle, compte) {
    const texte = document.createElement("span");
    texte.textContent = libelle;
    const valeur = document.createElement("span");
    valeur.className = "lcdp-navigation-onglets__compteur";
    valeur.textContent = String(compte);
    bouton.replaceChildren(texte, valeur);
  }

  function actualiserBoutonsPeriodePlanningMembre() {
    if (!etat.commandeBar) return;

    etat.commandeBar
      .querySelectorAll(
        "[data-lcdp-planning-periode]"
      )
      .forEach((bouton) => {
        const periode = bouton.dataset.lcdpPlanningPeriode;
        const actif = etat.modeAffichage === "liste" && periode === etat.periodeAffichage;
        const compte = periode === "avenir"
          ? etat.reservations.filter(r => reservationDansPeriodeAgenda(r, "avenir")).length
          : reservationsRecentesPlanningMembre().length;
        definirContenuBoutonVue(bouton, periode === "avenir" ? "Liste" : "Récent", compte);

        bouton.setAttribute(
          "aria-pressed",
          actif ? "true" : "false"
        );
      });
  }

  function basculerAffichagePlanningMembre() {
    if (etat.modeAffichage === "agenda") {
      afficherPlanningMembreEnListe();
      return;
    }

    afficherPlanningMembreEnAgenda();
  }

  function afficherPlanningMembreEnAgenda() {
    const slotPlanning = etat.slotPlanning;
    const calendrier = etat.calendrierMois;

    if (!slotPlanning || !calendrier) return;

    // Planning est la représentation calendaire de Liste : accès à venir uniquement.
    etat.periodeAffichage = "avenir";
    ajusterMoisCourantSelonPeriode();
    afficherCalendrierMois();

    slotPlanning.classList.add(
      "lcdp-box-liste-card__list--transition"
    );

    window.requestAnimationFrame(() => {
      slotPlanning.replaceChildren(
        calendrier
      );

      // Le calendrier remplace uniquement le contenu, jamais la barre de navigation.
      etat.modeAffichage = "agenda";
      actualiserModeWrapperPlanning();
      actualiserBoutonAffichagePlanningMembre();
      actualiserBoutonsPeriodePlanningMembre();
      actualiserEtatFiltresPlanningMembre();

      window.requestAnimationFrame(() => {
        slotPlanning.classList.remove(
          "lcdp-box-liste-card__list--transition"
        );
      });
    });
  }

  function afficherPlanningMembreEnListe() {
    const slotPlanning = etat.slotPlanning;

    if (
      !slotPlanning ||
      !etat.templateReservation
    ) {
      return;
    }

    const fragment = etat.templateListeParcsDiaporama
      ? etat.templateListeParcsDiaporama.cloneNode(true)
      : document.createDocumentFragment();
    const zoneCartes = fragment.querySelector?.("[data-lcdp-liste-card-diaporama-list]") || fragment;
    const accesAVenir = filtrerEtTrierReservationsAgenda(etat.reservations, "avenir");
    const doublons = etat.periodeAffichage === "avenir"
      ? identifierAccesEnDoublonPlanning(accesAVenir)
      : new Set();
    const reservations = etat.periodeAffichage === "passe"
      ? reservationsRecentesPlanningMembre()
      : filtrerReservationsPlanningMembre(accesAVenir);
    const resultats = etat.formulaireFiltres?.querySelector("[data-lcdp-filtres-resultat]");
    if(resultats)resultats.textContent=reservations.length+" accès affiché"+(reservations.length>1?"s":"");
    actualiserEtatFiltresPlanningMembre();

    if (!reservations.length) {
      const message =
        document.createElement("p");
      message.className =
        "lcdp-box-liste-card__message";
      message.textContent =
        etat.periodeAffichage === "avenir"
          ? (filtresPlanningActifs() ? "Aucun accès ne correspond aux filtres sélectionnés." : "Vous n’avez aucun accès à venir.")
          : "Aucun accès récent sur le mois en cours ou le mois précédent.";
      // Proposer les actions uniquement si aucun accès à venir n'existe,
      // jamais lorsque les filtres masquent des réservations.
      const aucunAccesAvenir = !filtrerEtTrierReservationsAgenda(etat.reservations, "avenir").length;
      if (etat.periodeAffichage === "avenir" && !filtresPlanningActifs() && aucunAccesAvenir) {
        const vide = document.createElement("div");
        vide.className = "lcdp-mes-acces-vide";
        vide.appendChild(message);

        const textePlanifier = document.createElement("p");
        textePlanifier.className = "lcdp-mes-acces-vide__texte";
        textePlanifier.textContent = "Planifier un nouvel accès ou une demande d'invitation.";
        vide.appendChild(textePlanifier);

        const boutonPlanifier = document.createElement("button");
        boutonPlanifier.type = "button";
        boutonPlanifier.className = "lcdp-button lcdp-button-primary lcdp-mes-acces-vide__bouton";
        boutonPlanifier.textContent = "PLANIFIER";
        boutonPlanifier.addEventListener("click",async()=>{
          try{const controle=await window.LCDP_chargerControleOuverture();await controle.ouvrirDestination(construireUrlMembre("/ESPACE-MEMBRE/reserver-membre.html"),{origine:"mes-acces"});}
          catch(error){console.error(error);await afficherAlerte(error.message||"Contrôle indisponible.");}
        });
        vide.appendChild(boutonPlanifier);

        const blocSouscription = document.createElement("div");
        blocSouscription.className = "lcdp-mes-acces-vide__souscription";
        blocSouscription.dataset.lcdpMesAccesSouscription = "";
        blocSouscription.hidden = !souscriptionDirecteAutoriseeMesAcces();

        const texteSouscription = document.createElement("p");
        texteSouscription.className = "lcdp-mes-acces-vide__texte";
        texteSouscription.textContent = "Souscrire directement un nouvel abonnement.";
        blocSouscription.appendChild(texteSouscription);

        const boutonSouscrire = document.createElement("button");
        boutonSouscrire.type = "button";
        boutonSouscrire.className = "lcdp-button lcdp-button-secondary lcdp-mes-acces-vide__bouton";
        boutonSouscrire.textContent = "SOUSCRIRE";
        boutonSouscrire.addEventListener("click",async()=>{
          try{const controle=await window.LCDP_chargerControleOuverture();await controle.ouvrirDestination(construireUrlMembre("/ESPACE-MEMBRE/reserver-membre.html?mode=aboreza&origine=mes-acces"),{origine:"mes-acces",fonctionnalite:"abonnement"});}
          catch(error){console.error(error);await afficherAlerte(error.message||"Contrôle indisponible.");}
        });
        blocSouscription.appendChild(boutonSouscrire);
        vide.appendChild(blocSouscription);
        zoneCartes.appendChild(vide);
      } else {
        zoneCartes.appendChild(message);
      }
    } else {
      reservations.forEach(
        (reservation, index) => {
          const card = creerCardReservation(
            reservation,
            {
              contexte: "liste",
              prochaine:
                etat.periodeAffichage ===
                  "avenir" &&
                index === 0
            }
          );

          card.classList.add("lcdp-box-card-reservation-membre--liste");
          zoneCartes.appendChild(creerCardAccesPlanifie(
            card, reservation, doublons.has(String(reservation.idflux || "").trim())
          ));
        }
      );
    }

    slotPlanning.classList.add(
      "lcdp-box-liste-card__list--transition"
    );

    window.requestAnimationFrame(() => {
      slotPlanning.replaceChildren(
        fragment
      );
      actualiserSouscriptionMesAccesVide();
      etat.modeAffichage = "liste";
      actualiserModeWrapperPlanning();
      actualiserBoutonAffichagePlanningMembre();
      actualiserBoutonsPeriodePlanningMembre();
      actualiserEtatFiltresPlanningMembre();

      window.requestAnimationFrame(() => {
        slotPlanning.classList.remove(
          "lcdp-box-liste-card__list--transition"
        );
      });
    });
  }

  function souscriptionDirecteAutoriseeMesAcces() {
    // Le seul statut exploitable est celui du Worker Index membre.
    return etat.membre?.sourceApi === true &&
      etat.membre.statuda === "oui" &&
      etat.membre.abonne === false;
  }

  function actualiserSouscriptionMesAccesVide() {
    const bloc = etat.slotPlanning?.querySelector("[data-lcdp-mes-acces-souscription]");
    if (bloc) bloc.hidden = !souscriptionDirecteAutoriseeMesAcces();
  }

  // Flux distincts sur une même date et plage, indépendamment du parc
  // et des filtres d'affichage. Les accès annulés/passés sont exclus en amont.
  function identifierAccesEnDoublonPlanning(reservations) {
    const groupes = new Map();
    for (const reservation of reservations) {
      const id = String(reservation?.idflux || "").trim();
      const date = extraireDateFranceReservation(reservation?.datebookd);
      const plage = normaliserPlageReservation(reservation);
      if (!id || !date || !plage) continue;
      const cle = date + "|" + plage;
      if (!groupes.has(cle)) groupes.set(cle, new Set());
      groupes.get(cle).add(id);
    }
    const doublons = new Set();
    for (const ids of groupes.values()) {
      if (ids.size > 1) for (const id of ids) doublons.add(id);
    }
    return doublons;
  }

  function creerBadgeDoublonPlanning() {
    const badge = document.createElement("span");
    badge.className = "lcdp-ui-badge lcdp-ui-badge--amber";
    badge.textContent = "Créneau en doublon";
    return badge;
  }

  function creerCardAccesPlanifie(cardReservation, reservation, enDoublon = false) {
    if (!etat.templateCardAccesPlanifie) {
      if (enDoublon) cardReservation.querySelector("[data-lcdp-card-reservation-heure]")
        ?.insertAdjacentElement("afterend", creerBadgeDoublonPlanning());
      return cardReservation;
    }
    const carte = etat.templateCardAccesPlanifie.cloneNode(true);
    carte.classList.add("lcdp-card--commandes", "lcdp-card-acces-planifie", "lcdp-carte-acces-visuel");
    carte.dataset.idflux = String(reservation.idflux || "");
    const ouvrir = carte.querySelector("[data-lcdp-diaporama-retourner]");
    const fermer = carte.querySelector("[data-lcdp-diaporama-fermer]");
    const dos = carte.querySelector("[data-lcdp-diaporama-dos]");
    const contenu = carte.querySelector("[data-lcdp-diaporama-dos-contenu]");
    const parc = reservation.parc || {};
    const nom = String(parc.nom || parc.nomparc || reservation.nomparc || "Parc").trim();
    const departement = String(parc.dptmt || parc.departement || reservation.dptmt || "").trim();
    // Certains noms contiennent déjà le département en suffixe « - 45 ».
    // Le retirer uniquement s'il correspond au département de la réservation.
    const suffixeDepartement = departement ? " - " + departement : "";
    const nomAffiche = suffixeDepartement && nom.endsWith(suffixeDepartement)
      ? nom.slice(0, -suffixeDepartement.length).trim()
      : nom;
    const nomAvecDepartement = "Parc de " + nomAffiche + (departement ? " (" + departement + ")" : "");
    const date = formaterDateCourte(reservation.datebookd);
    const heure = formaterPlageAccesReservation(reservation);
    const media = cardReservation.querySelector("[data-lcdp-card-reservation-media]");
    if (media && !media.hidden) {
      const img = media.querySelector("img");
      if (img) {
        const image = document.createElement("img");
        image.src = img.src;
        image.alt = img.alt;
        image.loading = "lazy";
        image.decoding = "async";
        image.className = "lcdp-card-acces-planifie__image lcdp-carte-acces-visuel__image";
        image.addEventListener("error", () => {
          const secours = construireUrlObjet("/IMAG/PARC/cardlogo.webp");
          if (image.src !== secours) image.src = secours;
        }, { once: true });
        ouvrir.appendChild(image);
      }
    }
    if (!ouvrir.querySelector("img")) {
      const imageAbsente = document.createElement("span");
      imageAbsente.className = "lcdp-card-acces-planifie__sans-image";
      imageAbsente.textContent = nomAvecDepartement;
      ouvrir.appendChild(imageAbsente);
    }

    const degrade = document.createElement("span");
    degrade.className = "lcdp-carte-acces-visuel__degrade";
    degrade.setAttribute("aria-hidden", "true");

    const titreParc = document.createElement("span");
    titreParc.className = "lcdp-carte-acces-visuel__titre";
    titreParc.textContent = nomAvecDepartement;

    const blocHoraire = document.createElement("span");
    blocHoraire.className = "lcdp-carte-acces-visuel__bloc-horaire";
    const ligneDate = document.createElement("span");
    ligneDate.className = "lcdp-carte-acces-visuel__date";
    ligneDate.textContent = date;
    const ligneHoraire = document.createElement("span");
    ligneHoraire.className = "lcdp-carte-acces-visuel__horaire";
    ligneHoraire.textContent = heure;
    blocHoraire.append(ligneDate, ligneHoraire);
    if (enDoublon) blocHoraire.appendChild(creerBadgeDoublonPlanning());

    ouvrir.append(degrade, titreParc, blocHoraire);
    actualiserHoraireEffectifReservation(reservation, horaire => {
      ligneHoraire.textContent = horaire;
    });
    ouvrir.setAttribute("aria-label",
      "Voir les détails de la visite au " + nomAvecDepartement + " le " + date +
      (heure ? ", de " + heure : "") +
      (enDoublon ? ", créneau en doublon" : ""));
    // Conserver intégralement le gabarit et sa hauteur : seuls les enfants sont réordonnés.
    const detailVerso = cardReservation.querySelector(".lcdp-box-card-reservation-membre__content");
    const parcVerso = cardReservation.querySelector(".lcdp-box-card-reservation-membre__place");
    const dateVerso = cardReservation.querySelector(".lcdp-box-card-reservation-membre__date");
    const actionsVerso = cardReservation.querySelector(".lcdp-box-card-reservation-membre__actions");
    const annulerVerso = cardReservation.querySelector("[data-action='annuler']");
    const inviterVerso = cardReservation.querySelector("[data-action='invitation']");
    const accesVerso = cardReservation.querySelector("[data-action='adresse']");
    if (detailVerso && parcVerso && dateVerso) {
      detailVerso.prepend(parcVerso);
      // La croix partage réellement la ligne du nom du parc.
      fermer.classList.add("lcdp-acces-verso-fermer-inline");
      parcVerso.appendChild(fermer);
      parcVerso.classList.add("lcdp-acces-verso-parc-titre");
      dateVerso.classList.add("lcdp-acces-verso-date");
    }
    if (actionsVerso) {
      actionsVerso.classList.add("lcdp-acces-verso-actions");
      // Ligne 1 : Annuler puis Acces, deux boutons blancs de meme dimension.
      // Ligne 2 : Invites et D-ACTIF, avec leurs compteurs respectifs.
      const ligneAcces = document.createElement("div");
      ligneAcces.className = "lcdp-acces-verso-ligne-acces";
      const ligneInvites = document.createElement("div");
      ligneInvites.className = "lcdp-acces-verso-ligne-invites";
      actionsVerso.prepend(ligneAcces, ligneInvites);
      if (reservationHorsAbonnementMembre(reservation)) {
        const rond = document.createElement("span");
        rond.className = "lcdp-acces-verso-pastille lcdp-acces-verso-pastille--invitation";
        rond.setAttribute("data-lcdp-tooltip", reservation.origine_ig === true ? "Inscription garantie (IG)" : "Invitation reçue");
        rond.setAttribute("role", "img");
        rond.setAttribute("aria-label", rond.getAttribute("data-lcdp-tooltip"));
        ligneAcces.appendChild(rond);
      }
      if (annulerVerso) {
        ligneAcces.appendChild(annulerVerso);
        annulerVerso.classList.add("lcdp-acces-verso-action", "lcdp-acces-verso-annuler");

        annulerVerso.textContent = "Annuler";
        annulerVerso.setAttribute("aria-label","Annuler cet accès");
        const bloque = annulationAccesImpossibleParis(reservation);
        annulerVerso.setAttribute("aria-disabled", String(bloque));
        annulerVerso.setAttribute("data-lcdp-tooltip", bloque ? "Annulation impossible après 14h" : "Annuler cet accès");
      }
      if (accesVerso) {
        ligneAcces.appendChild(accesVerso);
        accesVerso.classList.add("lcdp-acces-verso-action", "lcdp-acces-verso-acces-bouton");
      }
      if (inviterVerso) {
        ligneInvites.appendChild(inviterVerso);
        habillerBoutonInvitesVerso(inviterVerso, reservation);
      }
      if (inviterVerso && !reservationHorsAbonnementMembre(reservation) &&
          !reservationAnnuleePlanning(reservation) && !reservationPasseePlanning(reservation) &&
          reservation.droitExercable !== false && reservation.abonnementSuspendu !== true) {
        const duoActif = document.createElement("button");
        duoActif.type = "button";
        duoActif.className = "lcdp-acces-verso-action lcdp-acces-verso-dactif";
        duoActif.dataset.action = "duoactif";
        duoActif.dataset.id = String(reservation.idflux || "");
        duoActif.setAttribute("aria-label","Consulter les demandes Duo Actif de ce parc");
        const compteur = document.createElement("span");
        compteur.className = "lcdp-acces-verso-compteur";
        compteur.textContent = "−";
        compteur.setAttribute("aria-label","Chargement du nombre de demandes");
        duoActif.append(document.createTextNode("D-ACTIF"), compteur);
        ligneInvites.appendChild(duoActif);
        // Une lecture par acces ; le nombre correspond aux cinq demandes visibles.
        void chargerCompteurDuoActif(String(reservation.idflux || ""), compteur);
      }
    }
    // MES ACCÈS : Fiche et Carte sont deux vues du même wrapper membre.
    // Aucune URL publique, aucun nouvel onglet ni rechargement de réservation.
    // L'identifiant de la réservation (fluxm.idparc) est la référence
    // autoritative pour le parc réservé. Le parc joint est une donnée
    // descriptive et ne doit pas prendre la priorité sur cette clé.
    const idParc = String(reservation.idparc || parc.idparc || parc.id || "").trim();
    if (idParc) {
      const liensParc = document.createElement("div");
      liensParc.className = "lcdp-card-actions lcdp-card-actions--reserver lcdp-acces-verso-liens";
      liensParc.setAttribute("aria-label", "Consulter le parc");
      for (const [libelle, vue, icone, variante] of [
        ["Fiche parc", "fiche", "presentation", "vert-plein"],
        ["Carte", "carte", "localiser", "vert-plein"]
      ]) {
        const bouton = document.createElement("button");
        bouton.type = "button";
        bouton.className = "lcdp-button lcdp-card-action lcdp-card-action--" + variante;
        bouton.setAttribute("aria-label", libelle + " : " + nomAvecDepartement);
        const img = document.createElement("img");
        img.className = "lcdp-card-action-icone lcdp-card-action-icone--" + icone;
        img.src = construireUrlObjet("/IMAG/PICTO/picto-" + icone + ".svg");
        img.alt = "";
        img.setAttribute("aria-hidden", "true");
        const texte = document.createElement("span");
        texte.className = "lcdp-card-action-libelle";
        texte.textContent = libelle;
        bouton.append(img, texte);
        bouton.addEventListener("click", () => {
          void ouvrirVueFicheDansMesAcces({
            ...parc,
            idparc: idParc,
            dptmt: departement,
            nom: parc.nom || parc.nomparc || reservation.nomparc || ""
          }, vue, bouton)
            .catch(error => {
              console.error("MES ACCÈS : Fiche/Carte du parc indisponible", error);
              fermerVueFicheDansMesAcces();
              void afficherAlerte(error.message || "Impossible d'ouvrir la fiche du parc.");
            });
        });
        liensParc.appendChild(bouton);
      }
      cardReservation.querySelector(".lcdp-box-card-reservation-membre__body")?.appendChild(liensParc);
    }
    contenu.appendChild(cardReservation);
    const basculer = ouvert => {
      // Éviter de conserver un décalage vertical du recto dans le verso.
      if (ouvert) {
        dos.scrollTop = 0;
        contenu.scrollTop = 0;
      }
      carte.classList.toggle("is-retourne", ouvert);
      ouvrir.setAttribute("aria-expanded", String(ouvert));
      dos.setAttribute("aria-hidden", String(!ouvert));
      fermer.tabIndex = ouvert ? 0 : -1;
      contenu.querySelectorAll("button").forEach(bouton => { bouton.tabIndex = ouvert ? 0 : -1; });
    };
    ouvrir.addEventListener("click", () => basculer(true));
    fermer.addEventListener("click", () => { basculer(false); ouvrir.focus(); });
    basculer(false);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (carte.isConnected) carte.classList.add("is-ready");
    }));
    return carte;
  }

  // Deux surfaces du même tunnel MES ACCÈS : la liste est conservée
  // montée en mémoire lorsque la Fiche ou la Carte est consultée.
  let controleurFicheMesAcces = null;
  let ouvertureFicheMesAcces = 0;
  let declencheurFicheMesAcces = null;
  // Un calque propre à Fiche/Carte, distinct des vues secondaires
  // de MES ACCÈS (réservations, invitations, etc.).
  let surfaceFicheMesAcces = null;

  function ouvrirCalqueFicheMesAcces(hote) {
    const main = document.querySelector("body.lcdp-mes-acces-page > .lcdp-app-wrapper > .lcdp-site-main");
    if (!main || !hote) throw new Error("Surface du wrapper membre indisponible.");
    const parent = hote.parentNode;
    const suivant = hote.nextSibling;
    if (!parent) throw new Error("Emplacement initial de la fiche manquant.");

    const scrollInitial = main.scrollTop;
    const contenuInitial = main.querySelector(":scope > .lcdp-page-section");
    const inertInitial = contenuInitial?.inert === true;
    main.appendChild(hote);
    document.body.classList.add("lcdp-mes-acces-calque-fiche-actif");
    if (contenuInitial) contenuInitial.inert = true;
    // Le calque démarre en haut même si MES ACCÈS était déjà défilé.
    main.scrollTop = 0;
    let ferme = false;
    return {
      fermer() {
        if (ferme) return;
        ferme = true;
        document.body.classList.remove("lcdp-mes-acces-calque-fiche-actif");
        if (contenuInitial) contenuInitial.inert = inertInitial;
        if (parent.isConnected) {
          parent.insertBefore(hote, suivant?.parentNode === parent ? suivant : null);
        }
        main.scrollTop = scrollInitial;
      }
    };
  }

  function fermerVueFicheDansMesAcces() {
    ouvertureFicheMesAcces += 1;
    controleurFicheMesAcces?.detruire?.();
    controleurFicheMesAcces = null;
    const fiche = document.getElementById("lcdp-mes-acces-fiche-slot");
    fiche?.replaceChildren();
    if (fiche) fiche.hidden = true;
    surfaceFicheMesAcces?.fermer();
    surfaceFicheMesAcces = null;
    declencheurFicheMesAcces?.focus?.({ preventScroll: true });
    declencheurFicheMesAcces = null;
  }

  let chargementMoteurFicheMesAcces = null;
  function obtenirMoteurFicheMesAcces() {
    if (typeof window.LCDP_FicheParc?.monterDansConteneur === "function") {
      return Promise.resolve(window.LCDP_FicheParc);
    }
    if (!chargementMoteurFicheMesAcces) {
      chargementMoteurFicheMesAcces = new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = construireUrlPublic("/ESPACE-PUBLIC/fiche-parc.js");
        script.onload = () => {
          if (typeof window.LCDP_FicheParc?.monterDansConteneur === "function") {
            resolve(window.LCDP_FicheParc);
          } else {
            reject(new Error("Moteur de Fiche Parc introuvable."));
          }
        };
        script.onerror = () => reject(new Error("Chargement de la Fiche Parc impossible."));
        document.body.appendChild(script);
      }).catch(error => {
        chargementMoteurFicheMesAcces = null;
        throw error;
      });
    }
    return chargementMoteurFicheMesAcces;
  }

  async function ouvrirVueFicheDansMesAcces(parc, vue = "fiche", declencheur = null) {
    const hote = document.getElementById("lcdp-mes-acces-fiche-slot");
    if (!hote || !etat.slotPlanning) throw new Error("Wrapper MES ACCÈS introuvable.");
    const idparc = String(parc?.idparc || parc?.id || "").trim();
    if (!idparc) throw new Error("Identifiant du parc manquant.");

    // Le wrapper reste visible : un seul calque, un seul défilement.
    // On affiche le spinner AVANT les chargements asynchrones, puis la vue
    // entièrement montée d'un seul coup. Le DOM caché reste mesurable.
    if (surfaceFicheMesAcces) fermerVueFicheDansMesAcces();
    const generation = ++ouvertureFicheMesAcces;
    const surface = ouvrirCalqueFicheMesAcces(hote);
    surfaceFicheMesAcces = surface;
    declencheurFicheMesAcces = declencheur;

    const arreterAttente = afficherAttenteOuvertureInvites("Chargement du parc");
    hote.replaceChildren();
    hote.hidden = false;

    try {
      const [moteur, fragment] = await Promise.all([
        obtenirMoteurFicheMesAcces(),
        chargerFragmentObjet("/HTMLBASE/04-shift-detail-parc.html")
      ]);
      if (generation !== ouvertureFicheMesAcces) return;

      const shift = fragment.querySelector("[data-lcdp-box-shift-detail-parc]");
      const contenu = shift?.querySelector("[data-lcdp-shift-detail-parc-content]");
      const fermer = shift?.querySelector("[data-lcdp-shift-detail-parc-close]");
      if (!shift || !contenu || !fermer) {
        throw new Error("Structure de la Fiche Parc incomplète.");
      }
      shift.classList.add("lcdp-box-shift-detail-parc--page");
      shift.dataset.lcdpShiftVue = vue;
      shift.removeAttribute("role");
      shift.removeAttribute("aria-modal");
      fermer.addEventListener("click", fermerVueFicheDansMesAcces);
      shift.setAttribute("aria-hidden", "true");
      shift.inert = true;
      hote.appendChild(shift);

      const controleur = await moteur.monterDansConteneur(contenu, parc, {
        vueInitiale: vue,
        modeUsage: "reservation-membre",
        // Le contrôleur utilise le même Worker que PLANIFIER. On valide
        // la cohérence de son résultat avec l'identifiant du fluxm,
        // sans jamais afficher un autre parc pour masquer une erreur.
        chargerFicheParc: async (idRecherche) => {
          const identifiant = String(idRecherche || "").trim();
          if (identifiant !== idparc) {
            throw new Error("Identifiant du parc incohérent avec la réservation.");
          }
          const fiche = await moteur.chargerFicheParc(identifiant);
          const idRetour = String(fiche?.parc?.idparc || "").trim();
          if (!fiche?.parc || (idRetour && idRetour !== idparc)) {
            throw new Error("La fiche retournée ne correspond pas au parc réservé.");
          }
          return fiche;
        },
        chargerFragmentObjet,
        construireUrlObjet,
        appliquerRoutes: appliquerRoutesSite,
        onVueChange: (vueActuelle) => {
          shift.dataset.lcdpShiftVue = vueActuelle;
        }
      });
      if (generation !== ouvertureFicheMesAcces) {
        controleur?.detruire?.();
        return;
      }

      controleurFicheMesAcces = controleur;
      shift.dataset.lcdpShiftVue = controleur.getVue();
      // Le changement de visibilité est atomique pour éviter l'effet
      // « wrapper qui se construit » observé sur Fiche et Carte.
      shift.classList.add("lcdp-box-shift-detail-parc--visible");
      shift.removeAttribute("aria-hidden");
      shift.inert = false;
      const main = hote.closest(".lcdp-site-main");
      if (main) main.scrollTop = 0;
    } catch (error) {
      if (generation === ouvertureFicheMesAcces) fermerVueFicheDansMesAcces();
      throw error;
    } finally {
      arreterAttente();
    }
  }

  function afficherValeurCompteurDuoActif(compteur, nombre) {
    if (!compteur) return;
    if (!Number.isInteger(nombre) || nombre < 0) {
      compteur.textContent = "−";
      compteur.setAttribute("aria-label","Nombre de demandes indisponible");
      return;
    }
    compteur.textContent = nombre === 0 ? "−" : String(Math.min(nombre,5));
    compteur.setAttribute("aria-label", nombre === 0 ?
      "Aucune demande D-ACTIF disponible" : Math.min(nombre,5) + " demandes D-ACTIF disponibles");
  }

  async function chargerCompteurDuoActif(idflux, compteur) {
    if (!idflux || !ENDPOINT_INVITER_MEMBRE) {
      afficherValeurCompteurDuoActif(compteur, null);
      return;
    }
    if (etat.compteursDuoActif.has(idflux)) {
      afficherValeurCompteurDuoActif(compteur, etat.compteursDuoActif.get(idflux));
      return;
    }
    let requete = etat.requetesCompteursDuoActif.get(idflux);
    if (!requete) {
      requete = (async () => {
        const controleur = new AbortController();
        const timeout = setTimeout(() => controleur.abort(), 7000);
        try {
          const reponse = await fetch(
            ENDPOINT_INVITER_MEMBRE + "/duoactif/liste?idflux=" + encodeURIComponent(idflux),
            {method:"GET",credentials:"include",cache:"no-store",
             headers:{Accept:"application/json"},signal:controleur.signal}
          );
          const data = await reponse.json().catch(() => null);
          if (!reponse.ok || data?.ok !== true || !Array.isArray(data.personnes)) {
            return null;
          }
          // Compter ce que la liste propose effectivement : 0 à 5 personnes.
          const nombre = Math.min(5, data.personnes.length);
          etat.compteursDuoActif.set(idflux, nombre);
          return nombre;
        } catch (erreur) {
          console.warn("[MES ACCES] Compteur D-ACTIF indisponible :", erreur);
          return null;
        } finally {
          clearTimeout(timeout);
          etat.requetesCompteursDuoActif.delete(idflux);
        }
      })();
      etat.requetesCompteursDuoActif.set(idflux, requete);
    }
    afficherValeurCompteurDuoActif(compteur, await requete);
  }

  function actualiserCompteursDuoActifDuParc(idparc) {
    const parcRecherche = String(idparc || "");
    if (!parcRecherche) return;
    for (const reservation of etat.reservations) {
      if (String(reservation?.idparc || reservation?.parc?.idparc || "") !== parcRecherche) continue;
      const id = String(reservation?.idflux || "");
      if (id) etat.compteursDuoActif.delete(id);
    }
    document.querySelectorAll('[data-action="duoactif"][data-id]').forEach(bouton => {
      const id = String(bouton.dataset.id || "");
      const reservation = trouverReservationPlanningParId(id);
      if (String(reservation?.idparc || reservation?.parc?.idparc || "") !== parcRecherche) return;
      const compteur = bouton.querySelector(".lcdp-acces-verso-compteur");
      if (!compteur) return;
      compteur.textContent = "−";
      void chargerCompteurDuoActif(id, compteur);
    });
  }

  function habillerBoutonInvitesVerso(bouton, reservation) {
    if (!bouton) return;
    const estInviteRecu = reservationHorsAbonnementMembre(reservation);
    bouton.classList.add("lcdp-acces-verso-action");
    bouton.classList.toggle("lcdp-acces-verso-action--consulter", estInviteRecu);
    bouton.classList.remove("lcdp-box-card-reservation-membre__micro-action--invit-recu");
    const icone = document.createElement("span");
    icone.setAttribute("aria-hidden", "true");
    icone.classList.add("lcdp-picto--16");
    icone.innerHTML = estInviteRecu
      ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3"><path stroke-linecap="round" stroke-linejoin="round" d="M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2m7-10a4 4 0 100-8 4 4 0 000 8zm8 10v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75"/></svg>'
      : '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3"><path stroke-linecap="round" stroke-linejoin="round" d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z"/></svg>';
    if (estInviteRecu) {
      bouton.replaceChildren(icone, document.createTextNode("Invités"));
      bouton.setAttribute("aria-label", "Consulter les invités");
      bouton.setAttribute("data-lcdp-tooltip", "Consulter la liste des invités");
    } else {
      const nombre = nombreInvitesEnvoyesPlanning(reservation);
      const compteur = document.createElement("span");
      compteur.className = "lcdp-acces-verso-compteur";
      compteur.textContent = nombre > 0 ? String(nombre) : "−";
      bouton.replaceChildren(icone, document.createTextNode("Invités"), compteur);
      const retraitSeul = reservation.droitExercable === false || reservation.abonnementSuspendu === true;
      bouton.setAttribute("aria-label", (retraitSeul ? "Annuler des invitations (" : "Gérer ou ajouter des invités (") + nombre + " actifs)");
      bouton.setAttribute("data-lcdp-tooltip", retraitSeul ? "Annulation des invitations uniquement" : "Gérer les invités");
    }
  }

  function rafraichirListeFiltreePlanningMembre() {
    if (etat.modeAffichage === "liste") afficherPlanningMembreEnListe();
    else afficherCalendrierMois();
  }

  function moisReservationPlanningMembre(reservation) {
    return extraireDateFranceReservation(reservation.datebookd).slice(0,7);
  }

  function futursPourFiltresPlanningMembre() {
    return filtrerEtTrierReservationsAgenda(etat.reservations,"avenir");
  }

  function premierMoisRendezVousPlanningMembre() {
    const prochain = futursPourFiltresPlanningMembre()[0];
    return prochain ? moisReservationPlanningMembre(prochain) : "";
  }

  function installerFiltresPlanningMembre() {
    const tools = etat.wrapperPlanning?.querySelector("[data-lcdp-liste-card-tools]");
    if (!tools) return;
    const formulaire = document.createElement("form");
    formulaire.className = "lcdp-filtres-acces";
    formulaire.setAttribute("aria-label","Filtres des accès à venir");
    formulaire.addEventListener("submit", event => event.preventDefault());

    const champs = document.createElement("div");
    champs.className = "lcdp-filtres-acces__champs";
    for (const [cle, nom] of [["mois","Période"],["departement","Département"],["parc","Parc"]]) {
      const champ = document.createElement("div");
      champ.className = "lcdp-filtres-acces__champ";
      champ.dataset.lcdpFiltreChamp = cle;
      const etiquette = document.createElement("label");
      etiquette.className = "lcdp-filtres-acces__label";
      etiquette.htmlFor = "lcdp-filtre-acces-" + cle;
      etiquette.textContent = nom;
      const select = document.createElement("select");
      select.id = "lcdp-filtre-acces-" + cle;
      select.className = "lcdp-filtres-acces__select";
      select.dataset.lcdpFiltre = cle;
      select.setAttribute("aria-label","Filtrer par " + nom.toLowerCase());
      select.appendChild(new Option("Tous",""));
      select.addEventListener("change", () => {
        etat.filtres[cle] = select.value;
        if (cle === "departement" || cle === "mois") actualiserOptionsFiltresPlanningMembre();
        actualiserEtatFiltresPlanningMembre();
        rafraichirListeFiltreePlanningMembre();
      });
      champ.append(etiquette, select);
      champs.appendChild(champ);
    }
    formulaire.appendChild(champs);

    const groupe = document.createElement("div");
    groupe.className = "lcdp-filtres-acces__invitations";
    for (const [cle, libelle] of [["recues","Invitations"],["envoyees","Invités"]]) {
      const label = document.createElement("label");
      label.className = "lcdp-filtres-acces__option";
      const input = document.createElement("input");
      input.type = "checkbox";
      input.checked = true;
      input.dataset.lcdpFiltreInvitation = cle;
      input.setAttribute("aria-label",libelle);
      const texte = document.createElement("span");
      texte.textContent = libelle;
      label.append(input,texte);
      input.addEventListener("change", () => {
        etat.filtres[cle] = input.checked;
        actualiserEtatFiltresPlanningMembre();
        rafraichirListeFiltreePlanningMembre();
      });
      groupe.appendChild(label);
    }
    formulaire.appendChild(groupe);

    // Même référence visuelle que la vue COACH de PLANIFIER.
    // Le service Mes accès ne fournit pas de catégories de présence Coach :
    // laisser les quatre filtres visibles mais inactifs, sans filtrage fictif.
    const coach = document.createElement("div");
    coach.className = "lcdp-filtres-acces__champ lcdp-mes-acces-filtres-coach";
    coach.dataset.lcdpMesAccesFiltresCoach = "true";
    coach.setAttribute("role","group");
    coach.setAttribute("aria-labelledby","lcdp-mes-acces-filtres-coach-titre");
    const titreCoach = document.createElement("div");
    titreCoach.id = "lcdp-mes-acces-filtres-coach-titre";
    titreCoach.className = "lcdp-filtres-acces__label lcdp-mes-acces-filtres-coach__titre";
    titreCoach.textContent = "Coach";
    const ligneCoach = document.createElement("div");
    ligneCoach.className = "lcdp-box-legende__ligne";
    for (const [categorie, picto, libelle] of [
      ["sport","🏃","SPORT"],
      ["art","🎨","ART"],
      ["culture","🎭","CULTURE"],
      ["recre","🎲","RÉCRÉ"]
    ]) {
      const etiquette = document.createElement("label");
      etiquette.className = "lcdp-box-legende__item lcdp-planifier-filtre-categorie";
      const controle = document.createElement("input");
      controle.type = "checkbox";
      controle.className = "lcdp-planifier-filtre-categorie__input";
      controle.value = categorie;
      controle.checked = true;
      controle.disabled = true;
      controle.setAttribute("aria-label", "Afficher les présences Coach : " + libelle);
      const pastille = document.createElement("span");
      pastille.className = "lcdp-box-legende__carre";
      pastille.setAttribute("aria-hidden","true");
      const coche = document.createElement("span");
      coche.className = "lcdp-planifier-filtre-categorie__coche";
      coche.textContent = "✓";
      pastille.appendChild(coche);
      const icone = document.createElement("span");
      icone.className = "lcdp-planifier-filtre-categorie__picto";
      icone.textContent = picto;
      icone.setAttribute("aria-hidden","true");
      const texte = document.createElement("span");
      texte.className = "lcdp-box-legende__libelle";
      texte.textContent = libelle;
      etiquette.append(icone, texte, controle, pastille);
      ligneCoach.appendChild(etiquette);
    }
    coach.append(titreCoach, ligneCoach);
    formulaire.appendChild(coach);

    const pied = document.createElement("div");
    pied.className = "lcdp-filtres-acces__actions";
    const resultat = document.createElement("span");
    resultat.className = "lcdp-filtres-acces__resultat";
    resultat.dataset.lcdpFiltresResultat = "true";
    resultat.setAttribute("role","status");
    resultat.setAttribute("aria-live","polite");
    const effacer = document.createElement("button");
    effacer.type = "button";
    effacer.className = "lcdp-filtres-acces__effacer";
    effacer.dataset.lcdpEffacerFiltres = "true";
    effacer.textContent = "Effacer";
    effacer.addEventListener("click", () => {
      etat.filtres = {
        mois: premierMoisRendezVousPlanningMembre(),
        departement: "", parc: "", recues: true, envoyees: true
      };
      actualiserOptionsFiltresPlanningMembre();
      actualiserEtatFiltresPlanningMembre();
      rafraichirListeFiltreePlanningMembre();
    });
    pied.append(resultat,effacer);
    formulaire.appendChild(pied);
    // Commande de divulgation compacte : le filtrage reste actif même replié.
    const commandeFiltres = document.createElement("button");
    commandeFiltres.type = "button";
    commandeFiltres.className = "lcdp-filtres-acces__bascule";
    commandeFiltres.setAttribute("aria-controls", "lcdp-filtres-acces-contenu");
    commandeFiltres.setAttribute("aria-expanded", "false");
    commandeFiltres.setAttribute("aria-label", "Afficher les filtres");

    const libelleFiltres = document.createElement("span");
    libelleFiltres.textContent = "Filtres";
    const signeFiltres = document.createElement("span");
    signeFiltres.textContent = "+";
    signeFiltres.setAttribute("aria-hidden", "true");

    commandeFiltres.append(libelleFiltres, signeFiltres);
    formulaire.id = "lcdp-filtres-acces-contenu";
    formulaire.hidden = true;

    commandeFiltres.addEventListener("click", () => {
      const ouvert = commandeFiltres.getAttribute("aria-expanded") !== "true";
      commandeFiltres.setAttribute("aria-expanded", String(ouvert));
      commandeFiltres.setAttribute("aria-label", ouvert ? "Masquer les filtres" : "Afficher les filtres");
      signeFiltres.textContent = ouvert ? "−" : "+";
      formulaire.hidden = !ouvert;

    });
    tools.replaceChildren(commandeFiltres, formulaire);
    tools.hidden = false;
    etat.formulaireFiltres = formulaire;
    actualiserOptionsFiltresPlanningMembre();
    actualiserEtatFiltresPlanningMembre();
  }

  function actualiserOptionsFiltresPlanningMembre() {
    const formulaire = etat.formulaireFiltres;
    if(!formulaire) return;
    const futures = futursPourFiltresPlanningMembre();
    const mois = [...new Set(futures.map(moisReservationPlanningMembre).filter(Boolean))].sort();
    if(!etat.filtresInitialises && futures.length) {
      etat.filtres.mois = mois[0] || "";
      etat.filtresInitialises = true;
    }

    const selectMois = formulaire.querySelector('[data-lcdp-filtre="mois"]');
    const selectionMois = etat.filtres.mois;
    selectMois.replaceChildren(new Option("Tous",""));
    for(const valeur of mois) {
      const [annee,numMois] = valeur.split("-").map(Number);
      const libelle = new Intl.DateTimeFormat("fr-FR", {month:"long",year:"numeric"})
        .format(new Date(annee,numMois-1,1));
      selectMois.add(new Option(libelle.charAt(0).toUpperCase()+libelle.slice(1),valeur));
    }
    if(selectionMois && !mois.includes(selectionMois)) etat.filtres.mois = "";
    selectMois.value = etat.filtres.mois;

    const dansMois = futures.filter(r => !etat.filtres.mois ||
      moisReservationPlanningMembre(r) === etat.filtres.mois);
    const dpts = [...new Set(dansMois.map(r=>
      String(r.parc?.dptmt||r.parc?.departement||r.dptmt||"").trim()).filter(Boolean))]
      .sort((a,b)=>a.localeCompare(b,"fr",{numeric:true}));
    const selectDpt = formulaire.querySelector('[data-lcdp-filtre="departement"]');
    selectDpt.replaceChildren(new Option("Tous",""));
    dpts.forEach(value=>selectDpt.add(new Option(value,value)));
    if(etat.filtres.departement && !dpts.includes(etat.filtres.departement)) etat.filtres.departement="";
    selectDpt.value = etat.filtres.departement;

    const dansDpt = dansMois.filter(r => !etat.filtres.departement ||
      String(r.parc?.dptmt||r.parc?.departement||r.dptmt||"").trim()===etat.filtres.departement);
    const parcs = [...new Set(dansDpt.map(r=>
      String(r.parc?.nom||r.parc?.nomparc||r.nomparc||"").trim()).filter(Boolean))]
      .sort((a,b)=>a.localeCompare(b,"fr",{numeric:true}));
    const selectParc = formulaire.querySelector('[data-lcdp-filtre="parc"]');
    selectParc.replaceChildren(new Option("Tous",""));
    parcs.forEach(value=>selectParc.add(new Option(value,value)));
    if(etat.filtres.parc && !parcs.includes(etat.filtres.parc)) etat.filtres.parc="";
    selectParc.value = etat.filtres.parc;
  }

  function nombreInvitesEnvoyesPlanning(reservation) {
    if (reservationHorsAbonnementMembre(reservation)) return 0;
    const stats = reservation?.invitationStats || reservation?.invitationsStats || {};
    const n = Number(stats.in ?? stats.actifs ?? stats.invites ?? 0);
    return Number.isFinite(n) ? Math.max(0,n) : 0;
  }
  function filtresPlanningActifs() {
    const f=etat.filtres;
    return Boolean(f.mois || f.parc || f.departement || !f.recues || !f.envoyees);
  }

  function actualiserEtatFiltresPlanningMembre() {
    const formulaire=etat.formulaireFiltres;
    if(!formulaire)return;
    const inactif=etat.periodeAffichage!=="avenir";
    const conteneur=formulaire.closest("[data-lcdp-liste-card-tools]");
    if(conteneur)conteneur.hidden=inactif||etat.modeAffichage==="agenda";
    for(const select of formulaire.querySelectorAll("select[data-lcdp-filtre]")) {
      select.disabled=inactif;
      select.value=etat.filtres[select.dataset.lcdpFiltre]||"";
    }
    for(const caseACocher of formulaire.querySelectorAll("input[data-lcdp-filtre-invitation]")) {
      caseACocher.disabled=inactif;
      caseACocher.checked=Boolean(etat.filtres[caseACocher.dataset.lcdpFiltreInvitation]);
    }
    const effacer=formulaire.querySelector("[data-lcdp-effacer-filtres]");
    if(effacer)effacer.disabled=inactif || (
      etat.filtres.mois===premierMoisRendezVousPlanningMembre() &&
      !etat.filtres.parc && !etat.filtres.departement &&
      etat.filtres.recues && etat.filtres.envoyees
    );
    formulaire.setAttribute("aria-disabled",String(inactif));
  }

  function filtrerReservationsPlanningMembre(reservations) {
    if(etat.periodeAffichage!=="avenir")return reservations;
    const f=etat.filtres;
    return reservations.filter(reservation=>{
      const parc=reservation.parc||{};
      const departement=String(parc.dptmt||parc.departement||reservation.dptmt||"").trim();
      const nom=String(parc.nom||parc.nomparc||reservation.nomparc||"").trim();
      if(f.mois && moisReservationPlanningMembre(reservation)!==f.mois)return false;
      if(f.departement && departement!==f.departement)return false;
      if(f.parc && nom!==f.parc)return false;
      // Les deux cases cochées conservent la liste complète, y compris les accès seuls.
      if(f.recues && f.envoyees)return true;
      if(!f.recues && !f.envoyees)return false;
      if(f.recues)return reservationHorsAbonnementMembre(reservation);
      return reservationAvecInvitesActifsAgenda(reservation);
    });
  }

  function filtrerEtTrierReservationsAgenda(
    source,
    periode = etat.periodeAffichage
  ) {
    const reservations =
      (Array.isArray(source) ? source : [])
        .filter((reservation) =>
          reservationDansPeriodeAgenda(
            reservation,
            periode
          )
        );

    reservations.sort((a, b) => {
      const dateA = new Date(
        a?.datebookd || ""
      ).getTime();
      const dateB = new Date(
        b?.datebookd || ""
      ).getTime();

      return periode === "avenir"
        ? dateA - dateB
        : dateB - dateA;
    });

    return reservations;
  }

  function reservationDansPeriodeAgenda(
    reservation,
    periode = etat.periodeAffichage
  ) {
    const annulee =
      reservationAnnuleePlanning(
        reservation
      );
    const passee =
      reservationPasseePlanning(
        reservation
      );

    return periode === "avenir"
      ? !annulee && !passee
      : annulee || passee;
  }

  function reservationAnnuleePlanning(
    reservation
  ) {
    return (
      normaliserTexteTechnique(
        reservation?.statut || ""
      ) === "cancd"
    );
  }

  function actualiserModeWrapperPlanning() {
    if (!etat.wrapperPlanning) return;

    // Le wrapper et ses onglets restent identiques dans les trois vues.
    // Le mode agenda ne concerne que le contenu : sa classe historique masque le header.
    etat.wrapperPlanning.classList.remove("lcdp-box-liste-card--mode-agenda");
    etat.wrapperPlanning.classList.add(
      "lcdp-box-liste-card--mode-liste",
      "lcdp-mes-acces-navigation-permanente"
    );
  }

  function actualiserBoutonAffichagePlanningMembre() {
    const bouton = etat.wrapperPlanning
      ? etat.wrapperPlanning.querySelector("[data-lcdp-planning-affichage]")
      : null;

    if (!bouton) return;

    const actif = etat.modeAffichage === "agenda";
    const compte = etat.reservations.filter(reservation =>
      reservationDansPeriodeAgenda(reservation, "avenir")
    ).length;
    definirContenuBoutonVue(bouton, "Planning", compte);
    bouton.setAttribute("aria-pressed", actif ? "true" : "false");
  }

  async function chargerReservations() {
    if (!ENDPOINT_PLANNING_MEMBRE) {
      afficherErreurCalendrier("Le service planning membre n’est pas configuré.");
      return;
    }

    try {
      afficherChargementCalendrier("Chargement de votre planning...");

      const reponse = await fetch(ENDPOINT_PLANNING_MEMBRE + "/mes-reservations", {
        method: "GET",
        credentials: "include",
        cache: "no-store",
        headers: {
          "Accept": "application/json"
        }
      });

      const data = await reponse.json().catch(() => null);

      if (reponse.status === 401) {
        redirigerConnexionMembre("inactive");
        return;
      }

      if (!reponse.ok || !data || !reponseApiOk(data)) {
        throw new Error(messageErreurApi(data, "Impossible de charger votre planning."));
      }

      etat.reservations = Array.isArray(data.reservations) ? data.reservations : [];
      etat.abonnements = normaliserAbonnementsMembre(data.abonnements || data.abos || []);
      await chargerStatutsInvitationsPlanning();
      actualiserOptionsFiltresPlanningMembre();
      actualiserEtatFiltresPlanningMembre();
      etat.reservationsParDate = indexerReservationsParDate(etat.reservations);
      actualiserBoutonAffichagePlanningMembre();
      actualiserBoutonsPeriodePlanningMembre();
      ajusterMoisCourantSelonPeriode();
      afficherCalendrierMois();

      if (etat.modeAffichage === "liste") {
        afficherPlanningMembreEnListe();
      }
    } catch (error) {
      console.error("Erreur chargement planning membre :", error);
      afficherErreurCalendrier(error.message || "Erreur technique. Merci de réessayer.");
    }
  }

  async function chargerStatutsInvitationsPlanning() {
    if (!ENDPOINT_INVITER_MEMBRE || !etat.reservations.length) return;

    try {
      const reponse = await fetch(ENDPOINT_INVITER_MEMBRE + "/reservations-invitables", {
        method: "GET",
        credentials: "include",
        cache: "no-store",
        headers: {
          "Accept": "application/json"
        }
      });

      const data = await reponse.json().catch(() => null);

      if (!reponse.ok || !data || !reponseApiOk(data) || !Array.isArray(data.reservations)) {
        await chargerCompteursInvitationsParAcces();
        return;
      }

      const maxInvit = Number.parseInt(String(data.maxInvit || "0"), 10);

      if (Number.isFinite(maxInvit) && maxInvit > 0) {
        etat.maxInvitInvitation = Math.min(maxInvit, 10);
      }

      const statsParFlux = new Map();
      etat.reservationsAvecInvites.clear();

      data.reservations.forEach((reservation) => {
        const idflux = String(reservation?.idflux || "").trim();
        if (!idflux) return;
        statsParFlux.set(idflux, reservation.invitationStats || { in: 0, out: 0 });
      });

      etat.reservations.forEach((reservation) => {
        const idflux = String(reservation?.idflux || "").trim();
        if (!idflux || !statsParFlux.has(idflux)) return;

        reservation.invitationStats = statsParFlux.get(idflux);

        if (Number(reservation.invitationStats?.in || 0) > 0) {
          etat.reservationsAvecInvites.add(idflux);
        }
      });
    } catch (error) {
      console.warn("Statuts invitation indisponibles :", error);
    }
  }

  // Repli pour un abonnement payé couvrant un accès futur : la route
  // historique /reservations-invitables peut refuser la lecture avant son début.
  async function chargerCompteursInvitationsParAcces() {
    const reservations = etat.reservations.filter(reservation =>
      reservation?.idflux && reservation.invitation !== true && reservation.statut !== "cancd"
    );
    for (let debut = 0; debut < reservations.length; debut += 6) {
      await Promise.all(reservations.slice(debut, debut + 6).map(async reservation => {
        try {
          const idflux = String(reservation.idflux).trim();
          const reponse = await fetch(
            ENDPOINT_INVITER_MEMBRE + "/invites?idflux=" + encodeURIComponent(idflux), {
              method: "GET", credentials: "include", cache: "no-store",
              headers: { Accept: "application/json" }
            }
          );
          const data = await reponse.json().catch(() => null);
          if (!reponse.ok || data?.ok !== true || !Array.isArray(data.invites)) return;
          const nombre = data.invites.length;
          reservation.invitationStats = {
            ...(reservation.invitationStats || {}), in: nombre
          };
          if (nombre > 0) etat.reservationsAvecInvites.add(idflux);
          else etat.reservationsAvecInvites.delete(idflux);
        } catch (erreur) {
          console.warn("Compteur d'invités indisponible pour un accès :", erreur);
        }
      }));
    }
  }

  // Réutiliser le seul masque pleine page, déjà hors du wrapper MES ACCÈS.
  const attentesMesAcces = new Map();
  let etatAttenteMesAcces = null;
  function afficherAttenteOuvertureInvites(libelle = "Chargement des invités") {
    const attente = document.getElementById("lcdp-mes-acces-attente");
    if (!attente) return () => {};
    if (!attentesMesAcces.size) etatAttenteMesAcces = {
      active: attente.classList.contains("lcdp-attente--active"),
      libelle: attente.getAttribute("aria-label")
    };
    const id = Symbol();
    attentesMesAcces.set(id, libelle);
    attente.setAttribute("aria-label", libelle);
    attente.classList.add("lcdp-attente--active");
    return () => {
      if (!attentesMesAcces.delete(id)) return;
      if (attentesMesAcces.size) {
        attente.setAttribute("aria-label", [...attentesMesAcces.values()].at(-1));
        return;
      }
      attente.classList.toggle("lcdp-attente--active", etatAttenteMesAcces.active);
      if (etatAttenteMesAcces.libelle === null) attente.removeAttribute("aria-label");
      else attente.setAttribute("aria-label", etatAttenteMesAcces.libelle);
      etatAttenteMesAcces = null;
    };
  }

  function ajusterMoisCourantSelonPeriode() {
    const aujourdHui =
      dateAujourdhuiParis();
    const reservations =
      filtrerEtTrierReservationsAgenda(
        etat.reservations
      );
    const reservationReference =
      reservations[0] || null;
    const dateReference =
      reservationReference
        ? extraireDateFranceReservation(
            reservationReference.datebookd
          )
        : aujourdHui;

    etat.moisCourant =
      limiterMoisSelonPeriodePlanning(
        debutMois(
          dateReference || aujourdHui
        )
      );
  }

  function indexerReservationsParDate(reservations) {
    const index = new Map();

    (Array.isArray(reservations) ? reservations : []).forEach((reservation) => {
      const dateIso = extraireDateFranceReservation(reservation.datebookd);
      if (!dateIso) return;

      const plage = normaliserPlageReservation(reservation);
      if (!plage) return;

      if (!index.has(dateIso)) {
        index.set(dateIso, new Map());
      }

      const reservationsJour = index.get(dateIso);

      if (!reservationsJour.has(plage)) {
        reservationsJour.set(plage, []);
      }

      reservationsJour.get(plage).push(reservation);
    });

    return index;
  }

  function afficherCalendrierMois() {
    const calendrier = etat.calendrierMois;
    if (!calendrier || !etat.templateJour) return;

    const courant =
      limiterMoisSelonPeriodePlanning(
        etat.moisCourant ||
        debutMois(dateAujourdhuiParis())
      );
    etat.moisCourant = courant;
    const titreMois = calendrier.querySelector("[data-lcdp-calendrier-mois-current]");
    const grille = calendrier.querySelector("[data-lcdp-calendrier-mois-grid]");
    const message = calendrier.querySelector("[data-lcdp-calendrier-mois-message]");

    if (titreMois) {
      titreMois.textContent = formaterMoisAnnee(courant);
    }

    if (!grille) return;

    grille.innerHTML = "";
    grille.classList.remove("lcdp-box-calendrier-mois__grid--loading");

    const jours = construireJoursMois(courant);

    if (message) {
      message.hidden = true;
      message.textContent = "";
      delete message.dataset.lcdpMessageType;
    }

    actualiserNavigationMoisPlanning();

    const decalageDebut = obtenirDecalageLundi(jours[0].dateIso);

    for (let i = 0; i < decalageDebut; i += 1) {
      grille.appendChild(creerJourVide());
    }

    jours.forEach((jour) => {
      grille.appendChild(creerJourCalendrier(jour));
    });
  }

  function afficherChargementCalendrier() {
    const calendrier = etat.calendrierMois;
    if (!calendrier) return;

    const grille = calendrier.querySelector("[data-lcdp-calendrier-mois-grid]");
    const message = calendrier.querySelector("[data-lcdp-calendrier-mois-message]");

    if (grille) {
      grille.innerHTML = "";
      grille.classList.add("lcdp-box-calendrier-mois__grid--loading");
    }

    if (message) {
      message.hidden = true;
      message.textContent = "";
      delete message.dataset.lcdpMessageType;
    }
  }

  function afficherErreurCalendrier(messageTexte) {
    const calendrier = etat.calendrierMois;

    if (!calendrier) {
      const slot = document.getElementById("lcdp-mes-acces-slot");
      if (slot) slot.textContent = messageTexte || "Erreur technique.";
      return;
    }

    const grille = calendrier.querySelector("[data-lcdp-calendrier-mois-grid]");
    const message = calendrier.querySelector("[data-lcdp-calendrier-mois-message]");

    if (grille) {
      grille.innerHTML = "";
      grille.classList.remove("lcdp-box-calendrier-mois__grid--loading");
    }

    if (message) {
      message.hidden = false;
      message.textContent = messageTexte || "Erreur technique.";
      message.dataset.lcdpMessageType = "erreur";
    }
  }

  function creerJourVide() {
    const jour = etat.templateJour.cloneNode(true);
    jour.classList.add("lcdp-box-card-jour-in-calendrier-mois--empty");
    jour.disabled = true;
    jour.setAttribute("aria-hidden", "true");
    return jour;
  }

  function creerJourCalendrier(jourMois) {
    const jour = etat.templateJour.cloneNode(true);
    const numero = jour.querySelector("[data-lcdp-card-jour-mois-number]");
    const reservationsJour = etat.reservationsParDate.get(jourMois.dateIso) || new Map();
    const aujourdHui = dateAujourdhuiParis();
    const estPasse = jourMois.dateIso < aujourdHui;
    const estAujourdhui = jourMois.dateIso === aujourdHui;
    const estDansAbonnementAvenir = !estPasse && dateDansPeriodeAbonnementMembre(jourMois.dateIso);
    let jourReservable = false;

    if (numero) numero.textContent = String(jourMois.jour);

    jour.dataset.date = jourMois.dateIso;

    // Classes et couleurs du calendrier général PLANIFIER.
    jour.classList.add("lcdp-box-card-jour-in-calendrier-mois--planning-lecture",
      "lcdp-planifier-jour--sans-parc");
    if (estAujourdhui) jour.classList.add("lcdp-box-card-jour-in-calendrier-mois--today");
    if (estPasse) jour.classList.add("lcdp-box-card-jour-in-calendrier-mois--past");
    if (estDansAbonnementAvenir) jour.classList.add("lcdp-planifier-jour--abonnement-couvert");

    PLAGES.forEach((plage) => {
      const slot = jour.querySelector(`[data-lcdp-card-jour-mois-slot="${plage}"]`);
      if (!slot) return;

      // À l'identique de PLANIFIER, un trait n'est visible que si la plage est occupée.
      slot.className = "lcdp-box-card-jour-in-calendrier-mois__slot";
      slot.hidden = true;
      slot.replaceChildren();
      slot.removeAttribute("data-idflux");
      slot.removeAttribute("data-plage");

      const reservationsPlage =
        (reservationsJour.get(plage) || [])
          .filter((reservation) =>
            reservationDansPeriodeAgenda(
              reservation
            )
          )
          .sort((a, b) => {
            const dateA = new Date(
              a?.datebookd || ""
            ).getTime();
            const dateB = new Date(
              b?.datebookd || ""
            ).getTime();

            return etat.periodeAffichage ===
              "avenir"
              ? dateA - dateB
              : dateB - dateA;
          });
      const reservation =
        reservationsPlage[0] || null;

      if (!reservation) return;

      jourReservable = true;
      slot.hidden = false;

      const estAnnulee =
        reservationAnnuleePlanning(
          reservation
        );

      if (estAnnulee) {
        jour.classList.add(
          "lcdp-box-card-jour-in-calendrier-mois--past",
          "lcdp-box-card-jour-in-calendrier-mois--reservation-annulee"
        );
      }

      const estInvite =
        reservationHorsAbonnementMembre(
          reservation
        );
      const estInvitation =
        !estInvite &&
        reservationAvecInvitesActifsAgenda(
          reservation
        );

      // Une IG confirme un engagement personnel, elle reprend le trait rouge existant.
      const reservationsPersonnelles = reservationsPlage.some(r => !reservationHorsAbonnementMembre(r) || r.origine_ig === true);
      const invitationsRecues = reservationsPlage.some(r => reservationHorsAbonnementMembre(r) && r.origine_ig !== true);
      slot.classList.add(
        reservationsPersonnelles && invitationsRecues
          ? "lcdp-planifier-plage--acces-et-invitation"
          : invitationsRecues
            ? "lcdp-planifier-plage--invitation-recue"
            : "lcdp-planifier-plage--acces-personnel"
      );
      // Aucune étiquette de parc superposée aux traits de PLANIFIER.
      slot.dataset.idflux =
        String(reservation.idflux || "");
      slot.dataset.plage = plage;
      // Le clic sur un trait doit remonter au bouton du jour :
      // un seul comportement, afficher tous les accès de la journée.

      const nomParcComplet = nomParcReservation(reservation);
      const typeAgenda =
        typeReservationAgenda(reservation);
      const libelleStatut =
        estAnnulee
          ? typeAgenda + " annulée"
          : typeAgenda;

      slot.setAttribute(
        "aria-label",
        libelleStatut +
          " " +
          (nomParcComplet
            ? nomParcComplet + " - "
            : "") +
          libellePlage(plage) +
          " du " +
          formaterDateCourte(
            reservation.datebookd
          )
      );
      slot.setAttribute("data-lcdp-tooltip", libelleStatut +
        " " +
        (nomParcComplet
          ? nomParcComplet + " - "
          : "") +
        libellePlage(plage));
    });

    // La journée est consultable si elle contient au moins une réservation.
    // Les traits sont purement visuels : leur clic ouvre aussi toute la journée.
    jour.disabled = !jourReservable;
    if (jourReservable) {
      jour.setAttribute("aria-label", "Afficher tous les accès du " + formaterJourMoisDateIso(jourMois.dateIso));
      jour.addEventListener("click", () => {
        ouvrirReservationsJourPlanning(jourMois.dateIso).catch(error => {
          console.error("Erreur ouverture des accès du jour :", error);
          afficherAlerte("Impossible d’afficher les accès de cette journée.").catch(console.error);
        });
      });
    }

    return jour;
  }

  function gererClicSlotCalendrier(event) {
    event.preventDefault();
    event.stopPropagation();

    const slot = event.currentTarget;

    if (!slot || !slot.dataset.idflux) {
      return;
    }

    const reservation =
      trouverReservationPlanningParId(
        slot.dataset.idflux
      );

    if (!reservation) {
      afficherAlerte(
        "Réservation introuvable."
      ).catch(console.error);
      return;
    }

    ouvrirReservationPlanning(
      reservation
    ).catch(console.error);
  }

  // Consultation d'une journée DANS le wrapper membre : aucune lightbox globale.
  function fermerReservationsJourPlanning() {
    const slot = etat.slotPlanning;
    if (!slot || !slot.querySelector("[data-lcdp-planning-jour-inline]")) return;
    slot.replaceChildren(etat.calendrierMois);
    afficherCalendrierMois();
    const retour = slot.querySelector('[data-lcdp-card-jour-mois][data-date="' +
      (etat.jourConsultationPlanning || "") + '"]');
    etat.jourConsultationPlanning = null;
    if (retour) retour.focus({preventScroll:true});
  }

  async function ouvrirReservationsJourPlanning(dateIso) {
    const slot = etat.slotPlanning;
    if (!slot || !etat.templateReservation || etat.modeAffichage !== "agenda") return;
    const reservations = (etat.reservations || [])
      .filter(reservation =>
        extraireDateFranceReservation(reservation.datebookd) === dateIso &&
        reservationDansPeriodeAgenda(reservation)
      )
      .sort((a,b) => {
        const dateA = new Date(a.datebookd || "").getTime();
        const dateB = new Date(b.datebookd || "").getTime();
        if (dateA !== dateB) return dateA - dateB;
        return PLAGES.indexOf(normaliserPlageReservation(a)) -
          PLAGES.indexOf(normaliserPlageReservation(b));
      });
    if (!reservations.length) return;

    const page = document.createElement("section");
    page.className = "lcdp-acces-jour-inline";
    page.dataset.lcdpPlanningJourInline = "true";
    const entete = document.createElement("header");
    entete.className = "lcdp-acces-jour-entete";
    const titre = document.createElement("h2");
    titre.textContent = "Accès du " + formaterJourMoisDateIso(dateIso);
    const fermer = document.createElement("button");
    fermer.type = "button";
    fermer.className = "lcdp-acces-jour-fermer";
    fermer.textContent = "Retour au planning";
    fermer.addEventListener("click", fermerReservationsJourPlanning);
    entete.append(titre,fermer);
    page.appendChild(entete);

    // Le workflow existant est conservé pour les actions Accès/Inviter/Annuler.
    // En mode inline, il n'est ni modal ni en superposition.
    const fragment = await chargerFragmentObjet("/HTMLBASE/04-workflow-reservation.html");
    const workflow = fragment.querySelector("[data-lcdp-box-workflow-reservation]");
    const contenu = fragment.querySelector("[data-lcdp-workflow-reservation-content]");
    if (!workflow || !contenu) throw new Error("Gabarit workflow réservation introuvable.");
    workflow.removeAttribute("role");
    workflow.removeAttribute("aria-modal");
    workflow.classList.add("lcdp-box-workflow-reservation--mes-acces",
      "lcdp-acces-jour-workflow-inline");
    const vues = document.createElement("div");
    vues.className = "lcdp-acces-reservation-vues";
    vues.dataset.lcdpPlanningReservationVues = "true";
    const vue = document.createElement("div");
    vue.className = "lcdp-acces-reservation-vue lcdp-acces-reservation-vue--active";
    vue.dataset.lcdpPlanningVue = "reservation";

    const galerie = etat.templateListeParcsDiaporama
      ? etat.templateListeParcsDiaporama.cloneNode(true)
      : document.createElement("div");
    const liste = galerie.querySelector?.("[data-lcdp-liste-card-diaporama-list]") || galerie;
    liste.classList.add("lcdp-acces-jour-liste");
    for (const reservation of reservations) {
      const carteReservation = creerCardReservation(reservation,{contexte:"liste"});
      carteReservation.classList.add("lcdp-box-card-reservation-membre--liste");
      liste.appendChild(creerCardAccesPlanifie(carteReservation,reservation));
    }
    vue.appendChild(galerie);
    vues.appendChild(vue);
    contenu.appendChild(vues);
    workflow._lcdpFermerReservationPlanning = fermerReservationsJourPlanning;
    page.appendChild(workflow);

    etat.jourConsultationPlanning = dateIso;
    slot.replaceChildren(page);
    page.tabIndex=-1;page.focus({preventScroll:true});
  }

  // Une seule surface de wrapper pour toutes les boxes : les vues
  // secondaires s'empilent au niveau du main, jamais dans la liste MES ACCÈS.
  // Aucun conteneur ne devient un second élément défilant.
  function ouvrirVueSecondairePlanning() {
    const main = document.querySelector("body.lcdp-mes-acces-page > .lcdp-app-wrapper > .lcdp-site-main");
    if (!main || !etat.slotPlanning?.isConnected) return null;
    const contenuInitial = main.querySelector(":scope > .lcdp-page-section");
    const precedentesVues = Array.from(
      main.querySelectorAll(":scope > [data-lcdp-mes-acces-vue-secondaire]")
    ).map(element => ({ element, hidden: element.hidden, inert: element.inert }));
    const etatInitial = {
      hidden: contenuInitial?.hidden === true,
      inert: contenuInitial?.inert === true,
      scroll: main.scrollTop,
      commandesInertes: etat.commandeBar?.inert === true
    };
    const focusInitial = document.activeElement;
    precedentesVues.forEach(({ element }) => { element.hidden = true; element.inert = true; });
    if (contenuInitial) {
      contenuInitial.hidden = true;
      contenuInitial.inert = true;
    }
    const conteneur = document.createElement("section");
    conteneur.className = "lcdp-mes-acces-vue-secondaire";
    conteneur.dataset.lcdpPlanningVueSecondaire = "true";
    // Évite d'afficher une box vide pendant le chargement de son fragment.
    // Le spinner disparaît dès qu'un véritable composant est monté.
    const arreterAttente = afficherAttenteOuvertureInvites("Chargement");
    const surveillerContenu = new MutationObserver(() => {
      if (conteneur.childElementCount) {
        surveillerContenu.disconnect();
        arreterAttente();
      }
    });
    surveillerContenu.observe(conteneur, { childList: true });
    main.appendChild(conteneur);
    if (etat.wrapperPlanning) etat.wrapperPlanning.dataset.lcdpVueSecondaireActive = "true";
    if (etat.commandeBar) etat.commandeBar.inert = true;
    main.scrollTop = 0;
    let fermee = false;
    return {
      conteneur,
      fermer() {
        if (fermee) return;
        fermee = true;
        surveillerContenu.disconnect();
        arreterAttente();
        conteneur.remove();
        precedentesVues.forEach(({element, hidden, inert}) => {
          if (element.isConnected) {
            element.hidden = hidden;
            element.inert = inert;
          }
        });
        const autresVues = main.querySelector(":scope > [data-lcdp-mes-acces-vue-secondaire]");
        if (!autresVues) {
          if (contenuInitial) {
            contenuInitial.hidden = etatInitial.hidden;
            contenuInitial.inert = etatInitial.inert;
          }
          etat.wrapperPlanning?.removeAttribute("data-lcdp-vue-secondaire-active");
          if (etat.commandeBar) etat.commandeBar.inert = etatInitial.commandesInertes;
        }
        main.scrollTop = etatInitial.scroll;
        if (focusInitial?.isConnected && !focusInitial.closest("[hidden]") &&
            !focusInitial.closest("[inert]") && typeof focusInitial.focus === "function") {
          focusInitial.focus({ preventScroll: true });
        }
      }
    };
  }

  function preparerDialogueDansWrapper(element) {
    if (!element) return;
    element.removeAttribute("aria-modal");
    element.setAttribute("role", "region");
  }

  // Échap et fermeture agissent uniquement sur la dernière vue ouverte.
  function vueSecondaireAuPremierPlan(conteneur) {
    if (!conteneur?.isConnected) return false;
    const main = document.querySelector("body.lcdp-mes-acces-page > .lcdp-app-wrapper > .lcdp-site-main");
    const vues = main?.querySelectorAll(":scope > [data-lcdp-mes-acces-vue-secondaire]");
    return !!vues?.length && vues[vues.length - 1] === conteneur;
  }

  async function ouvrirReservationPlanning(reservation) {
    const surface = ouvrirVueSecondairePlanning();
    if (!surface || !etat.templateReservation) return;
    const slot = surface.conteneur;

    try {
      const fragmentWorkflow = await chargerFragmentObjet("/HTMLBASE/04-workflow-reservation.html");
      slot.appendChild(fragmentWorkflow);
      const workflow = slot.querySelector("[data-lcdp-box-workflow-reservation]");
      const contenu = slot.querySelector("[data-lcdp-workflow-reservation-content]");
      if (!workflow || !contenu) throw new Error("Structure workflow réservation incomplète.");

      preparerDialogueDansWrapper(workflow);
      workflow.classList.add(
        "lcdp-box-workflow-reservation--mes-acces",
        "lcdp-box-workflow-reservation--detail-acces",
        "lcdp-acces-jour-workflow-inline"
      );

      const boutonRetour = document.createElement("button");
      boutonRetour.type = "button";
      boutonRetour.className = "lcdp-mes-acces-vue-retour";
      boutonRetour.textContent = "Retour à mes accès";
      slot.insertBefore(boutonRetour, workflow);

      const vues = document.createElement("div");
      vues.className = "lcdp-acces-reservation-vues";
      vues.dataset.lcdpPlanningReservationVues = "true";

      const vueReservation = document.createElement("div");
      vueReservation.className = "lcdp-acces-reservation-vue lcdp-acces-reservation-vue--active";
      vueReservation.dataset.lcdpPlanningVue = "reservation";
      vueReservation.appendChild(creerCardReservation(reservation, {contexte:"detail"}));
      vues.appendChild(vueReservation);
      contenu.appendChild(vues);

      function fermer() {
        document.removeEventListener("keydown", gererEchapReservation);
        surface.fermer();
      }
      function gererEchapReservation(event) {
        if (event.key !== "Escape" || !vueSecondaireAuPremierPlan(slot)) return;
        event.preventDefault();
        if (workflow.classList.contains("lcdp-box-workflow-reservation--acces-parc-ouvert")) {
          fermerAccesParcDansReservation(workflow);
        } else {
          fermer();
        }
      }
      workflow._lcdpFermerReservationPlanning = fermer;
      boutonRetour.addEventListener("click", fermer);
      document.addEventListener("keydown", gererEchapReservation);
      workflow.tabIndex=-1;workflow.focus({preventScroll:true});
    } catch (error) {
      surface.fermer();
      throw error;
    }
  }

  function creerCardReservation(
    reservation,
    options = {}
  ) {
    const card =
      etat.templateReservation.cloneNode(true);

    const estPasse = reservationPasseePlanning(reservation);
    const delaiActionDepasse = reservationDelaiActionDepasse(reservation);

    const parc = reservation.parc || {};
    const nomParc = parc.nom || parc.nomparc || reservation.nomparc || "Parc";
    const departement = parc.dptmt || parc.departement || reservation.dptmt || "";
    const idParc = parc.idparc || reservation.idparc || "";
    const idFlux = reservation.idflux || "";
    const cheminImageCard = construireCheminImageParcParDefaut(nomParc, departement);

    const media = card.querySelector("[data-lcdp-card-reservation-media]");
    const image = card.querySelector("[data-lcdp-card-reservation-image]");
    const invitation = card.querySelector("[data-lcdp-card-reservation-invitation]");
    const badgeInvitation = card.querySelector("[data-lcdp-card-reservation-invitation-badge]");
    const date = card.querySelector("[data-lcdp-card-reservation-date]");
    const heure = card.querySelector("[data-lcdp-card-reservation-heure]");
    const parcElement = card.querySelector("[data-lcdp-card-reservation-parc]");
    const departementElement = card.querySelector("[data-lcdp-card-reservation-departement]");
    const boutonAdresse = card.querySelector("[data-action='adresse']");
    const boutonInvitation =
      card.querySelector(
        "[data-action='invitation']"
      );
    const boutonAnnuler =
      card.querySelector(
        "[data-action='annuler']"
      );
    const boutonFermer =
      card.querySelector(
        "[data-action='fermer']"
      );

    card.dataset.idflux = idFlux;

    const estAnnulee =
      reservationAnnuleePlanning(
        reservation
      );

    if (estPasse || estAnnulee) {
      card.classList.add(
        "lcdp-box-card-reservation-membre--passe"
      );
    }

    if (estAnnulee) {
      card.classList.add(
        "lcdp-box-card-reservation-membre--annulee"
      );
    }

    if (
      options.prochaine === true &&
      !estPasse &&
      !estAnnulee
    ) {
      card.classList.add(
        "lcdp-box-card-reservation-membre--prochaine"
      );
      card.dataset.lcdpProchaineReservation =
        "true";
    }

    if (boutonFermer) {
      const afficherFermer =
        options.contexte === "detail";

      boutonFermer.hidden =
        !afficherFermer;
      boutonFermer.setAttribute(
        "aria-hidden",
        afficherFermer
          ? "false"
          : "true"
      );
    }

    const estReservationHorsAbonnement = reservationHorsAbonnementMembre(reservation);

    if (estReservationHorsAbonnement) {
      card.classList.add("lcdp-box-card-reservation-membre--invitation");
    }

    if (image && media) {
      const srcImage = construireUrlImageParc(cheminImageCard);

      if (srcImage) {
        image.src = srcImage;
        image.alt = "Parc de " + nomParc;
        image.addEventListener("error", () => {
          const secours = construireUrlObjet("/IMAG/PARC/cardlogo.webp");
          if (image.src !== secours) image.src = secours;
        }, { once: true });
        media.hidden = false;
        card.classList.add("lcdp-box-card-reservation-membre--avec-image");
      } else {
        image.removeAttribute("src");
        image.alt = "";
        media.hidden = true;
      }
    }

    if (invitation) {
      const neutralise = !estPasse && !estAnnulee && reservation.droitExercable === false;
      const estIg = reservation.origine_ig === true;
      invitation.textContent = estAnnulee ? "Annulée" : neutralise ? "Accès non exerçable" : estIg ? "Inscription garantie (IG)" : "";
      invitation.hidden = !estAnnulee && !neutralise && !estIg;
    }

    if (date) date.textContent = formaterDateCourte(reservation.datebookd);
    if (heure) {
      heure.textContent = formaterPlageAccesReservation(reservation);
      actualiserHoraireEffectifReservation(reservation, horaire => {
        heure.textContent = horaire;
      });
    }
    if (parcElement) parcElement.textContent = "Parc de " + nomParc;

    if (departementElement) {
      departementElement.textContent = departement ? "(" + departement + ")" : "";
      departementElement.hidden = !departement;
    }

    if (boutonAdresse) {
      boutonAdresse.textContent = "Accès";
      boutonAdresse.classList.add("lcdp-box-card-reservation-membre__micro-action--acces");
      boutonAdresse.dataset.idparc = idParc;
      boutonAdresse.dataset.id = idFlux;
    }

    if (boutonInvitation) {
      boutonInvitation.dataset.id = idFlux;
      boutonInvitation.hidden =
        estAnnulee;
      boutonInvitation.classList.remove(
        "lcdp-box-card-reservation-membre__micro-action--delai-depasse",
        "lcdp-box-card-reservation-membre__micro-action--invit-recu"
      );

      if (estReservationHorsAbonnement) {
        boutonInvitation.textContent = "Invités";
        boutonInvitation.classList.add("lcdp-box-card-reservation-membre__micro-action--invit-recu");
        boutonInvitation.setAttribute("aria-disabled", "false");
        boutonInvitation.removeAttribute("disabled");
        boutonInvitation.disabled = false;
        boutonInvitation.classList.add("lcdp-button--consultable");
        boutonInvitation.setAttribute("data-lcdp-tooltip", "Consulter les invités");
        if (options.contexte !== "liste") boutonInvitation.addEventListener("click", (event) => {
          event.preventDefault();
          event.stopPropagation();
          ouvrirListeInvitesPourInvite(idFlux, boutonInvitation).catch(error =>
            afficherErreurCalendrier(error?.message || "Liste des invités indisponible.")
          );
        });
      } else {
        boutonInvitation.textContent = "Invités";
        boutonInvitation.setAttribute("aria-disabled", "false");
        boutonInvitation.removeAttribute("data-lcdp-tooltip");
      }
    }

    if (badgeInvitation) {
      // La pastille du gabarit existant identifie l origine IG, sans nouveau CSS.
      const estIg = reservation.origine_ig === true;
      badgeInvitation.textContent = estIg ? "IG" : "";
      badgeInvitation.hidden = !estIg;
      badgeInvitation.setAttribute("data-lcdp-tooltip", estIg ? "Inscription garantie" : "");
      badgeInvitation.setAttribute("aria-hidden", estIg ? "false" : "true");
    }

    if (boutonAnnuler) {
      boutonAnnuler.dataset.id = idFlux;
      boutonAnnuler.hidden =
        estAnnulee;
      boutonAnnuler.textContent =
        estReservationHorsAbonnement
          ? "Annuler l’invite"
          : "Annuler la réservation";
      boutonAnnuler.hidden = estAnnulee;
      const annulationInterdite = annulationAccesImpossibleParis(reservation);
      boutonAnnuler.classList.toggle("lcdp-box-card-reservation-membre__micro-action--delai-depasse", annulationInterdite);
      boutonAnnuler.setAttribute("aria-disabled", annulationInterdite ? "true" : "false");

      if (annulationInterdite) {
        boutonAnnuler.setAttribute("data-lcdp-tooltip", "Annulation impossible après 14h");
      } else {
        boutonAnnuler.removeAttribute("data-lcdp-tooltip");
      }
    }

    return card;
  }

  function creerLigneInvitation(reservation, estReservationHorsAbonnement) {
    if (estReservationHorsAbonnement !== true) return "";

    const parrain = reservation.parrain || null;

    if (!parrain) return "Invitation";

    const nom = parrain.nommembre || parrain.nom || "";
    const prenom = parrain.prenommembre || parrain.prenom || "";

    const identite = [nom, prenom]
      .map((value) => String(value || "").trim())
      .filter(Boolean)
      .join(" ");

    return identite ? "Invitation (" + identite + ")" : "Invitation";
  }

  async function gererClicDocument(event) {
    const boutonRetourAcces = event.target.closest("[data-lcdp-card-acces-parc-retour]");
    const boutonFermerReservation = event.target.closest("[data-action='fermer']");
    const boutonAdresse = event.target.closest("[data-action='adresse']");
    const boutonInvitation = event.target.closest("[data-action='invitation']");
    const boutonDuoActif = event.target.closest("[data-action='duoactif']");
    const boutonAnnuler = event.target.closest("[data-action='annuler']");

    if (boutonRetourAcces) {
      event.preventDefault();
      event.stopPropagation();
      const workflow = boutonRetourAcces.closest("[data-lcdp-box-workflow-reservation]");
      fermerAccesParcDansReservation(workflow);
      return;
    }

    if (boutonFermerReservation) {
      event.preventDefault();
      event.stopPropagation();
      const workflow = boutonFermerReservation.closest("[data-lcdp-box-workflow-reservation]");

      if (workflow && typeof workflow._lcdpFermerReservationPlanning === "function") {
        workflow._lcdpFermerReservationPlanning();
        return;
      }

      return;
    }

    if (boutonAdresse) {
      event.preventDefault();
      event.stopPropagation();
      const cardReservation = boutonAdresse.closest("[data-lcdp-box-card-reservation-membre]");
      const carteVerso = boutonAdresse.closest(".lcdp-card-acces-planifie");
      const idflux = String(boutonAdresse.dataset.id || cardReservation?.dataset.idflux ||
        carteVerso?.dataset.idflux || "").trim();
      if (carteVerso) {
        if (informationEntreeEnCours) return;
        informationEntreeEnCours = true;
        try {
          await ouvrirInformationEntreeParcMesAcces(idflux, boutonAdresse);
        } finally {
          informationEntreeEnCours = false;
        }
      } else {
        await ouvrirAccesParcReservation(idflux, boutonAdresse);
      }
      return;
    }

    if (boutonDuoActif) {
      event.preventDefault();
      event.stopPropagation();
      const idflux = String(boutonDuoActif.dataset.id || boutonDuoActif.closest(".lcdp-card-acces-planifie")?.dataset.idflux || "").trim();
      const reservation = trouverReservationPlanningParId(idflux);
      if (!reservation || reservationHorsAbonnementMembre(reservation)) return;
      if (ouvertureDuoActifEnCours) return;
      ouvertureDuoActifEnCours = true;
      try {
        await ouvrirDuoActifPourAcces(idflux, boutonDuoActif);
      } catch (erreur) {
        await afficherDialogueReferenceMesAcces(erreur?.message || "Service D-ACTIF indisponible.", {
          erreur:true, declencheur:boutonDuoActif
        });
      } finally {
        ouvertureDuoActifEnCours = false;
      }
      return;
    }

    if (boutonInvitation) {
      const cardReservation = boutonInvitation.closest("[data-lcdp-box-card-reservation-membre]");
      const idflux = String(boutonInvitation.dataset.id || cardReservation?.dataset.idflux || "").trim();
      const reservation = trouverReservationPlanningParId(idflux);

      if (reservationHorsAbonnementMembre(reservation)) {
        event.preventDefault();
        event.stopPropagation();
        await ouvrirListeInvitesPourInvite(idflux,boutonInvitation);
        return;
      }

      await ouvrirPageInvitation(idflux, boutonInvitation);
      return;
    }

    if (boutonAnnuler) {
      await traiterAnnulationReservation(boutonAnnuler);
    }
  }


  // MES ACCÈS : reprendre le bloc Accès Ma Clé de la fiche publique,
  // avec l'image Entrée 1, sans répéter les intitulés dans le corps.
  async function chargerTexteEntreeFicheParcMesAcces(idparc, parc, reservation) {
    // Le texte éditorial est prioritaire. La réservation transmet également
    // entreeparc, qui reste disponible lorsque le contenu éditorial est vide.
    const local = [
      parc?.accesfiche?.entree,
      reservation?.accesfiche?.entree,
      parc?.accesdetail?.entree?.texte,
      reservation?.accesdetail?.entree?.texte,
      parc?.entreeparc,
      reservation?.entreeparc
    ].find(value => typeof value === "string" && value.trim());

    if (!idparc || !ENDPOINT_PARC_ADMIN_PUBLIC) {
      if (local) return local.trim();
      throw new Error("Service d'accès au parc indisponible.");
    }

    try {
      const reponse = await fetch(
        ENDPOINT_PARC_ADMIN_PUBLIC + "/photoeditorial-public?idparc=" + encodeURIComponent(idparc),
        {
          method: "GET",
          credentials: "omit",
          cache: "no-store",
          headers: { Accept: "application/json" }
        }
      );
      if (!reponse.ok) throw new Error("Lecture des informations d'entrée impossible.");
      const donnees = await reponse.json();
      if (donnees?.success !== true) throw new Error("Lecture des informations d'entrée non confirmée.");
      const entreePublique = donnees?.accesfiche?.entree;
      if (typeof entreePublique === "string" && entreePublique.trim()) {
        return entreePublique.trim();
      }
      // Une rubrique éditoriale vide n'est pas une panne du service.
      return local ? local.trim() : "";
    } catch (error) {
      if (local) return local.trim();
      throw error;
    }
  }

  // Le dialogue de référence est monté hors de la vue secondaire :
  // le cartouche, les filtres et la position de défilement restent en place.
  async function afficherDialogueReferenceMesAcces(message, options = {}) {
    const erreur = options.erreur === true;
    const ancienFocus = options.declencheur || document.activeElement;
    const slot = document.getElementById("lcdp-lightbox-slot");
    const wrapper = slot?.closest(".lcdp-app-wrapper");
    if (!slot || !wrapper || slot.parentElement !== wrapper) throw Error("Wrapper de dialogue indisponible.");
    if (slot.childElementCount) return false;
    const fragment = await chargerFragmentObjet(erreur
      ? "/HTMLBASE/02-dialogue-reference-erreur.html"
      : "/HTMLBASE/02-dialogue-reference-information.html");
    const dialogue = fragment.querySelector(erreur
      ? '[data-lcdp-dialogue-reference="erreur"]'
      : '[data-lcdp-dialogue-reference="information"]');
    const titre = dialogue?.querySelector("[data-lcdp-dialogue-titre]");
    const texte = dialogue?.querySelector("[data-lcdp-dialogue-message]");
    const bouton = dialogue?.querySelector(erreur
      ? '[data-lcdp-dialogue-action="fermer"]'
      : '[data-lcdp-dialogue-action="compris"]');
    if (!dialogue || !titre || !texte || !bouton) throw Error("Dialogue de référence incomplet.");

    titre.textContent = options.titre || (erreur ? "Erreur" : "Information");
    if (typeof options.remplirContenu === "function") {
      const contenu = document.createElement("div");
      contenu.id = texte.id;
      contenu.className = texte.className;
      options.remplirContenu(contenu);
      texte.replaceWith(contenu);
    } else {
      texte.textContent = String(message || "");
    }
    bouton.textContent = "Fermer";
    // Mode conteneur du dialogue officiel : position absolue, bornée au wrapper.
    // Ne jamais monter ce dialogue dans body ni neutraliser le wrapper lui-même.
    if (slot.childElementCount) return false;
    dialogue.dataset.lcdpDialogueContext = "conteneur";
    const etats = Array.from(wrapper.children).filter(element => element !== slot)
      .map(element => ({element, inert:element.inert}));
    slot.appendChild(dialogue);
    etats.forEach(({element}) => { element.inert = true; });
    return await new Promise(resolve => {
      let resolu = false;
      function fermer() {
        if (resolu) return;
        resolu = true;
        document.removeEventListener("keydown", clavier, true);
        dialogue.remove();
        etats.forEach(({element, inert}) => { element.inert = inert; });
        if (ancienFocus?.isConnected && !ancienFocus.closest("[hidden],[inert]") &&
            typeof ancienFocus.focus === "function") {
          ancienFocus.focus({preventScroll:true});
        }
        resolve(true);
      }
      function clavier(event) {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopImmediatePropagation();
          fermer();
        } else if (event.key === "Tab") {
          // Ce dialogue ne comporte qu'une action interactive visible : Fermer.
          event.preventDefault();
          event.stopImmediatePropagation();
          bouton.focus({preventScroll:true});
        }
      }
      bouton.addEventListener("click", fermer, {once:true});
      dialogue.addEventListener("click", event => {
        if (event.target === dialogue) fermer();
      });
      document.addEventListener("keydown", clavier, true);
      titre.tabIndex = -1;
      titre.focus({preventScroll:true});
    });
  }

  async function ouvrirInformationEntreeParcMesAcces(idflux, declencheur) {
    const afficherErreurEntree = message => afficherDialogueReferenceMesAcces(message, { erreur:true, declencheur });
    const reservation = trouverReservationPlanningParId(idflux);
    if (!reservation) {
      await afficherErreurEntree("Réservation introuvable.");
      return;
    }
    const parc = reservation.parc || {};
    const idReservationParc = String(reservation.idparc || "").trim();
    const idParcJoint = String(parc.idparc || "").trim();
    if (idReservationParc && idParcJoint && idReservationParc !== idParcJoint) {
      await afficherErreurEntree("Les informations d'accès ne correspondent pas au parc réservé.");
      return;
    }

    const nom = String(parc.nom || parc.nomparc || reservation.nomparc || "").trim();
    const departement = normaliserDepartementCheminImageParc(
      parc.dptmt || parc.departement || reservation.dptmt || ""
    );

    let texteEntree;
    try {
      texteEntree = await chargerTexteEntreeFicheParcMesAcces(
        idReservationParc || idParcJoint, parc, reservation
      );
    } catch (error) {
      console.error("[LCDP MES ACCÈS] lecture Entrée du parc :", error);
      await afficherErreurEntree("Impossible de charger les informations d'accès de ce parc. Veuillez réessayer.");
      return;
    }

    // Pour le dossier image, respecter exactement le nom de Parc Admin.
    const nomDossier = nom.replace(/\s+/g, "_");
    const urlImage = departement && nomDossier
      ? construireUrlObjet("/IMAG/ACCESPARC/" + encodeURIComponent(departement) +
        "/" + encodeURIComponent(nomDossier) + "/entree1.webp")
      : "";
    const nomTitre = nom
      ? nom + (departement && !nom.endsWith("(" + departement + ")")
        ? " (" + departement + ")" : "")
      : "";

    await afficherDialogueReferenceMesAcces("", {
      declencheur,
      titre: nomTitre ? "Accès au parc de " + nomTitre : "Accès au parc",
      remplirContenu(zone) {
        zone.classList.add("lcdp-mes-acces-entree");

        // Même bloc que la fiche parc : trois lignes, sans ligne blanche.
        const lignes = [
          texteEntree,
          "L’accès détaillé au parc est communiqué avec votre CLÉ.",
          "Votre contact La Clé du Parc dans l'application : @camille."
        ].filter(ligne => typeof ligne === "string" && ligne.trim());
        const description = document.createElement("p");
        description.className = "lcdp-mes-acces-entree__texte";
        lignes.forEach((ligne, index) => {
          if (index) description.appendChild(document.createElement("br"));
          description.appendChild(document.createTextNode(ligne));
        });
        zone.appendChild(description);

        if (!urlImage) return;
        const figure = document.createElement("figure");
        figure.className = "lcdp-mes-acces-entree__photo-bloc";
        const image = document.createElement("img");
        image.className = "lcdp-mes-acces-entree__photo";
        image.alt = "Entrée 1 du parc de " + (nom || "votre réservation");
        image.loading = "lazy";
        image.decoding = "async";
        image.addEventListener("error", () => figure.remove(), { once: true });
        image.src = urlImage;
        figure.appendChild(image);
        zone.appendChild(figure);
      }
    });
  }

  async function ouvrirAccesParcReservation(idflux, declencheur) {
    const idReservation = String(idflux || "").trim();

    if (!idReservation) {
      await afficherAlerte("Réservation manquante.");
      return;
    }

    const reservation = etat.reservations.find((item) => String(item.idflux || "") === idReservation);

    if (!reservation) {
      await afficherAlerte("Réservation introuvable.");
      return;
    }

    const workflow = declencheur
      ? declencheur.closest("[data-lcdp-box-workflow-reservation]")
      : etat.slotPlanning?.querySelector("[data-lcdp-box-workflow-reservation]");

    if (!workflow) return;

    const vues = workflow.querySelector("[data-lcdp-acces-reservation-vues]");
    const vueReservation = workflow.querySelector('[data-lcdp-mes-acces-vue="reservation"]');

    if (!vues || !vueReservation) return;

    let vueAcces = workflow.querySelector('[data-lcdp-mes-acces-vue="acces"]');
    let boxAcces = vueAcces ? vueAcces.querySelector("[data-lcdp-box-card-acces-parc]") : null;

    if (!vueAcces || !boxAcces) {
      vueAcces = document.createElement("div");
      vueAcces.className = "lcdp-acces-reservation-vue";
      vueAcces.dataset.lcdpPlanningVue = "acces";
      vueAcces.hidden = true;

      const fragmentAcces = await chargerFragmentObjet("/HTMLBASE/04-card-acces-parc.html");
      vueAcces.appendChild(fragmentAcces);
      vues.appendChild(vueAcces);

      boxAcces = vueAcces.querySelector("[data-lcdp-box-card-acces-parc]");

      if (!boxAcces) {
        throw new Error("Structure accès parc introuvable.");
      }

      preparerBoxAccesParcInline(boxAcces, workflow);
    }

    await remplirBoxAccesParc(boxAcces, reservation);

    workflow.dataset.lcdpAccesDeclencheurId = declencheur && declencheur.id ? declencheur.id : "";
    workflow._lcdpDernierDeclencheurAcces = declencheur || null;

    vueReservation.hidden = true;
    vueReservation.classList.remove("lcdp-acces-reservation-vue--active");

    vueAcces.hidden = false;
    vueAcces.classList.add("lcdp-acces-reservation-vue--active");
    workflow.classList.add("lcdp-box-workflow-reservation--acces-parc-ouvert");

    const retour = boxAcces.querySelector("[data-lcdp-card-acces-parc-retour]");
    const titre = boxAcces.querySelector("[data-lcdp-card-acces-parc-title]");

    const titreFocus=titre||boxAcces;titreFocus.tabIndex=-1;titreFocus.focus({preventScroll:true});
  }

  function preparerBoxAccesParcInline(boxAcces, workflow) {
    boxAcces.classList.add("lcdp-box-card-acces-parc--inline");
    boxAcces.removeAttribute("aria-modal");
    boxAcces.setAttribute("role", "region");

    let boutonRetour = boxAcces.querySelector("[data-lcdp-card-acces-parc-retour]");
    const header = boxAcces.querySelector(".lcdp-box-card-acces-parc__header");
    const titre = boxAcces.querySelector("[data-lcdp-card-acces-parc-title]");

    if (!boutonRetour) {
      boutonRetour = boxAcces.querySelector("[data-lcdp-card-acces-parc-close]");

      if (boutonRetour) {
        boutonRetour.removeAttribute("data-lcdp-card-acces-parc-close");
        boutonRetour.setAttribute("data-lcdp-card-acces-parc-retour", "");
        boutonRetour.setAttribute("aria-label", "Retour à la réservation");
        boutonRetour.textContent = "← Retour";
      }
    }

    if (boutonRetour) {
      boutonRetour.classList.add("lcdp-box-card-acces-parc__close--retour");
      boutonRetour.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        fermerAccesParcDansReservation(workflow);
      });

      if (header) {
        let ligneRetour = boxAcces.querySelector(".lcdp-box-card-acces-parc__retour-row");

        if (!ligneRetour) {
          ligneRetour = document.createElement("div");
          ligneRetour.className = "lcdp-box-card-acces-parc__retour-row";
          header.insertAdjacentElement("beforebegin", ligneRetour);
        }

        if (boutonRetour.parentNode !== ligneRetour) {
          ligneRetour.appendChild(boutonRetour);
        }
      }
    }

    if (titre) {
      titre.tabIndex = -1;
    }
  }

  function fermerAccesParcDansReservation(workflow) {
    const racine = workflow || etat.slotPlanning?.querySelector("[data-lcdp-box-workflow-reservation]");
    if (!racine) return;

    const vueReservation = racine.querySelector('[data-lcdp-mes-acces-vue="reservation"]');
    const vueAcces = racine.querySelector('[data-lcdp-mes-acces-vue="acces"]');

    if (vueAcces) {
      vueAcces.hidden = true;
      vueAcces.classList.remove("lcdp-acces-reservation-vue--active");
    }

    if (vueReservation) {
      vueReservation.hidden = false;
      vueReservation.classList.add("lcdp-acces-reservation-vue--active");
    }

    racine.classList.remove("lcdp-box-workflow-reservation--acces-parc-ouvert");

    const declencheur = racine._lcdpDernierDeclencheurAcces;
    if (declencheur && typeof declencheur.focus === "function") {
      declencheur.focus({ preventScroll: true });
    }
  }

  async function remplirBoxAccesParc(boxAcces, reservation) {
    const parc = reservation.parc || {};
    const nomParc = parc.nom || parc.nomparc || reservation.nomparc || "Parc";
    const departement = parc.dptmt || parc.departement || reservation.dptmt || "";

    const titre = boxAcces.querySelector("[data-lcdp-card-acces-parc-title]");
    const slotMap = boxAcces.querySelector("[data-lcdp-card-acces-parc-map-slot]");
    const zoneAdresse = boxAcces.querySelector("[data-lcdp-card-acces-parc-adresse]");
    const zoneEntree = boxAcces.querySelector("[data-lcdp-card-acces-parc-entree]");
    const slotGalerie = boxAcces.querySelector("[data-lcdp-card-acces-parc-galerie-slot]");

    if (titre) titre.textContent = "Accès au parc de " + nomParc;

    if (slotMap) {
      await remplirMapParc(slotMap, parc);
    }

    if (zoneAdresse) {
      remplirAdresseParc(zoneAdresse, parc);
    }

    if (zoneEntree) {
      zoneEntree.textContent = String(parc.entreeparc || reservation.entreeparc || "Entrée du parc à renseigner.").trim();
    }

    if (slotGalerie) {
      await remplirGalerieEntreeParc(slotGalerie, {
        nomParc,
        departement
      });
    }
  }

  async function remplirMapParc(slotMap, parc) {
    slotMap.innerHTML = "";

    const fragmentMap = await chargerFragmentObjet("/HTMLBASE/04-card-map-parc.html");
    slotMap.appendChild(fragmentMap);

    const coords = slotMap.querySelector("[data-lcdp-card-map-parc-coords]");
    const lat = nettoyerCoordonneeParc(parc.latparc);
    const lng = nettoyerCoordonneeParc(parc.lngparc);

    if (coords) {
      coords.textContent = lat && lng
        ? "Lat. " + lat + " · Lng. " + lng
        : "Coordonnées à renseigner.";
    }
  }

  function remplirAdresseParc(zoneAdresse, parc) {
    zoneAdresse.innerHTML = "";

    const lignes = [parc.adresse1, parc.adresse2, parc.adresse3]
      .map((ligne) => String(ligne || "").trim())
      .filter(Boolean);

    if (!lignes.length) {
      const ligneVide = document.createElement("p");
      ligneVide.textContent = "Adresse à renseigner.";
      zoneAdresse.appendChild(ligneVide);
      return;
    }

    lignes.forEach((ligne) => {
      const paragraphe = document.createElement("p");
      paragraphe.textContent = ligne;
      zoneAdresse.appendChild(paragraphe);
    });
  }

  async function remplirGalerieEntreeParc(slotGalerie, data) {
    if (!slotGalerie) return;

    slotGalerie.innerHTML = "";
    slotGalerie.classList.add("lcdp-box-card-acces-parc__photos");

    const liste = document.createElement("div");
    liste.className = "lcdp-box-card-acces-parc__photos-list";

    ["entree1.webp", "entree2.webp"].forEach((fichier, index) => {
      liste.appendChild(creerPhotoEntreeParc({
        chemin: construireCheminImageParcFichier(data.nomParc, data.departement, fichier),
        alt: "Entrée " + String(index + 1) + " du parc de " + data.nomParc
      }));
    });

    slotGalerie.appendChild(liste);
  }

  function creerPhotoEntreeParc(data) {
    const figure = document.createElement("figure");
    figure.className = "lcdp-box-card-acces-parc__photo";

    const image = document.createElement("img");
    image.className = "lcdp-box-card-acces-parc__photo-image";
    image.alt = data.alt || "Entrée du parc";
    image.loading = "eager";
    image.decoding = "async";
    image.src = construireUrlImageParc(data.chemin || "");

    figure.appendChild(image);

    return figure;
  }

  function nettoyerCoordonneeParc(value) {
    const texte = String(value ?? "").trim();
    if (!texte) return "";

    const nombre = Number(texte.replace(",", "."));
    if (!Number.isFinite(nombre)) return texte;

    return String(Math.round(nombre * 1000000) / 1000000);
  }

  async function ouvrirListeInvitesPourInvite(idflux, declencheur) {
    if (!ENDPOINT_INVITER_MEMBRE) throw new Error("Service des invités indisponible.");
    const attente = afficherAttenteOuvertureInvites();
    let invites;
    try {
      const reponse = await fetch(ENDPOINT_INVITER_MEMBRE + "/invites-acces/lecture?idflux=" + encodeURIComponent(idflux),{
        method:"GET",credentials:"include",cache:"no-store",headers:{"Accept":"application/json"}
      });
      const data = await reponse.json().catch(() => null);
      if (!reponse.ok || data?.ok !== true || !Array.isArray(data.invites)) {
        throw new Error(data?.message || "Impossible de consulter les invités.");
      }
      // Confidentialité : afficher uniquement le début du mail (nom@),
      // jamais le nom, le prénom, le domaine ni la catégorie d'invitation.
      invites = data.invites.map(valeur => {
        if (typeof valeur !== "string") return null;
        const identifiant = valeur.trim().split("@")[0].trim().toLowerCase();
        return identifiant ? {email:identifiant + "@"} : null;
      }).filter(Boolean);
    } finally {
      attente();
    }
    return ouvrirBoxListeInvitesLectureSeule(idflux,invites,declencheur);
  }

  // Liste des demandes D-ACTIF : seuls les cinq demandeurs les plus anciens
  // encore actifs sur ce parc sont transmis, sans exposer leurs e-mails.
  async function ouvrirDuoActifPourAcces(idflux, declencheur) {
    if (!ENDPOINT_INVITER_MEMBRE) throw new Error("Service D-ACTIF indisponible.");
    const reservation = trouverReservationPlanningParId(idflux);
    if (!reservation || reservationHorsAbonnementMembre(reservation)) return;

    // Ne jamais remplacer MES ACCÈS avant de connaître le résultat de la liste.
    // Le même dialogue de référence que le bouton Accès suffit si elle est vide.
    const reponse = await fetch(ENDPOINT_INVITER_MEMBRE + "/duoactif/liste?idflux=" + encodeURIComponent(idflux),{
      method:"GET",credentials:"include",cache:"no-store",headers:{"Accept":"application/json"}
    });
    const data = await reponse.json().catch(() => null);
    if (!reponse.ok || data?.ok !== true || !Array.isArray(data.personnes) ||
        !Number.isInteger(data.total) || data.total < data.personnes.length ||
        (data.total > 0 && !data.personnes.length)) {
      throw new Error(data?.message || "Liste D-ACTIF indisponible.");
    }
    if (!data.personnes.length) {
      await afficherDialogueReferenceMesAcces("Aucune demande pour ce parc.", {
        titre:"D-ACTIF", declencheur
      });
      return;
    }

    const surface = ouvrirSurfaceInvitationPleinePage();
    if (!surface) return;
    const racine = document.createElement("section");
    racine.className = "lcdp-dactif-page";
    const entete = document.createElement("div");
    entete.className = "lcdp-dactif-entete";
    const titre = document.createElement("h2");
    titre.textContent = "D-ACTIF";
    const fermerBouton = document.createElement("button");
    fermerBouton.type = "button";
    fermerBouton.className = "lcdp-dactif-fermer";
    fermerBouton.setAttribute("aria-label","Fermer D-ACTIF");
    fermerBouton.textContent = "×";
    entete.append(titre,fermerBouton);
    const contenu = document.createElement("div");
    racine.append(entete,contenu);
    surface.conteneur.replaceChildren(racine);
    const fermer = () => surface.fermer();
    fermerBouton.addEventListener("click",fermer);
    try {
      const description = document.createElement("p");
      description.className = "lcdp-dactif-compteur";
      description.textContent = "Demandes pour ce parc";
      contenu.replaceChildren(description);
      // Conserver l'ordre de la liste serveur : mois prioritaire, ancienneté, identifiant.
      // Aucun reclassement côté navigateur.
      const form = document.createElement("form");
      const liste = document.createElement("div");
      liste.className = "lcdp-dactif-liste";
      let choix = "";
      for (const personne of data.personnes.slice(0,5)) {
        const ligne = document.createElement("label");
        ligne.className = "lcdp-dactif-ligne lcdp-box-card-membre lcdp-box-card-membre--dactif";
        const portrait = document.createElement("span");
        portrait.className = "lcdp-dactif-portrait lcdp-box-card-membre__portrait";
        const contenuPhoto = String(personne.selfie || "");
        if (/^[A-Za-z0-9+/=]+$/.test(contenuPhoto) && contenuPhoto.length > 100 && contenuPhoto.length < 400000) {
          const img = document.createElement("img");
          img.src = "data:image/jpeg;base64," + contenuPhoto;
          img.alt = "";
          img.addEventListener("error", () => img.remove(),{once:true});
          portrait.appendChild(img);
        }
        const nom = document.createElement("span");
        nom.className = "lcdp-dactif-nom lcdp-box-card-membre__nom";
        nom.textContent = [personne.prenom,personne.nom].map(x=>String(x || "").trim()).filter(Boolean).join(" ") || "Membre";
        const select = document.createElement("input");
        select.type = "radio";
        select.name = "choix-duoactif";
        select.value = String(personne.idduoactif || "");
        select.setAttribute("aria-label","Sélectionner " + nom.textContent);
        select.addEventListener("change",()=>{choix=select.value;});
        ligne.append(portrait,nom,select);
        liste.appendChild(ligne);
      }
      const envoyer = document.createElement("button");
      envoyer.type = "submit";
      envoyer.className = "lcdp-button lcdp-button-primary lcdp-dactif-valider";
      envoyer.textContent = "Inviter";
      form.append(liste,envoyer);
      contenu.appendChild(form);
      form.addEventListener("submit",async e=>{
        e.preventDefault();
        if (!choix || envoyer.disabled) return;
        envoyer.disabled=true;
        envoyer.textContent="Enregistrement…";
        try {
          const response = await fetch(ENDPOINT_INVITER_MEMBRE + "/duoactif/inviter",{
            method:"POST",credentials:"include",cache:"no-store",
            headers:{"Content-Type":"application/json","Accept":"application/json"},
            body:JSON.stringify({idflux,idduoactif:choix})
          });
          const resultat = await response.json().catch(()=>null);
          if (!response.ok || resultat?.ok!==true || resultat?.confirme!==true) {
            throw erreurInvitationApi(response,resultat,resultat?.message || "Invitation D-ACTIF non confirmée.");
          }
          const n = Number(reservation.invitationStats?.in || 0)+1;
          reservation.invitationStats={...(reservation.invitationStats||{}),in:n};
          etat.reservationsAvecInvites.add(idflux);
          fermer();
          actualiserBoutonsInvitationPlanning(idflux);
          // La demande acceptee disparait de toutes les listes du meme parc.
          actualiserCompteursDuoActifDuParc(reservation.idparc || reservation.parc?.idparc);
          await afficherInformationInvitation(resultat.message || "Invitation D-ACTIF enregistrée.");
        } catch(erreur) {
          await (erreur?.profil==="information"?afficherInformationInvitation:afficherErreurInvitation)(erreur?.message || "Invitation D-ACTIF indisponible.");
        } finally {
          envoyer.disabled=false;
          envoyer.textContent="Inviter";
        }
      });
    } catch(erreur) {
      fermer();
      throw erreur;
    }
  }

  async function ouvrirPageInvitation(idflux, declencheur) {
    const idReservation = String(idflux || "").trim();

    if (!idReservation) {
      await afficherAlerteInvitationReservation("Réservation manquante.", declencheur);
      return;
    }

    const reservation = trouverReservationPlanningParId(idReservation);

    if (!reservation) {
      await afficherAlerteInvitationReservation("Réservation introuvable.", declencheur);
      return;
    }

    if (reservationHorsAbonnementMembre(reservation)) {
      // Même parcours de lecture pour tous les points d'entrée d'un invité.
      await ouvrirListeInvitesPourInvite(idReservation, declencheur);
      return;
    }

    // Inviter et Invité(s) ouvrent la même surface ; les droits restent
    // contrôlés à l'enregistrement côté service.
    try {
      await ouvrirListeInvitesReservation(idReservation, declencheur);
    } catch (erreur) {
      console.error("[MES ACCÈS] Formulaire Inviter indisponible :", erreur);
      await afficherAlerteInvitationReservation(
        erreur?.message || "Impossible d’ouvrir le formulaire Inviter.", declencheur
      );
    }
  }

  function trouverReservationPlanningParId(idflux) {
    const idReservation = String(idflux || "").trim();

    if (!idReservation) return null;

    return etat.reservations.find((item) => String(item.idflux || "") === idReservation) || null;
  }

  async function afficherParrainReservationInvitee(reservation) {
    const message = formaterParrainInvitationRecue(reservation);

    try {
      await afficherInformationPlanning(message, { superposition: true });
    } catch (error) {
      console.error("[LCDP invitation reçue] alerte objet impossible", error);
      afficherErreurCalendrier(message);
    }
  }

  function nettoyerTexteSimple(value) {
    return String(value || "")
      .trim()
      .replace(/\s+/g, " ");
  }

  function nettoyerEmail(value) {
    return String(value || "")
      .trim()
      .toLowerCase();
  }

  function emailValide(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || "").trim());
  }

  function formaterParrainInvitationRecue(reservation) {
    const affichage = nettoyerTexteSimple(reservation?.parrainInvitation?.affichage || "");

    if (affichage) return "Invitation par : " + affichage;

    const parrain = reservation?.parrainInvitation || reservation?.parrain || {};
    const alias = nettoyerTexteSimple(
      parrain.alias ||
      parrain.aliasmembre ||
      reservation?.aliasparrain ||
      reservation?.aliasParrain ||
      ""
    );

    if (alias) return "Invitation par : " + alias;

    const prenom = nettoyerTexteSimple(
      parrain.prenommembre ||
      parrain.prenom ||
      reservation?.prenomparrain ||
      reservation?.prenomParrain ||
      ""
    );
    const nom = nettoyerTexteSimple(
      parrain.nommembre ||
      parrain.nom ||
      reservation?.nomparrain ||
      reservation?.nomParrain ||
      ""
    );
    const initialeNom = nom ? nom.charAt(0).toUpperCase() + "." : "";
    const identite = [prenom, initialeNom].filter(Boolean).join(" ");

    return "Invitation par : " + (identite || "Parrain non renseigné");
  }

  function reservationAvecInvitesActifsAgenda(
    reservation
  ) {
    if (
      !reservation ||
      reservationHorsAbonnementMembre(
        reservation
      )
    ) {
      return false;
    }

    const idflux = String(
      reservation.idflux || ""
    ).trim();

    if (
      idflux &&
      etat.reservationsAvecInvites.has(idflux)
    ) {
      return true;
    }

    const stats =
      reservation.invitationStats ||
      reservation.invitationsStats ||
      null;
    const actifs = Number(
      stats?.in ||
      stats?.actifs ||
      stats?.invites ||
      0
    );

    return (
      Number.isFinite(actifs) &&
      actifs > 0
    );
  }

  function typeReservationAgenda(reservation) {
    if (reservation?.origine_ig === true) return "Inscription garantie";
    if (
      reservationHorsAbonnementMembre(
        reservation
      )
    ) {
      return "Invite";
    }

    if (
      reservationAvecInvitesActifsAgenda(
        reservation
      )
    ) {
      return "Invitation";
    }

    return "Réservation";
  }

  function reservationAvecInvitesPlanning(reservation) {
    const idflux = String(reservation?.idflux || "").trim();

    if (!idflux) return false;
    if (etat.reservationsAvecInvites.has(idflux)) return true;
    if (reservationDelaiActionDepasse(reservation)) return true;

    const stats = reservation?.invitationStats || reservation?.invitationsStats || null;
    const invitesActifs = Number(stats?.in || stats?.actifs || stats?.invites || 0);

    return Number.isFinite(invitesActifs) && invitesActifs > 0;
  }

  function invitationReservationCreee(data) {
    if (!data || !reponseApiOk(data)) return false;

    if (Array.isArray(data.invitations) && data.invitations.length > 0) return true;
    if (Array.isArray(data.emailsValides) && data.emailsValides.length > 0) return true;

    return Number(data.nbInvitations || 0) > 0;
  }

  function marquerReservationAvecInvitesPlanning(idflux, declencheur) {
    const idReservation = String(idflux || "").trim();

    if (!idReservation) return;

    etat.reservationsAvecInvites.add(idReservation);

    const reservation = trouverReservationPlanningParId(idReservation);

    if (reservation) {
      const statsActuelles = reservation.invitationStats || {};
      const invitesActifs = Number(statsActuelles.in || 0);
      const invitesAnnules = Number(statsActuelles.out || 0);

      reservation.invitationStats = {
        ...statsActuelles,
        in: invitesActifs > 0 ? invitesActifs : (invitesAnnules > 0 ? 0 : 1),
        out: invitesAnnules > 0 ? invitesAnnules : Number(statsActuelles.out || 0)
      };
    }

    actualiserBoutonsInvitationPlanning(idReservation, declencheur);
  }

  function actualiserBoutonsInvitationPlanning(idflux, declencheur) {
    const idReservation = String(idflux || "").trim();
    const reservation = trouverReservationPlanningParId(idReservation);

    if (!idReservation || !reservation) return;

    const boutons = [];

    if (declencheur) boutons.push(declencheur);

    document
      .querySelectorAll('[data-action="invitation"][data-id="' + echapperSelecteurCss(idReservation) + '"]')
      .forEach((bouton) => boutons.push(bouton));

    boutons.forEach((bouton) => {
      if (!bouton) return;

      bouton.hidden = false;
      bouton.classList.remove(
        "lcdp-box-card-reservation-membre__micro-action--delai-depasse",
        "lcdp-box-card-reservation-membre__micro-action--invit-recu"
      );

      if (reservationHorsAbonnementMembre(reservation) && !bouton.closest(".lcdp-card-acces-planifie")) {
        bouton.textContent = "Invités";
        bouton.classList.add("lcdp-box-card-reservation-membre__micro-action--invit-recu");
        bouton.setAttribute("aria-disabled", "false");
        bouton.setAttribute("data-lcdp-tooltip", "Consulter les invités");
        return;
      }

      if (bouton.closest(".lcdp-card-acces-planifie")) {
        habillerBoutonInvitesVerso(bouton, reservation);
      } else {
        bouton.textContent = "Invités";
        bouton.removeAttribute("data-lcdp-tooltip");
      }
      bouton.setAttribute("aria-disabled", "false");
    });
  }

  async function ouvrirListeInvitesReservation(idflux, declencheur, options = {}) {
    const idReservation = String(idflux || "").trim();
    const reservation = trouverReservationPlanningParId(idReservation);
    if (reservationHorsAbonnementMembre(reservation)) {
      return ouvrirListeInvitesPourInvite(idReservation,declencheur);
    }
    if (options.lectureSeule === true || (reservation && reservationDelaiActionDepasse(reservation))) {
      const arreterAttente = afficherAttenteOuvertureInvites();
      let invites;
      try {
        invites = await chargerInvitesReservation(idReservation, declencheur, arreterAttente);
      } finally {
        arreterAttente();
      }
      if (!invites) return;
      await ouvrirBoxListeInvitesLectureSeule(idReservation, invites, declencheur);
      return;
    }

    // Pas de double lecture : le formulaire DUO/FAMILLE lit son contexte.
    await ouvrirBoxListeInvitesModifiable(idReservation, null, declencheur);
  }

  async function chargerInvitesReservation(idflux, declencheur, masquerAttente = () => {}) {
    const idReservation = String(idflux || "").trim();

    if (!idReservation) {
      masquerAttente();
      await afficherAlerteInvitationReservation("Réservation manquante.", declencheur);
      return null;
    }

    if (!ENDPOINT_INVITER_MEMBRE) {
      masquerAttente();
      await afficherAlerteInvitationReservation("Le service invitation membre n’est pas configuré.", declencheur);
      return null;
    }

    const reponse = await fetch(ENDPOINT_INVITER_MEMBRE + "/invites?idflux=" + encodeURIComponent(idReservation), {
      method: "GET",
      credentials: "include",
      cache: "no-store",
      headers: {
        "Accept": "application/json"
      }
    });

    const data = await reponse.json().catch(() => null);

    if (reponse.status === 401) {
      redirigerConnexionMembre("inactive");
      return null;
    }

    if (!reponse.ok || !data || !reponseApiOk(data)) {
      masquerAttente();
      await afficherAlerteInvitationReservation(messageErreurApi(data, "Impossible de charger la liste des invités."), declencheur,{profil:profilRefusInvitation(reponse,data)});
      return null;
    }

    return Array.isArray(data.invites) ? data.invites : [];
  }

  async function ouvrirBoxListeInvitesLectureSeule(idflux, invites, declencheur) {
    const surface = ouvrirVueSecondairePlanning();
    if (!surface) return null;
    const conteneur = surface.conteneur;
    conteneur.classList.add("lcdp-box-card-listinvites-oui-non", "lcdp-box-card-listinvites-oui-non--lecture");
    conteneur.dataset.lcdpInvitationInvitesOverlay = "true";
    conteneur.setAttribute("role", "region");
    conteneur.setAttribute("aria-labelledby", "lcdp-listinvites-lecture-title");

    const card = document.createElement("article");
    card.className = "lcdp-box-card-listinvites-oui-non__card lcdp-box-card-listinvites-oui-non__card--lecture";
    const titre = document.createElement("h2");
    titre.className = "lcdp-box-card-listinvites-oui-non__title";
    titre.id = "lcdp-listinvites-lecture-title";
    titre.textContent = "INVITÉS";
    const liste = document.createElement("ul");
    liste.className = "lcdp-box-card-listinvites-oui-non__list lcdp-box-card-listinvites-oui-non__list--lecture";
    const invitesActifs = Array.isArray(invites) ? invites : [];
    if (!invitesActifs.length) {
      const message = document.createElement("p");
      message.className = "lcdp-box-card-listinvites-oui-non__message";
      message.textContent = "Aucun invité enregistré pour cette réservation.";
      card.append(titre, message);
    } else {
      invitesActifs.forEach(invite => liste.appendChild(creerLigneInviteLectureSeule(invite)));
      card.append(titre, liste);
    }
    const actions = document.createElement("div");
    actions.className = "lcdp-box-card-listinvites-oui-non__actions";
    const boutonOk = document.createElement("button");
    boutonOk.type = "button";
    boutonOk.className = "lcdp-button lcdp-button-primary";
    boutonOk.textContent = "OK";
    actions.appendChild(boutonOk);
    card.appendChild(actions);
    conteneur.appendChild(card);
    return new Promise(resolve => {
      let resolu = false;
      function fermer() {
        if (resolu) return;
        resolu = true;
        document.removeEventListener("keydown", gererEchap);
        surface.fermer();
        resolve(true);
      }
      function gererEchap(event) {
        if (event.key === "Escape" && vueSecondaireAuPremierPlan(conteneur)) {
          event.preventDefault();
          fermer();
        }
      }
      boutonOk.addEventListener("click", fermer);
      document.addEventListener("keydown", gererEchap);
      dialogue.tabIndex=-1;dialogue.focus({preventScroll:true});
    });
  }

  // Même niveau de surface que Fiche/Carte : le contenu MES ACCÈS
  // (onglets, filtres, listes) reste monté mais n'est plus visible.
  function ouvrirSurfaceInvitationPleinePage() {
    const main = document.querySelector("body.lcdp-mes-acces-page > .lcdp-app-wrapper > .lcdp-site-main");
    if (!main || !etat.slotPlanning?.isConnected || main.querySelector("[data-lcdp-invitation-vue-page]")) return null;

    const conteneur = document.createElement("div");
    conteneur.dataset.lcdpInvitationVuePage = "true";
    const contenuInitial = Array.from(main.childNodes);
    const focusInitial = document.activeElement;
    const scrollers = [main.closest(".lcdp-app-wrapper"), document.scrollingElement]
      .filter(Boolean).map(element => ({ element, position: element.scrollTop }));
    // On sort matériellement MES ACCÈS du DOM affiché, au lieu de seulement
    // masquer sa liste. Le composant intégral et tous ses écouteurs sont conservés.
    main.replaceChildren(conteneur);
    scrollers.forEach(({ element }) => { element.scrollTop = 0; });

    let fermee = false;
    return {
      conteneur,
      fermer() {
        if (fermee) return;
        fermee = true;
        if (conteneur.parentNode === main) main.replaceChildren(...contenuInitial);
        else conteneur.remove();
        scrollers.forEach(({ element, position }) => { element.scrollTop = position; });
        if (focusInitial?.isConnected && typeof focusInitial.focus === "function") {
          focusInitial.focus({ preventScroll: true });
        }
      }
    };
  }

  // Réutilisation des dialogues de référence, au-dessus de la vue pleine page.
  async function afficherInformationInvitation(texteMessage) {
    const fragment = await chargerFragmentObjet("/HTMLBASE/02-dialogue-reference-information.html");
    const dialogue = fragment.querySelector('[data-lcdp-dialogue-reference="information"]');
    const titre = dialogue?.querySelector("[data-lcdp-dialogue-titre]");
    const texte = dialogue?.querySelector("[data-lcdp-dialogue-message]");
    const bouton = dialogue?.querySelector('[data-lcdp-dialogue-action="compris"]');
    if (!dialogue || !titre || !texte || !bouton) throw new Error("Dialogue INFORMATION incomplet.");
    titre.textContent = "Information";
    texte.textContent = String(texteMessage || "");
    bouton.textContent = "Fermer";
    document.body.appendChild(dialogue);
    return new Promise(resolve => {
      bouton.addEventListener("click", () => { dialogue.remove(); resolve(true); }, { once:true });
      titre.tabIndex=-1;titre.focus({preventScroll:true});
    });
  }

  async function afficherErreurInvitation(texteMessage) {
    const fragment = await chargerFragmentObjet("/HTMLBASE/02-dialogue-reference-erreur.html");
    const dialogue = fragment.querySelector('[data-lcdp-dialogue-reference="erreur"]');
    const titre = dialogue?.querySelector("[data-lcdp-dialogue-titre]");
    const texte = dialogue?.querySelector("[data-lcdp-dialogue-message]");
    const bouton = dialogue?.querySelector('[data-lcdp-dialogue-action="fermer"]');
    if (!dialogue || !titre || !texte || !bouton) {
      throw new Error("Dialogue ERREUR incomplet.");
    }
    titre.textContent = "Erreur";
    texte.textContent = String(texteMessage || "");
    bouton.textContent = "Fermer";
    document.body.appendChild(dialogue);
    return new Promise(resolve => {
      bouton.addEventListener("click", () => { dialogue.remove(); resolve(true); }, { once:true });
      titre.tabIndex=-1;titre.focus({preventScroll:true});
    });
  }

  async function confirmerQuitterInvitationSansEnregistrer() {
    const fragment = await chargerFragmentObjet("/HTMLBASE/02-dialogue-question-choix.html");
    const dialogue = fragment.querySelector('[data-lcdp-dialogue-reference="choix"]');
    const titre = dialogue?.querySelector("[data-lcdp-dialogue-titre]");
    const texte = dialogue?.querySelector("[data-lcdp-dialogue-message]");
    const rester = dialogue?.querySelector('[data-lcdp-dialogue-action="annuler"]');
    const quitter = dialogue?.querySelector('[data-lcdp-dialogue-action="confirmer"]');
    if (!dialogue || !titre || !texte || !rester || !quitter) {
      throw new Error("Dialogue CHOIX incomplet.");
    }
    titre.textContent = "Quitter sans enregistrer ?";
    texte.textContent = "Les modifications de la liste des invités ne seront pas enregistrées.";
    rester.textContent = "Rester";
    quitter.textContent = "Quitter sans enregistrer";
    document.body.appendChild(dialogue);
    const ancienFocus = document.activeElement;
    return new Promise(resolve => {
      let resolu = false;
      const terminer = validation => {
        if (resolu) return;
        resolu = true;
        document.removeEventListener("keydown", clavier, true);
        dialogue.remove();
        if (!validation && ancienFocus?.isConnected) ancienFocus.focus({ preventScroll:true });
        resolve(validation);
      };
      const clavier = event => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopImmediatePropagation();
          terminer(false);
        } else if (event.key === "Tab") {
          const premier = rester;
          const dernier = quitter;
          if (event.shiftKey && document.activeElement === premier) {
            event.preventDefault();
            dernier.focus();
          } else if (!event.shiftKey && document.activeElement === dernier) {
            event.preventDefault();
            premier.focus();
          }
        }
      };
      document.addEventListener("keydown", clavier, true);
      rester.addEventListener("click", () => terminer(false), { once:true });
      quitter.addEventListener("click", () => terminer(true), { once:true });
      titre.tabIndex=-1;titre.focus({preventScroll:true});
    });
  }

  async function confirmerSuppressionInvitation(identiteInvite) {
    const fragment = await chargerFragmentObjet("/HTMLBASE/02-dialogue-reference-suppression.html");
    const dialogue = fragment.querySelector('[data-lcdp-dialogue-reference="suppression"]');
    const titre = dialogue?.querySelector("[data-lcdp-dialogue-titre]");
    const texte = dialogue?.querySelector("[data-lcdp-dialogue-message]");
    const conserver = dialogue?.querySelector('[data-lcdp-dialogue-action="conserver"]');
    const supprimer = dialogue?.querySelector('[data-lcdp-dialogue-action="supprimer"]');
    if (!dialogue || !titre || !texte || !conserver || !supprimer) {
      throw new Error("Dialogue SUPPRESSION incomplet.");
    }
    titre.textContent = "Supprimer cet invité ?";
    texte.textContent = "Supprimer " + String(identiteInvite || "cet invité") + " de cette réservation ?";
    conserver.textContent = "Non";
    supprimer.textContent = "Oui, supprimer";
    document.body.appendChild(dialogue);
    return new Promise(resolve => {
      let resolu = false;
      const fermer = valeur => {
        if (resolu) return;
        resolu = true;
        document.removeEventListener("keydown", gererEchap);
        dialogue.remove();
        resolve(valeur);
      };
      const gererEchap = event => {
        if (event.key === "Escape") { event.preventDefault(); event.stopImmediatePropagation(); fermer(false); }
      };
      document.addEventListener("keydown", gererEchap, true);
      conserver.addEventListener("click", () => fermer(false), { once:true });
      supprimer.addEventListener("click", () => fermer(true), { once:true });
      titre.tabIndex=-1;titre.focus({preventScroll:true});
    });
  }

  async function essayerOuvrirInvitesAbonnement(idReservation, declencheur) {
    // Ouvrir la surface immédiatement : le chargement ne doit pas bloquer
    // l'écran derrière le spinner pleine page.
    const surface = ouvrirSurfaceInvitationPleinePage();
    if (!surface) return null;
    // Montrer uniquement le spinner officiel pendant le chargement,
    // sans texte provisoire et sans recouvrir le formulaire une fois monté.
    const arreterAttente = afficherAttenteOuvertureInvites("Chargement du formulaire Inviter");
    let terminer;
    let terminee = false;
    const fin = new Promise(resolve => { terminer = resolve; });
    const fermer = () => {
      if (terminee) return;
      terminee = true;
      surface.fermer();
      actualiserBoutonsInvitationPlanning(idReservation, declencheur);
      terminer(true);
    };
    try {
    // Afficher le formulaire DUO/FAMILLE indépendamment du déploiement Worker.
    // Une route absente ne doit plus ramener à l'ancien formulaire.
    await Promise.all(["/CSSBASE/lcdp-objets-specifiques.css","/CSSBASE/lcdp-formulaire.css","/CSSBASE/lcdp-bouton-lien-picto.css","/CSSBASE/lcdp-boite-dialogue.css"].map(chargerCssObjetUneFois));
    await chargerScriptMembreUneFois("/ESPACE-MEMBRE/invites-abonnement.js?interface=spinner-officiel");
    const [fragment, fragmentCarteMembre] = await Promise.all([
      chargerFragmentObjet("/HTMLBASE/04-card-invites-abonnement.html?formulaire=inviter-invites"),
      chargerFragmentObjet("/HTMLBASE/04-card-membre.html").catch(() => null)
    ]);
    if (!window.LCDP_InvitationsAbonnement?.monter) {
      throw new Error("Formulaire DUO/FAMILLE indisponible.");
    }

    let contexte = {
      contacts: { duo: [], famille: [] },
      selection: { duo: [], famille: [] }
    };
    let enregistrementDisponible = false;
    if (ENDPOINT_INVITER_MEMBRE) {
      const controleurLecture = new AbortController();
      const delaiLecture = setTimeout(() => controleurLecture.abort(), 7000);
      try {
        const reponse = await fetch(
          ENDPOINT_INVITER_MEMBRE + "/invites-abonnement/contexte?idflux=" +
            encodeURIComponent(idReservation),
          {
            method: "GET",
            credentials: "include",
            cache: "no-store",
            headers: { Accept: "application/json" },
            signal: controleurLecture.signal
          }
        );
        const resultat = await reponse.json().catch(() => null);
        if (reponse.ok && resultat?.ok === true) {
          contexte = resultat;
          enregistrementDisponible = true;
        } else if (reponse.status !== 404) {
          console.warn("Lecture du carnet DUO/FAMILLE indisponible :", reponse.status);
        }
      } catch (erreur) {
        console.warn("Service DUO/FAMILLE non joignable :", erreur);
      } finally {
        clearTimeout(delaiLecture);
      }
    }

    await window.LCDP_InvitationsAbonnement.monter({
        conteneur: surface.conteneur,
        idflux: idReservation,
        fragment,
        fragmentCarteMembre,
        chargerContexte: async () => contexte,
        enregistrer: async (idflux, selection) => {
          if (!enregistrementDisponible) {
            throw new Error("Le formulaire est prêt, mais l'enregistrement des invités DUO/FAMILLE n'est pas encore disponible.");
          }
          const resultatHttp = await fetch(ENDPOINT_INVITER_MEMBRE + "/invites-abonnement", {
            method: "POST",
            credentials: "include",
            cache: "no-store",
            headers: { Accept:"application/json", "Content-Type":"application/json" },
            body: JSON.stringify({ idflux, selection })
          });
          const resultat = await resultatHttp.json().catch(() => null);
          if (!resultatHttp.ok || resultat?.ok !== true) {
            throw erreurInvitationApi(resultatHttp,resultat,resultat?.message || "Enregistrement DUO/FAMILLE non confirmé.");
          }
          // Sélection confirmée par le POST : compteur exact sans
          // deuxième requête générale bloquante.
          const nombre = selection.duo.existants.length + selection.duo.nouveaux.length +
            selection.famille.existants.length + selection.famille.nouveaux.length;
          const reservation = trouverReservationPlanningParId(idReservation);
          if (reservation) {
            reservation.invitationStats = { ...(reservation.invitationStats || {}), in: nombre };
          }
          if (nombre > 0) etat.reservationsAvecInvites.add(idReservation);
          else etat.reservationsAvecInvites.delete(idReservation);
          actualiserBoutonsInvitationPlanning(idReservation, declencheur);
          return resultat;
        },
        informer: afficherInformationInvitation,
        erreur: afficherErreurInvitation,
        confirmerQuitter: confirmerQuitterInvitationSansEnregistrer,
        fermer
      });
    arreterAttente();
    return fin;
    } catch (erreur) {
      arreterAttente();
      fermer();
      throw erreur;
    }
  }

  async function ouvrirBoxListeInvitesModifiable(idflux, invites, declencheur) {
    const idReservation = String(idflux || "").trim();
    const vueAbonnement = await essayerOuvrirInvitesAbonnement(idReservation, declencheur);
    if (vueAbonnement) return vueAbonnement;
    const invitations = Array.isArray(invites)
      ? invites
      : await chargerInvitesReservation(idReservation, declencheur);
    if (!invitations) return null;
    // Cette page utilise planning-membre.js, et non mes-acces-membre.js :
    // attendre le CSS du formulaire AVANT d'ouvrir la vue pleine page.
    await Promise.all(["/CSSBASE/lcdp-objets-specifiques.css","/CSSBASE/lcdp-formulaire.css","/CSSBASE/lcdp-bouton-lien-picto.css","/CSSBASE/lcdp-boite-dialogue.css"].map(chargerCssObjetUneFois));
    const surface = ouvrirSurfaceInvitationPleinePage();
    if (!surface) return null;
    const conteneur = surface.conteneur;
    try {
      conteneur.appendChild(await chargerFragmentObjet("/HTMLBASE/04-card-listinvites-oui-non.html"));
    } catch (erreur) {
      surface.fermer();
      throw erreur;
    }
    const box = conteneur.querySelector("[data-lcdp-box-card-listinvites-oui-non]");
    if (!box) {
      surface.fermer();
      throw new Error("Formulaire des invitations introuvable.");
    }
    const titre = conteneur.querySelector("[data-lcdp-listinvites-title]");
    const liste = conteneur.querySelector("[data-lcdp-listinvites-list]");
    const champ = conteneur.querySelector("[data-lcdp-invite-email]");
    const effacer = conteneur.querySelector("[data-lcdp-invite-effacer]");
    const ajouter = conteneur.querySelector("[data-lcdp-listinvites-add-email]");
    const inviter = conteneur.querySelector("[data-lcdp-listinvites-update]");
    const sansEmail = conteneur.querySelector("[data-lcdp-listinvites-sans-email]");
    const annuler = conteneur.querySelector("[data-lcdp-listinvites-cancel]");
    const fermerCroix = conteneur.querySelector("[data-lcdp-listinvites-close]");
    const message = conteneur.querySelector("[data-lcdp-listinvites-message]");
    const formulaire = conteneur.querySelector("[data-lcdp-invitation-form]");
    if (![titre,liste,champ,effacer,ajouter,inviter,sansEmail,annuler,fermerCroix,message,formulaire].every(Boolean)) {
      surface.fermer();
      throw new Error("Structure du formulaire des invitations incomplète.");
    }
    titre.textContent = "Inviter";
    const anciens = invitations.filter(x =>
      normaliserStatutInvitationInvite(x?.invit) !== "cancd"
    );
    const annulations = new Map();
    let adresseSaisie = "";
    let enregistrementEnCours = false;
    let resolu = false;

    function identifiant(x) { return String(x?.idmembre || "").trim(); }
    function email(x) { return nettoyerEmail(x?.emailmembre || x?.email || ""); }
    function identite(x) {
      return email(x) || [x?.prenommembre || x?.prenom, x?.nommembre || x?.nom]
        .map(v => String(v || "").trim()).filter(Boolean).join(" ") || "Invité enregistré";
    }
    function restants() { return anciens.filter(x => !annulations.has(identifiant(x))); }
    function afficherMessage(texte, erreur = false) {
      message.hidden = !texte;
      message.textContent = texte || "";
      message.classList.toggle("lcdp-box-dialogue-champ-inviter__erreur", erreur);
    }
    const corbeille = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m5 4v6m4-6v6"/></svg>';
    const croix = effacer.innerHTML;

    return new Promise(resolve => {
      function fermer(valeur) {
        if (resolu || enregistrementEnCours) return;
        resolu = true;
        document.removeEventListener("keydown", gererEchap);
        surface.fermer();
        resolve(valeur);
      }
      function gererEchap(event) {
        if (event.key !== "Escape" || resolu || document.querySelector('[data-lcdp-dialogue-reference]')) return;
        event.preventDefault();
        afficherMessage("Utilisez « Annuler » ou la croix pour fermer ce formulaire.");
      }
      async function demanderRetrait(personne) {
        const id = identifiant(personne);
        if (!id) {
          await afficherInformationInvitation("Cet invité ne peut pas être supprimé actuellement.");
          return;
        }
        const ok = await confirmerSuppressionInvitation(identite(personne));
        if (!ok || resolu) return;
        annulations.set(id,{idmembre:id,invit:"cancd"});
        afficherMessage("");
        afficherLignes();
      }
      function afficherLignes() {
        const actifs = restants();
        liste.replaceChildren();
        const principal = actifs[0] || null;
        if (principal) {
          champ.value = identite(principal);
          champ.readOnly = true;
          effacer.innerHTML = corbeille;
          effacer.setAttribute("data-lcdp-tooltip", "Supprimer cet invité");
          effacer.setAttribute("aria-label","Supprimer cet invité");
        } else {
          champ.readOnly = false;
          champ.value = adresseSaisie;
          effacer.innerHTML = croix;
          effacer.setAttribute("data-lcdp-tooltip", "Effacer");
          effacer.setAttribute("aria-label","Effacer l'adresse e-mail");
        }
        actifs.slice(1).forEach(personne => {
          const item = document.createElement("li");
          item.className = "lcdp-box-card-listinvites-oui-non__item lcdp-box-card-membre lcdp-box-card-membre--invitation";
          const texte = document.createElement("span");
          texte.className = "lcdp-box-card-listinvites-oui-non__identite lcdp-box-card-membre__nom";
          texte.textContent = identite(personne);
          const bouton = document.createElement("button");
          bouton.type = "button";
          bouton.className = "lcdp-button lcdp-button-secondary";
          bouton.textContent = "Supprimer";
          bouton.addEventListener("click", () => demanderRetrait(personne));
          item.append(texte, bouton);
          liste.appendChild(item);
        });
        liste.classList.toggle("lcdp-box-card-listinvites-oui-non__list", actifs.length > 1);
        liste.hidden = actifs.length <= 1;
      }
      champ.addEventListener("input", () => { if (!champ.readOnly) adresseSaisie = champ.value; });
      effacer.addEventListener("click", async () => {
        const premier = restants()[0];
        if (premier) return demanderRetrait(premier);
        adresseSaisie = "";
        champ.value = "";
        champ.focus();
      });
      ajouter.addEventListener("click", () =>
        afficherInformationInvitation("L’action n’est pas autorisée actuellement.")
      );
      sansEmail.addEventListener("click", () =>
        afficherInformationInvitation("Cette fonctionnalité n’est pas disponible actuellement.")
      );
      annuler.addEventListener("click", () => fermer(null));
      fermerCroix.addEventListener("click", () => fermer(null));

      document.addEventListener("keydown", gererEchap);
      afficherLignes();

      formulaire.addEventListener("submit", async event => {
        event.preventDefault();
        if (enregistrementEnCours) return;
        const actifs = restants();
        const valeur = !actifs.length ? nettoyerEmail(champ.value) : "";
        if (valeur && !emailValide(valeur)) {
          await afficherInformationInvitation("Saisissez une adresse e-mail valide.");
          return;
        }
        if (actifs.length > 1 || (actifs.length && valeur)) {
          await afficherInformationInvitation("Une seule invitation est autorisée par accès.");
          return;
        }
        if (!annulations.size && !valeur) {
          await afficherInformationInvitation(actifs.length ? "Aucune modification à enregistrer." : "Saisissez l’adresse e-mail de l’invité.");
          return;
        }

        enregistrementEnCours = true;
        [inviter,ajouter,sansEmail,annuler,fermerCroix,effacer].forEach(x => x.disabled = true);
        inviter.textContent = "Enregistrement…";
        afficherMessage("Mise à jour des invitations en cours.");
        let resultat = null;
        try {
          resultat = await enregistrerListeInvitesReservation(idReservation, {
            invites:Array.from(annulations.values()),
            emails:valeur ? [valeur] : [],
            personnesSansEmail:[]
          }, declencheur);
        } catch (erreur) {
          afficherMessage("");
          await (erreur?.profil==="information"?afficherInformationInvitation:afficherErreurInvitation)(erreur?.message || "Enregistrement impossible. La saisie est conservée.");
          return;
        } finally {
          enregistrementEnCours = false;
          if (!resolu) {
            [inviter,ajouter,sansEmail,annuler,fermerCroix,effacer].forEach(x => x.disabled = false);
            inviter.textContent = "Inviter et mettre à jour";
          }
        }
        if (!resultat || resolu) {
          if (!resolu && !message.textContent.includes("impossible")) {
            afficherMessage("Enregistrement non confirmé. Votre saisie est conservée.",true);
          }
          return;
        }
        if (/aucune modification/i.test(String(resultat.message || ""))) {
          await afficherInformationInvitation("Aucune modification n’est enregistrée. Votre saisie est conservée.");
          return;
        }
        // Une réponse HTTP positive ne suffit pas : confirmer la présence
        // de la nouvelle invitation dans la liste retournée par le Worker.
        if (valeur && !annulations.size) {
          const confirmee = await verifierInvitationActiveReservation(idReservation, valeur);
          if (!confirmee) {
            await afficherErreurInvitation("L’envoi de l’invitation n’a pas pu être confirmé. Votre saisie est conservée.");
            return;
          }
          await chargerStatutsInvitationsPlanning();
        }
        const reservation = trouverReservationPlanningParId(idReservation);
        const nbActifs = Number(resultat.nbInvitesActifs);
        const nbAnnules = Number(resultat.nbInvitesAnnules);
        if (reservation && Number.isFinite(nbActifs) && Number.isFinite(nbAnnules)) {
          reservation.invitationStats = {
            ...(reservation.invitationStats || {}), in:nbActifs, out:nbAnnules
          };
        }
        if (Number.isFinite(nbActifs)) {
          if (nbActifs > 0) etat.reservationsAvecInvites.add(idReservation);
          else etat.reservationsAvecInvites.delete(idReservation);
        }
        actualiserBoutonsInvitationPlanning(idReservation, declencheur);
        fermer(resultat);
        await afficherInformationInvitation(resultat.message || "Liste des invités mise à jour.");
      });
      // Focus initial sur la box, non sur le champ : évite le contour
      // d'autofocus et laisse la croix accessible au clavier.
      const zoneFormulaire = conteneur.querySelector("[data-lcdp-invitation-wrapper]");
      if (zoneFormulaire) {
        zoneFormulaire.tabIndex = -1;
        zoneFormulaire.focus({ preventScroll: true });
      }
    });
  }

  function creerLigneInviteLectureSeule(invite) {
    const item = document.createElement("li");
    item.className = "lcdp-box-card-listinvites-oui-non__item lcdp-box-card-listinvites-oui-non__item--lecture lcdp-box-card-membre lcdp-box-card-membre--invitation lcdp-box-card-membre--lecture";

    const identite = document.createElement("span");
    identite.className = "lcdp-box-card-listinvites-oui-non__identite lcdp-box-card-membre__nom";
    identite.textContent = formaterLigneInviteReservation(invite);

    item.appendChild(identite);
    return item;
  }

  function normaliserStatutInvitationInvite(value) {
    const statut = normaliserTexteTechnique(value);
    return statut || "true";
  }

  async function enregistrerListeInvitesReservation(idflux, payload, declencheur) {
    const idReservation = String(idflux || "").trim();
    const donnees = payload || {};
    const invites = Array.isArray(donnees.invites) ? donnees.invites : [];
    const emails = Array.isArray(donnees.emails) ? donnees.emails : [];
    const personnesSansEmail = Array.isArray(donnees.personnesSansEmail) ? donnees.personnesSansEmail : [];

    if (!idReservation) {
      await afficherAlerteInvitationReservation("Réservation manquante.", declencheur);
      return null;
    }

    if (!ENDPOINT_INVITER_MEMBRE) {
      await afficherAlerteInvitationReservation("Le service invitation membre n’est pas configuré.", declencheur);
      return null;
    }

    // Le Worker possède deux routes distinctes :
    // /inviter-reservation crée une invitation par e-mail ;
    // /invites met à jour les invitations déjà enregistrées.
    const nouvelInviteParEmail = emails.length > 0 && invites.length === 0 && personnesSansEmail.length === 0;
    const chemin = nouvelInviteParEmail ? "/inviter-reservation" : "/invites";
    const corps = nouvelInviteParEmail
      ? { idflux: idReservation, emails }
      : { idflux: idReservation, invites, emails, personnesSansEmail };
    const reponse = await fetch(ENDPOINT_INVITER_MEMBRE + chemin, {
      method: "POST",
      credentials: "include",
      cache: "no-store",
      headers: {
        "Accept": "application/json",
        "Content-Type": "application/json"
      },
      body: JSON.stringify(corps)
    });

    const data = await reponse.json().catch(() => null);

    if (reponse.status === 401) {
      redirigerConnexionMembre("inactive");
      return null;
    }

    if (!reponse.ok || !data || !reponseApiOk(data)) {
      throw erreurInvitationApi(reponse,data,messageErreurApi(data, "Impossible de mettre à jour la liste des invités."));
    }

    return data;
  }

  async function verifierInvitationActiveReservation(idflux, adresseEmail) {
    if (!ENDPOINT_INVITER_MEMBRE) return false;
    try {
      const reponse = await fetch(
        ENDPOINT_INVITER_MEMBRE + "/invites?idflux=" + encodeURIComponent(idflux),
        {
          method: "GET",
          credentials: "include",
          cache: "no-store",
          headers: { "Accept": "application/json" }
        }
      );
      const donnees = await reponse.json().catch(() => null);
      if (!reponse.ok || !donnees || !reponseApiOk(donnees) || !Array.isArray(donnees.invites)) {
        return false;
      }
      return donnees.invites.some(personne =>
        nettoyerEmail(personne?.emailmembre || personne?.email || "") === adresseEmail &&
        normaliserStatutInvitationInvite(personne?.invit) !== "cancd"
      );
    } catch (erreur) {
      console.warn("Confirmation de l’invitation indisponible :", erreur);
      return false;
    }
  }

  function formaterLigneInviteReservation(invite) {
    const nom = [invite?.prenommembre || invite?.prenom, invite?.nommembre || invite?.nom]
      .map((value) => String(value || "").trim())
      .filter(Boolean)
      .join(" ");

    const email = nettoyerEmail(invite?.emailmembre || invite?.email || "");

    if (nom && email) return nom + " — " + email;
    if (nom) return nom;
    if (email) return email;

    return "Membre invité";
  }

  function echapperSelecteurCss(value) {
    if (window.CSS && typeof window.CSS.escape === "function") {
      return window.CSS.escape(String(value || ""));
    }

    return String(value || "").replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  }

  function reservationPasseePlanning(reservation) {
    const date = new Date(reservation?.datebookd || "");
    if (Number.isNaN(date.getTime())) return false;

    const plage = normaliserPlageReservation(reservation);
    const finsEnMinutes = {
      plage1: 10 * 60,
      plage2: 13 * 60,
      plage3: 17 * 60,
      plage4: 21 * 60,
      plage5: 2 * 60
    };

    if (!Object.prototype.hasOwnProperty.call(finsEnMinutes, plage)) {
      return Date.now() >= date.getTime();
    }

    const debutParis = dateHeureParis(date);
    const maintenantParis = dateHeureParis(new Date());
    if (!debutParis.dateIso || !maintenantParis.dateIso) return false;

    // Le classement en « Passé » a lieu à la FIN de la plage réservée,
    // jamais à son heure de début (plage 5 : fin le lendemain à 2 h).
    const dateFin = plage === "plage5" && debutParis.heure >= 6
      ? ajouterJoursDateIso(debutParis.dateIso, 1)
      : debutParis.dateIso;

    if (maintenantParis.dateIso < dateFin) return false;
    if (maintenantParis.dateIso > dateFin) return true;
    return (maintenantParis.heure * 60 + maintenantParis.minute) >= finsEnMinutes[plage];
  }

  // Annulation interdite dès 14h à Paris la veille du jour de visite.
  function annulationAccesImpossibleParis(reservation) {
    const dateVisite = extraireDateFranceReservation(reservation?.datebookd);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateVisite)) return true;
    const maintenant = dateHeureParis(new Date());
    if (!maintenant.dateIso) return true;
    const [annee, mois, jour] = dateVisite.split("-").map(Number);
    const veille = new Date(Date.UTC(annee, mois - 1, jour - 1)).toISOString().slice(0,10);
    if (maintenant.dateIso > veille) return true;
    return maintenant.dateIso === veille && (maintenant.heure * 60 + maintenant.minute) >= 840;
  }

  function reservationDelaiActionDepasse(reservation) {
    const date = new Date(reservation?.datebookd || "");

    if (Number.isNaN(date.getTime())) return false;

    return Date.now() >= date.getTime() - (30 * 60 * 1000);
  }

  function determinerBlocageInvitationReservation(reservation) {
    const dateReservation = extraireDateFranceReservation(reservation?.datebookd);

    if (!dateReservation) return "";

    const abonnement = trouverAbonnementPourDateInvitation(dateReservation);
    const statutabo = normaliserTexteTechnique(abonnement?.statutabo || "");

    if (statutabo === "impaye") {
      return "Votre abonnement est suspendu (impayé). Vous devez régulariser votre abonnement avant de pouvoir utiliser la fonction Inviter.";
    }

    if (statutabo === "cancd" && dateReservation > dateAujourdhuiParis()) {
      return "Vous avez annulé votre abonnement. Cette réservation est annulée ce soir à minuit. Vous ne pouvez donc pas utiliser la fonction Inviter pour cette date.";
    }

    return "";
  }

  function trouverAbonnementPourDateInvitation(dateIso) {
    const date = String(dateIso || "").trim().slice(0, 10);

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;

    return (Array.isArray(etat.abonnements) ? etat.abonnements : []).find((abonnement) => {
      const debut = String(abonnement?.debut || "").slice(0, 10);
      const fin = String(abonnement?.finInitiale || abonnement?.fin || "").slice(0, 10);

      return debut && fin && date >= debut && date <= fin;
    }) || null;
  }

  async function afficherInformationPlanning(message, options = {}) {
    const surface = ouvrirVueSecondairePlanning();
    if (!surface) return null;
    const conteneur = surface.conteneur;
    try {
      conteneur.appendChild(await chargerFragmentObjet("/HTMLBASE/02-dialogue-reference-information.html"));
      const dialogue = conteneur.querySelector('[data-lcdp-dialogue-reference="information"]');
      const titre = conteneur.querySelector("[data-lcdp-dialogue-titre]");
      const texte = conteneur.querySelector("[data-lcdp-dialogue-message]");
      const bouton = conteneur.querySelector('[data-lcdp-dialogue-action="compris"]');
      if (!dialogue || !titre || !texte || !bouton) {
        throw new Error("Structure INFORMATION incomplète.");
      }
      preparerDialogueDansWrapper(dialogue);
      titre.textContent = options.titre || "Information";
      if (typeof options.remplirContenu === "function") {
        const contenu = document.createElement("div");
        contenu.id = texte.id;
        contenu.className = texte.className;
        options.remplirContenu(contenu);
        texte.replaceWith(contenu);
      } else {
        texte.textContent = String(message || "");
      }
      bouton.textContent = "Fermer";
      return await new Promise(resolve => {
        let resolu = false;
        function fermer() {
          if (resolu) return;
          resolu = true;
          document.removeEventListener("keydown", gererEchap);
          surface.fermer();
          resolve(true);
        }
        function gererEchap(event) {
          if (event.key === "Escape" && vueSecondaireAuPremierPlan(conteneur)) {
            event.preventDefault();
            fermer();
          }
        }
        bouton.addEventListener("click", fermer, {once:true});
        document.addEventListener("keydown", gererEchap);
        titre.tabIndex=-1;titre.focus({preventScroll:true});
      });
    } catch (error) {
      surface.fermer();
      throw error;
    }
  }

  function profilRefusInvitation(reponse,data){
    if(!data||![400,403,404,409,410,422,429].includes(reponse?.status))return "erreur";
    const m=String(data.message||"");
    return reponse.status===429||["Cette réservation est annulée.","Aucun e-mail invité renseigné.","Aucune adresse mail valide pour utiliser la fonction Inviter.","Aucun invité à mettre à jour.","Vous devez être membre abonné pour inviter.","Votre abonnement est suspendu (impayé). Vous devez régulariser votre abonnement avant de pouvoir utiliser la fonction Inviter."].includes(m)||
      ["DUO_HABILITATION","QUOTA_DUO","QUOTA_FAMILLE","ABONNEMENT_IMPAYE","COMPTE_NON_AUTORISE"].includes(data.code)||
      /^(?:Le (?:nombre )?maximum d.invités|Le quota (?:DUO|FAMILLE)|Une seule invitation est autorisée|Cette adresse e-mail figure déjà)/i.test(m)?"information":"erreur";
  }
  function erreurInvitationApi(reponse,data,message){
    return Object.assign(new Error(message),{profil:profilRefusInvitation(reponse,data)});
  }
  async function afficherAlerteInvitationReservation(message, declencheur, options = {}) {
    if (options.profil === "information") {
      return afficherInformationPlanning(message);
    }
    return afficherAlerteOk(message);
  }

  async function ouvrirBoxEmailsInvitationReservation(idflux, declencheur) {
    const idReservation = String(idflux || "").trim();

    if (!idReservation) {
      await afficherAlerteInvitationReservation("Réservation manquante.", declencheur);
      return null;
    }
    const surface = ouvrirVueSecondairePlanning();
    if (!surface) return null;
    const conteneur = surface.conteneur;
    conteneur.dataset.lcdpInvitationEmailsOverlay = "true";

    const fragment = await chargerFragmentObjet("/HTMLBASE/04-listemails.html");
    conteneur.appendChild(fragment);

    const box = conteneur.querySelector("[data-lcdp-box-card-listemails]");
    preparerDialogueDansWrapper(box);
    const titre = conteneur.querySelector("[data-lcdp-listemails-title]");
    const message = conteneur.querySelector("[data-lcdp-listemails-message]");
    const liste = conteneur.querySelector("[data-lcdp-listemails-list]");
    const actions = conteneur.querySelector("[data-lcdp-listemails-actions]");
    const boutonFermer = conteneur.querySelector("[data-lcdp-listemails-close]");

    if (!box || !titre || !message || !liste || !actions) {
      surface.fermer();
      throw new Error("Structure liste e-mails incomplète.");
    }

    titre.textContent = "Inviter";
    message.hidden = true;
    message.textContent = "";

    const limiteEmails = limiteEmailsInvitation();
    let traitementEnCours = false;
    let fermerBox = () => {};

    function afficherMessageEmails(texte, estErreur = false) {
      message.hidden = !texte;
      message.textContent = texte || "";
      message.dataset.lcdpMessageType = estErreur ? "erreur" : "information";
      message.classList.toggle("lcdp-box-card-listemails__message--erreur", estErreur === true);
    }

    function definirTraitementEnCours(valeur) {
      traitementEnCours = valeur === true;

      Array.from(liste.querySelectorAll("input[type='email']")).forEach((input) => {
        input.disabled = traitementEnCours;
      });

      Array.from(actions.querySelectorAll("button")).forEach((bouton) => {
        bouton.disabled = traitementEnCours;
      });

      if (boutonFermer) {
        boutonFermer.disabled = traitementEnCours;
        boutonFermer.setAttribute("aria-disabled", traitementEnCours ? "true" : "false");
      }
    }

    async function ajouterChamp(valeur = "") {
      if (traitementEnCours) return;

      if (liste.querySelectorAll("input[type='email']").length >= limiteEmails) {
        await afficherInformationInvitation("Vous pouvez inviter jusqu’à " + String(limiteEmails) + " personne" + (limiteEmails > 1 ? "s" : "") + " pour cet accès.");
        return;
      }

      const item = document.createElement("li");
      item.className = "lcdp-box-card-listemails__item";

      const input = document.createElement("input");
      input.type = "email";
      input.value = valeur;
      input.placeholder = "Adresse e-mail du membre invité";
      input.autocomplete = "email";
      input.className = "lcdp-box-card-listemails__input";

      item.appendChild(input);
      liste.appendChild(item);
      input.focus();
    }

    function collecterEmailsBox() {
      const emailsSaisis = Array.from(liste.querySelectorAll("input[type='email']"))
        .map((input) => nettoyerEmail(input.value))
        .filter(Boolean);

      const emails = emailsSaisis.filter((email, index, array) => array.indexOf(email) === index);
      const emailInvalide = emails.find((email) => !emailValide(email));

      if (!emails.length) {
        return { emails: [], erreur: "Renseignez au moins une adresse e-mail." };
      }

      if (emailInvalide) {
        return { emails: [], erreur: "Une adresse e-mail est invalide." };
      }

      if (emails.length > limiteEmails) {
        return {
          emails: [],
          erreur: "Votre droit d'invitation est limité à " + String(limiteEmails) + " e-mail" + (limiteEmails > 1 ? "s" : "") + "."
        };
      }

      return { emails, erreur: "" };
    }

    ajouterChamp();

    actions.innerHTML = "";

    const boutonAjouter = creerBoutonInvitationEmails("Ajouter un e-mail", "lcdp-button-secondary", () => ajouterChamp());
    const boutonInviter = creerBoutonInvitationEmails("Inviter", "lcdp-button-primary", async () => {
      if (traitementEnCours) return;

      const collecte = collecterEmailsBox();

      if (collecte.erreur) {
        await afficherInformationInvitation(collecte.erreur);
        return;
      }

      definirTraitementEnCours(true);
      boutonInviter.textContent = "Envoi en cours...";
      afficherMessageEmails("Patientez, l’invitation est en cours d’enregistrement...");

      try {
        console.info("[LCDP invitation] POST /inviter-reservation", {
          idflux: idReservation,
          nbEmails: collecte.emails.length
        });

        const resultat = await posterInvitationReservation(idReservation, collecte.emails);

        console.info("[LCDP invitation] invitation enregistrée", resultat);
        fermerBox(resultat);
      } catch (error) {
        console.error("[LCDP invitation] échec invitation", error);
        definirTraitementEnCours(false);
        boutonInviter.textContent = "Inviter";
        await (error?.profil==="information"?afficherInformationInvitation:afficherErreurInvitation)(error.message || "Impossible d’envoyer l’invitation.");
      }
    });
    const boutonAnnuler = creerBoutonInvitationEmails("Annuler", "lcdp-button-secondary", () => fermerBox(null));

    actions.appendChild(boutonAjouter);
    actions.appendChild(boutonInviter);
    actions.appendChild(boutonAnnuler);

    return new Promise((resolve) => {
      let resolu = false;

      fermerBox = (valeur) => {
        if (traitementEnCours && !valeur) return;
        if (resolu) return;
        resolu = true;
        document.removeEventListener("keydown", gererEchap);
        surface.fermer();
        resolve(valeur || null);
      };

      function gererEchap(event) {
        if (event.key === "Escape" && vueSecondaireAuPremierPlan(conteneur)) {
          event.preventDefault();
          fermerBox(null);
        }
      }

      if (boutonFermer) {
        boutonFermer.addEventListener("click", () => fermerBox(null));
      }

      document.addEventListener("keydown", gererEchap);
    });
  }

  function creerBoutonInvitationEmails(label, style, action) {
    const bouton = document.createElement("button");
    bouton.type = "button";
    bouton.className = "lcdp-button " + (style || "lcdp-button-primary");
    bouton.textContent = label;
    bouton.addEventListener("click", action);
    return bouton;
  }

  function limiteEmailsInvitation() {
    const maxInvit = Number.parseInt(String(etat.maxInvitInvitation || "0"), 10);

    if (Number.isFinite(maxInvit) && maxInvit > 0) {
      return Math.min(maxInvit, 10);
    }

    return 10;
  }

  async function posterInvitationReservation(idflux, emails) {
    if (!ENDPOINT_INVITER_MEMBRE) {
      throw new Error("Le service invitation membre n’est pas configuré.");
    }

    let reponse = null;

    try {
      reponse = await fetch(ENDPOINT_INVITER_MEMBRE + "/inviter-reservation", {
        method: "POST",
        credentials: "include",
        cache: "no-store",
        headers: {
          "Accept": "application/json",
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          idflux,
          emails
        })
      });
    } catch (error) {
      console.error("[LCDP invitation] fetch impossible", error);
      throw new Error("Le service invitation membre est indisponible.");
    }

    const data = await reponse.json().catch(() => null);

    if (reponse.status === 401) {
      redirigerConnexionMembre("inactive");
      throw new Error("Session membre inactive.");
    }

    if (!reponse.ok || !data || !reponseApiOk(data)) {
      throw erreurInvitationApi(reponse,data,messageErreurApi(data, "Impossible d’envoyer l’invitation."));
    }

    return data;
  }

  async function envoyerInvitationReservation(idflux, emails, declencheur) {
    try {
      const data = await posterInvitationReservation(idflux, emails);
      await afficherAlerteInvitationReservation(data.message || "Invitation envoyée.", declencheur, { profil: "information" });
      return data;
    } catch (error) {
      await afficherAlerteInvitationReservation(error.message || "Impossible d’envoyer l’invitation.", declencheur,{profil:error?.profil||"erreur"});
      return null;
    }
  }

  async function confirmerSuppressionPlanning(message, superposition, options = {}) {
    // Validation destructive impossible si la surface interne est indisponible.
    const surface = ouvrirVueSecondairePlanning();
    if (!surface) return false;
    const conteneur = surface.conteneur;
    try {
      conteneur.appendChild(await chargerFragmentObjet("/HTMLBASE/02-dialogue-reference-suppression.html"));
      const dialogue = conteneur.querySelector('[data-lcdp-dialogue-reference="suppression"]');
      const titre = conteneur.querySelector("[data-lcdp-dialogue-titre]");
      const texte = conteneur.querySelector("[data-lcdp-dialogue-message]");
      const conserver = conteneur.querySelector('[data-lcdp-dialogue-action="conserver"]');
      const supprimer = conteneur.querySelector('[data-lcdp-dialogue-action="supprimer"]');
      if (!dialogue || !titre || !texte || !conserver || !supprimer) {
        throw new Error("Dialogue SUPPRESSION incomplet.");
      }
      preparerDialogueDansWrapper(dialogue);
      const mentionInvites = String(message || "").trim();
      titre.textContent = options.titre || ("Annuler cet accès ?" + (mentionInvites ? " " + mentionInvites : ""));
      texte.textContent = options.message || "Ce créneau sera immédiatement libéré et ne pourra pas être récupéré.";
      conserver.textContent = options.conserver || "Conserver";
      supprimer.textContent = options.supprimer || "Oui, annuler";
      titre.tabIndex=-1;titre.focus({preventScroll:true});
      return await new Promise(resolve => {
        let termine = false;
        const fermer = valeur => {
          if (termine) return;
          termine = true;
          document.removeEventListener("keydown", gererClavier);
          surface.fermer();
          resolve(valeur);
        };
        const gererClavier = event => {
          if (!vueSecondaireAuPremierPlan(conteneur)) return;
          if (event.key === "Escape") {
            event.preventDefault();
            fermer(false);
          }
          if (event.key === "Tab") {
            const cible = event.shiftKey ? conserver : supprimer;
            if (document.activeElement === cible) {
              event.preventDefault();
              (event.shiftKey ? supprimer : conserver).focus();
            }
          }
        };
        document.addEventListener("keydown", gererClavier);
        conserver.addEventListener("click", () => fermer(false), {once:true});
        supprimer.addEventListener("click", () => fermer(true), {once:true});
      });
    } catch (error) {
      console.error("Confirmation d’annulation indisponible :", error);
      surface.fermer();
      return false;
    }
  }

  async function traiterAnnulationReservation(boutonAnnuler) {
    const idflux = boutonAnnuler ? String(boutonAnnuler.dataset.id || "").trim() : "";

    if (!idflux) {
      await afficherAlerte("Réservation manquante.");
      return;
    }

    const workflowReservation = boutonAnnuler
      ? boutonAnnuler.closest("[data-lcdp-box-workflow-reservation]")
      : null;

    const reservation = trouverReservationPlanningParId(idflux);

    if (!reservation) {
      if (workflowReservation) {
        await afficherAlerteOkParDessusLightbox("Réservation introuvable.");
      } else {
        await afficherAlerteOk("Réservation introuvable.");
      }
      return;
    }

    if (annulationAccesImpossibleParis(reservation)) {
      await afficherInformationPlanning(
        "Annulation impossible après 14h",
        { titre: "Information", superposition: Boolean(workflowReservation) }
      );
      return;
    }

    const estInvite =
      reservationHorsAbonnementMembre(
        reservation
      );
    const nombreInvites = estInvite ? 0 : nombreInvitesEnvoyesPlanning(reservation);
    const mentionInvites = nombreInvites > 0
      ? "(" + nombreInvites + " invité" + (nombreInvites > 1 ? "s" : "") + ")"
      : "";
    const confirmation = await confirmerSuppressionPlanning(
      mentionInvites,
      Boolean(workflowReservation)
    );

    if (!confirmation) return;

    const texteInitial = boutonAnnuler.textContent;
    boutonAnnuler.disabled = true;
    boutonAnnuler.textContent = "Annulation...";

    try {
      await annulerReservation(idflux);
      await afficherInformationPlanning(
        estInvite
          ? "Votre invite est annulée."
          : "Votre réservation est annulée."
      );
      await chargerReservations();
    } catch (error) {
      boutonAnnuler.disabled = false;
      boutonAnnuler.textContent = texteInitial;
      if(error.information===true) await afficherInformationPlanning(error.message,{superposition:Boolean(workflowReservation)});
      else await afficherAlerte(error.message || "Impossible d’annuler cette réservation.");
    }
  }

  async function annulerReservation(idflux) {
    if (!ENDPOINT_PLANNING_MEMBRE) {
      throw new Error("Le service planning membre n’est pas configuré.");
    }

    const reponse = await fetch(ENDPOINT_PLANNING_MEMBRE + "/annuler-reservation", {
      method: "POST",
      credentials: "include",
      cache: "no-store",
      headers: {
        "Accept": "application/json",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ idflux })
    });

    const data = await reponse.json().catch(() => null);

    if (reponse.status === 401) {
      redirigerConnexionMembre("inactive");
      return null;
    }

    if (!reponse.ok || !data || !reponseApiOk(data)) {
      throw Object.assign(new Error(messageErreurApi(data, "Impossible d’annuler cette réservation.")),{information:Boolean(data && [400,403,409,410,422,429].includes(reponse.status))});
    }

    return data.reservation || null;
  }

  async function verifierAccesReservationPlanning() {
    const blocage = determinerBlocageReservationPlanning(etat.membre || creerEtatMembreFallback());

    if (!blocage) return true;

    await afficherInformationPlanning(blocage,{superposition:Boolean(workflowReservation)});
    return false;
  }

  function determinerBlocageReservationPlanning(membre) {
    const donnees = membre || {};

    if (
      donnees.abonnementAnnuleNonPaye === true ||
      paiementSuspensionDelaiDepasse(donnees.paiementSuspension)
    ) {
      return "Le règlement de cet abonnement est indisponible.";
    }

    if (donnees.abonnementSuspendu === true) {
      return "Votre abonnement est suspendu (non payé).";
    }

    const estAbonne = donnees.sourceApi === true
      ? donnees.abonne === true
      : donnees.abonne === true || membreAbonne();

    if (!estAbonne) {
      return "Vous devez être membre abonné.";
    }

    return "";
  }

  function paiementSuspensionDelaiDepasse(paiement) {
    if (!paiement || typeof paiement !== "object") return false;

    if (
      valeurBooleenneVraie(paiement.delaiPaiementDepasse) ||
      valeurBooleenneVraie(paiement.abonnementAnnuleNonPaye)
    ) {
      return true;
    }

    return false; // La fin du contrat ne rend pas les échéances inexigibles.
  }


  function dateIsoDepuisValeur(value) {
    const texte = String(value || "").trim();
    const match = texte.match(/^(\d{4})-(\d{2})-(\d{2})/);

    if (match) {
      return match[1] + "-" + match[2] + "-" + match[3];
    }

    const date = new Date(texte);

    if (Number.isNaN(date.getTime())) return "";

    return dateHeureParis(date).dateIso;
  }

  function dateHeureParis(date) {
    const morceaux = new Intl.DateTimeFormat("fr-FR", {
      timeZone: "Europe/Paris",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      hourCycle: "h23"
    }).formatToParts(date);

    const valeur = (type) => morceaux.find((item) => item.type === type)?.value || "";

    return {
      dateIso: valeur("year") + "-" + valeur("month") + "-" + valeur("day"),
      heure: Number(valeur("hour") || 0),
      minute: Number(valeur("minute") || 0)
    };
  }

  function construireJoursMois(moisIso) {
    const match = String(moisIso || "").match(/^(\d{4})-(\d{2})-\d{2}$/);
    const maintenant = dateAujourdhuiParis();

    if (!match) {
      return construireJoursMois(debutMois(maintenant));
    }

    const annee = Number(match[1]);
    const mois = Number(match[2]);
    const nombreJours = new Date(annee, mois, 0).getDate();
    const jours = [];

    for (let jour = 1; jour <= nombreJours; jour += 1) {
      jours.push({
        dateIso: annee + "-" + String(mois).padStart(2, "0") + "-" + String(jour).padStart(2, "0"),
        jour
      });
    }

    return jours;
  }

  function obtenirDecalageLundi(dateIso) {
    const match = String(dateIso || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);

    if (!match) return 0;

    const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0);
    const jour = date.getDay();

    return jour === 0 ? 6 : jour - 1;
  }

  function debutMois(dateIso) {
    const texte = String(dateIso || dateAujourdhuiParis()).slice(0, 10);
    const match = texte.match(/^(\d{4})-(\d{2})/);

    if (!match) return debutMois(dateAujourdhuiParis());

    return match[1] + "-" + match[2] + "-01";
  }

  function ajouterMois(dateIso, delta) {
    const match = String(dateIso || "").match(/^(\d{4})-(\d{2})-\d{2}$/);

    if (!match) return debutMois(dateAujourdhuiParis());

    const date = new Date(Number(match[1]), Number(match[2]) - 1 + Number(delta || 0), 1, 12, 0, 0);

    return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-01";
  }

  function formaterMoisAnnee(dateIso) {
    const match = String(dateIso || "").match(/^(\d{4})-(\d{2})-\d{2}$/);

    if (!match) return "";

    const date = new Date(Number(match[1]), Number(match[2]) - 1, 1, 12, 0, 0);

    return date.toLocaleDateString("fr-FR", {
      month: "long",
      year: "numeric"
    });
  }


  function normaliserAbonnementsMembre(source) {
    const aujourdHui = dateAujourdhuiParis();

    return (Array.isArray(source) ? source : [])
      .map((abonnement) => {
        const statutabo = normaliserTexteTechnique(abonnement?.statutabo || abonnement?.statut || "");
        const debut = dateIsoDepuisValeur(abonnement?.debut || abonnement?.debutabo || abonnement?.dateDebut || "");
        let fin = dateIsoDepuisValeur(abonnement?.fin || abonnement?.finabo || abonnement?.dateFin || "");
        const finInitiale = fin;

        /* Un abonnement cancd reste couvert uniquement le jour d'annulation. */
        if (statutabo === "cancd" && fin && fin > aujourdHui) {
          fin = aujourdHui;
        }

        return { debut, fin, finInitiale, statutabo };
      })
      .filter((abonnement) => abonnement.debut && abonnement.fin && abonnement.fin >= abonnement.debut);
  }

  function reservationHorsAbonnementMembre(reservation) {
    return valeurBooleenneVraie(reservation?.invitation);
  }

  function dateDansPeriodeAbonnementMembre(dateIso) {
    const date = String(dateIso || "").trim().slice(0, 10);

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;

    return etat.abonnements.some((abonnement) => {
      return date >= abonnement.debut && date <= abonnement.fin;
    });
  }

  function normaliserTexteTechnique(value) {
    return String(value || "")
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/\s+/g, "");
  }

  // Navigation uniquement entre les mois contenant des accès ou invitations
  // pour la période affichée ; aucun mois intercalaire sans rendez-vous.
  function moisAvecAccesPlanning() {
    return [...new Set(
      filtrerEtTrierReservationsAgenda(etat.reservations)
        .map(reservation => extraireDateFranceReservation(reservation.datebookd))
        .filter(Boolean)
        .map(dateIso => debutMois(dateIso))
    )].sort();
  }

  function moisMinimumPlanning() {
    return moisAvecAccesPlanning()[0] || debutMois(dateAujourdhuiParis());
  }

  function moisMaximumPlanning() {
    const mois = moisAvecAccesPlanning();
    return mois[mois.length - 1] || debutMois(dateAujourdhuiParis());
  }

  function moisDansLimitesPeriodePlanning(moisIso) {
    return moisAvecAccesPlanning().includes(debutMois(moisIso || dateAujourdhuiParis()));
  }

  function moisAdjacentAvecAccesPlanning(direction, moisIso = etat.moisCourant) {
    const mois = moisAvecAccesPlanning();
    const courant = debutMois(moisIso || dateAujourdhuiParis());
    if (direction < 0) return [...mois].reverse().find(value => value < courant) || null;
    return mois.find(value => value > courant) || null;
  }

  function limiterMoisSelonPeriodePlanning(moisIso) {
    const mois = moisAvecAccesPlanning();
    const cible = debutMois(moisIso || dateAujourdhuiParis());
    if (!mois.length) return debutMois(dateAujourdhuiParis());
    if (mois.includes(cible)) return cible;
    return mois.find(value => value > cible) || mois[mois.length - 1];
  }

  function actualiserNavigationMoisPlanning() {
    const calendrier = etat.calendrierMois;
    if (!calendrier) return;
    const precedent = calendrier.querySelector("[data-lcdp-calendrier-mois-prev]");
    const suivant = calendrier.querySelector("[data-lcdp-calendrier-mois-next]");
    if (precedent) {
      const actif = Boolean(moisAdjacentAvecAccesPlanning(-1));
      precedent.disabled = !actif;
      precedent.setAttribute("aria-disabled", String(!actif));
    }
    if (suivant) {
      const actif = Boolean(moisAdjacentAvecAccesPlanning(1));
      suivant.disabled = !actif;
      suivant.setAttribute("aria-disabled", String(!actif));
    }
  }

  function normaliserPlageReservation(reservation) {
    const brut = String(reservation?.plagebookd || reservation?.plage || "")
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[\s_-]+/g, "");

    if (
      brut.includes("plage1") ||
      brut === "1"
    ) {
      return "plage1";
    }

    if (
      brut.includes("plage2") ||
      brut === "2"
    ) {
      return "plage2";
    }

    if (
      brut.includes("plage3") ||
      brut === "3"
    ) {
      return "plage3";
    }

    if (
      brut.includes("plage4") ||
      brut === "4"
    ) {
      return "plage4";
    }

    if (
      brut.includes("plage5") ||
      brut === "5"
    ) {
      return "plage5";
    }

    const date = new Date(
      reservation?.datebookd || ""
    );

    if (!Number.isNaN(date.getTime())) {
      const heure = Number(
        new Intl.DateTimeFormat("fr-FR", {
          timeZone: "Europe/Paris",
          hour: "2-digit",
          hourCycle: "h23"
        }).formatToParts(date).find(part => part.type === "hour")?.value
      );

      if (heure >= 6 && heure < 10) {
        return "plage1";
      }

      if (heure >= 10 && heure < 13) {
        return "plage2";
      }

      if (heure >= 13 && heure < 17) {
        return "plage3";
      }

      if (heure >= 17 && heure < 21) {
        return "plage4";
      }

      return "plage5";
    }

    return "";
  }

  function libellePlage(plage) {
    if (plage === "plage1") {
      return "6 h–10 h";
    }

    if (plage === "plage2") {
      return "10 h–13 h";
    }

    if (plage === "plage3") {
      return "13 h–17 h";
    }

    if (plage === "plage4") {
      return "17 h–21 h";
    }

    if (plage === "plage5") {
      return "21 h–2 h";
    }

    return "plage horaire";
  }

  function nomParcReservation(reservation) {
    const parc = reservation?.parc || {};

    return String(parc.nom || parc.nomparc || reservation?.nomparc || "")
      .trim()
      .replace(/\s+/g, " ");
  }

  function nomParcCourtReservation(reservation) {
    const nom = nomParcReservation(reservation);

    if (!nom) return "";

    return nom.slice(0, 15);
  }

  async function initialiserBandeau() {
    const slot = document.getElementById("lcdp-bandeau-slot");

    if (!slot) return;

    slot.innerHTML = "";

    const bandeau = await chargerFragmentMembre("/ESPACE-MEMBRE/box-bandeau-nav-membre.html");
    slot.appendChild(bandeau);
    appliquerRoutesSite(slot);

    await chargerScriptMembreUneFois("/ESPACE-MEMBRE/box-menu-burger-membre.js");

    if (typeof window.LCDP_initialiserMenuBurgerMembre === "function") {
      await window.LCDP_initialiserMenuBurgerMembre({
        etatMembre: {
          abonne: membreAbonne()
        }
      });
    }
  }

  async function initialiserFooter() {
    const slot = document.getElementById("lcdp-footer-slot");

    if (!slot) return;

    slot.innerHTML = "";

    const footer = await chargerFragmentObjet("/HTMLBASE/02-footer.html");
    slot.appendChild(footer);
    appliquerRoutesSite(slot);
  }

  async function afficherAlertePlanningDansWrapper(message) {
    const surface = ouvrirVueSecondairePlanning();
    if (!surface) return null;
    const conteneur = surface.conteneur;
    try {
      conteneur.appendChild(await chargerFragmentObjet("/HTMLBASE/02-dialogue-reference-erreur.html"));
      const dialogue = conteneur.querySelector('[data-lcdp-dialogue-reference="erreur"]');
      const titre = conteneur.querySelector("[data-lcdp-dialogue-titre]");
      const texte = conteneur.querySelector("[data-lcdp-dialogue-message]");
      const bouton = conteneur.querySelector('[data-lcdp-dialogue-action="fermer"]');
      if (!dialogue || !titre || !texte || !bouton) {
        throw new Error("Structure ERREUR dans wrapper incomplète.");
      }
      preparerDialogueDansWrapper(dialogue);
      titre.textContent = "Erreur";
      texte.textContent = message || "";
      bouton.textContent = "Fermer";
      return await new Promise(resolve => {
        let resolu = false;
        const fermer = valeur => {
          if (resolu) return;
          resolu = true;
          document.removeEventListener("keydown", gererEchap);
          surface.fermer();
          resolve(valeur);
        };
        const gererEchap = event => {
          if (event.key === "Escape" && vueSecondaireAuPremierPlan(conteneur)) {
            event.preventDefault();
            fermer(false);
          }
        };
        bouton.addEventListener("click", () => fermer(true), { once: true });
        dialogue.addEventListener("click", event => {
          if (event.target === dialogue && vueSecondaireAuPremierPlan(conteneur)) {
            fermer(false);
          }
        });
        document.addEventListener("keydown", gererEchap);
        titre.tabIndex=-1;titre.focus({preventScroll:true});
      });
    } catch (error) {
      surface.fermer();
      throw error;
    }
  }

  async function afficherAlerte(message) {
    return afficherAlertePlanningDansWrapper(message);
  }

  async function afficherAlerteOk(message) {
    return afficherAlertePlanningDansWrapper(message);
  }

  async function afficherAlerteOkParDessusLightbox(message) {
    return afficherAlertePlanningDansWrapper(message);
  }

  function chargerCssObjetUneFois(chemin) {
    const valeur = String(chemin || "").trim();
    return valeur ? window.LCDP_chargerCssProprietaireUneFois(construireUrlObjet(valeur)) : Promise.resolve();
  }

  async function chargerFragmentObjet(chemin) {
    const reponse = await fetch(construireUrlObjet(chemin), {
      method: "GET",
      credentials: "omit",
      cache: "no-cache"
    });

    if (!reponse.ok) throw new Error("Fragment OBJET introuvable : " + chemin);

    const html = await reponse.text();
    const template = document.createElement("template");
    template.innerHTML = html.trim();

    return template.content.cloneNode(true);
  }

  async function chargerFragmentMembre(chemin) {
    const reponse = await fetch(construireUrlMembre(chemin), {
      method: "GET",
      credentials: "omit",
      cache: "no-cache"
    });

    if (!reponse.ok) throw new Error("Fragment membre introuvable : " + chemin);

    const html = await reponse.text();
    const template = document.createElement("template");
    template.innerHTML = html.trim();

    return template.content.cloneNode(true);
  }

  function chargerScriptMembreUneFois(chemin) {
    const src = construireUrlMembre(chemin);

    if (document.querySelector(`script[data-lcdp-script="${chemin}"]`)) {
      return Promise.resolve();
    }

    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = src;
      script.defer = true;
      script.dataset.lcdpScript = chemin;
      script.onload = resolve;
      script.onerror = () => reject(new Error("Script membre introuvable : " + chemin));
      document.body.appendChild(script);
    });
  }

  function appliquerRoutesSite(racine = document) {
    racine.querySelectorAll("[data-site-href]").forEach((element) => {
      const chemin = element.dataset.siteHref || "";
      const espace = element.dataset.space || "public";

      element.setAttribute(
        "href",
        espace === "membre" ? construireUrlMembre(chemin) : construireUrlPublic(chemin)
      );
    });

    racine.querySelectorAll("[data-site-src]").forEach((element) => {
      const chemin = element.dataset.siteSrc || "";
      const cheminObjet = chemin.replace(/^\/?OBJET\/?/, "/");
      element.setAttribute("src", construireUrlObjet(cheminObjet));
    });
  }

  function construireEndpointApi(cleModerne, cleLegacy, sousDomaineWorker) {
    const depuisConfig =
      CONFIG_PAGE?.[cleModerne] ||
      CONFIG_PAGE?.[cleLegacy] ||
      "";

    if (depuisConfig) return String(depuisConfig).replace(/\/+$/, "");

    if (typeof CONFIG_PAGE.apiUrl === "function") {
      return CONFIG_PAGE.apiUrl(sousDomaineWorker).replace(/\/+$/, "");
    }

    return "";
  }

  function construireUrlPublic(chemin) {
    const valeur = String(chemin || "");

    if (estUrlExterneOuAncre(valeur)) return valeur;
    if (typeof window.LCDP_urlPublic === "function") return window.LCDP_urlPublic(valeur);
    if (typeof CONFIG_PAGE.publicUrl === "function") return CONFIG_PAGE.publicUrl(valeur);

    return buildUrl(CONFIG_PAGE.publicBaseUrl || CONFIG_PAGE.PUBLIC_BASE || "", valeur);
  }

  function construireUrlMembre(chemin) {
    const valeur = String(chemin || "");

    if (estUrlExterneOuAncre(valeur)) return valeur;
    if (typeof window.LCDP_urlMembre === "function") return window.LCDP_urlMembre(valeur);
    if (typeof CONFIG_PAGE.membreUrl === "function") return CONFIG_PAGE.membreUrl(valeur);

    return buildUrl(
      CONFIG_PAGE.membreBaseUrl ||
      CONFIG_PAGE.MEMBRE_BASE ||
      CONFIG_PAGE.siteBase ||
      "",
      valeur
    );
  }

  function construireUrlObjet(chemin) {
    const valeur = String(chemin || "");

    if (estUrlExterneOuAncre(valeur)) return valeur;
    if (typeof window.LCDP_urlObjet === "function") return window.LCDP_urlObjet(valeur);
    if (typeof CONFIG_PAGE.objetUrl === "function") return CONFIG_PAGE.objetUrl(valeur);

    const objetBase =
      CONFIG_PAGE.objetBaseUrl ||
      CONFIG_PAGE.OBJET_BASE ||
      buildUrl(CONFIG_PAGE.publicBaseUrl || CONFIG_PAGE.PUBLIC_BASE || "", "/OBJET");

    return buildUrl(objetBase, valeur);
  }

  function construireCheminImageParcParDefaut(nomParc, departement) {
    return construireCheminImageParcFichier(nomParc, departement, "card1.webp");
  }

  function construireCheminImageParcFichier(nomParc, departement, fichier) {
    const nom = normaliserSegmentCheminImageParc(nomParc);
    const dptmt = normaliserDepartementCheminImageParc(departement);
    const nomFichier = String(fichier || "").trim();

    if (!nom || !dptmt || !nomFichier) return "";

    return "/IMAG/PARC/" + dptmt + "/" + nom + "/" + nomFichier;
  }

  function normaliserSegmentCheminImageParc(value) {
    // Même normalisation que la galerie Parc de PLANIFIER.
    return String(value || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .replace(/_+/g, "_");
  }

  function normaliserDepartementCheminImageParc(value) {
    const texte = String(value || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim()
      .toUpperCase();

    const corse = texte.match(/(?:^|\b)(2A|2B)(?:$|\b)/);

    if (corse) return corse[1];

    const matchDepartement = texte.match(/\d{1,3}/);
    const departement = matchDepartement ? matchDepartement[0] : "";

    if (/^[1-9]$/.test(departement)) return "0" + departement;

    return departement;
  }

  function construireUrlImageParc(value) {
    const chemin = String(value || "").trim();

    if (!chemin) return "";
    if (estUrlExterneOuAncre(chemin)) return chemin;

    const cheminParc = chemin
      .replace(/^\/?OBJET\/IMAG\/PARC\//i, "/IMAG/PARC/")
      .replace(/^\/?IMAG\/PARC\//i, "/IMAG/PARC/");

    if (cheminParc.startsWith("/IMAG/PARC/")) {
      return construireUrlObjet(cheminParc);
    }

    const cheminObjet = chemin.replace(/^\/?OBJET\/?/, "/");

    return construireUrlObjet(cheminObjet);
  }

  function estUrlExterneOuAncre(chemin) {
    return (
      !chemin ||
      chemin.startsWith("#") ||
      chemin.startsWith("mailto:") ||
      chemin.startsWith("tel:") ||
      chemin.startsWith("http://") ||
      chemin.startsWith("https://") ||
      chemin.startsWith("data:")
    );
  }

  function redirigerConnexionMembre(motif) {
    const separateur = PAGE_CONNEXION_MEMBRE.includes("?") ? "&" : "?";

    window.location.href =
      PAGE_CONNEXION_MEMBRE +
      separateur +
      "source=" +
      encodeURIComponent(SOURCE_PAGE) +
      "&session=" +
      encodeURIComponent(motif || "inactive");
  }

  function lireCookie(nom) {
    return document.cookie
      .split(";")
      .map((cookie) => cookie.trim())
      .find((cookie) => cookie.startsWith(nom + "="))
      ?.split("=")
      .slice(1)
      .join("=") || "";
  }

  function membreAbonne() {
    return Boolean(lireCookie("abonne"));
  }

  function reponseApiOk(data) {
    return data && (data.ok === true || data.success === true);
  }

  function messageErreurApi(resultat, messageDefaut) {
    return resultat && (resultat.message || resultat.error)
      ? String(resultat.message || resultat.error)
      : messageDefaut;
  }

  function valeurBooleenneVraie(valeur) {
    return valeur === true || valeur === "true" || valeur === 1 || valeur === "1";
  }

  function nettoyerBaseUrl(value) {
    return String(value || "").replace(/\/+$/, "");
  }

  function buildUrl(base, path) {
    return nettoyerBaseUrl(base) + "/" + String(path || "").replace(/^\/+/, "");
  }

  // Date en français : aujourd'hui/demain, puis jour seul sur la semaine
  // civile courante (lundi à dimanche), sinon jour + date sans année.
  function formaterDateCourte(dateIso) {
    const dateFranceIso = extraireDateFranceReservation(dateIso);
    if (!dateFranceIso) return "Date non renseignée";

    const aujourdHui = dateAujourdhuiParis();
    if (dateFranceIso === aujourdHui) return "Aujourd’hui";
    if (dateFranceIso === ajouterJoursDateIso(aujourdHui, 1)) return "Demain";

    const dateLocale = new Date(dateFranceIso + "T12:00:00Z");
    const jourSemaine = dateLocale.toLocaleDateString("fr-FR", {
      timeZone: "UTC", weekday: "long"
    });
    const jourAujourdhui = new Date(aujourdHui + "T12:00:00Z").getUTCDay();
    const debutSemaine = ajouterJoursDateIso(aujourdHui, -((jourAujourdhui + 6) % 7));
    const finSemaine = ajouterJoursDateIso(debutSemaine, 6);

    if (dateFranceIso >= debutSemaine && dateFranceIso <= finSemaine) {
      return majusculePremiereLettre(jourSemaine);
    }
    const jourMois = dateLocale.toLocaleDateString("fr-FR", {
      timeZone: "UTC", day: "numeric", month: "long"
    });
    return majusculePremiereLettre(jourSemaine + " " + jourMois);
  }

  // Une plage réservée est une période et non une heure ponctuelle.
  // Le Worker actuel n'expose pas les horaires réduits : ne pas les inventer.
  function formaterPlageAccesReservation(reservation) {
    const plage = normaliserPlageReservation(reservation);
    return plage ? libellePlage(plage).replace(/\s*h\s*/g, "h").replace(/\s*–\s*/g, "–") : "";
  }

  // Horaires réduits depuis le planning canonique du parc, sans nouvel endpoint.
  // Une lecture par parc et par mois ; si le service ne confirme pas la plage,
  // la carte conserve sa plage nominale sans fabriquer de réduction.
  function actualiserHoraireEffectifReservation(reservation, appliquer) {
    if (!ENDPOINT_PLANNING_PARC) return;
    const idparc = String(reservation?.idparc || reservation?.parc?.idparc || "").trim();
    const dateIso = extraireDateFranceReservation(reservation?.datebookd);
    const plage = normaliserPlageReservation(reservation);
    if (!idparc || !dateIso || !plage) return;
    const moisIso = dateIso.slice(0, 7);
    const cleCache = idparc + "|" + moisIso;
    if (!cacheHorairesParcMois.has(cleCache)) {
      const [annee, mois] = moisIso.split("-");
      const url = ENDPOINT_PLANNING_PARC +
        "/planning-parc-mois?idparc=" + encodeURIComponent(idparc) +
        "&annee=" + encodeURIComponent(annee) +
        "&mois=" + encodeURIComponent(Number(mois)) +
        "&contexte=membre";
      const promesse = fetch(url, {
        method: "GET", credentials: "include", cache: "no-store",
        headers: { "Accept": "application/json" }
      }).then(async reponse => {
        if (!reponse.ok) return null;
        const data = await reponse.json().catch(() => null);
        return data?.ok === true && Array.isArray(data.planning) ? data.planning : null;
      }).catch(() => null);
      cacheHorairesParcMois.set(cleCache, promesse);
    }
    cacheHorairesParcMois.get(cleCache).then(planning => {
      const jour = planning?.find(entree => entree.date === dateIso);
      const detail = jour?.plages?.[plage];
      if (!detail?.ouverte) return;
      const debut = formaterHeurePlageEffectif(detail.debut);
      const fin = formaterHeurePlageEffectif(detail.fin);
      if (debut && fin) appliquer(debut + "–" + fin);
    });
  }

  function formaterHeurePlageEffectif(heure) {
    const match = String(heure || "").match(/^(\d{2}):(\d{2})(?::\d{2})?$/);
    if (!match) return "";
    const hh = Number(match[1]);
    const mm = Number(match[2]);
    if (hh > 24 || mm > 59 || (hh === 24 && mm !== 0)) return "";
    return String(hh) + "h" + (mm === 0 ? "" : String(mm).padStart(2, "0"));
  }

  function extraireDateFranceReservation(timestampIso) {
    const date = new Date(timestampIso);

    if (Number.isNaN(date.getTime())) return "";

    const morceaux = new Intl.DateTimeFormat("fr-FR", {
      timeZone: "Europe/Paris",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).formatToParts(date);

    const annee = morceaux.find((item) => item.type === "year")?.value || "";
    const mois = morceaux.find((item) => item.type === "month")?.value || "";
    const jour = morceaux.find((item) => item.type === "day")?.value || "";

    return annee && mois && jour ? annee + "-" + mois + "-" + jour : "";
  }

  function dateAujourdhuiParis() {
    return extraireDateFranceReservation(new Date().toISOString());
  }

  function ajouterJoursDateIso(dateIso, nombreJours) {
    const match = String(dateIso || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);

    if (!match) return "";

    const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + Number(nombreJours || 0)));

    return [
      String(date.getUTCFullYear()).padStart(4, "0"),
      String(date.getUTCMonth() + 1).padStart(2, "0"),
      String(date.getUTCDate()).padStart(2, "0")
    ].join("-");
  }

  function formaterJourMoisDateIso(dateIso) {
    const match = String(dateIso || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);

    if (!match) return "";

    const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0);

    return date.toLocaleDateString("fr-FR", {
      day: "numeric",
      month: "long"
    });
  }

  function formaterHeureReservation(dateIso) {
    const date = new Date(dateIso);

    if (Number.isNaN(date.getTime())) return "";

    const heure = date.toLocaleTimeString("fr-FR", {
      timeZone: "Europe/Paris",
      hour: "2-digit",
      minute: "2-digit"
    });

    return heure.replace(":", "h").replace("h00", "h");
  }

  function majusculePremiereLettre(texte) {
    const valeur = String(texte || "");
    return valeur ? valeur.charAt(0).toUpperCase() + valeur.slice(1) : "";
  }
})();
