# Homologação

## Critérios e situação atual

| Critério | Verificação em laboratório | Homologação física |
|---|---|---|
| Comunicação efetiva com adaptador físico | Transportes TCP, serial (pty) e WebSocket testados com tráfego real contra o simulador | **PENDENTE** |
| Identificação real do protocolo | `ATSP0`/`ATDPN` em CAN 11, CAN 29, ISO 9141-2 (simulador) | **PENDENTE** |
| Leitura real de códigos OBD-II | Modos 03/07/0A decodificados em 200 cenários | **PENDENTE** |
| Decodificação validada | Testes unitários com exemplos do datasheet e fórmulas SAE J1979 | **PENDENTE** (comparar com segunda ferramenta) |
| Preservação dos dados originais | `rawLog` integral; modo 04 bloqueado e verificado em todos os cenários | **PENDENTE** |
| Funcionamento com motor desligado e ignição ligada | Sessão KOEO; `estadoMotor` verificado | **PENDENTE** |
| Reconexão estável | Ressincronização após timeout; desconexão no meio detectada e declarada | **PENDENTE** |
| Funcionamento local sem internet | PWA recarregada offline com a ponte desligada (E2E) | **PENDENTE** em dispositivos reais |
| Compatibilidade comprovada por plataforma | Ver matriz (somente Linux/Chromium verificado) | **PENDENTE** |
| Exportação correta dos relatórios | HTML/JSON/CSV/PDF gerados e validados (PDF lido por `pdftotext`) | — |
| Distinção hipótese × diagnóstico confirmado | Invariante: evidência só eletrônica nunca confirma (212 cenários) | — |
| Identificação explícita de dados indisponíveis | Matriz de disponibilidade; pressão de óleo sempre "Não Acessível" | — |
| Ausência de informações fictícias no modo real | Simulador inacessível no ambiente real; ponte simulada recusada; bancos separados (E2E) | — |

**Nenhuma homologação física é declarada nesta entrega.**

## Roteiro de teste físico (Compass 2019 + ELM327 V1.5 Bluetooth)

Executar com a CLI (gera evidência bruta auditável) e repetir pela interface.

1. Registrar: data, local, tensão da bateria por multímetro, identificação do adaptador (etiqueta, nome Bluetooth).
2. `node tools/orakion-cli.mjs --serial <porta> --probe --verbose` → guardar a saída. Critério: ATZ/ATI respondem; ATH1 suportado; lista de comandos não suportados registrada.
3. Ignição ligada, motor desligado: `node tools/orakion-cli.mjs --serial <porta> --caso compass --verbose --out homologacao/`.
   - Critério: `comunicacao.estado = estabelecida`; protocolo identificado; VIN lido e conferido com o documento do veículo; lista de ECUs que responderam.
4. Conferência cruzada: ler os DTCs com uma segunda ferramenta (outro aplicativo/scanner) e comparar código a código.
5. Desconectar o adaptador durante uma sessão: critério = estado `interrompida`, aviso de dados ausentes, nenhuma conclusão indevida.
6. Repetir a sessão 3 vezes: critério = mesmos DTCs e mesmo VIN; anotar timeouts.
7. Repetir pela PWA: Windows (Web Serial), Linux (ponte), iPhone (ponte) — registrar capturas.
8. Anexar ao registro: `*.rawlog.txt`, `*.json`, `*.pdf`, capturas e anotações.
9. Atualizar a matriz de compatibilidade apenas com o que foi efetivamente observado.

## Riscos conhecidos para o teste físico

- Clones V1.5 com firmware defeituoso podem não suportar `ATH1` ou responder fora do padrão: o relatório de avaliação do adaptador mostrará isso.
- Comunicação Bluetooth pode exigir aumento de timeout (`--timeout 5000`).
- Com ignição ligada por muito tempo a bateria descarrega; manter a sessão curta.
