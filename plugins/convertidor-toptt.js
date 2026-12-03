import fs from 'fs';
import { toPTT } from '../src/libraries/converter.js';

const EXTENSIONES = [
  [/mp4/, 'mp4'],
  [/webm/, 'webm'],
  [/matroska|mkv/, 'mkv'],
  [/quicktime|mov/, 'mov'],
  [/mpeg|mp3/, 'mp3'],
  [/wav/, 'wav'],
  [/m4a/, 'm4a'],
  [/ogg|opus/, 'ogg']
];

function extensionDe(mime) {
  const hallada = EXTENSIONES.find(([re]) => re.test(String(mime || '')));
  if (hallada) return hallada[1];
  return /video/.test(String(mime || '')) ? 'mp4' : 'ogg';
}

const handler = async (m, { conn, usedPrefix, command }) => {
  const datas = global;
  const idioma = datas.db.data.users[m.sender]?.language || global.defaultLenguaje;
  let t = {};
  try {
    t = JSON.parse(fs.readFileSync(`./src/lunaidiomas/${idioma}.json`, 'utf8'))?.plugins?.convertidor_toptt || {};
  } catch {}
  const aviso = (texto) => m.reply(texto || '🎤 No pude convertir ese audio, probá de nuevo.');
  const titulo = '🎤 *Convertir a nota de voz*';

  const q = m.quoted ? m.quoted : m;
  const msg = (m.quoted ? m.quoted.msg : m.msg) || {};
  const mime = msg.mimetype || m.quoted?.mimetype || '';
  if (!/video|audio/.test(mime)) return m.reply(`${titulo}\n\n${t.texto1 || 'Respondé al video o audio que querés convertir en nota de voz.'}`);

  let media = null;
  try { media = await q.download?.(); } catch {}
  if (!media || !media.length) {
    return aviso(/video/.test(mime) ? (t.texto2 || 'No pude descargar ese video, probá de nuevo.') : (t.texto3 || 'No pude descargar ese audio, probá de nuevo.'));
  }

  let audio = null;
  try { audio = await toPTT(media, extensionDe(mime)); } catch {}
  if (!audio?.data?.length) {
    return aviso(/video/.test(mime) ? (t.texto4 || 'No pude convertir ese video en nota de voz.') : (t.texto5 || 'No pude convertir ese audio en nota de voz.'));
  }

  await conn.sendMessage(m.chat, { audio: audio.data, mimetype: 'audio/ogg; codecs=opus', ptt: true }, { quoted: m });
};

handler.help = ['tovn (reply)', 'toptt (reply)', 'to (reply)'];
handler.tags = ['audio'];
handler.command = /^to(vn|(ptt)?)$/i;
export default handler;
