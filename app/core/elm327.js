// ORAKION AUTO DIAGNOSTIC — Driver ELM327 (independente de transporte).
//
// O transporte deve expor: write(string), on('data', fn(string)), on('close', fn), close().
// O driver garante: fila serial de comandos, timeout por comando, ressincronização após
// timeout, remoção de eco, classificação de erros, registro bruto integral (rawLog) e
// bloqueio de comandos que alterem o estado da ECU (modo somente-leitura).

import { Emitter, sleep, median, nowIso } from './util.js';

export const PROTOCOLS = {
  '0': 'Automático',
  '1': 'SAE J1850 PWM (41.6 kbaud)',
  '2': 'SAE J1850 VPW (10.4 kbaud)',
  '3': 'ISO 9141-2 (5 baud init)',
  '4': 'ISO 14230-4 KWP (5 baud init)',
  '5': 'ISO 14230-4 KWP (fast init)',
  '6': 'ISO 15765-4 CAN (11 bit, 500 kbaud)',
  '7': 'ISO 15765-4 CAN (29 bit, 500 kbaud)',
  '8': 'ISO 15765-4 CAN (11 bit, 250 kbaud)',
  '9': 'ISO 15765-4 CAN (29 bit, 250 kbaud)',
  'A': 'SAE J1939 CAN (29 bit, 250 kbaud)',
  'B': 'USER1 CAN',
  'C': 'USER2 CAN',
};

export const isCanProtocol = (p) => ['6', '7', '8', '9', 'A', 'B', 'C'].includes(String(p));
export const isCan29 = (p) => ['7', '9', 'A'].includes(String(p));

// Mensagens de erro/estado documentadas no datasheet ELM327 (Elm Electronics).
const ERROR_PATTERNS = [
  ['NO DATA', /^NO ?DATA$/],
  ['UNABLE TO CONNECT', /^UNABLE ?TO ?CONNECT$/],
  ['BUS INIT ERROR', /^BUS ?INIT:? ?\.*ERROR$/],
  ['CAN ERROR', /^CAN ?ERROR$/],
  ['BUS BUSY', /^BUS ?BUSY$/],
  ['BUS ERROR', /^BUS ?ERROR$/],
  ['BUFFER FULL', /^BUFFER ?FULL$/],
  ['DATA ERROR', /^<?DATA ?ERROR$/],
  ['RX ERROR', /^<?RX ?ERROR$/],
  ['FB ERROR', /^FB ?ERROR$/],
  ['LV RESET', /^LV ?RESET$/],
  ['ACT ALERT', /^ACT ?ALERT$/],
  ['STOPPED', /^STOPPED$/],
  ['ERR', /^ERR\d+$/],
  ['?', /^\?$/],
];
const INFO_PATTERNS = [/^SEARCHING\.*$/, /^BUS ?INIT:? ?\.*(OK)?$/, /^OK$/];

// Serviços permitidos (somente leitura). 04 (apagar DTC) e todos os serviços de escrita,
// controle, reset, segurança e programação são bloqueados.
const READ_ONLY_OBD_MODES = new Set(['01', '02', '03', '05', '06', '07', '09', '0A']);
const READ_ONLY_UDS = new Set(['19', '22', '3E']);
const BLOCKED_AT = [/^ATBRD/, /^ATBRT/, /^ATPP[0-9A-F]{2}SV/, /^ATPP[0-9A-F]{2}ON/, /^ATPPFFON/, /^ATSD/, /^ATMA/, /^ATMR/, /^ATMT/, /^STP?SBR/];

export function normalizeCommand(cmd) { return String(cmd).replace(/\s+/g, '').toUpperCase(); }

export function checkReadOnly(cmd, { allowUds = false } = {}) {
  const c = normalizeCommand(cmd);
  if (c.startsWith('AT') || c.startsWith('ST')) {
    if (BLOCKED_AT.some((r) => r.test(c))) return { allowed: false, reason: `Comando de adaptador bloqueado (altera configuração persistente/baud ou monitora barramento): ${c}` };
    return { allowed: true };
  }
  if (!/^[0-9A-F]+$/.test(c) || c.length % 2) return { allowed: false, reason: `Comando inválido: ${c}` };
  const mode = c.slice(0, 2);
  if (READ_ONLY_OBD_MODES.has(mode)) return { allowed: true };
  if (allowUds && READ_ONLY_UDS.has(mode)) return { allowed: true };
  if (mode === '04') return { allowed: false, reason: 'Modo 04 (apagar códigos) bloqueado: a versão atual preserva integralmente as evidências da ECU.' };
  return { allowed: false, reason: `Serviço ${mode} bloqueado no modo somente-leitura.` };
}

export function classifyLines(rawText, cmd) {
  const ncmd = cmd ? normalizeCommand(cmd) : null;
  const lines = rawText.split(/[\r\n]+/).map((l) => l.trim()).filter(Boolean);
  const data = [];
  const info = [];
  let error = null;
  for (const line of lines) {
    const n = line.replace(/\s+/g, '').toUpperCase();
    if (ncmd && n === ncmd) { info.push('ECHO'); continue; }
    if (INFO_PATTERNS.some((r) => r.test(n))) { info.push(line); continue; }
    const err = ERROR_PATTERNS.find(([, r]) => r.test(n));
    if (err) { error = error || err[0]; continue; }
    data.push(line);
  }
  return { lines: data, info, error };
}

export class ELM327 extends Emitter {
  constructor(transport, { timeout = 3000, readOnly = true, allowUds = false, logLimit = 20000, timeoutScale = 1 } = {}) {
    super();
    this.timeoutScale = timeoutScale;
    this.transport = transport;
    this.timeout = timeout;
    this.readOnly = readOnly;
    this.allowUds = allowUds;
    this.logLimit = logLimit;
    this.rawLog = [];
    this.stats = { sent: 0, timeouts: 0, errors: 0, latencies: [] };
    this.state = { version: null, protocol: null, protocolName: null, voltage: null, headers: false, echo: true, spaces: true, isClone: null };
    this.connected = true;
    this._buf = '';
    this._pending = null;
    this._queue = Promise.resolve();
    this._needsResync = false;
    this._offData = transport.on('data', (d) => this._onData(d));
    this._offClose = transport.on('close', () => this._onClose());
  }

  _log(dir, text, extra = {}) {
    const entry = { t: nowIso(), dir, text, ...extra };
    this.rawLog.push(entry);
    if (this.rawLog.length > this.logLimit) this.rawLog.shift();
    this.emit('log', entry);
  }

  _onClose() {
    this.connected = false;
    this._log('sys', 'Transporte encerrado');
    if (this._pending) this._finish({ disconnected: true });
    this.emit('disconnect');
  }

  _onData(chunk) {
    this._buf += chunk;
    if (!this._pending) {
      if (this._buf.length > 4096) this._buf = this._buf.slice(-1024);
      return;
    }
    const idx = this._buf.indexOf('>');
    if (idx >= 0) {
      const raw = this._buf.slice(0, idx);
      this._buf = this._buf.slice(idx + 1);
      this._finish({ raw });
    }
  }

  _finish({ raw = null, timeout = false, disconnected = false }) {
    const p = this._pending;
    if (!p) return;
    this._pending = null;
    clearTimeout(p.timer);
    const ms = Date.now() - p.t0;
    let res;
    if (raw === null) {
      const partial = this._buf;
      this._buf = '';
      res = { cmd: p.cmd, raw: partial, lines: [], info: [], error: disconnected ? 'DISCONNECTED' : 'TIMEOUT', ok: false, ms, timeout };
      if (timeout) { this.stats.timeouts++; this._needsResync = true; }
    } else {
      const c = classifyLines(raw, p.cmd);
      res = { cmd: p.cmd, raw, lines: c.lines, info: c.info, error: c.error, ok: !c.error, ms, timeout: false };
      this.stats.latencies.push(ms);
      if (this.stats.latencies.length > 500) this.stats.latencies.shift();
    }
    if (res.error) this.stats.errors++;
    this._log('rx', res.raw, { cmd: p.cmd, ms, error: res.error });
    p.resolve(res);
  }

  /** Envia um comando, respeitando a fila. Nunca lança por erro do ELM; retorna objeto de resposta. */
  send(cmd, opts = {}) {
    const run = () => this._exec(cmd, opts);
    const r = this._queue.then(run, run);
    this._queue = r.catch(() => {});
    return r;
  }

  async _exec(cmd, { timeout = this.timeout } = {}) {
    const c = normalizeCommand(cmd);
    if (!this.connected) return { cmd: c, raw: '', lines: [], info: [], error: 'DISCONNECTED', ok: false, ms: 0 };
    if (this.readOnly) {
      const chk = checkReadOnly(c, { allowUds: this.allowUds });
      if (!chk.allowed) {
        this._log('blocked', c, { reason: chk.reason });
        return { cmd: c, raw: '', lines: [], info: [], error: 'BLOCKED', reason: chk.reason, ok: false, ms: 0 };
      }
    }
    if (this._needsResync) await this._resync();
    this.stats.sent++;
    return new Promise((resolve) => {
      const t0 = Date.now();
      this._buf = '';
      this._pending = { cmd: c, resolve, t0, timer: setTimeout(() => this._finish({ timeout: true }), Math.max(50, Math.round(timeout * this.timeoutScale))) };
      this._log('tx', c);
      try { this.transport.write(c + '\r'); } catch (e) { this._log('sys', 'Falha de escrita: ' + e.message); this._finish({ disconnected: true }); }
    });
  }

  // Após timeout, uma resposta atrasada poderia ser atribuída ao próximo comando.
  // Aguarda o prompt '>' tardio; se não vier, envia ATI (inofensivo) e aguarda o prompt.
  async _resync() {
    this._needsResync = false;
    this._log('sys', 'Ressincronizando com o adaptador');
    const waitPrompt = (ms) => new Promise((resolve) => {
      const t0 = Date.now();
      const iv = setInterval(() => {
        if (this._buf.includes('>')) { clearInterval(iv); this._buf = this._buf.slice(this._buf.lastIndexOf('>') + 1); resolve(true); }
        else if (Date.now() - t0 > ms || !this.connected) { clearInterval(iv); resolve(false); }
      }, 20);
    });
    if (await waitPrompt(800 * this.timeoutScale)) return true;
    this._buf = '';
    try { this.transport.write('ATI\r'); } catch { return false; }
    const ok = await waitPrompt(2000 * this.timeoutScale);
    this._buf = '';
    return ok;
  }

  /**
   * Inicialização com verificação individual de suporte de cada comando.
   * Retorna relatório da avaliação do adaptador.
   */
  async initialize({ extendedProbe = true, onStep = () => {} } = {}) {
    const steps = [];
    const step = async (cmd, purpose, { timeout, expect } = {}) => {
      onStep({ cmd, purpose, phase: 'start' });
      const r = await this.send(cmd, { timeout });
      let status;
      if (r.error === 'TIMEOUT') status = 'sem_resposta';
      else if (r.error === 'DISCONNECTED') status = 'desconectado';
      else if (r.error === '?') status = 'nao_suportado';
      else if (r.error) status = 'erro';
      else if (expect && !expect(r)) status = 'resposta_inesperada';
      else status = 'suportado';
      const s = { cmd, purpose, status, response: r.lines.join(' | ') || r.error || '', ms: r.ms, error: r.error };
      steps.push(s);
      onStep({ ...s, phase: 'done' });
      return r;
    };
    const okResp = (r) => r.lines.some((l) => /OK/i.test(l)) || r.lines.length === 0;

    await this._resync();
    const z = await step('ATZ', 'Reinicialização completa do adaptador', { timeout: 5000 });
    const zText = z.lines.join(' ');
    await sleep(150);
    await step('ATE0', 'Desativar eco', { expect: okResp });
    this.state.echo = steps.at(-1).status !== 'suportado';
    await step('ATL0', 'Desativar avanço de linha', { expect: okResp });
    await step('ATS0', 'Remover espaços das respostas', { expect: okResp });
    this.state.spaces = steps.at(-1).status !== 'suportado';
    await step('ATH1', 'Exibir cabeçalhos (necessário para separar múltiplas ECUs)', { expect: okResp });
    this.state.headers = steps.at(-1).status === 'suportado';
    await step('ATAT1', 'Temporização adaptativa', { expect: okResp });
    await step('ATSP0', 'Detecção automática de protocolo', { expect: okResp });
    const i = await step('ATI', 'Identificação do firmware', { expect: (r) => /ELM|STN|OBD/i.test(r.lines.join(' ')) });
    await step('AT@1', 'Descrição do dispositivo');
    await step('ATRV', 'Tensão lida pelo adaptador (pino 16)', { expect: (r) => /\d+(\.\d+)?\s*V/i.test(r.lines.join(' ')) });
    const rvLine = steps.at(-1).response;
    if (extendedProbe) {
      await step('ATIGN', 'Estado da entrada de ignição (ELM327 v1.4+)');
      await step('ATPPS', 'Parâmetros programáveis (ELM327 v1.1+)', { timeout: 2500 });
      await step('ATCS', 'Estatísticas CAN');
    }
    await step('ATDP', 'Protocolo atual (antes da busca)');

    const versionSrc = (i.lines.join(' ') || zText);
    const vm = versionSrc.match(/ELM327\s*v?(\d+\.\d+[a-z]?)/i);
    this.state.version = vm ? vm[1] : null;
    this.state.firmwareText = versionSrc;

    // Busca de protocolo: o primeiro pedido OBD força a negociação com a ECU.
    const search = await step('0100', 'Primeira solicitação OBD (força negociação do protocolo)', { timeout: 15000 });
    const dpn = await step('ATDPN', 'Número do protocolo detectado');
    const dp = await step('ATDP', 'Descrição do protocolo detectado');
    const pn = (dpn.lines[0] || '').replace(/^A/i, '').trim().toUpperCase();
    this.state.protocol = PROTOCOLS[pn] ? pn : null;
    this.state.protocolName = this.state.protocol ? PROTOCOLS[pn] : null;
    this.state.protocolText = dp.lines.join(' ');
    this.state.vehicleResponded = search.ok && search.lines.length > 0;
    this.state.searchError = search.error;
    this.state.voltage = parseVoltage(rvLine);

    const assessment = assessAdapter({ steps, state: this.state, stats: this.stats });
    return { steps, state: { ...this.state }, assessment, firstResponse: search };
  }

  async readVoltage() {
    const r = await this.send('ATRV');
    return { ...r, volts: parseVoltage(r.lines.join(' ')) };
  }

  /** Remove os ouvintes do transporte sem fechá-lo (para reutilizar o transporte). */
  detach() { this._offData?.(); this._offClose?.(); this._offData = this._offClose = null; }

  async close() {
    this._offData?.(); this._offClose?.();
    this.connected = false;
    try { await this.transport.close(); } catch {}
  }
}

export function parseVoltage(text) {
  const m = String(text || '').match(/(\d{1,2}(?:\.\d+)?)\s*V/i);
  return m ? parseFloat(m[1]) : null;
}

/**
 * Avaliação qualitativa da capacidade real do adaptador. Não gera notas numéricas
 * arbitrárias: lista constatações verificáveis.
 */
export function assessAdapter({ steps, state, stats }) {
  const findings = [];
  const by = (c) => steps.find((s) => s.cmd === c);
  const sup = (c) => by(c)?.status === 'suportado';
  const v = state.version;
  const genuineVersions = ['1.0', '1.0a', '1.1', '1.2', '1.2a', '1.3', '1.3a', '1.4', '1.4a', '1.4b', '2.0', '2.1', '2.2', '2.3'];
  let isClone = null;
  if (v) {
    if (!genuineVersions.includes(v)) {
      isClone = true;
      findings.push({ nivel: 'atencao', texto: `Firmware declara "ELM327 v${v}". A Elm Electronics não publicou versão ${v}; trata-se de firmware de terceiros (clone). Recursos podem estar incompletos.` });
    } else {
      findings.push({ nivel: 'info', texto: `Firmware declara ELM327 v${v} (versão existente no histórico oficial; não comprova autenticidade do chip).` });
    }
  } else {
    findings.push({ nivel: 'atencao', texto: 'Não foi possível identificar a versão do firmware pelo ATI/ATZ.' });
  }
  if (v && /^1\.[4-9]|^2\./.test(v) && by('ATIGN') && !sup('ATIGN')) {
    findings.push({ nivel: 'atencao', texto: `ATIGN (introduzido no ELM327 v1.4) não é suportado, embora o firmware declare v${v}: versão anunciada não corresponde ao conjunto real de comandos.` });
    if (isClone === null) isClone = true;
  }
  if (by('ATPPS') && !sup('ATPPS')) findings.push({ nivel: 'info', texto: 'ATPPS (parâmetros programáveis) indisponível — comum em clones.' });
  if (!sup('ATH1')) findings.push({ nivel: 'critico', texto: 'ATH1 não suportado: não é possível separar respostas de múltiplas ECUs com segurança.' });
  if (!sup('ATE0')) findings.push({ nivel: 'atencao', texto: 'ATE0 não confirmado: o driver removerá o eco por software.' });
  if (!sup('ATRV')) findings.push({ nivel: 'atencao', texto: 'ATRV indisponível: tensão da bateria só poderá ser obtida pelo PID 0142 (se suportado pela ECU).' });
  if (state.voltage !== null) {
    if (state.voltage < 11.8) findings.push({ nivel: 'atencao', texto: `Tensão no conector OBD de ${state.voltage} V: abaixo do esperado para bateria em repouso com ignição ligada — risco de leituras instáveis e LV RESET.` });
  }
  if (!state.vehicleResponded) {
    findings.push({ nivel: 'critico', texto: `Nenhuma ECU respondeu à solicitação 0100 (${state.searchError || 'sem dados'}). Verifique ignição ligada, encaixe do conector e protocolo.` });
  } else if (state.protocolName) {
    findings.push({ nivel: 'info', texto: `Protocolo negociado: ${state.protocolName}.` });
  }
  const unsupported = steps.filter((s) => s.status === 'nao_suportado').map((s) => s.cmd);
  const noResp = steps.filter((s) => s.status === 'sem_resposta').map((s) => s.cmd);
  if (noResp.length) findings.push({ nivel: 'atencao', texto: `Comandos sem resposta dentro do tempo limite: ${noResp.join(', ')}.` });
  const lat = median(stats.latencies);
  if (lat !== null) findings.push({ nivel: 'info', texto: `Latência mediana por comando: ${Math.round(lat)} ms.` });
  state.isClone = isClone;
  const usable = sup('ATH1') && state.vehicleResponded;
  return { usable, isClone, unsupported, noResponse: noResp, medianLatencyMs: lat, findings };
}
