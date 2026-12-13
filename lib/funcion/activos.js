const SEPARADOR = '┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄';
const MEDALLAS = ['🥇', '🥈', '🥉'];

export const TIPOS_ACTIVOS = ['texto', 'sticker', 'imagen', 'video', 'audio'];

export function contadorVacio(ahora = Date.now()) {
  return { total: 0, texto: 0, sticker: 0, imagen: 0, video: 0, audio: 0, ultimo: ahora };
}

function contenidoReal(mensaje) {
  let actual = mensaje || {};
  for (let i = 0; i < 4; i++) {
    const siguiente = actual.ephemeralMessage?.message
      || actual.viewOnceMessage?.message
      || actual.viewOnceMessageV2?.message
      || actual.viewOnceMessageV2Extension?.message
      || actual.documentWithCaptionMessage?.message
      || actual.audioStickerMessage?.message;
    if (!siguiente) break;
    actual = siguiente;
  }
  return actual;
}

export function tipoDeMensaje(m) {
  const msg = contenidoReal(m?.message);
  if (msg.stickerMessage) return 'sticker';
  if (msg.imageMessage) return 'imagen';
  if (msg.videoMessage || msg.ptvMessage) return 'video';
  if (msg.audioMessage) return 'audio';
  if (msg.conversation || msg.extendedTextMessage?.text || msg.documentMessage
    || msg.buttonsResponseMessage || msg.listResponseMessage || msg.templateButtonReplyMessage
    || msg.interactiveResponseMessage) return 'texto';
  return null;
}

export function sumarContador(contador, tipo) {
  if (!contador || !TIPOS_ACTIVOS.includes(tipo)) return contador;
  contador[tipo] += 1;
  contador.total += 1;
  contador.ultimo = Date.now();
  return contador;
}

export function tiempoDesde(ms, textos = {}) {
  const ahora = Date.now();
  const pasado = Math.max(0, ahora - (Number(ms) || ahora));
  if (pasado < 60000) return textos.hace_momento || 'recién';
  const minutos = Math.floor(pasado / 60000);
  const horas = Math.floor(minutos / 60);
  const dias = Math.floor(horas / 24);
  const partes = [];
  if (dias) partes.push(`${dias}${textos.unidad_d || 'd'}`);
  if (horas % 24) partes.push(`${horas % 24}${textos.unidad_h || 'h'}`);
  if (!dias && minutos % 60) partes.push(`${minutos % 60}${textos.unidad_m || 'm'}`);
  return (textos.hace || 'hace {t}').replace('{t}', partes.slice(0, 2).join(' '));
}

export function formatearTop({ textos = {}, grupo, miembros, mensajes, desde, filas = [], nota }) {
  const lineas = [
    textos.titulo || '✨ *ACTIVOS DEL GRUPO*',
    SEPARADOR,
    `🏛️ *${textos.grupo || 'Grupo'}:* ${grupo || 'desconocido'}`,
    `👥 *${textos.miembros || 'Participantes'}:* ${miembros}`,
    `💬 *${textos.mensajes || 'Mensajes contados'}:* ${mensajes}`,
    `⏱️ *${textos.desde || 'Contando desde'}:* ${tiempoDesde(desde, textos)}`,
    SEPARADOR,
    ''
  ];
  filas.forEach((fila, indice) => {
    const puesto = MEDALLAS[indice] || `${indice + 1}.`;
    lineas.push(`> ${puesto} ${fila.etiqueta} ┃ *${fila.total}*`);
    lineas.push(`> ├ ✍️ ${fila.texto} · 🎭 ${fila.sticker}`);
    lineas.push(`> ├ 🖼️ ${fila.imagen} · 🎬 ${fila.video}`);
    lineas.push(`> └ 🎧 ${fila.audio}`);
  });
  lineas.push('');
  if (nota) lineas.push(`_${nota}_`);
  return lineas.join('\n');
}

export function formatearDetalle({ textos = {}, grupo, etiqueta, puesto, contador = contadorVacio(0), nota }) {
  const c = contador;
  const lineas = [
    textos.titulo_detalle || '✨ *ACTIVIDAD*',
    SEPARADOR,
    `👤 ${etiqueta}`,
    `🏛️ *${textos.grupo || 'Grupo'}:* ${grupo || 'desconocido'}`,
    `🏆 *${textos.puesto || 'Puesto'}:* ${puesto}`,
    SEPARADOR,
    '',
    `> 💬 *${textos.mensajes || 'Mensajes'}:* ${c.total}`,
    `> ✍️ *${textos.texto || 'Texto'}:* ${c.texto}`,
    `> 🎭 *${textos.stickers || 'Stickers'}:* ${c.sticker}`,
    `> 🖼️ *${textos.imagenes || 'Imágenes'}:* ${c.imagen}`,
    `> 🎬 *${textos.videos || 'Videos'}:* ${c.video}`,
    `> 🎧 *${textos.audios || 'Audios'}:* ${c.audio}`,
    '',
    SEPARADOR,
    `🕒 *${textos.ultima || 'Última actividad'}:* ${c.total ? tiempoDesde(c.ultimo, textos) : (textos.nunca || 'sin mensajes todavía')}`
  ];
  if (nota) lineas.push('', `_${nota}_`);
  return lineas.join('\n');
}
