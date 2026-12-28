'use strict';
const cfg = require('./config'), { open, backup } = require('./db'), db = open(cfg.file), { server } = require('./app')(db, cfg);
server.listen(cfg.port, () => console.log('Fondo ' + require('../package.json').version + ' en ' + cfg.baseUrl));
const copy = () => { try { backup(db, cfg.file, new Date().toISOString().slice(0, 10)); } catch (e) { cfg.log('copia', e.message); } };
copy(); setInterval(copy, 6 * 36e5).unref();
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { server.close(() => { db.close(); process.exit(0); }); server.closeIdleConnections(); setTimeout(() => process.exit(0), 8000).unref(); });
