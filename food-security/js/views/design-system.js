/*
 * Design system (#design-system). The components Granary is built from, rendered with the same helpers the
 * app uses (A.status, A.label, A.band, A.rating, A.spark), so this page cannot drift from the product.
 * Colour contrast is measured live against the current theme's canvas and surface.
 */
(function (root) {
  'use strict';
  const A = root.GranaryApp, M = root.GranaryMap;
  const TEXT_TOKENS = [['ink', 'Main text'], ['ink-2', 'Strong secondary text'], ['muted', 'Secondary text'], ['gold', 'Links, focus, brand'], ['good', 'Good status'], ['warn', 'Warning status'], ['bad', 'Bad status'], ['info', 'Information']];
  const SURFACES = [['canvas', 'Page background'], ['surface', 'Solid surface'], ['surface-2', 'Sunken surface'], ['graphite', 'Primary button'], ['gold-bright', 'Bars and highlights'], ['nodata', 'No data on maps']];
  const PRINCIPLES = [
    ['Decisions before data', 'Each page opens with one sentence that says what matters and what to do, then the evidence.'],
    ['Label every number', 'Sourced, derived, sample or simulated sits next to the figure, not in a footnote.'],
    ['Status is words, a symbol and colour', 'Never colour alone, never a tinted pill with a dot, never an accent stripe.'],
    ['Glass for tools, paper for documents', 'Panels are frosted glass with soft shadows and no border lines. Briefings render as paper because they get printed.'],
    ['Priority first', 'Every page opens with the answer in one sentence, one primary action at the top right, then a single filter bar (area, period and the page\'s own filters), key figures, and detail last. Filters live in the URL so a filtered view can be shared.'],
    ['Light type, generous space', 'Editorial headlines, small and even body text, and room around every panel, so the page reads calmly even when the news is bad.'],
    ['One moment of motion', 'Only the live feed moves on its own. Everything respects reduced motion.'],
    ['The map is the hero', 'Colour ramps are sequential for amounts and diverging for change, with a hatch for no data.'],
  ];

  const hex = (v) => { v = v.trim(); if (v[0] !== '#') return null; if (v.length === 4) v = '#' + [...v.slice(1)].map((c) => c + c).join(''); return [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16)); };
  const lum = (rgb) => { const [r, g, b] = rgb.map((c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const tok = (name) => getComputedStyle(document.documentElement).getPropertyValue('--' + name).trim();

  function contrastRows() {
    const canvas = hex(tok('canvas')), surface = hex(tok('surface'));
    return TEXT_TOKENS.map(([t, use]) => {
      const c = hex(tok(t)); if (!c || !canvas) return '';
      const r1 = ratio(c, canvas), r2 = ratio(c, surface), worst = Math.min(r1, r2);
      return '<tr><th scope="row"><span class="ds-chip" style="background:var(--' + t + ')"></span><code>--' + t + '</code></th><td>' + use + '</td><td class="num"><span style="color:var(--' + t + ')">' + tok(t).toUpperCase() + '</span></td>' +
        '<td class="r num">' + r1.toFixed(1) + '</td><td class="r num">' + r2.toFixed(1) + '</td><td>' + (worst >= 4.5 ? A.status('AA', 'good', 'check') : worst >= 3 ? A.status('AA large text only', 'warn', 'alert') : A.status('Fails', 'bad', 'alert')) + '</td></tr>';
    }).join('');
  }

  const ramp = (name, colors) => '<div class="ds-ramp"><span class="small">' + name + '</span><span class="ds-ramp-bar">' + colors.map((c) => '<i style="background:' + c + '" title="' + c + '"></i>').join('') + '</span></div>';
  const block = (id, title, note, body) => '<section class="glass panel" aria-labelledby="' + id + '"><div class="panel-head"><div><h2 id="' + id + '">' + title + '</h2>' + (note ? '<p>' + note + '</p>' : '') + '</div></div>' + body + '</section>';

  function render(el) {
    el.innerHTML =
      '<header class="page-head"><h1>Design system</h1><p class="so-what">The parts every Granary page is built from. Each example below is drawn by the same code the app uses, so what you see here is what ships.</p>' +
        '<p class="proto-note">Prototype with a fictional brand and sample data. Switch the theme in the top bar to see the dark tokens and their contrast.</p></header>' +
      '<div class="ds-grid">' +
      block('ds-p', 'Principles', '', '<ol class="ds-principles">' + PRINCIPLES.map(([t, d]) => '<li><b>' + t + '.</b> ' + d + '</li>').join('') + '</ol>') +
      block('ds-type', 'Type', 'Newsreader at a light weight for headlines and the one headline figure per page, Inter at regular and medium for everything else, with tabular numbers in data. Nothing is set heavier than medium.',
        '<p class="ds-h1">Food security at a glance</p><p class="ds-h2">Panel heading in Inter medium</p><p>Body text in Inter at a comfortable size, in sentence case, with UK spelling.</p>' +
        '<p class="small muted">Small secondary text for sources and notes</p><p class="figure-row"><span class="big-figure">36.1 million</span><span class="muted small">headline figure, light serif</span></p>') +
      '</div>' +
      block('ds-c', 'Colour and contrast', 'Text tokens measured against this theme\'s page and surface. WCAG AA needs 4.5 for body text.',
        '<div class="table-wrap"><table class="table ds-contrast"><thead><tr><th scope="col">Token</th><th scope="col">Use</th><th scope="col">Value</th><th scope="col" class="r">On page</th><th scope="col" class="r">On surface</th><th scope="col">Result</th></tr></thead><tbody id="ds-contrast">' + contrastRows() + '</tbody></table></div>' +
        '<div class="ds-swatches">' + SURFACES.map(([t, use]) => '<div><span class="ds-sw" style="background:var(--' + t + ')"></span><code>--' + t + '</code><span class="small muted">' + use + '</span></div>').join('') + '</div>') +
      '<div class="ds-grid">' +
      block('ds-s', 'Status', 'Coloured text with a symbol that carries the meaning on its own',
        '<ul class="ds-row">' + [['On track', 'good', 'check'], ['Delayed', 'warn', 'clock'], ['At risk', 'bad', 'alert'], ['For information', 'info', 'info'], ['Custom setting', 'gold', 'dot'], ['Not covered', '', 'minus']].map(([t, c, s]) => '<li>' + A.status(t, c, s) + '</li>').join('') + '</ul>' +
        '<h3 class="sub-h">Risk bands</h3><ul class="ds-row">' + ['low', 'moderate', 'high', 'severe'].map((id) => '<li>' + A.band({ id, label: id[0].toUpperCase() + id.slice(1) }) + '</li>').join('') + '</ul>' +
        '<h3 class="sub-h">Export ratings</h3><ul class="ds-row">' + ['Open', 'Watch', 'Hold'].map((r) => '<li>' + A.rating(r) + '</li>').join('') + '</ul>') +
      block('ds-l', 'Data labels', 'Where each figure comes from, shown beside it',
        '<ul class="ds-row">' + ['sourced', 'derived', 'sample', 'simulated', 'mixed', 'not covered', 'no data'].map((k) => '<li>' + A.label(k) + '</li>').join('') + '</ul>' +
        '<h3 class="sub-h">Updated stamp</h3><p>' + A.updated('Updated 13:00 WAT') + '</p>') +
      '</div>' +
      '<div class="ds-grid">' +
      block('ds-ctl', 'Controls', 'Buttons say exactly what they do',
        '<div class="ds-row"><button class="btn btn-primary" type="button">Approve and send</button><button class="btn" type="button">Reset to defaults</button><button class="btn" type="button" disabled>Preparing the Word file…</button></div>' +
        '<div class="ds-row"><div class="segmented" role="group" aria-label="Example segmented control"><button type="button" aria-pressed="true" data-seg>National</button><button type="button" aria-pressed="false" data-seg>State</button></div>' +
        '<label class="sr-only" for="ds-sel">Example select</label><select class="select" id="ds-sel"><option>All states</option><option>Kano</option></select>' +
        '<label class="sr-only" for="ds-in">Example search</label><input class="input" id="ds-in" type="search" placeholder="Search indicators"></div>') +
      block('ds-fig', 'Figures', 'A key figure with its context, and a trend in a line',
        '<div class="tr-kpis dh-kpis" style="margin:0"><div><span class="small muted">Returns received</span><b class="num">81%</b><span class="small muted">729 of 900 due this week</span></div><div><span class="small muted">Food basket</span><b class="num">N58,745</b><span class="small muted">a month in Kano ' + A.label('sample') + '</span></div></div>' +
        '<p class="ds-spark">' + A.spark([62, 64, 63, 67, 70, 69, 74, 77, 76, 81], 140, 30) + '<span class="small muted">Completeness, last 10 weeks (example)</span></p>') +
      '</div>' +
      '<div class="ds-grid">' +
      block('ds-map', 'Map colour', 'Sequential ramps for amounts, a diverging ramp for change, and the Cadre Harmonisé phase colours, softened but in their official order and hue',
        ramp('Risk index', M.PAL.risk) + ramp('People', M.PAL.people) + ramp('Change against normal', M.PAL.diverge) + ramp('Rainfall', M.PAL.rain) + ramp('Coverage and completeness', M.PAL.cool) + ramp('Cadre Harmonisé phases 1 to 5', Object.values(M.PAL.phase)) +
        '<div class="ds-ramp"><span class="small">No data</span><span class="ds-hatch" aria-hidden="true"></span></div>') +
      block('ds-tbl', 'Tables and empty states', 'Weakest first, numbers right-aligned, status in words',
        '<div class="table-wrap"><table class="table"><thead><tr><th scope="col">Programme</th><th scope="col" class="r">Delivered</th><th scope="col">Status</th></tr></thead><tbody>' +
          '<tr><th scope="row">Small pump irrigation</th><td class="r num">37%</td><td>' + A.status('Delayed', 'warn', 'clock') + '</td></tr>' +
          '<tr><th scope="row">Tractor hire scheme</th><td class="r num">94%</td><td>' + A.status('On track', 'good', 'check') + '</td></tr></tbody></table></div>' +
        '<p class="ds-empty muted">No indicators match. Try another word or group.</p>') +
      '</div>' +
      '<p class="proto-note">Prototype with a fictional brand and sample data.</p>';

    el.querySelectorAll('[data-seg]').forEach((b) => b.addEventListener('click', () => el.querySelectorAll('[data-seg]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)))));
    // Recalculate contrast when the theme changes.
    const mo = new MutationObserver(() => { const t = el.querySelector('#ds-contrast'); if (t) t.innerHTML = contrastRows(); });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    const mq = matchMedia('(prefers-color-scheme: dark)'), onMq = () => { const t = el.querySelector('#ds-contrast'); if (t) t.innerHTML = contrastRows(); };
    mq.addEventListener('change', onMq);
    A.onLeave(() => { mo.disconnect(); mq.removeEventListener('change', onMq); });
  }

  A.register('design-system', { render });
})(window);
