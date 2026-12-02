import fetch from 'node-fetch'
import { obtenerMenuIuman } from '../assets/images/menu/languages/es/menu-img.js'
import { cargarOGenerarAPIKey } from './api/apiKeyManager.js'
import { cabecerasDescarga } from './api/clientIdentity.js'

const SERVER_URL = obtenerMenuIuman()
const API_KEY = cargarOGenerarAPIKey()
const DL_HEADERS = cabecerasDescarga(API_KEY, { json: true })
const TIMEOUT = 30000

const ft = async (url, options = {}, timeout = TIMEOUT) => {
  const c = new AbortController()
  const t = setTimeout(() => c.abort(), timeout)
  try { const r = await fetch(url, { ...options, signal: c.signal }); clearTimeout(t); return r }
  catch (e) { clearTimeout(t); throw e }
}

async function traerFuente(source) {
  if (typeof source === 'string' && /https?:\/\//.test(source)) {
    const res = await ft(source)
    if (res.status !== 200) throw new Error('No se pudo descargar la fuente')
    return await res.buffer()
  }
  if (!Buffer.isBuffer(source) || !source.length) throw new Error('Fuente invalida')
  return source
}

const ESPERA_JOB_MS = 120000
const POLL_JOB_MS = 1500

async function esperarJob(jobId) {
  const limite = Date.now() + ESPERA_JOB_MS
  while (Date.now() < limite) {
    await new Promise((r) => setTimeout(r, POLL_JOB_MS))
    let estado = null
    try {
      const st = await ft(SERVER_URL + '/api/utils/webp2mp4-async/' + jobId, {}, 15000)
      if (!st.ok) continue
      estado = await st.json()
    } catch {
      continue
    }
    if (estado?.estado === 'listo' && estado.enlace) {
      const dl = await ft(SERVER_URL + estado.enlace, {}, 45000)
      if (!dl.ok) throw new Error('No pude descargar el video generado')
      const buf = Buffer.from(await dl.arrayBuffer())
      if (!buf.length) throw new Error('Video vacio')
      return buf
    }
    if (estado?.estado === 'error') throw new Error(estado.error || 'La conversion fallo')
  }
  throw new Error('La conversion tardo demasiado. Proba de nuevo.')
}

async function webp2mp4(source, audio) {
  const buffer = await traerFuente(source)
  const cuerpo = { image: buffer.toString('base64') }
  if (Buffer.isBuffer(audio) && audio.length) cuerpo.audio = audio.toString('base64')

  let jobId = null
  try {
    const inicio = await ft(SERVER_URL + '/api/utils/webp2mp4-async', {
      method: 'POST',
      headers: DL_HEADERS,
      body: JSON.stringify(cuerpo)
    }, 20000)
    if (inicio.ok) {
      const datos = await inicio.json()
      jobId = datos?.jobId || null
    }
  } catch {}

  if (jobId) return await esperarJob(jobId)

  const res = await ft(SERVER_URL + '/api/utils/webp2mp4', {
    method: 'POST',
    headers: DL_HEADERS,
    body: JSON.stringify(cuerpo)
  }, 60000)
  if (!res.ok) {
    const ct = res.headers.get('content-type') || ''
    const txt = await res.text().catch(() => '')
    if (res.status >= 500 || /html/i.test(ct)) throw new Error(`El servidor no respondió a tiempo (${res.status}). Probá de nuevo.`)
    throw new Error(txt || `Servidor respondio ${res.status}`)
  }
  const buf = Buffer.from(await res.arrayBuffer())
  if (!buf.length) throw new Error('Respuesta vacia del servidor')
  return buf
}

async function webp2png(source) {
  const buffer = await traerFuente(source)
  const res = await ft(SERVER_URL + '/api/utils/webp2png', {
    method: 'POST',
    headers: DL_HEADERS,
    body: JSON.stringify({ image: buffer.toString('base64') })
  })
  if (!res.ok) {
    const ct = res.headers.get('content-type') || ''
    const txt = await res.text().catch(() => '')
    if (res.status >= 500 || /html/i.test(ct)) throw new Error(`El servidor no respondió a tiempo (${res.status}). Probá de nuevo.`)
    throw new Error(txt || `Servidor respondio ${res.status}`)
  }
  const data = await res.json()
  if (!data.status || !data.image) throw new Error(data.error || 'Conversion fallida')
  return Buffer.from(data.image, 'base64')
}

export {
  webp2mp4,
  webp2png
}