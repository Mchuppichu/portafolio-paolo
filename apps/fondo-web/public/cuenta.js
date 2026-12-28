{
const $ = i => document.getElementById(i), el = (t, x, c) => { const e = document.createElement(t); if (x != null) e.textContent = x; if (c) e.className = c; return e; };
async function api(p, b, m) { let r; try { r = await fetch(p, b || m ? { method: m || 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b || {}) } : {}); } catch { throw new Error('No hay conexión. Vuelve a intentarlo.'); } const j = await r.json().catch(() => ({})); if (r.status === 401 && j.error === 'signed_out') { location.href = '/entrar'; return new Promise(() => {}); } if (!r.ok) throw Object.assign(new Error(j.message || 'Algo ha fallado.'), { code: j.error }); return j; }
const say = t => { $('msg').textContent = t; $('msg').hidden = !t; if (t) $('msg').scrollIntoView({ block: 'nearest' }); };
const MSG = { ok: 'Strava conectado. Tu plan ya puede compararse con lo que corres.', denied: 'No has dado permiso en Strava. Puedes conectarlo cuando quieras.', scope: 'Para comparar tu plan, Strava tiene que dejar leer tus actividades. Vuelve a conectar y deja marcada esa casilla.', taken: 'Ese Strava ya está conectado a otra cuenta de Fondo.', full: 'Ahora mismo no quedan plazas para conectar Strava. Mientras tanto, puedes añadir tus salidas aquí.', off: 'La conexión con Strava todavía no está activada.', error: 'No se ha podido conectar con Strava. Vuelve a intentarlo.' };
const q = new URLSearchParams(location.search).get('strava'); if (q) { say(MSG[q] || MSG.error); history.replaceState(null, '', '/cuenta'); }

async function me() {
  const u = await api('/api/me'), s = u.strava, b = $('sbtn'); $('mail').textContent = u.email; b.textContent = '';
  if (s.connected) { $('stxt').textContent = 'Conectado. Fondo lee tus actividades, zonas y zapatillas; no publica nada.'; const x = el('button', 'Desconectar', 'b'); x.onclick = async () => { x.disabled = true; try { await api('/api/strava/disconnect', {}); say('Strava desconectado. He borrado lo que se había leído.'); } catch (e) { say(e.message); } me(); }; b.append(x); }
  else if (!s.available) $('stxt').textContent = MSG.off + ' Puedes añadir tus salidas aquí abajo.'; else if (s.full) $('stxt').textContent = MSG.full;
  else { $('stxt').textContent = 'Conéctalo y el plan se comparará solo con lo que corres.'; const a = el('a', 'Conectar con Strava', 'b main'); a.href = '/strava/conectar'; b.append(a); }
}
const hms = s => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = String(s % 60).padStart(2, '0'); return h ? h + ':' + String(m).padStart(2, '0') + ':' + x : m + ':' + x; };
async function runs() {
  const l = (await api('/api/runs')).runs, box = $('runs'); box.textContent = ''; if (!l.length) return;
  for (const r of l.slice(0, 12)) { const d = el('div', null, 'bk'), a = el('span'); a.append(el('b', (r.m / 1000).toLocaleString('es-ES', { maximumFractionDigits: 1 }) + ' km en ' + hms(r.mov)), el('br'), el('small', new Date(r.start).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }), 'soft')); const x = el('button', 'Quitar', 'b'); x.onclick = async () => { x.disabled = true; try { await api('/api/runs/' + r.id, null, 'DELETE'); } catch (e) { say(e.message); } runs(); }; d.append(a, x); box.append(d); }
  if (l.length > 12) box.append(el('p', 'Y ' + (l.length - 12) + ' más antiguas.', 'soft s'));
}
const now = new Date(); $('rd').value = $('rd').max = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
$('fr').onsubmit = async e => {
  e.preventDefault(); $('re').textContent = ''; const km = +$('rk').value.trim().replace(',', '.'), t = $('rt').value.trim().split(':').map(Number), s = t.some(x => !(x >= 0)) ? 0 : t.length === 3 ? t[0] * 3600 + t[1] * 60 + t[2] : t.length === 2 ? t[0] * 60 + t[1] : t[0] * 60;
  if (!(km > 0) || !(s > 0)) return void ($('re').textContent = 'Escribe los kilómetros y el tiempo, por ejemplo 10,2 y 52:30.');
  try { await api('/api/runs', { start: $('rd').value + 'T' + $('rh').value + ':00', name: 'Carrera', m: km * 1000, mov: s }); $('rk').value = $('rt').value = ''; say('Salida añadida.'); runs(); } catch (x) { $('re').textContent = x.message; }
};
$('pick').onclick = () => $('file').click();
$('file').onchange = async () => {
  const fs = [...$('file').files]; let ok = 0, dup = 0; const bad = []; $('pick').disabled = true;
  for (const f of fs) { say('Leyendo ' + (ok + dup + bad.length + 1) + ' de ' + fs.length + '…'); try { if (f.size > 4e7) throw new Error('Pesa demasiado.'); await api('/api/runs', self.leerEntreno(await f.text())); ok++; } catch (e) { if (e.code === 'exists') dup++; else bad.push(f.name + ': ' + e.message); } }
  $('file').value = ''; $('pick').disabled = false; say([ok ? (ok === 1 ? 'Una salida añadida.' : ok + ' salidas añadidas.') : '', dup ? (dup === 1 ? 'Una ya estaba.' : dup + ' ya estaban.') : '', ...bad.slice(0, 3), bad.length > 3 ? 'Y ' + (bad.length - 3) + ' más con errores.' : ''].filter(Boolean).join(' ')); runs();
};
$('fp').onsubmit = async e => { e.preventDefault(); $('pe').textContent = ''; try { await api('/api/password', { old: $('p0').value, password: $('p1').value }); e.target.reset(); say('Contraseña cambiada. Se ha cerrado la sesión en tus otros dispositivos.'); } catch (x) { $('pe').textContent = x.message; } };
$('out').onclick = async () => { try { await api('/api/logout', {}); location.href = '/entrar'; } catch (e) { say(e.message); } };
$('del').onclick = () => { $('fd').hidden = false; $('dp').focus(); }; $('dn').onclick = () => { $('fd').hidden = true; };
$('fd').onsubmit = async e => { e.preventDefault(); try { await api('/api/delete-account', { password: $('dp').value }); location.href = '/entrar'; } catch (x) { $('de').textContent = x.message; } };
fetch('/novedades.json').then(r => r.json()).then(l => l.slice(0, 5).forEach(n => { const u = el('ul'); n.cambios.forEach(c => u.append(el('li', c))); $('news').append(el('h3', 'Versión ' + n.version + ', ' + new Date(n.fecha).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })), u); })).catch(() => {});
me().catch(e => say(e.message)); runs().catch(e => say(e.message));
}
