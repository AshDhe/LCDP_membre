(function () {
  "use strict";

  const host = window.location.hostname;

  const isGithub =
    host === "ashdhe.github.io" ||
    host === "huguespavret.github.io";

  const githubOwner = host === "huguespavret.github.io"
    ? "huguespavret"
    : "ashdhe";

  const CONFIG = {
    github: {
      publicBase: "https://" + githubOwner + ".github.io/LCDP_public",
      membreBase: "https://" + githubOwner + ".github.io/LCDP_membre",
      parcBase: "https://" + githubOwner + ".github.io/LCDP_parc",
      coachBase: "https://" + githubOwner + ".github.io/LCDP_coach",
      adminBase: "https://" + githubOwner + ".github.io/LCDP_admin"
    },

    production: {
      publicBase: "https://lacleduparc.fr",
      membreBase: "https://membre.lacleduparc.fr",
      parcBase: "https://parc.lacleduparc.fr",
      coachBase: "https://coach.lacleduparc.fr",
      adminBase: "https://admin.lacleduparc.fr"
    }
  };

  const active = isGithub ? CONFIG.github : CONFIG.production;

  const WORKERS = {
    mdptokenz: "https://mdptokenz-api.lacleduparc.fr",
    connexionMembre: "https://connexion-membre-api.lacleduparc.fr",
    formInscriptionMembre: "https://form-inscription-membre-api.lacleduparc.fr",
    userRouteur: "https://user-routeur-api.lacleduparc.fr",

    indexMembre: "https://index-membre-api.lacleduparc.fr",
    deconnexionMembre: "https://deconnexion-membre-api.lacleduparc.fr",
    recuperationCompte: "https://recuperation-compte-api.lacleduparc.fr",
    laCleDuParc: "https://la-cle-du-parc-api.lacleduparc.fr",

    nouvelleDateMembre: "https://nouvelle-date-membre-api.lacleduparc.fr",
    fluxm: "https://fluxm-api.lacleduparc.fr",
    planningMembre: "https://planning-membre-api.lacleduparc.fr",
    inviterMembre: "https://inviter-membre-api.lacleduparc.fr",
    invitationMembre: "https://invitation-membre-api.lacleduparc.fr",
    aboMembre: "https://abo-membre-api.lacleduparc.fr",
    factuPaiement: "https://factupaiement-api.lacleduparc.fr",
    partagePage: "https://partage-pages-api.lacleduparc.fr",
    editingAdmin: "https://editing-admin-api.lacleduparc.fr",

    monCompteMembre: "https://mon-compte-membre-api.lacleduparc.fr",
    majEmailMembre: "https://maj-email-membre-api.lacleduparc.fr",
    majParrainMembre: "https://maj-parrain-membre-api.lacleduparc.fr",
    majDepartementMembre: "https://maj-dptmt-membre-api.lacleduparc.fr",
    mesPoints: "https://mes-points-api.lacleduparc.fr",
    alertePlanifier: "https://alerte-planifier-api.lacleduparc.fr"
  };

  function nettoyerBaseUrl(value) {
    return String(value || "").replace(/\/+$/, "");
  }

  function buildUrl(base, path) {
    return nettoyerBaseUrl(base) + "/" + String(path || "").replace(/^\/+/, "");
  }

  const objetBase = buildUrl(active.publicBase, "/OBJET");

  window.SITE_BASE = active.membreBase;

  window.SITE_CONFIG = {
    publicBaseUrl: active.publicBase,
    membreBaseUrl: active.membreBase,
    parcBaseUrl: active.parcBase,
    coachBaseUrl: active.coachBase,
    adminBaseUrl: active.adminBase,

    objetBaseUrl: objetBase,
    siteBase: active.membreBase,

    workerMdptokenzUrl: WORKERS.mdptokenz,
    workerConnexionMembreUrl: WORKERS.connexionMembre,
    workerFormInscriptionMembreUrl: WORKERS.formInscriptionMembre,
    workerUserRouteurUrl: WORKERS.userRouteur,

    workerIndexMembreUrl: WORKERS.indexMembre,
    workerLaCleDuParcUrl: WORKERS.laCleDuParc,
    workerRecuperationCompteUrl: WORKERS.recuperationCompte,

    workerNouvelleDateMembreUrl: WORKERS.nouvelleDateMembre,
    workerFluxmUrl: WORKERS.fluxm,
    workerPlanningMembreUrl: WORKERS.planningMembre,
    workerInviterMembreUrl: WORKERS.inviterMembre,
    workerInvitationMembreUrl: WORKERS.invitationMembre,
    workerAboMembreUrl: WORKERS.aboMembre,
    workerFactuPaiementUrl: WORKERS.factuPaiement,
    workerPartagePageUrl: WORKERS.partagePage,
    workerEditingAdminUrl: WORKERS.editingAdmin,

    workerMonCompteMembreUrl: WORKERS.monCompteMembre,
    workerMajEmailMembreUrl: WORKERS.majEmailMembre,
    workerMajParrainMembreUrl: WORKERS.majParrainMembre,
    workerMajDepartementMembreUrl: WORKERS.majDepartementMembre,
    workerMesPointsUrl: WORKERS.mesPoints,
    workerAlertePlanifierUrl: WORKERS.alertePlanifier,

    PUBLIC_BASE: active.publicBase,
    MEMBRE_BASE: active.membreBase,
    PARC_BASE: active.parcBase,
    COACH_BASE: active.coachBase,
    ADMIN_BASE: active.adminBase,
    OBJET_BASE: objetBase,

    WORKER_MDPTOKENZ_URL: WORKERS.mdptokenz,
    WORKER_CONNEXION_MEMBRE_URL: WORKERS.connexionMembre,
    WORKER_FORM_INSCRIPTION_MEMBRE_URL: WORKERS.formInscriptionMembre,
    WORKER_USER_ROUTEUR_URL: WORKERS.userRouteur,

    WORKER_INDEX_MEMBRE_URL: WORKERS.indexMembre,
    W_INDEX_MEMBRE_URL: WORKERS.indexMembre,
    W_DECONNEXION_URL: WORKERS.deconnexionMembre,
    WORKER_LA_CLE_DU_PARC_URL: WORKERS.laCleDuParc,
    W_LA_CLE_DU_PARC_URL: WORKERS.laCleDuParc,
    WORKER_RECUPERATION_COMPTE_URL: WORKERS.recuperationCompte,

    WORKER_NOUVELLE_DATE_MEMBRE_URL: WORKERS.nouvelleDateMembre,
    WORKER_FLUXM_URL: WORKERS.fluxm,
    WORKER_PLANNING_MEMBRE_URL: WORKERS.planningMembre,
    WORKER_INVITER_MEMBRE_URL: WORKERS.inviterMembre,
    WORKER_INVITATION_MEMBRE_URL: WORKERS.invitationMembre,
    WORKER_ABO_MEMBRE_URL: WORKERS.aboMembre,
    WORKER_FACTUPAIEMENT_URL: WORKERS.factuPaiement,
    WORKER_PARTAGE_PAGE_URL: WORKERS.partagePage,
    WORKER_EDITING_ADMIN_URL: WORKERS.editingAdmin,

    WORKER_MON_COMPTE_MEMBRE_URL: WORKERS.monCompteMembre,
    WORKER_MAJ_EMAIL_MEMBRE_URL: WORKERS.majEmailMembre,
    WORKER_MAJ_PARRAIN_MEMBRE_URL: WORKERS.majParrainMembre,
    WORKER_MAJ_DEPARTEMENT_MEMBRE_URL: WORKERS.majDepartementMembre,
    WORKER_MES_POINTS_URL: WORKERS.mesPoints,
    WORKER_ALERTE_PLANIFIER_URL: WORKERS.alertePlanifier,

    publicUrl(path) {
      return buildUrl(active.publicBase, path);
    },

    membreUrl(path) {
      return buildUrl(active.membreBase, path);
    },

    parcUrl(path) {
      return buildUrl(active.parcBase, path);
    },

    coachUrl(path) {
      return buildUrl(active.coachBase, path);
    },

    adminUrl(path) {
      return buildUrl(active.adminBase, path);
    },

    objetUrl(path) {
      return buildUrl(objetBase, path);
    },

    apiUrl(workerSubdomain) {
      return "https://" + workerSubdomain + ".lacleduparc.fr";
    }
  };

  const COOKIE_RETOUR_MEMBRE = "retour_membre";
  const COOKIE_SESSION_MEMBRE_NEXT_REFRESH = "lcdp_session_membre_next_refresh";
  const DELAI_REESSAI_REFRESH_ERREUR_SECONDES = 60 * 10;
  const MARGE_COOKIE_PROCHAINE_VERIFICATION_SECONDES = 60 * 60;
  const DUREE_MEMOIRE_RETOUR_MEMBRE_SECONDES = 60 * 60 * 24 * 30;
  const CHEMINS_MEMBRE_SANS_SESSION = new Set([
    "/ESPACE-MEMBRE/mdp-membre.html",
    "/ESPACE-MEMBRE/recuperation.html",
    "/ESPACE-MEMBRE/compte-en-recuperation.html",
    "/ESPACE-MEMBRE/compte-bloque.html"
  ]);
  const CLASSE_CONTROLE_CLE = "lcdp-controle-cle-en-cours";
  const ID_STYLE_CONTROLE_CLE = "lcdp-style-controle-cle-en-cours";
  const MESSAGE_SESSION_REMPLACEE = "Votre session est déconnectée.";
  let verificationVerrouillageClePromise = null;
  let sessionRemplaceePromise = null;

  memoriserRetourMembreSiNecessaire();
  initialiserVerrouillageCleActive();
  initialiserTunnelRecuperationSurPagesStatut();
  initialiserControleAccesMembre();
  initialiserRenouvellementSessionMembre();

  window.LCDP_estUrlRetourMembreValide = estUrlRetourMembreValide;
  window.LCDP_lireRetourMembre = lireRetourMembre;
  window.LCDP_effacerRetourMembre = effacerRetourMembre;
  window.LCDP_programmerProchaineVerificationSessionMembre = programmerProchaineVerificationSessionMembre;
  window.LCDP_lireCookie = lireCookie;
  window.LCDP_gererSessionRemplacee = gererSessionRemplacee;
  window.LCDP_membreAbonne = function LCDP_membreAbonne() {
    return Boolean(lireCookie("abonne"));
  };
  window.LCDP_redirigerConnexionMembre = function LCDP_redirigerConnexionMembre(source, motif) {
    const retour = estUrlRetourMembreValide(window.location.href)
      ? window.location.href
      : lireRetourMembre();

    if (retour) {
      ecrireCookiePartage(
        COOKIE_RETOUR_MEMBRE,
        retour,
        DUREE_MEMOIRE_RETOUR_MEMBRE_SECONDES
      );
    }

    const params = new URLSearchParams();
    params.set("source", source || "espace-membre");
    params.set("session", motif || "inactive");

    if (retour) {
      params.set("retour", retour);
    }

    window.location.href = buildUrl(
      active.publicBase,
      "/ESPACE-PUBLIC/connexion-membre.html?" + params.toString()
    );
  };

  async function gererSessionRemplacee() {
    if (sessionRemplaceePromise) {
      return sessionRemplaceePromise;
    }

    if (await window.LCDP_verifierExclusiviteCle?.() === false) return false;
    sessionRemplaceePromise = (async () => {
      supprimerCookiePartage(COOKIE_SESSION_MEMBRE_NEXT_REFRESH);

      try {
        await afficherAlerteSessionRemplacee();
      } catch (error) {
        console.error("Alerte session remplacée :", error);
        window.alert(MESSAGE_SESSION_REMPLACEE);
      }

      window.location.replace(nettoyerBaseUrl(active.publicBase) + "/");
      return false;
    })();

    return sessionRemplaceePromise;
  }

  async function afficherAlerteSessionRemplacee(titreDialogue="Information",messageDialogue=MESSAGE_SESSION_REMPLACEE,fermerSurFond=false) {
    await attendreBodyDisponible();
    await assurerCssAlerteSessionRemplacee();

    let slot = document.getElementById("lcdp-lightbox-slot");
    if (!slot) {
      slot = document.createElement("div");
      slot.id = "lcdp-lightbox-slot";
      document.body.appendChild(slot);
    }
    slot.replaceChildren();
    const reponse = await fetch(
      buildUrl(objetBase, "/HTMLBASE/02-dialogue-reference-information.html"),
      { method: "GET", credentials: "omit", cache: "no-cache" }
    );
    if (!reponse.ok) throw new Error("Dialogue d’information de session indisponible.");
    const template = document.createElement("template");
    template.innerHTML = (await reponse.text()).trim();
    slot.appendChild(template.content.cloneNode(true));

    const dialogue = slot.querySelector('[data-lcdp-dialogue-reference="information"]');
    const titre = slot.querySelector("[data-lcdp-dialogue-titre]");
    const texte = slot.querySelector("[data-lcdp-dialogue-message]");
    const boutonOk = slot.querySelector('[data-lcdp-dialogue-action="compris"]');
    if (!dialogue || !titre || !texte || !boutonOk) {
      slot.replaceChildren();
      throw new Error("Structure du dialogue de session incomplète.");
    }
    titre.textContent = titreDialogue;
    texte.textContent = messageDialogue;
    boutonOk.textContent = "OK";

    // Toute fermeture de cet écran doit continuer à rediriger l'ancien navigateur.
    // Comme avant, le dialogue ne se ferme pas sur Échap.
    return new Promise(resolve => {
      let resolu = false;
      const fermer = () => {
        if (resolu) return;
        resolu = true;
        slot.replaceChildren();
        resolve(true);
      };
      boutonOk.addEventListener("click", fermer, { once: true });
      dialogue.addEventListener("click", event => {
        if (fermerSurFond && event.target === dialogue) fermer();
      });
      boutonOk.focus();
    });
  }

  function assurerCssAlerteSessionRemplacee() {
    const href = buildUrl(objetBase, "/CSSBASE/lcdp-boite-dialogue.css");
    const existant = Array.from(
      document.querySelectorAll('link[rel="stylesheet"]')
    ).find(link => String(link.href || "") === href);
    if (existant) return Promise.resolve();

    return new Promise((resolve, reject) => {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = href;
      link.dataset.lcdpSessionAlerteCss = "true";
      link.onload = resolve;
      link.onerror = () => {
        link.remove();
        reject(new Error("CSS de convergence indisponible."));
      };
      document.head.appendChild(link);
    });
  }

  function attendreBodyDisponible() {
    if (document.body) return Promise.resolve();

    return new Promise((resolve) => {
      document.addEventListener("DOMContentLoaded", resolve, { once: true });
    });
  }

  // Les pages de statut restent publiques, mais le navigateur récupérateur
  // est automatiquement reconduit vers son tunnel exclusif.
  function initialiserTunnelRecuperationSurPagesStatut() {
    const chemin = extraireCheminMembre(new URL(window.location.href));
    if (chemin !== "/ESPACE-MEMBRE/compte-en-recuperation.html" &&
        chemin !== "/ESPACE-MEMBRE/compte-bloque.html") return;
    const base = String(WORKERS.recuperationCompte || "").replace(/\/+$/, "");
    if (!base) return;
    fetch(base + "/status", {
      credentials: "include", cache: "no-store", headers: {Accept: "application/json"}
    }).then(async reponse => {
      if (!reponse.ok) return;
      const data = await reponse.json().catch(() => null);
      if (data?.success !== true) return;
      if (data.owner === true && data.state === "en_cours") {
        window.location.replace(buildUrl(active.membreBase, "/ESPACE-MEMBRE/recuperation.html"));
      } else if (data.state === "bloque" && chemin !== "/ESPACE-MEMBRE/compte-bloque.html") {
        window.location.replace(buildUrl(active.membreBase, "/ESPACE-MEMBRE/compte-bloque.html"));
      }
    }).catch(() => {});
  }

  function initialiserVerrouillageCleActive() {
    const fetchBrut = window.fetch.bind(window);
    let controleEnCours = null;
    let bloque = false;
    let affiche = false;
    let resultatControlePage = null;
    let etatTerminal = null, suiviEtatEnCours = null, suiviEtatTimer = null;
    const messageCle = "Vous avez été déconnecté. MA CLÉ est en cours d’utilisation.";
    const messageRecovery = "Vous avez été déconnecté. Votre compte est en cours de récupération.";
    const endpoint = String(WORKERS.laCleDuParc || "").replace(/\/+$/, "");
    const deconnexion = WORKERS.deconnexionMembre || "https://deconnexion-membre-api.lacleduparc.fr";
    const corpsDisponible = () => document.body ? Promise.resolve() : new Promise(r=>document.addEventListener("DOMContentLoaded",r,{once:true}));
    async function afficher(message = "Votre compte est actuellement utilisé sur un autre appareil.") {
      bloque = true;
      document.documentElement.classList.remove(CLASSE_CONTROLE_CLE);
      document.documentElement.classList.add("lcdp-compte-bloque");
      await corpsDisponible();
      if (affiche) {
        document.querySelector("#lcdp-compte-bloque p").textContent=message;
        const boutonReessai=document.querySelector("#lcdp-compte-bloque .lcdp-compte-bloque-actions button:last-child");
        if(boutonReessai){boutonReessai.textContent=message.includes("momentanément indisponible") ? "Réessayer la vérification" : "Sécuriser mon compte";boutonReessai.disabled=!message.includes("momentanément indisponible");}
        return;
      }
      affiche = true;
      const lien = document.createElement("link");
      lien.rel="stylesheet"; lien.href=buildUrl(active.publicBase,"/OBJET/CSSBASE/cssbase.css");
      document.head.appendChild(lien);
      const ecran=document.createElement("main"); ecran.id="lcdp-compte-bloque";
      ecran.setAttribute("role","alertdialog");ecran.setAttribute("aria-modal","true");
      ecran.setAttribute("aria-labelledby","lcdp-compte-bloque-message");
      const texte=document.createElement("p");texte.id="lcdp-compte-bloque-message";texte.textContent=message;
      const securiser=document.createElement("button");securiser.type="button";securiser.className="lcdp-button";
      securiser.textContent=message.includes("momentanément indisponible") ? "Réessayer la vérification" : "Sécuriser mon compte";
      securiser.disabled=!message.includes("momentanément indisponible");
      securiser.addEventListener("click", async () => {
        securiser.disabled=true;
        await verifier({force:true});
        if(document.documentElement.classList.contains("lcdp-compte-bloque")) securiser.disabled=false;
      });
      const quitter=document.createElement("button");quitter.type="button";quitter.className="lcdp-button";quitter.textContent="Me déconnecter";
      quitter.addEventListener("click",async()=>{
        quitter.disabled=true;
        try {
          const r=await fetchBrut(deconnexion+"/deconnexion",{method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},body:"{}"});
          const d=await r.json();
          if(!r.ok || d.success !== true) throw new Error("Déconnexion non confirmée. Réessayez.");
          window.location.replace(buildUrl(active.publicBase,"/"));
        } catch(error) {texte.textContent=error.message;quitter.disabled=false;}
      });
      const actions=document.createElement("div");actions.className="lcdp-compte-bloque-actions";actions.append(quitter,securiser);ecran.append(texte,actions);document.body.appendChild(ecran);quitter.focus();
    }
    // Une session révoquée ne peut pas retrouver les écrans ordinaires.
    function etatTerminalCle(etat) {
      if (etatTerminal) return false;
      etatTerminal=etat;bloque=true;resultatControlePage=false;
      window.LCDP_etatTerminalCle=etat;
      window.clearInterval(suiviEtatTimer);
      document.documentElement.classList.remove(CLASSE_CONTROLE_CLE,"lcdp-compte-bloque");
      return true;
    }
    async function deconnexionCle(motif="key_in_use") {
      if(!etatTerminalCle(motif))return false;
      const message=motif==="account_recovery"?messageRecovery:motif==="session_replaced"?MESSAGE_SESSION_REMPLACEE:messageCle;
      supprimerCookiePartage(COOKIE_SESSION_MEMBRE_NEXT_REFRESH);
      await corpsDisponible();
      document.querySelector("#lcdp-compte-bloque")?.remove();
      const slot=document.getElementById("lcdp-lightbox-slot");
      if(slot && slot.parentElement!==document.body)document.body.appendChild(slot);
      for(const enfant of document.body.children){
        if(enfant===slot||["SCRIPT","STYLE","LINK"].includes(enfant.tagName))continue;
        enfant.hidden=true;enfant.inert=true;
      }
      // Le serveur a déjà révoqué la session ; ce GET supprime son cookie s'il reste présent.
      void fetchBrut(WORKERS.connexionMembre+"/session-state",{credentials:"include",cache:"no-store"}).catch(()=>{});
      try { await afficherAlerteSessionRemplacee("Information",message,false); }
      catch { window.alert(message); }
      window.location.replace(nettoyerBaseUrl(active.publicBase)+"/");
      return false;
    }
    // Signal applicatif et Wake Lock exclusivement pour le porteur MA CLÉ exclu par RECOVERY.
    function maintenirEcranRecovery(ecran) {
      let verrou=null, demande=false, pageActive=true, timer=null, envoi=false, arrete=false, relance=false;
      const eligible=()=>!arrete && pageActive && etatTerminal==="key_recovery" && ecran.isConnected && document.visibilityState==="visible";
      async function liberer() {
        const ancien=verrou;verrou=null;
        if(ancien && !ancien.released){try{await ancien.release();}catch{}}
      }
      function arreterTimer(){if(timer!==null){window.clearInterval(timer);timer=null;}}
      async function signaler() {
        if(!eligible())return;
        if(envoi){relance=true;return;}
        envoi=true;
        const controle=new AbortController();
        const delai=window.setTimeout(()=>controle.abort(),10000);
        try {
          const r=await fetchBrut(WORKERS.connexionMembre+"/recovery-screen-signal",{
            method:"POST",credentials:"include",cache:"no-store",
            headers:{"Content-Type":"application/json"},
            body:JSON.stringify({wakeLock:!!verrou&&!verrou.released}),
            signal:controle.signal
          });
          if(r.status===410||r.status===403){arrete=true;arreterTimer();void liberer();}
        }catch{/* Le signal est facultatif : le blocage reste effectif. */}
        finally{window.clearTimeout(delai);envoi=false;if(relance){relance=false;void signaler();}}
      }
      async function maintenir() {
        if(!eligible() || demande || (verrou && !verrou.released) ||
          !navigator.wakeLock || typeof navigator.wakeLock.request !== "function") return;
        demande=true;
        try {
          const nouveau=await navigator.wakeLock.request("screen");
          if(!eligible()){if(!nouveau.released)await nouveau.release();return;}
          if(nouveau.released)return;
          verrou=nouveau;
          nouveau.addEventListener("release",()=>{if(verrou===nouveau){verrou=null;void signaler();}},{once:true});
          void signaler();
        } catch { /* Le refus système ne modifie pas le blocage RECOVERY. */ }
        finally {demande=false;}
      }
      function activer(){
        if(!eligible())return;
        if(timer===null)timer=window.setInterval(()=>{if(eligible())void signaler();else arreterTimer();},300000);
        void signaler();void maintenir();
      }
      document.addEventListener("visibilitychange",()=>{if(eligible())activer();else{arreterTimer();void liberer();}});
      window.addEventListener("pagehide",()=>{pageActive=false;arreterTimer();void liberer();});
      window.addEventListener("pageshow",()=>{pageActive=true;activer();});
      activer();
    }
    async function infractionRecovery() {
      if(!etatTerminalCle("key_recovery"))return false;
      if(!estPageMaCle(window.location.href)){
        window.location.replace(buildUrl(active.membreBase,"/ESPACE-MEMBRE/lacleduparc.html"));return false;
      }
      await corpsDisponible();
      document.querySelector("#lcdp-compte-bloque")?.remove();
      for(const enfant of document.body.children){
        if(["SCRIPT","STYLE","LINK"].includes(enfant.tagName))continue;
        enfant.hidden=true;enfant.inert=true;
      }
      const ecran=document.createElement("main");
      ecran.setAttribute("role","alert");ecran.className="lcdp-acces";ecran.dataset.screen="expired";ecran.dataset.recoveryScreen="true";
      const titre=document.createElement("h1");titre.className="lcdp-acces-titre";titre.textContent="COMPTE RÉCUPÉRÉ";
      ecran.append(titre);document.body.append(ecran);
      maintenirEcranRecovery(ecran);
      return false;
    }
    async function suivreEtatCle() {
      if(etatTerminal)return false;
      if(suiviEtatEnCours)return suiviEtatEnCours;
      suiviEtatEnCours=(async()=>{
        try {
          const r=await fetchBrut(WORKERS.connexionMembre+"/session-state",{credentials:"include",cache:"no-store",headers:{Accept:"application/json"}});
          const d=await r.json().catch(()=>null);
          if(["key_in_use","account_recovery","session_replaced"].includes(d?.state)){void deconnexionCle(d.state);return false;}
          if(d?.state==="key_recovery"&&d.signalOnly===true){void infractionRecovery();return false;}
          return !etatTerminal;
        }catch{return !etatTerminal;}
        finally{suiviEtatEnCours=null;}
      })();
      return suiviEtatEnCours;
    }
    // Ce style critique est également livré dans cssbase.css : évite le flash du contenu.
    const style=document.createElement("style");
    style.textContent="html.lcdp-controle-cle-en-cours body{visibility:hidden!important}html.lcdp-controle-cle-en-cours body>:is(#lcdp-accueil-attente,#lcdp-attente-arrivee,#lcdp-planning-attente,#lcdp-mon-compte-attente-initiale,#lcdp-attente-page-membre,#lcdp-alerte-page-attente-initiale,#lcdp-planifier-attente-initiale,#lcdp-attente-da-public):not([hidden]){visibility:visible!important}html.lcdp-compte-bloque{background:#000!important}html.lcdp-compte-bloque body{background:#000!important;color:#fff!important}html.lcdp-compte-bloque body>*:not(#lcdp-compte-bloque){display:none!important}#lcdp-compte-bloque{position:fixed;inset:0;z-index:2147483647;overflow:auto;background:#000;color:#fff;padding:24px;box-sizing:border-box;display:flex;flex-direction:column}#lcdp-compte-bloque p{color:#fff!important}#lcdp-compte-bloque .lcdp-compte-bloque-actions{margin-top:auto;padding-top:24px;padding-bottom:env(safe-area-inset-bottom)}#lcdp-compte-bloque button{display:block;margin-top:16px}";
    document.head.appendChild(style);
    window.LCDP_afficherCompteUtilise=deconnexionCle;
    window.LCDP_afficherInfractionRecovery=infractionRecovery;
    window.LCDP_suivreEtatCle=suivreEtatCle;
    window.LCDP_verifierExclusiviteCle = verifier;
    async function verifier(options = {}) {
      if (estPageMembreSansSession(window.location.href)) return true;
      if (etatTerminal) return false;
      if (options.force === true) resultatControlePage = null;
      if (controleEnCours) return controleEnCours;
      if (resultatControlePage !== null) return resultatControlePage;
      controleEnCours=(async()=>{
        try {
           if(await suivreEtatCle()===false){resultatControlePage=false;return false;}
           // Contrôle central du statut de récupération avant le verrou Ma Clé.
           // Les pages de récupération et de blocage sont exclues de ce contrôle.
           const etatReponse = await fetchBrut(WORKERS.recuperationCompte + "/status", {
             credentials:"include", cache:"no-store", headers:{Accept:"application/json"}
           });
           const etatCompte = await etatReponse.json().catch(() => null);
           if (!etatReponse.ok || etatCompte?.success !== true) {
             throw new Error("Statut de récupération indisponible");
           }
           const routeMembre = (nom) => buildUrl(active.membreBase, "/ESPACE-MEMBRE/" + nom);
           if (etatCompte.state === "porteur_exclu") {
             void infractionRecovery();resultatControlePage=false;return false;
           }
           if (etatCompte.state === "bloque") {
             window.location.replace(routeMembre("compte-bloque.html"));
             resultatControlePage=false; return false;
           }
           if (etatCompte.state === "en_cours") {
             window.location.replace(routeMembre(etatCompte.owner === true ? "recuperation.html" : "compte-en-recuperation.html"));
             resultatControlePage=false; return false;
           }
          const r=await fetchBrut(endpoint+"/lock-status",{credentials:"include",cache:"no-store",headers:{Accept:"application/json"}});
          const d=await r.json();
          if (["key_in_use","account_recovery","session_replaced"].includes(d?.reason)) {void deconnexionCle(d.reason);resultatControlePage=false;return false;}
          if(d?.reason === "key_recovery" && d.signalOnly===true) {void infractionRecovery();resultatControlePage=false;return false;}
          if (!r.ok && r.status !== 401 && r.status !== 403) throw new Error("Contrôle indisponible");
          if (!r.ok && (r.status === 401 || r.status === 403)) { resultatControlePage=true; return true; }
          if (d?.success !== true) throw new Error("Réponse du contrôle invalide");
          if(bloque && r.ok) {window.location.reload();return false;}
          if(d.holder === true && !estPageMaCle(window.location.href) &&
             !(d.returnHomeAllowed === true && new URL(window.location.href).pathname === "/ESPACE-MEMBRE/accueil-membre.html")) {
            window.location.replace(buildUrl(active.membreBase,"/ESPACE-MEMBRE/lacleduparc.html"));return false;
          }
          resultatControlePage = !bloque;
          return resultatControlePage;
        } catch {
          // Incident technique : interdiction des actions protégées, sans prétendre qu’une autre session détient la clé.
          await afficher("La vérification de votre compte est momentanément indisponible.");
          resultatControlePage = false;
          return false;
        } finally {document.documentElement.classList.remove(CLASSE_CONTROLE_CLE);controleEnCours=null;}
      })();
      return controleEnCours;
    }
    // Les Workers restent seuls responsables du contrôle effectif de chaque opération.
    // Aucun nouveau /lock-status n'est déclenché par les appels fetch ordinaires.
    window.fetch = async function(input, init) {
      const r = await fetchBrut(input, init);
      if ([401,403,423].includes(r.status)) {
        const d = await r.clone().json().catch(() => null);
        if (["key_in_use","account_recovery","session_replaced"].includes(d?.reason)) { resultatControlePage=false;void deconnexionCle(d.reason); }
        else if(d?.reason==="key_recovery"&&d.signalOnly===true){resultatControlePage=false;void infractionRecovery();}
        else if(r.status===401||r.status===423){await suivreEtatCle();}
      } else if(r.ok && estPageMaCle(window.location.href)) {
        // Le Worker MA CLÉ réutilise le signal existant sans autoriser une action.
        const url=typeof input==="string"?input:input?.url||"";
        if(String(url).startsWith(endpoint+"/")){
          const d=await r.clone().json().catch(()=>null);
          if(d?.screen==="recovery_excluded"&&d.signalOnly===true)void infractionRecovery();
        }
      }
      return r;
    };
    if (!endpoint || estPageMembreSansSession(window.location.href)) return;
    // Révocation serveur immédiate ; notification des pages visibles au plus tard au prochain contrôle.
    document.documentElement.classList.add(CLASSE_CONTROLE_CLE);
    verifier();
    suiviEtatTimer=window.setInterval(()=>{if(document.visibilityState==="visible")void suivreEtatCle();},15000);
    document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")void suivreEtatCle();});
    window.addEventListener("pageshow", (event) => {
      if (event.persisted) verifier({ force: true });
    });
  }

  function masquerPagePendantControleCle() {}
  function libererPageApresControleCle() {document.documentElement.classList.remove(CLASSE_CONTROLE_CLE);}

  function estPageMaCle(value) {
    try {
      const url = new URL(String(value || ""), window.location.href);
      return extraireCheminMembre(url) === "/ESPACE-MEMBRE/lacleduparc.html";
    } catch {
      return false;
    }
  }

  function memoriserRetourMembreSiNecessaire() {
    if (estPageMembreSansSession(window.location.href)) return;
    if (!estUrlRetourMembreValide(window.location.href)) return;

    const urlCourante = normaliserUrlRetourMembre(window.location.href);
    const urlMemorisee = lireRetourMembre();

    if (!urlCourante || urlCourante === urlMemorisee) return;

    ecrireCookiePartage(
      COOKIE_RETOUR_MEMBRE,
      urlCourante,
      DUREE_MEMOIRE_RETOUR_MEMBRE_SECONDES
    );
  }

  function initialiserControleAccesMembre() {
    if (!estUrlDansSiteMembre(window.location.href) || estPageMembreSansSession(window.location.href)) return;
    const fetchControle = window.fetch.bind(window);
    let enCours = false;
    const verifier = async () => {
      if (enCours) return;
      enCours = true;
      try {
        if (await window.LCDP_verifierExclusiviteCle?.() === false) return;
        const reponse = await fetchControle(nettoyerBaseUrl(WORKERS.userRouteur), {
          method:"POST",credentials:"include",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify({compte:"membre"})
        });
        const data = await reponse.json().catch(()=>null);
        if (!reponse.ok || !data || data.success !== true) {
          // Une panne du routeur (500, réseau, JSON invalide) n'est pas une absence de compte.
          console.error("Contrôle d'accès membre indisponible :", reponse.status, data?.message || "Réponse invalide");
          return;
        }
        if (!data.connected) {
          if(await window.LCDP_suivreEtatCle?.()===false)return;
          const destination = data.reason === "security_setup_required"
            ? buildUrl(active.publicBase,"/ESPACE-PUBLIC/hello.html")
            : buildUrl(active.publicBase,"/ESPACE-PUBLIC/connexion-membre.html");
          window.location.replace(destination);
        }
      } catch (error) { console.error("Contrôle d'accès membre indisponible :", error); }
      finally { enCours=false; }
    };
    verifier();
    window.addEventListener("pageshow",event=>{if(event.persisted)verifier();});
  }

  function initialiserRenouvellementSessionMembre() {
    if (!estUrlDansSiteMembre(window.location.href)) return;
    if (estPageMembreSansSession(window.location.href)) return;
    if (!WORKERS.connexionMembre) return;

    const fetchNatif = window.fetch.bind(window);
    let refreshPromiseEnCours = null;
    let dernierSignalActivite = 0;
    let deconnexionEnCours = false;

    window.LCDP_suspendreRenouvellementPourDeconnexion = async () => {
      deconnexionEnCours = true;
      if (refreshPromiseEnCours) await refreshPromiseEnCours;
    };
    window.LCDP_reprendreRenouvellementApresEchecDeconnexion = () => { deconnexionEnCours = false; };
    window.LCDP_effacerEcheanceRenouvellementMembre = () => supprimerCookiePartage(COOKIE_SESSION_MEMBRE_NEXT_REFRESH);

    async function verifierSiNecessaire(options = {}) {
      if (deconnexionEnCours) return true;
      if (await window.LCDP_verifierExclusiviteCle?.() === false) return false;
      if (deconnexionEnCours) return true;
      const maintenant = Date.now();
      const verificationAvantFetch = options && options.avantFetch === true;

      if (document.visibilityState === "hidden") return true;

      if (refreshPromiseEnCours) {
        return await refreshPromiseEnCours;
      }

      if (!verificationAvantFetch && maintenant - dernierSignalActivite < 30000) {
        return true;
      }

      dernierSignalActivite = maintenant;

      const prochaineVerification = Number(lireCookie(COOKIE_SESSION_MEMBRE_NEXT_REFRESH) || "0");

      if (Number.isFinite(prochaineVerification) && prochaineVerification > maintenant) {
        return true;
      }

      refreshPromiseEnCours = (async () => {
        try {
          const reponse = await fetchNatif(nettoyerBaseUrl(WORKERS.connexionMembre) + "/session-refresh", {
            method: "GET",
            credentials: "include",
            cache: "no-store",
            headers: {
              "Accept": "application/json"
            }
          });

          const data = await reponse.json().catch(() => null);

          if (deconnexionEnCours) return true;
          if(data?.reason==="key_recovery"&&data.signalOnly===true){void window.LCDP_afficherInfractionRecovery?.();return false;}
          if (reponse.status === 401) {
            supprimerCookiePartage(COOKIE_SESSION_MEMBRE_NEXT_REFRESH);
            if(["key_in_use","account_recovery","session_replaced"].includes(data?.reason)){void window.LCDP_afficherCompteUtilise?.(data.reason);return false;}

            if (String(data?.reason || "") === "session_replaced") {
              await gererSessionRemplacee();
              return false;
            }

            window.LCDP_redirigerConnexionMembre("session-refresh", "inactive");
            return false;
          }

          if (!reponse.ok || !data || data.success !== true) {
            programmerProchaineVerificationSessionMembre(DELAI_REESSAI_REFRESH_ERREUR_SECONDES);
            return true;
          }

          programmerProchaineVerificationSessionMembre(
            nombreSecondesValide(data.nextRefreshInSeconds, DELAI_REESSAI_REFRESH_ERREUR_SECONDES)
          );

          return true;
        } catch (error) {
          console.error("Refresh session membre :", error);
          programmerProchaineVerificationSessionMembre(DELAI_REESSAI_REFRESH_ERREUR_SECONDES);
          return true;
        } finally {
          refreshPromiseEnCours = null;
        }
      })();

      return await refreshPromiseEnCours;
    }

    window.LCDP_verifierSessionMembreSiNecessaire = verifierSiNecessaire;
    installerVerificationSessionAvantFetch(fetchNatif, verifierSiNecessaire);

    ["pointerdown", "keydown", "touchstart", "scroll"].forEach((nomEvenement) => {
      window.addEventListener(nomEvenement, verifierSiNecessaire, { passive: true });
    });

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") {
        verifierSiNecessaire();
      }
    });

    window.addEventListener("pageshow", verifierSiNecessaire);

    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", verifierSiNecessaire, { once: true });
    } else {
      window.setTimeout(verifierSiNecessaire, 0);
    }
  }

  function installerVerificationSessionAvantFetch(fetchNatif, verifierSiNecessaire) {
    if (window.LCDP_verificationSessionAvantFetchInstallee === true) return;

    window.LCDP_verificationSessionAvantFetchInstallee = true;

    window.fetch = async function LCDP_fetchAvecVerificationSession(input, init) {
      if (requeteFetchDoitVerifierSessionMembre(input, init)) {
        await verifierSiNecessaire({ avantFetch: true });
        if(window.LCDP_etatTerminalCle){
          return new Response(JSON.stringify({success:false,reason:window.LCDP_etatTerminalCle,signalOnly:window.LCDP_etatTerminalCle==="key_recovery"}),{status:423,headers:{"Content-Type":"application/json"}});
        }
      }
      return fetchNatif(input, init);
    };
  }

  function requeteFetchDoitVerifierSessionMembre(input, init) {
    const credentials = String(
      (init && init.credentials) ||
      (typeof Request !== "undefined" && input instanceof Request ? input.credentials : "") ||
      ""
    ).toLowerCase();

    if (credentials !== "include") return false;

    let url;

    try {
      url = new URL(
        typeof input === "string" ? input : input && input.url ? input.url : "",
        window.location.href
      );
    } catch {
      return false;
    }

    if (url.href === nettoyerBaseUrl(WORKERS.connexionMembre) + "/session-refresh") {
      return false;
    }

    return url.hostname.endsWith("-api.lacleduparc.fr");
  }

  function programmerProchaineVerificationSessionMembre(delaiSecondes) {
    const delai = nombreSecondesValide(
      delaiSecondes,
      DELAI_REESSAI_REFRESH_ERREUR_SECONDES
    );
    const timestamp = Date.now() + delai * 1000;

    ecrireCookiePartage(
      COOKIE_SESSION_MEMBRE_NEXT_REFRESH,
      String(timestamp),
      delai +
        MARGE_COOKIE_PROCHAINE_VERIFICATION_SECONDES
    );
  }

  function lireRetourMembre() {
    return normaliserUrlRetourMembre(lireCookie(COOKIE_RETOUR_MEMBRE));
  }

  function effacerRetourMembre() {
    supprimerCookiePartage(COOKIE_RETOUR_MEMBRE);
  }

  function estUrlRetourMembreValide(value) {
    return Boolean(normaliserUrlRetourMembre(value));
  }

  function estPageMembreSansSession(value) {
    if (window.LCDP_PAGE_MEMBRE_SANS_SESSION === true) {
      return true;
    }

    let url;

    try {
      url = new URL(String(value || ""), window.location.href);
    } catch {
      return false;
    }

    return estCheminMembreSansSession(extraireCheminMembre(url));
  }

  function estCheminMembreSansSession(cheminMembre) {
    const cheminNormalise = String(cheminMembre || "").replace(/\/+$/, "");
    return CHEMINS_MEMBRE_SANS_SESSION.has(cheminNormalise);
  }

  function normaliserUrlRetourMembre(value) {
    const texte = String(value || "").trim();

    if (!texte) return "";

    let url;

    try {
      url = new URL(texte, window.location.href);
    } catch {
      return "";
    }

    const cheminMembre = extraireCheminMembre(url);

    if (!cheminMembre) return "";
    if (!cheminMembre.startsWith("/ESPACE-MEMBRE/")) return "";
    if (estCheminMembreSansSession(cheminMembre)) return "";
    if (cheminMembre === "/ESPACE-MEMBRE/accueil-membre.html") return "";
    if (cheminMembre === "/index.html" || cheminMembre === "/") return "";

    return url.href;
  }

  function estUrlDansSiteMembre(value) {
    let url;

    try {
      url = new URL(String(value || ""), window.location.href);
    } catch {
      return false;
    }

    return Boolean(extraireCheminMembre(url));
  }

  function extraireCheminMembre(url) {
    let baseMembre;

    try {
      baseMembre = new URL(active.membreBase);
    } catch {
      return "";
    }

    if (url.origin !== baseMembre.origin) return "";

    const basePath = baseMembre.pathname.replace(/\/+$/, "");
    let chemin = url.pathname;

    if (basePath) {
      if (chemin !== basePath && !chemin.startsWith(basePath + "/")) {
        return "";
      }

      chemin = chemin.slice(basePath.length) || "/";
    }

    return chemin || "/";
  }

  function ecrireCookiePartage(nom, valeur, maxAgeSecondes) {
    const attributs = attributsCookiePartage(maxAgeSecondes);
    document.cookie = nom + "=" + encodeURIComponent(valeur) + attributs;
  }

  function supprimerCookiePartage(nom) {
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    const domaine = attributDomaineCookie();

    document.cookie = nom + "=; Path=/; Max-Age=0; SameSite=Lax" + secure;

    if (domaine) {
      document.cookie = nom + "=; Path=/; Max-Age=0; SameSite=Lax" + secure + domaine;
    }
  }

  function attributsCookiePartage(maxAgeSecondes) {
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    const domaine = attributDomaineCookie();
    const maxAge = Number.isFinite(Number(maxAgeSecondes))
      ? "; Max-Age=" + String(Math.max(0, Math.floor(Number(maxAgeSecondes))))
      : "";

    return "; Path=/; SameSite=Lax" + secure + domaine + maxAge;
  }

  function attributDomaineCookie() {
    const hostname = window.location.hostname;

    if (hostname === "lacleduparc.fr" || hostname.endsWith(".lacleduparc.fr")) {
      return "; Domain=.lacleduparc.fr";
    }

    return "";
  }

  function lireCookie(nom) {
    const valeur = document.cookie
      .split(";")
      .map((cookie) => cookie.trim())
      .find((cookie) => cookie.startsWith(nom + "="))
      ?.split("=")
      .slice(1)
      .join("=") || "";

    try {
      return decodeURIComponent(valeur);
    } catch {
      return valeur;
    }
  }

  function nombreSecondesValide(value, defaut) {
    const nombre = Number(value);

    if (!Number.isFinite(nombre) || nombre <= 0) {
      return defaut;
    }

    return Math.floor(nombre);
  }

})();

/* Le chargeur CSS canonique réside dans OBJET/JSBASE, commun aux espaces.
   Les points d'entrée restent disponibles immédiatement et attendent sa résolution. */
(function () {
  "use strict";
  let chargementCommun = null;
  function assurerChargeurCommun() {
    if (window.LCDP_CSS_PROPRIETAIRES) return Promise.resolve(window.LCDP_CSS_PROPRIETAIRES);
    if (!chargementCommun) {
      chargementCommun = new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = window.SITE_CONFIG.objetUrl("/JSBASE/chargement-css-proprietaires.js?v=20261202-paiement-convergence-v1");
        script.onload = () => window.LCDP_CSS_PROPRIETAIRES
          ? resolve(window.LCDP_CSS_PROPRIETAIRES)
          : (script.remove(), reject(new Error("Chargeur CSS commun non initialisé.")));
        script.onerror = () => { script.remove(); reject(new Error("Chargeur CSS commun indisponible.")); };
        document.head.appendChild(script);
      }).catch(erreur => { chargementCommun = null; throw erreur; });
    }
    return chargementCommun;
  }
  if (!window.LCDP_CSS_PROPRIETAIRES) {
    window.LCDP_chargerCssProprietaireUneFois = href =>
      assurerChargeurCommun().then(api => api.chargerCssProprietaireUneFois(href));
    window.LCDP_chargerCssDialogueUneFois = href =>
      assurerChargeurCommun().then(api => api.chargerCssDialogueUneFois(href));
  }
})();
