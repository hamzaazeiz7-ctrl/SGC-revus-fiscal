/* SGC Repère Fiscal — moteur de calcul (fonctions pures, sans accès réseau ni stockage).
   Toutes les règles viennent de data/baremes.json (versionné) : on peut recalculer une année passée. */
(function (root) {
  'use strict';

  const pad = n => String(n).padStart(2, '0');
  const iso = d => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  function parseISO(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
    if (!m) return null;
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] ? d : null;
  }
  const addDays = (d, n) => new Date(d.getTime() + n * 864e5);
  const daysBetween = (a, b) => Math.round((b.getTime() - a.getTime()) / 864e5);
  const monthIdx = d => d.getUTCFullYear() * 12 + d.getUTCMonth();
  const mk = (y, m0, day) => new Date(Date.UTC(y, m0, day));
  const endOfMonth = (y, m0) => new Date(Date.UTC(y, m0 + 1, 0));

  /* ---------- Argent : tout en millimes entiers (TND à 3 décimales) ---------- */
  const toMillimes = x => Math.round(Number(x) * 1000);
  const fromMillimes = m => m / 1000;
  function parseAmount(str) {
    if (typeof str === 'number') return isFinite(str) ? str : NaN;
    const s = String(str == null ? '' : str).replace(/[\s  ]/g, '').replace(',', '.');
    if (!/^-?\d+(\.\d+)?$/.test(s)) return NaN;
    return Number(s);
  }
  // pourcentage exprimé en centièmes de point (1,25 % -> 125) pour éviter les erreurs de virgule flottante
  const bp = pct => Math.round(pct * 100);
  const applyBp = (millimes, bpVal, times = 1) => Math.round((millimes * bpVal * times) / 10000);

  /* ---------- Jours fériés et jours ouvrables ---------- */
  function holidaySet(list) {
    const s = new Map();
    (list || []).forEach(h => s.set(h.date, h));
    return s;
  }
  function isWorkingDay(d, hol) {
    const w = d.getUTCDay();
    if (w === 0 || w === 6) return false;
    return !(hol && hol.has(iso(d)));
  }
  function nextWorkingDay(d, hol) {
    let x = d;
    while (!isWorkingDay(x, hol)) x = addDays(x, 1);
    return x;
  }
  // Explique pourquoi une date est reportée (week-end, férié, férié prévisionnel)
  function whyNotWorking(d, hol) {
    const w = d.getUTCDay();
    if (w === 6) return 'samedi';
    if (w === 0) return 'dimanche';
    const h = hol && hol.get(iso(d));
    return h ? h.label : null;
  }

  /* ---------- Pénalités de retard (CDPF art. 81, 82, 86, 87) ---------- */
  function pickPenaltyVersion(bareme, dueISO) {
    return (bareme.penalites || []).find(v => v.valid_from <= dueISO && (!v.valid_to || v.valid_to >= dueISO)) || null;
  }

  // Nombre de mois de retard (art. 87) : du lendemain de l'échéance jusqu'à la fin du mois du paiement ;
  // tout mois commencé compte pour un mois entier.
  function monthsLate(due, pay) {
    if (pay.getTime() <= due.getTime()) return 0;
    const start = addDays(due, 1);
    return monthIdx(pay) - monthIdx(start) + 1;
  }

  /**
   * @param {object} p {kind:'spontane'|'controle', principal:number(DT), due:'YYYY-MM-DD', pay:'YYYY-MM-DD',
   *   applyReport:boolean, majore20:boolean, reconnaissance30:boolean}
   * @param {object} bareme contenu de data/baremes.json
   */
  function computePenalty(p, bareme) {
    const warnings = [];
    const principalDT = parseAmount(p.principal);
    if (!(principalDT >= 0)) return { ok: false, error: "Le montant de l'impôt doit être un nombre positif." };
    let due = parseISO(p.due), pay = parseISO(p.pay);
    if (!due) return { ok: false, error: "La date d'échéance est invalide." };
    if (!pay) return { ok: false, error: 'La date de paiement est invalide.' };
    const hol = holidaySet(bareme.jours_feries);
    const ver = pickPenaltyVersion(bareme, iso(due));
    if (!ver) return { ok: false, error: "Le barème des pénalités applicable à cette échéance (avant le 1er janvier 2024) n'est pas encodé : relire le CDPF de l'époque." };

    let dueEff = due;
    let reported = false;
    if (p.applyReport !== false) {
      dueEff = nextWorkingDay(due, hol);
      reported = dueEff.getTime() !== due.getTime();
      if (reported) warnings.push(`Échéance reportée du ${fmt(due)} (${whyNotWorking(due, hol)}) au ${fmt(dueEff)} selon la pratique de la DGI.`);
      const h = hol.get(iso(due));
      if (h && h.confirme === false) warnings.push(`Le jour férié « ${h.label} » est prévisionnel : confirmer la date.`);
    }

    const principal = toMillimes(principalDT);
    const months = monthsLate(dueEff, pay);
    const days = Math.max(0, daysBetween(dueEff, pay));
    const lines = [];
    if (months === 0) {
      return { ok: true, due_eff: iso(dueEff), reported, months: 0, days: 0, lines: [], total_m: 0, total: 0, capped: false, min_applied: false,
        warnings: warnings.concat(['Paiement dans le délai : aucune pénalité de retard.']), version: ver.id, articles: ver.articles, source: ver.source };
    }

    let rateBp, fixeBp, fixeLabel = null, label;
    if (p.kind === 'controle') {
      const c = ver.controle;
      if (p.reconnaissance30) {
        rateBp = bp(ver.reconnaissance_30j.taux_mensuel_pct);
        fixeBp = bp(ver.reconnaissance_30j.fixe_pct);
        warnings.push("Reconnaissance de dette avec paiement sous 30 jours : taux et réduction issus de la recherche 1 (confiance SECONDAIRE). À vérifier dans l'art. 82.");
        label = 'Art. 82, reconnaissance de dette';
      } else {
        rateBp = bp(c.taux_mensuel_pct);
        fixeBp = bp(p.majore20 ? c.fixe_majore_pct : c.fixe_pct);
        label = 'Art. 82';
        if (p.majore20) warnings.push("Pénalité fixe de 20 % : le champ d'application exact est à relire dans l'art. 82 (réduit depuis le 1er janvier 2024).");
      }
      fixeLabel = `Pénalité fixe (${fixeBp / 100} %)`;
      lines.push({ label: `Pénalité de retard (${String(rateBp / 100).replace('.', ',')} % × ${months} mois)`, m: applyBp(principal, rateBp, months) });
      lines.push({ label: fixeLabel, m: applyBp(principal, fixeBp) });
    } else {
      const s = ver.spontane;
      rateBp = bp(s.taux_mensuel_pct);
      label = 'Art. 81';
      lines.push({ label: `Pénalité de retard (${String(rateBp / 100).replace('.', ',')} % × ${months} mois)`, m: applyBp(principal, rateBp, months) });
      if (days > s.fixe_apres_jours) {
        lines.push({ label: `Pénalité fixe (${s.fixe_pct} %, retard de plus de ${s.fixe_apres_jours} jours)`, m: applyBp(principal, bp(s.fixe_pct)) });
      } else {
        // cas limite : plus de 60 jours si on mesure jusqu'à la fin du mois du paiement
        const jusquaFinMois = daysBetween(dueEff, endOfMonth(pay.getUTCFullYear(), pay.getUTCMonth()));
        if (jusquaFinMois > s.fixe_apres_jours) {
          warnings.push(`Cas limite : ${days} jours jusqu'au paiement (pas de pénalité fixe), mais ${jusquaFinMois} jours jusqu'à la fin du mois du paiement. Le texte lu ne dit pas lequel retenir : à vérifier dans l'art. 81.`);
        }
      }
    }
    let total = lines.reduce((a, l) => a + l.m, 0);
    let capped = false, minApplied = false;
    if (ver.plafond === 'principal' && total > principal) { total = principal; capped = true; }
    const minM = toMillimes(ver.minimum_dt);
    if (total < minM) { total = minM; minApplied = true; }
    return {
      ok: true, kind: p.kind, label, due_eff: iso(dueEff), reported, months, days, lines, total_m: total, total: fromMillimes(total),
      principal: principalDT, capped, min_applied: minApplied, warnings, version: ver.id, articles: ver.articles, source: ver.source
    };
  }

  /* ---------- Échéances ---------- */
  const PRIVILEGED_WARN = 'Échéance théorique d\'après le Code ; confronter au calendrier DGI du mois.';

  function fmt(d) { return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`; }

  // Les règles : chaque fonction reçoit des entrées numériques et renvoie la date légale (UTC).
  const RULES = {
    mensuelle_pf: { label: 'Déclaration mensuelle — personne physique', fiche: 'ech-mensuelle-pf', input: 'month', legal: ({ y, m }) => mk(y, m + 1, 15) },
    mensuelle_pm_tele: { label: 'Déclaration mensuelle — société télédéclarante', fiche: 'ech-mensuelle-pm-tele', input: 'month', legal: ({ y, m }) => mk(y, m + 1, 20) },
    mensuelle_pm_papier: { label: 'Déclaration mensuelle — société non télédéclarante', fiche: 'ech-mensuelle-pm-papier', input: 'month', legal: ({ y, m }) => mk(y, m + 1, 28) },
    employeur: { label: "Déclaration annuelle de l'employeur", fiche: 'ech-employeur', input: 'year', legal: ({ y }) => mk(y + 1, 3, 30) },
    is_annuelle: { label: 'Déclaration annuelle de l\'IS', fiche: 'ech-is-annuelle', input: 'cloture', legal: ({ c }) => mk(c.getUTCFullYear(), c.getUTCMonth() + 3, 25) },
    is_provisoire_modif: { label: "IS : limite de modification d'une déclaration provisoire (sociétés auditées)", fiche: 'ech-is-annuelle', input: 'cloture', legal: ({ c }) => mk(c.getUTCFullYear(), c.getUTCMonth() + 6, 25) },
    irpp_capitaux: { label: 'IRPP — capitaux mobiliers, fonciers, revenus étrangers', fiche: 'ech-irpp-annuelle', input: 'year', legal: ({ y }) => mk(y + 1, 1, 25) },
    irpp_commercants: { label: 'IRPP — commerçants', fiche: 'ech-irpp-annuelle', input: 'year', legal: ({ y }) => mk(y + 1, 3, 25) },
    irpp_services_bnc: { label: 'IRPP — services, industriels, BNC, plusieurs catégories', fiche: 'ech-irpp-annuelle', input: 'year', legal: ({ y }) => mk(y + 1, 4, 25) },
    irpp_artisans: { label: 'IRPP — artisans', fiche: 'ech-irpp-annuelle', input: 'year', legal: ({ y }) => mk(y + 1, 6, 25) },
    irpp_agri_peche: { label: 'IRPP — agriculture et pêche', fiche: 'ech-irpp-annuelle', input: 'year', legal: ({ y }) => mk(y + 1, 7, 25) },
    irpp_salaries: { label: 'IRPP — salariés et pensionnés', fiche: 'ech-irpp-annuelle', input: 'year', legal: ({ y }) => mk(y + 1, 11, 5) },
    cnss_trimestre: { label: 'CNSS — déclaration et paiement trimestriels', fiche: 'cnss-echeances', input: 'quarter', legal: ({ y, q }) => mk(y, q * 3, 15) },
    rne: { label: 'États financiers au RNE', fiche: 'rne-etats-financiers', input: 'cloture', legal: ({ c }) => endOfMonth(c.getUTCFullYear(), c.getUTCMonth() + 7) }
  };

  /**
   * @param {string} rule clé de RULES
   * @param {object} input selon la règle: {y,m} (m = mois de la période, 0-11), {y}, {c: Date de clôture}, {y,q} (q = trimestre 1-4)
   */
  function deadline(rule, input, bareme) {
    const r = RULES[rule];
    if (!r) return { ok: false, error: 'Règle inconnue.' };
    const hol = holidaySet(bareme.jours_feries);
    const legal = r.legal(input);
    const eff = nextWorkingDay(legal, hol);
    const reported = eff.getTime() !== legal.getTime();
    const notes = [];
    if (reported) notes.push(`Le ${fmt(legal)} est un jour non ouvrable (${whyNotWorking(legal, hol)}) : report au ${fmt(eff)} selon la pratique de la DGI.`);
    const h = hol.get(iso(legal));
    if (h && h.confirme === false) notes.push(`Le jour férié « ${h.label} » est prévisionnel.`);
    if (rule.startsWith('cnss')) notes.push('Le 20 (BTP à chantiers dispersés) et le 25 (totalement exportatrices) existent : voir la fiche.');
    notes.push(PRIVILEGED_WARN);
    return { ok: true, rule, label: r.label, fiche: r.fiche, legal: iso(legal), effective: iso(eff), reported, notes };
  }

  /** Acomptes provisionnels : 3 × 30 % de l'impôt de l'année précédente, aux 6e, 9e et 12e mois suivant la clôture. */
  function acomptes(p, bareme) {
    const impot = parseAmount(p.impot);
    const c = parseISO(p.cloture);
    if (!(impot >= 0)) return { ok: false, error: "L'impôt de l'exercice précédent doit être un nombre positif." };
    if (!c) return { ok: false, error: 'La date de clôture est invalide.' };
    const hol = holidaySet(bareme.jours_feries);
    const day = p.type === 'PF' ? 25 : 28;
    const base = toMillimes(impot);
    const each = applyBp(base, 3000);
    const rows = [6, 9, 12].map((k, i) => {
      const legal = mk(c.getUTCFullYear(), c.getUTCMonth() + k, day);
      const eff = nextWorkingDay(legal, hol);
      let montant = each;
      let note = null;
      if (i === 0 && p.artisanPF && p.type === 'PF') { montant = 0; note = 'Artisan personne physique : premier acompte exonéré.'; }
      return { n: i + 1, legal: iso(legal), effective: iso(eff), montant_m: montant, montant: fromMillimes(montant), note };
    });
    const warnings = ['Dus à partir de la deuxième année d\'activité ; agriculture, pêche et régime forfaitaire (art. 44 bis) sont exclus.'];
    return { ok: true, rows, total: fromMillimes(rows.reduce((a, r) => a + r.montant_m, 0)), warnings };
  }

  /** TVA : conversion HT <-> TTC, arrondie au millime. */
  function tva(p) {
    const amount = parseAmount(p.montant);
    const rate = Number(p.taux);
    if (!(amount >= 0)) return { ok: false, error: 'Le montant doit être un nombre positif.' };
    if (![19, 13, 7].includes(rate)) return { ok: false, error: 'Taux de TVA non reconnu.' };
    const m = toMillimes(amount);
    let ht, ttc;
    if (p.sens === 'ttc_ht') { ttc = m; ht = Math.round((m * 100) / (100 + rate)); }
    else { ht = m; ttc = Math.round((m * (100 + rate)) / 100); }
    return { ok: true, ht: fromMillimes(ht), tva: fromMillimes(ttc - ht), ttc: fromMillimes(ttc), taux: rate };
  }

  /** Obligations qui tombent dans un mois donné (hypothèse : exercice clos le 31/12). */
  function monthObligations(y, m0, bareme) {
    const out = [];
    const push = (rule, input, extra) => { const d = deadline(rule, input, bareme); if (d.ok) out.push(Object.assign({}, d, extra || {})); };
    const prev = m0 === 0 ? { y: y - 1, m: 11 } : { y, m: m0 - 1 };
    push('mensuelle_pf', prev, { profil: 'PF' });
    push('mensuelle_pm_tele', prev, { profil: 'PM télédéclarante' });
    push('mensuelle_pm_papier', prev, { profil: 'PM non télédéclarante' });
    if ([0, 3, 6, 9].includes(m0)) push('cnss_trimestre', m0 === 0 ? { y: y - 1, q: 4 } : { y, q: m0 / 3 }, { profil: 'Employeur' });
    if (m0 === 1) push('irpp_capitaux', { y: y - 1 }, { profil: 'PF' });
    if (m0 === 2) push('is_annuelle', { c: mk(y - 1, 11, 31) }, { profil: 'PM' });
    if (m0 === 3) { push('employeur', { y: y - 1 }, { profil: 'Employeur' }); push('irpp_commercants', { y: y - 1 }, { profil: 'PF' }); }
    if (m0 === 4) push('irpp_services_bnc', { y: y - 1 }, { profil: 'PF' });
    if (m0 === 5) {
      const hol = holidaySet(bareme.jours_feries);
      const l = mk(y, 5, 25), e = nextWorkingDay(l, hol), l2 = mk(y, 5, 28), e2 = nextWorkingDay(l2, hol);
      out.push({ ok: true, rule: 'acompte_pf', label: 'Acompte provisionnel (1er) — personnes physiques', fiche: 'ech-acomptes', legal: iso(l), effective: iso(e), reported: e.getTime() !== l.getTime(), notes: ['Clôture au 31/12.'], profil: 'PF' });
      out.push({ ok: true, rule: 'acompte_pm', label: 'Acompte provisionnel (1er) — sociétés', fiche: 'ech-acomptes', legal: iso(l2), effective: iso(e2), reported: e2.getTime() !== l2.getTime(), notes: ['Clôture au 31/12.'], profil: 'PM' });
      out.push({ ok: true, rule: 'is_provisoire_modif', label: "IS : limite de modification d'une déclaration provisoire (sociétés auditées)", fiche: 'ech-is-annuelle', legal: iso(mk(y, 5, 25)), effective: iso(nextWorkingDay(mk(y, 5, 25), hol)), reported: false, notes: [], profil: 'PM auditée' });
    }
    if (m0 === 6) { push('irpp_artisans', { y: y - 1 }, { profil: 'PF' }); push('rne', { c: mk(y - 1, 11, 31) }, { profil: 'PM' }); }
    if (m0 === 7) push('irpp_agri_peche', { y: y - 1 }, { profil: 'PF' });
    if (m0 === 8 || m0 === 11) {
      const hol = holidaySet(bareme.jours_feries);
      const n = m0 === 8 ? '2e' : '3e';
      const l = mk(y, m0, 25), e = nextWorkingDay(l, hol), l2 = mk(y, m0, 28), e2 = nextWorkingDay(l2, hol);
      out.push({ ok: true, rule: 'acompte_pf', label: `Acompte provisionnel (${n}) — personnes physiques`, fiche: 'ech-acomptes', legal: iso(l), effective: iso(e), reported: e.getTime() !== l.getTime(), notes: ['Clôture au 31/12.'], profil: 'PF' });
      out.push({ ok: true, rule: 'acompte_pm', label: `Acompte provisionnel (${n}) — sociétés`, fiche: 'ech-acomptes', legal: iso(l2), effective: iso(e2), reported: e2.getTime() !== l2.getTime(), notes: ['Clôture au 31/12.'], profil: 'PM' });
    }
    if (m0 === 11) push('irpp_salaries', { y: y - 1 }, { profil: 'PF' });
    out.sort((a, b) => a.effective.localeCompare(b.effective) || a.label.localeCompare(b.label));
    return out;
  }

  const api = {
    parseISO, iso, fmt, addDays, daysBetween, monthIdx, parseAmount, toMillimes, fromMillimes,
    holidaySet, isWorkingDay, nextWorkingDay, monthsLate, computePenalty, pickPenaltyVersion,
    RULES, deadline, acomptes, tva, monthObligations
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SGCCalc = api;
})(typeof self !== 'undefined' ? self : this);
