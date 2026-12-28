// Fondo: interfaz. Lee Strava (conector del propio usuario) y guarda plan, carreras y sensaciones en db.
{
const E = self.Engine, $ = s => document.querySelector(s), view = $('#view');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const TABS = [['hoy', 'Hoy'], ['plan', 'Plan'], ['carreras', 'Carreras'], ['marcas', 'Marcas'], ['forma', 'Forma'], ['anio', 'Mi año'], ['ajustes', 'Ajustes']];
const DL = ['L', 'M', 'X', 'J', 'V', 'S', 'D'], DN = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const PHASE = { base: 'Base', build: 'Construcción', spec: 'Específico', taper: 'Puesta a punto', recover: 'Recuperación' };
const FEEL = ['', 'Muy fácil', 'Fácil', 'Justo', 'Duro', 'Al límite'];
const DIST = [[5000, '5 km'], [10000, '10 km'], [21097.5, 'Media maratón'], [42195, 'Maratón']];
const CAT = self.Carreras;                                       // catálogo de carreras y reglas de objetivos

const S = { dn: {}, tr: {}, mk: {}, db: null, dbState: 'loading', got: {}, cfg: null, races: [], days: {}, weeks: {}, raw: {}, strava: 'loading', err: '', at: 0, zones: null, best: null, act: { runs: [], other: [] }, sum: null, sel: null, tab: 'hoy', plan: null, draft: null, open: {}, ask: null, move: false, touched: false, breaks: {}, bk: null, perf: {}, gear: null, mode: null, chat: [], sample: null, dl: null, seen: null, st: {}, routes: {} };
const today = () => E.iso(new Date());
const WEB = !!self.FONDO_WEB;                                    // edición con cuentas propias
const slink = (id, t) => /^\d+$/.test(id) ? '<a href="https://www.strava.com/activities/' + id + '">' + t + '</a>' : t;
const RAMPS = [['low', 'Prudente', 'Sube un 4 % por semana y descarga cada tercera.'], ['mid', 'Normal', 'Sube un 6 % por semana y descarga cada cuarta.'], ['high', 'Ambiciosa', 'Sube un 8 % por semana y descarga cada cuarta. Solo si vienes sin molestias.']];
const LEVEL = [['soft', 'Sin series', 'Mantienes los rodajes y una tirada larga más corta.'], ['easy', 'Solo rodajes cortos', 'Cinco kilómetros suaves los días que tocaba correr.'], ['none', 'Sin correr', 'Descanso total y vuelta gradual.']];
const WHYBK = { trip: 'Viaje', ill: 'Enfermedad o molestias', busy: 'Semana complicada' };
const FZ = self.Fuerza, GYM = FZ.GYM;

/* ---------- formato ---------- */
const mmss = s => { s = Math.round(s); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const hms = s => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? h + ':' + String(m).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0') : m + ':' + String(s % 60).padStart(2, '0'); };
const n1 = x => (Math.round(x * 10) / 10).toLocaleString('es-ES'), n0 = x => Math.round(x).toLocaleString('es-ES');
const long = d => DN[E.dow(d) - 1] + ' ' + (+d.slice(8)) + ' de ' + MES[d.slice(5, 7) - 1], short = d => (+d.slice(8)) + ' ' + MES[d.slice(5, 7) - 1].slice(0, 3);
const cap = s => s[0].toUpperCase() + s.slice(1);
const range = a => mmss(a[0]) + '–' + mmss(a[1]), dur = m => m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0');
const distName = m => (DIST.find(d => Math.abs(d[0] - m) < 120) || [0, n1(m / 1000) + ' km'])[1];
function parseT(t, m) { const p = String(t || '').trim().split(/[:.h']/).map(Number); if (!t || p.some(x => !isFinite(x) || x < 0)) return null; const s = p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p.length === 2 ? (m > 15000 && p[0] < 10 ? p[0] * 3600 + p[1] * 60 : p[0] * 60 + p[1]) : null; return s && s / (m / 1000) > 140 && s / (m / 1000) < 720 ? s : null; }
const HRZ = { REC: [0, .74], E: [0, .78], M: [.8, .87], T: [.88, .92], I: [.93, .97] };
function hr(z, race) { const h = S.cfg.hrmax; if (z === 'RACE') z = race && race.m > 25000 ? 'M' : race && race.m > 15000 ? 'T' : ''; const r = HRZ[z]; if (!h || !r) return ''; return r[0] ? Math.round(h * r[0]) + '–' + Math.round(h * r[1]) + ' ppm' : 'por debajo de ' + Math.round(h * r[1]) + ' ppm'; }
let tt; function toast(t, undo) { const e = $('#toast'); e.textContent = t; if (undo) { const b = document.createElement('button'); b.textContent = 'Deshacer'; b.onclick = () => { e.classList.remove('on'); undo(); }; e.append(b); } e.classList.toggle('un', !!undo); e.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('on'), undo ? 9000 : 3200); }

/* ---------- guardar ---------- */
const chain = {};
function save(path, data) {                                     // data null = borrar
  if (!S.db) { toast('Sin conexión con el guardado: este cambio se perderá al cerrar.'); return Promise.resolve(false); }
  const go = () => { const r = S.db.doc(path); return data === null ? r.delete() : r.set(data); };
  return chain[path] = (chain[path] || Promise.resolve()).then(go).then(() => true, e => { toast(e && e.code === 'quota_exceeded' ? 'No queda espacio para guardar.' : 'No se ha podido guardar. Vuelve a intentarlo.'); return false; });
}
const day = d => S.days[d] || {};
function setDay(d, patch) { const o = { ...day(d), ...patch }; for (const k in o) if (o[k] == null || o[k] === '') delete o[k]; S.days[d] = o; return save('days/' + d, Object.keys(o).length ? o : null); }

// Hace un cambio y deja un botón para volver exactamente a como estaba
const flat = () => { const o = { 'settings/main': S.cfg }; S.races.forEach(r => o['races/' + r.id] = r); for (const [k, m] of [['days', S.days], ['weeks', S.weeks], ['breaks', S.breaks]]) for (const id in m) if (Object.keys(m[id]).length) o[k + '/' + id] = m[id]; return o; };
function tx(msg, fn) {
  const a = JSON.stringify(flat()); fn(); rebuild(); render();
  toast(msg, () => {
    const o = JSON.parse(a), n = flat();
    for (const k of new Set([...Object.keys(o), ...Object.keys(n)])) if (JSON.stringify(o[k]) !== JSON.stringify(n[k])) save(k, o[k] || null);
    const of = c => Object.fromEntries(Object.keys(o).filter(k => k.startsWith(c + '/')).map(k => [k.slice(c.length + 1), o[k]]));
    S.cfg = o['settings/main']; S.races = Object.values(of('races')); S.days = of('days'); S.weeks = of('weeks'); S.breaks = of('breaks'); S.draft = null; rebuild(); render(); toast('Deshecho');
  });
}

/* ---------- estado derivado ---------- */
const brk = () => Object.values(S.breaks);
function opts(extra) { const runs = {}; if (S.strava === 'ok') S.act.runs.forEach(r => runs[r.date] = Math.max(runs[r.date] || 0, r.m / 1000)); return { today: today(), runs, breaks: brk().concat(extra || []) }; }
function rebuild() { S.plan = S.cfg ? E.build(S.cfg, S.races, S.weeks, opts()) : null; }
const race = id => S.races.find(r => r.id === id);
const nextA = () => S.races.filter(r => r.prio === 'A' && r.date >= today()).sort((a, b) => a.date < b.date ? -1 : 1)[0];
const nextR = () => S.races.filter(r => r.date >= today()).sort((a, b) => a.date < b.date ? -1 : 1)[0];
function workout(d) { const own = S.plan.byDate[d]; if (!own) return null; const src = day(d).src, w = src && S.plan.byDate[src]; const o = w && own.kind !== 'race' && w.kind !== 'race' ? { ...w, date: d, moved: src !== d } : own; return E.frame(day(d).alt ? E.alter(o, day(d).alt) : o); }
const mainStep = w => w.steps.reduce((a, s) => !a || s.km > (a.km || 0) ? s : a, null);
const ran = d => S.act.runs.filter(r => r.date === d);
const kmOn = d => ran(d).reduce((a, r) => a + r.m / 1000, 0);
function state(d) { const w = workout(d), o = day(d), k = kmOn(d); if (o.status === 'skip') return 'skip'; if (o.status === 'done' || (k > 0 && (!w || !w.km || k >= w.km * 0.5))) return 'done'; if (k > 0) return 'part'; return d < today() && w && w.km ? 'miss' : ''; }
const MARK = { done: 'hecho', skip: 'saltado', part: 'a medias', miss: 'sin hacer' };
const weekKm = m => S.sum && S.sum.km[m] || 0;

/* ---------- propuestas del entrenador: reglas visibles, siempre con tu visto bueno ---------- */
function tips() {
  const out = []; if (!S.plan || S.strava !== 'ok') return out;
  const t = today(), m = E.monday(t), prev = E.add(m, -7), pw = S.plan.weeks.find(w => w.monday === prev), next = E.dow(t) >= 5 ? E.add(m, 7) : m;
  const nw = S.plan.weeks.find(w => w.monday === next), label = next === m ? 'esta semana' : 'la semana que viene';
  const full = [prev, E.add(prev, -7)].map(x => S.plan.weeks.find(w => w.monday === x)).filter(w => w && w.days.length === 7);
  if (full.length === 2 && full.every(w => w.km > 10 && weekKm(w.monday) < w.km * .5)) out.push({ t: 'Llevas dos semanas lejos del plan', p: 'Seguir como si nada sería subir demasiado de golpe. Lo rehago desde hoy con lo que corres ahora, unos ' + n0(Math.max(6, S.sum.avg)) + ' km por semana, y la misma fecha de carrera.', b: 'Rehacer desde hoy', a: 'replan', v: '' });
  else if (pw && pw.days.length === 7 && nw && !nw.adj && nw.phase !== 'taper') {
    const q = weekKm(prev) / Math.max(1, pw.km);
    if (q < .7) out.push({ t: 'La semana pasada se quedó corta', p: 'Hiciste ' + n0(weekKm(prev)) + ' de ' + pw.km + ' km. Mejor retomar con un 15 % menos ' + label + ' que intentar recuperarlos.', b: 'Bajar un 15 %', a: 'adj', v: next + '|0.85|' });
    else if (q > 1.25) out.push({ t: 'La semana pasada te pasaste de volumen', p: 'Hiciste ' + n0(weekKm(prev)) + ' km y el plan pedía ' + pw.km + '. Un 10 % menos ' + label + ' te deja asimilarlo.', b: 'Bajar un 10 %', a: 'adj', v: next + '|0.9|' });
  }
  const hard = [0, 1, 2, 3, 4, 5, 6].map(i => E.add(t, -i)).filter(d => day(d).rpe >= 4 && (workout(d) || {}).kind === 'easy');
  if (hard.length >= 2 && nw && !nw.adj) out.push({ t: 'Los días fáciles se te están haciendo duros', p: 'Lo has marcado ' + hard.length + ' veces en siete días. Quita las series ' + label + ' y baja un poco el volumen.', b: 'Aligerar la semana', a: 'adj', v: next + '|0.85|1' });
  const b = S.sum && S.sum.best, V = E.vdot(S.cfg.mark.m, S.cfg.mark.sec);
  if (b && b.v > V + .8) out.push({ t: 'Estás más rápido de lo que dice tu marca', p: 'El ' + short(b.date) + ' corriste ' + n1(b.m / 1000) + ' km en ' + hms(b.ela) + '. Tus ritmos de entrenamiento deberían subir.', b: 'Actualizar mis ritmos', a: 'mark', v: b.m + '|' + b.ela });
  const qd = [0, 1, 2, 3, 4, 5, 6].map(i => E.add(t, i)).find(d => { const w = workout(d); return w && w.kind === 'quality' && !w.alt; });
  if (qd && !S.races.some(r => Math.abs(E.diff(r.date, qd)) < 21) && !S.act.runs.some(r => r.date >= E.add(t, -42) && r.m >= 4900 && E.vdot(r.m, r.ela) > V - 1.5)) out.push({ t: 'Toca comprobar tus ritmos', p: 'Llevas seis semanas sin un esfuerzo que diga cómo estás. Cambia las series del ' + DN[E.dow(qd) - 1] + ' por un test de 5 km y afino el plan con el resultado.', b: 'Hacer el test', a: 'alt', v: qd + '|test' });
  const ez = S.act.runs.filter(r => r.date >= E.add(t, -10) && r.date >= S.cfg.start && r.date < t).filter(r => { const w = workout(r.date); return w && w.kind === 'easy' && r.mov / (r.m / 1000) < w.P.E[0] - 8; });
  if (ez.length >= 2) out.push({ t: 'Tus rodajes van demasiado rápido', p: 'En ' + ez.length + ' de los últimos días fáciles corriste por debajo de ' + mmss(S.plan.P.E[0]) + ' /km. Frenar ahí es lo que te permite apretar en las series.' });
  return out;
}

/* ---------- entrada: sesión y carga ---------- */
// S.in: sin saber / fuera / dentro. S.pass: ya se ve la app. S.try: está pulsado «Entrar con Strava».
const AUTH = ['server_not_connected', 'needs_reauth', 'not_granted'];
const sesOff = () => S.ses && S.ses.strava === false;
function gate() {
  if (S.pass) return true;
  const st = S.strava, wait = st === 'loading', bad = !wait && st !== 'ok' && st !== 'off';
  if (S.dbState === 'lost') return pass();
  if (S.try && bad) { S.try = S.in = false; S.gerr = stravaMsg(); S.glink = AUTH.includes(st); S.strava = 'loading'; }
  if (S.in === false) { Entrada.show('login', { name: S.name, err: S.gerr, link: S.glink, focus: S.gfocus }); return false; }
  const D = S.dn, off = sesOff(), all = [['Tu sesión', S.in], ['Tu plan guardado', S.dbState !== 'loading']].concat(off ? [] : [['Tus últimas carreras', !wait], ['Las doce semanas anteriores', bad || D.b], ['Tus zonas de pulso', bad || D.z], ['Zapatillas y mejores marcas', bad || (D.g && D.r)]]);
  const core = S.in && S.dbState !== 'loading' && (off || bad || (!wait && D.b)) && (S.cfg || off || bad || !S.sum || S.sum.avg < 6 || S.dbState === 'none');
  if (core && (all.every(x => x[1]) || S.wt === -1)) { if (Date.now() - T0 < 900 && !S.try) return pass(); if (!S.end) { S.end = 1; Entrada.show('load', { steps: all }); setTimeout(() => { S.end = 0; if (S.in) { pass(); render(); } }, 450); } return false; }
  if (core && !S.wt) S.wt = setTimeout(() => { S.wt = -1; render(); }, 1500);
  if (S.in && !S.lt) S.lt = setTimeout(() => { S.lt = -1; render(); }, 7000);
  Entrada.show('load', { steps: all, late: S.lt === -1 && S.dbState !== 'loading' });
  return false;
}
let T0 = Date.now();
function pass() { S.pass = true; if (S.try) { S.try = false; saveSes(); } Entrada.show('off'); return true; }
const saveSes = () => { if (S.db) save('settings/session', S.ses); };
function pump() { if (!S.in || S.go || sesOff() || !S.mcpDone) return; S.go = 1; if (mcp) readStrava(S.try); else { S.strava = 'none'; render(); } }
function enter(strava) {
  clearTimeout(S.wt); clearTimeout(S.lt); S.wt = S.lt = 0; T0 = Date.now(); S.gerr = ''; S.glink = false; S.in = true; S.ses = { on: true, strava }; S.dn = {}; S.go = 0; S.try = strava; S.strava = strava ? 'loading' : 'off';
  if (!strava) { S.pass = true; Entrada.show('off'); saveSes(); } pump(); render(); scrollTo(0, 0);
}
function leave() {
  offs.forEach(f => f()); offs = []; clearTimeout(S.wt); clearTimeout(S.lt); Object.assign(S, { pass: false, in: false, try: false, go: 0, wt: 0, lt: 0, dn: {}, gerr: '', strava: 'loading', raw: {}, act: { runs: [], other: [] }, sum: null, zones: null, gear: null, best: null, st: {}, tr: {}, perf: {}, chat: [], draft: null, sel: null, gfocus: true });
}
$('#go').onclick = () => enter(true); $('#gn').onclick = () => enter(false);
$('#gz').onclick = () => { S.try = false; pass(); saveSes(); render(); };
function vAccount() {
  const st = S.strava, ago = Math.max(0, Math.round((Date.now() - S.at) / 6e4));
  return '<section class="band"><h2>Tu cuenta</h2><div class="acc"><span>Sesión</span><b>' + (S.name ? esc(S.name) + ', con Claude' : 'Tu cuenta de Claude') + '</b><span>Strava</span><b>' + (st === 'ok' ? 'Conectado, leído ' + (ago < 1 ? 'ahora mismo' : ago < 60 ? 'hace ' + ago + ' min' : 'hace más de una hora') : st === 'loading' ? 'Leyendo…' : 'Sin leer') + '</b></div><div class="row"><button class="b" data-a="retry" data-v="">' + (st === 'ok' ? 'Actualizar Strava' : 'Entrar con Strava') + '</button><button class="b" data-a="logout" data-v="">Cerrar sesión</button></div><p class="soft s" style="margin-top:12px;max-width:62ch">Al cerrar sesión vuelves a la pantalla de entrada. No se borra tu plan ni se desconecta Strava de Claude.</p></section>';
}

/* ---------- vistas ---------- */
function render() {
  if (S.busy && view.contains(document.activeElement) && /INPUT|SELECT/.test(document.activeElement.tagName)) { S.dirty = true; return; }
  S.dirty = false;
  if (!gate()) { view.innerHTML = $('#nav').innerHTML = ''; S.menu = false; document.body.classList.remove('menu'); $('#nav').classList.remove('open'); $('#y-root').hidden = true; return; }
  const f = document.activeElement, key = f && f.dataset && f.dataset.a ? '[data-a="' + f.dataset.a + '"][data-v="' + CSS.escape(f.dataset.v || '') + '"]' : null;
  const ready = !!S.cfg;
  $('#nav').innerHTML = ready ? TABS.map(([k, n]) => '<a href="#' + k + '"' + (S.tab === k ? ' aria-current="page"' : '') + '>' + n + (k === 'hoy' && fresh().length ? '<i class="dot" role="img" aria-label="consejo nuevo"></i>' : '') + '</a>').join('') + '<button id="more" aria-expanded="' + !!S.menu + '">' + (S.menu ? 'Cerrar' : 'Más') + '</button>' : '';
  $('#nav').classList.toggle('open', !!S.menu); document.body.classList.toggle('menu', !!S.menu);
  const yr = ready && S.tab === 'anio'; $('#y-root').hidden = !yr; view.hidden = yr; if (yr) { self.MiAnio.open(); view.innerHTML = ''; return; }
  let h = '';
  if (S.dbState === 'loading') h = '<section class="band hero"><h1>Abriendo tu plan</h1><p>Leyendo lo guardado y tus últimas actividades.</p></section>';
  else if (S.dbState === 'lost' && !ready) h = '<section class="band hero"><h1>No puedo leer tu plan guardado</h1><p>Lo que guardaste sigue ahí. Comprueba la conexión y vuelve a abrir la página.</p></section>';
  else if (!ready) h = vSetup();
  else if (S.mode && race(S.mode)) h = vMode(race(S.mode));
  else h = notice() + ({ hoy: vDay, plan: vPlan, carreras: vRaces, forma: vForm, marcas: vMarcas, ajustes: vCfg })[S.tab]();
  view.innerHTML = h; draw(); FZ.figs(view);
  if (key) { const e = view.querySelector(key); if (e) e.focus({ preventScroll: true }); }
}
function notice() {
  let t = '';
  if (S.dbState === 'none') t = 'Aquí no se puede guardar. Ábrela con tu cuenta para conservar los cambios.';
  else if (S.strava !== 'ok' && S.strava !== 'loading') t = stravaMsg();
  else if (S.stale) t = 'Strava no responde ahora. Ves los datos de la última lectura.';
  return t ? '<div class="note">' + esc(t) + (WEB && ['server_not_connected', 'needs_reauth'].includes(S.strava) ? ' <a class="b" href="/cuenta">Abrir mi cuenta</a>' : S.strava !== 'ok' && S.strava !== 'loading' && S.strava !== 'none' ? ' <button class="b" data-a="retry" data-v="">' + (S.strava === 'off' ? 'Entrar con Strava' : 'Reintentar') + '</button>' : '') + '</div>' : '';
}
function stravaMsg() { if (WEB) return ({ server_not_connected: 'Conecta Strava o añade tus salidas para comparar el plan con lo que corres.', needs_reauth: 'Strava ha caducado la conexión. Vuelve a conectarlo en tu cuenta.', rate_limited: 'Strava ha llegado a su límite de consultas. Prueba dentro de un cuarto de hora.' })[S.strava] || 'No he podido leer tus salidas ahora mismo.'; return ({ off: 'Has entrado sin Strava: el plan no se compara con lo que corres.', none: 'Aquí no puedo leer tu Strava. El plan funciona, pero sin comparar con lo que corres.', needs_reauth: 'Strava ha caducado la conexión. Vuelve a conectarlo en los conectores de Claude.', server_not_connected: 'Conecta Strava en los conectores de Claude para comparar el plan con lo que corres.', consent_required: 'Falta tu permiso para leer Strava. Acéptalo cuando Claude te lo pida.', approval_required: 'Falta tu permiso para leer Strava. Acéptalo cuando Claude te lo pida.' })[S.strava] || 'No he podido leer Strava ahora mismo.'; }

function strip(sel) {
  const m = E.monday(sel), ds = [0, 1, 2, 3, 4, 5, 6].map(i => E.add(m, i)), top = Math.max(16, ...ds.map(d => Math.max((workout(d) || {}).km || 0, kmOn(d))));
  return '<div class="strip"><button data-a="day" data-v="' + E.add(sel, -7) + '" aria-label="Semana anterior">‹</button>' + ds.map((d, i) => {
    const w = workout(d), k = w ? w.km : kmOn(d), st = state(d);
    return '<button class="d' + (d === today() ? ' nowd' : '') + '" data-a="day" data-v="' + d + '" aria-pressed="' + (d === sel) + '" aria-label="' + long(d) + ', ' + (w ? esc(w.title) : n1(k) + ' km corridos') + (st ? ', ' + MARK[st] : '') + '"><div class="bars"><i class="' + (w && w.kind === 'race' ? 'race' : w && w.kind === 'quality' ? 'hard' : '') + '" style="height:' + Math.round(44 * k / top) + 'px"></i></div>' + DL[i] + '<b>' + (+d.slice(8)) + '</b><span>' + (st === 'done' ? '✓' : st === 'skip' || st === 'miss' ? '×' : k ? n0(k) : '') + '</span></button>';
  }).join('') + '<button data-a="day" data-v="' + E.add(sel, 7) + '" aria-label="Semana siguiente">›</button></div>';
}
const shoes = () => (S.gear || []).filter(g => !g.retired && g.gear_id).map(g => ({ id: String(g.gear_id.id), n: g.name || [g.brand, g.model_name].filter(Boolean).join(' '), km: g.total_distance / 1000 })).sort((a, b) => b.km - a.km);
function advice() { const ok = S.strava === 'ok'; return self.Consejos && S.plan ? Consejos.lista({ E, t: today(), runs: ok ? S.act.runs : [], other: ok ? S.act.other : [], cfg: S.cfg, plan: S.plan, races: S.races, days: S.days, gear: shoes() }) : []; }
const adviceBody = x => (x.yo ? '<p>' + esc(x.yo) + '</p>' : '') + '<p><b>Qué hacer.</b> ' + esc(x.haz) + '</p><p class="soft s"><b>' + Consejos.BASE[x.b] + '.</b> ' + esc(x.ev) + x.src.map(q => ' <a href="' + q[1] + '" target="_blank" rel="noopener">' + esc(q[0]) + '</a>').join('') + '</p>';
function vAdvice() { const l = advice(); if (!l.length) return ''; const now = l.filter(x => x.p > 1), rest = l.filter(x => x.p === 1), row = (x, open) => { const k = 'c-' + x.id; return '<details data-w="' + k + '"' + (S.open[k] ?? open ? ' open' : '') + '><summary><b>' + esc(x.t) + '</b></summary><div class="adv">' + adviceBody(x) + '</div></details>'; };
  return '<section class="band" id="consejos"><h1>Consejos para ti</h1><p class="soft" style="margin:8px 0 18px;max-width:64ch">Salen de tu plan y de lo que corres, y cambian contigo. Cada uno dice en qué se basa. Son pautas generales: con dolor o una enfermedad, consulta a un profesional.</p>' + (now.length ? '<h2 style="margin:0 0 8px">Ahora</h2>' + now.map((x, i) => row(x, !i)).join('') : '') + (rest.length ? '<h2 style="margin:28px 0 8px">Para todo el año</h2>' + rest.map(x => row(x, false)).join('') : '') + '</section>'; }
function vDay() {
  const d = S.sel || today(), w = workout(d), rs = ran(d), o = day(d), st = state(d), past = d <= today();
  let h = '<section class="band hero day' + (rs.length ? ' did' : '') + '">' + strip(d);
  const when = d === today() ? 'Hoy, ' + long(d) : cap(long(d)), part = d === today() && w && w.km && kmOn(d) < w.km * .6;
  if (rs.length) h += vDone(d, w, rs, o, when, part);
  else if (d === today() && S.strava === 'loading' && o.status !== 'done') h += '<p>' + when + '</p><h1>Mirando tu Strava</h1><p style="padding:12px 0 40px">Un momento: compruebo si ya has corrido hoy.</p></section>';
  else if (!w) h += '<p>' + when + '</p><h1>' + 'Fuera del plan' + '</h1><p style="padding-bottom:36px">' + (d < S.cfg.start ? 'Este día es anterior a tu plan, que empieza el ' + short(S.cfg.start) + '.' : 'El plan termina antes. Añade otra carrera para alargarlo.') + '</p></section>';
  else {
    const main = w.steps.reduce((a, s) => !a || w.P[s.z][0] < w.P[a.z][0] ? s : a, null), hill = w.steps.some(s => s.effort);
    h += '<p>' + when + (w.moved ? ', cambiada de día' : '') + (w.alt ? ', ajustada por ti' : '') + '</p><h1>' + esc(!w.km && w.gym ? GYM[w.gym].t : w.title) + '</h1>';
    if (w.km) h += '<ul class="keys"><li><b>' + n1(w.km) + '</b>km</li><li><b>' + dur(w.min) + '</b></li><li><b>' + (hill ? 'Por esfuerzo' : range(w.P[(w.kind === 'easy' || (w.kind === 'long' && w.steps.every(s => ['E', 'REC'].includes(s.z)))) ? mainStep(w).z : main.z])) + '</b>' + (hill ? '' : 'min/km') + '</li></ul><p id="cap">Toca el perfil para ver cada tramo.</p><svg class="prof" id="prof" role="img" aria-label="Perfil de ritmo de la sesión"></svg></section>';
    else h += '<p style="padding:12px 0 40px">' + esc(w.gym ? 'Hoy no corres: toca fuerza.' : w.why) + '</p></section>';
  }
  const tp = d === today() ? tips() : [], R = nextA();
  if (d === today()) h += vAuto() + vNew();
  h += vWeek(d); if (d === today()) h += vBib();
  h += '<section class="band">' + (tp.length ? '<div class="tips">' + tp.map(x => '<div class="tip"><h3>' + esc(x.t) + '</h3><p' + (x.b ? '' : ' style="margin-bottom:0"') + '>' + esc(x.p) + '</p>' + (x.b ? '<button class="b main" data-a="' + x.a + '" data-v="' + esc(x.v) + '">' + esc(x.b) + '</button>' : '') + '</div>').join('') + '</div>' : '');
  if (!w && !rs.length) return h + vAfter(d) + (R && (d !== today() || R !== nextR()) ? count(R) : '') + '</section>';
  if (d === today() && w && w.km && !rs.length && w.kind !== 'race' && o.status !== 'skip') h += vReady(d, w, o);
  h += '<div class="cols"><div class="stack2">';
  if (rs.length) h += vRan(d, w, rs) + vFeel(d, w, o, rs);
  h += vAfter(d);
  if (w && w.km) {
    const old = rs.length && !part; if (old) h += '<details data-w="tocaba"' + (S.open.tocaba ? ' open' : '') + '><summary><b>Lo que tocaba: ' + esc(w.title.toLowerCase()) + '</b></summary>';
    h += '<div><h2>La sesión</h2><p class="soft" style="margin-top:6px;max-width:62ch">' + esc(w.why) + '</p><ol class="steps">' + w.steps.map(s => '<li><b>' + esc(s.name) + (s.n ? ' ' + s.n + ' × ' + amt(s) : '') + '</b><span class="p">' + (s.effort ? 'Fuerte' : range(w.P[s.z])) + '</span><small>' + (s.n ? (s.rec ? 'Recupera ' + (s.rec % 60 ? s.rec + ' s' : s.rec / 60 + ' min') + ' trotando suave' : '') : amt(s)) + '</small><small>' + (s.effort ? 'baja trotando' : hr(s.z, race(w.race) || race((S.plan.weeks[w.week] || {}).target))) + '</small></li>').join('') + '</ol><div class="row fitrow" style="margin-top:14px"><button class="b" data-a="copy" data-v="' + d + '">Copiar la sesión</button>' + (S.dl ? '<button class="b main" data-a="fit" data-v="' + d + '">Archivo para Garmin (.fit)</button>' : '') + '</div><details data-w="reloj" style="margin-top:14px"' + (S.open.reloj ? ' open' : '') + '><summary><b>Cómo llevarla a tu reloj</b></summary><p class="soft" style="padding-bottom:16px;max-width:62ch"><b>Garmin, desde un ordenador:</b> descarga el archivo, entra en connect.garmin.com y ve a Entrenamiento y planificación, Entrenamientos, Importar. Ábrelo, pulsa «Enviar al dispositivo» y sincroniza. La app del móvil no importa entrenos.<br><br><b>Garmin o COROS, sin archivos:</b> conecta el reloj a Intervals.icu, que es gratis, crea un entreno en su calendario y pega el texto.</p><button class="b" style="margin-bottom:16px" data-a="watch" data-v="' + d + '">Copiar texto para Intervals.icu</button></details></div>';
    if (old) h += '</details>'; else h += vRoute(d);
    const f = old ? '' : fuel(w); if (f) h += '<div><h2>Qué tomar</h2><p style="margin-top:6px;max-width:62ch">' + f + '</p></div>';
  }
  if (w && w.gym && w.alt !== 'easy') h += vGym(d, w, o, past); else if (d === today()) h += nextGym(d);
  h += '</div><div class="stack2">';
  if (w && past && w.km && !rs.length) h += '<div>' + feelRow(d, o) + (w.km && !rs.length ? '<button class="b" style="margin-top:14px" data-a="done" data-v="' + d + '" aria-pressed="' + (o.status === 'done') + '">' + (o.status === 'done' ? 'Hecha' : 'Marcar como hecha') + '</button>' : '') + '</div>';
  if (w && w.kind !== 'race' && d >= today() && !rs.length) {
    const alts = [['short', 'Versión corta'], ['easy', 'Rodaje suave']].concat(S.plan.byDate[d] && w.kind === 'quality' ? [['test', 'Test de 5 km']] : []);
    h += '<div><h2>Cambiar la sesión</h2>' + (w.km ? '<div class="row" style="margin-top:12px">' + alts.map(a => '<button class="b" data-a="alt" data-v="' + d + '|' + a[0] + '" aria-pressed="' + (o.alt === a[0]) + '">' + a[1] + '</button>').join('') + '</div>' : '');
    if (S.move) { const m = E.monday(d); h += '<p class="soft s" style="margin:6px 0 12px">Elige con qué día la intercambias.</p><div class="row">' + [0, 1, 2, 3, 4, 5, 6].map(i => E.add(m, i)).filter(x => x !== d && x >= today() && workout(x) && workout(x).kind !== 'race').map(x => '<button class="b" data-a="swap" data-v="' + x + '">' + cap(DN[E.dow(x) - 1]) + '</button>').join('') + '<button class="b" data-a="move" data-v="">Cancelar</button></div>'; }
    else h += '<div class="row" style="margin-top:12px"><button class="b" data-a="move" data-v="">Mover a otro día</button>' + (w.km ? '<button class="b" data-a="skip" data-v="' + d + '" aria-pressed="' + (st === 'skip') + '">' + (st === 'skip' ? 'Saltada, recuperar' : 'Saltar') + '</button>' : '') + '</div>';
    h += '</div>';
  }
  if (R && (d !== today() || R !== nextR())) h += count(R);
  const al = d === today() ? advice() : [], ad = al.length && Consejos.delDia(al, d, E);
  if (ad) h += '<div class="adv"><h2>Consejo de hoy</h2><h3>' + esc(ad.t) + '</h3>' + adviceBody(ad) + '<button class="b" data-a="consejos" data-v="">Ver todos los consejos</button></div>';
  return h + '</div></div></section>' + vChat();
}
/* ---------- lo hecho: la carrera del día es la portada ---------- */
function decode(s) { const o = []; let i = 0, a = 0, b = 0; const g = () => { let v = 0, k = 0, c; do { c = s.charCodeAt(i++) - 63; v |= (c & 31) << k; k += 5; } while (c > 31 && i < s.length); return v & 1 ? ~(v >> 1) : v >> 1; }; while (i < s.length) o.push([(a += g()) / 1e5, (b += g()) / 1e5]); return o; }
function trace(d) {
  if (d in S.tr || !mcp) return S.tr[d]; S.tr[d] = null;
  mcp.watchTool('Strava', 'list_activities', { first: 20, include_polyline: true, range_start: d + 'T00:00:00', range_end: d + 'T23:59:59' }, ev => {
    if (ev.type !== 'data') return; const p = body(ev.result), ids = ran(d).map(x => x.id), l = ((p && p.activities) || []).filter(a => ids.includes(String(a.id)) && a.reduced_polyline).map(a => decode(String(a.reduced_polyline))).sort((a, b) => b.length - a.length)[0];
    if (l && l.length > 8) { S.tr[d] = l; render(); }
  }, { cache: { staleTime: 36e5, gcTime: 864e5 } });
  return S.tr[d];
}
function traceSvg(P) {
  const kx = Math.cos(P[0][0] * Math.PI / 180), X = P.map(q => q[1] * kx), Y = P.map(q => -q[0]), x0 = Math.min(...X), y0 = Math.min(...Y), k = 360 / Math.max(Math.max(...X) - x0, Math.max(...Y) - y0, 1e-6), q = i => ((X[i] - x0) * k + 10).toFixed(1) + ' ' + ((Y[i] - y0) * k + 10).toFixed(1);
  return '<svg class="trace" viewBox="0 0 ' + ((Math.max(...X) - x0) * k + 20).toFixed(0) + ' ' + ((Math.max(...Y) - y0) * k + 20).toFixed(0) + '" role="img" aria-label="Trazado de tu carrera"><path d="M' + P.map((_, i) => q(i)).join('L') + '"/></svg>';
}
function vDone(d, w, rs, o, when, part) {
  const k = kmOn(d), mv = rs.reduce((a, r) => a + r.mov, 0), up = rs.reduce((a, r) => a + (r.up || 0), 0), big = n1(k), T = trace(d), s = stream(rs.reduce((a, x) => x.m > a.m ? x : a).id), H = s && s.heart_rate ? s.heart_rate.filter(x => x > 40) : [];
  let h = '<div class="shot"><div><p>' + when + '</p><h1 style="--c:' + Math.max(1.9, big.replace(',', '').length + (big.includes(',') ? .4 : 0)) + '"><span class="huge">' + big + '</span> km hechos</h1></div>' + (T ? traceSvg(T) : '') + '</div><ul class="keys"><li><b>' + dur(Math.round(mv / 60)) + '</b></li><li><b>' + mmss(mv / k) + '</b>min/km</li>' + (H.length ? '<li><b>' + n0(H.reduce((a, b) => a + b, 0) / H.length) + '</b>pulso medio</li>' : '') + (up ? '<li><b>' + n0(up) + '</b>m de subida</li>' : '') + '</ul>';
  if (d === today()) {
    const n = workout(E.add(d, 1)), gymDone = o.gym || S.act.other.some(a => a.date === d && isGym(a)), gym = w && w.gym && w.alt !== 'easy' && !gymDone, v = E.add(d, 1);
    h += '<div class="nx"><div><h2>' + (part ? 'Llevas ' + big + ' de ' + n1(w.km) + ' km' : gym ? 'Hoy solo te queda fuerza' : 'Hoy ya has cumplido') + '</h2><p>' + (part ? 'Si te encuentras bien, completa el resto suave. Si no, déjalo aquí: no hay que recuperarlo.' : gym ? GYM[w.gym].t + '. No corras más.' : 'No corras más. ' + (w && w.km ? 'Tocaban ' + n1(w.km) + ' km y has hecho ' + big + '. ' : '') + 'Come hidratos y proteína, bebe y duerme bien.') + '</p>' + (gym ? '<button class="b" data-a="tofz" data-v="">Ver la fuerza</button>' : '') + '</div><div><h2>Mañana' + (n ? ': ' + esc((n.km ? n.title : n.gym ? GYM[n.gym].t : 'descanso').toLowerCase()) : '') + '</h2><p>' + (n && n.km ? n1(n.km) + ' km, ' + dur(n.min) + (n.steps.some(q => q.effort) ? '' : ', a ' + range(n.P[mainStep(n).z]) + ' min/km') + (S.routes[v] ? '. La ruta ya está lista.' : '.') : 'Día sin correr.') + '</p><button class="b main" data-a="go" data-v="' + v + '">Ver mañana</button></div></div>';
  }
  return h + '</section>';
}
/* dorsal: cuenta atrás a la próxima carrera */
function vBib() {
  const R = nextR(); if (!R) return ''; const n = E.diff(R.date, today());
  return '<section class="band bib"><b class="huge" style="--c:' + String(n || 'Hoy').length + '">' + (n || 'Hoy') + '</b><div><h2>' + (n ? (n === 1 ? 'día para la ' : 'días para la ') : '') + esc(R.name) + '</h2><p>' + cap(long(R.date)) + ', ' + distName(R.m).toLowerCase() + '. Con tu forma de hoy, unos ' + hms(E.predict(S.plan.V, R.m)) + (R.goal ? '; tu objetivo es ' + hms(R.goal) : '') + '.</p><button class="b" data-a="tab" data-v="carreras">Ver mis carreras</button></div></section>';
}
/* ---------- marcas ---------- */
const MK = [['', 'Todas'], ['run', 'Running'], ['gym', 'Gimnasio'], ['shop', 'Tiendas y guías'], ['fav', 'Guardadas']];
const web = u => { try { const x = new URL(/^https?:\/\//i.test(u) ? u : 'https://' + u); return x.hostname.includes('.') ? 'https://' + x.host + x.pathname + x.search : ''; } catch { return ''; } };
const brands = () => (S.mk.own || []).filter(x => x && web(x.u)).map(x => ({ ...x, own: 1, top: 1 })).concat(self.MARCAS);
function vMarcas() {
  const f = S.mkf || '', fav = S.mk.fav || [], l = brands().filter(x => !f || (f === 'fav' ? fav.includes(x.id) : x.t === f));
  return '<section class="band hero mkh"><h1>Marcas</h1><p>Webs de ropa para correr y entrenar, por si buscas algo o solo inspiración.</p><div class="row" style="margin-top:20px">' + MK.map(([k, t]) => '<button class="b" data-a="mkf" data-v="' + k + '" aria-pressed="' + (f === k) + '">' + t + '</button>').join('') + '</div></section><ul class="mk">' + l.map(x => '<li><a href="' + esc(web(x.u)) + '" target="_blank" rel="noopener"><b>' + esc(x.n) + '</b><span>' + (x.c ? '<strong>' + esc(x.c) + '.</strong> ' : '') + esc(x.w || web(x.u).replace(/^https:\/\/(www\.)?|\/$/g, '')) + '</span></a><div>' + (x.own ? '<button class="b" data-a="mkdel" data-v="' + esc(x.id) + '" aria-label="Quitar ' + esc(x.n) + '">Quitar</button>' : '') + '<button class="b" data-a="fav" data-v="' + esc(x.id) + '" aria-pressed="' + fav.includes(x.id) + '" aria-label="' + (fav.includes(x.id) ? 'Guardada: ' : 'Guardar ') + esc(x.n) + '">' + (fav.includes(x.id) ? 'Guardada' : 'Guardar') + '</button></div></li>').join('') + '</ul>' + (l.length ? '' : '<section class="band"><p>Aún no has guardado ninguna. Pulsa «Guardar» en las que te gusten.</p></section>') +
    '<section class="band"><h2>Añade la tuya</h2><form id="fm" style="margin-top:16px" novalidate><div class="f2"><label class="l">Marca<input id="mn" maxlength="40" autocomplete="off"></label><label class="l">Web<input id="mu" maxlength="200" inputmode="url" autocapitalize="none" autocomplete="off" placeholder="marca.com"></label><label class="l">Tipo<select id="mt"><option value="run">Running</option><option value="gym">Gimnasio</option><option value="shop">Tienda o guía</option></select></label></div><p class="err" id="me" role="alert"></p><div><button class="b main">Añadir marca</button></div></form></section>';
}
const saveMk = () => save('settings/marcas', { fav: S.mk.fav || [], own: S.mk.own || [] });
/* ---------- todo en un sitio: carrera, fuerza y lo demás ---------- */
const isGym = a => Consejos.tipo(a) === 'gym';
function vAuto() {
  if (!S.cfg.auto) return ''; const l = S.races.filter(x => x.date >= today()).sort((a, b) => a.date < b.date ? -1 : 1), days = a => a.map(i => DN[i - 1]).join(', ').replace(/, ([^,]*)$/, ' y $1');
  return '<section class="band autop"><h2>Tu plan ya está hecho</h2><p style="margin:8px 0 14px;max-width:66ch">Lo he creado con tu Strava. Corres ' + days(S.cfg.runDays) + ', con la tirada larga el ' + DN[S.cfg.longDay - 1] + (S.cfg.gymDays.length ? '. Fuerza: ' + days(S.cfg.gymDays) : '') + '.' + (l.length ? ' He supuesto estas carreras: ' + l.map(x => esc(x.name) + ' (' + short(x.date) + (x.prio === 'A' ? ', objetivo' : '') + ')').join(' y ') + '. Quítalas si no las corres.' : '') + '</p><div class="row"><button class="b main" data-a="autook" data-v="">Está bien</button><button class="b" data-a="tab" data-v="carreras">Cambiar carreras</button><button class="b" data-a="tab" data-v="ajustes">Cambiar días</button></div></section>';
}
function vWeek(sel) {
  const m = E.monday(sel), t = today(), ok = '<i class="ok" role="img" aria-label="hecho">✓</i> ';
  return '<section class="band week"><h2>Tu semana, carrera y fuerza</h2><div class="wt"><div class="wh soft s"><span></span><span>Carrera</span><span>Fuerza y otros</span></div>' + [0, 1, 2, 3, 4, 5, 6].map(i => {
    const d = E.add(m, i), w = workout(d), k = kmOn(d), oth = S.strava === 'ok' ? S.act.other.filter(a => a.date === d) : [], g = oth.some(isGym) || day(d).gym, st = state(d);
    const run = k ? ok + n1(k) + ' km a ' + mmss(ran(d).reduce((a, r) => a + r.mov, 0) / k) : w && w.km ? (st === 'skip' ? '<s>' + esc(w.title) + '</s>' : (st === 'done' ? ok : '') + esc(w.title)) + (st === 'miss' ? ' <small class="soft">sin hacer</small>' : '') : '<span class="soft">' + (d < t ? 'Sin correr' : 'Descanso') + '</span>';
    const gym = oth.map(a => ok + ({ gym: 'Fuerza' }[Consejos.tipo(a)] || esc(TYPE[a.type] || a.name)) + ', ' + dur(Math.round((a.mov || a.ela) / 60))).concat(!oth.some(isGym) && w && w.gym && w.alt !== 'easy' ? [(day(d).gym ? ok : '') + GYM[w.gym].t] : !oth.length && g ? [ok + 'Fuerza'] : []).join('<br>');
    return '<button data-a="day" data-v="' + d + '" aria-pressed="' + (d === sel) + '"><b>' + DL[i] + ' ' + (+d.slice(8)) + (d === t ? '<small>hoy</small>' : '') + '</b><span>' + run + '</span><span>' + gym + '</span></button>';
  }).join('') + '</div></section>';
}
const TYPE = { Ride: 'Bici', VirtualRide: 'Bici', MountainBikeRide: 'Bici', GravelRide: 'Bici', EBikeRide: 'Bici', Walk: 'Caminata', Hike: 'Senderismo', Swim: 'Natación', Elliptical: 'Elíptica', Yoga: 'Yoga' };
const feelRow = (d, o) => '<h2>¿Cómo te has sentido?</h2><div class="row" style="margin-top:12px">' + [1, 2, 3, 4, 5].map(i => '<button class="b" data-a="feel" data-v="' + i + '" aria-pressed="' + (o.rpe === i) + '">' + FEEL[i] + '</button>').join('') + '</div><label class="l" style="margin-top:14px">Nota<input id="nota" data-note="' + d + '" maxlength="300" value="' + esc(o.note) + '" placeholder="Piernas, sueño, molestias…"></label>';
function vFeel(d, w, o, rs) {
  const a = ana(d, w, rs), n = workout(E.add(d, 1)), key = n && n.km && n.kind !== 'easy' && d === today() ? 'Mañana toca ' + n.title.toLowerCase() + ': si sigues así al calentar, haz la versión corta.' : '';
  const t = a && a !== 'loading' ? Consejos.siente(o.rpe, a.facil, key) : '';
  return '<div>' + feelRow(d, o) + '<p class="sens" role="status">' + (t ? esc(t) : o.rpe ? '' : '<span class="soft">Elige una y te digo si encaja con tu pulso.</span>') + '</p></div>';
}
/* series segundo a segundo de la carrera más larga del día */
function stream(id) {
  if (S.st[id] || !mcp) return S.st[id]; S.st[id] = 'loading';
  mcp.watchTool('Strava', 'get_activity_streams', { activity_id: id, streams: ['time', 'distance', 'heart_rate', 'altitude'], resolution: 600 }, ev => {
    if (ev.type === 'data') { const p = body(ev.result); S.st[id] = p && Array.isArray(p.distance) && Array.isArray(p.time) ? p : 'none'; render(); } else if (S.st[id] === 'loading') { S.st[id] = 'none'; render(); }
  }, { cache: { staleTime: 36e5, gcTime: 864e5 } });
  return S.st[id];
}
function ana(d, w, rs) {
  if (!rs.length) return null; const r = rs.reduce((a, x) => x.m > a.m ? x : a), s = stream(r.id); if (s === 'loading') return 'loading'; if (!s || s === 'none') return null;
  const P = (w && w.P) || S.plan.P, key = r.id + '|' + P.E[0] + '|' + !!S.zones + '|' + (w ? w.kind : ''); if (S.anaK !== key) { S.anaK = key; S.anaV = Consejos.analiza({ s, z: S.zones, P, suave: !w || w.kind === 'easy' || w.kind === 'long' }); } return S.anaV;
}
const zbar = (t, v, names, rg, T) => '<h3>' + t + '</h3><div class="zb" aria-hidden="true">' + v.map((x, i) => x / T > .005 ? '<i class="z' + i + '" style="flex-grow:' + Math.round(x) + '"></i>' : '').join('') + '</div><ul class="zl">' + v.map((x, i) => x / T < .005 ? '' : '<li><i class="z' + i + '"></i><b>' + names[i] + '</b><span class="soft">' + rg[i] + '</span><span>' + n0(x / 60) + ' min</span><b>' + n0(100 * x / T) + ' %</b></li>').join('') + '</ul>';
function vAna(a) {
  if (!a || a === 'loading') return a ? '<p class="soft s">Leyendo pulso y ritmo…</p>' : '';
  return (a.l.length ? '<ul class="say">' + a.l.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>' : '')
    + (a.z ? zbar('Pulso por zonas', a.z, ['Zona 1', 'Zona 2', 'Zona 3', 'Zona 4', 'Zona 5'], a.rango, a.T) + '<p class="soft s">Medio ' + n0(a.hm) + ', máximo ' + n0(a.hx) + '. Son tus zonas de Strava.</p>' : '')
    + (a.r ? zbar('Ritmo por zonas, ajustado a las cuestas', a.r, ['Muy suave', 'Fácil', 'Medio', 'Umbral o más'], ['más lento de ' + mmss(a.lim[0]), mmss(a.lim[1]) + '–' + mmss(a.lim[0]), mmss(a.lim[2]) + '–' + mmss(a.lim[1]), 'más rápido de ' + mmss(a.lim[2])], a.T) : '')
    + '<details data-w="kms"' + (S.open.kms ? ' open' : '') + '><summary><b>Kilómetro a kilómetro</b></summary><table class="kms"><thead><tr><th>Km</th><th>Ritmo</th><th>En llano</th><th>Pulso</th><th>Subida</th></tr></thead><tbody>' + a.km.map(k => '<tr><td>' + k.k + '</td><td>' + mmss(k.p) + '</td><td>' + mmss(k.pl) + '</td><td>' + (k.h ? n0(k.h) : '–') + '</td><td>' + n0(k.up) + ' m</td></tr>').join('') + '</tbody></table><p class="soft s" style="padding-bottom:14px">«En llano» es una estimación a partir de la pendiente.</p></details>';
}
/* ruta preparada para un día */
function vRoute(d) {
  const R = S.routes[d]; if (!R || !Array.isArray(R.p) || R.p.length < 30) return ''; const P = pts(R), kx = Math.cos(P[0][0] * Math.PI / 180), X = P.map(q => q[1] * kx), Y = P.map(q => -q[0]), x0 = Math.min(...X), y0 = Math.min(...Y), k = 280 / Math.max(Math.max(...X) - x0, Math.max(...Y) - y0), W = (Math.max(...X) - x0) * k, H = (Math.max(...Y) - y0) * k, q = i => [(X[i] - x0) * k + 14, (Y[i] - y0) * k + 14].map(v => v.toFixed(1));
  const D = [0]; for (let i = 1; i < P.length; i++) D.push(D[i - 1] + Math.hypot((P[i][0] - P[i - 1][0]) * 111195, (P[i][1] - P[i - 1][1]) * 111195 * kx)); const T = D[D.length - 1], e = P.map(z => z[2]), lo = Math.min(...e), hi = Math.max(...e), marks = []; for (let m = 2000; m < T - 300; m += 2000) marks.push([m / 1000, D.findIndex(v => v >= m)]);
  return '<div><h2>Tu ruta</h2><p class="soft" style="margin-top:6px;max-width:62ch">' + n1(T / 1000) + ' km, ' + n0(R.up) + ' m de subida. ' + esc(R.why || '') + '</p><svg class="map" viewBox="0 0 ' + (W + 28).toFixed(0) + ' ' + (H + 28).toFixed(0) + '" role="img" aria-label="Trazado de la ruta"><path d="M' + P.map((_, i) => q(i).join(' ')).join('L') + '"/>' + marks.map(([m, i]) => { const [a, b] = q(i); return '<circle cx="' + a + '" cy="' + b + '" r="8.5"/><text x="' + a + '" y="' + (+b + 3.6) + '">' + m + '</text>'; }).join('') + '<circle class="go" cx="' + q(0)[0] + '" cy="' + q(0)[1] + '" r="6"/></svg><svg class="alt" viewBox="0 0 600 90" preserveAspectRatio="none" aria-hidden="true"><path d="M0 90L' + P.map((z, i) => (600 * D[i] / T).toFixed(1) + ' ' + (84 - 74 * (e[i] - lo) / (hi - lo || 1)).toFixed(1)).join('L') + 'L600 90Z"/></svg><p class="soft s">De ' + n0(lo) + ' a ' + n0(hi) + ' m de altitud. El punto coral es la salida.</p>' + (R.tips ? '<ul class="say">' + R.tips.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>' : '') + (S.dl ? '<button class="b" style="margin-top:12px" data-a="gpx" data-v="' + d + '">Descargar ruta (.gpx)</button>' : '') + '</div>';
}
const pts = R => { const o = []; for (let i = 0; i + 2 < R.p.length; i += 3) o.push([R.p[i], R.p[i + 1], R.p[i + 2]]); return o; };
const bpm = z => { const h = S.cfg.hrmax; return !h ? null : z === 'REC' ? [Math.round(h * .5), Math.round(h * .74)] : [Math.round(h * .65), Math.round(h * .78)]; };
/* ---------- fuerza ---------- */
const gymList = w => FZ.list(w.gym, w.gl, S.cfg.place), pause = s => s < 60 ? s + ' s' : Math.floor(s / 60) + ' min' + (s % 60 ? ' ' + s % 60 + ' s' : '');
const lastKg = (k, d) => { const x = Object.keys(S.days).filter(q => q < d && (S.days[q].kg || {})[k]).sort().pop(); return x && +S.days[x].kg[k]; };
function vGym(d, w, o, past) {
  const g = GYM[w.gym], L = gymList(w), fz = o.fz || {}, all = L.reduce((a, x) => a + x.sets, 0), dn = L.reduce((a, x) => a + Math.min(x.sets, fz[x.k] || 0), 0);
  return '<div id="fuerza"><div class="row fzh"><h2>Fuerza: ' + g.t.toLowerCase() + '</h2>' + (past ? '<span class="km"><b>' + dn + '/' + all + '</b> series</span>' : '') + '</div><p class="soft" style="margin-top:6px;max-width:62ch">' + g.p + '</p>' + (w.gym === 'mob' ? '' : '<p style="margin-top:8px;max-width:62ch">' + FZ.DOSE[w.gl ?? 1] + '</p>') + '<ol class="fz">' + L.map(x => {
    const was = x.kg && lastKg(x.k, d), kg = (o.kg || {})[x.k];
    return '<li' + (x.sets ? '' : ' class="off"') + '><svg viewBox="24 10 160 142" aria-hidden="true" data-fz="' + x.k + '"></svg><div><h3>' + x.n + '</h3><p class="dose">' + (x.sets ? x.sets + ' × ' + x.r + ', descanso ' + pause(x.d) : 'Esta semana no toca') + '</p><p class="soft">' + x.c + '</p>' + (past && x.sets ? '<div class="log">' + Array.from({ length: x.sets }, (_, i) => '<button class="set" data-a="set" data-v="' + d + '|' + x.k + '|' + (i + 1) + '" aria-label="' + x.n + ', serie ' + (i + 1) + '" aria-pressed="' + ((fz[x.k] || 0) > i) + '">' + (i + 1) + '</button>').join('') + (x.kg ? '<label class="kg"><input id="kg-' + x.k + '" data-kg="' + d + '|' + x.k + '" inputmode="decimal" autocomplete="off" value="' + (+kg ? n1(kg) : '') + '"> kg' + (was ? ', última vez ' + n1(was) : '') + '</label>' : '') + '</div>' : '') + '</div></li>'; }).join('') + '</ol>'
    + (past ? '<button class="b" style="margin-top:14px" data-a="gym" data-v="' + d + '" aria-pressed="' + !!o.gym + '">' + (o.gym ? 'Fuerza hecha' : 'Marcar fuerza como hecha') + '</button>' : '') + '<p class="soft s" style="margin-top:12px;max-width:62ch">Las agujetas suaves son normales. Con dolor punzante, o si te cambia la zancada, para y consúltalo con un fisio. Quita los saltos si te molestan el Aquiles, el sóleo o la tibia.</p></div>';
}
function nextGym(d) {
  if (!(S.cfg.gymDays || []).length) return '<div><h2>Fuerza</h2><p style="margin-top:6px;max-width:62ch">No tienes días de fuerza. Elígelos en Ajustes y el plan los coloca lejos de tus sesiones clave.</p></div>';
  for (let i = 1; i < 15; i++) { const x = E.add(d, i), w = workout(x); if (w && w.gym && w.alt !== 'easy') return '<div><h2>Próxima fuerza</h2><p style="margin:6px 0 12px">' + cap(long(x)) + ': ' + GYM[w.gym].t.toLowerCase() + '.</p><button class="b" data-a="go" data-v="' + x + '">Ver la sesión</button></div>'; }
  return '';
}
function vStrength() {
  const t = today(), by = {}; Object.keys(S.days).sort().forEach(d => Object.entries(S.days[d].kg || {}).forEach(([k, v]) => { if (FZ.X[k] && +v) (by[k] = by[k] || []).push([d, +v]); }));
  const n = new Set(S.act.other.filter(x => /Weight|Workout|Crossfit/i.test(x.type) && x.date > E.add(t, -28)).map(x => x.date).concat(Object.keys(S.days).filter(x => S.days[x].gym && x > E.add(t, -28) && x <= t))).size, ks = Object.keys(by);
  return '<section class="band" style="padding-top:0"><h2>Tu fuerza</h2><p style="margin:6px 0 12px;max-width:64ch">' + (n === 1 ? 'Una sesión' : n + ' sesiones') + ' en las últimas cuatro semanas.' + (ks.length ? '' : ' Apunta el peso en la sesión de fuerza y aquí verás cómo progresas.') + '</p>' + (ks.length ? '<table><thead><tr><th>Ejercicio</th><th>Primer peso</th><th>Último</th></tr></thead><tbody>' + ks.map(k => { const a = by[k], z = a[a.length - 1]; return '<tr><td>' + FZ.X[k].n + '</td><td>' + n1(a[0][1]) + ' kg</td><td><b>' + n1(z[1]) + ' kg</b></td></tr>'; }).join('') + '</tbody></table>' : '') + '</section>';
}
/* ---------- consejo tras cada actividad ---------- */
const acts = () => S.strava === 'ok' ? S.act.runs.concat(S.act.other) : [];
// Nuevas: de los últimos tres días y sin marcar como vistas
const unseen = () => S.seen ? acts().filter(a => a.date >= E.add(today(), -2) && !S.seen.includes(a.id)) : [];
// Varias carreras el mismo día se comentan juntas, en la última
function group(l) {
  return l.filter(a => Consejos.tipo(a) !== 'run' || !l.some(x => x.date === a.date && x.at > a.at && Consejos.tipo(x) === 'run')).map(a => {
    const g = Consejos.tipo(a) === 'run' ? ran(a.date) : []; if (g.length < 2) return a; const sum = k => g.reduce((q, x) => q + (x[k] || 0), 0);
    return { ...a, m: sum('m'), mov: sum('mov'), ela: sum('ela'), re: sum('re') || null, n: g.length, max: Math.max(...g.map(x => x.m)) };
  });
}
const fresh = () => group(unseen()).sort((a, b) => b.at - a.at).slice(0, S.seen0 ? 1 : 3);   // la primera vez, solo la última
function after(a) {
  const w = S.plan ? workout(a.date) : null, n = S.plan ? workout(E.add(a.date, 1)) : null, run = Consejos.tipo(a) === 'run', v = run && S.plan ? rev(a.date) : null;
  const gymDone = day(a.date).gym || S.act.other.some(x => x.date === a.date && Consejos.tipo(x) === 'gym');
  return Consejos.tras({ E, t: today(), a, runs: S.act.runs, other: S.act.other, days: S.days, cfg: S.cfg, plan: S.plan, w, v: v === 'loading' ? null : v, sig: n, fuerza: w && w.gym && w.alt !== 'easy' && a.date === today() && !gymDone ? GYM[w.gym].t : '' });
}
function afterBody(a, main) {
  const x = after(a), q = (x.ver ? '<button class="b" data-a="go" data-v="' + x.ver + '">' + (x.ver === E.add(today(), 1) ? 'Ver la sesión de mañana' : 'Ver esa sesión') + '</button>' : '') + (Consejos.tipo(a) === 'gym' && S.plan && (workout(a.date) || {}).gym && !day(a.date).gym ? '<button class="b" data-a="' + (main ? 'go' : 'gym') + '" data-v="' + a.date + '">' + (main ? 'Apuntar series y pesos' : 'Marcar fuerza como hecha') + '</button>' : '') + (S.sample && S.plan ? '<button class="b" data-a="askact" data-v="' + esc(a.id) + '">Preguntar al entrenador</button>' : '');
  return '<li><p class="soft s">' + esc(Consejos.nombre(a)) + ', ' + (a.date === today() ? 'hoy' : a.date === E.add(today(), -1) ? 'ayer' : DN[E.dow(a.date) - 1]) + '</p><h3>' + esc(x.t) + '</h3>' + x.l.map(p => '<p>' + esc(p) + '</p>').join('') + (q ? '<div class="row">' + q + '</div>' : '') + '</li>';
}
function vNew() { const l = fresh(); return l.length ? '<section class="band newact" aria-label="Consejos nuevos"><div class="row fzh"><h2>' + (l.length > 1 ? 'Consejos para tus últimas ' + l.length + ' actividades' : 'Consejo para tu última actividad') + '</h2><button class="b main" data-a="seen" data-v="">Entendido</button></div><ol class="acts">' + l.map(a => afterBody(a, 1)).join('') + '</ol></section>' : ''; }
function vAfter(d) { const f = d === today() ? fresh().map(a => a.id) : [], l = group(acts().filter(a => a.date === d)).filter(a => !f.includes(a.id)).sort((a, b) => a.at - b.at); return l.length ? '<div><h2>Consejo tras tu actividad</h2><ol class="acts">' + l.map(a => afterBody(a)).join('') + '</ol></div>' : ''; }
function vReady(d, w, o) {
  const key = w.kind === 'quality' || w.kind === 'long', b = (a, v, t, m) => '<button class="b' + (m ? ' main' : '') + '" data-a="' + a + '" data-v="' + v + '">' + t + '</button>';
  let h = '<div class="ready"><h2>¿Cómo llegas hoy?</h2><div class="row">' + [['good', 'Bien'], ['tired', 'Con cansancio'], ['pain', 'Con molestias'], ['sick', 'Con malestar']].map(x => '<button class="b" data-a="ready" data-v="' + d + '|' + x[0] + '" aria-pressed="' + (o.ready === x[0]) + '">' + x[1] + '</button>').join('') + '</div>';
  if (o.ready === 'good') h += '<p>Adelante con la sesión tal como está.</p>';
  if (o.ready === 'tired') h += o.alt ? '<p>Sesión ya ajustada. Si calentando te encuentras peor, para sin remordimientos.</p>' : key ? '<p>Hazla más corta o cámbiala por un rodaje. Si es la segunda vez esta semana, elige el rodaje.</p><div class="row">' + b('alt', d + '|short', 'Versión corta', 1) + b('alt', d + '|easy', 'Rodaje suave') + '</div>' : '<p>Es un día fácil: corre por sensaciones y olvida el ritmo. También vale acortarlo.</p><div class="row">' + b('alt', d + '|short', 'Versión corta', 1) + '</div>';
  if (o.ready === 'pain') h += '<p>Si duele más al correr, te hace cojear o cambia tu pisada, hoy no corras. Si sigue pasados unos días, que lo vea un fisio.</p><div class="row">' + b('skip', d, 'Descansar hoy', 1) + b('adapt', 'ill', 'Bajar varios días') + '</div>';
  if (o.ready === 'sick') h += '<p>Con fiebre o síntomas en el pecho no se entrena. Marca unos días y el plan te espera.</p><div class="row">' + b('adapt', 'ill', 'Pausar el plan', 1) + b('skip', d, 'Solo hoy') + '</div>';
  return h + '</div>';
}
function fuel(w) {
  const c = w.kind !== 'race' && w.min >= 75 && E.carbs(w.min); if (!c) return w.kind === 'race' ? 'Lo tienes minuto a minuto en la estrategia de la carrera.' : '';
  const R = nextA(), g = Math.max(1, Math.floor((w.min - 15) / c[2]));
  return 'Son ' + dur(w.min) + ': lleva agua y ' + (g > 1 ? g + ' geles' : 'un gel') + ', uno cada ' + c[2] + ' minutos.' + (R && R.m > 15000 ? ' Usa los mismos que tomarás en ' + esc(R.name) + ', para acostumbrar el estómago.' : '');
}
/* lo que corriste frente al plan, vuelta a vuelta */
function perf(id) {
  if (S.perf[id] || !mcp) return S.perf[id]; S.perf[id] = 'loading';
  let off; off = mcp.watchTool('Strava', 'get_activity_performance', { activity_id: id }, ev => {
    if (ev.type === 'data') { const p = body(ev.result); S.perf[id] = p && Array.isArray(p.laps) ? p : 'none'; render(); } else if (S.perf[id] === 'loading') { S.perf[id] = 'none'; render(); }
  }, { cache: { staleTime: 36e5, gcTime: 864e5 } });
  return S.perf[id];
}
function rev(d) { const w = workout(d), p = ran(d).slice().sort((a, b) => a.at - b.at).slice(0, 3).map(r => perf(r.id)); if (p.includes('loading')) return 'loading'; return E.review(w, [].concat(...p.filter(x => x && x.laps).map(x => x.laps))); }
function vRan(d, w, rs) {
  const k = kmOn(d), mv = rs.reduce((a, r) => a + r.mov, 0), v = rev(d);
  let t = '', x = '';
  if (v && v !== 'loading') {
    if (v.zone) { t = v.got >= v.want * .85 ? 'Trabajo hecho: ' : v.got >= v.want * .5 ? 'A medias: ' : 'Poco tiempo en el ritmo que tocaba: '; t += n1(Math.min(v.got, v.want)) + ' de ' + n1(v.want) + ' km a ' + range(v.zone) + ' o algo más rápido.' + (v.over > v.want * .4 ? ' Fuiste por encima del ritmo en ' + n1(v.over) + ' km: más rápido no es mejor si te impide recuperar.' : ''); }
    else if (v.lim) t = v.over > k * .3 ? n1(v.over) + ' de ' + n1(k) + ' km fueron más rápidos de lo que pide un día fácil. El límite está en ' + mmss(v.lim) + '.' : 'Ritmo fácil bien controlado.';
    if (v.drift > .05 && !ana(d, w, rs)) t += ' En la segunda mitad te costó un ' + n0(v.drift * 100) + ' % más de pulso el mismo ritmo: señal de salir algo rápido, calor o fondo por mejorar.';
    x = '<svg class="laps" id="laps" role="img" aria-label="Ritmo de cada vuelta"></svg><p class="soft s">Cada barra es una vuelta; más alta, más rápida.' + (v.zone ? ' En rojo, las que van al ritmo de la sesión.' : v.lim ? ' En rojo, las que pasan del ritmo fácil.' : '') + '</p><details data-w="vueltas"' + (S.open.vueltas ? ' open' : '') + '><summary><b>Ver vueltas</b></summary><table><thead><tr><th>Km</th><th>Ritmo</th><th>Pulso</th></tr></thead><tbody>' + v.laps.map(l => '<tr><td>' + (Math.round(l.km * 100) / 100).toLocaleString('es-ES') + '</td><td>' + mmss(l.p) + '</td><td>' + (l.hr ? n0(l.hr) : '–') + '</td></tr>').join('') + '</tbody></table></details>';
  }
  // Un test o una carrera dentro de una actividad más larga también actualiza ritmos
  let up = ''; const V = E.vdot(S.cfg.mark.m, S.cfg.mark.sec);
  if (E.diff(today(), d) < 30) for (const r of rs) { const p = S.perf[r.id]; if (!p || !p.best_efforts) continue; for (const [n, m] of [['Fastest5k', 5000], ['Fastest10k', 10000]]) { const b = p.best_efforts.find(e => e.type_value === n), sec = b && +b.value; if (sec > 600 && (w && w.alt === 'test' && m === 5000 ? Math.abs(E.vdot(m, sec) - V) > .3 : E.vdot(m, sec) > V + .8)) up = '<p style="margin-top:12px">Tus ' + m / 1000 + ' km más rápidos: <b>' + mmss(sec) + '</b>. ' + (E.vdot(m, sec) > V ? 'Estás mejor de lo que dice tu marca.' : 'Es algo menos de lo que dice tu marca; bajar los ritmos te hará entrenar mejor.') + '</p><button class="b main" style="margin-top:10px" data-a="mark" data-v="' + m + '|' + sec + '">Actualizar mis ritmos</button>'; } }
  return '<div class="ana"><h2>Análisis de tu carrera</h2><p style="margin-top:6px;max-width:62ch">' + esc(t || (w ? verdict(w, k, mv / k) : 'Todavía no había plan este día.')) + '</p>' + vAna(ana(d, w, rs)) + '<div class="cmp"><span></span><small class="soft">Plan</small><small class="soft">Corrido</small><span>Distancia</span><b>' + (w && w.km ? n1(w.km) + ' km' : w ? 'Descanso' : '–') + '</b><b>' + n1(k) + ' km</b><span>Ritmo medio</span><b>' + (w && w.km ? mmss(w.min * 60 / w.km) : '–') + '</b><b>' + mmss(mv / k) + '</b></div>' + (v === 'loading' ? '<p class="soft s">Leyendo tus vueltas…</p>' : x) + up + '<p class="s" style="margin-top:10px">' + rs.map(r => slink(r.id, 'Ver en Strava')).filter(x => x[0] === '<').join(', ') + '</p></div>';
}
/* pregunta al entrenador: solo si la persona lo pide */
function vChat() {
  if (!S.sample) return '';
  const w = workout(S.sel || today()), q = (w && w.kind === 'quality' ? ['¿Cómo caliento para esta sesión?'] : w && w.kind === 'long' ? ['¿Qué desayuno antes de esta tirada?'] : ['¿Por qué tengo que ir tan lento hoy?']).concat('¿Voy bien para mi objetivo?', 'Solo tengo 40 minutos, ¿qué hago?');
  return '<section class="band ask"><h2>Pregunta a tu entrenador</h2><p class="soft s" style="margin-top:6px;max-width:62ch">Responde Claude con tu plan y tus últimas dos semanas delante. Es una IA: puede equivocarse y no sustituye a un médico.</p><div id="chat" aria-live="polite">' + S.chat.map(c => '<p class="q">' + esc(c.q) + '</p><p class="a">' + esc(c.a) + '</p>').join('') + '</div>' + (S.chat.length ? '' : '<div class="row" style="margin:16px 0">' + q.map(x => '<button class="b" data-a="say" data-v="' + esc(x) + '">' + esc(x) + '</button>').join('') + '</div>') + '<form id="fq" class="qf"><input id="qi" maxlength="400" aria-label="Tu pregunta" placeholder="Escribe tu pregunta"><button class="b main" type="submit"' + (S.asking ? ' disabled' : '') + '>Preguntar</button></form></section>';
}
async function say(q) {
  if (S.asking || !q) return; const c = { q, a: 'Pensando…' }; S.asking = true; S.chat.push(c); S.busy = false; if (document.activeElement) document.activeElement.blur(); render();
  const t = today(), d = S.sel || t, m = E.monday(t), P = S.plan.P, days = [];
  for (let i = -3; i < 12; i++) { const x = E.add(m, i), w = workout(x); if (w) days.push(x + ' ' + DN[E.dow(x) - 1] + ': ' + w.title + (w.km ? ' (' + n1(w.km) + ' km, ' + w.min + ' min)' : '') + (w.gym ? ' + ' + GYM[w.gym].t : '') + (state(x) ? ' [' + MARK[state(x)] + ']' : '')); }
  const runs = S.act.runs.filter(r => r.date >= E.add(t, -14)).map(r => r.date + ' ' + n1(r.m / 1000) + ' km a ' + mmss(r.mov / (r.m / 1000)) + (r.re != null ? ', esfuerzo ' + r.re : '')), feel = Object.keys(S.days).filter(x => x >= E.add(t, -14) && x <= t && (S.days[x].rpe || S.days[x].note || S.days[x].ready)).map(x => x + ' ' + [FEEL[S.days[x].rpe] || '', S.days[x].note || '', ({ tired: 'con cansancio', pain: 'con molestias', sick: 'con malestar' })[S.days[x].ready] || ''].filter(Boolean).join(', '));
  const sys = 'Eres un entrenador de running prudente y directo. Responde en español de España, en texto plano sin markdown, en 120 palabras como mucho. Usa solo los datos de abajo y, si falta algo, dilo. No diagnostiques: ante dolor persistente o síntomas, recomienda parar y consultar a un profesional. No puedes cambiar el plan: si conviene un cambio, di qué botón usar. Botones: en Hoy, «Versión corta», «Rodaje suave», «Mover a otro día» y «Saltar»; en Plan, «Viaje o vacaciones», «Enfermedad o molestias» y «Semana complicada»; en Ajustes, marca de referencia, volumen y progresión.\n\nHoy es ' + t + '. Sesión que está mirando: ' + d + ', ' + ((workout(d) || {}).title || 'ninguna') + ((workout(d) || {}).gym ? '. Fuerza de ese día: ' + gymList(workout(d)).filter(x => x.sets).map(x => x.n + ' ' + x.sets + ' × ' + x.r).join(', ') : '') + '.\nRitmos por km: fácil ' + range(P.E) + ', umbral ' + range(P.T) + ', series ' + range(P.I) + '.\nCarreras: ' + (S.races.filter(x => x.date >= t).map(x => x.name + ' ' + x.date + ' ' + distName(x.m) + (x.prio === 'A' ? ' (objetivo' : ' (preparatoria') + (x.goal ? ', quiere ' + hms(x.goal) : '') + ', hoy daría ' + hms(E.predict(S.plan.V, x.m)) + ')').join('; ') || 'ninguna') + '.\nPlan:\n' + days.join('\n') + '\nCorrido en 14 días:\n' + (runs.join('\n') || 'sin datos') + '\nSensaciones: ' + (feel.join('; ') || 'ninguna anotada');
  const msgs = [{ role: 'user', content: sys + '\n\nPregunta: ' + S.chat[0].q }]; S.chat.slice(0, -1).forEach((x, i) => { msgs.push({ role: 'assistant', content: x.a }, { role: 'user', content: S.chat[i + 1].q }); });
  const put = a => { c.a = a; const e = view.querySelector('#chat .a:last-child'); if (e) e.textContent = a; };
  try { const r = await S.sample(msgs, { cache: false, onText: x => put(x.text) }); put(r.text); }
  catch (e) { if (e && e.code === 'not_granted') { S.sample = null; S.chat = []; } else put(e && e.code === 'rate_limited' ? 'Has hecho muchas preguntas seguidas. Prueba dentro de un rato.' : 'No he podido responder. Vuelve a intentarlo.'); }
  S.asking = false; render();
}
const amt = s => s.km ? (s.km < 1 ? s.km * 1000 + ' m' : n1(s.km) + ' km') : s.sec < 120 ? s.sec + ' s' : s.sec / 60 + ' min';
function count(R) { const n = E.diff(R.date, today()), now = E.predict(S.plan.V, R.m); return '<div><h2>' + esc(R.name) + '</h2><p style="margin-top:6px">' + (n ? 'Faltan <b>' + n + ' días</b>. ' : 'Es <b>hoy</b>. ') + 'Con tu forma actual, unos <b>' + hms(now) + '</b>' + (R.goal ? '; tu objetivo es ' + hms(R.goal) : '') + '.</p></div>'; }
function verdict(w, k, p) {
  if (!w || !w.km) return 'Tocaba descansar.';
  if (w.kind === 'easy' && p < w.P.E[0] - 8) return 'Más rápido de lo que pedía un día fácil.';
  if (k < w.km * .7) return 'Más corta de lo previsto.'; if (k > w.km * 1.3) return 'Bastante más larga de lo previsto.';
  return 'Sesión cumplida.';
}

function bars(ws) {                                             // [{l, plan, done, cur, race, tip}]
  const top = Math.max(10, ...ws.map(w => Math.max(w.plan || 0, w.done || 0))), step = ws.length > 16 ? 3 : ws.length > 8 ? 2 : 1;
  return '<div class="wk" role="img" aria-label="Kilómetros por semana: ' + esc(ws.map(w => w.tip).join('; ')) + '">' + ws.map((w, i) => '<div class="' + (w.cur ? 'cur ' : '') + (w.race ? 'rz' : '') + '" title="' + esc(w.tip) + '"><span>' + n0(w.done && !w.cur || !w.plan ? w.done || 0 : w.plan) + '</span><span class="t">' + (w.plan ? '<i style="height:' + 100 * w.plan / top + '%"></i>' : '') + (w.done ? '<u style="height:' + 100 * w.done / top + '%"></u>' : '') + '</span><span>' + ((ws.length - 1 - i) % step ? '' : esc(w.l)) + '</span></div>').join('') + '</div>';
}
function vPlan() {
  const t = today(), R = nextA(), m0 = E.monday(t), W = S.plan.weeks;
  let h = '<section class="band"><h1>' + (R ? esc(R.name) + (E.diff(R.date, t) > 13 ? ', en ' + Math.ceil(E.diff(R.date, t) / 7) + ' semanas' : ', ya está aquí') : 'Mantener la forma') + '</h1><p class="soft" style="margin-top:10px;max-width:62ch">' + (R ? 'El volumen sube hasta ' + n0(Math.max(...W.map(w => w.km))) + ' km, descarga cada ' + (S.cfg.ramp === 'low' ? 'tercera' : 'cuarta') + ' semana y baja antes de competir para que llegues con las piernas descansadas.' : 'Sin carrera objetivo el plan construye base durante ocho semanas. Añade una en Carreras.') + '</p>';
  h += bars(W.map(w => ({ l: +w.monday.slice(8) + '/' + +w.monday.slice(5, 7), plan: w.km, done: w.monday <= m0 ? w.days.reduce((a, d) => a + kmOn(d), 0) : 0, cur: w.monday === m0, race: w.days.some(d => (S.plan.byDate[d] || {}).kind === 'race'), tip: 'semana del ' + short(w.monday) + ', ' + w.km + ' km previstos' })));
  h += '<div class="leg"><span><i style="background:var(--easy)"></i>Previsto</span><span><i style="background:var(--blue)"></i>Corrido</span><span><i style="background:var(--coral)"></i>Semana con carrera</span></div>' + kept() + '</section>' + vAdapt() + '<section class="band" style="padding-top:0"><div class="row" style="justify-content:space-between;margin-bottom:14px"><h2>Semana a semana</h2>' + (S.dl ? '<button class="b" data-a="cal" data-v="">Pasar a mi calendario</button>' : '') + '</div>';
  h += W.map(w => {
    const open = S.open[w.monday] ?? (w.monday === m0 || (E.dow(t) >= 6 && w.monday === E.add(m0, 7)));
    return '<details data-w="' + w.monday + '"' + (open ? ' open' : '') + '><summary><b>' + short(w.monday) + ' a ' + short(w.end) + '</b><span class="km">' + w.km + ' km</span><small class="soft">' + PHASE[w.phase] + (w.deload ? ', semana de descarga' : '') + (w.adj ? ', aligerada por ti' : '') + (w.off ? ', con días adaptados' : w.back ? ', vuelta gradual' : '') + '</small></summary><ul class="dl">' + w.days.map(d => { const x = workout(d), st = state(d); return '<li><button data-a="go" data-v="' + d + '"><span class="soft">' + DL[E.dow(d) - 1] + ' ' + (+d.slice(8)) + '</span><span class="' + ({ quality: 'q', long: 'q', race: 'r', rest: 'o' })[x.kind] + '">' + esc(x.title) + (x.gym ? '<br><small class="soft" style="font-weight:400">' + GYM[x.gym].t + '</small>' : '') + '</span><small class="soft">' + (st ? MARK[st] : x.km ? n1(x.km) + ' km' : '') + '</small></button></li>'; }).join('') + '</ul>' + (w.adj ? '<p style="margin-bottom:18px"><button class="b" data-a="unadj" data-v="' + w.monday + '">Volver al volumen original</button></p>' : '') + '</details>';
  }).join('');
  return h + '</section>';
}

function kept() {
  const t = today(), ds = []; for (let i = 1; i <= 28; i++) { const d = E.add(t, -i); if (S.plan.byDate[d]) ds.push(d); }
  const key = ds.filter(d => ['quality', 'long', 'race'].includes(workout(d).kind)); if (S.strava !== 'ok' || key.length < 2) return '';
  const ok = key.filter(d => state(d) === 'done').length, pl = ds.reduce((a, d) => a + workout(d).km, 0), dn = ds.reduce((a, d) => a + kmOn(d), 0);
  return '<p style="margin-top:18px;max-width:62ch">En los últimos ' + ds.length + ' días has hecho <b>' + ok + ' de ' + key.length + '</b> sesiones clave y el <b>' + n0(100 * dn / Math.max(1, pl)) + ' %</b> de los kilómetros.</p>';
}
function vAdapt() {
  const t = today(), act = brk().filter(b => b.to >= E.add(t, -10)).sort((a, b) => a.from < b.from ? -1 : 1), b = S.bk, lv = x => LEVEL.find(l => l[0] === x) || LEVEL[0];
  let h = '<section class="band adapt"><h2>¿Se te complica algo?</h2><p class="soft" style="margin:6px 0 14px;max-width:62ch">Dímelo y recoloco el plan. Antes de aplicarlo ves qué cambia, y siempre puedes quitarlo.</p>';
  h += act.map(x => '<div class="bk"><span><b>' + WHYBK[x.kind] + '</b>, del ' + short(x.from) + ' al ' + short(x.to) + '<br><small class="soft">' + lv(x.level)[1] + '</small></span><button class="b" data-a="unbreak" data-v="' + esc(x.id) + '">Quitar</button></div>').join('');
  if (!b) return h + '<div class="row">' + Object.entries(WHYBK).map(([k, n]) => '<button class="b" data-a="adapt" data-v="' + k + '">' + (k === 'trip' ? 'Viaje o vacaciones' : n) + '</button>').join('') + '</div></section>';
  return h + '<form id="fb2"><h3>' + (b.kind === 'trip' ? 'Viaje o vacaciones' : WHYBK[b.kind]) + '</h3><div class="f2"><label class="l">Desde<input type="date" data-b="from" min="' + E.add(t, -14) + '" value="' + esc(b.from) + '"></label><label class="l">Hasta<input type="date" data-b="to" min="' + t + '" value="' + esc(b.to) + '"></label></div><fieldset><legend>¿Cuánto podrás entrenar?</legend><div class="opt">' + LEVEL.map(l => '<button type="button" class="b" data-a="lvl" data-v="' + l[0] + '" aria-pressed="' + (b.level === l[0]) + '">' + l[1] + '<small>' + l[2] + '</small></button>').join('') + '</div></fieldset><div id="bp">' + preview() + '</div><div class="row"><button class="b main" type="submit">Adaptar el plan</button><button class="b" type="button" data-a="adapt" data-v="">Cancelar</button></div></form></section>';
}
function badBk(b) { const t = today(); if (!/^\d{4}-\d\d-\d\d$/.test(b.from) || !/^\d{4}-\d\d-\d\d$/.test(b.to)) return 'Elige las dos fechas.'; if (b.to < b.from) return 'La fecha final tiene que ser posterior a la inicial.'; if (E.diff(b.to, b.from) > 27) return 'Como mucho cuatro semanas. Si vas a parar más, rehaz el plan a la vuelta desde Ajustes.'; if (b.to < t) return 'Tiene que incluir hoy o días futuros.'; if (E.diff(t, b.from) > 14) return 'Como mucho puede empezar hace dos semanas.'; return ''; }
function preview() {
  const b = S.bk, e = badBk(b); if (e) return '<p class="err">' + e + '</p>';
  const n = E.build(S.cfg, S.races, S.weeks, opts([b])), ch = n.weeks.map((w, i) => [w, S.plan.weeks[i]]).filter(([w, o]) => o && w.end >= today() && Math.abs(w.km - o.km) >= 2).slice(0, 5), R = S.races.filter(r => r.date >= b.from && r.date <= E.add(b.to, 7));
  return '<div class="tip"><h3>Qué cambia</h3>' + (ch.length ? '<ul>' + ch.map(([w, o]) => '<li>Semana del ' + short(w.monday) + ': de ' + o.km + ' a <b>' + w.km + ' km</b></li>').join('') + '</ul>' : '<p style="margin:4px 0 0">Los kilómetros casi no se mueven; solo cambia el tipo de sesión.</p>') + (R.length ? '<p style="margin:8px 0 0">Ojo: ' + R.map(r => esc(r.name)).join(' y ') + ' cae en estos días o justo después. No la quito, pero plantéatela sin buscar marca.</p>' : '') + '</div>';
}

function guide(r) {
  const sec = r.goal || E.predict(S.plan.V, r.m), min = sec / 60, kg = +S.cfg.kg || 0, c = E.carbs(min), per = (a, b) => kg ? 'entre ' + n0(a * kg) + ' y ' + n0(b * kg) + ' g de hidratos' : 'entre ' + a + ' y ' + b + ' g de hidratos por kilo de peso';
  const g = []; if (c) for (let x = c[2]; x <= min - 12; x += c[2]) g.push(x);
  const kmAt = x => n1(Math.min(r.m / 1000, x * 60 / (sec / (r.m / 1000))));
  return { sec, gels: g, kmAt, steps: [
    ...(min >= 75 ? [[min > 150 ? 'Los dos días antes' : 'El día antes', 'Come ' + per(min > 150 ? 8 : 6, min > 150 ? 12 : 8) + ' al día: arroz, pasta, pan, patata. Menos fibra y grasa de lo normal.']] : [['El día antes', 'Come normal y sin experimentos. En una carrera así las reservas no son el límite.']]),
    ['Tres horas antes', 'Desayuna ' + per(1, 2) + ', algo que ya hayas probado antes de entrenar.'],
    ['Calentamiento', r.m <= 12000 ? '15 minutos suaves y 4 progresivos de 20 segundos. Termina 10 minutos antes de la salida.' : r.m <= 25000 ? '10 minutos suaves y 3 progresivos. Llega al cajón con margen.' : '5 minutos de trote y movilidad. El primer kilómetro es tu calentamiento.'],
    ['Durante', g.length ? 'Un gel de 25 g en los minutos ' + g.join(', ').replace(/, (\d+)$/, ' y $1') + ' (km ' + g.map(kmAt).join('; ') + '). Bebe unos sorbos en cada avituallamiento. Si no has practicado con tantos, toma los que tu estómago ya conoce.' : 'No necesitas geles. Agua si hace calor.'],
    ['Si se tuerce', 'Si a mitad vas peor de lo previsto, afloja 5 a 10 segundos por kilómetro y reagrúpate. Es mejor ceder un minuto pronto que diez al final.']] };
}
const far = r => { const n = E.predict(S.plan.V, r.m); return r.goal && n > r.goal * 1.02 && r.date >= today() ? '<p>Estos parciales son los de tu objetivo. Con tu forma de hoy tocaría salir a <b>' + mmss(n / (r.m / 1000)) + '</b> para acabar en <b>' + hms(n) + '</b>. Decídelo la semana de la carrera.</p>' : ''; };
const BAG = ['Dorsal e imperdibles', 'Zapatillas ya rodadas', 'Reloj cargado', 'Geles probados', 'Vaselina o antirrozaduras', 'Ropa seca para después', 'Camiseta vieja para el cajón', 'Hora y transporte a la salida'];
function vMode(r) {
  const G = guide(r), sp = E.splits(r.m, G.sec), all = r.m <= 12000 ? sp.filter((x, i) => i % 2 || i === sp.length - 1) : sp, pc = x => mmss(x), K = r.m / 1000, a = E.splits(r.m, G.sec);
  return '<section class="band hero mode"><button class="b" data-a="mode" data-v="">Salir del modo carrera</button><p style="margin-top:22px">' + esc(r.name) + '</p><h1>' + hms(G.sec) + '</h1><p style="margin-top:8px">' + pc(G.sec / K) + ' de media por kilómetro</p>' + far(r) + '<ol class="plan3"><li><b>' + pc(a[0].pace) + '</b><span>hasta el km ' + n0(K * .15) + '. Tiene que parecerte fácil.</span></li><li><b>' + pc(a[Math.floor(a.length / 2)].pace) + '</b><span>hasta el km ' + n0(K * .75) + '. Constante, a tu aire.</span></li><li><b>' + pc(a[a.length - 1].pace) + '</b><span>hasta la meta. Aquí se compite.</span></li></ol><table class="big"><thead><tr><th>Km</th><th>Tiempo de paso</th></tr></thead><tbody>' + all.map(x => '<tr><td>' + n1(x.km) + '</td><td>' + hms(x.t) + '</td></tr>').join('') + '</tbody></table>' + (G.gels.length ? '<p class="gel">Geles en los kilómetros ' + G.gels.map(G.kmAt).join('; ') + '.</p>' : '') + '</section>';
}

function vRaces() {
  const t = today(), up = S.races.filter(r => r.date >= t).sort((a, b) => a.date < b.date ? -1 : 1), past = S.races.filter(r => r.date < t);
  let h = '<section class="band"><h1>Tus carreras</h1><p class="soft" style="margin:10px 0 30px;max-width:62ch">El plan se construye hacia las que marques como objetivo. Las preparatorias entran sin romper el ciclo.</p>' + (up.length && !S.rd ? '<div class="row" style="margin:-14px 0 30px"><button class="b main" data-a="tofind" data-v="">Buscar otra carrera</button></div>' : '');
  if (!up.length) h += '<p style="margin-bottom:24px">Aún no tienes ninguna. Elige una y el plan se rehace solo.</p>';
  for (const r of up) {
    const now = E.predict(S.plan.V, r.m), gap = r.goal ? now - r.goal : 0, sp = E.splits(r.m, r.goal || now), o = S.open['r' + r.id];
    h += '<article class="race a"><div><h2>' + esc(r.name) + '</h2><p class="soft">' + cap(long(r.date)) + ' de ' + r.date.slice(0, 4) + ', ' + distName(r.m).toLowerCase() + (CAT.ficha(r.id) ? '. <a href="' + esc(CAT.ficha(r.id).base.url) + '" target="_blank" rel="noopener">Web oficial</a>' : '') + '</p></div><div class="nums"><div><b>' + E.diff(r.date, t) + '</b><span>días</span></div><div><b>' + hms(now) + '</b><span>con tu forma de hoy</span></div>' + (r.goal ? '<div><b>' + hms(r.goal) + '</b><span>objetivo, a ' + mmss(r.goal / (r.m / 1000)) + ' /km</span></div>' : '') + '</div>';
    if (r.goal) h += '<p>' + (gap <= 0 ? (r.m > 25000 ? 'Por velocidad ya te da. En maratón manda el fondo que acumules hasta el día.' : 'Tu forma actual ya da para el objetivo.') : gap / now < .03 ? 'Te separan ' + mmss(gap) + ': exigente y alcanzable con un buen ciclo.' : 'Te separan ' + mmss(gap) + ', un ' + n1(100 * gap / now) + ' %. Es mucho para el tiempo que queda; el plan entrena a un ritmo intermedio para no quemarte.') + '</p>';
    { const need = r.m > 40000 ? 28 : r.m > 20000 ? 15 : r.m > 9000 ? 7 : 4, lg = Math.max(0, ...Object.values(S.plan.byDate).filter(w => w.kind === 'long' && w.date < r.date).map(w => w.km)); if (lg && lg < need && r.date >= today()) h += '<p>Tu tirada más larga antes de esta carrera será de <b>' + n1(lg) + ' km</b>. Subir más rápido desde donde estás aumentaría el riesgo de lesión, así que ve a terminarla sin mirar el tiempo o elige una distancia menor.</p>'; }
    h += '<div class="row"><button class="b" data-a="prio" data-v="' + r.id + '|A" aria-pressed="' + (r.prio === 'A') + '">Objetivo</button><button class="b" data-a="prio" data-v="' + r.id + '|B" aria-pressed="' + (r.prio !== 'A') + '">Preparatoria</button><button class="b" data-a="edit" data-v="' + r.id + '">' + (r.goal ? 'Cambiar tiempo' : 'Elegir tiempo') + '</button>' + (S.ask === r.id ? '<button class="b main" data-a="del" data-v="' + r.id + '">Sí, eliminar</button><button class="b" data-a="ask" data-v="">No</button>' : '<button class="b" data-a="ask" data-v="' + r.id + '">Eliminar</button>') + '</div>';
    h += '<details data-w="r' + esc(r.id) + '"' + (o ? ' open' : '') + '><summary><b>Estrategia y parciales</b><span class="km">' + hms(r.goal || now) + '</span></summary><button class="b main" data-a="mode" data-v="' + esc(r.id) + '">Modo carrera</button><dl class="guide">' + guide(r).steps.map(x => '<dt>' + x[0] + '</dt><dd>' + x[1] + '</dd>').join('') + '</dl><h3>La bolsa</h3><div class="bag">' + BAG.map((x, i) => i === 3 && !guide(r).gels.length ? '' : '<button data-a="bag" data-v="' + esc(r.id) + '|' + i + '" aria-pressed="' + (r.bag || []).includes(i) + '">' + x + '</button>').join('') + '</div><h3>Parciales</h3><p>Primer 15 % algo más lento, centro constante y último cuarto apretando.</p>' + far(r) + '<table style="margin:14px 0"><thead><tr><th>Km</th><th>Ritmo</th><th>Tiempo de paso</th></tr></thead><tbody>' + sp.map(s => '<tr><td>' + n1(s.km) + '</td><td>' + mmss(s.pace) + '</td><td>' + hms(s.t) + '</td></tr>').join('') + '</tbody></table></details></article>';
  }
  const mm = up.filter(r => r.prio === 'A'), big = mm.find((r, i) => i && r.m > 25000 && E.diff(r.date, mm[i - 1].date) < 43 && mm[i - 1].m > 15000);
  if (big) h += '<div class="tip" style="margin:8px 0 24px"><h3>Dos objetivos muy juntos</h3><p style="margin-bottom:0">Con menos de seis semanas entre ambas, afinar para las dos te deja sin fondos largos. Marca una de ellas como preparatoria.</p></div>';
  h += vAdd();
  if (past.length) h += '<h2 style="margin:36px 0 10px">Ya corridas</h2><ul class="dl">' + past.map(r => { const a = ran(r.date).sort((x, y) => y.m - x.m)[0]; return '<li style="padding:8px 0">' + esc(r.name) + ', ' + short(r.date) + (a ? ': ' + n1(a.m / 1000) + ' km en ' + hms(a.ela) : '') + '</li>'; }).join('') + '</ul>';
  return h + '</section>';
}
/* ---------- buscar carrera y plantear objetivo ---------- */
const WC = { M: 'maratón', H: 'media', 10: '10 km', 5: '5 km' }, BEST = { M: 'FastestMarathon', H: 'FastestHalfMarathon', 10: 'Fastest10k', 5: 'Fastest5k' };
const weeksTo = d => Math.max(0, Math.floor(E.diff(d, today()) / 7)), okDate = d => /^\d{4}-\d\d-\d\d$/.test(d || '') && d >= today() && E.diff(d, today()) <= 400;
function draftCfg(d) {                                           // lo que hay escrito en el alta, si ya da para un plan
  const sec = parseT(d.t, +d.m), b = +d.baseKm, l = +d.longKm, ld = +d.longDay; if (!sec || !(b >= 6) || !(l >= 2) || l > b || d.runDays.length < 2) return null;
  return { ...toCfg({ ...d, peakKm: Math.max(b, +d.peakKm || 0) }, sec, [...d.runDays, ld], ld, d.qDays.filter(x => x !== ld).slice(0, 2)), start: today() };
}
const nowCfg = () => S.cfg || (S.draft && draftCfg(S.draft));
function proy(cfg, races, r) {                                   // el plan que saldría con esta carrera
  const P = E.build(cfg, races.filter(x => x.id !== r.id && x.date !== r.date).concat({ ...r, id: r.id || 'nueva', goal: null }), S.weeks, opts()), t = today();
  const W = Object.values(P.byDate).filter(w => w.date >= t && w.date < r.date), lg = Math.max(0, ...W.filter(w => w.kind === 'long').map(w => w.km)), real = S.sum && S.sum.avg > 5;
  return { P, lg, largo: Math.max(lg, real ? S.sum.long : cfg.longKm), pico: Math.max(real ? S.sum.avg : cfg.baseKm, ...P.weeks.filter(w => w.end >= t && w.end < r.date).map(w => w.km)), sem: weeksTo(r.date), hoy: E.predict(P.V, r.m), q: W.filter(w => w.kind === 'quality').length };
}
const FIT = ['Poco tiempo para prepararla', 'Llegas justo', 'Llegas con margen'];
function fit(k) {
  const cfg = nowCfg(); if (!cfg) return -1; const key = k + today() + JSON.stringify(cfg) + (S.sum ? S.sum.long : ''); S.fits = S.fits || {};
  if (!(key in S.fits)) { const f = CAT.ficha(k), p = proy(cfg, [], { id: k, name: f.name, date: f.date, m: f.m, prio: 'A' }); S.fits[key] = CAT.nivel(f.m, p.largo, p.pico); }
  return S.fits[key];
}
function insText(r) {
  const i = CAT.inscripcion(r, today());
  return { abierta: 'Inscripción abierta' + (i.lim ? ' hasta el ' + short(i.lim) : ''), cerrada: 'Inscripción cerrada', pronto: i.lim ? 'La inscripción abre el ' + short(i.lim) : 'La inscripción abre pronto', agotada: 'Agotada', espera: 'Agotada, con lista de espera', sorteo: 'Sorteo de dorsales cerrado', mira: 'Mira la inscripción en su web' }[i.t];
}
const chosen = k => S.cfg ? !!race(k) : !!(S.draft && S.draft.picks[k]);
function vRes() {
  const f = S.bf || {}, l = CAT.buscar(f, today()), n = S.bn || 6; let h = '', mes = '';
  if (!l.length) return '<p style="padding:16px 0">Ninguna carrera encaja con esa búsqueda. Quita algún filtro o escribe la tuya abajo.</p>';
  l.slice(0, n).forEach(({ r, d }) => {
    const m = r.date.slice(0, 7); if (m !== mes) { h += (mes ? '</ul>' : '') + '<h3>' + cap(MES[+m.slice(5) - 1]) + ' de ' + m.slice(0, 4) + '</h3><ul class="cr">'; mes = m; }
    h += '<li><span class="cd"><b>' + +r.date.slice(8) + '</b>' + DN[E.dow(r.date) - 1].slice(0, 3) + '</span><div><b>' + esc(r.name) + '</b><br><span class="soft s">' + esc(r.city) + (r.est ? '. Fecha estimada, sin confirmar' : '') + '<br>' + (r.d.length > 1 && r.ins ? cap(distName(r.d[0])) + ': ' + insText(r).toLowerCase() : insText(r)) + '. <a href="' + esc(r.url) + '" target="_blank" rel="noopener">Ver web<span class="vh"> de ' + esc(r.name) + '</span></a></span></div><div class="cb">'
      + d.map(x => { const k = CAT.clave(r, x), q = fit(k), on = chosen(k); return '<button type="button" class="b" data-a="cat" data-v="' + k + '" aria-pressed="' + on + '" aria-label="' + esc((on ? 'Elegida: ' : 'Elegir ') + r.name + ', ' + distName(x) + (q < 0 ? '' : '. ' + FIT[q])) + '">' + distName(x) + '<small>' + (on ? 'Elegida' : q < 0 ? 'Elegir' : FIT[q]) + '</small></button>'; }).join('') + '</div></li>';
  });
  return h + '</ul>' + (l.length > n ? '<button type="button" class="b" data-a="mas" data-v="">Ver más carreras (' + (l.length - n) + ')</button>' : '');
}
function vFind() {
  const f = S.bf || {}, ms = [...new Set(CAT.LISTA.map(r => r.date).filter(d => d >= today()).map(d => d.slice(0, 7)))].sort();
  const sel = (k, t, o) => '<label class="l">' + t + '<select data-q="' + k + '">' + o.map(x => '<option value="' + x[0] + '"' + ((f[k] || '') === x[0] ? ' selected' : '') + '>' + x[1] + '</option>').join('') + '</select></label>';
  return '<div class="find" role="search"><label class="l">Nombre o ciudad<input id="bq" data-q="q" type="search" maxlength="60" autocomplete="off" placeholder="Por ejemplo, Girona" value="' + esc(f.q) + '"></label><div class="f2">' + sel('dist', 'Distancia', [['', 'Todas'], ['5', '5 km'], ['10', '10 km'], ['H', 'Media maratón'], ['M', 'Maratón']]) + sel('zona', 'Zona', CAT.ZONAS) + sel('mes', 'Mes', [['', 'Cualquiera']].concat(ms.map(m => [m, cap(MES[+m.slice(5) - 1]) + ' ' + m.slice(0, 4)]))) + '</div><div><button type="button" class="b" data-a="abierta" data-v="" aria-pressed="' + !!f.abierta + '">Solo con inscripción abierta</button></div><div id="bres" aria-live="polite">' + vRes() + '</div><p class="soft s">Lista revisada el ' + short(CAT.REVISADO) + ' de ' + CAT.REVISADO.slice(0, 4) + ' con webs oficiales y calendarios de carreras. Confirma la fecha en la web oficial antes de pagar. Aún sin fecha oficial: ' + CAT.SINFECHA.join(', ').replace(/, ([^,]+)$/, ' y $1') + '.</p></div>';
}
/* r: la carrera elegida; goalT: el tiempo escrito. Devuelve qué es realista y qué plan sale */
function vGoal(r, cfg, races, goalT) {
  if (!r || !okDate(r.date) || !(+r.m > 0)) return '';
  if (!cfg) return '<p>Rellena tu marca y tus kilómetros de arriba y aquí verás qué tiempos son realistas para ti.</p>';
  r = { ...r, m: +r.m }; const c = CAT.clase(r.m), last = races.filter(x => x.prio === 'A' && x.id !== r.id).map(x => x.date).sort().pop(), out = r.prio === 'B' && (!last || last < r.date);
  const p = proy(cfg, races, { ...r, prio: out ? 'A' : r.prio || 'A' }), n = CAT.nivel(r.m, p.largo, p.pico), K = r.m / 1000, days = E.diff(r.date, today()), L = CAT.metas({ m: r.m, hoy: p.hoy, semanas: p.sem, largo: p.largo, pico: p.pico }), b = S.best && S.best[BEST[c]], g = goalT ? parseT(goalT, r.m) : null;
  const mk = distName(cfg.mark.m).toLowerCase() + ' (' + hms(cfg.mark.sec) + ')', tm = '<b>' + hms(p.hoy) + '</b>, a ' + mmss(p.hoy / K) + ' /km';
  let h = '<p>' + (n === 2 && c !== 'M' ? 'Con tu marca de ' + mk + ', hoy correrías esta carrera en unos ' + tm + '.' : 'Por velocidad, tu marca de ' + mk + ' equivale en esta distancia a ' + tm + ', si ya tuvieras el fondo que pide.') + (b && DIST.some(x => x[0] === r.m) ? ' Tu mejor ' + WC[c] + ' de ' + today().slice(0, 4) + ': ' + hms(b) + '.' : '') + '</p>';
  h += '<div class="nums"><div><b>' + days + '</b><span>' + (days === 1 ? 'día' : 'días') + ' para la carrera</span></div>' + (p.lg ? '<div><b>' + n1(p.lg) + ' km</b><span>tu tirada más larga</span></div>' : '') + '<div><b>' + n0(p.pico) + ' km</b><span>tu semana más cargada</span></div>' + (p.q ? '<div><b>' + p.q + '</b><span>' + (p.q === 1 ? 'sesión' : 'sesiones') + ' de series o ritmo</span></div>' : '') + '</div>';
  h += '<p><b>' + FIT[n] + '.</b> ' + (n === 2 ? (p.sem < 2 ? 'Ya tienes el trabajo hecho: toca llegar con las piernas frescas.' : 'El plan cubre lo que pide la distancia.') : (p.largo < CAT.FONDO[c][0] ? 'Tu tirada más larga sería de ' + n1(p.largo) + ' km y conviene llegar a unos ' + CAT.FONDO[c][0] + '. ' : 'Tu volumen semanal es bajo para esta distancia. ') + (n ? 'Mejor un objetivo prudente.' : 'Elige una distancia menor o una fecha más lejana, o ve solo a terminarla.')) + '</p>';
  const D = { seguro: 'Para disfrutar y acabar con fuerzas', realista: p.sem < 2 ? 'Lo que vales hoy' : 'Si sigues el plan', ambicioso: 'Si todo sale bien' };
  h += '<div class="opt">' + L.map(x => '<button type="button" class="b" data-a="meta" data-v="' + hms(x.s) + '" aria-pressed="' + (g === x.s) + '">' + hms(x.s) + '<small>' + cap(x.k) + ', a ' + mmss(x.s / K) + ' /km. ' + D[x.k] + '</small></button>').join('') + '<button type="button" class="b" data-a="meta" data-v="" aria-pressed="' + !goalT + '">Sin tiempo<small>Correrla sin mirar el reloj</small></button></div>';
  if (g && g < L[L.length - 1].s * .995) h += '<p><b>' + hms(g) + ' es mucho pedir</b> para las semanas que quedan: un ' + n1(100 * (1 - g / p.hoy)) + ' % más rápido que hoy. Puedes guardarlo, pero el plan entrenará como mucho un 3 % por encima de tu forma actual.</p>';
  if (c === 'M') h += '<p class="soft s">En maratón los cálculos suelen salir optimistas, así que ya llevan tiempo añadido. En <a href="https://pubmed.ncbi.nlm.nih.gov/27570626/" target="_blank" rel="noopener">un estudio con 2.303 corredores</a>, la fórmula más usada se quedó corta en diez minutos o más para la mitad.</p>';
  const near = races.filter(x => x.id !== r.id && x.date >= today()).map(x => ({ x, d: Math.abs(E.diff(x.date, r.date)) })).filter(o => o.d && o.d <= (Math.max(o.x.m, r.m) > 25000 ? 28 : Math.max(o.x.m, r.m) > 15000 ? 13 : 5))[0];
  if (near) h += '<p>Queda a ' + near.d + (near.d === 1 ? ' día' : ' días') + ' de ' + esc(near.x.name) + '. Es poco para recuperar: corre una de las dos sin forzar.</p>';
  if (out) h += '<p>Como preparatoria se quedaría fuera, porque tu plan ' + (last ? 'termina el ' + short(last) : 'no tiene aún carrera objetivo') + '. Márcala como objetivo para que llegue hasta ella.</p>';
  return h;
}
const goalRace = () => vGoal(S.rd, S.cfg, S.races, S.rd.goalT);
const picks = () => Object.keys(S.draft.picks).filter(k => S.draft.picks[k]).map(k => ({ ...CAT.ficha(k), prio: S.draft.picks[k] })).filter(x => x.date >= today()).sort((a, b) => a.date < b.date ? -1 : 1).map(({ base, ...x }) => x);
const ownRace = () => S.draft.cName || S.draft.cDate ? { id: 'r' + Date.now().toString(36), name: String(S.draft.cName || '').trim(), date: S.draft.cDate || '', m: +(S.draft.cM || 10000) } : null;
function goalSetup() { const P = picks(), own = ownRace(), A = P.find(x => x.prio === 'A') || (own && { ...own, prio: 'A' }); return A && okDate(A.date) ? (A.name ? '<h3>' + esc(A.name) + '</h3>' : '') + vGoal(A, draftCfg(S.draft), P, S.draft.goalT) : '<p>Sin carrera objetivo, el plan será de ocho semanas para ganar forma. Puedes añadir una cuando quieras.</p>'; }
const refreshGoal = () => { const a = $('#ro'), b = $('#ob'); if (a && S.rd) a.innerHTML = goalRace(); if (b && S.draft) { b.innerHTML = goalSetup(); if ($('#bres')) $('#bres').innerHTML = vRes(); } };

function vAdd() {
  const d = S.rd;
  if (!d) return '<section class="race" id="buscar"><h2>Busca tu próxima carrera</h2><p class="soft" style="max-width:62ch">Elige una y verás qué tiempo es realista con tus entrenos y qué plan te saldría antes de guardarla.</p>' + vFind() + '<div class="row"><span>¿No está en la lista?</span><button class="b" data-a="add" data-v="">Escribir otra carrera</button></div></section>';
  const c = CAT.ficha(d.id || d.preset), inputs = '<label class="l">Nombre<input id="rn" data-r="name" maxlength="80" value="' + esc(d.name) + '"></label><div class="f2"><label class="l">Fecha<input id="rf" type="date" data-r="date" value="' + esc(d.date) + '"></label><label class="l">Distancia<select id="rm" data-r="m">' + DIST.map(x => '<option value="' + x[0] + '"' + (+d.m === x[0] ? ' selected' : '') + '>' + x[1] + '</option>').join('') + (DIST.some(x => x[0] === +d.m) ? '' : '<option value="' + (+d.m) + '" selected>' + n1(d.m / 1000) + ' km</option>') + '</select></label></div>';
  return '<section class="race" id="buscar"><h2 id="rh" tabindex="-1">' + (c || d.id ? esc(d.name) : 'Nueva carrera') + '</h2><form id="fr">' + (c ? '<p class="soft">' + cap(long(d.date)) + ' de ' + d.date.slice(0, 4) + ', ' + distName(+d.m).toLowerCase() + (c.base.est ? '. Fecha estimada, sin confirmar' : '') + '. ' + (!d.id && c.m === c.base.d[0] ? insText(c.base) + '. ' : '') + '<a href="' + esc(c.base.url) + '" target="_blank" rel="noopener">Ver web</a></p><details data-w="datos"' + (S.open.datos ? ' open' : '') + '><summary>Cambiar nombre, fecha o distancia</summary><div class="stack2" style="padding-bottom:18px;gap:16px">' + inputs + '</div></details>' : inputs)
    + '<h3>¿Qué tiempo buscas?</h3><div id="ro" class="goal">' + goalRace() + '</div><label class="l" style="max-width:260px">Otro tiempo<input id="rg" data-r="goalT" inputmode="text" autocomplete="off" placeholder="' + (+d.m > 15000 ? '1:32:00' : '41:30') + '" value="' + esc(d.goalT) + '"></label><h3>¿Cómo la vas a correr?</h3><div class="opt">' + [['A', 'Objetivo', 'El plan se construye para llegar aquí en tu mejor momento.'], ['B', 'Preparatoria', 'Entra en el plan de otra carrera sin romperlo.']].map(o => '<button type="button" class="b" data-a="como" data-v="' + o[0] + '" aria-pressed="' + ((d.prio || 'A') === o[0]) + '">' + o[1] + '<small>' + o[2] + '</small></button>').join('') + '</div><p class="err" id="re" role="alert"></p><div class="row"><button class="b main" type="submit">Guardar y rehacer mi plan</button><button class="b" type="button" data-a="cancel" data-v="">Cancelar</button></div></form></section>';
}

function vForm() {
  if (S.strava !== 'ok') return vAdvice() + '<section class="band"><h1>Tu forma</h1><p style="margin-top:12px">' + (S.strava === 'loading' ? 'Leyendo tus actividades de Strava…' : esc(stravaMsg())) + '</p></section>';
  const t = today(), m0 = E.monday(t), ws = []; for (let i = 11; i >= 0; i--) { const m = E.add(m0, -7 * i); ws.push({ l: +m.slice(8) + '/' + +m.slice(5, 7), done: weekKm(m), cur: !i, tip: 'semana del ' + short(m) + ', ' + n0(weekKm(m)) + ' km' }); }
  const six = S.act.runs.filter(r => r.date >= E.add(t, -42)), P = S.plan.P, mix = [0, 0, 0];
  six.forEach(r => { const p = r.mov / (r.m / 1000); mix[p >= P.E[0] - 5 ? 0 : p > P.T[1] + 5 ? 1 : 2] += r.m / 1000; });
  const tot = mix[0] + mix[1] + mix[2] || 1, pc = mix.map(x => Math.round(100 * x / tot));
  const re = (a, b) => S.act.runs.concat(S.act.other).filter(r => r.date > E.add(t, -a) && r.date <= E.add(t, -b)).reduce((s, r) => s + (r.re || 0), 0), wk = re(7, 0), avg = re(35, 7) / 4, q = avg ? wk / avg : 1;
  let h = vAdvice() + '<section class="band" style="padding-top:0"><h1>' + (pc[1] > 35 ? 'Demasiados kilómetros a medio gas' : pc[0] >= 70 ? 'Buen reparto entre fácil y fuerte' : 'Así estás entrenando') + '</h1><p class="soft" style="margin-top:10px;max-width:64ch">' + (pc[1] > 35 ? 'Van demasiado rápidos para recuperar y demasiado lentos para mejorar tu umbral. Lo habitual en fondo es que cerca del 80 % sea fácil.' : 'Referencia habitual en fondo: cerca del 80 % de los kilómetros en ritmo fácil.') + '</p>';
  const col = ['var(--easy)', 'var(--ink)', 'var(--coral)'], nm = ['Fácil', 'A medio gas', 'Fuerte'], rg = ['más lento de ' + mmss(P.E[0] - 5), 'entre ambos', 'más rápido de ' + mmss(P.T[1] + 5)];
  h += '<div class="mix" role="img" aria-label="Reparto: ' + nm.map((n, i) => n + ' ' + pc[i] + ' %').join(', ') + '">' + mix.map((x, i) => x ? '<i style="flex:' + x + ';background:' + col[i] + '"></i>' : '').join('') + '</div><div class="mixl">' + nm.map((n, i) => '<div><b>' + pc[i] + ' %</b><i style="display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:6px;background:' + col[i] + '"></i>' + n + '<br><span class="soft">' + rg[i] + '</span></div>').join('') + '</div><p class="soft s" style="margin-top:12px">Últimas seis semanas, según el ritmo medio de cada salida. Las series quedan promediadas con su calentamiento.</p></section>';
  h += '<section class="band" style="padding-top:0"><div class="cols"><div><h2>Kilómetros por semana</h2>' + bars(ws) + '</div><div class="stack2"><div><h2>Carga de esta semana</h2><div class="load"><div>Últimos 7 días<span style="width:' + 72 * wk / Math.max(wk, avg, 1) + '%"><b>' + n0(wk) + '</b></span></div><div>Media anterior<span class="prev" style="width:' + 72 * avg / Math.max(wk, avg, 1) + '%"><b>' + n0(avg) + '</b></span></div></div><p>' + (q > 1.4 ? 'Muy por encima de lo habitual. Prioriza dormir y no añadas intensidad.' : q < .7 ? 'Por debajo de lo habitual: estás descargando.' : 'En línea con lo que tu cuerpo conoce.') + '</p><p class="soft s">Suma del esfuerzo relativo de Strava, con fuerza y bici incluidas. La media es de las cuatro semanas previas.</p></div></div></div></section>';
  h += vStrength();
  const G = shoes(), l20 = S.act.runs.slice(-20);
  if (G.length) { const mx = Math.max(800, ...G.map(g => g.km)), one = G.map(g => ({ g, c: l20.filter(r => r.gear === g.id).length })).sort((a, b) => b.c - a.c)[0]; h += '<section class="band" style="padding-top:0"><h2>Tus zapatillas</h2><p class="soft" style="margin:6px 0 14px;max-width:64ch">A partir de 600 a 800 km muchas pierden amortiguación. No es una fecha de caducidad: revisa la suela y cómo te notas las piernas.</p><div class="shoe">' + G.map(g => '<div><b>' + esc(g.n) + '</b><span><i style="width:' + 100 * g.km / mx + '%"' + (g.km > 700 ? ' class="old"' : '') + '></i></span><b>' + n0(g.km) + ' km</b></div>').join('') + '</div>' + (one.c >= l20.length * .8 && l20.length > 9 ? '<p>Has corrido ' + one.c + ' de tus últimas ' + l20.length + ' salidas con ' + esc(one.g.n) + '. Alternar con otro par reparte la carga y alarga la vida de ambos.</p>' : '') + '</section>'; }
  const be = S.best || {};
  h += '<section class="band" style="padding-top:0"><h2>Qué puedes correr hoy</h2><p class="soft" style="margin:6px 0 12px;max-width:64ch">Calculado con tu marca de referencia: ' + distName(S.cfg.mark.m).toLowerCase() + ' en ' + hms(S.cfg.mark.sec) + '. En maratón el cálculo es optimista si te faltan fondos largos.</p><table><thead><tr><th>Distancia</th><th>Hoy</th><th>Ritmo</th><th>Mejor del año</th></tr></thead><tbody>' + DIST.map((x, i) => { const p = E.predict(S.plan.V, x[0]), b = be[['Fastest5k', 'Fastest10k', 'FastestHalfMarathon', 'FastestMarathon'][i]]; return '<tr><td>' + ['5 km', '10 km', 'Media', 'Maratón'][i] + '</td><td><b>' + hms(p) + '</b></td><td>' + mmss(p / (x[0] / 1000)) + '</td><td>' + (b ? hms(b) : '–') + '</td></tr>'; }).join('') + '</tbody></table></section>';
  h += '<section class="band" style="padding-top:0"><h2>Últimas salidas</h2><table style="margin-top:12px"><thead><tr><th>Día</th><th>Km</th><th>Ritmo</th><th>Esfuerzo</th></tr></thead><tbody>' + S.act.runs.slice(-8).reverse().map(r => '<tr><td>' + slink(r.id, DL[E.dow(r.date) - 1] + ' ' + short(r.date)) + '</td><td>' + n1(r.m / 1000) + '</td><td>' + mmss(r.mov / (r.m / 1000)) + '</td><td>' + (r.re == null ? '–' : n0(r.re)) + '</td></tr>').join('') + '</tbody></table><p class="soft s" style="margin-top:12px">Datos de Strava' + (S.at ? ', leídos a las ' + new Date(S.at).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }) : '') + '. <button class="b" data-a="retry" data-v="">Actualizar</button></p></section>';
  return h;
}

/* ---------- ajustes y primer uso ---------- */
function suggest() {
  const u = S.sum, z = S.zones, r5 = x => Math.round(x / 5) * 5, d = { m: WEB ? '5000' : '10000', t: '', baseKm: WEB ? '' : 30, peakKm: WEB ? '' : 40, longKm: WEB ? '' : 12, runDays: WEB ? [2, 4, 7] : [2, 4, 6, 7], longDay: 7, qDays: WEB ? [4] : [2, 4], gymDays: [], hrmax: '', ramp: 'mid', place: 'gym', kg: '' };
  if (z && z[4] && z[4].min) d.hrmax = Math.round(z[4].min / .97);
  if (u && u.avg > 5) {
    d.baseKm = Math.round(u.avg); d.peakKm = Math.max(d.baseKm + 2, r5(u.avg * 1.15)); d.longKm = Math.round(Math.max(2, Math.min(u.long, 22)));
    const n = Math.max(3, Math.min(6, Math.round(u.perWeek)));
    d.runDays = [1, 2, 3, 4, 5, 6, 7].sort((a, b) => (b === 7) - (a === 7) || u.runDays[b] - u.runDays[a] || b - a).slice(0, n).sort((a, b) => a - b);
    const mid = d.runDays.filter(x => x < 6); d.qDays = [[2, 4], [2, 5], [3, 5], [1, 4]].find(p => p.every(x => mid.includes(x))) || mid.slice(0, 1);
    // Hasta tres días: los que ya usas, mejor si uno cae en series y sin quedar pegados
    const gc = [1, 2, 3, 4, 5, 6, 7].filter(i => u.gym[i] >= 2), sc = a => a.reduce((x, i) => x + u.gym[i] - (a.includes(i + 1) ? 2 : 0), 0) + (a.some(i => d.qDays.includes(i)) ? 3 : 0); let bg = [];
    for (let m = 1; m < 1 << gc.length; m++) { const a = gc.filter((_, i) => m >> i & 1); if (a.length <= 3 && (!bg.length || sc(a) > sc(bg))) bg = a; }
    d.gymDays = bg;
    if (u.best) { d.m = String(nearDist(u.best.m)); d.t = hms(E.predict(u.best.v, +d.m)); }
  }
  return d;
}
const nearDist = m => DIST.reduce((a, x) => Math.abs(Math.log(x[0] / m)) < Math.abs(Math.log(a / m)) ? x[0] : a, 5000);
const fromCfg = c => ({ m: String(c.mark.m), t: hms(c.mark.sec), baseKm: c.baseKm, peakKm: c.peakKm, longKm: c.longKm, runDays: [...c.runDays], longDay: c.longDay, qDays: [...c.qDays], gymDays: [...(c.gymDays || [])], hrmax: c.hrmax || '', ramp: c.ramp || 'mid', place: c.place || 'gym', kg: c.kg || '' });
const one = (k, on, list) => '<div class="opt">' + list.map(l => '<button type="button" class="b" data-a="one" data-v="' + k + '|' + l[0] + '" aria-pressed="' + (on === l[0]) + '">' + l[1] + (l[2] ? '<small>' + l[2] + '</small>' : '') + '</button>').join('') + '</div>';
const chips = (k, on) => '<div class="chips">' + DL.map((l, i) => '<button type="button" class="chip" data-a="chip" data-v="' + k + '|' + (i + 1) + '" aria-label="' + DN[i] + '" aria-pressed="' + on.includes(i + 1) + '">' + l + '</button>').join('') + '</div>';
function fields(d) {
  const b = S.sum && S.sum.best;
  return '<fieldset><legend>Tu marca de referencia</legend><p class="soft s">De aquí salen todos los ritmos. Usa tu forma de ahora, no tu mejor marca histórica. Si no tienes ninguna, pon lo que tardarías hoy en 5 km.' + (b ? ' Tu mejor esfuerzo reciente: ' + n1(b.m / 1000) + ' km en ' + hms(b.ela) + ' el ' + short(b.date) + '.' : '') + '</p><div class="f2"><label class="l">Distancia<select id="fm" data-f="m">' + DIST.map(x => '<option value="' + x[0] + '"' + (String(x[0]) === String(d.m) ? ' selected' : '') + '>' + x[1] + '</option>').join('') + '</select></label><label class="l">Tiempo<input id="ft" data-f="t" placeholder="45:00" value="' + esc(d.t) + '"></label><label class="l">Pulso máximo<input id="fh" data-f="hrmax" type="number" min="120" max="230" value="' + esc(d.hrmax) + '"></label></div></fieldset>'
    + '<fieldset><legend>Volumen</legend><div class="f2"><label class="l">Km por semana ahora<input id="fb" data-f="baseKm" type="number" min="1" max="200" value="' + esc(d.baseKm) + '"></label><label class="l">Km máximos<input id="fp" data-f="peakKm" type="number" min="10" max="220" value="' + esc(d.peakKm) + '"></label><label class="l">Salida más larga reciente<input id="fl" data-f="longKm" type="number" min="2" step="any" max="40" value="' + esc(d.longKm) + '"></label></div></fieldset><fieldset><legend>Progresión</legend>' + one('ramp', d.ramp, RAMPS) + '</fieldset>'
    + '<fieldset><legend>Días que corres</legend>' + chips('runDays', d.runDays) + '</fieldset><fieldset><legend>Días de series o ritmo</legend>' + chips('qDays', d.qDays) + '<p class="soft s">Dos como mucho, sin que queden seguidos.</p></fieldset>'
    + '<fieldset><legend>Días de fuerza</legend>' + chips('gymDays', d.gymDays) + one('place', d.place, [['gym', 'En el gimnasio'], ['home', 'En casa']]) + '<p class="soft s">El plan elige cada sesión: pierna completa una vez por semana, y torso o movilidad cerca de tus sesiones clave y carreras.</p></fieldset><label class="l" style="max-width:240px">Peso en kg (opcional)<input id="fk" data-f="kg" type="number" min="35" max="180" value="' + esc(d.kg) + '"></label><p class="soft s" style="margin-top:-16px">Solo para calcular los hidratos antes de una carrera.</p><label class="l" style="max-width:240px">Día de la tirada larga<select id="fd" data-f="longDay">' + DN.map((n, i) => '<option value="' + (i + 1) + '"' + (+d.longDay === i + 1 ? ' selected' : '') + '>' + cap(n) + '</option>').join('') + '</select></label><p class="err" id="fe"></p>';
}
function vSetup() {
  if (!S.draft || (!S.touched && S.strava === 'ok')) { const o = S.draft || {}; S.draft = { ...suggest(), cName: o.cName, cDate: o.cDate, cM: o.cM, goalT: o.goalT, picks: o.picks || (WEB ? {} : { 'nassos-2026': 'B', 'mitja-bcn-2027': 'A' }) }; }
  const d = S.draft, u = S.sum;
  let h = notice() + '<section class="band hero"><h1>Vamos a montar tu plan</h1><p style="margin-top:12px">' + (S.strava === 'loading' ? 'Leyendo tus últimas doce semanas…' : u && u.avg > 5 ? 'He leído tus últimas doce semanas y he rellenado lo que ya sé. Cambia lo que no encaje.' : 'Rellena estos datos y tendrás el plan al momento.') + '</p>';
  if (u && u.avg > 5) h += '<ul class="keys" style="padding-bottom:8px"><li><b>' + n0(u.avg) + '</b>km por semana</li><li><b>' + n1(u.perWeek) + '</b>salidas por semana</li><li><b>' + n1(u.long) + '</b>km la más larga del mes</li></ul>';
  h += '</section>' + vNew() + '<section class="band"><form id="fs"><fieldset><legend>¿Para qué carrera entrenas?</legend><p class="soft s">' + 'Búscala y elígela. Si aún no tienes ninguna, sigue adelante: el plan sirve para ganar forma.' + (WEB || S.picked ? '' : ' Te propongo la Mitja como objetivo y la Nassos de camino.') + '</p>' + (picks().length ? '<div class="pre">' + picks().map(p => '<div><span><b>' + esc(p.name) + '</b><br><span class="soft s">' + cap(long(p.date)) + ', ' + distName(p.m).toLowerCase() + '</span></span><span class="row">' + [['A', 'Objetivo'], ['B', 'Preparatoria'], ['', 'Quitar']].map(o => '<button type="button" class="b" data-a="pick" data-v="' + p.id + '|' + o[0] + '"' + (o[0] ? ' aria-pressed="' + (p.prio === o[0]) + '"' : ' aria-label="Quitar ' + esc(p.name) + '"') + '>' + o[1] + '</button>').join('') + '</span></div>').join('') + '</div>' : '') + vFind() + '<details data-w="propia"' + (S.open.propia ? ' open' : '') + '><summary>No está en la lista: escribirla</summary><div class="f2" style="padding-bottom:18px"><label class="l">Nombre<input id="cn" data-f="cName" maxlength="80" value="' + esc(d.cName || '') + '"></label><label class="l">Fecha<input id="cd" data-f="cDate" type="date" min="' + E.add(today(), 7) + '" value="' + esc(d.cDate || '') + '"></label><label class="l">Distancia<select id="cm" data-f="cM">' + DIST.map(x => '<option value="' + x[0] + '"' + (+(d.cM || 10000) === x[0] ? ' selected' : '') + '>' + x[1] + '</option>').join('') + '</select></label></div></details></fieldset>' + fields(d).replace(/<p class="err" id="fe"><\/p>$/, '') + '<fieldset><legend>Tu objetivo</legend><div id="ob" class="goal">' + goalSetup() + '</div><label class="l" style="max-width:260px">Otro tiempo<input id="fg" data-f="goalT" autocomplete="off" placeholder="1:32:00" value="' + esc(d.goalT) + '"></label></fieldset><p class="err" id="fe" role="alert"></p><div><button class="b main" type="submit">Crear mi plan</button></div></form></section>';
  return h;
}
// Con Strava leído no hace falta formulario: el plan se crea solo y se puede cambiar después
function autoPlan() {
  if (WEB || S.cfg || S.touched || S.picked || S.dbState !== 'ok' || S.strava !== 'ok' || !S.raw.a || !S.raw.b || !S.sum || S.sum.avg < 6) return;
  if (!S.zones && !S.zt) { S.zt = setTimeout(() => { S.zt = -1; autoPlan(); }, 4000); return; } if (!S.zones && S.zt !== -1) return;
  const d = suggest(), sec = parseT(d.t, +d.m), longDay = +d.longDay; if (!sec) return; const q = d.qDays.filter(x => x !== longDay);
  S.cfg = { ...toCfg(d, sec, [...new Set([...d.runDays, longDay])].sort((a, b) => a - b), longDay, q), start: today(), auto: true };
  if (!S.races.length) { S.races = ['nassos-2026', 'mitja-bcn-2027'].map(CAT.ficha).filter(p => p && p.date >= today()).map(({ base, ...p }) => ({ ...p, prio: p.id === 'mitja-bcn-2027' ? 'A' : 'B', goal: null })); S.races.forEach(x => save('races/' + x.id, x)); }
  save('settings/main', S.cfg); S.draft = null; S.was = S.cfg.baseKm; rebuild(); render();
}
function vCfg() {
  if (!S.draft) S.draft = fromCfg(S.cfg);
  return '<section class="band"><h1>Ajustes</h1><p class="soft" style="margin:10px 0 30px;max-width:62ch">Al guardar se rehace lo que queda de plan. Tus sensaciones y notas se conservan.</p><form id="fs">' + fields(S.draft) + '<div class="row"><button class="b main" type="submit">Guardar y rehacer el plan</button><button class="b" type="button" data-a="fresh" data-v="">Rellenar con mi Strava de hoy</button></div></form></section>' + vAccount();
}
function readForm() {
  const d = S.draft, m = +d.m, sec = parseT(d.t, m), e = t => { $('#fe').textContent = t; return null; };
  if (!sec) return e('Escribe el tiempo de tu marca, por ejemplo 45:00 o 1:39:20.');
  if (d.runDays.length < 2) return e('Elige al menos dos días para correr.');
  if (!(+d.baseKm >= 6)) return e('Fondo es para quien ya corre al menos 6 km por semana. Si empiezas de cero, alterna caminar y correr unas semanas y vuelve.');
  if (!(+d.longKm >= 2) || +d.longKm > +d.baseKm) return e('Escribe tu salida más larga del último mes. No puede ser mayor que lo que corres por semana.');
  if (!(+d.peakKm >= +d.baseKm)) return e('Los kilómetros máximos no pueden ser menos que los actuales.');
  const longDay = +d.longDay, runDays = [...new Set([...d.runDays, longDay])].sort((a, b) => a - b), q = d.qDays.filter(x => x !== longDay).sort((a, b) => a - b);
  if (q.length > 2) return e('Deja dos días de series como mucho.');
  if (q.length === 2 && (q[1] - q[0] === 1 || q[1] - q[0] === 6)) return e('Separa los dos días de series al menos un día.');
  return toCfg(d, sec, runDays, longDay, q);
}
function toCfg(d, sec, runDays, longDay, q) {
  return { mark: { m: +d.m, sec }, baseKm: +d.baseKm, peakKm: +d.peakKm, longKm: +d.longKm, runDays: [...new Set([...runDays, ...q])].sort((a, b) => a - b), longDay, qDays: q, gymDays: [...d.gymDays], hrmax: +d.hrmax || null, ramp: d.ramp, place: d.place, kg: +d.kg || null };
}
// Un cambio de estructura invalida los intercambios futuros de días
function dropSwaps() { for (const d in S.days) if (d >= today() && (S.days[d].src || S.days[d].alt)) setDay(d, { src: null, alt: null }); }

/* ---------- perfil de la sesión ---------- */
function lapsChart() {
  const s = $('#laps'); if (!s) return; const v = rev(S.sel || today()), W = s.clientWidth, H = s.clientHeight; if (!v || v === 'loading' || !W) return;
  const L = v.laps, T = L.reduce((a, l) => a + l.sec, 0), sp = L.map(l => 1000 / l.p), ref = v.zone || (v.lim ? [v.lim, v.lim] : null), hi = Math.max(...sp, ref ? 1000 / ref[0] : 0), lo = Math.min(...sp, ref ? 1000 / ref[1] : 9) * .72, y = x => (H - 18) * (x - lo) / (hi - lo); let x = 0, o = '';
  L.forEach((l, i) => { const w = W * l.sec / T, h = y(sp[i]), hot = v.zone ? l.in || l.over : l.over; o += '<rect x="' + x.toFixed(1) + '" y="' + (H - h).toFixed(1) + '" width="' + Math.max(1, w - 2).toFixed(1) + '" height="' + h.toFixed(1) + '" rx="2" class="' + (hot ? 'h' : '') + '"><title>' + n1(l.km) + ' km a ' + mmss(l.p) + (l.hr ? ', ' + n0(l.hr) + ' ppm' : '') + '</title></rect>'; x += w; });
  if (ref) { const yy = H - y(1000 / (v.zone ? (ref[0] + ref[1]) / 2 : ref[0])); o += '<line x1="0" x2="' + W + '" y1="' + yy + '" y2="' + yy + '"/><text x="0" y="' + Math.max(12, yy - 5) + '">' + (v.zone ? 'Ritmo pedido, ' + range(ref) : 'Límite fácil, ' + mmss(ref[0])) + '</text>'; }
  s.setAttribute('viewBox', '0 0 ' + W + ' ' + H); s.innerHTML = o;
}
function draw() {
  lapsChart();
  const s = $('#prof'); if (!s) return;
  const w = workout(S.sel || today()), W = s.clientWidth, H = s.clientHeight, g = w.segs, T = g.reduce((a, x) => a + x.sec, 0) || 1; if (!W) return;
  const v = x => 1000 / E.paceMid(w.P, x.z), lo = 1.2, hi = Math.max(4.5, ...g.map(v)), y = x => (H - 34) * (v(x) - lo) / (hi - lo);
  let x = 0, o = '', lab = 0;
  const body = g.map((q, i) => { const a = x, b = x += W * q.sec / T; return { q, i, a, b, h: y(q) }; });
  body.forEach(({ q, i, a, b, h }) => { const hot = !['E', 'REC'].includes(q.z); o += '<rect data-i="' + i + '" x="' + a.toFixed(1) + '" y="' + (H - h).toFixed(1) + '" width="' + Math.max(1, b - a - (g.length > 1 && b < W ? 2 : 0)).toFixed(1) + '" height="' + h.toFixed(1) + '" fill="' + (q.rest ? '#3d3d3b' : hot ? '#ff3b2b' : '#8b8b87') + '"/>'; });
  const edge = Math.max(16, (W - 1160) / 2), hot = body.filter(b => !b.q.rest && !['E', 'REC'].includes(b.q.z)), tg = hot[0] || body[0];
  if (tg) { const lx = Math.min(Math.max(tg.a + 4, edge), W - 130); o += '<text x="' + lx + '" y="' + (H - Math.max(...(hot.length ? hot : body).map(b => b.h)) - 10) + '">' + (w.steps.some(q => q.effort) ? 'Fuerte, por esfuerzo' : range(w.P[tg.q.z]) + ' min/km') + '</text>'; }
  s.setAttribute('viewBox', '0 0 ' + W + ' ' + H); s.innerHTML = o;
  s.onpointermove = s.onpointerdown = e => { const i = e.target.dataset && e.target.dataset.i; if (i == null) return; const q = g[i], t0 = g.slice(0, i).reduce((a, z) => a + z.sec, 0); $('#cap').textContent = 'Minuto ' + Math.round(t0 / 60) + ': ' + (q.rest ? 'recuperación, ' + Math.round(q.sec) + ' s trotando' : (q.sec < 120 ? Math.round(q.sec) + ' s' : mmss(q.sec) + ' min') + ' a ' + range(w.P[q.z]) + ' /km, ' + (q.km < 1 ? Math.round(q.km * 1000) + ' m' : n1(q.km) + ' km')); };
}

/* ---------- acciones ---------- */
const act = {
  tofz() { const e = $('#fuerza'); if (e) e.scrollIntoView(); },
  mkf(v) { S.mkf = v; render(); },
  fav(v) { const f = S.mk.fav || []; S.mk = { ...S.mk, fav: f.includes(v) ? f.filter(x => x !== v) : f.concat(v) }; saveMk(); render(); },
  mkdel(v) { const was = S.mk; S.mk = { fav: (was.fav || []).filter(x => x !== v), own: (was.own || []).filter(x => x.id !== v) }; saveMk(); render(); toast('Marca quitada', () => { S.mk = was; saveMk(); render(); }); },
  consejos() { go('forma'); const e = $('#consejos'); if (e) e.scrollIntoView(); },
  day(v) { S.sel = v; S.move = false; render(); },
  go(v) { S.sel = v; S.move = false; go('hoy'); scrollTo(0, 0); },
  tab(v) { go(v); scrollTo(0, 0); },
  autook() { S.cfg = { ...S.cfg }; delete S.cfg.auto; save('settings/main', S.cfg); render(); },
  fit(v) { const w = workout(v); dlFile('fondo-' + v + '.fit', E.fitFile(w, short(v) + ' ' + w.title, bpm), 'application/octet-stream', 'Impórtalo en connect.garmin.com'); S.open.reloj = true; render(); },
  gpx(v) { const R = S.routes[v]; dlFile('ruta-' + v + '.gpx', E.gpx(R.name || 'Ruta ' + v, pts(R)), 'application/gpx+xml', 'Ábrela con Garmin Connect en el móvil'); },
  feel(v) { const d = S.sel || today(); setDay(d, { rpe: day(d).rpe === +v ? null : +v }); render(); },
  done(v) { setDay(v, { status: day(v).status === 'done' ? null : 'done' }); render(); },
  skip(v) { const on = day(v).status === 'skip'; tx(on ? 'Sesión recuperada' : 'Sesión saltada. No hace falta recuperarla', () => setDay(v, { status: on ? null : 'skip' })); },
  ready(v) { const [d, x] = v.split('|'); setDay(d, { ready: day(d).ready === x ? null : x }); render(); },
  alt(v) { const [d, x] = v.split('|'), on = day(d).alt === x; tx(on ? 'Sesión original recuperada' : 'Sesión cambiada', () => setDay(d, { alt: on ? null : x })); },
  set(v) {
    const [d, k, q] = v.split('|'), i = +q, L = gymList(workout(d)), x = L.find(y => y.k === k), fz = { ...(day(d).fz || {}) }, was = fz[k] || 0;
    const full = f => L.every(y => (f[y.k] || 0) >= y.sets), before = full(fz); fz[k] = was === i ? i - 1 : i; if (!fz[k]) delete fz[k];
    const now = full(fz); setDay(d, { fz: Object.keys(fz).length ? fz : null, ...(now ? { gym: true } : before ? { gym: null } : {}) }); S.busy = false; render();
    if ((fz[k] || 0) > was) { if (now) { toast('Fuerza terminada'); $('#rest').hidden = true; } else FZ.rest(x.d, fz[k] >= x.sets ? 'Descansa y pasa al siguiente ejercicio' : 'Descansa: ' + x.n.toLowerCase()); }
  },
  seen() { const keep = new Set(acts().filter(a => a.date >= E.add(today(), -14)).map(a => a.id)); S.seen = [...new Set(S.seen.concat(unseen().map(a => a.id)))].filter(x => keep.has(x)); S.seen0 = false; save('settings/seen', { ids: S.seen }); render(); },
  askact(v) { const a = group(acts()).find(x => x.id === v); if (!a) return; if (S.tab !== 'hoy' || (S.sel || today()) !== a.date) { S.sel = a.date; go('hoy'); } say('¿Qué me aconsejas después de esta actividad? ' + Consejos.nombre(a) + ', ' + long(a.date) + (a.re != null ? ', esfuerzo ' + a.re : '')); const c = $('.ask'); if (c) c.scrollIntoView({ block: 'start' }); },
  gym(v) { setDay(v, { gym: day(v).gym ? null : true }); render(); },
  adapt(v) { S.bk = v ? { kind: v, from: today(), to: E.add(today(), v === 'ill' ? 3 : 6), level: v === 'ill' ? 'none' : v === 'trip' ? 'easy' : 'soft' } : null; if (S.tab !== 'plan') go('plan'); else render(); const f = $('#fb2'); if (f) f.scrollIntoView({ block: 'center' }); },
  lvl(v) { S.bk.level = v; S.busy = false; render(); },
  unbreak(v) { tx('Ajuste quitado', () => { delete S.breaks[v]; save('breaks/' + v, null); }); },
  replan() { tx('Plan rehecho desde hoy', () => { const base = Math.round(Math.max(6, S.sum.avg)); S.cfg = { ...S.cfg, start: today(), baseKm: base, peakKm: Math.max(base, Math.min(S.cfg.peakKm, Math.round(base * 1.6) + 2)), longKm: Math.max(2, Math.min(base, Math.round(S.sum.long) || 3)) }; S.was = base; S.draft = null; save('settings/main', S.cfg); dropSwaps(); }); },
  mode(v) { S.mode = v || null; render(); scrollTo(0, 0); },
  bag(v) { const [id, i] = v.split('|'), r = race(id), b = new Set(r.bag || []); b.has(+i) ? b.delete(+i) : b.add(+i); const n = { ...r, bag: [...b] }; S.races = S.races.map(x => x.id === id ? n : x); save('races/' + id, n); render(); },
  one(v) { const [k, x] = v.split('|'); S.draft[k] = x; S.touched = true; S.busy = false; render(); },
  say(v) { say(v); },
  async watch(v) { try { await navigator.clipboard.writeText(E.watch(workout(v))); S.open.reloj = true; render(); toast('Copiada para Intervals.icu'); } catch { toast('El navegador no deja copiar aquí.'); } },
  async cal() {
    const t = today(), list = Object.keys(S.plan.byDate).filter(d => d >= t).sort().map(d => workout(d)).filter(w => w.km || w.gym).map(w => ({ date: w.date, title: w.km ? w.title : GYM[w.gym].t, text: [w.km ? n1(w.km) + ' km, ' + dur(w.min) : '', ...w.steps.map(s => s.name + ': ' + (s.n ? s.n + ' × ' : '') + amt(s) + (s.effort ? ' fuerte' : ' a ' + range(w.P[s.z]) + ' /km')), w.gym ? 'Fuerza: ' + GYM[w.gym].t + '\n' + gymList(w).filter(x => x.sets).map(x => x.n + ': ' + x.sets + ' × ' + x.r).join('\n') : ''].filter(Boolean).join('\n') }));
    try { await S.dl.save({ filename: 'fondo-plan.ics', data: new Blob([E.ics(list)], { type: 'text/calendar' }) }); toast('Ábrelo con tu calendario. Si el plan cambia, vuelve a exportarlo.'); } catch (e) { if (!e || e.code !== 'declined') toast('No se ha podido guardar el archivo.'); }
  },
  move() { S.move = !S.move; render(); },
  swap(v) { const d = S.sel || today(), a = day(d).src || d, b = day(v).src || v; const x = day(d).alt || null, y = day(v).alt || null; S.move = false; S.sel = v; tx('Sesión movida al ' + DN[E.dow(v) - 1], () => { setDay(d, { src: b === d ? null : b, alt: y }); setDay(v, { src: a === v ? null : a, alt: x }); }); },
  async copy(v) { const w = workout(v), t = w.title + '\n' + w.steps.map(s => '- ' + s.name + ': ' + (s.n ? s.n + ' × ' + amt(s) : amt(s)) + (s.effort ? ' fuerte cuesta arriba' : ' a ' + range(w.P[s.z]) + ' /km') + (s.rec ? ', recupera ' + s.rec + ' s' : '')).join('\n'); try { await navigator.clipboard.writeText(t); toast('Sesión copiada'); } catch { toast('El navegador no deja copiar aquí.'); } },
  adj(v) { const [m, vol, q] = v.split('|'), o = { vol: +vol }; if (q) o.noQ = true; tx('Semana ajustada', () => { S.weeks[m] = o; save('weeks/' + m, o); }); },
  unadj(v) { delete S.weeks[v]; save('weeks/' + v, null); rebuild(); render(); },
  mark(v) { const [m, s] = v.split('|').map(Number); tx('Ritmos actualizados', () => { S.cfg = { ...S.cfg, mark: { m, sec: s } }; S.draft = null; save('settings/main', S.cfg); }); },
  prio(v) { const [id, p] = v.split('|'), r = { ...race(id), prio: p }; putRace(r); },
  edit(v) { const r = race(v); S.rd = { ...r, goalT: r.goal ? hms(r.goal) : '' }; toForm(); },
  add() { S.rd = { name: '', date: '', m: 10000, goalT: '', prio: 'A' }; toForm(); $('#rn').focus(); },
  tofind() { const e = $('#buscar'); if (e) e.scrollIntoView(); },
  cat(v) {
    const { base, ...f } = CAT.ficha(v); S.busy = false;
    if (S.cfg) { if (race(v)) return act.edit(v); S.rd = { ...f, id: '', preset: v, goalT: '', prio: S.races.some(r => r.prio === 'A' && r.date >= f.date) ? 'B' : 'A' }; return toForm(); }
    const p = S.draft.picks, on = p[v]; S.picked = true; for (const k in p) if (CAT.ficha(k).date === f.date) delete p[k];
    if (!on) { p[v] = Object.values(p).includes('A') ? 'B' : 'A'; toast(f.name + ' elegida'); } render();
  },
  mas() { S.bn = (S.bn || 6) + 12; render(); },
  abierta() { S.bf = { ...S.bf, abierta: !(S.bf || {}).abierta }; S.bn = 0; S.busy = false; render(); },
  meta(v) { (S.rd && S.cfg ? S.rd : S.draft).goalT = v; if (!S.cfg) S.touched = true; S.busy = false; render(); },
  como(v) { S.rd.prio = v; S.busy = false; render(); },
  cancel() { S.rd = null; render(); },
  ask(v) { S.ask = v || null; render(); },
  del(v) { S.ask = null; tx('Carrera eliminada', () => { S.races = S.races.filter(r => r.id !== v); save('races/' + v, null); dropSwaps(); }); },
  retry() { S.strava = S.act.runs.length ? S.strava : 'loading'; if (sesOff()) { S.ses = { on: true, strava: true }; saveSes(); } S.go = 1; if (mcp) readStrava(true); else S.strava = 'none'; render(); },
  logout() { leave(); S.ses = { on: false }; saveSes(); go('hoy'); },
  chip(v) { const [k, n] = v.split('|'), a = S.draft[k], i = a.indexOf(+n); i < 0 ? a.push(+n) : a.splice(i, 1); S.touched = true; render(); },
  pick(v) { const [id, p] = v.split('|'); if (p === 'A') for (const k in S.draft.picks) if (S.draft.picks[k] === 'A') S.draft.picks[k] = 'B'; if (p) S.draft.picks[id] = p; else delete S.draft.picks[id]; S.picked = true; render(); },
  fresh() { S.draft = suggest(); render(); toast('Rellenado. Revisa y guarda.'); }
};
async function dlFile(filename, data, type, msg) { try { await S.dl.save({ filename, data: new Blob([data], { type }) }); toast(msg); } catch (e) { if (!e || e.code !== 'declined') toast('No se ha podido guardar el archivo.'); } }
function toForm() { S.busy = false; render(); const e = $('#rh'); if (e) { e.scrollIntoView({ block: 'start' }); e.focus({ preventScroll: true }); } }
function putRace(r) { S.races = S.races.filter(x => x.id !== r.id).concat(r); save('races/' + r.id, r); dropSwaps(); rebuild(); render(); }
view.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) act[b.dataset.a](b.dataset.v); });
view.addEventListener('toggle', e => { const w = e.target.dataset && e.target.dataset.w; if (w) S.open[w] = e.target.open; }, true);
view.addEventListener('input', e => { const t = e.target; S.busy = true; if (t.dataset.f) { S.draft[t.dataset.f] = t.value; S.touched = true; } if (t.dataset.r) S.rd[t.dataset.r] = t.value; if (t.dataset.q) { S.bf = { ...S.bf, [t.dataset.q]: t.value }; S.bn = 0; $('#bres').innerHTML = vRes(); } else if (t.dataset.f || t.dataset.r) refreshGoal(); });
view.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset.q) e.preventDefault(); });
view.addEventListener('focusin', () => S.busy = true);
view.addEventListener('focusout', () => setTimeout(() => { if (S.dirty) render(); }, 150));
view.addEventListener('change', e => { const f = e.target.dataset.b; if (f && S.bk) { S.bk[f] = e.target.value; if (f === 'from' && S.bk.to < S.bk.from) { S.bk.to = S.bk.from; const t = view.querySelector('[data-b=to]'); if (t) t.value = S.bk.to; } $('#bp').innerHTML = preview(); } const kg = e.target.dataset.kg; if (kg) { const [q, k] = kg.split('|'), v = parseFloat(e.target.value.replace(',', '.')), m = { ...(day(q).kg || {}) }; if (v > 0 && v < 500) m[k] = v; else { delete m[k]; e.target.value = ''; } setDay(q, { kg: Object.keys(m).length ? m : null }); } const d = e.target.dataset.note; if (d) { setDay(d, { note: e.target.value.trim() }); toast('Nota guardada'); } });
view.addEventListener('submit', e => {
  e.preventDefault(); S.busy = false;
  if (e.target.id === 'fm') {
    const n = $('#mn').value.trim(), u = web($('#mu').value.trim()); if (!n) return $('#me').textContent = 'Escribe el nombre de la marca.'; if (!u) return $('#me').textContent = 'Revisa la web, por ejemplo marca.com.';
    S.mk = { ...S.mk, own: [{ id: 'm' + Date.now().toString(36), n, u, t: $('#mt').value }].concat(S.mk.own || []).slice(0, 60) }; S.mkf = ''; document.activeElement.blur(); saveMk(); render(); scrollTo(0, 0); return void toast(n + ' añadida');
  }
  if (e.target.id === 'fq') return void say($('#qi').value.trim());
  if (e.target.id === 'fb2') { const b = S.bk; if (badBk(b)) { $('#bp').innerHTML = preview(); return; } document.activeElement.blur(); S.bk = null; const id = 'b' + Date.now().toString(36); tx('Plan adaptado', () => { S.breaks[id] = { ...b, id }; save('breaks/' + id, S.breaks[id]); }); return; }
  if (e.target.id === 'fr') {
    const d = S.rd, m = +d.m, goal = d.goalT ? parseT(d.goalT, m) : null, er = $('#re');
    if (!String(d.name).trim()) return er.textContent = 'Ponle nombre a la carrera.';
    if (!/^\d{4}-\d\d-\d\d$/.test(d.date) || d.date < today()) return er.textContent = 'Elige una fecha de hoy en adelante.';
    if (E.diff(d.date, today()) > 400) return er.textContent = 'Elige una fecha dentro de los próximos trece meses.';
    if (S.races.some(r => r.date === d.date && r.id !== d.id)) return er.textContent = 'Ya tienes una carrera ese día.';
    if (d.goalT && !goal) return er.textContent = 'Revisa el tiempo objetivo, por ejemplo 41:30 o 1:32:00.';
    S.rd = null; document.activeElement.blur();
    putRace({ ...(d.bag ? { bag: d.bag } : {}), id: d.id || d.preset || 'r' + Date.now().toString(36), name: String(d.name).trim(), date: d.date, m, goal, prio: d.prio || (nextA() ? 'B' : 'A') }); toast('Carrera guardada y plan rehecho'); scrollTo(0, 0); return;
  }
  const c = readForm(); if (!c) return;
  if (!S.cfg) {
    const P = picks(), own = ownRace(), A = P.find(x => x.prio === 'A') || own, g = S.draft.goalT ? parseT(S.draft.goalT, A ? A.m : 10000) : null;
    if (own && (!own.name || !own.date)) return $('#fe').textContent = 'A tu carrera le falta el nombre o la fecha.';
    if (own && own.date < today()) return $('#fe').textContent = 'La fecha de tu carrera ya ha pasado.';
    if (own && P.some(x => x.date === own.date)) return $('#fe').textContent = 'Has puesto dos carreras el mismo día.';
    if (S.draft.goalT && !A) return $('#fe').textContent = 'Has puesto un tiempo objetivo: marca a qué carrera corresponde.';
    if (S.draft.goalT && !g) return $('#fe').textContent = 'Revisa el tiempo objetivo, por ejemplo 41:30 o 1:32:00.';
    S.cfg = { ...c, start: today() };
    S.races = P.concat(own || []).map(x => ({ ...x, prio: x === A ? 'A' : 'B', goal: x === A ? g : null }));
    S.races.forEach(r => save('races/' + r.id, r));
  } else { S.cfg = { ...S.cfg, ...c }; delete S.cfg.auto; if (S.cfg.start < E.add(today(), -6) && (c.baseKm !== S.was)) { S.cfg.start = E.monday(today()); } dropSwaps(); }
  save('settings/main', S.cfg).then(ok => ok && toast('Plan guardado'));
  document.activeElement.blur(); S.draft = null; S.touched = false; S.was = c.baseKm; rebuild(); S.sel = null; go('hoy'); scrollTo(0, 0);
});
$('#nav').addEventListener('click', e => { if (e.target.closest('#more')) { S.menu = !S.menu; render(); const b = $('#more'); if (b) b.focus(); } else if (e.target.closest('a') && S.menu) { S.menu = false; if (e.target.closest('[aria-current]')) render(); } });
addEventListener('keydown', e => { if (e.key === 'Escape' && S.menu) { S.menu = false; render(); $('#more').focus(); } });
function go(t) { S.tab = t; if (t !== 'ajustes' && S.cfg) S.draft = null; if (location.hash !== '#' + t) location.hash = t; render(); }
addEventListener('hashchange', () => { const t = location.hash.slice(1); S.menu = false; if (t !== S.tab && TABS.some(x => x[0] === t)) { S.move = false; S.mode = null; if (t === 'hoy') S.sel = null; S.busy = false; go(t); scrollTo(0, 0); } });
let last = today(); document.addEventListener('visibilitychange', () => { if (document.hidden) return; if (today() !== last) { last = today(); S.sel = null; render(); } if (S.pass && S.strava === 'ok' && Date.now() - S.at > 12e4) readStrava(true); });
const ro = new ResizeObserver(() => draw()); ro.observe(view);

/* ---------- Strava ---------- */
let offs = [], mcp = null;
const body = r => { if (r.payload && typeof r.payload === 'object') return r.payload; for (const c of r.content || []) if (c.type === 'text') try { return JSON.parse(c.text); } catch {} return null; };
function merge() {
  S.act = E.clean([].concat(S.raw.a || [], S.raw.b || [])); S.sum = E.summary(S.act, today()); rebuild(); render(); autoPlan();
}
function readStrava(force) {
  if (!mcp) return; offs.forEach(f => f()); offs = [];
  const m = E.monday(today()), mid = E.add(m, -42), start = E.add(m, -84), opt = { cache: { staleTime: force ? 0 : 6e5, gcTime: 864e5 } };
  const w = (tool, input, ok, main, k) => offs.push(mcp.watchTool('Strava', tool, input, ev => {
    if (k && !S.dn[k]) { S.dn[k] = 1; if (ev.type !== 'data') render(); }
    if (ev.type === 'data') { const p = body(ev.result); if (!p) { if (main) { S.strava = 'bad'; render(); } return; } if (main) { S.strava = 'ok'; S.stale = false; S.at = ev.result.cache ? ev.result.cache.storedAt : Date.now(); } ok(p); }
    else if (main) { const c = ev.error.code; if (S.act.runs.length && !['needs_reauth', 'server_not_connected', 'not_granted', 'user_changed', 'consent_required'].includes(c)) S.stale = true; else { S.strava = c; S.raw = {}; S.act = { runs: [], other: [] }; S.sum = null; } render(); }
  }, main ? { ...opt, refetchInterval: 6e5 } : opt));
  const list = (from, to) => ({ first: 100, range_start: from + 'T00:00:00', ...(to ? { range_end: to + 'T23:59:59' } : {}) });
  w('list_activities', list(mid), p => { S.raw.a = p.activities || []; merge(); }, true);
  w('list_activities', list(start, E.add(mid, -1)), p => { S.raw.b = p.activities || []; merge(); }, false, 'b');
  w('get_athlete_zones', {}, p => { S.zones = p.heart_rate_zones; render(); autoPlan(); }, false, 'z');
  w('get_gear', { gear_types: ['Shoe'] }, p => { S.gear = p.gear || []; render(); }, false, 'g');
  w('get_athlete_best_efforts', { sports: ['Run'], years: [new Date().getFullYear()] }, p => { S.best = {}; (p.efforts || []).forEach(x => S.best[x.best_effort_type] = +x.value); render(); }, false, 'r');
}

/* ---------- arranque ---------- */
async function start(data) {
  data = data || {}; if (data.tab) S.tab = data.tab; else { const t = location.hash.slice(1); if (TABS.some(x => x[0] === t)) S.tab = t; }
  if (data.sel) S.sel = data.sel; if (data.draft) { S.draft = data.draft; S.touched = true; } if (data.rd) S.rd = data.rd;
  const use = n => self.claude && claude.use ? claude.use(n).catch(() => null) : Promise.resolve(null);
  if (data.in) { S.in = S.pass = true; S.ses = data.ses || { on: true, strava: true }; if (sesOff()) S.strava = 'off'; }
  use('mcp').then(x => { mcp = x; S.mcpDone = 1; pump(); });
  use('user').then(async u => { if (!u) return; const id = await u.id(), p = id && (await u.profiles([id]))[id]; S.name = String((p && p.name) || '').trim().split(/\s+/)[0]; if (S.name) render(); }).catch(() => {});
  use('sample').then(x => { S.sample = x; if (x) render(); }); use('downloads').then(x => { S.dl = x; if (x) render(); });
  const db = await use('db');
  if (!db) { S.dbState = 'none'; if (!S.in) S.in = false; render(); return; }
  S.db = db; const got = {}, t = setTimeout(() => { if (S.dbState === 'loading') { S.dbState = 'lost'; render(); } }, 10000);
  const sub = (ref, k, put) => ref.onSnapshot(sn => {
    put(sn); if (!sn.metadata.fromCache || (k === 'cfg' && sn.exists)) got[k] = 1;
    if (got.cfg && got.races && got.days && got.weeks && got.breaks) { clearTimeout(t); S.dbState = 'ok'; }
    if (S.dbState !== 'loading') { rebuild(); render(); autoPlan(); }
  }, () => { clearTimeout(t); S.dbState = S.cfg ? 'none' : 'lost'; render(); });
  const map = sn => Object.fromEntries(sn.docs.map(d => [d.id, d.data()]));
  db.doc('settings/session').onSnapshot(sn => {
    const x = sn.exists ? sn.data() : null; if (!x && sn.metadata.fromCache) return;
    if (x && x.on) { if (S.in === undefined) { S.ses = { on: true, strava: x.strava !== false }; S.in = true; if (sesOff()) S.strava = 'off'; pump(); } }
    else if (S.pass && x) { leave(); S.ses = { on: false }; } else if (!S.try && !S.pass) S.in = false;
    render();
  }, () => { if (S.in === undefined) { S.in = false; render(); } });
  sub(db.doc('settings/main'), 'cfg', sn => { S.cfg = sn.exists ? sn.data() : null; S.was = S.cfg && S.cfg.baseKm; });
  db.doc('settings/seen').onSnapshot(sn => { if (!sn.metadata.fromCache || sn.exists) S.seen0 = !sn.exists && !(S.seen || []).length; S.seen = sn.exists && Array.isArray(sn.data().ids) ? sn.data().ids : sn.metadata.fromCache ? S.seen : S.seen || []; if (S.dbState !== 'loading') render(); }, () => {});
  db.doc('settings/marcas').onSnapshot(sn => { S.mk = sn.exists ? sn.data() : {}; if (S.cfg && S.tab === 'marcas') render(); }, () => {});
  db.collection('routes').onSnapshot(sn => { S.routes = map(sn); if (S.cfg) render(); }, () => {});
  sub(db.collection('races'), 'races', sn => S.races = sn.docs.map(d => d.data()));
  sub(db.collection('days'), 'days', sn => S.days = map(sn));
  sub(db.collection('weeks'), 'weeks', sn => S.weeks = map(sn));
  sub(db.collection('breaks'), 'breaks', sn => S.breaks = map(sn));
}
const hot = self.claude && claude.hot;
if (hot && hot.snapshot) hot.snapshot(() => ({ in: !!S.pass, ses: S.ses, tab: S.tab, sel: S.sel, draft: S.touched ? S.draft : null, rd: S.rd }));
render();
if (hot && hot.ready) hot.ready(start); else start(hot && hot.data);
}
