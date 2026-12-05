(() => {
  "use strict";

  function refus(message, code) {
    return Object.assign(new Error(message), { code, profil: "information" });
  }

  // Les deux portes d'entrée utilisent la même réponse du Worker, sans
  // assimiler une habilitation absente à une autorisation.
  async function verifierOuverture(lireDuoActif) {
    const data = await lireDuoActif();
    if (data?.habilitation?.eligible !== true) {
      if (data?.habilitation?.eligible !== false) {
        throw new Error("Impossible de vérifier votre habilitation DUO ACTIF. Veuillez réessayer.");
      }
      if (data.habilitation.reason === "majority_required") {
        throw refus("Duo Actif nécessite une majorité attestée ou vérifiée.", "DUO_MAJORITE");
      }
      throw refus("Pour utiliser Duo Actif, vous devez avoir déjà effectué un accès complet en tant qu'invité : check-in, présence et check-out avec Ma Clé.", "DUO_HABILITATION");
    }

    const controle = window.LCDP_controleCommande;
    if (!controle?.lireIndex || !controle?.situation) {
      throw new Error("Contrôle du compte indisponible.");
    }
    const compte = await controle.lireIndex();
    const situation = controle.situation(compte);
    if (situation !== "actif") {
      if (situation === "inconnu") throw new Error("Impossible de vérifier l’état de votre compte.");
      throw refus("Votre compte ne permet pas actuellement de faire une demande DUO ACTIF.", "COMPTE_NON_AUTORISE");
    }
    const abonne = compte?.abonne;
    const valeur = typeof abonne === "string" ? abonne.trim().toLowerCase() : abonne;
    if ([true, 1, "true", "1", "oui"].includes(valeur)) {
      throw refus("Duo Actif est réservé aux membres sans abonnement en cours.", "DUO_ABONNEMENT");
    }
    if (![false, 0, "false", "0", "non"].includes(valeur)) {
      throw new Error("Impossible de vérifier votre abonnement.");
    }

    if (!Array.isArray(data.demandes)) {
      throw new Error("Impossible de vérifier le nombre de demandes DUO ACTIF en cours.");
    }
    const maintenant = Date.now();
    const demandesActives = data.demandes.filter(d =>
      d && d.actif !== false && (!d.dateexpiration || !Number.isFinite(Date.parse(d.dateexpiration)) || Date.parse(d.dateexpiration) > maintenant)
    );
    const quotaBrut = data.quota?.encours;
    const quotaServeur = quotaBrut === undefined || quotaBrut === null || quotaBrut === "" ? NaN : Number(quotaBrut);
    if (Math.max(demandesActives.length, Number.isInteger(quotaServeur) && quotaServeur >= 0 ? quotaServeur : 0) >= 2) {
      throw refus("Vous avez déjà deux demandes d'actif en cours.", "DUO_QUOTA");
    }

    const mois = data.moisAutorises;
    if (!Array.isArray(mois) || mois.length !== 3 || new Set(mois).size !== 3 ||
        !mois.every(m => typeof m === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(m))) {
      throw new Error("Le service DUO ACTIF est en cours de mise à jour.");
    }
    return data;
  }

  window.LCDP_controleDuoActif = Object.freeze({ verifierOuverture });
})();
