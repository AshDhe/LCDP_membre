(() => {
  "use strict";
  const nav = window.LCDP_navigationParc;
  const el = id => document.getElementById("lcdp-convention-" + id);
  const elem = (tag, text, classe) => {
    const n = document.createElement(tag);
    if (text !== undefined) n.textContent = text;
    if (classe) n.className = classe;
    return n;
  };
  const date = v => new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "short", timeStyle: "short", timeZone: "Europe/Paris"
  }).format(new Date(v));
  const types = Object.freeze(["cg", "cp", "annexes"]);
  // Les statuts sont indépendants des archives signées et issus de la session Parc.
  function afficherEtatConvention(cible, etat, compteur = false) {
    const connu = etat?.statut === "valide" || etat?.statut === "en_cours";
    const valide = etat?.statut === "valide";
    const total = etat?.articles_total, acceptes = etat?.articles_acceptes;
    const chiffres = Number.isInteger(total) && total >= 0 &&
      Number.isInteger(acceptes) && acceptes >= 0 && acceptes <= total;
    const coherent = !compteur || (chiffres && (!valide || acceptes === total)) ||
      (!valide && total === null && acceptes === 0);
    const disponible = connu && coherent;
    cible.className = "lcdp-ui-badge lcdp-ui-badge--compact" + (!disponible ? " lcdp-ui-badge--neutral" :
      valide ? "" : " lcdp-ui-badge--amber");
    cible.replaceChildren();
    if (disponible && valide) {
      const picto = elem("span", "✓");
      picto.setAttribute("aria-hidden", "true");
      cible.append(picto, document.createTextNode(" "));
    }
    const libelle = !disponible ? "Statut indisponible" : valide ? "Validé" : "En cours";
    const detail = compteur && disponible ?
      (chiffres ? " · " + acceptes + " / " + total : " · Non publié") : "";
    cible.append(document.createTextNode(libelle + detail));
  }
  const pdfUrls = new Map(), sequences = {cg: 0, cp: 0, annexes: 0};
  const autorises = new Set(["P","BR","STRONG","EM","UL","OL","LI","A"]);
  function nettoyerHtml(html) {
    const tpl = document.createElement('template');
    tpl.innerHTML = String(html || '');
    tpl.content.querySelectorAll('script,style,iframe,object,embed,svg,math,form,input,button,textarea,select,template')
      .forEach(n => n.remove());
    [...tpl.content.querySelectorAll('*')].reverse().forEach(n => {
      if (!autorises.has(n.tagName)) { n.replaceWith(...n.childNodes); return; }
      [...n.attributes].forEach(attr => {
        if (n.tagName === 'A' && attr.name.toLowerCase() === 'href') {
          const h = attr.value.trim();
          const compact = h.replace(/[\x00-\x20\x7f]/g, '').toLowerCase();
          if (h.startsWith('//') || !/^(https:\/\/|mailto:|tel:|\/(?!\/)|#|\.\/|\.\.\/)/.test(compact)) {
            n.removeAttribute(attr.name);
          }
        } else n.removeAttribute(attr.name);
      });
      if (n.tagName === 'A' && n.hasAttribute('href')) n.setAttribute('rel', 'noopener noreferrer');
    });
    return tpl.innerHTML;
  }

  function nettoyerPDF(cle) {
    for (const [k, url] of pdfUrls) {
      if (cle && k !== cle) continue;
      URL.revokeObjectURL(url);
      pdfUrls.delete(k);
    }
  }
  async function appel(path) {
    const r = await fetch(nav.endpoint + path, {
      credentials: "include", cache: "no-store",
      headers: {Accept: "application/json"}, signal: AbortSignal.timeout(15000)
    });
    if (r.status === 401) {
      nav.rediriger();
      throw Error("Session Parc nécessaire.");
    }
    const d = await r.json().catch(() => null);
    if (!r.ok || d?.success !== true) throw Error(d?.message || "Convention indisponible.");
    return d;
  }
  async function script(url) {
    await new Promise((ok, ko) => {
      const n = document.createElement("script");
      n.src = url; n.onload = ok;
      n.onerror = () => ko(Error("Composant commun indisponible."));
      document.head.append(n);
    });
  }
  let moduleAnnexes=null;
  function chargerModuleAnnexes(){
    if(window.LCDP_ANNEXES_DOSSIER)return Promise.resolve();
    if(!moduleAnnexes)moduleAnnexes=script(nav.objet("/JSBASE/annexes-dossier.js")).then(()=>{if(!window.LCDP_ANNEXES_DOSSIER)throw Error("Dossier commun indisponible.");}).catch(e=>{moduleAnnexes=null;throw e;});
    return moduleAnnexes;
  }
  async function appelAnnexes(body){
    const cfg=window.SITE_CONFIG||{};
    const editing=String(cfg.workerEditingAdminUrl||cfg.WORKER_EDITING_ADMIN_URL||"").replace(/\/+$/,"");
    return window.LCDP_ANNEXES_DOSSIER.appel(editing,body);
  }
  async function initialiser() {
    if (!nav?.endpoint) throw Error("Service Parc indisponible.");
    const session = await appel("/session");
    if (!Array.isArray(session.parcs)) throw Error("Périmètre Parc indisponible.");
    const parc = nav.parcCourant(session);
    nav.initialiserRetourAccueil(el("retour"), parc);
    await Promise.all([nav.bandeau(session), nav.footer()]);
    if (!parc || !nav.peutAccederRubrique(session, "convention")) {
      throw Error(!parc ? "Parc non défini ou non accessible." : "Cette rubrique est réservée au compte maître.");
    }
    document.title = "Convention – " + parc.nom + " - La Clé du Parc";
    const nomParc = String(parc.nom || "").trim();
    if (nomParc) {
      el("nom-parc").textContent = /^parc\b/i.test(nomParc) ? nomParc : "Parc de " + nomParc;
      el("nom-parc").hidden = false;
    }
    const slot = el("documents");
    if (!slot) throw Error("Contenu de la convention indisponible.");
    const [d] = await Promise.all([
      appel("/convention/signatures"),
      script(nav.objet("/JSBASE/03-formulaire.js"))
    ]);
    if (!Array.isArray(d.historique)) throw Error("Historique inexploitable.");
    const historique = d.historique.filter(h => h.idparc === parc.idparc);
    const suivi = Array.isArray(d.suivi_conventions) ?
      d.suivi_conventions.find(s => s.idparc === parc.idparc) : null;
    const etatGlobal = elem("span");
    etatGlobal.setAttribute("role", "status");
    afficherEtatConvention(etatGlobal, suivi);
    el("nom-parc").after(etatGlobal);
    const zones = Object.fromEntries(types.map(cle => [cle, el(cle)]));
    const liens = Object.create(null);
    if (typeof window.LCDP_rendreRubriqueRepliable !== "function") {
      throw Error("Composant légal indisponible.");
    }
    for (const cle of types) {
      const bloc = el("bloc-" + cle);
      const titre = el("titre-" + cle);
      const bouton = window.LCDP_rendreRubriqueRepliable(bloc, { deployee: false });
      if (!bouton) throw Error("Rubrique légale indisponible.");
      // Tracé SVG de l'accordéon commun (lcdp-bouton-lien-picto.css).
      const chevron = () => {
        const ns = "http://www.w3.org/2000/svg";
        const svg = document.createElementNS(ns, "svg");
        for (const [k,v] of Object.entries({
          viewBox: "0 0 24 24", width: "16", height: "16",
          fill: "none", stroke: "currentColor", "stroke-width": "2.5",
          "stroke-linecap": "round", "stroke-linejoin": "round",
          "aria-hidden": "true", focusable: "false"
        })) svg.setAttribute(k,v);
        const trace = document.createElementNS(ns, "path");
        trace.setAttribute("d", "m6 9 6 6 6-6");
        if (bouton.getAttribute("aria-expanded") === "true") {
          trace.setAttribute("transform", "rotate(180 12 12)");
        }
        svg.appendChild(trace);
        bouton.replaceChildren(svg);
      };
      chevron();
      bouton.addEventListener("click", chevron);
      const lien = elem("a", "PDF", "lcdp-ui-badge--action lcdp-ui-badge--neutral");
      lien.setAttribute("aria-disabled", "true");
      lien.setAttribute("aria-label", "Télécharger le PDF signé — " + titre.querySelector("span").textContent);
      titre.insertBefore(lien, bouton);
      liens[cle] = lien;
      const etatRubrique = elem("span");
      etatRubrique.setAttribute("aria-live", "polite");
      const composant = Array.isArray(suivi?.composants) ?
        suivi.composants.find(c => c.code === "convention-parc-" + cle) : null;
      afficherEtatConvention(etatRubrique, composant, true);
      // Hors du contenu repliable : le statut reste visible lorsque la carte est fermée.
      titre.after(etatRubrique);
    }
    async function afficherConvention(cle) {
      const zone = zones[cle], lien = liens[cle];
      nettoyerPDF(cle);
      lien.className = "lcdp-ui-badge--action lcdp-ui-badge--neutral";
      lien.setAttribute("aria-disabled", "true");
      lien.removeAttribute("href");
      zone.replaceChildren();
      const code = "convention-parc-" + cle;
      const versions = historique.filter(h => (h.document_code || "convention-parc-cg") === code);
      if (!versions.length) {
        zone.append(elem("p", "Aucun document signé disponible dans cette rubrique."));
        return;
      }
      const champ = elem("div", undefined, "lcdp-box-champ-formulaire");
      const labelZone = elem("div", undefined, "lcdp-box-champ-formulaire__label-zone");
      const label = elem("label", "Version signée", "lcdp-box-champ-formulaire__label");
      const versionsSelect = elem("select");
      versionsSelect.id = "lcdp-convention-version-" + cle;
      label.htmlFor = versionsSelect.id;
      labelZone.append(label);
      const controle = elem("div", undefined, "lcdp-box-champ-formulaire__control");
      controle.append(versionsSelect);
      champ.append(labelZone, controle);
      for (const h of versions) {
        const o = elem("option", h.nom_version + " — signé le " + date(h.signe_le));
        o.value = h.id;
        versionsSelect.append(o);
      }
      const detail = elem("div", undefined, "lcdp-stack-large");
      const status = elem("p");
      status.setAttribute("role", "status");
      zone.append(champ, status, detail);
      async function charger() {
        const n = ++sequences[cle];
        nettoyerPDF(cle);
        lien.className = "lcdp-ui-badge--action lcdp-ui-badge--neutral";
        lien.setAttribute("aria-disabled", "true");
        lien.removeAttribute("href");
        detail.replaceChildren();
        status.hidden = false;
        status.textContent = "Chargement de la version signée…";
        try {
          const id = versionsSelect.value;
          const res = await appel("/convention/signatures?id=" + encodeURIComponent(id));
          if (n !== sequences[cle]) return;
          const v = res.document;
          if (!v || !Array.isArray(v.blocs) ||
              (v.document_code || "convention-parc-cg") !== code ||
              v.id !== id || (v.idparc && v.idparc !== parc.idparc)) {
            throw Error("Version indisponible.");
          }
          const bytes = Uint8Array.from(atob(v.pdf_base64), c => c.charCodeAt(0));
          const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
            x => x.toString(16).padStart(2, "0")).join("");
          if (n !== sequences[cle]) return;
          if (hash !== v.empreinte_pdf || new TextDecoder().decode(bytes.slice(0, 5)) !== "%PDF-") {
            throw Error("Intégrité du PDF non confirmée.");
          }
          // Le PDF soumis à signature reste archivé. Le téléchargement de la copie
          // validée passe exclusivement par le générateur Editing Admin.
          const cfg = window.SITE_CONFIG || {};
          const editing = String(cfg.workerEditingAdminUrl || cfg.WORKER_EDITING_ADMIN_URL || "").replace(/\/+$/, "");
          if (!editing) throw Error("Générateur de convention indisponible.");
          const reponse = await fetch(editing + "/parc/conventions/pdf-valide?idversion=" + encodeURIComponent(v.idversion), {
            credentials: "include", cache: "no-store",
            headers: {Accept: "application/json"}, signal: AbortSignal.timeout(30000)
          });
          if (reponse.status === 401) { nav.rediriger(); throw Error("Session Parc nécessaire."); }
          const pdf = await reponse.json().catch(() => null);
          if (n !== sequences[cle]) return;
          if (!reponse.ok || pdf?.success !== true) throw Error(pdf?.message || "PDF validé indisponible.");
          if (pdf.idversion !== v.idversion || pdf.idparc !== parc.idparc || pdf.document_code !== code ||
              pdf.empreinte_source !== v.empreinte_pdf || Date.parse(pdf.valide_le) !== Date.parse(v.signe_le)) {
            throw Error("Preuve de validation non confirmée.");
          }
          const valides = Uint8Array.from(atob(pdf.pdf_base64), c => c.charCodeAt(0));
          const empreinte = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", valides)),
            x => x.toString(16).padStart(2, "0")).join("");
          if (n !== sequences[cle]) return;
          if (empreinte !== pdf.empreinte_pdf || new TextDecoder().decode(valides.slice(0, 5)) !== "%PDF-") {
            throw Error("Intégrité du PDF validé non confirmée.");
          }
          const pdfUrl = URL.createObjectURL(new Blob([valides], {type: "application/pdf"}));
          pdfUrls.set(cle, pdfUrl);
          lien.href = pdfUrl;
          lien.download = "LCDP_Convention réseau parc.pdf";
          const accord = elem("div", undefined, "lcdp-stack-large lcdp-boxtext__content");
          for (const bloc of v.blocs) {
            const article = elem("section");
            if (String(bloc?.titre || "").trim()) article.append(elem("h3", String(bloc.titre)));
            const texte = elem("div");
            texte.innerHTML = nettoyerHtml(bloc?.html);
            article.append(texte);
            if(cle==="annexes"&&Array.isArray(bloc.pieces)&&bloc.pieces.length){
              await chargerModuleAnnexes();
              window.LCDP_ANNEXES_DOSSIER.listePieces(article,bloc.pieces,p=>appelAnnexes({action:"piece",idparc:parc.idparc,idversion:v.idversion,piece:p.id}));
            }
            accord.append(article);
          }
          detail.append(elem("p", "Acceptation enregistrée le " + date(v.signe_le)), accord);
          lien.className = "lcdp-ui-badge--action lcdp-ui-badge--red";
          lien.removeAttribute("aria-disabled");
          status.textContent = "";
          status.hidden = true;
        } catch (e) {
          if (n === sequences[cle]) {
            nettoyerPDF(cle);
            lien.className = "lcdp-ui-badge--action lcdp-ui-badge--neutral";
            lien.setAttribute("aria-disabled", "true");
            lien.removeAttribute("href");
            detail.replaceChildren();
            status.textContent = e.message || "Version indisponible.";
          }
        }
      }
      versionsSelect.addEventListener("change", charger);
      await charger();
    }
    const panneauDossier=elem("section",undefined,"lcdp-stack-large");
    panneauDossier.setAttribute("aria-label","Dossier numérique des annexes");
    const zoneDossier=elem("div");zoneDossier.hidden=true;
    const commandes=elem("div",undefined,"lcdp-box-formulaire__actions lcdp-box-formulaire__actions--horizontales");
    const ouvrirDossier=elem("button","Compléter le dossier numérique des annexes","lcdp-button lcdp-button-primary");ouvrirDossier.type="button";
    let controleurDossier=null;
    ouvrirDossier.addEventListener("click",async()=>{
      if(ouvrirDossier.disabled)return;
      if(!zoneDossier.hidden){
        if(controleurDossier?.peutQuitter?.()===false)return;
        zoneDossier.hidden=true;ouvrirDossier.textContent="Compléter le dossier numérique des annexes";return;
      }
      zoneDossier.hidden=false;ouvrirDossier.textContent="Fermer le dossier numérique";
      ouvrirDossier.disabled=true;
      try{
        await chargerModuleAnnexes();
        if(typeof window.LCDP_creerFormulaire!=="function")await script(nav.objet("/JSBASE/03-formulaire.js"));
        controleurDossier=null;
        controleurDossier=await window.LCDP_ANNEXES_DOSSIER.monter({zone:zoneDossier,requete:body=>appelAnnexes({...body,idparc:parc.idparc})});
      }catch(e){zoneDossier.textContent=e.message||"Dossier indisponible.";}finally{ouvrirDossier.disabled=false;}
    });
    commandes.append(ouvrirDossier);
    panneauDossier.append(commandes,zoneDossier);
    const blocAnnexes = el("bloc-annexes");
    blocAnnexes.parentElement.classList.add("lcdp-stack-small");
    blocAnnexes.parentElement.insertBefore(panneauDossier, blocAnnexes);
    slot.hidden = false;
    el("statut").hidden = true;
    await Promise.all(types.map(afficherConvention));
  }
  window.addEventListener("pageshow", e => { if (e.persisted) location.reload(); });
  window.addEventListener("pagehide", e => { if (!e.persisted) nettoyerPDF(); });
  async function ouvrirPage(){
    const attente=document.getElementById("lcdp-attente-arrivee");
    try{
      if(!window.LCDP_parcaStyles)throw Error("Ressources de présentation indisponibles.");
      await window.LCDP_parcaStyles;
    }catch(e){
      attente.replaceChildren(document.createTextNode("Affichage indisponible. Actualisez la page."));
      attente.setAttribute("role","alert");attente.removeAttribute("aria-label");return;
    }
    await initialiser().catch(e => {
    el("statut").hidden = false;
    el("statut").textContent = e.message || "Convention indisponible.";
  }).finally(() => {
    const page = el("page");
    page.hidden = false;
    page.inert = false;
    page.classList.remove("lcdp-hidden");
    attente.hidden = true;
    });
  }
  ouvrirPage();
})();
