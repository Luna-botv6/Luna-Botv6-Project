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
const TIMEOUT = 90000

const fr = async (url, body, headers = {}) => {
	const c = new AbortController()
	const t = setTimeout(() => c.abort(), TIMEOUT)
	try {
		const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body), signal: c.signal })
		clearTimeout(t)
		return r
	} catch (e) { clearTimeout(t); throw e }
}

const handler = async (m, { conn, usedPrefix, command, args }) => {
	const idioma = global.db.data.users[m.sender]?.language || global.defaultLenguaje
	const tradutor = JSON.parse(fs.readFileSync(`./src/lunaidiomas/${idioma}.json`))?.plugins?.herramientas_hd

	try {
		const q = m.quoted ? m.quoted : m
		const mime = (q.msg || q).mimetype || q.mediaType || ''

		if (!mime) return m.reply(`${tradutor?.texto1 || 'Enviá o respondé una imagen'} *${usedPrefix + command}*`)
		if (!/image\/(jpe?g|png|webp)/.test(mime)) return m.reply(`${tradutor?.texto2?.[0] || 'Solo imágenes'} (${mime})`)

		await m.reply(tradutor?.texto3 || '🔍 Mejorando la imagen, esperá un momento...')

		const imgBuffer = await q.download?.()
		if (!imgBuffer) return m.reply(tradutor?.texto4 || '❌ No se pudo descargar la imagen')

		const escala = Math.min(3, Math.max(1, parseInt(args?.[0], 10) || 2))
		const res = await fr(SERVER_URL + '/api/hd', { image: imgBuffer.toString('base64'), escala }, DL_HEADERS)
		const data = await res.json()
		if (!data.status || !data.image) return m.reply(tradutor?.texto4 || '❌ Error al procesar la imagen')

		const buffer = Buffer.from(data.image, 'base64')
		const detalle = data.ancho && data.alto ? ` (${data.ancho}×${data.alto})` : ''

		await conn.sendMessage(m.chat, {
			image: buffer,
			caption: '✨ *Imagen mejorada*' + detalle + ' — ' + global.BotName
		}, { quoted: m })
	} catch (e) {
		return m.reply(typeof e === 'string' ? e : (tradutor?.texto4 || '❌ Error al procesar la imagen'))
	}
}

handler.help = ['remini', 'hd', 'enhance']
handler.tags = ['ai', 'tools']
handler.command = ['remini', 'hd', 'enhance']
export default handler