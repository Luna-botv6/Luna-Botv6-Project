import fs from 'fs';
import path from 'path';

const REPO = 'Luna-botv6/Luna-Botv6-Project';
const RAMA = 'main';
const URL_COMMIT = `https://api.github.com/repos/${REPO}/commits/${RAMA}`;
const URL_FEED = `https://github.com/${REPO}/commits/${RAMA}.atom`;
const ARCHIVOS_VERSION = ['VERSION', 'version.txt', 'Version', 'Versión'];
const TTL_MS = 30 * 60 * 1000;
const TTL_ERROR_MS = 5 * 60 * 1000;
const TIMEOUT_MS = 6000;
const ESPERA_MAX_MS = 15000;

const estado = {
  etiqueta: undefined,
  commit: null,
  commitListo: false,
  remoto: null,
  ts: 0,
  desde: 0,
  revisando: false,
  error: null
};

const corto = (sha) => String(sha || '').toLowerCase().slice(0, 7);

const leerArchivo = (ruta) => {
  try { return fs.readFileSync(ruta, 'utf8').trim(); } catch { return ''; }
};

function leerEtiqueta() {
  if (estado.etiqueta !== undefined) return estado.etiqueta;
  estado.etiqueta = '';
  for (const nombre of ARCHIVOS_VERSION) {
    try {
      const ruta = path.join(process.cwd(), nombre);
      if (!fs.existsSync(ruta)) continue;
      const primera = fs.readFileSync(ruta, 'utf8').split(/\r?\n/)[0].trim();
      if (primera) {
        estado.etiqueta = primera;
        return estado.etiqueta;
      }
    } catch {}
  }
  return estado.etiqueta;
}

function buscarGitDir(inicio) {
  let actual = path.resolve(inicio);
  for (let i = 0; i < 6; i++) {
    const candidato = path.join(actual, '.git');
    try {
      const info = fs.statSync(candidato);
      if (info.isDirectory()) return candidato;
      if (info.isFile()) {
        const contenido = leerArchivo(candidato);
        if (contenido.startsWith('gitdir:')) {
          const destino = contenido.slice(7).trim();
          return path.isAbsolute(destino) ? destino : path.resolve(actual, destino);
        }
      }
    } catch {}
    const padre = path.dirname(actual);
    if (padre === actual) break;
    actual = padre;
  }
  return '';
}

function shaDeRef(gitDir, ref) {
  const contenido = leerArchivo(path.join(gitDir, ref));
  if (!contenido) {
    const empaquetado = leerArchivo(path.join(gitDir, 'packed-refs'));
    if (!empaquetado) return '';
    for (const linea of empaquetado.split(/\r?\n/)) {
      if (!linea || linea.startsWith('#') || linea.startsWith('^')) continue;
      const [sha, nombre] = linea.split(/\s+/);
      if (nombre === ref) return sha;
    }
    return '';
  }
  if (!contenido.startsWith('ref: ')) return contenido;
  return leerArchivo(path.join(gitDir, contenido.slice(5).trim()));
}

function leerCommitLocal() {
  if (estado.commitListo) return;
  estado.commitListo = true;
  try {
    const gitDir = buscarGitDir(process.cwd());
    if (!gitDir) return;
    const head = leerArchivo(path.join(gitDir, 'HEAD'));
    if (!head) return;
    const sha = head.startsWith('ref: ') ? shaDeRef(gitDir, head.slice(5).trim()) : head;
    if (/^[0-9a-f]{40}$/i.test(sha)) estado.commit = sha;
  } catch {}
}

let fetchCargado;

async function obtenerFetch() {
  if (typeof globalThis.fetch === 'function') return globalThis.fetch;
  if (fetchCargado === undefined) {
    fetchCargado = import('node-fetch').then(m => m.default || m).catch(() => null);
  }
  return fetchCargado;
}

async function pedirTexto(url, cabeceras) {
  const fetchFn = await obtenerFetch();
  if (!fetchFn) throw new Error('sin fetch');
  const control = new AbortController();
  let corte = null;
  const reloj = new Promise((_, rechazar) => {
    corte = setTimeout(() => {
      try { control.abort(); } catch {}
      rechazar(new Error('timeout'));
    }, TIMEOUT_MS);
    if (typeof corte.unref === 'function') corte.unref();
  });
  reloj.catch(() => {});
  try {
    const respuesta = await Promise.race([fetchFn(url, { signal: control.signal, headers: cabeceras }), reloj]);
    if (!respuesta.ok) throw new Error('HTTP ' + respuesta.status);
    return await Promise.race([respuesta.text(), reloj]);
  } finally {
    if (corte) clearTimeout(corte);
  }
}

async function pedirRemoto() {
  const cabeceras = { 'Accept': 'application/vnd.github.v3+json', 'User-Agent': 'LunaBot-version' };
  const txt = await pedirTexto(URL_COMMIT, cabeceras);
  try {
    const data = JSON.parse(txt);
    if (data?.sha) return data.sha;
  } catch {}
  const feed = await pedirTexto(URL_FEED, { 'User-Agent': 'LunaBot-version' });
  const encontrado = String(feed).match(/commit\/([0-9a-f]{40})/i);
  if (!encontrado) throw new Error('sin commit');
  return encontrado[1];
}

async function revisarRemoto() {
  try {
    estado.remoto = await pedirRemoto();
    estado.error = null;
  } catch {
    estado.error = 'sin_red';
  } finally {
    estado.revisando = false;
    estado.ts = Date.now();
  }
}

function pedirCommitRemoto() {
  if (estado.revisando) return;
  const espera = estado.error ? TTL_ERROR_MS : TTL_MS;
  if (estado.ts && Date.now() - estado.ts < espera) return;
  estado.revisando = true;
  estado.desde = Date.now();
  return revisarRemoto();
}

function mismoCommit(local, remoto) {
  const l = String(local || '').toLowerCase();
  const r = String(remoto || '').toLowerCase();
  if (!l || !r) return false;
  return corto(l) === corto(r) || r.startsWith(l) || l.startsWith(r);
}

export function estadoVersion() {
  const etiqueta = leerEtiqueta();
  leerCommitLocal();
  if (!estado.revisando) pedirCommitRemoto();

  if (estado.revisando && Date.now() - estado.desde > ESPERA_MAX_MS) {
    estado.revisando = false;
    estado.error = 'sin_red';
    estado.ts = Date.now();
  }

  let situacion = 'verificando';
  if (estado.commitListo && !estado.commit) {
    situacion = 'sin_git';
  } else if (estado.commit && estado.remoto) {
    situacion = mismoCommit(estado.commit, estado.remoto) ? 'al_dia' : 'nueva';
  } else if (estado.commit && estado.error) {
    situacion = 'sin_red';
  }

  return {
    etiqueta,
    commit: estado.commit ? corto(estado.commit) : null,
    remoto: estado.remoto ? corto(estado.remoto) : null,
    situacion
  };
}

leerCommitLocal();
pedirCommitRemoto();
