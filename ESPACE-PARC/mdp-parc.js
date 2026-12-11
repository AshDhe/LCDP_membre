(() => {
  "use strict";
  const form=document.getElementById("formulaire-mdp-parc"), password=document.getElementById("password"), status=document.getElementById("statut"), submit=document.getElementById("envoyer");
  const fragment=new URLSearchParams(location.hash.slice(1)), query=new URLSearchParams(location.search);
  const mode=fragment.get("mode")||query.get("mode"), token=fragment.get("token")||query.get("token");
  const cfg=window.SITE_CONFIG||{};
  document.querySelectorAll("[data-lcdp-objet-src]").forEach(el=>{
    const chemin=el.dataset.lcdpObjetSrc;
    el.src=typeof cfg.objetUrl==="function"?cfg.objetUrl(chemin):String(cfg.objetBaseUrl||cfg.OBJET_BASE||"https://lacleduparc.fr/OBJET").replace(/\/+$/,"")+chemin;
  });
  function etatBouton(enCours){
    submit.disabled=enCours;
    submit.classList.toggle("is-loading",enCours);
    submit.setAttribute("aria-label",enCours?"Validation en cours":"Valider avec La Clé du Parc");
  }
  const worker=cfg.workerMdptokenzParcUrl||cfg.WORKER_MDPTOKENZ_PARC_URL||"https://mdptokenz-parc-api.lacleduparc.fr";
  const sessionApi=String(cfg.workerConnexionParcUrl||cfg.WORKER_CONNEXION_PARC_URL||"https://connexion-parc-api.lacleduparc.fr").replace(/\/+$/,"");
  const connexion=typeof cfg.publicUrl==="function"?cfg.publicUrl("/ESPACE-PUBLIC/connexion-parc.html"):"https://lacleduparc.fr/ESPACE-PUBLIC/connexion-parc.html";
  const accueil=typeof cfg.parcUrl==="function"?cfg.parcUrl("/ESPACE-PARC/accueil-parc.html"):"https://membre.lacleduparc.fr/ESPACE-PARC/accueil-parc.html";
  const valide=["create","reset"].includes(mode)&&typeof token==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(token);
  const contact="mailto:contactparc@lacleduparc.fr?subject="+encodeURIComponent("Nouvelle invitation PARC");
  const titre=document.getElementById("titre-mode");
  document.getElementById("lien-retour-connexion").href=connexion;
  const dialogue=window.LCDP_MDP_ROLE.afficherMessage;
  function ajouterLien(zone,libelle,url){
    const lien=document.createElement("a");
    lien.className="lcdp-button lcdp-button-secondary";
    lien.href=url;lien.textContent=libelle;zone.append(lien);
  }
  function afficherFin(etat){
    submit.disabled=true;password.value="";password.disabled=true;
    submit.classList.remove("is-loading");
    form.querySelector(".lcdp-box-formulaire__fields")?.remove();
    form.querySelector(".lcdp-box-formulaire__intro")?.remove();
    const actions=form.querySelector(".lcdp-box-formulaire__actions");
    const cree=etat==="cree";
    const messages={
      cree:"Votre mot de passe est déjà enregistré. Connectez-vous avec votre adresse électronique et votre mot de passe.",
      expire:"Votre invitation a expiré. Demandez une nouvelle invitation à La Clé du Parc.",
      remplace:"Cette invitation a été remplacée. Ouvrez le lien du dernier e-mail reçu ou demandez une nouvelle invitation.",
      invalide:"Ce lien est invalide ou incomplet. Rouvrez votre invitation ou demandez un nouveau lien.",
      reset:"Ce lien de réinitialisation n’est plus utilisable. Accédez à la connexion pour demander un nouveau mot de passe."
    };
    titre.textContent=cree?"Compte déjà créé":etat==="expire"?"Invitation expirée":etat==="remplace"?"Invitation remplacée":"Lien indisponible";
    status.textContent=messages[etat]||messages.invalide;
    if(actions){actions.replaceChildren();ajouterLien(actions,"Me connecter",connexion);if(!cree&&etat!=="reset")ajouterLien(actions,"Demander une nouvelle invitation",contact);}
  }
  function nettoyerLien(){
    try{history.replaceState(null,"",location.pathname+location.search);}catch{}
  }
  async function lireEtat(){
    if(!valide||mode!=="create")return "invalide";
    try{
      const r=await fetch(worker,{method:"POST",credentials:"omit",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"check-invitation",token}),signal:AbortSignal.timeout(18000)});
      const d=await r.json().catch(()=>null);
      return r.ok&&d?.success===true&&["valide","cree","expire","remplace","invalide"].includes(d.etat)?d.etat:"indisponible";
    }catch{return "indisponible";}
  }
  async function terminerCreation(sessionAnnoncee){
    password.value="";nettoyerLien();
    if(mode==="reset"){
      await dialogue("Mot de passe enregistré","Votre mot de passe est enregistré. Vous pouvez maintenant vous connecter à votre compte parc.",{redirectUrl:connexion});
      return;
    }
    let destination=connexion;
    if(mode==="create"&&sessionAnnoncee===true){
      try{
        const r=await fetch(sessionApi+"/session",{credentials:"include",cache:"no-store",headers:{Accept:"application/json"},signal:AbortSignal.timeout(10000)});
        const d=await r.json().catch(()=>null);
        if(r.ok&&d?.success===true&&(d.idresp||d.id)&&d.connected!==false)destination=accueil;
      }catch{}
    }
    afficherFin("cree");
    status.textContent="Votre mot de passe est enregistré. Accédez à votre compte.";
    location.replace(destination);
  }
  if(valide&&query.has("token")){
    query.delete("token");query.delete("mode");
    const reste=query.toString();
    history.replaceState(null,"",location.pathname+(reste?"?"+reste:"")+"#"+new URLSearchParams({mode,token}).toString());
  }
  titre.textContent=mode==="reset"?"Mise à jour du mot de passe":"Créer votre mot de passe";
  document.getElementById("afficher").addEventListener("change",e=>password.type=e.target.checked?"text":"password");
  async function initialiser(){
    if(!valide){afficherFin(mode==="reset"?"reset":"invalide");return;}
    if(mode!=="create")return;
    etatBouton(true);password.disabled=true;status.textContent="Vérification de votre invitation…";
    const etat=await lireEtat();
    if(etat!=="valide"&&etat!=="indisponible"){afficherFin(etat);return;}
    password.disabled=false;etatBouton(false);
    status.textContent=etat==="valide"?"":"La vérification du lien est indisponible. Vous pouvez réessayer la validation.";
    if(etat==="indisponible"){const lien=document.createElement("a");lien.href=connexion;lien.textContent="Me connecter";status.append(document.createElement("br"),lien);}
  }
  form.addEventListener("submit",async e=>{
    e.preventDefault();
    if(!valide||submit.disabled)return;
    if(!password.value.trim()||password.value.length<10||password.value.length>256){etatBouton(true);await dialogue("Information","Le mot de passe doit contenir de 10 à 256 caractères.");etatBouton(false);password.focus();return;}
    
    etatBouton(true);status.textContent="Enregistrement en cours…";
    let erreur="Opération impossible.";
    try{
      const r=await fetch(worker,{method:"POST",credentials:"include",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"write-mdp",token,mode,password:password.value}),signal:AbortSignal.timeout(25000)});
      const d=await r.json().catch(()=>null);
      if(r.ok&&d?.success===true){await terminerCreation(d.session===true);return;}
      erreur=d?.message||erreur;
      if(mode==="reset"&&r.status===400){afficherFin("reset");await dialogue("Lien indisponible",status.textContent);return;}
    }catch(ex){erreur="La réponse du service n’est pas confirmée.";}
    if(mode==="create"){
      const etat=await lireEtat();
      if(etat==="cree"){await terminerCreation(false);return;}
      if(["expire","remplace","invalide"].includes(etat)){afficherFin(etat);return;}
    }
    status.textContent=erreur+" Si votre mot de passe est déjà enregistré, connectez-vous.";
    const lien=document.createElement("a");lien.href=connexion;lien.textContent="Me connecter";status.append(document.createElement("br"),lien);
    await dialogue("Demande impossible",erreur,{type:"erreur"});
    etatBouton(false);
  });
  initialiser();
})();
