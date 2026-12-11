import { cargarOGenerarAPIKey } from '../src/libraries/api/apiKeyManager.js';
import { obtenerMenuChat, verificarMenuChat } from '../src/assets/images/menu/languages/es/menu-img.js';

const LIMITE = 500;
const PROHIBIDO = /\b(insult\w*|putead\w*|pute\w*|puta|puto|forr[oa]\w*|bolud\w*|pelotud\w*|idiota|est[úu]pid\w*|retrasad\w*|mog[óo]lic\w*|maric[óo]n\w*|viola\w*|matar|maten|amenaz\w*|humill\w*|discrimin\w*|racista|sexista|nazi|drog\w*|esclav\w*)\b/i;

const AYUDA = `🎓 *MANUAL DE PERSONALIDAD*

Podés enseñarme cómo hablar y tratar a la gente. Yo guardo ese estilo y lo aplico en todas mis respuestas.

*Cómo se usa*
1. Escribí el comando y el estilo en la misma línea.
2. Contame el acento, el trato y el humor que querés.
3. Listo: se aplica al instante y queda guardado.

*Ejemplos*
• .manual Hablá con acento mexicano y tratá a todos de "compa".
• .manual Sé dulce, paciente y respondé con calma.
• .manual Usá humor cordobés y decí "¿viste?" de vez en cuando.

*Órdenes*
• .manual ver → te muestro cómo estoy hablando ahora.
• .manual sync → la mando de nuevo a la IA (si el bot quedó con una versión vieja).
• .manual reset → borro el estilo y vuelvo a mi forma normal.

*Mis límites*
• No puedo ser malo, odioso, maleducado ni decir cosas feas.
• Si el pedido tiene insultos, discriminación o amenazas, lo rechazo.
• No cambio mi nombre, mi género ni mis reglas de seguridad.`;

function ajustesDe(conn) {
  if (!global.db.data.settings) global.db.data.settings = {};
  const clave = conn.user?.jid;
  if (!clave) return null;
  if (!global.db.data.settings[clave]) global.db.data.settings[clave] = {};
  return global.db.data.settings[clave];
}

function validar(texto) {
  const limpio = String(texto || '').replace(/\s+/g, ' ').trim();
  if (!limpio) return { ok: false, motivo: 'Escribime el estilo después del comando.' };
  if ([...limpio].length > LIMITE) return { ok: false, motivo: `Es muy largo: máximo ${LIMITE} caracteres.` };
  const paraChequeo = limpio.replace(/\b(sin|no|nunca|jam[aá]s|ni|nada de|evitando|evitar|prohibido)\s+(insult\w*|amenaz\w*|discrimin\w*|humill\w*|violencia|violento|matar|drog\w*|racismo|racista|sexismo|sexista|nazi)\b/gi, ' ');
  if (PROHIBIDO.test(paraChequeo)) return { ok: false, motivo: 'No puedo aplicar un estilo con insultos, discriminación, amenazas ni contenido ofensivo.' };
  return { ok: true, texto: limpio };
}

async function sincronizar(conn, texto) {
  try {
    verificarMenuChat();
    const botId = String(conn.user?.jid || '').split('@')[0].split(':')[0].replace(/\D/g, '');
    if (!botId) return false;
    const control = new AbortController();
    const timer = setTimeout(() => control.abort(), 8000);
    try {
      const res = await fetch(obtenerMenuChat().replace(/\/$/, '') + '/personalidad', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-API-Key': cargarOGenerarAPIKey() },
        body: JSON.stringify({ botId, texto: texto || '' }),
        signal: control.signal
      });
      return res.ok;
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return false;
  }
}

const handler = async (m, { conn, args, text, usedPrefix, isOwner, isROwner }) => {
  if (!isOwner && !isROwner) return m.reply('❌ Solo el owner puede tocar mi personalidad.');

  const ajustes = ajustesDe(conn);
  if (!ajustes) return m.reply('❌ No pude acceder a la configuración del bot.');

  const actual = typeof ajustes.personalidad === 'string' ? ajustes.personalidad : '';
  const sub = (args[0] || '').toLowerCase();
  const resto = text.slice((args[0] || '').length).trim();

  if (!sub || sub === 'ayuda' || sub === 'help' || sub === 'manual') {
    const pie = actual
      ? `\n\n*Cómo estoy hablando ahora:*\n_"${actual}"_`
      : '\n\n*Ahora mismo uso mi forma normal.*';
    return m.reply(AYUDA + pie);
  }

  if (sub === 'ver' || sub === 'estado') {
    return m.reply(actual
      ? `🎭 *MI PERSONALIDAD ACTUAL*\n\n_"${actual}"_\n\nPara borrarla: *${usedPrefix}manual reset*`
      : `🎭 *MI PERSONALIDAD ACTUAL*\n\nTodavía uso mi forma normal. Para enseñarme un estilo: *${usedPrefix}manual <texto>*`);
  }

  if (sub === 'sync' || sub === 'sincronizar') {
    const ok = await sincronizar(conn, actual);
    return m.reply(ok
      ? '✅ Personalidad sincronizada con la IA. Ahora se aplica aunque el bot tenga una versión vieja del complemento.'
      : '⚠️ No pude sincronizarla con la IA. Revisá la conexión y probá de nuevo.');
  }

  if (sub === 'reset' || sub === 'borrar' || sub === 'limpiar') {
    delete ajustes.personalidad;
    void sincronizar(conn, '');
    return m.reply('✅ Listo, borré el estilo. Vuelvo a mi forma de hablar de siempre.');
  }

  const pedido = sub === 'set' || sub === 'poner' || sub === 'configurar' ? resto : text.trim();
  const chequeo = validar(pedido);
  if (!chequeo.ok) return m.reply(`⚠️ ${chequeo.motivo}`);

  ajustes.personalidad = chequeo.texto;
  void sincronizar(conn, chequeo.texto);
  return m.reply(`✅ *PERSONALIDAD GUARDADA*\n\n_"${chequeo.texto}"_\n\nLa guardé en el bot y la sincronicé con la IA. Si querés cambiarla, usá *${usedPrefix}manual <texto>*; para volver atrás, *${usedPrefix}manual reset*.`);
};

handler.help = ['manual'];
handler.tags = ['owner'];
handler.command = /^(manual|personalidadbot)$/i;
handler.owner = true;

export default handler;
