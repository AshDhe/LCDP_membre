(() => {
  "use strict";

  const config = window.SITE_CONFIG || {};
  const endpoint = String(config.workerConnexionCoachUrl || config.WORKER_CONNEXION_COACH_URL ||
    (typeof config.apiUrl === "function" ? config.apiUrl("connexion-coach-api") : "")).replace(/\/+$/, "");
  const construireUrl = (base, path) => String(base || "").replace(/\/+$/, "") + "/" + String(path || "").replace(/^\/+/, "");
  const espace = path => typeof config.coachUrl === "function" ? config.coachUrl(path) : construireUrl(config.coachBaseUrl || config.COACH_BASE, path);
  const publicUrl = path => typeof config.publicUrl === "function" ? config.publicUrl(path) : construireUrl(config.publicBaseUrl || config.PUBLIC_BASE, path);
  const objet = path => typeof config.objetUrl === "function" ? config.objetUrl(path) : construireUrl(config.objetBaseUrl || config.OBJET_BASE, path);
  const attente = document.getElementById("lcdp-accueil-attente");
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

  function masquerAttente() { attente.hidden = true; attente.style.display = "none"; }
  function rediriger() { window.location.replace(publicUrl("/ESPACE-PUBLIC/connexion-coach.html?source=accueil-coach&session=inactive")); }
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
    // Couleur COACH existante ; ne change pas la palette des boutons.
    const nav = slot.querySelector(".lcdp-box-bandeau-nav");
    if (nav) nav.style.backgroundColor = "var(--lcdp-color-coach)";
    await scriptUnique(espace("/ESPACE-COACH/box-menu-burger-coach.js") + "");
    if (typeof window.LCDP_initialiserMenuBurgerCoach !== "function") throw new Error("Burger COACH indisponible.");
    await window.LCDP_initialiserMenuBurgerCoach({ endpoint, urlEspace: espace, urlPublic: publicUrl, urlObjet: objet, ouvrirAlerte: alerte, redirection: rediriger });
  }
  async function footer() {
    const slot = document.getElementById("lcdp-footer-slot");
    slot.replaceChildren(await fragment(objet("/HTMLBASE/02-footer.html")));
    appliquerRoutes(slot);
  }
  function presenterCompte(session) {
    const el = document.getElementById("message-accueil-coach");
    const prenom = String(session.prenomcoach || session.prenom || "").trim().slice(0, 60);
    const span = document.createElement("span");
    span.textContent = prenom ? "Bonjour " + prenom : "Bonjour";
    span.style.fontWeight = "400"; // exactement comme MEMBRE
    el.replaceChildren(document.createTextNode("Votre compte La Clé du Parc"), document.createElement("br"), span);
    document.getElementById("mention-statut-membre").textContent = "ESPACE COACH";
  }

  async function afficherMenuCoach() {
    menu.replaceChildren(await fragment(objet("/HTMLBASE/02-menu-bouton.html")));
    const liste = menu.querySelector("[data-lcdp-menu-bouton-list]");
    if (!liste) throw new Error("Menu principal incomplet.");
    liste.classList.add("lcdp-accueil-actions");
    // Les pictogrammes sont ceux de accueil-membre.js, sans aucun dessin nouveau.
    const pictos = [
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" aria-hidden="true">
  <rect x="3" y="3" width="18" height="18" rx="4" ry="4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
  <rect x="7" y="7" width="2.3" height="2.3" rx="0.4" fill="currentColor"/>
  <rect x="10.85" y="7" width="2.3" height="2.3" rx="0.4" fill="currentColor"/>
  <rect x="14.7" y="7" width="2.3" height="2.3" rx="0.4" fill="currentColor"/>
  <rect x="7" y="10.85" width="2.3" height="2.3" rx="0.4" fill="currentColor"/>
  <rect x="10.85" y="10.85" width="2.3" height="2.3" rx="0.4" fill="currentColor"/>
  <rect x="14.7" y="10.85" width="2.3" height="2.3" rx="0.4" fill="currentColor"/>
  <rect x="7" y="14.7" width="2.3" height="2.3" rx="0.4" fill="currentColor"/>
  <rect x="10.85" y="14.7" width="2.3" height="2.3" rx="0.4" fill="currentColor"/>
  <rect x="14.7" y="14.7" width="2.3" height="2.3" rx="0.4" fill="currentColor"/>
</svg>`,
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" aria-hidden="true">
  <rect x="3" y="3" width="18" height="18" rx="4" ry="4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M8 8.5h8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M8 12h8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M8 15.5h8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`,
        '<img src="data:image/webp;base64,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" alt="" aria-hidden="true">'
      ];
    const actions = [
      { label: "PLANIFIER", classes: "lcdp-button-accueil-orange" },
      { label: "MES ACCÈS", classes: "lcdp-button-accueil-green" },
      { label: "MA CLÉ", classes: "lcdp-button-accueil-blue" }
    ];
    actions.forEach((action, index) => {
      const bouton = document.createElement("button");
      bouton.type = "button";
      bouton.className = "lcdp-button lcdp-button-accueil lcdp-accueil-picto " + action.classes;
      bouton.innerHTML = pictos[index];
      const libelle = document.createElement("span");
      libelle.textContent = action.label;
      bouton.append(libelle);
      bouton.addEventListener("click", () => alerte("La fonction « " + action.label + " » sera raccordée lors du développement de l’espace COACH.", { profil: "information" }));
      liste.append(bouton);
    });
  }

  async function demarrer() {
    if (!endpoint) { window.LCDP_echecAccueilCoach(); return; }
    try {
      const r = await fetch(endpoint + "/session", { credentials: "include", cache: "no-store", headers: { Accept: "application/json" } });
      if (r.status === 401) { rediriger(); return; }
      const session = await r.json().catch(() => null);
      if (!r.ok || session?.success !== true || !(session.idcoach || session.id)) throw new Error("Session COACH indisponible.");
      presenterCompte(session);
      const composants = [bandeau().catch(e => console.warn("Bandeau COACH :", e)), footer().catch(e => console.warn("Footer COACH :", e))];
      await afficherMenuCoach();
      await Promise.all(composants);
      contenu.hidden = false;
      contenu.setAttribute("aria-busy", "false");
      erreur.hidden = true;
      masquerAttente();
      // Aucun rendez-vous automatique à l’arrivée sur l’espace.
    } catch (e) {
      console.error("Accueil COACH :", e);
      masquerAttente();
      erreur.hidden = false;
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", demarrer, { once: true });
  else demarrer();
})();
