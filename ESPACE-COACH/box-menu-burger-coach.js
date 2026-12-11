(() => {"use strict";
  window.LCDP_initialiserMenuBurgerCoach=async function(ctx){
    const slot=document.querySelector("[data-lcdp-burger-slot]");if(!slot)return;
    const r=await fetch(ctx.urlObjet("/HTMLBASE/02-menu-burger.html"),{credentials:"omit",cache:"no-cache"});if(!r.ok)throw Error("Menu burger indisponible.");
    const t=document.createElement("template");t.innerHTML=(await r.text()).trim();slot.replaceChildren(t.content.cloneNode(true));
    const bouton=slot.querySelector("[data-lcdp-burger-button]"),nav=slot.querySelector("[data-lcdp-burger-nav]"),liste=slot.querySelector("[data-lcdp-burger-list]");
    if(!bouton||!nav||!liste)throw Error("Menu burger incomplet.");nav.hidden=true;const fermer=()=>{nav.hidden=true;bouton.setAttribute("aria-expanded","false");};
    // Même ordre et mêmes libellés que le burger PARC ; accueil propre à COACH.
    const choix=[
      ["Accueil",ctx.urlEspace("/ESPACE-COACH/accueil-coach.html")],
      ["Déconnexion",null],
      ["Mon compte",null],
      ["Actualité La Clé du Parc",ctx.urlPublic("/ESPACE-PUBLIC/actualite.html")],
      ["RDV LCDP",null],
      ["Changer de compte",null]
    ];

    async function changerEspace(){
      try {
        const slotDialogue = document.getElementById("lcdp-lightbox-slot");
        if (!slotDialogue) throw Error("Conteneur de dialogue indisponible.");
        const r = await fetch(ctx.urlObjet("/HTMLBASE/02-dialogue-choix-compte.html"), {credentials:"omit",cache:"no-cache",signal:AbortSignal.timeout(10000)});
        if (!r.ok) throw Error("Dialogue de changement de compte indisponible.");
        const template = document.createElement("template");
        template.innerHTML = (await r.text()).trim();
        slotDialogue.replaceChildren(template.content.cloneNode(true));
        const focusInitial = document.activeElement;
        const dialogue = slotDialogue.querySelector("[data-lcdp-box-dialogue-bouton][data-lcdp-connexion]");
        const quitter = slotDialogue.querySelector("[data-lcdp-dialogue-close]");
        const choix = [...slotDialogue.querySelectorAll("[data-lcdp-choix-compte]")];
        const comptes = ["membre","parc","coach"];
        if (!dialogue || !quitter || choix.length !== 3 || new Set(choix.map(b=>b.dataset.lcdpChoixCompte)).size !== 3 || choix.some(b=>!comptes.includes(b.dataset.lcdpChoixCompte))) {
          slotDialogue.replaceChildren();
          throw Error("Dialogue de changement de compte incomplet.");
        }
        const selection = await new Promise(resolve => {
          let termine = false;
          function fin(valeur) {
            if (termine) return;
            termine = true;
            document.removeEventListener("keydown", clavier);
            slotDialogue.replaceChildren();
            if (focusInitial?.isConnected) focusInitial.focus({preventScroll:true});
            resolve(valeur);
          }
          function clavier(e) {
            if (e.key === "Escape") {e.preventDefault();fin(null);}
            else if (e.key === "Tab") {
              const boutons = [quitter,...choix];
              const i = boutons.indexOf(document.activeElement);
              if (e.shiftKey && i <= 0) {e.preventDefault();boutons.at(-1).focus();}
              else if (!e.shiftKey && (i < 0 || i === boutons.length-1)) {e.preventDefault();boutons[0].focus();}
            }
          }
          quitter.addEventListener("click",()=>fin(null));
          dialogue.addEventListener("click",e=>{if(e.target===dialogue)fin(null);});
          choix.forEach(b=>b.addEventListener("click",()=>fin(b.dataset.lcdpChoixCompte)));
          document.addEventListener("keydown",clavier);
          choix[0].focus({preventScroll:true});
        });
        if (!selection) return;
        const cfg = window.SITE_CONFIG || {};
        const chemin = "/ESPACE-PUBLIC/connexion-" + selection + ".html?source=menu-mon-compte";
        const routeur = String(cfg.workerUserRouteurUrl || cfg.WORKER_USER_ROUTEUR_URL || (typeof cfg.apiUrl === "function" ? cfg.apiUrl("user-routeur-api") : "")).replace(/[/]+$/, "");
        if (!routeur) { window.location.href = ctx.urlPublic(chemin); return; }
        try {
          const r = await fetch(routeur, {method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},body:JSON.stringify({compte:selection})});
          if (!r.ok) throw Error("Routeur indisponible");
          const data = await r.json().catch(()=>null);
          window.location.href = (data?.redirectUrl && (cfg.normaliserRedirectionCompte?.(data.redirectUrl) || data.redirectUrl)) || ctx.urlPublic(chemin);
        } catch(e) {
          console.error("Changement de compte",e);
          window.location.href = ctx.urlPublic(chemin);
        }
      } catch(e) {
        await ctx.ouvrirAlerte(e.message || "Dialogue de changement de compte indisponible.");
      }
    }
    for(const [libelle,lien]of choix){const el=document.createElement(lien?"a":"button");el.className=lien?"lcdp-box-menu-burger__link":"lcdp-box-menu-burger__button-link";el.textContent=libelle;if(lien)el.href=lien;else{el.type="button";el.addEventListener("click",async()=>{fermer();if(libelle==="Mon compte"){await ctx.ouvrirAlerte("La page Mon compte de l’espace COACH sera créée prochainement.", { profil: "information" });return;}if(libelle==="RDV LCDP"){window.LCDP_ouvrirRdvCal?.("crm");return;}if(libelle==="Changer de compte"){await changerEspace();return;}if(libelle==="Déconnexion"){try{const r=await fetch(ctx.endpoint+"/logout",{method:"POST",credentials:"include",cache:"no-store"});const d=await r.json().catch(()=>null);if(!r.ok||d?.success!==true)throw Error();window.location.replace(ctx.urlPublic("/ESPACE-PUBLIC/accueil-public.html?deconnexion=coach"));}catch{await ctx.ouvrirAlerte("La déconnexion n’a pas pu être confirmée.");}}});}liste.append(el);}
    bouton.addEventListener("click",e=>{e.preventDefault();e.stopPropagation();nav.hidden=!nav.hidden;bouton.setAttribute("aria-expanded",String(!nav.hidden));});
    nav.addEventListener("click",e=>e.stopPropagation());document.addEventListener("click",e=>{if(!slot.contains(e.target))fermer();});document.addEventListener("keydown",e=>{if(e.key==="Escape")fermer();});
  };
})();