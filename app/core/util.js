// ORAKION AUTO DIAGNOSTIC — utilitários compartilhados (navegador + Node).

export class Emitter {
  constructor() { this._h = new Map(); }
  on(ev, fn) { if (!this._h.has(ev)) this._h.set(ev, new Set()); this._h.get(ev).add(fn); return () => this.off(ev, fn); }
  off(ev, fn) { this._h.get(ev)?.delete(fn); }
  emit(ev, ...a) { for (const fn of [...(this._h.get(ev) || [])]) { try { fn(...a); } catch (e) { console.error(e); } } }
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function hexToBytes(hex) {
  const h = hex.replace(/[^0-9A-Fa-f]/g, '');
  const out = [];
  for (let i = 0; i + 1 < h.length; i += 2) out.push(parseInt(h.slice(i, i + 2), 16));
  return out;
}

export const byteHex = (b) => b.toString(16).toUpperCase().padStart(2, '0');
export const bytesToHex = (arr, sep = ' ') => arr.map(byteHex).join(sep);

export function nowIso() { return new Date().toISOString(); }

export function median(values) {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function uid(prefix = 'id') {
  const r = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${r}`;
}

export function round(v, d = 2) { const f = 10 ** d; return Math.round(v * f) / f; }
