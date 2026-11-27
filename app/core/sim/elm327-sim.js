// Simulador ELM327 + ECUs OBD-II. Implementa a mesma interface de transporte (write/on/close)
// e emula formatação real: eco, cabeçalhos, espaços, avanço de linha, busca de protocolo,
// ISO-TP multi-quadro, protocolos legados com checksum e peculiaridades de clones.
// USO EXCLUSIVO EM AMBIENTE DE DEMONSTRAÇÃO/LABORATÓRIO.

import { Emitter, hexToBytes, byteHex } from '../util.js';
import { PROTOCOLS } from '../elm327.js';

const SUPPORT_BASES = [0x00, 0x20, 0x40, 0x60, 0x80, 0xa0, 0xc0, 0xe0];

function bitmap(base, set) {
  const b = [0, 0, 0, 0];
  for (let i = 1; i <= 32; i++) {
    const pid = base + i;
    const next = SUPPORT_BASES.includes(pid) && [...set].some((p) => p > pid);
    if (set.has(pid) || next) b[(i - 1) >> 3] |= 0x80 >> ((i - 1) & 7);
  }
  return b;
}

export function encodeDtc(code) {
  const L = { P: 0, C: 1, B: 2, U: 3 }[code[0]];
  const v = parseInt(code.slice(1), 16);
  return [(L << 6) | ((v >> 8) & 0x3f), v & 0xff];
}

const DESC = { '6': 'ISO 15765-4 (CAN 11/500)', '7': 'ISO 15765-4 (CAN 29/500)', '8': 'ISO 15765-4 (CAN 11/250)', '9': 'ISO 15765-4 (CAN 29/250)', '3': 'ISO 9141-2', '4': 'ISO 14230-4 (KWP 5BAUD)', '5': 'ISO 14230-4 (KWP FAST)', '1': 'SAE J1850 PWM', '2': 'SAE J1850 VPW' };

export class SimTransport extends Emitter {
  constructor(scenario) {
    super();
    this.sc = scenario;
    this.ad = { version: 'v1.5', unsupported: [], latencyMs: 2, voltage: 12.4, ...(scenario.adapter || {}) };
    this.veh = scenario.vehicle || { connected: false, ecus: {} };
    this.cfg = this._defaults();
    this.inbuf = '';
    this.received = [];
    this.count = 0;
    this.closed = false;
    this.connectedProtocol = null;
    this.busy = Promise.resolve();
  }
  _defaults() { return { echo: true, lf: true, spaces: true, headers: false, sp: '0' }; }

  async open() { return true; }
  async close() { if (!this.closed) { this.closed = true; this.emit('close'); } }

  write(str) {
    if (this.closed) throw new Error('Transporte fechado');
    this.inbuf += str;
    let idx;
    while ((idx = this.inbuf.indexOf('\r')) >= 0) {
      const cmd = this.inbuf.slice(0, idx);
      this.inbuf = this.inbuf.slice(idx + 1);
      this.busy = this.busy.then(() => this._handle(cmd));
    }
  }

  _out(text) { if (!this.closed) this.emit('data', text); }

  async _handle(rawCmd) {
    const cmd = rawCmd.replace(/\s+/g, '').toUpperCase();
    this.received.push(cmd);
    this.count++;
    const ad = this.ad;
    if (ad.dropAfter && this.count > ad.dropAfter) { await this.close(); return; }
    await new Promise((r) => setTimeout(r, ad.latencyMs));
    if (this.closed) return;
    if ((ad.timeoutCommands || []).includes(cmd) || (ad.silentAfter != null && this.count > ad.silentAfter)) return; // nunca responde
    const nl = this.cfg.lf ? '\r\n' : '\r';
    const echo = this.cfg.echo ? rawCmd + nl : '';
    let body;
    try { body = this._respond(cmd); } catch (e) { body = ['?']; }
    if (body === null) return;
    if (ad.garbage && Math.random() < ad.garbage) body = ['\x00\xFF#', ...body];
    const text = echo + body.join(nl) + nl + nl + '>';
    if (ad.chunked) { for (let i = 0; i < text.length; i += 3) this._out(text.slice(i, i + 3)); }
    else this._out(text);
  }

  _respond(cmd) {
    if (cmd.startsWith('AT')) return this._at(cmd.slice(2));
    if (!/^[0-9A-F]+$/.test(cmd) || cmd.length % 2) return ['?'];
    return this._obd(hexToBytes(cmd));
  }

  _at(c) {
    const ad = this.ad;
    const key = 'AT' + c;
    const base = key.replace(/[0-9A-F]+$/, '');
    if (ad.unsupported.includes(key) || ad.unsupported.includes(base)) return ['?'];
    if (c === 'Z') { this.cfg = this._defaults(); this.connectedProtocol = null; return ['', `ELM327 ${ad.version}`]; }
    if (c === 'WS') { this.cfg = this._defaults(); return [`ELM327 ${ad.version}`]; }
    if (c === 'I') return [`ELM327 ${ad.version}`];
    if (c === '@1') return [ad.description || 'OBDII to RS232 Interpreter'];
    if (c === 'RV') return [ad.voltage == null ? '?' : `${ad.voltage.toFixed(1)}V`];
    if (c === 'IGN') return [ad.ignition === false ? 'OFF' : 'ON'];
    if (c === 'PPS') return ['00:FF F  01:FF F  02:FF F  03:32 F'];
    if (c === 'CS') return ['T:00 R:00 ', 'CAN Status ok'];
    if (/^E[01]$/.test(c)) { this.cfg.echo = c[1] === '1'; return ['OK']; }
    if (/^L[01]$/.test(c)) { this.cfg.lf = c[1] === '1'; return ['OK']; }
    if (/^S[01]$/.test(c)) { this.cfg.spaces = c[1] === '1'; return ['OK']; }
    if (/^H[01]$/.test(c)) { this.cfg.headers = c[1] === '1'; return ['OK']; }
    if (/^AT[012]$/.test(c) || /^ST[0-9A-F]{2}$/.test(c) || /^CAF[01]$/.test(c) || /^CFC[01]$/.test(c) || /^SH[0-9A-F]{3,8}$/.test(c) || c === 'D' || c === 'PC') return ['OK'];
    if (/^SP[0-9A-C]$/.test(c) || /^SPA[0-9A-C]$/.test(c)) { this.cfg.sp = c.slice(-1); this.connectedProtocol = null; return ['OK']; }
    if (c === 'DP') {
      const p = this.connectedProtocol;
      if (!p) return [this.cfg.sp === '0' ? 'AUTO' : DESC[this.cfg.sp] || PROTOCOLS[this.cfg.sp]];
      return [(this.cfg.sp === '0' ? 'AUTO, ' : '') + (DESC[p] || p)];
    }
    if (c === 'DPN') { const p = this.connectedProtocol || this.cfg.sp; return [(this.cfg.sp === '0' ? 'A' : '') + p]; }
    return ['?'];
  }

  _obd(req) {
    const v = this.veh;
    const lines = [];
    if (!this.connectedProtocol) {
      if (this.cfg.sp === '0') lines.push('SEARCHING...');
      if (!v.connected) { lines.push(this.ad.noVehicleError || 'UNABLE TO CONNECT'); return lines; }
      if (this.cfg.sp !== '0' && this.cfg.sp !== v.protocol) { lines.push(['6', '7', '8', '9'].includes(this.cfg.sp) ? 'CAN ERROR' : 'BUS INIT: ...ERROR'); return lines; }
      this.connectedProtocol = v.protocol;
    }
    if (this.ad.forceError) { lines.push(this.ad.forceError); return lines; }
    const responses = [];
    for (const [addr, ecu] of Object.entries(v.ecus)) {
      const payload = this._ecuAnswer(ecu, req);
      if (payload) responses.push([addr, payload, ecu]);
    }
    if (!responses.length) { lines.push('NO DATA'); return lines; }
    for (const [addr, payload, ecu] of responses) lines.push(...this._format(addr, payload, req, ecu));
    return lines;
  }

  _ecuAnswer(ecu, req) {
    const [mode, pid, frame] = req;
    const pids = ecu.pids || {};
    const d = ecu.dtcs || {};
    const dtcPayload = (m, list = []) => {
      const b = list.flatMap(encodeDtc);
      return this._isCan() ? [m, list.length, ...b] : [m, ...b];
    };
    switch (mode) {
      case 0x01: {
        const set = new Set(Object.keys(pids).map(Number));
        if (ecu.autoStatus !== false) set.add(0x01);
        if (SUPPORT_BASES.includes(pid)) {
          if (pid !== 0 && ![...set].some((p) => p > pid)) return null;
          return [0x41, pid, ...bitmap(pid, set)];
        }
        if (pid === 0x01 && !pids[0x01] && ecu.autoStatus !== false) {
          const n = (d.stored || []).length;
          return [0x41, 0x01, (ecu.mil ? 0x80 : 0) | n, 0x07, 0x65, 0x00];
        }
        const val = pids[pid];
        if (!val) return null;
        return [0x41, pid, ...(typeof val === 'function' ? val() : val)];
      }
      case 0x02: {
        const ff = ecu.freeze;
        if (!ff) return pid === 0x00 ? null : null;
        const set = new Set([0x02, ...Object.keys(ff.pids || {}).map(Number)]);
        if (pid === 0x00) return [0x42, 0x00, frame ?? 0, ...bitmap(0, set)];
        if (SUPPORT_BASES.includes(pid)) return [...set].some((p) => p > pid) ? [0x42, pid, frame ?? 0, ...bitmap(pid, set)] : null;
        if (pid === 0x02) return [0x42, 0x02, frame ?? 0, ...encodeDtc(ff.dtc)];
        const val = ff.pids?.[pid];
        return val ? [0x42, pid, frame ?? 0, ...val] : null;
      }
      case 0x03: return d.stored === undefined && ecu.noMode03 ? null : dtcPayload(0x43, d.stored);
      case 0x07: return ecu.noMode07 ? null : dtcPayload(0x47, d.pending);
      case 0x0a: return ecu.noMode0A ? null : dtcPayload(0x4a, d.permanent);
      case 0x04: this.cleared = true; return [0x44];
      case 0x06: {
        const tests = ecu.mode06 || [];
        if (!tests.length) return null;
        const mids = new Set(tests.map((t) => t.mid));
        if (SUPPORT_BASES.includes(pid)) return [...mids].some((m) => m > pid) ? [0x46, pid, ...bitmap(pid, mids)] : null;
        const sel = tests.filter((t) => t.mid === pid);
        if (!sel.length) return null;
        const w = (x) => [(x >> 8) & 0xff, x & 0xff];
        return [0x46, ...sel.flatMap((t) => [t.mid, t.tid, t.uas, ...w(t.val), ...w(t.min), ...w(t.max)])];
      }
      case 0x09: {
        const i = ecu.mode09;
        if (!i) return null;
        const set = new Set();
        if (i.vin) set.add(0x02);
        if (i.calid) set.add(0x04);
        if (i.cvn) set.add(0x06);
        if (i.name) set.add(0x0a);
        const asc = (s, n) => [...s.padEnd(n, '\0').slice(0, n)].map((c) => c.charCodeAt(0));
        if (pid === 0x00) return [0x49, 0x00, ...(this._isCan() ? [] : [0x01]), ...bitmap(0, set)];
        if (pid === 0x02 && i.vin) return [0x49, 0x02, 0x01, ...asc(i.vin, 17)];
        if (pid === 0x04 && i.calid) return [0x49, 0x04, i.calid.length, ...i.calid.flatMap((c) => asc(c, 16))];
        if (pid === 0x06 && i.cvn) return [0x49, 0x06, i.cvn.length, ...i.cvn.flatMap(hexToBytes)];
        if (pid === 0x0a && i.name) return [0x49, 0x0a, 0x01, ...asc(i.name, 20)];
        return null;
      }
      default:
        return this._isCan() ? [0x7f, mode, 0x11] : null;
    }
  }

  _isCan() { return ['6', '7', '8', '9'].includes(this.veh.protocol); }

  _format(addr, payload, req, ecu) {
    const sp = this.cfg.spaces ? ' ' : '';
    const hx = (arr) => arr.map(byteHex).join(sp);
    const H = this.cfg.headers;
    if (this._isCan()) {
      const pad = (a) => { while (a.length < 8) a.push(this.ad.padByte ?? 0x00); return a; };
      const frames = [];
      if (payload.length <= 7) frames.push(pad([payload.length, ...payload]));
      else {
        frames.push([0x10 | ((payload.length >> 8) & 0x0f), payload.length & 0xff, ...payload.slice(0, 6)]);
        let seq = 1;
        for (let i = 6; i < payload.length; i += 7) { frames.push(pad([0x20 | (seq & 0x0f), ...payload.slice(i, i + 7)])); seq++; }
        if (ecu.dropConsecutive) frames.splice(2, 1);
      }
      if (H) return frames.map((f) => addr + sp + hx(f));
      if (frames.length === 1) return [hx(payload)];
      // ATH0 multi-quadro: comprimento + segmentos numerados.
      const out = [payload.length.toString(16).toUpperCase().padStart(3, '0')];
      let idx = 0;
      out.push(`0:${sp}${hx(payload.slice(0, 6))}`);
      for (let i = 6; i < payload.length; i += 7) out.push(`${(++idx & 0x0f).toString(16).toUpperCase()}:${sp}${hx(payload.slice(i, i + 7))}`);
      return out;
    }
    // Protocolos legados: dividir respostas longas em várias mensagens de até 7 bytes de dados.
    const hdr = [0x48, 0x6b, parseInt(addr, 16)];
    const msgs = [];
    const mode = payload[0];
    if ((mode === 0x43 || mode === 0x47 || mode === 0x4a) && payload.length > 1) {
      const codes = payload.slice(1);
      for (let i = 0; i < Math.max(codes.length, 1); i += 6) { const c = codes.slice(i, i + 6); while (c.length < 6) c.push(0); msgs.push([mode, ...c]); }
    } else if (mode === 0x49 && payload[1] === 0x02) {
      const vin = payload.slice(3); const padded = [0, 0, 0, ...vin];
      for (let s = 0; s < 5; s++) msgs.push([0x49, 0x02, s + 1, ...padded.slice(s * 4, s * 4 + 4)]);
    } else msgs.push(payload);
    return msgs.map((m) => {
      const all = [...hdr, ...m];
      const cs = all.reduce((a, b) => (a + b) & 0xff, 0);
      return H ? hx([...all, cs]) : hx(m);
    });
  }
}

/** Codificadores de valores físicos → bytes, inverso das fórmulas SAE J1979. */
export const enc = {
  rpm: (v) => { const x = Math.round(v * 4); return [x >> 8, x & 0xff]; },
  temp: (c) => [Math.round(c + 40)],
  pct: (p) => [Math.round((p * 255) / 100)],
  trim: (p) => [Math.max(0, Math.min(255, Math.round((p * 128) / 100 + 128)))],
  kpa: (k) => [Math.round(k)],
  speed: (k) => [Math.round(k)],
  volts: (v) => { const x = Math.round(v * 1000); return [x >> 8, x & 0xff]; },
  maf: (g) => { const x = Math.round(g * 100); return [x >> 8, x & 0xff]; },
  timing: (deg) => [Math.round((deg + 64) * 2)],
  u16: (x) => [(x >> 8) & 0xff, x & 0xff],
  railKpa: (k) => { const x = Math.round(k / 10); return [x >> 8, x & 0xff]; },
  o2: (v, trimPct = null) => [Math.round(v * 200), trimPct === null ? 0xff : Math.round((trimPct * 128) / 100 + 128)],
  monitor: ({ mil = false, count = 0 }) => [(mil ? 0x80 : 0) | count, 0x07, 0x65, 0x00],
  fuelType: (n) => [n],
  fuelSys: (a, b = 0) => [a, b],
};
