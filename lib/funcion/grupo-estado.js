import fs from 'fs';
import path from 'path';
import { AlmacenSqlite } from './almacen-sqlite.js';

const CARPETA = './database/grupos';
const ARCHIVO_SQLITE = './database/grupos.db';
const GUARDAR_CADA = 5000;
const GUARDAR_POR_TANDA = 40;
const MAX_EN_MEMORIA = 150;
const MAX_PARTICIPANTES = 2000;

const estados = new Map();
const sucios = new Set();
let _almacen = null;
let _intentoSqlite = false;

function almacen() {
  if (_intentoSqlite) return _almacen;
  _intentoSqlite = true;
  try {
    _almacen = new AlmacenSqlite({ ruta: ARCHIVO_SQLITE, tabla: 'estados_grupos' });
    if (_almacen.cantidad() === 0 && fs.existsSync(CARPETA)) {
      let archivos = [];
      try { archivos = fs.readdirSync(CARPETA) } catch { archivos = [] }
      const lote = {};
      for (const archivo of archivos) {
        if (!archivo.endsWith('.json')) continue;
        try {
          const crudo = JSON.parse(fs.readFileSync(path.join(CARPETA, archivo), 'utf8'));
          const chat = crudo?.chatId || `${archivo.replace('.json', '')}@g.us`;
          if (chat && crudo) lote[chat] = crudo;
        } catch {}
      }
      if (Object.keys(lote).length) {
        _almacen.guardarVarios(lote);
        console.log(`[GRUPOS] Pasé ${Object.keys(lote).length} estados de grupos a la base`);
      }
    }
  } catch (e) {
    console.error(`[GRUPOS] No pude abrir la base de grupos, sigo con archivos: ${e.message}`);
    _almacen = null;
  }
  return _almacen;
}

function archivoDe(chatId) {
  const digitos = String(chatId || '').replace(/\D/g, '') || 'grupo';
  return path.join(CARPETA, `${digitos}.json`);
}

function asegurarCarpeta() {
  if (!fs.existsSync(CARPETA)) fs.mkdirSync(CARPETA, { recursive: true });
}

function recortarParticipantes(participantes) {
  if (!Array.isArray(participantes)) return [];
  return participantes.slice(0, MAX_PARTICIPANTES).map((p) => ({
    id: p?.id || null,
    lid: p?.lid || null,
    jid: p?.jid || null,
    phoneNumber: p?.phoneNumber || null,
    admin: p?.admin || null,
    name: p?.name || ''
  }));
}

function armar(crudo, chatId) {
  if (!crudo || !Array.isArray(crudo.participantes)) return null;
  return {
    chatId,
    actualizado: Number(crudo.actualizado) || 0,
    nombre: String(crudo.nombre || ''),
    descripcion: String(crudo.descripcion || ''),
    creacion: Number(crudo.creacion) || 0,
    dueno: crudo.dueno || null,
    anuncios: crudo.anuncios === true,
    restringido: crudo.restringido === true,
    addressingMode: crudo.addressingMode || null,
    efimero: Number(crudo.efimero) || 0,
    participantes: recortarParticipantes(crudo.participantes)
  };
}

function escribirUno(chatId) {
  const estado = estados.get(chatId);
  sucios.delete(chatId);
  if (!estado) return;
  try {
    const alm = almacen();
    if (alm) {
      alm.guardarVarios({ [chatId]: estado });
      return;
    }
    asegurarCarpeta();
    const ruta = archivoDe(chatId);
    const temporal = `${ruta}.tmp`;
    fs.writeFileSync(temporal, JSON.stringify(estado), 'utf8');
    fs.renameSync(temporal, ruta);
  } catch (e) {
    console.error(`[GRUPOS] No pude guardar el estado de un grupo: ${e.message}`);
  }
}

export function guardarPendientes(todos = false) {
  let escritos = 0;
  for (const chatId of [...sucios]) {
    if (!todos && escritos >= GUARDAR_POR_TANDA) break;
    escribirUno(chatId);
    escritos++;
  }
}

function recortarMemoria() {
  if (estados.size <= MAX_EN_MEMORIA) return;
  const orden = [...estados.entries()].sort((a, b) => (b[1].actualizado || 0) - (a[1].actualizado || 0));
  for (const [chatId] of orden.slice(MAX_EN_MEMORIA)) {
    if (sucios.has(chatId)) escribirUno(chatId);
    estados.delete(chatId);
  }
}

export function leerEstado(chatId) {
  if (!chatId) return null;
  if (estados.has(chatId)) return estados.get(chatId);
  try {
    const alm = almacen();
    if (alm) {
      const estado = armar(alm.cargarUno(chatId), chatId);
      if (!estado || !estado.participantes.length) return null;
      estados.set(chatId, estado);
      recortarMemoria();
      return estado;
    }
    const ruta = archivoDe(chatId);
    if (!fs.existsSync(ruta)) return null;
    const estado = armar(JSON.parse(fs.readFileSync(ruta, 'utf8')), chatId);
    if (!estado || !estado.participantes.length) return null;
    estados.set(chatId, estado);
    recortarMemoria();
    return estado;
  } catch (e) {
    console.error(`[GRUPOS] No pude leer el estado de un grupo: ${e.message}`);
    return null;
  }
}

export function guardarEstado(chatId, metadata, participantes) {
  if (!chatId || !Array.isArray(participantes) || !participantes.length) return null;
  const previo = estados.get(chatId) || leerEstado(chatId);
  const estado = {
    chatId,
    actualizado: Date.now(),
    nombre: String(metadata?.subject || metadata?.name || ''),
    descripcion: String(metadata?.desc || ''),
    creacion: Number(metadata?.creation) || 0,
    dueno: metadata?.owner || null,
    anuncios: metadata?.announce === true,
    restringido: metadata?.restrict === true,
    addressingMode: metadata?.addressingMode || previo?.addressingMode || null,
    efimero: Number(metadata?.ephemeralDuration) || previo?.efimero || 0,
    participantes: recortarParticipantes(participantes)
  };
  estados.set(chatId, estado);
  sucios.add(chatId);
  recortarMemoria();
  try {
    const alm = almacen();
    if (alm) {
      if (!previo) escribirUno(chatId);
    } else if (!fs.existsSync(archivoDe(chatId))) {
      escribirUno(chatId);
    }
  } catch {}
  return estado;
}

export function guardarDesdeCache(chatId) {
  try {
    const datos = global.groupCache?.get(chatId)?.data;
    if (!datos?.participants?.length) return null;
    return guardarEstado(chatId, datos.groupMetadata || {}, datos.participants);
  } catch {
    return null;
  }
}

export function metadataDesdeEstado(chatId, estado) {
  return {
    id: chatId,
    subject: estado?.nombre || '',
    desc: estado?.descripcion || '',
    creation: estado?.creacion || 0,
    owner: estado?.dueno || null,
    announce: estado?.anuncios === true,
    restrict: estado?.restringido === true,
    addressingMode: estado?.addressingMode || null,
    ephemeralDuration: estado?.efimero || 0,
    participants: (estado?.participantes || []).map((p) => ({ id: p.id, lid: p.lid, admin: p.admin }))
  };
}

export function metadataParaWhatsApp(chatId, estado) {
  if (!estado?.addressingMode) return null;
  const modo = estado.addressingMode;
  const participants = (estado.participantes || []).map((p) => {
    const porLid = p.lid || (String(p.jid || '').endsWith('@lid') ? p.jid : null);
    const porPn = p.phoneNumber || p.id || (String(p.jid || '').endsWith('@s.whatsapp.net') ? p.jid : null);
    const id = modo === 'lid' ? (porLid || porPn || p.jid) : (porPn || porLid || p.jid);
    if (!id) return null;
    return {
      id,
      phoneNumber: String(porPn || '').endsWith('@s.whatsapp.net') ? porPn : undefined,
      lid: String(porLid || '').endsWith('@lid') ? porLid : undefined,
      admin: p.admin || null
    };
  }).filter(Boolean);
  if (!participants.length) return null;
  return {
    id: chatId,
    subject: estado.nombre || '',
    desc: estado.descripcion || '',
    creation: estado.creacion || 0,
    owner: estado.dueno || null,
    announce: estado.anuncios === true,
    restrict: estado.restringido === true,
    addressingMode: modo,
    ephemeralDuration: estado.efimero || 0,
    participants
  };
}

export function olvidarEstado(chatId) {
  estados.delete(chatId);
  sucios.delete(chatId);
}

almacen();
setInterval(() => guardarPendientes(false), GUARDAR_CADA).unref?.();

process.once('exit', () => {
  try {
    guardarPendientes(true);
    _almacen?.cerrar();
  } catch {}
});
