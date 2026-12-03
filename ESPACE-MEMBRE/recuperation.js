(() => {
 "use strict";
 const root=document.querySelector('#contenu');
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
 function fieldGroup(kind,length=4){const d=document.createElement('div');d.className='cells';const fields=[];
  for(let i=0;i<4;i++){const v=document.createElement('input');v.type='password';v.required=true;v.maxLength=kind==='codr'?4:1;v.inputMode=kind==='codr'?'text':'numeric';v.autocomplete='off';v.autocapitalize='characters';v.spellcheck=false;v.enterKeyHint=i===3?'go':'next';v.setAttribute('aria-label',kind==='codr'?`Champ ${i+1}`:`Chiffre ${i+1}`);v.addEventListener('input',()=>{v.value=kind==='codr'?v.value.toUpperCase().replace(/[^A-Z]/g,'').slice(0,4):v.value.replace(/\D/g,'').slice(0,1);if(v.value.length===v.maxLength)fields[i+1]?.focus();});d.append(v);fields.push(v);}return {element:d,fields};}
 function button(label,act){const b=document.createElement('button');b.type='button';b.textContent=label;b.addEventListener('click',act);return b;}
 async function request(path,data){const r=await fetch(api+path,{...opts,method:data?'POST':'GET',headers:data?{'Content-Type':'application/json'}:undefined,body:data?JSON.stringify(data):undefined});return {ok:r.ok,status:r.status,body:await r.json().catch(()=>({}))};}
 function blocked(){render('Compte indisponible','Ce compte nécessite une intervention de l’administrateur du club.');}
 function waiting(){render('Compte en cours de récupération','L’accès à ce compte est momentanément réservé à la personne ayant lancé sa récupération.');}
 const connexion='https://lacleduparc.fr/ESPACE-PUBLIC/connexion-membre.html';
 function attenteSuite(){render('Récupération du compte','Compte récupéré.');}
 function picto(type){
  const n='http://www.w3.org/2000/svg',svg=document.createElementNS(n,'svg');
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('width','24');svg.setAttribute('height','24');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.6');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');svg.setAttribute('aria-hidden','true');
  const path=d=>{const p=document.createElementNS(n,'path');p.setAttribute('d',d);svg.append(p);};
  if(type==='eye'){path('M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12Z');const c=document.createElementNS(n,'circle');c.setAttribute('cx','12');c.setAttribute('cy','12');c.setAttribute('r','2.5');svg.append(c);}
  else if(type==='hide'){path('M3 3l18 18M10.7 6.1A12 12 0 0 1 12 6c6.4 0 10 6 10 6a17 17 0 0 1-3.1 3.4M6.3 7.3C3.5 9.1 2 12 2 12s3.6 6 10 6a11 11 0 0 0 3-.4');}
  else path('M5 12l4 4L19 6');
  return svg;
 }
 function showCODR(){
  root.replaceChildren();
  const h=document.createElement('h1');h.textContent='Récupération du compte';
  const form=document.createElement('form'),words=fieldGroup('codr'),status=document.createElement('p'),note=document.createElement('p'),submit=document.createElement('button');
  form.className='recovery-form';status.className='recovery-status';status.setAttribute('role','status');
  note.className='recovery-note';note.textContent='Attention : une tentative toutes les trente minutes.';
  submit.type='submit';submit.className='recovery-icon recovery-confirm';submit.setAttribute('aria-label','Valider');submit.title='Valider';submit.hidden=true;submit.append(picto('check'));
  let visible=false,locked=false;
  const eye=button('',()=>{visible=!visible;words.fields.forEach(v=>v.type=visible?'text':'password');eye.replaceChildren(picto(visible?'hide':'eye'));eye.setAttribute('aria-pressed',String(visible));eye.setAttribute('aria-label',visible?'Masquer':'Afficher');});
  eye.className='recovery-icon';eye.setAttribute('aria-label','Afficher');eye.setAttribute('aria-pressed','false');eye.append(picto('eye'));
  const actualiser=()=>{submit.hidden=locked||words.fields.some(v=>! /^[A-Z]{4}$/.test(v.value));};
  words.fields.forEach(v=>v.addEventListener('input',actualiser));
  const actions=document.createElement('div');actions.className='recovery-icons';actions.append(eye,submit);
  const cancel=button('Annuler',async()=>{cancel.disabled=true;const c=new AbortController();const timeout=setTimeout(()=>c.abort(),1500);try{await fetch(api+'/cancel',{...opts,method:'POST',headers:{'Content-Type':'application/json'},body:'{}',signal:c.signal});}catch{}finally{clearTimeout(timeout);location.replace(connexion);}});
  cancel.className='recovery-cancel';
  form.append(words.element,actions,note,status,cancel);root.append(h,form);
  form.addEventListener('submit',async e=>{
   e.preventDefault();if(locked||words.fields.some(v=>! /^[A-Z]{4}$/.test(v.value)))return;
   locked=true;submit.disabled=true;cancel.disabled=true;eye.disabled=true;
   const mots=words.fields.map(v=>v.value);words.fields.forEach(v=>{v.disabled=true;v.value='';});actualiser();
   try{
    const r=await request('/start',{mots});
    if(r.ok&&r.body.success&&r.body.mode==='ma_cle'){attenteSuite();return;}
    if(r.body.reason==='gate_expired'){location.replace(connexion);return;}
    status.textContent=r.status===429?'Tentative momentanément indisponible.':'Tentative refusée.';
   }catch{status.textContent='Validation non confirmée.';}
   finally{mots.fill('');cancel.disabled=false;}
  });
  // Aucun focus automatique : évite l'ouverture immédiate du clavier et la saisie accidentelle.
 }
 function showCODA(){render('Définir un nouveau CODA','Vous disposez de 48 heures pour terminer la récupération sur ce navigateur.');const form=document.createElement('form'),a=fieldGroup('coda'),b=fieldGroup('coda'),title1=document.createElement('p'),title2=document.createElement('p'),status=document.createElement('p'),submit=document.createElement('button');title1.textContent='Nouveau CODA';title2.textContent='Confirmez le CODA';submit.type='submit';submit.textContent='Enregistrer mon CODA';const toggle=document.createElement('label'),ck=document.createElement('input');ck.type='checkbox';ck.addEventListener('change',()=>[...a.fields,...b.fields].forEach(v=>v.type=ck.checked?'text':'password'));toggle.append(ck,' Afficher les chiffres');form.append(title1,a.element,title2,b.element,toggle,status,submit);root.append(form);
  form.addEventListener('submit',async e=>{e.preventDefault();const coda=a.fields.map(v=>v.value).join('');if(!/^\d{4}$/.test(coda)||coda!==b.fields.map(v=>v.value).join('')){status.textContent='Les deux CODA doivent être identiques.';return;}submit.disabled=true;try{const r=await request('/finish',{coda});if(r.ok&&r.body.success){render('Compte récupéré','Votre nouveau CODA est enregistré. Vous pouvez vous reconnecter.');root.append(button('Me connecter',()=>location.assign('https://lacleduparc.fr/ESPACE-PUBLIC/connexion-membre.html')));return;}if(r.body.reason==='account_blocked')return blocked();status.textContent=r.body.reason==='invalid_coda'?'Ce CODA ne respecte pas les règles de sécurité.':'Impossible de confirmer ce CODA.';}catch{status.textContent='Service momentanément indisponible.';}finally{submit.disabled=false;}});a.fields[0].focus();}
 async function init(){
  try{
   const r=await request('/status');
   if(!r.ok||r.body.success!==true)throw Error('status unavailable');
   if(r.body.owner&&r.body.state==='en_cours'){return r.body.mode==='ma_cle'?attenteSuite():showCODA();}
   if(r.body.state==='gate'&&r.body.mode==='ma_cle')return showCODR();
   if(r.body.state==='bloque')return blocked();
   if(r.body.state==='en_cours')return waiting();
   location.replace(connexion);
  }catch{render('Récupération du compte','Vérification momentanément indisponible.');root.append(button('Annuler',()=>location.replace(connexion)));}
 }
 init();
})();
