import fetch from 'node-fetch'
import { interactiveUtils } from '../../src/libraries/base/interactive.js'
import { obtenerMenuIuman } from '../../src/assets/images/menu/languages/es/menu-img.js'
import { cargarOGenerarAPIKey } from '../../src/libraries/api/apiKeyManager.js'
import { cabecerasDescarga } from '../../src/libraries/api/clientIdentity.js'

const CACHE = new Map()
const TTL = 5 * 60 * 1000
const MAX_CACHE = 100
const IMAGEN = 'https://i.imgur.com/5TWWBHJ.jpeg'

const TEXTOS = {
  es: {
    titulo: '🔎 Resultados en {red} para "{q}"',
    sinResultados: '😕 No encontré nada en {red} para *{q}*. Probá con otras palabras o mandame el link directo.',
    pie: 'Elegí un formato',
    elegir: 'Elegí uno de los botones para verlo.',
    sinBusquedaFb: '📘 Facebook no deja buscar videos por palabra. Mandame el link del video o del reel y te lo bajo.\n\n_Ejemplo:_ {prefix}fb https://www.facebook.com/reel/...'
  },
  en: {
    titulo: '🔎 Results on {red} for "{q}"',
    sinResultados: '😕 I could not find anything on {red} for *{q}*. Try other words or send me the link.',
    pie: 'Choose a format',
    elegir: 'Pick one of the buttons below to see it.',
    sinBusquedaFb: '📘 Facebook does not allow searching videos by keyword. Send me the video or reel link and I will download it.\n\n_Example:_ {prefix}fb https://www.facebook.com/reel/...'
  },
  pt: {
    titulo: '🔎 Resultados no {red} para "{q}"',
    sinResultados: '😕 Não encontrei nada no {red} para *{q}*. Tente outras palavras ou me mande o link.',
    pie: 'Escolha um formato',
    elegir: 'Escolha um dos botões para ver.',
    sinBusquedaFb: '📘 O Facebook não permite buscar vídeos por palavra. Me mande o link do vídeo ou do reel e eu baixo.\n\n_Exemplo:_ {prefix}fb https://www.facebook.com/reel/...'
  },
  fr: {
    titulo: '🔎 Résultats sur {red} pour "{q}"',
    sinResultados: "😕 Je n'ai rien trouvé sur {red} pour *{q}*. Essaie d'autres mots ou envoie-moi le lien.",
    pie: 'Choisis un format',
    elegir: 'Choisis un des boutons pour le voir.',
    sinBusquedaFb: "📘 Facebook ne permet pas de chercher des vidéos par mot-clé. Envoie-moi le lien de la vidéo ou du reel et je le télécharge.\n\n_Exemple:_ {prefix}fb https://www.facebook.com/reel/..."
  },
  ru: {
    titulo: '🔎 Результаты в {red} по запросу "{q}"',
    sinResultados: '😕 Я ничего не нашёл в {red} по запросу *{q}*. Попробуй другие слова или пришли ссылку.',
    pie: 'Выбери формат',
    elegir: 'Выбери одну из кнопок ниже.',
    sinBusquedaFb: '📘 Facebook не разрешает искать видео по слову. Пришли ссылку на видео или reel, и я скачаю.\n\n_Пример:_ {prefix}fb https://www.facebook.com/reel/...'
  },
  ar: {
    titulo: '🔎 نتائج في {red} عن "{q}"',
    sinResultados: '😕 لم أجد شيئًا في {red} عن *{q}*. جرّب كلمات أخرى أو أرسل لي الرابط.',
    pie: 'اختر الصيغة',
    elegir: 'اختر أحد الأزرار لتراه.',
    sinBusquedaFb: '📘 فيسبوك لا يسمح بالبحث عن الفيديوهات بالكلمة. أرسل لي رابط الفيديو أو الريل وأنا أنزّله.\n\n_مثال:_ {prefix}fb https://www.facebook.com/reel/...'
  }
}

const NOMBRE_RED = { tiktok: 'TikTok', instagram: 'Instagram', facebook: 'Facebook' }

export function textosBusqueda(idioma) {
  return TEXTOS[String(idioma || 'es').slice(0, 2)] || TEXTOS.es
}

export function avisoFacebook(idioma, usedPrefix) {
  return textosBusqueda(idioma).sinBusquedaFb.replace('{prefix}', usedPrefix)
}

export async function buscarSocial(red, consulta) {
  const q = String(consulta || '').replace(/\s+/g, ' ').trim().slice(0, 100)
  if (q.length < 2) return []
  const clave = red + '|' + q.toLowerCase()
  const guardado = CACHE.get(clave)
  if (guardado && Date.now() - guardado.ts < TTL) return guardado.resultados

  const url = obtenerMenuIuman() + '/api/social/search?red=' + encodeURIComponent(red) + '&q=' + encodeURIComponent(q)
  const control = new AbortController()
  const timer = setTimeout(() => control.abort(), 20000)
  try {
    const pedido = () => fetch(url, { headers: cabecerasDescarga(cargarOGenerarAPIKey()), signal: control.signal })
    let res = await pedido()
    if (res.status === 429) {
      await new Promise(r => setTimeout(r, 1200))
      res = await pedido()
    }
    const data = await res.json()
    const resultados = Array.isArray(data?.resultados) ? data.resultados.slice(0, 5) : []
    if (resultados.length) {
      CACHE.set(clave, { ts: Date.now(), resultados })
      if (CACHE.size > MAX_CACHE) CACHE.delete(CACHE.keys().next().value)
    }
    return resultados
  } catch {
    return []
  } finally {
    clearTimeout(timer)
  }
}

export async function menuBusqueda(conn, m, opciones) {
  const { red, consulta, usedPrefix, idioma, botones } = opciones
  const comando = opciones.comando || red
  const txt = textosBusqueda(idioma)
  const nombre = NOMBRE_RED[red] || red
  const encabezado = txt.titulo.replace('{red}', nombre).replace('{q}', consulta)
  const resultados = await buscarSocial(red, consulta)

  if (!resultados.length) {
    await conn.reply(m.chat, txt.sinResultados.replace('{red}', nombre).replace('{q}', consulta), m)
    return false
  }

  const limpio = (r, i) => String(r.titulo || '').replace(/[@\n\r\t]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || nombre + ' ' + (i + 1)

  try {
    if (resultados.length === 1) {
      const acciones = botones.map(([etiqueta, cmd]) => [etiqueta, `${usedPrefix}${cmd} ${resultados[0].url}`])
      await interactiveUtils.sendNCarousel(conn, m.chat, encabezado + '\n\n' + limpio(resultados[0], 0), global.BotName || 'LUNA', resultados[0].cover || IMAGEN, acciones, null, null, null, m, {})
    } else {
      const elegidos = resultados.slice(0, 3)
      let albumEnviado = false
      try {
        const medios = elegidos.map((r, i) => ({
          buffer: r.cover || IMAGEN,
          caption: `${i + 1}. ${limpio(r, i).slice(0, 80)}`,
          type: 'image'
        }))
        await interactiveUtils.sendAlbum(conn, m.chat, medios, m, {})
        albumEnviado = true
      } catch {}

      const listado = elegidos.map((r, i) => `${i + 1}. ${limpio(r, i)}`).join('\n')
      const cuerpo = albumEnviado
        ? encabezado + '\n\n' + txt.elegir
        : encabezado + '\n\n' + listado + '\n\n' + txt.elegir
      const acciones = elegidos.map((r, i) => [`${i + 1}. ${limpio(r, i).slice(0, 18)}`, `${usedPrefix}${comando} ${r.url}`])
      await interactiveUtils.sendNCarousel(conn, m.chat, cuerpo, global.BotName || 'LUNA', IMAGEN, acciones, null, null, null, m, {})
    }
  } catch {
    const listado = resultados.map((r, i) => `${i + 1}. ${r.url}`).join('\n')
    await conn.reply(m.chat, encabezado + '\n\n' + listado, m)
  }
  return true
}
