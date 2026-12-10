import axios from 'axios'
import fs from 'fs'
import fetch from 'node-fetch'
import { obtenerMenuIuman, verificarMenuIuman } from '../src/assets/images/menu/languages/es/menu-img.js'
import { cargarOGenerarAPIKey } from '../src/libraries/api/apiKeyManager.js'
import { cabecerasDescarga } from '../src/libraries/api/clientIdentity.js'

const configContent = fs.readFileSync('./config.js', 'utf-8')
if (!configContent.includes('Luna-Botv6')) throw new Error('Handler bloqueado')
try { verificarMenuIuman() } catch { throw new Error('Archivo de configuracion faltante o invalido') }

const SERVER_URL = obtenerMenuIuman()
const API_KEY = cargarOGenerarAPIKey()
const DL_HEADERS = cabecerasDescarga(API_KEY)
const TIMEOUT = 30000
const MAX_MB = 100
const ENLACE_MEDIAFIRE = /^https?:\/\/(?:www\.)?mediafire\.com\/(?:file\/[\w-]+|download\/[\w-]+|\?[\w-]+)/i

const ft = async (url, headers = {}) => {
	const c = new AbortController()
	const t = setTimeout(() => c.abort(), TIMEOUT)
	try { const r = await fetch(url, { signal: c.signal, headers }); clearTimeout(t); return r }
	catch (e) { clearTimeout(t); throw e }
}

const handler = async (m, { conn, args, usedPrefix, command }) => {
  const _tr = await global.loadTranslation(global.getIdioma?.(m) || 'es')
  const t = _tr?.plugins?.downloader_mediafire || {}
  if (!args[0]) {
    const ejemplo = usedPrefix + command
    throw t.uso?.replace('{ejemplo}', ejemplo) || `_*< DESCARGAS - MEDIAFIRE />*_\n\n*[ ℹ️ ] Ingresa un enlace de MediaFire.*\n\n*[ 💡 ] Ejemplo:* ${ejemplo} http://www.mediafire.com/file/7a28wroqlhtfws7/archivo.jpeg`
  }

  const url = args[0].trim()

  if (!ENLACE_MEDIAFIRE.test(url)) {
    return m.reply(t.url_invalida || '❌ *Ese no es un enlace válido de MediaFire.*\n\nDebe tener el formato:\nhttp://www.mediafire.com/file/xxxxx/nombre.ext')
  }

  let statusMsg

  try {
    statusMsg = await conn.sendMessage(m.chat, { text: t.buscando?.replace('{barra}', barraProgreso(0)) || `🔎 *Buscando el enlace de descarga...*\n${barraProgreso(0)}` }, { quoted: m })

    const info = await mediafireDl(url)

    const megas = megasDeTamano(info.size)
    if (megas !== null && megas > MAX_MB) {
      throw errorAmigable((t.muy_grande || '📦 *El archivo pesa {tamano} y el máximo que bajo de una vez es {maximo} MB.*\n\nProbá con un archivo más chico.').replace('{tamano}', info.size).replace('{maximo}', String(MAX_MB)))
    }

    await editarEstado(conn, m, statusMsg, t.iniciando?.replace('{nombre}', info.name).replace('{tamano}', info.size).replace('{barra}', barraProgreso(0)) || `📄 *${info.name}*\n📦 ${info.size}\n\n⬇️ *Iniciando descarga...*\n${barraProgreso(0)}`)

    let ultimoPorcentaje = 0
    const buffer = await descargarArchivo(info.link, async (porcentaje) => {
      if (porcentaje - ultimoPorcentaje >= 10 || porcentaje === 100) {
        ultimoPorcentaje = porcentaje
        await editarEstado(conn, m, statusMsg, t.descargando?.replace('{nombre}', info.name).replace('{tamano}', info.size).replace('{barra}', barraProgreso(porcentaje)) || `📄 *${info.name}*\n📦 ${info.size}\n\n⬇️ *Descargando...*\n${barraProgreso(porcentaje)}`)
      }
    })

    if (!buffer || buffer.length === 0) {
      throw new Error('El archivo descargado está vacío')
    }

    await editarEstado(conn, m, statusMsg, t.enviando?.replace('{nombre}', info.name).replace('{tamano}', info.size).replace('{barra}', barraProgreso(100)) || `📄 *${info.name}*\n📦 ${info.size}\n\n📤 *Enviando archivo...*\n${barraProgreso(100)}`)

    const caption = t.caption?.replace('{nombre}', info.name).replace('{tamano}', info.size).replace('{fecha}', info.date).replace('{mime}', info.mime) || `*✅ DESCARGA COMPLETA - MEDIAFIRE*\n\n📄 *Nombre:* ${info.name}\n📦 *Tamaño:* ${info.size}\n🗓️ *Fecha:* ${info.date}\n🧬 *Tipo:* ${info.mime}`

    await conn.sendFile(m.chat, buffer, info.name, caption, m, null, { mimetype: info.mime, asDocument: true })

    await editarEstado(conn, m, statusMsg, t.enviado?.replace('{nombre}', info.name).replace('{barra}', barraProgreso(100)) || `✅ *${info.name}* enviado correctamente.\n${barraProgreso(100)}`)

  } catch (error) {
    const textoError = textoDeError(error, t)
    if (statusMsg) {
      await editarEstado(conn, m, statusMsg, textoError)
    } else {
      await m.reply(textoError)
    }
  }
}

function textoDeError(error, t) {
  if (error?.amigable) return error.message
  const detalle = String(error?.message || 'sin detalle')
  if (/status code 404/i.test(detalle)) {
    return t.no_existe || '❌ *Ese archivo ya no está en MediaFire.*\n\nPuede que lo haya borrado el dueño o que el enlace esté cortado.'
  }
  if (/status code 40[13]/i.test(detalle)) {
    return t.privado || '🔒 *MediaFire no me deja bajar ese archivo.*\n\nPuede ser privado, tener contraseña o estar vencido.'
  }
  if (/maxContentLength|maxBodyLength/i.test(detalle)) {
    return (t.muy_grande || '📦 *El archivo pesa {tamano} y el máximo que bajo de una vez es {maximo} MB.*\n\nProbá con un archivo más chico.')
      .replace('{tamano}', 'más de lo permitido')
      .replace('{maximo}', String(MAX_MB))
  }
  if (/timeout|aborted|ENOTFOUND|ECONNRESET|socket hang up/i.test(detalle)) {
    return t.sin_respuesta || '⏳ *MediaFire no me contestó a tiempo.*\n\nPuede que el archivo sea muy pesado o que el enlace esté caído. Probá de nuevo en un rato.'
  }
  return (t.error || '❌ *No se pudo procesar el enlace de MediaFire.*\n\n🧾 *Detalle:* {error}').replace('{error}', detalle)
}

function errorAmigable(texto) {
  return Object.assign(new Error(texto), { amigable: true })
}

function megasDeTamano(texto) {
  const partes = String(texto || '').match(/([\d.,]+)\s*(B|KB|MB|GB)/i)
  if (!partes) return null
  const valor = Number(partes[1].replace(',', '.'))
  if (!Number.isFinite(valor)) return null
  const unidad = partes[2].toUpperCase()
  if (unidad === 'GB') return valor * 1024
  if (unidad === 'MB') return valor
  if (unidad === 'KB') return valor / 1024
  return valor / 1048576
}

function barraProgreso(porcentaje) {
  const totalBloques = 10
  const llenos = Math.round((porcentaje / 100) * totalBloques)
  const vacios = totalBloques - llenos
  return `🟩`.repeat(llenos) + `⬜`.repeat(vacios) + ` ${porcentaje}%`
}

async function editarEstado(conn, m, statusMsg, texto) {
  try {
    await conn.sendMessage(m.chat, { text: texto, edit: statusMsg.key })
  } catch (error) {
    await m.reply(texto)
  }
}

handler.command = /^(mediafire|mediafiredl|dlmediafire)$/i
export default handler

async function mediafireDl(url) {
  const res = await ft(SERVER_URL + '/api/mediafire?url=' + encodeURIComponent(url), DL_HEADERS)
  const data = await res.json()
  if (!data.status) throw new Error(data.error || 'No se pudo resolver el enlace de MediaFire')
  return { name: data.name, size: data.size, date: data.date, mime: data.mime, link: data.link }
}

async function descargarArchivo(link, onProgreso) {
  const response = await axios.get(link, {
    responseType: 'arraybuffer',
    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36' },
    timeout: 60000,
    maxContentLength: MAX_MB * 1024 * 1024,
    maxBodyLength: MAX_MB * 1024 * 1024,
    onDownloadProgress: (progressEvent) => {
      if (progressEvent.total && onProgreso) {
        const porcentaje = Math.floor((progressEvent.loaded / progressEvent.total) * 100)
        onProgreso(porcentaje)
      }
    }
  })
  return Buffer.from(response.data)
}