// Persistência local (IndexedDB) — equivalente ao SQLite no navegador, offline.
// Bancos SEPARADOS por ambiente: dados demonstrativos nunca se misturam com dados reais.
const STORES = ['cases', 'sessions', 'settings'];

export class Store {
  constructor(env) { this.env = env; this.name = env === 'real' ? 'orakion-real' : 'orakion-demo'; this.db = null; }
  open() {
    if (this.db) return Promise.resolve(this.db);
    return new Promise((resolve, reject) => {
      const r = indexedDB.open(this.name, 1);
      r.onupgradeneeded = () => { for (const s of STORES) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, { keyPath: 'id' }); };
      r.onsuccess = () => { this.db = r.result; resolve(this.db); };
      r.onerror = () => reject(r.error);
    });
  }
  async _tx(store, mode, fn) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(store, mode); const os = tx.objectStore(store);
      const req = fn(os);
      tx.oncomplete = () => resolve(req?.result); tx.onerror = () => reject(tx.error);
    });
  }
  put(store, obj) {
    if (store === 'sessions' && obj.ambiente && obj.ambiente !== this.env) throw new Error(`Sessão do ambiente "${obj.ambiente}" não pode ser gravada no banco "${this.env}"`);
    return this._tx(store, 'readwrite', (os) => os.put(obj));
  }
  get(store, id) { return this._tx(store, 'readonly', (os) => os.get(id)); }
  all(store) { return this._tx(store, 'readonly', (os) => os.getAll()); }
  del(store, id) { return this._tx(store, 'readwrite', (os) => os.delete(id)); }
  async exportAll() { const o = { formato: 'orakion-backup-1', ambiente: this.env, exportadoEm: new Date().toISOString() }; for (const s of STORES) o[s] = await this.all(s); return o; }
  async importAll(data) {
    if (data.formato !== 'orakion-backup-1') throw new Error('Arquivo de backup não reconhecido');
    if (data.ambiente !== this.env) throw new Error(`Backup do ambiente "${data.ambiente}" não pode ser importado no ambiente "${this.env}"`);
    for (const s of STORES) for (const o of data[s] || []) await this.put(s, o);
  }
  async clear() { for (const s of STORES) await this._tx(s, 'readwrite', (os) => os.clear()); }
}
