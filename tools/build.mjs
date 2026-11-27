#!/usr/bin/env node
// Gera app/sw-assets.js (lista de arquivos para o cache offline) e ícones PNG (via Playwright, se disponível).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'app');
const files = [];
(function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else files.push(path.relative(root, p).split(path.sep).join('/')); } })(root);
const assets = files.filter((f) => !['sw.js', 'sw-assets.js'].includes(f)).sort();
const hash = crypto.createHash('sha256'); for (const f of assets) hash.update(f).update(fs.readFileSync(path.join(root, f)));
const version = hash.digest('hex').slice(0, 12);
fs.writeFileSync(path.join(root, 'sw-assets.js'), `// Gerado por tools/build.mjs — não editar.\nself.ORAKION_VERSION = '${version}';\nself.ORAKION_ASSETS = ${JSON.stringify(['./', ...assets], null, 1)};\n`);
console.log(`sw-assets.js: ${assets.length} arquivos, versão ${version}`);
if (process.argv.includes('--icons')) {
  const { createRequire } = await import('node:module'); const { chromium } = createRequire(import.meta.url)('playwright');
  const b = await chromium.launch(); const pg = await b.newPage();
  const svg = fs.readFileSync(path.join(root, 'icons/icon.svg'), 'utf8');
  for (const s of [192, 512]) { await pg.setViewportSize({ width: s, height: s }); await pg.setContent(`<html><body style="margin:0">${svg.replace('<svg ', `<svg width="${s}" height="${s}" `)}</body></html>`); await pg.screenshot({ path: path.join(root, `icons/icon-${s}.png`), omitBackground: true }); }
  await b.close(); console.log('ícones PNG gerados');
}
