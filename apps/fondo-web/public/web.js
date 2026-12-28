// Edición web: da a app.js lo mismo que tendría dentro de Claude (guardar, leer salidas, descargar), pero contra nuestro servidor.
{
self.FONDO_WEB = true;
const out = () => { location.href = '/entrar'; return new Promise(() => {}); };
async function api(path, opt) {
  let r; try { r = await fetch(path, opt); } catch { throw { code: 'offline', message: 'No hay conexión.' }; }
  const j = await r.json().catch(() => ({})); if (r.status === 401 && j.error === 'signed_out') return out();
  if (!r.ok) throw { code: j.error || 'server', message: j.message || '' }; return j;
}
const send = (m, p, b) => api(p, { method: m, headers: { 'content-type': 'application/json' }, body: b === undefined ? undefined : JSON.stringify(b) });

/* guardado */
let store = null; const subs = new Set(), copy = x => JSON.parse(JSON.stringify(x));
const pull = async () => { store = (await api('/api/docs')).docs; subs.forEach(f => f()); };
const snap = p => ({ id: p.split('/').pop(), exists: p in store, data: () => p in store ? copy(store[p]) : undefined, metadata: { fromCache: false } });
const sub = (make, ok, bad) => { const f = () => ok(make()); subs.add(f); if (store) setTimeout(f); else (sub.first = sub.first || pull()).catch(e => bad && bad(e)); return () => subs.delete(f); };
let writing = 0;
const write = async (p, d) => { writing++; try { await (d === null ? send('DELETE', '/api/docs/' + p) : send('PUT', '/api/docs/' + p, d)); if (store) { if (d === null) delete store[p]; else store[p] = copy(d); } } finally { writing--; } };
const db = {
  doc: p => ({ set: d => write(p, d), delete: () => write(p, null), onSnapshot: (ok, bad) => sub(() => snap(p), ok, bad) }),
  collection: c => ({ onSnapshot: (ok, bad) => sub(() => { const docs = Object.keys(store).filter(k => k.startsWith(c + '/')).map(snap); return { docs, size: docs.length, empty: !docs.length, metadata: { fromCache: false } }; }, ok, bad) })
};

/* salidas: Strava si está conectado, más las añadidas a mano o por archivo */
let me = null, own = null;
const mine = () => own = own || api('/api/runs').then(r => r.runs);
const shape = r => ({ id: r.id, name: r.name, sport_type: 'Run', start_local: r.start, summary: { distance: r.m, moving_time: r.mov, elapsed_time: r.ela } });
async function tool(t, i, force) {
  me = me || api('/api/me'); const st = (await me).strava.connected;
  if (t === 'list_activities') {
    const from = i.range_start.slice(0, 10), to = (i.range_end || '').slice(0, 10), m = (await mine()).filter(r => r.start.slice(0, 10) >= from && (!to || r.start.slice(0, 10) <= to)).map(shape);
    if (!st) { if (!(await mine()).length) throw { code: 'server_not_connected' }; return { activities: m }; }
    const s = await api('/api/strava/list?from=' + from + (to ? '&to=' + to : '') + (force ? '&force=1' : '')); return { activities: s.activities.concat(m), at: s.at };
  }
  if (t === 'get_activity_performance' && !/^\d+$/.test(i.activity_id)) { const r = (await mine()).find(x => x.id === i.activity_id); return { laps: ((r && r.laps) || []).map(l => ({ distance: l[0], moving_time: l[1], avg_hr: l[2] || null })), best_efforts: [] }; }
  if (!st) throw { code: 'server_not_connected' };
  if (t === 'get_activity_performance') return api('/api/strava/activity/' + i.activity_id);
  if (t === 'get_athlete_zones') return api('/api/strava/zones');
  if (t === 'get_gear') return api('/api/strava/gear');
  return { efforts: [] };
}
const mcp = { watchTool(s, t, i, h, o) { let on = true; tool(t, i, o && o.cache && o.cache.staleTime === 0).then(p => on && h({ type: 'data', result: { payload: p, cache: { storedAt: p.at || Date.now() } } }), e => on && h({ type: 'error', error: { code: (e && e.code) || 'server' } })); return () => { on = false; }; } };
const downloads = { async save({ filename, data }) { const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); } };
self.claude = { use: async n => ({ db, mcp, downloads })[n] || null };                  // sin 'sample': las condiciones de Strava no permiten pasar estos datos a una IA

/* al volver a la pestaña: datos de otros dispositivos y versiones nuevas */
let ver = null; const V = () => api('/api/version').then(r => r.version);
V().then(v => ver = v, () => {});
document.addEventListener('visibilitychange', async () => {
  if (document.hidden) return;
  try { if (store && !writing) await pull(); const v = await V(); if (ver && v !== ver && !document.getElementById('nueva')) { const d = document.createElement('div'); d.id = 'nueva'; d.innerHTML = '<span>Hay una versión nueva de Fondo.</span><button class="b">Actualizar</button>'; d.querySelector('button').onclick = () => location.reload(); document.body.append(d); } } catch { /* se reintenta la próxima vez */ }
});
}
