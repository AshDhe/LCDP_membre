(() => {
  "use strict";
  // Capturer puis effacer le secret avant le chargement de la configuration ou d'autres scripts.
  window.LCDP_PAGE_MEMBRE_SANS_SESSION=true;
  const jeton=new URLSearchParams(location.hash.slice(1)).get("token")||"";
  if(location.hash)history.replaceState(null,"",location.pathname+location.search);
  const el=id=>document.getElementById("lcdp-signature-"+id);
  const statut=(message,erreur=false)=>{el("statut").textContent=message;el("statut").setAttribute("role",erreur?"alert":"status");};
  const date=v=>new Intl.DateTimeFormat("fr-FR",{dateStyle:"long",timeStyle:"short",timeZone:"Europe/Paris"}).format(new Date(v));
  let pdfUrl=null,chargement=false;
  function demanderConnexion(e){nettoyerPDF();el("document").hidden=true;el("connexion").hidden=false;statut(e.message,true);}
  async function reprendre(){if(chargement)return;chargement=true;el("continuer").disabled=true;try{await init();el("connexion").hidden=true;}catch(e){if(e.auth)demanderConnexion(e);else{nettoyerPDF();el("document").hidden=true;statut(e.message||"Signature indisponible.",true);}}finally{chargement=false;el("continuer").disabled=false;}}
  function nettoyerPDF(){if(pdfUrl){URL.revokeObjectURL(pdfUrl);pdfUrl=null;}}
  async function appel(action,body){
    const c=window.SITE_CONFIG||{};
    const api=String(c.workerConnexionParcUrl||c.WORKER_CONNEXION_PARC_URL||"").replace(/\/+$/,"");
    if(!api)throw Error("Service de signature indisponible.");
    const r=await fetch(api+"/signature/"+action,{method:"POST",credentials:"include",cache:"no-store",referrerPolicy:"no-referrer",headers:{Accept:"application/json","Content-Type":"application/json"},body:JSON.stringify(body),signal:AbortSignal.timeout(20000)});
    const d=await r.json().catch(()=>null);
    if(!r.ok||d?.success!==true){const e=Error(d?.message||"Service de signature indisponible.");e.auth=r.status===401||r.status===403&&d?.reason==="compte_incorrect";throw e;}
    return d;
  }
  async function chargerAccordeon(){
    const c=window.SITE_CONFIG;
    await new Promise((ok,ko)=>{const s=document.createElement("script");s.src=c.publicUrl("/ESPACE-PUBLIC/faq-accordeon.js");s.onload=ok;s.onerror=()=>ko(Error("Accordéon indisponible."));document.head.append(s);});
    if(typeof window.LCDP_FAQ?.afficher!=="function")throw Error("Accordéon indisponible.");
  }
  function nature(d){
    const code=d.document_code||"convention-parc-cg";
    if(!["convention-parc-cg","convention-parc-cp"].includes(code))throw Error("Type de convention invalide.");
    return code==="convention-parc-cp"?{texte:"conditions particulières",court:"CP"}:{texte:"conditions générales",court:"CG"};
  }
  function signe(d){
    const n=nature(d);
    nettoyerPDF();el("document").hidden=true;
    statut("Votre acceptation des "+n.texte+" est enregistrée le "+date(d.signe_le)+". Le PDF reçu par e-mail constitue votre exemplaire du document.");
  }
  async function init(){
    if(!/^[0-9a-f]{64}$/.test(jeton)){statut("Lien de signature invalide. Ouvrez le lien personnel reçu par e-mail.",true);return;}
    const d=await appel("lire",{token:jeton});
    if(d.statut==="signee"){signe(d);return;}
    const n=nature(d);
    el("titre").textContent="Signature — "+n.texte;
    el("consentement").textContent="J’accepte les "+n.texte+" ci-dessous dont j’ai reçu un exemplaire PDF par mail.";
    if(d.statut!=="envoyee"||!Array.isArray(d.blocs)||!d.blocs.length||typeof d.pdf_base64!=="string"||!d.pdf_base64.length)throw Error("Document indisponible.");
    const bytes=Uint8Array.from(atob(d.pdf_base64),c=>c.charCodeAt(0));
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),x=>x.toString(16).padStart(2,"0")).join("");
    if(hash!==d.empreinte_pdf||new TextDecoder().decode(bytes.slice(0,5))!=="%PDF-")throw Error("Intégrité du PDF non confirmée. Signature indisponible.");
    if(typeof window.LCDP_FAQ?.afficher!=="function")await chargerAccordeon();
    nettoyerPDF();
    pdfUrl=URL.createObjectURL(new Blob([bytes],{type:"application/pdf"}));
    el("pdf").href=pdfUrl;el("pdf").download="Convention-"+n.court+"-"+d.idversion+".pdf";
    el("reference").textContent=d.nom_version+" — "+d.idversion+(d.parc?" — "+d.parc:"");
    window.LCDP_FAQ.afficher(el("blocs"),d.blocs);
    const bouton=el("accepter");
    bouton.onclick=async()=>{
      if(bouton.disabled)return;bouton.disabled=true;statut("Enregistrement de votre signature…");
      try {const resultat=await appel("signer",{token:jeton,idversion:d.idversion,empreinte_pdf:hash,confirmation:true});if(resultat.statut!=="signee")throw Error("Signature non confirmée.");signe(resultat);}
      catch(e){if(e.auth)demanderConnexion(e);else{statut(e.message||"Signature non confirmée. Vous pouvez réessayer.",true);bouton.disabled=false;}}
    };
    el("document").hidden=false;bouton.disabled=false;statut("Invitation valable jusqu’au "+date(d.expire_le)+".");
  }
  window.addEventListener("pagehide",e=>{if(!e.persisted)nettoyerPDF();});
  document.addEventListener("DOMContentLoaded",()=>{el("continuer").addEventListener("click",reprendre);window.addEventListener("focus",()=>{if(!el("connexion").hidden)reprendre();});reprendre();},{once:true});
})();