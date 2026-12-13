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


  // Comptage de fréquentation, indépendant du critère de réservation.
  function totalPersonnesAttendues(jour) {
    const total = jour.detail.reduce((s,p)=>s+p.abonnes+p.invites,0);
    if (!Number.isSafeInteger(total) || total < 0) throw Error("Effectif journalier non conforme.");
    return total;
  }

  // Simulation locale à la page Fréquentation : aucune écriture ni réservation.
  function estParcSimulationBoumois(parc) {
    return /\bboumois\b/i.test(String(parc?.nom || ""));
  }
  function construireSimulationFrequentation(parc, annee, mois) {
    if (!estParcSimulationBoumois(parc) || annee !== 2026 || mois !== 11) return null;
    const effectifs = new Map([
      [1, [[1,1,1]]],
      [5, [[2,2,1]]],
      [12, [[1,1,1],[3,1,1]]],
      [19, [[4,1,0]]],
      [26, [[2,3,2]]]
    ]);
    const planning = Array.from({length:30},(_,i)=>{
      const date = "2026-11-"+String(i+1).padStart(2,"0");
      const lignes = effectifs.get(i+1) || [];
      return {
        date, ouverte:null,
        detail:Array.from({length:5},(_,j)=>{
          const ligne=lignes.find(l=>l[0]===j+1);
          return {plage:"plage"+(j+1),ouverte:null,horaires:[],abonnes:ligne?.[1]??0,invites:ligne?.[2]??0};
        })
      };
    });
    return normaliserPlanningParc({success:true,idparc:parc.idparc,annee,mois,planning},parc.idparc,annee,mois);
  }

  async function afficherFrequentationParc(parc, contenu, navigation) {
    if (!window.LCDP_BarChart) await script(navigation.objet("/CSSBASE/bar-chart-dynamique/bar-chart-dynamique.js"));
    if (!window.LCDP_ACCORDEON) await script(navigation.objet("/JSBASE/01-accordeon.js"));
    if (!window.LCDP_TABLE_LECTURE) await script(navigation.objet("/JSBASE/05-table-lecture.js"));
    const charger=chemin=>navigation.fragment(navigation.objet(chemin));
    const [fNav, fTable, fTexte] = await Promise.all([
      charger("/HTMLBASE/01-navigation-droite-gauche.html"),
      charger("/HTMLBASE/05-table-lecture.html"),
      charger("/HTMLBASE/01-text.html")
    ]);
    const zoneAccordeon=contenu.querySelector("#lcdp-frequentation-accordeon");
    const zoneMois=contenu.querySelector("#lcdp-frequentation-mois");
    const modeleNav=fNav.querySelector("[data-lcdp-navigation-droite-gauche]");
    const table=fTable.querySelector("[data-lcdp-table-lecture]");
    const boite=fTexte.querySelector("[data-lcdp-boxtext]");
    if(!zoneAccordeon||!zoneMois||!modeleNav||!table||!boite||!window.LCDP_ACCORDEON||!window.LCDP_BarChart||!window.LCDP_TABLE_LECTURE) throw Error("Objets communs indisponibles.");

    // Le contrôleur officiel construit et pilote l'accordéon entier.
    await window.LCDP_ACCORDEON.afficher(zoneAccordeon,[{id:"jour",titre:"Fréquentation du jour",html:""}],{ouvrirPremier:false});
    const repli=zoneAccordeon.querySelector("[data-lcdp-accordeon-question]");
    const panneau=zoneAccordeon.querySelector("[data-lcdp-accordeon-panel]");
    const corpsJour=zoneAccordeon.querySelector("[data-lcdp-accordeon-contenu]");
    const corpsMois=boite.querySelector("[data-lcdp-boxtext-content]");
    if(!repli||!panneau||!corpsJour||!corpsMois)throw Error("Gabarits communs incomplets.");
    // Même table de lecture que Mes points : pas de cartes de réservation ni de titre de liste.
    const zoneTable=document.createElement("div");
    zoneTable.append(table);
    const lecture=window.LCDP_TABLE_LECTURE.initialiser({
      slot:zoneTable,ariaLabel:"Fréquentation par plage",emptyMessage:"Données du jour indisponibles.",
      columns:[{key:"plage",label:"Plage"},{key:"horaires",label:"Horaires"},{key:"personnes",label:"Personnes",type:"number"}],rows:[]
    });
    boite.querySelector("[data-lcdp-boxtext-title]").remove();
    boite.setAttribute("aria-label","Fréquentation mensuelle");
    const creerNote=()=>{
      // La note ne doit pas être un enfant p direct de lcdp-editorial-copy :
      // son style existant serait remplacé par le style éditorial c085.
      const zone=document.createElement("div");
      const note=document.createElement("p");
      note.className="lcdp-box-formulaire__note";
      note.setAttribute("role","status");note.setAttribute("aria-live","polite");
      zone.append(note);
      return {zone,note};
    };
    const bilanJour=creerNote(), bilanMois=creerNote();
    const jourMessage=bilanJour.note, moisMessage=bilanMois.note;
    const graphique=document.createElement("div");
    graphique.setAttribute("aria-label","Personnes attendues par jour");
    function installerNav(parent,jour){
      const racine=modeleNav.cloneNode(true);
      const precedent=racine.querySelector("[data-lcdp-navigation-gauche]");
      const suivant=racine.querySelector("[data-lcdp-navigation-droite]");
      const label=racine.querySelector("[data-lcdp-navigation-valeur]");
      racine.setAttribute("aria-label",jour?"Navigation par jour":"Navigation par mois");
      precedent.hidden=false;suivant.hidden=false;
      precedent.setAttribute("aria-label",jour?"Jour précédent":"Mois précédent");
      suivant.setAttribute("aria-label",jour?"Jour suivant":"Mois suivant");
      parent.append(racine);
      return {precedent,suivant,label};
    }
    const jn=installerNav(corpsJour,true), mn=installerNav(corpsMois,false);
    corpsJour.append(zoneTable,bilanJour.zone);
    corpsMois.append(graphique,bilanMois.zone);
    zoneMois.replaceChildren(boite);
    const parties=new Intl.DateTimeFormat("fr-FR",{timeZone:"Europe/Paris",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
    const part=nom=>Number(parties.find(p=>p.type===nom).value);
    const iso=(a,m,j)=>String(a).padStart(4,"0")+"-"+String(m).padStart(2,"0")+"-"+String(j).padStart(2,"0");
    const aujourdHui=iso(part("year"),part("month"),part("day"));
    let selection=aujourdHui, acces=null, sequence=0, simulationAffichee=false;
    const dateLongue=new Intl.DateTimeFormat("fr-FR",{weekday:"long",day:"numeric",month:"long",year:"numeric",timeZone:"UTC"});
    const moisLong=new Intl.DateTimeFormat("fr-FR",{month:"long",year:"numeric",timeZone:"UTC"});
    const dateUTC=cle=>new Date(cle+"T00:00:00Z");
    function synchroniserVues(){
      const ouvert=!panneau.hidden;
      zoneMois.hidden=ouvert;zoneMois.inert=ouvert;
      if(!ouvert)rendreGraphique();
    }
    function rendreJour(){
      jn.label.textContent=dateLongue.format(dateUTC(selection));
      zoneTable.hidden=true;
      jourMessage.hidden=false;
      jourMessage.textContent="Accès planifiés non confirmés.";
      const jour=acces?.get(selection);
      if(!jour)return;
      const total=totalPersonnesAttendues(jour);
      jourMessage.textContent=simulationAffichee
        ? "Simulation : "+total+" personne"+(total>1?"s fictives.":" fictive.")
        : total===0?"Aucune personne attendue ce jour.":total===1?"1 personne attendue ce jour.":total+" personnes attendues ce jour.";
      lecture.mettreAJour(jour.detail.map(p=>({
        plage:"Plage "+p.plage.slice(-1),
        horaires:p.ouverte===true?p.horaires.map(h=>h.debut+" – "+h.fin).join(" / "):p.ouverte===false?"Fermée":"Non confirmés",
        personnes:p.abonnes+p.invites
      })));
      zoneTable.hidden=false;
    }
    function rendreGraphique(){
      graphique.replaceChildren();
      if(!acces||zoneMois.hidden)return;
      const d=dateUTC(selection),a=d.getUTCFullYear(),m=d.getUTCMonth()+1;
      const n=new Date(Date.UTC(a,m,0)).getUTCDate();
      const valeurs=Array.from({length:n},(_,i)=>{
        const cle=iso(a,m,i+1);
        return {cle,jour:i+1,libelle:dateLongue.format(dateUTC(cle)),nombre:totalPersonnesAttendues(acces.get(cle))};
      });
      window.LCDP_BarChart.rendre(graphique,{valeurs,selection,unite:simulationAffichee?"personne(s) fictive(s)":"personne(s) attendue(s)",choisir:cle=>{
        selection=cle; rendreJour(); if(panneau.hidden)repli.click(); repli.focus();
      }});
    }
    async function actualiser(){
      const ticket=++sequence, d=dateUTC(selection),a=d.getUTCFullYear(),m=d.getUTCMonth()+1;
      mn.label.textContent=moisLong.format(d).replace(/^./,c=>c.toUpperCase());
      acces=null; simulationAffichee=false; rendreGraphique(); rendreJour();
      graphique.setAttribute("aria-busy","true");
      moisMessage.hidden=false; moisMessage.textContent="Chargement de la fréquentation…";
      jourMessage.textContent="Chargement du planning…";
      try{
        const simulation=construireSimulationFrequentation(parc,a,m);
        const donnees=simulation || await chargerPlanningDetailParc(parc,a,m);
        if(ticket!==sequence)return;
        simulationAffichee=Boolean(simulation);
        acces=donnees; rendreGraphique(); rendreJour();
        moisMessage.hidden=false;
        moisMessage.textContent=simulationAffichee?"Données fictives · 15 personnes en novembre 2026":([...acces.values()].some(j=>totalPersonnesAttendues(j)>0)?"Personnes attendues par jour":"Aucune fréquentation prévue ce mois-ci.");
      }catch(e){
        if(ticket===sequence){
          acces=null; rendreGraphique(); rendreJour();
          moisMessage.hidden=false; moisMessage.textContent=e.message||"Données indisponibles.";
          jourMessage.textContent=moisMessage.textContent;
        }
      }finally{if(ticket===sequence)graphique.setAttribute("aria-busy","false");}
    }
    function deplacerMois(delta){
      const d=dateUTC(selection);
      const cible=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+delta,1)).toISOString().slice(0,10);
      if(cible.slice(0,4)<"2000"||cible.slice(0,4)>"2100")return;
      selection=cible.slice(0,7)===aujourdHui.slice(0,7)?aujourdHui:cible;
      actualiser();
    }
    function deplacerJour(delta){
      const d=dateUTC(selection), ancien=selection.slice(0,7);
      d.setUTCDate(d.getUTCDate()+delta);
      const cible=d.toISOString().slice(0,10);
      if(cible.slice(0,4)<"2000"||cible.slice(0,4)>"2100")return;
      selection=cible;
      if(selection.slice(0,7)!==ancien)actualiser();
      else{rendreGraphique();rendreJour();}
    }
    repli.addEventListener("click",synchroniserVues);
    mn.precedent.addEventListener("click",()=>deplacerMois(-1));mn.suivant.addEventListener("click",()=>deplacerMois(1));
    jn.precedent.addEventListener("click",()=>deplacerJour(-1));jn.suivant.addEventListener("click",()=>deplacerJour(1));
    contenu.hidden=false; statut.hidden=true; window.LCDP_terminerAttentePageMembre?.();
    synchroniserVues();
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

  async function chargerPlanningDetailParc(parc, annee, mois) {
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

  function creerCartePlanningParc(modeleHeure,p) {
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
    if (p.ouverte!==false || p.abonnes>0) {
      const badge = document.createElement("span");
      badge.className = "lcdp-ui-badge lcdp-ui-badge--neutral lcdp-ui-badge--compact";
      badge.textContent = p.abonnes+" + "+p.invites;
      label.append(document.createTextNode(" "),badge);
    }
    card.setAttribute("aria-label",description+" · "+p.abonnes+" abonné(s), "+p.invites+" invité(s)");
    return card;
  }

  // Le calendrier membre distingue les jours disposant d'une plage ouverte.
  // Seul un accès planifié sur un jour ouvert autorise la consultation Parc.
  function etatJourPlanningParc(jour) {
    const ouvert = jour?.ouverte === true;
    return {ouvert, presence: ouvert && jour?.occupe === true};
  }

  async function afficherPlanningAccesParc(parc, contenu, navigation, {rendezVous = false} = {}) {
    // Réutilisation des quatre gabarits de MES ACCÈS et PLANIFIER, sans CSS local.
    const [fCal, fJour, fDetail, fHeure] = await Promise.all([
      navigation.fragment(navigation.objet("/HTMLBASE/04-calendrier-mois.html")),
      navigation.fragment(navigation.objet("/HTMLBASE/04-card-jour-in-calendrier-mois.html")),
      navigation.fragment(navigation.objet("/HTMLBASE/04-calendrier-jour.html")),
      rendezVous ? Promise.resolve(null) : navigation.fragment(navigation.objet("/HTMLBASE/04-card-heure-in-calendrier-jour.html"))
    ]);
    const cal = fCal.querySelector("[data-lcdp-box-calendrier-mois]");
    const modele = fJour.querySelector("[data-lcdp-card-jour-mois]");
    const modeleDetail = fDetail.querySelector("[data-lcdp-box-calendrier-jour]");
    const modeleHeure = fHeure?.querySelector("[data-lcdp-card-heure-jour]");
    const grille = cal?.querySelector("[data-lcdp-calendrier-mois-grid]");
    const moisCourant = cal?.querySelector("[data-lcdp-calendrier-mois-current]");
    const message = cal?.querySelector("[data-lcdp-calendrier-mois-message]");
    const precedent = cal?.querySelector("[data-lcdp-calendrier-mois-prev]");
    const suivant = cal?.querySelector("[data-lcdp-calendrier-mois-next]");
    const overlay = document.getElementById("lcdp-lightbox-slot");
    if (!modele || !modeleDetail || (!rendezVous && !modeleHeure) || !grille || !moisCourant || !message || !precedent || !suivant || !overlay) throw Error("Gabarit du planning indisponible.");
    cal.removeAttribute("role");
    cal.removeAttribute("aria-modal");
    cal.classList.add("lcdp-box-calendrier-mois--mes-acces", "lcdp-box-calendrier-mois--inline");
    cal.querySelector(".lcdp-box-calendrier-mois__header")?.remove();
    cal.querySelector("[data-lcdp-calendrier-mois-close]")?.remove();
    message.setAttribute("role","status");
    message.setAttribute("aria-live","polite");

    const mentionVide = document.createElement("p");
    mentionVide.className = "lcdp-box-formulaire__note";
    mentionVide.setAttribute("role","status");
    mentionVide.setAttribute("aria-live","polite");
    mentionVide.textContent = "Aucun accès planifié ce mois-ci.";
    mentionVide.hidden = true;
    if (!rendezVous) {
      const legende = document.createElement("div");
      legende.className = "lcdp-box-legende lcdp-planifier-legende-planning";
      legende.setAttribute("aria-label","Légende du planning");
      const legendeContenu = document.createElement("div");
      legendeContenu.className = "lcdp-box-legende__contenu";
      const ligne = document.createElement("div");
      ligne.className = "lcdp-box-legende__ligne";
      for (const [classe, libelle] of [
        ["","Fond vert : parc ouvert"],["","Fond blanc : parc fermé"],
        ["lcdp-box-legende__carre--bleu-fonce","Accès planifié"]
      ]) {
        const item = document.createElement("span");
        item.className = "lcdp-box-legende__item";
        if (classe) {
          const indicateur = document.createElement("span");
          indicateur.className = "lcdp-box-legende__carre " + classe;
          indicateur.setAttribute("aria-hidden","true");
          item.append(indicateur);
        }
        const texte = document.createElement("span");
        texte.className = "lcdp-box-legende__libelle";
        texte.textContent = libelle;
        item.append(texte); ligne.append(item);
      }
      legendeContenu.append(ligne); legende.append(legendeContenu);
      cal.querySelector(".lcdp-box-calendrier-mois__body").append(legende, mentionVide);
    } else cal.querySelector(".lcdp-box-calendrier-mois__body").setAttribute("aria-label","Rendez-vous mensuels");
    const hote = contenu.querySelector("#lcdp-planifier-calendrier-slot") || (rendezVous ? contenu : null);
    if (!hote) throw Error("Hôte du calendrier indisponible.");
    hote.replaceChildren(cal);

    const parties = new Intl.DateTimeFormat("fr-FR",{timeZone:"Europe/Paris",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
    const part = nom => Number(parties.find(p=>p.type===nom).value);
    let annee = part("year"), mois = part("month"), sequence = 0;
    const iso = (a,m,j) => String(a) + "-" + String(m).padStart(2,"0") + "-" + String(j).padStart(2,"0");
    const aujourdHui = iso(annee,mois,part("day"));
    const libelleOuverture = v => v===true ? "Parc ouvert" : "Parc fermé";
    const formatJour = new Intl.DateTimeFormat("fr-FR",{weekday:"long",day:"numeric",month:"long",year:"numeric",timeZone:"UTC"});

    function ouvrirJour(jour, declencheur) {
      const dialogue = modeleDetail.cloneNode(true);
      const titre = dialogue.querySelector("[data-lcdp-calendrier-jour-title]");
      const meta = dialogue.querySelector("[data-lcdp-calendrier-jour-meta]");
      const grilleJour = dialogue.querySelector("[data-lcdp-calendrier-jour-grid]");
      const fermer = dialogue.querySelector("[data-lcdp-calendrier-jour-close]");
      if (!titre || !meta || !grilleJour || !fermer) throw Error("Gabarit journalier incomplet.");
      titre.textContent = formatJour.format(new Date(jour.date+"T12:00:00Z"));
      dialogue.setAttribute("aria-label",(rendezVous ? "Rendez-vous – " : "Planning du parc – ")+titre.textContent);
      meta.textContent = rendezVous ? "" : libelleOuverture(jour.ouverte) + " · Abonnés + invités";
      dialogue.querySelector(".lcdp-box-calendrier-jour__body")?.setAttribute("aria-label",rendezVous ? "Rendez-vous du jour" : "Plages du jour");
      if (rendezVous) dialogue.querySelector("[data-lcdp-box-liste-card]")?.setAttribute("aria-label","Rendez-vous");
      else for (const p of jour.detail) grilleJour.append(creerCartePlanningParc(modeleHeure,p));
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
        const slots=card.querySelector(".lcdp-box-card-jour-in-calendrier-mois__slots");
        if(date===aujourdHui) card.classList.add("lcdp-box-card-jour-in-calendrier-mois--today");
        const donnee=planning?.get(date);
        const etat=etatJourPlanningParc(donnee);
        card.disabled=!rendezVous && !etat.presence;
        let libelle=date;
        if (rendezVous || !etat.presence) slots?.remove();
        else if (slots) {
          // Un seul trait rouge, avec la couleur Parc du planning membre.
          const marque=slots.querySelector("[data-lcdp-card-jour-mois-slot]");
          if (marque) {
            marque.classList.add("lcdp-box-card-jour-in-calendrier-mois__slot--rouge","lcdp-planifier-plage--acces-personnel");
            marque.hidden=false;
            slots.replaceChildren(marque);
          }
        }
        if (rendezVous) {
          libelle=formatJour.format(new Date(date+"T12:00:00Z"));
          card.addEventListener("click",()=>ouvrirJour({date},card));
        } else if (donnee) {
          // Réutiliser les fonds vert clair et blanc du calendrier membre.
          card.classList.add(etat.ouvert ? "lcdp-planifier-jour--abonnement-couvert" : "lcdp-box-card-jour-in-calendrier-mois--closed");
          libelle=date+" · "+libelleOuverture(etat.ouvert)+(etat.presence?" · Accès planifié":"");
          if (etat.presence) card.addEventListener("click",()=>ouvrirJour(donnee,card));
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
      if (rendezVous) {
        rendreMois(a,m,null);
        message.hidden=true; message.textContent="";
        grille.setAttribute("aria-busy","false");
        return;
      }
      mentionVide.hidden=true;
      message.hidden=false; message.textContent="Chargement du planning…";
      grille.setAttribute("aria-busy","true");
      rendreMois(a,m,null);
      try {
        const planning=await chargerPlanningDetailParc(parc,a,m);
        if(ticket!==sequence)return;
        rendreMois(a,m,planning);
        const aucun=![...planning.values()].some(j=>j.occupe);
        message.textContent="";
        message.hidden=true;
        mentionVide.hidden=!aucun;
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
    if (!rendezVous) {
      statut.hidden = true;
      window.LCDP_terminerAttentePageMembre?.();
    }
    await actualiser();
  }

  // Les deux déclarations utilisent le formulaire de référence de l'espace membre.
  const NATURES_DECLARATION = Object.freeze({reclamation:"Réclamation",sinistre:"Sinistre"});
  function construireDeclarationParc(nature,idparc,iddeclaration,objet,texte) {
    if (!Object.hasOwn(NATURES_DECLARATION,nature)) throw Error("Nature de déclaration inconnue.");
    const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if(!uuid.test(idparc)||!uuid.test(iddeclaration))throw Error("Référence de déclaration invalide.");
    const o=String(objet??"").trim(),t=String(texte??"").trim().replace(/\r\n?/g,"\n");
    if(!o||o.length>80||/[\u0000-\u001f\u007f]/u.test(o))throw Error("L’objet doit contenir entre 1 et 80 caractères.");
    if(!t||t.length>300||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(t))throw Error("La description doit contenir entre 1 et 300 caractères.");
    return {nature,idparc,iddeclaration,objet:o,texte:t};
  }

  async function afficherDeclarationParc(nature,parc,contenu,navigation) {
    const titre=NATURES_DECLARATION[nature],cfg=window.SITE_CONFIG||{};
    const endpoint=String(typeof cfg.apiUrl==="function"?cfg.apiUrl("declarations-parc-api"):"").replace(/\/+$/,"");
    if(!titre||!endpoint)throw Error("Service de déclaration indisponible.");
    // Même générateur de saisie que Mon compte et Demande de DA (ESPACE-MEMBRE).
    if(typeof window.LCDP_creerFormulaire!=="function")await script(navigation.objet("/JSBASE/03-formulaire.js"));
    if(typeof window.LCDP_creerFormulaire!=="function")throw Error("Formulaire de référence indisponible.");
    const nomParc=document.getElementById("lcdp-declaration-nom-parc");
    if(!nomParc)throw Error("Identification du parc indisponible.");
    const nom=String(parc.nom||"").trim();
    nomParc.textContent=nom ? (/^parc\b/i.test(nom)?nom:"Parc de "+nom) : "";
    nomParc.hidden=!nom;
    const noeud=(tag,classe,texte)=>{
      const el=document.createElement(tag);if(classe)el.className=classe;
      if(texte!==undefined)el.textContent=texte;return el;
    };
    const hote=noeud("div");
    const form=await window.LCDP_creerFormulaire(hote,{
      id:"lcdp-formulaire-declaration-parc",
      ariaLabel:titre+" – "+parc.nom,
      titre:"",
      sousTitre:"",
      reutiliserModeleChamp:true,
      validationNative:true,
      formClassName:"lcdp-box-formulaire--lecture",
      champs:[
        {id:"lcdp-declaration-parc-objet",name:"objet",label:"Objet",type:"text",required:true,maxlength:80,placeholder:"Objet de la déclaration (80 caractères maximum)",description:"0 / 80 caractères"},
        {id:"lcdp-declaration-parc-texte",name:"texte",label:"Description",type:"textarea",required:true,maxlength:300,placeholder:"Décrivez la situation (300 caractères maximum)",description:"0 / 300 caractères"}
      ],
      boutons:[{id:"lcdp-declaration-parc-envoyer",type:"submit",label:"Transmettre",style:"lcdp-button-primary lcdp-button--haut-etroit",disabled:true}]
    });
    if(!form)throw Error("Formulaire de référence indisponible.");
    const note=form.querySelector("[data-lcdp-formulaire-note]");
    const envoyer=form.querySelector("#lcdp-declaration-parc-envoyer");
    function champ(nom,max){
      const input=form.querySelector("#lcdp-declaration-parc-"+nom);
      const description=input?.closest("[data-lcdp-box-champ-formulaire]")?.querySelector("[data-lcdp-champ-description]");
      if(!input||!description)throw Error("Champ de référence indisponible.");
      description.id=input.id+"-description";
      input.setAttribute("aria-describedby",description.id);
      if(input.tagName==="TEXTAREA")input.rows=5;
      const compter=()=>{description.textContent=input.value.length+" / "+max+" caractères";};
      input.addEventListener("input",compter);compter();
      return {input,compter};
    }
    const objet=champ("objet",80),texte=champ("texte",300);
    if(!note||!envoyer)throw Error("Formulaire de référence incomplet.");
    note.hidden=false;note.setAttribute("role","status");note.setAttribute("aria-live","polite");
    note.textContent="Chargement des déclarations…";
    const historique=noeud("section","lcdp-editorial-card lcdp-stack-large");
    historique.setAttribute("aria-label","Historique des déclarations");
    historique.append(noeud("h2","lcdp-boxtext__title","Dernières déclarations"));
    const liste=noeud("div","lcdp-box-formulaire__fields");
    historique.append(liste);
    contenu.append(hote,historique);
    let declarations=[],envoiEnCours=false,demande=null,serviceDisponible=false;
    const dateFormat=new Intl.DateTimeFormat("fr-FR",{dateStyle:"short",timeStyle:"short",timeZone:"Europe/Paris"});
    function afficherEtat(message){note.textContent=message;}
    async function requete(methode,donnees){
      const url=new URL(endpoint+"/declarations");
      const options={method:methode,credentials:"include",cache:"no-store",headers:{Accept:"application/json"},signal:AbortSignal.timeout(35000)};
      if(methode==="GET"){url.searchParams.set("idparc",parc.idparc);url.searchParams.set("nature",nature);}
      else{options.headers["Content-Type"]="application/json";options.body=JSON.stringify(donnees);}
      const r=await fetch(url.href,options);
      const d=await r.json().catch(()=>null);
      if(!r.ok||d?.success!==true)throw Error(d?.message||"Service de déclaration indisponible.");
      if(d.idparc!==parc.idparc||d.nature!==nature)throw Error("Réponse du service non conforme.");
      return d;
    }
    function verrouiller(busy){
      envoiEnCours=busy;form.setAttribute("aria-busy",String(busy));
      envoyer.disabled=busy||!serviceDisponible;objet.input.disabled=busy;texte.input.disabled=busy;
      liste.querySelectorAll("button").forEach(b=>b.disabled=busy);
    }
    function dateLisible(v){const d=new Date(v);return Number.isFinite(d.getTime())?dateFormat.format(d):"Date indisponible";}
    function rendreHistorique(){
      liste.replaceChildren();
      if(!declarations.length){liste.append(noeud("p","lcdp-box-formulaire__note","Aucune déclaration enregistrée."));return;}
      for(const d of declarations){
        const carte=noeud("article","lcdp-box-champ-formulaire");
        carte.setAttribute("data-lcdp-box-champ-formulaire","");
        const entete=noeud("div","lcdp-box-champ-formulaire__label-zone");
        entete.append(noeud("h3","lcdp-box-champ-formulaire__heading",d.objet));
        const libelle=d.statut==="transmis"?"Email transmis":d.statut==="a_verifier"?"Envoi à vérifier":"Email en attente de transmission";
        const detail=noeud("p","lcdp-box-formulaire__note",dateLisible(d.datecreation)+" · "+libelle);
        const description=noeud("p","",d.texte);
        carte.append(entete,description,detail);
        if(d.reessayable===true&&d.statut==="en_attente"){
          const reprise=noeud("button","lcdp-button lcdp-button-secondary","Réessayer l’envoi");reprise.type="button";reprise.disabled=envoiEnCours;
          reprise.addEventListener("click",()=>soumettre(construireDeclarationParc(nature,parc.idparc,d.iddeclaration,d.objet,d.texte),false));
          carte.append(reprise);
        }
        liste.append(carte);
      }
    }
    function memoriser(d){
      declarations=[d,...declarations.filter(x=>x.iddeclaration!==d.iddeclaration)].sort((a,b)=>String(b.datecreation).localeCompare(String(a.datecreation))).slice(0,100);
      rendreHistorique();
    }
    async function soumettre(payload,nouvelle){
      if(envoiEnCours||!serviceDisponible)return;
      verrouiller(true);afficherEtat("Enregistrement et transmission en cours…");
      try{
        const r=await requete("POST",payload),d=r.declaration;
        if(!d||d.iddeclaration!==payload.iddeclaration||!["transmis","en_attente","a_verifier"].includes(d.statut))throw Error("Enregistrement non confirmé. Réessayez sans modifier votre déclaration.");
        memoriser(d);
        if(nouvelle){form.reset();objet.compter();texte.compter();demande=null;}
        afficherEtat(d.statut==="transmis"?(nature==="sinistre"?"Sinistre enregistré et email transmis.":"Réclamation enregistrée et email transmis."):d.statut==="a_verifier"?"Déclaration enregistrée. Transmission de l’email à vérifier.":"Déclaration enregistrée. Email non confirmé ; vous pouvez réessayer depuis l’historique.");
      }catch(e){afficherEtat((e.message||"Transmission non confirmée.")+" La déclaration peut être réessayée.");}
      finally{verrouiller(false);}
    }
    form.addEventListener("submit",e=>{
      e.preventDefault();if(envoiEnCours||!serviceDisponible)return;
      try{
        const o=objet.input.value.trim(),t=texte.input.value.trim().replace(/\r\n?/g,"\n");
        if(!demande||demande.objet!==o||demande.texte!==t)demande=construireDeclarationParc(nature,parc.idparc,crypto.randomUUID(),o,t);
        soumettre(demande,true);
      }catch(e){afficherEtat(e.message);}
    });
    try{
      const data=await requete("GET");
      if(!Array.isArray(data.declarations))throw Error("Historique non confirmé.");
      declarations=data.declarations;rendreHistorique();serviceDisponible=true;
      afficherEtat("La déclaration est enregistrée avant l’envoi de l’email.");
    }catch(e){
      afficherEtat("Service de déclaration indisponible. Aucun envoi n’est effectué.");
      liste.replaceChildren(noeud("p","lcdp-box-formulaire__note","Historique indisponible."));
    }finally{verrouiller(false);}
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
    if (type === "rdv") { await afficherPlanningAccesParc(parc, contenu, nav, {rendezVous:true}); return true; }
    // Convention dispose de son propre contrôleur. Les autres rubriques n'ont
    // actuellement aucun contenu métier dans l'Espace Parc.
    return false;
  }
  window.LCDP_RUBRIQUES_PARC = Object.freeze({vues, rendreVue, normaliserPlanningParc, etatJourPlanningParc, totalPersonnesAttendues, construireSimulationFrequentation, construireDeclarationParc});

  async function demarrer() {
    if (!nav?.endpoint || !Object.hasOwn(nav.rubriques, type)) throw Error("Rubrique Parc indisponible.");
    const r = await fetch(nav.endpoint + "/session", {credentials:"include",cache:"no-store",headers:{Accept:"application/json"},signal:AbortSignal.timeout(15000)});
    if (r.status === 401 || r.status === 403) {nav.rediriger();return;}
    const session = await r.json().catch(() => null);
    if (!r.ok || session?.success !== true || !(session.idresp || session.id) || !Array.isArray(session.parcs)) throw Error("Session Parc indisponible.");
    const parc = nav.parcCourant(session);

    // Les anciens liens de présentation conservent le contrôle de session et rejoignent la page publique.
    if (type === "presentation") {
      if (!parc || !nav.peutAccederRubrique(session, type)) throw Error("Parc non défini ou non accessible.");
      location.replace(nav.urlRubrique(type, parc.idparc));
      return;
    }

    // Le lien de retour reprend le composant éditorial de MES FACTURES.
    nav.initialiserRetourAccueil(retour, parc);
    if (type !== "planning" && type !== "frequentation" && type !== "rdv") contenu.replaceChildren();
    await Promise.all([nav.bandeau(session), nav.footer()]);
    if (!parc) throw Error("Parc non défini ou non accessible.");
    if (!nav.peutAccederRubrique(session, type)) throw Error("Cette rubrique est réservée au compte maître.");
    document.title = type === "frequentation" ? "Fréquentation - La Clé du Parc" : nav.rubriques[type] + " – " + parc.nom + " - La Clé du Parc";
    if (type === "planning") {
      document.getElementById("lcdp-cgv-titre").textContent = "Planning – " + parc.nom;
      await afficherPlanningAccesParc(parc, contenu, nav);
    }
    else if (type === "frequentation") {
      document.getElementById("lcdp-cgv-titre").textContent = "Fréquentation";
      await afficherFrequentationParc(parc, contenu, nav);
    }
    else if (type === "galerie") {
      document.getElementById("lcdp-cgv-titre").textContent = "GALERIE";
      const nomGalerie=document.getElementById("lcdp-galerie-nom-parc");
      const nom=String(parc.nom||"").trim();
      if(nomGalerie){nomGalerie.textContent=nom?(/^parc\b/i.test(nom)?nom:"Parc de "+nom):"";nomGalerie.hidden=!nom;}
      await window.LCDP_galerieParc.afficher(parc, contenu, nav, chargerFiche, session.maitre===true);
    }
    else if (["publicite","benevolat","dfa"].includes(type)) {
      document.getElementById("lcdp-cgv-titre").textContent = nav.rubriques[type];
      const nomParc=document.getElementById("lcdp-publication-nom-parc");
      const nom=String(parc.nom||"").trim();
      if(nomParc){nomParc.textContent=nom?(/^parc\b/i.test(nom)?nom:"Parc de "+nom):"";nomParc.hidden=!nom;}
      await window.LCDP_publiciteParc.afficher(parc, contenu, nav, type);
    }
    else if (type === "reclamation" || type === "sinistre") {
      await afficherDeclarationParc(type,parc,contenu,nav);
    }
    else await rendreVue(type, {parc, contenu, nav, chargerFiche});
    contenu.hidden = false;
    statut.hidden = true;
  }
  if (!type) return; // Import du moteur de rendu seul, notamment dans ADMIN.
  window.addEventListener("pageshow", e => { if(e.persisted) location.reload(); });
  demarrer().catch(e => {statut.textContent = e.message || "Rubrique Parc indisponible.";}).finally(() => window.LCDP_terminerAttentePageMembre?.());
})();
