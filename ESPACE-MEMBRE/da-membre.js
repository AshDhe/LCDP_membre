(() => {
  "use strict";

  const CONFIG_DA_MEMBRE = window.SITE_CONFIG || {};
  const PAGE_ABONNEMENT_MEMBRE = "/ESPACE-MEMBRE/abonnement-membre.html";
  const PAGE_MON_COMPTE = "/ESPACE-MEMBRE/mes-informations.html";
  const PAGE_REGLEMENT_CLUB = "/ESPACE-PUBLIC/reglement-club.html";
  const PAGE_REGLEMENT_APPLICATION = "/ESPACE-PUBLIC/reglement-app.html";

  const ENDPOINT_DA_MEMBRE = construireEndpointApi(
    "workerDaMembreUrl",
    "WORKER_DA_MEMBRE_URL",
    "da-membre-api"
  );

  window.LCDP_ouvrirPremiereDaMembre = ouvrirPremiereDaMembre;

  function construireEndpointApi(cleModerne, cleLegacy, sousDomaineWorker) {
    const depuisConfig =
      CONFIG_DA_MEMBRE?.[cleModerne] ||
      CONFIG_DA_MEMBRE?.[cleLegacy] ||
      "";

    if (depuisConfig) return String(depuisConfig).replace(/\/+$/, "");

    if (typeof CONFIG_DA_MEMBRE.apiUrl === "function") {
      return CONFIG_DA_MEMBRE.apiUrl(sousDomaineWorker).replace(/\/+$/, "");
    }

    return "";
  }

  function construireUrlPublic(chemin) {
    const valeur = String(chemin || "");

    if (estUrlExterneOuAncre(valeur)) return valeur;
    if (typeof window.LCDP_urlPublic === "function") return window.LCDP_urlPublic(valeur);
    if (typeof CONFIG_DA_MEMBRE.publicUrl === "function") return CONFIG_DA_MEMBRE.publicUrl(valeur);

    return buildUrl(CONFIG_DA_MEMBRE.publicBaseUrl || CONFIG_DA_MEMBRE.PUBLIC_BASE || "", valeur);
  }

  function construireUrlMembre(chemin) {
    const valeur = String(chemin || "");

    if (estUrlExterneOuAncre(valeur)) return valeur;
    if (typeof window.LCDP_urlMembre === "function") return window.LCDP_urlMembre(valeur);
    if (typeof CONFIG_DA_MEMBRE.membreUrl === "function") return CONFIG_DA_MEMBRE.membreUrl(valeur);

    return buildUrl(
      CONFIG_DA_MEMBRE.membreBaseUrl ||
      CONFIG_DA_MEMBRE.MEMBRE_BASE ||
      CONFIG_DA_MEMBRE.siteBase ||
      "",
      valeur
    );
  }

  function construireUrlObjet(chemin) {
    const valeur = String(chemin || "");

    if (estUrlExterneOuAncre(valeur)) return valeur;
    if (typeof window.LCDP_urlObjet === "function") return window.LCDP_urlObjet(valeur);
    if (typeof CONFIG_DA_MEMBRE.objetUrl === "function") return CONFIG_DA_MEMBRE.objetUrl(valeur);

    const objetBase =
      CONFIG_DA_MEMBRE.objetBaseUrl ||
      CONFIG_DA_MEMBRE.OBJET_BASE ||
      buildUrl(CONFIG_DA_MEMBRE.publicBaseUrl || CONFIG_DA_MEMBRE.PUBLIC_BASE || "", "/OBJET");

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

  function chargerCssObjetUneFois(chemin) {
    const href = construireUrlObjet(chemin);
    const cssCible = new URL(href, document.baseURI);
    // Une page peut déjà charger le central par un <link> classique, sans attribut data.
    const dejaPresent = Array.from(document.querySelectorAll('link[rel="stylesheet"][href]'))
      .some((element) => {
        try {
          const actuel = new URL(element.href, document.baseURI);
          return actuel.origin === cssCible.origin && actuel.pathname === cssCible.pathname;
        } catch (_) {
          return false;
        }
      });
    if (dejaPresent) return Promise.resolve();

    return new Promise((resolve, reject) => {
      const lien = document.createElement("link");
      lien.rel = "stylesheet";
      lien.href = href;
      lien.dataset.lcdpCssObjet = chemin;
      lien.onload = resolve;
      lien.onerror = () => reject(new Error("CSS OBJET introuvable : " + chemin));
      document.head.appendChild(lien);
    });
  }

  function chargerScriptObjetUneFois(chemin) {
    const src = construireUrlObjet(chemin);

    if (document.querySelector(`script[data-lcdp-script-objet="${chemin}"]`)) {
      return Promise.resolve();
    }

    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = src;
      script.defer = true;
      script.dataset.lcdpScriptObjet = chemin;
      script.onload = resolve;
      script.onerror = () => reject(new Error("Script OBJET introuvable : " + chemin));
      document.body.appendChild(script);
    });
  }

  function valeurBooleenneVraie(valeur) {
    return valeur === true || valeur === "true" || valeur === 1 || valeur === "1";
  }

  function normaliserStatuda(value) {
    const statut = String(value || "").trim().toLowerCase();

    return ["encours", "oui", "non"].includes(statut) ? statut : null;
  }

  function formaterDateDa(value) {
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

  function dateDaAtteinte(value) {
    if (!value) return false;

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return false;

    return date.getTime() <= Date.now();
  }

  // La demande de DA est une vue du wrapper membre, pas une lightbox plein écran.
  // L'écran d'origine reste monté et retrouve son état à la fermeture.
  let vueDaInitiale = null;
  function obtenirLightboxSlotDa() {
    let slot = document.getElementById("lcdp-da-membre-overlay-slot");
    if (slot) return slot;

    const main = document.querySelector(".lcdp-site-page .lcdp-site-main");
    if (!main) throw new Error("Wrapper de l'espace membre introuvable.");

    const libererTunnel = window.LCDP_verrouTunnel.activer(main.closest(".lcdp-app-wrapper"));
    const precedents = Array.from(main.children).map(element => ({
      element, hidden: element.hidden
    }));
    precedents.forEach(({ element }) => { element.hidden = true; });

    const section = document.createElement("section");
    section.className = "lcdp-page-section";
    section.setAttribute("aria-label", "Demande de DA");
    const conteneur = document.createElement("div");
    conteneur.className = "lcdp-page-container";
    const contenu = document.createElement("div");
    contenu.className = "lcdp-page-content lcdp-stack-large";
    slot = document.createElement("div");
    slot.id = "lcdp-da-membre-overlay-slot";
    contenu.appendChild(slot);
    conteneur.appendChild(contenu);
    section.appendChild(conteneur);
    main.appendChild(section);
    vueDaInitiale = { section, precedents, libererTunnel };
    main.scrollTo?.({ top: 0 });
    return slot;
  }

  function fermerWorkflowDa() {
    desactiverGabaritLegalDa();
    desactiverReferentielFormulaireDa();
    const vue = vueDaInitiale;
    vueDaInitiale = null;
    if (vue) {
      vue.section.remove();
      vue.libererTunnel();
      vue.precedents.forEach(({ element, hidden }) => {
        if (element.isConnected) element.hidden = hidden;
      });
    } else {
      document.getElementById("lcdp-da-membre-overlay-slot")?.remove();
    }
  }

  // Toutes les réponses visuelles DA sont bornées au wrapper appelant.
  // Le positionnement structurel est défini par le CSS des dialogues.
  function monterHoteDa(conteneur) {
    const wrapper = document.querySelector(".lcdp-site-page.lcdp-app-wrapper");
    if (!wrapper) throw new Error("Wrapper de dialogue DA introuvable.");
    const elements = Array.from(wrapper.children).map(element => ({ element, inert: element.inert }));
    const classePresente = wrapper.classList.contains("lcdp-da-dialogue-actif");
    wrapper.classList.add("lcdp-da-dialogue-actif");
    conteneur.classList.add("lcdp-da-dialogue-hote");
    wrapper.appendChild(conteneur);
    elements.forEach(({ element }) => { element.inert = true; });
    let retire = false;
    return () => {
      if (retire) return;
      retire = true;
      conteneur.remove();
      if (!classePresente) wrapper.classList.remove("lcdp-da-dialogue-actif");
      elements.forEach(({ element, inert }) => { element.inert = inert; });
    };
  }

  function monterDialogueDa(conteneur, dialogue, focusInitial, surEchap) {
    dialogue.dataset.lcdpDialogueContext = "conteneur";
    const retirerHote = monterHoteDa(conteneur);
    const gererClavier = event => {
      const hoteActif=Array.from(conteneur.parentElement?.children||[]).filter(e=>e.classList.contains("lcdp-da-dialogue-hote")).at(-1);
      if(hoteActif!==conteneur)return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        surEchap?.();
      } else if (event.key === "Tab") {
        const cibles = Array.from(dialogue.querySelectorAll('button:not([disabled]), a[href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled])'))
          .filter(element => !element.hidden && element.getClientRects().length);
        if (!cibles.length) return;
        const index = cibles.indexOf(document.activeElement);
        event.preventDefault();
        cibles[index < 0 ? (event.shiftKey ? cibles.length - 1 : 0) :
          (index + (event.shiftKey ? -1 : 1) + cibles.length) % cibles.length].focus();
      }
    };
    document.addEventListener("keydown", gererClavier, true);
    return () => {
      document.removeEventListener("keydown", gererClavier, true);
      retirerHote();
      if (focusInitial?.isConnected) focusInitial.focus({ preventScroll: true });
    };
  }

  // Copies de secours des trois gabarits HTMLBASE : aucune alerte navigateur.
  const GABARITS_DIALOGUE_DA = {
  "choix": "<div class=\"lcdp-dialogue-ref lcdp-dialogue-ref--choix\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"lcdp-ref-choix-titre\" aria-describedby=\"lcdp-ref-choix-message\" data-lcdp-dialogue-reference=\"choix\">\n  <div class=\"lcdp-dialogue-ref__card\">\n    <div class=\"lcdp-dialogue-ref__icone\" aria-hidden=\"true\">\n      <svg viewBox=\"0 0 24 24\"><path d=\"M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z\"/></svg>\n    </div>\n    <h3 class=\"lcdp-dialogue-ref__titre\" id=\"lcdp-ref-choix-titre\" data-lcdp-dialogue-titre>Confirmer cette action ?</h3>\n    <p class=\"lcdp-dialogue-ref__message\" id=\"lcdp-ref-choix-message\" data-lcdp-dialogue-message>Vous êtes sur le point de valider ce créneau pour le dimanche 22 novembre 2026.</p>\n    <div class=\"lcdp-dialogue-ref__actions lcdp-dialogue-ref__actions--choix\">\n      <button type=\"button\" class=\"lcdp-dialogue-ref__bouton lcdp-dialogue-ref__bouton--secondaire\" data-lcdp-dialogue-action=\"annuler\">Non, annuler</button>\n      <button type=\"button\" class=\"lcdp-dialogue-ref__bouton lcdp-dialogue-ref__bouton--principal\" data-lcdp-dialogue-action=\"confirmer\">Oui, confirmer</button>\n    </div>\n  </div>\n</div>",
  "information": "<div class=\"lcdp-dialogue-ref lcdp-dialogue-ref--information\" role=\"alertdialog\" aria-modal=\"true\" aria-labelledby=\"lcdp-ref-information-titre\" aria-describedby=\"lcdp-ref-information-message\" data-lcdp-dialogue-reference=\"information\">\n  <div class=\"lcdp-dialogue-ref__card\">\n    <div class=\"lcdp-dialogue-ref__icone\" aria-hidden=\"true\">\n      <svg viewBox=\"0 0 24 24\"><path d=\"M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z\"/></svg>\n    </div>\n    <h3 class=\"lcdp-dialogue-ref__titre\" id=\"lcdp-ref-information-titre\" data-lcdp-dialogue-titre>Information importante</h3>\n    <p class=\"lcdp-dialogue-ref__message\" id=\"lcdp-ref-information-message\" data-lcdp-dialogue-message>Votre demande a bien été prise en compte. Un e-mail récapitulatif vient de vous être envoyé.</p>\n    <div class=\"lcdp-dialogue-ref__actions\">\n      <button type=\"button\" class=\"lcdp-dialogue-ref__bouton lcdp-dialogue-ref__bouton--principal\" data-lcdp-dialogue-action=\"compris\">J'ai compris</button>\n    </div>\n  </div>\n</div>",
  "erreur": "<div class=\"lcdp-dialogue-ref lcdp-dialogue-ref--erreur\" role=\"alertdialog\" aria-modal=\"true\" aria-labelledby=\"lcdp-ref-erreur-titre\" aria-describedby=\"lcdp-ref-erreur-message\" data-lcdp-dialogue-reference=\"erreur\">\n  <div class=\"lcdp-dialogue-ref__card\">\n    <div class=\"lcdp-dialogue-ref__icone\" aria-hidden=\"true\">\n      <svg viewBox=\"0 0 24 24\"><path d=\"M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z\"/></svg>\n    </div>\n    <h3 class=\"lcdp-dialogue-ref__titre\" id=\"lcdp-ref-erreur-titre\" data-lcdp-dialogue-titre>Une erreur est survenue</h3>\n    <p class=\"lcdp-dialogue-ref__message\" id=\"lcdp-ref-erreur-message\" data-lcdp-dialogue-message>L'opération n'a pas pu être effectuée. Veuillez réessayer.</p>\n    <div class=\"lcdp-dialogue-ref__actions\">\n      <button type=\"button\" class=\"lcdp-dialogue-ref__bouton lcdp-dialogue-ref__bouton--principal\" data-lcdp-dialogue-action=\"fermer\">Fermer</button>\n    </div>\n  </div>\n</div>"
};
  async function chargerDialogueReferenceDa(type) {
    try {
      return await chargerFragmentObjet((type === "choix" ? "/HTMLBASE/02-dialogue-question-choix.html" : "/HTMLBASE/02-dialogue-reference-" + type + ".html"));
    } catch (erreur) {
      console.error("Chargement du gabarit DA :", erreur);
      const template = document.createElement("template");
      template.innerHTML = GABARITS_DIALOGUE_DA[type];
      return template.content.cloneNode(true);
    }
  }

  async function afficherAlerteDa(message, options = {}) {
    const type = options.mode === "confirmation" ? "choix" :
      options.profil === "information" ? "information" : "erreur";
    const conteneur = document.createElement("div");
    const focusInitial = document.activeElement;
    try {
      await window.LCDP_chargerCssDialogueUneFois(construireUrlObjet("/CSSBASE/lcdp-boite-dialogue.css")).catch(erreur => console.error("CSS dialogue DA :", erreur));
      conteneur.appendChild(await chargerDialogueReferenceDa(type));
      const dialogue = conteneur.querySelector('[data-lcdp-dialogue-reference="' + type + '"]');
      const titre = conteneur.querySelector("[data-lcdp-dialogue-titre]");
      const texte = conteneur.querySelector("[data-lcdp-dialogue-message]");
      const bouton = conteneur.querySelector('[data-lcdp-dialogue-action="' +
        (type === "choix" ? "confirmer" : type === "information" ? "compris" : "fermer") + '"]');
      const annuler = conteneur.querySelector('[data-lcdp-dialogue-action="annuler"]');
      if (!dialogue || !titre || !texte || !bouton || (type === "choix" && !annuler)) {
        throw new Error("Structure dialogue DA incomplète.");
      }
      titre.textContent = options.titre || (type === "choix" ? "Confirmation" : type === "information" ? "Information" : "Erreur");
      texte.textContent = String(message || "");
      bouton.textContent = options.boutonOk || (type === "choix" ? "Confirmer" : "Fermer");
      if (annuler) annuler.textContent = options.libelleAnnuler || "Annuler";
      const retirerDialogue = monterDialogueDa(conteneur, dialogue, focusInitial);
      options.onAffiche?.();
      return await new Promise(resolve => {
        let resolu = false;
        const fermer = valeur => {
          if (resolu) return;
          resolu = true;
          retirerDialogue();
          resolve(valeur);
        };
        bouton.addEventListener("click", () => fermer(true), { once: true });
        annuler?.addEventListener("click", () => fermer(false), { once: true });
        const titreFocus=bouton.closest('[data-lcdp-dialogue-reference]')?.querySelector('[data-lcdp-dialogue-titre]')||bouton.closest('[role="dialog"], [role="alertdialog"]')||bouton.parentElement;titreFocus.tabIndex=-1;titreFocus.focus({preventScroll:true});
      });
    } catch (erreur) {
      console.error("Dialogue DA :", erreur);
      options.onAffiche?.();
      conteneur.remove();
      return false;
    }
  }

  // Mon compte charge directement les feuilles propriétaires. Les anciens
  // consommateurs du module DA conservent leur socle de compatibilité.
  let chargementVerrouDa = null;
  async function chargerSocleDa() {
    if (!window.LCDP_verrouTunnel) {
      if (!chargementVerrouDa) {
        chargementVerrouDa = chargerScriptObjetUneFois("/JSBASE/04-verrouillage-sortie.js")
          .catch(erreur => { chargementVerrouDa = null; throw erreur; });
      }
      await chargementVerrouDa;
    }
    if (!window.LCDP_verrouTunnel) throw new Error("Verrouillage du tunnel indisponible.");
    if (!document.documentElement.hasAttribute("data-lcdp-css-proprietaires")) {
      await chargerCssObjetUneFois("/CSSBASE/lcdp-central-mobile-first.css");
    }
  }
  async function chargerFondationsDa() {
    await chargerSocleDa();
    // Le formulaire DA utilise exclusivement les propriétaires communs.
  }

  async function chargerDependancesAlerteDa() {
    await chargerFondationsDa();
  }

  async function chargerDependancesFormulaireDa() {
    await Promise.all([
      chargerFondationsDa(),
      chargerScriptObjetUneFois("/JSBASE/03-formulaire.js")
    ]);
    if (typeof window.LCDP_creerFormulaire !== "function") {
      throw new Error("Composant formulaire introuvable.");
    }
  }

  async function chargerContexteDa() {
    if (!ENDPOINT_DA_MEMBRE) {
      throw new Error("Le service DA membre n’est pas configuré.");
    }

    const reponse = await fetchAvecDelai(
      ENDPOINT_DA_MEMBRE + "/contexte",
      {
        method: "GET",
        credentials: "include",
        cache: "no-store",
        headers: {
          "Accept": "application/json"
        }
      },
      20000
    );

    const data = await reponse.json().catch(() => null);

    if (reponse.status === 401) {
      throw new Error("Session membre inactive.");
    }

    if (!reponse.ok || !data || !(data.ok === true || data.success === true)) {
      throw new Error(data?.message || "Impossible de préparer votre demande de DA.");
    }

    return data;
  }

  let chargementControleDa = null;
  async function verifierOuvertureDa(options = {}, verificationComplementaire) {
    if (window.LCDP_chargerControleCommande) await window.LCDP_chargerControleCommande();
    if (!window.LCDP_controleCommande?.ouvrirDestination) {
      if (!chargementControleDa) {
        chargementControleDa = chargerScriptObjetUneFois("/JSBASE/04-controle-statut.js")
          .catch(erreur => { chargementControleDa = null; throw erreur; });
      }
      await chargementControleDa;
    }
    const controle = window.LCDP_controleCommande;
    if (!controle?.verifierOuverture) throw Error("Contrôle du compte indisponible.");
    return (await controle.verifierOuverture({origine:options.origine || "mon-compte", onAffiche:options.onAffiche, attente:!options.onAffiche, verificationComplementaire})) === "autorise";
  }

  // Une seule autorisation d'ouverture, à partir de la réponse fraîche du Worker.
  // Une réponse incomplète ou incohérente ne constitue jamais une première demande de DA.
  function situationOuvertureDa(data) {
    if (!data || !Object.hasOwn(data, "statuda") || !Object.hasOwn(data, "daactive")) return "inconnu";
    const statut = String(data.statuda ?? "").trim().toLowerCase();
    if (!["", "oui", "non", "encours"].includes(statut) || ![true, false, null].includes(data.daactive)) return "inconnu";
    if (statut === "oui") return "validee";
    if (statut === "encours" || data.daactive === true) return "encours";
    if (data.daactive === false) return dateDaAtteinte(data.datenext) ? "renouvelable" : "refusee";
    if (statut === "non") return "refusee";
    return "absente";
  }

  async function ouvrirPresentationDaMembre(options = {}) {
    // Même contrôle que Mon compte et Planning, même si Abonnement a déjà lu un contexte.
    return ouvrirPremiereDaMembre({ ...options, depuisPresentation: false });
  }

  async function ouvrirPremiereDaMembre(options = {}) {
    const terminer = options.onAffiche || window.LCDP_ATTENTE_PLANIFIER.commencer("Chargement de la demande de DA", {minimumMs: 0, bloquerInteractions: true});
    let affiche = false;
    options = { ...options, onAffiche: () => {
      if (affiche) return;
      affiche = true;
      terminer();
    }};
    try {
      let data;
      if (!await verifierOuvertureDa(options,async()=>{data=await chargerContexteDa();return null;})) return;
      const situation = situationOuvertureDa(data);
      if (situation === "inconnu") {
        throw new Error("Votre droit d’abonnement ne peut pas être vérifié. Veuillez réessayer.");
      }
      const statuda = normaliserStatuda(data.statuda);
      const datenext = data.datenext || null;
      majContexte(options, { statuda, dateda: data.dateda || null, datenext, daactive: data.daactive });

      if (situation === "validee") {
        options.onAffiche?.();
        window.location.href = construireUrlMembre(PAGE_ABONNEMENT_MEMBRE);
        return;
      }
      if (situation === "encours") {
        await afficherAlerteDa("Vous avez une demande de DA en cours.", { profil: "information", onAffiche: options.onAffiche });
        return;
      }
      if (situation === "refusee") {
        const dateConnue = datenext && Number.isFinite(Date.parse(datenext));
        const message = dateConnue
          ? "Vous êtes membre invité. Vous pouvez faire une demande de DA à partir du " + formaterDateDa(datenext) + "."
          : "Votre demande de DA n’a pas été accordée. Vous ne pouvez pas faire de nouvelle demande actuellement.";
        await afficherAlerteDa(message, { profil: "information", onAffiche: options.onAffiche });
        return;
      }

      if (options.depuisPresentation === true) {
        await afficherFormulaireDa(data.membre || {}, data.parrain || {}, options);
      } else {
        await afficherIntroductionDa(data.membre || {}, data.parrain || {}, options);
      }
    } catch (error) {
      console.error("Erreur DA membre :", error);
      await afficherAlerteDa(error.message || "Erreur technique. Merci de réessayer.", { onAffiche: options.onAffiche });
    } finally {
      options.onAffiche();
    }
  }

  function majContexte(options, donnees) {
    const contexte = options?.contexte || null;

    if (contexte) {
      contexte.statudaConnue = true;
      contexte.statuda = normaliserStatuda(donnees.statuda);
      contexte.dateda = donnees.dateda || contexte.dateda || null;
      contexte.datenext = donnees.datenext || contexte.datenext || null;

      if (donnees.daactive === true || donnees.daactive === false) {
        contexte.daactive = donnees.daactive;
      }
    }

    if (typeof options?.onStatudaChange === "function") {
      options.onStatudaChange({
        statuda: normaliserStatuda(donnees.statuda),
        dateda: donnees.dateda || null,
        datenext: donnees.datenext || null,
        daactive: donnees.daactive === true
          ? true
          : donnees.daactive === false
            ? false
            : null
      });
    }
  }

  // Le référentiel de saisie est partagé avec les autres formulaires.
  // Restaurer le contexte de la page appelante lors de la fermeture.
  let classeFormulaireDaAjoutee = false;
  function activerReferentielFormulaireDa() {
    if (!document.body.classList.contains("lcdp-formulaire-unifie")) {
      document.body.classList.add("lcdp-formulaire-unifie");
      classeFormulaireDaAjoutee = true;
    }
  }

  function desactiverReferentielFormulaireDa() {
    if (classeFormulaireDaAjoutee) {
      document.body.classList.remove("lcdp-formulaire-unifie");
      classeFormulaireDaAjoutee = false;
    }
  }

  let etatGabaritLegalDa = null;

  function activerGabaritLegalDa() {
    if (etatGabaritLegalDa) return;
    const racine = document.documentElement;
    const modules = new Set((racine.getAttribute("data-lcdp-css") || "").split(/\s+/).filter(Boolean));
    const ajoutes = ["c085", "c032", "c083"].filter(code => !modules.has(code));
    ajoutes.forEach(code => modules.add(code));
    racine.setAttribute("data-lcdp-css", [...modules].join(" "));
    const classeAjoutee = !document.body.classList.contains("lcdp-page-document-legal");
    document.body.classList.add("lcdp-page-document-legal");
    etatGabaritLegalDa = { ajoutes, classeAjoutee };
  }

  function desactiverGabaritLegalDa() {
    if (!etatGabaritLegalDa) return;
    const { ajoutes, classeAjoutee } = etatGabaritLegalDa;
    const racine = document.documentElement;
    const modules = (racine.getAttribute("data-lcdp-css") || "").split(/\s+/).filter(code => code && !ajoutes.includes(code));
    racine.setAttribute("data-lcdp-css", modules.join(" "));
    if (classeAjoutee) document.body.classList.remove("lcdp-page-document-legal");
    etatGabaritLegalDa = null;
  }

  async function afficherIntroductionDa(membre, parrain, options) {
    await chargerSocleDa();
    if (typeof window.LCDP_DOCUMENTS_LEGAUX?.nettoyerHtml !== "function") {
      await chargerScriptObjetUneFois("/JSBASE/documents-legaux.js");
    }
    const normaliser = window.LCDP_DOCUMENTS_LEGAUX?.nettoyerHtml;
    if (typeof normaliser !== "function") throw new Error("Normaliseur des documents indisponible.");
    if (typeof window.LCDP_rendreRubriqueRepliable !== "function") {
      await chargerScriptObjetUneFois("/JSBASE/03-formulaire.js");
    }
    if (typeof window.LCDP_rendreRubriqueRepliable !== "function") {
      throw new Error("Composant accordéon indisponible.");
    }
    const sections = await chargerSectionsDaPubliees();
    const bloc = document.createElement("div");
    bloc.className = "lcdp-document-legal lcdp-stack-large";

    const entete = document.createElement("div");
    entete.className = "lcdp-editorial-page-heading";
    const titre = document.createElement("h1");
    titre.className = "lcdp-title-page-center lcdp-document-legal__title";
    titre.textContent = "Demande de droit d’abonnement (DA)";
    entete.appendChild(titre);
    bloc.appendChild(entete);

    const documentDa = document.createElement("div");
    documentDa.className = "lcdp-document-legal__content";
    for (const [index, section] of sections.entries()) {
      const enveloppe = document.createElement("div");
      enveloppe.appendChild(await chargerFragmentObjet("/HTMLBASE/01-text.html"));
      const box = enveloppe.querySelector("[data-lcdp-boxtext]");
      if (!box) throw new Error("Objet BoxText incomplet.");
      const titreSection = box.querySelector("[data-lcdp-boxtext-title]");
      titreSection.id = `lcdp-da-presentation-bloc-${index + 1}`;
      titreSection.textContent = section.titre;
      box.classList.add("lcdp-box-formulaire--lecture-compacte");
      if (!/^\s*(?:(?:article|section|chapitre)\s*)?\d+(?=\s|[.):\-])/i.test(section.titre)) {
        enveloppe.classList.add("lcdp-legal-section--numerotation-auto");
      }
      const contenu = box.querySelector("[data-lcdp-boxtext-content]");
      if (typeof section.html === "string") {
        contenu.innerHTML = normaliser(section.html);
        contenu.querySelectorAll("[data-site-href]").forEach(lien => {
          lien.href = construireUrlPublic(lien.dataset.siteHref);
        });
      } else {
        const p = document.createElement("p");
        p.textContent = section.texte;
        contenu.appendChild(p);
      }
      window.LCDP_rendreRubriqueRepliable(box, { deployee: index === 0 });
      documentDa.appendChild(enveloppe);
    }
    bloc.appendChild(documentDa);

    const actions = document.createElement("div");
    actions.className = "lcdp-actions-centrees lcdp-editorial-cta";

    const bouton = document.createElement("button");
    bouton.type = "button";
    bouton.className = "lcdp-button lcdp-button--haut-etroit lcdp-button--deux-niveaux lcdp-button-primary";
    const afficherLibelleBoutonDa = () => {
      const libelle = document.createElement("span");
      const secondeLigne = document.createElement("strong");
      secondeLigne.textContent = "demande de DA";
      libelle.append("Faire ma", document.createElement("br"), secondeLigne);
      bouton.replaceChildren(libelle);
    };
    afficherLibelleBoutonDa();
    bouton.addEventListener("click", async () => {
      if (bouton.disabled) return;
      bouton.setAttribute("aria-busy", "true");
      bouton.disabled = true;
      retour.disabled = true;
      bouton.setAttribute("aria-label", "Chargement du formulaire de DA");
      // Le spinner du bouton est fourni par le propriétaire commun lcdp-attente.css.
      try {
        // La situation peut changer pendant la lecture de la présentation.
        await ouvrirPremiereDaMembre({ ...options, depuisPresentation: true, onAffiche: undefined });
      } catch (error) {
        console.error(error);
        await afficherAlerteDa(error.message || "Erreur technique. Merci de réessayer.");
      } finally {
        afficherLibelleBoutonDa();
        bouton.removeAttribute("aria-busy");
        bouton.removeAttribute("aria-label");
        bouton.disabled = false;
        retour.disabled = false;
      }
    });

    actions.appendChild(bouton);
    const retour = document.createElement("button");
    retour.type = "button";
    retour.className = "lcdp-button lcdp-button-secondary lcdp-button--haut-etroit";
    retour.textContent = "Annuler";
    retour.addEventListener("click", () => executerCommandeSortieDa(retour, fermerWorkflowDa));
    actions.appendChild(retour);
    bloc.appendChild(actions);

    const slot = obtenirLightboxSlotDa();
    activerGabaritLegalDa();
    slot.replaceChildren(bloc);
    options.onAffiche?.();
    // Préparer uniquement la structure statique, sans anticiper le contrôle de session.
    void preparerStructureFormulaireDa().catch(error => {
      console.warn("Préchargement du formulaire DA :", error);
    });
  }

  // Contenu éditorial publié depuis Admin > Formulaire DA.
  // Les champs, validations et règles d'accès restent dans le parcours métier.
  async function chargerSectionsDaPubliees() {
    const bases = [
      CONFIG_DA_MEMBRE.workerEditingAdminUrl,
      CONFIG_DA_MEMBRE.WORKER_EDITING_ADMIN_URL,
      CONFIG_DA_MEMBRE.workerEditingAdminFallbackUrl,
      CONFIG_DA_MEMBRE.WORKER_EDITING_ADMIN_FALLBACK_URL
    ].map(value => String(value || "").replace(/\/+$/, "")).filter(Boolean);
    for (const base of [...new Set(bases)]) {
      try {
        const response = await fetch(base + "/public/formulaire-da", {
          credentials: "omit", cache: "no-store",
          headers: { Accept: "application/json" },
          signal: AbortSignal.timeout(6000)
        });
        const data = await response.json().catch(() => null);
        if (!response.ok || data?.success !== true || !Array.isArray(data.blocs)) continue;
        const sections = data.blocs.map(bloc => {
          return { titre: String(bloc?.titre || "").trim(), html: String(bloc?.html || "") };
        }).filter(bloc => bloc.titre && bloc.html.trim());
        if (sections.length) return sections;
      } catch (error) {
        console.warn("Contenu DA publié indisponible :", error?.name || "Erreur");
      }
    }
    // Repli : même information que la version déjà exposée aux membres.
    return [
      {
        titre: "Qu’est-ce qu’un DA ?",
        texte: "Le droit d’abonnement (DA) autorise la souscription d’un abonnement. La demande de DA permet au club de mieux faire votre connaissance et de vous identifier comme candidat membre abonné. Le club s'attache à fournir un service nominatif de qualité et à promouvoir des valeurs de respect, de convivialité et de curiosité. Cela implique un réseau de partenaires."
      },
      {
        titre: "À confirmer ou compléter",
        texte: "Votre état civil (nom, prénom), une adresse e-mail personnelle valide, vos qualités, loisirs et motivation à devenir membre abonné, les valeurs du club, votre parrain actuel dans l'application (si vous en avez un), vos coordonnées bancaires personnelles afin de vous rembourser en cas d'annulation d'abonnement."
      },
      {
        titre: "Après envoi",
        texte: "Votre demande de DA est prise en compte par le club. Un échange visio ou visu peut être organisé. Vous êtes informé(e) de la suite donnée par le club à votre demande (DA accordé ou non accordé). Une copie numérique de votre pièce d'identité sera demandée par e-mail pour finaliser votre demande acceptée. Vous pouvez faire une nouvelle demande de DA après trois mois si le DA n’a pas été accordé."
      }
    ];
  }

  function creerLienReglement(label, href) {
    const lien = document.createElement("a");
    lien.className = "lcdp-link-secondary";
    lien.href = construireUrlPublic(href);
    lien.textContent = label;
    lien.target = "_blank";
    lien.rel = "noopener noreferrer";
    return lien;
  }

  let structureFormulaireDaPromise = null;

  function preparerStructureFormulaireDa() {
    if (!structureFormulaireDaPromise) {
      structureFormulaireDaPromise = (async () => {
        await chargerDependancesFormulaireDa();
        const formSlot = document.createElement("div");
        const form = await window.LCDP_creerFormulaire(formSlot, construireConfigurationDa());
        if (!form) throw new Error("Formulaire DA introuvable.");
        return { fragment: formSlot, form };
      })().catch(error => {
        structureFormulaireDaPromise = null;
        throw error;
      });
    }
    return structureFormulaireDaPromise;
  }

  async function afficherFormulaireDa(membre, parrain, options) {
    // La structure est déjà préparée pendant la lecture de la présentation.
    // Les données personnelles et les actions restent initialisées après contrôle serveur.
    const preparation = preparerStructureFormulaireDa();
    const { fragment, form } = await preparation;
    if (structureFormulaireDaPromise === preparation) structureFormulaireDaPromise = null;

    initialiserValeursFormulaireDa(form, membre, parrain);
    organiserFormulaireDa(form);
    form.querySelector("#bouton-annuler-da")?.addEventListener("click", demanderQuitterDa);

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      await transmettreDaDepuisFormulaire(form, options);
    });

    const slot = obtenirLightboxSlotDa();
    desactiverGabaritLegalDa();
    activerReferentielFormulaireDa();
    slot.replaceChildren(fragment);
    slot.closest(".lcdp-site-main")?.scrollTo?.({ top: 0 });
    options.onAffiche?.();
  }

  function construireConfigurationDa() {
    return {
      id: "formulaire-da-membre",
      reutiliserModeleChamp: true,
      ariaLabel: "Première demande de DA membre",
      titre: "Demande de DA",
      sousTitre: "La Clé du Parc",
      sousTitreClasse: "lcdp-box-formulaire__subtitle--accent",
      formClassName: "lcdp-box-formulaire--lecture",
      champs: [
        champLectureSeule("da-nom-membre", "nommembre", "Nom", "text", "Déjà renseigné"),
        champLectureSeule("da-prenom-membre", "prenommembre", "Prénom", "text", "Déjà renseigné"),
        champLectureSeule("da-email-membre", "emailmembre", "Adresse e-mail", "email", "Déjà renseigné"),
        champTexte("da-autoquali", "autoquali", "Vos trois qualités", true, "Vos trois qualités (100 caractères maximum)", "textarea", "text", 100),
        champTexte("da-autoloisir", "autoloisir", "Vos trois loisirs préférés", true, "Vos trois loisirs préférés (100 caractères maximum)", "textarea", "text", 100),
        champTexte("da-autonouschoisir", "autonouschoisir", "Pourquoi La Clé du Parc ?", true, "Votre motivation (100 caractères maximum)", "textarea", "text", 100),
        champEmailParrain(),
        champLectureSeule("da-iban", "iban", "IBAN", "text", "Numéro de l’IBAN"),
        champLectureSeule("da-swift", "swift", "BIC / SWIFT", "text", "Code BIC Swift"),
        champLectureSeule("da-rib", "rib", "Titulaire du RIB", "text", "Nom du titulaire sur le RIB"),
        champLectureSeule("da-adresse1", "adresse1", "Numéro et voie", "text", "Numéro et voie"),
        champLectureSeule("da-adresse2", "adresse2", "Code postal et ville", "text", "Code postal et ville"),
        champLectureSeule("da-adresse3", "adresse3", "Complément (facultatif)", "text", "Complément (facultatif)")
      ],
      boutons: [
        { id: "bouton-transmettre-da", type: "submit", label: "Transmettre ma demande de DA", style: "lcdp-button-primary lcdp-button--haut-etroit" },
        { id: "bouton-annuler-da", type: "button", label: "Annuler", style: "lcdp-button-secondary lcdp-button--haut-etroit" }
      ],
      noteHtml: `Ce formulaire est soumis au <a href="${construireUrlPublic(PAGE_REGLEMENT_APPLICATION)}" target="_blank" rel="noopener noreferrer">règlement de l’application</a>.`
    };
  }

  function champLectureSeule(id, name, label, type = "text", placeholder = "") {
    return {
      type,
      id,
      name,
      label,
      required: false,
      placeholder: placeholder || label
    };
  }

  function organiserFormulaireDa(form) {
    const sectionEtatCivil = creerSectionFormulaireDa(form, "État civil", "nommembre");

    if (sectionEtatCivil) {
      const wrapperNom = deplacerChampDansSectionDa(form, sectionEtatCivil, "nommembre");
      const wrapperPrenom = deplacerChampDansSectionDa(form, sectionEtatCivil, "prenommembre");
      ajouterActionModificationChampDa(form, wrapperNom, "nommembre", "Nom", "modifier-nom-da-membre", { etatCivil: true, autocomplete: "family-name" });
      ajouterActionModificationChampDa(form, wrapperPrenom, "prenommembre", "Prénom", "modifier-prenom-da-membre", { etatCivil: true, autocomplete: "given-name" });
      deplacerChampDansSectionDa(form, sectionEtatCivil, "emailmembre");
    }

    const sectionRemboursement = creerSectionFormulaireDa(form, "IBAN de remboursement", "iban", true);
    if (sectionRemboursement) {
      organiserChampCoordonneesDa(form, sectionRemboursement, "iban", "IBAN", true);
      organiserChampCoordonneesDa(form, sectionRemboursement, "swift", "BIC / SWIFT", false);
      organiserChampCoordonneesDa(form, sectionRemboursement, "rib", "Titulaire du RIB", false);
    }

    const sectionAdresseFacturation = creerSectionFormulaireDa(form, "Adresse de facturation", "adresse1", true);
    if (sectionAdresseFacturation) {
      organiserChampCoordonneesDa(form, sectionAdresseFacturation, "adresse1", "Numéro et voie", true, "address-line1");
      organiserChampCoordonneesDa(form, sectionAdresseFacturation, "adresse2", "Code postal et ville", true, "address-line2");
      organiserChampCoordonneesDa(form, sectionAdresseFacturation, "adresse3", "Complément (facultatif)", false, "address-line3");
    }

    configurerAdresseFacturationDa(form);
    obtenirChampEtatCivilMajDa(form);
    const bouton = form.querySelector("#bouton-transmettre-da");
    if (bouton) afficherLibelleTransmissionDa(bouton);
  }

  function organiserChampCoordonneesDa(form, section, name, label, required, autocomplete = "off") {
    const wrapper = deplacerChampDansSectionDa(form, section, name);
    const input = form.querySelector(`[name="${name}"]`);
    if (!wrapper || !input) return;

    input.setAttribute("aria-label", label);
    if (required) input.setAttribute("aria-required", "true");
    wrapper.querySelector("[data-lcdp-champ-label-zone]")?.remove();

    if (input.readOnly) {
      ajouterActionModificationChampDa(form, wrapper, name, label, "modifier-" + name + "-da-membre", { required, autocomplete });
    }
  }

  function afficherLibelleTransmissionDa(bouton) {
    const libelle = document.createElement("span");
    libelle.append("Transmettre ma", document.createElement("br"), "demande de DA");
    bouton.replaceChildren(libelle);
  }

  function configurerAdresseFacturationDa(form) {
    // Champs actuels et contrat API conservés : aucune écriture anticipée en base.
    const configuration = [
      ["adresse1", "address-line1", "Numéro et voie"],
      ["adresse2", "address-line2", "Code postal et ville"],
      ["adresse3", "address-line3", "Complément (facultatif)"]
    ];
    const champs = configuration.map(([name, autocomplete, placeholder], index) => {
      const input = form.querySelector(`[name="${name}"]`);
      if (!input) return null;
      input.autocomplete = autocomplete;
      input.placeholder = placeholder;
      if (input.readOnly) return null;
      input.enterKeyHint = index < 2 ? "next" : "done";
      return input;
    });
    // Entrée passe au champ suivant sans déclencher la transmission du formulaire.
    for (let index = 0; index < champs.length - 1; index++) {
      const champ = champs[index];
      const suivant = champs[index + 1];
      if (!champ || !suivant) continue;
      champ.addEventListener("keydown", event => {
        if (event.key !== "Enter") return;
        event.preventDefault();
        suivant.focus();
      });
      // Un autoremplissage éventuel ne doit jamais écraser le champ suivant.
      champ.addEventListener("change", () => {
        window.requestAnimationFrame(() => {
          if (champ.isConnected && document.activeElement === champ && champ.value.trim() && !suivant.value.trim()) {
            suivant.focus();
          }
        });
      });
    }
  }

  function creerSectionFormulaireDa(form, titre, nameReference, required = false) {
    const reference = trouverWrapperChampDa(form, nameReference);

    if (!reference || !reference.parentNode) return null;

    const section = document.createElement("section");
    section.className = "lcdp-box-formulaire__fields";

    if (titre) {
      const h3 = document.createElement("h3");
      h3.className = "lcdp-box-champ-formulaire__heading";
      h3.textContent = titre;
      if (required) {
        const etoile = document.createElement("span");
        etoile.className = "lcdp-box-champ-formulaire__required";
        etoile.textContent = "*";
        h3.appendChild(etoile);
      }
      section.appendChild(h3);
    }

    reference.parentNode.insertBefore(section, reference);

    return section;
  }

  function deplacerChampDansSectionDa(form, section, name) {
    const wrapper = trouverWrapperChampDa(form, name);

    if (!wrapper || !section || wrapper === section || section.contains(wrapper)) return wrapper || null;

    section.appendChild(wrapper);

    return wrapper;
  }

  function trouverWrapperChampDa(form, name) {
    const input = form.querySelector(`[name="${name}"]`);

    if (!input) return null;

    return (
      input.closest("[data-lcdp-box-champ-formulaire]") ||
      input.closest("[data-lcdp-champ-formulaire]") ||
      input.closest(".lcdp-box-champ-formulaire") ||
      input.closest(".lcdp-box-formulaire__champ") ||
      input.closest("label") ||
      input.parentElement
    );
  }

  function ajouterActionModificationChampDa(form, wrapper, name, label, boutonId, options = {}) {
    const input = form.querySelector(`[name="${name}"]`);
    const zoneControl = wrapper?.querySelector("[data-lcdp-champ-control]") || input?.parentNode;

    if (!input || !wrapper || !zoneControl || form.querySelector("#" + boutonId)) {
      return;
    }

    wrapper.classList.add("lcdp-box-champ-formulaire--modifiable");

    const bouton = document.createElement("button");
    bouton.id = boutonId;
    bouton.type = "button";
    bouton.className = "lcdp-box-champ-formulaire__action-edit";
    bouton.setAttribute("aria-label", "Modifier " + label.toLowerCase());
    bouton.title = "Modifier " + label.toLowerCase();
    bouton.innerHTML = `
      <svg class="lcdp-box-champ-formulaire__action-edit-icon" aria-hidden="true" viewBox="0 0 24 24" focusable="false">
        <path d="M4 16.8V20h3.2L17.9 9.3l-3.2-3.2L4 16.8Z"></path>
        <path d="M19.2 8 16 4.8l1.1-1.1a1.7 1.7 0 0 1 2.4 0l.8.8a1.7 1.7 0 0 1 0 2.4L19.2 8Z"></path>
      </svg>
    `;

    bouton.addEventListener("click", async (event) => {
      event.preventDefault();
      event.stopPropagation();

      const nouvelleValeur = await ouvrirDialogueModificationChampDa({
        label,
        name,
        value: input.value || "",
        required: options.required !== false,
        autocomplete: options.autocomplete || "off"
      });

      if (nouvelleValeur === null) {
        return;
      }

      input.value = nouvelleValeur;
      if (options.etatCivil) obtenirChampEtatCivilMajDa(form).value = "true";
    });

    zoneControl.appendChild(bouton);
  }

  async function ouvrirDialogueModificationChampDa(options) {
    const conteneur = document.createElement("div");
    const focusInitial = document.activeElement;
    let retirerDialogue = () => conteneur.remove();

    try {
      const fragment = await chargerFragmentObjet("/HTMLBASE/04-dialogue-champ.html");
      conteneur.appendChild(fragment);

      const dialogue = conteneur.querySelector("[data-lcdp-box-dialogue-champ]");
      const titre = conteneur.querySelector("[data-lcdp-dialogue-champ-title]");
      const formulaire = conteneur.querySelector("[data-lcdp-dialogue-champ-form]");
      const zoneContent = conteneur.querySelector("[data-lcdp-dialogue-champ-content]");
      const erreur = conteneur.querySelector("[data-lcdp-dialogue-champ-error]");
      const boutonFermer = conteneur.querySelector("[data-lcdp-dialogue-champ-close]");
      const boutonAnnuler = conteneur.querySelector("[data-lcdp-dialogue-champ-cancel]");

      if (!dialogue || !titre || !formulaire || !zoneContent || !erreur || !boutonFermer || !boutonAnnuler) {
        throw new Error("Structure dialogue champ incomplète.");
      }

      titre.textContent = "Modifier " + options.label.toLowerCase();

      const champFragment = await chargerFragmentObjet("/HTMLBASE/03-champ-formulaire.html");
      const champ = champFragment.querySelector("[data-lcdp-box-champ-formulaire]");
      const zoneLabel = champFragment.querySelector("[data-lcdp-champ-label-zone]");
      const zoneControl = champFragment.querySelector("[data-lcdp-champ-control]");

      if (!champ || !zoneLabel || !zoneControl) {
        throw new Error("Structure champ formulaire incomplète.");
      }

      const id = "da-modification-" + options.name;
      const label = document.createElement("label");
      label.className = "lcdp-box-champ-formulaire__label";
      label.setAttribute("for", id);
      label.textContent = options.label;

      const input = document.createElement("input");
      input.id = id;
      input.name = options.name;
      input.type = "text";
      input.required = options.required !== false;
      input.autocomplete = options.autocomplete || "off";
      input.value = options.value || "";

      if (/^adresse[123]$/.test(options.name)) {
        input.placeholder = options.label;
        input.setAttribute("aria-label", options.label);
        zoneLabel.remove();
      } else zoneLabel.appendChild(label);
      zoneControl.appendChild(input);
      zoneContent.appendChild(champFragment);

      return await new Promise((resolve) => {
        let resolu = false;

        function fermer(valeur) {
          if (resolu) return;
          resolu = true;
          retirerDialogue();
          resolve(valeur);
        }

        retirerDialogue = monterDialogueDa(conteneur, dialogue, focusInitial, () => fermer(null));
        boutonFermer.addEventListener("click", () => fermer(null));
        boutonAnnuler.addEventListener("click", () => fermer(null));

        // Aucun abandon implicite au clic hors du dialogue :
        // l'utilisateur doit utiliser Annuler, Fermer ou Valider.

        let informationEnCours=false;
        formulaire.addEventListener("submit", async (event) => {
          event.preventDefault();
          if(informationEnCours)return;

          const valeur = String(input.value || "").trim().replace(/\s+/g, " ");

          if (!valeur && options.required !== false) {
            informationEnCours=true;
            try{await afficherAlerteDa("Renseignez "+options.label+".",{profil:"information"});}
            finally{informationEnCours=false;if(input.isConnected)input.focus();}
            return;
          }

          erreur.hidden = true;
          erreur.textContent = "";
          fermer(valeur);
        });

        input.focus();
        input.select();
      });
    } catch (error) {
      retirerDialogue();
      throw error;
    }
  }

  function obtenirChampEtatCivilMajDa(form) {
    let input = form.querySelector('[name="etatcivilmaj"]');

    if (!input) {
      input = document.createElement("input");
      input.type = "hidden";
      input.name = "etatcivilmaj";
      input.value = "false";
      form.appendChild(input);
    }

    return input;
  }

  function champEmailParrain() {
    return {
      type: "email",
      id: "da-emailparrain",
      name: "emailparrain",
      label: "Qui est votre parrain La Clé du Parc ?",
      required: false,
      placeholder: "E-mail de votre parrain",
      autocomplete: "off",
      autocapitalize: "none",
      spellcheck: "false"
    };
  }

  function champTexte(id, name, label, required, placeholder, type = "text", inputmode = "text", maxlength = null) {
    const champ = {
      type,
      id,
      name,
      label,
      required,
      placeholder,
      inputmode
    };

    if (maxlength) {
      champ.maxlength = maxlength;
    }

    return champ;
  }

  function initialiserValeursFormulaireDa(form, membre, parrain) {
    remplirInput(form, "nommembre", membre.nommembre || "", true);
    remplirInput(form, "prenommembre", membre.prenommembre || "", true);
    remplirInput(form, "emailmembre", membre.emailmembre || "", true);
    remplirInput(form, "emailparrain", "", false);
    remplirInput(form, "autoquali", membre.autoquali || "", false);
    remplirInput(form, "autoloisir", membre.autoloisir || "", false);
    remplirInput(form, "autonouschoisir", membre.autonouschoisir || "", false);
    // Les coordonnées existantes restent en lecture, modifiables par le dialogue commun.
    for (const nom of ["iban", "swift", "rib", "adresse1", "adresse2", "adresse3"]) {
      const valeur = String(membre[nom] || "").trim();
      remplirInput(form, nom, valeur, valeur !== "");
    }

    ["autoquali", "autoloisir", "autonouschoisir"].forEach((name) => {
      const input = form.querySelector(`[name="${name}"]`);
      if (input) input.maxLength = 100;
    });


  }

  function remplirInput(form, name, value, readOnly) {
    const input = form.querySelector(`[name="${name}"]`);

    if (!input) return;

    input.value = value || "";

    input.readOnly = Boolean(readOnly);
    if (readOnly) input.setAttribute("aria-readonly", "true");
    else input.removeAttribute("aria-readonly");
  }

  function creerRoueAttenteDa() {
    const roue = document.createElement("div");
    roue.className = "lcdp-loading-spinner";
    roue.setAttribute("aria-hidden", "true");
    roue.innerHTML = `<svg class="lcdp-loading-spinner__track" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="16" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"></circle></svg><svg class="lcdp-loading-spinner__arc" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="16" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-dasharray="100" stroke-dashoffset="75"></circle></svg><span class="lcdp-loading-spinner__dot"></span>`;
    return roue;
  }

  function afficherAttenteTransmissionDa() {
    const attente = document.createElement("div");
    attente.className = "lcdp-attente-plein-ecran";
    attente.setAttribute("role", "status");
    attente.setAttribute("aria-label", "Transmission de votre demande de DA en cours");
    const roue = creerRoueAttenteDa();
    attente.appendChild(roue);
    const wrapper = document.querySelector(".lcdp-site-page.lcdp-app-wrapper");
    const inertInitial = wrapper?.inert;
    if (wrapper) wrapper.inert = true;
    document.body.appendChild(attente);
    return () => {
      if (!attente.isConnected) return;
      attente.remove();
      if (wrapper) wrapper.inert = inertInitial;
    };
  }

  async function transmettreDaDepuisFormulaire(form, options) {
    if (
      form.dataset.lcdpTransmissionDaEnCours ===
      "true"
    ) {
      return;
    }

    const payload = lirePayloadDa(form);
    const erreur = verifierPayloadDa(payload);

    if (erreur) {
      await afficherAlerteDa(erreur,{profil:"information"});
      return;
    }

    const confirmation = await afficherAlerteDa("Votre demande de DA est terminée ?", { mode: "confirmation", boutonOk: "Confirmer", sansCroix: true });
    if (!confirmation) return;

    const bouton =
      form.querySelector("button[type='submit']");

form.dataset.lcdpTransmissionDaEnCours =
      "true";

    if (bouton) {
      bouton.disabled = true;
      bouton.textContent = "Transmission...";
    }

    let transmissionReussie = false;
    const retirerAttenteDa = afficherAttenteTransmissionDa();

    try {
      const reponse = await fetchAvecDelai(ENDPOINT_DA_MEMBRE + "/transmettre", {
        method: "POST",
        credentials: "include",
        cache: "no-store",
        headers: {
          "Accept": "application/json",
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
      });

      const data = await reponse.json().catch(() => null);

      if (!reponse.ok || !data || !(data.ok === true || data.success === true)) {
        throw Object.assign(new Error(data?.message || "Impossible de transmettre votre demande de DA."),{information:Boolean(data && [400,403,409,410,422,429].includes(reponse.status))});
      }

      majContexte(options, {
        statuda: "encours",
        dateda: data.dateda || null,
        datenext: data.datenext || null,
        daactive: true
      });

      transmissionReussie = true;
      retirerAttenteDa();

      const confirmationLue = await afficherAlerteDa(
        "Merci pour votre demande. Nous vous tenons informé(e).",
        {
          profil: "information",
          titre: "Demande de DA envoyée",
          boutonOk: "Fermer",
          sansCroix: true
        }
      );

      if (confirmationLue === true) {
        // Ne pas réafficher la présentation DA pendant la navigation.
        afficherAttenteTransmissionDa();
        if (typeof options?.onTerminee === "function") {
          try {
            await Promise.resolve(options.onTerminee());
          } catch (erreur) {
            console.error("Actualisation après dépôt DA :", erreur);
          }
        }
        window.location.replace(construireUrlMembre(PAGE_MON_COMPTE));
      }
    } catch (error) {
      retirerAttenteDa();
      console.error("Transmission DA :", error);

      /*
       * Le bouton est rétabli avant l'Alert Box :
       * l'interface ne reste jamais figée sur « Transmission... ».
       */
      if (bouton && bouton.isConnected) {
        bouton.disabled = false;
        afficherLibelleTransmissionDa(bouton);
      }

      const message =
        error?.name === "AbortError"
          ? "La transmission n’a pas répondu dans le délai attendu. Vérifiez votre connexion puis réessayez."
          : error.message ||
            "Erreur technique. Merci de réessayer.";

      await afficherAlerteDa(message,{profil:error?.information===true?"information":"erreur"});
    } finally {
      retirerAttenteDa();
      delete form.dataset.lcdpTransmissionDaEnCours;

      if (
        !transmissionReussie &&
        bouton &&
        bouton.isConnected
      ) {
        bouton.disabled = false;
        afficherLibelleTransmissionDa(bouton);
      }
    }
  }

  async function fetchAvecDelai(
    url,
    options = {},
    delaiMs = 30000
  ) {
    const controller = new AbortController();
    let timeoutId = null;

    const promesseFetch = Promise.resolve().then(
      () =>
        fetch(url, {
          ...options,
          signal: controller.signal
        })
    );

    const promesseDelai = new Promise(
      (_resolve, reject) => {
        timeoutId = window.setTimeout(() => {
          controller.abort();

          const erreur = new Error(
            "Délai de réponse dépassé."
          );
          erreur.name = "AbortError";
          reject(erreur);
        }, delaiMs);
      }
    );

    try {
      /*
       * Promise.race impose le délai même si window.fetch est
       * intercepté et reste bloqué avant de lancer la requête native.
       */
      return await Promise.race([
        promesseFetch,
        promesseDelai
      ]);
    } finally {
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
      }
    }
  }

  function lirePayloadDa(form) {
    const etatcivilmaj = valeurChamp(form, "etatcivilmaj") === "true";

    return {
      etatcivilmaj,
      nommembre: etatcivilmaj ? valeurChamp(form, "nommembre") : "",
      prenommembre: etatcivilmaj ? valeurChamp(form, "prenommembre") : "",
      emailparrain: nettoyerEmail(valeurChamp(form, "emailparrain")),
      autoquali: valeurChamp(form, "autoquali"),
      autoloisir: valeurChamp(form, "autoloisir"),
      autonouschoisir: valeurChamp(form, "autonouschoisir"),
      iban: valeurChamp(form, "iban").replace(/\s+/g, "").toUpperCase(),
      swift: valeurChamp(form, "swift").replace(/\s+/g, "").toUpperCase(),
      rib: valeurChamp(form, "rib"),
      adresse1: valeurChamp(form, "adresse1"),
      adresse2: valeurChamp(form, "adresse2"),
      adresse3: valeurChamp(form, "adresse3"),
      regleapp_v1: true
    };
  }

  function valeurChamp(form, name) {
    return String(form.querySelector(`[name="${name}"]`)?.value || "").trim();
  }

  function caseCochee(form, name) {
    return form.querySelector(`[name="${name}"]`)?.checked === true;
  }

  function verifierPayloadDa(payload) {
    if (payload.emailparrain && !emailValide(payload.emailparrain)) return "L’adresse e-mail du parrain est invalide.";
    if (!payload.autoquali) return "Vos trois qualités sont obligatoires.";
    if (!payload.autoloisir) return "Vos trois loisirs sont obligatoires.";
    if (!payload.autonouschoisir) return "Pourquoi La Clé du Parc ? est obligatoire.";
    if (payload.autoquali.length > 100 || payload.autoloisir.length > 100 || payload.autonouschoisir.length > 100) return "Les champs limités ne doivent pas dépasser 100 caractères.";
    if (!payload.iban) return "L’IBAN de remboursement est obligatoire.";
    if (payload.iban && !/^[A-Z]{2}[0-9A-Z]{13,32}$/.test(payload.iban)) return "Votre IBAN est invalide. Corrigez-le dans ce formulaire.";
    if (payload.swift && !/^[A-Z0-9]{8}([A-Z0-9]{3})?$/.test(payload.swift)) return "Votre BIC / SWIFT est invalide. Corrigez-le dans ce formulaire.";
    if (!payload.adresse1) return "Renseignez le numéro et la voie de votre adresse de facturation.";
    if (!payload.adresse2) return "Renseignez le code postal et la ville de votre adresse de facturation.";

    return "";
  }

  function nettoyerEmail(value) {
    return String(value || "").trim().toLowerCase();
  }

  function emailValide(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || "").trim());
  }

  function attendreAffichageCommandeDa() {
    return new Promise(resolve => window.requestAnimationFrame(() => window.requestAnimationFrame(resolve)));
  }

  async function executerCommandeSortieDa(bouton, action) {
    if (!bouton || bouton.disabled) return;
    bouton.setAttribute("aria-busy", "true");
    bouton.disabled = true;
    bouton.setAttribute("aria-label", "Fermeture de la demande de DA");
    try {
      await attendreAffichageCommandeDa();
      await action();
    } finally {
      bouton.removeAttribute("aria-busy");
      bouton.removeAttribute("aria-label");
      bouton.disabled = false;
    }
  }

  async function demanderQuitterDa(event) {
    event.preventDefault();
    event.stopPropagation();
    await executerCommandeSortieDa(event.currentTarget, async () => {
      const ok = await afficherAlerteDa("Quitter ma demande de DA ?", { mode: "confirmation" });
      if (ok) fermerWorkflowDa();
    });
  }

  window.LCDP_ouvrirPremiereDaMembre = ouvrirPremiereDaMembre;
  window.LCDP_ouvrirPresentationDaMembre = ouvrirPresentationDaMembre;
})();