# ORAKION AUTO DIAGNOSTIC — ORAKION COMMAND

Plataforma de diagnóstico automotivo OBD-II fundamentada em evidências, com comunicação real com adaptadores ELM327 (inclusive clones "V1.5"), interface PWA responsiva e offline, Ponte Universal para iPhone/iPad e redes locais, motor de hipóteses concorrentes e laboratório de simulação com 212 cenários.

> **Estado de homologação física: NÃO HOMOLOGADO.** Todo o software foi executado e testado contra o simulador e contra transportes reais (TCP, pseudo-terminal serial, WebSocket, Chromium). Nenhum teste foi feito ainda com o ELM327 físico nem com o Jeep Compass. Veja [docs/HOMOLOGACAO.md](docs/HOMOLOGACAO.md).

## Início rápido

Requisitos: Node.js ≥ 20 (sem dependências npm). Navegador Chrome/Edge para Web Serial/Bluetooth.

```bash
# 1) Interface + ponte com o scanner real (Linux, ELM327 Bluetooth associado a /dev/rfcomm0)
sudo tools/linux/elm327-bluetooth.sh AA:BB:CC:DD:EE:FF 0
node bridge/orakion-bridge.mjs --serial /dev/rfcomm0
#    → abra http://localhost:8327 no computador ou http://<IP>:8327 no iPhone e informe o código exibido

# 2) Sessão KOEO direto no terminal (gera HTML/PDF/JSON/CSV + log bruto)
node tools/orakion-cli.mjs --serial /dev/rfcomm0 --caso compass        # Linux/macOS
node tools/orakion-cli.mjs --serial COM5 --caso compass                # Windows
node tools/orakion-cli.mjs --tcp 192.168.0.10:35000                    # ELM327 Wi-Fi

# 3) Demonstração (simulador, dados fictícios, banco separado)
npm run bridge:demo          # código 123456
node tools/orakion-cli.mjs --sim compass_koeo --caso compass

# Testes
npm test                     # protocolo + integração (TCP, serial pty, WebSocket) + 212 cenários
npm run test:e2e             # navegador real (Playwright/Chromium)
npm run package              # dist/orakion-auto-diagnostic-0.1.0.zip
```

## O que está implementado (por fase)

| Fase | Conteúdo | Estado |
|---|---|---|
| P0 | Driver ELM327 (fila, timeout, ressincronização, eco, erros, multi-ECU, ISO-TP, CAN 11/29, J1850/ISO 9141/KWP), verificação individual de comandos, detecção de clone, leitura de DTCs (03/07/0A), bloqueio de escrita | Implementado e testado em simulação; **sem teste físico** |
| P1 | PWA responsiva (17 telas + Base de Conhecimento), diagnóstico KOEO, offline | Implementado; E2E no Chromium |
| P2 | Web Serial (USB e Bluetooth SPP), Web Bluetooth (BLE), Ponte Universal (HTTP/WebSocket, pareamento, sessão exclusiva, TLS opcional), TCP, serial Node | Implementado; conector **Android nativo não entregue** |
| P3 | Telemetria, Freeze Frame, Modo 06, histórico com comparação | Implementado |
| P4 | Motor de hipóteses (16 hipóteses + genéricas por DTC), contradições, causa × consequência, segurança, plano de testes, memória de casos | Implementado |
| P5 | Base de conhecimento com fonte/versão/aplicação/validade; DTCs genéricos SAE | Inicial |
| P6 | Laboratório de 212 cenários + auditoria | Implementado (autoauditoria — ver docs/AUDITORIA.md) |
| P7 | Pacote ZIP, lançadores; homologação física | Pacote pronto; **homologação física pendente** |

## Documentação

- [Arquitetura](docs/ARQUITETURA.md)
- [Instalação por plataforma](docs/INSTALACAO.md)
- [Manual de operação (inclui o procedimento KOEO do Compass)](docs/OPERACAO.md)
- [Matriz de compatibilidade](docs/MATRIZ-COMPATIBILIDADE.md)
- [Homologação — critérios e roteiro de teste físico](docs/HOMOLOGACAO.md)
- [Laboratório — 212 cenários](docs/LABORATORIO.md)
- [Relatório de auditoria](docs/AUDITORIA.md)

## Princípios invioláveis

1. **Somente leitura.** O driver bloqueia o modo 04 (apagar DTCs) e todos os serviços de escrita, controle, reset e segurança. Testado em todos os 212 cenários.
2. **Pressão de óleo nunca é inventada.** Não há PID OBD-II padronizado; o sistema informa "Não Acessível" e exige manômetro.
3. **DTC isolado nunca confirma diagnóstico.** Confirmação apenas por evidência mecânica, de inspeção ou laboratorial. Sem percentuais de confiança.
4. **Demonstração separada do real.** Bancos IndexedDB distintos; simulador indisponível no ambiente real; ponte simulada recusada no ambiente real.
5. **Dados indisponíveis são declarados** ("Não Suportado" / "Não Acessível" com motivo).
