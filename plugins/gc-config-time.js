import fs from 'fs';
import { getGroupDataForPlugin } from '../lib/funcion/pluginHelper.js';

const ESTADOS = new Map([
  ['open', 'not_announcement'],
  ['abrir', 'not_announcement'],
  ['abierto', 'not_announcement'],
  ['buka', 'not_announcement'],
  ['on', 'not_announcement'],
  ['1', 'not_announcement'],
  ['close', 'announcement'],
  ['cerrar', 'announcement'],
  ['cerrado', 'announcement'],
  ['tutup', 'announcement'],
  ['off', 'announcement'],
  ['0', 'announcement']
]);

const CANCELAR = ['cancelar', 'cancel', 'parar', 'stop'];
const MIN_MS = 10 * 1000;
const MAX_MS = 7 * 24 * 60 * 60 * 1000;
const temporizadores = new Map();

function humano(ms) {
  const total = Math.max(0, Math.round(ms / 1000));
  const dias = Math.floor(total / 86400);
  const horas = Math.floor((total % 86400) / 3600);
  const minutos = Math.floor((total % 3600) / 60);
  const segundos = total % 60;
  const partes = [];
  if (dias) partes.push(dias + ' d');
  if (horas) partes.push(horas + ' h');
  if (minutos) partes.push(minutos + ' min');
  if (segundos) partes.push(segundos + ' s');
  return partes.join(' ') || '0 s';
}

function parsearTiempo(texto) {
  const limpio = String(texto || '').trim().toLowerCase().replace(/\s+/g, '');
  if (!limpio) return null;
  if (/^\d+$/.test(limpio)) return Number(limpio) * 60000;
  const partes = /^(?:(\d+)d)?(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(limpio);
  if (!partes || !partes.slice(1).some(Boolean)) return null;
  const [, dias, horas, minutos, segundos] = partes;
  const ms = (Number(dias || 0) * 86400 + Number(horas || 0) * 3600 + Number(minutos || 0) * 60 + Number(segundos || 0)) * 1000;
  return ms > 0 ? ms : null;
}

function cancelarTemporizador(chat) {
  const pendiente = temporizadores.get(chat);
  if (!pendiente) return false;
  clearTimeout(pendiente);
  temporizadores.delete(chat);
  return true;
}

const handler = async (m, { conn, isOwner, args, usedPrefix, command }) => {
  const idioma = global.db.data.users[m.sender]?.language || global.defaultLenguaje;
  const txt = JSON.parse(fs.readFileSync(`./src/lunaidiomas/${idioma}.json`, 'utf-8')).plugins.gc_config_time;

  const { isAdmin } = await getGroupDataForPlugin(conn, m.chat, m.sender);
  if (!isAdmin && !isOwner) return m.reply(txt.no_admin);

  const ayuda = () => txt.uso.replaceAll('{prefix}', usedPrefix).replaceAll('{command}', command);
  const orden = String(args[0] || '').toLowerCase();

  if (!orden || !ESTADOS.has(orden) && !CANCELAR.includes(orden)) return m.reply(ayuda());

  if (CANCELAR.includes(orden)) {
    const cancelado = cancelarTemporizador(m.chat);
    return m.reply(cancelado ? txt.cancelado : txt.sin_timer);
  }

  const tiempo = parsearTiempo(args[1]);
  if (tiempo === null) return m.reply(txt.formato_malo);

  if (tiempo < MIN_MS || tiempo > MAX_MS) {
    return m.reply(txt.fuera_rango.replace('{min}', '10 s').replace('{max}', '7 días'));
  }

  const estado = ESTADOS.get(orden);
  const cierra = estado === 'announcement';

  cancelarTemporizador(m.chat);
  await conn.groupSettingUpdate(m.chat, estado);

  const aviso = (cierra ? txt.aviso_abrir : txt.aviso_cerrar).replace('{tiempo}', humano(tiempo));
  await m.reply(`${cierra ? txt.cerrado : txt.abierto} ${txt.durante} *${humano(tiempo)}*\n\n${aviso}`);

  const reloj = setTimeout(async () => {
    temporizadores.delete(m.chat);
    try {
      await conn.groupSettingUpdate(m.chat, cierra ? 'not_announcement' : 'announcement');
      await conn.sendMessage(m.chat, { text: cierra ? txt.reabrir : txt.recruzar });
    } catch {}
  }, tiempo);
  if (typeof reloj.unref === 'function') reloj.unref();
  temporizadores.set(m.chat, reloj);
};

handler.help = ['gctime *<open/close/cancelar>* *<tiempo>*'];
handler.tags = ['group'];
handler.command = /^(grouptime|gctime)$/i;
handler.botAdmin = true;
handler.group = true;

export default handler;

//