import { createRequire } from 'module';

const require = createRequire(import.meta.url);
let _driver = null;

export function cargarDriverSqlite() {
  if (_driver) return _driver;
  try {
    const mod = require('node:sqlite');
    if (mod?.DatabaseSync) {
      _driver = { nombre: 'node:sqlite', abrir: (ruta) => new mod.DatabaseSync(ruta) };
      return _driver;
    }
  } catch {}
  try {
    const D = require('better-sqlite3');
    if (typeof D === 'function') {
      _driver = { nombre: 'better-sqlite3', abrir: (ruta) => new D(ruta) };
      return _driver;
    }
  } catch {}
  throw new Error('No encontré un motor SQLite: probé node:sqlite y better-sqlite3');
}

export function motorSqliteDisponible() {
  try {
    return cargarDriverSqlite().nombre;
  } catch {
    return null;
  }
}
