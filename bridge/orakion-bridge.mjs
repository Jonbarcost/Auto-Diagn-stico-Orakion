#!/usr/bin/env node
// ORAKION — Ponte Universal. Transforma computador (Windows/Linux/macOS) ou Android (Termux/Node)
// em ponte entre o scanner OBD2 e a interface HTML acessada por qualquer navegador da rede local
// (incluindo iPhone/iPad). Funciona sem internet.
//
// Uso:
//   node bridge/orakion-bridge.mjs --serial /dev/rfcomm0        (Linux, ELM327 Bluetooth SPP)
//   node bridge/orakion-bridge.mjs --serial COM5                 (Windows, porta COM do Bluetooth/USB)
//   node bridge/orakion-bridge.mjs --tcp 192.168.0.10:35000      (ELM327 Wi-Fi)
//   node bridge/orakion-bridge.mjs --sim compass_koeo            (simulador — DEMONSTRAÇÃO)
// Opções: --listen 0.0.0.0 --port 8327 --tls-cert cert.pem --tls-key key.pem --code 123456
//         --expose-tcp 35000 (expõe o dispositivo como socket TCP bruto, p/ testes e apps de terceiros)
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { acceptUpgrade } from './ws.js';
import { TcpTransport, SerialTransport, listSerialCandidates } from '../app/core/transports/node.js';
import { SimTransport } from '../app/core/sim/elm327-sim.js';
import { getScenario } from '../app/core/sim/scenarios.js';
import { checkReadOnly } from '../app/core/elm327.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'app');
const VERSION = '0.1.0';

/**
 * Defesa em profundidade: a ponte também aplica a política somente-leitura, para que um cliente
 * modificado ou o socket TCP bruto não consigam enviar comandos de escrita/apagamento.
 * Retorna { forward: string, blocked: string[] }.
 */
export function filterOutgoing(state, chunk) {
  state.buf = (state.buf || '') + chunk;
  let forward = ''; const blocked = [];
  let i;
  while ((i = state.buf.search(/[\r\n]/)) >= 0) {
    const line = state.buf.slice(0, i); const sep = state.buf[i];
    state.buf = state.buf.slice(i + 1);
    const cmd = line.replace(/\s+/g, '');
    if (!cmd) { if (sep === '\r') forward += '\r'; continue; }
    const chk = checkReadOnly(cmd);
    if (chk.allowed) forward += line + '\r'; else blocked.push(cmd);
  }
  if (state.buf.length > 256) state.buf = '';
  return { forward, blocked };
}

export function parseArgs(argv) {
  const a = { listen: '0.0.0.0', port: 8327 };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i]; const v = argv[i + 1];
    const take = () => { i++; return v; };
    if (k === '--serial') a.serial = take();
    else if (k === '--baud') a.baud = +take();
    else if (k === '--tcp') a.tcp = take();
    else if (k === '--sim') a.sim = v && !v.startsWith('--') ? take() : 'compass_koeo';
    else if (k === '--listen') a.listen = take();
    else if (k === '--port') a.port = +take();
    else if (k === '--tls-cert') a.cert = take();
    else if (k === '--tls-key') a.key = take();
    else if (k === '--code') a.code = take();
    else if (k === '--expose-tcp') a.exposeTcp = +take();
    else if (k === '--list') a.list = true;
    else if (k === '--quiet') a.quiet = true;
  }
  return a;
}

function deviceFactory(a) {
  if (a.sim) return { label: `SIMULADOR (${a.sim}) — DEMONSTRAÇÃO`, demo: true, make: () => new SimTransport(getScenario(a.sim)) };
  if (a.tcp) { const [host, port] = a.tcp.split(':'); return { label: `Wi-Fi TCP ${host}:${port || 35000}`, make: () => new TcpTransport({ host, port: +(port || 35000) }) }; }
  if (a.serial) return { label: `Serial ${a.serial}`, make: () => new SerialTransport({ path: a.serial, baudRate: a.baud || 38400 }) };
  return null;
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8' };

export function startBridge(a) {
  const dev = deviceFactory(a);
  if (!dev) throw new Error('Informe --serial, --tcp ou --sim');
  const log = (...m) => { if (!a.quiet) console.log(new Date().toISOString(), ...m); };
  const code = a.code || String(crypto.randomInt(0, 1e6)).padStart(6, '0');
  const tokens = new Map(); // token -> expiração
  const fails = { n: 0, until: 0 };
  let owner = null; // conexão com controle exclusivo
  let transport = null;

  async function openDevice() {
    if (transport && !transport._isClosed) return transport;
    transport = dev.make();
    await transport.open();
    transport.on('close', () => { log('Dispositivo encerrado'); owner?.send(JSON.stringify({ t: 'device_closed' })); transport = null; });
    transport.on('data', (d) => owner?.send(JSON.stringify({ t: 'r', d })));
    transport.on('data', (d) => rawClient?.write(Buffer.from(d, 'latin1')));
    log('Dispositivo aberto:', dev.label);
    return transport;
  }

  const handler = (req, res) => {
    const u = new URL(req.url, 'http://x');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    if (u.pathname === '/api/info') {
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ name: 'ORAKION Bridge', version: VERSION, device: dev.label, demo: !!dev.demo, tls: !!(a.cert && a.key), busy: !!owner }));
    }
    if (u.pathname === '/api/pair' && req.method === 'POST') {
      let body = '';
      req.on('data', (c) => { body += c; if (body.length > 1000) req.destroy(); });
      req.on('end', () => {
        const now = Date.now();
        if (now < fails.until) { res.writeHead(429, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ error: 'Muitas tentativas. Aguarde 60 s.' })); }
        let c = ''; try { c = String(JSON.parse(body).code || ''); } catch {}
        const ok = c.length === code.length && crypto.timingSafeEqual(Buffer.from(c), Buffer.from(code));
        if (!ok) { if (++fails.n >= 5) { fails.until = now + 60000; fails.n = 0; } res.writeHead(403, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ error: 'Código de pareamento inválido' })); }
        fails.n = 0;
        const token = crypto.randomBytes(24).toString('hex');
        tokens.set(token, now + 12 * 3600e3);
        log('Cliente pareado:', req.socket.remoteAddress);
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ token, expiresInHours: 12 }));
      });
      return;
    }
    // Arquivos estáticos (interface PWA)
    let p = decodeURIComponent(u.pathname);
    if (p === '/') p = '/index.html';
    const file = path.resolve(ROOT, '.' + p);
    if (!file.startsWith(ROOT + path.sep)) { res.writeHead(403); return res.end(); }
    fs.stat(file, (e, st) => {
      if (e || !st.isFile()) { res.writeHead(404); return res.end('Não encontrado'); }
      res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' });
      fs.createReadStream(file).pipe(res);
    });
  };

  const server = a.cert && a.key ? https.createServer({ cert: fs.readFileSync(a.cert), key: fs.readFileSync(a.key) }, handler) : http.createServer(handler);
  server.on('upgrade', (req, socket) => {
    if (new URL(req.url, 'http://x').pathname !== '/ws') return socket.destroy();
    const ws = acceptUpgrade(req, socket);
    if (!ws) return;
    let authed = false;
    const wsFilter = {};
    const timer = setTimeout(() => { if (!authed) ws.close(1008); }, 5000);
    ws.on('message', async (raw) => {
      let m; try { m = JSON.parse(raw); } catch { return; }
      if (!authed) {
        const exp = tokens.get(m.token);
        if (m.t !== 'hello' || !exp || exp < Date.now()) { ws.send(JSON.stringify({ t: 'error', msg: 'Não autorizado: pareie novamente' })); return ws.close(1008); }
        if (owner && owner.open) { ws.send(JSON.stringify({ t: 'error', msg: 'Sessão OBD em uso por outro cliente (controle exclusivo)' })); return ws.close(1013); }
        if (rawClient) { ws.send(JSON.stringify({ t: 'error', msg: 'Dispositivo em uso pelo socket TCP bruto' })); return ws.close(1013); }
        authed = true; clearTimeout(timer); owner = ws;
        try { await openDevice(); } catch (e) { ws.send(JSON.stringify({ t: 'error', msg: 'Falha ao abrir dispositivo: ' + e.message })); owner = null; return ws.close(1011); }
        ws.send(JSON.stringify({ t: 'ready', device: dev.label, demo: !!dev.demo, exclusive: true }));
        log('Sessão exclusiva iniciada por', socket.remoteAddress);
        return;
      }
      if (m.t === 'w' && typeof m.d === 'string' && m.d.length < 512) {
        const f = filterOutgoing(wsFilter, m.d);
        for (const b of f.blocked) { log('BLOQUEADO (somente leitura):', b); ws.send(JSON.stringify({ t: 'r', d: '?\r\r>' })); ws.send(JSON.stringify({ t: 'error', msg: `Comando ${b} bloqueado pela ponte (somente leitura)` })); }
        try { if (f.forward) transport?.write(f.forward); } catch (e) { ws.send(JSON.stringify({ t: 'error', msg: e.message })); }
      }
    });
    ws.on('close', () => { if (owner === ws) { owner = null; log('Sessão exclusiva encerrada'); } });
  });

  // Socket TCP bruto opcional (emula adaptador Wi-Fi; útil para testes e outros apps). Somente localhost por padrão.
  let rawClient = null; let rawServer = null;
  if (a.exposeTcp) {
    rawServer = net.createServer(async (sock) => {
      if (rawClient || owner) { sock.end('BUSY\r>'); return; }
      rawClient = sock;
      try { await openDevice(); } catch (e) { sock.end(); rawClient = null; return; }
      const tf = {};
      sock.on('data', (b) => { const f = filterOutgoing(tf, b.toString('latin1')); for (const x of f.blocked) { log('BLOQUEADO (somente leitura):', x); sock.write('?\r\r>'); } if (f.forward) transport?.write(f.forward); });
      sock.on('close', () => { rawClient = null; });
      sock.on('error', () => {});
    });
    rawServer.listen(a.exposeTcp, '127.0.0.1');
  }

  return new Promise((resolve) => {
    server.listen(a.port, a.listen, () => {
      const proto = a.cert ? 'https' : 'http';
      const addrs = Object.values(os.networkInterfaces()).flat().filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => `${proto}://${i.address}:${server.address().port}/`);
      log(`ORAKION Bridge ${VERSION} — dispositivo: ${dev.label}`);
      log(`Interface: ${proto}://localhost:${server.address().port}/  ${addrs.join('  ')}`);
      log(`CÓDIGO DE PAREAMENTO: ${code}`);
      if (!a.cert) log('Aviso: sem TLS a comunicação na rede local é autenticada, mas NÃO cifrada. Use --tls-cert/--tls-key para cifrar.');
      resolve({ server, rawServer, code, port: server.address().port, close: async () => { await transport?.close(); rawServer?.close(); server.close(); } });
    });
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const a = parseArgs(process.argv.slice(2));
  if (a.list) { console.log('Portas seriais candidatas:', listSerialCandidates().join(', ') || 'nenhuma'); process.exit(0); }
  startBridge(a).catch((e) => { console.error('Erro:', e.message); process.exit(1); });
}
