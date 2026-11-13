/* Tests du moteur Flip 7 (sans navigateur). Lancer : node tests/engine.test.js */
const assert = require('assert');
const E = require('../engine.js');
let n = 0;
const ok = (name, fn) => Promise.resolve().then(fn).then(() => { n++; console.log('  OK   ' + name); });

function seeded(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const bots = k => Array.from({ length: k }, (_, i) => ({ name: 'B' + i, human: false }));
const baseUi = extra => Object.assign({ notify() {}, chooseHitStay: () => 'stay', chooseTarget: (g, p, k, el) => el[0], roundEnd() {} }, extra);

(async () => {
  await ok('paquet de 94 cartes', () => assert.strictEqual(E.makeDeck().length, 94));
  await ok('score : numéros, ×2, +N, Flip 7', () => {
    const p = { status: 'stayed', nums: [{ v: 3 }, { v: 4 }], mods: [{ k: 'x2' }, { k: 'plus', v: 2 }], flip7: false };
    assert.strictEqual(E.scoreOf(p), 16);
    p.flip7 = true; assert.strictEqual(E.scoreOf(p), 31);
    p.status = 'busted'; assert.strictEqual(E.scoreOf(p), 0);
  });
  await ok('parties d\'ordis : cartes conservées (94) et un vainqueur', async () => {
    for (let s = 1; s <= 30; s++) {
      const g = new E.Game({ players: bots(2 + (s % 5)), target: 100 }, baseUi(), seeded(s));
      const w = await g.run();
      assert.ok(w, 'vainqueur, graine ' + s);
      assert.strictEqual(g.countCards(), 94, 'cartes, graine ' + s);
    }
  });
  await ok('reprise depuis chaque point de reprise : même fin de partie', async () => {
    for (let s = 1; s <= 8; s++) {
      const cps = [];
      const ui = baseUi({ checkpoint(g, cp) { cps.push({ cp, snap: g.snapshot() }); } });
      const g = new E.Game({ players: bots(3), target: 100 }, ui, seeded(s));
      await g.run();
      for (const c of cps) {
        const g2 = E.Game.fromSnapshot(c.snap, baseUi(), seeded(99));
        const w = await g2.run(Object.assign({}, c.cp));
        assert.ok(w, 'reprise ' + c.cp.k + ' graine ' + s);
        assert.strictEqual(g2.countCards(), 94);
      }
    }
  });
  await ok('un doublon fait sauter, une Seconde chance l\'annule', async () => {
    const g = new E.Game({ players: bots(2), target: 100 }, baseUi(), seeded(1));
    const p = g.players[0];
    p.nums.push({ id: 1000, t: 'num', v: 5 });
    await g.give(p, { id: 1001, t: 'num', v: 5 }, null);
    assert.strictEqual(p.status, 'busted');
    const q = g.players[1];
    q.nums.push({ id: 1002, t: 'num', v: 7 }); q.second = { id: 1003, t: 'act', k: 'second' };
    await g.give(q, { id: 1004, t: 'num', v: 7 }, null);
    assert.strictEqual(q.status, 'active'); assert.strictEqual(q.second, null);
  });
  await ok('sept numéros différents = Flip 7 (+15) et fin de manche', async () => {
    const g = new E.Game({ players: bots(2), target: 1000 }, baseUi(), seeded(1));
    const p = g.players[0];
    for (let v = 1; v <= 6; v++) p.nums.push({ id: 2000 + v, t: 'num', v });
    await g.give(p, { id: 2100, t: 'num', v: 7 }, null);
    assert.ok(p.flip7 && g.roundEnded);
    assert.strictEqual(E.scoreOf(p), 28 + 15);
  });
  console.log('\n' + n + ' vérifications OK');
})().catch(e => { console.error('ECHEC', e); process.exit(1); });
