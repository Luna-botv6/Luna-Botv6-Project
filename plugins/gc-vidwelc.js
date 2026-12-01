import { getGroupDataForPlugin } from '../lib/funcion/pluginHelper.js';
import { segundosDeVideo, MAX_SEG_BIENVENIDA } from '../lib/funcion/video-mp4.js';
import fs from 'fs';

const WELCOME_DIR = './database/WELCOME';
const MAX_BYTES = 16 * 1024 * 1024;

const FALLBACK = {
  sin_permiso: '⚠️ Solo un administrador del grupo puede cambiar el video de bienvenida.',
  ok: '✅ Video de bienvenida guardado. Tiene prioridad sobre la imagen; si dura 10 s o menos se manda como GIF.',
  pide: '🎥 Enviá o citá un video MP4 para usarlo en la bienvenida.',
  error: '❌ No se pudo guardar el video. Intentá de nuevo.',
  borrado: '🗑️ Video de bienvenida eliminado. Se usará la imagen o la foto de perfil.',
  grande: '❌ El video es muy pesado (máximo 16 MB). Probá con uno más corto.',
  duracion: '❌ El video dura más de 5 minutos. Probá con uno de 5 minutos o menos.'
};

const handler = async (m, { conn, isOwner, command }) => {
  const idioma = global.db?.data?.users?.[m.sender]?.language || global.defaultLenguaje;
  let t = {};
  try {
    t = JSON.parse(fs.readFileSync(`./src/lunaidiomas/${idioma}.json`)).plugins?.gc_vidwelc || {};
  } catch {}

  const { isAdmin } = await getGroupDataForPlugin(conn, m.chat, m.sender);
  if (!isAdmin && !isOwner) return m.reply(t.sin_permiso || FALLBACK.sin_permiso);

  const chatClean = m.chat.replace('@g.us', '');
  const videoPath = `${WELCOME_DIR}/${chatClean}_welcome.mp4`;

  if (/^(delwelcvid|eliminarwelcvid)$/i.test(command || '')) {
    try {
      if (fs.existsSync(videoPath)) fs.unlinkSync(videoPath);
    } catch {}
    return m.reply(t.borrado || FALLBACK.borrado);
  }

  const origen = /^video\/mp4\b/i.test(m.quoted?.mimetype || '')
    ? m.quoted
    : (/^video\/mp4\b/i.test(m.mimetype || '') ? m : null);

  const videoBuffer = origen ? await origen.download().catch(() => null) : null;

  if (!videoBuffer || !videoBuffer.length) return m.reply(t.pide || FALLBACK.pide);
  if (videoBuffer.length > MAX_BYTES) return m.reply(t.grande || FALLBACK.grande);

  const duracion = segundosDeVideo(origen, videoBuffer);
  if (duracion && duracion > MAX_SEG_BIENVENIDA) return m.reply(t.duracion || FALLBACK.duracion);

  try {
    if (!fs.existsSync(WELCOME_DIR)) fs.mkdirSync(WELCOME_DIR, { recursive: true });
    fs.writeFileSync(videoPath, videoBuffer);
    return m.reply(t.ok || FALLBACK.ok);
  } catch {
    return m.reply(t.error || FALLBACK.error);
  }
};

handler.help = ['vidwelc', 'delwelcvid'];
handler.tags = ['group'];
handler.command = /^(vidwelc|welcvid|delwelcvid|eliminarwelcvid)$/i;
handler.group = true;

export default handler;
