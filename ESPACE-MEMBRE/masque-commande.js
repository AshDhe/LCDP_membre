/* Masque de consultation : données fictives, aucune API métier, aucune écriture. */
(() => {
  'use strict';
  const base='https://lacleduparc.fr/OBJET';
  const slot=document.getElementById('lcdp-aboreza-workflow-slot');
  const dialogues=document.getElementById('lcdp-planifier-dialogues-slot');
  const params=new URLSearchParams(location.search);
  const statut=params.get('statut')==='abonne'?'MEMBRE ABONNÉ':'MEMBRE INVITÉ';
  const nbEcheances=params.get('paiement')==='1'?1:params.get('paiement')==='2'?2:3;
  const exemple={
    nom:'DUPONT',prenom:'Camille',email:'camille.dupont@example.com',
    adresse:['12 rue des Jardins','75000 Paris','Bâtiment A'],
    produit:'Abonnement permanent (12M)',periode:'Du 1er janvier au 31 décembre 2027',
    prix:84000,tva:10,remise:nbEcheances===1?0:6000,
    extensions:[{nom:'+5 invités DUO différents',prix:2200},{nom:'+2 invités FAMILLE',prix:3300}],
    acces:[['Samedi 2 janvier 2027','6 h – 10 h','Parc de démonstration A'],['Dimanche 3 janvier 2027','13 h – 17 h','Parc de démonstration B'],['Samedi 6 février 2027','10 h – 13 h','Parc de démonstration A'],['Dimanche 7 février 2027','17 h – 21 h','Parc de démonstration B']]
  };
  if(params.get('extensions')==='0')exemple.extensions=[];
  const euro=n=>new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'}).format(n/100);
  const elem=(tag,classe,texte)=>{const n=document.createElement(tag);if(classe)n.className=classe;if(texte!==undefined)n.textContent=texte;return n;};
  const lire=async(nom,selecteur)=>{
    const r=await fetch(base+'/HTMLBASE/'+nom,{credentials:'omit',signal:AbortSignal.timeout(15000)});
    if(!r.ok)throw Error('Objet indisponible : '+nom);
    const n=new DOMParser().parseFromString(await r.text(),'text/html').querySelector(selecteur);
    if(!n)throw Error('Structure indisponible : '+nom);
    return n;
  };
  const confirmation=(parent,texte,obligatoire=true)=>{
    const label=elem('label','lcdp-box-champ-formulaire__checkbox-line');
    const check=elem('input');check.type='checkbox';check.checked=true;check.required=obligatoire;
    label.append(elem('span','',texte),check);parent.append(label);return check;
  };
  const rubrique=(parent,titre)=>{
    const section=elem('section','lcdp-box-formulaire--lecture-compacte lcdp-paiement-refonte__section lcdp-commande-confirmation-rubrique');
    const heading=elem('h3','lcdp-box-card-consultation__titre-rubrique',titre);
    const groupe=elem('div','lcdp-box-formulaire__fields');
    section.append(heading,groupe);parent.append(section);return {section,heading,groupe};
  };
  async function monter(){
    const [workflow,bandeau,champ,choix,carrousel,produit,prix,paiement,membre,mail,information]=await Promise.all([
      lire('04-workflow-commande.html','[data-lcdp-box-workflow-commande]'),
      lire('02-bandeau-nav.html','[data-lcdp-box-bandeau-nav]'),
      lire('03-champ-formulaire.html','[data-lcdp-box-champ-formulaire]'),
      lire('02-dialogue-question-choix.html','[data-lcdp-dialogue-reference="choix"]'),
      lire('01-box-carrousel.html','[data-lcdp-box-carousel]'),
      lire('04-card-abo-souscrit.html','[data-lcdp-box-card-abo-souscrit]'),
      lire('04-card-prix.html','[data-lcdp-box-card-prix]'),
      lire('04-card-paiement.html','[data-lcdp-box-card-paiement]'),
      lire('04-card-membre.html','[data-lcdp-card-membre]'),
      lire('04-card-mail.html','[data-lcdp-box-card-mail]'),
      lire('02-dialogue-reference-information.html','[data-lcdp-dialogue-reference="information"]')
    ]);
    const initialiser=()=>{
      const w=workflow.cloneNode(true);
      w.classList.add('lcdp-box-workflow-commande--recapitulatif','lcdp-aboreza-workflow-interne','lcdp-aboreza-recapitulatif');
      w.setAttribute('role','region');w.removeAttribute('aria-modal');w.setAttribute('aria-label','Commande');
      const recap=w.querySelector('[data-lcdp-workflow-commande-content]');
      recap.classList.add('lcdp-workflow-commande-box','lcdp-workflow-commande-box--recapitulatif','lcdp-paiement-refonte','lcdp-paiement-refonte--bienfaiteur','lcdp-formulaire-unifie');
      const b=bandeau.cloneNode(true);
      b.removeAttribute('data-lcdp-box-bandeau-nav');
      b.querySelectorAll('[data-lcdp-burger-slot],.lcdp-box-bandeau-nav__burger-slot').forEach(n=>n.remove());
      const lien=b.querySelector('.lcdp-box-bandeau-nav__logo-link'),logo=lien.querySelector('img');
      logo.src=base+'/IMAG/LOGO/logo-bandeau-2.webp';logo.removeAttribute('data-site-src');
      const identiteBandeau=elem('div',lien.className);identiteBandeau.append(...lien.childNodes);lien.replaceWith(identiteBandeau);
      const libelle=b.querySelector('[data-lcdp-bandeau-nav-label]');libelle.textContent='Espace membre';libelle.removeAttribute('data-lcdp-bandeau-nav-label');
      const entete=elem('header','lcdp-paiement-refonte__contenu');
      const identification=elem('div','lcdp-paiement-refonte__identification');
      const statutZone=elem('div','lcdp-actions-centrees');statutZone.append(elem('span','lcdp-etiquette-statut-membre',statut));
      identification.append(elem('h2','lcdp-boxtext__title lcdp-boxtext__title--center','COMMANDE'),statutZone);
      const nav=carrousel.cloneNode(true);nav.classList.add('lcdp-box-carousel--progression');nav.removeAttribute('aria-roledescription');nav.setAttribute('data-lcdp-carousel-initialise','true');
      const centre=nav.querySelector('[data-lcdp-carousel-dots]');centre.replaceChildren(elem('span','lcdp-step-progress__badge lcdp-step-progress__badge--texte','Étape 1'));
      centre.setAttribute('aria-label','Progression de la commande');
      const navigation=elem('div','lcdp-box-carousel__navigation');navigation.append(elem('span'),centre,elem('span'));nav.replaceChildren(navigation);
      entete.append(identification,nav);
      const fields=elem('div','lcdp-paiement-refonte__contenu lcdp-box-formulaire--lecture lcdp-box-formulaire--lecture-compacte lcdp-box-formulaire--lecture-dense lcdp-commande-confirmations');
      fields.append(elem('p','lcdp-box-card-recaporder__message lcdp-paiement-refonte__message','Commande en cours, valable jusqu’au 5 décembre à 18 h 00.'));
      const cases=[];
      const benef=rubrique(fields,'BÉNÉFICIAIRE'),m=membre.cloneNode(true),liste=elem('ul','lcdp-box-card-membre__liste-identite');
      m.classList.add('lcdp-box-card-membre--identite');m.querySelector('[data-lcdp-card-membre-nom]').textContent=exemple.nom;m.querySelector('[data-lcdp-card-membre-prenom]').textContent=exemple.prenom;liste.append(m);
      const courriel=mail.cloneNode(true);courriel.querySelector('[data-lcdp-card-mail-valeur]').textContent=exemple.email;benef.groupe.append(liste,courriel);
      cases.push(confirmation(benef.groupe,'Je confirme l’exactitude de ces informations.'));
      const adr=rubrique(fields,'ADRESSE DE FACTURATION'),adresse=elem('div','lcdp-box-card-adresse-groupe lcdp-box-formulaire__fields');
      exemple.adresse.forEach((v,i)=>{const c=champ.cloneNode(true);c.classList.add('lcdp-box-card-adresse','lcdp-box-champ-formulaire--lecture','lcdp-box-champ-formulaire--lecture-seule-info');c.querySelector('[data-lcdp-champ-label-zone]').remove();const o=elem('output','lcdp-box-champ-formulaire__lecture',v);o.setAttribute('aria-label',['Numéro et voie','Code postal et ville','Complément'][i]);c.querySelector('[data-lcdp-champ-control]').append(o);adresse.append(c);});adr.groupe.append(adresse);
      cases.push(confirmation(adr.groupe,'Je confirme l’exactitude de ces informations.'));
      const carteProduit=(parent,nom)=>{const c=produit.cloneNode(true);c.querySelector('[data-lcdp-card-abonnement-type]').textContent=nom;c.querySelector('[data-lcdp-card-abonnement-periode]').textContent=exemple.periode;parent.append(c);};
      const cartePrix=(parent,ttc,total=false,remiseHt=0)=>{
        const c=prix.cloneNode(true),ht=Math.round(ttc*100/(100+exemple.tva));
        if(total)c.classList.add('lcdp-box-card-prix--total');
        const valeurs=[['ttc',total?'Total TTC à payer':'Montant TTC',ttc],['tva','TVA '+exemple.tva+' %',ttc-ht],['ht','Montant HT',ht]];
        for(const [cle,libelle,v] of valeurs){c.querySelector('[data-lcdp-card-prix-'+cle+'-label]').textContent=libelle;const cible=c.querySelector('[data-lcdp-card-prix-'+cle+']');if(total&&cle==='ttc')cible.replaceChildren(elem('strong','',euro(v)));else cible.textContent=euro(v);}
        if(total){const row=c.querySelector('[data-lcdp-card-prix-ht]').closest('.lcdp-box-card-prix__row').cloneNode(true);const label=row.querySelector('[data-lcdp-card-prix-ht-label]'),valeur=row.querySelector('[data-lcdp-card-prix-ht]');label.removeAttribute('data-lcdp-card-prix-ht-label');valeur.removeAttribute('data-lcdp-card-prix-ht');label.textContent='Remise HT paiement 1x';valeur.textContent=remiseHt?'− '+euro(remiseHt):euro(0);c.querySelector('.lcdp-box-card-prix__list').append(row);}
        parent.append(c);
      };
      const abo=rubrique(fields,'ABONNEMENT');carteProduit(abo.groupe,exemple.produit);cartePrix(abo.groupe,exemple.prix);cases.push(confirmation(abo.groupe,'Je confirme passer commande.'));
      const garantie=rubrique(fields,'GARANTIE D’ACCÈS À LA COMMANDE'),acces=elem('div','lcdp-paiement-refonte__acces');
      exemple.acces.forEach(([date,heure,parc])=>{const ligne=elem('div','lcdp-paiement-refonte__acces-ligne');ligne.append(elem('strong','lcdp-paiement-refonte__date',date),elem('span','lcdp-paiement-refonte__acces-heure',heure),elem('span','lcdp-paiement-refonte__acces-parc',parc));acces.append(ligne);});
      garantie.groupe.append(acces);cases.push(confirmation(garantie.groupe,'Je confirme les accès planifiés.'));
      const choixExtensions=[];
      if(exemple.extensions.length){const ext=rubrique(fields,'EXTENSION'+(exemple.extensions.length>1?'S':''));
        exemple.extensions.forEach(o=>{carteProduit(ext.groupe,o.nom);cartePrix(ext.groupe,o.prix);const check=confirmation(ext.groupe,'Conserver cette extension',false);choixExtensions.push({check,prix:o.prix});});
        cases.push(confirmation(ext.groupe,'Je confirme les extensions sélectionnées.'));
      }
      const reglement=rubrique(fields,'PAIEMENT'),zone=elem('div','lcdp-box-formulaire__fields');reglement.groupe.append(zone);
      const comptant=nbEcheances>1?confirmation(reglement.groupe,'Paiement 1x',false):null;
      const total=rubrique(fields,'TOTAL TTC');total.heading.classList.add('lcdp-commande-total-titre');
      const calculer=()=>{
        const ext=choixExtensions.reduce((s,o)=>s+(o.check.checked?o.prix:0),0),un=nbEcheances===1||comptant.checked,remise=un?exemple.remise:0,ttc=exemple.prix+ext-remise;
        const c=paiement.cloneNode(true),l=c.querySelector('[data-lcdp-card-paiement-echeances]'),modele=l.querySelector('[data-lcdp-card-paiement-echeance]');
        const montantBase=Math.floor(exemple.prix/nbEcheances);
        const lignes=un?['Paiement 1x à la commande : '+euro(ttc)]:Array.from({length:nbEcheances},(_,i)=>(i===0?'À la commande':i===1?'1er février 2027':'1er mars 2027')+' : '+euro(montantBase+(i===0?ext:0)+(i===nbEcheances-1?exemple.prix-montantBase*nbEcheances:0)));
        l.replaceChildren(...lignes.map(v=>{const n=modele.cloneNode(true);n.textContent=v;return n;}));zone.replaceChildren(c);
        total.groupe.replaceChildren();cartePrix(total.groupe,ttc,true,Math.round(remise*100/(100+exemple.tva)));
      };
      const cgv=elem('p','lcdp-box-formulaire__note lcdp-commande-confirmation-cgv');const a=elem('a','','CGV');a.href='./cgv-lcdp.html';a.target='_blank';a.rel='noopener noreferrer';cgv.append(a,' applicables');fields.append(cgv);
      const pied=elem('footer','lcdp-paiement-refonte__pied'),actions=choix.querySelector('.lcdp-dialogue-ref__actions--choix').cloneNode(true),annuler=actions.querySelector('[data-lcdp-dialogue-action="annuler"]'),commander=actions.querySelector('[data-lcdp-dialogue-action="confirmer"]');
      annuler.textContent='Annuler';commander.textContent='Commander';commander.classList.remove('lcdp-dialogue-ref__bouton--principal','lcdp-button--foret','lcdp-button-accueil-blue');commander.classList.add('lcdp-button-accueil-green');
      const informer=(titre,texte,apres)=>{const d=information.cloneNode(true);d.dataset.lcdpDialogueContext='conteneur';d.querySelector('[data-lcdp-dialogue-titre]').textContent=titre;d.querySelector('[data-lcdp-dialogue-message]').textContent=texte;const close=d.querySelector('[data-lcdp-dialogue-action="compris"]');close.textContent='Fermer';dialogues.append(d);w.inert=true;close.focus();close.addEventListener('click',()=>{d.remove();w.inert=false;apres?.();},{once:true});};
      const actualiser=()=>{commander.disabled=!cases.every(c=>c.checked);};
      cases.forEach(c=>c.addEventListener('change',actualiser));choixExtensions.forEach(o=>o.check.addEventListener('change',calculer));comptant?.addEventListener('change',calculer);
      annuler.addEventListener('click',()=>informer('Prévisualisation','Aucun panier réel n’est annulé. Le masque reprend ses valeurs initiales.',initialiser));
      commander.addEventListener('click',()=>informer('Prévisualisation','Aucune commande réelle n’est enregistrée. Ce masque sert uniquement à valider le formulaire.'));
      pied.append(actions);recap.replaceChildren(b,entete,fields,pied);calculer();actualiser();slot.replaceChildren(w);
      document.querySelector('.lcdp-site-main')?.scrollTo({top:0});
    };
    initialiser();
  }
  monter().catch(e=>{console.error(e);slot.replaceChildren(elem('p','lcdp-box-formulaire__note','Impossible de charger les objets de référence. '+e.message));});
})();
