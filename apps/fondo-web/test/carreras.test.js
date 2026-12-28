'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), C = require('../public/carreras.js'), E = require('../public/engine.js');
test('el catálogo está bien escrito', () => {
  const ids = new Set();
  for (const r of C.LISTA) {
    assert.match(r.date, /^20\d\d-\d\d-\d\d$/); assert.equal(E.iso(new Date(r.date + 'T12:00:00')), r.date, r.id); assert.match(r.url, /^https:\/\//); assert.ok(['cat', 'esp', 'eur', 'uk'].includes(r.zona), r.id); assert.ok(['', 'si', 'no', 'espera', 'sorteo', 'pronto'].includes(r.ins), r.id);
    if (r.lim) { assert.match(r.lim, /^20\d\d-\d\d-\d\d$/); assert.ok(r.lim <= r.date, r.id); }
    assert.ok([0, 6].includes(new Date(r.date + 'T12:00:00Z').getUTCDay()) || r.id === 'nassos-2026', r.id + ' no cae en fin de semana');
    for (const m of r.d) { const k = C.clave(r, m); assert.match(k, /^[\w-]{1,40}$/); assert.ok(!ids.has(k), k); ids.add(k); assert.deepEqual([C.ficha(k).m, C.ficha(k).date], [m, r.date]); }
  }
  for (const k of ['nassos-2026', 'mitja-bcn-2027', 'marato-bcn-2027']) assert.ok(C.ficha(k), k + ' lo usan planes guardados');
});
test('el buscador filtra y no enseña carreras pasadas', () => {
  const t = '2027-02-01', all = C.buscar({}, t); assert.ok(all.length > 50 && all.every(x => x.r.date >= t));
  assert.deepEqual(C.buscar({ q: 'maraton barcelona', dist: 'M' }, t).map(x => x.r.id), []);
  assert.deepEqual(C.buscar({ q: 'marató barcelona', dist: 'M' }, t).map(x => x.r.id), ['marato-bcn-2027']);
  assert.ok(C.buscar({ dist: '10', zona: 'cat' }, t).every(x => x.d.every(m => m === 10000) && x.r.zona === 'cat'));
  assert.ok(C.buscar({ abierta: true }, '2027-04-01').every(x => !x.r.lim || x.r.lim >= '2027-04-01'));
});
test('los objetivos son prudentes y van en orden', () => {
  for (const m of [5000, 10000, 20000, 21097.5, 30000, 42195]) for (const semanas of [0, 1, 3, 7, 20, 45]) for (const largo of [3, 9, 16, 30]) for (const pico of [10, 35, 60, 90]) for (const hoy of [m * 0.2, m * 0.45]) {
    const l = C.metas({ m, hoy, semanas, largo, pico }); assert.ok(l.length >= 2 && l.every((x, i) => !i || x.s < l[i - 1].s));
    assert.ok(l[l.length - 1].s >= hoy * 0.965, 'nunca más de un 3 % por debajo de hoy'); if (semanas < 2) assert.ok(l.every(x => x.k !== 'ambicioso'));
  }
  assert.equal(C.nivel(42195, 30, 20), 0); assert.equal(C.nivel(42195, 30, 60), 2); assert.equal(C.nivel(21097.5, 13, 30), 1); assert.equal(C.nivel(10000, 4, 30), 0);
});
