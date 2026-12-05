/* Aboresa — K1, K2, K3. Composants visuels exclusivement chargés depuis OBJET/BOX.
 * Le calendrier de réservation et les droits restent ceux de PLANIFIER/Rezabo.
 */
(() => {
  'use strict';
  const cfg = window.SITE_CONFIG || {};
  const ENDPOINT = String(cfg.workerAboRezaUrl || cfg.WORKER_ABOREZA_URL ||
    (typeof cfg.apiUrl === 'function' ? cfg.apiUrl('aboreza-api') : 'https://aboreza-api.lacleduparc.fr')).replace(/\/+$/, '');
  const bridge = () => window.LCDP_PLANIFIER_ABOREZA;
  let composants = null;
  let composantsBienfaiteur = null;
  let courant = null;
  const optionsChoisies = new Map();
  let occupe = false;
  let bandeau = null;
  let carteAbonnement = null;
  let attenteFormules = null;
  // Relais de l'objet appelant jusqu'au montage du premier écran de commande.
  let relaisAttenteEntree = null;
  let tunnelOuvert = false;
  let vueEtapes = null;
  let confirmationGarantieEnCours = false;

  // Spinner HTML commun à PLANIFIER : aucun fichier GIF/SVG d'attente externe.
  function creerSpinnerAboReza() {
    const roue = elem('div', 'lcdp-loading-spinner');
    roue.setAttribute('aria-hidden', 'true');
    roue.innerHTML = `
      <svg class="lcdp-loading-spinner__track" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="16" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"></circle></svg>
      <svg class="lcdp-loading-spinner__arc" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="16" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-dasharray="100" stroke-dashoffset="75"></circle></svg>
      <span class="lcdp-loading-spinner__dot"></span>`;
    return roue;
  }
  function afficherAttenteFormules(libelle = 'Chargement des abonnements') {
    if (relaisAttenteEntree) return;
    // L'écran blanc initial reste unique jusqu'au montage de la première vue.
    const attenteInitiale=document.getElementById('lcdp-planifier-attente-initiale');
    if(attenteInitiale){
      attenteInitiale.setAttribute('aria-label',libelle);
      return;
    }
    if (attenteFormules?.isConnected) {
      attenteFormules.setAttribute('aria-label', libelle);
      return;
    }
    const masque = elem('div', 'lcdp-planifier-partage-attente lcdp-attente-plein-ecran');
    masque.setAttribute('role', 'status');
    masque.setAttribute('aria-label', libelle);
    masque.append(creerSpinnerAboReza());
    document.body.append(masque);
    attenteFormules = masque;
  }
  function masquerAttenteFormules() {
    attenteFormules?.remove();
    attenteFormules = null;
    const relais = relaisAttenteEntree;
    relaisAttenteEntree = null;
    relais?.();
  }
  const moisLibelle = cle => new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', month: 'long', year: 'numeric' }).format(new Date(cle + '-01T12:00:00Z'));
  const dateLibelle = iso => new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso + 'T12:00:00Z'));
  const dateNumeriqueBienfaiteur = iso => new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(iso + 'T12:00:00Z'));
  const periodeBienfaiteur = offre => 'du '+dateNumeriqueBienfaiteur(offre.dateDebut)+' au '+dateNumeriqueBienfaiteur(offre.dateFin);
  const nomFormule = f => ({ '1J': '1 jour', '1M': '1 mois', '3M': '3 mois', '5M': '5 mois', '10M': '10 mois', '11M': '11 mois', '12M': '1 an' }[f] || f);

  const notifications=()=>window.LCDP_notificationsCommande;
  async function retourCommande(erreur,defaut,options={}){
    const message=erreur?.message||defaut;
    if(erreur?.profil==='information')return bridge()?.informer?.(message,{...options,titre:options.titre||'Information'});
    return bridge()?.alerter?.(message,options);
  }
  async function api(path, method = 'GET', body) {
    const res = await fetch(ENDPOINT + path, {
      method, credentials: 'include', cache: 'no-store', signal: AbortSignal.timeout(15000),
      headers: { Accept: 'application/json', ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    const result = await res.json().catch(() => null);
    if (!res.ok || result?.ok !== true) throw notifications().erreurServeur(res,result,result?.message || 'La commande est momentanément indisponible.');
    return result;
  }
  // Lecture commune du contrôle horaire serveur : aucune heure locale ni
  // dérogation ne doit être recalculée côté navigateur.
  async function lireOuvertureCommande() {
    const endpointPaiement = String(cfg.workerPaiementUrl || cfg.WORKER_PAIEMENT_URL ||
      (typeof cfg.apiUrl === 'function' ? cfg.apiUrl('paiement-api') : 'https://paiement-api.lacleduparc.fr')).replace(/\/+$/, '');
    const reponse = await fetch(endpointPaiement + '/ouverture-commande', {
      method: 'GET', credentials: 'include', cache: 'no-store',
      signal: AbortSignal.timeout(15000), headers: { Accept: 'application/json' }
    });
    const donnees = await reponse.json().catch(() => null);
    if (!reponse.ok || donnees?.ok !== true)
      throw notifications().erreurServeur(reponse,donnees,donnees?.message || 'Impossible de vérifier les horaires de commande.');
    return donnees;
  }
  // Les paniers existants peuvent toujours être consultés et repris.
  async function verifierHorairesNouvelleCommande() {
    const donnees = await lireOuvertureCommande();
    if (donnees.ouverte !== true) {
      await bridge()?.informer?.(
        donnees.message || 'Les commandes sont enregistrées entre 8 h et 22 h, heure de Paris.',
        { titre: 'Information', libelleBouton: 'Fermer', onAffiche: masquerAttenteFormules }
      );
      return false;
    }
    return true;
  }
  function cheminObjet(chemin) {
    if (typeof window.LCDP_urlObjet === 'function') return window.LCDP_urlObjet(chemin);
    if (typeof cfg.objetUrl === 'function') return cfg.objetUrl(chemin);
    const base = String(cfg.objetBaseUrl || cfg.OBJET_BASE || '').replace(/\/+$/, '');
    if (!base) throw new Error('Adresse des composants OBJET non configurée.');
    return base + '/' + chemin.replace(/^\/+/, '');
  }
  async function lireObjet(chemin, selecteur) {
    const reponse = await fetch(cheminObjet(chemin), { cache: 'no-store', signal: AbortSignal.timeout(15000) });
    if (!reponse.ok) throw new Error('Composant indisponible : ' + chemin);
    const documentObjet = new DOMParser().parseFromString(await reponse.text(), 'text/html');
    const racine = documentObjet.querySelector(selecteur);
    if (!racine) throw new Error('Structure du composant absente : ' + chemin);
    return racine;
  }
  async function chargerTemplates() {
    if (!composants) {
      composants = Promise.all([
        lireObjet('/HTMLBASE/04-workflow-commande.html', '[data-lcdp-box-workflow-commande]'),
        lireObjet('/HTMLBASE/02-dialogue-bouton.html', '[data-lcdp-box-dialogue-bouton]'),
        lireObjet('/HTMLBASE/04-selecteur-date-panier.html', '[data-lcdp-selecteur-date-panier]'),
        lireObjet('/HTMLBASE/03-champ-formulaire.html', '[data-lcdp-box-champ-formulaire]'),
        lireObjet('/HTMLBASE/04-card-abonnement.html', '[data-lcdp-box-card-abonnement]'),
        lireObjet('/HTMLBASE/04-card-suivi.html', '[data-lcdp-card-suivi]'),
        lireObjet('/HTMLBASE/04-wrapper-panier.html', '[data-lcdp-wrapper-panier]'),
        lireObjet('/HTMLBASE/04-card-abonnement-panier.html', '[data-lcdp-card-abonnement-panier]'),
        lireObjet('/HTMLBASE/04-liste-card.html', '[data-lcdp-box-liste-card]')
      ]).then(([workflow, dialogue, selecteurDatePanier, champ, carte, suivi, panier, cardAbonnementPanier, listeCard]) => {
        composants = { workflow, dialogue, selecteurDatePanier, champ, carte, suivi, panier, cardAbonnementPanier, listeCard };
        return composants;
      }).catch(erreur => { composants = null; throw erreur; });
    }
    return composants;
  }
  function chargerTemplatesBienfaiteur() {
    if (!composantsBienfaiteur) {
      composantsBienfaiteur = Promise.all([
        chargerTemplates(),
        lireObjet('/HTMLBASE/02-dialogue-question-choix.html','[data-lcdp-dialogue-reference="choix"]'),
        lireObjet('/HTMLBASE/01-box-carrousel.html','[data-lcdp-box-carousel]'),
        lireObjet('/HTMLBASE/04-card-abo-souscrit.html','[data-lcdp-box-card-abo-souscrit]'),
        lireObjet('/HTMLBASE/04-card-dfa.html','template[data-lcdp-card-dfa-produit]'),
        lireObjet('/HTMLBASE/04-card-prix.html','[data-lcdp-box-card-prix]'),
        lireObjet('/HTMLBASE/04-card-paiement.html','[data-lcdp-box-card-paiement]'),
        lireObjet('/HTMLBASE/04-card-membre.html','[data-lcdp-card-membre]'),
        lireObjet('/HTMLBASE/04-card-mail.html','[data-lcdp-box-card-mail]')
      ]).then(([communs,choix,carrousel,abonnement,dfa,prix,paiement,membre,mail])=>{
        const carteAbonnement=abonnement, carteDfa=dfa.content.firstElementChild;
        if(!carteAbonnement?.matches('[data-lcdp-box-card-abo-souscrit]')||!carteDfa?.matches('[data-lcdp-box-card-dfa]'))throw Error('Variantes de carte de consultation indisponibles.');
        return [communs.champ,choix,carrousel,carteAbonnement,carteDfa,prix,paiement,membre,mail];
      })
        .catch(erreur=>{composantsBienfaiteur=null;throw erreur;});
    }
    return composantsBienfaiteur;
  }
  function elem(tag, classe, texte) {
    const x = document.createElement(tag);
    if (classe) x.className = classe;
    if (texte !== undefined) x.textContent = texte;
    return x;
  }
  function bouton(libelle, primaire = false) {
    const b = elem('button', 'lcdp-button ' + (primaire ? 'lcdp-button-primary' : 'lcdp-button-secondary'), libelle);
    b.type = 'button';
    return b;
  }
  function ligneActions(choix, finir, hote) {
    for (const c of choix) {
      const b = bouton(c.texte, Boolean(c.primaire));
      b.addEventListener('click', () => finir(c.valeur));
      hote.append(b);
    }
  }
  function monterWorkflow(modele, type, titre) {
    const workflow = vueEtapes?.workflow || composants.workflow.cloneNode(true);
    // Chaque étape conserve la coque ; ses classes propres restent celles de son objet.
    workflow.className = composants.workflow.className;
    workflow.classList.add('lcdp-box-workflow-commande--' + type);
    workflow.setAttribute('aria-label', titre);
    workflow.tabIndex = -1;
    const contenu = workflow.querySelector('[data-lcdp-workflow-commande-content]');
    if (!contenu) throw Error('Emplacement du workflow commande manquant.');
    contenu.className = 'lcdp-box-workflow-commande__content';
    contenu.inert = false;
    const panierExistant = type === 'panier' ? contenu.querySelector(':scope > [data-lcdp-wrapper-panier]') : null;
    const objet = panierExistant || (modele ? modele.cloneNode(true) : contenu);
    if (panierExistant) {
      objet.inert = false;
      objet.querySelector('[data-lcdp-panier-content]').replaceChildren();
    }
    // Le bon se compose directement dans le contenu du workflow.
    if (modele) {
      objet.removeAttribute('role');
      objet.removeAttribute('aria-modal');
      if (!panierExistant) contenu.replaceChildren(objet);
    } else {
      contenu.replaceChildren();
    }
    objet.classList.add('lcdp-workflow-commande-box');
    return { workflow, objet };
  }
  // Même comportement clavier pour toutes les étapes de commande.
  function neutraliserEchap(evenement) {
    if (evenement.key === 'Escape') {
      evenement.preventDefault();
      evenement.stopPropagation();
    }
  }
  function fermerVueEtapes() {
    const vue = vueEtapes;
    if (!vue) return;
    vueEtapes = null;
    vue.slot.replaceChildren();
    vue.slot.hidden = true;
    vue.masques.forEach(({element,hidden}) => {if(element.isConnected) element.hidden = hidden;});
    if(vue.focusAvant?.isConnected) vue.focusAvant.focus({preventScroll:true});
  }
  function modalComposant(type, titre, installer, modelePersonnalise = null, surMontage = null) {
    return new Promise((resolve, reject) => {
      // COMMANDE et PLANNING sont des vues sœurs du main commun.
      // Masquer la vue PLANNING entière, sans démonter son calendrier.
      const slot = document.getElementById('lcdp-aboreza-workflow-slot');
      const conteneur = slot?.parentElement?.matches('.lcdp-site-main') ? slot.parentElement : null;
      if (!slot || !conteneur) {
        reject(new Error('La page de commande est momentanément indisponible.'));
        return;
      }
      const commande = type === 'recapitulatif';
      const personnalise = commande || Boolean(modelePersonnalise);
      const modele = commande ? null : modelePersonnalise || composants.dialogue;
      const { workflow, objet } = monterWorkflow(modele,
        personnalise ? type : 'confirmation', titre);
      workflow.classList.add('lcdp-aboreza-workflow-interne');
      workflow.setAttribute('role', 'region');
      workflow.removeAttribute('aria-modal');
      const titreElement = type === 'panier' ? objet.querySelector('[data-lcdp-panier-title]') : personnalise ? null : objet.querySelector('[data-lcdp-dialogue-title]');
      const fermeture = type === 'panier' ? objet.querySelector('[data-lcdp-panier-close]') : personnalise ? null : objet.querySelector('[data-lcdp-dialogue-close]');
      if ((!personnalise || type === 'panier') && (!titreElement || !fermeture)) {
        reject(new Error('La commande est momentanément indisponible.'));
        return;
      }
      if (titreElement) titreElement.textContent = titre;
      if (type === 'dialogue') objet.classList.add('lcdp-workflow-commande-box--confirmation');
      let clos = false;
      const precedent = vueEtapes?.focusAvant || document.activeElement;
      const masques = vueEtapes?.masques || [...conteneur.children].filter(element => element !== slot)
        .map(element => ({ element, hidden: element.hidden }));
      const finir = valeur => {
        if (clos) return;
        clos = true;
        // Reprise Stripe : installer le masque AVANT de démonter le dialogue,
        // afin de ne jamais révéler le planning entre le clic et la navigation.
        if (titre === 'Commande en cours' && valeur === 'payer') {
          afficherAttenteFormules('Vérification de votre commande…');
        }
        workflow.removeEventListener('keydown', esc);
        fermeture?.removeEventListener('click', fermer);
        // Une étape terminée ne réaffiche pas la page de départ.
        objet.inert = true;
        resolve(valeur);
      };
      const esc = neutraliserEchap;
      const fermer = () => finir(type === 'panier' ? 'fermer-panier' : null);
      fermeture?.addEventListener('click', fermer);
      workflow.addEventListener('keydown', esc);
      try {
        installer(objet, finir, workflow);
        masques.forEach(({ element }) => { element.hidden = true; });
        slot.hidden = false;
        if(!vueEtapes) {
          slot.replaceChildren(workflow);
          vueEtapes = {slot,workflow,masques,focusAvant:precedent};
        }
        // Ne retirer le spinner qu'après installation de la nouvelle étape.
        masquerAttenteFormules();
        conteneur.closest('.lcdp-site-main')?.scrollTo?.({ top: 0 });
        if (titreElement) {
          titreElement.tabIndex=-1;
          titreElement.focus({preventScroll:true});
        } else {
          workflow.focus({preventScroll:true});
        }
        if(typeof surMontage==='function')surMontage(workflow);
      } catch (erreur) {
        workflow.removeEventListener('keydown', esc);
        fermeture?.removeEventListener('click', fermer);
        if(vueEtapes) fermerVueEtapes();
        else {
          slot.replaceChildren();
          slot.hidden = true;
          masques.forEach(({ element, hidden }) => { element.hidden = hidden; });
        }
        reject(erreur);
      }
    });
  }
  // Reprise d'une commande Stripe : réutilise le dialogue CHOIX de référence,
  // sans modifier le gabarit générique des autres étapes ABO-RÉZA.
  async function modalChoixCommande(titre, message, choix, {focusSecondaire = false} = {}) {
    const dialogue = await lireObjet('/HTMLBASE/02-dialogue-question-choix.html',
      '[data-lcdp-dialogue-reference="choix"]');
    const titreElement = dialogue.querySelector('[data-lcdp-dialogue-titre]');
    const texte = dialogue.querySelector('[data-lcdp-dialogue-message]');
    const actions = dialogue.querySelector('[data-lcdp-dialogue-reference] .lcdp-dialogue-ref__actions') ||
      dialogue.querySelector('.lcdp-dialogue-ref__actions');
    const hote = document.getElementById('lcdp-planifier-dialogues-slot') ||
      document.querySelector('.lcdp-planifier-wrapper');
    if (!titreElement || !texte || !actions || !hote)
      throw new Error('Dialogue CHOIX de reprise du paiement incomplet.');
    titreElement.textContent = titre;
    texte.textContent = message;
    // Dans le profil CHOIX, l'action secondaire est à gauche, l'action principale à droite.
    actions.replaceChildren();
    const precedent = document.activeElement;
    return new Promise(resolve => {
      let ferme = false;
      const fermer = valeur => {
        if (ferme) return;
        ferme = true;
        if (valeur === 'payer') afficherAttenteFormules('Vérification de votre commande…');
        dialogue.removeEventListener('keydown', clavier);
        dialogue.remove();
        if (precedent?.isConnected && typeof precedent.focus === 'function') precedent.focus();
        resolve(valeur);
      };
      const clavier = neutraliserEchap;
      for (const choixAction of [...choix].sort((a, b) => Number(Boolean(a.primaire)) - Number(Boolean(b.primaire)))) {
        const action = elem('button', 'lcdp-dialogue-ref__bouton ' +
          (choixAction.primaire ? 'lcdp-dialogue-ref__bouton--principal' : 'lcdp-dialogue-ref__bouton--secondaire'),
          choixAction.texte);
        action.type = 'button';
        action.addEventListener('click', () => fermer(choixAction.valeur));
        actions.append(action);
      }
      dialogue.addEventListener('keydown', clavier);
      hote.append(dialogue);
      const titreFocus=dialogue.querySelector('[data-lcdp-dialogue-titre],h1,h2,h3')||dialogue;titreFocus.tabIndex=-1;titreFocus.focus({preventScroll:true});
    });
  }
  function modal(titre, message, choix) {
    if (titre === 'Commande en cours') return modalChoixCommande(titre, message, choix);
    return modalComposant('dialogue', titre, (objet, finir) => {
      const texte = objet.querySelector('[data-lcdp-dialogue-text]');
      const actions = objet.querySelector('[data-lcdp-dialogue-actions]');
      if (!texte || !actions) throw Error('Zones de dialogue absentes.');
      texte.textContent = message;
      ligneActions(choix, finir, actions);
    });
  }
  function champGenerique(libelle, controle) {
    const champ = composants.champ.cloneNode(true);
    const nom = elem('label', 'lcdp-box-champ-formulaire__label', libelle);
    const identifiant = 'lcdp-aboreza-' + libelle.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    controle.id = identifiant;
    nom.htmlFor = identifiant;
    const zoneLibelle = champ.querySelector('[data-lcdp-champ-label-zone]');
    const zoneControle = champ.querySelector('[data-lcdp-champ-control]');
    if (!zoneLibelle || !zoneControle) throw Error('Structure du champ générique incomplète.');
    // Uniquement les deux emplacements utiles, sans les nœuds de mise en page du modèle.
    // Les blancs du HTML cloné seraient interprétés comme des lignes par le dialogue générique.
    champ.replaceChildren(zoneLibelle, zoneControle);
    zoneLibelle.replaceChildren(nom);
    zoneControle.replaceChildren(controle);
    return champ;
  }
  function champDialogueCentre(libelle, controle) {
    const conteneur = elem('div', 'lcdp-box-dialogue-bouton__text');
    conteneur.append(champGenerique(libelle, controle));
    return conteneur;
  }
  // Les cinq rubriques viennent exclusivement de prixabo via le Worker.
  // La lightbox INFORMATION est montée dans le slot de dialogues du wrapper.
  async function afficherPrivilegesAbonnement(formule, bienfaiteur = false) {
    let titre = 'Privilège de l’abonnement ' + formule;
    let lignes = [];
    try {
      const reponse = await api('/privileges?formule=' + encodeURIComponent(formule));
      const p = reponse.privileges;
      if (!p) {
        throw Error('Les privilèges de cet abonnement ne sont pas encore configurés.');
      } else {
        const code = String(p.typeabo || formule);
        const nom = String(p.nomabo || '').trim();
        titre = 'Privilège de l’abonnement ' + code + (nom && nom.toUpperCase() !== code.toUpperCase() ? ' (' + nom + ')' : '');
        const nombre = valeur => valeur === null || valeur === undefined
          ? 'Non renseigné' : String(valeur);
        if (code === '1J') {
          lignes = [
            'Jusqu’à 5 accès planifiés selon CGV',
            nombre(p.maxduo) + ' invité DUO sur la journée',
            nombre(p.famille) + ' invités FAMILLE sur la journée'
          ];
        } else {
          const duoPlusInclus = Number(p.freqduoplus) > 0 && Number(p.duoplus) > 0;
          lignes = [
            'Planifier illimité selon CGV',
            nombre(p.maxduo) + ' invités DUO différents',
            duoPlusInclus
              ? 'DUO+ ' + nombre(p.freqduoplus) + ' x par mois (' + nombre(p.duoplus) + ' invités simultanés)'
              : 'DUO+ non inclus',
            nombre(p.famille) + ' invités FAMILLE',
            bienfaiteur ? 'Paiement en 1X' : 'Payable en ' + nombre(p.ech) + (Number(p.ech) === 1 ? ' échéance' : ' échéances')
          ];
        }
      }
    } catch (erreur) {
      await retourCommande(erreur,'Impossible de consulter les privilèges de cet abonnement.'); return;
    }
    await bridge()?.informer?.('', {
      titre: bienfaiteur ? 'Détail de votre abonnement' : titre, libelleBouton: 'Fermer', classe: 'lcdp-aboreza-privileges-information',
      lignes
    });
  }
  function actualiserLienAjoutPrivileges(lien, formule) {
    if (!optionsChoisies.has(formule)) return;
    lien.removeAttribute('href');
    lien.setAttribute('aria-disabled', 'true');
    lien.classList.add('lcdp-aboreza-catalogue__privileges--ajoutes');
    lien.textContent = 'Ajout de privilèges';
  }
  function lienAjouterPrivileges(formule, activer) {
    const lien = elem('a', 'lcdp-aboreza-catalogue__privileges lcdp-aboreza-catalogue__privileges--ajouter', 'Ajouter des privilèges');
    lien.href = '#';
    actualiserLienAjoutPrivileges(lien, formule);
    lien.addEventListener('click', evenement => {
      evenement.preventDefault();
      evenement.stopPropagation();
      if (!optionsChoisies.has(formule)) activer(lien);
    });
    return lien;
  }
  // Une extension n'est pas une validation de la formule ni de l'étape.
  async function ajouterPrivilegesAbonnement(formule) {
    if (optionsChoisies.has(formule)) return;
    const donnees = await api('/options?formule=' + encodeURIComponent(formule));
    const resultat = await bridge()?.choisirPrivileges?.({ options: donnees.options || [] });
    if (!Array.isArray(resultat) || !resultat.length) return;
    const confirmation = await bridge()?.confirmerPrivileges?.();
    if (confirmation !== 'ajouter') return;
    optionsChoisies.set(formule, resultat);
  }
  async function ouvrirDetailCatalogue(offre, declencheur) {
    afficherAttenteFormules('Chargement du détail de l’abonnement');
    try {
      const formule = offre.formule;
      // Le catalogue de commande nomme 12M le tarif annuel 1A.
      const code = formule === '12M' ? '1A' : formule;
      const [o, reponse] = await Promise.all([
        lireOffreDetailAbonnement(code),
        api('/privileges?formule=' + encodeURIComponent(formule))
      ]);
      if (!reponse.privileges) throw Error('Les privilèges de cet abonnement ne sont pas encore configurés.');
      const ech = Number(reponse.privileges.ech);
      const detail = Number.isInteger(ech) && ech > 0
        ? 'Payable en ' + ech + (ech === 1 ? ' échéance' : ' échéances')
        : 'Échéances non renseignées';
      const duree = formule === '12M' ? '12 mois' : nomFormule(formule);
      let debut = 'Démarrage à choisir à l’étape suivante';
      if (formule === '1J' && offre.dateMin && offre.dateMax) {
        debut = offre.dateMin === offre.dateMax
          ? 'Démarrage le ' + dateLibelle(offre.dateMin)
          : 'Démarrage du ' + dateLibelle(offre.dateMin) + ' au ' + dateLibelle(offre.dateMax);
      } else if (Array.isArray(offre.debuts) && offre.debuts.length) {
        debut = 'Début possible : ' + offre.debuts.map(dateLibelle).join(' · ');
      }
      return await ouvrirCardDetailAbonnement(o, declencheur, {code,duree,debut,detail,avecSouscription:false},
        {formuleAjout:formule,pret:masquerAttenteFormules});
    } finally {
      masquerAttenteFormules();
    }
  }
  async function choisirFormuleCatalogue(offres, formuleSouhaitee = null, identites, formulePrecedemmentChoisie = null) {
    return modalComposant('panier', 'Nouvel abonnement', (objet, finir, workflow) => {
      const contenuPanier = objet.querySelector('[data-lcdp-panier-content]');
      if (!contenuPanier) throw Error('Le panier est momentanément indisponible.');
      const continuer = bouton('Suivant', true);
      const continuerBas = bouton('Suivant', true);
      const boutonsSuivant = [continuer, continuerBas];
      const texte = elem('p', 'lcdp-wrapper-panier__introduction');
      texte.textContent = offres.some(offre => offre.disponible === false)
        ? 'Certains abonnements sont incompatibles avec votre planning actuel.'
        : 'Tous les abonnements sont compatibles avec votre planning actuel.';
      const zoneOffres = elem('div', 'lcdp-wrapper-panier__offres');
      contenuPanier.append(continuer, texte, zoneOffres, continuerBas);
      let selection = null;
      let actionCatalogueEnCours = false;
      let validationEnCours = false;
      const actualiserSuivant = () => {
        boutonsSuivant.forEach(b => { b.disabled = !selection || actionCatalogueEnCours || validationEnCours; });
      };
      actualiserSuivant();
      async function executerActionCatalogue(declencheur, action) {
        if (actionCatalogueEnCours) return;
        actionCatalogueEnCours = true;
        actualiserSuivant();
        const inertInitial = workflow?.inert;
        if (workflow) workflow.inert = true;
        try {
          await action();
        } catch (erreur) {
          await retourCommande(erreur, 'Impossible de consulter le détail ou de préparer les privilèges.');
        } finally {
          if (workflow) workflow.inert = inertInitial;
          actionCatalogueEnCours = false;
          actualiserSuivant();
          if (declencheur.isConnected) {
            (declencheur.hasAttribute('href') ? declencheur : continuer).focus({preventScroll:true});
          }
        }
      }

      const disponibles = offres.filter(offre => offre.disponible !== false);
      const indisponibles = offres.filter(offre => offre.disponible === false);
      const souhaitee = formuleSouhaitee ? offres.find(offre => offre.formule === formuleSouhaitee) : null;
      if (formuleSouhaitee && !formulePrecedemmentChoisie) {
        texte.textContent = souhaitee && souhaitee.disponible !== false
          ? 'Votre abonnement ' + nomFormule(formuleSouhaitee) + ' est présélectionné. Choisissez Suivant pour poursuivre.'
          : 'L’abonnement ' + nomFormule(formuleSouhaitee) + ' demandé est indisponible. ' +
            (disponibles.length ? 'Vous pouvez choisir un autre abonnement compatible.' : 'Aucun autre abonnement compatible n’est disponible.');
      }

      function section(libelle, classe) {
        const groupe = composants.listeCard.cloneNode(true);
        groupe.classList.add('lcdp-aboreza-catalogue__section', classe);
        const titre = groupe.querySelector('[data-lcdp-liste-card-title]');
        titre.classList.add('lcdp-aboreza-catalogue__section-titre');
        titre.textContent = libelle;
        groupe.querySelector('[data-lcdp-liste-card-commande]').remove();
        const liste = groupe.querySelector('[data-lcdp-liste-card-list]');
        zoneOffres.append(groupe);
        return liste;
      }
      function creerCardAbonnementPanier(offre) {
        const card = composants.cardAbonnementPanier.cloneNode(true);
        const nom = identites.get(offre.formule).libelle;
        card.querySelector('[data-lcdp-card-abonnement-panier-nom]').textContent = nom;
        const radio = card.querySelector('[data-lcdp-card-abonnement-panier-radio]');
        const ligne = card.querySelector('[data-lcdp-card-abonnement-panier-ligne]');
        const description = card.querySelector('[data-lcdp-card-abonnement-panier-description]');
        const liens = card.querySelector('[data-lcdp-card-abonnement-panier-liens]');
        if (offre.disponible === false) {
          card.classList.add('lcdp-aboreza-catalogue__option--indisponible');
          radio.remove();
          liens.remove();
          card.querySelector('[data-lcdp-card-abonnement-panier-indicateur]').remove();
        } else {
          radio.value = offre.formule;
          radio.setAttribute('aria-label', nom);
        }
        return {card, radio, ligne, description, liens};
      }

      if (disponibles.length) {
        const listeDisponibles = section('Abonnement compatible', 'lcdp-aboreza-catalogue__section--disponibles');
        disponibles.forEach((offre, index) => {
          const {card: option, radio, ligne, description, liens: liensPrivileges} = creerCardAbonnementPanier(offre);
          const preselection = formulePrecedemmentChoisie || formuleSouhaitee;
          radio.checked = preselection ? offre.formule === preselection : index === 0;
          ligne.append(elem('span', 'lcdp-aboreza-catalogue__statut lcdp-aboreza-catalogue__statut--disponible', 'Compatible'));
          description.append(elem('span', 'lcdp-aboreza-catalogue__description', 'Abonnement compatible avec votre planning.'));
          const ajouter = async () => {
            try { await ajouterPrivilegesAbonnement(offre.formule); }
            finally { actualiserLienAjoutPrivileges(lienAjout, offre.formule); }
          };
          const lienAjout = lienAjouterPrivileges(offre.formule, lien => executerActionCatalogue(lien, ajouter));
          const lienDetail = elem('a', 'lcdp-aboreza-catalogue__privileges', 'Voir le détail');
          lienDetail.href = '#';
          lienDetail.addEventListener('click', evenement => {
            evenement.preventDefault();
            evenement.stopPropagation();
            executerActionCatalogue(lienDetail, async () => {
              if (await ouvrirDetailCatalogue(offre, lienDetail) === 'ajouter') await ajouter();
            });
          });
          liensPrivileges.append(lienDetail, lienAjout);
          radio.addEventListener('change', () => {
            if (!radio.checked) return;
            selection = offre.formule;
            actualiserSuivant();
          });
          option.addEventListener('click', evenement => {
            if (actionCatalogueEnCours || evenement.target.closest('a')) return;
            radio.checked = true;
            radio.dispatchEvent(new Event('change', { bubbles: true }));
          });
          listeDisponibles.append(option);
          if (radio.checked) selection = offre.formule;
        });
        actualiserSuivant();
      }

      // Les deux boutons valident la même sélection, une seule fois.
      const validerSelection = () => {
        if (!selection || actionCatalogueEnCours || validationEnCours) return;
        validationEnCours = true;
        actualiserSuivant();
        afficherAttenteFormules('Préparation de l’étape suivante…');
        finir(selection);
      };
      boutonsSuivant.forEach(b => b.addEventListener('click', validerSelection));

      if (indisponibles.length) {
        const listeIndisponibles = section('Abonnement incompatible', 'lcdp-aboreza-catalogue__section--indisponibles');
        for (const offre of indisponibles) {
          const {card: option, ligne, description} = creerCardAbonnementPanier(offre);
          // Les motifs proviennent exclusivement des codes calculés par ABO-RÉZA.
          // "Hors date" ne doit pas être confondu avec un horizon non prolongé.
          const motifs = {
            DATE_NON_AUTORISEE: {
              etiquette: 'Hors date',
              explication: 'Cet abonnement est hors date.'
            },
            CHEVAUCHEMENT_PARTIEL: {
              etiquette: 'Doublon',
              explication: 'Cet abonnement fait doublon avec un abonnement souscrit.'
            },
            PERIODE_DEJA_COUVERTE: {
              etiquette: 'Doublon',
              explication: 'Cet abonnement fait doublon avec un abonnement souscrit.'
            },
            HORIZON_NON_PROLONGE: {
              etiquette: 'Insuffisant',
              explication: 'Cet abonnement ne permet pas de consulter la date demandée.'
            }
          };
          // Regrouper les codes techniques partageant le même motif public.
          const causes = [...new Set((Array.isArray(offre.codesIndisponibilite)
            ? offre.codesIndisponibilite : [])
            .filter(code => Object.hasOwn(motifs, code))
            .map(code => motifs[code].etiquette))];
          if (!causes.length) {
            ligne.append(elem('span', 'lcdp-aboreza-catalogue__statut', 'Abonnement indisponible'));
          } else {
            for (const libelle of causes) {
              ligne.append(elem('span', 'lcdp-aboreza-catalogue__statut', libelle));
            }
          }
          if (!causes.length) {
            description.append(elem('p', 'lcdp-aboreza-catalogue__description', 'Cet abonnement est indisponible.'));
          } else {
            for (const libelle of causes) {
              const motif = Object.values(motifs).find(item => item.etiquette === libelle);
              description.append(elem('p', 'lcdp-aboreza-catalogue__description', motif.explication));
            }
          }
          listeIndisponibles.append(option);
        }
      }

      if (!offres.length) zoneOffres.append(elem('p', 'lcdp-text-muted', 'Aucun abonnement disponible.'));
    }, composants.panier);
  }
  async function choisirDateDemarrage(offre, identite, datePreselectionnee = null) {
    const {code, nom, duree} = identite;
    const titre = 'Démarrage de votre abonnement';
    const modelesJour = offre.formule === '1J' ? await Promise.all([
      lireObjet('/HTMLBASE/04-calendrier-mois.html','[data-lcdp-box-calendrier-mois]'),
      lireObjet('/HTMLBASE/04-card-jour-in-calendrier-mois.html','[data-lcdp-card-jour-mois]')
    ]).then(([calendrier,jour])=>({calendrier,jour})) : null;
    return modalComposant('panier', titre, (objet, finir) => {
      const contenu = objet.querySelector('[data-lcdp-panier-content]');
      const selecteur = composants.selecteurDatePanier.cloneNode(true);
      const annees = selecteur.querySelector('[data-lcdp-selecteur-date-choix]');
      const message = selecteur.querySelector('[data-lcdp-selecteur-date-message]');
      const recap = selecteur.querySelector('[data-lcdp-selecteur-date-recap]');
      const recapTexte = selecteur.querySelector('[data-lcdp-selecteur-date-periode]');
      if (!contenu || !annees || !message || !recap || !recapTexte) throw Error('Sélecteur de date indisponible.');
      const identite = elem('div', 'lcdp-wrapper-panier__identite');
      identite.append(
        elem('strong', 'lcdp-aboreza-catalogue__nom', 'Abonnement ' + nom + ' (' + code + ')'),
        elem('p', 'lcdp-text-muted', duree)
      );
      const actions = elem('div', 'lcdp-dialogue-ref__actions lcdp-dialogue-ref__actions--choix');
      const precedent = elem('button', 'lcdp-dialogue-ref__bouton lcdp-dialogue-ref__bouton--secondaire lcdp-button--compact lcdp-button--neutre', 'Retour');
      const suivant = elem('button', 'lcdp-dialogue-ref__bouton lcdp-dialogue-ref__bouton--principal lcdp-button--compact lcdp-button--foret', 'Confirmer');
      precedent.type = suivant.type = 'button';
      actions.append(precedent, suivant);
      contenu.append(identite, selecteur, actions);
      precedent.addEventListener('click', () => finir(null));
      let lireDate = () => null;
      let validerDate = async () => true;
      suivant.addEventListener('click', async () => {
        if (suivant.disabled) return;
        suivant.disabled = true;
        if (!await validerDate()) { suivant.disabled = false; return; }
        const date = lireDate();
        if (!date) { suivant.disabled = false; return; }
        afficherAttenteFormules('Vérification de la date de démarrage…');
        finir(date);
      });

      // Un seul écran : seul le contenu de la zone de choix de date dépend de la formule.
      if (offre.formule === '1J') {
        const dateValide = date => /^\d{4}-\d{2}-\d{2}$/.test(String(date || '')) &&
          Number.isFinite(Date.parse(date + 'T12:00:00Z')) &&
          new Date(date + 'T12:00:00Z').toISOString().slice(0,10) === date;
        const min = offre.dateMin, max = offre.dateMax;
        const autorisee = date => dateValide(date) && date >= min && date <= max;
        if (!dateValide(min) || !dateValide(max) || min > max) {
          message.textContent = 'Aucune date de démarrage disponible.';
          message.hidden = false;
          suivant.disabled = true;
          return;
        }
        let selection = autorisee(datePreselectionnee) ? datePreselectionnee : min;
        let mois = selection.slice(0,7);
        const modele = selecteur.querySelector('[data-lcdp-date-jour-modele]');
        if (!modele?.content?.firstElementChild) throw Error('Sélecteur de journée indisponible.');
        const champ = modele.content.firstElementChild.cloneNode(true);
        const ouvrir = champ.querySelector('[data-lcdp-date-jour-ouvrir]');
        const valeur = champ.querySelector('[data-lcdp-date-jour-valeur]');
        const calendrier = champ.querySelector('[data-lcdp-date-jour-calendrier]');
        const grilleHote = champ.querySelector('[data-lcdp-date-jour-grille]');
        const horizon = champ.querySelector('[data-lcdp-date-jour-horizon]');
        const moisParis = new Intl.DateTimeFormat('fr-FR',{year:'numeric',month:'2-digit',timeZone:'Europe/Paris'}).formatToParts(new Date());
        const anneeParis = Number(moisParis.find(p=>p.type==='year')?.value);
        const numeroMoisParis = Number(moisParis.find(p=>p.type==='month')?.value);
        const [anneeMax,moisMax] = max.slice(0,7).split('-').map(Number);
        const limiteMois = (anneeMax-anneeParis)*12+moisMax-numeroMoisParis;
        const libelleHorizon = limiteMois === 0 ? 'M' : 'M+'+limiteMois;
        const corps = modelesJour.calendrier.querySelector('.lcdp-box-calendrier-mois__body').cloneNode(true);
        corps.setAttribute('aria-label','Calendrier de choix de la date de démarrage');
        const precedentMois = corps.querySelector('[data-lcdp-calendrier-mois-prev]');
        const prochainMois = corps.querySelector('[data-lcdp-calendrier-mois-next]');
        dessinerChevronCommande(precedentMois,'prev');
        dessinerChevronCommande(prochainMois,'next');
        const titreMois = corps.querySelector('[data-lcdp-calendrier-mois-current]');
        const grille = corps.querySelector('[data-lcdp-calendrier-mois-grid]');
        const formatDate = new Intl.DateTimeFormat('fr-FR',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
        const formatMois = new Intl.DateTimeFormat('fr-FR',{month:'long',year:'numeric',timeZone:'UTC'});
        const libelle = date => { const t = formatDate.format(new Date(date+'T12:00:00Z')); return t.charAt(0).toUpperCase()+t.slice(1); };
        const decaler = (cle,delta) => {const [an,m] = cle.split('-').map(Number);return new Date(Date.UTC(an,m-1+delta,1,12)).toISOString().slice(0,7);};
        function afficherMois() {
          const debut = new Date(mois+'-01T12:00:00Z');
          const offset = (debut.getUTCDay()+6)%7;
          const nb = new Date(Date.UTC(debut.getUTCFullYear(),debut.getUTCMonth()+1,0,12)).getUTCDate();
          titreMois.textContent = formatMois.format(debut);
          precedentMois.disabled = mois <= min.slice(0,7);
          prochainMois.disabled = mois >= max.slice(0,7);
          horizon.hidden = !prochainMois.disabled;
          horizon.textContent = horizon.hidden ? '' : 'Cet abonnement ne peut pas être souscrit au-delà de '+libelleHorizon+'.';
          grille.replaceChildren();
          for(let i=0;i<offset;i++){const vide=elem('span');vide.setAttribute('aria-hidden','true');grille.append(vide);}
          for(let jour=1;jour<=nb;jour++){
            const date = mois+'-'+String(jour).padStart(2,'0');
            const b = modelesJour.jour.cloneNode(true);
            b.querySelector('[data-lcdp-card-jour-mois-number]').textContent=String(jour);
            b.querySelector('.lcdp-box-card-jour-in-calendrier-mois__slots')?.remove();
            b.dataset.lcdpDateJourIso=date;
            b.setAttribute('aria-label',libelle(date));
            b.disabled=!autorisee(date);
            b.setAttribute('aria-pressed',String(date===selection));
            b.addEventListener('click',()=>{
              if(!autorisee(date))return;
              selection=date;
              valeur.textContent=libelle(selection);
              fermerCalendrier();
            });
            grille.append(b);
          }
        }
        function fermerCalendrier() {
          calendrier.hidden=true;
          ouvrir.setAttribute('aria-expanded','false');
          suivant.disabled=!autorisee(selection);
          ouvrir.focus();
        }
        precedentMois.addEventListener('click',()=>{if(mois>min.slice(0,7)){mois=decaler(mois,-1);afficherMois();}});
        prochainMois.addEventListener('click',()=>{if(mois<max.slice(0,7)){mois=decaler(mois,1);afficherMois();}});
        ouvrir.addEventListener('click',()=>{
          if(!calendrier.hidden){fermerCalendrier();return;}
          mois=selection.slice(0,7);afficherMois();
          calendrier.hidden=false;ouvrir.setAttribute('aria-expanded','true');suivant.disabled=true;
        });
        valeur.textContent=libelle(selection);
        grilleHote.append(corps);
        annees.append(champ);
        lireDate=()=>selection;
        validerDate=async()=>autorisee(selection)&&calendrier.hidden;
        suivant.disabled=false;
        return;
      }

      const dates = Array.isArray(offre.debuts) ? offre.debuts : [];
      const parAnnee = new Map();
      for (const date of dates) {
        const annee = String(date).slice(0, 4);
        if (!parAnnee.has(annee)) parAnnee.set(annee, []);
        parAnnee.get(annee).push(date);
      }
      let selection = dates.includes(datePreselectionnee) ? datePreselectionnee : null;
      const boutons = [];
      const moisDuree = { '1M': 1, '3M': 3, '5M': 5, '10M': 10, '11M': 11, '12M': 12 }[offre.formule];
      function actualiserRecap() {
        if (!selection || !moisDuree || !/^\d{4}-\d{2}-\d{2}$/.test(selection)) {
          recap.hidden = true;
          return;
        }
        const debut = new Date(selection + 'T12:00:00Z');
        if (Number.isNaN(debut.getTime())) { recap.hidden = true; return; }
        const fin = new Date(Date.UTC(debut.getUTCFullYear(), debut.getUTCMonth() + moisDuree, 0, 12));
        const formater = date => new Intl.DateTimeFormat('fr-FR', {
          timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric'
        }).format(date);
        recapTexte.textContent = 'Du ' + formater(debut) + ' au ' + formater(fin);
        recap.hidden = false;
      }

      for (const [annee, debuts] of parAnnee) {
        const bloc = elem('section', 'lcdp-aboreza-demarrage__annee');
        const titreAnnee = elem('h3', 'lcdp-text-strong-left', annee);
        bloc.append(titreAnnee);
        const grille = elem('div', 'lcdp-box-calendrier-an__months');
        for (const date of debuts) {
          const b = elem('button', 'lcdp-box-calendrier-an__month');
          b.type = 'button';
          const nomMois = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', month: 'long' })
            .format(new Date(date + 'T12:00:00Z'));
          b.append(elem('span', 'lcdp-aboreza-demarrage__mois-nom',
            '1er ' + nomMois.charAt(0).toUpperCase() + nomMois.slice(1)));
          b.append(elem('span', 'lcdp-aboreza-demarrage__mois-annee', annee));
          b.setAttribute('aria-pressed', String(date === selection));
          b.addEventListener('click', () => {
            selection = date;
            for (const ligne of boutons) ligne.bouton.setAttribute('aria-pressed', String(ligne.date === selection));
            actualiserRecap();
            suivant.disabled = false;
          });
          boutons.push({ bouton: b, date });
          grille.append(b);
        }
        bloc.append(grille);
        annees.append(bloc);
      }
      actualiserRecap();
      suivant.disabled = !selection;
      if (!dates.length) {
        message.textContent = 'Aucune date de démarrage disponible.';
        message.hidden = false;
        suivant.disabled = true;
      }
      lireDate = () => selection;
    }, composants.panier);
  }
  async function presenterCompatibilite(verification) {
    const { compatible, inclusions = [], dateDebut, dateFin, message } = verification;
    if (!compatible) {
      await bridge()?.informer?.(message || 'Choisissez une date de début permettant d’inclure les abonnements actuels.',{titre:'Date de démarrage',libelleBouton:'Fermer'});
      return false;
    }
    if (!inclusions.length) return true;
    return modal('Inclure vos abonnements',
      `Débuter l’abonnement le ${dateLibelle(dateDebut)} et inclure les abonnements actuels sur la période (${moisLibelle(dateDebut.slice(0, 7))} – ${moisLibelle(dateFin.slice(0, 7))}) ?`,
      [{ texte: 'Inclure', valeur: true, primaire: true }]);
  }
  // K1 conserve son formulaire de qualification (formule et date dans la même fenêtre).
  async function choisirOffre(offres) {
    return modalComposant('dialogue', 'Choisissez votre abonnement', (objet, finir) => {
      const texte = objet.querySelector('[data-lcdp-dialogue-text]');
      texte.textContent = 'Choisissez un abonnement puis sa date de démarrage.';
      const actions = objet.querySelector('[data-lcdp-dialogue-actions]');
      const choix = elem('select');
      offres.filter(o => o.disponible !== false).forEach(o => {
        const option = elem('option', '', nomFormule(o.formule)); option.value = o.formule; choix.append(option);
      });
      actions.append(champDialogueCentre('Abonnement', choix));
      const espace = elem('div', 'lcdp-box-dialogue-bouton__actions');
      actions.append(espace);
      const note = elem('p', 'lcdp-box-dialogue-bouton__text');
      actions.append(note);
      const reconstruire = () => {
        espace.replaceChildren();
        const offre = offres.find(o => o.formule === choix.value);
        if (!offre) return;
        let entree;
        if (offre.formule === '1J') {
          entree = elem('input'); entree.type = 'date'; entree.min = offre.dateMin; entree.max = offre.dateMax; entree.value = offre.dateMin;
        } else {
          entree = elem('select');
          for (const date of offre.debuts) {
            const option = elem('option', '', dateLibelle(date)); option.value = date; entree.append(option);
          }
        }
        entree.required = true;
        espace.append(champDialogueCentre('Date de démarrage choisie', entree));
        note.textContent = texteGarantieAcces(offre);
      };
      choix.addEventListener('change', reconstruire); reconstruire();
      const continuer = bouton('Continuer', true);
      continuer.addEventListener('click', async () => {
        const entree = espace.querySelector('input,select');
        if (!entree || !entree.value || !entree.validity.valid) { continuer.disabled=true;try{await bridge()?.informer?.('Choisissez une date de démarrage autorisée pour cet abonnement.',{libelleBouton:'Fermer'});}finally{continuer.disabled=false;entree?.focus();}return; }
        afficherAttenteFormules('Préparation de vos accès…');
        finir({ formule: choix.value, dateDebut: entree.value });
      });
      actions.append(continuer);
    });
  }
  // Réutiliser le chevron compact de la navigation COMMANDE.
  function dessinerChevronCommande(bouton,direction){
    const ns='http://www.w3.org/2000/svg';
    const svg=document.createElementNS(ns,'svg');
    for(const [k,v] of Object.entries({viewBox:'0 0 12 12',width:'10',height:'10','aria-hidden':'true',focusable:'false'}))svg.setAttribute(k,v);
    svg.classList.add('lcdp-box-carousel__chevron');
    const trace=document.createElementNS(ns,'path');
    for(const [k,v] of Object.entries({d:direction==='prev'?'M 8 2 L 4 6 L 8 10':'M 4 2 L 8 6 L 4 10',fill:'none',stroke:'currentColor','stroke-width':'1.7','stroke-linecap':'round','stroke-linejoin':'round'}))trace.setAttribute(k,v);
    svg.append(trace);bouton.replaceChildren(svg);
  }
  async function informerContrainte(p) {
    const modele = await lireObjet('/HTMLBASE/04-consignes-planification-panier.html', '[data-lcdp-planification-panier]');
    return modalComposant('panier', 'PLANIFIEZ VOS ACCÈS À LA COMMANDE', (objet, finir, workflow) => {
      workflow.classList.add('lcdp-aboreza-preparation');
      const contenu = objet.querySelector('[data-lcdp-panier-content]');
      const planification = modele.cloneNode(true);
      const precedent = planification.querySelector('[data-lcdp-planification-retour]');
      const continuer = planification.querySelector('[data-lcdp-planification-continuer]');
      const resume = planification.querySelector('[data-lcdp-planification-resume]');
      const regles = planification.querySelector('[data-lcdp-planification-regles]');
      if (!contenu || !precedent || !continuer || !resume || !regles) throw Error('Écran de planification indisponible.');
      precedent.addEventListener('click', () => finir('retour'));
      continuer.addEventListener('click', () => finir(true));
      resume.append(creerResumeAbonnement(p, 'preparation'));
      contenu.append(planification);
      const icones = {
        parc: '<path d="M12 22s7-4.4 7-11a7 7 0 1 0-14 0c0 6.6 7 11 7 11Z"/><circle cx="12" cy="11" r="2.5"/>',
        calendrier: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4M17 3v4M3 10h18M8 14h3"/>',
        flexibilite: '<path d="M3 7h15m-4-4 4 4-4 4M21 17H6m4-4-4 4 4 4"/>',
        temps: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>'
      };
      function ajouterRegle(icone, titreRegle, description, alerte = false) {
        const ligneRegle = elem('div', 'lcdp-aboreza-preparation__regle' +
          (alerte ? ' lcdp-aboreza-preparation__regle--alerte' : ''));
        const picto = elem('span', 'lcdp-aboreza-preparation__icone');
        picto.setAttribute('aria-hidden', 'true');
        picto.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' +
          icones[icone] + '</svg>';
        const paragraphe = elem('p');
        paragraphe.append(elem('strong', '', titreRegle + ' : '), document.createTextNode(description));
        ligneRegle.append(picto, paragraphe);
        regles.append(ligneRegle);
      }
      ajouterRegle('parc', 'Multi-parcs autorisé',
        'si vous planifiez plusieurs accès, vous pouvez changer de parc à chaque retour sur le planning.');
      ajouterRegle('calendrier', 'Quantité à planifier', texteQuantiteGarantie(p) + (p.formule === '1J' ? '' : ' Le planning avance automatiquement de mois en mois.'));
      ajouterRegle('flexibilite', 'Accès modifiables',
        'Les accès que vous planifiez dans le cadre de votre commande (garantie d’accès) sont modifiables après votre commande si vous le souhaitez');
      ajouterRegle('temps', 'Délai de 15 minutes',
        'à chaque accès planifié, vous disposez de 15 min pour passer à l’étape suivante (nouvel accès ou paiement).', true);
      if (p.nbDejaReserves > 0) {
        regles.append(elem('p', 'lcdp-aboreza-preparation__deja-reserves',
          p.nbSelectionnes + ' accès requis déjà couverts ; il reste ' +
          Math.max(0, p.nbAccesRequis - p.nbSelectionnes) + ' accès à planifier.'));
      }
    }, composants.panier);
  }

  // Les quantités sont celles du panier confirmé par le serveur, sans barème local.
  function texteQuantiteGarantie(p) {
    const total = Number(p.nbAccesRequis);
    const quantite = n => n + ' accès';
    if (p.formule === '1J') return Number.isInteger(total) && total >= 0
      ? quantite(total) + ' à planifier le jour choisi.'
      : 'la quantité à planifier pour le jour choisi est indisponible.';
    const q = Array.isArray(p.quotasGacc) && p.quotasGacc.length
      ? p.quotasGacc.map(Number)
      : Array.isArray(p.mois) ? p.mois.map(m => Number(m.attendu)) : [];
    if (q.length && q.every(n => Number.isInteger(n) && n >= 0)) {
      const detail = q.map((n, i) => quantite(n) + (i === 0 ? ' le premier mois' : i === 1 ? ' le deuxième mois' : ' le mois ' + (i + 1)));
      return 'planifiez ' + new Intl.ListFormat('fr', { style: 'long', type: 'conjunction' }).format(detail) + '.';
    }
    const mois = Number(p.nbMoisGuides);
    if (Number.isInteger(total) && total >= 0 && Number.isInteger(mois) && mois > 0) {
      return quantite(total) + ' à planifier sur ' + mois + (mois === 1 ? ' mois.' : ' mois consécutifs.');
    }
    return 'la quantité à planifier est momentanément indisponible.';
  }

  function texteGarantieAcces(p) {
    const total = Number(p.nbAccesRequis);
    const q = Array.isArray(p.quotasGacc) ? p.quotasGacc : Array.isArray(p.mois) ? p.mois.map(m => Number(m.attendu)) : [];
    if (p.formule === '1J') return `Planifiez ${total} accès sur la journée choisie.`;
    if (!q.length) return `${total} accès à planifier sur ${p.nbMoisGuides} mois consécutifs.`;
    const detail = q.map((n,i) => `mois ${i+1} : ${n}`).join(' ; ');
    return `${total} accès à planifier (${detail}).`;
  }

  // Le résumé compact dérive toujours de la carte abonnement commune.
  function creerResumeAbonnement(p, variante) {
    const resume = composants.carte.cloneNode(true);
    const ligne = resume.querySelector('.lcdp-box-card-abonnement__row--main');
    const nom = ligne?.querySelector('[data-lcdp-card-abonnement-type]');
    const debut = ligne?.querySelector('[data-lcdp-card-abonnement-debut]');
    const itemNom = nom?.parentElement, itemDate = debut?.parentElement;
    if (!ligne || !itemNom || !itemDate) throw Error('Carte abonnement commune incomplète.');
    const iso = String(p.dateDebut || '');
    const dateCourte = /^\d{4}-\d{2}-\d{2}$/.test(iso);
    const formule = String(p.formule || '');
    const date = dateCourte
      ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(variante === 'panier' ? 0 : 2, 4)
      : dateLibelle(p.dateDebut);
    if (variante === 'preparation' || variante === 'suivi') {
      resume.replaceChildren(ligne);
      resume.classList.add('lcdp-aboreza-preparation__resume');
      itemNom.querySelector('.lcdp-box-card-abonnement__label').textContent = 'Abonnement';
      itemDate.querySelector('.lcdp-box-card-abonnement__label').textContent = variante === 'suivi' ? 'Début prévu' : 'Date de début';
      nom.textContent = variante === 'suivi' ? (formule.toUpperCase() === '12M' ? '1A' : formule.toUpperCase()) : nomFormule(p.formule);
      debut.textContent = date;
      return resume;
    }
    const panier = variante === 'panier';
    const prefixe = panier ? 'lcdp-panier-existant__' : 'lcdp-aboreza-suivi__';
    ligne.className = prefixe + (panier ? 'ligne' : 'details');
    function champ(item, libelle, texte, estDate) {
      const etiquette = item.querySelector('.lcdp-box-card-abonnement__label');
      etiquette.className = prefixe + (panier ? 'legende' : 'libelle');
      etiquette.textContent = libelle;
      const montant = elem('strong', prefixe + 'valeur', texte);
      // Même balisage que les variantes historiques, sans actions ni mentions d'abonnement actif.
      const conteneur = elem('div', prefixe + (panier ? 'col' : 'champ') +
        (panier && estDate ? ' ' + prefixe + 'col--date' : ''));
      conteneur.append(etiquette, montant);
      return conteneur;
    }
    const formuleAffichee = panier ? formule : formule.toUpperCase() === '12M' ? '1A' : formule.toUpperCase();
    const champs = [champ(itemNom, 'Abonnement', formuleAffichee, false),
      champ(itemDate, 'Début prévu', date, true)];
    ligne.replaceChildren(...champs);
    return ligne;
  }

  // Un seul gabarit et un seul rendu de progression pour le calendrier et le panier.
  function creerCarteSuivi(p, variante = 'suivi') {
    const carte = composants.suivi.cloneNode(true);
    const emplacement = carte.querySelector('[data-lcdp-suivi-resume]');
    const ligne = carte.querySelector('[data-lcdp-suivi-compteur]');
    const valeur = ligne?.querySelector('[data-lcdp-suivi-valeur]');
    const groupes = carte.querySelector('[data-lcdp-suivi-mois]');
    const modeleMois = carte.querySelector('[data-lcdp-suivi-modele-mois]');
    if (!emplacement || !ligne || !valeur || !groupes || !modeleMois?.content.firstElementChild)
      throw Error('Carte de suivi commune incomplète.');
    const panier = variante === 'panier';
    const mois = Array.isArray(p.mois) ? p.mois : [];
    const total = panier ? Math.max(0, Number(p.nbAccesRequis) || 0)
      : Number(p.nbAccesRequis) || mois.reduce((n, m) => n + Number(m.attendu || 0), 0);
    const planifies = panier ? Math.max(0, Number(p.nbSelectionnes) || 0)
      : mois.reduce((n, m) => n + Math.min(Number(m.selectionnes || 0), Number(m.attendu || 0)), 0);
    emplacement.replaceWith(creerResumeAbonnement(p, variante));
    valeur.textContent = planifies + ' sur ' + total;
    if (panier) {
      ligne.className = 'lcdp-panier-existant__progres-ligne';
      ligne.firstElementChild.removeAttribute('class');
      valeur.removeAttribute('class');
    }
    mois.forEach(m => {
      const groupe = modeleMois.content.firstElementChild.cloneNode(true);
      const cases = groupe.querySelector('.lcdp-aboreza-suivi__cases');
      const legende = groupe.querySelector('.lcdp-aboreza-suivi__mois-libelle');
      const attendu = Number(m.attendu || 0);
      const selectionnes = Number(m.selectionnes || 0);
      for (let i = 0; i < attendu; i++) {
        const caseAcces = elem('span', 'lcdp-aboreza-suivi__case' +
          (i < selectionnes ? ' lcdp-aboreza-suivi__case--faite' : ''));
        caseAcces.setAttribute('aria-hidden', 'true');
        cases.append(caseAcces);
      }
      legende.children[0].textContent = new Intl.DateTimeFormat('fr-FR', {
        timeZone: 'UTC', month: 'short'
      }).format(new Date(m.mois + '-01T12:00:00Z'));
      legende.children[1].textContent = Math.min(selectionnes, attendu) + '/' + attendu;
      groupes.append(groupe);
    });
    modeleMois.remove();
    return carte;
  }
  function miseAJourBandeau() {
    const hote = bridge()?.hoteBandeau?.();
    if (!hote) return;
    if (!courant) {
      bandeau?.remove(); carteAbonnement?.remove();
      bandeau = null; carteAbonnement = null;
      return;
    }
    const carte = creerCarteSuivi(courant);
    carte.classList.add('lcdp-aboreza-suivi--progression');
    const abonnement = carte.querySelector('[data-lcdp-box-card-abonnement]');
    if (!abonnement) throw Error('Carte abonnement de référence indisponible.');
    abonnement.setAttribute('aria-label', 'Abonnement');
    // Le bon reste accessible après une erreur ou un retour depuis la commande.
    if (courant.complet && courant.statut === 'pret_paiement') {
      const commander = bouton('Commander', true);
      commander.addEventListener('click', async () => {
        if (occupe || !courant?.complet || courant.statut !== 'pret_paiement') return;
        occupe = true;
        commander.disabled = true;
        try { await afficherRecap(courant); }
        finally { occupe = false; commander.disabled = false; }
      });
      carte.append(commander);
    }
    bandeau?.remove(); carteAbonnement?.remove();
    bandeau = carte;
    carteAbonnement = abonnement;
    const suiviJour = hote.querySelector('[data-lcdp-jour-suivi]');
    const suiviMois = hote.querySelector('[data-lcdp-mois-suivi]');
    const suiviPlanning = suiviJour || suiviMois;
    if (suiviPlanning) {
      carteAbonnement.classList.add('lcdp-aboreza-resume-planning');
      const compteur = bandeau.querySelector('[data-lcdp-suivi-compteur]');
      const valeur = compteur?.querySelector('[data-lcdp-suivi-valeur]');
      compteur?.querySelector('.lcdp-aboreza-suivi__progression-libelle')?.remove();
      if (valeur) compteur.setAttribute('aria-label', 'Accès planifiés : ' + valeur.textContent);
      const groupes = bandeau.querySelector('[data-lcdp-suivi-mois]');
      groupes?.querySelectorAll('.lcdp-aboreza-suivi__mois-groupe').forEach(groupe => {
        const libelle = groupe.querySelector('.lcdp-aboreza-suivi__mois-libelle');
        if (libelle) {
          groupe.setAttribute('aria-label', Array.from(libelle.children, enfant => enfant.textContent).join(' : '));
          libelle.remove();
        }
      });
      if (groupes && compteur) groupes.after(compteur);
      suiviPlanning.replaceChildren(carteAbonnement, bandeau);
    } else {
      const fermeture = hote.querySelector('.lcdp-box-calendrier-mois__close, .lcdp-box-calendrier-jour__close');
      if (fermeture) fermeture.after(bandeau, carteAbonnement);
      else hote.prepend(bandeau, carteAbonnement);
    }
  }
  async function entrerDansCalendrier(p){
    // Le planning n'est nécessaire qu'à cette transition, pas à l'ouverture du catalogue.
    afficherAttenteFormules('Chargement du planning');
    await bridge()?.preparerPlanning?.();
    fermerVueEtapes();
    courant=p;
    bridge()?.changerMode?.(true);
    miseAJourBandeau();
    bridge()?.viderCache?.();
    await bridge().ouvrirCatalogueParcs(p.moisActif);
  }
  async function quitterTunnel(){
    // Une sortie explicite conserve le panier et sa source.
    tunnelOuvert=false;
    if (bridge()?.retourBoutique?.() === true) return 'navigation_sortie';
    // Ne révéler la navigation et la grille que lorsqu'elles sont disponibles.
    await bridge()?.preparerRetourPlanning?.();
    fermerVueEtapes();
    const avaitPanier=Boolean(courant);
    courant=null;
    bridge()?.changerMode?.(false);
    miseAJourBandeau();
    if(avaitPanier){
      bridge()?.viderCache?.();
      const parts=new Intl.DateTimeFormat('fr-FR',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit'}).formatToParts(new Date());
      const v=x=>parts.find(p=>p.type===x)?.value;
      await bridge()?.allerMois?.(v('year')+'-'+v('month'));
    }
    bridge()?.afficherCadreCommande?.(false);
  }
  // Même grille commerciale que le tableau des abonnements, limitée au pivot 1A.
  async function lireOffresTarifairesAbonnement() {
    // Catalogue public : même requête sans cookies que le tableau des abonnements.
    const reponse=await fetch(ENDPOINT+'/offres-abonnements',{
      credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(15000),
      headers:{Accept:'application/json'}
    });
    const data=await reponse.json();
    if(!reponse.ok||data?.ok!==true||!Array.isArray(data.offres))throw Error('Offres indisponibles.');
    return data.offres;
  }
  async function lireOffreDetailAbonnement(code) {
    const tarifs = await lireOffresTarifairesAbonnement();
    const o=tarifs.find(o=>o.groupeabo===code);
    if(!o)throw Error('Le détail de cette offre est indisponible.');
    return o;
  }
  // Même card et même dialogue pour le catalogue de commande et le bienfaiteur.
  async function ouvrirCardDetailAbonnement(o, declencheur, parametres, {formuleAjout=null,pret=()=>{}}={}) {
    const workflow=declencheur.closest('[data-lcdp-box-workflow-commande]');
    const inertInitial=workflow?.inert;
    let dialogue,enveloppe;
    try{
      dialogue=await lireObjet('/HTMLBASE/02-dialogue-reference-information.html','[data-lcdp-dialogue-reference="information"]');
      const titre=dialogue.querySelector('[data-lcdp-dialogue-titre]');
      const message=dialogue.querySelector('[data-lcdp-dialogue-message]');
      const fermer=dialogue.querySelector('[data-lcdp-dialogue-action="compris"]');
      const carteDialogue=dialogue.querySelector('.lcdp-dialogue-ref__card');
      if(!titre||!message||!fermer||!carteDialogue)throw Error('Dialogue INFORMATION incomplet.');
      dialogue.dataset.lcdpDialogueContext='conteneur';
      dialogue.classList.add('lcdp-offre-abonnement__dialogue');
      dialogue.removeAttribute('aria-describedby');
      dialogue.querySelector('.lcdp-dialogue-ref__icone')?.remove();
      titre.textContent='Détail de votre abonnement';
      const ligne=await window.LCDP_creerCardAboStandardDetail(o,parametres);
      const contenu=elem('div','lcdp-offre-abonnement');
      const note=elem('p','lcdp-box-formulaire__note lcdp-box-formulaire__note--after-control');
      note.append('* Les extensions d’invitation sont commandées séparément si besoin.');
      contenu.append(ligne,note);
      message.replaceWith(contenu);
      fermer.closest('.lcdp-dialogue-ref__actions')?.remove();
      const croix=elem('button','lcdp-box-dialogue-bouton__close','×');
      croix.type='button';croix.setAttribute('aria-label','Fermer');
      carteDialogue.append(croix);
      const hote=document.getElementById('lcdp-planifier-dialogues-slot');
      if(!hote)throw Error('Emplacement de dialogue indisponible.');
      if(workflow)workflow.inert=true;
      return await new Promise(resolve=>{
        let clos=false;
        const clore=(action=null)=>{
          if(clos)return;
          clos=true;
          dialogue.removeEventListener('keydown',clavier);
          resolve(action);
        };
        let lienAjout=null;
        if(formuleAjout){
          const zonePrivileges=ligne.querySelector('.lcdp-offre-abonnement__privileges');
          if(optionsChoisies.has(formuleAjout)){
            const ajouts=optionsChoisies.get(formuleAjout);
            const recapAjouts=lienAjouterPrivileges(formuleAjout,()=>{});
            recapAjouts.textContent='Ajout de privilèges : '+ajouts.join(' · ');
            zonePrivileges.append(recapAjouts);
          }else{
            lienAjout=lienAjouterPrivileges(formuleAjout,()=>clore('ajouter'));
            zonePrivileges.append(lienAjout);
          }
        }
        const clavier=e=>{
          if(e.key==='Escape'){e.preventDefault();e.stopPropagation();clore();}
          else if(e.key==='Tab'){
            e.preventDefault();
            const cibles=[lienAjout,croix].filter(c=>c&&(c===croix||c.hasAttribute('href')));
            const index=cibles.indexOf(document.activeElement);
            cibles[index<0?(e.shiftKey?cibles.length-1:0):(index+(e.shiftKey?-1:1)+cibles.length)%cibles.length].focus();
          }
        };
        croix.addEventListener('click',()=>clore(),{once:true});
        dialogue.addEventListener('keydown',clavier);
        dialogue.addEventListener('click',e=>{if(e.target===dialogue)clore();});
        enveloppe=elem('div');
        enveloppe.append(dialogue);hote.append(enveloppe);
        dialogue.tabIndex=-1;dialogue.focus({preventScroll:true});
        pret();
      });
    }finally{dialogue?.remove();enveloppe?.remove();if(workflow)workflow.inert=inertInitial;}
  }
  async function ouvrirDetailBienfaiteur(offre, declencheur, pret=()=>{}) {
    try {
      const o=await lireOffreDetailAbonnement(offre.codeTarif);
      if(o.nomabo.toUpperCase()!==offre.nomTarif.toUpperCase()||centimesBienfaiteur(o.prixabottc)!==offre.prix)throw Error('Le détail de cette offre est indisponible.');
      await ouvrirCardDetailAbonnement(o, declencheur, {
        code:offre.codeTarif,duree:offre.duree+' mois',debut:periodeBienfaiteur(offre),detail:'Paiement en 1X',avecSouscription:false
      }, {pret});
    }catch(e){pret();await retourCommande(e,'Détail de votre abonnement indisponible.');}
  }
  // Branche bienfaiteur : deux étapes, commande et règlement unique.
  // Les tarifs et la compatibilité sont lus dans les services existants.
  const euroBienfaiteur = centimes => new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'}).format(centimes/100);
  const centimesBienfaiteur = montant => {
    const n=Number(montant);
    if (!Number.isFinite(n)||n<0) throw Error('Tarif indisponible.');
    return Math.round(n*100);
  };
  function ligneBienfaiteur(liste, nom, valeur) {
    const ligne=elem('div','lcdp-box-card-recaporder__row');
    ligne.append(elem('dt','',nom),elem('dd','',valeur));
    liste.append(ligne);
  }
  // Le nom commercial et le code restent deux données distinctes du tarif.
  function nomCommercialAbonnement(nomabo, ...codes) {
    if (typeof nomabo !== 'string' || !nomabo.trim()) throw Error('Nom commercial de l’abonnement indisponible.');
    let nom = nomabo.trim();
    for (const code of new Set(codes.filter(Boolean))) {
      for (const suffixe of [' (' + code + ')', ' ' + code]) {
        if (nom.toUpperCase().endsWith(suffixe.toUpperCase())) {
          nom = nom.slice(0, -suffixe.length).trim();
          break;
        }
      }
    }
    if (!nom) throw Error('Nom commercial de l’abonnement indisponible.');
    return nom;
  }
  function identiteAbonnement(formule, tarifs) {
    const code = formule === '12M' ? '1A' : formule;
    const tarif = tarifs.find(o => o.groupeabo === code);
    if (!tarif) throw Error('Le nom de cet abonnement est indisponible.');
    const nom = nomCommercialAbonnement(tarif.nomabo, formule, code).toLocaleUpperCase('fr-FR');
    const duree = nomFormule(formule);
    return {code, nom, duree, libelle: nom + ' (' + code + ') · ' + duree};
  }
  async function lireOffreBienfaiteur(){
    const reponse=await api('/bienfaiteur');
    const q=reponse.reprise||reponse.devis;
    if(!q||Number(q.dfaCentimes)!==15000||Number(q.tauxTva)!==10||!Number.isFinite(Number(q.prixAbonnementTtc))||Number(q.prixAbonnementTtc)<=0||!Array.isArray(q.options)||q.options.length!==0||!/^\d{4}-0[123]-01$/.test(q.dateDebut)||q.dateFin!==q.dateDebut.slice(0,4)+'-12-31')
      throw Error('L’offre bienfaiteur est indisponible.');
    const mois=Number(q.dateDebut.slice(5,7)),duree=13-mois;
    const formule=duree+'M',codeTarif=formule==='12M'?'1A':formule;
    if(q.formule!=null&&q.formule!==formule)throw Error('Formule bienfaiteur incohérente.');
    const nomCommercial=nomCommercialAbonnement(q.nomabo,formule);
    const prix=centimesBienfaiteur(q.prixAbonnementTtc);
    if(reponse.reprise&&(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(q.idpanier||'')||Number(q.totalCentimes)!==prix+15000||!/^(?:C-)?LCDP-\d{6}-[A-F0-9]{12}-[1-9]\d*$/.test(q.numeroCommande||'')))
      throw Error('La commande bienfaiteur est à vérifier.');
    if(!reponse.reprise&&typeof reponse.codeRequis!=='boolean')throw Error('Le contrôle du code de souscription est indisponible.');
    return {dateDebut:q.dateDebut,dateFin:q.dateFin,prix,nom:nomCommercial,nomTarif:q.nomabo.trim(),formule,codeTarif,duree,tauxTva:Number(q.tauxTva),dfa:15000,reprise:reponse.reprise||null,codeRequis:!reponse.reprise&&reponse.codeRequis===true,codeSouscription:null};
  }
  // Réutilisation du dialogue CHOIX et du champ générique, sans nouvelle CSS.
  async function demanderCodeSouscriptionBienfaiteur(){
    await chargerTemplates();
    const dialogue=await lireObjet('/HTMLBASE/02-dialogue-question-choix.html','[data-lcdp-dialogue-reference="choix"]');
    const titre=dialogue.querySelector('[data-lcdp-dialogue-titre]');
    const texte=dialogue.querySelector('[data-lcdp-dialogue-message]');
    const actions=dialogue.querySelector('.lcdp-dialogue-ref__actions');
    const hote=document.getElementById('lcdp-planifier-dialogues-slot')||document.querySelector('.lcdp-planifier-wrapper');
    if(!titre||!texte||!actions||!hote)throw Error('Dialogue de souscription indisponible.');
    titre.textContent='Code de souscription';
    texte.textContent='Le code de souscription fourni par le club est nécessaire pour devenir membre bienfaiteur.';
    const entree=elem('input');
    entree.type='text';entree.required=true;entree.maxLength=256;entree.autocomplete='off';entree.spellcheck=false;
    entree.setAttribute('autocapitalize','off');
    texte.after(champGenerique('Votre code de souscription',entree));
    const annuler=elem('button','lcdp-dialogue-ref__bouton lcdp-dialogue-ref__bouton--secondaire','Annuler');
    const valider=elem('button','lcdp-dialogue-ref__bouton lcdp-dialogue-ref__bouton--principal','Valider');
    annuler.type=valider.type='button';
    actions.replaceChildren(annuler,valider);
    const precedent=document.activeElement;
    return new Promise(resolve=>{
      let ferme=false;
      const fermer=valeur=>{
        if(ferme)return;
        ferme=true;
        entree.value='';
        dialogue.removeEventListener('keydown',clavier);
        dialogue.remove();
        if(precedent?.isConnected)precedent.focus({preventScroll:true});
        resolve(valeur);
      };
      let notificationEnCours=false;
      const confirmer=async()=>{
        if(notificationEnCours||ferme)return;
        if(!entree.value.trim()){notificationEnCours=true;valider.disabled=true;try{await bridge()?.informer?.('Renseignez le code de souscription fourni par le club.',{libelleBouton:'Fermer'});}finally{notificationEnCours=false;valider.disabled=false;if(!ferme)entree.focus();}return;}
        afficherAttenteFormules('Vérification de votre code de souscription');
        fermer(entree.value);
      };
      const clavier=e=>{
        if(e.key==='Escape'){e.preventDefault();e.stopPropagation();fermer(null);}
        else if(e.key==='Enter'&&e.target===entree){e.preventDefault();confirmer();}
      };
      annuler.addEventListener('click',()=>fermer(null));
      valider.addEventListener('click',confirmer);
      dialogue.addEventListener('keydown',clavier);
      hote.append(dialogue);
      masquerAttenteFormules();
      entree.focus({preventScroll:true});
    });
  }
  async function enregistrerBienfaiteur(demandeId,options,totalCentimes,engagement){
    const endpoint=String(cfg.workerPaiementUrl||cfg.WORKER_PAIEMENT_URL||(typeof cfg.apiUrl==='function'?cfg.apiUrl('paiement-api'):'https://paiement-api.lacleduparc.fr')).replace(/\/+$/,'');
    const r=await fetch(endpoint+'/bienfaiteur/valider',{method:'POST',credentials:'include',cache:'no-store',signal:AbortSignal.timeout(60000),headers:{Accept:'application/json','Content-Type':'application/json'},body:JSON.stringify({demandeId,options,totalCentimes,engagement})});
    const v=await r.json().catch(()=>null);
    if(!r.ok||v?.ok!==true)throw notifications().erreurServeur(r,v,v?.message||'Impossible de préparer le paiement bienfaiteur.');
    if(v.commande?.idpanier!==demandeId)throw Error('Référence de commande non confirmée.');
    if(v.termine&&v.commande?.statut==='paye'){
      if(!window.LCDP_origineCommande.quitter())window.location.assign(window.LCDP_urlMembre('/ESPACE-MEMBRE/accueil-membre.html'));return null;
    }
    const url=new URL(v.paymentPageUrl||'',window.location.href);
    const attendue=new URL(window.LCDP_urlMembre('/ESPACE-MEMBRE/paiement-stripe-membre.html'),window.location.href);
    if(url.origin!==attendue.origin||url.pathname!==attendue.pathname||url.searchParams.get('idpanier')!==demandeId)throw Error('Adresse de paiement inattendue.');
    return {commande:v.commande,url:url.href};
  }
  // Formulaire propriétaire en page, sans boîte de dialogue imbriquée.
  async function lireIdentiteCommande(){
    const base=String(cfg.workerMonCompteMembreUrl||cfg.WORKER_MON_COMPTE_MEMBRE_URL||
      (typeof cfg.apiUrl==='function'?cfg.apiUrl('mon-compte-membre-api'):'')).replace(/\/+$/,'');
    if(!base)throw Error('Le service du compte membre est indisponible.');
    const r=await fetch(base+'/compte',{method:'GET',credentials:'include',cache:'no-store',
      signal:AbortSignal.timeout(15000),headers:{Accept:'application/json'}});
    const v=await r.json().catch(()=>null);
    if(!r.ok||v?.ok!==true||!v.compte)throw Error('Impossible de récupérer vos informations personnelles.');
    const c=v.compte;
    const identite={nom:String(c.nom||'').trim(),prenom:String(c.prenom||'').trim(),email:String(c.email||'').trim(),adresse1:String(c.adresse1||'').trim(),adresse2:String(c.adresse2||'').trim(),adresse3:String(c.adresse3||'').trim()};
    if(!identite.nom||!identite.prenom||!identite.email)throw Error('Vos informations personnelles sont incomplètes.');
    return identite;
  }
  // Réutiliser CHOIX pour quitter, sans supprimer le panier ni démonter l'étape.
  function sortieEtapeConfirmee(workflow, finir) {
    let confirmationEnCours = false;
    return async valeur => {
      if (confirmationEnCours) return;
      if (valeur !== null) { finir(valeur); return; }
      confirmationEnCours = true;
      const focusInitial = document.activeElement;
      const inertInitial = workflow.inert;
      let accord = false;
      workflow.inert = true;
      try {
        accord = await modalChoixCommande(
          'Annuler la commande ?',
          'Souhaitez-vous quitter le tunnel de commande et revenir à la page d’origine ? Un panier déjà enregistré reste conservé.',
          [{texte:'Poursuivre la commande',valeur:false},
           {texte:'Oui, quitter',valeur:true,primaire:true}],
          {focusSecondaire:true}
        ) === true;
        if (accord) finir(null);
      } catch (erreur) {
        console.error('Confirmation de sortie indisponible :', erreur);
        try {
          await bridge()?.alerter?.('La confirmation de sortie est indisponible. Vous restez dans la commande.',{libelleBouton:'Fermer'});
        } catch (erreurDialogue) {
          console.error('Information de sortie indisponible :', erreurDialogue);
        }
      } finally {
        workflow.inert = inertInitial;
        confirmationEnCours = false;
        if (!accord && focusInitial?.isConnected) focusInitial.focus({preventScroll:true});
      }
    };
  }
  // Variante d'affichage : reprendre le bandeau membre existant, sans navigation.
  function bandeauCommandeMembre(){
    const source=document.querySelector('#lcdp-bandeau-slot .lcdp-box-bandeau-nav');
    if(!source)throw Error('Bandeau membre indisponible.');
    const copie=source.cloneNode(true);
    copie.removeAttribute('data-lcdp-box-bandeau-nav');
    copie.querySelectorAll('[data-lcdp-burger-slot],.lcdp-box-bandeau-nav__burger-slot').forEach(element=>element.remove());
    const lien=copie.querySelector('.lcdp-box-bandeau-nav__logo-link');
    if(!lien)throw Error('Identité du bandeau membre indisponible.');
    const identite=elem('div',lien.className);
    identite.append(...lien.childNodes);
    lien.replaceWith(identite);
    copie.querySelectorAll('[data-site-src]').forEach(element=>element.removeAttribute('data-site-src'));
    copie.querySelectorAll('[data-lcdp-bandeau-nav-label]').forEach(element=>element.removeAttribute('data-lcdp-bandeau-nav-label'));
    return copie;
  }
  // Même coque et même montage que les étapes ABO-RÉZA, sans formulaire enveloppant.
  // Le bienfaiteur ne fournit que le contenu de l'étape au moteur ABO-RÉZA.
  function ecranCommande(modeleChoix,modeleCarrousel,contexteCommande,etape,etapeMax,nombreEtapes,titre,installer,actionPrincipale,confirmee,surMontage,presentationDeuxEtapes=false){
    const referenceCommande = presentationDeuxEtapes || contexteCommande==='Membre bienfaiteur';
    return modalComposant('recapitulatif','Commande — '+contexteCommande,(recap,finir,workflow)=>{
      workflow.classList.add('lcdp-aboreza-recapitulatif');
      recap.classList.add('lcdp-workflow-commande-box--recapitulatif','lcdp-paiement-refonte');
      // Les actions intermédiaires ne sont pas celles du règlement du bon.
      const actions=modeleChoix.querySelector('.lcdp-dialogue-ref__actions--choix')?.cloneNode(true);
      const navigation=modeleCarrousel.cloneNode(true);
      const precedent=navigation.querySelector('[data-lcdp-carousel-prev]');
      const suivant=navigation.querySelector('[data-lcdp-carousel-next]');
      const centre=navigation.querySelector('[data-lcdp-carousel-dots]');
      if(!actions||!centre||!precedent||!suivant)throw Error('Composants de commande incomplets.');
      const titreElement=elem('h2','lcdp-boxtext__title lcdp-boxtext__title--center','COMMANDE');
      const recapBienfaiteur=referenceCommande&&(actionPrincipale==='bon'||etape===nombreEtapes&&titre==='Bon de commande');
      const enteteCompact=referenceCommande&&(etape>1||actionPrincipale==='bon');
      const etiquette=elem('span',enteteCompact?'lcdp-etiquette-statut-membre lcdp-etiquette-statut-membre--compacte':'lcdp-etiquette-statut-membre',contexteCommande.toUpperCase());
      if(actionPrincipale==='bon'&&enteteCompact)titreElement.className='lcdp-box-formulaire__title';
      else if(enteteCompact)titreElement.classList.add('lcdp-boxtext__title--compact');
      // L'en-tête du bon réserve une place à la croix ; ici la navigation est symétrique.
      const entete=elem('header','lcdp-paiement-refonte__contenu');
      const sousTitre=elem('h3','lcdp-text-strong-left',titre);
      const nav=elem('div','lcdp-box-carousel__navigation');
      dessinerChevronCommande(precedent,'prev');dessinerChevronCommande(suivant,'next');
      precedent.removeAttribute('data-lcdp-carousel-prev');
      suivant.removeAttribute('data-lcdp-carousel-next');
      navigation.removeAttribute('aria-roledescription');
      navigation.setAttribute('data-lcdp-carousel-initialise','true');
      precedent.setAttribute('aria-label','Étape précédente');
      suivant.setAttribute('aria-label','Étape suivante déjà ouverte');
      precedent.disabled=referenceCommande||etape<=1;
      suivant.disabled=referenceCommande||etape>=etapeMax||etape>=nombreEtapes;
      const progression=elem('span','lcdp-step-progress__badge','Étape '+etape+(referenceCommande?'':' / '+nombreEtapes));
      progression.setAttribute('aria-live','polite');
      centre.replaceChildren(progression);
      centre.setAttribute('aria-label','Progression de la commande');
      nav.append(precedent.disabled?elem('span'):precedent,centre,suivant.disabled?elem('span'):suivant);
      nav.setAttribute('aria-label','Navigation entre les étapes');
      navigation.replaceChildren(nav);
      const statut=elem('div','lcdp-actions-centrees');
      statut.append(etiquette);
      if(referenceCommande&&actionPrincipale!=='bon'){
        const identification=elem('div','lcdp-paiement-refonte__identification');
        identification.append(titreElement,statut);
        navigation.classList.add('lcdp-box-carousel--progression');
        progression.classList.add('lcdp-step-progress__badge--texte');
        entete.append(identification,navigation);
      }else{
        entete.append(titreElement,statut);
        if(actionPrincipale!=='bon')entete.append(navigation);else titreElement.textContent='BON DE COMMANDE';
      }
      const contenu=elem('div','lcdp-paiement-refonte__contenu');
      if(referenceCommande){
        recap.classList.add('lcdp-paiement-refonte--bienfaiteur','lcdp-formulaire-unifie');
        contenu.classList.add('lcdp-box-formulaire--lecture','lcdp-box-formulaire--lecture-compacte','lcdp-box-formulaire--lecture-dense');
        if(!recapBienfaiteur)sousTitre.classList.add('lcdp-box-card-consultation__titre-rubrique');
        if(recapBienfaiteur&&actionPrincipale!=='bon')contenu.classList.add('lcdp-commande-recap-final');
      }
      const pied=elem('footer','lcdp-paiement-refonte__pied');
      // Le composant CHOIX possède deux colonnes de largeur identique.
      if(recapBienfaiteur){
        titreElement.textContent='BON DE COMMANDE N°';
      }else if(!referenceCommande)contenu.append(sousTitre);
      pied.append(actions);
      const mentions=[];
      if(contexteCommande==='Membre bienfaiteur'&&nombreEtapes>2&&actionPrincipale!=='bon'&&(etape===2||etape===3)){
        const article=etape===2?10:12;
        const objet=etape===2?'souscription d’un abonnement':'DFA personnelle';
        const mention=elem('div','lcdp-box-formulaire__note lcdp-paiement-refonte__mention-cgv');
        const cgv=elem('a','','CGV');
        cgv.href=window.LCDP_urlMembre('/ESPACE-MEMBRE/cgv-lcdp.html')+'#article-'+article;
        cgv.target='_blank';cgv.rel='noopener noreferrer';
        mention.append(cgv,' applicables ('+objet+')');
        mentions.push(mention);
      }
      recap.replaceChildren(...(referenceCommande?[bandeauCommandeMembre()]:[]),entete,contenu,...mentions,pied);
      precedent.addEventListener('click',()=>{if(etape>1&&!precedent.disabled)finir('retour');});
      suivant.addEventListener('click',()=>{if(etape<etapeMax&&etape<nombreEtapes&&!suivant.disabled)finir('avance');});
      const sortir=sortieEtapeConfirmee(workflow,finir);
      installer(contenu,actions,valeur=>{
        if(actionPrincipale==='confirmer'&&confirmee&&valeur==='confirmer')return;
        sortir(valeur);
      });
      if(actionPrincipale==='confirmer'||actionPrincipale==='suivant'){
        const principal=actions.querySelector('[data-lcdp-dialogue-action="confirmer"]');
        if(!principal)throw Error('Action principale de commande indisponible.');
        principal.textContent=referenceCommande&&etape===1?'Commander':actionPrincipale==='confirmer'?'Confirmer':'Suivant';
        if(referenceCommande&&actionPrincipale==='confirmer'){
          principal.classList.remove('lcdp-dialogue-ref__bouton--principal','lcdp-button--foret','lcdp-button-accueil-blue');
          principal.classList.add(etape===1?'lcdp-button-accueil-green':'lcdp-button-accueil-blue');
        }
        if(actionPrincipale==='confirmer'&&confirmee)principal.disabled=true;
      }
    },null,surMontage);
  }
  // Les flèches ne valident jamais une nouvelle étape.
  function transitionEtapeCommande(etape,etapeMax,action,nombreEtapes){
    if((action==='suivant'||action==='confirmer')&&etape<nombreEtapes){
      etape++;
      etapeMax=Math.max(etapeMax,etape);
    }else if(action==='avance'){
      if(etape<etapeMax&&etape<nombreEtapes)etape++;
    }else if(action==='retour'){
      if(etape>1)etape--;
    }else if(action===null){
      etape=0;
    }
    return {etape,etapeMax};
  }
  // Un parcours simple fournit ses étapes, pas un deuxième moteur.
  async function parcourirEtapesCommande({modeleChoix,modeleCarrousel,contexteCommande,etapes,depart=1,surPaiement,presentationDeuxEtapes=false}){
    const nombreEtapes=etapes.length;
    if(!Number.isInteger(depart)||depart<1||depart>nombreEtapes)throw Error('Étape de départ invalide.');
    let etape=depart,etapeMax=depart;
    const confirmations=new Set(etapes.slice(0,depart-1).flatMap((definition,index)=>definition.actionPrincipale==='confirmer'?[index+1]:[]));
    while(etape){
      const definition=etapes[etape-1];
      const navigation={etape,etapeMax,nombreEtapes,confirmee:confirmations.has(etape)};
      const suite=typeof definition.ouvrir==='function'
        ? await definition.ouvrir(navigation)
        : await ecranCommande(modeleChoix,modeleCarrousel,contexteCommande,
          etape,etapeMax,nombreEtapes,definition.titre,definition.installer,definition.actionPrincipale,navigation.confirmee,definition.surMontage,presentationDeuxEtapes);
      if(suite==='confirmation_finale'&&definition.actionPrincipale==='confirmer')return 'confirme';
      if(suite==='horaires_fermes')return suite;
      if(suite==='annule_bon')return suite;
      if(suite==='paiement'&&etape===nombreEtapes&&typeof surPaiement==='function'){
        afficherAttenteFormules('Enregistrement de la commande et préparation du paiement');
        try{
          await surPaiement();
          return 'navigation_paiement';
        }catch(e){
          await retourCommande(e,'Impossible de préparer le paiement. Reprenez la même commande.',{onAffiche:masquerAttenteFormules});
          continue;
        }
      }
      if(suite==='confirmer'){
        if(definition.actionPrincipale!=='confirmer'||confirmations.has(etape))continue;
        confirmations.add(etape);
      }else if(suite==='suivant'&&definition.actionPrincipale!=='suivant')continue;
      ({etape,etapeMax}=transitionEtapeCommande(etape,etapeMax,suite,nombreEtapes));
    }
  }
  function rendreCartePrixCommande(modelePrix,parent,lignes,variant){
    const bloc=modelePrix.cloneNode(true);
    if(variant==='total')bloc.classList.add('lcdp-box-card-prix--total');
    ['ttc','tva','ht'].forEach((cle,i)=>{
      const [nom,valeur]=lignes[i];
      bloc.querySelector('[data-lcdp-card-prix-'+cle+'-label]').textContent=nom;
      const cible=bloc.querySelector('[data-lcdp-card-prix-'+cle+']');
      if(i===0&&variant==='total')cible.replaceChildren(elem('strong','',valeur));
      else cible.textContent=valeur;
    });
    parent.append(bloc);
  }
  function ajouterRubriqueCommande(parent,titre){
    const section=elem('section','lcdp-box-formulaire--lecture-compacte lcdp-paiement-refonte__section lcdp-commande-confirmation-rubrique');
    const heading=elem('h3','lcdp-box-card-consultation__titre-rubrique',titre);
    const groupe=elem('div','lcdp-box-formulaire__fields');
    section.append(heading,groupe);parent.append(section);
    return {section,groupe,heading};
  }
  function caseConfirmationCommande(parent,texte){
    const label=elem('label','lcdp-box-champ-formulaire__checkbox-line');
    const check=elem('input');check.type='checkbox';check.checked=true;check.required=true;
    label.append(elem('span','',texte),check);parent.append(label);
    return check;
  }
  // Le serveur crée et notifie la commande avant d'ouvrir Stripe.
  async function demarrerBienfaiteur(offre,identite){
    let portraitUrl=null;
    try{
      afficherAttenteFormules('Chargement du parcours bienfaiteur');
      const contexteCommande='Membre bienfaiteur';
      // Le bandeau d'identité est requis uniquement au montage de cet écran.
      const [[modeleChamp,modeleChoix,modeleCarrousel,modeleAbonnement,modeleDfa,modelePrix,modelePaiement,modeleMembre,modeleMail]]=await Promise.all([
        chargerTemplatesBienfaiteur(),bridge()?.attendreBandeauCommande?.()
      ]);
      // Portrait du compte : même route authentifiée que MON COMPTE, sans placeholder.
      try{
        const base=String(cfg.workerMonCompteMembreUrl||cfg.WORKER_MON_COMPTE_MEMBRE_URL||
          (typeof cfg.apiUrl==='function'?cfg.apiUrl('mon-compte-membre-api'):'')).replace(/\/+$/,'');
        if(base){
          const r=await fetch(base+'/selfie',{credentials:'include',cache:'no-store',signal:AbortSignal.timeout(5000)});
          if(r.ok){
            const blob=await r.blob();
            if(blob.type.startsWith('image/'))portraitUrl=URL.createObjectURL(blob);
          }
        }
      }catch(e){console.warn('Portrait membre indisponible :',e);}
      const dfa=offre.dfa,total=offre.prix+dfa;
      const ht=Math.round(offre.prix*100/(100+offre.tauxTva)),tva=offre.prix-ht;
      const reference=offre.reprise?.idpanier||crypto.randomUUID();
      const anneeBienfaiteur=offre.dateDebut.slice(0,4);
      const engagement=(offre.reprise?.statutBon==='transmis'&&offre.reprise?.engagement)||"Je déclare répondre aux conditions d’inscription en qualité de membre bienfaiteur du club La Clé du Parc. Mon inscription implique la souscription d’un abonnement permanent "+offre.nom+" ("+offre.formule+") du 1er "+['janvier','février','mars'][12-offre.duree]+" au 31 décembre "+anneeBienfaiteur+" ("+offre.duree+" mois), sans possibilité de rétractation, ainsi que le versement d’une dotation financière annuelle (DFA) personnelle de 150 € pour l’année "+anneeBienfaiteur+".";
      let accepte=true,bonCommande=offre.reprise||null,preparationEnCours=false;

      const figerIdentite=bon=>{
        const i=bon?.identite;
        if(!i||!['nom','prenom','email','adresse1','adresse2','adresse3'].every(k=>typeof i[k]==='string'))throw Error('Identité du bon de commande indisponible.');
        Object.assign(identite,i);
      };
      if(bonCommande?.identite)figerIdentite(bonCommande);
      const nettoyerAdresse=valeur=>String(valeur||'').trim().replace(/\s+/g,' ');
      const clesAdresse=['adresse1','adresse2','adresse3'];
      const libellesAdresse=['Numéro et voie','Code postal et ville','Complément (facultatif)'];
      const erreurAdresse=(valeur,i)=>{const texte=nettoyerAdresse(valeur);return !texte&&i<2?libellesAdresse[i]+' est obligatoire.':texte&&!/[0-9A-Za-zÀ-ÿ]/.test(texte)?libellesAdresse[i]+' doit contenir au moins une lettre ou un chiffre.':'';};
      const adresseValide=()=>clesAdresse.every((k,i)=>!erreurAdresse(identite[k],i));
      const etatCivilCompte={nom:identite.nom,prenom:identite.prenom};
      const etatCivilSynchronise=()=>identite.nom===etatCivilCompte.nom&&identite.prenom===etatCivilCompte.prenom;
      let modificationEnCours=false;
      const pictoModification=(libelle,action)=>{
        const bouton=elem('button','lcdp-box-champ-formulaire__action-edit lcdp-box-card-membre__action');
        bouton.type='button';bouton.setAttribute("data-lcdp-tooltip", libelle);bouton.setAttribute('aria-label',libelle);
        bouton.innerHTML='<svg class="lcdp-box-champ-formulaire__action-edit-icon" aria-hidden="true" viewBox="0 0 24 24" focusable="false"><path d="M4 16.8V20h3.2L17.9 9.3l-3.2-3.2L4 16.8Z"></path><path d="M19.2 8 16 4.8l1.1-1.1a1.7 1.7 0 0 1 2.4 0l.8.8a1.7 1.7 0 0 1 0 2.4L19.2 8Z"></path></svg>';
        bouton.addEventListener('click',()=>action(bouton));
        return bouton;
      };
      const statutModification=parent=>{
        const statut=elem('p','lcdp-box-formulaire__note lcdp-commande-confirmation-statut');
        statut.setAttribute('role','status');statut.hidden=true;parent.append(statut);
        return texte=>{statut.textContent=texte;statut.hidden=!texte;};
      };
      const modifier=async(bouton,action,actualiser,statut)=>{
        if(modificationEnCours)return;
        modificationEnCours=true;actualiser();
        const workflow=bouton.closest('[data-lcdp-box-workflow-commande]');
        const inertInitial=workflow?.inert;
        if(workflow)workflow.inert=true;
        try{await action();}
        catch(e){await retourCommande(e,'La modification n’a pas pu être enregistrée.');}
        finally{
          if(workflow)workflow.inert=inertInitial;
          modificationEnCours=false;actualiser();
          if(bouton.isConnected)bouton.focus({preventScroll:true});
        }
      };
      const transition=(finir,valeur)=>finir(valeur);
      const navigation=(actions,finir)=>{
        const suivant=actions.querySelector('[data-lcdp-dialogue-action="confirmer"]'),annuler=actions.querySelector('[data-lcdp-dialogue-action="annuler"]');
        if(!suivant||!annuler)throw Error('Actions de commande indisponibles.');
        annuler.textContent=offre.reprise?'Fermer':'Annuler';
        suivant.addEventListener('click',()=>{if(!suivant.disabled)transition(finir,'confirmer');});
        annuler.addEventListener('click',()=>finir(null));
        actions.replaceChildren(annuler,suivant);
      };
      let indexChampConsultation=0;
      const liste=(fields,lignes)=>{
        const groupe=elem('div','lcdp-box-formulaire__fields');
        fields.append(groupe);
        for(const [nom,valeur,action] of lignes){
          const champ=modeleChamp.cloneNode(true);
          const zone=champ.querySelector('[data-lcdp-champ-label-zone]');
          const controle=champ.querySelector('[data-lcdp-champ-control]');
          if(!zone||!controle)throw Error('Champ de formulaire propriétaire incomplet.');
          const id='lcdp-commande-lecture-'+(++indexChampConsultation);
          const libelle=elem('label','lcdp-box-champ-formulaire__label',nom);
          libelle.htmlFor=id;
          const lecture=elem('output','lcdp-box-champ-formulaire__lecture');
          lecture.id=id;
          lecture.setAttribute('aria-readonly','true');
          lecture.value=valeur;
          champ.classList.add('lcdp-box-champ-formulaire--lecture','lcdp-box-champ-formulaire--lecture-seule-info');
          if(nom==='Nom'||nom==='Prénom')champ.classList.add('lcdp-box-card-identite');
          if(nom==='E-mail')champ.classList.add('lcdp-box-card-email');
          zone.append(libelle);
          if(action)zone.append(action);
          controle.append(lecture);
          groupe.append(champ);
        }
        return groupe;
      };
      const cartesBeneficiaire=(parent,modifiable=false,actualiser=()=>{},heading=null)=>{
        const groupe=elem('div','lcdp-box-formulaire__fields');
        const membre=modeleMembre.cloneNode(true);
        membre.classList.add('lcdp-box-card-membre--identite');
        if(portraitUrl){
          const portrait=elem('img','lcdp-box-card-membre__portrait');
          portrait.alt='';portrait.src=portraitUrl;
          portrait.addEventListener('error',()=>portrait.remove(),{once:true});
          membre.prepend(portrait);
        }
        membre.querySelector('[data-lcdp-card-membre-nom]').textContent=identite.nom.toLocaleUpperCase('fr-FR');
        membre.querySelector('[data-lcdp-card-membre-prenom]').textContent=identite.prenom;
        const afficherIdentite=()=>{
          membre.querySelector('[data-lcdp-card-membre-nom]').textContent=identite.nom.toLocaleUpperCase('fr-FR');
          membre.querySelector('[data-lcdp-card-membre-prenom]').textContent=identite.prenom;
        };
        const mail=modeleMail.cloneNode(true);
        mail.querySelector('[data-lcdp-card-mail-valeur]').textContent=identite.email;
        const listeMembre=elem('ul','lcdp-box-card-membre__liste-identite');
        listeMembre.append(membre);
        groupe.append(listeMembre,mail);
        if(modifiable){
          const statut=statutModification(groupe);
          (heading||membre).append(pictoModification("Modifier le nom et le prénom",bouton=>modifier(bouton,async()=>{
            const valeur=await bridge().ouvrirEtatCivilCommande(identite,async data=>{
              const r=await api('/bienfaiteur/etat-civil','POST',{
                nom:data.nom,prenom:data.prenom,
                nomActuel:etatCivilCompte.nom,prenomActuel:etatCivilCompte.prenom
              });
              if(typeof r.compte?.nom!=='string'||typeof r.compte?.prenom!=='string'||!r.compte.nom.trim()||!r.compte.prenom.trim())throw Error('Enregistrement de l’état civil non confirmé.');
              Object.assign(etatCivilCompte,{nom:r.compte.nom,prenom:r.compte.prenom});
            },creerSpinnerAboReza);
            if(!valeur)return;
            Object.assign(identite,etatCivilCompte);
            afficherIdentite();
            statut("Mise à jour enregistrée.");
          },actualiser,statut)));
        }
        parent.append(groupe);
      };
      const carteAdresseCommande=(parent,actualiser,heading)=>{
        const conteneur=elem('div','lcdp-box-card-adresse-groupe');
        parent.append(conteneur);
        const adresse=liste(conteneur,clesAdresse.map((k,i)=>[libellesAdresse[i],identite[k]||libellesAdresse[i]]));
        const afficher=()=>{
          [...adresse.children].forEach((champ,i)=>{
            champ.classList.add('lcdp-box-card-adresse');
            champ.querySelector('[data-lcdp-champ-label-zone]')?.remove();
            const valeur=champ.querySelector('.lcdp-box-champ-formulaire__lecture');
            valeur.setAttribute('aria-label',libellesAdresse[i]);
            valeur.value=identite[clesAdresse[i]]||libellesAdresse[i];
            valeur.classList.toggle('lcdp-text-muted',!identite[clesAdresse[i]]);
          });
        };
        afficher();
        const statut=statutModification(parent);
        heading.append(pictoModification("Modifier l’adresse de facturation",bouton=>modifier(bouton,async()=>{
          const compte=await bridge().ouvrirAdresseFacturation(identite,creerSpinnerAboReza);
          if(!compte)return;
          clesAdresse.forEach(k=>identite[k]=nettoyerAdresse(compte[k]));
          afficher();
          statut("Mise à jour enregistrée.");
        },actualiser,statut)));
      };
      const prix=(parent,lignes,variant)=>rendreCartePrixCommande(modelePrix,parent,lignes,variant);
      // Mêmes cartes produits en confirmation et en récapitulatif.
      const carteAbonnement=(parent,miseEnAvant=false,avecDetail=false)=>{
        const carte=modeleAbonnement.cloneNode(true);
        carte.classList.toggle('lcdp-box-card-abo-souscrit--mise-en-avant',miseEnAvant);
        carte.querySelector('[data-lcdp-card-abonnement-type]').textContent=offre.nom+' ('+offre.codeTarif+')';
        carte.querySelector('[data-lcdp-card-abonnement-periode]').textContent=periodeBienfaiteur(offre);
        const detail=carte.querySelector('[data-lcdp-card-abonnement-detail]');
        detail.hidden=!avecDetail;
        if(avecDetail)detail.addEventListener('click',async()=>{
          if(detail.disabled)return;
          detail.disabled=true;
          const attente=elem('div','lcdp-box-card-abo-souscrit__attente');
          attente.setAttribute('role','status');
          attente.setAttribute('aria-label','Chargement du détail de l’abonnement');
          const spinner=creerSpinnerAboReza();spinner.classList.add('lcdp-picto--attente-32');
          attente.append(spinner);carte.append(attente);carte.setAttribute('aria-busy','true');
          const terminerAttente=()=>{attente.remove();carte.removeAttribute('aria-busy');};
          try{await ouvrirDetailBienfaiteur(offre,detail,terminerAttente);}
          finally{terminerAttente();detail.disabled=false;if(detail.isConnected)detail.focus();}
        });
        parent.append(carte);
      };
      const carteDfa=(parent,miseEnAvant=false)=>{
        const carte=modeleDfa.cloneNode(true);
        carte.classList.toggle('lcdp-box-card-dfa--mise-en-avant',miseEnAvant);
        carte.querySelector('[data-lcdp-card-dfa-montant]').textContent=new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR',minimumFractionDigits:0,maximumFractionDigits:2}).format(dfa/100);
        // Année N+1 de l'offre bienfaiteur : même année civile que l'abonnement souscrit.
        carte.querySelector('[data-lcdp-card-dfa-attribution]').textContent=offre.dateDebut.slice(0,4);
        parent.append(carte);
      };
      const prixAbonnement=parent=>prix(parent,[['Montant TTC',euroBienfaiteur(offre.prix)],['TVA '+offre.tauxTva+' %',euroBienfaiteur(tva)],['Montant HT',euroBienfaiteur(ht)]]);
      const prixDfa=parent=>prix(parent,[['Montant versé',euroBienfaiteur(dfa)],['TVA non applicable','—'],['Montant HT',euroBienfaiteur(dfa)]]);
      const cartePaiement=(parent,echeances)=>{
        const carte=modelePaiement.cloneNode(true);
        const liste=carte.querySelector('[data-lcdp-card-paiement-echeances]');
        const ligne=liste.querySelector('[data-lcdp-card-paiement-echeance]');
        liste.replaceChildren(...echeances.map(texte=>{
          const item=ligne.cloneNode(true);item.textContent=texte;return item;
        }));
        parent.append(carte);
      };
      const ajouterRubrique=ajouterRubriqueCommande;
      const mentionCgv=parent=>{
        const mention=elem('p','lcdp-box-formulaire__note lcdp-commande-confirmation-cgv');
        const lien=elem('a','','Conditions générales de vente');
        lien.href=window.LCDP_urlMembre('/ESPACE-MEMBRE/cgv-lcdp.html');
        lien.target='_blank';lien.rel='noopener noreferrer';
        mention.append(lien,' applicables');
        parent.append(mention);
      };
      const confirmation=caseConfirmationCommande;
      const etapes=[
        {titre:'BÉNÉFICIAIRE',actionPrincipale:'confirmer',installer:(fields,actions,finir)=>{
          fields.classList.add('lcdp-commande-confirmations');
          const beneficiaire=ajouterRubrique(fields,'BÉNÉFICIAIRE');
          cartesBeneficiaire(beneficiaire.groupe,true,()=>actualiser(),beneficiaire.heading);
          const c1=confirmation(beneficiaire.groupe,"Je confirme l’exactitude de ces informations.");
          const adresse=ajouterRubrique(fields,'ADRESSE DE FACTURATION');
          carteAdresseCommande(adresse.groupe,()=>actualiser(),adresse.heading);
          const cAdresse=confirmation(adresse.groupe,"Je confirme l’exactitude de ces informations.");
          const abonnement=ajouterRubrique(fields,'ABONNEMENT');
          carteAbonnement(abonnement.groupe,false,true);
          prixAbonnement(abonnement.groupe);
          const c2=confirmation(abonnement.groupe,'Je confirme passer commande.');
           const dotation=ajouterRubrique(fields,'DFA PERSONNELLE');
          carteDfa(dotation.groupe);
          prixDfa(dotation.groupe);
          const c3=confirmation(dotation.groupe,'Je confirme effectuer ce versement.');
           const commander=actions.querySelector('[data-lcdp-dialogue-action="confirmer"]');
          const cases=[c1,cAdresse,c2,c3];
          const annuler=actions.querySelector('[data-lcdp-dialogue-action="annuler"]');
          if(!commander||!annuler)throw Error('Actions de commande indisponibles.');
          mentionCgv(fields);
          const indication=elem('p','lcdp-box-formulaire__note lcdp-commande-indication');
          indication.setAttribute('role','status');
          const texteIndication=elem('span','lcdp-box-formulaire__note');
          indication.append(texteIndication);actions.after(indication);
          const actualiser=()=>{
            const messages=[];
            if(!adresseValide())messages.push('Vous devez renseigner votre adresse de facturation.');
            if(!etatCivilSynchronise())messages.push('Vous devez enregistrer votre état civil.');
            if(!cases.every(c=>c.checked))messages.push('Vous devez accepter toutes les confirmations.');
            commander.disabled=preparationEnCours||modificationEnCours||messages.length>0;
            annuler.disabled=preparationEnCours;
            texteIndication.textContent=messages.join(' ');indication.hidden=!messages.length;
          };
          cases.forEach(c=>c.addEventListener('change',actualiser));
          annuler.textContent='Annuler';
          annuler.addEventListener('click',()=>{if(!annuler.disabled)finir(null);});
          commander.addEventListener('click',async()=>{
            if(commander.disabled)return;
            preparationEnCours=true;actualiser();
            try{
              const r=await api('/bienfaiteur/preparer','POST',{
                demandeId:reference,totalCentimes:total,identite:{...identite},confirmations:cases.map(c=>c.checked),codeSouscription:offre.codeSouscription
              });
              const b=r.bon;
              if(b?.idpanier!==reference||Number(b.totalCentimes)!==total||!/^(?:C-)?LCDP-\d{6}-[A-F0-9]{12}-[1-9]\d*$/.test(b.numeroCommande||''))throw Error('Numéro de commande non confirmé.');
              offre.codeSouscription=null;figerIdentite(b);bonCommande=b;
              finir('confirmer');
            }catch(e){
              await retourCommande(e,'Impossible de préparer le bon de commande.');
            }finally{preparationEnCours=false;actualiser();}
          });
          actions.replaceChildren(annuler,commander);actualiser();
        }},
        {titre:'Bon de commande',actionPrincipale:'payer',installer:(fields,actions,finir)=>{
          const payer=actions.querySelector('[data-lcdp-dialogue-action="confirmer"]');
          const annuler=actions.querySelector('[data-lcdp-dialogue-action="annuler"]');
          if(!payer||!annuler)throw Error('Actions de commande indisponibles.');
          const indication=elem('p','lcdp-box-formulaire__note lcdp-commande-indication');
          const texteIndication=elem('span','lcdp-box-formulaire__note');
          indication.append(texteIndication);indication.setAttribute('role','status');
          actions.after(indication);
          if(!bonCommande||!/^(?:C-)?LCDP-\d{6}-[A-F0-9]{12}-[1-9]\d*$/.test(bonCommande.numeroCommande||''))throw Error('Bon de commande non numéroté.');
          let annulationEnCours=false;
          const actualiser=()=>{
            const messages=[];
            if(!adresseValide())messages.push('Adresse de facturation incomplète.');
            if(!accepte)messages.push('Vous devez accepter la déclaration.');
            payer.disabled=annulationEnCours||messages.length>0;
            annuler.disabled=annulationEnCours;
            texteIndication.replaceChildren(...messages.flatMap((message,i)=>i?[elem('br'),document.createTextNode(message)]:[document.createTextNode(message)]));
            indication.hidden=!messages.length;
          };
          const titreBon=fields.parentElement.querySelector('header .lcdp-paiement-refonte__identification > h2');
          if(!titreBon)throw Error('Titre du bon de commande indisponible.');
          titreBon.after(elem('p','lcdp-commande-numero-bon',bonCommande.numeroCommande));
          afficherRecapitulatif(fields,actualiser);
          mentionCgv(fields);
          payer.textContent='Payer';annuler.textContent='Annuler';
          payer.classList.remove('lcdp-button-accueil-blue','lcdp-button-accueil-green','lcdp-button--foret','lcdp-dialogue-ref__bouton--principal');
          payer.classList.add('lcdp-button-accueil-orange');
          payer.addEventListener('click',()=>{if(!payer.disabled)finir('paiement');});
          annuler.addEventListener('click',async()=>{
            if(annulationEnCours)return;
            if(bonCommande.statutBon==='transmis'){
              await bridge()?.informer?.('Cette commande a déjà été transmise au paiement. Son annulation nécessite le contrôle du règlement.',{titre:'Information',libelleBouton:'Fermer'});
              return;
            }
            annulationEnCours=true;actualiser();
            try{
              await api('/annuler','POST',{idpanier:reference});
              finir('annule_bon');
            }catch(e){await retourCommande(e,'Annulation non confirmée.');}
            finally{annulationEnCours=false;actualiser();}
          });
          actions.replaceChildren(annuler,payer);
          actualiser();
        }}
      ];
      function afficherRecapitulatif(fields,actualiser){
        const rubrique=titre=>ajouterRubrique(fields,titre);
        fields.classList.add('lcdp-commande-confirmations');
        const beneficiaire=rubrique('BÉNÉFICIAIRE');
        cartesBeneficiaire(beneficiaire.groupe);
        const facturation=rubrique('ADRESSE DE FACTURATION');
        const adresse=liste(facturation.groupe,clesAdresse.map((k,i)=>[libellesAdresse[i],identite[k]||libellesAdresse[i]]));
        [...adresse.children].forEach((champ,i)=>{
          champ.classList.add('lcdp-box-card-adresse');
          champ.querySelector('[data-lcdp-champ-label-zone]')?.remove();
          const lecture=champ.querySelector('.lcdp-box-champ-formulaire__lecture');
          lecture.setAttribute('aria-label',libellesAdresse[i]);
          lecture.classList.toggle('lcdp-text-muted',!identite[clesAdresse[i]]);
        });
        const abonnement=rubrique('ABONNEMENT');
        carteAbonnement(abonnement.groupe);
        prixAbonnement(abonnement.groupe);
        const dotation=rubrique('DFA PERSONNELLE');
        carteDfa(dotation.groupe);
        prixDfa(dotation.groupe);
        const somme=rubrique('TOTAL DE LA COMMANDE');
        somme.section.querySelector('h3').classList.add('lcdp-commande-total-titre');
        prix(somme.groupe,[['Total TTC à payer',euroBienfaiteur(total)],['TVA '+offre.tauxTva+' %',euroBienfaiteur(tva)],['Total HT',euroBienfaiteur(ht+dfa)]],'total');
        cartePaiement(fields,['Paiement 1x à la commande']);
        const label=elem('label','lcdp-box-champ-formulaire__checkbox-line');
        const check=elem('input');check.type='checkbox';check.required=true;check.checked=accepte;
        const texte=elem('span','',engagement.replace(/\s*\n\s*/g,' '));
        label.append(check,texte);fields.append(label);
        check.addEventListener('change',()=>{accepte=check.checked;actualiser();});
      }
      return await parcourirEtapesCommande({
        modeleChoix,modeleCarrousel,contexteCommande,etapes,depart:offre.reprise?2:1,
        surPaiement:async()=>{
          if(!adresseValide()||!accepte)throw notifications().information('Complétez les informations obligatoires avant de payer.');
          if(!bonCommande)throw Error('Bon de commande indisponible.');
          const bon=await enregistrerBienfaiteur(reference,[],total,engagement);
          if(bon){
            if(bon.commande.numeroCommande!==bonCommande.numeroCommande)throw Error('Le numéro de commande ne correspond pas au bon présenté.');
            window.location.assign(window.LCDP_origineCommande.transmettre(bon.url));
          }
        }
      });
    }catch(e){
      await retourCommande(e,'Le parcours membre bienfaiteur est indisponible.',{onAffiche:masquerAttenteFormules});
    }finally{
      if(portraitUrl)URL.revokeObjectURL(portraitUrl);
    }
  }

  // Le contrôleur commun décide avant tout montage de la vue de commande.
  // Une intention reçue par navigation n'autorise jamais une suppression.
  function lireIntentionPanier() {
    const url=new URL(location.href);
    if(url.searchParams.get('mode')!=='aboreza')return null;
    const action=url.searchParams.get('actionPanier'),idpanier=url.searchParams.get('panierControle');
    if(action===null&&idpanier===null)return null;
    url.searchParams.delete('actionPanier');
    url.searchParams.delete('panierControle');
    history.replaceState(history.state,'',url.href);
    return action&&idpanier?{action,idpanier}:null;
  }
  async function preparerCommandeExistante(contexte) {
    const controle=await window.LCDP_chargerControleOuverture();
    const bienfaiteur=contexte.origine==='bienfaiteur';
    const preparation=await controle.controlerPanierCommande({
      bienfaiteur,intention:lireIntentionPanier(),onAffiche:masquerAttenteFormules,
      attenteLocale:typeof relaisAttenteEntree === 'function'
    });
    if(preparation.suite==='annule'){
      bridge()?.viderCache?.();
      await bridge()?.actualiser?.();
    }
    return preparation;
  }

  // ÉLIGIBILITÉ : une lecture métier à l'entrée commune, sans nouvelle route.
  // Les reprises classiques conservent le devis existant ; le bienfaiteur
  // récupère son devis ou sa reprise via le même service qu'auparavant.
  async function chargerEligibilite(contexte,preparation){
    afficherAttenteFormules('Vérification de votre éligibilité');
    if(contexte.origine==='bienfaiteur'){
      const [offre,identite]=await Promise.all([lireOffreBienfaiteur(),lireIdentiteCommande()]);
      if(offre.reprise&&!(preparation.suite==='reprendre'&&String(preparation.panier?.idpanier)===String(offre.reprise.idpanier)))throw notifications().information('Une commande en cours doit être vérifiée. Veuillez rouvrir votre commande.');
      if(preparation.suite==='reprendre'&&!offre.reprise)throw notifications().information('Votre commande a changé. Veuillez rouvrir votre commande.');
      if(offre.codeRequis){
        const code=await demanderCodeSouscriptionBienfaiteur();
        if(code===null)return {suite:'stop'};
        try{
          await api('/bienfaiteur/code','POST',{code});
          offre.codeSouscription=code;
        }catch(e){
          masquerAttenteFormules();
          await retourCommande(e,'Le contrôle du code de souscription est indisponible.');
          return {suite:'stop'};
        }
      }
      return {suite:offre.reprise?'reprendre':'nouvelle',offre,identite};
    }
    if(preparation.suite==='reprendre')return {suite:'reprendre',panier:preparation.panier};
    if(!await verifierHorairesNouvelleCommande())return {suite:'horaires_fermes'};
    const parametres=new URLSearchParams({origine:contexte.origine});
    if(contexte.origine==='jour_hors_couverture')parametres.set('dateCible',contexte.date||'');
    if(contexte.origine==='horizon')parametres.set('moisCible',contexte.moisCible||'');
    const catalogue=await api('/catalogue?'+parametres.toString());
    if(!Array.isArray(catalogue.offres))throw Error('Catalogue des abonnements indisponible.');
    return {suite:'nouvelle',catalogue};
  }
  // Point d'entrée unique : le métier ne pilote ni le cadre ni la sortie du tunnel.
  async function demarrer(contexte={}){
    if(!['bienfaiteur','sans_abonnement','jour_hors_couverture','horizon'].includes(contexte.origine)){
      await bridge()?.alerter?.('Cette commande est momentanément indisponible.');return;
    }
    if(occupe||tunnelOuvert)return;
    occupe=true;
    relaisAttenteEntree=typeof contexte.onAffiche==='function'?contexte.onAffiche:null;
    let resultat;
    try{
      afficherAttenteFormules('Vérification de votre compte');
      // Les fragments publics, sans données personnelles, peuvent être lus pendant le contrôle du compte.
      if(contexte.origine==='bienfaiteur')chargerTemplatesBienfaiteur().catch(()=>{});
      else chargerTemplates().catch(()=>{});
      const autorisation=await bridge()?.verifierComptePourCommande?.(masquerAttenteFormules);
      if(autorisation!=='autorise'){
        resultat=autorisation==='navigation_sortie'?'navigation_sortie':'compte_non_autorise';
      }else{
        afficherAttenteFormules('Vérification de la commande en cours');
        const preparation=await preparerCommandeExistante(contexte);
        if(preparation.suite==='nouvelle'||preparation.suite==='reprendre'){
          tunnelOuvert=true;
          bridge()?.afficherCadreCommande?.(true);
          afficherAttenteFormules('Chargement de votre commande');
          await chargerTemplates();
          const eligibilite=await chargerEligibilite(contexte,preparation);
          if(eligibilite.suite==='nouvelle'||eligibilite.suite==='reprendre'){
            resultat=contexte.origine==='bienfaiteur'
              ? await demarrerBienfaiteur(eligibilite.offre,eligibilite.identite)
              : await demarrerAbonnement(contexte,eligibilite.panier,eligibilite.catalogue);
          }else resultat=eligibilite.suite;
        }else resultat=preparation.suite;
      }
    }catch(e){
      if(!relaisAttenteEntree)masquerAttenteFormules();
      await retourCommande(e,'Le service de commande est momentanément indisponible.',{onAffiche:masquerAttenteFormules});
    }finally{
      occupe=false;
      if(resultat!=='navigation_paiement'&&resultat!=='navigation_sortie'&&!courant&&tunnelOuvert){
        const sortie=await quitterTunnel();
        masquerAttenteFormules();
        if(sortie==='navigation_sortie')resultat=sortie;
      }else if(resultat!=='navigation_paiement'&&resultat!=='navigation_sortie'){
        masquerAttenteFormules();
      }
    }
    return resultat;
  }
  // Le panier est une vue COMMANDE ; la garantie d'accès ouvre le planning
  // uniquement après l'action explicite du membre.
  async function reprendrePanierAbonnement(p){
    afficherAttenteFormules('Préparation de votre panier');
    if((p.commandeBon||p.complet) && p.statut==='pret_paiement'){
      return afficherRecap(p);
    }
    const suivant=await informerContrainte(p);
    if(suivant===true)await entrerDansCalendrier(p);
    return suivant;
  }
  async function remplacerBrouillonPanier(p) {
    // Le retour est une édition du brouillon, pas une annulation de commande payée.
    afficherAttenteFormules('Retour à la date de démarrage…');
    await api('/annuler','POST',{idpanier:p.idpanier});
    if(courant?.idpanier===p.idpanier)courant=null;
    bridge()?.viderCache?.();
  }
  async function demarrerAbonnement(contexte,enCours=null,catalogue=null){
    let navigationPaiementEnCours = false;
    try{
      let brouillonRepris=null;
      if(enCours){
        if(enCours.statut==='transmis_paiement'){
          // Paiement déjà engagé : ne pas recalculer le devis du panier.
          const action=await modal('Commande en cours',
            'Votre commande a déjà été transmise au paiement. Vous pouvez reprendre le règlement ou fermer ce dialogue.',
            [{texte:'Reprendre le paiement',valeur:'payer',primaire:true},
             {texte:'Fermer',valeur:'fermer'}]);
          if(action==='payer'){
            afficherAttenteFormules('Vérification de votre commande…');
            try{
              const resultat = await window.LCDP_PAIEMENT.reprendrePaiementTransmis(enCours.idpanier);
              navigationPaiementEnCours = resultat === 'checkout' || resultat === 'paye';
            }catch(erreur){
              masquerAttenteFormules();
              await retourCommande(erreur,'Le paiement ne peut pas être repris pour le moment. Votre commande est conservée.');
            }finally{if (!navigationPaiementEnCours) masquerAttenteFormules();}
          }
          return navigationPaiementEnCours ? 'navigation_paiement' : undefined;
        }
        const reprise=await reprendrePanierAbonnement(enCours);
        if(reprise!=='retour'){
          navigationPaiementEnCours=reprise==='navigation_paiement';
          return reprise;
        }
        // Le même catalogue métier est recalculé après retrait du brouillon.
        await remplacerBrouillonPanier(enCours);
        brouillonRepris=enCours;
        const eligibilite=await chargerEligibilite(contexte,{suite:'nouvelle'});
        if(eligibilite.suite!=='nouvelle')return eligibilite.suite;
        catalogue=eligibilite.catalogue;
      }
      const offres=catalogue.offres;
      const tarifs = offres.length ? await lireOffresTarifairesAbonnement() : [];
      const identites = new Map(offres.map(offre => [offre.formule, identiteAbonnement(offre.formule, tarifs)]));
      optionsChoisies.clear();
      if(brouillonRepris && Array.isArray(brouillonRepris.options)){
        const codes=brouillonRepris.options.map(o=>o.code).filter(Boolean);
        if(codes.length)optionsChoisies.set(brouillonRepris.formule,codes);
      }
      // Les trois écrans utilisent le moteur commun de navigation.
      let demande=null;
      let inclureExistants=false;
      let formuleChoisie=brouillonRepris?.formule||null;
      const datesChoisies=new Map(brouillonRepris ? [[brouillonRepris.formule,brouillonRepris.dateDebut]] : []);
      let nouveau=null;
      let formuleSouhaitee = ['1J','1M','3M','5M','12M'].includes(contexte.formuleSouhaitee) ? contexte.formuleSouhaitee : null;
      const controleCompatibilite=catalogue.controleCompatibilite===true || ['jour_hors_couverture','horizon'].includes(contexte.origine);
      const etapes=[
        {actionPrincipale:'suivant',ouvrir:async()=>{
          const formule=await choisirFormuleCatalogue(offres,formuleSouhaitee,identites,formuleChoisie);
          if(!formule || formule==='fermer-panier')return null;
          formuleChoisie=formule;
          if (!await verifierHorairesNouvelleCommande()) return 'horaires_fermes';
          return 'suivant';
        }},
        {actionPrincipale:'suivant',ouvrir:async()=>{
          const offre=offres.find(o=>o.formule===formuleChoisie && o.disponible!==false);
          if(!offre)return 'retour';
          const dateDebut=await choisirDateDemarrage(offre,identites.get(offre.formule),datesChoisies.get(offre.formule));
          if(dateDebut==='fermer-panier')return null;
          if(!dateDebut)return 'retour';
          datesChoisies.set(offre.formule,dateDebut);
          inclureExistants=false;
          if(controleCompatibilite){
            const verification=(await api('/verifier-debut','POST',{
              origine:contexte.origine,dateCible:contexte.date||'',moisCible:contexte.moisCible||'',formule:formuleChoisie,dateDebut
            })).verification;
            if(!verification.compatible){await presenterCompatibilite(verification);return 'rester';}
            if(await presenterCompatibilite(verification)!==true)return 'rester';
            inclureExistants=verification.inclusions.length>0;
          }
          demande={formule:formuleChoisie,dateDebut};
          return 'suivant';
        }},
        {actionPrincipale:'confirmer',ouvrir:async()=>{
          if (!await verifierHorairesNouvelleCommande()) return 'horaires_fermes';
          afficherAttenteFormules('Préparation de vos accès…');
          nouveau=(await api('/panier','POST',{
            ...demande,origine:contexte.origine,inclureExistants,
            options:optionsChoisies.get(demande.formule)||[],
            ...(contexte.origine==='jour_hors_couverture'?{dateCible:contexte.date}:{}),
            ...(contexte.origine==='horizon'?{moisCible:contexte.moisCible}:{}),
          })).panier;
          if(nouveau.complet===true)return 'confirmation_finale';
          const suivant=await informerContrainte(nouveau);
          if(suivant==='retour'){
            await remplacerBrouillonPanier(nouveau);
            nouveau=null;
            return 'retour';
          }
          return suivant===true?'confirmation_finale':null;
        }}
      ];
      const depart=brouillonRepris && offres.some(o=>o.formule===formuleChoisie && o.disponible!==false)?2:1;
      const preparation=await parcourirEtapesCommande({etapes,depart});
      if(preparation==='horaires_fermes')return preparation;
      if(preparation!=='confirme'||!nouveau)return;
      if(nouveau.complet===true){
        courant=nouveau;
        const suite=await terminerGarantieAcces(nouveau.idpanier);
        navigationPaiementEnCours=suite==='navigation_paiement';
        return suite;
      }
      await entrerDansCalendrier(nouveau);
    } catch(e){
      // L'alerte doit être visible et cliquable avant son attente :
      // sinon le masque de chargement la recouvre et bloque le tunnel.
      masquerAttenteFormules();
      await retourCommande(e,'Le service de commande est momentanément indisponible.');
    }
    finally{if (!navigationPaiementEnCours) masquerAttenteFormules();}
  }
  // Le dialogue de confirmation reste propriétaire de l'attente et du résultat.
  async function selectionnerAcces(choix){
    if(!courant||occupe)throw Error('Votre panier ne permet pas de confirmer cet accès.');
    occupe=true;
    try{
      const avant=courant.moisActif;
      const reponse=await api('/acces','POST',{idpanier:courant.idpanier,
        idparc:String(choix.parc.idparc||choix.parc.id||''),date:choix.dateIso,plagebookd:choix.plagebookd});
      if(!reponse.panier)throw Error('L’enregistrement de votre accès n’est pas confirmé.');
      courant=reponse.panier;
      // Le serveur a confirmé l'accès. L'actualisation se fait sous le dialogue,
      // sans ajouter un second spinner au planning.
      try {
        bridge()?.viderCache?.();
        miseAJourBandeau();
        await (courant.moisActif!==avant
          ? bridge()?.allerMois?.(courant.moisActif,{attente:false})
          : bridge()?.actualiser?.({attente:false}));
      } catch(erreur) { console.error('Actualisation du planning :',erreur); }
      bridge()?.fermerJour?.();
      if(courant.complet){
        const idpanier=courant.idpanier;
        return {transfertCommande:onAffiche=>terminerGarantieAcces(idpanier,onAffiche)};
      }
      const moisTermine=courant.moisActif!==avant;
      const restants=Number(courant.restantsMois)||0;
      const nomMois=cle=>new Intl.DateTimeFormat('fr-FR',{
        timeZone:'UTC',month:'long'
      }).format(new Date(cle.slice(0,7)+'-01T12:00:00Z'));
      return {titre:'Votre accès est confirmé',
        message:moisTermine
          ? 'Accès à la commande planifié pour '+nomMois(avant)+'.\nPlanifier '+nomMois(courant.moisActif)+'.'
          : 'Il reste '+restants+' accès à planifier à la commande\npour '+moisLibelle(courant.moisActif)+'.',
        classe:'lcdp-aboreza-confirmation-acces-resultat',
        libelle:'Continuer',valeur:'confirme'};
    }finally{occupe=false;}
  }
  // La confirmation de garantie est une boîte ABO-RÉZA, non un résultat PLANIFIER.
  async function afficherGarantiePlanifiee(onAffiche) {
    const dialogue=await lireObjet('/HTMLBASE/02-dialogue-reference-information.html','[data-lcdp-dialogue-reference="information"]');
    const titre=dialogue.querySelector('[data-lcdp-dialogue-titre]');
    const message=dialogue.querySelector('[data-lcdp-dialogue-message]');
    const fermer=dialogue.querySelector('[data-lcdp-dialogue-action="compris"]');
    const hote=document.getElementById('lcdp-planifier-dialogues-slot');
    if(!titre||!message||!fermer||!hote)throw Error('Confirmation de garantie indisponible.');
    titre.textContent='Garantie d’accès planifiée';
    message.textContent='Tous vos accès de la garantie d’accès sont planifiés.';
    fermer.textContent='Continuer';
    dialogue.dataset.lcdpDialogueContext='conteneur';
    hote.append(dialogue);
    onAffiche?.();
    masquerAttenteFormules();
    titre.tabIndex=-1;titre.focus({preventScroll:true});
    await new Promise(resolve=>fermer.addEventListener('click',()=>{
      afficherAttenteFormules('Préparation de votre commande');
      dialogue.remove();resolve();
    },{once:true}));
  }
  async function terminerGarantieAcces(idpanier,onAffiche) {
    if(courant?.idpanier!==idpanier||courant.complet!==true)throw Error('Garantie d’accès non confirmée.');
    if(confirmationGarantieEnCours)return;
    const verrouInitial=occupe;
    confirmationGarantieEnCours=true;occupe=true;
    let suite;
    try{
      await afficherGarantiePlanifiee(onAffiche);
      suite=await afficherRecap(courant);
      return suite;
    }catch(e){
      await retourCommande(e,'Impossible d’ouvrir votre commande.',{onAffiche:()=>{onAffiche?.();masquerAttenteFormules();}});
    }finally{
      confirmationGarantieEnCours=false;occupe=verrouInitial;
      if(suite!=='navigation_paiement')masquerAttenteFormules();
    }
  }

  // Commande normale : les deux écrans emploient le moteur et les cartes du bienfaiteur.
  // Les prix, options, numéros et retenues sont toujours issus des services existants.
  async function afficherRecap(p) {
    afficherAttenteFormules('Préparation de votre commande');
    let navigationPaiement=false,portraitUrl=null;
    try{
      const paiement=window.LCDP_PAIEMENT;
      if(!paiement?.lireCommande||!paiement?.preparerBonCommande||!paiement?.reglerCommande)throw Error('Le service de commande est indisponible.');
      const idpanier=p.idpanier;
      const [[modeleChamp,modeleChoix,modeleCarrousel,modeleAbonnement,,modelePrix,modelePaiement,modeleMembre,modeleMail],initial]=await Promise.all([
        chargerTemplatesBienfaiteur(),paiement.lireCommande(idpanier),bridge()?.attendreBandeauCommande?.()
      ]);
      let {panier,devis}=initial;
      let bon=panier.commandeBon||null;
      if((!bon&&panier.complet!==true)||panier.statut!=='pret_paiement')throw notifications().information('Votre panier ne permet pas de préparer une nouvelle commande.');
      courant=panier;
      if(bon){
        if(bon.idpanier!==idpanier||bon.panier?.idpanier!==idpanier||bon.devis?.idpanier!==idpanier||
          !bon.identite||!['comptant','echeances'].includes(bon.echeancier)||!/^LCDP-\d{6}-[A-F0-9]{12}-[1-9]\d*$/.test(bon.numeroCommande||''))
          throw Error('Bon de commande enregistré incohérent.');
        panier=bon.panier;devis=bon.devis;
      }
      const [identite,tarifs]=bon?[{...bon.identite},[]]:await Promise.all([lireIdentiteCommande(),lireOffresTarifairesAbonnement()]);
      const offre=bon?{nom:bon.nomabo,code:panier.formule==='12M'?'1A':panier.formule}:identiteAbonnement(panier.formule,tarifs);
      // Même portrait authentifié que dans la commande membre bienfaiteur.
      if(!bon){
        try{
          const base=String(cfg.workerMonCompteMembreUrl||cfg.WORKER_MON_COMPTE_MEMBRE_URL||
            (typeof cfg.apiUrl==='function'?cfg.apiUrl('mon-compte-membre-api'):'')).replace(/\/+$/,'');
          if(base){
            const r=await fetch(base+'/selfie',{credentials:'include',cache:'no-store',signal:AbortSignal.timeout(5000)});
            if(r.ok){const blob=await r.blob();if(blob.type.startsWith('image/'))portraitUrl=URL.createObjectURL(blob);}
          }
        }catch(e){console.warn('Portrait membre indisponible :',e);}
      }
      const clesAdresse=['adresse1','adresse2','adresse3'];
      const libellesAdresse=['Numéro et voie','Code postal et ville','Complément (facultatif)'];
      const adresseValide=()=>clesAdresse.slice(0,2).every(k=>Boolean(identite[k]?.trim()));
      const centimesCommande=montant=>{
        if(montant==null||montant==='')throw Error('Montant du devis indisponible.');
        return centimesBienfaiteur(montant);
      };
      const formatEuro=montant=>euroBienfaiteur(centimesCommande(montant));
      centimesCommande(devis.prixTtc);centimesCommande(devis.totalTtc);
      if(devis.echelonnePossible===true){
        if(!Array.isArray(devis.echeances)||devis.echeances.length<2||!Array.isArray(devis.datesEcheances)||devis.datesEcheances.length!==devis.echeances.length||
          devis.echeances.reduce((sum,m)=>sum+centimesCommande(m),0)!==centimesCommande(devis.totalEchelonneTtc))throw Error('Échéancier du devis incomplet.');
      }
      let echeancier=bon?.echeancier||'comptant',operation=false;
      const extensionsRetirees=new Set();
      const retraitCentimes=()=> (panier.options||[]).filter(o=>extensionsRetirees.has(o.code)).reduce((n,o)=>n+centimesCommande(o.totalTtc),0);
      const statutMembre=bridge()?.statutMembreCommande?.();
      if(!['Membre invité','Membre abonné'].includes(statutMembre))throw Error('Statut membre indisponible.');
      // Réutiliser les identifiants de composants et les gabarits de rubrique de référence.
      const rubrique=ajouterRubriqueCommande;
      const prix=(parent,montant,variant,remiseHt=null)=>{
        const ttc=centimesCommande(montant);
        const taux=Number(devis.tauxTva);
        if(devis.tauxTva==null||!Number.isFinite(taux)||taux<0||taux>100)throw Error('TVA du devis indisponible.');
        const ht=Math.round(ttc*100/(100+taux)),tva=ttc-ht;
        rendreCartePrixCommande(modelePrix,parent,[[variant==='total'?'Total TTC à payer':'Montant TTC',euroBienfaiteur(ttc)],['TVA '+taux+' %',euroBienfaiteur(tva)],['Montant HT',euroBienfaiteur(ht)]],variant);
        if(remiseHt!==null&&remiseHt>0){
          const carte=parent.lastElementChild;
          const ligne=carte.querySelector('[data-lcdp-card-prix-ht]').closest('.lcdp-box-card-prix__row').cloneNode(true);
          const label=ligne.querySelector('[data-lcdp-card-prix-ht-label]'),valeur=ligne.querySelector('[data-lcdp-card-prix-ht]');
          label.removeAttribute('data-lcdp-card-prix-ht-label');valeur.removeAttribute('data-lcdp-card-prix-ht');
          label.textContent='Remise HT paiement 1x';valeur.textContent='− '+euroBienfaiteur(remiseHt);
          carte.querySelector('.lcdp-box-card-prix__list').append(ligne);
        }
      };
      const confirmation=caseConfirmationCommande;
      const afficherIdentite=(parent,editable,actualiser)=>{
        const beneficiaire=rubrique(parent,'BÉNÉFICIAIRE');
        const membre=modeleMembre.cloneNode(true);
        membre.classList.add('lcdp-box-card-membre--identite');
        if(editable&&portraitUrl){
          const portrait=elem('img','lcdp-box-card-membre__portrait');
          portrait.alt='';portrait.src=portraitUrl;
          portrait.addEventListener('error',()=>portrait.remove(),{once:true});
          membre.prepend(portrait);
        }
        membre.querySelector('[data-lcdp-card-membre-nom]').textContent=identite.nom.toLocaleUpperCase('fr-FR');
        membre.querySelector('[data-lcdp-card-membre-prenom]').textContent=identite.prenom;
        const liste=elem('ul','lcdp-box-card-membre__liste-identite');liste.append(membre);
        const mail=modeleMail.cloneNode(true);mail.querySelector('[data-lcdp-card-mail-valeur]').textContent=identite.email;
        beneficiaire.groupe.append(liste,mail);
        const c1=editable?confirmation(beneficiaire.groupe,'Je confirme l’exactitude de ces informations.'):null;
        const adresse=rubrique(parent,'ADRESSE DE FACTURATION');
        const groupe=elem('div','lcdp-box-card-adresse-groupe lcdp-box-formulaire__fields');adresse.groupe.append(groupe);
        const rendreAdresse=()=>{
          groupe.replaceChildren(...clesAdresse.map((cle,i)=>{
            const carte=modeleChamp.cloneNode(true);carte.classList.add('lcdp-box-card-adresse','lcdp-box-champ-formulaire--lecture','lcdp-box-champ-formulaire--lecture-seule-info');
            carte.querySelector('[data-lcdp-champ-label-zone]')?.remove();
            const lecture=elem('output','lcdp-box-champ-formulaire__lecture',identite[cle]||libellesAdresse[i]);
            lecture.setAttribute('aria-label',libellesAdresse[i]);lecture.classList.toggle('lcdp-text-muted',!identite[cle]);
            carte.querySelector('[data-lcdp-champ-control]').append(lecture);return carte;
          }));
        };
        rendreAdresse();
        if(editable){
          const edit=elem('button','lcdp-box-champ-formulaire__action-edit lcdp-box-card-membre__action');
          edit.type='button';edit.setAttribute('aria-label','Modifier l’adresse de facturation');edit.setAttribute('data-lcdp-tooltip','Modifier l’adresse de facturation');
          edit.innerHTML='<svg class="lcdp-box-champ-formulaire__action-edit-icon" aria-hidden="true" viewBox="0 0 24 24" focusable="false"><path d="M4 16.8V20h3.2L17.9 9.3l-3.2-3.2L4 16.8Z"></path><path d="M19.2 8 16 4.8l1.1-1.1a1.7 1.7 0 0 1 2.4 0l.8.8a1.7 1.7 0 0 1 0 2.4L19.2 8Z"></path></svg>';
          adresse.heading.append(edit);
          edit.addEventListener('click',async()=>{
            if(operation)return;operation=true;actualiser();
            try{
              const compte=await bridge()?.ouvrirAdresseFacturation(identite,creerSpinnerAboReza);
              if(compte){clesAdresse.forEach(k=>identite[k]=String(compte[k]||'').trim());rendreAdresse();}
            }catch(e){await retourCommande(e,'Adresse de facturation non enregistrée.');}
            finally{operation=false;actualiser();edit.focus({preventScroll:true});}
          });
        }
        const c2=editable?confirmation(adresse.groupe,'Je confirme l’exactitude de ces informations.'):null;
        return [c1,c2].filter(Boolean);
      };
      const afficherProduits=(fields,editable,surModification=()=>{})=>{
        const abonnement=rubrique(fields,'ABONNEMENT');
        if(editable)abonnement.section.classList.add('lcdp-commande-abonnement-produit');
        const carte=modeleAbonnement.cloneNode(true);
        carte.querySelector('[data-lcdp-card-abonnement-type]').textContent=(bon?nomCommercialAbonnement(bon.nomabo,panier.formule,offre.code).toLocaleUpperCase('fr-FR'):offre.nom)+' ('+offre.code+')';
        carte.querySelector('[data-lcdp-card-abonnement-periode]').textContent=periodeBienfaiteur(panier);
        const detail=carte.querySelector('[data-lcdp-card-abonnement-detail]');
        if(detail)detail.hidden=true;
        abonnement.groupe.append(carte);
        if(editable){
          const lienDetail=elem('a','lcdp-aboreza-catalogue__privileges','Voir le détail');
          lienDetail.href='#';
          lienDetail.addEventListener('click',async evenement=>{
            evenement.preventDefault();
            if(operation)return;
            operation=true;surModification();
            const workflow=lienDetail.closest('[data-lcdp-box-workflow-commande]');
            const inertInitial=workflow?.inert;
            if(workflow)workflow.inert=true;
            afficherAttenteFormules('Chargement du détail de l’abonnement');
            try{
              const [o,reponse]=await Promise.all([
                lireOffreDetailAbonnement(offre.code),
                api('/privileges?formule='+encodeURIComponent(panier.formule))
              ]);
              if(!reponse.privileges)throw Error('Les privilèges de cet abonnement ne sont pas encore configurés.');
              const ech=Number(reponse.privileges.ech);
              await ouvrirCardDetailAbonnement(o,lienDetail,{
                code:offre.code,duree:panier.formule==='12M'?'12 mois':nomFormule(panier.formule),
                debut:periodeBienfaiteur(panier),
                detail:Number.isInteger(ech)&&ech>0?'Payable en '+ech+(ech===1?' échéance':' échéances'):'Échéances non renseignées',
                avecSouscription:false
              },{pret:masquerAttenteFormules,formuleAjout:null});
            }catch(e){masquerAttenteFormules();await retourCommande(e,'Détail de votre abonnement indisponible.');}
            finally{
              masquerAttenteFormules();
              if(workflow)workflow.inert=inertInitial;
              operation=false;surModification();
              if(lienDetail.isConnected)lienDetail.focus({preventScroll:true});
            }
          });
          abonnement.groupe.append(lienDetail);
        }
        prix(abonnement.groupe,devis.prixAbonnementTtc??devis.prixTtc);
        const cases=editable?[confirmation(abonnement.groupe,'Je confirme passer commande.')]:[];
        const garantie=rubrique(fields,'GARANTIE D’ACCÈS À LA COMMANDE');
        const listeAcces=elem('div','lcdp-paiement-refonte__acces');
        for(const acces of panier.acces||[]){
          const ligne=elem('div','lcdp-paiement-refonte__acces-ligne');
          const nomParc=String(acces.nomparc||acces.idparc||'non renseigné').trim();
          ligne.append(
            elem('strong','lcdp-paiement-refonte__date',dateLibelle(acces.dateacces)),
            elem('span','lcdp-paiement-refonte__acces-heure',({'plage1':'6 h – 10 h','plage2':'10 h – 13 h','plage3':'13 h – 17 h','plage4':'17 h – 21 h','plage5':'21 h – 2 h'}[acces.plagebookd]||acces.plagebookd)),
            elem('span','lcdp-paiement-refonte__acces-parc',/^(parc\s+d(?:e|u|es)?\s+)/i.test(nomParc)?nomParc:'Parc de '+nomParc)
          );
          listeAcces.append(ligne);
        }
        garantie.groupe.append(listeAcces);
        if(editable)cases.push(confirmation(garantie.groupe,'Je confirme ces garanties d’accès.'));
        const extensions=(panier.options||[]).filter(o=>editable||!extensionsRetirees.has(o.code));
        if(extensions.length){
          const options=editable?null:rubrique(fields,'EXTENSION'+(extensions.length>1?'S':''));
          const libelles={'+5 DUOMAX':'+5 invités DUO différents','+5 DUO+':'+5 invités DUO+ par mois','+2 FAMILLE':'+2 invités FAMILLE'};
          for(const option of extensions){
            const bloc=editable?rubrique(fields,'EXTENSION'):options;
            const produit=modeleAbonnement.cloneNode(true);
            produit.querySelector('[data-lcdp-card-abonnement-type]').textContent=libelles[option.code]||option.code;
            const periode=produit.querySelector('[data-lcdp-card-abonnement-periode]');
            periode.textContent=periodeBienfaiteur(panier);
            bloc.groupe.append(produit);prix(bloc.groupe,option.totalTtc);
            if(editable){
              const garder=confirmation(bloc.groupe,'Je confirme passer commande.');
              garder.required=false;garder.checked=!extensionsRetirees.has(option.code);
              garder.addEventListener('change',()=>{
                if(garder.checked)extensionsRetirees.delete(option.code);else extensionsRetirees.add(option.code);
                surModification();
              });
            }
          }
        }
        if(panier.detailsAbonnementsInclus?.length){
          const inclus=rubrique(fields,'ABONNEMENTS INCLUS');
          for(const abo of panier.detailsAbonnementsInclus)inclus.groupe.append(elem('p','lcdp-box-formulaire__note',abo.typeAbonnement+' · '+dateLibelle(abo.debut)+' – '+dateLibelle(abo.fin)));
          inclus.groupe.append(elem('p','lcdp-box-formulaire__note','Crédit : '+formatEuro(devis.creditAbonnementsInclus)));
        }
        return cases;
      };
      const total=()=> (centimesCommande(echeancier==='echeances'?devis.totalEchelonneTtc:devis.totalTtc)-retraitCentimes())/100;
      const remiseHt=()=>echeancier==='comptant'?Math.round(centimesCommande(devis.remiseComptantTtc??0)*100/(100+Number(devis.tauxTva))):null;
      const afficherTotal=parent=>prix(parent,total(),'total',remiseHt());
      const afficherPaiement=(parent)=>{
        const carte=modelePaiement.cloneNode(true),liste=carte.querySelector('[data-lcdp-card-paiement-echeances]'),modele=liste?.querySelector('[data-lcdp-card-paiement-echeance]');
        if(!liste||!modele)throw Error('Carte de paiement indisponible.');
        const lignes=echeancier==='echeances'?devis.echeances.map((m,i)=>(i===0?'À la commande':dateLibelle(devis.datesEcheances[i]))+' : '+formatEuro((centimesCommande(m)-(i===0?retraitCentimes():0))/100)):['Paiement 1x à la commande : '+formatEuro(total())];
        liste.replaceChildren(...lignes.map(texte=>{const ligne=modele.cloneNode(true);ligne.textContent=texte;return ligne;}));parent.append(carte);
      };
      const mentionCgv=parent=>{
        const etape1=parent.classList.contains('lcdp-commande-abonnement-etape1');
        const mention=elem('p','lcdp-box-formulaire__note'+(etape1?' lcdp-commande-confirmation-cgv':''));
        const lien=elem('a','',etape1?'Conditions générales de vente':'CGV');lien.href=window.LCDP_urlMembre('/ESPACE-MEMBRE/cgv-lcdp.html');lien.target='_blank';lien.rel='noopener noreferrer';
        mention.append(lien,' applicables');parent.append(mention);
      };
      const annuler=async(finir,apresCommande)=>{
        if(operation)return;
        operation=true;
        try{
          const accord=await bridge()?.confirmerAnnulationPanier({
            titre:apresCommande?'Annuler la commande ?':'Annuler le panier ?',
            message:apresCommande?'Cette action annule votre commande et libère les accès provisoires associés.':'Cette action annule votre panier et libère les accès provisoires associés.',
            conserver:'Conserver',supprimer:'Annuler'
          });
          if(accord!==true)return;
          await api('/annuler','POST',{idpanier});
          const restant=(await api('/panier')).panier;
          if(restant?.idpanier===idpanier)throw Error('Annulation non confirmée.');
          window.dispatchEvent(new CustomEvent('lcdp:panier-annule',{detail:{idpanier}}));
          finir('annule_bon');
        }catch(e){await retourCommande(e,'Annulation non confirmée.');}
        finally{operation=false;}
      };
      const etapes=[
        {titre:'BÉNÉFICIAIRE',actionPrincipale:'confirmer',installer:(fields,actions,finir)=>{
          fields.classList.add('lcdp-commande-confirmations','lcdp-commande-abonnement-etape1');
          const commander=actions.querySelector('[data-lcdp-dialogue-action="confirmer"]'),annulation=actions.querySelector('[data-lcdp-dialogue-action="annuler"]');
          const expiration=new Date(panier.expirationCommande||NaN);
          const libelleCommande=Number.isFinite(expiration.getTime())?'Commande en cours, valable jusqu’au '+new Intl.DateTimeFormat('fr-FR',{timeZone:'Europe/Paris',day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'}).format(expiration)+'.':'Commande en cours';
          fields.append(elem('p','lcdp-box-card-recaporder__message lcdp-paiement-refonte__message',libelleCommande));
          const cases=afficherIdentite(fields,true,()=>actualiser());
          cases.push(...afficherProduits(fields,true,()=>{choisir();actualiser();}));
          const choixReglement=rubrique(fields,'PAIEMENT');
          const nombreEcheances=devis.echelonnePossible===true&&[2,3].includes(devis.echeances?.length)?devis.echeances.length:1;
          const cartePaiement=modelePaiement.cloneNode(true);
          const listePaiement=cartePaiement.querySelector('[data-lcdp-card-paiement-echeances]');
          const lignePaiement=listePaiement?.querySelector('[data-lcdp-card-paiement-echeance]');
          if(!listePaiement||!lignePaiement)throw Error('Carte de paiement indisponible.');
          lignePaiement.textContent=nombreEcheances===1?'Paiement 1x à la commande':nombreEcheances===2?'Paiement en deux fois':'Paiement en trois fois';
          choixReglement.groupe.append(cartePaiement);
          const choix1x=nombreEcheances>1?confirmation(choixReglement.groupe,'Je confirme l’option paiement une fois.'):null;
          if(choix1x)choix1x.required=false;
          const montant=rubrique(fields,'TOTAL TTC');
          montant.heading.classList.add('lcdp-commande-total-titre');
          const choisir=()=>{
            montant.groupe.replaceChildren();afficherTotal(montant.groupe);
          };
          if(choix1x){
            choix1x.checked=echeancier==='comptant';
            choix1x.addEventListener('change',()=>{echeancier=choix1x.checked?'comptant':'echeances';choisir();actualiser();});
          }
          choisir();mentionCgv(fields);
          const indication=elem('p','lcdp-box-formulaire__note lcdp-commande-indication');indication.setAttribute('role','status');actions.after(indication);
          const actualiser=()=>{
            const messages=[];if(!adresseValide())messages.push('Vous devez renseigner votre adresse de facturation.');if(!cases.every(c=>c.checked))messages.push('Vous devez accepter toutes les confirmations.');
            commander.disabled=operation||messages.length>0;annulation.disabled=operation;indication.textContent=messages.join(' ');indication.hidden=!messages.length;
          };
          // La validation appartient au contrôleur de commande, pas aux bulles natives.
          cases.forEach(c=>{
            c.required=false;
            c.setAttribute('aria-required','true');
            const actualiserConfirmation=()=>{
              c.setAttribute('aria-invalid',String(!c.checked));
              if(c.checked)c.removeAttribute('data-lcdp-tooltip');
              else c.setAttribute('data-lcdp-tooltip','Veuillez cocher cette case si vous souhaitez continuer.');
            };
            c.addEventListener('change',()=>{actualiserConfirmation();actualiser();});
            actualiserConfirmation();
          });
          annulation.textContent='Annuler';annulation.addEventListener('click',async()=>{if(!annulation.disabled){await annuler(finir,false);actualiser();}});
          commander.addEventListener('click',async()=>{
            if(commander.disabled)return;operation=true;actualiser();fields.inert=true;
            afficherAttenteFormules('Préparation du bon de commande');
            try{
              bon=await paiement.preparerBonCommande({
                idpanier,devis,codes:(panier.options||[]).filter(o=>!extensionsRetirees.has(o.code)).map(o=>o.code),
                identite:{...identite},echeancier,totalCentimes:centimesCommande(total()),
                // Les confirmations obligatoires restent au format du service existant.
                // Les extensions retenues sont transmises par leurs codes, sans case collective.
                confirmations:[...cases.map(c=>c.checked),...((panier.options||[]).length?[true]:[])],acces:(panier.acces||[]).map(a=>a.idflux),
                inclusions:panier.abonnementsInclus||[]
              });
              panier=bon.panier;devis=bon.devis;Object.assign(identite,bon.identite);echeancier=bon.echeancier;
              extensionsRetirees.clear();
              finir('confirmer');
            }catch(e){masquerAttenteFormules();await retourCommande(e,'Impossible de préparer le bon de commande.');}
            finally{operation=false;fields.inert=false;actualiser();}
          });
          actions.replaceChildren(annulation,commander);actualiser();
        }},
        {titre:'Bon de commande',actionPrincipale:'payer',installer:(fields,actions,finir)=>{
          if(!bon)throw Error('Bon de commande non numéroté.');
          const titre=fields.parentElement.querySelector('header .lcdp-paiement-refonte__identification > h2');
          if(!titre)throw Error('Titre du bon de commande indisponible.');
          titre.after(elem('p','lcdp-commande-numero-bon',bon.numeroCommande));
          fields.classList.add('lcdp-commande-confirmations');
          afficherIdentite(fields,false);afficherProduits(fields,false);
          const paiementRubrique=rubrique(fields,'PAIEMENT');afficherPaiement(paiementRubrique.groupe);
          const montant=rubrique(fields,'TOTAL TTC');montant.heading.classList.add('lcdp-commande-total-titre');afficherTotal(montant.groupe);mentionCgv(fields);
          const payer=actions.querySelector('[data-lcdp-dialogue-action="confirmer"]'),annulation=actions.querySelector('[data-lcdp-dialogue-action="annuler"]');
          payer.textContent=centimesBienfaiteur(total())===0?'Valider la commande':'Payer';
          payer.classList.remove('lcdp-button-accueil-blue','lcdp-button-accueil-green','lcdp-button--foret','lcdp-dialogue-ref__bouton--principal');payer.classList.add('lcdp-button-accueil-orange');
          annulation.textContent='Annuler';
          payer.addEventListener('click',()=>{if(!operation)finir('paiement');});
          annulation.addEventListener('click',async()=>{if(!operation){payer.disabled=true;annulation.disabled=true;await annuler(finir,true);payer.disabled=false;annulation.disabled=false;}});
          actions.replaceChildren(annulation,payer);
        }}
      ];
      bridge()?.changerMode?.(false);
      const suite=await parcourirEtapesCommande({modeleChoix,modeleCarrousel,contexteCommande:statutMembre,presentationDeuxEtapes:true,etapes,depart:bon?2:1,
        surPaiement:async()=>{
          if(!bon)throw notifications().information('Votre bon de commande n’est pas enregistré.');
          await paiement.reglerCommande(idpanier,bon.echeancier);
        }
      });
      if(suite==='annule_bon'){return await quitterTunnel();}
      navigationPaiement=suite==='navigation_paiement';
      return suite;
    }catch(e){
      masquerAttenteFormules();await retourCommande(e,'Votre commande est indisponible. Votre panier reste récupérable.');
    }finally{if(portraitUrl)URL.revokeObjectURL(portraitUrl);if(!navigationPaiement)masquerAttenteFormules();}
  }
  function datePossible(d){return Boolean(courant && d.slice(0,7)===courant.moisActif && d>=courant.dateDebut&&d<=courant.dateFin);}
  function accesDejaChoisi(date,plage){return courant?.acces?.some(a=>a.dateacces===date&&a.plagebookd===plage);}
  function marquerAccesProvisoires(card,date){
    // Jour 1J choisi dès l'ouverture du planning ; autres jours avec accès provisoire.
    const enPlanification = Boolean(courant && (
      (courant.formule === '1J' && date === courant.dateDebut) ||
      (Array.isArray(courant.acces) && courant.acces.some(a =>
        a.dateacces === date && a.origine !== 'existant'))
    ));
    card.classList.toggle('lcdp-planifier-jour--planification-en-cours', enPlanification);
    if(!courant || !Array.isArray(courant.acces))return;
    const plages = courant.acces.filter(a =>
      a.dateacces === date && a.origine !== 'existant'
    );
    for(const acces of plages){
      const slot=card.querySelector('[data-lcdp-card-jour-mois-slot="'+acces.plagebookd+'"]');
      if(!slot)continue;
      // Les accès du panier sont visibles sur le planning général,
      // quel que soit le parc actuellement consulté.
      slot.hidden=false;
      slot.classList.remove('lcdp-planifier-plage--masquee');
      slot.classList.add('lcdp-planifier-plage--acces-personnel');
      slot.setAttribute("data-lcdp-tooltip", 'Plage '+String(acces.plagebookd).slice(5)+' · Accès provisoire (tous parcs)');
      card.setAttribute('aria-label',date+' · Accès provisoire, plage '+String(acces.plagebookd).slice(5));
    }
  }
  // La fermeture du planning n'est pas une action de sortie du formulaire de commande.
  // Seul Annuler, via sortieEtapeConfirmee, résout l'étape générique avec null.
  // Le bouton Annuler mon panier est une décision explicite du membre.
  async function annulerPanierCourant(){
    if(!courant||occupe)return false;
    const idpanier=courant.idpanier;
    occupe=true;
    try{
      const actuel=(await api('/panier')).panier;
      if(!actuel||String(actuel.idpanier)!==String(idpanier)||!['en_cours','pret_paiement'].includes(actuel.statut))
        throw Error('Votre panier a changé. Vérifiez votre situation avant de poursuivre.');
      await api('/annuler','POST',{idpanier});
      const restant=(await api('/panier')).panier;
      if(restant&&String(restant.idpanier)===String(idpanier))
        throw Error('L’annulation de votre panier n’est pas confirmée.');
      window.dispatchEvent(new CustomEvent('lcdp:panier-annule',{detail:{idpanier}}));
      await quitterTunnel();
      return true;
    }finally{occupe=false;}
  }
  async function quitterDepuisPlanning(){
    if(tunnelOuvert && vueEtapes?.workflow?.classList.contains('lcdp-aboreza-recapitulatif'))return false;
    return quitterTunnel();
  }
  window.LCDP_ABOREZA={lireOuvertureCommande,actualiserBandeau: miseAJourBandeau,actif:()=>Boolean(courant),tunnelActif:()=>tunnelOuvert,panier:()=>courant,demarrer,quitter:quitterDepuisPlanning,annulerPanierCourant,selectionnerAcces,datePossible,accesDejaChoisi,marquerAccesProvisoires,afficherPrivilegesAbonnement};
  window.LCDP_ouvrirAboReza=demarrer;

  // Présentation de l'étape 2 : seul le texte défile. Le bouton PLANIFIER et
  // son écouteur restent à leur place dans le DOM, en dehors de cette zone.
  function organiserEtape2Planification() {
    document.querySelectorAll('.lcdp-box-workflow-commande').forEach((workflow) => {
      const titre = workflow.querySelector('.lcdp-box-dialogue-bouton__title');
      if (!titre || !/planifiez\s+à\s+la\s+commande/i.test(titre.textContent || '')) return;
      const actions = workflow.querySelector('.lcdp-box-dialogue-bouton__actions');
      if (!actions || actions.classList.contains('lcdp-aboreza-etape2-actions')) return;
      const boutonPlanifier = Array.from(actions.children).find((element) =>
        element.tagName === 'BUTTON' && /planifier/i.test(element.textContent || '')
      );
      if (!boutonPlanifier) return;
      const informations = document.createElement('div');
      informations.className = 'lcdp-aboreza-etape2-informations';
      Array.from(actions.childNodes).forEach((noeud) => {
        if (noeud !== boutonPlanifier) informations.appendChild(noeud);
      });
      actions.insertBefore(informations, boutonPlanifier);
      actions.classList.add('lcdp-aboreza-etape2-actions');
      workflow.classList.add('lcdp-aboreza-etape2');
    });
  }

  // Le choix des plages conserve la lightbox de confirmation native de PLANIFIER.
  // L'observateur ne gère que la mise en page de l'étape de préparation.
  function demarrerPresentationAboReza() {
    const actualiser = () => {
      organiserEtape2Planification();
    };
    actualiser();
    const observateur = new MutationObserver((mutations) => {
      if (mutations.some((mutation) => mutation.addedNodes.length > 0)) actualiser();
    });
    observateur.observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', demarrerPresentationAboReza, { once: true });
  } else {
    demarrerPresentationAboReza();
  }
})();