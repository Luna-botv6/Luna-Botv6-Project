import { promises as fs, existsSync } from 'fs';
import path from 'path';
import { getGroupDataForPlugin, clearGroupCache, normalizarParticipantes } from '../lib/funcion/pluginHelper.js';
import { guardarEstado } from '../lib/funcion/grupo-estado.js';
import { getConfig } from '../lib/funcConfig.js';
import { modoOwnerActivo } from '../lib/funcion/modo-owner.js';

const cooldowns = new Map();
const COOLDOWN_MS = 30000;

function carpetaDeSesion() {
  const nombre = global.authFile || 'MysticSession';
  return path.isAbsolute(nombre) ? nombre : path.resolve(nombre);
}

async function borrarArchivosDe(carpeta, digitos, prefijos) {
  let borrados = 0;
  let archivos = [];
  try {
    archivos = await fs.readdir(carpeta);
  } catch {
    return 0;
  }
  for (const archivo of archivos) {
    const coincide = prefijos.some(prefijo => archivo.startsWith(prefijo));
    if (!coincide || !archivo.includes(digitos)) continue;
    try {
      await fs.unlink(path.join(carpeta, archivo));
      borrados++;
    } catch {}
  }
  return borrados;
}

async function limpiarCachesDeSenal() {
  const caches = global.__baileysCaches;
  if (!caches) return;
  try {
    await caches.keys?.clear?.();
  } catch {}
  try {
    caches.userDevicesCache?.flushAll?.();
  } catch {}
  try {
    caches.msgRetryCounterCache?.flushAll?.();
  } catch {}
}

async function resincronizarGrupo(conn, chatId) {
  const carpeta = carpetaDeSesion();
  if (!existsSync(carpeta)) return { sinCarpeta: true, borrados: 0, metadata: null };
  const digitos = String(chatId).replace(/\D/g, '');
  const borrados = await borrarArchivosDe(carpeta, digitos, ['sender-key-', 'sender-key-memory-', 'session-']);
  try {
    await conn.authState?.keys?.set?.({ 'sender-key-memory': { [chatId]: null } });
  } catch {}
  await limpiarCachesDeSenal();
  clearGroupCache(chatId, conn);
  let metadata = null;
  try {
    metadata = await conn.groupMetadata(chatId);
  } catch {}
  if (metadata?.participants?.length) {
    try {
      guardarEstado(chatId, metadata, normalizarParticipantes(metadata));
    } catch {}
  }
  return { sinCarpeta: false, borrados, metadata };
}

function esBotAdminEn(conn, metadata) {
  const botJid = conn.decodeJid(conn.user.jid);
  const botLid = conn.user?.lid ? conn.decodeJid(conn.user.lid) : null;
  return (metadata?.participants || []).some(p => {
    const pid = conn.decodeJid(p.id || '');
    const plid = p.lid ? conn.decodeJid(p.lid) : null;
    const esBot = pid === botJid || (botLid && (pid === botLid || plid === botLid));
    return esBot && (p.admin === 'admin' || p.admin === 'superadmin');
  });
}

function armarInfoDeGrupo(conn, chatId, metadata, esAdminDelGrupo, esOwner, esROwner, sender) {
  const config = getConfig(chatId);
  const opts = global.opts || {};
  const modoOwner = modoOwnerActivo(conn);
  const usuario = global.db?.data?.users?.[sender] || {};
  const userBanned = usuario?.banned === true;
  const isBotAdmin = esBotAdminEn(conn, metadata);
  const participantes = metadata?.participants?.length || 0;
  const comandosOff = Array.isArray(config.comandosOff) ? config.comandosOff.length : 0;

  const lineas = [
    '',
    '📊 *Estado del grupo*',
    `• 👥 Participantes: ${participantes}`,
    `• 🤖 Bot es admin: ${isBotAdmin ? '✅ Sí' : '❌ No'}`,
    `• 🚫 Grupo baneado por un owner: ${config.isBanned ? 'Sí' : 'No'}`,
    `• 🛡️ Modo admin: ${config.modoadmin ? '✅ Activado (solo admins usan comandos)' : '❌ Desactivado'}`,
    `• 👑 Modo owner: ${modoOwner ? '✅ Activado (solo owner y subowners)' : '❌ Desactivado'}`,
    `• 👤 Vos sos admin del grupo: ${esAdminDelGrupo ? '✅ Sí' : '❌ No'}`,
    `• ⛔ Tu usuario está baneado: ${userBanned ? 'Sí' : 'No'}`
  ];
  if (comandosOff > 0) lineas.push(`• 🚫 Comandos desactivados en este grupo: ${comandosOff}`);

  const modos = [];
  if (opts.nyimak) modos.push('nyimak (solo lee)');
  if (opts.self) modos.push('self (solo dueños)');
  if (opts.pconly) modos.push('pconly (solo privado)');
  if (opts.gconly) modos.push('gconly (solo grupos)');
  if (opts.swonly) modos.push('swonly (solo estados)');
  if (modos.length) lineas.push(`• ⚙️ Modos activos: ${modos.join(', ')}`);

  const pistas = [];
  if (config.isBanned) pistas.push('🚫 Este grupo está baneado para el bot: un owner lo bloqueó con .banchat. Se desbanea con .unbanchat (owner).');
  if (config.modoadmin && !esAdminDelGrupo && !esOwner && !esROwner) pistas.push('🛡️ El modo admin está activado: solo los admins del grupo pueden usar comandos.');
  if (modoOwner && !esOwner && !esROwner) pistas.push('👑 El modo owner está activo: solo el owner y los subowners usan el bot.');
  if (!isBotAdmin) pistas.push('🤖 El bot no es admin del grupo: algunos comandos no van a funcionar.');
  if (userBanned) pistas.push('⛔ Tu usuario está baneado para el bot.');
  if (opts.nyimak) pistas.push('⚙️ El bot está en modo nyimak (solo lee, no responde).');
  if (opts.self) pistas.push('⚙️ El bot está en modo self: solo responde a su propio número y a owners.');
  if (opts.pconly) pistas.push('⚙️ Modo pconly activo: el bot no responde en grupos.');
  if (opts.swonly) pistas.push('⚙️ Modo swonly activo: el bot solo responde en estados.');
  if (pistas.length) lineas.push('', '🛠️ *Posibles causas de que no responda:*', ...pistas.map(p => `• ${p}`));

  return lineas.join('\n');
}

const handler = async (m, { conn, usedPrefix, isOwner, isROwner }) => {
  const _tr = await global.loadTranslation(global.getIdioma?.(m) || 'es');
  const t = _tr?.plugins?.fix_esperando_mensaje || {};
  try {
    const chatId = m.chat;
    const now = Date.now();

    let esAdminDelGrupo = false;
    if (m.isGroup) {
      const datos = await getGroupDataForPlugin(conn, chatId, m.sender);
      esAdminDelGrupo = datos?.isAdmin === true;
      if (!esAdminDelGrupo && !isOwner && !isROwner) {
        return m.reply(t.solo_admin || '⚠️ Solo administradores pueden usar este comando.');
      }
    }

    const lastUsed = cooldowns.get(chatId);
    if (lastUsed && (now - lastUsed) < COOLDOWN_MS) {
      const remaining = Math.ceil((COOLDOWN_MS - (now - lastUsed)) / 1000);
      return m.reply(t.cooldown?.replace('{tiempo}', remaining) || `⏰ Espera ${remaining}s antes de usar este comando nuevamente.`);
    }
    cooldowns.set(chatId, now);

    if (!m.isGroup) {
      const carpeta = carpetaDeSesion();
      let borrados = 0;
      if (existsSync(carpeta)) {
        const digitos = String(chatId).replace(/\D/g, '');
        borrados = await borrarArchivosDe(carpeta, digitos, ['session-']);
      }
      await limpiarCachesDeSenal();
      clearGroupCache(chatId, conn);
      try {
        await conn.sendPresenceUpdate('available', chatId);
      } catch {}
      return conn.sendMessage(chatId, {
        text: t.chat_resincronizado?.replace('{prefix}', usedPrefix) || '✅ Chat resincronizado\n\n💡 El bot debería responder ahora normalmente.\n\n📌 Si el problema persiste:\n1. Usa ' + usedPrefix + 's para reiniciar\n2. Elimina el chat y vuelve a escribir'
      });
    }

    const res = await resincronizarGrupo(conn, chatId);
    if (res.sinCarpeta) {
      return m.reply(t.sin_carpeta || '❌ La carpeta de sesión no existe.');
    }
    if (!res.metadata) {
      return m.reply(t.error_acceso?.replace('{prefix}', usedPrefix) || '⚠️ El bot no puede acceder a este grupo.\n\n💡 Posibles soluciones:\n1. Asegúrate que el bot sea admin\n2. Saca y vuelve a agregar el bot\n3. Reinicia el bot: ' + usedPrefix + 's');
    }

    const isBotAdmin = esBotAdminEn(conn, res.metadata);
    const participantes = res.metadata.participants?.length || 0;
    const info = armarInfoDeGrupo(conn, chatId, res.metadata, esAdminDelGrupo, isOwner, isROwner, m.sender);
    await new Promise(resolve => setTimeout(resolve, 300));

    if (res.borrados > 0) {
      const esAdmin = isBotAdmin ? (t.si || 'Sí') : (t.no || 'No');
      const texto = t.grupo_sync_ok?.replace('{deleted}', res.borrados).replace('{participantes}', participantes).replace('{es_admin}', esAdmin).replace('{prefix}', usedPrefix) || `✅ Grupo resincronizado correctamente\n🗑️ Archivos de sesión limpiados: ${res.borrados}\n👥 Participantes detectados: ${participantes}\n🤖 Bot es admin: ${isBotAdmin ? 'Sí' : 'No'}\n\n💡 El bot ahora debería responder normalmente.\n\n📌 Si el problema persiste:\n1. ${usedPrefix}s (reiniciar bot)\n2. Saca y agrega el bot nuevamente`;
      return m.reply(`${texto}\n${info}`);
    }
    const texto = t.grupo_sync_simple?.replace('{participantes}', participantes).replace('{prefix}', usedPrefix) || `✅ Grupo resincronizado\n📝 No se encontraron archivos corruptos\n👥 Participantes: ${participantes}\n\n💡 El bot debería funcionar ahora.\n\n🔧 Si no funciona: ${usedPrefix}s`;
    return m.reply(`${texto}\n${info}`);
  } catch (err) {
    console.error('No pude resincronizar el chat:', err.message);
    try {
      await m.reply(t.error_critico?.replace('{prefix}', usedPrefix || '/') || '❌ Error crítico. Reinicia el bot: ' + (usedPrefix || '/') + 's');
    } catch {}
  }
};

handler.help = ['borrarchat', 'lchat', 'fixchat'];
handler.tags = ['fix'];
handler.command = /^(borrarchat|lchat|Lchat|fixgrupo|fixchat)$/i;

export default handler;
