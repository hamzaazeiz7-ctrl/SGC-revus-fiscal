"""Test de bout en bout : python3 tests/e2e.py (serveur local + Chrome headless)."""
import http.server, socketserver, threading, os, sys, json, datetime
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
OUT = '/tmp/srf-shots'
os.makedirs(OUT, exist_ok=True)

class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=ROOT, **k)
    def log_message(self, *a): pass

srv = socketserver.TCPServer(('127.0.0.1', 0), H)
PORT = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{PORT}/'

fails = []
def check(cond, msg):
    print(('OK   ' if cond else 'FAIL ') + msg)
    if not cond: fails.append(msg)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, locale='fr-FR', service_workers='allow')
    page = ctx.new_page()
    errors, csp = [], []
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('requestfailed', lambda r: errors.append('requestfailed ' + r.url))
    page.add_init_script("document.addEventListener('securitypolicyviolation', e => console.error('CSP ' + e.violatedDirective + ' ' + e.blockedURI));")

    # --- Salutation (04:59, 05:00, 16:59, 17:00) ---
    for hhmm, expected in [('04:59', 'Bonsoir'), ('05:00', 'Bonjour'), ('16:59', 'Bonjour'), ('17:00', 'Bonsoir')]:
        pg = ctx.new_page()
        pg.clock.install(time=datetime.datetime.fromisoformat(f'2026-11-26T{hhmm}:00'))
        pg.goto(URL); pg.wait_for_selector('#hi')
        check(pg.inner_text('#hi').startswith(expected + ' Hamza'), f'salutation {hhmm} = {expected}')
        pg.close()

    page.goto(URL); page.wait_for_selector('#hi')
    page.wait_for_timeout(400)
    check(page.inner_text('#hi').split()[-1] == 'Hamza', 'prénom Hamza affiché')
    page.screenshot(path=f'{OUT}/m-home-clair.png', full_page=True)

    # --- Recherche ---
    page.fill('#q', 'patente')
    page.wait_for_timeout(200)
    first = page.inner_text('#xres .row >> nth=0')
    check('existence' in first.lower(), 'patente -> déclaration d\'existence en premier')
    page.fill('#q', 'art 81')
    check('art. 81' in page.inner_text('#xres .row >> nth=0'), 'art 81 -> fiche art. 81')
    page.fill('#q', 'penalite retard')
    check(page.locator('#xres .row').count() >= 3, 'penalite (sans accent) retourne des fiches')
    page.fill('#q', 'الضريبة على الشركات')
    check('sociétés' in page.inner_text('#xres').lower(), 'recherche arabe -> IS')
    page.fill('#q', 'zzzzqqq')
    check('Aucune fiche' in page.inner_text('#xres'), 'aucun résultat hors sujet')
    page.fill('#q', '')
    page.click('.chip:has-text("Retenue à la source")')
    check(page.locator('#xres .row').count() >= 3, 'filtre RAS')
    page.click('.chip:has-text("Tout")')

    # --- Fiche ---
    page.fill('#q', 'art 81')
    page.click('#xres .row >> nth=0')
    page.wait_for_selector('.sheet')
    txt = page.inner_text('.sheet')
    check('1,25 %' in txt and 'vérification' in txt.lower() and 'ne remplace pas le texte officiel' in txt, 'fiche : réponse, date de vérification, avertissement')
    check(page.locator('.sheet a[href^="https://"]').count() >= 1, 'fiche : lien officiel')
    page.click('.sheet summary:has-text("Détail")')
    page.fill('.sheet textarea.nt', "Note <img src=x onerror=alert(1)> test")
    page.wait_for_timeout(900)
    page.screenshot(path=f'{OUT}/m-fiche-clair.png')
    page.click('.sheet [data-act="fav"]')
    page.wait_for_timeout(300)
    check('Retirer des favoris' in page.inner_text('.sheet'), 'favori ajouté')
    page.click('.sheet .sh-f [data-act="close"]')
    check(page.locator('.sheet').count() == 0, 'fiche fermée')

    # persistance après rechargement
    page.reload(); page.wait_for_selector('#hi'); page.wait_for_timeout(300)
    check('favoris' in page.inner_text('#page').lower(), 'favori conservé après rechargement')
    page.click('.bottom [data-v="lib"]'); page.click('[data-act="libtab"][data-v="notes"]')
    check('onerror' in page.inner_text('#page') and page.locator('#page img').count() == 0, 'note HTML affichée en texte, aucun <img> injecté')

    # --- Calculateurs ---
    page.click('.bottom [data-v="calc"]')
    page.fill('[data-k="pen.principal"]', '10000')
    page.fill('[data-k="pen.due"]', '2026-01-28')
    page.fill('[data-k="pen.pay"]', '2026-04-10')
    page.wait_for_timeout(200)
    res = page.inner_text('#calcres')
    check('800,000' in res.replace(' ', ' ').replace(' ', ' ') or '800,000' in res, 'pénalité 10 000 DT, 4 mois + 3 % = 800,000 DT')
    check('4 mois' in res, 'affiche 4 mois de retard')
    page.screenshot(path=f'{OUT}/m-calc-clair.png', full_page=True)
    page.select_option('[data-k="pen.kind"]', 'controle')
    page.wait_for_timeout(150)
    res = page.inner_text('#calcres')
    check('2,25' in res.replace(' ', ' '), 'cas contrôle : 2,25 %')
    page.click('[data-act="calctab"][data-v="echeances"]')
    page.fill('[data-k="ech.month"]', '2026-10')
    page.wait_for_timeout(150)
    res = page.inner_text('#calcres')
    check('lundi 16/11/2026' in res, 'échéance PF d\'octobre 2026 = lundi 16/11/2026 (report)')
    page.select_option('[data-k="ech.rule"]', 'mensuelle_pm_papier')
    page.wait_for_timeout(150)
    check('lundi 30/11/2026' in page.inner_text('#calcres'), 'échéance PM papier = lundi 30/11/2026')
    page.click('[data-act="calctab"][data-v="acomptes"]')
    page.fill('[data-k="acp.impot"]', '40000')
    page.wait_for_timeout(150)
    r = page.inner_text('#calcres').replace(' ', ' ').replace(' ', ' ')
    check('12 000,000' in r and '36 000,000' in r, 'acomptes 3 x 12 000 = 36 000')
    page.click('[data-act="calctab"][data-v="tva"]')
    page.fill('[data-k="tva.montant"]', '1000')
    page.wait_for_timeout(150)
    r = page.inner_text('#calcres').replace(' ', ' ').replace(' ', ' ')
    check('1 190,000' in r, 'TVA 19 % sur 1 000 = 1 190,000')

    # --- Plus / registre / jours fériés ---
    page.click('.bottom [data-v="more"]')
    page.click('[data-act="sub"][data-v="verif"]')
    check('Points à vérifier' in page.inner_text('#page'), 'registre des points à vérifier')
    page.click('[data-act="back"]'); page.click('[data-act="sub"][data-v="feries"]')
    page.fill('#fd', '2026-12-30'); page.fill('#fl', 'Fermeture test')
    page.click('[data-act="ferieadd"]'); page.wait_for_timeout(200)
    check('Fermeture test' in page.inner_text('#page'), 'jour férié personnel ajouté')

    # --- Stockage : aucune donnée métier dans localStorage ---
    keys = page.evaluate('Object.keys(localStorage)')
    check(all(k.startswith('srf.') for k in keys), f'localStorage limité aux réglages ({keys})')
    idb = page.evaluate('''() => new Promise(res => { const r = indexedDB.open('sgc-reperefiscal-v1'); r.onsuccess = () => { const tx = r.result.transaction('kv'); const g = tx.objectStore('kv').getAllKeys(); g.onsuccess = () => res(g.result); }; })''')
    check({'favs', 'notes', 'feries'} <= set(idb), f'données dans IndexedDB ({idb})')

    # --- Import d'une sauvegarde hostile ---
    bad = {'app': 'sgc-repere-fiscal', 'v': 1, 'favs': ['<script>', 'pen-81-spontane'], 'notes': {'../x': {'t': 'x', 'u': 1}, 'is-taux': {'t': '<b>gras</b>', 'u': 5}}, 'feries': [{'date': 'pas-une-date', 'label': 'x'}], 'hist': ['<i>x</i>']}
    open('/tmp/bad.json', 'w').write(json.dumps(bad))
    page.click('[data-act="back"]'); page.click('[data-act="sub"][data-v="sauv"]')
    page.set_input_files('#impfile', '/tmp/bad.json'); page.wait_for_timeout(400)
    n = page.evaluate('''() => new Promise(res => { const r = indexedDB.open('sgc-reperefiscal-v1'); r.onsuccess = () => { const g = r.result.transaction('kv').objectStore('kv').get('notes'); g.onsuccess = () => res(Object.keys(g.result)); }; })''')
    check('../x' not in n and 'is-taux' in n, 'import : identifiants invalides rejetés, note valide conservée')
    page.click('.bottom [data-v="home"]'); page.wait_for_timeout(200)
    check(page.locator('#page script, #page b:text-is("gras")').count() == 0, "import : le HTML des notes/historique n'est pas interprété")

    # --- Hors ligne ---
    page.reload(); page.wait_for_selector('#hi'); page.wait_for_timeout(800)
    ctx.set_offline(True)
    page.reload(); page.wait_for_selector('#hi', timeout=8000)
    page.fill('#q', 'tfp'); page.wait_for_timeout(200)
    check('TFP' in page.inner_text('#xres'), 'hors ligne : app et recherche fonctionnent')
    ctx.set_offline(False)

    # --- Captures mobile sombre + PC ---
    page.evaluate("localStorage.setItem('srf.theme','dark')"); page.reload(); page.wait_for_selector('#hi'); page.wait_for_timeout(300)
    page.screenshot(path=f'{OUT}/m-home-sombre.png', full_page=True)
    page.set_viewport_size({'width': 1280, 'height': 860})
    page.screenshot(path=f'{OUT}/pc-home-sombre.png')
    page.evaluate("localStorage.setItem('srf.theme','light')"); page.reload(); page.wait_for_selector('#hi'); page.wait_for_timeout(300)
    page.screenshot(path=f'{OUT}/pc-home-clair.png')
    page.fill('#q', 'retenue honoraires'); page.wait_for_timeout(200)
    page.click('#xres .row >> nth=0'); page.wait_for_selector('.sheet'); page.screenshot(path=f'{OUT}/pc-fiche-clair.png')

    # images cassées
    broken = page.evaluate("Array.from(document.images).filter(i => !i.complete || i.naturalWidth === 0).length")
    check(broken == 0, 'aucune image cassée')
    real = [e for e in errors if 'favicon' not in e]
    check(not real, 'aucune erreur console / CSP : ' + '; '.join(real[:5]))
    b.close()

srv.shutdown()
print('\nRÉSULTAT :', 'ÉCHEC (' + str(len(fails)) + ')' if fails else 'TOUT PASSE')
sys.exit(1 if fails else 0)
