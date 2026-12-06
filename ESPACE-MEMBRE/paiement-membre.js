/* La Clé du Parc — Paiement, étape 1 : lecture du bon de commande.
 * Composition du workflow commande et de l’objet canonique
 * objet-bon-de-commande.html (OBJET/HTMLBASE).
 * Les prix et la validation proviennent exclusivement de w-paiement.js.
 */
(() => {
  'use strict';
  const config = window.SITE_CONFIG || {};
  const endpoint = String(config.workerAboRezaUrl || config.WORKER_ABOREZA_URL ||
    (typeof config.apiUrl === 'function' ? config.apiUrl('aboreza-api') : 'https://aboreza-api.lacleduparc.fr'))
    .replace(/\/+$/, '');
  const endpointPaiement = String(config.workerPaiementUrl || config.WORKER_PAIEMENT_URL ||
    (typeof config.apiUrl === 'function' ? config.apiUrl('paiement-api') : 'https://paiement-api.lacleduparc.fr'))
    .replace(/\/+$/, '');
  const nomFormule = { '1J': '1 jour', '1M': '1 mois', '3M': '3 mois', '5M': '5 mois',
    '10M': '10 mois', '11M': '11 mois', '12M': '1 an' };
  const plages = { plage1: '6 h – 10 h', plage2: '10 h – 13 h', plage3: '13 h – 17 h',
    plage4: '17 h – 21 h', plage5: '21 h – 2 h' };
  const formatDate = new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric'
  });
  const formatHeure = new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit'
  });
  let composants = null;
  let ouverture = null;
  const EURO = new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'});

  function cheminObjet(chemin) {
    if (typeof window.LCDP_urlObjet === 'function') return window.LCDP_urlObjet(chemin);
    if (typeof config.objetUrl === 'function') return config.objetUrl(chemin);
    const base = String(config.objetBaseUrl || config.OBJET_BASE || '').replace(/\/+$/, '');
    if (!base) throw new Error('Adresse des composants OBJET non configurée.');
    return base + '/' + chemin.replace(/^\/+/, '');
  }

  async function chargerObjet(chemin, selecteur) {
    const reponse = await fetch(cheminObjet(chemin), { cache: 'no-store', signal: AbortSignal.timeout(15000) });
    if (!reponse.ok) throw new Error('Composant introuvable : ' + chemin);
    const documentObjet = new DOMParser().parseFromString(await reponse.text(), 'text/html');
    const racine = documentObjet.querySelector(selecteur);
    if (!racine) throw new Error('Structure du composant absente : ' + chemin);
    return racine;
  }

  async function obtenirComposants() {
    if (!composants) {
      composants = Promise.all([
        chargerObjet('/HTMLBASE/04-workflow-commande.html', '[data-lcdp-box-workflow-commande]'),
        chargerObjet('/HTMLBASE/objet-bon-de-commande.html', 'template[data-lcdp-bon-commande-contenu]')
      ]).catch(erreur => { composants = null; throw erreur; });
    }
    return composants;
  }

  function dateLisible(iso) {
    const valeur = String(iso || '');
    return /^\d{4}-\d{2}-\d{2}$/.test(valeur)
      ? formatDate.format(new Date(valeur + 'T12:00:00Z')) : valeur || '—';
  }

  function chevaucheRetractation(formule, dateDebut) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateDebut || ''))) return null;
    const pieces = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit'
    }).formatToParts(new Date());
    const morceau = type => pieces.find(p => p.type === type)?.value;
    const jour14 = new Date(Date.UTC(+morceau('year'), +morceau('month') - 1, +morceau('day') + 14))
      .toISOString().slice(0, 10);
    return formule === '1J' ? 'jour' : (dateDebut <= jour14 ? 'pendant' : 'apres');
  }
  function dateCourteJJMMAAAA(dateIso) {
    return /^\d{4}-\d{2}-\d{2}$/.test(String(dateIso || ''))
      ? dateIso.slice(8,10) + '/' + dateIso.slice(5,7) + '/' + dateIso.slice(0,4) : '—';
  }

  function periodeCourte(debutIso, finIso) {
    const debut = String(debutIso || ''), fin = String(finIso || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(debut) || !/^\d{4}-\d{2}-\d{2}$/.test(fin))
      return dateLisible(debut) + ' – ' + dateLisible(fin);
    const format = (iso, avecAnnee) => {
      const d = new Date(iso + 'T12:00:00Z');
      const jour = d.getUTCDate() === 1 ? '1er' : String(d.getUTCDate());
      const mois = new Intl.DateTimeFormat('fr-FR', { timeZone:'UTC', month:'long' }).format(d);
      return jour + ' ' + mois + (avecAnnee ? ' ' + d.getUTCFullYear() : '');
    };
    return format(debut, debut.slice(0,4) !== fin.slice(0,4)) + ' – ' + format(fin, true);
  }

  function remplir(racine, selecteur, valeur) {
    const champ = racine.querySelector(selecteur);
    if (!champ) throw new Error('Champ manquant dans le composant : ' + selecteur);
    champ.textContent = String(valeur);
    return champ;
  }

  function ajouterLigne(liste, intitule, valeur) {
    // Une ligne clonée du modèle de récapitulatif, pas de style supplémentaire.
    const modele = liste.querySelector('.lcdp-box-card-recaporder__row');
    if (!modele) throw new Error('Lignes du récapitulatif introuvables.');
    const ligne = modele.cloneNode(false);
    const titre = document.createElement('dt');
    titre.textContent = intitule;
    const valeurElement = document.createElement('dd');
    valeurElement.textContent = valeur;
    ligne.append(titre, valeurElement);
    return ligne;
  }

  async function apiPaiement(route, options = {}) {
    const reponse = await fetch(endpointPaiement + route, {
      credentials: 'include', cache: 'no-store', signal: AbortSignal.timeout(15000),
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      ...options
    });
    const donnees = await reponse.json().catch(() => null);
    if (!reponse.ok || !donnees?.ok) {
      throw window.LCDP_notificationsCommande.erreurServeur(reponse,donnees,donnees?.code === 'RETENUE_EXPIREE' ? 'Votre panier de commande a expiré.' : donnees?.message || 'Le service Paiement est indisponible.');
    }
    return donnees;
  }

  async function lireDevis(idpanier) {
    const reponse = await apiPaiement('/devis?idpanier=' + encodeURIComponent(idpanier));
    return reponse.devis;
  }

  async function lirePanier(idpanier) {
    const reponse = await fetch(endpoint + '/panier', {
      credentials: 'include', cache: 'no-store', signal: AbortSignal.timeout(15000), headers: { Accept: 'application/json' }
    });
    const retour = await reponse.json().catch(() => null);
    if (!reponse.ok || retour?.ok !== true) {
      throw window.LCDP_notificationsCommande.erreurServeur(reponse,retour,retour?.message || 'Impossible de retrouver votre panier.');
    }
    const panier = retour.panier;
    if (!panier || panier.idpanier !== idpanier) {
      throw new Error('Le panier demandé ne correspond pas au panier actif.');
    }
    // Une commande déjà transmise à Stripe reste reprenable tant que ses
    // retenues sont valides. Le serveur Paiement reste seul juge de l'état
    // de la session et du règlement lors de /valider.
    if (!['pret_paiement', 'transmis_paiement'].includes(panier.statut) ||
        (!panier.commandeBon && (panier.complet !== true ||
        Number(panier.nbSelectionnes) < Number(panier.nbAccesRequis)))) {
      throw window.LCDP_notificationsCommande.information('Complétez les accès requis avant de consulter le bon de commande.');
    }
    if (panier.expirationCommande && Date.parse(panier.expirationCommande) <= Date.now()) {
      throw window.LCDP_notificationsCommande.information('Votre panier de commande a expiré.');
    }
    return panier;
  }

  // Présentation uniquement : conserve les nœuds portant les valeurs du devis
  // et les boutons déjà raccordés au paiement Stripe.
  function presenterBonCommande(recap, panier, devis, zone, liste, message, boutonPayer, infoRetractation) {
    const titre = recap.querySelector('.lcdp-box-card-recaporder__title');
    const liens = recap.querySelector('.lcdp-box-card-recaporder__links');
    const actions = recap.querySelector('.lcdp-box-card-recaporder__actions');
    if (!titre || !liens || !actions) throw new Error('Structure du bon de commande incomplète.');
    recap.classList.add('lcdp-paiement-refonte');

    const creer = (tag, classe, texte) => {
      const noeud = document.createElement(tag);
      if (classe) noeud.className = classe;
      if (texte !== undefined) noeud.textContent = String(texte);
      return noeud;
    };
    const entete = creer('header', 'lcdp-paiement-refonte__entete');
    titre.textContent = 'RÉCAPITULATIF';
    const abonnement = creer('div', 'lcdp-paiement-refonte__abonnement');
    abonnement.append(
      creer('span', '', 'Nouvel abonnement'),
      creer('strong', '', panier.formule || '—')
    );
    const nombreAcces = creer('p', 'lcdp-paiement-refonte__nombre-acces',
      String(panier.nbSelectionnes) + ' accès planifiés à la commande');
    entete.append(titre, abonnement, nombreAcces);

    // Deux consultations en INFORMATION dans le wrapper, sans quitter le bon.
    const liensPrivileges = creer('div', 'lcdp-paiement-refonte__privileges');
    const lienInclus = creer('a', 'lcdp-paiement-refonte__privileges-lien', 'Privilèges inclus');
    lienInclus.href = '#';
    lienInclus.addEventListener('click', async event => {
      event.preventDefault();
      try {
        if (typeof window.LCDP_ABOREZA?.afficherPrivilegesAbonnement !== 'function')
          throw new Error('Consultation des privilèges momentanément indisponible.');
        await window.LCDP_ABOREZA.afficherPrivilegesAbonnement(panier.formule);
      } catch (erreur) {
        console.error('Privilèges inclus', erreur);
      }
    });
    liensPrivileges.append(lienInclus);
    const optionsAjoutees = Array.isArray(panier.options) ? panier.options : [];
    if (optionsAjoutees.length) {
      const lienAjoutes = creer('a', 'lcdp-paiement-refonte__privileges-lien', 'Privilèges ajoutés');
      lienAjoutes.href = '#';
      lienAjoutes.addEventListener('click', async event => {
        event.preventDefault();
        const libelles = {
          '+5 DUOMAX': '+5 invités DUO différents',
          '+5 DUO+': '+5 invités DUO+ par mois',
          '+2 FAMILLE': '+2 invités FAMILLE'
        };
        const lignes = optionsAjoutees.map(option =>
          (libelles[option.code] || option.code) +
          (Number(option.multiplicateur) > 1 ? ' pendant ' + option.multiplicateur + ' mois' : '')
        );
        try {
          await window.LCDP_PLANIFIER_ABOREZA?.informer?.('', {
            titre: 'Privilèges ajoutés',
            libelleBouton: 'Fermer',
            classe: 'lcdp-aboreza-privileges-information',
            lignes
          });
        } catch (erreur) {
          console.error('Privilèges ajoutés', erreur);
        }
      });
      liensPrivileges.append(lienAjoutes);
    }
    entete.append(liensPrivileges);

    const contenu = creer('div', 'lcdp-paiement-refonte__contenu');
    // Une seule ligne, sans carte : période effective de l'abonnement.
    const periode = creer('p', 'lcdp-paiement-refonte__periode',
      periodeCourte(panier.dateDebut, panier.dateFin));
    contenu.append(periode);

    const sectionAcces = creer('section', 'lcdp-paiement-refonte__section');
    sectionAcces.append(creer('h3', 'lcdp-paiement-refonte__rubrique', 'Accès planifiés à la commande'));
    const listeAcces = creer('div', 'lcdp-paiement-refonte__acces');
    (Array.isArray(panier.acces) ? panier.acces : []).forEach(acces => {
      const ligne = creer('div', 'lcdp-paiement-refonte__acces-ligne');
      const horaire = plages[acces.plagebookd] || acces.plagebookd || 'Horaire non renseigné';
      const nomParc = String(acces.nomparc || acces.idparc || 'non renseigné').trim();
      const parc = /^(parc\s+d(?:e|u|es)?\s+)/i.test(nomParc)
        ? nomParc : 'Parc de ' + nomParc;
      ligne.append(
        creer('strong', 'lcdp-paiement-refonte__date', dateLisible(acces.dateacces)),
        creer('span', 'lcdp-paiement-refonte__acces-heure', horaire),
        creer('span', 'lcdp-paiement-refonte__acces-parc', parc)
      );
      listeAcces.append(ligne);
    });
    sectionAcces.append(listeAcces);
    contenu.append(sectionAcces);

    // Les abonnements intégrés sont explicitement conservés lorsqu'ils existent.
    const inclus = [...liste.querySelectorAll('.lcdp-box-card-recaporder__row')].filter(row =>
      row.querySelector('dt')?.textContent?.trim() === 'Abonnement existant inclus');
    if (inclus.length) {
      const sectionInclus = creer('section', 'lcdp-paiement-refonte__section');
      sectionInclus.append(creer('h3', 'lcdp-paiement-refonte__rubrique', 'Abonnements inclus'));
      const listeInclus = creer('div', 'lcdp-paiement-refonte__inclusions');
      inclus.forEach(row => {
        listeInclus.append(creer('p', '', row.querySelector('dd')?.textContent || 'Détails non disponibles'));
      });
      sectionInclus.append(listeInclus);
      contenu.append(sectionInclus);
    }

    const prix = creer('section', 'lcdp-paiement-refonte__prix');
    const masquerDansPrix = row => {
      const intitule = row.querySelector('dt')?.textContent?.trim() || '';
      return intitule === 'Abonnement choisi' || intitule === 'Début' ||
        intitule === 'Fin' || intitule === 'Accès obligatoires' ||
        intitule === 'Abonnement existant inclus' || /^Accès \d+$/.test(intitule);
    };
    [...liste.children].forEach(row => { if (masquerDansPrix(row)) row.remove(); });
    prix.append(liste);
    contenu.append(prix);

    const paiement = creer('section', 'lcdp-paiement-refonte__section lcdp-paiement-refonte__paiement');
    paiement.append(creer('h3', 'lcdp-paiement-refonte__rubrique', 'Paiement'));
    zone.querySelectorAll('.lcdp-workflow-paiement__option').forEach(label => {
      const input = label.querySelector('input');
      const valeur = input?.value;
      const texte = label.querySelector('.lcdp-workflow-paiement__option-text');
      if (!input || !texte) return;
      const details = creer('span', 'lcdp-paiement-refonte__option-details');
      texte.textContent = valeur === 'comptant'
        ? (devis.totalTtc === 0 ? 'Aucun règlement supplémentaire' : 'Règlement en une fois')
        : 'Paiement en ' + devis.echeances.length + ' fois';
      details.append(texte);
      if (valeur === 'comptant' && devis.remiseComptantTtc > 0) {
        details.append(creer('small', '', EURO.format(devis.remiseComptantTtc) + ' de remise immédiate'));
      } else if (valeur === 'echeances' && Array.isArray(devis.echeances) && devis.echeances.length) {
        const dates = Array.isArray(devis.datesEcheances) ? devis.datesEcheances : [];
        devis.echeances.forEach((montantEcheance, index) => {
          const libelleDate = index === 0 ? 'À la commande' : (
            dates[index] ? dateLisible(dates[index]) : 'Date à confirmer'
          );
          const ligneEcheance = creer('small', 'lcdp-paiement-refonte__echeance' +
            (index === 0 ? ' lcdp-paiement-refonte__echeance--immediate' : ' lcdp-paiement-refonte__echeance--future'));
          ligneEcheance.append(creer('span', '', libelleDate), creer('strong', '', EURO.format(montantEcheance)));
          details.append(ligneEcheance);
        });
      }
      const montant = valeur === 'echeances' && Array.isArray(devis.echeances)
        ? devis.echeances[0] : devis.totalTtc;
      const prixOption = creer('strong', 'lcdp-paiement-refonte__option-prix',
        EURO.format(Number(montant) || 0));
      if (valeur === 'echeances') prixOption.classList.add('lcdp-paiement-refonte__option-prix--echeances');
      const boutonRadio = creer('span', 'lcdp-paiement-refonte__radio');
      boutonRadio.setAttribute('aria-hidden', 'true');
      label.replaceChildren(input, boutonRadio, details, prixOption);
      input.addEventListener('change', () => {
        boutonPayer.textContent = (devis.totalTtc === 0 && valeur === 'comptant')
          ? 'Valider la commande'
          : 'Payer ' + EURO.format(valeur === 'echeances' ? devis.echeances[0] : devis.totalTtc);
      });
    });
    if (devis.totalTtc !== 0) boutonPayer.textContent = 'Payer ' + EURO.format(devis.totalTtc);
    paiement.append(zone);
    contenu.append(paiement);
    if (infoRetractation?.hasChildNodes()) contenu.append(infoRetractation);
    contenu.append(liens);

    const pied = creer('footer', 'lcdp-paiement-refonte__pied');
    pied.append(actions);
    recap.replaceChildren(entete);
    if (message) {
      message.classList.add('lcdp-paiement-refonte__message');
      entete.after(message);
    }
    recap.append(contenu, pied);
  }

  function monterBon(workflowModele, recapModele, panier, devis, paiement, numeroCommande) {
    const workflow = workflowModele.cloneNode(true);
    const recap = workflow.querySelector('[data-lcdp-workflow-commande-content]');
    if (!recap || !recapModele.content) throw new Error('Contenu du workflow commande manquant.');
    recap.replaceChildren(recapModele.content.cloneNode(true));
    workflow.classList.add('lcdp-box-workflow-commande--recapitulatif');
    workflow.setAttribute('aria-labelledby', 'lcdp-paiement-recap-titre');
    workflow.tabIndex = -1;
    recap.classList.add('lcdp-workflow-commande-box', 'lcdp-workflow-commande-box--recapitulatif');
    const titre = recap.querySelector('.lcdp-box-card-recaporder__title');
    if (!titre) throw new Error('Titre du récapitulatif manquant.');
    titre.id = 'lcdp-paiement-recap-titre';
    titre.textContent = 'Bon de commande';

    remplir(recap, '[data-lcdp-recaporder-abonnement]',
      'Abonnement ' + (nomFormule[panier.formule] || panier.formule || '—'));
    remplir(recap, '[data-lcdp-recaporder-debut]', dateLisible(panier.dateDebut));
    remplir(recap, '[data-lcdp-recaporder-fin]', dateLisible(panier.dateFin));
    // La notion d'invité Famille, présente dans l'ancien composant, n'est pas
    // une propriété du panier PLANIFIER actuellement retourné par Aboresa.
    recap.querySelector('[data-lcdp-recaporder-invites-row]')?.remove();

    const liste = recap.querySelector('.lcdp-box-card-recaporder__list');
    const premiereLignePrix = recap.querySelector('[data-lcdp-recaporder-prix-initial]')?.closest('.lcdp-box-card-recaporder__row');
    if (!liste || !premiereLignePrix) throw new Error('Structure de prix du récapitulatif manquante.');
    const lignes = [];
    lignes.push(ajouterLigne(liste, 'Numéro de commande', numeroCommande));
    lignes.push(ajouterLigne(liste, 'Accès obligatoires',
      `${panier.nbSelectionnes} / ${panier.nbAccesRequis}`));

    const inclus = Array.isArray(panier.detailsAbonnementsInclus) ? panier.detailsAbonnementsInclus : [];
    for (const abonnement of inclus) {
      const ligneIncluse = ajouterLigne(liste, 'Abonnement existant inclus',
        `${abonnement.typeAbonnement || 'Abonnement'} : du ${dateLisible(abonnement.debut)} au ${dateLisible(abonnement.fin)}`);
      ligneIncluse.classList.add('lcdp-box-card-recaporder__row--wide');
      lignes.push(ligneIncluse);
    }
    // Si le serveur fournit uniquement les identifiants, ne pas inventer de dates.
    const nbSansDetail = Math.max(0,
      (Array.isArray(panier.abonnementsInclus) ? panier.abonnementsInclus.length : 0) - inclus.length);
    for (let i = 0; i < nbSansDetail; i++) {
      lignes.push(ajouterLigne(liste, 'Abonnement existant inclus', 'Détails non disponibles'));
    }

    const acces = Array.isArray(panier.acces) ? panier.acces : [];
    acces.forEach((accesMembre, index) => {
      const nomParc = accesMembre.nomparc || ('Parc ' + (accesMembre.idparc || 'non renseigné'));
      const periode = plages[accesMembre.plagebookd] || accesMembre.plagebookd || 'plage non renseignée';
      const statut = accesMembre.origine === 'existant' ? 'déjà réservé' : 'provisoire';
      const ligneAcces = ajouterLigne(liste, 'Accès ' + (index + 1),
        `${dateLisible(accesMembre.dateacces)} · ${periode} · ${nomParc} (${statut})`);
      ligneAcces.classList.add('lcdp-box-card-recaporder__row--wide');
      lignes.push(ligneAcces);
    });
    premiereLignePrix.before(...lignes);

    // Total commercial brut, indépendant du mode de règlement choisi plus bas.
    const optionsDevis = Array.isArray(devis.options) ? devis.options : [];
    premiereLignePrix.before(ajouterLigne(liste,
      'Abonnement ' + panier.formule, EURO.format(Number(devis.prixAbonnementTtc ?? devis.prixTtc))));
    for (const option of optionsDevis) {
      const code = String(option.code || '');
      premiereLignePrix.before(ajouterLigne(liste,
        'Privilège ' + code,
        EURO.format(Number(option.totalTtc))));
    }

    remplir(recap, '[data-lcdp-recaporder-prix-initial]', EURO.format(devis.prixTtc));
    premiereLignePrix.querySelector('dt').replaceChildren(document.createTextNode('Total TTC'));
    recap.querySelector('[data-lcdp-recaporder-prix-net]')?.closest('.lcdp-box-card-recaporder__row')?.remove();
    if (devis.nombreAbonnementsInclus) {
      premiereLignePrix.before(ajouterLigne(liste, 'Engagements des abonnements intégrés',
        EURO.format(devis.engagementsAnterieursTtc)));
      premiereLignePrix.before(ajouterLigne(liste, 'Montant retenu sur le nouvel abonnement',
        '− ' + EURO.format(devis.creditAbonnementsInclus)));
      if (devis.excedentSansRemboursementTtc>0)
        premiereLignePrix.before(ajouterLigne(liste, 'Écart sans remboursement',
          EURO.format(devis.excedentSansRemboursementTtc)));
    }
    // La TVA est incluse dans les prix TTC du devis ; pas de libellé encombrant.
    // Aucun code de remise n’est géré par ce cycle : ne pas afficher de champ inactif.
    recap.querySelector('.lcdp-box-card-recaporder__row--code')?.remove();
    const boutonPayer = recap.querySelector('[data-lcdp-recaporder-pay]');
    if (!boutonPayer) throw new Error('Bouton Payer du récapitulatif manquant.');
    boutonPayer.textContent = devis.totalTtc === 0 ? 'Valider la commande' : 'Payer';
    const zone = document.createElement('div');
    zone.className = 'lcdp-workflow-paiement';
    zone.setAttribute('role', 'radiogroup');
    zone.setAttribute('aria-label', 'Paiement');
    const options = [
      ['comptant', devis.totalTtc === 0 ? 'Aucun règlement supplémentaire' : 'Règlement en une fois'],
      ...(devis.echelonnePossible ? [['echeances', 'Paiement échelonné (première échéance ' + EURO.format(devis.echeances[0]) + ')']] : [])
    ];
    for(const [valeur, titreOption] of options) {
      const label = document.createElement('label');
      label.className = 'lcdp-workflow-paiement__option';
      const input = document.createElement('input');
      input.type='radio'; input.name='lcdp-paiement-echeancier';input.value=valeur;
      input.checked = valeur === 'comptant';
      const span = document.createElement('span');
      span.className = 'lcdp-workflow-paiement__option-text';
      span.textContent = titreOption;
      input.addEventListener('change',()=>{
        // Le total de vente ne varie jamais selon le règlement sélectionné.
      });
      label.append(input,span);zone.append(label);
    }
    recap.querySelector('.lcdp-box-card-recaporder__actions')?.before(zone);

    // Information contractuelle : aucune option de rétractation à sélectionner.
    // Les droits pendant la période relèvent des contrôles côté serveur.
    const periodeRetractation = chevaucheRetractation(panier.formule, panier.dateDebut);
    if (periodeRetractation === null) throw new Error('Date de début non vérifiable.');
    const infoRetractation = document.createElement('section');
    infoRetractation.className = 'lcdp-paiement-retractation-info';
    infoRetractation.setAttribute('aria-label','Information sur la rétractation');
    const texteRetractation = document.createElement('p');
    if (periodeRetractation === 'jour') {
      texteRetractation.textContent =
        'L’abonnement à la journée relève des dispositions particulières décrites dans les CGV.';
    } else {
      texteRetractation.textContent =
        'Cette commande peut ouvrir droit à une rétractation dans un délai de 14 jours, dans les conditions indiquées dans les CGV.';
    }
    infoRetractation.append(texteRetractation);
    if (periodeRetractation === 'pendant') {
      const mention = document.createElement('p');
      mention.textContent =
        'Votre abonnement débute pendant cette période : ses privilèges d’invitation et son horizon de planning sont ceux d’un abonnement 1M standard, sans extension, jusqu’à la fin du délai de rétractation. Votre formule complète s’applique ensuite.';
      infoRetractation.append(mention);
      const lien = document.createElement('button');
      lien.type = 'button';
      lien.className = 'lcdp-paiement-retractation-info__lien';
      lien.textContent = 'Modalités de rétractation et de remboursement';
      lien.addEventListener('click', async () => {
        const informer = window.LCDP_PLANIFIER_ABOREZA?.informer;
        if (typeof informer !== 'function') {
          window.open(urlMembre('/ESPACE-MEMBRE/cgv-lcdp.html'), '_blank', 'noopener,noreferrer');
          return;
        }
        try {
          await informer('', {
            titre: 'Rétractation et remboursement',
            libelleBouton: 'Fermer',
            lignes: [
              'Le délai de rétractation court pendant 14 jours après le jour de la commande, dans les conditions prévues par les CGV.',
              'Pendant ce délai, l’abonnement débuté fonctionne avec l’horizon de planning et les privilèges d’invitation standard de la formule 1M, sans extension.',
              'En cas de rétractation : remboursement du montant versé à la commande si aucune journée n’est consommée.',
              'Une journée consommée : déduction du tarif 1J standard en vigueur à la souscription.',
              'Deux journées consommées : déduction de deux fois le tarif 1J standard.',
              'Trois journées consommées ou plus : déduction du tarif 1M standard.',
              'Les retenues sont plafonnées au montant effectivement encaissé. L’avoir définitif est calculé à la prise d’effet de la rétractation.'
            ]
          });
        } catch (erreur) {
          console.error('Information de rétractation indisponible', erreur);
        }
      });
      infoRetractation.append(lien);
    }
    boutonPayer.addEventListener('click',async()=>{
      if (boutonPayer.disabled) return;
      boutonPayer.disabled = true;
      const precedent = boutonPayer.textContent;
      boutonPayer.textContent = 'Validation…';
      try {
        const echeancier = zone.querySelector('input:checked')?.value || 'comptant';
        const retour = await apiPaiement('/valider',{method:'POST',
          body:JSON.stringify({idpanier:panier.idpanier,echeancier})});
        if (retour.termine && retour.commande?.statut === 'paye') {
          paiement.termine = true;
          if(!window.LCDP_origineCommande.quitter())window.location.assign(urlMembre('/ESPACE-MEMBRE/accueil-membre.html'));
          return;
        }
        if (!/^https:\/\//.test((retour.paymentPageUrl || retour.checkoutUrl) || ''))
          throw new Error('Adresse de paiement sécurisée indisponible.');
        window.location.assign(window.LCDP_origineCommande.transmettre(retour.paymentPageUrl || retour.checkoutUrl));
      } catch(erreur) {
        const message=erreur?.message||'Paiement indisponible.';
        try{
          const bridge=window.LCDP_PLANIFIER_ABOREZA;
          if(erreur?.profil==='information')await bridge.informer(message,{libelleBouton:'Fermer'});
          else await bridge.alerter(message,{libelleBouton:'Fermer'});
        }catch(e){afficherMessage(recap,message);}
        boutonPayer.disabled = false;
        boutonPayer.textContent = precedent;
      }
    });

    const boutonAnnuler = recap.querySelector('[data-lcdp-recaporder-cancel]');
    if (boutonAnnuler) {
      boutonAnnuler.textContent = 'Fermer le récapitulatif';
      boutonAnnuler.classList.add('lcdp-paiement-refonte__fermer');
      boutonAnnuler.setAttribute('aria-label', 'Fermer le récapitulatif');
      boutonAnnuler.setAttribute('data-lcdp-tooltip', 'Fermer et revenir au planning');
      boutonAnnuler.textContent = '×';
      recap.querySelector('.lcdp-paiement-refonte__entete')?.append(boutonAnnuler);
    }
    // Précédent et Retour au planning avaient exactement la même action :
    // conserver une seule sortie, sans annuler la commande ni les retenues.
    recap.querySelector('[data-lcdp-recaporder-back]')?.remove();
    const actions = recap.querySelector('.lcdp-box-card-recaporder__actions');
    if (actions) actions.replaceChildren(boutonPayer);

    const urlPublic = chemin => typeof window.LCDP_urlPublic === 'function'
      ? window.LCDP_urlPublic(chemin)
      : (typeof config.publicUrl === 'function' ? config.publicUrl(chemin)
        : String(config.publicBaseUrl || config.PUBLIC_BASE || '').replace(/\/+$/, '') + chemin);
    const reglementClub = recap.querySelector('[data-lcdp-recaporder-reglement-club]');
    const reglementApp = recap.querySelector('[data-lcdp-recaporder-reglement-application]');
    if (reglementClub) reglementClub.href = urlPublic('/ESPACE-PUBLIC/reglement-club.html');
    if (reglementApp) reglementApp.href = urlPublic('/ESPACE-PUBLIC/reglement-app.html');
    const cgv = recap.querySelector('[data-lcdp-recaporder-cgv]');
    const urlCgv = urlMembre('/ESPACE-MEMBRE/cgv-lcdp.html');
    if (cgv) {
      const a = document.createElement('a');
      a.href = urlCgv;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = 'CGV';
      cgv.replaceWith(a);
    }

    const message = recap.querySelector('[data-lcdp-recaporder-message]');
    if (message) {
      let note = 'Paiement à effectuer.';
      if (panier.expirationCommande) {
        const expiration = new Date(panier.expirationCommande);
        if (Number.isFinite(expiration.getTime())) {
          note = `Commande en cours, valable jusqu’au ${formatHeure.format(expiration)}.\nPaiement à effectuer.`;
        }
      }
      message.textContent = note;
      message.hidden = false;
      // Afficher la durée de validité AVANT le détail de la commande.
      liste.before(message);
    }

    presenterBonCommande(recap, panier, devis, zone, liste, message, boutonPayer, infoRetractation);

    return workflow;
  }

  // Reprise d'une commande déjà transmise à Stripe : ne pas redemander
  // un devis sur un panier en état transmis_paiement.
  // L'API Paiement décide si la session existante est encore utilisable.
  async function reprendrePaiementTransmis(idpanier) {
    const etat = await apiPaiement('/etat?idpanier=' + encodeURIComponent(idpanier));
    if (etat.commande?.statut === 'paye') {
      if(!window.LCDP_origineCommande.quitter())window.location.assign(urlMembre('/ESPACE-MEMBRE/accueil-membre.html'));
      return 'paye';
    }
    if (etat.commande?.statut === 'annule') {
      throw window.LCDP_notificationsCommande.information('Cette commande est annulée. Revenez au parcours abonnement pour recommencer.');
    }
    const retour = await apiPaiement('/valider', {
      method: 'POST',
      body: JSON.stringify({ idpanier, echeancier: Number(etat.commande?.nbEcheances)>1?'echeances':'comptant' })
    });
    if (retour.termine && retour.commande?.statut === 'paye') {
      if(!window.LCDP_origineCommande.quitter())window.location.assign(urlMembre('/ESPACE-MEMBRE/accueil-membre.html'));
      return 'paye';
    }
    if (!/^https:\/\//.test((retour.paymentPageUrl || retour.checkoutUrl) || '')) {
      throw new Error(retour.message || 'La session Stripe ne peut pas encore être reprise. Votre commande est conservée.');
    }
    window.location.assign(window.LCDP_origineCommande.transmettre(retour.paymentPageUrl || retour.checkoutUrl));
    return 'checkout';
  }

  // Services de commande consommés par ABO-RÉZA, sans montage d'écran.
  function verifierCoherenceCommande(panier,devis) {
    if (!devis || devis.idpanier !== panier.idpanier) throw Error('Devis du panier indisponible.');
    // Une divergence entre les options du panier et le devis interdit le paiement.
    const optionsPanier = Array.isArray(panier.options) ? panier.options : [];
    const optionsDevis = Array.isArray(devis.options) ? devis.options : [];
    const totalOptions = optionsPanier.reduce((n,o)=>n+Math.round(Number(o.totalTtc)*100),0);
    if (optionsPanier.length !== optionsDevis.length ||
        totalOptions !== Math.round(Number(devis.optionsTtc || 0)*100) ||
        optionsPanier.some(o => !optionsDevis.some(d =>
          d.code === o.code && Math.round(Number(d.totalTtc)*100) === Math.round(Number(o.totalTtc)*100)))) {
      throw new Error('Le devis ne reprend pas exactement les privilèges du panier. Paiement bloqué.');
    }

  }
  async function lireCommande(idpanier) {
    const panier=await lirePanier(idpanier);
    // Un bon enregistré est la référence : ne pas relire les tarifs courants.
    const bon=panier.commandeBon;
    if(bon){
      if(bon.idpanier!==idpanier||bon.panier?.idpanier!==idpanier||bon.devis?.idpanier!==idpanier)
        throw Error('Bon de commande enregistré incohérent.');
      verifierCoherenceCommande(bon.panier,bon.devis);
      return {panier,devis:bon.devis};
    }
    const devis=await lireDevis(idpanier);
    verifierCoherenceCommande(panier,devis);
    return {panier,devis};
  }
  async function preparerBonCommande(demande) {
    const retour=await apiPaiement('/preparer-commande',{method:'POST',body:JSON.stringify(demande)});
    const bon=retour.bon;
    if(bon?.idpanier!==demande.idpanier||!/^LCDP-\d{6}-[A-F0-9]{12}-[1-9]\d*$/.test(bon.numeroCommande||'')||bon.totalCentimes!==demande.totalCentimes||bon.echeancier!==demande.echeancier||bon.panier?.idpanier!==demande.idpanier||bon.devis?.idpanier!==demande.idpanier)throw Error('Bon de commande non confirmé.');
    const codes=(bon.panier.options||[]).map(o=>o.code).sort();
    if(JSON.stringify(codes)!==JSON.stringify(demande.codes.slice().sort()))throw Error('Les extensions du bon ne correspondent pas à votre confirmation.');
    verifierCoherenceCommande(bon.panier,bon.devis);
    return bon;
  }
  async function attribuerNumeroCommande(idpanier) {
    const attribution = await apiPaiement('/numero-commande', {
      method:'POST', body:JSON.stringify({idpanier})
    });
    if (!/^(?:C-)?LCDP-\d{6}-[A-F0-9]{12}-[1-9]\d*$/.test(attribution.numeroCommande || ''))
      throw new Error('Le numéro de commande ne peut pas être attribué.');

    return attribution.numeroCommande;
  }
  async function reglerCommande(idpanier,echeancier) {
    if (!['comptant','echeances'].includes(echeancier)) throw Error('Échéancier non choisi.');
    const retour = await apiPaiement('/valider',{method:'POST',
      body:JSON.stringify({idpanier,echeancier})});
    if (retour.termine && retour.commande?.statut === 'paye') {
      if(!window.LCDP_origineCommande.quitter())window.location.assign(urlMembre('/ESPACE-MEMBRE/accueil-membre.html'));
      return 'paye';
    }
    const url=retour.paymentPageUrl || retour.checkoutUrl;
    if (!/^https:\/\//.test(url || '')) throw Error('Adresse de paiement sécurisée indisponible.');
    window.location.assign(window.LCDP_origineCommande.transmettre(url));
    return 'checkout';
  }

  async function ouvrirBonCommande(idpanier, surOuverture) {
    if (ouverture) {
      if (typeof surOuverture === 'function') surOuverture();
      return ouverture;
    }
    const traitement = (async () => {
      // Les modèles HTML et les lectures serveur sont indépendants : les charger en parallèle.
      const [[modeleWorkflow, modeleRecap], [panier, devis]] = await Promise.all([
        obtenirComposants(), Promise.all([lirePanier(idpanier), lireDevis(idpanier)])
      ]);
      verifierCoherenceCommande(panier,devis);
      const numeroCommande = await attribuerNumeroCommande(idpanier);
      const paiement = { termine:false };
      const bonPrepare = monterBon(modeleWorkflow, modeleRecap, panier, devis, paiement, numeroCommande);
      // Le bon rejoint la vue COMMANDE, sœur de PLANNING dans le main commun.
      const slot = document.getElementById('lcdp-aboreza-workflow-slot');
      const conteneur = slot?.parentElement?.matches('.lcdp-site-main') ? slot.parentElement : null;
      if (!slot || !conteneur) throw new Error('La page de paiement est momentanément indisponible.');
      const workflow = bonPrepare;
      workflow.classList.add('lcdp-aboreza-workflow-interne', 'lcdp-aboreza-recapitulatif');
      workflow.setAttribute('role', 'region');
      workflow.removeAttribute('aria-modal');
      const masques = [...conteneur.children].filter(element => element !== slot)
        .map(element => ({ element, hidden: element.hidden }));
      const boutonRetour = workflow.querySelector('[data-lcdp-recaporder-cancel]');
      const boutonPrecedent = workflow.querySelector('[data-lcdp-recaporder-back]');
      const precedent = document.activeElement;
      masques.forEach(({ element }) => { element.hidden = true; });
      slot.hidden = false;
      slot.replaceChildren(workflow);
      // Compter ici la consultation réelle du récapitulatif de commande actif.
      (window.LCDP_affichagesLegauxEnAttente ||= []).push('vt-paiement-membre');
      window.dispatchEvent(new Event('lcdp:affichage-legal'));
      if (typeof surOuverture === 'function') surOuverture();
      await new Promise(resolve => {
        let ferme = false;
        const terminer = () => {
          if (ferme) return;
          ferme = true;
          workflow.removeEventListener('keydown', touche);
          workflow.remove();
          slot.hidden = true;
          masques.forEach(({ element, hidden }) => { element.hidden = hidden; });
          if (precedent?.isConnected && typeof precedent.focus === 'function') precedent.focus();
          resolve();
        };
        const touche = event => {
          if (event.key === 'Escape') { event.preventDefault(); return; }
          if (event.key !== 'Tab') return;
          const focusables = [...workflow.querySelectorAll('a[href],button:not(:disabled),input:not(:disabled)')];
          if (!focusables.length) { event.preventDefault(); workflow.focus(); return; }
          const premier = focusables[0], dernier = focusables[focusables.length - 1];
          if (event.shiftKey && document.activeElement === premier) { event.preventDefault(); dernier.focus(); }
          else if (!event.shiftKey && document.activeElement === dernier) { event.preventDefault(); premier.focus(); }
        };
        boutonRetour?.addEventListener('click', terminer);
        boutonPrecedent?.addEventListener('click', terminer);
        workflow.addEventListener('keydown', touche);
        // Le clic hors du récapitulatif ne ferme jamais le tunnel.
        // Commencer en haut du bon, sans déplacer l’affichage sur le dernier bouton.
        workflow.querySelector('.lcdp-box-workflow-commande__card')?.scrollTo(0, 0);
        workflow.focus({ preventScroll: true });
      });
    })();
    ouverture = traitement;
    try { return await traitement; } finally { ouverture = null; }
  }

  function urlMembre(chemin) {
    if(typeof window.LCDP_urlMembre === 'function') return window.LCDP_urlMembre(chemin);
    if(typeof config.membreUrl === 'function') return config.membreUrl(chemin);
    return String(config.membreBaseUrl || 'https://membre.lacleduparc.fr').replace(/\/+$/,'')+chemin;
  }
  function afficherMessage(recap, texte){
    const champ=recap.querySelector('[data-lcdp-recaporder-message]');
    if(champ){champ.textContent=String(texte);champ.hidden=false;}
  }
  function boutonLogoConfirmation(bouton) {
    const logo = document.createElement('img');
    logo.className = 'lcdp-button-logo__image';
    logo.src = cheminObjet('/IMAG/LOGO/logo-bouton-navigation-192.webp');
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
  async function traiterRetourStripe(){
    if (window.LCDP_retourPaiementRedirige) return;
    const q=new URLSearchParams(location.search);
    if(q.get('paiement')!=='retour')return;
    const id=q.get('idpanier');
    if(!id)return;
    if(q.get('retour')==='success' && !window.LCDP_origineCommande.lire()) {
      // Rétrocompatibilité : sessions Stripe créées avant le changement d’URL.
      window.location.replace(urlMembre('/ESPACE-MEMBRE/accueil-membre.html') +
        '?paiement=retour&retour=success&idpanier=' + encodeURIComponent(id));
      return;
    }
    if(q.get('retour')==='cancel'){
      afficherRetourEnAttente('Le paiement n’a pas été effectué. Vous pouvez reprendre la session de paiement tant qu’elle est valide.', id);
      return;
    }
    for(let tentative=0;tentative<8;tentative++){
      try{
        const reponse=await apiPaiement('/etat?idpanier='+encodeURIComponent(id));
        if(reponse.commande?.statut==='paye'){
          await afficherRetourEnAttente(
            'Votre paiement est enregistré. Merci. À bientôt dans les parcs.',
            null, true
          );
          return;
        }
      }catch(e){console.error('État Paiement',e);}
      await new Promise(resolve=>setTimeout(resolve,1500));
    }
    const dialogue = await afficherRetourEnAttente(
      'Merci pour votre règlement. Nous attendons sa confirmation définitive. Vous pouvez quitter ce parcours pendant cette vérification.'
    );
    // Continuer la vérification sans bloquer le membre ni proposer un second paiement.
    for (let tentative=0; tentative<30 && dialogue?.racine?.isConnected; tentative++) {
      await new Promise(resolve=>setTimeout(resolve,3000));
      try {
        const reponse=await apiPaiement('/etat?idpanier='+encodeURIComponent(id));
        if(reponse.commande?.statut==='paye') {
          dialogue.titre.textContent='Paiement enregistré';
          dialogue.texte.replaceChildren('Votre paiement est enregistré. Merci.',document.createElement('br'),'À bientôt dans les parcs.');
          boutonLogoConfirmation(dialogue.bouton);
          return;
        }
      } catch (e) { console.error('Confirmation Paiement',e); }
    }
  }
  async function afficherRetourEnAttente(message, panierAReprendre=null, confirme=false){
    try {
      // Le retour de paiement conserve sa propre action, mais partage le profil visuel INFORMATION.
      await window.LCDP_chargerCssDialogueUneFois(cheminObjet('/CSSBASE/lcdp-boite-dialogue.css'));
      const racine = await chargerObjet(
        '/HTMLBASE/02-dialogue-reference-information.html',
        '[data-lcdp-dialogue-reference="information"]'
      );
      // Le slot PLANIFIER neutralise les clics par défaut : réactiver ceux du dialogue de retour paiement.
      racine.classList.add('lcdp-boite-dialogue--interactive');
      const titre = racine.querySelector('[data-lcdp-dialogue-titre]');
      const texte = racine.querySelector('[data-lcdp-dialogue-message]');
      const bouton = racine.querySelector('[data-lcdp-dialogue-action="compris"]');
      if (!titre || !texte || !bouton) throw new Error('Structure INFORMATION paiement incomplète.');
      titre.textContent = confirme ? 'Paiement enregistré' : (panierAReprendre ? 'Reprise du paiement' : 'Merci pour votre commande');
      if (confirme) texte.replaceChildren('Votre paiement est enregistré. Merci.',document.createElement('br'),'À bientôt dans les parcs.');
      else texte.textContent = message;
      const fermer = () => {
        racine.remove();
        if(!window.LCDP_origineCommande.quitter())window.location.replace(urlMembre('/ESPACE-MEMBRE/accueil-membre.html'));
      };
      if (panierAReprendre) {
        bouton.textContent = 'Reprendre le paiement';
        bouton.addEventListener('click', async () => {
          bouton.disabled = true;
          try {
            const reponse = await apiPaiement('/valider', {
              method: 'POST',
              body: JSON.stringify({idpanier:panierAReprendre,echeancier:'comptant'})
            });
            if ((reponse.paymentPageUrl || reponse.checkoutUrl) &&
                /^https:\/\//.test((reponse.paymentPageUrl || reponse.checkoutUrl))) {
              window.location.assign(window.LCDP_origineCommande.transmettre(reponse.paymentPageUrl || reponse.checkoutUrl));
            } else if (reponse.commande?.statut === 'paye') {
              fermer();
            } else {
              throw new Error('Paiement non repris.');
            }
          } catch (e) {
            const bridge=window.LCDP_PLANIFIER_ABOREZA;
            try{if(e?.profil==='information')await bridge.informer(e.message,{libelleBouton:'Fermer'});else await bridge.alerter(e.message,{libelleBouton:'Fermer'});}catch{texte.textContent=e.message;}
            bouton.disabled = false;
            bouton.textContent = 'Reprendre le paiement';
          }
        });
      } else {
        bouton.textContent = 'Fermer';
        if (confirme) boutonLogoConfirmation(bouton);
        bouton.addEventListener('click', fermer);
      }
      const hote = document.getElementById('lcdp-planifier-dialogues-slot') ||
        document.querySelector('.lcdp-planifier-wrapper');
      if (!hote) throw new Error('Conteneur du retour paiement absent.');
      hote.append(racine);
      titre.tabIndex=-1;titre.focus({preventScroll:true});
      return {racine,titre,texte,bouton};
    } catch (e) { console.error('Retour Paiement', e); }
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',traiterRetourStripe);
  else traiterRetourStripe();
  window.LCDP_PAIEMENT = Object.freeze({ ouvrirBonCommande, reprendrePaiementTransmis, lireCommande, preparerBonCommande, attribuerNumeroCommande, reglerCommande });
})();