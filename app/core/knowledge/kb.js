// Base de conhecimento ORAKION. Toda entrada registra fonte, versão, aplicação e validade.
// Categoria de confiabilidade:
//  - 'norma'      : extraído/derivado de norma técnica publicada
//  - 'fabricante' : documentação do fabricante (somente se o documento for registrado)
//  - 'geral'      : conhecimento técnico geral — NÃO substitui especificação do fabricante
// Especificações numéricas de fabricante NÃO são incluídas sem documento de origem.

export const KB = [
  { id: 'kb.obd.modos', tema: 'Diagnóstico eletrônico', titulo: 'Serviços OBD-II de leitura', categoria: 'norma',
    conteudo: 'Modo 01 dados atuais; 02 Freeze Frame; 03 DTCs armazenados; 04 apagar DTCs (bloqueado nesta versão); 05 resultados de sondas (somente protocolos não-CAN); 06 resultados dos monitores; 07 DTCs pendentes; 09 informações do veículo; 0A DTCs permanentes.',
    fonte: 'SAE J1979 / ISO 15031-5', versao: 'Conteúdo estrutural das normas', aplicacao: 'Veículos com OBD-II/EOBD/OBDBr', validade: 'Permanente para o escopo padronizado' },
  { id: 'kb.obd.pressao_oleo', tema: 'Lubrificação', titulo: 'Pressão de óleo não é parâmetro OBD-II padronizado', categoria: 'norma',
    conteudo: 'A lista de PIDs do SAE J1979 não define pressão de óleo do motor. Quando exibida por ferramentas, provém de identificadores proprietários do fabricante (UDS/KWP) ou é estimada. Somente manômetro mecânico comprova a pressão real.',
    fonte: 'SAE J1979 (tabela de PIDs)', versao: 'Conforme conjunto padronizado', aplicacao: 'Universal', validade: 'Reavaliar se a norma incluir novo PID' },
  { id: 'kb.dtc.estrutura', tema: 'Códigos DTC', titulo: 'Estrutura dos códigos DTC', categoria: 'norma',
    conteudo: 'Letra (P motor/transmissão, C chassi, B carroceria, U rede) + dígito de escopo (P0/P2/P34–P39 genéricos; P1/P30–P33 do fabricante) + 3 caracteres hexadecimais. Um DTC indica a condição detectada pelo monitor, não o componente defeituoso.',
    fonte: 'SAE J2012 / ISO 15031-6', versao: 'Estrutura vigente', aplicacao: 'Universal', validade: 'Permanente' },
  { id: 'kb.dtc.p052x', tema: 'Lubrificação', titulo: 'Família P0520–P0524', categoria: 'norma',
    conteudo: 'P0520–P0523 tratam do circuito do sensor/interruptor de pressão (falha elétrica, faixa, tensão baixa/alta). P0524 indica pressão muito baixa segundo o critério do fabricante. Muitos motores usam apenas interruptor, que pode não gerar DTC: ausência de código não comprova pressão normal.',
    fonte: 'SAE J2012 (descrições); observação geral sobre interruptores', versao: '—', aplicacao: 'Universal; critérios exatos dependem do fabricante', validade: 'Confirmar no manual de serviço' },
  { id: 'kb.lub.sequencia', tema: 'Lubrificação', titulo: 'Sequência de investigação de alerta de pressão após troca de óleo', categoria: 'geral',
    conteudo: '1) Identificar exatamente o alerta. 2) Conferir nível com técnico e documentação de óleo/filtro. 3) Inspecionar conector do sensor (manipulado na troca). 4) Medir pressão com manômetro, a quente, em duas rotações, contra especificação documentada. 5) Análise de óleo (diluição, metais, água/glicol). 6) Só então desmontagem (cárter, pescador, bomba, bronzinas).',
    fonte: 'Conhecimento técnico geral de oficina', versao: 'ORAKION 1.0', aplicacao: 'Motores com lubrificação forçada', validade: 'Orientação; não substitui o manual de reparação' },
  { id: 'kb.lub.filtro', tema: 'Lubrificação', titulo: 'Filtro de óleo e pressão', categoria: 'geral',
    conteudo: 'Filtros possuem válvula de alívio (bypass) e, em muitas aplicações, válvula antirretorno. Filtro de aplicação errada pode alterar pressão de abertura, causar drenagem com ruído na partida a frio ou vazamento. Junta antiga presa ao bloco (junta dupla) causa vazamento severo.',
    fonte: 'Conhecimento técnico geral', versao: 'ORAKION 1.0', aplicacao: 'Motores com filtro de fluxo total', validade: 'Conferir catálogo do fabricante do filtro' },
  { id: 'kb.lub.diluicao', tema: 'Lubrificação / Flex', titulo: 'Diluição do óleo por combustível em motores flex', categoria: 'geral',
    conteudo: 'Em partidas e funcionamento a frio, parte do combustível injetado condensa nas paredes e passa ao cárter. Com etanol, o enriquecimento a frio é maior. Ciclos curtos agravam a diluição. Injetor com vazamento ou falhas de combustão também elevam a diluição. Diluição reduz viscosidade e pressão.',
    fonte: 'Conhecimento técnico geral (literatura de lubrificação e motores flex)', versao: 'ORAKION 1.0', aplicacao: 'Motores ciclo Otto, especialmente flex', validade: 'Quantificar somente por laudo laboratorial' },
  { id: 'kb.flex.sensor_virtual', tema: 'Motores Flex', titulo: 'Identificação do teor de etanol', categoria: 'geral',
    conteudo: 'Muitos sistemas flex no Brasil estimam o teor de etanol por software (a partir da adaptação da sonda lambda), sem sensor físico de composição. Nesses casos o PID 52 pode não ser suportado e a adaptação pode levar alguns quilômetros após o abastecimento.',
    fonte: 'Conhecimento técnico geral', versao: 'ORAKION 1.0', aplicacao: 'Motores flex', validade: 'Verificar a estratégia do sistema específico' },
  { id: 'kb.comb.proveta', tema: 'Combustíveis', titulo: 'Teste da proveta (teor de etanol na gasolina)', categoria: 'norma',
    conteudo: 'Ensaio por extração com solução aquosa de cloreto de sódio em proveta de 100 mL. Teor fora da especificação vigente indica não conformidade; conclusão formal exige laboratório.',
    fonte: 'ABNT NBR 13992; especificações ANP', versao: 'Teor obrigatório definido por legislação — verificar vigência na ANP', aplicacao: 'Gasolina C comercializada no Brasil', validade: 'Teor legal muda por regulamentação; consultar ANP' },
  { id: 'kb.gnv.ecu', tema: 'GNV', titulo: 'Central do kit GNV', categoria: 'geral',
    conteudo: 'Kits GNV de injeção sequencial possuem central própria que intercepta os sinais dos injetores (emulação) e pode alterar avanço de ignição. Diagnóstico exige interface e software do fabricante do kit. O ELM327 no conector OBD acessa apenas a ECU original, que pode registrar efeitos indiretos (correções, falhas de combustão, DTCs de injetores).',
    fonte: 'Conhecimento técnico geral', versao: 'ORAKION 1.0', aplicacao: 'Veículos convertidos para GNV', validade: 'Verificar documentação do kit instalado' },
  { id: 'kb.gnv.efeitos', tema: 'GNV', titulo: 'Efeitos do GNV no motor', categoria: 'geral',
    conteudo: 'Combustão do gás natural tem velocidade de chama menor e requer maior tensão de ignição; instalação deficiente pode causar falhas de combustão, mistura incorreta e alterações de adaptação da ECU original.',
    fonte: 'Conhecimento técnico geral', versao: 'ORAKION 1.0', aplicacao: 'Veículos convertidos para GNV', validade: 'Orientação' },
  { id: 'kb.can.iso15765', tema: 'Comunicação CAN', titulo: 'Endereçamento OBD em CAN', categoria: 'norma',
    conteudo: 'Requisição funcional 11 bits em 0x7DF; respostas físicas 0x7E8–0x7EF (requisição 0x7E0–0x7E7). Em 29 bits: funcional 18DB33F1, respostas 18DAF1xx. Mensagens acima de 7 bytes usam ISO-TP (First Frame, Flow Control, Consecutive Frames).',
    fonte: 'ISO 15765-4 / ISO 15765-2', versao: '—', aplicacao: 'Veículos OBD em CAN', validade: 'Permanente' },
  { id: 'kb.elm.clones', tema: 'Protocolos automotivos', titulo: 'Clones ELM327 "v1.5"', categoria: 'fabricante',
    conteudo: 'A Elm Electronics não publicou versão 1.5 do ELM327; adaptadores que se identificam como v1.5 usam firmware de terceiros, frequentemente com conjunto de comandos incompleto. O driver ORAKION testa cada comando individualmente.',
    fonte: 'Elm Electronics — histórico de versões do ELM327 (datasheet)', versao: 'Datasheet ELM327 (revisões publicadas)', aplicacao: 'Adaptadores ELM327 e compatíveis', validade: 'Permanente' },
  { id: 'kb.elm.comandos', tema: 'Protocolos automotivos', titulo: 'Comandos AT utilizados', categoria: 'fabricante',
    conteudo: 'ATZ reinicia; ATI identifica; ATE0 sem eco; ATL0 sem avanço de linha; ATS0 sem espaços; ATH1 cabeçalhos; ATSP0 protocolo automático; ATDP/ATDPN protocolo; ATRV tensão no pino 16; ATAT1 temporização adaptativa. Prompt ">" indica pronto.',
    fonte: 'Datasheet ELM327 (Elm Electronics)', versao: 'ELM327 v1.4b/v2.x', aplicacao: 'ELM327 e compatíveis', validade: 'Permanente' },
  { id: 'kb.fca.sgw', tema: 'Diagnóstico eletrônico', titulo: 'Security Gateway FCA/Stellantis', categoria: 'geral',
    conteudo: 'Diversos veículos FCA/Stellantis possuem módulo Security Gateway que restringe comandos de escrita, apagamento e testes ativos por ferramentas não autenticadas. Leitura OBD-II padronizada normalmente permanece disponível. A presença do SGW no veículo específico deve ser verificada; o ORAKION não tenta contorná-lo.',
    fonte: 'Conhecimento técnico geral; verificar documentação oficial Stellantis/AutoAuth', versao: '—', aplicacao: 'Veículos FCA/Stellantis de anos recentes', validade: 'Verificar por VIN/ano/mercado' },
  { id: 'kb.ele.bateria', tema: 'Sistemas elétricos', titulo: 'Tensão de bateria em repouso', categoria: 'geral',
    conteudo: 'Bateria chumbo-ácido 12 V em repouso: ~12,6 V carga plena; abaixo de ~12,4 V carga parcial. Com ignição ligada a leitura cai por causa das cargas. ATRV mede a tensão no pino 16 do conector OBD (sujeita a queda nos cabos).',
    fonte: 'Conhecimento técnico geral', versao: 'ORAKION 1.0', aplicacao: 'Baterias chumbo-ácido 12 V', validade: 'Teste de carga/condutância é o método conclusivo' },
  { id: 'kb.comb.trims', tema: 'Injeção eletrônica', titulo: 'Correções de combustível (STFT/LTFT)', categoria: 'norma',
    conteudo: 'Valores positivos: ECU adicionando combustível (mistura pobre detectada). Negativos: retirando (mistura rica). Escala: (A−128)×100/128 %. LTFT lido com motor desligado reflete a adaptação armazenada.',
    fonte: 'SAE J1979 (escala); interpretação técnica geral', versao: '—', aplicacao: 'Motores com controle em malha fechada', validade: 'Limiares de DTC são do fabricante' },
  { id: 'kb.modo06.misfire', tema: 'Diagnóstico eletrônico', titulo: 'Contagem de falhas no Modo 06', categoria: 'norma',
    conteudo: 'Em CAN, MIDs A2–AD trazem contagens de falha de combustão por cilindro (TID 0B: média dos últimos ciclos; TID 0C: ciclo atual/último). Permitem ver falhas abaixo do limiar de DTC.',
    fonte: 'SAE J1979 Apêndice D', versao: '—', aplicacao: 'Veículos que suportam Modo 06 em CAN', validade: 'Suporte varia por fabricante' },
];

/** Registro de documentos do fabricante inseridos pelo usuário (manuais obtidos legalmente). */
export function validateKbEntry(e) {
  const req = ['id', 'tema', 'titulo', 'conteudo', 'fonte', 'versao', 'aplicacao', 'validade', 'categoria'];
  const missing = req.filter((k) => !e[k]);
  return { ok: missing.length === 0, missing };
}
