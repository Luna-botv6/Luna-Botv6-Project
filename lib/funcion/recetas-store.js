import fs from 'fs';
import path from 'path';

const RUTA_ARCHIVO = path.join(process.cwd(), 'database', 'recetas.json');

let cache = null;

function cargar() {
  if (cache) return cache;
  try {
    const contenido = JSON.parse(fs.readFileSync(RUTA_ARCHIVO, 'utf-8'));
    cache = contenido && typeof contenido === 'object' && contenido.recetas && typeof contenido.recetas === 'object'
      ? contenido
      : { recetas: {} };
  } catch {
    cache = { recetas: {} };
  }
  return cache;
}

function escribir(data) {
  cache = data;
  const carpeta = path.dirname(RUTA_ARCHIVO);
  if (!fs.existsSync(carpeta)) fs.mkdirSync(carpeta, { recursive: true });
  const rutaTmp = `${RUTA_ARCHIVO}.tmp`;
  fs.writeFileSync(rutaTmp, JSON.stringify(data, null, 2));
  fs.renameSync(rutaTmp, RUTA_ARCHIVO);
}

function listar() {
  return Object.entries(cargar().recetas).map(([nombre, receta]) => ({ nombre, ...receta }));
}

function obtener(nombre) {
  const receta = cargar().recetas[nombre];
  return receta ? { nombre, ...receta } : null;
}

function guardar(nombre, datos) {
  const data = cargar();
  const ahora = Date.now();
  const anterior = data.recetas[nombre];
  data.recetas[nombre] = {
    titulo: datos.titulo || '',
    pasos: datos.pasos,
    creado: anterior?.creado || ahora,
    actualizado: ahora
  };
  escribir(data);
  return { nombre, ...data.recetas[nombre] };
}

function eliminar(nombre) {
  const data = cargar();
  if (!data.recetas[nombre]) return false;
  delete data.recetas[nombre];
  escribir(data);
  return true;
}

export const recetasStore = {
  listar,
  obtener,
  guardar,
  eliminar
};
