/*
 * Case study (#case-study), always the last tab. The demo asks one real decision question, "Can Nigeria
 * export 500,000 tonnes of maize?", and runs the real export rules on it: each rule is checked in turn, then
 * the export is applied and the rules run again. This is the page's one animation, shown complete when
 * reduced motion is on. Results use CV facts only; Granary itself has not been used by government.
 */
(function (root) {
  'use strict';
  const A = root.GranaryApp, C = root.GranaryCore, T = root.GranaryTrade, B = root.GranaryBalance;
  const DEMO = { crop: 'maize', tonnes: 500000 };

  const MODULES = [
    ['overview', 'National overview', 'The map, the situation in one sentence, the states needing attention and the decisions for your role.'],
    ['trends', 'Trends over time', 'Ten years of Cadre Harmonisé results on the same states, what moved the number, which states moved, and where to look next.'],
    ['state', 'State profiles', 'Each state in depth, with Cadre Harmonisé phases by LGA, comparison with neighbours and its own data health.'],
    ['commodities', 'Commodities', 'Supply, demand and months of cover for ten staples, state by state.'],
    ['planting', 'Planting advisory', 'Planting windows for each state and crop, what to promote and avoid, and a Word advisory.'],
    ['trade', 'Trade and export watch', 'Hold, Watch or Open for each staple, with every rule visible and an export scenario.'],
    ['prices', 'Prices and markets', 'WFP prices where they exist, a weekly simulated market feed, and the food basket against the minimum wage.'],
    ['alerts', 'Risk and early warning', 'Ranked alerts with trigger, action and owner, status tracking and analyst thresholds.'],
    ['scenarios', 'Scenarios', 'Late rains, floods, pests, exports and reserve releases, with before and after maps.'],
    ['interventions', 'Interventions', 'Programmes against need, and the states with high need and low coverage.'],
    ['data', 'Reporting and data health', 'Who owes what, what arrived, real checks on the sourced data and the indicator catalogue.'],
    ['briefings', 'Briefings', 'A two-page national briefing and one for each state, reviewed, then downloaded as Word.'],
    ['method', 'Method and sources', 'Every rule, weight and source, with a worked example of the risk score for any state.'],
  ];
  const ROLES_FOR = [
    ['Presidency and national coordination', 'The whole picture in one screen and the few decisions that need making this week: priorities, export policy, reserve releases and emergency response.'],
    ['Ministry of agriculture', 'Production and outlook by state, input and programme tracking, planting advice and pest alerts.'],
    ['State governments', 'Their own state in depth, how it compares with neighbours, and what is expected from them, including data.'],
    ['Other ministries and agencies', 'A focused view of the indicators they own or use, for trade, water, humanitarian response and statistics.'],
    ['Analysts and data officers', 'Definitions, freshness, completeness by institution, quality flags and the thresholds behind every alert.'],
  ];
  const DECISIONS = [
    ['Designed around decisions, not data', 'Every page opens with one sentence saying what matters, then the evidence. The overview lists the decisions for the selected role, each with its reasoning and options.', 'Less room to browse freely. Analysts still get the full tables, the catalogue and the method page.'],
    ['One indicator catalogue with owners', 'Each of the 42 indicators has a definition, unit, frequency, level, source, owner and access rule, so every number means one thing and someone answers for it.', 'Adding an indicator is slower, because it has to be defined and owned first. That is the point.'],
    ['Label every number honestly', 'Sourced, derived, sample and simulated sit next to each figure. The 9 states the Cadre Harmonisé did not cover are shown as not covered, never guessed, and the page says where WFP prices stop.', 'The map has visible gaps and the labels add clutter. Trust is worth more than a tidy screen.'],
    ['Compare like with like over time', 'The Cadre Harmonisé covered 8 states in 2016 and 28 in 2026, so the national total rises partly because more states were analysed. The trend page follows the same states every year and splits each change into wider coverage, population growth and a real change in the share in crisis.', 'Two lines and a split are harder to read than one big number, and the like-for-like line leaves out the states added later.'],
    ['One data set, five views', 'A role switcher rearranges the same numbers for the Presidency, the ministry, states, agencies and analysts, so there is never a second version of the truth.', 'In the prototype roles are lenses, not permissions. A real system would need access control behind them.'],
    ['Export advice with its rules showing', 'Each staple gets Hold, Watch or Open from five rules, and the page shows each rule\'s value and threshold. Analysts can change the thresholds and see what moves.', 'Simple rules miss nuance such as cross-border trade and quality. The page calls it decision support, not policy.'],
    ['Data health in the open', 'Late and messy data is a risk in itself, so submissions, completeness and real quality checks have their own page, and a briefing says when data is thin.', 'It exposes weak reporters. In a real rollout that needs agreement with each institution first.'],
    ['A risk score you can audit', 'Five weighted parts with stated anchors, floors so an average never hides famine conditions, and a worked example for any state.', 'Any composite index is a judgement. Granary says so and shows its working instead of hiding it.'],
  ];

  function rateNow(D) {
    let saved; try { saved = JSON.parse(A.pref('thresholds') || 'null') || undefined; } catch (e) { saved = undefined; }
    const now = A.compute().ratings.find((r) => r.commodity === DEMO.crop);
    const after = T.rate(D, DEMO.crop, { balance: { [DEMO.crop]: B.crop(D, DEMO.crop, { exportsExtra: DEMO.tonnes }) }, thresholds: saved });
    return { now, after };
  }

  const fmtV = (r) => (r.value === null ? 'Not held' : A.fmt(r.value, { dp: r.unit === 'months' ? 1 : 0 }) + (r.unit === '%' ? '%' : ' ' + r.unit));
  const res = (r) => (r.result === 'hold' ? A.status('Hold', 'bad', 'hold') : r.result === 'watch' ? A.status('Watch', 'warn', 'eye') : r.result === 'n/a' ? A.status('Not held', '', 'minus') : A.status('Passes', 'good', 'check'));

  const whyOf = (x) => x.rules.filter((r) => r.result === x.rating.toLowerCase()).map((r) => r.label + ': ' + fmtV(r)).join('; ') || 'Every rule passes';

  function demo(box) {
    const D = A.D, { now, after } = rateNow(D);
    box.innerHTML =
      '<div class="cs-q"><p class="kicker">The question on the Presidency\'s desk</p><p class="cs-q-text">Can Nigeria export ' + A.fmt(DEMO.tonnes) + ' tonnes of maize this season?</p></div>' +
      '<div class="table-wrap"><table class="table cs-rules"><thead><tr><th scope="col">Rule</th><th scope="col" class="r">Today</th><th scope="col">Result</th><th scope="col" class="r cs-after">After the export</th><th scope="col" class="cs-after">Result</th></tr></thead><tbody>' +
        now.rules.map((r, i) => { const a = after.rules[i];
          return '<tr class="cs-rule"><th scope="row">' + A.esc(r.label) + '<span class="small muted">' + A.esc(r.text) + '</span></th><td class="r num">' + fmtV(r) + '</td><td>' + res(r) + '</td>' +
            '<td class="r num cs-after' + (a.result !== r.result ? ' cs-changed' : '') + '">' + fmtV(a) + '</td><td class="cs-after">' + res(a) + '</td></tr>'; }).join('') +
      '</tbody></table></div>' +
      '<div class="cs-verdicts"><p class="cs-v1"><span class="small muted">Today</span>' + A.rating(now.rating) + '<span class="small">' + A.esc(whyOf(now)) + '</span></p>' +
        '<p class="cs-v2"><span class="small muted">If ' + A.fmt(DEMO.tonnes) + ' t are exported</span>' + A.rating(after.rating) + '<span class="small">' + A.esc(whyOf(after)) + '</span></p></div>' +
      '<div class="cs-demo-actions"><button class="btn" type="button" id="cs-replay"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8a5 5 0 1 0 1.5-3.6M3 3v3h3"/></svg>Play again</button><a href="#trade?commodity=maize">Open the export watch and try another amount</a></div>';

    const rows = [...box.querySelectorAll('.cs-rule')], after1 = [...box.querySelectorAll('.cs-after')], v1 = box.querySelector('.cs-v1'), v2 = box.querySelector('.cs-v2');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let timers = [];
    const all = (on) => { rows.forEach((x) => x.classList.toggle('on', on)); after1.forEach((x) => x.classList.toggle('on', on)); v1.classList.toggle('on', on); v2.classList.toggle('on', on); };
    const play = () => {
      timers.forEach(clearTimeout); timers = []; all(false);
      if (reduced) return all(true);
      rows.forEach((r, i) => timers.push(setTimeout(() => r.classList.add('on'), 400 + i * 450)));
      const t1 = 400 + rows.length * 450;
      timers.push(setTimeout(() => v1.classList.add('on'), t1));
      timers.push(setTimeout(() => after1.forEach((x) => x.classList.add('on')), t1 + 900));
      timers.push(setTimeout(() => v2.classList.add('on'), t1 + 1700));
    };
    box.querySelector('#cs-replay').addEventListener('click', play);
    if (reduced) { all(true); return; }
    // Start when the demo scrolls into the top two thirds of the screen. A scroll listener (captured, so it
    // also hears the app's own scrolling panel) is used rather than IntersectionObserver, which some hidden
    // or throttled pages never fire, leaving the demo blank.
    all(false);
    let started = false;
    const check = () => { if (started) return; const b = box.getBoundingClientRect(); if (b.top < innerHeight * 0.7 && b.bottom > 0) { started = true; stop(); play(); } };
    const stop = () => { document.removeEventListener('scroll', check, true); root.removeEventListener('resize', check); clearInterval(poll); };
    document.addEventListener('scroll', check, { capture: true, passive: true });
    root.addEventListener('resize', check);
    const poll = setInterval(check, 400); // also catches scrolling the page does not report while hidden
    A.onLeave(() => { stop(); clearInterval(poll); timers.forEach(clearTimeout); });
  }

  function render(el) {
    const icon = (id) => (A.NAV.find((n) => n.id === id) || {}).icon || '';
    el.innerHTML =
      '<article class="cs">' +
      '<header class="cs-hero glass"><p class="kicker">Case study · Granary</p>' +
        '<h1 class="cs-title">One national picture of food security, built around the decisions people have to make this week.</h1>' +
        '<p class="cs-lede">Food security data in Nigeria sits with many institutions and arrives at different times in different shapes. Granary brings it into one place, labels where every number comes from, and turns it into decisions: what to plant, whether to export, where to send help and what to tell the President.</p>' +
        '<div class="cs-ask"><a class="glass" href="#overview"><span class="small muted">Situation</span>Where is food insecurity worst this week?</a><a class="glass" href="#trade?commodity=maize"><span class="small muted">Trade</span>Can we export maize?</a><a class="glass" href="#planting?state=KN"><span class="small muted">Planting</span>What should Kano plant, and when?</a><a class="glass" href="#briefings"><span class="small muted">Briefing</span>What goes in this week\'s brief?</a></div>' +
      '</header>' +

      '<section class="cs-sec" aria-labelledby="cs-demo-h"><h2 class="cs-h" id="cs-demo-h">The moment that matters: advice you can argue with.</h2>' +
        '<p class="cs-p">This is the real export watch running on Granary\'s data. Instead of a verdict on its own, it checks five rules, shows the value and threshold for each, then runs them again after the export. Anyone in the room can see why the answer changes, and challenge the rule rather than the result.</p>' +
        '<div class="cs-demo glass" id="cs-demo"></div>' +
      '</section>' +

      '<section class="cs-sec" aria-labelledby="cs-role-h"><h2 class="cs-h" id="cs-role-h">Inspired by my public-sector work in Nigeria.</h2>' +
        '<dl class="cs-facts">' +
          '<div><dt>My role then</dt><dd>Technical Project Manager, Digital Transformation, at the Office of the Vice President, Nigeria, from October 2024 to May 2025. I co-led the design of a national food security tracking dashboard, aligned reporting requirements across 7+ government institutions, defined KPIs, indicators and data relationships, documented data governance rules and supported user acceptance testing.</dd></div>' +
          '<div><dt>My role here</dt><dd>Product, data and build. I researched and checked every public source, defined the indicators and rules, designed the views and built the prototype.</dd></div>' +
          '<div><dt>This prototype</dt><dd>Prototype with a fictional brand and sample data. Granary is not the government dashboard and does not reproduce its screens, documents or data. Public figures come from the sources listed, and everything else is labelled sample or simulated.</dd></div>' +
        '</dl></section>' +

      '<section class="cs-sec" aria-labelledby="cs-prob-h"><h2 class="cs-h" id="cs-prob-h">The data exists. The whole picture rarely arrives in time.</h2>' +
        '<ol class="cs-problems">' +
          '<li><b>Scattered.</b> Need, harvests, prices, weather, floods and programmes are measured by different institutions, on different cycles, in different formats.</li>' +
          '<li><b>Late or missing.</b> When a state office or agency reports late, the gap is invisible, and decisions get made on last month\'s picture.</li>' +
          '<li><b>Data, not decisions.</b> Dashboards show charts, but a minister needs to know what to do: hold exports, release grain, send assistance, advise farmers.</li>' +
        '</ol></section>' +

      '<section class="cs-sec" aria-labelledby="cs-who-h"><h2 class="cs-h" id="cs-who-h">Five kinds of user, one set of numbers.</h2>' +
        '<div class="cs-who">' + ROLES_FOR.map(([t, d]) => '<div class="glass"><h3>' + t + '</h3><p>' + d + '</p></div>').join('') + '</div>' +
        '<p class="cs-p muted small">Switch roles with "View as" in the top bar: the overview\'s decisions change, the data does not.</p></section>' +

      '<section class="cs-sec" aria-labelledby="cs-built-h"><h2 class="cs-h" id="cs-built-h">What I built.</h2>' +
        '<div class="cs-modules">' + MODULES.map(([id, t, d]) => '<a class="cs-mod glass" href="#' + id + (id === 'state' ? '/KN' : '') + '"><span class="cs-ico">' + icon(id) + '</span><span><b>' + t + '</b><span>' + d + '</span></span></a>').join('') + '</div>' +
        '<p class="cs-p muted small">Underneath: 42 indicators from 8 public sources, engines for supply, risk, trade, planting, scenarios and alerts with 46 automated tests, and a seeded live feed. See the <a href="#design-system">design system</a>.</p></section>' +

      '<section class="cs-sec" aria-labelledby="cs-dec-h"><h2 class="cs-h" id="cs-dec-h">The decisions that shaped it, and what they cost.</h2>' +
        '<div class="cs-decisions">' + DECISIONS.map(([t, why, cost], i) => '<details class="cs-dec glass"' + (i < 2 ? ' open' : '') + '><summary><span class="cs-n" aria-hidden="true">' + (i + 1) + '</span>' + A.esc(t) + '</summary><p>' + A.esc(why) + '</p><p class="cs-cost"><b>Trade-off.</b> ' + A.esc(cost) + '</p></details>').join('') + '</div></section>' +

      '<section class="cs-sec" aria-labelledby="cs-res-h"><h2 class="cs-h" id="cs-res-h">What the original work achieved.</h2>' +
        '<ul class="cs-results">' +
          '<li><b>100+ users across 22 states</b> used the national food security tracking dashboard I co-led the design of.</li>' +
          '<li><b>7+ government institutions</b> aligned on reporting requirements, with shared KPIs, indicators and data relationships.</li>' +
          '<li><b>Data governance documented</b> for indicator definitions, data sources and access, and user acceptance testing supported with institutional users before rollout.</li>' +
        '</ul>' +
        '<p class="cs-p muted">Granary itself is a prototype. It has not been used by government or tested with real users, so it has no usage numbers.</p></section>' +

      '<section class="cs-sec" aria-labelledby="cs-next-h"><h2 class="cs-h" id="cs-next-h">What I\'d do next.</h2>' +
        '<ul class="cs-next">' +
          '<li><b>Connect live feeds</b> where licences allow, starting with prices and rainfall, and keep the simulated feed for training.</li>' +
          '<li><b>Add LGA-level coverage nationally</b>, so state teams can target help below the state average.</li>' +
          '<li><b>Test the decision tools with real users</b>: does the export watch change the conversation, and do state teams trust the planting windows?</li>' +
          '<li><b>Put access control behind the roles</b>, and agree data health reporting with each institution before it goes live.</li>' +
        '</ul></section>' +

      '<footer class="cs-foot"><a class="btn" href="../"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3.5L5.5 8l4.5 4.5"/></svg>Back to the portfolio</a><span class="muted small">Prototype with a fictional brand and sample data.</span></footer>' +
      '</article>';
    demo(el.querySelector('#cs-demo'));
  }

  A.register('case-study', { render });
})(window);
