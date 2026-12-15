import fs from 'fs';
import { writeFile, rename } from 'fs/promises';
import path from 'path';
import { RepositorioIdentidades, importarLidMap, digitos } from './funcion/identidades.js';

const LID_MAP_FILE = './database/lid_map.json';
const DB_FILE = './database/identidades.db';
const _map = new Map();
let _loaded = false;
let _repo = null;
let _usandoSqlite = false;
let _cerrado = false;
let _savePending = false;
let _saveQueued = false;

function ensureDir() {
  try {
    const dir = path.dirname(LID_MAP_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  } catch (e) {
    console.error('[lidMap] No pude crear la carpeta de datos:', e.message);
  }
}

function cargarJson() {
  ensureDir();
  try {
    if (fs.existsSync(LID_MAP_FILE)) {
      const data = JSON.parse(fs.readFileSync(LID_MAP_FILE, 'utf8'));
      for (const [k, v] of Object.entries(data)) {
        if (k && v) _map.set(k, v);
      }
    }
  } catch (e) {
    console.error('[lidMap] No pude leer lid_map.json:', e.message);
  }
}

function cargarMapaDesdeRepo() {
  for (const item of _repo.listar()) {
    const lid = digitos(item.lid);
    const tel = digitos(item.phone);
    if (lid && tel) _map.set(lid, tel);
  }
}

export function loadLidMap() {
  if (_loaded) return;
  _loaded = true;
  ensureDir();
  try {
    _repo = new RepositorioIdentidades({ ruta: DB_FILE });
    _usandoSqlite = true;
    if (_repo.cantidad() === 0 && fs.existsSync(LID_MAP_FILE)) {
      const migrado = importarLidMap(_repo, LID_MAP_FILE);
      if (migrado.importados > 0) {
        console.log(`[lidMap] Pasé ${migrado.importados} pares de lid_map.json a la base de identidades`);
      }
    }
    cargarMapaDesdeRepo();
    return;
  } catch (e) {
    console.error(`[lidMap] No pude abrir la base de identidades, sigo con lid_map.json: ${e.message}`);
    _repo = null;
    _usandoSqlite = false;
  }
  cargarJson();
}

export async function saveLidMap() {
  if (_usandoSqlite && _repo) {
    try {
      _repo.volcar();
    } catch (e) {
      console.error('[lidMap] No pude guardar la base de identidades:', e.message);
    }
    return;
  }
  if (_savePending) {
    _saveQueued = true;
    return;
  }
  _savePending = true;
  try {
    ensureDir();
    const obj = Object.fromEntries(_map);
    const tmp = LID_MAP_FILE + '.tmp';
    await writeFile(tmp, JSON.stringify(obj, null, 2));
    await rename(tmp, LID_MAP_FILE);
  } catch (e) {
    console.error('[lidMap] No pude guardar lid_map.json:', e.message);
  } finally {
    _savePending = false;
    if (_saveQueued) {
      _saveQueued = false;
      saveLidMap().catch(e => console.error('[lidMap] No pude guardar:', e.message));
    }
  }
}

export function registerLid(lid, jid) {
  if (!lid || !jid) return false;
  const _raw = String(jid);
  if (_raw.includes('@lid')) return false;
  if (!_raw.includes('@s.whatsapp.net') && !/^\d+$/.test(_raw)) return false;
  const lidClean = digitos(lid);
  const jidClean = digitos(jid);
  if (!lidClean || !jidClean) return false;
  if (_map.get(lidClean) === jidClean) return false;
  if (_usandoSqlite && _repo) {
    if (!_repo.registrar(`${lidClean}@lid`, `${jidClean}@s.whatsapp.net`, 'bot')) return false;
    _map.set(lidClean, jidClean);
    return true;
  }
  _map.set(lidClean, jidClean);
  saveLidMap().catch(e => console.error('[lidMap] No pude guardar:', e.message));
  return true;
}

export function resolveJid(lid) {
  if (!lid) return null;
  if (_usandoSqlite && _repo) {
    return _repo.resolverJid(lid);
  }
  const lidClean = digitos(lid);
  if (!lidClean) return null;
  const real = _map.get(lidClean);
  if (!real) return null;
  return real + '@s.whatsapp.net';
}

export function resolveKey(key) {
  if (!key || !key.includes('@lid')) return key;
  const resolved = resolveJid(key);
  return resolved || key;
}

function saveLidMapSync() {
  try {
    ensureDir();
    const obj = Object.fromEntries(_map);
    const tmp = LID_MAP_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(obj, null, 2));
    fs.renameSync(tmp, LID_MAP_FILE);
  } catch (e) {
    console.error('[lidMap] No pude guardar lid_map.json:', e.message);
  }
}

export function getLidMapRaw() {
  return _map;
}

export function usuarioSqliteLid() {
  return _usandoSqlite;
}

export function cerrarLidMap() {
  _cerrado = true;
  try {
    if (_repo) {
      _repo.cerrar();
      _repo = null;
      _usandoSqlite = false;
    }
  } catch {}
}

process.on('exit', () => {
  try {
    if (_cerrado) return;
    if (_repo) _repo.cerrar();
    else saveLidMapSync();
  } catch {}
});

loadLidMap();
