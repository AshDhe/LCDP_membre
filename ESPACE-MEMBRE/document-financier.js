(() => {
  "use strict";
  // L'archive HTML est l'unique document : affichage et PDF via le même moteur d'impression.
  const cfg = window.SITE_CONFIG || {};
  function endpoint() {
    const base=cfg.workerFactuPaiementUrl || cfg.WORKER_FACTUPAIEMENT_URL ||
      (typeof cfg.apiUrl==="function" ? cfg.apiUrl("factupaiement-api") : "");
    return String(base||"").replace(/\/+$/,"");
  }
  async function ouvrir(racine, type, id) {
    if (!racine || !id || !["facture","avoir"].includes(type)) throw Error("Référence du document absente.");
    const base=endpoint();
    if (!base) throw Error("Service facturation indisponible.");
    const url=base+(type==="avoir"?"/avoir-document?idavoir=":"/facture-document?orderid=")+encodeURIComponent(id);
    const r=await fetch(url,{credentials:"include",cache:"no-store",headers:{Accept:"text/html"}});
    if(r.status===401) throw Error("Reconnectez-vous à votre compte membre.");
    if(!r.ok||!/^text\/html\b/i.test(r.headers.get("Content-Type")||"")) throw Error("Document archivé indisponible.");
    const html=await r.text();
    // L'archive est isolée : aucun script, formulaire ou ressource distante.
    const doc=new DOMParser().parseFromString(html,"text/html");
    if(!doc.querySelector("h1"))throw Error("Archive HTML incomplète.");
    doc.querySelectorAll("script,iframe,object,embed,base,link,meta[http-equiv],form").forEach(n=>n.remove());
    const csp=doc.createElement("meta");
    csp.httpEquiv="Content-Security-Policy";
    csp.content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'";
    doc.head.prepend(csp);
    const actions=document.createElement("div");
    actions.className="lcdp-box-facture-a4__actions lcdp-no-print";
    const imprimer=document.createElement("button");
    imprimer.type="button";imprimer.className="lcdp-button lcdp-button-primary";
    imprimer.textContent="Enregistrer en PDF / imprimer";imprimer.disabled=true;
    const fermer=document.createElement("a");
    fermer.className="lcdp-button lcdp-button-secondary";
    fermer.href="./mes-factures-membre.html";fermer.setAttribute("data-lcdp-retour","");fermer.textContent="Fermer";
    actions.append(imprimer,fermer);
    const noteCgv = type === "facture" ? document.createElement("p") : null;
    if (noteCgv) {
      noteCgv.className = "lcdp-box-formulaire__note lcdp-commande-confirmation-cgv lcdp-no-print";
      const lien = document.createElement("a");
      lien.href = "./cgv-facture.html?orderid=" + encodeURIComponent(id);
      lien.target = "_blank";
      lien.rel = "noopener noreferrer";
      lien.textContent = "Conditions générales de vente";
      noteCgv.append(lien, " applicables à cette commande");
    }
    const cadre=document.createElement("iframe");
    cadre.className="lcdp-document-financier-archive";
    cadre.title=type==="avoir"?"Avoir archivé":"Facture archivée";
    cadre.setAttribute("sandbox","allow-same-origin allow-modals");
    cadre.setAttribute("width","100%");
    cadre.setAttribute("frameborder","0");
    const ajuster=()=>{try{const d=cadre.contentDocument,b=d.body,st=cadre.contentWindow.getComputedStyle(b);const h=Math.ceil(Math.max(b.scrollHeight,b.getBoundingClientRect().height)+(parseFloat(st.marginTop)||0)+(parseFloat(st.marginBottom)||0)+4);cadre.height=String(Math.max(320,h));}catch{}};
    cadre.addEventListener("load",()=>{
      if(!cadre.contentDocument?.querySelector("h1"))return;
      ajuster();imprimer.disabled=false;
      if(typeof ResizeObserver==="function"){const observer=new ResizeObserver(ajuster);observer.observe(cadre.contentDocument.body);}
      window.addEventListener("resize",ajuster,{passive:true});
    });
    imprimer.addEventListener("click",()=>{cadre.contentWindow.focus();cadre.contentWindow.print();});
    cadre.srcdoc="<!doctype html>"+doc.documentElement.outerHTML;
    racine.replaceChildren(actions,...(noteCgv?[noteCgv]:[]),cadre);
    document.title=(type==="avoir"?"Avoir":"Facture")+" — La Clé du Parc";
  }
  window.LCDP_DOCUMENT_FINANCIER=Object.freeze({ouvrir});
})();
