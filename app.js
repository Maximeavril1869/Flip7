/* Flip 7 — interface (PWA). Deux modes : Solo (contre l'ordi, sur l'appareil) et En ligne (2 humains max, chacun sur son appareil, via Supabase). */
(function () {
  'use strict';
  const E = window.Flip7Engine, EL = window.EnLigne;
  const { Game } = E;
  const APP_VERSION = '7';
  const $ = s => document.querySelector(s);
  const KEY = 'flip7.setup.v2', KEY_MAP = 'flip7.online.v1';
  const COLORS = ['#6b7280', '#e4572e', '#f08a24', '#d9a900', '#8aa61a', '#3a9d4f', '#12a38a', '#1b9bb8', '#2f7fd8', '#4c63d9', '#7a4fd6', '#b04fc4', '#d6458f'];
  const SPEED = () => (window.F7_SPEED != null ? window.F7_SPEED : 1);

  /* ---------- Réglages ---------- */
  const defaults = () => ({
    mode: 'solo', n: 2, bots: 1, target: 200,
    names: ['Joueur 1', 'Ordi 1', 'Ordi 2', 'Ordi 3', 'Ordi 4', 'Ordi 5']
  });
  let setup = defaults();
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && Array.isArray(s.names) && s.names.length === 6) setup = Object.assign(defaults(), s);
  } catch (e) { /* ignore */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(setup)); } catch (e) { /* ignore */ } };
  const getMap = () => { try { return JSON.parse(localStorage.getItem(KEY_MAP)) || {}; } catch (e) { return {}; } };
  const setMap = (id, me) => { try { const m = getMap(); m[id] = me; localStorage.setItem(KEY_MAP, JSON.stringify(m)); } catch (e) { /* ignore */ } };

  let game = null;        // Game réel (solo / hôte) ou « vue » (invité)
  let pending = null;     // question posée à CET appareil
  let roundResolve = null;
  let ONL = null;         // état de la partie en ligne
  let olError = '';
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const uid = () => Math.random().toString(36).slice(2, 9);
  const clone = o => JSON.parse(JSON.stringify(o));

  /* ---------- Menu ---------- */
  function renderSetup() {
    const online = setup.mode === 'online';
    const pills = (arr, cur, attr, fmt) => arr.map(v => `<button class="pill ${cur === v ? 'on' : ''}" data-${attr}="${v}">${fmt ? fmt(v) : v}</button>`).join('');
    let body;
    if (!online) {
      const rows = setup.names.slice(0, setup.n).map((nm, i) => `
        <div class="prow">
          <input data-name="${i}" value="${esc(nm)}" maxlength="14" aria-label="Nom du joueur ${i + 1}">
          <span class="kind fixed ${i === 0 ? 'human' : 'bot'}">${i === 0 ? '👤 Toi' : '🤖 Ordi'}</span>
        </div>`).join('');
      body = `
        <div class="field"><label>Nombre de joueurs</label><div class="pills">${pills([2, 3, 4, 5, 6], setup.n, 'n')}</div></div>
        <div class="field"><label>Joueurs</label>${rows}</div>
        <div class="field"><label>Objectif</label><div class="pills">${pills([100, 200, 300], setup.target, 'target', t => t + ' pts')}</div></div>
        <button class="big" id="btnStart">Jouer</button>`;
    } else if (!EL.connecte()) {
      body = `
        <div class="field stack"><label>Compte pour jouer en ligne</label>
          <input class="ol" id="ol-email" type="email" placeholder="E-mail du compte" autocomplete="username" autocapitalize="none">
          <input class="ol" id="ol-pwd" type="password" placeholder="Mot de passe" autocomplete="current-password">
          <button class="big" id="ol-login">Se connecter</button>
          ${olError ? `<p class="olerr">${esc(olError)}</p>` : ''}
        </div>`;
    } else {
      body = `
        <div class="field"><label>Ton prénom</label>
          <div class="prow"><input data-name="0" id="ol-name" value="${esc(setup.names[0])}" maxlength="14" aria-label="Ton prénom"></div></div>
        <div class="field"><label>Ordis autour de la table (2 humains en ligne)</label><div class="pills">${pills([0, 1, 2, 3, 4], setup.bots, 'bots')}</div></div>
        <div class="field"><label>Objectif</label><div class="pills">${pills([100, 200, 300], setup.target, 'target', t => t + ' pts')}</div></div>
        <button class="big" id="btnCreate">Créer une partie en ligne</button>
        <div class="field"><label>Rejoindre une partie</label>
          <div class="olrow"><input id="ol-code" maxlength="4" placeholder="Code" autocapitalize="characters" autocomplete="off"><button id="ol-join">Rejoindre</button></div></div>
        <div class="field"><label>Parties en cours</label><div class="ollist" id="ol-list"></div></div>
        <div class="hint">Connecté : ${esc(EL.email())} <button class="linkbtn" id="ol-logout">Se déconnecter</button></div>
        ${olError ? `<p class="olerr">${esc(olError)}</p>` : ''}`;
    }
    $('#setup').innerHTML = `
      <div class="setup-card">
        <div class="logo">Flip <b>7</b></div>
        <div class="field"><label>Mode de jeu</label>
          <div class="pills">
            <button class="pill ${!online ? 'on' : ''}" data-mode="solo">Contre l’ordi</button>
            <button class="pill ${online ? 'on' : ''}" data-mode="online">En ligne</button>
            <button class="pill" id="btnVengeance">Vengeance</button>
          </div>
        </div>
        ${body}
        <button class="ghost" id="btnRules2">Règles du jeu</button>
        <p class="ver">Version ${APP_VERSION}</p>
      </div>`;
    if (online && EL.connecte()) loadList();
  }

  function loadList() {
    const list = $('#ol-list');
    if (!list) return;
    EL.liste('flip7').then(a => {
      const l = $('#ol-list'); if (!l) return;
      if (!a.length) { l.innerHTML = '<div class="hint">Aucune pour l’instant.</div>'; return; }
      l.innerHTML = a.map(r => `<div class="olitem"><div class="t"><b>${esc(r.id)}</b><small>${esc(r.titre || '')}</small></div>
        <button data-ol="resume" data-id="${esc(r.id)}">Reprendre</button><button data-ol="del" data-id="${esc(r.id)}" aria-label="Supprimer la partie ${esc(r.id)}">✕</button></div>`).join('');
    }).catch(e => { const l = $('#ol-list'); if (l) l.innerHTML = `<div class="olerr">${e.kind === 'reseau' ? 'Pas de réseau.' : 'Erreur : ' + esc(e.message)}</div>`; });
  }

  $('#setup').addEventListener('click', e => {
    const t = e.target.closest('button');
    if (!t) return;
    const d = t.dataset;
    if (d.mode) { setup.mode = d.mode; olError = ''; }
    else if (d.n) setup.n = +d.n;
    else if (d.bots !== undefined) setup.bots = +d.bots;
    else if (d.target) setup.target = +d.target;
    else if (t.id === 'btnStart') { save(); startSolo(); return; }
    else if (t.id === 'btnVengeance') { save(); location.href = 'vengeance/index.html'; return; }
    else if (t.id === 'btnRules2') { showRules(); return; }
    else if (t.id === 'ol-login') {
      olError = '';
      EL.login($('#ol-email').value.trim(), $('#ol-pwd').value).then(renderSetup).catch(err => {
        olError = err.kind === 'bad' ? 'E-mail ou mot de passe refusé.' : err.kind === 'reseau' ? 'Pas de réseau.' : 'Erreur : ' + err.message;
        renderSetup();
      });
      return;
    }
    else if (t.id === 'ol-logout') { EL.logout(); renderSetup(); return; }
    else if (t.id === 'btnCreate') { save(); onlineCreate(); return; }
    else if (t.id === 'ol-join') { save(); onlineJoin($('#ol-code').value); return; }
    else if (d.ol === 'resume') { onlineResume(d.id); return; }
    else if (d.ol === 'del') {
      if (confirm('Supprimer la partie ' + d.id + ' pour les deux joueurs ?')) EL.supprimer(d.id).then(loadList).catch(() => {});
      return;
    }
    else return;
    save(); renderSetup();
  });
  $('#setup').addEventListener('input', e => {
    if (e.target.dataset.name !== undefined) {
      setup.names[+e.target.dataset.name] = e.target.value;
      save();
    }
  });

  /* ---------- Solo ---------- */
  function showBoard(n) {
    $('#setup').hidden = true;
    $('#game').hidden = false;
    $('#overlay').hidden = true;
    $('#modal').hidden = true;
    $('#board').className = 'board';
    $('#board').dataset.n = n;
  }

  function startSolo() {
    const players = setup.names.slice(0, setup.n).map((nm, i) => ({
      name: (nm || '').trim() || (i === 0 ? 'Joueur 1' : 'Ordi ' + i), human: i === 0
    }));
    if (game && game.abort) game.abort();
    pending = null;
    const g = game = new Game({ players, target: setup.target }, soloUi);
    showBoard(players.length);
    g.run().then(w => { if (w && game === g) startSolo(); }).catch(err => { console.error(err); });
  }

  function goHome() {
    if (game && game.abort) game.abort();
    onlineStop();
    game = null; pending = null;
    if (roundResolve) { roundResolve = null; }
    $('#overlay').hidden = true;
    $('#modal').hidden = true;
    $('#game').hidden = true;
    $('#setup').hidden = false;
    renderSetup();
  }

  const DELAYS = { roundStart: 800, draw: 650, bust: 1200, stay: 500, freeze: 1000, flip3: 1000, flip7: 1600, secondUsed: 1000, giveSecond: 900, reshuffle: 900, turn: 0, roundEnd: 600 };
  const delayOf = type => Math.round((DELAYS[type] || 0) * SPEED());

  const soloUi = {
    async notify(g, ev) {
      if (g !== game) return;
      render();
      const d = delayOf(ev.type);
      if (d) await sleep(d);
    },
    chooseHitStay(g, p, canStay) {
      return new Promise(res => { pending = { mode: 'hs', pid: p.id, canStay, res }; render(); });
    },
    chooseTarget(g, p, kind, elig) {
      return new Promise(res => { pending = { mode: 'target', pid: p.id, kind, elig, res }; render(); });
    },
    roundEnd(g, results, winner) {
      return new Promise(res => {
        roundResolve = () => { $('#overlay').hidden = true; res(); };
        showRoundEnd(g, results, winner, () => { const r = roundResolve; roundResolve = null; r && r(); });
      });
    }
  };

  function answer(v) {
    if (!pending) return;
    const p = pending; pending = null;
    render();
    p.res(v);
  }

  /* ---------- Rendu ---------- */
  function cardLabel(c) {
    if (c.t === 'num') return String(c.v);
    if (c.t === 'mod') return c.k === 'x2' ? '×2' : '+' + c.v;
    return { freeze: 'Gel ❄', flip3: 'Triple pioche', second: 'Seconde chance' }[c.k];
  }

  function cardHtml(c, extra) {
    const cls = ['card', extra || ''];
    let style = '', txt;
    if (c.t === 'num') { style = `--c:${COLORS[c.v]}`; txt = c.v; }
    else if (c.t === 'mod') { cls.push('mod'); txt = c.k === 'x2' ? '×2' : '+' + c.v; }
    else { cls.push('second'); txt = '♥'; }
    if (game.lastEvent && game.lastEvent.type === 'draw' && game.lastEvent.card && game.lastEvent.card.id === c.id) cls.push('new');
    return `<div class="${cls.join(' ')}" style="${style}" title="${esc(cardLabel(c))}">${txt}</div>`;
  }

  /* Qui doit répondre en ce moment (sur n'importe quel appareil) ? */
  function curAsk() {
    if (pending) return { kind: pending.mode === 'hs' ? 'hs' : 'target', what: pending.kind, pid: pending.pid };
    if (ONL && ONL.ask && ONL.ask.kind !== 'next') return ONL.ask;
    return null;
  }

  function msgText() {
    const g = game, ev = g.lastEvent, a = curAsk();
    if (a && a.kind === 'hs') return `${g.players[a.pid].name}, tu pioches ou tu restes ?`;
    if (a && a.kind === 'target') {
      const n = g.players[a.pid].name;
      return { freeze: `${n}, qui veux-tu geler ? ❄`, flip3: `${n}, qui doit piocher trois cartes ?`, second: `${n}, à qui donner la Seconde chance ? ♥` }[a.what] || '';
    }
    if (!ev) return '';
    switch (ev.type) {
      case 'roundStart': return `Manche ${g.round} — ${ev.dealer.name} distribue`;
      case 'draw': return `${ev.p.name} pioche : ${cardLabel(ev.card)}`;
      case 'bust': return `💥 ${ev.p.name} saute ! (second ${ev.card.v})`;
      case 'secondUsed': return `♥ ${ev.p.name} utilise sa Seconde chance`;
      case 'giveSecond': return `${ev.p.name} offre une Seconde chance à ${ev.t.name}`;
      case 'stay': return `${ev.p.name} reste`;
      case 'freeze': return `❄ ${ev.p.name} gèle ${ev.t.id === ev.p.id ? 'sa propre main' : ev.t.name}`;
      case 'flip3': return `${ev.p.name} envoie Triple pioche à ${ev.t.id === ev.p.id ? 'lui-même' : ev.t.name}`;
      case 'flip7': return `🎉 FLIP 7 ! ${ev.p.name} gagne 15 points`;
      case 'reshuffle': return 'La défausse est remélangée';
      case 'turn': return `${ev.p.name}, à toi !`;
      default: return '';
    }
  }

  function zoneHtml(p) {
    const g = game;
    const cards = [
      ...p.nums.slice().sort((a, b) => a.v - b.v).map(c => cardHtml(c)),
      ...p.mods.map(c => cardHtml(c)),
      p.second ? cardHtml(p.second) : '',
      p.bustCard ? cardHtml(p.bustCard, 'dup') : ''
    ].join('');
    let badge = '';
    if (p.status === 'busted') badge = '<span class="badge busted">Sauté</span>';
    else if (p.status === 'frozen') badge = '<span class="badge frozen">Gelé ❄</span>';
    else if (p.status === 'stayed') badge = '<span class="badge stayed">Reste</span>';
    if (p.flip7) badge = '<span class="badge flip7">FLIP 7 !</span>';
    const sc = g.scoreOf(p);
    const a = curAsk();
    const targetable = pending && pending.mode === 'target' && pending.elig.includes(p.id);
    const mineAsk = pending && pending.mode === 'hs' && pending.pid === p.id;
    const isTurn = a && a.kind === 'hs' && a.pid === p.id;
    const cls = ['zone', 's-' + p.status, (g.current === p.id || isTurn) && p.status === 'active' ? 'turn' : '', targetable ? 'targetable' : ''];
    const actions = mineAsk ? `
      <div class="zactions">
        <button class="btn-hit" data-act="hit">Piocher</button>
        <button class="btn-stay" data-act="stay" ${pending.canStay ? '' : 'disabled'}>Rester${sc ? ' (' + sc + ')' : ''}</button>
      </div>` : '';
    return `<div class="${cls.join(' ')}" data-pid="${p.id}">
      <div class="zinfo">
        <div class="zhead"><span class="name">${esc(p.name)} ${p.human ? '' : '<small>🤖</small>'}</span><span class="total">${p.total}</span></div>
        <div class="zstat">${badge}<span class="pts">${p.status === 'busted' ? '' : '+' + sc + ' cette manche'}</span></div>
      </div>
      <div class="cards">${cards}</div>
      ${actions}
    </div>`;
  }

  function render() {
    if (!game) return;
    const g = game;
    $('#info').innerHTML = `Manche <b>${Math.max(g.round, 1)}</b> · Pioche <b>${g.deck.length}</b> · Objectif <b>${g.target}</b>`;
    $('#board').dataset.n = g.players.length;
    $('#board').innerHTML = `
      <div class="center"><div class="msg">${esc(msgText())}</div></div>
      <div class="row bottom">${g.players.map(zoneHtml).join('')}</div>`;
  }

  $('#board').addEventListener('click', e => {
    const btn = e.target.closest('button[data-act]');
    if (btn && pending && pending.mode === 'hs') { answer(btn.dataset.act); return; }
    const z = e.target.closest('.zone.targetable');
    if (z && pending && pending.mode === 'target') answer(+z.dataset.pid);
  });

  /* ---------- Fin de manche ---------- */
  function showRoundEnd(g, results, winner, onNext) {
    const sorted = results.slice().sort((a, b) => b.total - a.total);
    const rows = sorted.map(r => `
      <tr class="${winner && r.p.id === winner.id ? 'win' : ''}">
        <td>${esc(r.p.name)}${r.flip7 ? ' 🎉' : ''}${r.busted ? ' 💥' : ''}</td>
        <td>${r.busted ? '0' : '+' + r.round}</td>
        <td>${r.total}</td>
      </tr>`).join('');
    const title = winner ? `🏆 ${esc(winner.name)} gagne la partie !` : `Fin de la manche ${g.round}`;
    const label = winner ? 'Nouvelle partie' : 'Manche suivante';
    const tie = !winner && Math.max(...g.players.map(p => p.total)) >= g.target
      ? '<p class="small-txt">Égalité en tête : on rejoue une manche pour départager.</p>' : '';
    const ov = $('#overlay');
    ov.innerHTML = `
      <div class="panel">
        <h2>${title}</h2>
        <table class="res"><tr><th>Joueur</th><th>Manche</th><th>Total</th></tr>${rows}</table>
        ${tie}
      </div>
      <button class="big" data-next>${label}</button>`;
    ov.hidden = false;
    ov.onclick = e => {
      if (!e.target.closest('[data-next]')) return;
      ov.onclick = null;
      ov.hidden = true;
      onNext();
    };
  }

  /* ---------- Règles & confirmation ---------- */
  function showRules() {
    const m = $('#modal');
    m.innerHTML = `<div class="panel">
      <h2>Règles de Flip 7</h2>
      <p>Tu pioches des cartes une à une pour faire le plus de points possible, sans tomber deux fois sur le même numéro.</p>
      <h3>Ton tour</h3>
      <ul>
        <li><b>Piocher</b> : tu ajoutes une carte à ta main.</li>
        <li><b>Rester</b> : tu mets tes points de côté et tu sors de la manche.</li>
        <li>Si tu pioches un <b>numéro que tu as déjà</b>, tu sautes : 0 point pour la manche.</li>
      </ul>
      <h3>Les cartes</h3>
      <ul>
        <li><b>Numéros 0 à 12</b> : valent leur valeur (il y a autant d'exemplaires que le numéro).</li>
        <li><b>+2 / +4 / +6 / +8 / +10</b> : points en plus. <b>×2</b> double tes numéros.</li>
        <li><b>Gel ❄</b> : un joueur actif de ton choix (toi compris) est gelé : il empoche ses points et sort.</li>
        <li><b>Triple pioche</b> : un joueur actif de ton choix (toi compris) pioche 3 cartes d'affilée.</li>
        <li><b>Seconde chance ♥</b> : annule un doublon (une seule à la fois ; une deuxième est offerte à un autre joueur).</li>
      </ul>
      <h3>Flip 7</h3>
      <p>7 numéros différents dans ta main : <b>+15 points</b> et la manche s'arrête aussitôt.</p>
      <h3>Fin de partie</h3>
      <p>La partie se termine à la fin de la manche où quelqu'un atteint l'objectif (200 par défaut). Le plus haut total gagne.</p>
      <div class="confirm"><button data-close>Fermer</button></div>
    </div>`;
    m.hidden = false;
    m.onclick = e => { if (e.target.closest('[data-close]') || e.target === m) m.hidden = true; };
  }
  $('#btnRules').onclick = showRules;

  $('#btnHome').onclick = () => {
    const m = $('#modal');
    const online = !!ONL;
    m.innerHTML = `<div class="panel"><h2>Quitter la partie ?</h2>
      <p class="small-txt">${online ? 'La partie reste ouverte : tu pourras la reprendre depuis le menu.' : 'La partie en cours sera perdue.'}</p>
      <div class="confirm"><button data-close>Continuer</button><button class="danger" data-quit id="btn-quit">Quitter</button></div></div>`;
    m.hidden = false;
    m.onclick = e => {
      if (e.target.closest('[data-quit]')) { m.hidden = true; goHome(); }
      else if (e.target.closest('[data-close]') || e.target === m) m.hidden = true;
    };
  };

  /* =====================================================================
     EN LIGNE
     L'hôte (siège 0) fait tourner le moteur, joue les ordis et publie l'état entier dans la ligne de la partie.
     L'invité (siège 1) affiche cet état et n'envoie que ses réponses (piocher / rester, cible, « manche suivante »).
     Mains cachées : on se fait confiance (l'état complet est dans la ligne, l'écran n'affiche que ce qui se voit à table).
     ===================================================================== */

  function viewOf(live) {
    const players = live.players;
    const byId = id => (id == null ? null : players[id]);
    const ev = live.ev ? Object.assign({}, live.ev, { p: byId(live.ev.pid), t: byId(live.ev.tid), dealer: byId(live.ev.did) }) : null;
    return { players, deck: { length: live.deckN }, round: live.round, target: live.target, current: live.current, lastEvent: ev, scoreOf: E.scoreOf };
  }
  function wireEv(ev) {
    if (!ev) return null;
    const o = { type: ev.type };
    if (ev.p) o.pid = ev.p.id;
    if (ev.t) o.tid = ev.t.id;
    if (ev.dealer) o.did = ev.dealer.id;
    if (ev.card) o.card = ev.card;
    return o;
  }
  function liveOf(g) {
    return { players: clone(g.players), deckN: g.deck.length, round: g.round, target: g.target, current: g.current, ev: wireEv(g.lastEvent) };
  }
  function titre() {
    const o = ONL, names = o.online.names.filter(Boolean).join(' et ');
    const round = o.st && o.st.live ? o.st.live.round : (game && game.round) || 0;
    return names + ' · ' + (o.online.joined ? 'manche ' + Math.max(round, 1) : 'en attente');
  }

  function onlineStart(id, me, version, st) {
    onlineStop();
    ONL = { id, me, version, st, online: st.online, cfg: st.cfg, ask: st.ask || null, cp: st.cp || null, results: null,
      dirty: false, pushing: false, busy: false, ops: [], replied: null, remote: null, status: 'ok', watch: null, retry: null, hostRunning: false, ovKey: null };
    setMap(id, me);
    ONL.watch = EL.surveiller(id, () => (ONL ? ONL.version : 0), onRemote, onStatus);
  }
  function onlineStop() {
    if (ONL) { if (ONL.watch) ONL.watch.stop(); clearTimeout(ONL.retry); }
    ONL = null;
    const b = $('#offbar'); if (b) b.hidden = true;
  }
  function netMsg(e) { return e.kind === 'reseau' ? 'Pas de réseau.' : e.kind === 'auth' ? 'Session expirée : reconnecte-toi.' : 'Erreur : ' + e.message; }
  function leave(msg) { goHome(); if (msg) { olError = msg; renderSetup(); } }

  function onStatus(st) {
    if (!ONL) return;
    ONL.status = st;
    $('#offbar').hidden = st !== 'hors-ligne';
    if (st === 'supprimee') { leave('Cette partie a été supprimée.'); return; }
    if (st === 'auth') { leave('Session expirée : reconnecte-toi.'); return; }
    if (st === 'ok') { if (ONL.dirty && !ONL.pushing) flush(); if (ONL.ops.length && !ONL.busy) guestFlush(); }
  }

  /* --- Hôte : publier --- */
  function etatOf() {
    const o = ONL;
    return { online: o.online, cfg: o.cfg, live: game && game.players ? Object.assign(liveOf(game), o.results ? { results: o.results.list, winner: o.results.winner } : {}) : null, ask: o.ask, reply: null, cp: o.cp };
  }
  function publish() {
    if (!ONL || ONL.me !== 0) return;
    ONL.dirty = true;
    flush();
  }
  function flush() {
    const o = ONL;
    if (!o || o.me !== 0 || o.pushing || !o.dirty) return;
    o.pushing = true; o.dirty = false;
    o.st = etatOf();
    EL.ecrire(o.id, o.version, o.st, titre()).then(nv => {
      if (ONL !== o) return;
      o.pushing = false;
      if (nv) { o.version = nv; if (o.status === 'hors-ligne') onStatus('ok'); if (o.dirty) flush(); return; }
      return EL.lire(o.id).then(row => {       // l'invité a écrit avant nous : on reprend sa réponse puis on renvoie
        if (ONL !== o || !row) return;
        o.version = row.version;
        absorb(row.etat);
        o.dirty = true; flush();
      });
    }).catch(e => {
      if (ONL !== o) return;
      o.pushing = false; o.dirty = true;
      onStatus(e && e.kind === 'reseau' ? 'hors-ligne' : 'erreur');
      if (e && e.kind === 'auth') return;
      clearTimeout(o.retry);
      o.retry = setTimeout(() => { if (ONL === o) flush(); }, 2000);
    });
  }
  function absorb(r) {      // hôte : ce que l'invité a écrit (son arrivée, sa réponse)
    const o = ONL;
    if (!o.online.joined && r.online && r.online.joined) { o.online = r.online; onlineShow(); }
    if (r.reply && o.remote && r.reply.id === o.remote.id) o.remote.fn(r.reply.v);
  }

  /* --- Invité : envoyer ses réponses --- */
  function applyOps(s, ops) {
    ops.forEach(op => {
      if (op.k === 'join') {
        if (!s.online.joined) { s.online.names[1] = op.name; s.online.uids[1] = op.uid; s.online.joined = true; }
      } else if (op.k === 'reply') {
        if (s.ask && s.ask.id === op.id && !s.reply) s.reply = { id: op.id, v: op.v };
      }
    });
  }
  function guestOp(op) {
    ONL.ops.push(op);
    applyOps(ONL.st, [op]);
    if (op.k === 'reply') ONL.replied = op.id;
    onlineRender();
    guestFlush();
  }
  function guestFlush() {
    const o = ONL;
    if (!o || o.busy || !o.ops.length) return;
    o.busy = true;
    EL.lire(o.id).then(row => {
      if (ONL !== o) return;
      if (!row) throw { kind: 'gone' };
      const s = row.etat, ops = o.ops.slice();
      applyOps(s, ops);
      return EL.ecrire(o.id, row.version, s, row.titre).then(nv => {
        if (ONL !== o) return;
        o.busy = false;
        if (!nv) { guestFlush(); return; }
        o.ops = o.ops.filter(x => ops.indexOf(x) < 0);
        o.version = nv; o.st = s; o.online = s.online;
        if (o.status === 'hors-ligne') onStatus('ok');
        if (s.online.uids.indexOf(EL.uid()) < 0) { leave('Cette partie a déjà ses deux joueurs.'); return; }
        onlineShow();
        if (o.ops.length) guestFlush();
      });
    }).catch(e => {
      if (ONL !== o) return;
      o.busy = false;
      if (e && e.kind === 'gone') { leave('Cette partie a été supprimée.'); return; }
      onStatus(e && e.kind === 'reseau' ? 'hors-ligne' : 'erreur');
      if (e && e.kind === 'auth') return;
      clearTimeout(o.retry);
      o.retry = setTimeout(() => { if (ONL === o) guestFlush(); }, 2000);
    });
  }

  function onRemote() {
    const o = ONL;
    if (!o || o.pushing || o.dirty || o.busy || o.ops.length) return;
    return EL.lire(o.id).then(row => {
      if (ONL !== o || !row || row.version <= o.version || o.pushing || o.dirty || o.busy || o.ops.length) return;
      o.version = row.version;
      if (o.me === 0) absorb(row.etat);
      else { o.st = row.etat; o.online = row.etat.online; onlineShow(); }
    });
  }

  /* --- Création / adhésion / reprise --- */
  function onlineCreate() {
    const nm = (setup.names[0] || '').trim() || 'Joueur 1';
    const st = { online: { uids: [EL.uid(), null], names: [nm, null], joined: false }, cfg: { bots: setup.bots, target: setup.target }, live: null, ask: null, reply: null, cp: null };
    EL.creer('flip7', st, nm + ' · en attente').then(r => {
      onlineStart(r.id, 0, r.version, st);
      showBoard(2 + setup.bots);
      onlineShow();
    }).catch(e => { olError = netMsg(e); renderSetup(); });
  }
  function onlineJoin(code) {
    code = (code || '').trim().toUpperCase();
    if (code.length !== 4) { olError = 'Le code a 4 lettres.'; renderSetup(); return; }
    EL.lire(code).then(row => {
      if (!row || row.jeu !== 'flip7') { olError = 'Code inconnu.'; renderSetup(); return; }
      const st = row.etat, k = st.online.uids.indexOf(EL.uid()), mapped = getMap()[code];
      const me = mapped != null ? mapped : (k >= 0 ? k : null);
      if (me != null && (st.online.joined || me === 0)) { enter(row, me); return; }
      if (st.online.joined) { olError = 'Cette partie a déjà ses deux joueurs.'; renderSetup(); return; }
      let nm = (setup.names[0] || '').trim() || 'Joueur 2';
      if (nm === st.online.names[0]) nm += ' (2)';
      onlineStart(code, 1, row.version, st);
      showBoard(2 + st.cfg.bots);
      guestOp({ k: 'join', name: nm, uid: EL.uid() });
    }).catch(e => { olError = netMsg(e); renderSetup(); });
  }
  function onlineResume(id) {
    EL.lire(id).then(row => {
      if (!row) { olError = 'Partie introuvable.'; renderSetup(); return; }
      const k = row.etat.online.uids.indexOf(EL.uid()), mapped = getMap()[id];
      enter(row, mapped != null ? mapped : (k >= 0 ? k : 0));
    }).catch(e => { olError = netMsg(e); renderSetup(); });
  }
  function enter(row, me) {
    onlineStart(row.id, me, row.version, row.etat);
    showBoard(2 + row.etat.cfg.bots);
    onlineShow();
  }

  /* --- Affichage --- */
  function showWait() {
    const m = $('#modal');
    m.innerHTML = `<div class="panel" style="text-align:center">
      <h2>Partie <span id="wait-code">${esc(ONL.id)}</span></h2>
      <p>Demande à l’autre joueur de choisir « En ligne », puis « Rejoindre », et de taper ce code.</p>
      <p class="small-txt">En attente de l’autre joueur…</p>
      <div class="confirm"><button id="wait-cancel" class="danger">Annuler la partie</button><button id="wait-home">Revenir au menu</button></div></div>`;
    m.hidden = false;
    m.onclick = e => {
      if (e.target.closest('#wait-home')) { m.hidden = true; goHome(); }
      else if (e.target.closest('#wait-cancel')) {
        const id = ONL && ONL.id; m.hidden = true; goHome();
        if (id && confirm('Supprimer la partie ' + id + ' ?')) EL.supprimer(id).catch(() => {});
      }
    };
  }

  function onlineShow() {
    const o = ONL;
    if (!o) return;
    if (!o.online.joined) {
      if ($('#modal').hidden || !$('#wait-code')) showWait();
      return;
    }
    if ($('#wait-code')) $('#modal').hidden = true;
    if (o.me === 0) {
      if (!o.hostRunning) { o.hostRunning = true; hostLoop(o); }
      else render();
    } else onlineRender();
  }

  /* Invité : construit la vue à partir de l'état reçu */
  function onlineRender() {
    const o = ONL;
    if (!o) return;
    if (o.me === 0) { render(); return; }
    const st = o.st;
    o.ask = st.ask || null;
    if (!st.live) { game = null; $('#board').innerHTML = '<div class="center"><div class="msg">En attente du début de la partie…</div></div>'; return; }
    game = viewOf(st.live);
    const a = o.ask;
    if (a && a.pid === o.me && a.kind !== 'next' && o.replied !== a.id) {
      pending = { mode: a.kind === 'hs' ? 'hs' : 'target', pid: a.pid, canStay: a.canStay, kind: a.what, elig: a.elig,
        res: v => guestOp({ k: 'reply', id: a.id, v }) };
    } else pending = null;
    render();
    // fin de manche
    const ov = $('#overlay');
    if (a && a.kind === 'next' && o.replied !== a.id) {
      if (o.ovKey !== a.id) {
        o.ovKey = a.id;
        const results = st.live.results.map(r => ({ p: game.players[r.pid], round: r.round, total: r.total, busted: r.busted, flip7: r.flip7 }));
        const winner = st.live.winner != null ? game.players[st.live.winner] : null;
        showRoundEnd(game, results, winner, () => guestOp({ k: 'reply', id: a.id, v: 'next' }));
      }
    } else if (o.ovKey) { o.ovKey = null; ov.hidden = true; ov.onclick = null; }
  }

  /* --- Hôte : le moteur tourne ici --- */
  function playersCfg(o) {
    const ps = [{ name: o.online.names[0], human: true }, { name: o.online.names[1], human: true }];
    for (let i = 0; i < o.cfg.bots; i++) ps.push({ name: 'Ordi ' + (i + 1), human: false });
    return ps;
  }

  function hostUi(o, getG) {
    const stale = g => ONL !== o || game !== g;
    return {
      async notify(g, ev) {
        if (stale(g)) return;
        render(); publish();
        const d = delayOf(ev.type);
        if (d) await sleep(d);
      },
      checkpoint(g, cp) {
        if (stale(g)) return;
        o.cp = Object.assign({}, cp, { game: g.snapshot() });
      },
      chooseHitStay(g, p, canStay) {
        const id = uid();
        o.ask = { id, kind: 'hs', pid: p.id, canStay };
        if (p.id === o.me) {
          return new Promise(res => {
            pending = { mode: 'hs', pid: p.id, canStay, res: v => { o.ask = null; publish(); res(v); } };
            render(); publish();
          });
        }
        return new Promise(res => {
          o.remote = { id, fn: v => { if (v === 'hit' || (v === 'stay' && canStay)) { o.remote = null; o.ask = null; render(); publish(); res(v); } } };
          render(); publish();
        });
      },
      chooseTarget(g, p, kind, elig) {
        const id = uid();
        o.ask = { id, kind: 'target', what: kind, pid: p.id, elig };
        if (p.id === o.me) {
          return new Promise(res => {
            pending = { mode: 'target', pid: p.id, kind, elig, res: v => { o.ask = null; publish(); res(v); } };
            render(); publish();
          });
        }
        return new Promise(res => {
          o.remote = { id, fn: v => { if (elig.includes(v)) { o.remote = null; o.ask = null; render(); publish(); res(v); } } };
          render(); publish();
        });
      },
      roundEnd(g, results, winner) {
        return new Promise(res => {
          const id = uid();
          o.ask = { id, kind: 'next', pid: -1 };
          o.results = { list: results.map(r => ({ pid: r.p.id, round: r.round, total: r.total, busted: r.busted, flip7: r.flip7 })), winner: winner ? winner.id : null };
          const done = () => {
            if (roundResolve !== done) return;
            roundResolve = null; o.remote = null; o.ask = null; o.results = null;
            $('#overlay').hidden = true;
            publish(); res();
          };
          roundResolve = done;
          o.remote = { id, fn: () => done() };
          showRoundEnd(g, results, winner, done);
          publish();
        });
      }
    };
  }

  async function hostLoop(o) {
    let cp = o.cp && o.cp.game ? o.cp : null;
    for (;;) {
      const ui = hostUi(o);
      const g = cp ? Game.fromSnapshot(cp.game, ui) : new Game({ players: playersCfg(o), target: o.cfg.target }, ui);
      game = g; pending = null;
      render(); publish();
      const w = await g.run(cp || undefined);
      cp = null;
      if (ONL !== o || game !== g || !w) return;
      o.cp = null;
    }
  }

  /* ---------- Démarrage ---------- */
  renderSetup();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  window.addEventListener('online', () => { if (ONL && ONL.watch) ONL.watch.poke(); });
  window.addEventListener('offline', () => { if (ONL) onStatus('hors-ligne'); });
})();
