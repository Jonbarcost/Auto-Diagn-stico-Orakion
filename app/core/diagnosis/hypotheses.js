// Hipóteses diagnósticas concorrentes. Cada regra avalia evidências e retorna
// favoráveis, contrárias e ausentes. Confirmação SOMENTE por evidência mecânica,
// de inspeção ou laboratorial — nunca apenas por DTC. Sem percentuais de confiança.
//
// Limiares marcados como "orientação geral" NÃO são especificações do fabricante.

export const GENERAL_GUIDANCE = {
  ltftNotavel: { valor: 10, texto: 'Correção de longo prazo além de ±10% indica adaptação relevante (orientação técnica geral, não especificação do fabricante).' },
  ltftNormal: { valor: 5, texto: 'Correções dentro de ±5% são geralmente consideradas pequenas (orientação técnica geral).' },
  bateriaRepouso: { valor: 12.4, texto: 'Bateria chumbo-ácido 12 V em repouso abaixo de ~12,4 V sugere carga parcial (orientação geral; com ignição ligada há cargas que reduzem a leitura).' },
  tensaoBaixaKoeo: { valor: 12.0, texto: 'Tensão abaixo de ~12,0 V com ignição ligada sugere bateria descarregada ou fuga de corrente (orientação geral).' },
};

const PRESSURE_DTC_CIRCUIT = ['P0520', 'P0522', 'P0523'];
const PRESSURE_DTC_PERF = ['P0521', 'P0524'];
const MISFIRE = ['P0300', 'P0301', 'P0302', 'P0303', 'P0304'];
const VVT = ['P0010', 'P0011', 'P0012', 'P0013', 'P0014', 'P0015', 'P0016', 'P0017'];
const INJ_CIRCUIT = ['P0200', 'P0201', 'P0202', 'P0203', 'P0204', 'P0261', 'P0262', 'P0264', 'P0265', 'P0267', 'P0268', 'P0270', 'P0271'];
const COILS = ['P0351', 'P0352', 'P0353', 'P0354'];

/** Situação da pressão de óleo medida frente à especificação documentada. */
export function oilPressureStatus(c) {
  const lenta = c.val('mecanica.pressao_oleo_lenta');
  const alta = c.val('mecanica.pressao_oleo_alta');
  const eL = c.val('mecanica.pressao_espec_lenta');
  const eA = c.val('mecanica.pressao_espec_alta');
  const fonte = c.val('mecanica.pressao_espec_fonte');
  if (lenta == null && alta == null) return { status: 'nao_medida', texto: 'Pressão de óleo não medida mecanicamente.' };
  if ((eL == null && eA == null) || !fonte) return { status: 'sem_referencia', texto: 'Pressão medida, mas sem especificação documentada do fabricante (valor + fonte): não é possível julgar.' };
  const low = (lenta != null && eL != null && lenta < eL) || (alta != null && eA != null && alta < eA);
  return { status: low ? 'abaixo' : 'conforme', texto: low ? `Pressão medida abaixo da especificação (${fonte}).` : `Pressão medida conforme especificação (${fonte}).`, lenta, alta, eL, eA };
}

const R = () => ({ favor: [], contra: [], ausentes: [], confirmada: false, descartada: false, notas: [] });

/** Indício eletrônico de pressão baixa (P0524/P0521): favorece, nunca confirma. */
function lowPressureDtc(c, r) {
  const d = c.anyDtc(PRESSURE_DTC_PERF);
  if (d.length) r.favor.push(`ECU registrou ${d.join(', ')} (pressão baixa/desempenho segundo critério do fabricante) — indício eletrônico; exige confirmação por manômetro.`);
  return d.length > 0;
}

export const HYPOTHESES = [
  {
    id: 'H_ALERTA_MANUTENCAO', sistema: 'lubrificacao', gravidade: 'baixa',
    componente: 'Indicador de manutenção / mensagem de nível (não pressão)',
    descricao: 'O alerta pode ser lembrete de troca de óleo/revisão ou aviso de nível, e não de pressão. Não explica ruído nem dificuldade de partida.',
    testes: ['T_ALERTA_ID'],
    confirmacao: 'Alerta identificado como manutenção/nível E pressão medida conforme especificação.',
    descarte: 'Alerta identificado como pressão de óleo (almotolia).',
    proximaAcao: 'Identificar exatamente o símbolo/mensagem com fotografia do painel.',
    avaliar(c) {
      const r = R(); const t = c.val('relato.alerta_oleo_tipo');
      if (t === 'manutencao' || t === 'nivel') r.favor.push(c.ref(c.last('relato.alerta_oleo_tipo')));
      if (t === 'pressao_vermelho') { r.contra.push(c.ref(c.last('relato.alerta_oleo_tipo'))); r.descartada = true; }
      if (!t || t === 'desconhecido') r.ausentes.push('Tipo exato do alerta (símbolo, cor, texto).');
      const d = c.anyDtc([...PRESSURE_DTC_CIRCUIT, ...PRESSURE_DTC_PERF]);
      if (d.length) r.contra.push(`DTC(s) de pressão de óleo presentes: ${d.join(', ')}`);
      if (c.is('relato.ruido_motor', true)) r.notas.push('Mesmo se confirmada, não explica o ruído relatado — outras hipóteses permanecem abertas.');
      if ((t === 'manutencao' || t === 'nivel') && oilPressureStatus(c).status === 'conforme') r.confirmada = true;
      return r;
    },
  },
  {
    id: 'H_SENSOR_PRESSAO', sistema: 'lubrificacao', gravidade: 'media',
    componente: 'Sensor/interruptor de pressão de óleo',
    descricao: 'Componente defeituoso gera alerta sem perda real de pressão. Não explica ruído mecânico.',
    testes: ['T_SENSOR_CHICOTE', 'T_MANOMETRO'],
    confirmacao: 'Teste do componente reprovado E pressão mecânica conforme especificação.',
    descarte: 'Componente aprovado E pressão mecânica abaixo da especificação.',
    proximaAcao: 'Medir pressão com manômetro antes de qualquer conclusão sobre o sensor.',
    avaliar(c) {
      const r = R(); const p = oilPressureStatus(c); const t = c.val('mecanica.sensor_pressao_teste');
      const d = c.anyDtc(PRESSURE_DTC_CIRCUIT);
      if (d.length) r.favor.push(`DTC de circuito: ${d.join(', ')} (indica problema elétrico do circuito, não confirma o componente)`);
      if (p.status === 'conforme' && c.is('relato.alerta_oleo', true)) r.favor.push('Alerta presente com pressão mecânica conforme: ' + p.texto);
      if (p.status === 'abaixo') r.contra.push(p.texto);
      if (t === 'defeito') r.favor.push(c.ref(c.last('mecanica.sensor_pressao_teste')));
      if (t === 'ok') r.contra.push(c.ref(c.last('mecanica.sensor_pressao_teste')));
      if (c.is('relato.ruido_motor', true)) r.contra.push('Ruído anormal relatado não é explicado por falha do sensor.');
      if (c.anyDtc(PRESSURE_DTC_PERF).length) r.notas.push('P0524/P0521 também pode resultar de sensor com leitura incorreta: somente o manômetro diferencia.');
      if (p.status === 'nao_medida' || p.status === 'sem_referencia') r.ausentes.push(p.texto);
      if (!t || t === 'nao_realizado') r.ausentes.push('Teste do sensor/interruptor conforme esquema do fabricante.');
      if (t === 'defeito' && p.status === 'conforme') r.confirmada = true;
      if (t === 'ok' && p.status === 'abaixo') r.descartada = true;
      return r;
    },
  },
  {
    id: 'H_CHICOTE_SENSOR', sistema: 'lubrificacao', gravidade: 'media',
    componente: 'Conector/chicote do sensor de pressão',
    descricao: 'Conector deslocado, danificado ou contaminado (por exemplo, durante a troca de óleo) pode gerar alerta intermitente.',
    testes: ['T_SENSOR_CHICOTE'],
    confirmacao: 'Defeito físico constatado no conector/chicote E pressão mecânica conforme.',
    descarte: 'Conector e chicote aprovados na inspeção.',
    proximaAcao: 'Inspecionar conector e chicote com ignição desligada.',
    avaliar(c) {
      const r = R(); const ch = c.val('mecanica.chicote_sensor'); const p = oilPressureStatus(c);
      const d = c.anyDtc(PRESSURE_DTC_CIRCUIT);
      if (d.length) r.favor.push(`DTC de circuito: ${d.join(', ')}`);
      if (c.is('manutencao.troca_oleo_recente', true) && c.is('relato.alerta_oleo', true)) r.favor.push('Alerta surgiu após intervenção recente na região do filtro (manipulação possível — indício circunstancial).');
      if (c.val('relato.alerta_comportamento') === 'intermitente') r.favor.push('Alerta intermitente sem padrão de temperatura/rotação.');
      if (ch === 'defeito') r.favor.push(c.ref(c.last('mecanica.chicote_sensor')));
      if (ch === 'ok') { r.contra.push(c.ref(c.last('mecanica.chicote_sensor'))); r.descartada = true; }
      if (p.status === 'abaixo') r.contra.push(p.texto);
      if (!ch || ch === 'nao_realizado') r.ausentes.push('Inspeção do conector e chicote do sensor.');
      if (ch === 'defeito' && p.status === 'conforme') r.confirmada = true;
      return r;
    },
  },
  {
    id: 'H_FILTRO', sistema: 'lubrificacao', gravidade: 'alta',
    componente: 'Filtro de óleo (incompatível, defeituoso ou junta dupla)',
    descricao: 'Filtro fora do catálogo, com válvula antirretorno/alívio inadequada, defeito de fabricação ou junta antiga remanescente pode reduzir pressão, causar vazamento ou ruído na partida.',
    testes: ['T_DOC_MANUTENCAO', 'T_FILTRO_ABERTO', 'T_MANOMETRO', 'T_TROCA_CORRETIVA'],
    confirmacao: 'Filtro não conforme ou junta dupla constatada E pressão normalizada após substituição por filtro conforme.',
    descarte: 'Filtro conforme, sem junta dupla, e pressão inalterada após substituição.',
    proximaAcao: 'Conferir o código do filtro instalado contra o catálogo para este motor.',
    avaliar(c) {
      const r = R(); lowPressureDtc(c, r); const fc = c.val('manutencao.filtro_conforme'); const jd = c.val('inspecao.filtro_junta_dupla'); const p = oilPressureStatus(c); const pc = c.val('mecanica.pressao_apos_correcao');
      if (c.is('manutencao.troca_oleo_recente', true) && c.is('relato.alerta_oleo', true)) {
        const dias = c.val('relato.alerta_dias_apos_troca');
        r.favor.push(`Alerta surgiu após troca de óleo e filtro${dias != null ? ` (~${dias} dias depois)` : ''}, sem alerta prévio — relação temporal com a intervenção.`);
      }
      if (fc === 'nao') r.favor.push(c.ref(c.last('manutencao.filtro_conforme')));
      if (fc === 'sim') r.contra.push(c.ref(c.last('manutencao.filtro_conforme')));
      if (jd === 'sim') r.favor.push(c.ref(c.last('inspecao.filtro_junta_dupla')));
      if (jd === 'nao') r.contra.push(c.ref(c.last('inspecao.filtro_junta_dupla')));
      if (c.val('relato.ruido_quando') === 'partida_fria') r.favor.push('Ruído na partida a frio que diminui: compatível com drenagem do filtro (válvula antirretorno), entre outras causas.');
      if (p.status === 'abaixo') r.favor.push(p.texto);
      if (p.status === 'conforme') r.contra.push(p.texto);
      if (!c.has('manutencao.filtro_codigo')) r.ausentes.push('Código/marca do filtro instalado.');
      if (!fc || fc === 'nao_verificado') r.ausentes.push('Conformidade do filtro com o catálogo para este motor.');
      if (p.status !== 'abaixo' && p.status !== 'conforme') r.ausentes.push(p.texto);
      if ((fc === 'nao' || jd === 'sim') && pc === 'normalizada') r.confirmada = true;
      if (fc === 'sim' && jd !== 'sim' && pc === 'inalterada') r.descartada = true;
      return r;
    },
  },
  {
    id: 'H_OLEO_ESPEC_NIVEL', sistema: 'lubrificacao', gravidade: 'alta',
    componente: 'Lubrificante (especificação, volume ou nível)',
    descricao: 'Viscosidade/norma diferente da exigida, volume incorreto (excesso causa aeração; falta reduz pressão) ou produto adulterado.',
    testes: ['T_DOC_MANUTENCAO', 'T_VARETA', 'T_LAB_OLEO', 'T_TROCA_CORRETIVA'],
    confirmacao: 'Óleo não conforme ou nível incorreto constatado E pressão normalizada após correção.',
    descarte: 'Óleo conforme documentado, nível correto e viscosidade laboratorial normal.',
    proximaAcao: 'Obter nota fiscal/OS da troca e comparar com a especificação do manual.',
    avaliar(c) {
      const r = R(); lowPressureDtc(c, r); const oc = c.val('manutencao.oleo_conforme'); const niv = c.val('inspecao.nivel_oleo') ?? c.val('relato.nivel_oleo_vareta');
      const asp = c.val('inspecao.oleo_aspecto'); const visc = c.val('laboratorio.viscosidade'); const pc = c.val('mecanica.pressao_apos_correcao');
      if (oc === 'nao') r.favor.push(c.ref(c.last('manutencao.oleo_conforme')));
      if (oc === 'sim') r.contra.push(c.ref(c.last('manutencao.oleo_conforme')));
      if (niv === 'acima' || niv === 'abaixo') r.favor.push(`Nível de óleo ${niv} do especificado.`);
      if (niv === 'normal') r.contra.push(`Nível de óleo informado como normal${c.has('inspecao.nivel_oleo') ? ' (inspeção técnica)' : ' (relato — não conferido por técnico)'}.`);
      if (asp === 'espuma') r.favor.push('Óleo com espuma: compatível com aeração (excesso de nível, entre outras causas).');
      if (visc === 'reduzida' || visc === 'aumentada') r.favor.push(`Viscosidade laboratorial ${visc}.`);
      if (visc === 'normal') r.contra.push('Viscosidade laboratorial dentro do grau.');
      if (c.is('manutencao.troca_oleo_recente', true)) r.favor.push('Lubrificante foi substituído imediatamente antes do surgimento do alerta (relação temporal).');
      if (!oc || oc === 'nao_verificado') r.ausentes.push('Comprovação documental da especificação do óleo usado x manual (a informação "óleo adequado" ainda é apenas relato).');
      if (!c.has('manutencao.oleo_especificacao_manual')) r.ausentes.push('Especificação do manual do veículo com referência (edição/página).');
      if (!c.has('inspecao.nivel_oleo')) r.ausentes.push('Nível conferido por técnico (veículo nivelado, motor frio).');
      if ((oc === 'nao' || niv === 'acima' || niv === 'abaixo') && pc === 'normalizada') r.confirmada = true;
      if (oc === 'sim' && niv === 'normal' && visc === 'normal') r.descartada = true;
      return r;
    },
  },
  {
    id: 'H_DILUICAO_COMBUSTIVEL', sistema: 'lubrificacao', gravidade: 'alta',
    componente: 'Contaminação/diluição do óleo por combustível',
    descricao: 'Combustível no cárter reduz a viscosidade e a pressão, podendo causar ruído e desgaste. Pode ser consequência de mistura rica, injetor com vazamento, falhas de combustão ou partidas frias frequentes com etanol.',
    testes: ['T_VARETA', 'T_LAB_OLEO', 'T_INJETORES'],
    confirmacao: 'Laudo laboratorial com diluição por combustível elevada.',
    descarte: 'Laudo laboratorial com diluição dentro do limite.',
    proximaAcao: 'Coletar amostra do óleo atual para laboratório e verificar cheiro de combustível.',
    relacoes: [{ tipo: 'causa_possivel', de: ['H_INJETOR', 'H_COMBUSTIVEL_QUALIDADE', 'H_IGNICAO', 'H_GNV_INTERFERENCIA'] }],
    avaliar(c) {
      const r = R(); lowPressureDtc(c, r); const ch = c.val('inspecao.oleo_cheiro_combustivel'); const lab = c.val('laboratorio.diluicao_combustivel'); const ltft = c.val('param.ltft1');
      if (ch === 'sim') r.favor.push(c.ref(c.last('inspecao.oleo_cheiro_combustivel')));
      if (ch === 'nao') r.contra.push(c.ref(c.last('inspecao.oleo_cheiro_combustivel')));
      if (c.val('inspecao.oleo_aspecto') === 'muito_fino') r.favor.push('Óleo com aspecto muito fino.');
      if (c.val('laboratorio.viscosidade') === 'reduzida') r.favor.push('Viscosidade laboratorial reduzida.');
      if (lab === 'elevada') { r.favor.push(c.ref(c.last('laboratorio.diluicao_combustivel'))); r.confirmada = true; }
      if (lab === 'normal') { r.contra.push(c.ref(c.last('laboratorio.diluicao_combustivel'))); r.descartada = true; }
      if (c.is('relato.usa_etanol', true)) r.favor.push('Uso regular de etanol: partidas a frio com etanol tendem a aumentar a diluição (conhecimento técnico geral; não comprova o caso).');
      if (typeof ltft === 'number' && ltft <= -GENERAL_GUIDANCE.ltftNotavel.valor) r.favor.push(`LTFT B1 = ${ltft.toFixed(1)}% (ECU retirando combustível — mistura tendendo a rica).`);
      const rich = c.anyDtc(['P0172', 'P0175']); if (rich.length) r.favor.push(`DTC de mistura rica: ${rich.join(', ')}`);
      const mf = c.anyDtc(MISFIRE); if (mf.length) r.favor.push(`Falha de combustão registrada (${mf.join(', ')}): combustível não queimado pode atingir o cárter.`);
      if (c.is('relato.suspeita_combustivel', true)) r.favor.push('Suspeita de combustível irregular relatada.');
      if (!lab || lab === 'nao_testado') r.ausentes.push('Análise laboratorial de diluição do óleo.');
      if (!ch || ch === 'nao_verificado') r.ausentes.push('Verificação de cheiro de combustível no óleo.');
      return r;
    },
  },
  {
    id: 'H_PESCADOR', sistema: 'lubrificacao', gravidade: 'critica',
    componente: 'Pescador / tela de captação de óleo',
    descricao: 'Obstrução por borra, detritos ou excesso de vedante restringe a sucção da bomba — pressão cai especialmente em rotação elevada.',
    testes: ['T_MANOMETRO', 'T_CARTER'],
    confirmacao: 'Pescador obstruído constatado na remoção do cárter.',
    descarte: 'Pescador livre na inspeção.',
    proximaAcao: 'Depende de medição com manômetro; inspeção exige remoção do cárter.',
    avaliar(c) {
      const r = R(); lowPressureDtc(c, r); const pe = c.val('inspecao.pescador'); const p = oilPressureStatus(c);
      if (p.status === 'abaixo') r.favor.push(p.texto);
      if (p.status === 'conforme') r.contra.push(p.texto);
      if (c.is('inspecao.borra_carter', 'sim') || c.val('inspecao.oleo_aspecto') === 'borra') r.favor.push('Borra constatada.');
      if (c.is('manutencao.carter_removido', true)) r.favor.push('Cárter removido/vedante aplicado recentemente (excesso de vedante pode obstruir a tela).');
      if (pe === 'obstruido') { r.favor.push(c.ref(c.last('inspecao.pescador'))); r.confirmada = true; }
      if (pe === 'ok') { r.contra.push(c.ref(c.last('inspecao.pescador'))); r.descartada = true; }
      if (p.status !== 'abaixo' && p.status !== 'conforme') r.ausentes.push(p.texto);
      if (!pe || pe === 'nao_verificado') r.ausentes.push('Inspeção do pescador (requer remoção do cárter).');
      return r;
    },
  },
  {
    id: 'H_BOMBA_OLEO', sistema: 'lubrificacao', gravidade: 'critica',
    componente: 'Bomba de óleo / válvula reguladora',
    descricao: 'Desgaste da bomba ou válvula reguladora travada aberta reduz a pressão em toda a faixa de rotação.',
    testes: ['T_MANOMETRO', 'T_CARTER'],
    confirmacao: 'Defeito constatado na bomba/válvula reguladora.',
    descarte: 'Bomba e válvula dentro das tolerâncias.',
    proximaAcao: 'Medir pressão com manômetro em duas rotações.',
    avaliar(c) {
      const r = R(); lowPressureDtc(c, r); const b = c.val('inspecao.bomba_oleo'); const p = oilPressureStatus(c);
      if (p.status === 'abaixo') r.favor.push(p.texto);
      if (p.status === 'conforme') r.contra.push(p.texto);
      if (c.val('mecanica.pressao_apos_correcao') === 'inalterada') r.favor.push('Pressão inalterada após substituição de óleo e filtro conformes.');
      if (b === 'defeito') { r.favor.push(c.ref(c.last('inspecao.bomba_oleo'))); r.confirmada = true; }
      if (b === 'ok') { r.contra.push(c.ref(c.last('inspecao.bomba_oleo'))); r.descartada = true; }
      if (p.status !== 'abaixo' && p.status !== 'conforme') r.ausentes.push(p.texto);
      return r;
    },
  },
  {
    id: 'H_BRONZINAS', sistema: 'lubrificacao', gravidade: 'critica',
    componente: 'Bronzinas, mancais e virabrequim',
    descricao: 'Folga excessiva por desgaste reduz pressão (principalmente a quente) e gera batida metálica. Pode ser CONSEQUÊNCIA de lubrificação deficiente — inclusive dos ~500 km rodados com alerta.',
    testes: ['T_ESTETOSCOPIO', 'T_LAB_OLEO', 'T_FILTRO_ABERTO', 'T_GIRO_MANUAL', 'T_CARTER'],
    confirmacao: 'Desgaste de bronzinas/mancais constatado na inspeção com medição de folga.',
    descarte: 'Bronzinas sem desgaste anormal na inspeção.',
    proximaAcao: 'Não funcionar o motor além do necessário para medições; coletar óleo para metais de desgaste.',
    relacoes: [{ tipo: 'consequencia_possivel', de: ['H_FILTRO', 'H_OLEO_ESPEC_NIVEL', 'H_DILUICAO_COMBUSTIVEL', 'H_PESCADOR', 'H_BOMBA_OLEO'] }],
    avaliar(c) {
      const r = R(); lowPressureDtc(c, r); const br = c.val('inspecao.bronzinas'); const p = oilPressureStatus(c);
      if (c.val('relato.ruido_tipo') === 'batida_metalica_grave') r.favor.push('Ruído descrito como batida metálica grave.');
      if (c.val('mecanica.ruido_localizacao') === 'inferior_bloco') r.favor.push('Ruído localizado na parte inferior do bloco.');
      if (['cabecote', 'acessorios'].includes(c.val('mecanica.ruido_localizacao'))) r.contra.push(`Ruído localizado em ${c.val('mecanica.ruido_localizacao')}.`);
      if (c.val('inspecao.filtro_particulas') === 'nao_ferrosa') r.favor.push('Partículas não ferrosas no filtro (material típico de bronzinas).');
      if (c.val('inspecao.filtro_particulas') === 'nao') r.contra.push('Filtro sem partículas.');
      if (c.val('laboratorio.metais_desgaste') === 'elevado') r.favor.push('Metais de desgaste elevados no laudo.');
      if (c.val('laboratorio.metais_desgaste') === 'normal') r.contra.push('Metais de desgaste normais no laudo.');
      if (c.val('mecanica.giro_manual_motor') === 'pesado') r.favor.push('Giro manual pesado/com pontos de travamento.');
      if (c.val('mecanica.giro_manual_motor') === 'livre') r.contra.push('Giro manual livre e uniforme.');
      if (c.val('relato.partida_tipo') === 'giro_lento' && c.val('mecanica.bateria_teste_carga') === 'aprovada') r.favor.push('Partida com giro lento e bateria aprovada: possível arrasto mecânico interno.');
      if (p.status === 'abaixo') r.favor.push(p.texto);
      const km = c.val('relato.km_apos_alerta');
      if (c.is('relato.alerta_oleo', true) && km) r.notas.push(`Veículo rodou ~${km} km com alerta ativo: se a pressão real estava baixa, há risco de dano já instalado.`);
      if (br === 'desgaste') { r.favor.push(c.ref(c.last('inspecao.bronzinas'))); r.confirmada = true; }
      if (br === 'ok') { r.contra.push(c.ref(c.last('inspecao.bronzinas'))); r.descartada = true; }
      if (!c.has('mecanica.ruido_localizacao')) r.ausentes.push('Localização do ruído.');
      if (!c.has('laboratorio.metais_desgaste')) r.ausentes.push('Metais de desgaste em laboratório.');
      return r;
    },
  },
  {
    id: 'H_TUCHOS_CABECOTE', sistema: 'lubrificacao', gravidade: 'media',
    componente: 'Componentes hidráulicos do cabeçote (tuchos/atuadores dependentes de óleo)',
    descricao: 'Componentes hidráulicos do trem de válvulas são sensíveis à pressão, à aeração e à viscosidade do óleo; geram estalos no cabeçote.',
    testes: ['T_ESTETOSCOPIO', 'T_DOC_MANUTENCAO'],
    confirmacao: 'Componente defeituoso constatado em inspeção.',
    descarte: 'Ruído localizado fora do cabeçote e componentes normais.',
    proximaAcao: 'Localizar o ruído.',
    avaliar(c) {
      const r = R(); const t = c.val('inspecao.tuchos');
      if (c.val('relato.ruido_tipo') === 'estalo_cabecote') r.favor.push('Ruído descrito como estalo no cabeçote.');
      if (c.val('mecanica.ruido_localizacao') === 'cabecote') r.favor.push('Ruído localizado no cabeçote.');
      if (['inferior_bloco', 'acessorios'].includes(c.val('mecanica.ruido_localizacao'))) r.contra.push('Ruído localizado fora do cabeçote.');
      if (t === 'defeito') { r.favor.push(c.ref(c.last('inspecao.tuchos'))); r.confirmada = true; }
      if (t === 'ok') { r.contra.push(c.ref(c.last('inspecao.tuchos'))); r.descartada = true; }
      if (!c.has('relato.ruido_tipo') || c.val('relato.ruido_tipo') === 'desconhecido') r.ausentes.push('Característica do ruído.');
      r.notas.push('A arquitetura exata do trem de válvulas deste motor deve ser confirmada na documentação do fabricante.');
      return r;
    },
  },
  {
    id: 'H_SINCRONISMO_VVT', sistema: 'motor', gravidade: 'alta',
    componente: 'Sincronismo e variador de fase do comando',
    descricao: 'Desvio de sincronismo ou falha do variador (que depende de pressão de óleo) gera DTCs de correlação/posição, ruído frontal e dificuldade de partida. DTCs de VVT podem ser consequência de pressão de óleo baixa.',
    testes: ['T_SINCRONISMO', 'T_ESTETOSCOPIO', 'T_MANUAL_DTC'],
    confirmacao: 'Sincronismo fora de ponto ou desgaste constatado na inspeção.',
    descarte: 'Sincronismo correto na inspeção e ausência de DTCs de correlação.',
    proximaAcao: 'Verificar DTCs de correlação/posição do comando; inspecionar sincronismo se presentes.',
    relacoes: [{ tipo: 'consequencia_possivel', de: ['H_OLEO_ESPEC_NIVEL', 'H_FILTRO', 'H_BOMBA_OLEO', 'H_PESCADOR'] }],
    avaliar(c) {
      const r = R(); const d = c.anyDtc(VVT); const s = c.val('mecanica.sincronismo');
      if (d.length) r.favor.push(`DTC(s) de posição/correlação do comando: ${d.join(', ')}`);
      else if (c.dtcRead()) r.contra.push('Nenhum DTC de correlação/posição do comando nos códigos lidos.');
      if (c.val('mecanica.ruido_localizacao') === 'frontal_sincronismo') r.favor.push('Ruído localizado na região do sincronismo.');
      if (c.val('relato.partida_tipo') === 'gira_normal_demora') r.favor.push('Motor gira normalmente mas demora a pegar (compatível, entre outras causas).');
      if (s === 'fora') { r.favor.push(c.ref(c.last('mecanica.sincronismo'))); r.confirmada = true; }
      if (s === 'ok' && !d.length) { r.contra.push(c.ref(c.last('mecanica.sincronismo'))); r.descartada = true; }
      if (!c.dtcRead()) r.ausentes.push('Leitura de DTCs da ECU do motor.');
      return r;
    },
  },
  {
    id: 'H_BATERIA_PARTIDA', sistema: 'eletrica', gravidade: 'media',
    componente: 'Bateria, cabos e motor de partida',
    descricao: 'Bateria descarregada/degradada ou motor de partida com consumo elevado causam giro lento. Subtensão também provoca alertas espúrios em módulos.',
    testes: ['T_PARTIDA_ID', 'T_BATERIA'],
    confirmacao: 'Bateria reprovada no teste de carga ou motor de partida reprovado.',
    descarte: 'Bateria e motor de partida aprovados.',
    proximaAcao: 'Testar bateria e caracterizar a partida.',
    avaliar(c) {
      const r = R(); const v = c.val('param.battery_voltage'); const pt = c.val('relato.partida_tipo'); const bt = c.val('mecanica.bateria_teste_carga'); const mp = c.val('mecanica.motor_partida_teste');
      if (pt === 'giro_lento') r.favor.push('Motor de partida gira devagar.');
      if (pt === 'gira_normal_demora' || pt === 'falha_apos_partir') r.contra.push('Motor de partida gira normalmente — dificuldade não parece elétrica.');
      if (typeof v === 'number' && v < GENERAL_GUIDANCE.tensaoBaixaKoeo.valor) r.favor.push(`Tensão no conector OBD ${v} V (ATRV): ${GENERAL_GUIDANCE.tensaoBaixaKoeo.texto}`);
      else if (typeof v === 'number' && v >= GENERAL_GUIDANCE.bateriaRepouso.valor) r.contra.push(`Tensão no conector OBD ${v} V (ATRV) — sem indício de subtensão em repouso.`);
      const d = c.anyDtc(['P0562', 'P0560']); if (d.length) r.favor.push(`DTC de tensão: ${d.join(', ')}`);
      if (bt === 'reprovada') { r.favor.push(c.ref(c.last('mecanica.bateria_teste_carga'))); r.confirmada = true; }
      if (mp === 'defeito') { r.favor.push(c.ref(c.last('mecanica.motor_partida_teste'))); r.confirmada = true; }
      if (bt === 'aprovada') r.contra.push(c.ref(c.last('mecanica.bateria_teste_carga')));
      if (bt === 'aprovada' && mp === 'ok') r.descartada = true;
      if (!pt || pt === 'desconhecido') r.ausentes.push('Tipo de dificuldade de partida (giro lento x demora a pegar).');
      if (!bt || bt === 'nao_realizado') r.ausentes.push('Teste de carga/condutância da bateria.');
      return r;
    },
  },
  {
    id: 'H_COMBUSTIVEL_QUALIDADE', sistema: 'combustivel', gravidade: 'alta',
    componente: 'Combustível contaminado, adulterado ou inadequado',
    descricao: 'Combustível fora de especificação (água, solventes, teor de etanol irregular) causa falhas de combustão, adaptação anormal e dificuldade de partida; pode diluir o óleo.',
    testes: ['T_COMBUSTIVEL_AMOSTRA', 'T_TELEMETRIA'],
    confirmacao: 'Amostra do tanque não conforme em análise.',
    descarte: 'Amostra do tanque conforme.',
    proximaAcao: 'Coletar amostra do combustível do tanque antes de novo abastecimento.',
    avaliar(c) {
      const r = R(); const lab = c.val('laboratorio.combustivel_conforme'); const ltft = c.val('param.ltft1');
      if (c.is('relato.suspeita_combustivel', true)) r.favor.push('Suspeita de combustível irregular relatada (relato).');
      const mf = c.anyDtc(MISFIRE); if (mf.length) r.favor.push(`Falhas de combustão: ${mf.join(', ')}`);
      const mix = c.anyDtc(['P0171', 'P0172', 'P0175', 'P0170']); if (mix.length) r.favor.push(`DTC de mistura: ${mix.join(', ')}`);
      if (typeof ltft === 'number') {
        if (Math.abs(ltft) >= GENERAL_GUIDANCE.ltftNotavel.valor) r.favor.push(`LTFT B1 = ${ltft.toFixed(1)}%: adaptação relevante. ${GENERAL_GUIDANCE.ltftNotavel.texto}`);
        else if (Math.abs(ltft) <= GENERAL_GUIDANCE.ltftNormal.valor) r.contra.push(`LTFT B1 = ${ltft.toFixed(1)}%: adaptação pequena.`);
      }
      const mt = c.misfireTotal(); if (mt && mt.total > 0) r.favor.push(`Modo 06 registra falhas de combustão (${mt.porCilindro.join('; ')}).`);
      if (c.val('relato.partida_tipo') === 'gira_normal_demora') r.favor.push('Gira normal mas demora a pegar.');
      if (lab === 'nao') { r.favor.push(c.ref(c.last('laboratorio.combustivel_conforme'))); r.confirmada = true; }
      if (lab === 'sim') { r.contra.push(c.ref(c.last('laboratorio.combustivel_conforme'))); r.descartada = true; }
      if (!lab || lab === 'nao_testado') r.ausentes.push('Análise de amostra do combustível do tanque.');
      if (typeof ltft !== 'number') r.ausentes.push('Correção de longo prazo (PID 07) não obtida.');
      r.notas.push('Em motores flex a ECU adapta-se à proporção etanol/gasolina; adaptação anômala logo após abastecimento é indício, não prova.');
      return r;
    },
  },
  {
    id: 'H_INJETOR', sistema: 'combustivel', gravidade: 'alta',
    componente: 'Injetores (vazamento, vazão irregular ou circuito)',
    descricao: 'Injetor gotejando enriquece a mistura, dificulta partida a quente/frio e dilui o óleo. DTC de circuito indica problema elétrico.',
    testes: ['T_INJETORES', 'T_MANUAL_DTC'],
    confirmacao: 'Injetor reprovado em bancada.',
    descarte: 'Injetores aprovados em bancada.',
    proximaAcao: 'Correlacionar com LTFT, falhas e diluição do óleo antes de remover injetores.',
    avaliar(c) {
      const r = R(); const t = c.val('mecanica.injetores_teste'); const ltft = c.val('param.ltft1');
      const d = c.anyDtc(INJ_CIRCUIT); if (d.length) r.favor.push(`DTC de circuito de injetor: ${d.join(', ')}`);
      if (typeof ltft === 'number' && ltft <= -GENERAL_GUIDANCE.ltftNotavel.valor) r.favor.push(`LTFT B1 = ${ltft.toFixed(1)}% (mistura rica).`);
      if (c.val('inspecao.oleo_cheiro_combustivel') === 'sim') r.favor.push('Cheiro de combustível no óleo.');
      const mf = c.anyDtc(MISFIRE.slice(1)); if (mf.length) r.favor.push(`Falha de combustão em cilindro específico: ${mf.join(', ')}`);
      if (t === 'vazamento' || t === 'vazao_irregular') { r.favor.push(c.ref(c.last('mecanica.injetores_teste'))); r.confirmada = true; }
      if (t === 'ok') { r.contra.push(c.ref(c.last('mecanica.injetores_teste'))); r.descartada = true; }
      return r;
    },
  },
  {
    id: 'H_IGNICAO', sistema: 'combustivel', gravidade: 'media',
    componente: 'Ignição (velas, bobinas)',
    descricao: 'Falhas de ignição geram falhas de combustão, perda de força e combustível não queimado. Uso de GNV exige mais do sistema de ignição.',
    testes: ['T_IGNICAO'],
    confirmacao: 'Vela/bobina reprovada.',
    descarte: 'Velas e bobinas aprovadas.',
    proximaAcao: 'Verificar Modo 06 de falhas por cilindro.',
    avaliar(c) {
      const r = R(); const t = c.val('mecanica.ignicao_teste');
      const d = c.anyDtc(COILS); if (d.length) r.favor.push(`DTC de bobina: ${d.join(', ')}`);
      const mf = c.anyDtc(MISFIRE); if (mf.length) r.favor.push(`Falha de combustão: ${mf.join(', ')}`);
      const mt = c.misfireTotal(); if (mt && mt.total > 0) r.favor.push(`Modo 06: ${mt.porCilindro.join('; ')}`);
      if (mt && mt.total === 0) r.contra.push('Modo 06 sem contagem de falhas de combustão.');
      if (c.is('relato.gnv_instalado', true)) r.notas.push('GNV instalado: combustão do gás exige maior tensão de ignição (conhecimento técnico geral).');
      if (t === 'defeito') { r.favor.push(c.ref(c.last('mecanica.ignicao_teste'))); r.confirmada = true; }
      if (t === 'ok') { r.contra.push(c.ref(c.last('mecanica.ignicao_teste'))); r.descartada = true; }
      return r;
    },
  },
  {
    id: 'H_GNV_INTERFERENCIA', sistema: 'gnv', gravidade: 'media',
    componente: 'Sistema GNV (instalação, emulador, fiação, variador de avanço)',
    descricao: 'Instalação GNV intercepta sinais de injetores e pode afetar adaptação, ignição e partida. A central do kit é independente e não é acessível pelo ELM327 genérico.',
    testes: ['T_GNV'],
    confirmacao: 'Instalação irregular constatada E sintomas desaparecem rodando sem GNV.',
    descarte: 'GNV não instalado, ou instalação regular com sintomas persistindo sem GNV.',
    proximaAcao: 'Inspecionar instalação; testar somente com combustível líquido.',
    avaliar(c) {
      const r = R(); const g = c.val('relato.gnv_instalado'); const i = c.val('inspecao.gnv_instalacao'); const t = c.val('mecanica.teste_sem_gnv');
      if (g === false) { r.contra.push('GNV não instalado.'); r.descartada = true; return r; }
      if (g === true) r.favor.push('Kit GNV instalado posteriormente (intervenção no sistema original).');
      const d = c.anyDtc(INJ_CIRCUIT); if (d.length) r.favor.push(`DTC de circuito de injetor (emuladores GNV atuam neste circuito): ${d.join(', ')}`);
      if (c.val('relato.combustivel_no_evento') === 'gnv') r.favor.push('Sintomas surgiram rodando com GNV.');
      if (i === 'irregular') r.favor.push(c.ref(c.last('inspecao.gnv_instalacao')));
      if (i === 'ok') r.contra.push(c.ref(c.last('inspecao.gnv_instalacao')));
      if (t === 'sintomas_desaparecem') r.favor.push(c.ref(c.last('mecanica.teste_sem_gnv')));
      if (t === 'sintomas_persistem') r.contra.push(c.ref(c.last('mecanica.teste_sem_gnv')));
      if (i === 'irregular' && t === 'sintomas_desaparecem') r.confirmada = true;
      if (i === 'ok' && t === 'sintomas_persistem') r.descartada = true;
      r.ausentes.push('Dados da central do kit GNV (requer interface/software do fabricante do kit).');
      return r;
    },
  },
  {
    id: 'H_ARREFECIMENTO_OLEO', sistema: 'arrefecimento', gravidade: 'critica',
    componente: 'Junta do cabeçote / trocador de calor (contaminação por líquido de arrefecimento)',
    descricao: 'Líquido de arrefecimento no óleo destrói a lubrificação.',
    testes: ['T_VARETA', 'T_LAB_OLEO'],
    confirmacao: 'Água/glicol presente no laudo laboratorial.',
    descarte: 'Água/glicol ausente no laudo laboratorial.',
    proximaAcao: 'Incluir água/glicol na análise do óleo.',
    avaliar(c) {
      const r = R(); const lab = c.val('laboratorio.agua_glicol');
      if (c.is('relato.agua_no_oleo', true)) r.favor.push('Relato de mistura de líquido de arrefecimento com óleo.');
      if (c.is('relato.agua_no_oleo', false)) r.contra.push('Não foi observada mistura de líquido de arrefecimento com óleo (relato).');
      if (c.val('inspecao.oleo_aspecto') === 'leitoso') r.favor.push('Óleo com aspecto leitoso.');
      if (c.is('relato.perda_arrefecimento', true)) r.favor.push('Perda de líquido de arrefecimento.');
      const d = c.anyDtc(['P0217', 'P0128', 'P0116']); if (d.length) r.favor.push(`DTC de arrefecimento: ${d.join(', ')}`);
      if (lab === 'presente') { r.favor.push(c.ref(c.last('laboratorio.agua_glicol'))); r.confirmada = true; }
      if (lab === 'ausente') { r.contra.push(c.ref(c.last('laboratorio.agua_glicol'))); r.descartada = true; }
      return r;
    },
  },
];
