"use strict";
process.env['NODE_TLS_REJECT_UNAUTHORIZED'] = '1';

const _origConsoleInfo = console.info.bind(console);
const _origConsoleWarn = console.warn.bind(console);
const SIGNAL_SESSION_NOISE = /Closing session|Opening session|Session already closed|Removing old closed session|Migrating session to/;

console.info = (...args) => {
  if (typeof args[0] === 'string' && SIGNAL_SESSION_NOISE.test(args[0])) return;
  _origConsoleInfo(...args);
};
console.warn = (...args) => {
  if (typeof args[0] === 'string' && SIGNAL_SESSION_NOISE.test(args[0])) return;
  _origConsoleWarn(...args);
};

import { instalarGuardiaConfig } from './lib/funcion/git-repair.js';

instalarGuardiaConfig();

import './config.js';
import './api.js';
import { createRequire } from 'module';
import path, { join } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { platform } from 'process';
import { readdirSync, statSync, unlinkSync, existsSync, readFileSync, watch } from 'fs';
import yargs from 'yargs';
import fs from 'fs';
import { readdir, unlink, stat } from 'fs/promises';
import { spawn, fork } from 'child_process';
import * as childProcessMod from 'child_process';
import * as os from 'os';
import * as util from 'util';
import * as crypto from 'crypto';
import lodash from 'lodash';
import chalk from 'chalk';
import syntaxerror from 'syntax-error';
import { format } from 'util';
import Pino from 'pino';
import { isJidBroadcast } from '@whiskeysockets/baileys';
import { makeWASocket, protoType, serialize } from './src/libraries/simple.js';
import { invalidateGroupCount } from './src/libraries/print.js';
import { Low, JSONFile } from 'lowdb';
import store from './src/libraries/store.js';
const { DisconnectReason, useMultiFileAuthState, fetchLatestBaileysVersion, fetchLatestWaWebVersion, makeCacheableSignalKeyStore, jidNormalizedUser } = await import("@whiskeysockets/baileys");
import qrcode from 'qrcode-terminal';
const PHONENUMBER_MCC = { '1': 'US/CA', '7': 'RU', '20': 'EG', '27': 'ZA', '30': 'GR', '31': 'NL', '32': 'BE', '33': 'FR', '34': 'ES', '36': 'HU', '39': 'IT', '40': 'RO', '41': 'CH', '43': 'AT', '44': 'GB', '45': 'DK', '46': 'SE', '47': 'NO', '48': 'PL', '49': 'DE', '51': 'PE', '52': 'MX', '521': 'MX', '53': 'CU', '54': 'AR', '55': 'BR', '56': 'CL', '57': 'CO', '58': 'VE', '60': 'MY', '61': 'AU', '62': 'ID', '63': 'PH', '64': 'NZ', '65': 'SG', '66': 'TH', '81': 'JP', '82': 'KR', '84': 'VN', '86': 'CN', '90': 'TR', '91': 'IN', '92': 'PK', '93': 'AF', '94': 'LK', '95': 'MM', '98': 'IR', '212': 'MA', '213': 'DZ', '216': 'TN', '218': 'LY', '220': 'GM', '221': 'SN', '222': 'MR', '223': 'ML', '224': 'GN', '225': 'CI', '226': 'BF', '227': 'NE', '228': 'TG', '229': 'BJ', '230': 'MU', '231': 'LR', '232': 'SL', '233': 'GH', '234': 'NG', '235': 'TD', '236': 'CF', '237': 'CM', '238': 'CV', '239': 'ST', '240': 'GQ', '241': 'GA', '242': 'CG', '243': 'CD', '244': 'AO', '245': 'GW', '246': 'IO', '247': 'AC', '248': 'SC', '249': 'SD', '250': 'RW', '251': 'ET', '252': 'SO', '253': 'DJ', '254': 'KE', '255': 'TZ', '256': 'UG', '257': 'BI', '258': 'MZ', '260': 'ZM', '261': 'MG', '262': 'RE', '263': 'ZW', '264': 'NA', '265': 'MW', '266': 'LS', '267': 'BW', '268': 'SZ', '269': 'KM', '290': 'SH', '291': 'ER', '297': 'AW', '298': 'FO', '299': 'GL', '350': 'GI', '351': 'PT', '352': 'LU', '353': 'IE', '354': 'IS', '355': 'AL', '356': 'MT', '357': 'CY', '358': 'FI', '359': 'BG', '370': 'LT', '371': 'LV', '372': 'EE', '373': 'MD', '374': 'AM', '375': 'BY', '376': 'AD', '377': 'MC', '378': 'SM', '380': 'UA', '381': 'RS', '382': 'ME', '385': 'HR', '386': 'SI', '387': 'BA', '389': 'MK', '420': 'CZ', '421': 'SK', '423': 'LI', '500': 'FK', '501': 'BZ', '502': 'GT', '503': 'SV', '504': 'HN', '505': 'NI', '506': 'CR', '507': 'PA', '509': 'HT', '591': 'BO', '592': 'GY', '593': 'EC', '595': 'PY', '597': 'SR', '598': 'UY', '670': 'TL', '673': 'BN', '674': 'NR', '675': 'PG', '676': 'TO', '677': 'SB', '678': 'VU', '679': 'FJ', '680': 'PW', '682': 'CK', '685': 'WS', '686': 'KI', '687': 'NC', '688': 'TV', '689': 'PF', '691': 'FM', '692': 'MH', '850': 'KP', '852': 'HK', '853': 'MO', '855': 'KH', '856': 'LA', '880': 'BD', '886': 'TW', '960': 'MV', '961': 'LB', '962': 'JO', '963': 'SY', '964': 'IQ', '965': 'KW', '966': 'SA', '967': 'YE', '968': 'OM', '970': 'PS', '971': 'AE', '972': 'IL', '973': 'BH', '974': 'QA', '975': 'BT', '976': 'MN', '977': 'NP', '992': 'TJ', '993': 'TM', '994': 'AZ', '995': 'GE', '996': 'KG', '998': 'UZ' };
import readline from 'readline';
import NodeCache from 'node-cache';
import { restaurarConfiguraciones } from './lib/funcConfig.js';
import { getOwnerFunction } from './lib/owner-funciones.js';
import { isCleanerEnabled } from './lib/cleaner-config.js';
import { startAutoCleanService, startGroupCleanService } from './auto-cleaner.js';
import { privacyConfig, cleanOldUserData, secureLogger } from './privacy-config.js';
import mentionListener from './plugins/game-ialuna.js';
import { startBirthdayChecker } from './plugins/cumple.js';
import { startInactivosChecker } from './plugins/admin-inactivos.js';
import { manejarEventosGrupo } from './lib/funcion/eventos-grupo.js';
import { manejarStatusSniffer } from './lib/funcion/status-sniffer.js';
import { manejarCanalRelay } from './lib/funcion/canal-relay.js';
import { manejarPhraseTriggers } from './lib/funcion/phrase-triggers.js';
import { buttonActions } from './lib/funcion/button-actions.js';
import { esBotIgnorado, MARCA_LUNA } from './lib/funcion/botsIgnorados.js';
import { etiquetaUsuarioParaLog, etiquetaChatParaLog } from './lib/funcion/lid-resolver.js';
import { guardarDesdeCache, leerEstado } from './lib/funcion/grupo-estado.js';
import { manejarMarcaLuna, manejarRespuestaBoton, obtenerBotonId, BOTON_VERIFICAR, tieneDesafioPendiente, estaDesafiadoAqui } from './lib/funcion/verificacionBots.js';
import { installUsersProxy } from './lib/funcion/databaseManager.js';
import { updateConnectionState, reportBan } from './logBans.js';
import { planPlugins } from './lib/funcion/lazyPlugins.js';

const { chain } = lodash;
const PORT = process.env.PORT || process.env.SERVER_PORT || 3000;
let stopped = 'close';
let pairingTimeout = null;
let pairingStartTime = null;
const PAIRING_TIMEOUT_DURATION = 120000;

protoType();
serialize();

const msgRetryCounterMap = new Map();




const RESTART_HISTORY_PATH = './database/reconnect-restart-history.json';
const RESTART_WINDOW_MS = 3600000; 
const RESTART_THRESHOLD = 3; 
const RESTART_COOLDOWN_MS = 1800000; 
const BAD_SESSION_MARKER_PATH = './database/ultimo-500.json';

function leerUltimo500() {
  try {
    if (!fs.existsSync(BAD_SESSION_MARKER_PATH)) return 0;
    const data = JSON.parse(fs.readFileSync(BAD_SESSION_MARKER_PATH, 'utf8'));
    return typeof data?.cuando === 'number' ? data.cuando : 0;
  } catch (e) {
    return 0;
  }
}

function marcar500() {
  try {
    fs.mkdirSync('./database', { recursive: true });
    fs.writeFileSync(BAD_SESSION_MARKER_PATH, JSON.stringify({ cuando: Date.now() }));
  } catch (e) {}
}

function limpiarMarca500() {
  try {
    if (fs.existsSync(BAD_SESSION_MARKER_PATH)) fs.unlinkSync(BAD_SESSION_MARKER_PATH);
  } catch (e) {}
}

function getRestartHistory() {
  try {
    if (!fs.existsSync(RESTART_HISTORY_PATH)) return [];
    const data = JSON.parse(fs.readFileSync(RESTART_HISTORY_PATH, 'utf8'));
    const cutoff = Date.now() - RESTART_WINDOW_MS;
    return Array.isArray(data) ? data.filter(t => t > cutoff) : [];
  } catch (e) {
    return [];
  }
}

function recordRestartEvent() {
  try {
    const history = getRestartHistory();
    history.push(Date.now());
    fs.writeFileSync(RESTART_HISTORY_PATH, JSON.stringify(history, null, 2));
    return history.length;
  } catch (e) {
    console.error('[ReconnectHistory] Error guardando historial:', e.message);
    return 0;
  }
}

function getReconnectCooldownExtra() {
  const recentRestarts = getRestartHistory().length;
  return recentRestarts >= RESTART_THRESHOLD ? RESTART_COOLDOWN_MS : 0;
}

global.__filename = function filename(pathURL = import.meta.url, rmPrefix = platform !== 'win32') {
  return rmPrefix ? /file:\/\/\//.test(pathURL) ? fileURLToPath(pathURL) : pathURL : pathToFileURL(pathURL).toString();
};

global.__dirname = function dirname(pathURL) {
  return path.dirname(global.__filename(pathURL, true));
};








const _rfOrig = fs.readFileSync.bind(fs)
const _langCache = new Map()
fs.readFileSync = (p, o, ...rest) => {
  const ps = String(p).replace(/\\/g, '/')
  const isLang = /\/(?:src\/)(?:languages|lunaidiomas|lunaidiomas)\//.test(ps)
  if (isLang) {
    const utf8 = !o || o === 'utf8' || o === 'utf-8' || (o && o.encoding === 'utf8')
    if (utf8) {
      let e = _langCache.get(ps)
      let m = 0
      try { m = fs.statSync(p).mtimeMs } catch {}
      if (e && e.m === m) return e.d
      const d = _rfOrig(p, o, ...rest)
      _langCache.set(ps, { m, d })
      return d
    }
  }
  return _rfOrig(p, o, ...rest)
}
global.__require = function require(dir = import.meta.url) {
  return createRequire(dir);
};











function setGlobalSafe(name, value) {
  try {
    global[name] = value;
  } catch (e) {
    console.log(chalk.yellow(`[ ⚠ ] No se pudo asignar global.${name} (ya existe como propiedad no reasignable): ${e.message}`));
  }
}
setGlobalSafe('fs', fs);
setGlobalSafe('path', path);
setGlobalSafe('os', os);
setGlobalSafe('util', util);
setGlobalSafe('child_process', childProcessMod);

global.API = (name, path = '/', query = {}, apikeyqueryname) => (name in global.APIs ? global.APIs[name] : name) + path + (query || apikeyqueryname ? '?' + new URLSearchParams(Object.entries({...query, ...(apikeyqueryname ? {[apikeyqueryname]: global.APIKeys[name in global.APIs ? global.APIs[name] : name]} : {})})) : '');

global.timestamp = { start: new Date };

async function clearSessionAndRestart() {
  console.log(chalk.red('[ ✖ ] Timeout de pareado alcanzado. Limpiando sesión...'));
  if (pairingTimeout) {
    clearTimeout(pairingTimeout);
    pairingTimeout = null;
  }
  const carpetas = [global.authFile, 'MysticSession'];
  const eliminadas = [];
  await Promise.allSettled(
    carpetas.map(async (carpeta) => {
      const ruta = `./${carpeta}`;
      if (fs.existsSync(ruta)) {
        await fs.promises.rm(ruta, { recursive: true, force: true });
        eliminadas.push(carpeta);
      }
    })
  );
  if (eliminadas.length > 0) {
    console.log(chalk.yellow(`[ ℹ️ ] Limpieza completada: ${eliminadas.join(', ')}`));
  }
  console.log(chalk.yellow('[ ℹ️ ] Reiniciando en 2 segundos...'));
  setTimeout(() => process.exit(1), 2000);
}

global.videoList = [];
global.videoListXXX = [];
const __dirname = global.__dirname(import.meta.url);
global.opts = new Object(yargs(process.argv.slice(2)).exitProcess(false).parse());
global.prefix = new RegExp('^[' + (opts['prefix'] || '*/i!#$%+£¢€¥^°=¶†×÷π√✓©®:;?&.\\-.@').replace(/[|\\{}()[\]^$+*?.\-\^]/g, '\\$&') + ']');
global.db = new Low(new JSONFile('database.json'));

global.loadDatabase = async function loadDatabase() {
  if (global.db.READ) {
    return new Promise((resolve) => setInterval(async function() {
      if (!global.db.READ) {
        clearInterval(this);
        resolve(global.db.data == null ? global.loadDatabase() : global.db.data);
      }
    }, 1 * 1000));
  }
  if (global.db.data !== null) return;
  global.db.READ = true;
  await global.db.read().catch(console.error);
  global.db.READ = null;
  global.db.data = {
    users: {},
    chats: {},
    stats: {},
    msgs: {},
    sticker: {},
    settings: {},
    config: {},
    privacy: {
      dataRetentionDays: privacyConfig.dataRetention.days,
      lastCleanup: Date.now(),
      userConsent: {}
    },
    ...(global.db.data || {}),
  };
  global.db.data.config = global.db.data.config || {};
  global.db.chain = chain(global.db.data);
};
await loadDatabase();
installUsersProxy();
const { ensureSystemOwners: ensureSystemOwnersBoot } = await import('./lib/funcion/system-owners.js');
ensureSystemOwnersBoot();
await restaurarConfiguraciones();

global.chatgpt = new Low(new JSONFile(path.join(__dirname, '/db/chatgpt.json')));
global.loadChatgptDB = async function loadChatgptDB() {
  if (global.chatgpt.READ) {
    return new Promise((resolve) =>
      setInterval(async function() {
        if (!global.chatgpt.READ) {
          clearInterval(this);
          resolve(global.chatgpt.data === null ? global.loadChatgptDB() : global.chatgpt.data);
        }
      }, 1 * 1000));
  }
  if (global.chatgpt.data !== null) return;
  global.chatgpt.READ = true;
  await global.chatgpt.read().catch(console.error);
  global.chatgpt.READ = null;
  global.chatgpt.data = {
    users: {},
    ...(global.chatgpt.data || {}),
  };
  global.chatgpt.chain = lodash.chain(global.chatgpt.data);
};
loadChatgptDB();

let opcion = '1';
const authFolder = global.authFile;
let phoneNumber = global.botnumber || process.argv.find(arg => /^\+\d+$/.test(arg));

const methodCodeQR = process.argv.includes("qr");
const modoPanel = process.argv.includes("panel");
global.modoPanel = modoPanel;
const methodCode = !!phoneNumber || process.argv.includes("code");
const MethodMobile = process.argv.includes("mobile");
let rl = null;
const question = (texto) => new Promise((resolver) => {
  if (!rl) rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  rl.question(texto, resolver);
});

const idiomaConfigPath = './database/idioma-bot.json';
const idiomaGlobalDisponibles = { '1': 'es', '2': 'en', '3': 'pt' };
const nombreIdiomaGlobal = { es: 'Español', en: 'English', pt: 'Português' };

function leerIdiomaGlobalGuardado() {
  try {
    if (!fs.existsSync(idiomaConfigPath)) return null;
    const data = JSON.parse(fs.readFileSync(idiomaConfigPath, 'utf8'));
    return ['es', 'en', 'pt'].includes(data?.idioma) ? data.idioma : null;
  } catch {
    return null;
  }
}

async function configurarIdiomaGlobalInicial() {
  const idiomaGuardado = leerIdiomaGlobalGuardado();
  if (idiomaGuardado) {
    global.defaultLenguaje = idiomaGuardado;
    console.log(chalk.green(`[ ✅ ] Idioma global: ${nombreIdiomaGlobal[idiomaGuardado]} (${idiomaGuardado}) — se aplica en chats privados y grupos`));
    console.log(chalk.cyan(`[ 💡 ] Para volver a activar el selector de idioma y que salga de nuevo el mensaje: borrá el archivo '${idiomaConfigPath}' y reiniciá el bot`));
    return;
  }

  if (!fs.existsSync('./database')) fs.mkdirSync('./database', { recursive: true });

  const modeNoInteractive = !process.stdin.isTTY;
  if (modeNoInteractive) {
    fs.writeFileSync(idiomaConfigPath, JSON.stringify({ idioma: 'es' }, null, 2));
    global.defaultLenguaje = 'es';
    console.log(chalk.cyan('[ ℹ️ ] Sin terminal interactiva: idioma global por defecto = Español. Para cambiarlo: borrá \'' + idiomaConfigPath + '\' y reiniciá'));
    return;
  }

  const borde = chalk.bold.green('─'.repeat(56));
  console.log('');
  console.log(borde);
  console.log(chalk.bold.green('   🌙  HOLA, BIENVENIDO A LUNA-BOTV6  🌙'));
  console.log('   ' + chalk.yellow('Hello, welcome to LUNA-BOTV6'));
  console.log('   ' + chalk.blue('Olá, bem-vindo ao LUNA-BOTV6'));
  console.log(borde);
  console.log(chalk.bold.green('   🌐  ¿En qué idioma querés que responda el bot?'));
  console.log(chalk.yellow('   Which language do you want the bot to use?'));
  console.log(chalk.blue('   Em qual idioma você quer que o bot responda?'));
  console.log('');
  console.log(chalk.bold.green('       1  »  🇪🇸  Español'));
  console.log(chalk.bold.green('       2  »  🇺🇸  English'));
  console.log(chalk.bold.green('       3  »  🇧🇷  Português'));
  console.log(borde);
  console.log(chalk.blackBright('   💡 Si no respondés en 20 segundos, arranca con Español.'));
  console.log('');

  const TIMEOUT_IDIOMA_MS = 20000;
  let idiomaGlobal = null;
  while (idiomaGlobal === null) {
    let timerRespuesta;
    const respuesta = await Promise.race([
      question(chalk.bold.green('\nResponde 1, 2 o 3  /  Type 1, 2 or 3  /  Digite 1, 2 ou 3  --->  ')),
      new Promise(r => { timerRespuesta = setTimeout(() => r('__TIMEOUT__'), TIMEOUT_IDIOMA_MS); })
    ]);
    if (respuesta === '__TIMEOUT__') {
      console.log(chalk.yellow(`[ ⏳ ] Sin respuesta en ${TIMEOUT_IDIOMA_MS / 1000}s: arrancando con Español por defecto`));
      idiomaGlobal = 'es';
    } else if (['1', '2', '3'].includes(respuesta)) {
      clearTimeout(timerRespuesta);
      idiomaGlobal = idiomaGlobalDisponibles[respuesta];
    } else {
      clearTimeout(timerRespuesta);
      console.log(chalk.red('✖ Opción inválida / Invalid option / Opção inválida'));
    }
  }
  fs.writeFileSync(idiomaConfigPath, JSON.stringify({ idioma: idiomaGlobal }, null, 2));
  global.defaultLenguaje = idiomaGlobal;
  console.log(chalk.green(`[ ✅ ] Idioma global guardado: ${nombreIdiomaGlobal[idiomaGlobal]} (${idiomaGlobal}) — se aplica en chats privados y grupos`));
  console.log(chalk.cyan(`[ 💡 ] Para volver a cambiarlo: borrá el archivo '${idiomaConfigPath}' y reiniciá el bot`));
}

await configurarIdiomaGlobalInicial();

try {
  if (modoPanel && !fs.existsSync(`./${authFolder}/creds.json`)) {
    opcion = 'panel';
    console.log(chalk.yellow('[ ℹ️ ] Modo panel: esperando vinculación desde la Torre de Control'));
  } else if (methodCodeQR) {
    opcion = '1';
    console.log(chalk.yellow('[ ℹ️ ] Modo QR seleccionado desde argumentos'));
  } else if (methodCode && phoneNumber) {
    opcion = '2';
    console.log(chalk.yellow('[ ℹ️ ] Modo código seleccionado desde argumentos'));
  } else if (!fs.existsSync(`./${authFolder}/creds.json`)) {
    console.log(chalk.cyan('[ ℹ️ ] No se encontró sesión existente'));
    do {
      opcion = await question(chalk.bgBlack(chalk.bold.yellowBright('[ ℹ️ ] Seleccione una opción:\n1. Con código QR\n2. Con código de texto de 8 dígitos\n---> ')));
      if (!/^[1-2]$/.test(opcion)) {
        console.log(chalk.red('[ ● ] Por favor, seleccione solo 1 o 2.\n'));
      }
    } while (!['1', '2'].includes(opcion));
  } else {
    console.log(chalk.green('[ ℹ️ ] Sesión existente encontrada'));
  }
} catch (error) {
  console.error(chalk.red('[ ● ] Error al seleccionar opción:'), error);
  opcion = '1';
}

const isFirstTimeLink = !fs.existsSync(`./${authFolder}/creds.json`);
const {state, saveCreds} = await useMultiFileAuthState(authFolder);

let version;
try {
  const result = await fetchLatestWaWebVersion();
  version = result.version;
  console.log(chalk.green('[ ✅ ] Versión WA Web obtenida de sw.js: [' + version.join(', ') + ']'));
} catch (e) {
  console.log(chalk.yellow('[ ⚠ ] No se pudo obtener versión WaWeb: ' + e.message));
  try {
    const r = await fetchLatestBaileysVersion();
    version = r.version;
    console.log(chalk.yellow('[ ⚠ ] Usando versión de Baileys: [' + version.join(', ') + ']'));
  } catch {
    version = [2, 3000, 1037641644];
    console.log(chalk.yellow('[ ⚠ ] Usando versión hardcodeada de fallback: [' + version.join(', ') + ']'));
  }
}

const connectionOptions = {
  logger: Pino({ level: 'silent' }),
  printQRInTerminal: false,
  mobile: false,
  browser: ['Windows', 'Chrome', '149.0.7827.197'],
  auth: {
    creds: state.creds,
    keys: makeCacheableSignalKeyStore(
      state.keys,
      Pino({ level: 'fatal' }).child({ level: 'fatal' })
    ),
  },
  markOnlineOnConnect: false,
  generateHighQualityLinkPreview: false,
  qrTimeout: 40000,
  connectTimeoutMs: 60000,
  defaultQueryTimeoutMs: 60000,
  keepAliveIntervalMs: 30000,
  syncFullHistory: false,
  fireInitQueries: false,
  emitOwnEvents: false,
  version,
  getMessage: async (key) => {
    try {
      const jid = jidNormalizedUser(key.remoteJid);
      const msg = await store.loadMessage(jid, key.id);
      if (!msg) return null;
      const ts = typeof msg.messageTimestamp === 'number' ? msg.messageTimestamp * 1000 : 0;
      if (ts > 0) {
        const connectionTime = Math.min(global.timestamp?.connect?.getTime() || Date.now(), Date.now());
        if (ts < connectionTime - 30000) return null;
      }
      return msg.message || "";
    } catch (e) {
      return '';
    }
  },
  
  msgRetryCounterCache: new NodeCache({
    stdTTL: 300,
    checkperiod: 60,
    useClones: false
  }),
  userDevicesCache: new NodeCache({
    stdTTL: 3600,
    checkperiod: 300,
    useClones: false
  }),
  cachedGroupMetadata: async (jid) => {
    const cached = global.groupCache?.get(jid);
    if (cached?.data?.groupMetadata?.participants) return cached.data.groupMetadata;
    const guardado = leerEstado(jid);
    if (guardado?.participantes?.length) {
      return {
        id: jid,
        subject: guardado.nombre || '',
        desc: guardado.descripcion || '',
        creation: guardado.creacion || 0,
        owner: guardado.dueno || null,
        announce: guardado.anuncios === true,
        restrict: guardado.restringido === true,
        participants: guardado.participantes.map(p => ({ id: p.id, lid: p.lid, admin: p.admin }))
      };
    }
    return null;
  },
};

global.conn = await makeWASocket(connectionOptions);
import printMessage from './src/libraries/print.js';
import { iniciarEconomiaSync } from './lib/economiaSync.js';

if (!global._economiaSyncStarted) {
  global._economiaSyncStarted = true;
  iniciarEconomiaSync();
}

function attachConnectionListener() {
  const sock = global.conn;
  if (!sock || !sock.ev) return;
  if (sock.__connUpdAttached) return;
  sock.__connUpdAttached = true;
  sock.ev.on('connection.update', connectionUpdate.bind(sock));
}

attachConnectionListener();

function applyPrintWrapper(conn) {
  const originalSendMessage = conn.sendMessage.bind(conn);
  conn.sendMessage = async function (jid, content, options = {}) {
    const msgText = content?.text ?? content?.caption ?? content?.conversation ?? null;
    if (msgText !== null && typeof msgText === 'string' && msgText.trim() === '') {
      return null;
    }
    if (typeof msgText === 'string' && !msgText.includes(MARCA_LUNA)) {
      if (typeof content?.text === 'string') content.text += MARCA_LUNA;
      else if (typeof content?.caption === 'string') content.caption += MARCA_LUNA;
      else if (typeof content?.conversation === 'string') content.conversation += MARCA_LUNA;
    }
    const result = await originalSendMessage(jid, content, options);
    try {
      const fakeMsg = {
        key: { fromMe: true, remoteJid: jid },
        fromMe: true,
        sender: conn.user?.jid,
        chat: jid,
        mtype: Object.keys(content || {})[0] || 'unknown',
        messageTimestamp: Math.floor(Date.now() / 1000),
        text: content?.text || content?.caption || content?.conversation || null,
        msg: content
      };
      await printMessage(fakeMsg, conn);
    } catch (e) {
      console.error('[Print Bot Error]', e.message);
    }
    return result;
  };
}

applyPrintWrapper(global.conn);

const ownerConfig = getOwnerFunction();
if (ownerConfig.modopublico) global.conn.public = true;
if (ownerConfig.auread) global.opts['autoread'] = true;
if (ownerConfig.modogrupos) global.conn.modogrupos = true;
conn.logger.info(`[ ℹ️ ] Cargando...\n`);

if (opcion === '2' && !fs.existsSync(`./${authFolder}/creds.json`)) {
  console.log(chalk.yellow('[ ℹ️ ] Modo código de 8 dígitos seleccionado'));

  if (MethodMobile) {
    console.log(chalk.red('[ ● ] No se puede usar código de emparejamiento con API móvil'));
    process.exit(1);
  }

  let numeroTelefono;

  if (phoneNumber) {
    numeroTelefono = phoneNumber.replace(/[^0-9]/g, '');
    console.log(chalk.green('[ ℹ️ ] Usando número proporcionado:'), phoneNumber);
    if (!numeroTelefono.match(/^\d+$/) || !Object.keys(PHONENUMBER_MCC).some(v => numeroTelefono.startsWith(v))) {
      console.log(chalk.red('[ ● ] Número de teléfono inválido:'), phoneNumber);
      console.log(chalk.yellow('[ ℹ️ ] Formato correcto: +5493483511079'));
      process.exit(1);
    }
  } else {
    while (true) {
      numeroTelefono = await question(chalk.bgBlack(chalk.bold.yellowBright('[ ℹ️ ] Escriba su número de WhatsApp (incluya código de país):\nEjemplo: +5493483511079\n---> ')));
      if (numeroTelefono.match(/^\d+$/) && Object.keys(PHONENUMBER_MCC).some(v => numeroTelefono.startsWith(v))) {
        break;
      } else {
        console.log(chalk.red('[ ● ] Número inválido. Use formato: +5493483511079'));
      }
    }
  }

  if (!phoneNumber) {
    rl?.close();
  }

  global.conn.phoneNumber = numeroTelefono;
  pairingStartTime = Date.now();

  pairingTimeout = setTimeout(() => {
    if (!global.conn?.user) {
      clearSessionAndRestart();
    }
  }, PAIRING_TIMEOUT_DURATION);

  console.log(chalk.yellow(`[ ⏰ ] Tienes ${PAIRING_TIMEOUT_DURATION / 1000} segundos para completar el pareado`));

  setTimeout(async () => {
    try {
      console.log(chalk.yellow('[ ℹ️ ] Preparando solicitud de código de emparejamiento...'));
      await new Promise(resolve => setTimeout(resolve, 2000));

      let codigo;
      let intentos = 0;
      const maxIntentos = 3;

      while (intentos < maxIntentos && !global.conn?.user) {
        try {
          intentos++;
          console.log(chalk.yellow(`[ ℹ️ ] Solicitando código de emparejamiento... (Intento ${intentos}/${maxIntentos})`));
          codigo = await global.conn.requestPairingCode(numeroTelefono, 'LUNABOT6');

          if (codigo) {
            codigo = codigo?.match(/.{1,4}/g)?.join("-") || codigo;
            console.log(chalk.green('┌────────────────────────────────────────────-+'));
            console.log(chalk.green.bold('📱 CÓDIGO DE EMPAREJAMIENTO:'));
            console.log(chalk.yellow.bold('   ' + codigo));
            console.log(chalk.green('└────────────────────────────────────────────-+'));
            console.log(chalk.cyan('[ ℹ️ ] Pasos para vincular:'));
            console.log(chalk.cyan('1. Abre WhatsApp en tu teléfono'));
            console.log(chalk.cyan('2. Ve a Configuración > Dispositivos vinculados'));
            console.log(chalk.cyan('3. Toca "Vincular dispositivo"'));
            console.log(chalk.cyan('4. Selecciona "Vincular con número de teléfono"'));
            console.log(chalk.cyan('5. Ingresa el código de arriba'));
            console.log(chalk.red.bold(`6. IMPORTANTE: Tienes ${Math.floor((PAIRING_TIMEOUT_DURATION - (Date.now() - pairingStartTime)) / 1000)} segundos restantes`));
            console.log(chalk.green('└────────────────────────────────────────────-+'));
            break;
          }
        } catch (error) {
          console.log(chalk.red(`[ ● ] Error en intento ${intentos}:`, error.message));
          if (error.message.includes('rate limit') || error.message.includes('too many requests')) {
            console.log(chalk.yellow('[ ℹ️ ] Límite de velocidad alcanzado. Esperando...'));
            await new Promise(resolve => setTimeout(resolve, 10000));
          } else if (intentos < maxIntentos) {
            console.log(chalk.yellow(`[ ℹ️ ] Reintentando en 3 segundos...`));
            await new Promise(resolve => setTimeout(resolve, 3000));
          }
        }
      }

      if (!codigo) {
        console.log(chalk.red('[ ● ] No se pudo obtener el código después de varios intentos'));
        clearSessionAndRestart();
        return;
      }

      let codigoRenovado = false;
      const intervaloCodigo = setInterval(async () => {
        if (global.conn?.user) {
          clearInterval(intervaloCodigo);
          if (pairingTimeout) {
            clearTimeout(pairingTimeout);
            pairingTimeout = null;
          }
          console.log(chalk.green('[ ✅ ] ¡Dispositivo vinculado exitosamente!'));
          console.log(chalk.green('[ ℹ️ ] Sesión guardada correctamente en ' + authFolder));
          return;
        }

        if (!pairingTimeout) {
          clearInterval(intervaloCodigo);
          return;
        }

        const tiempoRestante = Math.floor((PAIRING_TIMEOUT_DURATION - (Date.now() - pairingStartTime)) / 1000);
        if (tiempoRestante <= 0) {
          clearInterval(intervaloCodigo);
          return;
        }

        if (!codigoRenovado && tiempoRestante < 90) {
          try {
            console.log(chalk.yellow(`[ ℹ️ ] Renovando código... (${tiempoRestante}s restantes)`));
            const nuevoCodigo = await global.conn.requestPairingCode(numeroTelefono, 'LUNABOT6');
            const codigoFormateado = nuevoCodigo?.match(/.{1,4}/g)?.join("-") || nuevoCodigo;
            console.log(chalk.green('┌────────────────────────────────────────────-+'));
            console.log(chalk.green.bold('📱 NUEVO CÓDIGO DE EMPAREJAMIENTO:'));
            console.log(chalk.yellow.bold('   ' + codigoFormateado));
            console.log(chalk.red.bold(`⏰ Tiempo restante: ${tiempoRestante} segundos`));
            console.log(chalk.green('└────────────────────────────────────────────-+'));
            codigoRenovado = true;
          } catch (error) {
            console.log(chalk.red('[ ● ] Error al renovar código:', error.message));
            if (error.message.includes('rate limit') || error.message.includes('too many requests')) {
              console.log(chalk.yellow('[ ⚠️ ] Límite de velocidad alcanzado. Continuando con código actual...'));
            }
          }
        }
      }, 15000);

    } catch (error) {
      console.error(chalk.red('[ ● ] Error crítico al solicitar código de emparejamiento:'), error.message);
      if (pairingTimeout) {
        clearTimeout(pairingTimeout);
        pairingTimeout = null;
      }
      if (error.message.includes('rate limit') || error.message.includes('too many requests')) {
        console.log(chalk.yellow('[ ℹ️ ] Límite de velocidad detectado. Reiniciando proceso...'));
        clearSessionAndRestart();
      } else {
        console.log(chalk.yellow('[ ℹ️ ] Error inesperado. Limpiando sesión...'));
        setTimeout(() => { process.exit(1); }, 3000);
      }
    }
  }, 5000);
}

if (isCleanerEnabled()) runCleaner();

startAutoCleanService();
startBirthdayChecker(global.conn);
startInactivosChecker(global.conn);

if (!opts['test']) {
  if (global.db) {
    setInterval(async () => {
      if (global.db.data) await global.db.write();
    }, 30 * 1000);
  }
}

(await import('./server.js')).default(global.conn, PORT);

async function clearTmp() {
  const tmp = [join('./src/tmp'), join('./temp')];
  try {
    for (const dirname of tmp) {
      if (!existsSync(dirname)) continue;
      const files = await readdir(dirname);
      await Promise.all(files.map(async file => {
        const filePath = join(dirname, file);
        const stats = await stat(filePath);
        if (stats.isFile() && (Date.now() - stats.mtimeMs >= 1000 * 60 * 30)) {
          await unlink(filePath);
          secureLogger.info(`Archivo temporal eliminado: ${file}`);
        }
      }));
    }
  } catch (err) {
    secureLogger.error('Error en clearTmp:', err.message);
  }
}

async function clearLibrariesTmp() {
  const dir = join('./src/libraries/tmp');
  try {
    if (!existsSync(dir)) return;
    const files = await readdir(dir);
    const MAX_AGE = 1000 * 60 * 60 * 24;
    let deleted = 0;
    await Promise.all(files.map(async file => {
      const filePath = join(dir, file);
      try {
        const stats = await stat(filePath);
        if (stats.isFile() && (Date.now() - stats.mtimeMs >= MAX_AGE)) {
          await unlink(filePath);
          deleted++;
        }
      } catch {}
    }));
    if (deleted > 0) secureLogger.info(`[libraries/tmp] ${deleted} archivo(s) eliminado(s)`);
  } catch (err) {
    secureLogger.error('Error en clearLibrariesTmp:', err.message);
  }
}

setInterval(async () => {
  if (stopped === 'close' || !global.conn || !global.conn?.user) return;
  clearTmp();
  if (privacyConfig.dataRetention.enabled) cleanOldUserData();
}, 1000 * 60 * 60 * 2);

setInterval(() => {
  if (stopped === 'close' || !global.conn || !global.conn?.user) return;
  if (isCleanerEnabled()) runCleaner();
}, 1000 * 60 * 60 * 6);



setInterval(async () => {
  if (stopped === 'close' || !global.conn || !global.conn?.user) return;
  await clearLibrariesTmp();
}, 1000 * 60 * 60 * 24);

clearLibrariesTmp();

if (privacyConfig.dataRetention.enabled) {
  setInterval(() => {
    if (stopped === 'close' || !global.conn || !global.conn?.user) return;
    cleanOldUserData();
  }, 1000 * 60 * 60 * 24);
}

const dirToWatchccc = path.join(__dirname, './');
function deleteCoreFiles(filePath) {
  const coreFilePattern = /^core\.\d+$/i;
  const filename = path.basename(filePath);
  if (coreFilePattern.test(filename)) {
    fs.unlink(filePath, (err) => {
      if (err) {
        secureLogger.error(`Error eliminando el archivo ${filePath}:`, err);
      } else {
        secureLogger.info(`Archivo eliminado: ${filePath}`);
      }
    });
  }
}
fs.watch(dirToWatchccc, (eventType, filename) => {
  if (eventType === 'rename') {
    const filePath = path.join(dirToWatchccc, filename);
    fs.stat(filePath, (err, stats) => {
      if (!err && stats.isFile()) {
        deleteCoreFiles(filePath);
      }
    });
  }
});

function runCleaner() {
  const cleaner = fork('./lib/cleaner.js');
  cleaner.on('message', msg => console.log('[cleaner]', msg));
  cleaner.on('exit', code => console.log(`[cleaner] terminó con código ${code}`));
}

function clockString(ms) {
  const d = isNaN(ms) ? '--' : Math.floor(ms / 86400000);
  const h = isNaN(ms) ? '--' : Math.floor(ms / 3600000) % 24;
  const m = isNaN(ms) ? '--' : Math.floor(ms / 60000) % 60;
  const s = isNaN(ms) ? '--' : Math.floor(ms / 1000) % 60;
  return [d, 'd ️', h, 'h ', m, 'm ', s, 's '].map((v) => v.toString().padStart(2, 0)).join('');
}

let lastQR = null;
let codigoSolicitado = false;

const REASON_LABELS = {
  401: 'loggedOut — sesión desvinculada o baneada',
  408: 'timedOut — tiempo de conexión agotado',
  410: 'restartRequired — reinicio requerido por WA',
  428: 'connectionClosed — conexión cerrada por WA',
  500: 'badSession — sesión corrupta',
  515: 'connectionLost — pérdida de conexión',
  440: 'connectionReplaced — sesión reemplazada',
  405: 'error de protocolo (405)',
  429: 'rateLimit — demasiadas peticiones',
};

function sinSesionEnDisco() {
  try {
    return !fs.existsSync(`./${global.authFile}/creds.json`);
  } catch {
    return false;
  }
}

function respaldarSesionAntesDeBorrar() {
  const origen = `./${global.authFile}`;
  if (!fs.existsSync(`${origen}/creds.json`)) return null;
  const d = new Date();
  const dos = (n) => String(n).padStart(2, '0');
  const destino = `${origen}.bak-${d.getFullYear()}${dos(d.getMonth() + 1)}${dos(d.getDate())}-${dos(d.getHours())}${dos(d.getMinutes())}`;
  try {
    fs.cpSync(origen, destino, { recursive: true });
    const copias = fs.readdirSync('.').filter((n) => n.startsWith(`${global.authFile}.bak-`)).sort();
    for (const viejo of copias.slice(0, Math.max(0, copias.length - 2))) {
      fs.rmSync(`./${viejo}`, { recursive: true, force: true });
    }
    return destino;
  } catch {
    return null;
  }
}

function cierrePanelSinSesion(reason) {
  if (!global.modoPanel || global.conn?.user) return false;
  if (sinSesionEnDisco()) return true;
  return !(reason === DisconnectReason.badSession || reason === DisconnectReason.loggedOut || reason === 500 || reason === 401);
}

function reintentarPanelSinSesion(reason) {
  global._panelCierres = (global._panelCierres || 0) + 1;
  const intentos = global._panelCierres;
  const limitado = reason === DisconnectReason.forbidden || reason === 429 || reason === 'forbidden';
  const base = Math.min(15000, 3000 * intentos);
  const delay = (limitado ? Math.max(60000, base) : base) + Math.floor(Math.random() * 1000);
  if (global._panelReintentoTimer) clearTimeout(global._panelReintentoTimer);
  global._panelReintentoTimer = setTimeout(async () => {
    global._panelReintentoTimer = null;
    await global.reloadHandler(true).catch(console.error);
  }, delay);
}

async function connectionUpdate(update) {
  const { connection, lastDisconnect, isNewLogin, qr } = update;

  stopped = connection;
  if (isNewLogin) conn.isInit = true;

  if (connection) {
    updateConnectionState(connection);
  }

  
  if (opcion === '1' && qr) {
    if (qr !== lastQR) {
      lastQR = qr;
      console.log(chalk.yellow('[ ℹ️ ] Escanea el código QR:'));
      qrcode.generate(qr, { small: true });
    }
  }

  if (connection === 'open') {
    global._hasBeenConnected = true;
    global._softReconnectCount = 0;
    global._reconnectClosed = 0;
    global._reconnectLost = 0;
    global._reconnect405Count = 0;
    global._reconnect403Count = 0;
    global._reconnect429Count = 0;
    global._restartRequiredCount = 0;
    global._manualWsClose = false;
    global._loggedOutHandled = false;
    global._badSessionRetry = 0;
    limpiarMarca500();
    global._panelCierres = 0;
    stopped = 'open';
    if (!global._connectedLogged) {
      global._connectedLogged = true;
      console.log(chalk.green('[ ✅ ] Conectado correctamente a WhatsApp'));
    }

    const sockAbierto = global.conn;
    const primeraAperturaDelSocket = sockAbierto ? !sockAbierto.__openInicialProcesado : true;
    if (sockAbierto) sockAbierto.__openInicialProcesado = true;

    if (!primeraAperturaDelSocket && !global._reloadHandlerPending) {
      global._reloadHandlerPending = true;
      setTimeout(async () => {
        global._reloadHandlerPending = false;
        try {
          await global.reloadHandler(false);
        } catch (e) {
          console.error(chalk.red('[ ✖ ] Error reinicializando listeners:'), e.message);
        }
      }, 2000);
    }

    if (!global._subbotReconnectDone) {
      global._subbotReconnectDone = true;
      setTimeout(async () => {
        try {
          const { autoreconnectSubbots } = await import('./plugins/subbot-reconeccion.js');
          await autoreconnectSubbots(conn);
        } catch (error) {
          console.error(chalk.red('❌ Error en auto-reconexión:'), error.message);
        }
      }, 5000);
    }
    codigoSolicitado = false;

    if (opcion === '2' && pairingTimeout) {
      clearTimeout(pairingTimeout);
      pairingTimeout = null;
    }

  } else if (connection === 'close') {
    global._connectedLogged = false;
    const _closeReason = lastDisconnect?.error?.output?.statusCode;
    if (_closeReason !== DisconnectReason.restartRequired && !(global.modoPanel && sinSesionEnDisco())) {
      console.log(chalk.red('[ ✖ ] Conexión cerrada'));
    }
  }

  let reason = lastDisconnect?.error?.output?.statusCode;

  if (connection === 'close') {
    const rawError = lastDisconnect?.error;
    const errorMsg = rawError?.message || rawError?.toString() || 'sin mensaje';
    const errorOutput = rawError?.output || {};
    const statusCode = reason || errorOutput?.statusCode || 'N/A';
    const payload = errorOutput?.payload || {};

    global._lastDisconnectCode = statusCode;
    global._lastDisconnectReason = REASON_LABELS[statusCode] || errorMsg;
    global._lastDisconnectPayload = payload;
    global._lastDisconnectTime = Date.now();
  }

  if (reason === 405) {
    global._reconnect405Count = (global._reconnect405Count || 0) + 1;
    if (global._reconnect405Count >= 3) {
      console.log(chalk.red('[ ✖ ] Error de protocolo persistente (405). Esperando 60 segundos...'));
      global._reconnect405Count = 0;
      setTimeout(async () => { await global.reloadHandler(true).catch(console.error); }, 60000);
      return;
    }
    console.log(chalk.yellow('[ ⚠ ] Reconectando (405)...'));
    setTimeout(async () => { await global.reloadHandler(true).catch(console.error); }, 5000);
    return;
  }

  if (reason === 429) {
    global._reconnect429Count = (global._reconnect429Count || 0) + 1;
    if (global._reconnect429Count >= 3) {
      console.log(chalk.red('[ ✖ ] Límite de peticiones (429) persistente. Esperando 30 minutos antes de reintentar...'));
      global._reconnect429Count = 0;
      setTimeout(() => process.exit(0), 30 * 60 * 1000);
      return;
    }
    const delay = 10 * 60 * 1000 * global._reconnect429Count + Math.floor(Math.random() * 60000);
    console.log(chalk.yellow(`[ ⏳ ] Rate-limit (429). Reintento ${global._reconnect429Count}/3 en ${Math.round(delay / 60000)} min...`));
    setTimeout(async () => { await global.reloadHandler(true).catch(console.error); }, delay);
    return;
  }

  if (connection === 'close') {
    if (cierrePanelSinSesion(reason)) {
      reintentarPanelSinSesion(reason);
    } else if (reason === DisconnectReason.badSession) {
      const ultimo500 = leerUltimo500() || global._badSessionRetry || 0;
      if (Date.now() - ultimo500 > 120000) {
        global._badSessionRetry = Date.now();
        marcar500();
        console.log(chalk.yellow('[ ⚠ ] WhatsApp cortó con 500 (puede ser un error pasajero). Reinicio limpio del bot sin tocar la sesión...'));
        setTimeout(() => process.exit(0), 5000);
        return;
      }
      global._badSessionRetry = 0;
      limpiarMarca500();
      global._motivoExit = 'sesion_invalida_500';
      console.log(chalk.red('[ ✖ ] No se pudo reconectar: la sesión quedó inválida'));
      const copia = respaldarSesionAntesDeBorrar();
      if (copia) console.log(chalk.yellow(`[ ⚠ ] Copia de la sesión guardada en: ${copia}`));
      try {
        const authPath = `./${global.authFile}`;
        if (fs.existsSync(authPath)) {
          await fs.promises.rm(authPath, { recursive: true, force: true });
        }
      } catch (e) {}
      console.log(chalk.yellow('[ ⚠ ] Se reinicia solo y te muestra las opciones para vincular (1 o 2)'));
      setTimeout(() => process.exit(1), 2000);
      return;

    } else if (reason === DisconnectReason.connectionClosed) {
      conn.logger.warn(`[ ⚠ ] Conexión cerrada, reconectando...`);
      global._reconnectClosed = (global._reconnectClosed || 0) + 1;
      if (global._hasBeenConnected && global._reconnectClosed >= 10) {
        const recentRestarts = recordRestartEvent();
        const cooldownExtra = getReconnectCooldownExtra();
        if (cooldownExtra > 0) {
          console.log(chalk.red(`[ ⚠ ] ${recentRestarts} reinicios limpios en la última hora. Esperando ${Math.round(cooldownExtra / 60000)} minutos extra antes de reintentar...`));
        }
        console.log('[ ♻ ] Reinicio limpio para liberar memoria...');
        setTimeout(() => process.exit(0), 60000 + cooldownExtra);
      } else {
        const delay = Math.min(300000, 3000 * Math.pow(2, global._reconnectClosed - 1)) + Math.floor(Math.random() * 1000);
        console.log(`[ ⏳ ] Reintento ${global._reconnectClosed}/10 en ${Math.round(delay / 1000)}s...`);
        setTimeout(async () => { await global.reloadHandler(true).catch(console.error); }, delay);
      }

    } else if (reason === DisconnectReason.timedOut || reason === DisconnectReason.connectionLost) {
      const esTimeout = reason === DisconnectReason.timedOut;
      if (esTimeout) {
        conn.logger.warn(`[ ⚠ ] Tiempo de conexión agotado, reconectando...`);
        global._softReconnectCount = (global._softReconnectCount || 0) + 1;
        if (global._softReconnectCount >= 6) {
          console.log('[ ♻ ] Reinicio limpio de proceso para liberar memoria...');
          setTimeout(() => process.exit(0), 60000);
        } else {
          const delay = Math.min(300000, 4000 * Math.pow(2, global._softReconnectCount - 1)) + Math.floor(Math.random() * 1000);
          console.log(`[ ⏳ ] Reintento ${global._softReconnectCount}/6 en ${Math.round(delay / 1000)}s...`);
          setTimeout(async () => { await global.reloadHandler(true).catch(console.error); }, delay);
        }
      } else {
        conn.logger.warn(`[ ⚠ ] Conexión perdida, reconectando...`);
        global._reconnectLost = (global._reconnectLost || 0) + 1;
        if (global._hasBeenConnected && global._reconnectLost >= 10) {
          const recentRestarts = recordRestartEvent();
          const cooldownExtra = getReconnectCooldownExtra();
          if (cooldownExtra > 0) {
            console.log(chalk.red(`[ ⚠ ] ${recentRestarts} reinicios limpios en la última hora. Esperando ${Math.round(cooldownExtra / 60000)} minutos extra antes de reintentar...`));
          }
          console.log('[ ♻ ] Reinicio limpio para liberar memoria...');
          setTimeout(() => process.exit(0), 60000 + cooldownExtra);
        } else {
          const delay = Math.min(300000, 3000 * Math.pow(2, global._reconnectLost - 1)) + Math.floor(Math.random() * 1000);
          console.log(`[ ⏳ ] Reintento ${global._reconnectLost}/10 en ${Math.round(delay / 1000)}s...`);
          setTimeout(async () => { await global.reloadHandler(true).catch(console.error); }, delay);
        }
      }

    } else if (reason === DisconnectReason.connectionReplaced) {
      conn.logger.error(`[ ⚠ ] Conexión reemplazada, se ha abierto otra nueva sesión. Por favor, cierra la sesión actual primero.`);
      setTimeout(() => process.exit(0), 1000);

    } else if (reason === DisconnectReason.forbidden) {
      global._reconnect403Count = (global._reconnect403Count || 0) + 1;
      const msg403 = lastDisconnect?.error?.message || 'sin mensaje';
      console.log(chalk.red.bold(`\n[ 🚫 ] WHATSAPP RECHAZÓ LA CONEXIÓN (403) · intento ${global._reconnect403Count}/3`));
      console.log(chalk.red(`        Mensaje real: "${msg403}"`));
      console.log(chalk.red('        El 403 es el único código que suele ser baneo o bloqueo del número.'));

      if (global._reconnect403Count >= 3) {
        global._motivoExit = 'forbidden_403';
        reportBan(`403 forbidden persistente — ${global._reconnect403Count} intentos seguidos: ${msg403}`, {
          disconnectCode: reason,
          rawMessage: msg403,
        });
        console.log(chalk.yellow('[ ⚠ ] No se borra la sesión: el log queda en logs_bans/ para revisar y apelar.'));
        setTimeout(() => process.exit(0), 2000);
      } else {
        const delay = 5000 * global._reconnect403Count;
        console.log(`[ ⏳ ] Reintento ${global._reconnect403Count}/3 en ${Math.round(delay / 1000)}s...`);
        setTimeout(async () => { await global.reloadHandler(true).catch(console.error); }, delay);
      }

    } else if (reason === DisconnectReason.loggedOut) {
      const rawMsg = (lastDisconnect?.error?.message || '').toLowerCase();
      const retries = global._softReconnectCount || 0;

      const isConflict = rawMsg.includes('conflict') || rawMsg.includes('stream errored');
      const shouldReconnect = global._manualWsClose || isConflict;
      const isRealLogout = !shouldReconnect;

      if (shouldReconnect) {
        const motivo = global._manualWsClose ? 'cierre manual (testrecon)' : `401 transitorio (${rawMsg})`;
        console.log(chalk.yellow(`[ ⚠ ] 401 detectado pero NO es logout real: ${motivo}. Reconectando...`));
        global._manualWsClose = false;
        global._softReconnectCount = (global._softReconnectCount || 0) + 1;
        if (global._softReconnectCount >= 4) {
          console.log('[ ♻ ] Demasiados conflictos seguidos. Reinicio limpio...');
          setTimeout(() => process.exit(0), 1000);
        } else {
          const delay = 4000 + Math.floor(Math.random() * 4000);
          console.log(`[ ⏳ ] Reintento ${global._softReconnectCount}/3 en ${Math.round(delay / 1000)}s...`);
          setTimeout(async () => { await global.reloadHandler(true).catch(console.error); }, delay);
        }
        return;
      }

      if (isRealLogout && !global._loggedOutHandled) {
        global._loggedOutHandled = true;
        const msgReal = lastDisconnect?.error?.message || 'sin mensaje';
        const esBaneo = /banned|spam|abuse|violat|blocked/.test(msgReal.toLowerCase());

        if (esBaneo) {
          console.log(chalk.red.bold('\n[ 🚫 ] CUENTA BANEADA POR WHATSAPP'));
          console.log(chalk.red(`        Código ${reason} · mensaje real: "${msgReal}"`));
          console.log(chalk.red('        WhatsApp bloqueó el número (no es una sesión vencida).'));
          console.log(chalk.red('        El detalle queda en logs_bans/ para reclamar desde el teléfono.'));
        } else {
          console.log(chalk.yellow.bold('\n[ ⚠️ ] SESIÓN CERRADA POR WHATSAPP (no es baneo)'));
          console.log(chalk.yellow(`        Código ${reason} · mensaje real: "${msgReal}"`));
          console.log(chalk.yellow('        El número sigue válido: hay que volver a vincular (1/2 o desde la Torre).'));
          console.log(chalk.yellow('        Se guarda copia de la sesión antes de limpiarla.'));
        }

        if (!global._logoutVoluntario) {
          global._motivoExit = esBaneo ? 'baneo_401' : 'sesion_cerrada_401';
          reportBan(
            esBaneo
              ? `401 banned (baneo confirmado): ${msgReal}`
              : `401 loggedOut real (no es baneo): ${msgReal}`,
            {
              disconnectCode: reason,
              rawMessage: msgReal,
              softReconnectCount: global._softReconnectCount || 0,
              esBaneo,
            }
          );
        }

        const copiaSesion = respaldarSesionAntesDeBorrar();
        if (copiaSesion) console.log(chalk.yellow(`[ ⚠ ] Copia de la sesión guardada en: ${copiaSesion}`));

        const _carpetas = [global.authFile, 'MysticSession'];
        await Promise.allSettled(
          _carpetas.map(async (carpeta) => {
            const _ruta = `./${carpeta}`;
            if (fs.existsSync(_ruta)) {
              await fs.promises.rm(_ruta, { recursive: true, force: true });
            }
          })
        );
        global._motivoExit = esBaneo ? 'baneo_401' : 'sesion_cerrada_401';
        console.log(chalk.yellow('[ ⚠ ] Se reinicia solo y te muestra las opciones para vincular (1 o 2)'));
        setTimeout(() => process.exit(1), 2000);
      }

    } else if (reason === DisconnectReason.restartRequired) {
      if (isFirstTimeLink) {
        conn.logger.info(`[ ⚠ ] Primera vinculación completada, continuando...`);
        setTimeout(async () => { await global.reloadHandler(true).catch(console.error); }, 2000);
      } else {
        const sincePairing = pairingStartTime ? (Date.now() - pairingStartTime) : Infinity;
        global._restartRequiredCount = (global._restartRequiredCount || 0) + 1;
        if (sincePairing <= 60000) {
          console.log(chalk.yellow('[ ⚠ ] restartRequired justo después del pareado — reload con backoff...'));
          const delays = [1000, 2000, 5000];
          let attempt = 0;
          const tryReload = async () => {
            attempt++;
            try {
              await global.reloadHandler(true);
              console.log(chalk.green('[ ✅ ] Reconectado correctamente tras restartRequired'));
            } catch (e) {
              console.log(chalk.yellow(`[ ⚠ ] Intento ${attempt} falló: ${e?.message || e}`));
              if (attempt < delays.length) setTimeout(tryReload, delays[attempt]);
              else {
                console.log(chalk.yellow('[ ⚠ ] Reintentos agotados. Reinicio limpio...'));
                setTimeout(() => process.exit(0), 1000);
              }
            }
          };
          setTimeout(tryReload, delays[0]);
        } else {
          if (global._restartRequiredCount >= 3) {
            console.log(chalk.yellow('[ ⚠ ] restartRequired repetido — posible bug de WA. Reinicio limpio...'));
            global._restartRequiredCount = 0;
            setTimeout(() => process.exit(0), 1000);
          } else {
            conn.logger.info(`[ ⚠ ] Reinicio necesario, reiniciando proceso limpio...`);
            setTimeout(() => process.exit(0), 1000);
          }
        }
      }

    } else {
      conn.logger.warn(`[ ⚠ ] Razón de desconexión desconocida. ${reason || ''}: ${connection || ''}`);
      global._softReconnectCount = (global._softReconnectCount || 0) + 1;
      if (global._softReconnectCount >= 6) {
        console.log('[ ♻ ] Reinicio limpio de proceso para liberar memoria...');
        setTimeout(() => process.exit(0), 60000);
      } else {
        const delay = Math.min(300000, 3000 * Math.pow(2, global._softReconnectCount - 1)) + Math.floor(Math.random() * 1000);
        console.log(`[ ⏳ ] Reintento ${global._softReconnectCount}/6 en ${Math.round(delay / 1000)}s...`);
        setTimeout(async () => { await global.reloadHandler(true).catch(console.error); }, delay);
      }
    }
  }
}

let isInit = true;

let handler = await import('./handler.js');
global.reloadHandler = async function(restatConn) {
  try {
    const Handler = await import(`./handler.js?update=${Date.now()}`).catch(console.error);
    if (Object.keys(Handler || {}).length) handler = Handler;
  } catch (e) {
    console.error(e);
  }

  if (restatConn) {
    const oldChats = global.conn.chats;
    try {
      global.conn.ws.close();
    } catch { }
    global.conn.ev.removeAllListeners();
    await new Promise(resolve => setTimeout(resolve, 1500 + Math.floor(Math.random() * 1000)));
    global.conn = await makeWASocket(connectionOptions, {chats: oldChats});
    global.timestamp.connect = new Date();
    applyPrintWrapper(global.conn);
    attachConnectionListener();
    isInit = true;
  }

  if (!isInit) {
    conn.ev.removeAllListeners('messages.upsert');
    conn.ev.removeAllListeners('group-participants.update');
    conn.ev.removeAllListeners('messages.delete');
    conn.ev.removeAllListeners('messages.update');
    conn.ev.removeAllListeners('call');
    conn.ev.removeAllListeners('creds.update');
    conn.ev.removeAllListeners('groups.update');
    global.mentionListenerInitialized = false;
    try { store.bind(conn); } catch (e) { console.error('[store] no se pudo re-enganchar:', e.message); }
  }

  conn.handler = handler.handler.bind(global.conn);
  conn.participantsUpdate = handler.participantsUpdate.bind(global.conn);
  conn.onDelete = handler.deleteUpdate.bind(global.conn);
  conn.onMsgUpdate = typeof handler.messageUpdateUpdate === 'function' ? handler.messageUpdateUpdate.bind(global.conn) : null;
  conn.onCall = handler.callUpdate.bind(global.conn);
  conn.connectionUpdate = connectionUpdate.bind(global.conn);
  conn.credsUpdate = saveCreds.bind(global.conn, true);

  conn.ev.on('messages.upsert', async (msg) => {
    try {
      if (msg.messages?.[0]?.key?.fromMe) {
        const rawPropio = msg.messages[0]?.message || {};
        const txtPropio = rawPropio.conversation || rawPropio.extendedTextMessage?.text || rawPropio.imageMessage?.caption || rawPropio.videoMessage?.caption || rawPropio.documentMessage?.caption || '';
        const esBotonPropio = !!obtenerBotonId(rawPropio);
        const esComandoPropio = typeof txtPropio === 'string' && txtPropio.trim() && global.prefix?.test?.(txtPropio.trim());
        if (!esBotonPropio && !esComandoPropio) return;
      }
      const ignoreSender = msg.messages?.[0]?.key?.participant || msg.messages?.[0]?.key?.remoteJid;
      const primerMensaje = msg.messages?.[0]?.message || {};
      const botonId = obtenerBotonId(primerMensaje);
      if (botonId && String(botonId).startsWith(BOTON_VERIFICAR)) {
        await manejarRespuestaBoton(conn, msg);
        return;
      }
      if (botonId && buttonActions.esBotonAccion(botonId)) {
        await buttonActions.ejecutarAccion(conn, msg, botonId);
        return;
      }
      const textoEntrante = primerMensaje.conversation || primerMensaje.extendedTextMessage?.text || primerMensaje.imageMessage?.caption || primerMensaje.videoMessage?.caption || primerMensaje.documentMessage?.caption || '';
      if (typeof textoEntrante === 'string' && textoEntrante.includes(MARCA_LUNA)) {
        await manejarMarcaLuna(conn, msg);
        return;
      }
      if (typeof textoEntrante === 'string' && textoEntrante.trim().toLowerCase() === BOTON_VERIFICAR.toLowerCase()) {
        const chatId = msg.messages?.[0]?.key?.remoteJid || '';
        if (tieneDesafioPendiente(ignoreSender, chatId) || esBotIgnorado(ignoreSender, chatId) || estaDesafiadoAqui(ignoreSender, chatId)) {
          await manejarRespuestaBoton(conn, msg);
          return;
        }
      }
      if (esBotIgnorado(ignoreSender, msg.messages?.[0]?.key?.remoteJid)) {
        const ignJid = msg.messages?.[0]?.key?.remoteJid || '';
        console.log(chalk.cyan(`[Ignorado] usuario posible bot ${etiquetaUsuarioParaLog(ignoreSender, conn)}${ignJid ? ` en chat ${etiquetaChatParaLog(ignJid, conn)}` : ''}`));
        return;
      }
      await conn.handler(msg);
    } catch (err) {
      console.error('ERROR en handler de mensajes:', err.message);
    }
  });
  manejarEventosGrupo(conn);
  manejarStatusSniffer(conn);
  manejarCanalRelay(conn);
  manejarPhraseTriggers(conn);
  conn.ev.on('group-participants.update', conn.participantsUpdate);
  conn.ev.on('messages.delete', conn.onDelete);
  if (conn.onMsgUpdate) conn.ev.on('messages.update', conn.onMsgUpdate);
  conn.ev.on('call', conn.onCall);
  attachConnectionListener();
  conn.ev.on('creds.update', conn.credsUpdate);
  conn.ev.on('groups.update', async ([event]) => {
    try {
      try { invalidateGroupCount(); } catch {}
      if (!global.groupCache) return;
      const existing = global.groupCache.get(event.id);
      if (existing?.data) {
        const updated = { ...existing.data.groupMetadata, ...event };
        global.groupCache.set(event.id, {
          data: { ...existing.data, groupMetadata: updated },
          timestamp: Date.now()
        });
        try { guardarDesdeCache(event.id); } catch {}
        return;
      }
      const metadata = await conn.groupMetadata(event.id);
      if (metadata) {
        const participants = (metadata.participants || []).map(p => ({
          id: p.id || p.jid, lid: p.lid || null, admin: p.admin || null
        }));
        global.groupCache.set(event.id, {
          data: { groupMetadata: metadata, participants },
          timestamp: Date.now()
        });
        try { guardarDesdeCache(event.id); } catch {}
      }
    } catch {}
  });

  if (restatConn || !global.mentionListenerInitialized) {
    try {
      mentionListener(global.conn);
      global.mentionListenerInitialized = true;
    } catch (e) {
      console.error(chalk.red('[ ✖ ] Error inicializando mentionListener:'), e);
      global.mentionListenerInitialized = false;
    }
  }

  isInit = false;
  return true;
};

const pluginFolder = global.__dirname(join(__dirname, './plugins/index'));
const pluginFilter = (filename) => /\.js$/.test(filename);
global.plugins = {};
async function filesInit() {
  const _all = readdirSync(pluginFolder).filter(pluginFilter);
  const _plan = planPlugins(_all, pluginFolder, join(__dirname, './plugins-manifest.json'));
  Object.assign(global.plugins, _plan.lazy);
  const _files = _plan.eager;
  const _CONC = 20;
  const _pool = [];
  for (const filename of _files) {
    _pool.push((async () => {
      try {
        const file = global.__filename(join(pluginFolder, filename));
        const module = await import(file);
        global.plugins[filename] = module.default || module;
      } catch (e) {
        conn.logger.error(e);
        delete global.plugins[filename];
      }
    })());
    if (_pool.length >= _CONC) { await Promise.allSettled(_pool); _pool.length = 0; }
  }
  await Promise.allSettled(_pool);
  global.plugins = Object.fromEntries(Object.entries(global.plugins).sort(([a], [b]) => a.localeCompare(b)));
}
filesInit().then((_) => Object.keys(global.plugins)).catch(console.error);

global.reload = async (_ev, filename) => {
  if (pluginFilter(filename)) {
    const dir = global.__filename(join(pluginFolder, filename), true);
    if (filename in global.plugins) {
      if (existsSync(dir)) conn.logger.info(` updated plugin - '${filename}'`);
      else {
        conn.logger.warn(`deleted plugin - '${filename}'`);
        return delete global.plugins[filename];
      }
    } else conn.logger.info(`new plugin - '${filename}'`);
    const err = syntaxerror(readFileSync(dir), filename, {
      sourceType: 'module',
      allowAwaitOutsideFunction: true,
    });
    if (err) conn.logger.error(`syntax error while loading '${filename}'\n${format(err)}`);
    else {
      try {
        const module = (await import(`${global.__filename(dir)}?update=${Date.now()}`));
        global.plugins[filename] = module.default || module;
      } catch (e) {
        conn.logger.error(`error require plugin '${filename}\n${format(e)}'`);
      } finally {
        global.plugins = Object.fromEntries(Object.entries(global.plugins).sort(([a], [b]) => a.localeCompare(b)));
      }
    }
  }
};
Object.freeze(global.reload);
watch(pluginFolder, global.reload);
await global.reloadHandler();

startGroupCleanService();

async function _quickTest() {
  const test = await Promise.all([
    spawn('ffmpeg'),
    spawn('ffprobe'),
    spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-filter_complex', 'color', '-frames:v', '1', '-f', 'webp', '-']),
    spawn('convert'),
    spawn('magick'),
    spawn('gm'),
    spawn('find', ['--version']),
  ].map((p) => {
    return Promise.race([
      new Promise((resolve) => {
        p.on('close', (code) => { resolve(code !== 127); });
      }),
      new Promise((resolve) => {
        p.on('error', (_) => resolve(false));
      })
    ]);
  }));
  const [ffmpeg, ffprobe, ffmpegWebp, convert, magick, gm, find] = test;
  global.support = {ffmpeg, ffprobe, ffmpegWebp, convert, magick, gm, find};
  Object.freeze(global.support);
}

_quickTest().catch(console.error);
