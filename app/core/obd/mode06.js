// Modo 06 (CAN): resultados de testes dos monitores — SAE J1979 Apêndices D/E.
// Tabela de unidades/escalas PARCIAL: IDs não listados são apresentados como valor bruto.

export const MID_NAMES = (mid) => {
  if (mid >= 0x01 && mid <= 0x10) { const i = mid - 1; return `Monitor da sonda lambda B${(i >> 2) + 1}S${(i & 3) + 1}`; }
  if (mid >= 0x21 && mid <= 0x24) return `Monitor do catalisador B${mid - 0x20}`;
  if (mid >= 0x31 && mid <= 0x38) return `Monitor EGR/VVT ${mid - 0x30}`;
  if (mid === 0x39) return 'Sistema evaporativo (tampa)';
  if (mid >= 0x3a && mid <= 0x3c) return 'Sistema evaporativo (vazamento)';
  if (mid === 0x3d) return 'Sistema evaporativo (fluxo de purga)';
  if (mid >= 0x41 && mid <= 0x50) { const i = mid - 0x41; return `Aquecedor da sonda lambda B${(i >> 2) + 1}S${(i & 3) + 1}`; }
  if (mid >= 0x61 && mid <= 0x64) return `Catalisador aquecido B${mid - 0x60}`;
  if (mid >= 0x71 && mid <= 0x74) return `Ar secundário ${mid - 0x70}`;
  if (mid >= 0x81 && mid <= 0x84) return `Monitor do sistema de combustível B${mid - 0x80}`;
  if (mid === 0xa1) return 'Monitor de falha de combustão — geral';
  if (mid >= 0xa2 && mid <= 0xad) return `Falha de combustão — cilindro ${mid - 0xa1}`;
  return `MID 0x${mid.toString(16).toUpperCase().padStart(2, '0')}`;
};

const UAS = {
  0x01: [1, '', false], 0x02: [0.1, '', false], 0x03: [0.01, '', false], 0x04: [0.001, '', false],
  0x07: [0.25, 'rpm', false], 0x0a: [0.122, 'mV', false], 0x0b: [0.001, 'V', false], 0x0c: [0.01, 'V', false],
  0x10: [1, 'ms', false], 0x12: [1, 's', false], 0x14: [1, 'Ω', false], 0x16: [0.1, '°C', false, -40],
  0x17: [0.01, 'kPa', false], 0x1a: [1, 'kPa', false], 0x1c: [0.01, '°', false], 0x1e: [0.0000305, 'λ', false],
  0x24: [1, 'contagens', false], 0x2f: [0.01, '%', false],
  0x81: [1, '', true], 0x82: [0.1, '', true], 0x83: [0.01, '', true], 0x84: [0.001, '', true],
  0x8a: [0.122, 'mV', true], 0x8b: [0.001, 'V', true], 0x96: [0.1, '°C', true], 0x9c: [0.01, '°', true], 0xaf: [0.01, '%', true],
};

export const MISFIRE_TID = { 0x0b: 'Média móvel (EWMA) de falhas — últimos 10 ciclos', 0x0c: 'Falhas no último/atual ciclo de condução' };

function scale(raw, uas) {
  const u = UAS[uas];
  if (!u) return { value: raw, unit: `(UAS 0x${uas.toString(16)} não mapeado — valor bruto)`, mapped: false };
  const [k, unit, signed, offset = 0] = u;
  const v = signed && raw > 32767 ? raw - 65536 : raw;
  return { value: Math.round((v * k + offset) * 10000) / 10000, unit, mapped: true };
}

/** Decodifica mensagem positiva [0x46, MID, TID, UAS, VH, VL, MINH, MINL, MAXH, MAXL, ...]. */
export function decodeMode06(msg) {
  const out = [];
  for (let i = 1; i + 8 < msg.length; i += 9) {
    const [mid, tid, uas] = [msg[i], msg[i + 1], msg[i + 2]];
    const rv = (msg[i + 3] << 8) | msg[i + 4];
    const rmin = (msg[i + 5] << 8) | msg[i + 6];
    const rmax = (msg[i + 7] << 8) | msg[i + 8];
    const v = scale(rv, uas), mn = scale(rmin, uas), mx = scale(rmax, uas);
    out.push({
      mid, tid, uas, monitor: MID_NAMES(mid), teste: (mid >= 0xa1 && mid <= 0xad && MISFIRE_TID[tid]) || `TID 0x${tid.toString(16).toUpperCase().padStart(2, '0')}`,
      valor: v.value, min: mn.value, max: mx.value, unidade: v.unit, mapeado: v.mapped,
      resultado: v.value >= mn.value && v.value <= mx.value ? 'dentro dos limites' : 'FORA DOS LIMITES',
      raw: { valor: rv, min: rmin, max: rmax },
    });
  }
  return out;
}
