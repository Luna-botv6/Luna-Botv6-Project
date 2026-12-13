import fs from 'fs';
import path from 'path';
import { contadorVacio } from './activos.js';

const CARPETA = './database/activos';
const ARCHIVO_VIEJO = './database/activos.json';
const MAX_GRUPOS = 150;
const MAX_USUARIOS = 200;
const DIAS_QUE_GUARDO = 90;
const GUARDAR_CADA = 8000;
const GUARDAR_POR_TANDA = 40;

const grupos = new Map();
const leidos = new Set();
const sucios = new Set();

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
      ultimo: Number(contador.ultimo) || 0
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

export function registrarMensaje(chat, clave, tipo) {
  const ahora = Date.now();
  let grupo = abrirGrupo(chat);
  if (!grupo) {
    grupo = { desde: ahora, usuarios: new Map() };
    grupos.set(chat, grupo);
    leidos.add(chat);
    recortarGrupos();
  }
  let datos = grupo.usuarios.get(clave);
  if (!datos) {
    datos = contadorVacio(ahora);
    grupo.usuarios.set(clave, datos);
    recortarUsuarios(grupo.usuarios);
  }
  datos[tipo] += 1;
  datos.total += 1;
  datos.ultimo = ahora;
  sucios.add(chat);
  return datos;
}

export function reiniciarGrupo(chat) {
  const ahora = Date.now();
  grupos.set(chat, { desde: ahora, usuarios: new Map() });
  leidos.add(chat);
  sucios.add(chat);
  guardarGrupo(chat);
  return ahora;
}

function migrarViejo() {
  try {
    if (!fs.existsSync(ARCHIVO_VIEJO)) return;
    const crudo = JSON.parse(fs.readFileSync(ARCHIVO_VIEJO, 'utf8'));
    let migrados = 0;
    for (const [chat, datos] of Object.entries(crudo || {})) {
      if (!chat) continue;
      if (fs.existsSync(archivoDe(chat))) continue;
      const grupo = armar(datos);
      if (!grupo) continue;
      grupos.set(chat, grupo);
      leidos.add(chat);
      sucios.add(chat);
      guardarGrupo(chat);
      migrados++;
    }
    fs.renameSync(ARCHIVO_VIEJO, `${ARCHIVO_VIEJO}.migrado`);
    if (migrados) console.log(`[ACTIVOS] Pasé el contador viejo a ${migrados} archivo(s) por grupo`);
  } catch (e) {
    console.error(`[ACTIVOS] No pude migrar el contador viejo: ${e.message}`);
  }
}

migrarViejo();

setInterval(() => guardarPendientes(), GUARDAR_CADA).unref?.();

process.once('exit', () => {
  try {
    guardarPendientes(true);
  } catch {}
});
