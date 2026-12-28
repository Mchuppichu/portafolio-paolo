// Lee un GPX o TCX y lo resume en distancia, tiempo y vueltas de 1 km. El archivo no sale del navegador.
{
const rad = x => x * Math.PI / 180;
const hav = (a, b) => { const p = rad(b.lat - a.lat), l = rad(b.lon - a.lon), h = Math.sin(p / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(l / 2) ** 2; return 12742000 * Math.asin(Math.min(1, Math.sqrt(h))); };
const kid = (e, n) => { const x = e.getElementsByTagNameNS('*', n)[0]; return x ? x.textContent.trim() : ''; };
const pad = n => String(n).padStart(2, '0');
self.leerEntreno = function (text) {
  const d = new DOMParser().parseFromString(text, 'application/xml'); if (d.getElementsByTagName('parsererror').length) throw new Error('No parece un GPX o TCX válido.');
  const g = [...d.getElementsByTagNameNS('*', 'trkpt')], t = [...d.getElementsByTagNameNS('*', 'Trackpoint')];
  const pts = (g.length ? g.map(e => ({ at: Date.parse(kid(e, 'time')), lat: +e.getAttribute('lat'), lon: +e.getAttribute('lon'), hr: +kid(e, 'hr') || 0 })) : t.map(e => ({ at: Date.parse(kid(e, 'Time')), lat: parseFloat(kid(e, 'LatitudeDegrees')), lon: parseFloat(kid(e, 'LongitudeDegrees')), d: parseFloat(kid(e, 'DistanceMeters')), hr: +kid(e, 'HeartRateBpm') || 0 }))).filter(p => Number.isFinite(p.at));
  if (pts.length < 10) throw new Error('No tiene hora en los puntos o es demasiado corto.');
  const laps = []; let m = 0, mov = 0, L = { m: 0, s: 0, h: 0, n: 0 };
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], s = (b.at - a.at) / 1000; if (!(s > 0)) continue;
    let k = Number.isFinite(b.d) && Number.isFinite(a.d) ? b.d - a.d : Number.isFinite(b.lat) && Number.isFinite(a.lat) ? hav(a, b) : 0;
    if (!(k > 0) || k / s > 12) k = 0;                                                    // saltos de GPS
    m += k; if (k / s < 0.6) continue;                                                    // parado: no cuenta como tiempo en movimiento
    mov += s; L.m += k; L.s += s; if (b.hr) { L.h += b.hr * s; L.n += s; }
    if (L.m >= 1000) { laps.push([Math.round(L.m), Math.round(L.s), L.n ? Math.round(L.h / L.n) : 0]); L = { m: 0, s: 0, h: 0, n: 0 }; }
  }
  if (L.m > 100) laps.push([Math.round(L.m), Math.round(L.s), L.n ? Math.round(L.h / L.n) : 0]);
  const z = new Date(pts[0].at), start = z.getFullYear() + '-' + pad(z.getMonth() + 1) + '-' + pad(z.getDate()) + 'T' + pad(z.getHours()) + ':' + pad(z.getMinutes()) + ':' + pad(z.getSeconds());
  return { start, name: (kid(d, 'name') || 'Carrera').slice(0, 100), m: Math.round(m), mov: Math.round(mov), ela: Math.max(Math.round(mov), Math.round((pts[pts.length - 1].at - pts[0].at) / 1000)), laps };
};
}
