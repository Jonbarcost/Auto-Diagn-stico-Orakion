// Catálogo de fatos que o operador pode registrar manualmente. Fonte única para formulários
// da interface e para as regras do motor de diagnóstico.

const sel = (...pairs) => pairs.map(([v, l]) => ({ v, l }));
const SN = sel(['sim', 'Sim'], ['nao', 'Não'], ['nao_verificado', 'Não verificado']);
const OKD = (bad = 'defeito', badL = 'Defeito constatado') => sel(['ok', 'Normal / aprovado'], [bad, badL], ['nao_realizado', 'Não realizado']);

export const FACTS = [
  // Relato
  { chave: 'relato.alerta_oleo', tipo: 'relato', grupo: 'Relato', label: 'Alerta de óleo aceso no painel', kind: 'bool' },
  { chave: 'relato.alerta_oleo_tipo', tipo: 'relato', grupo: 'Relato', label: 'Qual alerta exatamente?', kind: 'select', options: sel(['pressao_vermelho', 'Símbolo de almotolia (pressão), normalmente vermelho'], ['manutencao', 'Mensagem/ícone de troca de óleo ou revisão'], ['nivel', 'Mensagem de nível de óleo'], ['desconhecido', 'Não sei identificar']) },
  { chave: 'relato.alerta_comportamento', tipo: 'relato', grupo: 'Relato', label: 'Quando o alerta aparece', kind: 'select', options: sel(['permanente', 'Permanente com motor funcionando'], ['marcha_lenta_quente', 'Em marcha lenta com motor quente'], ['partida', 'Somente logo após a partida'], ['intermitente', 'Intermitente, sem padrão'], ['desconhecido', 'Não observado']) },
  { chave: 'relato.alerta_dias_apos_troca', tipo: 'relato', grupo: 'Relato', label: 'Dias entre a troca de óleo e o alerta', kind: 'number', unidade: 'dias' },
  { chave: 'relato.km_apos_alerta', tipo: 'relato', grupo: 'Relato', label: 'Quilometragem rodada com o alerta', kind: 'number', unidade: 'km' },
  { chave: 'relato.nivel_oleo_vareta', tipo: 'relato', grupo: 'Relato', label: 'Nível de óleo na vareta (relato)', kind: 'select', options: sel(['normal', 'Normal'], ['abaixo', 'Abaixo do mínimo'], ['acima', 'Acima do máximo'], ['nao_verificado', 'Não verificado']) },
  { chave: 'relato.ruido_motor', tipo: 'relato', grupo: 'Relato', label: 'Ruído anormal no motor', kind: 'bool' },
  { chave: 'relato.ruido_tipo', tipo: 'relato', grupo: 'Relato', label: 'Característica do ruído', kind: 'select', options: sel(['batida_metalica_grave', 'Batida metálica grave (parte inferior)'], ['estalo_cabecote', 'Estalo/taque-taque no cabeçote'], ['chiado_correia', 'Chiado/assobio de correia'], ['desconhecido', 'Não sei descrever']) },
  { chave: 'relato.ruido_quando', tipo: 'relato', grupo: 'Relato', label: 'Quando ocorre o ruído', kind: 'select', options: sel(['partida_fria', 'Na partida a frio, depois diminui'], ['constante', 'Constante'], ['aceleracao', 'Ao acelerar / sob carga'], ['quente', 'Com motor quente'], ['desconhecido', 'Não observado']) },
  { chave: 'relato.partida_tipo', tipo: 'relato', grupo: 'Relato', label: 'Como é a dificuldade na partida', kind: 'select', options: sel(['giro_lento', 'Motor de partida gira devagar / sem força'], ['gira_normal_demora', 'Gira normal, mas demora a pegar'], ['falha_apos_partir', 'Pega, mas falha/sem força logo após'], ['normal', 'Partida normal'], ['desconhecido', 'Não sei diferenciar']) },
  { chave: 'relato.mil_acesa', tipo: 'relato', grupo: 'Relato', label: 'Luz de injeção (MIL) acesa', kind: 'bool' },
  { chave: 'relato.suspeita_combustivel', tipo: 'relato', grupo: 'Combustível', label: 'Suspeita de combustível contaminado/adulterado', kind: 'bool' },
  { chave: 'relato.usa_etanol', tipo: 'relato', grupo: 'Combustível', label: 'Uso regular de etanol', kind: 'bool' },
  { chave: 'relato.combustivel_no_evento', tipo: 'relato', grupo: 'Combustível', label: 'Combustível em uso quando surgiram os sintomas', kind: 'select', options: sel(['etanol', 'Etanol'], ['gasolina', 'Gasolina'], ['gnv', 'GNV'], ['misto', 'Mistura etanol/gasolina'], ['desconhecido', 'Desconhecido']) },
  { chave: 'relato.posto_abastecimento', tipo: 'relato', grupo: 'Combustível', label: 'Último posto / data de abastecimento', kind: 'text' },
  { chave: 'relato.gnv_instalado', tipo: 'relato', grupo: 'GNV', label: 'Kit GNV instalado', kind: 'bool' },
  { chave: 'relato.gnv_geracao', tipo: 'relato', grupo: 'GNV', label: 'Geração / fabricante do kit GNV', kind: 'text' },
  { chave: 'relato.agua_no_oleo', tipo: 'relato', grupo: 'Relato', label: 'Observada mistura de líquido de arrefecimento com óleo', kind: 'bool' },
  { chave: 'relato.perda_arrefecimento', tipo: 'relato', grupo: 'Relato', label: 'Perda de líquido de arrefecimento', kind: 'bool' },
  // Manutenção
  { chave: 'manutencao.troca_oleo_recente', tipo: 'manutencao', grupo: 'Manutenção', label: 'Troca de óleo e filtro recente', kind: 'bool' },
  { chave: 'manutencao.km_troca', tipo: 'manutencao', grupo: 'Manutenção', label: 'Quilometragem na troca', kind: 'number', unidade: 'km' },
  { chave: 'manutencao.oleo_marca', tipo: 'manutencao', grupo: 'Manutenção', label: 'Marca e produto do óleo utilizado', kind: 'text' },
  { chave: 'manutencao.oleo_especificacao', tipo: 'manutencao', grupo: 'Manutenção', label: 'Especificação do óleo utilizado (viscosidade e normas, conforme embalagem)', kind: 'text' },
  { chave: 'manutencao.oleo_especificacao_manual', tipo: 'manutencao', grupo: 'Manutenção', label: 'Especificação exigida pelo manual do veículo (com página/edição)', kind: 'text' },
  { chave: 'manutencao.oleo_conforme', tipo: 'manutencao', grupo: 'Manutenção', label: 'Óleo utilizado atende ao manual?', kind: 'select', options: SN },
  { chave: 'manutencao.oleo_volume_litros', tipo: 'manutencao', grupo: 'Manutenção', label: 'Volume de óleo colocado', kind: 'number', unidade: 'L' },
  { chave: 'manutencao.filtro_codigo', tipo: 'manutencao', grupo: 'Manutenção', label: 'Código/marca do filtro instalado', kind: 'text' },
  { chave: 'manutencao.filtro_conforme', tipo: 'manutencao', grupo: 'Manutenção', label: 'Filtro confere com o catálogo para o motor?', kind: 'select', options: SN },
  { chave: 'manutencao.carter_removido', tipo: 'manutencao', grupo: 'Manutenção', label: 'Cárter removido / vedante aplicado recentemente', kind: 'bool' },
  // Medições mecânicas
  { chave: 'mecanica.pressao_oleo_lenta', tipo: 'mecanica', grupo: 'Lubrificação', label: 'Pressão medida por manômetro — marcha lenta', kind: 'number', unidade: 'kPa' },
  { chave: 'mecanica.pressao_oleo_alta', tipo: 'mecanica', grupo: 'Lubrificação', label: 'Pressão medida por manômetro — rotação elevada', kind: 'number', unidade: 'kPa' },
  { chave: 'mecanica.pressao_rpm_alta', tipo: 'mecanica', grupo: 'Lubrificação', label: 'Rotação da medição elevada', kind: 'number', unidade: 'rpm' },
  { chave: 'mecanica.pressao_temp_oleo', tipo: 'mecanica', grupo: 'Lubrificação', label: 'Temperatura do óleo/motor durante a medição', kind: 'number', unidade: '°C' },
  { chave: 'mecanica.pressao_espec_lenta', tipo: 'mecanica', grupo: 'Lubrificação', label: 'Especificação mínima do fabricante — marcha lenta', kind: 'number', unidade: 'kPa' },
  { chave: 'mecanica.pressao_espec_alta', tipo: 'mecanica', grupo: 'Lubrificação', label: 'Especificação mínima do fabricante — rotação elevada', kind: 'number', unidade: 'kPa' },
  { chave: 'mecanica.pressao_espec_fonte', tipo: 'mecanica', grupo: 'Lubrificação', label: 'Fonte da especificação (manual, edição, página)', kind: 'text' },
  { chave: 'mecanica.pressao_apos_correcao', tipo: 'mecanica', grupo: 'Lubrificação', label: 'Pressão após substituir óleo e filtro por itens conformes', kind: 'select', options: sel(['normalizada', 'Normalizada'], ['inalterada', 'Inalterada'], ['nao_realizado', 'Não realizado']) },
  { chave: 'mecanica.sensor_pressao_teste', tipo: 'mecanica', grupo: 'Lubrificação', label: 'Teste do sensor/interruptor de pressão (conforme esquema do fabricante)', kind: 'select', options: OKD() },
  { chave: 'mecanica.chicote_sensor', tipo: 'mecanica', grupo: 'Lubrificação', label: 'Inspeção do conector e chicote do sensor de pressão', kind: 'select', options: OKD() },
  { chave: 'mecanica.ruido_localizacao', tipo: 'mecanica', grupo: 'Inspeção', label: 'Localização do ruído (estetoscópio)', kind: 'select', options: sel(['inferior_bloco', 'Parte inferior do bloco (virabrequim/bielas)'], ['cabecote', 'Cabeçote (comando/tuchos/atuadores)'], ['frontal_sincronismo', 'Frontal (sincronismo)'], ['acessorios', 'Acessórios (alternador, bomba, correia)'], ['nao_localizado', 'Não localizado']) },
  { chave: 'mecanica.bateria_tensao_repouso', tipo: 'mecanica', grupo: 'Elétrica', label: 'Tensão da bateria em repouso (multímetro, sem cargas)', kind: 'number', unidade: 'V' },
  { chave: 'mecanica.tensao_partida', tipo: 'mecanica', grupo: 'Elétrica', label: 'Tensão mínima durante a partida', kind: 'number', unidade: 'V' },
  { chave: 'mecanica.bateria_teste_carga', tipo: 'mecanica', grupo: 'Elétrica', label: 'Teste de carga/condutância da bateria', kind: 'select', options: sel(['aprovada', 'Aprovada'], ['reprovada', 'Reprovada'], ['nao_realizado', 'Não realizado']) },
  { chave: 'mecanica.motor_partida_teste', tipo: 'mecanica', grupo: 'Elétrica', label: 'Teste do motor de partida (consumo/queda de tensão)', kind: 'select', options: OKD() },
  { chave: 'mecanica.giro_manual_motor', tipo: 'mecanica', grupo: 'Inspeção', label: 'Giro manual do virabrequim (com ferramenta, velas removidas)', kind: 'select', options: sel(['livre', 'Livre e uniforme'], ['pesado', 'Pesado / com pontos de travamento'], ['nao_realizado', 'Não realizado']) },
  { chave: 'mecanica.compressao', tipo: 'mecanica', grupo: 'Inspeção', label: 'Teste de compressão / estanqueidade', kind: 'select', options: sel(['normal', 'Uniforme e dentro do especificado'], ['baixa', 'Baixa em um ou mais cilindros'], ['nao_realizado', 'Não realizado']) },
  { chave: 'mecanica.sincronismo', tipo: 'mecanica', grupo: 'Inspeção', label: 'Inspeção do sincronismo (marcas, tensionador, desgaste)', kind: 'select', options: sel(['ok', 'Correto'], ['fora', 'Fora de ponto / desgaste'], ['nao_realizado', 'Não realizado']) },
  { chave: 'mecanica.injetores_teste', tipo: 'mecanica', grupo: 'Combustível', label: 'Teste de injetores em bancada (estanqueidade e vazão)', kind: 'select', options: sel(['ok', 'Aprovados'], ['vazamento', 'Vazamento/gotejamento'], ['vazao_irregular', 'Vazão irregular'], ['nao_realizado', 'Não realizado']) },
  { chave: 'mecanica.ignicao_teste', tipo: 'mecanica', grupo: 'Combustível', label: 'Teste de bobinas e velas', kind: 'select', options: OKD() },
  { chave: 'mecanica.pressao_combustivel', tipo: 'mecanica', grupo: 'Combustível', label: 'Pressão de combustível medida', kind: 'number', unidade: 'kPa' },
  { chave: 'mecanica.pressao_combustivel_espec', tipo: 'mecanica', grupo: 'Combustível', label: 'Pressão de combustível especificada (com fonte no campo de observação)', kind: 'number', unidade: 'kPa' },
  { chave: 'mecanica.teste_sem_gnv', tipo: 'mecanica', grupo: 'GNV', label: 'Teste rodando somente com combustível líquido (GNV desativado)', kind: 'select', options: sel(['sintomas_desaparecem', 'Sintomas desaparecem'], ['sintomas_persistem', 'Sintomas persistem'], ['nao_realizado', 'Não realizado']) },
  // Inspeções
  { chave: 'inspecao.oleo_cheiro_combustivel', tipo: 'inspecao', grupo: 'Inspeção', label: 'Óleo com cheiro de combustível', kind: 'select', options: SN },
  { chave: 'inspecao.oleo_aspecto', tipo: 'inspecao', grupo: 'Inspeção', label: 'Aspecto do óleo', kind: 'select', options: sel(['normal', 'Normal'], ['muito_fino', 'Muito fino'], ['espuma', 'Com espuma/bolhas'], ['borra', 'Com borra'], ['leitoso', 'Leitoso/emulsionado'], ['nao_verificado', 'Não verificado']) },
  { chave: 'inspecao.nivel_oleo', tipo: 'inspecao', grupo: 'Inspeção', label: 'Nível de óleo conferido pelo técnico (motor nivelado, frio)', kind: 'select', options: sel(['normal', 'Normal'], ['abaixo', 'Abaixo'], ['acima', 'Acima'], ['nao_verificado', 'Não verificado']) },
  { chave: 'inspecao.filtro_particulas', tipo: 'inspecao', grupo: 'Inspeção', label: 'Filtro removido aberto: partículas', kind: 'select', options: sel(['nao', 'Sem partículas'], ['ferrosa', 'Limalha ferrosa'], ['nao_ferrosa', 'Partículas não ferrosas (cobre/estanho/alumínio)'], ['nao_verificado', 'Não verificado']) },
  { chave: 'inspecao.filtro_junta_dupla', tipo: 'inspecao', grupo: 'Inspeção', label: 'Junta do filtro antigo presa no bloco (junta dupla)', kind: 'select', options: SN },
  { chave: 'inspecao.pescador', tipo: 'inspecao', grupo: 'Inspeção', label: 'Pescador (após remoção do cárter)', kind: 'select', options: sel(['ok', 'Livre'], ['obstruido', 'Obstruído'], ['nao_verificado', 'Não verificado']) },
  { chave: 'inspecao.borra_carter', tipo: 'inspecao', grupo: 'Inspeção', label: 'Borra no cárter', kind: 'select', options: SN },
  { chave: 'inspecao.bomba_oleo', tipo: 'inspecao', grupo: 'Inspeção', label: 'Bomba de óleo / válvula reguladora', kind: 'select', options: sel(['ok', 'Dentro das tolerâncias'], ['defeito', 'Desgaste/travamento'], ['nao_verificado', 'Não verificado']) },
  { chave: 'inspecao.bronzinas', tipo: 'inspecao', grupo: 'Inspeção', label: 'Bronzinas / mancais', kind: 'select', options: sel(['ok', 'Sem desgaste anormal'], ['desgaste', 'Desgaste/riscos/folga excessiva'], ['nao_verificado', 'Não verificado']) },
  { chave: 'inspecao.tuchos', tipo: 'inspecao', grupo: 'Inspeção', label: 'Tuchos/atuadores hidráulicos do cabeçote', kind: 'select', options: sel(['ok', 'Normais'], ['defeito', 'Ruidosos/defeituosos'], ['nao_verificado', 'Não verificado']) },
  { chave: 'inspecao.gnv_instalacao', tipo: 'inspecao', grupo: 'GNV', label: 'Instalação do GNV (fiação, emulador, redutor, vazamentos)', kind: 'select', options: sel(['ok', 'Regular'], ['irregular', 'Irregular'], ['nao_verificado', 'Não verificado']) },
  // Laboratório
  { chave: 'laboratorio.diluicao_combustivel', tipo: 'laboratorial', grupo: 'Laboratório', label: 'Diluição do óleo por combustível (conclusão do laudo)', kind: 'select', options: sel(['normal', 'Dentro do limite do laboratório'], ['elevada', 'Elevada'], ['nao_testado', 'Não testado']) },
  { chave: 'laboratorio.diluicao_pct', tipo: 'laboratorial', grupo: 'Laboratório', label: 'Diluição medida', kind: 'number', unidade: '%' },
  { chave: 'laboratorio.viscosidade', tipo: 'laboratorial', grupo: 'Laboratório', label: 'Viscosidade do óleo usado', kind: 'select', options: sel(['normal', 'Dentro do grau'], ['reduzida', 'Reduzida'], ['aumentada', 'Aumentada'], ['nao_testado', 'Não testado']) },
  { chave: 'laboratorio.metais_desgaste', tipo: 'laboratorial', grupo: 'Laboratório', label: 'Metais de desgaste (Fe, Cu, Pb, Sn, Al)', kind: 'select', options: sel(['normal', 'Normais'], ['elevado', 'Elevados'], ['nao_testado', 'Não testado']) },
  { chave: 'laboratorio.agua_glicol', tipo: 'laboratorial', grupo: 'Laboratório', label: 'Água/glicol no óleo', kind: 'select', options: sel(['ausente', 'Ausente'], ['presente', 'Presente'], ['nao_testado', 'Não testado']) },
  { chave: 'laboratorio.combustivel_conforme', tipo: 'laboratorial', grupo: 'Laboratório', label: 'Amostra do combustível do tanque atende à especificação ANP', kind: 'select', options: sel(['sim', 'Conforme'], ['nao', 'Não conforme'], ['nao_testado', 'Não testado']) },
  { chave: 'laboratorio.etanol_na_gasolina_pct', tipo: 'laboratorial', grupo: 'Laboratório', label: 'Teor de etanol anidro na gasolina (teste da proveta)', kind: 'number', unidade: '%' },
  { chave: 'laboratorio.laudo', tipo: 'laboratorial', grupo: 'Laboratório', label: 'Identificação do laudo / laboratório', kind: 'text' },
];

export const FACT_INDEX = Object.fromEntries(FACTS.map((f) => [f.chave, f]));

export function optionLabel(chave, v) {
  const f = FACT_INDEX[chave];
  if (!f) return String(v);
  if (f.kind === 'bool') return v ? 'Sim' : 'Não';
  if (f.kind === 'select') return f.options.find((o) => o.v === v)?.l ?? String(v);
  return `${v}${f.unidade ? ' ' + f.unidade : ''}`;
}

/** Caso de homologação: Jeep Compass Longitude 2.0 Flex 2019 (relato inicial do proprietário). */
export const COMPASS_CASE = {
  id: 'caso_compass_2019_oleo',
  veiculo: { fabricante: 'Jeep', modelo: 'Compass Longitude', anoModelo: 2019, motor: '2.0 Tigershark Flex', combustiveis: ['Gasolina', 'Etanol', 'GNV (instalação posterior)'], scanner: 'ELM327 OBD2 V1.5 Bluetooth genérico' },
  relato: [
    ['relato.alerta_oleo', true], ['relato.alerta_dias_apos_troca', 4], ['relato.km_apos_alerta', 500], ['relato.nivel_oleo_vareta', 'normal'],
    ['relato.ruido_motor', true], ['relato.suspeita_combustivel', true], ['relato.usa_etanol', true], ['relato.gnv_instalado', true],
    ['relato.agua_no_oleo', false], ['manutencao.troca_oleo_recente', true],
  ],
  observacoes: 'Proprietário informa lubrificante adequado (não verificado documentalmente). Alerta surgiu ~4 dias após troca de óleo e filtro, sem alerta prévio. Ruído anormal e dificuldade/falta de força na partida. ~500 km rodados com alerta. Causa desconhecida.',
};
