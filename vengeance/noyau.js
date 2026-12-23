/* Noyau commun aux jeux : accueil, sauvegarde, ordinateurs, en ligne, plateau.
   Copie identique dans chaque jeu. Attend window.Jeu (moteur pur, jeu.js) et window.Vue (affichage, vue.js). Expose window.Noyau. */
(function () {
  'use strict';
  var J = window.Jeu, V = window.Vue, EL = window.EnLigne;
  var VERSION = window.APP_VERSION || '?';
  var KEY = J.id + '_partie_v1', PKEY = J.id + '_prefs_v1', OKEY = J.id + '_online_v1';
  var DELAI = window.BOT_DELAY != null ? window.BOT_DELAY : null;
  var NOMS = ['Luna', 'Orion', 'Nova', 'Zéphyr', 'Iris', 'Atlas', 'Mila'];
  var NIV = { 1: 'Débutant', 2: 'Normal', 3: 'Fort' };
  var P = { mode: 'solo', bots: { solo: null, online: null }, level: 2, n1: '', opt: {}, masque: false };
  var G = null, ONL = null, PL = null, S = {}, Scle = '', botTimer = null, screen = 'home', cache = {}, chrono = null;

  function $(id) { return document.getElementById(id); }
  function load(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* stockage indisponible */ } }
  function drop(k) { try { localStorage.removeItem(k); } catch (e) { /* rien */ } }
  var esc = window.Noyau.esc;
  window.Noyau.etat = function () { return G; };

  /* ---------- Accueil ---------- */
  (function () {
    var p = load(PKEY), k;
    if (p) for (k in P) if (p[k] != null) P[k] = p[k];
    if (!P.bots || typeof P.bots !== 'object') P.bots = { solo: null, online: null };
  })();
  function choixBots() { return J.bots(P.mode); }
  function nbBots() { var c = choixBots(), b = P.bots[P.mode]; return c.indexOf(b) >= 0 ? b : c[Math.min(c.length - 1, J.botsDefaut ? Math.max(0, c.indexOf(J.botsDefaut(P.mode))) : 0)]; }
  function opts() { var o = {}; (J.options || []).forEach(function (d) { var v = P.opt[d.k]; o[d.k] = d.choix.some(function (c) { return c[0] === v; }) ? v : d.def; }); return o; }
  function seg(items, cur, attr) { return items.map(function (c) { return '<button data-' + attr + '="' + esc(c[0]) + '"' + (c[0] === cur ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"') + '>' + esc(c[1]) + '</button>'; }).join(''); }
  function renderHome() {
    var b = nbBots(), c = choixBots(), o = opts();
    $('segMode').innerHTML = [['solo', 'Contre l\'ordinateur', J.texteSolo], ['online', 'En ligne, chacun son appareil', J.texteOnline]].map(function (m) {
      return '<button data-m="' + m[0] + '" class="' + (m[0] === P.mode ? 'on' : '') + '" aria-pressed="' + (m[0] === P.mode) + '"><b>' + m[1] + '</b><small>' + m[2] + '</small></button>'; }).join('');
    $('segBots').innerHTML = seg(c.map(function (x) { return [x, J.nomBots ? J.nomBots(x, P.mode) : x]; }), b, 'b');
    $('panBots').hidden = c.length < 2; $('botsTitle').textContent = J.titreBots || 'Joueurs ordinateur';
    $('segLevel').innerHTML = seg([[1, NIV[1]], [2, NIV[2]], [3, NIV[3]]], P.level, 'l');
    $('panLevel').hidden = b === 0;
    $('options').innerHTML = (J.options || []).map(function (d) { return '<div class="panel"><h3>' + esc(d.titre) + '</h3><div class="seg" data-o="' + d.k + '">' + seg(d.choix, o[d.k], 'v') + '</div>' + (d.aide ? '<p class="olhint">' + d.aide + '</p>' : '') + '</div>'; }).join('');
    $('onlinePanel').hidden = P.mode !== 'online';
    $('btnNew').textContent = P.mode === 'online' ? 'Créer une partie en ligne' : 'Nouvelle partie';
    $('ver').textContent = 'Version ' + VERSION;
    if ($('n1') !== document.activeElement) $('n1').value = P.n1;
    $('btnResume').hidden = !(G && G.R && !G.over && !ONL && !PL);
    if (P.mode === 'online') olRender(); else $('btnNew').disabled = false;
    save(PKEY, P);
  }
  function show(name) {
    screen = name;
    $('home').hidden = name !== 'home'; $('game').hidden = name === 'home';
    document.body.classList.toggle('plateau', name === 'plateau');
  }
  function locale() { var s = load(KEY); G = s && s.R && s.v === J.format && !s.over ? s : null; }
  function goHome() {
    clearTimeout(botTimer); finChrono(); $('fin').hidden = true;
    if (PL) plStop();
    if (ONL) onlineStop();
    locale(); show('home'); renderHome();
  }

  /* ---------- Partie ---------- */
  function sieges(nom, online) {
    var s = [{ name: nom, bot: 0 }], i;
    if (online) s.push({ name: '…', bot: 0, wait: 1 });
    for (i = 0; i < nbBots(); i++) s.push({ name: NOMS[i], bot: P.level });
    return s;
  }
  function neuve(seats, mode) {
    return { v: J.format, mode: mode, seats: seats, n: seats.length, opt: opts(), totals: seats.map(function () { return 0; }), rounds: [], R: null, mem: {}, roundNo: 0, over: false, note: '' };
  }
  function prenom(d) { return (P.n1 || '').trim() || d; }
  function manche() { G.roundNo++; G.note = ''; J.newRound(G); }
  function ME() { return PL ? -1 : ONL ? ONL.me : 0; }
  function attend() { return G && G.R && G.R.phase !== 'over' ? J.attend(G) : []; }
  /* Un coup = une action rejouable sur un état plus récent (utile quand deux appareils écrivent presque en même temps). */
  function applyAction(a) {
    if (a.t === 'join') {
      if (!G.online || G.online.joined) return false;
      G.seats[1].name = a.name || 'Joueur 2'; if (G.seats[1].name === G.seats[0].name) G.seats[1].name += ' 2';
      G.seats[1].wait = 0; G.online.uids[1] = a.uid || null; G.online.joined = true; manche(); return true;
    }
    if (!G || !G.R) return false;
    if (a.t === 'next') { if (G.R.phase !== 'over' || G.over || a.round !== G.roundNo) return false; manche(); return true; }
    if (a.t === 'again') {
      if (!G.over || a.round !== G.roundNo) return false;
      G.totals = G.seats.map(function () { return 0; }); G.rounds = []; G.mem = {}; G.over = false; G.roundNo = 0; manche(); return true;
    }
    if (a.t === 'j') return attend().indexOf(a.p) >= 0 && J.act(G, a.p, a.a);
    if (a.t === 'bot') return attend().indexOf(a.p) >= 0 && G.seats[a.p].bot > 0 && J.act(G, a.p, J.bot(G, a.p));
    return false;
  }
  function jouer(a) {
    if (!applyAction(a)) return false;
    if (a.t === 'j') S = {};
    if (ONL) ONL.pending.push(a);
    step();
    if (ONL) flush();
    return true;
  }
  function step() {
    if (!G || !G.R) return;
    clearTimeout(botTimer);
    if (!ONL && !PL) save(KEY, G);
    render();
    if (PL || G.R.phase === 'over' || (ONL && ONL.me !== 0)) return;      // en ligne, seul l'appareil créateur joue les ordinateurs
    var b = attend().filter(function (p) { return G.seats[p].bot; })[0];
    if (b != null) botTimer = setTimeout(function () { if (attend().indexOf(b) >= 0) jouer({ t: 'bot', p: b }); }, DELAI != null ? DELAI : (J.delai ? J.delai(G) : 900));
  }

  /* ---------- Dessin ---------- */
  function zone(id, h) { h = h || ''; if (cache[id] !== h) { cache[id] = h; $(id).innerHTML = h; $(id).hidden = !h; } }
  function contexte() {
    var me = ME(), at = attend();
    return { G: G, R: G.R, me: me, plateau: !!PL, S: S, attend: at, actif: at.indexOf(me) >= 0, masque: !!(ONL && P.masque && V.masquable),
      nom: function (p) { return !G.seats[p] ? '' : p === me ? 'Toi' : esc(G.seats[p].name); }, nomBrut: function (p) { return esc(G.seats[p].name); } };
  }
  function render() {
    if (!G || !G.R) return;
    var cle = G.roundNo + ':' + G.R.phase + ':' + G.R.turn;
    if (cle !== Scle) { Scle = cle; S = {}; }
    var c = contexte(), v = V.rend(c), ot = $('scene').scrollTop;
    $('titre').textContent = v.titre || (G.R.phase === 'over' || J.uneManche ? J.nom : 'Manche ' + G.roundNo);
    $('sous').textContent = (PL ? 'Plateau · ' + PL.id + ' · ' : ONL ? 'En ligne · ' + ONL.id + ' · ' : '') + (v.sous || '');
    zone('opps', v.opps); zone('table', c.masque && G.R.phase !== 'over' ? '' : v.table);
    $('msg').className = 'msg' + (c.actif ? ' alert' : '');
    zone('msg', '<span>' + (v.msg || '') + '</span>' + (G.note ? '<small>' + G.note + '</small>' : ''));
    zone('mine', PL ? '' : v.mine); zone('actions', PL ? '' : v.actions);
    $('scene').scrollTop = ot;
    majChrono(PL ? null : V.chrono && V.chrono(c));
    if (G.R.phase === 'over') { $('finCorps').innerHTML = finHTML(v); $('fin').hidden = false; } else $('fin').hidden = true;
  }
  function majChrono(d) {
    if (!d) { finChrono(); return; }
    if (chrono && chrono.cle === d.cle) return;
    finChrono();
    chrono = { cle: d.cle, fin: Date.now() + d.s * 1000, s: d.s, a: d.a, id: setInterval(tic, 100) };
    $('chrono').hidden = false; tic();
  }
  function tic() {
    if (!chrono) return;
    var r = Math.max(0, chrono.fin - Date.now()), a = chrono.a;
    $('chronoBarre').style.width = (100 * r / (chrono.s * 1000)) + '%';
    $('chronoTxt').textContent = Math.ceil(r / 1000) + ' s';
    if (r <= 0) { finChrono(); if (a) jouer({ t: 'j', p: ME(), a: a }); }
  }
  function finChrono() { if (chrono) clearInterval(chrono.id); chrono = null; $('chrono').hidden = true; }
  function scores() {
    var h = '<div class="defil"><table class="sc"><tr><th></th>' + G.seats.map(function (s) { return '<th>' + esc(s.name) + '</th>'; }).join('') + '</tr>', w = G.over ? J.winners(G) : [];
    G.rounds.forEach(function (r, i) { h += '<tr><td>M' + (i + 1) + '</td>' + r.map(function (x) { return '<td>' + x + '</td>'; }).join('') + '</tr>'; });
    return h + '<tr class="tot"><td>Total</td>' + G.totals.map(function (t, p) { return '<td' + (w.indexOf(p) >= 0 ? ' class="win"' : '') + '>' + t + '</td>'; }).join('') + '</tr></table></div>';
  }
  function finHTML(v) {
    var h = '<h2>' + (G.over ? 'Partie terminée' : 'Manche terminée') + '</h2>', me = ME();
    if (G.over) {
      var w = J.winners(G), n = w.map(function (p) { return p === me ? 'toi' : esc(G.seats[p].name); });
      h += '<p class="vainqueur">' + (w.indexOf(me) >= 0 && w.length === 1 ? '🏆 Tu gagnes !' : '🏆 ' + n.join(' et ') + (w.length > 1 ? ' gagnent' : ' gagne')) + '</p>';
    }
    h += (v.bilan || '') + scores();
    if (PL) return h;
    return h + (G.over ? '<button class="btn sun" data-n="again">Rejouer</button><button class="btn ghost" data-n="home">Accueil</button>' : '<button class="btn sun" data-n="next">Manche suivante</button>') + '<button class="linkbtn" data-n="voir">Voir la table</button>';
  }

  /* ---------- Événements ---------- */
  document.addEventListener('click', function (ev) {
    var t = ev.target, e;
    if (!t.closest) return;
    if ((e = t.closest('[data-close]'))) { e.closest('dialog').close(); return; }
    if ((e = t.closest('[data-n]'))) {
      var n = e.getAttribute('data-n');
      if (n === 'next' || n === 'again') jouer({ t: n, round: G.roundNo });
      else if (n === 'voir') $('fin').hidden = true;
      else { if (!ONL && !PL) drop(KEY); goHome(); }
      return;
    }
    if (screen !== 'game' || !G || !G.R) return;
    if ((e = t.closest('[data-a]'))) { if (!e.disabled) jouer({ t: 'j', p: ME(), a: JSON.parse(e.getAttribute('data-a')) }); return; }
    if ((e = t.closest('[data-s]'))) { V.sel(S, e.getAttribute('data-s'), contexte()); render(); return; }
    if (t.closest('#msg') && G.R.phase === 'over') $('fin').hidden = false;
  });
  document.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var f = ev.target.closest('[data-f]'); if (!f || !G) return;
    var a = V.form(S, f.getAttribute('data-f'), f.querySelector('input').value, contexte());
    if (a) jouer({ t: 'j', p: ME(), a: a }); else render();
  });
  $('segMode').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) { P.mode = b.getAttribute('data-m'); renderHome(); } });
  $('segBots').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) { P.bots[P.mode] = +b.getAttribute('data-b'); renderHome(); } });
  $('segLevel').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) { P.level = +b.getAttribute('data-l'); renderHome(); } });
  $('options').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    var k = b.closest('[data-o]').getAttribute('data-o'), v = b.getAttribute('data-v');
    J.options.forEach(function (d) { if (d.k === k) d.choix.forEach(function (c) { if (String(c[0]) === v) P.opt[k] = c[0]; }); });
    renderHome();
  });
  $('n1').addEventListener('input', function () { P.n1 = this.value; save(PKEY, P); });
  $('btnNew').addEventListener('click', function () {
    if (P.mode === 'online') { onlineCreate(); return; }
    G = neuve(sieges(prenom('Joueur 1'), false), 'solo'); manche(); show('game'); step();
  });
  $('btnResume').addEventListener('click', function () { show('game'); step(); });
  $('regles').innerHTML = V.regles; $('hero').innerHTML = V.hero();
  $('btnRules').addEventListener('click', function () { $('dlgRules').showModal(); });
  $('btnScores').addEventListener('click', function () { if (G) { $('scoresBody').innerHTML = scores(); $('dlgScores').showModal(); } });
  $('btnMenu').addEventListener('click', function () {
    $('btnMasque').hidden = !(ONL && V.masquable); $('btnMasque').textContent = P.masque ? 'Réafficher la table ici' : 'Plateau branché : cacher la table ici';
    $('dlgMenu').showModal(); });
  $('btnMasque').addEventListener('click', function () { P.masque = !P.masque; save(PKEY, P); $('dlgMenu').close(); render(); });
  $('btnMenuRules').addEventListener('click', function () { $('dlgMenu').close(); $('dlgRules').showModal(); });
  $('btnQuit').addEventListener('click', function () { $('dlgMenu').close(); goHome(); });

  /* ---------- En ligne ---------- */
  var OFF_TXT = $('offbar').textContent;
  function olMsg(t) { $('olErr').hidden = !t; $('olErr').textContent = t || ''; }
  function olError(e) {
    if (e && e.kind === 'auth') { olMsg('Session expirée : reconnecte-toi.'); olRender(); }
    else if (e && e.kind === 'reseau') olMsg('Pas de réseau : impossible de joindre le service pour l\'instant.');
    else olMsg('Erreur : ' + (e && e.message ? e.message : 'inconnue'));
  }
  function olRender() {
    var inn = EL.connecte();
    $('olLogin').hidden = inn; $('olIn').hidden = !inn; $('btnNew').disabled = !inn;
    if (inn) { $('olWho').textContent = EL.email(); olList(); }
  }
  function olList() {
    EL.liste(J.id).then(function (a) {
      $('olList').innerHTML = a.map(function (r) {
        return '<div class="olitem"><div class="t"><b>' + esc(r.id) + '</b><small>' + esc(r.titre || '') + '</small></div><button data-ol="resume" data-id="' + esc(r.id) + '">Reprendre</button><button data-ol="del" data-id="' + esc(r.id) + '" aria-label="Supprimer la partie ' + esc(r.id) + '">✕</button></div>';
      }).join('') || '<p class="olwho" style="margin:0">Aucune pour l\'instant.</p>';
    }).catch(olError);
  }
  function setMap(id, me) { var m = load(OKEY) || {}; m[id] = me; save(OKEY, m); }
  function titre() { return G.seats.filter(function (s) { return !s.bot && !s.wait; }).map(function (s) { return s.name; }).join(' et ') + ' · ' + (G.R ? 'manche ' + G.roundNo : 'en attente') + (G.over ? ' (terminée)' : ''); }
  function onlineStart(id, me, version) {
    onlineStop(); clearTimeout(botTimer);
    ONL = { id: id, me: me, version: version, pending: [], pushing: false, status: 'ok', watch: null, retry: null };
    setMap(id, me);
    ONL.watch = EL.surveiller(id, function () { return ONL ? ONL.version : 0; }, onRemote, onStatus);
  }
  function onlineStop() {
    if (ONL) { if (ONL.watch) ONL.watch.stop(); clearTimeout(ONL.retry); }
    ONL = null; $('offbar').hidden = true; $('wait').hidden = true;
  }
  function onStatus(st) {
    if (!ONL) return;
    ONL.status = st; $('offbar').hidden = st !== 'hors-ligne';
    if (st === 'supprimee') { goHome(); olMsg('Cette partie a été supprimée.'); return; }
    if (st === 'auth') { goHome(); olError({ kind: 'auth' }); return; }
    if (st === 'ok' && ONL.pending.length && !ONL.pushing) flush();
  }
  function onlineShow() {
    if (!G.R) { $('waitCode').textContent = ONL.id; $('wait').hidden = false; return; }
    $('wait').hidden = true; if (screen !== 'game') show('game'); step();
  }
  function onRemote() {
    var o = ONL; if (!o || o.pushing || o.pending.length) return;
    return EL.lire(o.id).then(function (row) {
      if (ONL !== o || !row || row.version <= o.version || o.pending.length || o.pushing) return;
      G = row.etat; o.version = row.version; onlineShow();
    });
  }
  function flush() {
    var o = ONL; if (!o || o.pushing || !o.pending.length) return;
    o.pushing = true;
    var n = o.pending.length, retry = false;
    EL.ecrire(o.id, o.version, G, titre()).then(function (nv) {
      if (ONL !== o) return;
      if (nv) { o.version = nv; o.pending = o.pending.slice(n); if (o.status === 'hors-ligne') onStatus('ok'); return; }
      return EL.lire(o.id).then(function (row) {      // conflit : on reprend l'état distant et on rejoue nos coups dessus
        if (ONL !== o) return;
        if (!row) { o.pending = []; return; }
        var mine = o.pending, refus = false;
        o.pending = []; G = row.etat; o.version = row.version;
        mine.forEach(function (a) { if (applyAction(a)) o.pending.push(a); else if (a.t === 'join') refus = true; });
        if (refus) { goHome(); olMsg('Cette partie a déjà ses deux joueurs.'); return; }
        onlineShow();
      });
    }).catch(function (e) {
      if (ONL !== o) return;
      retry = true;
      if (e.kind === 'auth') { onStatus('auth'); return; }
      onStatus(e.kind === 'reseau' ? 'hors-ligne' : 'erreur');
      clearTimeout(o.retry);
      o.retry = setTimeout(function () { if (ONL === o) { o.pushing = false; flush(); } }, 2000);
    }).then(function () { if (ONL !== o || retry) return; o.pushing = false; if (o.pending.length) flush(); });
  }
  function onlineCreate() {
    if (!EL.connecte()) { olMsg('Connecte-toi d\'abord.'); return; }
    olMsg('');
    var g = neuve(sieges(prenom('Joueur 1'), true), 'online');
    g.online = { uids: [EL.uid(), null], joined: false };
    EL.creer(J.id, g, g.seats[0].name + ' · en attente').then(function (r) { G = g; onlineStart(r.id, 0, r.version); show('game'); onlineShow(); }).catch(olError);
  }
  function seatFor(id, g) { var me = (load(OKEY) || {})[id]; if (me == null && g.online) { var k = g.online.uids.indexOf(EL.uid()); if (k >= 0) me = k; } return me; }
  function reprendre(row, me) { G = row.etat; onlineStart(row.id, me, row.version); show('game'); onlineShow(); }
  function code(c) { c = (c || '').trim().toUpperCase(); if (c.length !== 4) { olMsg('Le code a 4 lettres.'); return null; } olMsg(''); return c; }
  function valide(row) { if (!row || row.jeu !== J.id) { olMsg('Code inconnu.'); return false; } if (row.etat.v !== J.format) { olMsg('Partie créée avec une autre version du jeu : mets les deux appareils à jour.'); return false; } return true; }
  function onlineJoin(c) {
    if (!(c = code(c))) return;
    EL.lire(c).then(function (row) {
      if (!valide(row)) return;
      var g = row.etat, me = seatFor(c, g);
      if (me != null && (g.online.joined || me === 0)) { reprendre(row, me); return; }
      if (g.online.joined) { olMsg('Cette partie a déjà ses deux joueurs.'); return; }
      G = g; onlineStart(c, 1, row.version); show('game'); jouer({ t: 'join', name: prenom('Joueur 2'), uid: EL.uid() });
    }).catch(olError);
  }
  window.addEventListener('offline', function () { if (ONL) onStatus('hors-ligne'); });
  window.addEventListener('online', function () { if (ONL && ONL.watch) ONL.watch.poke(); });
  $('formLogin').addEventListener('submit', function (ev) {
    ev.preventDefault(); olMsg('');
    EL.login($('olEmail').value.trim(), $('olPwd').value).then(function () { $('olPwd').value = ''; olRender(); }).catch(function (e) { olMsg(e.kind === 'bad' ? 'E-mail ou mot de passe refusé.' : e.kind === 'reseau' ? 'Pas de réseau.' : 'Erreur : ' + e.message); });
  });
  $('btnOlLogout').addEventListener('click', function () { EL.logout(); olMsg(''); olRender(); });
  $('btnOlJoin').addEventListener('click', function () { onlineJoin($('olCode').value); });
  $('olList').addEventListener('click', function (ev) {
    var b = ev.target.closest('button[data-ol]'); if (!b) return;
    var id = b.getAttribute('data-id');
    if (b.getAttribute('data-ol') === 'resume') EL.lire(id).then(function (row) { if (valide(row)) { var me = seatFor(id, row.etat); if (me == null) onlineJoin(id); else reprendre(row, me); } }).catch(olError);
    else if (confirm('Supprimer la partie ' + id + ' pour les deux joueurs ?')) EL.supprimer(id).then(olList).catch(olError);
  });
  $('btnWaitCancel').addEventListener('click', function () { var id = ONL && ONL.id; if (id && confirm('Supprimer la partie ' + id + ' ?')) { goHome(); EL.supprimer(id).then(olList).catch(olError); } });
  $('btnWaitHome').addEventListener('click', goHome);

  /* ---------- Plateau : affichage seul ---------- */
  function plStop() { if (PL && PL.watch) PL.watch.stop(); PL = null; $('offbar').hidden = true; $('offbar').textContent = OFF_TXT; }
  function plRemote() { var o = PL; if (o) return EL.lire(o.id).then(function (row) { if (PL !== o || !row || row.version <= o.version) return; G = row.etat; o.version = row.version; plShow(); }); }
  function plShow() { if (G.R) { render(); return; } cache = {}; ['opps', 'table', 'mine', 'actions'].forEach(function (z) { $(z).innerHTML = ''; }); $('titre').textContent = J.nom; $('sous').textContent = 'Plateau · ' + PL.id; $('msg').innerHTML = 'En attente des joueurs…'; $('msg').hidden = false; }
  function plStatus(st) {
    if (!PL) return;
    if (st === 'supprimee') { goHome(); olMsg('Cette partie a été supprimée.'); return; }
    if (st === 'auth') { goHome(); olError({ kind: 'auth' }); return; }
    $('offbar').textContent = 'Hors ligne : le plateau se remettra à jour au retour du réseau'; $('offbar').hidden = st !== 'hors-ligne';
  }
  $('btnOlPlateau').addEventListener('click', function () {
    var c = code($('olCode').value); if (!c) return;
    EL.lire(c).then(function (row) {
      if (!valide(row)) return;
      clearTimeout(botTimer); onlineStop(); plStop();
      G = row.etat; PL = { id: c, version: row.version, watch: null }; show('plateau'); plShow();
      PL.watch = EL.surveiller(c, function () { return PL ? PL.version : 0; }, plRemote, plStatus);
    }).catch(olError);
  });

  locale(); show('home'); renderHome();
  if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) { try { navigator.serviceWorker.register(window.SW_URL || 'sw.js'); } catch (e) { /* hors ligne non disponible */ } }
})();
