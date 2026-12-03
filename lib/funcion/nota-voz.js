const LINEA = '┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄'

export function textoNotaDeVoz({ nombre, texto, textos = {}, limite = 1800 } = {}) {
  const limpio = String(texto || '')
    .split('\n')
    .map((linea) => linea.replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean)
    .join('\n')
    .slice(0, limite)
  if (!limpio) return ''

  const t = textos || {}
  const titulo = t.titulo || '🎤 *NOTA DE VOZ*'
  const plantilla = t.autor || '👤 *{nombre}*'
  const quien = String(nombre || '').trim() || t.desconocido || 'desconocido'
  const autor = plantilla.replace('{nombre}', quien)
  const cita = limpio.split('\n').map((linea) => `> ${linea}`).join('\n')

  return `${titulo}\n${LINEA}\n${autor}\n${LINEA}\n${cita}`
}

export function notaDeVozActivada(config) {
  return config?.tts === true || config?.tts === 'true'
}

export function esNotaVozDeAudio(audio) {
  if (!audio || audio.ptt === false) return false
  if (audio.ptt === true) return true
  const opus = /ogg|opus/i.test(String(audio.mimetype || ''))
  return opus && Number(audio.seconds) > 0
}
