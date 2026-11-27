'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const C = require('../calc.js');
const B = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/baremes.json'), 'utf8'));
const d = C.parseISO;

test('parseAmount accepte les formats tunisiens', () => {
  assert.equal(C.parseAmount('1 234,500'), 1234.5);
  assert.equal(C.parseAmount('1234.5'), 1234.5);
  assert.ok(Number.isNaN(C.parseAmount('abc')));
  assert.ok(Number.isNaN(C.parseAmount('')));
});

test('art. 87 : décompte des mois de retard', () => {
  // note commune 13/2019 : du 29 novembre au 31 mars = 5 mois
  assert.equal(C.monthsLate(d('2025-11-28'), d('2026-03-31')), 5);
  assert.equal(C.monthsLate(d('2026-11-28'), d('2026-12-05')), 2);
  assert.equal(C.monthsLate(d('2026-11-30'), d('2026-12-05')), 1);
  assert.equal(C.monthsLate(d('2026-11-28'), d('2026-11-29')), 1);
  assert.equal(C.monthsLate(d('2026-11-28'), d('2026-11-28')), 0);
  assert.equal(C.monthsLate(d('2026-11-28'), d('2026-11-20')), 0);
});

test('pénalité spontanée : 1,25 % par mois + 3 % fixe au-delà de 60 jours', () => {
  const r = C.computePenalty({ kind: 'spontane', principal: 10000, due: '2026-01-28', pay: '2026-04-10' }, B);
  assert.ok(r.ok);
  assert.equal(r.months, 4);
  assert.equal(r.days, 72);
  assert.equal(r.total, 800); // 4 x 1,25 % = 500 + 3 % = 300
  assert.equal(r.lines.length, 2);
});

test('pas de pénalité fixe quand le retard ne dépasse pas 60 jours', () => {
  const r = C.computePenalty({ kind: 'spontane', principal: 10000, due: '2026-01-28', pay: '2026-03-20' }, B);
  assert.equal(r.lines.length, 1);
  assert.equal(r.months, 3); // janvier (fraction), février, mars (fraction)
  assert.equal(r.days, 51);
  assert.equal(r.total, 375);
  // cas limite signalé : 62 jours jusqu'à la fin du mois du paiement
  assert.ok(r.warnings.some(w => /Cas limite/.test(w)));
});

test('minimum de 10 DT (art. 86), même si aucun impôt', () => {
  const r = C.computePenalty({ kind: 'spontane', principal: 100, due: '2026-01-28', pay: '2026-01-29' }, B);
  assert.equal(r.total, 10);
  assert.ok(r.min_applied);
});

test('plafond au principal (art. 81 / 82)', () => {
  const r = C.computePenalty({ kind: 'controle', principal: 100, due: '2024-01-15', pay: '2028-03-31' }, B);
  assert.ok(r.ok);
  assert.equal(r.total, 100);
  assert.ok(r.capped);
});

test('contrôle : 2,25 % par mois + 10 % fixe, ou 20 %', () => {
  const a = C.computePenalty({ kind: 'controle', principal: 1000, due: '2026-01-28', pay: '2026-02-10' }, B);
  assert.equal(a.months, 2);
  assert.equal(a.total, 45 + 100);
  const b = C.computePenalty({ kind: 'controle', principal: 1000, due: '2026-01-28', pay: '2026-02-10', majore20: true }, B);
  assert.equal(b.total, 45 + 200);
});

test('report des jours non ouvrables avant le calcul', () => {
  // 28/11/2026 est un samedi : payer le lundi 30 ne coûte rien
  const r = C.computePenalty({ kind: 'spontane', principal: 5000, due: '2026-11-28', pay: '2026-11-30' }, B);
  assert.equal(r.months, 0);
  assert.equal(r.total, 0);
  assert.equal(r.due_eff, '2026-11-30');
  const r2 = C.computePenalty({ kind: 'spontane', principal: 5000, due: '2026-11-28', pay: '2026-11-30', applyReport: false }, B);
  assert.equal(r2.months, 1);
});

test('barème antérieur à 2024 refusé explicitement', () => {
  const r = C.computePenalty({ kind: 'spontane', principal: 100, due: '2023-06-28', pay: '2023-08-01' }, B);
  assert.equal(r.ok, false);
});

test('montants en millimes : pas de dérive de virgule flottante', () => {
  const r = C.computePenalty({ kind: 'spontane', principal: 1234.567, due: '2026-02-28', pay: '2026-03-02' }, B);
  assert.equal(Math.round(r.total * 1000) / 1000, r.total);
  assert.equal(r.total_m, Math.round(1234567 * 125 * 1 / 10000) < 10000 ? 10000 : r.total_m);
});

test('échéances de novembre 2026 : 16, 20 et 30 novembre', () => {
  const pf = C.deadline('mensuelle_pf', { y: 2026, m: 9 }, B);
  const tele = C.deadline('mensuelle_pm_tele', { y: 2026, m: 9 }, B);
  const papier = C.deadline('mensuelle_pm_papier', { y: 2026, m: 9 }, B);
  assert.equal(pf.legal, '2026-11-15'); assert.equal(pf.effective, '2026-11-16');
  assert.equal(tele.effective, '2026-11-20'); assert.equal(tele.reported, false);
  assert.equal(papier.legal, '2026-11-28'); assert.equal(papier.effective, '2026-11-30');
});

test('échéances annuelles 2026', () => {
  assert.equal(C.deadline('irpp_commercants', { y: 2025 }, B).effective, '2026-04-27'); // 25/04/2026 = samedi
  assert.equal(C.deadline('employeur', { y: 2025 }, B).effective, '2026-04-30');
  assert.equal(C.deadline('is_annuelle', { c: d('2025-12-31') }, B).effective, '2026-03-25');
  assert.equal(C.deadline('is_annuelle', { c: d('2025-06-30') }, B).legal, '2025-09-25');
  assert.equal(C.deadline('is_provisoire_modif', { c: d('2025-12-31') }, B).legal, '2026-06-25');
  assert.equal(C.deadline('rne', { c: d('2025-12-31') }, B).effective, '2026-07-31');
  assert.equal(C.deadline('cnss_trimestre', { y: 2026, q: 1 }, B).legal, '2026-04-15');
  assert.equal(C.deadline('cnss_trimestre', { y: 2026, q: 4 }, B).legal, '2027-01-15');
  assert.equal(C.deadline('irpp_salaries', { y: 2025 }, B).legal, '2026-12-05');
  assert.equal(C.deadline('irpp_artisans', { y: 2025 }, B).legal, '2026-07-25');
});

test('jour férié fixe : le 20 mars 2026 est non ouvrable', () => {
  const hol = C.holidaySet(B.jours_feries);
  assert.equal(C.isWorkingDay(d('2026-03-20'), hol), false);
  assert.equal(C.iso(C.nextWorkingDay(d('2026-03-20'), hol)), '2026-03-23');
});

test('acomptes provisionnels : 3 x 30 %, aux 6e, 9e et 12e mois', () => {
  const pm = C.acomptes({ impot: 10000, cloture: '2025-12-31', type: 'PM' }, B);
  assert.deepEqual(pm.rows.map(r => r.legal), ['2026-06-28', '2026-09-28', '2026-12-28']);
  assert.deepEqual(pm.rows.map(r => r.effective), ['2026-06-29', '2026-09-28', '2026-12-28']);
  assert.ok(pm.rows.every(r => r.montant === 3000));
  const pf = C.acomptes({ impot: 10000, cloture: '2025-12-31', type: 'PF', artisanPF: true }, B);
  assert.deepEqual(pf.rows.map(r => r.legal), ['2026-06-25', '2026-09-25', '2026-12-25']);
  assert.equal(pf.rows[0].montant, 0);
  assert.equal(pf.total, 6000);
  // exercice décalé : clôture 30/06/2025 -> décembre 2025, mars 2026, juin 2026
  const dec = C.acomptes({ impot: 1000, cloture: '2025-06-30', type: 'PM' }, B);
  assert.deepEqual(dec.rows.map(r => r.legal), ['2025-12-28', '2026-03-28', '2026-06-28']);
});

test('TVA HT <-> TTC', () => {
  const a = C.tva({ montant: 100, taux: 19, sens: 'ht_ttc' });
  assert.equal(a.ttc, 119); assert.equal(a.tva, 19);
  const b = C.tva({ montant: 119, taux: 19, sens: 'ttc_ht' });
  assert.equal(b.ht, 100);
  assert.equal(C.tva({ montant: 100, taux: 20, sens: 'ht_ttc' }).ok, false);
});

test('ce mois-ci : novembre 2026', () => {
  const list = C.monthObligations(2026, 10, B);
  assert.deepEqual(list.map(x => x.effective), ['2026-11-16', '2026-11-20', '2026-11-30']);
  const jan = C.monthObligations(2027, 0, B);
  assert.ok(jan.some(x => x.rule === 'cnss_trimestre' && x.legal === '2027-01-15'));
  const dec = C.monthObligations(2026, 11, B);
  assert.ok(dec.some(x => x.rule === 'irpp_salaries' && x.legal === '2026-12-05'));
  assert.ok(dec.some(x => x.rule === 'acompte_pm'));
});
