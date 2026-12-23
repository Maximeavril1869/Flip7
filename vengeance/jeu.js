/* Flip 7, mode Vengeance — moteur pur. Pousser sa chance jusqu'à 7 numéros différents ; même ceux qui restent peuvent être attaqués. */
(function (root, f) { var x = f(); if (typeof module !== "undefined" && module.exports) module.exports = x; else root.Jeu = x; })(this, function () {
  'use strict';
  function rnd(n) { return Math.floor(Math.random() * n); }
  function melange(a) { for (var i = a.length - 1; i > 0; i--) { var j = rnd(i + 1), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function serie(n) { var a = []; for (var i = 0; i < n; i++) a.push(i); return a; }
  function nom(G, p) { return G.seats[p].name.replace(/[<&]/g, ''); }
  function marque(G, g, bas, but) { G.R.phase = 'over'; G.R.gain = g; G.rounds.push(g.slice()); G.totals = G.totals.map(function (t, p) { return t + g[p]; }); }
  var AC = { un: { n: 'Une de plus', s: '+1🂠', d: 'le joueur visé prend une carte, puis doit rester' }, qu: { n: 'Quatre à la suite', s: '×4', d: 'le joueur visé prend 4 cartes' }, ec: { n: 'Échange', s: '⇄', d: 'échange deux cartes de deux joueurs' }, vo: { n: 'Vol', s: '🖐', d: 'vole une carte à un autre joueur' }, de: { n: 'Défausse', s: '✂', d: 'fait défausser une carte' } };
  function paquet() { var d = [], v, i, id = 0; function a(x) { x.i = id++; d.push(x); } a({ t: 'n', v: 0 }); a({ t: 'n', v: 1 }); for (v = 2; v <= 13; v++) for (i = 0; i < v; i++) a(i === 0 && v === 7 ? { t: 'n', v: 7, s: 'm' } : i === 0 && v === 13 ? { t: 'n', v: 13, s: 'c' } : { t: 'n', v: v }); [2, 4, 6, 8, 10, 'd'].forEach(function (x) { a({ t: 'm', v: x }); }); Object.keys(AC).forEach(function (k) { a({ t: 'a', k: k }); a({ t: 'a', k: k }); }); return d; }
  function newRound(G) {
    var M = G.mem; if (!M.pio) { M.pio = melange(paquet()); M.def = []; M.don = rnd(G.n); } else { G.R.li.forEach(function (l) { M.def = M.def.concat(l.n, l.m, l.x ? [l.x] : []); }); M.don = (M.don + 1) % G.n; }
    G.R = { phase: 'jeu', turn: M.don, li: G.seats.map(function () { return { n: [], m: [], st: 'actif', x: null }; }), file: [], cur: M.don, sept: -1, nv: null };
    for (var i = 1; i <= G.n; i++) G.R.file.push({ k: 'tire', p: (M.don + i) % G.n, r: 1, d: [] }); G.R.cur = M.don; avance(G);
  }
  function brutal(G) { return G.opt.regle === 'brutal'; }
  function pioche(G) { var M = G.mem; if (!M.pio.length) { M.pio = melange(M.def); M.def = []; } return M.pio.pop(); }
  function diff(l) { return l.n.filter(function (c, i) { return l.n.findIndex(function (d) { return d.v === c.v; }) === i; }).length; }
  function double(l) { return l.n.some(function (c, i) { return l.n.some(function (d, j) { if (j <= i || d.v !== c.v) return false; return !(c.v === 13 && l.n.filter(function (e) { return e.v === 13; }).length === 2 && (c.s === 'c' || d.s === 'c')); }); }); }
  function verif(G, p) { var l = G.R.li[p]; if (l.st === 'saute') return; if (double(l)) { l.st = 'saute'; G.note += ' ' + nom(G, p) + ' saute !'; } else if (diff(l) >= 7 && G.R.sept < 0) { G.R.sept = p; G.note += ' Sept numéros pour ' + nom(G, p) + ' !'; } }
  function score(G, p) {
    var l = G.R.li[p], s = 0, mo = l.m.filter(function (c) { return c.v !== 'd'; }).reduce(function (a, c) { return a + c.v; }, 0);
    if (l.st === 'saute') return brutal(G) ? -mo : 0;
    if (!l.n.some(function (c) { return c.v === 0; }) || G.R.sept === p) s = l.n.reduce(function (a, c) { return a + c.v; }, 0);
    if (l.m.some(function (c) { return c.v === 'd'; })) s = Math.floor(s / 2); s -= mo; return brutal(G) ? s : Math.max(0, s);
  }
  function vivants(G) { return serie(G.n).filter(function (p) { return G.R.li[p].st !== 'saute'; }); }
  function cartes(G, p) { return G.R.li[p].n.concat(G.R.li[p].m); }
  function toutes(G) { var o = []; vivants(G).forEach(function (p) { cartes(G, p).forEach(function (c) { o.push([p, c.i]); }); }); return o; }
  function cibles(G) {      // choix possibles pour la carte en cours : joueurs (q) ou cartes ([p, id])
    var e = G.R.file[0], c = e.c; if (c.t === 'm') return brutal(G) ? serie(G.n) : vivants(G); if (c.k === 'un' || c.k === 'qu') return vivants(G);
    if (c.k === 'vo') return toutes(G).filter(function (x) { return x[0] !== e.p; }); if (c.k === 'de') return toutes(G); var t = toutes(G); return t.some(function (x) { return x[0] !== t[0][0]; }) ? t : [];
  }
  function attend(G) { return G.R.phase === 'over' ? [] : [G.R.turn]; }
  function prend(G, p, id) { var l = G.R.li[p], r = null; ['n', 'm'].forEach(function (z) { l[z] = l[z].filter(function (c) { if (c.i === id) { r = c; return false; } return true; }); }); return r; }
  function met(G, p, c) { G.R.li[p][c.t === 'm' ? 'm' : 'n'].push(c); G.R.nv = c.i; }
  function recoit(G, p, c) {      // numéro reçu
    var l = G.R.li[p]; G.note += ' ' + nom(G, p) + ' : ' + c.v + (c.s === 'm' ? ' de malchance' : c.s === 'c' ? ' porte-bonheur' : '') + '.'; G.R.nv = c.i;
    if (c.s === 'm') { G.mem.def = G.mem.def.concat(l.n, l.m); l.n = [c]; l.m = []; return; }
    l.n.push(c); if (double(l)) { l.n.pop(); l.x = c; l.st = 'saute'; G.note += ' Doublon, il saute !'; } else verif(G, p);
  }
  function avance(G) {
    var R = G.R, e, c;
    while (R.sept < 0 && (e = R.file[0])) {
      if (e.k === 'tire') {
        if (R.li[e.p].st === 'saute' || !e.r) { R.file.shift(); if (R.li[e.p].st === 'saute') e.d.forEach(function (x) { G.mem.def.push(x.c); }); else R.file = e.d.concat(e.reste ? [{ k: 'reste', p: e.p }] : [], R.file); continue; }
        e.r--; c = pioche(G); if (!c) { R.file = []; break; } if (c.t === 'n') recoit(G, e.p, c); else { G.note += ' ' + nom(G, e.p) + ' tire ' + (c.t === 'm' ? (c.v === 'd' ? '÷2' : '−' + c.v) : AC[c.k].n) + '.'; e.d.push({ k: 'choix', p: e.p, c: c }); } continue;
      }
      if (e.k === 'reste') { if (R.li[e.p].st === 'actif') R.li[e.p].st = 'reste'; R.file.shift(); continue; }
      if (R.li[e.p].st === 'saute') { G.mem.def.push(e.c); R.file.shift(); continue; }
      c = cibles(G); if (!c.length) { G.mem.def.push(e.c); G.note += ' Sans effet.'; R.file.shift(); continue; }
      if (c.length === 1) { applique(G, e.c.k === 'ec' ? null : c[0]); continue; }
      R.phase = 'choix'; R.turn = e.p; return;
    }
    if (R.sept >= 0) { R.file.forEach(function (x) { if (x.c) G.mem.def.push(x.c); (x.d || []).forEach(function (y) { G.mem.def.push(y.c); }); }); R.file = []; if (brutal(G)) { R.phase = 'sept'; R.turn = R.sept; return; } return fin(G, R.sept); }
    if (!R.li.some(function (l) { return l.st === 'actif'; })) return fin(G, -1);
    do { R.cur = (R.cur + 1) % G.n; } while (R.li[R.cur].st !== 'actif'); R.turn = R.cur; R.phase = 'jeu';
  }
  function fin(G, bonus, moins) {
    var g = G.seats.map(function (s, p) { return score(G, p) + (p === bonus ? 15 : 0) - (p === moins ? 15 : 0); }); marque(G, g);
    var m = Math.max.apply(null, G.totals); G.over = m >= G.opt.but && G.totals.filter(function (t) { return t === m; }).length === 1;
  }
  function applique(G, x, y) {
    var R = G.R, e = R.file.shift(), c = e.c, a, b; if (c.t === 'm') { met(G, x, c); G.note += ' ' + (c.v === 'd' ? '÷2' : '−' + c.v) + ' pour ' + nom(G, x) + '.'; return; }
    G.mem.def.push(c); G.note += ' ' + nom(G, e.p) + ' joue ' + AC[c.k].n + (typeof x === 'number' ? ' sur ' + nom(G, x) : '') + '.';
    if (c.k === 'un') R.file.unshift({ k: 'tire', p: x, r: 1, d: [], reste: 1 }); if (c.k === 'qu') R.file.unshift({ k: 'tire', p: x, r: 4, d: [] });
    if (c.k === 'de') G.mem.def.push(prend(G, x[0], x[1])); if (c.k === 'vo') { met(G, e.p, prend(G, x[0], x[1])); verif(G, e.p); }
    if (c.k === 'ec') { a = prend(G, x[0], x[1]); b = prend(G, y[0], y[1]); met(G, x[0], b); met(G, y[0], a); verif(G, x[0]); verif(G, y[0]); }
  }
  function egal(a, b) { return a === b || (a && b && a[0] === b[0] && a[1] === b[1]); }
  function act(G, p, a) {
    var R = G.R, l = R.li[p], c; if (!a) return false;
    if (R.phase === 'jeu') { if (a.t === 'pio') { G.note = ''; R.file = [{ k: 'tire', p: p, r: 1, d: [] }]; avance(G); return true; } if (a.t === 'reste') { if (!peutRester(G, p)) return false; l.st = 'reste'; G.note = nom(G, p) + ' reste.'; avance(G); return true; } return false; }
    if (R.phase === 'choix' && a.t === 'vise') { c = cibles(G); if (!c.some(function (z) { return egal(z, a.x); })) return false; if (R.file[0].c.k === 'ec' && (!a.y || a.y[0] === a.x[0] || !c.some(function (z) { return egal(z, a.y); }))) return false; G.note = ''; applique(G, a.x, a.y); avance(G); return true; }
    if (R.phase === 'sept' && a.t === 'sept') { if (a.q != null && (a.q === p || !R.li[a.q])) return false; fin(G, a.q == null ? p : -1, a.q == null ? -1 : a.q); return true; }
    return false;
  }
  function peutRester(G, p) { var l = G.R.li[p]; return l.n.length + l.m.length > 0 && !l.n.some(function (c) { return c.v === 0; }); }
  /* ---------- Ordinateur ---------- */
  function essai(G, p, a) { var g = { n: G.n, seats: G.seats, opt: G.opt, totals: G.totals, rounds: [], roundNo: 1, note: '', mem: { pio: [], def: [] }, R: JSON.parse(JSON.stringify(G.R)) }; applique(g, a.x, a.y); return serie(G.n).map(function (q) { return score(g, q) + (g.R.sept === q ? 40 : 0); }); }
  function interet(G, p, s) { var m = 0; s.forEach(function (x, q) { if (q !== p) m += x * (.4 + Math.min(1, G.totals[q] / G.opt.but)); }); return s[p] * 1.4 - m / Math.max(1, G.n - 1) * 1.6; }
  function risque(G, p) { var l = G.R.li[p], t = G.mem.pio, b = 0, g = 0; t.forEach(function (c) { if (c.t !== 'n') return; if (c.s === 'm') { b += .8; return; } var x = { n: l.n.concat(c) }; if (double(x)) b++; else g += c.v; }); return { b: t.length ? b / t.length : .3, g: t.length ? g / t.length : 5 }; }
  function bot(G, p) {
    var R = G.R, niv = G.seats[p].bot, br = niv === 1 ? 14 : niv === 2 ? 8 : .1, b = null, bs = -1e9;
    if (R.phase === 'jeu') { if (!peutRester(G, p)) return { t: 'pio' }; if (niv === 1) return { t: score(G, p) < 12 + rnd(16) ? 'pio' : 'reste' }; var r = risque(G, p), s = score(G, p), d = diff(R.li[p]); if (s + G.totals[p] >= G.opt.but && s > 0 && s + G.totals[p] > Math.max.apply(null, G.totals.map(function (t, q) { return q === p ? 0 : t + score(G, q); }))) return { t: 'reste' }; return { t: (1 - r.b) * (r.g + (d === 6 ? 15 + s * .2 : 0)) > r.b * s * (niv === 3 ? 1 : 1.5) ? 'pio' : 'reste' }; }
    if (R.phase === 'sept') { var q = serie(G.n).filter(function (x) { return x !== p; }).sort(function (x, y) { return G.totals[y] - G.totals[x]; })[0]; return { t: 'sept', q: niv > 1 && G.totals[q] > G.totals[p] + 40 ? q : null }; }
    var e = R.file[0], c = e.c, C = cibles(G);
    function vaut(a, v) { v += Math.random() * br; if (v > bs) { bs = v; b = a; } }
    if (c.t === 'a' && (c.k === 'un' || c.k === 'qu')) C.forEach(function (x) { var k = risque(G, x), s = score(G, x), n = c.k === 'un' ? 1 : 3, pb = 1 - Math.pow(1 - k.b, n); vaut({ t: 'vise', x: x }, x === p ? (1 - pb) * k.g * n - pb * s : pb * s - (1 - pb) * k.g * n); });
    else if (c.k === 'ec') C.forEach(function (x, i) { C.forEach(function (y, j) { if (j > i && x[0] !== y[0]) vaut({ t: 'vise', x: x, y: y }, interet(G, p, essai(G, p, { x: x, y: y }))); }); });
    else C.forEach(function (x) { vaut({ t: 'vise', x: x }, interet(G, p, essai(G, p, { x: x }))); });
    return b;
  }
  return { id: 'flip7vengeance', nom: 'Vengeance', format: 1, AC: AC, cibles: cibles, score: score, diff: diff, peutRester: peutRester, bots: function (m) { return m === 'solo' ? [2, 3, 4, 5] : [1, 2, 3, 4]; }, texteSolo: '3 à 6 joueurs, trois niveaux', texteOnline: 'À deux, avec au moins un ordinateur (3 joueurs minimum)',
    options: [{ k: 'but', titre: 'Objectif', choix: [[100, '100'], [200, '200'], [300, '300 points']], def: 200 }, { k: 'regle', titre: 'Règle', choix: [['normal', 'Normale'], ['brutal', 'Brutale']], def: 'normal', aide: 'Brutale : scores négatifs possibles, malus aussi sur les joueurs sautés, et un Flip 7 peut retirer 15 points à un adversaire.' }],
    delai: function () { return 1500; }, newRound: newRound, attend: attend, act: act, bot: bot, winners: function (G) { var m = Math.max.apply(null, G.totals); return serie(G.n).filter(function (p) { return G.totals[p] === m; }); } };
});
