import { getConfig } from '../lib/funcConfig.js';
import { checkUserPermissions } from '../lib/funcion/userPermissions.js';
import { getGroupDataForPlugin } from '../lib/funcion/pluginHelper.js';
import { modoOwnerActivo, puedeUsarBot } from '../lib/funcion/modo-owner.js';
import { esComandoReal } from '../lib/funcion/commandParser.js';
import conversationPlugin from './lunaia/conversation-plugin.js';

const PEDIDO_BODA = /\b(me\s+cas[áa]s?|c[áa]same|cas[áa]me|cas[áa]rme|cas[áa]nos|casate\s+con(?:migo)?|te\s+cas[áa]s\s+con(?:migo)?|quiero\s+casarme|me\s+quiero\s+casar|nos\s+casamos)\b/i;
const ACEPTO = /^\s*acepto\b[\s.!]*$/i;
const ESPERA_MS = 15 * 60 * 1000;
const MAX_PENDIENTES = 200;

const bodasPendientes = new Map();

function bodaVigente(chat) {
  const hasta = bodasPendientes.get(chat);
  if (!hasta) return false;
  if (Date.now() > hasta) {
    bodasPendientes.delete(chat);
    return false;
  }
  return true;
}

function marcarBoda(chat) {
  if (bodasPendientes.size >= MAX_PENDIENTES) {
    const primera = bodasPendientes.keys().next().value;
    bodasPendientes.delete(primera);
  }
  bodasPendientes.set(chat, Date.now() + ESPERA_MS);
}

function estaMuteado(chat, sender) {
  try {
    const mutes = global.db?.data?.mutes || {};
    const numero = String(sender || '').replace(/[^0-9]/g, '');
    if (!numero) return false;
    return Object.entries(mutes).some(([clave, valor]) => {
      if (!clave.startsWith(chat + '_')) return false;
      if (valor?.until && Date.now() > valor.until) return false;
      return clave.replace(/[^0-9]/g, '').includes(numero);
    });
  } catch {
    return false;
  }
}

function motivoParaNoUsar(m, conn) {
  try {
    if (getConfig(m.chat)?.ia === false) return 'ia';
    const ajustes = global.db?.data?.settings?.[conn.user?.jid];
    if (ajustes?.iaLunaActive === false) return 'ia';
    const permisos = checkUserPermissions(m, conn);
    if (!puedeUsarBot(modoOwnerActivo(conn), permisos)) return 'permiso';
    if (getConfig(m.chat)?.modoadmin && !permisos.isOwner && !permisos.isROwner) return 'admin';
    const sender = m.key?.participant || m.key?.remoteJid;
    if (global.db?.data?.users?.[sender]?.banned) return 'baneado';
    if (estaMuteado(m.chat, sender)) return 'mute';
  } catch {}
  return null;
}

function mencionesDe(m) {
  const lista = m.mentionedJid?.length
    ? m.mentionedJid
    : (m.message?.extendedTextMessage?.contextInfo?.mentionedJid || []);
  if (lista.length) return lista;
  const citado = m.quoted?.sender || m.message?.extendedTextMessage?.contextInfo?.participant;
  return citado ? [citado] : [];
}

async function ejecutarBoda(texto, m, conn, menciones) {
  const sender = m.key?.participant || m.key?.remoteJid;
  const groupData = await getGroupDataForPlugin(conn, m.chat, sender);
  const botNumber = String(conn.user?.jid || '').split('@')[0].split(':')[0] || null;

  await conversationPlugin.handle(texto, {
    conn,
    msg: m,
    jid: m.chat,
    isGroup: true,
    isPrivate: false,
    groupData,
    mentionedJids: menciones,
    mentionedNames: {},
    botNumber
  });
}

const handler = async (m, { conn, usedPrefix, command }) => {
  if (!m.isGroup) return;

  const motivo = motivoParaNoUsar(m, conn);
  if (motivo === 'ia') return m.reply('⚠️ La IA está apagada en este grupo, no puedo casar a nadie.');
  if (motivo === 'admin') return m.reply('❌ En este grupo solo los admins pueden usar el bot.');
  if (motivo) return;

  const menciones = mencionesDe(m);

  if (!menciones.length) {
    return m.reply(
      `💍 *CASAMIENTO*\n\n` +
      `• ${usedPrefix}${command} @usuario → te caso con esa persona.\n` +
      `• ${usedPrefix}boda @usuario1 @usuario2 → caso a los dos.\n\n` +
      `También podés escribirme en el grupo: _"me casas con @usuario"_ 💒`
    );
  }

  const texto = menciones.length >= 2
    ? `casa a ${menciones.map(j => '@' + String(j).split('@')[0]).join(' y ')}`
    : `me casas con @${String(menciones[0]).split('@')[0]}`;

  marcarBoda(m.chat);
  await ejecutarBoda(texto, m, conn, menciones);
};

handler.before = async function (m, { conn }) {
  try {
    if (!m?.text || m.fromMe || !m.isGroup || m._lunaInternal) return;
    const texto = String(m.text).trim();
    if (!texto || texto.length > 300) return;
    if (esComandoReal(texto, global.plugins, global.prefix)) return;

    const chat = m.key?.remoteJid;
    if (!chat) return;

    const menciones = mencionesDe(m);
    const esPedido = PEDIDO_BODA.test(texto) && menciones.length > 0;
    const esAcepto = ACEPTO.test(texto) && bodaVigente(chat);
    if (!esPedido && !esAcepto) return;

    if (motivoParaNoUsar(m, conn)) return;

    if (esPedido) marcarBoda(chat);
    await ejecutarBoda(texto, m, conn, menciones);
    return true;
  } catch {
    return false;
  }
};

handler.tags = ['fun'];
handler.help = ['casarme @usuario', 'boda @usuario1 @usuario2'];
handler.command = /^(casarme|boda|casamiento)$/i;
handler.group = true;

export default handler;
