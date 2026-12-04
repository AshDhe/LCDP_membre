/* LCDP — Stripe Checkout Elements. Le Worker reste seul responsable des montants et de la confirmation. */
(() => {
  'use strict';
  const idpanier = new URLSearchParams(location.search).get('idpanier') || '';
  const config = window.SITE_CONFIG || {};
  const origine=window.LCDP_origineCommande;
  const source=origine.lire();
  // Une actualisation du paiement conserve la même commande et sa session serveur.
  document.getElementById('commande-abandon')?.addEventListener('click',()=>{if(!origine.quitter(source))location.replace('./reserver-membre.html');});
  const endpoint = String(config.workerPaiementUrl || config.WORKER_PAIEMENT_URL ||
    (typeof config.apiUrl === 'function' ? config.apiUrl('paiement-api') : 'https://paiement-api.lacleduparc.fr')).replace(/\/+$/, '');
  const el = id => document.getElementById(id);
  const bouton = el('bouton-payer');
  const erreur = el('paiement-erreur');
  const fmtEuro = new Intl.NumberFormat('fr-FR', {style:'currency', currency:'EUR'});
  async function monterBandeauMembre() {
    const url = typeof config.membreUrl === 'function'
      ? config.membreUrl('/ESPACE-MEMBRE/box-bandeau-nav-membre.html')
      : new URL('./box-bandeau-nav-membre.html',location.href).href;
    const r=await fetch(url,{cache:'no-cache'});
    if(!r.ok)throw new Error('Bandeau membre indisponible.');
    const doc=new DOMParser().parseFromString(await r.text(),'text/html');
    const modele=doc.querySelector('[data-lcdp-box-bandeau-nav]');
    if(!modele)throw new Error('Bandeau membre incomplet.');
    const bandeau=modele.cloneNode(true);
    bandeau.querySelector('[data-lcdp-burger-slot]')?.remove();
    const lien=bandeau.querySelector('.lcdp-box-bandeau-nav__logo-link');
    const logo=lien?.querySelector('[data-site-src]');
    if(!lien||!logo)throw new Error('Identité du bandeau membre indisponible.');
    logo.src=window.LCDP_urlObjet(logo.getAttribute('data-site-src').replace(/^\/OBJET/,''));
    const identite=document.createElement('div');
    identite.className=lien.className;
    identite.append(...lien.childNodes);
    lien.replaceWith(identite);
    el('paiement-bandeau-slot').replaceChildren(bandeau);
  }
  monterBandeauMembre().catch(e=>console.error('Bandeau membre :',e));
  function afficherErreur(message) { erreur.textContent = message || 'Paiement indisponible.'; erreur.hidden = false; }
  function retirerErreur() { erreur.hidden = true; erreur.textContent = ''; }
  const boutonReprise = el('reprendre-paiement');
  async function proposerRepriseSessionExpiree(code) {
    // Seul le serveur décide si la session expirée peut être renouvelée.
    // Aucun diagnostic annexe ne doit masquer le bouton de reprise :
    // /valider vérifie la commande et la preuve d'expiration Stripe.
    if (!['STRIPE_REFERENCES','SESSION_INDISPONIBLE'].includes(String(code || ''))) return false;
    boutonReprise.hidden = false;
    erreur.textContent = 'La session bancaire est indisponible ou expirée. Vous pouvez reprendre le paiement de cette commande ; le serveur vérifiera qu’aucun paiement n’a été réalisé.';
    erreur.hidden = false;
    boutonReprise.addEventListener('click', async () => {
      if (boutonReprise.disabled) return;
      boutonReprise.disabled = true;
      boutonReprise.textContent = 'Reprise du paiement…';
      try {
        const reprise = await fetch(endpoint + '/valider', {
          method:'POST', credentials:'include', cache:'no-store',
          headers:{Accept:'application/json','Content-Type':'application/json'},
          body:JSON.stringify({idpanier,echeancier:'comptant'})
        });
        const data = await reprise.json().catch(() => null);
        if (!reprise.ok || !data?.ok ||
            (data.commande?.idpanier && data.commande.idpanier !== idpanier))
          throw new Error(data?.message || 'Impossible de reprendre la session de paiement.');
        if (data.commande?.statut === 'paye') {
          location.assign(origine.transmettre('./reserver-membre.html?paiement=retour&retour=verification&idpanier=' + encodeURIComponent(idpanier),source));
          return;
        }
        const cible = data.paymentPageUrl || data.checkoutUrl;
        if (!cible) throw new Error('La nouvelle session bancaire est indisponible.');
        const destination = new URL(cible, location.href);
        if (destination.origin !== location.origin ||
            destination.pathname !== new URL('./paiement-stripe-membre.html', location.href).pathname ||
            destination.searchParams.get('idpanier') !== idpanier)
          throw new Error('Adresse de reprise inattendue.');
        location.assign(origine.transmettre(destination.href,source));
      } catch (e) {
        afficherErreur(e.message || 'Impossible de reprendre le paiement.');
        boutonReprise.disabled = false;
        boutonReprise.textContent = 'Reprendre le paiement';
      }
    }, {once:false});
    return true;
  }
  async function demarrer() {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idpanier))
      throw new Error('Référence de commande invalide. Retournez au planning.');
    const reponse = await fetch(endpoint + '/elements-session?idpanier=' + encodeURIComponent(idpanier), {
      method:'GET', cache:'no-store', credentials:'include', headers:{Accept:'application/json'}
    });
    const d = await reponse.json().catch(() => null);
    if (d?.numeroCommande) el('numero-commande').textContent = d.numeroCommande;
    if (typeof d?.montantEcheanceTtc === 'number')
      el('montant-commande').textContent = fmtEuro.format(d.montantEcheanceTtc);
    if (!reponse.ok || !d?.ok) {
      const reprisePossible = await proposerRepriseSessionExpiree(d?.code).catch(() => false);
      if (reprisePossible) return;
      throw new Error(d?.message || 'Impossible de charger la commande.');
    }
    // Ne pas rejeter les identifiants Stripe sur un alphabet supposé.
    // Le Worker a déjà contrôlé le statut, le montant, la devise et les références.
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
    if (typeof d.numeroCommande !== 'string' || !d.numeroCommande.trim())
      throw new Error('Numéro de commande indisponible.');
    if (Number(d.dfaCentimes)===15000) {
      document.body.setAttribute('data-lcdp-paiement-bienfaiteur','');
      el('paiement-titre').textContent = 'Membre bienfaiteur';
      el('paiement-sous-titre').hidden = false;
    }
    const stripe = window.Stripe(d.publishableKey, {locale:'fr'});
    const checkout = stripe.initCheckoutElementsSdk({
      clientSecret:d.clientSecret,
      elementsOptions:{appearance:{theme:'stripe', variables:{
        colorPrimary:'#4b6333', colorText:'#292524', colorBackground:'#ffffff',
        colorDanger:'#be123c', borderRadius:'12px',
        fontSizeBase:window.matchMedia('(hover: none) and (pointer: coarse)').matches?'16px':'14px',
        spacingUnit:'3px',
        fontFamily:'system-ui, -apple-system, Segoe UI, sans-serif'
      }}}
    });
    const loaded = await checkout.loadActions();
    if (loaded.type !== 'success') throw new Error(loaded.error?.message || 'Impossible de préparer le paiement.');
    const actions = loaded.actions;
    const montantStripe = actions.getSession()?.total?.total?.amount;
    if (!montantStripe) throw new Error('Montant Stripe indisponible.');
    const montantAffiche = montantStripe.replace(/([0-9]),00(?=\s*€(?:\s|$))/u, '$1');
    el('montant-commande').textContent = montantAffiche;
    bouton.setAttribute('aria-label', 'Payez ma commande — ' + montantAffiche);
    checkout.createPaymentElement({layout:{type:'accordion'}}).mount('#stripe-payment-element');
    const email = el('email-paiement');
    const emailCompte = typeof d.emailMembre === 'string' ? d.emailMembre.trim() : '';
    if (emailCompte) email.value = emailCompte;
    if (!email.validity.valid) {
      // L'email est absent ou invalide : afficher seulement alors la saisie de secours.
      email.hidden = false;
      const etiquette = document.querySelector('label[for="email-paiement"]');
      if (etiquette) etiquette.hidden = false;
    }
    const synchroniser = () => {
      bouton.disabled = !email.validity.valid || !actions.getSession()?.canConfirm;
    };
    email.addEventListener('input', synchroniser);
    checkout.on('change', synchroniser);
    // Le compte membre possède déjà un email validé. Stripe doit le recevoir
    // AVANT que canConfirm puisse devenir true, et non au clic sur le bouton.
    if (emailCompte && email.validity.valid) {
      const synchronisationEmail = await actions.updateEmail(email.value.trim());
      if (synchronisationEmail.type === 'error') {
        // Ne pas bloquer silencieusement : rendre le champ visible si Stripe
        // demande une correction, sans tenter de confirmer le paiement.
        email.hidden = false;
        const etiquette = document.querySelector('label[for="email-paiement"]');
        if (etiquette) etiquette.hidden = false;
        afficherErreur(synchronisationEmail.error?.message || 'Adresse e-mail à vérifier.');
      }
    }
    synchroniser();
    el('paiement-formulaire').addEventListener('submit', async event => {
      event.preventDefault();
      if (bouton.disabled) return;
      retirerErreur(); bouton.disabled = true;
      try {
        const retour = new URL('./reserver-membre.html', location.href);
        retour.search = new URLSearchParams({paiement:'retour',idpanier,retour:'verification'}).toString();
        if (!email.validity.valid) { email.reportValidity(); synchroniser(); return; }
        const emailResultat = await actions.updateEmail(email.value.trim());
        if (emailResultat.type === 'error') {
          afficherErreur(emailResultat.error?.message || 'Adresse e-mail non valide.');
          synchroniser(); return;
        }
        const resultat = await actions.confirm({email:email.value.trim()});
        if (resultat.type === 'error') {
          afficherErreur(resultat.error?.message || 'Le paiement a été refusé.');
          synchroniser();
        } else {
          // Le statut définitif provient du webhook, jamais du navigateur.
          location.assign(origine.transmettre(retour.href,source));
        }
      } catch (e) { afficherErreur(e.message); synchroniser(); }
    });
  }
  demarrer().catch(e => { afficherErreur(e.message); bouton.disabled = true; });
})();