import fs from 'fs';
import path from 'path';

const RUTA_ARCHIVO = path.join(process.cwd(), 'database', 'canal-relay.json');
const MAX_DESTINOS = 500;
const TIPOS = ['texto', 'imagen', 'video', 'sticker', 'audio', 'encuesta'];

let cache = null;

function cargarCache() {
  if (cache) return cache;
  try {
    const contenido = fs.readFileSync(RUTA_ARCHIVO, 'utf-8');
    cache = JSON.parse(contenido);
  } catch {
    cache = { vinculaciones: {} };
  }
  if (!cache || typeof cache !== 'object' || !cache.vinculaciones || typeof cache.vinculaciones !== 'object') {
    cache = { vinculaciones: {} };
  }
  for (const codigo in cache.vinculaciones) {
    const v = cache.vinculaciones[codigo];
    if (!v || typeof v !== 'object') {
      delete cache.vinculaciones[codigo];
      continue;
    }
    if (!Array.isArray(v.destinos)) v.destinos = [];
    if (!v.nombresDestino || typeof v.nombresDestino !== 'object') v.nombresDestino = {};
    if (!v.tipos || typeof v.tipos !== 'object') {
      v.tipos = { texto: true, imagen: true, video: true, sticker: true, audio: true, encuesta: false };
    }
    v.activo = v.activo !== false;
  }
  return cache;
}

function guardarCache(data) {
  cache = data;
  const dir = path.dirname(RUTA_ARCHIVO);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const rutaTmp = `${RUTA_ARCHIVO}.tmp`;
  fs.writeFileSync(rutaTmp, JSON.stringify(data, null, 2));
  fs.renameSync(rutaTmp, RUTA_ARCHIVO);
}

function generarCodigo() {
  const caracteres = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let codigo = '';
  for (let i = 0; i < 4; i++) {
    codigo += caracteres[Math.floor(Math.random() * caracteres.length)];
  }
  return codigo;
}

function alcanza(data, desdeJid, objetivoJid, visitados = new Set()) {
  if (desdeJid === objetivoJid) return true;
  if (visitados.has(desdeJid)) return false;
  visitados.add(desdeJid);
  for (const codigo in data.vinculaciones) {
    const v = data.vinculaciones[codigo];
    if (v.principal !== desdeJid) continue;
    for (const destino of v.destinos) {
      if (alcanza(data, destino, objetivoJid, visitados)) return true;
    }
  }
  return false;
}

function crearPrincipal(jidPrincipal, nombre) {
  const data = cargarCache();

  for (const codigo in data.vinculaciones) {
    if (data.vinculaciones[codigo].principal === jidPrincipal) {
      if (nombre && !data.vinculaciones[codigo].nombre) {
        data.vinculaciones[codigo].nombre = nombre;
        guardarCache(data);
      }
      return { ok: true, codigo, existente: true };
    }
  }

  let codigo = generarCodigo();
  while (data.vinculaciones[codigo]) {
    codigo = generarCodigo();
  }

  data.vinculaciones[codigo] = {
    principal: jidPrincipal,
    nombre: nombre || null,
    destinos: [],
    nombresDestino: {},
    tipos: { texto: true, imagen: true, video: true, sticker: true, audio: true, encuesta: false },
    activo: true,
    creado: Date.now()
  };

  guardarCache(data);
  return { ok: true, codigo, existente: false };
}

function vincularDestino(codigo, jidDestino, nombre) {
  const data = cargarCache();
  const vinculacion = data.vinculaciones[codigo];

  if (!vinculacion) return { ok: false, error: 'codigo_invalido' };
  if (!jidDestino) return { ok: false, error: 'destino_invalido' };
  if (vinculacion.principal === jidDestino) return { ok: false, error: 'mismo_grupo' };
  if (vinculacion.destinos.includes(jidDestino)) return { ok: false, error: 'ya_vinculado' };
  if (vinculacion.destinos.length >= MAX_DESTINOS) return { ok: false, error: 'limite_destinos' };
  if (alcanza(data, jidDestino, vinculacion.principal)) return { ok: false, error: 'bucle' };

  vinculacion.destinos.push(jidDestino);
  if (nombre) vinculacion.nombresDestino[jidDestino] = nombre;
  guardarCache(data);
  return { ok: true, principal: vinculacion.principal };
}

function quitarDestino(codigo, jidDestino) {
  const data = cargarCache();
  const vinculacion = data.vinculaciones[codigo];
  if (!vinculacion) return { ok: false, error: 'codigo_invalido' };
  const indice = vinculacion.destinos.indexOf(jidDestino);
  if (indice === -1) return { ok: false, error: 'no_vinculado' };
  vinculacion.destinos.splice(indice, 1);
  delete vinculacion.nombresDestino[jidDestino];
  guardarCache(data);
  return { ok: true };
}

function desvincularDestino(jidDestino) {
  const data = cargarCache();
  let encontrado = false;

  for (const codigo in data.vinculaciones) {
    const vinculacion = data.vinculaciones[codigo];
    const indice = vinculacion.destinos.indexOf(jidDestino);
    if (indice !== -1) {
      vinculacion.destinos.splice(indice, 1);
      delete vinculacion.nombresDestino[jidDestino];
      encontrado = true;
    }
  }

  if (encontrado) guardarCache(data);
  return { ok: encontrado };
}

function buscarPorPrincipal(jidPrincipal) {
  const data = cargarCache();
  for (const codigo in data.vinculaciones) {
    if (data.vinculaciones[codigo].principal === jidPrincipal) {
      return { codigo, ...data.vinculaciones[codigo] };
    }
  }
  return null;
}

function buscarPorDestino(jidDestino) {
  const data = cargarCache();
  for (const codigo in data.vinculaciones) {
    if (data.vinculaciones[codigo].destinos.includes(jidDestino)) {
      return { codigo, ...data.vinculaciones[codigo] };
    }
  }
  return null;
}

function vinculacionesDeDestino(jidDestino) {
  const data = cargarCache();
  const salida = [];
  for (const codigo in data.vinculaciones) {
    const v = data.vinculaciones[codigo];
    if (!v.destinos.includes(jidDestino)) continue;
    salida.push({ codigo, principal: v.principal, nombre: v.nombre || null, activo: v.activo !== false });
  }
  return salida;
}

function buscarPorCodigo(codigo) {
  const data = cargarCache();
  const key = (codigo || '').toUpperCase();
  const vinculacion = data.vinculaciones[key];
  if (!vinculacion) return null;
  return { codigo: key, ...vinculacion };
}

function togglePausa(codigo, activo) {
  const data = cargarCache();
  const vinculacion = data.vinculaciones[codigo];
  if (!vinculacion) return { ok: false, error: 'codigo_invalido' };
  vinculacion.activo = activo;
  guardarCache(data);
  return { ok: true };
}

function toggleTipo(codigo, tipo, valor) {
  const data = cargarCache();
  const vinculacion = data.vinculaciones[codigo];
  if (!vinculacion) return { ok: false, error: 'codigo_invalido' };
  if (!TIPOS.includes(tipo)) return { ok: false, error: 'tipo_invalido' };
  vinculacion.tipos[tipo] = valor;
  guardarCache(data);
  return { ok: true };
}

function eliminarVinculacion(codigo) {
  const data = cargarCache();
  if (!data.vinculaciones[codigo]) return { ok: false, error: 'codigo_invalido' };
  delete data.vinculaciones[codigo];
  guardarCache(data);
  return { ok: true };
}

function listarTodas() {
  const data = cargarCache();
  return Object.entries(data.vinculaciones).map(([codigo, v]) => ({ codigo, ...v }));
}

export const canalStore = {
  crearPrincipal,
  vincularDestino,
  quitarDestino,
  desvincularDestino,
  buscarPorPrincipal,
  buscarPorDestino,
  vinculacionesDeDestino,
  buscarPorCodigo,
  togglePausa,
  toggleTipo,
  eliminarVinculacion,
  listarTodas
};
