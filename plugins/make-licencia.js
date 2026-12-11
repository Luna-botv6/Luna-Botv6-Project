import fetch from 'node-fetch';
import { Jimp, loadFont, HorizontalAlign } from 'jimp';
import { fileURLToPath } from 'node:url';

const FONTS = fileURLToPath(new URL('../node_modules/@jimp/plugin-print/fonts/open-sans', import.meta.url));

const IMAGENES_BASE = [
  'https://raw.githubusercontent.com/Luna-botv6/base-archivos/main/licencia.jpg',
  'https://cdn.jsdelivr.net/gh/Luna-botv6/base-archivos@main/licencia.jpg'
];

async function bajarImagenBase() {
  let ultimoError = null;
  for (const url of IMAGENES_BASE) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`la imagen base respondió ${res.status}`);
      return Buffer.from(await res.arrayBuffer());
    } catch (e) {
      ultimoError = e;
    }
  }
  throw ultimoError || new Error('no pude bajar la imagen base');
}

const handler = async (m, { conn, text }) => {
  const _tr = await global.loadTranslation(global.getIdioma?.(m) || 'es');
  const t = _tr?.plugins?.make_licencia || {};
  const quien = m.quoted?.sender || m.mentionedJid?.[0] || (m.fromMe ? conn.user.jid : m.sender);
  const userText = text?.trim() || (t.textoDefecto || 'Licencia para dejarte en visto');
  const nombre = m.pushName || (t.usuario || 'Usuario');
  const fecha = new Date().toLocaleDateString('es-ES');
  const vencimiento = t.nunca || 'nunca';

  await m.reply(t.generando || '⏳ Generando licencia...');

  let base = null;
  let avatar = null;

  try {
    const avatarUrl = await conn.profilePictureUrl(quien, 'image')
      .catch(() => 'https://telegra.ph/file/24fa902ead26340f3df2c.png');

    const [avatarRes, baseBuffer] = await Promise.all([
      fetch(avatarUrl),
      bajarImagenBase()
    ]);

    const avatarBuffer = Buffer.from(await avatarRes.arrayBuffer());

    ;[base, avatar] = await Promise.all([
      Jimp.read(baseBuffer),
      Jimp.read(avatarBuffer)
    ]);
    avatar.resize({ w: 170, h: 165 });
    base.composite(avatar, 385, 180);
    avatar = null;

    const [fontWhite, fontBlack, fontSmall] = await Promise.all([
      loadFont(`${FONTS}/open-sans-32-white/open-sans-32-white.fnt`),
      loadFont(`${FONTS}/open-sans-32-black/open-sans-32-black.fnt`),
      loadFont(`${FONTS}/open-sans-16-black/open-sans-16-black.fnt`)
    ]);

    base.print({ font: fontSmall, x: 260, y: 175, text: t.labelNombre || 'nombre:' });
    base.print({ font: fontSmall, x: 260, y: 195, text: nombre });
    base.print({ font: fontSmall, x: 260, y: 225, text: t.labelFecha || 'fecha:' });
    base.print({ font: fontSmall, x: 260, y: 255, text: fecha });
    base.print({ font: fontSmall, x: 260, y: 285, text: t.labelVencimiento || 'vencimiento:' });
    base.print({ font: fontSmall, x: 260, y: 315, text: vencimiento });

    const imgW = base.bitmap.width;
    const y = base.bitmap.height - 110;
    const maxW = imgW - 20;
    const texto = { text: userText, alignmentX: HorizontalAlign.CENTER };

    for (const [dx, dy] of [[-3, 0], [3, 0], [0, -3], [0, 3], [-2, -2], [2, -2], [-2, 2], [2, 2]]) {
      base.print({ font: fontBlack, x: 10 + dx, y: y + dy, text: texto, maxWidth: maxW });
    }
    base.print({ font: fontWhite, x: 10, y, text: texto, maxWidth: maxW });

    const output = await base.getBuffer('image/jpeg');
    base = null;

    await conn.sendMessage(m.chat, { image: output }, { quoted: m });
  } catch (e) {
    await m.reply(t.error?.replace('{error}', e.message) || `❌ Error: ${e.message}`);
  } finally {
    base = null;
    avatar = null;
    if (global.gc) global.gc();
  }
};

handler.help = ['licencia <texto>'];
handler.tags = ['maker'];
handler.command = /^(licencia)$/i;
export default handler;