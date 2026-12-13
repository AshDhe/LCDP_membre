(() => {
  "use strict";
  const config = window.SITE_CONFIG || {};
  const endpoint = String(config.workerConnexionParcUrl || config.WORKER_CONNEXION_PARC_URL ||
    (typeof config.apiUrl === "function" ? config.apiUrl("connexion-parc-api") : "")).replace(/\/+$/, "");
  const construireUrl = (base, path) => String(base || "").replace(/\/+$/, "") + "/" + String(path || "").replace(/^\/+/, "");
  const espace = path => typeof config.parcUrl === "function" ? config.parcUrl(path) : construireUrl(config.parcBaseUrl || config.PARC_BASE, path);
  const publicUrl = path => typeof config.publicUrl === "function" ? config.publicUrl(path) : construireUrl(config.publicBaseUrl || config.PUBLIC_BASE, path);
  const objet = path => typeof config.objetUrl === "function" ? config.objetUrl(path) : construireUrl(config.objetBaseUrl || config.OBJET_BASE, path);
  const rubriques = Object.freeze({"parc":"Parc","publicite":"Publicité","benevolat":"Bénévolat","dfa":"DFA","galerie":"Galerie","presentation":"Présentation","frequentation":"Fréquentation","planning":"Planning","convention":"Convention","rdv":"RDV","reclamation":"Réclamation","sinistre":"Sinistre"});
  // Les droits se fondent sur la session retournée par le service Parc.
  const rubriquesDelegue = new Set(["parc", "frequentation", "planning", "presentation", "galerie"]);
  function peutAccederRubrique(session, type) {
    return session?.success === true && Boolean(session.idresp || session.id) &&
      Object.hasOwn(rubriques, type) &&
      (session.maitre === true || rubriquesDelegue.has(type));
  }
  function parcCourant(session) {
    if (session?.success !== true || !Array.isArray(session.parcs)) return null;
    const ids = new URLSearchParams(location.search).getAll("idparc");
    if (ids.length > 1) return null;
    return ids.length === 1 ? session.parcs.find(p => p.idparc === ids[0]) || null : session.parcs[0] || null;
  }
  function initialiserRetourAccueil(lien, parc) {
    if (!lien) return;
    lien.href = parc ? urlRubrique("parc", parc.idparc) : espace("/ESPACE-PARC/accueil-parc.html");
    lien.hidden = false;
  }
  // Le prénom affiché est celui du responsable du parc sélectionné.
  function prenomMaitre(session, idparc) {
    if (session?.success !== true) return "";
    const parcs = Array.isArray(session.parcs) ? session.parcs : [];
    const parc = idparc ? parcs.find(p => p.idparc === idparc) : parcs[0];
    const prenom = String((parc ? parc.responsable_prenom : session.responsable_prenom) ?? "").trim();
    return prenom || (session.maitre === true ? String(session.prenomresp ?? "").trim() : "");
  }
  async function ouvrirCompte(session, idparc) {
    if (session?.success !== true) {
      await alerte("Session Parc indisponible.", {profil:"information",titre:"Mon compte"});
      return;
    }
    if (session.maitre !== true) {
      const prenom = prenomMaitre(session,idparc);
      await alerte(prenom ? "Vous ne pouvez pas accéder au compte de " + prenom + "." : "Vous ne pouvez pas accéder au compte du responsable.", {profil:"information",titre:"Mon compte"});
      return;
    }
    const parcs = Array.isArray(session.parcs) ? session.parcs : [];
    const parc = idparc ? parcs.find(p=>p.idparc===idparc) : parcs[0];
    location.href = espace("/ESPACE-PARC/mes-informations-parc.html") + (parc ? "?idparc=" + encodeURIComponent(parc.idparc) : "");
  }
  function urlRubrique(type, idparc) {
    if (!Object.hasOwn(rubriques, type)) throw Error("Rubrique Parc inconnue.");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(idparc || ""))) throw Error("Parc non défini");
    if (type === "presentation") return publicUrl("/ESPACE-PUBLIC/fiche-parc.html") + "?idparc=" + encodeURIComponent(idparc) + "&contexte=parc";
    const page = type === "parc" ? "accueil-parc" : type + "-parc";
    return espace("/ESPACE-PARC/" + page + ".html") + "?idparc=" + encodeURIComponent(idparc);
  }
  const zoneAlerte = document.getElementById("lcdp-lightbox-slot");
  function rediriger() {
    const destination=publicUrl("/ESPACE-PUBLIC/connexion-parc.html?source=espace-parc&session=inactive");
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
    if (document.querySelector('script[data-lcdp-pro-script="burger-parc"]')) return;
    await new Promise((resolve, reject) => {
      const el = document.createElement("script");
      el.src = url; el.dataset.lcdpProScript = "burger-parc";
      el.onload = resolve; el.onerror = () => reject(new Error("Burger indisponible."));
      document.body.append(el);
    });
  }
  function appliquerRoutes(root) {
    root.querySelectorAll("[data-site-href]").forEach(el => {
      el.href = el.dataset.space === "parc" ? espace(el.dataset.siteHref) : publicUrl(el.dataset.siteHref);
    });
    root.querySelectorAll("[data-site-src]").forEach(el => {
      const chemin = el.dataset.siteSrc.replace(/^\/?OBJET\//, "/");
      el.src = objet(chemin);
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
  async function bandeau(session) {
    const slot = document.getElementById("lcdp-bandeau-slot");
    slot.replaceChildren(await fragment(espace("/ESPACE-PARC/box-bandeau-nav-parc.html")));
    appliquerRoutes(slot);
    const logo = slot.querySelector("[data-lcdp-retour]");
    initialiserRetourAccueil(logo, parcCourant(session));
    await scriptUnique(espace("/ESPACE-PARC/box-menu-burger-parc.js"));
    if (typeof window.LCDP_initialiserMenuBurgerParc !== "function") throw new Error("Burger PARC indisponible.");
    await window.LCDP_initialiserMenuBurgerParc({ endpoint, urlEspace: espace, urlPublic: publicUrl, urlObjet: objet, ouvrirAlerte: alerte, redirection: rediriger, ouvrirCompte, session });
  }
  async function footer() {
    const slot = document.getElementById("lcdp-footer-slot");
    slot.replaceChildren(await fragment(objet("/HTMLBASE/02-footer-parc.html")));
    appliquerRoutes(slot);
  }
  window.LCDP_navigationParc = Object.freeze({ endpoint, espace, publicUrl, objet, fragment, appliquerRoutes, alerte, bandeau, footer, rediriger, rubriques, urlRubrique, prenomMaitre, ouvrirCompte, peutAccederRubrique, parcCourant, initialiserRetourAccueil });
})();
