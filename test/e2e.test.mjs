// E2E no navegador real (Chromium/Playwright): PWA servida pela ponte.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { startBridge } from '../bridge/orakion-bridge.mjs';

let chromium;
try { chromium = createRequire(import.meta.url)('playwright').chromium; } catch { /* sem playwright */ }
const SHOTS = process.env.ORAKION_SHOTS;

test('PWA: fluxos completos no navegador', { skip: !chromium && 'playwright indisponível', timeout: 120000 }, async (t) => {
  const br = await startBridge({ sim: 'compass_koeo', listen: '127.0.0.1', port: 0, code: '777777', quiet: true });
  const base = `http://localhost:${br.port}`;
  const browser = await chromium.launch();
  const errors = [];
  try {
    const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1360, height: 900 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    const shot = async (n) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: false }); } };

    await t.test('ambiente real: carrega, sem simulador, recusa ponte simulada', async () => {
      await page.goto(base + '/#overview');
      await page.waitForSelector('h1:has-text("Visão Geral")');
      assert.equal(await page.isHidden('#envbar'), true);
      await page.goto(base + '/#connect');
      assert.equal(await page.locator('#cSim').count(), 0, 'simulador não pode existir no ambiente real');
      await page.fill('#bUrl', base); await page.fill('#bCode', '777777');
      await page.click('#cBridge');
      await page.waitForSelector('#toast.show');
      assert.match(await page.textContent('#toast'), /SIMULADOR/);
      await shot('01-conectar-real');
    });

    await t.test('caso Compass carregado no ambiente real (somente relato)', async () => {
      page.once('dialog', (d) => d.accept());
      await page.goto(base + '/#overview');
      await page.click('#loadCompass');
      await page.waitForSelector('.alert.crit');
      assert.match(await page.textContent('.view'), /Compass Longitude/);
      assert.match(await page.textContent('.alert.crit'), /NÃO rodar/);
      await shot('02-visao-geral-compass');
    });

    await t.test('demonstração: simulador no navegador + sessão KOEO', async () => {
      await page.evaluate(() => localStorage.setItem('orakion.env', 'demo'));
      await page.goto(base + '/#connect'); await page.reload();
      await page.waitForSelector('#envbar:not([hidden])');
      await page.waitForSelector('#simSc option', { state: 'attached' });
      await page.selectOption('#simSc', 'compass_koeo');
      await page.click('#cSim');
      await page.waitForSelector('#disc');
      await page.goto(base + '/#full');
      await page.click('#run');
      await page.waitForFunction(() => window.__orakion.session && !window.__orakion.running, null, { timeout: 60000 });
      await page.waitForSelector('text=Última sessão');
      await shot('03-diagnostico-completo');
      await page.goto(base + '/#dtc');
      assert.match(await page.textContent('.view'), /P0524/);
      assert.match(await page.textContent('.view'), /Pressão do óleo do motor muito baixa/);
      await shot('04-codigos');
      await page.goto(base + '/#lube');
      assert.match(await page.textContent('.view'), /Não Acessível/);
      await page.selectOption('[data-fact="relato.alerta_oleo_tipo"]', 'pressao_vermelho');
      await page.waitForSelector('#toast.show');
      await shot('05-lubrificacao');
      await page.goto(base + '/#hyp');
      const txt = await page.textContent('.view');
      assert.match(txt, /Nenhum diagnóstico confirmado/);
      assert.doesNotMatch(txt, /\d+\s*%\s*de confian/i);
      await shot('06-hipoteses');
      await page.goto(base + '/#modules'); assert.match(await page.textContent('.view'), /Central do kit GNV/);
      await page.goto(base + '/#reports');
      const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#rPdf')]);
      const p = await dl.path(); const head = fs.readFileSync(p).subarray(0, 5).toString();
      assert.equal(head, '%PDF-');
      const [dj] = await Promise.all([page.waitForEvent('download'), page.click('#rJson')]);
      const j = JSON.parse(fs.readFileSync(await dj.path(), 'utf8'));
      assert.equal(j.ambiente, 'demo'); assert.ok(j.dadosBrutos.length > 20);
    });

    await t.test('demonstração: ponte WebSocket com pareamento', async () => {
      await page.goto(base + '/#connect');
      await page.click('#disc');
      await page.fill('#bUrl', base); await page.fill('#bCode', '777777');
      await page.click('#cBridge');
      await page.waitForSelector('#disc');
      assert.match(await page.textContent('#connStatus'), /Ponte ORAKION/);
      await page.goto(base + '/#full'); await page.click('#run');
      await page.waitForFunction(() => window.__orakion.session?.adaptador?.rotulo?.includes('Ponte') && !window.__orakion.running, null, { timeout: 60000 });
      assert.equal(await page.evaluate(() => window.__orakion.session.comunicacao.estado), 'estabelecida');
    });

    await t.test('telemetria e responsividade móvel', async () => {
      await page.goto(base + '/#telemetry');
      await page.click('#tStart');
      await page.waitForFunction(() => Object.keys(window.__orakion.tele.series).length >= 3, null, { timeout: 20000 });
      await page.click('#tStop');
      await shot('07-telemetria');
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(base + '/#overview');
      assert.equal(await page.isVisible('#menuBtn'), true);
      await shot('08-movel');
    });

    await t.test('dados demo e reais separados', async () => {
      const dbs = await page.evaluate(async () => (await indexedDB.databases()).map((d) => d.name).sort());
      assert.deepEqual(dbs, ['orakion-demo', 'orakion-real']);
      const realSessions = await page.evaluate(() => new Promise((res) => { const r = indexedDB.open('orakion-real'); r.onsuccess = () => { const q = r.result.transaction('sessions').objectStore('sessions').getAll(); q.onsuccess = () => res(q.result.length); }; }));
      assert.equal(realSessions, 0, 'nenhuma sessão simulada pode existir no banco real');
    });
    await t.test('funciona offline (service worker)', async () => {
      const pg = await ctx.newPage();
      await pg.goto(base + '/#overview');
      await pg.evaluate(() => navigator.serviceWorker.ready);
      await pg.reload(); await pg.waitForSelector('h1');
      await ctx.setOffline(true);
      await br.close();
      await pg.reload();
      await pg.waitForSelector('h1:has-text("Visão Geral")');
      await pg.goto(base + '/#kb'); await pg.waitForSelector('h1:has-text("Base de Conhecimento")');
      await ctx.setOffline(false);
      await pg.close();
    });
    assert.deepEqual(errors.filter((e) => !/favicon|Failed to load resource/.test(e)), []);
  } finally { await browser.close(); await br.close().catch(() => {}); }
});
