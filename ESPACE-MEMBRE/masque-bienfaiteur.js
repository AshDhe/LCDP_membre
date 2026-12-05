/* Prévisualisation statique : aucune requête ni écriture métier. */
(() => {
  'use strict';
  const cases=[...document.querySelectorAll('.lcdp-commande-confirmations input[type="checkbox"]')];
  const commander=document.querySelector('[data-lcdp-dialogue-action="confirmer"]');
  const annuler=document.querySelector('[data-lcdp-dialogue-action="annuler"]');
  const indication=document.querySelector('.lcdp-commande-indication');
  const actualiser=()=>{commander.disabled=!cases.every(c=>c.checked);indication.hidden=!commander.disabled;indication.firstElementChild.textContent=commander.disabled?'Vous devez accepter toutes les confirmations.':'';};
  cases.forEach(c=>c.addEventListener('change',actualiser));
  commander.addEventListener('click',()=>{indication.firstElementChild.textContent='Prévisualisation : aucune commande réelle enregistrée.';indication.hidden=false;});
  annuler.addEventListener('click',()=>{cases.forEach(c=>c.checked=true);actualiser();});
  document.querySelectorAll('[data-masque-action]').forEach(b=>b.addEventListener('click',()=>{indication.firstElementChild.textContent='Prévisualisation : données fictives, aucune modification réelle.';indication.hidden=false;}));
  actualiser();
})();