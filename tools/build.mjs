// Valide et fusionne les fiches : node tools/build.mjs
// Échoue si une fiche ne respecte pas le schéma (source, statut, date de vérification, confiance...).
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';

const root = new URL('../', import.meta.url).pathname;
const IMPOTS = ['TVA', 'IS', 'IRPP', 'RAS', 'TCL', 'TFP', 'FOPROLOS', 'CNSS', 'CDPF', 'DECLARATIONS', 'AUTRE'];
const THEMES = ['échéance', 'pénalité', 'taux', 'procédure', 'contrôle', 'obligation', 'nouveauté'];
const STATUTS = ['EN_VIGUEUR', 'TRANSITOIRE', 'EXPIRE', 'ABROGE', 'PROJET', 'DOCTRINE', 'A_VERIFIER'];
const CONFIANCES = ['OFFICIEL_VERIFIE', 'SECONDAIRE', 'A_VERIFIER'];
const CONTRIB = ['PF', 'PM', 'employeur', 'non_resident', 'tous'];
const CALCS = ['penalites', 'echeances', 'acomptes', 'tva'];
const iso = /^\d{4}-\d{2}-\d{2}$/;

const sources = JSON.parse(readFileSync(root + 'data/sources.json', 'utf8'));
const srcIds = new Set(sources.map(s => s.id));
const files = readdirSync(root + 'data/src').filter(f => f.endsWith('.json')).sort();
const fiches = files.flatMap(f => JSON.parse(readFileSync(root + 'data/src/' + f, 'utf8')));
const errors = [];
const ids = new Set();
const err = (id, m) => errors.push(`${id}: ${m}`);

for (const f of fiches) {
  const id = f.id || '(sans id)';
  if (!/^[a-z0-9-]+$/.test(id)) err(id, 'id invalide');
  if (ids.has(id)) err(id, 'id en double');
  ids.add(id);
  for (const k of ['titre', 'question', 'reponse']) if (!f[k] || typeof f[k] !== 'string') err(id, `champ ${k} manquant`);
  if (!IMPOTS.includes(f.impot)) err(id, 'impot invalide');
  if (!THEMES.includes(f.theme)) err(id, 'theme invalide');
  if (!STATUTS.includes(f.statut)) err(id, 'statut invalide');
  if (!CONFIANCES.includes(f.confiance)) err(id, 'confiance invalide');
  if (!Array.isArray(f.contribuables) || !f.contribuables.length || f.contribuables.some(c => !CONTRIB.includes(c))) err(id, 'contribuables invalides');
  if (!Array.isArray(f.detail)) err(id, 'detail doit être une liste');
  if (!Array.isArray(f.mots_cles) || !f.mots_cles.length) err(id, 'mots_cles manquants');
  if (!Array.isArray(f.mots_ar) || !f.mots_ar.length) err(id, 'mots_ar manquants');
  if (!f.verifie_le || !iso.test(f.verifie_le)) err(id, 'verifie_le (date de vérification) manquant');
  for (const k of ['valid_from', 'valid_to']) if (f[k] !== null && !iso.test(f[k] || '')) err(id, `${k} doit être une date ISO ou null`);
  if (!Array.isArray(f.sources) || !f.sources.length) err(id, 'au moins une source est obligatoire');
  else for (const s of f.sources) if (!srcIds.has(s)) err(id, `source inconnue: ${s}`);
  if (!Array.isArray(f.articles)) err(id, 'articles doit être une liste');
  // Règle de contenu : un article, ou une mention explicite que l'article reste à préciser.
  const hasArticle = Array.isArray(f.articles) && f.articles.length > 0;
  if (!hasArticle && !(f.note_verif && /article|texte|source/i.test(f.note_verif))) err(id, "aucun article et pas de note_verif expliquant l'absence");
  if (f.statut === 'EXPIRE' && !f.valid_to) err(id, 'EXPIRE exige valid_to');
  if (f.statut === 'ABROGE' && !f.valid_to) err(id, 'ABROGE exige valid_to');
  if (f.statut === 'PROJET' && f.confiance === 'OFFICIEL_VERIFIE') err(id, 'un projet ne peut pas être OFFICIEL_VERIFIE');
  if (f.confiance === 'OFFICIEL_VERIFIE' && !(f.sources.some(s => (sources.find(x => x.id === s) || {}).rang <= 2))) err(id, 'OFFICIEL_VERIFIE exige une source de rang 1 ou 2');
  if (f.calc && !CALCS.includes(f.calc)) err(id, 'calc invalide');
}

if (errors.length) {
  console.error('ERREURS DE VALIDATION :\n' + errors.map(e => ' - ' + e).join('\n'));
  process.exit(1);
}

fiches.sort((a, b) => a.impot.localeCompare(b.impot) || a.id.localeCompare(b.id));
const body = JSON.stringify(fiches);
writeFileSync(root + 'data/fiches.json', JSON.stringify(fiches, null, 1));
const bar = JSON.parse(readFileSync(root + 'data/baremes.json', 'utf8'));
const manifest = {
  version: bar.version,
  genere_le: new Date().toISOString(),
  nb_fiches: fiches.length,
  par_statut: Object.fromEntries(STATUTS.map(s => [s, fiches.filter(f => f.statut === s).length])),
  par_confiance: Object.fromEntries(CONFIANCES.map(s => [s, fiches.filter(f => f.confiance === s).length])),
  hash: createHash('sha256').update(body).digest('hex').slice(0, 16)
};
writeFileSync(root + 'data/manifest.json', JSON.stringify(manifest, null, 1));
console.log('OK', manifest.nb_fiches, 'fiches', JSON.stringify(manifest.par_confiance), JSON.stringify(manifest.par_statut));
