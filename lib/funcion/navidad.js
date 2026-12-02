const MES_DICIEMBRE = 11;
const MES_ENERO = 0;
const ULTIMO_DIA = 6;

function jidBot(conn) {
  return conn?.user?.jid || global.conn?.user?.jid || null;
}

export function enTemporadaNavidad(fecha = new Date()) {
  const mes = fecha.getMonth();
  if (mes === MES_DICIEMBRE) return true;
  if (mes === MES_ENERO) return fecha.getDate() <= ULTIMO_DIA;
  return false;
}

export function navidadActiva(conn) {
  try {
    if (!enTemporadaNavidad()) return false;
    const settings = global.db?.data?.settings || {};
    const jid = jidBot(conn);
    if (jid && settings[jid]?.navidad === true) return true;
    return Object.values(settings).some((s) => s && s.navidad === true);
  } catch {
    return false;
  }
}

export function nombreBot() {
  return global.BotName || 'Luna';
}

export function cabeceraNavidad() {
  return '🎄━━━━━━ ✦ ━━━━━━🎄';
}

export function pieNavidad() {
  return `🎁 *${nombreBot()}* · ❄️ _Felices Fiestas_`;
}

export function decorarMensaje(texto) {
  if (!navidadActiva()) return texto;
  return `${String(texto)}\n\n${pieNavidad()}`;
}

export function lineaNavidad(fecha = new Date()) {
  const mes = fecha.getMonth();
  const dia = fecha.getDate();
  if (mes === 11 && dia === 25) return '🎅 _¡Hoy es Navidad!_ 🎄';
  if (mes === 11 && dia > 25) return '🎅 _¡Feliz Navidad!_ 🎄';
  if (mes === 0) return '❄️ _¡Feliz Año Nuevo!_ 🎉';
  const objetivo = new Date(fecha.getFullYear(), 11, 25);
  const desde = new Date(fecha.getFullYear(), mes, dia);
  const dias = Math.max(0, Math.ceil((objetivo - desde) / 86400000));
  return `🎅 _Faltan ${dias} días para Navidad_`;
}

export function decorarBienvenida(texto, tipo = 'welcome') {
  if (!navidadActiva()) return texto;
  const arriba = tipo === 'bye' ? '❄️━━━━━━━━━━━━━━━━━━❄️' : '🎄━━━━━━━━━━━━━━━━━━🎄';
  const abajo = tipo === 'bye' ? '🎄━━━━━━━━━━━━━━━━━━🎄' : '❄️━━━━━━━━━━━━━━━━━━❄️';
  return `${arriba}\n\n${String(texto)}\n\n${pieNavidad()}\n${lineaNavidad()}\n${abajo}`;
}

export function decorarAviso(texto) {
  if (!navidadActiva()) return texto;
  return `${String(texto)}\n\n${pieNavidad()}`;
}

export function decorarMenu(texto) {
  if (!navidadActiva()) return texto;
  return `${cabeceraNavidad()}\n${String(texto)}\n\n${pieNavidad()}`;
}

export function decorarAnuncio(texto) {
  if (!navidadActiva()) return texto;
  return `🎄━━━━━━━━━━━━━━🎄\n\n${String(texto)}\n\n🎁━━━━━━━━━━━━━━🎁`;
}
