/*
 * Sources (#sources?status=used|reference|not-used). Every source Granary uses or considered, with its link,
 * publisher, what it states about its date, the licence, what Granary takes from it, and when it was checked.
 */
(function (root) {
  'use strict';
  const A = root.GranaryApp;
  const GROUPS = [
    ['used', 'Used', 'Real figures stored in Granary\'s snapshot.'],
    ['reference', 'Named but not stored', 'The real source for a measure, but its data is not republished here, for licence or access reasons. Granary shows labelled sample data instead.'],
    ['not-used', 'Considered and not used', ''],
  ];
  const fmtDate = (iso) => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

  function card(D, s) {
    const ext = /^https?:/.test(s.url);
    const used = D.indicators.indicators.filter((i) => (i.sources || []).includes(s.id));
    return '<li class="glass so-card" id="src-' + s.id + '">' +
      '<p class="small muted">' + A.esc(s.publisher) + '</p>' +
      '<h3><a href="' + A.esc(s.url) + '"' + (ext ? ' target="_blank" rel="noopener"' : '') + '>' + A.esc(s.title) + (ext ? '<span class="sr-only"> (opens in a new tab)</span>' : '') + '</a></h3>' +
      '<p>' + A.esc(s.use) + '</p>' +
      '<dl class="so-meta"><div><dt>Date</dt><dd>' + A.esc(s.published) + '</dd></div><div><dt>Licence</dt><dd>' + A.esc(s.licence) + '</dd></div><div><dt>Checked</dt><dd>' + fmtDate(s.checked) + '</dd></div>' +
        (used.length ? '<div><dt>Indicators</dt><dd>' + used.map((i) => A.esc(i.name)).join(', ') + '</dd></div>' : '') + '</dl></li>';
  }

  function render(el, ctx) {
    const D = A.D, q = ctx.route.query, all = D.sources.sources;
    const only = GROUPS.some(([id]) => id === q.get('status')) ? q.get('status') : '';
    el.innerHTML =
      '<header class="page-head"><h1>Sources</h1><p class="so-what">' + all.filter((s) => s.status === 'used' && s.id !== 'granary-method').length + ' public sources supply real figures, ' + all.filter((s) => s.status === 'reference').length + ' more are named as the real source for measures Granary may not republish, and ' + all.filter((s) => s.status === 'not-used').length + (all.filter((s) => s.status === 'not-used').length === 1 ? ' was' : ' were') + ' considered and dropped. Each source was last checked on ' + fmtDate(D.sources.checked) + '.</p>' +
        '<p class="proto-note">Prototype with a fictional brand and sample data. <a href="#method">How the figures are calculated</a>.</p></header>' +
      '<div class="segmented" role="group" aria-label="Show sources" style="margin-bottom:16px"><button type="button" data-st="" aria-pressed="' + !only + '">All ' + all.length + '</button>' +
        GROUPS.map(([id, t]) => '<button type="button" data-st="' + id + '" aria-pressed="' + (only === id) + '">' + t + ' (' + all.filter((s) => s.status === id).length + ')</button>').join('') + '</div>' +
      GROUPS.filter(([id]) => !only || only === id).map(([id, t, lede]) => {
        const xs = all.filter((s) => s.status === id);
        return xs.length ? '<section class="so-group" aria-labelledby="sg-' + id + '"><h2 id="sg-' + id + '">' + t + '</h2>' + (lede ? '<p class="muted small">' + lede + '</p>' : '') + '<ul class="so-list">' + xs.map((s) => card(D, s)).join('') + '</ul></section>' : '';
      }).join('') +
      '<section class="glass panel" aria-labelledby="so-credit"><h2 id="so-credit">Credits</h2><p class="small">Map shapes: geoBoundaries / GRID3, CC BY 4.0, simplified with mapshaper. Cadre Harmonisé figures: Government of Nigeria with CILSS and partners, via HDX. Prices: World Food Programme, via HDX, CC BY-IGO. Population: UNFPA via OCHA, CC BY-IGO. Food balances: FAOSTAT, CC BY 4.0. Granary is not affiliated with or endorsed by any of these organisations.</p></section>' +
      '<p class="proto-note">Prototype with a fictional brand and sample data.</p>';
    el.querySelectorAll('[data-st]').forEach((b) => b.addEventListener('click', () => {
      A.setQuery({ status: b.dataset.st || null });
      render(el, Object.assign({}, ctx, { route: A.parse() }));
      el.querySelector('[data-st="' + b.dataset.st + '"]').focus();
    }));
  }

  A.register('sources', { render });
})(window);
