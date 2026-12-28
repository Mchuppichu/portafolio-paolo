/* Consejos: reglas que miran tus datos y tu plan. Cada una dice en qué se basa y cuánta seguridad hay.
   Para añadir uno, escribe otra regla en REGLAS. Sin fuente comprobada, se marca como «practica». */
(function (root) {
const pm = id => 'https://pubmed.ncbi.nlm.nih.gov/' + id + '/';
const BASE = { fuerte: 'Varios estudios lo respaldan', media: 'Hay estudios, pero no lo demuestran del todo', practica: 'Experiencia de entrenadores, no estudios' };
const n1 = x => (Math.round(x * 10) / 10).toLocaleString('es-ES'), n0 = x => Math.round(x).toLocaleString('es-ES');
const mm = s => { s = Math.round(s); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const enDias = n => n === 0 ? 'hoy' : n === 1 ? 'mañana' : 'en ' + n + ' días';

/* c: { E, t (hoy), runs, other, cfg, plan, races, days, gear }. Devuelve null si no toca. p: 3 urgente, 2 útil ahora, 1 de fondo */
const REGLAS = [
  c => { const r = c.next; if (!r || c.dr > (r.m > 25000 ? 21 : r.m > 15000 ? 14 : 7) || c.dr < 1) return null;
    return { id: 'descarga', p: 3, t: 'Antes de ' + r.name + ', menos kilómetros y el mismo ritmo', yo: 'Corres ' + enDias(c.dr) + '. ' + (c.avg >= 6 ? 'Tu media es de ' + n0(c.avg) + ' km por semana.' : ''), haz: 'No añadas nada a lo que marca el plan. Mantén algún tramo corto a ritmo de carrera y deja la fuerza pesada de piernas para después. Lo que no hayas entrenado ya no llega; el cansancio sí.', b: 'fuerte', ev: 'Un análisis de 14 estudios encontró mejoras al recortar entre un 41 y un 60 % los kilómetros sin bajar intensidad ni días.', src: [['Wang y otros, 2023', pm(37163550)]] }; },
  c => { const r = c.next; if (!r || c.dr > 10) return null; const s = r.goal || c.E.predict(c.plan.V, r.m), k = s / (r.m / 1000);
    return { id: 'salida', p: 3, t: 'Sal a tu ritmo, no al de la multitud', yo: 'Para ' + r.name + (r.goal ? ', tu objetivo sale a ' : ', tu marca de referencia da unos ') + mm(k) + ' por kilómetro.', haz: 'Pasa el primer kilómetro entre ' + mm(k) + ' y ' + mm(k + 5) + '. Desde ahí busca ' + mm(k) + ' y guarda el cambio de ritmo para el ' + (r.m > 25000 ? 'último cuarto' : 'último tercio') + '.', b: 'media', ev: 'Al comparar 24 estudios, ningún reparto del ritmo ganó con claridad. Sí perjudicó salir lento durante demasiado rato, por eso el margen es pequeño.', src: [['Ramos-Campo y otros, 2026', pm(41313565)]] }; },
  c => { const r = c.next; if (!r || c.dr > 14 || !c.kg) return null;
    return { id: 'cafeina', p: 2, t: 'Café antes de correr, si ya lo toleras', yo: 'Con ' + n0(c.kg) + ' kg, la dosis baja que se estudia son unos ' + n0(Math.min(400, c.kg * 3)) + ' mg.', haz: 'Tómalo una hora antes y pruébalo primero en un entreno. Si la carrera es por la tarde, cuenta con que puede quitarte sueño. Evítalo si estás en el embarazo, tienes problemas de corazón o tomas medicación que lo desaconseje.', b: 'fuerte', ev: 'La Sociedad Internacional de Nutrición Deportiva sitúa el efecto entre 3 y 6 mg por kilo, con diferencias entre personas.', src: [['Lowery y otros, 2023', pm(37498180)]] }; },
  c => { const r = c.big; if (!r || c.db > 70 || c.db < 1) return null; const s = r.goal || c.E.predict(c.plan.V, r.m), h = s / 3600, lo = r.m > 25000 ? 45 : 30;
    return { id: 'geles', p: c.db <= 28 ? 2 : 1, t: 'Entrena también el estómago', yo: r.name + ' te llevará cerca de ' + Math.floor(h) + ' h ' + String(Math.round(h % 1 * 60)).padStart(2, '0') + ' min.', haz: 'Apunta a ' + lo + '–60 g de hidratos por hora' + (h > 2.5 ? '; si los toleras, puedes acercarte a 90 mezclando glucosa y fructosa' : '') + '. Pruébalo en las tiradas de más de 75 minutos con los mismos geles que usarás.', b: 'fuerte', ev: 'Es la cantidad recomendada para esfuerzos largos; por encima de dos horas y media puede convenir más.', src: [['Burke y otros, 2011', pm(21660838)]] }; },
  c => { if (c.km42 < 40 || c.mid < .3) return null;
    return { id: 'facil', p: 2, t: 'Haz fáciles los días fáciles', yo: 'En seis semanas, cerca del ' + n0(c.mid * 100) + ' % de tus kilómetros han ido a medio gas, según el ritmo medio de cada salida.', haz: 'En los rodajes no bajes de ' + mm(c.plan.P.E[0]) + ' por kilómetro. Si no puedes hablar con frases enteras, afloja. Así llegas con piernas a las series.', b: 'media', ev: 'En 119.452 corredores de maratón, quienes acababan antes hacían más parte del volumen en zona suave. Es una relación, no prueba la causa.', src: [['Muniz-Pumares y otros, 2025', pm(39616560)]] }; },
  c => c.row < 8 ? null : { id: 'descanso', p: 4, t: 'Regálate un día sin correr', yo: 'Llevas ' + c.row + ' días seguidos corriendo.', haz: (() => { const n = c.E.add(c.t, 1), a = c.plan.byDate[n], b = c.plan.byDate[c.E.add(n, 1)]; return c.ranToday && a && a.kind === 'long' && b && !b.km ? 'Haz la tirada de mañana muy suave y descansa de correr al día siguiente, como marca tu plan.' : 'Descansa ' + (c.ranToday ? 'mañana' : 'hoy') + ' o cambia la salida por un paseo.'; })() + ' Después, reserva un día libre cada semana o cada diez días.', b: 'practica', ev: 'Ningún estudio fija un máximo de días seguidos. Es una medida de prudencia para que asimiles lo entrenado.', src: [] },
  c => { const r = c.big; if (!r || c.db < 15 || c.long30 < 3) return null; const need = r.m > 25000 ? 30 : 18; if (c.long30 >= need) return null; const top = Math.min(need, Math.floor(c.long30 * 1.1 * 2) / 2);
    return { id: 'larga', p: 2, t: 'Alarga la tirada larga poco a poco', yo: 'Tu salida más larga del último mes es de ' + n1(c.long30) + ' km y ' + r.name + ' llega ' + enDias(c.db) + '.', haz: 'Que la próxima no pase de ' + n1(top) + ' km' + (top < need ? ', y ve subiendo hacia ' + need : '; con eso ya llegas bien') + '. Hazla seguida y a ritmo cómodo.', b: 'media', ev: 'En 5.205 corredores, pasar más de un 10 % de la salida más larga de los últimos 30 días se asoció a más lesiones. El salto entre semanas, en cambio, no mostró relación.', src: [['Frandsen y otros, 2025', pm(40623829)]] }; },
  c => { if (c.dr != null && c.dr <= 7) return null; const g = c.gym14 / 2;
    return { id: 'fuerza', p: g < 1 ? 2 : 1, t: g < 1 ? 'Dos ratos de fuerza por semana' : 'Tu fuerza suma: colócala bien', yo: 'En dos semanas has registrado ' + (c.gym14 === 1 ? 'una sesión' : c.gym14 + ' sesiones') + ' de fuerza.', haz: g < 1 ? ((c.cfg.gymDays || []).length ? 'Sigue las sesiones de fuerza de tu plan' : 'Elige días de fuerza en Ajustes y el plan te pone las sesiones') + '. Sube la carga cuando la técnica sea buena.' : 'Haz pierna pesada el mismo día que las series, después de correr, o lejos de ellas. Pocas repeticiones y buena carga ayudan más que muchas con poco peso.', b: 'fuerte', ev: 'En 16 estudios, la fuerza pesada o explosiva redujo cerca de un 4 % el gasto de energía al mismo ritmo. El orden dentro del día es criterio práctico.', src: [['Denadai y otros, 2017', pm(27497600)]] }; },
  c => { if (!c.shoe) return null;
    return { id: 'zapatillas', p: 1, t: 'Alterna dos pares de zapatillas', yo: 'Has hecho ' + c.shoe.n + ' de tus últimas ' + c.shoe.of + ' salidas con ' + (c.shoe.name || 'el mismo par') + (c.shoe.km ? ', que lleva ' + n0(c.shoe.km) + ' km' : '') + '.', haz: 'Usa otro par en los rodajes y deja el más rápido para series y carreras. No estrenes nada el día de la carrera.', b: 'media', ev: 'En 264 corredores, usar más de un par se asoció a un 39 % menos de riesgo de lesión. Es un solo estudio y sin sorteo.', src: [['Malisoux y otros, 2015', pm(24286345)]] }; },
  c => ({ id: 'sueno', p: c.hard >= 2 ? 3 : 1, t: 'Si duermes mal, baja el listón', yo: c.hard >= 2 ? 'Has marcado ' + c.hard + ' sesiones como duras en la última semana.' : '', haz: 'Tras una mala noche, cambia las series por un rodaje. Si además acumulas agujetas y cansancio varios días, descansa antes de que duela.', b: 'media', ev: 'En 339 corredores seguidos seis meses, dormir peor se asoció a un 36 % más de riesgo de lesión.', src: [['Goldberg y otros, 2025', pm(41239840)]] }),
  c => c.kg ? { id: 'proteina', p: 1, t: 'Reparte la proteína durante el día', yo: 'Con ' + n0(c.kg) + ' kg, serían unos ' + n0(c.kg * 1.8 / 5) * 5 + ' g al día.', haz: 'Pon una ración en cada comida y otra tras las sesiones largas o de fuerza. Si tienes problemas de riñón, consúltalo antes.', b: 'media', ev: 'Una revisión reciente propone cerca de 1,8 g por kilo al día en deportes de resistencia.', src: [['Witard y otros, 2025', pm(40117058)]] } : null,
  c => { const m = +c.t.slice(5, 7); if (m < 6 || m > 9) return null;
    return { id: 'calor', p: 2, t: 'Con calor, guíate por el esfuerzo', yo: '', haz: 'Corre a primera hora, lleva agua y olvida el ritmo exacto. Si te mareas o tienes escalofríos, para y busca sombra.', b: 'fuerte', ev: 'En siete maratones, las marcas empeoraron a medida que subía el calor, sobre todo en los corredores más lentos.', src: [['Ely y otros, 2007', pm(17473775)]] }; },
  () => ({ id: 'cadencia', p: 1, t: 'No persigas los 180 pasos por minuto', yo: '', haz: 'Si no te duele nada, no toques la cadencia. Si te molestan las rodillas, prueba con un 5 % más de pasos y consulta con un fisio.', b: 'media', ev: 'Dar más pasos descarga la rodilla, pero una revisión de 37 estudios no pudo concluir que evite lesiones ni mejore marcas.', src: [['Anderson y otros, 2022', pm(36057913)]] })
];

function contexto(o) {
  const { E, t, cfg, plan } = o, runs = o.runs || [], other = o.other || [], days = o.days || {}, c = { ...o, runs, other };
  const fut = (o.races || []).filter(r => r.date >= t).sort((a, b) => a.date < b.date ? -1 : 1);
  c.next = fut[0]; c.dr = c.next ? E.diff(c.next.date, t) : null; c.big = fut.find(r => r.m > 15000); c.db = c.big ? E.diff(c.big.date, t) : null;
  c.kg = +cfg.kg || 0; const km = (d, f) => runs.filter(r => r.date > E.add(t, -d) && (!f || f(r))).reduce((a, r) => a + r.m / 1000, 0), pace = r => r.mov / (r.m / 1000);
  c.avg = runs.filter(r => r.date >= E.add(t, -28) && r.date < t).reduce((a, r) => a + r.m / 1000, 0) / 4;
  c.km42 = km(42); c.mid = c.km42 ? km(42, r => pace(r) < plan.P.E[0] - 5 && pace(r) > plan.P.T[1] + 5) / c.km42 : 0;
  const on = new Set(runs.map(r => r.date)); c.ranToday = on.has(t); let d = c.ranToday ? t : E.add(t, -1); c.row = 0; while (on.has(d)) { c.row++; d = E.add(d, -1); }
  c.long30 = Math.max(0, ...runs.filter(r => r.date >= E.add(t, -30)).map(r => r.m / 1000));
  c.gym14 = new Set(other.filter(x => /Weight|Workout|Crossfit/i.test(x.type) && x.date > E.add(t, -14)).map(x => x.date).concat(Object.keys(days).filter(x => days[x].gym && x > E.add(t, -14) && x <= t))).size;
  c.hard = Object.keys(days).filter(x => x > E.add(t, -7) && x <= t && days[x].rpe >= 4).length;
  const l = runs.slice(-20).filter(r => r.gear), n = {}; l.forEach(r => n[r.gear] = (n[r.gear] || 0) + 1); const top = Object.keys(n).sort((a, b) => n[b] - n[a])[0];
  if (l.length >= 10 && n[top] >= l.length * .8) { const g = (o.gear || []).find(x => x.id === top) || {}; c.shoe = { n: n[top], of: l.length, name: g.n, km: g.km }; }
  return c;
}
function lista(o) { const c = contexto(o); return REGLAS.map(f => f(c)).filter(Boolean).map((x, i) => ({ ...x, i })).sort((a, b) => b.p - a.p || a.i - b.i); }
/* el del día rota entre los más importantes, para no repetir siempre el mismo */
function delDia(l, t, E) { const m = l.filter(x => x.p === (l[0] || {}).p); return m.length ? m[((E.num(t) % m.length) + m.length) % m.length] : null; }

/* Consejo tras cada actividad guardada en Strava.
   o: { E, t, a (actividad), runs, other, days, cfg, plan, w (sesión de ese día), v (repaso de vueltas), sig (sesión del día siguiente), rol (días clave), fuerza (título si queda por hacer), sigFuerza }
   Devuelve { t: titular, l: [frases], tono: 'ok' | 'ojo' }. Reglas propias y prudentes, no un diagnóstico. */
const DEP = { Ride: 'bici', VirtualRide: 'bici', EBikeRide: 'bici', MountainBikeRide: 'bici', GravelRide: 'bici', Hike: 'caminata', Walk: 'paseo', Swim: 'natación' };
const tipo = a => /^(Trail|Virtual)?Run$/.test(a.type) ? 'run' : /Weight|Workout|Crossfit/i.test(a.type) ? 'gym' : 'otro';
function nombre(a) { const k = a.m / 1000, m = Math.round((a.mov || a.ela) / 60), d = m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0'); return a.n ? a.n + ' carreras, ' + n1(k) + ' km en total' : tipo(a) === 'run' ? 'Carrera de ' + n1(k) + ' km' : tipo(a) === 'gym' ? 'Fuerza, ' + d : cap1(DEP[a.type] || 'actividad') + (k >= 1 ? ' de ' + n1(k) + ' km' : ', ' + d); }
const cap1 = x => x[0].toUpperCase() + x.slice(1);
function tras(o) {
  const { E, a, w, v, sig } = o, d = a.date, k = a.m / 1000, tp = tipo(a), min = (a.mov || a.ela) / 60, l = []; let t = '', tono = 'ok';
  const all = o.runs.concat(o.other), ayer = E.add(d, -1), re = (f, g) => all.filter(x => x.date > E.add(d, -f) && x.date <= E.add(d, -g)).reduce((s, x) => s + (x.re || 0), 0), wk = re(7, 0), avg = re(35, 7) / 4, carga = avg > 40 && wk > avg * 1.4;
  const like = all.filter(x => x.id !== a.id && tipo(x) === tp && x.re && x.date < d && x.date >= E.add(d, -42)).map(x => x.re).sort((x, y) => x - y), med = like.length > 4 ? like[like.length >> 1] : 0, duro = !!(med && a.re && a.re > med * 1.7), ojo = () => tono = 'ojo';
  const clave = sig && ['quality', 'long', 'race'].includes(sig.kind), hoyKm = o.runs.filter(r => r.date === d).reduce((s, r) => s + r.m / 1000, 0);
  if (tp === 'run') {
    const p = a.mov / k, P = o.plan && o.plan.P, prev = Math.max(0, ...o.runs.filter(r => r.date < d && r.date >= E.add(d, -30)).map(r => r.m / 1000)), on = new Set(o.runs.map(r => r.date)); let row = 0; for (let x = d; on.has(x); x = E.add(x, -1)) row++;
    if (w && w.kind === 'race') { t = 'Carrera terminada'; l.push('Hoy toca comer, beber y caminar un poco. El plan ya baja la carga de los próximos días.'); }
    else if (w && w.km) {
      if (w.kind === 'easy' && P && p < w.P.E[0] - 8) { ojo(); t = 'Día fácil demasiado rápido'; l.push('Ibas a ' + mm(p) + ' por kilómetro y el límite fácil está en ' + mm(w.P.E[0]) + '. La próxima vez, frena desde el principio.'); }
      else if (v && v.zone) { const q = v.got / Math.max(.1, v.want); t = q >= .85 ? 'Series cumplidas' : q >= .5 ? 'Series a medias' : 'Faltó ritmo en las series'; l.push('Hiciste ' + n1(Math.min(v.got, v.want)) + ' de ' + n1(v.want) + ' km a ' + mm(v.zone[0]) + '–' + mm(v.zone[1]) + (v.over > v.want * .4 ? ', y buena parte más rápido de lo pedido. Contrólate en las primeras.' : q < .5 ? '. No las repitas mañana: sigue con el plan.' : '.')); if (q < .5) ojo(); }
      else if (hoyKm < w.km * .7) { t = 'Más corta de lo previsto'; l.push('Hiciste ' + n1(hoyKm) + ' de ' + n1(w.km) + ' km. No intentes recuperarlos mañana.'); }
      else { t = w.kind === 'long' ? 'Tirada larga hecha' : 'Sesión cumplida'; if (hoyKm > w.km * 1.3) { ojo(); t = 'Más larga de lo previsto'; l.push('Hiciste ' + n1(hoyKm) + ' km y tocaban ' + n1(w.km) + '. Ese extra también hay que recuperarlo.'); } }
    } else if (w) { ojo(); t = 'Corriste en un día de descanso'; l.push('Cuenta como carga. Si puedes, mueve el descanso a mañana.'); }
    else { const z = P && (p >= P.E[0] - 5 ? 'a ritmo fácil' : p > P.T[1] + 5 ? 'a medio gas' : 'a ritmo fuerte'); t = 'Carrera guardada'; l.push(n1(k) + ' km a ' + mm(p) + ' por kilómetro' + (z ? ', ' + z : '') + '.'); }
    const sola = (a.max || a.m) / 1000; if (prev > 5 && sola > prev * 1.1 && sola > 8 && !(w && w.kind === 'race')) { ojo(); l.push('Pasa en más de un 10 % tu salida más larga de los 30 días anteriores, que era de ' + n1(prev) + ' km. No la alargues más esta semana.'); }
    if (v && v.drift > .05) l.push('En la segunda mitad el mismo ritmo te costó más pulso. Sal algo más lento o bebe más si hacía calor.');
    if (row >= 8) { ojo(); l.push('Llevas ' + row + ' días seguidos corriendo' + (clave ? ': descansa después de la próxima sesión.' : ': deja uno libre.')); }
    if (min >= 75) l.push('Come hidratos y proteína en la próxima hora o dos, y bebe hasta quitarte la sed.');
    if (o.fuerza) l.push('Te queda la fuerza de hoy: ' + o.fuerza.toLowerCase() + '.' + (tono === 'ojo' || duro ? ' Si notas las piernas cargadas, haz una serie menos de cada ejercicio.' : ''));
  } else if (tp === 'gym') {
    t = 'Fuerza hecha'; const again = all.some(x => x.id !== a.id && tipo(x) === 'gym' && x.date === ayer);
    if (w && w.gym) l.push('Era la que tocaba. Marca las series y apunta los pesos para saber de dónde partir la próxima vez.');
    else if (w) l.push('El plan no la pedía para este día. Si has trabajado pierna, cuenta con notarla uno o dos días.');
    if (again) l.push('Es el segundo día seguido de fuerza: deja al menos 48 horas antes de volver a cargar pierna.');
    l.push('Incluye una ración de proteína en la próxima comida.');
  } else {
    const largo = min >= 90; t = duro || largo ? 'También suma carga' : 'Actividad suave guardada'; if (largo || duro) ojo();
    l.push(largo || duro ? 'No castiga las piernas como correr, pero cansa igual. Cuéntala como un entreno.' : 'Ayuda a moverte sin restarte frescura para correr.'); if (largo) l.push('Come y bebe bien en las próximas dos horas.');
  }
  if (duro && !(w && w.kind === 'race')) { ojo(); l.push('Strava le da un esfuerzo de ' + n0(a.re) + ', cuando lo habitual en ti es ' + n0(med) + '. Prioriza dormir esta noche.'); }
  if (carga) { ojo(); l.push('Tu carga de los últimos siete días va un ' + n0((wk / avg - 1) * 100) + ' % por encima de tu media.'); }
  let mov = '';
  if (sig && d >= E.add(o.t, -1)) {
    const cu = E.add(d, 1) === o.t ? 'Hoy' : 'Mañana', s = sig.km ? sig.title.toLowerCase() : sig.gym ? 'solo fuerza' : 'descanso';
    if (sig.kind === 'race') l.push(cu + ' compites. Nada más hasta entonces.');
    else if (clave && tono === 'ojo') { l.push(cu + ' toca ' + s + '. Si te levantas con cansancio, haz la versión corta o muévela un día.'); mov = E.add(d, 1); }
    else if (!sig.km && sig.gym) l.push(cu + ' no corres: solo fuerza.'); else l.push(cu + ' toca ' + s + (tono === 'ojo' && sig.km ? ': hazlo muy suave.' : '.'));
  }
  return { t, l, tono, ver: mov };
}
/* ---------- análisis de una carrera ---------- */
// Ritmo equivalente en llano: ajuste empírico del coste de la pendiente (g en %). Es una estimación.
const llano = g => { g = Math.max(-25, Math.min(30, g)); return 1 + .0303 * g + .00188 * g * g; };
// s: series de Strava {time, distance, heart_rate, altitude}; z: zonas de pulso; P: ritmos; suave: tocaba ir fácil
function analiza(o) {
  const { s, z, P, suave } = o, t = s.time, d = s.distance, h = s.heart_rate, e = s.altitude, n = t.length; if (!d || n < 20) return null;
  const gaps = t.slice(1).map((x, i) => x - t[i]).sort((a, b) => a - b), med = gaps[gaps.length >> 1] || 1, seg = [];
  const alt = e && e.map((_, i) => { const a = e.slice(Math.max(0, i - 2), i + 3); return a.reduce((x, y) => x + y, 0) / a.length; });
  for (let i = 1; i < n; i++) { const m = d[i] - d[i - 1]; if (m <= 0) continue; const a = Math.max(0, i - 2), b = Math.min(n - 1, i + 1), g = alt && d[b] > d[a] ? 100 * (alt[b] - alt[a]) / (d[b] - d[a]) : 0; let q = t[i] - t[i - 1]; if (q > med * 3) q = med; seg.push({ q, m, l: m * llano(g), h: h ? h[i] : 0, d: d[i], up: alt ? Math.max(0, alt[i] - alt[i - 1]) : 0 }); }
  const S = (a, k) => a.reduce((x, y) => x + y[k], 0), T = S(seg, 'q'), out = { T, p: T / S(seg, 'm') * 1000, pl: T / S(seg, 'l') * 1000, l: [] };
  if (h && z && z.length >= 5) { out.z = z.map(x => seg.filter(y => y.h >= x.min && (x.max == null || y.h < x.max + 1)).reduce((a, y) => a + y.q, 0)); out.rango = z.map((x, i) => i === 0 ? 'hasta ' + x.max : x.max == null ? 'desde ' + x.min : x.min + '–' + x.max); }
  if (h) { out.hm = seg.reduce((a, y) => a + y.h * y.q, 0) / T; out.hx = Math.max(...h); }
  // ritmo en llano, suavizado unos 100 m, repartido en cuatro franjas
  if (P) { const lim = [P.E[1], P.E[0], P.T[1] + 5]; out.r = [0, 0, 0, 0]; seg.forEach((y, i) => { const a = seg.slice(Math.max(0, i - 2), i + 3), p = S(a, 'q') / S(a, 'l') * 1000; out.r[p > lim[0] ? 0 : p >= lim[1] ? 1 : p > lim[2] ? 2 : 3] += y.q; }); out.lim = lim; }
  out.km = []; const last = d[n - 1]; for (let k = 0; k * 1000 < last - 250; k++) { const a = seg.filter(y => y.d > k * 1000 && y.d <= k * 1000 + 1000); if (S(a, 'm') > 200) out.km.push({ k: k + 1, p: S(a, 'q') / S(a, 'm') * 1000, pl: S(a, 'q') / S(a, 'l') * 1000, h: h ? a.reduce((x, y) => x + y.h * y.q, 0) / S(a, 'q') : 0, hx: h ? Math.max(...a.map(y => y.h)) : 0, up: S(a, 'up') }); }
  const K = out.km, pc = x => n0(100 * x / T) + ' %', kf = x => 'kilómetro ' + x.k;
  if (out.z) {
    const f = (out.z[0] + out.z[1]) / T, x = (out.z[3] + out.z[4]) / T; out.facil = f;
    out.l.push(f >= .85 ? 'Pulso de rodaje fácil: ' + pc(out.z[0] + out.z[1]) + ' del tiempo en zonas 1 y 2.' + (suave ? ' Justo lo que tocaba.' : '') : x > .2 ? 'Fue exigente: ' + pc(out.z[3] + out.z[4]) + ' del tiempo en zonas 4 y 5. Deja uno o dos días suaves detrás.' : 'Pulso intermedio: ' + pc(out.z[2] + out.z[3] + out.z[4]) + ' del tiempo por encima de zona 2.' + (suave ? ' Para un día fácil, baja el ritmo hasta poder hablar.' : ''));
  }
  if (out.r) {
    const f = (out.r[0] + out.r[1]) / T;
    if (suave && f < .6 && out.facil >= .85) out.l.push('Tus piernas fueron algo por encima del ritmo fácil, aunque el corazón lo llevó bien. Guíate por el pulso y no por el reloj.');
    if (out.p - out.pl > 8) out.l.push('Las cuestas engañan: fuiste a ' + mm(out.p) + ', que en llano equivale a unos ' + mm(out.pl) + ' por kilómetro.');
  }
  if (h && K.length > 4) {
    const top = K.slice(1).reduce((a, x) => x.hx > a.hx ? x : a), prev = K[K.indexOf(top) - 1];
    if (top.up > 20 && top.hx > prev.h + 15) out.l.push('En el ' + kf(top) + ' subiste ' + n0(top.up) + ' m y el pulso llegó a ' + n0(top.hx) + '. En un día suave, camina esa cuesta: no pierdes nada y llegas con más piernas al día siguiente.');
    const c = K.slice(2), q = c.length >> 1; if (c.length >= 6 && S(K, 'up') / K.length < 8) { const ef = a => a.reduce((x, y) => x + 1 / y.pl / y.h, 0) / a.length; out.drift = 1 - ef(c.slice(-q)) / ef(c.slice(0, q)); if (out.drift > .06) out.l.push('En la segunda mitad cada kilómetro te costó un ' + n0(out.drift * 100) + ' % más de pulso. Suele ser cansancio, calor o falta de agua.'); else if (T > 2700) out.l.push('El pulso aguantó estable hasta el final. Buena señal de fondo.'); }
  }
  return out;
}
// Cruza lo que sentiste (1 muy fácil … 5 al límite) con lo que marcó el pulso
function siente(rpe, facil, manana) {
  if (!rpe || facil == null) return ''; const suave = facil >= .85, luego = manana ? ' ' + manana : '';
  if (rpe >= 4) return suave ? 'Te costó más de lo que dice el pulso. Suele pasar con las piernas cargadas o poco sueño.' + luego : 'Pulso y sensaciones coinciden: fue duro. Prioriza comer, beber y dormir.' + luego;
  if (rpe <= 2) return suave ? 'Coincide con el pulso: día fácil bien hecho.' : 'Lo notaste fácil, pero el pulso fue alto. Comprueba que el sensor vaya bien sujeto o si había calor, café o poco sueño.';
  return suave ? 'Normal para un rodaje con cuestas.' + (manana ? ' Mañana sal despacio y decide a los dos kilómetros.' : '') : 'Encaja con lo que marcó el pulso.';
}
const api = { analiza, siente, lista, delDia, BASE, tras, nombre, tipo };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Consejos = api;
})(typeof self !== 'undefined' ? self : this);
