#!/usr/bin/env node
// Gera dist/orakion-auto-diagnostic-<versão>.zip (pacote de distribuição completo).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
spawnSync(process.execPath, [path.join(root, 'tools/build.mjs')], { stdio: 'inherit' });
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
const name = `orakion-auto-diagnostic-${pkg.version}.zip`;
const out = path.join(root, 'dist', name);
fs.rmSync(out, { force: true });
const items = ['app', 'bridge', 'tools', 'docs', 'test', 'package.json', 'README.md'];
const r = spawnSync('zip', ['-r', '-q', '-X', out, ...items, '-x', '*.DS_Store'], { cwd: root, stdio: 'inherit' });
if (r.error || r.status !== 0) { console.error('Falha ao executar "zip". Instale o utilitário zip ou compacte manualmente:', items.join(' ')); process.exit(1); }
console.log(`Pacote gerado: dist/${name} (${(fs.statSync(out).size / 1024).toFixed(0)} KiB)`);
