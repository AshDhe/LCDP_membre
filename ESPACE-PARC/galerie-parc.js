(() => {
  "use strict";
  const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const SHA=/^[a-f0-9]{40}$/i;
  const MIN=6,MAX=15*1024*1024;
  const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt)n.textContent=txt;return n;};
  const pictos={ajouter:"M12 5v14M5 12h14",supprimer:"M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 10v7M14 10v7"};
  function picto(type,label,action) {
    const b=el("button","lcdp-button lcdp-button-secondary lcdp-button-mini lcdp-button-mini--picto");
    b.type="button";b.setAttribute("aria-label",label);b.dataset.lcdpTooltip=label;
    b.innerHTML='<svg class="lcdp-picto--16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="'+pictos[type]+'"></path></svg>';
    b.addEventListener("click",action);return b;
  }
  function estImage(nom){
    return typeof nom==="string"&&nom.length>0&&nom.length<=255&&!/[\\/\u0000-\u001f\u007f]/.test(nom)&&/\.(?:jpe?g|png|webp|avif|gif|bmp|tiff?|heic|heif|ico|svg)$/i.test(nom)&&!/^(?:card|acc)/i.test(nom)&&!/-v[0-9]+\.[^.]+$/i.test(nom);
  }
  function normaliser(d,idparc) {
    if(d?.success!==true||d.idparc!==idparc||typeof d.nom!=="string"||d.minimum!==MIN||typeof d.modifiable!=="boolean"||!Array.isArray(d.images))throw Error("Inventaire de galerie non confirmé.");
    const noms=new Set();
    for(const i of d.images){
      const parts=typeof i?.chemin==="string"?i.chemin.split("/"):[];
      if(!estImage(i?.nom)||!SHA.test(i.sha)||parts.length!==6||parts.slice(0,3).join("/")!=="OBJET/IMAG/PARC"||!parts[3]||!parts[4]||parts[5]!==i.nom||noms.has(i.nom))throw Error("Inventaire de galerie invalide.");
      noms.add(i.nom);
    }
    return d;
  }
  async function confirmer(nav){
    const slot=document.getElementById("lcdp-lightbox-slot");
    const frag=await nav.fragment(nav.objet("/HTMLBASE/02-dialogue-reference-suppression.html"));
    const d=frag.querySelector('[data-lcdp-dialogue-reference="suppression"]');
    if(!slot||!d)throw Error("Dialogue de confirmation indisponible.");
    d.querySelector("[data-lcdp-dialogue-titre]").textContent="Supprimer cette photographie ?";
    d.querySelector("[data-lcdp-dialogue-message]").textContent="La photographie est retirée de la galerie commune du parc.";
    const non=d.querySelector('[data-lcdp-dialogue-action="conserver"]'),oui=d.querySelector('[data-lcdp-dialogue-action="supprimer"]');
    oui.textContent="Supprimer";slot.replaceChildren(frag);
    const avant=document.activeElement;
    return new Promise(resolve=>{
      function fin(v){document.removeEventListener("keydown",clavier);slot.replaceChildren();if(avant?.isConnected)avant.focus();resolve(v);}
      function clavier(e){if(e.key==="Escape"){e.preventDefault();fin(false);}else if(e.key==="Tab"){e.preventDefault();(document.activeElement===non?oui:non).focus();}}
      non.addEventListener("click",()=>fin(false),{once:true});oui.addEventListener("click",()=>fin(true),{once:true});document.addEventListener("keydown",clavier);non.focus();
    });
  }
  function commandesDisponibles(etat,occupe=false,operation="",secours=false) {
    const actif=etat?.modifiable===true&&!secours&&!occupe&&!operation;
    return {ajouter:actif,supprimer:actif&&etat.images.length>MIN};
  }
  async function afficher(parc,contenu,nav,chargerFiche,maitre=false) {
    if(!UUID.test(parc?.idparc||""))throw Error("Parc invalide.");
    const cfg=window.SITE_CONFIG||{};
    const endpoint=String(cfg.workerParcAdminUrl||cfg.WORKER_PARC_ADMIN_URL||cfg.apiUrl?.("parc-admin-api")||"").replace(/\/+$/,"");
    if(!endpoint)throw Error("Service Galerie non configuré.");
    const key="lcdp:galerie-parc:"+parc.idparc;
    let operation="",busy=false,etat=null,secours=false;
    try{const id=localStorage.getItem(key);if(UUID.test(id||""))operation=id;}catch{}
    function memoriser(op){operation=op;try{if(op)localStorage.setItem(key,op);else localStorage.removeItem(key);}catch{}}
    function url(action,op){const u=new URL(endpoint+"/galerie-parc");u.searchParams.set("idparc",parc.idparc);if(action){u.searchParams.set("action",action);u.searchParams.set("operation",op);}return u.href;}
    async function api(action="",op="",body){
      const r=await fetch(url(action,op),{method:action?"POST":"GET",body,credentials:"include",cache:"no-store",headers:{Accept:"application/json",...(action==="supprimer"?{"Content-Type":"application/json"}:{})},signal:AbortSignal.timeout(60000)});
      if(r.status===401){nav.rediriger();throw Error("Session Parc inactive.");}
      const d=await r.json().catch(()=>null);
      if(!r.ok||d?.success!==true){const e=Error(d?.message||"Service Galerie indisponible.");e.status=r.status;throw e;}
      if(d.idparc!==parc.idparc||(action&&d.operation!==op))throw Error("Réponse de galerie non conforme.");
      return d;
    }
    let initial;
    try { initial=normaliser(await api(),parc.idparc); }
    catch(e) {
      // Ne pas contourner les refus explicites de session ou de périmètre.
      if(e.status===401||e.status===403)throw e;
      const identite=(parc.dptmt||parc.departement)?parc:(await chargerFiche(parc)).parc;
      const dpt=String(identite.dptmt||identite.departement||"").trim().toUpperCase().replace(/^([1-9])$/,"0$1");
      const nom=String(identite.nom||"").trim().replace(/\s+/g,"_");
      if(!/^(?:[0-9]{2,3}|2[AB])$/.test(dpt)||!nom||/[\\/]/.test(nom)||nom==="."||nom==="..")throw e;
      const racine="OBJET/IMAG/PARC/"+dpt+"/"+nom;
      const r=await fetch("https://api.github.com/repos/AshDhe/LCDP_public/contents/"+racine.split("/").map(encodeURIComponent).join("/"),{cache:"no-store",credentials:"omit",signal:AbortSignal.timeout(15000)});
      if(!r.ok&&r.status!==404)throw e;
      const items=r.status===404?[]:await r.json();
      if(!Array.isArray(items)||items.length>=1000)throw e;
      const images=items.filter(i=>i.type==="file"&&estImage(i.name)).map(i=>({nom:i.name,chemin:i.path,sha:i.sha}));
      if(images.some(i=>i.chemin!==racine+"/"+i.nom))throw e;
      images.sort((a,b)=>a.nom.localeCompare(b.nom,"fr",{numeric:true}));
      initial=normaliser({success:true,idparc:parc.idparc,nom:identite.nom,minimum:MIN,modifiable:false,images},parc.idparc);
      secours=true;console.warn("Galerie Parc :",e.message);
    }
    // Liste Card commune : une colonne, dans le défilement normal de la page.
    const frag=await nav.fragment(nav.objet("/HTMLBASE/04-liste-card.html"));
    const bloc=frag.querySelector("[data-lcdp-box-liste-card]");
    const liste=bloc?.querySelector("[data-lcdp-liste-card-list]");
    const commande=bloc?.querySelector("[data-lcdp-liste-card-commande]");
    const titre=bloc?.querySelector("[data-lcdp-liste-card-title]");
    const statut=bloc?.querySelector("[data-lcdp-liste-card-message]");
    if(!bloc||!liste||!commande||!titre||!statut)throw Error("Gabarit Liste Card indisponible.");
    bloc.setAttribute("aria-label","Photographies du parc");
    titre.closest(".lcdp-box-liste-card__heading").hidden=true;
    const entete=el("div","lcdp-box-formulaire__options");
    const libelle=el("span","lcdp-text-muted","Photographies");
    const compteur=el("span","lcdp-pastille-compteur");compteur.setAttribute("aria-label","Nombre de photographies");
    statut.className="lcdp-box-formulaire__note";statut.setAttribute("role","status");statut.setAttribute("aria-live","polite");statut.hidden=true;
    const fichier=el("input");fichier.type="file";fichier.accept="image/jpeg,image/png,image/webp,image/avif,image/gif";fichier.hidden=true;
    const ajouter=picto("ajouter","Ajouter une photographie",()=>{if(!busy&&!operation)fichier.click();});
    const commandes=el("div","lcdp-box-formulaire__options");commandes.append(compteur,ajouter,fichier);
    entete.append(libelle,commandes);
    commande.replaceChildren(entete);
    contenu.replaceChildren(bloc);
    function message(t){statut.textContent=t;statut.hidden=!t;}
    function controles(){
      const droits=commandesDisponibles(etat,busy,operation,secours);
      ajouter.hidden=false;ajouter.disabled=busy||Boolean(operation)||!(etat?.modifiable||(secours&&maitre));
      for(const b of liste.querySelectorAll("button"))b.disabled=!droits.supprimer;
    }
    function rendre(d){
      etat=normaliser(d,parc.idparc);
      compteur.textContent=String(etat.images.length);
      liste.replaceChildren();
      for(const i of etat.images){
        const carte=el("article","");
        const emplacement=el("div","lcdp-bandeau-image__galerie-emplacement");
        const img=el("img","lcdp-bandeau-image__galerie-photo");img.alt="Photographie du parc "+etat.nom;img.width=1672;img.height=941;img.loading="lazy";img.decoding="async";
        img.addEventListener("error",()=>{emplacement.dataset.etat="echec";emplacement.textContent="Photographie indisponible";},{once:true});
        img.src=nav.objet("/"+i.chemin.slice("OBJET/".length).split("/").map(encodeURIComponent).join("/"));
        emplacement.append(img);
        // Même rangée de commandes et même bouton poubelle que dans Mon compte Membre.
        const actions=el("div","lcdp-box-formulaire__options");
        const espace=el("span","");espace.setAttribute("aria-hidden","true");
        const bouton=picto("supprimer","Supprimer "+i.nom,()=>effacer(i));
        if(etat.images.length<=MIN){bouton.title="Minimum de six photographies";bouton.dataset.lcdpTooltip=bouton.title;}
        actions.append(espace,bouton);
        carte.append(emplacement,actions);
        liste.append(carte);
      }
      if(!etat.images.length)liste.append(el("p","lcdp-bandeau-image__galerie-etat","Aucune photographie dans la galerie de ce parc."));
      controles();
    }
    async function suivre(){
      if(!operation)return;
      const op=operation;
      for(let i=0;i<24;i++){
        const d=await api("suivre",op);
        if(d.etat==="publiee"){
          memoriser("");secours=false;rendre(d);message("");return;
        }
        if(d.etat==="refusee"||d.etat==="absente"){
          memoriser("");const inventaire=await api();secours=false;rendre(inventaire);message("");await nav.alerte("La modification de la galerie n’a pas été enregistrée.");return;
        }
        if(d.etat!=="attente")throw Error("État de publication non confirmé.");
        message("Enregistrement en cours…");
        if(i<23)await new Promise(r=>setTimeout(r,5000));
      }
      message("Enregistrement en cours. Ouvrez à nouveau la galerie pour consulter son état.");
    }
    async function reprendreOperation(){
      if(busy||!operation||(!etat.modifiable&&!(secours&&maitre)))return;
      busy=true;controles();
      try{await suivre();}catch(e){console.warn("Galerie Parc :",e.message);message("Enregistrement non confirmé. Ouvrez à nouveau la galerie pour consulter son état.");}
      finally{busy=false;controles();}
    }
    async function mutation(action,body){
      if(operation||!etat.modifiable)return;
      const op=crypto.randomUUID();memoriser(op);controles();message("Enregistrement de la photographie…");
      try{
        const d=await api(action,op,body);
        if(d.etat!=="attente")throw Error("Publication non confirmée.");
      }catch(e){
        console.warn("Galerie Parc :",e.message);
        if([400,403,409,413,415].includes(e.status)){memoriser("");message("");await nav.alerte(e.status===413?"La photographie est trop volumineuse.":e.status===415?"Le format de cette photographie n’est pas accepté.":e.status===409?"La galerie a changé. Actualisez la page.":"La modification de la galerie n’est pas autorisée.");return;}
        message("Enregistrement en cours…");
      }
      await suivre();
    }
    async function effacer(i){
      if(busy||operation||!etat.modifiable||etat.images.length<=MIN)return;
      busy=true;controles();
      try{if(await confirmer(nav))await mutation("supprimer",JSON.stringify({nom:i.nom,sha:i.sha}));}
      catch(e){console.warn("Galerie Parc :",e.message);message("");await nav.alerte("La suppression de la photographie n’est pas confirmée.");}
      finally{busy=false;controles();}
    }
    fichier.addEventListener("change",async()=>{
      const f=fichier.files[0];fichier.value="";
      if(!f||busy||operation||(!etat.modifiable&&!(secours&&maitre)))return;
      if(f.size<1||f.size>MAX){message("Image vide ou supérieure à 15 Mo.");return;}
      busy=true;controles();
      try{
        if(secours){
          try {const d=normaliser(await api(),parc.idparc);secours=false;rendre(d);}
          catch(e){console.warn("Galerie Parc :",e.message);await nav.alerte("L’ajout de la photographie est momentanément indisponible.");return;}
          if(!etat.modifiable){await nav.alerte("Ce compte ne permet pas de modifier les photographies.");return;}
        }
        const body=new FormData();body.set("image",f);await mutation("ajouter",body);
      }
      catch(e){console.warn("Galerie Parc :",e.message);await nav.alerte("L’enregistrement de la photographie n’est pas confirmé.");}
      finally{busy=false;controles();}
    });
    rendre(initial);
    if(operation&&(etat.modifiable||(secours&&maitre)))void reprendreOperation();
  }
  window.LCDP_galerieParc=Object.freeze({afficher,normaliser,estImage,commandesDisponibles});
})();
