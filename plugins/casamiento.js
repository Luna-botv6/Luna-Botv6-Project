import { getConfig } from '../lib/funcConfig.js';
import { checkUserPermissions } from '../lib/funcion/userPermissions.js';
import { getGroupDataForPlugin } from '../lib/funcion/pluginHelper.js';
import { modoOwnerActivo, puedeUsarBot } from '../lib/funcion/modo-owner.js';
import { esComandoReal } from '../lib/funcion/commandParser.js';
import { resolveToPhoneJid } from '../lib/funcion/lid-resolver.js';
import conversationPlugin from './lunaia/conversation-plugin.js';

const PEDIDO_BODA = /\b(me\s+cas[áa]s?|c[áa]same|cas[áa]me|cas[áa]rme|cas[áa]nos|casate\s+con(?:migo)?|te\s+cas[áa]s\s+con(?:migo)?|quiero\s+casarme|me\s+quiero\s+casar|nos\s+casamos)\b/i;
const ACEPTO = /^\s*(si,?\s*)?acepto\b[\s.!]*$/i;
const RECHAZO = /^\s*(no|nop|nel|no\s+acepto|no\s+quiero|no\s+me\s+caso|paso|rechazo|rechazo\s+la\s+propuesta|cancela\w*|anula\w*|me\s+arrepiento)\b/i;
const ESPERA_MS = 15 * 60 * 1000;
const MAX_PENDIENTES = 200;

const bodasPendientes = new Map();

function digitos(jid) {
  return String(jid || '').split('@')[0].split(':')[0].replace(/\D/g, '');
}

function bodaVigente(chat) {
  const boda = bodasPendientes.get(chat);
  if (!boda) return null;
  if (Date.now() > boda.hasta) {
    bodasPendientes.delete(chat);
    return null;
  }
  return boda;
}

function marcarBoda(chat, faltan, todos) {
  if (bodasPendientes.size >= MAX_PENDIENTES) {
    const primera = bodasPendientes.keys().next().value;
    bodasPendientes.delete(primera);
  }
  bodasPendientes.set(chat, {
    hasta: Date.now() + ESPERA_MS,
    faltan: new Set((faltan || []).map(digitos).filter(Boolean)),
    todos: new Set((todos || []).map(digitos).filter(Boolean))
  });
}

function estaMuteado(chat, sender) {
  try {
    const mutes = global.db?.data?.mutes || {};
    const numero = digitos(sender);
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

async function normalizar(conn, chat, rawSender, menciones) {
  const groupData = await getGroupDataForPlugin(conn, chat, rawSender);
  const partes = groupData?.participants || [];

  const buscar = (jid) => {
    const dig = digitos(jid);
    if (!dig) return null;
    return partes.find(p => [p.id, p.jid, p.lid, p.phoneNumber].some(x => digitos(x) === dig)) || null;
  };

  const aTelefono = (jid) => {
    if (!jid) return '';
    const p = buscar(jid);
    if (p?.phoneNumber) return p.phoneNumber;
    if (p?.id && !String(p.id).includes('@lid')) return p.id;
    try {
      const tel = resolveToPhoneJid(jid, conn);
      if (tel) return tel;
    } catch {}
    return String(jid).includes('@') ? String(jid) : `${jid}@s.whatsapp.net`;
  };

  const sender = aTelefono(rawSender);
  const lista = [...new Set((menciones || []).map(aTelefono).filter(Boolean))];
  const nombres = lista.map((jid) => {
    const p = buscar(jid);
    const nombre = String(p?.name || p?.pushName || p?.notify || '').trim();
    return nombre && !/^\d+$/.test(nombre) ? nombre.slice(0, 30) : '';
  });
  return { groupData, sender, menciones: lista, nombres };
}

function esElBot(jid, conn) {
  const dig = digitos(jid);
  if (!dig) return false;
  return [conn.user?.jid, conn.user?.lid].filter(Boolean).some(b => digitos(b) === dig);
}

async function ejecutarBoda(m, conn, datos, textoForzado) {
  const msg = {
    ...m,
    key: {
      ...m.key,
      participant: datos.sender,
      remoteJid: m.key?.remoteJid || m.chat
    }
  };

  await conversationPlugin.handle(textoForzado, {
    conn,
    msg,
    jid: m.chat,
    isGroup: true,
    isPrivate: false,
    groupData: datos.groupData,
    mentionedJids: datos.menciones,
    mentionedNames: {},
    botNumber: String(conn.user?.jid || '').split('@')[0].split(':')[0] || null
  });
}

function textoDePedido(datos, conn) {
  const objetivo = datos.menciones[0];
  if (!objetivo) return null;
  if (esElBot(objetivo, conn)) return 'casate conmigo';
  if (digitos(objetivo) === digitos(datos.sender)) return 'YO_MISMO';
  return `me casas con @${digitos(objetivo)}`;
}

function textoCasalos(datos) {
  const nombres = datos.menciones.map((jid, i) => datos.nombres[i] || `@${digitos(jid)}`);
  return `casa a ${nombres[0]} y ${nombres[1]}`;
}

const handler = async (m, { conn, usedPrefix, command }) => {
  if (!m.isGroup) return;

  const motivo = motivoParaNoUsar(m, conn);
  if (motivo === 'ia') return m.reply('⚠️ La IA está apagada en este grupo, no puedo casar a nadie.');
  if (motivo === 'admin') return m.reply('❌ En este grupo solo los admins pueden usar el bot.');
  if (motivo) return;

  const cmd = String(command || '').toLowerCase();

  if (cmd === 'divorcio') {
    const datos = await normalizar(conn, m.chat, m.key?.participant || m.key?.remoteJid, []);
    return ejecutarBoda(m, conn, datos, 'quiero el divorcio');
  }

  if (cmd === 'cancelarboda' || cmd === 'anularboda') {
    const boda = bodaVigente(m.chat);
    if (!boda) return m.reply('💍 No hay ninguna boda pendiente en este grupo.');
    bodasPendientes.delete(m.chat);
    const datos = await normalizar(conn, m.chat, m.key?.participant || m.key?.remoteJid, []);
    return ejecutarBoda(m, conn, datos, 'cancelá la boda');
  }

  const crudas = mencionesDe(m);
  const datos = await normalizar(conn, m.chat, m.key?.participant || m.key?.remoteJid, crudas);

  if (!datos.menciones.length) {
    return m.reply(
      `💍 *CASAMIENTO*\n\n` +
      `• ${usedPrefix}${command} @usuario → te caso con esa persona.\n` +
      `• ${usedPrefix}boda @usuario1 @usuario2 → caso a los dos.\n` +
      `• ${usedPrefix}divorcio → te divorcio.\n` +
      `• ${usedPrefix}cancelarboda → cancela una boda pendiente.\n\n` +
      `También podés escribirme en el grupo: _"me casas con @usuario"_ 💒`
    );
  }

  if (datos.menciones.some(j => String(j).includes('@lid'))) {
    return m.reply('🤔 No pude identificar a esa persona. Mencioná a alguien que esté en el grupo o pasame su número.');
  }

  const texto = datos.menciones.length >= 2
    ? textoCasalos(datos)
    : textoDePedido(datos, conn);

  if (!texto) return;
  if (texto === 'YO_MISMO') return m.reply('😅 No te podés casar con vos mism@. Mencioná a otra persona.');

  if (texto === 'casate conmigo') {
    marcarBoda(m.chat, [datos.sender], [datos.sender]);
  } else {
    const faltan = datos.menciones.length >= 2 ? datos.menciones : [datos.menciones[0]];
    marcarBoda(m.chat, faltan, [datos.sender, ...datos.menciones]);
  }

  await ejecutarBoda(m, conn, datos, texto);
};

handler.before = async function (m, { conn }) {
  try {
    if (!m?.text || m.fromMe || !m.isGroup || m._lunaInternal) return;
    const texto = String(m.text).trim();
    if (!texto || texto.length > 300) return;
    if (esComandoReal(texto, global.plugins, global.prefix)) return;

    const chat = m.key?.remoteJid;
    if (!chat) return;

    const boda = bodaVigente(chat);
    const crudas = mencionesDe(m);
    const esPedido = PEDIDO_BODA.test(texto) && crudas.length > 0;
    const esRespuesta = ACEPTO.test(texto) || RECHAZO.test(texto);

    if (!esPedido && !(esRespuesta && boda)) return;

    if (motivoParaNoUsar(m, conn)) return;

    const datos = await normalizar(conn, chat, m.key?.participant || m.key?.remoteJid, crudas);
    const yo = digitos(datos.sender);

    if (esRespuesta && boda) {
      if (!boda.todos.has(yo)) return true;
      if (RECHAZO.test(texto)) {
        bodasPendientes.delete(chat);
        await ejecutarBoda(m, conn, datos, texto);
        return true;
      }
      if (!boda.faltan.has(yo)) return true;
      boda.faltan.delete(yo);
      if (!boda.faltan.size) bodasPendientes.delete(chat);
      await ejecutarBoda(m, conn, datos, texto);
      return true;
    }

    if (!esPedido) return;

    if (datos.menciones.length && datos.menciones.every(j => esElBot(j, conn))) {
      marcarBoda(chat, [datos.sender], [datos.sender]);
      await ejecutarBoda(m, conn, datos, 'casate conmigo');
      return true;
    }

    if (datos.menciones.some(j => digitos(j) === yo)) {
      await m.reply('😅 No te podés casar con vos mism@. Mencioná a otra persona.');
      return true;
    }

    if (!datos.menciones.length || datos.menciones.some(j => String(j).includes('@lid'))) {
      await m.reply('🤔 No pude identificar a esa persona. Mencioná a alguien que esté en el grupo o pasame su número.');
      return true;
    }

    const textoCanonico = datos.menciones.length >= 2
      ? textoCasalos(datos)
      : `me casas con @${digitos(datos.menciones[0])}`;

    const faltan = datos.menciones.length >= 2 ? datos.menciones : [datos.menciones[0]];
    marcarBoda(chat, faltan, [datos.sender, ...datos.menciones]);

    await ejecutarBoda(m, conn, datos, textoCanonico);
    return true;
  } catch {
    return false;
  }
};

handler.tags = ['fun'];
handler.help = ['casarme @usuario', 'boda @usuario1 @usuario2', 'divorcio', 'cancelarboda'];
handler.command = /^(casarme|boda|casamiento|divorcio|cancelarboda|anularboda)$/i;
handler.group = true;

export default handler;
