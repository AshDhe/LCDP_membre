/* DFA — même Checkout Elements et même apparence que paiement-stripe-membre.js. */
(() => {
  'use strict';
  const iddfa=new URLSearchParams(location.search).get('iddfa')||'';
  const config=window.SITE_CONFIG||{};
  const origine=window.LCDP_origineCommande;
  const source=origine.lire()||{origine:'boutique',vue:'versement'};
  if(origine.rafraichissement()&&!new URLSearchParams(location.search).has('redirect_status')){origine.quitter(source);return;}
  const endpoint=String(config.workerDfaUrl||config.WORKER_DFA_URL||(typeof config.apiUrl==='function'?config.apiUrl('dfa-api'):'')).replace(/\/+$/,'');
  const el=id=>document.getElementById(id),bouton=el('bouton-payer'),erreur=el('paiement-erreur');
  const retour=()=>location.assign(origine.transmettre('./dfa-membre.html?iddfa='+encodeURIComponent(iddfa)+'&retour=verification',source));
  const logoUrl=typeof window.LCDP_urlObjet==='function'?window.LCDP_urlObjet('/IMAG/LOGO/logo-bouton-navigation-76.webp'):'';
  if(logoUrl){const logo=el('logo-lcdp');logo.addEventListener('load',()=>{logo.hidden=false;el('logo-attente').hidden=true;},{once:true});logo.src=logoUrl;}
  const notifications=window.LCDP_notificationsCommande;
  function afficherErreur(message,profil='erreur'){
    erreur.textContent=message||'Paiement indisponible.';
    erreur.classList.toggle('lcdp-stripe__erreur',profil==='erreur');
    erreur.classList.toggle('lcdp-box-formulaire__note',profil==='information');
    erreur.setAttribute('role',profil==='information'?'status':'alert');erreur.hidden=false;
  }
  const retourBancaire=(message,profil='erreur')=>notifications.notifier(message||'Paiement indisponible.',profil,afficherErreur);
  el('dfa-abandon').addEventListener('click',()=>origine.quitter(source));
  async function demarrer(){
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(iddfa)||!endpoint)throw Error('Référence DFA indisponible.');
    const r=await fetch(endpoint+'/elements-session?iddfa='+encodeURIComponent(iddfa),{credentials:'include',cache:'no-store',headers:{Accept:'application/json'}});
    const d=await r.json().catch(()=>null);if(!r.ok||!d?.ok)throw notifications.erreurServeur(r,d,d?.message||'Impossible de charger le règlement.');if(d.operation?.iddfa!==iddfa)throw Error('Référence de dotation non confirmée.');
    el('numero-commande').textContent=d.operation.reference;
    el('description-commande').textContent='Dotation financière annuelle — La Clé du Parc';
    const clePublique = typeof d.publishableKey === 'string' ? d.publishableKey.trim() : '';
    const secretSession = typeof d.clientSecret === 'string' ? d.clientSecret : '';
    const modeCle = clePublique.startsWith('pk_test_') ? 'test' :
      clePublique.startsWith('pk_live_') ? 'live' : '';
    const modeSession = secretSession.startsWith('cs_test_') ? 'test' :
      secretSession.startsWith('cs_live_') ? 'live' : '';
    if (!modeCle || !modeSession || modeCle !== modeSession ||
        !secretSession.includes('_secret_'))
      throw new Error('Les paramètres Stripe de la session ne correspondent pas au même environnement.');
    if (typeof window.Stripe !== 'function') throw new Error('Le service sécurisé Stripe ne s’est pas chargé.');
    el('environnement-test').hidden = !d.publishableKey.startsWith('pk_test_');
    const stripe = window.Stripe(d.publishableKey, {locale:'fr'});
    const checkout = stripe.initCheckoutElementsSdk({
      clientSecret:d.clientSecret,
      elementsOptions:{appearance:{theme:'stripe', variables:{
        colorPrimary:'#4b6333', colorText:'#292524', colorBackground:'#ffffff',
        colorDanger:'#be123c', borderRadius:'12px', fontSizeBase:'16px',
        fontFamily:'system-ui, -apple-system, Segoe UI, sans-serif'
      }}}
    });
    const loaded = await checkout.loadActions();
    if (loaded.type !== 'success') throw new Error(loaded.error?.message || 'Impossible de préparer le paiement.');
    const actions = loaded.actions;
    const montantStripe = actions.getSession()?.total?.total?.amount;
    if (!montantStripe) throw new Error('Montant Stripe indisponible.');
    // Présentation uniquement : le montant et la session Stripe restent inchangés.
    const montantAffiche = montantStripe.replace(/([0-9]),00(?=\s*€(?:\s|$))/u, '$1');
    el('montant-commande').textContent = montantAffiche;
    bouton.querySelector('[data-lcdp-montant-payer]').textContent = montantAffiche;
    checkout.createPaymentElement({layout:{type:'accordion'}}).mount('#stripe-payment-element');

    const email=el('email-paiement');
    const emailSession=()=>String(actions.getSession()?.email||'').trim();
    email.value=emailSession()||String(d.emailMembre||'').trim();
    if(!email.validity.valid)throw notifications.information('Vérifiez l’adresse e-mail de votre compte membre avant de poursuivre.');
    let emailPret=Boolean(emailSession());
    const synchroniser=()=>{bouton.disabled=!emailPret||!actions.getSession()?.canConfirm;};
    checkout.on('change',synchroniser);
    // Une session déjà associée à un client ou à un email ne doit pas être modifiée.
    if(!emailPret){
      const emailResultat=await actions.updateEmail(email.value.trim());
      if(emailResultat.type==='error'){
        if(!emailSession())throw Object.assign(Error(emailResultat.error?.message||'Adresse du compte indisponible.'),{profil:notifications.profilStripe(emailResultat.error)});
      }
      emailPret=true;
    }
    synchroniser();
    el('paiement-formulaire').addEventListener('submit',async event=>{
      event.preventDefault();if(bouton.disabled)return;bouton.disabled=true;erreur.hidden=true;
      try{const resultat=await actions.confirm();if(resultat.type==='error'){await retourBancaire(resultat.error?.message||'Le paiement n’est pas confirmé.',notifications.profilStripe(resultat.error));synchroniser();}else retour();}
      catch(e){await retourBancaire(e.message,e?.profil);synchroniser();}
    });
  }
  demarrer().catch(async e=>{bouton.disabled=true;await retourBancaire(e.message,e?.profil);});
})();