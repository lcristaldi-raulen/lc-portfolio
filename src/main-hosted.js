// Hosted entry (GitHub Pages / Tableau Public Web Page object): data comes from the bundled snapshot.
(function () {
  'use strict';
  function fatal(e) { var r = document.getElementById('root'); var p = document.createElement('p'); p.className = 'boot error';
    p.textContent = 'LC CV Portfolio failed to start: ' + ((e && e.message) || e); r.replaceChildren(p); }
  try {
    var s = window.APP_SNAPSHOT;
    var q = new URLSearchParams(location.search);
    App.start(s.tables, { source: s.source, asOf: s.asOf, thumbnails: q.get('thumbs') !== 'off' });
  } catch (e) { fatal(e); }
})();
