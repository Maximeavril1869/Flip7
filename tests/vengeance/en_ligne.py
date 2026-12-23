"""Mode En ligne : deux appareils simulés et un plateau, faux serveur Supabase en mémoire. Aucun vrai compte, aucun réseau réel.
Lancer depuis la racine du dépôt : python3 tests/vengeance/en_ligne.py"""
import http.server, json, pathlib, random, sys, threading
from urllib.parse import parse_qs, urlparse
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else pathlib.Path(__file__).resolve().parents[2])
HOST = 'https://zoyrclsppuhgnyzgodjv.supabase.co'
ACCOUNTS = {'max@example.com': ('mot-de-passe-1', 'uid-max'), 'claire@example.com': ('mot-de-passe-2', 'uid-claire'), 'intrus@example.com': ('mot-de-passe-3', 'uid-intrus')}
CORS = {'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, apikey, content-type, prefer',
        'access-control-allow-methods': 'GET, POST, PATCH, DELETE, OPTIONS'}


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


class Q(http.server.SimpleHTTPRequestHandler):
    def __init__(s, *a, **k): super().__init__(*a, directory=str(ROOT), **k)
    def log_message(s, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Q); threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = 'http://127.0.0.1:%d/vengeance/index.html' % srv.server_address[1]
random.seed(7); errs = []; faux = Faux()
def device(b, mail, w=390, h=760):
    ctx = b.new_context(viewport={'width': w, 'height': h}, service_workers='block'); ctx.route(HOST + '/**', lambda r: faux.handle(r, ctx)); pg = ctx.new_page(); pg.ctx = ctx
    pg.on('pageerror', lambda e: errs.append(mail + ' ' + str(e))); pg.on('dialog', lambda d: d.accept())
    pg.add_init_script('window.BOT_DELAY=0; window.EL_OPTIONS={poll:40};'); pg.goto(URL); pg.click('[data-m=online]'); assert pg.is_disabled('#btnNew')
    pg.fill('#olEmail', mail); pg.fill('#olPwd', ACCOUNTS[mail][0]); pg.click('#btnOlLogin'); pg.wait_for_selector('#olIn:not([hidden])'); return pg
JOUE = """(r) => { const G = Noyau.etat(); if (!G || !G.R || !document.getElementById('fin').hidden) return 0;
  const f = document.querySelector('#champ'); if (f) { const me = +window.MOI; let a = {}; try { a = Jeu.bot(Object.assign({}, G, { seats: G.seats.map(s => ({ name: s.name, bot: 2 })) }), me); } catch (e) { /* catégorie sans mots connus */ } f.value = a.m || (f.placeholder[0] + 'mot' + Math.random().toString(36).slice(2, 6)); if (Math.random() < .8) { document.querySelector('#actions form').requestSubmit(); return 1; } }
  const v = q => [...document.querySelectorAll('#game ' + q)].filter(e => !e.disabled && e.offsetParent && !/"t":"(non|temps|seche)"/.test(e.getAttribute('data-a') || '')), a = v('[data-a]'), s = v('[data-s]'), l = a.length && (!s.length || Math.random() < .6) ? a : s; if (!l.length) return 0; l[Math.floor(r * l.length)].click(); return 1; }"""
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    A, B = device(b, 'max@example.com'), device(b, 'claire@example.com')
    A.evaluate('window.MOI=0'); B.evaluate('window.MOI=1'); A.fill('#n1', 'Max'); B.fill('#n1', 'Claire')
    A.click('#btnNew'); A.wait_for_selector('#wait:not([hidden])'); code = A.inner_text('#waitCode')
    B.fill('#olCode', 'ZZZZ' if code != 'ZZZZ' else 'YYYY'); B.click('#btnOlJoin'); B.wait_for_selector('#olErr:not([hidden])')
    P = device(b, 'intrus@example.com', 834, 1194); P.fill('#olCode', code); P.click('#btnOlPlateau'); P.wait_for_selector('#game:not([hidden])')
    B.fill('#olCode', code); B.click('#btnOlJoin'); A.wait_for_selector('#wait', state='hidden'); B.wait_for_function('Noyau.etat() && Noyau.etat().R')
    n = idle = 0; coupe = False
    while n < 5000:
        if any(x.is_visible('#fin [data-n=again]') for x in (A, B)): break
        for x in (A, B):
            if x.is_visible('#fin [data-n=next]') and random.random() < .5: x.evaluate("(b => b && b.offsetParent && b.click())(document.querySelector('#fin [data-n=next]'))")
        k = A.evaluate(JOUE, random.random()) + B.evaluate(JOUE, random.random())
        if n >= 6 and not coupe:      # coupure réseau de l'invité pendant la partie, puis retour
            coupe = True; faux.cut.add(B.ctx); B.evaluate(JOUE, .3); B.wait_for_timeout(150); assert P.locator('#game [data-a], #game [data-s]').count() == 0, 'plateau cliquable'; faux.cut.discard(B.ctx); B.wait_for_timeout(2200)
        n += k; idle = 0 if k else idle + 1
        if idle: A.wait_for_timeout(10)
        assert idle < 900, 'bloqué ' + str(errs) + json.dumps(faux.rows)[:1500]
    A.wait_for_timeout(600); t = [json.dumps(x.evaluate('Noyau.etat().totals')) for x in (A, B, P)]
    if len(sys.argv) > 2: P.screenshot(path=sys.argv[2])
    ok = t[0] == t[1] == t[2] and not errs
    C = device(b, 'intrus@example.com'); C.fill('#olCode', code); C.click('#btnOlJoin'); C.wait_for_selector('#olErr:not([hidden])'); ok = ok and 'déjà' in C.inner_text('#olErr')
    print(ROOT.name, 'OK' if ok else 'ECHEC', '| coups', n, '| conflits rejoués', faux.conflicts, '| totaux', t, '| erreurs', errs[:3]); b.close(); sys.exit(0 if ok else 1)
