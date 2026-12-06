import { downloadContentFromMessage, prepareWAMessageMedia, generateWAMessageFromContent } from '@whiskeysockets/baileys'
import { spawn } from 'child_process'
import { createHash } from 'crypto'
import { promises as fsp } from 'fs'
import os from 'os'
import path from 'path'
import fetch from 'node-fetch'
import { sticker as crearSticker, sticker6, sticker6Chico } from '../src/libraries/sticker.js'
import { obtenerMenuIuman, verificarMenuIuman } from '../src/assets/images/menu/languages/es/menu-img.js'
import { cargarOGenerarAPIKey } from '../src/libraries/api/apiKeyManager.js'
import { cabecerasDescarga } from '../src/libraries/api/clientIdentity.js'

try { verificarMenuIuman() } catch { throw new Error('Archivo de configuracion faltante o invalido') }

const SERVER_URL = obtenerMenuIuman()
const DL_HEADERS = cabecerasDescarga(cargarOGenerarAPIKey())

const MAX_SEG = 10
const MIME_AUDIO = 'audio/ogg; codecs=opus'
const MAX_STICKER = 1000 * 1000
const TTL_PENDIENTE = 5 * 60 * 1000
const TTL_RECIENTE = 10 * 60 * 1000
const MAX_CACHE = 500

const pendientes = new Map()
const recientes = new Map()

const claveDe = (chat, sender) => `${chat}|${sender}`
const tipoDe = (x) => x?.mtype || ''
const mimeDe = (x) => x?.mimetype || x?.msg?.mimetype || ''
const segundosDe = (x) => Number(x?.seconds || x?.msg?.seconds || 0) || 0
const esAudio = (tipo) => tipo === 'audioMessage' || tipo === 'pttMessage'
const esSticker = (tipo) => tipo === 'stickerMessage'
const esVideo = (tipo) => tipo === 'videoMessage' || tipo === 'ptvMessage'
const esImagen = (tipo) => tipo === 'imageMessage'
const esAudioDoc = (x) => tipoDe(x) === 'documentMessage' && /audio|ogg|opus|mpeg|mp3|m4a|aac|wav|amr/i.test(mimeDe(x))
const esWebp = (b) => Buffer.isBuffer(b) && b.length > 32 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP'
const esOgg = (b) => Buffer.isBuffer(b) && b.length > 4 && b.toString('ascii', 0, 4) === 'OggS'

const bajarAudioMedia = async (media) => {
  try {
    const stream = await downloadContentFromMessage(media, 'audio')
    const partes = []
    for await (const p of stream) partes.push(p)
    const buf = Buffer.concat(partes)
    return buf.length ? buf : null
  } catch {
    return null
  }
}

const cachearStickerRecibido = async (m, audioMedia) => {
  try {
    const cache = global.stickerAudioCache || (global.stickerAudioCache = new Map())
    const id = m?.key?.id
    if (id && cache.has(id)) return
    const audio = await bajarAudioMedia(audioMedia)
    if (!audio) return
    const entrada = { audio, ts: Date.now() }
    if (id) cache.set(id, entrada)
    let huellaArchivo = ''
    try {
      const fs256 = m?.msg?.fileSha256
      if (fs256) {
        huellaArchivo = Buffer.from(fs256).toString('hex')
        cache.set('f:' + huellaArchivo, entrada)
      }
    } catch {}
    fsp.appendFile('./debug-tovideo.log', `[${new Date().toISOString()}] RECV id=${id || '?'} f=${huellaArchivo.slice(0, 12)} audio=${audio.length} cache=${cache.size}\n`).catch(() => {})
    if (cache.size > 900) {
      const orden = [...cache.entries()].sort((a, b) => (a[1]?.ts || 0) - (b[1]?.ts || 0))
      for (const [clave] of orden.slice(0, cache.size - 900)) cache.delete(clave)
    }
  } catch {}
}

const limpiar = (mapa, ttl) => {
  const ahora = Date.now()
  for (const [k, v] of mapa) if (ahora - (v?.ts || 0) > ttl) mapa.delete(k)
  if (mapa.size > MAX_CACHE) {
    const viejos = [...mapa.entries()].sort((a, b) => (a[1]?.ts || 0) - (b[1]?.ts || 0)).slice(0, mapa.size - MAX_CACHE)
    for (const [k] of viejos) mapa.delete(k)
  }
}

const bajar = async (x) => {
  if (!x) return null
  try {
    if (typeof x.download === 'function') {
      const buf = await x.download()
      if (Buffer.isBuffer(buf) && buf.length) return buf
    }
  } catch {}
  try {
    const mensaje = x?.message && typeof x.message === 'object' ? x.message : x
    const tipo = tipoDe(x) || Object.keys(mensaje || {})[0]
    const media = mensaje?.[tipo]
    if (!media || (!media.directPath && !media.url)) return null
    const limpio = tipo.replace(/Message$/, '').replace('ptv', 'video')
    const stream = await downloadContentFromMessage(media, limpio)
    const partes = []
    for await (const p of stream) partes.push(p)
    const buf = Buffer.concat(partes)
    return buf.length ? buf : null
  } catch {
    return null
  }
}

const correr = (args) => new Promise((resolver, rechazar) => {
  let proceso
  try {
    proceso = spawn('ffmpeg', ['-y', '-loglevel', 'error', ...args])
  } catch (e) {
    return rechazar(e)
  }
  let salidaError = ''
  proceso.stderr.on('data', (d) => {
    salidaError = (salidaError + d.toString()).slice(-300)
  })
  proceso.on('error', rechazar)
  proceso.on('close', (codigo) => (codigo === 0 ? resolver() : rechazar(new Error(`ffmpeg ${codigo} ${salidaError.trim()}`))))
})

const aOpus = async (buffer, seg) => {
  const id = `sa-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const entrada = path.join(os.tmpdir(), `${id}.bin`)
  const intermedio = path.join(os.tmpdir(), `${id}.mp3`)
  const salida = path.join(os.tmpdir(), `${id}.ogg`)
  try {
    await fsp.writeFile(entrada, buffer)
    let fuente = entrada
    try {
      await correr(['-i', entrada, '-vn', '-map', '0:a:0', '-t', String(seg), '-c:a', 'libmp3lame', '-b:a', '192k', '-ar', '44100', '-ac', '2', intermedio])
      fuente = intermedio
    } catch {}
    await correr(['-i', fuente, '-vn', '-map', '0:a:0', '-c:a', 'libopus', '-b:a', '32k', '-ar', '48000', '-ac', '1', '-application', 'voip', '-f', 'ogg', salida])
    const listo = await fsp.readFile(salida)
    return listo?.length ? listo : null
  } catch {
    return null
  } finally {
    await fsp.unlink(entrada).catch(() => {})
    await fsp.unlink(intermedio).catch(() => {})
    await fsp.unlink(salida).catch(() => {})
  }
}

const prepararAudio = async (buffer, seg, duracion) => {
  if (!Buffer.isBuffer(buffer) || !buffer.length) return null
  if (esOgg(buffer) && duracion <= MAX_SEG) return buffer
  const convertido = await aOpus(buffer, seg)
  if (convertido) return convertido
  return esOgg(buffer) ? buffer : null
}

const planificarRecorte = (duracion) => {
  const numero = Number(duracion)
  const seg = Number.isFinite(numero) && numero > 0
    ? Math.min(MAX_SEG, Math.max(1, Math.ceil(numero)))
    : MAX_SEG
  const recortar = !Number.isFinite(numero) || numero <= 0 || numero > seg + 0.05
  return { seg, recortar }
}

const recortarVideo = async (buffer, seg) => {
  const id = `sa-cut-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const entrada = path.join(os.tmpdir(), `${id}.bin`)
  const salida = path.join(os.tmpdir(), `${id}.mp4`)
  try {
    await fsp.writeFile(entrada, buffer)
    await correr(['-i', entrada, '-t', String(seg), '-c:v', 'mpeg4', '-q:v', '4', '-c:a', 'aac', '-b:a', '64k', '-movflags', '+faststart', salida])
    const listo = await fsp.readFile(salida)
    return listo?.length ? listo : null
  } catch {
    return null
  } finally {
    await fsp.unlink(entrada).catch(() => {})
    await fsp.unlink(salida).catch(() => {})
  }
}

const onda = (buffer) => {
  const marcas = new Uint8Array(64)
  if (!Buffer.isBuffer(buffer) || !buffer.length) return marcas
  const paso = Math.max(1, Math.floor(buffer.length / 64))
  for (let i = 0; i < 64; i++) {
    const inicio = i * paso
    const fin = Math.min(buffer.length, inicio + paso)
    let suma = 0
    for (let j = inicio; j < fin; j++) suma += Math.abs(buffer[j] - 128)
    marcas[i] = Math.min(100, Math.round((suma / Math.max(1, fin - inicio)) * 1.5))
  }
  return marcas
}

const reaccion = (conn, m, emoji) => {
  try {
    return conn.sendMessage(m.chat, { react: { text: emoji, key: m.key } }).catch(() => {})
  } catch {
    return null
  }
}

const aplicarTexto = async (buffer, texto, tipo) => {
  try {
    const res = await fetch(SERVER_URL + '/api/sticker/text', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...DL_HEADERS },
      body: JSON.stringify({ media: buffer.toString('base64'), texto, tipo })
    })
    if (!res.ok) return null
    const data = await res.json()
    if (!data.status || !data.media) return null
    const salida = Buffer.from(data.media, 'base64')
    return salida.length ? salida : null
  } catch (e) {
    console.log('[STICKERAUDIO] texto error', e?.message || e)
    return null
  }
}

const mandar = async (conn, m, webp, opus, seg, animado) => {
  const marcas = onda(opus)
  const subida = { upload: conn.waUploadToServer }
  const stickerMedia = await prepareWAMessageMedia({ sticker: webp, mimetype: 'image/webp', isAnimated: animado === true }, subida)
  const audioMedia = await prepareWAMessageMedia({ audio: opus, mimetype: MIME_AUDIO, ptt: false, seconds: seg, waveform: marcas }, subida)
  if (!stickerMedia?.stickerMessage || !audioMedia?.audioMessage) throw new Error('No se pudo preparar el sticker o el audio')
  const contenido = {
    ...stickerMedia.stickerMessage,
    isAnimated: animado === true,
    stickerSentTs: Date.now(),
    audioMessage: {
      ...audioMedia.audioMessage,
      mimetype: MIME_AUDIO,
      seconds: seg,
      ptt: false,
      waveform: marcas
    }
  }
  const armado = generateWAMessageFromContent(m.chat, {
    audioStickerMessage: { message: { stickerMessage: contenido } }
  }, { quoted: m, userJid: conn.user?.jid || conn.user?.id })
  if (!armado?.message?.audioStickerMessage?.message?.stickerMessage?.audioMessage) throw new Error('Este Baileys no soporta audio dentro del sticker')
  await conn.relayMessage(m.chat, armado.message, { messageId: armado.key.id })
  try {
    const cache = global.stickerAudioCache || (global.stickerAudioCache = new Map())
    const huella = createHash('sha256').update(webp).digest('hex')
    const entrada = { audio: opus, ts: Date.now() }
    cache.set(armado.key.id, entrada)
    cache.set('w:' + huella, entrada)
    let huellaArchivo = ''
    try {
      const fs256 = stickerMedia.stickerMessage.fileSha256
      if (fs256) {
        huellaArchivo = Buffer.from(fs256).toString('hex')
        cache.set('f:' + huellaArchivo, entrada)
      }
    } catch {}
    fsp.appendFile('./debug-tovideo.log', `[${new Date().toISOString()}] SEND id=${armado.key.id} w=${huella.slice(0, 12)} f=${huellaArchivo.slice(0, 12)} webp=${webp.length} audio=${opus.length} cache=${cache.size}\n`).catch(() => {})
    if (cache.size > 900) {
      const orden = [...cache.entries()].sort((a, b) => (a[1]?.ts || 0) - (b[1]?.ts || 0))
      for (const [id] of orden.slice(0, cache.size - 900)) cache.delete(id)
    }
  } catch {}
  return armado
}

const combinar = async (conn, m, webp, animado, audio, duracion) => {
  const seg = Math.min(MAX_SEG, Math.max(1, Math.round(duracion || MAX_SEG)))
  const opus = await prepararAudio(audio, seg, duracion)
  if (!opus) return null
  return mandar(conn, m, webp, opus, seg, animado)
}

const handler = async (m, { conn, usedPrefix, command, args }) => {
  const uso = `${usedPrefix || ''}${command || 'sa'}`
  let t = {}
  try {
    t = (await global.loadTranslation?.(global.getIdioma?.(m) || 'es'))?.plugins?.sticker_audio || {}
  } catch {}

  const responder = (clave, porDefecto) => {
    const texto = t[clave] || porDefecto || '❌ No pude hacer eso.'
    return m.reply(texto.replace(/\{cmd\}/g, uso))
  }

  const q = m.quoted
  const tipoM = tipoDe(m)
  const chat = m.chat
  const sender = m.sender
  const k = claveDe(chat, sender)
  const pack = global.packsticker || global.packname || global.BotName || 'Luna Bot'
  const author = global.packsticker2 || global.author || global.BotName || 'Luna Bot'
  const texto = String((args || []).join(' ') || '').trim().slice(0, 200)

  try {
    if (!q) {
      if (esAudio(tipoM) || esAudioDoc(m)) {
        const audio = await bajar(m)
        if (!audio) return responder('no_descarga', '❌ No pude descargar ese audio, probá de nuevo.')
        pendientes.set(k, { tipo: 'audio', buffer: audio, duracion: segundosDe(m), ts: Date.now() })
        return responder('pide_sticker', '🎨 Listo, guardé ese audio.\n\nMandá ahora el *sticker* al que se lo querés pegar.')
      }
      return responder('ayuda', `🎧 *Sticker con audio*\n\n1️⃣ Mandá el audio (nota de voz o archivo) y respondé a tu *sticker* con *{cmd}*.\n2️⃣ O respondé al *audio* con *{cmd}* y después mandá el *sticker*.\n\n🎬 También sirve con videos: respondé al video con *{cmd}* y sale el sticker animado con su audio.`)
    }

    if (esVideo(tipoDe(q))) {
      await reaccion(conn, m, '⏳')
      const video = await bajar(q)
      if (!video) {
        await reaccion(conn, m, '❌')
        return responder('no_descarga', '❌ No pude descargar ese video.')
      }
      const duracion = segundosDe(q)
      const { seg, recortar } = planificarRecorte(duracion)
      let videoFinal = video
      if (recortar) {
        const recortado = await recortarVideo(video, seg)
        if (!recortado) {
          await reaccion(conn, m, '❌')
          return responder('no_recorta', '❌ Ese video dura más de 10 segundos y no pude recortarlo. Probá con uno más corto.')
        }
        videoFinal = recortado
      }
      if (texto) {
        const conTexto = await aplicarTexto(videoFinal, texto, 'video')
        if (conTexto) {
          videoFinal = conTexto
        }
      }
      let webp = await crearSticker(videoFinal, false, pack, author)
      if (!esWebp(webp) || webp.length > MAX_STICKER) {
        try {
          let local = await sticker6(videoFinal)
          if (!esWebp(local) || local.length > MAX_STICKER) {
            const chico = await sticker6Chico(videoFinal)
            if (esWebp(chico) && (!esWebp(local) || chico.length < local.length)) local = chico
          }
          if (esWebp(local)) webp = local
        } catch (e) {
          console.log('[STICKERAUDIO] sticker6 error', e?.message || e)
        }
      }
      if (!esWebp(webp) || webp.length > MAX_STICKER) {
        await reaccion(conn, m, '❌')
        return responder('no_video', '❌ No pude convertir ese video en sticker.')
      }
      const opus = await prepararAudio(videoFinal, seg, seg)
      if (!opus) {
        await conn.sendMessage(m.chat, { sticker: webp }, { quoted: m })
        await reaccion(conn, m, '✅')
        return
      }
      await mandar(conn, m, webp, opus, seg, webp.includes('ANMF'))
      await reaccion(conn, m, '✅')
      return
    }

    if (esAudio(tipoDe(q)) || esAudioDoc(q)) {
      const audio = await bajar(q)
      if (!audio) return responder('no_descarga', '❌ No pude descargar ese audio, probá de nuevo.')
      pendientes.set(k, { tipo: 'audio', buffer: audio, duracion: segundosDe(q), texto, ts: Date.now() })
      return responder('pide_sticker', '🎨 Listo, guardé ese audio.\n\nMandá ahora el *sticker* o la *imagen* a la que se lo querés pegar.')
    }

    if (esSticker(tipoDe(q))) {
      let webp = await bajar(q)
      if (!esWebp(webp)) return responder('no_sticker', '❌ El mensaje que citaste no es un sticker válido.')
      if (texto) {
        const conTexto = await aplicarTexto(webp, texto, 'image')
        if (conTexto) {
          const rehecho = await crearSticker(conTexto, false, pack, author)
          if (esWebp(rehecho) && rehecho.length <= MAX_STICKER) webp = rehecho
        }
      }
      if (webp.length > MAX_STICKER) {
        try {
          const chico = await sticker6Chico(webp)
          if (esWebp(chico) && chico.length < webp.length) webp = chico
        } catch {}
      }
      if (webp.length > MAX_STICKER) return responder('grande', '❌ Ese sticker es demasiado grande.')
      const animado = q?.isAnimated === true || webp.includes('ANMF')

      let fuente = null
      if (esAudio(tipoM) || esAudioDoc(m)) {
        const propio = await bajar(m)
        if (propio) fuente = { buffer: propio, duracion: segundosDe(m) }
      }
      if (!fuente) {
        limpiar(recientes, TTL_RECIENTE)
        const guardado = recientes.get(k)
        if (guardado) {
          const audio = await bajar(guardado.msg)
          if (audio) fuente = { buffer: audio, duracion: guardado.duracion }
        }
      }
      if (!fuente) {
        pendientes.set(k, { tipo: 'sticker', buffer: webp, animado, ts: Date.now() })
        return responder('pide_audio', '🔊 Listo, guardé ese sticker.\n\nMandá ahora el *audio* (nota de voz o archivo) en un mensaje aparte y se lo pego.')
      }

      pendientes.delete(k)
      await reaccion(conn, m, '⏳')
      const enviado = await combinar(conn, m, webp, animado, fuente.buffer, fuente.duracion)
      if (!enviado) {
        await reaccion(conn, m, '❌')
        return responder('error_audio', '❌ No pude preparar ese audio para el sticker, probá con otro.')
      }
      await reaccion(conn, m, '✅')
      return
    }

    if (esImagen(tipoDe(q))) {
      await reaccion(conn, m, '⏳')
      let imagen = await bajar(q)
      if (!imagen) {
        await reaccion(conn, m, '❌')
        return responder('no_descarga', '❌ No pude descargar esa imagen.')
      }
      if (texto) {
        const conTexto = await aplicarTexto(imagen, texto, 'image')
        if (conTexto) imagen = conTexto
      }
      let webp = await crearSticker(imagen, false, pack, author)
      if (!esWebp(webp)) {
        try {
          const local = await sticker6(imagen)
          if (esWebp(local)) webp = local
        } catch {}
      }
      if (!esWebp(webp)) {
        await reaccion(conn, m, '❌')
        return responder('no_imagen', '❌ No pude convertir esa imagen en sticker.')
      }
      if (webp.length > MAX_STICKER) {
        try {
          const chico = await sticker6Chico(webp)
          if (esWebp(chico) && chico.length < webp.length) webp = chico
        } catch {}
      }
      if (webp.length > MAX_STICKER) {
        await reaccion(conn, m, '❌')
        return responder('grande', '❌ Ese sticker es demasiado grande.')
      }
      const animado = webp.includes('ANMF')
      let fuente = null
      limpiar(recientes, TTL_RECIENTE)
      const guardado = recientes.get(k)
      if (guardado) {
        const audio = await bajar(guardado.msg)
        if (audio) fuente = { buffer: audio, duracion: guardado.duracion }
      }
      if (fuente) {
        const enviado = await combinar(conn, m, webp, animado, fuente.buffer, fuente.duracion)
        if (!enviado) {
          await reaccion(conn, m, '❌')
          return responder('error_audio', '❌ No pude preparar ese audio para el sticker, probá con otro.')
        }
      } else {
        await conn.sendMessage(m.chat, { sticker: webp }, { quoted: m })
      }
      await reaccion(conn, m, '✅')
      return
    }

    return responder('ayuda', `🎧 *Sticker con audio o texto*\n\n▪️ Respondé con *{cmd}* a un *video*, *sticker*, *imagen* o *audio*.\n▪️ Con texto: *{cmd} hola 😀* (se escribe solo).\n▪️ Si el video o la imagen no tienen audio, sale el sticker igual.`)
  } catch (e) {
    console.log('[STICKERAUDIO]', e?.message || e)
    await reaccion(conn, m, '❌')
    return responder('error', '❌ Algo falló armando el sticker con audio, probá de nuevo.')
  }
}

handler.all = async function (m, { conn }) {
  try {
    const chat = m?.chat
    const sender = m?.sender
    if (!chat || !sender) return

    const k = claveDe(chat, sender)
    const tipo = tipoDe(m)

    if (esAudio(tipo) || esAudioDoc(m)) {
      limpiar(recientes, TTL_RECIENTE)
      recientes.set(k, { msg: m, duracion: segundosDe(m), ts: Date.now() })
    }

    if (esSticker(tipo)) {
      const audioMedia = m.msg?.audioMessage || m.message?.stickerMessage?.audioMessage || m.message?.audioStickerMessage?.message?.stickerMessage?.audioMessage
      if (audioMedia) await cachearStickerRecibido(m, audioMedia)
    }

    if (!pendientes.size) return
    const pendiente = pendientes.get(k)
    if (!pendiente) return
    if (Date.now() - pendiente.ts > TTL_PENDIENTE) {
      pendientes.delete(k)
      return
    }

    if (typeof m.text === 'string' && m.text.trim() && global.prefix?.test?.(m.text.trim())) return

    if (pendiente.tipo === 'sticker') {
      if (!esAudio(tipo) && !esAudioDoc(m)) return
      const audio = await bajar(m)
      if (!audio) return
      pendientes.delete(k)
      const enviado = await combinar(conn, m, pendiente.buffer, pendiente.animado, audio, segundosDe(m))
      if (!enviado) {
        await reaccion(conn, m, '❌')
        await m.reply('❌ No pude preparar ese audio para el sticker, probá con otro.')
        return
      }
      await reaccion(conn, m, '✅')
      return
    }

    if (pendiente.tipo === 'audio') {
      if (!esSticker(tipo) && !esImagen(tipo)) return
      let webp = null
      if (esSticker(tipo)) {
        webp = await bajar(m)
        if (!esWebp(webp)) return
        if (pendiente.texto) {
          const conTexto = await aplicarTexto(webp, pendiente.texto, 'image')
          if (conTexto) {
            const rehecho = await crearSticker(conTexto, false, global.packsticker || global.packname || global.BotName || 'Luna Bot', global.packsticker2 || global.author || global.BotName || 'Luna Bot')
            if (esWebp(rehecho)) webp = rehecho
          }
        }
      } else {
        let imagen = await bajar(m)
        if (!imagen) return
        if (pendiente.texto) {
          const conTexto = await aplicarTexto(imagen, pendiente.texto, 'image')
          if (conTexto) imagen = conTexto
        }
        webp = await crearSticker(imagen, false, global.packsticker || global.packname || global.BotName || 'Luna Bot', global.packsticker2 || global.author || global.BotName || 'Luna Bot')
        if (!esWebp(webp)) return
      }
      if (webp.length > MAX_STICKER) {
        try {
          const chico = await sticker6Chico(webp)
          if (esWebp(chico) && chico.length < webp.length) webp = chico
        } catch {}
      }
      if (webp.length > MAX_STICKER) {
        pendientes.delete(k)
        await m.reply('❌ Ese sticker es demasiado grande.')
        return
      }
      pendientes.delete(k)
      const animado = m?.msg?.isAnimated === true || webp.includes('ANMF')
      const enviado = await combinar(conn, m, webp, animado, pendiente.buffer, pendiente.duracion)
      if (!enviado) {
        await reaccion(conn, m, '❌')
        await m.reply('❌ No pude armar el sticker con ese audio, probá con otro.')
        return
      }
      await reaccion(conn, m, '✅')
    }
  } catch (e) {
    console.log('[STICKERAUDIO]', e?.message || e)
  }
}

handler.command = ['sa', 'stickeraudio', 'stickeraudioagregar', 'stickersonoro']
handler.tags = ['sticker']
handler.help = ['sa']

export const __test = { planificarRecorte, recortarVideo, prepararAudio, MAX_SEG }

export default handler
