import { updateLastCommand } from './logBans.js';
import { generateWAMessageFromContent, WAMessageStubType } from "@whiskeysockets/baileys";
import { smsg } from './src/libraries/simple.js';
import { format } from 'util';
import { fileURLToPath } from 'url';
import path, { join } from 'path';
import { unwatchFile, watchFile } from 'fs';
import fs from 'fs';
import chalk from 'chalk';
import ws from 'ws';
import { EventEmitter } from 'events';
import { isVoiceMessage, handleVoiceMessage, esNotaDeVoz, transcribirNotaDeVoz } from './plugins/voice-handler.js';
import { textoNotaDeVoz, notaDeVozActivada } from './lib/funcion/nota-voz.js';
import { getConfig, getConfigChatIds } from './lib/funcConfig.js';
import { registrarUsoComando } from './lib/funcion/activos-store.js';
import { readFile } from 'fs/promises';
import { addExp, getUserStats, setUserStats, registrarChatUsuario } from './lib/stats.js';
import { getSinPrefijo } from './lib/sinPrefijo.js';
import { isValidMessage, isDuplicate, extractMessageText, extractSenderAndChat, normalizeMessageText } from './lib/funcion/messageValidation.js';
import { checkUserPermissions } from './lib/funcion/userPermissions.js';
import { matchPrefix, parseCommandWithPrefix, checkCommandAcceptance, parseCommandText } from './lib/funcion/commandParser.js';
import { ensureBotSettings } from './lib/funcion/databaseManager.js';
import { decorarAviso } from './lib/funcion/navidad.js';
import { startCacheCleanupInterval } from './lib/funcion/cacheManager.js';
import { limitCache } from './lib/funcion/cacheLimit.js';
import { handleParticipantsUpdate } from './lib/funcion/groupMetadata.js';
import { invalidateGroupCount } from './src/libraries/print.js';
import { getGroupDataForPlugin, resolveIsSuperAdmin, mezclarParticipantes, buscarNombreEnParticipantes } from './lib/funcion/pluginHelper.js';
import { normalizarMensaje } from './lib/identidad.js';
import { registerLidToJid } from './lib/funcion/userManager.js';
import { gcIfNeeded } from './lib/gcHelper.js';
import { guardarDesdeCache } from './lib/funcion/grupo-estado.js';
import { isProtectedOwner, resolveTargetForOwnerCheck, rolProtegido } from './lib/funcion/ownerGuard.js';
import { tienePoder } from './lib/funcion/subowner-perms.js';
import { modoOwnerActivo, puedeUsarBot } from './lib/funcion/modo-owner.js';
import { esPluginJuego, esPluginRpg, esMencionMasiva } from './lib/funcion/juegos-gate.js';
import { estaBloqueado } from './lib/funcion/comandos-bloqueo.js';
import { registrarActividad, sembrarIngreso } from './lib/funcion/inactivosDB.js';
import { listOwners as listSystemOwners } from './lib/funcion/system-owners.js';
import { marcarMotivo } from './lib/funcion/leave-reason.js';
import { registrarEliminado } from './lib/funcion/numeros-eliminados.js';
import { checkRateLimit, recordMessage, checkWarmupLimit, recordGlobalMessage, recordIncomingMessage } from './lib/funcion/private-rate-limit.js';
import { bloqueadoEnSubbot, textoBloqueoSubbot } from './lib/funcion/subbot-seguridad.js';
import { datosLlamada, participanteEsAutor, soloDigitos } from './lib/funcion/grupcall.js';
import { esProtegido, jidParaExpulsar, jidDeMencion } from './lib/funcion/filtro-numeros.js';
import { esInmune } from './lib/funcion/proteccion-grupo.js';
import { ejecutarEnSusurro } from './lib/funcion/susurro.js';

EventEmitter.defaultMaxListeners = 30;

const groupCache = new Map();
const recentMessages = new Map();
const recentParticipantEvents = new Map();
const translationsCache = new Map();
const customCommandsCache = new Map();
global.customCommandsCache = customCommandsCache;
const processedVoiceMessages = new Set();

const CACHE_TTL = 5 * 60 * 1000;
const DUPLICATE_TIMEOUT = 8000;
const MAX_CACHE_SIZE = 200;
const MAX_VOICE_CACHE = 200;

let mconn;
let currentConn;

function resolveBotName(conn) {
  if (conn?.isSubBot) {
    const jid = conn?.user?.jid;
    if (jid) {
      const propio = global.db?.data?.settings?.[jid]?.botName;
      if (propio) return String(propio);
    }
    return 'Luna-Botv6';
  }
  return global.db?.data?.config?.botName || 'Luna-Botv6';
}

function renameStringsDeep(value, apply) {
  if (typeof value === 'string') {
    const next = apply(value);
    return next === value ? value : next;
  }
  if (Array.isArray(value)) {
    let changed = false;
    const out = new Array(value.length);
    for (let i = 0; i < value.length; i++) {
      const item = value[i];
      const next = renameStringsDeep(item, apply);
      if (next !== item) changed = true;
      out[i] = next;
    }
    return changed ? out : value;
  }
  if (value === null || typeof value !== 'object') return value;
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) return value;
  let changed = false;
  const out = {};
  for (const key of Object.keys(value)) {
    const item = value[key];
    const next = renameStringsDeep(item, apply);
    if (next !== item) changed = true;
    out[key] = next;
  }
  return changed ? out : value;
}

global.groupCache = groupCache;
global.translationsCache = translationsCache;
global.getBotName = (conn) => resolveBotName(conn || currentConn);
Object.defineProperty(global, 'BotName', {
  get: () => resolveBotName(currentConn),
  set: (v) => { if (global.db?.data?.config) global.db.data.config.botName = v; },
  configurable: true
});

const isNumber = (x) => typeof x === 'number' && !isNaN(x);
const delay = (ms) => isNumber(ms) && new Promise((resolve) => setTimeout(() => resolve(), ms));

function deepMergeTranslation(base, override) {
  if (Array.isArray(base) || Array.isArray(override)) return override !== undefined ? override : base;
  if (typeof base !== 'object' || base === null) return override !== undefined ? override : base;
  if (typeof override !== 'object' || override === null) return override !== undefined ? override : base;
  const out = { ...base };
  for (const key of Object.keys(override)) {
    out[key] = key in base ? deepMergeTranslation(base[key], override[key]) : override[key];
  }
  return out;
}

async function loadTranslation(idioma) {
  const cached = translationsCache.get(idioma);
  if (cached) return cached;
  let parsed = {};
  let base = {};
  try {
    parsed = JSON.parse(await readFile(`./src/lunaidiomas/${idioma}.json`, 'utf8'));
  } catch (e) {
    parsed = {};
  }
  if (idioma !== 'es') {
    try { base = JSON.parse(await readFile('./src/lunaidiomas/es.json', 'utf8')); } catch (e) { base = {}; }
  }
  const merged = deepMergeTranslation(base, parsed);
  translationsCache.set(idioma, merged);
  return merged;
}

global.loadTranslation = loadTranslation;
global.getIdioma = (m) => {
  if (m?.isGroup) return global.db?.data?.chats?.[m.chat]?.language || global.defaultLenguaje || 'es';
  return global.db?.data?.users?.[m?.sender]?.language || global.defaultLenguaje || 'es';
};

async function loadCustomCommandsOnce(customCommandsDir) {
  if (!fs.existsSync(customCommandsDir)) return;
  if (customCommandsCache.size > 0) return;
  try {
    const files = await fs.promises.readdir(customCommandsDir);
    for (const file of files.filter(f => f.endsWith('.js'))) {
      const filePath = path.join(customCommandsDir, file);
      try {
        const mod = await import(`file://${filePath}?t=${Date.now()}`);
        customCommandsCache.set(file, mod.default || mod);
      } catch (e) {
        console.log(`Error al cargar comando personalizado ${file}: ${e.message}`);
      }
    }
  } catch (e) {}
}

function logError(e, plugin = 'general') {
  console.log(chalk.red(`\n💥 Error en: ${chalk.yellow(plugin)}`));
  console.log(chalk.red(`📄 ${chalk.white(e?.message || e?.toString() || 'Error desconocido')}`));
}

function redactarSecrets(texto) {
  let t = String(texto ?? '');
  const keys = Object.keys(global.APIKeys || {}).filter(k => typeof k === 'string' && k.length >= 8);
  for (const key of keys) {
    try { t = t.split(key).join('#OCULTO#'); } catch {}
  }
  t = t.replace(/(sk-[A-Za-z0-9_-]{16,})/g, '#OCULTO#');
  t = t.replace(/(AIza[0-9A-Za-z_-]{20,})/g, '#OCULTO#');
  t = t.replace(/(gh[pousr]_[A-Za-z0-9]{20,})/g, '#OCULTO#');
  t = t.replace(/("?(?:apiKey|apikey|api_key|token|secret|password|apikey)"?\s*[:=]\s*"?)[A-Za-z0-9_\-]{8,}"?/gi, '$1#OCULTO#');
  t = t.replace(/([A-Za-z]:\\Users\\[^\\\r\n"'<>|]+(?:\\[^\\\r\n"'<>|]*)*)/g, '#RUTA#');
  t = t.replace(/(\/(?:home|root|var|opt|srv)\/[^\r\n"'<>|]{0,140})/g, '#RUTA#');
  return t;
}

const humanDelayCache = new Map();

// Throttle global: espacia TODOS los envíos privados entre sí (no solo por usuario),
// para evitar ráfagas agregadas del bot aunque cada usuario individual esté dentro de su límite.
// Valores de partida, no son límites oficiales de WhatsApp — ajustar si hace falta.
const GLOBAL_MIN_GAP_MS = 400;
const GLOBAL_MAX_GAP_MS = 800;
let nextGlobalSlot = 0;

async function waitGlobalSlot() {
  const jitter = GLOBAL_MIN_GAP_MS + Math.random() * (GLOBAL_MAX_GAP_MS - GLOBAL_MIN_GAP_MS);
  const now = Date.now();
  const scheduledTime = Math.max(now, nextGlobalSlot);
  nextGlobalSlot = scheduledTime + jitter;
  const wait = scheduledTime - now;
  if (wait > 0) {
    await new Promise(resolve => setTimeout(resolve, wait));
  }
}

startCacheCleanupInterval(groupCache, recentMessages, recentParticipantEvents, translationsCache, customCommandsCache, processedVoiceMessages, CACHE_TTL, DUPLICATE_TIMEOUT);

setInterval(() => {
  try {
    limitCache(groupCache, 100);
    limitCache(recentMessages, 200);
    limitCache(recentParticipantEvents, 30);
    limitCache(translationsCache, 12);
    limitCache(humanDelayCache, 500);
    if (processedVoiceMessages.size > MAX_VOICE_CACHE) {
      const toDelete = Array.from(processedVoiceMessages).slice(0, 100);
      toDelete.forEach(id => processedVoiceMessages.delete(id));
    }
    gcIfNeeded('intervalo-60s');
  } catch (e) {}
}, 60000);

export async function handler(chatUpdate) {
  try {
    if (!this?.user?.jid) return;
    if (chatUpdate?.messages?.[0]?.key?.fromMe) {
      const rawPropio = chatUpdate.messages[0]?.message || {};
      const txtPropio = rawPropio.conversation || rawPropio.extendedTextMessage?.text || rawPropio.imageMessage?.caption || rawPropio.videoMessage?.caption || '';
      const prefijo = this?.prefix || global.prefix;
      const esComandoPropio = typeof txtPropio === 'string' && txtPropio.trim() && prefijo?.test?.(txtPropio.trim());
      if (!esComandoPropio) return;
    }
    currentConn = this;
    if (!this._sendMessagePatched) {
      const _origSend = this.sendMessage.bind(this);
      this.sendMessage = async (jid, content, options) => {
        const name = resolveBotName(this) || 'Luna-Botv6';
        if (name && name !== 'Luna-Botv6' && content && typeof content === 'object') {
          const upper = name.toUpperCase();
          const alnum = name.replace(/[^a-zA-Z0-9]/g, '');
          const _applyName = (str) => {
            const urlRe = /^(https?:\/\/|github\.com\/)[^\s]+/i;
            return str.split(/(https?:\/\/[^\s]+|github\.com\/[^\s]+)/g).map(part => {
              if (urlRe.test(part)) return part;
              return part
                .replace(/Luna-Botv6-Project/gi, name)
                .replace(/LUNA BOT MENU/gi, `${upper} MENU`)
                .replace(/LUNA BOT/gi, upper)
                .replace(/Luna IA/g, `${name} IA`)
                .replace(/LUNA IA/gi, `${upper} IA`)
                .replace(/Luna-Botv6/gi, name)
                .replace(/LunaBot/gi, alnum);
            }).join('');
          };
          const renamed = renameStringsDeep(content, _applyName);
          if (renamed !== content) content = renamed;
        }
        
        // Rate limiting para mensajes en privado
        if (jid && !jid.endsWith('@g.us') && !jid.endsWith('@broadcast')) {
          const isOwnerJid = isProtectedOwner(jid, null, this);

          if (!isOwnerJid) {
            const warmupCheck = checkWarmupLimit(jid);
            if (!warmupCheck.allowed) {
              if (warmupCheck.reason === 'per_user') {
                console.log(chalk.red(`[🛡️ ANTI-BAN] Usuario ${jid} spameando en chat privado — protocolo anti-ban activado, usuario bloqueado (${warmupCheck.userSentToday}/${warmupCheck.userCap} mensajes hoy, límite individual)`));
              } else {
                console.log(chalk.red(`[🛡️ ANTI-BAN] Warm-up diario del número agotado (${warmupCheck.sentToday}/${warmupCheck.cap}) — se bloquean mensajes privados a todos hasta mañana`));
              }
              return null;
            }

            const isRegisteredUser = !!global.db?.data?.users?.[jid];

            if (isRegisteredUser) {
              const rateLimitCheck = checkRateLimit(jid);
              if (!rateLimitCheck.allowed) {
                if (rateLimitCheck.reason === 'cooldown') {
                  // Espaciado interno entre partes de una misma respuesta (ej. .play mandando
                  // varios mensajes seguidos): esperar el resto del cooldown y mandar el
                  // contenido real, NO avisarle al usuario ni descartar el mensaje.
                  await new Promise(resolve => setTimeout(resolve, rateLimitCheck.remainingTime * 1000));
                } else {
                  console.log(`[PrivateRateLimit] Mensaje bloqueado para ${jid}: ${rateLimitCheck.reason}`);
                  if (rateLimitCheck.message) {
                    await _origSend(jid, { text: rateLimitCheck.message });
                  }
                  return null;
                }
              }

              const lastDelay = humanDelayCache.get(jid) || 0;
              if (Date.now() - lastDelay > 4000) {
                const humanDelay = 3000 + Math.random() * 4000; // 3-7s con jitter, evita timing robótico
                await new Promise(resolve => setTimeout(resolve, humanDelay));
              }
              humanDelayCache.set(jid, Date.now());
            }

            await waitGlobalSlot();

            const result = await _origSend(jid, content, options);
            if (warmupCheck.inWarmup) recordGlobalMessage(jid);
            if (isRegisteredUser) recordMessage(jid);
            return result;
          }
        }
        
        return _origSend(jid, content, options);
      };
      this._sendMessagePatched = true;
    }
    this.msgqueque = this.msgqueque || [];
    this.uptime = this.uptime || Date.now();
    if (!chatUpdate?.messages?.length) return;

    const connectionTime = Math.min(global.timestamp?.connect?.getTime() || Date.now(), Date.now());
    const TIMESTAMP_TOLERANCE_MS = 30000;
    const validMessages = chatUpdate.messages.filter(msg => {
      const msgTimestamp = (msg.messageTimestamp || 0) * 1000;
      return msgTimestamp >= (connectionTime - TIMESTAMP_TOLERANCE_MS);
    });
    if (validMessages.length === 0) return;
    chatUpdate.messages = validMessages;

    this.pushMessage(chatUpdate.messages).catch(console.error);

    let m = chatUpdate.messages[chatUpdate.messages.length - 1];
    if (!isValidMessage(m)) return;
    if (m.key?.id && isDuplicate(m.key.id, m.key.participant || m.key.remoteJid, extractMessageText(m), recentMessages, DUPLICATE_TIMEOUT, MAX_CACHE_SIZE)) return;

    let { sender, chat } = extractSenderAndChat(m, this);
    if (!sender || !chat) return;

    if (!m.isGroup) recordIncomingMessage(sender);


    const _muteDB = global.db?.data?.mutes || {};
    const _senderNum = sender.replace(/[^0-9]/g, '');
    const _muteEntry = Object.entries(_muteDB).find(([k, v]) => {
      if (!k.startsWith(chat + '_')) return false;
      if (!k.replace(/[^0-9]/g, '').includes(_senderNum)) return false;
      if (v?.until && Date.now() > v.until) return false;
      return true;
    });
    if (_muteEntry) {
      const _isOwner = isProtectedOwner(sender, null, this);
      let _protegidoMute = _isOwner;
      if (!_protegidoMute) {
        try {
          const _gdMute = await getGroupDataForPlugin(this, chat, sender);
          _protegidoMute = _gdMute?.isAdmin === true || esInmune(chat, sender, this, _gdMute?.participants || []);
        } catch {}
      }
      if (!_protegidoMute) {
        const _cachedForDel = global.groupCache?.get(chat);
        const _botJid = this.user?.jid ? this.decodeJid(this.user.jid) : '';
        const _botIsAdmin = _cachedForDel?.data?.participants?.some(p => p.id === _botJid && p.admin) ?? false;
        if (_botIsAdmin) this.sendMessage(chat, { delete: m.key }).catch(() => {});
        if (!global._muteWarnings) global._muteWarnings = new Map();
        const _warnKey = chat + '_' + _senderNum;
        const _now = Date.now();
        const _RESET = 60 * 1000;
        const _SILENT = 3;
        const _MAX = 3;
        let _warnEntry = null;
        for (const [k, v] of global._muteWarnings.entries()) {
          if (k.startsWith(chat + '_') && k.replace(/[^0-9]/g, '') === (chat + _senderNum).replace(/[^0-9]/g, '')) {
            _warnEntry = { key: k, val: v };
            break;
          }
        }
        if (!_warnEntry || _now - _warnEntry.val.lastMsg > _RESET) {
          global._muteWarnings.set(_warnKey, { count: 1, lastMsg: _now });
        } else {
          _warnEntry.val.count++;
          _warnEntry.val.lastMsg = _now;
        }
        const _count = _warnEntry ? _warnEntry.val.count : 1;
        if (_count > _SILENT) {
          const _warnNum = _count - _SILENT;
          const _phone = sender.split('@')[0];
          const _lang = global.db?.data?.chats?.[chat]?.language || global.defaultLenguaje || 'es';
          let _tAnti = {};
          try { _tAnti = JSON.parse(fs.readFileSync('./src/lunaidiomas/' + _lang + '.json', 'utf8'))?.plugins?.anti_mute || {}; } catch {}
          const _w1 = _tAnti.warn1 || '\u{1F507} *@{user} est\u00e1s silenciado en este grupo.*\n\n\u26a0\ufe0f *Primera advertencia* \u2014 Tu mensaje fue eliminado.\n\u{1F4A1} Espera *1 minuto* sin escribir y la advertencia se cancela autom\u00e1ticamente.\nSi segu\u00eds escribiendo recibir\u00e1s m\u00e1s advertencias y ser\u00e1s expulsado.';
          const _w2 = _tAnti.warn2 || '\u{1F507} *@{user} segunda advertencia.*\n\n\u26a0\ufe0f Seguiste escribiendo estando silenciado. Tu mensaje fue eliminado.\n\u2757 *Una advertencia m\u00e1s y ser\u00e1s expulsado del grupo.*';
          const _wk = _tAnti.kick_msg || '\u{1F6AB} *@{user} fue expulsado del grupo.*\n\n\u{1F4CB} *Motivo:* Acumul\u00f3 3 advertencias por enviar mensajes estando silenciado.';
          if (_warnNum === 1) {
            this.sendMessage(chat, { text: _w1.replace('{user}', _phone), mentions: [sender] }).catch(() => {});
          } else if (_warnNum === 2) {
            this.sendMessage(chat, { text: _w2.replace('{user}', _phone), mentions: [sender] }).catch(() => {});
          } else if (_warnNum >= _MAX) {
            for (const [k] of global._muteWarnings.entries()) {
              if (k.startsWith(chat + '_') && k.replace(/[^0-9]/g, '') === (chat + _senderNum).replace(/[^0-9]/g, '')) {
                global._muteWarnings.delete(k); break;
              }
            }
            marcarMotivo(chat, [sender], { tipo: 'mute' });
            this.groupParticipantsUpdate(chat, [sender], 'remove').catch(() => {});
          }
        }
        return;
      }
    }

    m = normalizeMessageText(m);

    if (m.isGroup && m.chat && m.sender) registrarChatUsuario(m.sender, m.chat);

    const globalPrefix = this.prefix || global.prefix;

    const _notaDeVoz = esNotaDeVoz(m);
    let _ttsNotas = false;
    if (_notaDeVoz && String(chat || '').endsWith('@g.us')) {
      try { _ttsNotas = notaDeVozActivada(getConfig(chat)); } catch {}
    }

    if (_notaDeVoz && _ttsNotas) {
      const jid = chat || m.key.remoteJid;
      let datos = null;
      try { datos = await transcribirNotaDeVoz(this, m); } catch (e) { console.error(`[VOICE-TTS] No se pudo leer la nota: ${e.message}`); }
      if (datos?.texto) {
        try {
          const gd = await getGroupDataForPlugin(this, jid, sender);
          const nombre = buscarNombreEnParticipantes(gd?.participants || [], sender) || String(m.pushName || '').trim();
          const _lang = global.db?.data?.chats?.[jid]?.language || global.defaultLenguaje || 'es';
          let _tVoz = {};
          try { _tVoz = JSON.parse(fs.readFileSync('./src/lunaidiomas/' + _lang + '.json', 'utf8'))?.plugins?.voice_tts || {}; } catch {}
          const tarjeta = textoNotaDeVoz({ nombre, texto: datos.texto, textos: _tVoz });
          if (tarjeta) await this.sendMessage(jid, { text: tarjeta }, { quoted: m });
        } catch (e) {
          console.error(`[VOICE-TTS] No se pudo publicar la nota: ${e.message}`);
        }
      } else {
        console.log('[VOICE-TTS] La nota no devolvio texto (audio inaudible o /transcribe sin respuesta)');
      }
      if (isVoiceMessage(m, this)) {
        await handleVoiceMessage(this, m, jid, processedVoiceMessages, datos).catch(e =>
          console.error(`Error en mensaje de voz: ${e.message}`)
        );
      }
      return;
    }

    if (isVoiceMessage(m, this)) {
      const jid = m.key.remoteJid;
      await handleVoiceMessage(this, m, jid, processedVoiceMessages).catch(e =>
        console.error(`Error en mensaje de voz: ${e.message}`)
      );
      return;
    }

      if (!global.db.data) await global.loadDatabase?.();
      if (!global.chatgpt.data) await global.loadChatgptDB?.();

      for (const name in global.plugins) {
        const plugin = global.plugins[name];
        if (!plugin?.before || typeof plugin.before !== 'function') continue;
        try {
          if (!m?.sender) continue;
          const { isOwner } = checkUserPermissions(m, this);
          const stop = await plugin.before.call(this, m, {
            conn: this,
            isOwner,
            isROwner: isOwner,
            chatUpdate
          });
          if (stop) return;
        } catch (e) {}
    }

    try {
      m = smsg(this, m) || m;
      if (!m) return;
      m = normalizarMensaje(m, this) || m;

      global.mconn = m;
      mconn = m;
      m.exp = 0;
      m.money = false;
      m.limit = false;

      if (m.isGroup && sender.includes('@lid')) {
        const _cachedGrp = global.groupCache?.get(chat);
        if (_cachedGrp?.data?.participants) {
          const _lidNum = sender.replace(/[^0-9]/g, '');
          const _match = _cachedGrp.data.participants.find(p => p.lid && p.lid.replace(/[^0-9]/g, '') === _lidNum);
          if (_match?.id) {
            registerLidToJid(sender, _match.id);
            sender = _match.id;
          }
        }
      }

      await ensureBotSettings(this.user.jid);

      try { if (m.isGroup && sender && chat && getConfig(chat)?.inactivos) registrarActividad(chat, sender); } catch {}

      if (!global.chatgpt.data.users[sender]) {
        global.chatgpt.data.users[sender] = [];
      }

      const idioma = (m.isGroup ? global.db.data.chats?.[chat]?.language : global.db.data.users[sender]?.language) || global.defaultLenguaje;
      const _translate = await loadTranslation(idioma);
      const tradutor = _translate.handler?.handler || {};

      if (opts['nyimak'] || (opts['self'] && !m.fromMe && !isProtectedOwner(sender, null, this)) || (opts['pconly'] && m.chat.endsWith('g.us')) || (opts['gconly'] && !m.chat.endsWith('g.us')) || (opts['swonly'] && m.chat !== 'status@broadcast')) return;

      if (m.message?.buttonsResponseMessage?.selectedButtonId) {
        m.text = m.message.buttonsResponseMessage.selectedButtonId;
      } else if (m.message?.templateButtonReplyMessage?.selectedId) {
        m.text = m.message.templateButtonReplyMessage.selectedId;
      } else if (m.message?.listResponseMessage?.singleSelectReply?.selectedRowId) {
        m.text = m.message.listResponseMessage.singleSelectReply.selectedRowId;
      } else if (m.message?.interactiveResponseMessage?.nativeFlowResponseMessage) {
        try {
          const id = JSON.parse(m.message.interactiveResponseMessage.nativeFlowResponseMessage.paramsJson)?.id;
          if (id) m.text = id;
        } catch (e) {}
      } else {
        const isMentioned = m.message?.extendedTextMessage?.contextInfo?.mentionedJid?.includes(this.user.jid);
        const isQuotedMention = m.message?.extendedTextMessage?.contextInfo?.participant === this.user.jid;
        if (isMentioned || isQuotedMention) {
          m.isMentionedBot = true;
        }
      }

      if (typeof m.text !== 'string') m.text = '';

        const { isROwner, isOwner, isSubOwner, isMods, isPrems } = checkUserPermissions(m, this);
        const modoOwner = modoOwnerActivo(this);

      if (opts['queque'] && m.text && !(isMods || isPrems)) {
        const queque = this.msgqueque;
        const time = 1000 * 5;
        const previousID = queque[queque.length - 1];
        queque.push(m.id || m.key.id);
        const _interval = setInterval(function () {
          if (queque.indexOf(previousID) === -1) clearInterval(_interval);
        }, time);
      }

      if (m.isBaileys && !m.message?.audioMessage) return;
      m.exp += Math.ceil(Math.random() * 10);

      const { usedPrefix, sinPrefijoActivo } = parseCommandText(m, globalPrefix, getSinPrefijo);

      const ___dirname = path.join(path.dirname(fileURLToPath(import.meta.url)), './plugins');
      const customCommandsDir = path.join(path.dirname(fileURLToPath(import.meta.url)), './custom-commands');

      const allPlugins = { ...global.plugins };
      await loadCustomCommandsOnce(customCommandsDir);
      const defaultPrefix = this.prefix || global.prefix;
      const defaultPrefixUsed = matchPrefix(m.text, defaultPrefix);
      const parseCache = new Map();

      for (const [file, plugin] of customCommandsCache.entries()) {
        allPlugins[`custom-${file}`] = plugin;
      }

      for (const name in allPlugins) {
        const plugin = allPlugins[name];
        if (!plugin || plugin.disabled) continue;

        if (global.__modogruposBlock?.has?.(m.chat)) {
          if (!isProtectedOwner(m.sender, null, this)) continue;
        }

        const __filename = name.startsWith('custom-')
          ? join(customCommandsDir, name.replace('custom-', ''))
          : join(___dirname, name);

        if (typeof plugin.all === 'function') {
          try {
            await plugin.all.call(this, m, {
              conn: this,
              chatUpdate,
              __dirname: name.startsWith('custom-') ? customCommandsDir : ___dirname,
              __filename
            });
          } catch (e) {
            logError(e, name);
          }
        }

        if (!opts['restrict'] && plugin.tags?.includes('admin')) continue;

        const _prefix = plugin.customPrefix || defaultPrefix;
        const prefixUsed = plugin.customPrefix ? matchPrefix(m.text, _prefix) : defaultPrefixUsed;

        if (typeof plugin.before === 'function') {
          try {
            if (await plugin.before.call(this, m, {
              match: [prefixUsed],
              conn: this,
              participants: [],
              groupMetadata: {},
              user: {},
              bot: {},
              isROwner,
              isOwner,
              isRAdmin: false,
              isAdmin: false,
              isBotAdmin: false,
              isPrems,
              chatUpdate,
              __dirname: name.startsWith('custom-') ? customCommandsDir : ___dirname,
              __filename
            })) continue;
          } catch (e) {}
        }

        if (typeof plugin !== 'function') continue;

        if (sinPrefijoActivo && m.commandSinPrefijo) {
          const cmdSin = m.commandSinPrefijo;
          const matchSin = (
            plugin.command instanceof RegExp
              ? plugin.command.test(cmdSin)
              : Array.isArray(plugin.command)
                ? plugin.command.includes(cmdSin)
                : typeof plugin.command === 'string'
                  ? plugin.command === cmdSin
                  : false
          );

          if (matchSin) {
            if (!puedeUsarBot(modoOwner, { isOwner, isROwner, isSubOwner })) continue;
            m.plugin = name;
            if (this?.isSubBot && bloqueadoEnSubbot(cmdSin)) {
              m.reply(textoBloqueoSubbot());
              continue;
            }
            if (!isROwner && estaBloqueado(getConfig(m.chat)?.comandosOff, name)) {
              m.reply(tradutor.comando_off || '🚫 Ese comando está desactivado en este chat.');
              continue;
            }
            updateLastCommand({ text: m.text, plugin: m.plugin, sender: m.sender, pushname: m.pushName || m.pushname || null, chat: m.chat });
            const extra = {
              match: null,
              usedPrefix: '',
              noPrefix: m.text,
              args: m.argsSinPrefijo,
              command: cmdSin,
              text: m.textoSinPrefijo,
              conn: this,
              participants: [],
              groupMetadata: {},
              isROwner,
              isOwner,
              isSubOwner,
              isAdmin: false,
              isBotAdmin: false,
              isPrems,
              chatUpdate,
              __dirname: name.startsWith('custom-') ? customCommandsDir : ___dirname,
              __filename
            };
            global.__ecoOrigen = { plugin: name, at: Date.now() };
            registrarUsoComando(m.chat, m.sender, name, this);
            try {
              await plugin.call(this, m, extra);
            } catch (e) {
              m.error = e;
              logError(e, name);
            }
            break;
          }
        }

        if (prefixUsed) {
          let parsed = parseCache.get(prefixUsed);
          if (!parsed) {
            parsed = parseCommandWithPrefix(m.text, prefixUsed);
            parseCache.set(prefixUsed, parsed);
          }
          const { command, args, _args, text, noPrefix } = parsed;

          const fail = plugin.fail || global.dfail;
          const isAccept = checkCommandAcceptance(plugin, command);

          if (!isAccept) continue;

          if (!puedeUsarBot(modoOwner, { isOwner, isROwner, isSubOwner })) continue;

          if (this?.isSubBot && bloqueadoEnSubbot(command)) {
            m.reply(textoBloqueoSubbot());
            continue;
          }

          m.plugin = name;
          updateLastCommand({ text: m.text, plugin: m.plugin, sender: m.sender, pushname: m.pushName || m.pushname || null, chat: m.chat });
          global._lastCmd = command;
          if (this.user?.jid) {
            if (!global._presenceCooldown) global._presenceCooldown = new Map();
            const _lastPresence = global._presenceCooldown.get(m.chat) || 0;
            if (Date.now() - _lastPresence > 8000) {
              global._presenceCooldown.set(m.chat, Date.now());
              this.sendPresenceUpdate('composing', m.chat).catch(() => {});
            }
          }
          const chat = getConfig(m.chat);
          const _susurroActivo = !!m.isGroup && chat?.susurro === true;
          const user = global.db.data.users[m.sender] || {};
          const botSpam = global.db.data.settings[this.user.jid] || {};

          if (chat?.juegos === false && esPluginJuego(name, plugin)) {
            m.reply(tradutor.juegos_off || '🎮 Los juegos están desactivados en este chat.');
            continue;
          }
          if (chat?.rpg === false && esPluginRpg(name, plugin)) {
            m.reply(tradutor.rpg_off || '🐉 El RPG está desactivado en este chat.');
            continue;
          }
          if (chat?.antimencion === true && esMencionMasiva(name)) {
            m.reply(tradutor.antimencion_off || '🔕 Las menciones masivas de juegos están desactivadas en este chat.');
            continue;
          }
          if (!isROwner && estaBloqueado(chat?.comandosOff, name)) {
            m.reply(tradutor.comando_off || '🚫 Ese comando está desactivado en este chat.');
            continue;
          }

          if (chat?.isBanned && !isROwner && !['owner-unbanchat.js', 'info-creator.js', 'fix-esperando_mensaje.js'].includes(name)) {
            if (plugin.rowner || plugin.owner || plugin.subowner) (plugin.fail || global.dfail)(plugin.rowner ? 'rowner' : (plugin.owner ? 'owner' : 'subowner'), m, this);
            continue;
          }

          if (user?.banned && !isROwner) {
            user.bannedMessageCount = user.bannedMessageCount || 0;
            if (user.bannedMessageCount < 3) {
              const messageNumber = user.bannedMessageCount + 1;
              const messageText = `${tradutor.texto1?.[0]}\n${tradutor.texto1?.[1]} ${messageNumber}/3\n${user.bannedReason ? `${tradutor.texto1?.[2]}: ${user.bannedReason}` : `${tradutor.texto1?.[3]}`}\n${tradutor.texto1?.[4]}`.trim();
              m.reply(messageText);
              user.bannedMessageCount++;
            } else if (user.bannedMessageCount === 3) {
              user.bannedMessageSent = true;
            }
            continue;
          }

          if (botSpam?.antispam && user?.lastCommandTime && (Date.now() - user.lastCommandTime) < 5000 && !isROwner) {
            user.commandCount = (user.commandCount || 0) + 1;
            if (user.commandCount >= 2) {
              const remainingTime = Math.ceil((user.lastCommandTime + 5000 - Date.now()) / 1000);
              if (remainingTime > 0) {
                m.reply(`*[⏱️]* _${remainingTime}s_ ${tradutor.antispam || ''}`);
                continue;
              } else {
                user.commandCount = 0;
              }
            }
          } else {
            user.lastCommandTime = Date.now();
            user.commandCount = 1;
          }

          let _isAdmin = false, _isBotAdmin = false, _isRAdmin = false, _groupDataResolved = false;

          if (m.isGroup && chat?.modoadmin && !isOwner && !isROwner) {
            let userIsAdmin = false;
            try {
              const groupData = await getGroupDataForPlugin(this, m.chat, m.sender);
              userIsAdmin        = groupData.isAdmin;
              _isAdmin           = groupData.isAdmin;
              _isBotAdmin        = groupData.isBotAdmin;
              _isRAdmin          = resolveIsSuperAdmin(m.sender, groupData);
              _groupDataResolved = true;
            } catch (e) {}
            if (!userIsAdmin) continue;
          }

          if (plugin.rowner && !isROwner) { fail('rowner', m, this); continue; }
          if (plugin.owner && !isOwner) { fail('owner', m, this); continue; }
          if (plugin.subowner && !isROwner && !(isSubOwner && tienePoder(plugin.subowner))) { fail('subowner', m, this); continue; }
          if (plugin.mods && !isMods) { fail('mods', m, this); continue; }
          if (plugin.premium && !isPrems) { fail('premium', m, this); continue; }
          if (plugin.group && !m.isGroup) { fail('group', m, this); continue; }
          if (plugin.private && m.isGroup && !(plugin.susurro && _susurroActivo)) { fail('private', m, this); continue; }
          if (plugin.register && !user?.registered) { fail('unreg', m, this); continue; }

          if ((plugin.botAdmin || plugin.admin) && m.isGroup && !_groupDataResolved) {
            try {
              const _gd = await getGroupDataForPlugin(this, m.chat, m.sender);
              _isAdmin           = _gd.isAdmin;
              _isBotAdmin        = _gd.isBotAdmin;
              _groupDataResolved = true;
            } catch (e) {}
          }
          if (plugin.botAdmin && m.isGroup && !_isBotAdmin) { fail('botAdmin', m, this); continue; }
          if (plugin.admin && m.isGroup && !_isAdmin) { fail('admin', m, this); continue; }

          if (plugin.ownerProtect) {
            const _shouldProtect = typeof plugin.ownerProtect === 'function'
              ? plugin.ownerProtect(command)
              : true;
            if (_shouldProtect) {
              const _guardTarget = m.mentionedJid?.[0] || m.quoted?.sender || null;
              if (_guardTarget) {
                let _guardParticipants = [];
                if (m.isGroup) {
                  _guardParticipants = global.groupCache?.get(m.chat)?.data?.participants || [];
                  if (!_guardParticipants.length) {
                    try {
                      const _gd = await getGroupDataForPlugin(this, m.chat, m.sender);
                      _guardParticipants = _gd?.participants || [];
                    } catch (e) {}
                  }
                }
                const { jid: _gJid, phoneNumber: _gPhone } = resolveTargetForOwnerCheck(_guardTarget, _guardParticipants);
                const _rolProt = rolProtegido(_gJid, _gPhone, this);
                if (_rolProt) {
                  const _actorEsOwner = isROwner || isOwner;
                  if (!(_actorEsOwner && _rolProt === 'subowner')) {
                    m.reply(_rolProt === 'subowner' ? '🤝 Ese es un subowner, no puedo hacer eso 😅' : '🛡️ Ese es el owner, no puedo hacer eso 😅');
                    continue;
                  }
                }
              }
            }
          }

          m.isCommand = true;
          const xp = 'exp' in plugin ? parseInt(plugin.exp) : 17;
          if (xp > 200) {
            m.reply(tradutor.trampa || '');
          } else {
            m.exp += xp;
          }

          if (!isPrems && plugin.limit && global.db.data.users[m.sender]?.limit < plugin.limit) {
            m.reply(`${tradutor.texto2} _${this.prefix}buyall_`);
            continue;
          }
          if (plugin.level > user?.level) {
            m.reply(`${tradutor.texto3?.[0]} ${plugin.level} ${tradutor.texto3?.[1]} ${user?.level || 0}, ${tradutor.texto3?.[2]} ${this.prefix}lvl ${tradutor.texto3?.[3]}`);
            continue;
          }

          if (m.isGroup && !_groupDataResolved) {
            try {
              const _gd = await getGroupDataForPlugin(this, m.chat, m.sender);
              _isAdmin    = _gd.isAdmin;
              _isBotAdmin = _gd.isBotAdmin;
              _isRAdmin   = resolveIsSuperAdmin(m.sender, _gd);
            } catch (e) {}
          }

          const extra = {
            match: [prefixUsed],
            usedPrefix: prefixUsed,
            noPrefix,
            _args,
            args,
            command,
            text,
            conn: this,
            participants: [],
            groupMetadata: {},
            user,
            bot: {},
            isROwner,
            isOwner,
            isSubOwner,
            isRAdmin: _isRAdmin,
            isAdmin: _isAdmin,
            isBotAdmin: _isBotAdmin,
            isPrems,
            chatUpdate,
            __dirname: name.startsWith('custom-') ? customCommandsDir : ___dirname,
            __filename
          };

          global.__ecoOrigen = { plugin: name, at: Date.now() };
          const ejecutarPlugin = async () => {
            try {
              registrarUsoComando(m.chat, m.sender, name, this);
              await plugin.call(this, m, extra);
              if (!isPrems) {
                m.limit = m.limit || plugin.limit || false;
              }
            } catch (e) {
              m.error = e;
              logError(e, m?.plugin || 'handler');
              if (e) {
                let text = redactarSecrets(format(e));
                if (text && text.trim()) await m.reply(text).catch(() => {});
              }
            } finally {
              if (typeof plugin.after === 'function') {
                try {
                  await plugin.after.call(this, m, extra);
                } catch (e) {
                  logError(e, m?.plugin || 'handler');
                }
              }
              if (m.limit) {
                m.reply(`${tradutor.texto4?.[0]} ${m.limit} ${tradutor.texto4?.[1]}`);
              }
              gcIfNeeded(m?.plugin || 'plugin');
            }
          };
          if (m.isGroup && plugin.susurro && _susurroActivo) {
            await ejecutarEnSusurro({ chat: m.chat, destino: m.sender }, ejecutarPlugin);
          } else {
            await ejecutarPlugin();
          }
          break;
        }
      }
    } catch (e) {
      logError(e, m?.plugin || 'handler');
    } finally {
      if (opts['queque'] && m?.text) {
        const quequeIndex = this.msgqueque.indexOf(m.id || m.key?.id);
        if (quequeIndex !== -1) {
          this.msgqueque.splice(quequeIndex, 1);
        }
      }

      try {
        if (m?.sender) {
          const user = getUserStats(m.sender);
          if (m.exp) addExp(m.sender, m.exp);
          if (typeof m.limit === 'number') {
            user.limit = (user.limit ?? 10) - m.limit;
            setUserStats(m.sender, user);
          }
        }

        if (m?.plugin) {
          const stats = global.db.data.stats ?? {};
          const now = Date.now();
          if (!(m.plugin in stats)) {
            stats[m.plugin] = { total: 0, success: 0, last: 0, lastSuccess: 0 };
          }
          const stat = stats[m.plugin];
          stat.total = (stat.total ?? 0) + 1;
          stat.last = now;
          if (m.error == null) {
            stat.success = (stat.success ?? 0) + 1;
            stat.lastSuccess = now;
          }
          global.db.data.stats = stats;
        }
      } catch (e) {}

      try {
        const settingsREAD = global.db.data?.settings?.[this.user?.jid] || {};
        if (opts['autoread'] || settingsREAD?.autoread2) {
          if (m?.key) this.readMessages([m.key]).catch(() => {});
        }
      } catch (e) {}

      m = null;
      currentConn = null;
    }
  } catch (e) {
    logError(e, 'main_handler');
  }
}

export async function participantsUpdate({ id, participants, action, author, authorPn }) {
  try {
    if (action === 'add' && id && Array.isArray(participants)) {
      try {
        if (getConfig(id)?.inactivos) {
          for (const p of participants) sembrarIngreso(id, typeof p === 'string' ? p : (p?.id || p?.lid));
        }
      } catch {}
    }
    const conn = currentConn || mconn?.conn || mconn;
    if (!conn?.user?.jid) return;
    try { invalidateGroupCount(); } catch {}

    if (global.groupCache?.has(id)) {
      const cached = global.groupCache.get(id);
      if (cached?.data?.participants) {
        global.groupCache.set(id, {
          data: { ...cached.data, participants: mezclarParticipantes(cached.data.participants, action, participants) },
          timestamp: Date.now()
        });
      }
    }
    try { guardarDesdeCache(id); } catch {}

    const idioma = global?.db?.data?.chats[id]?.language || global.defaultLenguaje;
    const _translate = await loadTranslation(idioma);
    const tradutor = _translate?.handler?.participantsUpdate ?? {};

    await handleParticipantsUpdate(
      conn,
      id,
      participants,
      action,
      global.loadDatabase,
      getConfig,
      global.db,
      idioma,
      tradutor,
      opts,
      groupCache,
      author,
      authorPn
    );
  } catch (e) {}
}

export async function callUpdate(callUpdate) {
  try {
    const conn = currentConn || mconn?.conn;
    if (!conn) return;
    const isAnticall = global?.db?.data?.settings[conn?.user?.jid]?.antiCall;

    for (const nk of callUpdate) {
      try {
        if (!nk.isGroup && nk.status === 'offer') {
          if (!isAnticall) continue;
          const idioma = global?.db?.data?.users[nk.from]?.language || global.defaultLenguaje;
          const _translate = await loadTranslation(idioma);
          const tradutor = _translate?.handler?.callUpdate || {};
          const tipoLlamada = nk.isVideo ? tradutor.video : tradutor.voz;
          const msg = `Hola *@${nk.from.split('@')[0]}*, ${tipoLlamada} ${tradutor.texto1}`;
          await conn.reply(nk.from, msg, false, { mentions: [nk.from] });
          await conn.updateBlockStatus(nk.from, 'block');
        }

        if (nk.isGroup && nk.status === 'offer') {
          const datos = datosLlamada(nk);
          if (!datos?.autorJid) continue;
          const autor = datos.autorJid;
          let esDuenio = false;
          try { esDuenio = isProtectedOwner(autor, datos.autorNumero, conn); } catch {}
          let grupo = null;
          let participante = null;
          for (const chatId of getConfigChatIds()) {
            if (!String(chatId).includes('@g.us')) continue;
            let cfg;
            try { cfg = getConfig(chatId); } catch { continue; }
            if (!cfg?.grupcall) continue;
            let gd;
            try { gd = await getGroupDataForPlugin(conn, chatId, autor); } catch { continue; }
            if (!gd?.isBotAdmin) continue;
            const encontrado = participanteEsAutor(gd?.participants, autor, datos.autorNumero);
            if (!encontrado) continue;
            if (!esDuenio && esProtegido(encontrado, conn, gd?.isAdmin)) continue;
            if (!esDuenio && esInmune(chatId, encontrado, conn, gd?.participants)) continue;
            grupo = chatId;
            participante = encontrado;
            break;
          }
          if (!grupo) continue;
          const numero = datos.autorNumero || soloDigitos(participante?.id) || 'desconocido';
          const mencion = jidDeMencion(participante, `${numero}@s.whatsapp.net`);
          if (esDuenio) {
            try {
              await conn.sendMessage(grupo, {
                text: `💖 *LLAMADA DE GRUPO*\n\n👤 *Usuario:* @${numero}\n📞 *Tipo:* ${datos.tipo}\n👑 *Las anti llamadas están activadas en este grupo, pero no te elimino porque sos mi dueñ@.* 💖`,
                mentions: [mencion]
              });
            } catch {}
            continue;
          }
          try { await conn.rejectCall(nk.id, autor); } catch {}
          const objetivo = jidParaExpulsar(participante, autor);
          let expulsado = false;
          try {
            marcarMotivo(grupo, [objetivo], { tipo: 'grupcall' });
            await conn.groupParticipantsUpdate(grupo, [objetivo], 'remove');
            expulsado = true;
          } catch {}
          if (expulsado) {
            registrarEliminado({
              chatId: grupo,
              jid: objetivo,
              lid: participante?.lid,
              numero,
              nombre: '',
              motivo: `llamada de grupo (${datos.tipo || 'voz'})`,
              origen: 'grupcall',
              autor: 'bot',
              autorNombre: 'Anti llamadas'
            });
          }
          try {
            await conn.sendMessage(grupo, {
              text: `📵 *LLAMADA DE GRUPO BLOQUEADA*\n\n👤 *Usuario:* @${numero}\n📞 *Tipo:* ${datos.tipo}\n${expulsado ? '✅ *Expulsado del grupo.*' : '⚠️ *No pude expulsarlo, avisen a un admin.*'}`,
              mentions: [mencion]
            });
          } catch {}
        }
      } catch (e) {}
    }
  } catch (e) {}
}

const ANTIDELETE_TTL = 60_000;
const _antideleteSeen = new Map();

function _antideleteDedupe(id) {
  if (!id) return false;
  const now = Date.now();
  const prev = _antideleteSeen.get(id);
  if (prev && (now - prev) < ANTIDELETE_TTL) return true;
  _antideleteSeen.set(id, now);
  if (_antideleteSeen.size > 500) {
    const first = _antideleteSeen.keys().next().value;
    _antideleteSeen.delete(first);
  }
  return false;
}

function _antideleteType(msg) {
  const m = msg?.message || {};
  if (m.conversation || m.extendedTextMessage?.text) return { tipo: 'Texto', texto: m.conversation || m.extendedTextMessage.text, media: false };
  if (m.imageMessage) return { tipo: 'Imagen', texto: m.imageMessage.caption || '(sin caption)', media: true };
  if (m.videoMessage) return { tipo: 'Video', texto: m.videoMessage.caption || '(sin caption)', media: true };
  if (m.audioMessage) return { tipo: 'Audio', texto: `(nota de voz, ${(m.audioMessage.seconds || 0)}s)`, media: true };
  if (m.stickerMessage) return { tipo: 'Sticker', texto: '(sticker)', media: true };
  if (m.documentMessage) return { tipo: 'Documento', texto: m.documentMessage.fileName || m.documentMessage.title || '(archivo)', media: true };
  if (m.locationMessage) return { tipo: 'Ubicacion', texto: `${m.locationMessage.degreesLatitude}, ${m.locationMessage.degreesLongitude}`, media: false };
  if (m.contactMessage || m.contactsArrayMessage) return { tipo: 'Contacto', texto: m.contactMessage?.displayName || '(contacto)', media: false };
  if (m.pollCreationMessage) return { tipo: 'Encuesta', texto: m.pollCreationMessage.name || '(encuesta)', media: false };
  return { tipo: 'Otro', texto: '(contenido no textual)', media: false };
}

async function antideleteOne(conn, key) {
  try {
    if (!key?.id) return;
    if (key.fromMe) return;
    if (_antideleteDedupe(key.id)) return;
    const deleter = key.participant || key.remoteJid;
    try { if (deleter && isProtectedOwner(deleter, null, conn)) return; } catch {}
    if (!conn || !global.db) return;
    let msg = null;
    try { msg = conn.serializeM(conn.loadMessage(key.id)); } catch {}
    if (!msg?.chat || !msg?.isGroup) return;
    let cfg = null;
    try { cfg = getConfig(msg.chat); } catch {}
    const chatDb = global.db?.data?.chats?.[msg.chat] || {};
    const enabled = cfg?.antidelete ?? chatDb?.antidelete;
    if (!enabled) return;
    const now = new Date();
    const hora = now.toLocaleTimeString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', hour: '2-digit', minute: '2-digit', hour12: false });
    const fecha = now.toLocaleDateString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', day: '2-digit', month: '2-digit', year: 'numeric' });
    const { tipo, texto, media } = _antideleteType(msg);
    let senderTag = deleter || 'desconocido';
    try { senderTag = '@' + String(conn.decodeJid(deleter)).split('@')[0]; } catch { try { senderTag = '@' + String(deleter).split('@')[0]; } catch {} }
    const linea = '━━━━━━━━━━━━━━━━━━━━━━━━';
    const aviso = decorarAviso(`${linea}\n🗑️ El usuario eliminó un mensaje\n${linea}\n👤 Usuario: ${senderTag}\n📅 Fecha: ${fecha}\n⏰ Hora (ARG): ${hora}\n📁 Tipo de mensaje: ${tipo}\n💬 Contenido: ${texto}`);
    try { await conn.sendMessage(msg.chat, { text: aviso, mentions: [conn.decodeJid(deleter)] }); } catch {}
    if (media) { try { await conn.copyNForward(msg.chat, msg); } catch {} }
  } catch {}
}

export async function deleteUpdate(message) {
  try {
    const keys = message?.keys || [];
    if (!keys.length) return;
    const conn = currentConn || mconn?.conn;
    for (const k of keys) await antideleteOne(conn, k);
  } catch {}
}

export async function messageUpdateUpdate(updates) {
  try {
    const conn = currentConn || mconn?.conn;
    const list = Array.isArray(updates) ? updates : [updates];
    for (const u of list) {
      try {
        if (u?.update?.message === null && u?.update?.messageStubType === WAMessageStubType.REVOKE) {
          await antideleteOne(conn, u.key);
        }
      } catch {}
    }
  } catch {}
}

global.dfail = async (type, m, conn) => {
  try {
    const idioma = global.db.data.users[m.sender]?.language || global.defaultLenguaje;
    const _translate = await loadTranslation(idioma);
    const tradutor = _translate.handler?.dfail || {};

    if (type === 'owner' || type === 'rowner') {
      try {
        const owners = listSystemOwners().filter((o) => o.numero);
        if (owners.length) {
          const primero = owners[0];
          const resto = owners.slice(1).map((o) => o.nombre || o.numero).filter(Boolean);
          let texto = String(tradutor.owner_denial || '🚫 Este comando solo está disponible para @{owner}').replace('{owner}', primero.numero);
          if (resto.length) texto += '\n' + String(tradutor.owner_denial_mas || '👑 También son dueños: {nombres}').replace('{nombres}', resto.join(', '));
          await conn.reply(m.chat, texto, m, { mentions: [primero.numero + '@s.whatsapp.net'] }).catch(() => {});
          return;
        }
      } catch {}
    }

    const msg = {
      rowner: tradutor.texto1,
      owner: tradutor.texto2,
      subowner: tradutor.subowner || tradutor.texto2,
      mods: tradutor.texto3,
      premium: tradutor.texto4,
      group: tradutor.texto5,
      private: tradutor.texto6,
      admin: tradutor.texto7,
      botAdmin: tradutor.texto8,
      unreg: tradutor.texto9,
      restrict: tradutor.texto10
    }[type];

    if (msg) {
      const aa = { quoted: m, userJid: conn.user.jid };
      const prep = generateWAMessageFromContent(m.chat, { extendedTextMessage: { text: msg, contextInfo: { externalAdReply: { title: tradutor.texto11?.[0], body: tradutor.texto11?.[1], thumbnail: global.imagen1, sourceUrl: tradutor.texto11?.[2] } } } }, aa);
      await conn.relayMessage(m.chat, prep.message, { messageId: prep.key.id }).catch(() => {});
    }
  } catch (e) {}
};

const file = global.__filename(import.meta.url, true);
watchFile(file, async () => {
  unwatchFile(file);
  console.log(chalk.redBright('Actualización en handler.js'));
  if (global.reloadHandler) {
    const result = await global.reloadHandler().catch(() => {});
    if (result) console.log(result);
  }

  if (global.conns?.length > 0) {
    const users = [...new Set(global.conns.filter((conn) => conn?.user && conn?.ws?.socket?.readyState !== ws.CLOSED))];
    for (const userr of users) {
      userr.subreloadHandler?.(false).catch(() => {});
    }
  }
});

if (!global._errorHandlersRegistered) {
  global._errorHandlersRegistered = true;

  process.on('unhandledRejection', (reason) => {
    const msg = reason?.message || reason?.toString() || 'Error desconocido';
    if (msg.includes('Unsupported state') || msg.includes('unable to authenticate')) return;
    if (msg.includes('presence') || msg.includes('sending presence') || msg.includes('enviando presencia')) {
      console.log(chalk.yellow('⚠️ BOT BANEADO - Elimina "MysticSession" y vuelve a vincular'));
      return;
    }
    if (msg.includes('Connection') || msg.includes('Conexión') || msg.includes('WebSocket')) {
      console.log(chalk.yellow('⚠️ Error de conexión - Verifica tu internet'));
      return;
    }
    console.log(chalk.red(`🛠️ ERROR: ${msg}`));
  });

  process.on('uncaughtException', (err) => {
    const msg = err?.message || err?.toString() || 'Error desconocido';
    if (msg.includes('Unsupported state') || msg.includes('unable to authenticate')) return;
    if (msg.includes('authenticate') || msg.includes('autenticación') || msg.includes('QR')) {
      console.log(chalk.yellow('⚠️ Error de autenticación - Elimina "MysticSession" y reinicia'));
      return;
    }
    if (msg.includes('ECONNRESET') || msg.includes('ETIMEDOUT') || msg.includes('ENOTFOUND')) {
      console.log(chalk.yellow('⚠️ Error de red - Verifica tu conexión'));
      return;
    }
    console.log(chalk.red(`⚠️ EXCEPCIÓN CRÍTICA: ${msg}`));
  });
}
