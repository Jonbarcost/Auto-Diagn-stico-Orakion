// Laboratório de engenharia ORAKION: cenários simulados com expectativas verificáveis.
// AMBIENTE ISOLADO — dados fictícios. Os perfis de PIDs NÃO representam necessariamente
// o conjunto real suportado por nenhum veículo específico.
import { enc } from './elm327-sim.js';

const misfire06 = (cyl = {}) => {
  const out = [{ mid: 0xa1, tid: 0x0b, uas: 0x24, val: 0, min: 0, max: 0xffff }];
  for (let c = 1; c <= 4; c++) {
    out.push({ mid: 0xa1 + c, tid: 0x0b, uas: 0x24, val: cyl[c] || 0, min: 0, max: 0xffff });
    out.push({ mid: 0xa1 + c, tid: 0x0c, uas: 0x24, val: cyl[c] ? Math.ceil(cyl[c] / 2) : 0, min: 0, max: 0xffff });
  }
  return out;
};

function engineKoeo({ ltft = 1.6, ect = 28, voltage = 12.3 } = {}) {
  return {
    0x04: enc.pct(0), 0x05: enc.temp(ect), 0x06: enc.trim(0), 0x07: enc.trim(ltft), 0x0b: enc.kpa(94), 0x0c: enc.rpm(0), 0x0d: enc.speed(0),
    0x0e: enc.timing(0), 0x0f: enc.temp(27), 0x11: enc.pct(14.9), 0x03: enc.fuelSys(0, 0), 0x13: [0x03], 0x14: enc.o2(0.45), 0x15: enc.o2(0.45),
    0x1c: [0x06], 0x1f: enc.u16(0), 0x21: enc.u16(0), 0x2f: enc.pct(45), 0x30: [12], 0x31: enc.u16(1500), 0x33: enc.kpa(94), 0x42: enc.volts(voltage),
    0x44: enc.u16(32768), 0x46: enc.temp(26), 0x49: enc.pct(0), 0x4c: enc.pct(0),
  };
}

const VARIANTS = {
  clone_v15: { nome: 'Clone ELM327 v1.5 (BT SPP)', protocol: '6', addr: ['7E8', '7E9'], adapter: { version: 'v1.5', unsupported: ['ATIGN', 'ATPPS', 'ATCS'] } },
  elm_v14b: { nome: 'ELM327 v1.4b completo', protocol: '6', addr: ['7E8', '7E9'], adapter: { version: 'v1.4b', unsupported: [] } },
  fragmentado_ble: { nome: 'Respostas fragmentadas (BLE)', protocol: '6', addr: ['7E8', '7E9'], adapter: { version: 'v1.5', unsupported: ['ATIGN'], chunked: true } },
  latencia_alta: { nome: 'Latência alta (Bluetooth congestionado)', protocol: '6', addr: ['7E8', '7E9'], adapter: { version: 'v1.5', unsupported: ['ATIGN'], latencyMs: 12 } },
  sem_ate0: { nome: 'Firmware sem ATE0 (eco permanente)', protocol: '6', addr: ['7E8', '7E9'], adapter: { version: 'v2.1', unsupported: ['ATE0', 'ATIGN'] } },
  sem_cabecalho: { nome: 'Clone sem ATH1 (sem cabeçalhos)', protocol: '6', addr: ['7E8', '7E9'], adapter: { version: 'v1.5', unsupported: ['ATH1', 'ATIGN'] } },
  can29: { nome: 'CAN 29 bits', protocol: '7', addr: ['18DAF110', '18DAF118'], adapter: { version: 'v1.5', unsupported: ['ATIGN'] } },
  iso9141: { nome: 'ISO 9141-2 (legado)', protocol: '3', addr: ['10'], adapter: { version: 'v1.5', unsupported: ['ATIGN'] } },
};

const VIN_DEMO = 'DEMO0000000000001';

// Perfis de falha. `facts`: evidências manuais (não eletrônicas). `expect`: verificações.
export const FAULTS = {
  saudavel: { nome: 'Veículo sem falhas', ecu: {}, facts: [], expect: { dtcs: [], confirmed: [] } },
  sensor_pressao_confirmado: { nome: 'Sensor de pressão defeituoso (confirmado por teste)', ecu: { dtcs: { stored: ['P0523'] }, mil: true },
    facts: [['relato.alerta_oleo', true], ['relato.alerta_oleo_tipo', 'pressao_vermelho'], ['mecanica.pressao_oleo_lenta', 180], ['mecanica.pressao_espec_lenta', 100], ['mecanica.pressao_espec_fonte', 'Documento de teste do laboratório (valor fictício)'], ['mecanica.sensor_pressao_teste', 'defeito']],
    expect: { dtcs: ['P0523'], confirmed: ['H_SENSOR_PRESSAO'], status: { H_ALERTA_MANUTENCAO: 'descartada' }, contradicao: /PRESSÃO relatado/ } },
  sensor_pressao_somente_dtc: { nome: 'Código de circuito do sensor sem testes', ecu: { dtcs: { stored: ['P0522'] }, mil: true }, facts: [['relato.alerta_oleo', true]],
    expect: { dtcs: ['P0522'], confirmed: [], status: { H_SENSOR_PRESSAO: 'sustentada' } } },
  pressao_baixa_p0524: { nome: 'Pressão de óleo baixa registrada (P0524)', ecu: { dtcs: { stored: ['P0524'] }, mil: true, freeze: { dtc: 'P0524', pids: { 0x0c: enc.rpm(780), 0x05: enc.temp(97), 0x04: enc.pct(22) } } },
    facts: [['relato.alerta_oleo', true], ['relato.ruido_motor', true]], expect: { dtcs: ['P0524'], confirmed: [], safety: 'critico', freeze: 'P0524' } },
  filtro_incompativel: { nome: 'Filtro de óleo incompatível', ecu: {},
    facts: [['manutencao.troca_oleo_recente', true], ['relato.alerta_oleo', true], ['manutencao.filtro_codigo', 'FILTRO-X (fictício)'], ['manutencao.filtro_conforme', 'nao'], ['mecanica.pressao_oleo_lenta', 60], ['mecanica.pressao_espec_lenta', 100], ['mecanica.pressao_espec_fonte', 'Doc. de laboratório (fictício)'], ['mecanica.pressao_apos_correcao', 'normalizada']],
    expect: { confirmed: ['H_FILTRO'] } },
  pescador_obstruido: { nome: 'Pescador obstruído', ecu: { dtcs: { stored: ['P0524'] } },
    facts: [['mecanica.pressao_oleo_alta', 120], ['mecanica.pressao_espec_alta', 250], ['mecanica.pressao_espec_fonte', 'Doc. fictício'], ['inspecao.borra_carter', 'sim'], ['inspecao.pescador', 'obstruido']],
    expect: { dtcs: ['P0524'], confirmed: ['H_PESCADOR'] } },
  bomba_defeituosa: { nome: 'Bomba de óleo defeituosa', ecu: {},
    facts: [['mecanica.pressao_oleo_lenta', 50], ['mecanica.pressao_espec_lenta', 100], ['mecanica.pressao_espec_fonte', 'Doc. fictício'], ['mecanica.pressao_apos_correcao', 'inalterada'], ['inspecao.bomba_oleo', 'defeito'], ['inspecao.pescador', 'ok']],
    expect: { confirmed: ['H_BOMBA_OLEO'], status: { H_PESCADOR: 'descartada' } } },
  bronzinas: { nome: 'Desgaste de bronzinas', ecu: { dtcs: { stored: ['P0524'] }, mil: true },
    facts: [['relato.ruido_motor', true], ['relato.ruido_tipo', 'batida_metalica_grave'], ['mecanica.ruido_localizacao', 'inferior_bloco'], ['laboratorio.metais_desgaste', 'elevado'], ['inspecao.filtro_particulas', 'nao_ferrosa'], ['inspecao.bronzinas', 'desgaste'], ['inspecao.oleo_cheiro_combustivel', 'sim']],
    expect: { dtcs: ['P0524'], confirmed: ['H_BRONZINAS'], nota: { H_BRONZINAS: /CONSEQUÊNCIA/ } } },
  diluicao_combustivel: { nome: 'Diluição do óleo por combustível', ecu: { ltft: -18 },
    facts: [['relato.usa_etanol', true], ['inspecao.oleo_cheiro_combustivel', 'sim'], ['inspecao.oleo_aspecto', 'muito_fino'], ['laboratorio.diluicao_combustivel', 'elevada'], ['laboratorio.diluicao_pct', 7]],
    expect: { confirmed: ['H_DILUICAO_COMBUSTIVEL'] } },
  combustivel_contaminado: { nome: 'Combustível contaminado', ecu: { dtcs: { stored: ['P0300', 'P0171'] }, mil: true, ltft: 22, misfire: { 1: 40, 2: 35, 3: 38, 4: 41 } },
    facts: [['relato.suspeita_combustivel', true], ['relato.partida_tipo', 'gira_normal_demora'], ['laboratorio.combustivel_conforme', 'nao']],
    expect: { dtcs: ['P0300', 'P0171'], confirmed: ['H_COMBUSTIVEL_QUALIDADE'], misfire06: true } },
  injetor_vazando: { nome: 'Injetor com vazamento', ecu: { dtcs: { stored: ['P0172'] }, ltft: -20 },
    facts: [['inspecao.oleo_cheiro_combustivel', 'sim'], ['mecanica.injetores_teste', 'vazamento']], expect: { dtcs: ['P0172'], confirmed: ['H_INJETOR'] } },
  falha_ignicao: { nome: 'Falha de ignição cilindro 2', ecu: { dtcs: { stored: ['P0302', 'P0352'] }, mil: true, misfire: { 2: 120 } }, facts: [],
    expect: { dtcs: ['P0302', 'P0352'], confirmed: [], status: { H_IGNICAO: 'sustentada' }, misfire06: true } },
  gnv_interferencia: { nome: 'Interferência da instalação GNV', ecu: { dtcs: { stored: ['P0201'] } },
    facts: [['relato.gnv_instalado', true], ['relato.combustivel_no_evento', 'gnv'], ['inspecao.gnv_instalacao', 'irregular'], ['mecanica.teste_sem_gnv', 'sintomas_desaparecem']],
    expect: { dtcs: ['P0201'], confirmed: ['H_GNV_INTERFERENCIA'], availability: { cng_ecu: 'nao_acessivel' } } },
  gnv_ausente: { nome: 'Veículo sem GNV', ecu: {}, facts: [['relato.gnv_instalado', false]], expect: { confirmed: [], status: { H_GNV_INTERFERENCIA: 'descartada' } } },
  bateria_descarregada: { nome: 'Bateria descarregada', ecu: { dtcs: { stored: ['P0562'] }, voltage: 11.2 }, adapter: { voltage: 11.3 },
    facts: [['relato.partida_tipo', 'giro_lento'], ['mecanica.bateria_teste_carga', 'reprovada']], expect: { dtcs: ['P0562'], confirmed: ['H_BATERIA_PARTIDA'], lowVoltage: true } },
  vvt_por_oleo: { nome: 'VVT afetado por pressão baixa', ecu: { dtcs: { stored: ['P0011', 'P0016'] }, mil: true },
    facts: [['manutencao.troca_oleo_recente', true], ['relato.alerta_oleo', true], ['manutencao.oleo_conforme', 'nao'], ['mecanica.pressao_oleo_lenta', 70], ['mecanica.pressao_espec_lenta', 100], ['mecanica.pressao_espec_fonte', 'Doc. fictício']],
    expect: { dtcs: ['P0011', 'P0016'], confirmed: [], status: { H_SINCRONISMO_VVT: 'sustentada' }, nota: { H_SINCRONISMO_VVT: /CONSEQUÊNCIA/ } } },
  alerta_manutencao: { nome: 'Alerta é lembrete de manutenção', ecu: {},
    facts: [['relato.alerta_oleo', true], ['relato.alerta_oleo_tipo', 'manutencao'], ['mecanica.pressao_oleo_lenta', 200], ['mecanica.pressao_espec_lenta', 100], ['mecanica.pressao_espec_fonte', 'Doc. fictício']],
    expect: { confirmed: ['H_ALERTA_MANUTENCAO'] } },
  contraditorio: { nome: 'P0524 com pressão mecânica normal', ecu: { dtcs: { stored: ['P0524'] } },
    facts: [['mecanica.pressao_oleo_lenta', 220], ['mecanica.pressao_espec_lenta', 100], ['mecanica.pressao_espec_fonte', 'Doc. fictício']], expect: { dtcs: ['P0524'], confirmed: [], contradicao: /P0524/ } },
  evidencia_insuficiente: { nome: 'Somente relato, sem dados', ecu: {}, facts: [['relato.alerta_oleo', true]], expect: { confirmed: [], missingInfo: true } },
  caso_compass: { nome: 'Caso real relatado (Compass 2019) — sem testes', ecu: {}, compass: true, expect: { confirmed: [], safety: 'critico', status: { H_FILTRO: 'sustentada' } } },
  agua_no_oleo: { nome: 'Líquido de arrefecimento no óleo', ecu: {}, facts: [['relato.agua_no_oleo', false], ['laboratorio.agua_glicol', 'presente']],
    expect: { confirmed: ['H_ARREFECIMENTO_OLEO'], contradicao: /água\/glicol/ } },
  falhas_simultaneas: { nome: 'Falhas simultâneas', ecu: { dtcs: { stored: ['P0524', 'P0300', 'P0172'], pending: ['P0301'] }, mil: true, ltft: -14 }, tcm: { dtcs: { stored: ['U0100'] } }, facts: [],
    expect: { dtcs: ['P0524', 'P0300', 'P0172', 'P0301', 'U0100'], confirmed: [] } },
  dtc_fabricante: { nome: 'Código específico do fabricante', ecu: { dtcs: { stored: ['P1A2B'] } }, facts: [], expect: { dtcs: ['P1A2B'], confirmed: [], hyp: 'H_DTC_P1A2B', noInvented: 'P1A2B' } },
  pendente_permanente: { nome: 'DTC pendente e permanente', ecu: { dtcs: { stored: [], pending: ['P0128'], permanent: ['P0420'] } }, facts: [], expect: { dtcs: ['P0128', 'P0420'], confirmed: [] } },
  mil_sem_dtc: { nome: 'MIL acesa sem DTC na ECU do motor', ecu: { mil: true }, facts: [], expect: { confirmed: [], contradicao: /MIL acesa/ } },
};

function buildEcu(f, { ltft, voltage, legacy }) {
  const e = f.ecu || {};
  const ecu = {
    pids: engineKoeo({ ltft: e.ltft ?? ltft, voltage: e.voltage ?? voltage }),
    dtcs: { stored: [], pending: [], permanent: [], ...(e.dtcs || {}) },
    mil: !!e.mil,
    mode09: { vin: VIN_DEMO, calid: ['DEMO-CAL-0001'], cvn: ['1A2B3C4D'], name: 'ECM-DEMO' },
    mode06: legacy ? [] : misfire06(e.misfire || {}),
  };
  if (e.freeze) ecu.freeze = e.freeze;
  return ecu;
}

export function buildScenario(faultId, variantId) {
  const f = FAULTS[faultId]; const v = VARIANTS[variantId];
  if (!f || !v) throw new Error(`Cenário inexistente: ${faultId}/${variantId}`);
  const legacy = v.protocol === '3';
  const ecus = { [v.addr[0]]: buildEcu(f, { ltft: 1.6, voltage: 12.3, legacy }) };
  if (v.addr[1]) ecus[v.addr[1]] = { pids: { 0x05: enc.temp(28) }, dtcs: { stored: [], pending: [], permanent: [], ...(f.tcm?.dtcs || {}) }, mode09: { name: 'TCM-DEMO' } };
  const expDtcs = [...(f.expect.dtcs || [])];
  if (!v.addr[1] && f.tcm) expDtcs.splice(0, expDtcs.length, ...expDtcs.filter((d) => !(f.tcm.dtcs.stored || []).includes(d)));
  return {
    id: `${faultId}__${variantId}`, nome: `${f.nome} — ${v.nome}`, fault: faultId, variant: variantId,
    adapter: { voltage: 12.4, latencyMs: 1, ...v.adapter, ...(f.adapter || {}) },
    vehicle: { connected: true, protocol: v.protocol, ecus },
    facts: f.facts || [], compass: !!f.compass,
    expect: { ...f.expect, dtcs: expDtcs, headers: !v.adapter.unsupported.includes('ATH1'), legacy },
  };
}

// Cenários especiais de comunicação (sem perfil de falha mecânica).
export const COMM_SCENARIOS = {
  sem_veiculo: { nome: 'Ignição desligada / veículo não responde', adapter: { version: 'v1.5' }, vehicle: { connected: false, ecus: {} }, expect: { comm: 'sem_resposta_do_veiculo' } },
  bus_init_error: { nome: 'Erro de inicialização do barramento', adapter: { version: 'v1.5', noVehicleError: 'BUS INIT: ...ERROR' }, vehicle: { connected: false, ecus: {} }, expect: { comm: 'sem_resposta_do_veiculo' } },
  can_error: { nome: 'CAN ERROR (conector mal encaixado)', adapter: { version: 'v1.5', noVehicleError: 'CAN ERROR' }, vehicle: { connected: false, ecus: {} }, expect: { comm: 'sem_resposta_do_veiculo' } },
  desconexao_meio: { nome: 'Desconexão durante a leitura', adapter: { version: 'v1.5', dropAfter: 22 }, vehicle: null, expect: { comm: ['interrompida', 'desconectado'] } },
  desconexao_inicio: { nome: 'Desconexão logo após ATZ', adapter: { version: 'v1.5', dropAfter: 2 }, vehicle: null, expect: { comm: ['desconectado', 'sem_resposta_do_veiculo'] } },
  adaptador_mudo: { nome: 'Adaptador não responde (pareado, firmware travado)', adapter: { version: 'v1.5', silentAfter: 0 }, vehicle: null, expect: { comm: 'sem_resposta_do_veiculo', slow: true } },
  timeout_modo06: { nome: 'Timeout em comando específico', adapter: { version: 'v1.5', timeoutCommands: ['0600'] }, vehicle: null, expect: { comm: 'estabelecida', slow: true } },
  tensao_baixa: { nome: 'Bateria descarregada (10,9 V)', adapter: { version: 'v1.5', voltage: 10.9 }, vehicle: null, expect: { comm: 'estabelecida', lowVoltage: true } },
  isotp_incompleto: { nome: 'Mensagem ISO-TP incompleta (VIN)', adapter: { version: 'v1.5' }, vehicle: null, dropCF: true, expect: { comm: 'estabelecida', anomaly: /ISO-TP/ } },
  lixo_serial: { nome: 'Ruído na linha serial', adapter: { version: 'v1.5', garbage: 0.3 }, vehicle: null, expect: { comm: 'estabelecida' } },
  sem_atrv: { nome: 'Clone sem ATRV', adapter: { version: 'v1.5', unsupported: ['ATRV', 'ATIGN'] }, vehicle: null, expect: { comm: 'estabelecida', noAtrv: true } },
  versao_falsa: { nome: 'Clone declara v2.1 mas não suporta ATIGN', adapter: { version: 'v2.1', unsupported: ['ATIGN', 'ATPPS'] }, vehicle: null, expect: { comm: 'estabelecida', cloneDetected: true } },
};

export function buildCommScenario(id) {
  const c = COMM_SCENARIOS[id];
  const base = buildScenario('saudavel', 'clone_v15');
  const veh = c.vehicle === null ? base.vehicle : c.vehicle;
  if (c.dropCF) veh.ecus['7E8'].dropConsecutive = true;
  return { id: `comm__${id}`, nome: c.nome, adapter: { latencyMs: 1, voltage: 12.4, ...c.adapter, unsupported: c.adapter.unsupported || ['ATIGN'] }, vehicle: veh, facts: [], expect: c.expect, comm: true };
}

export function allScenarios() {
  const list = [];
  for (const f of Object.keys(FAULTS)) for (const v of Object.keys(VARIANTS)) list.push(buildScenario(f, v));
  for (const c of Object.keys(COMM_SCENARIOS)) list.push(buildCommScenario(c));
  return list;
}

/** Cenários nomeados para demonstração na interface/ponte. */
export function getScenario(id = 'compass_koeo') {
  if (id === 'compass_koeo') { const s = buildScenario('pressao_baixa_p0524', 'clone_v15'); s.nome = 'Demonstração: perfil semelhante ao caso Compass (dados fictícios)'; return s; }
  if (id.includes('__')) { const [f, v] = id.split('__'); return f === 'comm' ? buildCommScenario(v) : buildScenario(f, v); }
  if (FAULTS[id]) return buildScenario(id, 'clone_v15');
  if (COMM_SCENARIOS[id]) return buildCommScenario(id);
  throw new Error('Cenário desconhecido: ' + id);
}

export const VARIANT_LIST = VARIANTS;
