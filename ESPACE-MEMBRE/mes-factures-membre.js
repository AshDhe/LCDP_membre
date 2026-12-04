(() => {
  "use strict";

  const CONFIG_PAGE = window.SITE_CONFIG || {};
  const PAGE_CONNEXION_MEMBRE = urlPublic("/ESPACE-PUBLIC/connexion-membre.html");

  const ENDPOINT_FACTUPAIEMENT = construireEndpointApi(
    "workerFactuPaiementUrl",
    "WORKER_FACTUPAIEMENT_URL",
    "factupaiement-api"
  );

  const ENDPOINT_AVOIR_ABO = construireEndpointApi(
    "workerAvoirAboUrl",
    "WORKER_AVOIR_ABO_URL",
    "avoir-abo-api"
  );

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialiserPage, { once: true });
  } else {
    initialiserPage();
  }

  async function initialiserPage() {
    try {
      await Promise.all([initialiserBandeau(), initialiserFooter()]);
      const [abonnement, boutique, modeles] = await Promise.all([
        initialiserOngletsFactures(), initialiserOngletsBoutique(), chargerModelesFinanciers()
      ]);
      const [aboDocs, aboCash, accDocs, accCash] = await Promise.all([
        initialiserListe(abonnement.zones.factures, "Factures et avoirs abonnements", modeles),
        initialiserListe(abonnement.zones.paiements, "Paiements et remboursements abonnements", modeles),
        initialiserListe(boutique.zones.factures, "Factures et avoirs boutique", modeles),
        initialiserListe(boutique.zones.paiements, "Paiements et remboursements boutique", modeles)
      ]);
      if (!ENDPOINT_FACTUPAIEMENT) throw new Error("Le service facturation n’est pas configuré.");
      const data = await lireApi(ENDPOINT_FACTUPAIEMENT + "/mes-factures");
      const documents = construireLignesDocuments(data);
      let operations = [];
      let erreurCash = "";
      if (Array.isArray(data.mouvements)) {
        operations = construireMouvements(data.mouvements, documents);
      } else {
        operations = construireEncaissements(data, documents);
        try {
          if (!ENDPOINT_AVOIR_ABO) throw new Error("Le service des avoirs n’est pas configuré.");
          const remboursements = await lireApi(ENDPOINT_AVOIR_ABO + "/mes-remboursements");
          operations.push(...construireRemboursements(remboursements, documents));
        } catch (error) {
          erreurCash = String(error?.message || error);
        }
      }
      // Une seule année pilote les quatre listes.
      const anneeCourante = anneeDocument(new Date());
      const anneeMin = [...documents, ...operations].reduce((min, d) => {
        const a = anneeDocument(d.date);
        return a === null ? min : Math.min(min, a);
      }, anneeCourante);
      const vide = "Aucun document actuellement";

      await initialiserNavigationAnnees(anneeCourante, anneeMin, annee => {
        const deAnnee = d => {
          const a = anneeDocument(d.date);
          // Conserver les pièces non datées dans la vue initiale, sans leur inventer une date.
          return a === annee || (a === null && annee === anneeCourante);
        };
        const docs = documents.filter(deAnnee);
        const cash = operations.filter(deAnnee);
        aboDocs.afficher(docs.filter(d => d.nature === "ABO"), vide);
        accDocs.afficher(docs.filter(d => d.nature === "ACC"), vide);
        aboCash.afficher(cash.filter(d => d.nature === "ABO"), vide, erreurCash);
        accCash.afficher(cash.filter(d => d.nature === "ACC"), vide);
      });
    } catch (error) {
      console.error("Erreur Mes factures membre :", error);
      window.LCDP_terminerAttentePageMembre?.();
      await afficherAlerte(String(error?.message || error || "Erreur de chargement."));
    } finally {
      window.LCDP_terminerAttentePageMembre?.();
    }
  }

  function anneeDocument(valeur) {
    if (!valeur) return null;
    const date = new Date(valeur);
    if (!Number.isFinite(date.getTime())) return null;
    return Number(new Intl.DateTimeFormat("fr-FR", {
      timeZone: "Europe/Paris", year: "numeric"
    }).format(date));
  }

  async function initialiserNavigationAnnees(anneeCourante, anneeMin, afficher) {
    const slot = document.getElementById("lcdp-mes-factures-annee-slot");
    if (!slot) throw new Error("Slot navigation annuelle introuvable.");
    slot.replaceChildren(await chargerFragmentObjet("/HTMLBASE/01-navigation-droite-gauche.html?v=20261204-v1"));
    const racine = slot.querySelector("[data-lcdp-navigation-droite-gauche]");
    const gauche = slot.querySelector("[data-lcdp-navigation-gauche]");
    const droite = slot.querySelector("[data-lcdp-navigation-droite]");
    const valeur = slot.querySelector("[data-lcdp-navigation-valeur]");
    if (!racine || !gauche || !droite || !valeur) throw new Error("Navigation annuelle incomplète.");

    racine.setAttribute("aria-label", "Navigation par année");
    let annee = anneeCourante;
    function actualiser() {
      const focus = document.activeElement;
      valeur.textContent = String(annee);
      gauche.setAttribute("aria-label", "Afficher " + (annee + 1));
      droite.setAttribute("aria-label", "Afficher " + (annee - 1));
      gauche.hidden = annee >= anneeCourante;
      droite.hidden = annee <= anneeMin;
      afficher(annee);
      if ((focus === gauche && gauche.hidden) || (focus === droite && droite.hidden)) valeur.focus();
    }
    gauche.addEventListener("click", () => {
      if (annee < anneeCourante) { annee += 1; actualiser(); }
    });
    droite.addEventListener("click", () => {
      if (annee > anneeMin) { annee -= 1; actualiser(); }
    });
    actualiser();
  }

  async function initialiserOngletsFactures() {
    return initialiserNavigationDocuments(
      "lcdp-mes-factures-membre-slot", "lcdp-mes-factures", "Abonnements"
    );
  }

  async function initialiserOngletsBoutique() {
    return initialiserNavigationDocuments(
      "lcdp-mes-factures-boutique-slot", "lcdp-mes-factures-boutique", "Boutique"
    );
  }

  async function initialiserNavigationDocuments(slotId, idPrefix, rubrique) {
    const slot = document.getElementById(slotId);
    if (!slot) throw new Error("Slot " + rubrique + " introuvable.");
    if (!window.LCDP_WRAPER_ONGLETS) {
      throw new Error("Objet générique onglets indisponible.");
    }

    slot.replaceChildren(await chargerFragmentObjet("/HTMLBASE/05-wraper-onglets.html"));
    const racine = slot.querySelector("[data-lcdp-wraper-onglets]");
    if (!racine) throw new Error("Objet onglets introuvable.");

    const controleur = window.LCDP_WRAPER_ONGLETS.initialiser({
      racine,
      idPrefix,
      ariaLabel: "Navigation " + rubrique,
      navigationAriaLabel: "Documents " + rubrique,
      actif: "factures",
      onglets: [
        { key: "factures", label: "Facture / Avoir" },
        { key: "paiements", label: "Paiement / Remboursement" }
      ]
    });

    return controleur;
  }

  // LISTE CARD mutualisée : un mouvement financier ou document par card.
  async function initialiserListe(zone, ariaLabel, modeles) {
    if (!zone) throw new Error("Zone de liste introuvable.");
    zone.replaceChildren(await chargerFragmentObjet("/HTMLBASE/04-liste-card.html"));
    const racine = zone.querySelector("[data-lcdp-box-liste-card]");
    if (!racine) throw new Error("Objet liste card indisponible.");
    racine.setAttribute("aria-label", ariaLabel);
    const liste = racine.querySelector("[data-lcdp-liste-card-list]");
    const message = racine.querySelector("[data-lcdp-liste-card-message]");
    if (!liste || !message) throw new Error("Structure liste card incomplète.");
    message.setAttribute("role", "status");
    return {
      afficher(lignes, vide, erreur = "") {
        liste.replaceChildren(...lignes.slice().sort(comparerDate).map(d => remplirCardFinanciere(d, modeles)));
        message.hidden = lignes.length > 0 && !erreur;
        message.textContent = erreur || (lignes.length ? "" : vide);
      }
    };
  }

  function comparerDate(a, b) {
    const dateA = Date.parse(a.date || "") || 0;
    const dateB = Date.parse(b.date || "") || 0;
    return dateB - dateA || String(b.numeroDocument || "").localeCompare(String(a.numeroDocument || ""));
  }

  function natureDocument(d) {
    return String(d?.nature || "").toUpperCase() === "ACC" ? "ACC" : "ABO";
  }

  function construireLignesDocuments(data) {
    const docs = Array.isArray(data.documents) ? data.documents :
      (Array.isArray(data.factures) ? data.factures : []).map(f => ({
        ...f, typeDocument: "facture", numeroDocument: f.numeroFacture, dateDocument: f.datefacture
      }));
    return docs.filter(d => d && ["facture", "avoir"].includes(d.typeDocument)).map(d => ({
      ...d, typeCard: d.typeDocument,
      nature: natureDocument(d),
      date: d.dateEmission || d.dateDocument || "",
      montant: nombreOuNull(d.montantTtc),
      document: d
    }));
  }

  function trouverFacture(documents, orderid) {
    return documents.find(d => d.typeDocument === "facture" && d.orderid === orderid);
  }

  function trouverAvoir(documents, idavoir) {
    return documents.find(d => d.typeDocument === "avoir" && d.idavoir === idavoir);
  }

  function construireMouvements(mouvements, documents) {
    return mouvements.flatMap(m => {
      if (!["cash-in", "cash-out"].includes(m.typeCard)) return [];
      const montant = nombreOuNull(m.montant);
      if (!(montant > 0)) return [];
      const facture = trouverFacture(documents, m.orderid);
      const avoir = m.typeCard === "cash-out" ? trouverAvoir(documents, m.idavoir) : null;
      const doc = m.typeCard === "cash-out" ? avoir : facture;
      return [{ ...m, nature: natureDocument(m), montant, document: doc?.document,
        numeroDocument: doc?.numeroDocument || m.numeroDocument || "",
        numeroFacture: facture?.numeroDocument || m.numeroFacture || "",
        referenceDocument: doc?.referenceDocument || m.referenceDocument || "",
        referenceFacture: facture?.referenceDocument || m.referenceFacture || "",
        date: m.date || "" }];
    });
  }

  function construireEncaissements(data, documents) {
    const lignes = [];
    for (const abo of Array.isArray(data.paiements) ? data.paiements : []) {
      const facture = trouverFacture(documents, abo.orderid);
      // Une échéance prévue n'est pas une date d'encaissement.
      // Les dates de paiement effectif proviennent exclusivement du service financier.
      if (!facture || facture.etat !== "emise") continue;
      for (let n = 1; n <= 3; n++) {
        if (String(abo["etatmois" + n]).toLowerCase() !== "paye") continue;
        const montant = nombreOuNull(abo["valmois" + n]);
        if (!(montant > 0)) continue;
        lignes.push({ typeCard: "cash-in", nature: facture.nature, montant,
          date: abo["datepaiement" + n] || "",
          numeroDocument: facture.numeroDocument, numeroFacture: facture.numeroDocument,
          referenceDocument: facture.referenceDocument, referenceFacture: facture.referenceDocument,
          document: facture.document });
      }
    }
    return lignes;
  }

  function construireRemboursements(data, documents) {
    const lignes = [];
    for (const ligne of Array.isArray(data.remboursements) ? data.remboursements : []) {
      const montant = -(nombreOuNull(ligne.net) ?? 0);
      if (ligne.statutremboursement !== "paye" || !ligne.paiement || !(montant > 0)) continue;
      const avoir = trouverAvoir(documents, ligne.idavoir);
      const facture = trouverFacture(documents, ligne.orderid);
      if (!avoir || avoir.etat !== "emise") continue;
      lignes.push({ typeCard: "cash-out", nature: avoir.nature, montant,
        date: ligne.paiement, numeroDocument: avoir.numeroDocument,
        numeroFacture: facture?.numeroDocument,
        referenceDocument: avoir.referenceDocument, referenceFacture: facture?.referenceDocument,
        document: avoir.document });
    }
    return lignes;
  }

  async function chargerModelesFinanciers() {
    const objets = {
      facture: "04-card-facture-liste.html",
      avoir: "04-card-avoir.html",
      "cash-in": "04-card-cash-in.html",
      "cash-out": "04-card-cash-out.html"
    };
    return Object.fromEntries(await Promise.all(Object.entries(objets).map(async ([type, fichier]) => {
      const fragment = await chargerFragmentObjet("/HTMLBASE/" + fichier + "?v=20261204-v1");
      if (!fragment.querySelector('[data-lcdp-financier-card="' + type + '"]')) {
        throw new Error("Objet financier introuvable : " + fichier);
      }
      return [type, fragment];
    })));
  }

  function remplirCardFinanciere(d, modeles) {
    const card = modeles[d.typeCard]?.cloneNode(true);
    if (!card) throw new Error("Objet financier non reconnu.");
    const estMouvement = d.typeCard.startsWith("cash-");
    const numero = d.referenceDocument || "Référence non attribuée";
    card.querySelector("[data-lcdp-financier-card-reference]").textContent = numero;
    const date = d.date && Number.isFinite(Date.parse(d.date)) ? formaterDate(d.date) : "Date non renseignée";
    card.querySelector("[data-lcdp-financier-card-detail]").textContent = d.nature + " · " + date;
    card.querySelector("[data-lcdp-financier-card-montant]").textContent =
      formaterMontant(d.montant) + (!estMouvement && d.montant !== null ? " TTC" : "");
    const ligneFacture = card.querySelector("[data-lcdp-financier-card-facture-ligne]");
    if (ligneFacture) {
      ligneFacture.hidden = !d.referenceFacture;
      ligneFacture.querySelector("[data-lcdp-financier-card-facture]").textContent = d.referenceFacture || "";
    }
    initialiserLienDocumentArchive(card.querySelector("[data-lcdp-financier-card-voir]"), d.document);
    return card;
  }

  function initialiserLienDocumentArchive(lien, d) {
    if (!lien || !d || d.documentDisponible !== true) return;
    const avoir = d.typeDocument === "avoir";
    const id = avoir ? d.idavoir : d.orderid;
    if (!id) return;
    lien.href = urlMembre("/ESPACE-MEMBRE/" + (avoir ? "avoir-abonnement.html?idavoir=" : "facture-abonnement.html?orderid=") + encodeURIComponent(id));
    lien.hidden = false;
    lien.addEventListener("click", event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      ouvrirArchiveFinanciere(avoir ? "avoir" : "facture", id, lien).catch(gererErreurDocument);
    });
    lien.setAttribute("aria-label", "Voir " + (avoir ? "l’avoir" : "la facture") + (d.referenceDocument ? " " + d.referenceDocument : ""));
  }

  let archiveFinanciereEnCours=false;
  function ouvrirParcoursFinancier(id, libelle) {
    const main = document.querySelector(".lcdp-site-page > .lcdp-site-main");
    const page = document.getElementById("lcdp-mes-factures-page");
    const section = document.getElementById("lcdp-mes-factures-archive");
    const contenu = document.getElementById(id);
    if (!main || !page || !section || !contenu || !section.hidden) return null;
    const retourFocus = document.activeElement;
    const ancienScroll = main.scrollTop;
    section.setAttribute("aria-label", libelle);
    page.hidden = true;
    section.hidden = false;
    main.scrollTop = 0;
    let ferme = false;
    return { contenu, fermer() {
      if (ferme) return;
      ferme = true;
      contenu.replaceChildren();
      section.hidden = true;
      page.hidden = false;
      main.scrollTop = ancienScroll;
      if (retourFocus?.isConnected) retourFocus.focus();
    }};
  }

  async function ouvrirArchiveFinanciere(type,id,lien) {
    if(archiveFinanciereEnCours||document.querySelector("[data-lcdp-document-financier]"))return;
    if(!window.LCDP_DOCUMENT_FINANCIER)throw Error("Objet financier indisponible.");
    if(!ENDPOINT_FACTUPAIEMENT)throw Error("Service de facturation indisponible.");
    archiveFinanciereEnCours=true;
    lien?.setAttribute("aria-busy","true");
    const attente = document.getElementById("lcdp-mes-factures-attente-archive");
    if (attente) attente.hidden = false;
    try{
      const url=ENDPOINT_FACTUPAIEMENT+(type==="avoir"?"/avoir-document?idavoir=":"/facture-document?orderid=")+encodeURIComponent(id);
      const [reponse,fragment,asso,destinataire,prix,champ,prestations,paiement]=await Promise.all([
        fetch(url,{credentials:"include",cache:"no-store",signal:AbortSignal.timeout(15000),headers:{Accept:"text/html"}}),
        chargerFragmentObjet("/HTMLBASE/04-document-"+type+".html?v=20261204-facture-blocs-v2"),
        chargerFragmentObjet("/HTMLBASE/04-card-asso.html?v=20261204-coordonnees-v4"),
        chargerFragmentObjet("/HTMLBASE/04-card-donateur.html"),
        chargerFragmentObjet("/HTMLBASE/04-card-prix.html"),
        chargerFragmentObjet("/HTMLBASE/03-champ-formulaire.html"),
        type==="facture"?chargerFragmentObjet("/HTMLBASE/04-card-abo-souscrit.html?v=20261203-card-abo-v3"):Promise.resolve(null),
        type==="facture"?chargerFragmentObjet("/HTMLBASE/04-card-paiement.html?v=20261203-cartes-produits-v2"):Promise.resolve(null)
      ]);
      if(reponse.status===401){redirigerConnexion();return;}
      if(!reponse.ok||!/^text\/html\b/i.test(reponse.headers.get("Content-Type")||""))throw Error("Document archivé indisponible.");
      const html=await reponse.text();
      const parcours=ouvrirParcoursFinancier("lcdp-document-financier-contenu",type==="avoir"?"Avoir":"Facture");
      if(!parcours)throw Error("Parcours de consultation indisponible.");
      try{await window.LCDP_DOCUMENT_FINANCIER.ouvrir({html,type,fragment,cards:{asso,destinataire,prix,champ,prestations,paiement},parcours,afficherErreur:afficherAlerte});}
      catch(e){parcours.fermer();throw e;}
    }finally{
      if (attente) attente.hidden = true;
      archiveFinanciereEnCours=false;lien?.removeAttribute("aria-busy");
    }
  }

  async function lireApi(url) {
    const response = await fetch(url, {
      method: "GET",
      credentials: "include",
      cache: "no-store",
      headers: { Accept: "application/json" }
    });
    const data = await response.json().catch(() => null);

    if (response.status === 401) {
      redirigerConnexion();
      throw new Error("Session membre inactive.");
    }

    if (!response.ok || !data || !(data.ok === true || data.success === true)) {
      throw new Error(data?.message || data?.error || "Impossible de charger les données.");
    }

    return data;
  }

  function gererErreurDocument(error) {
    console.error("Erreur ouverture document :", error);
    afficherAlerte(error?.message || "Impossible d'ouvrir le document.").catch(console.error);
  }

  async function initialiserBandeau() {
    const slot = document.getElementById("lcdp-bandeau-slot");
    if (!slot) return;

    slot.innerHTML = "";
    slot.appendChild(await chargerFragmentMembre("/ESPACE-MEMBRE/box-bandeau-nav-membre.html"));
    appliquerRoutesSite(slot);
    await chargerScriptMembreUneFois("/ESPACE-MEMBRE/box-menu-burger-membre.js?v=20261202-da-formulaire-commun-v1");

    if (typeof window.LCDP_initialiserMenuBurgerMembre === "function") {
      await window.LCDP_initialiserMenuBurgerMembre();
    }
  }

  async function initialiserFooter() {
    const slot = document.getElementById("lcdp-footer-slot");
    if (!slot) return;
    slot.innerHTML = "";
    slot.appendChild(await chargerFragmentObjet("/HTMLBASE/02-footer.html"));
    appliquerRoutesSite(slot);
  }

  function appliquerRoutesSite(racine) {
    racine.querySelectorAll("[data-site-href]").forEach((element) => {
      const path = element.dataset.siteHref || "";
      const space = element.dataset.space || "public";
      element.setAttribute("href", space === "membre" ? urlMembre(path) : urlPublic(path));
    });

    racine.querySelectorAll("[data-site-src]").forEach((element) => {
      const path = String(element.dataset.siteSrc || "").replace(/^\/?OBJET\/?/, "/");
      element.setAttribute("src", urlObjet(path));
    });
  }

  async function afficherAlerte(message) {
    const slot = document.getElementById("lcdp-lightbox-slot");
    if (!slot) {
      window.alert(message || "");
      return;
    }

    const focusInitial = document.activeElement;
    try {
      slot.replaceChildren(await chargerFragmentObjet("/HTMLBASE/02-dialogue-reference-erreur.html"));

      const dialogue = slot.querySelector('[data-lcdp-dialogue-reference="erreur"]');
      const titre = slot.querySelector("[data-lcdp-dialogue-titre]");
      const texte = slot.querySelector("[data-lcdp-dialogue-message]");
      const fermerBouton = slot.querySelector('[data-lcdp-dialogue-action="fermer"]');

      if (!dialogue || !titre || !texte || !fermerBouton) {
        throw new Error("Structure ERREUR incomplète.");
      }

      titre.textContent = "Erreur";
      texte.textContent = message || "";
      fermerBouton.textContent = "Fermer";

      let termine = false;
      const clore = () => {
        if (termine) return;
        termine = true;
        document.removeEventListener("keydown", clavier);
        slot.replaceChildren();
        if (focusInitial?.isConnected && typeof focusInitial.focus === "function") focusInitial.focus();
      };
      const clavier = event => {
        if (event.key === "Escape") { event.preventDefault(); clore(); }
      };
      fermerBouton.addEventListener("click", clore, { once: true });
      dialogue.addEventListener("click", event => { if (event.target === dialogue) clore(); });
      document.addEventListener("keydown", clavier);
      fermerBouton.focus();
    } catch (erreur) {
      slot.replaceChildren();
      console.error("Affichage ERREUR indisponible :", erreur);
      window.alert(message || "");
    }
  }

  async function chargerFragmentObjet(path) {
    return chargerFragment(urlObjet(path), "Fragment OBJET " + path);
  }

  async function chargerFragmentMembre(path) {
    return chargerFragment(urlMembre(path), "Fragment membre " + path);
  }

  async function chargerFragment(url, label) {
    const response = await fetch(url, {
      method: "GET",
      credentials: "omit",
      cache: "no-cache"
    });
    if (!response.ok) throw new Error(label + " introuvable.");
    const template = document.createElement("template");
    template.innerHTML = (await response.text()).trim();
    return template.content.cloneNode(true);
  }

  function chargerScriptMembreUneFois(path) {
    if (document.querySelector(`script[data-lcdp-script="${path}"]`)) {
      return Promise.resolve();
    }

    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = urlMembre(path);
      script.defer = true;
      script.dataset.lcdpScript = path;
      script.onload = resolve;
      script.onerror = () => reject(new Error("Script membre introuvable : " + path));
      document.body.appendChild(script);
    });
  }

  function construireEndpointApi(cleModerne, cleLegacy, sousDomaineWorker) {
    const depuisConfig = CONFIG_PAGE?.[cleModerne] || CONFIG_PAGE?.[cleLegacy] || "";
    if (depuisConfig) return String(depuisConfig).replace(/\/+$/, "");
    return typeof CONFIG_PAGE.apiUrl === "function"
      ? CONFIG_PAGE.apiUrl(sousDomaineWorker).replace(/\/+$/, "")
      : "";
  }

  function redirigerConnexion() {
    if (typeof window.LCDP_redirigerConnexionMembre === "function") {
      window.LCDP_redirigerConnexionMembre("mes-factures-membre", "inactive");
      return;
    }

    window.location.href = PAGE_CONNEXION_MEMBRE +
      "?source=mes-factures-membre&session=inactive";
  }

  function formaterDate(value) {
    if (!value) return "Non renseigné";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    return date.toLocaleDateString("fr-FR", {
      timeZone: "Europe/Paris",
      day: "2-digit",
      month: "2-digit",
      year: "numeric"
    });
  }

  function nombreOuNull(value) {
    if (value === null || typeof value === "undefined" || value === "") return null;
    const nombre = Number(String(value).replace(",", "."));
    return Number.isFinite(nombre) ? nombre : null;
  }

  function formaterMontant(value) {
    const nombre = nombreOuNull(value);
    if (nombre === null) return "Non renseigné";
    return nombre.toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
  }

  function urlPublic(path) {
    return typeof window.LCDP_urlPublic === "function" ? window.LCDP_urlPublic(path) : path;
  }

  function urlMembre(path) {
    return typeof window.LCDP_urlMembre === "function" ? window.LCDP_urlMembre(path) : path;
  }

  function urlObjet(path) {
    return typeof window.LCDP_urlObjet === "function" ? window.LCDP_urlObjet(path) : path;
  }
})();
