import fs from 'fs';
import { appendFile } from 'fs/promises';
import { createHash } from 'crypto';
import { downloadContentFromMessage } from '@whiskeysockets/baileys';
import { webp2mp4 } from '../src/libraries/webp2mp4.js';

const MAX_AUDIO = 5 * 1024 * 1024;
const TTL_CACHE = 2 * 60 * 60 * 1000;

function hexDe(valor) {
  try {
    if (!valor) return null;
    const buf = Buffer.isBuffer(valor) ? valor : Buffer.from(valor);
    return buf.length ? buf.toString('hex') : null;
  } catch {
    return null;
  }
}

function buscarEnCache(cache, clave) {
  if (!cache || typeof cache.get !== 'function' || !clave) return null;
  const guardado = cache.get(clave);
  if (!guardado || Date.now() - (guardado.ts || 0) > TTL_CACHE) return null;
  return Buffer.isBuffer(guardado.audio) && guardado.audio.length ? guardado.audio : null;
}

function buscarAudioEnNodo(nodo, profundidad = 0) {
  if (!nodo || typeof nodo !== 'object' || profundidad > 5) return null;
  const media = nodo.audioMessage;
  if (media && typeof media === 'object' && (media.url || media.directPath || media.mediaKey)) return media;
  for (const clave of Object.keys(nodo)) {
    if (clave === 'audioMessage') continue;
    const encontrado = buscarAudioEnNodo(nodo[clave], profundidad + 1);
    if (encontrado) return encontrado;
  }
  return null;
}

function audioDeCache(m, media) {
  const cache = global.stickerAudioCache;
  if (!cache) return { audio: null, origen: 'sin-cache' };

  const porId = buscarEnCache(cache, m.quoted?.id);
  if (porId) return { audio: porId, origen: 'id' };

  const crudo = m.msg?.contextInfo?.quotedMessage || {};
  const stickerCrudo = crudo.stickerMessage || crudo.audioStickerMessage?.message?.stickerMessage;
  const porArchivo = buscarEnCache(cache, 'f:' + hexDe(stickerCrudo?.fileSha256));
  if (porArchivo) return { audio: porArchivo, origen: 'fileSha256' };

  if (Buffer.isBuffer(media) && media.length) {
    try {
      const porWebp = buscarEnCache(cache, 'w:' + createHash('sha256').update(media).digest('hex'));
      if (porWebp) return { audio: porWebp, origen: 'webp' };
    } catch {}
  }
  return { audio: null, origen: 'none' };
}

async function descargarAudio(media) {
  try {
    const stream = await downloadContentFromMessage(media, 'audio');
    const partes = [];
    for await (const p of stream) partes.push(p);
    const buf = Buffer.concat(partes);
    if (!buf.length || buf.length > MAX_AUDIO) return null;
    return buf;
  } catch {
    return null;
  }
}

async function audioDelHistorial(conn, m) {
  const id = m.quoted?.id;
  if (!id || typeof conn?.loadMessage !== 'function') return null;
  try {
    const original = await conn.loadMessage(id);
    const media = buscarAudioEnNodo(original?.message || original);
    if (!media) return null;
    return await descargarAudio(media);
  } catch {
    return null;
  }
}

async function bajarAudio(conn, m, media) {
  const { audio: cacheado, origen } = audioDeCache(m, media);
  if (cacheado) return { audio: cacheado, origen };

  const crudo = m.msg?.contextInfo?.quotedMessage;
  const candidatos = [
    buscarAudioEnNodo(crudo),
    buscarAudioEnNodo(m.quoted),
    m.quoted?.audioMessage,
    m.quoted?.msg?.audioMessage,
  ].filter(Boolean);

  for (const candidato of candidatos) {
    const buf = await descargarAudio(candidato);
    if (buf) return { audio: buf, origen: 'mensaje' };
  }

  const delHistorial = await audioDelHistorial(conn, m);
  if (delHistorial) return { audio: delHistorial, origen: 'historial' };

  return { audio: null, origen: 'none' };
}

function registrar(linea) {
  try {
    appendFile('./debug-tovideo.log', `[${new Date().toISOString()}] ${linea}\n`).catch(() => {});
  } catch {}
}

const handler = async (m, { conn, usedPrefix, command }) => {
  const datas = global;
  const idioma = datas.db.data.users[m.sender].language || global.defaultLenguaje;
  const _translate = JSON.parse(fs.readFileSync(`./src/lunaidiomas/${idioma}.json`));
  const tradutor = _translate.plugins.convertidor_tovideo || {};

  if (!m.quoted) return m.reply(`🎬 *Convertir a video*\n\n${tradutor.texto1 || 'Respondé a un sticker.'} ${usedPrefix + command}`);
  const mime = m.quoted.mimetype || m.quoted.mediaType || '';
  const esSticker = /webp/i.test(mime) ||
    m.quoted.mtype === 'stickerMessage' ||
    !!m.quoted.message?.stickerMessage ||
    !!m.quoted.message?.audioStickerMessage;
  if (!esSticker) return m.reply(`🎬 *Convertir a video*\n\n${tradutor.texto2 || 'Respondé a un sticker.'} ${usedPrefix + command}`);

  let out;
  try {
    const media = await m.quoted.download();
    if (!media?.length) throw new Error('sin media');
    const { audio, origen } = await bajarAudio(conn, m, media);
    const huellaMedia = createHash('sha256').update(media).digest('hex').slice(0, 12);
    registrar(`TOVIDEO quoted=${m.quoted?.id || '?'} w=${huellaMedia} audio=${audio ? audio.length : 'no'} origen=${origen} cache=${global.stickerAudioCache?.size || 0}`);
    out = await webp2mp4(media, audio);
  } catch (e) {
    return m.reply(`❌ No pude convertir ese sticker en video.\n${e?.message || e}`);
  }

  if (!Buffer.isBuffer(out) || !out.length) return m.reply('❌ No pude convertir ese sticker en video.');

  await conn.sendMessage(m.chat, { video: out, mimetype: 'video/mp4', caption: '✅ *Listo*' }, { quoted: m });
};

handler.help = ['tovideo'];
handler.tags = ['sticker'];
handler.command = ['tovideo', 'tomp4', 'mp4', 'togif'];
export default handler;
