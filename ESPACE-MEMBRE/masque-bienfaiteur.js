/* Copie du rendu de l'étape 1 bienfaiteur de aboreza-membre.js.
 * Prévisualisation autonome : données fictives, aucune API métier. */
(() => {
  'use strict';
  const base='https://lacleduparc.fr/OBJET';
  let composants=null,composantsBienfaiteur=null,vueEtapes=null;
  const cfg={};
  const afficherAttenteFormules=()=>{};
  const masquerAttenteFormules=()=>{};
  const api=async()=>{throw Error('Aucune écriture dans ce masque.');};
  async function lireObjet(chemin,selecteur){
    const r=await fetch(base+chemin,{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(15000)});
    if(!r.ok)throw Error('Objet indisponible : '+chemin);
    const n=new DOMParser().parseFromString(await r.text(),'text/html').querySelector(selecteur);
    if(!n)throw Error('Structure indisponible : '+chemin);
    return n;
  }
  async function chargerTemplates(){
    if(!composants){
      const [workflow,champ]=await Promise.all([
        lireObjet('/HTMLBASE/04-workflow-commande.html','[data-lcdp-box-workflow-commande]'),
        lireObjet('/HTMLBASE/03-champ-formulaire.html','[data-lcdp-box-champ-formulaire]')
      ]);
      composants={workflow,champ};
    }
    return composants;
  }
  async function informer(titre,message){
    const d=await lireObjet('/HTMLBASE/02-dialogue-reference-information.html','[data-lcdp-dialogue-reference="information"]');
    d.dataset.lcdpDialogueContext='conteneur';
    d.querySelector('[data-lcdp-dialogue-titre]').textContent=titre;
    d.querySelector('[data-lcdp-dialogue-message]').textContent=message;
    const bouton=d.querySelector('[data-lcdp-dialogue-action="compris"]');
    bouton.textContent='Fermer';document.getElementById('lcdp-planifier-dialogues-slot').append(d);
    const w=vueEtapes?.workflow,initial=w?.inert;if(w)w.inert=true;
    bouton.focus();
    await new Promise(resolve=>bouton.addEventListener('click',()=>{d.remove();if(w)w.inert=initial;resolve();},{once:true}));
  }
  const retourCommande=(e,defaut)=>informer('Information',e?.message||defaut);
  const bridge=()=>({
    attendreBandeauCommande:()=>{},
    ouvrirEtatCivilCommande:async()=>{await informer('Prévisualisation','Les données du bénéficiaire sont fictives.');return null;},
    ouvrirAdresseFacturation:async()=>{await informer('Prévisualisation','L’adresse affichée est fictive.');return null;}
  });
  const ouvrirDetailBienfaiteur=async()=>informer('Prévisualisation','Le détail de l’abonnement ne consulte aucun service métier.');
  const sortieEtapeConfirmee=(workflow,finir)=>valeur=>valeur===null?informer('Prévisualisation','Aucun panier réel n’est annulé.'):finir(valeur);
  const urlMembre=path=>path;
  window.LCDP_urlMembre=urlMembre;
  const dateNumeriqueBienfaiteur = iso => new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(iso + 'T12:00:00Z'));
  const periodeBienfaiteur = offre => 'du '+dateNumeriqueBienfaiteur(offre.dateDebut)+' au '+dateNumeriqueBienfaiteur(offre.dateFin);
  const euroBienfaiteur = centimes => new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'}).format(centimes/100);
  function elem(tag, classe, texte) {
    const x = document.createElement(tag);
    if (classe) x.className = classe;
    if (texte !== undefined) x.textContent = texte;
    return x;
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
    const objet = modele ? modele.cloneNode(true) : contenu;
    // Le bon se compose directement dans le contenu du workflow.
    if (modele) {
      objet.removeAttribute('role');
      objet.removeAttribute('aria-modal');
      contenu.replaceChildren(objet);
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
      const modele = commande ? null : modelePersonnalise || (type === 'calendrier' ? composants.calendrier : composants.dialogue);
      const { workflow, objet } = monterWorkflow(modele,
        personnalise ? type : type === 'calendrier' ? 'calendrier-an' : 'confirmation', titre);
      workflow.classList.add('lcdp-aboreza-workflow-interne');
      workflow.setAttribute('role', 'region');
      workflow.removeAttribute('aria-modal');
      const titreElement = personnalise ? null : objet.querySelector(type === 'calendrier'
        ? '[data-lcdp-calendrier-an-title]' : '[data-lcdp-dialogue-title]');
      const fermeture = personnalise ? null : objet.querySelector(type === 'calendrier'
        ? '[data-lcdp-calendrier-an-close]' : '[data-lcdp-dialogue-close]');
      if (!personnalise && (!titreElement || !fermeture)) {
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
        // Une étape terminée ne réaffiche pas la page de départ.
        objet.inert = true;
        resolve(valeur);
      };
      const esc = neutraliserEchap;
      fermeture?.addEventListener('click', () => finir(null));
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

  function creerSpinnerAboReza() {
    const roue = elem('div', 'lcdp-loading-spinner');
    roue.setAttribute('aria-hidden', 'true');
    roue.innerHTML = `
      <svg class="lcdp-loading-spinner__track" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="16" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"></circle></svg>
      <svg class="lcdp-loading-spinner__arc" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="16" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-dasharray="100" stroke-dashoffset="75"></circle></svg>
      <span class="lcdp-loading-spinner__dot"></span>`;
    return roue;
  }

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
      // Reprendre exactement le chevron compact de 01-carrousel.js.
      function chevron(bouton,direction){
        const ns='http://www.w3.org/2000/svg';
        const svg=document.createElementNS(ns,'svg');
        for(const [k,v] of Object.entries({viewBox:'0 0 12 12',width:'10',height:'10','aria-hidden':'true',focusable:'false'}))svg.setAttribute(k,v);
        svg.classList.add('lcdp-box-carousel__chevron');
        const trace=document.createElementNS(ns,'path');
        for(const [k,v] of Object.entries({d:direction==='prev'?'M 8 2 L 4 6 L 8 10':'M 4 2 L 8 6 L 4 10',fill:'none',stroke:'currentColor','stroke-width':'1.7','stroke-linecap':'round','stroke-linejoin':'round'}))trace.setAttribute(k,v);
        svg.append(trace);bouton.replaceChildren(svg);
      }
      chevron(precedent,'prev');chevron(suivant,'next');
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

  async function demarrerBienfaiteur(offre,identite){
    let portraitUrl=null;
    try{
      afficherAttenteFormules('Chargement du parcours bienfaiteur');
      const contexteCommande='Membre bienfaiteur';
      // Le bandeau d'identité est requis uniquement au montage de cet écran.
      const [[modeleChamp,modeleChoix,modeleCarrousel,modeleAbonnement,modeleDfa,modelePrix,modelePaiement,modeleMembre,modeleMail]]=await Promise.all([
        chargerTemplatesBienfaiteur(),bridge()?.attendreBandeauCommande?.()
      ]);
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
            await informer('Prévisualisation','Aucune commande réelle n’est enregistrée.');
          });
          actions.replaceChildren(annuler,commander);actualiser();
        }}
      ];
      return await ecranCommande(modeleChoix,modeleCarrousel,contexteCommande,1,1,2,etapes[0].titre,etapes[0].installer,'confirmer',false);
    } catch(e) { await retourCommande(e,'Le masque est indisponible.'); }
  }

  async function monter(){
    const b=await lireObjet('/HTMLBASE/02-bandeau-nav.html','[data-lcdp-box-bandeau-nav]');
    const logo=b.querySelector('img');logo.src=base+'/IMAG/LOGO/logo-bandeau-2.webp';
    b.querySelector('[data-lcdp-bandeau-nav-label]').textContent='Espace membre';
    document.getElementById('lcdp-bandeau-slot').append(b);
    await demarrerBienfaiteur({nom:'Abonnement permanent',formule:'12M',codeTarif:'12M',prix:84000,dfa:15000,tauxTva:10,duree:12,dateDebut:'2027-01-01',dateFin:'2027-12-31'}, {nom:'Dupont',prenom:'Camille',email:'camille.dupont@example.com',adresse1:'12 rue des Jardins',adresse2:'75000 Paris',adresse3:'Bâtiment A'});
  }
  monter().catch(e=>{document.getElementById('lcdp-aboreza-workflow-slot').replaceChildren(elem('p','lcdp-box-formulaire__note',e.message));});
})();
