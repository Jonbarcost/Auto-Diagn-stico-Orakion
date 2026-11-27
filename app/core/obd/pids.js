// Definições de PIDs do Modo 01/02 conforme SAE J1979 / ISO 15031-5.
// Cada decodificador recebe os bytes de dados (após modo e PID) e devolve valor físico.
// Fonte das fórmulas: SAE J1979 (escalas padronizadas). Unidades no SI.

const u16 = (d) => d[0] * 256 + d[1];
const pct = (a) => (a * 100) / 255;
const trim = (a) => ((a - 128) * 100) / 128;
const temp = (a) => a - 40;

export const FUEL_TYPES = {
  0: 'Não disponível', 1: 'Gasolina', 2: 'Metanol', 3: 'Etanol', 4: 'Diesel', 5: 'GLP', 6: 'GNV', 7: 'Propano', 8: 'Elétrico',
  9: 'Bicombustível: gasolina', 10: 'Bicombustível: metanol', 11: 'Bicombustível: etanol', 12: 'Bicombustível: GLP', 13: 'Bicombustível: GNV',
  14: 'Bicombustível: propano', 15: 'Bicombustível: eletricidade', 16: 'Bicombustível: elétrico e combustão', 17: 'Híbrido gasolina',
  18: 'Híbrido etanol', 19: 'Híbrido diesel', 20: 'Híbrido elétrico', 21: 'Híbrido elétrico e combustão', 22: 'Híbrido regenerativo', 23: 'Bicombustível: diesel',
};

const FUEL_SYS = { 0: 'Sem informação (motor parado ou não aplicável)', 1: 'Malha aberta — temperatura insuficiente', 2: 'Malha fechada (sondas em uso)', 4: 'Malha aberta — carga/desaceleração', 8: 'Malha aberta — falha no sistema', 16: 'Malha fechada com falha em sonda' };

const SPARK_MONITORS = ['Catalisador', 'Catalisador aquecido', 'Sistema evaporativo', 'Ar secundário', 'Fluido do A/C', 'Sonda lambda', 'Aquecedor da sonda', 'EGR/VVT'];
const COMPRESSION_MONITORS = ['Catalisador NMHC', 'Pós-tratamento NOx', '—', 'Pressão de turbo', '—', 'Sensor de gases de escape', 'Filtro de particulados', 'EGR/VVT'];

export function decodeMonitorStatus(d) {
  const [A, B, C, D] = d;
  const compression = !!(B & 0x08);
  const cont = [['Falha de combustão', 0], ['Sistema de combustível', 1], ['Componentes', 2]].map(([n, bit]) => ({
    nome: n, suportado: !!(B & (1 << bit)), completo: !(B & (1 << (bit + 4))),
  }));
  const names = compression ? COMPRESSION_MONITORS : SPARK_MONITORS;
  const nc = names.map((n, bit) => ({ nome: n, suportado: !!(C & (1 << bit)), completo: !(D & (1 << bit)) })).filter((m) => m.suportado && m.nome !== '—');
  return { mil: !!(A & 0x80), dtcCount: A & 0x7f, ignicao: compression ? 'compressão' : 'centelha', continuos: cont.filter((m) => m.suportado), naoContinuos: nc };
}

function o2Narrow(d) { return { tensao_V: d[0] / 200, stft_pct: d[1] === 0xff ? null : trim(d[1]) }; }
function o2WideV(d) { return { lambda: (u16(d) * 2) / 65536, tensao_V: (u16(d.slice(2)) * 8) / 65536 }; }
function o2WideI(d) { return { lambda: (u16(d) * 2) / 65536, corrente_mA: u16(d.slice(2)) / 256 - 128 }; }

const P = {};
const def = (pid, name, unit, bytes, decode, cat, extra = {}) => { P[pid] = { pid, name, unit, bytes, decode, cat, ...extra }; };

def(0x01, 'Status dos monitores desde a limpeza dos DTCs', '', 4, decodeMonitorStatus, 'diagnostico', { complex: true });
def(0x02, 'DTC que gerou o Freeze Frame', '', 2, (d) => d, 'diagnostico', { complex: true, ffOnly: true });
def(0x03, 'Estado do sistema de combustível', '', 2, (d) => ({ banco1: FUEL_SYS[d[0]] ?? `Código ${d[0]}`, banco2: FUEL_SYS[d[1]] ?? `Código ${d[1]}` }), 'combustivel', { complex: true });
def(0x04, 'Carga calculada do motor', '%', 1, (d) => pct(d[0]), 'motor');
def(0x05, 'Temperatura do líquido de arrefecimento', '°C', 1, (d) => temp(d[0]), 'motor');
def(0x06, 'Correção de curto prazo — banco 1 (STFT)', '%', 1, (d) => trim(d[0]), 'combustivel');
def(0x07, 'Correção de longo prazo — banco 1 (LTFT)', '%', 1, (d) => trim(d[0]), 'combustivel');
def(0x08, 'Correção de curto prazo — banco 2', '%', 1, (d) => trim(d[0]), 'combustivel');
def(0x09, 'Correção de longo prazo — banco 2', '%', 1, (d) => trim(d[0]), 'combustivel');
def(0x0a, 'Pressão de combustível (manométrica)', 'kPa', 1, (d) => d[0] * 3, 'combustivel');
def(0x0b, 'Pressão absoluta do coletor (MAP)', 'kPa', 1, (d) => d[0], 'motor');
def(0x0c, 'Rotação do motor', 'rpm', 2, (d) => u16(d) / 4, 'motor');
def(0x0d, 'Velocidade do veículo', 'km/h', 1, (d) => d[0], 'motor');
def(0x0e, 'Avanço de ignição (cilindro 1)', '° APMS', 1, (d) => d[0] / 2 - 64, 'motor');
def(0x0f, 'Temperatura do ar admitido', '°C', 1, (d) => temp(d[0]), 'motor');
def(0x10, 'Fluxo de ar (MAF)', 'g/s', 2, (d) => u16(d) / 100, 'motor');
def(0x11, 'Posição absoluta da borboleta', '%', 1, (d) => pct(d[0]), 'motor');
def(0x13, 'Sondas lambda presentes', '', 1, (d) => { const s = []; for (let i = 0; i < 8; i++) if (d[0] & (1 << i)) s.push(`B${(i >> 2) + 1}S${(i & 3) + 1}`); return s.join(', ') || 'nenhuma'; }, 'combustivel', { complex: true });
for (let i = 0; i < 8; i++) def(0x14 + i, `Sonda lambda B${(i >> 2) + 1}S${(i & 3) + 1} (banda estreita)`, '', 2, o2Narrow, 'combustivel', { complex: true });
def(0x1c, 'Norma OBD atendida', '', 1, (d) => ({ 1: 'OBD-II (CARB)', 2: 'OBD (EPA)', 3: 'OBD e OBD-II', 4: 'OBD-I', 5: 'Não compatível OBD', 6: 'EOBD (Europa)', 7: 'EOBD e OBD-II', 8: 'EOBD e OBD', 9: 'EOBD, OBD e OBD-II', 10: 'JOBD (Japão)', 11: 'JOBD e OBD-II', 12: 'JOBD e EOBD', 13: 'JOBD, EOBD e OBD-II' }[d[0]] ?? `Código ${d[0]} (consultar tabela SAE J1979)`), 'diagnostico', { complex: true });
def(0x1f, 'Tempo desde a partida', 's', 2, (d) => u16(d), 'motor');
def(0x21, 'Distância percorrida com MIL acesa', 'km', 2, (d) => u16(d), 'diagnostico');
def(0x22, 'Pressão da galeria (relativa ao coletor)', 'kPa', 2, (d) => u16(d) * 0.079, 'combustivel');
def(0x23, 'Pressão da galeria de combustível (manométrica)', 'kPa', 2, (d) => u16(d) * 10, 'combustivel');
for (let i = 0; i < 8; i++) def(0x24 + i, `Sonda lambda ${i + 1} (banda larga, tensão)`, '', 4, o2WideV, 'combustivel', { complex: true });
def(0x2c, 'EGR comandado', '%', 1, (d) => pct(d[0]), 'motor');
def(0x2d, 'Erro de EGR', '%', 1, (d) => trim(d[0]), 'motor');
def(0x2e, 'Purga do canister comandada', '%', 1, (d) => pct(d[0]), 'combustivel');
def(0x2f, 'Nível de combustível', '%', 1, (d) => pct(d[0]), 'combustivel');
def(0x30, 'Ciclos de aquecimento desde a limpeza', '', 1, (d) => d[0], 'diagnostico');
def(0x31, 'Distância desde a limpeza dos DTCs', 'km', 2, (d) => u16(d), 'diagnostico');
def(0x32, 'Pressão de vapor do sistema evaporativo', 'Pa', 2, (d) => { const v = u16(d); return (v > 32767 ? v - 65536 : v) / 4; }, 'combustivel');
def(0x33, 'Pressão barométrica', 'kPa', 1, (d) => d[0], 'motor');
for (let i = 0; i < 8; i++) def(0x34 + i, `Sonda lambda ${i + 1} (banda larga, corrente)`, '', 4, o2WideI, 'combustivel', { complex: true });
for (let i = 0; i < 4; i++) def(0x3c + i, `Temperatura do catalisador B${(i & 1) + 1}S${(i >> 1) + 1}`, '°C', 2, (d) => u16(d) / 10 - 40, 'motor');
def(0x41, 'Status dos monitores neste ciclo', '', 4, decodeMonitorStatus, 'diagnostico', { complex: true });
def(0x42, 'Tensão do módulo de controle', 'V', 2, (d) => u16(d) / 1000, 'eletrica');
def(0x43, 'Carga absoluta', '%', 2, (d) => (u16(d) * 100) / 255, 'motor');
def(0x44, 'Lambda comandado', 'λ', 2, (d) => (u16(d) * 2) / 65536, 'combustivel');
def(0x45, 'Posição relativa da borboleta', '%', 1, (d) => pct(d[0]), 'motor');
def(0x46, 'Temperatura ambiente', '°C', 1, (d) => temp(d[0]), 'motor');
def(0x47, 'Posição absoluta da borboleta B', '%', 1, (d) => pct(d[0]), 'motor');
def(0x49, 'Posição do pedal do acelerador D', '%', 1, (d) => pct(d[0]), 'motor');
def(0x4a, 'Posição do pedal do acelerador E', '%', 1, (d) => pct(d[0]), 'motor');
def(0x4c, 'Atuador da borboleta comandado', '%', 1, (d) => pct(d[0]), 'motor');
def(0x4d, 'Tempo com MIL acesa', 'min', 2, (d) => u16(d), 'diagnostico');
def(0x4e, 'Tempo desde a limpeza dos DTCs', 'min', 2, (d) => u16(d), 'diagnostico');
def(0x51, 'Tipo de combustível informado pela ECU', '', 1, (d) => FUEL_TYPES[d[0]] ?? `Código ${d[0]}`, 'combustivel', { complex: true });
def(0x52, 'Percentual de etanol', '%', 1, (d) => pct(d[0]), 'combustivel');
def(0x59, 'Pressão absoluta da galeria de combustível', 'kPa', 2, (d) => u16(d) * 10, 'combustivel');
def(0x5a, 'Posição relativa do pedal', '%', 1, (d) => pct(d[0]), 'motor');
def(0x5c, 'Temperatura do óleo do motor', '°C', 1, (d) => temp(d[0]), 'lubrificacao');
def(0x5d, 'Ponto de injeção', '°', 2, (d) => u16(d) / 128 - 210, 'combustivel');
def(0x5e, 'Consumo instantâneo de combustível', 'L/h', 2, (d) => u16(d) / 20, 'combustivel');
def(0x61, 'Torque demandado pelo motorista', '%', 1, (d) => d[0] - 125, 'motor');
def(0x62, 'Torque real do motor', '%', 1, (d) => d[0] - 125, 'motor');
def(0x63, 'Torque de referência', 'N·m', 2, (d) => u16(d), 'motor');
def(0xa6, 'Hodômetro', 'km', 4, (d) => ((d[0] * 2 ** 24) + (d[1] << 16) + (d[2] << 8) + d[3]) / 10, 'diagnostico');

export const PIDS = P;
export const SUPPORT_PIDS = [0x00, 0x20, 0x40, 0x60, 0x80, 0xa0, 0xc0, 0xe0];

/** Decodifica bitmap de suporte (4 bytes) relativo ao PID base. */
export function decodeSupportBitmap(base, d) {
  const out = [];
  for (let i = 0; i < 32; i++) {
    const byte = d[i >> 3];
    if (byte & (0x80 >> (i & 7))) out.push(base + i + 1);
  }
  return out;
}

export function decodePid(pid, data) {
  const p = P[pid];
  if (!p) return { known: false, raw: data };
  if (data.length < p.bytes) return { known: true, error: `Resposta incompleta: esperado ${p.bytes} bytes, recebido ${data.length}`, raw: data };
  try {
    return { known: true, value: p.decode(data.slice(0, p.bytes)), unit: p.unit, name: p.name, raw: data };
  } catch (e) {
    return { known: true, error: e.message, raw: data };
  }
}

export const pidHex = (pid) => pid.toString(16).toUpperCase().padStart(2, '0');
