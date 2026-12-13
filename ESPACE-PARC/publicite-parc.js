(() => {
  "use strict";
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const MAX = 2 * 1024 * 1024;
  const categories=Object.freeze({publicite:"Publicité",benevolat:"Bénévolat",dfa:"DFA"});
  const q = (root, sel) => root.querySelector(sel);
  const el = (tag, cls, text) => {const e=document.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e;};
  const date = value => new Intl.DateTimeFormat("fr-FR",{dateStyle:"short",timeStyle:"short",timeZone:"Europe/Paris"}).format(new Date(value));
  const mots = texte => texte.trim() ? texte.trim().split(/\s+/u).length : 0;
  function urlPublication(endpoint,idparc,categorie,id="",suffix=""){
    if(!UUID.test(idparc)||!Object.hasOwn(categories,categorie)||(id&&!UUID.test(id)))throw Error("Périmètre de publication invalide.");
    const u=new URL(endpoint+"/publicites"+(id?"/"+encodeURIComponent(id):"")+suffix);
    u.searchParams.set("idparc",idparc);u.searchParams.set("categorie",categorie);return u.href;
  }
  function normaliserListe(d,idparc,categorie){
    if(!UUID.test(idparc)||!Object.hasOwn(categories,categorie)||d?.success!==true||d.categorie!==categorie||!Array.isArray(d.publicites))throw Error("Liste des publications non confirmée.");
    const ids=new Set();
    for(const p of d.publicites){
      if(!p||!UUID.test(p.idpublicite)||ids.has(p.idpublicite)||p.idparc!==idparc||p.categorie!==categorie||typeof p.texte!=="string"||mots(p.texte)<1||mots(p.texte)>20||p.texte.length>1000||typeof p.datecreation!=="string"||typeof p.datemodification!=="string"||!Number.isFinite(Date.parse(p.datecreation))||!Number.isFinite(Date.parse(p.datemodification))||Date.parse(p.datemodification)<Date.parse(p.datecreation))throw Error("Liste des publications invalide.");
      ids.add(p.idpublicite);
    }
    return d.publicites;
  }
  const pictos = {ajouter:"M12 5v14M5 12h14",supprimer:"M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 10v7M14 10v7"};
  function picto(type,label,action) {
    const b=el("button","lcdp-button lcdp-button-secondary lcdp-button-mini lcdp-button-mini--picto");
    b.type="button";b.setAttribute("aria-label",label);b.dataset.lcdpTooltip=label;
    b.innerHTML=type==="modifier"?'<svg class="lcdp-box-champ-formulaire__action-edit-icon" aria-hidden="true" viewBox="0 0 24 24" focusable="false"><path d="M4 16.8V20h3.2L17.9 9.3l-3.2-3.2L4 16.8Z"></path><path d="M19.2 8 16 4.8l1.1-1.1a1.7 1.7 0 0 1 2.4 0l.8.8a1.7 1.7 0 0 1 0 2.4L19.2 8Z"></path></svg>':'<svg class="lcdp-picto--16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="'+pictos[type]+'"></path></svg>';
    b.addEventListener("click",action);return b;
  }
  function bouton(label,cls,action){const b=el("button","lcdp-button "+cls,label);b.type="button";b.addEventListener("click",action);return b;}
  function image(src,classe="lcdp-card-recto-verso__image") {
    const i=el("img",classe);i.alt="Image de la publication";i.decoding="async";i.crossOrigin="use-credentials";i.src=src;return i;
  }
  // Carte commune des trois catégories, sans CSS local.
  function cartePublicite(p,url,modifier,supprimer,modeleCarte) {
    const item=el("article","lcdp-stack");
    // Conserver la structure recto verso de la carte Membre, sans ses données métier Parc.
    const carte=q(modeleCarte.cloneNode(true),"[data-lcdp-card-recto-verso]");
    carte.classList.remove("lcdp-card-parc");
    carte.removeAttribute("data-lcdp-card-parc");
    carte.classList.add("is-ready");
    const recto=q(carte,".lcdp-card-recto-verso__face--recto"),verso=q(carte,"[data-lcdp-diaporama-dos]"),ouvrir=q(carte,"[data-lcdp-diaporama-retourner]"),fermer=q(carte,"[data-lcdp-diaporama-fermer]");
    ouvrir.setAttribute("aria-label","Lire le texte de la publication");
    fermer.setAttribute("aria-label","Revenir à l’image");
    verso.classList.remove("lcdp-card--commandes");verso.inert=true;
    ouvrir.replaceChildren(image(url));
    q(carte,"[data-lcdp-diaporama-dos-contenu]").replaceChildren(el("p","",p.texte));
    function retourner(dos){carte.classList.toggle("is-retourne",dos);recto.inert=dos;verso.inert=!dos;recto.setAttribute("aria-hidden",String(dos));verso.setAttribute("aria-hidden",String(!dos));ouvrir.setAttribute("aria-expanded",String(dos));(dos?fermer:ouvrir).focus();}
    ouvrir.addEventListener("click",()=>retourner(true));fermer.addEventListener("click",()=>retourner(false));
    const meta=el("div","lcdp-box-formulaire__note");
    meta.append(el("p","","Création : "+date(p.datecreation)),el("p","","Dernière modification : "+date(p.datemodification)));
    const actions=el("div","lcdp-card-actions");
    actions.append(picto("modifier","Modifier la publication",modifier),picto("supprimer","Supprimer la publication",supprimer));
    item.append(carte,meta,actions);return item;
  }
  async function confirmer(nav){
    const slot=document.getElementById("lcdp-lightbox-slot");
    const frag=await nav.fragment(nav.objet("/HTMLBASE/02-dialogue-reference-suppression.html"));
    const d=q(frag,'[data-lcdp-dialogue-reference="suppression"]');
    q(d,"[data-lcdp-dialogue-titre]").textContent="Supprimer cette publication ?";
    q(d,"[data-lcdp-dialogue-message]").textContent="L’image et le texte de cette publication sont définitivement supprimés.";
    const non=q(d,'[data-lcdp-dialogue-action="conserver"]'),oui=q(d,'[data-lcdp-dialogue-action="supprimer"]');
    oui.textContent="Supprimer";slot.replaceChildren(frag);
    const avant=document.activeElement;
    return new Promise(resolve=>{
      function fin(v){document.removeEventListener("keydown",clavier);slot.replaceChildren();if(avant?.isConnected)avant.focus();resolve(v);}
      function clavier(e){if(e.key==="Escape"){e.preventDefault();fin(false);}else if(e.key==="Tab"){e.preventDefault();(document.activeElement===non?oui:non).focus();}}
      non.addEventListener("click",()=>fin(false),{once:true});oui.addEventListener("click",()=>fin(true),{once:true});document.addEventListener("keydown",clavier);non.focus();
    });
  }
  async function afficher(parc,contenu,nav,categorie="publicite") {
    if(!Object.hasOwn(categories,categorie)||!UUID.test(parc?.idparc||""))throw Error("Catégorie ou parc invalide.");
    const titre=categories[categorie];
    const cfg=window.SITE_CONFIG||{};
    const endpoint=String(cfg.workerPubliciteParcUrl||cfg.WORKER_PUBLICITE_PARC_URL||cfg.apiUrl?.("publicite-parc-api")||"").replace(/\/+$/,"");
    if(!endpoint)throw Error("Service des publications Parc non configuré.");
    function url(id="",suffix=""){return urlPublication(endpoint,parc.idparc,categorie,id,suffix);}
    async function api(method,id,body){
      let r;
      try {
        r=await fetch(url(id),{method,body,credentials:"include",cache:"no-store",headers:{Accept:"application/json"},signal:AbortSignal.timeout(30000)});
      } catch(e) {
        if(e.name==="TimeoutError"||e.name==="AbortError")throw Error("Le service des publications Parc ne répond pas.");
        throw Error("Connexion au service des publications Parc impossible (réseau ou CORS).");
      }
      if(r.status===401){nav.rediriger();throw Error("Session Parc inactive.");}
      const d=await r.json().catch(()=>null);
      if(!r.ok||d?.success!==true)throw Error((typeof d?.message==="string"&&d.message?d.message:"Réponse du service des publications Parc non conforme.")+" (HTTP "+r.status+")");
      if(d.categorie!==categorie)throw Error("Le service ne confirme pas la catégorie de publication.");
      return d;
    }
    const [modele,modeleFormulaire,modeleChamp,modeleCarte]=await Promise.all([
      nav.fragment(nav.objet("/HTMLBASE/04-liste-card.html")),
      nav.fragment(nav.objet("/HTMLBASE/03-formulaire.html")),
      nav.fragment(nav.objet("/HTMLBASE/03-champ-formulaire.html")),
      nav.fragment(nav.objet("/HTMLBASE/04-card-parc.html"))
    ]);
    const bloc=q(modele,"[data-lcdp-box-liste-card]"),liste=q(bloc,"[data-lcdp-liste-card-list]"),message=q(bloc,"[data-lcdp-liste-card-message]");
    const heading=q(bloc,"[data-lcdp-liste-card-title]");heading.textContent=titre;
    message.setAttribute("role","status");message.setAttribute("aria-live","polite");
    const editeur=el("div","lcdp-stack");editeur.hidden=true;
    let occupe=false,previewUrl="",serviceDisponible=false;
    function viderPreview(){if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl="";}}
    function fermerEditeur(){viderPreview();editeur.replaceChildren();editeur.hidden=true;bloc.hidden=false;ajouter.focus();}
    function info(texte,erreur=false){message.textContent=texte;message.hidden=!texte;if(erreur)message.dataset.lcdpMessageType="erreur";else delete message.dataset.lcdpMessageType;}
    const ajouter=picto("ajouter","Ajouter une publication",()=>ouvrirEditeur(null));ajouter.disabled=true;
    const retry=bouton("Réessayer","lcdp-button-secondary",()=>chargerListe());retry.hidden=true;
    q(bloc,"[data-lcdp-liste-card-commande]").append(ajouter,retry);
    contenu.replaceChildren(bloc,editeur);
    async function actualiser(){
      const d=await api("GET");
      const publications=normaliserListe(d,parc.idparc,categorie);
      liste.replaceChildren(...publications.map(p=>cartePublicite(p,url(p.idpublicite,"/image"),()=>ouvrirEditeur(p),()=>effacer(p),modeleCarte)));
      info(publications.length?"":"Aucune publication enregistrée.");
    }
    async function chargerListe(){
      serviceDisponible=false;ajouter.disabled=true;retry.hidden=true;retry.disabled=true;liste.replaceChildren();info("Chargement des publications…");
      try{await actualiser();serviceDisponible=true;}
      catch(e){info("Liste indisponible. "+(e.message||"Service des publications indisponible."),true);retry.hidden=false;}
      finally{ajouter.disabled=!serviceDisponible;retry.disabled=false;}
    }
    async function effacer(p){
      if(occupe)return;occupe=true;let supprime=false;
      try{if(!await confirmer(nav))return;await api("DELETE",p.idpublicite);supprime=true;await actualiser();}
      catch(e){await nav.alerte(supprime?"Publication supprimée. Liste non actualisée : "+e.message:e.message||"Suppression non confirmée.");}
      finally{occupe=false;}
    }
    function ouvrirEditeur(p){
      if(occupe||!serviceDisponible||!editeur.hidden)return;
      bloc.hidden=true;editeur.hidden=false;editeur.replaceChildren();
      const page=modeleFormulaire.cloneNode(true);
      const h=q(page,"[data-lcdp-formulaire-title]");h.textContent=p?"Modifier une publication":"Ajouter une publication";
      const form=q(page,"[data-lcdp-box-formulaire]");form.removeAttribute("novalidate");
      const champs=q(page,"[data-lcdp-formulaire-fields]");
      const champ=(label,input)=>{const zone=modeleChamp.cloneNode(true);const l=el("label","lcdp-box-champ-formulaire__label",label);l.htmlFor=input.id;q(zone,"[data-lcdp-champ-label-zone]").append(l);q(zone,"[data-lcdp-champ-control]").append(input);return zone;};
      const fichier=el("input");fichier.type="file";fichier.id="publicite-image";fichier.accept="image/webp,.webp";fichier.hidden=true;
      const choisir=bouton("Choisir une image","lcdp-button-secondary",()=>fichier.click());choisir.id="publicite-choisir-image";
      const champImage=champ("Image WebP",choisir);q(champImage,"[data-lcdp-champ-control]").append(fichier);
      const noteImage=q(champImage,"[data-lcdp-champ-description]");noteImage.id="publicite-note-image";noteImage.hidden=false;noteImage.textContent="2 Mio maximum. "+(p?"Laissez vide pour conserver l’image actuelle.":"Une image est obligatoire.");
      choisir.setAttribute("aria-describedby",noteImage.id);
      const cadre=el("div","lcdp-box-carousel__viewport");cadre.hidden=!p;if(p)cadre.append(image(url(p.idpublicite,"/image"),"lcdp-box-carousel__image"));
      const texte=el("textarea");texte.id="publicite-texte";texte.required=true;texte.maxLength=1000;texte.value=p?.texte||"";texte.rows=4;
      const champTexte=champ("Texte de la publication",texte);const compteur=q(champTexte,"[data-lcdp-champ-description]");compteur.hidden=false;compteur.setAttribute("aria-live","polite");texte.setAttribute("aria-describedby","publicite-compteur");compteur.id="publicite-compteur";
      const statut=q(page,"[data-lcdp-formulaire-note]");statut.hidden=false;statut.setAttribute("role","status");
      const actions=q(page,"[data-lcdp-formulaire-actions]");
      const enregistrer=el("button","lcdp-button lcdp-button-primary","Enregistrer");enregistrer.type="submit";
      const annuler=bouton("Annuler","lcdp-button-secondary",fermerEditeur);
      actions.append(enregistrer,annuler);
      function verifierTexte(){const n=mots(texte.value);compteur.textContent=n+" / 20 mots";texte.setCustomValidity(n>20?"20 mots maximum.":"");}
      texte.addEventListener("input",verifierTexte);verifierTexte();
      function restaurerImage(){cadre.replaceChildren(...(p?[image(url(p.idpublicite,"/image"),"lcdp-box-carousel__image")]:[]));cadre.hidden=!p;}
      fichier.addEventListener("change",()=>{
        viderPreview();const f=fichier.files[0];statut.textContent="";
        if(!f){restaurerImage();return;}
        if(f.type!=="image/webp"||f.size<12||f.size>MAX){fichier.value="";restaurerImage();statut.textContent="Choisissez une image WebP de 2 Mio maximum.";choisir.focus();return;}
        previewUrl=URL.createObjectURL(f);const img=image(previewUrl,"lcdp-box-carousel__image");img.removeAttribute("crossorigin");cadre.replaceChildren(img);cadre.hidden=false;
      });
      champs.append(champImage,cadre,champTexte);
      editeur.append(page);
      form.addEventListener("submit",async e=>{
        e.preventDefault();if(occupe)return;verifierTexte();
        if(!texte.value.trim()){texte.setCustomValidity("Saisissez un texte.");}
        if(!form.reportValidity())return;
        if(!p&&!fichier.files[0]){statut.textContent="Une image est obligatoire.";choisir.focus();return;}
        const body=new FormData();body.set("texte",texte.value.trim());if(fichier.files[0])body.set("image",fichier.files[0]);
        occupe=true;[enregistrer,annuler,choisir,fichier,texte].forEach(b=>b.disabled=true);statut.textContent="Enregistrement…";
        try{await api(p?"PATCH":"POST",p?.idpublicite,body);fermerEditeur();try{await actualiser();}catch(e){info("Publication enregistrée, mais liste non actualisée : "+e.message);}}
        catch(e){statut.textContent=e.message||"Enregistrement non confirmé.";}
        finally{occupe=false;[enregistrer,annuler,choisir,fichier,texte].forEach(b=>b.disabled=false);}
      });
      texte.focus();
    }
    await chargerListe();
  }
  window.LCDP_publiciteParc=Object.freeze({afficher,cartePublicite,categories,urlPublication,normaliserListe});
})();