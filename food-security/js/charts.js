/*
 * Small SVG charts for Granary (GranaryCharts). No library: line charts with labelled ends, shaded bands
 * for seasons or thresholds, and point annotations. Every chart gets a text alternative from the caller.
 */
(function (root) {
  'use strict';
  const A = root.GranaryApp;
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  // series: [{ name, values: [{ x: '2025-01', y }], color, dash, status }]; bands: [{ from, to, label }]
  function line(opts) {
    const W = opts.width || 640, H = opts.height || 220, pad = { l: 46, r: 110, t: 14, b: 26 };
    const xs = opts.x;
    const all = [].concat(...opts.series.map((s) => s.values.map((v) => v.y))).filter((v) => v !== null && v !== undefined);
    if (!all.length) return '<p class="muted small">No data to chart.</p>';
    let lo = Math.min(...all), hi = Math.max(...all);
    const span = hi - lo || hi || 1; lo = Math.max(0, lo - span * 0.15); hi = hi + span * 0.1;
    const X = (i) => pad.l + (i / (xs.length - 1)) * (W - pad.l - pad.r);
    const Y = (v) => pad.t + (1 - (v - lo) / (hi - lo)) * (H - pad.t - pad.b);
    const ticks = [0, 1, 2, 3].map((i) => lo + ((hi - lo) * i) / 3);
    let svg = '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + A.esc(opts.label || '') + '">';
    (opts.bands || []).forEach((b) => {
      const i0 = xs.indexOf(b.from), i1 = xs.indexOf(b.to);
      if (i0 < 0 || i1 < 0) return;
      svg += '<rect class="ch-band" x="' + X(i0) + '" y="' + pad.t + '" width="' + Math.max(2, X(i1) - X(i0)) + '" height="' + (H - pad.t - pad.b) + '"/><text class="ch-band-label" x="' + (X(i0) + 4) + '" y="' + (pad.t + 11) + '">' + A.esc(b.label) + '</text>';
    });
    ticks.forEach((t) => { svg += '<line class="ch-grid" x1="' + pad.l + '" x2="' + (W - pad.r) + '" y1="' + Y(t) + '" y2="' + Y(t) + '"/><text class="ch-axis" x="' + (pad.l - 6) + '" y="' + (Y(t) + 3) + '" text-anchor="end">' + A.esc(opts.yFormat ? opts.yFormat(t) : A.fmt(t)) + '</text>'; });
    xs.forEach((x, i) => {
      const m = +x.slice(5) - 1;
      if (m % 3 === 0 || i === xs.length - 1) svg += '<text class="ch-axis" x="' + X(i) + '" y="' + (H - 8) + '" text-anchor="middle">' + MONTHS[m] + (m === 0 ? ' ' + x.slice(2, 4) : '') + '</text>';
    });
    const ends = [];
    opts.series.forEach((s) => {
      const pts = s.values.map((v) => [xs.indexOf(v.x), v.y]).filter(([i, y]) => i >= 0 && y !== null && y !== undefined);
      if (pts.length < 2) return;
      svg += '<path class="ch-line" style="stroke:' + s.color + '"' + (s.dash ? ' stroke-dasharray="4 3"' : '') + ' d="' + pts.map(([i, y], k) => (k ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(y).toFixed(1)).join(' ') + '"/>';
      const [li, ly] = pts[pts.length - 1];
      svg += '<circle cx="' + X(li) + '" cy="' + Y(ly) + '" r="3" style="fill:' + s.color + '"/>';
      ends.push({ y: Y(ly), x: X(li), text: s.name + ' ' + (opts.yFormat ? opts.yFormat(ly) : A.fmt(ly)), color: s.color });
    });
    // End labels, nudged apart so they don't overlap.
    ends.sort((a, b) => a.y - b.y).forEach((e, i, arr) => { if (i && e.y - arr[i - 1].y < 13) e.y = arr[i - 1].y + 13; });
    ends.forEach((e) => { svg += '<text class="ch-end" x="' + (e.x + 7) + '" y="' + (e.y + 4) + '" style="fill:' + e.color + '">' + A.esc(e.text) + '</text>'; });
    (opts.notes || []).forEach((n) => { const i = xs.indexOf(n.x); if (i >= 0) svg += '<line class="ch-note" x1="' + X(i) + '" x2="' + X(i) + '" y1="' + pad.t + '" y2="' + (H - pad.b) + '"/><text class="ch-note-label" x="' + (X(i) + 4) + '" y="' + (H - pad.b - 6) + '">' + A.esc(n.label) + '</text>'; });
    return svg + '</svg>';
  }

  // Horizontal bars: rows [{ label, value, display, highlight, href }]
  function bars(rows, opts) {
    opts = opts || {};
    const max = Math.max(...rows.map((r) => r.value), 1);
    return '<ol class="hbars">' + rows.map((r) => '<li' + (r.highlight ? ' class="me"' : '') + '><span class="hb-label">' + (r.href ? '<a href="' + r.href + '">' + A.esc(r.label) + '</a>' : A.esc(r.label)) + '</span><span class="hb-bar"><span style="width:' + ((r.value / max) * 100).toFixed(1) + '%"></span></span><span class="hb-val num">' + A.esc(r.display) + '</span></li>').join('') + '</ol>';
  }

  root.GranaryCharts = { line, bars, MONTHS };
})(window);
