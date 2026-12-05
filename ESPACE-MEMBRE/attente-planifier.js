/* Adaptateur PLANIFIER vers le masque commun d'ouverture. */
(() => {
  'use strict';
  if(window.LCDP_ATTENTE_PLANIFIER)return;
  function commencer(libelle='Chargement en cours',{minimumMs=500,bloquerInteractions=false}={}){
    const controle=window.LCDP_controleOuverture;
    if(!controle)throw new Error('Contrôleur d’ouverture indisponible.');
    const depart=performance.now(),retirer=controle.commencerDestination(libelle,{bloquerInteractions});
    let fin=null;
    return ()=>fin||(fin=new Promise(resolve=>{
      const delai=Math.max(0,minimumMs-(performance.now()-depart));
      const clore=()=>{retirer();resolve();};
      if(delai)window.setTimeout(clore,delai);else clore();
    }));
  }
  async function pendant(operation,libelle){const terminer=commencer(libelle);try{return await operation();}finally{await terminer();}}
  window.LCDP_ATTENTE_PLANIFIER=Object.freeze({commencer,pendant});
})();
