import fs from 'fs';
import path from 'path';
import { contadorVacio, hitoCruzado } from './activos.js';
import { AlmacenSqlite } from './almacen-sqlite.js';
import { telefono } from '../identidad.js';

const CARPETA = './database/activos';
const ARCHIVO_VIEJO = './database/activos.json';
const ARCHIVO_SQLITE = './database/activos.db';
const MAX_GRUPOS = 150;
const MAX_USUARIOS = 200;
const DIAS_QUE_GUARDO = 90;
const GUARDAR_CADA = 8000;
const GUARDAR_POR_TANDA = 40;
const PLUGINS_DESCARGA = new Set([
  'downloader-play.js',
  'downloader-playlist.js',
  'downloader-tiktok.js',
  'downloader-instagram.js',
  'descargas-faceboock.js',
  'downloader-shorts.js',
  'downloader-spotify.js',
  'downloader-soundcloud.js',
  'downloader-pinterest.js',
  'downloader-threads.js',
  'downloader-mediafire.js',
  'downloader-ringtone.js',
  'downloader-tiktok_img.js',
  'downloader-pptiktok.js'
]);

const grupos = new Map();
const leidos = new Set();
const sucios = new Set();
let _almacen = null;
let _intentoSqlite = false;

function almacen() {
  if (_intentoSqlite) return _almacen;
  _intentoSqlite = true;
  try {
    _almacen = new AlmacenSqlite({ ruta: ARCHIVO_SQLITE, tabla: 'activos_grupos' });
    if (_almacen.cantidad() === 0) {
      const lote = {};
      if (fs.existsSync(ARCHIVO_VIEJO)) {
        try {
          const crudo = JSON.parse(fs.readFileSync(ARCHIVO_VIEJO, 'utf8'));
          for (const [chat, datos] of Object.entries(crudo || {})) {
            if (!chat) continue;
            const grupo = armar(datos);
            if (grupo) lote[chat] = { desde: grupo.desde, usuarios: Object.fromEntries(grupo.usuarios) };
          }
          if (Object.keys(lote).length) fs.renameSync(ARCHIVO_VIEJO, `${ARCHIVO_VIEJO}.migrado`);
        } catch (e) {
          console.error(`[ACTIVOS] No pude migrar el contador viejo: ${e.message}`);
        }
      }
      if (fs.existsSync(CARPETA)) {
        let archivos = [];
        try { archivos = fs.readdirSync(CARPETA) } catch { archivos = [] }
        for (const archivo of archivos) {
          if (!archivo.endsWith('.json')) continue;
          try {
            const crudo = JSON.parse(fs.readFileSync(path.join(CARPETA, archivo), 'utf8'));
            const grupo = armar(crudo);
            if (!grupo) continue;
            const digitos = archivo.replace('.json', '').replace(/\D/g, '');
            if (!digitos) continue;
            const chat = `${digitos}@g.us`;
            if (!lote[chat]) lote[chat] = { desde: grupo.desde, usuarios: Object.fromEntries(grupo.usuarios) };
          } catch {}
        }
      }
      if (Object.keys(lote).length) {
        _almacen.guardarVarios(lote);
        console.log(`[ACTIVOS] Pasé ${Object.keys(lote).length} contadores de grupos a la base`);
      }
    }
  } catch (e) {
    console.error(`[ACTIVOS] No pude abrir la base de activos, sigo con archivos: ${e.message}`);
    _almacen = null;
  }
  return _almacen;
}

function archivoDe(chat) {
  const digitos = String(chat || '').replace(/\D/g, '') || 'grupo';
  return path.join(CARPETA, `${digitos}.json`);
}

function asegurarCarpeta() {
  if (!fs.existsSync(CARPETA)) fs.mkdirSync(CARPETA, { recursive: true });
}

function ultimaActividad(grupo) {
  let ultima = grupo.desde || 0;
  for (const datos of grupo.usuarios.values()) {
    if ((datos.ultimo || 0) > ultima) ultima = datos.ultimo;
  }
  return ultima;
}

function recortarUsuarios(usuarios) {
  if (usuarios.size <= MAX_USUARIOS) return;
  const orden = [...usuarios.entries()].sort((a, b) => (b[1].ultimo || 0) - (a[1].ultimo || 0));
  for (const [jid] of orden.slice(MAX_USUARIOS)) usuarios.delete(jid);
}

function guardarGrupo(chat) {
  const grupo = grupos.get(chat);
  sucios.delete(chat);
  if (!grupo) return;
  try {
    const alm = almacen();
    if (alm) {
      alm.guardarVarios({ [chat]: { desde: grupo.desde, usuarios: Object.fromEntries(grupo.usuarios) } });
      return;
    }
    asegurarCarpeta();
    const ruta = archivoDe(chat);
    const temporal = `${ruta}.tmp`;
    const salida = { desde: grupo.desde, usuarios: Object.fromEntries(grupo.usuarios) };
    fs.writeFileSync(temporal, JSON.stringify(salida), 'utf8');
    fs.renameSync(temporal, ruta);
  } catch (e) {
    sucios.add(chat);
    console.error(`[ACTIVOS] No pude guardar el contador de un grupo: ${e.message}`);
  }
}

export function guardarPendientes(todos = false) {
  let escritos = 0;
  for (const chat of [...sucios]) {
    if (!todos && escritos >= GUARDAR_POR_TANDA) break;
    guardarGrupo(chat);
    escritos++;
  }
}

function desalojar(chat) {
  if (sucios.has(chat)) guardarGrupo(chat);
  grupos.delete(chat);
  leidos.delete(chat);
}

function recortarGrupos() {
  if (grupos.size <= MAX_GRUPOS) return;
  const orden = [...grupos.entries()].sort((a, b) => ultimaActividad(b[1]) - ultimaActividad(a[1]));
  for (const [chat] of orden.slice(MAX_GRUPOS)) desalojar(chat);
}

function armar(crudo) {
  const corte = Date.now() - DIAS_QUE_GUARDO * 24 * 60 * 60 * 1000;
  const usuarios = new Map();
  for (const [jid, contador] of Object.entries(crudo?.usuarios || {})) {
    if (!contador || typeof contador !== 'object') continue;
    if ((Number(contador.ultimo) || 0) < corte) continue;
    usuarios.set(jid, {
      total: Number(contador.total) || 0,
      texto: Number(contador.texto) || 0,
      sticker: Number(contador.sticker) || 0,
      imagen: Number(contador.imagen) || 0,
      video: Number(contador.video) || 0,
      audio: Number(contador.audio) || 0,
      ultimo: Number(contador.ultimo) || 0,
      primero: Number(contador.primero) || Number(contador.ultimo) || 0,
      amabilidad: Number(contador.amabilidad) || 0,
      toxicidad: Number(contador.toxicidad) || 0,
      comandos: Number(contador.comandos) || 0,
      descargas: Number(contador.descargas) || 0,
      hito: Number(contador.hito) || 0
    });
  }
  if (!usuarios.size) return null;
  return { desde: Number(crudo?.desde) || Date.now(), usuarios };
}

export function abrirGrupo(chat) {
  if (!chat) return null;
  if (grupos.has(chat)) return grupos.get(chat);
  if (leidos.has(chat)) return null;
  if (leidos.size > 3000) leidos.clear();
  leidos.add(chat);
  try {
    const alm = almacen();
    if (alm) {
      const grupo = armar(alm.cargarUno(chat));
      if (!grupo) return null;
      grupos.set(chat, grupo);
      recortarGrupos();
      return grupos.get(chat) || null;
    }
    const ruta = archivoDe(chat);
    if (!fs.existsSync(ruta)) return null;
    const grupo = armar(JSON.parse(fs.readFileSync(ruta, 'utf8')));
    if (!grupo) return null;
    grupos.set(chat, grupo);
    recortarGrupos();
    return grupos.get(chat) || null;
  } catch (e) {
    console.error(`[ACTIVOS] No pude leer el contador de un grupo: ${e.message}`);
    return null;
  }
}

function obtenerGrupo(chat, ahora) {
  let grupo = abrirGrupo(chat);
  if (!grupo) {
    grupo = { desde: ahora, usuarios: new Map() };
    grupos.set(chat, grupo);
    leidos.add(chat);
    recortarGrupos();
  }
  return grupo;
}

function obtenerUsuario(grupo, clave, ahora) {
  let datos = grupo.usuarios.get(clave);
  if (!datos) {
    datos = contadorVacio(ahora);
    grupo.usuarios.set(clave, datos);
    recortarUsuarios(grupo.usuarios);
  }
  return datos;
}

export function registrarMensaje(chat, clave, tipo, marcas = null) {
  const ahora = Date.now();
  const grupo = obtenerGrupo(chat, ahora);
  const datos = obtenerUsuario(grupo, clave, ahora);
  const anterior = datos.total;
  datos[tipo] += 1;
  datos.total += 1;
  datos.ultimo = ahora;
  if (!datos.primero) datos.primero = ahora;
  if (marcas?.amabilidad) datos.amabilidad = (datos.amabilidad || 0) + 1;
  if (marcas?.toxicidad) datos.toxicidad = (datos.toxicidad || 0) + 1;
  const hito = hitoCruzado(anterior, datos.total);
  if (hito) datos.hito = hito;
  sucios.add(chat);
  return { datos, hito };
}

export function registrarUsoComando(chat, sender, nombrePlugin, conn) {
  try {
    if (!chat || !sender || !String(chat).endsWith('@g.us')) return;
    const nombre = String(nombrePlugin || '');
    if (!nombre) return;
    const tel = telefono(sender, conn || global.conn);
    const clave = tel ? `${tel}@s.whatsapp.net` : String(sender);
    const ahora = Date.now();
    const grupo = obtenerGrupo(chat, ahora);
    const datos = obtenerUsuario(grupo, clave, ahora);
    datos.comandos = (datos.comandos || 0) + 1;
    if (!datos.primero) datos.primero = ahora;
    if (PLUGINS_DESCARGA.has(nombre.replace(/^custom-/, ''))) {
      datos.descargas = (datos.descargas || 0) + 1;
    }
    sucios.add(chat);
  } catch (e) {
    console.error(`[ACTIVOS] No pude anotar el comando de un usuario: ${e.message}`);
  }
}

export function reiniciarGrupo(chat) {
  const ahora = Date.now();
  grupos.set(chat, { desde: ahora, usuarios: new Map() });
  leidos.add(chat);
  sucios.add(chat);
  guardarGrupo(chat);
  return ahora;
}

almacen();

setInterval(() => guardarPendientes(), GUARDAR_CADA).unref?.();

process.once('exit', () => {
  try {
    guardarPendientes(true);
    _almacen?.cerrar();
  } catch {}
});
