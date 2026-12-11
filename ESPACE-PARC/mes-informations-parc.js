(() => {
  "use strict";

  function formaterInscription(value) {
    if (!value) return "–";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Non renseigné";
    const morceaux = date.toLocaleDateString("fr-FR").match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    return morceaux ? Number(morceaux[1]) + "-" + Number(morceaux[2]) + "-" + morceaux[3] : date.toLocaleDateString("fr-FR");
  }

  function afficherIdentite(session) {
    for (const el of document.querySelectorAll("[data-lcdp-compte-parc-valeur]")) {
      const cle = el.dataset.lcdpCompteParcValeur;
      const valeur = session[cle];
      el.textContent = cle === "datecreation" ? formaterInscription(valeur) : String(valeur ?? "").trim() || "Non renseigné";
    }
  }

  async function afficherAssocies(nav, session) {
    const bloc = document.getElementById("lcdp-compte-parc-associes");
    const liste = document.getElementById("lcdp-compte-parc-associes-liste");
    const etat = document.getElementById("lcdp-compte-parc-associes-etat");
    if (session.maitre !== true) return;
    bloc.hidden = false;
    liste.replaceChildren();
    if (!Array.isArray(session.comptes_associes)) {
      etat.textContent = "Liste des comptes associés indisponible.";
      return;
    }
    if (!session.comptes_associes.length) {
      etat.textContent = "Aucun compte associé.";
      return;
    }
    try {
      const modele = await nav.fragment(nav.objet("/HTMLBASE/04-card-membre.html"));
      const resultat = document.createDocumentFragment();
      for (const compte of session.comptes_associes) {
        const card = modele.cloneNode(true);
        const identite = card.querySelector(".lcdp-box-card-membre__identite");
        const nom = card.querySelector("[data-lcdp-card-membre-nom]");
        const prenom = card.querySelector("[data-lcdp-card-membre-prenom]");
        if (!identite || !nom || !prenom) throw Error("Card membre incomplète.");
        nom.textContent = String(compte.nomresp || "").trim();
        prenom.textContent = String(compte.prenomresp || "").trim();
        nom.hidden = !nom.textContent;
        prenom.hidden = !prenom.textContent;
        const email = document.createElement("span");
        email.className = "lcdp-box-card-mail__valeur";
        email.textContent = String(compte.emailresp || "").trim() || "E-mail non renseigné";
        identite.append(email);
        resultat.append(card);
      }
      liste.replaceChildren(resultat);
      etat.textContent = "";
    } catch (error) {
      console.error("Comptes associés Parc :", error);
      etat.textContent = "Impossible de charger les comptes associés.";
    }
  }

  function afficherRubriquesParc(nav, session) {
    const parcs = [...new Map(session.parcs.map(p => [p.idparc, p])).values()];
    for (const bloc of document.querySelectorAll("[data-lcdp-compte-parc-rubrique]")) {
      const type = bloc.dataset.lcdpCompteParcRubrique;
      const liste = bloc.querySelector("[data-lcdp-compte-parc-liste]");
      const etat = bloc.querySelector("[data-lcdp-compte-parc-etat]");
      const resultat = document.createDocumentFragment();
      for (const parc of parcs) {
        const nom = String(parc.nom || "").trim() || "Parc non défini";
        const href = nav.urlRubrique(type, parc.idparc);
        const item = document.createElement("li");
        if (type === "parc") {
          item.className = "lcdp-box-card-membre lcdp-box-card-membre--identite";
          const identite = document.createElement("div");
          identite.className = "lcdp-box-card-membre__identite";
          const texte = document.createElement("span");
          texte.className = "lcdp-box-card-membre__nom";
          texte.textContent = nom;
          identite.append(texte);
          const voir = document.createElement("a");
          voir.className = "lcdp-ui-badge--action lcdp-ui-badge--red lcdp-ui-badge--compact";
          voir.href = href;
          voir.textContent = "Voir";
          voir.setAttribute("aria-label", "Voir " + nom);
          item.append(identite, voir);
        } else {
          const lien = document.createElement("a");
          lien.className = "lcdp-box-card-membre lcdp-box-card-membre--identite";
          lien.href = href;
          lien.setAttribute("aria-label", nav.rubriques[type] + " : " + nom);
          const identite = document.createElement("span");
          identite.className = "lcdp-box-card-membre__identite";
          const texte = document.createElement("span");
          texte.className = "lcdp-box-card-membre__nom";
          texte.textContent = nom;
          identite.append(texte);
          lien.append(identite);
          item.append(lien);
        }
        resultat.append(item);
      }
      liste.replaceChildren(resultat);
      etat.hidden = parcs.length > 0;
      liste.hidden = parcs.length === 0;
    }
  }


  // Les deux modifications utilisent le worker dédié, avec la session Parc HttpOnly.
  const endpointCompte = String(window.SITE_CONFIG?.workerMonCompteParcUrl || "").replace(/\/+$/, "");
  let dialogueEnCours = false;

  async function posterCompte(nav, route, body) {
    if (!endpointCompte) throw Error("Service Mon compte Parc non configuré.");
    let r;
    try {
      r = await fetch(endpointCompte + route, {
        method: "POST", credentials: "include", cache: "no-store",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(body), signal: AbortSignal.timeout(70000)
      });
    } catch { throw Error("Le service Mon compte Parc est momentanément indisponible."); }
    const data = await r.json().catch(() => null);
    if (r.status === 401) {
      nav.rediriger();
      throw Error("Session Parc expirée.");
    }
    if (!r.ok || data?.success !== true) throw Error(data?.message || "Modification non confirmée.");
    return data;
  }

  async function ouvrirDialogueCoordonnee(nav, options) {
    if (dialogueEnCours) return null;
    dialogueEnCours = true;
    const slot = document.getElementById("lcdp-lightbox-slot");
    const focusAvant = document.activeElement;
    let clavier;
    try {
      const fragment = await nav.fragment(nav.objet("/HTMLBASE/04-dialogue-champ.html"));
      const dialogue = fragment.querySelector("[data-lcdp-box-dialogue-champ]");
      const titre = fragment.querySelector("[data-lcdp-dialogue-champ-title]");
      const form = fragment.querySelector("[data-lcdp-dialogue-champ-form]");
      const zone = fragment.querySelector("[data-lcdp-dialogue-champ-content]");
      const erreur = fragment.querySelector("[data-lcdp-dialogue-champ-error]");
      const valider = fragment.querySelector("[data-lcdp-dialogue-champ-submit]");
      const annuler = fragment.querySelector("[data-lcdp-dialogue-champ-cancel]");
      if (!slot || !dialogue || !titre || !form || !zone || !erreur || !valider || !annuler) throw Error("Composant de dialogue indisponible.");
      titre.textContent = options.titre;
      dialogue.dataset.lcdpDialogueContext = "conteneur";
      form.method = "post";
      valider.textContent = options.action || "Valider";
      valider.classList.replace("lcdp-button-accueil-blue", "lcdp-button-accueil-green");
      if (options.note) {
        const note = document.createElement("p");
        note.className = "lcdp-box-formulaire__note";
        note.textContent = options.note;
        zone.append(note);
      }
      const controles = {};
      for (const spec of options.champs || []) {
        const champ = await nav.fragment(nav.objet("/HTMLBASE/03-champ-formulaire.html"));
        const zoneLabel = champ.querySelector("[data-lcdp-champ-label-zone]");
        const zoneControl = champ.querySelector("[data-lcdp-champ-control]");
        if (!zoneLabel || !zoneControl) throw Error("Champ de formulaire indisponible.");
        const input = document.createElement("input"), label = document.createElement("label");
        input.id = "lcdp-parc-maj-" + spec.cle;
        input.type = spec.type;
        input.required = true;
        input.maxLength = spec.max || 254;
        input.autocomplete = spec.autocomplete;
        input.value = spec.valeur || "";
        if (spec.type === "tel") input.inputMode = "tel";
        label.className = "lcdp-box-champ-formulaire__label";
        label.htmlFor = input.id;
        label.textContent = spec.label;
        zoneLabel.append(label);zoneControl.append(input);zone.append(champ);
        controles[spec.cle] = input;
      }
      slot.replaceChildren(fragment);
      return await new Promise(resolve => {
        let occupe = false, ferme = false;
        function terminer(resultat) {
          if (occupe || ferme) return;
          ferme = true;
          for (const input of Object.values(controles)) input.value = "";
          slot.replaceChildren();
          resolve(resultat);
        }
        clavier = event => {
          if (event.key === "Escape" && !occupe) { event.preventDefault(); terminer(null); }
          if (event.key === "Tab") {
            const focusables = [...dialogue.querySelectorAll("input,button")].filter(n => !n.hidden && !n.disabled);
            const first = focusables[0], last = focusables.at(-1);
            if (event.shiftKey && document.activeElement === first) {event.preventDefault();last?.focus();}
            else if (!event.shiftKey && document.activeElement === last) {event.preventDefault();first?.focus();}
          }
        };
        document.addEventListener("keydown", clavier);
        annuler.addEventListener("click", () => terminer(null));
        dialogue.addEventListener("click", event => { if (event.target === dialogue) terminer(null); });
        form.addEventListener("submit", async event => {
          event.preventDefault();
          if (occupe) return;
          erreur.hidden = true;
          if (!form.reportValidity()) return;
          occupe = true; valider.disabled = true; annuler.disabled = true;
          for (const input of Object.values(controles)) input.disabled = true;
          try {
            const valeurs = Object.fromEntries(Object.entries(controles).map(([k,v])=>[k,v.value]));
            const resultat = await options.enregistrer(valeurs);
            occupe = false;
            terminer(resultat);
          } catch (e) {
            erreur.textContent = e.message || "Modification non confirmée.";
            erreur.hidden = false;
          } finally {
            occupe = false; valider.disabled = false; annuler.disabled = false;
            for (const input of Object.values(controles)) input.disabled = false;
          }
        });
        (Object.values(controles)[0] || valider).focus({preventScroll:true});
      });
    } finally {
      if (clavier) document.removeEventListener("keydown", clavier);
      dialogueEnCours = false;
      if (focusAvant?.isConnected) focusAvant.focus({preventScroll:true});
    }
  }

  async function modifierTelephone(nav, session) {
    const resultat = await ouvrirDialogueCoordonnee(nav, {
      titre: "Modifier le numéro de téléphone",
      champs: [{cle:"telresp",type:"tel",label:"Nouveau numéro de téléphone",valeur:session.telresp,autocomplete:"tel-national",max:20}],
      enregistrer: ({telresp}) => {
        const tel = String(telresp).replace(/[\s.-]+/g, "");
        if (!/^\d{10}$/.test(tel)) throw Error("Votre numéro de téléphone doit contenir 10 chiffres.");
        return posterCompte(nav, "/telephone", {telresp:tel});
      }
    });
    if (resultat) {
      session.telresp = resultat.telresp;
      afficherIdentite(session);
      await nav.alerte("Votre numéro de téléphone est mis à jour.", {profil:"information"});
    }
  }

  async function modifierEmail(nav) {
    const resultat = await ouvrirDialogueCoordonnee(nav, {
      titre: "Modifier mon e-mail",
      note: "Votre adresse actuelle reste active jusqu’à la validation de la nouvelle. Vous confirmez avec votre mot de passe actuel.",
      champs: [
        {cle:"emailresp",type:"email",label:"Nouvelle adresse e-mail",autocomplete:"email"},
        {cle:"password",type:"password",label:"Mot de passe actuel",autocomplete:"current-password",max:256}
      ],
      enregistrer: ({emailresp,password}) => posterCompte(nav,"/email",{emailresp:emailresp.trim().toLowerCase(),password})
    });
    if (resultat) await nav.alerte(resultat.message+(resultat.notification_ancienne===false?" La notification à l’ancienne adresse n’est pas confirmée.":""),{profil:"information"});
  }

  async function confirmerEmail(nav) {
    const token = new URLSearchParams(location.hash.slice(1)).get("maj_email");
    if (token === null) return;
    if (!/^[a-f0-9]{64}$/.test(token)) {
      await nav.alerte("Lien de validation invalide.");
      return;
    }
    const resultat = await ouvrirDialogueCoordonnee(nav,{
      titre:"Confirmer ma nouvelle adresse e-mail",
      note:"Cette confirmation modifie l’identifiant du compte Parc auquel vous êtes connecté et ferme ses sessions. Vérifiez que vous êtes sur le compte concerné.",
      action:"Confirmer",
      enregistrer: () => posterCompte(nav,"/email/validation",{token,confirmation:true})
    });
    if (resultat) {
      history.replaceState(null,"",location.pathname+location.search);
      await nav.alerte(resultat.message,{profil:"information"});
      location.replace(nav.publicUrl("/ESPACE-PUBLIC/connexion-parc.html"));
    }
  }

  function ajouterActionsCoordonnees(nav,session) {
    const actions = [
      {cle:"emailresp",id:"modifier-email-parc",label:"Modifier l’e-mail",securite:true,ouvrir:()=>modifierEmail(nav)},
      {cle:"telresp",id:"modifier-telephone-parc",label:"Modifier le numéro de téléphone",securite:false,ouvrir:()=>modifierTelephone(nav,session)}
    ];
    for (const action of actions) {
      const valeur = document.querySelector('[data-lcdp-compte-parc-valeur="'+action.cle+'"]');
      const champ = valeur?.closest("[data-lcdp-box-champ-formulaire]");
      const controle = champ?.querySelector("[data-lcdp-champ-control]");
      if (!controle) continue;
      champ.classList.add("lcdp-box-champ-formulaire--modifiable");
      controle.classList.add("lcdp-box-champ-formulaire__control--modifiable");
      const b = document.createElement("button");
      b.type="button";b.id=action.id;b.className="lcdp-box-champ-formulaire__action-edit";
      b.setAttribute("aria-label",action.label);b.setAttribute("data-lcdp-tooltip",action.label);
      if(action.securite) {
        b.classList.add("lcdp-box-champ-formulaire__action-edit--rouge","lcdp-box-champ-formulaire__action-edit--securite");
        b.innerHTML='<svg class="lcdp-box-champ-formulaire__action-edit-icon" aria-hidden="true" viewBox="0 0 24 24" focusable="false" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="10" width="14" height="11" rx="2"></rect><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"></path></svg>';
      } else {
        b.innerHTML='<svg class="lcdp-box-champ-formulaire__action-edit-icon" aria-hidden="true" viewBox="0 0 24 24" focusable="false"><path d="M4 16.8V20h3.2L17.9 9.3l-3.2-3.2L4 16.8Z"></path><path d="M19.2 8 16 4.8l1.1-1.1a1.7 1.7 0 0 1 2.4 0l.8.8a1.7 1.7 0 0 1 0 2.4L19.2 8Z"></path></svg>';
      }
      b.addEventListener("click",()=>action.ouvrir().catch(e=>nav.alerte(e.message||"Modification indisponible.")));
      controle.append(b);
    }
  }

  async function demarrer() {
    const nav = window.LCDP_navigationParc;
    if (!nav?.endpoint) throw Error("Connexion Parc indisponible.");
    const r = await fetch(nav.endpoint + "/session", {
      credentials: "include", cache: "no-store", headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(15000)
    });
    if (r.status === 401 || r.status === 403) { nav.rediriger(); return; }
    const session = await r.json().catch(() => null);
    if (!r.ok || session?.success !== true || !(session.idresp || session.id) || !Array.isArray(session.parcs)) {
      throw Error("Session Parc indisponible.");
    }
    const demande = new URLSearchParams(location.search).get("idparc");
    const parc = demande ? session.parcs.find(p => p.idparc === demande) : session.parcs[0];
    if (demande && !parc) {
      const destination = nav.espace("/ESPACE-PARC/accueil-parc.html");
      location.replace(destination + (session.parcs[0] ? "?idparc=" + encodeURIComponent(session.parcs[0].idparc) : ""));
      return;
    }
    await Promise.all([
      nav.bandeau(session), nav.footer(),
      window.LCDP_compteRessources.styles, window.LCDP_compteRessources.formulaire
    ]);
    const titreCompte = nav.libelleCompte(session, parc?.idparc);
    const titrePage = document.querySelector(".lcdp-page-header > .lcdp-title-page-center");
    if (titrePage) titrePage.textContent = titreCompte;
    titrePage?.closest(".lcdp-page-section")?.setAttribute("aria-label", titreCompte);
    document.title = titreCompte + " - La Clé du Parc";
    if (session.maitre === false) {
      document.getElementById("lcdp-compte-parc-titre-etat-civil").textContent = "Mes informations personnelles";
      document.getElementById("lcdp-compte-parc-titre-securite").textContent = "Sécurité de mon accès";
    }
    afficherIdentite(session);
    ajouterActionsCoordonnees(nav,session);
    afficherRubriquesParc(nav, session);
    await afficherAssocies(nav, session);
    document.querySelectorAll("[data-lcdp-compte-parc-repli]").forEach(rubrique => {
      window.LCDP_rendreRubriqueRepliable(rubrique, { deployee: false });
    });
    document.getElementById("lcdp-compte-parc-page").hidden = false;
    document.documentElement.classList.add("lcdp-compte-pret");
    document.body.classList.add("lcdp-compte-pret");
    document.getElementById("lcdp-mon-compte-attente-initiale")?.remove();
    await confirmerEmail(nav).catch(e=>nav.alerte(e.message||"Validation indisponible."));
  }
  demarrer().catch(error => {
    console.error("Mon compte Parc :", error);
    window.LCDP_echecCompteParc();
  });
})();
