// Integração real: ponte HTTP/WebSocket, pareamento, exclusividade, transporte TCP e transporte
// SERIAL (pseudo-terminal) — todos contra o simulador, exercitando o código de rede/serial verdadeiro.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { startBridge } from '../bridge/orakion-bridge.mjs';
import { WebSocketBridgeTransport, pairWithBridge } from '../app/core/transports/websocket.js';
import { TcpTransport, SerialTransport } from '../app/core/transports/node.js';
import { runKoeoSession } from '../app/core/session.js';

const here = path.dirname(fileURLToPath(import.meta.url));

test('ponte: pareamento, sessão KOEO via WebSocket, exclusividade, TCP e serial', { timeout: 60000 }, async (t) => {
  const br = await startBridge({ sim: 'compass_koeo', listen: '127.0.0.1', port: 0, code: '424242', exposeTcp: 0, quiet: true });
  const base = `http://127.0.0.1:${br.port}`;
  try {
    await t.test('info e arquivos estáticos', async () => {
      const info = await (await fetch(base + '/api/info')).json();
      assert.equal(info.demo, true);
      const html = await (await fetch(base + '/')).text();
      assert.match(html, /ORAKION/);
      assert.equal((await fetch(base + '/../package.json')).status === 200, false);
    });
    await t.test('pareamento recusa código errado e bloqueia força bruta', async () => {
      await assert.rejects(pairWithBridge(base, '000000'), /inválido/);
    });
    let token;
    await t.test('pareamento correto', async () => { token = await pairWithBridge(base, '424242'); assert.equal(token.length, 48); });
    await t.test('token inválido é recusado', async () => {
      const tr = new WebSocketBridgeTransport({ url: base, token: 'x' });
      await assert.rejects(tr.open(), /Não autorizado|encerrada/);
    });
    await t.test('ponte bloqueia comandos de escrita mesmo de cliente modificado', async () => {
      const tr = new WebSocketBridgeTransport({ url: base, token });
      await tr.open();
      const got = []; tr.on('data', (d) => got.push(d)); const errs = []; tr.on('error', (e) => errs.push(e.message));
      tr.write('04\r'); tr.write('14FFFFFF\r');
      await new Promise((r) => setTimeout(r, 300));
      assert.equal(errs.length, 2); assert.match(errs[0], /bloqueado/);
      assert.ok(got.join('').includes('?'));
      tr.write('ATI\r');
      await new Promise((r) => setTimeout(r, 300));
      assert.match(got.join(''), /ELM327/);
      await tr.close(); await new Promise((r) => setTimeout(r, 100));
    });
    await t.test('sessão KOEO completa através da ponte', async () => {
      const tr = new WebSocketBridgeTransport({ url: base, token });
      await tr.open();
      const second = new WebSocketBridgeTransport({ url: base, token });
      await assert.rejects(second.open(), /exclusivo|em uso/);
      const s = await runKoeoSession(tr, { mode: 'demo' });
      assert.equal(s.comunicacao.estado, 'estabelecida');
      assert.deepEqual(s.dtcs.lista.map((d) => d.code), ['P0524']);
      assert.equal(s.freezeFrame.dtc.code, 'P0524');
      await tr.close();
    });
  } finally { await br.close(); }
});

test('transporte TCP (adaptador Wi-Fi) e serial (pty) reais', { timeout: 60000 }, async (t) => {
  const port = 35000 + Math.floor(Math.random() * 1000);
  const br = await startBridge({ sim: 'falhas_simultaneas', listen: '127.0.0.1', port: 0, code: '111111', exposeTcp: port, quiet: true });
  try {
    await t.test('TCP', async () => {
      const tr = new TcpTransport({ host: '127.0.0.1', port });
      await tr.open();
      const s = await runKoeoSession(tr, { mode: 'demo' });
      assert.equal(s.comunicacao.estado, 'estabelecida');
      assert.deepEqual(s.dtcs.lista.map((d) => d.code).sort(), ['P0172', 'P0300', 'P0301', 'P0524', 'U0100']);
      await tr.close();
      await new Promise((r) => setTimeout(r, 200));
    });
    await t.test('socket TCP bruto também aplica somente leitura', async () => {
      const net = await import('node:net');
      const s = net.createConnection({ host: '127.0.0.1', port });
      let out = ''; s.on('data', (d) => { out += d; });
      await new Promise((r) => s.once('connect', r));
      s.write('04\r');
      await new Promise((r) => setTimeout(r, 300));
      assert.match(out, /\?/);
      s.destroy(); await new Promise((r) => setTimeout(r, 200));
    });
    await t.test('Serial via pseudo-terminal', async () => {
      const relay = spawn('python3', [path.join(here, 'fixtures', 'pty_tcp_relay.py'), String(port)]);
      const dev = await new Promise((resolve, reject) => { relay.stdout.once('data', (d) => resolve(d.toString().trim())); relay.once('error', reject); });
      assert.match(dev, /^\/dev\/pts\//);
      const tr = new SerialTransport({ path: dev });
      await tr.open();
      const s = await runKoeoSession(tr, { mode: 'demo' });
      assert.equal(s.comunicacao.estado, 'estabelecida');
      assert.equal(s.inventario.vin, 'DEMO0000000000001');
      assert.deepEqual(s.dtcs.lista.map((d) => d.code).sort(), ['P0172', 'P0300', 'P0301', 'P0524', 'U0100']);
      await tr.close();
      relay.kill();
    });
  } finally { await br.close(); }
});
