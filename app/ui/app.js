// ORAKION COMMAND — interface principal (PWA). Vanilla JS, sem build, offline.
import { Store } from './store.js';
import { drawSeries } from './chart.js';
import { runKoeoSession, startTelemetry, serializableSession, SESSION_TYPES } from '../core/session.js';
import { ELM327 } from '../core/elm327.js';
import { evidenceFromSession, makeEvidence, EVIDENCE_TYPES } from '../core/diagnosis/evidence.js';
import { FACTS, FACT_INDEX, COMPASS_CASE, optionLabel } from '../core/diagnosis/facts.js';
import { diagnose, caseFeatures } from '../core/diagnosis/engine.js';
import { TESTS } from '../core/diagnosis/tests-catalog.js';
import { KB, validateKbEntry } from '../core/knowledge/kb.js';
import { DTC_SOURCE } from '../core/knowledge/dtc-generic.js';
import { PIDS, pidHex } from '../core/obd/pids.js';
import { buildReportModel, toHTML, toJSON, toCSV, toPDF } from '../core/report/report.js';
import { WebSerialTransport } from '../core/transports/webserial.js';
import { WebBluetoothTransport } from '../core/transports/webbluetooth.js';
import { WebSocketBridgeTransport, pairWithBridge } from '../core/transports/websocket.js';
import { uid, nowIso } from '../core/util.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (v, u = '') => (typeof v === 'number' ? `${+v.toFixed(2)}${u ? ' ' + u : ''}` : v && typeof v === 'object' ? esc(JSON.stringify(v)) : esc(v ?? '—'));
const ST = { ok: ['OK', 'ok'], nao_suportado: ['Não Suportado', 'warn'], nao_acessivel: ['Não Acessível', 'crit'], sem_dados: ['Sem dados', 'warn'], nao_aplicavel: ['Não aplicável', ''] };
const stPill = (s) => { const [l, c] = ST[s] || [s, '']; return `<span class="pill ${c}">${esc(l)}</span>`; };

const NAV = [
  ['Operação', [['overview', '◈', 'Visão Geral'], ['connect', '⌁', 'Conectar Scanner'], ['vehicle', '▣', 'Identificação do Veículo'], ['full', '⟳', 'Diagnóstico Completo'], ['dtc', '⚠', 'Códigos de Falha'], ['telemetry', '∿', 'Telemetria']]],
  ['Sistemas', [['lube', '◍', 'Sistema de Lubrificação'], ['fuel', '⛽', 'Sistema de Combustível'], ['cng', '◎', 'Sistema GNV'], ['elec', 'ϟ', 'Sistema Elétrico'], ['modules', '▦', 'Módulos Eletrônicos']]],
  ['Análise', [['hyp', '⚖', 'Hipóteses Diagnósticas'], ['evidence', '☰', 'Evidências'], ['inspect', '⚒', 'Inspeção Mecânica'], ['kb', '❖', 'Base de Conhecimento']]],
  ['Registro', [['history', '⏲', 'Histórico'], ['reports', '⎙', 'Relatórios'], ['settings', '⚙', 'Configurações']]],
];

const S = {
  env: localStorage.getItem('orakion.env') === 'demo' ? 'demo' : 'real',
  store: null, transport: null, session: null, elm: null, obd: null, caso: null, dx: null, prev: [],
  log: [], tele: { stop: null, series: {}, pids: [] }, running: false, settings: { baud: 38400, timeout: 3000 },
};

function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 3200); }

// ------------------------------------------------------------------ dados
async function boot() {
  S.store = new Store(S.env);
  const set = await S.store.get('settings', 'app').catch(() => null);
  if (set) Object.assign(S.settings, set.valor);
  const active = await S.store.get('settings', 'activeCase');
  S.caso = active ? await S.store.get('cases', active.valor) : null;
  if (!S.caso) await newCase();
  const sid = S.caso.sessoes?.at(-1);
  if (sid) S.session = await S.store.get('sessions', sid);
  S.prev = (await S.store.all('cases')).filter((c) => c.id !== S.caso.id && c.resolucao);
  recompute();
  $('#envbar').hidden = S.env !== 'demo';
  $('#envbar').textContent = 'AMBIENTE DE DEMONSTRAÇÃO — dados simulados, armazenados separadamente dos dados reais';
  renderNav(); route();
}

async function newCase(veiculo = {}) {
  S.caso = { id: uid('caso'), criadoEm: nowIso(), veiculo, evidencias: [], sessoes: [], reparos: [], resolucao: null };
  S.session = null;
  await saveCase();
}
async function saveCase() { await S.store.put('cases', S.caso); await S.store.put('settings', { id: 'activeCase', valor: S.caso.id }); }
function recompute() { S.dx = diagnose(S.caso.evidencias, { previousCases: S.prev }); }
function factValue(chave) { const a = S.caso.evidencias.filter((e) => e.chave === chave); return a.length ? a[a.length - 1].valor : undefined; }

async function setFact(chave, valor, extra = {}) {
  const f = FACT_INDEX[chave];
  S.caso.evidencias = S.caso.evidencias.filter((e) => !(e.chave === chave && e.tipo !== 'eletronica'));
  if (valor !== '' && valor !== null && valor !== undefined && !(typeof valor === 'number' && Number.isNaN(valor))) {
    S.caso.evidencias.push(makeEvidence({ tipo: f.tipo, chave, valor, unidade: f.unidade || '', fonte: extra.fonte || 'Registro manual do operador', observacao: extra.observacao || '' }));
  }
  await saveCase(); recompute();
}

// ------------------------------------------------------------------ conexão
function setConn(state, text) {
  const el = $('#connStatus');
  el.innerHTML = `<span class="dot ${state}"></span><span>${esc(text)}</span>`;
}
function attachTransport(t) {
  S.transport = t;
  setConn('on', t.label || t.kind);
  t.on('close', () => { if (S.transport === t) { S.transport = null; S.elm = null; S.obd = null; stopTele(); setConn('off', 'Desconectado'); toast('Conexão com o adaptador encerrada'); if (current() === 'connect') route(); } });
  t.on('error', (e) => pushLog({ dir: 'sys', text: 'Erro de transporte: ' + (e?.message || e) }));
}
async function disconnect() { stopTele(); S.elm?.detach(); await S.transport?.close(); S.transport = null; S.elm = null; S.obd = null; setConn('off', 'Desconectado'); }

function logLine(box, e) { const d = document.createElement('div'); d.className = e.dir; d.textContent = `${e.dir === 'tx' ? '→' : e.dir === 'rx' ? '←' : '•'} ${e.text?.replace(/\r/g, '⏎') ?? ''}${e.ms != null ? `  (${e.ms} ms)` : ''}${e.reason ? '  ' + e.reason : ''}`; box.appendChild(d); }
function pushLog(e) {
  S.log.push(e); if (S.log.length > 600) S.log.shift();
  const box = $('#elmlog');
  if (box) { logLine(box, e); box.scrollTop = box.scrollHeight; }
}
function fillLog() { const box = $('#elmlog'); if (!box) return; box.innerHTML = ''; S.log.slice(-250).forEach((e) => logLine(box, e)); box.scrollTop = box.scrollHeight; }

async function runSession() {
  if (!S.transport) { toast('Conecte um adaptador primeiro'); location.hash = '#connect'; return; }
  if (S.running) return;
  if (S.env === 'real' && S.transport.kind === 'sim') { toast('Simulador não é permitido no ambiente real'); return; }
  stopTele(); S.elm?.detach();
  S.running = true; setConn('busy', 'Sessão em andamento');
  const prog = $('#prog'); const lbl = $('#progLabel');
  const session = await runKoeoSession(S.transport, {
    mode: S.env === 'real' ? 'real' : 'demo', vehicle: S.caso.veiculo, adapterLabel: S.transport.label || S.transport.kind,
    elmOptions: { timeout: S.settings.timeout },
    onProgress: ({ step, total, label }) => { if (prog) prog.style.width = `${(step / total) * 100}%`; if (lbl) lbl.textContent = `${step}/${total} — ${label}`; },
    onLog: pushLog,
  });
  S.running = false;
  S.session = session; S.elm = session._elm; S.obd = session._obd;
  if (S.transport) setConn('on', S.transport.label || S.transport.kind);
  const ser = serializableSession(session);
  await S.store.put('sessions', ser);
  S.caso.sessoes = [...(S.caso.sessoes || []), ser.id];
  S.caso.evidencias = [...S.caso.evidencias.filter((e) => e.tipo !== 'eletronica'), ...evidenceFromSession(ser)];
  if (ser.inventario?.vin && !S.caso.veiculo.vin) S.caso.veiculo.vin = ser.inventario.vin;
  await saveCase(); recompute();
  toast(`Sessão concluída: ${ser.comunicacao.estado}, ${ser.dtcs.lista.length} DTC(s)`);
  route();
}

// ------------------------------------------------------------------ telemetria
function stopTele() { if (S.tele.stop) { S.tele.stop(); S.tele.stop = null; } }

// ------------------------------------------------------------------ navegação
function renderNav() {
  $('#nav').innerHTML = NAV.map(([sec, items]) => `<div class="sec">${sec}</div>` + items.map(([id, ic, t]) => `<a href="#${id}" data-id="${id}"><span class="ic">${ic}</span>${t}</a>`).join('')).join('');
  $('#nav').addEventListener('click', () => $('#nav').classList.remove('open'));
}
const current = () => (location.hash.slice(1) || 'overview');
function route() {
  const id = current();
  $$('#nav a').forEach((a) => a.classList.toggle('active', a.dataset.id === id));
  const v = $('#view');
  const fn = SCREENS[id] || SCREENS.overview;
  v.innerHTML = fn();
  (BIND[id] || (() => {}))(v);
  bindFacts(v);
  v.focus({ preventScroll: true });
}
window.addEventListener('hashchange', route);
$('#menuBtn').addEventListener('click', () => $('#nav').classList.toggle('open'));

// ------------------------------------------------------------------ componentes
function factsForm(groups, { only = null } = {}) {
  const list = FACTS.filter((f) => groups.includes(f.grupo) && (!only || only.includes(f.chave)));
  return `<div class="form">${list.map((f) => {
    const v = factValue(f.chave);
    let input;
    if (f.kind === 'bool') input = `<select data-fact="${f.chave}"><option value="">—</option><option value="true"${v === true ? ' selected' : ''}>Sim</option><option value="false"${v === false ? ' selected' : ''}>Não</option></select>`;
    else if (f.kind === 'select') input = `<select data-fact="${f.chave}"><option value="">—</option>${f.options.map((o) => `<option value="${o.v}"${v === o.v ? ' selected' : ''}>${esc(o.l)}</option>`).join('')}</select>`;
    else if (f.kind === 'number') input = `<input type="number" step="any" inputmode="decimal" data-fact="${f.chave}" value="${v ?? ''}" placeholder="${esc(f.unidade || '')}">`;
    else input = `<input type="text" data-fact="${f.chave}" value="${esc(v ?? '')}">`;
    return `<div class="field"><label>${esc(f.label)}${f.unidade ? ` (${esc(f.unidade)})` : ''} <span class="pill">${esc(f.tipo)}</span></label>${input}</div>`;
  }).join('')}</div>`;
}
function bindFacts(root) {
  $$('[data-fact]', root).forEach((el) => el.addEventListener('change', async () => {
    const f = FACT_INDEX[el.dataset.fact];
    let v = el.value;
    if (f.kind === 'bool') v = v === '' ? '' : v === 'true';
    else if (f.kind === 'number') v = v === '' ? '' : parseFloat(v.replace(',', '.'));
    await setFact(f.chave, v);
    toast('Evidência registrada: ' + f.label);
    const box = $('#hypBox'); if (box) box.innerHTML = hypList(box.dataset.sys?.split(','));
  }));
}

function hypCard(h) {
  const li = (a, cls = '') => (a.length ? `<ul class="${cls}">${a.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p class="mut">—</p>');
  return `<div class="hyp ${h.status}"><div class="row" style="justify-content:space-between"><h3>${esc(h.componente)}</h3><div class="row"><span class="pill acc">${esc(h.statusLabel)}</span><span class="pill ${h.gravidade === 'critica' ? 'crit' : h.gravidade === 'alta' ? 'warn' : ''}">gravidade: ${esc(h.gravidade)}</span></div></div>
  <p class="mut">${esc(h.descricao)}</p>
  <div class="cols"><div><b class="ok">Evidências favoráveis</b>${li(h.evidenciasFavoraveis)}</div><div><b class="crit">Evidências contrárias</b>${li(h.evidenciasContrarias)}</div><div><b class="warn">Informações ausentes</b>${li(h.informacoesAusentes)}</div></div>
  <details><summary>Testes, critérios e próxima ação</summary>
  <p><b>Testes recomendados:</b></p><ul>${h.testesRecomendados.map((t) => `<li><b>${esc(t.nome)}</b>${t.motor ? ' <span class="pill crit">motor funcionando</span>' : ' <span class="pill ok">sem partida</span>'}${t.invasivo ? ' <span class="pill">invasivo</span>' : ''} — ${esc(t.procedimento)}</li>`).join('')}</ul>
  <p><b>Critério de confirmação:</b> ${esc(h.criterioConfirmacao)}<br><b>Critério de descarte:</b> ${esc(h.criterioDescarte)}<br><b>Próxima ação:</b> ${esc(h.proximaAcao)}</p></details>
  ${h.notas.length ? `<div class="alert info">${h.notas.map(esc).join('<br>')}</div>` : ''}</div>`;
}
function hypList(sistemas = null) {
  const hs = S.dx.hipoteses.filter((h) => !sistemas || sistemas.includes(h.sistema));
  const relevant = hs.filter((h) => h.status !== 'aberta' || h.evidenciasFavoraveis.length);
  const open = hs.filter((h) => !relevant.includes(h));
  return (relevant.map(hypCard).join('') || '<p class="mut">Nenhuma hipótese com evidências registradas ainda.</p>') +
    (open.length ? `<details><summary>${open.length} hipótese(s) aberta(s) sem evidência</summary>${open.map(hypCard).join('')}</details>` : '');
}
function safetyBlock() {
  return S.dx.seguranca.map((s) => `<div class="alert ${s.nivel === 'critico' ? 'crit' : 'warn'}"><b>${s.nivel === 'critico' ? 'SEGURANÇA' : 'Atenção'}:</b> ${esc(s.texto)}</div>`).join('');
}
function availTable(sistemas) {
  const rows = (S.session?.disponibilidade || []).filter((a) => sistemas.includes(a.sistema));
  if (!rows.length) return `<p class="mut">Nenhuma sessão de leitura registrada. Execute o <a href="#full">Diagnóstico Completo</a>.</p>`;
  return `<div class="tbl"><table><tr><th>Parâmetro</th><th>Status</th><th>Valor</th><th>Fonte / motivo</th></tr>${rows.map((a) => `<tr><td>${esc(a.nome)}</td><td>${stPill(a.status)}</td><td class="mono">${a.status === 'ok' ? fmt(a.valor, a.unidade) : '—'}</td><td class="mut">${esc(a.fonte || a.motivo || '')}</td></tr>`).join('')}</table></div>`;
}
function noSession() { return `<div class="alert info">Nenhuma sessão de leitura neste caso. <a href="#full">Executar diagnóstico</a>.</div>`; }
function download(name, data, type) {
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
}

// ------------------------------------------------------------------ telas
const SCREENS = {
  overview() {
    const s = S.session; const v = S.caso.veiculo;
    const stored = s?.dtcs?.lista?.filter((d) => d.tipo === 'armazenado').length ?? '—';
    const pend = s?.dtcs?.lista?.filter((d) => d.tipo === 'pendente').length ?? '—';
    const mil = s?.monitores && Object.values(s.monitores).find((m) => m && 'mil' in m);
    const volt = s?.tensao?.atrvFinal ?? s?.tensao?.atrv;
    return `<h1>Visão Geral</h1><p class="sub">Caso ${esc(S.caso.id)} · ambiente <b>${S.env === 'real' ? 'REAL' : 'DEMONSTRAÇÃO'}</b></p>
    ${safetyBlock()}
    <div class="grid">
      <div class="card hl"><div class="lbl">Veículo</div><div style="font-size:17px;font-weight:600">${esc([v.fabricante, v.modelo, v.anoModelo].filter(Boolean).join(' ') || 'Não identificado')}</div><div class="mut">${esc(v.motor || '')}</div><div class="mono mut">${esc(v.vin || 'VIN não lido')}</div></div>
      <div class="card"><div class="lbl">Comunicação</div><div class="kpi" style="font-size:18px">${esc(s?.comunicacao?.estado || 'sem sessão')}</div><div class="mut">${esc(s?.protocolo?.nome || '')}</div></div>
      <div class="card"><div class="lbl">DTCs armazenados / pendentes</div><div class="kpi">${stored}<small>/ ${pend}</small></div><div class="mut">MIL: ${mil ? (mil.mil ? '<b class="crit">ACESA</b>' : 'apagada') : '—'}</div></div>
      <div class="card"><div class="lbl">Tensão no conector OBD</div><div class="kpi">${volt != null ? volt.toFixed(1) : '—'}<small>V</small></div><div class="mut">ATRV (adaptador)</div></div>
      <div class="card"><div class="lbl">Hipóteses</div><div class="kpi">${S.dx.hipoteses.filter((h) => ['sustentada', 'em_conflito'].includes(h.status)).length}<small>sustentadas</small></div><div class="mut">${S.dx.confirmadas.length} confirmada(s) · ${S.dx.contradicoes.length} contradição(ões)</div></div>
    </div>
    <h2>Ações</h2><div class="row"><a class="btn pri" href="#connect">Conectar scanner</a><a class="btn" href="#full">Sessão KOEO (sem partida)</a><button class="btn" id="loadCompass">Carregar caso de homologação: Jeep Compass 2019 (relato)</button><button class="btn" id="newCase">Novo caso</button></div>
    <h2>Próximos testes sugeridos</h2>${S.dx.proximosTestes.slice(0, 6).map((t) => `<div class="card" style="margin:6px 0"><b>${esc(t.nome)}</b> ${t.motor ? '<span class="pill crit">exige motor funcionando</span>' : '<span class="pill ok">sem partida</span>'} ${t.invasivo ? '<span class="pill">invasivo</span>' : ''}<div class="mut">${esc(t.procedimento)}</div></div>`).join('') || '<p class="mut">—</p>'}
    <h2>Contradições</h2>${S.dx.contradicoes.map((c) => `<div class="alert warn">${esc(c)}</div>`).join('') || '<p class="mut">Nenhuma.</p>'}`;
  },

  connect() {
    const ws = WebSerialTransport.available(), ble = WebBluetoothTransport.available();
    const secure = window.isSecureContext;
    return `<h1>Conectar Scanner</h1><p class="sub">Escolha o caminho de comunicação disponível neste dispositivo. A compatibilidade da interface não garante compatibilidade física do scanner.</p>
    ${S.transport ? `<div class="alert info">Conectado: <b>${esc(S.transport.label || S.transport.kind)}</b> <button class="btn" id="disc">Desconectar</button> <button class="btn" id="probe">Avaliar adaptador</button> <a class="btn pri" href="#full">Ir para diagnóstico</a></div>` : ''}
    <div class="grid">
      <div class="card"><h3>Bluetooth Classic (SPP) / USB — Web Serial</h3><p class="mut">Chrome/Edge em Windows, Linux, macOS e ChromeOS. Para ELM327 Bluetooth V1.5: parear o adaptador no sistema (PIN usual 1234 ou 0000) e selecionar a porta. Disponibilidade: ${ws ? '<b class="ok">detectada</b>' : '<b class="crit">indisponível neste navegador</b>'}${!secure ? ' (requer HTTPS ou localhost)' : ''}.</p>
        <div class="field"><label>Velocidade (USB; ignorada em Bluetooth)</label><select id="baud">${[9600, 38400, 115200, 230400, 500000].map((b) => `<option${b === S.settings.baud ? ' selected' : ''}>${b}</option>`).join('')}</select></div>
        <button class="btn pri" id="cSerial" ${ws ? '' : 'disabled'}>Selecionar porta</button></div>
      <div class="card"><h3>Bluetooth Low Energy — Web Bluetooth</h3><p class="mut">Somente adaptadores BLE (não funciona com ELM327 Bluetooth Classic). Chrome Android/desktop. Disponibilidade: ${ble ? '<b class="ok">detectada</b>' : '<b class="crit">indisponível</b>'}.</p><button class="btn pri" id="cBle" ${ble ? '' : 'disabled'}>Procurar dispositivo BLE</button></div>
      <div class="card"><h3>Ponte Universal ORAKION (Wi-Fi local)</h3><p class="mut">Para iPhone/iPad, adaptadores Wi-Fi (TCP) e navegadores sem acesso direto ao hardware. Execute a ponte no computador/Android ligado ao scanner e informe o código exibido.</p>
        <div class="field"><label>Endereço da ponte</label><input id="bUrl" value="${esc(localStorage.getItem('orakion.bridge') || location.origin)}"></div>
        <div class="field"><label>Código de pareamento</label><input id="bCode" inputmode="numeric" maxlength="6"></div>
        <button class="btn pri" id="cBridge">Parear e conectar</button></div>
      ${S.env === 'demo' ? `<div class="card" style="border-color:var(--warn)"><h3>Simulador ELM327 (demonstração)</h3><p class="mut">Disponível somente no ambiente de demonstração.</p><div class="field"><label>Cenário</label><select id="simSc"></select></div><button class="btn warn" id="cSim">Conectar ao simulador</button></div>` : `<div class="card"><h3>Simulador</h3><p class="mut">Bloqueado no ambiente real. Para treinar, altere para Demonstração em <a href="#settings">Configurações</a>.</p></div>`}
    </div>
    <div id="probeOut"></div>
    <h2>Console do adaptador (dados brutos)</h2><div class="log" id="elmlog"></div>`;
  },

  vehicle() {
    const v = S.caso.veiculo; const inv = S.session?.inventario || {};
    const f = (k, l) => `<div class="field"><label>${l}</label><input data-veh="${k}" value="${esc(v[k] ?? '')}"></div>`;
    return `<h1>Identificação do Veículo</h1><p class="sub">Dados lidos da ECU (Modo 09) são distinguidos dos informados manualmente.</p>
    <h2>Lido da ECU</h2>${S.session ? `<div class="tbl"><table>
      <tr><th>VIN</th><td class="mono">${esc(inv.vin || 'Não obtido')} ${inv.status?.['02'] ? stPill(inv.status['02']) : ''}</td></tr>
      <tr><th>Validação VIN</th><td>${esc(inv.vinCheck ? `WMI ${inv.vinCheck.wmi}; dígito verificador ${inv.vinCheck.digitoVerificador}` : '—')}</td></tr>
      <tr><th>Calibração (CALID)</th><td class="mono">${esc(Object.entries(inv.calids || {}).map(([e, l]) => `${e}: ${l.join(', ')}`).join(' | ') || 'Não obtido')}</td></tr>
      <tr><th>CVN</th><td class="mono">${esc(Object.entries(inv.cvns || {}).map(([e, l]) => `${e}: ${l.join(', ')}`).join(' | ') || 'Não obtido')}</td></tr>
      <tr><th>Nome das ECUs</th><td>${esc(Object.entries(inv.ecuNames || {}).map(([e, n]) => `${e}: ${n}`).join(' | ') || 'Não obtido')}</td></tr>
      <tr><th>Protocolo</th><td>${esc(S.session.protocolo?.nome || 'Não identificado')}</td></tr>
      <tr><th>ECUs que responderam</th><td>${esc((S.session.ecus || []).map((e) => `${e.endereco} — ${e.papel}`).join('; ') || 'nenhuma')}</td></tr></table></div>` : noSession()}
    <h2>Informado pelo operador</h2><div class="form">${f('fabricante', 'Fabricante')}${f('modelo', 'Modelo')}${f('anoModelo', 'Ano-modelo')}${f('motor', 'Motor')}${f('vin', 'VIN (placa/documento)')}${f('placa', 'Placa')}${f('km', 'Quilometragem atual')}</div>`;
  },

  full() {
    const s = S.session;
    return `<h1>Diagnóstico Completo</h1><p class="sub">${esc(SESSION_TYPES.KOEO.nome)} — ${esc(SESSION_TYPES.KOEO.descricao)}</p>
    <div class="alert info">Procedimento: ignição LIGADA, motor DESLIGADO. Nenhuma etapa solicita partida. Nenhum código é apagado (modo 04 bloqueado no driver).</div>
    <div class="row"><button class="btn pri" id="run" ${S.transport ? '' : 'disabled'}>Iniciar sessão KOEO</button>${S.transport ? '' : '<a class="btn" href="#connect">Conectar scanner</a>'}</div>
    <div style="margin:12px 0"><div class="progress"><div id="prog"></div></div><div class="mut" id="progLabel"></div></div>
    ${s ? `<h2>Última sessão</h2><div class="grid">
      <div class="card"><div class="lbl">Estado</div><b>${esc(s.comunicacao.estado)}</b><div class="mut">${esc(s.inicio)}</div></div>
      <div class="card"><div class="lbl">Adaptador</div><b>${esc(s.adaptador?.firmware || '—')}</b><div class="mut">${s.adaptador?.clone ? 'Firmware de terceiros (clone)' : ''}</div></div>
      <div class="card"><div class="lbl">Protocolo</div><b>${esc(s.protocolo?.nome || '—')}</b></div>
      <div class="card"><div class="lbl">Motor</div><b>${esc(s.estadoMotor || '—')}</b></div>
      <div class="card"><div class="lbl">Comandos / timeouts / erros</div><b class="mono">${s.estatisticas?.comandos} / ${s.estatisticas?.timeouts} / ${s.estatisticas?.erros}</b></div></div>
      ${(s.avisos || []).map((a) => `<div class="alert warn">${esc(a)}</div>`).join('')}
      <h3>Avaliação do adaptador</h3>${(s.adaptador?.avaliacao?.findings || []).map((f) => `<div class="alert ${f.nivel === 'critico' ? 'crit' : f.nivel === 'atencao' ? 'warn' : 'info'}">${esc(f.texto)}</div>`).join('')}
      <details><summary>Verificação individual dos comandos (${s.adaptador?.comandos?.length || 0})</summary><div class="tbl"><table><tr><th>Comando</th><th>Finalidade</th><th>Status</th><th>Resposta</th><th>ms</th></tr>${(s.adaptador?.comandos || []).map((c) => `<tr><td class="mono">${esc(c.cmd)}</td><td>${esc(c.purpose)}</td><td>${esc(c.status)}</td><td class="mono">${esc(c.response)}</td><td>${c.ms}</td></tr>`).join('')}</table></div></details>
      <h3>Disponibilidade de dados</h3>${availTable(['motor', 'combustivel', 'lubrificacao', 'eletrica', 'gnv', 'transmissao', 'diagnostico'])}
      ${s.anomalias?.length ? `<h3>Anomalias de protocolo</h3>${s.anomalias.map((a) => `<div class="alert warn mono">${esc(a)}</div>`).join('')}` : ''}
      <div class="row" style="margin-top:12px"><a class="btn pri" href="#hyp">Ver hipóteses</a><a class="btn" href="#dtc">Códigos de falha</a><a class="btn" href="#reports">Gerar relatório</a></div>` : ''}
    <h2>Console</h2><div class="log" id="elmlog"></div>`;
  },

  dtc() {
    const s = S.session; if (!s) return `<h1>Códigos de Falha</h1>${noSession()}`;
    const by = (t) => s.dtcs.lista.filter((d) => d.tipo === t);
    const tbl = (list) => list.length ? `<div class="tbl"><table><tr><th>Código</th><th>ECU</th><th>Escopo</th><th>Descrição genérica</th><th>Sistemas</th></tr>${list.map((d) => `<tr><td class="mono"><b>${esc(d.code)}</b></td><td class="mono">${esc(d.ecu)}</td><td>${esc(d.escopo)}</td><td>${d.desc ? esc(d.desc) : '<span class="warn">Sem descrição na base — consultar documentação do fabricante (não inventamos significado)</span>'}</td><td>${esc((d.sistemas || []).join(', '))}</td></tr>`).join('')}</table></div>` : '<p class="mut">Nenhum.</p>';
    const ff = s.freezeFrame;
    return `<h1>Códigos de Falha</h1><p class="sub">Um código indica a condição detectada pelo monitor, não o componente defeituoso. Fonte das descrições: ${esc(DTC_SOURCE.fonte)}.</p>
    ${['armazenados', 'pendentes', 'permanentes'].map((k) => `<span class="pill">${k}: ${s.dtcs[k] ? (ST[s.dtcs[k].status]?.[0] || s.dtcs[k].status) : 'não lido'}</span>`).join(' ')}
    <h2>Armazenados (Modo 03)</h2>${tbl(by('armazenado'))}<h2>Pendentes (Modo 07)</h2>${tbl(by('pendente'))}<h2>Permanentes (Modo 0A)</h2>${tbl(by('permanente'))}
    <h2>Freeze Frame (Modo 02)</h2>${ff?.status === 'ok' ? `<p>Gerado por <b class="mono">${esc(ff.dtc.code)}</b> (ECU ${esc(ff.dtc.ecu)})</p><div class="tbl"><table>${ff.values.map((v) => { const ok = Object.values(v.byEcu || {}).find((x) => x.status === 'ok'); return `<tr><td>${esc(v.name)}</td><td class="mono">${ok ? fmt(ok.value, v.unit) : stPill(v.status)}</td></tr>`; }).join('')}</table></div>` : `<p class="mut">${esc(ff?.motivo || 'Não lido')}</p>`}
    <h2>Modo 06 — resultados dos monitores</h2>${s.modo06?.results?.length ? `<div class="tbl"><table><tr><th>Monitor</th><th>Teste</th><th>Valor</th><th>Limites</th><th>Resultado</th></tr>${s.modo06.results.map((t) => `<tr><td>${esc(t.monitor)}</td><td>${esc(t.teste)}</td><td class="mono">${t.valor} ${esc(t.unidade)}</td><td class="mono">${t.min}–${t.max}</td><td class="${t.resultado === 'dentro dos limites' ? 'ok' : 'crit'}">${esc(t.resultado)}</td></tr>`).join('')}</table></div>` : `<p class="mut">${esc(s.modo06?.motivo || 'Sem resultados')}</p>`}
    <p class="mut">Modo 05: ${esc(s.modo05?.motivo || '—')}</p>`;
  },

  telemetry() {
    const sup = S.obd ? [...new Set(Object.values(S.obd.supported).flat())].filter((p) => PIDS[p] && !PIDS[p].complex) : [];
    return `<h1>Telemetria</h1><p class="sub">Leitura contínua dos PIDs suportados. Valores com motor desligado são estáticos.</p>
    <div class="alert warn">Com alerta de pressão de óleo e ruído, funcionar o motor pode agravar danos. Use telemetria com motor em funcionamento somente após avaliar o risco mecânico.</div>
    ${S.obd && S.transport ? `<div class="row">${sup.map((p) => `<label class="pill"><input type="checkbox" data-pid="${p}" ${[0x0c, 0x05, 0x06, 0x07, 0x42].includes(p) ? 'checked' : ''}> ${esc(PIDS[p].name)}</label>`).join('')}</div>
    <div class="row" style="margin:10px 0"><button class="btn pri" id="tStart">Iniciar</button><button class="btn" id="tStop">Parar</button><button class="btn" id="tSave">Gravar amostras na sessão</button></div><div class="grid" id="tCards"></div>`
      : `<div class="alert info">Conecte o adaptador e execute uma sessão de diagnóstico para identificar os PIDs suportados.</div>`}`;
  },

  lube() {
    return `<h1>Sistema de Lubrificação</h1><p class="sub">Evidência eletrônica e evidência mecânica são tratadas separadamente. A pressão de óleo real só é comprovada por manômetro.</p>
    ${safetyBlock()}
    <div class="alert info"><b>Pressão de óleo:</b> ${esc(S.dx.pressaoOleo.texto)}</div>
    <h2>Dados eletrônicos</h2>${availTable(['lubrificacao'])}
    <h2>Relato e manutenção</h2>${factsForm(['Relato', 'Manutenção'], { only: ['relato.alerta_oleo', 'relato.alerta_oleo_tipo', 'relato.alerta_comportamento', 'relato.alerta_dias_apos_troca', 'relato.km_apos_alerta', 'relato.nivel_oleo_vareta', 'relato.ruido_motor', 'relato.ruido_tipo', 'relato.ruido_quando', 'manutencao.troca_oleo_recente', 'manutencao.km_troca', 'manutencao.oleo_marca', 'manutencao.oleo_especificacao', 'manutencao.oleo_especificacao_manual', 'manutencao.oleo_conforme', 'manutencao.oleo_volume_litros', 'manutencao.filtro_codigo', 'manutencao.filtro_conforme', 'manutencao.carter_removido'] })}
    <h2>Medição mecânica (manômetro)</h2><p class="mut">Sem especificação documentada do fabricante (valor + fonte), o sistema não julga a pressão medida.</p>${factsForm(['Lubrificação'])}
    <h2>Hipóteses de lubrificação</h2><div id="hypBox" data-sys="lubrificacao">${hypList(['lubrificacao'])}</div>`;
  },

  fuel() {
    return `<h1>Sistema de Combustível</h1><p class="sub">Injeção, adaptação flex, mistura, falhas de combustão e qualidade do combustível.</p>
    <h2>Dados eletrônicos</h2>${availTable(['combustivel'])}
    <h2>Relato e testes</h2>${factsForm(['Combustível'])}${factsForm(['Relato'], { only: ['relato.partida_tipo', 'relato.mil_acesa'] })}
    <h2>Laboratório</h2>${factsForm(['Laboratório'], { only: ['laboratorio.combustivel_conforme', 'laboratorio.etanol_na_gasolina_pct', 'laboratorio.diluicao_combustivel', 'laboratorio.diluicao_pct'] })}
    <h2>Hipóteses</h2><div id="hypBox" data-sys="combustivel">${hypList(['combustivel'])}</div>`;
  },

  cng() {
    return `<h1>Sistema GNV</h1><div class="alert warn">A central do kit GNV é independente da ECU original e normalmente exige interface e protocolo do fabricante do kit. O ELM327 no conector OBD <b>não</b> acessa essa central. Efeitos indiretos podem aparecer na ECU original (correções, falhas de combustão, DTCs de injetores).</div>
    ${availTable(['gnv'])}<h2>Registro</h2>${factsForm(['GNV'])}${factsForm(['Combustível'], { only: ['relato.combustivel_no_evento'] })}
    <h2>Hipóteses</h2><div id="hypBox" data-sys="gnv">${hypList(['gnv'])}</div>`;
  },

  elec() {
    const s = S.session;
    return `<h1>Sistema Elétrico</h1>
    <div class="grid"><div class="card"><div class="lbl">ATRV inicial / final</div><div class="kpi">${s?.tensao?.atrv ?? '—'}<small>/ ${s?.tensao?.atrvFinal ?? '—'} V</small></div><div class="mut">Medido pelo adaptador no pino 16</div></div>
    <div class="card"><div class="lbl">Tensão do módulo (PID 42)</div><div class="kpi">${s?.tensao?.ecu != null ? s.tensao.ecu.toFixed(2) : '—'}<small>V</small></div><div class="mut">${s?.tensao?.ecu != null ? 'Informado pela ECU' : 'Não suportado/não lido'}</div></div>
    <div class="card"><div class="lbl">Comunicação</div><div class="kpi" style="font-size:18px">${esc(s?.comunicacao?.estado || '—')}</div><div class="mut">${s?.estatisticas ? `${s.estatisticas.timeouts} timeouts` : ''}</div></div></div>
    ${S.transport ? '<button class="btn" id="readV">Ler tensão agora (ATRV)</button> <span id="vNow" class="mono"></span>' : ''}
    <h2>Medições e testes</h2>${factsForm(['Elétrica'])}${factsForm(['Relato'], { only: ['relato.partida_tipo'] })}
    <h2>Hipóteses</h2><div id="hypBox" data-sys="eletrica">${hypList(['eletrica'])}</div>`;
  },

  modules() {
    const m = S.session?.modulos || [];
    return `<h1>Módulos Eletrônicos</h1><p class="sub">Módulos não acessados são registrados explicitamente. Veículos FCA/Stellantis podem possuir Security Gateway; o ORAKION não tenta contorná-lo.</p>
    ${m.length ? `<div class="tbl"><table><tr><th>Módulo</th><th>Status</th><th>Endereço / via</th><th>Motivo</th></tr>${m.map((x) => `<tr><td>${esc(x.modulo)}</td><td>${x.status === 'acessivel' ? '<span class="pill ok">Acessível</span>' : '<span class="pill crit">Não Acessível</span>'}</td><td class="mono">${esc(x.endereco || '')} ${esc(x.via || '')}</td><td class="mut">${esc(x.motivo || '')}</td></tr>`).join('')}</table></div>` : noSession()}`;
  },

  hyp() {
    return `<h1>Hipóteses Diagnósticas</h1><p class="sub">${esc(S.dx.aviso)}</p>${safetyBlock()}
    ${S.dx.contradicoes.map((c) => `<div class="alert warn"><b>Contradição:</b> ${esc(c)}</div>`).join('')}
    ${S.dx.confirmadas.length ? `<div class="alert info"><b>Confirmado por teste:</b> ${S.dx.confirmadas.map((h) => esc(h.componente)).join('; ')}</div>` : '<div class="alert info">Nenhum diagnóstico confirmado. As hipóteses dependem dos testes indicados.</div>'}
    ${S.dx.casosSemelhantes.length ? `<h2>Casos resolvidos semelhantes (consulta à memória)</h2>${S.dx.casosSemelhantes.map((c) => `<div class="card">${esc(c.causa)} — <span class="mut">${esc(c.comprovacao)}</span><div class="mut">Em comum: ${esc(c.comuns.join(', '))}</div></div>`).join('')}` : ''}
    <div id="hypBox">${hypList()}</div>
    <h2>Limitações</h2><ul>${S.dx.limitacoes.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>`;
  },

  evidence() {
    const ev = S.caso.evidencias;
    return `<h1>Evidências</h1><p class="sub">${Object.entries(S.dx.resumoEvidencias).map(([k, n]) => `${esc(EVIDENCE_TYPES[k] || k)}: ${n}`).join(' · ') || 'Nenhuma evidência'}</p>
    <div class="tbl"><table><tr><th>Natureza</th><th>Chave</th><th>Valor</th><th>Fonte</th><th>Data</th><th></th></tr>${ev.map((e) => `<tr><td><span class="pill ${e.tipo === 'eletronica' ? 'acc' : e.tipo === 'relato' ? '' : 'ok'}">${esc(e.tipo)}</span></td><td class="mono">${esc(FACT_INDEX[e.chave]?.label || e.chave)}</td><td>${e.tipo === 'eletronica' ? fmt(e.valor, e.unidade) : esc(optionLabel(e.chave, e.valor))}${e.anexos?.length ? ` <span class="pill">${e.anexos.length} anexo(s)</span>` : ''}</td><td class="mut">${esc(e.fonte)}</td><td class="mut">${esc(e.t?.slice(0, 16).replace('T', ' '))}</td><td>${e.tipo !== 'eletronica' ? `<button class="btn" data-del="${e.id}">remover</button>` : ''}</td></tr>`).join('')}</table></div>`;
  },

  inspect() {
    const fotos = S.caso.evidencias.filter((e) => e.chave === 'inspecao.foto');
    return `<h1>Inspeção Mecânica</h1><p class="sub">Registro de inspeções, testes físicos e laudos. Estes registros são as únicas evidências capazes de confirmar ou descartar hipóteses.</p>
    <h2>Plano de testes (prioriza testes sem partida e não invasivos)</h2><div class="tbl"><table><tr><th>#</th><th>Teste</th><th>Condição</th><th>Hipóteses atendidas</th></tr>${S.dx.proximosTestes.map((t, i) => `<tr><td>${i + 1}</td><td><b>${esc(t.nome)}</b><div class="mut">${esc(t.procedimento)}</div></td><td>${t.motor ? '<span class="pill crit">motor funcionando</span>' : '<span class="pill ok">sem partida</span>'} ${t.invasivo ? '<span class="pill">invasivo</span>' : ''}</td><td class="mut">${t.hipoteses.length}</td></tr>`).join('')}</table></div>
    <h2>Inspeções</h2>${factsForm(['Inspeção'])}<h2>Laboratório</h2>${factsForm(['Laboratório'])}
    <h2>Fotografias</h2><div class="row"><input type="text" id="fotoDesc" placeholder="Descrição da foto" style="flex:1;min-width:200px" class="field"><input type="file" id="fotoIn" accept="image/*" capture="environment" multiple></div>
    <div class="grid" style="margin-top:10px">${fotos.map((f) => `<div class="card">${(f.anexos || []).map((a) => `<img src="${a}" alt="${esc(f.valor)}" style="width:100%;border-radius:8px">`).join('')}<div class="mut">${esc(f.valor)} · ${esc(f.t.slice(0, 16))}</div></div>`).join('')}</div>`;
  },

  kb() {
    return `<h1>Base de Conhecimento</h1><p class="sub">Cada entrada registra fonte, versão, aplicação e validade. Categoria <b>geral</b> não substitui especificação do fabricante. Valores de referência do fabricante só entram com documento de origem.</p>
    ${KB.concat(S.settings.kbUser || []).map((k) => `<div class="card" style="margin:8px 0"><div class="row" style="justify-content:space-between"><b>${esc(k.titulo)}</b><span class="pill ${k.categoria === 'norma' ? 'ok' : k.categoria === 'fabricante' ? 'acc' : 'warn'}">${esc(k.categoria)}</span></div><p>${esc(k.conteudo)}</p><div class="mut" style="font-size:12.5px">Fonte: ${esc(k.fonte)} · Versão: ${esc(k.versao)} · Aplicação: ${esc(k.aplicacao)} · Validade: ${esc(k.validade)}</div></div>`).join('')}
    <h2>Registrar documento do fabricante (obtido legalmente)</h2><div class="form">${['titulo', 'tema', 'conteudo', 'fonte', 'versao', 'aplicacao', 'validade'].map((k) => `<div class="field"><label>${k}</label><input id="kb_${k}"></div>`).join('')}</div><button class="btn" id="kbAdd" style="margin-top:8px">Adicionar</button>`;
  },

  history() {
    return `<h1>Histórico</h1><p class="sub">Sessões, reparos e resolução do caso. Compare diagnósticos antes e depois de intervenções.</p>
    <h2>Sessões deste ambiente</h2><div id="sessList" class="mut">carregando…</div>
    <div class="row" style="margin:8px 0"><button class="btn" id="cmp">Comparar selecionadas (2)</button></div><div id="cmpOut"></div>
    <h2>Reparos / intervenções</h2>
    <div class="form"><div class="field"><label>Data</label><input type="date" id="rData"></div><div class="field"><label>Intervenção</label><input id="rDesc"></div><div class="field"><label>Peças substituídas</label><input id="rPecas"></div><div class="field"><label>Resultado</label><input id="rRes"></div></div>
    <button class="btn" id="rAdd" style="margin-top:8px">Registrar reparo</button>
    <div class="tbl" style="margin-top:8px"><table><tr><th>Data</th><th>Intervenção</th><th>Peças</th><th>Resultado</th></tr>${(S.caso.reparos || []).map((r) => `<tr><td>${esc(r.data)}</td><td>${esc(r.descricao)}</td><td>${esc(r.pecas)}</td><td>${esc(r.resultado)}</td></tr>`).join('')}</table></div>
    <h2>Resolução do caso (aprendizado)</h2>${S.caso.resolucao ? `<div class="alert info">Resolvido: <b>${esc(S.caso.resolucao.causaConfirmada)}</b> — ${esc(S.caso.resolucao.comprovacao)}</div>` : `
    <p class="mut">Registre somente causas COMPROVADAS. O caso passa a ser consultado em diagnósticos futuros.</p>
    <div class="form"><div class="field"><label>Causa confirmada</label><select id="resCausa"><option value="">—</option>${S.dx.confirmadas.map((h) => `<option>${esc(h.componente)}</option>`).join('')}<option value="__outra">Outra (descrever)</option></select></div><div class="field"><label>Descrição (se outra)</label><input id="resOutra"></div><div class="field"><label>Comprovação (teste/inspeção/laudo)</label><input id="resComp"></div></div>
    <button class="btn pri" id="resolve" style="margin-top:8px">Registrar resolução</button>`}`;
  },

  reports() {
    return `<h1>Relatórios</h1><p class="sub">Identificação, scanner, protocolo, comunicação, códigos, dados disponíveis e indisponíveis, evidências, hipóteses, testes, diagnóstico confirmado, próximos passos e limitações.</p>
    ${S.env === 'demo' ? '<div class="alert warn">Relatórios deste ambiente são marcados como DEMONSTRAÇÃO.</div>' : ''}
    <div class="row"><button class="btn pri" id="rHtml">Abrir HTML (imprimir/PDF)</button><button class="btn" id="rPdf">Baixar PDF</button><button class="btn" id="rJson">Baixar JSON (inclui dados brutos)</button><button class="btn" id="rCsv">Baixar CSV</button><button class="btn" id="rShare" ${navigator.share ? '' : 'disabled'}>Compartilhar</button></div>`;
  },

  settings() {
    const feat = [['Web Serial', WebSerialTransport.available()], ['Web Bluetooth', WebBluetoothTransport.available()], ['Contexto seguro (HTTPS/localhost)', window.isSecureContext], ['Service Worker (offline)', 'serviceWorker' in navigator], ['IndexedDB', 'indexedDB' in window], ['Compartilhamento', !!navigator.share]];
    return `<h1>Configurações</h1>
    <h2>Ambiente</h2><p>Atual: <b>${S.env === 'real' ? 'REAL' : 'DEMONSTRAÇÃO'}</b>. Cada ambiente usa banco de dados separado. O simulador só existe na demonstração.</p>
    <button class="btn ${S.env === 'real' ? 'warn' : 'pri'}" id="swEnv">Alternar para ${S.env === 'real' ? 'DEMONSTRAÇÃO' : 'REAL'}</button>
    <h2>Comunicação</h2><div class="form"><div class="field"><label>Timeout padrão por comando (ms)</label><input type="number" id="setTo" value="${S.settings.timeout}"></div><div class="field"><label>Velocidade serial padrão</label><input type="number" id="setBaud" value="${S.settings.baud}"></div></div><button class="btn" id="setSave" style="margin-top:8px">Salvar</button>
    <h2>Dados</h2><div class="row"><button class="btn" id="bkExp">Exportar backup</button><label class="btn">Importar backup<input type="file" id="bkImp" accept="application/json" hidden></label><button class="btn danger" id="bkClr">Apagar dados deste ambiente</button></div>
    <h2>Recursos deste navegador</h2><div class="tbl"><table>${feat.map(([n, ok]) => `<tr><td>${n}</td><td>${ok ? '<span class="pill ok">disponível</span>' : '<span class="pill crit">indisponível</span>'}</td></tr>`).join('')}</table></div>
    <p class="mut">ORAKION AUTO DIAGNOSTIC 0.1.0 — leitura somente. Veja docs/MATRIZ-COMPATIBILIDADE.md.</p>`;
  },
};

// ------------------------------------------------------------------ eventos por tela
const BIND = {
  overview(v) {
    $('#loadCompass', v).onclick = async () => {
      if (S.caso.evidencias.length && !confirm('Criar novo caso com o relato do Jeep Compass 2019?')) return;
      await newCase({ ...COMPASS_CASE.veiculo });
      for (const [k, val] of COMPASS_CASE.relato) S.caso.evidencias.push(makeEvidence({ tipo: FACT_INDEX[k].tipo, chave: k, valor: val, unidade: FACT_INDEX[k].unidade || '', fonte: 'Relato inicial do proprietário' }));
      S.caso.observacoes = COMPASS_CASE.observacoes;
      await saveCase(); recompute(); toast('Caso Compass carregado (relato). Próximo passo: sessão KOEO.'); route();
    };
    $('#newCase', v).onclick = async () => { if (confirm('Iniciar novo caso? O atual permanece no histórico.')) { await newCase(); recompute(); route(); } };
  },
  connect(v) {
    fillLog();
    const go = async (fn) => { try { if (S.transport) await disconnect(); setConn('busy', 'Conectando…'); const t = await fn(); attachTransport(t); toast('Conectado: ' + (t.label || t.kind)); route(); } catch (e) { setConn('off', 'Desconectado'); toast('Falha: ' + e.message); pushLog({ dir: 'sys', text: 'Falha de conexão: ' + e.message }); } };
    $('#cSerial', v)?.addEventListener('click', () => go(async () => { const b = +$('#baud', v).value; S.settings.baud = b; const t = new WebSerialTransport({ baudRate: b }); await t.open(); return t; }));
    $('#cBle', v)?.addEventListener('click', () => go(async () => { const t = new WebBluetoothTransport(); await t.open(); return t; }));
    $('#cBridge', v)?.addEventListener('click', () => go(async () => {
      const url = $('#bUrl', v).value.trim(); localStorage.setItem('orakion.bridge', url);
      const info = await (await fetch(new URL('/api/info', url))).json();
      if (S.env === 'real' && info.demo) throw new Error('A ponte está em modo SIMULADOR; não é permitida no ambiente real.');
      if (S.env === 'demo' && !info.demo) throw new Error('A ponte está ligada a hardware real; use o ambiente real.');
      const token = await pairWithBridge(url, $('#bCode', v).value);
      const t = new WebSocketBridgeTransport({ url, token }); await t.open(); return t;
    }));
    if ($('#simSc', v)) {
      import('../core/sim/scenarios.js').then(({ FAULTS, VARIANT_LIST, COMM_SCENARIOS }) => {
        const opts = [['compass_koeo', 'Perfil semelhante ao caso Compass (P0524, fictício)']];
        for (const [f, d] of Object.entries(FAULTS)) for (const [vv, vd] of Object.entries(VARIANT_LIST)) opts.push([`${f}__${vv}`, `${d.nome} — ${vd.nome}`]);
        for (const [c, d] of Object.entries(COMM_SCENARIOS)) opts.push([`comm__${c}`, `Comunicação: ${d.nome}`]);
        $('#simSc', v).innerHTML = opts.map(([id, n]) => `<option value="${id}">${esc(n)}</option>`).join('');
      });
      $('#cSim', v).addEventListener('click', () => go(async () => {
        const [{ SimTransport }, { getScenario }] = await Promise.all([import('../core/sim/elm327-sim.js'), import('../core/sim/scenarios.js')]);
        const sc = getScenario($('#simSc', v).value);
        const t = new SimTransport({ ...sc, adapter: { ...sc.adapter, latencyMs: 25 } }); t.kind = 'sim'; t.label = 'SIMULADOR — ' + sc.nome; return t;
      }));
    }
    $('#disc', v)?.addEventListener('click', async () => { await disconnect(); route(); });
    $('#probe', v)?.addEventListener('click', async () => {
      S.elm?.detach(); const elm = new ELM327(S.transport, { timeout: S.settings.timeout }); elm.on('log', pushLog);
      $('#probeOut', v).innerHTML = '<p class="mut">Avaliando…</p>';
      const r = await elm.initialize(); elm.detach();
      $('#probeOut', v).innerHTML = `<h2>Avaliação do adaptador</h2>${r.assessment.findings.map((f) => `<div class="alert ${f.nivel === 'critico' ? 'crit' : f.nivel === 'atencao' ? 'warn' : 'info'}">${esc(f.texto)}</div>`).join('')}<div class="tbl"><table><tr><th>Comando</th><th>Finalidade</th><th>Status</th><th>Resposta</th></tr>${r.steps.map((s) => `<tr><td class="mono">${esc(s.cmd)}</td><td>${esc(s.purpose)}</td><td>${esc(s.status)}</td><td class="mono">${esc(s.response)}</td></tr>`).join('')}</table></div>`;
    });
  },
  vehicle(v) { $$('[data-veh]', v).forEach((el) => el.addEventListener('change', async () => { S.caso.veiculo[el.dataset.veh] = el.value.trim(); await saveCase(); toast('Veículo atualizado'); })); },
  full(v) { fillLog(); $('#run', v)?.addEventListener('click', runSession); },
  telemetry(v) {
    if (!$('#tStart', v)) return;
    const cards = $('#tCards', v);
    const draw = () => {
      cards.innerHTML = S.tele.pids.map((p) => { const k = pidHex(p); const ser = S.tele.series[k] || []; const last = ser.at(-1); return `<div class="card"><div class="lbl">${esc(PIDS[p].name)}</div><div class="kpi">${last?.v != null ? +last.v.toFixed(2) : '—'}<small>${esc(PIDS[p].unit)}</small></div><canvas class="chart" data-k="${k}"></canvas></div>`; }).join('');
      $$('canvas', cards).forEach((c) => drawSeries(c, S.tele.series[c.dataset.k] || [], { unit: PIDS[parseInt(c.dataset.k, 16)].unit }));
    };
    let raf = 0;
    $('#tStart', v).onclick = () => {
      stopTele(); S.tele.pids = $$('[data-pid]:checked', v).map((c) => +c.dataset.pid); S.tele.series = {};
      draw();
      S.tele.stop = startTelemetry(S.obd, S.tele.pids, (smp) => { (S.tele.series[smp.pid] ||= []).push({ t: smp.t, v: smp.value }); if (S.tele.series[smp.pid].length > 300) S.tele.series[smp.pid].shift(); if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (current() === 'telemetry') draw(); }); });
    };
    $('#tStop', v).onclick = stopTele;
    $('#tSave', v).onclick = async () => { if (!S.session) return; S.session.telemetria = { t: nowIso(), series: S.tele.series }; await S.store.put('sessions', serializableSession(S.session)); toast('Amostras gravadas na sessão'); };
    if (S.tele.pids.length) draw();
  },
  elec(v) { $('#readV', v)?.addEventListener('click', async () => { const elm = S.elm || new ELM327(S.transport); const r = await elm.readVoltage(); if (!S.elm) elm.detach(); $('#vNow', v).textContent = r.volts != null ? `${r.volts} V` : r.error || '—'; }); },
  evidence(v) { $$('[data-del]', v).forEach((b) => b.addEventListener('click', async () => { S.caso.evidencias = S.caso.evidencias.filter((e) => e.id !== b.dataset.del); await saveCase(); recompute(); route(); })); },
  inspect(v) {
    $('#fotoIn', v).addEventListener('change', async (ev) => {
      for (const file of ev.target.files) {
        const url = await resizeImage(file, 1280);
        S.caso.evidencias.push(makeEvidence({ tipo: 'inspecao', chave: 'inspecao.foto', valor: $('#fotoDesc', v).value || file.name, fonte: 'Fotografia do operador', anexos: [url] }));
      }
      await saveCase(); toast('Fotografia(s) anexada(s)'); route();
    });
  },
  kb(v) {
    $('#kbAdd', v).onclick = async () => {
      const e = { id: uid('kbu'), categoria: 'fabricante' }; for (const k of ['titulo', 'tema', 'conteudo', 'fonte', 'versao', 'aplicacao', 'validade']) e[k] = $('#kb_' + k, v).value.trim();
      const chk = validateKbEntry(e); if (!chk.ok) return toast('Campos obrigatórios: ' + chk.missing.join(', '));
      S.settings.kbUser = [...(S.settings.kbUser || []), e]; await S.store.put('settings', { id: 'app', valor: S.settings }); route();
    };
  },
  async history(v) {
    const ss = (await S.store.all('sessions')).sort((a, b) => b.inicio.localeCompare(a.inicio));
    $('#sessList', v).innerHTML = ss.length ? `<div class="tbl"><table><tr><th></th><th>Início</th><th>Estado</th><th>VIN</th><th>DTCs</th><th></th></tr>${ss.map((s) => `<tr><td><input type="checkbox" data-sid="${s.id}"></td><td>${esc(s.inicio.slice(0, 19).replace('T', ' '))}</td><td>${esc(s.comunicacao.estado)}</td><td class="mono">${esc(s.inventario?.vin || '—')}</td><td class="mono">${esc(s.dtcs.lista.map((d) => d.code).join(' ') || '—')}</td><td><button class="btn" data-open="${s.id}">abrir</button></td></tr>`).join('')}</table></div>` : 'Nenhuma sessão.';
    $$('[data-open]', v).forEach((b) => b.onclick = async () => { S.session = await S.store.get('sessions', b.dataset.open); toast('Sessão carregada para visualização'); location.hash = '#full'; });
    $('#cmp', v).onclick = () => {
      const sel = $$('[data-sid]:checked', v).map((c) => ss.find((s) => s.id === c.dataset.sid)).sort((a, b) => a.inicio.localeCompare(b.inicio));
      if (sel.length !== 2) return toast('Selecione exatamente duas sessões');
      const [a, b] = sel; const da = new Set(a.dtcs.lista.map((d) => `${d.code} (${d.tipo})`)), db = new Set(b.dtcs.lista.map((d) => `${d.code} (${d.tipo})`));
      const pa = Object.fromEntries(a.disponibilidade.filter((x) => x.status === 'ok').map((x) => [x.nome, x])), pb = Object.fromEntries(b.disponibilidade.filter((x) => x.status === 'ok').map((x) => [x.nome, x]));
      $('#cmpOut', v).innerHTML = `<div class="cols"><div class="card"><b>DTCs que surgiram</b><p class="mono">${esc([...db].filter((x) => !da.has(x)).join(', ') || '—')}</p></div><div class="card"><b>DTCs que desapareceram</b><p class="mono">${esc([...da].filter((x) => !db.has(x)).join(', ') || '—')}</p></div></div>
      <div class="tbl"><table><tr><th>Parâmetro</th><th>${esc(a.inicio.slice(0, 16))}</th><th>${esc(b.inicio.slice(0, 16))}</th></tr>${[...new Set([...Object.keys(pa), ...Object.keys(pb)])].map((k) => `<tr><td>${esc(k)}</td><td class="mono">${pa[k] ? fmt(pa[k].valor, pa[k].unidade) : '—'}</td><td class="mono">${pb[k] ? fmt(pb[k].valor, pb[k].unidade) : '—'}</td></tr>`).join('')}</table></div>`;
    };
    $('#rAdd', v).onclick = async () => { S.caso.reparos = [...(S.caso.reparos || []), { id: uid('rep'), data: $('#rData', v).value, descricao: $('#rDesc', v).value, pecas: $('#rPecas', v).value, resultado: $('#rRes', v).value }]; await saveCase(); route(); };
    $('#resolve', v)?.addEventListener('click', async () => {
      let causa = $('#resCausa', v).value; if (causa === '__outra') causa = $('#resOutra', v).value.trim();
      const comp = $('#resComp', v).value.trim();
      if (!causa || !comp) return toast('Informe causa e comprovação');
      S.caso.resolucao = { causaConfirmada: causa, comprovacao: comp, t: nowIso() }; S.caso.caracteristicas = caseFeatures(S.caso.evidencias);
      await saveCase(); toast('Caso resolvido registrado na memória'); route();
    });
  },
  reports(v) {
    const model = () => buildReportModel({ session: S.session, evidences: S.caso.evidencias.map(({ anexos, ...e }) => ({ ...e, anexos: anexos?.length ? [`${anexos.length} imagem(ns)`] : [] })), diagnosis: S.dx, vehicle: S.caso.veiculo, ambiente: S.env });
    const stamp = () => new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
    $('#rHtml', v).onclick = () => { const w = window.open(URL.createObjectURL(new Blob([toHTML(model())], { type: 'text/html' }))); if (!w) download(`orakion-${stamp()}.html`, toHTML(model()), 'text/html'); };
    $('#rPdf', v).onclick = () => download(`orakion-${stamp()}.pdf`, new Blob([toPDF(model())], { type: 'application/pdf' }));
    $('#rJson', v).onclick = () => download(`orakion-${stamp()}.json`, toJSON(model(), S.session), 'application/json');
    $('#rCsv', v).onclick = () => download(`orakion-${stamp()}.csv`, '﻿' + toCSV(model()), 'text/csv');
    $('#rShare', v).onclick = async () => { const f = new File([toPDF(model())], `orakion-${stamp()}.pdf`, { type: 'application/pdf' }); try { if (navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f], title: 'Relatório ORAKION' }); else await navigator.share({ title: 'Relatório ORAKION', text: 'Relatório de diagnóstico ORAKION' }); } catch {} };
  },
  settings(v) {
    $('#swEnv', v).onclick = async () => { if (!confirm('Alternar ambiente? A conexão atual será encerrada.')) return; await disconnect(); localStorage.setItem('orakion.env', S.env === 'real' ? 'demo' : 'real'); location.hash = '#overview'; location.reload(); };
    $('#setSave', v).onclick = async () => { S.settings.timeout = +$('#setTo', v).value || 3000; S.settings.baud = +$('#setBaud', v).value || 38400; await S.store.put('settings', { id: 'app', valor: S.settings }); toast('Salvo'); };
    $('#bkExp', v).onclick = async () => download(`orakion-backup-${S.env}.json`, JSON.stringify(await S.store.exportAll()), 'application/json');
    $('#bkImp', v).onchange = async (e) => { try { await S.store.importAll(JSON.parse(await e.target.files[0].text())); toast('Backup importado'); location.reload(); } catch (err) { toast('Falha: ' + err.message); } };
    $('#bkClr', v).onclick = async () => { if (confirm(`Apagar TODOS os dados do ambiente ${S.env}?`)) { await S.store.clear(); location.reload(); } };
  },
};

function resizeImage(file, max) {
  return new Promise((resolve, reject) => {
    const img = new Image(); img.onload = () => { const k = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = img.width * k; c.height = img.height * k; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(img.src); resolve(c.toDataURL('image/jpeg', 0.82)); };
    img.onerror = reject; img.src = URL.createObjectURL(file);
  });
}

if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
boot().catch((e) => { $('#view').innerHTML = `<div class="alert crit">Falha ao iniciar: ${esc(e.message)}</div>`; console.error(e); });
window.__orakion = S; // diagnóstico/testes E2E
