(() => {
  "use strict";
  const config=window.SITE_CONFIG||{};
  const joindre=(b,p)=>String(b||"").replace(/\/+$/,"")+"/"+String(p||"").replace(/^\/+/,"");
  const urlObjet=p=>typeof config.objetUrl==="function"?config.objetUrl(p):joindre(config.objetBaseUrl||config.OBJET_BASE||"https://lacleduparc.fr/OBJET",p);
  const urlConnexion=role=>typeof config.publicUrl==="function"?config.publicUrl("/ESPACE-PUBLIC/connexion-"+role+".html"):joindre(config.publicBaseUrl||config.PUBLIC_BASE||"https://lacleduparc.fr","/ESPACE-PUBLIC/connexion-"+role+".html");
  function worker(role){
    if(role==="parc")return config.workerMdptokenzParcUrl||config.WORKER_MDPTOKENZ_PARC_URL||"https://mdptokenz-parc-api.lacleduparc.fr";
    if(role==="coach")return config.workerMdptokenzCoachUrl||config.WORKER_MDPTOKENZ_COACH_URL||"https://mdptokenz-coach-api.lacleduparc.fr";
    throw Error("Espace non reconnu.");
  }
  async function afficherMessage(titre,message,{type="information",redirectUrl=null}={}){
    const slot=document.getElementById("lcdp-lightbox-slot");
    const focus=document.activeElement;
    try{
      if(!slot)throw Error("Emplacement du dialogue absent.");
      const information=type!=="erreur";
      const r=await fetch(urlObjet(information?"/HTMLBASE/02-dialogue-reference-information.html":"/HTMLBASE/02-dialogue-reference-erreur.html"),{method:"GET",credentials:"omit",cache:"no-cache",signal:AbortSignal.timeout(10000)});
      if(!r.ok)throw Error("Dialogue indisponible.");
      const t=document.createElement("template");t.innerHTML=(await r.text()).trim();
      slot.replaceChildren(t.content.cloneNode(true));
      const alerte=slot.querySelector(information?'[data-lcdp-dialogue-reference="information"]':'[data-lcdp-dialogue-reference="erreur"]');
      const titreEl=slot.querySelector("[data-lcdp-dialogue-titre]");
      const texte=slot.querySelector("[data-lcdp-dialogue-message]");
      const fermerBtn=slot.querySelector(information?'[data-lcdp-dialogue-action="compris"]':'[data-lcdp-dialogue-action="fermer"]');
      if(!alerte||!titreEl||!texte||!fermerBtn)throw Error("Dialogue incomplet.");
      titreEl.textContent=titre;texte.textContent=message;fermerBtn.textContent="Fermer";
      await new Promise(resolve=>{
        let ferme=false;
        function clavier(e){if(e.key==="Escape"){e.preventDefault();fermer();}}
        function fermer(){if(ferme)return;ferme=true;document.removeEventListener("keydown",clavier);slot.replaceChildren();if(!redirectUrl)focus?.focus?.({preventScroll:true});resolve();}
        fermerBtn.addEventListener("click",fermer,{once:true});
        alerte.addEventListener("click",e=>{if(e.target===alerte)fermer();});
        document.addEventListener("keydown",clavier);
        alerte.tabIndex=-1;alerte.focus({preventScroll:true});
      });
    }catch(e){slot?.replaceChildren();window.alert(titre+"\n\n"+message);}
    if(redirectUrl)window.location.replace(redirectUrl);
  }
  function initialiserRecuperation(role){
    const form=document.getElementById("mdp-perdu"),email=document.getElementById("email"),bouton=document.getElementById("envoyer"),retour=document.getElementById("lien-connexion");
    if(!form||!email||!bouton||!retour)return;
    const connexion=urlConnexion(role);retour.href=connexion;
    let occupe=false,termine=false;
    form.addEventListener("submit",async e=>{
      e.preventDefault();if(occupe||termine)return;
      occupe=true;bouton.disabled=true;const adresse=email.value.trim().toLowerCase();
      try{
        if(!adresse){await afficherMessage("Adresse e-mail manquante","Veuillez saisir votre adresse e-mail.");return;}
        if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adresse)){await afficherMessage("Adresse e-mail invalide","L’adresse e-mail saisie n’est pas valide.");return;}
        bouton.textContent="Envoi en cours…";
        const r=await fetch(worker(role),{method:"POST",credentials:"omit",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"request-reset",email:adresse}),signal:AbortSignal.timeout(25000)});
        const d=await r.json().catch(()=>null);
        if(!r.ok||d?.success!==true){
          await afficherMessage("Demande impossible",d?.message||"La demande n’a pas pu être enregistrée.",{type:[400,409,422,429].includes(r.status)?"information":"erreur"});return;
        }
        termine=true;email.value="";email.disabled=true;
        await afficherMessage("Demande envoyée","Si un compte "+role+" correspond à cette adresse e-mail, un lien vient d’être envoyé.",{type:"validation",redirectUrl:connexion});
      }catch(e){await afficherMessage("Erreur d’envoi","Une erreur est survenue. Veuillez réessayer.",{type:"erreur"});}
      finally{occupe=false;if(!termine){bouton.disabled=false;bouton.textContent="Envoyer";}}
    });
  }
  window.LCDP_MDP_ROLE=Object.freeze({afficherMessage,initialiserRecuperation,urlConnexion});
})();