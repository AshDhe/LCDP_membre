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
      const [abonnement, boutique] = await Promise.all([initialiserOngletsFactures(), initialiserOngletsBoutique()]);
      const [aboDocs, aboCash, accDocs, accCash] = await Promise.all([
        initialiserListe(abonnement.zones.factures, "Factures et avoirs abonnements"),
        initialiserListe(abonnement.zones.paiements, "Paiements et remboursements abonnements"),
        initialiserListe(boutique.zones.factures, "Factures et avoirs boutique"),
        initialiserListe(boutique.zones.paiements, "Paiements et remboursements boutique")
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
    const fragment = await chargerFragmentObjet("/HTMLBASE/01-box-carrousel.html");
    const racine = fragment.querySelector("[data-lcdp-box-carousel]");
    const gauche = fragment.querySelector("[data-lcdp-carousel-prev]");
    const droite = fragment.querySelector("[data-lcdp-carousel-next]");
    const centre = fragment.querySelector("[data-lcdp-carousel-dots]");
    if (!racine || !gauche || !droite || !centre) {
      throw new Error("Objet navigation carrousel incomplet.");
    }

    // Même objet, mêmes chevrons et même montage que la commande ABO-RÉZA.
    racine.classList.add("lcdp-box-carousel--progression");
    racine.removeAttribute("aria-roledescription");
    racine.setAttribute("data-lcdp-carousel-initialise", "true");
    racine.setAttribute("aria-label", "Navigation par année");
    const navigation = document.createElement("div");
    navigation.className = "lcdp-box-carousel__navigation";
    const chevron = (bouton, direction) => {
      const ns = "http://www.w3.org/2000/svg";
      const svg = document.createElementNS(ns, "svg");
      for (const [k,v] of Object.entries({viewBox:"0 0 12 12",width:"10",height:"10","aria-hidden":"true",focusable:"false"})) svg.setAttribute(k,v);
      svg.classList.add("lcdp-box-carousel__chevron");
      const trace = document.createElementNS(ns, "path");
      for (const [k,v] of Object.entries({d:direction === "prev" ? "M 8 2 L 4 6 L 8 10" : "M 4 2 L 8 6 L 4 10",fill:"none",stroke:"currentColor","stroke-width":"1.7","stroke-linecap":"round","stroke-linejoin":"round"})) trace.setAttribute(k,v);
      svg.append(trace);
      bouton.replaceChildren(svg);
    };
    chevron(gauche, "prev");
    chevron(droite, "next");
    gauche.removeAttribute("data-lcdp-carousel-prev");
    droite.removeAttribute("data-lcdp-carousel-next");

    const etiquette = document.createElement("span");
    etiquette.className = "lcdp-step-progress__badge lcdp-step-progress__badge--texte";
    etiquette.setAttribute("aria-live", "polite");
    etiquette.tabIndex = -1;
    centre.removeAttribute("data-lcdp-carousel-dots");
    centre.setAttribute("aria-label", "Année affichée");
    centre.replaceChildren(etiquette);
    const videGauche = document.createElement("span");
    const videDroite = document.createElement("span");
    racine.replaceChildren(navigation);
    slot.replaceChildren(racine);
    let annee = anneeCourante;

    function actualiser() {
      const focus = document.activeElement;
      const plusRecente = annee < anneeCourante;
      const plusAncienne = annee > anneeMin;
      etiquette.textContent = String(annee);
      gauche.setAttribute("aria-label", "Afficher " + (annee + 1));
      droite.setAttribute("aria-label", "Afficher " + (annee - 1));
      navigation.replaceChildren(
        plusRecente ? gauche : videGauche,
        centre,
        plusAncienne ? droite : videDroite
      );
      afficher(annee);
      if (focus === gauche || focus === droite) {
        (focus.isConnected ? focus : etiquette).focus();
      }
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

    // Navigation soulignée de Mes accès + grille officielle à deux colonnes (c081).
    racine.className = "lcdp-stack lcdp-wraper-onglets--2";
    racine.querySelector("[data-lcdp-wraper-onglets-navigation]").className =
      "lcdp-navigation-onglets lcdp-wraper-onglets__navigation";
    racine.querySelector(".lcdp-wraper-onglets__contenu").className = "lcdp-stack";

    const synchroniser = () => {
      controleur.boutons.forEach(bouton => {
        bouton.setAttribute("aria-pressed", bouton.getAttribute("aria-selected"));
      });
    };
    controleur.boutons.forEach(bouton => {
      bouton.className = "lcdp-navigation-onglets__onglet";
      bouton.addEventListener("click", synchroniser);
      bouton.addEventListener("keydown", synchroniser);
    });
    synchroniser();
    return controleur;
  }

  // LISTE CARD mutualisée : un mouvement financier ou document par card.
  async function initialiserListe(zone, ariaLabel) {
    if (!zone) throw new Error("Zone de liste introuvable.");
    zone.replaceChildren(await chargerFragmentObjet("/HTMLBASE/04-liste-card.html"));
    const racine = zone.querySelector("[data-lcdp-box-liste-card]");
    if (!racine) throw new Error("Objet liste card indisponible.");
    racine.setAttribute("aria-label", ariaLabel);
    racine.querySelector(".lcdp-box-liste-card__header")?.remove();
    const liste = racine.querySelector("[data-lcdp-liste-card-list]");
    const message = racine.querySelector("[data-lcdp-liste-card-message]");
    if (!liste || !message) throw new Error("Structure liste card incomplète.");
    message.setAttribute("role", "status");
    return {
      afficher(lignes, vide, erreur = "") {
        liste.replaceChildren(...lignes.slice().sort(comparerDate).map(creerCardFinanciere));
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

  function creerCardFinanciere(d) {
    const classes = {
      facture: "lcdp-box-card-facture--liste", avoir: "lcdp-box-card-avoir",
      "cash-in": "lcdp-box-card-cash-in", "cash-out": "lcdp-box-card-cash-out"
    };
    const titres = { facture: "FACTURE", avoir: "AVOIR", "cash-in": "PAIEMENT", "cash-out": "REMBOURSEMENT" };
    const card = document.createElement("article");
    card.className = classes[d.typeCard];
    const ligne = () => {
      const el = document.createElement("div");
      el.className = "lcdp-box-card-document-financier__ligne";
      card.appendChild(el);
      return el;
    };
    const texte = (parent, tag, classe, valeur) => {
      const el = document.createElement(tag);
      el.className = classe;
      el.textContent = valeur;
      parent.appendChild(el);
      return el;
    };
    const entete = ligne();
    const estMouvement = d.typeCard.startsWith("cash-");
    const numero = d.referenceDocument || "Référence non attribuée";
    texte(entete, "strong", "lcdp-box-card-produit__nom",
      titres[d.typeCard] + (estMouvement ? "" : " " + numero));
    const lien = creerLienDocumentArchive(d.document);
    if (lien) entete.appendChild(lien);
    if (estMouvement) {
      const reference = d.typeCard === "cash-out" ? "AVOIR " : "FACTURE ";
      texte(card, "span", "lcdp-box-card-produit__valeur", reference + numero);
      if (d.typeCard === "cash-out" && d.referenceFacture) {
        texte(card, "span", "lcdp-box-card-produit__valeur", "FACTURE " + d.referenceFacture);
      }
    }
    const date = d.date && Number.isFinite(Date.parse(d.date)) ? formaterDate(d.date) : "Date non renseignée";
    texte(card, "span", "lcdp-box-card-produit__valeur", d.nature + " · " + date);
    texte(card, "strong", "lcdp-box-card-document-financier__montant",
      formaterMontant(d.montant) + (!estMouvement && d.montant !== null ? " TTC" : ""));
    return card;
  }

  function creerLienDocumentArchive(d) {
    if (!d || d.documentDisponible !== true) return null;
    const avoir = d.typeDocument === "avoir";
    const id = avoir ? d.idavoir : d.orderid;
    if (!id) return null;
    const lien = document.createElement("a");
    lien.className = "lcdp-ui-badge--action";
    lien.href = urlMembre("/ESPACE-MEMBRE/" + (avoir ? "avoir-abonnement.html?idavoir=" : "facture-abonnement.html?orderid=") + encodeURIComponent(id));
    lien.textContent = "Voir";
    lien.addEventListener("click", event => {
      if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
      event.preventDefault();
      ouvrirArchiveFinanciere(avoir?"avoir":"facture",id,lien).catch(gererErreurDocument);
    });
    lien.setAttribute("aria-label", "Voir " + (avoir ? "l’avoir" : "la facture") + (d.referenceDocument ? " " + d.referenceDocument : ""));
    return lien;
  }


  let archiveFinanciereEnCours=false;
  function ouvrirParcoursFinancier(id,libelle){
    const main=document.querySelector(".lcdp-site-page > .lcdp-site-main");
    if(!main||main.querySelector("[data-lcdp-compte-parcours]"))return null;
    const retourFocus=document.activeElement;
    const anciens=Array.from(main.children).map(element=>({element,hidden:element.hidden}));
    const ancienScroll=main.scrollTop;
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
      main.scrollTop=ancienScroll;
      if(retourFocus?.isConnected)retourFocus.focus();
    }};
  }

  async function ouvrirArchiveFinanciere(type,id,lien) {
    if(archiveFinanciereEnCours||document.querySelector("[data-lcdp-document-financier]"))return;
    if(!window.LCDP_DOCUMENT_FINANCIER)throw Error("Objet financier indisponible.");
    if(!ENDPOINT_FACTUPAIEMENT)throw Error("Service de facturation indisponible.");
    archiveFinanciereEnCours=true;
    lien?.setAttribute("aria-busy","true");
    const attente=document.createElement("div");
    attente.className="lcdp-attente-plein-ecran";
    attente.setAttribute("role","status");
    attente.setAttribute("aria-label","Chargement du document");
    attente.innerHTML='<div class="lcdp-loading-spinner" aria-hidden="true"><svg class="lcdp-loading-spinner__track" viewBox="0 0 36 36"><circle cx="18" cy="18" r="16" fill="none" stroke="currentColor" stroke-width="3"/></svg><svg class="lcdp-loading-spinner__arc" viewBox="0 0 36 36"><circle cx="18" cy="18" r="16" fill="none" stroke="currentColor" stroke-width="3" stroke-dasharray="100 75"/></svg><span class="lcdp-loading-spinner__dot"></span></div>';
    document.body.append(attente);
    try{
      const url=ENDPOINT_FACTUPAIEMENT+(type==="avoir"?"/avoir-document?idavoir=":"/facture-document?orderid=")+encodeURIComponent(id);
      const [reponse,fragment,asso,destinataire,prix,champ]=await Promise.all([
        fetch(url,{credentials:"include",cache:"no-store",signal:AbortSignal.timeout(15000),headers:{Accept:"text/html"}}),
        chargerFragmentObjet("/HTMLBASE/04-document-"+type+".html?v=20261204-dfa-logique-v1"),
        chargerFragmentObjet("/HTMLBASE/04-card-asso.html?v=20261204-coordonnees-v4"),
        chargerFragmentObjet("/HTMLBASE/04-card-donateur.html"),
        chargerFragmentObjet("/HTMLBASE/04-card-prix.html"),
        chargerFragmentObjet("/HTMLBASE/03-champ-formulaire.html")
      ]);
      if(reponse.status===401){redirigerConnexion();return;}
      if(!reponse.ok||!/^text\/html\b/i.test(reponse.headers.get("Content-Type")||""))throw Error("Document archivé indisponible.");
      const html=await reponse.text();
      const parcours=ouvrirParcoursFinancier("lcdp-document-financier-contenu",type==="avoir"?"Avoir":"Facture");
      if(!parcours)throw Error("Parcours de consultation indisponible.");
      try{await window.LCDP_DOCUMENT_FINANCIER.ouvrir({html,type,fragment,cards:{asso,destinataire,prix,champ},parcours,afficherErreur:afficherAlerte});}
      catch(e){parcours.fermer();throw e;}
    }finally{
      attente.remove();archiveFinanciereEnCours=false;lien?.removeAttribute("aria-busy");
    }
  }

  function creerLienFacture(orderid) {
    const valeur = String(orderid || "").trim();
    if (!valeur || valeur === "—") return document.createTextNode("—");

    const lien = document.createElement("a");
    lien.href = urlMembre(
      "/ESPACE-MEMBRE/facture-abonnement.html?orderid=" + encodeURIComponent(valeur)
    );
    lien.textContent = valeur;
    lien.addEventListener("click", (event) => {
      event.preventDefault();
      ouvrirFacture(valeur).catch(gererErreurDocument);
    });
    return lien;
  }

  function creerLienAvoir(avoirid) {
    const valeur = String(avoirid || "").trim();
    if (!valeur || valeur === "—") return document.createTextNode("—");

    const lien = document.createElement("a");
    lien.href = urlMembre(
      "/ESPACE-MEMBRE/avoir-abonnement.html?avoirid=" + encodeURIComponent(valeur)
    );
    lien.textContent = valeur;
    lien.addEventListener("click", (event) => {
      event.preventDefault();
      ouvrirAvoir(valeur).catch(gererErreurDocument);
    });
    return lien;
  }

  async function ouvrirFacture(orderid) {
    const data = await lireApi(
      ENDPOINT_FACTUPAIEMENT + "/facture?orderid=" + encodeURIComponent(orderid)
    );

    if (!data.facture) throw new Error("Facture introuvable.");

    await ouvrirDocumentDansBox({
      document: data.facture,
      urlImpression: urlMembre(
        "/ESPACE-MEMBRE/facture-abonnement.html?orderid=" + encodeURIComponent(orderid)
      )
    });
  }

  async function ouvrirAvoir(avoirid) {
    const data = await lireApi(
      ENDPOINT_AVOIR_ABO + "/avoir?avoirid=" + encodeURIComponent(avoirid)
    );

    if (!data.avoir) throw new Error("Avoir introuvable.");

    await ouvrirDocumentDansBox({
      document: data.avoir,
      urlImpression: urlMembre(
        "/ESPACE-MEMBRE/avoir-abonnement.html?avoirid=" + encodeURIComponent(avoirid)
      )
    });
  }

  async function ouvrirDocumentDansBox(options) {
    const slot = document.getElementById("lcdp-lightbox-slot");
    if (!slot) throw new Error("Zone d'affichage du document introuvable.");

    slot.innerHTML = "";
    slot.appendChild(await chargerFragmentObjet("/HTMLBASE/04-facture.html"));

    const box = slot.querySelector("[data-lcdp-box-facture]");
    const boutonFermer = slot.querySelector("[data-lcdp-facture-close]");
    const boutonImprimer = slot.querySelector("[data-lcdp-facture-print]");

    if (!box || !boutonFermer || !boutonImprimer) {
      slot.innerHTML = "";
      throw new Error("Structure du document incomplète.");
    }

    await remplirFacture(slot, options.document);

    const fermer = () => {
      document.body.classList.remove("lcdp-print-facture-active");
      slot.innerHTML = "";
    };

    boutonFermer.addEventListener("click", fermer, { once: true });
    box.addEventListener("click", (event) => {
      if (event.target === box) fermer();
    });
    boutonImprimer.addEventListener("click", () => {
      window.open(options.urlImpression, "_blank", "noopener");
    });
  }

  async function remplirFacture(racine, facture) {
    remplirTexte(
      racine,
      "[data-lcdp-facture-date]",
      formaterDate(facture.datefacture || facture.date || "")
    );

    if (String(facture?.typeDocument || "").trim().toLowerCase() === "avoir") {
      remplacerTexteExact(racine, "FACTURE", "AVOIR");
    }

    const slotEmetteur = racine.querySelector("[data-lcdp-facture-emetteur-slot]");
    const slotDestinataire = racine.querySelector("[data-lcdp-facture-destinataire-slot]");
    const slotCard = racine.querySelector("[data-lcdp-facture-card-slot]");
    const slotMentions = racine.querySelector("[data-lcdp-facture-mentions-slot]");

    if (!slotEmetteur || !slotDestinataire || !slotCard || !slotMentions) {
      throw new Error("Slots facture incomplets.");
    }

    slotEmetteur.appendChild(await creerCardCoordonneesFacture("Émetteur", null));
    slotDestinataire.appendChild(
      await creerCardCoordonneesFacture("Destinataire", facture.destinataire || {})
    );
    slotCard.appendChild(await creerCardDetailFacture(facture));
    slotMentions.appendChild(await creerCardMentionsFacture(facture));
  }

  async function creerCardCoordonneesFacture(titreCard, donnees) {
    const fragment = await chargerFragmentObjet("/HTMLBASE/04-card-coordonnees-facture.html");
    const card = fragment.querySelector("[data-lcdp-card-coordonnees-facture]");
    const titre = fragment.querySelector("[data-lcdp-coordonnees-facture-title]");
    const nom = fragment.querySelector("[data-lcdp-coordonnees-facture-nom]");
    const lignes = fragment.querySelector("[data-lcdp-coordonnees-facture-lignes]");

    if (!card || !titre || !nom || !lignes) {
      throw new Error("Structure coordonnées facture incomplète.");
    }

    titre.textContent = titreCard || titre.textContent || "Coordonnées";

    if (donnees) {
      nom.textContent = donnees.nom || "Non renseigné";
      lignes.innerHTML = "";
      (Array.isArray(donnees.lignes) ? donnees.lignes : []).filter(Boolean).forEach((ligne) => {
        const item = document.createElement("span");
        item.textContent = ligne;
        lignes.appendChild(item);
      });
    }

    return card;
  }

  async function creerCardDetailFacture(facture) {
    const fragment = await chargerFragmentObjet("/HTMLBASE/04-card-facture.html");
    const card = fragment.querySelector("[data-lcdp-card-facture]");
    const slotProduit = fragment.querySelector("[data-lcdp-facture-produit-slot]");
    const slotPrix = fragment.querySelector("[data-lcdp-facture-prix-slot]");
    const slotPaiement = fragment.querySelector("[data-lcdp-facture-paiement-slot]");

    if (!card || !slotProduit || !slotPrix || !slotPaiement) {
      throw new Error("Structure card facture incomplète.");
    }

    const estAvoir = String(facture?.typeDocument || "").trim().toLowerCase() === "avoir";
    if (estAvoir) remplacerTexteExact(card, "Commande", "Commande annulée");

    slotProduit.appendChild(await creerCardProduitFacture(facture.produit || {}));
    slotPrix.appendChild(await creerCardPrixFacture(facture.prix || {}));
    slotPaiement.appendChild(await creerCardPaiementFacture(facture.paiement || {}));

    return card;
  }

  async function creerCardProduitFacture(produit) {
    const fragment = await chargerFragmentObjet("/HTMLBASE/04-card-produit-in-facture.html");
    remplirTexte(fragment, "[data-lcdp-facture-produit-orderid]", produit.orderid || "Non renseigné");
    remplirTexte(fragment, "[data-lcdp-facture-produit-type]", produit.libelle || produit.typabo || "Non renseigné");
    remplirTexte(fragment, "[data-lcdp-facture-produit-debut]", formaterDate(produit.debut));
    remplirTexte(fragment, "[data-lcdp-facture-produit-fin]", formaterDate(produit.fin) + " inclus");

    const rowInvites = fragment.querySelector("[data-lcdp-facture-produit-invites-row]");
    const invites = fragment.querySelector("[data-lcdp-facture-produit-invites]");
    const nbInvites = Number(produit.nbinvit || 0);

    if (rowInvites && invites) {
      rowInvites.hidden = nbInvites <= 0;
      invites.textContent = nbInvites > 0 ? String(nbInvites) : "";
    }

    return fragment;
  }

  async function creerCardPrixFacture(prix) {
    const fragment = await chargerFragmentObjet("/HTMLBASE/04-card-prix-in-facture.html");
    const listeRemises = fragment.querySelector("[data-lcdp-facture-prix-remises]");
    const estAvoir = String(prix.type || "").trim().toLowerCase() === "avoir";

    if (estAvoir) {
      remplacerTexteExact(fragment, "Prix", "Annulation");
      remplirTexte(fragment, "[data-lcdp-facture-prix-brut-label]", "Paiements pris en compte (TTC) €");
      remplirTexte(fragment, "[data-lcdp-facture-prix-brut]", formaterMontant(prix.montantPayeMoisTtc));
      remplirTexte(fragment, "[data-lcdp-facture-prix-apayer]", formaterMontant(prix.montantRembourseTtc ?? prix.netnettc));
      remplirTexte(fragment, "[data-lcdp-facture-prix-ht]", formaterMontant(prix.montantRembourseHt ?? prix.ht));
      remplirTexte(fragment, "[data-lcdp-facture-prix-tva]", formaterMontant(prix.montantRembourseTva ?? prix.tva));
      renommerLibelleLigne(fragment, "[data-lcdp-facture-prix-apayer]", "Remboursement dû (TTC) €");
      renommerLibelleLigne(fragment, "[data-lcdp-facture-prix-ht]", "Remboursement HT €");
      renommerLibelleLigne(fragment, "[data-lcdp-facture-prix-tva]", "TVA €");

      if (listeRemises) {
        listeRemises.innerHTML = "";
        ajouterLignePrixAvoir(listeRemises, "Frais de traitement (TTC) €", prix.fraistraitementTtc, { negatif: true });
        ajouterLignePrixAvoir(listeRemises, "Remise paiement 1x déduite (TTC) €", prix.remisePaiement1xTtc, { negatif: true, masquerZero: true });
        ajouterLignePrixAvoir(listeRemises, "Remise sur frais de traitement (TTC) €", prix.remiseFraisTraitementTtc, { positif: true, masquerZero: true });
      }

      return fragment;
    }

    remplirTexte(fragment, "[data-lcdp-facture-prix-brut-label]", "Prix TTC (TVA " + formaterTaux(prix.tva1) + "%) €");
    remplirTexte(fragment, "[data-lcdp-facture-prix-brut]", formaterMontant(prix.bruttc));
    remplirTexte(fragment, "[data-lcdp-facture-prix-apayer]", formaterMontant(prix.netnettc));
    remplirTexte(fragment, "[data-lcdp-facture-prix-ht]", formaterMontant(prix.ht));
    remplirTexte(fragment, "[data-lcdp-facture-prix-tva]", formaterMontant(prix.tva));

    if (listeRemises) {
      listeRemises.innerHTML = "";
      ajouterLigneRemiseFacture(listeRemises, "Remise (TTC) €", prix.valrembrut);
      ajouterLigneRemiseFacture(listeRemises, "Remise paiement 1x (TTC) €", prix.val1x);
      ajouterLigneRemiseFacture(listeRemises, "Remise virement (TTC) €", prix.valvrmt);
    }

    return fragment;
  }

  function ajouterLigneRemiseFacture(liste, libelle, montant) {
    const valeur = nombreOuNull(montant);
    if (!liste || valeur === null || valeur <= 0) return;
    ajouterLignePrix(liste, libelle, "-" + formaterMontant(valeur));
  }

  function ajouterLignePrixAvoir(liste, libelle, montant, options = {}) {
    const valeur = nombreOuNull(montant);
    if (!liste || valeur === null) return;
    if (options.masquerZero === true && valeur === 0) return;

    const prefixe = options.negatif ? "-" : options.positif ? "+" : "";
    ajouterLignePrix(liste, libelle, prefixe + formaterMontant(Math.abs(valeur)));
  }

  function ajouterLignePrix(liste, libelle, valeur) {
    const row = document.createElement("div");
    row.className = "lcdp-box-card-prix-in-facture__row";
    const label = document.createElement("span");
    label.textContent = libelle;
    const prix = document.createElement("strong");
    prix.textContent = valeur;
    row.appendChild(label);
    row.appendChild(prix);
    liste.appendChild(row);
  }

  async function creerCardPaiementFacture(paiement) {
    const fragment = await chargerFragmentObjet("/HTMLBASE/04-card-paiement-in-facture.html");
    if (String(paiement?.type || "").trim().toLowerCase() === "avoir") {
      remplacerTexteExact(fragment, "Paiement", paiement.titre || "Remboursement");
    }
    const echeances = fragment.querySelector("[data-lcdp-facture-paiement-echeances]");
    const ribRow = fragment.querySelector("[data-lcdp-facture-paiement-rib-row]");
    const rib = fragment.querySelector("[data-lcdp-facture-paiement-rib]");

    remplirTexte(fragment, "[data-lcdp-facture-paiement-mode]", paiement.mode || "Non renseigné");

    if (echeances) {
      echeances.innerHTML = "";
      (Array.isArray(paiement.echeances) ? paiement.echeances : []).forEach((echeance) => {
        const row = document.createElement("div");
        row.className = "lcdp-box-card-paiement-in-facture__row";
        const label = document.createElement("span");
        label.textContent = echeance.libelle || ("Échéance " + String(echeance.numero || "") + " :");
        const valeur = document.createElement("strong");
        const montant = nombreOuNull(echeance.montant);

        if (montant === null) valeur.textContent = formaterDate(echeance.date);
        else if (!echeance.date && String(echeance.statut || "") === "a_payer") {
          valeur.textContent = "À venir - " + formaterMontant(montant);
        } else valeur.textContent = formaterDate(echeance.date) + " - " + formaterMontant(montant);

        row.appendChild(label);
        row.appendChild(valeur);
        echeances.appendChild(row);
      });
    }

    if (ribRow) {
      const afficherRib = !paiementParCarteBancaire(paiement) && paiement.afficherRib === true;
      if (!afficherRib) ribRow.remove();
      else if (rib && paiement.rib) rib.textContent = paiement.rib;
    }

    return fragment;
  }

  function paiementParCarteBancaire(paiement) {
    return /^CB\b/i.test(String(paiement?.mode || "").trim());
  }

  async function creerCardMentionsFacture(facture) {
    const fragment = await chargerFragmentObjet("/HTMLBASE/04-card-mentions-facture.html");
    if (facture && facture.mentions) {
      remplirTexte(fragment, "[data-lcdp-facture-mentions]", facture.mentions);
    }
    return fragment;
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

  function remplirTexte(racine, selecteur, valeur) {
    const element = racine.querySelector(selecteur);
    if (element) element.textContent = valeur || "Non renseigné";
  }

  function remplacerTexteExact(racine, ancien, nouveau) {
    if (!racine) return;
    racine.querySelectorAll("h1, h2, h3, h4, p, span, strong").forEach((element) => {
      if (String(element.textContent || "").trim() === ancien) element.textContent = nouveau;
    });
  }

  function renommerLibelleLigne(racine, selecteurValeur, nouveauLibelle) {
    const valeur = racine.querySelector(selecteurValeur);
    const ligne = valeur?.closest(
      ".lcdp-box-card-prix-in-facture__row, .lcdp-box-card-paiement-in-facture__row, div"
    );
    if (!ligne) return;
    const label = Array.from(ligne.children).find(
      (element) => element !== valeur && element.tagName !== "STRONG"
    );
    if (label) label.textContent = nouveauLibelle;
  }

  function dateFuture(value) {
    const date = new Date(value);
    return !Number.isNaN(date.getTime()) && date.getTime() > Date.now();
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

  function formaterTaux(value) {
    const nombre = nombreOuNull(value);
    if (nombre === null) return "20";
    return Number.isInteger(nombre) ? String(nombre) : String(nombre).replace(".", ",");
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
