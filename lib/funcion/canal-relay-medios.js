import { DEFAULT_ORIGIN, getUrlFromDirectPath } from '@whiskeysockets/baileys';

const TOPES = {
  imagen: 16 * 1024 * 1024,
  video: 64 * 1024 * 1024,
  sticker: 4 * 1024 * 1024,
  audio: 16 * 1024 * 1024
};

const TOPE_POR_DEFECTO = 16 * 1024 * 1024;
const TIMEOUT_MS = 90000;

export function urlDeMedioDeCanal(contenido) {
  if (!contenido) return null;
  if (contenido.url) return contenido.url;
  if (contenido.directPath) return getUrlFromDirectPath(contenido.directPath);
  return null;
}

export async function bajarMedioCrudo(contenido, tipo, { fetchImpl = fetch, timeoutMs = TIMEOUT_MS } = {}) {
  const url = urlDeMedioDeCanal(contenido);
  if (!url) throw new Error('el mensaje del canal no trae el archivo');

  const tope = TOPES[tipo] || TOPE_POR_DEFECTO;
  const control = new AbortController();
  const reloj = setTimeout(() => control.abort(), timeoutMs);

  try {
    const respuesta = await fetchImpl(url, { signal: control.signal, headers: { Origin: DEFAULT_ORIGIN } });
    if (!respuesta.ok) throw new Error('el canal no me dejó bajar el archivo (HTTP ' + respuesta.status + ')');

    const declarado = Number(respuesta.headers?.get?.('content-length') || 0);
    if (declarado > tope) throw new Error('el archivo del canal pesa más de lo que aguanto');

    const partes = [];
    let total = 0;
    for await (const parte of respuesta.body) {
      total += parte.length;
      if (total > tope) throw new Error('el archivo del canal pesa más de lo que aguanto');
      partes.push(Buffer.from(parte));
    }
    return Buffer.concat(partes);
  } finally {
    clearTimeout(reloj);
  }
}
