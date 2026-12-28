'use strict';
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const { token, hash, hashPass, checkPass, same, box } = require('./crypto'), Strava = require('./strava');
const PUB = path.join(__dirname, '..', 'public'), VERSION = require('../package.json').version, CONSENT = '2026-12', DAY = 864e5;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json' };
const PAGES = { '/': 'index.html', '/entrar': 'entrar.html', '/nueva-clave': 'nueva-clave.html', '/cuenta': 'cuenta.html', '/privacidad': 'privacidad.html' };
const DOC = /^(settings\/main|races\/[\w-]{1,40}|breaks\/[\w-]{1,40}|(days|weeks)\/\d{4}-\d\d-\d\d)$/;
class Fail extends Error { constructor(status, code, msg) { super(msg || code); this.status = status; this.code = code; } }

// cfg: {baseUrl, secret, signup:'open'|'invite'|'closed', invite, stravaId, stravaSecret, stravaMax, stravaVerify, trustProxy, legal:{name,email}, mail(to,subject,text)|null, fetch, log}
module.exports = function (db, cfg) {
  const log = cfg.log || (() => {}), secure = cfg.baseUrl.startsWith('https://'), origin = new URL(cfg.baseUrl).origin, CK = secure ? '__Host-fondo' : 'fondo';
  const strava = Strava({ db, box: box(cfg.secret), id: cfg.stravaId, secret: cfg.stravaSecret, max: cfg.stravaMax || 1, fetch: cfg.fetch || fetch });
  const S = {}; const q = (sql) => S[sql] || (S[sql] = db.prepare(sql));

  const files = new Map();
  for (const f of fs.readdirSync(PUB)) { const p = path.join(PUB, f); if (!fs.statSync(p).isFile()) continue; let b = fs.readFileSync(p); if (f.endsWith('.html')) b = Buffer.from(b.toString().replaceAll('{{LEGAL_NAME}}', esc(cfg.legal && cfg.legal.name || 'la persona que administra esta web')).replaceAll('{{LEGAL_EMAIL}}', esc(cfg.legal && cfg.legal.email || 'pendiente de configurar'))); files.set('/' + f, { b, t: TYPES[path.extname(f)] || 'application/octet-stream', e: '"' + hash(b.toString('base64')).slice(0, 20) + '"' }); }
  function esc(s) { return String(s).replace(/[&<>"]/g, x => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[x]); }

  /* límites de intentos, en memoria */
  const hits = new Map();
  function limit(key, max, ms) { const t = Date.now(), h = hits.get(key); if (!h || h.until < t) { hits.set(key, { n: 1, until: t + ms }); return; } if (++h.n > max) throw new Fail(429, 'rate_limited', 'Demasiados intentos. Espera unos minutos.'); }
  const sweep = setInterval(() => { const t = Date.now(); for (const [k, h] of hits) if (h.until < t) hits.delete(k); q('DELETE FROM sessions WHERE expires<?').run(t); q('DELETE FROM tokens WHERE expires<?').run(t); strava.purge(); }, 6e5); sweep.unref();
  const ip = req => (cfg.trustProxy && String(req.headers['x-forwarded-for'] || '').split(',').pop().trim()) || req.socket.remoteAddress || '?';

  const cookie = (req) => { for (const p of String(req.headers.cookie || '').split(';')) { const i = p.indexOf('='); if (p.slice(0, i).trim() === CK) return p.slice(i + 1).trim(); } return ''; };
  function who(req) { const c = cookie(req); if (!c) return null; return q('SELECT u.id,u.email,u.pass,s.hash sid FROM sessions s JOIN users u ON u.id=s.user WHERE s.hash=? AND s.expires>?').get(hash(c), Date.now()) || null; }
  function login(res, user) { const t = token(); q('INSERT INTO sessions(hash,user,expires) VALUES(?,?,?)').run(hash(t), user, Date.now() + 90 * DAY); res.setHeader('set-cookie', CK + '=' + t + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + 90 * 86400 + (secure ? '; Secure' : '')); }
  const clear = res => res.setHeader('set-cookie', CK + '=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0' + (secure ? '; Secure' : ''));
  function oneTime(kind, user, ms) { const t = token(); q('INSERT INTO tokens(hash,kind,user,expires) VALUES(?,?,?,?)').run(hash(t), kind, user, Date.now() + ms); return t; }
  function redeem(kind, t) { const r = q('DELETE FROM tokens WHERE hash=? AND kind=? RETURNING user,expires').get(hash(t || ''), kind); return r && r.expires > Date.now() ? r.user : null; }

  async function read(req, max) {
    if (!/^application\/json/.test(req.headers['content-type'] || '')) throw new Fail(415, 'bad_type');
    const parts = []; let n = 0; for await (const c of req) { n += c.length; if (n > max) throw new Fail(413, 'too_big', 'Es demasiado grande.'); parts.push(c); }
    let j; try { j = JSON.parse(Buffer.concat(parts).toString()); } catch { throw new Fail(400, 'bad_json'); }
    if (!j || typeof j !== 'object' || Array.isArray(j)) throw new Fail(400, 'bad_json'); return j;
  }
  const mailOf = e => { const m = String(e || '').trim().toLowerCase(); if (m.length > 200 || !/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(m)) throw new Fail(400, 'bad_email', 'Revisa el correo.'); return m; };
  const passOf = p => { if (typeof p !== 'string' || p.length < 10) throw new Fail(400, 'weak_password', 'La contraseña necesita al menos 10 caracteres.'); if (p.length > 200) throw new Fail(400, 'weak_password', 'La contraseña es demasiado larga.'); return p; };
  const runRow = r => ({ id: r.id, start: r.start, ...JSON.parse(r.json) });
  function runOf(b) {
    const num = (v, a, z) => { v = Number(v); if (!Number.isFinite(v) || v < a || v > z) throw new Fail(400, 'bad_run', 'Revisa la distancia y el tiempo.'); return Math.round(v * 10) / 10; };
    if (typeof b.start !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$/.test(b.start) || Number.isNaN(Date.parse(b.start + 'Z')) || Date.parse(b.start + 'Z') > Date.now() + 2 * DAY) throw new Fail(400, 'bad_run', 'Revisa la fecha.');
    const m = num(b.m, 100, 400000), mov = num(b.mov, 30, 400000), ela = num(b.ela || b.mov, mov, 900000); if (mov / (m / 1000) < 120) throw new Fail(400, 'bad_run', 'Ese ritmo no es posible. Revisa la distancia y el tiempo.');
    const laps = (Array.isArray(b.laps) ? b.laps : []).slice(0, 300).map(l => [num(l[0], 0, 100000), num(l[1], 0, 100000), l[2] ? num(l[2], 25, 250) : 0]);
    return { start: b.start, json: JSON.stringify({ name: String(b.name || 'Carrera').slice(0, 100), m, mov, ela, laps }) };
  }

  /* rutas: [método, patrón, necesita sesión, función] */
  const R = [
    ['GET', /^\/healthz$/, 0, () => { q('SELECT 1').get(); return { ok: true }; }],
    ['GET', /^\/api\/version$/, 0, () => ({ version: VERSION })],
    ['GET', /^\/api\/config$/, 0, () => ({ signup: cfg.signup, mail: !!cfg.mail })],
    ['POST', /^\/api\/signup$/, 0, async ({ req, res }) => {
      limit('new:' + ip(req), 10, 36e5); const b = await read(req, 4096);
      if (cfg.signup === 'closed') throw new Fail(403, 'closed', 'Ahora mismo no se admiten cuentas nuevas.');
      if (cfg.signup === 'invite' && !same(String(b.code || '').trim(), cfg.invite)) throw new Fail(403, 'bad_code', 'Ese código de invitación no es válido.');
      const email = mailOf(b.email), pass = passOf(b.password); if (b.consent !== true) throw new Fail(400, 'consent', 'Para crear la cuenta tienes que aceptar la privacidad.');
      if (q('SELECT 1 FROM users WHERE email=?').get(email)) throw new Fail(409, 'exists', 'Ya hay una cuenta con ese correo. Entra con ella.');
      const h = await hashPass(pass), t = Date.now(); let id;
      try { id = q('INSERT INTO users(email,pass,created,consent_at,consent_v) VALUES(?,?,?,?,?)').run(email, h, t, t, CONSENT).lastInsertRowid; } catch { throw new Fail(409, 'exists', 'Ya hay una cuenta con ese correo. Entra con ella.'); }
      login(res, id); return { ok: true };
    }],
    ['POST', /^\/api\/login$/, 0, async ({ req, res }) => {
      const b = await read(req, 4096), email = String(b.email || '').trim().toLowerCase().slice(0, 200); limit('in:' + ip(req), 30, 9e5); limit('acc:' + email, 10, 9e5);
      const u = q('SELECT id,pass FROM users WHERE email=?').get(email); if (!await checkPass(String(b.password || '').slice(0, 200), u && u.pass)) throw new Fail(401, 'bad_login', 'El correo o la contraseña no son correctos.');
      hits.delete('acc:' + email); login(res, u.id); return { ok: true };
    }],
    ['POST', /^\/api\/logout$/, 1, ({ user, res }) => { q('DELETE FROM sessions WHERE hash=?').run(user.sid); clear(res); return { ok: true }; }],
    ['POST', /^\/api\/forgot$/, 0, async ({ req }) => {
      limit('fg:' + ip(req), 5, 36e5); if (!cfg.mail) throw new Fail(503, 'no_mail', 'Todavía no se envían correos. Pide un enlace nuevo a quien administra la web.');
      const email = mailOf((await read(req, 4096)).email); limit('fgm:' + email, 3, 36e5); const u = q('SELECT id FROM users WHERE email=?').get(email);
      if (u) cfg.mail(email, 'Cambia tu contraseña de Fondo', 'Abre este enlace para elegir una contraseña nueva. Caduca en una hora.\n\n' + cfg.baseUrl + '/nueva-clave#' + oneTime('reset', u.id, 36e5) + '\n\nSi no lo has pedido, ignora este correo.').catch(e => log('correo', e.message));
      return { ok: true };
    }],
    ['POST', /^\/api\/reset$/, 0, async ({ req, res }) => {
      limit('rs:' + ip(req), 20, 36e5); const b = await read(req, 4096), p = passOf(b.password), id = redeem('reset', b.token); if (!id) throw new Fail(400, 'bad_token', 'Este enlace ha caducado o ya se usó. Pide otro.');
      q('UPDATE users SET pass=? WHERE id=?').run(await hashPass(p), id); q('DELETE FROM sessions WHERE user=?').run(id); q('DELETE FROM tokens WHERE user=?').run(id); login(res, id); return { ok: true };
    }],
    ['GET', /^\/api\/me$/, 1, ({ user }) => ({ email: user.email, version: VERSION, strava: { available: strava.enabled, connected: strava.connected(user.id), full: strava.full(user.id) } })],
    ['POST', /^\/api\/password$/, 1, async ({ req, res, user }) => {
      limit('pw:' + user.id, 10, 9e5); const b = await read(req, 4096), p = passOf(b.password); if (!await checkPass(b.old, user.pass)) throw new Fail(403, 'bad_login', 'La contraseña actual no es correcta.');
      q('UPDATE users SET pass=? WHERE id=?').run(await hashPass(p), user.id); q('DELETE FROM sessions WHERE user=?').run(user.id); login(res, user.id); return { ok: true };
    }],
    ['POST', /^\/api\/delete-account$/, 1, async ({ req, res, user }) => {
      limit('pw:' + user.id, 10, 9e5); const b = await read(req, 4096); if (!await checkPass(b.password, user.pass)) throw new Fail(403, 'bad_login', 'La contraseña no es correcta.');
      await strava.disconnect(user.id); q('DELETE FROM users WHERE id=?').run(user.id); clear(res); return { ok: true };
    }],
    ['GET', /^\/api\/export$/, 1, ({ user, res }) => { res.setHeader('content-disposition', 'attachment; filename="fondo-mis-datos.json"'); return { exportado: new Date().toISOString(), correo: user.email, plan: docs(user.id), salidas: runs(user.id) }; }],
    ['GET', /^\/api\/docs$/, 1, ({ user }) => ({ docs: docs(user.id) })],
    ['PUT', /^\/api\/docs\/(.+)$/, 1, async ({ req, user, m }) => {
      if (!DOC.test(m[1])) throw new Fail(400, 'bad_path'); limit('w:' + user.id, 600, 6e5); const j = JSON.stringify(await read(req, 8192));
      if (q('SELECT count(*) n FROM docs WHERE user=?').get(user.id).n >= 5000) throw new Fail(413, 'quota_exceeded', 'No queda espacio para guardar.');
      q('INSERT INTO docs(user,path,json,updated) VALUES(?,?,?,?) ON CONFLICT(user,path) DO UPDATE SET json=excluded.json,updated=excluded.updated').run(user.id, m[1], j, Date.now()); return { ok: true };
    }],
    ['DELETE', /^\/api\/docs\/(.+)$/, 1, ({ user, m }) => { if (!DOC.test(m[1])) throw new Fail(400, 'bad_path'); q('DELETE FROM docs WHERE user=? AND path=?').run(user.id, m[1]); return { ok: true }; }],
    ['GET', /^\/api\/runs$/, 1, ({ user }) => ({ runs: runs(user.id) })],
    ['POST', /^\/api\/runs$/, 1, async ({ req, user }) => {
      limit('r:' + user.id, 1000, 36e5); const r = runOf(await read(req, 65536)); if (q('SELECT count(*) n FROM runs WHERE user=?').get(user.id).n >= 5000) throw new Fail(413, 'quota_exceeded', 'No queda espacio para guardar.');
      if (q('SELECT 1 FROM runs WHERE user=? AND start=?').get(user.id, r.start)) throw new Fail(409, 'exists', 'Esa salida ya estaba.');
      const id = 'm' + token().slice(0, 16); q('INSERT INTO runs(id,user,start,json) VALUES(?,?,?,?)').run(id, user.id, r.start, r.json); return { id };
    }],
    ['DELETE', /^\/api\/runs\/(m[\w-]{16})$/, 1, ({ user, m }) => { q('DELETE FROM runs WHERE id=? AND user=?').run(m[1], user.id); return { ok: true }; }],
    ['GET', /^\/api\/strava\/list$/, 1, async ({ user, u }) => { const a = u.searchParams.get('from') || '', b = u.searchParams.get('to') || ''; if (!/^\d{4}-\d\d-\d\d$/.test(a) || (b && !/^\d{4}-\d\d-\d\d$/.test(b))) throw new Fail(400, 'bad_range'); const r = await strava.list(user.id, a, b, u.searchParams.has('force')); return { activities: r.data, at: r.at, stale: r.stale }; }],
    ['GET', /^\/api\/strava\/zones$/, 1, async ({ user }) => (await strava.zones(user.id)).data],
    ['GET', /^\/api\/strava\/gear$/, 1, async ({ user }) => (await strava.gear(user.id)).data],
    ['GET', /^\/api\/strava\/activity\/(\d{1,20})$/, 1, async ({ user, m }) => (await strava.activity(user.id, m[1])).data],
    ['POST', /^\/api\/strava\/disconnect$/, 1, async ({ user }) => { await strava.disconnect(user.id); return { ok: true }; }],
    ['GET', /^\/strava\/conectar$/, 1, ({ res, user }) => { if (!strava.enabled) return go(res, '/cuenta?strava=off'); if (strava.full(user.id)) return go(res, '/cuenta?strava=full'); go(res, strava.url(cfg.baseUrl + '/strava/vuelta', oneTime('strava', user.id, 6e5))); }],
    ['GET', /^\/strava\/vuelta$/, 1, async ({ res, user, u }) => {
      const p = u.searchParams; if (redeem('strava', p.get('state')) !== user.id) return go(res, '/cuenta?strava=error'); if (p.get('error') || !p.get('code')) return go(res, '/cuenta?strava=denied');
      try { await strava.connect(user.id, p.get('code'), p.get('scope') || ''); go(res, '/cuenta?strava=ok'); } catch (e) { log('strava', e.code || e.message); go(res, '/cuenta?strava=' + (['scope', 'taken', 'full'].includes(e.code) ? e.code : 'error')); }
    }],
    ['GET', /^\/strava\/avisos$/, 0, ({ u }) => { const p = u.searchParams; if (!cfg.stravaVerify || !same(p.get('hub.verify_token') || '', cfg.stravaVerify)) throw new Fail(403, 'forbidden'); return { 'hub.challenge': p.get('hub.challenge') }; }],
    ['POST', /^\/strava\/avisos$/, 0, async ({ req }) => { const b = await read(req, 8192); limit('hook:' + String(b.owner_id).slice(0, 20), 60, 6e5); strava.event(b).catch(e => log('aviso', e.message)); return { ok: true }; }, 'open']
  ];
  const docs = id => Object.fromEntries(q('SELECT path,json FROM docs WHERE user=? ORDER BY path').all(id).map(r => [r.path, JSON.parse(r.json)]));
  const runs = id => q('SELECT id,start,json FROM runs WHERE user=? ORDER BY start DESC').all(id).map(runRow);
  const go = (res, to) => { res.writeHead(302, { location: to }); res.end(); };

  async function handle(req, res) {
    const u = new URL(req.url, 'http://x'); let p; try { p = decodeURIComponent(u.pathname); } catch { p = '/404'; }
    res.setHeader('x-content-type-options', 'nosniff'); res.setHeader('referrer-policy', 'same-origin'); res.setHeader('permissions-policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('content-security-policy', "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'self'; manifest-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'");
    if (secure) res.setHeader('strict-transport-security', 'max-age=31536000');
    try {
      const get = req.method === 'GET' || req.method === 'HEAD', f = get && files.get('/' + (PAGES[p] || p.slice(1)));
      if (f) {
        if ((p === '/' || p === '/cuenta') && !who(req)) return go(res, '/entrar');
        res.setHeader('etag', f.e); res.setHeader('cache-control', p.endsWith('.woff2') ? 'public, max-age=31536000' : 'no-cache');            // siempre la última versión
        if (req.headers['if-none-match'] === f.e) { res.writeHead(304); return res.end(); }
        res.writeHead(200, { 'content-type': f.t, 'content-length': f.b.length }); return res.end(req.method === 'HEAD' ? undefined : f.b);
      }
      for (const [method, re, auth, fn, open] of R) {
        const m = method === req.method && re.exec(p); if (!m) continue;
        if (method !== 'GET' && !open && req.headers.origin && req.headers.origin !== origin) throw new Fail(403, 'bad_origin');
        if (method !== 'GET' && !open && req.headers['sec-fetch-site'] && !['same-origin', 'none'].includes(req.headers['sec-fetch-site'])) throw new Fail(403, 'bad_origin');
        const user = auth ? who(req) : null; if (auth && !user) { if (p.startsWith('/strava/')) return go(res, '/entrar'); throw new Fail(401, 'signed_out', 'Vuelve a entrar en tu cuenta.'); }
        const out = await fn({ req, res, u, m, user }); if (res.writableEnded) return;
        res.setHeader('cache-control', 'no-store'); res.writeHead(200, { 'content-type': TYPES['.json'] }); return res.end(JSON.stringify(out));
      }
      throw new Fail(404, 'not_found', 'Esta página no existe.');
    } catch (e) {
      if (res.headersSent) return res.destroy();
      const st = e.status || (e instanceof Strava.StravaError ? 502 : 500); if (st === 500) log('error', req.method + ' ' + p, e.stack);
      if (st === 413) res.setHeader('connection', 'close');
      res.setHeader('cache-control', 'no-store'); res.writeHead(st, { 'content-type': TYPES['.json'] }); res.end(JSON.stringify({ error: e.code && st !== 500 ? e.code : 'server', message: e.status ? e.message : 'Algo ha fallado. Vuelve a intentarlo.' }));
    }
  }
  const server = http.createServer(handle); server.requestTimeout = 30000; server.headersTimeout = 15000; server.on('close', () => clearInterval(sweep));
  return { server, resetLink: email => { const u = q('SELECT id FROM users WHERE email=?').get(String(email).trim().toLowerCase()); return u ? cfg.baseUrl + '/nueva-clave#' + oneTime('reset', u.id, DAY) : null; } };
};
