# SGC Repère Fiscal

Référence fiscale tunisienne à usage personnel : recherche plein texte (français + arabe), fiches normalisées, calculateurs (pénalités CDPF, échéances, acomptes, TVA), calendrier du mois, favoris et notes. Fonctionne hors ligne (PWA), sans serveur, sans compte.

## Publier sur GitHub Pages (une seule fois)
1. Sur github.com : **New repository** → nom `sgc-reperefiscal` → **Public** → Create.
2. **Add file → Upload files** : glisser TOUT le contenu du dossier (pas le .zip, ni `node_modules`, ni `tests`) → Commit.
3. **Settings → Pages** → Source : *Deploy from a branch* → branche `main`, dossier `/ (root)` → Save.
4. Après 1 à 2 minutes l'adresse s'affiche (`https://<ton-compte>.github.io/sgc-reperefiscal/`). Ouvre-la sur téléphone puis « Ajouter à l'écran d'accueil ».

Le dépôt est public : il ne contient QUE des textes juridiques publics. Tes notes et favoris ne sont jamais dans le dépôt, seulement dans ton navigateur.

## Sécurité (résumé)
- Aucun secret, aucune clé, aucune connexion sortante (CSP `connect-src 'self'`).
- Aucune dépendance en ligne : MiniSearch 7.2.0 est embarqué (empreinte SRI vérifiée).
- Tout texte affiché est échappé ; seuls les liens https sont rendus.
- Données personnelles dans IndexedDB (pas localStorage, partagé entre tes apps du même site).
- Limite connue : GitHub Pages ne permet pas d'en-têtes HTTP, donc la protection contre l'intégration dans un cadre (`frame-ancestors`) n'est pas applicable. Risque faible pour une app sans compte.
- Les notes ne sont pas chiffrées sur l'appareil ; l'export JSON non plus.

## Mettre à jour les fiches
1. Modifier `data/src/*.json` (une fiche = question, réponse, article, source, statut, dates, confiance, date de vérification).
2. `node tools/build.mjs` : valide le schéma (refuse une fiche sans source, un projet marqué « vérifié », etc.) et régénère `data/fiches.json`.
3. Changer `CACHE` dans `sw.js` (ex. `v2`), puis téléverser les fichiers modifiés sur GitHub.
4. Barèmes de pénalités et jours fériés : `data/baremes.json` (les fêtes religieuses sont prévisionnelles ; tu peux aussi en ajouter dans l'app : Plus > Jours fériés).

## Contrôles
`node --test tests/calc.test.js tests/search.test.js` (24 tests) et `python3 tests/e2e.py` (Chrome headless).

## À fournir
Les 8 fichiers logo SGC (voir `logos/LISEZMOI.txt`) : l'app utilise un monogramme provisoire.
