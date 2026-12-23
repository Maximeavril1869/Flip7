/* Petites aides d'affichage, chargées avant vue.js. Copie identique dans chaque jeu. */
(function () {
  'use strict';
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  window.Noyau = { esc: esc,
    act: function (a) { return ' data-a="' + esc(JSON.stringify(a)) + '"'; },      // élément qui joue un coup
    sel: function (s) { return ' data-s="' + esc(s) + '"'; } };                     // élément qui change la sélection locale
})();
