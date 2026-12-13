(() => {
  "use strict";
  // Objet spécifique : géométrie SVG, sans feuille de style ni dépendance.
  const NS = "http://www.w3.org/2000/svg";
  function element(nom, attributs = {}, texte) {
    const el = document.createElementNS(NS, nom);
    for (const [cle, valeur] of Object.entries(attributs)) el.setAttribute(cle, String(valeur));
    if (texte !== undefined) el.textContent = texte;
    return el;
  }
  function rendre(hote, { valeurs, selection, choisir, unite = "" }) {
    if (!Array.isArray(valeurs) || !valeurs.length ||
        valeurs.some(v => !Number.isSafeInteger(v.nombre) || v.nombre < 0)) {
      throw Error("Valeurs du graphique non conformes.");
    }
    const largeur = Math.max(310, Math.round(hote.clientWidth || 640));
    const hauteur = 180, gauche = 24, droite = 4, haut = 12, bas = 153;
    const pas = (largeur - gauche - droite) / valeurs.length;
    const maximum = Math.max(1, ...valeurs.map(v => v.nombre));
    const intervalle = Math.max(1, Math.ceil(maximum / 5));
    const svg = element("svg", {width:"100%", viewBox:"0 0 "+largeur+" "+hauteur,
      role:"group", "aria-label":"Graphique journalier : "+unite});
    const niveaux = new Set([0, maximum]);
    for (let n=intervalle; n<maximum; n+=intervalle) niveaux.add(n);
    for (const n of [...niveaux].sort((a,b)=>a-b)) {
      const y=bas-(bas-haut)*n/maximum;
      svg.append(element("line",{x1:gauche,y1:y,x2:largeur-droite,y2:y,stroke:"currentColor","stroke-opacity":n===0?0.65:0.18}),
        element("text",{x:gauche-4,y:y+3,"text-anchor":"end","font-size":9,fill:"currentColor"},n));
    }
    valeurs.forEach((v,i)=>{
      const x=gauche+i*pas, h=(bas-haut)*v.nombre/maximum, active=v.cle===selection;
      const libelle=v.libelle+" : "+v.nombre+" "+unite;
      const groupe=element("g",{role:"button",tabindex:0,"aria-label":libelle,"aria-pressed":String(active)});
      groupe.append(element("title",{},libelle));
      groupe.append(element("rect",{x:x+pas*0.16,y:bas-h,width:pas*0.68,height:h,fill:"currentColor","fill-opacity":active?1:0.55}));
      if(active) groupe.append(element("line",{x1:x+1,x2:x+pas-1,y1:bas+16,y2:bas+16,stroke:"currentColor","stroke-width":2}));
      groupe.append(element("text",{x:x+pas/2,y:bas+12,"text-anchor":"middle","font-size":Math.min(11,pas*0.55),fill:"currentColor","font-weight":active?"bold":"normal"},v.jour));
      // Toute la colonne est cliquable, y compris les journées à zéro.
      groupe.append(element("rect",{x,y:haut,width:pas,height:hauteur-haut,fill:"transparent"}));
      groupe.addEventListener("click",()=>choisir(v.cle));
      groupe.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();choisir(v.cle);}});
      svg.append(groupe);
    });
    hote.replaceChildren(svg);
  }
  window.LCDP_BarChart = Object.freeze({rendre});
})();
