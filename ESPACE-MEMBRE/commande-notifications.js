/* Notifications de commande : une incohérence financière peut aussi renvoyer HTTP 409. */
(() => {
  'use strict';
  const codesInformation=new Set(['DATE_INCOMPATIBLE','INCLUSION_REQUISE','MOIS_GUIDE','SOUSCRIPTION_FERMEE','DATE_J1','RESERVATION_J_PLUS_UN','PAIEMENT_DEJA_EN_COURS','PANIER_DEJA_OUVERT','ABONNEMENT_IMPAYE','COMPTE_NON_AUTORISE','DA_INVALIDE','ABONNEMENT_INACTIF','FORMULE_NON_AUTORISEE','RETENUE_EXPIREE','COMMANDE_EXPIREE','PANIER_NON_PRET',"CODE_BIENFAITEUR_INCONNU","CODE_BIENFAITEUR_INACTIF","INVITATION_BIENFAITEUR","HORIZON_DEJA_ACCESSIBLE","ABONNEMENT_ABSENT","HORS_K2","DEJA_COUVERT","COMPTE_SUSPENDU","COMPTE_INDISPONIBLE","BON_BIENFAITEUR_REQUIS","BIENFAITEUR_MODE","DELAI_REPRISE_INSUFFISANT","DFA_DA_INVALIDE","DFA_IDENTITE_INCOMPLETE"]);
  const messagesInformation=new Set(['Ce panier n’accepte plus de nouveaux accès.','Cette plage a déjà commencé.','Cette plage est fermée dans ce parc.','Les accès requis pour ce mois sont déjà sélectionnés.','Un accès est déjà prévu sur cette plage.','Ce panier ne peut plus être modifié.','Ce panier ne peut plus être annulé.','Commande clôturée.','Paiement échelonné indisponible.','Échéancier non choisi.','Les quatre confirmations et les informations du bénéficiaire sont requises.',"État civil invalide.","Nom et prénom invalides.","Cette formule n’est pas disponible à la souscription actuellement.","Date de début invalide.","Le 1J doit débuter entre aujourd’hui et la fin de M+2.","Cette date de début n’est pas autorisée pour cette formule.","Sélection ou engagement bienfaiteur invalide.","Le membre bienfaiteur règle en une fois.","Cette dotation est intégrée à une commande bienfaiteur.","Délai de paiement insuffisant.","Cette dotation est gérée par la commande bienfaiteur.","Une dotation est déjà en cours dans votre commande bienfaiteur. Reprenez cette commande.","Choisissez un montant entre 10 € et 150 €.","Cette dotation ne peut plus être réglée séparément.","Reprenez cette opération depuis votre commande bienfaiteur."]);
  const codesBancaires=new Set(['card_declined','expired_card','incorrect_cvc','incorrect_number','invalid_cvc','invalid_number','invalid_expiry_month','invalid_expiry_year','incorrect_zip','insufficient_funds','authentication_required','payment_intent_authentication_failure','invalid_email','email_invalid']);
  function profilServeur(reponse,data){
    if(!data||![400,401,403,404,409,410,422,429].includes(reponse?.status))return 'erreur';
    if(reponse.status===401||reponse.status===429)return 'information';
    return codesInformation.has(data.code)||messagesInformation.has(String(data.message||'').trim())?'information':'erreur';
  }
  // Les noms des moteurs restent internes, même dans les réponses des services.
  const nomMoteur=/\b(?:abo[\s_‐‑–—-]*r[eé][sz]a|r[eé][sz]a[\s_‐‑–—-]*abo|r[eé][sz]abo)\b/iu;
  const messagePanier='Un panier est déjà en cours sur votre compte.\nReprenez-le ou annulez-le.';
  function textePublic(message,code){
    const texte=String(message??'');
    if(code==='PANIER_DEJA_OUVERT'||(nomMoteur.test(texte)&&/\bpanier\b/iu.test(texte)&&/d[eé]j[aà]/iu.test(texte)&&/ouvert|en cours/iu.test(texte)))return messagePanier;
    if(!nomMoteur.test(texte))return texte;
    if(/indisponible|introuvable|incompl[eè]t|raccord[eé]|structure|wrapper|tunnel/iu.test(texte))return 'La commande est momentanément indisponible.';
    return texte.replace(new RegExp(nomMoteur.source,'giu'),'de commande').replace(/\bde commande de commande\b/giu,'de commande');
  }
  function rendreMessage(element,message){
    const lignes=textePublic(message).split(/\r?\n/);
    element.replaceChildren(...lignes.flatMap((ligne,index)=>index?[document.createElement('br'),document.createTextNode(ligne)]:[document.createTextNode(ligne)]));
  }
  function erreurServeur(reponse,data,message){
    const texte=String(message||data?.message||'Le service est momentanément indisponible.');
    const libelle=textePublic(texte,data?.code).replace(/Une DA validée est nécessaire/gi,'Un DA valide est nécessaire');
    return Object.assign(new Error(libelle),{profil:profilServeur(reponse,data),code:data?.code});
  }
  function information(message){return Object.assign(new Error(textePublic(message)),{profil:'information'});}
  function profilStripe(erreur){return ['card_error','validation_error'].includes(erreur?.type)||codesBancaires.has(erreur?.code)?'information':'erreur';}
  async function notifier(message,profil='erreur',secours=null){
    message=textePublic(message);
    const avant=document.activeElement,cfg=window.SITE_CONFIG||{};
    const chemin='/HTMLBASE/02-dialogue-reference-'+profil+'.html';
    const url=typeof window.LCDP_urlObjet==='function'?window.LCDP_urlObjet(chemin):typeof cfg.objetUrl==='function'?cfg.objetUrl(chemin):'https://lacleduparc.fr/OBJET'+chemin;
    let hote,etats=[];
    try{
      const rep=await fetch(url,{cache:'no-cache',credentials:'omit'});
      if(!rep.ok)throw Error('Dialogue indisponible');
      const template=document.createElement('template');template.innerHTML=(await rep.text()).trim();
      const dialogue=template.content.querySelector('[data-lcdp-dialogue-reference="'+profil+'"]');
      const titre=dialogue?.querySelector('[data-lcdp-dialogue-titre]'),texte=dialogue?.querySelector('[data-lcdp-dialogue-message]');
      const bouton=dialogue?.querySelector('[data-lcdp-dialogue-action="'+(profil==='information'?'compris':'fermer')+'"]');
      if(!titre||!texte||!bouton)throw Error('Structure du dialogue indisponible');
      titre.textContent=profil==='information'?'Information':'Erreur';rendreMessage(texte,message);bouton.textContent='Fermer';
      dialogue.classList.add('lcdp-boite-dialogue--superposee');
      hote=document.createElement('div');hote.append(dialogue);
      const wrapper=(document.querySelector(".lcdp-app-wrapper") || document.querySelector(".lcdp-site-page"));
      if(!wrapper)throw Error('Wrapper de dialogue indisponible');
      dialogue.dataset.lcdpDialogueContext='conteneur';
      etats=Array.from(wrapper.children).map(e=>[e,e.inert]);
      etats.forEach(([e])=>{e.inert=true;});wrapper.append(hote);
      await new Promise(resolve=>{
        const clavier=event=>{if(event.key==='Tab'){event.preventDefault();bouton.focus({preventScroll:true});}};
        const fermer=()=>{document.removeEventListener('keydown',clavier,true);resolve();};
        bouton.addEventListener('click',fermer,{once:true});
        document.addEventListener('keydown',clavier,true);
        titre.tabIndex=-1;titre.focus({preventScroll:true});
      });
    }catch(e){if(typeof secours==='function')secours(message,profil);else window.alert(message);}
    finally{hote?.remove();etats.forEach(([e,inert])=>{e.inert=inert;});if(avant?.isConnected&&!avant.disabled)avant.focus();}
  }
  window.LCDP_notificationsCommande=Object.freeze({profilServeur,erreurServeur,information,profilStripe,notifier,textePublic,rendreMessage});
})();
