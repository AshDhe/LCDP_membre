(() => {
  "use strict";

  const CONFIG_PAGE = window.SITE_CONFIG || {};
  const SOURCE_PAGE = "reserver-membre";
  const DOSSIER_IMAGES_PARC_OBJET = "/IMAG/PARC";
  const NOM_IMAGE_CARD_PARC = "card1.webp";
  const MEDIA_DESCRIPTION_CARD_PARC_TABLETTE_DESKTOP = window.matchMedia("(min-width: 768px)");

  const CLES_PLAGES_AFFICHAGE = [
    "plage1",
    "plage2",
    "plage3",
    "plage4",
    "plage5"
  ];

  const CLES_PLAGES_RESERVATION_ACTUELLES = [
    "plage1",
    "plage2",
    "plage3",
    "plage4",
    "plage5"
  ];


  const ENDPOINT_NOUVELLE_DATE_MEMBRE = construireEndpointApi(
    "workerNouvelleDateMembreUrl",
    "WORKER_NOUVELLE_DATE_MEMBRE_URL",
    "nouvelle-date-membre-api"
  );

  const ENDPOINT_REZABO = construireEndpointApi(
    "workerRezaboUrl", "WORKER_REZABO_URL", "rezabo-api"
  );

  const ENDPOINT_FLUXM = construireEndpointApi(
    "workerFluxmUrl",
    "WORKER_FLUXM_URL",
    "fluxm-api"
  );

  const ENDPOINT_PLANNING_MEMBRE = construireEndpointApi(
    "workerPlanningMembreUrl",
    "WORKER_PLANNING_MEMBRE_URL",
    "planning-membre-api"
  );

  const ENDPOINT_INDEX_MEMBRE = construireEndpointApi(
    "workerIndexMembreUrl",
    "WORKER_INDEX_MEMBRE_URL",
    "index-membre-api"
  );

  const ENDPOINT_DUO_ACTIF = construireEndpointApi(
    "workerMonCompteMembreUrl",
    "WORKER_MON_COMPTE_MEMBRE_URL",
    "mon-compte-membre-api"
  );

  const ENDPOINT_PLANNING_PARC = construireEndpointApi(
    "workerPlanningParcUrl",
    "WORKER_PLANNING_PARC_URL",
    "planning-parc-api"
  );

  const ENDPOINT_PARTAGE_PAGE = construireEndpointApi(
    "workerPartagePageUrl",
    "WORKER_PARTAGE_PAGE_URL",
    "partage-pages-api"
  );

  const ENDPOINT_RESERVER_MEMBRE_IASHIFT = construireEndpointApi(
    "workerReserverMembreIashiftUrl",
    "WORKER_RESERVER_MEMBRE_IASHIFT_URL",
    "reserver-membre-iashift-api"
  );

  const PAGE_CONNEXION_MEMBRE = construireUrlPublic("/ESPACE-PUBLIC/connexion-membre.html");

  const DEBUT_ATTENTE_INITIALE_PLANIFIER = performance.now();
  const DUREE_MIN_ATTENTE_INITIALE_MS = 300;
  let pageInitialisee = false;
  let etatEntreeAboReza = null;
  let promessePlanningGeneral = null;
  let promesseBandeauCommande = Promise.resolve();
  let promesseFooterCommande = Promise.resolve();
  let restaurerPlanningEntreeAboReza = null;
  let retourBoutiqueAboReza = null;
  let origineRetourAboReza = null;
  let contexteRetourCommandePlanning = null;
  // Comme les tunnels autonomes, le parcours commande n'affiche pas la navigation du site.
  let libererCadreCommande = null;
  let libererCadreRezabo = null;
  function afficherCadreCommande(actif) {
    if (!actif && window.LCDP_ABOREZA?.tunnelActif()) return;
    if (actif) {
      if (!libererCadreCommande) libererCadreCommande = window.LCDP_verrouTunnel.activer(document.querySelector(".lcdp-planifier-wrapper"));
    } else {
      libererCadreCommande?.();
      libererCadreCommande = null;
    }
  }
  function retirerOriginePlanningCommande() {
    const etat = {...window.history.state};
    delete etat.lcdpOriginePlanningCommande;
    window.history.replaceState(etat,"",window.location.href);
  }
  function destinationRetourBoutiqueAboReza(vue) {
    return window.LCDP_origineCommande.destination({origine:origineRetourAboReza,vue}) || construireUrlMembre("/ESPACE-MEMBRE/reserver-membre.html");
  }
  function quitterVersBoutiqueAboReza() {
    if (!retourBoutiqueAboReza) {
      if (!window.history.state?.lcdpOriginePlanningCommande) return false;
      window.LCDP_ATTENTE_PLANIFIER?.commencer("Retour au planning d’origine");
      window.location.reload();
      return true;
    }
    window.LCDP_ATTENTE_PLANIFIER?.commencer(origineRetourAboReza === "membre-bienfaiteur" ? "Retour à la page membre bienfaiteur" : origineRetourAboReza === "mes-acces" ? "Retour à Mes accès" : origineRetourAboReza === "mon-compte" ? "Retour à Mon compte" : ["abonnement","tabloabo"].includes(origineRetourAboReza) ? "Retour aux abonnements" : "Retour à la boutique");
    window.location.replace(destinationRetourBoutiqueAboReza(retourBoutiqueAboReza));
    return true;
  }
  let etatMembre = { abonne: false, abonnementSuspendu: false, abonnementAnnuleNonPaye: false, paiementSuspension: null, statudaConnue: false, statuda: null, datenext: null };
  let promessePrechargementConstructeurFicheParc = null;

  const etatIaShift = {
    ouverte: false,
    ouvertureEnCours: false,
    ouvertureNumero: 0,
    confirmationOuvertureEnCours: false,
    fermetureEnCours: false,
    fermerApresAudio: false,
    mediaStream: null,
    peerConnection: null,
    dataChannel: null,
    audio: null,
    sessionInitialisee: false,
    slot: null,
    lightbox: null,
    message: null,
    transcription: null,
    propositions: null,
    boutonMicro: null,
    timerFermeture: null,
    appelsTraites: new Set()
  };

  const panierPlanning = { reservations: [], abonnements: [], donneesConnues: false, calcul: null, generation: 0, selection: null, derniereAction: null };
  let choixPlanningEnCours = false;
  let clicHoraireEnCours = false;
  // Le bouton « Abonnement » ouvre la préparation des dates dans PLANIFIER.
  // Le choix d'une date est ensuite permis pour constituer le panier provisoire.
  let preparationAbonnementPlanifier = false;
  // Duo Actif : lecture et écriture exclusivement via le Worker Mon compte.


  // Reprise courte du contexte de lecture après expiration automatique de session.
  // Aucune réservation, aucun panier et aucune donnée d’authentification n’est stocké.
  const CLE_REPRISE_PLANIFIER = "lcdp_planifier_reprise_expiration_v1";
  const MAX_AGE_REPRISE_PLANIFIER_MS = 2 * 60 * 60 * 1000;
  let enregistrerContextePlanning = () => {};

  function memoriserContextePlanifier(parc, annee, mois) {
    try {
      const idparc = String(parc?.idparc || parc?.id || "").trim();
      sessionStorage.setItem(CLE_REPRISE_PLANIFIER, JSON.stringify({
        date: Date.now(), idparc,
        nom: idparc ? String(parc.nom || parc.nomparc || "").slice(0, 160) : "",
        departement: idparc ? String(parc.dptmt || parc.departement || "").slice(0, 4) : "",
        annee, mois
      }));
    } catch (_) { /* Stockage indisponible : navigation normale. */ }
  }

  function lireReprisePlanifier() {
    const params = new URLSearchParams(window.location.search);
    if (params.get("reprise") !== "expiration") return null;
    // Consommer le signal pour ne pas rejouer la reprise lors d’un rechargement.
    const url = new URL(window.location.href);
    url.searchParams.delete("reprise");
    window.history.replaceState(window.history.state, "", url.href);
    try {
      const brut = sessionStorage.getItem(CLE_REPRISE_PLANIFIER);
      sessionStorage.removeItem(CLE_REPRISE_PLANIFIER);
      if (!brut) return null;
      const donnees = JSON.parse(brut);
      if (!donnees || Date.now() - donnees.date > MAX_AGE_REPRISE_PLANIFIER_MS || donnees.date > Date.now()) return null;
      if (!Number.isInteger(donnees.annee) || !Number.isInteger(donnees.mois) || donnees.mois < 1 || donnees.mois > 12) return null;
      return donnees;
    } catch (_) { return null; }
  }

  const cachePlanningParcLecture = new Map();
  const DUREE_CACHE_PLANNING_LECTURE_MS = 30000;

  const etatPage = {
    departement: "",
    parcs: [],
    reservationsMembre: [],
    abonnementsMembreCalendrier: null,
    templateListeParcs: null,
    templateCardParc: null,
    templateCardParcLight: null,
    templateListeParcsDiaporama: null,
    templateJourMois: null,
    templateHeureJour: null,
    templateShiftDetailParc: null,
    calendrierMoisActif: null,
    planningParcLectureActif: null,
    droitsPlanningParcActifs: null,
    shiftDetailParc: null
  };

  // Le contrôle fonctionnel est désormais propriétaire et transversal aux commandes.
  function situationComptePourCommande(etat) {
    return window.LCDP_controleOuverture?.situation(etat) || "inconnu";
  }

  async function verifierComptePourCommande(onAffiche, etatVerifie = null) {
    const etat = etatVerifie || await chargerEtatMembre();
    const situation = situationComptePourCommande(etat);
    if (situation === "actif") return "autorise";
    let choix;
    if (situation === "impaye") {
      choix = await afficherDialogueInformationPlanifier({
        titre: "Abonnement impayé",
        message: "Vous avez un impayé sur un abonnement. Vous devez le régulariser pour poursuivre.",
        libelleAction: "Payer", valeurAction: "payer", profil: "abonnement-impaye",
        annulable: true, onAffiche
      });
    } else if (situation === "compte-ferme") {
      choix = await afficherDialogueInformationPlanifier({
        titre: "Compte en cours de fermeture", message: null,
        libelleAction: "Réouvrir", valeurAction: "rouvrir", profil: "compte-ferme",
        annulable: true, onAffiche
      });
    } else {
      await afficherDialogueInformationPlanifier({
        titre: situation === "compte-suspendu" ? "Compte suspendu" : "Information",
        message: situation === "compte-suspendu"
          ? "Votre compte est actuellement suspendu. Cette fonctionnalité de commande n’est pas disponible."
          : "Impossible de vérifier que votre compte permet de poursuivre cette commande.",
        libelleAction: "Fermer", onAffiche
      });
    }
    if (choix === "payer" || choix === "rouvrir") {
      const origine = window.LCDP_origineCommande?.lire?.()?.origine;
      const destination = choix === "rouvrir"
        ? "/ESPACE-MEMBRE/mes-informations.html?mode=rouvrir"
        : "/ESPACE-MEMBRE/paiements-en-attente.html?origine=" + (origine === "boutique" ? "boutique" : "planifier");
      window.LCDP_ATTENTE_PLANIFIER?.commencer("Chargement de la page");
      window.location.replace(construireUrlMembre(destination));
      return "navigation_sortie";
    }
    return "bloque";
  }

  window.LCDP_PLANIFIER_ABOREZA = {
    verifierComptePourCommande: onAffiche => {
      const etat = etatEntreeAboReza;
      etatEntreeAboReza = null;
      return verifierComptePourCommande(onAffiche, etat);
    },
    preparerPlanning: assurerPlanningGeneral,
    preparerRetourPlanning: () => Promise.all([assurerPlanningGeneral(), promesseBandeauCommande, promesseFooterCommande]),
    attendreBandeauCommande: () => promesseBandeauCommande,
    statutMembreCommande: () => etatMembre.abonne === true ? "Membre abonné" : "Membre invité",
    allerMois: (cle, options) => etatPage.allerMoisAboReza?.(cle, options),
    actualiser: options => etatPage.actualiserPlanningPrincipal?.(options),
    fermerJour: () => fermerVueChoixPlagePlanifier(),
    hoteBandeau: () => document.body.classList.contains("lcdp-planifier-vue-jour-active")
      ? document.querySelector("#lcdp-planifier-jour-overlay-slot .lcdp-box-calendrier-jour__card") || etatPage.hoteBandeauAboReza
      : etatPage.hoteBandeauAboReza,
    afficherTousLesFiltres: () => {
      for (const type of ['duo', 'famille', 'coach', 'famille-coach']) filtresAccesPlanifier.add(type);
      document.querySelectorAll('.lcdp-planifier-filtre-categorie__input').forEach(input => {
        input.checked = true;
      });
      document.querySelectorAll('[data-lcdp-card-jour-mois-slot][data-autorisation]').forEach(slot => {
        appliquerVisibiliteCategorie(slot, slot.dataset.autorisation);
      });
    },
    alerter: (message, options = {}) => afficherAlerteSuperposee(message, "orange", {
      libelleBouton: options.libelleBouton || "Fermer",
      onAffiche: options.onAffiche
    }),
    informer: (message, options = {}) => afficherDialogueInformationPlanifier({
      titre: options.titre || "Information",
      message,
      libelleAction: options.libelleBouton || "Fermer",
      valeurAction: options.valeurAction ?? "fermer",
      onAffiche: options.onAffiche,
      classe: options.classe || "",
      lignes: options.lignes
    }),
    ouvrirEtatCivilCommande: async (compte, enregistrer, creerAttente) => {
      await chargerScriptMembreUneFois("/ESPACE-MEMBRE/mes-informations.js");
      if (typeof window.LCDP_ouvrirDialogueEtatCivilCommande !== "function") throw Error("Dialogue état civil indisponible.");
      return window.LCDP_ouvrirDialogueEtatCivilCommande(compte, enregistrer, creerAttente);
    },
    ouvrirAdresseFacturation: async (compte, creerAttente) => {
      await chargerScriptMembreUneFois("/ESPACE-MEMBRE/mes-informations.js");
      if (typeof window.LCDP_ouvrirDialogueAdresseFacturationMembre !== "function") throw Error("Dialogue adresse de facturation indisponible.");
      return window.LCDP_ouvrirDialogueAdresseFacturationMembre(compte, creerAttente);
    },
    choisirPrivileges: options => afficherChoixPrivilegesPlanifier(options),
    confirmerPrivileges: () => afficherChoixPrivilegesPlanifier({ confirmation: true }),
    confirmerAnnulationPanier: options => afficherConfirmationSuppressionPanier(options),
    viderCache: () => cachePlanningParcLecture.clear(),
    choisirParc: () => ouvrirFiltreParcPlanifier(),
    ouvrirCatalogueParcs: ouvrirCatalogueParcsPlanifier,
    retourBoutique: quitterVersBoutiqueAboReza,
    afficherCadreCommande,
    changerMode: actif => {
      if (actif) {
        revenirModeAccesPlanifier();
        restaurerPlanningEntreeAboReza?.();
      }
      preparationAbonnementPlanifier = Boolean(actif);
      document.body.classList.toggle("lcdp-planifier-commande-active", preparationAbonnementPlanifier);
      afficherEtatMembre(etatMembre);
      etatPage.actualiserIndicateursPlanningGeneral?.();
    }
  };

  let attenteListeParcs = null;
  let navigationParcs = null;
  // Résultats d'alerte : conservés uniquement tant que ce tunnel reste ouvert.
  let resultatsAlerteActifs = null;
  let resultatsExpressActifs = null;
  let scrollResultatsExpress = 0;
  let ouvertureExpressEnCours = false;
  // Un seul calendrier mensuel persistant pour tout le tunnel PLANIFIER.
  let selectionnerParcPlanningPrincipal = null;
  let retourListePlanningVisuel = false;
  let jourDirectPlanningVisuel = false;
  // Le choix rapide des jours reste disponible dans le code pour une reprise ultérieure.
  const CHOIX_DATE_RAPIDE_PLANIFIER_ACTIF = false;
  let choixDatePlanningVisuelEnCours = false;
  let scrollListePlanningVisuel = 0;
  let entreePlanningVisuel = false;
  let ancreChangementParc = null;

  function restaurerAncreChangementParc() {
    const ancre = ancreChangementParc;
    if (!ancre) return;
    ancreChangementParc = null;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (navigationParcs || !ancre.bouton.isConnected) return;
      const decalage = ancre.bouton.getBoundingClientRect().top - ancre.scroller.getBoundingClientRect().top - ancre.position;
      ancre.scroller.scrollTop += decalage;
      ancre.bouton.focus({preventScroll:true});
    }));
  }

  // Le mois et le jour prennent la même ancre haute dans le wrapper commun.
  function alignerHautPlanning() {
    document.querySelector(".lcdp-planifier-wrapper > .lcdp-site-main")?.scrollTo?.(0, 0);
  }

  function masquerListePlanningVisuel() {
    const vue = document.getElementById("lcdp-planifier-parcs-vue");
    if (vue) vue.hidden = true;
    document.body.classList.remove("lcdp-planifier-vue-parcs-active");
  }

  function restaurerListePlanningVisuel() {
    const vue = document.getElementById("lcdp-planifier-parcs-vue");
    if (!navigationParcs || !vue) return false;
    vue.hidden = false;
    document.body.classList.add("lcdp-planifier-vue-parcs-active");
    retourListePlanningVisuel = false;
    jourDirectPlanningVisuel = false;
    const scroller = document.querySelector(".lcdp-planifier-wrapper .lcdp-site-main");
    scroller?.scrollTo?.(0, scrollListePlanningVisuel);
    return true;
  }

  function dateDecaleePlanningVisuel(dateIso, delta) {
    const date = new Date(dateIso + "T12:00:00Z");
    date.setUTCDate(date.getUTCDate() + delta);
    return date.toISOString().slice(0, 10);
  }

  // Référence commune au choix rapide et à la navigation journalière.
  function libelleDatePlanningVisuel(dateIso, aujourdHui = dateAujourdhuiIso()) {
    const date = new Date(dateIso + "T12:00:00Z");
    if (Number.isNaN(date.getTime())) return dateIso;
    const index = Math.round((date - new Date(aujourdHui + "T12:00:00Z")) / 86400000);
    if (index >= 0 && index < 3) return ["Aujourd’hui", "Demain", "Après-demain"][index];
    const jour = new Intl.DateTimeFormat("fr-FR", {
      timeZone: "Europe/Paris", weekday: "long"
    }).format(date);
    return jour.charAt(0).toUpperCase() + jour.slice(1) + " " + dateIso.slice(8, 10) + "/" + dateIso.slice(5, 7);
  }

  function motifRefusDatePlanningVisuel(dateIso, droits) {
    if (dateIso < dateAujourdhuiIso()) return "Cette journée est passée.";
    if (window.LCDP_ABOREZA?.actif()) return window.LCDP_ABOREZA.datePossible(dateIso)
      ? "" : "Cette date est en dehors de la période de planification de votre commande.";
    if (!/^\d{4}-\d{2}$/.test(String(droits?.moisMaximum || ""))) return "Vos droits de consultation du planning ne sont pas disponibles.";
    if (dateIso.slice(0, 7) > droits.moisMaximum) return "Cette date dépasse votre horizon de consultation du planning.";
    return "";
  }

  // ACCP_DL : décision et message fournis par RÉZABO depuis Règles Admin.
  // La consultation du calendrier reste distincte d'une nouvelle planification.
  function motifRefusAccpDl(dateIso, droits) {
    const regle = droits?.accpDl;
    const iso = /^\d{4}-\d{2}-\d{2}$/;
    if (!regle || !iso.test(String(regle.dateParis || "")) ||
        !iso.test(String(regle.premiereDatePlanifiable || "")) ||
        !Number.isInteger(regle.heureLimite) || regle.heureLimite < 0 || regle.heureLimite > 24 ||
        typeof regle.message !== "string" || !regle.message.trim()) {
      return "Le contrôle de l’heure limite de planification est indisponible.";
    }
    return dateIso < regle.premiereDatePlanifiable ? regle.message : "";
  }

  function dateConsultablePlanningVisuel(dateIso, droits) {
    return !motifRefusDatePlanningVisuel(dateIso, droits);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialiserPage);
  } else {
    initialiserPage();
  }

  async function initialiserPage() {
    if (window.LCDP_retourPaiementRedirige) return;
    if (pageInitialisee) return;
    pageInitialisee = true;
    // L'origine de commande est un identifiant interne, jamais une URL libre.
    // Le marqueur reste dans l'URL de l'entrée courante jusqu'à sa fermeture.
    const entreeCommande = new URL(window.location.href);
    const sourceCommande = entreeCommande.searchParams.get("origine");
    const modeCommande = entreeCommande.searchParams.get("mode");
    const entreeRecherche = modeCommande === "recherche-enregistree";
    const retourRecherche = entreeRecherche ? destinationOriginePlanning(sourceCommande) : null;
    // Le jeton reste dans le fragment, jamais dans la requête GET du site.
    const invitationParams = new URLSearchParams(entreeCommande.hash.slice(1));
    const invitationBienfaiteur = sourceCommande === "membre-bienfaiteur" && modeCommande === "aboreza" &&
      invitationParams.has("invitation_bienfaiteur") ? invitationParams.get("invitation_bienfaiteur") : null;
    // Le premier retour bancaire est traité normalement ; un rafraîchissement quitte le conteneur.
    if (entreeCommande.searchParams.get("paiement")==="retour" && window.LCDP_origineCommande.rafraichissement() && window.LCDP_origineCommande.quitter()) return;
    const sourceExterne = sourceCommande === "membre-bienfaiteur" || sourceCommande === "boutique" ||
      ["tabloabo","abonnement","mes-acces","mon-compte","accueil-public","accueil-membre","accessoires-acces","accessoires-cadeau"].includes(sourceCommande);
    if (sourceExterne && !entreeCommande.searchParams.has("paiement") &&
        (modeCommande === "aboreza" || !modeCommande)) {
      origineRetourAboReza = sourceCommande;
      retourBoutiqueAboReza = sourceCommande === "membre-bienfaiteur" || entreeCommande.searchParams.get("vue") === "dfa" ? "dfa" : "abonnement";
      const navigation = performance.getEntriesByType?.("navigation")?.[0]?.type;
      if (invitationBienfaiteur === null && (entreeCommande.searchParams.get("tunnel") === "aboreza" || !modeCommande || navigation === "reload")) {
        quitterVersBoutiqueAboReza();
        return;
      }
      entreeCommande.searchParams.set("tunnel","aboreza");
      window.history.replaceState(window.history.state,"",entreeCommande.href);
    }
    // Une commande lancée dans PLANIFIER conserve le contexte de lecture, pas son panier.
    if (!sourceExterne && window.history.state?.lcdpOriginePlanningCommande) {
      contexteRetourCommandePlanning = window.history.state.lcdpOriginePlanningCommande;
      retirerOriginePlanningCommande();
    }
    if (!sourceExterne && entreeCommande.searchParams.get("reprise")==="commande") {
      contexteRetourCommandePlanning=window.LCDP_origineCommande.lire()?.planning||null;
      for(const k of ["reprise","origine","anneeOrigine","moisOrigine","parcOrigine","departementOrigine","vue"])
        entreeCommande.searchParams.delete(k);
      window.history.replaceState(window.history.state,"",entreeCommande.href);
    }
    // Compatibilité des anciens liens boutique : aucun calendrier à initialiser.
    if (new URL(window.location.href).searchParams.get("mode") === "impaye") {
      window.location.replace(construireUrlMembre("/ESPACE-MEMBRE/paiements-en-attente.html?origine=boutique"));
      return;
    }
    document.addEventListener("click", gererClicDocument);
    document.body.classList.add("lcdp-page-reserver");

    if (modeCommande === "aboreza" || (entreeCommande.searchParams.get("paiement") === "retour" && entreeCommande.searchParams.has("idpanier"))) afficherCadreCommande(true);
    // Les éléments non indispensables ne retardent pas l'affichage du calendrier.
    const entreeBienfaiteurDirecte = modeCommande === "aboreza" && sourceExterne &&
      sourceCommande !== "tabloabo" && (sourceCommande === "membre-bienfaiteur" || entreeCommande.searchParams.get("vue") === "dfa");
    const bandeauPret = initialiserBandeau(entreeBienfaiteurDirecte).catch(erreur => {
      console.warn("Bandeau indisponible sur la page Planifier.", erreur);
    });
    const footerPret = entreeBienfaiteurDirecte ? Promise.resolve() : initialiserFooter().catch(erreur => {
      console.warn("Footer indisponible sur la page Planifier.", erreur);
    });
    promesseBandeauCommande = bandeauPret;
    promesseFooterCommande = footerPret;
    const urlEntree = new URL(window.location.href);
    const entreeAboReza = urlEntree.searchParams.get("mode") === "aboreza";
    origineRetourAboReza = urlEntree.searchParams.get("origine");
    const entreeTabloabo = entreeAboReza && origineRetourAboReza === "tabloabo";
    if (entreeTabloabo) {
      retourBoutiqueAboReza = "abonnement";
    } else if (["membre-bienfaiteur","boutique","abonnement","mes-acces","mon-compte","accueil-public","accueil-membre","accessoires-acces","accessoires-cadeau"].includes(origineRetourAboReza)) {
      retourBoutiqueAboReza = origineRetourAboReza === "membre-bienfaiteur" || urlEntree.searchParams.get("vue") === "dfa" ? "dfa" : "abonnement";
    }
    let observerEntree = null;
    const revelerEntree = () => {
      observerEntree?.disconnect();
      // Tant que l’écran n’est pas prêt, une relance conserve le mode ABO-RÉZA.
      if (entreeAboReza) {
        const url = new URL(window.location.href);
        if (url.searchParams.get("mode") === "aboreza" && !retourBoutiqueAboReza) {
          url.searchParams.delete("mode");
          url.searchParams.delete("vue");
          window.history.replaceState(window.history.state,"",url.href);
        }
      }
      document.documentElement.classList.add("lcdp-planifier-pret");
      document.getElementById("lcdp-planifier-attente-initiale")?.remove();
    };
    const quitterEntreeAboReza = destination => {
      window.LCDP_ATTENTE_PLANIFIER?.commencer("Chargement de la page");
      window.location.replace(destination);
    };
    if (entreeAboReza) {
      document.getElementById("lcdp-planifier-attente-initiale")?.setAttribute("aria-label","Chargement des abonnements");
      // La grille reste disponible techniquement, mais jamais visible avant le catalogue.
      const elements = [...document.querySelectorAll(".lcdp-planifier-wrapper .lcdp-page-header, #lcdp-planifier-calendrier-slot")];
      const anciens = elements.map(element => [element,element.hidden]);
      elements.forEach(element => {element.hidden=true;});
      restaurerPlanningEntreeAboReza = () => {
        anciens.forEach(([element,hidden]) => {element.hidden=hidden;});
        restaurerPlanningEntreeAboReza=null;
      };
    }

    try {
      // PLANIFIER lui-même exige un compte actif, avant toute lecture de planning.
      // Le cadre de consultation garde sa navigation ; seuls les sous-tunnels la masquent.
      const etat = await chargerEtatMembre();
      if (invitationBienfaiteur !== null && !etat.sessionConfirmee) {
        redirigerConnexionMembre("inactive");
        return;
      }
      if (situationComptePourCommande(etat) !== "actif") {
        const main = document.querySelector(".lcdp-planifier-wrapper > .lcdp-site-main");
        if (main) { main.hidden = true; main.inert = true; }
        const resultat = await verifierComptePourCommande(revelerEntree, etat);
        if (resultat !== "navigation_sortie") {
          if (retourRecherche) { quitterEntreeAboReza(retourRecherche); return; }
          quitterEntreeAboReza(retourBoutiqueAboReza
            ? destinationRetourBoutiqueAboReza(retourBoutiqueAboReza)
            : construireUrlMembre("/ESPACE-MEMBRE/accueil-membre.html"));
        }
        return;
      }
      etatMembre = etat;
      if (entreeRecherche) {
        await ouvrirRechercheEnregistreeDepuisPlanning(entreeCommande, etat, retourRecherche, revelerEntree);
        return;
      }
      if (entreeBienfaiteurDirecte) {
        if(invitationBienfaiteur !== null) {
          if(!/^[a-f0-9]{64}$/.test(invitationBienfaiteur))throw window.LCDP_notificationsCommande.information("Ce lien de souscription est invalide ou a expiré.");
          const endpoint=construireEndpointApi("workerAboRezaUrl","WORKER_ABOREZA_URL","aboreza-api");
          if(!endpoint)throw Error("Service d’invitation indisponible.");
          const r=await fetch(endpoint+"/bienfaiteur/invitation",{method:"POST",credentials:"include",cache:"no-store",headers:{"Content-Type":"application/json",Accept:"application/json"},body:JSON.stringify({token:invitationBienfaiteur}),signal:AbortSignal.timeout(15000)});
          if(r.status===401){redirigerConnexionMembre("inactive");return;}
          const d=await r.json().catch(()=>null);
          if(!r.ok||d?.success!==true)throw window.LCDP_notificationsCommande.erreurServeur(r,d,d?.message||"Invitation non confirmée.");
          const propre=new URL(window.location.href);
          const fragment=new URLSearchParams(propre.hash.slice(1));fragment.delete("invitation_bienfaiteur");propre.hash=fragment.toString();
          window.history.replaceState(window.history.state,"",propre.href);
          window.LCDP_effacerRetourMembre?.();
        }
        // Entrée COMMANDE directe dans le wrapper commun, sans données de planning.
        const verifierEcran = () => {
          if (document.querySelector("#lcdp-aboreza-workflow-slot:not([hidden]) > [data-lcdp-box-workflow-commande], #lcdp-planifier-dialogues-slot [data-lcdp-dialogue-reference], #lcdp-lightbox-slot [data-lcdp-dialogue-reference]")) revelerEntree();
        };
        observerEntree = new MutationObserver(verifierEcran);
        observerEntree.observe(document.querySelector(".lcdp-planifier-wrapper"),{childList:true,subtree:true,attributes:true,attributeFilter:["hidden"]});
        etatEntreeAboReza = etat;
        try {
          const resultat = await ouvrirAbonnementDepuisPlanning({origine:"bienfaiteur"});
          if (resultat !== "navigation_paiement" && resultat !== "navigation_sortie") quitterVersBoutiqueAboReza();
        } finally {
          etatEntreeAboReza = null;
          observerEntree?.disconnect();
        }
        return;
      }
      // Une entrée directe dans le tunnel n'a pas besoin du calendrier ni du footer.
      // Le planning est construit une seule fois, à la transition vers les accès ou au retour.
      if (!entreeAboReza) await assurerPlanningGeneral();
      if (entreeAboReza) {
        const verifierEcran = () => {
          if (document.querySelector("#lcdp-aboreza-workflow-slot:not([hidden]) > [data-lcdp-box-workflow-commande], #lcdp-aboreza-workflow-slot:not([hidden]) > [data-lcdp-box-formulaire-page], #lcdp-planifier-dialogues-slot [data-lcdp-dialogue-reference], #lcdp-lightbox-slot [data-lcdp-dialogue-reference]")) revelerEntree();
        };
        observerEntree = new MutationObserver(verifierEcran);
        observerEntree.observe(document.querySelector(".lcdp-planifier-wrapper"),{childList:true,subtree:true,attributes:true,attributeFilter:["hidden"]});
        verifierEcran();
      } else {
        // L'entrée visuelle ordinaire présente les parcs, pas la grille vierge.
        entreePlanningVisuel = !urlEntree.search && !contexteRetourCommandePlanning && !lireReprisePlanifier();
        if (urlEntree.searchParams.get("mode")==="duo-actif") {
          await proposerDuoActif(null,{onAffiche:revelerEntree});
          const propre=new URL(window.location.href);
          propre.searchParams.delete("mode");
          propre.searchParams.delete("origine");
          window.history.replaceState(window.history.state,"",propre.href);
        } else if (entreePlanningVisuel) await ouvrirFiltreParcPlanifier();
        if(!["express","alerte","ia"].includes(urlEntree.searchParams.get("mode")))masquerAttenteInitialePlanifier();
      }
      // Ouverture directe du catalogue ABO-RÉZA depuis un droit membre vérifié.
      // La vue COMMANDE alterne avec PLANNING dans le wrapper commun.
      const urlOuverture = urlEntree;
      if (entreeAboReza) {
        const retourExterne = Boolean(retourBoutiqueAboReza);
        const vueRetour = !entreeTabloabo && urlOuverture.searchParams.get("vue") === "dfa" ? "dfa" : "abonnement";
        const formuleDemandee = urlOuverture.searchParams.get("formule");
        const formuleSouhaitee = entreeTabloabo && ["1J","1M","3M","5M","1A","12M"].includes(formuleDemandee)
          ? (formuleDemandee === "1A" ? "12M" : formuleDemandee) : null;
        const refusAbonnement=window.LCDP_controleOuverture.refusFonctionnalite(etatMembre,"abonnement");
        const bienfaiteur = retourExterne && vueRetour === "dfa";
        const compteActif = situationComptePourCommande(etatMembre) === "actif";
        if (!compteActif) {
          const resultat = await ouvrirAbonnementDepuisPlanning({ origine: bienfaiteur ? "bienfaiteur" : "sans_abonnement", ...(formuleSouhaitee ? {formuleSouhaitee} : {}) }, etatMembre);
          if (resultat === "navigation_paiement" || resultat === "navigation_sortie") return;
        } else if (!bienfaiteur && refusAbonnement) {
          await afficherDialogueInformationPlanifier(refusAbonnement);
        } else {
          const resultat = await ouvrirAbonnementDepuisPlanning({ origine: bienfaiteur ? "bienfaiteur" : "sans_abonnement", ...(formuleSouhaitee ? {formuleSouhaitee} : {}) }, etatMembre);
          if (resultat === "navigation_paiement" || resultat === "navigation_sortie") return;
          if (retourExterne && !window.LCDP_ABOREZA?.tunnelActif()) {
            quitterEntreeAboReza(destinationRetourBoutiqueAboReza(vueRetour));
            return;
          }
        }
        // Seule la fin du tunnel autorise un retour à la source. Une reprise
        // encore active conserve sa vue COMMANDE ou son planning de garantie.
        if (retourExterne && !window.LCDP_ABOREZA?.tunnelActif()) {
          quitterEntreeAboReza(destinationRetourBoutiqueAboReza(vueRetour));
          return;
        }
        if (window.LCDP_ABOREZA?.tunnelActif()) {
          revelerEntree();
          return;
        }
        await Promise.all([assurerPlanningGeneral(), bandeauPret, footerPret]);
        restaurerPlanningEntreeAboReza?.();
        if (!window.LCDP_ABOREZA?.tunnelActif()) afficherCadreCommande(false);
        revelerEntree();
      }
      // RECHERCHE EXPRESS : même wrapper et mêmes fiches, liste conservée.
      if(new URL(window.location.href).searchParams.get("mode")==="express"){
        resultatsExpressActifs=window.LCDP_alerteNavigation?.lireExpress?.()||null;
        if(resultatsExpressActifs){
          resultatsAlerteActifs=resultatsExpressActifs.parcs;
          document.body.classList.add("lcdp-planifier-origine-alerte","lcdp-planifier-origine-express");
          await ouvrirFiltreParcPlanifier();
          revelerEntree();
        }else{
          await afficherDialogueInformationPlanifier({onAffiche:revelerEntree,titre:"Recherche express",message:"Les résultats ne sont plus disponibles. Relancez une recherche depuis PLANIFIER."});
          window.location.replace(construireUrlMembre("/ESPACE-MEMBRE/accueil-membre.html"));return;
        }
      }
      // ALERTE PLANIFIER réutilise le diaporama des parcs déjà présent.
      if(new URL(window.location.href).searchParams.get("mode")==="alerte"){
        const urlSansMode=new URL(window.location.href);
        urlSansMode.searchParams.delete("mode");
        window.history.replaceState(window.history.state,"",urlSansMode.href);
        const parcs=window.LCDP_alerteNavigation?.consommerResultats?.();
        if(parcs){
          resultatsAlerteActifs=parcs;
          document.body.classList.add("lcdp-planifier-origine-alerte");
          await ouvrirFiltreParcPlanifier();
          revelerEntree();
        } else {
          await afficherDialogueInformationPlanifier({onAffiche:revelerEntree,
            titre: "Résultats de l’alerte",
            message: "Les résultats de l'alerte ne sont plus disponibles. Relancez l'alerte depuis l'accueil membre."
          });
        }
      }
      // Compatibilité des liens directs vers la recherche IA.
      const parametresPlanifier = new URL(window.location.href);
      if (parametresPlanifier.searchParams.get("mode") === "ia") {
        parametresPlanifier.searchParams.delete("mode");
        window.history.replaceState(window.history.state, "", parametresPlanifier.href);
        const autoriseIa = !window.LCDP_controleOuverture.refusFonctionnalite(etatMembre,"planifier-ia") &&
          etatMembre.abonnementAnnuleNonPaye !== true;
        if (autoriseIa) {
          await demanderOuvertureRechercheIaShift(revelerEntree);
        } else {
          await afficherDialogueInformationPlanifier({onAffiche:revelerEntree,
            titre: "Recherche avec l’IA",
            message: "La recherche avec l’IA est réservée aux abonnements permanents 1A, 11M et 10M."
          });
        }
      }

      // L'initialisation du burger dépend du bandeau, mais pas l'affichage du planning.
      bandeauPret.then(() => actualiserBurgerMembre(etatMembre.abonne))
        .catch(erreur => console.warn("Menu burger indisponible.", erreur));
      // Préparer les parcs en arrière-plan, sans retarder le planning général.
      if(!resultatsAlerteActifs)prechargerListeParcsPlanifier();
      const contexteAReprendre = contexteRetourCommandePlanning || lireReprisePlanifier();
      if (contexteAReprendre && !resultatsExpressActifs) {
        reprendreContextePlanifier(contexteAReprendre).catch(error => {
          console.warn("Reprise du parc indisponible ; calendrier conservé.", error);
        });
      }
    } catch (erreur) {
      console.error("Erreur ouverture du planning général :", erreur);
      if (entreeAboReza) {
        if(erreur?.profil==="information")await window.LCDP_PLANIFIER_ABOREZA.informer(erreur.message,{onAffiche:revelerEntree});
        else await afficherAlerteSuperposee(erreur.message || "Impossible d’ouvrir les abonnements.", "orange", {onAffiche:revelerEntree});
        if (retourBoutiqueAboReza) {
          quitterEntreeAboReza(destinationRetourBoutiqueAboReza(retourBoutiqueAboReza));
          return;
        }
        restaurerPlanningEntreeAboReza?.();
        if (!window.LCDP_ABOREZA?.tunnelActif()) afficherCadreCommande(false);
        revelerEntree();
      } else {
        masquerAttenteInitialePlanifier();
        await afficherAlerte(erreur.message || "Impossible d’ouvrir le planning.");
        if(retourRecherche)window.location.replace(retourRecherche);
      }
    }
  }

  // Origine de navigation PLANIFIER : identifiant interne, jamais une URL libre.
  function destinationOriginePlanning(origine) {
    const destinations = {
      "mon-compte": "/ESPACE-MEMBRE/mes-informations.html#lcdp-compte-alertes-liste",
      "accueil-membre": "/ESPACE-MEMBRE/accueil-membre.html",
      "mes-acces": "/ESPACE-MEMBRE/planning-membre.html"
    };
    return Object.prototype.hasOwnProperty.call(destinations, origine)
      ? construireUrlMembre(destinations[origine]) : null;
  }

  async function ouvrirRechercheEnregistreeDepuisPlanning(url, etat, destination, reveler) {
    const quitter=()=>window.location.replace(destination||construireUrlMembre("/ESPACE-MEMBRE/reserver-membre.html"));
    const section=document.querySelector("[data-lcdp-workflow-planning]");
    if(section)section.hidden=true;
    const idalerte=url.searchParams.get("idalerte");
    await chargerScriptMembreUneFois("/ESPACE-MEMBRE/alerte-planifier-formulaire.js");
    if(typeof window.LCDP_ouvrirFormulaireAlertePlanifier!=="function")throw Error("Formulaire de recherche indisponible.");
    const resultat=await window.LCDP_ouvrirFormulaireAlertePlanifier({
      idalerte,origine:url.searchParams.get("origine")||"planifier",onAffiche:reveler,onFermer:quitter,
      onEnregistre:async()=>{
        await afficherDialogueInformationPlanifier({titre:"Recherche enregistrée",message:idalerte?"La recherche a été modifiée et enregistrée.":"La recherche a été enregistrée."});
        quitter();
      }
    });
    if(resultat!=="autorise"&&resultat!=="navigation_sortie"){
      await assurerPlanningGeneral();
      if(section)section.hidden=false;
      reveler();
    }
  }

  async function reprendreContextePlanifier(contexte) {
    if (!Number.isInteger(contexte.annee) || !Number.isInteger(contexte.mois) || contexte.mois < 1 || contexte.mois > 12) return;
    if (!contexte.idparc) {
      const now = new Intl.DateTimeFormat("fr-FR",{timeZone:"Europe/Paris",year:"numeric",month:"2-digit"}).formatToParts(new Date());
      const moisCourant = Number(now.find(p=>p.type==="year").value)*12+Number(now.find(p=>p.type==="month").value);
      if (contexte.annee*12+contexte.mois>=moisCourant)
        await etatPage.allerMoisAboReza?.(contexte.annee+"-"+String(contexte.mois).padStart(2,"0"));
      return;
    }
    if (!contexte.departement || !ENDPOINT_NOUVELLE_DATE_MEMBRE) return;
    const url = ENDPOINT_NOUVELLE_DATE_MEMBRE + "/departement?dptmt=" + encodeURIComponent(contexte.departement);
    const reponse = await fetch(url, {
      method: "GET", credentials: "include", cache: "no-store", headers: { Accept: "application/json" }
    });
    if (reponse.status === 401) { redirigerConnexionMembre("inactive"); return; }
    const data = await reponse.json().catch(() => null);
    if (!reponse.ok || !data || !reponseApiOk(data)) return;
    const parc = normaliserParcsPlanifier(data.parcs).find(
      element => String(element.idparc || element.id || "") === contexte.idparc
    );
    if (!parc) return;
    await etatPage.reprendrePlanning?.(contexte, parc);
  }

  function masquerAttenteInitialePlanifier() {
    const attente = document.getElementById("lcdp-planifier-attente-initiale");
    const planning = document.querySelector("#lcdp-planifier-calendrier-slot [data-lcdp-box-calendrier-mois]");
    // Ne jamais découvrir les textes de la page avant que la grille soit montée.
    // En cas d'erreur, l'alerte doit rester utilisable : le catch révèle alors la page.
    if (!planning) {
      document.documentElement.classList.add("lcdp-planifier-pret");
      attente?.remove();
      return;
    }
    const restant = Math.max(0, DUREE_MIN_ATTENTE_INITIALE_MS - (performance.now() - DEBUT_ATTENTE_INITIALE_PLANIFIER));
    window.setTimeout(() => {
      window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
        document.documentElement.classList.add("lcdp-planifier-pret");
        attente?.remove();
      }));
    }, restant);
  }

  // Filtres d'affichage : les catégories ne valent pas autorisation de réserver.
  const filtresAccesPlanifier = new Set(["duo", "famille", "coach", "famille-coach"]);
  let filtreParcOuvert = false;
  let parcInitialise = false;
  // Les fragments d'une liste sont préparés une seule fois et clonés à l'utilisation.
  const cacheFragmentsListeParcs = new Map();
  const CHEMINS_FRAGMENTS_LISTE_PARCS = [
    "/HTMLBASE/04-liste-card.html",
    "/HTMLBASE/04-card-parc.html",
    "/HTMLBASE/04-card-parc-light.html",
    "/HTMLBASE/04-liste-card-diaporama.html",
    "/HTMLBASE/04-shift-detail-parc.html",
    "/HTMLBASE/04-card-jour-in-calendrier-mois.html",
    "/HTMLBASE/04-card-heure-in-calendrier-jour.html",
    "/HTMLBASE/04-commande-bar.html"
  ];
  let promesseDonneesParcsMembre = null;
  let promesseReservationsListeParcs = null;

  function chargerFragmentListeParcs(chemin) {
    if (!cacheFragmentsListeParcs.has(chemin)) {
      const promesse = chargerFragmentObjet(chemin).catch(erreur => {
        cacheFragmentsListeParcs.delete(chemin);
        throw erreur;
      });
      cacheFragmentsListeParcs.set(chemin, promesse);
    }
    // Un fragment ne doit jamais être déplacé entre deux emplacements du DOM.
    return cacheFragmentsListeParcs.get(chemin).then(fragment => fragment.cloneNode(true));
  }

  function demanderDonneesParcsMembre() {
    if (!promesseDonneesParcsMembre) {
      promesseDonneesParcsMembre = (async () => {
        if (!ENDPOINT_NOUVELLE_DATE_MEMBRE) {
          throw new Error("Le service de réservation membre n’est pas configuré.");
        }
        const reponse = await fetch(ENDPOINT_NOUVELLE_DATE_MEMBRE + "/autour-de-moi", {
          method: "GET", credentials: "include", cache: "no-store",
          headers: { Accept: "application/json" }
        });
        const data = await reponse.json().catch(() => null);
        if (reponse.status !== 401 && (!reponse.ok || !data || !reponseApiOk(data))) {
          throw new Error(messageErreurApi(data, "Impossible de charger les parcs du département."));
        }
        return { statut: reponse.status, data };
      })().catch(erreur => {
        promesseDonneesParcsMembre = null; // autoriser un nouvel essai
        throw erreur;
      });
    }
    return promesseDonneesParcsMembre;
  }

  function assurerReservationsListeParcs() {
    if (!promesseReservationsListeParcs) {
      promesseReservationsListeParcs = chargerReservationsMembrePourBlocages();
    }
    return promesseReservationsListeParcs;
  }

  function prechargerListeParcsPlanifier() {
    // Échecs silencieux au préchargement ; la boîte signale l'erreur à l'ouverture.
    for (const chemin of CHEMINS_FRAGMENTS_LISTE_PARCS) {
      chargerFragmentListeParcs(chemin).catch(() => {});
    }
    if (ENDPOINT_NOUVELLE_DATE_MEMBRE) demanderDonneesParcsMembre().catch(() => {});
    assurerReservationsListeParcs().catch(() => {});
  }

  // Le même fragment sert aux deux filtres : une seule requête, anticipée.
  let promesseDialogueFiltre = null;
  function chargerDialogueFiltrePlanifier() {
    if (!promesseDialogueFiltre) {
      promesseDialogueFiltre = chargerFragmentObjet("/HTMLBASE/04-dialogue-champ.html")
        .catch(erreur => { promesseDialogueFiltre = null; throw erreur; });
    }
    return promesseDialogueFiltre.then(fragment => fragment.cloneNode(true));
  }

  // Les réponses PLANIFIER restent dans le wrapper, et non dans le viewport body.
  function hoteDialoguesPlanifier() {
    const hote = document.getElementById("lcdp-planifier-dialogues-slot");
    if (!hote) throw new Error("Emplacement des dialogues PLANIFIER introuvable.");
    return hote;
  }

  async function ouvrirFiltreAccesPlanifier() {
    const enveloppe = document.createElement("div");
    hoteDialoguesPlanifier().appendChild(enveloppe);
    try {
      const fragment = await chargerDialogueFiltrePlanifier();
      enveloppe.appendChild(fragment);
      const dialogue = enveloppe.querySelector("[data-lcdp-box-dialogue-champ]");
      const titre = enveloppe.querySelector("[data-lcdp-dialogue-champ-title]");
      const form = enveloppe.querySelector("[data-lcdp-dialogue-champ-form]");
      const content = enveloppe.querySelector("[data-lcdp-dialogue-champ-content]");
      const close = enveloppe.querySelector("[data-lcdp-dialogue-champ-close]");
      const cancel = enveloppe.querySelector("[data-lcdp-dialogue-champ-cancel]");
      const submit = enveloppe.querySelector("[data-lcdp-dialogue-champ-submit]");
      if (![dialogue,titre,form,content,close,submit].every(Boolean)) throw new Error("Box Autorisation incomplète.");
      dialogue.classList.add("lcdp-planifier-acces-dialogue");
      titre.textContent = "Autorisation";
      submit.textContent = "VALIDER";
      cancel?.remove();
      close.hidden=false;
      dialogue.dataset.lcdpDialogueContext="conteneur";
      const choix = [
        ["famille", "Avec FAMILLE"],
        ["coach", "Avec COACH"],
        ["famille-coach", "FAMILLE + COACH"]
      ];
      for (const [valeur, libelle] of choix) {
        const ligne = document.createElement("label");
        ligne.className = "lcdp-planifier-acces-option lcdp-planifier-acces-option--" + valeur;
        const input = document.createElement("input");
        input.type = "checkbox";
        input.name = "type-acces";
        input.value = valeur;
        input.checked = filtresAccesPlanifier.has(valeur);
        const texte = document.createElement("span");
        texte.textContent = libelle;
        ligne.append(input, texte);
        content.appendChild(ligne);
      }
      return await new Promise(resolve => {
        let termine = false;
        function fermer(appliquer) {
          if (termine) return;
          termine = true;
          if (appliquer) {
            filtresAccesPlanifier.clear();
            filtresAccesPlanifier.add("duo");
            content.querySelectorAll('input[name="type-acces"]:checked').forEach(input => filtresAccesPlanifier.add(input.value));
            document.getElementById("lcdp-planifier-bouton-acces")?.setAttribute("aria-label", "ACCÈS : " + (filtresAccesPlanifier.size ? [...filtresAccesPlanifier].join(", ") : "aucun filtre"));
          }
          enveloppe.remove();
          resolve(appliquer);
        }
        form.addEventListener("submit", event => {event.preventDefault();fermer(true);});
        close.addEventListener("click", () => fermer(false));
        dialogue.addEventListener("click", event => {if(event.target === dialogue) fermer(false);});
      });
    } catch(error) {enveloppe.remove(); throw error;}
  }

  function libelleCatalogueParcs() {
    const nom = String(etatPage.nomDepartement || "").trim();
    const code = String(etatPage.departement || "").trim();
    return "Parcs du " + (nom || "département") + (code ? " (" + code + ")" : "");
  }

  function libelleDepartementListeParcs() {
    const code = String(etatPage.departement || "").trim();
    const nom = String(etatPage.nomDepartement || "").trim();
    return nom && code ? nom + " (" + code + ")" : nom || code;
  }

  // Les résultats de recherche sont succincts. La fiche fournit le statut réel,
  // les descriptions et la localisation utilisés par le diaporama départemental.
  async function completerParcsResultatAlerte(parcs) {
    const endpoint = construireEndpointApi("workerFicheParcUrl", "WORKER_FICHE_PARC_URL", "fiche-parc-api");
    if (!endpoint) throw new Error("Service de vérification des parcs indisponible.");
    return Promise.all(parcs.map(async parc => {
      const id = String(parc.idparc || parc.id || "");
      try {
        const response = await fetch(endpoint + "/fiche-parc?idparc=" + encodeURIComponent(id) + "&token=&ctx=", {
          method: "GET", credentials: "include", cache: "no-store", headers: { Accept: "application/json" }
        });
        const data = await response.json().catch(() => null);
        if (!response.ok || !data || (data.ok !== true && data.success !== true) || !data.parc) {
          throw new Error("Fiche de parc indisponible.");
        }
        const fiche = data.parc;
        const statut = String(fiche.statut || "").trim().toLowerCase();
        // En cas d'absence de statut explicite, ne jamais autoriser le planning.
        const statutConfirme = ["oui", "enligne", "prepa"].includes(statut) ? statut : "prepa";
        return {
          ...fiche, ...parc, statut: statutConfirme,
          nom: fiche.nom || fiche.nomparc || parc.nom,
          dptmt: fiche.dptmt || fiche.departement || parc.dptmt,
          prez: fiche.prez || fiche.presentation || parc.prez || "",
          datestatut: fiche.datestatut || parc.datestatut,
          _statutAlerteConfirme: statut === statutConfirme
        };
      } catch (erreur) {
        console.warn("Vérification d'un parc de résultat ALERTE indisponible :", id, erreur);
        // Sécurité : conserver le parc visible, mais bloquer son planning.
        return { ...parc, statut: "prepa", _statutAlerteConfirme: false };
      }
    }));
  }

  function catalogueParcsLight() {
    return !resultatsAlerteActifs && !choixParcDuoActif;
  }

  async function ouvrirCatalogueParcsPlanifier(mois) {
    await assurerPlanningGeneral();
    if (navigationParcs) navigationParcs.fermer?.();
    // Une nouvelle planification de garantie repart du département du compte,
    // et non d’un ancien résultat d’alerte ou d’une recherche express.
    resultatsAlerteActifs = null;
    resultatsExpressActifs = null;
    choixParcDuoActif = false;
    entreePlanningVisuel = true;
    // Fixer le mois du panier avant de rendre les cartes de parc cliquables.
    if (mois) await etatPage.allerMoisAboReza?.(mois, {catalogue: true});
    await ouvrirFiltreParcPlanifier({departementCompte: true});
  }

  async function ouvrirFiltreParcPlanifier({departementCompte = false, changementParc = false} = {}) {
    if (filtreParcOuvert) {
      if (changementParc && navigationParcs) navigationParcs.changementParc = true;
      if (!retourListePlanningVisuel) return;
      if (catalogueParcsLight()) {
        restaurerListePlanningVisuel();
        return;
      }
      // Un sous-tunnel métier doit retrouver son propre sélecteur de parc.
      const choixDuo = choixParcDuoActif;
      navigationParcs?.fermer?.();
      choixParcDuoActif = choixDuo;
      if (filtreParcOuvert) return;
    }
    filtreParcOuvert = true;
    const vueParcs = document.getElementById("lcdp-planifier-parcs-vue");
    const calendrier = document.getElementById("lcdp-planifier-calendrier-slot");
    if (!vueParcs || !calendrier) {
      filtreParcOuvert = false;
      throw new Error("Vue Parcs du wrapper PLANIFIER introuvable.");
    }
    const enveloppe = document.createElement("div");
    enveloppe.className = "lcdp-planifier-parcs-etape";
    // Le calendrier reste monté pour conserver le parc, le mois et les réservations.
    vueParcs.hidden = false;
    document.body.classList.add("lcdp-planifier-vue-parcs-active");
    vueParcs.appendChild(enveloppe);
    // Le pictogramme démarre immédiatement, avant les chargements réseau.
    const chargement = document.createElement("div");
    chargement.className = "lcdp-planifier-parcs-chargement";
    chargement.setAttribute("role", "status");
    chargement.setAttribute("aria-label", "Chargement des parcs");
    chargement.appendChild(creerSpinnerPlanifier("Chargement des parcs…"));
    // Attente dans la même vue : ni fond gris ni plein écran.
    enveloppe.appendChild(chargement);
    const barre = document.getElementById("lcdp-commande-bar-reserver-slot");
    const liste = document.getElementById("lcdp-liste-card-parcs-slot");
    try {
      const fragment = await chargerDialogueFiltrePlanifier();
      enveloppe.appendChild(fragment);
      const dialogue = enveloppe.querySelector("[data-lcdp-box-dialogue-champ]");
      const carte = enveloppe.querySelector(".lcdp-dialogue-ref__card");
      const titre = enveloppe.querySelector("[data-lcdp-dialogue-champ-title]");
      const form = enveloppe.querySelector("[data-lcdp-dialogue-champ-form]");
      const content = enveloppe.querySelector("[data-lcdp-dialogue-champ-content]");
      const close = enveloppe.querySelector("[data-lcdp-dialogue-champ-close]");
      if (![dialogue,carte,titre,form,content,close,barre,liste].every(Boolean)) throw new Error("Box Parc incomplète.");
      carte.classList.add("lcdp-planifier-parcs-card");
      dialogue.classList.add("lcdp-planifier-parcs-inline");
      // Aucun rendu intermédiaire de la box : elle reste hors affichage
      // pendant le montage des fragments, CSS et cartes.
      dialogue.classList.add("lcdp-boite-dialogue--montage");
      // Un seul titre, mis à jour lors du changement de département.
      titre.textContent = libelleDepartementListeParcs();
      if (catalogueParcsLight()) {
        carte.classList.add("lcdp-planifier-catalogue-light");
        titre.className = "lcdp-boxtext__title lcdp-boxtext__title--center lcdp-planifier-titre-page";
        titre.textContent = "PLANIFIER";
        const entete = titre.parentElement;
        entete.classList.add("lcdp-planifier-catalogue-entete");
        entete.appendChild(close);
        const sousTitre = document.createElement("p");
        sousTitre.className = "lcdp-planifier-catalogue-departement";
        sousTitre.textContent = libelleCatalogueParcs();
        entete.append(sousTitre, barre);
      }
      form.querySelector("[data-lcdp-dialogue-champ-actions]")?.remove();
      close.hidden=false;
      if (catalogueParcsLight()) content.append(liste);
      else content.append(barre,liste);
      // Garder le pictogramme hors de la box jusqu’à la fin du chargement.
      // Évite le changement visible de dimensions de la box.
      barre.hidden = false;
      barre.removeAttribute("aria-hidden");
      liste.hidden = false;
      const zoneCarte = document.createElement("div");
      zoneCarte.className = "lcdp-planifier-parcs-carte";
      zoneCarte.id = "lcdp-planifier-parcs-carte";
      zoneCarte.hidden = true;
      content.appendChild(zoneCarte);
      const zoneDiaporama = document.createElement("div");
      zoneDiaporama.className = "lcdp-planifier-parcs-diaporama";
      zoneDiaporama.hidden = true;
      content.appendChild(zoneDiaporama);
      navigationParcs = { zoneCarte, zoneDiaporama, carte, liste, changementParc, light: catalogueParcsLight(), mode: catalogueParcsLight() || resultatsExpressActifs ? "liste" : "diaporama", active: false, numero: 0, controleur: null };
      actualiserVueParcs();
      let ferme = false;
      const fermer = () => {
        if (ferme) return;
        ferme = true;
        quitterCarteParcs();
        navigationParcs = null;
        const pageContent = document.querySelector(".lcdp-page-reserver .lcdp-page-content--avec-entete");
        if (pageContent) pageContent.append(barre,liste);
        barre.hidden = true;
        barre.setAttribute("aria-hidden", "true");
        liste.hidden = true;
        enveloppe.remove();
        vueParcs.hidden = true;
        document.body.classList.remove("lcdp-planifier-vue-parcs-active");
        filtreParcOuvert = false;
        choixParcDuoActif = false;
        retourListePlanningVisuel = false;
        jourDirectPlanningVisuel = false;
        restaurerAncreChangementParc();
      };
      navigationParcs.fermer = fermer;
      let sortieAccueilEnCours = false;
      function quitterListeVersAccueil() {
        if (sortieAccueilEnCours) return;
        const destination = construireUrlMembre("/ESPACE-MEMBRE/accueil-membre.html");
        sortieAccueilEnCours = true;
        // Conserver la liste et sa classe de visibilité jusqu'au changement de
        // document : ne jamais dévoiler le calendrier préparé en arrière-plan.
        const retirerAttente = window.LCDP_controleOuverture?.commencerDestination(
          "Retour à l’accueil en cours", {bloquerInteractions: true}
        );
        let delai;
        const reinitialiserSortie = () => {
          window.clearTimeout(delai);
          window.removeEventListener("pageshow", reinitialiserSortie);
          sortieAccueilEnCours = false;
          retirerAttente?.();
        };
        // Libérer le masque en cas de retour via BFCache ou de navigation bloquée.
        window.addEventListener("pageshow", reinitialiserSortie, {once: true});
        delai = window.setTimeout(reinitialiserSortie, 20000);
        try {
          if(!window.LCDP_NAVIGATION_RETOUR?.retourner(destination))window.location.assign(destination);
        } catch (erreur) {
          reinitialiserSortie();
          console.error("Retour à l’accueil impossible :", erreur);
        }
      }
      close.addEventListener("click", ()=>{
        if (sortieAccueilEnCours) return;
        // La croix ferme d'abord la carte, sans fermer le catalogue parent.
        if (navigationParcs?.mode === "carte") {
          basculerVueParcs(resultatsExpressActifs || navigationParcs.light ? "liste" : "diaporama");
          return;
        }
        if (navigationParcs?.changementParc) { fermer(); return; }
        if(resultatsAlerteActifs){
          if(resultatsExpressActifs)window.LCDP_alerteNavigation?.fermerExpress?.();
          resultatsExpressActifs=null;resultatsAlerteActifs=null;
          quitterListeVersAccueil();
        } else if (window.LCDP_ABOREZA?.actif() && navigationParcs?.light) {
          fermer();
          window.LCDP_ABOREZA.quitter().catch(console.error);
        } else if (entreePlanningVisuel && !window.LCDP_ABOREZA?.actif()) {
          quitterListeVersAccueil();
        } else fermer();
      });
      dialogue.addEventListener("click", event => {
        if(event.target===dialogue && !resultatsAlerteActifs)close.click();
      });
      if (!parcInitialise) {
        parcInitialise = true;
        try {
          // Les templates, la barre et les réservations sont indépendants.
          // Le résultat de /autour-de-moi a déjà été demandé au préchargement.
          await Promise.all([
            initialiserListeParcs(),
            initialiserCommandeBarReserver(),
            assurerReservationsListeParcs()
          ]);
          actualiserVueParcs();
          initialiserBoutonDepartementPrincipal();
          if(resultatsAlerteActifs){
            etatPage.parcs=await completerParcsResultatAlerte(resultatsAlerteActifs);
            etatPage.departement="";
            etatPage.nomDepartement="";
            navigationParcs.mode=resultatsExpressActifs?"liste":"diaporama";
            // Badge générique identique à celui du parc sélectionné dans PLANIFIER.
            titre.className="lcdp-ui-badge lcdp-ui-badge--green lcdp-ui-badge--context";
            titre.textContent=resultatsExpressActifs?"RECHERCHE EXPRESS — "+formaterDateFr(resultatsExpressActifs.criteres.date):"RÉSULTAT DE LA RECHERCHE";
            publierListeParcs(construireListeParcsPreparee(etatPage.parcs,""));
            // Résultat ALERTE : conserver la carte commune, sans le changement de département.
            const changerDepartement = document.getElementById("bouton-changer-departement");
            if (changerDepartement) changerDepartement.hidden = true;
            barre.hidden=false;
            barre.setAttribute("aria-hidden","false");
          }else{
            await chargerParcsDepartementMembre();
            actualiserTitreParcsDepartement();
          }
          await revelerDialogueParcs(dialogue, chargement);
        } catch(error) {parcInitialise = false; throw error;}
      } else {
        if (navigationParcs.light) {
          const changerDepartement = document.getElementById("bouton-changer-departement");
          if (changerDepartement) changerDepartement.hidden = false;
        }
        if (departementCompte) await chargerParcsDepartementMembre();
        else if (navigationParcs.light) publierListeParcs(construireListeParcsPreparee(etatPage.parcs, etatPage.departement));
        actualiserTitreParcsDepartement();
        afficherCommandeBarReserver();
        actualiserVueParcs();
        await revelerDialogueParcs(dialogue, chargement);
      }
    } catch(error) {
      const pageContent = document.querySelector(".lcdp-page-reserver .lcdp-page-content--avec-entete");
      if (pageContent && barre && liste) pageContent.append(barre,liste);
      if (barre) { barre.hidden = true; barre.setAttribute("aria-hidden", "true"); }
      if (liste) liste.hidden = true;
      enveloppe.remove();
      vueParcs.hidden = true;
      document.body.classList.remove("lcdp-planifier-vue-parcs-active");
      filtreParcOuvert = false;
      throw error;
    }
  }

  async function revelerDialogueParcs(dialogue, chargement) {
    // Laisser finir le calcul de mise en page avant d'exposer la box.
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    dialogue.classList.remove("lcdp-boite-dialogue--montage");
    dialogue.classList.add("lcdp-boite-dialogue--visible");
    chargement.remove();
  }

  // Les statuts DA sont distincts du droit de réservation.
  // null = aucune demande ; encours/non = demande non validée ; oui = validée.
  function statutDaPourPlanning(droits = etatPage.droitsPlanningParcActifs) {
    if (droits && Object.prototype.hasOwnProperty.call(droits, "statuda")) {
      return normaliserStatudaReservation(droits.statuda);
    }
    return etatMembre.statudaConnue === true
      ? normaliserStatudaReservation(etatMembre.statuda) : null;
  }

  function membreSansDaValidee() {
    return statutDaPourPlanning() !== "oui";
  }

  // Trois situations de sortie de RÉZA-ABO : un DA valide sans abonnement,
  // une date hors couverture dans l'horizon, et le dépassement de l'horizon.
  async function afficherDialogueAbonnementPlanning(typeClic, droits = null, contexte = {}) {
    const droitsActifs = droits || etatPage.droitsPlanningParcActifs;
    // La limite absolue est fournie exclusivement par RÉZABO.
    const moisCible = String(contexte.moisCible || contexte.dateIso || "").slice(0,7);
    const moisMaximumAbsolu = String(droitsActifs?.moisMaximumAbsolu || "");
    if (/^\d{4}-\d{2}$/.test(moisMaximumAbsolu) &&
        /^\d{4}-\d{2}$/.test(moisCible) && moisCible > moisMaximumAbsolu) {
      await afficherDialogueInformationPlanifier({
        titre: "Horizon maximum atteint",
        message: "La planification est limitée au mois M+9 inclus.",
        libelleAction: "Fermer",
        onAffiche: contexte.onAffiche
      });
      return true;
    }
    if (typeClic === "mois" && droitsActifs?.compteSuspendu === true) {
      await afficherDialogueInformationPlanifier({titre:"Horizon de consultation",message:"Votre compte est suspendu. La consultation est limitée à M+2.",onAffiche:contexte.onAffiche});
      return true;
    }
    const statuda = statutDaPourPlanning(droitsActifs);
    const sansDa = statuda === null;
    const daValidee = statuda === "oui";
    const dateIso = String(contexte.dateIso || "");
    const aPaye = Array.isArray(droitsActifs?.abonnements) && droitsActifs.abonnements.length > 0;
    // K2 : toute journée non couverte dans l'horizon réellement acquis,
    // y compris lorsque les abonnements futurs le prolongent après M+2.
    // K3 : clic pour dépasser l'horizon (navigation mensuelle).
    const horizonCouvert = String(droitsActifs?.moisMaximum||'');
    const dansHorizon = /^\d{4}-\d{2}$/.test(horizonCouvert)
      ? dateIso.slice(0,7)<=horizonCouvert : true;
    const jourHorsCouverture = typeClic === "jour" && aPaye && daValidee && Boolean(dateIso) && dansHorizon;
    const depassement = typeClic === "mois" || (typeClic === "jour" && aPaye && daValidee && !dansHorizon);
    const depassementAffiche = typeClic === "mois" || (typeClic === "jour" && Boolean(dateIso) && !dansHorizon);
    const titre = depassementAffiche ? "Nouvel abonnement" : "Abonnement nécessaire";
    const motif = typeClic === "mois" && !aPaye
      ? "Un abonnement 3M (ou plus) est nécessaire pour voir le planning au-delà de cette date."
      : depassementAffiche
        ? "Un nouvel abonnement est nécessaire pour planifier au-delà de cette date."
        : "Un nouvel abonnement est nécessaire pour planifier un nouvel accès à cette date.";
    const jour = typeClic === "jour";
    const parc = contexte.parc || etatPage.calendrierMoisActif?.parc;
    const invitation = parc ? "Demandez à être invité(e) sur ce parc." : "Demandez à être invité(e) DUO ACTIF sur un parc.";
    const texte = (daValidee || sansDa) ? motif + (sansDa ? " Vous ne disposez pas encore d'un droit d'abonnement." : "") + (jour ? " " + invitation : "")
      : jour ? invitation : "Vous ne disposez pas actuellement d'un droit d'abonnement.";
    // Pour le choix horaire, réutiliser l'objet QUESTION de référence avec
    // ses actions verticales et l'attente de l'objet jusqu'à la vue suivante.
    if (jour) {
      const ouvrirAbonnement = onAffiche => ouvrirAbonnementDepuisPlanning({
        origine: depassement ? "horizon" : jourHorsCouverture ? "jour_hors_couverture" : "sans_abonnement",
        formule: null, dureeMinimumMois: depassement ? 3 : null, date: dateIso || null,
        moisCible: contexte.moisCible || null, idparc: String(parc?.idparc || parc?.id || "") || null,
        onAffiche
      });
      const boutonsJour = [
        ...(daValidee ? [{label:"Abonnement",valeur:"abonnement",style:"lcdp-button-accueil-blue",ouvrir:ouvrirAbonnement}]
          : sansDa ? [{label:"Faire ma demande",valeur:"demande",style:"lcdp-button-accueil-blue",ouvrir:onAffiche=>ouvrirDemandeAbonnementDepuisPlanning(onAffiche)}] : []),
        {label:"Demande DUO ACTIF",valeur:"invitation",style:"lcdp-button-accueil-green",
          ouvrir:onAffiche=>proposerDuoActif(parc,{onAffiche,attenteLocale:true})},
        {label:"Fermer",valeur:"fermer",style:"lcdp-button--neutre"}
      ];
      await ouvrirDialogueBoutonsSuperpose({titre,texte,boutons:boutonsJour,onAffiche:contexte.onAffiche});
      return true;
    }
    const boutonAbonnement = {label:"Abonnement",valeur:"abonnement",style:"lcdp-button-accueil-blue"};
    const boutonDemande = {label:"Faire ma demande",valeur:"demande"};
    const boutonInvitation = {label:"Demande DUO ACTIF",valeur:"invitation"};
    const boutons = [...(daValidee ? [boutonAbonnement] : sansDa ? [boutonDemande] : []), ...(jour ? [boutonInvitation] : [])];
    let choix;
    if (!boutons.length) {
      await afficherDialogueInformationPlanifier({titre,message:texte,onAffiche:contexte.onAffiche});
      return true;
    }
    choix = await ouvrirDialogueBoutonsSuperpose({
      titre, texte,
      boutons: [...boutons, {label:"Fermer",valeur:"fermer",style:"lcdp-button--neutre"}],
      onAffiche: contexte.onAffiche
    });
    if (choix === "demande") {
      await ouvrirDemandeAbonnementDepuisPlanning();
    } else if (choix === "invitation") {
      // La demande Duo Actif porte sur le parc actuellement sélectionné.
      await proposerDuoActif(parc);
    } else if (daValidee && choix === "abonnement") {
      await ouvrirAbonnementDepuisPlanning({
        origine: depassement ? "horizon" : jourHorsCouverture ? "jour_hors_couverture" : "sans_abonnement",
        formule: null,
        dureeMinimumMois: depassement ? 3 : null,
        date: dateIso || null,
        moisCible: contexte.moisCible || null,
        idparc: String(parc?.idparc || parc?.id || "") || null
      });
    }
    return true;
  }

  async function requeteDuoActif(methode = "GET", corps = null) {
    if (!ENDPOINT_DUO_ACTIF) throw new Error("Le service Duo Actif est indisponible.");
    const reponse = await fetch(ENDPOINT_DUO_ACTIF + "/duoactif", {
      method: methode,
      credentials: "include",
      cache: "no-store",
      headers: {
        "Accept": "application/json",
        ...(corps === null ? {} : {"Content-Type": "application/json"})
      },
      ...(corps === null ? {} : {body: JSON.stringify(corps)})
    });
    const donnees = await reponse.json().catch(() => null);
    if (reponse.status === 401) {
      const erreur = new Error("Votre session membre doit être renouvelée.");
      erreur.sessionExpiree = true;
      throw erreur;
    }
    if (!reponse.ok || donnees?.ok !== true) {
      const erreur = new Error(donnees?.message || "Le service Duo Actif est momentanément indisponible.");
      erreur.code = donnees?.code;
      erreur.profil = profilRefusPlanifier(reponse,donnees);
      throw erreur;
    }
    return donnees;
  }

  let choixParcDuoActif = false;
  let ouvertureDuoActifEnCours = false;
  async function verifierOuvertureDuoActif() {
    const controle=await window.LCDP_chargerControleOuverture();
    return controle.verifierDuoActif();
  }

  async function proposerDuoActif(parc = etatPage.calendrierMoisActif?.parc,options={}) {
    if (ouvertureDuoActifEnCours || (!parc && filtreParcOuvert)) return;
    ouvertureDuoActifEnCours = true;
    try {
      const controle=await window.LCDP_chargerControleOuverture();
      let mois,idparc,promesseChoix,nomMois;
      const resultatOuverture=await controle.ouvrir({
        fonctionnalite:"duo-actif",origine:"planifier",onAffiche:options.onAffiche,attenteLocale:options.attenteLocale===true,retourSessionInactive:true,
        afficher:async({data,onAffiche,signal})=>{
          if(signal.aborted)return false;
          if(!parc){
            choixParcDuoActif=true;
            try{await ouvrirFiltreParcPlanifier();}catch(e){choixParcDuoActif=false;throw e;}
            onAffiche();
            return;
          }
          idparc=String(parc.idparc||parc.id||"").trim();
          if(!idparc)throw new Error("Parc introuvable.");
          mois=data.moisAutorises;
          const format=new Intl.DateTimeFormat("fr-FR",{month:"long",year:"numeric",timeZone:"Europe/Paris"});
          nomMois=m=>format.format(new Date(m+"-01T12:00:00Z"));
          promesseChoix=afficherDialogueInformationPlanifier({
            titre:"Demande DUO ACTIF",message:"Pour quel mois demandez-vous une invitation ?",
            actions:mois.map((m,i)=>({valeur:m,label:i===0?"Ce mois-ci":i===1?"Le mois prochain":nomMois(m).split(" ")[0].replace(/^./,c=>c.toUpperCase())})),
            annulable:true,onAffiche
          });
          await promesseChoix;
        }
      });
      if(resultatOuverture==="non_connecte"){redirigerConnexionMembre("inactive");return resultatOuverture;}
      if(resultatOuverture!=="autorise"||!parc)return resultatOuverture;
      const choix=await promesseChoix;
      if (!mois.includes(choix)) return;
      // Un seul traitement final, quelle que soit la porte d'entrée.
      const enregistrerDemande = async onAffiche => {
        try {
          const etatFinal = await verifierOuvertureDuoActif();
          if (!etatFinal.moisAutorises.includes(choix)) throw new Error("Ce mois n’est plus autorisé pour une demande DUO ACTIF.");
          const resultat = await requeteDuoActif("POST",{idparc,mois:choix});
          if (resultat.demande?.mois_cible !== choix+"-01") throw new Error("Enregistrement du mois non confirmé. Consultez Mon compte avant de réessayer.");
          await afficherDialogueInformationPlanifier({titre:"DUO ACTIF",message:"Votre demande est enregistrée. Retrouvez-la depuis Mon compte ou Mes accès.",libelleAction:"Fermer",onAffiche});
        } catch (erreur) {
          if (erreur.sessionExpiree || erreur.code === "SESSION_INACTIVE") { redirigerConnexionMembre("inactive"); return; }
          await retourPlanifier(erreur,"L'enregistrement de votre demande est impossible.",{titre:"DUO ACTIF",lienInvitation:erreur.code === "DUO_HABILITATION",onAffiche});
        }
      };
      const messageConfirmation = "Faire une demande DUO ACTIF sur ce parc pour le mois de "+nomMois(choix)+" ?";
      if (options.attenteLocale) {
        await ouvrirDialogueBoutonsSuperpose({
          question:true,titre:"DUO ACTIF",texte:messageConfirmation,
          boutons:[
            {label:"Oui",valeur:"oui",style:"lcdp-button-accueil-green",ouvrir:enregistrerDemande},
            {label:"Non",valeur:"non",style:"lcdp-button--neutre"}
          ]
        });
        return;
      }
      const confirmation = await afficherChoixPlanifier(messageConfirmation,
        {titre:"DUO ACTIF",libelleAnnuler:"Non",libelleConfirmer:"Oui",annulable:true}
      );
      if (confirmation === true) await enregistrerDemande();
    } catch (erreur) {
      if (erreur.sessionExpiree || erreur.code === "SESSION_INACTIVE") { redirigerConnexionMembre("inactive"); return; }
      await retourPlanifier(erreur,"L'enregistrement de votre demande est impossible.",{
        titre:"DUO ACTIF",lienInvitation:erreur.code === "DUO_HABILITATION",onAffiche:options.onAffiche
      });
    } finally {
      ouvertureDuoActifEnCours = false;
    }
  }

  let modeCoachPlanifierActif = false;

  // IG : même calendrier mensuel, mêmes cartes et mêmes dialogues que PLANIFIER.
  // Aucune autre grille, aucun fichier CSS/HTML, aucune présence COACH simulée.
  let igCoachsDuMois = [];
  let igCleLue = "";
  let igGeneration = 0;
  let igOperationEnCours = false;
  let igLectureEnCours = null;
  const igLibellesTemporaires = new Map();

  function igContexteCalendrier() {
    const grille = document.querySelector("#lcdp-planifier-calendrier-slot [data-lcdp-calendrier-mois-grid]");
    const card = grille?.querySelector('[data-lcdp-card-jour-mois][data-idparc][data-date]');
    const idparc = String(card?.dataset.idparc || "").trim();
    const mois = String(card?.dataset.date || "").slice(0, 7);
    return idparc && /^\d{4}-(0[1-9]|1[0-2])$/.test(mois) ? {idparc, mois} : null;
  }

  function igCategorieCoach(entree) {
    const libelle = String(entree?.metiercoach || "").trim().toLowerCase();
    if (libelle.includes("sport")) return "sport";
    if (libelle.includes("culture")) return "culture";
    if (libelle.includes("récré") || libelle.includes("recre")) return "recre";
    if (libelle === "art" || libelle === "arts" || libelle.includes("artist")) return "art";
    return "";
  }

  function igCoachsFiltres() {
    const cases = document.querySelectorAll("#lcdp-planifier-calendrier-slot [data-lcdp-filtres-coach] input[type=checkbox]");
    return new Set([...cases].filter(c => c.checked).map(c => c.value));
  }

  function igPlacesVisibles() {
    const filtres = igCoachsFiltres();
    return igCoachsDuMois.filter(c => {
      const categorie = igCategorieCoach(c);
      return !categorie || filtres.has(categorie);
    });
  }

  function igCleContexte() {
    const contexte = igContexteCalendrier();
    return contexte ? contexte.idparc + "|" + contexte.mois : "";
  }

  // Restaurer seulement les attributs ajoutés par IG, sans effacer une
  // actualisation plus récente du calendrier ou des engagements existants.
  function igRestaurerLibelles() {
    for (const [element, attributs] of igLibellesTemporaires) {
      for (const [nom, {avant, ajoute}] of attributs) {
        if (element.getAttribute(nom) !== ajoute) continue;
        if (avant === null) element.removeAttribute(nom);
        else element.setAttribute(nom, avant);
      }
    }
    igLibellesTemporaires.clear();
  }

  function igCompleterLibelle(element, nom, libelle) {
    const avant = element.getAttribute(nom);
    const ajoute = avant ? avant + " · " + libelle : libelle;
    if (!igLibellesTemporaires.has(element)) igLibellesTemporaires.set(element, new Map());
    igLibellesTemporaires.get(element).set(nom, {avant, ajoute});
    element.setAttribute(nom, ajoute);
  }

  function igInvaliderLecture() {
    ++igGeneration;
    igLectureEnCours?.controleur.abort();
    igLectureEnCours = null;
    igCleLue = "";
    igCoachsDuMois = [];
    igRestaurerLibelles();
  }

  function igRendreSurCalendrier() {
    igRestaurerLibelles();
    if (!modeCoachPlanifierActif || !igCleLue || igCleLue !== igCleContexte()) return;
    const grille = document.querySelector("#lcdp-planifier-calendrier-slot [data-lcdp-calendrier-mois-grid]");
    const info = document.querySelector("#lcdp-planifier-calendrier-slot [data-lcdp-information-coach]");
    if (!grille) return;
    const parJour = new Map();
    for (const c of igPlacesVisibles()) {
      const entree = parJour.get(c.date) || [];
      entree.push(c);
      parJour.set(c.date,entree);
    }
    for (const card of grille.querySelectorAll('[data-lcdp-card-jour-mois][data-date]')) {
      const date = String(card.dataset.date || "");
      const parPlage = new Map();
      for (const c of parJour.get(date) || []) {
        parPlage.set(c.plagebookd, (parPlage.get(c.plagebookd) || 0) + 1);
      }
      const total = (parJour.get(date) || []).length;
      // Les traits d'engagement sont exclusivement ceux de la fonction canonique :
      // on complète leur titre sans remplacer la barre rouge existante.
      for (const plage of CLES_PLAGES_AFFICHAGE) {
        const slot = card.querySelector('[data-lcdp-card-jour-mois-slot="' + plage + '"]');
        if (!slot) continue;
        const nombre = parPlage.get(plage) || 0;
        if (nombre > 0) {
          const libelle = nombre + (nombre > 1 ? " coachs avec IG disponibles" : " coach avec IG disponible");
          igCompleterLibelle(slot, "title", libelle);
        }
      }
      if (total > 0 && !card.disabled) {
        const libelle = total + (total > 1 ? " coachs disponibles en IG ce jour" : " coach disponible en IG ce jour");
        igCompleterLibelle(card, "title", libelle);
        igCompleterLibelle(card, "aria-label", libelle);
      }
    }
    if (info) {
      const total = igPlacesVisibles().length;
      info.textContent = total
        ? "Choisissez un jour sur le calendrier pour consulter les coachs et leurs places IG disponibles."
        : "Aucune place IG disponible sur ce parc pour le mois affiché.";
    }
  }

  async function igChargerMois(force = false) {
    if (!modeCoachPlanifierActif) return false;
    const contexte = igContexteCalendrier();
    const info = document.querySelector("#lcdp-planifier-calendrier-slot [data-lcdp-information-coach]");
    if (!contexte) {
      igInvaliderLecture();
      if (info) info.textContent = "Choisissez un parc pour consulter les coachs.";
      return false;
    }
    const cle = contexte.idparc + "|" + contexte.mois;
    // Un seul appel en vol par contexte, même si le calendrier se redessine.
    if (igLectureEnCours?.cle === cle) return igLectureEnCours.promesse;
    if (!force && cle === igCleLue) { igRendreSurCalendrier(); return true; }
    igInvaliderLecture();
    const generation = igGeneration;
    const controleur = new AbortController();
    const lecture = {cle, controleur, promesse: null};
    igLectureEnCours = lecture;
    const contexteToujoursActif = () => modeCoachPlanifierActif &&
      generation === igGeneration && igLectureEnCours === lecture && igCleContexte() === cle;
    if (info) info.textContent = "Recherche des coachs disponibles…";
    lecture.promesse = (async () => {
      try {
        const url = ENDPOINT_PLANNING_MEMBRE + "/ig-coachs?idparc=" +
          encodeURIComponent(contexte.idparc) + "&mois=" + encodeURIComponent(contexte.mois);
        const reponse = await fetch(url, {method:"GET",credentials:"include",cache:"no-store",
          headers:{"Accept":"application/json"},signal:controleur.signal});
        const resultat = await reponse.json().catch(() => null);
        if (!reponse.ok || !reponseApiOk(resultat) || !Array.isArray(resultat.acces)) {
          throw new Error(messageErreurApi(resultat,"Lecture des coachs indisponible."));
        }
        if (!contexteToujoursActif()) return false;
        igCoachsDuMois = resultat.acces.filter(a =>
          String(a?.idparc || "") === contexte.idparc &&
          String(a?.date || "").slice(0,7) === contexte.mois);
        igCleLue = cle;
        igRendreSurCalendrier();
        return true;
      } catch (erreur) {
        if (!contexteToujoursActif()) return false;
        if (info) info.textContent = erreur?.message || "Lecture des coachs indisponible.";
        return false;
      } finally {
        if (igLectureEnCours === lecture) igLectureEnCours = null;
      }
    })();
    return lecture.promesse;
  }

  async function igChoisirJour(dateIso) {
    if (!modeCoachPlanifierActif || igOperationEnCours) return;
    const contexte = igContexteCalendrier();
    if (!contexte) {
      const choix = await ouvrirDialogueBoutonsSuperpose({
        titre:"Choisir un parc",texte:"Vous n'avez pas de parc sélectionné.",
        boutons:[{label:"Choisir un parc",valeur:"parc",style:"lcdp-button-primary"}]
      });
      if (choix === "parc") await ouvrirFiltreParcPlanifier();
      return;
    }
    // La lecture serveur peut changer entre le chargement du mois et le clic.
    if (!await igChargerMois(true) || !modeCoachPlanifierActif ||
        igCleContexte() !== contexte.idparc + "|" + contexte.mois) return;
    const engagements = (Array.isArray(etatPage.reservationsMembre) ? etatPage.reservationsMembre : [])
      .filter(r => r && ["bookd","chekd","full","commande"].includes(String(r.statut || "").toLowerCase()) &&
        extraireDateFranceReservation(r.datebookd) === dateIso)
      .map(r => String(r.plagebookd || ""));
    const candidats = igPlacesVisibles().filter(c => c.date === dateIso && !engagements.includes(c.plagebookd));
    if (!candidats.length) {
      await afficherDialogueInformationPlanifier({titre:"COACH",message:"Aucune inscription garantie disponible pour cette journée."});
      return;
    }
    const horaires = {plage1:"06h–10h",plage2:"10h–13h",plage3:"13h–17h",plage4:"17h–21h",plage5:"21h–02h"};
    const boutons = candidats.map((c,i) => ({
      label:[String(c.prenomcoach || "").trim(),String(c.nomcoach || "").trim()].filter(Boolean).join(" ") +
        " · " + (horaires[c.plagebookd] || c.plagebookd) +
        " · " + c.placesRestantes + (Number(c.placesRestantes)>1 ? " places IG" : " place IG"),
      valeur:"ig-" + i,
      style:"lcdp-button-primary",
      carteMembre:{
        nom:[String(c.prenomcoach || "").trim(),String(c.nomcoach || "").trim()].filter(Boolean).join(" "),
        information:(horaires[c.plagebookd] || c.plagebookd) + " · " + c.placesRestantes + (Number(c.placesRestantes)>1 ? " places IG" : " place IG")
      }
    }));
    const choix = await ouvrirDialogueBoutonsSuperpose({
      titre:"Coachs présents",texte:"Sélectionnez un accès bénéficiant d'une inscription garantie.",
      boutons
    });
    const index = /^ig-\d+$/.test(String(choix)) ? Number(String(choix).slice(3)) : -1;
    if (!Number.isInteger(index) || index < 0 || index >= candidats.length) return;
    const confirmer = await afficherChoixPlanifier("",{
      titre:"Inscription garantie sur cet accès ?",
      libelleAnnuler:"Non",
      libelleConfirmer:"Oui"
    });
    if (!confirmer || !modeCoachPlanifierActif ||
        igCleContexte() !== contexte.idparc + "|" + contexte.mois) return;
    igOperationEnCours = true;
    try {
      const reponse = await fetch(ENDPOINT_PLANNING_MEMBRE + "/ig-inscrire",{
        method:"POST",credentials:"include",cache:"no-store",
        headers:{"Accept":"application/json","Content-Type":"application/json"},
        body:JSON.stringify({idfluxcoach:candidats[index].idfluxcoach})
      });
      const resultat = await reponse.json().catch(() => null);
      if (!reponse.ok || !reponseApiOk(resultat) || !resultat.reservation?.idflux) {
        throw new Error(messageErreurApi(resultat,"Inscription garantie non confirmée."));
      }
      await chargerReservationsMembrePourBlocages();
      cachePlanningParcLecture.clear();
      await etatPage.actualiserPlanningPrincipal?.();
      await igChargerMois(true);
      await afficherDialogueInformationPlanifier({
        titre:"Information",
        message:"Votre inscription garantie est confirmée."
      });
    } catch (erreur) {
      await afficherAlerteSuperposee(erreur.message || "Inscription garantie non confirmée.");
    } finally {
      igOperationEnCours = false;
    }
  }


  function abonnementPermanentActifCoach(etat, droits = etatPage.droitsPlanningParcActifs) {
    const typesPermanents = ["1A", "11M", "10M"];
    const typeMembre = String(etat?.typeabo || "").trim().toUpperCase();
    if (etat?.abonne !== true ||
        etat.abonnementSuspendu === true ||
        etat.abonnementAnnuleNonPaye === true ||
        !typesPermanents.includes(typeMembre)) return false;

    // RÉZABO est la source des droits de réservation : l'abonnement
    // permanent doit lui-même être payé, pas simplement visible au calendrier.
    const statutEnCours = String(etat.statutaboEnCours || "").trim().toLowerCase();
    if (statutEnCours && statutEnCours !== "paye") return false;
    const abonnements = droits?.abonnements;
    return Array.isArray(abonnements) && abonnements.some(abo => {
      const statut = String(abo?.statutabo || "").trim().toLowerCase();
      const type = String(abo?.typeabo || abo?.typeaboPrix || abo?.formule || "").trim().toUpperCase();
      // Si le type n'est pas exposé par RÉZABO, il faut que l'index
      // certifie explicitement « paye » pour l'abonnement en cours.
      return statut === "paye" &&
        (type ? type === typeMembre : statutEnCours === "paye");
    });
  }

  function periodeSouscriptionPermanenteCoach() {
    const morceaux = new Intl.DateTimeFormat("fr-FR", {
      timeZone: "Europe/Paris", year: "numeric", month: "numeric"
    }).formatToParts(new Date());
    const mois = Number(morceaux.find(part => part.type === "month")?.value);
    return mois >= 10 && mois <= 12 ? "1A" : mois === 1 ? "11M" : mois === 2 ? "10M" : null;
  }

  function actualiserTitreFiltresPlanifier(titre, coach = false) {
    if (!titre) return;
    if (coach) {
      titre.textContent = "FILTRE COACH (PRÉSENCE PARC)";
      return;
    }
    const label = document.createElement("button");
    label.type = "button";
    // Label d'action de référence : rayon 6 px, sans le badge pilule.
    label.className = "lcdp-ui-badge--action lcdp-ui-badge--amber";
    label.textContent = "Filtres invités (accès parc)";
    titre.replaceChildren(label);
    // Le label utilise le même contrôleur de repli que le chevron.
    label.addEventListener("click", () => {
      titre.closest("[data-lcdp-repli-entete]")?.querySelector(".lcdp-button--repli")?.click();
    });
    synchroniserLabelFiltresPlanifier(titre);
  }

  function synchroniserLabelFiltresPlanifier(titre) {
    const label = titre?.querySelector(".lcdp-ui-badge--action");
    const commande = titre?.closest("[data-lcdp-repli-entete]")?.querySelector(".lcdp-button--repli");
    if (!label || !commande) return;
    for (const attribut of ["aria-controls", "aria-expanded"]) {
      const valeur = commande.getAttribute(attribut);
      if (valeur !== null) label.setAttribute(attribut, valeur);
    }
  }

  function relierLabelFiltresPlanifier(titre, commande) {
    if (!commande) return;
    synchroniserLabelFiltresPlanifier(titre);
    commande.addEventListener("click", () => synchroniserLabelFiltresPlanifier(titre));
  }

  function afficherModeCoachPlanifier() {
    const entete = document.querySelector("#lcdp-planifier-calendrier-slot .lcdp-planifier-entete-filtres");
    if (!entete) return;
    const titre = entete.querySelector(".lcdp-box-legende__titre");
    const filtreInvites = entete.querySelector(".lcdp-box-legende__ligne:not([data-lcdp-filtres-coach])");
    const filtreCoach = entete.querySelector("[data-lcdp-filtres-coach]");
    const informationCoach = entete.querySelector("[data-lcdp-information-coach]");
    const grille = document.querySelector("#lcdp-planifier-calendrier-slot [data-lcdp-calendrier-mois-grid]");
    actualiserTitreFiltresPlanifier(titre, modeCoachPlanifierActif);
    if (filtreInvites) {
      filtreInvites.hidden = modeCoachPlanifierActif;
    }
    if (filtreCoach) {
      filtreCoach.hidden = !modeCoachPlanifierActif;
    }
    if (informationCoach) {
      informationCoach.hidden = !modeCoachPlanifierActif;
    }
    // Conserver la grille mensuelle permanente dans les deux modes.
    if (grille) {
      grille.hidden = false;
    }
    document.querySelectorAll(".lcdp-planifier-filtre--coach").forEach(bouton => {
      bouton.setAttribute("aria-pressed", String(modeCoachPlanifierActif));
    });
    // Mes accès est une commande de retour, avec une coche visuelle permanente.
  }

  function revenirModeAccesPlanifier() {
    if (!modeCoachPlanifierActif) return;
    modeCoachPlanifierActif = false;
    igInvaliderLecture();
    afficherModeCoachPlanifier();
  }

  // Composition de la variante planning de la Card Parc Light.
  function composerEntetePhotoPlanning(entete, titre, statut, ligneParc, croix) {
    entete.classList.add("lcdp-card-parc-light", "lcdp-planifier-entete-photo");
    const media = document.createElement("div");
    media.className = "lcdp-box-card-parc__media lcdp-box-card-parc__media--avec-nom";
    const photo = document.createElement("img");
    photo.className = "lcdp-box-card-parc__image";
    photo.alt = "";
    photo.decoding = "async";
    const haut = document.createElement("div");
    haut.className = "lcdp-planifier-photo-titres";
    haut.append(titre, statut);
    ligneParc.classList.add("lcdp-card-parc-light__pied");
    const nom = ligneParc.querySelector(".lcdp-planifier-parc-en-tete");
    nom?.classList.add("lcdp-box-card-parc__nom-image");
    media.append(photo, haut, ligneParc, croix);
    entete.prepend(media);
    const secours = construireUrlObjet(DOSSIER_IMAGES_PARC_OBJET + "/cardlogo.webp");
    photo.addEventListener("error", () => {
      if (photo.getAttribute("src") !== secours) {
        photo.alt = "Image d’illustration par défaut";
        photo.src = secours;
      }
    });
    return parc => {
      entete.toggleAttribute("data-lcdp-parc-selectionne", Boolean(parc));
      const url = parc ? construireUrlImageParc(parc) : secours;
      if (photo.getAttribute("src") !== url) photo.src = url;
      photo.alt = parc ? "Photo du parc " + nomParcAvecDepartementPlanifier(parc) : "";
    };
  }

  // Bloc central unique : date et mention d'abonnement entre les chevrons.
  function associerMentionAbonnementDate(date, mention) {
    let bloc = date.parentElement;
    if (!bloc.classList.contains("lcdp-planifier-date-abonnement")) {
      bloc = document.createElement("div");
      bloc.className = "lcdp-planifier-date-abonnement";
      date.before(bloc);
      bloc.appendChild(date);
    }
    bloc.querySelector(".lcdp-planifier-mention-abonnement-mois, .lcdp-planifier-mention-abonnement-jour")?.remove();
    bloc.appendChild(mention);
  }

  // Réemploi des commandes compactes du carrousel, sans son moteur de défilement.
  function habillerNavigationPlanning(navigation) {
    if (!navigation) return;
    const cadre = document.createElement("div");
    cadre.className = "lcdp-box-carousel lcdp-box-carousel--progression lcdp-planifier-navigation-carrousel";
    cadre.setAttribute("data-lcdp-box-carousel", "");
    cadre.setAttribute("data-lcdp-carousel-initialise", "true");
    navigation.before(cadre);
    cadre.appendChild(navigation);
    navigation.classList.add("lcdp-box-carousel__navigation");
    const boutons = navigation.querySelectorAll("button");
    boutons.forEach((bouton, index) => {
      bouton.classList.remove("lcdp-box-calendrier-mois__nav-button");
      bouton.classList.add("lcdp-box-carousel__button", index === 0 ? "lcdp-box-carousel__button--prev" : "lcdp-box-carousel__button--next");
      const ns = "http://www.w3.org/2000/svg";
      const svg = document.createElementNS(ns, "svg");
      for (const [k,v] of Object.entries({viewBox:"0 0 12 12",width:"10",height:"10","aria-hidden":"true",focusable:"false"})) svg.setAttribute(k,v);
      svg.classList.add("lcdp-box-carousel__chevron");
      const trace = document.createElementNS(ns, "path");
      for (const [k,v] of Object.entries({d:index === 0 ? "M 8 2 L 4 6 L 8 10" : "M 4 2 L 8 6 L 4 10",fill:"none",stroke:"currentColor","stroke-width":"1.7","stroke-linecap":"round","stroke-linejoin":"round"})) trace.setAttribute(k,v);
      svg.appendChild(trace);
      bouton.replaceChildren(svg);
    });
  }

  async function ouvrirModeCoachPlanifier() {
    if (modeCoachPlanifierActif) return;
    let droitsCoach;
    try {
      // Les droits et l'état membre sont relus au clic : pas de lecture COACH
      // sur le seul indicateur "abonne", ni sur un cache de calendrier.
      [etatMembre, droitsCoach] = await Promise.all([chargerEtatMembre(), chargerDroitsRezabo()]);
      etatPage.droitsPlanningParcActifs = droitsCoach;
    } catch (erreur) {
      await afficherAlerteSuperposee(erreur.message || "Impossible de vérifier votre abonnement.");
      return;
    }
    const permanentPaye = abonnementPermanentActifCoach(etatMembre, droitsCoach);
    document.querySelectorAll(".lcdp-planifier-filtre--coach").forEach(bouton => {
      bouton.setAttribute("aria-disabled", String(!permanentPaye));
    });
    if (permanentPaye) {
      if (document.body.classList.contains("lcdp-planifier-vue-jour-active")) {
        fermerVueChoixPlagePlanifier({versCalendrier: true});
      }
      modeCoachPlanifierActif = true;
      afficherModeCoachPlanifier();
      if (modeCoachPlanifierActif) await igChargerMois(true);
      return;
    }
    // Réutiliser l'alerte et le paiement des échéances déjà prévus
    // pour les abonnements suspendus, sans créer de commande artificielle.
    if (etatMembre.abonnementSuspendu === true || abonnementAnnuleNonPaye(etatMembre) ||
        (["1A", "11M", "10M"].includes(String(etatMembre.typeabo || "").trim().toUpperCase()) &&
         etatMembre.abonne === true)) {
      const messageImpayé = messageBlocageNouvelleDate(etatMembre) ||
        "Votre abonnement permanent doit être payé pour accéder aux filtres coach.";
      const paiement = etatMembre.paiementSuspension;
      const peutRegulariser = !abonnementAnnuleNonPaye(etatMembre) &&
        Boolean(String(paiement?.orderid || "").trim()) &&
        echeancesPaiementSuspension(paiement).length > 0;
      if (peutRegulariser) {
        await gererPaiementSuspensionMembre(etatMembre);
      } else {
        await afficherDialogueInformationPlanifier({ titre: "Abonnement", message: messageImpayé });
      }
      return;
    }
    const message = "Vous devez être abonné permanent (1A, 11M, 10M) pour suivre les coachs.";
    const formule = periodeSouscriptionPermanenteCoach();
    if (!formule) {
      await afficherDialogueInformationPlanifier({titre:"COACH", message});
      return;
    }
    const choix = await afficherChoixPlanifier(message, { profil:"information-actions", titre: "Abonnement", libelleAnnuler: "Annuler", libelleConfirmer: "M'abonner" });
    if (choix !== true) return;
    // Le catalogue ABO-RÉZA décide des formules réellement disponibles.
    // Aucun paiement ni réservation n'est créé directement ici.
    await ouvrirAbonnementDepuisPlanning({origine:"sans_abonnement", formule:null});
  }

  async function ouvrirAbonnementDepuisPlanning(contexte, etatVerifie = null) {
    // Point de transfert unique. ABO-RÉZA n'existe pas encore : ne pas ouvrir
    // l'ancien panier et ne pas simuler une souscription.
    if (typeof window.LCDP_ouvrirAboReza === "function") {
      const interne = !retourBoutiqueAboReza && !new URL(window.location.href).searchParams.has("mode");
      if (interne && !window.history.state?.lcdpOriginePlanningCommande) {
        const origine = etatPage.lireOrigineCommande?.();
        if (origine) window.history.replaceState({...window.history.state,lcdpOriginePlanningCommande:origine},"",window.location.href);
      }
      let resultat;
      try {
        if (etatVerifie) etatEntreeAboReza = etatVerifie;
        resultat = await window.LCDP_ouvrirAboReza({...contexte});
        return resultat;
      } finally {
        etatEntreeAboReza = null;
        // Le moteur ABO-RÉZA gère le cadre et la fermeture. Le contexte du
        // planning reste disponible pendant la navigation de retour.
        if (interne && !["navigation_paiement","navigation_sortie"].includes(resultat) &&
            !window.LCDP_ABOREZA?.tunnelActif()) retirerOriginePlanningCommande();
      }
    }
    await afficherDialogueInformationPlanifier({
      titre: "Abonnement",
      message: "La commande est momentanément indisponible. Aucun abonnement n’a été commandé.",
      onAffiche: contexte.onAffiche
    });
  }

  async function ouvrirDemandeAbonnementDepuisPlanning(onAffiche = null) {
    // Depuis une boîte de dialogue, celle-ci porte l'attente jusqu'au montage.
    // Les autres portes d'entrée gardent leur attente habituelle.
    const terminerAttenteDa = typeof onAffiche === "function" ? onAffiche :
      window.LCDP_ATTENTE_PLANIFIER.commencer("Préparation de votre demande de DA", {minimumMs: 0, bloquerInteractions: true});
    try {
      if (typeof window.LCDP_ouvrirPremiereDaMembre !== "function") {
        await chargerScriptMembreUneFois("/ESPACE-MEMBRE/da-membre.js");
      }
      if (typeof window.LCDP_ouvrirPremiereDaMembre !== "function") {
        throw new Error("Le formulaire de demande de DA est indisponible.");
      }
      await window.LCDP_ouvrirPremiereDaMembre({
        origine: "planning",
        contexte: etatMembre,
        // L'alerte d'une demande de DA déjà en cours doit être cliquable : elle libère
        // le spinner AVANT d'attendre une réponse de l'utilisateur.
        onAffiche: terminerAttenteDa,
        onStatudaChange: donnees => {
          Object.assign(etatMembre, donnees, { statudaConnue: true });
          if (etatPage.droitsPlanningParcActifs) {
            etatPage.droitsPlanningParcActifs.statuda = normaliserStatudaReservation(etatMembre.statuda);
          }
          // Un DA valide modifie l'orientation, sans réinitialiser le calendrier.
          return chargerDroitsRezabo().then(droits => {
            etatPage.droitsPlanningParcActifs = droits;
          }).catch(error => console.warn("Actualisation des droits DA :", error));
        }
      });
    } finally {
      terminerAttenteDa();
    }
  }

  // Une seule initialisation, également partagée avec la transition ABO-RÉZA.
  function assurerPlanningGeneral() {
    if (!promessePlanningGeneral) {
      promessePlanningGeneral = ouvrirPlanningGeneralVierge().then(() => {
        afficherEtatMembre(etatMembre);
        document.querySelectorAll(".lcdp-planifier-filtre--coach").forEach(bouton => {
          bouton.setAttribute("aria-disabled", String(!abonnementPermanentActifCoach(etatMembre)));
        });
      }).catch(erreur => { promessePlanningGeneral = null; throw erreur; });
    }
    return promessePlanningGeneral;
  }
  // Un calendrier général reste affiché, avant et après sélection d'un parc.
  async function ouvrirPlanningGeneralVierge() {
    const slot = document.getElementById("lcdp-planifier-calendrier-slot");
    if (!slot) throw new Error("Emplacement du planning introuvable.");
    const [fragmentCalendrier, fragmentJour, fragmentLegende, droitsInitiaux] = await Promise.all([
      chargerFragmentObjet("/HTMLBASE/04-calendrier-mois.html"),
      chargerFragmentObjet("/HTMLBASE/04-card-jour-in-calendrier-mois.html"),
      chargerFragmentObjet("/HTMLBASE/04-legende.html").catch(() => null),
      chargerDroitsRezabo()
    ]);
    etatPage.droitsPlanningParcActifs = droitsInitiaux;
    const calendrier = fragmentCalendrier.querySelector("[data-lcdp-box-calendrier-mois]");
    const templateJour = fragmentJour.querySelector("[data-lcdp-card-jour-mois]");
    if (!calendrier || !templateJour) throw new Error("Grille mensuelle indisponible.");
    calendrier.setAttribute("role", "region");
    calendrier.removeAttribute("aria-modal");
    calendrier.setAttribute("aria-label", "Planning mensuel");
    etatPage.templateJourMois = templateJour;

    const titre = calendrier.querySelector("[data-lcdp-calendrier-mois-title]");
    const meta = calendrier.querySelector("[data-lcdp-calendrier-mois-meta]");
    const courant = calendrier.querySelector("[data-lcdp-calendrier-mois-current]");
    const grille = calendrier.querySelector("[data-lcdp-calendrier-mois-grid]");
    const message = calendrier.querySelector("[data-lcdp-calendrier-mois-message]");
    const precedent = calendrier.querySelector("[data-lcdp-calendrier-mois-prev]");
    const suivant = calendrier.querySelector("[data-lcdp-calendrier-mois-next]");
    const fermer = calendrier.querySelector("[data-lcdp-calendrier-mois-close]");
    if (![titre, meta, courant, grille, message, precedent, suivant, fermer].every(Boolean)) {
      throw new Error("Structure du planning mensuel incomplète.");
    }

    // L’en-tête de page rejoint la carte mensuelle au montage du calendrier.
    const entetePage = document.querySelector(".lcdp-planifier-wrapper .lcdp-page-content--avec-entete > .lcdp-page-header");
    const carteMois = calendrier.querySelector(".lcdp-box-calendrier-mois__card");
    if (!entetePage || !carteMois) throw new Error("En-tête du planning mensuel indisponible.");
    // Le fragment générique laisse une marge pour sa commande, vide sur ce calendrier.
    // Sa suppression aligne le titre avec la croix dès la première ouverture.
    calendrier.querySelector("[data-lcdp-calendrier-mois-commande]")?.remove();
    // En-tête PLANIFIER : identité du parc, changement de parc, filtres directs.
    const enteteFiltres = document.createElement("div");
    enteteFiltres.className = "lcdp-planifier-entete-filtres";
    titre.replaceWith(enteteFiltres);
    // Identité et localisation du parc restent liées aux données du calendrier.
    meta.remove();
    // Une ligne autonome conserve le badge du parc et sa commande.
    const badgeParc = document.getElementById("lcdp-planifier-parc-en-tete");
    const ligneParc = document.createElement("div");
    ligneParc.className = "lcdp-planifier-ligne-parc lcdp-planifier-actions-filtres";
    if (badgeParc) ligneParc.appendChild(badgeParc);
    enteteFiltres.appendChild(ligneParc);
    const departementParc = document.createElement("p");
    departementParc.className = "lcdp-planifier-departement-parc";
    departementParc.hidden = true;
    const actionsFiltres = document.createElement("div");
    actionsFiltres.className = "lcdp-planifier-actions-filtres lcdp-planifier-modes-filtre";
    const boutonParc = document.createElement("button");
    boutonParc.type = "button";
    boutonParc.className = "lcdp-planifier-filtre lcdp-planifier-filtre--parc";
    boutonParc.setAttribute("aria-label", "Changer de parc");
    boutonParc.addEventListener("click", () => {
      const scroller = document.querySelector(".lcdp-planifier-wrapper .lcdp-site-main");
      if (scroller) {
        ancreChangementParc = { scroller, bouton: boutonParc,
          position: boutonParc.getBoundingClientRect().top - scroller.getBoundingClientRect().top };
      }
      ouvrirFiltreParcPlanifier({changementParc: true}).then(() => {
        if (!navigationParcs) restaurerAncreChangementParc();
      }).catch(error => {
        restaurerAncreChangementParc();
        console.error(error);
      });
    });
    // Pictogramme vectoriel assorti à la couleur du bouton (design générique).
    const iconeParc = document.createElement("span");
    iconeParc.className = "lcdp-planifier-filtre__picto";
    iconeParc.setAttribute("aria-hidden", "true");
    iconeParc.innerHTML = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true" stroke="currentColor" stroke-width="2.4"><path stroke-linecap="round" stroke-linejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>';
    boutonParc.append(iconeParc, document.createTextNode("CHANGER"));
    boutonParc.setAttribute("data-lcdp-tooltip", "Changer de parc");
    ligneParc.appendChild(boutonParc);
    // Modes exclusifs : accès du membre et présence des coachs.
    const boutonCoach = document.createElement("button");
    boutonCoach.type = "button";
    boutonCoach.className = "lcdp-planifier-filtre lcdp-planifier-filtre--coach";
    boutonCoach.setAttribute("aria-label", "Consulter le planning Coach");
    boutonCoach.setAttribute("aria-disabled", "true");
    const iconeCoach = document.createElement("span");
    iconeCoach.className = "lcdp-planifier-filtre-coach__picto";
    iconeCoach.innerHTML = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true" stroke="currentColor" stroke-width="2.2"><path stroke-linecap="round" stroke-linejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z"/></svg>';
    iconeCoach.setAttribute("aria-hidden", "true");
    boutonCoach.append(iconeCoach, document.createTextNode("IG Coach"));
    boutonCoach.setAttribute("aria-pressed", "false");
    const boutonAcces = document.createElement("button");
    boutonAcces.type = "button";
    boutonAcces.className = "lcdp-planifier-filtre lcdp-planifier-filtre--mes-acces";
    const cocheAcces = document.createElement("span");
    cocheAcces.className = "lcdp-planifier-filtre__picto";
    cocheAcces.setAttribute("aria-hidden", "true");
    cocheAcces.textContent = "✓";
    boutonAcces.append(document.createTextNode("Mes accès"), cocheAcces);
    boutonAcces.addEventListener("click", revenirModeAccesPlanifier);
    actionsFiltres.appendChild(boutonAcces);
    actionsFiltres.appendChild(boutonCoach);
    boutonCoach.addEventListener("click", () => ouvrirModeCoachPlanifier().catch(console.error));
    // Les commandes rejoignent le contenu repliable de la carte filtre.

    const legende = fragmentLegende?.querySelector("[data-lcdp-box-legende]") || document.createElement("div");
    legende.className = "lcdp-box-legende lcdp-planifier-legende-autorisations";
    legende.setAttribute("role", "group");
    legende.setAttribute("aria-label", "Filtrer les plages par catégories autorisées");
    const contenuLegende = legende.querySelector("[data-lcdp-legende-contenu]") || document.createElement("div");
    contenuLegende.className = "lcdp-box-legende__contenu";
    if (!contenuLegende.parentNode) legende.appendChild(contenuLegende);
    contenuLegende.replaceChildren();
    const titreFiltres = document.createElement("span");
    titreFiltres.className = "lcdp-box-legende__titre";
    actualiserTitreFiltresPlanifier(titreFiltres);
    contenuLegende.appendChild(titreFiltres);
    const ligneLegende = document.createElement("div");
    ligneLegende.className = "lcdp-box-legende__ligne";
    for (const [type, libelle] of definitionsAutorisationsPlanifier()) {
      const duoPermanent = type === "duo";
      const item = document.createElement(duoPermanent ? "span" : "label");
      item.className = "lcdp-box-legende__item lcdp-planifier-filtre-categorie";
      const input = document.createElement("input");
      input.type = "checkbox";
      input.className = "lcdp-planifier-filtre-categorie__input";
      input.value = type;
      input.checked = duoPermanent || filtresAccesPlanifier.has(type);
      input.disabled = duoPermanent;
      input.setAttribute("aria-label", "Afficher " + libelle);
      const carre = document.createElement("span");
      carre.className = "lcdp-box-legende__carre lcdp-box-legende__carre--" + type;
      carre.setAttribute("aria-hidden", "true");
      const coche = document.createElement("span");
      coche.className = "lcdp-planifier-filtre-categorie__coche";
      coche.textContent = "✓";
      if (!duoPermanent) carre.appendChild(coche);
      const texte = document.createElement("span");
      texte.className = "lcdp-box-legende__libelle";
      texte.textContent = libelle;
      const icone = creerPictoAutorisationPlanifier(type);
      input.addEventListener("change", () => {
        if (input.checked) filtresAccesPlanifier.add(type);
        else filtresAccesPlanifier.delete(type);
        grille.querySelectorAll("[data-lcdp-card-jour-mois-slot][data-autorisation]").forEach(slot => {
          appliquerVisibiliteCategorie(slot, slot.dataset.autorisation);
        });
        // Le filtre est exclusivement visuel : aucune écriture ni appel réseau.
      });
      // DUO SEUL : même état visuel sélectionné, pastille sans coche.
      // Le checkbox désactivé conserve :checked pour le CSS existant.
      item.append(icone, texte, input, carre);
      ligneLegende.appendChild(item);
    }
    contenuLegende.appendChild(ligneLegende);
    // Le filtre Coach se substitue visuellement au filtre Invités, sans modifier ses états.
    const ligneCoach = document.createElement("div");
    ligneCoach.className = "lcdp-box-legende__ligne";
    ligneCoach.dataset.lcdpFiltresCoach = "true";
    ligneCoach.hidden = true;
    ligneCoach.addEventListener("change", () => igRendreSurCalendrier());
    for (const [categorie, picto] of [["sport","🏃"],["art","🎨"],["culture","🎭"],["recre","🎲"]]) {
      const etiquette = document.createElement("label");
      etiquette.className = "lcdp-box-legende__item lcdp-planifier-filtre-categorie";
      const input = document.createElement("input");
      input.type = "checkbox";
      input.className = "lcdp-planifier-filtre-categorie__input";
      input.value = categorie;
      input.checked = true;
      const pastille = document.createElement("span");
      pastille.className = "lcdp-box-legende__carre";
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
      texte.textContent = categorie === "recre" ? "RÉCRÉ" : categorie.toLocaleUpperCase("fr-FR");
      etiquette.append(icone, texte, input, pastille);
      ligneCoach.appendChild(etiquette);
    }
    contenuLegende.appendChild(ligneCoach);
    contenuLegende.appendChild(actionsFiltres);
    relierLabelFiltresPlanifier(titreFiltres, window.LCDP_rendreZoneRepliable(contenuLegende, titreFiltres, { deployee: false, libelle: "les filtres" }));
    enteteFiltres.prepend(legende);
    habillerNavigationPlanning(precedent.parentElement);
    const mentionAbonnementMois = document.createElement("p");
    mentionAbonnementMois.className = "lcdp-planifier-mention-abonnement-mois";
    mentionAbonnementMois.setAttribute("role", "status");
    associerMentionAbonnementDate(courant, mentionAbonnementMois);
    const informationCoach = document.createElement("p");
    informationCoach.dataset.lcdpInformationCoach = "true";
    informationCoach.textContent = "Les présences des coachs seront affichées ici dès que les réservations Coach seront disponibles.";
    informationCoach.hidden = true;
    enteteFiltres.appendChild(informationCoach);

    // Légende sous le planning, construite avec le composant et les états CSS existants.
    // Les accès planifiés, invitations et jauges seront ajoutés ultérieurement.
    const legendePlanning = fragmentLegende?.querySelector("[data-lcdp-box-legende]")?.cloneNode(true)
      || document.createElement("div");
    legendePlanning.className = "lcdp-box-legende lcdp-planifier-legende-planning";
    legendePlanning.setAttribute("role", "group");
    legendePlanning.setAttribute("aria-label", "Légende du planning");
    const contenuPlanning = legendePlanning.querySelector("[data-lcdp-legende-contenu]")
      || document.createElement("div");
    contenuPlanning.className = "lcdp-box-legende__contenu";
    if (!contenuPlanning.parentNode) legendePlanning.appendChild(contenuPlanning);
    contenuPlanning.replaceChildren();
    const lignesPlanning = [0, 1].map(() => {
      const ligne = document.createElement("div");
      ligne.className = "lcdp-box-legende__ligne";
      return ligne;
    });
    let itemAccesClos = null;
    for (const [libelle, etatJour, rang, court] of [
      ["planification en cours", "lcdp-box-legende__carre--planification-en-cours", 0, "Planification"],
      ["abonnement en cours", "lcdp-planifier-jour--abonnement-couvert", 0, "Abonnement"],
      ["accès fermé", "lcdp-box-legende__carre--acces-clos", 0, "Accès fermé"],
      ["accès planifié dans le réseau", "lcdp-box-legende__carre--bleu-fonce", 1, "Accès planifié réseau"],
      ["invitation reçue dans le réseau", "lcdp-box-legende__carre--bleu-clair", 1, "Invitation reçue réseau"]
    ]) {
      const item = document.createElement("span");
      item.className = "lcdp-box-legende__item";
      const carre = document.createElement("span");
      carre.className = "lcdp-box-legende__carre " + etatJour;
      carre.setAttribute("aria-hidden", "true");
      const texte = document.createElement("span");
      texte.className = "lcdp-box-legende__libelle";
      texte.textContent = court;
      item.setAttribute("aria-label", libelle);
      item.setAttribute("title", libelle);
      item.append(carre, texte);
      if (etatJour === "lcdp-box-legende__carre--acces-clos") itemAccesClos = item;
      lignesPlanning[rang].appendChild(item);
    }
    contenuPlanning.append(...lignesPlanning);
    grille.parentNode.append(legendePlanning);
    const actualiserPhoto = composerEntetePhotoPlanning(
      entetePage, entetePage.querySelector(".lcdp-planifier-titre-page"),
      entetePage.querySelector("#mention-statut-membre"), ligneParc, fermer
    );
    // L'attente reste dans le cadre des jours, indépendant du rendu des cases.
    const cadreGrille = document.createElement("div");
    cadreGrille.className = "lcdp-planifier-cadre-grille-mois";
    grille.before(cadreGrille);
    cadreGrille.appendChild(grille);

    meta.textContent = "";
    meta.hidden = true;
    message.hidden = true;
    message.textContent = "";
    const morceauxDate = new Intl.DateTimeFormat("fr-FR", {
      timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit"
    }).formatToParts(new Date());
    const lirePartie = type => morceauxDate.find(partie => partie.type === type)?.value || "";
    const aujourdhui = `${lirePartie("year")}-${lirePartie("month")}-${lirePartie("day")}`;
    const annee = Number(lirePartie("year"));
    const mois = Number(lirePartie("month"));
    const etat = { annee, mois };
    const borne = annee * 12 + mois;
    let parcSelectionne = null;
    let droitsParc = droitsInitiaux;
    let planningCourant = [];
    let generationPlanning = 0;
    let chargementsCalendrierEnCours = 0;

    // Le calendrier général affiche les accès du membre, indépendamment du parc.
    // La récupération des réservations est déjà assurée par /mes-reservations.
    etatPage.actualiserIndicateursPlanningGeneral = () => {
      actualiserMentionAbonnementMois();
      igRestaurerLibelles();
      grille.querySelectorAll("[data-lcdp-card-jour-mois][data-date]").forEach(card => {
        afficherReservationsSurPlagesPlanifier(card, card.dataset.date);
        window.LCDP_ABOREZA?.marquerAccesProvisoires(card, card.dataset.date);
      });
      if (modeCoachPlanifierActif) igRendreSurCalendrier();
    };

    function commencerAttenteCalendrierMois() {
      chargementsCalendrierEnCours += 1;
      let masque = cadreGrille.querySelector("[data-lcdp-planifier-attente-mois]");
      if (!masque) {
        masque = document.createElement("div");
        masque.className = "lcdp-planifier-attente-mois";
        masque.dataset.lcdpPlanifierAttenteMois = "";
        masque.dataset.lcdpAttenteDebut = String(performance.now());
        masque.setAttribute("role", "status");
        masque.setAttribute("aria-label", "Chargement du calendrier mensuel");
        masque.appendChild(creerSpinnerPlanifier("Chargement du calendrier mensuel…"));
        cadreGrille.appendChild(masque);
      }
      grille.inert = true;
      grille.setAttribute("aria-busy", "true");
      let termine = false;
      return () => {
        if (termine) return;
        termine = true;
        chargementsCalendrierEnCours = Math.max(0, chargementsCalendrierEnCours - 1);
        if (chargementsCalendrierEnCours !== 0) return;
        // Une attente très brève serait imperceptible : 300 ms maximum de maintien minimal.
        const affichage = cadreGrille.querySelector("[data-lcdp-planifier-attente-mois]");
        const debut = Number(affichage?.dataset.lcdpAttenteDebut || performance.now());
        const restant = Math.max(0, 300 - (performance.now() - debut));
        window.setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(() => {
          if (chargementsCalendrierEnCours !== 0) return;
          cadreGrille.querySelector("[data-lcdp-planifier-attente-mois]")?.remove();
          grille.inert = false;
          grille.removeAttribute("aria-busy");
        })), restant);
      };
    }

    enregistrerContextePlanning = () => memoriserContextePlanifier(parcSelectionne, etat.annee, etat.mois);
    etatPage.lireOrigineCommande = () => ({
      idparc: String(parcSelectionne?.idparc || parcSelectionne?.id || ""),
      departement: String(parcSelectionne?.dptmt || parcSelectionne?.departement || ""),
      annee: etat.annee, mois: etat.mois
    });
    etatPage.reprendrePlanning = async (contexte, parc) => {
      const cible = Number(contexte.annee) * 12 + Number(contexte.mois);
      // Ne pas revenir sur les mois passés ni dépasser l’horizon de consultation.
      const droits = await chargerDroitsPlanningParcMembre(parc);
      if (cible >= borne && (!droits?.moisMaximum ||
          `${contexte.annee}-${String(contexte.mois).padStart(2, "0")}` <= droits.moisMaximum)) {
        etat.annee = contexte.annee;
        etat.mois = contexte.mois;
      }
      await selectionnerParcPlanningPrincipal(parc);
    };

    // Seule cette fonction change le parc du calendrier permanent.
    selectionnerParcPlanningPrincipal = async (parc, options = {}) => {
      if (!parc) throw new Error("Parc introuvable.");
      if (estParcProjet(parc)) {
        await informerParcProjet(parc);
        return;
      }
      if (choixParcDuoActif) {
        choixParcDuoActif = false;
        navigationParcs?.fermer?.();
        fermerShiftDetailParc();
        await proposerDuoActif(parc);
        return;
      }
      // Ne pas perdre le parc précédent lorsque le chargement échoue.
      const generationSelection = ++generationPlanning;
      const terminerAttente = options.onAffiche ? () => {} : commencerAttenteCalendrierMois();
      try {
        const droits = await chargerDroitsPlanningParcMembre(parc);
        if (generationSelection !== generationPlanning) return;
        // En provenance de l'alerte, ouvrir directement le mois de la première
        // disponibilité correspondante, uniquement si les droits le permettent.
        if(resultatsAlerteActifs && /^\\d{4}-\\d{2}-\\d{2}$/.test(String(parc.date||""))){
          const cle=parc.date.slice(0,7);
          const an=Number(cle.slice(0,4));
          const mo=Number(cle.slice(5,7));
          if(mo>=1 && mo<=12 && an*12+mo>=borne &&
              (!droits?.moisMaximum||cle<=droits.moisMaximum)){
            etat.annee=an;
            etat.mois=mo;
          }
        }
        const dateVisuelle = options.dateVisuelle;
        if (dateVisuelle && !dateConsultablePlanningVisuel(dateVisuelle, droits)) {
          await afficherLimiteConsultationPlanning(droits, dateVisuelle.slice(0, 7), options.onAffiche);
          return false;
        }
        const demande = dateVisuelle
          ? { parc, annee: Number(dateVisuelle.slice(0, 4)), mois: Number(dateVisuelle.slice(5, 7)) }
          : { parc, annee: etat.annee, mois: etat.mois };
        const donnees = await chargerPlanningParcMoisLecture(demande, {lectureFraiche: Boolean(navigationParcs?.changementParc)});
        if (generationSelection !== generationPlanning) return false;
        etat.annee = demande.annee;
        etat.mois = demande.mois;
        parcSelectionne = parc;
        droitsParc = droits;
        etatPage.droitsPlanningParcActifs = droits;
        preparationAbonnementPlanifier = Boolean(window.LCDP_ABOREZA?.actif());
        planningCourant = donnees;
        etatPage.calendrierMoisActif = { ...demande, modePlanning: "lecture", planning: donnees };
        afficher();
        enregistrerContextePlanning();
        // Une sélection réussie doit centrer le nouveau planning, pas restaurer
        // l'ancre de l'ancien bouton Changer. L'annulation garde son comportement.
        ancreChangementParc = null;
        // La liste/carte est un filtre en superposition, jamais une autre page.
        if (navigationParcs?.changementParc) {
          navigationParcs.fermer?.();
        } else if(resultatsAlerteActifs && navigationParcs){
          // Masquer le diaporama sans le détruire : retour immédiat, sans recherche.
          const vue=document.getElementById("lcdp-planifier-parcs-vue");
          if(vue)vue.hidden=true;
          document.body.classList.remove("lcdp-planifier-vue-parcs-active");
        } else if (options.conserverListe && navigationParcs) {
          retourListePlanningVisuel = true;
          scrollListePlanningVisuel = document.querySelector(".lcdp-planifier-wrapper .lcdp-site-main")?.scrollTop || 0;
          // Pour un choix direct, conserver la liste visible pendant la préparation
          // du jour ; ne jamais présenter le mois comme une étape intermédiaire.
          if (!options.jourDirect) masquerListePlanningVisuel();
        } else {
          navigationParcs?.fermer?.();
        }
        fermerShiftDetailParc();
        // L'affichage mensuel est désormais visible. Ne pas déplacer la liste
        // lors d'un accès direct aux horaires (Express ou choix rapide).
        if (!options.jourDirect && !ouvertureExpressEnCours) {
          await attendreRenduAttenteLocale();
          if (generationSelection === generationPlanning &&
              !document.body.classList.contains("lcdp-planifier-vue-parcs-active") &&
              !document.body.classList.contains("lcdp-planifier-vue-jour-active") &&
              !document.body.classList.contains("lcdp-planifier-vue-fiche-active")) {
            alignerHautPlanning();
          }
        }
        return true;
      } finally {
        terminerAttente();
      }
    };

    async function actualiserMoisParc({attente=true}={}) {
      if (!parcSelectionne) return;
      const generation = ++generationPlanning;
      const demande = { parc: parcSelectionne, annee: etat.annee, mois: etat.mois };
      const terminerAttente = attente ? commencerAttenteCalendrierMois() : () => {};
      try {
        const donnees = await chargerPlanningParcMoisLecture(demande);
        if (generation !== generationPlanning) return;
        planningCourant = donnees;
        etatPage.calendrierMoisActif = { ...demande, modePlanning: "lecture", planning: donnees };
        // Reconstruire toute la vue à partir de l'état courant, et non uniquement
        // les cases : mois, navigation et données affichées restent synchronisés.
        afficher();
      } catch (error) {
        if (generation !== generationPlanning) return;
        message.textContent = error.message || "Impossible de charger le planning du parc.";
        message.hidden = false;
      } finally {
        terminerAttente();
      }
    }

    // Actualisation après un accès confirmé : même mois, même parc et mêmes filtres.
    etatPage.actualiserPlanningPrincipal = actualiserMoisParc;
    // ABO-RÉZA réutilise la grille permanente, mais pilote seul son mois courant.
    etatPage.allerMoisAboReza = async (cle, {attente=true, catalogue=false}={}) => {
      if (!/^\d{4}-\d{2}$/.test(String(cle || ""))) throw new Error("Choisissez un mois valide.");
      const avant = { annee: etat.annee, mois: etat.mois, planning: planningCourant };
      etat.annee = Number(cle.slice(0,4));
      etat.mois = Number(cle.slice(5,7));
      if (catalogue) {
        generationPlanning++;
        parcSelectionne = null;
        droitsParc = droitsInitiaux;
        etatPage.droitsPlanningParcActifs = droitsInitiaux;
        etatPage.calendrierMoisActif = null;
      }
      if (!parcSelectionne) {
        planningCourant = [];
        afficher();
        enregistrerContextePlanning();
        return;
      }
      // Ne jamais dessiner un mois vide avant de recevoir les disponibilités.
      // Le précédent planning reste visible avec son indicateur de chargement.
      const generation = ++generationPlanning;
      const demande = { parc: parcSelectionne, annee: etat.annee, mois: etat.mois };
      const terminerAttente = attente ? commencerAttenteCalendrierMois() : () => {};
      try {
        // Même lecture que « Changer de parc », mais en ignorant une éventuelle
        // réponse mise en cache avant la dernière réservation ABO-RÉZA.
        cachePlanningParcLecture.clear();
        let donnees = await chargerPlanningParcMoisLecture(demande);
        if (generation !== generationPlanning) return;
        const contientPlagesOuvertes = jours => Array.isArray(jours) && jours.some(jour =>
          jour?.ouvert === true || Object.values(jour?.plages || {}).some(plage => plage?.ouverte === true));
        if (!contientPlagesOuvertes(donnees)) {
          // Un état tout fermé est suspect après un changement de mois du tunnel :
          // refaire une seule lecture sans cache avant de présenter un planning vide.
          cachePlanningParcLecture.clear();
          donnees = await chargerPlanningParcMoisLecture(demande);
          if (generation !== generationPlanning) return;
        }
        if (!Array.isArray(donnees) || donnees.length === 0)
          throw new Error("Aucun jour de planning reçu pour ce mois. Réessayez en changeant de parc.");
        planningCourant = donnees;
        etatPage.calendrierMoisActif = { ...demande, modePlanning: "lecture", planning: donnees };
        afficher();
        enregistrerContextePlanning();
      } catch (erreur) {
        if (generation !== generationPlanning) return;
        etat.annee = avant.annee;
        etat.mois = avant.mois;
        planningCourant = avant.planning;
        afficher();
        message.textContent = erreur.message || "Impossible de charger le planning du parc.";
        message.hidden = false;
        console.error("Échec de chargement du mois ABO-RÉZA", { mois: cle, parc: demande.parc.idparc || demande.parc.id }, erreur);
      } finally {
        terminerAttente();
      }
    };
    // Le bandeau d'abonnement s'insère juste après la croix du planning.
    etatPage.hoteBandeauAboReza = calendrier.querySelector('.lcdp-box-calendrier-mois__card');

    function actualiserMentionAbonnementMois() {
      const source = sourceAbonnementsCalendrierPlanifier();
      const debut = construireDateIso(etat.annee, etat.mois, 1);
      const fin = construireDateIso(etat.annee, etat.mois, new Date(etat.annee, etat.mois, 0).getDate());
      const nombre = abonnementsSurPeriodePlanifier(source ?? etatPage.droitsPlanningParcActifs?.abonnements, debut, fin).length;
      const enSouscription = souscriptionSurPeriodePlanifier(debut, fin);
      mentionAbonnementMois.classList.toggle("lcdp-planifier-mention-abonnement-mois--couvert", nombre > 0 && !enSouscription);
      mentionAbonnementMois.textContent = enSouscription
        ? "Abonnement en cours de souscription sur ce mois."
        : nombre === 1
        ? "Vous avez un abonnement sur ce mois."
        : nombre > 1
          ? "Vous avez " + nombre + " abonnements sur ce mois."
          : Array.isArray(source)
            ? "Vous n’avez pas d’abonnement sur ce mois."
            : "Information d’abonnement indisponible.";
    }

    function afficher() {
      // « accès clos » ne concerne que la consultation d'un parc sélectionné.
      if (itemAccesClos) itemAccesClos.hidden = !parcSelectionne;
      enteteFiltres.classList.toggle("lcdp-planifier-entete-avec-parc", Boolean(parcSelectionne));
      const nomParcEnTete = badgeParc;
      if (nomParcEnTete) {
        nomParcEnTete.textContent = parcSelectionne
          ? libelleCardParcLight(parcSelectionne)
          : "Aucun parc sélectionné";
        // Un parc sélectionné est un titre, pas un badge de statut.
        nomParcEnTete.classList.remove("lcdp-ui-badge--green");
        for (const classe of ["lcdp-ui-badge", "lcdp-ui-badge--context", "lcdp-ui-badge--neutral"]) {
          nomParcEnTete.classList.toggle(classe, !parcSelectionne);
        }
      }
      actualiserPhoto(parcSelectionne);
      courant.textContent = formaterMoisAnnee(etat.annee, etat.mois);
      actualiserMentionAbonnementMois();
      grille.replaceChildren();
      const premierJour = new Date(etat.annee, etat.mois - 1, 1);
      const decalage = (premierJour.getDay() + 6) % 7;
      const nbJours = new Date(etat.annee, etat.mois, 0).getDate();
      for (let i = 0; i < decalage; i++) {
        const vide = templateJour.cloneNode(true);
        vide.classList.add("lcdp-box-card-jour-in-calendrier-mois--empty");
        vide.disabled = true;
        vide.setAttribute("aria-hidden", "true");
        grille.appendChild(vide);
      }
      for (let jour = 1; jour <= nbJours; jour++) {
        const iso = construireDateIso(etat.annee, etat.mois, jour);
        const card = templateJour.cloneNode(true);
        const numero = card.querySelector("[data-lcdp-card-jour-mois-number]");
        if (numero) numero.textContent = String(jour);
        card.dataset.date = iso;
        card.setAttribute("aria-label", iso);
        // Les plages restent véritablement vides : aucun statut de parc n'est simulé.
        card.querySelectorAll("[data-lcdp-card-jour-mois-slot]").forEach(slotPlage => {
          slotPlage.hidden = true;
          slotPlage.replaceChildren();
        });
        // Calendrier général : les abonnements colorent déjà les jours à venir,
        // sans attendre qu'un parc soit sélectionné.
        card.classList.add(
          "lcdp-box-card-jour-in-calendrier-mois--planning-lecture",
          "lcdp-planifier-jour--sans-parc"
        );
        if (iso >= aujourdhui && jourCouvertParAbonnementCalendrierPlanifier(iso)) {
          card.classList.add("lcdp-planifier-jour--abonnement-couvert");
        }
        if (iso < aujourdhui) {
          card.classList.add("lcdp-box-card-jour-in-calendrier-mois--past");
          card.disabled = true;
        } else if (iso === aujourdhui) {
          card.classList.add("lcdp-box-card-jour-in-calendrier-mois--today");
        }
        // Les réservations et invitations du membre sont indépendantes du parc choisi.
        afficherReservationsSurPlagesPlanifier(card, iso);
        // Le calendrier général n'utilise pas creerCardJourCalendrier :
        // réappliquer ici les accès provisoires du panier après les réservations.
        if (window.LCDP_ABOREZA?.actif()) {
          window.LCDP_ABOREZA.marquerAccesProvisoires(card, iso);
        }
        // Aucune action sur les jours avant définition des filtres.
        grille.appendChild(card);
      }
      if (parcSelectionne) {
        meta.textContent = "";
        meta.hidden = true;
        // Le département est déjà dans le titre ; aucune seconde étiquette géographique.
        departementParc.textContent = "";
        departementParc.hidden = true;
        message.hidden = true;
        remplirGrilleCalendrier(grille, {
          parc: parcSelectionne, annee: etat.annee, mois: etat.mois, modePlanning: "lecture"
        }, planningCourant);
      } else {
        meta.hidden = true;
        departementParc.hidden = true;
      }
      const modeGuide = Boolean(window.LCDP_ABOREZA?.actif());
      precedent.disabled = modeGuide || etat.annee * 12 + etat.mois <= borne;
      // ABO-RÉZA commande automatiquement le mois après 2 accès.
      suivant.disabled = modeGuide;
      if (modeCoachPlanifierActif) void igChargerMois();
    }
    async function naviguerMoisMensuel(delta) {
      if (window.LCDP_ABOREZA?.actif() || grille.inert) return;
      const prochain = { ...etat };
      changerMois(prochain, delta);
      if (prochain.annee * 12 + prochain.mois < borne) return;
      const cle = String(prochain.annee) + "-" + String(prochain.mois).padStart(2, "0");
      if (delta > 0 && droitsParc && cle > droitsParc.moisMaximum) {
        await afficherLimiteConsultationPlanning(droitsParc, cle);
        return;
      }
      if (!parcSelectionne) {
        Object.assign(etat, prochain);
        planningCourant = [];
        afficher();
        enregistrerContextePlanning();
        return;
      }
      // Garder le mois précédent intact pendant la lecture du mois demandé.
      const generation = ++generationPlanning;
      const demande = { parc: parcSelectionne, ...prochain };
      const terminerAttente = commencerAttenteCalendrierMois();
      try {
        const donnees = await chargerPlanningParcMoisLecture(demande);
        if (generation !== generationPlanning) return;
        Object.assign(etat, prochain);
        planningCourant = donnees;
        etatPage.calendrierMoisActif = { ...demande, modePlanning: "lecture", planning: donnees };
        afficher();
        enregistrerContextePlanning();
      } catch (error) {
        if (generation !== generationPlanning) return;
        message.textContent = error.message || "Impossible de charger le planning du parc.";
        message.hidden = false;
      } finally {
        terminerAttente();
      }
    }
    precedent.addEventListener("click", () => naviguerMoisMensuel(-1).catch(console.error));
    suivant.addEventListener("click", () => naviguerMoisMensuel(1).catch(console.error));
    fermer.addEventListener("click", () => {
      fermer.blur();
      if (navigationParcs?.light && retourListePlanningVisuel && restaurerListePlanningVisuel()) return;
      // Fermer le mode d'achat revient au planning, sans annuler le panier.
      // Ne jamais rediriger vers l'accueil membre depuis ABO-RÉZA.
      if (preparationAbonnementPlanifier || window.LCDP_ABOREZA?.actif()) {
        if (window.LCDP_ABOREZA?.actif()) {
          window.LCDP_ABOREZA.quitter().catch(erreur => console.error('Fermeture ABO-RÉZA :', erreur));
        } else {
          preparationAbonnementPlanifier = false;
          afficher();
          enregistrerContextePlanning();
        }
        return;
      }
      if (retourListePlanningVisuel && restaurerListePlanningVisuel()) return;
      if (parcSelectionne) {
        // Fermer la VUE Parc sans quitter PLANIFIER : calendrier général conservé,
        // même mois, mêmes filtres et réservations membre en mémoire.
        parcSelectionne = null;
        planningCourant = [];
        droitsParc = droitsInitiaux;
        etatPage.calendrierMoisActif = null;
        etatPage.droitsPlanningParcActifs = droitsInitiaux;
        generationPlanning++;
        afficher();
        enregistrerContextePlanning();
        if(resultatsAlerteActifs && navigationParcs){
          const vue=document.getElementById("lcdp-planifier-parcs-vue");
          if(vue)vue.hidden=false;
          document.body.classList.add("lcdp-planifier-vue-parcs-active");
        }
        return;
      }
      // La croix du planning général revient à la page précédente, avec accueil en repli.
      // Afficher l'attente AVANT de quitter PLANIFIER : aucun temps mort visuel.
      if (document.getElementById("lcdp-retour-accueil-attente")) return;
      const masque = document.createElement("div");
      masque.id = "lcdp-retour-accueil-attente";
      masque.setAttribute("role", "status");
      masque.setAttribute("aria-label", "Retour à l'accueil en cours");
      const gif = creerSpinnerPlanifier("Retour à l’accueil en cours");
      // Centrage autonome : ne dépend pas du chargement du CSS du workflow.
      Object.assign(masque.style, {
        position: "absolute", inset: "0", width: "100%", height: "100%",
        zIndex: "2147483647", display: "flex", alignItems: "center",
        justifyContent: "center", margin: "0", padding: "0"
      });
      Object.assign(gif.style, { margin: "0", flex: "none" });
      masque.appendChild(gif);
      hoteDialoguesPlanifier().appendChild(masque);
      // Peindre l'attente, sans dépendre exclusivement de requestAnimationFrame
      // (susceptible d'être suspendu sur certains navigateurs/onglets).
      let navigationLancee = false;
      const retournerAccueil = () => {
        if (navigationLancee) return;
        navigationLancee = true;
        const destination=construireUrlMembre("/ESPACE-MEMBRE/accueil-membre.html");
        if(!window.LCDP_NAVIGATION_RETOUR?.retourner(destination))window.location.replace(destination);
      };
      window.setTimeout(retournerAccueil, 250);
      window.requestAnimationFrame(() => window.requestAnimationFrame(retournerAccueil));
    });
    slot.replaceChildren(calendrier);
    // Photo, filtre, suivi éventuel puis calendrier : aucun doublon de titre.
    const suiviMois = document.createElement("div");
    suiviMois.dataset.lcdpMoisSuivi = "";
    carteMois.prepend(entetePage);
    enteteFiltres.parentElement.after(suiviMois);
    afficher();

  }

  async function chargerEtatMembre() {
    if (!ENDPOINT_INDEX_MEMBRE) {
      throw new Error("Le service d’état membre n’est pas configuré.");
    }

    const reponse = await fetch(ENDPOINT_INDEX_MEMBRE + "/index", {
      signal: AbortSignal.timeout(12000),
      method: "GET",
      credentials: "include",
      cache: "no-store",
      headers: { "Accept": "application/json" }
    });

    const resultat = await reponse.json().catch(() => null);

    if (reponse.status === 401) {
      redirigerConnexionMembre("inactive");
      return { abonne: false, abonnementSuspendu: false, abonnementAnnuleNonPaye: false, paiementSuspension: null, statudaConnue: false, statuda: null, datenext: null };
    }

    if (!reponse.ok || !resultat || !reponseApiOk(resultat)) {
      throw new Error(messageErreurApi(resultat, "Impossible de vérifier l’état membre."));
    }

    return {
      sessionConfirmee: resultat.connected === true && resultat.success === true,
      statutCompte: resultat.statutCompte,
      compteSuspendu: resultat.compteSuspendu === true,
      ecritureAutorisee: resultat.ecritureAutorisee === true,
      abonne: valeurBooleenneVraie(resultat.abonne),
      typeabo: resultat.abonnementEnCours?.typeabo || resultat.abonnementEnCours?.typeaboPrix || "",
      statutaboEnCours: resultat.abonnementEnCours?.statutabo || "",
      abonnementSuspendu: valeurBooleenneVraie(resultat.abonnementSuspendu || resultat.suspendu),
      abonnementAnnuleNonPaye: valeurBooleenneVraie(resultat.abonnementAnnuleNonPaye || resultat.abonnementAnnule || resultat.annuleNonPaye),
      causesSuspension: Array.isArray(resultat.causesSuspension) ? resultat.causesSuspension : [],
      paiementSuspension: resultat.paiementSuspension || resultat.paiementRegularisation || null,
      statudaConnue: Object.prototype.hasOwnProperty.call(resultat, "statuda"),
      statuda: normaliserStatudaReservation(resultat.statuda),
      datenext: resultat.datenext || null
    };
  }

  function afficherEtatMembre(etat) {
    let mention = document.getElementById("mention-statut-membre");

    if (!mention) {
      const entetePage = document.querySelector(".lcdp-page-header");
      if (!entetePage) return;

      mention = document.createElement("p");
      mention.id = "mention-statut-membre";
      mention.className = "lcdp-mention-connexion";
      entetePage.appendChild(mention);
    }

    // Même étiquette que les autres pages membres, y compris si l'élément est recréé.
    mention.classList.add("lcdp-etiquette-statut-membre");
    mention.textContent = preparationAbonnementPlanifier ? "ABONNEMENT" : etat && etat.abonne ? "MEMBRE ABONNÉ" : "MEMBRE INVITÉ";
    afficherSuspensionMembre(etat);
  }

  function afficherSuspensionMembre(etat) {
    const mention = document.getElementById("mention-statut-membre");
    if (!mention || !mention.parentNode) return;

    let bloc = document.getElementById("mention-suspension-abonnement-membre");

    if (!etat || etat.abonnementSuspendu !== true) {
      if (bloc) bloc.remove();
      return;
    }

    if (!bloc) {
      bloc = document.createElement("div");
      bloc.id = "mention-suspension-abonnement-membre";
      bloc.className = "lcdp-mention-connexion lcdp-mention-suspension-abonnement";
      const media = mention.closest(".lcdp-planifier-entete-photo > .lcdp-box-card-parc__media");
      (media || mention).insertAdjacentElement("afterend", bloc);
    }

    bloc.innerHTML = "";

    const delaiPaiementDepasse = paiementSuspensionDelaiDepasse(etat?.paiementSuspension);

    const texte = document.createElement("span");
    texte.textContent = delaiPaiementDepasse
      ? "[Règlement indisponible]"
      : "[Votre abonnement est suspendu (non payé)]";
    bloc.appendChild(texte);

    const bouton = document.createElement("button");
    bouton.type = "button";
    bouton.className = "lcdp-button lcdp-button-secondary lcdp-workflow-micro-action";
    bouton.classList.toggle("lcdp-workflow-micro-action--paiement-depasse", delaiPaiementDepasse);
    bouton.setAttribute("aria-disabled", delaiPaiementDepasse ? "true" : "false");
    bouton.textContent = "Payer";
    bouton.addEventListener("click", () => {
      gererPaiementSuspensionMembre(etat).catch(console.error);
    });
    bloc.appendChild(bouton);
  }

  async function ouvrirDialogueImpayePlanifier(message) {
    const choix = await afficherDialogueInformationPlanifier({
      titre: "Abonnement impayé", message, libelleAction: "Payer",
      valeurAction: "payer", profil: "abonnement-impaye", annulable: true
    });
    if (choix === "payer") await gererPaiementSuspensionMembre(etatMembre);
  }

  async function gererPaiementSuspensionMembre(etat) {
    await afficherEcheancesPaiementSuspension(etat);
  }

  async function afficherEcheancesPaiementSuspension(etat) {
    window.location.assign(construireUrlMembre("/ESPACE-MEMBRE/paiements-en-attente.html?origine=planifier"));
  }

  function echeancesPaiementSuspension(paiement) {
    const source = Array.isArray(paiement?.echeances) ? paiement.echeances : [];
    const echeances = source
      .map((echeance) => ({
        numero: Number(echeance?.numero || echeance?.echeance || 0),
        date: echeance?.date || "",
        montant: echeance?.montant ?? ""
      }))
      .filter((echeance) => echeance.numero >= 1);

    if (!echeances.length && paiement?.echeance) {
      echeances.push({
        numero: Number(paiement.echeance || 1),
        date: paiement.date || "",
        montant: paiement.montant ?? ""
      });
    }

    return echeances;
  }

  function messageDelaiPaiementDepasse() {
    return "Le règlement de cette échéance est indisponible.";
  }

  function messageBlocageNouvelleDate(etat) {
    if (abonnementAnnuleNonPaye(etat)) {
      return "Le règlement de cet abonnement est indisponible.";
    }

    if (etat && etat.abonnementSuspendu === true) {
      return "Votre abonnement est suspendu (non payé).";
    }

    if (!etat || (etat.abonne !== true && !membreAbonne())) {
      return "Vous devez être membre abonné pour planifier votre activité.";
    }

    return "";
  }

  function normaliserStatudaReservation(value) {
    const statut = String(value || "").trim().toLowerCase();

    if (!statut) return null;
    if (statut === "oui") return "oui";
    if (["encours", "en_cours", "attente"].includes(statut)) return "encours";
    // Toute autre valeur non vide signifie qu'une demande de DA existe sans validation.
    return "non";
  }

  function formaterDateDaReservation(value) {
    if (!value) return "une date communiquée par le club";

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value).slice(0, 10);

    return date.toLocaleDateString("fr-FR", {
      timeZone: "Europe/Paris",
      day: "2-digit",
      month: "2-digit",
      year: "numeric"
    });
  }

  function abonnementAnnuleNonPaye(etat) {
    if (!etat) return false;

    if (etat.abonnementAnnuleNonPaye === true) {
      return true;
    }

    return paiementSuspensionDelaiDepasse(etat.paiementSuspension);
  }

  function paiementSuspensionDelaiDepasse(paiement) {
    if (!paiement || typeof paiement !== "object") return false;

    if (valeurBooleenneVraie(paiement.delaiPaiementDepasse) || valeurBooleenneVraie(paiement.abonnementAnnuleNonPaye)) {
      return true;
    }

    return false; // La fin du contrat ne rend pas les échéances inexigibles.
  }


  function dateIsoPaiementDepuisValeur(value) {
    const texte = String(value || "").trim();
    const match = texte.match(/^(\d{4})-(\d{2})-(\d{2})/);

    if (match) {
      return match[1] + "-" + match[2] + "-" + match[3];
    }

    const date = new Date(texte);

    if (Number.isNaN(date.getTime())) return "";

    return dateHeureParisPaiement(date).dateIso;
  }

  function dateHeureParisPaiement(date) {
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

  function formaterDatePaiementSuspension(value) {
    if (!value) return "Non renseignée";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    return date.toLocaleDateString("fr-FR", {
      timeZone: "Europe/Paris", day: "2-digit", month: "2-digit", year: "numeric"
    });
  }

  function formaterMontantPaiementSuspension(value) {
    const nombre = Number(String(value ?? "").replace(",", "."));
    if (!Number.isFinite(nombre)) return "Non renseigné";
    return nombre.toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
  }

  function valeurBooleenneVraie(valeur) {
    return valeur === true || valeur === "true" || valeur === 1 || valeur === "1";
  }

  async function actualiserBurgerMembre(abonne) {
    if (typeof window.LCDP_initialiserMenuBurgerMembre === "function") {
      await window.LCDP_initialiserMenuBurgerMembre({
        etatMembre: {
          abonne: abonne === true
        }
      });
    }
  }

  async function initialiserListeParcs() {
    const slot = document.getElementById("lcdp-liste-card-parcs-slot");

    if (!slot) {
      throw new Error("Slot liste des parcs introuvable.");
    }

    afficherAttenteListeParcs(
      "Construction de la liste des parcs…",
      false
    );

    const [
      fragmentListe,
      fragmentCard,
      fragmentCardLight,
      fragmentListeDiaporama,
      fragmentShiftDetailParc,
      fragmentJour,
      fragmentHeure
    ] = await Promise.all([
      chargerFragmentListeParcs("/HTMLBASE/04-liste-card.html"),
      chargerFragmentListeParcs("/HTMLBASE/04-card-parc.html"),
      chargerFragmentListeParcs("/HTMLBASE/04-card-parc-light.html"),
      chargerFragmentListeParcs("/HTMLBASE/04-liste-card-diaporama.html"),
      chargerFragmentListeParcs("/HTMLBASE/04-shift-detail-parc.html"),
      chargerFragmentListeParcs("/HTMLBASE/04-card-jour-in-calendrier-mois.html"),
      chargerFragmentListeParcs("/HTMLBASE/04-card-heure-in-calendrier-jour.html")
    ]);
    const listeCard = fragmentListe.querySelector(
      "[data-lcdp-box-liste-card]"
    );

    if (!listeCard) {
      throw new Error("Structure List Card parcs incomplète.");
    }

    listeCard.classList.add("lcdp-box-liste-card--encadree");
    etatPage.templateListeParcs = listeCard;

    etatPage.templateCardParc = fragmentCard.querySelector("[data-lcdp-card-parc]");
    etatPage.templateCardParcLight = fragmentCardLight.querySelector("[data-lcdp-card-parc-light]");
    etatPage.templateListeParcsDiaporama = fragmentListeDiaporama.querySelector("[data-lcdp-liste-card-diaporama]");

    // Styles du diaporama chargés directement par le CSS central.
    etatPage.templateShiftDetailParc = fragmentShiftDetailParc.querySelector("[data-lcdp-box-shift-detail-parc]");

    etatPage.templateJourMois = fragmentJour.querySelector("[data-lcdp-card-jour-mois]");

    etatPage.templateHeureJour = fragmentHeure.querySelector("[data-lcdp-card-heure-jour]");

    if (
      !etatPage.templateListeParcs ||
      !etatPage.templateCardParc ||
      !etatPage.templateCardParcLight ||
      typeof window.LCDP_creerCardParcLight !== "function" ||
      !etatPage.templateListeParcsDiaporama ||
      !etatPage.templateShiftDetailParc ||
      !etatPage.templateJourMois ||
      !etatPage.templateHeureJour
    ) {
      throw new Error(
        "Templates liste, parc, shift détail parc, " +
        "jour ou heure introuvables."
      );
    }
  }

  // Le menu historique PLANIFIER est ouvert depuis la commande Veille du catalogue.
  let veilleEnCours = false;
  function commencerAttenteVeille(bouton) {
    const picto = bouton?.querySelector(".lcdp-box-commande-bar__icone");
    if (!picto) return () => {};
    const spinner = creerSpinnerPlanifier("Chargement des outils de recherche")
      .querySelector(".lcdp-loading-spinner");
    spinner.classList.add("lcdp-box-commande-bar__icone");
    const busy = bouton.getAttribute("aria-busy");
    const etaitDesactive = bouton.disabled;
    bouton.setAttribute("aria-busy", "true");
    bouton.disabled = true;
    picto.replaceWith(spinner);
    let restaure = false;
    return () => {
      if (restaure) return;
      restaure = true;
      spinner.replaceWith(picto);
      bouton.disabled = etaitDesactive;
      if (busy === null) bouton.removeAttribute("aria-busy");
      else bouton.setAttribute("aria-busy", busy);
    };
  }

  async function ouvrirMenuVeillePlanifier() {
    if (veilleEnCours || !navigationParcs?.light || estPlanningDansTunnelCommande()) return;
    veilleEnCours = true;
    const terminer = commencerAttenteVeille(document.getElementById("bouton-veille"));
    try {
      await attendreRenduAttenteLocale();
      const controle = await window.LCDP_chargerControleOuverture();
      let promesseChoix = null, permanent = false;
      const resultat = await controle.ouvrir({
        fonctionnalite: "planifier", origine: "planifier", retourSessionInactive: true,
        attenteLocale: true, onAffiche: terminer,
        afficher: ({etat, signal, onAffiche}) => {
          permanent = etat.abonne === true && controle.estPermanent(etat) && !controle.refusFonctionnalite(etat, "planifier-ia");
          // Le contrôle se termine à onAffiche, pas à la fermeture de la boîte.
          // Conserver sa promesse de choix au-delà de cette notification.
          promesseChoix = ouvrirChoixVeille(permanent, onAffiche, signal);
          return promesseChoix;
        }
      });
      terminer();
      if (resultat === "non_connecte") { redirigerConnexionMembre("inactive"); return; }
      if (resultat !== "autorise" || !promesseChoix) return;
      const choix = await promesseChoix;
      if (!choix) return;
      if (choix === "parc") {
        if (navigationParcs?.mode === "carte") basculerVueParcs("liste");
        return;
      }
      if (choix === "ia") {
        if (!permanent) return;
        const issue = await controle.ouvrir({
          fonctionnalite: "planifier-ia", origine: "planifier", retourSessionInactive: true,
          afficher: async ({onAffiche}) => demanderOuvertureRechercheIaShift(onAffiche)
        });
        if (issue === "non_connecte") redirigerConnexionMembre("inactive");
        return;
      }
      if (choix !== "express" && choix !== "alerte") return;
      if (typeof window.LCDP_ouvrirFormulaireAlertePlanifier !== "function") {
        await chargerScriptMembreUneFois("/ESPACE-MEMBRE/alerte-planifier-formulaire.js");
      }
      if (typeof window.LCDP_ouvrirFormulaireAlertePlanifier !== "function") throw new Error("Formulaire de recherche indisponible.");
      if (choix === "express") {
        await window.LCDP_ouvrirFormulaireAlertePlanifier({express:true, origine:"planifier"});
      } else {
        await window.LCDP_alerteNavigation.accueil({
          permanent, creer: () => window.LCDP_ouvrirFormulaireAlertePlanifier({permanent, origine:"planifier"})
        });
      }
    } catch (err) {
      if (err?.profil === "information") await afficherDialogueInformationPlanifier({titre:"Veille", message:err.message});
      else await afficherAlerteSuperposee(err?.message || "Recherche indisponible.");
    } finally { terminer(); veilleEnCours = false; }
  }

  async function ouvrirChoixVeille(permanent,onAffiche,signal) {
    const slot = document.getElementById("lcdp-lightbox-slot");
    if (!slot) throw new Error("Emplacement de lightbox introuvable.");
    const fragment = await chargerFragmentMembre("/ESPACE-MEMBRE/box-choix-planifier.html");
    if(signal?.aborted)throw signal.reason;
    slot.replaceChildren(fragment);
    const dialogue = slot.querySelector("[data-lcdp-choix-planifier]");
    const fermerBouton = slot.querySelector("[data-lcdp-choix-fermer]");
    const choixIa = slot.querySelector('[data-lcdp-choix-action="ia"]');
    if (!dialogue || !fermerBouton || !choixIa) throw new Error("Structure du choix PLANIFIER incomplète.");
    if (permanent) {
      choixIa.disabled = false;
      choixIa.removeAttribute("aria-disabled");
      choixIa.classList.remove("lcdp-planifier-choix__option--disabled");
      choixIa.classList.add("lcdp-planifier-choix__option--alerte");
      slot.querySelector("[data-lcdp-choix-bientot]")?.remove();
    }
    return new Promise(resolve => {
      let termine = false;
      const precedent = document.activeElement;
      const controle = new AbortController();
      function fermer(valeur) {
        if (termine) return;
        termine = true;
        controle.abort();
        slot.replaceChildren();
        if (precedent?.isConnected) precedent.focus({ preventScroll: true });
        resolve(valeur);
      }
      signal?.addEventListener("abort", () => fermer(null), { once: true, signal: controle.signal });
      fermerBouton.addEventListener("click", () => fermer(null), { signal: controle.signal });
      dialogue.addEventListener("click", event => {
        if (event.target === dialogue) fermer(null);
      }, { signal: controle.signal });
      dialogue.querySelectorAll("[data-lcdp-choix-action]:not(:disabled)").forEach(bouton => {
        bouton.addEventListener("click", () => fermer(bouton.dataset.lcdpChoixAction), { signal: controle.signal });
      });
      document.addEventListener("keydown", event => {
        if (event.key === "Escape") { fermer(null); return; }
        if (event.key !== "Tab") return;
        const focus = Array.from(dialogue.querySelectorAll("button:not(:disabled)"));
        const premier = focus[0], dernier = focus[focus.length - 1];
        if (event.shiftKey && document.activeElement === premier) {
          event.preventDefault(); dernier.focus();
        } else if (!event.shiftKey && document.activeElement === dernier) {
          event.preventDefault(); premier.focus();
        }
      }, { signal: controle.signal });
      onAffiche?.();
      const cibleFocus=fermerBouton.closest('[role="dialog"], [role="alertdialog"], .lcdp-boite-dialogue, .lcdp-dialogue-ref')||slot;cibleFocus.tabIndex=-1;cibleFocus.focus({preventScroll:true});
    });
  }

  async function initialiserCommandeBarReserver() {
    const slot = document.getElementById("lcdp-commande-bar-reserver-slot");
    const boutonDepartement = document.getElementById("bouton-changer-departement");
    const boutonCarte = document.getElementById("bouton-voir-carte");

    const boutonVeille = document.getElementById("bouton-veille");
    if (!slot || !boutonDepartement || !boutonCarte || !boutonVeille) {
      throw new Error("Structure Command Bar réserver incomplète.");
    }

    ajouterPictoCommandeBar(
      boutonDepartement,
      "/IMAG/PICTO/picto-changer-donnees.svg",
      "CHANGER"
    );
    ajouterPictoCommandeBar(
      boutonCarte,
      "/IMAG/PICTO/picto-localiser.svg",
      "CARTE"
    );

    boutonDepartement.setAttribute("aria-label", "Changer de département");
    boutonCarte.setAttribute("aria-label", "Voir la carte");

    const fragment = await chargerFragmentListeParcs("/HTMLBASE/04-commande-bar.html");
    const commandeBar = fragment.querySelector("[data-lcdp-box-commande-bar]");
    const actions = fragment.querySelector("[data-lcdp-commande-bar-actions]");

    if (!commandeBar || !actions) {
      throw new Error("Objet Command Bar incomplet.");
    }

    commandeBar.classList.add("lcdp-box-commande-bar--encadree");

    // Parcours visuel : liste et carte ; autres parcours : modes historiques.
    actions.append(boutonDepartement, boutonCarte, boutonVeille);
    boutonVeille.addEventListener("click", () => ouvrirMenuVeillePlanifier());
    commandeBar.classList.add("lcdp-commande-parcs-modes");
    boutonCarte.setAttribute("aria-controls", "lcdp-planifier-parcs-carte");
    boutonCarte.setAttribute("aria-expanded", "false");
    boutonCarte.addEventListener("click", () => {
      if (!navigationParcs) return;
      if (navigationParcs.mode === "carte") basculerVueParcs(resultatsExpressActifs || navigationParcs.light ? "liste" : "diaporama");
      else basculerVueParcs("carte");
    });

    slot.replaceChildren(commandeBar);
    slot.hidden = true;
    slot.setAttribute("aria-hidden", "true");
  }


  function basculerVueParcs(mode) {
    const navigation = navigationParcs;
    if (!navigation) return;
    if (navigation.active && mode !== "carte") quitterCarteParcs();
    navigation.mode = mode;
    actualiserVueParcs();
    if (mode === "carte") afficherCarteParcs();
  }

  function actualiserVueParcs() {
    const navigation = navigationParcs;
    if (!navigation) return;
    navigation.liste.hidden = navigation.mode !== "liste";
    navigation.zoneDiaporama.hidden = navigation.mode !== "diaporama";
    navigation.zoneCarte.hidden = navigation.mode !== "carte";
    const boutonCarte = document.getElementById("bouton-voir-carte");
    const boutonVeille = document.getElementById("bouton-veille");
    if (boutonVeille) boutonVeille.hidden = !navigation.light || navigation.changementParc || estPlanningDansTunnelCommande();
    const retourEnListe = Boolean(resultatsExpressActifs || navigation.light);
    const barre = document.querySelector("#lcdp-commande-bar-reserver-slot [data-lcdp-box-commande-bar]");
    const boutonDepartement = document.getElementById("bouton-changer-departement");
    if (barre) {
      barre.classList.toggle("lcdp-box-commande-bar--encadree", !navigation.light);
      barre.classList.toggle("lcdp-commande-parcs-modes", !navigation.light);
      barre.classList.toggle("lcdp-commande-parcs-labels", navigation.light);
      barre.classList.toggle("lcdp-commande-parcs-veille", Boolean(boutonVeille && !boutonVeille.hidden));
    }
    for (const [bouton, variante, classe] of [[boutonCarte, "lcdp-ui-badge--amber", "lcdp-button-orange"], [boutonDepartement, "lcdp-ui-badge--green", "lcdp-button-primary"]]) {
      if (!bouton) continue;
      bouton.classList.toggle("lcdp-button", !navigation.light);
      bouton.classList.toggle(classe, !navigation.light);
      bouton.classList.toggle("lcdp-ui-badge", navigation.light);
      bouton.classList.toggle(variante, navigation.light);
    }
    if (boutonDepartement) ajouterPictoCommandeBar(boutonDepartement, "/IMAG/PICTO/picto-changer-donnees.svg", navigation.light ? "FRANCE" : "CHANGER");
    navigation.liste.querySelector("[data-lcdp-box-liste-card]")?.classList.toggle("lcdp-box-liste-card--encadree", !navigation.light);
    if (boutonCarte) ajouterPictoCommandeBar(boutonCarte,
      navigation.mode === "carte" ? "/IMAG/PICTO/picto-galerie-cadre.svg" : "/IMAG/PICTO/picto-localiser.svg",
      navigation.mode === "carte" ? (retourEnListe ? "LISTE" : "DIAPORAMA") : "CARTE");
    if (boutonCarte) boutonCarte.setAttribute("aria-label", navigation.mode === "carte" ? (retourEnListe ? "Voir la liste" : "Voir le diaporama") : "Voir la carte");
    if (navigation.mode === "diaporama") afficherDiaporamaParcs();
  }

  function afficherDiaporamaParcs() {
    const navigation = navigationParcs;
    if (!navigation || !etatPage.templateListeParcsDiaporama || !etatPage.templateCardParc) return;
    const liste = etatPage.templateListeParcsDiaporama.cloneNode(true);
    const zone = liste.querySelector("[data-lcdp-liste-card-diaporama-list]");
    if (!zone) return;
    for (const parc of etatPage.parcs) zone.appendChild(creerCardParc(parc));
    if (!etatPage.parcs.length) {
      const message = document.createElement("p");
      message.setAttribute("role", "status");
      message.textContent = resultatsAlerteActifs ? "Aucun parc ne correspond aux critères de cette recherche." : "Il n’y a pas encore de parc dans ce département.";
      message.classList.add("lcdp-box-liste-card-diaporama__message");
      zone.appendChild(message);
    }
    navigation.zoneDiaporama.replaceChildren(liste);
  }

  // La carte light est un objet autonome ; la carte historique reste distincte.
  function libelleCardParcLight(parc) {
    return window.LCDP_nomParcPhoto(nomParcAvecDepartementPlanifier(parc));
  }

  function creerCardParcLight(parc) {
    const nom = String(parc.nom || parc.nomparc || "Parc").trim() || "Parc";
    const titre = libelleCardParcLight(parc);
    return window.LCDP_creerCardParcLight(etatPage.templateCardParcLight, {
      idparc: parc.idparc || parc.id,
      nom,
      titre,
      photoRecto: construireUrlImageParc(parc),
      photoDefaut: construireUrlObjet(DOSSIER_IMAGES_PARC_OBJET + "/cardlogo.webp"),
      pictoPlanning: construireUrlObjet("/IMAG/PICTO/picto-planning.svg"),
      planningDisponible: !estParcProjet(parc)
    });
  }

  function creerCardParc(parc) {
    const card = etatPage.templateCardParc.cloneNode(true);
    // Les boutons du verso utilisent exactement le format de la Card Parc Réserver.
    card.classList.add("lcdp-card--commandes");
    const contenuParc = card.querySelector("[data-lcdp-box-card-parc]");
    if (!contenuParc) throw new Error("Contenu de la Card Parc introuvable.");
    const cardListe = remplirCardParc(contenuParc, parc, { afficherTitreTexte: true });
    const idparc = String(parc.idparc || parc.id || "");
    const nom = String(parc.nom || parc.nomparc || "Parc").trim() || "Parc";
    const retourner = card.querySelector("[data-lcdp-diaporama-retourner]");
    const fermer = card.querySelector("[data-lcdp-diaporama-fermer]");
    const contenuVerso = card.querySelector("[data-lcdp-diaporama-dos-contenu]");
    const mediaListe = cardListe.querySelector(".lcdp-box-card-parc__media");
    const corpsListe = cardListe.querySelector(".lcdp-box-card-parc__body");
    card.dataset.idparc = idparc;
    // Le recto reçoit le média COMPLET de la carte en liste : image,
    // remplacement en cas d’erreur et bandeau PREPA déjà initialisé.
    if (retourner && mediaListe) retourner.appendChild(mediaListe);
    // Le verso réutilise les boutons et le lien de la Card Parc classique.
    // L'extrait est volontairement bref : la fiche contient le texte complet.
    if (contenuVerso && corpsListe) {
      contenuVerso.replaceChildren(corpsListe);
      // Libellé spécifique au diaporama ; la Card Parc classique reste inchangée.
      const boutonPlanifier = contenuVerso.querySelector('[data-action="voir-planning-parc"]');
      if (boutonPlanifier) {
        const libellePlanifier = boutonPlanifier.querySelector(".lcdp-card-action-libelle");
        if (libellePlanifier) libellePlanifier.textContent = "Planifier";
        boutonPlanifier.setAttribute("aria-label", "Planifier une visite au parc " + nom);
        if (!boutonPlanifier.classList.contains("lcdp-card-action--projet")) {
          boutonPlanifier.setAttribute("data-lcdp-tooltip", "Planifier une visite au parc " + nom);
        }
      }
      const descriptionVerso = contenuVerso.querySelector("[data-lcdp-card-parc-description]");
      if (descriptionVerso) {
        descriptionVerso.dataset.lcdpDiaporamaExtrait = "true";
        rendreDescriptionCardParc(
          descriptionVerso,
          nettoyerTexteCourt(descriptionVerso.dataset.lcdpDescriptionComplete || "", 75)
        );
      }
    }
    const mettreAJour = ouvert => {
      card.classList.toggle("is-retourne", ouvert);
      retourner?.setAttribute("aria-expanded", String(ouvert));
      card.querySelector("[data-lcdp-diaporama-dos]")?.setAttribute("aria-hidden", String(!ouvert));
      if (fermer) fermer.tabIndex = ouvert ? 0 : -1;
      contenuVerso?.querySelectorAll("button").forEach(bouton => {
        bouton.tabIndex = ouvert ? 0 : -1;
      });
    };
    // Même carte utilisée dans le diaporama et le cartouche de la carte.
    // Un parc en préparation ne possède pas de verso interactif.
    retourner?.addEventListener("click", () => {
      if (estParcProjet(parc)) {
        void informerParcProjet(parc);
        return;
      }
      mettreAJour(true);
    });
    fermer?.addEventListener("click", () => { mettreAJour(false); retourner?.focus(); });
    mettreAJour(false);
    // N’activer la transition 3D qu’après le premier rendu du recto.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (card.isConnected) card.classList.add("is-ready");
    }));
    return card;
  }

  function quitterCarteParcs() {
    const navigation = navigationParcs;
    if (!navigation) return;
    navigation.active = false;
    navigation.numero += 1;
    navigation.controleur?.detruire();
    navigation.controleur = null;
    navigation.zoneCarte.replaceChildren();
    navigation.zoneCarte.classList.remove("is-loading");
    navigation.zoneCarte.hidden = true;
    navigation.liste.hidden = navigation.mode !== "liste";
    const bouton = document.getElementById("bouton-voir-carte");
    ajouterPictoCommandeBar(bouton, "/IMAG/PICTO/picto-localiser.svg", "CARTE");
    bouton?.setAttribute("aria-label", "Voir la carte");
    bouton?.setAttribute("aria-expanded", "false");
  }

  async function afficherCarteParcs() {
    const navigation = navigationParcs;
    if (!navigation) return;
    const numero = ++navigation.numero;
    const estCourante = () => navigationParcs === navigation && navigation.active && numero === navigation.numero;
    navigation.active = true;
    navigation.controleur?.detruire();
    navigation.controleur = null;
    navigation.liste.hidden = true;
    navigation.zoneDiaporama.hidden = true;
    navigation.zoneCarte.hidden = false;
    navigation.zoneCarte.classList.add("is-loading");
    const bouton = document.getElementById("bouton-voir-carte");
    const retourListe = navigation.light || resultatsExpressActifs;
    ajouterPictoCommandeBar(bouton, "/IMAG/PICTO/picto-galerie-cadre.svg", retourListe ? "LISTE" : "DIAPORAMA");
    bouton?.setAttribute("aria-label", retourListe ? "Voir la liste" : "Voir le diaporama");
    bouton?.setAttribute("aria-expanded", "true");
    const attente = document.createElement("div");
    attente.className = "lcdp-planifier-parcs-chargement lcdp-planifier-carte-attente";
    attente.setAttribute("role", "status");
    attente.setAttribute("aria-label", "Chargement de la carte des parcs");
    attente.appendChild(creerSpinnerPlanifier("Chargement de la carte…"));
    navigation.zoneCarte.replaceChildren(attente);
    const parcs = [...etatPage.parcs];
    const departement = etatPage.departement;
    try {
      // Un département valide peut être sans parc : la carte reste accessible.
      // Moteur de carte dédié à PLANIFIER, indépendant de LCDP_FicheParc.
      await chargerScriptPublicUneFois("/ESPACE-MEMBRE/carte-diaporama.js");
      const moteurCarte = window.LCDP_CARTE_DIAPORAMA;
      if (!estCourante()) return;
      if (typeof moteurCarte?.rendreCarteDansConteneur !== "function") {
        throw new Error("La carte du diaporama n’a pas pu être chargée.");
      }
      // La carte du département n'a pas besoin d'une fiche de parc si aucun
      // parc n'existe encore. La géométrie vient du GeoJSON commun.
      let detail = { parc: null, parcsDepartement: [], localites: [] };
      if (!parcs.length) {
        const endpointFiche = construireEndpointApi(
          "workerFicheParcUrl", "WORKER_FICHE_PARC_URL", "fiche-parc-api"
        );
        if (!endpointFiche) throw new Error("Service de localisation des parcs indisponible.");
        const reponseLocalites = await fetch(endpointFiche + "/localites-carte?dptmt=" + encodeURIComponent(departement), {
          method: "GET",
          credentials: "include",
          cache: "no-store",
          headers: { Accept: "application/json" }
        });
        const donneesLocalites = await reponseLocalites.json().catch(() => null);
        if (!reponseLocalites.ok || !donneesLocalites ||
            (donneesLocalites.ok !== true && donneesLocalites.success !== true)) {
          throw new Error(donneesLocalites?.message || "Localités des parcs indisponibles.");
        }
        detail.localites = Array.isArray(donneesLocalites.localites) ? donneesLocalites.localites : [];
      }
      if (parcs.length) {
        const endpointFiche = construireEndpointApi(
          "workerFicheParcUrl", "WORKER_FICHE_PARC_URL", "fiche-parc-api"
        );
        if (!endpointFiche) throw new Error("Service de localisation des parcs indisponible.");
        // Une recherche ALERTE peut couvrir deux départements. Regrouper leurs
        // localisations sans ajouter au résultat des parcs qui n'ont pas correspondu.
        const premiersParDepartement = new Map();
        for (const parc of parcs) {
          const code = String(parc.dptmt || parc.departement || "");
          if (!premiersParDepartement.has(code)) premiersParDepartement.set(code, parc);
        }
        const lots = await Promise.all([...premiersParDepartement.values()].map(async premier => {
          const id = String(premier.idparc || premier.id || "");
          const response = await fetch(
            endpointFiche + "/fiche-parc?idparc=" + encodeURIComponent(id) + "&token=&ctx=",
            { method: "GET", credentials: "include", cache: "no-store", headers: { Accept: "application/json" } }
          );
          const data = await response.json().catch(() => null);
          if (!response.ok || !data || (data.ok !== true && data.success !== true)) {
            throw new Error(data?.message || "Impossible de localiser les parcs.");
          }
          return data;
        }));
        detail = {
          parc: lots[0]?.parc || null,
          parcsDepartement: lots.flatMap(lot => Array.isArray(lot.parcs) ? lot.parcs : []),
          localites: lots.flatMap(lot => Array.isArray(lot.localites) ? lot.localites : [])
        };
      }
      if (!estCourante()) return;
      const donneesCarte = new Map((detail.parcsDepartement || []).map(parc => [String(parc.idparc || parc.id || ""), parc]));
      if (detail.parc) {
        const id = String(detail.parc.idparc || detail.parc.id || "");
        donneesCarte.set(id, { ...donneesCarte.get(id), ...detail.parc });
      }
      function coordonnee(parc, detailParc, cles, limite) {
        for (const source of [parc, detailParc]) {
          for (const cle of cles) {
            const valeur = source?.[cle];
            if (valeur != null && String(valeur).trim() !== "" && Number.isFinite(Number(valeur)) && Math.abs(Number(valeur)) <= limite) return Number(valeur);
          }
        }
        return null;
      }
      const parcsCarte = parcs.map(parc => {
        const detailParc = donneesCarte.get(String(parc.idparc || parc.id || ""));
        return {
          ...detailParc, ...parc,
          lngparc: coordonnee(parc, detailParc, ["lngparc", "longitude", "lngloc"], 180),
          latparc: coordonnee(parc, detailParc, ["latparc", "latitude", "latloc"], 90)
        };
      });
      const hote = document.createElement("div");
      hote.className = "lcdp-planifier-carte-hote";
      // La carte est mesurable pendant sa construction ; seul le GIF est visible.
      hote.classList.add("lcdp-planifier-carte-hote--masque");
      navigation.zoneCarte.appendChild(hote);
      const controleur = await moteurCarte.rendreCarteDansConteneur(hote, {
        dptmt: departement || String(parcs[0]?.dptmt || parcs[0]?.departement || ""),
        departementsCarte: resultatsAlerteActifs
          ? [...new Set(parcs.map(parc => String(parc.dptmt || parc.departement || "")).filter(Boolean))]
          : [departement],
        parcsDepartement: parcsCarte,
        localitesCarte: detail.localites || []
      }, {
        chargerFragmentObjet,
        construireUrlObjet,
        carteNavigation: true,
        creerCardParcCarte: parc => {
          const original = parcs.find(item => String(item.idparc || item.id || "") === String(parc.idparc || parc.id || ""));
          return original ? (navigation.light ? creerCardParcLight(original) : creerCardParc(original)) : null;
        }
      });
      if (!estCourante()) { controleur?.detruire(); return; }
      navigation.controleur = controleur;
      const nombrePoints = hote.querySelectorAll(".lcdp-carte-dynamique__marker").length;
      if (parcs.length && !nombrePoints) {
        controleur?.detruire();
        throw new Error("Les coordonnées des parcs ne sont pas disponibles. Consultez la liste.");
      }
      if (!parcs.length) {
        const note = document.createElement("p");
        note.className = "lcdp-planifier-carte-sans-parc";
        note.setAttribute("role", "status");
        note.textContent = "Il n’y a pas encore de parc dans ce département.";
        const carte = hote.querySelector(".lcdp-carte-dynamique__map-shell") || hote;
        carte.appendChild(note);
      }
      if (nombrePoints < parcs.length) {
        const note = document.createElement("p");
        note.textContent = "Certains parcs ne sont pas localisés sur la carte. Ils restent accessibles dans la liste.";
        hote.appendChild(note);
      }
      attente.remove();
      navigation.zoneCarte.classList.remove("is-loading");
      hote.classList.remove("lcdp-planifier-carte-hote--masque");
    } catch (error) {
      if (!estCourante()) return;
      navigation.controleur?.detruire();
      navigation.controleur = null;
      navigation.zoneCarte.classList.remove("is-loading");
      const message = document.createElement("p");
      message.setAttribute("role", "alert");
      message.textContent = error.message || "Impossible de charger la carte.";
      // Un département sans parc n'est pas une erreur technique :
      // le bouton « Réessayer » n'a aucune utilité dans ce cas.
      navigation.zoneCarte.replaceChildren(message);
      if (parcs.length > 0) {
        const reessayer = document.createElement("button");
        reessayer.type = "button";
        reessayer.className = "lcdp-button lcdp-button-secondary";
        reessayer.textContent = "Réessayer";
        reessayer.addEventListener("click", afficherCarteParcs);
        navigation.zoneCarte.appendChild(reessayer);
      }
    }
  }

  function ajouterPictoCommandeBar(bouton, cheminPicto, libelle) {
    if (!bouton) return;

    const texte = String(libelle || bouton.textContent || "").trim();
    const iconeExistante = bouton.querySelector(".lcdp-box-commande-bar__icone");
    const libelleExistant = bouton.querySelector(".lcdp-box-commande-bar__libelle");

    if (iconeExistante && libelleExistant) {
      iconeExistante.src = construireUrlObjet(cheminPicto);
      libelleExistant.textContent = texte;
      return;
    }

    const icone = document.createElement("img");
    icone.className = "lcdp-box-commande-bar__icone";
    icone.src = construireUrlObjet(cheminPicto);
    icone.alt = "";
    icone.width = 20;
    icone.height = 20;
    icone.decoding = "async";
    icone.draggable = false;
    icone.setAttribute("aria-hidden", "true");

    const span = document.createElement("span");
    span.className = "lcdp-box-commande-bar__libelle";
    span.textContent = texte;

    bouton.replaceChildren(icone, span);
  }

  function afficherCommandeBarReserver() {
    const slot = document.getElementById(
      "lcdp-commande-bar-reserver-slot"
    );

    if (
      !slot ||
      !slot.querySelector("[data-lcdp-box-commande-bar]")
    ) {
      return;
    }

    slot.hidden = false;
    slot.setAttribute("aria-hidden", "false");
  }

  function initialiserBoutonDepartementPrincipal() {
    const boutonDepartement = document.getElementById("bouton-changer-departement");

    if (boutonDepartement) {
      boutonDepartement.addEventListener("click", () => {
        ouvrirChoixDepartement().catch(console.error);
      });
    }

  }

  async function demanderOuvertureRechercheIaShift(onAffiche) {
    if (
      etatIaShift.ouverte ||
      etatIaShift.ouvertureEnCours ||
      etatIaShift.confirmationOuvertureEnCours
    ) {
      return;
    }

    etatIaShift.confirmationOuvertureEnCours = true;

    let confirmation = null;

    try {
      confirmation = await afficherChoixPlanifier(
        "La recherche avec l’IA utilise votre microphone pendant la conversation.",
        { titre: "Confirmer l’ouverture du micro", libelleAnnuler: "Annuler", libelleConfirmer: "Confirmer", onAffiche, annulable:true }
      );
    } finally {
      etatIaShift.confirmationOuvertureEnCours = false;
    }

    if (confirmation !== true) return;

    await ouvrirRechercheIaShift();
  }

  async function ouvrirRechercheIaShift() {
    if (etatIaShift.ouverte || etatIaShift.ouvertureEnCours) return;

    if (!ENDPOINT_RESERVER_MEMBRE_IASHIFT) {
      await afficherAlerte(
        "Le service de recherche avec l’IA n’est pas configuré."
      );
      return;
    }

    const ouvertureNumero = etatIaShift.ouvertureNumero + 1;

    etatIaShift.ouvertureNumero = ouvertureNumero;
    etatIaShift.ouvertureEnCours = true;
    actualiserBlocageBoutonsRechercheIaShift(true);

    try {
      await construireInterfaceIaShift();

      if (etatIaShift.ouvertureNumero !== ouvertureNumero) return;

      actualiserStatutIaShift("Connexion à l’assistant…");

      const mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: true
      });

      if (etatIaShift.ouvertureNumero !== ouvertureNumero) {
        mediaStream.getTracks().forEach((track) => track.stop());
        return;
      }

      etatIaShift.mediaStream = mediaStream;

      const peerConnection = new RTCPeerConnection();
      const audio = document.createElement("audio");
      const dataChannel = peerConnection.createDataChannel("oai-events");

      etatIaShift.peerConnection = peerConnection;
      etatIaShift.dataChannel = dataChannel;
      etatIaShift.audio = audio;

      audio.autoplay = true;
      audio.setAttribute("playsinline", "");
      audio.hidden = true;
      document.body.appendChild(audio);

      peerConnection.addEventListener("track", (event) => {
        const flux = event.streams && event.streams[0];

        if (flux) audio.srcObject = flux;
      });

      peerConnection.addEventListener("connectionstatechange", () => {
        if (
          ["failed", "disconnected", "closed"].includes(
            peerConnection.connectionState
          ) &&
          etatIaShift.ouverte
        ) {
          actualiserStatutIaShift(
            "La connexion avec l’assistant a été interrompue."
          );
        }
      });

      mediaStream.getTracks().forEach((track) => {
        peerConnection.addTrack(track, mediaStream);
      });

      dataChannel.addEventListener("open", () => {
        actualiserStatutIaShift("Initialisation de l’assistant…");
      });

      dataChannel.addEventListener("message", (event) => {
        gererEvenementRealtimeIaShift(event.data).catch((error) => {
          console.error("Erreur événement IA Shift :", error);
          actualiserStatutIaShift(
            error?.message || "Une erreur est survenue avec l’assistant."
          );
        });
      });

      dataChannel.addEventListener("close", () => {
        if (etatIaShift.ouverte && !etatIaShift.fermetureEnCours) {
          actualiserStatutIaShift("Conversation terminée.");
        }
      });

      const offre = await peerConnection.createOffer();
      await peerConnection.setLocalDescription(offre);

      const reponse = await fetch(
        ENDPOINT_RESERVER_MEMBRE_IASHIFT + "/ouvrir-session",
        {
          method: "POST",
          credentials: "include",
          cache: "no-store",
          headers: {
            "Accept": "application/sdp",
            "Content-Type": "application/sdp"
          },
          body: offre.sdp
        }
      );
      const reponseTexte = await reponse.text();

      if (etatIaShift.ouvertureNumero !== ouvertureNumero) return;

      if (reponse.status === 401) {
        fermerRechercheIaShift();
        redirigerConnexionMembre("inactive");
        return;
      }

      if (!reponse.ok) {
        let message = "L’assistant vocal est momentanément indisponible.";

        try {
          const data = JSON.parse(reponseTexte);
          message = messageErreurApi(data, message);
        } catch {
          /* Réponse SDP ou texte non JSON. */
        }

        throw new Error(message);
      }

      await peerConnection.setRemoteDescription({
        type: "answer",
        sdp: reponseTexte
      });
    } catch (error) {
      if (etatIaShift.ouvertureNumero !== ouvertureNumero) return;

      fermerRechercheIaShift();

      if (
        error?.name === "NotAllowedError" ||
        error?.name === "PermissionDeniedError"
      ) {
        await afficherDialogueInformationPlanifier({
          titre: "Autorisation du microphone",
          message: "L’accès au microphone est nécessaire pour utiliser la recherche avec l’IA."
        });
        return;
      }

      await afficherAlerte(
        error?.message ||
        "Impossible d’ouvrir la recherche avec l’IA."
      );
    } finally {
      if (etatIaShift.ouvertureNumero === ouvertureNumero) {
        etatIaShift.ouvertureEnCours = false;
      }
    }
  }

  async function construireInterfaceIaShift() {
    const slot = document.getElementById("lcdp-lightbox-slot");

    if (!slot) {
      throw new Error("Slot lightbox introuvable.");
    }

    slot.innerHTML = "";

    const fragment = await chargerFragmentObjet(
      "/HTMLBASE/04-calendrier-jour.html"
    );
    slot.appendChild(fragment);

    const lightbox = slot.querySelector(
      "[data-lcdp-box-calendrier-jour]"
    );
    const titre = slot.querySelector(
      "[data-lcdp-calendrier-jour-title]"
    );
    const meta = slot.querySelector(
      "[data-lcdp-calendrier-jour-meta]"
    );
    const message = slot.querySelector(
      "[data-lcdp-calendrier-jour-message]"
    );
    const contenu = slot.querySelector(
      "[data-lcdp-calendrier-jour-grid]"
    );
    const boutonFermer = slot.querySelector(
      "[data-lcdp-calendrier-jour-close]"
    );

    if (
      !lightbox ||
      !titre ||
      !meta ||
      !message ||
      !contenu ||
      !boutonFermer
    ) {
      slot.innerHTML = "";
      throw new Error("Structure de la lightbox IA incomplète.");
    }

    titre.textContent = "Rechercher avec l’IA";
    meta.textContent = "Assistant vocal IA Shift";
    message.hidden = false;
    message.textContent = "Préparation du microphone…";
    contenu.innerHTML = "";

    const transcription = document.createElement("p");
    transcription.className = "lcdp-text-strong-lead";
    transcription.hidden = true;
    transcription.setAttribute("aria-live", "polite");

    const propositions = document.createElement("div");
    propositions.className = "lcdp-stack-small";
    propositions.setAttribute("aria-live", "polite");

    const actions = document.createElement("div");
    actions.className = "lcdp-box-commande-bar__actions";

    const boutonMicro = document.createElement("button");
    boutonMicro.type = "button";
    boutonMicro.className = "lcdp-button lcdp-button-secondary";
    boutonMicro.textContent = "Couper le micro";
    boutonMicro.addEventListener("click", basculerMicroIaShift);

    const boutonQuitter = document.createElement("button");
    boutonQuitter.type = "button";
    boutonQuitter.className = "lcdp-button lcdp-button-secondary";
    boutonQuitter.textContent = "Fermer";
    boutonQuitter.addEventListener("click", fermerRechercheIaShift);

    actions.appendChild(boutonMicro);
    actions.appendChild(boutonQuitter);
    contenu.appendChild(transcription);
    contenu.appendChild(propositions);
    contenu.appendChild(actions);

    boutonFermer.addEventListener("click", fermerRechercheIaShift);
    lightbox.addEventListener("click", (event) => {
      if (event.target === lightbox) fermerRechercheIaShift();
    });

    etatIaShift.slot = slot;
    etatIaShift.lightbox = lightbox;
    etatIaShift.message = message;
    etatIaShift.transcription = transcription;
    etatIaShift.propositions = propositions;
    etatIaShift.boutonMicro = boutonMicro;
    etatIaShift.ouverte = true;

    document.addEventListener("keydown", gererEchapIaShift);
  }

  function gererEchapIaShift(event) {
    if (event.key === "Escape") fermerRechercheIaShift();
  }

  function actualiserStatutIaShift(message) {
    if (!etatIaShift.message) return;

    etatIaShift.message.hidden = false;
    etatIaShift.message.textContent = String(message || "");
  }

  function afficherTranscriptionIaShift(texte) {
    if (!etatIaShift.transcription) return;

    const valeur = String(texte || "").trim();
    etatIaShift.transcription.hidden = !valeur;
    etatIaShift.transcription.textContent = valeur;
  }

  function afficherPropositionsIaShift(propositions) {
    if (!etatIaShift.propositions) return;

    etatIaShift.propositions.innerHTML = "";

    const liste = Array.isArray(propositions) ? propositions : [];

    if (!liste.length) {
      const message = document.createElement("p");
      message.textContent =
        "Aucun créneau ne correspond à cette demande.";
      etatIaShift.propositions.appendChild(message);
      return;
    }

    liste.forEach((proposition) => {
      const bouton = document.createElement("button");
      bouton.type = "button";
      bouton.className = "lcdp-button lcdp-button-secondary";
      bouton.textContent =
        "Proposition " +
        String(proposition.numero || "") +
        " — " +
        String(proposition.nomparc || "Parc") +
        " — " +
        String(proposition.date_affichage || "") +
        " à " +
        String(proposition.heure_affichage || "");
      bouton.addEventListener("click", () => {
        envoyerChoixVisuelIaShift(proposition);
      });
      etatIaShift.propositions.appendChild(bouton);
    });
  }

  function envoyerChoixVisuelIaShift(proposition) {
    if (!proposition || !etatIaShift.dataChannel) return;

    envoyerEvenementIaShift({
      type: "conversation.item.create",
      item: {
        type: "message",
        role: "user",
        content: [
          {
            type: "input_text",
            text:
              "Je choisis la proposition " +
              String(proposition.numero || "") +
              "."
          }
        ]
      }
    });
    envoyerEvenementIaShift({ type: "response.create" });
  }

  function basculerMicroIaShift() {
    const pistes = etatIaShift.mediaStream
      ? etatIaShift.mediaStream.getAudioTracks()
      : [];

    if (!pistes.length) return;

    const activer = pistes.some((track) => track.enabled === false);

    pistes.forEach((track) => {
      track.enabled = activer;
    });

    if (etatIaShift.boutonMicro) {
      etatIaShift.boutonMicro.textContent = activer
        ? "Couper le micro"
        : "Réactiver le micro";
      etatIaShift.boutonMicro.setAttribute(
        "aria-pressed",
        activer ? "false" : "true"
      );
    }

    actualiserStatutIaShift(
      activer ? "Je vous écoute…" : "Microphone coupé."
    );
  }

  async function gererEvenementRealtimeIaShift(messageBrut) {
    let evenement;

    try {
      evenement = JSON.parse(String(messageBrut || ""));
    } catch {
      return;
    }

    if (evenement.type === "session.created") {
      if (!etatIaShift.sessionInitialisee) {
        etatIaShift.sessionInitialisee = true;
        etatIaShift.ouverte = true;
        actualiserStatutIaShift("Je vous écoute…");
        envoyerEvenementIaShift({
          type: "response.create",
          response: {
            instructions:
              "Commence maintenant la conversation en demandant quand le membre souhaite aller au parc."
          }
        });
      }
      return;
    }

    if (evenement.type === "input_audio_buffer.speech_started") {
      actualiserStatutIaShift("Je vous écoute…");
      return;
    }

    if (evenement.type === "input_audio_buffer.speech_stopped") {
      actualiserStatutIaShift("Je traite votre demande…");
      return;
    }

    if (
      evenement.type ===
      "conversation.item.input_audio_transcription.completed"
    ) {
      afficherTranscriptionIaShift(evenement.transcript || "");
      return;
    }

    if (evenement.type === "response.function_call_arguments.done") {
      await executerOutilIaShift({
        callId: evenement.call_id,
        nom: evenement.name,
        arguments: evenement.arguments
      });
      return;
    }

    if (
      evenement.type === "response.output_item.done" &&
      evenement.item?.type === "function_call"
    ) {
      await executerOutilIaShift({
        callId: evenement.item.call_id,
        nom: evenement.item.name,
        arguments: evenement.item.arguments
      });
      return;
    }

    if (evenement.type === "response.done") {
      const sorties = Array.isArray(evenement.response?.output)
        ? evenement.response.output
        : [];

      for (const sortie of sorties) {
        if (sortie?.type !== "function_call") continue;

        await executerOutilIaShift({
          callId: sortie.call_id,
          nom: sortie.name,
          arguments: sortie.arguments
        });
      }
      return;
    }

    if (evenement.type === "output_audio_buffer.stopped") {
      if (etatIaShift.fermerApresAudio) {
        window.setTimeout(fermerRechercheIaShift, 500);
      } else {
        actualiserStatutIaShift("Je vous écoute…");
      }
      return;
    }

    if (evenement.type === "error") {
      throw new Error(
        evenement.error?.message ||
        "L’assistant vocal a rencontré une erreur."
      );
    }
  }

  async function executerOutilIaShift(appel) {
    const callId = String(appel?.callId || "").trim();
    const nom = String(appel?.nom || "").trim();

    if (!callId || !nom) return;
    if (etatIaShift.appelsTraites.has(callId)) return;

    etatIaShift.appelsTraites.add(callId);

    let argumentsOutil = {};

    try {
      argumentsOutil = JSON.parse(String(appel.arguments || "{}"));
    } catch {
      argumentsOutil = {};
    }

    try {
      if (nom === "rechercher_creneaux") {
        actualiserStatutIaShift("Recherche des disponibilités…");

        const resultat = await appelerWorkerIaShift(
          "/rechercher-creneaux",
          argumentsOutil
        );

        afficherPropositionsIaShift(resultat.propositions);
        envoyerResultatOutilIaShift(callId, resultat);
        actualiserStatutIaShift(
          resultat.propositions?.length
            ? "J’attends votre choix…"
            : "Aucun créneau trouvé."
        );
        return;
      }

      if (nom === "confirmer_reservation") {
        actualiserStatutIaShift("Enregistrement de la réservation…");

        const resultat = await appelerWorkerIaShift(
          "/confirmer-reservation",
          argumentsOutil
        );

        envoyerResultatOutilIaShift(callId, resultat);
        actualiserStatutIaShift("Réservation enregistrée.");
        etatIaShift.fermerApresAudio = true;
        etatIaShift.timerFermeture = window.setTimeout(
          fermerRechercheIaShift,
          15000
        );
        return;
      }

      envoyerResultatOutilIaShift(callId, {
        success: false,
        message: "Outil inconnu."
      });
    } catch (error) {
      envoyerResultatOutilIaShift(callId, {
        success: false,
        code: String(error?.code || ""),
        message: error?.message || "Impossible d’exécuter cette action."
      });
      actualiserStatutIaShift(
        error?.message || "Impossible d’exécuter cette action."
      );
    }
  }

  function envoyerResultatOutilIaShift(callId, resultat) {
    envoyerEvenementIaShift({
      type: "conversation.item.create",
      item: {
        type: "function_call_output",
        call_id: callId,
        output: JSON.stringify(resultat || {})
      }
    });
    envoyerEvenementIaShift({ type: "response.create" });
  }

  async function appelerWorkerIaShift(chemin, payload) {
    const reponse = await fetch(
      ENDPOINT_RESERVER_MEMBRE_IASHIFT + chemin,
      {
        method: "POST",
        credentials: "include",
        cache: "no-store",
        headers: {
          "Accept": "application/json",
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload || {})
      }
    );
    const data = await reponse.json().catch(() => null);

    if (reponse.status === 401) {
      fermerRechercheIaShift();
      redirigerConnexionMembre("inactive");
      throw new Error("Session membre inactive.");
    }

    if (!reponse.ok || !data || !reponseApiOk(data)) {
      const error = new Error(
        messageErreurApi(data, "Le service IA Shift est indisponible.")
      );
      error.code = String(data?.code || "");
      throw error;
    }

    return data;
  }

  function envoyerEvenementIaShift(evenement) {
    const canal = etatIaShift.dataChannel;

    if (!canal || canal.readyState !== "open") return false;

    canal.send(JSON.stringify(evenement));
    return true;
  }

  function actualiserBlocageBoutonsRechercheIaShift(bloquer) {
    const bloque = bloquer === true;

    document
      .querySelectorAll(
        "#bouton-demander-ia, [data-lcdp-action-iashift]"
      )
      .forEach((bouton) => {
        bouton.disabled = bloque;
        bouton.setAttribute(
          "aria-disabled",
          bloque ? "true" : "false"
        );
      });
  }

  function fermerRechercheIaShift() {
    if (etatIaShift.fermetureEnCours) return;

    etatIaShift.fermetureEnCours = true;
    etatIaShift.ouvertureNumero += 1;

    if (etatIaShift.timerFermeture) {
      window.clearTimeout(etatIaShift.timerFermeture);
    }

    try {
      if (etatIaShift.dataChannel) etatIaShift.dataChannel.close();
    } catch {
      /* Fermeture déjà effectuée. */
    }

    try {
      if (etatIaShift.peerConnection) {
        etatIaShift.peerConnection.close();
      }
    } catch {
      /* Fermeture déjà effectuée. */
    }

    if (etatIaShift.mediaStream) {
      etatIaShift.mediaStream.getTracks().forEach((track) => track.stop());
    }

    if (etatIaShift.audio) {
      etatIaShift.audio.srcObject = null;
      etatIaShift.audio.remove();
    }

    if (etatIaShift.slot) etatIaShift.slot.innerHTML = "";

    document.removeEventListener("keydown", gererEchapIaShift);

    etatIaShift.ouverte = false;
    etatIaShift.ouvertureEnCours = false;
    etatIaShift.confirmationOuvertureEnCours = false;
    etatIaShift.fermetureEnCours = false;
    etatIaShift.fermerApresAudio = false;
    etatIaShift.mediaStream = null;
    etatIaShift.peerConnection = null;
    etatIaShift.dataChannel = null;
    etatIaShift.audio = null;
    etatIaShift.sessionInitialisee = false;
    etatIaShift.slot = null;
    etatIaShift.lightbox = null;
    etatIaShift.message = null;
    etatIaShift.transcription = null;
    etatIaShift.propositions = null;
    etatIaShift.boutonMicro = null;
    etatIaShift.timerFermeture = null;
    etatIaShift.appelsTraites = new Set();
    actualiserBlocageBoutonsRechercheIaShift(false);
  }


  function initialiserActionsPersistantesReserver() {
    const boutonDepartement = document.getElementById("bouton-changer-departement");
    const boutonIa = document.getElementById("bouton-demander-ia");

    if (!boutonDepartement || !boutonIa) return;
    if (document.getElementById("lcdp-actions-footer-reserver")) return;

    const slotActionsFooter = obtenirOuCreerSlotActionsFooterReserver();

    if (!slotActionsFooter) return;

    slotActionsFooter.innerHTML = "";
    slotActionsFooter.hidden = true;
    slotActionsFooter.setAttribute("aria-hidden", "true");

    const barreFooter = document.createElement("div");
    barreFooter.id = "lcdp-actions-footer-reserver";
    barreFooter.className = "lcdp-actions-footer-reserver";
    barreFooter.hidden = true;
    barreFooter.setAttribute("aria-hidden", "true");
    barreFooter.appendChild(creerContenuActionsPersistantesReserver(boutonDepartement, boutonIa));
    slotActionsFooter.appendChild(barreFooter);

    const cible = trouverBlocActionsInitialesReserver(boutonDepartement, boutonIa);
    let actionsInitialesVisibles = true;

    function lightboxOuverte() {
      const slotLightbox = document.getElementById("lcdp-lightbox-slot");
      return Boolean(slotLightbox && slotLightbox.children.length > 0);
    }

    function actualiserAffichageBarre() {
      const afficher = actionsInitialesVisibles !== true && !lightboxOuverte();

      barreFooter.hidden = !afficher;
      barreFooter.setAttribute("aria-hidden", afficher ? "false" : "true");

      slotActionsFooter.hidden = !afficher;
      slotActionsFooter.setAttribute("aria-hidden", afficher ? "false" : "true");
      document.body.classList.toggle("lcdp-reserver-actions-footer-active", afficher);
    }

    function actualiserDepuisPositionBoutons() {
      if (!cible) {
        actionsInitialesVisibles = true;
        actualiserAffichageBarre();
        return;
      }

      const rect = cible.getBoundingClientRect();
      const hauteurFenetre = window.innerHeight || document.documentElement.clientHeight || 0;
      const marge = 4;

      actionsInitialesVisibles = rect.bottom > marge && rect.top < (hauteurFenetre - marge);
      actualiserAffichageBarre();
    }

    window.addEventListener("scroll", actualiserDepuisPositionBoutons, { passive: true });
    window.addEventListener("resize", () => {
      actualiserDepuisPositionBoutons();
    });
    window.addEventListener("orientationchange", () => {
      window.setTimeout(actualiserDepuisPositionBoutons, 180);
    });

    const slotLightbox = document.getElementById("lcdp-lightbox-slot");

    if (slotLightbox && "MutationObserver" in window) {
      const observateurLightbox = new MutationObserver(actualiserDepuisPositionBoutons);
      observateurLightbox.observe(slotLightbox, { childList: true });
    }

    actualiserDepuisPositionBoutons();
    window.setTimeout(() => {
      actualiserDepuisPositionBoutons();
    }, 250);
  }

  function obtenirOuCreerSlotActionsFooterReserver() {
    const slotPageFooter = document.getElementById("lcdp-footer-slot");

    if (!slotPageFooter) return null;

    let slot = slotPageFooter.querySelector("[data-lcdp-wraper-footer-actions]");

    if (slot) return slot;

    slot = document.createElement("div");
    slot.className = "lcdp-box-wraper-footer__actions";
    slot.dataset.lcdpWraperFooterActions = "";
    slot.setAttribute("aria-hidden", "true");
    slot.hidden = true;

    slotPageFooter.insertBefore(slot, slotPageFooter.firstChild);

    return slot;
  }

  function creerContenuActionsPersistantesReserver(boutonDepartement, boutonIa) {
    const commandeBar = document.createElement("div");
    commandeBar.className =
      "lcdp-box-commande-bar " +
      "lcdp-box-commande-bar--encadree " +
      "lcdp-box-commande-bar--persistante";
    commandeBar.dataset.lcdpBoxCommandeBar = "";

    const actions = document.createElement("div");
    actions.className = "lcdp-box-commande-bar__actions";
    actions.dataset.lcdpCommandeBarActions = "";

    const boutonStickyDepartement = document.createElement("button");
    boutonStickyDepartement.type = "button";
    boutonStickyDepartement.className = "lcdp-button lcdp-button-primary";
    ajouterPictoCommandeBar(
      boutonStickyDepartement,
      "/IMAG/PICTO/picto-changer-donnees.svg",
      "Changer de département"
    );
    boutonStickyDepartement.setAttribute("aria-label", "Changer de département");
    boutonStickyDepartement.setAttribute("data-lcdp-tooltip", "Changer de département");
    boutonStickyDepartement.addEventListener("click", (event) => {
      event.preventDefault();
      boutonDepartement.click();
    });

    const boutonStickyIa = document.createElement("button");
    boutonStickyIa.type = "button";
    boutonStickyIa.className = "lcdp-button lcdp-button-orange";
    ajouterPictoCommandeBar(
      boutonStickyIa,
      "/IMAG/PICTO/picto-recherche-ia.svg",
      "Rechercher avec l'IA"
    );
    boutonStickyIa.setAttribute("aria-label", "Rechercher avec l’IA");
    boutonStickyIa.dataset.lcdpActionIashift = "true";
    boutonStickyIa.setAttribute("data-lcdp-tooltip", "Rechercher avec l’IA");
    boutonStickyIa.addEventListener("click", (event) => {
      event.preventDefault();
      boutonIa.click();
    });

    actions.appendChild(boutonStickyDepartement);
    actions.appendChild(boutonStickyIa);
    commandeBar.appendChild(actions);

    return commandeBar;
  }

  function trouverBlocActionsInitialesReserver(boutonDepartement, boutonIa) {
    const candidats = [
      boutonDepartement.closest(".lcdp-box-menu-bouton__list"),
      boutonDepartement.parentElement,
      boutonDepartement.parentElement ? boutonDepartement.parentElement.parentElement : null,
      boutonDepartement.closest("[data-lcdp-actions-reserver]"),
      boutonDepartement.closest(".lcdp-page-actions"),
      boutonDepartement.closest(".lcdp-box-formulaire__actions"),
      boutonDepartement.closest(".lcdp-stack-medium"),
      boutonDepartement.closest(".lcdp-stack-large")
    ].filter(Boolean);

    const blocDirect = candidats.find((element) => element.contains(boutonDepartement) && element.contains(boutonIa));

    if (blocDirect) return blocDirect;

    let noeud = boutonDepartement;

    while (noeud && noeud !== document.body) {
      if (noeud.contains(boutonIa)) return noeud;
      noeud = noeud.parentElement;
    }

    return boutonDepartement;
  }


  function initialiserActionsListeParcs() {
    const zoneActions = etatPage.templateListeParcs?.querySelector(
      "[data-lcdp-liste-card-actions]"
    );

    if (!zoneActions) return;

    zoneActions.innerHTML = "";
  }

  async function chargerReservationsMembrePourBlocages() {
    if (!ENDPOINT_PLANNING_MEMBRE) {
      etatPage.reservationsMembre = [];
      return;
    }

    try {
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
        etatPage.reservationsMembre = [];
        console.warn("Réservations membre indisponibles pour le blocage front.", data);
        return;
      }

      etatPage.reservationsMembre = Array.isArray(data.reservations) ? data.reservations : [];
      etatPage.abonnementsMembreCalendrier = Array.isArray(data.abonnements) ? data.abonnements : null;
      etatPage.actualiserIndicateursPlanningGeneral?.();
    } catch (error) {
      etatPage.reservationsMembre = [];
      console.warn("Réservations membre indisponibles pour le blocage front.", error);
    }
  }

  async function ouvrirChoixDepartement() {
    if (typeof window.LCDP_diginum?.ouvrir !== "function") {
      throw new Error("Objet 07-box-diginum non chargé.");
    }

    let donneesDepartementVerifiees = null;
    const catalogueVisible = navigationParcs && document.getElementById("lcdp-planifier-parcs-vue")?.hidden === false;
    const codeSaisi = await window.LCDP_diginum.ouvrir({
      ...(catalogueVisible ? { hote: hoteDialoguesPlanifier() } : {}),
      titre: "Changer de département",
      placeholder: "exemple 08",
      longueurMax: 3,
      // Les départements métropolitains numériques font deux chiffres.
      // Les départements 971 à 976 nécessitent trois chiffres.
      autoValider: code => (code.length === 2 && !code.startsWith("97")) ||
        (code.length === 3 && code.startsWith("97")),
      verifier: async saisie => {
        const code = nettoyerDepartement(saisie);
        if (!/^(?:0[1-9]|[1-8][0-9]|9[0-5]|97[1-6])$/.test(code)) {
          return "Code de département invalide. Exemple : 08.";
        }
        if (!ENDPOINT_NOUVELLE_DATE_MEMBRE) {
          return "Service des départements indisponible. Réessayez.";
        }
        const reponse = await fetch(
          ENDPOINT_NOUVELLE_DATE_MEMBRE + "/departement?dptmt=" + encodeURIComponent(code),
          { method: "GET", credentials: "include", cache: "no-store", headers: { Accept: "application/json" } }
        );
        if (reponse.status === 401) {
          redirigerConnexionMembre("inactive");
          return "Session expirée. Reconnectez-vous.";
        }
        const data = await reponse.json().catch(() => null);
        if (!reponse.ok || !data || !reponseApiOk(data)) {
          throw new Error(messageErreurApi(data, "Vérification du département indisponible."));
        }
        if (!String(data.nomDepartement || "").trim()) {
          return "Code de département invalide. Exemple : 08.";
        }
        if (!Array.isArray(data.parcs)) {
          return "Liste des parcs indisponible pour ce département. Réessayez.";
        }
        // Zéro parc est une réponse valide : on ouvrira la carte sans marqueur.
        donneesDepartementVerifiees = data;
        return null;
      }
    });

    if (!codeSaisi || !donneesDepartementVerifiees) return;
    await chargerParcsDepartement(nettoyerDepartement(codeSaisi), donneesDepartementVerifiees);
  }

  function creerSpinnerPlanifier(message) {
    const attente = document.createElement("div");
    attente.className = "lcdp-planifier-spinner";
    attente.setAttribute("role", "status");
    attente.setAttribute("aria-live", "polite");
    attente.setAttribute("aria-label", message || "Chargement en cours");
    const roue = document.createElement("div");
    roue.className = "lcdp-loading-spinner";
    roue.setAttribute("aria-hidden", "true");
    const NS = "http://www.w3.org/2000/svg";
    for (const [classe, partiel] of [
      ["lcdp-loading-spinner__track", false],
      ["lcdp-loading-spinner__arc", true]
    ]) {
      const svg = document.createElementNS(NS, "svg");
      svg.setAttribute("class", classe);
      svg.setAttribute("viewBox", "0 0 36 36");
      svg.setAttribute("aria-hidden", "true");
      const cercle = document.createElementNS(NS, "circle");
      for (const [nom, valeur] of Object.entries({
        cx: "18", cy: "18", r: "16", fill: "none", stroke: "currentColor",
        "stroke-width": "3", "stroke-linecap": "round"
      })) cercle.setAttribute(nom, valeur);
      if (partiel) {
        cercle.setAttribute("stroke-dasharray", "100");
        cercle.setAttribute("stroke-dashoffset", "75");
      }
      svg.appendChild(cercle);
      roue.appendChild(svg);
    }
    const point = document.createElement("span");
    point.className = "lcdp-loading-spinner__dot";
    roue.appendChild(point);
    attente.appendChild(roue);
    return attente;
  }

  // Attente autonome de PLANIFIER : utilise le SVG commun, jamais l'ancien GIF.
  function afficherMasqueAttenteSvgPlanifier(message) {
    const masque = document.createElement("div");
    masque.className = "lcdp-planifier-attente-svg";
    masque.setAttribute("role", "status");
    masque.setAttribute("aria-label", message || "Chargement en cours");
    masque.appendChild(creerSpinnerPlanifier(message));
    Object.assign(masque.style, {
      position: "absolute", inset: "0", display: "flex", alignItems: "center",
      justifyContent: "center", zIndex: "2147483645",
      pointerEvents: "auto"
    });
    hoteDialoguesPlanifier().appendChild(masque);
    return masque;
  }

  function afficherAttenteListeParcs() {
    if (!attenteListeParcs) {
      attenteListeParcs = afficherMasqueAttenteSvgPlanifier("Chargement des parcs");
    }
  }

  function afficherAttenteShiftDetailParc(detail, message) {
    if (!detail?.racine || !detail?.contenu) return;

    // Masque indépendant de la vue, devant la totalité de la fiche.
    // Aucun titre, bouton ou contenu partiellement construit n'est visible.
    detail.racine.querySelector("[data-lcdp-fiche-attente]")?.remove();
    const masque = document.createElement("div");
    masque.className = "lcdp-planifier-fiche-attente";
    masque.dataset.lcdpFicheAttente = "";
    masque.setAttribute("role", "status");
    masque.setAttribute("aria-label", message || "Chargement de la fiche du parc");
    masque.appendChild(creerSpinnerPlanifier(message || "Chargement de la fiche du parc"));
    detail.racine.appendChild(masque);
    detail.racine.setAttribute("aria-busy", "true");
    detail.racine.hidden = false;
    detail.racine.classList.add("lcdp-box-shift-detail-parc--visible");
  }

  function terminerAttenteShiftDetailParc(detail) {
    if (!detail?.racine) return;
    detail.racine.querySelector("[data-lcdp-fiche-attente]")?.remove();
    detail.racine.removeAttribute("aria-busy");
  }


  function masquerAttenteListeParcs() {
    if (attenteListeParcs) {
      attenteListeParcs.remove();
      attenteListeParcs = null;
    }
  }

  function construireListeParcsPreparee(parcs, departement) {
    if (!etatPage.templateListeParcs) {
      throw new Error("Template de liste des parcs indisponible.");
    }

    const listeCard = etatPage.templateListeParcs.cloneNode(true);
    const titre = listeCard.querySelector(
      "[data-lcdp-liste-card-title]"
    );
    const zoneListe = listeCard.querySelector(
      "[data-lcdp-liste-card-list]"
    );
    const zoneMessage = listeCard.querySelector(
      "[data-lcdp-liste-card-message]"
    );
    const zoneActions = listeCard.querySelector(
      "[data-lcdp-liste-card-actions]"
    );

    if (!titre || !zoneListe || !zoneMessage) {
      throw new Error("Structure de la liste des parcs incomplète.");
    }

    const enteteListe = titre.closest(
      "[data-lcdp-liste-card-header], .lcdp-box-liste-card__header, header"
    );
    if (enteteListe && listeCard.contains(enteteListe) && !enteteListe.contains(zoneListe)) {
      // Dans cette page, les actions de l'en-tête de liste sont vides.
      enteteListe.remove();
    } else {
      titre.remove();
    }
    zoneListe.innerHTML = "";

    if (zoneActions) {
      zoneActions.innerHTML = "";
    }

    if (!Array.isArray(parcs) || parcs.length < 1) {
      zoneMessage.hidden = false;
      zoneMessage.textContent =
        (resultatsAlerteActifs ? "Aucun parc ne correspond aux critères de cette recherche." : "Aucun parc trouvé pour ce département");
      zoneMessage.dataset.lcdpMessageType = "information";
      return listeCard;
    }

    zoneMessage.hidden = true;
    zoneMessage.textContent = "";
    delete zoneMessage.dataset.lcdpMessageType;

    const ajouterCarte = parc => zoneListe.appendChild(navigationParcs?.light ? creerCardParcLight(parc) : creerCardParc(parc));
    const code = nettoyerDepartement(departement);
    if (navigationParcs?.light && !resultatsAlerteActifs && code) {
      const principaux = parcs.filter(parc => !estParcDeProximite(parc, code));
      const proches = parcs.filter(parc => estParcDeProximite(parc, code));
      principaux.forEach(ajouterCarte);
      if (proches.length) {
        const separateur = document.createElement("h3");
        separateur.className = "lcdp-liste-parcs__proximite";
        separateur.textContent = "À proximité";
        zoneListe.appendChild(separateur);
        proches.forEach(ajouterCarte);
      }
    } else {
      parcs.forEach(ajouterCarte);
    }

    return listeCard;
  }

  function construireListeParcsErreur(message) {
    const listeCard = construireListeParcsPreparee(
      [],
      etatPage.departement
    );
    const zoneMessage = listeCard.querySelector(
      "[data-lcdp-liste-card-message]"
    );

    if (zoneMessage) {
      zoneMessage.hidden = false;
      zoneMessage.textContent = String(message || "").trim();
      zoneMessage.dataset.lcdpMessageType = "erreur";
    }

    return listeCard;
  }

  function publierListeParcs(listeCard) {
    masquerAttenteListeParcs();
    const slot = document.getElementById(
      "lcdp-liste-card-parcs-slot"
    );

    if (!slot || !listeCard) {
      return;
    }

    slot.replaceChildren(listeCard);
    slot.hidden = false;
    slot.setAttribute("aria-hidden", "false");

    afficherCommandeBarReserver();
    planifierPrechargementDetailsParcs();
    if (navigationParcs) {
      if (navigationParcs.mode === "carte") afficherCarteParcs();
      else actualiserVueParcs();
    }
  }

  function listeParcsDejaVisible() {
    const slot = document.getElementById(
      "lcdp-liste-card-parcs-slot"
    );

    return Boolean(
      slot &&
      slot.hidden !== true &&
      slot.querySelector("[data-lcdp-box-liste-card]")
    );
  }

  async function chargerParcsDepartementMembre() {
    if (!ENDPOINT_NOUVELLE_DATE_MEMBRE) {
      publierListeParcs(
        construireListeParcsErreur(
          "Le service de réservation membre n’est pas configuré."
        )
      );
      return;
    }

    try {
      const { statut, data } = await demanderDonneesParcsMembre();

      if (statut === 401) {
        redirigerConnexionMembre("inactive");
        return;
      }

      const departement = String(data.departement || "");
      const parcs = normaliserParcsCatalogue(data.parcs, departement);
      etatPage.nomDepartement = String(data.nomDepartement || data.nomdepartement || data.libelleDepartement || data.departementNom || "").trim();
      const listePreparee = construireListeParcsPreparee(
        parcs,
        departement
      );

      etatPage.departement = departement;
      etatPage.parcs = parcs;
      actualiserTitreParcsDepartement();

      publierListeParcs(listePreparee);
    } catch (error) {
      console.error(
        "Erreur chargement parcs du département membre :",
        error
      );

      publierListeParcs(
        construireListeParcsErreur(
          error.message ||
          "Erreur technique. Merci de réessayer."
        )
      );
    }
  }

  async function chargerParcsDepartement(departement, donneesVerifiees = null) {
    if (!ENDPOINT_NOUVELLE_DATE_MEMBRE) {
      await afficherAlerte(
        "Le service de réservation membre n’est pas configuré."
      );
      return;
    }

    afficherAttenteListeParcs(
      "Construction de la liste des parcs…",
      listeParcsDejaVisible()
    );

    try {
      let data = donneesVerifiees;
      if (!data) {
        const reponse = await fetch(
          ENDPOINT_NOUVELLE_DATE_MEMBRE + "/departement?dptmt=" + encodeURIComponent(departement),
          { method: "GET", credentials: "include", cache: "no-store", headers: { Accept: "application/json" } }
        );
        data = await reponse.json().catch(() => null);
        if (reponse.status === 401) {
          redirigerConnexionMembre("inactive");
          return;
        }
        if (!reponse.ok || !data || !reponseApiOk(data)) {
          throw new Error(messageErreurApi(data, "Impossible de charger les parcs de ce département."));
        }
      }

      const departementRecu = String(
        data.departement || departement
      );
      const parcs = normaliserParcsCatalogue(data.parcs, departementRecu);
      etatPage.nomDepartement = String(data.nomDepartement || data.nomdepartement || data.libelleDepartement || data.departementNom || "").trim();
      const listePreparee = construireListeParcsPreparee(
        parcs,
        departementRecu
      );

      etatPage.departement = departementRecu;
      etatPage.parcs = parcs;
      actualiserTitreParcsDepartement();
      // Un département sans parc ouvre directement sa carte, plutôt qu'un
      // diaporama vide. La navigation DIAPORAMA/CHANGER reste disponible.
      if (!parcs.length && navigationParcs) navigationParcs.mode = "carte";

      publierListeParcs(listePreparee);
    } catch (error) {
      console.error(
        "Erreur chargement parcs département :",
        error
      );

      const message =
        error.message ||
        "Erreur technique. Merci de réessayer.";

      if (listeParcsDejaVisible()) {
        masquerAttenteListeParcs();
        await afficherAlerte(message);
        return;
      }

      publierListeParcs(
        construireListeParcsErreur(message)
      );
    }
  }

  function afficherTitreListe() {
    const titre = document.querySelector("[data-lcdp-liste-card-title]");
    if (titre) {
      titre.textContent = "";
      titre.hidden = true;
    }
    actualiserTitreParcsDepartement();
  }

  function actualiserTitreParcsDepartement() {
    const titreDiaporama = document.querySelector("#lcdp-planifier-parcs-vue [data-lcdp-dialogue-champ-title]");
    const sousTitre = document.querySelector("#lcdp-planifier-parcs-vue .lcdp-planifier-catalogue-departement");
    if (sousTitre) sousTitre.textContent = libelleCatalogueParcs();
    else if (titreDiaporama) titreDiaporama.textContent = libelleDepartementListeParcs();
    const titre = document.getElementById("titre-parcs-departement");
    if (!titre) return;
    titre.replaceChildren(document.createTextNode("Parcs près de chez vous"));
    if (etatPage.departement) {
      titre.appendChild(document.createElement("br"));
      titre.appendChild(document.createTextNode("dans le " + etatPage.departement));
    }
  }

  function afficherParcs(parcs) {
    const zoneListe = obtenirZoneListe();

    if (!zoneListe) return;

    zoneListe.innerHTML = "";

    if (!Array.isArray(parcs) || !parcs.length) {
      afficherMessageListe("Aucun parc trouvé pour ce département", "information");
      return;
    }

    masquerMessageListe();

    parcs.forEach((parc) => {
      zoneListe.appendChild(creerCardParc(parc));
    });
  }

  function statutParcPlanifier(parc) {
    return String(parc?.statut || "").trim().toLowerCase();
  }

  function estParcProjet(parc) {
    return statutParcPlanifier(parc) === "prepa";
  }

  function estParcNouveau(parc) {
    if (!["oui", "enligne"].includes(statutParcPlanifier(parc)) || !parc?.datestatut) return false;
    const debut = new Date(parc.datestatut);
    if (!Number.isFinite(debut.getTime())) return false;
    const fin = new Date(debut.getTime());
    // Deux mois calendaires, y compris en fin de mois (31 janvier -> 31 mars).
    const jour = debut.getUTCDate();
    fin.setUTCDate(1);
    fin.setUTCMonth(fin.getUTCMonth() + 2);
    const dernierJour = new Date(Date.UTC(fin.getUTCFullYear(), fin.getUTCMonth() + 1, 0)).getUTCDate();
    fin.setUTCDate(Math.min(jour, dernierJour));
    return Date.now() >= debut.getTime() && Date.now() < fin.getTime();
  }

  function estParcDeProximite(parc, departement) {
    const code = nettoyerDepartement(parc?.dptmt || parc?.departement);
    return Boolean(code && departement && code !== nettoyerDepartement(departement));
  }

  function normaliserParcsCatalogue(parcs, departement) {
    const eligibles = (Array.isArray(parcs) ? parcs : [])
      .filter(parc => ["oui", "enligne", "prepa"].includes(statutParcPlanifier(parc)));
    const principaux = normaliserParcsPlanifier(eligibles.filter(parc => !estParcDeProximite(parc, departement)));
    // Le serveur tire déjà deux parcs par voisin et mélange les suggestions.
    // Ne pas retrier ces résultats : garder le tirage pendant la consultation.
    if (!navigationParcs?.light || resultatsAlerteActifs) return principaux;
    return principaux.concat(eligibles.filter(parc => estParcDeProximite(parc, departement)));
  }

  function normaliserParcsPlanifier(parcs) {
    return (Array.isArray(parcs) ? parcs : [])
      .filter(parc => ["oui", "enligne", "prepa"].includes(statutParcPlanifier(parc)))
      .sort((a, b) => {
        const rang = parc => ["oui", "enligne"].includes(statutParcPlanifier(parc)) ? 0 : 1;
        return rang(a) - rang(b) || String(a.nom || "").localeCompare(String(b.nom || ""), "fr");
      });
  }

  async function informerParcProjet(parc, onAffiche) {
    const choix = await afficherDialogueInformationPlanifier({
      titre: "Information",
      message: "Ouverture de ce parc prochainement.", onAffiche,
      actions: [
        {label: "M’ALERTER", valeur: "alerter"},
        {label: "FERMER", valeur: "fermer", secondaire: true}
      ]
    });
    if (choix !== "alerter") return;
    try {
      if (typeof window.LCDP_ouvrirFormulaireAlertePlanifier !== "function") {
        await chargerScriptMembreUneFois("/ESPACE-MEMBRE/alerte-planifier-formulaire.js");
      }
      if (typeof window.LCDP_ouvrirFormulaireAlertePlanifier !== "function")
        throw new Error("Formulaire de recherche indisponible.");
      // Même contrôle central, mêmes refus et quotas que la création depuis MON COMPTE.
      await window.LCDP_ouvrirFormulaireAlertePlanifier({
        origine: "planifier",
        parcCible: {
          idparc: String(parc?.idparc || parc?.id || ""),
          dptmt: String(parc?.dptmt || parc?.departement || ""),
          nom: nomParcAvecDepartementPlanifier(parc)
        },
        onEnregistre: async () => {
          await afficherDialogueInformationPlanifier({
            titre: "Recherche enregistrée",
            message: "La recherche a été enregistrée."
          });
        }
      });
    } catch (erreur) {
      await afficherAlerteSuperposee(erreur.message || "Recherche enregistrée indisponible.");
    }
  }

  function remplirCardParc(card, parc, options = {}) {

    const idparc = String(parc.idparc || parc.id || "");
    const nom = String(parc.nom || parc.nomparc || "Parc").trim() || "Parc";
    const departement = String(parc.dptmt || parc.departement || "").trim();
    const descriptionComplete = nettoyerTexteDescription(
      parc.prez || parc.presentation || ""
    );
    const description = nettoyerTexteCourt(
      descriptionComplete,
      longueurDescriptionCardParc()
    );

    const media = card.querySelector(".lcdp-box-card-parc__media");
    const nomImage = card.querySelector("[data-lcdp-card-parc-nom-image]");
    if (nomImage) nomImage.textContent = libelleCardParcLight(parc);
    if (media) media.classList.add("lcdp-box-card-parc__media--avec-nom");
    const image = card.querySelector("[data-lcdp-card-parc-image]");
    const badgePrepa = card.querySelector("[data-lcdp-card-parc-badge-prepa]");
    const titre = card.querySelector("[data-lcdp-card-parc-title]");
    const meta = card.querySelector("[data-lcdp-card-parc-meta]");
    const texte = card.querySelector("[data-lcdp-card-parc-description]");
    const actions = card.querySelector(".lcdp-card-actions");

    card.dataset.idparc = idparc;
    card.classList.add("lcdp-card--commandes");

    if (image) {
      image.src = construireUrlImageParc(parc);
      image.alt = "Image du parc " + nom;
      image.loading = "lazy";
      image.decoding = "async";
      image.addEventListener("error", () => {
        image.src = construireUrlObjet(DOSSIER_IMAGES_PARC_OBJET + "/cardlogo.webp");
      }, { once: true });
    }

    if (badgePrepa) {
      const projet = estParcProjet(parc);
      const nouveau = estParcNouveau(parc);
      badgePrepa.hidden = !projet && !nouveau;
      badgePrepa.textContent = projet ? "PROJET" : "NOUVEAU";
      badgePrepa.classList.toggle("lcdp-box-card-parc__badge--nouveau", nouveau);
    }

    if (titre) {
      if (options.afficherTitreTexte === true) {
        // Remplacer le titre entier : le template peut déjà contenir « Parc de ».
        const titreComplet = titre.closest(".lcdp-box-card-parc__title");
        if (titreComplet) titreComplet.textContent = nomParcAvecDepartementPlanifier(parc);
        else titre.textContent = nomParcAvecDepartementPlanifier(parc);
      } else {
        titre.closest(".lcdp-box-card-parc__title")?.remove();
      }
    }

    if (meta) {
      meta.textContent = resultatsExpressActifs&&parc.date?formaterDateFr(parc.date):"";
      meta.hidden = !meta.textContent;
    }

    if (texte) {
      texte.dataset.action = "ouvrir-fiche-parc";
      texte.dataset.idparc = idparc;
      texte.dataset.lcdpDescriptionComplete = descriptionComplete;
      texte.setAttribute(
        "aria-label",
        "Ouvrir la présentation du parc " + nom
      );
      rendreDescriptionCardParc(texte, description);
      texte.hidden = !descriptionComplete;
    }

    if (actions) {
      actions.classList.add(
        "lcdp-card-actions--reserver"
      );
      actions.replaceChildren(
        creerBoutonActionCardParc({
          action: "ouvrir-fiche-parc",
          libelle: "Le parc",
          ariaLabel: "Ouvrir la présentation du parc " + nom,
          icone: "presentation",
          variante: "vert-plein",
          idparc
        }),
        creerBoutonActionCardParc({
          action: "voir-planning-parc",
          libelle: resultatsExpressActifs?"Planning jour":"Planning",
          ariaLabel: "Afficher le planning "+(resultatsExpressActifs?"jour ":"")+"du parc " + nom,
          icone: "planning",
          variante: "orange-plein",
          idparc
        })
      );

      const boutonPlanning = actions.querySelector('[data-action="voir-planning-parc"]');
      if (boutonPlanning && estParcProjet(parc)) {
        boutonPlanning.classList.add("lcdp-card-action--projet");
        boutonPlanning.setAttribute("aria-disabled", "true");
        boutonPlanning.setAttribute("data-lcdp-tooltip", "Ouverture de ce parc prochainement.");
      }

      if (texte && texte.parentNode) {
        texte.parentNode.insertBefore(actions, texte);
      }
    }

    return card;
  }

  function creerBoutonActionCardParc(configuration) {
    const bouton = document.createElement("button");
    bouton.type = "button";
    bouton.className =
      "lcdp-button " +
      "lcdp-card-action " +
      "lcdp-card-action--" +
      configuration.variante;
    bouton.dataset.action = configuration.action;
    bouton.dataset.idparc = configuration.idparc;
    bouton.setAttribute("aria-label", configuration.ariaLabel);
    bouton.setAttribute("data-lcdp-tooltip", configuration.ariaLabel);

    const icone = document.createElement("img");
    icone.className =
      "lcdp-card-action-icone " +
      "lcdp-card-action-icone--" +
      configuration.icone;
    icone.src = construireUrlObjet(
      "/IMAG/PICTO/picto-" + configuration.icone + ".svg"
    );
    icone.alt = "";
    icone.width = 22;
    icone.height = 22;
    icone.decoding = "async";
    icone.draggable = false;
    icone.setAttribute("aria-hidden", "true");

    const libelle = document.createElement("span");
    libelle.className = "lcdp-card-action-libelle";
    libelle.textContent = configuration.libelle;

    if (configuration.icone === "planning") {
      const support = document.createElement("span");
      support.className = "lcdp-card-action-icone lcdp-planifier-picto-planning";
      support.setAttribute("aria-hidden", "true");
      support.innerHTML = "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\" fill=\"none\" aria-hidden=\"true\">\n  <rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"4\" ry=\"4\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>\n  <rect x=\"7\" y=\"7\" width=\"2.3\" height=\"2.3\" rx=\"0.4\" fill=\"currentColor\"/>\n  <rect x=\"10.85\" y=\"7\" width=\"2.3\" height=\"2.3\" rx=\"0.4\" fill=\"currentColor\"/>\n  <rect x=\"14.7\" y=\"7\" width=\"2.3\" height=\"2.3\" rx=\"0.4\" fill=\"currentColor\"/>\n  <rect x=\"7\" y=\"10.85\" width=\"2.3\" height=\"2.3\" rx=\"0.4\" fill=\"currentColor\"/>\n  <rect x=\"10.85\" y=\"10.85\" width=\"2.3\" height=\"2.3\" rx=\"0.4\" fill=\"currentColor\"/>\n  <rect x=\"14.7\" y=\"10.85\" width=\"2.3\" height=\"2.3\" rx=\"0.4\" fill=\"currentColor\"/>\n  <rect x=\"7\" y=\"14.7\" width=\"2.3\" height=\"2.3\" rx=\"0.4\" fill=\"currentColor\"/>\n  <rect x=\"10.85\" y=\"14.7\" width=\"2.3\" height=\"2.3\" rx=\"0.4\" fill=\"currentColor\"/>\n  <rect x=\"14.7\" y=\"14.7\" width=\"2.3\" height=\"2.3\" rx=\"0.4\" fill=\"currentColor\"/>\n</svg>";
      bouton.appendChild(support);
    } else {
      bouton.appendChild(icone);
    }
    bouton.appendChild(libelle);

    if (
      configuration.action === "ouvrir-fiche-parc" ||
      configuration.action === "voir-planning-parc"
    ) {
      const precharger = () => {
        const parc = trouverParcParId(configuration.idparc);

        if (!parc) {
          return;
        }

        if (configuration.action === "ouvrir-fiche-parc") {
          prechargerConstructeurFicheParc();
          return;
        }

        if (!estParcProjet(parc)) prechargerPlanningParcLecture(parc);
      };

      bouton.addEventListener(
        "pointerenter",
        precharger,
        { once: true }
      );
      bouton.addEventListener(
        "focus",
        precharger,
        { once: true }
      );
      bouton.addEventListener(
        "touchstart",
        precharger,
        {
          once: true,
          passive: true
        }
      );
    }

    return bouton;
  }

  let clicJourPlanifierEnCours = false;
  let clicPlanningParcEnCours = false;

  function afficherAttenteClicJourPlanifier() {
    // Même durée minimale qu'avant, sans dépendre d'un ancien gestionnaire GIF.
    const masque = afficherMasqueAttenteSvgPlanifier("Analyse de la journée en cours");
    const debut = performance.now();
    let fermeture = null;
    return () => {
      if (!fermeture) {
        fermeture = (async () => {
          const restant = Math.max(0, 500 - (performance.now() - debut));
          if (restant > 0) await new Promise(resolve => setTimeout(resolve, restant));
          // Laisser peindre la vue suivante sans rester bloqué si l’onglet est masqué.
          if (document.visibilityState !== "hidden") {
            await Promise.race([
              new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))),
              new Promise(resolve => setTimeout(resolve, 100))
            ]);
          }
          masque.remove();
        })();
      }
      return fermeture;
    };
  }

  async function gererClicDocument(event, onAffichePlanning = null) {
    const boutonFiche = event.target.closest("[data-action='ouvrir-fiche-parc']");
    const boutonPartager = event.target.closest("[data-action='partager-parc']");
    const boutonPlanning = event.target.closest("[data-action='voir-planning-parc']");
    const boutonReserver = event.target.closest("[data-action='nouvelle-date-parc']");
    const jourCalendrier = event.target.closest("[data-lcdp-card-jour-mois]");

    if (boutonFiche) {
      event.preventDefault();

      const parc = trouverParcParId(boutonFiche.dataset.idparc);

      if (!parc) {
        await afficherAlerte("Parc introuvable.");
        return;
      }

      try {
        // La fiche s'affiche au-dessus de la liste des parcs sans la fermer.
        await ouvrirFicheParc(parc);
      } catch (error) {
        console.error(
          "Erreur ouverture Fiche Parc publique :",
          error
        );
        await afficherAlerte(
          error?.message ||
          "Impossible d’ouvrir la fiche du parc."
        );
      }
      return;
    }

    if (boutonPartager) {
      event.preventDefault();

      const parc = trouverParcParId(boutonPartager.dataset.idparc);

      if (!parc) {
        await afficherAlerte("Parc introuvable.");
        return;
      }

      await ouvrirPartagePlanningParc(parc, "fiche");
      return;
    }

    if (boutonPlanning) {
      event.preventDefault();

      const parc = trouverParcParId(boutonPlanning.dataset.idparc);

      if (!parc) {
        await afficherAlerte("Parc introuvable.");
        return;
      }

      if (estParcProjet(parc)) {
        await informerParcProjet(parc);
        return;
      }
      if (clicPlanningParcEnCours) return;
      clicPlanningParcEnCours = true;
      // DUO ACTIF dispose déjà de son propre contrôle d'ouverture.
      let terminer = () => {};
      try {
        if (!choixParcDuoActif) {
          const picto = boutonPlanning.querySelector("[data-lcdp-card-parc-light-planning]");
          // Uniquement le pictogramme de la carte légère en liste, hors commande.
          if (picto && navigationParcs?.liste?.contains(boutonPlanning) &&
              !estPlanningDansTunnelCommande() && !resultatsAlerteActifs &&
              !resultatsExpressActifs && !modeCoachPlanifierActif) {
            const spinner = creerSpinnerPlanifier("Chargement du planning du parc")
              .querySelector(".lcdp-loading-spinner");
            spinner.classList.add("lcdp-picto--attente-32");
            const etaitDesactive = boutonPlanning.disabled;
            const busy = boutonPlanning.getAttribute("aria-busy");
            boutonPlanning.disabled = true;
            boutonPlanning.setAttribute("aria-busy", "true");
            picto.replaceWith(spinner);
            let restaure = false;
            terminer = () => {
              if (restaure) return;
              restaure = true;
              spinner.replaceWith(picto);
              boutonPlanning.disabled = etaitDesactive;
              if (busy === null) boutonPlanning.removeAttribute("aria-busy");
              else boutonPlanning.setAttribute("aria-busy", busy);
            };
          } else {
            terminer = window.LCDP_ATTENTE_PLANIFIER.commencer("Chargement du planning du parc", {minimumMs: 0});
          }
          await attendreRenduAttenteLocale();
        }
        if (navigationParcs?.changementParc || estPlanningDansTunnelCommande()) {
          await ouvrirPlanningMoisParc(parc, terminer);
        } else if (resultatsExpressActifs) {
          await ouvrirJourResultatExpress(parc, terminer);
        } else if (boutonPlanning.closest(".lcdp-card-parc-light") ||
                   (navigationParcs && !resultatsAlerteActifs && !choixParcDuoActif &&
                    !modeCoachPlanifierActif)) {
          if (CHOIX_DATE_RAPIDE_PLANIFIER_ACTIF) {
            await ouvrirDialoguePlanningVisuel(parc, terminer);
          } else {
            // Ouvrir directement le mois du parc et conserver le catalogue pour le retour.
            await ouvrirPlanningMoisParc(parc, terminer, {conserverListe: true});
          }
        } else {
          await ouvrirPlanningMoisParc(parc, choixParcDuoActif ? null : terminer);
        }
      } catch (erreur) {
        await afficherAlerteSuperposee(erreur.message || "Impossible d’afficher le planning du parc.", "orange", {onAffiche:terminer});
      } finally {
        await terminer();
        clicPlanningParcEnCours = false;
      }
      return;
    }

    if (boutonReserver) {
      event.preventDefault();

      const parc = trouverParcParId(boutonReserver.dataset.idparc);
      await demarrerReservationParc(parc);
      return;
    }

    if (jourCalendrier && !jourCalendrier.disabled &&
        jourCalendrier.closest("#lcdp-planifier-calendrier-slot [data-lcdp-box-calendrier-mois]")) {
      event.preventDefault();
      if (clicJourPlanifierEnCours) return;
      clicJourPlanifierEnCours = true;
      const masquerAttente = onAffichePlanning || afficherAttenteClicJourPlanifier();
      try {
        // Sans parc, ouvrir le sélecteur avant toute décision de commande.
        if (!etatPage.calendrierMoisActif?.parc) {
          const choix = await ouvrirDialogueBoutonsSuperpose({
            titre: "Choisir un parc",
            texte: "Vous n'avez pas de parc sélectionné.",
            boutons: [{label: "Choisir un parc", valeur: "choisir", style: "lcdp-button-primary"}],
            onAffiche: masquerAttente
          });
          if (choix === "choisir") await ouvrirFiltreParcPlanifier();
          return;
        }
        const dateIso = String(jourCalendrier.dataset.date || "");
        const parc = etatPage.calendrierMoisActif.parc;
        // La sélection d'une journée constitue désormais l'entrée contrôlée
        // du parcours de réservation. La lecture mensuelle reste libre.
        if (!await verifierEntreeJourReservation({parc, dateIso, onAffiche:masquerAttente})) return;
        // Le circuit distinct des inscriptions garanties conserve ses conditions.
        if (modeCoachPlanifierActif && !window.LCDP_ABOREZA?.actif() && !preparationAbonnementPlanifier) {
          await masquerAttente();
          await igChoisirJour(String(jourCalendrier.dataset.date || ""));
          return;
        }
        await ouvrirCalendrierJourDepuisCard(jourCalendrier, masquerAttente);
      } catch (erreur) {
        console.error("Erreur au clic sur une journée PLANIFIER :", erreur);
        await afficherAlerteSuperposee(erreur?.message || "Impossible d'ouvrir cette journée.", "orange", {onAffiche: masquerAttente});
      } finally {
        await masquerAttente();
        clicJourPlanifierEnCours = false;
      }
      return;
    }

  }

  async function afficherLimiteConsultationPlanning(droits, moisCible, onAffiche) {
    await afficherDialogueAbonnementPlanning("mois", droits, {moisCible,onAffiche});
  }

  async function autoriserReservationParc(parc, _api, onAffiche) {
    if (estParcProjet(parc)) {
      await informerParcProjet(parc, onAffiche);
      return false;
    }
    if (!parc) {
      await afficherAlerteDetailParcOuPage("Parc introuvable.", {onAffiche});
      return false;
    }
    // Cette entrée ouvre le planning ou délègue le clic horaire.
    // Les droits de commande (DA et abonnement) sont vérifiés par
    // traiterChoixReservationDepuisFicheParc, jamais par la consultation.
    return true;
  }

  async function demarrerReservationParc(parc) {
    if (!(await autoriserReservationParc(parc))) {
      return;
    }

    await ouvrirPlanningMoisParc(parc);
  }

  async function ouvrirFicheParc(parc) {
    await ouvrirShiftDetailParc(parc, "fiche");
  }

  async function ouvrirShiftDetailParc(
    parc,
    vueDemandee
  ) {
    if (!parc) {
      await afficherAlerte("Parc introuvable.");
      return;
    }

    const detail = await obtenirOuCreerShiftDetailParc();

    if (!detail || !detail.contenu) {
      throw new Error(
        "Structure shift détail parc incomplète."
      );
    }

    const hote = obtenirHoteFicheParc();
    hote.hidden = false;
    document.body.classList.add("lcdp-planifier-vue-fiche-active");
    detail.racine.dataset.lcdpTitreParc = nomParcAvecDepartementPlanifier(parc).toLocaleUpperCase("fr-FR");
    afficherAttenteShiftDetailParc(
      detail,
      vueDemandee === "planning"
        ? "Chargement du planning du parc…"
        : "Chargement de la Fiche Parc…"
    );

    const constructeur =
      await chargerConstructeurFicheParc().catch(erreur => {
        fermerShiftDetailParc();
        throw erreur;
      });
    const ancienControleur =
      etatPage.shiftDetailParc?.controleur;

    if (
      ancienControleur &&
      typeof ancienControleur.detruire === "function"
    ) {
      ancienControleur.detruire();
    }

    let controleur = null;
    let ouvertureAnnulee = false;
    const controleurProvisoire = {
      detruire: () => {
        ouvertureAnnulee = true;

        if (
          controleur &&
          typeof controleur.detruire === "function"
        ) {
          controleur.detruire();
        }
      }
    };

    etatPage.shiftDetailParc = {
      parc,
      vue: vueDemandee || "fiche",
      controleur: controleurProvisoire
    };

    try {
      controleur = await constructeur.monterDansConteneur(
        detail.contenu,
        parc,
        {
          vueInitiale: vueDemandee || "fiche",
          modeUsage: "reservation-membre",
          nomDepartement: String(parc.nomDepartement || (String(parc.dptmt || "") === String(etatPage.departement || "") ? etatPage.nomDepartement : "") || ""),
          chargerFragmentObjet,
          construireUrlObjet,
          construireUrlImageParcFichier,
          construireUrlImageCardParc:
            construireUrlImageParc,
          appliquerRoutes: appliquerRoutesSite,
          templateCardParc: etatPage.templateCardParc?.querySelector("[data-lcdp-box-card-parc]"),
          templateJourMois: etatPage.templateJourMois,
          templateHeureJour: etatPage.templateHeureJour,
          chargerDroitsPlanning:
            chargerDroitsPlanningParcMembre,
          onLimiteHorizon: afficherLimiteConsultationPlanning,
          chargerPlanningMois:
            chargerPlanningParcMoisLecture,
          chargerPlanningJour:
            chargerPlanningParcJourLecture,
          verifierReservation:
            autoriserReservationParc,
          onInformation:
            afficherAlerteDetailParcOuPage,
          onChoixReservation:
            traiterChoixReservationDepuisFicheParc,
          // Accès du membre : blocage par date et plage, tous parcs confondus.
          verifierPlageReserveeMembre: (dateIso, plage) =>
            Boolean(trouverReservationActiveDatePlage(dateIso, plage)),
          onPartager: (
            parcCible,
            typePartage
          ) =>
            ouvrirPartagePlanningParc(
              parcCible,
              typePartage
            ),
          onErreur:
            afficherAlerteDetailParcOuPage,
          onVueChange: (
            vue,
            parcCible
          ) => {
            if (ouvertureAnnulee) {
              return;
            }

            etatPage.shiftDetailParc = {
              parc: parcCible,
              vue,
              controleur:
                controleur ||
                controleurProvisoire
            };
            detail.racine.dataset.lcdpShiftVue =
              vue;
            harmoniserTitreFicheDansPlanifier(detail.contenu, parcCible);

            if (detail.alerteSlot) {
              detail.alerteSlot.innerHTML = "";
            }
          }
        }
      );
    } catch (erreur) {
      fermerShiftDetailParc();
      throw erreur;
    }

    if (
      ouvertureAnnulee ||
      !document.body.contains(detail.racine)
    ) {
      controleur.detruire();
      return;
    }

    etatPage.shiftDetailParc = {
      parc: controleur.getParc(),
      vue: controleur.getVue(),
      controleur
    };
    detail.racine.dataset.lcdpShiftVue =
      controleur.getVue();
    harmoniserTitreFicheDansPlanifier(detail.contenu, controleur.getParc());
    detail.racine.hidden = false;
    detail.racine.classList.remove(
      "lcdp-box-shift-detail-parc--preparation"
    );
    terminerAttenteShiftDetailParc(detail);

    window.requestAnimationFrame(() => {
      detail.racine.classList.add(
        "lcdp-box-shift-detail-parc--visible"
      );
    });
  }

  // Fiche et planning du parc : une vue du wrapper, calendrier permanent conservé.
  function obtenirHoteFicheParc() {
    let hote = document.getElementById("lcdp-planifier-fiche-overlay-slot");
    if (!hote) {
      const parent = document.querySelector(".lcdp-page-reserver .lcdp-page-content--avec-entete");
      if (!parent) throw new Error("Wrapper PLANIFIER introuvable.");
      hote = document.createElement("div");
      hote.id = "lcdp-planifier-fiche-overlay-slot";
      hote.hidden = true;
      parent.appendChild(hote);
    }
    return hote;
  }

  async function obtenirOuCreerShiftDetailParc() {
    const hote = obtenirHoteFicheParc();
    let racine = hote.querySelector("[data-lcdp-box-shift-detail-parc]");

    if (!racine) {
      const shift = etatPage.templateShiftDetailParc
        ? etatPage.templateShiftDetailParc.cloneNode(true)
        : (await chargerFragmentObjet("/HTMLBASE/04-shift-detail-parc.html"))
            .querySelector("[data-lcdp-box-shift-detail-parc]");
      if (!shift) throw new Error("Template shift détail parc introuvable.");

      shift.hidden = true;
      // La fiche intégrée n'est plus un dialogue modal.
      shift.removeAttribute("aria-modal");
      shift.setAttribute("role", "region");
      shift.setAttribute("aria-label", "Fiche et planning du parc");
      shift.classList.add("lcdp-box-shift-detail-parc--preparation");
      hote.appendChild(shift);
      racine = shift;

      racine.querySelector("[data-lcdp-shift-detail-parc-close]")
        ?.addEventListener("click", fermerVueShiftDetailParc);
      racine.addEventListener("click", (event) => {
        if (event.target === racine) fermerVueShiftDetailParc();
      });
      const gererEscape = (event) => {
        if (document.querySelector("#lcdp-planifier-dialogues-slot [data-lcdp-dialogue-reference], #lcdp-lightbox-slot [data-lcdp-dialogue-reference], [data-lcdp-box-dialogue-champ][aria-modal='true']")) return;
        if (event.key === "Escape" && document.body.contains(racine)) {
          fermerVueShiftDetailParc();
        }
      };
      racine._lcdpShiftDetailParcEscape = gererEscape;
      document.addEventListener("keydown", gererEscape);
    }

    return {
      racine,
      contenu: racine.querySelector("[data-lcdp-shift-detail-parc-content]"),
      alerteSlot: racine.querySelector("[data-lcdp-shift-detail-parc-alerte-slot]")
    };
  }

  function obtenirShiftDetailParcActif() {
    const racine = document.querySelector(
      "#lcdp-planifier-fiche-overlay-slot [data-lcdp-box-shift-detail-parc]"
    );
    if (!racine) return null;
    return {
      racine,
      contenu: racine.querySelector("[data-lcdp-shift-detail-parc-content]"),
      alerteSlot: racine.querySelector("[data-lcdp-shift-detail-parc-alerte-slot]")
    };
  }

  // La carte est une sous-vue de la fiche, et non une fermeture du parcours.
  let retourCarteFicheEnCours = null;
  async function fermerVueShiftDetailParc() {
    const detail = etatPage.shiftDetailParc;
    if (retourCarteFicheEnCours && retourCarteFicheEnCours === detail?.controleur) return;
    if (detail?.vue !== "carte") {
      fermerShiftDetailParc();
      return;
    }
    const controleur = detail.controleur;
    if (typeof controleur?.afficherFiche !== "function") return;
    retourCarteFicheEnCours = controleur;
    try {
      await controleur.afficherFiche(detail.parc);
    } catch (erreur) {
      await afficherAlerteDetailParcOuPage(erreur?.message || "Impossible de revenir à la fiche du parc.");
    } finally {
      if (retourCarteFicheEnCours === controleur) retourCarteFicheEnCours = null;
    }
  }

  function fermerShiftDetailParc() {
    const hote = document.getElementById("lcdp-planifier-fiche-overlay-slot");
    const racine = hote?.querySelector("[data-lcdp-box-shift-detail-parc]");
    const controleur = etatPage.shiftDetailParc?.controleur;
    if (controleur && typeof controleur.detruire === "function") {
      controleur.detruire();
    }
    if (racine?._lcdpShiftDetailParcEscape) {
      document.removeEventListener("keydown", racine._lcdpShiftDetailParcEscape);
    }
    etatPage.shiftDetailParc = null;
    // Restaurer la vue précédente sans reconstruire le calendrier ni le diaporama.
    racine?.remove();
    if (hote) hote.hidden = true;
    document.body.classList.remove("lcdp-planifier-vue-fiche-active");
  }

  function harmoniserTitreFicheDansPlanifier(contenu, parc) {
    const titre = contenu?.querySelector("[data-lcdp-fiche-parc-title]");
    if (!titre) return;
    const code = String(parc?.dptmt || parc?.departement || "").trim();
    if (!/^[0-9]{2,3}$/.test(code)) return;
    let nom = String(titre.textContent || "").trim();
    if (nom.endsWith(" (" + code + ")")) return;
    for (const separateur of [" - ", " – ", " — "]) {
      if (nom.endsWith(separateur + code)) {
        nom = nom.slice(0, -(separateur.length + code.length)).trim();
        break;
      }
    }
    if (nom) titre.textContent = nom + " (" + code + ")";
  }


  function prechargerConstructeurFicheParc() {
    if (!promessePrechargementConstructeurFicheParc) {
      promessePrechargementConstructeurFicheParc =
        chargerConstructeurFicheParc().catch((error) => {
          promessePrechargementConstructeurFicheParc = null;
          console.warn(
            "Préchargement du constructeur Fiche Parc indisponible.",
            error
          );
          return null;
        });
    }

    return promessePrechargementConstructeurFicheParc;
  }

  function prechargerPlanningParcLecture(parc) {
    if (!parc) {
      return;
    }

    const [anneeParis, moisParis] = extraireDateFranceReservation(new Date().toISOString())
      .slice(0, 7).split("-").map(Number);

    chargerPlanningParcMoisLecture({
      parc,
      annee: anneeParis,
      mois: moisParis
    }).catch((error) => {
      console.warn(
        "Préchargement du planning du parc indisponible.",
        error
      );
    });

    prechargerConstructeurFicheParc();
  }

  function planifierPrechargementDetailsParcs() {
    const executer = () => {
      prechargerConstructeurFicheParc();
    };

    if ("requestIdleCallback" in window) {
      window.requestIdleCallback(executer, {
        timeout: 1200
      });
      return;
    }

    window.setTimeout(executer, 200);
  }



  async function afficherAlerteDetailParcOuPage(message, options = {}) {
    const detail = obtenirShiftDetailParcActif();

    if (detail) {
      await afficherAlerteSuperposee(message, "orange", options);
      return;
    }

    await afficherAlerte(message, options);
  }

  function construireUrlImageParcFichier(
    parc,
    fichier
  ) {
    const departement = nettoyerDepartement(
      parc?.dptmt ||
      parc?.departement ||
      ""
    );
    const dossierParc = normaliserNomParcPourChemin(
      parc?.nom ||
      parc?.nomparc ||
      ""
    );
    const nomFichier = String(fichier || "")
      .replace(/^\/+/, "");

    if (
      !departement ||
      !dossierParc ||
      !nomFichier
    ) {
      return construireUrlObjet(
        DOSSIER_IMAGES_PARC_OBJET +
        "/parc-defaut.webp"
      );
    }

    return construireUrlObjet(
      DOSSIER_IMAGES_PARC_OBJET +
      "/" +
      encodeURIComponent(departement) +
      "/" +
      encodeURIComponent(dossierParc) +
      "/" +
      encodeURIComponent(nomFichier)
    );
  }

  function trouverParcParId(idparc) {
    const id = String(idparc || "");

    return etatPage.parcs.find((parc) => String(parc.idparc || parc.id || "") === id) || null;
  }

  function retournerResultatsExpress(){
    if(!resultatsExpressActifs||!navigationParcs)return;
    const vue=document.getElementById("lcdp-planifier-parcs-vue");
    if(vue)vue.hidden=false;
    document.body.classList.add("lcdp-planifier-vue-parcs-active");
    requestAnimationFrame(()=>document.querySelector(".lcdp-planifier-wrapper .lcdp-site-main")?.scrollTo?.(0,scrollResultatsExpress));
  }

  async function ouvrirJourResultatExpress(parc,onAffiche){
    if(ouvertureExpressEnCours||!resultatsExpressActifs)return;
    ouvertureExpressEnCours=true;
    scrollResultatsExpress=document.querySelector(".lcdp-planifier-wrapper .lcdp-site-main")?.scrollTop||0;
    document.body.classList.add("lcdp-express-ouverture-jour");
    try{
      // Réutiliser la sélection du parc, puis EXACTEMENT le clic jour normal.
      await selectionnerParcPlanningPrincipal(parc,{onAffiche});
      const date=resultatsExpressActifs.criteres.date;
      const contexte=etatPage.calendrierMoisActif;
      const jour=[...document.querySelectorAll("#lcdp-planifier-calendrier-slot [data-lcdp-card-jour-mois]")]
        .find(card=>card.dataset.date===date);
      if(String(contexte?.parc?.idparc||contexte?.parc?.id||"")!==String(parc.idparc||parc.id||"")||!jour||jour.disabled){
        retournerResultatsExpress();
        await afficherDialogueInformationPlanifier({titre:"Planning jour",message:"Cette journée n’est pas accessible avec vos droits actuels ou son planning n’est plus disponible.",onAffiche});
        return;
      }
      await gererClicDocument({target:jour,preventDefault(){}},onAffiche);
      const slot=document.getElementById("lcdp-planifier-jour-overlay-slot");
      if(!slot||slot.hidden){
        // Si RÉZABO / ABO-RÉZA ouvre son parcours, ne pas le recouvrir.
        if(!window.LCDP_ABOREZA?.actif())retournerResultatsExpress();
      }
    }catch(error){
      retournerResultatsExpress();
      await afficherAlerte(error.message||"Impossible d’ouvrir le planning jour.",{onAffiche});
    }finally{
      ouvertureExpressEnCours=false;
      document.body.classList.remove("lcdp-express-ouverture-jour");
    }
  }

  function estPlanningDansTunnelCommande() {
    return Boolean(preparationAbonnementPlanifier || window.LCDP_ABOREZA?.actif() ||
      window.LCDP_ABOREZA?.tunnelActif());
  }

  async function ouvrirDialoguePlanningVisuel(parc, onAffiche) {
    if (estPlanningDansTunnelCommande() || navigationParcs?.changementParc) return ouvrirPlanningMoisParc(parc,onAffiche);
    if (choixDatePlanningVisuelEnCours) return;
    choixDatePlanningVisuelEnCours = true;
    try {
      // Les droits REZABO sont indépendants du parc.
      const droits = await chargerDroitsPlanningParcMembre(parc);
      const aujourdHui = droits.accpDl?.dateParis || dateAujourdhuiIso();
      const dates = Array.from({ length: 6 }, (_, index) => {
        const dateIso = dateDecaleePlanningVisuel(aujourdHui, index);
        return {
          label: libelleDatePlanningVisuel(dateIso, aujourdHui),
          valeur: dateIso,
          motifRefus: motifRefusDatePlanningVisuel(dateIso, droits),
          variante: index >= 1 && index <= 3 ? "lcdp-card-jour--proche" : ""
        };
      });
      dates.push({label:"Autre date",valeur:"autre",variante:"lcdp-card-jour--autre"});
      const [fragmentListe, fragmentJour] = await Promise.all([
        chargerFragmentListeParcs("/HTMLBASE/04-liste-card.html"),
        chargerFragmentObjet("/HTMLBASE/04-card-jour.html")
      ]);
      const vueParcs = document.getElementById("lcdp-planifier-parcs-vue");
      const catalogue = navigationParcs?.carte?.closest(".lcdp-planifier-parcs-etape");
      const listeCard = fragmentListe.querySelector("[data-lcdp-box-liste-card]");
      const zoneListe = listeCard?.querySelector("[data-lcdp-liste-card-list]");
      const titre = listeCard?.querySelector("[data-lcdp-liste-card-title]");
      const commande = listeCard?.querySelector("[data-lcdp-liste-card-commande]");
      const modeleJour = fragmentJour.querySelector("[data-lcdp-card-jour]");
      if (!vueParcs || !catalogue || !listeCard || !zoneListe || !titre || !commande || !modeleJour)
        throw new Error("Objets Liste Card / Card Jour indisponibles.");

      listeCard.classList.add("lcdp-planifier-choix-jour");
      listeCard.setAttribute("aria-label", "Choisir une date du parc");
      titre.className = "lcdp-boxtext__title lcdp-boxtext__title--center lcdp-planifier-titre-page";
      titre.textContent = "PLANIFIER";
      titre.tabIndex = -1;
      const nom = nomParcAvecDepartementPlanifier(parc);
      const sousTitre = document.createElement("p");
      sousTitre.className = "lcdp-planifier-choix-jour__parc";
      sousTitre.textContent = /^parc(?:\s|$)/i.test(nom) ? nom : "Parc de " + nom;
      titre.parentElement.append(sousTitre);
      const croix = document.createElement("button");
      croix.type = "button";
      croix.className = "lcdp-picto-fermer";
      croix.setAttribute("aria-label", "Fermer le choix de date");
      croix.textContent = "×";
      commande.replaceChildren(croix);

      const scroller = document.querySelector(".lcdp-planifier-wrapper .lcdp-site-main");
      const positionCatalogue = scroller?.scrollTop || 0;
      const focusAvant = document.activeElement;
      await new Promise(resolve => {
        let traitement = false, ferme = false;
        const fermer = () => {
          if (ferme) return;
          ferme = true;
          listeCard.remove();
          catalogue.hidden = false;
          // La vue parcs est conservée pendant la consultation du calendrier.
          scrollListePlanningVisuel = positionCatalogue;
          if (!vueParcs.hidden) {
            scroller?.scrollTo?.(0, positionCatalogue);
            if (focusAvant?.isConnected) focusAvant.focus({preventScroll:true});
          }
          resolve();
        };
        croix.addEventListener("click", () => { if (!traitement) fermer(); });
        listeCard.addEventListener("keydown", event => {
          if (event.key === "Escape" && !traitement) {
            event.preventDefault();
            event.stopPropagation();
            fermer();
          }
        });
        for (const date of dates) {
          const card = modeleJour.cloneNode(true);
          card.querySelector("[data-lcdp-card-jour-label]").textContent = date.label;
          card.dataset.date = date.valeur === "autre" ? "" : date.valeur;
          if (date.variante) card.classList.add(date.variante);
          if (date.motifRefus) card.setAttribute("aria-disabled", "true");
          card.addEventListener("click", async () => {
            if (ferme || traitement) return;
            traitement = true;
            croix.disabled = true;
            const terminer = commencerAttenteBoutonDate(card);
            try {
              await attendreRenduAttenteLocale();
              if (date.motifRefus) {
                await afficherDialogueInformationPlanifier({
                  titre:"Journée indisponible",message:date.motifRefus,
                  libelleAction:"Fermer",onAffiche:terminer
                });
              } else {
                await ouvrirDatePlanningVisuel(parc,date.valeur,terminer);
              }
            } catch (erreur) {
              await afficherAlerteSuperposee(erreur.message || "Impossible d’afficher cette journée.", "orange", {onAffiche:terminer});
            } finally {
              terminer();
              traitement = false;
              croix.disabled = false;
              if (vueParcs.hidden || !catalogue.isConnected) fermer();
              else if (card.isConnected) card.focus({preventScroll:true});
            }
          });
          zoneListe.append(card);
        }
        // Une étape de la page, pas un dialogue superposé.
        catalogue.hidden = true;
        vueParcs.append(listeCard);
        scroller?.scrollTo?.(0, 0);
        titre.focus({preventScroll:true});
        if (typeof onAffiche === "function") onAffiche();
      });
    } catch (error) {
      if (retourListePlanningVisuel && !window.LCDP_ABOREZA?.actif()) restaurerListePlanningVisuel();
      await afficherAlerteSuperposee(error.message || "Impossible d’afficher le planning du parc.", "orange", {onAffiche});
    } finally {
      choixDatePlanningVisuelEnCours = false;
    }
  }

  async function ouvrirDatePlanningVisuel(parc, choix, onAffiche) {
    try {
      const selection = await selectionnerParcPlanningPrincipal(parc, {
        onAffiche,
        // En consultation libre, « Autre date » ouvre le mois courant.
        dateVisuelle: choix === "autre" ? dateAujourdhuiIso() : choix,
        conserverListe: true,
        jourDirect: choix !== "autre"
      });
      if (!selection || choix === "autre") return;
      const card = [...document.querySelectorAll("#lcdp-planifier-calendrier-slot [data-lcdp-card-jour-mois]")]
        .find(element => element.dataset.date === choix);
      jourDirectPlanningVisuel = true;
      if (!card || card.disabled) {
        restaurerListePlanningVisuel();
        const planningJour = (etatPage.calendrierMoisActif?.planning || []).find(jour => String(jour.date || "") === choix);
        const motif = motifRefusDatePlanningVisuel(choix, etatPage.droitsPlanningParcActifs) ||
          (!planningJour ? "Le planning de ce parc est indisponible pour cette date." :
           !planningJour.ouvert ? "Ce parc est fermé à cette date." :
           "Cette journée n’est pas accessible dans le planning actuel.");
        await afficherDialogueInformationPlanifier({titre:"Journée indisponible",message:motif,onAffiche});
        return;
      }
      await gererClicDocument({ target: card, preventDefault() {} },onAffiche);
      if (document.getElementById("lcdp-planifier-jour-overlay-slot")?.hidden &&
          !window.LCDP_ABOREZA?.actif() && !window.LCDP_ABOREZA?.tunnelActif()) restaurerListePlanningVisuel();
    } catch (error) {
      if (retourListePlanningVisuel && !window.LCDP_ABOREZA?.actif()) restaurerListePlanningVisuel();
      await afficherAlerteSuperposee(error.message || "Impossible d’afficher le planning du parc.", "orange", {onAffiche});
    }
  }

  async function ouvrirPlanningMoisParc(parc,onAffiche,options = {}) {
    if (estParcProjet(parc)) {
      await informerParcProjet(parc);
      return;
    }
    if (typeof selectionnerParcPlanningPrincipal !== "function") {
      throw new Error("Le planning principal n'est pas initialisé.");
    }
    try {
      await selectionnerParcPlanningPrincipal(parc,{...options,onAffiche});
    } catch (error) {
      await afficherAlerteDetailParcOuPage(error.message || "Impossible d'afficher ce parc.",{onAffiche});
    }
  }

  // Les droits d'abonnement sont indépendants du parc. La source est REZABO ;
  // w-planning-parc ne fournit plus les décisions de navigation à cette page.
  async function chargerDroitsRezabo() {
    if (!ENDPOINT_REZABO) {
      throw new Error("La réservation est momentanément indisponible.");
    }
    const reponse = await fetch(ENDPOINT_REZABO + "/droits", {
      signal: AbortSignal.timeout(12000),
      method: "GET", credentials: "include", cache: "no-store",
      headers: { Accept: "application/json" }
    });
    const data = await reponse.json().catch(() => null);
    if (reponse.status === 401) {
      redirigerConnexionMembre("inactive");
      throw new Error("Votre session membre a expiré.");
    }
    if (!reponse.ok || !data || !reponseApiOk(data) || !data.droitsPlanning) {
      throw new Error(messageErreurApi(data, "Impossible de vérifier vos droits de consultation."));
    }
    return data.droitsPlanning;
  }

  async function chargerDroitsPlanningParcMembre(parc) {
    if (!String(parc?.idparc || parc?.id || "").trim()) {
      throw new Error("Parc manquant.");
    }
    return chargerDroitsRezabo();
  }

  async function chargerPlanningParcMoisLecture(etatPlanning, {lectureFraiche = false} = {}) {
    if (!ENDPOINT_PLANNING_PARC) {
      throw new Error("Le service planning parc n’est pas configuré.");
    }

    const idparc = String(
      etatPlanning.parc.idparc ||
      etatPlanning.parc.id ||
      ""
    ).trim();

    if (!idparc) {
      throw new Error("Parc manquant.");
    }

    const idPanierGuide = window.LCDP_ABOREZA?.panier()?.idpanier || "";
    const cleCache = [
      "membre", idparc, etatPlanning.annee, etatPlanning.mois, idPanierGuide
    ].join(":");
    const cacheExistant = cachePlanningParcLecture.get(
      cleCache
    );

    if (
      !lectureFraiche && cacheExistant &&
      cacheExistant.expireA > Date.now()
    ) {
      return cacheExistant.promesse;
    }

    const promesse = (async () => {
      const url =
        ENDPOINT_PLANNING_PARC +
        "/planning-parc-mois?idparc=" +
        encodeURIComponent(idparc) +
        "&annee=" +
        encodeURIComponent(etatPlanning.annee) +
        "&mois=" +
        encodeURIComponent(etatPlanning.mois) +
        "&contexte=membre" + (idPanierGuide ? "&idpanier_aboreza=" + encodeURIComponent(idPanierGuide) : "");

      const reponse = await fetch(url, {
        method: "GET",
        credentials: "include",
        cache: "no-store",
        headers: {
          "Accept": "application/json"
        }
      });

      const data = await reponse.json().catch(() => null);

      if (reponse.status === 401) {
        throw new Error("Votre session membre n'autorise plus la lecture du planning. Reconnectez-vous.");
      }

      if (!reponse.ok || !data || !reponseApiOk(data)) {
        throw new Error(
          messageErreurApi(
            data,
            "Impossible de charger le planning du parc."
          )
        );
      }

      return Array.isArray(data.planning)
        ? data.planning
        : [];
    })();

    cachePlanningParcLecture.set(cleCache, {
      expireA:
        Date.now() +
        DUREE_CACHE_PLANNING_LECTURE_MS,
      promesse
    });

    try {
      return await promesse;
    } catch (error) {
      cachePlanningParcLecture.delete(cleCache);
      throw error;
    }
  }

  async function ouvrirPartagePlanningParc(parc, typepartage = "planning") {
    const emails = await ouvrirDialoguePartageEmails();

    if (!emails) return;

    const attente = document.createElement("div");
    attente.className = "lcdp-planifier-partage-attente";
    attente.appendChild(creerSpinnerPlanifier("Envoi du partage en cours…"));
    hoteDialoguesPlanifier().appendChild(attente);
    let messageResultat = "";
    let succes = false;
    try {
      await envoyerPartagePlanningParc(parc, emails, typepartage);
      messageResultat = "Partage envoyé";
      succes = true;
    } catch (error) {
      messageResultat = normaliserMessageErreurPartage(error?.message);
    } finally {
      attente.remove();
    }
    if (succes) {
      await afficherDialogueInformationPlanifier({ titre: "Information", message: messageResultat });
    } else {
      await afficherAlerteSuperposee(messageResultat, "vert-contour");
    }
  }

  async function ouvrirDialoguePartageEmails() {
    const constructeur = await chargerConstructeurFicheParc();
    return constructeur.ouvrirDialoguePartageEmails({
      hote: hoteDialoguesPlanifier(),
      chargerObjet: chargerFragmentObjet
    });
  }

  async function envoyerPartagePlanningParc(parc, emails, typepartage) {
    if (!ENDPOINT_PARTAGE_PAGE) {
      throw new Error("Le service de partage est temporairement indisponible.");
    }

    const typeNormalise = typepartage === "fiche" ? "fiche" : "planning";
    const idparc = String(parc.idparc || parc.id || "").trim();
    const nomparc = String(parc.nom || parc.nomparc || "").trim();
    const dptmt = String(parc.dptmt || parc.departement || "").trim();

    if (!idparc || !nomparc) {
      throw new Error("Le parc à partager est incomplet.");
    }

    const reponse = await fetch(ENDPOINT_PARTAGE_PAGE, {
      method: "POST",
      credentials: "include",
      cache: "no-store",
      headers: {
        "Accept": "application/json",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        typepartage: typeNormalise,
        idparc,
        nomparc,
        dptmt,
        emails
      })
    });

    const data = await reponse.json().catch(() => null);

    if (!reponse.ok || !reponseApiOk(data)) {
      throw new Error(
        normaliserMessageErreurPartage(
          messageErreurApi(data, "Le partage n’a pas pu être envoyé pour le moment. Merci de réessayer dans quelques instants.")
        )
      );
    }

    return data;
  }

  function normaliserMessageErreurPartage(message) {
    const texte = String(message || "").trim();

    if (!texte) {
      return "Le partage n’a pas pu être envoyé pour le moment. Merci de réessayer dans quelques instants.";
    }

    if (
      texte.includes("Session membre") ||
      texte.includes("Compte membre invalide") ||
      texte.includes("session membre")
    ) {
      return "Votre session membre a expiré. Merci de vous reconnecter pour partager cette page.";
    }

    if (
      texte.includes("service de partage") ||
      texte.includes("Variables manquantes") ||
      texte.includes("configuration")
    ) {
      return "Le service de partage est temporairement indisponible.";
    }

    if (
      texte.includes("Supabase") ||
      texte.includes("Resend") ||
      texte.includes("Failed to fetch") ||
      texte.includes("NetworkError")
    ) {
      return "Le partage n’a pas pu être envoyé pour le moment. Merci de réessayer dans quelques instants.";
    }

    if (texte === "Le partage n’a pas pu être envoyé.") {
      return "Le partage n’a pas pu être envoyé pour le moment. Merci de réessayer dans quelques instants.";
    }

    return texte;
  }


  async function ouvrirCalendrierMoisParc(parc) {
    const detail = obtenirShiftDetailParcActif();
    const controleur =
      etatPage.shiftDetailParc?.controleur;

    if (
      detail &&
      detail.contenu &&
      controleur &&
      typeof controleur.afficherReservation ===
        "function"
    ) {
      await controleur.afficherReservation(parc);
      return;
    }

    if (detail && detail.contenu) {
      await afficherReservationMoisParcDansConteneur(
        detail.contenu,
        parc,
        true
      );
      return;
    }

    const slot = document.getElementById("lcdp-lightbox-slot");

    if (!slot) return;

    slot.innerHTML = "";
    await afficherReservationMoisParcDansConteneur(slot, parc, false);
  }

  async function afficherReservationMoisParcDansConteneur(slot, parc, dansShiftDetail) {
    if (!slot) return;

    slot.innerHTML = "";

    const fragment = await chargerFragmentObjet("/HTMLBASE/04-calendrier-mois.html");
    slot.appendChild(fragment);

    const calendrier = slot.querySelector("[data-lcdp-box-calendrier-mois]");
    const titre = slot.querySelector("[data-lcdp-calendrier-mois-title]");
    const meta = slot.querySelector("[data-lcdp-calendrier-mois-meta]");
    const boutonFermer = slot.querySelector("[data-lcdp-calendrier-mois-close]");
    const boutonPrecedent = slot.querySelector("[data-lcdp-calendrier-mois-prev]");
    const boutonSuivant = slot.querySelector("[data-lcdp-calendrier-mois-next]");

    if (!calendrier || !titre || !meta || !boutonFermer || !boutonPrecedent || !boutonSuivant) {
      throw new Error("Structure calendrier mois incomplète.");
    }

    if (dansShiftDetail) {
      calendrier.classList.add("lcdp-box-calendrier-mois--shift-detail");
    }

    const nomParc = String(parc.nom || parc.nomparc || "Parc").trim() || "Parc";
    const departement = String(parc.dptmt || parc.departement || "").trim();

    titre.textContent = "Planning du parc";
    meta.textContent = nomParc + (departement ? " · " + departement : "");

    const [anneeParis, moisParis] = extraireDateFranceReservation(new Date().toISOString())
      .slice(0, 7).split("-").map(Number);
    const etatCalendrier = {
      parc,
      annee: anneeParis,
      mois: moisParis,
      planning: [],
      modePlanning: "reservation"
    };

    etatPage.calendrierMoisActif = etatCalendrier;

    function fermer() {
      if (dansShiftDetail) {
        fermerShiftDetailParc();
        return;
      }

      const lightbox = document.getElementById("lcdp-lightbox-slot");
      if (lightbox) lightbox.innerHTML = "";
    }

    boutonFermer.addEventListener("click", fermer);

    if (!dansShiftDetail) {
      calendrier.addEventListener("click", (event) => {
        if (event.target === calendrier) fermer();
      });

      document.addEventListener(
        "keydown",
        (event) => {
          if (event.key === "Escape") fermer();
        },
        { once: true }
      );
    }

    boutonPrecedent.addEventListener("click", () => {
      changerMois(etatCalendrier, -1);
      afficherCalendrierMois(etatCalendrier, calendrier).catch(console.error);
    });

    boutonSuivant.addEventListener("click", () => {
      changerMois(etatCalendrier, 1);
      afficherCalendrierMois(etatCalendrier, calendrier).catch(console.error);
    });

    await afficherCalendrierMois(etatCalendrier, calendrier);
  }

  async function afficherCalendrierMois(etatCalendrier, calendrierRacine) {
    const racineCalendrier = calendrierRacine || document;
    const moisCourant = racineCalendrier.querySelector("[data-lcdp-calendrier-mois-current]");
    const message = racineCalendrier.querySelector("[data-lcdp-calendrier-mois-message]");
    const grille = racineCalendrier.querySelector("[data-lcdp-calendrier-mois-grid]");

    if (!moisCourant || !message || !grille) return;

    moisCourant.textContent = formaterMoisAnnee(etatCalendrier.annee, etatCalendrier.mois);
    grille.innerHTML = "";
    message.hidden = false;
    message.textContent = "Chargement du planning...";

    try {
      const planning = await chargerPlanningParcMois(etatCalendrier);
      etatCalendrier.planning = planning;
      message.hidden = true;
      message.textContent = "";
      remplirGrilleCalendrier(grille, etatCalendrier, planning);
    } catch (error) {
      console.error("Erreur planning parc mois :", error);
      message.hidden = false;
      message.textContent = error.message || "Impossible de charger le planning du parc.";
    }
  }

  async function chargerPlanningParcMois(etatCalendrier) {
    if (!ENDPOINT_NOUVELLE_DATE_MEMBRE) {
      throw new Error("Le service de réservation membre n’est pas configuré.");
    }

    const idparc = String(etatCalendrier.parc.idparc || etatCalendrier.parc.id || "").trim();

    if (!idparc) {
      throw new Error("Parc manquant.");
    }

    const url =
      ENDPOINT_NOUVELLE_DATE_MEMBRE +
      "/planning-parc-mois?idparc=" + encodeURIComponent(idparc) +
      "&annee=" + encodeURIComponent(etatCalendrier.annee) +
      "&mois=" + encodeURIComponent(etatCalendrier.mois);

    const reponse = await fetch(url, {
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
      return [];
    }

    if (!reponse.ok || !data || !reponseApiOk(data)) {
      throw new Error(messageErreurApi(data, "Impossible de charger le planning du parc."));
    }

    return Array.isArray(data.planning) ? data.planning : [];
  }

  function remplirGrilleCalendrier(grille, etatCalendrier, planning) {
    grille.innerHTML = "";

    const planningParDate = new Map(
      (Array.isArray(planning) ? planning : []).map((jour) => [String(jour.date || ""), jour])
    );

    const premierJour = new Date(etatCalendrier.annee, etatCalendrier.mois - 1, 1);
    const nombreJours = new Date(etatCalendrier.annee, etatCalendrier.mois, 0).getDate();
    const decalageLundi = (premierJour.getDay() + 6) % 7;

    for (let i = 0; i < decalageLundi; i += 1) {
      grille.appendChild(creerCardJourVide());
    }

    for (let jour = 1; jour <= nombreJours; jour += 1) {
      const dateIso = construireDateIso(etatCalendrier.annee, etatCalendrier.mois, jour);
      grille.appendChild(creerCardJourCalendrier(etatCalendrier, dateIso, jour, planningParDate.get(dateIso)));
    }
  }

  function creerCardJourVide() {
    const card = etatPage.templateJourMois.cloneNode(true);
    card.classList.add("lcdp-box-card-jour-in-calendrier-mois--empty");
    card.disabled = true;
    card.setAttribute("aria-hidden", "true");
    return card;
  }

  function creerCardJourCalendrier(etatCalendrier, dateIso, numeroJour, planningJour) {
    const card = etatPage.templateJourMois.cloneNode(true);
    const numero = card.querySelector("[data-lcdp-card-jour-mois-number]");
    const modeLecture = etatCalendrier.modePlanning === "lecture";
    const ouvert = Boolean(planningJour && planningJour.ouvert);
    const estPasse = dateIso < dateAujourdhuiIso();
    const estAujourdhui = dateIso === dateAujourdhuiIso();

    card.dataset.date = dateIso;
    card.dataset.idparc = String(
      etatCalendrier.parc.idparc ||
      etatCalendrier.parc.id ||
      ""
    );
    card.setAttribute(
      "aria-label",
      construireLibelleJour(dateIso, ouvert)
    );

    if (numero) {
      numero.textContent = String(numeroJour);
    }

    if (modeLecture) {
      card.classList.add(
        "lcdp-box-card-jour-in-calendrier-mois--planning-lecture"
      );
    } else {
      card.classList.add(
        "lcdp-box-card-jour-in-calendrier-mois--reservation-trois-plages"
      );
    }

    if (estAujourdhui) {
      card.classList.add("lcdp-box-card-jour-in-calendrier-mois--today");
    }

    // La couverture VISUELLE inclut les abonnements non résiliés, payés ou non.
    // Elle est distincte des droits de réserver, qui exigent toujours « paye ».
    // Un parc fermé et une date passée ne reçoivent jamais le fond vert.
    if (modeLecture && !estPasse && ouvert &&
        jourCouvertParAbonnementCalendrierPlanifier(dateIso)) {
      card.classList.add("lcdp-planifier-jour--abonnement-couvert");
    }

    if (window.LCDP_ABOREZA?.actif() && !window.LCDP_ABOREZA.datePossible(dateIso)) {
      card.disabled = true;
      card.classList.add("lcdp-box-card-jour-in-calendrier-mois--hors-abonnement");
    }
    if (estPasse) {
      card.classList.add("lcdp-box-card-jour-in-calendrier-mois--past");
      card.disabled = true;
    }

    if (!ouvert) {
      card.classList.add("lcdp-box-card-jour-in-calendrier-mois--closed");
      // En lecture, une journée future reste consultable même si le parc est fermé.
      // Pendant la préparation d'un abonnement, seules les journées ouvertes
      // permettent de sélectionner un créneau provisoire.
      if (estPasse || preparationAbonnementPlanifier) card.disabled = true;
    }

    if (modeLecture && !card.disabled) {
      card.setAttribute("data-lcdp-tooltip", "Afficher le détail horaire de la journée");
      card.removeAttribute("aria-disabled");
    }

    remplirPlagesJour(
      card,
      planningJour,
      modeLecture ? "lecture" : "reservation"
    );

    // Aucun slot sur un jour passé ou sur une journée entièrement fermée.
    // L'attribut hidden est également protégé en CSS contre les anciennes règles.
    if (modeLecture && (estPasse || !ouvert)) {
      card.querySelectorAll("[data-lcdp-card-jour-mois-slot]").forEach((slot) => {
        slot.hidden = true;
      });
    }

    if (modeLecture) {
      // D'abord les réservations existantes, puis les accès provisoires ABO-RÉZA.
      // Le rendu des réservations existantes efface les classes de repérage :
      // inverser cet ordre faisait disparaître l'accès pourtant retenu au panier.
      afficherReservationsSurPlagesPlanifier(card, dateIso);
      if (window.LCDP_ABOREZA?.actif() && !estPasse) {
        window.LCDP_ABOREZA.marquerAccesProvisoires(card, dateIso);
      }
    }
    return card;
  }

  // Champ dédié fourni par RÉZABO : couverture calendrier, pas droit de réserver.
  // Repli sur les abonnements payés tant que le Worker n'est pas mis à jour.
  function sourceAbonnementsCalendrierPlanifier() {
    const droits = etatPage.droitsPlanningParcActifs;
    return Array.isArray(droits?.abonnementsCalendrier)
      ? droits.abonnementsCalendrier
      : etatPage.abonnementsMembreCalendrier;
  }

  // Le panier ABO-RÉZA est une souscription en cours, jamais un droit acquis.
  // Les dates du panier serveur restent la référence, même pour une formule 1J.
  function souscriptionSurPeriodePlanifier(debut, fin) {
    const panier = window.LCDP_ABOREZA?.panier?.();
    if (!window.LCDP_ABOREZA?.actif?.() || !panier?.idpanier) return false;
    const iso = /^\d{4}-\d{2}-\d{2}$/;
    const debutAbo = String(panier.dateDebut || "");
    const finAbo = String(panier.dateFin || "");
    return iso.test(debutAbo) && iso.test(finAbo) &&
      debutAbo <= finAbo && debutAbo <= fin && finAbo >= debut;
  }

  function jourCouvertParAbonnementCalendrierPlanifier(dateIso) {
    return abonnementsSurPeriodePlanifier(
      sourceAbonnementsCalendrierPlanifier() ?? etatPage.droitsPlanningParcActifs?.abonnements, dateIso, dateIso
    ).length > 0;
  }

  function abonnementsSurPeriodePlanifier(abonnements, debut, fin) {
    return (Array.isArray(abonnements) ? abonnements : []).filter(abo => {
      const debutAbo = String(abo?.debut || "").slice(0, 10);
      const finAbo = String(abo?.fin || "").slice(0, 10);
      return String(abo?.statutabo || "").trim().toLowerCase() !== "cancd" &&
        /^\d{4}-\d{2}-\d{2}$/.test(debutAbo) && /^\d{4}-\d{2}-\d{2}$/.test(finAbo) &&
        debutAbo <= finAbo && debutAbo <= fin && finAbo >= debut;
    });
  }

  function jourCouvertParAbonnementPayePlanifier(dateIso, droits = etatPage.droitsPlanningParcActifs) {
    const abonnements = droits?.abonnements;
    return Array.isArray(abonnements) && abonnements.some(abo =>
      String(abo?.statutabo || "").toLowerCase() === "paye" &&
      String(abo?.debut || "").slice(0, 10) <= dateIso &&
      String(abo?.fin || "").slice(0, 10) >= dateIso
    );
  }

  function marquerAccesPersonnelPlanifier(card, planningJour) {
    const idparc = String(card.dataset.idparc || "");
    const dateIso = String(card.dataset.date || "");
    for (const nomPlage of CLES_PLAGES_AFFICHAGE) {
      const slot = card.querySelector(
        '[data-lcdp-card-jour-mois-slot="' + nomPlage + '"]'
      );
      const plage = planningJour?.plages?.[nomPlage];
      if (!slot || !plage?.ouverte || slot.hidden) continue;
      // Même priorité que la vue journalière : accès du membre sur la date
      // et la plage, y compris lorsqu'il a réservé dans un autre parc.
      const reservation = trouverReservationActiveDatePlage(dateIso, nomPlage);
      const flux = (Array.isArray(plage.planningMembre) ? plage.planningMembre : [])
        .filter(item => String(item?.idparc || "") === idparc &&
          String(item?.statut || "").toLowerCase() !== "cancd");
      if (!reservation && !flux.length) continue;
      const reserve = reservation
        ? reservation.invitation !== true
        : flux.some(item => item.invitation !== true);
      slot.classList.add(reserve
        ? "lcdp-planifier-plage--acces-personnel"
        : "lcdp-planifier-plage--invitation-recue");
      slot.setAttribute("data-lcdp-tooltip", (slot.getAttribute("data-lcdp-tooltip") || "") + (reserve ? " · Accès planifié" : " · Invitation reçue"));
    }
  }

  function remplirPlagesJour(card, planningJour, mode) {
    const clesActives = mode === "lecture"
      ? CLES_PLAGES_AFFICHAGE
      : CLES_PLAGES_RESERVATION_ACTUELLES;

    CLES_PLAGES_AFFICHAGE.forEach((nomPlage) => {
      const slot = card.querySelector(
        '[data-lcdp-card-jour-mois-slot="' + nomPlage + '"]'
      );

      if (!slot) return;

      slot.hidden = !clesActives.includes(nomPlage);
      slot.className = "lcdp-box-card-jour-in-calendrier-mois__slot";
      delete slot.dataset.autorisation;
      slot.removeAttribute("style");
      slot.removeAttribute("data-lcdp-tooltip");

      if (slot.hidden) {
        return;
      }

      const plage = planningJour?.plages?.[nomPlage] || null;

      if (mode === "lecture") {
        appliquerRenduPlageLecture(slot, nomPlage, plage);
        return;
      }

      if (plage?.ouverte === true) {
        const autorisation = determinerAutorisationPlage(plage);
        slot.classList.add("lcdp-planifier-plage--" + autorisation);
        slot.dataset.autorisation = autorisation;
        appliquerVisibiliteCategorie(slot, autorisation);
      } else {
        slot.classList.add("lcdp-box-card-jour-in-calendrier-mois__slot--gris-clair");
      }
    });
  }

  async function chargerPlanningParcJourLecture(
    etatPlanning,
    dateIso
  ) {
    if (!ENDPOINT_PLANNING_PARC) {
      throw new Error("Le service planning parc n’est pas configuré.");
    }

    const idparc = String(
      etatPlanning.parc.idparc ||
      etatPlanning.parc.id ||
      ""
    ).trim();

    if (!idparc || !dateIso) {
      throw new Error("Parc ou date manquant.");
    }

    const url =
      ENDPOINT_PLANNING_PARC +
      "/planning-parc-jour?idparc=" +
      encodeURIComponent(idparc) +
      "&date=" +
      encodeURIComponent(dateIso) +
      "&contexte=membre";
    const reponse = await fetch(url, {
      method: "GET",
      credentials: "include",
      cache: "no-store",
      headers: {
        "Accept": "application/json"
      }
    });
    const data = await reponse.json().catch(() => null);

    if (reponse.status === 401) {
      throw new Error(
        "Cette page est réservée aux membres invités ou abonnés."
      );
    }

    if (!reponse.ok || !data || !reponseApiOk(data)) {
      throw new Error(
        messageErreurApi(
          data,
          "Impossible de charger le détail de cette journée."
        )
      );
    }

    return data.jour || {
      date: dateIso,
      ouvert: false,
      segments: []
    };
  }

  async function verifierHorairesReservation(onAffiche) {
    if (typeof window.LCDP_ABOREZA?.lireOuvertureCommande !== "function") {
      throw new Error("Le contrôle des horaires de commande est indisponible.");
    }
    const ouverture = await window.LCDP_ABOREZA.lireOuvertureCommande();
    if (ouverture.ouverte === true) return true;
    await afficherDialogueInformationPlanifier({
      titre:"Information",
      message:ouverture.message || "Les commandes sont enregistrées entre 8 h et 22 h, heure de Paris.",
      libelleAction:"Fermer", onAffiche
    });
    return false;
  }

  // Contrôles communs au clic sur une journée, avant la vue des horaires.
  async function verifierEntreeJourReservation({parc, dateIso, onAffiche}) {
    if (await verifierComptePourCommande(onAffiche) !== "autorise") return false;
    const droits = await chargerDroitsPlanningParcMembre(parc);
    etatPage.droitsPlanningParcActifs = droits;
    const motif = motifRefusDatePlanningVisuel(dateIso, droits);
    if (motif) {
      await afficherDialogueInformationPlanifier({titre:"Information", message:motif, onAffiche});
      return false;
    }
    if (!await verifierHorairesReservation(onAffiche)) return false;
    if (!window.LCDP_ABOREZA?.actif() &&
        (statutDaPourPlanning(droits) !== "oui" || !jourCouvertParAbonnementPayePlanifier(dateIso, droits))) {
      await afficherDialogueAbonnementPlanning("jour", droits, {parc,dateIso,onAffiche});
      return false;
    }
    return true;
  }

  async function ouvrirCalendrierJourDepuisCard(cardJour,onAffiche) {
    const dateIso = String(cardJour.dataset.date || "").trim();
    const etatCalendrier = etatPage.calendrierMoisActif;

    if (!dateIso || !etatCalendrier || !etatCalendrier.parc) {
      await afficherAlerte("Date ou parc manquant.",{onAffiche});
      return;
    }

    const planningJour = (etatCalendrier.planning || [])
      .find((jour) => String(jour.date || "") === dateIso);

    if (!planningJour) {
      await afficherAlerte("Planning indisponible pour cette date.",{onAffiche});
      return;
    }

    await ouvrirCalendrierJourParc({
      parc: etatCalendrier.parc,
      dateIso,
      planningJour,
      onAffiche
    });
  }

  // Retour à la grille mensuelle sans la démonter : parc, mois et sélections sont préservés.
  // Le slot est permanent dans le wrapper ; seul son contenu est vidé.
  function fermerVueChoixPlagePlanifier({versCalendrier = false} = {}) {
    libererCadreRezabo?.();
    libererCadreRezabo = null;
    const slot = document.getElementById("lcdp-planifier-jour-overlay-slot");
    const retourExpress=Boolean(resultatsExpressActifs&&slot&&!slot.hidden&&!window.LCDP_ABOREZA?.actif());
    if (slot) {
      slot.replaceChildren();
      slot.hidden = true;
      // Le slot est réutilisé : ne pas conserver l'état visuel d'un ancien ABO-RÉZA.
      slot.classList.remove("lcdp-aboreza-choix-jour");
    }
    document.body.classList.remove("lcdp-planifier-vue-jour-active");
    if (window.LCDP_ABOREZA?.actif()) window.LCDP_ABOREZA.actualiserBandeau?.();
    if (versCalendrier) { jourDirectPlanningVisuel = false; alignerHautPlanning(); return; }
    if(retourExpress)retournerResultatsExpress();
    else if (jourDirectPlanningVisuel && !window.LCDP_ABOREZA?.actif() &&
        !preparationAbonnementPlanifier) restaurerListePlanningVisuel();
  }

  async function ouvrirCalendrierJourParc(contexte) {
    // Une journée consultable n'est pas encore une commande.
    const motifConsultation = motifRefusDatePlanningVisuel(contexte.dateIso, etatPage.droitsPlanningParcActifs);
    if (motifConsultation) {
      await afficherDialogueInformationPlanifier({titre:"Information",message:motifConsultation,onAffiche:contexte.onAffiche});
      return;
    }
    // Troisième vue du même wrapper ; le calendrier mensuel demeure monté et inchangé.
    const slot = document.getElementById("lcdp-planifier-jour-overlay-slot");
    if (!slot || !slot.closest(".lcdp-planifier-wrapper")) {
      throw new Error("Vue Choix des plages du wrapper PLANIFIER introuvable.");
    }
    // Construire l'écran complet avant de le révéler : aucune modale intermédiaire.
    const fragment = await chargerFragmentObjet("/HTMLBASE/04-calendrier-jour.html");
    slot.replaceChildren(fragment);

    const calendrier = slot.querySelector("[data-lcdp-box-calendrier-jour]");
    const titre = slot.querySelector("[data-lcdp-calendrier-jour-title]");
    const meta = slot.querySelector("[data-lcdp-calendrier-jour-meta]");
    const message = slot.querySelector("[data-lcdp-calendrier-jour-message]");
    const grille = slot.querySelector("[data-lcdp-calendrier-jour-grid]");
    const boutonFermer = slot.querySelector("[data-lcdp-calendrier-jour-close]");

    if (!calendrier || !titre || !meta || !message || !grille || !boutonFermer) {
      throw new Error("Structure calendrier jour incomplète.");
    }

    const modeAboReza = window.LCDP_ABOREZA?.actif() === true;
    // Le gabarit journalier porte directement la Liste Card et conserve le
    // hook de grille pour les contrôleurs historiques.
    const listeHoraires = grille.closest("[data-lcdp-box-liste-card]");
    if (!listeHoraires) throw new Error("Liste Card des horaires indisponible.");
    if (retourListePlanningVisuel && !modeAboReza) {
      grille.classList.remove("lcdp-box-calendrier-jour__grid");
    }
    if (!modeAboReza) {
      calendrier.setAttribute("role", "region");
      calendrier.removeAttribute("aria-modal");
      calendrier.setAttribute("aria-label", "Choix des horaires du parc");
    }
    // Réutiliser la structure exacte de l'en-tête mensuel et ses filtres.
    const enteteMois = document.querySelector(
      "#lcdp-planifier-calendrier-slot .lcdp-planifier-entete-filtres"
    );
    if (!enteteMois) throw new Error("Filtres PLANIFIER indisponibles.");
    const enteteJour = enteteMois.cloneNode(true);
    // Réutiliser la ligne de parc affichée sur la photo mensuelle.
    const ligneParcMois = document.querySelector("#lcdp-planifier-calendrier-slot .lcdp-planifier-entete-photo .lcdp-planifier-ligne-parc");
    if (ligneParcMois) enteteJour.append(ligneParcMois.cloneNode(true));
    enteteJour.classList.add("lcdp-planifier-entete-jour");
    enteteJour.querySelectorAll("[id]").forEach(element => element.removeAttribute("id"));
    // Le titre et le statut appartiennent à la vue journalère elle-même.
    const statutJour = document.createElement("p");
    const statutOriginal = document.getElementById("mention-statut-membre");
    statutJour.className = (statutOriginal?.className || "lcdp-mention-connexion") + " lcdp-planifier-jour-statut";
    statutJour.textContent = modeAboReza ? "ABONNEMENT" : statutOriginal?.textContent || "";
    const titrePageJour = document.createElement("div");
    titre.className = "lcdp-boxtext__title lcdp-boxtext__title--center lcdp-planifier-titre-page";
    titre.textContent = "PLANIFIER";
    const headerJour = calendrier.querySelector(".lcdp-box-calendrier-jour__header");
    // La vue jour porte uniquement sur les accès au parc : le filtre COACH
    // ne doit pas être dupliqué, même s'il était masqué dans la vue mensuelle.
    enteteJour.querySelector("[data-lcdp-filtres-coach]")?.remove();
    enteteJour.querySelector("[data-lcdp-information-coach]")?.remove();
    const titreFiltreJour = enteteJour.querySelector(".lcdp-planifier-legende-autorisations .lcdp-box-legende__titre");
    actualiserTitreFiltresPlanifier(titreFiltreJour);
    const filtresInvitesJour = enteteJour.querySelector(".lcdp-planifier-legende-autorisations .lcdp-box-legende__ligne");
    if (filtresInvitesJour) {
      filtresInvitesJour.hidden = false;
    }
    const contenuFiltreJour = enteteJour.querySelector(".lcdp-planifier-legende-autorisations .lcdp-box-legende__contenu");
    // Réinitialiser le véritable objet repliable cloné : le bouton et son
    // panneau reprennent les états, l'accessibilité et le comportement communs.
    const filtreJour = enteteJour.querySelector(".lcdp-planifier-legende-autorisations");
    if (filtreJour && contenuFiltreJour && titreFiltreJour && filtresInvitesJour) {
      relierLabelFiltresPlanifier(titreFiltreJour, window.LCDP_rendreZoneRepliable(contenuFiltreJour, titreFiltreJour, {deployee:false, libelle:"les filtres"}));
    }
    const ligneParcJour = enteteJour.querySelector(".lcdp-planifier-ligne-parc");
    if (!ligneParcJour || !filtreJour) throw new Error("En-tête parc indisponible.");
    // Le changement de parc reste une commande du planning mensuel.
    ligneParcJour.querySelector(".lcdp-planifier-filtre--parc")?.remove();
    const badgeJour = ligneParcJour.querySelector(".lcdp-planifier-parc-en-tete");
    if (badgeJour) {
      badgeJour.textContent = libelleCardParcLight(contexte.parc);
      badgeJour.classList.remove("lcdp-ui-badge", "lcdp-ui-badge--context", "lcdp-ui-badge--neutral", "lcdp-ui-badge--green");
    }
    const emplacement = document.createElement("div");
    emplacement.dataset.lcdpJourSuivi = "";
    enteteJour.replaceChildren(filtreJour, emplacement);
    titrePageJour.className = "lcdp-planifier-entete-photo";
    composerEntetePhotoPlanning(titrePageJour, titre, statutJour, ligneParcJour, boutonFermer)(contexte.parc);
    headerJour.prepend(titrePageJour);
    const boutonCoachJour = enteteJour.querySelector(".lcdp-planifier-filtre--coach");
    if (boutonCoachJour) {
      boutonCoachJour.setAttribute("aria-pressed", "false");
      boutonCoachJour.addEventListener("click", () => ouvrirModeCoachPlanifier().catch(console.error));
    }
    const boutonAccesJour = enteteJour.querySelector(".lcdp-planifier-filtre--mes-acces");
    if (boutonAccesJour) {
      boutonAccesJour.addEventListener("click", revenirModeAccesPlanifier);
    }

    // Les copies des coches pilotent les contrôles originaux : un seul état
    // de filtre partagé entre la vue mensuelle et la vue des horaires.
    const actualiserFiltreHoraires = () => {
      grille.querySelectorAll("[data-lcdp-planifier-autorisation-jour]").forEach(card => {
        const autorisation = card.dataset.lcdpPlanifierAutorisationJour;
        // Les accès déjà pris et les plages closes restent visibles quel que soit le filtre.
        card.hidden = !card.dataset.indisponible &&
          autorisation !== "duo" && !filtresAccesPlanifier.has(autorisation);
      });
    };
    enteteJour.querySelectorAll(".lcdp-planifier-filtre-categorie__input").forEach(copie => {
      const original = [...enteteMois.querySelectorAll(".lcdp-planifier-filtre-categorie__input")]
        .find(element => element.value === copie.value);
      if (!original) return;
      copie.checked = original.checked;
      copie.disabled = original.disabled;
      copie.addEventListener("change", () => {
        if (copie.value === "duo") {
          copie.checked = true;
          return;
        }
        original.checked = copie.checked;
        original.dispatchEvent(new Event("change", { bubbles: true }));
        actualiserFiltreHoraires();
      });
    });
    const header = calendrier.querySelector(".lcdp-box-calendrier-jour__header");
    titrePageJour.after(enteteJour);
    meta.replaceChildren();
    // La date reprend directement le libellé de navigation du mois.
    enteteJour.after(meta);
    // Même navigation que la grille mensuelle, sans nouvel objet calendrier.
    {
      const modeleNavigation = document.querySelector("#lcdp-planifier-calendrier-slot .lcdp-planifier-navigation-carrousel .lcdp-box-carousel__navigation");
      if (!modeleNavigation) throw new Error("Navigation calendrier indisponible.");
      const navigation = modeleNavigation.cloneNode(true);
      const precedent = navigation.querySelector("[data-lcdp-calendrier-mois-prev]");
      const suivant = navigation.querySelector("[data-lcdp-calendrier-mois-next]");
      const libelle = navigation.querySelector("[data-lcdp-calendrier-mois-current]");
      if (!precedent || !suivant || !libelle) throw new Error("Commandes de navigation indisponibles.");
      precedent.removeAttribute("data-lcdp-calendrier-mois-prev");
      suivant.removeAttribute("data-lcdp-calendrier-mois-next");
      precedent.setAttribute("aria-label", "Jour précédent");
      suivant.setAttribute("aria-label", "Jour suivant");
      const date = libelle;
      date.removeAttribute("data-lcdp-calendrier-mois-current");
      date.setAttribute("data-lcdp-calendrier-jour-current", "");
      const mentionAbonnementJour = document.createElement("p");
      mentionAbonnementJour.className = "lcdp-planifier-mention-abonnement-jour";
      mentionAbonnementJour.setAttribute("role", "status");
      const actualiserDate = dateIso => {
        const texte = formaterDateFr(dateIso);
        const libelleDate = texte.charAt(0).toLocaleUpperCase("fr-FR") + texte.slice(1);
        date.textContent = libelleDate;
        date.setAttribute("aria-label", libelleDate);
        const couvert = jourCouvertParAbonnementCalendrierPlanifier(dateIso);
        const enSouscription = souscriptionSurPeriodePlanifier(dateIso, dateIso);
        mentionAbonnementJour.classList.toggle("lcdp-planifier-mention-abonnement-jour--couvert", couvert && !enSouscription);
        mentionAbonnementJour.textContent = enSouscription
          ? "Abonnement en cours de souscription ce jour"
          : couvert
          ? "Abonnement ce jour"
          : Array.isArray(sourceAbonnementsCalendrierPlanifier())
            ? "Pas d’abonnement ce jour"
            : "Information d’abonnement indisponible.";
      };
      actualiserDate(contexte.dateIso);
      date.setAttribute("aria-live", "polite");
      meta.hidden = true;
      meta.after(navigation);
      habillerNavigationPlanning(navigation);
      associerMentionAbonnementDate(date, mentionAbonnementJour);
      let changementEnCours = false;
      const motifJour = cible => {
        const droits = etatPage.droitsPlanningParcActifs;
        const motif = motifRefusDatePlanningVisuel(cible, droits);
        if (motif && modeAboReza && window.LCDP_ABOREZA?.panier?.()?.formule === "1J") {
          return "Vous ne pouvez pas planifier d’accès à une autre date sur cet abonnement d’une journée.";
        }
        return motif;
      };
      const actualiserFleches = () => {
        for (const [bouton, delta] of [[precedent,-1],[suivant,1]]) {
          bouton.disabled = changementEnCours;
          bouton.setAttribute("aria-disabled", String(changementEnCours || Boolean(motifJour(dateDecaleePlanningVisuel(contexte.dateIso, delta)))));
        }
      };
      const changerJour = async delta => {
        if (changementEnCours) return;
        const cible = dateDecaleePlanningVisuel(contexte.dateIso, delta);
        const droits = etatPage.droitsPlanningParcActifs;
        const motif = motifJour(cible);
        if (motif) {
          await afficherDialogueInformationPlanifier({titre:"Information",message:motif});
          return;
        }
        changementEnCours = true;
        actualiserFleches();
        try {
          // La navigation journalière reste en lecture, dans l'horizon autorisé.
          const planning = await chargerPlanningParcMoisLecture({
            parc: contexte.parc, annee: Number(cible.slice(0, 4)), mois: Number(cible.slice(5, 7))
          });
          if (!calendrier.isConnected || slot.hidden) return;
          const planningJour = planning.find(jour => String(jour.date || "") === cible);
          if (!planningJour) throw new Error("Planning indisponible pour cette date.");
          contexte = { ...contexte, dateIso: cible, planningJour };
          actualiserDate(cible);
          remplirGrilleHoraires(grille, message, contexte);
          actualiserFiltreHoraires();
        } catch (erreur) {
          if (calendrier.isConnected) await afficherAlerteSuperposee(erreur.message || "Impossible d’afficher cette journée.");
        } finally {
          changementEnCours = false;
          actualiserFleches();
        }
      };
      precedent.addEventListener("click", () => void changerJour(-1));
      suivant.addEventListener("click", () => void changerJour(1));
      actualiserFleches();
    }
    if (modeAboReza) {
      // Conserver l'adoption ABO-RÉZA et sa validation métier existantes.
      if (window.LCDP_ABOREZA_UI?.adopterChoixHoraire?.(calendrier)) {
        calendrier.classList.add("lcdp-aboreza-choix-horaire");
      }
    }
    const fermer = () => {
      fermerVueChoixPlagePlanifier({versCalendrier: true});
    };
    boutonFermer.addEventListener('click', fermer);
    calendrier.addEventListener('click', event => {
      if (!modeAboReza && event.target === calendrier) fermer();
    });
    const fermerEchap = event => {
      if (event.key !== 'Escape') return;
      calendrier.removeEventListener('keydown', fermerEchap);
      fermer();
    };
    // Écouteur limité à cette vue : aucune fermeture parasite d'une étape suivante.
    calendrier.addEventListener('keydown', fermerEchap);
    remplirGrilleHoraires(grille, message, contexte);
    actualiserFiltreHoraires();
    // Même légende d'états que sous le calendrier du parc, sans nouvelle
    // nomenclature : les filtres par invités restent au-dessus des horaires.
    const legendeCalendrier = document.querySelector(
      "#lcdp-planifier-calendrier-slot .lcdp-planifier-legende-planning"
    );
    if (legendeCalendrier) {
      const legendeHoraires = legendeCalendrier.cloneNode(true);
      legendeHoraires.classList.add("lcdp-planifier-legende-horaires");
      // Un parc est nécessairement sélectionné dans cette troisième vue.
      legendeHoraires.querySelectorAll(".lcdp-box-legende__item").forEach(item => {
        if (item.querySelector(".lcdp-planifier-jour--abonnement-couvert, .lcdp-box-legende__carre--planification-en-cours")) item.remove();
        if (item.querySelector(".lcdp-box-legende__carre--acces-clos")) item.hidden = false;
      });
      listeHoraires.after(legendeHoraires);
    }
    if (!libererCadreRezabo) libererCadreRezabo = window.LCDP_verrouTunnel.activer(document.querySelector(".lcdp-planifier-wrapper"));
    slot.hidden = false;
    document.body.classList.add("lcdp-planifier-vue-jour-active");
    if (jourDirectPlanningVisuel) masquerListePlanningVisuel();
    if (modeAboReza) window.LCDP_ABOREZA.actualiserBandeau?.();
    // Revenir au haut de la nouvelle vue, sans faire défiler le calendrier conservé.
    alignerHautPlanning();
    const titreFocus=slot.querySelector('h1,h2,h3')||slot;titreFocus.tabIndex=-1;titreFocus.focus({preventScroll:true});
  }

  function remplirGrilleHoraires(grille, message, contexte) {
    grille.replaceChildren();
    const plages = construirePlagesJour(contexte.planningJour);
    for (const plage of plages) {
      const flux = Array.isArray(contexte.planningJour?.plages?.[plage.nom]?.planningMembre)
        ? contexte.planningJour.plages[plage.nom].planningMembre : [];
      // Priorité à l'accès personnel quel que soit le parc du flux consulté.
      const reservation = trouverReservationActiveDatePlage(contexte.dateIso, plage.nom) ||
        flux.find(r => r?.statut !== "cancd");
      grille.appendChild(creerCardHeure(contexte, plage.debut, plage, reservation));
    }
    message.hidden = plages.length > 0;
    message.textContent = plages.length ? "" : "Le planning de cette journée est indisponible.";
  }

  function construirePlagesJour(planningJour) {
    const horaires = [
      ["plage1","06:00","10:00"], ["plage2","10:00","13:00"],
      ["plage3","13:00","17:00"], ["plage4","17:00","21:00"],
      ["plage5","21:00","02:00"]
    ];
    return horaires.map(([nom,debut,fin]) => {
      const data = planningJour?.plages?.[nom];
      return {nom,debut,fin,ouverte:data?.ouverte === true,
        autorisation:determinerAutorisationPlage(data),data};
    });
  }

  function nomParcReservationPlanifier(reservation) {
    if (!reservation) return "";
    const parc = reservation.parc || {};
    const id = String(parc.idparc || parc.id || reservation.idparc || "").trim();
    const connu = id ? trouverParcParId(id) : null;
    const nom = String(parc.nom || parc.nomparc || reservation.nomparc ||
      connu?.nom || connu?.nomparc || "").trim();
    const departement = String(parc.dptmt || parc.departement || reservation.dptmt ||
      reservation.departement || connu?.dptmt || connu?.departement || "").trim();
    if (!nom) return "";
    return nomParcAvecDepartementPlanifier({nom, dptmt: departement});
  }

  // L'état d'attente est posé synchroniquement au clic. Deux frames donnent
  // au navigateur l'occasion de le peindre avant tout traitement, même en cache.
  function attendreRenduAttenteLocale() {
    if (document.visibilityState === "hidden") return Promise.resolve();
    return new Promise(resolve => {
      let termine = false;
      let secours;
      const finir = () => {
        if (termine) return;
        termine = true;
        window.clearTimeout(secours);
        resolve();
      };
      secours = window.setTimeout(finir, 100);
      window.requestAnimationFrame(() => window.requestAnimationFrame(finir));
    });
  }

  function commencerAttenteHoraire(card) {
    const busy = card.getAttribute("aria-busy"), label = card.getAttribute("aria-label");
    card.setAttribute("data-lcdp-attente-locale", "");
    card.setAttribute("aria-busy", "true");
    card.setAttribute("aria-label", "Vérification de cet horaire");
    let termine = false;
    return () => {
      if (termine) return;
      termine = true;
      card.removeAttribute("data-lcdp-attente-locale");
      for (const [nom,valeur] of [["aria-busy",busy],["aria-label",label]]) {
        if (valeur === null) card.removeAttribute(nom);
        else card.setAttribute(nom,valeur);
      }
    };
  }
  function creerCardHeure(contexte, heure, plage, reservationPlage) {
    const card = etatPage.templateHeureJour.cloneNode(true);
    const label = card.querySelector("[data-lcdp-card-heure-jour-label]");
    const debut = construireDateBookd(contexte.dateIso, heure);
    const heurePassee = !debut || Date.parse(debut) <= Date.now();
    const autorisation = plage.autorisation;
    const idparc = String(contexte.parc.idparc || contexte.parc.id || "");
    card.classList.add("lcdp-planifier-choix-plage");
    card.removeAttribute("data-action");
    card.dataset.idparc = idparc;
    card.dataset.date = contexte.dateIso;
    card.dataset.heure = heure;
    card.dataset.plagebookd = plage.nom;
    card.dataset.lcdpPlanifierAutorisationJour = autorisation;
    const periode = formaterHeureAffichee(heure) + " – " + formaterHeureAffichee(plage.fin);
    if (label) label.textContent = periode;

    // Identité visuelle du mois : couleurs des autorisations et liseré neutre.
    if (!plage.ouverte) {
      card.classList.add("lcdp-planifier-heure--fermee");
      card.dataset.indisponible = "fermee";
    } else {
      card.classList.add("lcdp-planifier-heure--" + autorisation);
    }
    const accesProvisoire = window.LCDP_ABOREZA?.actif() &&
      window.LCDP_ABOREZA.accesDejaChoisi(contexte.dateIso, plage.nom);
    if (accesProvisoire) {
      card.dataset.indisponible = "deja-reserve";
      card.classList.add("lcdp-planifier-heure--reservation");
    } else if (reservationPlage && reservationPlage.statut !== "cancd") {
      const estInvitation = reservationPlage.invitation === true;
      card.dataset.indisponible = estInvitation ? "invitation" : "deja-reserve";
      card.classList.add(estInvitation ? "lcdp-planifier-heure--invitation" : "lcdp-planifier-heure--reservation");
    } else if (heurePassee) {
      card.dataset.indisponible = "passee";
    } else if (plage.ouverte) {
      const largeurJauge = normaliserLargeurJauge(plage.data?.jauge);
      if (largeurJauge > 0) card.classList.add("lcdp-planifier-jauge--" + largeurJauge);
      // Une plage complète reste distincte d'une plage fermée.
      if (largeurJauge === 100) card.dataset.indisponible = "complete";
    }
    // Libellé secondaire de chaque créneau, distinct de l'horaire principal.
    const sousLibellesAutorisation = {
      duo: "DUO SEUL",
      famille: "DUO + FAMILLE",
      coach: "DUO + COACH",
      "famille-coach": "TOUS"
    };
    const sousLibelle = card.dataset.indisponible === "deja-reserve"
      ? "Accès déjà planifié dans un parc"
      : card.dataset.indisponible === "invitation"
        ? "Invitation déjà planifiée dans un parc"
        : card.dataset.indisponible === "complete"
          ? "Plage complète"
          : card.dataset.indisponible === "fermee" || card.dataset.indisponible === "passee"
            ? "Accès clos"
            : sousLibellesAutorisation[autorisation] || "DUO SEUL";
    const detail = document.createElement("span");
    detail.className = "lcdp-planifier-choix-plage__detail";
    detail.textContent = card.dataset.indisponible ? sousLibelle : "Autorisé";
    if (!card.dataset.indisponible) {
      ajouterPictosAutorisationsPlanifier(detail, autorisation);
    }
    card.appendChild(detail);
    card.setAttribute("aria-label", "Plage " + periode + " : " + sousLibelle);
    card.addEventListener("click", async () => {
      if (clicHoraireEnCours || choixPlanningEnCours || card.getAttribute("aria-busy") === "true") return;
      clicHoraireEnCours = true;
      const terminer = commencerAttenteHoraire(card);
      try {
        await attendreRenduAttenteLocale();
        if (card.dataset.indisponible) {
          const motifs = {
            invitation: (() => {
              const parcInvitation = nomParcReservationPlanifier(reservationPlage);
              const horaire = "entre " + formaterHeureAffichee(heure) +
                " et " + formaterHeureAffichee(plage.fin);
              return "Vous avez déjà reçu une invitation " + horaire +
                (parcInvitation ? " pour le parc de " + parcInvitation : " sur cette plage") + ".";
            })(),
            "deja-reserve": libelleAccesDejaPlanifie(reservationPlage),
            fermee:"Accès au parc clos",
            complete:"Cette plage est complète.",
            passee:"Cette plage a déjà commencé."
          };
          if (card.dataset.indisponible === 'deja-reserve' ||
              card.dataset.indisponible === 'invitation') {
            await afficherDialogueAccesDejaPlanifie(
              card.dataset.indisponible === 'invitation'
                ? { ...reservationPlage, invitation: true }
                : reservationPlage, terminer
            );
          } else {
            await afficherDialogueInformationPlanifier({
              titre: card.dataset.indisponible === 'fermee' ? "Accès au parc clos" : "Plage indisponible",
              message: motifs[card.dataset.indisponible],
              fermetureLibre: card.dataset.indisponible !== 'fermee', onAffiche: terminer
            });
          }
          return;
        }
        await traiterChoixReservationDepuisFicheParc({
          parc:contexte.parc,dateIso:contexte.dateIso,
          heure:plage.debut,heureFin:plage.fin,plagebookd:plage.nom,autorisation:plage.autorisation,source:"calendrier-jour",onAffiche:terminer
        });
      } catch (error) {
        await afficherAlerteSuperposee(error.message || "Impossible de sélectionner cette plage.", "orange", {onAffiche:terminer});
      } finally {
        terminer();
        clicHoraireEnCours = false;
      }
    });
    return card;
  }

  function afficherReservationsSurPlagesPlanifier(card, dateIso) {
    // Aucun accès historique dans le calendrier PLANIFIER : celui-ci présente
    // uniquement les accès encore à venir, tous parcs confondus.
    if (!dateIso || dateIso < dateAujourdhuiIso()) return;
    // Les accès du membre sont indépendants du parc consulté.
    // Le numéro plagebookd correspond directement à la position du trait.
    const reservations = (Array.isArray(etatPage.reservationsMembre) ? etatPage.reservationsMembre : [])
      .filter(reservation =>
        reservation && String(reservation.statut || "").toLowerCase() !== "cancd" &&
        extraireDateFranceReservation(reservation.datebookd) === dateIso &&
        CLES_PLAGES_AFFICHAGE.includes(String(reservation.plagebookd || ""))
      );
    const libellesJour = [];

    for (const nomPlage of CLES_PLAGES_AFFICHAGE) {
      const slot = card.querySelector('[data-lcdp-card-jour-mois-slot="' + nomPlage + '"]');
      if (!slot) continue;
      slot.classList.remove(
        "lcdp-planifier-plage--acces-personnel",
        "lcdp-planifier-plage--invitation-recue",
        "lcdp-planifier-plage--acces-et-invitation"
      );
      const correspondantes = reservations.filter(reservation =>
        String(reservation.plagebookd || "") === nomPlage
      );
      if (!correspondantes.length) continue;

      const acces = correspondantes.some(reservation => reservation.invitation !== true || reservation.origine_ig === true);
      const invitation = correspondantes.some(reservation => reservation.invitation === true && reservation.origine_ig !== true);
      const inscriptionGarantie = correspondantes.some(reservation => reservation.origine_ig === true);
      const libelles = [];
      if (acces) libelles.push(inscriptionGarantie ? "Inscription garantie (IG)" : "Accès planifié");
      if (invitation) libelles.push("Invitation reçue");

      // Rendre visible la plage réservée même lorsque le parc affiché
      // est fermé à cette date : l'information concerne le réseau entier.
      slot.hidden = false;
      slot.classList.remove("lcdp-planifier-plage--masquee");
      slot.classList.add(
        acces && invitation
          ? "lcdp-planifier-plage--acces-et-invitation"
          : acces
            ? "lcdp-planifier-plage--acces-personnel"
            : "lcdp-planifier-plage--invitation-recue"
      );
      slot.setAttribute("data-lcdp-tooltip", "Plage " + nomPlage.slice(5) + " · " + libelles.join(" · ") +
        " (tous parcs)");
      libellesJour.push("plage " + nomPlage.slice(5) + " : " + libelles.join(" et "));
    }

    // Un marqueur visuel est porté par chaque plage, jamais par la case entière.
    if (libellesJour.length) {
      card.setAttribute("aria-label", dateIso + " · " + libellesJour.join(" · "));
    }
  }

  function trouverReservationActiveDatePlage(dateIso, plagebookd) {
    return (Array.isArray(etatPage.reservationsMembre) ? etatPage.reservationsMembre : [])
      .find((reservation) => {
        if (!reservation || reservation.statut === "cancd") return false;

        return (
          extraireDateFranceReservation(reservation.datebookd) === dateIso &&
          String(reservation.plagebookd || "") === String(plagebookd || "")
        );
      }) || null;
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

  function extraireHeureFranceReservation(timestampIso) {
    const date = new Date(timestampIso);

    if (Number.isNaN(date.getTime())) return "";

    const morceaux = new Intl.DateTimeFormat("fr-FR", {
      timeZone: "Europe/Paris",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    }).formatToParts(date);

    const heure = morceaux.find((item) => item.type === "hour")?.value || "";
    const minute = morceaux.find((item) => item.type === "minute")?.value || "";

    return heure && minute ? heure + ":" + minute : "";
  }

  function formaterHeurePhrase(heure) {
    const valeur = String(heure || "");
    const match = valeur.match(/^(\d{2}):(\d{2})$/);

    if (!match) return formaterHeureAffichee(valeur);

    return String(Number(match[1])) + "h" + match[2];
  }

  // Reprend les données affichées par ouvrirPlanningEnCours : date, plage et parc
  // de la réservation réellement existante, sans déduire le parc du créneau consulté.
  function libelleAccesDejaPlanifie(reservation) {
    const dateIso = extraireDateFranceReservation(reservation?.datebookd);
    const date = dateIso
      ? new Intl.DateTimeFormat('fr-FR', {
          timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
        }).format(new Date(dateIso + 'T12:00:00Z'))
      : '';
    const plage = libellePlageReservation(String(reservation?.plagebookd || ''));
    const parc = nomParcReservationPlanifier(reservation);
    const description = [
      reservation?.invitation === true ? 'Vous avez déjà une invitation' : 'Vous avez déjà un accès planifié',
      date ? 'le ' + date : '',
      plage
    ].filter(Boolean).join(' · ');
    return parc ? description + '\nPARC DE ' + parc : description;
  }

  // Confirmation de l'abandon du panier : objet SUPPRESSION normalisé.
  // Aucune requête de suppression n'est effectuée par ce dialogue.
  async function afficherConfirmationSuppressionPanier(options = {}) {
    const enveloppe = document.createElement('div');
    hoteDialoguesPlanifier().appendChild(enveloppe);
    try {
      enveloppe.appendChild(await chargerFragmentObjet('/HTMLBASE/02-dialogue-reference-suppression.html'));
      const dialogue = enveloppe.querySelector('[data-lcdp-dialogue-reference="suppression"]');
      const titre = dialogue?.querySelector('[data-lcdp-dialogue-titre]');
      const message = dialogue?.querySelector('[data-lcdp-dialogue-message]');
      const conserver = dialogue?.querySelector('[data-lcdp-dialogue-action="conserver"]');
      const supprimer = dialogue?.querySelector('[data-lcdp-dialogue-action="supprimer"]');
      if (![dialogue, titre, message, conserver, supprimer].every(Boolean)) {
        throw new Error('Structure du dialogue SUPPRESSION incomplète.');
      }
      dialogue.dataset.lcdpDialogueContext = 'conteneur';
      titre.textContent = options.titre || 'Annuler le panier';
      message.textContent = options.message || 'Cette action annule votre demande d’abonnement en cours de préparation et tous les accès planifiés qui étaient associés.';
      conserver.textContent = options.conserver || 'Conserver le panier';
      supprimer.textContent = options.supprimer || 'Oui, annuler le panier';
      if (typeof options.onAffiche === 'function') options.onAffiche();
      return await new Promise(resolve => {
        let termine = false;
        const fermer = confirme => {
          if (termine) return;
          termine = true;
          document.removeEventListener('keydown', echap, true);
          enveloppe.remove();
          resolve(confirme);
        };
        const echap = evenement => {
          if (evenement.key === 'Escape') {
            evenement.preventDefault();
            evenement.stopPropagation();
            fermer(false);
          }
        };
        conserver.addEventListener('click', () => fermer(false), { once: true });
        supprimer.addEventListener('click', () => fermer(true), { once: true });
        dialogue.addEventListener('click', event => {
          if (event.target === dialogue) fermer(false);
        });
        document.addEventListener('keydown', echap, true);
        dialogue.tabIndex=-1;dialogue.focus({preventScroll:true});
      });
    } catch (erreur) {
      enveloppe.remove();
      throw erreur;
    }
  }

  // Migration pilote vers l'objet INFORMATION générique.
  // Le rendu est toujours celui du profil INFORMATION ; seuls les contenus varient.
  // Les deux modèles de la séquence privilèges sont préchargés une seule fois
  // pour éviter un écran vide pendant les transitions CHOIX / INFORMATION.
  const modelesDialoguesPrivileges = new Map();
  function modeleDialoguePrivileges(type) {
    const chemin = (type === "choix" ? "/HTMLBASE/02-dialogue-question-choix.html" : '/HTMLBASE/02-dialogue-reference-' + type + '.html');
    if (!modelesDialoguesPrivileges.has(type)) {
      modelesDialoguesPrivileges.set(type, chargerFragmentObjet(chemin)
        .catch(erreur => { modelesDialoguesPrivileges.delete(type); throw erreur; }));
    }
    return modelesDialoguesPrivileges.get(type).then(fragment => fragment.cloneNode(true));
  }
  function preparerDialoguesPrivileges() {
    Promise.all([modeleDialoguePrivileges('choix'), modeleDialoguePrivileges('information')])
      .catch(erreur => console.warn('Préchargement dialogues privilèges', erreur));
  }
  function refermerDialoguePrivileges(enveloppe, dialogue, terminer) {
    if (dialogue.classList.contains('lcdp-aboreza-dialogue-sortie')) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      enveloppe.remove();
      terminer();
      return;
    }
    dialogue.classList.add('lcdp-aboreza-dialogue-sortie');
    window.setTimeout(() => {
      enveloppe.remove();
      terminer();
    }, 130);
  }

  // Dialogues CHOIX génériques, affichés exclusivement dans le wrapper PLANIFIER.
  async function afficherChoixPrivilegesPlanifier({ options = [], confirmation = false, bienfaiteur = false, selection = [] } = {}) {
    preparerDialoguesPrivileges();
    const enveloppe = document.createElement('div');
    hoteDialoguesPlanifier().appendChild(enveloppe);
    try {
      enveloppe.appendChild(await modeleDialoguePrivileges('choix'));
      const dialogue = enveloppe.querySelector('[data-lcdp-dialogue-reference="choix"]');
      const titre = enveloppe.querySelector('[data-lcdp-dialogue-titre]');
      const message = enveloppe.querySelector('[data-lcdp-dialogue-message]');
      const secondaire = enveloppe.querySelector('[data-lcdp-dialogue-action="annuler"]');
      const principal = enveloppe.querySelector('[data-lcdp-dialogue-action="confirmer"]');
      if (!dialogue || !titre || !message || !secondaire || !principal)
        throw new Error('Structure du dialogue CHOIX incomplète.');
      dialogue.dataset.lcdpDialogueContext = 'conteneur';
      dialogue.classList.add('lcdp-aboreza-options-choix', 'lcdp-aboreza-dialogue-transition');
      titre.textContent = bienfaiteur ? 'Ajouter des extensions' : confirmation ? 'Ajouter les privilèges ?' : 'Ajouter des privilèges';
      secondaire.textContent = bienfaiteur ? 'Annuler' : confirmation ? 'Ne pas ajouter' : 'Plus tard';
      principal.textContent = 'Ajouter';
      const cases = [];
      if (confirmation) {
        message.textContent = 'Confirmer les privilèges sélectionnés ?';
      } else {
        const liste = document.createElement('div');
        liste.className = 'lcdp-aboreza-options-liste';
        const euro = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
        const titres = {
          '+5 DUOMAX': '+5 invités DUO différents',
          '+5 DUO+': '+5 invités DUO+ par mois',
          '+2 FAMILLE': '+2 invités FAMILLE'
        };
        for (const option of options) {
          const label = document.createElement('label');
          label.className = 'lcdp-aboreza-options-ligne';
          const caseOption = document.createElement('input');
          caseOption.type = 'checkbox';
          caseOption.value = option.code;
          caseOption.disabled = option.disponible === false;
          if (bienfaiteur) caseOption.checked = !caseOption.disabled && selection.includes(option.code);
          const description = document.createElement('span');
          const texte = document.createElement('span');
          texte.textContent = titres[option.code] || option.code;
          const montant = document.createElement('strong');
          const quantite = Number(option.multiplicateur) || 1;
          montant.textContent = quantite > 1
            ? euro.format(Number(option.prixUnitaireTtc)) + ' TTC × ' + quantite +
              ' mois = ' + euro.format(Number(option.totalTtc)) + ' TTC'
            : euro.format(Number(option.totalTtc)) + ' TTC';
          description.append(texte, montant);
          label.append(caseOption, description);
          liste.append(label);
          cases.push(caseOption);
        }
        message.replaceWith(liste);
        principal.disabled = !bienfaiteur && !cases.some(c => c.checked);
        const actualiser = () => { principal.disabled = !bienfaiteur && !cases.some(c => c.checked); };
        cases.forEach(c => c.addEventListener('change', actualiser));
      }
      return await new Promise(resolve => {
        const terminer = valeur => refermerDialoguePrivileges(enveloppe, dialogue, () => resolve(valeur));
        secondaire.addEventListener('click', () => terminer(bienfaiteur ? null : confirmation ? 'ne_pas_ajouter' : 'plus_tard'), { once: true });
        principal.addEventListener('click', () => terminer(confirmation ? 'ajouter' : cases.filter(c => c.checked).map(c => c.value)), { once: true });
        titre.tabIndex=-1;titre.focus({preventScroll:true});
      });
    } catch (erreur) {
      enveloppe.remove();
      throw erreur;
    }
  }

  async function afficherDialogueInformationPlanifier({ titre: libelleTitre, message: contenu, fermetureLibre = false, libelleAction = "Fermer", valeurAction = "fermer", onAffiche = null, classe = "", lignes = null, annulable = false, actions = null, profil = "information", lienInvitation = false, styleAction = null }) {
    const enveloppe = document.createElement('div');
    hoteDialoguesPlanifier().appendChild(enveloppe);
    try {
      const reference = profil === "information" && Array.isArray(actions) && actions.length ? "information-actions" : profil;
      enveloppe.appendChild(reference === 'information'
        ? await modeleDialoguePrivileges('information')
        : await chargerFragmentObjet(reference === "information-actions" ? "/HTMLBASE/02-dialogue-information-choix.html" : (reference === "choix" ? "/HTMLBASE/02-dialogue-question-choix.html" : '/HTMLBASE/02-dialogue-reference-' + reference + '.html')));
      const dialogue = enveloppe.querySelector('[data-lcdp-dialogue-reference="' + reference + '"]');
      const titre = enveloppe.querySelector('[data-lcdp-dialogue-titre]');
      const message = enveloppe.querySelector('[data-lcdp-dialogue-message]');
      const fermer = enveloppe.querySelector(profil === "erreur" ? '[data-lcdp-dialogue-action="fermer"]' : reference === "information-actions" || reference === "choix" ? '[data-lcdp-dialogue-action="confirmer"]' : '[data-lcdp-dialogue-action="compris"]');
      if (!dialogue || !titre || !message || !fermer) {
        throw new Error('Structure du dialogue INFORMATION incomplète.');
      }
      dialogue.dataset.lcdpDialogueContext = 'conteneur';
      if (classe) dialogue.classList.add(classe);
      if (classe === 'lcdp-aboreza-privileges-information')
        dialogue.classList.add('lcdp-aboreza-dialogue-transition');
      titre.textContent = window.LCDP_notificationsCommande.textePublic(libelleTitre);
      if (profil !== "compte-ferme" || contenu !== null) {
        const phrases = window.LCDP_notificationsCommande.textePublic(contenu).split(/\r?\n|(?<=[.!?])\s+(?=[A-ZÀÂÄÉÈÊËÎÏÔÖÙÛÜÇŒ])/u);
        message.replaceChildren(...phrases.flatMap((phrase, index) =>
          index ? [document.createElement("br"), document.createTextNode(phrase)] : [document.createTextNode(phrase)]));
      }
      if (Array.isArray(lignes) && lignes.length) {
        // Chaque ligne reçoit le véritable pictogramme LCDP, sans puce CSS.
        const logoPrivileges = typeof window.LCDP_urlObjet === 'function'
          ? window.LCDP_urlObjet('/IMAG/LOGO/logo-bouton-navigation-76.webp')
          : (typeof window.SITE_CONFIG?.objetUrl === 'function'
              ? window.SITE_CONFIG.objetUrl('/IMAG/LOGO/logo-bouton-navigation-76.webp')
              : '/OBJET/IMAG/LOGO/logo-bouton-navigation-76.webp');
        const liste = document.createElement('ul');
        liste.className = 'lcdp-aboreza-privileges-liste';
        for (const ligne of lignes) {
          const item = document.createElement('li');
          const logo = document.createElement('img');
          logo.className = 'lcdp-aboreza-privileges-logo';
          logo.src = logoPrivileges;
          logo.alt = '';
          logo.setAttribute('aria-hidden', 'true');
          const libelle = document.createElement('span');
          libelle.textContent = String(ligne);
          item.append(logo, libelle);
          liste.appendChild(item);
        }
        message.replaceWith(liste);
      }
      if(lienInvitation){
        const lien=document.createElement("a");lien.className="lcdp-link-secondary";
        lien.href=construireUrlPublic("/ESPACE-PUBLIC/reglement-app.html");
        lien.target="_blank";lien.rel="noopener noreferrer";lien.textContent="Règlement de l’application — Invitation";
        message.append(document.createElement("br"),lien);
      }
      fermer.textContent = libelleAction;
      if (styleAction === "lcdp-button-accueil-blue") {
        fermer.classList.remove("lcdp-dialogue-ref__bouton--principal", "lcdp-button--foret", "lcdp-button-accueil-green");
        fermer.classList.add(styleAction);
      }
      // Retirer l'attente dès que la boîte d'information est réellement visible.
      if (typeof onAffiche === "function") {
        window.requestAnimationFrame(() => { Promise.resolve(onAffiche()).catch(console.error); });
      }
      return await new Promise(resolve => {
        let termine = false;
        const clore = (valeur = valeurAction) => {
          if (termine) return;
          termine = true;
          if (dialogue.classList.contains('lcdp-aboreza-dialogue-transition'))
            refermerDialoguePrivileges(enveloppe, dialogue, () => resolve(valeur));
          else {
            enveloppe.remove();
            resolve(valeur);
          }
        };
        if (Array.isArray(actions) && actions.length) {
          const zone = fermer.parentElement;
          zone.replaceChildren();
          zone.classList.remove("lcdp-dialogue-ref__actions--choix");
          for (const action of actions) {
            const bouton = fermer.cloneNode(false);
            bouton.removeAttribute("data-lcdp-dialogue-action");
            bouton.textContent = action.label;
            if (action.secondaire) {
              bouton.classList.remove("lcdp-dialogue-ref__bouton--principal", "lcdp-button--foret", "lcdp-button-accueil-green");
              bouton.classList.add("lcdp-dialogue-ref__bouton--secondaire", "lcdp-button--neutre");
            }
            bouton.addEventListener("click",()=>clore(action.valeur),{once:true});
            zone.appendChild(bouton);
          }
        } else fermer.addEventListener('click', () => clore(), { once: true });
        if (fermetureLibre || annulable) {
          dialogue.addEventListener('click', event => {
            if (event.target === dialogue) clore(annulable ? null : valeurAction);
          });
        }
        if (annulable) {
          dialogue.addEventListener('keydown', event => {
            if (event.key === 'Escape') {
              event.preventDefault();
              event.stopPropagation();
              clore(null);
            }
          });
        }
        dialogue.tabIndex=-1;
        dialogue.focus({preventScroll:true});
      });
    } catch (erreur) {
      enveloppe.remove();
      throw erreur;
    }
  }

  // Le texte métier vient de la réservation ; aucun style n'est créé ici.
  async function afficherDialogueAccesDejaPlanifie(reservation, onAffiche) {
    const invitation = reservation?.invitation === true;
    const prefixe = invitation ? 'Vous avez déjà une invitation' : 'Vous avez déjà un accès planifié';
    const libelle = libelleAccesDejaPlanifie(reservation);
    const detail = libelle.startsWith(prefixe) ? libelle.slice(prefixe.length).replace(/^\s*·\s*/, '') : libelle;
    return afficherDialogueInformationPlanifier({
      titre: invitation ? 'Invitation déjà reçue' : 'Accès déjà planifié',
      message: detail, onAffiche
    });
  }

  function libellePlageReservation(plagebookd) {
    if (plagebookd === "plage1") return "06h00–10h00";
    if (plagebookd === "plage2") return "10h00–13h00";
    if (plagebookd === "plage3") return "13h00–17h00";
    if (plagebookd === "plage4") return "17h00–21h00";
    if (plagebookd === "plage5") return "21h00–02h00";

    return "Horaire indisponible";
  }


  function resultatGarantieHorsDelai(dateIso, droits) {
    const panier=window.LCDP_ABOREZA?.panier?.();
    const regle=droits?.accpDl;
    if(panier?.formule!=="1J" || panier.complet!==false ||
      !["en_cours","pret_paiement"].includes(panier.statut) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(String(regle?.premiereDatePlanifiable||"")) ||
      dateIso>=regle.premiereDatePlanifiable || panier.dateDebut!==dateIso) return null;
    return {
      titre:"Garantie d’accès",profilDialogue:"erreur",
      message:regle.message+"\nIl ne vous est plus possible de finaliser votre abonnement.\nVous devez annuler votre panier.",
      actions:[{label:"Annuler mon panier",valeur:"annuler_panier"},{label:"Fermer",valeur:"fermer",secondaire:true}],
      valeur:"fermer"
    };
  }
  async function annulerPanierGarantie() {
    try {
      if(!await window.LCDP_ABOREZA.annulerPanierCourant())
        throw new Error("L’annulation de votre panier n’est pas confirmée.");
    } catch(erreur) { await afficherAlerteSuperposee(erreur.message,"orange"); }
  }

  async function traiterChoixReservationDepuisFicheParc(choix) {
    if(choixPlanningEnCours)return false;
    choixPlanningEnCours=true;
    let libererConfirmation;
    try {
    if (await verifierComptePourCommande(choix?.onAffiche) !== "autorise") return false;
    libererConfirmation = window.LCDP_verrouTunnel.activer(document.querySelector(".lcdp-planifier-wrapper"));
    if (!choix?.parc || !choix.dateIso || !choix.heure || !choix.heureFin || !choix.plagebookd) {
      throw new Error("Plage, date ou parc manquant.");
    }
    if (choix.planningMembre?.length) {
      const resultat = await ouvrirPlanningEnCours(choix.planningMembre, choix.onAffiche);
      if (resultat === "actualiser") {
        cachePlanningParcLecture.clear();
        await choix.actualiser();
      }
      return false;
    }
    // Blocage trans-parcs : une réservation personnelle existante interdit
    // la même date et plage, indépendamment du département et du parc.
    const accesExistant = trouverReservationActiveDatePlage(choix.dateIso, choix.plagebookd);
    if (accesExistant) {
      await afficherDialogueAccesDejaPlanifie(accesExistant, choix.onAffiche);
      return false;
    }
    // Le contrôle concerne uniquement un nouvel accès, pas les accès déjà planifiés.
    const panierActif = Boolean(window.LCDP_ABOREZA?.actif());
    const droits = await chargerDroitsPlanningParcMembre(choix.parc);
    const refusDate = motifRefusDatePlanningVisuel(choix.dateIso, droits);
    const refusAccp = motifRefusAccpDl(choix.dateIso, droits);
    if (refusDate || refusAccp) {
      const alerte = panierActif && refusAccp ? resultatGarantieHorsDelai(choix.dateIso,droits) : null;
      if(alerte){
        const decision=await afficherDialogueInformationPlanifier({titre:alerte.titre,message:alerte.message,
          profil:alerte.profilDialogue,actions:alerte.actions,annulable:true,onAffiche:choix.onAffiche});
        if(decision==="annuler_panier")await annulerPanierGarantie();
      }else await afficherDialogueInformationPlanifier({titre:"Information",
        message:refusDate || refusAccp, libelleAction:"Fermer", onAffiche:choix.onAffiche});
      return false;
    }
    // Une plage est indivisible, y compris si l'ancienne fiche parc envoie
    // encore une demi-heure sélectionnée. C'est le début canonique qui compte.
    const heuresDebut = {plage1:"06:00",plage2:"10:00",plage3:"13:00",plage4:"17:00",plage5:"21:00"};
    const heuresFin = {plage1:"10:00",plage2:"13:00",plage3:"17:00",plage4:"21:00",plage5:"02:00"};
    if (!Object.prototype.hasOwnProperty.call(heuresDebut, choix.plagebookd)) throw new Error("Plage invalide.");
    choix = {...choix, heure:heuresDebut[choix.plagebookd], heureFin:heuresFin[choix.plagebookd]};
    const debut = construireDateBookd(choix.dateIso, choix.heure);
    if (!debut || Date.parse(debut) <= Date.now()) {
      await afficherDialogueInformationPlanifier({ titre: "Plage indisponible", message: "Cette plage a déjà commencé.", onAffiche: choix.onAffiche }); return false;
    }
    // Le clic sur un horaire disponible constitue le point d'entrée de la commande.
    if (!panierActif) {
      if (await window.LCDP_ABOREZA?.reprendrePanierAuClicJour?.()) return false;
      if (statutDaPourPlanning(droits) !== "oui" || !jourCouvertParAbonnementPayePlanifier(choix.dateIso, droits)) {
        await afficherDialogueAbonnementPlanning("jour", droits, {
          dateIso:choix.dateIso, parc:choix.parc, onAffiche:choix.onAffiche
        });
        return false;
      }
    }
    // Une journée peut rester ouverte jusqu'après la fermeture des commandes.
    // Recontrôler l'horaire avant de présenter la confirmation de réservation.
    if (!await verifierHorairesReservation(choix.onAffiche)) return false;
    const contenu = document.createElement('div');
    contenu.className = 'lcdp-aboreza-confirmation-acces__recap';
    const date = new Intl.DateTimeFormat('fr-FR', {timeZone:'UTC', weekday:'long',day:'numeric',month:'long',year:'numeric'})
      .format(new Date(choix.dateIso + 'T12:00:00Z'));
    const lignes = [
      [date.charAt(0).toUpperCase() + date.slice(1), 'date'],
      [nomParcAvecDepartementPlanifier(choix.parc), 'parc'],
      [formaterHeureAffichee(choix.heure) + ' – ' + formaterHeureAffichee(choix.heureFin), 'horaire']
    ];
    for (const [texte, classe] of lignes) {
      const ligne = document.createElement('p');
      ligne.className = 'lcdp-aboreza-confirmation-acces__' + classe;
      ligne.textContent = texte;
      contenu.append(ligne);
    }
    // La fiche parc historique utilise la même source mensuelle que le planning journalier.
    let autorisation = choix.source === "calendrier-jour" ? choix.autorisation : null;
    if (!autorisation) {
      try {
        const [annee, mois] = choix.dateIso.split("-").map(Number);
        const planning = await chargerPlanningParcMoisLecture({parc: choix.parc, annee, mois});
        const plage = planning.find(jour => String(jour.date || "") === choix.dateIso)?.plages?.[choix.plagebookd];
        if (plage?.ouverte === true) autorisation = determinerAutorisationPlage(plage);
      } catch (erreur) {
        console.warn("Autorisations de la plage indisponibles :", erreur);
      }
    }
    const autorisations = document.createElement("p");
    autorisations.className = "lcdp-aboreza-confirmation-acces__autorisations";
    if (autorisation) {
      autorisations.textContent = "Autorisé";
      ajouterPictosAutorisationsPlanifier(autorisations, autorisation);
    } else {
      autorisations.textContent = "Autorisations indisponibles";
    }
    contenu.append(autorisations);
    const executer = async () => {
      const droitsActualises = await chargerDroitsPlanningParcMembre(choix.parc);
      const refus = motifRefusAccpDl(choix.dateIso, droitsActualises);
      if (refus) {
        const alerte=panierActif ? resultatGarantieHorsDelai(choix.dateIso,droitsActualises) : null;
        if(alerte)return alerte;
        throw new Error(refus);
      }
      if (panierActif) {
        let resultat;
        try { resultat = await window.LCDP_ABOREZA.selectionnerAcces(choix); }
        catch(erreur){
          const droitsFinaux=await chargerDroitsPlanningParcMembre(choix.parc);
          const alerte=resultatGarantieHorsDelai(choix.dateIso,droitsFinaux);
          if(alerte)return alerte;
          throw erreur;
        }
        return resultat;
      }
      const reservation = await enregistrerReservation({
        idparc: String(choix.parc.idparc || choix.parc.id || ""),
        date: choix.dateIso,
        plagebookd: choix.plagebookd
      });
      if (!reservation?.idflux) throw new Error("Enregistrement non confirmé. Consultez votre planning avant de réessayer.");
      etatPage.reservationsMembre.push({...reservation, parc: {...choix.parc}});
      cachePlanningParcLecture.clear();
      // L'accès est enregistré : une erreur de lecture ne doit pas faire croire à un échec.
      try { await etatPage.actualiserPlanningPrincipal?.({attente:false}); }
      catch (erreur) { console.error("Actualisation du planning :", erreur); }
      fermerVueChoixPlagePlanifier();
      return {titre:"Votre accès est confirmé", message:"", libelle:"Fermer", valeur:"confirme"};
    };
    const reponse = await ouvrirDialogueBoutonsSuperpose({
      question: true, titre: 'Planifier votre accès ?', contenu,
      classe: 'lcdp-aboreza-confirmation-acces',
      onAffiche: choix.onAffiche,
      boutons: [{label:'Confirmer', valeur:'confirmer',style:'lcdp-button-primary',executer},
        {label:'Annuler', valeur:'annuler',style:'lcdp-button--neutre'}]
    });
    if (reponse === "annuler_panier") await annulerPanierGarantie();
    return false;
    } finally {libererConfirmation?.();choixPlanningEnCours=false;}
  }

  function cleReservationPanierPlanning(choix) {
    return [String(choix.parc?.idparc || choix.parc?.id || choix.idparc || ""),
      choix.dateIso || extraireDateFranceReservation(choix.datebookd), choix.plagebookd].join("|");
  }

  function ajouterReservationPanierPlanning(choix) {
    const cle=cleReservationPanierPlanning(choix);
    if (panierPlanning.reservations.some(r=>cleReservationPanierPlanning(r)===cle)) return "doublon";
    if (etatPage.reservationsMembre.some(r=>r.statut!=="cancd" && cleReservationPanierPlanning(r)===cle)) return "existant";
    if (panierPlanning.reservations.length>=12) return "limite";
    const relatif=numeroMoisPanier(choix.dateIso);
    if(relatif<0 || relatif>12)return "horizon";
    if(panierPlanning.reservations.some(r=>r.dateIso===choix.dateIso && r.plagebookd===choix.plagebookd))return "conflit";
    if(panierPlanning.reservations.filter(r=>r.dateIso.slice(0,7)===choix.dateIso.slice(0,7)).length>=5)return "mois";
    panierPlanning.calcul=null;panierPlanning.selection=null;
    panierPlanning.reservations.push({parc:{...choix.parc},dateIso:choix.dateIso,heure:choix.heure,
      heureFin:choix.heureFin,plagebookd:choix.plagebookd,
      datebookd:construireDateBookd(choix.dateIso,choix.heure)});
    return "ajoute";
  }

  async function chargerDonneesPanierPlanning() {
    panierPlanning.donneesConnues=false;
    try {
      if(!ENDPOINT_PLANNING_MEMBRE)throw new Error("Le service du planning membre n’est pas configuré.");
      const response=await fetch(ENDPOINT_PLANNING_MEMBRE+"/mes-reservations",{
        method:"GET",credentials:"include",cache:"no-store",headers:{Accept:"application/json"}
      });
      const data=await response.json().catch(()=>null);
      if(response.status===401){redirigerConnexionMembre("inactive");throw new Error("Votre session membre a expiré.");}
      if(!response.ok || !reponseApiOk(data) || !Array.isArray(data.abonnements) || !Array.isArray(data.reservations)) {
        throw new Error(data?.message || "Impossible de vérifier vos abonnements. Réessayez en ouvrant votre planning.");
      }
      panierPlanning.abonnements=data.abonnements;
      etatPage.reservationsMembre=data.reservations;
      panierPlanning.donneesConnues=true;
    } catch(error) {
      await afficherAlerteSuperposee(error.message || "Impossible de vérifier vos abonnements.");
    }
  }

  function reservationPanierCouverte(reservation) {
    if (!panierPlanning.donneesConnues) return null;
    return panierPlanning.abonnements.some(abo =>
      String(abo.statutabo || "").trim().toLowerCase() !== "cancd" &&
      String(abo.debut || "").slice(0,10) <= reservation.dateIso &&
      String(abo.fin || "").slice(0,10) >= reservation.dateIso);
  }

  function moisRelatifPanier(dateIso) {
    const courant=extraireDateFranceReservation(new Date().toISOString()).slice(0,7).split("-").map(Number);
    const cible=dateIso.slice(0,7).split("-").map(Number);
    const difference=(cible[0]-courant[0])*12+cible[1]-courant[1];
    return difference===0 ? "M" : "M"+(difference>0 ? "+" : "")+difference;
  }

  function nombreMoisPanierPlanning() {
    return new Set(panierPlanning.reservations.map(r=>r.dateIso.slice(0,7))).size;
  }

  function construireContenuVotrePlanning(contenu, actions) {
    contenu.replaceChildren();
    if(panierPlanning.derniereAction){
      const a=panierPlanning.derniereAction,r=a.reservation;
      lignePanier(contenu,'p',a.enregistree?'Votre réservation est enregistrée.':'Cette date est ajoutée à votre planning à confirmer.').className='lcdp-panier-planning__confirmation';
      lignePanier(contenu,'p',(r.parc.nom||r.parc.nomparc||'Parc')+' · '+r.dateIso+' · '+formaterHeureAffichee(r.heure)+'–'+formaterHeureAffichee(r.heureFin));
    }
    const sousTitre=document.createElement("h3"); sousTitre.className="lcdp-panier-planning__sous-titre";
    sousTitre.textContent="Nouvelles réservations";
    const compte=document.createElement("p");compte.className="lcdp-panier-planning__compte";
    const nombre=panierPlanning.reservations.length, mois=nombreMoisPanierPlanning();
    compte.textContent=nombre+" "+(nombre===1 ? "réservation" : "réservations")+" · "+mois+" "+(mois===1 ? "mois concerné" : "mois concernés");
    const table=document.createElement("table");table.className="lcdp-panier-planning__table";
    const caption=document.createElement("caption");caption.className="lcdp-panier-planning__caption";
    caption.textContent="Vos nouvelles réservations et leur couverture par un abonnement";
    const thead=document.createElement("thead"),entete=document.createElement("tr");
    for(const titre of ["Réza","Mois M","Abonnement"]){const th=document.createElement("th");th.scope="col";th.textContent=titre;entete.append(th);}
    thead.append(entete);
    const tbody=document.createElement("tbody");
    for(const reservation of [...panierPlanning.reservations].sort((a,b)=>a.datebookd.localeCompare(b.datebookd)||a.parc.nom?.localeCompare(b.parc.nom || "")||0)){
      const ligne=document.createElement("tr"),detail=document.createElement("td"),colMois=document.createElement("td"),colAbo=document.createElement("td");
      const nom=document.createElement("strong");nom.textContent=reservation.parc.nom || reservation.parc.nomparc || "Parc";
      const date=document.createElement("span");
      date.textContent=new Intl.DateTimeFormat("fr-FR",{timeZone:"Europe/Paris",weekday:"short",day:"numeric",month:"short",year:"numeric"}).format(new Date(reservation.dateIso+"T12:00:00Z"));
      const heure=document.createElement("span");heure.textContent=formaterHeureAffichee(reservation.heure)+"–"+formaterHeureAffichee(reservation.heureFin);
      const retirer=document.createElement("button");retirer.type="button";retirer.className="lcdp-button lcdp-button-secondary lcdp-panier-planning__retirer";
      retirer.textContent="Retirer";retirer.setAttribute("aria-label","Retirer "+nom.textContent+", "+date.textContent+", "+heure.textContent);
      retirer.addEventListener("click",()=>{
        const cle=cleReservationPanierPlanning(reservation);
        panierPlanning.reservations=panierPlanning.reservations.filter(r=>cleReservationPanierPlanning(r)!==cle);
        panierPlanning.calcul=null;panierPlanning.selection=null;
        if(!panierPlanning.derniereAction?.enregistree)panierPlanning.derniereAction=null;
        construireContenuVotrePlanning(contenu,actions);
      });
      detail.append(nom,date,heure,retirer);colMois.textContent=moisRelatifPanier(reservation.dateIso);
      const couvert=reservationPanierCouverte(reservation),picto=document.createElement("span");
      picto.className="lcdp-panier-planning__couverture "+(couvert===true ? "lcdp-panier-planning__couverture--oui" : couvert===false ? "lcdp-panier-planning__couverture--non" : "lcdp-panier-planning__couverture--inconnue");
      picto.textContent=couvert===true ? "✓" : couvert===false ? "●" : "?";
      const libelle=couvert===true ? "Couverte par un abonnement" : couvert===false ? "À couvrir par un abonnement" : "Couverture non vérifiée";
      picto.setAttribute("data-lcdp-tooltip", libelle);picto.setAttribute("role","img");picto.setAttribute("aria-label",libelle);
      colAbo.append(picto);ligne.append(detail,colMois,colAbo);tbody.append(ligne);
    }
    table.append(caption,thead,tbody);
    if(nombre)contenu.append(sousTitre,compte,table);
    const ajouter=actions.querySelector('[data-lcdp-dialogue-valeur="ajouter"]');
    const offres=document.createElement("section");offres.className="lcdp-panier-planning__offres";offres.setAttribute("aria-live","polite");contenu.append(offres);
    if(nombre)actualiserOffresPanier(offres,actions);
    else lignePanier(offres,"p","Ajoutez une première réservation pour découvrir l’abonnement adapté à votre planning.");
    const planifier=actions.querySelector('[data-lcdp-dialogue-valeur="planifier"]');
    if(ajouter){ajouter.disabled=nombre>=12;ajouter.setAttribute("aria-disabled",String(ajouter.disabled));}
    if(planifier){planifier.hidden=nombre===0;planifier.disabled=true;planifier.setAttribute("aria-disabled",String(planifier.disabled));}
    const abandonner=actions.querySelector('[data-lcdp-dialogue-valeur="annuler"]');
    if(abandonner)abandonner.hidden=nombre===0;
  }

  function numeroMoisPanier(dateIso){
    const actuel=extraireDateFranceReservation(new Date().toISOString()).slice(0,7).split('-').map(Number);
    const cible=dateIso.slice(0,7).split('-').map(Number);return (cible[0]-actuel[0])*12+cible[1]-actuel[1];
  }
  function texteMoisOffre(offset){
    const actuel=extraireDateFranceReservation(new Date().toISOString()).slice(0,7).split('-').map(Number);
    return new Intl.DateTimeFormat('fr-FR',{month:'long',year:'numeric',timeZone:'Europe/Paris'}).format(new Date(Date.UTC(actuel[0],actuel[1]-1+offset,15,12)));
  }
  function montantPanier(cents){return new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'}).format(cents/100);}
  function nomOffrePanier(code){return ({'1J':'1 journée','1M':'1 mois','3M':'3 mois','5M':'5 mois','10M':'10 mois','11M':'11 mois','1A':'12 mois'})[code]||code;}
  function lignePanier(parent,tag,texte){const e=document.createElement(tag);e.textContent=texte;parent.append(e);return e;}
  async function calculerOffresPanier(){
    panierPlanning.calcul=null;
    if(!panierPlanning.reservations.length)return null;
    const reservations=panierPlanning.reservations.map(r=>({idparc:String(r.parc.idparc||r.parc.id||''),dateIso:r.dateIso,plagebookd:r.plagebookd}));
    const response=await fetch(ENDPOINT_PLANNING_MEMBRE+'/calculer-panier',{method:'POST',credentials:'include',cache:'no-store',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({reservations})});
    const data=await response.json().catch(()=>null);
    if(!response.ok || !data?.ok || !data.calcul)throw Error(data?.message||'Le calcul de votre planning est indisponible.');
    panierPlanning.calcul=data.calcul;return data.calcul;
  }
  async function actualiserOffresPanier(zone,actions){
    const generation=++panierPlanning.generation;
    const bouton=actions.querySelector('[data-lcdp-dialogue-valeur="planifier"]');
    if(bouton)bouton.disabled=true;
    if(!panierPlanning.reservations.length){lignePanier(zone,'p','Ajoutez une première réservation pour découvrir l’abonnement adapté à votre planning.');return;}
    lignePanier(zone,'p','Recherche de l’abonnement adapté à votre planning…');
    try{
      const calcul=await calculerOffresPanier();
      if(generation!==panierPlanning.generation || !zone.isConnected)return;
      zone.replaceChildren();rendreOffresPanier(zone,calcul);
      if(bouton){bouton.disabled=!['optimal','partial'].includes(calcul.status);bouton.setAttribute('aria-disabled',String(bouton.disabled));}
    }catch(error){if(generation!==panierPlanning.generation || !zone.isConnected)return;zone.replaceChildren();lignePanier(zone,'p',error.message);const retry=lignePanier(zone,'button','Réessayer');retry.type='button';retry.className='lcdp-button lcdp-button-secondary';retry.onclick=()=>{zone.replaceChildren();actualiserOffresPanier(zone,actions);};}
  }
  function rendreOffresPanier(zone,c){
    function carte(titre,plan,prix,note){
      const article=document.createElement('article');article.className='lcdp-panier-planning__offre';zone.append(article);
      lignePanier(article,'h3',titre);lignePanier(article,'strong',plan.map(o=>nomOffrePanier(o.code)).join(' + ')+' — '+montantPanier(prix));
      for(const o of plan)lignePanier(article,'p',o.code==='1J'?o.day+' '+texteMoisOffre(o.start):texteMoisOffre(o.start)+' – '+texteMoisOffre(o.end));
      if(note)lignePanier(article,'p',note);
    }
    if(c.status==='limite_calcul'){lignePanier(zone,'p','Le calcul n’a pas abouti. Modifiez votre planning ou réessayez.');return;}
    if(c.summary.toCover===0){lignePanier(zone,'h3','Votre abonnement couvre ces dates');lignePanier(zone,'p','Aucun nouvel abonnement nécessaire.');return;}
    if(c.recommendation){const r=c.recommendation;carte('Abonnement recommandé',r.plan,r.priceCents,'Vos premières réservations sont incluses. Une fois abonné, continuez à enrichir votre planning sans supplément pendant la période souscrite, selon les disponibilités.');}
    if(c.plan?.length){
      const different=!c.recommendation || JSON.stringify(c.recommendation.plan)!==JSON.stringify(c.plan);
      if(different)carte(c.recommendation?'Alternative':'Avec votre planning actuel',c.plan,c.priceCents,c.complete?'Vos nouvelles réservations sont incluses.':c.summary.newlyCovered+' réservation(s) incluse(s) sur '+c.summary.toCover+'.');
    }
    if(c.uncovered?.length){lignePanier(zone,'p',c.uncovered.length+' réservation(s) restent en dehors de l’offre disponible. Elles ne sont pas confirmées.');for(const row of c.uncovered){const r=panierPlanning.reservations[row.id-1];if(r)lignePanier(zone,'p',(r.parc.nom||r.parc.nomparc||'Parc')+' · '+r.dateIso+' · '+formaterHeureAffichee(r.heure));}}
    if(c.provisional && !c.complete){const p=c.provisional;carte('Pour inclure toutes vos dates',[p],p.priceCents,'Ajoutez '+p.missingReservations+' réservation(s) '+(p.additionalDistinctMonths?'dans autant d’autres mois distincts de cette période.':': '+p.missingMonths.map(x=>x.count+' en '+texteMoisOffre(x.month)).join(', '))+ ' Cet abonnement n’est pas encore souscriptible.');}
    if(!c.plan?.length && !c.provisional)lignePanier(zone,'p','Aucune offre ne correspond pour le moment. Ajoutez ou retirez des dates.');
  }
  async function presenterChoixPanier(){
    const c=panierPlanning.calcul;if(!c || !['optimal','partial'].includes(c.status))return;
    const contenu=document.createElement('div');rendreOffresPanier(contenu,c);
    const boutons=[{label:'Modifier mon planning',valeur:'retour',style:'lcdp-button-secondary'}];
    if(c.summary.toCover===0)boutons.push({label:'Continuer',valeur:'couvert',style:'lcdp-button-orange'});
    else {
      if(c.recommendation)boutons.push({label:'Choisir cet abonnement',valeur:'recommande',style:'lcdp-button-orange'});
      if(c.plan?.length && (!c.recommendation || JSON.stringify(c.recommendation.plan)!==JSON.stringify(c.plan)))boutons.push({label:c.recommendation?'Choisir l’alternative':'Choisir cette proposition',valeur:'economique',style:'lcdp-button-secondary'});
    }
    const reponse=await ouvrirDialogueBoutonsSuperpose({titre:'Votre planning',contenu,classe:'lcdp-panier-planning',boutons});
    if(!['couvert','recommande','economique'].includes(reponse))return;
    const offre=reponse==='recommande'?c.recommendation:{plan:c.plan,priceCents:c.priceCents};
    const inclus=new Set([...(c.alreadyCoveredIds||[]),...offre.plan.flatMap(p=>p.reservationIds)]);
    const selection=panierPlanning.reservations.filter((r,i)=>inclus.has(i+1));
    const exclus=panierPlanning.reservations.length-selection.length;
    if(exclus){const decision=await afficherChoixPlanifier(exclus+' réservation(s) ne figurent pas dans cette proposition. Continuer avec les '+selection.length+' réservation(s) incluses ?', {titre:'Planning partiellement couvert',libelleAnnuler:'Modifier mon planning',libelleConfirmer:'Continuer'});if(decision!==true)return;}
    panierPlanning.selection={reservations:selection.map(r=>({...r})),offres:offre.plan,priceCents:offre.priceCents};
    const recap=document.createElement('div');
    lignePanier(recap,'p',selection.length+' réservation(s) · '+montantPanier(offre.priceCents));
    for(const o of offre.plan)lignePanier(recap,'p',nomOffrePanier(o.code)+' · '+texteMoisOffre(o.start)+(o.code==='1J'?' · jour '+o.day:' – '+texteMoisOffre(o.end)));
    for(const r of selection)lignePanier(recap,'p',(r.parc.nom||r.parc.nomparc||'Parc')+' · '+r.dateIso+' · '+formaterHeureAffichee(r.heure)+'–'+formaterHeureAffichee(r.heureFin));
    lignePanier(recap,'p','Votre sélection est prête. Aucune réservation ni souscription n’est encore enregistrée. La finalisation sera disponible après le raccordement du paiement.');
    await ouvrirDialogueBoutonsSuperpose({titre:'Récapitulatif de votre sélection',contenu:recap,classe:'lcdp-panier-planning',boutons:[{label:'Revenir à mon planning',valeur:'retour',style:'lcdp-button-orange'}]});
  }

  async function ouvrirVotrePlanning(choix) {
    while(true){
      const contenu=document.createElement("div");contenu.className="lcdp-panier-planning__contenu";
      const reponse=await ouvrirDialogueBoutonsSuperpose({
        titre:"Votre planning",contenu,classe:"lcdp-panier-planning",fermetureLibre:false,
        preparer:({actions})=>construireContenuVotrePlanning(contenu,actions),
        boutons:[{label:"Ajouter une réservation",valeur:"ajouter",style:"lcdp-button-secondary"},
          {label:"Abandonner les dates en attente",valeur:"annuler",style:"lcdp-button-secondary"},
          {label:"Fermer",valeur:"fermer",style:"lcdp-button-secondary"},
          {label:"Continuer",valeur:"planifier",style:"lcdp-button-orange"}]
      });
      if(reponse==="fermer"){fermerShiftDetailParc();return "fermer";}
      if(reponse==="ajouter"){
        const parc=await afficherChoixPlanifier("Dans quel parc souhaitez-vous planifier ?",{titre:"Ajouter une réservation",libelleAnnuler:"Autre parc",libelleConfirmer:"Ce parc",fermetureFondValeur:null});
        if(parc===true){
          if(typeof choix.retourMois==="function")choix.retourMois();
          else await ouvrirShiftDetailParc(choix.parc,"planning");
          return "ajouter";
        }
        if(parc===false){fermerShiftDetailParc();return "autre";}
      }
      if(reponse==="annuler"){
        const annuler=panierPlanning.reservations.length ? await afficherConfirmationSuppressionPanier({
          titre:"Annuler votre planning ?",
          message:"Seules les dates en attente sont retirées. Vos réservations déjà enregistrées sont conservées.",
          conserver:"NON",
          supprimer:"ANNULER"
        }) : true;
        if(annuler===true){panierPlanning.reservations=[];panierPlanning.calcul=null;panierPlanning.selection=null;panierPlanning.derniereAction=null;fermerShiftDetailParc();return;}
      }
      if(reponse==="planifier"){
        await chargerDonneesPanierPlanning();
        if(!panierPlanning.donneesConnues)continue;
        try {
          const valide=await calculerOffresPanier();
          if(!valide)continue;
          await presenterChoixPanier();
        } catch(error){await afficherAlerteSuperposee(error.message);}
      }
    }
  }

  async function ouvrirPlanningEnCours(reservations, onAffiche) {
    const contenu = document.createElement("div");
    contenu.className = "lcdp-planning-en-cours";
    return ouvrirDialogueBoutonsSuperpose({
      titre:"Planning en cours", contenu, onAffiche,
      preparer: ({fermer}) => {
        for (const reservation of reservations) {
          const carte = document.createElement("article"); carte.className="lcdp-planning-en-cours__carte";
          const image = document.createElement("img"); image.src=construireUrlImageParc(reservation.parc);
          image.alt=""; image.className="lcdp-planning-en-cours__photo";
          const texte=document.createElement("div");
          const type=document.createElement("strong"); type.textContent=reservation.invitation === true ? "Invitation reçue" : "Réservation";
          const nom=document.createElement("div"); nom.textContent=reservation.parc?.nom || "Parc";
          const date=document.createElement("div");
          date.textContent=new Intl.DateTimeFormat("fr-FR",{timeZone:"Europe/Paris",weekday:"long",day:"numeric",month:"long",year:"numeric"}).format(new Date(reservation.datebookd));
          const heure=document.createElement("div");
          const format=new Intl.DateTimeFormat("fr-FR",{timeZone:"Europe/Paris",hour:"2-digit",minute:"2-digit"});
          heure.textContent=format.format(new Date(reservation.datebookd)) + (reservation.datebookf ? "–"+format.format(new Date(reservation.datebookf)) : "");
          texte.append(type,nom,date,heure);
          const annuler=document.createElement("button"); annuler.type="button";
          annuler.className="lcdp-button lcdp-button-secondary"; annuler.textContent="Annuler";
          annuler.addEventListener("click", async () => {
            annuler.disabled=true;
            try {
              const confirmation=await afficherConfirmationSuppressionPanier({
                titre:"Annuler le planning ?",
                message:type.textContent + " · " + nom.textContent + " · " + date.textContent,
                conserver:"NON",
                supprimer:"ANNULER"
              });
              if(confirmation !== true)return;
              const response=await fetch(ENDPOINT_PLANNING_MEMBRE+"/annuler-reservation",{
                method:"POST",credentials:"include",cache:"no-store",headers:{"Content-Type":"application/json","Accept":"application/json"},
                body:JSON.stringify({idflux:reservation.idflux})
              });
              const data=await response.json().catch(()=>null);
              if(!response.ok || !reponseApiOk(data))throw Object.assign(new Error(data?.message || "Impossible d’annuler ce planning."),{profil:profilRefusPlanifier(response,data)});
              await afficherDialogueInformationPlanifier({
                titre: "Information",
                message: reservation.invitation === true ? "Votre invitation est annulée." : "Votre réservation est annulée."
              });
              fermer("actualiser");
            } catch(error) {await retourPlanifier(error,"Impossible d’annuler ce planning.");}
            finally {annuler.disabled=false;}
          });
          carte.append(image,texte,annuler); contenu.append(carte);
        }
      },
      boutons:[{label:"OK",valeur:"ok",style:"lcdp-button-orange"}]
    });
  }

  function profilRefusPlanifier(reponse,data){
    if(!data||![400,403,409,410,422,429].includes(reponse?.status))return "erreur";
    const m=String(data.message||"");
    return reponse.status===429||["ABONNEMENT_IMPAYE","COMPTE_SUSPENDU","COMPTE_NON_AUTORISE","ABONNEMENT_NECESSAIRE","PLAGE_DEJA_PLANIFIEE","QUOTA_JOUR","QUOTA_PARC_JOUR","QUOTA_SEMAINE","DUO_HABILITATION","ACCP_DL"].includes(data.code)||
      ["Un DA valide est nécessaire.","Une DA validée est nécessaire.","Une demande d’abonnement validée est nécessaire.","Cette plage a déjà commencé.","Cette plage n’est pas ouverte dans ce parc.","Date en dehors de l’horizon du planning.","Annulation impossible après 14h","Annulation impossible après 14h."].includes(m)?"information":"erreur";
  }
  async function retourPlanifier(error,defaut,options={}){
    const message=String(error?.message||defaut||'').replace(/Une (?:DA|demande d[’']abonnement) validée est nécessaire/gi,'Un DA valide est nécessaire');
    if(error?.profil==="information")return afficherDialogueInformationPlanifier({titre:options.titre||"Information",message,libelleAction:"Fermer",onAffiche:options.onAffiche,lienInvitation:options.lienInvitation});
    return afficherErreurPlanifier(message,{superposition:true,libelleBouton:"Fermer",...options});
  }
  async function enregistrerReservation(payload) {
    if (!ENDPOINT_REZABO) throw new Error("La réservation est momentanément indisponible.");
    const reponse = await fetch(ENDPOINT_REZABO + "/reserver", {
      method: "POST", credentials: "include", cache: "no-store",
      headers: {"Accept":"application/json", "Content-Type":"application/json"},
      body: JSON.stringify({
        idparc: payload.idparc,
        date: payload.date,
        plagebookd: payload.plagebookd
      })
    });
    const data = await reponse.json().catch(() => null);
    if (reponse.status === 401) {
      redirigerConnexionMembre("inactive");
      throw new Error("Session membre inactive.");
    }
    if (!reponse.ok || !data || !reponseApiOk(data)) {
      throw Object.assign(new Error(messageErreurApi(data, "Impossible d'enregistrer la réservation.")),{profil:profilRefusPlanifier(reponse,data)});
    }
    return data.reservation || null;
  }

  function construireDateBookd(dateIso, heure) {
    // Les horaires du parc sont toujours interprétés en Europe/Paris,
    // indépendamment du fuseau configuré sur le téléphone.
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateIso || "")) ||
        !/^\d{2}:\d{2}$/.test(String(heure || ""))) return "";
    const cible = Date.parse(dateIso + "T" + heure + ":00Z");
    if (!Number.isFinite(cible) || new Date(cible).toISOString().slice(0, 16) !== dateIso + "T" + heure) return "";
    const format = new Intl.DateTimeFormat("fr-FR", {
      timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23"
    });
    const lireLocal = (instant) => {
      const p = Object.fromEntries(format.formatToParts(new Date(instant)).map(part => [part.type, part.value]));
      return p.year + "-" + p.month + "-" + p.day + "T" + p.hour + ":" + p.minute + ":" + p.second;
    };
    let instant = cible;
    for (let i = 0; i < 3; i += 1) {
      instant += cible - Date.parse(lireLocal(instant) + "Z");
    }
    // Refuse notamment une heure qui n'existe pas au passage à l'heure d'été.
    if (lireLocal(instant).slice(0, 16) !== dateIso + "T" + heure) return "";
    return new Date(instant).toISOString();
  }

  function commencerAttenteBoutonDate(bouton) {
    // Même SVG réel que le pictogramme de la Card Parc, sans pseudo-élément.
    const libelle = bouton.querySelector("[data-lcdp-card-jour-label]");
    if (!libelle) throw new Error("Libellé de la Card Jour introuvable.");
    const spinner = creerSpinnerPlanifier("Chargement du planning");
    spinner.querySelector(".lcdp-loading-spinner").classList.add("lcdp-picto--attente-32");
    const busy = bouton.getAttribute("aria-busy");
    // traitementEnCours bloque déjà les clics ; ne pas estomper le bouton.
    bouton.setAttribute("aria-busy", "true");
    libelle.replaceWith(spinner);
    let restaure = false;
    return () => {
      if (restaure) return;
      restaure = true;
      spinner.replaceWith(libelle);
      if (busy === null) bouton.removeAttribute("aria-busy");
      else bouton.setAttribute("aria-busy", busy);
    };
  }

  async function ouvrirDialogueBoutonsSuperpose(options) {
    const focusAvant = document.activeElement;
    const conteneur = document.createElement("div");
    hoteDialoguesPlanifier().appendChild(conteneur);

    let fragment;
    const question = options.question === true;
    const profil = question ? "choix" : "information-actions";
    try { fragment = await chargerFragmentObjet(question ? "/HTMLBASE/02-dialogue-question-choix.html" : "/HTMLBASE/02-dialogue-information-choix.html"); }
    catch (erreur) { conteneur.remove(); throw erreur; }
    conteneur.appendChild(fragment);

    const dialogue = conteneur.querySelector('[data-lcdp-dialogue-reference="' + profil + '"]');
    const titre = conteneur.querySelector("[data-lcdp-dialogue-titre]");
    const texte = conteneur.querySelector("[data-lcdp-dialogue-message]");
    const actions = conteneur.querySelector(".lcdp-dialogue-ref__actions");
    const carte = dialogue?.querySelector(".lcdp-dialogue-ref__card");
    const modelePrincipal = actions?.querySelector('[data-lcdp-dialogue-action="confirmer"]');
    const modeleSecondaire = actions?.querySelector('[data-lcdp-dialogue-action="annuler"]');

    if (!dialogue || !titre || !texte || !actions || !carte || !modelePrincipal || !modeleSecondaire) {
      conteneur.remove();
      throw new Error("Structure du dialogue de référence incomplète.");
    }

    if(options.classe)dialogue.classList.add(options.classe);
    // Les listes métier et les choix multiples conservent la variante verticale.
    actions.classList.remove("lcdp-dialogue-ref__actions--choix");
    dialogue.dataset.lcdpDialogueContext = "conteneur";
    titre.textContent = options.titre || "";
    texte.textContent = options.texte || "";
    if (options.contenu) {
      const bloc = document.createElement("div");
      for (const attr of texte.attributes) bloc.setAttribute(attr.name,attr.value);
      bloc.appendChild(options.contenu);
      texte.replaceWith(bloc);
    } else if (!options.texte) texte.hidden = true;
    actions.replaceChildren();
    const configurations = [...(options.boutons || [])];
    if (options.fermetureLibre !== false && !configurations.some(c =>
      ["fermer","annuler","non","retour","ok"].includes(c.valeur))) {
      configurations.push({label:"Fermer",valeur:options.fermetureValeur || null,fermeture:true,style:"lcdp-button--neutre"});
    }

    // Le dialogue est monté : libérer l'attente sans attendre la décision de l'utilisateur.
    if (typeof options.onAffiche === "function") {
      window.requestAnimationFrame(() => { Promise.resolve(options.onAffiche()).catch(console.error); });
    }

    return new Promise((resolve) => {
      let resolu = false, traitementEnCours = false;
      function fermer(valeur) {
        if (resolu || traitementEnCours) return;
        resolu = true;
        const encoreVisible = conteneur.isConnected;
        conteneur.remove();
        if(encoreVisible && focusAvant?.isConnected) focusAvant.focus({preventScroll:true});
        resolve(valeur || null);
      }

      configurations.forEach((configuration) => {
        const secondaire = configuration.style === "lcdp-button-secondary" || configuration.style === "lcdp-button--neutre";
        const bouton = configuration.modele?.cloneNode(true) || (secondaire ? modeleSecondaire : modelePrincipal).cloneNode(true);
        bouton.type = "button";
        if (configuration.modele) {
          if (configuration.variante) bouton.classList.add(configuration.variante);
          const libelle = bouton.querySelector("[data-lcdp-card-jour-label]") || bouton;
          libelle.textContent = configuration.label || "Valider";
          bouton.dataset.date = configuration.valeur === "autre" ? "" : configuration.valeur;
        } else {
          // Le gabarit et la couleur proviennent du bouton de référence.
          bouton.removeAttribute("data-lcdp-dialogue-action");
          bouton.textContent = configuration.label || "Valider";
          if (configuration.valeur === "abonnement" && configuration.style === "lcdp-button-accueil-blue") {
            bouton.classList.remove("lcdp-dialogue-ref__bouton--principal", "lcdp-button--foret", "lcdp-button-accueil-green");
            bouton.classList.add(configuration.style);
          }
        }
        if (configuration.carteMembre) {
          const carte = document.createElement("span");
          carte.className = "lcdp-box-card-membre lcdp-box-card-membre--choix";
          const nom = document.createElement("span");
          nom.className = "lcdp-box-card-membre__nom";
          nom.textContent = configuration.carteMembre.nom || "Coach";
          const information = document.createElement("span");
          information.className = "lcdp-box-card-membre__information";
          information.textContent = configuration.carteMembre.information || "";
          carte.append(nom,information);
          bouton.replaceChildren(carte);
          bouton.setAttribute("aria-label",configuration.label || nom.textContent);
        }
        bouton.dataset.lcdpDialogueValeur=configuration.valeur || "";
        bouton.disabled = configuration.disabled === true;
        if (configuration.motifRefus) bouton.setAttribute("aria-disabled", "true");

        bouton.addEventListener("click", async () => {
          if (bouton.disabled || resolu || traitementEnCours) return;
          if (configuration.motifRefus) {
            traitementEnCours = true;
            dialogue.inert = true;
            const terminer = configuration.attenteBouton ? commencerAttenteBoutonDate(bouton) : () => {};
            try {
              if (configuration.attenteBouton) await attendreRenduAttenteLocale();
              await afficherDialogueInformationPlanifier({titre: configuration.titreRefus || "Journée indisponible", message: configuration.motifRefus, libelleAction: "Fermer",onAffiche:terminer});
            } catch (erreur) {
              await afficherAlerteSuperposee(erreur.message || configuration.motifRefus,"orange",{onAffiche:terminer});
            } finally {
              terminer();
              dialogue.inert = false;
              traitementEnCours = false;
              bouton.focus({preventScroll: true});
            }
            return;
          }
          if (typeof configuration.ouvrir === "function") {
            // Le relais conserve la boîte cliquée et son spinner officiel
            // jusqu'au montage de la boîte suivante, sans masquer la page.
            traitementEnCours = true;
            let terminerAttenteBouton = () => {};
            if (configuration.attenteBouton) {
              terminerAttenteBouton = commencerAttenteBoutonDate(bouton);
            } else {
              bouton.disabled = true;
              carte.setAttribute("data-lcdp-attente-locale", "");
              carte.setAttribute("aria-busy", "true");
            }
            dialogue.tabIndex = -1;
            dialogue.focus({preventScroll:true});
            const onAffiche = () => {
              if (conteneur.isConnected) conteneur.remove();
              terminerAttenteBouton();
            };
            try {
              await attendreRenduAttenteLocale();
              await configuration.ouvrir(onAffiche);
            } catch (erreur) {
              await afficherAlerteSuperposee(erreur.message || "Impossible de poursuivre.", "orange", {onAffiche});
            } finally {
              onAffiche();
              traitementEnCours = false;
              fermer(configuration.valeur);
            }
            return;
          }
          if (typeof configuration.executer !== "function") {
            fermer(configuration.fermeture ? configuration.valeur : (configuration.valeur || configuration.label || true));
            return;
          }
          // La même boîte reste montée : l'objet seul passe en attente.
          traitementEnCours = true;
          bouton.disabled = true;
          carte.setAttribute("data-lcdp-attente-locale", "");
          carte.setAttribute("aria-busy", "true");
          dialogue.setAttribute("aria-label", "Enregistrement de votre accès");
          dialogue.tabIndex = -1;
          dialogue.focus({preventScroll:true});
          let resultat;
          try {
            await attendreRenduAttenteLocale();
            resultat = await configuration.executer();
            if (!resultat?.titre && typeof resultat?.transfertCommande !== "function") throw new Error("L’enregistrement de votre accès n’est pas confirmé.");
          } catch (erreur) {
            resultat = {titre:erreur?.profil === "information" ? "Information" : "Erreur",
              message:erreur?.message || "L’enregistrement de votre accès n’est pas confirmé.",
              profilDialogue:erreur?.profil === "information" ? "information" : "erreur",
              libelle:"Fermer",valeur:"erreur"};
          }
          // La garantie complète transmet la main à ABO-RÉZA, sans construire de résultat final dans PLANIFIER.
          if (typeof resultat.transfertCommande === "function") {
            const relayer = () => { traitementEnCours = false; fermer("transfert"); };
            try { await resultat.transfertCommande(relayer); }
            catch (erreur) { await afficherAlerteSuperposee(erreur.message || "Impossible d’ouvrir la commande.", "orange", {onAffiche:relayer}); }
            finally { relayer(); }
            return;
          }
          // Une confirmation, un refus ou une erreur utilise sa propre référence.
          // L'ancien dialogue de choix n'est jamais recyclé comme boîte de résultat.
          const onAffiche = () => conteneur.remove();
          let valeur = "erreur";
          try {
            valeur = await afficherDialogueInformationPlanifier({
              titre: resultat.titre,
              message: resultat.message,
              classe: resultat.classe || "",
              libelleAction: resultat.libelle || "Fermer",
              valeurAction: resultat.valeur || "confirme",
              profil: resultat.profilDialogue === "erreur" ? "erreur" : "information",
              actions: resultat.actions,
              annulable: Boolean(resultat.actions),
              onAffiche
            });
          } catch (erreur) {
            console.error("Affichage du résultat PLANIFIER :", erreur);
            await afficherAlerteSuperposee("La confirmation est indisponible. Consultez votre planning avant de réessayer.", "orange", {onAffiche});
          } finally {
            traitementEnCours = false;
            fermer(valeur);
          }
        });

        actions.appendChild(bouton);
      });

      const boutonFermeture = actions.querySelector('[data-lcdp-dialogue-valeur=""]');
      if (typeof options.preparer === "function") options.preparer({fermer,actions,dialogue});
      // La fermeture d'une Liste Card reste distincte des cartes de choix.
      if (boutonFermeture && !boutonFermeture.matches('[data-lcdp-card-jour]')) actions.appendChild(boutonFermeture);
      dialogue.addEventListener("click", (event) => {
        if (event.target === dialogue && options.fermetureLibre!==false) fermer(null);
      });
      dialogue.addEventListener("keydown",event=>{
        if(event.key==="Escape" && options.fermetureLibre!==false){
          event.preventDefault();event.stopPropagation();fermer(null);
        }
      });
      titre.tabIndex=-1;titre.focus({preventScroll:true});
    });
  }

  async function afficherChoixPlanifier(message, options = {}) {
    const conteneur = document.createElement("div");
    hoteDialoguesPlanifier().appendChild(conteneur);
    try {
      const reference = options.profil === "information-actions" ? "information-actions" : "choix";
      conteneur.appendChild(await chargerFragmentObjet(reference === "information-actions" ? "/HTMLBASE/02-dialogue-information-choix.html" : "/HTMLBASE/02-dialogue-question-choix.html"));
      const dialogue = conteneur.querySelector('[data-lcdp-dialogue-reference="' + reference + '"]');
      const titre = conteneur.querySelector("[data-lcdp-dialogue-titre]");
      const texte = conteneur.querySelector("[data-lcdp-dialogue-message]");
      const annuler = conteneur.querySelector('[data-lcdp-dialogue-action="annuler"]');
      const confirmer = conteneur.querySelector('[data-lcdp-dialogue-action="confirmer"]');
      if (!dialogue || !titre || !texte || !annuler || !confirmer) throw new Error("Structure CHOIX incomplète.");
      titre.textContent = options.titre || "Confirmation";
      window.LCDP_notificationsCommande.rendreMessage(texte, message);
      annuler.textContent = options.libelleAnnuler || "Annuler";
      confirmer.textContent = options.libelleConfirmer || "Confirmer";
      if (options.principalEnPremier === true) annuler.before(confirmer);
      dialogue.dataset.lcdpDialogueContext = "conteneur";
      if (typeof options.onAffiche === "function") {
        window.requestAnimationFrame(() => { Promise.resolve(options.onAffiche()).catch(console.error); });
      }
      return await new Promise(resolve => {
        let termine = false;
        const fermer = valeur => {
          if (termine) return;
          termine = true;
          conteneur.remove();
          resolve(valeur);
        };
        annuler.addEventListener("click", () => fermer(false), { once: true });
        confirmer.addEventListener("click", () => fermer(true), { once: true });
        dialogue.addEventListener("click", event => {
          if (event.target === dialogue) fermer(Object.prototype.hasOwnProperty.call(options, "fermetureFondValeur") ? options.fermetureFondValeur : false);
        });
        if (options.annulable === true) {
          dialogue.addEventListener("keydown", event => {
            if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              fermer(null);
            }
          });
        }
        titre.tabIndex=-1;titre.focus({preventScroll:true});
      });
    } catch (erreur) {
      conteneur.remove();
      throw erreur;
    }
  }

  async function afficherAlerteSuperposee(
    message,
    couleurBouton = "orange",
    options = {}
  ) {
    return afficherErreurPlanifier(message, { ...options, couleurBouton, superposition: true });
  }

  async function afficherErreurPlanifier(message, options = {}) {
    const superposition = options.superposition === true;
    const conteneur = superposition
      ? document.createElement("div")
      : document.getElementById("lcdp-lightbox-slot");
    if (!conteneur) return null;
    const focusInitial = document.activeElement;
    try {
      if (!superposition) conteneur.replaceChildren();
      conteneur.appendChild(await chargerFragmentObjet("/HTMLBASE/02-dialogue-reference-erreur.html"));
      const dialogue = conteneur.querySelector('[data-lcdp-dialogue-reference="erreur"]');
      const titre = conteneur.querySelector("[data-lcdp-dialogue-titre]");
      const texte = conteneur.querySelector("[data-lcdp-dialogue-message]");
      const bouton = conteneur.querySelector('[data-lcdp-dialogue-action="fermer"]');
      if (!dialogue || !titre || !texte || !bouton) throw new Error("Structure ERREUR PLANIFIER incomplète.");

      titre.textContent = options.titre || "Erreur";
      window.LCDP_notificationsCommande.rendreMessage(texte, message);
      if (options.lienInvitation === true) {
        const lien = document.createElement("a");
        lien.className = "lcdp-link-secondary";
        lien.href = construireUrlPublic("/ESPACE-PUBLIC/reglement-app.html");
        lien.target = "_blank"; lien.rel = "noopener noreferrer";
        lien.textContent = "Règlement de l'application — Invitation";
        texte.append(document.createElement("br"),lien);
      }
      bouton.textContent = options.libelleBouton || "Fermer";
      if (options.classe) dialogue.classList.add(options.classe);
      if (options.couleurBouton === "vert-plein-partage") {
        dialogue.classList.add("lcdp-planifier-partage-confirmation");
      }
      // Le bouton Fermer conserve le style du dialogue ERREUR officiel.

      if (superposition) hoteDialoguesPlanifier().appendChild(conteneur);
      if (typeof options.onAffiche === "function") {
        window.requestAnimationFrame(() => {
          Promise.resolve(options.onAffiche()).catch(console.error);
        });
      }

      return await new Promise(resolve => {
        let resolu = false;
        const fermer = valeur => {
          if (resolu) return;
          resolu = true;
          document.removeEventListener("keydown", gererClavier);
          if (superposition) conteneur.remove();
          else conteneur.replaceChildren();
          if (focusInitial?.isConnected && typeof focusInitial.focus === "function") {
            focusInitial.focus({ preventScroll: true });
          }
          resolve(valeur);
        };
        const gererClavier = event => {
          if (event.key === "Escape" && options.fermetureLibre !== false) {
            event.preventDefault();
            fermer(false);
          }
        };
        bouton.addEventListener("click", () => fermer(true), { once: true });
        dialogue.addEventListener("click", event => {
          if (event.target === dialogue && options.fermetureLibre !== false) fermer(false);
        });
        document.addEventListener("keydown", gererClavier);
        dialogue.tabIndex=-1;dialogue.focus({preventScroll:true});
      });
    } catch (erreur) {
      if (superposition) conteneur.remove();
      else conteneur.replaceChildren();
      throw erreur;
    }
  }

  function changerMois(etatCalendrier, delta) {
    const date = new Date(etatCalendrier.annee, etatCalendrier.mois - 1 + delta, 1);
    etatCalendrier.annee = date.getFullYear();
    etatCalendrier.mois = date.getMonth() + 1;
  }

  function moisPlanningIdentique(etatPlanning, borne) {
  if (!etatPlanning || !borne) return false;

    return (
      Number(etatPlanning.annee) === Number(borne.annee) &&
      Number(etatPlanning.mois) === Number(borne.mois)
    );
  }

  async function afficherAlerte(message, options = {}) {
    const slot = document.getElementById("lcdp-lightbox-slot");
    if (!slot) return null;
    // Le calendrier PLANIFIER est persistant : l'alerte reste superposée.
    if (slot.querySelector("[data-lcdp-box-calendrier-mois]")) {
      return afficherAlerteSuperposee(message, "orange", options);
    }
    return afficherErreurPlanifier(message, options);
  }

  async function ouvrirDialogueChamp(options) {
    const superposition = filtreParcOuvert;
    const conteneur = superposition ? document.createElement("div") : null;
    const slot = conteneur || document.getElementById("lcdp-lightbox-slot");

    if (!slot) return null;
    const fragment = await chargerDialogueFiltrePlanifier();
    slot.appendChild(fragment);

    const dialogue = slot.querySelector("[data-lcdp-box-dialogue-champ]");
    const titre = slot.querySelector("[data-lcdp-dialogue-champ-title]");
    const formulaire = slot.querySelector("[data-lcdp-dialogue-champ-form]");
    const zoneContent = slot.querySelector("[data-lcdp-dialogue-champ-content]");
    const erreur = slot.querySelector("[data-lcdp-dialogue-champ-error]");
    const boutonFermer = slot.querySelector("[data-lcdp-dialogue-champ-close]");
    const boutonAnnuler = slot.querySelector("[data-lcdp-dialogue-champ-cancel]");

    if (!dialogue || !titre || !formulaire || !zoneContent || !erreur || !boutonFermer) {
      throw new Error("Structure de dialogue champ incomplète.");
    }

    titre.textContent = options.titre || "";
    boutonAnnuler?.remove();
    boutonFermer.hidden=false;
    dialogue.dataset.lcdpDialogueContext="conteneur";
    for (const champ of options.champs || []) {
      zoneContent.appendChild(await creerChampDialogue(champ));
    }
    // Le dialogue complet apparaît en une seule fois (pas de flash du champ).
    if (conteneur) hoteDialoguesPlanifier().appendChild(conteneur);
    else document.getElementById("lcdp-lightbox-slot")?.replaceChildren(dialogue);

    return new Promise((resolve) => {
      let resolu = false;

      function fermer(valeur) {
        if (resolu) return;
        resolu = true;
        if (conteneur) conteneur.remove();
        else slot.innerHTML = "";
        resolve(valeur);
      }

      boutonFermer.addEventListener("click", () => fermer(null));


      dialogue.addEventListener("click", (event) => {
        if (event.target === dialogue) fermer(null);
      });

      formulaire.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (formulaire.dataset.lcdpVerificationEnCours === "true") return;

        erreur.hidden = true;
        erreur.textContent = "";

        const data = {};
        let champRequisManquant = false;

        (options.champs || []).forEach((champ) => {
          const input = formulaire.querySelector('[name="' + champ.name + '"]');
          const valeur = input ? String(input.value || "").trim() : "";

          if (champ.required && !valeur) {
            champRequisManquant = true;
          }

          data[champ.name] = valeur;
        });

        if (champRequisManquant) {
          erreur.textContent = "Merci de renseigner le champ demandé.";
          erreur.hidden = false;
          return;
        }

        if (typeof options.verifier === "function") {
          formulaire.dataset.lcdpVerificationEnCours = "true";
          const boutonValider = formulaire.querySelector('[type="submit"]');
          if (boutonValider) boutonValider.disabled = true;
          try {
            const message = await options.verifier(data);
            if (resolu) return;
            if (message) {
              erreur.textContent = String(message);
              erreur.hidden = false;
              return;
            }
          } catch (error) {
            if (resolu) return;
            erreur.textContent = error?.message || "Vérification momentanément indisponible.";
            erreur.hidden = false;
            return;
          } finally {
            delete formulaire.dataset.lcdpVerificationEnCours;
            if (boutonValider) boutonValider.disabled = false;
          }
        }
        fermer(data);
      });

      const premierInput = formulaire.querySelector("input, textarea, select");
      if (premierInput) premierInput.focus();
    });
  }

  async function creerChampDialogue(configurationChamp) {
    const fragment = await chargerFragmentObjet("/HTMLBASE/03-champ-formulaire.html");

    const champ = fragment.querySelector("[data-lcdp-box-champ-formulaire]");
    const zoneLabel = fragment.querySelector("[data-lcdp-champ-label-zone]");
    const zoneControl = fragment.querySelector("[data-lcdp-champ-control]");

    if (!champ || !zoneLabel || !zoneControl) {
      throw new Error("Structure champ formulaire incomplète.");
    }

    const label = document.createElement("label");
    label.className = "lcdp-box-champ-formulaire__label";
    label.setAttribute("for", configurationChamp.id);
    label.textContent = configurationChamp.label || "";

    const input = document.createElement("input");
    input.id = configurationChamp.id;
    input.name = configurationChamp.name;
    input.type = configurationChamp.type || "text";
    input.required = configurationChamp.required === true;
    input.value = configurationChamp.value || "";
    if (configurationChamp.placeholder) input.placeholder = configurationChamp.placeholder;

    if (configurationChamp.inputmode) {
      input.inputMode = configurationChamp.inputmode;
    }

    if (configurationChamp.autocomplete) {
      input.autocomplete = configurationChamp.autocomplete;
    }

    zoneLabel.appendChild(label);
    zoneControl.appendChild(input);

    return champ;
  }

  async function initialiserBandeau(identiteSeule = false) {
    const slot = document.getElementById("lcdp-bandeau-slot");

    if (!slot) return;

    slot.innerHTML = "";

    const bandeau = await chargerFragmentMembre("/ESPACE-MEMBRE/box-bandeau-nav-membre.html");
    slot.appendChild(bandeau);
    appliquerRoutesSite(slot);

    if (identiteSeule) return;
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

  const chargementsConstructeurFiche = new Map();

  function constructeurFicheComplet() {
    const constructeur = window.LCDP_FicheParc;
    return constructeur && [
      "chargerFicheParc", "monterDansConteneur", "rendreDansConteneur",
      "rendrePlanningDansConteneur", "rendreCarteDansConteneur", "ouvrirDialoguePartageEmails"
    ].every(nom => typeof constructeur[nom] === "function");
  }

  async function chargerConstructeurFicheParc() {
    if (constructeurFicheComplet()) return window.LCDP_FicheParc;
    // Ne pas accepter un ancien module simplement parce que l'objet existe.
    await chargerScriptPublicUneFois("/ESPACE-PUBLIC/fiche-parc.js");
    if (!constructeurFicheComplet()) {
      await chargerScriptPublicUneFois("/ESPACE-PUBLIC/fiche-parc.js", true);
    }
    if (!constructeurFicheComplet()) {
      throw new Error("La carte n’a pas pu être chargée. Vous pouvez revenir à la liste des parcs.");
    }
    return window.LCDP_FicheParc;
  }

  function chargerScriptPublicUneFois(chemin, forcer = false) {
    const cle = chemin + (forcer ? ":actualisation" : ":normal");
    if (chargementsConstructeurFiche.has(cle)) return chargementsConstructeurFiche.get(cle);
    // Le moteur du diaporama appartient au domaine membre, la fiche au domaine public.
    const urlScript = chemin.startsWith("/ESPACE-MEMBRE/")
      ? construireUrlMembre(chemin)
      : construireUrlPublic(chemin);
    const src = urlScript;
    const promesse = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      let termine = false;
      const finir = (erreur) => {
        if (termine) return;
        termine = true;
        window.clearTimeout(delai);
        script.onload = null;
        script.onerror = null;
        if (erreur) { script.remove(); reject(erreur); }
        else resolve();
      };
      const delai = window.setTimeout(() => finir(new Error(
        "Le chargement de la carte prend trop de temps. Réessayez ou revenez à la liste."
      )), 20000);
      script.src = src;
      script.defer = true;
      script.dataset.lcdpScriptPublic = chemin;
      script.onload = () => finir();
      script.onerror = () => finir(new Error(
        "Impossible de charger la carte. Réessayez ou revenez à la liste."
      ));
      document.body.appendChild(script);
    });
    chargementsConstructeurFiche.set(cle, promesse);
    promesse.then(() => {
      const pret = chemin.startsWith("/ESPACE-MEMBRE/")
        ? typeof window.LCDP_CARTE_DIAPORAMA?.rendreCarteDansConteneur === "function"
        : constructeurFicheComplet();
      if (!pret) chargementsConstructeurFiche.delete(cle);
    }, () => chargementsConstructeurFiche.delete(cle));
    return promesse;
  }

  async function chargerFragmentObjet(chemin) {
    const reponse = await fetch(construireUrlObjet(chemin), {
      signal: AbortSignal.timeout(12000),
      method: "GET",
      credentials: "omit",
      cache: "no-cache"
    });

    if (!reponse.ok) {
      throw new Error("Fragment OBJET introuvable : " + chemin);
    }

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

    if (!reponse.ok) {
      throw new Error("Fragment membre introuvable : " + chemin);
    }

    const html = await reponse.text();
    const template = document.createElement("template");
    template.innerHTML = html.trim();

    return template.content.cloneNode(true);
  }

  function chargerScriptMembreUneFois(chemin) {
    const src = construireUrlMembre(chemin);

    if (document.querySelector('script[data-lcdp-script="' + chemin + '"]')) {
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

  function obtenirZoneListe() {
    return document.querySelector("[data-lcdp-liste-card-list]");
  }

  function obtenirZoneMessageListe() {
    return document.querySelector("[data-lcdp-liste-card-message]");
  }

  function afficherChargementListe(message) {
    const zoneListe = obtenirZoneListe();

    if (zoneListe) zoneListe.innerHTML = "";

    afficherMessageListe(message || "Chargement...", "information");
  }

  function afficherErreurListe(message) {
    const zoneListe = obtenirZoneListe();

    if (zoneListe) zoneListe.innerHTML = "";

    afficherMessageListe(message, "erreur");
  }

  function afficherMessageListe(message, type) {
    const zoneMessage = obtenirZoneMessageListe();

    if (!zoneMessage) return;

    zoneMessage.hidden = false;
    zoneMessage.textContent = message || "";
    zoneMessage.dataset.lcdpMessageType = type || "information";
  }

  function masquerMessageListe() {
    const zoneMessage = obtenirZoneMessageListe();

    if (!zoneMessage) return;

    zoneMessage.hidden = true;
    zoneMessage.textContent = "";
    delete zoneMessage.dataset.lcdpMessageType;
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

  function construireUrlImageParc(parc) {
    const departement = nettoyerDepartement(parc?.dptmt || parc?.departement || "");
    const dossierParc = normaliserNomParcPourChemin(parc?.nom || parc?.nomparc || "");

    if (!departement || !dossierParc) {
      return construireUrlObjet(DOSSIER_IMAGES_PARC_OBJET + "/parc-defaut.webp");
    }

    return construireUrlObjet(
      DOSSIER_IMAGES_PARC_OBJET +
      "/" + encodeURIComponent(departement) +
      "/" + encodeURIComponent(dossierParc) +
      "/" + NOM_IMAGE_CARD_PARC
    );
  }

  // Nom réel du parc : ne pas inventer « Parc de » et ne jamais doubler le
  // numéro de département dans les titres visibles. Les chemins d'images restent inchangés.
  function nomParcAfficheMembre(valeur) {
    const brut = String(valeur || '').trim();
    return (/^parc\s+(?:de|du|des)\s+|^parc\s+d[’']/i.test(brut) ? brut : 'Parc de ' + (brut.replace(/^parc\s*/i, '') || 'nom inconnu')).toLocaleUpperCase('fr-FR');
  }
  function nomParcAvecDepartementPlanifier(parc) {
    const code = String(parc?.dptmt || parc?.departement || '').trim();
    let nom = String(parc?.nom || parc?.nomparc || 'Parc').trim() || 'Parc';
    if (code && /^\d{2,3}$/.test(code)) {
      const suffixe = new RegExp('(?:\\s*[-–—]\\s*|\\s*\\()' + code + '\\)?\\s*$', 'i');
      nom = nom.replace(suffixe, '').trim() || nom;
    }
    // Règle commune de présentation : le nom du parc est toujours en majuscules,
    // même si une réponse intermédiaire ne respecte pas la casse de public.parcs.nom.
    return nomParcAfficheMembre(nom) + (code ? ' (' + code + ')' : '');
  }

  function normaliserNomParcPourChemin(valeur) {
    return String(valeur || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .replace(/_+/g, "_");
  }

  function redirigerConnexionMembre(motif) {
    masquerAttenteListeParcs();
    const separateur = PAGE_CONNEXION_MEMBRE.includes("?") ? "&" : "?";

    window.location.href =
      PAGE_CONNEXION_MEMBRE +
      separateur +
      "source=" +
      encodeURIComponent(SOURCE_PAGE) +
      "&session=" +
      encodeURIComponent(motif || "inactive");
  }

  function nettoyerEmail(value) {
    return String(value || "")
      .trim()
      .toLowerCase();
  }

  function emailValide(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || ""));
  }

  function nettoyerDepartement(valeur) {
    const departement = String(valeur || "")
      .trim()
      .toUpperCase()
      .replace(/\s+/g, "");

    if (/^[1-9]$/.test(departement)) {
      return "0" + departement;
    }

    return departement;
  }

  function initialiserDescriptionResponsiveCardParc() {
    const actualiser = () => actualiserDescriptionsCardParc();

    if (
      typeof MEDIA_DESCRIPTION_CARD_PARC_TABLETTE_DESKTOP.addEventListener ===
      "function"
    ) {
      MEDIA_DESCRIPTION_CARD_PARC_TABLETTE_DESKTOP.addEventListener(
        "change",
        actualiser
      );
      return;
    }

    MEDIA_DESCRIPTION_CARD_PARC_TABLETTE_DESKTOP.addListener(actualiser);
  }

  function longueurDescriptionCardParc() {
    return MEDIA_DESCRIPTION_CARD_PARC_TABLETTE_DESKTOP.matches ? 140 : 100;
  }

  function actualiserDescriptionsCardParc() {
    const longueurMax = longueurDescriptionCardParc();

    document
      .querySelectorAll("[data-lcdp-card-parc-description]")
      .forEach((texte) => {
        const descriptionComplete = String(
          texte.dataset.lcdpDescriptionComplete || ""
        );

        rendreDescriptionCardParc(
          texte,
          nettoyerTexteCourt(
            descriptionComplete,
            texte.dataset.lcdpDiaporamaExtrait === "true" ? 75 : longueurMax
          )
        );
        texte.hidden = !descriptionComplete;
      });
  }

  function rendreDescriptionCardParc(texte, description) {
    if (!texte) return;

    let contenu = texte.querySelector(
      "[data-lcdp-card-parc-description-texte]"
    );
    let icone = texte.querySelector(
      "[data-lcdp-card-parc-description-icone]"
    );

    if (!contenu) {
      contenu = document.createElement("span");
      contenu.dataset.lcdpCardParcDescriptionTexte = "";
      texte.prepend(contenu);
    }

    if (!icone) {
      icone = document.createElement("img");
      icone.className = "lcdp-box-card-parc__description-icone";
      icone.dataset.lcdpCardParcDescriptionIcone = "";
      icone.alt = "";
      icone.width = 15;
      icone.height = 15;
      icone.decoding = "async";
      icone.draggable = false;
      icone.setAttribute("aria-hidden", "true");
      texte.appendChild(icone);
    }

    contenu.textContent = description || "";
    icone.src = construireUrlObjet(
      "/IMAG/PICTO/picto-presentation.svg"
    );
    icone.hidden = !description;
  }

  function nettoyerTexteDescription(valeur) {
    return String(valeur || "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function nettoyerTexteCourt(valeur, longueurMax) {
    const texte = nettoyerTexteDescription(valeur);

    if (!texte) return "";

    if (texte.length <= longueurMax) return texte;

    return texte.slice(0, Math.max(0, longueurMax - 1)).trim() + "…";
  }

  function construireDateIso(annee, mois, jour) {
    return [
      String(annee).padStart(4, "0"),
      String(mois).padStart(2, "0"),
      String(jour).padStart(2, "0")
    ].join("-");
  }

  function dateAujourdhuiIso() {
    return extraireDateFranceReservation(new Date().toISOString());
  }

  function formaterMoisAnnee(annee, mois) {
    const date = new Date(Date.UTC(annee, mois - 1, 1, 12));

    return date.toLocaleDateString("fr-FR", {
      timeZone: "Europe/Paris",
      month: "long",
      year: "numeric"
    });
  }

  function formaterDateFr(dateIso) {
    if (!dateIso) return "";

    const date = new Date(dateIso + "T12:00:00Z");

    if (Number.isNaN(date.getTime())) return dateIso;

    return date.toLocaleDateString("fr-FR", {
      timeZone: "Europe/Paris",
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric"
    });
  }

  function formaterHeureAffichee(heure) {
    return String(heure || "").replace(":", "h");
  }

  function construireLibelleJour(dateIso, ouvert) {
    const date = new Date(dateIso + "T12:00:00Z");
    const libelleDate = Number.isNaN(date.getTime())
      ? dateIso
      : date.toLocaleDateString("fr-FR", {
          timeZone: "Europe/Paris",
          weekday: "long",
          day: "numeric",
          month: "long",
          year: "numeric"
        });

    return libelleDate + (ouvert ? " disponible" : " indisponible");
  }


  // Référentiel visuel unique pour le filtre, les créneaux et la confirmation.
  function definitionsAutorisationsPlanifier() {
    return [
      ["duo", "DUO SEUL", "🧑‍🤝‍🧑"],
      ["famille", "+ FAMILLE", "🏠"],
      ["coach", "+ COACH", "🏋️"],
      ["famille-coach", "TOUS", "🌟"]
    ];
  }

  function creerPictoAutorisationPlanifier(type) {
    const definition = definitionsAutorisationsPlanifier().find(item => item[0] === type);
    if (!definition) return null;
    const icone = document.createElement("span");
    icone.className = "lcdp-planifier-filtre-categorie__picto";
    icone.textContent = definition[2];
    icone.setAttribute("aria-hidden", "true");
    return icone;
  }

  function ajouterPictosAutorisationsPlanifier(conteneur, autorisation) {
    const types = ["duo",
      ...(autorisation === "coach" || autorisation === "famille-coach" ? ["coach"] : []),
      ...(autorisation === "famille" || autorisation === "famille-coach" ? ["famille"] : [])];
    conteneur.append(" (" + types.map(type => type.toUpperCase()).join(", ") + ")");
    for (const type of types) {
      const picto = creerPictoAutorisationPlanifier(type);
      conteneur.append(" ", picto);
    }
  }

  function determinerAutorisationPlage(plage) {
    // La présence de DUO n'affecte pas la couleur : seul compte le droit
    // supplémentaire d'accueillir des invités FAMILLE et/ou COACH.
    const categories = Array.isArray(plage?.categories)
      ? plage.categories.map(valeur => String(valeur || "").trim().toUpperCase())
      : [];
    const famille = categories.includes("FAMILLE");
    const coach = categories.includes("COACH");
    if (famille && coach) return "famille-coach";
    if (famille) return "famille";
    if (coach) return "coach";
    return "duo";
  }

  function appliquerVisibiliteCategorie(slot, autorisation) {
    // Conserver la place du segment dans la grille pour ne pas déplacer les autres plages.
    slot.classList.toggle("lcdp-planifier-plage--masquee", autorisation !== "duo" && !filtresAccesPlanifier.has(autorisation));
  }

  function appliquerRenduPlageLecture(slot, nomPlage, plage) {
    const plageOuverte = plage && plage.ouverte === true;
    if (!plageOuverte) {
      // Conserver un contour très léger : les cinq plages restent repérables.
      slot.classList.add("lcdp-planifier-plage--non-ouverte");
      slot.setAttribute("data-lcdp-tooltip", construireTitrePlagePlanning(nomPlage, null));
      return;
    }
    slot.classList.remove("lcdp-planifier-plage--masquee");
    const autorisation = determinerAutorisationPlage(plage);
    slot.classList.add("lcdp-planifier-plage--" + autorisation);
    slot.dataset.autorisation = autorisation;
    appliquerVisibiliteCategorie(slot, autorisation);
    const largeurJauge = normaliserLargeurJauge(plage?.jauge);
    if (largeurJauge > 0) {
      slot.classList.add("lcdp-box-card-jour-in-calendrier-mois__slot--avec-jauge");
      slot.classList.add("lcdp-planifier-jauge--" + largeurJauge);
    }
    slot.setAttribute("data-lcdp-tooltip", construireTitrePlagePlanning(nomPlage, plage));
  }

  function normaliserLargeurJauge(value) {
    const largeur = Number(value);

    if (![0, 60, 80, 100].includes(largeur)) {
      return 0;
    }

    return largeur;
  }

  function construireTitrePlagePlanning(nomPlage, plage) {
    const numero = String(nomPlage || "").replace("plage", "");

    if (!plage || plage.ouverte !== true) {
      return "Plage " + numero + " fermée";
    }

    const categories = Array.isArray(plage.categories)
      ? plage.categories
      : [];

    const libellesCategories = categories.map((categorie) => {
      if (categorie === "DUO") return "Duo";
      if (categorie === "COACH") return "Coach";
      if (categorie === "FAMILLE") return "Famille";
      return String(categorie || "");
    }).filter(Boolean);

    const morceaux = [
      "Plage " + numero,
      plage.debut && plage.fin
        ? plage.debut + "–" + plage.fin
        : "horaire ouvert",
      libellesCategories.length
        ? libellesCategories.join(" + ")
        : "ouverte"
    ];

    if (plage.privatisation) {
      morceaux.push("privatisation");
    }

    const ratio = Number(plage.ratio);

    if (Number.isFinite(ratio) && ratio >= 0) {
      morceaux.push(
        "occupation " + Math.round(ratio * 100) + " %"
      );
    }

    return morceaux.join(" · ");
  }

  function normaliserCouleurClasse(couleur) {
    const valeur = String(couleur || "gris_clair")
      .trim()
      .toLowerCase()
      .replaceAll("_", "-");

    if (
      [
        "gris-moyen",
        "bleu-clair",
        "bleu-fonce",
        "violet",
        "orange-clair",
        "orange-fonce",
        "vert",
        "orange",
        "rouge-clair",
        "rouge",
        "gris-fonce",
        "gris-clair"
      ].includes(valeur)
    ) {
      return valeur;
    }

    if (valeur === "fonce") return "gris-fonce";
    return "gris-clair";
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

  function nettoyerBaseUrl(value) {
    return String(value || "").replace(/\/+$/, "");
  }

  function buildUrl(base, path) {
    return nettoyerBaseUrl(base) + "/" + String(path || "").replace(/^\/+/, "");
  }
})();
