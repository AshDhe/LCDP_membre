/* Rendu partagé par la page réelle et les aperçus. Aucune autorisation n'est décidée ici. */
(function(global){
  "use strict";
  function element(tag,className,texte){const e=document.createElement(tag);if(className)e.className=className;if(texte!==undefined)e.textContent=texte;return e;}
  function bouton(texte,action){const b=element("button","lcdp-button",texte);b.type="button";if(action)b.addEventListener("click",action);return b;}
  function ajouterAlerteParc(root,actions){
    if(typeof actions.onParkAlert!=="function")return;
    const b=element("button","lcdp-cle-alerte-bouton","ALERTE");
    b.type="button";b.setAttribute("aria-haspopup","dialog");b.setAttribute("aria-controls","lcdp-cle-park-alert-dialog");
    b.addEventListener("click",actions.onParkAlert);root.appendChild(b);
  }
  function ajouterEtatDesLieux(root,actions){
    if(typeof actions.onEtatDesLieux!=="function")return;
    const b=bouton("État des lieux",actions.onEtatDesLieux);
    b.setAttribute("aria-haspopup","dialog");root.appendChild(b);
  }
  function render(root,etat,actions={}){
    root.replaceChildren();root.className="lcdp-acces";root.dataset.screen=etat.screen;
    const titre=element("h1","lcdp-acces-titre",etat.action==="checkout"?"CONTRÔLE DE SORTIE":etat.screen==="presence"?"CONTRÔLE DE PRÉSENCE":"CONTRÔLE D’ACCÈS");root.appendChild(titre);
    if(etat.screen==="expired"){
      root.appendChild(element("p","lcdp-acces-message",etat.message || "Votre réservation est terminée. Effectuez votre check-out."));
      root.appendChild(bouton("Faire mon check-out",()=>actions.onCheckout?.()));ajouterAlerteParc(root,actions);return;
    }
    if(etat.screen==="checkout_done" || etat.screen==="key_closed"){
      root.appendChild(element("p","lcdp-acces-message",etat.screen==="checkout_done"?"Check-out validé.":"Le processus Ma clé est terminé."));
      if(etat.simulation)root.appendChild(element("p","lcdp-acces-message","Sortie simulée : le verrou réel reste inchangé."));
      if(etat.unlocked)root.appendChild(bouton("Retour à l’accueil",()=>actions.onClosed?.()));return;
    }
    if(etat.simulation)root.appendChild(element("p","lcdp-acces-message","Mode test — validation simulée"));
    if(etat.screen==="guest_call_saved"){
      root.appendChild(element("h2","lcdp-acces-parc","Appel des invités enregistré"));
      root.appendChild(element("p","lcdp-acces-message",
        String(etat.checkedIn ?? 0)+" invité(s) pointé(s) par le parrain. "+
        String(etat.authorizedForOwnCheckin ?? 0)+
        " invité(s) autorisé(s) à effectuer leur propre check-in."));
      root.appendChild(bouton("Retour à la présence",()=>actions.onBack?.()));
      return;
    }
    if(etat.screen==="sequence_transition"){
      const envoi=element("p","lcdp-acces-message","La vidéo précédente est transmise pour analyse. Préparez la prise de vue suivante.");
      envoi.setAttribute("role","status");root.appendChild(envoi);
      const labels={visage:"votre visage",temoin:"votre témoin"};
      root.appendChild(element("h2","lcdp-acces-parc","Séquence "+String(etat.sequenceNumber || 2)+"/"+String(etat.sequenceTotal || 3)));
      root.appendChild(element("p","lcdp-acces-message",
        etat.nextSequence==="visage"?"Retournez votre téléphone pour filmer votre visage.":
        etat.nextSequence==="temoin"?"Préparez votre témoin pour le présenter devant la caméra.":"Préparez la caméra."));
      root.appendChild(bouton("Continuer — filmer "+(labels[etat.nextSequence]||"la suite"),()=>actions.onSequenceContinue?.()));return;
    }
    if(etat.screen==="processing" || etat.screen==="uploading"){
      const attente=element("div","lcdp-acces-spinner");attente.setAttribute("aria-hidden","true");root.appendChild(attente);
      const message=element("p","lcdp-acces-message",etat.screen==="uploading"?"Envoi de la vidéo…":"Analyse en cours…");message.setAttribute("role","status");root.appendChild(message);return;
    }
    if(etat.screen==="access_confirmed" || etat.screen==="exit_confirmed" || etat.screen==="guest_list" || etat.screen==="confirmation_done"){
      const sortie=etat.action==="checkout";
      root.appendChild(element("p","lcdp-acces-message",sortie?"Contrôle de sortie validé.":"Contrôle d’accès validé."));
      if(!sortie && etat.screen!=="guest_list" && etat.presence?.image)ajouterImagePresence(root,etat.presence);
      if(etat.screen==="guest_list"){
        const titreListe=element("h2","lcdp-acces-parc",sortie?"Sortie des invités":"Appel des invités");
        root.appendChild(titreListe);
        if(!sortie)root.appendChild(element("p","lcdp-acces-message",
          "Cochez uniquement les invités présents. Les invités non cochés pourront effectuer leur propre check-in après validation de la liste."));
        const form=element("form","lcdp-acces-invites-form");
        const declaratif=!sortie && etat.majorityDeclarationSupported===true;
        const valider=bouton(sortie?"Valider":"Valider la liste");valider.type="submit";
        let confirmationEnCours=false;
        const attestations=new Set();
        const liste=element("ul","lcdp-acces-instructions");
        const wrapper=element("section","lcdp-wraper-onglets lcdp-wraper-onglets--2");
        wrapper.setAttribute("data-lcdp-wraper-onglets","");
        wrapper.setAttribute("aria-label","Appel des invités");
        const groupes=element("div","lcdp-wraper-onglets__contenu");
        const navigation=element("div","lcdp-wraper-onglets__navigation");
        const onglets=[],panneaux=[];
        navigation.setAttribute("data-lcdp-wraper-onglets-navigation","");
        navigation.setAttribute("role","tablist");
        navigation.setAttribute("aria-label","Catégories des invités");
        function activerOnglet(index,focus=false){
          onglets.forEach((b,i)=>{b.setAttribute("aria-selected",String(i===index));b.tabIndex=i===index?0:-1;panneaux[i].hidden=i!==index;});
          if(focus)onglets[index]?.focus();
        }
        const retour=bouton("Retour",()=>actions.onBack?.());
        if(declaratif){
          const invites=etat.guests || [];
          const groupesInvites=[
            {titre:"Invités majeurs",mineurs:false,invites:invites.filter(g=>g.majeur===true)},
            {titre:"Invités mineurs",mineurs:true,invites:invites.filter(g=>g.majeur!==true)}
          ];
          for(const groupe of groupesInvites){
            const index=onglets.length;
            const key=groupe.mineurs?"mineurs":"majeurs";
            const section=element("section","lcdp-wraper-onglets__panneau");
            const id="lcdp-appel-"+key;
            const tab=element("button","lcdp-wraper-onglets__tab",groupe.titre);
            tab.type="button";tab.id=id+"-tab";
            tab.setAttribute("role","tab");tab.setAttribute("aria-controls",id);
            tab.setAttribute("data-lcdp-onglet",key);
            tab.addEventListener("click",()=>activerOnglet(index));
            tab.addEventListener("keydown",event=>{
              if(!["ArrowLeft","ArrowRight","Home","End"].includes(event.key))return;
              event.preventDefault();
              const suivant=event.key==="Home"?0:event.key==="End"?onglets.length-1:(index+onglets.length+(event.key==="ArrowRight"?1:-1))%onglets.length;
              activerOnglet(suivant,true);
            });
            section.id=id;
            section.setAttribute("role","tabpanel");
            section.setAttribute("aria-labelledby",tab.id);
            section.setAttribute("data-lcdp-panneau-onglet",key);
            const contenu=element("div");
            contenu.setAttribute("data-lcdp-contenu-onglet",key);
            section.appendChild(contenu);
            onglets.push(tab);panneaux.push(section);navigation.appendChild(tab);groupes.appendChild(section);
            if(!groupe.invites.length){
              contenu.appendChild(element("p","lcdp-box-formulaire__note","Aucun invité dans cette liste."));
              continue;
            }
            const tableau=element("table","lcdp-acces-appel-tableau lcdp-table-formulaire");
            tableau.setAttribute("aria-labelledby",tab.id);
            const entete=element("thead"),ligneEntete=element("tr");
            for(const [indexColonne,texte] of (groupe.mineurs?["Invité","Présent","Majeur"]:["Invité","Présent"]).entries()){
              const classe=indexColonne===1?"lcdp-table-formulaire__controle":indexColonne===2?"lcdp-table-formulaire__controle--compact":"";
              const th=element("th",classe,texte);th.scope="col";ligneEntete.appendChild(th);
            }
            entete.appendChild(ligneEntete);tableau.appendChild(entete);
            const corps=element("tbody");tableau.appendChild(corps);
            for(const g of groupe.invites){
              const ligne=element("tr"),identite=element("th","",g.name);identite.scope="row";
              const deja=g.present===true;
              const presence=element("td","lcdp-table-formulaire__controle");
              const switchLabel=element("label","lcdp-box-card-listinvites-oui-non__switch");
              const casePresence=element("input","lcdp-box-card-listinvites-oui-non__switch-input");
              casePresence.type="checkbox";casePresence.name="guest";casePresence.value=g.id;
              casePresence.checked=deja || g.checkedBySponsor===true;casePresence.disabled=deja;
              casePresence.setAttribute("role","switch");casePresence.setAttribute("aria-label","Présence : "+g.name);
              const slider=element("span","lcdp-box-card-listinvites-oui-non__switch-slider");
              slider.setAttribute("aria-hidden","true");switchLabel.append(casePresence,slider);presence.appendChild(switchLabel);
              ligne.append(identite,presence);
              if(groupe.mineurs){
                const majorite=element("td","lcdp-table-formulaire__controle--compact");
                const caseMajeur=element("input","lcdp-table-formulaire__case");caseMajeur.type="checkbox";caseMajeur.name="majorite";caseMajeur.value=g.id;
                caseMajeur.checked=false;caseMajeur.disabled=deja || !casePresence.checked;
                caseMajeur.setAttribute("aria-label","Attester la majorité : "+g.name);
                majorite.appendChild(caseMajeur);ligne.appendChild(majorite);
                casePresence.addEventListener("change",()=>{
                  if(attestations.has(g.id)){casePresence.checked=true;return;}
                  caseMajeur.disabled=deja || !casePresence.checked;
                });
                caseMajeur.addEventListener("change",async()=>{
                  if(attestations.has(g.id)){caseMajeur.checked=true;return;}
                  if(!caseMajeur.checked)return;
                  caseMajeur.checked=false;
                  if(confirmationEnCours || caseMajeur.disabled || !casePresence.checked || deja)return;
                  confirmationEnCours=true;valider.disabled=true;retour.disabled=true;caseMajeur.disabled=true;casePresence.disabled=true;
                  try{
                    const confirme=await actions.onConfirmGuestMajority?.(g.name);
                    if(confirme===true && casePresence.checked && !deja){
                      attestations.add(g.id);
                      caseMajeur.checked=true;
                      caseMajeur.setAttribute("data-lcdp-tooltip", "Attestation confirmée. Enregistrement lors de la validation de la liste.");
                      caseMajeur.setAttribute("aria-label","Majorité attestée à enregistrer : "+g.name);
                    }
                  }catch(e){
                    const erreur=element("p","lcdp-acces-erreur",e.message || "Confirmation indisponible.");
                    erreur.setAttribute("role","alert");form.appendChild(erreur);
                  }finally{
                    const verrouille=attestations.has(g.id);
                    confirmationEnCours=false;valider.disabled=false;retour.disabled=false;
                    casePresence.disabled=deja || verrouille;
                    caseMajeur.disabled=deja || verrouille || !casePresence.checked;
                    if(caseMajeur.isConnected){if(verrouille){form.tabIndex=-1;form.focus({preventScroll:true});}else if(!caseMajeur.disabled)caseMajeur.focus();}
                  }
                });
              }
              corps.appendChild(ligne);
            }
            contenu.appendChild(tableau);
          }
          activerOnglet(0);
        }
        if(!declaratif)(etat.guests || []).forEach(g=>{
          const item=element("li"),label=element("label"),casePresence=element("input");casePresence.type="checkbox";casePresence.value=g.id;casePresence.name="guest";const deja=sortie?g.exited===true:g.present===true;casePresence.checked=sortie?deja:g.checkedBySponsor===true;casePresence.disabled=deja;
          label.append(casePresence,document.createTextNode(" "+g.name+(deja?(sortie?" — sortie déjà confirmée":" — présence déjà confirmée"):"")));item.appendChild(label);liste.appendChild(item);
        });
        if(!(etat.guests || []).length)liste.appendChild(element("li","lcdp-acces-message","Aucun invité enregistré sur cet accès."));
        const defilement=element("div","lcdp-acces-invites-liste");defilement.setAttribute("role","region");defilement.setAttribute("aria-label","Liste des invités");defilement.tabIndex=0;
        if(declaratif){
          defilement.appendChild(groupes);
          wrapper.append(navigation,defilement);
          form.append(wrapper,valider);
        }else{
          defilement.appendChild(liste);
          form.append(defilement,valider);
        }
        form.addEventListener("submit",async event=>{
          event.preventDefault();if(valider.disabled || confirmationEnCours)return;valider.disabled=true;
          try{
            const presents=Array.from(form.querySelectorAll('input[name="guest"]:checked')).filter(i=>!i.disabled || attestations.has(i.value)).map(i=>i.value);
            const majeurs=declaratif?[...attestations].filter(id=>presents.includes(id)):[];
            await actions.onGuestConfirm?.(presents,majeurs);
          }catch(e){const profil=actions.profilErreur?.(e)||"erreur";try{if(actions.notifier)await actions.notifier(e.message,profil);else{const retour=element("p",profil==="information"?"lcdp-acces-message":"lcdp-acces-erreur",e.message);retour.setAttribute("role",profil==="information"?"status":"alert");form.appendChild(retour);}}finally{valider.disabled=false;}}
        });
        root.append(form,retour);return;
      }
      if(etat.screen==="confirmation_done")return;
      if(!sortie && etat.role==="abonne"){
        root.appendChild(bouton("Invités",()=>actions.onGuests?.()));
      }else if(etat.guests?.length){root.appendChild(element("p","lcdp-acces-message","Cochez les invités qui sortent avec vous."));const ouvrirInvites=element("button","lcdp-acces-camera");ouvrirInvites.type="button";ouvrirInvites.setAttribute("aria-label","Valider mes invités");ouvrirInvites.addEventListener("click",()=>actions.onGuests?.());
      const imageInvites=element("img","lcdp-acces-camera-image");imageInvites.alt="";imageInvites.setAttribute("aria-hidden","true");imageInvites.src=typeof global.LCDP_urlObjet==="function"?global.LCDP_urlObjet("/IMAG/BOUTON/controle-invites.webp"):String(global.SITE_CONFIG?.objetBaseUrl || "/OBJET").replace(/\/+$/,"")+"/IMAG/BOUTON/controle-invites.webp";ouvrirInvites.appendChild(imageInvites);root.appendChild(ouvrirInvites);}
      else root.appendChild(bouton("OK",()=>sortie?actions.onGuestConfirm?.([]):actions.onConfirmed?.()));
      if(etat.checkoutEnabled)root.appendChild(bouton("Faire mon check-out",()=>actions.onCheckout?.()));
      if(!sortie && etat.presence)ajouterAlerteParc(root,actions);
      return;
    }
    // Secours CODR : exactement les quatre groupes de quatre lettres utilisés dans Mon compte.
    if(etat.screen==="codr_offer" || etat.screen==="codr_unavailable"){
      const impossible=etat.screen==="codr_unavailable";
      root.appendChild(element("h2","lcdp-acces-parc","Contrôle du verrou fixe"));
      const message=element("p","lcdp-acces-message",etat.message ||
        (impossible?"Le CODR est indisponible. Contactez le club.":"Le code du verrou fixe n’a pas été reconnu après deux vidéos."));
      message.setAttribute("role",etat.profilMessage==="erreur"?"alert":"status");root.appendChild(message);
      if(!impossible){
        root.appendChild(element("p","lcdp-box-formulaire__note","Vous pouvez confirmer votre check-in avec votre code de récupération (CODR). Cette opération est enregistrée comme contrôle de secours."));
        root.appendChild(bouton("Forcer mon check-in",()=>actions.onCodrOpen?.()));
      }
      return;
    }
    if(etat.screen==="codr_entry"){
      root.appendChild(element("h2","lcdp-acces-parc","Check-in de secours par CODR"));
      root.appendChild(element("p","lcdp-box-formulaire__note","Saisissez les quatre groupes de quatre lettres de votre CODR. Le recours à ce code fait l’objet d’une alerte de sécurité."));
      if(Number.isInteger(etat.codrRemaining))root.appendChild(element("p","lcdp-box-formulaire__note","Essais disponibles : "+Math.max(0,etat.codrRemaining)+"."));
      if(etat.message){const info=etat.profilMessage==="information";const retour=element("p",info?"lcdp-acces-message":"lcdp-acces-erreur",etat.message);retour.setAttribute("role",info?"status":"alert");root.appendChild(retour);}
      const form=element("form","lcdp-acces-form");
      const libelle=element("p","lcdp-box-champ-formulaire__label","Code de récupération (CODR)");
      const cases=element("div","lcdp-box-champ-formulaire__code-cases");
      const blocs=[];
      for(let i=0;i<4;i++){
        const champ=element("input");
        champ.type="password";champ.inputMode="text";champ.maxLength=4;
        champ.autocomplete="off";champ.autocapitalize="characters";champ.spellcheck=false;
        champ.setAttribute("aria-label","Mot "+(i+1)+" sur 4");
        champ.addEventListener("input",()=>{
          champ.value=champ.value.toUpperCase().replace(/[^A-Z]/g,"").slice(0,4);
          if(champ.value.length===4 && i<3)blocs[i+1].focus();
        });
        champ.addEventListener("keydown",e=>{if(e.key==="Backspace"&&!champ.value&&i>0)blocs[i-1].focus();});
        blocs.push(champ);cases.appendChild(champ);
      }
      const afficher=element("label","lcdp-box-champ-formulaire__checkbox-line");
      const coche=element("input");coche.type="checkbox";
      const afficherTexte=element("span","", "Afficher la saisie");
      coche.addEventListener("change",()=>blocs.forEach(ch=>ch.type=coche.checked?"text":"password"));
      afficher.append(coche,afficherTexte);
      const valider=bouton("Valider mon check-in");valider.type="submit";
      const note=element("p","lcdp-box-formulaire__note");note.setAttribute("role","alert");
      form.append(libelle,cases,afficher,valider,note);
      form.addEventListener("submit",async event=>{
        event.preventDefault();if(valider.disabled)return;
        const code=blocs.map(ch=>ch.value.trim().toUpperCase()).join("-");
        if(!/^[A-Z]{4}(?:-[A-Z]{4}){3}$/.test(code)){valider.disabled=true;try{if(actions.notifier)await actions.notifier("Saisissez les quatre groupes de quatre lettres.","information");else{note.textContent="Saisissez les quatre groupes de quatre lettres.";note.setAttribute("role","status");}}finally{valider.disabled=false;}return;}
        note.textContent="";valider.disabled=true;
        try{await actions.onCodrSubmit?.(code);}
        catch(error){note.textContent=error?.message||"Validation indisponible.";valider.disabled=false;}
      });
      root.appendChild(form);blocs[0].focus();return;
    }
    if(etat.screen==="capture_error"){
      const info=etat.profilMessage==="information";const message=element("p",info?"lcdp-acces-message":"lcdp-acces-erreur",etat.message || "La capture n’a pas pu être terminée.");message.setAttribute("role",info?"status":"alert");root.appendChild(message);
      root.appendChild(bouton("Réessayer",()=>actions.onRetry?.()));return;
    }
    const erreur=element("p","lcdp-acces-erreur");erreur.setAttribute("role","alert");
    if(etat.reservation){
      const resa=element("section","lcdp-acces-reservation");resa.setAttribute("aria-label",etat.role==="invite"?"Votre invitation":"Votre réservation");
      resa.appendChild(element("h2","lcdp-acces-parc",etat.reservation.parkName));
      const debut=new Date(etat.reservation.startsAt || NaN),fin=new Date(etat.reservation.endsAt || etat.endAt || NaN);
      const formatHeure=date=>{
        if(Number.isNaN(date.getTime()))return null;
        const parties=new Intl.DateTimeFormat("fr-FR",{timeZone:"Europe/Paris",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(date);
        const h=parties.find(p=>p.type==="hour").value,m=parties.find(p=>p.type==="minute").value;
        return Number(h)+" h"+(m==="00"?"":" "+m);
      };
      const hDebut=formatHeure(debut),hFin=formatHeure(fin);
      const jour=new Intl.DateTimeFormat("fr-FR",{timeZone:"Europe/Paris",day:"numeric",month:"long",year:"numeric"});
      const autreJour=hDebut && hFin && jour.format(debut)!==jour.format(fin);
      const horaires=(hDebut || "Début indisponible")+" – "+(hFin || "Fin non renseignée")+(autreJour?" ("+jour.format(fin)+")":"");
      resa.appendChild(element("p","lcdp-acces-heure",horaires));
      // Un bloc de reservations consecutives reste un seul parcours Ma cle.
      // Le serveur renvoie la fin effective du droit (avec tolerance de sortie).
      const finDroit=new Date(etat.endAt || NaN);
      if(Number.isFinite(fin.getTime()) &&
         Number.isFinite(finDroit.getTime()) && finDroit.getTime()>fin.getTime()+15*60*1000){
        resa.appendChild(element("p","lcdp-acces-heure",
          "Plages consécutives : accès continu jusqu’à "+formatHeure(finDroit)));
      }
      const n=etat.reservation.guestCount;
      resa.appendChild(element("p","lcdp-acces-invites",Number.isInteger(n)?n+" invité"+(n===1?"":"s"):"Nombre d’invités indisponible"));root.appendChild(resa);
    }
    if(etat.screen==="camera_ready"){
      const ol=element("ol","lcdp-acces-instructions");
      [...(etat.hasBracelet===false?[]:[etat.action==="checkout"?"Préparez votre témoin.":"Allumez votre témoin."]),"Allumez le verrou fixe.","Préparez-vous à filmer.","Lancez la caméra et suivez les indications de l’application."].forEach(t=>ol.appendChild(element("li","",t)));
      root.appendChild(ol);
      const camera=element("button","lcdp-acces-camera");camera.type="button";camera.disabled=etat.cameraEnabled!==true;camera.addEventListener("click",()=>actions.onCamera?.());camera.setAttribute("aria-label","Contrôle d’accès");
      const image=element("img","lcdp-acces-camera-image");
      image.src=typeof global.LCDP_urlObjet === "function"
        ? global.LCDP_urlObjet("/IMAG/BOUTON/controle-acces.webp")
        : String(global.SITE_CONFIG?.objetBaseUrl || "/OBJET").replace(/\/+$/,"")+"/IMAG/BOUTON/controle-acces.webp";
      image.alt="";image.setAttribute("aria-hidden","true");camera.appendChild(image);
      const bas=element("div","lcdp-acces-bas");bas.appendChild(camera);root.appendChild(bas);return;
    }
    if(etat.screen==="guest_pending" || etat.screen==="guest_waiting_control"){
      const texte=etat.screen==="guest_pending"?"Vous êtes invité(e). Le check-in de votre parrain est attendu.":"Vous êtes invité(e). Votre parrain doit valider sa liste d’invités avant votre check-in.";
      const message=element("p","lcdp-acces-message",texte);message.setAttribute("role","status");root.appendChild(message);return;
    }
    if(etat.screen==="presence" && etat.presence?.image){ajouterImagePresence(root,etat.presence);
      if(etat.role==="abonne")root.appendChild(bouton("Invités",()=>actions.onGuests?.()));
      root.appendChild(bouton("Faire mon check-out",()=>actions.onCheckout?.()));ajouterEtatDesLieux(root,actions);ajouterAlerteParc(root,actions);return;}
    if(etat.screen==="presence"){
      const indicateur=etat.indicator;
      if(!indicateur || !["active","overstay"].includes(indicateur.state))throw new Error("Indicateur de présence non autorisé.");
      const zone=element("div","lcdp-acces-presence");
      if(indicateur.imageUrl){
        const url=new URL(indicateur.imageUrl,global.location.href);if(url.protocol!=="https:")throw new Error("Image de présence invalide.");
        const img=element("img");img.src=url.href;img.alt=indicateur.label;zone.appendChild(img);
      }else{
        // En attendant les images définitives : couleur explicitement fournie par le serveur.
        if(!/^#[0-9a-f]{6}$/i.test(indicateur.color||""))throw new Error("Couleur de présence invalide.");
        zone.style.backgroundColor=indicateur.color;zone.appendChild(element("p","",indicateur.label));
      }
      zone.setAttribute("role","status");root.appendChild(zone);
      if(etat.role==="abonne")root.appendChild(bouton("Invités",()=>actions.onGuests?.()));
      root.appendChild(bouton("Faire mon check-out",()=>actions.onCheckout?.()));
      ajouterEtatDesLieux(root,actions);
      ajouterAlerteParc(root,actions);
      return;
    }
    if(etat.screen==="denied"){
      const lightbox=element("section","lcdp-acces-lightbox");lightbox.setAttribute("role","alertdialog");lightbox.setAttribute("aria-modal","true");lightbox.setAttribute("aria-label","Accès refusé");
      const contenu=element("div","lcdp-acces-lightbox-contenu");
      contenu.appendChild(element("p","lcdp-acces-refus","Vous n’êtes pas reconnu. Votre accès est refusé."));
      const ok=bouton("OK",()=>actions.onHome?.());const debloquer=bouton("Débloquer ma clé");debloquer.disabled=true;
      contenu.append(ok,debloquer);lightbox.appendChild(contenu);root.appendChild(lightbox);return;
    }
    root.appendChild(element("p","lcdp-acces-message","Le contrôle d’accès est momentanément indisponible."));
  }
  function ajouterImagePresence(root,presence){
    const image=element("img","lcdp-presence-image");
    const fichier="presence_fond_"+presence.image.names[0]+"_cercle_"+presence.image.names[1]+"_cle_"+presence.image.names[2]+".webp";
    const chemin="/IMAG/PRESENCE/"+fichier;
    image.src=typeof global.LCDP_urlObjet==="function"?global.LCDP_urlObjet(chemin):"/OBJET"+chemin;
    image.alt="Présence autorisée — "+presence.image.names.join(", ");
    image.addEventListener("error",()=>{image.hidden=true;root.appendChild(element("p","lcdp-acces-message","Présence autorisée. Le visuel est momentanément indisponible."));},{once:true});
    root.appendChild(image);
  }
  async function filmer(root,options) {
    if(options.boxSeconds!==4 || ![0,6].includes(options.selfieSeconds) || (options.selfieSeconds===6 && options.braceletAtSeconds!==3))throw Error("Paramètres de capture invalides. Rechargez Ma clé.");
    if(!navigator.mediaDevices?.getUserMedia || !global.MediaRecorder)throw Error("Ce navigateur ne permet pas l’enregistrement vidéo. Utilisez un navigateur compatible en HTTPS.");
    const canvas=document.createElement("canvas");canvas.width=720;canvas.height=960;
    if(typeof canvas.captureStream!=="function")throw Error("L’enregistrement avec changement de caméra n’est pas disponible sur ce navigateur.");
    const ctx=canvas.getContext("2d");
    root.replaceChildren();
    const titre=element("h1","lcdp-acces-titre",options.action==="checkout"?"CONTRÔLE DE SORTIE":"CONTRÔLE D’ACCÈS");
    const instruction=element("p","lcdp-acces-message","Ouverture de la caméra…");instruction.setAttribute("role","status");
    const video=element("video","lcdp-acces-video");video.autoplay=true;video.muted=true;video.playsInline=true;video.setAttribute("playsinline","");
    const compte=element("p","lcdp-acces-message");compte.setAttribute("role","timer");
    const switcher=bouton("Passer au visage");switcher.hidden=true;
    // Le serveur conserve une vidéo unique (4 s boîtier + 6 s caméra frontale).
    // La partie frontale se déroule en deux étapes visibles : visage, puis bracelet.
    const troisEtapes=options.selfieSeconds>0 && options.showBraceletPrompt===true;
    const nombreEtapes=options.selfieSeconds===0?1:(troisEtapes?3:2);
    const dureeVisage=troisEtapes?options.braceletAtSeconds:options.selfieSeconds;
    const dureeBracelet=troisEtapes?options.selfieSeconds-dureeVisage:0;
    root.append(titre,instruction,video,compte,switcher);
    let stream=null,sortie=null,recorder=null,raf=null,closed=false,cameraPrete=false,abortError=null,taille=0;
    const morceaux=[];const MAX=20*1024*1024;
    function verifier(){if(abortError)throw abortError;if(closed)throw Error("Capture interrompue. Recommencez la séquence.");}
    function interrompre(){abortError=Error("Capture interrompue. Recommencez la séquence sans quitter l’application.");stream?.getTracks().forEach(t=>t.stop());if(recorder?.state==="recording")recorder.stop();}
    function visibilite(){if(document.visibilityState==="hidden")interrompre();}
    const attente=ms=>new Promise(resolve=>setTimeout(resolve,ms));
    async function ouvrirCamera(mode){
      cameraPrete=false;stream?.getTracks().forEach(t=>t.stop());video.srcObject=null;
      const obtenu=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:mode},width:{ideal:720},height:{ideal:960}},audio:false});
      if(closed || abortError){obtenu.getTracks().forEach(t=>t.stop());verifier();}
      stream=obtenu;video.srcObject=stream;await video.play();
      const debut=performance.now();while(!video.videoWidth){verifier();if(performance.now()-debut>10000)throw Error("La caméra ne fournit pas d’image.");await attente(50);}
      const face=stream.getVideoTracks()[0]?.getSettings?.().facingMode;
      if(face && face!==mode)throw Error("La caméra demandée n’est pas disponible sur cet appareil.");
      cameraPrete=true;
      video.style.transform=mode==="user"?"scaleX(-1)":"none";
    }
    function dessiner(){
      if(closed)return;
      ctx.fillStyle="#000";ctx.fillRect(0,0,canvas.width,canvas.height);
      if(cameraPrete && video.videoWidth){const ratio=Math.min(canvas.width/video.videoWidth,canvas.height/video.videoHeight);const w=video.videoWidth*ratio,h=video.videoHeight*ratio;ctx.drawImage(video,(canvas.width-w)/2,(canvas.height-h)/2,w,h);}
      raf=requestAnimationFrame(dessiner);
    }
    async function minuter(secondes,numeroEtape){
      const debut=performance.now();
      while(performance.now()-debut<secondes*1000){
        verifier();
        const ecoule=(performance.now()-debut)/1000;
        compte.textContent="Séquence "+numeroEtape+"/"+nombreEtapes+" — "+Math.max(1,Math.ceil(secondes-ecoule))+" s";
        await attente(100);
      }
      verifier();compte.textContent="";
    }
    document.addEventListener("visibilitychange",visibilite);global.addEventListener("pagehide",interrompre);
    try {
      await ouvrirCamera("environment");verifier();dessiner();
      sortie=canvas.captureStream(24);
      const mime=["video/mp4","video/webm;codecs=vp8","video/webm"].find(t=>MediaRecorder.isTypeSupported(t));
      if(!mime)throw Error("Aucun format vidéo compatible n’est disponible.");
      recorder=new MediaRecorder(sortie,{mimeType:mime,videoBitsPerSecond:1500000});
      let resolveStop,rejectStop;
      const stopPromise=new Promise((resolve,reject)=>{resolveStop=resolve;rejectStop=reject;});
      stopPromise.catch(()=>{});
      recorder.ondataavailable=e=>{if(e.data.size){taille+=e.data.size;if(taille>MAX){interrompre();return;}morceaux.push(e.data);}};
      recorder.onerror=()=>{abortError=Error("L’enregistrement vidéo a échoué.");rejectStop(abortError);};
      recorder.onstop=resolveStop;recorder.start(500);
      instruction.textContent="Filmez le code du verrou fixe.";
      await minuter(options.boxSeconds,1);
      if(options.selfieSeconds>0){
      instruction.textContent="";instruction.hidden=true;switcher.hidden=false;
      await new Promise((resolve,reject)=>{
        const debut=performance.now();
        const timer=setInterval(()=>{if(abortError || performance.now()-debut>30000){clearInterval(timer);switcher.onclick=null;reject(abortError || Error("Le passage en mode selfie a pris trop de temps. Recommencez."));}},100);
        switcher.onclick=()=>{clearInterval(timer);switcher.onclick=null;resolve();};
      });
      verifier();switcher.hidden=true;instruction.hidden=false;instruction.textContent="Ouverture de la caméra frontale…";
      await ouvrirCamera("user");verifier();
      instruction.textContent="Filmez votre visage.";
      await minuter(dureeVisage,2);
      if(dureeBracelet>0){
        instruction.textContent="Présentez votre témoin devant la caméra.";
        await minuter(dureeBracelet,3);
      }
      }
      if(recorder.state!=="recording")throw Error("L’enregistrement s’est interrompu.");
      recorder.stop();await stopPromise;verifier();
      if(taille>MAX)throw Error("La vidéo est trop volumineuse. Recommencez.");
      const blob=new Blob(morceaux,{type:mime.split(";")[0]});if(!blob.size)throw Error("La vidéo est vide.");
      return blob;
    } finally {
      closed=true;cameraPrete=false;if(raf!==null)cancelAnimationFrame(raf);
      stream?.getTracks().forEach(t=>t.stop());sortie?.getTracks().forEach(t=>t.stop());
      if(recorder?.state==="recording")recorder.stop();video.srcObject=null;
      document.removeEventListener("visibilitychange",visibilite);global.removeEventListener("pagehide",interrompre);
    }
  }
  // V2 : un fichier par séquence, sans changement de caméra pendant l'enregistrement.
  async function filmerSequence(root,{type,seconds,number=1,total=1,action="checkin"}={}){
    if(!["verrou","visage","temoin"].includes(type)||!Number.isInteger(seconds)||seconds<3||seconds>15)
      throw Error("Séquence vidéo invalide.");
    if(!navigator.mediaDevices?.getUserMedia || !global.MediaRecorder)
      throw Error("Ce navigateur ne permet pas l’enregistrement vidéo.");
    const libelles={verrou:"Filmez le code du verrou fixe.",visage:"Filmez votre visage.",temoin:"Présentez votre témoin devant la caméra."};
    const face=type==="verrou"?"environment":"user";
    root.replaceChildren();
    root.appendChild(element("h1","lcdp-acces-titre",action==="checkout"?"CONTRÔLE DE SORTIE":"CONTRÔLE D’ACCÈS"));
    const consigne=element("p","lcdp-acces-message","Ouverture de la caméra…");consigne.setAttribute("role","status");
    const video=element("video","lcdp-acces-video");video.autoplay=true;video.muted=true;video.playsInline=true;video.setAttribute("playsinline","");
    if(face==="user")video.style.transform="scaleX(-1)";
    const compteur=element("p","lcdp-acces-message");compteur.setAttribute("role","timer");
    root.append(consigne,video,compteur);
    let stream=null,recorder=null,erreur=null,octets=0;
    const morceaux=[],MAX=20*1024*1024;
    const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
    const interrompre=()=>{erreur=Error("Capture interrompue. Recommencez cette séquence.");if(recorder?.state==="recording")recorder.stop();};
    const visibilite=()=>{if(document.visibilityState==="hidden")interrompre();};
    document.addEventListener("visibilitychange",visibilite);
    global.addEventListener("pagehide",interrompre);
    try{
      stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:face},width:{ideal:720},height:{ideal:960}},audio:false});
      if(erreur)throw erreur;
      video.srcObject=stream;
      await video.play();
      const debutImage=performance.now();
      while(!video.videoWidth){if(erreur)throw erreur;if(performance.now()-debutImage>10000)throw Error("La caméra ne fournit pas d’image.");await pause(50);}
      const mode=stream.getVideoTracks()[0]?.getSettings?.().facingMode;
      if(mode&&mode!==face)throw Error("La caméra demandée n’est pas disponible.");
      const mime=["video/mp4","video/webm;codecs=vp8","video/webm"].find(t=>MediaRecorder.isTypeSupported(t));
      if(!mime)throw Error("Format vidéo incompatible.");
      recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:1500000});
      let fin,rejet;
      const stop=new Promise((resolve,reject)=>{fin=resolve;rejet=reject;});stop.catch(()=>{});
      recorder.ondataavailable=e=>{if(e.data.size){octets+=e.data.size;if(octets>MAX){erreur=Error("Vidéo trop volumineuse.");if(recorder.state==="recording")recorder.stop();}else morceaux.push(e.data);}};
      recorder.onerror=()=>{erreur=Error("L’enregistrement vidéo a échoué.");rejet(erreur);};
      recorder.onstop=fin;
      recorder.start(500);
      consigne.textContent=libelles[type];
      const debut=performance.now();
      while(performance.now()-debut<seconds*1000){
        if(erreur)throw erreur;
        compteur.textContent="Séquence "+number+"/"+total+" — "+Math.max(1,Math.ceil(seconds-(performance.now()-debut)/1000))+" s";
        await pause(100);
      }
      if(erreur)throw erreur;
      if(recorder.state!=="recording")throw Error("L’enregistrement s’est interrompu.");
      recorder.stop();await stop;
      if(erreur)throw erreur;
      if(octets>MAX)throw Error("La vidéo est trop volumineuse.");
      const blob=new Blob(morceaux,{type:mime.split(";")[0]});
      if(!blob.size)throw Error("La vidéo est vide.");
      return blob;
    }finally{
      if(recorder?.state==="recording")recorder.stop();
      stream?.getTracks().forEach(track=>track.stop());
      video.srcObject=null;
      document.removeEventListener("visibilitychange",visibilite);
      global.removeEventListener("pagehide",interrompre);
    }
  }
  global.LCDP_ControleAccesUI={render,filmer,filmerSequence};
})(window);
