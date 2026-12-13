(() => {
  "use strict";
  // Capturer puis effacer le secret avant le chargement de la configuration ou d'autres scripts.
  window.LCDP_PAGE_MEMBRE_SANS_SESSION=true;
  const parametres=new URLSearchParams(location.hash.slice(1));
  const cleReprise="lcdp-signature-parc:jeton";
  const tokenValide=t=>typeof t==="string"&&/^[0-9a-f]{64}$/.test(t);
  let jeton=parametres.get("token")||"";
  let parcoursArticles=parametres.get("mode")==="articles";
  function oublierReprise(){try{sessionStorage.removeItem(cleReprise);}catch(_){}}
  // Le secret reste limité à l'onglet. Aucun stockage durable ni paramètre d'URL.
  if(location.hash){
    oublierReprise();
    if(parcoursArticles&&tokenValide(jeton)){try{sessionStorage.setItem(cleReprise,jeton);}catch(_){}}
    history.replaceState(null,"",location.pathname+location.search);
  }else{
    try{const t=sessionStorage.getItem(cleReprise);if(tokenValide(t)){jeton=t;parcoursArticles=true;}}catch(_){}
  }
  const el=id=>document.getElementById("lcdp-signature-"+id);
  const statut=(message,erreur=false)=>{
    const cible=el("statut");
    cible.textContent=message;
    cible.hidden=!message;
    cible.setAttribute("role",erreur?"alert":"status");
    if(erreur&&el("articles").hidden)el("progression").hidden=true;
  };
  function afficherEntete(d,avecExpiration=true){
    el("titre").textContent="Convention réseau LCDP";
    const parc=String(d.parc||"").trim();
    if(parc){
      el("convention").textContent=nomParc(parc);
      el("convention").hidden=false;
    }
    const n=nature(d);
    el("sous-titre").textContent="Validation des "+n.texte;
    el("sous-titre").hidden=false;
    const expiration=el("expiration");
    expiration.hidden=!avecExpiration;
    if(!avecExpiration)el("progression").hidden=true;
    expiration.textContent=avecExpiration?"Module de révision accessible jusqu’au "+date(d.expire_le):"";
  }
  function nomParc(v){
    const nom=String(v||"").trim();
    if(!nom)return "Parc";
    const normalise=nom===nom.toLocaleUpperCase("fr-FR")
      ?nom.toLocaleLowerCase("fr-FR").replace(/(^|[\s-])\p{L}/gu,m=>m.toLocaleUpperCase("fr-FR"))
      :nom;
    return /^parc\b/i.test(normalise)?normalise:"Parc de "+normalise;
  }
  const date=v=>new Intl.DateTimeFormat("fr-FR",{dateStyle:"long",timeStyle:"short",timeZone:"Europe/Paris"}).format(new Date(v));
  let pdfUrl=null,chargement=false;
  function demanderConnexion(e){nettoyerPDF();el("document").hidden=true;el("articles").hidden=true;el("connexion").hidden=false;statut(e.message,true);}
  async function reprendre(){if(chargement)return;chargement=true;el("continuer").disabled=true;try{await init();el("connexion").hidden=true;}catch(e){if(e.auth)demanderConnexion(e);else{nettoyerPDF();el("document").hidden=true;el("articles").hidden=true;statut(e.message||"Signature indisponible.",true);}}finally{chargement=false;el("continuer").disabled=false;}}
  function nettoyerPDF(){if(pdfUrl){URL.revokeObjectURL(pdfUrl);pdfUrl=null;}}
  async function appel(action,body){
    const c=window.SITE_CONFIG||{};
    const api=String(c.workerConnexionParcUrl||c.WORKER_CONNEXION_PARC_URL||"").replace(/\/+$/,"");
    if(!api)throw Error("Service de signature indisponible.");
    const r=await fetch(api+(parcoursArticles?"/convention/validation":"/signature/"+action),{method:"POST",credentials:parcoursArticles?"omit":"include",cache:"no-store",referrerPolicy:"no-referrer",headers:{Accept:"application/json","Content-Type":"application/json"},body:JSON.stringify(parcoursArticles?{...body,action}:body),signal:AbortSignal.timeout(20000)});
    const d=await r.json().catch(()=>null);
    if(!r.ok||d?.success!==true){const e=Error(d?.message||"Service de signature indisponible.");e.auth=!parcoursArticles&&(r.status===401||r.status===403&&d?.reason==="compte_incorrect");e.conflit=d?.conflit===true;e.status=r.status;throw e;}
    return d;
  }
  async function chargerAccordeon(){
    const c=window.SITE_CONFIG;
    await new Promise((ok,ko)=>{const s=document.createElement("script");s.src=c.publicUrl("/ESPACE-PUBLIC/faq-accordeon.js");s.onload=ok;s.onerror=()=>ko(Error("Accordéon indisponible."));document.head.append(s);});
    if(typeof window.LCDP_FAQ?.afficher!=="function")throw Error("Accordéon indisponible.");
  }
  // Le conteneur FAQ conserve uniquement son rôle d’habillage.
  // Le contenu contractuel utilise la boîte de texte commune c032.
  function presenterLectureAccordeon(racine){
    for(const reponse of racine.querySelectorAll(".lcdp-faq__reponse")){
      const texte=document.createElement("div");
      texte.className="lcdp-boxtext__content";
      texte.setAttribute("data-lcdp-boxtext-content","");
      texte.append(...Array.from(reponse.childNodes));
      reponse.classList.remove("lcdp-boxtext__content","lcdp-editorial-copy");
      reponse.removeAttribute("data-lcdp-boxtext-content");
      reponse.replaceChildren(texte);
    }
  }
  function nature(d){
    const code=d.document_code||(!parcoursArticles?"convention-parc-cg":"");
    const types={
      "convention-parc-cg":{texte:"conditions générales",titre:"Conditions générales",court:"CG"},
      "convention-parc-cp":{texte:"conditions particulières",titre:"Conditions particulières",court:"CP"},
      "convention-parc-annexes":{texte:"annexes",titre:"Annexes",court:"Annexes"}
    };
    if(!Object.hasOwn(types,code))throw Error("Type de convention invalide.");
    return types[code];
  }
  function signe(d){
    const n=nature(d);
    nettoyerPDF();el("document").hidden=true;afficherEntete(d,false);
    statut("Votre acceptation des "+n.texte+" est enregistrée le "+date(d.signe_le)+". Le PDF reçu par e-mail constitue votre exemplaire du document.");
  }
  async function init(){
    if(!/^[0-9a-f]{64}$/.test(jeton)){statut("Lien de signature invalide. Ouvrez le lien personnel reçu par e-mail.",true);return;}
    let d;
    try{d=await appel("lire",{token:jeton});}
    catch(e){if(parcoursArticles&&[400,403,409].includes(e.status)){oublierReprise();throw Error(e.message+" Rouvrez le lien reçu par e-mail ou demandez un nouveau lien à La Clé du Parc.");}throw e;}
    if(parcoursArticles){await initialiserArticles(d);return;}
    if(d.statut==="signee"){signe(d);return;}
    const n=nature(d);
    afficherEntete(d);
    el("consentement").textContent="J’accepte les "+n.texte+" ci-dessous dont j’ai reçu un exemplaire PDF par mail.";
    if(d.statut!=="envoyee"||!Array.isArray(d.blocs)||!d.blocs.length||typeof d.pdf_base64!=="string"||!d.pdf_base64.length)throw Error("Document indisponible.");
    const bytes=Uint8Array.from(atob(d.pdf_base64),c=>c.charCodeAt(0));
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),x=>x.toString(16).padStart(2,"0")).join("");
    if(hash!==d.empreinte_pdf||new TextDecoder().decode(bytes.slice(0,5))!=="%PDF-")throw Error("Intégrité du PDF non confirmée. Signature indisponible.");
    if(typeof window.LCDP_FAQ?.afficher!=="function")await chargerAccordeon();
    nettoyerPDF();
    pdfUrl=URL.createObjectURL(new Blob([bytes],{type:"application/pdf"}));
    el("pdf").href=pdfUrl;el("pdf").download="LCDP_Convention réseau parc.pdf";
    el("reference").textContent=d.nom_version+" — "+d.idversion+(d.parc?" — "+d.parc:"");
    window.LCDP_FAQ.afficher(el("blocs"),d.blocs);
    presenterLectureAccordeon(el("blocs"));
    const bouton=el("accepter");
    bouton.onclick=async()=>{
      if(bouton.disabled)return;bouton.disabled=true;statut("Enregistrement de votre signature…");
      try {const resultat=await appel("signer",{token:jeton,idversion:d.idversion,empreinte_pdf:hash,confirmation:true});if(resultat.statut!=="signee")throw Error("Signature non confirmée.");signe(resultat);}
      catch(e){if(e.auth)demanderConnexion(e);else{statut(e.message||"Signature non confirmée. Vous pouvez réessayer.",true);bouton.disabled=false;}}
    };
    el("document").hidden=false;bouton.disabled=false;statut("");
  }

  // Les accords sont enregistrés exclusivement lors de la confirmation du récapitulatif.
  function bilanValidation(d){
    const n=nature(d),total=d.articles_total,acceptes=d.nombre_acceptes;
    if(!Number.isInteger(total)||total<1||total>80||!Number.isInteger(acceptes)||acceptes<0||acceptes>total||typeof d.convention_validee!=="boolean"||
      !["partielle","signee"].includes(d.statut)||(d.statut==="signee")!==(acceptes===total)||d.convention_validee&&d.statut!=="signee")throw Error("Bilan de validation non confirmé.");
    if(d.statut==="signee"&&!Number.isFinite(Date.parse(d.valide_le)))throw Error("Validation non confirmée.");
    const etat=acceptes===0?"ne sont\npas validées":acceptes===total?"sont\nvalidées":"sont\npartiellement validées";
    return {document:"Les "+n.texte+" "+etat+" ("+acceptes+" / "+total+").",convention:d.convention_validee?"Votre convention est validée.":"La convention est toujours en cours de validation."};
  }
  function signeArticles(d){
    const bilan=bilanValidation(d);
    oublierReprise();jeton="";
    afficherEntete(d,false);
    el("articles").hidden=true;
    el("document").hidden=true;
    el("connexion").hidden=true;
    statut("");
    el("confirmation-document").textContent=bilan.document;
    el("confirmation-convention").textContent=bilan.convention;
    el("page").inert=true;
    el("confirmation").hidden=false;
    el("fermer-confirmation").focus();
  }
  // Les accords reportés et toujours confirmés restent acquis, hors du parcours visible.
  // Le serveur reçoit néanmoins la liste intégrale des accords de cette proposition.
  function parcoursValidation(d){
    const confirmes=new Set(d.articles_acceptes);
    const reportes=new Set(d.articles_repris.filter(id=>confirmes.has(id)));
    const articles=d.articles.filter(a=>!reportes.has(a.id));
    const acceptes=new Set(articles.filter(a=>confirmes.has(a.id)).map(a=>a.id));
    return {reportes,articles,acceptes};
  }
  async function initialiserArticles(d){
    if(d.statut==="signee"){signeArticles(d);return;}
    function verifier(d){
      nature(d);
      if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(d.idversion||"")||!["envoyee","partielle"].includes(d.statut)||!Array.isArray(d.articles)||!d.articles.length||d.articles.length>80||!Number.isInteger(d.revision_reponse)||d.revision_reponse<0||!Number.isInteger(d.revision_document)||d.revision_document<1||!Array.isArray(d.articles_acceptes)||!Number.isFinite(Date.parse(d.expire_le)))throw Error("Proposition indisponible.");
      const ids=new Set();
      for(const a of d.articles){
        if(!a||typeof a.id!=="string"||! /^[a-z0-9-]{1,64}$/.test(a.id)||ids.has(a.id)||!["ajout","modification","suppression","deplacement","inchange"].includes(a.nature))throw Error("Articles inexploitable.");
        for(const x of [a.ancienne,a.nouvelle])if(x!==null&&(!x||x.id!==a.id||typeof x.titre!=="string"||typeof x.html!=="string"))throw Error("Contenu d’article indisponible.");
        // Un ajout par rapport à la référence validée peut déjà figurer dans une proposition remplacée.
        if(!a.ancienne&&!a.nouvelle||a.nature==="ajout"&&!a.nouvelle||a.nature==="suppression"&&(!a.ancienne||a.nouvelle)||["modification","deplacement","inchange"].includes(a.nature)&&(!a.ancienne||!a.nouvelle))throw Error("Comparaison indisponible.");
        ids.add(a.id);
      }
      if(new Set(d.articles_acceptes).size!==d.articles_acceptes.length||d.articles_acceptes.some(id=>!ids.has(id))||!Array.isArray(d.articles_repris)||new Set(d.articles_repris).size!==d.articles_repris.length||d.articles_repris.some(id=>!ids.has(id)))throw Error("Réponses ou accords reportés inexploitables.");
    }
    verifier(d);
    const composite=d.document_code==="convention-parc-annexes"&&d.type_dossier==="annexes_composites";
    if(composite&&!window.LCDP_ANNEXES_DOSSIER){
      await new Promise((ok,ko)=>{const s=document.createElement("script");s.src=window.SITE_CONFIG.objetUrl("/JSBASE/annexes-dossier.js");s.onload=()=>window.LCDP_ANNEXES_DOSSIER?ok():ko(Error("Dossier documentaire indisponible."));s.onerror=()=>ko(Error("Dossier documentaire indisponible."));document.head.append(s);});
    }
    const consulterPiece=(p,idversion)=>{
      const cfg=window.SITE_CONFIG||{};
      const editing=String(cfg.workerEditingAdminUrl||cfg.WORKER_EDITING_ADMIN_URL||"").replace(/\/+$/,"");
      return window.LCDP_ANNEXES_DOSSIER.appel(editing,{action:"piece",piece:p.id,idversion,token:jeton},"omit");
    };
    if(typeof window.LCDP_FAQ?.afficher!=="function")await chargerAccordeon();
    const zone=el("articles");
    el("document").hidden=true;zone.hidden=false;
    const elem=(tag,texte,classe)=>{const n=document.createElement(tag);if(texte!==undefined)n.textContent=texte;if(classe)n.className=classe;return n;};
    const bouton=(texte,action,primaire=false,secondaireColore=false)=>{
      const b=elem("button",texte,"lcdp-dialogue-ref__bouton "+(primaire?"lcdp-dialogue-ref__bouton--principal":secondaireColore?"lcdp-button-accueil-orange":"lcdp-dialogue-ref__bouton--secondaire"));
      b.type="button";b.addEventListener("click",action);return b;
    };
    const actionsHorizontales=()=>elem("div",undefined,"lcdp-dialogue-ref__actions lcdp-dialogue-ref__actions--choix");
    const rubrique=(titre,...paragraphes)=>{
      const section=elem("section",undefined,"lcdp-component lcdp-boxtext lcdp-tunnel-convention__bloc");
      const contenu=elem("div",undefined,"lcdp-boxtext__content lcdp-editorial-copy");
      contenu.append(...paragraphes.map(texte=>elem("p",texte)));
      section.append(elem("h2",titre,"lcdp-boxtext__title"),contenu);
      return section;
    };
    // Présentation uniquement : le texte et les identifiants contractuels restent inchangés.
    function presenterSignataire(contenu){
      if(!contenu)return;
      const phrase="Cette convention comprend";
      for(const p of contenu.querySelectorAll("p")){
        const parcours=document.createTreeWalker(p,NodeFilter.SHOW_TEXT);
        let noeud;
        while((noeud=parcours.nextNode())){
          const pos=noeud.textContent.indexOf(phrase);
          if(pos<0)continue;
          const avant=document.createRange();
          avant.selectNodeContents(p);avant.setEnd(noeud,pos);
          if(avant.toString().trim()){
            const suite=document.createRange();
            suite.setStart(noeud,pos);suite.setEnd(p,p.childNodes.length);
            const paragraphe=elem("p");
            paragraphe.append(suite.extractContents());
            p.after(paragraphe);
          }
          break;
        }
      }
    }
    const titreArticle=a=>a.id==="identite-contractuelle"?"SIGNATAIRE":a.nouvelle?.titre||a.ancienne?.titre||"Article";
    const libelles={modification:"Article modifié",suppression:"Suppression de l’article",deplacement:"Ordre de l’article modifié",inchange:"Article inchangé"};
    let index=-1,enCours=false,recapitulatifDejaOuvert=false;
    let {reportes,articles,acceptes}=parcoursValidation(d);
    function dernierePage(){
      // Les annexes composites nécessitent un accord rubrique par rubrique.
      // Les autres documents sont précochés au premier accès direct seulement.
      if(!composite&&!recapitulatifDejaOuvert)acceptes=new Set(articles.map(x=>x.id));
      allerEtape(articles.length);
    }
    function navigationLecture(suivant){
      const nav=actionsHorizontales();
      nav.append(bouton("Dernière page",dernierePage,false,true),bouton("Suivant",suivant,true));
      return nav;
    }
    async function sauvegarder(){
      if(enCours)return;
      enCours=true;
      const controles=[...zone.querySelectorAll("button,input")].map(x=>[x,x.disabled]);
      controles.forEach(([x])=>x.disabled=true);
      zone.setAttribute("aria-busy","true");
      statut("Enregistrement de votre validation…");
      try{
        const r=await appel("enregistrer",{token:jeton,idversion:d.idversion,revision_reponse:d.revision_reponse,articles_acceptes:d.articles.filter(a=>reportes.has(a.id)||acceptes.has(a.id)).map(a=>a.id)});
        if(r.idversion!==d.idversion||r.document_code!==d.document_code)throw Error("Révision de réponse non confirmée.");
        if(r.statut==="signee"){signeArticles(r);return;}
        verifier(r);
        if(r.statut!=="partielle"||r.revision_reponse!==d.revision_reponse+1)throw Error("Enregistrement partiel non confirmé.");
        signeArticles(r);
      }catch(e){
        statut((e.message||"Enregistrement non confirmé.")+" Les choix non confirmés ne sont pas garantis en base. Rechargez les choix enregistrés en cas de doute.",true);
        if(!zone.querySelector("[data-reprise-validation]")){
          const recharger=bouton("Recharger les choix enregistrés",reprendre);
          recharger.setAttribute("data-reprise-validation","");
          zone.append(recharger);
        }
      }finally{enCours=false;controles.forEach(([x,etat])=>x.disabled=etat);zone.removeAttribute("aria-busy");}
    }
    const libelleUnite=composite?"rubrique":"article";
    const information=texte=>elem("p",texte,"lcdp-text-muted");
    function allerEtape(etape){
      index=etape;
      afficher();
      const contenu=el("page").querySelector(".lcdp-site-main");
      contenu.scrollTop=0;
    }
    function afficherProgression(total){
      const etape=Math.min(total,Math.max(0,index+1));
      el("compteur").textContent=etape+" / "+total+" "+libelleUnite+(total===1?"":"s");
      const barre=el("barre");
      barre.max=total||1;barre.value=etape;barre.hidden=total===0;
      el("progression").hidden=false;
    }
    function afficherAccueil(){
      const introduction=composite
        ?["Consultez les rubriques et leurs pièces. Le PDF joint est une synthèse ; le dossier numérique constitue le support de validation.","Sur chaque rubrique, Suivant sélectionne la rubrique affichée. Dernière page ouvre le récapitulatif sans sélectionner les rubriques non validées. Confirmez vos accords sur la dernière page."]
        :["Le PDF joint au mail contient l’intégralité de la proposition. Parcourez les articles ou accédez directement à la dernière page.","Sur chaque article, Suivant sélectionne l’article affiché. Dernière page ouvre le récapitulatif. Vérifiez les articles cochés, décochez ceux que vous ne souhaitez pas accepter, puis validez. Seules les évolutions nécessitent un nouvel accord."];
      const modalites=rubrique("Modalités de validation",...introduction);
      const texte=modalites.querySelector(".lcdp-boxtext__content");
      texte.classList.remove("lcdp-editorial-copy");

      zone.append(modalites);
      if(reportes.size)zone.append(information("Les accords antérieurs toujours valides sont conservés sans nouvelle validation."));
      if(d.revision_reponse>0)zone.append(information("Vos réponses précédemment enregistrées sont reprises."));
      zone.append(navigationLecture(()=>allerEtape(0)));
    }
    function afficherVersions(a){
      const titre=a.id==="identite-contractuelle"?"SIGNATAIRE":titreArticle(a);
      zone.append(elem("h2",titre,"lcdp-boxtext__title"));
      const accord=elem("div",undefined,"lcdp-tunnel-convention__versions");
      zone.append(accord);
      const versions=[];
      if(a.ancienne)versions.push({id:"ancienne",titre:"Ancienne version",html:a.ancienne.html,bloc:a.ancienne});
      if(a.nouvelle)versions.push({id:"nouvelle",titre:"Nouvelle version",html:a.nouvelle.html,bloc:a.nouvelle});
      window.LCDP_FAQ.afficher(accord,versions,{ouvrirId:"nouvelle",ouvrirPremier:false});
      presenterLectureAccordeon(accord);
      const boites=Array.from(accord.querySelectorAll(".lcdp-faq__item"));
      boites.forEach((boite,i)=>{
        const version=versions[i];
        if(!version)return;
        boite.setAttribute("data-lcdp-version",version.id);
        const reponse=boite.querySelector(".lcdp-faq__reponse");
        if(a.id==="identite-contractuelle")presenterSignataire(reponse);
        else if(version.bloc.titre&&version.bloc.titre!==titre){
          reponse?.querySelector(".lcdp-boxtext__content")?.prepend(elem("p",version.bloc.titre,"lcdp-text-strong-left"));
        }
      });
      if(!a.ancienne)accord.prepend(elem("p","Ancienne version — aucune version antérieure","lcdp-tunnel-convention__indisponible"));
      if(!a.nouvelle)accord.append(elem("p","Nouvelle version — article supprimé","lcdp-tunnel-convention__indisponible"));
    }
    function afficherArticle(a){
      if(a.nature!=="ajout")zone.append(information(composite?libelles[a.nature].replace(/article/gi,"rubrique"):libelles[a.nature]));
      if(a.nature==="suppression")zone.append(information("Votre accord porte sur la suppression de cette disposition de la convention."));
      afficherVersions(a);
      if(composite){
        for(const [bloc,idversion,titre] of [[a.nouvelle,d.idversion,"Pièces de la nouvelle révision"],[a.ancienne,d.precedent_id,"Pièces de la révision précédente"]]){
          if(!Array.isArray(bloc?.pieces)||!bloc.pieces.length)continue;
          const liste=elem("section",undefined,"lcdp-component lcdp-boxtext lcdp-tunnel-convention__bloc");
          liste.append(elem("h3",titre));
          window.LCDP_ANNEXES_DOSSIER.listePieces(liste,bloc.pieces,p=>consulterPiece(p,idversion));
          zone.append(liste);
        }
      }
      zone.append(navigationLecture(()=>{acceptes.add(a.id);allerEtape(index+1);}));
    }
    function afficherRecapitulatif(total){
      recapitulatifDejaOuvert=true;
      zone.append(rubrique("Dernière page — Récapitulatif",composite?"Vérifiez les rubriques cochées. Décochez celles que vous ne souhaitez pas accepter, puis validez.":"Vérifiez les articles cochés. Décochez ceux que vous ne souhaitez pas accepter, puis validez. Une validation partielle ne valide pas le document."));
      if(total===0){
        zone.replaceChildren(rubrique("Confirmation","Tous les accords nécessaires sont déjà enregistrés et reportés. Aucun article ne nécessite de nouvelle acceptation. Confirmez pour enregistrer la validation intégrale de cette proposition."));
        const nav=actionsHorizontales();
        nav.append(bouton("Valider",sauvegarder,true));zone.append(nav);
        return;
      }
      const decompte=information("");decompte.setAttribute("role","status");
      const maj=()=>{
        decompte.textContent=acceptes.size+" / "+total+" "+libelleUnite+(total===1?"":"s")+(composite?" sélectionnée":" sélectionné")+(total===1?"":"s")+". "+(acceptes.size===total?"L’enregistrement valide intégralement ce document.":"L’enregistrement conserve une validation partielle.");
      };
      const liste=elem("div",undefined,"lcdp-tunnel-convention__liste");
      liste.setAttribute("role","list");
      for(const [position,a] of articles.entries()){
        const li=elem("div",undefined,"lcdp-tunnel-convention__choix"),label=elem("label",undefined,"lcdp-box-champ-formulaire__checkbox-line"),c=elem("input");
        const repere=elem("span",String(position+1).padStart(2,"0"),"lcdp-tunnel-convention__repere");
        li.setAttribute("role","listitem");
        c.type="checkbox";c.checked=acceptes.has(a.id);if(composite&&!c.checked)c.disabled=true;
        const texteEtat=()=>!c.checked?"Non accepté":a.nature==="suppression"?"Suppression acceptée":"Accepté";
        const etat=elem("span"," — "+texteEtat(),"lcdp-tunnel-convention__etat");
        c.addEventListener("change",()=>{if(c.checked)acceptes.add(a.id);else{acceptes.delete(a.id);if(composite)c.disabled=true;}etat.textContent=" — "+texteEtat();maj();});
        const libelle=elem("span",titreArticle(a)+(a.nature==="ajout"?"":" ("+libelles[a.nature]+")"));
        libelle.append(etat);label.append(repere,c,libelle);
        li.append(label);liste.append(li);
      }
      const synthese=elem("section",undefined,"lcdp-component lcdp-boxtext lcdp-tunnel-convention__bloc");
      const contenuSynthese=elem("div",undefined,"lcdp-boxtext__content lcdp-editorial-copy");
      contenuSynthese.append(liste,decompte);
      synthese.append(elem("h2",composite?"Rubriques soumises à validation":"Articles soumis à validation","lcdp-boxtext__title"),contenuSynthese);
      zone.append(synthese);
      maj();
      const nav=actionsHorizontales();
      nav.append(bouton("Revenir au début",()=>allerEtape(-1),false,true),bouton("Valider",sauvegarder,true));
      zone.append(nav);
    }
    function afficher(){
      zone.replaceChildren();
      const total=articles.length;
      afficherEntete(d);
      afficherProgression(total);
      if(total===0)afficherRecapitulatif(total);
      else if(index===-1)afficherAccueil();
      else if(index<total)afficherArticle(articles[index]);
      else afficherRecapitulatif(total);
    }
    afficher();
    statut("");
  }
  window.addEventListener("pagehide",e=>{if(!e.persisted)nettoyerPDF();});
  async function chargerEnteteTunnel(){
    const slot=el("entete-slot");
    const cfg=window.SITE_CONFIG;
    const r=await fetch(cfg.objetUrl("/HTMLBASE/01-entete-tunnel-convention.html"),{
      credentials:"omit",cache:"no-cache",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(15000)
    });
    if(!r.ok)throw Error("En-tête de convention indisponible.");
    const tpl=document.createElement("template");
    tpl.innerHTML=(await r.text()).trim();
    if(!tpl.content.querySelector(".lcdp-entete-tunnel-convention"))throw Error("En-tête de convention invalide.");
    for(const id of ["titre","convention","sous-titre","expiration","statut"]){
      if(!tpl.content.querySelector("#lcdp-signature-"+id))throw Error("En-tête de convention incomplet.");
    }
    const logo=tpl.content.querySelector(".lcdp-entete-tunnel-convention__logo");
    if(logo)logo.src=cfg.objetUrl("/IMAG/LOGO/logo-bouton-navigation-parc.svg");
    tpl.content.querySelector("#lcdp-signature-titre").textContent="Convention réseau LCDP";
    slot.prepend(tpl.content);
  }
  document.addEventListener("DOMContentLoaded",async()=>{
    const page=el("page"),attente=document.getElementById("lcdp-attente-arrivee");
    try{
      if(!window.LCDP_parcaStyles)throw Error("Ressources de présentation indisponibles.");
      await Promise.all([window.LCDP_parcaStyles,chargerEnteteTunnel()]);
    }catch(e){
      attente.replaceChildren(document.createTextNode("Affichage indisponible. Actualisez la page."));
      attente.setAttribute("role","alert");attente.removeAttribute("aria-label");return;
    }
    el("continuer").addEventListener("click",reprendre);
    el("fermer-confirmation").addEventListener("click",()=>location.replace(window.SITE_CONFIG.parcUrl("/ESPACE-PARC/mes-informations-parc.html")));
    el("confirmation").addEventListener("keydown",e=>{
      if(e.key==="Tab"){e.preventDefault();el("fermer-confirmation").focus();}
    });
    window.addEventListener("focus",()=>{if(!el("connexion").hidden)reprendre();});
    try{await reprendre();}finally{
      page.hidden=false;page.inert=!el("confirmation").hidden;page.classList.remove("lcdp-hidden");attente.hidden=true;
      if(!el("confirmation").hidden)el("fermer-confirmation").focus();
    }
  },{once:true});
})();