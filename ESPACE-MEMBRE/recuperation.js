(() => {
 "use strict";
 const root=document.querySelector('#lcdp-compte-bloque');
 const api='https://recuperation-compte-api.lacleduparc.fr';
 const opts={credentials:'include',cache:'no-store'};
 // L'identité du navigateur existante est conservée. En son absence (notamment PC),
 // elle est créée ici avant toute tentative de récupération CODR.
 function assurerIdentiteNavigateur(){
  const nom='lcdp_navigateur_proprietaire';
  const lire=()=>document.cookie.split(';').map(s=>s.trim()).find(s=>s.startsWith(nom+'='))?.slice(nom.length+1)||'';
  if(/^[a-f0-9]{64}$/.test(lire())) return true;
  const valeur=[...crypto.getRandomValues(new Uint8Array(32))].map(v=>v.toString(16).padStart(2,'0')).join('');
  const domaine=/(^|\.)lacleduparc\.fr$/i.test(location.hostname)?'; Domain=.lacleduparc.fr':'';
  const secure=location.protocol==='https:'?'; Secure':'';
  document.cookie=nom+'='+valeur+'; Path=/; Max-Age=34560000; SameSite=Lax'+domaine+secure;
  return lire()===valeur;
 }

 function render(title,message){root.replaceChildren();const h=document.createElement('h1');h.textContent=title;const p=document.createElement('p');p.textContent=message;root.append(h,p);}
 function fieldGroup(kind,length=4){const d=document.createElement('div');d.className='lcdp-box-champ-formulaire__code-cases';const fields=[];
  for(let i=0;i<4;i++){const v=document.createElement('input');v.type='password';v.required=true;v.maxLength=kind==='codr'?4:1;v.inputMode=kind==='codr'?'text':'numeric';v.autocomplete='new-password';v.dataset.codeValue='';v.autocapitalize='characters';v.spellcheck=false;v.enterKeyHint=i===3?'go':'next';v.setAttribute('aria-label',kind==='codr'?`Champ ${i+1}`:`Chiffre ${i+1}`);v.addEventListener('input',()=>{v.value=kind==='codr'?v.value.toUpperCase().replace(/[^A-Z]/g,'').slice(0,4):v.value.replace(/\D/g,'').slice(0,1);if(v.value.length===v.maxLength)fields[i+1]?.focus();});d.append(v);fields.push(v);}return {element:d,fields};}
 function button(label,act){const b=document.createElement('button');b.className='lcdp-button lcdp-button-primary';b.type='button';b.textContent=label;b.addEventListener('click',act);return b;}
 async function request(path,data){const r=await fetch(api+path,{...opts,method:data?'POST':'GET',headers:data?{'Content-Type':'application/json'}:undefined,body:data?JSON.stringify(data):undefined});return {ok:r.ok,status:r.status,body:await r.json().catch(()=>({}))};}
 function blocked(){render('Compte indisponible','Ce compte nécessite une intervention de l’administrateur du club.');}
 function waiting(){render('Compte en cours de récupération','L’accès à ce compte est momentanément réservé à la personne ayant lancé sa récupération.');}
 const connexion='https://lacleduparc.fr/ESPACE-PUBLIC/connexion-membre.html';
 function attenteSuite(){
  root.replaceChildren();
  const header=document.createElement('header');header.className='lcdp-box-formulaire__header';
  const h=document.createElement('h1');h.textContent='Récupération de votre compte';header.append(h);
  const form=document.createElement('form');form.className='lcdp-box-formulaire__fields';
  const champ=document.createElement('div');champ.className='lcdp-box-champ-formulaire';
  const label=document.createElement('p');label.textContent='Nouvelle adresse e-mail';
  const email=document.createElement('input');email.type='email';email.id='lcdp-recovery-email';email.autocomplete='email';email.maxLength=254;email.required=true;email.setAttribute('aria-label','Nouvelle adresse e-mail');email.className='lcdp-box-champ-formulaire__control';champ.append(label,email);
  const confirmation=document.createElement('p');confirmation.className='lcdp-box-champ-formulaire__checkbox-line';
  const ck=document.createElement('input');ck.type='checkbox';ck.id='lcdp-recovery-email-unique';ck.required=true;
  const texte=document.createElement('label');texte.htmlFor=ck.id;texte.textContent='Je confirme être l’unique utilisateur de cette adresse e-mail.';confirmation.append(ck,texte);
  const note=document.createElement('p');note.textContent='Un lien de sécurisation est envoyé à votre nouvelle adresse e-mail.';
  const statut=document.createElement('p');statut.setAttribute('role','status');statut.hidden=true;
  const actions=document.createElement('div');actions.className='lcdp-box-formulaire__actions';
  const submit=document.createElement('button');submit.type='submit';submit.className='lcdp-button lcdp-button-primary';submit.textContent='Valider';
  actions.append(submit);form.append(header,champ,confirmation,note,statut,actions);root.append(form);
  let enCours=false;
  form.addEventListener('submit',async e=>{
   e.preventDefault();if(enCours||!form.reportValidity())return;
   enCours=true;submit.disabled=true;email.disabled=true;ck.disabled=true;statut.hidden=true;
   let succes=false;
   try{
    const r=await fetch('https://maj-email-membre-api.lacleduparc.fr/recovery',{...opts,method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({emailmembre:email.value.trim(),unikuser:ck.checked}),signal:AbortSignal.timeout(20000)});
    const d=await r.json().catch(()=>null);
    if(!r.ok||d?.ok!==true)throw Error(d?.message||'Envoi non confirmé.');
    succes=true;email.value='';render('Récupération de votre compte',d.message);
   }catch(error){statut.textContent=error.message||'Envoi non confirmé.';statut.hidden=false;}
   finally{enCours=false;if(!succes){submit.disabled=false;email.disabled=false;ck.disabled=false;}}
  });
 }
 async function informationIncorrecte(message){
  let dialogue=null;
  try{
   const r=await fetch('https://lacleduparc.fr/OBJET/HTMLBASE/02-dialogue-reference-information.html',{credentials:'omit',cache:'no-store'});
   if(!r.ok)throw Error('Dialogue indisponible');
   const template=document.createElement('template');template.innerHTML=(await r.text()).trim();
   dialogue=template.content.querySelector('[data-lcdp-dialogue-reference="information"]');
   const titre=dialogue?.querySelector('[data-lcdp-dialogue-titre]');
   const texte=dialogue?.querySelector('[data-lcdp-dialogue-message]');
   const ok=dialogue?.querySelector('[data-lcdp-dialogue-action="compris"]');
   if(!dialogue||!titre||!texte||!ok)throw Error('Dialogue incomplet');
   titre.textContent='Information';
   // La règle sombre du conteneur force les paragraphes en blanc. Le composant
   // dialogue garde sa propre couleur grâce à un div de même classe.
   const messageNode=document.createElement('div');
   messageNode.className=texte.className;messageNode.id=texte.id;
   messageNode.textContent=message;texte.replaceWith(messageNode);
   ok.textContent='OK';root.append(dialogue);
   await new Promise(resolve=>{ok.addEventListener('click',()=>{dialogue.remove();resolve();},{once:true});ok.focus();});
  }catch{dialogue?.remove();window.alert(message);}
 }
 function showCODR(initial={}){

  root.replaceChildren();
  const header=document.createElement('header');header.className='lcdp-box-formulaire__header';
  const h=document.createElement('h1');h.textContent='Récupération de votre compte';header.append(h);
  const form=document.createElement('form'),words=fieldGroup('codr'),status=document.createElement('p'),note=document.createElement('p'),submit=document.createElement('button');
  form.className='lcdp-box-formulaire__fields';form.autocomplete='off';
  const verification=initial.mode==='verification';
  const groupeEmail=document.createElement('div');groupeEmail.className='lcdp-box-champ-formulaire';
  const labelEmail=document.createElement('p');labelEmail.textContent='Adresse e-mail historique du compte';
  const emailHistorique=document.createElement('input');emailHistorique.type='email';emailHistorique.required=true;emailHistorique.maxLength=254;emailHistorique.autocomplete='off';emailHistorique.setAttribute('aria-label',labelEmail.textContent);emailHistorique.className='lcdp-box-champ-formulaire__control';groupeEmail.append(labelEmail,emailHistorique);
  groupeEmail.hidden=!verification;emailHistorique.disabled=!verification;
  status.className='lcdp-box-formulaire__note';status.setAttribute('role','status');status.hidden=true;
  note.className='lcdp-box-formulaire__note';note.textContent='Attention : une tentative toutes les trente minutes.';
  submit.type='submit';submit.className='lcdp-button lcdp-button-primary';submit.textContent='Valider';submit.disabled=true;
  const toggle=document.createElement('p');toggle.className='lcdp-box-champ-formulaire__checkbox-line';
  const ck=document.createElement('input');ck.type='checkbox';ck.id='afficher-code';
  const label=document.createElement('label');label.htmlFor=ck.id;label.textContent='Afficher';
  ck.addEventListener('change',()=>words.fields.forEach(v=>v.type=ck.checked?'text':'password'));toggle.append(ck,label);
  let locked=false, timer=null, synchronisation=false, deadline=null, annulé=false;
  const compteur=document.createElement('div');compteur.className='lcdp-compte-a-rebours';compteur.hidden=true;
  const mention=document.createElement('p');mention.className='lcdp-compte-a-rebours__mention';mention.textContent='Prochaine tentative dans';
  const temps=document.createElement('output');temps.className='lcdp-compte-a-rebours__temps';temps.setAttribute('role','timer');temps.setAttribute('aria-live','off');compteur.append(mention,temps);
  const actualiser=()=>{submit.disabled=locked||(verification&&!emailHistorique.validity.valid)||words.fields.some(v=>! /^[A-Z]{4}$/.test(v.value));};
  emailHistorique.addEventListener('input',actualiser);
  function verrouiller(actif){locked=actif;words.fields.forEach(v=>v.disabled=actif);ck.disabled=actif;emailHistorique.disabled=!verification||actif;actualiser();}
  function arrêterCompteur(){clearTimeout(timer);timer=null;deadline=null;}
  function lancerCompteur(d){
   arrêterCompteur();
   if(d.retryAt==null){compteur.hidden=true;verrouiller(false);return true;}
   const attente=Date.parse(d.retryAt)-Date.parse(d.serverNow);
   if(!Number.isFinite(attente))return false;
   if(attente<=0){compteur.hidden=true;verrouiller(false);return true;}
   deadline=performance.now()+attente;verrouiller(true);compteur.hidden=false;status.hidden=true;
   const tick=()=>{
    if(annulé||!root.contains(compteur))return;
    const reste=Math.max(0,Math.ceil((deadline-performance.now())/1000));
    temps.textContent=String(Math.floor(reste/60)).padStart(2,'0')+':'+String(reste%60).padStart(2,'0');
    if(reste>0)timer=setTimeout(tick,250);
    else void synchroniser();
   };tick();return true;
  }
  async function synchroniser(){
   if(annulé||synchronisation||!root.contains(compteur))return;
   synchronisation=true;verrouiller(true);
   try{
    const r=await request('/status');
    if(r.body.reason==='gate_expired'){location.replace(connexion);return;}
    if(r.body.reason==='recovery_or_blocked'){waiting();return;}
    if(!r.ok||r.body.state!=='gate'||!Object.hasOwn(r.body,'retryAt')||!lancerCompteur(r.body))throw Error('État non confirmé');
    status.hidden=true;
   }catch{status.textContent='Vérification momentanément indisponible.';status.hidden=false;timer=setTimeout(synchroniser,5000);}
   finally{synchronisation=false;}
  }
  words.fields.forEach(v=>v.addEventListener('input',actualiser));
  const actions=document.createElement('div');actions.className='lcdp-box-formulaire__actions';
  const cancel=button('Annuler',async()=>{annulé=true;arrêterCompteur();cancel.disabled=true;const c=new AbortController();const timeout=setTimeout(()=>c.abort(),1500);try{await fetch(api+'/cancel',{...opts,method:'POST',headers:{'Content-Type':'application/json'},body:'{}',signal:c.signal});}catch{}finally{clearTimeout(timeout);location.replace(connexion);}});
  cancel.className='lcdp-button lcdp-button-secondary';
  actions.append(submit,cancel);form.append(header);if(verification)form.append(groupeEmail);form.append(words.element,toggle,note,compteur,status,actions);root.append(form);
  form.addEventListener('submit',async e=>{
   e.preventDefault();if(locked||(verification&&!emailHistorique.validity.valid)||words.fields.some(v=>! /^[A-Z]{4}$/.test(v.value)))return;
   verrouiller(true);cancel.disabled=true;
   const mots=words.fields.map(v=>v.value);words.fields.forEach(v=>{v.disabled=true;v.value='';});actualiser();
   try{
    const r=await request('/start',{mots,...(verification?{email:emailHistorique.value.trim()}: {})});
    if(r.ok&&r.body.success&&r.body.mode==='ma_cle'){attenteSuite();return;}
    if(r.body.reason==='gate_expired'){location.replace(connexion);return;}
    if(r.body.reason==='recovery_or_blocked'){waiting();return;}
    if(r.status===403&&r.body.reason==='refused'){
     // Ne jamais annoncer une échéance locale : l'horloge de référence est Supabase.
     const box=informationIncorrecte('Votre saisie est incorrecte.');
     if(r.body.retryAt&&r.body.serverNow)lancerCompteur(r.body);
     else void synchroniser();
     await box;
    }else if(r.status===429&&r.body.retryAt&&r.body.serverNow){
     lancerCompteur(r.body);
    }else{
     status.textContent='Tentative momentanément indisponible.';status.hidden=false;
     timer=setTimeout(synchroniser,5000);
    }
   }catch{status.textContent='Validation non confirmée.';status.hidden=false;timer=setTimeout(synchroniser,5000);}
   finally{mots.fill('');cancel.disabled=false;}
  });
  if(Object.hasOwn(initial,'retryAt')&&!lancerCompteur(initial))void synchroniser();
  document.addEventListener('visibilitychange',()=>{if(!annulé&&document.visibilityState==='visible'&&root.contains(compteur)&&locked&&!cancel.disabled)void synchroniser();});
 }
 function showCODA(){render('Définir un nouveau CODA','Vous disposez de 48 heures pour terminer la récupération sur ce navigateur.');const form=document.createElement('form'),a=fieldGroup('coda'),b=fieldGroup('coda'),title1=document.createElement('p'),title2=document.createElement('p'),status=document.createElement('p'),submit=document.createElement('button');title1.textContent='Nouveau CODA';title2.textContent='Confirmez le CODA';submit.type='submit';submit.textContent='Enregistrer mon CODA';const toggle=document.createElement('label'),ck=document.createElement('input');ck.type='checkbox';ck.addEventListener('change',()=>[...a.fields,...b.fields].forEach(v=>v.type=ck.checked?'text':'password'));toggle.append(ck,' Afficher les chiffres');form.append(title1,a.element,title2,b.element,toggle,status,submit);root.append(form);
  form.addEventListener('submit',async e=>{e.preventDefault();const coda=a.fields.map(v=>v.value).join('');if(!/^\d{4}$/.test(coda)||coda!==b.fields.map(v=>v.value).join('')){status.textContent='Les deux CODA doivent être identiques.';return;}submit.disabled=true;try{const r=await request('/finish',{coda});if(r.ok&&r.body.success){render('Compte récupéré','Votre nouveau CODA est enregistré. Vous pouvez vous reconnecter.');root.append(button('Me connecter',()=>location.assign('https://lacleduparc.fr/ESPACE-PUBLIC/connexion-membre.html')));return;}if(r.body.reason==='account_blocked')return blocked();status.textContent=r.body.reason==='invalid_coda'?'Ce CODA ne respecte pas les règles de sécurité.':'Impossible de confirmer ce CODA.';}catch{status.textContent='Service momentanément indisponible.';}finally{submit.disabled=false;}});a.fields[0].focus();}
 async function init(){
  try{
   if(!assurerIdentiteNavigateur())throw Error('Identité du navigateur indisponible');
   const verification=new URLSearchParams(location.hash.slice(1)).get('verification');
   if(verification!==null){
    if(!/^[a-f0-9]{64}$/.test(verification)){render('Récupération de votre compte','Lien invalide ou expiré.');root.append(button('Annuler',()=>location.replace(connexion)));return;}
    const r=await request('/verification-open',{token:verification});
    if(!r.ok||r.body.success!==true){render('Récupération de votre compte','Lien invalide ou expiré.');root.append(button('Annuler',()=>location.replace(connexion)));return;}
    history.replaceState(null,'',location.pathname+location.search);
    return showCODR(r.body);
   }
   const r=await request('/status');
   if(r.body.reason==='gate_expired'){location.replace(connexion);return;}
   if(r.body.reason==='recovery_or_blocked'){waiting();return;}
   if(!r.ok||r.body.success!==true)throw Error('status unavailable');
   if(r.body.owner&&r.body.state==='en_cours'){return r.body.mode==='ma_cle'?attenteSuite():showCODA();}
   if(r.body.state==='gate'&&['ma_cle','verification'].includes(r.body.mode))return showCODR(r.body);
   if(r.body.state==='bloque')return blocked();
   if(r.body.state==='en_cours')return waiting();
   location.replace(connexion);
  }catch{render('Récupération de votre compte','Vérification momentanément indisponible.');root.append(button('Annuler',()=>location.replace(connexion)));}
 }
 init();
})();
