import { SimTransport } from '../app/core/sim/elm327-sim.js';
import { runKoeoSession } from '../app/core/session.js';
import { evidenceFromSession, makeEvidence } from '../app/core/diagnosis/evidence.js';
import { FACT_INDEX, COMPASS_CASE } from '../app/core/diagnosis/facts.js';
import { diagnose } from '../app/core/diagnosis/engine.js';

export function factsToEvidence(facts) {
  return facts.map(([chave, valor]) => {
    const f = FACT_INDEX[chave];
    if (!f) throw new Error('Fato desconhecido: ' + chave);
    return makeEvidence({ tipo: f.tipo, chave, valor, unidade: f.unidade || '', fonte: 'cenário de laboratório' });
  });
}

export async function runScenario(sc, { timeoutScale = 0.05 } = {}) {
  const sim = new SimTransport(sc);
  const session = await runKoeoSession(sim, { mode: 'demo', elmOptions: { timeoutScale } });
  const elec = evidenceFromSession(session);
  const manualFacts = sc.compass ? COMPASS_CASE.relato : sc.facts || [];
  const manual = factsToEvidence(manualFacts);
  const dxElectronicOnly = diagnose(elec);
  const dx = diagnose([...elec, ...manual]);
  return { sim, session, elec, manual, dx, dxElectronicOnly };
}
