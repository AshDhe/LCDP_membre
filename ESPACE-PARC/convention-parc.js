(() => {
  "use strict";
  const nav=window.LCDP_navigationParc,cfg=window.SITE_CONFIG||{};
  const el=id=>document.getElementById("lcdp-convention-"+id);
  const elem=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
  const date=v=>new Intl.DateTimeFormat("fr-FR",{dateStyle:"short",timeStyle:"short",timeZone:"Europe/Paris"}).format(new Date(v));
  const pdfUrls=new Map(),sequences={cg:0,cp:0};
  function nettoyerPDF(cle){for(const [k,url] of pdfUrls){if(cle&&k!==cle)continue;URL.revokeObjectURL(url);pdfUrls.delete(k);}}
  async function appel(path){
    const r=await fetch(nav.endpoint+path,{credentials:"include",cache:"no-store",headers:{Accept:"application/json"},signal:AbortSignal.timeout(15000)});
    if(r.status===401){nav.rediriger();throw Error("Session Parc nécessaire.");}
    const d=await r.json().catch(()=>null);if(!r.ok||d?.success!==true)throw Error(d?.message||"Convention indisponible.");return d;
  }
  async function script(url){await new Promise((ok,ko)=>{const n=document.createElement("script");n.src=url;n.onload=ok;n.onerror=()=>ko(Error("Composant commun indisponible."));document.head.append(n);});}
  async function initialiser(){
    const session=await appel("/session");
    if(!Array.isArray(session.parcs))throw Error("Périmètre Parc indisponible.");
    const parc=nav.parcCourant(session);
    nav.initialiserRetourAccueil(el("retour"),parc);
    if(!parc || !nav.peutAccederRubrique(session,"convention")){
      await Promise.all([nav.bandeau(session),nav.footer()]);
      throw Error(!parc?"Parc non défini ou non accessible.":"Cette rubrique est réservée au compte maître.");
    }
    const resultats=await Promise.all([nav.bandeau(session),nav.footer(),appel("/convention/signatures"),nav.fragment(nav.objet("/HTMLBASE/05-wraper-onglets.html")),script(nav.objet("/JSBASE/05-wraper-onglets.js")),script(nav.publicUrl("/ESPACE-PUBLIC/faq-accordeon.js"))]);
    const d=resultats[2];if(!Array.isArray(d.historique))throw Error("Historique inexploitable.");
    d.historique=d.historique.filter(h=>h.idparc===parc.idparc);
    const slot=el("onglets");slot.replaceChildren(resultats[3]);
    const tabs=window.LCDP_WRAPER_ONGLETS.initialiser({racine:slot.querySelector("[data-lcdp-wraper-onglets]"),idPrefix:"lcdp-convention",ariaLabel:"Convention du parc",onglets:[{key:"cp",label:"Conditions particulières"},{key:"annexes",label:"Annexes"},{key:"cg",label:"Conditions générales"}],actif:"cp"});
    const parcs=[parc];
    const select=el("parc");const noms=new Map(parcs.map(p=>[p.idparc,p.nom]));
    for(const h of d.historique)if(h.idparc&&!noms.has(h.idparc))noms.set(h.idparc,h.nom_parc||"Parc historique");
    if(!noms.size||d.historique.some(h=>!h.idparc))noms.set("","Parc non défini");
    for(const [id,nom] of noms){const o=elem("option",nom);o.value=id;select.append(o);}
    const demande=new URLSearchParams(location.search).get("idparc");
    if(demande&&noms.has(demande))select.value=demande;
    el("parc-select").hidden=noms.size<=1;
    async function afficherConvention(cle){
      const ticket=++sequences[cle],zone=tabs.zones[cle];nettoyerPDF(cle);zone.replaceChildren();
      const code="convention-parc-"+cle,nom=cle==="cp"?"conditions particulières":"conditions générales";
      const versions=d.historique.filter(h=>(h.idparc||"")===select.value&&(h.document_code||"convention-parc-cg")===code);
      if(!versions.length){zone.append(elem("p","Aucune version des "+nom+" signée pour ce parc."));return;}
      const versionsSelect=elem("select");versionsSelect.setAttribute("aria-label","Versions signées des "+nom);
      for(const h of versions){const o=elem("option",h.nom_version+" — signé le "+date(h.signe_le));o.value=h.id;versionsSelect.append(o);}
      const detail=elem("div"),status=elem("p");status.setAttribute("role","status");zone.append(versionsSelect,status,detail);
      async function charger(){
        const n=++sequences[cle];nettoyerPDF(cle);detail.replaceChildren();status.textContent="Chargement de la version signée…";
        try{const res=await appel("/convention/signatures?id="+encodeURIComponent(versionsSelect.value));if(n!==sequences[cle])return;const v=res.document;if(!v||!Array.isArray(v.blocs)||(v.document_code||"convention-parc-cg")!==code||v.id!==versionsSelect.value)throw Error("Version indisponible.");
          const bytes=Uint8Array.from(atob(v.pdf_base64),c=>c.charCodeAt(0));const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),x=>x.toString(16).padStart(2,"0")).join("");
          if(n!==sequences[cle])return;if(hash!==v.empreinte_pdf||new TextDecoder().decode(bytes.slice(0,5))!=="%PDF-")throw Error("Intégrité du PDF non confirmée.");
          const pdfUrl=URL.createObjectURL(new Blob([bytes],{type:"application/pdf"}));pdfUrls.set(cle,pdfUrl);const lien=elem("a","Télécharger le PDF accepté");lien.className="lcdp-link-secondary";lien.href=pdfUrl;lien.download="Convention-"+cle.toUpperCase()+"-"+v.idversion+".pdf";
          const accord=elem("div");detail.append(elem("p","Acceptation enregistrée le "+date(v.signe_le)),lien,accord);window.LCDP_FAQ.afficher(accord,v.blocs);status.textContent="";
        }catch(e){if(n===sequences[cle])status.textContent=e.message||"Version indisponible.";}
      }
      versionsSelect.addEventListener("change",charger);if(ticket===sequences[cle])await charger();
    }
    function afficherConventions(){return Promise.all([afficherConvention("cp"),afficherConvention("cg")]);}
    tabs.zones.annexes.replaceChildren(elem("p","Aucune annexe disponible dans ce dispositif."));
    select.addEventListener("change",afficherConventions);await afficherConventions();el("statut").hidden=true;
  }
  window.addEventListener("pageshow",e=>{if(e.persisted)location.reload();});
  window.addEventListener("pagehide",e=>{if(!e.persisted)nettoyerPDF();});
  initialiser().catch(e=>{el("statut").textContent=e.message||"Convention indisponible.";}).finally(()=>window.LCDP_terminerAttentePageMembre?.());
})();