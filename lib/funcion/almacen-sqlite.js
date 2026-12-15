import fs from 'fs';
import path from 'path';
import { cargarDriverSqlite } from './sqlite.js';

const TABLA_VALIDA = /^[a-z_][a-z0-9_]*$/i;

export class AlmacenSqlite {
  constructor(opciones = {}) {
    const tabla = opciones.tabla || 'datos';
    if (!TABLA_VALIDA.test(tabla)) throw new Error(`Nombre de tabla inválido: ${tabla}`);
    this.tabla = tabla;
    this.motor = (opciones.driver || cargarDriverSqlite()).nombre;
    this.ruta = path.resolve(opciones.ruta || './database/almacen.db');
    const carpeta = path.dirname(this.ruta);
    if (!fs.existsSync(carpeta)) fs.mkdirSync(carpeta, { recursive: true });
    this.db = (opciones.driver || cargarDriverSqlite()).abrir(this.ruta);
    try {
      this.db.exec('PRAGMA journal_mode = WAL');
      this.db.exec('PRAGMA synchronous = NORMAL');
      this.db.exec('PRAGMA busy_timeout = 5000');
    } catch {}
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS ${tabla} (
        id TEXT PRIMARY KEY,
        datos TEXT NOT NULL,
        actualizado INTEGER NOT NULL
      )
    `);
    this._stUpsert = this.db.prepare(`
      INSERT INTO ${tabla} (id, datos, actualizado)
      VALUES (?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        datos = excluded.datos,
        actualizado = excluded.actualizado
    `);
    this._stBorrar = this.db.prepare(`DELETE FROM ${tabla} WHERE id = ?`);
    this._stTodo = this.db.prepare(`SELECT id, datos FROM ${tabla}`);
    this._stUno = this.db.prepare(`SELECT datos FROM ${tabla} WHERE id = ?`);
    this._stIds = this.db.prepare(`SELECT id FROM ${tabla}`);
    this._stContar = this.db.prepare(`SELECT COUNT(*) AS total FROM ${tabla}`);
  }

  cargarTodos() {
    const salida = {};
    const filas = this._stTodo.all();
    for (const fila of filas) {
      try {
        salida[fila.id] = JSON.parse(fila.datos);
      } catch (e) {
        console.error(`[almacen] No pude leer el registro ${fila.id} de ${this.tabla}: ${e.message}`);
      }
    }
    return salida;
  }

  cantidad() {
    const fila = this._stContar.get();
    return Number(fila?.total) || 0;
  }

  cargarUno(id) {
    const fila = this._stUno.get(String(id));
    if (!fila) return null;
    try {
      return JSON.parse(fila.datos);
    } catch (e) {
      console.error(`[almacen] No pude leer el registro ${id} de ${this.tabla}: ${e.message}`);
      return null;
    }
  }

  listarIds() {
    return this._stIds.all().map(fila => fila.id);
  }

  guardarVarios(registros) {
    const pares = registros instanceof Map ? [...registros.entries()] : Object.entries(registros || {});
    if (!pares.length) return 0;
    let guardados = 0;
    const ahora = Date.now();
    try {
      this.db.exec('BEGIN');
      for (const [id, datos] of pares) {
        if (datos === undefined) continue;
        this._stUpsert.run(String(id), JSON.stringify(datos), ahora);
        guardados++;
      }
      this.db.exec('COMMIT');
    } catch (e) {
      try { this.db.exec('ROLLBACK'); } catch {}
      throw e;
    }
    return guardados;
  }

  borrarVarios(ids) {
    const lista = [...new Set(ids || [])].filter(Boolean);
    if (!lista.length) return 0;
    let borrados = 0;
    try {
      this.db.exec('BEGIN');
      for (const id of lista) {
        this._stBorrar.run(String(id));
        borrados++;
      }
      this.db.exec('COMMIT');
    } catch (e) {
      try { this.db.exec('ROLLBACK'); } catch {}
      throw e;
    }
    return borrados;
  }

  cerrar() {
    try { this.db.close(); } catch {}
  }
}
