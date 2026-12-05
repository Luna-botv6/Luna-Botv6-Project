export const LIMITE_DESCRIPCION = 500

export function componerDescripcion(actual, nuevo, limite = LIMITE_DESCRIPCION) {
  const base = String(actual || '').trim()
  const extra = String(nuevo || '').trim()
  if (!extra) return { ok: false, motivo: 'vacio' }
  const texto = base ? base + '\n\n' + extra : extra
  if (texto.length > limite) {
    const libres = Math.max(0, limite - base.length - (base ? 2 : 0))
    return { ok: false, motivo: 'limite', libres, usados: base.length, limite }
  }
  return { ok: true, texto }
}
