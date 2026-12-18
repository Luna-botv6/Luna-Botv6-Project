import fs from 'fs';
import path from 'path';
import { recetasStore } from './recetas-store.js';
import { compilarReceta, correrPrograma } from './recetas-motor.js';
import { puedeUsarComando, eliminarComando as eliminarPermisosComando } from './custom-command-group-permissions.js';
import { getGroupDataForPlugin } from './pluginHelper.js';
import { matchPrefix } from './commandParser.js';

const partidas = new Map();
const MAX_PARTIDAS = 2000;
let barridoIniciado = false;
let manejadorActual = null;

function claveDe(conn, chat, sender) {
  return `${conn?.user?.jid || ''}|${chat}|${sender}`;
}

function textoDeMensaje(message) {
  return message?.message?.conversation
    || message?.message?.extendedTextMessage?.text
    || '';
}

function remitenteDe(message) {
  return message?.participant || message?.key?.participant || message?.key?.remoteJid || '';
}

async function enviar(conn, estado, mensaje, efecto) {
  const contenido = { text: efecto.texto };
  if (efecto.mencion === 'autor') {
    contenido.text = `@${String(estado.sender).split('@')[0]}\n${efecto.texto}`;
    contenido.mentions = [estado.sender];
  } else if (efecto.mencion === 'todos_oculto' && String(estado.chat).endsWith('@g.us')) {
    contenido.mentionAll = true;
  } else if (efecto.mencion === 'todos_lista' && String(estado.chat).endsWith('@g.us')) {
    try {
      const datos = await getGroupDataForPlugin(conn, estado.chat, estado.sender);
      const participantes = (datos?.participants || []).map((p) => p.id).filter(Boolean);
      if (participantes.length) {
        const lineas = participantes.map((jid) => `┃>@${String(jid).split('@')[0]}`).join('\n');
        contenido.text = `${contenido.text}\n\n${lineas}`;
        contenido.mentions = [...new Set(participantes)];
      }
    } catch {}
  }
  await conn.sendMessage(estado.chat, contenido, mensaje ? { quoted: mensaje } : {});
}

async function correrYGuardar(estado, programa, conn, mensaje) {
  const clave = claveDe(conn, estado.chat, estado.sender);
  const manejar = async (efecto) => {
    await enviar(conn, estado, mensaje, efecto);
    if (efecto.tipo === 'preguntar') return { pausa: true };
    return undefined;
  };
  const resultado = await correrPrograma(programa, estado, manejar);
  if (resultado.pausado) {
    partidas.set(clave, {
      receta: estado.receta,
      actualizado: estado.actualizado,
      chat: estado.chat,
      sender: estado.sender,
      pc: estado.pc,
      variables: { ...estado.variables },
      contadores: { ...estado.contadores },
      variable: resultado.efecto.variable,
      esperaHasta: Date.now() + resultado.efecto.espera * 1000,
      conn
    });
    if (partidas.size > MAX_PARTIDAS) {
      const primera = partidas.keys().next().value;
      if (primera && primera !== clave) partidas.delete(primera);
    }
    iniciarBarrido();
    return;
  }
  partidas.delete(clave);
  if (resultado.agotado) {
    console.log(`[recetas] Corté la receta «${estado.receta}» porque dio demasiadas vueltas.`);
  }
}

export async function ejecutarReceta(nombre, m, conn) {
  try {
    const receta = recetasStore.obtener(nombre);
    if (!receta) return;
    if (!m?.chat || !m?.sender) return;
    const chat = String(m.chat);
    if (chat.endsWith('@g.us') && !puedeUsarComando(nombre, chat)) return;
    const clave = claveDe(conn, chat, m.sender);
    partidas.delete(clave);
    const programa = compilarReceta(receta.pasos);
    const estado = {
      receta: nombre,
      actualizado: receta.actualizado,
      chat,
      sender: m.sender,
      pc: 0,
      variables: {},
      contadores: {}
    };
    await correrYGuardar(estado, programa, conn, m);
  } catch (e) {
    console.log(`[recetas] Me falló la receta «${nombre}»: ${e?.message || e}`);
  }
}

async function intentarContinuar(conn, message, texto) {
  const chat = message?.key?.remoteJid;
  const sender = remitenteDe(message);
  if (!chat || !sender) return;
  const clave = claveDe(conn, chat, sender);
  const partida = partidas.get(clave);
  if (!partida) return;
  if (Date.now() > partida.esperaHasta) return;
  const prefijo = conn?.prefix || global.prefix;
  if (prefijo && matchPrefix(String(texto).trim(), prefijo)) return;
  partidas.delete(clave);
  const receta = recetasStore.obtener(partida.receta);
  if (!receta || receta.actualizado !== partida.actualizado) return;
  const estado = {
    receta: partida.receta,
    actualizado: partida.actualizado,
    chat: partida.chat,
    sender: partida.sender,
    pc: partida.pc + 1,
    variables: { ...partida.variables, [partida.variable]: texto },
    contadores: { ...partida.contadores }
  };
  await correrYGuardar(estado, compilarReceta(receta.pasos), conn, message);
}

export function manejarRespuestasRecetas(conn) {
  if (manejadorActual) conn.ev.off('messages.upsert', manejadorActual);
  manejadorActual = async ({ messages, type }) => {
    if (type !== 'notify') return;
    for (const message of messages || []) {
      try {
        if (!message?.message || message.key?.fromMe) continue;
        const texto = textoDeMensaje(message);
        if (!texto) continue;
        await intentarContinuar(conn, message, texto);
      } catch (e) {
        console.log(`[recetas] Me falló la continuación de una receta: ${e?.message || e}`);
      }
    }
  };
  conn.ev.on('messages.upsert', manejadorActual);
  iniciarBarrido();
}

async function barrerVencidas() {
  const ahora = Date.now();
  for (const [clave, partida] of [...partidas.entries()]) {
    if (partida.esperaHasta > ahora) continue;
    partidas.delete(clave);
    try {
      const receta = recetasStore.obtener(partida.receta);
      if (!receta || receta.actualizado !== partida.actualizado) continue;
      const estado = {
        receta: partida.receta,
        actualizado: partida.actualizado,
        chat: partida.chat,
        sender: partida.sender,
        pc: partida.pc + 1,
        variables: { ...partida.variables, [partida.variable]: '' },
        contadores: { ...partida.contadores }
      };
      await correrYGuardar(estado, compilarReceta(receta.pasos), partida.conn, null);
    } catch (e) {
      console.log(`[recetas] Me falló el vencimiento de una pregunta: ${e?.message || e}`);
    }
  }
}

function iniciarBarrido() {
  if (barridoIniciado) return;
  barridoIniciado = true;
  const timer = setInterval(() => { barrerVencidas().catch(() => {}); }, 5000);
  timer.unref?.();
}

async function registrarReceta(nombre) {
  const dir = './custom-commands';
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const fileName = `${nombre}.js`;
  const filePath = path.resolve(dir, fileName);
  const codigo = [
    'const handler = async (m, { conn }) => {',
    `  if (typeof global.ejecutarReceta === 'function') await global.ejecutarReceta(${JSON.stringify(nombre)}, m, conn)`,
    '}',
    `handler.help = [${JSON.stringify(nombre)}]`,
    "handler.tags = ['custom']",
    `handler.command = /^${nombre}$/i`,
    'export default handler',
    ''
  ].join('\n');
  fs.writeFileSync(filePath, codigo);
  delete global.plugins[`custom-commands/${fileName}`];
  const modulo = await import(`file://${filePath}?t=${Date.now()}`);
  const plugin = modulo.default || modulo;
  global.plugins[`custom-commands/${fileName}`] = plugin;
  if (global.customCommandsCache) global.customCommandsCache.set(fileName, plugin);
  return { fileName };
}

function eliminarReceta(nombre) {
  const fileName = `${nombre}.js`;
  const filePath = path.resolve('./custom-commands', fileName);
  if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  delete global.plugins[`custom-commands/${fileName}`];
  if (global.customCommandsCache) global.customCommandsCache.delete(fileName);
  eliminarPermisosComando(nombre);
  for (const [clave, partida] of [...partidas.entries()]) {
    if (partida.receta === nombre) partidas.delete(clave);
  }
}

export function limpiarPartidasRecetas() {
  partidas.clear();
}

global.ejecutarReceta = ejecutarReceta;

export { registrarReceta, eliminarReceta, barrerVencidas as revisarVencidasRecetas };
