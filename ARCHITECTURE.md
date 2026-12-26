# Architecture — Flip 7

PWA statique (GitHub Pages), sans build ni dépendance. Un seul moteur de règles, deux façons de le piloter.

```
index.html ─ en-ligne.js (Supabase, fetch seul) ─ engine.js (règles, sans DOM) ─ app.js (interface)
sw.js (cache hors ligne, same-origin uniquement)
```

## Moteur (`engine.js`)
- `Game` : boucle asynchrone `run()` → manches → tours. Chaque événement passe par `ui.notify`; chaque choix humain attend une promesse (`ui.chooseHitStay`, `ui.chooseTarget`, `ui.roundEnd`).
- **Points de reprise** (`ui.checkpoint`) : `deal` (début de manche), `turn` (avant chaque décision, état propre), `end` (manche comptée, avant « manche suivante »). `Game.snapshot()` + `Game.fromSnapshot()` + `run(pointDeReprise)` permettent de repartir de là (utilisé par l'hôte après rechargement).
- Ordis : `Bots` (probabilité de doublon, objectif atteint, etc.).

## Solo
`soloUi` : l'interface répond directement aux promesses du moteur. Tout est local.

## En ligne
- Table `parties` (Supabase, projet « plan-du-jour »), une ligne par partie : `id` (code 4 lettres), `jeu='flip7'`, `titre`, `etat` (jsonb), `version`, `maj`. Écriture optimiste (`PATCH … ?version=eq.N`).
- **L'hôte (siège 0) fait tourner le moteur** et publie l'état entier ; il joue les ordis. **L'invité (siège 1)** affiche `etat.live` et n'écrit que `etat.reply = {id, v}` en réponse à `etat.ask`.
- `etat` = `{ online:{uids,names,joined}, cfg:{bots,target}, live:{players,deckN,round,target,current,ev,results?,winner?}, ask:{id,kind,pid,…}|null, reply, cp }`.
  - `ask.kind` : `hs` (piocher/rester), `target` (+ `what` = freeze/flip3/second, `elig`), `next` (fin de manche).
  - `cp` : dernier point de reprise + instantané du moteur ; sert à l'hôte pour reprendre après fermeture.
- Conflit d'écriture : l'hôte relit, **absorbe** la réponse de l'invité puis republie ; l'invité relit et réapplique sa réponse seulement si `ask.id` est toujours le même.
- Mains cachées : confiance (l'état complet est dans la ligne ; l'écran n'affiche que ce qu'on voit à table).
- Limite connue : si l'appareil de l'hôte est fermé/hors ligne, la partie est figée pour l'invité jusqu'à ce que l'hôte la reprenne.
- Bandeau `#offbar` : réseau coupé (événement `offline` ou échec de la surveillance).

## Service worker
Plateau : une ligne par joueur (`.zone` en colonne dans `.row.bottom`).

Réseau d'abord (`cache: 'no-cache'`), cache en secours hors ligne. Ne traite que les requêtes de la même origine : les appels Supabase ne passent jamais par le cache (sinon une coupure réseau était masquée par `index.html`).

## Tests
`tests/engine.test.js` (Node) et `tests/e2e/en_ligne.py` (Playwright, deux contextes, faux Supabase en mémoire).

## Identité visuelle (5, 2026-11-29)

Palette « Néon » (mode sombre uniquement, iPhone et iPad Pro toujours en sombre).

| Rôle | Valeur |
|---|---|
| Fond | #12081F |
| Surfaces | #231238 / #2E1A4A |
| Bordures | #3A2260 |
| Texte | #F5EEFF |
| Texte secondaire | #B9A6D6 |
| Accent | #FF3EA5 |

Emplacement : `style.css` (variables `--bg`, `--panel`, `--accent`…).
Polices : Avenir Next, titres Futura (système iOS, rien n'est chargé depuis le réseau).

## Mode Vengeance (`vengeance/`)

Page séparée, ouverte depuis le menu et liée par un retour. Ses règles diffèrent trop pour partager `engine.js`. Elle utilise le noyau commun aux jeux du 23/12/2026 (`noyau.js`, `noyau.css`, `outils.js`, `en-ligne.js`, identiques à ceux de PlisPiquants et des suivants), avec :

- `jeu.js` : moteur pur (`newRound`, `attend`, `act`, `bot`, `winners`), état JSON ;
- `vue.js` : affichage et règles ;
- table `parties` : `jeu = 'flip7vengeance'`, les parties ne se mélangent pas avec celles de Flip 7 ;
- service worker : celui de la racine (`window.SW_URL = '../sw.js'`), qui met aussi ces fichiers en cache. `APP_VERSION` de `vengeance/index.html` suit celle de `app.js`.

## Cache partagé entre applications

Toutes les applications du compte partagent la même origine GitHub Pages. `sw.js` ne doit donc effacer que ses propres anciens caches (préfixe `flip7-v`), jamais ceux des autres.

## Tactile

Pas de zoom au double appui : style et garde dans le `<head>` de chaque page.
