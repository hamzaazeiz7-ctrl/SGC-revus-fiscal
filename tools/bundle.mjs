// Génère un fichier HTML unique (tout inclus) : node tools/bundle.mjs
import fs from 'node:fs'; import crypto from 'node:crypto';
const r = f => fs.readFileSync(f, 'utf8');
const data = { fiches: JSON.parse(r('data/fiches.json')), sources: JSON.parse(r('data/sources.json')), baremes: JSON.parse(r('data/baremes.json')), manifest: JSON.parse(r('data/manifest.json')) };
const safe = t => t.replace(/<\/(script|style)/gi, '<\\/$1');
const json = JSON.stringify(data).replace(/</g, '\\u003c');
const js = `window.__SRF_DATA=${json};\n` + ['vendor/minisearch.min.js', 'core.js', 'calc.js', 'search.js', 'app.js'].map(r).join(';\n');
const css = r('style.css'), theme = r('theme.js');
const h = t => "'sha256-" + crypto.createHash('sha256').update(t).digest('base64') + "'";
const J = safe(js), C = safe(css), T = safe(theme);
const csp = `default-src 'none'; script-src ${h(T)} ${h(J)}; style-src ${h(C)}; img-src data:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'`;
const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta http-equiv="Content-Security-Policy" content="${csp}"><meta name="referrer" content="no-referrer"><title>SGC Repère Fiscal</title><meta name="theme-color" content="#14305f"><style>${C}</style><script>${T}</script></head><body><div id="app"></div><div id="toast" role="status" aria-live="polite"></div><noscript>Cette application a besoin de JavaScript.</noscript><script>${J}</script></body></html>`;
fs.writeFileSync('sgc-repere-fiscal.html', html); console.log('OK', (html.length / 1024).toFixed(0), 'Ko');
