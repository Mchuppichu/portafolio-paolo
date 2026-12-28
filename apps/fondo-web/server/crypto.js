'use strict';
const c = require('node:crypto'), { promisify } = require('node:util'), scrypt = promisify(c.scrypt);
const OPT = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const token = () => c.randomBytes(32).toString('base64url');
const hash = t => c.createHash('sha256').update(String(t)).digest('hex');
async function hashPass(p) { const s = c.randomBytes(16), k = await scrypt(p.normalize('NFKC'), s, 32, OPT); return 's1$' + s.toString('base64url') + '$' + k.toString('base64url'); }
async function checkPass(p, stored) {
  const [, s, k] = (stored || 's1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA').split('$');       // sin cuenta también se calcula: mismo tiempo
  const a = Buffer.from(k, 'base64url'), b = await scrypt(String(p).normalize('NFKC'), Buffer.from(s, 'base64url'), 32, OPT);
  return c.timingSafeEqual(a, b) && !!stored;
}
const same = (a, b) => c.timingSafeEqual(Buffer.from(hash(a)), Buffer.from(hash(b)));
function box(secret) {
  const key = Buffer.from(c.hkdfSync('sha256', secret, 'fondo', 'strava-tokens', 32));
  return {
    seal(o) { const iv = c.randomBytes(12), e = c.createCipheriv('aes-256-gcm', key, iv), d = Buffer.concat([e.update(JSON.stringify(o)), e.final()]); return Buffer.concat([iv, e.getAuthTag(), d]).toString('base64url'); },
    open(s) { const b = Buffer.from(s, 'base64url'), d = c.createDecipheriv('aes-256-gcm', key, b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()])); }
  };
}
module.exports = { token, hash, hashPass, checkPass, same, box };
