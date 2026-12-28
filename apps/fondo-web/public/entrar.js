{
const $ = i => document.getElementById(i); let mode = 'in', cfg = { signup: 'open' };
function set(m) {
  mode = m; const up = m === 'up', fg = m === 'forgot';
  $('sIn').setAttribute('aria-pressed', m === 'in'); $('sUp').setAttribute('aria-pressed', up);
  $('lp').hidden = fg; $('hint').hidden = !up; $('lk').hidden = !up; $('lc').hidden = !(up && cfg.signup === 'invite'); $('pass').autocomplete = up ? 'new-password' : 'current-password';
  $('go').textContent = up ? 'Crear cuenta' : fg ? 'Enviarme un enlace' : 'Entrar'; $('forgot').hidden = m !== 'in'; $('err').textContent = up && cfg.signup === 'closed' ? 'Ahora mismo no se admiten cuentas nuevas.' : ''; $('go').disabled = up && cfg.signup === 'closed';
}
$('sIn').onclick = () => set('in'); $('sUp').onclick = () => set('up'); $('forgot').onclick = () => set('forgot');
fetch('/api/config').then(r => r.json()).then(c => { cfg = c; set(mode); const code = new URLSearchParams(location.hash.slice(1)).get('invitacion'); if (code) { $('code').value = code; set('up'); } }).catch(() => {});
$('f').onsubmit = async e => {
  e.preventDefault(); $('err').textContent = '';
  if (mode === 'up' && !$('consent').checked) { $('err').textContent = 'Para crear la cuenta tienes que aceptar la privacidad.'; return; }
  $('go').disabled = true;
  try {
    const r = await fetch({ in: '/api/login', up: '/api/signup', forgot: '/api/forgot' }[mode], { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: $('email').value, password: $('pass').value, code: $('code').value, consent: $('consent').checked }) }), j = await r.json();
    if (!r.ok) $('err').textContent = j.message; else if (mode === 'forgot') $('err').textContent = 'Si hay una cuenta con ese correo, te llegará un enlace en unos minutos.'; else { location.href = '/'; return; }
  } catch { $('err').textContent = 'No hay conexión. Vuelve a intentarlo.'; }
  $('go').disabled = false;
};
}
