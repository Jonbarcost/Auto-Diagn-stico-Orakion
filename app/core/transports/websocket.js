// Transporte via Ponte Universal ORAKION (WebSocket). Usado por iOS/iPadOS e qualquer navegador
// sem acesso direto ao hardware. A ponte mantém controle exclusivo da sessão OBD.
import { Emitter } from '../util.js';

export async function pairWithBridge(baseUrl, code) {
  const r = await fetch(new URL('/api/pair', baseUrl), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: String(code).trim() }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Pareamento recusado (${r.status})`);
  return j.token;
}

export class WebSocketBridgeTransport extends Emitter {
  constructor({ url, token }) { super(); this.url = url; this.token = token; this.kind = 'bridge'; }
  open() {
    return new Promise((resolve, reject) => {
      const u = new URL(this.url); u.protocol = u.protocol === 'https:' ? 'wss:' : u.protocol === 'http:' ? 'ws:' : u.protocol; u.pathname = '/ws';
      const ws = new WebSocket(u.toString());
      this.ws = ws;
      let ready = false;
      ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', token: this.token }));
      ws.onmessage = (ev) => {
        let m; try { m = JSON.parse(ev.data); } catch { return; }
        if (m.t === 'ready') { ready = true; this.label = `Ponte ORAKION → ${m.device}`; this.bridgeInfo = m; resolve(true); }
        else if (m.t === 'r') this.emit('data', m.d);
        else if (m.t === 'error') { if (!ready) reject(new Error(m.msg)); else this.emit('error', new Error(m.msg)); }
        else if (m.t === 'device_closed') this._closed();
      };
      ws.onerror = () => { if (!ready) reject(new Error('Falha ao conectar à ponte')); };
      ws.onclose = () => { if (!ready) reject(new Error('Conexão com a ponte encerrada')); this._closed(); };
    });
  }
  write(str) { this.ws.send(JSON.stringify({ t: 'w', d: str })); }
  _closed() { if (this._isClosed) return; this._isClosed = true; this.emit('close'); }
  async close() { try { this.ws?.close(); } catch {} this._closed(); }
}
