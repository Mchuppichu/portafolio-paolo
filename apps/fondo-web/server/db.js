'use strict';
// Base de datos (SQLite incluido en Node). Los cambios de estructura van SOLO añadiendo pasos al final de MIGRATIONS.
const { DatabaseSync } = require('node:sqlite'), fs = require('node:fs'), path = require('node:path');

const MIGRATIONS = [
  // 1: versión inicial
  `CREATE TABLE users(id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE, pass TEXT NOT NULL, created INTEGER NOT NULL, consent_at INTEGER NOT NULL, consent_v TEXT NOT NULL);
   CREATE TABLE sessions(hash TEXT PRIMARY KEY, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
   CREATE INDEX sessions_user ON sessions(user);
   CREATE TABLE tokens(hash TEXT PRIMARY KEY, kind TEXT NOT NULL, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
   CREATE TABLE docs(user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, path TEXT NOT NULL, json TEXT NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY(user, path)) WITHOUT ROWID;
   CREATE TABLE runs(id TEXT PRIMARY KEY, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, start TEXT NOT NULL, json TEXT NOT NULL, UNIQUE(user, start));
   CREATE TABLE strava(user INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, athlete TEXT NOT NULL UNIQUE, tokens TEXT NOT NULL, connected INTEGER NOT NULL);
   CREATE TABLE cache(user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, key TEXT NOT NULL, json TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY(user, key)) WITHOUT ROWID;`
];

function open(file) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA secure_delete=ON;');
  const v = db.prepare('PRAGMA user_version').get().user_version;
  if (v > MIGRATIONS.length) throw new Error('La base de datos es de una versión más nueva que este programa.');
  if (v && v < MIGRATIONS.length && file !== ':memory:') backup(db, file, 'antes-de-v' + MIGRATIONS.length);   // copia antes de tocar nada
  for (let i = v; i < MIGRATIONS.length; i++) {
    db.exec('BEGIN');
    try { db.exec(MIGRATIONS[i]); db.exec('PRAGMA user_version=' + (i + 1)); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; }
  }
  return db;
}
function backup(db, file, tag) {
  const dir = path.join(path.dirname(file), 'copias'); fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const out = path.join(dir, 'fondo-' + tag + '.db'); if (fs.existsSync(out)) return out;
  db.prepare('VACUUM INTO ?').run(out);
  for (const f of fs.readdirSync(dir)) { const p = path.join(dir, f); if (/^fondo-.*\.db$/.test(f) && p !== out && Date.now() - fs.statSync(p).mtimeMs > 7 * 864e5) fs.unlinkSync(p); }   // ninguna copia dura más de una semana
  return out;
}
module.exports = { open, backup, MIGRATIONS };
