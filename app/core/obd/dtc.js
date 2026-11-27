// Decodificação de DTC conforme SAE J2012 / ISO 15031-6 (2 bytes por código).
import { byteHex } from '../util.js';

const LETTER = ['P', 'C', 'B', 'U'];

export function decodeDtc(b1, b2) {
  return LETTER[b1 >> 6] + ((b1 >> 4) & 0x3).toString() + (b1 & 0x0f).toString(16).toUpperCase() + byteHex(b2);
}

/** Classificação estrutural do código (genérico SAE x específico do fabricante). */
export function dtcScope(code) {
  const sys = { P: 'Motor/Transmissão', C: 'Chassi', B: 'Carroceria', U: 'Rede de comunicação' }[code[0]];
  const d = code[1];
  let generic;
  if (code[0] === 'P') generic = d === '0' || d === '2' || (d === '3' && code[2] >= '4');
  else generic = d === '0' || d === '3';
  return { sistema: sys, generico: generic, escopo: generic ? 'Genérico (SAE/ISO)' : 'Específico do fabricante' };
}

/**
 * Converte mensagens de resposta dos modos 03/07/0A em lista de DTCs.
 * @param {number[][]} msgs mensagens positivas (já remontadas) de uma ECU
 * @param {boolean} can se o protocolo é CAN (há byte de contagem)
 */
export function parseDtcMessages(msgs, can) {
  const codes = [];
  const anomalies = [];
  for (const m of msgs) {
    let i = 1;
    let declared = null;
    if (can) { declared = m[1]; i = 2; }
    const found = [];
    for (; i + 1 < m.length; i += 2) {
      if (m[i] === 0 && m[i + 1] === 0) continue;
      found.push(decodeDtc(m[i], m[i + 1]));
    }
    if (declared !== null && declared !== found.length) anomalies.push(`ECU declarou ${declared} DTC(s) mas a mensagem contém ${found.length}`);
    codes.push(...found);
  }
  return { codes: [...new Set(codes)], anomalies };
}
