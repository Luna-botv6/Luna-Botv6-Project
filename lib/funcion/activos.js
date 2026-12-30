const SEPARADOR = '┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄';
const MEDALLAS = ['🥇', '🥈', '🥉'];

const RE_AMABILIDAD = /\b(gracias|grax|gracia|agradecid[oa]|agradezco|por favor|porfa|porfavor|hola|buen dia|buenos dias|buenas tardes|buenas noches|lo siento|perdon|perdoname|disculpa|disculpas|disculpe|disculpen|bendiciones|saludos|felicidades|feliz cumpleanos|feliz dia|te quiero|te aprecio|eres (muy )?(buen[oa]|amable|genial|grande)|que tengas (un )?(buen|feliz)|buen provecho|cuidate|un abrazo|abrazo)\b/;
const RE_TOXICIDAD = /\b(mierda|puta|puto|putas|putos|pendej[oa]s?|pelotud[oa]s?|bolud[oa]s?|forr[oa]s?|conchud[oa]s?|hij[oa]s? de puta|hdp|imbecil|imbeciles|idiota|idiotas|estupid[oa]s?|verga|maric[oa]n?|marica|gilipollas|cabron|cabrona|gonorrea|malparid[oa]s?|ojete|chinga|chingar|pajero|pajera|mogolic[oa]s?|retrasad[oa]s?|tarad[oa]s?|sorete|cagon|capull[oa]s?|zorras?|perras?|culero|mamon|mamona|joder|hostia|carajo|cojones|subnormal|mongolo|maldit[oa]s?|basura|inutil|inutiles|callate|chupala|chupame)\b/;

export const TIPOS_ACTIVOS = ['texto', 'sticker', 'imagen', 'video', 'audio'];

export function contadorVacio(ahora = Date.now()) {
  return {
    total: 0,
    texto: 0,
    sticker: 0,
    imagen: 0,
    video: 0,
    audio: 0,
    ultimo: ahora,
    primero: ahora,
    amabilidad: 0,
    toxicidad: 0,
    comandos: 0,
    descargas: 0,
    hito: 0
  };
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

export function textoDeMensaje(m) {
  const msg = contenidoReal(m?.message);
  return msg.conversation || msg.extendedTextMessage?.text || msg.imageMessage?.caption
    || msg.videoMessage?.caption || msg.documentMessage?.caption || '';
}

export function clasificarTexto(texto) {
  const normalizado = String(texto || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (!normalizado) return { amabilidad: false, toxicidad: false };
  return { amabilidad: RE_AMABILIDAD.test(normalizado), toxicidad: RE_TOXICIDAD.test(normalizado) };
}

export function hitoSiguiente(total) {
  const n = Number(total) || 0;
  if (n < 100) return 100;
  if (n < 500) return 500;
  return (Math.floor(n / 1000) + 1) * 1000;
}

export function hitoCruzado(anterior, nuevo) {
  const a = Number(anterior) || 0;
  const n = Number(nuevo) || 0;
  if (n <= a) return 0;
  if (a < 100 && n >= 100) return 100;
  if (a < 500 && n >= 500) return 500;
  const inicio = Math.max(1000, Math.floor(a / 1000) * 1000);
  for (let hito = inicio; hito <= n; hito += 1000) {
    if (hito > a) return hito;
  }
  return 0;
}

export function metasProximas(total, cantidad = 4) {
  const n = Number(total) || 0;
  const salida = [];
  for (const hito of [100, 500]) if (hito > n) salida.push(hito);
  let hito = Math.max(1000, Math.floor(n / 1000 + 1) * 1000);
  while (salida.length < cantidad) {
    if (!salida.includes(hito)) salida.push(hito);
    hito += 1000;
  }
  return salida.slice(0, cantidad);
}

export function barraProgreso(porcentaje) {
  const valor = Math.max(0, Math.min(100, Math.round(Number(porcentaje) || 0)));
  const llenas = Math.round(valor / 10);
  return `> ${'▰'.repeat(llenas)}${'▱'.repeat(10 - llenas)} ${valor}%`;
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

export function formatearDetalle({ textos = {}, grupo, etiqueta, puesto, contador = contadorVacio(0), nota, proxima, faltan, porcentaje }) {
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
    `> 😊 *${textos.amabilidad || 'Amabilidad'}:* ${c.amabilidad || 0}`,
    `> 😤 *${textos.toxicidad || 'Toxicidad'}:* ${c.toxicidad || 0}`,
    `> 🤖 *${textos.comandos || 'Comandos usados'}:* ${c.comandos || 0}`,
    `> 📥 *${textos.descargas || 'Descargas'}:* ${c.descargas || 0}`,
    '',
    SEPARADOR
  ];
  if (c.primero) lineas.push(`🕒 *${textos.activo_desde || 'Activo desde'}:* ${tiempoDesde(c.primero, textos)}`);
  lineas.push(`🕒 *${textos.ultima || 'Última actividad'}:* ${c.total ? tiempoDesde(c.ultimo, textos) : (textos.nunca || 'sin mensajes todavía')}`);
  if (proxima) {
    lineas.push('', SEPARADOR, `🎯 *${textos.proxima_meta || 'Próxima meta'}:* ${proxima} ${textos.meta_sufijo || 'mensajes'}`);
    lineas.push(barraProgreso(porcentaje));
    if (Number(faltan) > 0) lineas.push(`> ${(textos.faltan || '¡Le faltan solo {n}!').replace('{n}', String(faltan))}`);
  }
  if (nota) lineas.push('', `_${nota}_`);
  return lineas.join('\n');
}

export function formatearLogro({ textos = {}, grupo, nombre, meta, contador = contadorVacio(0), puesto, proxima, faltan, porcentaje, metas = [] }) {
  const c = contador;
  const lineas = [
    textos.logro_titulo || '🏆 *¡NUEVO LOGRO DESBLOQUEADO!*',
    SEPARADOR,
    (textos.logro_texto || '👤 *{nombre}* llegó a los *{meta}* mensajes en el grupo.')
      .replace('{nombre}', nombre || textos.desconocido || 'desconocido')
      .replace('{meta}', String(meta)),
    textos.logro_gracias || '🎉 ¡Gracias por ser tan activo!',
    SEPARADOR,
    `🏛️ *${textos.grupo || 'Grupo'}:* ${grupo || textos.desconocido || 'desconocido'}`,
    `🕒 *${textos.activo_desde || 'Activo desde'}:* ${tiempoDesde(c.primero || c.ultimo, textos)}`
  ];
  if (puesto) lineas.push(`🏅 *${textos.puesto || 'Puesto'}:* ${puesto}`);
  lineas.push(SEPARADOR, `📊 *${textos.su_actividad || 'Su huella en el grupo'}*`);
  lineas.push(`> 💬 *${textos.mensajes || 'Mensajes'}:* ${c.total}`);
  lineas.push(`> ✍️ ${c.texto} · 🎭 ${c.sticker}`);
  lineas.push(`> 🖼️ ${c.imagen} · 🎬 ${c.video}`);
  lineas.push(`> 🎧 ${c.audio}`);
  lineas.push(`> 😊 *${textos.amabilidad || 'Amabilidad'}:* ${c.amabilidad || 0}`);
  lineas.push(`> 😤 *${textos.toxicidad || 'Toxicidad'}:* ${c.toxicidad || 0}`);
  lineas.push(`> 🤖 *${textos.comandos || 'Comandos usados'}:* ${c.comandos || 0}`);
  lineas.push(`> 📥 *${textos.descargas || 'Descargas'}:* ${c.descargas || 0}`);
  if (proxima) {
    lineas.push('', SEPARADOR, `🎯 *${textos.proxima_meta || 'Próxima meta'}:* ${proxima} ${textos.meta_sufijo || 'mensajes'}`);
    lineas.push(barraProgreso(porcentaje));
    if (Number(faltan) > 0) lineas.push(`> ${(textos.faltan || '¡Le faltan solo {n}!').replace('{n}', String(faltan))}`);
  }
  if (metas.length) lineas.push('', `🏁 *${textos.proximas_metas || 'Próximas metas'}:* ${metas.join(' · ')}`);
  return lineas.join('\n');
}
