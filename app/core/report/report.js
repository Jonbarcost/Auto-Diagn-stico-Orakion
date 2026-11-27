// Relatórios: modelo único → HTML, JSON, CSV, PDF.
import { buildPdf } from './pdf.js';
import { optionLabel } from '../diagnosis/facts.js';
import { EVIDENCE_TYPES } from '../diagnosis/evidence.js';

const ST_LABEL = { ok: 'OK', nao_suportado: 'Não Suportado', nao_acessivel: 'Não Acessível', sem_dados: 'Sem dados (NO DATA)', nao_aplicavel: 'Não aplicável' };
const fmt = (v) => typeof v === 'number' ? (Math.round(v * 100) / 100).toString() : typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v ?? '—');

/** Monta o modelo do relatório a partir de sessão (opcional), evidências e diagnóstico. */
export function buildReportModel({ session = null, evidences = [], diagnosis = null, vehicle = null, ambiente = 'real' }) {
  const s = session || {};
  return {
    titulo: 'ORAKION AUTO DIAGNOSTIC — Relatório de Diagnóstico',
    ambiente: s.ambiente || ambiente,
    geradoEm: new Date().toISOString(),
    veiculo: { ...(vehicle || s.veiculo || {}), vin: s.inventario?.vin || vehicle?.vin || null, vinCheck: s.inventario?.vinCheck || null },
    scanner: { rotulo: s.adaptador?.rotulo, firmware: s.adaptador?.firmware, versao: s.adaptador?.versao, clone: s.adaptador?.clone, constatacoes: s.adaptador?.avaliacao?.findings || [], comandos: s.adaptador?.comandos || [] },
    protocolo: s.protocolo || null,
    comunicacao: { estado: s.comunicacao?.estado || 'sem sessão', eventos: s.comunicacao?.eventos || [], estatisticas: s.estatisticas },
    ecus: s.ecus || [], inventario: s.inventario || {},
    dtcs: s.dtcs?.lista || [], dtcLeituras: ['armazenados', 'pendentes', 'permanentes'].map((k) => ({ tipo: k, status: s.dtcs?.[k]?.status, motivo: s.dtcs?.[k]?.motivo })),
    freezeFrame: s.freezeFrame || null,
    disponibilidade: s.disponibilidade || [], modulos: s.modulos || [], modo06: s.modo06?.results || [],
    evidencias: evidences, diagnostico: diagnosis, avisos: s.avisos || [], anomalias: s.anomalias || [],
    sessao: s.id ? { id: s.id, tipo: s.tipo, inicio: s.inicio, fim: s.fim, estadoMotor: s.estadoMotor } : null,
  };
}

export function toJSON(model, session = null) {
  return JSON.stringify({ ...model, dadosBrutos: session?.rawLog || [] }, null, 2);
}

export function toCSV(m) {
  const rows = [['secao', 'item', 'valor', 'unidade', 'status', 'fonte']];
  const q = (x) => `"${String(x ?? '').replace(/"/g, '""')}"`;
  rows.push(['veiculo', 'VIN', m.veiculo.vin || '', '', m.veiculo.vin ? 'ok' : 'nao_obtido', 'Modo 09']);
  rows.push(['comunicacao', 'estado', m.comunicacao.estado, '', '', '']);
  rows.push(['protocolo', 'nome', m.protocolo?.nome || '', '', '', 'ATDPN']);
  for (const d of m.dtcs) rows.push(['dtc', d.code, d.desc || 'sem descrição na base', '', d.tipo, `ECU ${d.ecu}`]);
  for (const a of m.disponibilidade) rows.push(['parametro', a.nome, a.valor ?? '', a.unidade || '', ST_LABEL[a.status] || a.status, a.fonte || a.motivo || '']);
  for (const t of m.modo06) rows.push(['modo06', `${t.monitor} / ${t.teste}`, t.valor, t.unidade, t.resultado, `ECU ${t.ecu} lim ${t.min}-${t.max}`]);
  for (const e of m.evidencias) rows.push(['evidencia', e.chave, typeof e.valor === 'object' ? JSON.stringify(e.valor) : e.valor, e.unidade, e.tipo, e.fonte]);
  for (const h of m.diagnostico?.hipoteses || []) rows.push(['hipotese', h.componente, h.statusLabel, '', h.gravidade, '']);
  return rows.map((r) => r.map(q).join(';')).join('\r\n');
}

const h = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function toHTML(m) {
  const d = m.diagnostico;
  const banner = m.ambiente !== 'real' ? `<div class="demo">AMBIENTE DE DEMONSTRAÇÃO — DADOS SIMULADOS, NÃO PROVENIENTES DE VEÍCULO REAL</div>` : '';
  const li = (arr) => arr.length ? `<ul>${arr.map((x) => `<li>${h(x)}</li>`).join('')}</ul>` : '<p class="mut">—</p>';
  const evRows = m.evidencias.map((e) => `<tr><td>${h(EVIDENCE_TYPES[e.tipo] || e.tipo)}</td><td>${h(e.chave)}</td><td>${h(e.tipo === 'eletronica' ? fmt(e.valor) : optionLabel(e.chave, e.valor))}</td><td>${h(e.fonte)}</td><td>${h(e.observacao)}</td></tr>`).join('');
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>${h(m.titulo)}</title><style>
body{font:14px/1.45 system-ui,Segoe UI,Roboto,sans-serif;color:#111;max-width:980px;margin:24px auto;padding:0 16px}
h1{font-size:22px;border-bottom:3px solid #0b1a33;padding-bottom:6px}h2{font-size:17px;margin-top:28px;color:#0b1a33;border-bottom:1px solid #ccd}
table{border-collapse:collapse;width:100%;font-size:12.5px}td,th{border:1px solid #ccd;padding:4px 6px;text-align:left;vertical-align:top}th{background:#eef1f7}
.demo{background:#ffe08a;border:2px solid #b38600;padding:8px;font-weight:700;text-align:center}.mut{color:#667}.crit{color:#a00;font-weight:700}
.hyp{border:1px solid #ccd;border-radius:6px;padding:8px 12px;margin:10px 0}.tag{display:inline-block;padding:1px 8px;border-radius:10px;background:#eef1f7;font-size:12px}
</style></head><body>${banner}<h1>${h(m.titulo)}</h1>
<p>Gerado em ${h(m.geradoEm)} · Ambiente: <b>${h(m.ambiente)}</b>${m.sessao ? ` · Sessão ${h(m.sessao.id)} (${h(m.sessao.tipo)}) · Motor: ${h(m.sessao.estadoMotor)}` : ''}</p>
<h2>1. Identificação do veículo</h2><table><tr><th>Fabricante</th><td>${h(m.veiculo.fabricante)}</td><th>Modelo</th><td>${h(m.veiculo.modelo)}</td></tr><tr><th>Ano-modelo</th><td>${h(m.veiculo.anoModelo)}</td><th>Motor</th><td>${h(m.veiculo.motor)}</td></tr><tr><th>VIN (ECU)</th><td colspan="3">${h(m.veiculo.vin || 'Não obtido')}${m.veiculo.vinCheck ? ` — ${h(m.veiculo.vinCheck.digitoVerificador || m.veiculo.vinCheck.motivo)}` : ''}</td></tr></table>
<h2>2. Scanner e comunicação</h2><table><tr><th>Adaptador</th><td>${h(m.scanner.rotulo)} · ${h(m.scanner.firmware)}</td></tr><tr><th>Protocolo</th><td>${h(m.protocolo?.nome || 'Não identificado')}</td></tr><tr><th>Estado</th><td>${h(m.comunicacao.estado)}</td></tr></table>
${li(m.scanner.constatacoes.map((f) => `[${f.nivel}] ${f.texto}`))}
<details><summary>Verificação individual de comandos (${m.scanner.comandos.length})</summary><table><tr><th>Comando</th><th>Finalidade</th><th>Status</th><th>Resposta</th></tr>${m.scanner.comandos.map((c) => `<tr><td>${h(c.cmd)}</td><td>${h(c.purpose)}</td><td>${h(c.status)}</td><td>${h(c.response)}</td></tr>`).join('')}</table></details>
<h2>3. ECUs acessíveis e módulos</h2><table><tr><th>Módulo</th><th>Status</th><th>Endereço / motivo</th></tr>${m.modulos.map((x) => `<tr><td>${h(x.modulo)}</td><td>${x.status === 'acessivel' ? 'Acessível' : '<b>Não Acessível</b>'}</td><td>${h(x.endereco || x.motivo)}</td></tr>`).join('')}</table>
<h2>4. Códigos de falha</h2>${m.dtcLeituras.map((l) => `<span class="tag">${h(l.tipo)}: ${h(ST_LABEL[l.status] || l.status || 'não lido')}</span> `).join('')}
<table><tr><th>Código</th><th>Tipo</th><th>ECU</th><th>Escopo</th><th>Descrição (genérica)</th></tr>${m.dtcs.map((x) => `<tr><td><b>${h(x.code)}</b></td><td>${h(x.tipo)}</td><td>${h(x.ecu)}</td><td>${h(x.escopo)}</td><td>${h(x.desc || 'Sem descrição na base — consultar documentação do fabricante')}</td></tr>`).join('') || '<tr><td colspan="5">Nenhum código lido' + (m.comunicacao.estado !== 'estabelecida' ? ' (comunicação incompleta — não significa ausência de falhas)' : '') + '</td></tr>'}</table>
${m.freezeFrame?.status === 'ok' ? `<h3>Freeze Frame (${h(m.freezeFrame.dtc.code)})</h3><table>${m.freezeFrame.values.map((v) => { const ok = Object.values(v.byEcu || {}).find((x) => x.status === 'ok'); return `<tr><td>${h(v.name)}</td><td>${h(ok ? fmt(ok.value) + ' ' + (v.unit || '') : ST_LABEL[v.status])}</td></tr>`; }).join('')}</table>` : ''}
<h2>5. Dados disponíveis e indisponíveis</h2><table><tr><th>Parâmetro</th><th>Status</th><th>Valor</th><th>Fonte / motivo</th></tr>${m.disponibilidade.map((a) => `<tr><td>${h(a.nome)}</td><td>${a.status === 'ok' ? 'OK' : `<b>${h(ST_LABEL[a.status] || a.status)}</b>`}</td><td>${a.status === 'ok' ? h(fmt(a.valor) + ' ' + (a.unidade || '')) : '—'}</td><td>${h(a.fonte || a.motivo)}</td></tr>`).join('')}</table>
${m.modo06.length ? `<h3>Modo 06</h3><table><tr><th>Monitor</th><th>Teste</th><th>Valor</th><th>Limites</th><th>Resultado</th></tr>${m.modo06.map((t) => `<tr><td>${h(t.monitor)}</td><td>${h(t.teste)}</td><td>${h(t.valor)} ${h(t.unidade)}</td><td>${h(t.min)}–${h(t.max)}</td><td>${h(t.resultado)}</td></tr>`).join('')}</table>` : ''}
<h2>6. Evidências</h2><table><tr><th>Natureza</th><th>Chave</th><th>Valor</th><th>Fonte</th><th>Obs.</th></tr>${evRows}</table>
${d ? `<h2>7. Segurança</h2>${li(d.seguranca.map((s) => s.texto))}
<h2>8. Hipóteses diagnósticas</h2><p class="mut">${h(d.aviso)}</p>${d.hipoteses.filter((x) => x.status !== 'aberta' || x.evidenciasFavoraveis.length).map((x) => `<div class="hyp"><b>${h(x.componente)}</b> <span class="tag">${h(x.statusLabel)}</span> <span class="tag">Gravidade: ${h(x.gravidade)}</span><p>${h(x.descricao)}</p>
<b>Favoráveis</b>${li(x.evidenciasFavoraveis)}<b>Contrárias</b>${li(x.evidenciasContrarias)}<b>Informações ausentes</b>${li(x.informacoesAusentes)}
<p><b>Testes:</b> ${x.testesRecomendados.map((t) => h(t.nome)).join('; ')}<br><b>Confirma se:</b> ${h(x.criterioConfirmacao)}<br><b>Descarta se:</b> ${h(x.criterioDescarte)}<br><b>Próxima ação:</b> ${h(x.proximaAcao)}</p>${x.notas.length ? li(x.notas) : ''}</div>`).join('')}
<p class="mut">Hipóteses abertas sem evidência: ${h(d.hipoteses.filter((x) => x.status === 'aberta' && !x.evidenciasFavoraveis.length).map((x) => x.componente).join('; ') || '—')}</p>
<h2>9. Contradições identificadas</h2>${li(d.contradicoes)}
<h2>10. Diagnóstico confirmado</h2>${d.confirmadas.length ? li(d.confirmadas.map((x) => x.componente)) : '<p><b>Nenhum diagnóstico confirmado.</b> As hipóteses acima dependem dos testes listados.</p>'}
<h2>11. Próximos passos (ordem sugerida)</h2><ol>${d.proximosTestes.map((t) => `<li><b>${h(t.nome)}</b>${t.motor ? ' <span class="crit">(exige motor em funcionamento)</span>' : ''}${t.invasivo ? ' (invasivo)' : ''} — ${h(t.procedimento)}</li>`).join('')}</ol>
<h2>12. Limitações técnicas</h2>${li([...d.limitacoes, ...m.avisos, ...m.anomalias.map((a) => 'Anomalia de protocolo: ' + a)])}` : `<h2>Limitações</h2>${li([...m.avisos, ...m.anomalias])}`}
<p class="mut">ORAKION AUTO DIAGNOSTIC — leitura somente; nenhuma informação da ECU foi apagada ou alterada.</p></body></html>`;
}

export function toPDF(m) {
  const B = []; const t = (text, o = {}) => B.push({ text, ...o }); const sp = (n = 6) => B.push({ space: n });
  t(m.titulo, { size: 15, bold: true });
  if (m.ambiente !== 'real') t('AMBIENTE DE DEMONSTRACAO - DADOS SIMULADOS', { bold: true, size: 12 });
  t(`Gerado em ${m.geradoEm} | Ambiente: ${m.ambiente}${m.sessao ? ` | Sessao ${m.sessao.id} (${m.sessao.tipo}) | Motor: ${m.sessao.estadoMotor}` : ''}`, { size: 8 });
  sp(); t('1. Veiculo', { bold: true, size: 12 });
  t(`${m.veiculo.fabricante || ''} ${m.veiculo.modelo || ''} ${m.veiculo.anoModelo || ''} ${m.veiculo.motor || ''}`); t(`VIN: ${m.veiculo.vin || 'Nao obtido'}`);
  sp(); t('2. Scanner e comunicacao', { bold: true, size: 12 });
  t(`Adaptador: ${m.scanner.rotulo || ''} ${m.scanner.firmware || ''}`); t(`Protocolo: ${m.protocolo?.nome || 'Nao identificado'} | Estado: ${m.comunicacao.estado}`);
  for (const f of m.scanner.constatacoes) t(`- [${f.nivel}] ${f.texto}`, { size: 9 });
  sp(); t('3. Codigos de falha', { bold: true, size: 12 });
  if (!m.dtcs.length) t('Nenhum codigo lido.');
  for (const d of m.dtcs) t(`${d.code} (${d.tipo}, ECU ${d.ecu}, ${d.escopo}): ${d.desc || 'sem descricao na base'}`);
  sp(); t('4. Dados disponiveis / indisponiveis', { bold: true, size: 12 });
  for (const a of m.disponibilidade) t(`${a.nome}: ${a.status === 'ok' ? fmt(a.valor) + ' ' + (a.unidade || '') : (ST_LABEL[a.status] || a.status) + ' - ' + (a.motivo || '')}`, { size: 9 });
  sp(); t('5. Modulos', { bold: true, size: 12 });
  for (const x of m.modulos) t(`${x.modulo}: ${x.status === 'acessivel' ? 'Acessivel ' + x.endereco : 'Nao Acessivel'}`, { size: 9 });
  sp(); t('6. Evidencias', { bold: true, size: 12 });
  for (const e of m.evidencias) t(`[${e.tipo}] ${e.chave} = ${e.tipo === 'eletronica' ? fmt(e.valor) : optionLabel(e.chave, e.valor)} ${e.fonte ? '(' + e.fonte + ')' : ''}`, { size: 9 });
  const d = m.diagnostico;
  if (d) {
    sp(); t('7. Seguranca', { bold: true, size: 12 }); for (const s of d.seguranca) t('- ' + s.texto, { size: 9 });
    sp(); t('8. Hipoteses', { bold: true, size: 12 }); t(d.aviso, { size: 8 });
    for (const x of d.hipoteses.filter((y) => y.status !== 'aberta' || y.evidenciasFavoraveis.length)) {
      sp(4); t(`${x.componente} - ${x.statusLabel} - gravidade ${x.gravidade}`, { bold: true });
      for (const f of x.evidenciasFavoraveis) t('+ ' + f, { size: 9 });
      for (const f of x.evidenciasContrarias) t('- ' + f, { size: 9 });
      for (const f of x.informacoesAusentes) t('? ' + f, { size: 9 });
      t(`Confirma: ${x.criterioConfirmacao} | Descarta: ${x.criterioDescarte}`, { size: 8 }); t(`Proxima acao: ${x.proximaAcao}`, { size: 8 });
    }
    sp(); t('9. Contradicoes', { bold: true, size: 12 }); for (const c of d.contradicoes) t('- ' + c, { size: 9 });
    sp(); t('10. Diagnostico confirmado', { bold: true, size: 12 }); t(d.confirmadas.length ? d.confirmadas.map((x) => x.componente).join('; ') : 'Nenhum diagnostico confirmado.');
    sp(); t('11. Proximos passos', { bold: true, size: 12 }); d.proximosTestes.forEach((x, i) => t(`${i + 1}. ${x.nome}${x.motor ? ' (exige motor em funcionamento)' : ''}`, { size: 9 }));
    sp(); t('12. Limitacoes', { bold: true, size: 12 }); for (const l of [...d.limitacoes, ...m.avisos]) t('- ' + l, { size: 9 });
  }
  return buildPdf(B, { title: 'ORAKION Relatorio' });
}
