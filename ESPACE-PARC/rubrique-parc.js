(() => {
  "use strict";
  const nav = window.LCDP_navigationParc;
  const type = document.body.dataset.lcdpRubriqueParc;
  const statut = document.getElementById("lcdp-rubrique-parc-statut");
  async function demarrer() {
    if (!nav?.endpoint || !Object.hasOwn(nav.rubriques, type)) throw Error("Rubrique Parc indisponible.");
    const r = await fetch(nav.endpoint + "/session", {credentials:"include",cache:"no-store",headers:{Accept:"application/json"},signal:AbortSignal.timeout(15000)});
    if (r.status === 401 || r.status === 403) {nav.rediriger();return;}
    const session = await r.json().catch(() => null);
    if (!r.ok || session?.success !== true || !(session.idresp || session.id) || !Array.isArray(session.parcs)) throw Error("Session Parc indisponible.");
    await Promise.all([nav.bandeau(session), nav.footer()]);
    const ids = new URLSearchParams(location.search).getAll("idparc");
    const parc = ids.length === 1 ? session.parcs.find(p => p.idparc === ids[0]) : null;
    if (!parc) throw Error("Parc non défini ou non accessible.");
    document.getElementById("lcdp-rubrique-parc-nom").textContent = String(parc.nom || "").trim() || "Parc non défini";
    const retour=document.getElementById("lcdp-rubrique-parc-retour");
    retour.href=nav.urlRubrique("parc",parc.idparc);
    retour.setAttribute("data-lcdp-retour","");
    document.title = nav.rubriques[type] + " – " + parc.nom + " - La Clé du Parc";
    document.getElementById("lcdp-rubrique-parc-contenu").hidden = false;
    statut.hidden = true;
  }
  demarrer().catch(e => {statut.textContent = e.message || "Rubrique Parc indisponible.";}).finally(() => window.LCDP_terminerAttentePageMembre?.());
})();
