// Parser de quadros ELM327 → mensagens por ECU, com remontagem ISO-TP (ISO 15765-2).
// Suporta CAN 11/29 bits com cabeçalhos (ATH1), protocolos não-CAN (J1850/ISO9141/KWP)
// com cabeçalho de 3 bytes + checksum, e o formato sem cabeçalho (ATH0) como contingência.

import { hexToBytes, byteHex } from '../util.js';
import { isCanProtocol, isCan29 } from '../elm327.js';

/** @returns {{ ecus: Record<string, number[][]>, anomalies: string[] }} */
export function parseFrames(lines, protocol, { headers = true } = {}) {
  const anomalies = [];
  const ecus = {};
  const push = (ecu, msg) => { (ecus[ecu] ||= []).push(msg); };
  const clean = lines.map((l) => l.replace(/\s+/g, '').toUpperCase()).filter(Boolean);
  const can = protocol ? isCanProtocol(protocol) : null;

  if (!headers) return parseNoHeaders(clean, anomalies);

  const isotp = {}; // header -> {len, data, nextSeq}
  for (const line of clean) {
    if (!/^[0-9A-F]+$/.test(line)) { anomalies.push(`Linha não hexadecimal ignorada: "${line}"`); continue; }
    let kind = can === true ? (isCan29(protocol) ? 'can29' : 'can11') : can === false ? 'legacy' : null;
    if (!kind) kind = line.length % 2 === 1 ? 'can11' : (/^18D[AB]/.test(line) ? 'can29' : 'legacy');
    if (kind === 'can11' && line.length % 2 === 0 && /^18D[AB]/.test(line)) kind = 'can29';

    if (kind === 'legacy') {
      const b = hexToBytes(line);
      if (b.length < 5) { anomalies.push(`Quadro curto demais: ${line}`); continue; }
      push(byteHex(b[2]), b.slice(3, -1));
      continue;
    }
    const hl = kind === 'can11' ? 3 : 8;
    if ((line.length - hl) % 2 !== 0 || line.length <= hl) { anomalies.push(`Quadro CAN com comprimento inválido: ${line}`); continue; }
    const header = line.slice(0, hl);
    const d = hexToBytes(line.slice(hl));
    const type = d[0] >> 4;
    if (type === 0) {
      const len = d[0] & 0x0f;
      if (len === 0 || len > d.length - 1) { anomalies.push(`Single Frame com tamanho inconsistente: ${line}`); continue; }
      push(header, d.slice(1, 1 + len));
    } else if (type === 1) {
      const len = ((d[0] & 0x0f) << 8) | d[1];
      isotp[header] = { len, data: d.slice(2), nextSeq: 1 };
    } else if (type === 2) {
      const st = isotp[header];
      if (!st) { anomalies.push(`Consecutive Frame sem First Frame (${header})`); continue; }
      const seq = d[0] & 0x0f;
      if (seq !== st.nextSeq) { anomalies.push(`Sequência ISO-TP fora de ordem em ${header}: esperado ${st.nextSeq}, recebido ${seq}`); st.broken = true; }
      st.nextSeq = (st.nextSeq + 1) & 0x0f;
      st.data.push(...d.slice(1));
    } else if (type === 3) {
      // Flow control: ignorado (enviado pelo próprio ELM).
    } else {
      anomalies.push(`PCI desconhecido em ${line}`);
    }
  }
  for (const [header, st] of Object.entries(isotp)) {
    if (st.data.length < st.len) { anomalies.push(`Mensagem ISO-TP incompleta de ${header}: ${st.data.length}/${st.len} bytes`); continue; }
    if (st.broken) continue;
    push(header, st.data.slice(0, st.len));
  }
  return { ecus, anomalies };
}

function parseNoHeaders(clean, anomalies) {
  const ecus = {};
  let multi = null;
  for (const line of clean) {
    if (/^[0-9A-F]{3}$/.test(line)) { multi = { len: parseInt(line, 16), data: [] }; continue; }
    const m = line.match(/^([0-9A-F]):([0-9A-F]+)$/);
    if (m) { if (!multi) multi = { len: null, data: [] }; multi.data.push(...hexToBytes(m[2])); continue; }
    if (/^[0-9A-F]+$/.test(line)) (ecus.ECU ||= []).push(hexToBytes(line));
    else anomalies.push(`Linha ignorada: ${line}`);
  }
  if (multi) (ecus.ECU ||= []).push(multi.len ? multi.data.slice(0, multi.len) : multi.data);
  return { ecus, anomalies };
}

/** Converte cabeçalho de resposta no endereço físico de requisição. */
export function requestHeaderFor(respHeader) {
  if (/^7E[89A-F]$/.test(respHeader)) return '7E' + (parseInt(respHeader[2], 16) - 8).toString(16).toUpperCase();
  const m = respHeader.match(/^18DAF1([0-9A-F]{2})$/);
  if (m) return `18DA${m[1]}F1`;
  return null;
}

/** Nome provável do módulo pela convenção ISO 15765-4 (endereçamento físico OBD). */
export function ecuRoleGuess(header) {
  const map = { '7E8': 'ECU nº1 (normalmente motor/PCM)', '7E9': 'ECU nº2 (normalmente transmissão/TCM)', '7EA': 'ECU nº3', '7EB': 'ECU nº4', '7EC': 'ECU nº5', '7ED': 'ECU nº6', '7EE': 'ECU nº7', '7EF': 'ECU nº8' };
  if (map[header]) return map[header];
  const m = header.match(/^18DAF1([0-9A-F]{2})$/);
  if (m) return m[1] === '10' ? 'ECU 0x10 (normalmente motor)' : m[1] === '18' ? 'ECU 0x18 (normalmente transmissão)' : `ECU 0x${m[1]}`;
  if (/^[0-9A-F]{2}$/.test(header)) return header === '10' ? 'ECU 0x10 (normalmente motor)' : `ECU 0x${header}`;
  return 'ECU (sem cabeçalho)';
}

/** Filtra mensagens que são resposta positiva ao serviço `mode` (e PID opcional). */
export function positive(ecus, mode, pid = null) {
  const out = {};
  const neg = {};
  for (const [ecu, msgs] of Object.entries(ecus)) {
    for (const m of msgs) {
      if (m[0] === 0x7f && m[1] === mode) { neg[ecu] = m[2]; continue; }
      if (m[0] !== mode + 0x40) continue;
      if (pid !== null && m[1] !== pid) continue;
      (out[ecu] ||= []).push(m);
    }
  }
  return { ok: out, negative: neg };
}

export const NRC = {
  0x10: 'Rejeição geral', 0x11: 'Serviço não suportado', 0x12: 'Subfunção não suportada', 0x13: 'Formato/tamanho inválido',
  0x21: 'Ocupado — repetir', 0x22: 'Condições não atendidas', 0x31: 'Fora de faixa', 0x33: 'Acesso de segurança negado',
  0x78: 'Resposta pendente', 0x7f: 'Serviço não suportado na sessão ativa',
};
