/* Consultation des CGV publiées : session membre exigée par le Worker.
   Présentation calquée sur reglement-app.html et reglement-club.html. */
(() => {
  'use strict';

  const cfg = window.SITE_CONFIG || {};
  const API = String(
    cfg.workerEditingAdminUrl ||
    cfg.WORKER_EDITING_ADMIN_URL ||
    'https://editing-admin-api.lacleduparc.fr'
  ).replace(/\/+$/, '');

  const status = document.getElementById('lcdp-cgv-status');
  const contenu = document.getElementById('lcdp-cgv-contenu');
  const conditionsParc = document.body.hasAttribute('data-lcdp-conditions-parc');
  const depuisFacture = !conditionsParc && document.body.hasAttribute('data-lcdp-cgv-facture');

  function sourceCgv() {
    // Le mode contractuel appartient à la vue de facture, jamais à la page
    // cgv-lcdp.html, même si une référence est ajoutée à son URL.
    if (conditionsParc) return { url: API + '/parc/conditions-utilisation', orderid: null };
    if (!depuisFacture) return { url: API + '/membre/cgv', orderid: null };
    const orderid = String(new URLSearchParams(location.search).get('orderid') || '').trim();
    if (!orderid || orderid.length > 200) throw new Error('Référence de commande absente ou invalide.');
    const endpoint = String(cfg.workerFactuPaiementUrl || cfg.WORKER_FACTUPAIEMENT_URL ||
      (typeof cfg.apiUrl === 'function' ? cfg.apiUrl('factupaiement-api') : '')).replace(/\/+$/, '');
    if (!endpoint) throw new Error('Service de facturation indisponible.');
    return { url: endpoint + '/facture-cgv?orderid=' + encodeURIComponent(orderid), orderid };
  }

  const autorises = new Set(['P','BR','STRONG','EM','UL','OL','LI','A']);

  function construireUrl(base, chemin) {
    return String(base || '').replace(/\/+$/, '') + '/' + String(chemin || '').replace(/^\/+/, '');
  }

  function urlPublic(chemin) {
    return typeof cfg.publicUrl === 'function'
      ? cfg.publicUrl(chemin)
      : construireUrl(cfg.publicBaseUrl || cfg.PUBLIC_BASE || 'https://lacleduparc.fr', chemin);
  }

  function urlMembre(chemin) {
    return typeof cfg.membreUrl === 'function'
      ? cfg.membreUrl(chemin)
      : construireUrl(cfg.membreBaseUrl || cfg.MEMBRE_BASE || cfg.siteBase || location.origin, chemin);
  }

  function urlObjet(chemin) {
    return typeof cfg.objetUrl === 'function'
      ? cfg.objetUrl(chemin)
      : construireUrl(cfg.objetBaseUrl || cfg.OBJET_BASE || urlPublic('/OBJET'), chemin);
  }

  function appliquerRoutesSite(racine) {
    racine.querySelectorAll('[data-site-href]').forEach(element => {
      const chemin = element.dataset.siteHref || '';
      element.href = element.dataset.space === 'membre' ? urlMembre(chemin) : urlPublic(chemin);
    });
    racine.querySelectorAll('[data-site-src]').forEach(element => {
      element.src = urlObjet((element.dataset.siteSrc || '').replace(/^\/?OBJET\/?/, '/'));
    });
  }

  async function chargerFragment(url) {
    const res = await fetch(url, { credentials: 'omit', cache: 'no-cache' });
    if (!res.ok) throw new Error('Fragment indisponible : ' + url);
    const tpl = document.createElement('template');
    tpl.innerHTML = (await res.text()).trim();
    return tpl.content.cloneNode(true);
  }

  async function initialiserBandeau() {
    const slot = document.getElementById('lcdp-bandeau-slot');
    slot.replaceChildren(await chargerFragment(urlMembre('/ESPACE-MEMBRE/box-bandeau-nav-membre.html')));
    appliquerRoutesSite(slot);

    const cheminBurger = '/ESPACE-MEMBRE/box-menu-burger-membre.js';
    await new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = urlMembre(cheminBurger);
      script.defer = true;
      script.onload = resolve;
      script.onerror = () => reject(new Error('Menu membre indisponible.'));
      document.body.appendChild(script);
    });

    if (typeof window.LCDP_initialiserMenuBurgerMembre === 'function') {
      await window.LCDP_initialiserMenuBurgerMembre();
    }
  }

  async function initialiserFooter() {
    const slot = document.getElementById('lcdp-footer-slot');
    slot.replaceChildren(await chargerFragment(urlObjet('/HTMLBASE/02-footer.html')));
    appliquerRoutesSite(slot);
  }

  function nettoyerHtml(html) {
    const tpl = document.createElement('template');
    tpl.innerHTML = String(html || '');
    tpl.content.querySelectorAll('script,style,iframe,object,embed,svg,math,form,input,button,textarea,select,template')
      .forEach(n => n.remove());
    [...tpl.content.querySelectorAll('*')].reverse().forEach(n => {
      if (!autorises.has(n.tagName)) { n.replaceWith(...n.childNodes); return; }
      [...n.attributes].forEach(attr => {
        if (n.tagName === 'A' && attr.name.toLowerCase() === 'href') {
          const h = attr.value.trim();
          const compact = h.replace(/[\x00-\x20\x7f]/g, '').toLowerCase();
          if (h.startsWith('//') || !/^(https:\/\/|mailto:|tel:|\/(?!\/)|#|\.\/|\.\.\/)/.test(compact)) {
            n.removeAttribute(attr.name);
          }
        } else n.removeAttribute(attr.name);
      });
      if (n.tagName === 'A' && n.hasAttribute('href')) n.setAttribute('rel', 'noopener noreferrer');
    });
    return tpl.innerHTML;
  }

  function message(s) {
    status.textContent = s;
    status.hidden = false;
    contenu.replaceChildren();
    contenu.setAttribute('aria-busy', 'false');
  }

  async function chargerCGV() {
    try {
      const source = sourceCgv();
      const res = await fetch(source.url, {
        credentials: 'include',
        cache: 'no-store',
        headers: { Accept: 'application/json' }
      });
      const data = await res.json().catch(() => null);

      if (!res.ok || data?.success !== true) {
        if (conditionsParc) {
          if (res.status === 401) window.LCDP_navigationParc.rediriger();
          else message(res.status === 404 ? 'Les conditions d’utilisation ne sont pas publiées.' : 'Conditions d’utilisation indisponibles.');
        } else if (res.status === 401) {
          message('Connectez-vous à votre compte membre pour consulter les CGV.');
          const a = document.createElement('a');
          a.href = urlPublic('/ESPACE-PUBLIC/connexion-membre.html');
          a.textContent = 'Se connecter';
          status.append(document.createElement('br'), a);
        } else {
          message(depuisFacture
            ? 'Les CGV associées à cette facture sont indisponibles.'
            : (data?.message || 'CGV indisponibles.'));
        }
        return;
      }

      if (depuisFacture && (data.orderid !== source.orderid ||
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(data.versionCgv || '') ||
          !Number.isFinite(Date.parse(data.figeeLe)) || !Number.isFinite(Date.parse(data.dateCommande)) ||
          !String(data.nomVersion || '').trim())) {
        message('La référence contractuelle de cette facture ne peut pas être vérifiée.');
        return;
      }
      if (conditionsParc && (data.code !== 'conditions-utilisation-parc' || !data.versionDocument)) {
        message('Version applicable indisponible.'); return;
      }
      if (!Array.isArray(data.blocs) || !data.blocs.length) {
        message(conditionsParc ? 'Les conditions d’utilisation ne sont pas publiées.' : depuisFacture ? 'Les CGV associées à cette facture sont indisponibles.' : 'CGV non publiées.');
        return;
      }

      if (depuisFacture) {
        const reference = document.getElementById('lcdp-cgv-reference-commande');
        if (reference) {
          reference.textContent = 'Version du ' + new Intl.DateTimeFormat('fr-FR', { timeZone:'Europe/Paris', dateStyle:'short' }).format(new Date(data.dateCommande));
          reference.hidden = false;
        }
      }

      if (typeof window.LCDP_rendreRubriqueRepliable !== 'function') {
        await new Promise((resolve, reject) => {
          const script = document.createElement('script');
          script.src = urlObjet('/JSBASE/03-formulaire.js');
          script.defer = true;
          script.onload = resolve;
          script.onerror = () => reject(new Error('Composant accordéon indisponible.'));
          document.body.appendChild(script);
        }).catch(console.warn);
      }

      // Conserver l'accès direct aux articles depuis les liens contractuels existants.
      const ancre = /^#article-\d+$/.test(location.hash) &&
        (location.hash !== '#article-10' || data.blocs[9]?.id === 'bloc-15-15') &&
        (location.hash !== '#article-12' || data.blocs[11]?.id === 'bloc-16')
        ? location.hash.slice(1) : '';

      const fragment = document.createDocumentFragment();
      for (const [index, bloc] of data.blocs.entries()) {
        const enveloppe = document.createElement('div');
        const section = document.createElement('section');
        section.className = 'lcdp-component lcdp-boxtext lcdp-box-formulaire--lecture-compacte';
        section.setAttribute('data-lcdp-boxtext', '');

        const titre = String(bloc?.titre || '');
        enveloppe.id = 'article-' + (index + 1);
        const h2 = document.createElement('h2');
        h2.className = 'lcdp-boxtext__title';
        h2.id = 'lcdp-cgv-bloc-' + (index + 1);
        h2.textContent = titre;

        // Même numérotation visuelle que les règlements ; aucun titre administratif modifié.
        if (!/^\s*(?:(?:article|section|chapitre)\s*)?\d+(?=\s|[.):\-])/i.test(titre)) {
          enveloppe.classList.add('lcdp-legal-section--numerotation-auto');
        }

        const texte = document.createElement('div');
        texte.className = 'lcdp-boxtext__content';
        texte.innerHTML = nettoyerHtml(bloc?.html);

        section.append(h2, texte);
        window.LCDP_rendreRubriqueRepliable?.(section, { deployee: index === 0 || enveloppe.id === ancre });
        enveloppe.append(section);
        fragment.append(enveloppe);
      }

      contenu.replaceChildren(fragment);
      contenu.setAttribute('aria-busy', 'false');
      status.hidden = true;
      if (ancre) {
        const cible = document.getElementById(ancre);
        if (cible) requestAnimationFrame(() => cible.scrollIntoView({block:'start'}));
      }

      if (!depuisFacture && !conditionsParc) {
        (window.LCDP_affichagesLegauxEnAttente ||= []).push('cgv');
        window.dispatchEvent(new Event('lcdp:affichage-legal'));
      }

    } catch (e) {
      console.error('Chargement des CGV :', e);
      message(conditionsParc ? 'Impossible de charger les conditions d’utilisation.' : depuisFacture ? 'Impossible de charger les CGV associées à cette facture.' : 'Impossible de charger les CGV.');
    } finally {
      window.LCDP_terminerAttentePageMembre?.();
    }
  }

  // Le chargement des éléments de navigation n'empêche pas la consultation des CGV.
  if (conditionsParc) {
    (async () => {
      const nav = window.LCDP_navigationParc;
      try {
        if (!nav) throw new Error('Navigation Parc indisponible.');
        const r = await fetch(nav.endpoint + '/session', {credentials:'include',cache:'no-store',headers:{Accept:'application/json'},signal:AbortSignal.timeout(15000)});
        if (r.status === 401) { nav.rediriger(); return; }
        const data = await r.json().catch(() => null);
        if (!r.ok || data?.success !== true || !(data.id || data.idresp)) throw new Error('Session Parc indisponible.');
        nav.bandeau().catch(console.warn);
        nav.footer().catch(console.warn);
        await chargerCGV();
      } catch (e) {
        console.error(e); message('Impossible de charger les conditions d’utilisation.');
      } finally { window.LCDP_terminerAttentePageMembre?.(); }
    })();
  } else {
  initialiserBandeau().catch(error => console.warn('Bandeau membre :', error));
  initialiserFooter().catch(error => console.warn('Footer :', error));
  chargerCGV();
  }
})();
