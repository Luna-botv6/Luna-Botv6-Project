import fs from 'fs'
import { getGroupDataForPlugin } from '../lib/funcion/pluginHelper.js'
import { componerDescripcion } from '../lib/funcion/descripcion-grupo.js'

const handler = async (m, { conn, args }) => {

  const idioma = global.db.data.users[m.sender]?.language || global.defaultLenguaje
  const _translate = JSON.parse(fs.readFileSync(`./src/lunaidiomas/${idioma}.json`))
  const t = _translate.plugins.gc_adddesc

  const { isAdmin, isBotAdmin, groupMetadata } = await getGroupDataForPlugin(conn, m.chat, m.sender)

  if (!isAdmin) return m.reply(t.admin)
  if (!isBotAdmin) return m.reply(t.botadmin)

  const texto = args.join(' ').trim()
  if (!texto) return m.reply(t.falta)

  let actual = String(groupMetadata?.desc || '')
  try {
    const fresco = await conn.groupMetadata(m.chat)
    if (fresco && typeof fresco.desc === 'string') actual = fresco.desc
  } catch {}

  const resultado = componerDescripcion(actual, texto)

  if (!resultado.ok) {
    if (resultado.motivo === 'limite') {
      return m.reply(t.limite.replace('{usados}', resultado.usados).replace('{libres}', resultado.libres))
    }
    return m.reply(t.falta)
  }

  try {
    await conn.groupUpdateDescription(m.chat, resultado.texto)
    return m.reply(t.listo.replace('{texto}', texto))
  } catch {
    return m.reply(t.error)
  }

}

handler.help = ['adddesc <texto>']
handler.tags = ['group']
handler.command = /^(adddesc|agregardesc|sumardesc)$/i
handler.group = true

export default handler
