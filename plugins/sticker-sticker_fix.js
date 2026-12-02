import fetch from 'node-fetch';
import { sticker } from '../src/libraries/sticker.js';

const esWebp = (b) => Buffer.isBuffer(b) && b.length > 32 && b.toString('ascii', 8, 12) === 'WEBP';

async function handler(m, { conn, args, usedPrefix, command }) {
  const entradaEsUrl = isUrl((args || [])[0]);
  const partes = (args || []).join(' ').trim().split(' ').filter(Boolean);
  const packname = (entradaEsUrl ? global.packname : partes.shift()) || global.packname;
  const author = partes.join(' ') || global.author;

  const q = m.quoted ? m.quoted : m;
  const mime = (q.msg || q).mimetype || q.mediaType || '';

  let entrada = null;
  try {
    if (/webp|image|video/i.test(mime)) {
      entrada = await q.download();
    } else if (args[0] && isUrl(args[0])) {
      const u = await fetch(args[0]);
      if (u.status !== 200) throw new Error('No se pudo descargar la URL');
      entrada = await u.buffer();
    }
  } catch (e) {
    return m.reply(`❌ No pude descargar el archivo. Intenta de nuevo.\n${e?.message || e}`);
  }

  if (!Buffer.isBuffer(entrada) || !entrada.length) {
    return m.reply(`❌ Respondé a un sticker, imagen o video, o pasá una URL de imagen.\nEjemplo: ${usedPrefix + command} https://telegra.ph/file/0dc687c61410765e98de2.jpg`);
  }

  let stiker = null;
  try {
    stiker = await sticker(entrada, false, packname, author, ['✨'], {});
  } catch {}

  if (!esWebp(stiker)) {
    return m.reply('❌ Error al crear el sticker. Intenta de nuevo.');
  }

  try {
    await conn.sendMessage(m.chat, { sticker: stiker }, { quoted: m });
  } catch (e) {
    return m.reply(`❌ Error al enviar el sticker. Intenta de nuevo.`);
  }
}

handler.help = ['s2'];
handler.tags = ['sticker'];
handler.command = /^(s2|sticker2)$/i;

export default handler;

const isUrl = (text) => /https?:\/\/\S+/i.test(String(text || ''));
