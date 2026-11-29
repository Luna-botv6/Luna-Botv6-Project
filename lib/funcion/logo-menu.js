export const POR_PAGINA = 10

export const totalPaginas = (total) => Math.max(1, Math.ceil(Number(total || 0) / POR_PAGINA))

export const parsearPagina = (entrada) => {
	const q = String(entrada || '').trim().toLowerCase()
	const m = q.match(/^(?:p|pag|pagina|pág|página)\.?\s*=?\s*(\d{1,3})$/)
	if (!m) return null
	const n = Number(m[1])
	return Number.isFinite(n) && n >= 1 ? n : null
}

const recortar = (txt, max) => {
	const s = String(txt || '')
	return s.length > max ? s.slice(0, Math.max(1, max - 1)).trimEnd() + '…' : s
}

const rellenar = (n, ancho = 3) => String(n).padStart(ancho, ' ')

const aplicar = (plantilla, vars = {}) =>
	String(plantilla || '').replace(/\{(\w+)\}/g, (_, k) => (vars[k] === undefined ? '' : String(vars[k])))

const T = (textos, clave, defecto) => textos?.[clave] || defecto

export function paginasDeEfecto(indice, total) {
	return Math.min(totalPaginas(total), Math.max(1, Math.ceil(Number(indice || 1) / POR_PAGINA)))
}

export function construirMenu({ efectos, animados, dosTextos, prefijo, comando, pagina = 1, textos = {} }) {
	const lista = Array.isArray(efectos) ? efectos : []
	const total = lista.length
	const paginas = totalPaginas(total)
	const pag = Math.min(Math.max(1, Number(pagina) || 1), paginas)
	const inicio = (pag - 1) * POR_PAGINA
	const fin = Math.min(inicio + POR_PAGINA, total)
	const setAnimados = new Set(Array.isArray(animados) ? animados : [])
	const setDos = new Set((Array.isArray(dosTextos) ? dosTextos : []).map(v => String(v).toLowerCase()))
	const tramo = lista.slice(inicio, fin)
	const esAnimada = pag === 1 && tramo.some(n => setAnimados.has(n))
	const cmd = `${prefijo || ''}${comando || 'logo'}`
	const tieneDos = tramo.some(n => setDos.has(String(n).toLowerCase()))
	const primerDos = tramo.findIndex(n => setDos.has(String(n).toLowerCase()))

	const filas = tramo.map((nombre, i) => {
		const numero = inicio + i + 1
		const animado = setAnimados.has(nombre)
		const dos = setDos.has(String(nombre).toLowerCase())
		return {
			header: '',
			title: `${numero}. ${recortar(nombre, dos ? 21 : 24)}${dos ? ' ⏎' : ''}`,
			description: animado ? T(textos, 'menu_fila_animado', '✨ Animado · con movimiento') : T(textos, 'menu_fila_clasico', '🖼️ Clásico · imagen fija'),
			id: `${cmd} ${numero}`
		}
	})

	const filasNavegar = []
	if (pag > 2) filasNavegar.push({ header: '', title: T(textos, 'menu_ver_animados', '✨ Ver animados'), description: T(textos, 'menu_ver_animados_desc', 'Efectos 1 a 10'), id: `${prefijo || ''}logos p1` })
	if (pag > 3) filasNavegar.push({ header: '', title: T(textos, 'menu_ver_clasicos', '🖼️ Ver clásicos'), description: T(textos, 'menu_ver_clasicos_desc', 'Efectos 11 a 199'), id: `${prefijo || ''}logos p2` })

	const secciones = [{ title: recortar(`${T(textos, 'menu_rango', 'Efectos')} ${inicio + 1}-${fin}`, 24), rows: filas }]
	if (filasNavegar.length) secciones.push({ title: recortar(T(textos, 'menu_ir_a', 'Ir a'), 24), rows: filasNavegar })

	const lineas = [
		`🎨 *${T(textos, 'menu_titulo', 'CREADOR DE LOGOS')}*`,
		`_${aplicar(T(textos, 'menu_subtitulo', '{total} efectos · {animados} animados'), { total, animados: setAnimados.size })}_`,
		'',
		`📄 *${aplicar(T(textos, 'menu_pagina', 'Página {pagina} de {paginas}'), { pagina: pag, paginas })}*`,
		`${esAnimada ? '✨' : '🖼️'} *${esAnimada ? T(textos, 'menu_animados', 'ANIMADOS (con movimiento)') : T(textos, 'menu_clasicos', 'CLÁSICOS (imagen fija)')}*`,
		''
	]
	tramo.forEach((nombre, i) => {
		const numero = inicio + i + 1
		const marca = setAnimados.has(nombre) ? '✨ ' : ''
		const dos = setDos.has(String(nombre).toLowerCase()) ? ' ⏎' : ''
		lineas.push(`${marca}${rellenar(numero)}. ${recortar(nombre, 34)}${dos}`)
	})
	lineas.push('')
	if (tieneDos) lineas.push(`_⏎ ${aplicar(T(textos, 'menu_dos_textos', 'acepta 2 textos: {cmd} Luna | Sol'), { cmd: `${cmd} ${inicio + primerDos + 1}` })}_`)
	if (pag === 1) {
		lineas.push(
			`*${T(textos, 'menu_como', 'Cómo usarlo')}*`,
			`▸ ${cmd} 1 Luna`,
			`▸ ${cmd} 15 ${T(textos, 'menu_doble_ejemplo', 'Hola | Mundo')}`,
			''
		)
	} else {
		lineas.push(`▸ ${cmd} ${inicio + 1} ${T(textos, 'menu_texto_ejemplo', 'Luna')}`, '')
	}
	lineas.push(`_${T(textos, 'menu_pista', 'Tocá un botón o escribí el número del efecto.')}_`)

	const botones = []
	if (pag > 1) botones.push({ text: `◀️ ${T(textos, 'menu_boton_atras', 'Atrás')}`, id: `${prefijo || ''}logos p${pag - 1}`, icon: 'default' })
	botones.push({ text: `🎨 ${T(textos, 'menu_boton_elegir', 'Elegir efecto')}`, sections: secciones, icon: 'default' })
	if (pag < paginas) botones.push({ text: `${T(textos, 'menu_boton_siguiente', 'Siguiente')} ▶️`, id: `${prefijo || ''}logos p${pag + 1}`, icon: 'default' })

	return {
		pagina: pag,
		paginas,
		inicio: inicio + 1,
		fin,
		caption: lineas.join('\n'),
		footer: recortar(aplicar(T(textos, 'menu_footer', 'Tocá «Elegir efecto» o escribí {cmd} 5 Luna'), { total, pagina: pag, paginas, cmd }), 58),
		botones
	}
}

export function botonVolverAlMenu({ prefijo, pagina, textos = {} }) {
	const texto = T(textos, 'menu_boton_volver', '🎨 Ver más efectos')
	return [{ text: texto, id: `${prefijo || ''}logos p${Number(pagina) || 1}`, icon: 'default' }]
}

const _cabeceras = new Map()
let _sharp = null

const cargarSharp = async () => {
	if (_sharp !== null) return _sharp || null
	try { _sharp = (await import('sharp')).default } catch { _sharp = false }
	return _sharp || null
}

const escapar = (txt) => String(txt || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

export async function crearCabecera({ total, animados = 0, pagina = 1, paginas = 1, inicio = 1, fin = 10, marca = 'LUNA', textos = {} }) {
	const clave = [total, animados, pagina, paginas, inicio, fin, marca].join('|')
	if (_cabeceras.has(clave)) return _cabeceras.get(clave)
	const sharp = await cargarSharp()
	if (!sharp) return null
	const titulo = escapar(T(textos, 'menu_titulo', 'CREADOR DE LOGOS'))
	const sub = escapar(aplicar(T(textos, 'menu_subtitulo', '{total} efectos · {animados} animados'), { total, animados }))
	const pie = escapar(`${aplicar(T(textos, 'menu_pagina', 'Página {pagina} de {paginas}'), { pagina, paginas })}  ·  ${inicio}-${fin}`)
	const svg = `<svg width="640" height="280" xmlns="http://www.w3.org/2000/svg">
<defs>
<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
<stop offset="0" stop-color="#150a2b"/>
<stop offset="0.55" stop-color="#0e0720"/>
<stop offset="1" stop-color="#040209"/>
</linearGradient>
<radialGradient id="glow" cx="0.5" cy="0.5" r="0.5">
<stop offset="0" stop-color="#7a1bff" stop-opacity="0.50"/>
<stop offset="1" stop-color="#7a1bff" stop-opacity="0"/>
</radialGradient>
<linearGradient id="line" x1="0" y1="0" x2="1" y2="0">
<stop offset="0" stop-color="#ff2ef5"/>
<stop offset="0.5" stop-color="#8b5cf6"/>
<stop offset="1" stop-color="#00f5ff"/>
</linearGradient>
</defs>
<rect width="640" height="280" fill="url(#bg)"/>
<ellipse cx="110" cy="10" rx="330" ry="200" fill="url(#glow)"/>
<ellipse cx="565" cy="275" rx="250" ry="165" fill="url(#glow)" opacity="0.45"/>
<text x="40" y="104" font-family="Segoe UI, DejaVu Sans, Helvetica, sans-serif" font-size="38" font-weight="bold" fill="#ffffff" letter-spacing="1">${titulo}</text>
<text x="42" y="150" font-family="Segoe UI, DejaVu Sans, Helvetica, sans-serif" font-size="22" fill="#bda9ff">${sub}</text>
<text x="42" y="196" font-family="Segoe UI, DejaVu Sans, Helvetica, sans-serif" font-size="18" fill="#776d99">${pie}</text>
<text x="598" y="104" text-anchor="end" font-family="Segoe UI, DejaVu Sans, Helvetica, sans-serif" font-size="20" fill="#00f5ff" font-weight="bold">${escapar(marca)}</text>
<rect x="0" y="272" width="640" height="8" fill="url(#line)"/>
</svg>`
	const buf = await sharp(Buffer.from(svg)).jpeg({ quality: 86 }).toBuffer()
	if (_cabeceras.size > 60) _cabeceras.clear()
	_cabeceras.set(clave, buf)
	return buf
}
