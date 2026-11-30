#!/usr/bin/env node
/* Runs the shared engine tests in Node. Usage: node food-security/tests/run-node.js */
'use strict';
const fs = require('fs'), path = require('path');
const E = {
  C: require('../js/engine/core.js'), B: require('../js/engine/balance.js'), R: require('../js/engine/risk.js'),
  T: require('../js/engine/trade.js'), P: require('../js/engine/planting.js'), S: require('../js/engine/scenario.js'), Sim: require('../js/engine/sim.js'), AL: require('../js/engine/alerts.js'), Q: require('../js/engine/quality.js'), TR: require('../js/engine/trend.js'),
};
const DATA = path.join(__dirname, '..', 'data');
const D = Object.fromEntries(Object.entries(E.C.FILES).map(([k, f]) => [k, JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8'))]));
const { tests } = require('./engine.tests.js');
let failed = 0;
tests.forEach((t) => {
  try { const d = t.fn(D, E); console.log('ok   ' + t.name + (d ? '  (' + d + ')' : '')); }
  catch (e) { failed++; console.log('FAIL ' + t.name + '\n     ' + e.message); }
});
console.log(failed ? '\n' + failed + ' of ' + tests.length + ' tests failed.' : '\nAll ' + tests.length + ' tests passed.');
process.exit(failed ? 1 : 0);
