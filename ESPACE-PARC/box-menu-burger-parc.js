(() => {"use strict";
  window.LCDP_initialiserMenuBurgerParc=async function(ctx){
    const slot=document.querySelector("[data-lcdp-burger-slot]");if(!slot)return;
    const r=await fetch(ctx.urlObjet("/HTMLBASE/02-menu-burger.html"),{credentials:"omit",cache:"no-cache"});if(!r.ok)throw Error("Menu burger indisponible.");
    const t=document.createElement("template");t.innerHTML=(await r.text()).trim();slot.replaceChildren(t.content.cloneNode(true));
    const bouton=slot.querySelector("[data-lcdp-burger-button]"),nav=slot.querySelector("[data-lcdp-burger-nav]"),liste=slot.querySelector("[data-lcdp-burger-list]");
    if(!bouton||!nav||!liste)throw Error("Menu burger incomplet.");nav.hidden=true;const fermer=()=>{nav.hidden=true;bouton.setAttribute("aria-expanded","false");};
    let session=ctx.session;
    if(!session){
      try{
        const r=await fetch(ctx.endpoint+"/session",{credentials:"include",cache:"no-store",headers:{Accept:"application/json"},signal:AbortSignal.timeout(10000)});
        session=r.ok?await r.json():null;
      }catch{session=null;}
    }
    const parcs=session?.success===true&&Array.isArray(session.parcs)?session.parcs:[];
    const accueil=ctx.urlEspace("/ESPACE-PARC/accueil-parc.html");
    const idparc = new URLSearchParams(location.search).get("idparc");
    const libelleCompte = ctx.libelleCompte || window.LCDP_navigationParc?.libelleCompte;
    const titreCompte = typeof libelleCompte === "function" ? libelleCompte(session, idparc) : (session?.maitre === true ? "Mon compte" : "Compte délégué");
    const choix=[
      ...(parcs.length?parcs.map(p=>["Accueil "+p.nom,accueil+"?idparc="+encodeURIComponent(p.idparc),"accueil"]):[[session?.success===true&&Array.isArray(session.parcs)?"Accueil (Parc non défini)":"Accueil",accueil,"accueil"]]),
      [titreCompte,ctx.urlEspace("/ESPACE-PARC/mes-informations-parc.html")+(new URLSearchParams(location.search).get("idparc")?"?idparc="+encodeURIComponent(new URLSearchParams(location.search).get("idparc")):""),"compte"],
      ["Convention",ctx.urlEspace("/ESPACE-PARC/convention-parc.html")+(new URLSearchParams(location.search).get("idparc")?"?idparc="+encodeURIComponent(new URLSearchParams(location.search).get("idparc")):"")],
      ...(session?.success===true&&session.maitre===true?[["Ajouter un compte",null,"ajouter"]]:[]),
      ["Association",ctx.urlPublic("/ESPACE-PUBLIC/association.html")],
      ["Le club",ctx.urlPublic("/ESPACE-PUBLIC/le-club.html")],
      ["FAQ",ctx.urlPublic("/ESPACE-PUBLIC/FAQ-public.html")],
      ["Changer de compte",null],
      ["Déconnexion du compte",null]
    ];
    const configurations = [
      { id: "membre", label: "Espace MEMBRE", chemin: "/ESPACE-PUBLIC/connexion-membre.html?source=menu-mon-compte" },
      { id: "parc", label: "Espace PARC", chemin: "/ESPACE-PUBLIC/connexion-parc.html?source=menu-mon-compte" },
      { id: "coach", label: "Espace COACH", chemin: "/ESPACE-PUBLIC/connexion-coach.html?source=menu-mon-compte" }
    ];
    async function changerEspace(){
      const slotDialogue = document.getElementById("lcdp-lightbox-slot");
      const reponse = await fetch(ctx.urlObjet("/HTMLBASE/02-dialogue-bouton.html"), { credentials:"omit", cache:"no-cache" });
      if (!reponse.ok) { await ctx.ouvrirAlerte("Dialogue indisponible."); return; }
      const template = document.createElement("template");
      template.innerHTML = (await reponse.text()).trim();
      slotDialogue.replaceChildren(template.content.cloneNode(true));
      const fond = slotDialogue.querySelector("[data-lcdp-box-dialogue-bouton]");
      const titre = slotDialogue.querySelector("[data-lcdp-dialogue-title]");
      const texte = slotDialogue.querySelector("[data-lcdp-dialogue-text]");
      const actions = slotDialogue.querySelector("[data-lcdp-dialogue-actions]");
      const quitter = slotDialogue.querySelector("[data-lcdp-dialogue-close]");
      if (!fond || !titre || !texte || !actions || !quitter) { slotDialogue.replaceChildren(); return; }
      titre.textContent = "Espace connecté";
      texte.textContent = "Choisissez votre espace";
      const choixCompte = await new Promise(resolve => {
        let termine = false;
        const fin = valeur => { if (termine) return; termine=true; slotDialogue.replaceChildren(); resolve(valeur); };
        for (const compte of configurations) {
          const action = document.createElement("button");
          action.type = "button";
          action.className = "lcdp-button lcdp-button-compte lcdp-button-compte--" + compte.id;
          action.textContent = compte.label;
          action.addEventListener("click", () => fin(compte));
          actions.append(action);
        }
        quitter.addEventListener("click", () => fin(null));
        fond.addEventListener("click", e => { if (e.target === fond) fin(null); });
        document.addEventListener("keydown", e => { if (e.key === "Escape") fin(null); }, { once:true });
      });
      if (!choixCompte) return;
      const cfg = window.SITE_CONFIG || {};
      const routeur = String(cfg.workerUserRouteurUrl || cfg.WORKER_USER_ROUTEUR_URL || (typeof cfg.apiUrl === "function" ? cfg.apiUrl("user-routeur-api") : "")).replace(/\/+$/, "");
      if (!routeur) { window.location.href = ctx.urlPublic(choixCompte.chemin); return; }
      try {
        const r = await fetch(routeur, { method:"POST", credentials:"include", headers:{"Content-Type":"application/json"}, body:JSON.stringify({compte:choixCompte.id}) });
        if (!r.ok) throw new Error("Routeur indisponible");
        const data = await r.json().catch(() => null);
        window.location.href = (data?.redirectUrl && (cfg.normaliserRedirectionCompte?.(data.redirectUrl) || data.redirectUrl)) || ctx.urlPublic(choixCompte.chemin);
      } catch(e) {
        console.error("Changement d’espace connecté", e);
        window.location.href = ctx.urlPublic(choixCompte.chemin);
      }
    }
    let ajoutEnCours=false;
    async function dialogueCompte({titre,texte,email=false,positif="Oui",negatif="Non"}){
      const zone=document.getElementById("lcdp-lightbox-slot");
      const r=await fetch(ctx.urlObjet("/HTMLBASE/02-dialogue-information-choix.html"),{credentials:"omit",cache:"no-cache",signal:AbortSignal.timeout(10000)});
      if(!r.ok||!zone)throw Error("Dialogue indisponible.");
      const t=document.createElement("template");t.innerHTML=(await r.text()).trim();
      zone.replaceChildren(t.content.cloneNode(true));
      const dialog=zone.querySelector('[data-lcdp-dialogue-reference="information-actions"]');
      const titreEl=dialog?.querySelector("[data-lcdp-dialogue-titre]");
      const texteEl=dialog?.querySelector("[data-lcdp-dialogue-message]");
      const oui=dialog?.querySelector('[data-lcdp-dialogue-action="confirmer"]');
      const non=dialog?.querySelector('[data-lcdp-dialogue-action="annuler"]');
      if(!dialog||!titreEl||!texteEl||!oui||!non){zone.replaceChildren();throw Error("Dialogue incomplet.");}
      titreEl.textContent=titre;texteEl.textContent=texte;oui.textContent=positif;non.textContent=negatif;
      let champ=null;
      if(email){
        const bloc=document.createElement("div");bloc.className="lcdp-box-champ-formulaire";
        const control=document.createElement("div");control.className="lcdp-box-champ-formulaire__control";
        champ=document.createElement("input");champ.type="email";champ.required=true;champ.maxLength=254;champ.autocomplete="email";champ.placeholder="Adresse mail";champ.setAttribute("aria-label","Adresse mail");
        control.append(champ);bloc.append(control);texteEl.after(bloc);
      }
      return await new Promise(resolve=>{
        let termine=false;
        const fin=v=>{if(termine)return;termine=true;document.removeEventListener("keydown",clavier);zone.replaceChildren();resolve(v);};
        const valider=()=>{
          if(!champ){fin(true);return;}
          champ.value=champ.value.trim().toLowerCase();
          if(!champ.checkValidity()||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(champ.value)){champ.focus();texteEl.textContent="Renseignez une adresse mail valide.";return;}
          fin(champ.value);
        };
        const clavier=e=>{
          if(e.key==="Escape"){e.preventDefault();fin(null);}
          else if(e.key==="Enter"&&champ&&document.activeElement===champ){e.preventDefault();valider();}
          else if(e.key==="Tab"){
            const focus=[...(champ?[champ]:[]),non,oui];
            if(e.shiftKey&&document.activeElement===focus[0]){e.preventDefault();focus[focus.length-1].focus();}
            else if(!e.shiftKey&&document.activeElement===focus[focus.length-1]){e.preventDefault();focus[0].focus();}
          }
        };
        oui.addEventListener("click",valider);non.addEventListener("click",()=>fin(null));
        dialog.addEventListener("click",e=>{if(e.target===dialog)fin(null);});
        document.addEventListener("keydown",clavier);
        if(champ)champ.focus();else non.focus();
      });
    }
    async function ajouterCompte(retourFocus=bouton){
      if(ajoutEnCours||session?.maitre!==true)return;
      ajoutEnCours=true;
      try{
        const email=await dialogueCompte({titre:"Ajouter un compte",texte:"",email:true,positif:"Continuer",negatif:"Annuler"});
        if(!email)return;
        if(!await dialogueCompte({titre:"Ajouter ce compte ?",texte:email}))return;
        const cfg=window.SITE_CONFIG||{};
        const api=cfg.workerMdptokenzParcUrl||cfg.WORKER_MDPTOKENZ_PARC_URL||"https://mdptokenz-parc-api.lacleduparc.fr";
        const r=await fetch(api,{method:"POST",credentials:"include",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"ajouter-compte",email,confirmation:true}),signal:AbortSignal.timeout(50000)});
        const data=await r.json().catch(()=>null);
        if(!r.ok||data?.success!==true)throw Error(data?.message||"Ajout non confirmé. Réessayez avec la même adresse.");
        await ctx.ouvrirAlerte(data.message||"Invitation envoyée.",{profil:"information",titre:"Compte ajouté"});
      }catch(e){await ctx.ouvrirAlerte(e?.message||"Ajout du compte non confirmé.");}
      finally{ajoutEnCours=false;retourFocus.focus();}
    }
    for(const [libelle,lien,role]of choix){const el=document.createElement(lien?"a":"button");el.className=lien?"lcdp-box-menu-burger__link":"lcdp-box-menu-burger__button-link";el.textContent=libelle;if(role)el.dataset.lcdpMenuRole=role;if(lien)el.href=lien;else{el.type="button";el.addEventListener("click",async()=>{fermer();if(role==="ajouter"){await ajouterCompte();return;}if(libelle==="Changer de compte"){await changerEspace();return;}if(libelle==="Déconnexion du compte"){try{const r=await fetch(ctx.endpoint+"/logout",{method:"POST",credentials:"include",cache:"no-store"});const d=await r.json().catch(()=>null);if(!r.ok||d?.success!==true)throw Error();window.location.href=ctx.urlPublic("/ESPACE-PUBLIC/accueil-public.html");}catch{await ctx.ouvrirAlerte("La déconnexion n’a pas pu être confirmée.");}}});}liste.append(el);}
    const ajouterAssocie=document.getElementById("lcdp-compte-parc-ajouter-associe");
    if(ajouterAssocie&&session?.success===true&&session.maitre===true){
      ajouterAssocie.addEventListener("click",()=>ajouterCompte(ajouterAssocie));
      ajouterAssocie.disabled=false;
      ajouterAssocie.hidden=false;
    }
    bouton.addEventListener("click",e=>{e.preventDefault();e.stopPropagation();nav.hidden=!nav.hidden;bouton.setAttribute("aria-expanded",String(!nav.hidden));});
    nav.addEventListener("click",e=>e.stopPropagation());document.addEventListener("click",e=>{if(!slot.contains(e.target))fermer();});document.addEventListener("keydown",e=>{if(e.key==="Escape")fermer();});
  };
})();