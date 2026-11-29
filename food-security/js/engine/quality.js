/*
 * Data quality checks (GranaryQuality). Runs real checks on the sourced data Granary holds, so the data health
 * view shows genuine issues rather than invented ones:
 *   - gaps: months missing inside a WFP price series (missing value)
 *   - jumps: a month-on-month price move bigger than the threshold (possible outlier, to check, not to delete)
 *   - stale: a series that stops before the scenario month
 *   - units: WFP quotes in local measures that Granary converts to NGN per kg
 *   - coverage: states the Cadre Harmonisé analysis did not cover
 * Flags from incoming submissions come from the simulated feed instead (feed.state.flags).
 */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const C = node ? require('./core.js') : root.GranaryCore;

  const KINDS = { outlier: 'Possible outlier', missing_value: 'Missing value', unit: 'Inconsistent unit', stale: 'Stopped reporting', coverage: 'Not covered' };
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const monthName = (ym) => MONTHS[Number(ym.slice(5)) - 1] + ' ' + ym.slice(0, 4);
  const idx = (ym) => Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5)) - 1;
  const fromIdx = (i) => Math.floor(i / 12) + '-' + String((i % 12) + 1).padStart(2, '0');
  const COMMODITY = { maize_flour: 'maize flour', millet: 'millet', rice: 'rice', sorghum: 'sorghum', yam: 'yam', cowpea: 'cowpea' };

  function checks(D, opts) {
    opts = opts || {};
    const jumpPct = opts.jumpPct || 30, out = [];
    const W = D.pricesWfp, latest = idx(C.SCENARIO.priceMonth);
    const name = (code) => (D.byCode ? D.byCode[code].name : code);
    Object.entries(W.states).forEach(([code, series]) => {
      Object.entries(series).forEach(([com, ser]) => {
        const ks = Object.keys(ser).sort(), what = COMMODITY[com] || com;
        for (let i = 1; i < ks.length; i++) {
          const a = idx(ks[i - 1]), b = idx(ks[i]);
          if (b - a > 1) {
            const missing = Array.from({ length: b - a - 1 }, (_, j) => fromIdx(a + 1 + j));
            out.push({ kind: 'missing_value', state: code, item: 'price', commodity: com, source: 'wfp-prices-hdx', month: missing[0],
              text: 'No ' + what + ' price for ' + name(code) + ' in ' + missing.map(monthName).join(' and ') + '.', handling: 'Left as a gap, not filled in.' });
          }
          const change = (ser[ks[i]] / ser[ks[i - 1]] - 1) * 100;
          if (Math.abs(change) > jumpPct) out.push({ kind: 'outlier', state: code, item: 'price', commodity: com, source: 'wfp-prices-hdx', month: ks[i], value: C.round(change, 0),
            text: 'The ' + what + ' price in ' + name(code) + ' moved ' + (change > 0 ? 'up ' : 'down ') + Math.abs(Math.round(change)) + '% between ' + monthName(ks[i - 1]) + ' and ' + monthName(ks[i]) + '.',
            handling: 'Kept, not deleted. Large moves do happen in these markets, so an analyst checks it against the market reports.' });
        }
        const last = ks[ks.length - 1];
        if (idx(last) < latest) out.push({ kind: 'stale', state: code, item: 'price', commodity: com, source: 'wfp-prices-hdx', month: last,
          text: 'WFP last reported the ' + what + ' price in ' + name(code) + ' in ' + monthName(last) + '.', handling: 'Shown as no current price. Not replaced with sample data.' });
      });
    });
    out.push({ kind: 'unit', state: null, item: 'price', source: 'wfp-prices-hdx', month: null,
      text: 'WFP quotes prices per local measure (2.1 to 2.8 kg), not per kg.', handling: 'Converted to NGN per kg before any comparison.' });
    const covered = D.ch.periods.projected_jun_aug_2026.states, missing = D.states.states.filter((s) => !covered[s.code]);
    if (missing.length) out.push({ kind: 'coverage', state: null, item: 'ch_people_3plus', source: 'ch-hdx', month: null, states: missing.map((s) => s.code),
      text: missing.length + ' states were not covered by the March 2026 Cadre Harmonisé analysis: ' + missing.map((s) => s.name).join(', ') + '.',
      handling: 'Shown as not covered. Their risk score leaves the need component out and is marked partial.' });
    return out;
  }

  const api = { KINDS, checks, monthName };
  if (node) module.exports = api;
  else root.GranaryQuality = api;
})(typeof self !== 'undefined' ? self : this);
