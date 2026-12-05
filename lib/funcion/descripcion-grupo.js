export const LIMITE_DESCRIPCION = 2048

const largo = (texto) => [...String(texto || '')].length

export function componerDescripcion(actual, nuevo, limite = LIMITE_DESCRIPCION) {
  const base = String(actual || '').trim()
  const extra = String(nuevo || '').trim()
  if (!extra) return { ok: false, motivo: 'vacio' }
  const texto = base ? base + '\n\n' + extra : extra
  if (largo(texto) > limite) {
    const libres = Math.max(0, limite - largo(base) - (base ? 2 : 0))
    return { ok: false, motivo: 'limite', libres, usados: largo(base), limite }
  }
  return { ok: true, texto }
}
