// Transportes Node.js: TCP (adaptadores Wi-Fi) e serial (USB / Bluetooth SPP via /dev/rfcomm*,
// /dev/cu.*, COMx). Sem dependências nativas obrigatórias; usa `serialport` se instalado.
import net from 'node:net';
import fs from 'node:fs';
import tty from 'node:tty';
import { spawnSync } from 'node:child_process';
import { Emitter } from '../util.js';

export class TcpTransport extends Emitter {
  constructor({ host = '192.168.0.10', port = 35000, connectTimeout = 5000 } = {}) { super(); Object.assign(this, { host, port, connectTimeout }); this.kind = 'tcp'; this.label = `TCP ${host}:${port}`; }
  open() {
    return new Promise((resolve, reject) => {
      const s = net.createConnection({ host: this.host, port: this.port });
      const t = setTimeout(() => { s.destroy(); reject(new Error(`Tempo esgotado ao conectar em ${this.host}:${this.port}`)); }, this.connectTimeout);
      s.setNoDelay(true);
      s.on('connect', () => { clearTimeout(t); this.sock = s; resolve(true); });
      s.on('data', (b) => this.emit('data', b.toString('latin1')));
      s.on('error', (e) => { clearTimeout(t); if (!this.sock) reject(e); else this.emit('error', e); });
      s.on('close', () => this._closed());
    });
  }
  write(str) { this.sock.write(Buffer.from(str, 'latin1')); }
  _closed() { if (this._isClosed) return; this._isClosed = true; this.emit('close'); }
  async close() { this.sock?.destroy(); this._closed(); }
}

export class SerialTransport extends Emitter {
  constructor({ path, baudRate = 38400 } = {}) { super(); Object.assign(this, { path, baudRate }); this.kind = 'serial'; this.label = `Serial ${path}`; }
  async open() {
    try {
      const mod = await import('serialport');
      return await new Promise((resolve, reject) => {
        const p = new mod.SerialPort({ path: this.path, baudRate: this.baudRate, autoOpen: false });
        p.open((e) => { if (e) return reject(e); this.sp = p; this.driver = 'serialport'; resolve(true); });
        p.on('data', (b) => this.emit('data', b.toString('latin1')));
        p.on('close', () => this._closed());
        p.on('error', (e) => this.emit('error', e));
      });
    } catch (e) {
      if (e.code !== 'ERR_MODULE_NOT_FOUND' && !/Cannot find (module|package)/.test(e.message)) throw e;
    }
    if (process.platform === 'win32') {
      const com = this.path.replace(/^\\\\\.\\/, '');
      spawnSync('mode', [com, `BAUD=${this.baudRate}`, 'PARITY=n', 'DATA=8', 'STOP=1'], { shell: true });
      this.fd = fs.openSync(`\\\\.\\${com}`, 'r+');
    } else {
      this.fd = fs.openSync(this.path, fs.constants.O_RDWR | fs.constants.O_NOCTTY | fs.constants.O_NONBLOCK);
      const r = spawnSync('stty', [process.platform === 'darwin' ? '-f' : '-F', this.path, String(this.baudRate), 'raw', '-echo', '-echoe', '-echok', 'cs8', '-cstopb', '-parenb', 'clocal'], { encoding: 'utf8' });
      if (r.status !== 0) this.emit('warn', `stty falhou (${(r.stderr || '').trim()}); prosseguindo com configuração atual`);
    }
    this.driver = 'fs';
    const stream = tty.isatty(this.fd) ? new tty.ReadStream(this.fd) : fs.createReadStream(null, { fd: this.fd, autoClose: false, highWaterMark: 64 });
    this.rs = stream;
    stream.on('data', (b) => this.emit('data', Buffer.from(b).toString('latin1')));
    stream.on('error', (e) => { if (e.code !== 'EAGAIN') { this.emit('error', e); this._closed(); } });
    stream.on('close', () => this._closed());
    return true;
  }
  write(str) {
    const b = Buffer.from(str, 'latin1');
    if (this.sp) return this.sp.write(b);
    fs.write(this.fd, b, (e) => { if (e) { this.emit('error', e); this._closed(); } });
  }
  _closed() { if (this._isClosed) return; this._isClosed = true; this.emit('close'); }
  async close() {
    if (this.sp) { await new Promise((r) => this.sp.close(() => r())); return this._closed(); }
    try { this.rs?.destroy(); } catch {} try { fs.closeSync(this.fd); } catch {}
    this._closed();
  }
}

/** Lista portas candidatas (sem dependências). */
export function listSerialCandidates() {
  if (process.platform === 'win32') {
    const r = spawnSync('powershell', ['-NoProfile', '-Command', '[System.IO.Ports.SerialPort]::GetPortNames()'], { encoding: 'utf8' });
    return (r.stdout || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  }
  const dir = '/dev';
  try {
    return fs.readdirSync(dir).filter((f) => /^(rfcomm\d+|ttyUSB\d+|ttyACM\d+|cu\..+|tty\.(usb|OBD|Bluetooth).*)$/i.test(f)).map((f) => `${dir}/${f}`);
  } catch { return []; }
}
