// Modelo de evidências. Separa rigorosamente a natureza de cada evidência.
import { uid, nowIso } from '../util.js';
import { ST } from '../obd/services.js';

export const EVIDENCE_TYPES = {
  eletronica: 'Evidência eletrônica (lida da ECU/adaptador)',
  mecanica: 'Evidência mecânica (medição física / teste)',
  inspecao: 'Inspeção visual/sensorial',
  laboratorial: 'Resultado laboratorial',
  relato: 'Relato do proprietário/operador',
  manutencao: 'Registro de manutenção',
};

export function makeEvidence({ tipo, chave, valor, unidade = '', fonte = '', observacao = '', t = nowIso(), anexos = [] }) {
  if (!EVIDENCE_TYPES[tipo]) throw new Error('Tipo de evidência inválido: ' + tipo);
  return { id: uid('ev'), tipo, chave, valor, unidade, fonte, observacao, t, anexos };
}

/** Converte uma sessão OBD em evidências eletrônicas. */
export function evidenceFromSession(s) {
  const ev = [];
  const add = (chave, valor, extra = {}) => ev.push(makeEvidence({ tipo: 'eletronica', chave, valor, fonte: `Sessão ${s.id} (${s.ambiente})`, ...extra }));
  add('comunicacao.estado', s.comunicacao?.estado);
  if (s.comunicacao?.estado === 'sem_resposta_do_veiculo' || s.comunicacao?.estado === 'desconectado') return ev;
  if (s.comunicacao?.estado === 'interrompida') add('comunicacao.interrompida', true);
  for (const d of s.dtcs?.lista || []) add(`dtc.${d.tipo}`, d.code, { observacao: d.desc || 'Código sem descrição na base (específico do fabricante ou não catalogado)', unidade: '', fonte: `ECU ${d.ecu}` });
  const leu = (r) => r && r.status === ST.OK;
  if (leu(s.dtcs?.armazenados)) add('dtc.leitura_armazenados_ok', true);
  if (leu(s.dtcs?.pendentes)) add('dtc.leitura_pendentes_ok', true);
  for (const [ecu, m] of Object.entries(s.monitores || {})) if (m && typeof m === 'object' && 'mil' in m) add('mil', m.mil, { fonte: `ECU ${ecu} — PID 01` });
  for (const a of s.disponibilidade || []) if (a.status === 'ok') add(`param.${a.id}`, a.valor, { unidade: a.unidade, fonte: a.fonte });
  if (s.freezeFrame?.status === ST.OK) add('freeze.dtc', s.freezeFrame.dtc.code, { fonte: `ECU ${s.freezeFrame.dtc.ecu} — Modo 02` });
  for (const v of s.freezeFrame?.values || []) {
    const ok = Object.values(v.byEcu || {}).find((x) => x.status === ST.OK);
    if (ok && typeof ok.value === 'number') add(`freeze.${v.pid.toString(16).toUpperCase().padStart(2, '0')}`, ok.value, { unidade: v.unit, observacao: v.name });
  }
  for (const r of s.modo06?.results || []) {
    if (r.mid >= 0xa2 && r.mid <= 0xad) add(`modo06.misfire.cil${r.mid - 0xa1}.tid${r.tid.toString(16)}`, r.valor, { unidade: r.unidade, observacao: `${r.monitor} — ${r.teste} (limite ${r.min}–${r.max})` });
    if (r.resultado === 'FORA DOS LIMITES') add('modo06.fora_limite', `${r.monitor} / ${r.teste}`, { observacao: `valor ${r.valor} fora de ${r.min}–${r.max} ${r.unidade}` });
  }
  if (s.adaptador?.avaliacao) add('adaptador.utilizavel', s.adaptador.avaliacao.usable);
  return ev;
}

/** Contexto de consulta para as regras das hipóteses. */
export class EvidenceContext {
  constructor(evidences = []) { this.ev = evidences; }
  all(chave) { return this.ev.filter((e) => e.chave === chave); }
  last(chave) { const a = this.all(chave); return a.length ? a[a.length - 1] : null; }
  val(chave) { return this.last(chave)?.valor; }
  has(chave) { return this.all(chave).length > 0; }
  is(chave, v) { return this.val(chave) === v; }
  dtcs(tipo = null) { return this.ev.filter((e) => e.chave.startsWith('dtc.') && typeof e.valor === 'string' && /^[PCBU][0-9A-F]{4}$/.test(e.valor) && (!tipo || e.chave === `dtc.${tipo}`)).map((e) => e.valor); }
  anyDtc(codes) { const s = new Set(this.dtcs()); return codes.filter((c) => s.has(c)); }
  dtcRead() { return this.is('dtc.leitura_armazenados_ok', true); }
  ref(e) { return e ? `[${e.tipo}] ${e.chave} = ${e.valor}${e.unidade ? ' ' + e.unidade : ''}${e.fonte ? ' — ' + e.fonte : ''}` : ''; }
  misfireTotal() {
    const e = this.ev.filter((x) => x.chave.startsWith('modo06.misfire.') && x.chave.endsWith('tidb'));
    return e.length ? { total: e.reduce((a, b) => a + (Number(b.valor) || 0), 0), porCilindro: e.map((x) => `${x.chave.split('.')[2]}: ${x.valor}`) } : null;
  }
}
