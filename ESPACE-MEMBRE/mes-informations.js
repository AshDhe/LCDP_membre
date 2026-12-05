(() => {
  "use strict";

  const CONFIG_PAGE = window.SITE_CONFIG || {};
  const SOURCE_PAGE = "mes-informations";

  const ENDPOINT_MON_COMPTE_MEMBRE = construireEndpointApi(
    "workerMonCompteMembreUrl",
    "WORKER_MON_COMPTE_MEMBRE_URL",
    "mon-compte-membre-api"
  );

  // Source de repli du téléphone enregistré lors de la demande de DA : membres.tel.
  const ENDPOINT_DA_MEMBRE_COMPTE = construireEndpointApi(
    "workerDaMembreUrl",
    "WORKER_DA_MEMBRE_URL",
    "da-membre-api"
  );

  const ENDPOINT_ABONNEMENTS_COMPTE = construireEndpointApi(
    "workerAboMembreUrl", "WORKER_ABO_MEMBRE_URL", "abo-membre-api"
  );

  const ENDPOINT_PLANNING_COMPTE = construireEndpointApi(
    "workerPlanningMembreUrl", "WORKER_PLANNING_MEMBRE_URL", "planning-membre-api"
  );

  const ENDPOINT_INVITER_MEMBRE = construireEndpointApi(
    "workerInviterMembreUrl",
    "WORKER_INVITER_MEMBRE_URL",
    "inviter-membre-api"
  );

  const ENDPOINT_MAJ_EMAIL_MEMBRE = construireEndpointApi(
    "workerMajEmailMembreUrl",
    "WORKER_MAJ_EMAIL_MEMBRE_URL",
    "maj-email-membre-api"
  );

  const ENDPOINT_MAJ_PARRAIN_MEMBRE = construireEndpointApi(
    "workerMajParrainMembreUrl",
    "WORKER_MAJ_PARRAIN_MEMBRE_URL",
    "maj-parrain-membre-api"
  );

  const ENDPOINT_MAJ_DEPARTEMENT_MEMBRE = construireEndpointApi(
    "workerMajDepartementMembreUrl",
    "WORKER_MAJ_DEPARTEMENT_MEMBRE_URL",
    "maj-dptmt-membre-api"
  );

  const PAGE_CONNEXION_MEMBRE = construireUrlPublic("/ESPACE-PUBLIC/connexion-membre.html");

  const fragmentsObjetCompte = new Map();
  let pageInitialisee = false;
  let redirectionCompteEnCours = false;
  let emailMembreActuel = "";

  const PAGE_POINTS_MEMBRE = construireUrlMembre("/ESPACE-MEMBRE/mes-points.html");
  // Affichage suspendu pour tous les membres. Les calculs et journaux restent actifs.
  const AFFICHAGE_POINTS_COMPTE_ACTIF = false;

  function autoriserAffichagePointsCompte() {
    return AFFICHAGE_POINTS_COMPTE_ACTIF;
  }
  const PAGE_ABONNEMENT_MEMBRE = construireUrlMembre("/ESPACE-MEMBRE/abonnement-membre.html");
  const PAGE_FACTURES_MEMBRE = construireUrlMembre("/ESPACE-MEMBRE/mes-factures-membre.html");

  let compteMembreActuel = null;
  let fermetureCompteEnCours = false;
  let versionChargementAbonnementsCompte = 0;
  let promesseChargementDiginumCompte = null;

  const champsCompte = [
    {
      section: "Mon compte",
      id: "champ-nom-membre",
      name: "nom",
      label: "Nom",
      type: "text",
      key: "nom"
    },
    {
      section: "Mon compte",
      id: "champ-prenom-membre",
      name: "prenom",
      label: "Prénom",
      type: "text",
      key: "prenom"
    },
    {
      section: "Mon compte",
      id: "champ-membre-depuis",
      name: "membreDepuisAffichage",
      label: "Inscription",
      type: "text",
      key: "membreDepuisAffichage"
    },
    {
      section: "Mon compte",
      id: "champ-alias-membre",
      name: "alias",
      label: "Alias",
      type: "text",
      key: "alias",
      action: {
        id: "modifier-alias-membre",
        texte: "Modifier l'alias",
        mode: "picto"
      }
    },
    {
      section: "Mon compte",
      id: "champ-majorite-membre",
      name: "majoriteAffichage",
      label: "Majorité",
      type: "text",
      key: "majoriteAffichage",
      action: {
        id: "modifier-majorite-membre",
        texte: "Modifier votre majorité",
        mode: "picto",
        pictoRouge: true,
        securite: true
      }
    },
    {
      section: "Sécurité du compte",
      id: "champ-email-membre",
      name: "email",
      label: "E-mail",
      type: "email",
      key: "email",
      action: {
        id: "modifier-email-membre",
        texte: "Modifier l'e-mail",
        mode: "picto",
        pictoRouge: true
      }
    },
    {
      section: "Sécurité du compte",
      id: "champ-code-a-membre",
      name: "codeAAffichage",
      label: "CODA",
      type: "text",
      key: "codeAAffichage",
      action: {
        id: "modifier-code-a-membre",
        texte: "Modifier le CODA",
        mode: "picto",
        pictoRouge: true
      }
    },
    {
      section: "Sécurité du compte",
      id: "champ-code-r-membre",
      name: "codeRAffichage",
      label: "CODR",
      type: "text",
      key: "codeRAffichage",
      action: {
        id: "modifier-code-r-membre",
        texte: "Demander la modification du CODR",
        mode: "picto",
        pictoRouge: true
      }
    },
    {
      section: "Sécurité du compte",
      id: "champ-geolocalisation-membre",
      name: "geolocalisationAffichage",
      label: "Géolocalisation",
      type: "text",
      key: "geolocalisationAffichage",
      action: {id:"modifier-geolocalisation-membre",texte:"Mettre à jour votre autorisation de géolocalisation",mode:"picto",pictoRouge:true}
    },
    {
      section: "Sécurité du compte",
      id: "champ-telephone-membre",
      name: "telephoneAffichage",
      label: "Numéro de téléphone",
      type: "tel",
      key: "telephoneAffichage",
      action: {
        id: "modifier-telephone-membre",
        texte: "Modifier le numéro de téléphone",
        mode: "picto",
        neutre: true
      }
    },
    {
      section: "Club",
      id: "champ-statut-membre",
      name: "statutAffichage",
      label: "Membre",
      type: "text",
      key: "statutAffichage"
    },
    {
      section: "Club",
      id: "champ-departement-membre",
      name: "departementAffichage",
      label: "Département",
      type: "text",
      key: "departementAffichage",
      action: {
        id: "modifier-departement-membre",
        texte: "Modifier le département",
        mode: "picto"
      }
    },
    {
      section: "Club",
      id: "champ-da-membre",
      name: "daAffichage",
      label: "Droit d’abonnement (DA)",
      type: "text",
      key: "daAffichage"
    },
    {
      section: "Club",
      id: "champ-points-club-membre",
      name: "pointsClubAffichage",
      label: "Points club",
      type: "text",
      key: "pointsClubAffichage",
      action: {
        id: "voir-mes-points",
        texte: "Voir mes points"
      },
      badge: {
        id: "badge-points-club-membre",
        type: "points"
      }
    },
    {
      section: "Règlement",
      id: "champ-reglement-club",
      name: "reglementClubAffichage",
      label: "Règlement du club",
      type: "text",
      key: "reglementClubAffichage",
      lien: {
        texteLien: "Lire",
        href: "/ESPACE-PUBLIC/reglement-club.html"
      }
    },
    {
      section: "Règlement",
      id: "champ-reglement-application",
      name: "reglementApplicationAffichage",
      label: "Règlement de l’application",
      type: "text",
      key: "reglementApplicationAffichage",
      lien: {
        texteLien: "Lire",
        href: "/ESPACE-PUBLIC/reglement-app.html"
      }
    },
    {
      section: "Règlement",
      id: "champ-cgv-membre",
      // Champ conservé, temporairement exclu de la construction de Mon compte.
      masque: true,
      name: "cgvAffichage",
      label: "CGV en cours d’application",
      type: "text",
      key: "cgvAffichage",
      lien: {
        texteLien: "Lire",
        href: "/ESPACE-MEMBRE/cgv-lcdp.html",
        espace: "membre",
        sansValeur: true
      }
    },
    {
      section: "IBAN",
      id: "champ-iban-membre",
      name: "iban",
      label: "Numéro IBAN",
      type: "text",
      key: "iban",
      action: {
        id: "modifier-iban-membre",
        texte: "Modifier l'IBAN",
        mode: "picto",
        champ: "iban",
        pictoRouge: true
      }
    },
    {
      section: "IBAN",
      id: "champ-swift-membre",
      name: "swift",
      label: "Code BIC / SWIFT",
      type: "text",
      key: "swift",
      action: {
        id: "modifier-swift-membre",
        texte: "Modifier le SWIFT",
        mode: "picto",
        champ: "swift",
        pictoRouge: true
      }
    },
    {
      section: "IBAN",
      id: "champ-rib-membre",
      name: "rib",
      label: "Titulaire du compte",
      type: "text",
      key: "rib",
      action: {
        id: "modifier-rib-membre",
        texte: "Modifier le nom du titulaire",
        mode: "picto",
        champ: "rib",
        pictoRouge: true
      }
    },
    {
      section: "Adresse de facturation",
      id: "champ-adresse1-membre",
      name: "adresse1",
      label: "Numéro et voie",
      type: "text",
      key: "adresse1",
      action: {
        id: "modifier-adresse1-membre",
        texte: "Modifier l'adresse de facturation",
        mode: "picto",
        pictoRouge: true
      }
    },
    {
      section: "Adresse de facturation",
      id: "champ-adresse2-membre",
      name: "adresse2",
      label: "Code postal et ville",
      type: "text",
      key: "adresse2",
      action: {
        id: "modifier-adresse2-membre",
        texte: "Modifier l'adresse de facturation",
        mode: "picto",
        pictoRouge: true
      }
    },
    {
      section: "Adresse de facturation",
      id: "champ-adresse3-membre",
      name: "adresse3",
      label: "Complément (facultatif)",
      type: "text",
      key: "adresse3",
      action: {
        id: "modifier-adresse3-membre",
        texte: "Modifier l'adresse de facturation",
        mode: "picto",
        pictoRouge: true
      }
    }
  ];

  // Position propre à cette entrée de l'historique, y compris sans cache de page.
  const cleScrollCompte = "lcdpCompteScroll";
  function lireScrollCompte() {
    const main = document.querySelector(".lcdp-site-page > .lcdp-site-main");
    return { x: window.scrollX, y: window.scrollY, main: main?.scrollTop || 0 };
  }
  function restaurerScrollCompte(position) {
    if (!position) return;
    const main = document.querySelector(".lcdp-site-page > .lcdp-site-main");
    window.scrollTo(position.x, position.y);
    if (main) main.scrollTop = position.main;
  }
  function memoriserScrollCompte() {
    if (!document.body.classList.contains("lcdp-compte-pret")) return;
    try {
      history.replaceState({ ...history.state, [cleScrollCompte]: lireScrollCompte() }, "");
    } catch (error) {
      console.warn("Position Mon compte non mémorisée :", error);
    }
  }
  window.addEventListener("pagehide", memoriserScrollCompte);
  window.addEventListener("pageshow", event => {
    if (event.persisted) {
      const position = history.state?.[cleScrollCompte];
      requestAnimationFrame(() => restaurerScrollCompte(position));
    }
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialiserPage);
  } else {
    initialiserPage();
  }

  async function initialiserPage() {
    if (pageInitialisee || !document.getElementById("lcdp-mes-informations-slot")) return;
    pageInitialisee = true;

    try {
      performance.mark("lcdp-compte-debut");
      // Le GET authentifié et les ressources visuelles se chargent en parallèle.
      void initialiserFooter().catch(error => console.error("Footer Mon compte :", error));
      const [compte] = await Promise.all([
        recupererCompteMembre(),
        initialiserFormulaireInformations(),
        initialiserBandeau(),
        window.LCDP_compteRessources?.styles || Promise.resolve(),
        window.LCDP_compteRessources?.controle || Promise.resolve()
      ]);
      if (!compte || redirectionCompteEnCours) return;
      chargerCompteMembre(compte);
      if (performance.getEntriesByType("navigation")[0]?.type === "back_forward") {
        const position = history.state?.[cleScrollCompte];
        requestAnimationFrame(() => restaurerScrollCompte(position));
      }
      performance.mark("lcdp-compte-pret");
      performance.measure("lcdp-compte-initialisation", "lcdp-compte-debut", "lcdp-compte-pret");
      const url = new URL(window.location.href);
      if (url.searchParams.get("mode") === "rouvrir") {
        url.searchParams.delete("mode");
        window.history.replaceState(window.history.state, "", url.href);
        // Ne jamais déclencher la fermeture à partir d'une URL de réouverture.
        if (lireEtatFermetureCompte(compteMembreActuel) === "suspendu") {
          await gererFermetureCompte();
        }
      }
    } catch (error) {
      console.error("Erreur mes informations membre :", error);
      // L'alerte doit rester accessible en cas d'erreur, sans masque de chargement.
      terminerAttenteCompte();
      await afficherAlerte(error.message || "Erreur technique. Merci de réessayer.");
    }
  }

  function terminerAttenteCompte() {
    if (redirectionCompteEnCours) return;
    document.documentElement.classList.add("lcdp-compte-pret");
    document.body.classList.add("lcdp-compte-pret");
    document.getElementById("lcdp-mon-compte-attente-initiale")?.remove();
  }

  async function initialiserFormulaireInformations() {
    performance.mark("lcdp-compte-formulaire-debut");
    await (window.LCDP_compteRessources?.formulaire || attendreCreateurFormulaire());

    const form = await window.LCDP_creerFormulaire("lcdp-mes-informations-slot", {
      id: "form-mes-informations-membre",
      ariaLabel: "Informations du compte membre",
      mode: "lecture",
      titre: "",
      sousTitre: "",
      champs: champsCompte.filter(champ => !champ.masque).map((champ) => ({
        id: champ.id,
        name: champ.name,
        label: champ.label,
        type: champ.type || "text",
        className: champ.name === "email" ? "lcdp-box-card-email" :
          ["nom", "prenom"].includes(champ.name) ? "lcdp-box-card-identite" : ""
      }))
    });

    if (!form) {
      throw new Error("Formulaire mes informations introuvable.");
    }

    // Le formulaire est le conteneur ; chaque rubrique utilise la boîte formulaire existante.
    form.classList.remove("lcdp-box-formulaire");
    form.classList.add("lcdp-box-formulaire-page__inner", "lcdp-box-formulaire--lecture-compacte");

    const titreFormulaire = form.querySelector("[data-lcdp-formulaire-title]");
    if (titreFormulaire) {
      titreFormulaire.textContent = "";
      titreFormulaire.hidden = true;
    }

    const sousTitreFormulaire = form.querySelector("[data-lcdp-formulaire-subtitle], [data-lcdp-formulaire-sous-titre]");
    if (sousTitreFormulaire) {
      sousTitreFormulaire.textContent = "";
      sousTitreFormulaire.hidden = true;
    }

    const zoneActions = form.querySelector("[data-lcdp-formulaire-actions]");
    if (zoneActions) {
      zoneActions.hidden = true;
    }

    ajouterTitresSectionsCompte();

    champsCompte.forEach((champ) => {
      const input = document.getElementById(champ.id);

      if (input) {
        if ("readOnly" in input) {
          input.readOnly = true;
        }

        input.value = "Chargement...";
        if (/^adresse[123]$/.test(champ.name)) {
          input.setAttribute("aria-label", champ.label);
          input.closest("[data-lcdp-box-champ-formulaire]")?.querySelector("[data-lcdp-champ-label-zone]")?.remove();
        }
      }

      marquerChampLectureSeuleInfo(champ.id);

      if (champ.action) {
        ajouterBoutonModificationApresChamp(champ.id, champ.action);
      }

      if (champ.badge) {
        ajouterBadgeInformationDansChamp(champ.id, champ.badge);
      }

      if (champ.lien) {
        ajouterLienInformationApresChamp(champ.id, champ.lien);
      }
    });

    ajouterActionsAdresseFacturation();
    initialiserActionsModification();
    initialiserZoneSelfie();
    structurerSectionsCompte(form);
    const champPoints = document.getElementById("champ-points-club-membre")?.closest("[data-lcdp-box-champ-formulaire]");
    const actionsPoints = document.getElementById("voir-mes-points")?.closest(".lcdp-box-formulaire__actions");
    if (champPoints) champPoints.hidden = true;
    if (actionsPoints) actionsPoints.hidden = true;
    performance.mark("lcdp-compte-formulaire-fin");
    performance.measure("lcdp-compte-formulaire", "lcdp-compte-formulaire-debut", "lcdp-compte-formulaire-fin");
  }

  // Équipements effectivement attribués au membre, jamais de bracelet de démonstration.
  let equipementsPresenceActuels=[];
  function afficherEquipementsPresence(equipements){
    const liste=document.getElementById("lcdp-compte-equipements-temoins");
    if(!liste)return;
    const fragment=document.createDocumentFragment();
    for(const equipement of equipements){
      const id=Number(equipement.idclemembre);
      if(!Number.isSafeInteger(id)||id<1)continue;
      const ligne=document.createElement("div");
      ligne.className="lcdp-box-champ-formulaire lcdp-compte-equipement-temoin";
      ligne.setAttribute("data-lcdp-box-champ-formulaire","");
      const labelZone=document.createElement("div");labelZone.className="lcdp-box-champ-formulaire__label-zone";
      const label=document.createElement("span");label.className="lcdp-box-champ-formulaire__label";
      label.textContent=equipement.nom || "Témoin La Clé du Parc";labelZone.appendChild(label);
      const control=document.createElement("div");control.className="lcdp-box-champ-formulaire__control";
      control.setAttribute("data-lcdp-champ-control","");
      const input=document.createElement("input");input.type="text";input.readOnly=true;
      input.className="lcdp-box-champ-formulaire__lecture";
      input.setAttribute("aria-label","Wi-Fi de "+(equipement.nom||"ce témoin"));
      input.value=equipement.wifi?.principal?.ssid || "Wi-Fi à configurer";
      control.appendChild(input);ligne.append(labelZone,control);
      const idBouton="modifier-wifi-temoin-"+id;
      ajouterPictoModificationDansChamp(input,ligne,{
        id:idBouton,texte:"Modifier le Wi-Fi de "+(equipement.nom||"ce témoin"),
        mode:"picto",pictoRouge:true
      });
      ligne.querySelector("#"+idBouton)?.addEventListener("click",()=>ouvrirWifiTemoin(equipement,"ajouter"));
      const precedent=equipement.wifi?.secours?.ssid;
      if(precedent){
        const note=document.createElement("p");note.className="lcdp-box-champ-formulaire__aide";
        note.textContent="Wi-Fi précédent : "+precedent;ligne.appendChild(note);
        const commandes=document.createElement("div");commandes.className="lcdp-box-formulaire__actions";
        for(const [titre,operation] of [["Réactiver","basculer"],["Supprimer","supprimer_secours"]]){
          const bouton=document.createElement("button");bouton.type="button";
          bouton.className="lcdp-button lcdp-button-secondary";bouton.textContent=titre;
          bouton.setAttribute("aria-label",titre+" le Wi-Fi précédent de "+(equipement.nom||"ce témoin"));
          bouton.addEventListener("click",()=>ouvrirWifiTemoin(equipement,operation));
          commandes.appendChild(bouton);
        }
        ligne.appendChild(commandes);
      }
      fragment.appendChild(ligne);
    }
    const aDesTemoins=fragment.childNodes.length>0;
    const ligne=document.createElement("div");
    ligne.className="lcdp-box-champ-formulaire";
    ligne.setAttribute("data-lcdp-box-champ-formulaire","");
    const labelZone=document.createElement("div");
    labelZone.className="lcdp-box-champ-formulaire__label-zone";
    const label=document.createElement("span");
    label.className="lcdp-box-champ-formulaire__label";
    label.textContent="Accessoires d’accès";
    labelZone.classList.add("lcdp-box-champ-formulaire__label-zone--sans-retour");
    const acheter=document.createElement("a");
    acheter.className="lcdp-ui-badge--action";
    acheter.textContent="Nouvel accessoire";
    acheter.href=construireUrlMembre("/ESPACE-MEMBRE/accessoires-acces.html");
    acheter.addEventListener("click", ouvrirAccessoiresDepuisCompte);
    labelZone.append(label,acheter);
    ligne.append(labelZone);
    if(!aDesTemoins){
      const valeur=document.createElement("span");
      valeur.className="lcdp-box-champ-formulaire__lecture";
      valeur.textContent="Aucun accessoire";
      ligne.append(valeur);
    }
    if(aDesTemoins){
      const contenu=document.createElement("div");
      contenu.className="lcdp-box-formulaire__fields";
      contenu.append(fragment);
      ligne.append(contenu);
    }
    ligne.appendChild(creerActionFacturesCompte("voir-factures-accessoires-membre"));
    liste.replaceChildren(ligne);
  }
  // Navigation directe : ne jamais rendre la boutique publique intermédiaire.
  let navigationAccessoiresEnCours = false;
  function fermerAttenteAccessoiresCompte() {
    navigationAccessoiresEnCours = false;
    document.getElementById("lcdp-compte-attente-accessoires")?.remove();
    document.querySelector(".lcdp-site-page")?.removeAttribute("inert");
  }
  window.addEventListener("pageshow", event => {
    if (event.persisted && navigationAccessoiresEnCours) fermerAttenteAccessoiresCompte();
  });

  async function ouvrirAccessoiresDepuisCompte(event) {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (navigationAccessoiresEnCours) return;
    navigationAccessoiresEnCours = true;
    const lien = event.currentTarget;
    const attente = document.createElement("div");
    attente.id = "lcdp-compte-attente-accessoires";
    attente.setAttribute("role", "status");
    attente.setAttribute("aria-label", "Chargement des accessoires d’accès");
    const spinner = document.createElement("div");
    spinner.className = "lcdp-loading-spinner";
    spinner.setAttribute("aria-hidden","true");
    spinner.innerHTML = "<svg class=\"lcdp-loading-spinner__track\" viewBox=\"0 0 36 36\" aria-hidden=\"true\"><circle cx=\"18\" cy=\"18\" r=\"16\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"3\" stroke-linecap=\"round\"></circle></svg><svg class=\"lcdp-loading-spinner__arc\" viewBox=\"0 0 36 36\" aria-hidden=\"true\"><circle cx=\"18\" cy=\"18\" r=\"16\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"3\" stroke-linecap=\"round\" stroke-dasharray=\"100\" stroke-dashoffset=\"75\"></circle></svg><span class=\"lcdp-loading-spinner__dot\"></span>";
    attente.appendChild(spinner);
    document.body.appendChild(attente);
    document.querySelector(".lcdp-site-page")?.setAttribute("inert", "");
    try {
      const base = construireEndpointApi("workerIndexMembreUrl", "WORKER_INDEX_MEMBRE_URL", "index-membre-api")
        || String(CONFIG_PAGE.W_INDEX_MEMBRE_URL || "").replace(/\/+$/, "");
      if (!base) throw new Error("Service de session indisponible.");
      const reponse = await fetch(base + "/index", {
        method: "GET", credentials: "include", cache: "no-store",
        signal: AbortSignal.timeout(20000), headers: { Accept: "application/json" }
      });
      if (reponse.status === 401) {
        redirigerConnexionMembre("inactive");
        return;
      }
      const data = await reponse.json().catch(() => null);
      if (reponse.ok && data?.success === true && data.connected === false) {
        redirigerConnexionMembre("inactive");
        return;
      }
      if (!reponse.ok || data?.success !== true || data.connected !== true) {
        throw new Error("Session non vérifiable.");
      }
      window.location.assign(lien.href);
    } catch (error) {
      console.warn("Navigation accessoires :", error);
      fermerAttenteAccessoiresCompte();
      lien.focus({ preventScroll: true });
      await afficherAlerte("Impossible de vérifier votre session pour le moment. Merci de réessayer.");
    }
  }

  async function chargerEquipementsPresence(){
    const liste=document.getElementById("lcdp-compte-equipements-temoins");
    if(!liste)return;
    try{
      const r=await fetch(ENDPOINT_MON_COMPTE_MEMBRE+"/equipements-presence",{credentials:"include",cache:"no-store"});
      const d=await r.json().catch(()=>null);
      if(r.status===401){redirigerConnexionMembre("inactive");return;}
      if(!r.ok||!d?.ok||!Array.isArray(d.equipements))throw Error("Liste indisponible.");
      equipementsPresenceActuels=d.equipements;
      afficherEquipementsPresence(d.equipements);
    }catch{
      equipementsPresenceActuels=[];
      const erreur=document.createElement("p");
      erreur.className="lcdp-box-formulaire__note";erreur.setAttribute("role","status");
      erreur.textContent="Les témoins de présence sont momentanément indisponibles.";
      liste.replaceChildren(erreur);
    }
  }


  let modificationWifiTemoinEnCours=false;
  async function ouvrirWifiTemoin(equipement,operation="ajouter"){
    if(modificationWifiTemoinEnCours)return;
    modificationWifiTemoinEnCours=true;
    try{
      const id=Number(equipement?.idclemembre);
      if(!Number.isSafeInteger(id)||id<1)throw Error("Témoin invalide.");
      const ajouter=operation==="ajouter";
      if(!ajouter && !equipement.wifi?.secours?.ssid)throw Error("Aucun réseau précédent.");
      const champs=ajouter?[
        {id:"wifi-temoin-ssid",name:"ssid",label:"Nom du réseau Wi-Fi",type:"text",
          required:true,maxlength:32,autocomplete:"off",value:equipement.wifi?.principal?.ssid||"",
          nettoyer:v=>v,valider:v=>new TextEncoder().encode(v).length>32?"Nom de réseau trop long (32 octets maximum).":""},
        {id:"wifi-temoin-password",name:"password",label:"Mot de passe Wi-Fi",
          type:"password",required:true,maxlength:64,autocomplete:"new-password",nettoyer:v=>v,
          valider:v=>v.length>=8 && v.length<=64?"":"Mot de passe Wi-Fi invalide."}
      ]:[];
      champs.push({id:"wifi-temoin-coda",name:"coda",label:"Confirmer avec votre CODA",
        type:"coda",required:true,valider:v=>/^[0-9]{4}$/.test(v)?"":"Saisissez les quatre chiffres."});
      const message=ajouter
        ? "Le nouveau Wi-Fi devient principal. Le précédent reste en secours. Le témoin reçoit la mise à jour lorsqu’il possède une connexion."
        : operation==="basculer"
          ? "Le réseau précédent redevient principal. Confirmez avec votre CODA."
          : "Supprimer le réseau précédent du témoin. Confirmez avec votre CODA.";
      await ouvrirDialogueChamp({
        titre:"Wi-Fi — "+(equipement.nom||"Témoin"),libelleValider:"Valider",message,champs,
        onSubmit:async donnees=>{
          const payload={idclemembre:id,operation,coda:donnees.coda};
          if(ajouter){payload.ssid=donnees.ssid;payload.password=donnees.password;}
          const r=await fetch(ENDPOINT_MON_COMPTE_MEMBRE+"/temoin-wifi",{
            method:"POST",credentials:"include",cache:"no-store",
            headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
          const d=await r.json().catch(()=>null);
          if(r.status===401){redirigerConnexionMembre("inactive");return true;}
          if(!d)throw Error("Réponse non confirmée. Vérifiez l’état du témoin avant de réessayer.");
          await afficherAlerteSuperposee(d.message||"Modification non confirmée.",{
            profil:(r.ok && d.ok)||refusUtilisateurCompte(r,d)?"information":"erreur"});
          if(r.ok && d.ok)await chargerEquipementsPresence();
          return true;
        }
      });
    }catch(error){
      await afficherAlerte(error?.message||"La modification Wi-Fi n’a pas pu être confirmée.");
    }finally{modificationWifiTemoinEnCours=false;}
  }

  const selfiesCompte = {
    biometrie: {prefixe:"selfie",libelle:"SELFIE BIOMÉTRIQUE",lignes:["SELFIE BIO","MÉTRIQUE"],route:"/selfie",coda:true,url:null},
    duoday: {prefixe:"selfie-duoday",libelle:"SELFIE DUO ACTIF",lignes:["SELFIE","DUO ACTIF"],route:"/selfie-duoday",coda:false,url:null}
  };
  function initialiserZoneSelfie(type="biometrie",apres=null) {
    const config=selfiesCompte[type];
    if(!config)return;
    const codeR = document.getElementById("champ-geolocalisation-membre") || document.getElementById("champ-code-r-membre");
    const bloc = codeR?.closest("[data-lcdp-box-champ-formulaire]");
    const cible=apres||bloc;
    const id=config.prefixe;
    if (!bloc || !cible || document.getElementById("zone-"+id)) return;
    const zone = document.createElement("section");
    zone.id = "zone-"+id;
    zone.setAttribute("aria-label", config.libelle);
    zone.className = "lcdp-box-champ-formulaire lcdp-box-champ-formulaire--portrait";
    zone.setAttribute("data-lcdp-box-champ-formulaire", "");
    zone.innerHTML = '<div class="lcdp-box-champ-formulaire__label-zone"><span class="lcdp-box-champ-formulaire__label">'+config.lignes.join('<br>')+'</span><span class="lcdp-text-muted" id="'+id+'-libelle" hidden><span id="'+id+'-etat" role="status"></span></span></div><div class="lcdp-box-champ-formulaire__control" data-lcdp-champ-control><button type="button" class="lcdp-dactif-portrait" id="'+id+'-badge" aria-label="Aucun selfie enregistré" disabled><svg data-selfie-silhouette width="40" height="40" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><circle cx="12" cy="7.5" r="4"></circle><path d="M3 21v-2a9 9 0 0 1 18 0v2z"></path></svg><img id="'+id+'-photo" alt="" hidden></button></div>';
    const fauxInput = {parentNode:zone.lastElementChild};
    ajouterPictoModificationDansChamp(fauxInput, zone, {id:"modifier-"+id,texte:"Prendre ou remplacer mon "+config.libelle.toLowerCase(),pictoRouge:config.coda,neutre:!config.coda});
    cible.insertAdjacentElement("afterend", zone);
    document.getElementById("modifier-"+id).addEventListener("click", ()=>proposerActionsSelfie(type));
    document.getElementById(id+"-badge").addEventListener("click", ()=>agrandirSelfie(type));
  }
  let choixSelfieEnCours = false;
  async function proposerActionsSelfie(type="biometrie") {
    const config=selfiesCompte[type];if(!config)return;
    if (choixSelfieEnCours || document.getElementById("dialogue-selfie") || document.getElementById("dialogue-selfie-agrandi")) return;
    if (!config.url) return ouvrirSelfie(type);
    const slot = document.getElementById("lcdp-lightbox-slot");
    if (!slot) return;
    const focusInitial = document.activeElement;
    choixSelfieEnCours = true;
    let choix = null;
    try {
      const fragment = await chargerFragmentObjet("/HTMLBASE/02-dialogue-question-choix.html");
      slot.replaceChildren(fragment);
      const dialogue = slot.querySelector('[data-lcdp-dialogue-reference="choix"]');
      const titre = slot.querySelector("[data-lcdp-dialogue-titre]");
      const texte = slot.querySelector("[data-lcdp-dialogue-message]");
      const afficher = slot.querySelector('[data-lcdp-dialogue-action="annuler"]');
      const modifier = slot.querySelector('[data-lcdp-dialogue-action="confirmer"]');
      if (!dialogue || !titre || !texte || !afficher || !modifier) throw Error("Structure CHOIX incomplète.");
      titre.textContent = config.libelle;
      texte.textContent = "Consultez ou modifiez votre selfie.";
      afficher.textContent = "Afficher mon selfie";
      modifier.textContent = "Modifier mon selfie";
      choix = await new Promise(resolve => {
        let termine = false;
        function fermer(action) {
          if (termine) return;
          termine = true;
          document.removeEventListener("keydown", clavier);
          slot.replaceChildren();
          focusInitial?.focus();
          resolve(action);
        }
        function clavier(event) { if (event.key === "Escape") { event.preventDefault(); fermer(null); } }
        afficher.addEventListener("click", () => fermer("afficher"), {once:true});
        modifier.addEventListener("click", () => fermer("modifier"), {once:true});
        dialogue.addEventListener("click", event => { if (event.target === dialogue) fermer(null); });
        document.addEventListener("keydown", clavier);
        dialogue.tabIndex=-1;dialogue.focus({preventScroll:true});
      });
    } catch {
      slot.replaceChildren();
      await afficherAlerte("Les actions du selfie sont momentanément indisponibles.");
    } finally { choixSelfieEnCours = false; }
    if (choix === "afficher") agrandirSelfie(type);
    if (choix === "modifier") await ouvrirSelfie(type);
  }

  async function chargerSelfie(type="biometrie") {
    const config=selfiesCompte[type];if(!config)return;
    const id=config.prefixe;
    const statut = document.getElementById(id+"-etat");
    const photo = document.getElementById(id+"-photo");
    const badge = document.getElementById(id+"-badge");
    if(!statut||!photo||!badge)return;
    function masquerPhoto() {
      photo.hidden = true;
      badge.disabled = true;
      badge.setAttribute("aria-label","Aucun selfie enregistré");
      badge.removeAttribute("title");
      badge.querySelector("[data-selfie-silhouette]").hidden=false;
      photo.removeAttribute("src");
      if (config.url) URL.revokeObjectURL(config.url);
      config.url = null;
    }
    photo.onerror = () => {
      masquerPhoto();
      statut.textContent = "Selfie indisponible.";
      document.getElementById(id+"-libelle")?.removeAttribute("hidden");
    };
    try {
      const r = await fetch(ENDPOINT_MON_COMPTE_MEMBRE+config.route,{credentials:"include",cache:"no-store"});
      if(r.status===401){redirigerConnexionMembre("inactive");return;}
      if(r.status===404){masquerPhoto();statut.textContent="";document.getElementById(id+"-libelle")?.setAttribute("hidden","");return;}
      if(!r.ok)throw Error("Selfie indisponible");
      const blob=await r.blob();
      const image=document.getElementById(id+"-photo");
      const ancienne=config.url;config.url=URL.createObjectURL(blob);image.src=config.url;
      if(typeof image.decode==="function")await image.decode();
      image.hidden=false;badge.disabled=false;badge.setAttribute("aria-label","Agrandir mon selfie");badge.title="Agrandir mon selfie";
      badge.querySelector("[data-selfie-silhouette]").hidden=true;
      document.getElementById(id+"-libelle")?.setAttribute("hidden", "");
      if(ancienne)URL.revokeObjectURL(ancienne);
      statut.textContent="";
    } catch { masquerPhoto();statut.textContent="Selfie indisponible.";document.getElementById(id+"-libelle")?.removeAttribute("hidden"); }
  }
  function agrandirSelfie(type="biometrie") {
    const config=selfiesCompte[type];
    if (!config?.url || document.getElementById("dialogue-selfie-agrandi")) return;
    const retourFocus = document.activeElement;
    const dialogue = document.createElement("dialog");
    dialogue.id = "dialogue-selfie-agrandi";
    dialogue.setAttribute("aria-label", "Selfie agrandi");
    const fermer = document.createElement("button");
    fermer.type = "button";
    fermer.setAttribute("aria-label", "Fermer la photo");
    fermer.textContent = "×";
    const photo = document.createElement("img");
    photo.alt = "Votre selfie agrandi";
    photo.src = config.url;
    dialogue.append(fermer, photo);
    document.body.appendChild(dialogue);
    dialogue.addEventListener("close", () => { dialogue.remove(); retourFocus?.focus(); }, {once:true});
    fermer.addEventListener("click", () => dialogue.close());
    dialogue.addEventListener("click", event => { if (event.target === dialogue) dialogue.close(); });
    photo.tabIndex=-1;photo.setAttribute('autofocus','');
    dialogue.showModal();photo.focus({preventScroll:true});
  }

  // Wrapper commun aux parcours intégrés de Mon compte.
  function ouvrirParcoursCompte(id,libelle){
    const main=document.querySelector(".lcdp-site-page > .lcdp-site-main");
    if(!main||main.querySelector("[data-lcdp-compte-parcours]"))return null;
    const retourFocus=document.activeElement;
    const anciens=Array.from(main.children).map(element=>({element,hidden:element.hidden}));
    const ancienScroll=lireScrollCompte();
    const section=document.createElement("section");
    section.className="lcdp-page-section";
    section.setAttribute("data-lcdp-compte-parcours","");
    section.setAttribute("aria-label",libelle);
    const contenu=document.createElement("div");
    contenu.id=id;
    contenu.setAttribute("data-lcdp-compte-parcours-contenu","");
    section.appendChild(contenu);
    anciens.forEach(({element})=>{element.hidden=true;});
    main.appendChild(section);main.scrollTop=0;
    let ferme=false;
    return {contenu,fermer(){
      if(ferme)return;
      ferme=true;section.remove();
      anciens.forEach(({element,hidden})=>{if(element.isConnected)element.hidden=hidden;});
      if(retourFocus?.isConnected)retourFocus.focus({preventScroll:true});
      restaurerScrollCompte(ancienScroll);
    }};
  }

  async function ouvrirSelfie(type="biometrie") {
    const config=selfiesCompte[type];if(!config)return;
    const parcours=ouvrirParcoursCompte("dialogue-selfie","Modifier mon selfie");
    if(!parcours)return;
    const d=parcours.contenu;
    d.dataset.etape="permission-camera";
    let stream=null,actif=true,occupe=false,jeton=null,video=null,apercuUrl=null,permissionConfirmee=false,autorisationRefusee=false;
    const peutCapturer=()=>permissionConfirmee&&!autorisationRefusee&&(!config.coda||Boolean(jeton));
    function arreterCamera(){stream?.getTracks().forEach(t=>t.stop());stream=null;if(video)video.srcObject=null;}
    function libererApercu(){if(apercuUrl)URL.revokeObjectURL(apercuUrl);apercuUrl=null;}
    function arreter(){actif=false;jeton=null;arreterCamera();libererApercu();}
    function fermerParcours(){
      arreter();window.removeEventListener("pagehide",quitter);parcours.fermer();
    }
    const quitter=()=>arreter();
    window.addEventListener("pagehide",quitter,{once:true});
    async function obtenirFluxCamera(){
      if(!navigator.mediaDevices?.getUserMedia)throw Error("La caméra n’est pas accessible. Utilisez un navigateur compatible en HTTPS.");
      return navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"user"},width:{ideal:720},height:{ideal:720}},audio:false});
    }
    function informationCamera(e){
      return ["NotAllowedError","PermissionDeniedError","NotFoundError","NotReadableError","OverconstrainedError","SecurityError"].includes(e?.name) || !navigator.mediaDevices?.getUserMedia;
    }
    function messageErreurCamera(e){
      return e.name==="NotAllowedError"||e.name==="PermissionDeniedError"
        ?"Accès à la caméra refusé. Autorisez la caméra dans les paramètres de ce site (à gauche de la barre d’adresse), puis réessayez."
        :e.name==="NotFoundError"?"Aucune caméra disponible sur cet appareil."
        :e.name==="NotReadableError"?"La caméra est indisponible. Vérifiez qu’elle n’est pas utilisée par une autre application, puis réessayez."
        :e.message||"Caméra indisponible.";
    }

    async function verifierCameraAvantCoda(){
      if(!actif)return;
      d.dataset.etape="permission-camera";
      let permission=null;
      try{permission=await navigator.permissions?.query({name:"camera"});}catch{}
      if(!actif)return;
      let refusInitial=null;
      if(permission?.state==="granted"){
        try{
          const flux=await obtenirFluxCamera();
          flux.getTracks().forEach(t=>t.stop());
          if(!actif)return;
          permissionConfirmee=true;
        }catch(e){refusInitial=e;}
        if(!actif)return;
        if(permissionConfirmee){
          if(config.coda)await ouvrirSaisieCoda();else await ouvrirCameraSelfie();
          return;
        }
      }
      try{
        const fragment=await chargerFragmentObjet("/HTMLBASE/04-dialogue-champ.html");
        if(!actif)return;
        d.replaceChildren(fragment);
        const boite=d.querySelector("[data-lcdp-box-dialogue-champ]");
        boite.setAttribute("role","region");boite.removeAttribute("aria-modal");
        d.querySelector("[data-lcdp-dialogue-champ-title]").textContent="Autorisation de la caméra";
        const form=d.querySelector("[data-lcdp-dialogue-champ-form]");
        const zone=d.querySelector("[data-lcdp-dialogue-champ-content]");
        const valider=d.querySelector("[data-lcdp-dialogue-champ-submit]");
        const annuler=d.querySelector("[data-lcdp-dialogue-champ-cancel]");
        d.querySelector("[data-lcdp-dialogue-champ-close]").hidden=true;
        const message=document.createElement("p");
        message.className="lcdp-box-formulaire__note";
        message.setAttribute("role","status");message.setAttribute("aria-live","polite");
        message.textContent="Autorisez la caméra sur ce navigateur pour prendre votre selfie.";
        zone.appendChild(message);
        valider.textContent=refusInitial?"Réessayer":"Autoriser la caméra";
        if(refusInitial)message.textContent=messageErreurCamera(refusInitial);
        valider.disabled=false;
        annuler.onclick=()=>fermerParcours();
        let verification=false;
        async function verifier(){
          if(verification||!actif||d.dataset.etape!=="permission-camera")return;
          verification=true;valider.disabled=true;form.setAttribute("aria-busy","true");
          try{
            const flux=await obtenirFluxCamera();
            // La permission est confirmée par le navigateur. Aucun flux ni image
            // n’est conservé pendant la saisie du CODA.
            flux.getTracks().forEach(t=>t.stop());
            if(!actif)return;
            permissionConfirmee=true;
            if(config.coda)await ouvrirSaisieCoda();else await ouvrirCameraSelfie();
          }catch(e){
            if(actif&&d.dataset.etape==="permission-camera"){
              message.textContent=messageErreurCamera(e);
              valider.textContent="Réessayer";
              await afficherAlerteSuperposee(message.textContent,{profil:informationCamera(e)?"information":"erreur",superposition:true});
            }
          }finally{
            verification=false;
            if(actif&&d.dataset.etape==="permission-camera"){valider.disabled=false;form.removeAttribute("aria-busy");}
          }
        }
        form.addEventListener("submit",event=>{event.preventDefault();void verifier();});
        if(actif&&d.dataset.etape==="permission-camera"&&!verification){d.tabIndex=-1;d.focus({preventScroll:true});}
      }catch(e){if(actif){fermerParcours();await afficherAlerte("Le contrôle de la caméra est indisponible.");}}
    }

    async function ouvrirSaisieCoda(){
    if(!actif)return;
    d.dataset.etape="coda";
    let form,zone,message,valider,annuler,erreur,croix;
    const cases=[];
    try{
      const fragment=await chargerFragmentObjet("/HTMLBASE/04-dialogue-champ.html");
      if(!actif)return;
      d.replaceChildren(fragment);
      const boite=d.querySelector("[data-lcdp-box-dialogue-champ]");
      boite.setAttribute("role","region");boite.removeAttribute("aria-modal");
      d.querySelector("[data-lcdp-dialogue-champ-title]").textContent=config.libelle;
      form=d.querySelector("[data-lcdp-dialogue-champ-form]");
      zone=d.querySelector("[data-lcdp-dialogue-champ-content]");
      erreur=d.querySelector("[data-lcdp-dialogue-champ-error]");
      valider=d.querySelector("[data-lcdp-dialogue-champ-submit]");
      annuler=d.querySelector("[data-lcdp-dialogue-champ-cancel]");
      croix=d.querySelector("[data-lcdp-dialogue-champ-close]");
      croix.hidden=true;
      const champ=await creerChampDialogue({type:"coda",id:"selfie-coda",name:"coda",label:"Saisissez votre CODA."});
      if(!actif)return;
      message=champ.querySelector("[data-lcdp-champ-description]");
      const valeur=champ.querySelector('input[type="hidden"][name="coda"]');
      const controle=champ.querySelector("[data-lcdp-champ-control]");
      if(!message||!valeur||!controle)throw Error("Champ CODA incomplet.");
      message.hidden=false;
      message.setAttribute("role","status");message.setAttribute("aria-live","polite");message.textContent="Deux essais maximum";
      cases.push(...controle.querySelectorAll(".lcdp-box-champ-formulaire__code-cases input"));
      if(cases.length!==4)throw Error("Champ CODA incomplet.");
      cases.forEach((c,i)=>{
        c.addEventListener("input",()=>{erreur.hidden=true;erreur.textContent="";});
        c.addEventListener("keydown",e=>{if(e.key==="ArrowLeft"&&i>0)cases[i-1].focus();if(e.key==="ArrowRight"&&i<3)cases[i+1].focus();});
        c.addEventListener("paste",e=>{const chiffres=(e.clipboardData?.getData("text")||"").replace(/\D/g,"").slice(0,4-i);if(!chiffres)return;e.preventDefault();Array.from(chiffres).forEach((ch,j)=>{cases[i+j].value=ch;});valeur.value=cases.map(ch=>ch.value).join("");erreur.hidden=true;erreur.textContent="";cases[Math.min(3,i+chiffres.length)].focus();});
      });
      zone.appendChild(champ);
      annuler.onclick=()=>{if(!occupe)fermerParcours();};
      cases[0].focus();
    }catch(e){fermerParcours();await afficherAlerte("Le formulaire CODA est indisponible.");return;}
    let bloque=false;
    form.addEventListener("submit",async e=>{
      e.preventDefault();if(occupe||bloque||!actif)return;
      const coda=cases.map(c=>c.value).join("");
      if(!/^\d{4}$/.test(coda)){occupe=true;try{await afficherAlerteSuperposee("Saisissez les quatre chiffres de votre CODA.",{profil:"information"});}finally{occupe=false;}return;}
      occupe=true;valider.disabled=true;annuler.disabled=true;erreur.hidden=true;cases.forEach(c=>{c.disabled=true;});
      form.setAttribute("aria-busy","true");
      try{
        const r=await fetch(ENDPOINT_MON_COMPTE_MEMBRE+"/selfie/autoriser",{method:"POST",credentials:"include",cache:"no-store",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({coda})});
        const resultat=await r.json().catch(()=>null);
        if(!actif)return;
        if(r.status===401){fermerParcours();redirigerConnexionMembre("inactive");return;}
        if(!r.ok||resultat?.ok!==true||typeof resultat.jeton!=="string"||!/^[a-f0-9]{64}$/.test(resultat.jeton)){
          bloque=r.status===429||resultat?.attemptsRemaining===0||resultat?.reason==="coda_absent";
          message.textContent=resultat?.message||"La vérification du CODA est momentanément indisponible.";
          await afficherAlerteSuperposee(message.textContent,{profil:refusUtilisateurCompte(r,resultat)?"information":"erreur",superposition:true});
          return;
        }
        jeton=resultat.jeton;
        occupe=false;
        await ouvrirCameraSelfie();
      }catch(e){if(actif)message.textContent="La vérification CODA est indisponible.";}
      finally{
        cases.forEach(c=>{c.value="";c.disabled=bloque;});
        occupe=false;
        if(actif&&d.dataset.etape==="coda"){form.removeAttribute("aria-busy");valider.disabled=bloque;annuler.disabled=false;if(!bloque)cases[0]?.focus();}
      }
    });
    }

    async function ouvrirCameraSelfie(){
      if(!actif||!peutCapturer())return;
      d.dataset.etape="capture";
      d.innerHTML='<div class="lcdp-dialogue-ref" role="region"><div class="lcdp-dialogue-ref__card lcdp-box-formulaire"><h2 id="titre-selfie" class="lcdp-box-formulaire__title">Selfie</h2><video class="lcdp-selfie-visuel" autoplay playsinline muted aria-label="Aperçu de votre selfie" hidden></video><p class="lcdp-box-formulaire__note" role="status" aria-live="polite" data-selfie-message>Placez votre visage au centre de l’image.</p><div class="lcdp-box-formulaire__actions"><button type="button" class="lcdp-button lcdp-button-secondary" data-selfie-fermer>Annuler</button><button type="button" class="lcdp-button lcdp-button-primary" data-selfie-capture disabled>Prendre la photo</button></div></div></div>';
      video=d.querySelector("video");
      const message=d.querySelector("[data-selfie-message]"),capture=d.querySelector("[data-selfie-capture]"),fermer=d.querySelector("[data-selfie-fermer]");
      fermer.onclick=()=>{if(!occupe)fermerParcours();};
      async function prendrePhoto(){
        if(occupe||!actif||!peutCapturer()||!video.videoWidth)return;
        occupe=true;capture.disabled=true;fermer.disabled=true;
        try{
          const canvas=document.createElement("canvas");canvas.width=512;canvas.height=512;
          const cote=Math.min(video.videoWidth,video.videoHeight);
          canvas.getContext("2d").drawImage(video,(video.videoWidth-cote)/2,(video.videoHeight-cote)/2,cote,cote,0,0,512,512);
          const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",.85));
          if(!blob)throw Error("La photo n’a pas pu être créée.");
          if(!actif||!peutCapturer())return;
          afficherApercuSelfie(blob);
        }catch(e){if(actif)message.textContent=e.message||"La photo n’a pas pu être créée.";}
        finally{occupe=false;if(actif&&d.dataset.etape==="capture"){capture.disabled=false;fermer.disabled=false;}}
      }
      let activationEnCours=false;
      async function activerCamera(){
        if(activationEnCours||!actif||!peutCapturer())return;
        activationEnCours=true;capture.disabled=true;
        message.textContent="Placez votre visage au centre de l’image.";
        arreterCamera();
        try{
        const obtenu=await obtenirFluxCamera();
        if(!actif){obtenu.getTracks().forEach(t=>t.stop());return;}
        stream=obtenu;video.srcObject=stream;
        await video.play();if(!actif)return;
        video.hidden=false;
        capture.textContent="Prendre la photo";
        capture.onclick=prendrePhoto;
        message.textContent="Placez votre visage au centre de l’image.";
        }catch(e){
          if(actif){
            arreterCamera();video.hidden=true;
            capture.textContent="Réessayer";
            capture.onclick=activerCamera;
            message.textContent=messageErreurCamera(e);
            await afficherAlerteSuperposee(message.textContent,{profil:informationCamera(e)?"information":"erreur",superposition:true});
          }
        }finally{activationEnCours=false;if(actif&&d.dataset.etape==="capture")capture.disabled=false;}
      }
      capture.onclick=activerCamera;
      d.tabIndex=-1;d.focus({preventScroll:true});
      await activerCamera();
    }

    function afficherApercuSelfie(blob){
      if(!actif||!peutCapturer())return;
      libererApercu();
      apercuUrl=URL.createObjectURL(blob);
      arreterCamera();
      d.dataset.etape="apercu";
      d.innerHTML='<div class="lcdp-dialogue-ref" role="region"><div class="lcdp-dialogue-ref__card lcdp-box-formulaire"><h2 id="titre-selfie" class="lcdp-box-formulaire__title">Vérifier mon selfie</h2><img class="lcdp-selfie-visuel" data-selfie-apercu alt="Votre selfie avant validation"><p role="status" aria-live="polite" data-selfie-message>Cette photo vous convient-elle ?</p><div class="lcdp-box-formulaire__actions"><button type="button" class="lcdp-button lcdp-button-secondary" data-selfie-reprendre>Reprendre</button><button type="button" class="lcdp-button lcdp-button-primary" data-selfie-valider>Valider</button><button type="button" class="lcdp-button lcdp-button-secondary" data-selfie-fermer data-selfie-annulation-seule>Annuler</button></div></div></div>';
      d.querySelector("[data-selfie-apercu]").src=apercuUrl;
      const message=d.querySelector("[data-selfie-message]"),reprendre=d.querySelector("[data-selfie-reprendre]"),valider=d.querySelector("[data-selfie-valider]"),fermer=d.querySelector("[data-selfie-fermer]");
      fermer.onclick=()=>{if(!occupe)fermerParcours();};
      reprendre.onclick=()=>{if(occupe||!actif||!peutCapturer())return;libererApercu();void ouvrirCameraSelfie();};
      valider.onclick=async()=>{
        if(occupe||!actif||!peutCapturer())return;
        occupe=true;reprendre.disabled=true;valider.disabled=true;fermer.disabled=true;d.setAttribute("aria-busy","true");
        try{
          const r=await fetch(ENDPOINT_MON_COMPTE_MEMBRE+config.route,{method:"PUT",credentials:"include",cache:"no-store",headers:{"Content-Type":"image/jpeg",...(config.coda?{"Authorization":"Bearer "+jeton}:{})},body:blob});
          const resultat=await r.json().catch(()=>null);
          if(!actif)return;
          if(r.status===401){fermerParcours();redirigerConnexionMembre("inactive");return;}
          if(r.status===403){jeton=null;autorisationRefusee=true;message.textContent=resultat?.message||(config.coda?"Authentifiez-vous à nouveau avec votre CODA.":"Modification non autorisée.");await afficherAlerteSuperposee(message.textContent,{profil:resultat?"information":"erreur",superposition:true});return;}
          if(!r.ok||resultat?.ok!==true)throw Error(resultat?.message||"La photo n’a pas pu être enregistrée.");
          arreter();fermerParcours();await chargerSelfie(type);
        }catch(e){if(actif)message.textContent=e.message||"Enregistrement impossible.";}
        finally{occupe=false;if(actif){d.removeAttribute("aria-busy");reprendre.disabled=!peutCapturer();valider.disabled=!peutCapturer();fermer.disabled=false;}}
      };
      d.tabIndex=-1;d.focus({preventScroll:true});
    }

    await verifierCameraAvantCoda();
  }

  function ajouterTitresSectionsCompte() {
    const sectionsAjoutees = new Set();

    champsCompte.forEach((champ) => {
      if (!champ.section || sectionsAjoutees.has(champ.section)) return;

      const input = document.getElementById(champ.id);
      const blocChamp = input ? input.closest("[data-lcdp-box-champ-formulaire]") : null;

      if (!blocChamp || !blocChamp.parentNode) return;

      const titre = document.createElement("h3");
      titre.className = "lcdp-boxtext__title";
      titre.textContent = champ.section;

      blocChamp.parentNode.insertBefore(titre, blocChamp);
      sectionsAjoutees.add(champ.section);
    });
  }

  // Presentation only: every real field, link and editing control is preserved.
  // Grouping gives each section a stable CSS hook without hardcoded data.
  // État vide, chargement ou erreur : mention commune du compte.
  function afficherSlotService(liste, message) {
    liste.closest("[data-lcdp-box-champ-formulaire]")?.querySelector(".lcdp-box-champ-formulaire__label-zone > .lcdp-ui-badge--action")?.remove();
    const texte=document.createElement("span");
    texte.className="lcdp-text-muted";
    texte.textContent=message;
    liste.replaceChildren(texte);
  }

  function afficherServiceVideAvecAction(liste,message,libelle,action) {
    const entete=liste.closest("[data-lcdp-box-champ-formulaire]")?.querySelector(".lcdp-box-champ-formulaire__label-zone");
    entete?.querySelector(".lcdp-ui-badge--action")?.remove();
    const texte=document.createElement("span");
    texte.className="lcdp-text-muted";
    texte.textContent=message;
    const bouton=document.createElement("button");
    bouton.type="button";
    bouton.className="lcdp-ui-badge--action";
    bouton.textContent=libelle;
    bouton.addEventListener("click",async()=>{
      if(bouton.disabled)return;
      bouton.disabled=true;
      try{await action();}catch(err){await afficherAlerte(err.message||"Service indisponible.");}
      finally{bouton.disabled=false;}
    });
    liste.replaceChildren(texte);
    (entete || liste).appendChild(bouton);
  }

  // Les refus restent dans la vue source. Les pages de destination gardent leurs propres contrôles défensifs.
  let ouvertureControleCompteEnCours=false;
  async function ouvrirDepuisCompte(destination, options={}) {
    if(ouvertureControleCompteEnCours)return;
    ouvertureControleCompteEnCours=true;
    try{
      await window.LCDP_compteRessources?.controle;
      const controle=await window.LCDP_chargerControleCommande();
      await controle.ouvrirDestination(destination,{origine:"mon-compte",...options});
    }catch(error){await afficherAlerte(error?.message||"Impossible de vérifier les conditions d’ouverture.");}
    finally{ouvertureControleCompteEnCours=false;}
  }

  function ouvrirRechercheDepuisCompte(idalerte=null) {
    const url=new URL(construireUrlMembre("/ESPACE-MEMBRE/reserver-membre.html"));
    url.searchParams.set("mode","recherche-enregistree");
    url.searchParams.set("origine","mon-compte");
    if(idalerte)url.searchParams.set("idalerte",String(idalerte));
    return ouvrirDepuisCompte(url.href,{
      fonctionnalite:idalerte?"recherche-modification":"recherche-nouvelle",
      verificationComplementaire:async etat=>{
        const data=await apiAlertesCompte("/alertes");
        if(!Array.isArray(data.alertes))throw Error("Vérification des recherches indisponible.");
        if(idalerte && !data.alertes.some(item=>String(item.idalerte)===String(idalerte)))return {titre:"Recherche enregistrée",message:"Recherche enregistrée introuvable."};
        const controle=window.LCDP_controleCommande;
        return idalerte?null:controle.refusQuotaRecherche(data.alertes,controle.estPermanent(etat));
      }
    });
  }

  function creerAlerteDepuisCompte(){
    return ouvrirRechercheDepuisCompte();
  }

  function structurerSectionsCompte(form) {
    const fields = form.querySelector("[data-lcdp-formulaire-fields]");
    if (!fields || fields.hasAttribute("data-lcdp-compte-sections")) return;

    const noms = [
      "etat-civil", "securite", "participation", "reglements",
      "remboursement", "facturation"
    ];
    let indexSection = -1;
    let section = null;
    const elements = Array.from(fields.children);
    const fragment = document.createDocumentFragment();

    elements.forEach(element => {
      if (element.matches(".lcdp-boxtext__title")) {
        indexSection += 1;
        section = document.createElement("section");
        section.className = "lcdp-box-formulaire";
        section.dataset.lcdpCompteSection = noms[indexSection] || "autre";
        element.id = "lcdp-mon-compte-titre-" + (noms[indexSection] || indexSection);
        section.setAttribute("aria-labelledby", element.id);
        section.appendChild(element);
        fragment.appendChild(section);
      } else if (section) {
        section.appendChild(element);
      } else {
        fragment.appendChild(element);
      }
    });

    fields.replaceChildren(fragment);
    // L’abonnement est intégré au Club, immédiatement après Membre.
    ajouterBlocAbonnementCompte(fields);
    // Les sous-rubriques reprennent le format existant d’Équipement présence.
    // Déplacer les nœuds préserve leurs identifiants, actions et écouteurs.
    function convertirSousRubrique(rubrique, titre) {
      if (!rubrique) return;
      rubrique.classList.replace("lcdp-box-formulaire", "lcdp-box-formulaire__fields");
      const entete = rubrique.querySelector(":scope > .lcdp-boxtext__title");
      if (entete) {
        entete.classList.replace("lcdp-boxtext__title", "lcdp-box-champ-formulaire__heading");
        if (titre) entete.textContent = titre;
      }
    }
    const adresse = fields.querySelector('[data-lcdp-compte-section="facturation"]');
    const remboursement = fields.querySelector('[data-lcdp-compte-section="remboursement"]');
    if (adresse && remboursement) {
      adresse.querySelector(":scope > .lcdp-boxtext__title").textContent="Adresse de facturation";
      remboursement.querySelector(":scope > .lcdp-boxtext__title").textContent="IBAN de remboursement";
      remboursement.insertAdjacentElement("beforebegin",adresse);
    }
    ajouterBlocDfaCompte(fields, adresse);
    // Sécurité immédiatement après Mon compte ; fermeture volontaire en dernière rubrique.
    const etatCivil = fields.querySelector('[data-lcdp-compte-section="etat-civil"]');
    const securite = fields.querySelector('[data-lcdp-compte-section="securite"]');
    if (securite) {
      securite.classList.add("lcdp-box-formulaire--securite");
      if (etatCivil) etatCivil.insertAdjacentElement("afterend", securite);
    }
    ajouterBlocFermetureCompte(fields, null);

    // Service : liste membre, sans bouton de navigation vers une seconde page.
    const services=document.createElement("section");
    services.className="lcdp-box-formulaire__fields";
    services.dataset.lcdpCompteSection="service";
    services.setAttribute("aria-label","Services");
    const listeAlertes=document.createElement("div");
    listeAlertes.id="lcdp-compte-alertes-liste";
    listeAlertes.className="lcdp-box-formulaire__fields";
    listeAlertes.setAttribute("aria-live","polite");
    afficherSlotService(listeAlertes,"Chargement des alertes…");
    function creerCarteService(libelle, liste) {
      const carte=document.createElement("div");
      carte.className="lcdp-box-champ-formulaire";
      carte.setAttribute("data-lcdp-box-champ-formulaire","");
      const labelZone=document.createElement("div");
      labelZone.className="lcdp-box-champ-formulaire__label-zone";
      const titre=document.createElement("span");
      titre.className="lcdp-box-champ-formulaire__label";
      titre.textContent=libelle;
      labelZone.appendChild(titre);
      const control=document.createElement("div");
      control.className="lcdp-box-champ-formulaire__control";
      control.setAttribute("data-lcdp-champ-control","");
      control.appendChild(liste);
      carte.append(labelZone,control);
      return carte;
    }
    const listeDuoActif=document.createElement("div");
    listeDuoActif.id="lcdp-compte-duoactif-liste";
    listeDuoActif.className="lcdp-box-formulaire__fields";
    listeDuoActif.setAttribute("aria-live","polite");
    afficherSlotService(listeDuoActif,"Chargement des demandes Duo Actif…");
    services.append(creerCarteService("Demande DUO ACTIF",listeDuoActif),creerCarteService("Recherches enregistrées",listeAlertes));
    const statutMembre=fields.querySelector('[data-lcdp-compte-section="participation"]');
    if(statutMembre) {
      const demandeDa = statutMembre.querySelector("#champ-da-membre")?.closest("[data-lcdp-box-champ-formulaire]");
      if (demandeDa) demandeDa.insertAdjacentElement("afterend",services);
      else statutMembre.appendChild(services);
      ajouterBlocRelationsInvitationsCompte(statutMembre);

      // Points club avant les règlements, même si leur affichage est suspendu.
      const points = statutMembre.querySelector("#champ-points-club-membre")?.closest("[data-lcdp-box-champ-formulaire]");
      const actionsPoints = statutMembre.querySelector("#voir-mes-points")?.closest(".lcdp-box-formulaire__actions");
      if (points) statutMembre.appendChild(points);
      if (actionsPoints) statutMembre.appendChild(actionsPoints);
      const reglements = fields.querySelector('[data-lcdp-compte-section="reglements"]');
      if (reglements) {
        convertirSousRubrique(reglements,"Règlement");
        statutMembre.appendChild(reglements);
      }
    } else {
      services.className = "lcdp-box-formulaire";
      fields.insertBefore(services,securite||null);
    }
    chargerAlertesCompte().catch(err=>{
      console.error("SERVICE : alertes indisponibles",err);
      afficherSlotService(listeAlertes,"Impossible de charger les alertes.");
    });
    chargerDuoActifCompte().catch(err=>{
      console.error("SERVICE : demandes Duo Actif indisponibles",err);
      afficherSlotService(listeDuoActif,"Impossible de charger les demandes Duo Actif.");
    });
    // Rubriques indépendantes, repliées par défaut ; le Club reste visible.
    for (const nom of ["etat-civil", "facturation", "remboursement", "securite"]) {
      const rubrique = fields.querySelector('[data-lcdp-compte-section="' + nom + '"]');
      window.LCDP_rendreRubriqueRepliable?.(rubrique, { deployee: false });
    }
    fields.setAttribute("data-lcdp-compte-sections", "");
  }




  // Fermeture VOLONTAIRE uniquement, indépendante des impayés et suspensions administratives.
  // Contrat provisoire à raccorder ultérieurement :
  // GET /compte -> compte.fermetureCompte = { etat: "actif" | "suspendu" | "ferme" }
  // POST /fermeture-compte { action: "fermer" | "rouvrir" }
  // -> { ok: true, fermetureCompte: { etat: "suspendu" | "actif" } }
  // En l'absence du champ serveur, aucun POST, aucune simulation ni persistance locale.
  function lireEtatFermetureCompte(compte) {
    const etat = compte?.fermetureCompte?.etat;
    return ["actif", "suspendu", "ferme"].includes(etat) ? etat : null;
  }

  function ajouterBlocFermetureCompte(fields, securite) {
    if (document.getElementById("lcdp-compte-fermeture")) return;
    const section = document.createElement("section");
    section.id = "lcdp-compte-fermeture";
    section.className = "lcdp-box-formulaire";
    section.dataset.lcdpCompteSection = "fermeture";
    section.setAttribute("aria-labelledby", "lcdp-mon-compte-titre-fermeture");

    const titre = document.createElement("h2");
    titre.id = "lcdp-mon-compte-titre-fermeture";
    titre.className = "lcdp-boxtext__title";
    titre.textContent = "Fermeture du compte";

    const actions = document.createElement("div");
    actions.className = "lcdp-box-formulaire__actions";
    const bouton = document.createElement("button");
    bouton.id = "lcdp-compte-fermeture-action";
    bouton.type = "button";
    bouton.className = "lcdp-dialogue-ref__bouton lcdp-dialogue-ref__bouton--suppression";
    bouton.textContent = "Fermer";
    bouton.disabled = true;
    bouton.addEventListener("click", gererFermetureCompte);
    actions.appendChild(bouton);

    section.append(titre, actions);
    if (securite) securite.insertAdjacentElement("afterend", section);
    else fields.appendChild(section);
  }

  function afficherFermetureCompte(compte) {
    const bouton = document.getElementById("lcdp-compte-fermeture-action");
    if (!bouton) return;
    const etat = lireEtatFermetureCompte(compte);
    const suspendu = etat === "suspendu";
    bouton.textContent = suspendu ? "Rouvrir mon compte" : "Fermer";
    bouton.classList.toggle("lcdp-dialogue-ref__bouton--principal", suspendu);
    bouton.classList.toggle("lcdp-dialogue-ref__bouton--suppression", !suspendu);
    bouton.hidden = etat === "ferme";
    bouton.disabled = fermetureCompteEnCours || !compte || etat === "ferme";

  }

  function construireAvertissementFermeture(message) {
    const paragraphes = [
      "Vous pouvez fermer votre compte membre. Cette action suspend votre compte pendant 30 jours. Cela signifie que vous pouvez accéder à votre compte sans qu’aucune nouvelle action ne soit possible. Par exemple, un compte suspendu empêche toute invitation ou annulation d’invitation, ainsi que tout accès planifié ou annulation d’accès.",
      "Vos abonnements ne sont toutefois pas annulés et les sommes dues avant la fin de la période de 30 jours restent exigibles.",
      "Vous pouvez rouvrir votre compte depuis ce même emplacement pendant la période de 30 jours. Passé ce délai, votre compte est définitivement fermé dans l’application. Il n’est plus accessible. Les sommes dues à cette date restent exigibles."
    ];
    message.textContent = paragraphes.join("\n\n") + "\n\nConsultez le ";
    const lien = document.createElement("a");
    lien.href = construireUrlPublic("/ESPACE-PUBLIC/reglement-app.html");
    lien.target = "_blank";
    lien.rel = "noopener noreferrer";
    lien.textContent = "règlement de l’application";
    message.append(lien, " pour plus d’information sur la fermeture du compte.");
  }


  // Dernière confirmation dans le wrapper de Mon compte. Aucun CODR conservé.
  async function confirmerFermetureCodr(slot) {
    const fragment = await chargerFragmentObjet("/HTMLBASE/02-dialogue-reference-suppression.html");
    slot.replaceChildren(fragment);
    const dialogue = slot.querySelector('[data-lcdp-dialogue-reference="suppression"]');
    const titre = slot.querySelector("[data-lcdp-dialogue-titre]");
    const message = slot.querySelector("[data-lcdp-dialogue-message]");
    const annuler = slot.querySelector('[data-lcdp-dialogue-action="conserver"]');
    const confirmer = slot.querySelector('[data-lcdp-dialogue-action="supprimer"]');
    if (!dialogue || !titre || !message || !annuler || !confirmer) throw Error("Dialogue de confirmation indisponible.");
    dialogue.setAttribute("role","region");
    dialogue.removeAttribute("aria-modal");
    titre.textContent = "Fermer votre compte";
    message.textContent = "Votre compte est suspendu pendant 30 jours à compter de votre confirmation.";
    annuler.textContent = "Annuler";
    confirmer.textContent = "Confirmer";
    const bloc = document.createElement("div");
    bloc.className = "lcdp-security-tunnel";
    bloc.dataset.securityStep = "2";
    const fields = document.createElement("div");
    fields.setAttribute("data-lcdp-fermeture-codr","");
    const consigne = document.createElement("p");
    consigne.className = "lcdp-dialogue-ref__message";
    consigne.textContent = "Vous avez deux essais.";
    consigne.setAttribute("aria-live","polite");
    const fieldset = document.createElement("fieldset");
    fieldset.className = "lcdp-box-champ-formulaire lcdp-box-champ-formulaire--code";
    const legend = document.createElement("legend");
    legend.className = "lcdp-box-champ-formulaire__label lcdp-box-champ-formulaire__label-zone";
    legend.textContent = "Saisissez votre CODR";
    const casesZone = document.createElement("div");
    casesZone.className = "lcdp-box-champ-formulaire__code-cases";
    const cases = Array.from({length:4},(_,i)=>{
      const champ=document.createElement("input");
      champ.type="password";
      champ.inputMode="text";
      champ.maxLength=4;
      champ.autocapitalize="characters";
      champ.spellcheck=false;
      champ.autocomplete="new-password";
      champ.setAttribute("aria-label","Mot "+(i+1));
      champ.setAttribute("data-code-value","");
      casesZone.appendChild(champ);
      return champ;
    });
    fieldset.append(legend,consigne,casesZone);
    const montrer=document.createElement("label");
    montrer.className="lcdp-box-champ-formulaire__checkbox-line";
    const afficher=document.createElement("input");
    afficher.type="checkbox";
    const libelle=document.createElement("span");
    libelle.textContent="Afficher mon CODR";
    montrer.append(afficher,libelle);
    const erreur=document.createElement("p");
    erreur.className="lcdp-box-formulaire__note lcdp-legal-lightbox__status--error";
    erreur.setAttribute("role","status");
    erreur.setAttribute("aria-live","polite");
    erreur.hidden=true;
    fields.append(fieldset,montrer,erreur);
    bloc.appendChild(fields);
    message.insertAdjacentElement("afterend",bloc);
    afficher.addEventListener("change",()=>cases.forEach(c=>{c.type=afficher.checked?"text":"password";}));
    cases.forEach((champ,i)=>{
      champ.addEventListener("input",()=>{
        champ.value=champ.value.toUpperCase().replace(/[^A-Z]/g,"").slice(0,4);
        if(champ.value.length===4&&i<3)cases[i+1].focus();
      });
      champ.addEventListener("keydown",e=>{
        if(e.key==="Backspace"&&!champ.value&&i>0)cases[i-1].focus();
        if(e.key==="Enter"){e.preventDefault();confirmer.click();}
      });
    });
    return await new Promise(resolve=>{
      let termine=false, occupe=false, bloque=false;
      function effacer(){cases.forEach(c=>{c.value="";c.type="password";});afficher.checked=false;}
      function terminer(valeur){
        if(termine)return;
        termine=true;effacer();document.removeEventListener("keydown",clavier);
        slot.replaceChildren();resolve(valeur);
      }
      function clavier(e){if(e.key==="Escape"&&!occupe){e.preventDefault();terminer(null);}}
      function afficherErreur(texte){erreur.textContent=texte;erreur.hidden=false;}
      annuler.addEventListener("click",()=>{if(!occupe)terminer(null);});
      document.addEventListener("keydown",clavier);
      confirmer.addEventListener("click",async()=>{
        if(occupe||termine||bloque)return;
        const mots=cases.map(c=>c.value);
        if(mots.some(m=>! /^[A-Z]{4}$/.test(m))){
          occupe=true;try{await afficherAlerteSuperposee("Saisissez les quatre mots de quatre lettres du CODR.",{profil:"information"});}finally{occupe=false;}return;
        }
        occupe=true;annuler.disabled=true;confirmer.disabled=true;afficher.disabled=true;cases.forEach(c=>c.disabled=true);
        try{
          const reponse=await fetch(ENDPOINT_MON_COMPTE_MEMBRE+"/fermeture-compte",{
            method:"POST",credentials:"include",cache:"no-store",
            headers:{"Accept":"application/json","Content-Type":"application/json"},
            body:JSON.stringify({action:"fermer",mots})
          });
          const resultat=await reponse.json().catch(()=>null);
          if(resultat?.reason==="codr_incorrect"||resultat?.reason==="fermeture_codr_bloquee"||resultat?.reason==="codr_disabled"){
            effacer();
            bloque=resultat.attemptsRemaining===0||resultat.reason!=="codr_incorrect";
            if(bloque){
              consigne.textContent="Aucun essai restant.";
              await afficherAlerteSuperposee((resultat.message||"Le CODR ne correspond pas.").replace(/code\s+R\b/gi,"CODR"),{profil:"information"});
            }else if(resultat.attemptsRemaining===1){
              consigne.textContent="Il vous reste un essai.";
              await afficherAlerteSuperposee("Le CODR ne correspond pas. Il vous reste un essai.",{profil:"information"});
            }else{
              bloque=true;
              afficherErreur("Le contrôle des essais n’a pas pu être confirmé.");
            }
            return;
          }
          terminer({reponse,resultat});
        }catch{
          terminer({reponse:null,resultat:null});
        }finally{
          mots.fill("");occupe=false;
          if(!termine){
            annuler.disabled=false;confirmer.disabled=bloque;afficher.disabled=bloque;
            cases.forEach(c=>c.disabled=bloque);
            if(bloque){consigne.tabIndex=-1;consigne.focus({preventScroll:true});}else cases[0].focus();
          }
        }
      });
      cases[0].focus();
    });
  }

  async function gererFermetureCompte() {
    if (fermetureCompteEnCours || !compteMembreActuel) return;
    const avant = lireEtatFermetureCompte(compteMembreActuel);
    if (avant === "ferme") return;
    const rouvrir = avant === "suspendu";
    const bouton = document.getElementById("lcdp-compte-fermeture-action");
    const parcours = ouvrirParcoursCompte("dialogue-fermeture-compte", rouvrir ? "Réouverture du compte" : "Fermeture du compte");
    if (!parcours) return;
    fermetureCompteEnCours = true;
    afficherFermetureCompte(compteMembreActuel);
    try {
      if (!rouvrir) {
        const continuer = await demanderSuppressionAlerte("", {
          titre: "Avertissement avant fermeture",
          avertissementFermeture: true,
          construireMessage: construireAvertissementFermeture,
          annuler: "Annuler",
          confirmer: "Continuer"
        }, parcours.contenu);
        if (!continuer) return;
      }
      let reponse, resultat;
      if (rouvrir) {
        const confirme = await demanderSuppressionAlerte("", {
          profil: "choix", titre: "Voulez-vous rouvrir votre compte ?",
          message: "", annuler: "Non", confirmer: "Oui"
        }, parcours.contenu);
        if (!confirme) return;
        reponse = await fetch(ENDPOINT_MON_COMPTE_MEMBRE + "/fermeture-compte", {
          method: "POST", credentials: "include", cache: "no-store",
          headers: {"Accept":"application/json","Content-Type":"application/json"},
          body: JSON.stringify({action:"rouvrir"})
        });
        resultat = await reponse.json().catch(()=>null);
      } else {
        if(!ENDPOINT_MON_COMPTE_MEMBRE)throw Error("Votre demande n’a pas pu être enregistrée.");
        const confirmation=await confirmerFermetureCodr(parcours.contenu);
        if(!confirmation)return;
        ({reponse,resultat}=confirmation);
        if(!reponse)throw Error("Votre demande n’a pas pu être enregistrée.");
      }
      if (reponse.status === 401) {
        redirigerConnexionMembre("inactive");
        return;
      }
      const attendu = rouvrir ? "actif" : "suspendu";
      if (!reponse.ok || resultat?.ok !== true ||
          lireEtatFermetureCompte(resultat) !== attendu) {
        throw Object.assign(new Error(messageErreurApi(resultat, "La modification du compte n’a pas pu être confirmée.")),{information:refusUtilisateurCompte(reponse,resultat)});
      }
      // Le changement d'affichage repose exclusivement sur la réponse du serveur.
      compteMembreActuel.fermetureCompte = resultat.fermetureCompte;
      afficherFermetureCompte(compteMembreActuel);
      await afficherInformationMembre(rouvrir ? "Votre compte est rouvert."
        : "Votre compte est suspendu pour une période de 30 jours.", "Information", null, "OK", parcours.contenu);
    } catch (erreur) {
      await afficherRetourCompte(erreur,erreur?.message || "La modification du compte n’a pas pu être confirmée.", parcours.contenu);
    } finally {
      fermetureCompteEnCours = false;
      afficherFermetureCompte(compteMembreActuel);
      parcours.fermer();
      if (bouton?.isConnected && !bouton.hidden && !bouton.disabled) bouton.focus();
    }
  }

  // DFA personnelles : versements effectués pendant l’année civile en cours.
  let versionChargementDfaCompte = 0;
  function ajouterBlocDfaCompte(fields, adresse) {
    if (fields.querySelector("#lcdp-compte-dfa")) return;
    const section = document.createElement("section");
    section.id = "lcdp-compte-dfa";
    section.className = "lcdp-box-formulaire";
    section.dataset.lcdpCompteSection = "dfa";
    section.setAttribute("aria-label","DFA personnelle cette année");
    section.innerHTML =
      '<div class="lcdp-box-champ-formulaire" data-lcdp-box-champ-formulaire>' +
        '<div class="lcdp-box-formulaire__options lcdp-box-formulaire__options--lecture">' +
          '<span class="lcdp-box-champ-formulaire__label">Ma DFA</span>' +
          '<button type="button" id="lcdp-compte-dfa-action" class="lcdp-ui-badge--action">Nouvelle DFA</button>' +
        '</div>' +
        '<div class="lcdp-box-formulaire__options lcdp-box-formulaire__options--lecture">' +
          '<span class="lcdp-text-muted">DFA personnelle cette année</span>' +
          '<div class="lcdp-box-formulaire__options">' +
            '<span id="lcdp-compte-dfa-nombre" class="lcdp-pastille-compteur" aria-label="Nombre de DFA personnelles versées cette année">–</span>' +
            '<button type="button" id="lcdp-compte-dfa-compteur" class="lcdp-button--repli" aria-expanded="true" aria-controls="lcdp-compte-dfa-liste" aria-label="Replier les DFA" disabled>−</button>' +
          '</div>' +
        '</div>' +
        '<div id="lcdp-compte-dfa-liste" class="lcdp-box-formulaire__fields lcdp-box-formulaire__contenu-repliable" aria-live="polite"></div>' +
        '<span id="lcdp-compte-dfa-resume" class="lcdp-text-muted" hidden></span>' +
      '</div>';
    const action = section.querySelector("#lcdp-compte-dfa-action");
    let ouvertureEnCours = false;
    action.addEventListener("click", async () => {
      if (ouvertureEnCours) return;
      ouvertureEnCours = true;
      action.setAttribute("aria-busy", "true");
      try {
        await window.LCDP_compteRessources?.controle;
        const controle=await window.LCDP_chargerControleCommande();
        await controle.ouvrirDestination(construireUrlMembre("/ESPACE-MEMBRE/dfa-membre.html?origine=mon-compte&vue=versement"),{
          origine:"mon-compte",
          verificationComplementaire:async()=>{
            const cfg=window.SITE_CONFIG||{};
            const endpoint=String(cfg.workerDfaUrl||cfg.WORKER_DFA_URL||(typeof cfg.apiUrl==="function"?cfg.apiUrl("dfa-api"):"")).replace(/\/+$/,"");
            if(!endpoint)throw Error("Le service DFA n’est pas configuré.");
            const r=await fetch(endpoint+"/contexte",{credentials:"include",cache:"no-store",signal:AbortSignal.timeout(15000),headers:{Accept:"application/json"}});
            const d=await r.json().catch(()=>null);
            if(!r.ok||!d?.ok){
              const message=String(d?.message||"Impossible de vérifier l’accès à la DFA.").replace(/Une DA validée est nécessaire/gi,"Un DA valide est nécessaire");
              if(["DFA_DA_INVALIDE","DFA_IDENTITE_INCOMPLETE","DA_INVALIDE"].includes(d?.code))return {titre:"Information",message};
              throw Error(message);
            }
            return null;
          }
        });
      } catch (error) {
        await afficherAlerte(error?.message || "Impossible de vérifier l’accès à la DFA.");
      } finally {
        ouvertureEnCours = false;
        action.removeAttribute("aria-busy");
        if (action.isConnected) action.focus({preventScroll:true});
      }
    });
    if (adresse) fields.insertBefore(section, adresse);
    else {
      const club = fields.querySelector('[data-lcdp-compte-section="participation"]');
      if (club) club.insertAdjacentElement("afterend",section);
      else fields.appendChild(section);
    }
    const bouton=section.querySelector("#lcdp-compte-dfa-compteur");
    bouton.addEventListener("click",()=>{
      if(!bouton.disabled)basculerDfaCompte(section,bouton.getAttribute("aria-expanded")!=="true",true);
    });
  }

  function basculerDfaCompte(section, ouvert, conserverPosition = false) {
    window.LCDP_actualiserRepli(section.querySelector("#lcdp-compte-dfa-compteur"),
      section.querySelector("#lcdp-compte-dfa-liste"), ouvert, "les DFA", conserverPosition);
  }

  function dateVersementDfaCompte(dfa) {
    return new Intl.DateTimeFormat("fr-FR",{timeZone:"Europe/Paris",day:"2-digit",month:"2-digit",year:"numeric"}).format(new Date(dfa.datepaiement));
  }

  function montantDfaCompte(dfa) {
    return new Intl.NumberFormat("fr-FR",{style:"currency",currency:"EUR"}).format(dfa.montantCentimes/100);
  }

  function libelleDfaCompte(dfa) {
    return dateVersementDfaCompte(dfa)+" · "+montantDfaCompte(dfa);
  }

  function filtrerDfaAnneeCompte(dotations, maintenant=new Date()) {
    const annee=new Intl.DateTimeFormat("fr-FR",{timeZone:"Europe/Paris",year:"numeric"});
    const courante=annee.format(maintenant);
    return dotations.filter(dfa=>annee.format(new Date(dfa.datepaiement))===courante)
      .sort((a,b)=>Date.parse(b.datepaiement)-Date.parse(a.datepaiement)||b.iddfa.localeCompare(a.iddfa));
  }

  let attestationDfaCompteEnCours = false;
  let ressourcesAttestationDfaCompte;
  function chargerRessourcesAttestationDfaCompte() {
    if (!ressourcesAttestationDfaCompte) {
      const charger = (tag, url) => new Promise((resolve, reject) => {
        const element = document.createElement(tag);
        if (tag === "link") { element.rel = "stylesheet"; element.href = url; }
        else element.src = url;
        element.onload = resolve;
        element.onerror = () => { element.remove(); reject(new Error("Objet attestation indisponible.")); };
        document.head.appendChild(element);
      });
      // Garder les objets propriétaires, mais ne les charger qu'à la consultation.
      ressourcesAttestationDfaCompte = Promise.all([
        charger("link", construireUrlObjet("/CSSBASE/lcdp-attestation-dfa.css")),
        charger("script", construireUrlObjet("/JSBASE/04-attestation-dfa.js"))
      ]).then(() => {
        if (!window.LCDP_ATTESTATION_DFA) throw Error("Objet attestation indisponible.");
      }).catch(error => { ressourcesAttestationDfaCompte = null; throw error; });
    }
    return ressourcesAttestationDfaCompte;
  }

  function raccorderAttestationDfaCompte(lien, dfa) {
    lien.hidden = !dfa?.attestationDisponible;
    lien.removeAttribute("href");
    if (!lien.hidden) {
      lien.href = ENDPOINT_MON_COMPTE_MEMBRE + "/dfa/attestation?iddfa=" + encodeURIComponent(dfa.iddfa);
      lien.setAttribute("aria-label","Consulter l’attestation de versement du " + libelleDfaCompte(dfa));
      lien.removeAttribute("target");
      lien.addEventListener("click", async event => {
        event.preventDefault();
        if (attestationDfaCompteEnCours || document.querySelector("[data-lcdp-attestation-dfa]")) return;
        attestationDfaCompteEnCours = true;
        lien.setAttribute("aria-busy","true");
        const attente = document.createElement("div");
        attente.className="lcdp-attente-plein-ecran";
        attente.setAttribute("role","status");
        attente.setAttribute("aria-label","Chargement de l’attestation DFA");
        attente.innerHTML='<div class="lcdp-loading-spinner" aria-hidden="true"><svg class="lcdp-loading-spinner__track" viewBox="0 0 36 36"><circle cx="18" cy="18" r="16" fill="none" stroke="currentColor" stroke-width="3"/></svg><svg class="lcdp-loading-spinner__arc" viewBox="0 0 36 36"><circle cx="18" cy="18" r="16" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-dasharray="100 75"/></svg><span class="lcdp-loading-spinner__dot"></span></div>';
        document.body.append(attente);
        try {
          const [reponse,fragment,asso,donateur,produitDfa,prix,champ] = await Promise.all([
            fetch(lien.href,{credentials:"include",cache:"no-store",signal:AbortSignal.timeout(15000),headers:{Accept:"text/html"}}),
            chargerFragmentObjet("/HTMLBASE/04-attestation-dfa.html"),
            chargerFragmentObjet("/HTMLBASE/04-card-asso.html"),
            chargerFragmentObjet("/HTMLBASE/04-card-donateur.html"),
            chargerFragmentObjet("/HTMLBASE/04-card-dfa.html"),
            chargerFragmentObjet("/HTMLBASE/04-card-prix.html"),
            chargerFragmentObjet("/HTMLBASE/03-champ-formulaire.html"),
            chargerRessourcesAttestationDfaCompte()
          ]);
          if(reponse.status===401){redirigerConnexionMembre("inactive");return;}
          if(!reponse.ok)throw Error("Attestation archivée indisponible.");
          const html=await reponse.text();
          const parcours=ouvrirParcoursCompte("lcdp-attestation-dfa-contenu","Attestation de versement DFA");
          if(!parcours)throw Error("Parcours de consultation indisponible.");
          try{
            await window.LCDP_ATTESTATION_DFA.ouvrir({
              html,dfa,fragment,cards:{asso,donateur,dfa:produitDfa,prix,champ},
              parcours,urlObjet:construireUrlObjet,afficherErreur:afficherAlerte
            });
          }catch(error){parcours.fermer();throw error;}
        } catch(error) {
          console.error("Attestation DFA :",error);
          attente.remove();
          await afficherAlerte(error?.message||"Impossible de consulter l’attestation.");
        } finally {
          attente.remove();
          attestationDfaCompteEnCours=false;
          lien.removeAttribute("aria-busy");
        }
      });
    }
  }

  async function actualiserBlocDfaCompte() {
    const section = document.getElementById("lcdp-compte-dfa");
    if (!section) return;
    const version = ++versionChargementDfaCompte;
    const resume=section.querySelector("#lcdp-compte-dfa-resume");
    const bouton=section.querySelector("#lcdp-compte-dfa-compteur");
    const nombre=section.querySelector("#lcdp-compte-dfa-nombre");
    const liste=section.querySelector("#lcdp-compte-dfa-liste");
    resume.textContent="Chargement…";
    resume.hidden=false;
    nombre.textContent="–";
    bouton.disabled=true;
    liste.replaceChildren();
    basculerDfaCompte(section,true);
    try {
      if(!ENDPOINT_MON_COMPTE_MEMBRE)throw Error("Service DFA non configuré.");
      const r=await fetch(ENDPOINT_MON_COMPTE_MEMBRE+"/dfa",{credentials:"include",cache:"no-store",signal:AbortSignal.timeout(15000),headers:{Accept:"application/json"}});
      if(r.status===401){redirigerConnexionMembre("inactive");return;}
      const d=await r.json().catch(()=>null);
      if(!r.ok||d?.ok!==true||!Array.isArray(d.dotations))throw Error(d?.message||"Historique DFA indisponible.");
      if(version!==versionChargementDfaCompte)return;
      const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      if(d.dotations.some(x=>!uuid.test(x?.iddfa||"")||!Number.isFinite(Date.parse(x.datepaiement))||!Number.isSafeInteger(x.montantCentimes)||typeof x.attestationDisponible!=="boolean"))throw Error("Historique DFA invalide.");
      const dotations=filtrerDfaAnneeCompte(d.dotations);
      nombre.textContent=String(dotations.length);
      if(!dotations.length){resume.textContent="Aucune DFA versée cette année";return;}
      const fragment=await chargerFragmentObjet("/HTMLBASE/04-card-dfa.html");
      if(version!==versionChargementDfaCompte)return;
      const modele=fragment.querySelector("template[data-lcdp-card-dfa-produit]");
      if(!modele?.content.firstElementChild)throw Error("Carte DFA indisponible.");
      const cartes=document.createDocumentFragment();
      for(const dfa of dotations){
        const carte=modele.content.firstElementChild.cloneNode(true);
        const montant=carte.querySelector("[data-lcdp-card-dfa-montant]");
        const date=carte.querySelector("[data-lcdp-card-dfa-attribution]");
        const label=date?.previousElementSibling;
        if(!montant||!date||!label)throw Error("Carte DFA incomplète.");
        montant.textContent=montantDfaCompte(dfa);
        label.textContent="Versement";
        date.textContent=dateVersementDfaCompte(dfa);
        const lien=document.createElement("a");
        lien.className="lcdp-ui-badge--action";
        lien.textContent="Attestation";lien.target="_blank";lien.rel="noopener noreferrer";
        raccorderAttestationDfaCompte(lien,dfa);
        if(!lien.hidden)montant.closest(".lcdp-box-card-produit__ligne").appendChild(lien);
        else {
          const detail=document.createElement("span");
          detail.className="lcdp-text-muted";
          detail.textContent="Attestation indisponible";
          montant.closest(".lcdp-box-card-produit__ligne").appendChild(detail);
        }
        cartes.appendChild(carte);
      }
      liste.replaceChildren(cartes);
      resume.hidden=true;
      bouton.disabled=false;
      basculerDfaCompte(section,true);
    } catch (error) {
      if(version!==versionChargementDfaCompte)return;
      console.error("Historique DFA indisponible :",error);
      resume.textContent="Impossible de charger les DFA.";
      resume.hidden=false;
      nombre.textContent="–";
      bouton.disabled=true;
    }
  }

  // Petit bloc Club, placé immédiatement après Membre.
  function ajouterBlocAbonnementCompte(fields) {
    if (fields.querySelector("#lcdp-compte-abonnement")) return;
    const club = fields.querySelector('[data-lcdp-compte-section="participation"]');
    const membre = club?.querySelector("#champ-statut-membre")?.closest("[data-lcdp-box-champ-formulaire]");
    if (!membre) return;
    const section = document.createElement("div");
    section.id = "lcdp-compte-abonnement";
    section.className = "lcdp-box-champ-formulaire";
    section.setAttribute("data-lcdp-box-champ-formulaire", "");
    section.setAttribute("aria-label", "Abonnements en cours / à venir");
    section.innerHTML =
      '<div class="lcdp-box-formulaire__options lcdp-box-formulaire__options--lecture">' +
        '<span class="lcdp-box-champ-formulaire__label">Abonnement</span>' +
        '<button type="button" id="lcdp-compte-abonnement-action" class="lcdp-ui-badge--action lcdp-ui-badge--neutral">Nouvel abonnement</button>' +
      '</div>' +
      '<div class="lcdp-box-formulaire__options lcdp-box-formulaire__options--lecture">' +
        '<span class="lcdp-text-muted">En cours / à venir</span>' +
        '<div class="lcdp-box-formulaire__options">' +
          '<span id="lcdp-compte-abonnement-nombre" class="lcdp-pastille-compteur" aria-label="Nombre d’abonnements en cours ou à venir">–</span>' +
          '<button type="button" id="lcdp-compte-abonnement-compteur" class="lcdp-button--repli" aria-expanded="true" aria-controls="lcdp-compte-abonnement-liste" aria-label="Replier les abonnements" disabled>−</button>' +
        '</div>' +
      '</div>' +
      '<div id="lcdp-compte-abonnement-liste" class="lcdp-box-formulaire__fields lcdp-box-formulaire__contenu-repliable" aria-live="polite"></div>' +
      '<span id="lcdp-compte-abonnement-resume" class="lcdp-text-muted" hidden></span>';
    section.appendChild(creerActionFacturesCompte("voir-factures-abonnements-membre"));
    const action = section.querySelector("#lcdp-compte-abonnement-action");
    action.addEventListener("click", () => {
      // Ne pas quitter Mon compte tant que les conditions d'ouverture ne sont pas confirmées.
      void ouvrirDepuisCompte(construireUrlMembre("/ESPACE-MEMBRE/reserver-membre.html?mode=aboreza&origine=mon-compte"),{fonctionnalite:"abonnement"});
    });
    membre.insertAdjacentElement("afterend", section);
    const bouton = section.querySelector("#lcdp-compte-abonnement-compteur");
    bouton.addEventListener("click", () => {
      if (!bouton.disabled) basculerAbonnementsCompte(section, bouton.getAttribute("aria-expanded") !== "true", true);
    });
  }

  function basculerAbonnementsCompte(section, ouvert, conserverPosition = false) {
    window.LCDP_actualiserRepli(section.querySelector("#lcdp-compte-abonnement-compteur"),
      section.querySelector("#lcdp-compte-abonnement-liste"), ouvert, "les abonnements", conserverPosition);
  }

  function lireDateAbonnementCompte(valeur) {
    const morceaux = String(valeur || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!morceaux) return null;
    const a = Number(morceaux[1]), m = Number(morceaux[2]), j = Number(morceaux[3]);
    const date = new Date(a, m - 1, j);
    return date.getFullYear() === a && date.getMonth() === m - 1 && date.getDate() === j ? date : null;
  }

  function formaterDateAbonnementCompte(valeur) {
    const date = lireDateAbonnementCompte(valeur);
    return date ? date.toLocaleDateString("fr-FR") : "";
  }

  function libelleAbonnementCompte(abo) {
    const brut = String(abo?.typabo || abo?.abonnement || "").trim();
    const match = brut.toUpperCase().match(/^(1J|1M|3M|6M|1A)(?:F(?:4|7|10))?$/);
    return match ? match[1] : brut;
  }

  function libelleCommercialAbonnementCompte(abo) {
    const nom = typeof abo?.nomabo === "string" ? abo.nomabo.trim() : "";
    const duree = String(abo?.dureeAbonnement || abo?.typabo || abo?.abonnement || "").trim();
    if (!nom) return duree ? "Nom d’abonnement indisponible (" + duree + ")" : "Nom d’abonnement indisponible";
    if (!duree || nom === duree) return nom;
    const suffixe = " " + duree;
    const base = nom.toUpperCase().endsWith(suffixe.toUpperCase()) ? nom.slice(0, -suffixe.length).trim() : nom;
    return base + " (" + duree + ")";
  }

  function abonnementAnnuleCompte(abo) {
    const statut = String(abo?.commande?.statutPaiement ||
      abo?.commande?.statutabo || abo?.statutabo ||
      abo?.statutpaiement || abo?.statutPaiement || "")
      .trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    return statut === "cancd" || statut.includes("annul");
  }

  function rangAbonnementCompte(abo, aujourdHui) {
    if (abonnementAnnuleCompte(abo)) return 2;
    const debut = lireDateAbonnementCompte(abo?.debut);
    const fin = lireDateAbonnementCompte(abo?.fin);
    if (debut && fin && debut <= aujourdHui && fin >= aujourdHui) return 0;
    if (debut && debut > aujourdHui) return 1;
    return 2;
  }

  function trierAbonnementsCompte(abonnements) {
    // Un seul ordre pour l'historique : date de début la plus récente d'abord.
    // Aucun regroupement par statut, les abonnements ne se chevauchent pas.
    return abonnements.slice().sort((a, b) => {
      const dateA = lireDateAbonnementCompte(a?.debut)?.getTime() ?? -Infinity;
      const dateB = lireDateAbonnementCompte(b?.debut)?.getTime() ?? -Infinity;
      return dateB - dateA;
    });
  }

  function joursRestantsRetractationCompte(abo, maintenant = new Date()) {
    if (abo?.origineBienfaiteur === true || abo?.motifRetractation === "bienfaiteur" || abo?.retractationPossible !== true) return null;
    const date = new Date(abo.dateSouscription || "");
    if (!Number.isFinite(date.getTime()) || date > maintenant) return null;
    const format = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit"
    });
    const jour = valeur => {
      const p = format.formatToParts(valeur);
      const n = type => Number(p.find(v => v.type === type)?.value);
      return Date.UTC(n("year"), n("month") - 1, n("day"));
    };
    const reste = 14 - (jour(maintenant) - jour(date)) / 86400000;
    return Number.isInteger(reste) && reste >= 0 && reste <= 14 ? reste : null;
  }

  function libellesExtensionsCompte(abo) {
    if (!Array.isArray(abo?.optionsExtensions)) return "";
    return abo.optionsExtensions.filter(option => typeof option?.code === "string" && option.code.trim())
      .map(option => option.code.trim() +
        (option.code.trim() === "+5 DUO+" && Number.isInteger(option.multiplicateur) && option.multiplicateur > 1
          ? " (" + option.multiplicateur + " mois)" : "")).join(" · ");
  }

  function messageRetractationCompte(abo, jours) {
    if (jours !== null) return "La demande de rétractation n’est pas encore disponible depuis cet emplacement.";
    if (abo.retractationDemandee === true || abo.motifRetractation === "avoir")
      return "Une demande de rétractation ou un avoir existe déjà pour cet abonnement.";
    if (abo.motifRetractation === "1J" || libelleAbonnementCompte(abo) === "1J")
      return "Cet abonnement ne dispose pas d’une période de rétractation.";
    if (abo.motifRetractation === "renonciation")
      return "Vous avez renoncé à la période de rétractation pour cet abonnement.";
    if (abo.motifRetractation === "close" || (abo.retractationPossible === true && jours === null && abo.dateSouscription))
      return "La période de rétractation est close.";
    return "Le droit de rétractation n’est pas disponible ou n’a pas pu être vérifié.";
  }

  async function remplirHistoriqueAbonnementsCompte(conteneur, abonnements, version) {
    const fragment = await chargerFragmentObjet("/HTMLBASE/04-card-abo-souscrit.html");
    const modele = fragment.querySelector("[data-lcdp-box-card-abo-souscrit]");
    if (!modele) throw new Error("Card abonnement indisponible.");
    if (version !== versionChargementAbonnementsCompte || !conteneur.isConnected) return;
    const liste = document.createDocumentFragment();
    abonnements.forEach(abo => {
      const item = modele.cloneNode(true);
      const ligne = item.querySelector(".lcdp-box-card-abo-souscrit__entete");
      const texte = item.querySelector("[data-lcdp-card-abonnement-type]");
      const periode = item.querySelector("[data-lcdp-card-abonnement-periode]");
      if (!ligne || !texte || !periode) throw new Error("Card abonnement incomplète.");
      const debut = formaterDateAbonnementCompte(abo.debutParis || abo.debut);
      const fin = formaterDateAbonnementCompte(abo.finParis || abo.fin);
      const annule = abonnementAnnuleCompte(abo);
      texte.textContent = libelleCommercialAbonnementCompte(abo);
      periode.textContent = debut && fin ? "du " + debut + " au " + fin : "Période indisponible";
      if (!annule) {
        const bouton = document.createElement("button");
        bouton.type = "button";
        const actualiser = () => {
          const jours = joursRestantsRetractationCompte(abo);
          bouton.className = "lcdp-ui-badge--action lcdp-ui-badge--" + (jours === null ? "neutral" : "red");
          bouton.textContent = "Annuler" + (jours === null ? "" : " · J-" + jours);
          bouton.setAttribute("aria-label", bouton.textContent + " : " + texte.textContent);
          bouton.disabled = abo.origineBienfaiteur === true || abo.motifRetractation === "bienfaiteur";
          return jours;
        };
        actualiser();
        let parcoursEnCours = false;
        bouton.addEventListener("click", async () => {
          if (bouton.disabled || parcoursEnCours) return;
          parcoursEnCours = true;
          let parcours = null;
          try {
            const jours = actualiser();
            const message = abo.resiliation === true
              ? "Votre demande de résiliation est enregistrée."
              : messageRetractationCompte(abo, jours);
            const fragment = await chargerFragmentObjet("/HTMLBASE/02-dialogue-reference-information.html");
            if (!bouton.isConnected) return;
            parcours = ouvrirParcoursCompte("dialogue-retractation-compte", "Rétractation");
            if (!parcours) return;
            await afficherInformationMembre(message, abo.resiliation === true ? "Résiliation de l’abonnement" : "Rétractation", fragment, "Fermer", parcours.contenu,
              message === "La période de rétractation est close." ? abo : null);
          } catch (erreur) {
            console.error("Parcours de rétractation indisponible :", erreur);
            if (!parcours && bouton.isConnected) {
              parcours = ouvrirParcoursCompte("dialogue-retractation-compte", "Rétractation");
            }
            if (parcours) {
              try {
                await afficherAlerte("Impossible d’ouvrir les informations de rétractation. Veuillez réessayer.", parcours.contenu);
              } catch (erreurAlerte) {
                console.error("Dialogue d’erreur indisponible :", erreurAlerte);
              }
            }
          } finally {
            parcours?.fermer();
            parcoursEnCours = false;
            if (parcours && bouton.isConnected) bouton.focus();
          }
        });
        ligne.appendChild(bouton);
        const extensions = libellesExtensionsCompte(abo);
        if (extensions) {
          const detail = document.createElement("span");
          detail.className = "lcdp-text-muted";
          detail.textContent = extensions;
          item.appendChild(detail);
        }
      }
      liste.appendChild(item);
    });
    conteneur.replaceChildren(liste);
  }

  // Présentation uniquement : un compteur vide est représenté par un tiret.
  function libelleCompteurCompte(nombre) {
    return Number.isSafeInteger(nombre) && nombre > 0 ? String(nombre) : "–";
  }

  function afficherAbonnementVideCompte(resume, bouton, daValidee) {
    resume.textContent = daValidee
      ? "Aucun abonnement souscrit"
      : "Vous ne pouvez pas encore souscrire d’abonnement";
    resume.classList.add("lcdp-text-muted");
    resume.hidden = false;
    bouton.disabled = true;
  }

  function actualiserActionNouvelAbonnementCompte(action, statuda) {
    const autorise = normaliserStatudaCompte(statuda) === "oui";
    action.classList.toggle("lcdp-ui-badge--neutral", !autorise);
  }

  async function actualiserBlocAbonnementCompte(compte) {
    const section = document.getElementById("lcdp-compte-abonnement");
    if (!section) return;
    const version = ++versionChargementAbonnementsCompte;
    let da = "";
    const action = section.querySelector("#lcdp-compte-abonnement-action");
    actualiserActionNouvelAbonnementCompte(action, null);
    section.hidden = false;
    const resume = section.querySelector("#lcdp-compte-abonnement-resume");
    const nombre = section.querySelector("#lcdp-compte-abonnement-nombre");
    const bouton = section.querySelector("#lcdp-compte-abonnement-compteur");
    const liste = section.querySelector("#lcdp-compte-abonnement-liste");
    resume.textContent = "Chargement des abonnements…";
    resume.hidden = false;
    resume.classList.add("lcdp-text-muted");
    nombre.textContent = "–";
    bouton.disabled = true;
    basculerAbonnementsCompte(section, true);
    liste.replaceChildren();
    // Le DA conditionne la souscription ordinaire, jamais la consultation des abonnements déjà souscrits.
    try {
      if (!ENDPOINT_ABONNEMENTS_COMPTE) throw new Error("Service non configuré.");
      const reponse = await fetch(ENDPOINT_ABONNEMENTS_COMPTE + "/mes-abonnements", {
        credentials: "include", cache: "no-store",
        headers: { "Accept": "application/json" }
      });
      if (reponse.status === 401) {
        redirigerConnexionMembre("inactive");
        return;
      }
      const donnees = await reponse.json().catch(() => null);
      if (!reponse.ok || !donnees || (donnees.ok !== true && donnees.success !== true) ||
          !Array.isArray(donnees.abonnements)) {
        throw new Error(donnees?.message || "Service indisponible.");
      }
      if (version !== versionChargementAbonnementsCompte) return;

      // Le statut de DA détermine la couleur ; les contrôles d’accès restent dans ABO-RÉZA.
      da = normaliserStatudaCompte(donnees.statuda);
      actualiserActionNouvelAbonnementCompte(action, da);
      const abonnements = donnees.abonnements;
      const maintenant = new Date();
      const aujourdHui = new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate());
      const tries = trierAbonnementsCompte(abonnements);
      const visibles = tries.filter(abo => !abonnementAnnuleCompte(abo) && (typeof abo.enCoursOuAvenir === "boolean" ? abo.enCoursOuAvenir : rangAbonnementCompte(abo, aujourdHui) < 2));
      nombre.textContent = String(visibles.length);
      if (!visibles.length) {
        afficherAbonnementVideCompte(resume, bouton, da === "oui");
        resume.textContent = "Aucun abonnement en cours ou à venir.";
        return;
      }
      await remplirHistoriqueAbonnementsCompte(liste, visibles, version);
      if (version !== versionChargementAbonnementsCompte || !section.isConnected) return;
      resume.hidden = true;
      bouton.disabled = false;
      basculerAbonnementsCompte(section, true);
    } catch (erreur) {
      if (version !== versionChargementAbonnementsCompte) return;
      console.error("Historique des abonnements indisponible :", erreur);
      resume.textContent = "Impossible de charger les abonnements.";
      resume.hidden = false;
      nombre.textContent = "–";
      bouton.disabled = true;
    }
  }

  // Deux raccourcis dans Statut membre, sous le bloc Points club / badges.
  // Les listes proviennent exclusivement du Worker de compte authentifié.
  function ajouterBlocRelationsInvitationsCompte(statut) {
    if (!statut || statut.querySelector("#lcdp-compte-relations")) return;
    const bloc = document.createElement("div");
    bloc.id = "lcdp-compte-relations";
    bloc.className = "lcdp-box-formulaire__fields";
    bloc.innerHTML = `
      <div class="lcdp-box-formulaire__options lcdp-box-formulaire__options--lecture">
        <span class="lcdp-boxtext__content">Mes invités</span>
        <button type="button" class="lcdp-button--compteur"
          data-lcdp-relations-ouvrir="invite" aria-expanded="false"
          aria-controls="lcdp-compte-relations-invite"
          aria-label="Afficher la liste des invités">
          <span data-lcdp-relations-nombre="invite">–</span>
        </button>
      </div>
      <div id="lcdp-compte-relations-invite" class="lcdp-boxtext__content lcdp-box-formulaire__liste-depliee" data-lcdp-compte-relations-liste
        aria-live="polite" hidden>Chargement des invités…</div>
      <div class="lcdp-box-formulaire__options lcdp-box-formulaire__options--lecture">
        <span class="lcdp-boxtext__content">Mes « invitants »</span>
        <button type="button" class="lcdp-button--compteur"
          data-lcdp-relations-ouvrir="invitant" aria-expanded="false"
          aria-controls="lcdp-compte-relations-invitant"
          aria-label="Afficher la liste des invitants">
          <span data-lcdp-relations-nombre="invitant">–</span>
        </button>
      </div>
      <div id="lcdp-compte-relations-invitant" class="lcdp-boxtext__content lcdp-box-formulaire__liste-depliee" data-lcdp-compte-relations-liste
        aria-live="polite" hidden>Chargement des invitants…</div>
      <div class="lcdp-box-formulaire__options lcdp-box-formulaire__options--lecture">
        <span class="lcdp-boxtext__content">Mes coachs</span>
        <button type="button" class="lcdp-button--compteur"
          data-lcdp-relations-ouvrir="coach" aria-expanded="false"
          aria-controls="lcdp-compte-relations-coach"
          aria-label="Afficher la liste de mes coachs">
          <span data-lcdp-relations-nombre="coach">–</span>
        </button>
      </div>
      <div id="lcdp-compte-relations-coach" class="lcdp-boxtext__content lcdp-box-formulaire__liste-depliee" data-lcdp-compte-relations-liste
        aria-live="polite" hidden>Chargement des coachs…</div>`;
    statut.appendChild(bloc);
    const equipement=document.createElement("section");
    equipement.id="lcdp-compte-equipements-presence";
    equipement.className="lcdp-box-formulaire__fields";
    equipement.setAttribute("aria-labelledby","lcdp-compte-equipements-titre");
    const titreEquipement=document.createElement("h3");
    titreEquipement.id="lcdp-compte-equipements-titre";
    titreEquipement.className="lcdp-box-champ-formulaire__heading";
    titreEquipement.textContent="ÉQUIPEMENT D’ACCÈS";
    equipement.appendChild(titreEquipement);
    const telephone=document.getElementById("champ-telephone-membre")?.closest("[data-lcdp-box-champ-formulaire]");
    if(telephone)equipement.appendChild(telephone);
    const temoins=document.createElement("div");
    temoins.id="lcdp-compte-equipements-temoins";
    temoins.className="lcdp-box-formulaire__fields";
    temoins.setAttribute("aria-live","polite");
    equipement.appendChild(temoins);
    initialiserZoneSelfie("duoday",bloc);
    const selfieDuo = statut.querySelector("#zone-selfie-duoday");
    if (selfieDuo) bloc.insertAdjacentElement("beforebegin", selfieDuo);
    bloc.insertAdjacentElement("afterend",equipement);

    bloc.querySelectorAll("[data-lcdp-relations-ouvrir]").forEach(bouton => {
      bouton.addEventListener("click", () => {
        const type = bouton.dataset.lcdpRelationsOuvrir;
        const liste = bloc.querySelector("#lcdp-compte-relations-" + type);
        if (!liste) return;
        const ouvrir = liste.hidden;
        bloc.querySelectorAll("[data-lcdp-relations-ouvrir]").forEach(autre => {
          autre.setAttribute("aria-expanded", String(autre === bouton && ouvrir));
        });
        bloc.querySelectorAll("[data-lcdp-compte-relations-liste]").forEach(autre => {
          autre.hidden = autre !== liste || !ouvrir;
        });
      });
    });
    chargerRelationsInvitationsCompte(bloc);
  }

  function afficherListeRelationsCompte(conteneur, personnes, messageVide, personnesSeules = false) {
    if (!conteneur) return;
    conteneur.replaceChildren();
    if (!personnes.length) {
      const vide = document.createElement("p");
      vide.className = "lcdp-text-muted";
      vide.textContent = messageVide;
      conteneur.appendChild(vide);
      return;
    }
    const liste = document.createElement("ul");
    liste.className = "lcdp-boxtext__content";
    personnes.forEach(personne => {
      const ligne = document.createElement("li");
      ligne.className = "lcdp-box-card-membre lcdp-box-card-membre--compacte";
      const identite = document.createElement("span");
      identite.className = "lcdp-text-strong-left lcdp-box-card-membre__nom";
      identite.textContent = [personne.prenom, personne.nom].filter(Boolean).join(" ") ||
        String(personne.email || "").trim() || "Membre";
      ligne.appendChild(identite);
      if (personnesSeules) {
        liste.appendChild(ligne);
        return;
      }
      const email = String(personne.email || "").trim();
      if (email && identite.textContent.toLowerCase() !== email.toLowerCase()) {
        const adresse = document.createElement("span");
        adresse.className = "lcdp-text-muted lcdp-box-card-membre__information";
        adresse.textContent = email;
        ligne.appendChild(adresse);
      }
      if (personne.categorie === "duo" || personne.categorie === "famille") {
        const categorie = document.createElement("span");
        categorie.className = "lcdp-text-muted lcdp-box-card-membre__information";
        categorie.textContent = personne.categorie === "duo" ? "Invité DUO" : "Invité FAMILLE";
        ligne.appendChild(categorie);
      }
      const date = personne.date ? new Date(personne.date) : null;
      if (date && !Number.isNaN(date.getTime())) {
        const mention = document.createElement("span");
        mention.className = "lcdp-text-muted lcdp-box-card-membre__information";
        mention.textContent = "Invitation du " + date.toLocaleDateString("fr-FR");
        ligne.appendChild(mention);
      }
      liste.appendChild(ligne);
    });
    conteneur.appendChild(liste);
  }

  // Comptage par abonnement, indépendamment du nombre d'accès auxquels un
  // même contact est invité. Les données sont lues sur les routes authentifiées.
  function jourParisInvitesCompte(valeur) {
    const date = new Date(valeur || "");
    if (Number.isNaN(date.getTime())) return "";
    const parties = new Intl.DateTimeFormat("fr-FR", {
      timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit"
    }).formatToParts(date);
    const valeurPartie = nom => parties.find(partie => partie.type === nom)?.value || "";
    return [valeurPartie("year"),valeurPartie("month"),valeurPartie("day")].join("-");
  }

  function afficherInvitesParAbonnementCompte(conteneur, abonnements) {
    conteneur.replaceChildren();
    if (!abonnements.length) {
      const vide = document.createElement("p");
      vide.className = "lcdp-text-muted";
      vide.textContent = "Aucun abonnement en cours ou à venir.";
      conteneur.appendChild(vide);
      return;
    }
    for (const abonnement of abonnements) {
      const section = document.createElement("section");
      section.className = "lcdp-box-formulaire__fields";
      const entete = document.createElement("div");
      entete.className = "lcdp-box-formulaire__options lcdp-box-formulaire__options--lecture";
      const nom = document.createElement("span");
      nom.className = "lcdp-boxtext__content";
      const dateDebut = formaterDateAbonnementCompte(abonnement.debut);
      const dateFin = formaterDateAbonnementCompte(abonnement.fin);
      nom.textContent = [libelleAbonnementCompte(abonnement),
        dateDebut && dateFin ? "du " + dateDebut + " au " + dateFin : ""]
        .filter(Boolean).join(" ");
      const nombre = document.createElement("span");
      nombre.className = "lcdp-text-muted";
      nombre.textContent = abonnement.personnes.length + " invité" +
        (abonnement.personnes.length > 1 ? "s" : "");
      entete.append(nom,nombre);
      section.appendChild(entete);
      const liste = document.createElement("ul");
      liste.className = "lcdp-boxtext__content";
      if (!abonnement.personnes.length) {
        const vide = document.createElement("li");
        vide.className = "lcdp-text-muted";
        vide.textContent = "Aucun invité.";
        liste.appendChild(vide);
      } else {
        for (const personne of abonnement.personnes) {
          const item = document.createElement("li");
          item.className = "lcdp-box-card-membre lcdp-box-card-membre--compacte";
          const nomComplet = [personne.prenom,personne.nom].filter(Boolean).join(" ").trim();
          const identite = document.createElement("span");
          identite.className = "lcdp-text-strong-left lcdp-box-card-membre__nom";
          identite.textContent = nomComplet || personne.email;
          item.appendChild(identite);
          if (nomComplet && personne.email) {
            const email = document.createElement("span");
            email.className = "lcdp-text-muted lcdp-box-card-membre__information";
            email.textContent = personne.email;
            item.appendChild(email);
          }
          liste.appendChild(item);
        }
      }
      section.appendChild(liste);
      conteneur.appendChild(section);
    }
  }

  async function chargerInvitesParAbonnementCompte(conteneur, compteur, relations) {
    if (!ENDPOINT_ABONNEMENTS_COMPTE || !ENDPOINT_PLANNING_COMPTE ||
        !ENDPOINT_INVITER_MEMBRE) throw new Error("Service non configuré.");

    const charger = async url => {
      const reponse = await fetch(url, {
        credentials: "include", cache: "no-store",
        headers: { "Accept": "application/json" }
      });
      if (reponse.status === 401) {
        redirigerConnexionMembre("inactive");
        throw new Error("Session membre inactive.");
      }
      const donnees = await reponse.json().catch(() => null);
      if (!reponse.ok || !donnees || (donnees.ok !== true && donnees.success !== true)) {
        throw new Error(donnees?.message || "Service indisponible.");
      }
      return donnees;
    };
    const [donneesAbos, donneesAcces] = await Promise.all([
      charger(ENDPOINT_ABONNEMENTS_COMPTE + "/mes-abonnements"),
      charger(ENDPOINT_PLANNING_COMPTE + "/mes-reservations")
    ]);
    if (!Array.isArray(donneesAbos.abonnements) ||
        !Array.isArray(donneesAcces.reservations)) {
      throw new Error("Liste des abonnements ou des accès invalide.");
    }

    const aujourdHui = jourParisInvitesCompte(new Date());
    const groupes = donneesAbos.abonnements.filter(abo => {
      const statut = String(abo.statutabo || "").trim().toLowerCase();
      const fin = jourParisInvitesCompte(abo.fin);
      return !abonnementAnnuleCompte(abo) && statut === "paye" &&
        fin && fin >= aujourdHui;
    }).map(abo => ({ ...abo, contacts: new Map(), reservations: [] }))
      .sort((a,b) => jourParisInvitesCompte(a.debut).localeCompare(jourParisInvitesCompte(b.debut)));

    const identites = new Map();
    for (const personne of (relations?.invites || [])) {
      const email = String(personne.email || "").trim().toLowerCase();
      if (email) identites.set(email, personne);
    }
    const ajouter = (abo, contact) => {
      const email = String(contact.email || contact.emailmembre || "").trim().toLowerCase();
      if (!email) return;
      const details = identites.get(email) || {};
      const nom = String(contact.nom || contact.nommembre || details.nom || "").trim();
      const prenom = String(contact.prenom || contact.prenommembre || details.prenom || "").trim();
      const personneExistante = abo.contacts.get(email);
      if (!personneExistante || (!personneExistante.nom && nom)) {
        abo.contacts.set(email, { email, nom, prenom });
      }
    };

    for (const reservation of donneesAcces.reservations) {
      if (!reservation?.idflux || reservation.invitation === true ||
          String(reservation.statut || "").toLowerCase() === "cancd") continue;
      const dateReservation = jourParisInvitesCompte(reservation.datebookd);
      if (!dateReservation) continue;
      const correspondances = groupes.filter(abo =>
        jourParisInvitesCompte(abo.debut) <= dateReservation &&
        dateReservation <= jourParisInvitesCompte(abo.fin)
      );
      if (correspondances.length > 1) {
        throw new Error("Rattachement d'abonnement ambigu pour un accès.");
      }
      if (correspondances.length === 1) correspondances[0].reservations.push(reservation);
    }

    // Le carnet inviteabo est par abonnement. Une seule lecture de contexte par
    // abonnement suffit ; la lecture des accès conserve les invitations historiques.
    for (const abonnement of groupes) {
      if (!abonnement.reservations.length) continue;
      const idflux = String(abonnement.reservations[0].idflux);
      const urlContexte = ENDPOINT_INVITER_MEMBRE +
        "/invites-abonnement/contexte?idflux=" + encodeURIComponent(idflux);
      const reponseContexte = await fetch(urlContexte, {
        credentials: "include", cache: "no-store",
        headers: { "Accept": "application/json" }
      });
      if (reponseContexte.status === 401) {
        redirigerConnexionMembre("inactive");
        throw new Error("Session membre inactive.");
      }
      if (reponseContexte.ok) {
        const contexte = await reponseContexte.json().catch(() => null);
        if (contexte?.ok !== true || !Array.isArray(contexte.contacts?.duo) ||
            !Array.isArray(contexte.contacts?.famille)) {
          throw new Error("Carnet des invités de cet abonnement invalide.");
        }
        [...contexte.contacts.duo,...contexte.contacts.famille].forEach(contact =>
          ajouter(abonnement,contact));
      } else if (reponseContexte.status !== 404) {
        throw new Error("Carnet des invités indisponible pour cet abonnement.");
      }
      for (let debut = 0; debut < abonnement.reservations.length; debut += 4) {
        const lot = abonnement.reservations.slice(debut,debut + 4);
        await Promise.all(lot.map(async reservation => {
          const data = await charger(ENDPOINT_INVITER_MEMBRE +
            "/invites?idflux=" + encodeURIComponent(String(reservation.idflux)));
          if (!Array.isArray(data.invites)) throw new Error("Invités de l'accès invalides.");
          data.invites.forEach(contact => {
            if (String(contact.invit || "true").toLowerCase() !== "cancd") {
              ajouter(abonnement,contact);
            }
          });
        }));
      }
    }

    const resultat = groupes.map(abo => ({
      ...abo,
      personnes: Array.from(abo.contacts.values())
        .sort((a,b) => (a.nom || a.email).localeCompare(b.nom || b.email,"fr"))
    }));
    afficherInvitesParAbonnementCompte(conteneur, resultat);
    compteur.textContent = libelleCompteurCompte(resultat.reduce((somme,abo) => somme + abo.personnes.length,0));
  }

  // Une même personne peut figurer plusieurs fois dans l'historique :
  // le nombre d'invitants est un nombre de membres distincts, pas d'envois.
  function dedoublonnerInvitantsCompte(personnes) {
    const ids = new Set();
    const emails = new Set();
    return personnes.filter(personne => {
      if (!personne || typeof personne !== "object") return false;
      const id = String(personne.idmembre_invitant || personne.idmembreInvitant ||
        personne.idmembre || "").trim().toLowerCase();
      const email = String(personne.email || personne.emailmembre || "").trim().toLowerCase();
      if ((id && ids.has(id)) || (email && emails.has(email))) return false;
      if (id) ids.add(id);
      if (email) emails.add(email);
      return true;
    });
  }

  // Source authentifiée des invitants : les réservations reçues comportent
  // idparrain et l'identité associée, indépendamment de tout abonnement.
  async function chargerInvitantsDepuisPlanningCompte(conteneur, compteur) {
    if (!ENDPOINT_MON_COMPTE_MEMBRE) throw new Error("Service du compte non configuré.");
    const base=ENDPOINT_MON_COMPTE_MEMBRE+"/invitants";
    const r=await fetch(base,{credentials:"include",cache:"no-store",headers:{Accept:"application/json"}});
    if(r.status===401){redirigerConnexionMembre("inactive");return;}
    // Compatibilité pendant le déploiement : lecture seule, aucune action simulée.
    if(r.status===404||r.status===503)return chargerInvitantsHistoriqueCompte(conteneur,compteur);
    const data=await r.json().catch(()=>null);
    if(!r.ok||data?.ok!==true||!Array.isArray(data.invitants))throw Error(data?.message||"Impossible de charger les invitants.");
    const personnes=data.invitants;
    compteur.textContent=libelleCompteurCompte(personnes.length);
    conteneur.replaceChildren();
    if(!personnes.length){afficherListeRelationsCompte(conteneur,[],"Aucun invitant dans votre liste.");return;}
    const liste=document.createElement("ul");
    liste.className="lcdp-boxtext__content";
    let operationEnCours=false;
    for(const p of personnes){
      const id=String(p.idmembre_invitant||"");
      if(!/^[0-9a-f-]{36}$/i.test(id))throw Error("Identifiant invitant invalide.");
      const ligne=document.createElement("li");
      const carte=document.createElement("div");carte.className="lcdp-boxtext lcdp-boxtext--portrait lcdp-box-card-membre lcdp-box-card-membre--compacte";
      const photo=document.createElement("div");photo.className="lcdp-dactif-portrait lcdp-box-card-membre__portrait";
      photo.textContent="Sans selfie";
      if(p.selfie){
        const img=document.createElement("img");img.width=56;img.height=56;img.alt="Selfie de l’invitant";
        void (async()=>{try{
          const reponse=await fetch(base+"/"+encodeURIComponent(id)+"/selfie",{credentials:"include",cache:"no-store"});
          if(!reponse.ok||reponse.headers.get("Content-Type")?.split(";")[0]!=="image/jpeg")return;
          const blob=await reponse.blob();if(!photo.isConnected)return;
          const url=URL.createObjectURL(blob);const liberer=()=>URL.revokeObjectURL(url);
          img.addEventListener("load",liberer,{once:true});img.addEventListener("error",()=>{liberer();photo.textContent="Sans selfie";},{once:true});
          img.src=url;photo.replaceChildren(img);
        }catch{/* Le nom et les actions restent disponibles. */}})();
      }
      const texte=document.createElement("div");texte.className="lcdp-boxtext__content lcdp-box-card-membre__identite";
      const nom=document.createElement("span");nom.className="lcdp-text-strong-left lcdp-box-card-membre__nom";
      const identite=[p.nom,p.prenom].filter(Boolean).join(" ")||"Membre";nom.textContent=identite;texte.append(nom);
      if(p.bloque){const etat=document.createElement("span");etat.className="lcdp-text-muted";etat.textContent="Bloqué";texte.append(etat);}
      const actions=document.createElement("div");actions.className="lcdp-box-formulaire__options";
      const ajouter=(action,libelle)=>{
        const bouton=document.createElement("button");bouton.type="button";bouton.className="lcdp-button lcdp-button-secondary lcdp-button-mini";bouton.textContent=libelle;
        bouton.setAttribute("aria-label",libelle+" : "+identite);
        bouton.addEventListener("click",async()=>{
          if(operationEnCours)return;
          const parcours=ouvrirParcoursCompte("dialogue-invitant-compte",libelle+" ce membre");if(!parcours)return;
          operationEnCours=true;let modifie=false;
          try{
            const messages={bloquer:"Les invitations à venir de ce membre sont annulées et ses nouvelles invitations ne vous parviennent plus.",debloquer:"Ce membre peut de nouveau vous inviter. Les anciennes invitations restent annulées.",supprimer:"Ce membre disparaît de votre liste et ses invitations à venir sont annulées. Il peut de nouveau vous inviter."};
            const confirme=await demanderSuppressionAlerte("",{profil:"choix",titre:libelle+" ce membre ?",message:identite+". "+messages[action],annuler:"Non",confirmer:"Oui"},parcours.contenu);
            if(!confirme)return;
            const rep=await fetch(base,{method:"POST",credentials:"include",cache:"no-store",headers:{Accept:"application/json","Content-Type":"application/json"},body:JSON.stringify({idmembre_invitant:id,action})});
            if(rep.status===401){redirigerConnexionMembre("inactive");return;}
            const resultat=await rep.json().catch(()=>null);
            if(!rep.ok||resultat?.ok!==true)throw Error(resultat?.message||"Action non confirmée.");
            modifie=true;
            await afficherInformationMembre(resultat.message,"Confirmation",null,"Fermer",parcours.contenu);
          }catch(e){await afficherAlerte(e?.message||"Action non confirmée.",parcours.contenu);}
          finally{
            parcours.fermer();operationEnCours=false;
            if(modifie){try{await chargerInvitantsDepuisPlanningCompte(conteneur,compteur);}catch(e){conteneur.textContent="Impossible de recharger les invitants.";compteur.textContent="–";}}
          }
        });actions.append(bouton);
      };
      ajouter(p.bloque?"debloquer":"bloquer",p.bloque?"Débloquer":"Bloquer");
      if(!p.bloque)ajouter("supprimer","Supprimer");
      carte.append(photo,texte,actions);ligne.append(carte);liste.append(ligne);
    }
    conteneur.append(liste);
  }

  async function chargerInvitantsHistoriqueCompte(conteneur, compteur) {
    if (!ENDPOINT_PLANNING_COMPTE) throw new Error("Service de planning non configuré.");
    const reponse = await fetch(ENDPOINT_PLANNING_COMPTE + "/mes-reservations", {
      credentials: "include", cache: "no-store",
      headers: { "Accept": "application/json" }
    });
    if (reponse.status === 401) {
      redirigerConnexionMembre("inactive");
      return;
    }
    const donnees = await reponse.json().catch(() => null);
    if (!reponse.ok || !donnees ||
        (donnees.ok !== true && donnees.success !== true) ||
        !Array.isArray(donnees.reservations)) {
      throw new Error(donnees?.message || "Impossible de charger les invitants.");
    }
    const personnes = donnees.reservations.filter(reservation =>
      reservation && (reservation.invitation === true || reservation.invitation === "true")
    ).map(reservation => {
      const parrain = reservation.parrain || {};
      const affichage = reservation.parrainInvitation || {};
      const id = String(reservation.idparrain || parrain.idmembre ||
        affichage.idmembre || "").trim();
      const prenom = String(parrain.prenommembre || parrain.prenom ||
        affichage.prenommembre || "").trim();
      const nom = String(parrain.nommembre || parrain.nom ||
        affichage.nommembre || "").trim();
      const email = String(parrain.emailmembre || parrain.email || "").trim();
      const alias = String(parrain.alias || affichage.alias ||
        affichage.affichage || "").trim();
      if (!id && !email) return null;
      return {
        idmembre_invitant: id,
        prenom: prenom || (!nom && !email ? alias : ""),
        nom,
        email
      };
    }).filter(Boolean);
    const invitantsUniques = dedoublonnerInvitantsCompte(personnes);
    compteur.textContent = libelleCompteurCompte(invitantsUniques.length);
    afficherListeRelationsCompte(conteneur, invitantsUniques,
      "Aucun invitant dans votre historique.");
  }

  // Une inscription doit être reliée au membre connecté ; le catalogue des
  // coachs n'est jamais utilisé pour calculer le nombre d'inscriptions.
  function coachesUniquesCompte(coachs) {
    const ids = new Set(), emails = new Set(), uniques = [];
    for (const coach of coachs) {
      if (!coach || typeof coach !== "object") continue;
      const id = String(coach.idcoach || coach.id || "").trim().toLowerCase();
      const email = String(coach.emailcoach || coach.email || "").trim().toLowerCase();
      if (!id && !email) throw new Error("Coach sans identifiant ni e-mail.");
      if ((id && ids.has(id)) || (email && emails.has(email))) continue;
      if (id) ids.add(id);
      if (email) emails.add(email);
      uniques.push({
        prenom: String(coach.prenomcoach || coach.prenom || "").trim(),
        nom: String(coach.nomcoach || coach.nom || "").trim(),
        email: String(coach.emailcoach || coach.email || "").trim()
      });
    }
    return uniques.sort((a,b) =>
      [a.nom,a.prenom,a.email].join(" ").localeCompare([b.nom,b.prenom,b.email].join(" "), "fr")
    );
  }

  async function chargerCoachsCompte(bloc, compte) {
    const liste = bloc?.querySelector("#lcdp-compte-relations-coach");
    const compteur = bloc?.querySelector('[data-lcdp-relations-nombre="coach"]');
    if (!liste || !compteur) return;
    compteur.textContent = "–";
    try {
      // Le Worker peut inclure les coachs dans /compte, sinon exposer
      // GET /mes-coachs (retour : {ok:true, coachs:[...]}).
      let coachs = compte?.coachs || compte?.mesCoachs;
      if (!Array.isArray(coachs)) {
        if (!ENDPOINT_MON_COMPTE_MEMBRE) throw new Error("Service du compte non configuré.");
        const reponse = await fetch(ENDPOINT_MON_COMPTE_MEMBRE + "/mes-coachs", {
          credentials: "include", cache: "no-store",
          headers: { "Accept": "application/json" }
        });
        if (reponse.status === 401) {
          redirigerConnexionMembre("inactive");
          return;
        }
        const donnees = await reponse.json().catch(() => null);
        if (!reponse.ok || donnees?.ok !== true || !Array.isArray(donnees.coachs)) {
          throw new Error(donnees?.message || "Service des inscriptions aux coachs indisponible.");
        }
        coachs = donnees.coachs;
      }
      const uniques = coachesUniquesCompte(coachs);
      compteur.textContent = libelleCompteurCompte(uniques.length);
      afficherListeRelationsCompte(liste, uniques, "Aucun coach dans vos inscriptions.");
    } catch (erreur) {
      console.error("Inscriptions aux coachs indisponibles :", erreur);
      if (!redirectionCompteEnCours) {
        liste.textContent = "Impossible de charger vos coachs.";
        compteur.textContent = "–";
      }
    }
  }

  async function chargerRelationsInvitationsCompte(bloc) {
    const invites = bloc.querySelector("#lcdp-compte-relations-invite");
    const invitants = bloc.querySelector("#lcdp-compte-relations-invitant");
    const compteurInvites = bloc.querySelector('[data-lcdp-relations-nombre="invite"]');
    const compteurInvitants = bloc.querySelector('[data-lcdp-relations-nombre="invitant"]');
    compteurInvites.textContent = "–";
    compteurInvitants.textContent = "–";
    // Les invitants sont chargés séparément : une route d'invitations absente
    // ne doit pas masquer ceux qui figurent dans les accès reçus.
    void chargerInvitantsDepuisPlanningCompte(invitants, compteurInvitants)
      .catch(erreur => {
        console.error("Invitants depuis le planning indisponibles :", erreur);
        if (!redirectionCompteEnCours) {
          invitants.textContent = "Impossible de charger les invitants.";
          compteurInvitants.textContent = "–";
        }
      });
    let donnees = null;
    try {
      if (!ENDPOINT_INVITER_MEMBRE) throw new Error("Service non configuré.");
      const reponse = await fetch(ENDPOINT_INVITER_MEMBRE + "/relations-invitations", {
        credentials: "include", cache: "no-store",
        headers: { "Accept": "application/json" }
      });
      if (reponse.status === 401) {
        redirigerConnexionMembre("inactive");
        return;
      }
      donnees = await reponse.json().catch(() => null);
      if (!reponse.ok || donnees?.ok !== true ||
          !Array.isArray(donnees.invites) || !Array.isArray(donnees.invitants)) {
        throw new Error(donnees?.message || "Service indisponible.");
      }

    } catch (erreur) {
      // L'absence de relations historiques ne doit pas masquer les futurs
      // abonnements ni empêcher leur comptage indépendant.
      donnees = null;
      console.error("Relations des invités indisponibles :", erreur);
    }

    void chargerInvitesParAbonnementCompte(invites, compteurInvites, donnees)
      .catch(erreur => {
        console.error("Invités par abonnement indisponibles :", erreur);
        if (!redirectionCompteEnCours) {
          invites.textContent = "Impossible de charger les invités par abonnement.";
          compteurInvites.textContent = "–";
        }
      });
  }

  const ENDPOINT_ALERTES_COMPTE=String(CONFIG_PAGE.workerAlertePlanifierUrl||
    CONFIG_PAGE.WORKER_ALERTE_PLANIFIER_URL||"").replace(/\/+$/,"");

  async function apiAlertesCompte(path,methode="GET") {
    if(!ENDPOINT_ALERTES_COMPTE)throw new Error("Service d'alertes non configuré.");
    const response=await fetch(ENDPOINT_ALERTES_COMPTE+path,{
      method:methode,credentials:"include",cache:"no-store",
      headers:{"Accept":"application/json"}
    });
    const data=await response.json().catch(()=>null);
    if(!response.ok||data?.ok!==true)throw new Error(data?.message||"Service d'alertes indisponible.");
    return data;
  }

  async function demanderSuppressionAlerte(titre, options = {}, slotParcours = null) {
    const slot=slotParcours || document.getElementById("lcdp-lightbox-slot");
    if(!slot)throw new Error("Emplacement du dialogue introuvable.");
    const choix = options.profil === "choix";
    const profil = choix ? "choix" : "suppression";
    const fragment=await chargerFragmentObjet((profil === "choix" ? "/HTMLBASE/02-dialogue-question-choix.html" : "/HTMLBASE/02-dialogue-reference-" + profil + ".html"));
    slot.replaceChildren(fragment);
    const dialogue=slot.querySelector('[data-lcdp-dialogue-reference="'+profil+'"]');
    if(!dialogue)throw new Error("Dialogue de confirmation indisponible.");
    if(slotParcours){dialogue.setAttribute("role","region");dialogue.removeAttribute("aria-modal");}
    dialogue.querySelector("[data-lcdp-dialogue-titre]").textContent=
      options.titre || "Supprimer cette alerte ?";
    const message=dialogue.querySelector("[data-lcdp-dialogue-message]");
    if (options.avertissementFermeture) dialogue.setAttribute("data-lcdp-avertissement-fermeture", "");
    if (typeof options.construireMessage === "function") options.construireMessage(message);
    else message.textContent=options.message ?? ("Supprimer définitivement l’alerte « "+titre+" » ?");
    message.hidden=!message.textContent;
    const conserver=dialogue.querySelector('[data-lcdp-dialogue-action="'+(choix?"annuler":"conserver")+'"]');
    const supprimer=dialogue.querySelector('[data-lcdp-dialogue-action="'+(choix?"confirmer":"supprimer")+'"]');
    if(options.annuler)conserver.textContent=options.annuler;
    supprimer.textContent=options.confirmer || "Supprimer";
    const avant=document.activeElement;
    return new Promise(resolve=>{
      let done=false;
      const terminer=confirmation=>{
        if(done)return;done=true;
        document.removeEventListener("keydown",echap);
        slot.replaceChildren();
        if(avant?.isConnected&&typeof avant.focus==="function")avant.focus();
        resolve(confirmation);
      };
      const echap=e=>{
        if(e.key==="Escape"){e.preventDefault();terminer(false);}
        if(e.key==="Tab"){
          const premier=message.querySelector("a[href]") || conserver;
          if(e.shiftKey&&document.activeElement===premier){e.preventDefault();supprimer.focus();}
          else if(!e.shiftKey&&document.activeElement===supprimer){e.preventDefault();premier.focus();}
        }
      };
      document.addEventListener("keydown",echap);
      conserver.addEventListener("click",()=>terminer(false),{once:true});
      supprimer.addEventListener("click",()=>terminer(true),{once:true});
      dialogue.addEventListener("click",e=>{if(!slotParcours&&e.target===dialogue)terminer(false);});
      dialogue.tabIndex=-1;dialogue.focus({preventScroll:true});
    });
  }

  async function chargerAlertesCompte() {
    const liste=document.getElementById("lcdp-compte-alertes-liste");
    if(!liste)return;
    const data=await apiAlertesCompte("/alertes");
    liste.closest("[data-lcdp-box-champ-formulaire]")?.querySelector(".lcdp-box-champ-formulaire__label-zone > .lcdp-ui-badge--action")?.remove();
    liste.replaceChildren();
    if(!Array.isArray(data.alertes)||!data.alertes.length){
      afficherServiceVideAvecAction(liste,"Aucune recherche enregistrée","Créer une recherche",creerAlerteDepuisCompte);
      return;
    }
    for(const alerte of data.alertes){
      const ligne=document.createElement("div");
      ligne.className="lcdp-box-formulaire__options";
      const ouvrir=document.createElement("button");
      ouvrir.type="button";
      ouvrir.className="lcdp-button lcdp-button-secondary lcdp-button-mini";
      ouvrir.textContent=alerte.titre;
      ouvrir.setAttribute("aria-label","Modifier la recherche "+alerte.titre);
      const modifier=document.createElement("button");
      modifier.type="button";
      modifier.className="lcdp-button lcdp-button-secondary lcdp-button-mini lcdp-button-mini--picto";
      modifier.title="Modifier la recherche";
      modifier.setAttribute("aria-label","Modifier la recherche "+alerte.titre);
      modifier.innerHTML='<svg class="lcdp-box-champ-formulaire__action-edit-icon" aria-hidden="true" viewBox="0 0 24 24" focusable="false"><path d="M4 16.8V20h3.2L17.9 9.3l-3.2-3.2L4 16.8Z"></path><path d="M19.2 8 16 4.8l1.1-1.1a1.7 1.7 0 0 1 2.4 0l.8.8a1.7 1.7 0 0 1 0 2.4L19.2 8Z"></path></svg>';
      const supprimer=document.createElement("button");
      supprimer.type="button";
      supprimer.className="lcdp-button lcdp-button-secondary lcdp-button-mini lcdp-button-mini--picto";
      supprimer.title="Supprimer la recherche";
      supprimer.setAttribute("aria-label","Supprimer la recherche "+alerte.titre);
      supprimer.innerHTML='<svg class="lcdp-picto--16" aria-hidden="true" viewBox="0 0 24 24" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 10v7M14 10v7"/></svg>';
      const edit=async()=>ouvrirRechercheDepuisCompte(alerte.idalerte);
      ouvrir.addEventListener("click",()=>edit().catch(err=>afficherAlerte(err.message)));
      modifier.addEventListener("click",()=>edit().catch(err=>afficherAlerte(err.message)));
      supprimer.addEventListener("click",async()=>{
        try{
          if(!await demanderSuppressionAlerte(alerte.titre))return;
          await apiAlertesCompte("/alertes/"+encodeURIComponent(alerte.idalerte),"DELETE");
          await chargerAlertesCompte();
        }catch(err){await afficherAlerte(err.message||"Suppression impossible.");}
      });
      const actions=document.createElement("div");
      actions.className="lcdp-box-formulaire__options";
      actions.append(supprimer,modifier);
      ligne.classList.add("lcdp-box-formulaire__options--lecture");
      ligne.append(ouvrir,actions);
      liste.append(ligne);
    }
  }

  // Duo Actif : les demandes proviennent de Mon compte, sans accès direct du navigateur à Supabase.
  async function apiDuoActifCompte(path="/duoactif", methode="GET") {
    if(!ENDPOINT_MON_COMPTE_MEMBRE)throw new Error("Service Duo Actif non configuré.");
    const response=await fetch(ENDPOINT_MON_COMPTE_MEMBRE+path,{
      method:methode,credentials:"include",cache:"no-store",
      headers:{"Accept":"application/json"}
    });
    const data=await response.json().catch(()=>null);
    if(response.status===401) {
      redirigerConnexionMembre("inactive");
      throw new Error("Votre session membre doit être renouvelée.");
    }
    if(!response.ok||data?.ok!==true)throw new Error(data?.message||"Service Duo Actif indisponible.");
    return data;
  }

  function dateDuoActifFrancais(valeur) {
    const date=new Date(String(valeur||""));
    if(!Number.isFinite(date.getTime()))return "date indisponible";
    return new Intl.DateTimeFormat("fr-FR",{
      timeZone:"Europe/Paris",day:"2-digit",month:"2-digit",year:"numeric"
    }).format(date);
  }

  async function chargerDuoActifCompte() {
    const liste=document.getElementById("lcdp-compte-duoactif-liste");
    if(!liste)return;
    const data=await apiDuoActifCompte();
    liste.closest("[data-lcdp-box-champ-formulaire]")?.querySelector(".lcdp-box-champ-formulaire__label-zone > .lcdp-ui-badge--action")?.remove();
    liste.replaceChildren();
    if(!Array.isArray(data.demandes)||!data.demandes.length) {
      afficherServiceVideAvecAction(liste,"Aucune demande enregistrée.","Faire une demande",async()=>{
        if (!window.LCDP_controleDuoActif?.verifierOuverture) {
          await chargerScriptMembreUneFois("/ESPACE-MEMBRE/duoactif-controle.js");
        }
        const controle = window.LCDP_controleDuoActif;
        if (!controle?.verifierOuverture) throw new Error("Contrôle DUO ACTIF indisponible.");
        try {
          await window.LCDP_controleCommande.pendantVerification(()=>controle.verifierOuverture(() => apiDuoActifCompte()));
        } catch (erreur) {
          if (erreur.profil === "information") {
            await afficherInformationMembre(erreur.message, "DUO ACTIF");
            return;
          }
          throw erreur;
        }
        window.location.href=construireUrlMembre("/ESPACE-MEMBRE/reserver-membre.html");
      });
      return;
    }
    for(const demande of data.demandes) {
      const nomParc=String(demande.nomparc||"Parc indisponible");
      const ligne=document.createElement("div");
      ligne.className="lcdp-box-formulaire__options lcdp-box-formulaire__options--lecture";
      const description=document.createElement("span");
      description.className="lcdp-text-muted";
      const mois = /^\d{4}-\d{2}-01$/.test(String(demande.mois_cible||""))
        ? new Intl.DateTimeFormat("fr-FR",{month:"long",year:"numeric",timeZone:"Europe/Paris"}).format(new Date(demande.mois_cible+"T12:00:00Z"))
        : null;
      description.textContent = mois ? nomParc+" — "+mois : nomParc+" — du "+dateDuoActifFrancais(demande.datecreation)+" au "+dateDuoActifFrancais(demande.dateexpiration);
      const supprimer=document.createElement("button");
      supprimer.type="button";
      supprimer.className="lcdp-button lcdp-button-secondary lcdp-button-mini lcdp-button-mini--picto";
      supprimer.title="Supprimer la demande Duo Actif";
      supprimer.setAttribute("aria-label","Supprimer la demande Duo Actif pour "+nomParc);
      supprimer.innerHTML='<svg class="lcdp-picto--16" aria-hidden="true" viewBox="0 0 24 24" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 10v7M14 10v7"/></svg>';
      supprimer.addEventListener("click",async()=>{
        try {
          const confirmation=await demanderSuppressionAlerte(nomParc,{
            titre:"Supprimer cette demande Duo Actif ?",
            message:"Supprimer la demande Duo Actif pour le parc « "+nomParc+" » ?"
          });
          if(!confirmation)return;
          supprimer.disabled=true;
          await apiDuoActifCompte("/duoactif/"+encodeURIComponent(demande.idduoactif),"DELETE");
          await chargerDuoActifCompte();
        } catch(err) {
          supprimer.disabled=false;
          await afficherAlerte(err.message||"Suppression Duo Actif impossible.");
        }
      });
      const actions=document.createElement("div");
      actions.className="lcdp-box-formulaire__options";
      actions.append(supprimer);
      ligne.append(description,actions);
      liste.append(ligne);
    }
  }

  function marquerChampLectureSeuleInfo(champId) {
    const input = document.getElementById(champId);
    const champ = input ? input.closest("[data-lcdp-box-champ-formulaire]") : null;

    if (!input || !champ) return;

    champ.classList.add("lcdp-box-champ-formulaire--lecture-seule-info");
    input.setAttribute("aria-readonly", "true");
  }

  function ajouterLienInformationApresChamp(champId, lienConfig) {
    const input = document.getElementById(champId);
    const champ = input ? input.closest("[data-lcdp-box-champ-formulaire]") : null;

    if (!champ) return;

    const labelZone=champ.querySelector(".lcdp-box-champ-formulaire__label-zone");
    if(!labelZone)return;
    const lien = document.createElement("a");
    lien.className = "lcdp-link-secondary";
    lien.href = lienConfig.espace === "membre"
      ? construireUrlMembre(lienConfig.href || "#")
      : construireUrlPublic(lienConfig.href || "#");
    lien.textContent = lienConfig.texteLien || "";
    lien.target = "_blank";
    lien.rel = "noopener noreferrer";
    if (["champ-reglement-club", "champ-reglement-application"].includes(champId)) {
      lien.dataset.lcdpReglementAccepte = "";
      lien.removeAttribute("href");
      lien.hidden = true;
    }

    labelZone.appendChild(lien);
    if (lienConfig.sansValeur === true) champ.querySelector("[data-lcdp-champ-control]")?.remove();
  }

  function creerActionFacturesCompte(id) {
    const wrapper = document.createElement("div");
    wrapper.className = "lcdp-box-formulaire__actions";

    const boutonFactures = document.createElement("button");
    boutonFactures.id = id;
    boutonFactures.type = "button";
    boutonFactures.className = "lcdp-button lcdp-button-secondary";
    boutonFactures.textContent = "Voir mes factures";
    boutonFactures.addEventListener("click", ouvrirPageFacturesMembre);

    wrapper.appendChild(boutonFactures);
    return wrapper;
  }

  function ajouterActionsAdresseFacturation() {
    const input = document.getElementById("champ-adresse3-membre");
    const champ = input ? input.closest("[data-lcdp-box-champ-formulaire]") : null;

    if (!champ || document.getElementById("voir-factures-membre")) return;

    champ.insertAdjacentElement("afterend", creerActionFacturesCompte("voir-factures-membre"));
  }

  function ajouterBoutonModificationApresChamp(champId, action) {
    const input = document.getElementById(champId);
    const champ = input ? input.closest("[data-lcdp-box-champ-formulaire]") : null;

    if (!champ) return;

    if (action.mode === "picto" || action.id === "modifier-alias-membre" || action.id === "modifier-email-membre") {
      ajouterPictoModificationDansChamp(input, champ, action);
      return;
    }

    const wrapper = document.createElement("div");
    wrapper.className = "lcdp-box-formulaire__actions";

    const bouton = document.createElement("button");
    bouton.id = action.id;
    bouton.type = "button";
    bouton.className = "lcdp-button lcdp-button-secondary";
    bouton.textContent = action.texte;

    wrapper.appendChild(bouton);
    champ.insertAdjacentElement("afterend", wrapper);
  }

  function ajouterPictoModificationDansChamp(input, champ, action) {
    const zoneControl = champ.querySelector("[data-lcdp-champ-control]") || input.parentNode;

    if (!zoneControl) return;

    champ.classList.add("lcdp-box-champ-formulaire--modifiable");
    zoneControl.classList.add("lcdp-box-champ-formulaire__control--modifiable");

    const bouton = document.createElement("button");
    bouton.id = action.id;
    bouton.type = "button";
    bouton.className = "lcdp-box-champ-formulaire__action-edit";

    if (action.pictoRouge === true) {
      bouton.classList.add("lcdp-box-champ-formulaire__action-edit--rouge");
    }

    bouton.setAttribute("aria-label", action.texte || "Modifier l'alias");
    bouton.title = action.texte || "Modifier l'alias";
    if (action.enAttente === true) {
      bouton.disabled = true;
      bouton.setAttribute("aria-disabled", "true");
    }
    const actionSecurite = action.neutre !== true && (action.securite === true || action.id === "modifier-selfie" || champsCompte.some(
      item => item.section === "Sécurité du compte" && item.action?.id === action.id
    ));
    if (actionSecurite) {
      bouton.classList.add("lcdp-box-champ-formulaire__action-edit--securite");
      bouton.innerHTML = `
        <svg class="lcdp-box-champ-formulaire__action-edit-icon" aria-hidden="true" viewBox="0 0 24 24" focusable="false" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
          <rect x="5" y="10" width="14" height="11" rx="2"></rect>
          <path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"></path>
        </svg>`;
    } else {
      bouton.innerHTML = `
        <svg class="lcdp-box-champ-formulaire__action-edit-icon" aria-hidden="true" viewBox="0 0 24 24" focusable="false">
          <path d="M4 16.8V20h3.2L17.9 9.3l-3.2-3.2L4 16.8Z"></path>
          <path d="M19.2 8 16 4.8l1.1-1.1a1.7 1.7 0 0 1 2.4 0l.8.8a1.7 1.7 0 0 1 0 2.4L19.2 8Z"></path>
        </svg>`;
    }

    // Le contrôle générique porte le picto dans tous les champs modifiables.
    zoneControl.appendChild(bouton);
  }

  function ajouterBadgeInformationDansChamp(champId, badgeConfig) {
    const input = document.getElementById(champId);
    const champ = input ? input.closest("[data-lcdp-box-champ-formulaire]") : null;
    const zoneControl = champ ? champ.querySelector("[data-lcdp-champ-control]") || input.parentNode : null;

    if (!input || !champ || !zoneControl) return;

    champ.classList.add("lcdp-box-champ-formulaire--badge");
    zoneControl.classList.add("lcdp-box-champ-formulaire__control--badge");

    const badge = document.createElement("span");
    badge.id = badgeConfig.id || champId + "-badge";
    badge.className = "lcdp-box-champ-formulaire__badge";
    badge.hidden = true;
    badge.setAttribute("aria-hidden", "true");

    const image = document.createElement("img");
    image.className = "lcdp-box-champ-formulaire__badge-image";
    image.alt = "";
    image.loading = "lazy";
    image.decoding = "async";

    badge.appendChild(image);
    zoneControl.appendChild(badge);
  }


  function initialiserActionsModification() {
    document.getElementById("modifier-geolocalisation-membre")?.addEventListener("click",demanderMiseAJourGeolocalisation);
    document.getElementById("modifier-majorite-membre")?.addEventListener("click",demanderModificationMajorite);
    const boutonCodr=document.getElementById("modifier-code-r-membre");
    if (boutonCodr) boutonCodr.addEventListener("click",demanderModificationCodr);
    const boutonCoda = document.getElementById("modifier-code-a-membre");
    if (boutonCoda) boutonCoda.addEventListener("click", ouvrirModificationCoda);
    const boutonAlias = document.getElementById("modifier-alias-membre");
    const boutonEmail = document.getElementById("modifier-email-membre");
    const boutonPoints = document.getElementById("voir-mes-points");
    const boutonParrain = document.getElementById("modifier-parrain-membre");
    const boutonDepartement = document.getElementById("modifier-departement-membre");
    const boutonTelephone = document.getElementById("modifier-telephone-membre");
    const actionsAdresseFacturation = [
      { bouton: document.getElementById("modifier-adresse1-membre"), champ: "adresse1", label: "Numéro et voie" },
      { bouton: document.getElementById("modifier-adresse2-membre"), champ: "adresse2", label: "Code postal et ville" },
      { bouton: document.getElementById("modifier-adresse3-membre"), champ: "adresse3", label: "Complément (facultatif)" }
    ].filter((action) => action.bouton);
    const boutonIban = document.getElementById("modifier-iban-membre");
    const boutonSwift = document.getElementById("modifier-swift-membre");
    const boutonRib = document.getElementById("modifier-rib-membre");

    if (boutonAlias) boutonAlias.addEventListener("click", ouvrirDialogueAliasMembre);
    if (boutonEmail) boutonEmail.addEventListener("click", ouvrirDialogueEmailMembre);
    if (boutonPoints) boutonPoints.addEventListener("click", ouvrirPagePointsMembre);
    if (boutonParrain) boutonParrain.addEventListener("click", ouvrirDialogueParrainMembre);
    if (boutonDepartement) boutonDepartement.addEventListener("click", ouvrirDialogueDepartementMembre);
    if (boutonTelephone) boutonTelephone.addEventListener("click", ouvrirDialogueTelephoneMembre);
    actionsAdresseFacturation.forEach((action) => {
      action.bouton.addEventListener("click", () => ouvrirDialogueAdresseFacturationMembre());
    });
    if (boutonIban) boutonIban.addEventListener("click", () => ouvrirDialogueCoordonneeRemboursementMembre("iban", "IBAN"));
    if (boutonSwift) boutonSwift.addEventListener("click", () => ouvrirDialogueCoordonneeRemboursementMembre("swift", "SWIFT"));
    if (boutonRib) boutonRib.addEventListener("click", () => ouvrirDialogueCoordonneeRemboursementMembre("rib", "Nom du titulaire"));
  }

  async function recupererCompteMembre() {
    if (!ENDPOINT_MON_COMPTE_MEMBRE) throw new Error("Le service du compte membre n’est pas configuré.");

    performance.mark("lcdp-compte-api-debut");
    const reponse = await fetch(ENDPOINT_MON_COMPTE_MEMBRE + "/compte", {
      method: "GET",
      credentials: "include",
      cache: "no-store",
      headers: {
        "Accept": "application/json"
      }
    });

    const resultat = await reponse.json().catch(() => null);

    if (reponse.status === 401) {
      redirigerConnexionMembre("inactive");
      return;
    }

    if (!reponse.ok || !resultat || resultat.ok !== true || !resultat.compte) {
      throw new Error(messageErreurApi(resultat, "Impossible de charger vos informations."));
    }

    performance.mark("lcdp-compte-api-fin");
    performance.measure("lcdp-compte-api", "lcdp-compte-api-debut", "lcdp-compte-api-fin");
    return resultat.compte;
  }

  function chargerCompteMembre(compte) {
    afficherCompteMembre(compte);
    // Si /compte n'expose pas encore membres.tel, le récupérer via la demande de DA.
    void completerTelephoneCompteDepuisDa(compte);
    void actualiserDisponibiliteModificationCoda();
    afficherEtatMembreCompte(compte);
    void chargerCoachsCompte(document.getElementById("lcdp-compte-relations"), compte);
    // Le compte est prêt : les appels optionnels ne retardent plus l'affichage.
    terminerAttenteCompte();
    void Promise.allSettled([
      chargerSelfie(),
      chargerSelfie("duoday"),
      chargerEquipementsPresence(),
      actualiserBlocDfaCompte(),
      actualiserBurgerMembre(compte)
    ]);
  }

  // La demande de DA enregistre tel dans membres ; /contexte relit cette même colonne
  // pour le membre authentifié. Le complément n'empêche jamais l'ouverture du compte.
  async function completerTelephoneCompteDepuisDa(compte) {
    if (String(compte?.tel || compte?.telephone || "").trim() || !ENDPOINT_DA_MEMBRE_COMPTE) return;

    try {
      const reponse = await fetch(ENDPOINT_DA_MEMBRE_COMPTE + "/contexte", {
        method: "GET",
        credentials: "include",
        cache: "no-store",
        headers: { "Accept": "application/json" }
      });
      if (!reponse.ok) return;
      const donnees = await reponse.json().catch(() => null);
      if (!donnees || (donnees.ok !== true && donnees.success !== true)) return;

      const membreDa = donnees.membre;
      if (!membreDa) return;
      // Les deux Workers doivent concerner le même membre authentifié.
      if (compte?.idmembre &&
          String(membreDa.idmembre || "").trim().toLowerCase() !==
          String(compte.idmembre).trim().toLowerCase()) return;

      const telephoneDa = String(membreDa.tel || "").trim();
      if (!telephoneDa || compteMembreActuel !== compte) return;
      compteMembreActuel.tel = telephoneDa;
      remplirChamp("champ-telephone-membre", telephoneDa);
    } catch (erreur) {
      console.warn("Téléphone de la demande de DA indisponible dans Mon compte :", erreur);
    }
  }

  async function actualiserBurgerMembre(compte) {
    await chargerScriptMembreUneFois("/ESPACE-MEMBRE/box-menu-burger-membre.js");
    if (typeof window.LCDP_initialiserMenuBurgerMembre === "function") {
      await window.LCDP_initialiserMenuBurgerMembre({
        chargementParallele: true,
        etatMembre: { ...compte, abonne: compteIndiqueAbonne(compte) }
      });
    }
  }

  function compteIndiqueAbonne(compte) {
    const statut = String(compte?.statut || "")
      .trim()
      .toLowerCase()
      .normalize("NFD").replace(/[̀-ͯ]/g, "");

    return statut === "abonne";
  }

  function afficherEtatMembreCompte(compte) {
    let mention = document.getElementById("mention-statut-membre");

    if (!mention) {
      const titre = document.querySelector(".lcdp-title-page-center");
      if (!titre || !titre.parentNode) return;

      mention = document.createElement("p");
      mention.id = "mention-statut-membre";
      mention.className = "lcdp-mention-connexion";
      titre.insertAdjacentElement("afterend", mention);
    }

    const bienfaiteur = compte?.bienfaiteur === true;
    mention.classList.toggle("lcdp-mention-connexion", !bienfaiteur);
    mention.classList.toggle("lcdp-etiquette-statut-membre", bienfaiteur);
    mention.classList.toggle("lcdp-etiquette-statut-membre--bienfaiteur", bienfaiteur);
    mention.textContent = bienfaiteur ? "MEMBRE BIENFAITEUR" : compteIndiqueAbonne(compte)
      ? "MEMBRE ABONNÉ"
      : "MEMBRE INVITÉ";

    afficherSuspensionMembre({
      abonnementSuspendu: valeurBooleenneVraie(compte?.abonnementSuspendu || compte?.suspendu),
      paiementSuspension: compte?.paiementSuspension || compte?.paiementRegularisation || null
    });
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
      mention.insertAdjacentElement("afterend", bloc);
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

  async function gererPaiementSuspensionMembre(etat) {
    await afficherEcheancesPaiementSuspension(etat);
  }

  async function afficherEcheancesPaiementSuspension(etat) {
    window.location.assign(construireUrlMembre("/ESPACE-MEMBRE/paiements-en-attente.html?origine=compte"));
  }

  function messageDelaiPaiementDepasse() {
    return "Le règlement de cette échéance est indisponible.";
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
    return date.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" });
  }

  function formaterMontantPaiementSuspension(value) {
    const nombre = Number(String(value ?? "").replace(",", "."));
    if (!Number.isFinite(nombre)) return "Non renseigné";
    return nombre.toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
  }

  function valeurBooleenneVraie(valeur) {
    return valeur === true || valeur === "true" || valeur === 1 || valeur === "1";
  }

  function formaterAliasAffichage(value) {
    const alias = nettoyerTexteSimple(value);
    return alias || "–";
  }

  function formaterMembreDepuis(value) {
    if (!value) return "–";
    const dateAffichee = formaterDate(value);
    const morceaux = dateAffichee.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    return morceaux
      ? Number(morceaux[1]) + "-" + Number(morceaux[2]) + "-" + morceaux[3]
      : dateAffichee;
  }

  function formaterParrainAffichage(value) {
    const email = nettoyerEmail(value);
    return email || "Non renseigné";
  }

  // Référentiel des départements français : libellé de présentation seulement.
  // Les codes inconnus sont conservés tels quels, sans inventer de nom.
  const NOMS_DEPARTEMENTS_COMPTE = Object.freeze({
    "01":"Ain","02":"Aisne","03":"Allier","04":"Alpes-de-Haute-Provence",
    "05":"Hautes-Alpes","06":"Alpes-Maritimes","07":"Ardèche","08":"Ardennes",
    "09":"Ariège","10":"Aube","11":"Aude","12":"Aveyron","13":"Bouches-du-Rhône",
    "14":"Calvados","15":"Cantal","16":"Charente","17":"Charente-Maritime",
    "18":"Cher","19":"Corrèze","2A":"Corse-du-Sud","2B":"Haute-Corse",
    "21":"Côte-d'Or","22":"Côtes-d'Armor","23":"Creuse","24":"Dordogne",
    "25":"Doubs","26":"Drôme","27":"Eure","28":"Eure-et-Loir",
    "29":"Finistère","30":"Gard","31":"Haute-Garonne","32":"Gers",
    "33":"Gironde","34":"Hérault","35":"Ille-et-Vilaine","36":"Indre",
    "37":"Indre-et-Loire","38":"Isère","39":"Jura","40":"Landes",
    "41":"Loir-et-Cher","42":"Loire","43":"Haute-Loire","44":"Loire-Atlantique",
    "45":"Loiret","46":"Lot","47":"Lot-et-Garonne","48":"Lozère",
    "49":"Maine-et-Loire","50":"Manche","51":"Marne","52":"Haute-Marne",
    "53":"Mayenne","54":"Meurthe-et-Moselle","55":"Meuse","56":"Morbihan",
    "57":"Moselle","58":"Nièvre","59":"Nord","60":"Oise",
    "61":"Orne","62":"Pas-de-Calais","63":"Puy-de-Dôme","64":"Pyrénées-Atlantiques",
    "65":"Hautes-Pyrénées","66":"Pyrénées-Orientales","67":"Bas-Rhin","68":"Haut-Rhin",
    "69":"Rhône","70":"Haute-Saône","71":"Saône-et-Loire","72":"Sarthe",
    "73":"Savoie","74":"Haute-Savoie","75":"Paris","76":"Seine-Maritime",
    "77":"Seine-et-Marne","78":"Yvelines","79":"Deux-Sèvres","80":"Somme",
    "81":"Tarn","82":"Tarn-et-Garonne","83":"Var","84":"Vaucluse",
    "85":"Vendée","86":"Vienne","87":"Haute-Vienne","88":"Vosges",
    "89":"Yonne","90":"Territoire de Belfort","91":"Essonne","92":"Hauts-de-Seine",
    "93":"Seine-Saint-Denis","94":"Val-de-Marne","95":"Val-d'Oise",
    "971":"Guadeloupe","972":"Martinique","973":"Guyane","974":"La Réunion","976":"Mayotte"
  });

  function formaterDepartementAffichage(value, compte = null) {
    const departement = nettoyerDepartement(value).toUpperCase();
    if (!departement) return "–";
    const code = /^\d$/.test(departement) ? "0" + departement : departement;
    const nomApi = nettoyerTexteSimple(
      compte?.nomDepartement || compte?.nomdepartement || compte?.departementNom || ""
    );
    const nom = nomApi || NOMS_DEPARTEMENTS_COMPTE[code];
    return nom ? nom + " (" + code + ")" : departement;
  }

  function formaterDaCompte(compte) {
    const dateDa = compte?.dateDa || compte?.dateda || "";
    const etat = normaliserStatudaCompte(compte?.statuda || compte?.statutDa || compte?.da || "");
    if (etat === "oui") return "DA valide";
    if (etat === "non") return "DA non valide";
    if (dateDa || etat) return "DA demandé";
    return "DA non demandé";
  }


// Ouverture du parcours de demande de DA existant, avec ses contrôles serveur et sans duplication.
let ouvertureDaCompteEnCours = false;
async function ouvrirDemandeDaDepuisCompte() {
  if (ouvertureDaCompteEnCours || document.getElementById("lcdp-da-membre-overlay-slot")) return;
  ouvertureDaCompteEnCours = true;
  const terminerAttente = window.LCDP_ATTENTE_PLANIFIER.commencer("Chargement de la demande de DA", {minimumMs: 0, bloquerInteractions: true});
  try {
    if (typeof window.LCDP_ouvrirPremiereDaMembre !== "function") {
      await chargerScriptMembreUneFois("/ESPACE-MEMBRE/da-membre.js");
    }
    if (typeof window.LCDP_ouvrirPremiereDaMembre !== "function") {
      throw new Error("Le formulaire de demande de DA est indisponible.");
    }
    await window.LCDP_ouvrirPremiereDaMembre({
      onAffiche: terminerAttente,
      contexte: {...compteMembreActuel},
      onStatudaChange: donnees => {
        if (!compteMembreActuel) return;
        const avant = normaliserStatudaCompte(compteMembreActuel.statuda || compteMembreActuel.statutDa || compteMembreActuel.da || "");
        Object.assign(compteMembreActuel, donnees, {dateDa: donnees.dateda || null});
        afficherStatutDaCompte(compteMembreActuel);
        if (avant !== normaliserStatudaCompte(donnees.statuda)) {
          void actualiserBlocAbonnementCompte(compteMembreActuel);
        }
      }
    });
  } catch (erreur) {
    terminerAttente();
    await afficherAlerte(erreur.message || "Le formulaire de demande de DA est indisponible.");
  } finally {
    terminerAttente();
    ouvertureDaCompteEnCours = false;
  }
}

// Le champ de lecture d'origine reste dans le DOM pour le formulaire.
function afficherStatutDaCompte(compte) {
  const input = document.getElementById("champ-da-membre");
  const ligne = input?.closest("[data-lcdp-box-champ-formulaire]");
  const label = ligne?.querySelector(".lcdp-box-champ-formulaire__label, .lcdp-box-champ-formulaire__heading");
  const controle = ligne?.querySelector("[data-lcdp-champ-control]") || input?.parentNode;
  if (!input || !ligne || !label || !controle) return;

  const dateBrute = compte?.dateDa || compte?.dateda || "";
  const statutBrut = normaliserStatudaCompte(compte?.statuda || compte?.statutDa || compte?.da || "");
  const validee = statutBrut === "oui";
  const nonValidee = statutBrut === "non";
  const nonTransmise = !statutBrut && !dateBrute;
  const enCours = !nonTransmise && !validee && !nonValidee;
  label.textContent = formaterDaCompte(compte);
  const libelle = dateBrute ? formaterDate(dateBrute) : "";

  // Le champ de lecture et le bouton existants suffisent à représenter les états de DA.
  ligne.classList.add("lcdp-box-champ-formulaire--etat");
  ligne.dataset.etat = enCours ? "attente" : validee ? "valide" : "neutre";
  input.hidden = !libelle;
  input.textContent = libelle;
  const entete = label.closest(".lcdp-box-champ-formulaire__label-zone") || label.parentNode;
  controle.hidden = !libelle;
  let action = ligne.querySelector("[data-lcdp-compte-da-action]");
  if (nonTransmise) {
    if (!action) {
      action = document.createElement("button");
      action.type = "button";
      action.className = "lcdp-ui-badge--action";
      action.setAttribute("data-lcdp-compte-da-action", "");
      action.textContent = "Faire ma demande de DA";
      action.addEventListener("click", ouvrirDemandeDaDepuisCompte);
      entete.appendChild(action);
    }
  } else {
    action?.remove();
  }
}

  function formaterStatutCompte(value) {
    const statut = String(value || "").trim().toLowerCase();

    if (statut === "abonné" || statut === "abonne") {
      return "Abonné";
    }

    return "Invité";
  }

  function formaterPointsClub(compte) {
    const pointsObjet = compte?.points || {};
    const points =
      compte?.pointsClub ??
      compte?.pointsclub ??
      pointsObjet.points ??
      null;
    const dateCalcul =
      compte?.dateCalculPointsClub ||
      compte?.datePointsClub ||
      pointsObjet.date ||
      "";
    const prochainReferent =
      compte?.prochainReferentPointsClub ||
      null;

    if (
      points === null ||
      points === undefined ||
      points === ""
    ) {
      return "";
    }

    const libellePoint =
      Number(points) === 1 ? "point passion" : "points passion";
    const dateAffichage = formaterDate(dateCalcul);
    const seuilSuivant =
      nombreOuNullCompte(prochainReferent?.seuil);
    const statutSuivant =
      normaliserBadgePoints(
        prochainReferent?.statut || ""
      );

    let affichage =
      String(points) +
      " " +
      libellePoint +
      " (total à jour le " +
      dateAffichage;

    if (
      statutSuivant &&
      seuilSuivant !== null
    ) {
      const seuilAffiche = Math.max(0, seuilSuivant - 1);
      const libelleSeuil =
        seuilAffiche === 1 ? "point" : "points";

      affichage +=
        " — référent " +
        statutSuivant +
        " au-dessus de " +
        String(seuilAffiche) +
        " " +
        libelleSeuil +
        " le " +
        dateAffichage;
    }

    return affichage + ")";
  }

  function nombreOuNullCompte(value) {
    if (
      value === null ||
      value === undefined ||
      value === ""
    ) {
      return null;
    }

    const nombre = Number(value);

    return Number.isFinite(nombre)
      ? nombre
      : null;
  }

  function capitaliserBadgePoints(value) {
    const badge = normaliserBadgePoints(value);

    return badge
      ? badge.charAt(0).toUpperCase() +
        badge.slice(1)
      : "";
  }

  function actualiserBadgePointsClub(compte) {
    const badge = document.getElementById("badge-points-club-membre");
    const image = badge ? badge.querySelector(".lcdp-box-champ-formulaire__badge-image") : null;
    const champ = badge ? badge.closest("[data-lcdp-box-champ-formulaire]") : null;
    const zoneControl = badge ? badge.closest("[data-lcdp-champ-control]") : null;

    if (!badge || !image) return;

    const pointsObjet = compte?.points || {};
    const badgePoints = obtenirNiveauReferentCompte(compte);

    if (!badgePoints) {
      badge.hidden = true;
      image.removeAttribute("src");
      image.removeAttribute("srcset");
      image.removeAttribute("sizes");
      champ?.classList.remove("lcdp-box-champ-formulaire--badge");
      zoneControl?.classList.remove("lcdp-box-champ-formulaire__control--badge");
      return;
    }

    champ?.classList.add("lcdp-box-champ-formulaire--badge");
    zoneControl?.classList.add("lcdp-box-champ-formulaire__control--badge");

    const cheminBadge = "/IMAG/BADG/badge-" + badgePoints + "-";

    image.src = construireUrlObjet(cheminBadge + "96.webp");
    image.srcset = [
      construireUrlObjet(cheminBadge + "64.webp") + " 64w",
      construireUrlObjet(cheminBadge + "96.webp") + " 96w",
      construireUrlObjet(cheminBadge + "192.webp") + " 192w"
    ].join(", ");
    image.sizes = "(min-width: 768px) 44px, (max-width: 420px) 38px, 40px";
    badge.hidden = false;
  }

  // Un niveau doit être communiqué explicitement par le Worker :
  // le total de points seul ne permet pas d'attribuer un statut Référent.
  function obtenirNiveauReferentCompte(compte) {
    const pointsObjet = compte?.points || {};
    const niveaux = [
      compte?.statutPointsClub,
      compte?.statutReferentPointsClub,
      compte?.niveauReferent,
      pointsObjet.statut,
      pointsObjet.niveau
    ];
    return niveaux.map(normaliserBadgePoints).find(Boolean) || "";
  }

  function normaliserBadgePoints(value) {
    const badge = String(value || "")
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "");

    const correspondances = {
      bronze: "bronze", bronse: "bronze",
      referentbronze: "bronze", referentbronse: "bronze",
      argent: "argent", referentargent: "argent",
      or: "or", referentor: "or",
      platine: "platine", referentplatine: "platine"
    };

    return correspondances[badge] || "";
  }

  function choisirReglementAccepteCompte(code, historique, aujourdhui = new Intl.DateTimeFormat("sv-SE", {timeZone:"Europe/Paris", year:"numeric", month:"2-digit", day:"2-digit"}).format(new Date())) {
    const publications = Array.isArray(historique) ? historique : [];
    const acceptations = publications.filter(x =>
      x?.document === code &&
      Number.isFinite(Date.parse(x.dateoptin)) &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x.idpublication || "") &&
      /^\d{4}-\d{2}-\d{2}$/.test(x.dateapplication || "") &&
      x.dateapplication <= aujourdhui
    );
    // La version en vigueur acceptée prime. Une acceptation anticipée ne
    // remplace pas le règlement applicable avant sa date d'entrée en vigueur.
    return acceptations.sort((a,b) =>
      Number(b.exigible === true) - Number(a.exigible === true) ||
      b.dateapplication.localeCompare(a.dateapplication) ||
      (Date.parse(b.datepublication) || 0) - (Date.parse(a.datepublication) || 0) ||
      Date.parse(b.dateoptin) - Date.parse(a.dateoptin)
    )[0] || null;
  }

  function formaterReglementCompte(dernier, value) {
    const version = String(dernier?.version || "").trim().replace(/^(?:version\s*[:.]?\s*|v\.?\s*)(?=\d)/i, "");
    return dernier ? (version ? "V." + version + " – " : "") + "Opt-in le " + formaterDate(dernier.dateoptin)
      : "Dernier opt-in : " + (value ? formaterDate(value) : "non renseigné");
  }

  function raccorderReglementAccepteCompte(champId, code, accepte) {
    const lien = document.getElementById(champId)?.closest("[data-lcdp-box-champ-formulaire]")
      ?.querySelector("[data-lcdp-reglement-accepte]");
    if (!lien) return;
    if (!accepte) {
      lien.removeAttribute("href");
      lien.hidden = true;
      return;
    }
    lien.href = construireUrlPublic("/ESPACE-PUBLIC/" + code + ".html") +
      "?publication=" + encodeURIComponent(accepte.idpublication);
    lien.hidden = false;
  }

  function afficherCompteMembre(compte) {
    compteMembreActuel = compte || {};
    afficherFermetureCompte(compteMembreActuel);
    emailMembreActuel = nettoyerEmail(compteMembreActuel.email);
    const pointsVisibles = autoriserAffichagePointsCompte(compteMembreActuel);
    const historique = compteMembreActuel.historiqueOptin;
    const reglementClubAccepte = choisirReglementAccepteCompte("reglement-club", historique);
    const reglementAppAccepte = choisirReglementAccepteCompte("reglement-app", historique);

    const compteAffiche = {
      ...compteMembreActuel,
      // Masques constants : ils ne révèlent jamais les secrets réels.
      codeAAffichage: "••••",
      codeRAffichage: "•••• - •••• - •••• - ••••",
      telephoneAffichage: String(compteMembreActuel.tel || compteMembreActuel.telephone || "").trim() || "–",
      cgvAffichage: "",
      geolocalisationAffichage: compteMembreActuel.optinGeolocalisation
        ? "Opt-in le " + formaterDate(compteMembreActuel.optinGeolocalisation)
        : "Non enregistré",
      alias: formaterAliasAffichage(compteMembreActuel.alias),
      majoriteAffichage: libelleMajorite(compteMembreActuel.majorite),
      membreDepuisAffichage: formaterMembreDepuis(compteMembreActuel.membreDepuis),
      parrainAffichage: formaterParrainAffichage(compteMembreActuel.parrain),
      departementAffichage: formaterDepartementAffichage(compteMembreActuel.departement, compteMembreActuel),
      optinGeolocalisationAffichage: compteMembreActuel.optinGeolocalisation ? formaterDate(compteMembreActuel.optinGeolocalisation) : "Non enregistré",
      daAffichage: formaterDaCompte(compteMembreActuel),
      statutAffichage: compteMembreActuel.bienfaiteur === true ? "Bienfaiteur" : formaterStatutCompte(compteMembreActuel.statut),
      pointsClubAffichage: pointsVisibles ? formaterPointsClub(compteMembreActuel) : "",
      reglementClubAffichage: formaterReglementCompte(reglementClubAccepte, compteMembreActuel.reglementClub),
      reglementApplicationAffichage: formaterReglementCompte(reglementAppAccepte, compteMembreActuel.reglementApplication)
    };

    champsCompte.forEach((champ) => {
      if (!pointsVisibles && champ.id === "champ-points-club-membre") return;
      remplirChamp(
        champ.id,
        compteAffiche[champ.key],
        "Non renseigné"
      );
    });

    raccorderReglementAccepteCompte("champ-reglement-club", "reglement-club", reglementClubAccepte);
    raccorderReglementAccepteCompte("champ-reglement-application", "reglement-app", reglementAppAccepte);

    afficherStatutDaCompte(compteMembreActuel);
    if (pointsVisibles) {
      actualiserBadgePointsClub(compteMembreActuel);
      afficherResumePointsPassion(compteMembreActuel);
    } else {
      // Supprimer le pavé et le bouton de navigation du DOM, pas les données du Worker.
      document.getElementById("lcdp-mon-compte-points-resume")?.remove();
      document.getElementById("voir-mes-points")
        ?.closest(".lcdp-box-formulaire__actions")?.remove();
      document.getElementById("champ-points-club-membre")
        ?.closest("[data-lcdp-box-champ-formulaire]")?.remove();
    }
    void actualiserBlocAbonnementCompte(compteMembreActuel);
  }


// Points passion : valeur, référent et date issus exclusivement du Worker.
// Le bouton existant « Voir mes points » est déplacé DANS la carte, sans
// recréation : son ID et son écouteur de navigation restent inchangés.
function afficherResumePointsPassion(compte) {
  const champ = document.getElementById("champ-points-club-membre")
    ?.closest("[data-lcdp-box-champ-formulaire]");
  if (!champ) return;

  const pointsObjet = compte?.points || {};
  const total = compte?.pointsClub ?? compte?.pointsclub ?? pointsObjet.points ?? null;
  const totalConnu = total !== null && total !== undefined && total !== "";
  const zoneId = "lcdp-mon-compte-points-resume";
  let zone = document.getElementById(zoneId);
  const boutonPoints = document.getElementById("voir-mes-points");
  const actionsPoints = boutonPoints?.closest(".lcdp-box-formulaire__actions");

  if (!zone) {
    zone = document.createElement("div");
    zone.id = zoneId;
    zone.className = "lcdp-boxtext";
    zone.setAttribute("aria-label", "Mes points passion");
    champ.insertAdjacentElement("afterend", zone);
  }
  zone.replaceChildren();
  const ligne = document.createElement("div");
  ligne.className = "lcdp-boxtext__content lcdp-boxtext__text--center";
  const valeur = document.createElement("strong");
  valeur.className = totalConnu ? "lcdp-boxtext__title lcdp-boxtext__title--center" : "lcdp-text-muted";
  valeur.textContent = totalConnu ? String(total) : "Non renseigné";
  ligne.appendChild(valeur);

  const statut = obtenirNiveauReferentCompte(compte);
  if (statut) {
    const etiquette = document.createElement("span");
    etiquette.className = "lcdp-boxtext__text--center";
    etiquette.textContent = "Référent " + capitaliserBadgePoints(statut);
    ligne.appendChild(etiquette);
  }
  zone.appendChild(ligne);

  const detail = [];
  const date = compte?.dateCalculPointsClub || compte?.datePointsClub || pointsObjet.date;
  if (date) detail.push("Total à jour le " + formaterDate(date));
  const prochain = compte?.prochainReferentPointsClub;
  const seuil = nombreOuNullCompte(prochain?.seuil);
  const prochainStatut = capitaliserBadgePoints(prochain?.statut);
  if (seuil !== null && prochainStatut) {
    detail.push("Référent " + prochainStatut + " au-dessus de " + Math.max(0, seuil - 1) + " points");
  }
  if (detail.length) {
    const precision = document.createElement("p");
    precision.className = "lcdp-text-muted lcdp-boxtext__text--center";
    precision.textContent = detail.join(" — ");
    zone.appendChild(precision);
  }
  if (actionsPoints) { actionsPoints.hidden = false; zone.appendChild(actionsPoints); }
  // Le champ original (avec son badge image) reste accessible au JS,
  // mais sa présentation redondante n'est plus montrée.
  champ.hidden = true;
}

  function normaliserStatudaCompte(value) {
    return String(value || "")
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  }

  function ouvrirPagePointsMembre() {
    window.location.href = PAGE_POINTS_MEMBRE;
  }

  function ouvrirPageFacturesMembre() {
    window.location.href = PAGE_FACTURES_MEMBRE;
  }

  // Édition de l'état civil dans le brouillon de commande, sans transmettre de DA.
  window.LCDP_ouvrirDialogueEtatCivilCommande = async (compte, enregistrer, creerAttente) => ouvrirDialogueChamp({
    contexteCommande:true,
    creerAttente,
    onSubmit: typeof enregistrer === "function" ? async data => { await enregistrer(data); return true; } : undefined,
    titre: "Modifier l'état civil",
    libelleValider: "Enregistrer",
    champs: [
      {id:"commande-modification-nom",name:"nom",label:"Nom",placeholder:"Nom",sansLibelle:true,autocomplete:"family-name",maxlength:120,required:true,value:compte.nom,nettoyer:nettoyerTexteSimple},
      {id:"commande-modification-prenom",name:"prenom",label:"Prénom",placeholder:"Prénom",sansLibelle:true,autocomplete:"given-name",maxlength:120,required:true,value:compte.prenom,nettoyer:nettoyerTexteSimple}
    ]
  });
  window.LCDP_ouvrirDialogueAdresseFacturationMembre = ouvrirDialogueAdresseFacturationMembre;
  async function ouvrirDialogueAdresseFacturationMembre(compte = compteMembreActuel, creerAttente = null) {
    const depuisCompte = compte === compteMembreActuel;
    const champsAdresse = ["adresse1", "adresse2", "adresse3"];
    let compteEnregistre;

    const resultat = await ouvrirDialogueChamp({
      contexteCommande:!depuisCompte,
      creerAttente: depuisCompte ? null : creerAttente,
      onSubmit: depuisCompte ? undefined : async data => {
        compteEnregistre = await envoyerModificationAdresseFacturation(data, false);
        return Boolean(compteEnregistre);
      },
      titre: "Modifier l'adresse de facturation",
      libelleValider: depuisCompte ? undefined : "Enregistrer",
      champs: champsAdresse.map((champ) => {
        const label = libelleChampAdresseFacturation(champ);

        return {
          id: "nouvelle-" + champ + "-membre",
          name: champ,
          label,
          placeholder: label,
          autocomplete: "address-line" + champ.slice(-1),
          type: "text",
          required: champ !== "adresse3",
          value: compte?.[champ] || "",
          nettoyer: nettoyerTexteSimple,
          messageRequis: label + " est obligatoire.",
          valider: (valeur) => messageValidationAdresseFacturation(champ, valeur)
        };
      })
    });

    if (!resultat) return;
    if (!depuisCompte) return compteEnregistre;

    const donnees = {
      adresse1: nettoyerTexteSimple(resultat.adresse1),
      adresse2: nettoyerTexteSimple(resultat.adresse2),
      adresse3: nettoyerTexteSimple(resultat.adresse3)
    };

    const messageValidation = champsAdresse
      .map((champ) => messageValidationAdresseFacturation(champ, donnees[champ]))
      .find(Boolean);

    if (messageValidation) {
      await afficherInformationMembre(messageValidation);
      return;
    }

    return envoyerModificationAdresseFacturation(donnees, depuisCompte);
  }

  function normaliserChampAdresseFacturation(champ) {
    const valeur = String(champ || "").trim().toLowerCase();
    return ["adresse1", "adresse2", "adresse3"].includes(valeur) ? valeur : "";
  }

  function libelleChampAdresseFacturation(champ) {
    if (champ === "adresse1") return "Numéro et voie";
    if (champ === "adresse2") return "Code postal et ville";
    if (champ === "adresse3") return "Complément (facultatif)";

    return "Adresse";
  }

  function messageValidationAdresseFacturation(champ, valeur) {
    const label = libelleChampAdresseFacturation(champ);
    const texte = nettoyerTexteSimple(valeur);

    if (!texte) {
      return champ === "adresse3" ? "" : label + " est obligatoire.";
    }

    if (!/[0-9A-Za-zÀ-ÿ]/.test(texte)) {
      return label + " doit contenir au moins une lettre ou un chiffre.";
    }

    return "";
  }

  async function envoyerModificationAdresseFacturation(donnees, depuisCompte = true) {
    if (!ENDPOINT_MON_COMPTE_MEMBRE) {
      if (!depuisCompte) throw new Error("Le service du compte membre n’est pas configuré.");
      await afficherAlerte("Le service du compte membre n’est pas configuré.");
      return;
    }

    try {
      const resultat = await posterJson(ENDPOINT_MON_COMPTE_MEMBRE + "/adresse-facturation", donnees, !depuisCompte);
      const compte = resultat?.compte;
      if (!compte) throw new Error("Adresse de facturation non enregistrée.");
      if (!depuisCompte) return compte;

      compteMembreActuel = {
        ...compteMembreActuel,
        adresse1: compte.adresse1 || "",
        adresse2: compte.adresse2 || "",
        adresse3: compte.adresse3 || ""
      };

      remplirChamp("champ-adresse1-membre", compteMembreActuel.adresse1);
      remplirChamp("champ-adresse2-membre", compteMembreActuel.adresse2);
      remplirChamp("champ-adresse3-membre", compteMembreActuel.adresse3);

      await afficherInformationMembre(messageErreurApi(resultat, "Votre adresse de facturation est mise à jour."));
      return compte;
    } catch (error) {
      if (error.redirection === true) return;
      if (!depuisCompte) throw error;
      await afficherRetourCompte(error,error.message || "Erreur technique. Merci de réessayer.");
    }
  }

  async function ouvrirDialogueCoordonneeRemboursementMembre(champ, label) {
    const champAutorise = normaliserChampRemboursement(champ);

    if (!champAutorise) {
      await afficherAlerte("Champ de remboursement non autorisé.");
      return;
    }

    const resultat = await ouvrirDialogueChamp({
      titre: champAutorise === "rib" ? "Modifier le nom du titulaire" : "Modifier " + label,
      champs: [
        {
          id: "nouvelle-coordonnee-remboursement-membre",
          name: "valeur",
          label,
          type: "text",
          required: true,
          value: compteMembreActuel?.[champAutorise] || "",
          nettoyer: (valeur) => normaliserValeurCoordonneeRemboursement(champAutorise, valeur),
          messageRequis: champAutorise === "rib"
            ? "Le nom du titulaire est obligatoire."
            : label + " est obligatoire.",
          valider: (valeur) => messageValidationCoordonneeRemboursement(champAutorise, valeur)
        }
      ]
    });

    if (!resultat) return;

    const valeur = normaliserValeurCoordonneeRemboursement(champAutorise, resultat.valeur);
    const messageValidation = messageValidationCoordonneeRemboursement(champAutorise, valeur);

    if (messageValidation) {
      await afficherInformationMembre(messageValidation);
      return;
    }

    await envoyerModificationCoordonneeRemboursement(champAutorise, valeur);
  }

  async function envoyerModificationCoordonneeRemboursement(champ, valeur) {
    if (!ENDPOINT_MON_COMPTE_MEMBRE) {
      await afficherAlerte("Le service du compte membre n’est pas configuré.");
      return;
    }

    const champAutorise = normaliserChampRemboursement(champ);

    if (!champAutorise) {
      await afficherAlerte("Champ de remboursement non autorisé.");
      return;
    }

    try {
      const resultat = await posterJson(ENDPOINT_MON_COMPTE_MEMBRE + "/coordonnees-remboursement", {
        champ: champAutorise,
        valeur
      });
      const compte = resultat?.compte || {};
      const nouvelleValeur = compte[champAutorise] || "";

      compteMembreActuel = {
        ...compteMembreActuel,
        [champAutorise]: nouvelleValeur
      };

      remplirChamp("champ-" + champAutorise + "-membre", nouvelleValeur);

      await afficherInformationMembre("Vos coordonnées de remboursement sont mises à jour.");
    } catch (error) {
      if (error.redirection === true) return;
      await afficherRetourCompte(error,error.message || "Erreur technique. Merci de réessayer.");
    }
  }

  function normaliserValeurCoordonneeRemboursement(champ, valeur) {
    const texte = nettoyerTexteSimple(valeur);

    if (["iban", "swift"].includes(champ)) {
      return texte.toUpperCase().replace(/\s+/g, "");
    }

    return texte;
  }

  function messageValidationCoordonneeRemboursement(champ, valeur) {
    const champAutorise = normaliserChampRemboursement(champ);
    const texte = normaliserValeurCoordonneeRemboursement(champAutorise, valeur);

    if (!texte) {
      return libelleChampRemboursement(champAutorise) + " est obligatoire.";
    }

    if (champAutorise === "iban") {
      if (!/^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$/.test(texte) || texte.length < 15 || texte.length > 34) {
        return "L’IBAN saisi doit être un IBAN valide.";
      }

      if (!ibanValideMod97(texte)) {
        return "L’IBAN saisi est invalide.";
      }
    }

    if (champAutorise === "swift" && !/^[A-Z]{4}[A-Z]{2}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(texte)) {
      return "Le SWIFT/BIC saisi doit contenir 8 ou 11 caractères au format bancaire attendu.";
    }

    return "";
  }

  function libelleChampRemboursement(champ) {
    if (champ === "iban") return "IBAN";
    if (champ === "swift") return "SWIFT";
    if (champ === "rib") return "Le nom du titulaire";

    return "Coordonnée de remboursement";
  }

  function ibanValideMod97(iban) {
    const valeur = String(iban || "").toUpperCase();
    const rearrange = valeur.slice(4) + valeur.slice(0, 4);
    let reste = 0;

    for (const caractere of rearrange) {
      const bloc = /[0-9]/.test(caractere)
        ? caractere
        : String(caractere.charCodeAt(0) - 55);

      if (!/^[0-9]+$/.test(bloc)) return false;

      for (const chiffre of bloc) {
        reste = (reste * 10 + Number(chiffre)) % 97;
      }
    }

    return reste === 1;
  }

  function normaliserChampRemboursement(champ) {
    const valeur = String(champ || "").trim().toLowerCase();
    return ["iban", "swift", "rib"].includes(valeur) ? valeur : "";
  }

  async function ouvrirChoixSecurite(message,options){
    const parcours=ouvrirParcoursCompte("dialogue-securite-compte",options.titre);
    if(!parcours)return false;
    try{return await afficherChoixMesInformations(message,options,parcours.contenu);}
    finally{parcours.fermer();}
  }

  async function ouvrirChampSecurite(options){
    const parcours=ouvrirParcoursCompte("dialogue-securite-compte",options.titre);
    if(!parcours)return null;
    try{return await ouvrirDialogueChamp(options,parcours.contenu);}
    catch{parcours.fermer();await afficherAlerte("Le formulaire est momentanément indisponible.");return null;}
    finally{parcours.fermer();}
  }

  let demandeGeoEnCours=false;
  async function demanderMiseAJourGeolocalisation(){
    if(demandeGeoEnCours)return;
    demandeGeoEnCours=true;
    try{
      const controle=window.LCDP_controleCommande;
      if (!controle?.verifierOuverture) throw Error("Contrôle du compte indisponible.");
      if (await controle.verifierOuverture({origine:"mon-compte",attente:true}) !== "autorise") return;
      const confirmer=await ouvrirChoixSecurite(
        "Cette opération vous déconnectera.",
        {titre:"Mettre à jour votre autorisation de géolocalisation ?",libelleAnnuler:"Annuler",libelleConfirmer:"Modifier"}
      );
      if(confirmer){
        const cfg=window.SITE_CONFIG||{};
        const endpoint=String(cfg.workerDeconnexionMembreUrl||cfg.WORKER_DECONNEXION_MEMBRE_URL||cfg.W_DECONNEXION_URL||(typeof cfg.apiUrl==="function"?cfg.apiUrl("deconnexion-membre-api"):"https://deconnexion-membre-api.lacleduparc.fr")).replace(/\/+$/,"");
        const reponse=await fetch(endpoint+"/deconnexion",{method:"POST",credentials:"include",cache:"no-store"});
        const resultat=await reponse.json().catch(()=>null);
        if(!reponse.ok||resultat?.success!==true)throw new Error(resultat?.message||"La déconnexion n’a pas été confirmée. Réessayez.");
        location.assign(construireUrlPublic("/ESPACE-PUBLIC/preparer-acces-parc.html?mode=actualisation"));
      }
    }catch(e){await afficherAlerte(e.message||"La mise à jour est indisponible.");}
    finally{demandeGeoEnCours=false;}
  }

  function libelleMajorite(statut) {
    if(statut==="majeur_verifie") return "Vérifié(e)";
    if(statut==="majeur_atteste") return "Attesté(e)";
    if(["majeur","majeur_declare"].includes(statut)) return "Déclaré(e)";
    return "Mineur(e)";
  }

  let demandeMajoriteEnCours=false;
  async function demanderModificationMajorite() {
    if (demandeMajoriteEnCours) return;
    const titre="Déclaration de majorité";
    const parcours=ouvrirParcoursCompte("dialogue-majorite-compte",titre);
    if(!parcours)return;
    const slot=parcours.contenu;
    demandeMajoriteEnCours=true;
    async function poster(route,body) {
      const reponse=await fetch(ENDPOINT_MON_COMPTE_MEMBRE+route,{
        method:"POST",credentials:"include",cache:"no-store",
        headers:{"Content-Type":"application/json"},body:JSON.stringify(body)
      });
      if(reponse.status===401){parcours.fermer();redirigerConnexionMembre("inactive");return null;}
      const resultat=await reponse.json().catch(()=>null);
      if(!reponse.ok||resultat?.ok!==true)throw Object.assign(Error(resultat?.message||"L’enregistrement de votre demande n’est pas confirmé."),{information:refusUtilisateurCompte(reponse,resultat)});
      return resultat;
    }
    const estDeclare=()=>["majeur","majeur_declare"].includes(compteMembreActuel.majorite);
    try {
      const declaration=!["majeur","majeur_declare","majeur_atteste","majeur_verifie"].includes(compteMembreActuel.majorite) && compteMembreActuel.majoriteDeclarationDisponible===true;
      let nouvellementDeclare=false;
      if(declaration){
        const confirmer=await afficherChoixMesInformations(
          "Confirmez-vous être majeur(e) ? Cette déclaration engage votre responsabilité. Elle ne constitue pas une vérification de votre majorité et ne permet pas de faire une demande DUO ACTIF.",
          {titre,libelleAnnuler:"Annuler",libelleConfirmer:"Confirmer"},slot);
        if(!confirmer)return;
        const resultat=await poster("/majorite-declaration",{confirmation:true});
        if(!resultat)return;
        if(!["majeur","majeur_declare","majeur_atteste","majeur_verifie"].includes(resultat.majorite))throw Error("Déclaration de majorité non confirmée.");
        compteMembreActuel.majorite=resultat.majorite;
        compteMembreActuel.majoriteDeclarationDisponible=false;
        remplirChamp("champ-majorite-membre",libelleMajorite(resultat.majorite),"Non renseigné");
        nouvellementDeclare=true;
      }
      if(estDeclare()){
        const contacter=await afficherChoixMesInformations(
          (nouvellementDeclare?"Votre déclaration de majorité est enregistrée. ":"Votre majorité est autodéclarée. ")+
          "Contactez l’administrateur pour une validation de majorité.",
          {titre,libelleAnnuler:"Ne pas contacter",libelleConfirmer:"Contacter"},slot);
        if(!contacter)return;
        const resultat=await poster("/majorite-contact",{contact:true});
        if(!resultat)return;
        if(!resultat.dateDemandeContact)throw Error("L’enregistrement de votre demande de contact n’est pas confirmé.");
        await afficherInformationMembre("Votre demande de contact est enregistrée.",titre,null,"Fermer",slot);
      }else if(nouvellementDeclare){
        await afficherInformationMembre("Votre majorité est déjà attestée ou vérifiée.",titre,null,"Fermer",slot);
      }else{
        const confirmer=await afficherChoixMesInformations(
          "Souhaitez-vous transmettre une demande de modification de votre majorité à l’administrateur de l’application ?",
          {titre,libelleAnnuler:"Annuler",libelleConfirmer:"Transmettre"},slot);
        if(!confirmer)return;
        const resultat=await poster("/majorite-admin-request",{});
        if(!resultat)return;
        // La demande historique reste distincte d’une demande de contact pour une autodéclaration.
        await afficherInformationMembre(resultat.simulation===true?"Votre demande est enregistrée.":(resultat.message||"Votre demande est enregistrée."),titre,null,"Fermer",slot);
      }
    } catch (e) {
      if(slot.isConnected)await afficherRetourCompte(e,e?.message||"L’enregistrement de votre demande n’est pas confirmé.",slot);
    } finally { demandeMajoriteEnCours=false; parcours.fermer(); }
  }

  let demandeCodrEnCours=false;
  async function demanderModificationCodr() {
    if (demandeCodrEnCours) return;
    demandeCodrEnCours=true;
    try {
      const confirmer=await ouvrirChoixSecurite(
        "Souhaitez-vous transmettre une demande de modification de votre CODR à l’administrateur de l’application ?",
        {titre:"Modifier votre CODR",libelleAnnuler:"Annuler",libelleConfirmer:"Transmettre"}
      );
      if (!confirmer) return;
      const reponse=await fetch(ENDPOINT_MON_COMPTE_MEMBRE+"/codr-admin-request",{
        method:"POST",credentials:"include",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify({})
      });
      const resultat=await reponse.json().catch(()=>null);
      await afficherResultatSecurite(resultat?.message||"La transmission n’a pas pu être confirmée. Vous pouvez réessayer dans une minute.");
    } catch { await afficherAlerte("La transmission n’a pas pu être confirmée. Vous pouvez réessayer dans une minute."); }
    finally {demandeCodrEnCours=false;}
  }

  async function afficherResultatSecurite(message) {
    const conteneur=document.createElement("div");
    const avant=document.activeElement;
    document.body.appendChild(conteneur);
    try {
      conteneur.appendChild(await chargerFragmentObjet("/HTMLBASE/02-dialogue-reference-information.html"));
      const dialogue=conteneur.querySelector('[data-lcdp-dialogue-reference="information"]');
      const titre=conteneur.querySelector("[data-lcdp-dialogue-titre]");
      const texte=conteneur.querySelector("[data-lcdp-dialogue-message]");
      const bouton=conteneur.querySelector('[data-lcdp-dialogue-action="compris"]');
      if(!dialogue||!titre||!texte||!bouton)throw new Error("Dialogue INFORMATION sécurité incomplet.");
      titre.textContent="Sécurité du compte";
      texte.textContent=message;
      bouton.textContent="OK";
      await new Promise(resolve=>{
        let termine=false;
        function fermer(){
          if(termine)return;
          termine=true;
          document.removeEventListener("keydown",clavier);
          conteneur.remove();
          if(avant?.isConnected&&typeof avant.focus==="function")avant.focus();
          resolve();
        }
        function clavier(event){if(event.key==="Escape"){event.preventDefault();fermer();}}
        bouton.addEventListener("click",fermer,{once:true});
        dialogue.addEventListener("click",event=>{if(event.target===dialogue)fermer();});
        document.addEventListener("keydown",clavier);
        titre.tabIndex=-1;titre.focus({preventScroll:true});
      });
    } catch(erreur) {
      conteneur.remove();
      await afficherAlerteSuperposee(message, { profil: "information" });
    }
  }

  // Même structure et mêmes champs que les pages d'inscription CODA.html / CODR.html.
  // Seul le premier groupe est utilisé : la confirmation est effectuée par le CODR.
  function ouvrirEcranCodeCompte(contenu,type,onSubmit=null,essaisRestants=null) {
    const estCoda=type==="coda";
    contenu.classList.add("lcdp-security-tunnel");
    contenu.dataset.securityStep=estCoda?"1":"2";
    const section=document.createElement("section");
    section.className="lcdp-component lcdp-box-formulaire-page lcdp-box-formulaire-page--compact";
    section.setAttribute("data-lcdp-box-formulaire-page","");
    const inner=document.createElement("div");
    inner.className="lcdp-box-formulaire-page__inner";
    const form=document.createElement("form");
    form.id="formulaire-code-securite";
    form.className="lcdp-box-formulaire";
    form.noValidate=true;
    const entete=document.createElement("header");
    entete.className="lcdp-box-formulaire__header";
    const titre=document.createElement("h1");
    titre.className="lcdp-box-formulaire__title";
    titre.textContent="Mettre à jour mon CODA";
    const etape=document.createElement("span");
    etape.className="lcdp-step-progress__badge";
    etape.textContent=estCoda?"Étape 1 / 2":"Étape 2 / 2";
    entete.append(titre,etape);
    const consignes=document.createElement("ul");
    consignes.className="lcdp-box-formulaire__note lcdp-security-rules";
    const lignes=estCoda?["Saisissez votre nouveau CODA.","Puis vous validerez avec votre CODR."]:["Confirmez avec votre CODR."];
    lignes.forEach(texte=>{const li=document.createElement("li");li.textContent=texte;consignes.appendChild(li);});
    const avertissement=document.createElement("div");
    avertissement.className="lcdp-setup-flow__note";
    const titreAvertissement=document.createElement("strong");
    const texteAvertissement=document.createElement("div");
    function actualiserAvertissement(restants){
      titreAvertissement.textContent=restants===1?"Attention : dernier essai":"Attention : deux essais maximum";
      texteAvertissement.textContent=restants===1?"Une nouvelle erreur bloque la modification de votre CODA. Vos codes restent utilisables. Contactez alors l’administrateur.":"Après deux erreurs, la modification de votre CODA est bloquée. Vos codes restent utilisables. Contactez alors l’administrateur.";
    }
    avertissement.append(titreAvertissement,texteAvertissement);
    actualiserAvertissement(essaisRestants);
    const fields=document.createElement("div");
    fields.className="lcdp-box-formulaire__fields";
    const template=document.createElement("template");
    template.innerHTML=estCoda?"<fieldset class=\"lcdp-box-champ-formulaire lcdp-box-champ-formulaire--code\">\n                    <legend class=\"lcdp-box-champ-formulaire__label lcdp-box-champ-formulaire__label-zone\">Votre code d’accès</legend>\n                    <div class=\"lcdp-box-champ-formulaire__code-cases\">\n                      <input type=\"password\" inputmode=\"numeric\" pattern=\"[0-9]\" maxlength=\"1\" autocomplete=\"new-password\" id=\"code-1\" name=\"code-1\" aria-label=\"Chiffre 1\" data-code-value required>\n<input type=\"password\" inputmode=\"numeric\" pattern=\"[0-9]\" maxlength=\"1\" autocomplete=\"new-password\" id=\"code-2\" name=\"code-2\" aria-label=\"Chiffre 2\" data-code-value required>\n<input type=\"password\" inputmode=\"numeric\" pattern=\"[0-9]\" maxlength=\"1\" autocomplete=\"new-password\" id=\"code-3\" name=\"code-3\" aria-label=\"Chiffre 3\" data-code-value required>\n<input type=\"password\" inputmode=\"numeric\" pattern=\"[0-9]\" maxlength=\"1\" autocomplete=\"new-password\" id=\"code-4\" name=\"code-4\" aria-label=\"Chiffre 4\" data-code-value required>\n                    </div>\n                  </fieldset>":"<fieldset class=\"lcdp-box-champ-formulaire lcdp-box-champ-formulaire--code\">\n                    <legend class=\"lcdp-box-champ-formulaire__label lcdp-box-champ-formulaire__label-zone\">Votre code de récupération</legend>\n                    <div class=\"lcdp-box-champ-formulaire__code-cases\">\n                      <input type=\"password\" inputmode=\"text\" maxlength=\"4\" autocapitalize=\"characters\" spellcheck=\"false\" autocomplete=\"new-password\" id=\"code-1\" name=\"code-1\" aria-label=\"Mot 1\" data-code-value required>\n<input type=\"password\" inputmode=\"text\" maxlength=\"4\" autocapitalize=\"characters\" spellcheck=\"false\" autocomplete=\"new-password\" id=\"code-2\" name=\"code-2\" aria-label=\"Mot 2\" data-code-value required>\n<input type=\"password\" inputmode=\"text\" maxlength=\"4\" autocapitalize=\"characters\" spellcheck=\"false\" autocomplete=\"new-password\" id=\"code-3\" name=\"code-3\" aria-label=\"Mot 3\" data-code-value required>\n<input type=\"password\" inputmode=\"text\" maxlength=\"4\" autocapitalize=\"characters\" spellcheck=\"false\" autocomplete=\"new-password\" id=\"code-4\" name=\"code-4\" aria-label=\"Mot 4\" data-code-value required>\n                    </div>\n                  </fieldset>";
    fields.appendChild(template.content);
    fields.querySelector("legend").textContent=estCoda?"Saisir mon CODA":"Confirmer avec mon CODR";
    const montrer=document.createElement("label");
    montrer.className="lcdp-box-champ-formulaire__checkbox-line";
    montrer.htmlFor="afficher-code";
    const afficher=document.createElement("input");
    afficher.type="checkbox";afficher.id="afficher-code";
    const mention=document.createElement("span");
    mention.textContent=estCoda?"Afficher mon CODA":"Afficher mon CODR";
    montrer.append(afficher,mention);fields.appendChild(montrer);
    const erreur=document.createElement("p");
    erreur.className="lcdp-box-formulaire__note lcdp-legal-lightbox__status--error";
    erreur.setAttribute("role","status");erreur.setAttribute("aria-live","polite");erreur.hidden=true;
    const actions=document.createElement("div");
    actions.className="lcdp-box-formulaire__actions";
    const annuler=document.createElement("button");
    annuler.type="button";annuler.className="lcdp-button lcdp-button-secondary";annuler.textContent="Annuler";
    const valider=document.createElement("button");
    valider.type="submit";valider.className="lcdp-button lcdp-button-primary";valider.textContent=estCoda?"Suivant":"Confirmer";
    actions.append(valider,annuler);
    form.append(entete,consignes);
    if(!estCoda)form.appendChild(avertissement);
    form.append(fields,erreur,actions);
    inner.appendChild(form);section.appendChild(inner);contenu.replaceChildren(section);
    const cases=Array.from(fields.querySelectorAll("[data-code-value]"));
    afficher.addEventListener("change",()=>cases.forEach(champ=>{champ.type=afficher.checked?"text":"password";}));
    cases.forEach((champ,i)=>{
      champ.addEventListener("input",()=>{
        champ.value=estCoda?champ.value.replace(/[^0-9]/g,"").slice(-1):champ.value.toUpperCase().replace(/[^A-Z]/g,"").slice(0,4);
        erreur.hidden=true;
        if(champ.value.length===champ.maxLength&&i<3)cases[i+1].focus();
      });
      champ.addEventListener("keydown",event=>{if(event.key==="Backspace"&&!champ.value&&i>0)cases[i-1].focus();});
    });
    return new Promise((resolve,reject)=>{
      let termine=false,occupe=false;
      const fermer=valeur=>{
        if(termine)return;termine=true;
        cases.forEach(champ=>{champ.value="";});
        contenu.replaceChildren();resolve(valeur);
      };
      annuler.addEventListener("click",()=>{if(!occupe)fermer(null);});
      form.addEventListener("submit",async event=>{
        event.preventDefault();if(occupe||termine)return;
        const valeur=cases.map(champ=>champ.value).join(estCoda?"":"-");
        const message=estCoda?validerNouveauCodaDirect(valeur):(/^[A-Z]{4}(-[A-Z]{4}){3}$/.test(valeur)?"":"Saisissez les quatre mots de quatre lettres du CODR.");
        if(message){occupe=true;try{await afficherAlerteSuperposee(message,{profil:"information"});}finally{occupe=false;}return;}
        if(!onSubmit){fermer(valeur);return;}
        occupe=true;annuler.disabled=true;valider.disabled=true;afficher.disabled=true;cases.forEach(champ=>{champ.disabled=true;});
        try{
          const resultat=await onSubmit(valeur);
          if(resultat?.reessayer){
            actualiserAvertissement(1);
            cases.forEach(champ=>{champ.value="";});
            await afficherAlerteSuperposee(resultat.message,{profil:"information"});
          }else fermer(true);
        }catch(e){termine=true;cases.forEach(champ=>{champ.value="";});contenu.replaceChildren();reject(e);}
        finally{
          occupe=false;
          if(!termine){annuler.disabled=false;valider.disabled=false;afficher.disabled=false;cases.forEach(champ=>{champ.disabled=false;});cases[0].focus();}
        }
      });
      cases[0].focus();
    });
  }

  function afficherBlocageModificationCoda(bloque){
    const bouton=document.getElementById("modifier-code-a-membre");
    if(!bouton)return;
    bouton.disabled=bloque;
    bouton.setAttribute("aria-disabled",String(bloque));
    bouton.title=bloque?"Modification du CODA bloquée. Contactez l’administrateur.":"Modifier le CODA";
    const champ=document.getElementById("champ-code-a-membre")?.closest("[data-lcdp-box-champ-formulaire]");
    if(!champ)return;
    let note=champ.querySelector("[data-lcdp-coda-modification-bloquee]");
    if(!bloque){note?.remove();return;}
    if(!note){note=document.createElement("p");note.className="lcdp-box-champ-formulaire__aide";note.setAttribute("data-lcdp-coda-modification-bloquee","");champ.appendChild(note);}
    note.textContent="Modification bloquée. Contactez l’administrateur.";
  }

  async function actualiserDisponibiliteModificationCoda(){
    try{
      const r=await fetch(ENDPOINT_MON_COMPTE_MEMBRE+"/security-status",{credentials:"include",cache:"no-store"});
      const d=await r.json();
      if(r.ok&&d?.ok===true&&typeof d.coda_modification_active==="boolean")afficherBlocageModificationCoda(!d.coda_modification_active);
    }catch{/* Le contrôle serveur reste obligatoire au clic. */}
  }

  let verificationCodaEnCours = false;
  async function ouvrirModificationCoda() {
    if (verificationCodaEnCours) return;
    verificationCodaEnCours = true;
    let parcours=null, nouveauCoda="", confirmation=null;
    try {
      parcours=ouvrirParcoursCompte("dialogue-modification-coda","Mettre à jour mon CODA");
      if(!parcours)return;
      const reponse = await fetch(ENDPOINT_MON_COMPTE_MEMBRE + "/security-status", {credentials:"include",cache:"no-store"});
      const statut = await reponse.json().catch(() => null);
      if (reponse.status === 401) { parcours.fermer();redirigerConnexionMembre("inactive"); return; }
      if (!reponse.ok || !statut?.ok) { parcours.fermer();await afficherAlerte(statut?.message || "Le service de sécurité est indisponible."); return; }
      if(statut.coda_modification_active===false){parcours.fermer();afficherBlocageModificationCoda(true);await afficherInformationMembre("La modification du CODA est bloquée. Contactez l’administrateur.");return;}
      if(typeof statut.coda_modification_essais_restants!=="number"){parcours.fermer();await afficherAlerte("Le contrôle de modification du CODA est indisponible.");return;}
      if (statut.desactive || statut.essais_restants===0) { parcours.fermer();await afficherInformationMembre("Le CODR est désactivé. Contactez l’administrateur."); return; }
      const premier=await ouvrirEcranCodeCompte(parcours.contenu,"coda");
      if(!premier)return;
      nouveauCoda=premier;
      await ouvrirEcranCodeCompte(parcours.contenu,"codr",async codr=>{
        const mots=codr.split("-");
        let message="La modification n’a pas pu être confirmée.";
        let succes=false, nouvelleTentative=false, information=false;
        try {
          const r=await fetch(ENDPOINT_MON_COMPTE_MEMBRE + "/coda-change",{
            method:"POST",credentials:"include",cache:"no-store",
            headers:{"Content-Type":"application/json"},
            body:JSON.stringify({coda:nouveauCoda,mots})
          });
          const d=await r.json().catch(()=>null);
          if(r.status===401){confirmation={sessionInactive:true};return;}
          message=d?.message || message;
          succes=r.ok && d?.success===true;
          information=refusUtilisateurCompte(r,d);
          if(d?.reason==="coda_modification_disabled")afficherBlocageModificationCoda(true);
          nouvelleTentative=!succes && r.status!==429 && d?.reason==="codr_incorrect" && d?.desactive!==true && d?.attemptsRemaining!==0;
          if(!d)message="Réponse non confirmée. Vérifiez l’état du compte avant de réessayer.";
        }catch{message="Réponse non confirmée. Vérifiez l’état du compte avant de réessayer.";}
        if(nouvelleTentative)return {reessayer:true,message};
        confirmation={succes,message,information};
      },statut.coda_modification_essais_restants);
      parcours.fermer();
      if(confirmation?.sessionInactive){redirigerConnexionMembre("inactive");return;}
      if(confirmation){
        if(confirmation.succes){
          await afficherInformationMembre(confirmation.message);
          redirigerConnexionMembre("coda_modifie");
        }else await afficherRetourCompte(confirmation,confirmation.message);
      }
    } catch {
      parcours?.fermer();
      await afficherAlerte("Le service de sécurité est momentanément indisponible.");
    }
    finally { nouveauCoda="";parcours?.fermer();verificationCodaEnCours=false; }
  }

  function validerNouveauCodaDirect(code) {
    if (!/^[0-9]{4}$/.test(code)) return "Saisissez les quatre chiffres du CODA.";
    if ([...code].some(c => code.split(c).length-1>2)) return "Un même chiffre apparaît au maximum deux fois.";
    if (code.slice(0,2)===code.slice(2,4)) return "La même paire de chiffres ne peut pas être répétée.";
    if ([0,1,2].some(i=>Math.abs(Number(code[i])-Number(code[i+1]))===1)) return "Deux chiffres côte à côte ne doivent pas se suivre.";
    return "";
  }async function ouvrirDialogueAliasMembre() {
    const resultat = await ouvrirDialogueChamp({
      titre: "Modifier l'alias",
      variante: "alias",
      champs: [
        {
          id: "nouvel-alias-membre",
          name: "alias",
          label: "Alias",
          type: "text",
          required: false,
          value: compteMembreActuel?.alias || ""
        }
      ]
    });

    if (!resultat) return;

    await envoyerModificationAlias({
      alias: nettoyerTexteSimple(resultat.alias)
    });
  }

  async function envoyerModificationAlias(donnees) {
    if (!ENDPOINT_MON_COMPTE_MEMBRE) {
      await afficherAlerte("Le service du compte membre n’est pas configuré.");
      return;
    }

    try {
      const resultat = await posterJson(ENDPOINT_MON_COMPTE_MEMBRE + "/alias", donnees);
      const compte = resultat?.compte || {};

      compteMembreActuel = {
        ...compteMembreActuel,
        alias: compte.alias || ""
      };

      remplirChamp("champ-alias-membre", formaterAliasAffichage(compteMembreActuel.alias));

      await afficherInformationMembre(messageErreurApi(resultat, "Votre alias est mis à jour."), "Alias mis à jour");
    } catch (error) {
      if (error.redirection === true) return;
      await afficherRetourCompte(error,error.message || "Erreur technique. Merci de réessayer.");
    }
  }

  async function ouvrirDialogueEmailMembre() {
    const resultat = await ouvrirChampSecurite({
      titre: "Modifier mon e-mail",
      variante: "email",
      champs: [
        {
          id: "nouvel-email-membre",
          name: "emailmembre",
          label: "Nouveau mail",
          type: "email",
          autocomplete: "email",
          required: true
        },
        {
          id: "unikuser-nouvel-email-membre",
          name: "unikuser",
          label: "Utilisateur unique de l'adresse e-mail",
          type: "checkbox",
          checkboxLabel: "Je confirme être l'unique utilisateur de l'adresse e-mail.",
          required: true
        }
      ]
    });

    if (!resultat) return;

    const nouveauMail = nettoyerEmail(resultat.emailmembre);

    if (!emailValide(nouveauMail)) {
      await afficherInformationMembre("L’adresse e-mail saisie est invalide.");
      return;
    }

    if (nouveauMail === emailMembreActuel) {
      await afficherInformationMembre("Ce mail est déjà celui de votre compte.");
      return;
    }

    if (valeurBooleenneVraie(resultat.unikuser) !== true) {
      await afficherInformationMembre("Vous devez confirmer être l'unique utilisateur.");
      return;
    }

    await envoyerDemandeModificationEmail(nouveauMail, true);
  }

  async function envoyerDemandeModificationEmail(nouveauMail, unikuser) {
    if (!ENDPOINT_MAJ_EMAIL_MEMBRE) {
      await afficherAlerte("Le service de modification d’e-mail n’est pas configuré.");
      return;
    }

    try {
      const resultat = await posterJson(ENDPOINT_MAJ_EMAIL_MEMBRE, {
        emailmembre: nouveauMail,
        unikuser: unikuser === true
      });

      const messageWorker = String(resultat?.message || "").trim();

      if (!messageWorker) {
        throw new Error("Aucun message reçu du worker. Ni OK ni KO = KO.");
      }

      await afficherInformationMembre(messageWorker, "Modification de l’e-mail");
    } catch (error) {
      if (error.redirection === true) return;
      await afficherRetourCompte(error,error.message || "Erreur technique. Merci de réessayer.");
    }
  }

  async function ouvrirDialogueParrainMembre() {
    const resultat = await ouvrirDialogueChamp({
      titre: "Modifier mon parrain",
      champs: [
        {
          id: "nouvel-email-parrain",
          name: "emailparrain",
          label: "Email du parrain",
          type: "email",
          autocomplete: "email",
          required: false
        }
      ]
    });

    if (!resultat) return;

    const emailparrain = nettoyerEmail(resultat.emailparrain);

    if (emailparrain && !emailValide(emailparrain)) {
      await afficherInformationMembre("L’adresse e-mail du parrain est invalide.");
      return;
    }

    await envoyerModificationParrain(emailparrain);
  }

  async function envoyerModificationParrain(emailparrain) {
    if (!ENDPOINT_MAJ_PARRAIN_MEMBRE) {
      await afficherAlerte("Le service de modification du parrain n’est pas configuré.");
      return;
    }

    try {
      const resultat = await posterJson(ENDPOINT_MAJ_PARRAIN_MEMBRE, {
        emailparrain
      });

      compteMembreActuel = {
        ...compteMembreActuel,
        parrain: emailparrain || ""
      };

      remplirChamp("champ-parrain-membre", formaterParrainAffichage(compteMembreActuel.parrain));
      await afficherInformationMembre(messageErreurApi(resultat, "Votre changement de parrain est enregistré."));
    } catch (error) {
      if (error.redirection === true) return;
      await afficherRetourCompte(error,error.message || "Erreur technique. Merci de réessayer.");
    }
  }

  async function chargerDiginumCompte() {
    if (typeof window.LCDP_diginum?.ouvrir === "function") return window.LCDP_diginum;
    if (!promesseChargementDiginumCompte) {
      promesseChargementDiginumCompte = new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = construireUrlObjet("/JSBASE/07-diginum.js");
        script.onload = () => {
          if (typeof window.LCDP_diginum?.ouvrir === "function") resolve(window.LCDP_diginum);
          else reject(new Error("Le pavé Diginum n'est pas disponible."));
        };
        script.onerror = () => reject(new Error("Impossible de charger le pavé Diginum."));
        document.body.appendChild(script);
      }).catch(error => {
        promesseChargementDiginumCompte = null;
        throw error;
      });
    }
    return promesseChargementDiginumCompte;
  }

  // Même circuit de modification simple que le département, sans CODA/CODR.
  async function ouvrirDialogueTelephoneMembre() {
    const resultat = await ouvrirChampSecurite({
      titre: "Modifier le numéro de téléphone",
      variante: "telephone",
      champs: [{
        id: "nouveau-telephone-membre",
        name: "tel",
        label: "Nouveau numéro de téléphone",
        type: "tel",
        autocomplete: "tel-national",
        placeholder: "Dix chiffres avec ou sans espaces",
        maxlength: 20,
        required: true,
        value: compteMembreActuel?.tel || compteMembreActuel?.telephone || "",
        nettoyer: valeur => String(valeur || "").replace(/[\s.-]+/g, ""),
        valider: valeur => /^\d{10}$/.test(valeur)
          ? ""
          : "Votre numéro de téléphone doit contenir 10 chiffres."
      }]
    });
    if (!resultat) return;
    if (resultat.tel === String(compteMembreActuel?.tel || compteMembreActuel?.telephone || "")) return;

    if (!ENDPOINT_MAJ_DEPARTEMENT_MEMBRE) {
      await afficherAlerte("Le service de modification du téléphone n’est pas configuré.");
      return;
    }
    try {
      const reponse = await posterJson(
        ENDPOINT_MAJ_DEPARTEMENT_MEMBRE + "/telephone",
        { tel: resultat.tel }
      );
      const tel = String(reponse.tel || resultat.tel);
      compteMembreActuel = { ...compteMembreActuel, tel };
      remplirChamp("champ-telephone-membre", tel);
      await afficherInformationMembre(
        messageErreurApi(reponse, "Votre numéro de téléphone est mis à jour.")
      );
    } catch (error) {
      if (error.redirection === true) return;
      await afficherRetourCompte(error,error.message || "La modification du numéro de téléphone a échoué.");
    }
  }

  async function ouvrirDialogueDepartementMembre() {
    let dptmtmembre;
    let confirmation = null;
    try {
      const diginum = await chargerDiginumCompte();
      dptmtmembre = await diginum.ouvrir({
        titre: "Changer de département",
        placeholder: "exemple 08",
        longueurMax: 3,
        codesSpeciaux: ["2A", "2B"],
        autoValider: code => (code.length === 2 && code !== "97") || code.length === 3,
        bloquerFermeturePendantVerification: true,
        notifierRefus: (message,profil) => afficherAlerteSuperposee(message,{profil,superposition:true}),
        verifier: async code => {
          if (!NOMS_DEPARTEMENTS_COMPTE[code]) {
            return "Ce code ne correspond à aucun département. Saisissez le numéro de votre département." ;
          }
          try {
            // Préparer la boîte INFORMATION avant l'envoi : aucun écran intermédiaire
            // après fermeture du Diginum, et aucune sauvegarde si la boîte est absente.
            const fragment = await chargerFragmentObjet("/HTMLBASE/02-dialogue-reference-information.html");
            if (!fragment.querySelector('[data-lcdp-dialogue-reference="information"]')) {
              throw new Error("La confirmation du département est indisponible.");
            }
            const resultat = await envoyerModificationDepartement(code);
            confirmation = { resultat, fragment };
            return null;
          } catch (error) {
            if (error.redirection === true) return "Session membre inactive.";
            throw error;
          }
        }
      });
    } catch (error) {
      await afficherAlerte(error.message || "Le pavé Diginum est indisponible.");
      return;
    }

    if (!dptmtmembre || !confirmation) return;

    // Le dialogue est déjà en mémoire : il apparaît dès la fermeture du Diginum.
    // La fiche Mon compte ne s'actualise qu'après acquittement de l'information.
    try {
      await afficherInformationMembre(
        messageErreurApi(confirmation.resultat, "Votre changement de département est enregistré."),
        "Information",
        confirmation.fragment
      );
    } catch (error) {
      await afficherAlerte("Le changement de département est enregistré, mais sa confirmation ne peut pas être affichée.");
    } finally {
      compteMembreActuel = {
        ...compteMembreActuel,
        departement: dptmtmembre
      };
      remplirChamp("champ-departement-membre", formaterDepartementAffichage(compteMembreActuel.departement));
    }
  }

  async function envoyerModificationDepartement(dptmtmembre) {
    if (!ENDPOINT_MAJ_DEPARTEMENT_MEMBRE) {
      throw new Error("Le service de modification du département n’est pas configuré.");
    }
    return posterJson(ENDPOINT_MAJ_DEPARTEMENT_MEMBRE, { dptmtmembre });
  }

  function refusUtilisateurCompte(reponse, resultat) {
    return Boolean(resultat && [400, 403, 409, 410, 422, 429].includes(reponse?.status));
  }

  async function afficherRetourCompte(error, message, slotParcours = null) {
    if (error?.redirection) return;
    if (error?.information === true) return afficherInformationMembre(message, "Information", null, "Fermer", slotParcours);
    return afficherAlerte(message, slotParcours);
  }

  async function posterJson(endpoint, payload, contexteCommande=false) {
    const reponse = await fetch(endpoint, {
      method: "POST",
      credentials: "include",
      cache: "no-store",
      headers: {
        "Accept": "application/json",
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    });

    const resultat = await reponse.json().catch(() => null);

    if (reponse.status === 401) {
      redirigerConnexionMembre("inactive");
      const erreur = new Error("Session membre inactive.");
      erreur.redirection = true;
      throw erreur;
    }

    if (!reponse.ok || !resultat || resultat.ok !== true) {
      if(contexteCommande && window.LCDP_notificationsCommande)throw window.LCDP_notificationsCommande.erreurServeur(reponse,resultat,messageErreurApi(resultat,"Erreur technique. Merci de réessayer."));
      throw Object.assign(new Error(messageErreurApi(resultat, "Erreur technique. Merci de réessayer.")), {information:refusUtilisateurCompte(reponse,resultat)});
    }

    return resultat;
  }

  async function ouvrirDialogueChamp(options, slotParcours=null) {
    const slot = slotParcours || document.getElementById("lcdp-lightbox-slot");
    if (!slot) return null;

    const fragment = await chargerFragmentObjet("/HTMLBASE/04-dialogue-champ.html");

    const dialogue = fragment.querySelector("[data-lcdp-box-dialogue-champ]");
    const titre = fragment.querySelector("[data-lcdp-dialogue-champ-title]");
    const formulaire = fragment.querySelector("[data-lcdp-dialogue-champ-form]");
    const zoneContent = fragment.querySelector("[data-lcdp-dialogue-champ-content]");
    const erreur = fragment.querySelector("[data-lcdp-dialogue-champ-error]");
    const boutonFermer = fragment.querySelector("[data-lcdp-dialogue-champ-close]");
    const boutonAnnuler = fragment.querySelector("[data-lcdp-dialogue-champ-cancel]");

    if (!dialogue || !titre || !formulaire || !zoneContent || !erreur || !boutonFermer || !boutonAnnuler) {
      throw new Error("Structure de dialogue champ incomplète.");
    }

    titre.textContent = options.titre || "";
    if (options.variante === "alias") dialogue.classList.add("lcdp-compte-dialogue-alias");
    if (options.variante === "telephone" && !slotParcours) dialogue.classList.add("lcdp-compte-dialogue-telephone");
    if (slotParcours) {
      dialogue.setAttribute("role","region");
      dialogue.removeAttribute("aria-modal");
      boutonFermer.hidden=true;
    }
    const boutonValider = fragment.querySelector("[data-lcdp-dialogue-champ-submit]");
    if (["alias", "email"].includes(options.variante) && boutonValider) boutonValider.classList.replace("lcdp-button-accueil-blue", "lcdp-button-accueil-green");
    if (options.libelleValider && boutonValider) boutonValider.textContent = options.libelleValider;
    if (options.message) {
      const note=document.createElement("p");
      note.className="lcdp-box-formulaire__note";
      note.textContent=options.message;
      zoneContent.appendChild(note);
    }

    for (const champ of options.champs || []) {
      zoneContent.appendChild(await creerChampDialogue(champ));
    }

    if (options.noteFin) {
      const note=document.createElement("p");
      note.className="lcdp-box-formulaire__note";
      note.textContent=options.noteFin;
      zoneContent.appendChild(note);
    }

    // Afficher le formulaire complet en une seule fois.
    boutonFermer.hidden=true;
    if(!slotParcours)dialogue.dataset.lcdpDialogueContext="conteneur";
    slot.replaceChildren(fragment);

    return new Promise((resolve) => {
      let resolu = false;

      function fermer(valeur) {
        if (resolu) return;
        resolu = true;
        slot.innerHTML = "";
        resolve(valeur);
      }

      boutonFermer.addEventListener("click", () => fermer(null));
      boutonAnnuler.addEventListener("click", () => fermer(null));

      dialogue.addEventListener("click", (event) => {
        if (!slotParcours && event.target === dialogue && !soumissionEnCours) fermer(null);
      });

      let soumissionEnCours = false;
      async function informerSaisieChamp(message) {
        soumissionEnCours=true;
        try{await afficherAlerteSuperposee(message,{profil:"information"});}
        finally{soumissionEnCours=false;}
      }
      formulaire.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (soumissionEnCours) return;

        erreur.hidden = true;
        erreur.textContent = "";

        const data = {};
        let champRequisManquant = false;
        let checkboxRequiseManquante = false;
        let messageValidation = "";

        (options.champs || []).forEach((champ) => {
          const input = formulaire.querySelector(`[name="${champ.name}"]`);
          const estCheckbox = input && input.type === "checkbox";
          let valeur = input
            ? estCheckbox
              ? input.checked
              : String(input.value || "")
            : "";

          if (!estCheckbox) {
            valeur = typeof champ.nettoyer === "function"
              ? champ.nettoyer(valeur)
              : String(valeur || "").trim();

            if (input) {
              input.value = valeur;
            }
          }

          if (champ.required && estCheckbox && input.checked !== true) {
            checkboxRequiseManquante = true;
          } else if (champ.required && !estCheckbox && !valeur) {
            champRequisManquant = true;
            if (!messageValidation) {
              messageValidation = champ.messageRequis || "Merci de renseigner le champ demandé.";
            }
          }

          if (!messageValidation && !estCheckbox && valeur && typeof champ.valider === "function") {
            messageValidation = champ.valider(valeur) || "";
          }

          data[champ.name] = valeur;
        });

        if (checkboxRequiseManquante) {
          const message="Vous devez confirmer être l'unique utilisateur.";
          await informerSaisieChamp(message);
          return;
        }

        if (champRequisManquant || messageValidation) {
          const message=messageValidation || "Merci de renseigner le champ demandé.";
          await informerSaisieChamp(message);
          return;
        }

        if (typeof options.onSubmit === "function") {
          soumissionEnCours=true;
          if (boutonValider) boutonValider.disabled=true;
          boutonAnnuler.disabled=true;
          boutonFermer.disabled=true;
          let attente;
          const inertInitial = zoneContent.inert;
          try {
            if (typeof options.creerAttente === "function") {
              attente = document.createElement("div");
              attente.className = "lcdp-dialogue-champ-attente";
              attente.setAttribute("role", "status");
              attente.setAttribute("aria-label", "Enregistrement en cours");
              attente.append(options.creerAttente());
              zoneContent.after(attente);
              zoneContent.inert = true;
            }
            if (!await options.onSubmit(data)) return;
          } catch (e) {
            if (typeof options.creerAttente === "function") {
              attente?.remove();
              zoneContent.inert = inertInitial;
              await afficherAlerteSuperposee(e.message || "La modification n’a pas pu être confirmée.",{profil:e?.information===true||e?.profil==="information"?"information":"erreur",superposition:true});
              return;
            }
            await afficherAlerteSuperposee("La réponse n’a pas pu être confirmée. Fermez ce dialogue puis vérifiez l’état avant de réessayer.");
            fermer(null);
            return;
          } finally {
            attente?.remove();
            zoneContent.inert = inertInitial;
            soumissionEnCours=false;
            if (boutonValider) boutonValider.disabled=false;
            boutonAnnuler.disabled=false;
            boutonFermer.disabled=false;
          }
        }
        fermer(data);
      });

      // Le dialogue reçoit le focus, sans présélectionner un champ ni ouvrir le clavier.
      dialogue.tabIndex=-1;
      dialogue.focus({preventScroll:true});
    });
  }

  async function creerChampDialogue(configurationChamp) {
    const fragment = await chargerFragmentObjet("/HTMLBASE/03-champ-formulaire.html");

    const champ = fragment.querySelector("[data-lcdp-box-champ-formulaire]");
    const zoneLabel = fragment.querySelector("[data-lcdp-champ-label-zone]");
    const zoneDescription = fragment.querySelector("[data-lcdp-champ-description]");
    const zoneControl = fragment.querySelector("[data-lcdp-champ-control]");

    if (!champ || !zoneLabel || !zoneDescription || !zoneControl) {
      throw new Error("Structure champ formulaire incomplète.");
    }

    if (["coda","codr"].includes(configurationChamp.type)) {
      const estCoda=configurationChamp.type==="coda";
      const label=document.createElement("p");
      label.className="lcdp-box-champ-formulaire__label";
      label.textContent=configurationChamp.label;
      zoneLabel.appendChild(label);
      const valeur=document.createElement("input");
      valeur.type="hidden"; valeur.name=configurationChamp.name; valeur.id=configurationChamp.id;
      const groupe=document.createElement("div");
      groupe.className="lcdp-box-champ-formulaire__code-cases";
      const elements=[];
      for(let i=0;i<4;i++) {
        const champ=document.createElement("input");
        champ.type="password";
        champ.inputMode=estCoda?"numeric":"text";
        champ.maxLength=estCoda?1:4;
        champ.autocomplete="off";
        champ.autocapitalize=estCoda?"off":"characters";
        champ.spellcheck=false;
        champ.setAttribute("aria-label",(estCoda?"Chiffre ":"Mot ")+(i+1)+" sur 4");
        champ.addEventListener("input",()=>{
          champ.value=estCoda?champ.value.replace(/[^0-9]/g,"").slice(0,1):champ.value.toUpperCase().replace(/[^A-Z]/g,"").slice(0,4);
          valeur.value=elements.map(c=>c.value).join(estCoda?"":"-");
          if(champ.value.length===champ.maxLength && i<3) elements[i+1].focus();
        });
        champ.addEventListener("keydown",e=>{if(e.key==="Backspace"&&!champ.value&&i>0)elements[i-1].focus();});
        elements.push(champ);groupe.appendChild(champ);
      }
      const montrer=document.createElement("label");
      montrer.className="lcdp-box-champ-formulaire__checkbox-line";
      const afficher=document.createElement("input");afficher.type="checkbox";
      const texte=document.createElement("span");texte.textContent=configurationChamp.libelleAfficher || "Afficher la saisie";
      afficher.addEventListener("change",()=>elements.forEach(c=>{c.type=afficher.checked?"text":"password";}));
      montrer.append(afficher,texte);
      zoneControl.append(valeur,groupe,montrer);
      return champ;
    }

    if (configurationChamp.type === "checkbox") {
      const labelCheckbox = document.createElement("label");
      labelCheckbox.className = "lcdp-box-champ-formulaire__checkbox-line";
      labelCheckbox.setAttribute("for", configurationChamp.id);

      const inputCheckbox = document.createElement("input");
      inputCheckbox.id = configurationChamp.id;
      inputCheckbox.name = configurationChamp.name;
      inputCheckbox.type = "checkbox";
      inputCheckbox.required = configurationChamp.required === true;

      const texteCheckbox = document.createElement("span");
      texteCheckbox.textContent = configurationChamp.checkboxLabel || configurationChamp.label || "";

      labelCheckbox.appendChild(inputCheckbox);
      labelCheckbox.appendChild(texteCheckbox);
      zoneControl.appendChild(labelCheckbox);

      return champ;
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
    if (configurationChamp.autocapitalize) input.setAttribute("autocapitalize",configurationChamp.autocapitalize);
    if (configurationChamp.maxlength) input.maxLength=configurationChamp.maxlength;

    if (configurationChamp.autocomplete) {
      input.autocomplete = configurationChamp.autocomplete;
    }

    if (configurationChamp.sansLibelle || /^adresse[123]$/.test(configurationChamp.name)) {
      input.setAttribute("aria-label", configurationChamp.label);
      zoneLabel.remove();
    } else zoneLabel.appendChild(label);
    zoneControl.appendChild(input);

    return champ;
  }

  async function afficherInformationMembre(message, titre = "Information", fragmentPrepare = null, libelleBouton = "Fermer", slotParcours = null, proposerResiliation = false) {
    if (proposerResiliation && !slotParcours?.hasAttribute("data-lcdp-compte-parcours-contenu")) {
      throw new Error("La résiliation doit rester dans le wrapper de Mon compte.");
    }
    const slot = slotParcours || document.getElementById("lcdp-lightbox-slot");
    if (!slot) return null;
    const fragment = fragmentPrepare || await chargerFragmentObjet("/HTMLBASE/02-dialogue-reference-information.html");
    slot.replaceChildren(fragment);
    const dialogue = slot.querySelector('[data-lcdp-dialogue-reference="information"]');
    const titreElement = slot.querySelector('[data-lcdp-dialogue-titre]');
    const texte = slot.querySelector('[data-lcdp-dialogue-message]');
    const bouton = slot.querySelector('[data-lcdp-dialogue-action="compris"]');
    if (!dialogue || !titreElement || !texte || !bouton) {
      slot.replaceChildren();
      throw new Error("Structure du dialogue INFORMATION incomplète.");
    }
    if(slotParcours){dialogue.setAttribute("role","region");dialogue.removeAttribute("aria-modal");}
    titreElement.textContent = titre;
    texte.textContent = String(message || "");
    bouton.textContent = libelleBouton;
    let fermerParcours;
    if (proposerResiliation) {
      const libelle = document.createElement("p");
      libelle.className = "lcdp-dialogue-ref__message";
      libelle.textContent = "Demander la résiliation du contrat";
      const demander = document.createElement("button");
      demander.type = "button";
      demander.className = "lcdp-dialogue-ref__bouton lcdp-dialogue-ref__bouton--suppression";
      demander.textContent = "Demander";
      demander.setAttribute("aria-label", libelle.textContent);
      const erreurResiliation = document.createElement("p");
      erreurResiliation.className = "lcdp-dialogue-ref__message";
      erreurResiliation.setAttribute("role", "status");
      erreurResiliation.hidden = true;
      demander.addEventListener("click", async () => {
        if (demander.disabled) return;
        erreurResiliation.hidden = true;
        demander.disabled = true;
        try {
          await ouvrirAvertissementResiliationCompte(slot, dialogue, demander, proposerResiliation, () => fermerParcours());
        } catch (erreur) {
          console.error("Dialogue de résiliation indisponible :", erreur);
          if (dialogue.isConnected) {
            erreurResiliation.textContent = "Impossible d’ouvrir la demande de résiliation. Veuillez réessayer.";
            erreurResiliation.hidden = false;
          }
        } finally {
          demander.disabled = false;
        }
      });
      bouton.after(libelle, demander, erreurResiliation);
    }
    return new Promise(resolve => {
      let resolu = false;
      const fermer = () => {
        if (resolu) return;
        resolu = true;
        slot.replaceChildren();
        resolve(true);
      };
      fermerParcours = fermer;
      bouton.addEventListener("click", fermer, { once: true });
      titreElement.tabIndex=-1;titreElement.focus({preventScroll:true});
    });
  }

  // Même gabarit et même style d’avertissement que la fermeture volontaire du compte.
  // Le dialogue précédent est conservé hors du DOM pour un retour immédiat, sans écran intermédiaire.
  async function ouvrirAvertissementResiliationCompte(slot, precedent, boutonRetour, abonnement, fermerParcours) {
    if (!slot?.hasAttribute("data-lcdp-compte-parcours-contenu")) {
      throw new Error("Wrapper de Mon compte introuvable.");
    }
    const fragment = await chargerFragmentObjet("/HTMLBASE/02-dialogue-reference-suppression.html");
    if (precedent.parentNode !== slot) return;
    const dialogue = fragment.querySelector('[data-lcdp-dialogue-reference="suppression"]');
    const titre = dialogue?.querySelector("[data-lcdp-dialogue-titre]");
    const message = dialogue?.querySelector("[data-lcdp-dialogue-message]");
    const annuler = dialogue?.querySelector('[data-lcdp-dialogue-action="conserver"]');
    const demander = dialogue?.querySelector('[data-lcdp-dialogue-action="supprimer"]');
    if (!dialogue || !titre || !message || !annuler || !demander) {
      throw new Error("Structure du dialogue de résiliation incomplète.");
    }
    dialogue.setAttribute("role", "region");
    dialogue.removeAttribute("aria-modal");
    dialogue.setAttribute("data-lcdp-avertissement-fermeture", "");
    titre.textContent = "Résiliation de l’abonnement";
    message.textContent = [
      "Vous pouvez faire la demande de résiliation de votre abonnement. L’acceptation du club n’est pas garantie et dépend de la légitimité de votre demande.",
      "Nous vous contactons rapidement à réception de votre demande pour en étudier le bien-fondé."
    ].join("\n\n") + "\n\nConsultez les ";
    const lien = document.createElement("a");
    lien.href = construireUrlMembre("/ESPACE-MEMBRE/cgv-lcdp.html");
    lien.target = "_blank";
    lien.rel = "noopener noreferrer";
    lien.textContent = "conditions générales de vente";
    message.append(lien, " pour plus d’informations sur la résiliation de l’abonnement.");
    annuler.textContent = "Annuler";
    demander.textContent = "Demander";

    let envoiEnCours = false;
    const information = document.createElement("p");
    information.className = "lcdp-dialogue-ref__message";
    information.setAttribute("role", "status");
    information.hidden = true;
    demander.closest(".lcdp-dialogue-ref__actions").after(information);
    demander.addEventListener("click", async () => {
      if (envoiEnCours) return;
      envoiEnCours = true;
      annuler.disabled = true;
      demander.disabled = true;
      information.hidden = true;
      try {
        if (!ENDPOINT_ABONNEMENTS_COMPTE || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(abonnement?.idabo || ""))) {
          throw new Error("Abonnement non identifiable.");
        }
        // Précharger la confirmation pour ne pas annoncer un échec d’envoi si seul le gabarit manque.
        const confirmation = await chargerFragmentObjet("/HTMLBASE/02-dialogue-reference-information.html");
        const reponse = await fetch(ENDPOINT_ABONNEMENTS_COMPTE + "/resiliation", {
          method: "POST", credentials: "include", cache: "no-store",
          headers: { "Accept": "application/json", "Content-Type": "application/json" },
          body: JSON.stringify({ idabo: abonnement.idabo })
        });
        if (reponse.status === 401) {
          document.removeEventListener("keydown", clavier);
          fermerParcours();
          redirigerConnexionMembre("inactive");
          return;
        }
        const resultat = await reponse.json().catch(() => null);
        if (!reponse.ok || resultat?.ok !== true || resultat.enregistree !== true) {
          throw Object.assign(new Error(resultat?.message || "L’enregistrement de votre demande n’est pas confirmé."),{information:refusUtilisateurCompte(reponse,resultat)});
        }
        abonnement.resiliation = true;
        abonnement.resiliationDecision = resultat.decision;
        document.removeEventListener("keydown", clavier);
        await afficherInformationMembre("Votre demande de résiliation est enregistrée.",
          "Résiliation de l’abonnement", confirmation, "Fermer", slot);
        fermerParcours();
      } catch (erreur) {
        if (dialogue.parentNode === slot) {
          const messageRefus=erreur?.message || "L’enregistrement de votre demande n’est pas confirmé.";
          await afficherAlerteSuperposee(messageRefus,{profil:erreur?.information===true?"information":"erreur",superposition:true});
        } else {
          fermerParcours();
        }
      } finally {
        envoiEnCours = false;
        annuler.disabled = false;
        demander.disabled = false;
      }
    });

    const anciens = Array.from(slot.childNodes);
    const retour = () => {
      if (envoiEnCours) return;
      document.removeEventListener("keydown", clavier);
      if (dialogue.parentNode !== slot) return;
      slot.replaceChildren(...anciens);
      boutonRetour.disabled = false;
      boutonRetour.focus();
    };
    const clavier = evenement => {
      if (dialogue.parentNode !== slot) {
        document.removeEventListener("keydown", clavier);
        return;
      }
      if (evenement.key === "Escape" && !envoiEnCours) {
        evenement.preventDefault();
        retour();
      }
    };
    annuler.addEventListener("click", retour, { once: true });
    slot.replaceChildren(fragment);
    document.addEventListener("keydown", clavier);
    dialogue.tabIndex=-1;dialogue.focus({preventScroll:true});
  }

  async function afficherAlerteSuperposee(message, options = {}) {
    const information = options.profil === "information";
    const conteneur = document.createElement("div");
    const focusInitial = document.activeElement;

    try {
      const fragment = await chargerFragmentObjet(information
        ? "/HTMLBASE/02-dialogue-reference-information.html"
        : "/HTMLBASE/02-dialogue-reference-erreur.html");
      conteneur.appendChild(fragment);
      const dialogue = conteneur.querySelector(information
        ? '[data-lcdp-dialogue-reference="information"]'
        : '[data-lcdp-dialogue-reference="erreur"]');
      const titre = conteneur.querySelector("[data-lcdp-dialogue-titre]");
      const texte = conteneur.querySelector("[data-lcdp-dialogue-message]");
      const bouton = conteneur.querySelector(information
        ? '[data-lcdp-dialogue-action="compris"]'
        : '[data-lcdp-dialogue-action="fermer"]');

      if (!dialogue || !titre || !texte || !bouton) {
        throw new Error("Structure du dialogue superposé incomplète.");
      }
      if(information || options.superposition)dialogue.classList.add("lcdp-boite-dialogue--superposee");
      titre.textContent = information ? "Information" : "Erreur";
      texte.textContent = message || "";
      bouton.textContent = "Fermer";
      document.body.appendChild(conteneur);

      await new Promise(resolve => {
        let resolu = false;
        function fermer() {
          if (resolu) return;
          resolu = true;
          document.removeEventListener("keydown", gererClavier);
          conteneur.remove();
          if (focusInitial?.isConnected && typeof focusInitial.focus === "function") {
            focusInitial.focus();
          }
          resolve();
        }
        function gererClavier(event) {
          if (event.key === "Escape") {
            event.preventDefault();
            fermer();
          }
        }
        bouton.addEventListener("click", fermer, { once: true });
        dialogue.addEventListener("click", event => {
          if (event.target === dialogue) fermer();
        });
        document.addEventListener("keydown", gererClavier);
        titre.tabIndex=-1;titre.focus({preventScroll:true});
      });
    } catch (error) {
      console.error("Erreur dialogue superposé :", error);
      conteneur.remove();
      alert(message || "");
    }
  }

  async function afficherChoixMesInformations(message, options = {}, slotParcours=null) {
    const slot = slotParcours || document.getElementById("lcdp-lightbox-slot");
    if (!slot) return false;
    slot.replaceChildren();
    try {
      slot.appendChild(await chargerFragmentObjet("/HTMLBASE/02-dialogue-question-choix.html"));
      const dialogue = slot.querySelector('[data-lcdp-dialogue-reference="choix"]');
      const titre = slot.querySelector("[data-lcdp-dialogue-titre]");
      const texte = slot.querySelector("[data-lcdp-dialogue-message]");
      const annuler = slot.querySelector('[data-lcdp-dialogue-action="annuler"]');
      const confirmer = slot.querySelector('[data-lcdp-dialogue-action="confirmer"]');
      if (!dialogue || !titre || !texte || !annuler || !confirmer) throw new Error("Structure CHOIX incomplète.");
      if(slotParcours){dialogue.setAttribute("role","region");dialogue.removeAttribute("aria-modal");}
      titre.textContent = options.titre || "Confirmation";
      texte.textContent = String(message || "");
      annuler.textContent = options.libelleAnnuler || "Annuler";
      confirmer.textContent = options.libelleConfirmer || "Confirmer";
      return await new Promise(resolve => {
        let termine = false;
        const fermer = valeur => {
          if (termine) return;
          termine = true;
          slot.replaceChildren();
          resolve(valeur);
        };
        annuler.addEventListener("click", () => fermer(false), { once: true });
        confirmer.addEventListener("click", () => fermer(true), { once: true });
        dialogue.addEventListener("click", event => {
          if (!slotParcours && event.target === dialogue) fermer(false);
        });
        dialogue.tabIndex=-1;dialogue.focus({preventScroll:true});
      });
    } catch (erreur) {
      slot.replaceChildren();
      throw erreur;
    }
  }

  async function afficherAlerte(message, slotParcours = null) {
    const slot = slotParcours || document.getElementById("lcdp-lightbox-slot");
    if (!slot) return null;

    slot.replaceChildren();
    const fragment = await chargerFragmentObjet("/HTMLBASE/02-dialogue-reference-erreur.html");
    slot.appendChild(fragment);
    const dialogue = slot.querySelector('[data-lcdp-dialogue-reference="erreur"]');
    const titre = slot.querySelector("[data-lcdp-dialogue-titre]");
    const texte = slot.querySelector("[data-lcdp-dialogue-message]");
    const bouton = slot.querySelector('[data-lcdp-dialogue-action="fermer"]');

    if (!dialogue || !titre || !texte || !bouton) {
      slot.replaceChildren();
      throw new Error("Structure du dialogue ERREUR incomplète.");
    }
    if(slotParcours){dialogue.setAttribute("role","region");dialogue.removeAttribute("aria-modal");}
    titre.textContent = "Erreur";
    texte.textContent = message || "";
    bouton.textContent = "Fermer";
    const focusInitial = document.activeElement;

    return new Promise(resolve => {
      let resolu = false;
      function fermer(valeur) {
        if (resolu) return;
        resolu = true;
        document.removeEventListener("keydown", gererClavier);
        slot.replaceChildren();
        if (focusInitial?.isConnected && typeof focusInitial.focus === "function") {
          focusInitial.focus();
        }
        resolve(valeur);
      }
      function gererClavier(event) {
        if (event.key === "Escape") {
          event.preventDefault();
          fermer(false);
        }
      }
      bouton.addEventListener("click", () => fermer(true), { once: true });
      dialogue.addEventListener("click", event => {
        if (!slotParcours && event.target === dialogue) fermer(false);
      });
      document.addEventListener("keydown", gererClavier);
      titre.tabIndex=-1;titre.focus({preventScroll:true});
    });
  }

  async function initialiserBandeau() {
    const slot = document.getElementById("lcdp-bandeau-slot");
    if (!slot) return;

    slot.innerHTML = "";

    performance.mark("lcdp-compte-bandeau-debut");
    const bandeau = await chargerFragmentMembre("/ESPACE-MEMBRE/box-bandeau-nav-membre.html");
    slot.appendChild(bandeau);
    appliquerRoutesSite(slot);
    performance.mark("lcdp-compte-bandeau-fin");
    performance.measure("lcdp-compte-bandeau", "lcdp-compte-bandeau-debut", "lcdp-compte-bandeau-fin");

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

  // Cache local à cette page, exclusivement pour les gabarits HTML publics.
  // Une erreur de téléchargement n'est jamais conservée.
  async function chargerFragmentObjet(chemin) {
    if (!fragmentsObjetCompte.has(chemin)) {
      const promesse = (async () => {
        const reponse = await fetch(construireUrlObjet(chemin), {
          method: "GET",
          credentials: "omit",
          cache: "default"
        });
        if (!reponse.ok) throw new Error("Fragment OBJET introuvable : " + chemin);
        const template = document.createElement("template");
        template.innerHTML = (await reponse.text()).trim();
        return template;
      })().catch(error => {
        fragmentsObjetCompte.delete(chemin);
        throw error;
      });
      fragmentsObjetCompte.set(chemin, promesse);
    }
    const template = await fragmentsObjetCompte.get(chemin);
    return template.content.cloneNode(true);
  }

  async function chargerFragmentMembre(chemin) {
    const reponse = await fetch(construireUrlMembre(chemin), {
      method: "GET",
      credentials: "omit",
      cache: "default"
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

  function attendreCreateurFormulaire() {
    if (typeof window.LCDP_creerFormulaire === "function") {
      return Promise.resolve();
    }

    return new Promise((resolve, reject) => {
      let tentatives = 0;

      const timer = window.setInterval(() => {
        tentatives += 1;

        if (typeof window.LCDP_creerFormulaire === "function") {
          window.clearInterval(timer);
          resolve();
          return;
        }

        if (tentatives > 40) {
          window.clearInterval(timer);
          reject(new Error("Le composant formulaire V3 n’est pas disponible."));
        }
      }, 50);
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

  function remplirChamp(id, valeur, texteSiVide = "Non renseigné") {
    const adresse = /^champ-(adresse[123])-membre$/.exec(id);
    if (adresse) texteSiVide = libelleChampAdresseFacturation(adresse[1]);
    else if (/^champ-(iban|swift|rib)-membre$/.test(id)) texteSiVide = "–";
    const element = document.getElementById(id);

    if (!element) return;

    const texte = valeur || texteSiVide;
    element.classList.toggle("lcdp-text-muted", !valeur && (Boolean(adresse) || texteSiVide === "–"));

    if ("value" in element) {
      element.value = texte;
      return;
    }

    element.textContent = texte;
  }

  function formaterDate(valeur) {
    if (!valeur) return "Non renseigné";

    const date = new Date(valeur);

    if (Number.isNaN(date.getTime())) {
      return valeur;
    }

    return date.toLocaleDateString("fr-FR");
  }

  function nettoyerTexteSimple(valeur) {
    return String(valeur || "")
      .trim()
      .replace(/\s+/g, " ");
  }

  function nettoyerEmail(valeur) {
    return String(valeur || "")
      .trim()
      .toLowerCase();
  }

  function nettoyerDepartement(valeur) {
    return String(valeur || "")
      .trim()
      .replace(/\s+/g, " ")
      .slice(0, 80);
  }

  function emailValide(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  }

  function redirigerConnexionMembre(motif) {
    redirectionCompteEnCours = true;
    const separateur = PAGE_CONNEXION_MEMBRE.includes("?") ? "&" : "?";

    window.location.href =
      PAGE_CONNEXION_MEMBRE +
      separateur +
      "source=" + encodeURIComponent(SOURCE_PAGE) +
      "&session=" +
      encodeURIComponent(motif || "inactive");
  }

  function messageErreurApi(resultat, messageDefaut) {
    return resultat && (resultat.message || resultat.error)
      ? String(resultat.message || resultat.error)
      : messageDefaut;
  }
})();