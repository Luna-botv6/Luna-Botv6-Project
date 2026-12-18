import fs from 'fs';
import { listarProgramados, actualizarProgramado } from './grupos-programados-store.js';
import { borrarMedia, limpiarSubidasViejas, mediaHuerfana } from './grupos-programados-media.js';

export const TICK_MS = 5000;
export const VENCIDO_MS = 24 * 60 * 60 * 1000;
const MAX_POR_CICLO = 5;
const MAX_INTENTO_COLGADO_MS = 5 * 60 * 1000;

let timer = null;
let limpiezaTimer = null;
let trabajando = false;

function esperar(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function borrarArchivo(item) {
  if (!item?.media) return;
  borrarMedia(item.media);
}

function recuperarColgados() {
  const ahora = Date.now();
  for (const item of listarProgramados()) {
    if (item.estado !== 'enviando') continue;
    const referencia = Number(item.ultimoIntentoEn || item.creadoEn || 0);
    if (ahora - referencia < MAX_INTENTO_COLGADO_MS) continue;
    borrarArchivo(item);
    actualizarProgramado(item.id, {
      estado: 'error',
      error: 'Se cortó la ejecución a mitad de camino. No lo reintento solo para no hacerlo dos veces.',
      mediaEliminada: true
    });
  }
}

function limpiarHuerfanos() {
  const enUso = listarProgramados()
    .filter((item) => item.media?.archivo && !item.mediaEliminada)
    .map((item) => item.media.archivo);
  try {
    mediaHuerfana(enUso);
  } catch {}
  try {
    limpiarSubidasViejas();
  } catch {}
}

async function enviarMensaje(conn, item) {
  const texto = String(item.texto || '').trim();
  const media = item.media;
  if (!media) {
    if (!texto) throw new Error('El mensaje programado quedó sin contenido.');
    await conn.sendMessage(item.jid, { text: texto });
    return;
  }
  if (!media.archivo || !fs.existsSync(media.archivo)) {
    throw new Error('Ya no encuentro el archivo del mensaje programado.');
  }
  const buffer = fs.readFileSync(media.archivo);
  if (media.tipo === 'audio') {
    await conn.sendMessage(item.jid, { audio: buffer, mimetype: media.mimetype, ptt: false });
    if (texto) {
      await esperar(1200);
      await conn.sendMessage(item.jid, { text: texto });
    }
    return;
  }
  const payload = media.tipo === 'video'
    ? { video: buffer, mimetype: media.mimetype }
    : { image: buffer, mimetype: media.mimetype };
  if (texto) payload.caption = texto;
  await conn.sendMessage(item.jid, payload);
}

export async function ejecutarProgramado(conn, item) {
  actualizarProgramado(item.id, {
    estado: 'enviando',
    ultimoIntentoEn: Date.now(),
    intentos: Number(item.intentos || 0) + 1,
    error: ''
  });
  try {
    if (item.tipo === 'cerrar' || item.tipo === 'abrir') {
      if (typeof conn.groupSettingUpdate !== 'function') throw new Error('El bot no está conectado.');
      await conn.groupSettingUpdate(item.jid, item.tipo === 'cerrar' ? 'announcement' : 'not_announcement');
      if (String(item.texto || '').trim() || item.media) await enviarMensaje(conn, item);
    } else if (item.tipo === 'mensaje') {
      await enviarMensaje(conn, item);
    } else {
      throw new Error('Tipo de programación desconocido.');
    }
    borrarArchivo(item);
    actualizarProgramado(item.id, { estado: 'enviado', enviadoEn: Date.now(), error: '', mediaEliminada: true });
    return { ok: true };
  } catch (e) {
    borrarArchivo(item);
    const mensaje = e?.message || 'No se pudo ejecutar lo programado.';
    actualizarProgramado(item.id, { estado: 'error', error: mensaje, mediaEliminada: true });
    console.log(`[programados-grupo] Me falló una ejecución (${item.tipo}): ${mensaje}`);
    return { ok: false };
  }
}

export async function drenarGruposProgramados(conn, opciones = {}) {
  const ahora = Number(opciones.ahora) || Date.now();
  if (!conn || !conn.user?.jid) return { ejecutados: 0, motivo: 'sin_conexion' };
  if (trabajando) return { ejecutados: 0, motivo: 'ocupado' };
  trabajando = true;
  try {
    const pendientes = listarProgramados()
      .filter((item) => item.estado === 'pendiente' && Number(item.enviarEn || 0) <= ahora)
      .sort((a, b) => Number(a.enviarEn || 0) - Number(b.enviarEn || 0));
    let ejecutados = 0;
    for (const candidato of pendientes.slice(0, MAX_POR_CICLO)) {
      const item = listarProgramados().find((x) => x.id === candidato.id);
      if (!item || item.estado !== 'pendiente') continue;
      if (ahora - Number(item.enviarEn || 0) > VENCIDO_MS) {
        borrarArchivo(item);
        actualizarProgramado(item.id, { estado: 'vencido', error: 'Venció sin poder ejecutarse.', mediaEliminada: true });
        continue;
      }
      if (!String(item.jid || '').endsWith('@g.us')) {
        borrarArchivo(item);
        actualizarProgramado(item.id, { estado: 'error', error: 'El destino ya no es un grupo.', mediaEliminada: true });
        continue;
      }
      const resultado = await ejecutarProgramado(conn, item);
      if (resultado.ok) ejecutados++;
      if (typeof opciones.esperar === 'function') await opciones.esperar(1200);
    }
    return { ejecutados };
  } finally {
    trabajando = false;
  }
}

export function iniciarSchedulerGruposProgramados(obtenerConn) {
  if (timer) return;
  const obtener = typeof obtenerConn === 'function' ? obtenerConn : () => global.conn;
  const ciclo = () => {
    drenarGruposProgramados(obtener()).catch((e) => console.error('[programados-grupo] error en el ciclo:', e.message));
  };
  try {
    recuperarColgados();
    limpiarHuerfanos();
  } catch {}
  timer = setInterval(ciclo, TICK_MS);
  timer.unref?.();
  setTimeout(ciclo, 9000).unref?.();
  limpiezaTimer = setInterval(limpiarHuerfanos, 30 * 60 * 1000);
  limpiezaTimer.unref?.();
}

export function detenerSchedulerGruposProgramados() {
  if (timer) clearInterval(timer);
  if (limpiezaTimer) clearInterval(limpiezaTimer);
  timer = null;
  limpiezaTimer = null;
}

export { esperar };
