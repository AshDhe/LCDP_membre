/* PLANIFIER — gestionnaire unique d'attente pour les traitements asynchrones.
 * Les opérations métier et les dialogues restent propriétaires de leur cycle de vie.
 */
(() => {
  'use strict';
  if (window.LCDP_ATTENTE_PLANIFIER) return;
  const operations = new Map();
  let masque = null;
  let numero = 0;
  let verrou = null;
  const MINIMUM_MS = 500;
  function actualiser() {
    const bloquer = [...operations.values()].some(operation => operation.bloquerInteractions);
    if (bloquer && !verrou) {
      const wrapper = document.querySelector(".lcdp-site-page.lcdp-app-wrapper");
      if (wrapper) {
        verrou = { wrapper, inert: wrapper.inert };
        wrapper.inert = true;
      }
    } else if (!bloquer && verrou) {
      verrou.wrapper.inert = verrou.inert;
      verrou = null;
    }
    if (!operations.size) { masque?.remove(); masque = null; return; }
    if (!masque) {
      masque = document.createElement('div');
      masque.className = 'lcdp-planifier-partage-attente lcdp-attente-plein-ecran';
      masque.setAttribute('role', 'status');
      masque.setAttribute('aria-live', 'polite');
      const roue = document.createElement('div');
      roue.className = 'lcdp-loading-spinner';
      roue.setAttribute('aria-hidden', 'true');
      roue.innerHTML = `<svg class="lcdp-loading-spinner__track" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="16" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"></circle></svg><svg class="lcdp-loading-spinner__arc" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="16" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-dasharray="100" stroke-dashoffset="75"></circle></svg><span class="lcdp-loading-spinner__dot"></span>`;
      masque.append(roue);
      document.body.append(masque);
    }
    masque.setAttribute('aria-label', [...operations.values()].at(-1).libelle);
  }
  function commencer(libelle = 'Chargement en cours', {minimumMs = MINIMUM_MS, bloquerInteractions = false} = {}) {
    const id = ++numero;
    const depart = performance.now();
    operations.set(id, { libelle, bloquerInteractions });
    actualiser();
    let fin = null;
    return function terminer() {
      if (fin) return fin;
      fin = new Promise(resolve => {
        const delai = Math.max(0, minimumMs - (performance.now() - depart));
        const retirer = () => {
          operations.delete(id);
          actualiser();
          resolve();
        };
        if (delai === 0) retirer();
        else window.setTimeout(retirer, delai);
      });
      return fin;
    };
  }
  async function pendant(operation, libelle) {
    const terminer = commencer(libelle);
    try { return await operation(); }
    finally { await terminer(); }
  }
  window.LCDP_ATTENTE_PLANIFIER = Object.freeze({ commencer, pendant });
})();
