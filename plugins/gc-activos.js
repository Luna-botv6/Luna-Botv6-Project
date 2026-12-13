import { getGroupDataForPlugin, buscarNombreEnParticipantes } from '../lib/funcion/pluginHelper.js';
import { cargarIdioma } from '../lib/funcion/cargarIdioma.js';
import { digitos, telefono } from '../lib/identidad.js';
import { contadorVacio, formatearDetalle, formatearTop, tipoDeMensaje } from '../lib/funcion/activos.js';
import { abrirGrupo, registrarMensaje, reiniciarGrupo } from '../lib/funcion/activos-store.js';

const ESPERA_MS = 4000;
const TOP_POR_DEFECTO = 10;
const TOP_MAXIMO = 20;
const REINICIOS = ['reset', 'reiniciar', 'limpiar', 'borrar', 'restart'];

const esperas = new Map();

function claveDe(jid, conn) {
  const tel = telefono(jid, conn);
  return tel ? `${tel}@s.whatsapp.net` : String(jid || '');
}

function mapaDeParticipantes(participants) {
  const mapa = new Map();
  for (const participante of participants || []) {
    const porId = digitos(participante.id);
    if (porId) mapa.set(porId, participante);
    const porLid = participante.lid ? digitos(participante.lid) : null;
    if (porLid && !mapa.has(porLid)) mapa.set(porLid, participante);
  }
  return mapa;
}

function etiquetaDe(item, participante, participants) {
  const id = participante?.id || '';
  if (id.endsWith('@s.whatsapp.net')) return { texto: `@${digitos(id)}`, mencion: id };
  if (item.esTelefono) return { texto: `@${item.tel}`, mencion: `${item.tel}@s.whatsapp.net` };
  const nombre = participante?.name || buscarNombreEnParticipantes(participants, participante?.id || participante?.lid) || '';
  return { texto: nombre ? `*${nombre}*` : '*desconocido*', mencion: null };
}

function armarRanking(conn, grupo, participants) {
  if (!grupo) return [];
  const porTelefono = new Map();
  for (const [clave, datos] of grupo.usuarios) {
    const tel = telefono(clave, conn) || digitos(clave) || clave;
    let item = porTelefono.get(tel);
    if (!item) {
      item = { tel, contador: contadorVacio(0), esTelefono: false };
      porTelefono.set(tel, item);
    }
    item.contador.total += datos.total;
    item.contador.texto += datos.texto;
    item.contador.sticker += datos.sticker;
    item.contador.imagen += datos.imagen;
    item.contador.video += datos.video;
    item.contador.audio += datos.audio;
    item.contador.ultimo = Math.max(item.contador.ultimo, datos.ultimo || 0);
    if (String(clave).endsWith('@s.whatsapp.net')) item.esTelefono = true;
  }
  const porTelDelGrupo = mapaDeParticipantes(participants);
  const items = [...porTelefono.values()]
    .map(item => {
      const participante = porTelDelGrupo.get(item.tel) || null;
      return { ...item, participante, etiqueta: etiquetaDe(item, participante, participants) };
    })
    .filter(item => !participants.length || item.participante || item.esTelefono);
  items.sort((a, b) => b.contador.total - a.contador.total || b.contador.ultimo - a.contador.ultimo);
  return items;
}

function nombreDelGrupo(conn, chat) {
  try {
    const cache = global.groupCache?.get(chat)?.data;
    const nombre = conn.chats?.[chat]?.subject || conn.chats?.[chat]?.name
      || cache?.groupMetadata?.subject || cache?.subject || '';
    if (nombre && !/^[\d\s+()-]+$/.test(String(nombre))) return String(nombre).slice(0, 60);
  } catch {}
  return '';
}

const handler = async (m, { conn, args, command, isOwner, isROwner }) => {
  if (!m.isGroup) return;

  const idioma = (typeof global.getIdioma === 'function' ? global.getIdioma(m) : null)
    || global.db?.data?.chats?.[m.chat]?.language || global.defaultLenguaje || 'es';
  const traduccion = await cargarIdioma(idioma, 'gc_activos').catch(() => null);
  const t = traduccion?.plugins?.gc_activos || {};

  const ahora = Date.now();
  const grupoData = await getGroupDataForPlugin(conn, m.chat, m.sender).catch(() => ({}));
  const participants = grupoData?.participants || [];
  const esAdmin = grupoData?.isAdmin === true;
  const nombreGrupo = nombreDelGrupo(conn, m.chat) || t.desconocido || 'desconocido';

  if (REINICIOS.includes(String(args?.[0] || '').toLowerCase())) {
    if (!esAdmin && !isOwner && !isROwner) return m.reply(t.solo_admin || '🚫 Solo un administrador puede reiniciar el contador.');
    reiniciarGrupo(m.chat);
    return m.reply(t.reiniciado || '✅ Listo, reinicié el contador de este grupo. Vuelvo a contar desde cero.');
  }

  if (ahora - (esperas.get(m.chat) || 0) < ESPERA_MS && !isOwner && !isROwner) return;
  esperas.set(m.chat, ahora);
  if (esperas.size > 500) {
    for (const chat of esperas.keys()) {
      if (esperas.size <= 400) break;
      esperas.delete(chat);
    }
  }

  const grupo = abrirGrupo(m.chat);
  const items = armarRanking(conn, grupo, participants);
  const totalMensajes = items.reduce((suma, item) => suma + item.contador.total, 0);

  const esDetalle = String(command || '').toLowerCase() === 'activo';
  const mencion = m.mentionedJid?.[0] || null;
  const citado = esDetalle ? (m.quoted?.sender || m.quoted?.participant) : null;
  const objetivo = mencion || citado || (esDetalle ? m.sender : null);

  if (objetivo) {
    const tel = telefono(objetivo, conn) || digitos(objetivo);
    const porTelDelGrupo = mapaDeParticipantes(participants);
    const participante = porTelDelGrupo.get(tel) || null;
    if (!participante && participants.length) return m.reply(t.no_encuentro || '🤔 No encuentro a ese usuario en el grupo.');

    const item = items.find(i => i.tel === tel) || null;
    const etiqueta = item?.etiqueta || etiquetaDe(
      { tel, esTelefono: String(objetivo).endsWith('@s.whatsapp.net') },
      participante,
      participants
    );
    const posicion = item ? items.findIndex(i => i.tel === tel) : -1;
    const puesto = posicion >= 0
      ? `#${posicion + 1} ${t.de || 'de'} ${items.length}`
      : `— ${t.de || 'de'} ${items.length}`;

    const texto = formatearDetalle({
      textos: t,
      grupo: nombreGrupo,
      etiqueta: etiqueta.texto,
      puesto,
      contador: item?.contador || contadorVacio(0),
      nota: t.nota
    });
    return conn.sendMessage(m.chat, {
      text: texto,
      mentions: etiqueta.mencion ? [etiqueta.mencion] : []
    }, { quoted: m });
  }

  if (!items.length) return m.reply(t.sin_datos || '🌱 Todavía no tengo mensajes contados en este grupo.');

  const pedido = parseInt(args?.[0], 10);
  const limite = Math.min(TOP_MAXIMO, Math.max(1, Number.isFinite(pedido) ? pedido : TOP_POR_DEFECTO));
  const elegidos = items.slice(0, limite);

  const texto = formatearTop({
    textos: t,
    grupo: nombreGrupo,
    miembros: participants.length || items.length,
    mensajes: totalMensajes,
    desde: grupo?.desde,
    filas: elegidos.map(item => ({
      etiqueta: item.etiqueta.texto,
      total: item.contador.total,
      texto: item.contador.texto,
      sticker: item.contador.sticker,
      imagen: item.contador.imagen,
      video: item.contador.video,
      audio: item.contador.audio
    })),
    nota: t.nota
  });

  return conn.sendMessage(m.chat, {
    text: texto,
    mentions: elegidos.map(item => item.etiqueta.mencion).filter(Boolean)
  }, { quoted: m });
};

handler.all = async function (m) {
  try {
    if (!m?.isGroup || !m.sender) return;
    if (m.isBaileys || m.key?.fromMe) return;
    const tipo = tipoDeMensaje(m);
    if (!tipo) return;

    const clave = claveDe(m.sender, this);
    if (!clave) return;

    registrarMensaje(m.chat, clave, tipo);
  } catch {}
};

handler.command = /^(activos?|topactivos|ranking)$/i;
handler.tags = ['group'];
handler.group = true;

export default handler;
