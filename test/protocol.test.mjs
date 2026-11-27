import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseFrames, positive, requestHeaderFor } from '../app/core/obd/frames.js';
import { decodeDtc, parseDtcMessages, dtcScope } from '../app/core/obd/dtc.js';
import { decodePid, decodeSupportBitmap, decodeMonitorStatus } from '../app/core/obd/pids.js';
import { classifyLines, checkReadOnly, assessAdapter, parseVoltage } from '../app/core/elm327.js';
import { decodeMode06 } from '../app/core/obd/mode06.js';
import { validateVin } from '../app/core/obd/services.js';
import { encodeDtc } from '../app/core/sim/elm327-sim.js';
import { buildPdf } from '../app/core/report/pdf.js';

test('DTC: decodificação SAE J2012 e ida-e-volta', () => {
  assert.equal(decodeDtc(0x01, 0x33), 'P0133');
  assert.equal(decodeDtc(0x05, 0x24), 'P0524');
  assert.equal(decodeDtc(0x41, 0x23), 'C0123');
  assert.equal(decodeDtc(0x81, 0x23), 'B0123');
  assert.equal(decodeDtc(0xc1, 0x00), 'U0100');
  assert.equal(decodeDtc(0x1a, 0x2b), 'P1A2B');
  for (const c of ['P0300', 'P2BAC', 'U3FFF', 'C1234', 'B2F00']) { const [a, b] = encodeDtc(c); assert.equal(decodeDtc(a, b), c); }
  assert.equal(dtcScope('P0524').generico, true);
  assert.equal(dtcScope('P1A2B').generico, false);
  assert.equal(dtcScope('P3400').generico, true);
  assert.equal(dtcScope('P3000').generico, false);
  assert.equal(dtcScope('U0100').generico, true);
});

test('Modo 03 CAN com contagem e não-CAN com preenchimento', () => {
  assert.deepEqual(parseDtcMessages([[0x43, 0x02, 0x05, 0x24, 0x03, 0x00]], true).codes, ['P0524', 'P0300']);
  assert.deepEqual(parseDtcMessages([[0x43, 0x01, 0x33, 0x00, 0x00, 0x00, 0x00]], false).codes, ['P0133']);
  assert.match(parseDtcMessages([[0x43, 0x03, 0x05, 0x24]], true).anomalies[0], /declarou 3/);
});

test('Quadros CAN 11 bits com cabeçalho (exemplo do datasheet ELM327)', () => {
  const p = parseFrames(['7E8 06 41 00 BE 1F B8 10', '7E9 06 41 00 98 18 00 11'], '6');
  assert.deepEqual(Object.keys(p.ecus), ['7E8', '7E9']);
  assert.deepEqual(p.ecus['7E8'][0], [0x41, 0x00, 0xbe, 0x1f, 0xb8, 0x10]);
});

test('ISO-TP multi-quadro (VIN) e detecção de sequência quebrada', () => {
  const lines = ['7E8101449020131474A', '7E82143433231343534', '7E82236373839303132'];
  const p = parseFrames(lines, '6');
  const m = p.ecus['7E8'][0];
  assert.equal(m.length, 0x14);
  assert.equal(String.fromCharCode(...m.slice(3)), '1GJCC214546789012');
  const broken = parseFrames([lines[0], lines[2]], '6');
  assert.equal(broken.ecus['7E8'], undefined);
  assert.ok(broken.anomalies.some((a) => /fora de ordem/.test(a)));
  const incomplete = parseFrames([lines[0], lines[1]], '6');
  assert.ok(incomplete.anomalies.some((a) => /incompleta/.test(a)));
});

test('CAN 29 bits e protocolo legado com checksum', () => {
  const p = parseFrames(['18DAF110064100BE1FB810'], '7');
  assert.deepEqual(p.ecus['18DAF110'][0].slice(0, 2), [0x41, 0x00]);
  const l = parseFrames(['48 6B 10 41 0C 0B B8 1F'], '3');
  assert.deepEqual(l.ecus['10'][0], [0x41, 0x0c, 0x0b, 0xb8]);
  assert.equal(requestHeaderFor('7E8'), '7E0');
  assert.equal(requestHeaderFor('18DAF110'), '18DA10F1');
});

test('Formato sem cabeçalho (ATH0) multi-quadro', () => {
  const p = parseFrames(['014', '0: 49 02 01 31 47 31', '1: 4A 43 35 34 34 34 52', '2: 37 32 35 32 33 36 37'], '6', { headers: false });
  assert.equal(p.ecus.ECU[0].length, 0x14);
});

test('Resposta negativa UDS/OBD é separada', () => {
  const r = positive({ '7E8': [[0x7f, 0x01, 0x12]] }, 0x01);
  assert.equal(r.negative['7E8'], 0x12);
});

test('Fórmulas SAE J1979', () => {
  assert.equal(decodePid(0x0c, [0x1a, 0xf8]).value, 1726);
  assert.equal(decodePid(0x05, [0x7b]).value, 83);
  assert.equal(decodePid(0x07, [0x80]).value, 0);
  assert.equal(decodePid(0x07, [0x9a]).value, 20.3125);
  assert.equal(decodePid(0x42, [0x30, 0x3e]).value, 12.35);
  assert.equal(decodePid(0x10, [0x01, 0x2c]).value, 3);
  assert.equal(decodePid(0x0e, [0x80]).value, 0);
  assert.equal(decodePid(0x51, [0x0b]).value, 'Bicombustível: etanol');
  assert.match(decodePid(0x0c, [0x1a]).error, /incompleta/);
  assert.deepEqual(decodeSupportBitmap(0, [0xbe, 0x1f, 0xb8, 0x10]), [1, 3, 4, 5, 6, 7, 12, 13, 14, 15, 16, 17, 19, 20, 21, 28]);
  const ms = decodeMonitorStatus([0x83, 0x07, 0x65, 0x04]);
  assert.equal(ms.mil, true); assert.equal(ms.dtcCount, 3); assert.equal(ms.ignicao, 'centelha');
  assert.equal(ms.naoContinuos.find((m) => m.nome === 'Sistema evaporativo').completo, false);
});

test('Modo 06: contagem de falhas por cilindro', () => {
  const r = decodeMode06([0x46, 0xa2, 0x0b, 0x24, 0x00, 0x05, 0x00, 0x00, 0xff, 0xff]);
  assert.equal(r[0].monitor, 'Falha de combustão — cilindro 1'); assert.equal(r[0].valor, 5); assert.equal(r[0].resultado, 'dentro dos limites');
  const u = decodeMode06([0x46, 0x01, 0x01, 0x77, 0x00, 0x05, 0x00, 0x00, 0x00, 0x01]);
  assert.equal(u[0].mapeado, false); assert.equal(u[0].resultado, 'FORA DOS LIMITES');
});

test('Classificação de respostas do ELM327', () => {
  assert.equal(classifyLines('SEARCHING...\rUNABLE TO CONNECT\r', '0100').error, 'UNABLE TO CONNECT');
  assert.equal(classifyLines('NO DATA\r').error, 'NO DATA');
  assert.equal(classifyLines('BUS INIT: ...ERROR\r').error, 'BUS INIT ERROR');
  assert.equal(classifyLines('?\r').error, '?');
  const e = classifyLines('0100\r7E8064100BE1FB810\r', '0100');
  assert.deepEqual(e.lines, ['7E8064100BE1FB810']); assert.equal(e.info[0], 'ECHO');
  assert.equal(parseVoltage('12.4V'), 12.4); assert.equal(parseVoltage('?'), null);
});

test('Somente leitura: bloqueio de comandos que alteram a ECU', () => {
  for (const c of ['04', '14FFFFFF', '2EF190', '3101FF00', '2701', '1101', '0801', 'ATBRD45', 'ATPP0CSV23', 'ATMA']) assert.equal(checkReadOnly(c).allowed, false, c);
  for (const c of ['0100', '03', '07', '0A', '0902', '020200', '0600', 'ATZ', 'ATRV', 'ATSH7E0']) assert.equal(checkReadOnly(c).allowed, true, c);
  assert.equal(checkReadOnly('22F190').allowed, false);
  assert.equal(checkReadOnly('22F190', { allowUds: true }).allowed, true);
});

test('Avaliação de clone sem percentuais', () => {
  const a = assessAdapter({ steps: [{ cmd: 'ATH1', status: 'suportado' }, { cmd: 'ATIGN', status: 'nao_suportado' }], state: { version: '1.5', vehicleResponded: true, voltage: 12.5 }, stats: { latencies: [10, 20] } });
  assert.equal(a.isClone, true); assert.equal(a.usable, true);
  assert.ok(!JSON.stringify(a).match(/\d+\s*%/));
});

test('VIN ISO 3779', () => {
  assert.equal(validateVin('1M8GDM9AXKP042788').digitoVerificador, 'confere');
  assert.equal(validateVin('ABC').valido, false);
});

test('PDF estruturalmente válido', () => {
  const b = buildPdf([{ text: 'Teste ação — λ ≥ 1', bold: true }, ...Array.from({ length: 120 }, (_, i) => ({ text: 'linha ' + i }))]);
  const s = String.fromCharCode(...b);
  assert.ok(s.startsWith('%PDF-1.4')); assert.ok(s.endsWith('%%EOF\n'));
  const xref = +s.match(/startxref\n(\d+)/)[1];
  assert.equal(s.slice(xref, xref + 4), 'xref');
  const offs = [...s.matchAll(/(\d{10}) 00000 n /g)].map((m) => +m[1]);
  offs.forEach((o, i) => assert.equal(s.slice(o, o + `${i + 1} 0 obj`.length), `${i + 1} 0 obj`));
  assert.match(s, /\/Count 3/);
});

test('Filtro somente-leitura da ponte', async () => {
  const { filterOutgoing } = await import('../bridge/orakion-bridge.mjs');
  const st = {};
  let r = filterOutgoing(st, '0100\r04\r');
  assert.equal(r.forward, '0100\r'); assert.deepEqual(r.blocked, ['04']);
  r = filterOutgoing(st, '0'); assert.equal(r.forward, '');
  r = filterOutgoing(st, '4\rATZ\r'); assert.deepEqual(r.blocked, ['04']); assert.equal(r.forward, 'ATZ\r');
  r = filterOutgoing(st, '2E F1 90 00\r'); assert.deepEqual(r.blocked, ['2EF19000']);
});
