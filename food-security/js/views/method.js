/*
 * Method (#method?state=KN). How every number in Granary is made. All figures on this page are read from the
 * engines' own constants (GranaryRisk, GranaryTrade, GranaryScenario, sim-rules.json), so the explanation
 * cannot drift from the calculation. The worked example recomputes one state's risk score in the open.
 */
(function (root) {
  'use strict';
  const A = root.GranaryApp, C = root.GranaryCore, R = root.GranaryRisk, T = root.GranaryTrade, S = root.GranaryScenario, Q = root.GranaryQuality;
  const COMP = { need: 'Need', availability: 'Availability', access: 'Access', utilisation: 'Utilisation', stability: 'Stability' };
  const LABELS = [
    ['sourced', 'Taken from a public source, named on the Sources page, and stored as it was published.'],
    ['derived', 'Calculated by Granary from sourced figures, with the formula on this page.'],
    ['sample', 'Invented but plausible, made from a fixed seed. Used where the real data is not public or may not be republished.'],
    ['simulated', 'Produced live by the seeded feed so the prototype behaves like a working system.'],
    ['not covered', 'The source did not cover this state. Shown as a gap, never guessed.'],
  ];
  const ALERT_T = {
    price_spike_week_pct: ['A market price rises more than', '% in a week'], price_spike_year_pct: ['Staple prices are more than', '% above a year ago'],
    rain_below_normal_pct: ['Rainfall falls below', '% of normal for a dekad'], dry_spell_days: ['A dry spell lasts', ' days or more'],
    onset_delay_days: ['The rains are not established', ' days after the normal onset'], pest_hectares: ['A pest outbreak covers more than', ' hectares'],
    late_submission_days: ['Data arrives more than', ' days late'], completeness_low_pct: ['A reporter has sent less than', '% of its returns'],
    flood_lgas_high: ['A high flood risk state has', ' or more high-risk LGAs'], conflict_index: ['The conflict index is', ' or more, out of 100'],
  };
  const SECTIONS = [['m-labels', 'How data is labelled'], ['m-balance', 'Supply and demand'], ['m-risk', 'Risk index'], ['m-example', 'Worked example'], ['m-basket', 'Food basket'],
    ['m-trade', 'Export ratings'], ['m-planting', 'Planting advice'], ['m-scenarios', 'Scenarios'], ['m-alerts', 'Early warning'], ['m-feed', 'Simulated feed'], ['m-quality', 'Data checks'], ['m-limits', 'What Granary does not do']];

  const table = (head, rows, cls) => '<div class="table-wrap"><table class="table' + (cls ? ' ' + cls : '') + '"><thead><tr>' + head.map((h, i) => '<th scope="col"' + (i && /^(Weight|Score|Contribution|Value|Default|kg a month|Hold|Watch)/.test(h) ? ' class="r"' : '') + '>' + h + '</th>').join('') + '</tr></thead><tbody>' +
    rows.map((r) => '<tr>' + r.map((c, i) => (i ? '<td' + (typeof c === 'number' || /^[\d.,–−-]+%?$/.test(String(c)) ? ' class="r num"' : '') + '>' : '<th scope="row">') + c + (i ? '</td>' : '</th>')).join('') + '</tr>').join('') + '</tbody></table></div>';
  const sec = (id, title, lede, body) => '<section class="glass panel me-sec" id="' + id + '" aria-labelledby="' + id + '-h" tabindex="-1"><h2 id="' + id + '-h">' + title + '</h2>' + (lede ? '<p class="me-lede">' + lede + '</p>' : '') + body + '</section>';
  const anchor = (a, unit) => a[0] + unit + ' scores 0, ' + a[1] + unit + ' scores 100';

  function example(D, d, code) {
    const r = d.risk.states[code], w = d.risk.weights, c = r.components, st = D.byCode[code];
    const used = Object.keys(COMP).filter((k) => c[k].score !== null && w[k] > 0), wsum = C.sum(used.map((k) => w[k]));
    const inputs = {
      need: c.need.value === null ? 'Not covered' : A.fmt(c.need.value, { dp: 1 }) + '% of people in phase 3 or worse',
      availability: A.fmt(c.availability.value, { dp: 0 }) + '% staple self-sufficiency',
      access: 'Basket ' + Math.round(c.access.value * 100) + '% of the minimum wage' + (c.access.priceYoY === null ? '' : ', prices ' + (c.access.priceYoY >= 0 ? '+' : '') + A.fmt(c.access.priceYoY, { dp: 1 }) + '% on a year ago'),
      utilisation: c.utilisation.value === null ? 'No data' : A.fmt(c.utilisation.value, { dp: 1 }) + '% wasting, ' + A.fmt(c.utilisation.stunting, { dp: 1 }) + '% stunting',
      stability: 'Conflict ' + c.stability.value + ', ' + c.stability.flood + ' flood risk, rain ' + c.stability.rainVsNormal + '% of normal, vegetation ' + c.stability.ndvi + '% of normal',
    };
    const raw = wsum ? C.sum(used.map((k) => c[k].score * w[k])) / wsum : null;
    const rows = Object.keys(COMP).map((k) => [COMP[k], A.esc(inputs[k]) + ' ' + A.label(c[k].status), c[k].score === null ? '–' : A.fmt(c[k].score, { dp: 1 }), w[k] + '%', used.includes(k) ? A.fmt((c[k].score * w[k]) / wsum, { dp: 1 }) : '<span class="muted">left out</span>']);
    rows.push(['<b>Weighted score</b>', used.length < 5 ? 'Weights rescaled over the ' + used.length + ' parts with data' : 'Sum of the contributions', '', '', '<b>' + A.fmt(raw, { dp: 1 }) + '</b>']);
    if (r.floor) rows.push(['<b>Floor</b>', A.esc(r.floor.reason) + ', so the score is raised to at least ' + r.floor.to, '', '', '<b>' + r.floor.to + '</b>']);
    return '<div class="me-ex-head"><label for="me-state">State</label><select class="select" id="me-state">' + D.states.states.slice().sort((a, b) => a.name.localeCompare(b.name)).map((s) => '<option value="' + s.short + '"' + (s.code === code ? ' selected' : '') + '>' + A.esc(s.name) + '</option>').join('') + '</select>' +
      '<p class="me-result">' + A.esc(st.name) + ' scores <b class="num">' + A.fmt(r.score, { dp: 1 }) + '</b>, ' + A.band(r.band) + (r.partial ? ' <span class="small muted">(partial)</span>' : '') + '</p></div>' +
      table(['Part', 'Inputs this week', 'Score', 'Weight', 'Contribution'], rows, 'me-ex') +
      '<p class="small muted">Scores here match the risk page and the map. Stability uses the live rainfall from the simulated feed. <a href="#state/' + st.short + '">Open ' + A.esc(st.name) + '</a></p>';
  }

  function render(el, ctx) {
    const D = A.D, d = A.compute(), q = ctx.route.query, th = D.simRules.thresholds;
    const code = D.byCode['NG-' + (q.get('ex') || '').toUpperCase()] ? 'NG-' + q.get('ex').toUpperCase() : 'NG-BO';
    const w = d.risk.weights, K = S.COEFFICIENTS, TT = T.DEFAULT_THRESHOLDS;
    const custom = JSON.stringify(w) !== JSON.stringify(R.DEFAULT_WEIGHTS);

    el.innerHTML =
      '<header class="page-head"><h1>How Granary works</h1><p class="so-what">Every figure is either taken from a named source, calculated with a rule on this page, or clearly marked as sample or simulated. The numbers below are read from the same code that produces the dashboard.</p>' +
        '<p class="proto-note">Prototype with a fictional brand and sample data. <a href="#sources">See every source</a>.</p></header>' +
      '<div class="me-layout"><nav class="me-toc glass" aria-label="On this page"><p class="small muted">On this page</p><ol>' + SECTIONS.map(([id, t]) => '<li><a href="#method" data-jump="' + id + '">' + t + '</a></li>').join('') + '</ol></nav><div class="me-body">' +

      sec('m-labels', 'How data is labelled', 'Each figure carries one of these labels wherever it appears.',
        '<dl class="me-labels">' + LABELS.map(([k, t]) => '<div><dt>' + A.label(k) + '</dt><dd>' + t + '</dd></div>').join('') + '</dl>' +
        '<p class="small">' + D.indicators.indicators.length + ' indicators in all: ' + ['sourced', 'derived', 'sample', 'simulated'].map((k) => D.indicators.indicators.filter((i) => i.status === k).length + ' ' + k).join(', ') + '. Each one has a definition, owner and update frequency in the <a href="#data">indicator catalogue</a>.</p>') +

      sec('m-balance', 'Supply and demand', 'Whether a state grows enough of each staple for its own people.',
        '<ul class="me-list">' +
          '<li><b>Production</b> is the NAERLS 2024 wet season survey. A state not listed for a crop produces none of it.</li>' +
          '<li><b>Demand</b> is national use from the FAO food balance sheet (food, feed, seed, processing and losses), shared by population, then put on the survey\'s basis because FAO and NAERLS estimate production differently.</li>' +
          '<li><b>Self-sufficiency</b> is production ÷ demand. <b>Balance</b> is production − demand.</li>' +
          '<li><b>Months of cover</b> is the stock left at the scenario week ÷ monthly demand. Stock is the year\'s supply less what has been eaten since the main harvest, plus reserve grain nationally.</li>' +
        '</ul><p class="small muted">Assumption: the 2024 survey stands in for the harvest feeding this season. Trade between states is not modelled, so a state balance shows reliance on others, not a shortage.</p>') +

      sec('m-risk', 'Risk index', 'A score from 0 (lowest risk) to 100 for each state, built from five parts. Each input is scaled between two anchors, then the parts are weighted.',
        table(['Part', 'Inputs and anchors', 'Weight'], [
          ['Need', 'Share of people in phase 3 or worse, Cadre Harmonisé: ' + anchor(R.ANCHORS.share35, '%'), w.need + '%'],
          ['Availability', 'Staple self-sufficiency: ' + anchor(R.ANCHORS.selfSufficiency, '%'), w.availability + '%'],
          ['Access', 'Food basket ÷ minimum wage (60%): ' + anchor(R.ANCHORS.affordability, '') + '. Staple prices on a year ago (40%): ' + anchor(R.ANCHORS.priceYoY, '%'), w.access + '%'],
          ['Utilisation', 'Wasting (60%): ' + anchor(R.ANCHORS.wasting, '%') + '. Stunting (40%): ' + anchor(R.ANCHORS.stunting, '%') + '. NDHS 2023-24', w.utilisation + '%'],
          ['Stability', 'Equal parts conflict (' + anchor(R.ANCHORS.conflict, '') + '), flood risk (low ' + R.FLOOD_SCORE.low + ', moderate ' + R.FLOOD_SCORE.moderate + ', high ' + R.FLOOD_SCORE.high + '), rainfall shortfall (' + anchor(R.ANCHORS.rainShortfall, '%') + ') and vegetation shortfall (' + anchor(R.ANCHORS.ndviShortfall, '%') + ')', w.stability + '%'],
        ]) +
        (custom ? '<p class="small">' + A.status('Custom weights saved on this device are in use.', 'gold', 'dot') + ' Defaults: ' + Object.entries(R.DEFAULT_WEIGHTS).map(([k, v]) => COMP[k] + ' ' + v + '%').join(', ') + '.</p>' : '') +
        '<ul class="me-list"><li><b>Missing parts</b> are left out and the other weights are rescaled. The score is then marked partial. This happens in the 9 states the Cadre Harmonisé did not cover.</li>' +
          '<li><b>Floors</b> stop an average hiding an emergency: ' + R.FLOORS.map((f) => f.label.toLowerCase().replace(/^./, (x) => x.toUpperCase()) + ' lifts the score to at least ' + f.min).join('. ') + '.</li>' +
          '<li><b>Bands:</b> ' + R.BANDS.slice().reverse().map((b, i, arr) => b.label + ' ' + b.min + (i < arr.length - 1 ? ' to ' + (arr[i + 1].min - 1) : ' and above')).join(', ') + '.</li></ul>' +
        '<p class="small muted">Weights and anchors are Granary\'s judgement, not an official method.</p>') +

      sec('m-example', 'Worked example', 'The same sum for any state, with this week\'s inputs.', '<div id="me-ex">' + example(D, d, code) + '</div>') +

      sec('m-basket', 'Food basket', 'A month of staples for a family of five, priced in each state, compared with the national minimum wage of N' + A.fmt(R.MIN_WAGE) + ' a month (2024 Act).',
        table(['Staple', 'kg a month'], Object.entries(R.BASKET).map(([c, kg]) => [c === 'gari' ? 'Gari' : C.cropById[c].name, kg])) +
        '<p class="small muted">The basket is Granary\'s own reference, not an official one. Prices are WFP where it monitors markets, and labelled sample prices elsewhere.</p>') +

      sec('m-trade', 'Export ratings', 'Decision support, not policy. Each staple is checked against five rules. Any Hold rule gives Hold; otherwise any Watch rule gives Watch; otherwise Open.',
        table(['Rule', 'Hold', 'Watch'], [
          ['National months of cover below', TT.holdCover + ' months', TT.watchCover + ' months'],
          ['Prices above a year ago by more than', TT.holdPrice + '%', TT.watchPrice + '%'],
          ['Reserve stock below its target of ' + A.fmt(T.RESERVE_TARGET) + ' t (sample)', TT.holdReserve + '%', TT.watchReserve + '%'],
          ['Producing states with a poor season outlook', '–', 'over ' + TT.watchOutlook + '%'],
          ['National self-sufficiency below', '–', TT.watchSelfSufficiency + '%'],
        ]) + '<p class="small muted">Analysts can change the thresholds on the <a href="#trade">trade page</a>. The export scenario draws tonnes from surplus states in proportion to their surplus.</p>') +

      sec('m-planting', 'Planting advice', 'Guidance to support, not replace, extension officers.',
        '<ul class="me-list"><li><b>Earliest planting</b> is a week after the rains start, or two where false starts are common.</li>' +
          '<li><b>Latest planting</b> is the end of the rains, less the rain days the crop needs, plus about 10 days on stored soil moisture.</li>' +
          '<li>A crop is <b>viable</b> if that window is at least 7 days. <b>Suitability</b> out of 100 is season fit 50%, how usual the crop is in the zone 30%, and dry spell tolerance 20%.</li>' +
          '<li><b>Promote</b> means at most three well-suited crops the state already grows, that Nigeria is short of, and whose window is still open.</li></ul>' +
        '<p class="small muted">Season dates are illustrative sample data. The real forecast is the NiMet Seasonal Climate Prediction, which may not be republished.</p>') +

      sec('m-scenarios', 'Scenarios', 'Planning approximations, not forecasts. Every coefficient is listed so it can be challenged.',
        table(['Coefficient', 'Value', 'Meaning'], [
          ['Yield loss per week of late rains', Object.entries(K.YIELD_LOSS_PER_WEEK).map(([z, v]) => z + ' ' + v + '%').join(', '), 'Cereals and legumes'],
          ['Root crop factor', String(K.ROOT_FACTOR), 'Roots lose this share of the cereal loss'],
          ['Flood loss by crop', Object.entries(K.FLOOD_LOSS).map(([c, v]) => C.cropById[c].name + ' ' + v + '%').join(', '), 'Production lost in a flooded state'],
          ['People affected by floods', K.FLOOD_AFFECTED_SHARE + '%', 'Of a flooded state\'s population, added to people at risk'],
          ['Price response to supply', String(K.PRICE_ELASTICITY), '% price change per 1% change in supply, capped at ±' + K.PRICE_CAP + '%'],
          ['People at risk per price rise', String(K.RISK_PER_PRICE), '% more people in phase 3 or worse per 1% staple price rise'],
        ], 'me-coef') + '<p class="small muted">These values are illustrative, chosen to show direction and rough size. They have not been estimated from Nigerian data.</p>') +

      sec('m-alerts', 'Early warning', 'Alerts are raised only when a value crosses a threshold, never at random. Analysts can change these on the <a href="#alerts">risk and early warning</a> page.',
        table(['Alert when', 'Default'], Object.keys(ALERT_T).filter((k) => th[k] !== undefined).map((k) => [ALERT_T[k][0] + ' …', A.esc(th[k] + ALERT_T[k][1])])) +
        '<p class="small muted">Severity: high ' + A.esc(D.simRules.alertSeverity.high.toLowerCase()) + '; medium ' + A.esc(D.simRules.alertSeverity.medium.toLowerCase()) + '; low ' + A.esc(D.simRules.alertSeverity.low.toLowerCase()) + '.</p>') +

      sec('m-feed', 'Simulated feed', 'Makes the prototype behave like a live national system while staying honest. The sequence comes from a fixed seed (' + D.simRules.seed + '), so everyone sees the same week.',
        '<p class="small">One event every ' + D.simRules.tick.realSeconds + ' seconds moves the clock on ' + D.simRules.tick.simulatedMinutes + ' minutes. The feed can be paused, and the pause is remembered ' + A.esc(D.simRules.tick.rememberPause) + '.</p>' +
        table(['Event', 'Share', 'Rule'], D.simRules.events.filter((e) => e.weight).map((e) => [A.esc(e.label), e.weight + '%', A.esc(e.rule || (e.kinds || []).map((k) => k.rule).join(' '))])) +
        '<p class="small muted">Every event and anything it changes is labelled simulated.</p>') +

      sec('m-quality', 'Data checks', 'Granary checks the real data it holds and shows what it finds on the data health page.',
        '<ul class="me-list">' + Object.entries(Q.KINDS).map(([k, t]) => '<li><b>' + t + '.</b> ' + ({ outlier: 'A price moving more than 30% in a month. Kept, and flagged for an analyst to check.', missing_value: 'A month missing inside a price series. Left as a gap.', unit: 'Prices quoted in local measures. Converted to NGN per kg.', stale: 'A series that stops before the scenario month. Shown as no current price.', coverage: 'States a source did not cover. Shown as not covered.' })[k] + '</li>').join('') + '</ul>') +

      sec('m-trends', 'Trends over time', 'Is food security getting better? Ten years of Cadre Harmonisé results, compared fairly.',
        '<ul class="me-list"><li><b>Seasons.</b> The lean season is the March analysis projection for June to August; the after-harvest figure is the October analysis of September to December, both for the same year.</li>' +
          '<li><b>Same states.</b> Coverage grew from 8 states in 2016 to 28 in 2026, so the like-for-like line follows only the states analysed in every year of the chosen range.</li>' +
          '<li><b>What moved the number.</b> The change from one year to another is split exactly into three parts: people in states analysed in only one of the two years; population growth, (population at the end minus at the start) times the share at the start; and the change in the share in crisis, population at the end times (share at the end minus at the start).</li>' +
          '<li><b>Worse or better.</b> A state counts as worse or better when its share in crisis moves by more than ' + root.GranaryTrend.MOVE_POINTS + ' percentage points.</li>' +
          '<li><b>Does the harvest help.</b> The after-harvest share divided by the lean-season share in the same year. Lower means the harvest brought more relief.</li>' +
          '<li><b>Prices.</b> Annual averages of WFP monthly retail prices in Borno and Yobe, the only states with an unbroken series since 2017, indexed to the first year. Nominal naira, not adjusted for inflation.</li>' +
          '<li><b>Where to look next.</b> Fixed rules on these figures, never a model. Lines moving together are a reason to look closer, not proof of cause.</li></ul>') +

      sec('m-limits', 'What Granary does not do', '',
        '<ul class="me-list"><li>It is a portfolio prototype with a fictional brand. It is not a government system and has not been used by government.</li>' +
          '<li>It has no live data connections. Live figures come from a seeded simulation.</li>' +
          '<li>It works at state level. LGA detail is limited to the Cadre Harmonisé phases on each state page.</li>' +
          '<li>It does not model trade between states, informal cross-border trade or household stocks.</li>' +
          '<li>It does not forecast. Scenarios show the direction and rough size of an effect under stated assumptions.</li>' +
          '<li>Saved settings (role, thresholds, weights, alert actions, reviews) stay in this browser only.</li></ul>') +
      '</div></div>' +
      '<p class="proto-note">Prototype with a fictional brand and sample data.</p>';

    el.querySelectorAll('[data-jump]').forEach((a) => a.addEventListener('click', (e) => {
      e.preventDefault();
      const t = el.querySelector('#' + a.dataset.jump);
      t.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
      t.focus({ preventScroll: true });
    }));
    el.querySelector('#me-ex').addEventListener('change', (e) => {
      if (e.target.id !== 'me-state') return;
      A.setQuery({ ex: e.target.value });
      el.querySelector('#me-ex').innerHTML = example(D, A.compute(), 'NG-' + e.target.value);
      el.querySelector('#me-state').focus();
    });
  }

  A.register('method', { render });
})(window);
