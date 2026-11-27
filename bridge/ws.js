// Servidor WebSocket mínimo (RFC 6455), somente frames de texto, sem dependências.
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

export function acceptUpgrade(req, socket, { maxPayload = 1 << 20 } = {}) {
  const key = req.headers['sec-websocket-key'];
  if (!key || req.headers.upgrade?.toLowerCase() !== 'websocket') { socket.destroy(); return null; }
  const accept = crypto.createHash('sha1').update(key + GUID).digest('base64');
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  return new WsConn(socket, maxPayload);
}

class WsConn extends EventEmitter {
  constructor(socket, maxPayload) {
    super();
    this.s = socket; this.buf = Buffer.alloc(0); this.max = maxPayload; this.open = true; this.frag = [];
    socket.setNoDelay?.(true);
    socket.on('data', (d) => { this.buf = Buffer.concat([this.buf, d]); this._parse(); });
    socket.on('close', () => this._end());
    socket.on('error', () => this._end());
  }
  _end() { if (!this.open) return; this.open = false; this.emit('close'); }
  _parse() {
    for (;;) {
      if (this.buf.length < 2) return;
      const b0 = this.buf[0], b1 = this.buf[1];
      const fin = !!(b0 & 0x80), op = b0 & 0x0f, masked = !!(b1 & 0x80);
      let len = b1 & 0x7f, off = 2;
      if (len === 126) { if (this.buf.length < 4) return; len = this.buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (this.buf.length < 10) return; const hi = this.buf.readUInt32BE(2); len = hi * 2 ** 32 + this.buf.readUInt32BE(6); off = 10; }
      if (len > this.max) { this.close(1009); return; }
      if (!masked) { this.close(1002); return; }
      if (this.buf.length < off + 4 + len) return;
      const mask = this.buf.subarray(off, off + 4);
      const data = Buffer.from(this.buf.subarray(off + 4, off + 4 + len));
      for (let i = 0; i < data.length; i++) data[i] ^= mask[i & 3];
      this.buf = this.buf.subarray(off + 4 + len);
      if (op === 0x8) { this.close(1000); return; }
      if (op === 0x9) { this._send(0xa, data); continue; }
      if (op === 0xa) continue;
      if (op === 0x1 || op === 0x0) { this.frag.push(data); if (fin) { const msg = Buffer.concat(this.frag).toString('utf8'); this.frag = []; this.emit('message', msg); } }
    }
  }
  _send(op, payload) {
    if (!this.open) return;
    const len = payload.length;
    const head = len < 126 ? Buffer.from([0x80 | op, len]) : len < 65536 ? Buffer.from([0x80 | op, 126, len >> 8, len & 0xff]) : (() => { const h = Buffer.alloc(10); h[0] = 0x80 | op; h[1] = 127; h.writeUInt32BE(Math.floor(len / 2 ** 32), 2); h.writeUInt32BE(len >>> 0, 6); return h; })();
    this.s.write(Buffer.concat([head, payload]));
  }
  send(text) { this._send(0x1, Buffer.from(text, 'utf8')); }
  close(code = 1000) { if (!this.open) return; const b = Buffer.alloc(2); b.writeUInt16BE(code); this._send(0x8, b); this.s.end(); this._end(); }
}
