import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

const RUTA = path.join(process.cwd(), 'database', 'grupos-programados.json');
const MAX_REGISTROS = 600;
const RETENCION_MS = 30 * 24 * 60 * 60 * 1000;

let cache = null;

function cargar() {
  if (cache) return cache;
  try {
    const data = JSON.parse(fs.readFileSync(RUTA, 'utf-8'));
    cache = data && Array.isArray(data.items) ? data : { items: [] };
  } catch {
    cache = { items: [] };
  }
  return cache;
}

function podar(items) {
  const ahora = Date.now();
  const vivos = items.filter((item) => {
    if (!item || !item.id) return false;
    if (item.estado === 'pendiente' || item.estado === 'enviando') return true;
    return ahora - Number(item.creadoEn || 0) < RETENCION_MS;
  });
  vivos.sort((a, b) => Number(a.creadoEn || 0) - Number(b.creadoEn || 0));
  return vivos.slice(-MAX_REGISTROS);
}

function guardar(items) {
  const podados = podar(items);
  const carpeta = path.dirname(RUTA);
  if (!fs.existsSync(carpeta)) fs.mkdirSync(carpeta, { recursive: true });
  const tmp = `${RUTA}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify({ items: podados }, null, 2));
  fs.renameSync(tmp, RUTA);
  cache = { items: podados };
  return podados;
}

export function listarProgramados() {
  return cargar().items.map((item) => ({ ...item }));
}

export function listarProgramadosDe(jid) {
  return listarProgramados().filter((item) => item.jid === jid);
}

export function obtenerProgramado(id) {
  const item = cargar().items.find((x) => x.id === id);
  return item ? { ...item } : null;
}

export function crearProgramado(datos) {
  const ahora = Date.now();
  const item = {
    id: datos.id || ('gp' + ahora.toString(36) + crypto.randomBytes(3).toString('hex')),
    jid: datos.jid,
    tipo: datos.tipo,
    texto: datos.texto || '',
    media: datos.media || null,
    enviarEn: Number(datos.enviarEn),
    estado: 'pendiente',
    creadoEn: ahora,
    enviadoEn: null,
    ultimoIntentoEn: null,
    intentos: 0,
    error: '',
    mediaEliminada: !datos.media
  };
  const items = cargar().items;
  items.push(item);
  guardar(items);
  return { ...item };
}

export function actualizarProgramado(id, cambios) {
  const items = cargar().items;
  const idx = items.findIndex((x) => x.id === id);
  if (idx === -1) return null;
  items[idx] = { ...items[idx], ...cambios, id };
  guardar(items);
  return { ...items[idx] };
}

export function borrarProgramado(id) {
  const items = cargar().items;
  const idx = items.findIndex((x) => x.id === id);
  if (idx === -1) return false;
  items.splice(idx, 1);
  guardar(items);
  return true;
}

export function hayDuplicadoProgramado(jid, tipo, texto, enviarEn, ventanaMs = 60000) {
  return listarProgramados().some((item) => {
    if (item.estado !== 'pendiente') return false;
    if (item.jid !== jid || item.tipo !== tipo) return false;
    if (Math.abs(Number(item.enviarEn || 0) - Number(enviarEn || 0)) > ventanaMs) return false;
    return String(item.texto || '') === String(texto || '');
  });
}
