#!/usr/bin/env node
// ORAKION CLI — sessão KOEO (ignição ligada, motor desligado) direto no terminal, com hardware real.
//   node tools/orakion-cli.mjs --serial /dev/rfcomm0 --caso compass
//   node tools/orakion-cli.mjs --serial COM5
//   node tools/orakion-cli.mjs --tcp 192.168.0.10:35000
//   node tools/orakion-cli.mjs --sim compass_koeo           (DEMONSTRAÇÃO)
//   node tools/orakion-cli.mjs --serial /dev/rfcomm0 --probe (somente avaliação do adaptador)
//   node tools/orakion-cli.mjs --list
import fs from 'node:fs';
import path from 'node:path';
import { TcpTransport, SerialTransport, listSerialCandidates } from '../app/core/transports/node.js';
import { SimTransport } from '../app/core/sim/elm327-sim.js';
import { getScenario } from '../app/core/sim/scenarios.js';
import { ELM327 } from '../app/core/elm327.js';
import { runKoeoSession, serializableSession } from '../app/core/session.js';
import { evidenceFromSession, makeEvidence } from '../app/core/diagnosis/evidence.js';
import { FACT_INDEX, COMPASS_CASE } from '../app/core/diagnosis/facts.js';
import { diagnose } from '../app/core/diagnosis/engine.js';
import { buildReportModel, toHTML, toJSON, toCSV, toPDF } from '../app/core/report/report.js';

const a = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) { const k = argv[i]; if (k.startsWith('--')) { const n = argv[i + 1]; if (n && !n.startsWith('--')) { a[k.slice(2)] = n; i++; } else a[k.slice(2)] = true; } }

if (a.help || (!a.serial && !a.tcp && !a.sim && !a.list)) {
  console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 9).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
  process.exit(a.help ? 0 : 1);
}
if (a.list) { console.log('Portas candidatas:', listSerialCandidates().join(', ') || 'nenhuma encontrada'); process.exit(0); }

const C = { r: '\x1b[31m', g: '\x1b[32m', y: '\x1b[33m', c: '\x1b[36m', b: '\x1b[1m', x: '\x1b[0m' };
let transport; let mode = 'real';
if (a.sim) { const sc = getScenario(a.sim === true ? 'compass_koeo' : a.sim); transport = new SimTransport(sc); transport.label = 'SIMULADOR ' + sc.nome; mode = 'demo'; }
else if (a.tcp) { const [host, port] = String(a.tcp).split(':'); transport = new TcpTransport({ host, port: +(port || 35000) }); }
else transport = new SerialTransport({ path: a.serial, baudRate: +(a.baud || 38400) });

console.log(`${C.b}ORAKION AUTO DIAGNOSTIC — CLI${C.x}  ambiente: ${mode === 'real' ? C.g + 'REAL' : C.y + 'DEMONSTRAÇÃO'}${C.x}`);
console.log(`Abrindo ${transport.label}…`);
try { await transport.open(); } catch (e) { console.error(`${C.r}Falha ao abrir: ${e.message}${C.x}`); process.exit(2); }
transport.on('warn', (w) => console.log(C.y + w + C.x));
const verbose = !!a.verbose;
const onLog = (e) => { if (verbose) console.log(`${e.dir === 'tx' ? C.c + '→' : e.dir === 'rx' ? C.g + '←' : C.y + '•'} ${String(e.text).replace(/\r/g, '⏎')}${C.x}${e.ms != null ? ` (${e.ms} ms)` : ''}`); };

if (a.probe) {
  const elm = new ELM327(transport, { timeout: +(a.timeout || 3000) }); elm.on('log', onLog);
  const r = await elm.initialize({ onStep: (s) => s.phase === 'done' && console.log(`  ${s.cmd.padEnd(6)} ${s.status.padEnd(20)} ${s.response}`) });
  r.assessment.findings.forEach((f) => console.log(`${f.nivel === 'critico' ? C.r : f.nivel === 'atencao' ? C.y : C.c}[${f.nivel}]${C.x} ${f.texto}`));
  await elm.close(); process.exit(0);
}

const vehicle = a.caso === 'compass' ? COMPASS_CASE.veiculo : {};
const session = await runKoeoSession(transport, { mode, vehicle, adapterLabel: transport.label, onLog, elmOptions: { timeout: +(a.timeout || 3000) }, onProgress: ({ step, total, label }) => console.log(`${C.c}[${step}/${total}]${C.x} ${label}`) });
const ser = serializableSession(session);
const manual = a.caso === 'compass' ? COMPASS_CASE.relato.map(([k, v]) => makeEvidence({ tipo: FACT_INDEX[k].tipo, chave: k, valor: v, unidade: FACT_INDEX[k].unidade || '', fonte: 'Relato inicial do proprietário' })) : [];
const evidences = [...evidenceFromSession(ser), ...manual];
const dx = diagnose(evidences);

console.log(`\n${C.b}Comunicação:${C.x} ${ser.comunicacao.estado}  ${C.b}Protocolo:${C.x} ${ser.protocolo?.nome || '—'}  ${C.b}Firmware:${C.x} ${ser.adaptador?.firmware || '—'}`);
for (const f of ser.adaptador?.avaliacao?.findings || []) console.log(`  ${f.nivel === 'critico' ? C.r : f.nivel === 'atencao' ? C.y : ''}- ${f.texto}${C.x}`);
console.log(`${C.b}VIN:${C.x} ${ser.inventario?.vin || 'não obtido'}   ${C.b}Motor:${C.x} ${ser.estadoMotor || '—'}   ${C.b}ATRV:${C.x} ${ser.tensao?.atrvFinal ?? ser.tensao?.atrv ?? '—'} V`);
console.log(`${C.b}ECUs:${C.x} ${(ser.ecus || []).map((e) => `${e.endereco} (${e.papel})`).join('; ') || 'nenhuma'}`);
console.log(`\n${C.b}Códigos de falha${C.x}`);
if (!ser.dtcs.lista.length) console.log('  nenhum lido' + (ser.comunicacao.estado !== 'estabelecida' ? ' (comunicação incompleta — NÃO significa ausência de falhas)' : ''));
for (const d of ser.dtcs.lista) console.log(`  ${C.r}${d.code}${C.x} [${d.tipo}, ECU ${d.ecu}] ${d.desc || '(sem descrição na base — consultar fabricante)'}`);
console.log(`\n${C.b}Disponibilidade${C.x}`);
for (const x of ser.disponibilidade) console.log(`  ${x.status === 'ok' ? C.g + 'OK ' : C.y + (x.status === 'nao_suportado' ? 'NS ' : 'NA ')}${C.x} ${x.nome}: ${x.status === 'ok' ? `${typeof x.valor === 'number' ? +x.valor.toFixed(2) : JSON.stringify(x.valor)} ${x.unidade || ''}` : x.motivo || ''}`);
console.log(`\n${C.b}Segurança${C.x}`); dx.seguranca.forEach((s) => console.log(`  ${C.r}${s.texto}${C.x}`));
console.log(`\n${C.b}Hipóteses com evidências${C.x} (sem percentuais; DTC isolado nunca confirma)`);
for (const h of dx.hipoteses.filter((x) => x.status !== 'aberta')) console.log(`  [${h.statusLabel}] ${h.componente} — gravidade ${h.gravidade}`);
console.log(`\n${C.b}Próximos testes${C.x}`); dx.proximosTestes.slice(0, 8).forEach((t, i) => console.log(`  ${i + 1}. ${t.nome}${t.motor ? C.r + ' (exige motor funcionando)' + C.x : ''}`));

const out = path.resolve(a.out || 'relatorios'); fs.mkdirSync(out, { recursive: true });
const stamp = ser.inicio.replace(/[:.]/g, '-');
const model = buildReportModel({ session: ser, evidences, diagnosis: dx, vehicle, ambiente: mode });
fs.writeFileSync(path.join(out, `orakion-${mode}-${stamp}.json`), toJSON(model, ser));
fs.writeFileSync(path.join(out, `orakion-${mode}-${stamp}.html`), toHTML(model));
fs.writeFileSync(path.join(out, `orakion-${mode}-${stamp}.csv`), '﻿' + toCSV(model));
fs.writeFileSync(path.join(out, `orakion-${mode}-${stamp}.pdf`), toPDF(model));
fs.writeFileSync(path.join(out, `orakion-${mode}-${stamp}.rawlog.txt`), ser.rawLog.map((e) => `${e.t} ${e.dir.padEnd(7)} ${JSON.stringify(e.text)}${e.ms != null ? ' ' + e.ms + 'ms' : ''}${e.error ? ' ' + e.error : ''}`).join('\n'));
console.log(`\nRelatórios e dados brutos salvos em ${out}`);
await transport.close();
process.exit(0);
