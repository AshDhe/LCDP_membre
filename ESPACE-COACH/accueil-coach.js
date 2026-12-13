(() => {
  "use strict";

  const config = window.SITE_CONFIG || {};
  const endpoint = String(config.workerConnexionCoachUrl || config.WORKER_CONNEXION_COACH_URL ||
    (typeof config.apiUrl === "function" ? config.apiUrl("connexion-coach-api") : "")).replace(/\/+$/, "");
  const construireUrl = (base, path) => String(base || "").replace(/\/+$/, "") + "/" + String(path || "").replace(/^\/+/, "");
  const espace = path => typeof config.coachUrl === "function" ? config.coachUrl(path) : construireUrl(config.coachBaseUrl || config.COACH_BASE, path);
  const publicUrl = path => typeof config.publicUrl === "function" ? config.publicUrl(path) : construireUrl(config.publicBaseUrl || config.PUBLIC_BASE, path);
  const objet = path => typeof config.objetUrl === "function" ? config.objetUrl(path) : construireUrl(config.objetBaseUrl || config.OBJET_BASE, path);
  const compte = document.getElementById("lcdp-mes-informations-slot");
  const attente = document.getElementById("lcdp-accueil-attente") || document.getElementById("lcdp-mon-compte-attente-initiale");
  const contenu = document.getElementById("lcdp-accueil-contenu");
  const erreur = document.getElementById("lcdp-accueil-erreur");
  const menu = document.getElementById("lcdp-menu-central-slot");
  const zoneAlerte = document.getElementById("lcdp-lightbox-slot");


  // Initialise Cal.com selon le chargeur officiel, avec espace de noms.
  const LCDP_CAL = {
    onboarding: "hugues-pavret-5dysvw/onboarding",
    crm: "hugues-pavret-5dysvw/crm"
  };
  const CAL_ORIGIN = "https://cal.com";
  let calPrepare = false;
  let cleOnboarding = "";
  let calendrierActif = "";
  function preparerCal() {
    if (calPrepare) return;
    // Chargeur Cal.com déjà utilisé dans la livraison précédente.
    ((C, A, L) => {
      const p = (a, ar) => { a.q.push(ar); };
      const d = C.document;
      C.Cal = C.Cal || function () {
        const cal = C.Cal, ar = arguments;
        if (!cal.loaded) {
          cal.ns = {};
          cal.q = cal.q || [];
          const script = d.createElement("script");
          script.src = A;
          d.head.appendChild(script);
          cal.loaded = true;
        }
        if (ar[0] === L) {
          const api = function () { p(api, arguments); };
          const namespace = ar[1];
          api.q = api.q || [];
          if (typeof namespace === "string") {
            cal.ns[namespace] = cal.ns[namespace] || api;
            p(cal.ns[namespace], ar);
            p(cal, ["initNamespace", namespace]);
          } else p(cal, ar);
          return;
        }
        p(cal, ar);
      };
    })(window, "https://app.cal.com/embed/embed.js", "init");
    window.Cal("init", "lcdp-rdv", { origin: CAL_ORIGIN });
    const cal = window.Cal?.ns?.["lcdp-rdv"];
    if (typeof cal === "function") {
      const confirmerReservation = (event) => {
        if (calendrierActif !== "onboarding" || !cleOnboarding) return;
        const info = event?.detail?.data || {};
        const slug = String(info?.eventType?.slug || info?.eventTypeSlug || "").toLowerCase();
        if (slug && slug !== "onboarding") return;
        try { localStorage.setItem(cleOnboarding, "reserve"); }
        catch (e) { console.warn("ONBOARDING : mémorisation non disponible", e); }
      };
      cal("on", { action: "bookingSuccessful", callback: confirmerReservation });
      cal("on", { action: "bookingSuccessfulV2", callback: confirmerReservation });
    }
    calPrepare = true;
  }
  function ouvrirRdvCal(type) {
    const lien = LCDP_CAL[type];
    if (!lien) return false;
    try {
      preparerCal();
      const cal = window.Cal?.ns?.["lcdp-rdv"];
      if (typeof cal !== "function") throw new Error("API Cal.com indisponible");
      calendrierActif = type;
      cal("modal", { calLink: lien, config: { layout: "month_view" } });
      return true;
    } catch (e) {
      console.error("Cal.com :", e);
      window.open(CAL_ORIGIN + "/" + lien, "_blank", "noopener,noreferrer");
      return false;
    }
  }
  window.LCDP_ouvrirRdvCal = ouvrirRdvCal;
  function afficherOnboardingInitial(session, espaceNom) {
    const identifiant = String(session.idresp || session.idcoach || session.id || "").trim();
    if (!identifiant) return;
    cleOnboarding = "lcdp:cal:onboarding:v2:" + espaceNom + ":" + identifiant;
    try { if (localStorage.getItem(cleOnboarding) === "reserve") return; }
    catch (e) { console.warn("ONBOARDING : mémorisation non disponible", e); }
    // Une simple ouverture ou fermeture n'enregistre plus de réservation.
    ouvrirRdvCal("onboarding");
  }

  function masquerAttente() {
    attente.hidden = true;
    document.body.classList.remove("public-home--loading");
    if (compte) {
      document.documentElement.classList.add("lcdp-compte-pret");
      document.body.classList.add("lcdp-compte-pret");
      attente.remove();
    }
  }
  function rediriger() {
    const destination=publicUrl("/ESPACE-PUBLIC/connexion-coach.html?source=" + (compte ? "mon-compte-coach" : "accueil-coach") + "&session=inactive");
    window.location.replace(window.LCDP_NAVIGATION_RETOUR?.connexionAvecRetour?.(destination)||destination);
  }
  async function fragment(url) {
    const r = await fetch(url, { credentials: "omit", cache: "no-cache" });
    if (!r.ok) throw new Error("Composant indisponible : " + url);
    const t = document.createElement("template");
    t.innerHTML = (await r.text()).trim();
    return t.content.cloneNode(true);
  }
  async function scriptUnique(url) {
    if (document.querySelector('script[data-lcdp-pro-script="burger-coach"]')) return;
    await new Promise((resolve, reject) => {
      const el = document.createElement("script");
      el.src = url; el.dataset.lcdpProScript = "burger-coach";
      el.onload = resolve; el.onerror = () => reject(new Error("Burger indisponible."));
      document.body.append(el);
    });
  }
  function appliquerRoutes(root) {
    root.querySelectorAll("[data-site-href]").forEach(el => {
      el.href = el.dataset.space === "coach" ? espace(el.dataset.siteHref) : publicUrl(el.dataset.siteHref);
    });
    root.querySelectorAll("[data-site-src]").forEach(el => {
      el.src = objet(el.dataset.siteSrc.replace(/^\/?OBJET\//, "/"));
    });
  }
  async function alerte(message, options = {}) {
    if (options.profil === "information") {
      try {
        zoneAlerte.replaceChildren(await fragment(objet("/HTMLBASE/02-dialogue-reference-information.html")));
        const dialogue = zoneAlerte.querySelector('[data-lcdp-dialogue-reference="information"]');
        const titre = zoneAlerte.querySelector("[data-lcdp-dialogue-titre]");
        const texte = zoneAlerte.querySelector("[data-lcdp-dialogue-message]");
        const bouton = zoneAlerte.querySelector('[data-lcdp-dialogue-action="compris"]');
        if (!dialogue || !titre || !texte || !bouton) throw new Error("Structure INFORMATION incomplète.");
        titre.textContent = options.titre || "Information";
        texte.textContent = message;
        bouton.textContent = "Fermer";
        await new Promise(resolve => {
          let termine = false;
          const fermer = () => {
            if (termine) return;
            termine = true;
            document.removeEventListener("keydown", clavier);
            zoneAlerte.replaceChildren();
            resolve();
          };
          const clavier = event => { if (event.key === "Escape") { event.preventDefault(); fermer(); } };
          bouton.addEventListener("click", fermer, { once: true });
          dialogue.addEventListener("click", event => { if (event.target === dialogue) fermer(); });
          document.addEventListener("keydown", clavier);
          titre.tabIndex = -1; titre.focus({preventScroll:true});
        });
      } catch (erreur) {
        zoneAlerte.replaceChildren();
        console.warn(erreur);
        window.alert(message);
      }
      return;
    }
    try {
      zoneAlerte.replaceChildren(await fragment(objet("/HTMLBASE/02-dialogue-reference-erreur.html")));
      const dialogue = zoneAlerte.querySelector('[data-lcdp-dialogue-reference="erreur"]');
      const titre = zoneAlerte.querySelector("[data-lcdp-dialogue-titre]");
      const texte = zoneAlerte.querySelector("[data-lcdp-dialogue-message]");
      const bouton = zoneAlerte.querySelector('[data-lcdp-dialogue-action="fermer"]');
      if (!dialogue || !titre || !texte || !bouton) throw new Error("Structure ERREUR incomplète.");
      titre.textContent = options.titre || "Erreur";
      texte.textContent = message;
      bouton.textContent = "Fermer";
      await new Promise(resolve => {
        let termine = false;
        const fermer = () => {
          if (termine) return;
          termine = true;
          document.removeEventListener("keydown", clavier);
          zoneAlerte.replaceChildren();
          resolve();
        };
        const clavier = event => {
          if (event.key === "Escape") { event.preventDefault(); fermer(); }
        };
        bouton.addEventListener("click", fermer, { once: true });
        dialogue.addEventListener("click", event => {
          if (event.target === dialogue) fermer();
        });
        document.addEventListener("keydown", clavier);
        titre.tabIndex = -1; titre.focus({preventScroll:true});
      });
    } catch (erreur) {
      zoneAlerte.replaceChildren();
      console.warn(erreur);
      window.alert(message);
    }
  }
  async function bandeau() {
    const slot = document.getElementById("lcdp-bandeau-slot");
    slot.replaceChildren(await fragment(espace("/ESPACE-COACH/box-bandeau-nav-coach.html")));
    appliquerRoutes(slot);
    await scriptUnique(espace("/ESPACE-COACH/box-menu-burger-coach.js") + "");
    if (typeof window.LCDP_initialiserMenuBurgerCoach !== "function") throw new Error("Burger COACH indisponible.");
    await window.LCDP_initialiserMenuBurgerCoach({ endpoint, urlEspace: espace, urlPublic: publicUrl, urlObjet: objet, ouvrirAlerte: alerte, redirection: rediriger });
  }
  async function footer() {
    const slot = document.getElementById("lcdp-footer-slot");
    slot.replaceChildren(await fragment(objet("/HTMLBASE/02-footer.html")));
    appliquerRoutes(slot);
    window.LCDP_initialiserFooterMentionsLegales?.();
  }
  function presenterCompte(session) {
    const el = document.getElementById("message-accueil-membre");
    const prenom = String(session.prenomcoach || session.prenom || "").trim().slice(0, 60);
    el.textContent = prenom ? "Bonjour " + prenom : "Bonjour";
    document.getElementById("mention-statut-membre").textContent = "ESPACE COACH";
  }

  function afficherMenuCoach() {
    appliquerRoutes(menu);
    menu.querySelectorAll("[data-lcdp-coach-action]").forEach(bouton => {
      bouton.addEventListener("click", () => {
        const label = bouton.querySelector(".public-home__action-label")?.textContent || "";
        alerte("La fonction « " + label + " » sera raccordée lors du développement de l’espace COACH.", { profil: "information" });
      });
    });
  }

  function afficherEtatCompteCoach(cle, data) {
    if (cle === "telephone_courant") {
      const libelles = {reconnu: "Téléphone reconnu", non_reconnu: "Téléphone non reconnu", non_applicable: "Connexion hors téléphone", indisponible: "Vérification indisponible"};
      return Object.hasOwn(libelles, data) ? libelles[data] : "Non disponible";
    }
    if (cle === "dateemailvalid" || cle === "dateoptin") {
      if (typeof data !== "string" || !Number.isFinite(Date.parse(data))) return "Non renseigné";
      const date = new Intl.DateTimeFormat("fr-FR", {dateStyle:"short", timeZone:"Europe/Paris"}).format(new Date(data));
      return cle === "dateoptin" ? "Enregistré le " + date : date;
    }
    if (typeof data === "boolean") {
      if (cle === "telephone_confirme") return data ? "Authentifié" : "Non authentifié";
      return data ? "Configuré" : "Non configuré";
    }
    return typeof data === "string" && data.trim() ? data.trim() : "Non renseigné";
  }

  function afficherInformationsCoach(session) {
    document.getElementById("mention-statut-membre").textContent = "ESPACE COACH";
    const sections = [
      ["Mes informations", [["Nom", "nomcoach"], ["Prénom", "prenomcoach"], ["Activité", "metiercoach"], ["Spécialités", "specialites"], ["Département", "dptmtcoach"], ["Adresse", "adressecoach"], ["Compte activé le", "dateemailvalid"]]],
      ["Sécurité du compte", [["Adresse e-mail", "emailcoach"], ["Téléphone", "telcoach"], ["Code d’accès (CODA)", "coda_configure"], ["Code de récupération (CODR)", "codr_configure"], ["Authentification du téléphone", "telephone_confirme"], ["Téléphone utilisé", "telephone_courant"], ["Consentement à la géolocalisation", "dateoptin"]]]
    ];
    for (const [titre, champs] of sections) {
      const section = document.createElement("section");
      section.className = "lcdp-box-formulaire";
      const heading = document.createElement("h2");
      heading.className = "lcdp-box-formulaire__title";
      heading.textContent = titre;
      const fields = document.createElement("div");
      fields.className = "lcdp-box-formulaire__fields";
      for (const [libelle, cle] of champs) {
        const ligne = document.createElement("div");
        ligne.className = "lcdp-box-champ-formulaire";
        const zone = document.createElement("div");
        zone.className = "lcdp-box-champ-formulaire__label-zone";
        const label = document.createElement("span");
        label.className = "lcdp-box-champ-formulaire__label";
        label.textContent = libelle;
        const control = document.createElement("div");
        control.className = "lcdp-box-champ-formulaire__control";
        const valeur = document.createElement("span");
        valeur.className = "lcdp-box-champ-formulaire__lecture";
        const data = session[cle];
        valeur.textContent = Object.hasOwn(session, cle) ? afficherEtatCompteCoach(cle, data) : "Non disponible";
        zone.append(label);
        control.append(valeur);
        if (cle === "adressecoach" && Object.hasOwn(session, cle)) ajouterEditionAdresse(control, valeur, data);
        ligne.append(zone, control);
        fields.append(ligne);
      }
      section.append(heading, fields);
      if (titre === "Sécurité du compte") {
        const actions = document.createElement("div");
        actions.className = "lcdp-box-formulaire__actions";
        const lien = document.createElement("a");
        lien.className = "lcdp-button lcdp-button-secondary";
        lien.href = espace("/ESPACE-COACH/mdp-perdu-coach.html");
        lien.textContent = "Réinitialiser mon mot de passe";
        actions.append(lien);
        section.append(actions);
      }
      compte.append(section);
    }
  }

  function ajouterEditionAdresse(control, valeur, adresse) {
    const bouton = document.createElement("button");
    bouton.type = "button";
    bouton.className = "lcdp-button lcdp-button-secondary";
    bouton.textContent = "Modifier";
    const form = document.createElement("form");
    form.hidden = true;
    form.className = "lcdp-box-formulaire__fields";
    const input = document.createElement("input");
    input.type = "text";
    input.name = "adresse";
    input.autocomplete = "street-address";
    input.maxLength = 180;
    input.setAttribute("aria-label", "Adresse");
    const actions = document.createElement("div");
    actions.className = "lcdp-box-formulaire__actions";
    const enregistrer = document.createElement("button");
    enregistrer.type = "submit";
    enregistrer.className = "lcdp-button lcdp-button-primary";
    enregistrer.textContent = "Enregistrer";
    const annuler = document.createElement("button");
    annuler.type = "button";
    annuler.className = "lcdp-button lcdp-button-secondary";
    annuler.textContent = "Annuler";
    const message = document.createElement("p");
    message.className = "lcdp-box-formulaire__note";
    message.setAttribute("role", "status");
    actions.append(enregistrer, annuler);
    form.append(input, actions, message);
    control.append(bouton, form);
    let actuelle = typeof adresse === "string" ? adresse : "";
    const fermer = () => { form.hidden = true; bouton.hidden = false; valeur.hidden = false; bouton.focus(); };
    bouton.addEventListener("click", () => {
      input.value = actuelle;
      message.textContent = "";
      valeur.hidden = true;
      bouton.hidden = true;
      form.hidden = false;
      input.focus();
    });
    annuler.addEventListener("click", fermer);
    form.addEventListener("submit", async event => {
      event.preventDefault();
      if (enregistrer.disabled) return;
      enregistrer.disabled = annuler.disabled = input.disabled = true;
      message.textContent = "Enregistrement…";
      try {
        const r = await fetch(endpoint + "/adresse", {
          method: "POST", credentials: "include", cache: "no-store",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({ adresse: input.value.trim() }), signal: AbortSignal.timeout(15000)
        });
        if (r.status === 401) { rediriger(); return; }
        const data = await r.json().catch(() => null);
        if (!r.ok || data?.success !== true || !(data.adressecoach === null || typeof data.adressecoach === "string"))
          throw Error(data?.message || "La modification de l’adresse n’est pas confirmée.");
        actuelle = data.adressecoach || "";
        valeur.textContent = actuelle || "Non renseigné";
        fermer();
        await alerte("Votre adresse est enregistrée.", { profil: "information" });
      } catch (e) {
        message.textContent = e.message || "Enregistrement indisponible.";
      } finally {
        enregistrer.disabled = annuler.disabled = input.disabled = false;
      }
    });
  }

  async function demarrer() {
    document.getElementById("lcdp-accueil-reessayer")?.addEventListener("click", () => window.location.reload());
    const lienCompte = document.getElementById("lien-mon-compte-coach");
    if (lienCompte) lienCompte.href = espace("/ESPACE-COACH/mes-informations-coach.html");
    if (!endpoint) { masquerAttente(); erreur.hidden = false; return; }
    try {
      const r = await fetch(endpoint + "/session", { credentials: "include", cache: "no-store", headers: { Accept: "application/json" }, signal: AbortSignal.timeout(15000) });
      if (r.status === 401) { rediriger(); return; }
      const session = await r.json().catch(() => null);
      if (!r.ok || session?.success !== true || session.connected === false || !(session.idcoach || session.id)) throw new Error("Session COACH indisponible.");
      if (compte) {
        await window.LCDP_compteRessources?.styles;
        afficherInformationsCoach(session);
        await Promise.all([bandeau(), footer()]);
      } else {
        presenterCompte(session);
        const composants = [bandeau().catch(e => console.warn("Bandeau COACH :", e)), footer().catch(e => console.warn("Footer COACH :", e))];
        afficherMenuCoach();
        await Promise.all(composants);
      }
      contenu.hidden = false;
      contenu.setAttribute("aria-busy", "false");
      erreur.hidden = true;
      masquerAttente();
      window.clearTimeout(window.LCDP_delaiAccueilCoach);
      // Aucun rendez-vous automatique à l’arrivée sur l’espace.
    } catch (e) {
      console.error("Accueil COACH :", e);
      masquerAttente();
      erreur.hidden = false;
      window.clearTimeout(window.LCDP_delaiAccueilCoach);
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", demarrer, { once: true });
  else demarrer();
})();
