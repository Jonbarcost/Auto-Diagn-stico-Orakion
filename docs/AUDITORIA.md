# Relatório de auditoria técnica — versão 0.1.0

**Natureza:** nesta sessão, o Claude atuou como **implementador e auditor ao mesmo tempo**: não houve uma etapa separada do Codex. Este documento é, portanto, uma **autoauditoria** e não substitui a revisão independente prevista na missão. Recomenda-se submeter o código a um segundo revisor (Codex ou humano) usando a lista de verificação abaixo.

Data: 2026-11-27. Ambiente: Linux x86-64, Node 22, Chromium (Playwright). Sem hardware OBD.

## 1. Resultado dos testes executados

| Suíte | Conteúdo | Resultado |
|---|---|---|
| `test/protocol.test.mjs` | DTC, quadros CAN/legado, ISO-TP, ATH0, NRC, fórmulas, Modo 06, classificação de respostas, somente-leitura, avaliação de clone, VIN, PDF, filtro da ponte | 15/15 |
| `test/integration.test.mjs` | Ponte HTTP/WebSocket, pareamento, token inválido, exclusividade, bloqueio de escrita na ponte, sessão KOEO via WebSocket, transporte TCP, bloqueio no TCP bruto, transporte serial em pseudo-terminal real | 11/11 (2 testes com subtestes) |
| `test/lab.test.mjs` | 212 cenários (25 perfis × 8 variantes + 12 de comunicação) | 213/213 |
| `test/e2e.test.mjs` | Chromium: ambiente real sem simulador, recusa de ponte simulada, caso Compass, sessão pelo simulador e pela ponte, DTC/lubrificação/hipóteses/módulos, PDF e JSON baixados, telemetria, layout móvel, separação de bancos, **offline** | 8/8, sem erros de console |

## 2. Falhas encontradas durante a auditoria e corrigidas

| # | Achado | Gravidade | Correção |
|---|---|---|---|
| A1 | A ponte repassava qualquer comando ao adaptador; o bloqueio somente-leitura existia só no cliente. Um cliente modificado ou o socket TCP bruto poderia enviar `04` (apagar DTCs). | Alta | `filterOutgoing()` aplica `checkReadOnly` na ponte (WebSocket e TCP bruto); testes adicionados. |
| A2 | P0524/P0521 não alimentavam nenhuma hipótese de pressão baixa (código marcado como "coberto", mas sem regra), deixando a tela de hipóteses só com itens enfraquecidos. | Média | `lowPressureDtc()` adiciona o indício às hipóteses de filtro, óleo, diluição, pescador, bomba e bronzinas, sem confirmar nenhuma delas. |
| A3 | No simulador, `silentAfter: 0` era tratado como falso (o cenário "adaptador mudo" não testava nada). | Baixa (teste) | Comparação com `!= null`. |
| A4 | O conteúdo transbordava horizontalmente em telas largas (item flex sem `min-width:0`). | Baixa | CSS corrigido; conferido por captura de tela. |
| A5 | A ordem do plano de testes não priorizava perguntas de custo zero (identificar o alerta, caracterizar a partida). | Baixa | Ordenação: sem partida → não invasivo → custo → abrangência. |

## 3. Verificação por item da missão

| Item | Situação | Observação |
|---|---|---|
| Comunicação real ELM327 | Implementada | Verificada só contra simulador e transportes reais de SO; **sem adaptador físico** |
| Verificação individual de comandos AT | Implementada | ATZ, ATE0, ATL0, ATS0, ATH1, ATAT1, ATSP0, ATI, AT@1, ATRV, ATIGN, ATPPS, ATCS, ATDP, ATDPN |
| Detecção de clone | Implementada | Regra "v1.5 não existe no histórico da Elm Electronics" + inconsistência versão × comandos |
| Multi-ECU / ISO-TP | Implementado | Quadros fora de ordem/incompletos são descartados e registrados como anomalia; VIN incompleto não é exibido |
| Protocolos legados | Parcial | ISO 9141-2 testado; KWP/J1850 usam o mesmo caminho, mas sem cenário dedicado |
| Modo 05 legado | **Não implementado** | Declarado no relatório |
| Modo 06 | Parcial | Tabela de unidades (UAS) incompleta; IDs sem mapeamento aparecem como valor bruto, sem conversão inventada |
| UDS / dados do fabricante | Não incluído por decisão | Nenhum DID/PID proprietário foi inventado; a infraestrutura somente-leitura (19/22/3E) existe e está desativada |
| Pressão de óleo | Correto | Sempre "Não Acessível" pelo OBD; exige manômetro e especificação com fonte |
| Hipóteses (10 campos) | Implementado | Verificado em todos os cenários |
| Sem percentuais | Implementado | Verificado por expressão regular em todos os cenários |
| Demo × real | Implementado | Bancos separados, simulador bloqueado no real, ponte simulada recusada (E2E) |
| Relatórios HTML/PDF/JSON/CSV | Implementado | PDF próprio (Helvetica/WinAnsi); caracteres fora do Latin-1 (λ, →, ≥) são transliterados |
| Conector Windows | Implementado como ponte Node + lançador `.cmd` | Não executado em Windows |
| Conector Linux | Implementado (ponte + script `rfcomm`) | Serial verificado com pseudo-terminal, não com Bluetooth real |
| Conector Android | **Não entregue** | BLE e Wi-Fi atendidos; Bluetooth Classic no Android exige app nativo (RFCOMM → WebSocket) ainda não escrito/compilado |
| Suporte iOS | Via ponte | Sem HTTPS confiável não há service worker no iOS |
| Comunicação protegida | Parcial | Autenticação por pareamento + token; cifra apenas com `--tls-*` (certificado autoassinado a ser confiado manualmente) |

## 4. Riscos técnicos para o teste físico

1. **Formato com `ATH1` + `CAF1`:** o parser espera o byte PCI visível (como nos exemplos do datasheet). Se um clone omitir o PCI, os quadros serão rejeitados como "tamanho inconsistente" — falha visível, não silenciosa. Verificar no `rawlog`.
2. **Temporização Bluetooth:** o timeout padrão é 3 s (15 s na busca de protocolo). Clones lentos podem exigir `--timeout 5000`.
3. **Web Serial com Bluetooth RFCOMM** depende da versão do Chrome e do SO; não verificado.
4. **UUIDs BLE conhecidos** vêm de adaptadores comuns e não são exaustivos; existe descoberta genérica (escrita + notificação) como contingência.
5. **Regras de hipótese** são conhecimento técnico codificado, ainda não validadas em casos reais; limiares genéricos (LTFT ±10%, tensão 12,0/12,4 V) estão rotulados como "orientação geral".
6. **Comparação DTC a DTC com uma segunda ferramenta** é indispensável antes de declarar a decodificação validada.

## 5. Lista de verificação para revisão independente

- [ ] Rodar `npm run test:all` e conferir 100% de aprovação.
- [ ] Revisar `app/core/elm327.js` (`_exec`, `_resync`, `checkReadOnly`) e `bridge/orakion-bridge.mjs` (`filterOutgoing`, pareamento).
- [ ] Conferir as fórmulas de `app/core/obd/pids.js` contra a SAE J1979 vigente.
- [ ] Conferir as descrições de `app/core/knowledge/dtc-generic.js` contra a SAE J2012.
- [ ] Executar o roteiro de `docs/HOMOLOGACAO.md` com o hardware.
- [ ] Revisar cada regra de `app/core/diagnosis/hypotheses.js` com um mecânico.
