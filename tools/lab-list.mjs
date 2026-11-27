#!/usr/bin/env node
// Lista os cenários do laboratório (Markdown).
import { allScenarios } from '../app/core/sim/scenarios.js';
const l = allScenarios();
console.log(`| # | ID | Cenário | DTCs esperados | Confirmações esperadas |\n|---|---|---|---|---|`);
l.forEach((s, i) => console.log(`| ${i + 1} | \`${s.id}\` | ${s.nome} | ${(s.expect.dtcs || []).join(', ') || '—'} | ${(s.expect.confirmed || []).join(', ') || (s.comm ? 'comunicação: ' + [].concat(s.expect.comm).join('/') : 'nenhuma')} |`));
console.log(`\nTotal: ${l.length} cenários`);
