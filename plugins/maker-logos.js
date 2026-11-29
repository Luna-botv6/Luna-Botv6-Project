import fs from 'fs'
import fetch from 'node-fetch'
import { obtenerMenuIuman, verificarMenuIuman } from '../src/assets/images/menu/languages/es/menu-img.js'
import { cargarOGenerarAPIKey } from '../src/libraries/api/apiKeyManager.js'
import { cabecerasDescarga } from '../src/libraries/api/clientIdentity.js'
import { construirMenu, crearCabecera, parsearPagina, paginasDeEfecto, botonVolverAlMenu } from '../lib/funcion/logo-menu.js'

const configContent = fs.readFileSync('./config.js', 'utf-8')
if (!configContent.includes('Luna-Botv6')) throw new Error('Handler bloqueado')
try { verificarMenuIuman() } catch { throw new Error('Archivo de configuracion faltante o invalido') }

const SERVER_URL = obtenerMenuIuman()
const API_KEY = cargarOGenerarAPIKey()
const DL_HEADERS = cabecerasDescarga(API_KEY)
const TIMEOUT = 60000
const CACHE_TTL = 5 * 60 * 1000

const ocultar = (m) => String(m || '').replace(/https?:\/\/\S+/g, '[enlace oculto]').replace(/key=\w+/gi, 'key=[oculta]')

const ft = async (url, headers = {}) => {
	const c = new AbortController()
	const t = setTimeout(() => c.abort(), TIMEOUT)
	try { const r = await fetch(url, { signal: c.signal, headers }); clearTimeout(t); return r }
	catch (e) { clearTimeout(t); throw e }
}

let _catalogoCache = null
let _catalogoExpira = 0
const obtenerCatalogo = async () => {
	if (_catalogoCache && Date.now() < _catalogoExpira) return _catalogoCache
	const res = await ft(SERVER_URL + '/api/maker/logo?list=1', DL_HEADERS)
	const data = await res.json()
	if (!data.status || !Array.isArray(data.efectos)) throw new Error('No se pudo cargar la lista de efectos')
	_catalogoCache = {
		efectos: data.efectos,
		animados: Array.isArray(data.animados) ? data.animados : [],
		dosTextos: Array.isArray(data.dosTextos) ? data.dosTextos : []
	}
	_catalogoExpira = Date.now() + CACHE_TTL
	return _catalogoCache
}

const resolverEfecto = (entrada, lista) => {
	const q = String(entrada || '').trim()
	if (!q) return null
	if (/^\d+$/.test(q)) {
		const idx = Number(q) - 1
		return idx >= 0 && idx < lista.length ? { indice: idx + 1, nombre: lista[idx] } : null
	}
	const lower = q.toLowerCase()
	const idx = lista.findIndex(v => v.toLowerCase() === lower)
	if (idx !== -1) return { indice: idx + 1, nombre: lista[idx] }
	const idxParcial = lista.findIndex(v => v.toLowerCase().includes(lower))
	if (idxParcial !== -1) return { indice: idxParcial + 1, nombre: lista[idxParcial] }
	return null
}

const leerTextos = (m) => {
	const idioma = global.db.data.users[m.sender]?.language || global.defaultLenguaje
	try { return JSON.parse(fs.readFileSync(`./src/lunaidiomas/${idioma}.json`))?.plugins?.maker_logos || {} }
	catch { return {} }
}

const enviarMenu = async (m, conn, catalogo, usedPrefix, command, textos, pagina) => {
	const menu = construirMenu({
		efectos: catalogo.efectos,
		animados: catalogo.animados,
		dosTextos: catalogo.dosTextos,
		prefijo: usedPrefix,
		comando: command,
		pagina,
		textos
	})
	let cabecera = null
	try {
		cabecera = await crearCabecera({
			total: catalogo.efectos.length,
			animados: catalogo.animados.length,
			pagina: menu.pagina,
			paginas: menu.paginas,
			inicio: menu.inicio,
			fin: menu.fin,
			textos
		})
	} catch { cabecera = null }
	if (cabecera) {
		try {
			return await conn.sendMessage(m.chat, { image: cabecera, caption: menu.caption, footer: menu.footer, nativeFlow: menu.botones }, { quoted: m })
		} catch {}
	}
	try {
		return await conn.sendMessage(m.chat, { text: menu.caption, footer: menu.footer, nativeFlow: menu.botones }, { quoted: m })
	} catch {}
	return m.reply(menu.caption)
}

const handler = async (m, { conn, args, text: txt, usedPrefix, command }) => {
	const textos = leerTextos(m)
	const t2 = textos.texto2 || ['El efecto', 'no existe. Usa el comando sin texto para ver la lista.']
	const t3 = textos.texto3 || 'No se pudo generar el logo. Intenta de nuevo.'
	const t5 = textos.texto5 || 'Logo generado'
	const t6 = textos.menu_pedir_texto || 'Escribe el texto para el efecto'
	const tEmoji = textos.solo_emojis || '❌ Este comando dibuja texto, no emojis. Escribí el logo con letras (ej: .logo 11 Luna).'
	const effect = args[0]
	const catalogo = await obtenerCatalogo().catch(() => null)
	const lista = catalogo?.efectos || []
	if (!effect) {
		if (!lista.length) return m.reply(textos.menu_sin_catalogo || '❌ No se pudo cargar la lista de efectos.')
		return enviarMenu(m, conn, catalogo, usedPrefix, command, textos, 1)
	}
	const paginaPedida = parsearPagina(effect)
	if (paginaPedida) {
		if (!lista.length) return m.reply(textos.menu_sin_catalogo || '❌ No se pudo cargar la lista de efectos.')
		return enviarMenu(m, conn, catalogo, usedPrefix, command, textos, paginaPedida)
	}
	const elegido = resolverEfecto(effect, lista)
	if (!elegido) return m.reply(`❌ ${t2[0]} *${effect}* ${t2[1]}`)
	const rawTrim = String(txt || '').trim()
	const texto = rawTrim.slice(effect.length).trim()
	if (!texto) {
		const cuerpo = `✏️ *${t6}* *${elegido.indice}. ${elegido.nombre}*\n\n▸ ${usedPrefix}${command} ${elegido.indice} Luna`
		try {
			return await conn.sendMessage(m.chat, {
				text: cuerpo,
				footer: textos.menu_footer_ejemplo || 'Podés usar | para dos textos',
				nativeFlow: botonVolverAlMenu({ prefijo: usedPrefix, pagina: paginasDeEfecto(elegido.indice, lista.length), textos })
			}, { quoted: m })
		} catch {
			return m.reply(cuerpo)
		}
	}
	const texts = texto.includes('|') ? texto.split('|').map(v => v.trim()).filter(Boolean) : [texto]
	const esAnimado = (catalogo?.animados || []).some(v => String(v).toLowerCase() === elegido.nombre.toLowerCase())
	const esDosLineas = (catalogo?.dosTextos || []).some(v => String(v).toLowerCase() === elegido.nombre.toLowerCase())
	try {
		const res = await ft(
			SERVER_URL + '/api/maker/logo?effect=' + encodeURIComponent(elegido.nombre) + '&text=' + encodeURIComponent(texts.join('|')),
			DL_HEADERS
		)
		const data = await res.json()
		if (res.status === 429 || data.codigo === 'LIMITE_CATEGORIA') {
			try { await conn.sendMessage(m.chat, { react: { text: '⏳', key: m.key } }) } catch {}
			return
		}
		if (!data.status) throw new Error(data.code === 'efecto-no-valido' ? `${t2[0]} *${effect}* ${t2[1]}` : (data.code === 'solo-emojis' ? tEmoji : (data.error || t3)))
		const buffer = Buffer.from(data.imagen, 'base64')
		if (!buffer.length) throw new Error(t3)
		const aviso = !esAnimado && !esDosLineas && texts.length === 1 && texto.length > 24
			? `\n\n_${textos.aviso_una_linea || 'ℹ️ Este efecto usa una línea fija: el texto largo sale chico o se recorta. Probá un animado (1–10) o uno con ⏎.'}_`
			: ''
		const avisoEmoji = data.emojisQuitados
			? `\n\n_${textos.aviso_emojis || 'ℹ️ Los emojis no se dibujan en el logo: los saqué para que el texto salga completo.'}_`
			: ''
		const caption = `✨ *${t5}:* ${elegido.nombre} (#${elegido.indice})${aviso}${avisoEmoji}`
		if (data.tipo === 'video' || data.mime === 'video/mp4') {
			await conn.sendMessage(m.chat, { video: buffer, gifPlayback: true, caption }, { quoted: m })
		} else {
			await conn.sendMessage(m.chat, { image: buffer, caption }, { quoted: m })
		}
	} catch (e) {
		return m.reply(typeof e === 'string' ? e : `❌ ${ocultar(e.message || t3)}`)
	}
}

handler.help = ['logo <número> <texto>', 'logos', 'logos p2']
handler.tags = ['nulis']
handler.command = /^(logo|logos|logos2)$/i
export default handler
