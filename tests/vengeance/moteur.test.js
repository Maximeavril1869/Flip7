/* Parties complètes entre ordinateurs : chaque coup proposé doit être légal et chaque partie doit finir. Lancer : node --test tests/ */
'use strict';
var test = require('node:test'), assert = require('node:assert'), J = require('../../vengeance/jeu.js');
function produit(l) { return l.reduce(function (a, d) { var r = []; a.forEach(function (o) { d.choix.forEach(function (c) { var x = Object.assign({}, o); x[d.k] = c[0]; r.push(x); }); }); return r; }, [{}]); }
function partie(n, opt, niv) {
  var G = { v: J.format, mode: 'solo', n: n, seats: [], opt: opt, totals: [], rounds: [], R: null, mem: {}, roundNo: 0, over: false, note: '' }, coups = 0, a, p, z, i;
  for (i = 0; i < n; i++) { G.seats.push({ name: 'J' + i, bot: Array.isArray(niv) ? niv[i % niv.length] : niv }); G.totals.push(0); }
  while (!G.over) {
    G.roundNo++; J.newRound(G); assert.ok(G.roundNo < 400, 'trop de manches');
    while (G.R.phase !== 'over') {
      z = J.attend(G); assert.ok(z.length, 'personne à attendre en phase ' + G.R.phase);
      p = z[Math.floor(Math.random() * z.length)]; a = J.bot(G, p);
      assert.ok(J.act(G, p, a), 'coup refusé : ' + G.R.phase + ' ' + JSON.stringify(a));
      G = JSON.parse(JSON.stringify(G)); assert.ok(++coups < 60000, 'partie sans fin');
    }
    assert.equal(G.rounds.length, G.roundNo);
  }
  assert.ok(J.winners(G).length); G.coups = coups; return G;
}
module.exports = { partie: partie, J: J };
if (require.main === module || !process.env.SANS) test(J.nom + ' : parties complètes, tous effectifs, options et niveaux', function () {
  var ns = {}; J.bots('solo').forEach(function (b) { ns[b + 1] = 1; }); J.bots('online').forEach(function (b) { ns[b + 2] = 1; });
  Object.keys(ns).forEach(function (n) { produit(J.options || []).forEach(function (o, k) { [1, 2, 3].forEach(function (l) { if (l === 3 && k) return; for (var i = 0; i < (process.env.COMPLET ? 4 : 1); i++) partie(+n, o, l); }); }); });
});
if (require.main === module || !process.env.SANS) test(J.nom + ' : coups invalides refusés', function () {
  var G = { n: Math.max(2, J.bots('solo')[0] + 1), seats: [], opt: {}, totals: [], rounds: [], mem: {}, roundNo: 1 }; for (var i = 0; i < G.n; i++) { G.seats.push({ name: 'J', bot: 0 }); G.totals.push(0); }
  (J.options || []).forEach(function (d) { G.opt[d.k] = d.def; }); J.newRound(G); var p = J.attend(G)[0], av = JSON.stringify(G);
  [null, {}, { t: 'zzz' }].forEach(function (a) { assert.ok(!J.act(G, p, a)); }); assert.equal(JSON.stringify(G), av);
});
