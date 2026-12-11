(() => {
  "use strict";

  const { endpoint, alerte, bandeau, footer, rediriger } = window.LCDP_navigationParc;
  const attente = document.getElementById("lcdp-accueil-attente");
  const contenu = document.getElementById("lcdp-accueil-contenu");
  const erreur = document.getElementById("lcdp-accueil-erreur");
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

  function masquerAttente() { attente.hidden = true; document.body.classList.remove("public-home--loading"); }
  function presenterCompte(d, parc) {
    const prenom = String(d.prenomresp || "").trim();
    document.getElementById("message-accueil-parc").textContent = prenom ? "Bonjour " + prenom : "Bonjour";
    const boutonCompte = document.querySelector('[data-lcdp-parc-action="compte"]');
    if (boutonCompte) {
      const chevron = boutonCompte.querySelector('span[aria-hidden="true"]');
      const libelle = window.LCDP_navigationParc.libelleCompte(d, parc?.idparc);
      if (d.maitre === true) {
        boutonCompte.replaceChildren(document.createTextNode(libelle + " "));
        if (chevron) boutonCompte.append(chevron);
      } else {
        const mention = document.createElement("span");
        mention.className = "lcdp-text-muted";
        mention.textContent = libelle;
        boutonCompte.replaceWith(mention);
      }
    }
    // Supprimer également l'ancienne mention si le navigateur conserve le HTML précédent.
    document.getElementById("nom-parc-accueil")?.remove();
    const titre = parc ? "Accueil " + parc.nom : "Accueil";
    document.title = titre + " - La Clé du Parc";
  }
  async function ouvrirCompteParc(session) {
    if (session?.success !== true || session.maitre !== true) return;
    const idparc = new URLSearchParams(location.search).get("idparc");
    const destination = window.LCDP_navigationParc.espace("/ESPACE-PARC/mes-informations-parc.html");
    location.href = destination + (idparc ? "?idparc=" + encodeURIComponent(idparc) : "");
  }
  function initialiserActionsParc(parc, session) {
    let enCours = false;
    contenu.querySelectorAll("[data-lcdp-parc-action]").forEach(bouton => {
      bouton.addEventListener("click", async () => {
        if (enCours) return;
        const action = bouton.dataset.lcdpParcAction;
        if (action === "rdv") { ouvrirRdvCal("crm"); return; }
        enCours = true;
        try {
          if (action === "compte") await ouvrirCompteParc(session);
          else if (Object.hasOwn(window.LCDP_navigationParc.rubriques, action)) {
            if (parc) location.href = window.LCDP_navigationParc.urlRubrique(action, parc.idparc);
            else await alerte("Parc non défini", { profil: "information", titre: bouton.textContent.trim() });
          }
        } finally { enCours = false; if (bouton.isConnected) bouton.focus(); }
      });
    });
  }

  async function demarrer() {
    document.getElementById("lcdp-accueil-reessayer")?.addEventListener("click", () => window.location.reload());
    if (!endpoint) { window.LCDP_echecAccueilParc(); return; }
    try {
      const r = await fetch(endpoint + "/session", { credentials: "include", cache: "no-store", headers: { Accept: "application/json" }, signal: AbortSignal.timeout(15000) });
      if (r.status === 401) { rediriger(); return; }
      const session = await r.json().catch(() => null);
      if (!r.ok || session?.success !== true || !(session.idresp || session.id)) throw new Error("Session PARC indisponible.");
      if(!Array.isArray(session.parcs))throw Error("Périmètre PARC indisponible.");
      const parcs=session.parcs;
      const demande=new URLSearchParams(location.search).get("idparc");
      const parc=demande?parcs.find(p=>p.idparc===demande):parcs[0];
      if(demande&&!parc){
        const destination=window.LCDP_navigationParc.espace("/ESPACE-PARC/accueil-parc.html");
        window.location.replace(destination+(parcs[0]?"?idparc="+encodeURIComponent(parcs[0].idparc):""));
        return;
      }
      presenterCompte(session,parc);
      const composants = [bandeau(session).catch(e => console.warn("Bandeau PARC :", e)), footer().catch(e => console.warn("Footer PARC :", e))];
      initialiserActionsParc(parc, session);
      await Promise.all(composants);
      contenu.hidden = false;
      contenu.setAttribute("aria-busy", "false");
      erreur.hidden = true;
      masquerAttente();
      // Aucun rendez-vous automatique à l’arrivée sur l’espace.
    } catch (e) {
      console.error("Accueil PARC :", e);
      masquerAttente();
      erreur.hidden = false;
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", demarrer, { once: true });
  else demarrer();
})();
