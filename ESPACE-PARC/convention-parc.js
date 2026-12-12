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
  const types = Object.freeze([
    {key: "cp", label: "CP", titre: "Conditions particulières"},
    {key: "annexes", label: "Annexes", titre: "Annexes"},
    {key: "cg", label: "CG", titre: "Conditions générales"}
  ]);
  const pdfUrls = new Map(), sequences = {cg: 0, cp: 0, annexes: 0};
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
    // Le socle fonctionne indépendamment du montage du contenu contractuel.
    if (!el("onglets")) return;
    const [d, fragment] = await Promise.all([
      appel("/convention/signatures"),
      nav.fragment(nav.objet("/HTMLBASE/05-wraper-onglets.html")),
      script(nav.objet("/JSBASE/05-wraper-onglets.js")),
      script(nav.publicUrl("/ESPACE-PUBLIC/faq-accordeon.js"))
    ]);
    if (!Array.isArray(d.historique)) throw Error("Historique inexploitable.");
    const historique = d.historique.filter(h => h.idparc === parc.idparc);
    const slot = el("onglets");
    slot.replaceChildren(fragment);
    const tabs = window.LCDP_WRAPER_ONGLETS.initialiser({
      racine: slot.querySelector("[data-lcdp-wraper-onglets]"),
      idPrefix: "lcdp-convention", ariaLabel: "Convention du parc",
      onglets: types, actif: "cp"
    });
    types.forEach((type, i) => tabs.boutons[i].setAttribute("aria-label", type.titre));
    async function afficherConvention(type) {
      const cle = type.key, zone = tabs.zones[cle];
      nettoyerPDF(cle);
      zone.replaceChildren();
      zone.append(elem("h2", type.titre, "lcdp-boxtext__title"));
      const code = "convention-parc-" + cle;
      const versions = historique.filter(h => (h.document_code || "convention-parc-cg") === code);
      if (!versions.length) {
        zone.append(elem("p", "Aucun document signé disponible dans cette rubrique."));
        zone.append(elem("p", "Les invitations à signer sont transmises par e-mail."));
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
          const pdfUrl = URL.createObjectURL(new Blob([bytes], {type: "application/pdf"}));
          pdfUrls.set(cle, pdfUrl);
          const lien = elem("a", "Télécharger le PDF signé", "lcdp-button lcdp-button-secondary");
          lien.href = pdfUrl;
          lien.download = "Convention-" + cle.toUpperCase() + "-" + v.idversion + ".pdf";
          const actions = elem("div", undefined, "lcdp-box-formulaire__actions");
          actions.append(lien);
          const accord = elem("div");
          detail.append(elem("p", "Acceptation enregistrée le " + date(v.signe_le)), actions, accord);
          window.LCDP_FAQ.afficher(accord, v.blocs);
          status.textContent = "";
          status.hidden = true;
        } catch (e) {
          if (n === sequences[cle]) {
            nettoyerPDF(cle);
            detail.replaceChildren();
            status.textContent = e.message || "Version indisponible.";
          }
        }
      }
      versionsSelect.addEventListener("change", charger);
      await charger();
    }
    slot.hidden = false;
    el("statut").hidden = true;
    await Promise.all(types.map(afficherConvention));
  }
  window.addEventListener("pageshow", e => { if (e.persisted) location.reload(); });
  window.addEventListener("pagehide", e => { if (!e.persisted) nettoyerPDF(); });
  initialiser().catch(e => {
    el("statut").hidden = false;
    el("statut").textContent = e.message || "Convention indisponible.";
  }).finally(() => {
    const page = el("page");
    page.hidden = false;
    page.classList.remove("lcdp-hidden");
    el("attente").hidden = true;
  });
})();
