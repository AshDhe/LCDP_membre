(() => {
  "use strict";

  const CONFIG_PAGE = window.SITE_CONFIG || {};

  const ENDPOINT_LA_CLE_DU_PARC = construireEndpointApi(
    "workerLaCleDuParcUrl",
    "WORKER_LA_CLE_DU_PARC_URL",
    "W_LA_CLE_DU_PARC_URL",
    "w-la-cle-du-parc-api"
  );

  const PAGE_ACCUEIL_MEMBRE = construireUrlMembre("/ESPACE-MEMBRE/accueil-membre.html");

  const attenteInitiale = document.querySelector("[data-lcdp-cle-wait]");
  const workflowCle = document.querySelector("[data-lcdp-cle-workflow]");
  const ecranCheckin = document.querySelector('[data-lcdp-cle-screen="checkin"]');
  const ecranActif = document.querySelector('[data-lcdp-cle-screen="active"]');
  const boutonCode1 = document.querySelector('[data-lcdp-cle-code-button="1"]');
  const boutonCode2 = document.querySelector('[data-lcdp-cle-code-button="2"]');
  const valeurCode1 = document.querySelector('[data-lcdp-cle-code-value="1"]');
  const valeurCode2 = document.querySelector('[data-lcdp-cle-code-value="2"]');
  const boutonValider = document.querySelector("[data-lcdp-cle-submit]");
  const boutonAnnuler = document.querySelector("[data-lcdp-cle-cancel]");
  const boutonCheckout = document.querySelector("[data-lcdp-cle-checkout]");
  const boutonInvites = document.querySelector("[data-lcdp-cle-invites]");

  let code1 = "";
  let code2 = "";
  let cleActive = false;
  let timeoutEtatPresence = null;
  let timeoutExpirationVerrouillage = null;
  let depassementPresenceA = 0;
  let modeSaisie = "checkin";
  let bluetoothActif = null;
  let exclusiviteCle = false;
  let controleAccesEtat = null;
  let controleAccesTimer = null;
  let controleAccesRequete = null;
  let contexteAvantAppel = null;
  let appelInvitesCharge = false;
  let checkoutCodaEnCours = false;
  let reseauMaCleIndisponible = false;
  let initialisationMaCleEnCours = false;
  let repriseInitialeMaCle = false;
  let geolocRetardReseau = false;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialiserPage);
  } else {
    initialiserPage();
  }

  async function initialiserPage() {
    lierActions();
    appliquerRoutesSite(document);
    await ouvrirPageMaCle();
  }

  async function ouvrirPageMaCle() {
    if (initialisationMaCleEnCours) return;
    initialisationMaCleEnCours = true;
    try {
    if (!ENDPOINT_LA_CLE_DU_PARC) {
      masquerAttenteInitiale();
      await initialiserGabaritMembre();
      await afficherAlerte("Le service Ma clé n'est pas configuré.");
      redirigerAccueil();
      return;
    }

    try {
      // Distinguer une reprise sur le navigateur maître d'une première activation.
      // Aucun transfert de session ou de navigateur n'est accepté ici.
      const verrouAvantOuverture = await appelerApi("/lock-status", {method:"GET"});
      const repriseTelephoneMaitre =
        verrouAvantOuverture?.success === true &&
        verrouAvantOuverture.locked === true &&
        verrouAvantOuverture.holder === true;

      // Une visite déjà ouverte sur le navigateur maître relève de la reprise
      // du verrou métier, non de l'ouverture d'un nouvel accès.
      if (!repriseTelephoneMaitre) {
        const controle = window.LCDP_controleOuverture;
        if (!controle?.verifierOuverture) throw Error("Contrôle du compte indisponible.");
        const resultat = await controle.verifierOuverture({
          fonctionnalite:"ma-cle",defensifMaCle:true,origine: "mon-compte", onAffiche: masquerAttenteInitiale
        });
        if (resultat !== "autorise") {
          if (resultat !== "navigation_sortie") redirigerAccueil();
          return;
        }
      }

      let ouverture;
      try {
        ouverture = await appelerApi("/ouvrir", {method:"POST",body:{}});
      } catch (error) {
        if (error.reason !== "browser_not_owner") throw error;
        masquerAttenteInitiale();
        const coda = await ouvrirDialogueChamp({titre:"MA CLÉ",description:"Votre navigateur n’est pas reconnu. Authentifiez-vous.",longueur:4,mention:"Vous n’avez droit qu’à une seule tentative.",secret:true});
        if (coda === null) { redirigerAccueil(); return; }
        ouverture = await appelerApi("/ouvrir", {method:"POST",body:{coda}});
      }
      if (ouverture?.success !== true || !ouverture?.accessState?.droit?.reservationId) {
        throw creerErreurApi(ouverture, "Le droit d’accès MA CLÉ n’est pas confirmé.");
      }
      exclusiviteCle = true;
      
      if(boutonAnnuler) boutonAnnuler.hidden=true;
      if (ouverture.geoOptin?.required === true) {
        masquerAttenteInitiale();
        await traiterOptinGeolocalisationTransfert(ouverture.geoOptin);
      }
      if (repriseTelephoneMaitre) {
        // Après une panne/recharge, relire l'étape réelle depuis le serveur.
        // Le verrou, le check-in et le navigateur propriétaire sont conservés.
        await chargerControleAcces();
      } else {
        // Première activation : conserver les deux écrans d'introduction.
        // Le contrôle vidéo ne démarre qu'au passage volontaire à l'étape 3.
        window.LCDP_ParcoursMaCle?.demarrer(ouverture, {
          rafraichirControle: chargerControleAcces,
          notifierErreur:(error,message)=>notifierCle(error,message),
          profilErreur:profilAccesCle,
          // Le Worker déduit le parc de la réservation de cette session.
          // Aucun identifiant de parc n'est accepté depuis l'interface.
          obtenirGuideAcces: () => appelerApi("/access-guide", {method:"GET"})
        });
      }
      repriseInitialeMaCle = false;
      definirReseauMaCle(false);
      masquerAttenteInitiale();
      void initialiserGabaritMembre();
      // Les attentes invités utilisent le même suivi, sans deuxième requête concurrente.
    } catch (error) {
      if (estPanneReseauMaCle(error)) {
        // Une page encore chargée peut reprendre même si son premier appel échoue.
        repriseInitialeMaCle = true;
        if (attenteInitiale && !controleAccesEtat) attenteInitiale.hidden = false;
        definirReseauMaCle(true);
        return;
      }
      repriseInitialeMaCle = false;
      definirReseauMaCle(false);
      masquerAttenteInitiale();

      if (error?.reason === "key_in_use" || error?.sessionRemplaceeTraitee === true) return;

      console.error("Erreur initialisation Ma clé :", error);

      try {
        await initialiserGabaritMembre();
      } catch (gabaritError) {
        console.error("Erreur gabarit membre Ma clé :", gabaritError);
      }

      await notifierCle(error,"Impossible d’ouvrir Ma clé.");
      redirigerAccueil();
    }
    } finally {
      initialisationMaCleEnCours = false;
    }
  }

  function lierActions() {
    boutonCode1?.addEventListener("click", () => saisirCode(1));
    boutonCode2?.addEventListener("click", () => saisirCode(2));
    boutonValider?.addEventListener("click", validerCle);
    boutonAnnuler?.addEventListener("click", gererAnnulationSaisie);
    boutonCheckout?.addEventListener("click", gererCheckout);
    document.querySelector("[data-lcdp-cle-park-alert]")?.addEventListener("click", ouvrirAlerteParc);
    document.querySelector("[data-lcdp-cle-etat-des-lieux]")?.addEventListener("click", ouvrirEtatDesLieux);
    boutonInvites?.addEventListener("click", () => { void ouvrirAppelInvites(); });

    window.addEventListener("beforeunload", gererFermeturePage);
  }

  let dialogueSignalementOuvert = false;

  function ouvrirAlerteParc() {
    return ouvrirDialogueSignalement("alerte");
  }

  function ouvrirEtatDesLieux() {
    return ouvrirDialogueSignalement("etat_des_lieux");
  }

  async function positionFacultativeAlerte() {
    if (!navigator.geolocation) return null;
    // Une permission refusée ou indisponible ne bloque jamais l'alerte.
    try {
      if (navigator.permissions?.query) {
        const permission = await navigator.permissions.query({name:"geolocation"});
        if (permission.state !== "granted") return null;
      } else {
        return null;
      }
    } catch { return null; }
    return new Promise(resolve => {
      const delai = window.setTimeout(() => resolve(null), 3000);
      const finir = valeur => { window.clearTimeout(delai); resolve(valeur); };
      try {
        navigator.geolocation.getCurrentPosition(position => finir({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy,
          capturedAt: new Date(position.timestamp).toISOString()
        }), () => finir(null), {enableHighAccuracy:true,timeout:2500,maximumAge:0});
      } catch { finir(null); }
    });
  }

  async function ouvrirDialogueSignalement(type) {
    if (dialogueSignalementOuvert) return;
    const slot = document.getElementById("lcdp-lightbox-slot");
    if (!slot) return;
    dialogueSignalementOuvert = true;
    const focusInitial = document.activeElement;
    const alerte = type === "alerte";
    let enCours = false;
    let ferme = false;
    let clavier;
    const fermer = () => {
      if (ferme) return;
      ferme = true;
      if (clavier) document.removeEventListener("keydown", clavier);
      slot.replaceChildren();
      dialogueSignalementOuvert = false;
      if (focusInitial?.isConnected) focusInitial.focus();
    };
    try {
      const fragment = await chargerFragmentObjet(alerte
        ? "/HTMLBASE/02-dialogue-question-choix.html"
        : "/HTMLBASE/04-dialogue-champ.html");
      slot.replaceChildren(fragment);
      const dialogue = slot.querySelector(alerte ? '[data-lcdp-dialogue-reference="choix"]' : "[data-lcdp-box-dialogue-champ]");
      const titre = slot.querySelector(alerte ? "[data-lcdp-dialogue-titre]" : "[data-lcdp-dialogue-champ-title]");
      const confirmer = slot.querySelector(alerte ? '[data-lcdp-dialogue-action="confirmer"]' : "[data-lcdp-dialogue-champ-submit]");
      const annuler = slot.querySelector(alerte ? '[data-lcdp-dialogue-action="annuler"]' : "[data-lcdp-dialogue-champ-cancel]");
      if (!dialogue || !titre || !confirmer || !annuler) throw new Error("Dialogue de signalement incomplet.");
      let champ, erreur, formulaire;
      if (alerte) {
        dialogue.id = "lcdp-cle-park-alert-dialog";
        titre.textContent = "Envoyer une alerte ?";
        erreur = slot.querySelector("[data-lcdp-dialogue-message]");
        if (!erreur) throw new Error("Message d’alerte absent.");
        erreur.textContent = "Elle sera enregistrée.";
        confirmer.textContent = "OK";
        annuler.textContent = "Non";
      } else {
        titre.textContent = "Information";
        confirmer.textContent = "Partager";
        annuler.textContent = "Annuler";
        formulaire = slot.querySelector("[data-lcdp-dialogue-champ-form]");
        const contenu = slot.querySelector("[data-lcdp-dialogue-champ-content]");
        erreur = slot.querySelector("[data-lcdp-dialogue-champ-error]");
        if (!formulaire || !contenu || !erreur) throw new Error("Formulaire d’état des lieux incomplet.");
        const texte = document.createElement("p");
        texte.className = "lcdp-cle-dialogue-description";
        texte.textContent = "Partager une information sur l’état des lieux. Cette information sera enregistrée par le club.";
        champ = document.createElement("textarea");
        champ.className = "lcdp-box-dialogue-champ__input";
        champ.rows = 4;
        champ.maxLength = 280;
        champ.required = true;
        champ.setAttribute("aria-label", "Information sur l’état des lieux (280 caractères maximum)");
        contenu.append(texte, champ);
        confirmer.disabled = true;
        champ.addEventListener("input", () => { if (!enCours) confirmer.disabled = !champ.value.trim(); });
      }
      const id = crypto.randomUUID();
      let corps = null;
      const envoyer = async event => {
        event.preventDefault();
        if (enCours || ferme) return;
        const information = champ?.value.trim();
        if (!alerte && (!information || information.length > 280)) return;
        enCours = true;
        confirmer.disabled = annuler.disabled = true;
        if (champ) champ.readOnly = true;
        if (!alerte) { erreur.hidden = true; erreur.textContent = ""; }
        try {
          if (!corps) corps = alerte
            ? {id,geolocation:await positionFacultativeAlerte()}
            : {id,information};
          const resultat = await appelerApi(alerte ? "/alert" : "/etat-des-lieux", {method:"POST",body:corps});
          if (resultat?.success !== true || resultat?.recorded !== true) throw new Error("Enregistrement non confirmé.");
          fermer();
        } catch (error) {
          if (error?.sessionRemplaceeTraitee || error?.reason === "key_in_use") { fermer(); return; }
          erreur.textContent = "L’enregistrement n’a pas pu être confirmé. Réessayez.";
          erreur.hidden = false;
          erreur.setAttribute("role","alert");
        } finally {
          enCours = false;
          if (!ferme) {
            confirmer.disabled = false;
            annuler.disabled = false;
            // Une nouvelle tentative réutilise strictement le même envoi.
          }
        }
      };
      if (formulaire) formulaire.addEventListener("submit", envoyer);
      else confirmer.addEventListener("click", envoyer);
      annuler.addEventListener("click", () => { if (!enCours) fermer(); });
      clavier = event => {
        if (event.key === "Escape") { event.preventDefault(); if (!enCours) fermer(); }
      };
      document.addEventListener("keydown", clavier);
      if (champ) champ.focus(); else { titre.tabIndex = -1; titre.focus(); }
    } catch (error) {
      fermer();
      await afficherAlerte("Le dialogue est momentanément indisponible.", {profil:"information",boutonOkLabel:"Fermer"});
    }
  }

  async function saisirCode(numero) {
    const valeurActuelle = numero === 1 ? code1 : code2;
    const valeur = await ouvrirDialogueChamp({
      titre: "Code n°" + String(numero),
      label: "Saisissez le code à 4 chiffres",
      valeur: valeurActuelle,
      longueur: 4,
      boutonValider: "Valider"
    });

    if (valeur === null) return;

    if (numero === 1) {
      code1 = valeur;
      afficherValeurCode(valeurCode1, code1);
      return;
    }

    code2 = valeur;
    afficherValeurCode(valeurCode2, code2);
  }

  function afficherValeurCode(element, valeur) {
    if (!element) return;
    element.textContent = valeur || "Saisir le code";
    element.classList.toggle("is-filled", Boolean(valeur));
  }

  async function validerCle() {
    if (!/^\d{4}$/.test(code1) || !/^\d{4}$/.test(code2)) {
      await afficherAlerte("Saisissez les deux codes à 4 chiffres.",{profil:"information",boutonOkLabel:"Fermer"});
      return;
    }

    definirChargementBoutonLogo(true);

    try {
      const estCheckout = modeSaisie === "checkout";
      let appareilCheckout = null;
      let erreurExtinctionBracelet = null;

      if (estCheckout && bluetoothActif) {
        try {
          appareilCheckout = await selectionnerBraceletBluetooth(
            bluetoothActif
          );
        } catch (errorBluetooth) {
          erreurExtinctionBracelet = errorBluetooth;
        }
      }

      const geolocalisation = await obtenirGeolocalisation();
      const resultat = await appelerApi(estCheckout ? "/checkout" : "/checkin", {
        method: "POST",
        body: {
          code1,
          code2,
          geolocalisation
        }
      });

      if (estCheckout) {
        if (resultat.success !== true || resultat.checkout !== true) {
          throw creerErreurApi(resultat, "Votre clé n'est pas reconnue");
        }

        cleActive = false;
        document.body.classList.remove("is-cle-overstay");
        arreterTransitionPresence();
        if (timeoutExpirationVerrouillage) {
          window.clearTimeout(timeoutExpirationVerrouillage);
          timeoutExpirationVerrouillage = null;
        }
        

        if (resultat.braceletOff) {
          try {
            if (!appareilCheckout) {
              throw erreurExtinctionBracelet ||
                new Error("Le bracelet Bluetooth n'a pas pu être sélectionné.");
            }

            await envoyerCommandeBluetooth(
              appareilCheckout,
              resultat.braceletOff.bluetooth || bluetoothActif,
              resultat.braceletOff.command
            );
          } catch (errorBluetooth) {
            console.error(
              "Erreur extinction Bluetooth au checkout :",
              errorBluetooth
            );

            await afficherAlerte(
              "Votre checkout est enregistré. Le bracelet n'a pas pu être éteint automatiquement.",
              { fermetureParOkUniquement: true, profil: "information" }
            );
            redirigerAccueil();
            return;
          }
        }

        await afficherAlerte("Votre checkout est enregistré.", {
          fermetureParOkUniquement: true,
          profil: "information"
        });
        redirigerAccueil();
        return;
      }

      if (resultat.success !== true || resultat.checkin !== true) {
        throw creerErreurApi(resultat, "Votre clé n'est pas reconnue");
      }

      await afficherAlerte("Votre clé est validée.", {
        fermetureParOkUniquement: true,
        profil: "information"
      });

      afficherEcranActif(
        resultat.overstayAt || "",
        resultat.presenceState || "active",
        resultat.lockExpiresAt || ""
      );
    } catch (error) {
      if (error?.sessionRemplaceeTraitee === true) return;

      console.error("Erreur validation clé :", error);

      if (error.reason === "key_unrecognized") {
        await afficherAlerte("Les codes saisis ne correspondent pas. Vérifiez-les puis recommencez.", {
          profil:"information",boutonOkLabel: "Recommencer"
        });
        return;
      }

      await notifierCle(error,"Impossible de valider votre clé.");
    } finally {
      definirChargementBoutonLogo(false);
    }
  }

  // Le CODA est vérifié côté Worker avant toute ouverture du checkout.
  async function confirmerOuvertureCheckout() {
    if (checkoutCodaEnCours) return null;
    checkoutCodaEnCours = true;
    try {
      for (;;) {
        const coda = await ouvrirDialogueChamp({
          titre: "CHECKOUT", description: "Saisissez votre CODA pour ouvrir le checkout.",
          longueur: 4, label: "CODA", secret: true, annulable: true,
          boutonValider: "Valider"
        });
        if (coda === null) return null;
        try {
          const resultat = await appelerApi("/checkout/open", {method:"POST",body:{coda}});
          if (resultat?.success !== true) throw creerErreurApi(resultat,"Impossible d’ouvrir le checkout.");
          return resultat;
        } catch (error) {
          if (error?.reason === "key_in_use" || error?.sessionRemplaceeTraitee) return null;
          await notifierCle(error,"Impossible d’ouvrir le checkout.");
          if (error?.reason !== "coda_incorrect") return null;
        }
      }
    } finally {
      checkoutCodaEnCours = false;
    }
  }

  async function gererCheckout() {
    if (!cleActive || checkoutCodaEnCours) return;

    definirBoutonEnCours(boutonCheckout, true);

    try {
      const statut = await appelerApi("/status", { method: "GET" });
      bluetoothActif = statut?.bluetooth || bluetoothActif;
      const visiteToujoursActive =
        statut?.success === true &&
        (statut.screen === "active" || statut.checkinActive === true);

      if (!visiteToujoursActive) {
        cleActive = false;
        arreterTransitionPresence();

        if (timeoutExpirationVerrouillage) {
          window.clearTimeout(timeoutExpirationVerrouillage);
          timeoutExpirationVerrouillage = null;
        }

        
        await afficherAlerte("Cette visite est déjà terminée.",{profil:"information",boutonOkLabel:"Fermer"});
        window.location.replace(PAGE_ACCUEIL_MEMBRE);
        return;
      }

      if (statut.checkoutAllowed === false) {
        await afficherAlerte(
          statut.checkoutMessage ||
          "Votre parrain doit d’abord effectuer son checkout.",{profil:"information",boutonOkLabel:"Fermer"}
        );
        return;
      }

      const confirmation = await confirmerOuvertureCheckout();
      if (!confirmation) return;
      if (confirmation.screen) { afficherControleAcces(confirmation); return; }
      reinitialiserCodes();
      modeSaisie = "checkout";
      ecranActif.hidden = true;
      ecranCheckin.hidden = false;
      document.body.classList.remove("is-cle-active", "is-cle-overstay");
      document.body.classList.add("is-cle-checkout");
      
      window.LCDP_ParcoursMaCle?.indiquerEtape(5);
    } catch (error) {
      if (error?.sessionRemplaceeTraitee === true) return;

      console.error("Erreur vérification checkout :", error);
      await notifierCle(error,"Impossible de vérifier l’état de votre visite.");
    } finally {
      definirBoutonEnCours(boutonCheckout, false);
    }
  }

  function gererAnnulationSaisie() {
    if (modeSaisie !== "checkout") {
      redirigerAccueil();
      return;
    }

    modeSaisie = "checkin";
    reinitialiserCodes();
    ecranCheckin.hidden = true;
    ecranActif.hidden = false;
    document.body.classList.remove("is-cle-checkout");
    document.body.classList.add("is-cle-active");
    actualiserEtatPresence(false);
    
    window.LCDP_ParcoursMaCle?.indiquerEtape(4);
  }

  async function preparerConfirmation(action) {
    const resultat = await appelerApi("/action-code", {
      method: "POST",
      body: { action }
    });

    if (
      resultat.success !== true ||
      !/^\d{2}$/.test(String(resultat.code || "")) ||
      !resultat.token
    ) {
      throw creerErreurApi(resultat, "Impossible de préparer la confirmation.");
    }

    return {
      code: String(resultat.code),
      token: String(resultat.token),
      locationRequired: resultat.locationRequired === true,
      bracelet: resultat.bracelet || null,
      bluetooth: resultat.bluetooth || null
    };
  }

  async function demanderCodeConfirmation(titre, codeAffiche) {
    return ouvrirDialogueChamp({
      titre,
      label: "Saisissez le code affiché",
      longueur: 2,
      boutonValider: "Confirmer",
      codeAffiche
    });
  }

  function masquerAttenteInitiale() {
    if (!attenteInitiale) return;
    attenteInitiale.hidden = true;
  }

  function afficherWorkflowCle() {
    if (!workflowCle) return;
    workflowCle.hidden = false;
  }

  function afficherEcranCheckin() {
    modeSaisie = "checkin";
    cleActive = false;
    reinitialiserCodes();
    ecranCheckin.hidden = false;
    ecranActif.hidden = true;
    document.body.classList.remove("is-cle-active", "is-cle-checkout", "is-cle-overstay");
    arreterTransitionPresence();
    
    afficherWorkflowCle();
    window.LCDP_ParcoursMaCle?.indiquerEtape(3);
  }

  function afficherEcranActif(overstayAt, presenceState, lockExpiresAt) {
    modeSaisie = "checkin";
    cleActive = true;
    ecranCheckin.hidden = true;
    ecranActif.hidden = false;
    document.body.classList.add("is-cle-active");
    document.body.classList.remove("is-cle-checkout");
    definirEtatPresence(overstayAt, presenceState);
    // Aucun délai de sortie du verrou n’est défini à ce stade.
    
    afficherWorkflowCle();
    window.LCDP_ParcoursMaCle?.indiquerEtape(4);
    if (controleAccesEtat?.screen !== "active") controleAccesEtat = {screen:"active",role:"abonne"};
    actualiserSuiviVideo(controleAccesEtat);
  }

  function definirEtatPresence(overstayAt, presenceState) {
    const date = new Date(overstayAt || 0);
    depassementPresenceA = Number.isNaN(date.getTime()) ? 0 : date.getTime();

    arreterTransitionPresence(false);
    actualiserEtatPresence(presenceState === "overstay");

    if (depassementPresenceA > Date.now()) {
      timeoutEtatPresence = window.setTimeout(() => {
        actualiserEtatPresence(false);
      }, depassementPresenceA - Date.now() + 50);
    }
  }

  function actualiserEtatPresence(forcerDepassement) {
    const depassee =
      forcerDepassement === true ||
      (depassementPresenceA > 0 && Date.now() >= depassementPresenceA);

    document.body.classList.toggle("is-cle-overstay", cleActive && depassee);
  }

  function arreterTransitionPresence(reinitialiser = true) {
    if (timeoutEtatPresence) {
      window.clearTimeout(timeoutEtatPresence);
      timeoutEtatPresence = null;
    }

    if (reinitialiser) {
      depassementPresenceA = 0;
    }
  }


  function reinitialiserCodes() {
    code1 = "";
    code2 = "";
    afficherValeurCode(valeurCode1, "");
    afficherValeurCode(valeurCode2, "");
  }

  function gererFermeturePage(event) {
    if (!exclusiviteCle) return;
    event.preventDefault();
    event.returnValue = "";
  }

  function definirChargementBoutonLogo(enCours) {
    if (!boutonValider) return;
    boutonValider.disabled = enCours;
    boutonValider.classList.toggle("lcdp-action-attente", enCours);
    if (enCours) boutonValider.setAttribute("aria-busy","true");
    else boutonValider.removeAttribute("aria-busy");
  }

  function definirBoutonEnCours(bouton, enCours) {
    if (!bouton) return;
    bouton.dataset.lcdpEnCours = enCours ? "true" : "false";
    bouton.disabled = enCours;
  }

  async function ouvrirDialogueChamp(options) {
    const slot = document.getElementById("lcdp-lightbox-slot");
    if (!slot) return null;

    slot.innerHTML = "";
    const fragment = await chargerFragmentObjet("/HTMLBASE/04-dialogue-champ.html");
    slot.appendChild(fragment);

    const dialogue = slot.querySelector("[data-lcdp-box-dialogue-champ]");
    const titre = slot.querySelector("[data-lcdp-dialogue-champ-title]");
    const formulaire = slot.querySelector("[data-lcdp-dialogue-champ-form]");
    const contenu = slot.querySelector("[data-lcdp-dialogue-champ-content]");
    const erreur = slot.querySelector("[data-lcdp-dialogue-champ-error]");
    const boutonFermer = slot.querySelector("[data-lcdp-dialogue-champ-close]");
    const boutonAnnuler = slot.querySelector("[data-lcdp-dialogue-champ-cancel]");
    const boutonSoumettre = slot.querySelector("[data-lcdp-dialogue-champ-submit]");

    if (
      !dialogue ||
      !titre ||
      !formulaire ||
      !contenu ||
      !erreur ||
      !boutonFermer ||
      !boutonAnnuler ||
      !boutonSoumettre
    ) {
      slot.innerHTML = "";
      throw new Error("Structure du dialogue de saisie incomplète.");
    }

    titre.textContent = options.titre || "Saisie";
    boutonSoumettre.textContent = options.boutonValider || "Valider";
    contenu.innerHTML = "";
    const saisieQuatreCases = options.secret === true;
    boutonAnnuler.hidden = saisieQuatreCases && options.annulable !== true;
    boutonFermer.hidden = saisieQuatreCases && options.annulable !== true;
    if (options.description) {
      const description=document.createElement("p");
      description.className="lcdp-cle-dialogue-description";
      description.textContent=options.description;
      contenu.appendChild(description);
    }

    if (options.mention) {
      const mention=document.createElement("p");
      mention.className="lcdp-cle-dialogue-note";
      mention.textContent=options.mention;
      contenu.appendChild(mention);
    }
    if (options.codeAffiche) {
      const note = document.createElement("p");
      note.className = "lcdp-cle-dialogue-note";
      note.textContent = "Code de confirmation";

      const code = document.createElement("p");
      code.className = "lcdp-cle-confirm-code";
      code.textContent = String(options.codeAffiche);

      contenu.appendChild(note);
      contenu.appendChild(code);
    }

    const champ = document.createElement("label");
    champ.className = "lcdp-box-dialogue-champ__field";

    const libelle = document.createElement("span");
    libelle.className = "lcdp-box-dialogue-champ__label";
    libelle.textContent = options.label || "Code";

    const input = document.createElement("input");
    input.className = "lcdp-box-dialogue-champ__input";
    input.type = options.secret ? "password" : "text";
    input.inputMode = "numeric";
    input.autocomplete = "one-time-code";
    input.maxLength = Number(options.longueur || 4);
    input.pattern = "[0-9]*";
    input.value = String(options.valeur || "");
    input.setAttribute("aria-label", libelle.textContent);

    input.addEventListener("input", () => {
      input.value = input.value.replace(/\D/g, "").slice(0, input.maxLength);
      erreur.hidden = true;
      erreur.textContent = "";
    });

    const casesCode = [];
    if (saisieQuatreCases) {
      const groupe=document.createElement("div");
      groupe.className="lcdp-box-champ-formulaire__code-cases";
      groupe.setAttribute("role","group");
      groupe.setAttribute("aria-label","Saisie du code à quatre chiffres");
      for(let i=0;i<4;i++) {
        const caseCode=document.createElement("input");
        caseCode.type="password";caseCode.inputMode="numeric";caseCode.maxLength=1;
        caseCode.autocomplete="off";caseCode.pattern="[0-9]";
        caseCode.setAttribute("aria-label","Chiffre "+String(i+1)+" sur 4");
        caseCode.addEventListener("input",()=>{
          caseCode.value=caseCode.value.replace(/\D/g,"").slice(-1);
          erreur.hidden=true;erreur.textContent="";
          if(caseCode.value && i<3) casesCode[i+1].focus();
        });
        caseCode.addEventListener("keydown",event=>{
          if(event.key==="Backspace" && !caseCode.value && i>0) casesCode[i-1].focus();
          if(event.key==="ArrowLeft" && i>0) casesCode[i-1].focus();
          if(event.key==="ArrowRight" && i<3) casesCode[i+1].focus();
        });
        caseCode.addEventListener("paste",event=>{
          const texte=event.clipboardData?.getData("text") || "";
          const chiffres=texte.replace(/\D/g,"").slice(0,4-i);
          if(!chiffres) return;
          event.preventDefault();
          Array.from(chiffres).forEach((chiffre,j)=>{casesCode[i+j].value=chiffre;});
          erreur.hidden=true;erreur.textContent="";
          casesCode[Math.min(3,i+chiffres.length)].focus();
        });
        casesCode.push(caseCode);groupe.appendChild(caseCode);
      }
      contenu.appendChild(groupe);
    } else {
      champ.appendChild(libelle);
      champ.appendChild(input);
      contenu.appendChild(champ);
    }

    return new Promise((resolve) => {
      let resolu = false;

      function fermer(valeur) {
        if (resolu) return;
        resolu = true;
        document.removeEventListener("keydown",clavierSaisie);
        slot.innerHTML = "";
        resolve(valeur);
      }

      let notificationEnCours=false;
      formulaire.addEventListener("submit", async (event) => {
        event.preventDefault();if(notificationEnCours||resolu)return;
        const valeur = saisieQuatreCases ? casesCode.map(c=>c.value).join("") : input.value.replace(/\D/g, "");

        if (valeur.length !== input.maxLength) {
          notificationEnCours=true;const inert=dialogue.inert;dialogue.inert=true;
          try{await afficherAlerte("Saisissez exactement "+String(input.maxLength)+" chiffres.",{profil:"information",superposition:true,boutonOkLabel:"Fermer"});}
          catch{erreur.textContent="Saisissez exactement "+String(input.maxLength)+" chiffres.";erreur.hidden=false;}
          finally{dialogue.inert=inert;notificationEnCours=false;if(!resolu)(casesCode.find(c=>!c.value)||input).focus();}
          return;
        }

        fermer(valeur);
      });

      boutonFermer.addEventListener("click", () => fermer(null));
      boutonAnnuler.addEventListener("click", () => fermer(null));
      dialogue.addEventListener("click", (event) => {
        if (event.target === dialogue) fermer(null);
      });

      const clavierSaisie=event=>{
        if(event.key==="Escape"&&!notificationEnCours){event.preventDefault();fermer(null);}
      };
      document.addEventListener("keydown",clavierSaisie);

      window.setTimeout(() => {
        const premierChamp=casesCode[0] || input;
        premierChamp.focus();
        premierChamp.select();
      }, 0);
    });
  }

  async function afficherAlerte(message, options = {}) {
    const parent = document.getElementById("lcdp-lightbox-slot");
    if (!parent) return false;
    const slot=options.superposition?document.createElement("div"):parent;
    if(options.superposition)parent.append(slot);
    const vider=()=>{if(options.superposition)slot.remove();else slot.replaceChildren();};
    slot.innerHTML = "";
    if (options.profil === "information") {
      const fragment = await chargerFragmentObjet("/HTMLBASE/02-dialogue-reference-information.html");
      slot.appendChild(fragment);
      const dialogue = slot.querySelector('[data-lcdp-dialogue-reference="information"]');
      const titre = slot.querySelector("[data-lcdp-dialogue-titre]");
      const texte = slot.querySelector("[data-lcdp-dialogue-message]");
      const bouton = slot.querySelector('[data-lcdp-dialogue-action="compris"]');
      if (!dialogue || !titre || !texte || !bouton) {
        vider();
        throw new Error("Structure INFORMATION incomplète.");
      }
      if(options.superposition)dialogue.classList.add("lcdp-boite-dialogue--superposee");
      titre.textContent = options.titre || "Information";
      texte.textContent = normaliserPonctuation(message);
      bouton.textContent = options.boutonOkLabel || "OK";
      return new Promise(resolve => {
        let resolu = false;
        bouton.addEventListener("click", () => {
          if (resolu) return;
          resolu = true;
          vider();
          resolve(true);
        }, { once: true });
        titre.tabIndex=-1;titre.focus({preventScroll:true});
      });
    }
    const fragment = await chargerFragmentObjet("/HTMLBASE/02-dialogue-reference-erreur.html");
    slot.appendChild(fragment);

    const dialogue = slot.querySelector('[data-lcdp-dialogue-reference="erreur"]');
    const titre = slot.querySelector("[data-lcdp-dialogue-titre]");
    const texte = slot.querySelector("[data-lcdp-dialogue-message]");
    const boutonOk = slot.querySelector('[data-lcdp-dialogue-action="fermer"]');

    if (!dialogue || !titre || !texte || !boutonOk) {
      vider();
      throw new Error("Structure ERREUR incomplète.");
    }

    const focusInitial = document.activeElement;
    titre.textContent = options.titre || "Erreur";
    texte.textContent = normaliserPonctuation(message);
    boutonOk.textContent = options.boutonOkLabel || "OK";

    // Pour les appels sans profil explicite, la fermeture conserve son booléen.
    // Si un futur appel impose l'acquittement, Échap et le fond ne valident pas.
    const fermetureParOkUniquement = options.fermetureParOkUniquement === true;

    return new Promise(resolve => {
      let resolu = false;
      const fermer = valeur => {
        if (resolu) return;
        resolu = true;
        document.removeEventListener("keydown", clavier);
        vider();
        if (focusInitial?.isConnected && typeof focusInitial.focus === "function") {
          focusInitial.focus();
        }
        resolve(valeur);
      };
      const clavier = event => {
        if (!fermetureParOkUniquement && event.key === "Escape") {
          event.preventDefault();
          fermer(false);
        }
      };
      boutonOk.addEventListener("click", () => fermer(true), { once: true });
      dialogue.addEventListener("click", event => {
        if (!fermetureParOkUniquement && event.target === dialogue) fermer(false);
      });
      document.addEventListener("keydown", clavier);
      dialogue.tabIndex=-1;dialogue.focus({preventScroll:true});
    });
  }

  async function selectionnerBraceletBluetooth(configuration) {
    if (!navigator.bluetooth) {
      throw new Error(
        "L'allumage Bluetooth du bracelet n'est pas disponible sur ce navigateur."
      );
    }

    const nom = String(configuration?.name || "").trim();
    const serviceUuid = String(configuration?.serviceUuid || "").trim();

    if (!nom || !serviceUuid) {
      throw new Error("La configuration Bluetooth du bracelet est incomplète.");
    }

    return navigator.bluetooth.requestDevice({
      filters: [{ name: nom }],
      optionalServices: [serviceUuid]
    });
  }

  async function envoyerCommandeBluetooth(
    appareil,
    configuration,
    commande
  ) {
    if (!appareil) {
      throw new Error("Aucun bracelet Bluetooth n'a été sélectionné.");
    }

    const serviceUuid = String(configuration?.serviceUuid || "").trim();
    const commandUuid = String(
      configuration?.commandCharacteristicUuid || ""
    ).trim();
    const ackUuid = String(
      configuration?.ackCharacteristicUuid || ""
    ).trim();
    const commandeTexte = String(commande || "").trim();

    if (
      !serviceUuid ||
      !commandUuid ||
      !ackUuid ||
      !commandeTexte
    ) {
      throw new Error("La commande Bluetooth du bracelet est incomplète.");
    }

    const serveur = appareil.gatt?.connected
      ? appareil.gatt
      : await appareil.gatt?.connect();

    if (!serveur) {
      throw new Error("Impossible de se connecter au bracelet Bluetooth.");
    }

    try {
      const service = await serveur.getPrimaryService(serviceUuid);
      const caracteristiqueCommande =
        await service.getCharacteristic(commandUuid);
      const caracteristiqueAck =
        await service.getCharacteristic(ackUuid);

      await caracteristiqueAck.startNotifications();

      let annulerAttenteAck = () => {};

      const ackPromise = new Promise((resolve, reject) => {
        let termine = false;

        const nettoyer = () => {
          if (termine) return;
          termine = true;
          window.clearTimeout(timeout);
          caracteristiqueAck.removeEventListener(
            "characteristicvaluechanged",
            gererAck
          );
        };

        const timeout = window.setTimeout(() => {
          if (termine) return;
          nettoyer();
          reject(
            new Error("Le bracelet n'a pas confirmé la commande Bluetooth.")
          );
        }, 10000);

        function gererAck(event) {
          if (termine) return;

          const vue = event?.target?.value;

          if (!vue) return;

          const octets = new Uint8Array(
            vue.buffer,
            vue.byteOffset,
            vue.byteLength
          );
          const valeur = new TextDecoder().decode(octets).trim();

          if (!valeur) return;

          nettoyer();
          resolve(valeur);
        }

        annulerAttenteAck = nettoyer;

        caracteristiqueAck.addEventListener(
          "characteristicvaluechanged",
          gererAck
        );
      });

      const donnees = new TextEncoder().encode(commandeTexte);

      try {
        if (
          typeof caracteristiqueCommande.writeValueWithResponse ===
          "function"
        ) {
          await caracteristiqueCommande.writeValueWithResponse(donnees);
        } else {
          await caracteristiqueCommande.writeValue(donnees);
        }
      } catch (error) {
        annulerAttenteAck();
        throw error;
      }

      return await ackPromise;
    } finally {
      if (appareil.gatt?.connected) {
        appareil.gatt.disconnect();
      }
    }
  }

  function obtenirGeolocalisation() {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(Object.assign(new Error("La géolocalisation n’est pas disponible sur ce téléphone. Utilisez un appareil compatible."),{profil:"information"}));
        return;
      }

      navigator.geolocation.getCurrentPosition(
        (position) => {
          resolve({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracy: position.coords.accuracy,
            capturedAt: new Date(position.timestamp || Date.now()).toISOString()
          });
        },
        (erreur) => {
          reject(Object.assign(new Error(erreur.code===1?"Autorisez la géolocalisation dans les réglages de votre téléphone pour poursuivre.":"La position n’est pas disponible. Vérifiez la localisation de votre téléphone puis réessayez."),{geolocationCode:erreur.code}));
        },
        {
          enableHighAccuracy: true,
          timeout: 15000,
          maximumAge: 0
        }
      );
    });
  }

  async function appelerApi(chemin, options = {}) {
    const configuration = {
      method: options.method || "GET",
      credentials: "include",
      cache: "no-store",
      headers: {
        "Accept": "application/json"
      }
    };

    if (options.body !== undefined) {
      configuration.headers["Content-Type"] = "application/json";
      configuration.body = JSON.stringify(options.body);
    }

    // Échec fermé côté droits, mais délai borné pour éviter l'écran de chargement perpétuel.
    const controleur = new AbortController();
    configuration.signal = controleur.signal;
    const delai = window.setTimeout(() => controleur.abort(), 12000);
    let reponse, resultat;
    try {
      reponse = await fetch(ENDPOINT_LA_CLE_DU_PARC + chemin, configuration);
      resultat = await reponse.json().catch(() => null);
    } catch (erreur) {
      if (erreur?.name === "AbortError") {
        throw Object.assign(new Error("Le contrôle d’accès ne répond pas. Réessayez."),{reseauMaCle:true});
      }
      throw Object.assign(new Error("Connexion au service Ma clé indisponible."),{reseauMaCle:true,cause:erreur});
    } finally {
      window.clearTimeout(delai);
    }

    if (resultat?.reason === "key_in_use") {
      window.LCDP_afficherCompteUtilise?.();
      throw creerErreurApi(resultat,"Compte utilisé sur un autre appareil.",423);
    }
    if (reponse.status === 401) {
      if (
        String(resultat?.reason || "") === "session_replaced" &&
        typeof window.LCDP_gererSessionRemplacee === "function"
      ) {
        await window.LCDP_gererSessionRemplacee();
        const erreur = new Error(
          resultat?.message ||
          "Ce compte vient d'être connecté sur un autre appareil. Votre session a été fermée."
        );
        erreur.reason = "session_replaced";
        erreur.sessionRemplaceeTraitee = true;
        throw erreur;
      }

      redirigerConnexion();
      throw Object.assign(new Error("Votre session membre n'est plus active."),{status:401,reason:"session_inactive"});
    }

    if (!reponse.ok || !resultat) {
      throw creerErreurApi(resultat, "Erreur technique. Merci de réessayer.", reponse.ok ? 503 : reponse.status);
    }

    return resultat;
  }

  function profilAccesCle(error){
    if(Number(error?.status)>=500)return "erreur";
    if(error?.geolocationCode===1||error?.geolocationCode===2||error?.geolocationCode===3||error?.profil==="information")return "information";
    if(["NotAllowedError","PermissionDeniedError","NotFoundError","OverconstrainedError","SecurityError"].includes(error?.name))return "information";
    return ["no_reservation","no_invitation","no_current_access","key_inactive","too_early","too_late","subscription_unpaid","sponsor_not_checked_in","sponsor_checkout_required","invalid_codes","key_unrecognized","geolocation_required","access_control_required","access_neutralise","reservation_already_checked_in","checkin_required","confirmation_required","confirmation_mismatch","mobile_required","owner_unregistered","browser_not_owner","opening_required","access_required","access_code_removed","coda_format","coda_incorrect","checkout_coda_required","codr_format","codr_incorrect","codr_disabled","codr_attempts_exhausted","codr_required","box_failed","invalid_majority","invalid_guest_list"].includes(String(error?.reason||""))?"information":"erreur";
  }
  async function notifierCle(error,message,options={}){
    return afficherAlerte(error?.message||message,{...options,profil:profilAccesCle(error),boutonOkLabel:options.boutonOkLabel||"Fermer"});
  }
  function creerErreurApi(resultat, messageDefaut, status = 0) {
    const erreur = new Error(
      String(resultat?.message || resultat?.error || messageDefaut || "Erreur technique.")
    );
    erreur.reason = String(resultat?.reason || "");
    erreur.status = Number(status || resultat?.status || 0);
    erreur.resultat = resultat;
    return erreur;
  }

  function messageErreurAccesCle(resultat) {
    const raison = String(resultat?.reason || "").trim().toLowerCase();

    if (raison === "no_reservation" || raison === "no_invitation") {
      return "Vous n'avez pas de réservation en cours.";
    }

    if (raison === "key_inactive" || raison === "too_early" || raison === "too_late") {
      return "Votre clé n'est pas active actuellement.";
    }

    if (raison === "subscription_unpaid") {
      return "Votre abonnement n'est pas payé.";
    }

    if (raison === "sponsor_not_checked_in") {
      return "Votre clé n'est pas activée par votre parrain.";
    }

    return String(resultat?.message || resultat?.error || "Impossible d'ouvrir Ma clé.");
  }


  async function initialiserGabaritMembre() {
    try {
      await initialiserBandeauMembre();
      await initialiserFooter();
    } catch (error) {
      console.error("Erreur gabarit membre Ma clé :", error);
    }
  }

  async function initialiserBandeauMembre() {
    const slot = document.getElementById("lcdp-bandeau-slot");

    if (!slot) return;

    slot.innerHTML = "";

    const bandeau = await chargerFragmentMembre("/ESPACE-MEMBRE/box-bandeau-nav-membre.html");
    slot.appendChild(bandeau);
    appliquerRoutesSite(slot);

    await chargerScriptMembreUneFois("/ESPACE-MEMBRE/box-menu-burger-membre.js");

    if (typeof window.LCDP_initialiserMenuBurgerMembre === "function") {
      await window.LCDP_initialiserMenuBurgerMembre({});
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

  async function chargerFragmentObjet(chemin) {
    const reponse = await fetch(construireUrlObjet(chemin), {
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

  function construireEndpointApi(cleModerne, cleLegacy, cleCourte, sousDomaineWorker) {
    const depuisConfig =
      (cleModerne ? CONFIG_PAGE?.[cleModerne] : "") ||
      (cleLegacy ? CONFIG_PAGE?.[cleLegacy] : "") ||
      (cleCourte ? CONFIG_PAGE?.[cleCourte] : "") ||
      "";

    if (depuisConfig) return String(depuisConfig).replace(/\/+$/, "");

    if (typeof CONFIG_PAGE.apiUrl === "function") {
      return CONFIG_PAGE.apiUrl(sousDomaineWorker).replace(/\/+$/, "");
    }

    return "";
  }

  function construireUrlMembre(chemin) {
    if (typeof window.LCDP_urlMembre === "function") {
      return window.LCDP_urlMembre(chemin);
    }

    return buildUrl(
      CONFIG_PAGE.membreBaseUrl || CONFIG_PAGE.MEMBRE_BASE || CONFIG_PAGE.siteBase || "",
      chemin
    );
  }

  function construireUrlPublic(chemin) {
    if (typeof window.LCDP_urlPublic === "function") {
      return window.LCDP_urlPublic(chemin);
    }

    return buildUrl(
      CONFIG_PAGE.publicBaseUrl || CONFIG_PAGE.PUBLIC_BASE || "",
      chemin
    );
  }

  function construireUrlObjet(chemin) {
    if (typeof window.LCDP_urlObjet === "function") {
      return window.LCDP_urlObjet(chemin);
    }

    const base =
      CONFIG_PAGE.objetBaseUrl ||
      CONFIG_PAGE.OBJET_BASE ||
      buildUrl(CONFIG_PAGE.publicBaseUrl || CONFIG_PAGE.PUBLIC_BASE || "", "/OBJET");

    return buildUrl(base, chemin);
  }

  function buildUrl(base, path) {
    return String(base || "").replace(/\/+$/, "") + "/" + String(path || "").replace(/^\/+/, "");
  }

  function normaliserPonctuation(message) {
    const texte = String(message || "").trim();
    if (!texte || /[.!?…]$/.test(texte)) return texte;
    return texte + ".";
  }

  async function chargerControleAcces() {
    if (controleAccesRequete) return controleAccesRequete;
    controleAccesRequete = (async () => {
      const etat=await appelerApi("/control-access",{method:"GET"});
      if(etat.screen==="active" && etat.role==="abonne") {
        const statut=await appelerApi("/status",{method:"GET"});
        controleAccesEtat=etat;
        document.querySelector("[data-lcdp-control-access]").hidden=true;
        bluetoothActif=statut.bluetooth || null;
        afficherEcranActif(statut.overstayAt || "",statut.presenceState || "active",null);
        window.LCDP_ParcoursMaCle?.synchroniser(etat);
      } else afficherControleAcces(etat);
    })();
    try {
      return await controleAccesRequete;
    } finally {
      controleAccesRequete = null;
    }
  }
  async function ouvrirAppelInvites() {
    if (appelInvitesCharge || (!cleActive &&
        !["presence","access_confirmed"].includes(controleAccesEtat?.screen))) return;
    if (controleAccesEtat?.role === "invite") return;
    appelInvitesCharge = true;
    if (boutonInvites) boutonInvites.disabled = true;
    try {
      // Le Worker valide le détenteur, le parc, la réservation et son check-in.
      const liste = await appelerApi("/guests/call", {method:"GET"});
      if (liste?.success !== true || !Array.isArray(liste.guests)) {
        throw creerErreurApi(liste,"Liste des invités indisponible.");
      }
      const root = document.querySelector("[data-lcdp-control-access]");
      contexteAvantAppel = {
        etat: controleAccesEtat,
        controleCache: root?.hidden === true,
        workflowCache: workflowCle?.hidden === true
      };
      afficherControleAcces({success:true,screen:"guest_list",role:"abonne",
        action:"checkin",guests:liste.guests,validated:liste.validated,
        majorityDeclarationSupported:liste.majorityDeclarationSupported===true});
    } catch (error) {
      await notifierCle(error,"Impossible de consulter les invités.");
    } finally {
      appelInvitesCharge = false;
      if (boutonInvites) boutonInvites.disabled = false;
    }
  }

  function retourAppelInvites() {
    const precedent = contexteAvantAppel;
    contexteAvantAppel = null;
    if (!precedent) return;
    window.clearInterval(suiviVideoTimer);
    suiviVideoTimer = null;
    controleAccesEtat = precedent.etat;
    if (precedent.controleCache && !precedent.workflowCache) {
      document.querySelector("[data-lcdp-control-access]").hidden = true;
      workflowCle.hidden = false;
      window.LCDP_ParcoursMaCle?.indiquerEtape(4);
    } else if (precedent.etat) {
      afficherControleAcces(precedent.etat);
    }
  }

  async function traiterOptinGeolocalisationTransfert(optin) {
    if (!optin.transferId || !optin.texte || !optin.version) throw Error("Le renouvellement de géolocalisation est indisponible.");
    const permission = typeof navigator.permissions?.query === "function"
      ? await Promise.resolve().then(() => navigator.permissions.query({name:"geolocation"})).catch(() => null)
      : null;
    const slot = document.getElementById("lcdp-lightbox-slot");
    if (!slot) throw Error("Dialogue de géolocalisation indisponible.");
    const focusInitial = document.activeElement;
    slot.replaceChildren(await chargerFragmentObjet("/HTMLBASE/02-dialogue-question-choix.html"));
    const dialogue = slot.querySelector('[data-lcdp-dialogue-reference="choix"]');
    const titre = slot.querySelector("[data-lcdp-dialogue-titre]");
    const texte = slot.querySelector("[data-lcdp-dialogue-message]");
    const annuler = slot.querySelector('[data-lcdp-dialogue-action="annuler"]');
    const confirmer = slot.querySelector('[data-lcdp-dialogue-action="confirmer"]');
    if (!dialogue || !titre || !texte || !annuler || !confirmer) {
      slot.replaceChildren(); throw Error("Dialogue de géolocalisation incomplet.");
    }
    titre.textContent = "Autorisation de géolocalisation";
    // Le texte et sa version viennent du serveur : la preuve correspond au texte présenté.
    texte.textContent = "Votre navigateur propriétaire est désormais celui que vous utilisez. " + optin.texte;
    annuler.textContent = "Pas maintenant";
    confirmer.textContent = "Autoriser la géolocalisation";
    function demanderPermission() {
      if (!window.isSecureContext || !navigator.geolocation) return Promise.resolve("indisponible");
      if (permission?.state === "granted") return Promise.resolve("deja_accordee");
      if (permission?.state === "denied") return Promise.resolve("deja_refusee");
      return new Promise(resolve => {
        try {
          navigator.geolocation.getCurrentPosition(
            () => resolve("accordee"),
            erreur => resolve(erreur.code === 1 ? "refusee" : "indisponible"),
            {enableHighAccuracy:false,timeout:15000,maximumAge:0}
          );
        } catch { resolve("indisponible"); }
      });
    }
    const choix = await new Promise(resolve => {
      let termine = false;
      function fermer(valeur) {
        if (termine) return;
        termine = true;
        document.removeEventListener("keydown", clavier);
        slot.replaceChildren();
        if (focusInitial?.isConnected) focusInitial.focus();
        resolve(valeur);
      }
      function clavier(event) {
        if (event.key === "Escape") {event.preventDefault();fermer({consentement:false});}
        if (event.key === "Tab") {
          event.preventDefault();
          (document.activeElement === annuler ? confirmer : annuler).focus();
        }
      }
      annuler.addEventListener("click", () => fermer({consentement:false}), {once:true});
      // La permission native démarre directement sur le clic, sans attendre le réseau.
      confirmer.addEventListener("click", () => fermer({consentement:true,permission:demanderPermission()}), {once:true});
      dialogue.addEventListener("click", event => {if(event.target===dialogue) fermer({consentement:false});});
      document.addEventListener("keydown", clavier);
      dialogue.tabIndex=-1;dialogue.focus({preventScroll:true});
    });
    async function enregistrer(body) {
      // Même identifiant de transfert au réessai : le SQL ne crée pas de doublon.
      let dernier;
      for(let i=0;i<2;i++){
        try {
          const r=await appelerApi("/geolocation/optin",{method:"POST",body:{transferId:optin.transferId,...body}});
          if(r?.recorded!==true)throw Error("L’enregistrement de l’opt-in n’est pas confirmé.");
          return;
        }catch(e){if(e?.sessionRemplaceeTraitee || e?.reason==="key_in_use")throw e;dernier=e;}
      }
      throw dernier;
    }
    await enregistrer({action:"decision",consentement:choix.consentement});
    if(!choix.consentement)return;
    const resultat=await choix.permission;
    await enregistrer({action:"permission",permission:resultat});
    if(["refusee","deja_refusee"].includes(resultat)){
      await afficherAlerte("Votre opt-in est enregistré. Autorisez la localisation dans les réglages de votre navigateur ou de votre téléphone pour les contrôles d’accès qui la nécessitent.",{profil:"information",titre:"Géolocalisation"});
    }else if(resultat==="indisponible"){
      await afficherAlerte("Votre opt-in est enregistré. La position reste indisponible ; vérifiez les réglages de votre téléphone.",{profil:"information",titre:"Géolocalisation"});
    }
  }

  async function confirmerMajoriteInvite(nom) {
    const slot=document.getElementById("lcdp-lightbox-slot");
    if(!slot)throw new Error("Confirmation indisponible.");
    const focusInitial=document.activeElement;
    const fragment=await chargerFragmentObjet("/HTMLBASE/02-dialogue-question-choix.html");
    slot.replaceChildren(fragment);
    const dialogue=slot.querySelector('[data-lcdp-dialogue-reference="choix"]');
    const titre=slot.querySelector("[data-lcdp-dialogue-titre]");
    const texte=slot.querySelector("[data-lcdp-dialogue-message]");
    const annuler=slot.querySelector('[data-lcdp-dialogue-action="annuler"]');
    const confirmer=slot.querySelector('[data-lcdp-dialogue-action="confirmer"]');
    if(!dialogue || !titre || !texte || !annuler || !confirmer){slot.replaceChildren();throw new Error("Structure de confirmation indisponible.");}
    titre.textContent="Déclaration de majorité";
    texte.textContent="Déclarer cette personne comme majeure ? Vous attestez de sa majorité.";
    annuler.textContent="Non";confirmer.textContent="Oui, confirmer";
    return new Promise(resolve=>{
      let termine=false;
      const fermer=valeur=>{
        if(termine)return;termine=true;
        document.removeEventListener("keydown",clavier);
        slot.replaceChildren();if(focusInitial?.isConnected)focusInitial.focus();resolve(valeur);
      };
      const clavier=event=>{
        if(event.key==="Escape"){event.preventDefault();fermer(false);}
        if(event.key==="Tab"){
          event.preventDefault();
          (document.activeElement===annuler?confirmer:annuler).focus();
        }
      };
      annuler.addEventListener("click",()=>fermer(false),{once:true});
      confirmer.addEventListener("click",()=>fermer(true),{once:true});
      dialogue.addEventListener("click",event=>{if(event.target===dialogue)fermer(false);});
      document.addEventListener("keydown",clavier);dialogue.tabIndex=-1;dialogue.focus({preventScroll:true});
    });
  }

  async function validerAppelInvites(invites,majeurs=[]) {
    if (!contexteAvantAppel) throw Object.assign(new Error("Ouvrez d’abord la liste des invités."),{profil:"information"});
    const r = await appelerApi("/guests/call", {method:"POST",body:{guests:invites,majeurs}});
    if(majeurs.length && r?.majorityDeclarationSupported!==true)throw new Error("La déclaration de majorité n’a pas été confirmée par le service.");
    if (r?.success !== true || r?.validated !== true) {
      throw creerErreurApi(r,"La liste n’a pas pu être validée.");
    }
    afficherControleAcces({success:true,screen:"guest_call_saved",action:"checkin",
      role:"abonne",checkedIn:r.checkedIn,authorizedForOwnCheckin:r.authorizedForOwnCheckin});
  }

  function afficherControleAcces(etat) {
    controleAccesEtat=etat;
    const root=document.querySelector("[data-lcdp-control-access]");
    if(!root || !window.LCDP_ControleAccesUI) throw new Error("Écran du contrôle d’accès indisponible.");
    workflowCle.hidden=true;root.hidden=false;
    actualiserSuiviVideo(etat);
    if(etat.unlocked===true){exclusiviteCle=false;window.clearInterval(controleAccesTimer);}
    // Après libération confirmée par le Worker, afficher la fin du parcours
    // dans le wrapper. Le retour à l’accueil reste volontaire (onClosed).
    window.LCDP_ControleAccesUI.render(root,etat,{
      notifier:(message,profil)=>afficherAlerte(message,{profil,boutonOkLabel:"Fermer",fermetureParOkUniquement:true}),
      profilErreur:profilAccesCle,
      onCamera:()=>lancerCaptureControleAcces(),
      onSequenceContinue:()=>poursuivreSequenceVideo(),
      onCodrOpen:()=>afficherControleAcces({...controleAccesEtat,screen:"codr_entry",message:""}),
      onCodrSubmit:async codr=>{
        const precedent=controleAccesEtat;
        if(precedent?.screen!=="codr_entry")return;
        try{
          const resultat=await appelerApi("/video/codr",{method:"POST",body:{codr}});
          afficherControleAcces(resultat);
        }catch(error){
          if(error?.reason==="key_in_use" || error?.sessionRemplaceeTraitee)return;
          const r=error?.resultat||{};
          const restants=Number.isInteger(r.codrRemaining)?r.codrRemaining:precedent.codrRemaining;
          const bloque=r.reason==="codr_disabled"||r.reason==="codr_attempts_exhausted"||restants===0;
          const profil=profilAccesCle(error);
          afficherControleAcces({...precedent,screen:bloque?"codr_unavailable":"codr_entry",
            codrRemaining:restants,profilMessage:profil,message:error.message||"Le code de récupération n’a pas été confirmé."});
          await notifierCle(error,"Le code de récupération n’a pas été confirmé.");
        }
      },
      onParkAlert:ouvrirAlerteParc,
      onEtatDesLieux:ouvrirEtatDesLieux,
       onCheckout:async()=>{const resultat=await confirmerOuvertureCheckout();if(resultat)afficherControleAcces(resultat);},
      onClosed:()=>{if(!controleAccesEtat?.unlocked)return;exclusiviteCle=false;window.clearInterval(suiviVideoTimer);window.clearInterval(controleAccesTimer);window.location.href=PAGE_ACCUEIL_MEMBRE;},
      onRetry:async()=>{try{afficherControleAcces(await appelerApi("/video/retry",{method:"POST",body:{action:controleAccesEtat?.action || "checkin"}}));}catch(error){afficherControleAcces({screen:"capture_error",message:error.message});}},
      onGuests:()=>{
        if(controleAccesEtat?.action==="checkout") {
          afficherControleAcces({...controleAccesEtat,screen:"guest_list"});
        } else {
          void ouvrirAppelInvites();
        }
      },
      onBack:()=>{
        if(controleAccesEtat?.action==="checkout") afficherControleAcces({...controleAccesEtat,screen:"exit_confirmed"});
        else retourAppelInvites();
      },
      onConfirmed:async()=>{if(controleAccesEtat.simulation){afficherControleAcces({...controleAccesEtat,screen:"confirmation_done"});return;}try{afficherControleAcces(await appelerApi("/presence",{method:"GET"}));}catch(e){if(estPanneReseauMaCle(e))definirReseauMaCle(true);else if(!e.sessionRemplaceeTraitee && e.reason!=="key_in_use" && e.status!==401)afficherControleAcces({screen:"unavailable",message:e.message});}},
      onConfirmGuestMajority:confirmerMajoriteInvite,
      onGuestConfirm:async (guests,majeurs=[])=>{
        if(controleAccesEtat?.action==="checkout") {
          afficherControleAcces(await appelerApi("/guests/confirm",{method:"POST",body:{guests}}));
        } else {
          await validerAppelInvites(guests,majeurs);
        }
      },
      onHome:()=>{
        if(controleAccesEtat?.screen!=="denied") return;
        window.clearInterval(controleAccesTimer);
        // Exception validée : accueil après refus, sans aucune libération du verrou.
        window.location.href=PAGE_ACCUEIL_MEMBRE;
      }
    });
    window.LCDP_ParcoursMaCle?.synchroniser(etat);
    actualiserMessageReseauMaCle();
  }

  let geolocRequete=false,geolocProchainEssai=0;
  async function verifierGeolocIntermediaire(){
    if(geolocRequete || captureControleEnCours || document.visibilityState!=="visible" || Date.now()<geolocProchainEssai
      || !["presence","access_confirmed","guest_list"].includes(controleAccesEtat?.screen) || controleAccesEtat?.simulation)return;
    geolocRequete=true;
    try{
      const statut=await appelerApi("/geolocation/status",{method:"GET"});
      if(!statut.due)return;
      // Une autorisation refusée ne doit pas provoquer de demandes répétées.
      const permission=navigator.permissions?.query?await navigator.permissions.query({name:"geolocation"}).catch(()=>null):null;
      if(permission?.state==="denied"){
        await appelerApi("/geolocation/check",{method:"POST",body:{error:"permission_refusee"}});
        geolocProchainEssai=Date.now()+300000;return;
      }
      let geolocation;
      try{geolocation=await obtenirGeolocalisation();}
      catch(error){
        await appelerApi("/geolocation/check",{method:"POST",body:{error:error.geolocationCode===1?"permission_refusee":"position_indisponible"}});
        geolocProchainEssai=Date.now()+(error.geolocationCode===1?300000:60000);return;
      }
      const resultat=await appelerApi("/geolocation/check",{method:"POST",body:{geolocation}});
      geolocProchainEssai=Date.now()+(resultat.validated?10000:60000);
    }catch(error){
      geolocProchainEssai=Date.now()+60000;
      if(estPanneReseauMaCle(error)){geolocRetardReseau=true;definirReseauMaCle(true);}
    }
    finally{geolocRequete=false;}
  }
  window.setInterval(verifierGeolocIntermediaire,15000);
  document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")verifierGeolocIntermediaire();});
  window.addEventListener("focus",verifierGeolocIntermediaire);
  // Le dernier état confirmé reste affiché : une erreur de transport n'est pas
  // un verdict vidéo ni une sortie du parc. Aucune écriture n'est rejouée.
  let suiviVideoTimer=null,suiviVideoRequete=false;
  function estPanneReseauMaCle(error) {
    return error?.reseauMaCle===true || Number(error?.status)>=500 || Number(error?.status)===429;
  }
  function etatASuivreMaCle(etat) {
    return ["active","processing","presence","access_confirmed","expired","guest_pending","guest_waiting_control","guest_list","camera_ready","capture_error"].includes(etat?.screen)
      && !(etat.screen==="access_confirmed" && !etat.presence);
  }
  function actualiserMessageReseauMaCle() {
    const root=document.querySelector("[data-lcdp-control-access]");
    const cible=repriseInitialeMaCle && !controleAccesEtat ? attenteInitiale
      : root && !root.hidden ? root : cleActive ? ecranActif : null;
    const ancien=document.querySelector("[data-lcdp-cle-reseau]");
    if(!reseauMaCleIndisponible || !cible){
      ancien?.remove();
      return;
    }
    const etat=contexteAvantAppel?.etat || controleAccesEtat;
    const presence=etat?.presence;
    const echeances=[Date.parse(etat?.endAt || etat?.reservation?.endsAt || ""),Number(presence?.image?.nextChange)*1000]
      .filter(x=>Number.isFinite(x) && x>0);
    const perime=echeances.some(x=>Date.now()>=x);
    const message=perime
      ?"Connexion réseau indisponible. Dernier état connu : le témoin de présence a expiré. Reconnexion automatique en cours."
      : "Connexion réseau indisponible. Dernier état connu, non actualisé. Reconnexion automatique en cours.";
    // Ne jamais présenter comme actuel un témoin dont la rotation ou la
    // réservation est échue. La prochaine réponse serveur recrée son visuel.
    if(perime)root?.querySelector(".lcdp-presence-image")?.setAttribute("hidden","");
    const note=ancien || document.createElement("p");
    note.className="lcdp-acces-message";
    note.setAttribute("data-lcdp-cle-reseau","");
    note.setAttribute("role","status");
    if(note.textContent!==message)note.textContent=message;
    if(note.parentNode!==cible)cible.prepend(note);
  }
  function definirReseauMaCle(indisponible) {
    reseauMaCleIndisponible=indisponible;
    actualiserMessageReseauMaCle();
  }
  async function synchroniserMaCle() {
    const etat=controleAccesEtat;
    if(repriseInitialeMaCle && !initialisationMaCleEnCours){
      if(navigator.onLine!==false)await ouvrirPageMaCle();
      else actualiserMessageReseauMaCle();
      return;
    }
    if(!etatASuivreMaCle(etat) || suiviVideoRequete || captureControleEnCours || document.visibilityState!=="visible")return;
    if(navigator.onLine===false){definirReseauMaCle(true);return;}
    suiviVideoRequete=true;
    try{
      const chemin=etat.screen==="active"?"/control-access":etat.screen==="presence"?"/presence":"/video/status"+(etat.attemptId?"?attempt="+encodeURIComponent(etat.attemptId):"");
      const suite=await appelerApi(chemin,{method:"GET"});
      if(controleAccesEtat!==etat || captureControleEnCours)return;
      if(suite?.success!==true || typeof suite.screen!=="string")throw creerErreurApi(suite,"État de Ma clé indisponible.",503);
      let statut=null;
      if(etat.screen==="active" && suite.screen==="active" && suite.role==="abonne"){
        statut=await appelerApi("/status",{method:"GET"});
        if(controleAccesEtat!==etat || captureControleEnCours)return;
        if(statut?.success!==true || statut.checkinActive!==true)throw creerErreurApi(statut,"État de présence indisponible.",503);
      }
      if(navigator.onLine===false){definirReseauMaCle(true);return;}
      const reprise=reseauMaCleIndisponible;
      definirReseauMaCle(false);
      if(statut){
        bluetoothActif=statut.bluetooth || null;
        definirEtatPresence(statut.overstayAt || "",statut.presenceState || "active");
      }else if(!(etat.screen==="guest_list" && suite.screen==="access_confirmed") &&
          (reprise || suite.screen!==etat.screen || ["processing","presence","access_confirmed","expired"].includes(etat.screen))){
        afficherControleAcces(suite);
      }
      if(geolocRetardReseau){geolocRetardReseau=false;geolocProchainEssai=0;}
      if(reprise)void verifierGeolocIntermediaire();
    }catch(error){
      if(controleAccesEtat!==etat || captureControleEnCours)return;
      if(estPanneReseauMaCle(error)){definirReseauMaCle(true);return;}
      if(error?.sessionRemplaceeTraitee || error?.reason==="key_in_use" || error?.status===401){
        // Ne pas conserver une preuve visuelle après un refus de session.
        afficherControleAcces({screen:"unavailable",message:"Session Ma clé indisponible."});
        definirReseauMaCle(false);
        return;
      }
      // Un refus serveur réel n'est pas une panne et ne laisse aucun témoin actif.
      definirReseauMaCle(false);
      afficherControleAcces({screen:"unavailable",message:error.message});
    }finally{suiviVideoRequete=false;}
  }
  function actualiserSuiviVideo(etat){
    window.clearInterval(suiviVideoTimer);suiviVideoTimer=null;
    if(!etatASuivreMaCle(etat))return;
    const delai=etat.screen==="processing"?2000:["guest_pending","guest_waiting_control"].includes(etat.screen)?5000:10000;
    suiviVideoTimer=window.setInterval(synchroniserMaCle,delai);
  }
  window.addEventListener("offline",()=>{
    if(etatASuivreMaCle(controleAccesEtat) || repriseInitialeMaCle)definirReseauMaCle(true);
  });
  window.addEventListener("online",()=>{void synchroniserMaCle();});
  window.addEventListener("focus",()=>{if(reseauMaCleIndisponible)void synchroniserMaCle();});
  document.addEventListener("visibilitychange",()=>{
    if(document.visibilityState==="visible")void synchroniserMaCle();
  });
  window.setInterval(()=>{
    if(repriseInitialeMaCle && document.visibilityState==="visible")void synchroniserMaCle();
    if(reseauMaCleIndisponible)actualiserMessageReseauMaCle();
  },10000);
  let captureControleEnCours=false;
  let sessionSequencesVideo=null;
  async function televerserSequenceVideo(path,blob){
    const reponse=await fetch(ENDPOINT_LA_CLE_DU_PARC+path,{
      method:"POST",credentials:"include",cache:"no-store",
      headers:{"Content-Type":blob.type,"Accept":"application/json"},body:blob
    });
    const resultat=await reponse.json().catch(()=>null);
    if(resultat?.reason==="key_in_use"){window.LCDP_afficherCompteUtilise?.();throw creerErreurApi(resultat,"Compte utilisé sur un autre appareil.",423);}
    if(reponse.status===401){redirigerConnexion();throw Error("Session membre inactive.");}
    if(!reponse.ok || !resultat?.success)throw creerErreurApi(resultat,"La vidéo n’a pas pu être envoyée.",reponse.status);
    return resultat;
  }
  function afficherTransitionVideo(){
    const s=sessionSequencesVideo;
    if(!s)return;
    const next=s.sequences[s.index];
    afficherControleAcces({screen:"sequence_transition",action:"checkin",simulation:s.simulation,
      nextSequence:next.type,sequenceNumber:s.index+1,sequenceTotal:s.sequences.length});
  }
  async function poursuivreSequenceVideo(){
    const s=sessionSequencesVideo;
    if(!s || captureControleEnCours || s.index>=s.sequences.length)return;
    captureControleEnCours=true;
    const seq=s.sequences[s.index];
    try{
      // Il suffit que le fichier précédent soit enregistré, non qu'il soit analysé.
      try{await s.previousUpload;}catch(err){if(s.index===1){err.criticalVideo=true;throw err;}}
      const debut=await appelerApi("/video/sequence/start",{method:"POST",body:{
        attemptId:s.attemptId,sequence:seq.type
      }});
      if(debut?.state!=="capture"||!debut.attemptId)throw Error("Séquence déjà effectuée ou indisponible.");
      const root=document.querySelector("[data-lcdp-control-access]");
      const blob=await window.LCDP_ControleAccesUI.filmerSequence(root,{
        ...seq,number:s.index+1,total:s.sequences.length,action:"checkin"
      });
      // Dès l'arrêt caméra, le fichier part sur le serveur.
      const depot=televerserSequenceVideo("/video/sequence/upload?attempt="+encodeURIComponent(debut.attemptId),blob);
      depot.catch(()=>{}); // Ne pas perdre une éventuelle erreur avant l'étape suivante.
      s.previousUpload=depot;
      s.index++;
      if(s.index<s.sequences.length)afficherTransitionVideo();
      else{
        afficherControleAcces({screen:"uploading",action:"checkin",simulation:s.simulation});
        await depot.catch(()=>null); // Un contrôle complémentaire n'annule pas le verrou fixe.
        sessionSequencesVideo=null;
        afficherControleAcces(await appelerApi("/video/status?attempt="+encodeURIComponent(s.attemptId),{method:"GET"}));
      }
    }catch(error){
      if(error.reason==="key_in_use" || error.sessionRemplaceeTraitee)return;
      if(error.reason==="box_failed" || error.criticalVideo===true){
        sessionSequencesVideo=null;
        afficherControleAcces({screen:"capture_error",action:"checkin",profilMessage:error.reason==="box_failed"?"information":"erreur",message:"Le verrou fixe n’est pas reconnu. Refilmez uniquement le verrou fixe."});
      }else{
        // Une panne vidéo complémentaire ne neutralise pas le check-in.
        s.index++;
        if(s.index<s.sequences.length)afficherTransitionVideo();
        else{
          sessionSequencesVideo=null;
          try{afficherControleAcces(await appelerApi("/video/status?attempt="+encodeURIComponent(s.attemptId),{method:"GET"}));}
          catch{afficherControleAcces({screen:"capture_error",action:"checkin",message:"L’état du contrôle est momentanément indisponible."});}
        }
      }
    }finally{captureControleEnCours=false;}
  }
  async function lancerCaptureControleAcces(){
    if(captureControleEnCours)return;
    window.clearInterval(suiviVideoTimer);
    captureControleEnCours=true;
    sessionSequencesVideo=null;
    const precedent=controleAccesEtat;
    try{
      const reglage=await appelerApi("/geolocation/status",{method:"GET"});
      const geolocation=reglage.geoloc_frq===0?null:await obtenirGeolocalisation();
      const preparation=await appelerApi("/video/start",{method:"POST",body:{action:precedent?.action || "checkin",geolocation}});
      if(!preparation.success || !preparation.attempt)throw Error("Préparation du contrôle indisponible.");
      if(preparation.attempt.state==="validated"){await chargerControleAcces();return;}
      const root=document.querySelector("[data-lcdp-control-access]");
      if(preparation.workflowVersion===2){
        const seqs=preparation.sequences;
        if(!Array.isArray(seqs)||!seqs.length||seqs[0]?.type!=="verrou"||
          seqs.some(x=>!["verrou","visage","temoin"].includes(x.type)||!Number.isInteger(x.seconds)||x.seconds<3||x.seconds>15))
          throw Error("Paramètres des séquences vidéo invalides.");
        const blob=await window.LCDP_ControleAccesUI.filmerSequence(root,{
          ...seqs[0],number:1,total:seqs.length,action:preparation.action
        });
        const depot=televerserSequenceVideo("/video/upload?attempt="+encodeURIComponent(preparation.attempt.id),blob);
        depot.catch(()=>{});
        if(seqs.length>1){
          sessionSequencesVideo={attemptId:preparation.attempt.id,sequences:seqs,index:1,
            previousUpload:depot,simulation:preparation.simulation};
          afficherTransitionVideo();
        }else{
          afficherControleAcces({screen:"uploading",action:preparation.action,simulation:preparation.simulation});
          const resultat=await depot;
          afficherControleAcces(resultat);
        }
        return;
      }
      // Parc non activé en V2 : comportement vidéo historique conservé.
      const blob=await window.LCDP_ControleAccesUI.filmer(root,preparation);
      afficherControleAcces({screen:"uploading",simulation:preparation.simulation,action:preparation.action});
      const resultat=await televerserSequenceVideo("/video/upload?attempt="+encodeURIComponent(preparation.attempt.id),blob);
      afficherControleAcces(resultat);
    }catch(error){
      if(error.reason==="key_in_use" || error.sessionRemplaceeTraitee)return;
      const message=error.name==="NotAllowedError"?"Autorisez l’accès à la caméra pour poursuivre.":error.message;
      afficherControleAcces({...precedent,screen:"capture_error",message,profilMessage:profilAccesCle(error),simulation:precedent?.simulation});
      await notifierCle(Object.assign(new Error(message),{profil:profilAccesCle(error)}),"Le contrôle n’a pas pu être effectué.");
    }finally{captureControleEnCours=false;}
  }

  function redirigerAccueil() {
    if(exclusiviteCle) {
      // Ni une annulation, ni un refus ultérieur, ni un checkout ne libèrent
      // le verrou : les règles de sortie seront définies séparément.
      if(!controleAccesEtat) afficherControleAcces({screen:"unavailable"});
      return;
    }
    window.location.href = PAGE_ACCUEIL_MEMBRE;
  }

  function redirigerConnexion() {
    const chemin =
      "/ESPACE-PUBLIC/connexion-membre.html" +
      "?source=" + encodeURIComponent("lacleduparc") +
      "&session=" + encodeURIComponent("inactive");

    window.location.href = construireUrlPublic(chemin);
  }
})();
