import { downloadContentFromMessage } from '@whiskeysockets/baileys';
import { canalStore } from './canal-relay-store.js';
import { smsg } from '../../src/libraries/simple.js';

const colaEnvio = [];
let procesandoCola = false;
const DELAY_MIN_MS = 2500;
const DELAY_MAX_MS = 5000;
const MAX_COLA = 300;
const VISTOS_MAX = 800;
const VISTOS_TTL_MS = 10 * 60 * 1000;
const vistos = new Map();

function jitterDelay() {
  return DELAY_MIN_MS + Math.floor(Math.random() * (DELAY_MAX_MS - DELAY_MIN_MS));
}

function yaProcesado(id) {
  if (!id) return false;
  const ahora = Date.now();
  const previo = vistos.get(id);
  if (previo && ahora - previo < VISTOS_TTL_MS) return true;
  vistos.set(id, ahora);
  if (vistos.size > VISTOS_MAX) {
    for (const [clave, ts] of vistos) {
      if (ahora - ts > VISTOS_TTL_MS || vistos.size > VISTOS_MAX) vistos.delete(clave);
    }
  }
  return false;
}

async function procesarCola() {
  if (procesandoCola) return;
  procesandoCola = true;
  while (colaEnvio.length > 0) {
    const tarea = colaEnvio.shift();
    await tarea().catch(() => {});
    await new Promise((res) => setTimeout(res, jitterDelay()));
  }
  procesandoCola = false;
}

function encolar(tarea) {
  if (colaEnvio.length >= MAX_COLA) return;
  colaEnvio.push(tarea);
  procesarCola();
}

function tipoDeMensaje(message) {
  if (!message) return null;
  if (message.conversation || message.extendedTextMessage) return 'texto';
  if (message.imageMessage) return 'imagen';
  if (message.videoMessage) return 'video';
  if (message.stickerMessage) return 'sticker';
  if (message.audioMessage) return 'audio';
  if (message.pollCreationMessage || message.pollCreationMessageV3) return 'encuesta';
  return null;
}

const CAMPO_POR_TIPO = {
  imagen: 'imageMessage',
  video: 'videoMessage',
  sticker: 'stickerMessage',
  audio: 'audioMessage'
};

async function descargarDesdeCanal(message, tipo) {
  const campo = CAMPO_POR_TIPO[tipo];
  const contenido = message.message?.[campo];
  if (!contenido) throw new Error('El mensaje del canal no trae el archivo');
  const stream = await downloadContentFromMessage(contenido, tipo);
  const partes = [];
  for await (const parte of stream) partes.push(parte);
  return {
    buffer: Buffer.concat(partes),
    caption: contenido.caption || undefined,
    mimetype: contenido.mimetype || undefined,
    ptt: !!contenido.ptt,
    gifPlayback: !!contenido.gifPlayback
  };
}

async function reenviarMensaje(conn, destino, message, tipo, esFuenteCanal) {
  const destinoEsCanal = destino.endsWith('@newsletter');

  if (tipo === 'texto') {
    if (destinoEsCanal) {
      const texto = message.message?.conversation || message.message?.extendedTextMessage?.text || '';
      if (!texto) return;
      await conn.sendMessage(destino, { text: texto });
      return;
    }
    await conn.copyNForward(destino, message, true);
    return;
  }

  if (destinoEsCanal && tipo === 'sticker') return;

  let buffer;
  let caption;
  let mimetype;
  let ptt;
  let gifPlayback;

  if (esFuenteCanal) {
    const resultado = await descargarDesdeCanal(message, tipo);
    buffer = resultado.buffer;
    caption = resultado.caption;
    mimetype = resultado.mimetype;
    ptt = resultado.ptt;
    gifPlayback = resultado.gifPlayback;
  } else {
    const serializado = smsg(conn, message);
    buffer = await serializado.download();
    caption = serializado.text || undefined;
    const contenido = message.message?.[CAMPO_POR_TIPO[tipo]];
    mimetype = contenido?.mimetype;
    ptt = !!contenido?.ptt;
    gifPlayback = !!contenido?.gifPlayback;
  }

  if (tipo === 'imagen') {
    await conn.sendMessage(destino, { image: buffer, caption });
    return;
  }
  if (tipo === 'video') {
    await conn.sendMessage(destino, { video: buffer, caption, mimetype, gifPlayback });
    return;
  }
  if (tipo === 'sticker') {
    await conn.sendMessage(destino, { sticker: buffer });
    return;
  }
  if (tipo === 'audio') {
    await conn.sendMessage(destino, { audio: buffer, mimetype: mimetype || 'audio/ogg; codecs=opus', ptt });
    return;
  }

  if (destinoEsCanal) return;
  await conn.copyNForward(destino, message, true);
}

function nombreDeDestino(vinculacion, destino) {
  const guardado = vinculacion?.nombresDestino?.[destino];
  if (guardado) return guardado;
  return destino.endsWith('@newsletter') ? 'el canal de destino' : 'el grupo de destino';
}

const ultimosErrores = new Map();

export function erroresDeEnvio() {
  const salida = {};
  for (const [codigo, info] of ultimosErrores) salida[codigo] = info;
  return salida;
}

let _canalRelayHandler = null;

export async function manejarCanalRelay(conn) {
  const inicioBotTimestamp = Date.now();

  if (_canalRelayHandler) conn.ev.off('messages.upsert', _canalRelayHandler);
  _canalRelayHandler = async ({ messages, type }) => {
    try {
      if (type !== 'notify') return;
      if (Date.now() - inicioBotTimestamp < 10000) return;

      for (const message of messages) {
        if (!message?.message) continue;

        const chatId = message.key?.remoteJid;
        const esCanal = chatId?.endsWith('@newsletter');
        const esGrupo = chatId?.endsWith('@g.us');
        if (!esCanal && !esGrupo) continue;

        if (message.key?.fromMe && !esCanal) continue;

        const vinculacion = canalStore.buscarPorPrincipal(chatId);
        if (!vinculacion || !vinculacion.activo) continue;
        if (!vinculacion.destinos.length) continue;

        const tipo = tipoDeMensaje(message.message);
        if (!tipo) continue;
        if (vinculacion.tipos[tipo] === false) continue;

        const idMensaje = message.key?.id;
        if (yaProcesado(vinculacion.codigo + ':' + idMensaje)) continue;

        const origen = vinculacion.nombre || (esCanal ? 'el canal' : 'el grupo');
        for (const destino of vinculacion.destinos) {
          encolar(async () => {
            try {
              await reenviarMensaje(conn, destino, message, tipo, esCanal);
              ultimosErrores.delete(vinculacion.codigo);
            } catch (e) {
              ultimosErrores.set(vinculacion.codigo, {destino: nombreDeDestino(vinculacion, destino), at: Date.now()});
              console.log('[CANAL-RELAY] no pude copiar lo que salió de ' + origen + ' a ' + nombreDeDestino(vinculacion, destino) + ': ' + e.message);
            }
          });
        }
      }
    } catch (e) {}
  };
  conn.ev.on('messages.upsert', _canalRelayHandler);
}
