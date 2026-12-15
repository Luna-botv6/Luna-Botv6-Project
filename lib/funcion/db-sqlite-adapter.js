import fs from 'fs';
import path from 'path';
import { AlmacenSqlite } from './almacen-sqlite.js';

const COLECCIONES = new Set(['chats', 'settings', 'stats', 'msgs', 'sticker', 'backups', 'mutes']);

function esObjeto(valor) {
  return !!valor && typeof valor === 'object' && !Array.isArray(valor);
}

function aplanar(datos) {
  const filas = new Map();
  for (const [clave, valor] of Object.entries(datos || {})) {
    if (clave === 'users') continue;
    if (COLECCIONES.has(clave) && esObjeto(valor)) {
      for (const [sub, item] of Object.entries(valor)) {
        filas.set(`c:${clave}:${sub}`, item);
      }
    } else {
      filas.set(`root:${clave}`, valor);
    }
  }
  return filas;
}

function reconstruir(filas) {
  const datos = {};
  for (const [id, valor] of Object.entries(filas || {})) {
    if (id.startsWith('root:')) {
      datos[id.slice(5)] = valor;
      continue;
    }
    if (id.startsWith('c:')) {
      const resto = id.slice(2);
      const corte = resto.indexOf(':');
      if (corte < 0) continue;
      const coleccion = resto.slice(0, corte);
      const sub = resto.slice(corte + 1);
      if (!datos[coleccion]) datos[coleccion] = {};
      datos[coleccion][sub] = valor;
    }
  }
  return datos;
}

export class SqliteLowAdapter {
  constructor(opciones = {}) {
    this.ruta = path.resolve(opciones.ruta || './database/estado-bot.db');
    this.respaldo = path.resolve(opciones.respaldo || './database.json');
    this.almacen = null;
    this.usandoSqlite = false;
    this.ultimo = new Map();
    try {
      this.almacen = new AlmacenSqlite({ ruta: this.ruta, tabla: 'estado_bot' });
      this.usandoSqlite = true;
    } catch (e) {
      console.error(`[db] No pude abrir la base del bot, sigo con database.json: ${e.message}`);
    }
  }

  async read() {
    if (this.usandoSqlite && this.almacen) {
      const filas = this.almacen.cargarTodos();
      if (Object.keys(filas).length) {
        this.ultimo = new Map(Object.entries(filas).map(([id, valor]) => [id, JSON.stringify(valor)]));
        return reconstruir(filas);
      }
      if (fs.existsSync(this.respaldo)) {
        try {
          const legado = JSON.parse(fs.readFileSync(this.respaldo, 'utf8'));
          const planas = aplanar(legado);
          this.almacen.guardarVarios(Object.fromEntries(planas));
          this.ultimo = new Map([...planas].map(([id, valor]) => [id, JSON.stringify(valor)]));
          console.log(`[db] Pasé database.json a la base del bot (${planas.size} registros)`);
          return legado;
        } catch (e) {
          console.error(`[db] No pude migrar database.json: ${e.message}`);
        }
      }
      this.ultimo = new Map();
      return {};
    }
    try {
      const texto = await fs.promises.readFile(this.respaldo, 'utf8');
      return JSON.parse(texto);
    } catch {
      return {};
    }
  }

  async write(datos) {
    if (this.usandoSqlite && this.almacen) {
      const filas = aplanar(datos);
      const guardar = {};
      const nuevos = new Map();
      for (const [id, valor] of filas) {
        const serializado = JSON.stringify(valor);
        nuevos.set(id, serializado);
        if (this.ultimo.get(id) !== serializado) guardar[id] = valor;
      }
      const borrar = [...this.ultimo.keys()].filter(id => !filas.has(id));
      if (Object.keys(guardar).length) this.almacen.guardarVarios(guardar);
      if (borrar.length) this.almacen.borrarVarios(borrar);
      this.ultimo = nuevos;
      return;
    }
    await fs.promises.writeFile(this.respaldo, JSON.stringify(datos, null, 2));
  }

  cerrar() {
    try { this.almacen?.cerrar(); } catch {}
  }
}
