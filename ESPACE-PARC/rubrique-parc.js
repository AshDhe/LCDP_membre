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


  // Lecture des seuls accès confirmés, dans le périmètre de la session PARC.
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
    if (!r.ok) throw Error("Données des accès planifiés indisponibles.");
    const d = await r.json().catch(() => null);
    if (d?.success !== true || d.idparc !== parc.idparc || d.annee !== annee ||
        d.mois !== mois || !Array.isArray(d.planning)) {
      throw Error("Données des accès planifiés non confirmées.");
    }
    const prefixe = String(annee) + "-" + String(mois).padStart(2,"0") + "-";
    const jours = new Date(Date.UTC(annee, mois, 0)).getUTCDate();
    const acces = new Map();
    for (const jour of d.planning) {
      const date = jour?.date;
      if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !date.startsWith(prefixe) ||
          Number(date.slice(-2)) < 1 || Number(date.slice(-2)) > jours ||
          !Array.isArray(jour.plages) || jour.plages.some(p => !/^plage[1-5]$/.test(p)) || acces.has(date)) {
        throw Error("Données des accès planifiés non conformes.");
      }
      acces.set(date, new Set(jour.plages));
    }
    return acces;
  }


  async function afficherFrequentationParc(parc, contenu, navigation) {
    // Réutiliser la box, la navigation et les cards de lecture du planning commun.
    const [fMois,fJour,fHeure] = await Promise.all([
      navigation.fragment(navigation.objet("/HTMLBASE/04-calendrier-mois.html")),
      navigation.fragment(navigation.objet("/HTMLBASE/04-calendrier-jour.html")),
      navigation.fragment(navigation.objet("/HTMLBASE/04-card-heure-in-calendrier-jour.html"))
    ]);
    const moisBox=fMois.querySelector("[data-lcdp-box-calendrier-mois]");
    const jourBox=fJour.querySelector("[data-lcdp-box-calendrier-jour]");
    const cardHeure=fHeure.querySelector("[data-lcdp-card-heure-jour]");
    if(!moisBox||!jourBox||!cardHeure||!window.LCDP_BarChart) throw Error("Objets du planning indisponibles.");
    moisBox.removeAttribute("role"); moisBox.removeAttribute("aria-modal");
    moisBox.classList.add("lcdp-box-calendrier-mois--mes-acces","lcdp-box-calendrier-mois--inline");
    moisBox.querySelector(".lcdp-box-calendrier-mois__header").remove();
    moisBox.querySelector("[data-lcdp-calendrier-mois-close]").remove();
    moisBox.querySelector(".lcdp-box-calendrier-mois__weekdays").remove();
    const moisNav=moisBox.querySelector(".lcdp-box-calendrier-mois__navigation");
    const navJour=moisNav.cloneNode(true);
    const moisLabel=moisNav.querySelector("[data-lcdp-calendrier-mois-current]");
    const moisMessage=moisBox.querySelector("[data-lcdp-calendrier-mois-message]");
    moisMessage.setAttribute("role","status"); moisMessage.setAttribute("aria-live","polite");
    const graphique=document.createElement("div");
    const note=document.createElement("p");
    note.textContent="Plages avec au moins un accès planifié par jour. Le nombre de visiteurs n’est pas communiqué par le service de planning.";
    moisBox.querySelector("[data-lcdp-calendrier-mois-grid]").replaceWith(graphique,note);
    moisBox.querySelector(".lcdp-box-calendrier-mois__body").setAttribute("aria-label","Fréquentation mensuelle");

    // La box inline du mois fournit le cadre ; les objets jour et heure restent
    // ceux du planning partagé, sans overlay, commande de réservation ni CSS local.
    const cadreJour=moisBox.cloneNode(false);
    cadreJour.removeAttribute("data-lcdp-box-calendrier-mois");
    const cadre=moisBox.querySelector(".lcdp-box-calendrier-mois__card").cloneNode(false);
    cadreJour.append(cadre);
    const jourEntete=jourBox.querySelector(".lcdp-box-calendrier-jour__header");
    const jourCorps=jourBox.querySelector(".lcdp-box-calendrier-jour__body");
    const jourTitre=jourEntete.querySelector("[data-lcdp-calendrier-jour-title]");
    jourTitre.textContent="Planning du jour";
    jourEntete.querySelector("[data-lcdp-calendrier-jour-meta]").remove();
    jourEntete.append(navJour);
    jourCorps.setAttribute("aria-label","Accès planifiés du jour");
    const jourLabel=navJour.querySelector("[data-lcdp-calendrier-mois-current]");
    jourLabel.setAttribute("aria-live","polite");
    const jourPrev=navJour.querySelector("[data-lcdp-calendrier-mois-prev]");
    const jourNext=navJour.querySelector("[data-lcdp-calendrier-mois-next]");
    jourPrev.setAttribute("aria-label","Jour précédent"); jourNext.setAttribute("aria-label","Jour suivant");
    const jourMessage=jourCorps.querySelector("[data-lcdp-calendrier-jour-message]");
    jourMessage.setAttribute("role","status");
    const grille=jourCorps.querySelector("[data-lcdp-calendrier-jour-grid]");
    cadre.append(jourEntete,jourCorps);
    const hoteMois=contenu.querySelector("#lcdp-planifier-calendrier-slot");
    const hoteJour=contenu.querySelector("#lcdp-frequentation-jour-slot");
    if(!hoteMois||!hoteJour) throw Error("Hôtes de fréquentation indisponibles.");
    hoteMois.replaceChildren(moisBox); hoteJour.replaceChildren(cadreJour);
    const maintenant=new Intl.DateTimeFormat("fr-FR",{timeZone:"Europe/Paris",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
    const part=nom=>Number(maintenant.find(p=>p.type===nom).value);
    const iso=(a,m,j)=>String(a).padStart(4,"0")+"-"+String(m).padStart(2,"0")+"-"+String(j).padStart(2,"0");
    const aujourdHui=iso(part("year"),part("month"),part("day"));
    let selection=aujourdHui, acces=null, sequence=0;
    const dateLongue=new Intl.DateTimeFormat("fr-FR",{weekday:"long",day:"numeric",month:"long",year:"numeric",timeZone:"UTC"});
    const moisLong=new Intl.DateTimeFormat("fr-FR",{month:"long",year:"numeric",timeZone:"UTC"});
    const dateUTC=cle=>new Date(cle+"T00:00:00Z");
    function rendreJour(){
      jourLabel.textContent=dateLongue.format(dateUTC(selection));
      grille.replaceChildren();
      jourMessage.hidden=Boolean(acces);
      jourMessage.textContent=acces?"":"Accès planifiés non confirmés.";
      if(!acces)return;
      const occupees=acces.get(selection)||new Set();
      for(let i=1;i<=5;i++){
        const occupe=occupees.has("plage"+i);
        const modele=cardHeure.cloneNode(true);
        const card=document.createElement("div");
        card.className=modele.className;
        card.classList.add("lcdp-box-card-heure-in-calendrier-jour--planning-lecture",
          occupe?"lcdp-box-card-heure-in-calendrier-jour--vert":"lcdp-box-card-heure-in-calendrier-jour--gris-clair");
        card.append(...modele.childNodes);
        card.querySelector("[data-lcdp-card-heure-jour-label]").textContent="Plage "+i+" — "+(occupe?"Accès planifié":"Aucun accès planifié");
        grille.append(card);
      }
    }
    function rendreGraphique(){
      graphique.replaceChildren();
      if(!acces)return;
      const d=dateUTC(selection),a=d.getUTCFullYear(),m=d.getUTCMonth()+1;
      const n=new Date(Date.UTC(a,m,0)).getUTCDate();
      const valeurs=Array.from({length:n},(_,i)=>{
        const cle=iso(a,m,i+1);
        return {cle,jour:i+1,libelle:dateLongue.format(dateUTC(cle)),nombre:acces.get(cle)?.size||0};
      });
      window.LCDP_BarChart.rendre(graphique,{valeurs,selection,unite:"plage(s) avec accès planifié",choisir:cle=>{
        selection=cle;
        // Préserver le focus clavier lors de la mise à jour de la sélection.
        const index=valeurs.findIndex(v=>v.cle===cle);
        const focus=graphique.contains(document.activeElement);
        rendreGraphique(); rendreJour();
        if(focus)graphique.querySelectorAll('[role="button"]')[index]?.focus();
      }});
    }
    async function actualiser(){
      const ticket=++sequence, d=dateUTC(selection),a=d.getUTCFullYear(),m=d.getUTCMonth()+1;
      moisLabel.textContent=moisLong.format(d).replace(/^./,c=>c.toUpperCase());
      acces=null; rendreGraphique(); rendreJour();
      graphique.setAttribute("aria-busy","true");
      moisMessage.hidden=false; moisMessage.textContent="Chargement des accès planifiés…";
      jourMessage.textContent="Chargement des accès planifiés…";
      try{
        const donnees=await chargerAccesPlanningParc(parc,a,m);
        if(ticket!==sequence)return;
        acces=donnees; rendreGraphique(); rendreJour();
        moisMessage.hidden=[...acces.values()].some(p=>p.size);
        moisMessage.textContent=moisMessage.hidden?"":"Aucun accès planifié ce mois-ci.";
      }catch(e){
        if(ticket===sequence){
          acces=null; rendreGraphique(); rendreJour();
          moisMessage.hidden=false; moisMessage.textContent=e.message||"Données indisponibles.";
        }
      }finally{if(ticket===sequence)graphique.setAttribute("aria-busy","false");}
    }
    function deplacerMois(delta){
      const d=dateUTC(selection);
      const cible=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+delta,1)).toISOString().slice(0,10);
      selection=cible.slice(0,7)===aujourdHui.slice(0,7)?aujourdHui:cible;
      actualiser();
    }
    function deplacerJour(delta){
      const d=dateUTC(selection), ancien=selection.slice(0,7);
      d.setUTCDate(d.getUTCDate()+delta);
      selection=d.toISOString().slice(0,10);
      if(selection.slice(0,7)!==ancien)actualiser();
      else{rendreGraphique();rendreJour();}
    }
    moisNav.querySelector("[data-lcdp-calendrier-mois-prev]").addEventListener("click",()=>deplacerMois(-1));
    moisNav.querySelector("[data-lcdp-calendrier-mois-next]").addEventListener("click",()=>deplacerMois(1));
    jourPrev.addEventListener("click",()=>deplacerJour(-1)); jourNext.addEventListener("click",()=>deplacerJour(1));
    contenu.hidden=false; statut.hidden=true; window.LCDP_terminerAttentePageMembre?.();
    if(typeof ResizeObserver==="function"){
      let largeur=graphique.clientWidth;
      const observer=new ResizeObserver(()=>{
        if(graphique.clientWidth!==largeur){largeur=graphique.clientWidth;rendreGraphique();}
      });
      observer.observe(graphique);
      window.addEventListener("pagehide",()=>observer.disconnect(),{once:true});
    }
    await actualiser();
  }

  async function afficherPlanningAccesParc(parc, contenu, navigation) {
    // Mêmes fragments que MES ACCÈS et PLANIFIER. Aucun style local.
    const [fCal, fJour] = await Promise.all([
      navigation.fragment(navigation.objet("/HTMLBASE/04-calendrier-mois.html")),
      navigation.fragment(navigation.objet("/HTMLBASE/04-card-jour-in-calendrier-mois.html"))
    ]);
    const cal = fCal.querySelector("[data-lcdp-box-calendrier-mois]");
    const modele = fJour.querySelector("[data-lcdp-card-jour-mois]");
    const grille = cal?.querySelector("[data-lcdp-calendrier-mois-grid]");
    const moisCourant = cal?.querySelector("[data-lcdp-calendrier-mois-current]");
    const message = cal?.querySelector("[data-lcdp-calendrier-mois-message]");
    const precedent = cal?.querySelector("[data-lcdp-calendrier-mois-prev]");
    const suivant = cal?.querySelector("[data-lcdp-calendrier-mois-next]");
    if (!modele || !grille || !moisCourant || !message || !precedent || !suivant) throw Error("Gabarit du planning indisponible.");
    cal.removeAttribute("role");
    cal.removeAttribute("aria-modal");
    cal.classList.add("lcdp-box-calendrier-mois--mes-acces", "lcdp-box-calendrier-mois--inline");
    cal.querySelector(".lcdp-box-calendrier-mois__header")?.remove();
    cal.querySelector("[data-lcdp-calendrier-mois-close]")?.remove();
    message.setAttribute("role","status");
    message.setAttribute("aria-live","polite");

    // Légende de MES ACCÈS, avec la variante verte du calendrier commun.
    const legende = document.createElement("div");
    legende.className = "lcdp-box-legende lcdp-planifier-legende-planning";
    legende.setAttribute("aria-label","Légende du planning");
    const legendeContenu = document.createElement("div");
    legendeContenu.className = "lcdp-box-legende__contenu";
    const ligne = document.createElement("div");
    ligne.className = "lcdp-box-legende__ligne";
    const item = document.createElement("span");
    item.className = "lcdp-box-legende__item";
    const carre = document.createElement("span");
    carre.className = "lcdp-box-legende__carre lcdp-box-legende__carre--vert";
    carre.setAttribute("aria-hidden","true");
    const texte = document.createElement("span");
    texte.className = "lcdp-box-legende__libelle";
    texte.textContent = "Accès planifié";
    item.append(carre,texte); ligne.append(item); legendeContenu.append(ligne); legende.append(legendeContenu);
    cal.querySelector(".lcdp-box-calendrier-mois__body").append(legende);
    const hote = contenu.querySelector("#lcdp-planifier-calendrier-slot");
    if (!hote) throw Error("Hôte du calendrier indisponible.");
    hote.replaceChildren(cal);

    const parties = new Intl.DateTimeFormat("fr-FR",{timeZone:"Europe/Paris",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
    const part = nom => Number(parties.find(p=>p.type===nom).value);
    let annee = part("year"), mois = part("month"), sequence = 0;
    const iso = (a,m,j) => String(a) + "-" + String(m).padStart(2,"0") + "-" + String(j).padStart(2,"0");
    const aujourdHui = iso(annee,mois,part("day"));

    function rendreMois(a,m,acces) {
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
        // Les couleurs d’ouverture PLANIFIER ne s’appliquent pas à cette lecture PARC.
        card.dataset.date=date;
        card.tabIndex=-1;
        card.setAttribute("aria-disabled","true");
        card.querySelector("[data-lcdp-card-jour-mois-number]").textContent=String(jour);
        if(date===aujourdHui) card.classList.add("lcdp-box-card-jour-in-calendrier-mois--today");
        const occupes=acces?.get(date) || new Set();
        for(const slot of card.querySelectorAll("[data-lcdp-card-jour-mois-slot]")) {
          const occupe=occupes.has(slot.dataset.lcdpCardJourMoisSlot);
          // Garder les cinq positions : aucune information d'ouverture.
          slot.classList.add(occupe?"lcdp-box-card-jour-in-calendrier-mois__slot--vert":"lcdp-box-card-jour-in-calendrier-mois__slot--gris-clair");
          slot.hidden=!acces;
        }
        const libelle=date+(acces?(occupes.size?" · "+[...occupes].sort().map(p=>"Plage "+p.slice(-1)+" : accès planifié").join(" · "):" · Aucun accès planifié"):" · Accès planifiés non confirmés");
        card.setAttribute("aria-label",libelle);
        card.title=libelle;
        f.append(card);
      }
      grille.replaceChildren(f);
    }

    async function actualiser() {
      const ticket=++sequence, a=annee, m=mois;
      moisCourant.textContent=new Intl.DateTimeFormat("fr-FR",{month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(Date.UTC(a,m-1,1))).replace(/^./,c=>c.toUpperCase());
      message.hidden=false; message.textContent="Chargement des accès planifiés…";
      grille.setAttribute("aria-busy","true");
      rendreMois(a,m,null);
      try {
        const acces=await chargerAccesPlanningParc(parc,a,m);
        if(ticket!==sequence)return;
        rendreMois(a,m,acces);
        const aucun=![...acces.values()].some(p=>p.size);
        message.textContent=aucun?"Aucun accès planifié ce mois-ci.":"";
        message.hidden=!aucun;
      } catch(e) {
        if(ticket===sequence){message.hidden=false;message.textContent=e.message||"Données des accès planifiés indisponibles.";}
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
  window.LCDP_RUBRIQUES_PARC = Object.freeze({vues, rendreVue});

  async function demarrer() {
    if (!nav?.endpoint || !Object.hasOwn(nav.rubriques, type)) throw Error("Rubrique Parc indisponible.");
    const r = await fetch(nav.endpoint + "/session", {credentials:"include",cache:"no-store",headers:{Accept:"application/json"},signal:AbortSignal.timeout(15000)});
    if (r.status === 401 || r.status === 403) {nav.rediriger();return;}
    const session = await r.json().catch(() => null);
    if (!r.ok || session?.success !== true || !(session.idresp || session.id) || !Array.isArray(session.parcs)) throw Error("Session Parc indisponible.");
    const parc = nav.parcCourant(session);

    // Le lien de retour reprend le composant éditorial de MES FACTURES.
    nav.initialiserRetourAccueil(retour, parc);
    if (type !== "planning" && type !== "frequentation") contenu.replaceChildren();
    await Promise.all([nav.bandeau(session), nav.footer()]);
    if (!parc) throw Error("Parc non défini ou non accessible.");
    if (!nav.peutAccederRubrique(session, type)) throw Error("Cette rubrique est réservée au compte maître.");
    document.title = nav.rubriques[type] + " – " + parc.nom + " - La Clé du Parc";
    if (type === "planning") {
      document.getElementById("lcdp-cgv-titre").textContent = "Planning – " + parc.nom;
      await afficherPlanningAccesParc(parc, contenu, nav);
    }
    else if (type === "frequentation") {
      document.getElementById("lcdp-cgv-titre").textContent = "Fréquentation – " + parc.nom;
      await afficherFrequentationParc(parc, contenu, nav);
    }
    else await rendreVue(type, {parc, contenu, nav, chargerFiche});
    contenu.hidden = false;
    statut.hidden = true;
  }
  if (!type) return; // Import du moteur de rendu seul, notamment dans ADMIN.
  window.addEventListener("pageshow", e => { if(e.persisted) location.reload(); });
  demarrer().catch(e => {statut.textContent = e.message || "Rubrique Parc indisponible.";}).finally(() => window.LCDP_terminerAttentePageMembre?.());
})();
