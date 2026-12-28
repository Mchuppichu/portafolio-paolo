'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), { open } = require('../server/db'), make = require('../server/app');
const calls = []; let mode = 'ok';
const reply = (s, j) => ({ ok: s < 400, status: s, json: async () => j });
async function fake(url, opt = {}) {
  calls.push(url); if (mode === 'down') throw new Error('red'); if (mode === '401' && !url.includes('/oauth/')) return reply(401, {}); if (mode === '429' && !url.includes('/oauth/')) return reply(429, {});
  if (url.endsWith('/oauth/token')) { const b = JSON.parse(opt.body); if (b.code === 'malo') return reply(400, {}); return reply(200, { access_token: 'acc', refresh_token: 'ref', expires_at: Date.now() / 1000 + (b.grant_type === 'refresh_token' ? 21600 : b.code === 'corto' ? 10 : 21600), athlete: { id: b.code === 'otro' ? 8 : 7 } }); }
  if (url.includes('/athlete/activities')) return reply(200, [{ id: 123, name: 'Mañana', sport_type: 'Run', start_date_local: '2026-12-20T07:00:00Z', distance: 10000, moving_time: 3000, elapsed_time: 3100, suffer_score: 40, gear_id: 'g1' }]);
  if (url.includes('/activities/')) return reply(200, { laps: [{ distance: 1000, moving_time: 300, elapsed_time: 300, average_heartrate: 150 }], best_efforts: [{ name: '5K', elapsed_time: 1400 }, { name: '400m', elapsed_time: 90 }] });
  if (url.endsWith('/athlete/zones')) return reply(200, { heart_rate: { zones: [{ min: 0, max: 120 }, { min: 120, max: -1 }] } });
  if (url.endsWith('/athlete')) return reply(200, { id: 7, shoes: [{ id: 'g1', name: 'Zapa', distance: 500000 }] });
  return reply(200, {});
}
async function up(over = {}) {
  const db = open(':memory:'), mails = [], cfg = { baseUrl: 'http://localhost', secret: 'x'.repeat(40), signup: 'open', stravaId: '1', stravaSecret: 's', stravaMax: 1, stravaVerify: 'verifica', mail: async (...m) => { mails.push(m); }, fetch: fake, ...over };
  const app = make(db, cfg); await new Promise(r => app.server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + app.server.address().port;
  cfg.baseUrl = base;
  const who = () => { let ck = ''; return async (m, p, b, h = {}) => { const r = await fetch(base + p, { method: m, redirect: 'manual', headers: { ...(b !== undefined ? { 'content-type': 'application/json' } : {}), cookie: ck, ...h }, body: b === undefined ? undefined : JSON.stringify(b) }); const c = r.headers.get('set-cookie'); if (c) ck = c.split(';')[0]; const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; } return { s: r.status, j, h: r.headers }; }; };
  return { db, mails, who, app, base, end: () => { app.server.closeAllConnections(); app.server.close(); db.close(); } };
}
const acc = (e, x) => ({ email: e, password: 'contraseña-larga', consent: true, ...x });

test('alta, entrada y salida', async () => {
  const s = await up(), a = s.who();
  assert.equal((await a('GET', '/api/me')).s, 401); assert.equal((await a('GET', '/')).h.get('location'), '/entrar');
  assert.equal((await a('POST', '/api/signup', acc('a@x.es', { consent: false }))).s, 400); assert.equal((await a('POST', '/api/signup', acc('a@x.es', { password: 'corta' }))).s, 400); assert.equal((await a('POST', '/api/signup', acc('nada'))).s, 400);
  const r = await a('POST', '/api/signup', acc(' A@X.es ')); assert.equal(r.s, 200); assert.match(r.h.get('set-cookie'), /HttpOnly; SameSite=Lax/);
  assert.equal((await a('GET', '/api/me')).j.email, 'a@x.es'); assert.equal((await a('GET', '/')).s, 200);
  assert.equal((await s.who()('POST', '/api/signup', acc('a@x.es'))).s, 409);
  await a('POST', '/api/logout', {}); assert.equal((await a('GET', '/api/me')).s, 401);
  assert.equal((await a('POST', '/api/login', { email: 'a@x.es', password: 'otra-cosa-mal' })).s, 401); assert.equal((await a('POST', '/api/login', { email: 'a@x.es', password: 'contraseña-larga' })).s, 200);
  const raw = JSON.stringify([s.db.prepare('SELECT * FROM users').all(), s.db.prepare('SELECT * FROM sessions').all()]); assert.ok(!raw.includes('contraseña-larga')); s.end();
});
test('cada persona ve solo lo suyo', async () => {
  const s = await up(), a = s.who(), b = s.who(); await a('POST', '/api/signup', acc('a@x.es')); await b('POST', '/api/signup', acc('b@x.es'));
  assert.equal((await a('PUT', '/api/docs/settings/main', { baseKm: 40 })).s, 200); await a('PUT', '/api/docs/days/2026-12-25', { note: 'secreto de a' });
  const run = await a('POST', '/api/runs', { start: '2026-12-20T07:00:00', m: 10000, mov: 3000, laps: [[1000, 300, 150]] }); assert.equal(run.s, 200);
  assert.deepEqual((await b('GET', '/api/docs')).j.docs, {}); assert.deepEqual((await b('GET', '/api/runs')).j.runs, []); assert.ok(!JSON.stringify((await b('GET', '/api/export')).j).includes('secreto'));
  await b('DELETE', '/api/docs/days/2026-12-25'); await b('DELETE', '/api/runs/' + run.j.id); await b('PUT', '/api/docs/settings/main', { baseKm: 9 });
  const d = (await a('GET', '/api/docs')).j.docs; assert.equal(d['settings/main'].baseKm, 40); assert.equal(d['days/2026-12-25'].note, 'secreto de a'); assert.equal((await a('GET', '/api/runs')).j.runs.length, 1); s.end();
});
test('rechaza rutas, orígenes y datos raros', async () => {
  const s = await up(), a = s.who(); await a('POST', '/api/signup', acc('a@x.es'));
  for (const p of ['otra/cosa', 'days/hoy', 'races/../x', 'settings/main/x']) assert.notEqual((await a('PUT', '/api/docs/' + p, { a: 1 })).s, 200, p);
  assert.equal((await a('PUT', '/api/docs/settings/main', { a: 1 }, { origin: 'https://malo.es' })).s, 403); assert.equal((await a('PUT', '/api/docs/settings/main', { a: 1 }, { 'sec-fetch-site': 'cross-site' })).s, 403);
  assert.equal((await a('PUT', '/api/docs/settings/main', { a: 'x'.repeat(9000) })).s, 413);
  for (const r of [{ start: 'ayer', m: 5000, mov: 1500 }, { start: '2026-12-20T07:00:00', m: 5000, mov: 100 }, { start: '2026-12-20T07:00:00', m: 'x', mov: 100 }, { start: '2099-12-20T07:00:00', m: 5000, mov: 1500 }]) assert.equal((await a('POST', '/api/runs', r)).s, 400);
  for (const p of ['/server/app.js', '/../package.json', '/%2e%2e/package.json', '/.env', '/%']) assert.equal((await a('GET', p)).s, 404, p); s.end();
});
test('frena los intentos de adivinar contraseñas', async () => { const s = await up(), a = s.who(); await a('POST', '/api/signup', acc('a@x.es')); let last; for (let i = 0; i < 11; i++) last = await a('POST', '/api/login', { email: 'a@x.es', password: 'mal-' + i }); assert.equal(last.s, 429); s.end(); });
test('recuperar contraseña: un solo uso y cierra sesiones', async () => {
  const s = await up(), a = s.who(), b = s.who(); await a('POST', '/api/signup', acc('a@x.es')); assert.equal((await b('POST', '/api/forgot', { email: 'nadie@x.es' })).s, 200); assert.equal(s.mails.length, 0);
  await b('POST', '/api/forgot', { email: 'a@x.es' }); const t = s.mails[0][2].match(/#(\S+)/)[1]; assert.equal((await b('POST', '/api/reset', { token: t, password: 'nueva-contraseña' })).s, 200);
  assert.equal((await a('GET', '/api/me')).s, 401); assert.equal((await b('GET', '/api/me')).s, 200); assert.equal((await b('POST', '/api/reset', { token: t, password: 'nueva-contraseña' })).s, 400); s.end();
});
test('invitación y altas cerradas', async () => { let s = await up({ signup: 'invite', invite: 'corremos26' }); assert.equal((await s.who()('POST', '/api/signup', acc('a@x.es', { code: 'no' }))).s, 403); assert.equal((await s.who()('POST', '/api/signup', acc('a@x.es', { code: 'corremos26' }))).s, 200); s.end(); s = await up({ signup: 'closed' }); assert.equal((await s.who()('POST', '/api/signup', acc('a@x.es'))).s, 403); s.end(); });
test('borrar la cuenta borra todo', async () => { const s = await up(), a = s.who(); await a('POST', '/api/signup', acc('a@x.es')); await a('PUT', '/api/docs/settings/main', { a: 1 }); await a('POST', '/api/runs', { start: '2026-12-20T07:00:00', m: 10000, mov: 3000 }); assert.equal((await a('POST', '/api/delete-account', { password: 'mal' })).s, 403); assert.equal((await a('POST', '/api/delete-account', { password: 'contraseña-larga' })).s, 200); for (const t of ['users', 'sessions', 'docs', 'runs', 'cache', 'strava', 'tokens']) assert.equal(s.db.prepare('SELECT count(*) n FROM ' + t).get().n, 0, t); s.end(); });

async function link(a, code = 'bien', scope = 'read,activity:read_all') { const r = await a('GET', '/strava/conectar'); const st = new URL(r.h.get('location'), 'http://x').searchParams.get('state'); return st ? (await a('GET', '/strava/vuelta?state=' + st + '&code=' + code + '&scope=' + scope)).h.get('location') : r.h.get('location'); }
test('Strava: conectar, leer, caché, plazas y desconectar', async () => {
  mode = 'ok'; const s = await up(), a = s.who(), b = s.who(); await a('POST', '/api/signup', acc('a@x.es')); await b('POST', '/api/signup', acc('b@x.es'));
  assert.equal((await a('GET', '/strava/vuelta?state=falso&code=x&scope=activity:read')).h.get('location'), '/cuenta?strava=error');
  assert.equal(await link(a, 'bien', 'read'), '/cuenta?strava=scope'); assert.equal(await link(a), '/cuenta?strava=ok'); assert.equal(await link(b), '/cuenta?strava=full');
  assert.ok(!JSON.stringify(s.db.prepare('SELECT * FROM strava').all()).includes('"acc"')); assert.ok(!s.db.prepare('SELECT tokens FROM strava').get().tokens.includes('ref'));
  calls.length = 0; const l = await a('GET', '/api/strava/list?from=2026-12-01'); assert.deepEqual(l.j.activities[0], { id: '123', name: 'Mañana', sport_type: 'Run', start_local: '2026-12-20T07:00:00', gear_id: 'g1', summary: { distance: 10000, moving_time: 3000, elapsed_time: 3100, relative_effort: 40 } });
  await a('GET', '/api/strava/list?from=2026-12-01'); assert.equal(calls.length, 1);
  const p = (await a('GET', '/api/strava/activity/123')).j; assert.deepEqual(p.best_efforts, [{ type_value: 'Fastest5k', value: 1400 }]); assert.equal(p.laps[0].avg_hr, 150);
  assert.equal((await a('GET', '/api/strava/gear')).j.gear[0].total_distance, 500000); assert.equal((await a('GET', '/api/strava/zones')).j.heart_rate_zones.length, 2);
  assert.equal((await b('GET', '/api/strava/list?from=2026-12-01')).j.error, 'server_not_connected');
  await a('POST', '/api/strava/disconnect', {}); assert.equal(s.db.prepare('SELECT count(*) n FROM cache').get().n, 0); assert.equal((await a('GET', '/api/me')).j.strava.connected, false); s.end();
});
test('Strava: caídas, límites y permisos retirados', async () => {
  mode = 'ok'; const s = await up({ stravaMax: 5 }), a = s.who(), b = s.who(); await a('POST', '/api/signup', acc('a@x.es')); await b('POST', '/api/signup', acc('b@x.es')); await link(a, 'corto'); assert.equal(await link(b), '/cuenta?strava=taken');
  await Promise.all([a('GET', '/api/strava/list?from=2026-12-01'), a('GET', '/api/strava/gear'), a('GET', '/api/strava/zones')]);
  s.db.exec('UPDATE cache SET at=at-864e5*2'); mode = '429'; assert.equal((await a('GET', '/api/strava/list?from=2026-12-01')).j.stale, true); assert.equal((await a('GET', '/api/strava/activity/9')).j.error, 'rate_limited'); mode = 'down'; assert.equal((await a('GET', '/api/strava/list?from=2026-12-01')).s, 200);
  const hook = { object_type: 'athlete', owner_id: 7, updates: { authorized: 'false' } }, h = s.who(); mode = 'ok'; await h('POST', '/strava/avisos', hook); await new Promise(r => setTimeout(r, 50)); assert.equal((await a('GET', '/api/me')).j.strava.connected, true, 'un aviso falso no desconecta');
  mode = '401'; await h('POST', '/strava/avisos', hook); await new Promise(r => setTimeout(r, 50)); assert.equal((await a('GET', '/api/me')).j.strava.connected, false); mode = 'ok';
  assert.equal((await h('GET', '/strava/avisos?hub.verify_token=verifica&hub.challenge=abc')).j['hub.challenge'], 'abc'); assert.equal((await h('GET', '/strava/avisos?hub.verify_token=mal&hub.challenge=abc')).s, 403); s.end();
});
test('actualizar conserva los datos y deja copia', () => {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), d = fs.mkdtempSync(path.join(os.tmpdir(), 'fondo-')), f = path.join(d, 'fondo.db'), M = require('../server/db').MIGRATIONS;
  let db = open(f); db.prepare("INSERT INTO users(email,pass,created,consent_at,consent_v) VALUES('a','b',1,1,'x')").run(); db.close();
  M.push('ALTER TABLE users ADD COLUMN prueba TEXT'); db = open(f); assert.equal(db.prepare('SELECT email,prueba FROM users').get().email, 'a'); db.close(); M.pop(); assert.equal(fs.readdirSync(path.join(d, 'copias')).length, 1); assert.throws(() => open(f), /más nueva/);
});
