import fs from 'fs';
import path from 'path';
import { cargarDriverSqlite, motorSqliteDisponible as motorDisponible } from './sqlite.js';

const RUTA_POR_DEFECTO = './database/identidades.db';
const VOLCAR_CADA_MS = 5000;

export function motorSqliteDisponible() {
  return motorDisponible();
}

export function digitos(valor) {
  return String(valor || '').replace(/[^0-9]/g, '');
}

export function normalizarLid(lid) {
  const d = digitos(lid);
  return d ? `${d}@lid` : null;
}

export function normalizarJid(jid) {
  const crudo = String(jid || '');
  if (!crudo) return null;
  const d = digitos(crudo.replace(/:[0-9]+@/, '@'));
  if (!d) return null;
  if (crudo.includes('@lid')) return `${d}@lid`;
  return `${d}@s.whatsapp.net`;
}

export function telefonoDeJid(jid) {
  const norm = normalizarJid(jid);
  if (!norm || !norm.endsWith('@s.whatsapp.net')) return null;
  return norm.split('@')[0];
}

function crearTabla(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS identities (
      lid TEXT PRIMARY KEY,
      jid TEXT NOT NULL,
      phone TEXT,
      actualizado INTEGER NOT NULL,
      fuente TEXT
    )
  `);
  db.exec('CREATE INDEX IF NOT EXISTS idx_identities_jid ON identities(jid)');
  db.exec('CREATE INDEX IF NOT EXISTS idx_identities_phone ON identities(phone)');
}

export class RepositorioIdentidades {
  constructor(opciones = {}) {
    const ruta = opciones.ruta || RUTA_POR_DEFECTO;
    const driver = opciones.driver || cargarDriverSqlite();
    this.motor = driver.nombre;
    this.ruta = path.resolve(ruta);
    this.intervalo = opciones.intervalo ?? VOLCAR_CADA_MS;
    this.cache = new Map();
    this.porJid = new Map();
    this.pendientes = new Map();
    this.cambios = 0;

    const carpeta = path.dirname(this.ruta);
    if (!fs.existsSync(carpeta)) fs.mkdirSync(carpeta, { recursive: true });
    this.db = driver.abrir(this.ruta);
    try {
      this.db.exec('PRAGMA journal_mode = WAL');
      this.db.exec('PRAGMA synchronous = NORMAL');
    } catch {}
    crearTabla(this.db);
    this._stInsertar = this.db.prepare(`
      INSERT INTO identities (lid, jid, phone, actualizado, fuente)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(lid) DO UPDATE SET
        jid = excluded.jid,
        phone = excluded.phone,
        actualizado = excluded.actualizado,
        fuente = excluded.fuente
    `);
    this.cargar();
    if (this.intervalo > 0) {
      this._timer = setInterval(() => this.volcar(), this.intervalo);
      this._timer.unref?.();
    }
  }

  cargar() {
    const filas = this.db.prepare('SELECT lid, jid, phone, actualizado, fuente FROM identities').all();
    for (const fila of filas) {
      this.cache.set(fila.lid, { jid: fila.jid, phone: fila.phone, actualizado: fila.actualizado, fuente: fila.fuente });
      if (fila.jid) this.porJid.set(fila.jid, fila.lid);
    }
    return filas.length;
  }

  registrar(lid, jid, fuente = 'bot') {
    const lidNorm = normalizarLid(lid);
    const jidNorm = normalizarJid(jid);
    if (!lidNorm || !jidNorm || lidNorm === jidNorm) return false;
    const phone = telefonoDeJid(jidNorm);
    const anterior = this.cache.get(lidNorm);
    if (anterior && anterior.jid === jidNorm && anterior.phone === phone) return false;
    const ahora = Date.now();
    const registro = { jid: jidNorm, phone, actualizado: ahora, fuente };
    this.cache.set(lidNorm, registro);
    this.porJid.set(jidNorm, lidNorm);
    if (anterior?.jid && anterior.jid !== jidNorm) {
      const otro = this.porJid.get(anterior.jid);
      if (otro === lidNorm) this.porJid.delete(anterior.jid);
    }
    this.pendientes.set(lidNorm, registro);
    this.cambios++;
    return true;
  }

  resolverJid(lid) {
    const lidNorm = normalizarLid(lid);
    if (!lidNorm) return null;
    return this.cache.get(lidNorm)?.jid || null;
  }

  resolverTelefono(lid) {
    const lidNorm = normalizarLid(lid);
    if (!lidNorm) return null;
    return this.cache.get(lidNorm)?.phone || null;
  }

  resolverLid(jid) {
    const jidNorm = normalizarJid(jid);
    if (!jidNorm) return null;
    return this.porJid.get(jidNorm) || null;
  }

  cantidad() {
    return this.cache.size;
  }

  pendientesDeGuardar() {
    return this.pendientes.size;
  }

  volcar() {
    if (!this.pendientes.size) return 0;
    const lote = [...this.pendientes.entries()];
    this.pendientes.clear();
    let guardados = 0;
    try {
      this.db.exec('BEGIN');
      for (const [lid, r] of lote) {
        this._stInsertar.run(lid, r.jid, r.phone, r.actualizado, r.fuente);
        guardados++;
      }
      this.db.exec('COMMIT');
    } catch (e) {
      try { this.db.exec('ROLLBACK'); } catch {}
      for (const [lid, r] of lote) this.pendientes.set(lid, r);
      throw e;
    }
    return guardados;
  }

  listar() {
    return [...this.cache.entries()].map(([lid, r]) => ({ lid, ...r }));
  }

  cerrar() {
    if (this._timer) clearInterval(this._timer);
    this._timer = null;
    this.volcar();
    try { this.db.close(); } catch {}
  }
}

export function importarLidMap(repo, ruta = './database/lid_map.json') {
  if (!fs.existsSync(ruta)) return { importados: 0, invalidos: 0 };
  let datos = {};
  try {
    datos = JSON.parse(fs.readFileSync(ruta, 'utf8'));
  } catch {
    return { importados: 0, invalidos: 0 };
  }
  let importados = 0;
  let invalidos = 0;
  for (const [lid, telefono] of Object.entries(datos || {})) {
    const jid = `${digitos(telefono)}@s.whatsapp.net`;
    if (repo.registrar(`${digitos(lid)}@lid`, jid, 'lid_map')) importados++;
    else if (!digitos(lid) || !digitos(telefono)) invalidos++;
  }
  repo.volcar();
  return { importados, invalidos };
}
