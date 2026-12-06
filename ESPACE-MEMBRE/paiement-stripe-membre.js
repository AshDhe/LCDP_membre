/* LCDP — Stripe Checkout Elements. Le Worker reste seul responsable des montants et de la confirmation. */
(() => {
  'use strict';
  const idpanier = new URLSearchParams(location.search).get('idpanier') || '';
  const config = window.SITE_CONFIG || {};
  const origine=window.LCDP_origineCommande;
  const source=origine.lire();
  // Une actualisation du paiement conserve la même commande et sa session serveur.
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
    const r=await fetchLecture(url,{cache:'no-cache'});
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
    if(typeof logo.decode==='function') await avecDelai(logo.decode(),4000,'Logo indisponible.').catch(()=>{});
  }
  function avecDelai(promise,ms,message) {
    let timer;
    return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error(message)),ms);})])
      .finally(()=>clearTimeout(timer));
  }
  async function fetchLecture(url,options={}) {
    const controleur=new AbortController();
    const timer=setTimeout(()=>controleur.abort(),15000);
    try{return await fetch(url,{...options,signal:controleur.signal});}
    finally{clearTimeout(timer);}
  }
  function afficherTunnel() {
    const tunnel=el('paiement-tunnel');
    tunnel.hidden=false;
    tunnel.removeAttribute('inert');
    tunnel.setAttribute('aria-busy','false');
    el('paiement-attente').hidden=true;
  }
  const notifications=window.LCDP_notificationsCommande;
  function afficherErreur(message,profil='erreur'){
    erreur.textContent=message||'Paiement indisponible.';
    erreur.classList.toggle('lcdp-stripe__erreur',profil==='erreur');
    erreur.classList.toggle('lcdp-box-formulaire__note',profil==='information');
    erreur.setAttribute('role',profil==='information'?'status':'alert');erreur.hidden=false;
  }
  async function retourBancaire(message,profil='erreur'){
    return notifications.notifier(message||'Paiement indisponible.',profil,afficherErreur);
  }
  function retirerErreur() { erreur.hidden = true; erreur.textContent = ''; }
  const boutonReprise = el('reprendre-paiement');
  async function proposerRepriseSessionExpiree(code) {
    // Seul le serveur décide si la session expirée peut être renouvelée.
    // Aucun diagnostic annexe ne doit masquer le bouton de reprise :
    // /valider vérifie la commande et la preuve d'expiration Stripe.
    if (!['STRIPE_REFERENCES','SESSION_INDISPONIBLE'].includes(String(code || ''))) return false;
    boutonReprise.hidden = false;
    afficherErreur('La session bancaire est indisponible ou expirée. Vous pouvez reprendre le paiement de cette commande ; le serveur vérifie qu’aucun paiement n’a été réalisé.',code==='SESSION_INDISPONIBLE'?'information':'erreur');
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
        if(!reprise.ok||!data?.ok)throw notifications.erreurServeur(reprise,data,data?.message||'Impossible de reprendre la session de paiement.');
        if(data.commande?.idpanier && data.commande.idpanier !== idpanier)throw Error('Référence de commande non confirmée.');
        if (data.commande?.statut === 'paye') {
          location.replace(urlRetourPaiement());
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
        await retourBancaire(e.message || 'Impossible de reprendre le paiement.',e?.profil);
        boutonReprise.disabled = false;
        boutonReprise.textContent = 'Reprendre le paiement';
      }
    }, {once:false});
    return true;
  }
  async function chargerCarte(nom, selecteur) {
    const url = window.LCDP_urlObjet('/HTMLBASE/' + nom);
    const reponse = await fetchLecture(url, {cache:'no-cache'});
    if (!reponse.ok) throw new Error('Carte de commande indisponible.');
    const doc = new DOMParser().parseFromString(await reponse.text(),'text/html');
    const modele = doc.querySelector(selecteur);
    if (!modele) throw new Error('Carte de commande incomplète.');
    return (modele.tagName === 'TEMPLATE' ? modele.content.firstElementChild : modele).cloneNode(true);
  }
  async function afficherCartesBienfaiteur(panier,devis,commande) {
    const [abo,dfa,prix,paiement] = await Promise.all([
      chargerCarte('04-card-abo-souscrit.html','[data-lcdp-box-card-abo-souscrit]'),
      chargerCarte('04-card-dfa.html','template[data-lcdp-card-dfa-produit]'),
      chargerCarte('04-card-prix.html','[data-lcdp-box-card-prix]'),
      chargerCarte('04-card-paiement.html','[data-lcdp-box-card-paiement]')
    ]);
    const format = fmtEuro;
    const formatDfa = new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR',minimumFractionDigits:0,maximumFractionDigits:2});
    const dateNumerique = iso => new Intl.DateTimeFormat('fr-FR',{timeZone:'UTC',day:'2-digit',month:'2-digit',year:'numeric'}).format(new Date(iso+'T12:00:00Z'));
    const debut = String(panier.dateDebut || '');
    const fin = String(panier.dateFin || '');
    const annee = debut.slice(0,4);
    if (!/^\d{4}-01-01$/.test(debut) || fin !== annee+'-12-31') throw new Error('Période annuelle non confirmée.');
    const marchand = Math.round(Number(devis.montantMarchandTtc)*100);
    const taux = Number(devis.tauxTva);
    const donation = Number(devis.dfaCentimes);
    const total = Math.round(Number(commande.premiereEcheanceTtc)*100);
    if (![marchand,taux,donation,total].every(Number.isFinite) || taux !== 10 || donation !== 15000 || marchand + donation !== total)
      throw new Error('Ventilation de la commande non confirmée.');
    const ht = Math.round(marchand*100/(100+taux)), tva = marchand-ht;
    const remplir = (carte,selecteur,valeur) => {const node=carte.querySelector(selecteur); if(!node)throw new Error('Carte de commande incomplète.');node.textContent=valeur;};
    remplir(abo,'[data-lcdp-card-abonnement-type]','PASSION (1A) – 1 an');
    remplir(abo,'[data-lcdp-card-abonnement-periode]','du '+dateNumerique(debut)+' au '+dateNumerique(fin));
    abo.querySelector('[data-lcdp-card-abonnement-detail]').hidden=true;
    remplir(dfa,'[data-lcdp-card-dfa-montant]',formatDfa.format(donation/100));
    remplir(dfa,'[data-lcdp-card-dfa-attribution]',annee);
    prix.classList.add('lcdp-box-card-prix--total');
    remplir(prix,'[data-lcdp-card-prix-ttc-label]','Total TTC à payer');
    const montant=prix.querySelector('[data-lcdp-card-prix-ttc]');
    const fort=document.createElement('strong');fort.textContent=format.format(total/100);montant.replaceChildren(fort);
    remplir(prix,'[data-lcdp-card-prix-tva-label]','TVA '+taux+' %');
    remplir(prix,'[data-lcdp-card-prix-tva]',format.format(tva/100));
    remplir(prix,'[data-lcdp-card-prix-ht-label]','Total HT');
    remplir(prix,'[data-lcdp-card-prix-ht]',format.format((ht+donation)/100));
    remplir(paiement,'[data-lcdp-card-paiement-echeance]','Paiement 1x à la commande');
    const conteneur=el('bienfaiteur-cartes');
    conteneur.replaceChildren(abo,dfa,prix,paiement);
    conteneur.hidden=false;
    el('paiement-montant').hidden=true;
  }
  async function chargerCartesBienfaiteur(session) {
    const r=await fetchLecture(endpoint+'/devis?idpanier='+encodeURIComponent(idpanier),{
      credentials:'include',cache:'no-store',headers:{Accept:'application/json'}
    });
    const data=await r.json().catch(()=>null);
    const devis=data?.devis;
    if(!r.ok||!data?.ok||devis?.idpanier!==idpanier)
      throw new Error('Détail commercial indisponible.');
    await afficherCartesBienfaiteur(
      {dateDebut:devis.debut,dateFin:devis.fin},
      devis,{premiereEcheanceTtc:session.montantEcheanceTtc}
    );
  }
  async function demarrer() {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idpanier))
      throw new Error('Référence de commande invalide. Retournez au planning.');
    const reponse = await fetchLecture(endpoint + '/elements-session?idpanier=' + encodeURIComponent(idpanier), {
      method:'GET', cache:'no-store', credentials:'include', headers:{Accept:'application/json'}
    });
    const d = await reponse.json().catch(() => null);
    if (d?.numeroCommande) el('numero-commande').textContent = d.numeroCommande;
    if (typeof d?.montantEcheanceTtc === 'number')
      el('montant-commande').textContent = fmtEuro.format(d.montantEcheanceTtc);
    if (!reponse.ok || !d?.ok) {
      const reprisePossible = await proposerRepriseSessionExpiree(d?.code).catch(() => false);
      if (reprisePossible) return;
      throw notifications.erreurServeur(reponse,d,d?.message || 'Impossible de charger la commande.');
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
    let cartesPretes=Promise.resolve();
    if (Number(d.dfaCentimes)===15000) {
      document.body.setAttribute('data-lcdp-paiement-bienfaiteur','');
      el('paiement-titre').textContent = 'Membre bienfaiteur';
      el('paiement-titre').classList.add('lcdp-etiquette-statut-membre');
      el('paiement-sous-titre').hidden = false;
      cartesPretes=chargerCartesBienfaiteur(d).catch(e=>console.warn('Cartes de commande :',e.message));
    }
    const stripe = window.Stripe(d.publishableKey, {locale:'fr', developerTools:{assistant:{enabled:false}}});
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
    const loaded = await avecDelai(checkout.loadActions(),20000,'Le formulaire bancaire ne répond pas. Actualisez la page.');
    if (loaded.type !== 'success') throw new Error(loaded.error?.message || 'Impossible de préparer le paiement.');
    const actions = loaded.actions;
    const montantStripe = actions.getSession()?.total?.total?.amount;
    if (!montantStripe) throw new Error('Montant Stripe indisponible.');
    const montantAffiche = montantStripe.replace(/([0-9]),00(?=\s*€(?:\s|$))/u, '$1');
    el('montant-commande').textContent = montantAffiche;
    bouton.setAttribute('aria-label', 'Payer ma commande — ' + montantAffiche);
    const elementPaiement=checkout.createPaymentElement({layout:{type:'accordion'}});
    const formulairePret=avecDelai(new Promise((resolve,reject)=>{
      elementPaiement.on('ready',resolve);
      elementPaiement.on('loaderror',()=>reject(new Error('Le formulaire bancaire n’a pas pu se charger.')));
      elementPaiement.mount('#stripe-payment-element');
    }),20000,'Le formulaire bancaire ne répond pas. Actualisez la page.');
    // Capturer une erreur précoce avant l’attente conjointe ci-dessous.
    formulairePret.catch(()=>{});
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
    let notificationEmailInitiale=null;
    if (emailCompte && email.validity.valid) {
      const synchronisationEmail = await avecDelai(actions.updateEmail(email.value.trim()),15000,'La vérification de l’adresse e-mail ne répond pas.');
      if (synchronisationEmail.type === 'error') {
        // Ne pas bloquer silencieusement : rendre le champ visible si Stripe
        // demande une correction, sans tenter de confirmer le paiement.
        email.hidden = false;
        const etiquette = document.querySelector('label[for="email-paiement"]');
        if (etiquette) etiquette.hidden = false;
        notificationEmailInitiale=synchronisationEmail.error||{};
      }
    }
    await Promise.all([cartesPretes,formulairePret]);
    if(notificationEmailInitiale){afficherTunnel();await retourBancaire(notificationEmailInitiale.message||'Vérifiez votre adresse e-mail.',notifications.profilStripe(notificationEmailInitiale));}
    synchroniser();
    el('paiement-formulaire').addEventListener('submit', async event => {
      event.preventDefault();
      if (bouton.disabled) return;
      retirerErreur(); bouton.disabled = true;
      try {
        const retour = urlRetourPaiement();
        if (!email.validity.valid) { await retourBancaire('Saisissez une adresse e-mail valide.','information'); synchroniser(); return; }
        const emailResultat = await actions.updateEmail(email.value.trim());
        if (emailResultat.type === 'error') {
          await retourBancaire(emailResultat.error?.message || 'Vérifiez votre adresse e-mail.',notifications.profilStripe(emailResultat.error));
          synchroniser(); return;
        }
        const resultat = await actions.confirm({email:email.value.trim()});
        if (resultat.type === 'error') {
          await retourBancaire(resultat.error?.message || 'Le paiement n’est pas confirmé.',notifications.profilStripe(resultat.error));
          synchroniser();
        } else {
          // Le statut définitif provient du webhook, jamais du navigateur.
          location.replace(retour);
        }
      } catch (e) { await retourBancaire(e.message,e?.profil); synchroniser(); }
    });
  }
  function urlRetourPaiement() {
    const retour = new URL('./paiement-stripe-membre.html', location.href);
    retour.search = new URLSearchParams({paiement:'retour',idpanier,retour:'verification'}).toString();
    return origine.transmettre(retour.href,source);
  }
  function boutonLogoConfirmation(bouton) {
    const logo = document.createElement('img');
    logo.className = 'lcdp-button-logo__image';
    logo.src = window.LCDP_urlObjet('/IMAG/LOGO/logo-bouton-navigation-192.webp');
    logo.alt = '';
    logo.setAttribute('aria-hidden', 'true');
    bouton.className = 'lcdp-button-logo';
    bouton.setAttribute('aria-label', 'Fermer');
    bouton.setAttribute("data-lcdp-tooltip", 'Fermer');
    const libelle = document.createElement('span');
    libelle.className = 'lcdp-sr-only';
    libelle.textContent = 'Fermer';
    bouton.replaceChildren(logo, libelle);
  }
  async function traiterRetourAutonome() {
    // Lecture exclusivement : ne jamais relancer Stripe ni réémettre une commande.
    const tunnel = el('paiement-tunnel');
    const pageCompte = new URL('./mes-informations.html',location.href).href;
    let racine;
    try {
      racine = await chargerCarte('02-dialogue-reference-information.html','[data-lcdp-dialogue-reference="information"]');
    } catch (e) {
      // Même grammaire des objets de référence si le fragment est indisponible.
      racine = document.createElement('div');
      racine.className = 'lcdp-dialogue-ref lcdp-dialogue-ref--information lcdp-boite-dialogue';
      racine.setAttribute('role','alertdialog');
      racine.innerHTML = '<div class="lcdp-dialogue-ref__card"><h3 class="lcdp-dialogue-ref__titre" data-lcdp-dialogue-titre></h3><p class="lcdp-dialogue-ref__message" data-lcdp-dialogue-message></p><div class="lcdp-dialogue-ref__actions"><button type="button" class="lcdp-dialogue-ref__bouton lcdp-dialogue-ref__bouton--principal lcdp-button--compact lcdp-button--foret" data-lcdp-dialogue-action="compris"></button></div></div>';
    }
    const titre=racine.querySelector('[data-lcdp-dialogue-titre]');
    const message=racine.querySelector('[data-lcdp-dialogue-message]');
    const action=racine.querySelector('[data-lcdp-dialogue-action="compris"]');
    if(!titre||!message||!action)throw new Error('Dialogue de paiement incomplet.');
    racine.setAttribute('data-lcdp-retour-paiement','');
    racine.setAttribute('aria-modal','true');
    titre.id='lcdp-retour-paiement-titre';
    message.id='lcdp-retour-paiement-message';
    racine.setAttribute('aria-labelledby',titre.id);
    racine.setAttribute('aria-describedby',message.id);
    tunnel.setAttribute('data-lcdp-paiement-retour','');
    tunnel.replaceChildren(racine);
    const afficher=(t,m,libelle)=>{titre.textContent=t;message.textContent=m;action.textContent=libelle;};
    afficher('Vérification du paiement','Nous vérifions la confirmation de votre règlement auprès du service de paiement. Ne réglez pas une seconde fois.','Mon compte');
    action.addEventListener('click',()=>{
      location.replace(pageCompte);
    });
    afficherTunnel();
    titre.tabIndex=-1;
    titre.focus({preventScroll:true});
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idpanier)){
      afficher('Référence de commande indisponible','Consultez votre compte pour vérifier le règlement. Ne réglez pas une seconde fois.','Mon compte');
      return;
    }
    for(let i=0;i<38 && racine.isConnected;i++){
      try {
        const r=await fetchLecture(endpoint+'/etat?idpanier='+encodeURIComponent(idpanier),{credentials:'include',cache:'no-store',headers:{Accept:'application/json'}});
        const data=await r.json().catch(()=>null);
        const commande=data?.commande;
        if(r.ok && data?.ok && commande?.idpanier===idpanier){
          if(commande.statut==='paye'){
            afficher('Paiement enregistré','Votre paiement est enregistré. Merci.','Fermer');
            message.append(document.createElement('br'),'À bientôt dans les parcs.');
            boutonLogoConfirmation(action);
            return;
          }
          if(commande.statut==='annule'){
            afficher('Commande annulée','Cette commande est annulée. Consultez votre compte pour vérifier sa situation.','Mon compte');
            return;
          }
          if(commande.statut==='incident'){
            const texteIncident='Votre paiement nécessite une vérification. Ne réglez pas une seconde fois.';
            afficher('Paiement à vérifier',texteIncident,'Mon compte');
            try{
              const boite=await chargerCarte('02-dialogue-reference-erreur.html','[data-lcdp-dialogue-reference="erreur"]');
              const t=boite.querySelector('[data-lcdp-dialogue-titre]'),m=boite.querySelector('[data-lcdp-dialogue-message]'),b=boite.querySelector('[data-lcdp-dialogue-action="fermer"]');
              if(!t||!m||!b)throw Error('Dialogue incomplet');
              boite.setAttribute('data-lcdp-retour-paiement','');t.textContent='Paiement à vérifier';m.textContent=texteIncident;b.textContent='Mon compte';
              b.addEventListener('click',()=>location.replace(pageCompte),{once:true});
              racine.replaceWith(boite);t.tabIndex=-1;t.focus({preventScroll:true});
            }catch(e){console.warn('Dialogue incident indisponible :',e);}
            return;
          }
        }
        if(r.status===401 || r.status===403)break;
      } catch(e){console.warn('Vérification du paiement :',e);}
      if(i===7)afficher('Merci pour votre commande','Nous attendons encore la confirmation définitive de votre paiement. Ne réglez pas une seconde fois.','Mon compte');
      await new Promise(resolve=>setTimeout(resolve,i<8?1500:3000));
    }
    if(racine.isConnected)afficher('Paiement à vérifier','La confirmation définitive est momentanément indisponible. Consultez votre compte avant toute nouvelle tentative.','Mon compte');
  }
  async function initialiser() {
    try {
      const cssPret=await avecDelai(window.LCDP_paiementCssPret,20000,'Présentation du paiement indisponible.');
      if(!cssPret)throw new Error('Présentation du paiement indisponible.');
      el('paiement-tunnel').hidden=false;
      if (new URLSearchParams(location.search).get('paiement') === 'retour') {
        await traiterRetourAutonome();
        return;
      }
      const bandeauPret=monterBandeauMembre().catch(e=>console.error('Bandeau membre :',e));
      // Attendre également le bandeau si le formulaire rencontre une erreur.
      const resultat=await Promise.allSettled([bandeauPret,demarrer()]);
      if(resultat[1].status==='rejected')throw resultat[1].reason;
    } catch(e) {
      afficherTunnel();bouton.disabled=true;await retourBancaire(e.message,e?.profil);
    } finally {
      afficherTunnel();
    }
  }
  initialiser();
})();