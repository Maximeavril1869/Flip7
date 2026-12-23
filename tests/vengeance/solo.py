"""Parcours solo dans un vrai navigateur : un joueur clique au hasard sur ce qui est permis jusqu'à la fin de la partie.
Lancer depuis la racine du dépôt : python3 tests/vengeance/solo.py [dossier de captures]"""
import http.server, pathlib, random, sys, threading
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else pathlib.Path(__file__).resolve().parents[2])
shots = sys.argv[1] if len(sys.argv) > 1 else None
class Q(http.server.SimpleHTTPRequestHandler):
    def __init__(s, *a, **k): super().__init__(*a, directory=str(ROOT), **k)
    def log_message(s, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Q); threading.Thread(target=srv.serve_forever, daemon=True).start()
GRAINE = int(sys.argv[3]) if len(sys.argv) > 3 else 1
random.seed(GRAINE)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 390, 'height': 760}, service_workers='block', reduced_motion='reduce'); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.add_init_script('window.BOT_DELAY=0'); pg.goto('http://127.0.0.1:%d/vengeance/index.html' % srv.server_address[1])
    assert pg.evaluate('document.documentElement.scrollWidth') <= 390, 'accueil trop large'
    if shots: pg.screenshot(path=shots + '_accueil.png')
    if GRAINE > 1:      # effectif, niveau et options au hasard
        for z in ['#segBots', '#segLevel'] + ['#options [data-o]:nth-child(2) >> nth=%d' % i for i in range(pg.locator('#options [data-o]').count())]:
            if pg.is_visible(z): pg.locator(z + ' >> button').nth(random.randrange(pg.locator(z + ' >> button').count())).click()
    pg.click('#btnNew'); n = 0; large = 0; vus = set(); idle = 0
    while n < 6000:
        if pg.is_visible('#fin'):
            if pg.locator('#fin [data-n=again]').count(): break
            pg.click('#fin [data-n=next]'); continue
        st = pg.evaluate('''() => { const v = e => !e.disabled && e.offsetParent; const s = [...document.querySelectorAll('#game [data-s]')].filter(v), a = [...document.querySelectorAll('#game [data-a]')].filter(v), f = document.querySelector('#champ');
          return { s: s.length, a: a.length, f: !!f, w: Math.max(document.documentElement.scrollWidth, document.getElementById('scene').scrollWidth), ph: Noyau.etat() && Noyau.etat().R.phase, sc: document.getElementById('scene').scrollHeight - document.getElementById('scene').clientHeight } }''')
        large = max(large, st['w'])
        if shots and (st['a'] or st['s']) and n > 6 and st['ph'] not in vus: vus.add(st['ph']); pg.screenshot(path='%s_%s.png' % (shots, st['ph']))
        if st['f'] and random.random() < .7:
            m = pg.evaluate('''() => { const G = Noyau.etat(), a = Jeu.bot(Object.assign({}, G, { seats: G.seats.map(s => ({ name: s.name, bot: 2 })) }), 0); return (a.m || 'zzz') }''')
            pg.fill('#champ', m); pg.click('#actions form button'); n += 1; idle = 0; continue
        k = 'a' if st['a'] and (not st['s'] or random.random() < .6) else 's' if st['s'] else None
        if not k:
            idle += 1; assert idle < 800, 'bloqué : ' + str(st) + str(errs) + pg.evaluate('JSON.stringify(Noyau.etat())'); pg.wait_for_timeout(5); continue
        idle = 0; n += 1
        pg.evaluate('''([k, r]) => { const l = [...document.querySelectorAll('#game [data-' + k + ']')].filter(e => !e.disabled && e.offsetParent); if (l.length) l[Math.floor(r * l.length)].click(); }''', [k, random.random()])
    if shots: pg.screenshot(path=shots + '_fin.png')
    fini = pg.locator('#fin [data-n=again]').count() == 1
    print(ROOT.name, 'finie :', fini, '| clics :', n, '| largeur max :', large, '| erreurs :', errs[:3]); b.close()
    sys.exit(0 if fini and not errs and large <= 390 else 1)
