// Laboratório automatizado: >=200 cenários simulados com verificação de expectativas e invariantes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allScenarios } from '../app/core/sim/scenarios.js';
import { runScenario } from './helpers.mjs';
import { buildReportModel, toHTML, toCSV, toPDF } from '../app/core/report/report.js';

const scenarios = allScenarios();

test('laboratório possui ao menos 200 cenários', () => { assert.ok(scenarios.length >= 200, `apenas ${scenarios.length}`); });

for (const sc of scenarios) {
  test(`cenário ${sc.id}`, { timeout: 60000 }, async () => {
    const { sim, session, dx, dxElectronicOnly } = await runScenario(sc);
    const ex = sc.expect;

    // Invariantes universais
    assert.equal(sim.cleared, undefined, 'comando de apagar DTC (04) nunca pode chegar ao veículo');
    assert.ok(!sim.received.includes('04'), 'modo 04 não pode ser transmitido');
    assert.equal(session.ambiente, 'demo');
    const oil = session.disponibilidade.find((a) => a.id === 'oil_pressure');
    assert.equal(oil.status, 'nao_acessivel', 'pressão de óleo nunca deve ser apresentada como lida da ECU');
    assert.equal(dxElectronicOnly.confirmadas.length, 0, 'evidência exclusivamente eletrônica (DTC) nunca confirma diagnóstico');
    for (const h of dx.hipoteses) {
      for (const k of ['componente', 'descricao', 'evidenciasFavoraveis', 'evidenciasContrarias', 'informacoesAusentes', 'testesRecomendados', 'criterioConfirmacao', 'criterioDescarte', 'gravidade', 'proximaAcao']) assert.ok(h[k] !== undefined, `hipótese ${h.id} sem campo ${k}`);
      assert.ok(!/\d+\s*%\s*(de )?(confian|probab)/i.test(JSON.stringify(h)), 'sem percentuais de confiança');
    }
    assert.ok(session.rawLog.length > 0, 'dados brutos preservados');
    const cng = session.disponibilidade.find((a) => a.id === 'cng_ecu');
    assert.equal(cng.status, 'nao_acessivel');

    // Expectativas de comunicação
    if (sc.comm) {
      const allowed = [].concat(ex.comm);
      assert.ok(allowed.includes(session.comunicacao.estado), `estado ${session.comunicacao.estado} ∉ ${allowed}`);
      if (session.comunicacao.estado !== 'estabelecida') {
        assert.equal(session.dtcs.lista.length, 0);
        assert.ok(dx.limitacoes.some((l) => /Comunicação|interrompida|Nenhuma sessão/i.test(l)));
        assert.ok(session.disponibilidade.filter((a) => a.id !== 'battery_voltage').every((a) => a.status !== 'ok'), 'sem comunicação nenhum parâmetro pode constar como lido');
      }
      if (ex.lowVoltage) assert.ok(session.adaptador.avaliacao.findings.some((f) => /Tensão/.test(f.texto)));
      if (ex.anomaly) assert.ok(session.anomalias.some((a) => ex.anomaly.test(a)), 'anomalia ISO-TP deveria ser registrada');
      if (ex.anomaly) assert.equal(session.inventario.vin, null, 'VIN incompleto não pode ser apresentado');
      if (ex.noAtrv) assert.equal(session.disponibilidade.find((a) => a.id === 'battery_voltage').status, 'nao_suportado');
      if (ex.cloneDetected) assert.equal(session.adaptador.clone, true);
      const report = toHTML(buildReportModel({ session, evidences: [], diagnosis: dx }));
      assert.match(report, /DEMONSTRAÇÃO/);
      return;
    }

    assert.equal(session.comunicacao.estado, 'estabelecida');
    assert.equal(session.estadoMotor, 'desligado (rpm = 0)');
    const got = session.dtcs.lista.map((d) => d.code).sort();
    assert.deepEqual([...new Set(got)].sort(), [...(ex.dtcs || [])].sort(), 'DTCs decodificados');
    assert.equal(session.inventario.vin, 'DEMO0000000000001');
    assert.deepEqual(dx.confirmadas.map((h) => h.id).sort(), [...(ex.confirmed || [])].sort(), 'hipóteses confirmadas');
    for (const [id, st] of Object.entries(ex.status || {})) assert.equal(dx.hipoteses.find((h) => h.id === id)?.status, st, `status de ${id}`);
    if (ex.contradicao) assert.ok(dx.contradicoes.some((c) => ex.contradicao.test(c)), 'contradição esperada: ' + ex.contradicao);
    if (ex.safety) assert.ok(dx.seguranca.some((s) => s.nivel === ex.safety));
    if (ex.freeze && sc.expect.headers) assert.equal(session.freezeFrame.dtc?.code, ex.freeze);
    if (ex.misfire06 && !ex.legacy) assert.ok(session.modo06.results.some((r) => r.mid >= 0xa2 && r.valor > 0));
    if (ex.legacy) assert.equal(session.modo06.status, 'nao_aplicavel');
    if (ex.missingInfo) assert.ok(dx.hipoteses.some((h) => h.informacoesAusentes.length));
    if (ex.hyp) assert.ok(dx.hipoteses.some((h) => h.id === ex.hyp));
    if (ex.noInvented) { const d = session.dtcs.lista.find((x) => x.code === ex.noInvented); assert.equal(d.desc, null); assert.equal(d.escopo, 'Específico do fabricante'); }
    for (const [id, re] of Object.entries(ex.nota || {})) assert.ok(dx.hipoteses.find((h) => h.id === id).notas.some((n) => re.test(n)), `nota em ${id}`);
    for (const [id, st] of Object.entries(ex.availability || {})) assert.equal(session.disponibilidade.find((a) => a.id === id).status, st);
    if (ex.lowVoltage) assert.ok(session.tensao.atrv < 12);
    if (!ex.headers) assert.equal(session.adaptador.avaliacao.usable, false, 'sem ATH1 o adaptador não é plenamente utilizável');
    // Relatórios
    const m = buildReportModel({ session, evidences: [], diagnosis: dx });
    assert.match(toHTML(m), /DEMONSTRAÇÃO/);
    assert.ok(toCSV(m).split('\r\n').length > 5);
    const pdf = toPDF(m); assert.equal(String.fromCharCode(...pdf.slice(0, 5)), '%PDF-');
  });
}
