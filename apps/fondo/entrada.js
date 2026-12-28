// Entrada: inicio de sesión y carga. No pide contraseñas: la página ya va detrás de la cuenta de Claude y Strava se lee con el conector.
// Una sola ruta a toda pantalla, que se dibuja con el avance real de la carga.
self.Entrada = (() => {
  const $ = s => document.querySelector(s), g = $('#gate'), cv = $('#gc'), slow = matchMedia('(prefers-reduced-motion:reduce)');
  let xy = null, lit = 0, want = 0, raf = 0, mode = 'load', bye = 0;
  function paint() {
    const W = cv.clientWidth, H = cv.clientHeight, k = Math.min(2, devicePixelRatio || 1); if (!W || !H) return;
    if (cv.width !== Math.round(W * k) || cv.height !== Math.round(H * k)) { cv.width = Math.round(W * k); cv.height = Math.round(H * k); }
    const c = cv.getContext('2d'); c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, W, H); if (!xy) return;
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < xy.length; i += 2) { x0 = Math.min(x0, xy[i]); x1 = Math.max(x1, xy[i]); y0 = Math.min(y0, xy[i + 1]); y1 = Math.max(y1, xy[i + 1]); }
    const lw = Math.max(9, Math.min(W, H) * .042), m = lw * .95, z = Math.min((W - 2 * m) / (x1 - x0), (H - 2 * m) / (y1 - y0)), ox = (W - (x1 - x0) * z) / 2, oy = (H - (y1 - y0) * z) / 2; let P = [];
    // Puntos separados al menos medio trazo: así la línea gruesa sale limpia
    for (let i = 0; i < xy.length; i += 2) { const p = [ox + (xy[i] - x0) * z, oy + (xy[i + 1] - y0) * z], q = P[P.length - 1]; if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > lw * .9) P.push(p); }
    // Curvas suaves: se recorta cada esquina dos veces
    for (let n = 0; n < 2; n++) { const Q = [P[0]]; for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i]; Q.push([a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25], [a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75]); } Q.push(P[P.length - 1]); P = Q; }
    const L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    const line = (to, col) => { let e = P[0]; c.beginPath(); c.moveTo(e[0], e[1]); for (let i = 1; i < P.length && L[i - 1] < to; i++) { const f = Math.min(1, (to - L[i - 1]) / (L[i] - L[i - 1])); e = [P[i - 1][0] + (P[i][0] - P[i - 1][0]) * f, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * f]; c.lineTo(e[0], e[1]); } c.strokeStyle = col; c.stroke(); return e; };
    c.lineWidth = lw; c.lineJoin = c.lineCap = 'round'; const T = L[L.length - 1];
    line(T, '#b91006'); const e = line(Math.max(.01, T * lit), '#fff'); c.beginPath(); c.arc(e[0], e[1], lw * .85, 0, 7); c.fillStyle = '#0c0c0c'; c.fill();
  }
  function step() { raf = 0; const d = want - lit; lit = slow.matches || Math.abs(d) < .004 ? want : lit + d * .1; $('#gp').textContent = Math.round(lit * 100); paint(); if (lit !== want) raf = requestAnimationFrame(step); }
  const to = v => { want = v; if (!raf) raf = requestAnimationFrame(step); };
  // El nombre ocupa justo el ancho de su columna, con la fuente que haya cargado
  const word = $('.gw'), fit = () => { const w = word.parentNode.clientWidth && word.clientWidth; if (!w) return; const t = word.firstElementChild; word.style.fontSize = '100px'; const n = 100 * w / t.getBoundingClientRect().width; word.style.fontSize = Math.min(n, innerHeight * .3) + 'px'; };
  const size = new ResizeObserver(() => { fit(); paint(); }); size.observe(cv); size.observe(g); if (document.fonts) document.fonts.ready.then(fit);
  fetch('portada.json').then(r => r.json()).then(r => { xy = r.xy; $('#gc').setAttribute('aria-label', 'Tu ruta de ' + r.t); $('#gt').textContent = r.t; if (mode === 'login' && !slow.matches) { lit = 0; to(1); } paint(); }).catch(() => {});
  return {
    // m: 'load' | 'login' | 'off'
    show(m, o = {}) {
      const was = mode; mode = m;
      if (m === 'off') { if (was === 'off') return; if (slow.matches) { g.hidden = true; return; } g.classList.add('bye'); bye = setTimeout(() => { g.hidden = true; g.classList.remove('bye'); }, 380); return; }
      clearTimeout(bye); g.classList.remove('bye'); g.hidden = false;
      $('#gl').hidden = m !== 'load'; $('#gi').hidden = m !== 'login';
      if (m === 'load') {
        const n = o.steps.filter(s => s[1]).length, next = o.steps.find(s => !s[1]); if (was === 'login') lit = 0; to(n / o.steps.length);
        const t = next ? 'Leyendo ' + next[0].charAt(0).toLowerCase() + next[0].slice(1) : 'Listo'; if ($('#gs').textContent !== t) $('#gs').textContent = t;
        $('#gz').hidden = !o.late;
      } else {
        to(1); $('#gh').textContent = o.name ? 'Hola, ' + o.name : 'Hola'; $('#ge').textContent = o.err || ''; $('#gk').hidden = !o.link; $('#gy').hidden = !!o.err;
        $('#go').textContent = o.err ? 'Volver a intentarlo' : 'Entrar con Strava';
        if (was !== 'login') { scrollTo(0, 0); if (o.focus) $('#go').focus({ preventScroll: true }); }
      }
    }
  };
})();
