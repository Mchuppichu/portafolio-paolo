{
const t = location.hash.slice(1), $ = i => document.getElementById(i); history.replaceState(null, '', location.pathname);
$('f').onsubmit = async e => { e.preventDefault(); $('err').textContent = ''; try { const r = await fetch('/api/reset', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: t, password: $('pass').value }) }), j = await r.json(); if (r.ok) location.href = '/'; else $('err').textContent = j.message; } catch { $('err').textContent = 'No hay conexión. Vuelve a intentarlo.'; } };
}
