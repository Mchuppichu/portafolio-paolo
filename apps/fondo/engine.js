// Fondo: motor de entrenamiento. Funciones puras, sin DOM ni red.
// Ritmos: ecuaciones de Daniels y Gilbert (VDOT). Todo lo demás son reglas editables aquí.
(function (root) {
'use strict';

/* ---------- fechas: siempre cadenas AAAA-MM-DD en hora local ---------- */
const pad = n => String(n).padStart(2, '0');
const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const num = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
const str = n => new Date(n * 864e5).toISOString().slice(0, 10);
const add = (s, n) => str(num(s) + n);
const diff = (a, b) => num(a) - num(b);
const dow = s => ((num(s) + 3) % 7 + 7) % 7 + 1;           // 1 = lunes … 7 = domingo
const monday = s => add(s, 1 - dow(s));

/* ---------- fisiología ---------- */
const vo2 = v => -4.6 + 0.182258 * v + 0.000104 * v * v;    // v en m/min
const speed = o => (-0.182258 + Math.sqrt(0.182258 ** 2 + 4 * 0.000104 * (o + 4.6))) / (2 * 0.000104);
const frac = t => 0.8 + 0.1894393 * Math.exp(-0.012778 * t) + 0.2989558 * Math.exp(-0.1932605 * t);
function vdot(m, sec) { const t = sec / 60; return vo2(m / t) / frac(t); }
function predict(V, m) {
  let lo = m / 8, hi = m / 1.2;                             // segundos
  for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; vdot(m, mid) > V ? lo = mid : hi = mid; }
  return (lo + hi) / 2;
}
const paceOf = (V, p) => 60000 / speed(V * p);              // s/km
function paces(V) {
  const r = (a, b) => [Math.round(a), Math.round(b)];
  const race = m => { const p = predict(V, m) / (m / 1000); return r(p - 3, p + 3); };
  const T = paceOf(V, 0.88), I = paceOf(V, 0.975), R = paceOf(V, 1.06);
  return {
    REC: r(paceOf(V, 0.62), paceOf(V, 0.55)), E: r(paceOf(V, 0.70), paceOf(V, 0.61)),
    M: race(42195), H: race(21097.5), K10: race(10000), K5: race(5000),
    T: r(T - 3, T + 4), I: r(I - 3, I + 3), R: r(R - 3, R + 3)
  };
}
// Ritmo de competición para entrenar: el objetivo si está cerca (3 %), si no el punto alcanzable.
function racePace(V, race) {
  const now = predict(V, race.m) / (race.m / 1000);
  if (!race.goal) return now;
  return Math.max(race.goal / (race.m / 1000), now * 0.97);
}

/* ---------- formas de la semana ---------- */
const cls = m => m <= 6000 ? '5' : m <= 12000 ? '10' : m <= 25000 ? 'H' : 'M';
// [semana de carrera, -1, -2]. La semana de carrera cuenta solo los km fuera de la prueba.
const TAPER = { '5': [0.5], '10': [0.5], H: [0.36, 0.76], M: [0.32, 0.6, 0.8] };
const SPEC = { '5': 3, '10': 3, H: 4, M: 5 };
const LONGCAP = { '5': 14, '10': 18, H: 22, M: 32 };
const RECOVER = { '5': [0.75], '10': [0.7], H: [0.6], M: [0.3, 0.6] };
const half = x => Math.round(x * 2) / 2;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

/* ---------- pasos: {km|sec, z} o {n, km|sec, z, rec} ---------- */
const WU = { km: 2, z: 'E', name: 'Calentamiento' }, CD = { km: 1.5, z: 'REC', name: 'Vuelta a la calma' };
const rep = (n, o, z, rec) => ({ n, ...o, z, rec, name: 'Series' });
const Q = {
  cruise: i => { const [n, k] = [[4, 1.5], [5, 1.5], [3, 2.5], [3, 3]][i]; return ['Umbral ' + n + ' × ' + fk(k) + ' km', 'Sube el ritmo que puedes sostener cerca de una hora. Cómodamente duro: frases cortas, sin jadear.', [WU, rep(n, { km: k }, 'T', 90), CD]]; },
  tempo: i => { const m = [20, 24, 28, 32][i]; return ['Tempo de ' + m + ' min', 'Umbral continuo. Enseña a mantener el esfuerzo sin descanso, que es lo que pide el final de una carrera.', [WU, { sec: m * 60, z: 'T', name: 'Tempo' }, CD]]; },
  vo2: i => { const [n, k] = [[6, 0.8], [5, 1], [6, 1], [5, 1.2]][i]; return ['Series ' + n + ' × ' + (k * 1000) + ' m', 'Mejora tu consumo máximo de oxígeno. La última serie debe salir igual que la primera.', [WU, rep(n, { km: k }, 'I', 120), CD]]; },
  speed: i => { const n = [8, 10, 12, 12][i]; return ['Series ' + n + ' × 400 m', 'Velocidad relajada y economía de carrera. Corre suelto, no a tope.', [WU, rep(n, { km: 0.4 }, 'R', 90), CD]]; },
  fartlek: i => { const [n, s] = [[10, 60], [8, 90], [8, 120], [6, 180]][i]; return ['Fartlek ' + n + ' × ' + (s < 120 ? s + ' s' : s / 60 + ' min'), 'Cambios de ritmo por sensaciones. Introduce intensidad sin castigar las piernas.', [WU, rep(n, { sec: s }, 'I', 60), CD]]; },
  hills: i => { const [n, s] = [[8, 45], [10, 45], [10, 60], [12, 60]][i]; return ['Cuestas ' + n + ' × ' + s + ' s', 'Fuerza específica con poco impacto. Sube fuerte por esfuerzo, no por ritmo, y baja trotando.', [WU, { n, sec: s, z: 'I', rec: 90, name: 'Cuestas', effort: true }, CD]]; },
  k10: i => { const [n, k] = [[5, 1.6], [4, 2], [3, 3], [3, 3]][i]; return ['Ritmo 10K ' + n + ' × ' + fk(k) + ' km', 'Ritmo exacto de carrera con recuperación corta para que el cuerpo lo reconozca.', [WU, rep(n, { km: k }, 'RACE', 90), CD]]; },
  k5: i => { const [n, k] = [[6, 0.8], [5, 1], [4, 1.2], [3, 1.6]][i]; return ['Ritmo 5K ' + n + ' × ' + (k * 1000) + ' m', 'Ritmo exacto de carrera. Sal controlado en la primera.', [WU, rep(n, { km: k }, 'RACE', 105), CD]]; },
  half: i => { const [n, k] = [[3, 3], [2, 5], [3, 4], [2, 6]][i]; return ['Ritmo de media ' + n + ' × ' + k + ' km', 'La sesión clave de tu media: volumen a ritmo de carrera con trote corto entre bloques.', [WU, rep(n, { km: k }, 'RACE', 120), CD]]; },
  mara: i => { const [n, k] = [[2, 5], [3, 4], [2, 7], [3, 5]][i]; return ['Ritmo de maratón ' + n + ' × ' + k + ' km', 'Automatiza el ritmo de maratón. Tiene que parecer fácil al principio.', [WU, rep(n, { km: k }, 'RACE', 120), CD]]; },
  sharp: () => ['Activación 4 × 1 km', 'Último toque de ritmo antes de competir. Te activa sin dejar cansancio.', [WU, rep(4, { km: 1 }, 'RACE', 120), CD]]
};
const MENU = {
  base: { any: ['hills', 'cruise', 'fartlek', 'tempo'] },
  build: { '5': ['vo2', 'cruise', 'speed', 'tempo'], '10': ['vo2', 'cruise', 'vo2', 'tempo'], H: ['vo2', 'cruise', 'vo2', 'tempo'], M: ['vo2', 'cruise', 'vo2', 'tempo'] },
  spec: { '5': ['k5', 'cruise', 'k5', 'speed'], '10': ['k10', 'vo2', 'k10', 'cruise'], H: ['half', 'cruise', 'half', 'vo2'], M: ['mara', 'cruise', 'mara', 'tempo'] }
};
function fk(k) { return String(k).replace('.', ','); }

function paceMid(P, z) { return (P[z][0] + P[z][1]) / 2; }
// Desglosa los pasos en tramos {sec, km, z, rest}
function expand(steps, P) {
  const out = [];
  const one = (s, z) => { const p = paceMid(P, z); return s.km ? { km: s.km, sec: s.km * p, z } : { sec: s.sec, km: s.sec / p, z }; };
  for (const s of steps) {
    if (!s.n) { out.push(one(s, s.z)); continue; }
    for (let i = 0; i < s.n; i++) {
      out.push({ ...one(s, s.z), rep: true });
      if (s.rec && i < s.n - 1) out.push({ ...one({ sec: s.rec }, 'REC'), rest: true });
    }
  }
  return out;
}
function finish(w, P) {
  w.P = P; w.segs = expand(w.steps, P);
  w.km = half(w.segs.reduce((a, s) => a + s.km, 0)); w.min = Math.round(w.segs.reduce((a, s) => a + s.sec, 0) / 60);
  return w;
}

// Recorta una sesión de calidad hasta que quepa en 'max' km sin cambiar su intención
function fit(title, steps, max, P) {
  let st = steps.map(s => ({ ...s })); const km = () => expand(st, P).reduce((a, s) => a + s.km, 0), c = st.find(s => s.n || s.z === 'T');
  if (km() > max) { st[0].km = 1; st[st.length - 1].km = 1; }
  for (let g = 0; g < 40 && km() > max; g++) {
    if (c.n > (c.km > 1.2 ? 2 : 4)) c.n--; else if (!c.n && c.sec > 480) c.sec -= 120; else if (c.km > 0.4) c.km = c.km > 1 ? half(c.km - 0.5) : Math.round((c.km - 0.2) * 10) / 10; else if (c.n > 3) c.n--; else break;
  }
  return [c.n ? title.replace(/\d+ × .*$/, c.n + ' × ' + dist(c)) : title.replace(/\d+ min$/, c.sec / 60 + ' min'), st];
}

/* ---------- plan completo ---------- */
// cfg: {start, baseKm, peakKm, longKm, runDays[], longDay, qDays[], gymDays[], mark:{m,sec}}
// races: [{id,name,date,m,goal,prio:'A'|'B'}]   adj: {lunes:{vol,noQ}}
// opt: {breaks:[{from,to,level:'soft'|'easy'|'none'}], today, runs:{fecha: km de la salida más larga}}
const RAMP = { low: [1.04, 3], mid: [1.06, 4], high: [1.08, 4] };   // [subida semanal, cada cuántas semanas se descarga]
function build(cfg, races, adj, opt) {
  adj = adj || {}; opt = opt || {};
  const [grow, every] = RAMP[cfg.ramp] || RAMP.mid, lev = {}, back = {}, RK = { soft: 1, easy: 2, none: 3 };
  for (const b of opt.breaks || []) {
    const n = diff(b.to, b.from) + 1; if (!(n > 0 && n < 60) || !RK[b.level]) continue;
    for (let k = 0; k < n; k++) { const d = add(b.from, k); if (!lev[d] || RK[b.level] > RK[lev[d]]) lev[d] = b.level; }
    const R = n < 3 || b.level === 'soft' ? 0 : b.level === 'none' ? clamp(n, 2, 10) : clamp(Math.round(n / 2), 2, 5);
    for (let k = 1; k <= R; k++) back[add(b.to, k)] = 1;                                  // vuelta gradual
  }
  const off = d => lev[d] === 'none' || lev[d] === 'easy';
  races = races.filter(r => r.date >= cfg.start).sort((a, b) => a.date < b.date ? -1 : 1);
  const A = races.filter(r => r.prio === 'A');
  const V = vdot(cfg.mark.m, cfg.mark.sec), base = paces(V);
  const w0 = monday(cfg.start), last = A.length ? A[A.length - 1].date : add(w0, 7 * 8 - 1);
  const total = Math.max(1, Math.round((num(monday(last)) - num(w0)) / 7) + 1) + (A.length ? 1 : 0);
  const byDate = {}, weeks = [];
  let vol = cfg.baseKm, long = cfg.longKm, qi = 0, spi = 0, hold = false, gf = -1;
  // Salida más larga de los 30 días anteriores: lo corrido hasta hoy y lo previsto después
  const T = opt.today || cfg.start, hist = opt.runs && Object.keys(opt.runs).length ? opt.runs : null;
  const l30 = d => { let x = 0; for (let k = 1; k <= 30; k++) { const e = add(d, -k), w = byDate[e]; x = Math.max(x, hist && e < T ? hist[e] || 0 : w ? w.km - (w.kind === 'race' ? 2 : 0) : 0); } return !hist && diff(d, cfg.start) <= 30 ? Math.max(x, cfg.longKm) : x || cfg.longKm; };

  for (let i = 0; i < total; i++) {
    const m = add(w0, i * 7), end = add(m, 6);
    const target = A.find(r => r.date >= m) || null;
    const prev = [...A].reverse().find(r => r.date < m) || null;
    const since = prev ? (num(m) - num(monday(prev.date))) / 7 : 99;
    const to = target ? (num(monday(target.date)) - num(m)) / 7 : 99;
    const c = target ? cls(target.m) : 'H';
    const horizon = A.filter(r => r.date >= m && diff(r.date, m) <= 84).reduce((a, r) => Math.max(a, r.m), 0) || (target ? target.m : 21097);
    const cap = LONGCAP[cls(horizon)];
    let phase, f = 1;
    if (prev && since <= RECOVER[cls(prev.m)].length && !(to < TAPER[c].length)) { phase = 'recover'; f = RECOVER[cls(prev.m)][since - 1]; }
    else if (to < TAPER[c].length) { phase = 'taper'; f = TAPER[c][to]; }
    else if (to < TAPER[c].length + SPEC[c]) phase = 'spec';
    else if (to < TAPER[c].length + SPEC[c] + 5) phase = 'build';
    else phase = 'base';
    const work = phase !== 'recover' && phase !== 'taper';
    const deload = work && i % every === every - 1;
    if (work && !deload && i > 0 && !hold) { vol = Math.min(vol * grow, Math.max(cfg.peakKm, cfg.baseKm)); long = Math.min(long + (cap > 25 ? 2.5 : 1.5), long * 1.1, Math.max(cap, 8)); }
    if (deload) f = 0.8;
    const a = adj[m] || {};
    if (a.vol) f *= a.vol;
    if (work && races.some(r => r.prio !== 'A' && r.m > 15000 && monday(r.date) === add(m, -7))) f *= 0.75;   // semana tras una preparatoria larga
    const wd = [0, 1, 2, 3, 4, 5, 6].map(d => add(m, d)), gone = wd.filter(off).length;
    f *= (1 - gone / 7) * (1 - 0.25 * wd.filter(d => back[d] && !off(d)).length / 7);
    const wkm = vol * f;
    // Poco volumen: sesiones más cortas, menos series y distancias mínimas a la medida de quien empieza
    const small = cfg.baseKm < 32 && wkm < 38, r5 = small ? half : Math.round, minE = small ? clamp(half(cfg.longKm * 0.8), 2, 5) : 5, lo = Math.min(8, cfg.longKm);

    /* huecos por día */
    const slot = {}, days = [];
    for (let d = 0; d < 7; d++) { const s = add(m, d); days.push(s); slot[s] = cfg.runDays.includes(d + 1) ? 'easy' : 'rest'; }
    const at = n => days[n - 1];
    slot[at(cfg.longDay)] = 'long';
    let qs = cfg.qDays.filter(d => d !== cfg.longDay).map(at);
    if (phase === 'recover' || a.noQ) qs = [];
    if (phase === 'taper' || deload) qs = qs.slice(0, 1);
    if (small) qs = qs.slice(0, wkm < 14 ? 0 : wkm < 26 ? 1 : 2);
    qs.forEach(d => slot[d] = 'q');
    let longF = deload ? 0.75 : phase === 'recover' ? 0.55 : phase === 'taper' ? (to === 2 ? 0.7 : to === 1 ? (c === 'M' ? 0.45 : 0.6) : 0.4) : 1;
    for (const r of races) {
      const isA = r.prio === 'A';
      for (const d of days) {
        const k = diff(d, r.date);                           // <0 antes, >0 después
        if (k === 0) slot[d] = 'race';
        else if (slot[d] === 'race') continue;
        else if (k === -1) slot[d] = isA || slot[d] !== 'rest' ? 'shake' : 'rest';
        else if (k < 0 && k >= (isA ? -3 : -2) && slot[d] === 'q') slot[d] = 'easy';
        else if (k < 0 && k >= (isA ? -5 : -3) && slot[d] === 'long') slot[d] = 'easy';
        else if (k < 0 && k >= -6 && slot[d] === 'long') longF = Math.min(longF, 0.85);
        else if (k > 1 && k <= 8 && r.m > 15000 && slot[d] === 'long') longF = Math.min(longF, 0.65);
        else if (k === 1) slot[d] = r.m > 25000 || slot[d] === 'rest' ? 'rest' : 'rec';
        else if (k > 1 && k <= (r.m > 15000 ? 5 : 2) && slot[d] === 'q') slot[d] = 'easy';
        else if (k > 1 && k <= (r.m > 15000 ? 7 : 2) && slot[d] === 'long' && monday(d) === monday(r.date)) slot[d] = 'easy';
      }
      if (monday(r.date) === m && !isA && r.m <= 15000) longF = Math.min(longF, 0.75);
      if (monday(r.date) === m && isA) days.forEach(d => { if (d > r.date && slot[d] === 'long') slot[d] = 'easy'; });
    }

    for (const d of days) {                                  // viajes, enfermedad, semanas complicadas
      if (slot[d] === 'race') continue;
      if (lev[d] === 'none') slot[d] = 'rest';
      else if (lev[d] === 'easy') { if (slot[d] !== 'rest') slot[d] = 'mini'; }
      else if (lev[d] === 'soft' || back[d]) { if (slot[d] === 'q') slot[d] = 'easy'; if (slot[d] === 'long') longF = Math.min(longF, 0.8); }
    }

    /* contenido */
    const P = { ...base };
    const rp = target ? racePace(V, target) : base.H[0] + 3;
    P.RACE = [Math.round(rp - 2), Math.round(rp + 3)];
    const put = (d, w) => { byDate[d] = finish({ date: d, week: i, phase, gym: null, ...w }, P); };
    let used = 0;
    for (const d of days) {
      if (slot[d] === 'q') {
        const menu = phase === 'base' ? MENU.base.any : MENU[phase === 'taper' ? 'spec' : phase][c];
        const lvl = clamp(Math.floor((phase === 'spec' ? spi : qi) / 2), 0, 3);
        const key = phase === 'taper' && to === 0 ? 'sharp' : phase === 'taper' ? menu[0] : menu[(phase === 'spec' ? spi : qi) % 4];
        let [title, why, steps] = Q[key](deload || phase === 'taper' ? 0 : lvl);
        if (small) [title, steps] = fit(title, steps, Math.max(3.5, Math.min(wkm * 0.36, long * 1.3)), P);
        phase === 'spec' ? spi++ : qi++;
        put(d, { kind: 'quality', title, why, steps });
      } else if (slot[d] === 'long') {
        const want = Math.max(lo, r5(Math.min(long * longF, wkm * 0.45))), lim = Math.max(lo, small ? Math.max(l30(d) + 0.5, Math.floor(l30(d) * 2.2) / 2) : Math.floor(l30(d) * 1.1)), km = Math.min(want, lim);
        const alt = i % 2 === 1 && !deload && work && km >= 6;
        let steps = [{ km, z: 'E', name: 'Fondo' }], title = 'Fondo de ' + fk(km) + ' km', why = 'Todo en ritmo fácil. Es la sesión que más resistencia te da para la distancia.';
        if (alt && phase === 'spec') { const h = clamp(Math.round(km * (c === 'M' ? 0.4 : 0.25)), 2, 14); steps = [{ km: km - h - 1, z: 'E', name: 'Fácil' }, { km: h, z: 'RACE', name: 'Ritmo de carrera' }, { km: 1, z: 'REC', name: 'Suave' }]; title = 'Fondo de ' + fk(km) + ' km con ' + h + ' a ritmo'; why = 'Ritmo de carrera con las piernas ya cargadas: ensaya el final de la prueba.'; }
        else if (alt && phase !== 'base') { const h = clamp(Math.round(km * 0.25), 2, 7); steps = [{ km: km - h, z: 'E', name: 'Fácil' }, { km: h, z: 'M', name: 'Progresivo' }]; title = 'Fondo progresivo de ' + fk(km) + ' km'; why = 'Empieza muy fácil y termina firme. Aprender a acabar fuerte evita el bajón final.'; }
        if (km < want) why += ' La dejo en ' + fk(km) + ' km para no pasar de un 10 % más que tu salida más larga de los últimos 30 días.';
        put(d, { kind: 'long', title, why, steps, guard: km < want });
      } else if (slot[d] === 'race') {
        const r = races.find(x => x.date === d), rk = racePace(V, r);
        const PR = { ...P, RACE: [Math.round(rk - 2), Math.round(rk + 2)] };
        byDate[d] = finish({ date: d, week: i, phase, gym: null, kind: 'race', race: r.id, title: r.name, why: r.prio === 'A' ? 'Es el día. Sal con cabeza: los primeros kilómetros tienen que parecerte fáciles.' : 'Carrera preparatoria. Compite, pero el plan no se detiene por ella.', steps: [{ km: r.m > 25000 ? 1 : 2, z: 'E', name: 'Calentamiento' }, { km: r.m / 1000, z: 'RACE', name: 'Carrera' }] }, PR);
      } else if (slot[d] === 'shake') put(d, { kind: 'easy', title: 'Activación de ' + (small ? 3 : 4) + ' km', why: 'Suelta piernas el día antes de competir, con 4 progresivos de 20 segundos.', steps: [{ km: small ? 2 : 3, z: 'E', name: 'Fácil' }, { n: 4, sec: 20, z: 'R', rec: 60, name: 'Progresivos' }] });
      else if (slot[d] === 'rec') put(d, { kind: 'easy', title: 'Recuperación de ' + fk(minE) + ' km', why: 'Muy suave después de competir. Si las piernas piden descanso, descansa.', steps: [{ km: minE, z: 'REC', name: 'Muy suave' }] });
      else if (slot[d] === 'mini') put(d, { kind: 'easy', title: 'Rodaje corto de ' + fk(minE) + ' km', why: 'Lo justo para no perder el hábito. Si no apetece, no pasa nada.', steps: [{ km: minE, z: 'E', name: 'Fácil' }] });
      if (byDate[d] && slot[d] !== 'mini' && !(slot[d] === 'race' && phase === 'taper')) used += byDate[d].km;
    }
    let easy = days.filter(d => slot[d] === 'easy');
    let rem = wkm - used;
    // Si no hay volumen para todos, los días más pegados al fondo pasan a descanso
    while (easy.length > (small && days.filter(d => slot[d] !== 'rest' && slot[d] !== 'easy').length > 1 ? 0 : 1) && rem / easy.length < minE * (small ? 0.8 : 1)) { const d = easy.reduce((b, x) => Math.abs(diff(x, at(cfg.longDay))) < Math.abs(diff(b, at(cfg.longDay))) ? x : b); slot[d] = 'rest'; easy = easy.filter(x => x !== d); }
    const wt = d => { const y = slot[add(d, -1)] || (byDate[add(d, -1)] || {}).kind, n = slot[add(d, 1)]; return (y === 'q' || y === 'long' || y === 'race' ? 0.85 : 1.1) * (n === 'long' || n === 'q' ? 0.95 : 1.1); };
    const W = easy.reduce((a, d) => a + wt(d), 0);
    const raced = d => races.some(r => { const k = diff(d, r.date); return k > 0 && k <= 4; }), soon = d => races.some(r => { const k = diff(r.date, d); return k > 0 && k <= 3; });
    const top = clamp(wkm * 0.17, 8, 15);
    let strides = work && !deload;
    for (const d of easy) {
      const km = half(clamp(rem * wt(d) / W, minE, soon(d) ? 8 : small ? Math.max(minE, Math.min(top, cfg.longKm)) : top)), after = ['quality', 'long', 'race'].includes((byDate[add(d, -1)] || {}).kind);
      if (!after && strides && !raced(d)) { strides = false; put(d, { kind: 'easy', title: 'Rodaje de ' + fk(km) + ' km y progresivos', why: 'Rodaje fácil con 6 aceleraciones sueltas de 20 segundos al final para no perder chispa.', steps: [{ km: Math.max(small ? 1.5 : 3, km - 1.5), z: 'E', name: 'Fácil' }, { n: 6, sec: 20, z: 'R', rec: 60, name: 'Progresivos' }] }); }
      else put(d, { kind: 'easy', title: 'Rodaje de ' + fk(km) + ' km', why: after ? 'Día de asimilar lo de ayer. Si dudas, ve más lento.' : 'Fácil de verdad: tendrías que poder hablar con frases completas.', steps: [{ km, z: after ? 'REC' : 'E', name: after ? 'Muy fácil' : 'Fácil' }] });
    }
    for (const d of days) if (!byDate[d]) byDate[d] = { date: d, week: i, phase, kind: 'rest', title: 'Descanso', why: lev[d] === 'none' ? 'Has marcado estos días sin correr. El plan te espera y vuelve poco a poco.' : 'Aquí es donde el entrenamiento hace efecto.', steps: [], segs: [], km: 0, min: 0, P, gym: null };
    /* fuerza */
    for (const g of cfg.gymDays || []) {
      const d = at(g), k = races.map(r => diff(r.date, d)).filter(x => x >= 0);
      const near = Math.min(...k, 99), n = slot[add(d, 1)] || (g === 7 && cfg.qDays.includes(1) ? 'q' : '');
      const past = Math.min(99, ...races.map(r => diff(d, r.date)).filter(x => x > 0));
      if (near <= 2 || past <= 1 || off(d)) continue;
      byDate[d].gym = near <= 6 || past <= 3 || phase === 'taper' || back[d] ? 'mob' : slot[d] === 'q' ? 'legs' : n === 'q' || n === 'long' ? 'upper' : 'full';
    }
    for (const d of days) if (d < cfg.start) delete byDate[d];
    // Una pierna completa por semana, el resto breve, y nunca dos días de pierna seguidos
    const leg = days.filter(d => byDate[d] && ['legs', 'full'].includes(byDate[d].gym)), main = leg.find(d => byDate[d].gym === 'legs') || leg[0];
    let pl = main && add(main, -7);                         // último día de pierna ya colocado
    for (const d of leg) { const g = d === main ? 'legs' : diff(d, pl) === 1 || diff(main, d) === 1 ? 'upper' : 'full'; if (g !== 'upper') pl = d; byDate[d].gym = g === 'legs' && phase === 'recover' ? 'full' : g; }
    // Dosis: 0 primera semana, 1 normal, 2 subir peso, 3 suave
    const real = days.filter(d => byDate[d] && byDate[d].gym && byDate[d].gym !== 'mob'); if (gf < 0 && real.length) gf = i;
    real.forEach(d => byDate[d].gl = gf === i ? 0 : deload || phase === 'recover' || a.noQ || a.vol < 1 ? 3 : i % every === every - 2 ? 2 : 1);
    hold = gone >= 4; if (hold) { vol *= 0.9; long *= 0.95; }
    weeks.push({ i, monday: m, end, phase, deload, target: target && target.id, to, days: days.filter(d => byDate[d]), km: Math.round(days.reduce((s, d) => s + (byDate[d] ? byDate[d].km : 0), 0)), adj: adj[m] || null, off: wd.some(d => lev[d]), back: wd.some(d => back[d]) });
  }
  return { V, P: base, weeks, byDate };
}

/* ---------- variantes de una sesión ---------- */
const dist = s => s.km ? (s.km < 1 ? s.km * 1000 + ' m' : fk(s.km) + ' km') : s.sec < 120 ? s.sec + ' s' : Math.round(s.sec / 60) + ' min';
function alter(w, alt) {
  if (!w || !w.km || w.kind === 'race') return w;
  const mk = o => finish({ ...w, ...o, alt, from: w.title }, w.P);
  if (alt === 'easy') { const km = Math.min(8, Math.max(Math.min(4, w.km), half(w.km * 0.6))); return mk({ kind: 'easy', title: 'Rodaje suave de ' + fk(km) + ' km', why: 'Cambiada por ti: hoy toca soltar. La próxima sesión clave sigue en su sitio.', steps: [{ km, z: 'REC', name: 'Muy fácil' }] }); }
  if (alt === 'test') return mk({ kind: 'quality', title: 'Test de 5 km', why: 'Corre 5 km tan rápido como puedas sostener, en llano y sin salir a tope. Al terminar te propongo ritmos nuevos con lo que haya salido.', steps: [WU, { km: 5, z: 'K5', name: 'Test' }, CD] });
  if (alt === 'short') {
    const steps = w.steps.map(s => s.n ? { ...s, n: Math.max(2, Math.round(s.n * 0.6)) } : s.km ? { ...s, km: Math.max(1, half(s.km * 0.65)) } : { ...s, sec: Math.max(300, Math.round(s.sec * 0.6 / 60) * 60) });
    const c = steps.find(s => s.n && s.z !== 'R') || steps.find(s => s.sec && !s.n), o = mk({ steps });
    o.title = 'Versión corta: ' + (w.kind === 'quality' && c ? (c.n ? c.n + ' × ' : '') + dist(c) : fk(o.km) + ' km'); o.why = 'Mismo estímulo con menos volumen, para un día con poco tiempo o piernas pesadas.'; return o;
  }
  return w;
}
/* todo rodaje de 6 km o más empieza y acaba suave, sin cambiar los km del día */
function frame(w) {
  if (!w || !w.km || w.km < 6 || !['easy', 'long'].includes(w.kind)) return w;
  const a = w.steps[0], u = w.kind === 'long' ? 2 : 1, c = w.kind === 'long' ? 1.5 : 1;
  if (!a.km || a.z !== 'E' || a.name === 'Calentamiento' || a.km < u + c + 2) return w;
  return finish({ ...w, steps: [{ km: u, z: 'REC', name: 'Calentamiento' }, { ...a, km: Math.round((a.km - u - c) * 10) / 10 }, ...w.steps.slice(1), { km: c, z: 'REC', name: 'Vuelta a la calma' }] }, w.P);
}
/* sesión en formato FIT de Garmin. bpm(z) devuelve [mín, máx] o null; sin pulso, manda el ritmo */
function fitFile(w, name, bpm, at) {
  const out = [], enc = new TextEncoder(), le = (v, n) => { for (let i = 0; i < n; i++) out.push(Math.floor(v / 2 ** (8 * i)) & 255); };
  const cut = (t, n) => { let b = enc.encode(t); while (b.length >= n) { t = t.slice(0, -1); b = enc.encode(t); } const o = new Uint8Array(n); o.set(b); return o; };
  const def = (l, g, f) => { out.push(64 | l, 0, 0); le(g, 2); out.push(f.length); f.forEach(x => out.push(...x)); };
  const steps = [], put = o => { steps.push(o); return steps.length - 1; };
  const goal = (z, soft) => { const h = soft && bpm && bpm(z); return h ? { t: 1, lo: h[0] + 100, hi: h[1] + 100 } : { t: 0, lo: Math.round(1e6 / w.P[z][1]), hi: Math.round(1e6 / w.P[z][0]) }; };
  const len = s => s.km ? [1, Math.round(s.km * 1e5)] : [0, Math.round(s.sec * 1000)];
  w.steps.forEach((s, i) => {
    const last = i === w.steps.length - 1, kind = i === 0 && w.steps.length > 1 ? 2 : last && s.z === 'REC' && i ? 3 : 0;
    const g = s.effort ? { t: 2, lo: 0, hi: 0 } : goal(s.z, s.z === 'E' || s.z === 'REC');
    const from = put({ n: s.name, d: len(s), g, k: s.n ? 5 : kind });
    if (s.n) { if (s.rec) put({ n: 'Recupera', d: [0, s.rec * 1000], g: { t: 2, lo: 0, hi: 0 }, k: 4 }); put({ n: '', d: [6, from], rep: s.n, g: { t: 255, lo: 4294967295, hi: 4294967295 }, k: 255 }); }
  });
  def(0, 0, [[0, 1, 0], [1, 2, 132], [2, 2, 132], [3, 4, 140], [4, 4, 134]]);
  const ts = Math.floor((at || Date.now()) / 1000) - 631065600; out.push(0, 5); le(255, 2); le(0, 2); le(ts % 1e9 + 1, 4); le(ts, 4);
  def(1, 26, [[4, 1, 0], [6, 2, 132], [8, 40, 7]]); out.push(1, 1); le(steps.length, 2); out.push(...cut(name, 40));
  def(2, 27, [[254, 2, 132], [0, 24, 7], [1, 1, 0], [2, 4, 134], [3, 1, 0], [4, 4, 134], [5, 4, 134], [6, 4, 134], [7, 1, 0]]);
  steps.forEach((s, i) => { out.push(2); le(i, 2); out.push(...cut(s.n, 24), s.d[0]); le(s.d[1], 4); out.push(s.g.t); le(s.rep || 0, 4); le(s.g.lo, 4); le(s.g.hi, 4); out.push(s.k); });
  const T = [0, 0xCC01, 0xD801, 0x1400, 0xF001, 0x3C00, 0x2800, 0xE401, 0xA001, 0x6C00, 0x7800, 0xB401, 0x5000, 0x9C01, 0x8801, 0x4400];
  const crc = a => { let c = 0; for (const b of a) { let t = T[c & 15]; c = c >> 4 & 0xFFF ^ t ^ T[b & 15]; t = T[c & 15]; c = c >> 4 & 0xFFF ^ t ^ T[b >> 4 & 15]; } return c; };
  const n = out.length, H = [14, 16, 0x54, 0x08, n & 255, n >> 8 & 255, n >> 16 & 255, 0, 46, 70, 73, 84], hc = crc(H), all = H.concat(hc & 255, hc >> 8, out), fc = crc(all);
  return Uint8Array.from(all.concat(fc & 255, fc >> 8));
}
const xml = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const gpx = (name, p) => '<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Fondo" xmlns="http://www.topografix.com/GPX/1/1"><metadata><name>' + xml(name) + '</name></metadata><trk><name>' + xml(name) + '</name><type>running</type><trkseg>\n' + p.map(q => '<trkpt lat="' + q[0] + '" lon="' + q[1] + '"><ele>' + q[2] + '</ele></trkpt>').join('\n') + '\n</trkseg></trk></gpx>\n';
/* texto para el editor de entrenos de Intervals.icu, que lo envía a Garmin y COROS */
function watch(w) {
  const mm = x => Math.floor(x / 60) + ':' + pad(Math.round(x % 60)), t = s => s.km ? (s.km < 1 ? Math.round(s.km * 1000) + 'mtr' : s.km + 'km') : s.sec % 60 ? s.sec + 's' : s.sec / 60 + 'm';
  const pc = z => mm(w.P[z][0]) + '-' + mm(w.P[z][1]) + '/km Pace';
  return w.steps.map((s, i) => s.n ? '\n' + s.n + 'x\n- ' + s.name + ' ' + t(s) + ' ' + (s.effort ? 'Z4-Z5 HR' : pc(s.z)) + ' intensity=interval' + (s.rec ? '\n- Trote ' + t({ sec: s.rec }) + ' ' + pc('REC') + ' intensity=recovery' : '') + '\n' : '- ' + s.name + ' ' + t(s) + ' ' + pc(s.z) + (w.steps.length > 1 ? ' intensity=' + (i === 0 ? 'warmup' : i === w.steps.length - 1 && s.z === 'REC' ? 'cooldown' : 'active') : '')).join('\n').trim();
}
/* calendario .ics: [{date,title,text}] */
function ics(list) {
  const e = t => String(t).replace(/([\\;,])/g, '\\$1').replace(/\n/g, '\\n'), fold = l => l.match(/.{1,36}/gsu).join('\r\n '), c = d => d.replace(/-/g, '');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Fondo//Plan//ES', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Fondo'].concat(...list.map(x => ['BEGIN:VEVENT', 'UID:' + x.date + '@fondo', 'DTSTAMP:' + c(x.date) + 'T000000Z', 'DTSTART;VALUE=DATE:' + c(x.date), 'DTEND;VALUE=DATE:' + c(add(x.date, 1)), 'SUMMARY:' + e(x.title), 'DESCRIPTION:' + e(x.text), 'TRANSP:TRANSPARENT', 'END:VEVENT']), ['END:VCALENDAR']).map(fold).join('\r\n') + '\r\n';
}
/* hidratos: [g/h mínimo, g/h máximo, minutos entre geles de 25 g] según duración */
const carbs = min => min < 75 ? null : min <= 150 ? [30, 60, 30] : [60, 90, 20];

/* ---------- lo que dicen las vueltas ---------- */
function review(w, laps) {
  laps = laps.filter(l => l.distance >= 100 && l.moving_time > 15).map(l => ({ km: l.distance / 1000, sec: l.moving_time, p: l.moving_time / (l.distance / 1000), hr: l.avg_hr || 0 }));
  if (laps.length < 2) return null;
  const out = { laps }, hot = w && w.segs ? w.segs.filter(s => !s.rest && !['E', 'REC'].includes(s.z)) : [], hard = w && w.steps.find(s => !['E', 'REC'].includes(s.z) && !(s.n && s.z === 'R' && w.kind === 'easy'));
  if (w && hard && !hard.effort && w.kind !== 'easy') {
    const [a, b] = w.P[hard.z]; out.zone = [a, b]; out.want = hot.reduce((x, s) => x + s.km, 0);
    laps.forEach(l => { l.in = l.p <= b + 6 && l.p >= a - 12; l.over = l.p < a - 12; });
    out.got = laps.reduce((x, l) => x + (l.in || l.over ? l.km : 0), 0); out.over = laps.reduce((x, l) => x + (l.over ? l.km : 0), 0);
  } else if (w && w.kind === 'easy') { const a = w.P.E[0] - 8; out.lim = w.P.E[0]; laps.forEach(l => l.over = l.p < a); out.over = laps.reduce((x, l) => x + (l.over ? l.km : 0), 0); }
  const s = laps.slice(1).filter(l => l.hr > 60 && l.km > 0.4), h = Math.floor(s.length / 2);
  if (s.length >= 6) {
    const mean = a => a.reduce((x, l) => x + l.p, 0) / a.length, m = mean(s), eff = a => a.reduce((x, l) => x + l.km / l.sec / l.hr, 0) / a.length;
    if (s.every(l => Math.abs(l.p - m) < m * 0.09)) out.drift = 1 - eff(s.slice(-h)) / eff(s.slice(0, h));
  }
  return out;
}

/* ---------- lectura de Strava ---------- */
function clean(list) {
  const runs = [], other = [], seen = new Set();
  const same = (r, o) => { const [p, q] = r.at < o.at ? [r, o] : [o, r]; return q.at - p.at < 6e5 || p.at + p.ela * 1000 - q.at > 3e5; };   // empiezan a la vez o se solapan
  for (const a of list) {
    if (!a || seen.has(a.id)) continue; seen.add(a.id);
    const s = a.summary || {}, o = { id: String(a.id), name: String(a.name || ''), date: String(a.start_local).slice(0, 10), at: Date.parse(a.start_local + 'Z'), type: a.sport_type, m: +s.distance || 0, mov: +s.moving_time || 0, ela: +s.elapsed_time || 0, up: +s.elevation_gain || 0, re: s.relative_effort == null ? null : +s.relative_effort, gear: a.gear_id ? String(a.gear_id.id || a.gear_id) : '' };
    if (['Run', 'TrailRun', 'VirtualRun'].includes(o.type) && o.m > 500) {
      const j = runs.findIndex(r => same(r, o));     // misma carrera grabada con dos aparatos
      if (j < 0) runs.push(o); else if (runs[j].re == null ? o.re != null || o.m > runs[j].m : o.re != null && o.m > runs[j].m) runs[j] = o;
    } else {
      const j = other.findIndex(r => r.type === o.type && Math.abs(r.at - o.at) < 6e5);   // y lo mismo con el resto de deportes
      if (j < 0) other.push(o); else if (o.mov > other[j].mov) other[j] = o;
    }
  }
  runs.sort((a, b) => a.at - b.at); return { runs, other };
}
function summary(S, today) {
  const m0 = monday(today), km = {}; S.runs.forEach(r => { const k = monday(r.date); km[k] = (km[k] || 0) + r.m / 1000; });
  const last4 = [1, 2, 3, 4].map(i => km[add(m0, -7 * i)] || 0);
  const since = add(today, -28), rec = S.runs.filter(r => r.date >= since);
  const cnt = (arr) => { const c = [0, 0, 0, 0, 0, 0, 0, 0]; new Set(arr.map(x => x.date)).forEach(d => c[dow(d)]++); return c; };
  const best = S.runs.filter(r => r.m >= 4900 && r.date >= add(today, -75)).map(r => ({ ...r, v: vdot(r.m, r.ela) })).sort((a, b) => b.v - a.v)[0] || null;
  return { avg: last4.reduce((a, b) => a + b, 0) / 4, max: Math.max(...last4), long: Math.max(0, ...rec.map(r => r.m / 1000)), runDays: cnt(rec), gym: cnt(S.other.filter(o => /Weight|Workout|Crossfit/i.test(o.type) && o.date >= add(today, -49))), best, km, perWeek: rec.length / 4 };
}
/* parciales: conservador al inicio, constante, fuerte al final */
function splits(m, sec) {
  const K = m / 1000, a = 0.15, b = 0.75, f = [1.015, 1, 0.99];
  const norm = f[0] * a + f[1] * (b - a) + f[2] * (1 - b), p = sec / K / norm, step = K <= 12 ? 1 : 5, out = [];
  const tAt = k => { const x = Math.min(k, K), A = K * a, B = K * b; return p * (f[0] * Math.min(x, A) + f[1] * Math.max(0, Math.min(x, B) - A) + f[2] * Math.max(0, x - B)); };
  for (let k = step; k < K - 0.2; k += step) out.push(k); out.push(K);
  let l = 0; return out.map(k => { const r = { km: k, t: tAt(k), pace: (tAt(k) - tAt(l)) / (k - l) }; l = k; return r; });
}

const api = { iso, num, str, add, diff, dow, monday, vdot, predict, paces, racePace, build, clean, summary, splits, cls, fk, paceMid, alter, frame, fitFile, gpx, watch, ics, carbs, review, dist };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Engine = api;
})(typeof self !== 'undefined' ? self : this);
