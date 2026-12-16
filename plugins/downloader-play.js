import fs from 'fs'
import fetch from 'node-fetch'
import { interactiveUtils } from '../src/libraries/base/interactive.js'
import { obtenerMenuIuman, verificarMenuIuman } from '../src/assets/images/menu/languages/es/menu-img.js'
import { cargarOGenerarAPIKey } from '../src/libraries/api/apiKeyManager.js'
import { cabecerasDescarga, cabecerasUsuario } from '../src/libraries/api/clientIdentity.js'
import { gcForce } from '../lib/gcHelper.js'
import { isGroupDownloadEnabled, puedeDescargar, registrarDescargaExitosa } from '../lib/funcion/group-permissions.js'
import { logDownloadEvent } from '../lib/funcion/download-log.js'
import { decorarMensaje } from '../lib/funcion/navidad.js'

const configContent = fs.readFileSync('./config.js', 'utf-8')
if (!configContent.includes('Luna-Botv6')) throw new Error('Handler bloqueado')

try {
  verificarMenuIuman()
} catch {
  throw new Error('Archivo de configuración faltante o inválido')
}

const SERVER_URL = obtenerMenuIuman()
const API_KEY = cargarOGenerarAPIKey()
const FETCH_TIMEOUT = 90000
const DOWNLOAD_TIMEOUT = 900000
const POLL_INTERVAL = 3000
const YT_RE = /^https?:\/\/(www\.)?(youtube\.com|youtu\.be)\//i
const CAROUSEL_TTL = 600000
const DOCUMENTO_UMBRAL_BYTES = 30 * 1024 * 1024

const carouselsActivos = new Map()

const bar = (n) => '🟩'.repeat(n) + '⬜'.repeat(10 - n)

function lineaEstadoLimite(restantes, total) {
  const restantesNum = Number(restantes)
  const totalNum = Number(total)

  if (restantes == null || total == null || !Number.isFinite(restantesNum) || !Number.isFinite(totalNum) || totalNum <= 0) {
    return '\n\n📊 Descargas hoy: sin límite'
  }

  const usadas = totalNum - restantesNum
  const bajo = restantesNum <= Math.ceil(totalNum * 0.15)
  const icono = bajo ? '⚠️' : '📊'
  return '\n\n' + icono + ' Descargas hoy: ' + usadas + '/' + totalNum + ' usadas (quedan ' + restantesNum + ')'
}

const DL_HEADERS = cabecerasDescarga(API_KEY)

function nombreChat(conn, chat) {
  if (!chat.endsWith('@g.us')) return 'Privado'
  return conn.chats?.[chat]?.subject || chat
}

function headersDescarga(groupId, m, conn) {
  return {
    ...DL_HEADERS,
    ...cabecerasUsuario(m, conn),
    'X-Group-Id': groupId || ''
  }
}

async function fetchWithTimeout(url, timeout = FETCH_TIMEOUT, method = 'GET', headers = {}) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeout)
  try {
    const response = await fetch(url, { signal: controller.signal, method, headers })
    clearTimeout(timer)
    return response
  } catch (e) {
    clearTimeout(timer)
    throw e
  }
}

function tpl(str, datos = {}) {
  return String(str || '').replace(/\{\{(\w+)\}\}/g, (_, k) => (datos[k] ?? ''))
}

const TEXTOS_FALLBACK = {
  progreso: {
    conectando: '📌 Conectando con servidor...',
    descargando: '⬇️ Descargando...',
    descargandoServicio: '⬇️ Descargando...\n📧 Servicio: {{servicio}}',
    enviando: '⬇️ Enviando a WhatsApp...\n📧 Servicio: {{servicio}}',
    completado: '✅ {{etiquetaTipo}} descargada "{{titulo}}" en {{segundos}}s\n📧 Servicio: {{servicio}}{{aviso}}'
  },
  validaciones: {
    faltaConsulta: '🎵 Escribe el nombre de la canción o pega el enlace de YouTube',
    faltaEnlace: '❌ Falta el enlace de YouTube',
    enlaceInvalido: '❌ Enlace de YouTube inválido',
    sinResultados: '❌ No se encontró ningún resultado'
  },
  fallbackGenerico: '❌ *No se pudo procesar*\n\n📛 Intenta con otro enlace\n\n_💡 Si no funciona, prueba con otro nombre o verifica los permisos del bot_',
  timeout: '⏳ *Tardó demasiado en responder*\n\n⚠️ El servidor sigue intentando con otro servicio, todavía puede terminar la descarga solo\n\n_Esperá un momento antes de volver a pedirlo — si lo pedís de nuevo ahora, puede descontarte dos descargas por el mismo audio/video_'
}

let textosClienteCache = null
let textosClientePromise = null

async function obtenerTextosCliente() {
  if (textosClienteCache) return textosClienteCache
  if (!textosClientePromise) {
    textosClientePromise = (async () => {
      try {
        const res = await fetchWithTimeout(SERVER_URL + '/api/yt/textos-cliente', 10000, 'GET', {})
        if (!res.ok) throw new Error('status ' + res.status)
        const data = await res.json()
        if (!data?.status) throw new Error('respuesta inválida')
        textosClienteCache = data
        return data
      } catch {
        textosClientePromise = null
        return TEXTOS_FALLBACK
      }
    })()
  }
  return textosClientePromise
}

const searchYT = async (query) => {
  const url = SERVER_URL + '/api/yt/search?q=' + encodeURIComponent(query)
  const response = await fetchWithTimeout(url, 15000, 'GET', DL_HEADERS)

  if (!response.ok) {
    let cuerpo = null
    try { cuerpo = await response.json() } catch {}

    const err = new Error(cuerpo?.codigo || 'ERROR_SERVIDOR')
    err.mensaje = cuerpo?.mensaje || null
    err.sinBotones = !!cuerpo?.sinBotones
    throw err
  }

  const data = await response.json()
  if (!data.status || !data.videos?.length) throw new Error('SIN_RESULTADOS')
  return data.videos
}

const safeReply = async (conn, chat, text, quoted) => {
  try {
    return await conn.reply(chat, text, quoted)
  } catch {
    return null
  }
}

function localizarTextosCliente(textos, t, idioma) {
  if (idioma === 'es' || !textos) return textos
  return {
    ...textos,
    progreso: {
      conectando: t.conectando || textos.progreso?.conectando,
      descargando: t.descargando || textos.progreso?.descargando,
      descargandoServicio: t.descargando_servicio || textos.progreso?.descargandoServicio,
      enviando: t.enviando || textos.progreso?.enviando,
      completado: t.completado || textos.progreso?.completado
    },
    validaciones: {
      faltaConsulta: t.falta_consulta || textos.validaciones?.faltaConsulta,
      faltaEnlace: t.falta_enlace || textos.validaciones?.faltaEnlace,
      enlaceInvalido: t.enlace_invalido || textos.validaciones?.enlaceInvalido,
      sinResultados: t.sin_resultados || textos.validaciones?.sinResultados
    },
    fallbackGenerico: t.fallback_generico || textos.fallbackGenerico,
    timeout: t.timeout || textos.timeout
  }
}

const safeSend = async (conn, chat, content, options) => {
  try {
    return await conn.sendMessage(chat, content, options)
  } catch {
    return null
  }
}

const safeEdit = async (conn, remoteJid, text, keyMensaje) => {
  try {
    if (!keyMensaje || !remoteJid) return null
    return await conn.sendMessage(remoteJid, { text, edit: keyMensaje })
  } catch {
    return null
  }
}

const safeDelete = async (conn, chat, key) => {
  try {
    if (!key) return null
    return await conn.sendMessage(chat, { delete: key })
  } catch {
    return null
  }
}

function guardarCarousel(chat, url, msgCarousel, imagen, caption) {
  if (!msgCarousel?.key) return
  const clave = chat + '|' + url
  carouselsActivos.set(clave, { key: msgCarousel.key, imagen, caption })
  setTimeout(() => carouselsActivos.delete(clave), CAROUSEL_TTL)
}

async function limpiarCarouselOrigen(conn, chat, url) {
  const clave = chat + '|' + url
  const info = carouselsActivos.get(clave)
  if (!info) return
  carouselsActivos.delete(clave)
  await safeDelete(conn, chat, info.key)
  await safeSend(conn, chat, { image: { url: info.imagen }, caption: info.caption }, {})
}

const sendAndFree = async (conn, chat, quoted, tipo, buffer, titulo, servicio) => {
  const esDocumento = buffer.length > DOCUMENTO_UMBRAL_BYTES

  if (tipo === 'ytmp3') {
    if (esDocumento) {
      await safeSend(conn, chat, { document: buffer, mimetype: 'audio/mpeg', fileName: titulo + '.mp3' }, { quoted })
    } else {
      await safeSend(conn, chat, { audio: buffer, mimetype: 'audio/mpeg', fileName: titulo + '.mp3', ptt: false }, { quoted })
    }
  } else {
    if (esDocumento) {
      await safeSend(conn, chat, { document: buffer, mimetype: 'video/mp4', fileName: titulo + '.mp4' }, { quoted })
    } else {
      await safeSend(conn, chat, { video: buffer, mimetype: 'video/mp4', caption: decorarMensaje('🎬 ' + titulo + '\n📧 Servicio: ' + servicio), gifPlayback: false }, { quoted })
    }
  }

  buffer = null
  gcForce('sendAndFree')
}

const sendViaUrl = async (conn, chat, quoted, tipo, urlDescarga, titulo, servicio) => {
  let esDocumento = false
  try {
    const head = await fetchWithTimeout(urlDescarga, 15000, 'HEAD', {})
    const longitud = Number(head?.headers?.get('content-length') || 0)
    esDocumento = longitud > DOCUMENTO_UMBRAL_BYTES
  } catch {}

  if (tipo === 'ytmp3') {
    if (esDocumento) {
      await safeSend(conn, chat, { document: { url: urlDescarga }, mimetype: 'audio/mpeg', fileName: titulo + '.mp3' }, { quoted })
    } else {
      await safeSend(conn, chat, { audio: { url: urlDescarga }, mimetype: 'audio/mpeg', fileName: titulo + '.mp3', ptt: false }, { quoted })
    }
  } else {
    if (esDocumento) {
      await safeSend(conn, chat, { document: { url: urlDescarga }, mimetype: 'video/mp4', fileName: titulo + '.mp4' }, { quoted })
    } else {
      await safeSend(conn, chat, { video: { url: urlDescarga }, mimetype: 'video/mp4', caption: decorarMensaje('🎬 ' + titulo + '\n📧 Servicio: ' + servicio), gifPlayback: false }, { quoted })
    }
  }
}

async function crearJob(conn, m, tipo, url, keyMensaje, remoteJid, textos) {
  const formato = tipo === 'ytmp3' ? 'mp3' : 'mp4'
  const urlJob = SERVER_URL + '/api/yt/job?formato=' + formato + '&url=' + encodeURIComponent(url)
  const response = await fetchWithTimeout(urlJob, FETCH_TIMEOUT, 'POST', headersDescarga(m.chat, m, conn))

  if (!response?.ok) {
    const status = response?.status
    let cuerpo = null
    try { cuerpo = await response.json() } catch {}

    const err = new Error(cuerpo?.codigo || cuerpo?.error || 'ERROR_SERVIDOR')
    err.mensaje = cuerpo?.mensaje || null
    err.sinBotones = !!cuerpo?.sinBotones
    err.status = status
    throw err
  }

  const data = await response.json()
  if (!data.status || !data.jobId) throw new Error('No se pudo crear el job de descarga')
  return data.jobId
}

async function esperarJob(conn, remoteJid, jobId, keyMensaje, textos) {
  const inicio = Date.now()
  let ultimoMensaje = ''

  while (Date.now() - inicio < DOWNLOAD_TIMEOUT) {
    const urlStatus = SERVER_URL + '/api/yt/job/' + encodeURIComponent(jobId) + '/status'
    const response = await fetchWithTimeout(urlStatus, FETCH_TIMEOUT, 'GET', DL_HEADERS)

    if (!response?.ok) {
      let cuerpo = null
      try { cuerpo = await response.json() } catch {}
      const err = new Error(cuerpo?.error || cuerpo?.codigo || 'ERROR_SERVIDOR')
      err.mensaje = cuerpo?.mensaje || null
      err.sinBotones = !!cuerpo?.sinBotones
      throw err
    }

    const estado = await response.json()
    if (!estado.status) throw new Error(estado.error || 'ERROR_SERVIDOR')

    if (estado.estado === 'listo') return 'listo'
    if (estado.estado === 'error') {
      const err = new Error(estado.mensaje || 'ERROR_DESCARGA')
      throw err
    }

    const intento = estado.intento || 0
    const total = estado.total || 0
    const servicio = estado.servicio || '...'
    const textoProgreso = total > 0
      ? '⬇️ Revisando servicio ' + intento + ' de ' + total + '...\n📧 Servicio: ' + servicio
      : '⬇️ Descargando...\n📧 Servicio: ' + servicio

    if (textoProgreso !== ultimoMensaje) {
      ultimoMensaje = textoProgreso
      const barra = bar(Math.min(4 + intento, 9))
      await safeEdit(conn, remoteJid, '🌙🤖 *' + global.BotName + '*\n' + barra + '\n' + textoProgreso, keyMensaje)
    }

    await new Promise(r => setTimeout(r, POLL_INTERVAL))
  }

  const err = new Error('timeout-espera-job')
  err.name = 'AbortError'
  throw err
}

async function downloadMedia(conn, m, tipo, url, usedPrefix = '', t = {}) {
  let keyMensaje = null
  let remoteJid = null
  const textos = await obtenerTextosCliente()
  await limpiarCarouselOrigen(conn, m.chat, url)

  try {
    const inicio = Date.now()
    const mensajeEstado = await safeSend(conn, m.chat, { text: '🌙🤖 *' + global.BotName + '*\n' + bar(2) + '\n' + textos.progreso.conectando }, { quoted: m })

    if (mensajeEstado?.key) {
      keyMensaje = mensajeEstado.key
      remoteJid = mensajeEstado.key.remoteJid
    }

    await safeEdit(conn, remoteJid, '🌙🤖 *' + global.BotName + '*\n' + bar(4) + '\n' + textos.progreso.descargando, keyMensaje)

    const jobId = await crearJob(conn, m, tipo, url, keyMensaje, remoteJid, textos)
    await esperarJob(conn, remoteJid, jobId, keyMensaje, textos)

    const urlDescarga = SERVER_URL + '/api/yt/job/' + encodeURIComponent(jobId) + '/download'
    const response = await fetchWithTimeout(urlDescarga, DOWNLOAD_TIMEOUT, 'GET', headersDescarga(m.chat, m, conn))

    if (!response?.ok) {
      const status = response?.status
      let cuerpo = null
      try { cuerpo = await response.json() } catch {}

      const err = new Error(cuerpo?.codigo || 'ERROR_SERVIDOR')
      err.mensaje = cuerpo?.mensaje || null
      err.sinBotones = !!cuerpo?.sinBotones
      err.status = status
      throw err
    }

    const contentType = response.headers.get('content-type') || ''
    const servicio = response.headers.get('x-service-used') || (t.desconocido || 'Desconocido')
    const etiquetaTipo = tipo === 'ytmp3' ? '🎵 Audio' : '🎬 Video'

    await safeEdit(conn, remoteJid, '🌙🤖 *' + global.BotName + '*\n' + bar(6) + '\n' + tpl(textos.progreso.descargandoServicio, { servicio }), keyMensaje)

    if (contentType.includes('audio/mpeg') || contentType.includes('video/mp4')) {
      let buffer = Buffer.from(await response.arrayBuffer())
      if (buffer.length < 1024) throw new Error('Archivo muy pequeño (' + buffer.length + ' bytes)')

      const titulo = decodeURIComponent(response.headers.get('x-title') || 'Media')
      await sendAndFree(conn, m.chat, m, tipo, buffer, titulo, servicio)

      const aviso = lineaEstadoLimite(response.headers.get('x-limite-diario-restantes'), response.headers.get('x-limite-diario-total'))
      const segundos = ((Date.now() - inicio) / 1000).toFixed(2)
      const cuerpoCompletado = tpl(textos.progreso.completado, { etiquetaTipo, titulo, segundos, servicio, aviso })
      await safeEdit(conn, remoteJid, '🌙🤖 *' + global.BotName + '*\n' + bar(10) + '\n' + cuerpoCompletado + '\n🌐 *' + global.BotName + ' music API*', keyMensaje)
      logDownloadEvent({ tipo, titulo, chat: m.chat, chatName: nombreChat(conn, m.chat), servicio, estado: 'completado', segundos: Number(segundos) })
      if (m.chat.endsWith('@g.us')) registrarDescargaExitosa(m.chat)
      return true
    }

    if (contentType.includes('application/json')) {
      const data = await response.json()
      if (!data.status || !data.resultado) throw new Error('No se pudo procesar la solicitud')

      const titulo = (data.resultado.titulo || 'Media').replace(/[\\/:*?"<>|]/g, '').slice(0, 80)
      const servicioJson = data.resultado.servicio || (t.desconocido || 'Desconocido')
      const enlaceDescarga = data.resultado.enlaceDescarga
      if (!enlaceDescarga) throw new Error('No se recibió enlace de descarga')

      await safeEdit(conn, remoteJid, '🌙🤖 *' + global.BotName + '*\n' + bar(7) + '\n' + tpl(textos.progreso.enviando, { servicio: servicioJson }), keyMensaje)

      let enviadoDirecto = false
      try {
        const directo = await fetchWithTimeout(enlaceDescarga, DOWNLOAD_TIMEOUT, 'GET', {})
        if (directo?.ok) {
          let buffer = Buffer.from(await directo.arrayBuffer())
          if (buffer.length >= 1024) {
            await sendAndFree(conn, m.chat, m, tipo, buffer, titulo, servicioJson)
            enviadoDirecto = true
          }
        }
      } catch {}

      if (!enviadoDirecto) {
        await sendViaUrl(conn, m.chat, m, tipo, enlaceDescarga, titulo, servicioJson)
      }

      const aviso = data.limiteDiario && !data.limiteDiario.unlimited
        ? lineaEstadoLimite(data.limiteDiario.restantes, data.limiteDiario.limite)
        : lineaEstadoLimite(null, null)
      const segundos = ((Date.now() - inicio) / 1000).toFixed(2)
      const cuerpoCompletado = tpl(textos.progreso.completado, { etiquetaTipo, titulo, segundos, servicio: servicioJson, aviso })
      await safeEdit(conn, remoteJid, '🌙🤖 *' + global.BotName + '*\n' + bar(10) + '\n' + cuerpoCompletado + '\n🌐 *' + global.BotName + ' music API*', keyMensaje)
      logDownloadEvent({ tipo, titulo, chat: m.chat, chatName: nombreChat(conn, m.chat), servicio: servicioJson, estado: 'completado', segundos: Number(segundos) })
      if (m.chat.endsWith('@g.us')) registrarDescargaExitosa(m.chat)
      return true
    }

    throw new Error('Respuesta no reconocida: ' + contentType)

  } catch (e) {
    if (e && e.status === 429) {
      try { await conn.sendMessage(m.chat, { react: { text: '⏳', key: m.key } }) } catch {}
      if (keyMensaje) { try { await conn.sendMessage(remoteJid, { delete: keyMensaje }) } catch {} }
      logDownloadEvent({ tipo, titulo: null, chat: m.chat, chatName: nombreChat(conn, m.chat), servicio: null, estado: 'limite', mensaje: 'limite alcanzado' })
      return false
    }
    const mensaje = (e && typeof e === 'object' && typeof e.message === 'string' && e.message) || (typeof e === 'string' ? e : 'Error desconocido')
    console.error('[Sistema] Procesamiento interrumpido:', mensaje)

    const comando = tipo === 'ytmp3' ? 'ytmp3' : 'ytmp4'
    const esTimeout = e?.name === 'AbortError' || /abort/i.test(mensaje)

    let textoError = e?.mensaje || null
    let sinBotones = !!e?.sinBotones

    if (esTimeout) {
      textoError = textos.timeout
      sinBotones = true
    } else if (!textoError) {
      textoError = textos.fallbackGenerico
    }

    const botones = sinBotones ? [] : [[t.boton_reintentar || '🔄 Reintentar', usedPrefix + comando + ' ' + url]]

    if (keyMensaje) await safeEdit(conn, remoteJid, textoError, keyMensaje)

    logDownloadEvent({ tipo, titulo: null, chat: m.chat, chatName: nombreChat(conn, m.chat), servicio: null, estado: 'error', mensaje })

    if (!sinBotones) {
      try {
        await interactiveUtils.sendNCarousel(conn, m.chat, textoError, global.BotName, 'https://i.imgur.com/5TWWBHJ.jpeg', botones, null, null, null, m, {})
      } catch {
        await safeReply(conn, m.chat, textoError, m)
      }
    }

    return false
  }
}

export async function playDirecto(conn, m, consulta, tipo, usedPrefix = '.') {
  const _tr = await global.loadTranslation(global.getIdioma?.(m) || 'es')
  const t = _tr?.plugins?.downloader_play || {}

  if (m.chat.endsWith('@g.us') && !isGroupDownloadEnabled(m.chat)) {
    await safeReply(conn, m.chat, t.grupo_desactivado || '🚫 Las descargas están desactivadas para este grupo.', m)
    return false
  }

  const textos = localizarTextosCliente(await obtenerTextosCliente(), t, global.getIdioma?.(m) || 'es')

  if (!consulta) {
    await safeReply(conn, m.chat, textos.validaciones.faltaConsulta, m)
    return false
  }

  try {
    let url = consulta
    if (!YT_RE.test(consulta)) {
      const resultados = await searchYT(consulta)
      const video = resultados[0]
      if (!video?.videoId) {
        await safeReply(conn, m.chat, textos.validaciones.sinResultados, m)
        return false
      }
      url = video.url
    }

    if (m.chat.endsWith('@g.us')) {
      const estadoLimite = puedeDescargar(m.chat)
      if (!estadoLimite.ok) {
        await safeReply(conn, m.chat, (t.limite_grupo || '🚫 Este grupo alcanzó el límite de *{limite}* descargas por día. Probá de nuevo mañana.').replace('{limite}', estadoLimite.limite), m)
        return false
      }
    }

    return await downloadMedia(conn, m, tipo, url, usedPrefix, t)
  } catch (e) {
    const mensaje = e?.mensaje || (e?.message === 'SIN_RESULTADOS' ? textos.validaciones.sinResultados : textos.fallbackGenerico)
    await safeReply(conn, m.chat, mensaje, m)
    return false
  }
}

const handler = async (m, { conn, text, command, usedPrefix }) => {
  const _tr = await global.loadTranslation(global.getIdioma?.(m) || 'es')
  const t = _tr?.plugins?.downloader_play || {}

  if (m.chat.endsWith('@g.us') && !isGroupDownloadEnabled(m.chat)) {
    await safeReply(conn, m.chat, t.grupo_desactivado || '🚫 Las descargas están desactivadas para este grupo.', m)
    return
  }

  const textos = localizarTextosCliente(await obtenerTextosCliente(), t, global.getIdioma?.(m) || 'es')

  if (command === 'play') {
    if (!text) {
      await safeReply(conn, m.chat, textos.validaciones.faltaConsulta, m)
      return
    }

    try {
      const esLink = YT_RE.test(text)
      const botones = [
        [t.boton_audio || '🎵 Audio', usedPrefix + 'ytmp3 ' + (esLink ? text : '')],
        [t.boton_video || '🎬 Video', usedPrefix + 'ytmp4 ' + (esLink ? text : '')]
      ]

      if (esLink) {
        const captionLink = decorarMensaje('🎶 *Descarga de YouTube*\n\n📺 ' + text + '\n\n_Usando API propia_')
        const imagenLink = 'https://i.imgur.com/5TWWBHJ.jpeg'
        const opcionesBoton = m.isGroup ? { specificRecipient: [m.sender], contextInfo: { mentionedJid: [m.sender] } } : {}
        const msgCarousel = await interactiveUtils.sendNCarousel(conn, m.chat, captionLink, global.BotName, imagenLink, botones, null, null, null, m, opcionesBoton)
        guardarCarousel(m.chat, text, msgCarousel, imagenLink, captionLink)
        return
      }

      const resultados = await searchYT(text)
      const video = resultados[0]

      if (!video?.videoId) {
        await safeReply(conn, m.chat, textos.validaciones.sinResultados, m)
        return
      }

      botones[0][1] = usedPrefix + 'ytmp3 ' + video.url
      botones[1][1] = usedPrefix + 'ytmp4 ' + video.url

      const thumbJpg = 'https://i.ytimg.com/vi/' + video.videoId + '/hqdefault.jpg'
      const captionVideo = decorarMensaje('🎶 *' + video.title + '*\n🎤 ' + (video.author || (t.desconocido || 'Desconocido')) + '\n⏱️ ' + (video.duration || '0:00') + '\n\n_Usando API propia_')
      const opcionesBoton = m.isGroup ? { specificRecipient: [m.sender], contextInfo: { mentionedJid: [m.sender] } } : {}
      const msgCarousel = await interactiveUtils.sendNCarousel(
        conn, m.chat, captionVideo, global.BotName, thumbJpg, botones, null, null, null, m, opcionesBoton
      )
      guardarCarousel(m.chat, video.url, msgCarousel, thumbJpg, captionVideo)
    } catch (e) {
      const mensaje = e?.mensaje || (e?.message === 'SIN_RESULTADOS' ? textos.validaciones.sinResultados : textos.fallbackGenerico)
      await safeReply(conn, m.chat, mensaje, m)
    }
    return
  }

  if (command === 'ytmp3' || command === 'ytmp4') {
    if (!text) {
      await safeReply(conn, m.chat, textos.validaciones.faltaEnlace, m)
      return
    }
    if (!YT_RE.test(text)) {
      await safeReply(conn, m.chat, textos.validaciones.enlaceInvalido, m)
      return
    }

    if (m.chat.endsWith('@g.us')) {
      const estadoLimite = puedeDescargar(m.chat)
      if (!estadoLimite.ok) {
        await safeReply(conn, m.chat, (t.limite_grupo || '🚫 Este grupo alcanzó el límite de *{limite}* descargas por día. Probá de nuevo mañana.').replace('{limite}', estadoLimite.limite), m)
        return
      }
    }

    downloadMedia(conn, m, command, text, usedPrefix, t).catch(e =>
      safeReply(conn, m.chat, (t.error_critico || '❌ Error crítico: {mensaje}').replace('{mensaje}', e?.message || (t.error_desconocido || 'Error desconocido')), m)
    )
  }
}

handler.command = ['play', 'ytmp3', 'ytmp4']
handler.tags = ['downloader']
handler.help = ['play nombre/url', 'ytmp3 url', 'ytmp4 url']

export default handler
