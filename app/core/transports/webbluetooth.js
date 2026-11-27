// Transporte Bluetooth Low Energy (Web Bluetooth). NÃO funciona com ELM327 Bluetooth Classic (SPP):
// esses aparecem apenas via Web Serial (desktop), porta COM (Windows) ou ponte ORAKION.
import { Emitter, sleep } from '../util.js';

// Pares serviço/característica usados por adaptadores BLE OBD comuns (lista não exaustiva).
export const KNOWN_BLE = [
  { service: '0000fff0-0000-1000-8000-00805f9b34fb', write: '0000fff2-0000-1000-8000-00805f9b34fb', notify: '0000fff1-0000-1000-8000-00805f9b34fb' },
  { service: '0000ffe0-0000-1000-8000-00805f9b34fb', write: '0000ffe1-0000-1000-8000-00805f9b34fb', notify: '0000ffe1-0000-1000-8000-00805f9b34fb' },
  { service: '000018f0-0000-1000-8000-00805f9b34fb', write: '00002af1-0000-1000-8000-00805f9b34fb', notify: '00002af0-0000-1000-8000-00805f9b34fb' },
  { service: 'e7810a71-73ae-499d-8c15-faa9aef0c3f2', write: 'bef8d6c9-9c21-4c9e-b632-bd58c1009f9f', notify: 'bef8d6c9-9c21-4c9e-b632-bd58c1009f9f' },
];

export class WebBluetoothTransport extends Emitter {
  static available() { return typeof navigator !== 'undefined' && 'bluetooth' in navigator; }
  constructor() { super(); this.kind = 'ble'; this.mtu = 20; }
  async open() {
    this.device = await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: KNOWN_BLE.map((k) => k.service) });
    this.device.addEventListener('gattserverdisconnected', () => this._closed());
    const server = await this.device.gatt.connect();
    let found = null;
    const services = await server.getPrimaryServices().catch(() => []);
    this.discovered = [];
    for (const svc of services) {
      const chars = await svc.getCharacteristics().catch(() => []);
      this.discovered.push({ service: svc.uuid, chars: chars.map((c) => ({ uuid: c.uuid, props: Object.keys(c.properties.toJSON?.() || {}).filter((k) => c.properties[k]) })) });
      const known = KNOWN_BLE.find((k) => k.service === svc.uuid);
      const w = chars.find((c) => (known ? c.uuid === known.write : (c.properties.write || c.properties.writeWithoutResponse)));
      const n = chars.find((c) => (known ? c.uuid === known.notify : (c.properties.notify || c.properties.indicate)));
      if (w && n) { found = { w, n, service: svc.uuid }; if (known) break; }
    }
    if (!found) throw new Error('Nenhuma característica GATT de escrita+notificação encontrada. Serviços descobertos: ' + JSON.stringify(this.discovered));
    this.wChar = found.w; this.nChar = found.n;
    this.label = `BLE ${this.device.name || this.device.id} (${found.service})`;
    const dec = new TextDecoder('latin1');
    this.nChar.addEventListener('characteristicvaluechanged', (ev) => this.emit('data', dec.decode(ev.target.value)));
    await this.nChar.startNotifications();
    this._q = Promise.resolve();
    return true;
  }
  write(str) {
    const bytes = new Uint8Array([...str].map((c) => c.charCodeAt(0) & 0xff));
    this._q = this._q.then(async () => {
      for (let i = 0; i < bytes.length; i += this.mtu) {
        const chunk = bytes.slice(i, i + this.mtu);
        if (this.wChar.properties.writeWithoutResponse && this.wChar.writeValueWithoutResponse) await this.wChar.writeValueWithoutResponse(chunk);
        else await this.wChar.writeValue(chunk);
        if (bytes.length > this.mtu) await sleep(5);
      }
    }).catch((e) => { this.emit('error', e); });
  }
  _closed() { if (this._isClosed) return; this._isClosed = true; this.emit('close'); }
  async close() { try { this.device?.gatt?.disconnect(); } catch {} this._closed(); }
}
