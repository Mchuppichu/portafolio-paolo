'use strict';
// Strava: autorización, lectura con caché corta y borrado. Solo se muestran a cada persona sus propios datos.
const API = 'https://www.strava.com/api/v3', SCOPE = 'read,activity:read_all,profile:read_all';
const MIN = 6e4, DAY = 864e5, KEEP = 6 * DAY;                                       // las condiciones de Strava no permiten guardar copias más de 7 días
class StravaError extends Error { constructor(code) { super(code); this.code = code; } }

module.exports = function ({ db, box, id, secret, max, fetch }) {
  const q = {
    get: db.prepare('SELECT * FROM strava WHERE user=?'), byAthlete: db.prepare('SELECT user FROM strava WHERE athlete=?'), n: db.prepare('SELECT count(*) n FROM strava'),
    put: db.prepare('INSERT INTO strava(user,athlete,tokens,connected) VALUES(?,?,?,?) ON CONFLICT(user) DO UPDATE SET athlete=excluded.athlete,tokens=excluded.tokens'),
    tok: db.prepare('UPDATE strava SET tokens=? WHERE user=?'), del: db.prepare('DELETE FROM strava WHERE user=?'),
    cget: db.prepare('SELECT json,at FROM cache WHERE user=? AND key=?'), cput: db.prepare('INSERT INTO cache(user,key,json,at) VALUES(?,?,?,?) ON CONFLICT(user,key) DO UPDATE SET json=excluded.json,at=excluded.at'),
    cdel: db.prepare('DELETE FROM cache WHERE user=?'), old: db.prepare('DELETE FROM cache WHERE at<?')
  };
  const busy = new Map();
  const enabled = !!(id && secret);
  async function call(url, opt) { try { return await fetch(url, { ...opt, signal: AbortSignal.timeout(15000) }); } catch { throw new StravaError('unavailable'); } }
  async function grant(body) {
    const r = await call('https://www.strava.com/oauth/token', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ client_id: id, client_secret: secret, ...body }) });
    if (r.status === 400 || r.status === 401) throw new StravaError('needs_reauth'); if (!r.ok) throw new StravaError('unavailable');
    return r.json();
  }
  const pack = j => ({ a: j.access_token, r: j.refresh_token, e: j.expires_at });
  function access(user) {                                                            // una sola renovación a la vez por persona
    const row = q.get.get(user); if (!row) throw new StravaError('server_not_connected');
    const t = box.open(row.tokens); if (t.e * 1000 > Date.now() + 5 * MIN) return t.a;
    if (!busy.has(user)) busy.set(user, grant({ grant_type: 'refresh_token', refresh_token: t.r }).then(j => { q.tok.run(box.seal(pack(j)), user); return j.access_token; }).finally(() => busy.delete(user)));
    return busy.get(user);
  }
  async function get(user, path) {
    const r = await call(API + path, { headers: { authorization: 'Bearer ' + await access(user) } });
    if (r.status === 401) throw new StravaError('needs_reauth'); if (r.status === 429) throw new StravaError('rate_limited'); if (r.status === 404) throw new StravaError('not_found'); if (!r.ok) throw new StravaError('unavailable');
    return r.json();
  }
  async function cached(user, key, ttl, fn) {
    if (!q.get.get(user)) throw new StravaError('server_not_connected');
    const c = q.cget.get(user, key); if (c && Date.now() - c.at < ttl) return { data: JSON.parse(c.json), at: c.at };
    try { const data = await fn(), at = Date.now(); if (q.get.get(user)) q.cput.run(user, key, JSON.stringify(data), at); return { data, at }; }
    catch (e) { if (c && Date.now() - c.at < KEEP && ['rate_limited', 'unavailable'].includes(e.code)) return { data: JSON.parse(c.json), at: c.at, stale: true }; throw e; }
  }
  const EFF = { '5k': 'Fastest5k', '10k': 'Fastest10k', 'half-marathon': 'FastestHalfMarathon' };
  return {
    enabled, StravaError,
    full: user => !q.get.get(user) && q.n.get().n >= max,
    connected: user => !!q.get.get(user),
    url: (redirect, state) => 'https://www.strava.com/oauth/authorize?' + new URLSearchParams({ client_id: id, redirect_uri: redirect, response_type: 'code', approval_prompt: 'auto', scope: SCOPE, state }),
    async connect(user, code, scope) {
      if (!String(scope).split(',').some(s => s.startsWith('activity:read'))) throw new StravaError('scope');
      const j = await grant({ code, grant_type: 'authorization_code' }), who = String(j.athlete.id), o = q.byAthlete.get(who);
      if (o && o.user !== user) throw new StravaError('taken');
      if (this.full(user)) throw new StravaError('full');
      q.cdel.run(user); q.put.run(user, who, box.seal(pack(j)), Date.now());
    },
    async disconnect(user) {
      const row = q.get.get(user); if (!row) return;
      try { await call('https://www.strava.com/oauth/deauthorize', { method: 'POST', headers: { authorization: 'Bearer ' + await access(user) } }); } catch { /* si Strava no responde, aquí se borra igualmente */ }
      q.del.run(user); q.cdel.run(user);
    },
    async event(ev) {                                                                // avisos de Strava: no vienen firmados, así que se comprueban
      const o = ev && q.byAthlete.get(String(ev.owner_id)); if (!o) return;
      if (ev.object_type === 'athlete') { try { await get(o.user, '/athlete'); } catch (e) { if (e.code === 'needs_reauth') { q.del.run(o.user); q.cdel.run(o.user); } } }
      else db.prepare("UPDATE cache SET at=min(at,?) WHERE user=? AND (key LIKE 'list:%' OR key=?)").run(Date.now() - 11 * MIN, o.user, 'act:' + ev.object_id);
    },
    purge: () => q.old.run(Date.now() - KEEP),
    list: (user, from, to, force) => cached(user, 'list:' + from + ':' + to, force ? MIN : 10 * MIN, async () => {
      const out = [], a = Date.parse(from + 'T00:00:00Z') / 1000 - 86400, b = to ? Date.parse(to + 'T00:00:00Z') / 1000 + 2 * 86400 : 0;
      for (let p = 1; p <= 5; p++) { const l = await get(user, '/athlete/activities?per_page=200&page=' + p + '&after=' + a + (b ? '&before=' + b : '')); out.push(...l); if (l.length < 200) break; }
      return out.map(x => ({ id: String(x.id), name: x.name, sport_type: x.sport_type, start_local: String(x.start_date_local).slice(0, 19), gear_id: x.gear_id || null, summary: { distance: x.distance, moving_time: x.moving_time, elapsed_time: x.elapsed_time, ...(x.suffer_score != null ? { relative_effort: x.suffer_score } : {}) } })).filter(x => x.start_local.slice(0, 10) >= from && (!to || x.start_local.slice(0, 10) <= to));
    }),
    zones: user => cached(user, 'zones', DAY, async () => { const z = await get(user, '/athlete/zones'); return { heart_rate_zones: ((z.heart_rate || {}).zones || []).map((x, i) => ({ zone: i + 1, min: x.min, max: x.max })) }; }),
    gear: user => cached(user, 'gear', DAY / 4, async () => { const a = await get(user, '/athlete'); return { gear: (a.shoes || []).map(s => ({ gear_id: { id: s.id }, name: s.name, retired: !!s.retired, total_distance: s.distance })) }; }),
    activity: (user, act) => cached(user, 'act:' + act, KEEP, async () => { const a = await get(user, '/activities/' + act); return { laps: (a.laps || []).map(l => ({ distance: l.distance, moving_time: l.moving_time, elapsed_time: l.elapsed_time, avg_hr: l.average_heartrate || null })), best_efforts: (a.best_efforts || []).filter(b => EFF[String(b.name).toLowerCase()]).map(b => ({ type_value: EFF[String(b.name).toLowerCase()], value: b.elapsed_time })) }; })
  };
};
module.exports.StravaError = StravaError;
