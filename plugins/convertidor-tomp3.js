import fs from 'fs';
import {toAudio, toMP3} from '../src/libraries/converter.js';

const handler = async (m, {conn, usedPrefix, command}) => {
  const datas = global;
  const idioma = datas.db.data.users[m.sender].language || global.defaultLenguaje;
  const _translate = JSON.parse(fs.readFileSync(`./src/lunaidiomas/${idioma}.json`));
  const tradutor = _translate.plugins.convertidor_tomp3;


  const q = m.quoted ? m.quoted : m;
  const mime = (q || q.msg).mimetype || q.mediaType || '';
  if (!/video|audio/.test(mime)) return m.reply(`🎵 *Convertir a MP3*\n\n${tradutor.texto1}`);
  const media = await q.download();
  if (!media) return m.reply(`🎵 *Convertir a MP3*\n\n${tradutor.texto2}`);
  let audio = null;
  let tipo = 'audio/mpeg';
  try { audio = await toMP3(media, 'mp4'); } catch {}
  if (!audio?.data?.length) {
    try { audio = await toAudio(media, 'mp4'); tipo = 'audio/ogg; codecs=opus'; } catch {}
  }
  if (!audio?.data?.length) return m.reply(`🎵 *Convertir a MP3*\n\n${tradutor.texto3}`);
  conn.sendMessage(m.chat, {audio: audio.data, mimetype: tipo}, {quoted: m});
};
handler.alias = ['tomp3', 'toaudio'];
handler.command = /^to(mp3|audio)$/i;
export default handler;
