// Transporte Web Serial (Chrome/Edge desktop; Chrome Android quando disponível).
// Inclui portas USB-serial e, em navegadores que suportam, portas Bluetooth RFCOMM (SPP).
import { Emitter } from '../util.js';

export const SPP_UUID = '00001101-0000-1000-8000-00805f9b34fb';

export class WebSerialTransport extends Emitter {
  static available() { return typeof navigator !== 'undefined' && 'serial' in navigator; }
  constructor({ baudRate = 38400 } = {}) { super(); this.baudRate = baudRate; this.kind = 'webserial'; }
  async open() {
    this.port = await navigator.serial.requestPort({ allowedBluetoothServiceClassIds: [SPP_UUID] }).catch((e) => {
      if (e && e.name === 'TypeError') return navigator.serial.requestPort();
      throw e;
    });
    await this.port.open({ baudRate: this.baudRate, dataBits: 8, stopBits: 1, parity: 'none', flowControl: 'none' });
    const info = this.port.getInfo?.() || {};
    this.label = info.bluetoothServiceClassId ? 'Bluetooth SPP (Web Serial)' : info.usbVendorId ? `USB ${info.usbVendorId.toString(16)}:${(info.usbProductId || 0).toString(16)}` : 'Porta serial';
    this.writer = this.port.writable.getWriter();
    this._reading = true;
    this._loop();
    navigator.serial.addEventListener?.('disconnect', (ev) => { if (ev.target === this.port) this._closed(); });
    return true;
  }
  async _loop() {
    const dec = new TextDecoder('latin1');
    while (this._reading && this.port?.readable) {
      this.reader = this.port.readable.getReader();
      try {
        for (;;) { const { value, done } = await this.reader.read(); if (done) break; if (value) this.emit('data', dec.decode(value)); }
      } catch (e) { this.emit('error', e); break; } finally { try { this.reader.releaseLock(); } catch {} }
    }
    this._closed();
  }
  _closed() { if (this._isClosed) return; this._isClosed = true; this._reading = false; this.emit('close'); }
  write(str) { const b = new Uint8Array([...str].map((c) => c.charCodeAt(0) & 0xff)); this.writer.write(b).catch((e) => { this.emit('error', e); this._closed(); }); }
  async close() { this._reading = false; try { await this.reader?.cancel(); } catch {} try { this.writer?.releaseLock(); } catch {} try { await this.port?.close(); } catch {} this._closed(); }
}
