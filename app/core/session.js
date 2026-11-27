// Orquestração de sessões de diagnóstico somente-leitura.
// KOEO = Key On, Engine Off (ignição ligada, motor desligado). Nenhuma etapa solicita partida.

import { ELM327 } from './elm327.js';
import { OBDClient, ST } from './obd/services.js';
import { PIDS, pidHex } from './obd/pids.js';
import { ecuRoleGuess } from './obd/frames.js';
import { describeDtc } from './knowledge/dtc-generic.js';
import { dtcScope } from './obd/dtc.js';
import { nowIso, uid } from './util.js';

export const SESSION_TYPES = {
  KOEO: { nome: 'Ignição ligada, motor desligado (KOEO)', descricao: 'Leitura completa sem partida: adaptador, protocolo, inventário, DTCs (armazenados, pendentes, permanentes), Freeze Frame, monitores, Modo 06 e parâmetros estáticos.' },
  LIVE: { nome: 'Telemetria (motor em funcionamento)', descricao: 'Leitura contínua de parâmetros. Somente quando o operador decidir que é seguro funcionar o motor.' },
};

// Parâmetros de interesse para o caso e sua forma de obtenção. Aqueles sem PID padronizado são
// declarados explicitamente como "Não Acessível" com o motivo.
export const PARAMETERS_OF_INTEREST = [
  { id: 'oil_pressure', nome: 'Pressão do óleo (medição física)', sistema: 'lubrificacao', pid: null, motivo: 'Não existe PID OBD-II padronizado (SAE J1979) para pressão de óleo. Dado específico do fabricante via UDS não documentado nesta base — exige manômetro mecânico ou ferramenta oficial.' },
  { id: 'oil_temp', nome: 'Temperatura do óleo', sistema: 'lubrificacao', pid: 0x5c },
  { id: 'ect', nome: 'Temperatura do motor', sistema: 'motor', pid: 0x05 },
  { id: 'iat', nome: 'Temperatura do ar admitido', sistema: 'motor', pid: 0x0f },
  { id: 'rpm', nome: 'Rotação', sistema: 'motor', pid: 0x0c },
  { id: 'load', nome: 'Carga calculada', sistema: 'motor', pid: 0x04 },
  { id: 'map', nome: 'Pressão do coletor', sistema: 'motor', pid: 0x0b },
  { id: 'maf', nome: 'Fluxo de ar', sistema: 'motor', pid: 0x10 },
  { id: 'tps', nome: 'Posição da borboleta', sistema: 'motor', pid: 0x11 },
  { id: 'timing', nome: 'Avanço de ignição', sistema: 'motor', pid: 0x0e },
  { id: 'baro', nome: 'Pressão barométrica', sistema: 'motor', pid: 0x33 },
  { id: 'stft1', nome: 'Correção curto prazo B1', sistema: 'combustivel', pid: 0x06 },
  { id: 'ltft1', nome: 'Correção longo prazo B1', sistema: 'combustivel', pid: 0x07 },
  { id: 'fuelsys', nome: 'Estado do sistema de combustível', sistema: 'combustivel', pid: 0x03 },
  { id: 'lambda_cmd', nome: 'Lambda comandado', sistema: 'combustivel', pid: 0x44 },
  { id: 'fuel_press', nome: 'Pressão de combustível', sistema: 'combustivel', pid: [0x0a, 0x22, 0x23, 0x59] },
  { id: 'fuel_type', nome: 'Tipo de combustível informado', sistema: 'combustivel', pid: 0x51 },
  { id: 'ethanol', nome: 'Percentual de etanol', sistema: 'combustivel', pid: 0x52 },
  { id: 'fuel_level', nome: 'Nível de combustível', sistema: 'combustivel', pid: 0x2f },
  { id: 'o2_b1s1', nome: 'Sonda lambda B1S1', sistema: 'combustivel', pid: [0x14, 0x24, 0x34] },
  { id: 'o2_b1s2', nome: 'Sonda lambda B1S2', sistema: 'combustivel', pid: [0x15, 0x25, 0x35] },
  { id: 'ecu_voltage', nome: 'Tensão do módulo de controle (ECU)', sistema: 'eletrica', pid: 0x42 },
  { id: 'battery_voltage', nome: 'Tensão no conector OBD (adaptador)', sistema: 'eletrica', pid: 'ATRV' },
  { id: 'cng_ecu', nome: 'Central do kit GNV', sistema: 'gnv', pid: null, motivo: 'A central do kit GNV é independente da ECU original e normalmente usa interface/protocolo próprio do fabricante do kit; não é acessível pelo conector OBD com ELM327 genérico.' },
  { id: 'trans_temp', nome: 'Temperatura do fluido da transmissão', sistema: 'transmissao', pid: null, motivo: 'Sem PID padronizado no conjunto implementado; requer DID do fabricante (não documentado nesta base).' },
  { id: 'gear', nome: 'Marcha selecionada', sistema: 'transmissao', pid: null, motivo: 'Sem PID padronizado no conjunto implementado; requer DID do fabricante (não documentado nesta base).' },
];

const MODULES_EXPECTED = [
  ['ECU do motor (ECM/PCM)', '7E8'], ['Transmissão (TCM)', '7E9'], ['ABS / controle de estabilidade', null], ['BCM (carroceria)', null],
  ['Airbags (ORC)', null], ['Direção elétrica (EPS)', null], ['Imobilizador', null], ['Painel de instrumentos', null], ['Central do kit GNV', null],
];

/**
 * Executa sessão KOEO completa. Não lança exceção em falhas de comunicação: registra-as.
 * @param {object} transport transporte já aberto
 */
export async function runKoeoSession(transport, { mode = 'real', vehicle = null, onProgress = () => {}, onLog = null, signal = null, elmOptions = {}, adapterLabel = '' } = {}) {
  const session = {
    id: uid('sess'), tipo: 'KOEO', ambiente: mode, inicio: nowIso(), fim: null, veiculo: vehicle, adaptador: { rotulo: adapterLabel },
    comunicacao: { estado: 'iniciando', eventos: [] }, protocolo: null, ecus: [], inventario: {}, monitores: null,
    dtcs: { armazenados: null, pendentes: null, permanentes: null, lista: [] }, freezeFrame: null, parametros: {}, modo06: null,
    tensao: {}, disponibilidade: [], modulos: [], avisos: [], anomalias: [], rawLog: [], etapas: [],
  };
  const elm = new ELM327(transport, elmOptions);
  const obd = new OBDClient(elm);
  if (onLog) elm.on('log', onLog);
  const total = 10;
  let n = 0;
  const progress = (label) => { n++; session.etapas.push({ t: nowIso(), etapa: label }); onProgress({ step: n, total, label }); };
  const aborted = () => signal?.aborted || !elm.connected;
  elm.on('disconnect', () => session.comunicacao.eventos.push({ t: nowIso(), evento: 'Desconexão do transporte durante a sessão' }));

  try {
    progress('Inicializando adaptador ELM327 e verificando comandos');
    const init = await elm.initialize();
    session.adaptador = { ...session.adaptador, firmware: init.state.firmwareText, versao: init.state.version, clone: init.assessment.isClone, comandos: init.steps, avaliacao: init.assessment };
    session.protocolo = { numero: init.state.protocol, nome: init.state.protocolName, descricaoAdaptador: init.state.protocolText };
    session.tensao.atrv = init.state.voltage;
    if (!init.state.vehicleResponded) {
      session.comunicacao.estado = elm.connected ? 'sem_resposta_do_veiculo' : 'desconectado';
      session.avisos.push('Nenhuma ECU respondeu. A sessão foi encerrada sem dados do veículo. Nenhuma conclusão diagnóstica pode ser extraída.');
      return finalize();
    }
    session.comunicacao.estado = 'estabelecida';
    if (aborted()) return finalize();

    progress('Descobrindo ECUs e PIDs suportados');
    const disc = await obd.discoverPids(0x01);
    session.ecus = disc.ecus.map((e) => ({ endereco: e, papel: ecuRoleGuess(e), pidsSuportados: (disc.byEcu[e] || []).map(pidHex) }));
    const main = disc.ecus.find((e) => /^7E8$|^18DAF110$|^10$/.test(e)) || disc.ecus[0];
    if (aborted()) return finalize();

    progress('Lendo status de MIL e monitores de emissões');
    const st = await obd.readPid(0x01);
    session.monitores = st.status === ST.OK ? Object.fromEntries(Object.entries(st.byEcu).filter(([, v]) => v.status === ST.OK).map(([k, v]) => [k, v.value])) : { status: st.status, motivo: st.motivo };
    if (aborted()) return finalize();

    progress('Lendo códigos de falha (modos 03, 07 e 0A)');
    session.dtcs.armazenados = await obd.readDtcs(0x03);
    session.dtcs.pendentes = await obd.readDtcs(0x07);
    session.dtcs.permanentes = await obd.readDtcs(0x0a);
    const all = [];
    for (const [tipo, r] of [['armazenado', session.dtcs.armazenados], ['pendente', session.dtcs.pendentes], ['permanente', session.dtcs.permanentes]]) {
      for (const [ecu, codes] of Object.entries(r.byEcu || {})) {
        if (!Array.isArray(codes)) continue;
        for (const code of codes) all.push({ code, tipo, ecu, ...dtcScope(code), ...describeDtc(code) });
      }
    }
    session.dtcs.lista = all;
    if (aborted()) return finalize();

    progress('Lendo Freeze Frame');
    session.freezeFrame = await obd.readFreezeFrame();
    if (aborted()) return finalize();

    progress('Lendo informações do veículo (Modo 09)');
    session.inventario = await obd.readVehicleInfo();
    if (aborted()) return finalize();

    progress('Lendo parâmetros suportados');
    for (const [ecu, pids] of Object.entries(disc.byEcu)) {
      for (const pid of pids) {
        if (!PIDS[pid] || [0x00, 0x20, 0x40, 0x60, 0x80, 0xa0, 0xc0, 0xe0, 0x01, 0x41].includes(pid)) continue;
        const key = pidHex(pid);
        if (session.parametros[key]) continue;
        session.parametros[key] = await obd.readPid(pid);
        if (aborted()) return finalize();
      }
    }
    const rpm = session.parametros['0C']?.byEcu?.[main];
    if (rpm?.status === ST.OK && rpm.value > 0) session.avisos.push(`Rotação lida de ${rpm.value} rpm: o motor parece estar em funcionamento. A sessão KOEO pressupõe motor desligado; valores devem ser interpretados nesse contexto.`);
    session.estadoMotor = rpm?.status === ST.OK ? (rpm.value > 0 ? 'funcionando' : 'desligado (rpm = 0)') : 'indeterminado';

    progress('Lendo resultados dos monitores (Modo 06)');
    session.modo06 = await obd.readMonitorTests();
    session.modo05 = obd.can ? { status: ST.NAO_APLICAVEL, motivo: 'Modo 05 não existe em ISO 15765-4 (CAN); resultados de sondas estão no Modo 06.' } : { status: 'nao_implementado', motivo: 'Modo 05 para protocolos legados ainda não implementado.' };
    if (aborted()) return finalize();

    progress('Verificando tensão elétrica');
    const rv = await elm.readVoltage();
    session.tensao.atrvFinal = rv.volts;
    const pv = session.parametros['42']?.byEcu?.[main];
    session.tensao.ecu = pv?.status === ST.OK ? pv.value : null;

    progress('Montando matriz de disponibilidade');
    return finalize();
  } catch (e) {
    session.comunicacao.eventos.push({ t: nowIso(), evento: 'Erro inesperado: ' + e.message });
    session.avisos.push('Sessão interrompida por erro inesperado: ' + e.message);
    return finalize();
  }

  function finalize() {
    if (!elm.connected && session.comunicacao.estado === 'estabelecida') {
      session.comunicacao.estado = 'interrompida';
      session.avisos.push('Comunicação interrompida antes do fim da sessão: dados ausentes NÃO indicam ausência de falhas.');
    }
    session.disponibilidade = buildAvailability(session, obd, elm);
    session.modulos = buildModules(session);
    session.anomalias = [...obd.anomalies];
    session.rawLog = elm.rawLog.slice();
    session.estatisticas = { comandos: elm.stats.sent, timeouts: elm.stats.timeouts, erros: elm.stats.errors };
    session.fim = nowIso();
    session.conectado = elm.connected;
    session._elm = elm;
    session._obd = obd;
    return session;
  }
}

function buildAvailability(session, obd, elm) {
  const out = [];
  const comm = session.comunicacao.estado === 'estabelecida' || session.comunicacao.estado === 'interrompida';
  for (const p of PARAMETERS_OF_INTEREST) {
    if (p.pid === null) { out.push({ id: p.id, nome: p.nome, sistema: p.sistema, status: 'nao_acessivel', motivo: p.motivo }); continue; }
    if (p.pid === 'ATRV') {
      const v = session.tensao.atrvFinal ?? session.tensao.atrv;
      out.push({ id: p.id, nome: p.nome, sistema: p.sistema, status: v != null ? 'ok' : 'nao_suportado', valor: v, unidade: 'V', fonte: 'Adaptador (ATRV) — medição do ELM no pino 16, não da ECU', motivo: v == null ? 'Adaptador não respondeu a ATRV' : undefined });
      continue;
    }
    const pids = Array.isArray(p.pid) ? p.pid : [p.pid];
    let best = null;
    for (const pid of pids) {
      const r = session.parametros[pidHex(pid)];
      if (r && r.status === ST.OK) { best = { pid, r }; break; }
      if (r && !best) best = { pid, r };
    }
    if (!comm) { out.push({ id: p.id, nome: p.nome, sistema: p.sistema, status: 'nao_acessivel', motivo: 'Sem comunicação com o veículo' }); continue; }
    if (!best) {
      const declared = Object.values(obd.supported).some((l) => pids.some((x) => l.includes(x)));
      out.push({ id: p.id, nome: p.nome, sistema: p.sistema, status: declared ? 'nao_acessivel' : 'nao_suportado', pid: pids.map(pidHex).join('/'), motivo: declared ? 'Declarado como suportado, mas não lido (sessão interrompida?)' : 'Nenhuma ECU declara suporte a este PID' });
      continue;
    }
    const ok = Object.entries(best.r.byEcu || {}).find(([, v]) => v.status === ST.OK);
    out.push({ id: p.id, nome: p.nome, sistema: p.sistema, pid: pidHex(best.pid), status: ok ? 'ok' : best.r.status, valor: ok ? ok[1].value : undefined, unidade: best.r.unit, ecu: ok?.[0], motivo: ok ? undefined : best.r.motivo, fonte: ok ? `ECU ${ok[0]} — Modo 01 PID ${pidHex(best.pid)}` : undefined });
  }
  return out;
}

function buildModules(session) {
  const found = new Set(session.ecus.map((e) => e.endereco));
  const rows = MODULES_EXPECTED.map(([nome, addr]) => {
    if (addr && (found.has(addr) || (addr === '7E8' && (found.has('18DAF110') || found.has('10'))) || (addr === '7E9' && found.has('18DAF118')))) {
      const real = found.has(addr) ? addr : addr === '7E8' ? [...found].find((f) => f === '18DAF110' || f === '10') : '18DAF118';
      return { modulo: nome, status: 'acessivel', endereco: real, via: 'OBD-II (endereçamento funcional 7DF/18DB33F1)' };
    }
    return { modulo: nome, status: 'nao_acessivel', motivo: addr ? 'Não respondeu às solicitações OBD-II funcionais nesta sessão.' : 'Não acessível via OBD-II genérico. Diagnóstico deste módulo exige protocolo do fabricante (UDS com identificadores proprietários) e, em veículos FCA/Stellantis com Security Gateway, ferramenta/credencial oficialmente autorizada.' };
  });
  for (const e of session.ecus) if (!rows.some((r) => r.endereco === e.endereco)) rows.push({ modulo: e.papel, status: 'acessivel', endereco: e.endereco, via: 'OBD-II' });
  return rows;
}

/** Leitura contínua (telemetria). Retorna função de parada. */
export function startTelemetry(obd, pids, onSample, { intervalMs = 0, signal } = {}) {
  let stop = false;
  (async () => {
    while (!stop && !signal?.aborted && obd.elm.connected) {
      for (const pid of pids) {
        if (stop) break;
        const r = await obd.readPid(pid);
        const ok = Object.entries(r.byEcu || {}).find(([, v]) => v.status === ST.OK);
        onSample({ t: Date.now(), pid: pidHex(pid), name: r.name, unit: r.unit, status: r.status, value: ok ? ok[1].value : null, ecu: ok?.[0] });
      }
      if (intervalMs) await new Promise((r) => setTimeout(r, intervalMs));
    }
  })();
  return () => { stop = true; };
}

/** Remove referências internas para persistência/exportação. */
export function serializableSession(s) {
  const { _elm, _obd, ...rest } = s;
  return JSON.parse(JSON.stringify(rest));
}
