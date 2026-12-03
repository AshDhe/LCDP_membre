/* Navigation du conteneur commande : source UI, distincte de la nature métier.
 * Les destinations sont fermées et ne proviennent jamais d'une URL arbitraire.
 * Aucun droit, montant ou statut de paiement n'est porté par ce mécanisme. */
(() => {
  'use strict';
  const cfg=window.SITE_CONFIG||{};
  const sources=new Set(['boutique','membre-bienfaiteur','abonnement','tabloabo','mon-compte','mes-acces','accueil-public','accueil-membre','planifier','accessoires-acces','accessoires-cadeau']);
  const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const cle=id=>'lcdp_origine_commande_v1:'+id;
  const urlM=p=>typeof cfg.membreUrl==='function'?cfg.membreUrl(p):String(cfg.membreBaseUrl||cfg.MEMBRE_BASE||'').replace(/\/+$/,'')+p;
  const urlP=p=>typeof cfg.publicUrl==='function'?cfg.publicUrl(p):String(cfg.publicBaseUrl||cfg.PUBLIC_BASE||'').replace(/\/+$/,'')+p;
  function normaliser(d){
    if(!d||!sources.has(d.origine))return null;
    const r={origine:d.origine,vue:['dfa','versement','abonnement'].includes(d.vue)?d.vue:''};
    if(r.origine==='planifier'){
      const c=d.planning||{};
      if(Number.isInteger(c.annee)&&c.annee>=2000&&c.annee<=2100&&Number.isInteger(c.mois)&&c.mois>=1&&c.mois<=12){
        r.planning={annee:c.annee,mois:c.mois,idparc:String(c.idparc||'').slice(0,100),departement:String(c.departement||'').slice(0,4)};
      }
    }
    return r;
  }
  function lire(){
    const p=new URLSearchParams(location.search);
    const explicite=normaliser({origine:p.get('origine'),vue:p.get('vue'),planning:{annee:Number(p.get('anneeOrigine')),mois:Number(p.get('moisOrigine')),idparc:p.get('parcOrigine'),departement:p.get('departementOrigine')}});
    if(explicite)return explicite;
    const planning=window.history.state?.lcdpOriginePlanningCommande;
    if(planning)return normaliser({origine:'planifier',planning});
    const id=p.get('idpanier')||p.get('iddfa');
    if(uuid.test(id||''))try{return normaliser(JSON.parse(sessionStorage.getItem(cle(id))||'null'));}catch(_){}
    return null;
  }
  function transmettre(destination,source=lire()){
    const u=new URL(destination,location.href),m=new URL(urlM('/ESPACE-MEMBRE/reserver-membre.html'));
    // Ne jamais transmettre de contexte à un prestataire externe.
    if(u.origin!==m.origin||!u.pathname.startsWith(m.pathname.slice(0,m.pathname.lastIndexOf('/')+1)))return u.href;
    const d=normaliser(source);
    if(!d)return u.href;
    u.searchParams.set('origine',d.origine);
    if(d.vue)u.searchParams.set('vue',d.vue);
    if(d.planning){
      u.searchParams.set('anneeOrigine',d.planning.annee);
      u.searchParams.set('moisOrigine',d.planning.mois);
      if(d.planning.idparc)u.searchParams.set('parcOrigine',d.planning.idparc);
      if(d.planning.departement)u.searchParams.set('departementOrigine',d.planning.departement);
    }
    const id=u.searchParams.get('idpanier')||u.searchParams.get('iddfa');
    if(uuid.test(id||''))try{sessionStorage.setItem(cle(id),JSON.stringify(d));}catch(_){}
    return u.href;
  }
  function destination(source=lire()){
    const d=normaliser(source);if(!d)return null;
    switch(d.origine){
      case 'membre-bienfaiteur':return urlP('/ESPACE-PUBLIC/membre-bienfaiteur.html');
      case 'boutique':return urlP('/ESPACE-PUBLIC/boutique.html?retour='+(d.vue==='versement'?'dfa':d.vue==='dfa'?'bienfaiteur':'abonnement')+'#'+(d.vue==='versement'||d.vue==='dfa'?'dfa':'abonnement'));
      case 'abonnement':return urlM('/ESPACE-MEMBRE/abonnement-membre.html#'+(d.vue==='dfa'?'lcdp-devenir-bienfaiteur':'lcdp-demarrer-abonnement'));
      case 'tabloabo':return urlM('/ESPACE-MEMBRE/abonnement-membre.html#lcdp-afficher-tableaux-abonnements');
      case 'mon-compte':return urlM('/ESPACE-MEMBRE/mes-informations.html#lcdp-compte-abonnement');
      case 'mes-acces':return urlM('/ESPACE-MEMBRE/planning-membre.html');
      case 'accueil-public':return urlP('/ESPACE-PUBLIC/accueil-public.html');
      case 'accueil-membre':return urlM('/ESPACE-MEMBRE/accueil-membre.html');
      case 'accessoires-acces':return urlM('/ESPACE-MEMBRE/accessoires-acces.html');
      case 'accessoires-cadeau':return urlM('/ESPACE-MEMBRE/accessoires-cadeau.html');
      case 'planifier':return d.planning?transmettre(urlM('/ESPACE-MEMBRE/reserver-membre.html?reprise=commande'),d):urlM('/ESPACE-MEMBRE/reserver-membre.html');
    }
    return null;
  }
  function quitter(source=lire()){const u=destination(source);if(!u)return false;location.replace(u);return true;}
  function rafraichissement(){return performance.getEntriesByType?.('navigation')?.[0]?.type==='reload';}
  // Verrou de navigation de l'application, indépendant du panier et du paiement.
  // Les slots restent visibles : inert neutralise les clics et le focus, y compris
  // pour les fragments chargés ultérieurement dans le bandeau et le footer.
  const navigationGenerale="#lcdp-bandeau-slot,#lcdp-footer-slot";
  let verrouActif=false,etatSlots=new Map(),etatHistorique=null;
  function neutraliserNavigation(){
    for(const slot of document.querySelectorAll(navigationGenerale)){
      if(!etatSlots.has(slot))etatSlots.set(slot,slot.inert);
      slot.inert=true;
    }
  }
  function bloquerNavigation(event){
    if(!verrouActif)return;
    const element=event.target?.closest?.(navigationGenerale);
    if(element){event.preventDefault();event.stopImmediatePropagation();}
  }
  function bloquerEchap(event){
    if(!verrouActif||event.key!=="Escape")return;
    event.preventDefault();event.stopImmediatePropagation();
  }
  function garderHistorique(){
    if(!verrouActif)return;
    // Le navigateur reste libre de fermer son onglet ou de recharger la page.
    // Dans le document courant, Retour/Avance ne constitue pas une action métier.
    history.pushState({...etatHistorique,...history.state,lcdpCommandeVerrou:true},"",location.href);
  }
  function verrouiller(){
    if(verrouActif){neutraliserNavigation();return;}
    verrouActif=true;
    neutraliserNavigation();
    etatHistorique={...history.state};
    document.addEventListener("click",bloquerNavigation,true);
    document.addEventListener("auxclick",bloquerNavigation,true);
    window.addEventListener("keydown",bloquerEchap,true);
    window.addEventListener("popstate",garderHistorique);
    if(!history.state?.lcdpCommandeVerrou)
      history.pushState({...history.state,lcdpCommandeVerrou:true},"",location.href);
  }
  function deverrouiller(){
    if(!verrouActif)return;
    verrouActif=false;
    for(const [slot,inert] of etatSlots)slot.inert=inert;
    etatSlots.clear();
    document.removeEventListener("click",bloquerNavigation,true);
    document.removeEventListener("auxclick",bloquerNavigation,true);
    window.removeEventListener("keydown",bloquerEchap,true);
    window.removeEventListener("popstate",garderHistorique);
    const etat={...history.state};delete etat.lcdpCommandeVerrou;
    history.replaceState(etat,"",location.href);
    etatHistorique=null;
  }
  window.LCDP_origineCommande=Object.freeze({lire,transmettre,destination,quitter,rafraichissement,verrouiller,deverrouiller});
})();