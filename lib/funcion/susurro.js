import { AsyncLocalStorage } from 'node:async_hooks';

const almacen = new AsyncLocalStorage();
const PREFIJO = '🔒 Solo para vos:\n';

export function ejecutarEnSusurro(datos, fn) {
  return almacen.run(datos, fn);
}

export function contextoDeSusurro() {
  return almacen.getStore() || null;
}

export function limpiarMenciones(texto) {
  if (typeof texto !== 'string') return texto;
  return texto.replace(/@\d+/g, '').replace(/[ \t]{2,}/g, ' ').trim();
}

function conEncabezado(texto) {
  if (typeof texto !== 'string') return texto;
  if (texto.startsWith('🔒')) return texto;
  return PREFIJO + texto;
}

export function contenidoSusurro(contenido, destino, opciones = {}) {
  if (!contenido || typeof contenido !== 'object') return contenido;
  const { limpiar = false, encabezado = true } = opciones;
  const nuevo = { ...contenido };
  const preparar = (valor) => {
    let texto = valor;
    if (limpiar) texto = limpiarMenciones(texto);
    if (encabezado) texto = conEncabezado(texto);
    return texto;
  };
  if (typeof nuevo.text === 'string') nuevo.text = preparar(nuevo.text);
  else if (typeof nuevo.caption === 'string') nuevo.caption = preparar(nuevo.caption);
  const previas = Array.isArray(nuevo.mentions) ? nuevo.mentions : [];
  nuevo.mentions = [...new Set([...previas, destino])];
  return nuevo;
}

export function aplicarContextoSusurro(jid, contenido, opciones = {}) {
  const ctx = almacen.getStore();
  if (!ctx || ctx.chat !== jid || !contenido || typeof contenido !== 'object') return { contenido, opciones };
  if (opciones.specificRecipient?.length) return { contenido, opciones };
  if (contenido.delete || contenido.edit || contenido.react || contenido.reaction || contenido.poll || contenido.pollUpdate) {
    return { contenido, opciones };
  }
  const nuevo = contenidoSusurro(contenido, ctx.destino, { limpiar: false, encabezado: true });
  const nuevas = { ...opciones, specificRecipient: [ctx.destino], mentions: nuevo.mentions };
  return { contenido: nuevo, opciones: nuevas };
}

export async function enviarSusurroA(conn, chatId, destino, contenido, opciones = {}) {
  if (!conn?.sendMessage || !chatId || !destino) throw new Error('Me faltó el destinatario o el chat para el susurro');
  const base = typeof contenido === 'string' ? { text: contenido } : { ...contenido };
  if (typeof base.text === 'string' && !base.text.trim()) throw new Error('No tengo texto para susurrar');
  const listo = contenidoSusurro(base, destino, { limpiar: true, encabezado: true });
  return conn.sendMessage(chatId, listo, { ...opciones, specificRecipient: [destino] });
}

export async function enviarSusurro(conn, m, contenido, extra = {}) {
  const destino = extra.destino || m?.mentionedJid?.[0] || m?.quoted?.sender || m?.quoted?.participant;
  if (!destino) throw new Error('No encontré a quién susurrarle');
  return enviarSusurroA(conn, m.chat, destino, contenido, extra.opciones || {});
}

export function esSusurroValido(version) {
  const [mayor, menor] = String(version || '0.0.0').split('.').map(Number);
  return mayor > 8 || (mayor === 8 && menor >= 3);
}
