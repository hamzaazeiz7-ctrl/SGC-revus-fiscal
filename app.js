/* SGC Repère Fiscal — application (vues, événements). Aucune donnée n'est injectée sans échappement. */
(function () {
  'use strict';
  const { esc, safeUrl, todayISO, money, dateFR, greet, STO, toast, MONTHS } = SGCCore;
  const C = SGCCalc, SR = SGCSearch;
  const NAME = 'Hamza';
  const APP = 'SGC Repère Fiscal';

  const IMPOT_LABEL = { TVA: 'TVA', IS: 'IS', IRPP: 'IRPP', RAS: 'Retenue à la source', TCL: 'TCL', TFP: 'TFP', FOPROLOS: 'FOPROLOS', CNSS: 'CNSS (social)', CDPF: 'Pénalités et contrôle', DECLARATIONS: 'Déclarations et échéances', AUTRE: 'Autres' };
  const IMPOT_ORDER = ['DECLARATIONS', 'CDPF', 'TVA', 'IS', 'IRPP', 'RAS', 'TCL', 'TFP', 'FOPROLOS', 'CNSS', 'AUTRE'];
  const STATUT = { EN_VIGUEUR: ['En vigueur', 'b-grn'], TRANSITOIRE: ['Transitoire', 'b-gold'], EXPIRE: ['Expiré', 'b-gray'], ABROGE: ['Abrogé', 'b-gray'], PROJET: ['Projet, non applicable', 'b-org'], DOCTRINE: ['Doctrine administrative', 'b-blu'], A_VERIFIER: ['À vérifier', 'b-red'] };
  const CONF = { OFFICIEL_VERIFIE: ['Texte officiel contrôlé', 'b-grn'], SECONDAIRE: ['Source secondaire', 'b-gold'], A_VERIFIER: ['À vérifier', 'b-red'] };
  const RANG = { 1: 'Journal officiel (JORT)', 2: 'Texte consolidé', 3: "Texte d'application, note commune, formulaire", 4: 'FAQ, page pédagogique, presse' };
  const CONTRIB = { PF: 'Personne physique', PM: 'Société', employeur: 'Employeur', non_resident: 'Non-résident', tous: 'Tous contribuables' };
  const THEMES = ['échéance', 'pénalité', 'taux', 'procédure', 'contrôle', 'obligation', 'nouveauté'];
  const DISCLAIMER = "Information indicative : cette app ne remplace pas le texte officiel. Vérifie toujours la règle dans la source officielle liée avant de conseiller un client.";

  const S = {
    view: 'home', sub: null, libTab: 'sources', calcTab: 'penalites', q: '', flt: {},
    cal: null, sheet: null, data: false,
    calcIn: {
      pen: { kind: 'spontane', principal: '', due: '', pay: todayISO(), report: true, m20: false, rec: false },
      ech: { rule: 'mensuelle_pf', month: (() => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; })(), year: new Date().getFullYear() - 1, cloture: `${new Date().getFullYear() - 1}-12-31`, quarter: 1 },
      acp: { type: 'PM', impot: '', cloture: `${new Date().getFullYear() - 1}-12-31`, artisan: false },
      tva: { montant: '', taux: 19, sens: 'ht_ttc' }
    }
  };
  const $ = s => document.querySelector(s);
  const ic = n => {
    const P = {
      home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
      calc: '<rect x="4" y="2" width="16" height="20" rx="3"/><path d="M8 6h8"/><path d="M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01M8 19h.01M12 19h4"/>',
      book: '<path d="M4 4h6a3 3 0 013 3v13a2 2 0 00-2-2H4z"/><path d="M20 4h-6a3 3 0 00-3 3v13a2 2 0 012-2h7z"/>',
      more: '<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>',
      search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
      star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
      sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5"/>',
      moon: '<path d="M20 14.5A8 8 0 019.5 4 8 8 0 1020 14.5z"/>',
      shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
      cal: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/>',
      save: '<path d="M12 3v12"/><path d="M7 11l5 5 5-5"/><path d="M4 20h16"/>',
      info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
      alert: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18h.01"/>',
      link: '<path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1"/>'
    };
    return `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || ''}</svg>`;
  };

  /* ---------- Données ---------- */
  async function load() {
    const E = window.__SRF_DATA;
    const get = u => fetch(u, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(u); return r.json(); });
    const [f, s, b, m] = E ? [E.fiches, E.sources, E.baremes, E.manifest] : await Promise.all([get('data/fiches.json'), get('data/sources.json'), get('data/baremes.json'), get('data/manifest.json')]);
    S.fiches = f; S.sources = s; S.bareme = b; S.manifest = m;
    S.srcById = new Map(s.map(x => [x.id, x]));
    S.ficheById = new Map(f.map(x => [x.id, x]));
    S.idx = SR.create(MiniSearch, f);
    S.data = true;
  }
  function effBareme() {
    const extra = (STO.get('feries', []) || []).map(h => ({ date: h.date, label: h.label, type: 'perso', confirme: true }));
    return Object.assign({}, S.bareme, { jours_feries: S.bareme.jours_feries.concat(extra) });
  }
  const isFav = id => (STO.get('favs', []) || []).includes(id);
  const excerpt = (t, n) => { const s = String(t || ''); if (s.length <= n) return s; const c = s.slice(0, n); return c.slice(0, c.lastIndexOf(' ') > 60 ? c.lastIndexOf(' ') : n) + '…'; };
  async function save(k, v) { const ok = await STO.set(k, v); if (!ok) toast("Enregistrement impossible : le stockage du navigateur est indisponible. Utilise Plus > Sauvegarde pour exporter tes données.", true); return ok; }

  /* ---------- Composants ---------- */
  const badge = (txt, cls) => `<span class="badge ${cls}">${esc(txt)}</span>`;
  function statutBadges(f) {
    const [sl, sc] = STATUT[f.statut], [cl, cc] = CONF[f.confiance];
    return badge(sl, sc) + badge(cl, cc);
  }
  function row(f) {
    const cls = f.statut === 'EXPIRE' || f.statut === 'ABROGE' ? 's-old' : (f.statut === 'PROJET' || f.statut === 'A_VERIFIER' || f.confiance === 'A_VERIFIER') ? 's-bad' : f.confiance === 'SECONDAIRE' ? 's-sec' : 's-ok';
    return `<button class="row ${cls}" data-act="open" data-id="${esc(f.id)}"><span class="t">${esc(f.titre)}</span><small>${esc(excerpt(f.reponse, 150))}</small><span class="meta">${statutBadges(f)}<span class="tag">${esc(IMPOT_LABEL[f.impot])}</span>${isFav(f.id) ? badge('★ Favori', 'b-gold') : ''}</span></button>`;
  }
  const field = (label, inner, cls) => `<label class="f ${cls || ''}"><span>${esc(label)}</span>${inner}</label>`;
  const opt = (v, l, cur) => `<option value="${esc(v)}"${String(cur) === String(v) ? ' selected' : ''}>${esc(l)}</option>`;

  /* ---------- Accueil ---------- */
  function pageHome() {
    const dl = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const counts = {};
    S.fiches.forEach(f => { counts[f.impot] = (counts[f.impot] || 0) + 1; });
    const chips = `<button class="chip${!S.flt.impot ? ' on' : ''}" data-act="impot" data-v="">Tout<small>${S.fiches.length}</small></button>` +
      IMPOT_ORDER.filter(i => counts[i]).map(i => `<button class="chip${S.flt.impot === i ? ' on' : ''}" data-act="impot" data-v="${i}">${esc(IMPOT_LABEL[i])}<small>${counts[i]}</small></button>`).join('');
    const adv = S.flt.theme || S.flt.contribuable || S.flt.statut || S.flt.annee || S.flt.confiance;
    const sel = (k, label, opts) => field(label, `<select data-k="flt.${k}">${opt('', 'Tous', S.flt[k] || '')}${opts.map(o => opt(o[0], o[1], S.flt[k] || '')).join('')}</select>`);
    return `<div class="page">
      <div class="eyebrow">${esc(dl)}</div>
      <h1 id="hi">${greet()} ${esc(NAME)}</h1>
      <p class="lead">Quelle obligation, quel taux, quelle échéance, quelle pénalité ou quel article cherches-tu ?</p>
      <div class="searchbox">${ic('search')}<input id="q" type="search" data-k="q" value="${esc(S.q)}" placeholder="Pénalité, art 81, patente, honoraires…" autocomplete="off" enterkeyhint="search" aria-label="Rechercher une règle fiscale"></div>
      <div class="chips" role="group" aria-label="Filtrer par impôt">${chips}</div>
      <details class="filt"${adv ? ' open' : ''}><summary>Plus de filtres (thème, contribuable, statut, année)</summary><div class="grid2">
        ${sel('theme', 'Thème', THEMES.map(t => [t, t[0].toUpperCase() + t.slice(1)]))}
        ${sel('contribuable', 'Type de contribuable', Object.entries(CONTRIB).filter(e => e[0] !== 'tous').map(e => [e[0], e[1]]))}
        ${sel('statut', 'Statut de la règle', Object.entries(STATUT).map(e => [e[0], e[1][0]]))}
        ${sel('annee', 'Règle applicable en', [2023, 2024, 2025, 2026, 2027].map(y => [String(y), String(y)]))}
        ${sel('confiance', 'Niveau de confiance', Object.entries(CONF).map(e => [e[0], e[1][0]]))}
      </div></details>
      <div id="xres">${homeResults()}</div>
    </div>`;
  }
  function hasQuery() { return !!(S.q.trim() || Object.values(S.flt).some(Boolean)); }
  function homeResults() {
    if (!hasQuery()) return homePanels();
    const res = SR.search(S.idx, S.q, S.flt);
    if (!res.length) return `<div class="empty">Aucune fiche pour cette recherche.<br>Essaie un synonyme, un numéro d'article (« art 81 ») ou retire un filtre.<div class="acts"><button class="btn" data-act="clearflt">Effacer la recherche et les filtres</button></div></div>`;
    return `<p class="total">${res.length} fiche${res.length > 1 ? 's' : ''}</p>` + res.map(r => row(r.fiche)).join('') + `<p class="disc">${esc(DISCLAIMER)}</p>`;
  }
  function calInit() { if (!S.cal) { const n = new Date(); S.cal = { y: n.getFullYear(), m0: n.getMonth() }; } }
  function homePanels() {
    calInit();
    const list = C.monthObligations(S.cal.y, S.cal.m0, effBareme());
    const cal = `<div class="card"><div class="eyebrow">Ce mois-ci</div>
      <div class="monthnav"><button class="btn sm" data-act="calnav" data-d="-1" aria-label="Mois précédent">‹</button><b>${esc(MONTHS[S.cal.m0])} ${S.cal.y}</b><button class="btn sm" data-act="calnav" data-d="1" aria-label="Mois suivant">›</button></div>
      ${list.map(o => {
        const dd = o.effective.slice(8, 10);
        const wd = SGCCore.WD[new Date(Date.UTC(+o.effective.slice(0, 4), +o.effective.slice(5, 7) - 1, +o.effective.slice(8, 10))).getUTCDay()].slice(0, 3);
        return `<button class="oblig" data-act="open" data-id="${esc(o.fiche)}"><span class="d">${esc(dd)}<small>${esc(wd)}.</small></span><span class="g"><b>${esc(o.label)}</b><small>${esc(o.profil || '')}${o.reported ? ' · échéance légale ' + esc(dateFR(o.legal)) + ', reportée' : ''}</small></span></button>`;
      }).join('') || '<div class="empty">Aucune échéance listée ce mois-ci.</div>'}
      <p class="disc">Hypothèse : exercice clos le 31/12. Dates d'après le Code, report au jour ouvrable suivant selon la pratique DGI. À confronter au calendrier DGI du mois.</p></div>`;
    const favs = (STO.get('favs', []) || []).map(id => S.ficheById.get(id)).filter(Boolean);
    const favCard = favs.length ? `<div class="card"><div class="eyebrow">Favoris</div>${favs.slice(0, 6).map(row).join('')}</div>` : '';
    const hist = (STO.get('hist', []) || []);
    const histCard = hist.length ? `<div class="card"><div class="eyebrow">Recherches récentes</div><div class="chips">${hist.map(h => `<button class="chip" data-act="recent" data-v="${esc(h)}">${esc(h)}</button>`).join('')}</div></div>` : '';
    const m = S.manifest;
    const info = `<div class="card"><div class="eyebrow">Bibliothèque</div>
      <p>${m.nb_fiches} fiches : <b>${m.par_confiance.OFFICIEL_VERIFIE}</b> contrôlées sur le texte officiel, <b>${m.par_confiance.SECONDAIRE}</b> sur source secondaire, <b>${m.par_confiance.A_VERIFIER}</b> à vérifier.</p>
      <div class="acts"><button class="btn sm" data-act="sub" data-v="verif">${ic('alert')} Registre des points à vérifier</button></div>
      <p class="disc">${esc(DISCLAIMER)}</p></div>`;
    return cal + favCard + histCard + info;
  }

  /* ---------- Fiche (feuille) ---------- */
  function ficheHTML(f) {
    const fav = isFav(f.id);
    const note = ((STO.get('notes', {}) || {})[f.id] || {}).t || '';
    const kv = (k, v) => v ? `<div class="kv"><b>${esc(k)}</b><span>${esc(v)}</span></div>` : '';
    const arts = f.articles.length ? f.articles.map(a => `<li>${esc(a.label || (a.code + ' ' + a.num))}</li>`).join('') : '<li>Article à préciser (voir la note de vérification)</li>';
    const srcs = f.sources.map(id => S.srcById.get(id)).filter(Boolean).map(s => {
      const u = safeUrl(s.url);
      const head = u ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(s.libelle)}</a>` : esc(s.libelle);
      return `<li>${head}<br><small>Rang ${s.rang} : ${esc(RANG[s.rang])} · ${esc(s.edition)} · ${s.langue === 'ar' ? 'texte en arabe' : 'texte en français'}${s.note ? ' · ' + esc(s.note) : ''}</small></li>`;
    }).join('');
    let banner = '';
    if (f.statut === 'EXPIRE' || f.statut === 'ABROGE') banner = `<div class="note red"><b>${f.statut === 'EXPIRE' ? 'Règle expirée' : 'Règle abrogée'}</b> (jusqu'au ${esc(dateFR(f.valid_to))}). Conservée pour recalculer le passé : ne pas l'appliquer à une période actuelle.</div>`;
    else if (f.statut === 'PROJET') banner = `<div class="note red"><b>Projet de loi, non applicable.</b> Ne rien appliquer avant la promulgation et la publication au JORT.</div>`;
    else if (f.statut === 'DOCTRINE') banner = `<div class="note blu"><b>Doctrine administrative</b> : pratique ou position de l'administration, pas un texte de loi.</div>`;
    else if (f.confiance === 'A_VERIFIER') banner = `<div class="note red"><b>À vérifier avant usage</b> : ${esc(f.note_verif || '')}</div>`;
    const validity = f.valid_from || f.valid_to ? `<span class="tag">${f.valid_from ? 'Depuis le ' + esc(dateFR(f.valid_from)) : ''}${f.valid_from && f.valid_to ? ' · ' : ''}${f.valid_to ? "Jusqu'au " + esc(dateFR(f.valid_to)) : ''}</span>` : '';
    const dets = f.detail.length || f.exceptions.length ? `<details class="card"><summary>Détail et exceptions</summary>
      ${f.detail.length ? `<ul>${f.detail.map(d => `<li>${esc(d)}</li>`).join('')}</ul>` : ''}
      ${f.exceptions.length ? `<div class="eyebrow">Exceptions</div><ul>${f.exceptions.map(d => `<li>${esc(d)}</li>`).join('')}</ul>` : ''}</details>` : '';
    return `<div class="ov" data-act="ovclose"><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sh-t">
      <div class="sh-h"><h3 id="sh-t">${esc(f.titre)}</h3><button class="x" data-act="close" aria-label="Fermer">×</button></div>
      <div class="sh-b">
        <div class="badges">${statutBadges(f)}<span class="tag">${esc(IMPOT_LABEL[f.impot])}</span>${f.contribuables.map(c => `<span class="tag">${esc(CONTRIB[c])}</span>`).join('')}${validity}</div>
        ${banner}
        <div class="card ans"><div class="eyebrow">Question</div><p>${esc(f.question)}</p><div class="eyebrow">Réponse</div><p>${esc(f.reponse)}</p></div>
        ${dets}
        <div class="card">${kv('Échéance', f.echeance)}${kv('Pénalité', f.penalite)}<div class="kv"><b>Article(s)</b></div><ul>${arts}</ul></div>
        <div class="card src"><div class="eyebrow">Sources officielles et liens pour vérifier</div><ul>${srcs}</ul></div>
        <div class="card"><div class="eyebrow">Vérification</div>
          <p>Dernière vérification : <b>${esc(dateFR(f.verifie_le))}</b> · ${esc(CONF[f.confiance][0])}</p>
          ${f.note_verif ? `<p>${esc(f.note_verif)}</p>` : ''}
          <p class="disc">${esc(DISCLAIMER)}</p></div>
        <label class="f"><span>Ma note personnelle (enregistrée sur cet appareil uniquement)</span><textarea class="nt" data-k="note" data-id="${esc(f.id)}" maxlength="5000" placeholder="Ex. cas d'un client, point à confirmer…">${esc(note)}</textarea></label>
      </div>
      <div class="sh-f">
        <button class="btn${fav ? ' on' : ''}" data-act="fav" data-id="${esc(f.id)}">${ic('star')} ${fav ? 'Retirer des favoris' : 'Ajouter aux favoris'}</button>
        ${f.calc ? `<button class="btn" data-act="gocalc" data-v="${esc(f.calc)}">${ic('calc')} Calculateur</button>` : ''}
        <button class="btn" data-act="copyf" data-id="${esc(f.id)}">Copier la réponse</button>
        <button class="btn pri" data-act="close">Fermer</button>
      </div></div></div>`;
  }
  let lastFocus = null;
  function openFiche(id) {
    const f = S.ficheById.get(id);
    if (!f) return;
    closeSheet();
    if (S.q.trim()) pushHist(S.q.trim());
    lastFocus = document.activeElement;
    document.body.insertAdjacentHTML('beforeend', ficheHTML(f));
    document.body.classList.add('noscroll');
    S.sheet = id;
    const x = document.querySelector('.sheet .x'); if (x) x.focus();
  }
  function closeSheet() {
    document.querySelectorAll('.ov').forEach(o => o.remove());
    document.body.classList.remove('noscroll');
    S.sheet = null;
    if (lastFocus && document.contains(lastFocus)) { try { lastFocus.focus(); } catch (e) { /* ignoré */ } }
  }
  function pushHist(q) {
    const h = (STO.get('hist', []) || []).filter(x => x !== q);
    h.unshift(q.slice(0, 120));
    STO.set('hist', h.slice(0, 8));
  }
  function ask(message, okLabel, danger) {
    return new Promise(res => {
      const el = document.createElement('div');
      el.className = 'ov';
      el.innerHTML = `<div class="sheet sm" role="alertdialog" aria-modal="true"><div class="sh-h"><h3>Confirmation</h3></div><div class="sh-b"><p>${esc(message)}</p></div><div class="sh-f"><button class="btn" data-r="0">Annuler</button><button class="btn ${danger ? 'dng' : 'pri'}" data-r="1">${esc(okLabel || 'Confirmer')}</button></div></div>`;
      el.style.zIndex = 150;
      el.addEventListener('click', e => { const b = e.target.closest('[data-r]'); if (b) { el.remove(); res(b.dataset.r === '1'); } else if (e.target === el) { el.remove(); res(false); } });
      document.body.appendChild(el);
    });
  }

  /* ---------- Calculateurs ---------- */
  const TABS = [['penalites', 'Pénalités de retard'], ['echeances', 'Échéances'], ['acomptes', 'Acomptes'], ['tva', 'TVA']];
  function pageCalc() {
    return `<div class="page"><div class="eyebrow">Calculateurs</div><h1>Calculer sans se tromper</h1>
      <p class="lead">Règles et barèmes tirés des textes (CDPF art. 81, 82, 86, 87 ; Code IRPP/IS). Chaque résultat affiche son détail et ses réserves.</p>
      <div class="chips" role="tablist">${TABS.map(t => `<button class="chip${S.calcTab === t[0] ? ' on' : ''}" role="tab" data-act="calctab" data-v="${t[0]}">${esc(t[1])}</button>`).join('')}</div>
      <div class="card" id="calcform">${calcForm()}</div><div id="calcres">${calcResult()}</div></div>`;
  }
  function calcForm() {
    const t = S.calcTab;
    if (t === 'penalites') {
      const p = S.calcIn.pen, ctl = p.kind === 'controle';
      return `${field('Cas', `<select data-k="pen.kind">${opt('spontane', 'Paiement spontané, sans intervention du contrôle (art. 81)', p.kind)}${opt('controle', 'Retard constaté après intervention du contrôle (art. 82)', p.kind)}</select>`)}
        <div class="grid2">${field("Impôt principal en retard (DT)", `<input data-k="pen.principal" inputmode="decimal" value="${esc(p.principal)}" placeholder="Ex. 12 500,000" autocomplete="off">`)}
        ${field('Date limite légale de paiement', `<input type="date" data-k="pen.due" value="${esc(p.due)}">`)}
        ${field(ctl ? 'Date de paiement, de reconnaissance de dette ou de notification des résultats' : 'Date de paiement', `<input type="date" data-k="pen.pay" value="${esc(p.pay)}">`)}</div>
        ${field('', `<input type="checkbox" data-k="pen.report"${p.report ? ' checked' : ''}><span>Appliquer le report des jours non ouvrables (pratique DGI)</span>`, 'chk')}
        ${ctl ? field('', `<input type="checkbox" data-k="pen.m20"${p.m20 ? ' checked' : ''}><span>Pénalité fixe de 20 % (cas particuliers de l'art. 82)</span>`, 'chk') + field('', `<input type="checkbox" data-k="pen.rec"${p.rec ? ' checked' : ''}><span>Reconnaissance de dette et paiement sous 30 jours (taux réduit, à vérifier)</span>`, 'chk') : ''}`;
    }
    if (t === 'echeances') {
      const e = S.calcIn.ech, r = C.RULES[e.rule];
      const groups = [['Déclarations mensuelles', ['mensuelle_pf', 'mensuelle_pm_tele', 'mensuelle_pm_papier']], ['Déclarations annuelles', ['is_annuelle', 'is_provisoire_modif', 'employeur', 'irpp_capitaux', 'irpp_commercants', 'irpp_services_bnc', 'irpp_artisans', 'irpp_agri_peche', 'irpp_salaries']], ['Autres', ['cnss_trimestre', 'rne']]];
      const sel = `<select data-k="ech.rule">${groups.map(g => `<optgroup label="${esc(g[0])}">${g[1].map(k => opt(k, C.RULES[k].label, e.rule)).join('')}</optgroup>`).join('')}</select>`;
      let inp = '';
      if (r.input === 'month') inp = field('Mois de la période déclarée', `<input type="month" data-k="ech.month" value="${esc(e.month)}" placeholder="AAAA-MM">`);
      if (r.input === 'year') inp = field(e.rule === 'employeur' ? "Année des paiements (déclaration déposée l'année suivante)" : "Année des revenus (déclaration déposée l'année suivante)", `<input type="number" data-k="ech.year" value="${esc(e.year)}" min="2020" max="2035">`);
      if (r.input === 'cloture') inp = field("Date de clôture de l'exercice", `<input type="date" data-k="ech.cloture" value="${esc(e.cloture)}">`);
      if (r.input === 'quarter') inp = `<div class="grid2">${field('Année', `<input type="number" data-k="ech.year" value="${esc(e.year)}" min="2020" max="2035">`)}${field('Trimestre déclaré', `<select data-k="ech.quarter">${[1, 2, 3, 4].map(q => opt(q, 'T' + q, e.quarter)).join('')}</select>`)}</div>`;
      return field('Obligation', sel) + inp;
    }
    if (t === 'acomptes') {
      const a = S.calcIn.acp;
      return `<div class="grid2">${field('Contribuable', `<select data-k="acp.type">${opt('PM', 'Société (28 premiers jours)', a.type)}${opt('PF', 'Personne physique (25 premiers jours)', a.type)}</select>`)}
        ${field("Impôt dû de l'exercice précédent (DT)", `<input data-k="acp.impot" inputmode="decimal" value="${esc(a.impot)}" placeholder="Ex. 40 000,000" autocomplete="off">`)}
        ${field("Date de clôture de l'exercice en cours", `<input type="date" data-k="acp.cloture" value="${esc(a.cloture)}">`)}</div>
        ${a.type === 'PF' ? field('', `<input type="checkbox" data-k="acp.artisan"${a.artisan ? ' checked' : ''}><span>Artisan (premier acompte exonéré)</span>`, 'chk') : ''}`;
    }
    const v = S.calcIn.tva;
    return `<div class="grid2">${field('Sens du calcul', `<select data-k="tva.sens">${opt('ht_ttc', 'Hors taxe vers TTC', v.sens)}${opt('ttc_ht', 'TTC vers hors taxe', v.sens)}</select>`)}
      ${field('Taux de TVA', `<select data-k="tva.taux">${S.bareme.tva_taux.map(x => opt(x.taux, `${x.taux} % : ${x.libelle}`, v.taux)).join('')}</select>`)}
      ${field('Montant (DT)', `<input data-k="tva.montant" inputmode="decimal" value="${esc(v.montant)}" placeholder="Ex. 1 000,000" autocomplete="off">`)}</div>`;
  }
  const ref = (id, label) => `<button class="btn sm" data-act="open" data-id="${esc(id)}">${esc(label)}</button>`;
  function calcResult() {
    const t = S.calcTab, B = effBareme();
    if (t === 'penalites') {
      const p = S.calcIn.pen;
      if (!String(p.principal).trim() || !p.due || !p.pay) return `<div class="note blu">Renseigne le montant de l'impôt et les deux dates : le calcul s'affiche ici.</div>`;
      const r = C.computePenalty({ kind: p.kind, principal: p.principal, due: p.due, pay: p.pay, applyReport: p.report, majore20: p.m20, reconnaissance30: p.rec }, B);
      if (!r.ok) return `<div class="note red">${esc(r.error)}</div>`;
      const rows = r.lines.map(l => `<tr><td>${esc(l.label)}</td><td class="n">${esc(money(l.m / 1000))}</td></tr>`).join('');
      const extra = (r.capped ? '<tr><td>Plafonné au principal de l\'impôt</td><td class="n">appliqué</td></tr>' : '') + (r.min_applied ? '<tr><td>Minimum de perception (art. 86)</td><td class="n">appliqué</td></tr>' : '');
      const tab = r.months === 0 ? '' : `<table class="tbl"><tbody>${rows}${extra}<tr class="tot"><td>Total des pénalités</td><td class="n">${esc(money(r.total))}</td></tr><tr><td>Impôt principal + pénalités</td><td class="n">${esc(money(r.principal + r.total))}</td></tr></tbody></table>`;
      return `<div class="card"><div class="eyebrow">Résultat · ${esc(r.label || '')}</div>
        <p>Échéance retenue : <b>${esc(dateFR(r.due_eff, true))}</b>${r.months ? ` · retard : <b>${r.months} mois</b> (${r.days} jours jusqu'au paiement)` : ''}</p>${tab}
        ${r.warnings.map(w => `<div class="note">${esc(w)}</div>`).join('')}
        <div class="acts">${r.months ? '<button class="btn sm" data-act="copypen">Copier le détail</button>' : ''}${ref('pen-81-spontane', 'Fiche art. 81')}${ref('pen-82-controle', 'Fiche art. 82')}${ref('pen-calcul-mois', 'Comptage des mois (art. 87)')}${ref('pen-86-minimum', 'Minimum (art. 86)')}</div>
        <p class="disc">Barème ${esc(r.articles)} · ${esc(r.source)}. Résultat indicatif, à confronter au texte officiel.</p></div>`;
    }
    if (t === 'echeances') {
      const e = S.calcIn.ech, r = C.RULES[e.rule];
      let input = null;
      if (r.input === 'month') { const m = /^(\d{4})-(\d{2})$/.exec(e.month || ''); if (m) input = { y: +m[1], m: +m[2] - 1 }; }
      else if (r.input === 'year') { if (Number.isFinite(+e.year) && +e.year > 2000) input = { y: +e.year }; }
      else if (r.input === 'cloture') { const c = C.parseISO(e.cloture); if (c) input = { c }; }
      else if (r.input === 'quarter') { if (Number.isFinite(+e.year) && +e.year > 2000) input = { y: +e.year, q: +e.quarter }; }
      if (!input) return `<div class="note blu">Renseigne la période : l'échéance s'affiche ici.</div>`;
      const d = C.deadline(e.rule, input, B);
      if (!d.ok) return `<div class="note red">${esc(d.error)}</div>`;
      return `<div class="card"><div class="eyebrow">Échéance</div><div class="bigdate">${esc(dateFR(d.effective, true))}</div>
        <p>Date légale d'après le Code : ${esc(dateFR(d.legal, true))}${d.reported ? ' · <b>reportée</b> (jour non ouvrable)' : ''}</p>
        ${d.notes.map(n => `<div class="note">${esc(n)}</div>`).join('')}
        <div class="acts">${ref(d.fiche, 'Voir la fiche')}${ref('ech-report-non-ouvrable', 'Règle de report')}</div></div>`;
    }
    if (t === 'acomptes') {
      const a = S.calcIn.acp;
      if (!String(a.impot).trim() || !a.cloture) return `<div class="note blu">Renseigne l'impôt de l'exercice précédent et la date de clôture.</div>`;
      const r = C.acomptes({ impot: a.impot, cloture: a.cloture, type: a.type, artisanPF: a.artisan }, B);
      if (!r.ok) return `<div class="note red">${esc(r.error)}</div>`;
      return `<div class="card"><div class="eyebrow">Acomptes provisionnels</div><table class="tbl"><thead><tr><th>Acompte</th><th>Échéance</th><th class="n">Montant</th></tr></thead><tbody>
        ${r.rows.map(x => `<tr><td>${x.n}${x.n === 1 ? 'er' : 'e'}</td><td>${esc(dateFR(x.effective, true))}${x.effective !== x.legal ? `<br><small>légale : ${esc(dateFR(x.legal))}</small>` : ''}${x.note ? `<br><small>${esc(x.note)}</small>` : ''}</td><td class="n">${esc(money(x.montant))}</td></tr>`).join('')}
        <tr class="tot"><td colspan="2">Total des trois acomptes</td><td class="n">${esc(money(r.total))}</td></tr></tbody></table>
        ${r.warnings.map(w => `<div class="note">${esc(w)}</div>`).join('')}<div class="acts">${ref('ech-acomptes', 'Voir la fiche')}</div></div>`;
    }
    const v = S.calcIn.tva;
    if (!String(v.montant).trim()) return `<div class="note blu">Renseigne un montant.</div>`;
    const r = C.tva(v);
    if (!r.ok) return `<div class="note red">${esc(r.error)}</div>`;
    return `<div class="card"><div class="eyebrow">TVA à ${r.taux} %</div><table class="tbl"><tbody><tr><td>Montant hors taxe</td><td class="n">${esc(money(r.ht))}</td></tr><tr><td>TVA</td><td class="n">${esc(money(r.tva))}</td></tr><tr class="tot"><td>Montant TTC</td><td class="n">${esc(money(r.ttc))}</td></tr></tbody></table>
      <div class="note">Le taux se choisit par produit ou service, jamais par secteur d'activité.</div><div class="acts">${ref('tva-taux', 'Voir la fiche')}</div></div>`;
  }

  /* ---------- Bibliothèque ---------- */
  function pageLib() {
    const tabs = [['sources', 'Sources officielles'], ['favoris', 'Favoris'], ['notes', 'Mes notes']];
    let body = '';
    if (S.libTab === 'sources') {
      body = `<div class="note blu">Hiérarchie des sources : JORT, puis texte consolidé, puis texte d'application ou note commune, puis FAQ ou page pédagogique.</div>` +
        [1, 2, 3, 4].map(r => {
          const list = S.sources.filter(s => s.rang === r);
          if (!list.length) return '';
          return `<div class="card src"><div class="eyebrow">Rang ${r} : ${esc(RANG[r])}</div><ul>${list.map(s => {
            const u = safeUrl(s.url);
            return `<li>${u ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(s.libelle)}</a>` : esc(s.libelle)}<br><small>${esc(s.edition)} · ${s.langue === 'ar' ? 'texte en arabe' : 'texte en français'}${s.note ? ' · ' + esc(s.note) : ''}</small></li>`;
          }).join('')}</ul></div>`;
        }).join('');
    } else if (S.libTab === 'favoris') {
      const favs = (STO.get('favs', []) || []).map(id => S.ficheById.get(id)).filter(Boolean);
      body = favs.length ? favs.map(row).join('') : `<div class="empty">Aucun favori. Ouvre une fiche et choisis « Ajouter aux favoris ».</div>`;
    } else {
      const notes = STO.get('notes', {}) || {};
      const ids = Object.keys(notes).filter(id => S.ficheById.has(id) && notes[id].t);
      body = ids.length ? ids.map(id => { const f = S.ficheById.get(id); return `<button class="row s-sec" data-act="open" data-id="${esc(id)}"><span class="t">${esc(f.titre)}</span><small>${esc(excerpt(notes[id].t, 200))}</small></button>`; }).join('') : `<div class="empty">Aucune note. Ajoute-en depuis une fiche.</div>`;
    }
    return `<div class="page"><div class="eyebrow">Bibliothèque</div><h1>Textes, favoris et notes</h1>
      <p class="lead">Les textes officiels restent à la source : l'app renvoie vers les PDF de jibaya.tn et ne recopie pas les contenus d'éditeurs privés.</p>
      <div class="chips">${tabs.map(t => `<button class="chip${S.libTab === t[0] ? ' on' : ''}" data-act="libtab" data-v="${t[0]}">${esc(t[1])}</button>`).join('')}</div>${body}</div>`;
  }

  /* ---------- Plus ---------- */
  function pageMore() {
    if (S.sub === 'verif') return subVerif();
    if (S.sub === 'feries') return subFeries();
    if (S.sub === 'sauv') return subSauv();
    if (S.sub === 'apropos') return subApropos();
    const item = (act, v, icon, t, s) => `<button data-act="${act}" data-v="${v}">${ic(icon)}<span><b>${esc(t)}</b><small>${esc(s)}</small></span></button>`;
    const dark = document.documentElement.getAttribute('data-theme') === 'dark';
    return `<div class="page"><div class="eyebrow">Plus</div><h1>Réglages et contrôles</h1><p class="lead">${esc(APP)} · bibliothèque ${esc(S.manifest.version)}</p>
      <div class="menu">
        ${item('sub', 'verif', 'alert', 'Registre des points à vérifier', 'Contradictions entre sources, articles à relever')}
        ${item('sub', 'feries', 'cal', 'Jours fériés', 'Report des échéances : fêtes fixes et religieuses')}
        ${item('sub', 'sauv', 'save', 'Sauvegarde', 'Exporter ou importer favoris, notes, jours fériés ajoutés')}
        ${item('theme', '', dark ? 'sun' : 'moon', dark ? 'Thème clair' : 'Thème sombre', 'Bascule entre les deux thèmes')}
        ${item('sub', 'apropos', 'shield', 'À propos, sécurité et limites', 'Ce que fait l\'app, ce qu\'elle ne fait pas')}
      </div></div>`;
  }
  const back = () => `<button class="back" data-act="back">← Retour</button>`;
  function subVerif() {
    const bad = S.fiches.filter(f => f.confiance === 'A_VERIFIER' || f.statut === 'A_VERIFIER');
    const sec = S.fiches.filter(f => f.confiance === 'SECONDAIRE' && !bad.includes(f));
    const item = f => `<button class="row ${f.confiance === 'A_VERIFIER' ? 's-bad' : 's-sec'}" data-act="open" data-id="${esc(f.id)}"><span class="t">${esc(f.titre)}</span><small>${esc(f.note_verif || '')}</small></button>`;
    return `<div class="page">${back()}<div class="eyebrow">Registre</div><h1>Points à vérifier</h1>
      <p class="lead">Contradictions entre les deux recherches, valeurs sans texte officiel relu, articles à relever. À traiter avant d'utiliser ces fiches avec un client.</p>
      <div class="card"><div class="eyebrow">À vérifier (${bad.length})</div>${bad.map(item).join('')}</div>
      <div class="card"><div class="eyebrow">Source secondaire : article ou valeur à relire (${sec.length})</div>${sec.map(item).join('')}</div></div>`;
  }
  function subFeries() {
    const extra = STO.get('feries', []) || [];
    const all = effBareme().jours_feries.slice().sort((a, b) => a.date.localeCompare(b.date));
    return `<div class="page">${back()}<div class="eyebrow">Report des échéances</div><h1>Jours fériés</h1>
      <p class="lead">${esc(S.bareme.jours_feries_note)}</p>
      <div class="card"><div class="eyebrow">Ajouter un jour férié ou un jour de fermeture</div>
        <div class="grid2">${field('Date', '<input type="date" id="fd">')}${field('Libellé', '<input id="fl" maxlength="80" placeholder="Ex. Aïd el-Fitr (confirmé)">')}</div>
        <div class="acts"><button class="btn pri" data-act="ferieadd">Ajouter</button></div></div>
      <div class="card">${all.map(h => `<div class="kv"><b>${esc(dateFR(h.date, true))}</b><span>${esc(h.label)}${h.type === 'religieux' && h.confirme === false ? ' <span class="tag">prévisionnel</span>' : ''}${h.type === 'perso' ? ` <button class="btn sm" data-act="feriedel" data-v="${esc(h.date)}">Retirer</button>` : ''}</span></div>`).join('')}</div>
      <p class="disc">${extra.length} jour(s) ajouté(s) par toi, stockés sur cet appareil.</p></div>`;
  }
  function subSauv() {
    return `<div class="page">${back()}<div class="eyebrow">Sauvegarde</div><h1>Tes données</h1>
      <p class="lead">Favoris, notes, recherches récentes et jours fériés ajoutés restent sur cet appareil (stockage du navigateur). La bibliothèque juridique, elle, est publique et se met à jour avec l'app.</p>
      <div class="card"><div class="acts"><button class="btn pri" data-act="export">${ic('save')} Exporter une sauvegarde (.json)</button><button class="btn" data-act="import">Importer une sauvegarde</button></div>
        <input type="file" id="impfile" accept="application/json,.json" class="sr" tabindex="-1">
        <div class="note">Le fichier exporté n'est pas chiffré : il contient tes notes. Garde-le dans un endroit privé.</div></div>
      <div class="card"><div class="eyebrow">Zone sensible</div><p>Efface favoris, notes, historique et jours fériés ajoutés sur cet appareil.</p><div class="acts"><button class="btn dng" data-act="reset">Effacer les données de cet appareil</button></div></div></div>`;
  }
  function subApropos() {
    const m = S.manifest;
    return `<div class="page">${back()}<div class="eyebrow">À propos</div><h1>${esc(APP)}</h1>
      <div class="card"><p>Application de référence fiscale tunisienne pour ton usage personnel : recherche plein texte, fiches pratiques, calculateurs et calendrier, hors ligne.</p>
      <p>Bibliothèque ${esc(m.version)} · ${m.nb_fiches} fiches · générée le ${esc(dateFR(m.genere_le.slice(0, 10)))} · empreinte ${esc(m.hash)}.</p></div>
      <div class="card"><div class="eyebrow">Principes</div><ul>
        <li>Chaque fiche porte sa source, son article (ou la mention « à préciser »), son statut, ses dates d'effet, sa date de vérification et son niveau de confiance.</li>
        <li>Les règles expirées ou abrogées sont conservées pour recalculer le passé mais signalées. Le projet de loi de finances 2027 est marqué PROJET.</li>
        <li>Les taux et échéances dépendent du contribuable : jamais une valeur unique par impôt.</li>
        <li>${esc(DISCLAIMER)}</li></ul></div>
      <div class="card"><div class="eyebrow">Sécurité</div><ul>
        <li>Aucun serveur, aucun compte, aucune clé : tout fonctionne dans le navigateur et hors ligne.</li>
        <li>Aucune dépendance externe en ligne : la seule bibliothèque (MiniSearch) est embarquée, version figée.</li>
        <li>Politique de sécurité du contenu (CSP) restrictive : aucun script ni style en ligne, aucune connexion sortante.</li>
        <li>Notes et favoris restent sur cet appareil. Limite : sans chiffrement, une personne qui utilise ton navigateur peut les lire.</li></ul></div>
      <div class="card"><div class="eyebrow">Limites connues</div><ul>
        <li>Le report des échéances repose sur la pratique de la DGI : aucun article de loi n'a été identifié.</li>
        <li>Les dates des fêtes religieuses sont prévisionnelles.</li>
        <li>Les fiches « source secondaire » doivent être relues à la source avant usage client.</li></ul></div></div>`;
  }

  /* ---------- Coquille ---------- */
  const NAV = [['home', 'Accueil', 'home'], ['calc', 'Calculateurs', 'calc'], ['lib', 'Bibliothèque', 'book'], ['more', 'Plus', 'more']];
  function shell() {
    const dark = document.documentElement.getAttribute('data-theme') === 'dark';
    const nav = cls => NAV.map(n => `<button class="${S.view === n[0] ? 'on' : ''}" data-act="nav" data-v="${n[0]}"${S.view === n[0] ? ' aria-current="page"' : ''}>${ic(n[2])}<span>${n[1]}</span></button>`).join('');
    let page = '';
    if (!S.data) page = `<div class="page"><div class="note red">Impossible de charger la bibliothèque. Vérifie la connexion puis recharge la page.</div></div>`;
    else page = S.view === 'home' ? pageHome() : S.view === 'calc' ? pageCalc() : S.view === 'lib' ? pageLib() : pageMore();
    return `<div class="shell"><aside class="side"><div class="brand-s"><span class="mono">SG</span><span>${esc(APP)}</span></div>${nav()}<div class="sp"></div><button data-act="theme">${ic(dark ? 'sun' : 'moon')}<span>${dark ? 'Thème clair' : 'Thème sombre'}</span></button></aside>
      <div class="main"><header class="top"><span class="mono">SG</span><div class="ttl">${esc(APP)}</div><button class="ib" data-act="theme" aria-label="Changer de thème">${ic(dark ? 'sun' : 'moon')}</button></header><main id="page">${page}</main></div>
      <nav class="bottom" aria-label="Navigation principale">${nav()}</nav></div>`;
  }
  function render() { $('#app').innerHTML = shell(); }

  /* ---------- Actions ---------- */
  function setPath(path, val) {
    const [a, b] = path.split('.');
    if (a === 'flt') { if (val) S.flt[b] = val; else delete S.flt[b]; return; }
    if (a === 'q') { S.q = val; return; }
    S.calcIn[a][b] = val;
  }
  let noteT = null;
  function onField(e) {
    const el = e.target.closest('[data-k]');
    if (!el) return;
    const k = el.dataset.k;
    if (k === 'note') {
      const id = el.dataset.id, txt = el.value.slice(0, 5000);
      clearTimeout(noteT);
      noteT = setTimeout(async () => {
        const notes = Object.assign({}, STO.get('notes', {}) || {});
        if (txt.trim()) notes[id] = { t: txt, u: Date.now() }; else delete notes[id];
        await save('notes', notes);
      }, 500);
      return;
    }
    const val = el.type === 'checkbox' ? el.checked : el.value;
    // la recherche se déclenche à la frappe, les autres champs au changement
    if (k === 'q' && e.type !== 'input') return;
    setPath(k, val);
    if (k === 'q' || k.startsWith('flt.')) {
      const x = $('#xres'); if (x) x.innerHTML = homeResults();
      if (k.startsWith('flt.')) updateChips();
      return;
    }
    if (e.type === 'input' && el.tagName === 'SELECT') return;
    if (k === 'pen.kind' || k === 'ech.rule' || k === 'acp.type') { const f = $('#calcform'); if (f) f.innerHTML = calcForm(); }
    const r = $('#calcres'); if (r) r.innerHTML = calcResult();
  }
  function updateChips() {
    document.querySelectorAll('.chips [data-act="impot"]').forEach(b => b.classList.toggle('on', (b.dataset.v || '') === (S.flt.impot || '')));
  }
  function penaltyText() {
    const p = S.calcIn.pen;
    const r = C.computePenalty({ kind: p.kind, principal: p.principal, due: p.due, pay: p.pay, applyReport: p.report, majore20: p.m20, reconnaissance30: p.rec }, effBareme());
    if (!r.ok) return '';
    return [`${APP} — pénalités de retard (${r.label || ''})`, `Impôt principal : ${money(r.principal)}`, `Échéance retenue : ${dateFR(r.due_eff)} · paiement : ${dateFR(p.pay)} · ${r.months} mois`]
      .concat(r.lines.map(l => `${l.label} : ${money(l.m / 1000)}`)).concat([`Total des pénalités : ${money(r.total)}`, `Barème : ${r.articles}`, 'Résultat indicatif : à confronter au texte officiel.']).join('\n');
  }
  async function copy(text, okMsg) {
    try { await navigator.clipboard.writeText(text); toast(okMsg || 'Copié.'); } catch (e) { toast('Copie impossible sur ce navigateur.', true); }
  }
  function download(name, text) {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  const ID_RE = /^[a-z0-9-]{1,80}$/;
  async function importData(file) {
    try {
      if (file.size > 2e6) throw new Error('Fichier trop volumineux.');
      const o = JSON.parse(await file.text());
      if (!o || o.app !== 'sgc-repere-fiscal' || o.v !== 1) throw new Error("Ce fichier n'est pas une sauvegarde de cette app.");
      const favs = new Set(STO.get('favs', []) || []);
      (Array.isArray(o.favs) ? o.favs : []).forEach(id => { if (typeof id === 'string' && ID_RE.test(id) && S.ficheById.has(id)) favs.add(id); });
      const notes = Object.assign({}, STO.get('notes', {}) || {});
      Object.entries(o.notes && typeof o.notes === 'object' ? o.notes : {}).forEach(([id, n]) => {
        if (!ID_RE.test(id) || !S.ficheById.has(id) || !n || typeof n.t !== 'string') return;
        const u = Number(n.u) || 0;
        if (!notes[id] || (notes[id].u || 0) < u) notes[id] = { t: n.t.slice(0, 5000), u };
      });
      const fer = new Map((STO.get('feries', []) || []).map(h => [h.date, h]));
      (Array.isArray(o.feries) ? o.feries : []).forEach(h => { if (h && C.parseISO(h.date) && typeof h.label === 'string') fer.set(h.date, { date: h.date, label: h.label.slice(0, 80) }); });
      const hist = [...new Set([...(STO.get('hist', []) || []), ...(Array.isArray(o.hist) ? o.hist.filter(x => typeof x === 'string').map(x => x.slice(0, 120)) : [])])].slice(0, 8);
      await save('favs', [...favs]); await save('notes', notes); await save('feries', [...fer.values()]); await save('hist', hist);
      toast('Sauvegarde importée.');
      render();
    } catch (e) { toast(e.message || 'Import impossible.', true); }
  }

  async function onClick(e) {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const act = el.dataset.act, v = el.dataset.v, id = el.dataset.id;
    if (act === 'ovclose') { if (e.target === el) closeSheet(); return; }
    switch (act) {
      case 'nav': closeSheet(); S.view = v; S.sub = null; render(); window.scrollTo(0, 0); break;
      case 'theme': { const t = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'; document.documentElement.setAttribute('data-theme', t); try { localStorage.setItem('srf.theme', t); } catch (er) { /* ignoré */ } const m = document.querySelector('meta[name=theme-color]'); if (m) m.setAttribute('content', t === 'dark' ? '#0f1524' : '#14305f'); render(); break; }
      case 'impot': S.flt.impot = v || undefined; if (!v) delete S.flt.impot; { const x = $('#xres'); if (x) x.innerHTML = homeResults(); updateChips(); } break;
      case 'clearflt': S.q = ''; S.flt = {}; render(); break;
      case 'recent': S.q = v; render(); break;
      case 'calnav': { calInit(); const d = +el.dataset.d; let m = S.cal.m0 + d, y = S.cal.y; if (m < 0) { m = 11; y--; } if (m > 11) { m = 0; y++; } S.cal = { y, m0: m }; $('#xres').innerHTML = homeResults(); break; }
      case 'open': openFiche(id); break;
      case 'close': closeSheet(); break;
      case 'fav': {
        const favs = new Set(STO.get('favs', []) || []);
        if (favs.has(id)) favs.delete(id); else favs.add(id);
        await save('favs', [...favs]);
        const f = S.ficheById.get(id); const sh = document.querySelector('.ov'); if (sh) { sh.remove(); document.body.insertAdjacentHTML('beforeend', ficheHTML(f)); }
        if (!S.sheet) render();
        else { const keep = $('#page'); if (keep && S.view === 'home' && !S.sub) { const x = $('#xres'); if (x) x.innerHTML = homeResults(); } }
        break;
      }
      case 'gocalc': closeSheet(); S.view = 'calc'; S.calcTab = v; render(); window.scrollTo(0, 0); break;
      case 'copyf': { const f = S.ficheById.get(id); copy(`${f.titre}\n${f.reponse}\nArticle(s) : ${f.articles.map(a => a.label || a.code + ' ' + a.num).join(' ; ') || 'à préciser'}\nVérifié le ${dateFR(f.verifie_le)} (${CONF[f.confiance][0]}). ${DISCLAIMER}`, 'Réponse copiée.'); break; }
      case 'calctab': S.calcTab = v; render(); break;
      case 'copypen': copy(penaltyText(), 'Détail copié.'); break;
      case 'libtab': S.libTab = v; render(); break;
      case 'sub': S.sub = v; render(); window.scrollTo(0, 0); break;
      case 'back': S.sub = null; render(); break;
      case 'ferieadd': {
        const d = $('#fd').value, l = $('#fl').value.trim().slice(0, 80);
        if (!C.parseISO(d) || !l) { toast('Renseigne une date et un libellé.', true); break; }
        const list = (STO.get('feries', []) || []).filter(h => h.date !== d); list.push({ date: d, label: l });
        await save('feries', list); render(); toast('Jour férié ajouté.'); break;
      }
      case 'feriedel': await save('feries', (STO.get('feries', []) || []).filter(h => h.date !== v)); render(); break;
      case 'export': download(`sgc-repere-fiscal-sauvegarde-${todayISO()}.json`, JSON.stringify({ app: 'sgc-repere-fiscal', v: 1, exporte_le: new Date().toISOString(), favs: STO.get('favs', []) || [], notes: STO.get('notes', {}) || {}, feries: STO.get('feries', []) || [], hist: STO.get('hist', []) || [] }, null, 1)); toast('Sauvegarde exportée.'); break;
      case 'import': $('#impfile').click(); break;
      case 'reset': if (await ask('Effacer favoris, notes, historique et jours fériés ajoutés sur cet appareil ? Cette action est définitive : exporte une sauvegarde avant si besoin.', 'Effacer', true)) { await STO.clear(); toast('Données effacées.'); S.sub = null; render(); } break;
    }
  }

  /* ---------- Démarrage ---------- */
  async function init() {
    const stoOk = await STO.init();
    try { await load(); } catch (e) { S.data = false; }
    render();
    if (!stoOk) toast("Stockage du navigateur indisponible : favoris et notes ne seront pas conservés.", true);
    document.addEventListener('click', onClick);
    document.addEventListener('input', onField);
    document.addEventListener('change', e => { if (e.target && e.target.id === 'impfile') { const f = e.target.files[0]; if (f) importData(f); e.target.value = ''; return; } onField(e); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && S.sheet) closeSheet(); });
    document.addEventListener('visibilitychange', () => { const h = $('#hi'); if (h && !document.hidden) h.textContent = `${greet()} ${NAME}`; });
    if ('serviceWorker' in navigator && !window.__SRF_DATA && /^https?:/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => { /* hors ligne indisponible */ });
  }
  init();
})();
