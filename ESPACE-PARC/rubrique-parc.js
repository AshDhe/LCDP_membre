(() => {
  "use strict";
  const nav = window.LCDP_navigationParc;
  const type = document.body.dataset.lcdpRubriqueParc;
  const statut = document.getElementById("lcdp-rubrique-parc-statut");
  const contenu = document.getElementById("lcdp-rubrique-parc-contenu");
  const retour = document.getElementById("lcdp-rubrique-parc-retour");

  async function script(url) {
    await new Promise((resolve, reject) => {
      const n = document.createElement("script");
      n.src = url;
      n.onload = resolve;
      n.onerror = () => reject(Error("Composant commun indisponible."));
      document.head.append(n);
    });
  }

  async function chargerFiche(parc) {
    if (!window.LCDP_ajouterGalerie) await script(nav.objet("/JSBASE/03-galerie.js"));
    if (!window.LCDP_FicheParc) await script(nav.publicUrl("/ESPACE-PUBLIC/fiche-parc.js"));
    // Lecture du même service Fiche Parc, dans le contexte professionnel explicite.
    // Ne jamais transmettre de jeton de partage ou utiliser une session Membre de secours.
    const cfg = window.SITE_CONFIG || {};
    const endpoint = String(cfg.workerFicheParcUrl || cfg.WORKER_FICHE_PARC_URL ||
      (typeof cfg.apiUrl === "function" ? cfg.apiUrl("fiche-parc-api") : "")).replace(/\/+$/, "");
    if (!endpoint) throw Error("Service Fiche Parc non configuré.");
    const url = new URL(endpoint + "/fiche-parc");
    url.searchParams.set("idparc", parc.idparc);
    url.searchParams.set("contexte", "parc");
    const reponse = await fetch(url.href, {credentials:"include",cache:"no-store",headers:{Accept:"application/json"},signal:AbortSignal.timeout(15000)});
    const fiche = await reponse.json().catch(() => null);
    if (!reponse.ok || fiche?.success !== true) throw Error(fiche?.message || "Fiche du parc indisponible.");
    if (fiche.contexte !== "parc") throw Error("Le service Fiche Parc ne confirme pas encore l’autorisation professionnelle.");
    if (!fiche.parc || String(fiche.parc.idparc || "") !== parc.idparc) {
      throw Error("La fiche retournée ne correspond pas au parc sélectionné.");
    }
    return fiche;
  }

  async function afficherPresentation(parc, contenu, nav, chargeur, options = {}) {
    const fiche = await chargeur(parc);
    await window.LCDP_FicheParc.rendreDansConteneur(contenu, { ...fiche.parc, parcsDepartement: [fiche.parc], localitesCarte: Array.isArray(fiche.localites) ? fiche.localites : [] }, {
      modeUsage: "reservation-membre",
      masquerBoutonFermer: true,
      nomDepartement: fiche.nomDepartement,
      chargerFragmentObjet: chemin => nav.fragment(nav.objet(chemin)),
      construireUrlObjet: nav.objet,
      appliquerRoutes: nav.appliquerRoutes,
      ...options
    });
    // La consultation du propriétaire ne déclenche ni réservation ni partage.
    contenu.querySelector("[data-lcdp-fiche-parc-action-partager]")?.remove();
  }

  async function afficherGalerie(parc, contenu, nav, chargeur) {
    if (!window.LCDP_ajouterGalerie) await script(nav.objet("/JSBASE/03-galerie.js"));
    let identite = parc;
    if (!identite.dptmt && !identite.departement) identite = (await chargeur(parc)).parc;
    const images = await window.LCDP_inventorierImagesParc(identite.dptmt || identite.departement, identite.nom, nav.objet);
    // Le même composant Galerie, sans ouverture d'onglet ni action d'écriture.
    await window.LCDP_ajouterGalerie(contenu, {
      titre: identite.nom,
      ariaLabel: "Galerie du parc",
      cartes: images.map(({lienImage, ...image}) => ({...image, sansImageSecours:true}))
    });
    if (!images.length) {
      const p = document.createElement("p");
      p.textContent = "Aucune photographie trouvée dans la galerie de ce parc.";
      contenu.append(p);
    }
  }

  async function preparerPlanning(parc, contenu, nav) {
    const fragment = await nav.fragment(nav.objet("/HTMLBASE/04-calendrier-mois.html"));
    const calendrier = fragment.querySelector("[data-lcdp-box-calendrier-mois]");
    if (!calendrier) throw Error("Gabarit du planning indisponible.");
    calendrier.removeAttribute("role");
    calendrier.removeAttribute("aria-modal");
    calendrier.classList.add("lcdp-box-calendrier-mois--mes-acces", "lcdp-box-calendrier-mois--inline");
    calendrier.querySelector("[data-lcdp-calendrier-mois-close]")?.remove();
    calendrier.querySelector("[data-lcdp-calendrier-mois-commande]")?.remove();
    const titre = calendrier.querySelector("[data-lcdp-calendrier-mois-title]");
    if (titre) {
      titre.textContent = "";
      titre.hidden = true;
    }
    calendrier.querySelector("[data-lcdp-calendrier-mois-prev]").disabled = true;
    calendrier.querySelector("[data-lcdp-calendrier-mois-next]").disabled = true;
    const message = calendrier.querySelector("[data-lcdp-calendrier-mois-message]");
    message.textContent = "Les réservations des membres et des coachs ne sont pas encore reliées à ce planning.";
    message.hidden = false;
    contenu.append(calendrier);
  }


  // Les effectifs et les horaires proviennent exclusivement du service Parc authentifié.
  function normaliserPlanningParc(d, idparc, annee, mois) {
    const erreur = () => { throw Error("Le service ne confirme pas les horaires et les effectifs du planning."); };
    if (d?.success !== true || d.idparc !== idparc || d.annee !== annee ||
        d.mois !== mois || !Array.isArray(d.planning)) erreur();
    const prefixe = String(annee) + "-" + String(mois).padStart(2,"0") + "-";
    const nombre = new Date(Date.UTC(annee,mois,0)).getUTCDate();
    const result = new Map();
    const etatOuverture = v => v === null || typeof v === "boolean";
    const effectif = v => Number.isSafeInteger(v) && v >= 0;
    const heure = v => typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
    for (const jour of d.planning) {
      const date = jour?.date;
      if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !date.startsWith(prefixe) ||
          Number(date.slice(-2)) < 1 || Number(date.slice(-2)) > nombre || result.has(date) ||
          !etatOuverture(jour.ouverte) || !Array.isArray(jour.detail) || jour.detail.length !== 5) erreur();
      const plages = new Map();
      for (const p of jour.detail) {
        if (!p || !/^plage[1-5]$/.test(p.plage) || plages.has(p.plage) || !etatOuverture(p.ouverte) ||
            !effectif(p.abonnes) || !effectif(p.invites) || (p.invites > 0 && p.abonnes === 0) ||
            !Array.isArray(p.horaires) || p.horaires.some(h => !heure(h?.debut) || !heure(h?.fin)) ||
            (p.ouverte === true) !== (p.horaires.length > 0)) erreur();
        plages.set(p.plage,p);
      }
      const detail = [...plages.values()].sort((a,b)=>a.plage.localeCompare(b.plage));
      const ouverte = detail.every(p=>p.ouverte===null) ? null : detail.some(p=>p.ouverte===true);
      if (jour.ouverte !== ouverte || (ouverte !== null && detail.some(p=>p.ouverte===null))) erreur();
      const occupe = detail.some(p=>p.abonnes>0);
      result.set(date,{date,ouverte,occupe,detail});
    }
    if (result.size !== nombre) erreur();
    return result;
  }

  async function chargerAccesPlanningParc(parc, annee, mois) {
    const endpointCompte = String(window.SITE_CONFIG?.workerMonCompteParcUrl || "").replace(/\/+$/, "");
    if (!endpointCompte) throw Error("Service Mon compte Parc non configuré.");
    const url = new URL(endpointCompte + "/planning-parc-mois");
    url.searchParams.set("idparc", parc.idparc);
    url.searchParams.set("annee", String(annee));
    url.searchParams.set("mois", String(mois));
    const r = await fetch(url.href, {credentials:"include",cache:"no-store",headers:{Accept:"application/json"},signal:AbortSignal.timeout(15000)});
    if (r.status === 401) { nav.rediriger(); throw Error("Session Parc nécessaire."); }
    if (r.status === 403) throw Error("Ce parc n’est pas accessible à votre compte.");
    if (!r.ok) throw Error("Données du planning indisponibles.");
    return normaliserPlanningParc(await r.json().catch(()=>null),parc.idparc,annee,mois);
  }

  async function afficherPlanningAccesParc(parc, contenu, navigation) {
    // Réutilisation des quatre gabarits de MES ACCÈS et PLANIFIER, sans CSS local.
    const [fCal, fJour, fDetail, fHeure] = await Promise.all([
      navigation.fragment(navigation.objet("/HTMLBASE/04-calendrier-mois.html")),
      navigation.fragment(navigation.objet("/HTMLBASE/04-card-jour-in-calendrier-mois.html")),
      navigation.fragment(navigation.objet("/HTMLBASE/04-calendrier-jour.html")),
      navigation.fragment(navigation.objet("/HTMLBASE/04-card-heure-in-calendrier-jour.html"))
    ]);
    const cal = fCal.querySelector("[data-lcdp-box-calendrier-mois]");
    const modele = fJour.querySelector("[data-lcdp-card-jour-mois]");
    const modeleDetail = fDetail.querySelector("[data-lcdp-box-calendrier-jour]");
    const modeleHeure = fHeure.querySelector("[data-lcdp-card-heure-jour]");
    const grille = cal?.querySelector("[data-lcdp-calendrier-mois-grid]");
    const moisCourant = cal?.querySelector("[data-lcdp-calendrier-mois-current]");
    const message = cal?.querySelector("[data-lcdp-calendrier-mois-message]");
    const precedent = cal?.querySelector("[data-lcdp-calendrier-mois-prev]");
    const suivant = cal?.querySelector("[data-lcdp-calendrier-mois-next]");
    const overlay = document.getElementById("lcdp-lightbox-slot");
    if (!modele || !modeleDetail || !modeleHeure || !grille || !moisCourant || !message || !precedent || !suivant || !overlay) throw Error("Gabarit du planning indisponible.");
    cal.removeAttribute("role");
    cal.removeAttribute("aria-modal");
    cal.classList.add("lcdp-box-calendrier-mois--mes-acces", "lcdp-box-calendrier-mois--inline");
    cal.querySelector(".lcdp-box-calendrier-mois__header")?.remove();
    cal.querySelector("[data-lcdp-calendrier-mois-close]")?.remove();
    message.setAttribute("role","status");
    message.setAttribute("aria-live","polite");

    const pastille = texte => {
      const el = document.createElement("span");
      el.className = "lcdp-ui-badge lcdp-ui-badge--neutral lcdp-ui-badge--compact";
      el.textContent = texte;
      return el;
    };
    const legende = document.createElement("div");
    legende.className = "lcdp-box-legende lcdp-planifier-legende-planning";
    legende.setAttribute("aria-label","Légende du planning");
    const legendeContenu = document.createElement("div");
    legendeContenu.className = "lcdp-box-legende__contenu";
    const ligne = document.createElement("div");
    ligne.className = "lcdp-box-legende__ligne";
    for (const [symbole, libelle] of [["✓","Au moins un accès abonné planifié"],["","Case grisée : parc fermé"],["?","Horaires non confirmés"]]) {
      const item = document.createElement("span");
      item.className = "lcdp-box-legende__item";
      if (symbole) { const indicateur = pastille(symbole); indicateur.setAttribute("aria-hidden","true"); item.append(indicateur,document.createTextNode(" ")); }
      const texte = document.createElement("span");
      texte.className = "lcdp-box-legende__libelle";
      texte.textContent = libelle;
      item.append(texte); ligne.append(item);
    }
    legendeContenu.append(ligne); legende.append(legendeContenu);
    cal.querySelector(".lcdp-box-calendrier-mois__body").append(legende);
    const hote = contenu.querySelector("#lcdp-planifier-calendrier-slot");
    if (!hote) throw Error("Hôte du calendrier indisponible.");
    hote.replaceChildren(cal);

    const parties = new Intl.DateTimeFormat("fr-FR",{timeZone:"Europe/Paris",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
    const part = nom => Number(parties.find(p=>p.type===nom).value);
    let annee = part("year"), mois = part("month"), sequence = 0;
    const iso = (a,m,j) => String(a) + "-" + String(m).padStart(2,"0") + "-" + String(j).padStart(2,"0");
    const aujourdHui = iso(annee,mois,part("day"));
    const libelleOuverture = v => v===true ? "Parc ouvert" : v===false ? "Parc fermé" : "Horaires non confirmés";
    const formatJour = new Intl.DateTimeFormat("fr-FR",{weekday:"long",day:"numeric",month:"long",year:"numeric",timeZone:"UTC"});

    function ouvrirJour(jour, declencheur) {
      const dialogue = modeleDetail.cloneNode(true);
      const titre = dialogue.querySelector("[data-lcdp-calendrier-jour-title]");
      const meta = dialogue.querySelector("[data-lcdp-calendrier-jour-meta]");
      const grilleJour = dialogue.querySelector("[data-lcdp-calendrier-jour-grid]");
      const fermer = dialogue.querySelector("[data-lcdp-calendrier-jour-close]");
      if (!titre || !meta || !grilleJour || !fermer) throw Error("Gabarit journalier incomplet.");
      titre.textContent = formatJour.format(new Date(jour.date+"T12:00:00Z"));
      dialogue.setAttribute("aria-label","Planning du parc – "+titre.textContent);
      meta.textContent = libelleOuverture(jour.ouverte) + " · Abonnés + invités";
      dialogue.querySelector(".lcdp-box-calendrier-jour__body")?.setAttribute("aria-label","Plages du jour");
      for (const p of jour.detail) {
        const card = modeleHeure.cloneNode(true);
        card.classList.add("lcdp-box-card-heure-in-calendrier-jour--planning-lecture");
        if (p.ouverte !== true) card.classList.add("lcdp-box-card-heure-in-calendrier-jour--gris-clair");
        card.disabled = true;
        card.removeAttribute("data-action");
        const label = card.querySelector("[data-lcdp-card-heure-jour-label]");
        const description = "Plage "+p.plage.slice(-1)+" · "+(p.ouverte===true
          ? p.horaires.map(h=>h.debut+" – "+h.fin).join(" / ")
          : p.ouverte===false?"Fermée":"Horaires non confirmés");
        label.textContent = description;
        if (p.ouverte!==false || p.abonnes>0) label.append(document.createTextNode(" "),pastille(p.abonnes+" + "+p.invites));
        card.setAttribute("aria-label",description+" · "+p.abonnes+" abonné(s), "+p.invites+" invité(s)");
        grilleJour.append(card);
      }
      const quitter = () => {
        document.removeEventListener("keydown",clavier);
        if (overlay.contains(dialogue)) overlay.replaceChildren();
        declencheur.focus();
      };
      const clavier = e => {
        if (e.key==="Escape") {e.preventDefault();quitter();}
        else if (e.key==="Tab") {e.preventDefault();fermer.focus();}
      };
      fermer.addEventListener("click",quitter,{once:true});
      dialogue.addEventListener("click",e=>{if(e.target===dialogue)quitter();});
      overlay.replaceChildren(dialogue);
      document.addEventListener("keydown",clavier);
      fermer.focus();
    }

    function rendreMois(a,m,planning) {
      const premier = new Date(Date.UTC(a,m-1,1));
      const nombre = new Date(Date.UTC(a,m,0)).getUTCDate();
      const f = document.createDocumentFragment();
      for (let i=0;i<(premier.getUTCDay()+6)%7;i++) {
        const vide=modele.cloneNode(true);
        vide.classList.add("lcdp-box-card-jour-in-calendrier-mois--empty");
        vide.disabled=true; vide.setAttribute("aria-hidden","true"); f.append(vide);
      }
      for (let jour=1;jour<=nombre;jour++) {
        const card=modele.cloneNode(true), date=iso(a,m,jour);
        card.dataset.date=date;
        card.classList.add("lcdp-box-card-jour-in-calendrier-mois--planning-lecture");
        card.querySelector("[data-lcdp-card-jour-mois-number]").textContent=String(jour);
        card.querySelector(".lcdp-box-card-jour-in-calendrier-mois__slots")?.remove();
        if(date===aujourdHui) card.classList.add("lcdp-box-card-jour-in-calendrier-mois--today");
        const donnee=planning?.get(date);
        card.disabled=!donnee;
        let libelle=date+" · Données non confirmées";
        if (donnee) {
          if (donnee.ouverte===false) card.classList.add("lcdp-box-card-jour-in-calendrier-mois--closed");
          if (donnee.occupe || donnee.ouverte===null) {
            const indicateur=pastille(donnee.occupe?"✓":"?");
            indicateur.setAttribute("aria-hidden","true");
            card.append(indicateur);
          }
          libelle=date+" · "+libelleOuverture(donnee.ouverte)+" · "+(donnee.occupe?"Accès abonné planifié":"Aucun accès abonné planifié");
          card.addEventListener("click",()=>ouvrirJour(donnee,card));
        }
        card.setAttribute("aria-label",libelle);
        card.title=libelle;
        f.append(card);
      }
      grille.replaceChildren(f);
    }

    async function actualiser() {
      const ticket=++sequence, a=annee, m=mois;
      moisCourant.textContent=new Intl.DateTimeFormat("fr-FR",{month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(Date.UTC(a,m-1,1))).replace(/^./,c=>c.toUpperCase());
      precedent.disabled=a===2000&&m===1;
      suivant.disabled=a===2100&&m===12;
      message.hidden=false; message.textContent="Chargement du planning…";
      grille.setAttribute("aria-busy","true");
      rendreMois(a,m,null);
      try {
        const planning=await chargerAccesPlanningParc(parc,a,m);
        if(ticket!==sequence)return;
        rendreMois(a,m,planning);
        const aucun=![...planning.values()].some(j=>j.occupe);
        message.textContent=aucun?"Aucun accès abonné planifié ce mois-ci.":"";
        message.hidden=!aucun;
      } catch(e) {
        if(ticket===sequence){message.hidden=false;message.textContent=e.message||"Données du planning indisponibles.";}
      } finally {
        if(ticket===sequence)grille.setAttribute("aria-busy","false");
      }
    }
    function deplacer(delta) {
      const d=new Date(Date.UTC(annee,mois-1+delta,1));
      annee=d.getUTCFullYear();mois=d.getUTCMonth()+1;
      actualiser();
    }
    precedent.addEventListener("click",()=>deplacer(-1));
    suivant.addEventListener("click",()=>deplacer(1));
    contenu.hidden = false;
    statut.hidden = true;
    window.LCDP_terminerAttentePageMembre?.();
    await actualiser();
  }

  // Même inventaire et mêmes composants de rendu dans PARC et dans la consultation ADMIN.
  // Les chargeurs sont fournis par chaque espace : aucune session PARC simulée.
  const vues = Object.freeze([
    ["frequentation","Fréquentation"],["planning","Planning"],["presentation","Présentation"],
    ["galerie","Galerie"],["publicite","Publicité"],["dfa","DFA"],["convention","Convention"],
    ["rdv","RDV"],["reclamation","Réclamation"],["sinistre","Sinistre"]
  ].map(([key,label]) => Object.freeze({key,label})));
  async function rendreVue(type, {parc, contenu, nav, chargerFiche: chargeur, optionsFiche = {}}) {
    if (!vues.some(v => v.key === type)) throw Error("Rubrique Parc inconnue.");
    if (!contenu || !parc?.idparc || !nav) throw Error("Contexte de rubrique Parc incomplet.");
    if (type === "presentation") {
      await afficherPresentation(parc, contenu, nav, chargeur, optionsFiche);
      return true;
    }
    if (type === "galerie") { await afficherGalerie(parc, contenu, nav, chargeur); return true; }
    if (type === "planning") { await preparerPlanning(parc, contenu, nav); return true; }
    // Convention dispose de son propre contrôleur. Les autres rubriques n'ont
    // actuellement aucun contenu métier dans l'Espace Parc.
    return false;
  }
  window.LCDP_RUBRIQUES_PARC = Object.freeze({vues, rendreVue, normaliserPlanningParc});

  async function demarrer() {
    if (!nav?.endpoint || !Object.hasOwn(nav.rubriques, type)) throw Error("Rubrique Parc indisponible.");
    const r = await fetch(nav.endpoint + "/session", {credentials:"include",cache:"no-store",headers:{Accept:"application/json"},signal:AbortSignal.timeout(15000)});
    if (r.status === 401 || r.status === 403) {nav.rediriger();return;}
    const session = await r.json().catch(() => null);
    if (!r.ok || session?.success !== true || !(session.idresp || session.id) || !Array.isArray(session.parcs)) throw Error("Session Parc indisponible.");
    const parc = nav.parcCourant(session);

    // Le lien de retour reprend le composant éditorial de MES FACTURES.
    nav.initialiserRetourAccueil(retour, parc);
    if (type !== "planning") contenu.replaceChildren();
    await Promise.all([nav.bandeau(session), nav.footer()]);
    if (!parc) throw Error("Parc non défini ou non accessible.");
    if (!nav.peutAccederRubrique(session, type)) throw Error("Cette rubrique est réservée au compte maître.");
    document.title = nav.rubriques[type] + " – " + parc.nom + " - La Clé du Parc";
    if (type === "planning") {
      document.getElementById("lcdp-cgv-titre").textContent = "Planning – " + parc.nom;
      await afficherPlanningAccesParc(parc, contenu, nav);
    }
    else await rendreVue(type, {parc, contenu, nav, chargerFiche});
    contenu.hidden = false;
    statut.hidden = true;
  }
  if (!type) return; // Import du moteur de rendu seul, notamment dans ADMIN.
  window.addEventListener("pageshow", e => { if(e.persisted) location.reload(); });
  demarrer().catch(e => {statut.textContent = e.message || "Rubrique Parc indisponible.";}).finally(() => window.LCDP_terminerAttentePageMembre?.());
})();
