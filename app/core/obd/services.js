// Serviços OBD-II de leitura (modos 01, 02, 03, 05, 06, 07, 09, 0A) sobre o driver ELM327.
import { parseFrames, positive, NRC } from './frames.js';
import { PIDS, SUPPORT_PIDS, decodeSupportBitmap, decodePid, pidHex } from './pids.js';
import { parseDtcMessages, decodeDtc } from './dtc.js';
import { decodeMode06 } from './mode06.js';
import { isCanProtocol } from '../elm327.js';
import { byteHex, bytesToHex } from '../util.js';

export const ST = { OK: 'ok', NAO_SUPORTADO: 'nao_suportado', NAO_ACESSIVEL: 'nao_acessivel', NAO_APLICAVEL: 'nao_aplicavel', SEM_DADOS: 'sem_dados' };

export class OBDClient {
  constructor(elm) { this.elm = elm; this.supported = {}; this.anomalies = []; }

  get protocol() { return this.elm.state.protocol; }
  get can() { return this.protocol ? isCanProtocol(this.protocol) : true; }

  async request(cmd, opts) {
    const r = await this.elm.send(cmd, opts);
    if (!r.ok) return { r, ecus: {}, error: r.error };
    const p = parseFrames(r.lines, this.protocol, { headers: this.elm.state.headers });
    if (p.anomalies.length) this.anomalies.push(...p.anomalies.map((a) => `${cmd}: ${a}`));
    return { r, ecus: p.ecus, error: null };
  }

  /** Descobre PIDs suportados por ECU para o modo 01 (ou 02 frame 0). */
  async discoverPids(mode = 0x01) {
    const res = {};
    const responded = new Set();
    let anyError = null;
    for (const base of SUPPORT_PIDS) {
      if (base !== 0 && !Object.values(res).some((s) => s.has(base))) break;
      const cmd = mode === 0x02 ? `02${pidHex(base)}00` : `01${pidHex(base)}`;
      const q = await this.request(cmd);
      if (q.error) { anyError = q.error; if (base === 0) break; continue; }
      const { ok } = positive(q.ecus, mode, base);
      for (const [ecu, msgs] of Object.entries(ok)) {
        const m = msgs[0];
        const data = mode === 0x02 ? m.slice(3) : m.slice(2);
        if (data.length < 4) continue;
        responded.add(ecu);
        const set = (res[ecu] ||= new Set());
        decodeSupportBitmap(base, data).forEach((p) => set.add(p));
      }
    }
    const out = Object.fromEntries(Object.entries(res).map(([k, v]) => [k, [...v].sort((a, b) => a - b)]));
    if (mode === 0x01) this.supported = out;
    return { byEcu: out, ecus: [...responded], error: Object.keys(out).length ? null : anyError };
  }

  /** Lê um PID do modo 01 (ou 02) de todas as ECUs que o suportam. */
  async readPid(pid, { mode = 0x01, frame = 0, supported = this.supported } = {}) {
    const ecusSup = Object.entries(supported).filter(([, l]) => l.includes(pid)).map(([e]) => e);
    if (!ecusSup.length) return { pid, status: ST.NAO_SUPORTADO, motivo: 'Nenhuma ECU declara suporte a este PID', byEcu: {} };
    const cmd = mode === 0x02 ? `02${pidHex(pid)}${byteHex(frame)}` : `01${pidHex(pid)}`;
    const q = await this.request(cmd);
    if (q.error) {
      return { pid, status: q.error === 'NO DATA' ? ST.SEM_DADOS : ST.NAO_ACESSIVEL, motivo: `Resposta do adaptador: ${q.error}`, byEcu: {} };
    }
    const { ok, negative } = positive(q.ecus, mode, pid);
    const byEcu = {};
    for (const [ecu, msgs] of Object.entries(ok)) {
      const data = msgs[0].slice(mode === 0x02 ? 3 : 2);
      const d = decodePid(pid, data);
      byEcu[ecu] = d.error ? { status: ST.NAO_ACESSIVEL, motivo: d.error, raw: bytesToHex(data) } : { status: ST.OK, value: d.value, unit: d.unit, raw: bytesToHex(data) };
    }
    for (const [ecu, nrc] of Object.entries(negative)) byEcu[ecu] = { status: ST.NAO_SUPORTADO, motivo: `Resposta negativa: ${NRC[nrc] || 'NRC 0x' + byteHex(nrc)}` };
    const any = Object.values(byEcu).find((v) => v.status === ST.OK);
    return { pid, name: PIDS[pid]?.name || `PID ${pidHex(pid)}`, unit: PIDS[pid]?.unit || '', status: any ? ST.OK : ST.SEM_DADOS, byEcu, raw: q.r.lines };
  }

  /** Modos 03 (armazenados), 07 (pendentes), 0A (permanentes). */
  async readDtcs(mode) {
    const cmd = byteHex(mode);
    const q = await this.request(cmd, { timeout: 5000 });
    if (q.error === 'NO DATA') return { mode: cmd, status: ST.SEM_DADOS, motivo: 'NO DATA — ECU não respondeu ao serviço (pode não suportá-lo ou não ter dados).', byEcu: {}, codes: [] };
    if (q.error) return { mode: cmd, status: ST.NAO_ACESSIVEL, motivo: `Resposta do adaptador: ${q.error}`, byEcu: {}, codes: [] };
    const { ok, negative } = positive(q.ecus, mode);
    const byEcu = {};
    const all = new Set();
    for (const [ecu, msgs] of Object.entries(ok)) {
      const p = parseDtcMessages(msgs, this.can);
      if (p.anomalies.length) this.anomalies.push(...p.anomalies.map((a) => `Modo ${cmd} ${ecu}: ${a}`));
      byEcu[ecu] = p.codes;
      p.codes.forEach((c) => all.add(c));
    }
    for (const [ecu, nrc] of Object.entries(negative)) byEcu[ecu] = { negativa: NRC[nrc] || nrc };
    return { mode: cmd, status: Object.keys(ok).length ? ST.OK : ST.NAO_SUPORTADO, byEcu, codes: [...all], raw: q.r.lines };
  }

  async readFreezeFrame() {
    const trig = await this.request('020200');
    let dtc = null;
    if (!trig.error) {
      const { ok } = positive(trig.ecus, 0x02, 0x02);
      for (const [ecu, msgs] of Object.entries(ok)) {
        const d = msgs[0].slice(3);
        if (d.length >= 2 && (d[0] || d[1])) dtc = { ecu, code: decodeDtc(d[0], d[1]) };
      }
    }
    if (!dtc) return { status: ST.SEM_DADOS, motivo: 'Nenhum Freeze Frame armazenado (ou modo 02 não suportado).', values: [] };
    const sup = await this.discoverPids(0x02);
    const values = [];
    const ecuSup = { [dtc.ecu]: sup.byEcu[dtc.ecu] || [] };
    for (const pid of ecuSup[dtc.ecu]) {
      if (SUPPORT_PIDS.includes(pid) || pid === 0x02 || !PIDS[pid]) continue;
      const v = await this.readPid(pid, { mode: 0x02, frame: 0, supported: ecuSup });
      values.push(v);
    }
    return { status: ST.OK, dtc, values };
  }

  /** Modo 09: informações do veículo. */
  async readVehicleInfo() {
    const out = { supported: {}, vin: null, calids: {}, cvns: {}, ecuNames: {}, status: {} };
    const s = await this.request('0900');
    if (!s.error) {
      const { ok } = positive(s.ecus, 0x09, 0x00);
      for (const [ecu, msgs] of Object.entries(ok)) { const m = msgs[0]; out.supported[ecu] = decodeSupportBitmap(0, m.length >= 7 ? m.slice(3) : m.slice(2)); }
    }
    const sup = (pid) => Object.keys(out.supported).length === 0 || Object.values(out.supported).some((l) => l.includes(pid));
    const read = async (pid) => {
      if (!sup(pid)) { out.status[pidHex(pid)] = ST.NAO_SUPORTADO; return null; }
      const q = await this.request(`09${pidHex(pid)}`, { timeout: 5000 });
      if (q.error) { out.status[pidHex(pid)] = q.error === 'NO DATA' ? ST.SEM_DADOS : ST.NAO_ACESSIVEL; return null; }
      const { ok } = positive(q.ecus, 0x09, pid);
      out.status[pidHex(pid)] = Object.keys(ok).length ? ST.OK : ST.NAO_SUPORTADO;
      return ok;
    };
    const payload = (msgs) => {
      // CAN: [49, PID, N, dados...]. Não-CAN: várias mensagens [49, PID, seq, 4 bytes].
      if (this.can) return msgs[0].slice(3);
      return msgs.sort((a, b) => a[2] - b[2]).flatMap((m) => m.slice(3));
    };
    const ascii = (b) => String.fromCharCode(...b.filter((x) => x >= 0x20 && x < 0x7f)).trim();
    const vin = await read(0x02);
    if (vin) for (const [ecu, msgs] of Object.entries(vin)) { const v = ascii(payload(msgs)); if (v) { out.vin = out.vin || v; out.vinByEcu = { ...(out.vinByEcu || {}), [ecu]: v }; } }
    const cal = await read(0x04);
    if (cal) for (const [ecu, msgs] of Object.entries(cal)) { const p = payload(msgs); const ids = []; for (let i = 0; i < p.length; i += 16) ids.push(ascii(p.slice(i, i + 16))); out.calids[ecu] = ids.filter(Boolean); }
    const cvn = await read(0x06);
    if (cvn) for (const [ecu, msgs] of Object.entries(cvn)) { const p = payload(msgs); const l = []; for (let i = 0; i + 3 < p.length; i += 4) l.push(bytesToHex(p.slice(i, i + 4), '')); out.cvns[ecu] = l; }
    const nm = await read(0x0a);
    if (nm) for (const [ecu, msgs] of Object.entries(nm)) out.ecuNames[ecu] = ascii(payload(msgs)).replace(/\0/g, '');
    out.vinCheck = out.vin ? validateVin(out.vin) : null;
    return out;
  }

  /** Modo 06 (somente CAN neste formato). */
  async readMonitorTests() {
    if (!this.can) return { status: ST.NAO_APLICAVEL, motivo: 'Formato de Modo 06 por MID/TID implementado para ISO 15765-4 (CAN). Protocolos legados usam formato do fabricante.', results: [] };
    const sup = {};
    for (const base of [0x00, 0x20, 0x40, 0x60, 0x80, 0xa0, 0xc0, 0xe0]) {
      if (base && !Object.values(sup).some((s) => s.includes(base))) break;
      const q = await this.request(`06${pidHex(base)}`);
      if (q.error) { if (base === 0) return { status: q.error === 'NO DATA' ? ST.NAO_SUPORTADO : ST.NAO_ACESSIVEL, motivo: q.error, results: [] }; break; }
      const { ok } = positive(q.ecus, 0x06, base);
      for (const [ecu, msgs] of Object.entries(ok)) (sup[ecu] ||= []).push(...decodeSupportBitmap(base, msgs[0].slice(2)));
    }
    const results = [];
    for (const [ecu, mids] of Object.entries(sup)) {
      for (const mid of mids) {
        if ([0x20, 0x40, 0x60, 0x80, 0xa0, 0xc0, 0xe0].includes(mid)) continue;
        const q = await this.request(`06${pidHex(mid)}`);
        if (q.error) continue;
        const { ok } = positive(q.ecus, 0x06, mid);
        for (const m of ok[ecu] || []) decodeMode06(m).forEach((t) => results.push({ ecu, ...t }));
      }
    }
    return { status: results.length ? ST.OK : ST.SEM_DADOS, supported: sup, results };
  }
}

// Validação estrutural do VIN (ISO 3779). O dígito verificador (posição 9) é obrigatório
// apenas na América do Norte; fora dela, divergência não indica VIN inválido.
export function validateVin(vin) {
  const ok = /^[A-HJ-NPR-Z0-9]{17}$/.test(vin);
  if (!ok) return { valido: false, motivo: 'Formato não corresponde a 17 caracteres ISO 3779' };
  const tr = { A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8, J: 1, K: 2, L: 3, M: 4, N: 5, P: 7, R: 9, S: 2, T: 3, U: 4, V: 5, W: 6, X: 7, Y: 8, Z: 9 };
  const w = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2];
  let sum = 0;
  for (let i = 0; i < 17; i++) { const c = vin[i]; sum += (/\d/.test(c) ? +c : tr[c]) * w[i]; }
  const chk = sum % 11 === 10 ? 'X' : String(sum % 11);
  const wmi = vin.slice(0, 3);
  return { valido: true, wmi, digitoVerificador: chk === vin[8] ? 'confere' : 'não confere (obrigatório apenas na América do Norte)', anoCodigo: vin[9] };
}
