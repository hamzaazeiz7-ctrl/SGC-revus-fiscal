'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const MiniSearch = require('minisearch');
const S = require('../search.js');
const fiches = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/fiches.json'), 'utf8'));
const idx = S.create(MiniSearch, fiches);
const top = (q, flt) => S.search(idx, q, flt).slice(0, 3).map(r => r.fiche.id);

test('accents : pénalité = penalite', () => {
  assert.deepEqual(top('pénalité de retard').slice(0, 1), top('penalite de retard').slice(0, 1));
  assert.ok(top('penalite retard').includes('pen-81-spontane'));
});

test('synonyme : patente -> déclaration d\'existence', () => {
  assert.equal(top('patente')[0], 'decl-existence-cessation');
  assert.ok(top('carte d\'identification fiscale').includes('decl-existence-cessation'));
  assert.ok(top('fermer ma patente cessation').includes('decl-existence-cessation'));
});

test('numéro d\'article : art 81, article 87 CDPF, cdpf 44, art 52', () => {
  assert.equal(top('art 81')[0], 'pen-81-spontane');
  assert.equal(top('article 87 CDPF')[0], 'pen-calcul-mois');
  assert.equal(top('cdpf 44')[0], 'ctrl-reponse-44');
  assert.equal(top('art. 52')[0], 'ras-taux-art52');
  assert.equal(top('article 81 bis')[0], 'pen-81bis-papier');
  assert.equal(top('19 bis tva')[0], 'tva-ras-25');
  assert.equal(top('article 49')[0], 'is-taux');
});

test('sigles et termes courants', () => {
  assert.equal(top('TFP')[0], 'tfp-taux');
  assert.equal(top('foprolos')[0], 'foprolos-taux');
  assert.ok(top('retenue honoraires').includes('ras-taux-art52'));
  assert.ok(top('acomptes provisionnels').includes('ech-acomptes'));
  assert.ok(top('cnss cotisation').includes('cnss-cotisations'));
  assert.ok(top('barème irpp').includes('irpp-bareme'));
});

test('question en langage courant', () => {
  assert.ok(top('quand déclarer la tva d\'une société ?').some(id => id.startsWith('ech-mensuelle-pm')));
  assert.ok(top('combien de pénalité si je paie en retard').includes('pen-81-spontane'));
});

test('arabe', () => {
  assert.ok(top('الضريبة على الشركات').includes('is-taux'));
  assert.ok(top('التصريح بالوجود').includes('decl-existence-cessation'));
  assert.ok(top('الفصل 81')[0] === 'pen-81-spontane');
  assert.ok(top('الضريبة على الثروة').includes('fortune-lf2026'));
});

test('filtres : impôt, statut, année, contribuable', () => {
  const ras = S.search(idx, '', { impot: 'RAS' });
  assert.ok(ras.length >= 3 && ras.every(r => r.fiche.impot === 'RAS'));
  const exp = S.search(idx, '', { statut: 'EXPIRE' });
  assert.equal(exp.length, 1);
  assert.equal(exp[0].fiche.id, 'pen-amnistie-lf2026');
  // l'ancien barème IRPP (valide jusqu'en 2024) n'apparaît pas pour 2026 mais apparaît pour 2024
  assert.ok(!S.search(idx, 'barème irpp', { annee: 2026 }).some(r => r.fiche.id === 'irpp-bareme-ancien'));
  assert.ok(S.search(idx, 'ancien barème', { annee: 2024 }).some(r => r.fiche.id === 'irpp-bareme-ancien'));
  assert.ok(!S.search(idx, 'barème irpp', { annee: 2024 }).some(r => r.fiche.id === 'irpp-bareme'));
  const emp = S.search(idx, '', { contribuable: 'employeur' });
  assert.ok(emp.some(r => r.fiche.id === 'cnss-cotisations'));
});

test('aucun résultat hors sujet', () => {
  assert.equal(S.search(idx, 'zzzzqqq').length, 0);
});

test('fiches LF 2026 : fortune, timbre, e-facture, CSS, abandon des pénalités', () => {
  assert.equal(top('impot sur la fortune')[0], 'fortune-lf2026');
  assert.ok(top('timbre facture grande surface').includes('timbre-facture'));
  assert.ok(top('facture electronique prestations de services').includes('efacture-lf2026'));
  assert.ok(top('contribution sociale de solidarite').includes('css-lf2026'));
  assert.ok(top('banques assurances telecoms 4 %').includes('contribution-4pct-lf2026'));
  assert.ok(top('echeancier article 69').includes('pen-echeancier-art69'));
  assert.ok(top('art 88').includes('fortune-lf2026'));
});

test('règles de statut : fortune et timbre ne sont plus à vérifier', () => {
  const by = id => fiches.find(f => f.id === id);
  assert.equal(by('fortune-lf2026').confiance, 'OFFICIEL_VERIFIE');
  assert.equal(by('timbre-facture').confiance, 'OFFICIEL_VERIFIE');
  assert.equal(by('pen-echeancier-art69').statut, 'TRANSITOIRE');
  assert.match(by('fortune-lf2026').reponse, /fin juin/);
});
