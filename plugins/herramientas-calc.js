import fs from 'fs';


const handler = async (m, {conn, text}) => {
  const datas = global;
  const idioma = datas.db.data.users[m.sender].language || global.defaultLenguaje;
  const _translate = JSON.parse(fs.readFileSync(`./src/lunaidiomas/${idioma}.json`));
  const tradutor = _translate.plugins.herramientas_calc;

  const id = m.chat;
  conn.math = conn.math ? conn.math : {};
  if (id in conn.math) {
    clearTimeout(conn.math[id][3]);
    delete conn.math[id];
    m.reply(tradutor.texto2);
  }
  const limpio = text
    .replace(/[^0-9\-\/+*.×÷πEe()piPI]/g, '')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/\/+/g, '/')
    .replace(/\++/g, '+')
    .replace(/-+/g, '-');
  const val = limpio
    .replace(/π|pi/gi, '(3.141592653589793)')
    .replace(/e/gi, '(2.718281828459045)');
  const format = limpio.replace(/pi/gi, 'π');
  if (!/^[0-9+\-*/().\s]+$/.test(val)) return m.reply(tradutor.texto3);
  try {
    const result = (new Function('return ' + val))();
    if (!result) return m.reply(tradutor.texto1);
    m.reply(`*${format}* = _${result}_`);
  } catch (e) {
    if (e == undefined) return m.reply(tradutor.texto1);
    return m.reply(tradutor.texto3);
  }
};
handler.help = ['calc <expression>'];
handler.tags = ['tools'];
handler.command = /^(calc(ulat(e|or))?|kalk(ulator)?)$/i;
handler.exp = 5;
export default handler;
