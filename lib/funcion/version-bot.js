import fs from 'fs';
import path from 'path';
import { execFile } from 'child_process';
import fetch from 'node-fetch';

const REPO = 'Luna-botv6/Luna-Botv6-Project';
const RAMA = 'main';
const URL_COMMIT = `https://api.github.com/repos/${REPO}/commits/${RAMA}`;
const URL_FEED = `https://github.com/${REPO}/commits/${RAMA}.atom`;
const ARCHIVOS_VERSION = ['Versión', 'Version', 'version.txt', 'VERSION'];
const TTL_MS = 30 * 60 * 1000;
const TTL_ERROR_MS = 2 * 60 * 1000;
const TIMEOUT_MS = 6000;

const estado = {
  etiqueta: undefined,
  commit: null,
  commitListo: false,
  remoto: null,
  ts: 0,
  revisando: false,
  error: null
};

const corto = (sha) => String(sha || '').toLowerCase().slice(0, 7);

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

function leerCommitLocal() {
  if (estado.commitListo || estado.leyendoCommit) return;
  estado.leyendoCommit = true;
  execFile('git', ['rev-parse', 'HEAD'], { cwd: process.cwd(), timeout: 5000 }, (err, stdout) => {
    estado.leyendoCommit = false;
    estado.commitListo = true;
    if (!err && stdout) estado.commit = String(stdout).trim() || null;
  });
}

function pedirCommitRemoto() {
  if (estado.revisando) return;
  const espera = estado.error ? TTL_ERROR_MS : TTL_MS;
  if (estado.ts && Date.now() - estado.ts < espera) return;
  estado.revisando = true;

  const pedir = (url, headers) => {
    const control = new AbortController();
    const corte = setTimeout(() => control.abort(), TIMEOUT_MS);
    return fetch(url, { signal: control.signal, headers })
      .then(res => (res.ok ? res.text() : Promise.reject(new Error('HTTP ' + res.status))))
      .finally(() => clearTimeout(corte));
  };

  const cabeceras = { 'Accept': 'application/vnd.github.v3+json', 'User-Agent': 'LunaBot-version' };

  pedir(URL_COMMIT, cabeceras)
    .then(txt => {
      try {
        const data = JSON.parse(txt);
        if (data?.sha) return data.sha;
      } catch {}
      throw new Error('sin sha');
    })
    .catch(() => pedir(URL_FEED, { 'User-Agent': 'LunaBot-version' })
      .then(txt => {
        const m = String(txt).match(/commit\/([0-9a-f]{40})/i);
        if (!m) throw new Error('sin commit');
        return m[1];
      }))
    .then(sha => {
      estado.remoto = sha;
      estado.error = null;
    })
    .catch(e => {
      estado.error = e?.name || 'error';
    })
    .finally(() => {
      estado.revisando = false;
      estado.ts = Date.now();
    });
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
  pedirCommitRemoto();

  let situacion = 'verificando';
  if (estado.commitListo && !estado.commit) {
    situacion = 'sin_git';
  } else if (estado.commit && estado.remoto) {
    situacion = mismoCommit(estado.commit, estado.remoto) ? 'al_dia' : 'nueva';
  } else if (estado.commit && !estado.revisando && estado.error) {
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
