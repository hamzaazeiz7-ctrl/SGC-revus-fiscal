/* SGC Repère Fiscal — moteur de recherche côté navigateur (MiniSearch + normalisation + synonymes + articles). */
(function (root) {
  'use strict';

  /* Normalisation : minuscules, accents retirés, arabe simplifié (hamza, ta marbouta, voyelles brèves, tatweel). */
  function norm(s) {
    return String(s == null ? '' : s)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[ً-ٰٟـ]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .replace(/œ/g, 'oe')
      .replace(/[’`´]/g, "'");
  }

  const STOP = new Set(['le', 'la', 'les', 'l', 'd', 'de', 'du', 'des', 'un', 'une', 'et', 'ou', 'en', 'au', 'aux', 'a', 'pour', 'sur', 'dans', 'que', 'qui', 'quel', 'quelle', 'quels', 'quelles', 'quand', 'est', 'sont', 'je', 'dois', 'il', 'elle', 'ce', 'ces', 'se', 's', 'y', 'par', 'avec', 'comment', 'combien', 'faut', 'peut', 'on', 'mon', 'ma', 'mes', 'son', 'sa', 'ses', 'quoi', 'ne', 'pas', 'si', 'qu']);

  /* Groupes de synonymes (déjà normalisés). Une requête qui contient un membre est élargie à tout le groupe. */
  const SYN = [
    ['patente', 'carte d\'identification fiscale', 'carte fiscale', 'matricule fiscal', 'declaration d\'existence', 'identifiant fiscal', 'existence fiscale'],
    ['retenue a la source', 'ras', 'retenue', 'rs'],
    ['tva', 'taxe sur la valeur ajoutee', 'valeur ajoutee'],
    ['is', 'impot sur les societes', 'impot societes'],
    ['irpp', 'impot sur le revenu', 'impot revenu'],
    ['tcl', 'taxe sur les etablissements', 'taxe locale', 'fiscalite locale'],
    ['tfp', 'formation professionnelle', 'taxe de formation'],
    ['foprolos', 'logement salaries', 'fonds logement'],
    ['acompte', 'acomptes', 'avance', 'provisionnel', 'acomptes provisionnels'],
    ['penalite', 'penalites', 'amende', 'majoration', 'sanction', 'retard', 'intérêts de retard'],
    ['cnss', 'securite sociale', 'caisse nationale'],
    ['cessation', 'fermeture', 'arret activite', 'cesser'],
    ['forfait', 'forfaitaire', 'regime forfaitaire'],
    ['employeur', 'declaration employeur', 'declaration de l\'employeur'],
    ['fortune', 'patrimoine', 'impot sur la fortune'],
    ['facture electronique', 'efacture', 'e-facture', 'facturation electronique'],
    ['amnistie', 'abandon des penalites', 'abandon penalites'],
    ['timbre', 'droit de timbre'],
    ['prescription', 'delai de reprise', 'reprise'],
    ['controle', 'verification', 'controle fiscal', 'verification fiscale'],
    ['rne', 'registre national des entreprises', 'registre entreprises'],
    ['non resident', 'etranger', 'consultant etranger', 'non-resident'],
    ['declaration mensuelle', 'mensuelle', 'declaration du mois'],
    ['societe', 'personne morale', 'sarl', 'sa', 'suarl', 'pm'],
    ['personne physique', 'pf', 'entrepreneur individuel', 'independant'],
    ['echeance', 'delai', 'date limite', 'dernier delai', 'date'],
    ['teledeclaration', 'telepaiement', 'declaration en ligne'],
    ['barème', 'bareme', 'tranches']
  ].map(g => g.map(norm));

  /* ---------- Requête « article » : « art 81 cdpf », « article 52 », « cdpf 81 », « 19 bis tva » ---------- */
  const CODE_ALIAS = { cdpf: 'CDPF', irpp: 'IRPP-IS', is: 'IRPP-IS', 'irpp-is': 'IRPP-IS', tva: 'TVA', cfl: 'CFL', cdet: 'CDET', lf: 'LF' };
  const ART_RES = [
    /\bart(?:icle)?s?\.?\s*(\d{1,3})(?:\s*(bis|ter|quater))?(?:\s*(?:du|de la|de l'|des)?\s*(cdpf|irpp|is|tva|cfl|cdet)\b)?/i,
    /\b(cdpf|irpp|is|tva|cfl|cdet)\s*(?:art(?:icle)?\.?\s*)?(\d{1,3})(?:\s*(bis|ter|quater))?\b/i,
    /\b(\d{1,3})(?:\s*(bis|ter|quater))?\s*(cdpf|tva)\b/i,
    /(?:الفصل|فصل)\s*(\d{1,3})/
  ];
  function parseArticleQuery(raw) {
    const q = String(raw || '');
    let m = ART_RES[0].exec(q);
    if (m) return { num: m[1] + (m[2] ? ' ' + m[2].toLowerCase() : ''), code: m[3] ? m[3].toLowerCase() : null };
    m = ART_RES[1].exec(q);
    if (m) return { num: m[2] + (m[3] ? ' ' + m[3].toLowerCase() : ''), code: m[1].toLowerCase() };
    m = ART_RES[2].exec(q);
    if (m) return { num: m[1] + (m[2] ? ' ' + m[2].toLowerCase() : ''), code: m[3].toLowerCase() };
    m = ART_RES[3].exec(q);
    if (m) return { num: m[1], code: null };
    return null;
  }
  const normNum = n => String(n || '').toLowerCase().replace(/\s+/g, '');
  function matchesArticle(fiche, aq) {
    return (fiche.articles || []).some(a => {
      const num = normNum(a.num);
      if (!num) return false;
      // « 49 II » doit répondre à « article 49 »
      const hit = num === normNum(aq.num) || num.replace(/(ii|i)$/, '') === normNum(aq.num) || num.replace(/\s+/g, '').startsWith(normNum(aq.num) + '') && /^[ivx]+$/.test(num.slice(normNum(aq.num).length));
      if (!hit) return false;
      if (!aq.code) return true;
      const want = CODE_ALIAS[aq.code] || aq.code.toUpperCase();
      return String(a.code || '').toUpperCase().startsWith(want);
    });
  }

  /* ---------- Index ---------- */
  function articlesText(f) {
    return (f.articles || []).map(a => `${a.code} ${a.num} article ${a.num} ${a.code}${String(a.num).replace(/\s+/g, '')}`).join(' ');
  }

  function create(MiniSearchCtor, fiches) {
    const ms = new MiniSearchCtor({
      fields: ['titre', 'question', 'reponse', 'detail', 'mots_cles', 'mots_ar', 'articles_txt', 'impot'],
      storeFields: ['id'],
      idField: 'id',
      tokenize: s => String(s).split(/[\s,;:!?()«»"\[\]{}\/\\|.·•–—-]+/u).filter(Boolean),
      processTerm: t => {
        const n = norm(t).replace(/^'+|'+$/g, '');
        if (!n) return null;
        const parts = n.split("'");
        const w = parts[parts.length - 1];
        if (!w || (STOP.has(w) && !/^\d+$/.test(w))) return null;
        if (w.length === 1 && !/^\d$/.test(w)) return null;
        return w;
      },
      searchOptions: { boost: { titre: 3, mots_cles: 3, mots_ar: 3, articles_txt: 3, question: 2, reponse: 1.5, impot: 1 }, prefix: true, fuzzy: t => (t.length > 5 ? 0.2 : false) }
    });
    const docs = fiches.map(f => ({
      id: f.id, titre: f.titre, question: f.question, reponse: f.reponse,
      detail: (f.detail || []).join(' '), mots_cles: (f.mots_cles || []).join(' '), mots_ar: (f.mots_ar || []).join(' '),
      articles_txt: articlesText(f), impot: f.impot
    }));
    ms.addAll(docs);
    const byId = new Map(fiches.map(f => [f.id, f]));
    return { ms, byId, fiches };
  }

  function expand(q) {
    const nq = ' ' + norm(q).replace(/[^\p{L}\p{N}'\s-]/gu, ' ').replace(/\s+/g, ' ') + ' ';
    const extra = new Set();
    SYN.forEach(g => {
      const hit = g.some(m => (m.includes(' ') || m.includes("'") || m.includes('-')) ? nq.includes(' ' + m + ' ') : nq.includes(' ' + m + ' '));
      if (hit) g.forEach(m => extra.add(m));
    });
    return [...extra];
  }

  function validAtYear(f, year) {
    const y0 = `${year}-01-01`, y1 = `${year}-12-31`;
    if (f.valid_from && f.valid_from > y1) return false;
    if (f.valid_to && f.valid_to < y0) return false;
    return true;
  }

  function passFilters(f, flt) {
    if (!flt) return true;
    if (flt.impot && f.impot !== flt.impot) return false;
    if (flt.theme && f.theme !== flt.theme) return false;
    if (flt.statut && f.statut !== flt.statut) return false;
    if (flt.confiance && f.confiance !== flt.confiance) return false;
    if (flt.contribuable && !(f.contribuables.includes(flt.contribuable) || f.contribuables.includes('tous'))) return false;
    if (flt.annee && !validAtYear(f, Number(flt.annee))) return false;
    return true;
  }

  function search(idx, query, flt) {
    const q = String(query || '').trim();
    if (!q) {
      return idx.fiches.filter(f => passFilters(f, flt)).map(f => ({ fiche: f, score: 0 }));
    }
    const out = new Map();
    const add = (id, s) => out.set(id, (out.get(id) || 0) + s);

    const aq = parseArticleQuery(q);
    if (aq) {
      idx.fiches.filter(f => matchesArticle(f, aq)).forEach(f => add(f.id, 1000));
    }
    // 1. tous les termes (ET), 2. à défaut un des termes (OU)
    let res = idx.ms.search(q, { combineWith: 'AND' });
    if (!res.length) res = idx.ms.search(q, { combineWith: 'OR' });
    res.forEach(r => add(r.id, r.score));
    // 3. synonymes, poids réduit
    const syn = expand(q);
    if (syn.length) idx.ms.search(syn.join(' '), { combineWith: 'OR', prefix: false, fuzzy: false }).forEach(r => add(r.id, r.score * 0.35));

    return [...out.entries()]
      .map(([id, score]) => ({ fiche: idx.byId.get(id), score }))
      .filter(r => r.fiche && passFilters(r.fiche, flt))
      .sort((a, b) => b.score - a.score);
  }

  const api = { norm, create, search, parseArticleQuery, matchesArticle, expand, validAtYear, passFilters };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SGCSearch = api;
})(typeof self !== 'undefined' ? self : this);
