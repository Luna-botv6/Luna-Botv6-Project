import { createRequire } from 'module';
import { getGroupDataForPlugin, resolveIsAdmin } from '../lib/funcion/pluginHelper.js';
import { buscarParticipante, idMencion } from '../lib/funcion/participantes.js';
import { enviarSusurro, esSusurroValido } from '../lib/funcion/susurro.js';

const require = createRequire(import.meta.url);
const versionBaileys = require('@whiskeysockets/baileys/package.json').version;

const handler = async (m, { conn, text, isOwner }) => {
  if (!m.isGroup) return;
  if (!esSusurroValido(versionBaileys)) return m.reply('Todavía no está instalada la versión de Baileys con susurros (8.3.0).');

  const destinoRaw = m.mentionedJid?.[0] || m.quoted?.sender || m.quoted?.participant;
  if (!destinoRaw) return m.reply('Marcá a quién le quiero susurrar: *.susurro @usuario texto*');

  const data = await getGroupDataForPlugin(conn, m.chat, m.sender);
  const permitido = !!isOwner || resolveIsAdmin(m.chat, m.sender, data);
  if (!permitido) return m.reply('Este comando es solo para admins.');

  const participante = buscarParticipante(data.participants || [], destinoRaw, conn);
  if (!participante) return m.reply('No encontré a esa persona en el grupo.');
  const destino = idMencion(participante, destinoRaw);

  const cuerpo = (text || '').trim();
  if (!cuerpo) return m.reply('Decime qué le quiero susurrar: *.susurro @usuario texto*');

  try {
    await enviarSusurro(conn, m, cuerpo, { destino });
  } catch (e) {
    await m.reply('No pude mandar el susurro.');
  } finally {
    try {
      const clave = { remoteJid: m.chat, fromMe: m.fromMe === true || m.key?.fromMe === true, id: m.key?.id, participant: m.sender };
      await conn.sendMessage(m.chat, { delete: clave });
    } catch {}
  }
};

handler.help = ['susurro'];
handler.command = /^(susurro|susurra|susurrar)$/i;
handler.tags = ['group'];
handler.group = true;

export default handler;
