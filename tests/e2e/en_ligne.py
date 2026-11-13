"""Mode « En ligne » de Flip 7 : deux appareils simulés (deux contextes Chromium), faux serveur Supabase en mémoire.

Aucun réseau réel, aucun vrai compte : e-mails, mots de passe et prénoms inventés.
Lancer depuis la racine du dépôt :  PYTHONDONTWRITEBYTECODE=1 python3 tests/e2e/en_ligne.py
"""
import functools
import re
import http.server
import json
import pathlib
import random
import sys
import threading
from datetime import datetime, timezone
from urllib.parse import parse_qs, urlparse

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[2]
HOST = 'https://zoyrclsppuhgnyzgodjv.supabase.co'
ACCOUNTS = {'max@example.com': ('mot-de-passe-1', 'uid-max'), 'claire@example.com': ('mot-de-passe-2', 'uid-claire'), 'intrus@example.com': ('mot-de-passe-3', 'uid-intrus')}
CORS = {'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, apikey, content-type, prefer',
        'access-control-allow-methods': 'GET, POST, PATCH, DELETE, OPTIONS'}
RESULTS = []


def check(name, ok, detail=''):
    RESULTS.append((name, bool(ok)))
    print(('  OK   ' if ok else '  ECHEC ') + name + ('' if ok else '  -> ' + str(detail)[:300]))


class Faux:
    def __init__(self):
        self.rows = {}
        self.offline = False
        self.cut = set()      # contextes dont le réseau est coupé
        self.n = 0
        self.tokens = {}      # jeton d'accès -> uid
        self.refresh = {}     # jeton de renouvellement -> (email, uid)
        self.conflicts = 0
        self.patches = 0

    def reply(self, route, status, body=None):
        route.fulfill(status=status, headers=CORS, content_type='application/json', body=json.dumps(body) if body is not None else '')

    def new_tokens(self, email, uid):
        self.n += 1
        at, rt = 'AT%d' % self.n, 'RT%d' % self.n
        self.tokens[at] = uid
        self.refresh[rt] = (email, uid)
        return {'access_token': at, 'refresh_token': rt, 'expires_in': 3600, 'user': {'id': uid, 'email': email}}

    def handle(self, route, ctx=None):
        req = route.request
        u = urlparse(req.url)
        q = parse_qs(u.query)
        if req.method == 'OPTIONS':
            route.fulfill(status=204, headers=CORS)
            return
        if self.offline or (ctx is not None and ctx in self.cut):
            route.abort()
            return
        if u.path == '/auth/v1/token':
            body = json.loads(req.post_data or '{}')
            if q.get('grant_type') == ['password']:
                acc = ACCOUNTS.get(body.get('email'))
                if acc and acc[0] == body.get('password'):
                    self.reply(route, 200, self.new_tokens(body['email'], acc[1]))
                else:
                    self.reply(route, 400, {'error_description': 'Invalid login credentials'})
            else:
                r = self.refresh.pop(body.get('refresh_token'), None)
                self.reply(route, 200, self.new_tokens(*r)) if r else self.reply(route, 400, {'error_description': 'Invalid Refresh Token'})
            return
        if u.path == '/rest/v1/parties':
            auth = req.headers.get('authorization', '')
            if not auth.startswith('Bearer ') or auth[7:] not in self.tokens:
                self.reply(route, 401, {'message': 'JWT expired'})
                return
            flt = {k: v[0][3:] for k, v in q.items() if k in ('id', 'jeu', 'version') and v[0].startswith('eq.')}
            match = [r for r in self.rows.values() if all(str(r[k]) == v for k, v in flt.items())]
            if req.method == 'GET':
                cols = q.get('select', ['*'])[0].split(',')
                if q.get('order') == ['maj.desc']:
                    match.sort(key=lambda r: r['maj'], reverse=True)
                out = [r if cols == ['*'] else {c: r[c] for c in cols} for r in match[:int(q.get('limit', ['100'])[0])]]
                self.reply(route, 200, out)
            elif req.method == 'POST':
                it = json.loads(req.post_data)
                if it['id'] in self.rows:
                    self.reply(route, 409, {'code': '23505'})
                else:
                    self.rows[it['id']] = {'id': it['id'], 'jeu': it['jeu'], 'titre': it.get('titre'), 'etat': it['etat'], 'version': it['version'], 'maj': it['maj']}
                    self.reply(route, 201)
            elif req.method == 'PATCH':
                self.patches += 1
                body = json.loads(req.post_data)
                if not match:
                    self.conflicts += 1
                for r in match:
                    r.update({k: body[k] for k in ('etat', 'version', 'maj', 'titre') if k in body})
                self.reply(route, 200, match)
            elif req.method == 'DELETE':
                for r in match:
                    del self.rows[r['id']]
                self.reply(route, 204)
            return
        route.continue_()


def serve():
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT))
    handler.log_message = lambda *a, **k: None
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, 'http://127.0.0.1:%d/index.html' % srv.server_address[1]


def device(browser, faux, url, who='Max', poll=150, viewport=None):
    ctx = browser.new_context(viewport=viewport or {'width': 390, 'height': 844})
    ctx.route(HOST + '/**', (lambda c: (lambda route: faux.handle(route, c)))(ctx))
    pg = ctx.new_page()
    pg.errors = []
    pg.on('pageerror', lambda e: pg.errors.append(str(e)))
    pg.on('console', lambda m: pg.errors.append(m.text) if m.type == 'error' and 'ERR_FAILED' not in m.text and 'Failed to load resource' not in m.text else None)
    pg.on('dialog', lambda d: d.accept())
    pg.add_init_script('window.F7_SPEED=0.02; window.EL_OPTIONS={poll:%d}; localStorage.getItem("flip7.setup.v2") || localStorage.setItem("flip7.setup.v2", JSON.stringify({mode:"online",n:2,bots:1,target:100,names:["%s","Ordi 1","Ordi 2","Ordi 3","Ordi 4","Ordi 5"]}));' % (poll, who))
    pg.goto(url)
    return pg


def login(pg, email):
    pg.click('button[data-mode="online"]')
    pg.fill('#ol-email', email)
    pg.fill('#ol-pwd', ACCOUNTS[email][0])
    pg.click('#ol-login')
    pg.wait_for_selector('#btnCreate')


def wait_for(fn, timeout=8000, step=40, pg=None):
    waited = 0
    while waited < timeout:
        if fn():
            return True
        (pg.wait_for_timeout(step) if pg else None)
        waited += step
    return False


def state(faux, id_):
    return faux.rows[id_]['etat']


def act(pg):
    """Joue ce qu'il y a à jouer sur cet appareil. Rend ce qui a été fait ('' si rien)."""
    if pg.locator('#overlay:not([hidden]) [data-next]').count():
        pg.click('#overlay:not([hidden]) [data-next]'); return 'next'
    if pg.locator('.btn-hit').count():
        txt = pg.locator('.btn-stay').inner_text()
        m = re.search(r'\((\d+)\)', txt)
        sc = int(m.group(1)) if m else 0
        if sc >= 14 and pg.locator('.btn-stay:not([disabled])').count():
            pg.click('.btn-stay'); return 'stay'
        pg.click('.btn-hit'); return 'hit'
    if pg.locator('.zone.targetable').count():
        pg.locator('.zone.targetable').first.click(); return 'target'
    return ''


def won(pg):
    return pg.locator('#overlay:not([hidden]) h2:has-text("gagne la partie")').count() > 0


def play(pages, until, limit=60000):
    waited = 0
    while waited < limit:
        if until():
            return True
        did = False
        for pg in pages:
            if act(pg):
                did = True
        pages[0].wait_for_timeout(30 if did else 80)
        waited += 30 if did else 80
    return False


def cards_total(st):
    g = st['cp']['game']
    n = len(g['deck']) + len(g['discard'])
    for p in g['players']:
        n += len(p['nums']) + len(p['mods']) + (1 if p['second'] else 0) + (1 if p['bustCard'] else 0)
    return n


def totals(st):
    return [p['total'] for p in st['live']['players']]


def shown_totals(pg):
    return [int(x) for x in pg.locator('.zone .total').all_inner_texts()]


def main():
    from playwright.sync_api import sync_playwright
    srv, url = serve()
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        faux = Faux()
        a = device(browser, faux, url, 'Max')
        b = device(browser, faux, url, 'Claire')
        print('Connexion, création, adhésion')
        check('version affichée', 'Version 2' in a.inner_text('.ver'))
        login(a, 'max@example.com')
        login(b, 'claire@example.com')
        a.click('#btnCreate')
        a.wait_for_selector('#wait-code')
        code = a.inner_text('#wait-code').strip()
        check('code à 4 lettres', len(code) == 4, code)
        check('ligne créée, jeu flip7', code in faux.rows and faux.rows[code]['jeu'] == 'flip7')
        b.fill('#ol-code', code.lower())
        b.click('#ol-join')
        check('hôte voit la partie démarrer', wait_for(lambda: a.locator('.zone').count() == 3, pg=a), a.locator('.zone').count())
        check('invité voit 3 joueurs', wait_for(lambda: b.locator('.zone').count() == 3, pg=b))
        check('prénoms', a.inner_text('.zone[data-pid="1"] .name').startswith('Claire') and b.inner_text('.zone[data-pid="0"] .name').startswith('Max'))
        check('ordi marqué 🤖', '🤖' in a.inner_text('.zone[data-pid="2"] .name'))

        print('Un 3e compte ne peut pas rejoindre')
        c = device(browser, faux, url, 'Intrus')
        login(c, 'intrus@example.com')
        c.fill('#ol-code', code); c.click('#ol-join')
        check('3e joueur refusé', wait_for(lambda: 'deux joueurs' in c.inner_text('#setup'), pg=c))

        print('Boutons réservés à celui dont c\'est le tour')
        seen_a = seen_b = both = 0
        for _ in range(400):
            na, nb = a.locator('.btn-hit').count(), b.locator('.btn-hit').count()
            if na and nb: both += 1
            if na: seen_a += 1
            if nb: seen_b += 1
            if seen_a and seen_b: break
            act(a); act(b); a.wait_for_timeout(40)
        check('hôte a joué un tour', seen_a > 0)
        check('invité a joué un tour', seen_b > 0)
        check('jamais les deux boutons à la fois', both == 0, both)

        print('Reprise de l\'hôte après rechargement, en pleine manche')
        play([a, b], lambda: state(faux, code)['cp'] and state(faux, code)['cp']['k'] == 'turn' and state(faux, code)['live']['round'] >= 1, 5000)
        a.reload()
        a.wait_for_selector('[data-ol="resume"]')
        a.click('[data-ol="resume"]')
        check('hôte retrouve le plateau', wait_for(lambda: a.locator('.zone').count() == 3, pg=a))
        check('cartes conservées après reprise (94)', wait_for(lambda: cards_total(state(faux, code)) == 94, pg=a), cards_total(state(faux, code)))

        print('Coupure réseau de l\'invité')
        faux.cut.add(b.context)
        ok_off = wait_for(lambda: b.locator('#offbar:not([hidden])').count() == 1, pg=b, timeout=12000)
        check('bandeau hors ligne chez l\'invité', ok_off, (b.evaluate('document.hidden'), b.locator('#offbar').evaluate('e=>e.outerHTML'), b.errors[:2]))
        a.wait_for_timeout(600)
        faux.cut.discard(b.context)
        check('bandeau disparaît au retour du réseau', wait_for(lambda: b.locator('#offbar[hidden]').count() == 1, pg=b))

        print('Partie complète jusqu\'au vainqueur')
        ok = play([a, b], lambda: won(a) and won(b), 90000)
        check('les deux appareils affichent le vainqueur', ok)
        st = state(faux, code)
        check('totaux identiques sur les deux écrans', wait_for(lambda: shown_totals(a) == shown_totals(b), pg=a), (shown_totals(a), shown_totals(b)))
        check('totaux écran = serveur', shown_totals(a) == totals(st), (shown_totals(a), totals(st)))
        check('cartes conservées en fin de partie (94)', cards_total(st) == 94, cards_total(st))
        check('écran invité : manche suivante cliquable', b.locator('#overlay:not([hidden]) [data-next]').count() == 1)

        print('Nouvelle partie lancée par l\'invité')
        b.click('#overlay:not([hidden]) [data-next]')
        check('nouvelle partie : totaux à zéro', wait_for(lambda: totals(state(faux, code)) == [0, 0, 0] and not state(faux, code)['ask'] or state(faux, code)['live']['round'] == 1, pg=a, timeout=6000))
        check('overlay fermé partout', wait_for(lambda: a.locator('#overlay[hidden]').count() == 1 and b.locator('#overlay[hidden]').count() == 1, pg=a))

        print('Reprise de l\'invité')
        b.reload()
        b.wait_for_selector('[data-ol="resume"]')
        b.click('[data-ol="resume"]')
        check('invité retrouve le plateau', wait_for(lambda: b.locator('.zone').count() == 3, pg=b))
        ok = play([a, b], lambda: state(faux, code)['live']['round'] >= 2, 40000)
        check('la partie continue après reprise', ok)

        print('Quitter et supprimer')
        a.click('#btnHome'); a.click('#btn-quit')
        check('retour au menu', wait_for(lambda: a.locator('#setup:not([hidden])').count() == 1, pg=a))
        a.wait_for_selector('[data-ol="del"]')
        a.click('[data-ol="del"]')
        check('partie supprimée', wait_for(lambda: code not in faux.rows, pg=a))
        check('l\'invité est ramené au menu', wait_for(lambda: b.locator('#setup:not([hidden])').count() == 1, pg=b, timeout=6000))

        print('Solo : une manche contre l\'ordi')
        s = device(browser, faux, url, 'Solo')
        s.evaluate('localStorage.setItem("flip7.setup.v2", JSON.stringify({mode:"solo",n:3,bots:1,target:100,names:["Moi","Ordi 1","Ordi 2","Ordi 3","Ordi 4","Ordi 5"]}))')
        s.reload()
        s.click('#btnStart')
        ok = play([s], lambda: s.locator('#overlay:not([hidden])').count() > 0, 30000)
        check('solo : fin de manche atteinte', ok)
        check('solo : pas de bouton face à face', s.locator('text=Face à face').count() == 0)

        errs = a.errors + b.errors + c.errors + s.errors
        check('aucune erreur JS', not errs, errs[:3])
        browser.close()
    bad = [n for n, ok in RESULTS if not ok]
    print('\n%d vérifications, %d échec(s)' % (len(RESULTS), len(bad)))
    sys.exit(1 if bad else 0)


if __name__ == '__main__':
    main()
