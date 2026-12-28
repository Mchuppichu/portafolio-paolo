'use strict';
const path = require('node:path'), fs = require('node:fs');
const root = path.join(__dirname, '..');
if (fs.existsSync(path.join(root, '.env'))) process.loadEnvFile(path.join(root, '.env'));
const e = process.env, dev = e.DEV === '1';
const bad = m => { console.error('Configuración: ' + m); process.exit(1); };
if (!dev && (!e.SECRET || e.SECRET.length < 32)) bad('SECRET tiene que tener al menos 32 caracteres. Genera uno con: openssl rand -hex 32');
if (!dev && !/^https:\/\//.test(e.BASE_URL || '')) bad('BASE_URL tiene que ser la dirección pública, con https://');
const signup = e.SIGNUP || 'invite';
if (!['open', 'invite', 'closed'].includes(signup)) bad('SIGNUP solo puede ser open, invite o closed.');
if (!dev && signup === 'invite' && (e.INVITE_CODE || '').length < 8) bad('Con SIGNUP=invite hace falta un INVITE_CODE de 8 caracteres o más.');
module.exports = {
  dev, port: +e.PORT || 8080, file: path.join(e.DATA_DIR || path.join(root, 'data'), 'fondo.db'),
  baseUrl: (e.BASE_URL || 'http://localhost:' + (+e.PORT || 8080)).replace(/\/+$/, ''), secret: e.SECRET || 'solo-para-desarrollo-local-no-usar-fuera',
  signup, invite: e.INVITE_CODE || 'fondo-dev', stravaId: e.STRAVA_CLIENT_ID, stravaSecret: e.STRAVA_CLIENT_SECRET, stravaMax: +e.STRAVA_MAX || 1, stravaVerify: e.STRAVA_VERIFY_TOKEN,
  trustProxy: e.TRUST_PROXY === '1', legal: { name: e.LEGAL_NAME, email: e.LEGAL_EMAIL },
  mail: e.RESEND_API_KEY && e.MAIL_FROM ? async (to, subject, text) => { const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { authorization: 'Bearer ' + e.RESEND_API_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ from: e.MAIL_FROM, to, subject, text }), signal: AbortSignal.timeout(15000) }); if (!r.ok) throw new Error('el servicio de correo respondió ' + r.status); } : null,
  log: (...a) => console.error(new Date().toISOString(), ...a)
};
