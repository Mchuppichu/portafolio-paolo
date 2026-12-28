'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), E = require('../public/engine.js');
test('el plan arranca donde está cada persona', () => {
  for (const base of [6, 10, 16, 25, 40, 60, 90]) for (const m of [5000, 10000, 21097.5, 42195]) for (const wk of [4, 9, 16]) for (const ramp of ['low', 'mid', 'high']) {
    const c = { start: '2026-12-28', baseKm: base, peakKm: Math.round(base * 1.4), longKm: Math.max(2, Math.round(base * 0.35)), runDays: base < 20 ? [2, 4, 7] : base < 50 ? [1, 2, 4, 7] : [1, 2, 3, 4, 6, 7], longDay: 7, qDays: [2, 4], gymDays: [1], mark: { m: 5000, sec: 1700 }, ramp }, r = { id: 'a', name: 'R', date: E.add('2026-12-27', wk * 7), m, prio: 'A' }, P = E.build(c, [r], {}, { today: c.start });
    if (!P.weeks[0].days.includes(r.date) && P.weeks[0].phase !== 'taper') assert.ok(P.weeks[0].km <= base * 1.25 + 1.5, base + ' km → ' + P.weeks[0].km);
    assert.equal(P.byDate[r.date].kind, 'race'); for (const w of Object.values(P.byDate)) { assert.ok(Number.isFinite(w.km) && w.km >= 0); if (w.km) assert.ok(!/undefined|NaN/.test(E.watch(w) + w.title)); }
  }
});
test('la tirada larga no da saltos', () => { const c = { start: '2026-12-28', baseKm: 40, peakKm: 60, longKm: 14, runDays: [2, 4, 6, 7], longDay: 7, qDays: [2], gymDays: [], mark: { m: 10000, sec: 2700 }, ramp: 'high' }, P = E.build(c, [{ id: 'a', name: 'R', date: '2027-04-18', m: 42195, prio: 'A' }], {}, { today: c.start }); let max = 14; for (const d of Object.keys(P.byDate).sort()) { const w = P.byDate[d]; if (w.kind === 'long') { assert.ok(w.km <= max * 1.1 + .5, d); max = Math.max(max, w.km); } } });
