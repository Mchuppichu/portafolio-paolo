'use strict';
// npm run admin -- cuentas | enlace correo@ejemplo.com | copia
const cfg = require('./config'), { open, backup } = require('./db'), db = open(cfg.file), [cmd, arg] = process.argv.slice(2);
if (cmd === 'cuentas') console.table(db.prepare("SELECT u.id, u.email AS correo, date(u.created/1000,'unixepoch') AS alta, EXISTS(SELECT 1 FROM strava s WHERE s.user=u.id) AS strava, (SELECT count(*) FROM runs r WHERE r.user=u.id) AS salidas FROM users u ORDER BY u.id").all());
else if (cmd === 'enlace' && arg) { const app = require('./app')(db, cfg), l = app.resetLink(arg); app.server.emit('close'); console.log(l ? 'Enlace para cambiar la contraseña, válido 24 horas:\n' + l : 'No hay ninguna cuenta con ese correo.'); }
else if (cmd === 'copia') console.log(backup(db, cfg.file, new Date().toISOString().slice(0, 19).replace(/:/g, '')));
else console.log('Uso:\n  npm run admin -- cuentas\n  npm run admin -- enlace correo@ejemplo.com\n  npm run admin -- copia');
db.close();
