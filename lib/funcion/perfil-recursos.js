import fs from 'fs';

const PERFILES = {
  minimo: { nombre: 'minimo', heapPct: 0.55, reinicioRSSPct: 85, groupCacheMax: 40, ttlFactor: 2, cacheMediaMB: 20 },
  bajo: { nombre: 'bajo', heapPct: 0.65, reinicioRSSPct: 87, groupCacheMax: 100, ttlFactor: 1.5, cacheMediaMB: 30 },
  medio: { nombre: 'medio', heapPct: 0.78, reinicioRSSPct: 90, groupCacheMax: 150, ttlFactor: 1.2, cacheMediaMB: 40 },
  alto: { nombre: 'alto', heapPct: 0.85, reinicioRSSPct: 92, groupCacheMax: 200, ttlFactor: 1, cacheMediaMB: 60 }
};

export const NOMBRES_PERFIL = Object.keys(PERFILES);

export function nombrePerfilPorRAM(totalMB) {
  const mb = Number(totalMB);
  if (!Number.isFinite(mb) || mb <= 0) return 'minimo';
  if (mb < 700) return 'minimo';
  if (mb < 1100) return 'bajo';
  if (mb < 2200) return 'medio';
  return 'alto';
}

export function perfilPorRAM(totalMB, forzado) {
  const total = Number.isFinite(Number(totalMB)) && Number(totalMB) > 0 ? Math.round(Number(totalMB)) : 512;
  const pedido = String(forzado || '').trim().toLowerCase();
  const nombre = PERFILES[pedido] ? pedido : nombrePerfilPorRAM(total);
  const base = PERFILES[nombre];
  let heapMB = Math.floor(total * base.heapPct);
  if (heapMB < 160) heapMB = 160;
  if (heapMB > total - 96) heapMB = Math.max(128, total - 96);
  return {
    nombre,
    totalMB: total,
    heapMB,
    reinicioRSSPct: base.reinicioRSSPct,
    groupCacheMax: base.groupCacheMax,
    ttlFactor: base.ttlFactor,
    cacheMediaMB: base.cacheMediaMB,
    forzado: Boolean(PERFILES[pedido])
  };
}

export function detectarRAMTotalMB() {
  try {
    const v2 = '/sys/fs/cgroup/memory.max';
    if (fs.existsSync(v2)) {
      const raw = fs.readFileSync(v2, 'utf8').trim();
      if (raw !== 'max') {
        const bytes = Number(raw);
        if (Number.isFinite(bytes) && bytes > 0) return Math.floor(bytes / 1048576);
      }
    }
    const v1 = '/sys/fs/cgroup/memory/memory.limit_in_bytes';
    if (fs.existsSync(v1)) {
      const bytes = Number(fs.readFileSync(v1, 'utf8').trim());
      if (Number.isFinite(bytes) && bytes > 0 && bytes < 9007199254740991) return Math.floor(bytes / 1048576);
    }
    if (fs.existsSync('/proc/meminfo')) {
      const m = fs.readFileSync('/proc/meminfo', 'utf8').match(/MemTotal:\s+(\d+)\s+kB/);
      if (m) return Math.floor(Number(m[1]) / 1024);
    }
  } catch {}
  return 512;
}

export function perfilActual() {
  return perfilPorRAM(detectarRAMTotalMB(), process.env.PERFIL_RECURSOS);
}
