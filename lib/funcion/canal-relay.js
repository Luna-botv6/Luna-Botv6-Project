import { downloadContentFromMessage } from '@whiskeysockets/baileys';
import { canalStore } from './canal-relay-store.js';
import { bajarMedioCrudo } from './canal-relay-medios.js';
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
  if (!contenido) throw new Error('el mensaje del canal no trae el archivo');

  const datos = {
    caption: contenido.caption || undefined,
    mimetype: contenido.mimetype || undefined,
    ptt: !!contenido.ptt,
    gifPlayback: !!contenido.gifPlayback
  };

  if (!contenido.mediaKey) {
    return { ...datos, buffer: await bajarMedioCrudo(contenido, tipo) };
  }

  const stream = await downloadContentFromMessage(contenido, tipo);
  const partes = [];
  for await (const parte of stream) partes.push(parte);
  return { ...datos, buffer: Buffer.concat(partes) };
}

async function prepararMedio(conn, message, tipo, esFuenteCanal) {
  if (esFuenteCanal) return descargarDesdeCanal(message, tipo);

  const serializado = smsg(conn, message);
  const buffer = await serializado.download();
  const contenido = message.message?.[CAMPO_POR_TIPO[tipo]];
  return {
    buffer,
    caption: serializado.text || undefined,
    mimetype: contenido?.mimetype,
    ptt: !!contenido?.ptt,
    gifPlayback: !!contenido?.gifPlayback
  };
}

async function enviarMedio(conn, destino, tipo, medio) {
  if (tipo === 'imagen') return conn.sendMessage(destino, { image: medio.buffer, caption: medio.caption });
  if (tipo === 'video') return conn.sendMessage(destino, { video: medio.buffer, caption: medio.caption, mimetype: medio.mimetype, gifPlayback: medio.gifPlayback });
  if (tipo === 'sticker') return conn.sendMessage(destino, { sticker: medio.buffer });
  return conn.sendMessage(destino, { audio: medio.buffer, mimetype: medio.mimetype || 'audio/ogg; codecs=opus', ptt: medio.ptt });
}

async function copiarA(conn, destino, message, tipo, medio) {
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
  await enviarMedio(conn, destino, tipo, medio);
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
        encolar(async () => {
          ultimosErrores.delete(vinculacion.codigo);

          let medio = null;
          if (tipo !== 'texto') {
            try {
              medio = await prepararMedio(conn, message, tipo, esCanal);
            } catch (e) {
              ultimosErrores.set(vinculacion.codigo, {destino: 'ningún receptor (no pude bajar el archivo)', at: Date.now()});
              console.log('[CANAL-RELAY] no pude bajar lo que salió de ' + origen + ': ' + e.message);
              return;
            }
          }

          for (const destino of vinculacion.destinos) {
            try {
              await copiarA(conn, destino, message, tipo, medio);
            } catch (e) {
              ultimosErrores.set(vinculacion.codigo, {destino: nombreDeDestino(vinculacion, destino), at: Date.now()});
              console.log('[CANAL-RELAY] no pude copiar lo que salió de ' + origen + ' a ' + nombreDeDestino(vinculacion, destino) + ': ' + e.message);
            }
            await new Promise((res) => setTimeout(res, jitterDelay()));
          }
        });
      }
    } catch (e) {}
  };
  conn.ev.on('messages.upsert', _canalRelayHandler);
}
