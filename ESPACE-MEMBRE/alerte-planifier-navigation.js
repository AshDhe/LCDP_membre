(() => {
  "use strict";
  const config=window.SITE_CONFIG||{};
  const endpoint=String(config.workerAlertePlanifierUrl||config.WORKER_ALERTE_PLANIFIER_URL||"").replace(/\/$/,"");
  const cle="lcdp-alerte-planifier-resultats-v1";
  const cleExpress="lcdp-recherche-express-v1";
  const urlObjet=path=>window.LCDP_urlObjet(path);
  async function api(route,method="GET",payload){
    if(!endpoint)throw new Error("Service RECHERCHE ENREGISTRÉE non configuré.");
    const rep=await fetch(endpoint+route,{method,credentials:"include",cache:"no-store",headers:{"Accept":"application/json",...(payload?{"Content-Type":"application/json"}:{})},...(payload?{body:JSON.stringify(payload)}:{})});
    const data=await rep.json().catch(()=>null);
    if(!rep.ok||data?.ok!==true){
      const message=data?.message||"Service de recherche indisponible.";
      const profil=data&&(rep.status===429||rep.status===409&&["Réactivez cette alerte avant de la relancer.","Quota d'alertes atteint pour ce membre."].includes(message)||rep.status===400&&/^(Sélectionnez |Deux périodes maximum|Période de dates invalide|Une période ne peut pas commencer|Les périodes doivent)/.test(message))?"information":"erreur";
      throw Object.assign(new Error(message),{profil});
    }
    return data;
  }
  async function choix(options,message){
    const slot=document.getElementById("lcdp-lightbox-slot");
    if(!slot)throw new Error("Boîte de dialogue introuvable.");
    const rep=await fetch(urlObjet("/HTMLBASE/02-dialogue-question-choix.html"),{credentials:"omit"});
    if(!rep.ok)throw new Error("Dialogue CHOIX indisponible.");
    const t=document.createElement("template");
    t.innerHTML=(await rep.text()).trim();
    slot.replaceChildren(t.content.cloneNode(true));
    const dialog=slot.querySelector('[data-lcdp-dialogue-reference="choix"]');
    if(!dialog)throw new Error("Dialogue CHOIX incomplet.");
    dialog.querySelector("[data-lcdp-dialogue-titre]").textContent="RECHERCHE ENREGISTRÉE";
    dialog.querySelector("[data-lcdp-dialogue-message]").textContent=message;
    const actions=dialog.querySelector(".lcdp-dialogue-ref__actions");
    actions.replaceChildren();
    return new Promise(resolve=>{
      let fini=false;
      function terminer(v){
        if(fini)return;fini=true;
        document.removeEventListener("keydown",escape);
        slot.replaceChildren();resolve(v);
      }
      function escape(e){if(e.key==="Escape")terminer(null);}
      document.addEventListener("keydown",escape);
      options.forEach((option,i)=>{
        const b=document.createElement("button");
        b.type="button";
        b.className="lcdp-dialogue-ref__bouton "+(option.primary?"lcdp-dialogue-ref__bouton--principal":"lcdp-dialogue-ref__bouton--secondaire");
        b.textContent=option.label;
        b.addEventListener("click",()=>terminer(option.value),{once:true});
        actions.append(b);
      });
      const titreFocus=dialog.querySelector('[data-lcdp-dialogue-titre]')||dialog;titreFocus.tabIndex=-1;titreFocus.focus({preventScroll:true});
    });
  }
  async function lancer(alerte){
    const data=await api("/alertes/"+encodeURIComponent(alerte.idalerte)+"/relancer","POST");
    if(!Array.isArray(data.resultats))throw new Error("Résultats de recherche indisponibles.");
    const uniques=new Map();
    for(const r of data.resultats){
      const id=String(r.idparc||"");
      const date=String(r.date||"");
      if(!id||!/^\d{4}-\d{2}-\d{2}$/.test(date))continue;
      if(!uniques.has(id)||date<uniques.get(id).date){
        uniques.set(id,{idparc:id,nom:String(r.parc||"Parc"),dptmt:String(r.dptmt||""),date,statut:String(r.statut||"").toLowerCase()});
      }
    }
    const parcs=[...uniques.values()].sort((a,b)=>a.nom.localeCompare(b.nom,"fr",{sensitivity:"base"})||a.idparc.localeCompare(b.idparc));
    sessionStorage.setItem(cle,JSON.stringify({version:1,created:Date.now(),idalerte:alerte.idalerte,parcs}));
    const page=window.LCDP_urlMembre("/ESPACE-MEMBRE/reserver-membre.html");
    window.location.assign(page+"?mode=alerte");
  }
  async function accueil({permanent,creer}){
    const data=await api("/alertes");
    const alertes=Array.isArray(data.alertes)?data.alertes.filter(a=>a?.idalerte):[];
    if(!alertes.length){await creer();return;}
    const quota = data.quotaLancements;
    const quotaJournalierAtteint = quota && Number(quota.restants) === 0;
    if(quotaJournalierAtteint){
      throw Object.assign(new Error("Vous ne pouvez plus lancer de recherche enregistrée aujourd’hui. Modifiez vos critères depuis MON COMPTE, si besoin."),{profil:"information"});
      return;
    }
    const options=alertes.map(a=>({label:"Lancer : "+a.titre,value:a.idalerte,primary:true}));
    if(alertes.length<(permanent?2:1))options.push({label:"Créer une nouvelle recherche",value:"creer"});
    options.push({label:"Annuler",value:null});
    const sel=await choix(options,alertes.length<(permanent?2:1)?
      "Lancez une recherche existante ou créez-en une nouvelle. Modifiez vos critères depuis MON COMPTE, si besoin.":
      "Modifiez vos critères depuis MON COMPTE, si besoin.");
    if(sel==="creer")await creer();
    else if(sel){const a=alertes.find(a=>a.idalerte===sel);if(a)await lancer(a);}
  }
  function consommerResultats(){
    const raw=sessionStorage.getItem(cle);
    sessionStorage.removeItem(cle);
    if(!raw)return null;
    try{
      const item=JSON.parse(raw);
      if(item.version!==1||Date.now()-item.created>120000||!Array.isArray(item.parcs))return null;
      return item.parcs;
    }catch{return null;}
  }
  async function rechercherExpress(criteres){
    const data=await api("/recherche-express","POST",criteres);
    if(data.date!==criteres.date||!Array.isArray(data.resultats))throw new Error("Résultats de recherche indisponibles.");
    const uniques=new Map();
    for(const r of data.resultats){
      const id=String(r.idparc||"");
      if(!id||r.date!==criteres.date)continue;
      uniques.set(id,{idparc:id,nom:String(r.parc||"Parc"),dptmt:String(r.dptmt||""),date:r.date,statut:String(r.statut||"").toLowerCase()});
    }
    const parcs=[...uniques.values()].sort((a,b)=>a.nom.localeCompare(b.nom,"fr",{sensitivity:"base"})||a.idparc.localeCompare(b.idparc));
    sessionStorage.setItem(cleExpress,JSON.stringify({version:1,criteres,parcs}));
    window.location.assign(window.LCDP_urlMembre("/ESPACE-MEMBRE/reserver-membre.html")+"?mode=express");
  }
  function lireExpress(){
    try{
      const item=JSON.parse(sessionStorage.getItem(cleExpress)||"null");
      return item?.version===1&&/^\d{4}-\d{2}-\d{2}$/.test(item.criteres?.date||"")&&Array.isArray(item.parcs)?item:null;
    }catch{return null;}
  }
  function fermerExpress(){sessionStorage.removeItem(cleExpress);}
  window.LCDP_alerteNavigation={accueil,lancer,consommerResultats,rechercherExpress,lireExpress,fermerExpress};
})();
