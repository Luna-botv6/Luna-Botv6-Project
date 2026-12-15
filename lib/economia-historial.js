import fs from 'fs'
import path from 'path'
import { AlmacenSqlite } from './funcion/almacen-sqlite.js'

const DIR = './database'
const FILE = path.join(DIR, 'registro-economia.json')
const archivoSqlite = path.join(DIR, 'economia.db')
const CAMPOS = ['money', 'exp', 'mysticcoins', 'lunaCoins', 'banco.money', 'banco.exp', 'banco.mysticcoins', 'banco.lunaCoins']
const MAX_MOVS = 15
const MAX_INCIDENCIAS = 5
const DIAS_INACTIVO = 30
const FLUSH_MS = 15000

let estado = null
let timer = null
let _almacen = null
let _usandoSqlite = false
const _tocados = new Set()
const _borrados = new Set()

function vacio() {
  return { version: 1, usuarios: {} }
}

function cargar() {
  if (estado) return estado
  if (!_almacen && !_usandoSqlite) {
    try {
      _almacen = new AlmacenSqlite({ ruta: archivoSqlite, tabla: 'economia_historial' })
      _usandoSqlite = true
    } catch (e) {
      console.error(`[economia] No pude abrir la base, sigo con registro-economia.json: ${e.message}`)
      _usandoSqlite = false
    }
  }
  if (_usandoSqlite && _almacen) {
    const usuarios = _almacen.cargarTodos()
    if (_almacen.cantidad() === 0 && fs.existsSync(FILE)) {
      try {
        const legado = JSON.parse(fs.readFileSync(FILE, 'utf8'))
        const viejos = legado?.usuarios && typeof legado.usuarios === 'object' ? legado.usuarios : {}
        _almacen.guardarVarios(viejos)
        estado = { version: legado?.version || 1, usuarios: viejos }
        if (Object.keys(viejos).length) console.log(`[economia] Pasé ${Object.keys(viejos).length} usuarios de registro-economia.json a la base`)
      } catch {
        estado = vacio()
      }
    } else {
      estado = { version: 1, usuarios }
    }
  } else {
    try {
      estado = JSON.parse(fs.readFileSync(FILE, 'utf8'))
    } catch {
      estado = vacio()
    }
  }
  if (!estado || typeof estado !== 'object') estado = vacio()
  if (!estado.usuarios || typeof estado.usuarios !== 'object') estado.usuarios = {}
  return estado
}

function entrada(id) {
  const e = cargar()
  const clave = String(id)
  _tocados.add(clave)
  if (!e.usuarios[clave]) e.usuarios[clave] = { saldo: {}, movs: [], incidencias: [], ultimoChat: null, actualizado: 0 }
  const u = e.usuarios[clave]
  if (!u.saldo || typeof u.saldo !== 'object') u.saldo = {}
  if (!Array.isArray(u.movs)) u.movs = []
  if (!Array.isArray(u.incidencias)) u.incidencias = []
  return u
}

export function valorEconomia(user, campo) {
  if (campo.startsWith('banco.')) return Number(user?.banco?.[campo.slice(6)] || 0)
  return Number(user?.[campo] || 0)
}

export function asegurarSaldo(id, user) {
  const u = entrada(id)
  let cambio = false
  for (const campo of CAMPOS) {
    if (Number.isFinite(u.saldo[campo])) continue
    const valor = valorEconomia(user, campo)
    u.saldo[campo] = Number.isFinite(valor) ? valor : 0
    cambio = true
  }
  if (cambio) programarGuardado()
  return u.saldo
}

export function fijarSaldo(id, user) {
  const u = entrada(id)
  for (const campo of CAMPOS) {
    const valor = valorEconomia(user, campo)
    u.saldo[campo] = Number.isFinite(valor) ? valor : 0
  }
  u.actualizado = Date.now()
  programarGuardado()
}

export function saldoDe(id) {
  return { ...entrada(id).saldo }
}

export function registrarCambios(id, cambios, origen = 'interno') {
  if (!Array.isArray(cambios) || !cambios.length) return
  const u = entrada(id)
  const ahora = Date.now()
  const etiqueta = String(origen || 'interno').slice(0, 40)
  for (const cambio of cambios) {
    const campo = cambio?.campo
    const despues = Number(cambio?.despues)
    if (!CAMPOS.includes(campo) || !Number.isFinite(despues)) continue
    const antes = Number.isFinite(u.saldo[campo]) ? u.saldo[campo] : despues
    u.saldo[campo] = despues
    if (antes === despues) continue
    u.movs.push([ahora, campo, antes, despues, etiqueta])
  }
  if (u.movs.length > MAX_MOVS) u.movs = u.movs.slice(-MAX_MOVS)
  u.actualizado = ahora
  programarGuardado()
}

export function verificarIntegridad(id, user, origen = 'arranque', mtimeStats = null) {
  const u = entrada(id)
  const ahora = Date.now()
  const externo = !Number.isFinite(mtimeStats) || mtimeStats > (u.actualizado || 0) + 3000
  const diferencias = []
  for (const campo of CAMPOS) {
    const actual = valorEconomia(user, campo)
    if (!Number.isFinite(actual)) continue
    if (!Number.isFinite(u.saldo[campo])) {
      u.saldo[campo] = actual
      continue
    }
    if (u.saldo[campo] !== actual) diferencias.push({ campo, antes: u.saldo[campo], ahora: actual })
  }
  if (!diferencias.length) return []
  if (externo) {
    u.incidencias.push([ahora, String(origen || 'arranque').slice(0, 40), diferencias.map((d) => `${d.campo} ${d.antes} -> ${d.ahora}`).join(', ').slice(0, 300)])
    if (u.incidencias.length > MAX_INCIDENCIAS) u.incidencias = u.incidencias.slice(-MAX_INCIDENCIAS)
  }
  for (const d of diferencias) u.saldo[d.campo] = Number.isFinite(d.ahora) ? d.ahora : 0
  u.actualizado = ahora
  programarGuardado()
  return externo ? diferencias : []
}

export function registrarChat(id, chat) {
  if (!id || !chat || !String(chat).endsWith('@g.us')) return
  const u = entrada(id)
  if (u.ultimoChat === chat) return
  u.ultimoChat = chat
  u.actualizado = Date.now()
  programarGuardado()
}

export function ultimoChat(id) {
  return entrada(id).ultimoChat || null
}

export function movimientos(id, limite = 10) {
  return entrada(id).movs.slice(-Math.max(1, limite)).reverse()
}

export function incidencias(id, limite = 5) {
  return entrada(id).incidencias.slice(-Math.max(1, limite)).reverse()
}

export function resumenHistorial(id) {
  const u = entrada(id)
  return { saldo: { ...u.saldo }, movimientos: movimientos(id, 10), incidencias: incidencias(id, 5), ultimoChat: u.ultimoChat || null }
}

function podar() {
  const corte = Date.now() - DIAS_INACTIVO * 24 * 60 * 60 * 1000
  const e = cargar()
  for (const [clave, datos] of Object.entries(e.usuarios)) {
    if (!datos || !datos.actualizado || datos.actualizado < corte) {
      const tieneSaldo = datos?.saldo && Object.values(datos.saldo).some((v) => Number(v) > 0)
      if (!tieneSaldo) delete e.usuarios[clave]
      if (!tieneSaldo) _borrados.add(clave)
    }
  }
}

export function guardarAhora() {
  if (timer) {
    clearTimeout(timer)
    timer = null
  }
  if (!estado) return
  if (_usandoSqlite && _almacen) {
    try {
      const lote = {}
      for (const id of _tocados) {
        if (estado.usuarios[id]) lote[id] = estado.usuarios[id]
        else _borrados.add(id)
      }
      _tocados.clear()
      _almacen.guardarVarios(lote)
      if (_borrados.size) {
        _almacen.borrarVarios([..._borrados])
        _borrados.clear()
      }
    } catch (e) {
      console.error(`[economia] No pude guardar en la base: ${e.message}`)
    }
    return
  }
  try {
    if (!fs.existsSync(DIR)) fs.mkdirSync(DIR, { recursive: true })
    const tmp = FILE + '.tmp'
    fs.writeFileSync(tmp, JSON.stringify(estado))
    fs.renameSync(tmp, FILE)
  } catch {}
}

function programarGuardado() {
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => {
    timer = null
    podar()
    guardarAhora()
  }, FLUSH_MS)
  if (timer.unref) timer.unref()
}

process.on('exit', () => {
  guardarAhora()
  try { _almacen?.cerrar() } catch {}
})
process.on('SIGINT', guardarAhora)
process.on('SIGTERM', guardarAhora)
