(() => {
  "use strict";
  const categories = Object.freeze({publicite:"Publicité", benevolat:"Bénévolat", dfa:"DFA"});
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const typesImage = new Set(["image/jpeg","image/png","image/webp"]);
  const nombreMots = texte => String(texte ?? "").trim().split(/\s+/u).filter(Boolean).length;
  function verifierTexte(texte) {
    if (typeof texte !== "string" || !nombreMots(texte) || nombreMots(texte) > 20) {
      throw Error("Le texte doit contenir entre 1 et 20 mots.");
    }
    return texte.trim();
  }
  function normaliserListe(data, idparc, categorie) {
    const erreur = () => { throw Error("Le service ne confirme pas les publications de ce parc."); };
    if (!uuid.test(idparc) || !Object.hasOwn(categories,categorie) || data?.success !== true ||
        data.idparc !== idparc || data.categorie !== categorie || !Array.isArray(data.publications)) erreur();
    const ids = new Set();
    return data.publications.map(p => {
      if (!p || typeof p.idpublication !== "string" || !uuid.test(p.idpublication) || ids.has(p.idpublication) ||
          p.idparc !== idparc || p.categorie !== categorie ||
          typeof p.cree_le !== "string" || !Number.isFinite(Date.parse(p.cree_le)) ||
          typeof p.modifie_le !== "string" || !Number.isFinite(Date.parse(p.modifie_le)) ||
          Date.parse(p.modifie_le) < Date.parse(p.cree_le) || typeof p.image_url !== "string") erreur();
      let image;
      try { image = new URL(p.image_url); } catch { erreur(); }
      if (image.protocol !== "https:" || image.username || image.password) erreur();
      ids.add(p.idpublication);
      return {idpublication:p.idpublication, texte:verifierTexte(p.texte), image_url:image.href,
        cree_le:p.cree_le, modifie_le:p.modifie_le};
    }).sort((a,b) => Date.parse(b.cree_le)-Date.parse(a.cree_le));
  }
  const element = (tag,classe,texte) => {
    const el = document.createElement(tag);
    if (classe) el.className = classe;
    if (texte !== undefined) el.textContent = texte;
    return el;
  };
  function bouton(texte, action, classe="lcdp-button") {
    const b = element("button",classe,texte);
    b.type = "button";
    b.addEventListener("click",action);
    return b;
  }
  async function confirmerSuppression(nav) {
    const zone = document.getElementById("lcdp-lightbox-slot");
    if (!zone) throw Error("Dialogue de suppression indisponible.");
    const f = await nav.fragment(nav.objet("/HTMLBASE/02-dialogue-reference-suppression.html"));
    const dialogue = f.querySelector('[data-lcdp-dialogue-reference="suppression"]');
    const titre = dialogue?.querySelector("[data-lcdp-dialogue-titre]");
    const texte = dialogue?.querySelector("[data-lcdp-dialogue-message]");
    const non = dialogue?.querySelector('[data-lcdp-dialogue-action="conserver"]');
    const oui = dialogue?.querySelector('[data-lcdp-dialogue-action="supprimer"]');
    if (!titre || !texte || !non || !oui) throw Error("Dialogue de suppression incomplet.");
    titre.textContent = "Supprimer cette publication ?";
    texte.textContent = "Cette publication ne figure plus dans la liste après suppression.";
    non.textContent = "Conserver";
    oui.textContent = "Supprimer";
    const focus = document.activeElement;
    zone.replaceChildren(f);
    return new Promise(resolve => {
      let termine = false;
      function fin(valeur) {
        if (termine) return;
        termine = true;
        document.removeEventListener("keydown",clavier);
        zone.replaceChildren();
        if (focus?.isConnected) focus.focus();
        resolve(valeur);
      }
      function clavier(e) {
        if (e.key === "Escape") {e.preventDefault();fin(false);}
        if (e.key === "Tab") {
          e.preventDefault();
          (document.activeElement === non ? oui : non).focus();
        }
      }
      non.addEventListener("click",()=>fin(false));
      oui.addEventListener("click",()=>fin(true));
      dialogue.addEventListener("click",e=>{if(e.target===dialogue)fin(false);});
      document.addEventListener("keydown",clavier);
      non.focus();
    });
  }

  async function afficher({parc, categorie, session, contenu, nav}) {
    if (!Object.hasOwn(categories,categorie) || !uuid.test(parc?.idparc || "") ||
        session?.maitre !== true || !nav.peutAccederRubrique(session,categorie) ||
        !session.parcs?.some(p=>p.idparc===parc.idparc)) throw Error("Accès à ces publications non autorisé.");
    const endpoint = String(window.SITE_CONFIG?.workerMonCompteParcUrl || "").replace(/\/+$/,"");
    if (!endpoint) throw Error("Service Mon compte Parc non configuré.");
    const adresse = new URL(endpoint + "/publications-parc");
    adresse.searchParams.set("idparc",parc.idparc);
    adresse.searchParams.set("categorie",categorie);
    const titre = categories[categorie];
    async function requete(action,publication,texte,image) {
      const options = {credentials:"include",cache:"no-store",headers:{Accept:"application/json"},signal:AbortSignal.timeout(60000)};
      if (action) {
        options.method = "POST";
        const data = new FormData();
        data.set("action",action);
        data.set("idparc",parc.idparc);
        data.set("categorie",categorie);
        if (publication) data.set("idpublication",publication.idpublication);
        if (texte !== undefined) data.set("texte",verifierTexte(texte));
        if (image) data.set("image",image);
        options.body = data;
      }
      const r = await fetch(adresse.href,options);
      if (r.status===401) {nav.rediriger();throw Error("Session Parc expirée.");}
      if (r.status===403) throw Error("Vous ne pouvez pas gérer les publications de ce parc.");
      const data = await r.json().catch(()=>null);
      if (!r.ok) throw Error(r.status===404 || r.status===405 ?
        "Le service de publications Parc n’est pas disponible." :
        "L’opération n’est pas confirmée par le service de publications.");
      return normaliserListe(data,parc.idparc,categorie);
    }

    const f = await nav.fragment(nav.objet("/HTMLBASE/03-galerie.html"));
    const galerie = f.querySelector("[data-lcdp-box-galerie]");
    const entete = galerie?.querySelector(".lcdp-box-galerie__header");
    const liste = galerie?.querySelector("[data-lcdp-galerie-list]");
    const titreListe = galerie?.querySelector("[data-lcdp-galerie-title]");
    if (!entete || !liste || !titreListe) throw Error("Gabarit commun de galerie indisponible.");
    galerie.setAttribute("aria-label",titre);
    titreListe.textContent = titre;
    const nom = element("p",null,parc.nom);
    const etat = element("p","lcdp-box-formulaire__note","Chargement des publications…");
    etat.setAttribute("role","status");
    etat.setAttribute("aria-live","polite");
    const editeur = element("section","lcdp-box-formulaire");
    editeur.hidden = true;
    const titreEdition = element("h2","lcdp-boxtext__title");
    const form = element("form","lcdp-box-formulaire__fields");
    const blocTexte = element("div","lcdp-box-champ-formulaire");
    const labelTexte = element("label",null,"Texte (20 mots maximum)");
    labelTexte.htmlFor = "lcdp-publication-texte";
    const controlTexte = element("div","lcdp-box-champ-formulaire__control");
    const champ = element("textarea");
    champ.id = "lcdp-publication-texte";
    champ.rows = 4;
    champ.required = true;
    controlTexte.append(champ);
    const compteur = element("p","lcdp-box-formulaire__note","0 / 20 mots");
    compteur.setAttribute("aria-live","polite");
    blocTexte.append(labelTexte,controlTexte,compteur);
    const blocImage = element("div","lcdp-box-champ-formulaire");
    const labelImage = element("label",null,"Image");
    labelImage.htmlFor = "lcdp-publication-image";
    const controlImage = element("div","lcdp-box-champ-formulaire__control");
    const image = element("input");
    image.id = "lcdp-publication-image";
    image.type = "file";
    image.accept = [...typesImage].join(",");
    controlImage.append(image);
    blocImage.append(labelImage,controlImage);
    const actions = element("div","lcdp-box-formulaire__actions");
    const enregistrer = element("button","lcdp-button lcdp-button-primary","Enregistrer");
    enregistrer.type = "submit";
    const annuler = bouton("Annuler",()=>fermerEdition());
    actions.append(annuler,enregistrer);
    form.append(blocImage,blocTexte,actions);
    editeur.append(titreEdition,form);
    const ajouter = bouton("+",()=>ouvrirEdition(null));
    ajouter.setAttribute("aria-label","Ajouter une publication : "+titre);
    entete.append(ajouter);
    const reessayer = bouton("Réessayer",()=>charger());
    reessayer.hidden = true;
    galerie.insertBefore(editeur,liste);
    galerie.insertBefore(etat,liste);
    galerie.insertBefore(reessayer,liste);
    contenu.replaceChildren(nom,galerie);
    let publications = [], edition = null, occupe = false, pret = false;
    const date = new Intl.DateTimeFormat("fr-FR",{dateStyle:"short",timeZone:"Europe/Paris"});
    function compter() {
      const n = nombreMots(champ.value);
      compteur.textContent = n+" / 20 mots";
      champ.setCustomValidity(n>20?"20 mots maximum.":"");
    }
    champ.addEventListener("input",compter);
    function synchroniser() {
      ajouter.disabled = occupe || !pret || !editeur.hidden;
      reessayer.disabled = occupe;
      for (const b of liste.querySelectorAll("[data-lcdp-publication-action]")) b.disabled = occupe || !editeur.hidden;
      champ.disabled = image.disabled = enregistrer.disabled = annuler.disabled = occupe;
      liste.setAttribute("aria-busy",String(occupe));
    }
    function ouvrirEdition(p) {
      if (occupe || !pret || !editeur.hidden) return;
      edition = p;
      titreEdition.textContent = p ? "Modifier la publication" : "Ajouter une publication";
      champ.value = p?.texte || "";
      image.value = "";
      image.required = !p;
      labelImage.textContent = p ? "Remplacer l’image (facultatif)" : "Image";
      compter();
      editeur.hidden = false;
      etat.textContent = "";
      synchroniser();
      champ.focus();
    }
    function fermerEdition() {
      if (occupe) return;
      edition = null;
      editeur.hidden = true;
      form.reset();
      champ.setCustomValidity("");
      synchroniser();
      ajouter.focus();
    }
    function rendre() {
      const frag = document.createDocumentFragment();
      for (const p of publications) {
        const card = element("article","lcdp-box-galerie__card");
        const recto = element("div");
        const photo = element("img","lcdp-box-galerie__image");
        photo.src = p.image_url;
        photo.alt = "Image de la publication";
        photo.loading = "lazy";
        photo.referrerPolicy = "no-referrer";
        recto.append(photo);
        const verso = element("p","lcdp-box-galerie__text",p.texte);
        verso.hidden = true;
        const retourner = bouton("Voir le texte",()=>{
          const ouvrir = verso.hidden;
          verso.hidden = !ouvrir;
          recto.hidden = ouvrir;
          retourner.textContent = ouvrir ? "Voir l’image" : "Voir le texte";
          retourner.setAttribute("aria-expanded",String(ouvrir));
        });
        retourner.setAttribute("aria-expanded","false");
        const dates = element("p","lcdp-box-galerie__legend");
        dates.append("Création : "+date.format(new Date(p.cree_le)),element("br"),
          "Dernière modification : "+date.format(new Date(p.modifie_le)));
        const commandes = element("div","lcdp-box-formulaire__actions");
        const modifier = bouton("Modifier",()=>ouvrirEdition(p));
        const supprimer = bouton("Supprimer",()=>effacer(p));
        modifier.dataset.lcdpPublicationAction = supprimer.dataset.lcdpPublicationAction = "";
        commandes.append(modifier,supprimer);
        card.append(recto,verso,retourner,dates,commandes);
        frag.append(card);
      }
      liste.replaceChildren(frag);
      synchroniser();
    }
    async function charger() {
      if (occupe) return;
      occupe = true;
      pret = false;
      etat.textContent = "Chargement des publications…";
      reessayer.hidden = true;
      synchroniser();
      try {
        publications = await requete();
        pret = true;
        rendre();
        etat.textContent = publications.length ? "" : "Aucune publication.";
      } catch(e) {
        liste.replaceChildren();
        etat.textContent = e.message || "Publications indisponibles.";
        reessayer.hidden = false;
      } finally {occupe=false;synchroniser();}
    }
    async function effacer(p) {
      if (occupe || !pret || !editeur.hidden) return;
      occupe = true;
      synchroniser();
      try {
        if (!await confirmerSuppression(nav)) return;
        const resultat = await requete("supprimer",p);
        if (resultat.some(x=>x.idpublication===p.idpublication)) throw Error("La suppression n’est pas confirmée.");
        publications = resultat;
        rendre();
        etat.textContent = "Publication supprimée.";
      } catch(e) {etat.textContent=e.message || "Suppression non confirmée.";}
      finally {occupe=false;synchroniser();}
    }
    form.addEventListener("submit",async e=>{
      e.preventDefault();
      if (occupe || !pret || editeur.hidden) return;
      const fichier = image.files[0];
      try {
        const texte = verifierTexte(champ.value);
        if (!edition && !fichier) throw Error("Sélectionnez une image.");
        if (fichier && (!typesImage.has(fichier.type) || !fichier.size)) throw Error("Sélectionnez une image JPEG, PNG ou WebP.");
        occupe = true;
        synchroniser();
        const existants = new Set(publications.map(p=>p.idpublication));
        const resultat = await requete(edition ? "modifier" : "creer",edition,texte,fichier);
        const enregistree = edition ? resultat.find(p=>p.idpublication===edition.idpublication) :
          resultat.find(p=>!existants.has(p.idpublication) && p.texte===texte);
        if (!enregistree || enregistree.texte!==texte) throw Error("L’enregistrement n’est pas confirmé.");
        publications = resultat;
        occupe = false;
        fermerEdition();
        rendre();
        etat.textContent = "Publication enregistrée.";
      } catch(e) {etat.textContent=e.message || "Enregistrement non confirmé.";}
      finally {occupe=false;synchroniser();}
    });
    synchroniser();
    contenu.hidden = false;
    window.LCDP_terminerAttentePageMembre?.();
    await charger();
  }
  window.LCDP_PublicationsParc = Object.freeze({categories,nombreMots,verifierTexte,normaliserListe,afficher});
})();
