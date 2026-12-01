const MAX_SEG_BIENVENIDA = 5 * 60;
const GIF_MAX_SEG = 10;

export function duracionMp4(buffer) {
  try {
    if (!Buffer.isBuffer(buffer) || buffer.length < 32) return null;
    const i = buffer.indexOf('mvhd');
    if (i < 0 || i + 24 > buffer.length) return null;
    const version = buffer[i + 4];
    let timescale;
    let duracion;
    if (version === 0) {
      timescale = buffer.readUInt32BE(i + 16);
      duracion = buffer.readUInt32BE(i + 20);
    } else if (version === 1) {
      if (i + 36 > buffer.length) return null;
      timescale = buffer.readUInt32BE(i + 24);
      duracion = Number(buffer.readBigUInt64BE(i + 28));
    } else {
      return null;
    }
    if (!timescale || !duracion) return null;
    const segundos = duracion / timescale;
    if (!Number.isFinite(segundos) || segundos <= 0) return null;
    return segundos;
  } catch {
    return null;
  }
}

export function segundosDeVideo(mensaje, buffer) {
  const declarado = Number(mensaje?.seconds || mensaje?.msg?.seconds || 0);
  if (declarado > 0) return declarado;
  return duracionMp4(buffer);
}

export function esVideoCorto(segundos) {
  return Number.isFinite(segundos) && segundos > 0 && segundos <= GIF_MAX_SEG;
}

export { MAX_SEG_BIENVENIDA, GIF_MAX_SEG };
