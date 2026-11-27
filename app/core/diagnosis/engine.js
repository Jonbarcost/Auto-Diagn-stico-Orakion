// Cérebro de diagnóstico ORAKION: correlação de evidências, hipóteses concorrentes,
// contradições, alertas de segurança e plano de testes. Sem percentuais de confiança.
import { EvidenceContext } from './evidence.js';
import { HYPOTHESES, oilPressureStatus } from './hypotheses.js';
import { TESTS } from './tests-catalog.js';
import { describeDtc } from '../knowledge/dtc-generic.js';
import { dtcScope } from '../obd/dtc.js';

export const STATUS = {
  confirmada: { label: 'Confirmada por teste', ordem: 0 },
  sustentada: { label: 'Sustentada por indícios (não confirmada)', ordem: 1 },
  em_conflito: { label: 'Evidências conflitantes', ordem: 2 },
  aberta: { label: 'Aberta — sem evidência suficiente', ordem: 3 },
  enfraquecida: { label: 'Enfraquecida por evidências contrárias', ordem: 4 },
  descartada: { label: 'Descartada por teste', ordem: 5 },
};
const SEV = { critica: 0, alta: 1, media: 2, baixa: 3 };

const COVERED = new Set(['P0520', 'P0521', 'P0522', 'P0523', 'P0524', 'P0171', 'P0172', 'P0175', 'P0170', 'P0300', 'P0301', 'P0302', 'P0303', 'P0304',
  'P0010', 'P0011', 'P0012', 'P0013', 'P0014', 'P0015', 'P0016', 'P0017', 'P0562', 'P0560', 'P0351', 'P0352', 'P0353', 'P0354', 'P0217', 'P0128', 'P0116',
  'P0200', 'P0201', 'P0202', 'P0203', 'P0204', 'P0261', 'P0262', 'P0264', 'P0265', 'P0267', 'P0268', 'P0270', 'P0271']);

function statusOf(r) {
  if (r.confirmada) return 'confirmada';
  if (r.descartada) return 'descartada';
  if (r.favor.length && r.contra.length) return 'em_conflito';
  if (r.favor.length) return 'sustentada';
  if (r.contra.length) return 'enfraquecida';
  return 'aberta';
}

function dtcHypothesis(code, c) {
  const d = describeDtc(code); const sc = dtcScope(code);
  return {
    id: `H_DTC_${code}`, sistema: d.sistemas?.[0] || 'geral', gravidade: code.startsWith('U') ? 'media' : 'media',
    componente: d.desc ? `Sistema indicado por ${code}` : `Código ${code} (${sc.escopo})`,
    descricao: d.desc ? `${code}: ${d.desc}. O código indica a condição monitorada, não o componente defeituoso.` : `${code}: código ${sc.escopo.toLowerCase()} sem descrição na base. Não inventamos significado: consultar documentação oficial do fabricante.`,
    testes: ['T_MANUAL_DTC'],
    confirmacao: 'Constatação física conforme a árvore de diagnóstico do fabricante para o código.',
    descarte: 'Teste do fabricante sem falha e código não retorna após ciclo de condução.',
    proximaAcao: `Consultar procedimento oficial para ${code}.`,
    avaliar() {
      const tipos = c.ev.filter((e) => e.chave.startsWith('dtc.') && e.valor === code).map((e) => e.chave.split('.')[1]);
      return { favor: [`DTC ${code} (${[...new Set(tipos)].join(', ')})`], contra: [], ausentes: ['Critérios de ativação do fabricante para este código.'], confirmada: false, descartada: false, notas: d.desc ? [] : ['Descrição não disponível na base de conhecimento.'] };
    },
  };
}

/**
 * @param {object[]} evidences lista de evidências (eletrônicas + manuais)
 * @param {object} opts { previousCases: casos resolvidos para consulta }
 */
export function diagnose(evidences, { previousCases = [] } = {}) {
  const c = new EvidenceContext(evidences);
  const defs = [...HYPOTHESES];
  for (const code of new Set(c.dtcs())) if (!COVERED.has(code)) defs.push(dtcHypothesis(code, c));

  const hyps = defs.map((h) => {
    const r = h.avaliar(c);
    const status = statusOf(r);
    return {
      id: h.id, componente: h.componente, descricao: h.descricao, sistema: h.sistema, gravidade: h.gravidade,
      evidenciasFavoraveis: r.favor, evidenciasContrarias: r.contra, informacoesAusentes: [...new Set(r.ausentes)],
      testesRecomendados: h.testes.map((t) => ({ id: t, ...TESTS[t] })), criterioConfirmacao: h.confirmacao, criterioDescarte: h.descarte,
      proximaAcao: h.proximaAcao, status, statusLabel: STATUS[status].label, notas: r.notas || [], relacoes: h.relacoes || [],
    };
  });

  // Relevância: hipóteses sem nenhuma evidência e sem relação com o quadro relatado ficam ao fim.
  hyps.sort((a, b) => STATUS[a.status].ordem - STATUS[b.status].ordem || SEV[a.gravidade] - SEV[b.gravidade]);

  // Causa x consequência
  const byId = Object.fromEntries(hyps.map((h) => [h.id, h]));
  for (const h of hyps) {
    for (const rel of h.relacoes) {
      const ativos = rel.de.filter((id) => byId[id] && ['sustentada', 'em_conflito', 'confirmada'].includes(byId[id].status));
      if (rel.tipo === 'consequencia_possivel' && ativos.length) h.notas.push(`Pode ser CONSEQUÊNCIA de: ${ativos.map((id) => byId[id].componente).join('; ')}. Corrigir apenas este item sem eliminar a causa primária tende a repetir a falha.`);
      if (rel.tipo === 'causa_possivel' && ativos.length) h.notas.push(`Possível causa primária a investigar: ${ativos.map((id) => byId[id].componente).join('; ')}.`);
    }
  }

  const contradicoes = findContradictions(c);
  const seguranca = safetyAdvisories(c);
  const limitacoes = limitations(c);

  // Plano de testes priorizado: primeiro os que não exigem motor funcionando nem desmontagem.
  const plan = new Map();
  for (const h of hyps) {
    if (h.status === 'descartada' || h.status === 'confirmada') continue;
    if (h.status === 'aberta' && !h.informacoesAusentes.length) continue;
    for (const t of h.testesRecomendados) {
      const done = (t.registra || []).length && t.registra.every((k) => c.has(k) && !['nao_realizado', 'nao_verificado', 'nao_testado', 'desconhecido'].includes(c.val(k)));
      if (done) continue;
      const cur = plan.get(t.id) || { ...t, hipoteses: [] };
      cur.hipoteses.push(h.id);
      plan.set(t.id, cur);
    }
  }
  const custo = { relato: 0, manutencao: 1, inspecao: 2, laboratorial: 3, mecanica: 4, eletronica: 5 };
  const proximosTestes = [...plan.values()].sort((a, b) => (a.motor - b.motor) || (a.invasivo - b.invasivo) || ((custo[a.tipo] ?? 9) - (custo[b.tipo] ?? 9)) || (b.hipoteses.length - a.hipoteses.length));

  return {
    geradoEm: new Date().toISOString(),
    hipoteses: hyps,
    confirmadas: hyps.filter((h) => h.status === 'confirmada'),
    contradicoes, seguranca, limitacoes, proximosTestes,
    pressaoOleo: oilPressureStatus(c),
    casosSemelhantes: similarCases(c, previousCases),
    resumoEvidencias: summarize(evidences),
    aviso: 'Hipóteses são classificadas por evidências, sem percentuais. Um código de falha isolado nunca confirma um diagnóstico.',
  };
}

function findContradictions(c) {
  const out = [];
  const p = oilPressureStatus(c);
  if (p.status === 'conforme' && c.val('relato.alerta_oleo_tipo') === 'pressao_vermelho') out.push('Alerta de PRESSÃO relatado, mas pressão mecânica medida conforme especificação → favorece falha de sensor/circuito/indicação.');
  if (p.status === 'conforme' && c.anyDtc(['P0524']).length) out.push('ECU registra P0524 (pressão muito baixa), mas a medição mecânica está conforme → investigar sensor/circuito ou condição intermitente.');
  if (p.status === 'abaixo' && c.dtcRead() && !c.anyDtc(['P0520', 'P0521', 'P0522', 'P0523', 'P0524']).length) out.push('Pressão mecânica abaixo da especificação sem DTC de pressão na ECU: o sistema pode usar interruptor sem diagnóstico de circuito — ausência de DTC não indica pressão normal.');
  const rel = c.val('relato.nivel_oleo_vareta'); const ins = c.val('inspecao.nivel_oleo');
  if (rel && ins && rel !== 'nao_verificado' && ins !== 'nao_verificado' && rel !== ins) out.push(`Nível relatado (${rel}) difere do nível conferido pelo técnico (${ins}).`);
  if (c.is('relato.agua_no_oleo', false) && c.val('laboratorio.agua_glicol') === 'presente') out.push('Relato de ausência de mistura água/óleo contradiz laudo com água/glicol presente.');
  const mil = c.ev.filter((e) => e.chave === 'mil').some((e) => e.valor === true);
  if (mil && c.dtcRead() && !c.dtcs('armazenado').length) out.push('MIL acesa segundo a ECU, mas nenhum DTC armazenado lido: possível DTC em outro módulo, leitura incompleta ou limitação do adaptador.');
  if (c.is('relato.mil_acesa', true) && c.ev.some((e) => e.chave === 'mil') && !mil) out.push('Relato de MIL acesa, mas a ECU informa MIL apagada (PID 01): confirmar qual luz está acesa no painel.');
  if (c.is('relato.alerta_oleo', true) && c.dtcRead() && !c.anyDtc(['P0520', 'P0521', 'P0522', 'P0523', 'P0524']).length) out.push('Alerta de óleo relatado sem DTC de pressão na ECU do motor: o alerta pode ser gerado por interruptor ligado a outro módulo/painel, por indicador de manutenção, ou o DTC pode não ser genérico. Não descarta pressão baixa.');
  if (c.val('relato.partida_tipo') === 'giro_lento' && c.val('mecanica.bateria_teste_carga') === 'aprovada' && c.val('mecanica.motor_partida_teste') === 'ok') out.push('Giro lento com bateria e motor de partida aprovados: investigar arrasto mecânico interno.');
  return out;
}

function safetyAdvisories(c) {
  const out = [];
  const pressureAlert = c.is('relato.alerta_oleo', true) && c.val('relato.alerta_oleo_tipo') !== 'manutencao' && c.val('relato.alerta_oleo_tipo') !== 'nivel';
  const p = oilPressureStatus(c);
  if ((pressureAlert && c.is('relato.ruido_motor', true)) || c.anyDtc(['P0524']).length || p.status === 'abaixo') {
    out.push({ nivel: 'critico', texto: 'Possível lubrificação deficiente com ruído: NÃO rodar com o veículo. Funcionar o motor somente para medições indispensáveis (manômetro), pelo menor tempo possível. A sessão KOEO (ignição ligada, motor desligado) permite coletar evidências eletrônicas sem novas partidas.' });
  } else if (pressureAlert) {
    out.push({ nivel: 'atencao', texto: 'Alerta de óleo de natureza ainda não identificada: tratar como possível baixa pressão até medição mecânica.' });
  }
  const v = c.val('param.battery_voltage');
  if (typeof v === 'number' && v < 11.5) out.push({ nivel: 'atencao', texto: `Tensão de ${v} V no conector OBD: leituras podem ser instáveis; carregar a bateria antes de nova sessão.` });
  return out;
}

function limitations(c) {
  const out = ['Pressão de óleo não é obtida por OBD-II padronizado: apenas medição mecânica comprova pressão real.', 'Módulos fora do motor e a central do GNV não são acessíveis pelo ELM327 genérico via OBD-II.'];
  const comm = c.val('comunicacao.estado');
  if (!comm) out.push('Nenhuma sessão de comunicação com o veículo registrada: hipóteses avaliadas apenas por relato/inspeção.');
  else if (comm !== 'estabelecida') out.push(`Comunicação com o veículo: ${comm}. Dados eletrônicos ausentes não indicam ausência de falhas.`);
  if (c.is('comunicacao.interrompida', true)) out.push('Sessão eletrônica interrompida: parte dos dados não foi lida.');
  if (c.is('adaptador.utilizavel', false)) out.push('Adaptador avaliado como não plenamente utilizável — resultados eletrônicos limitados.');
  return out;
}

function features(c) {
  const f = new Set();
  for (const d of c.dtcs()) f.add('dtc:' + d);
  for (const e of c.ev) if (['relato', 'inspecao', 'laboratorial', 'mecanica'].includes(e.tipo) && (typeof e.valor === 'boolean' ? e.valor : typeof e.valor === 'string')) f.add(`${e.chave}=${e.valor}`);
  return f;
}

/** Consulta a casos resolvidos anteriores por sobreposição de características (sem probabilidade). */
export function similarCases(c, cases) {
  const mine = features(c);
  return cases.filter((k) => k.resolucao?.causaConfirmada).map((k) => {
    const theirs = new Set(k.caracteristicas || []);
    const comuns = [...mine].filter((x) => theirs.has(x));
    return { id: k.id, veiculo: k.veiculo, causa: k.resolucao.causaConfirmada, comprovacao: k.resolucao.comprovacao, comuns };
  }).filter((x) => x.comuns.length >= 2).sort((a, b) => b.comuns.length - a.comuns.length).slice(0, 5);
}

export function caseFeatures(evidences) { return [...features(new EvidenceContext(evidences))]; }

function summarize(ev) {
  const t = {};
  for (const e of ev) t[e.tipo] = (t[e.tipo] || 0) + 1;
  return t;
}
