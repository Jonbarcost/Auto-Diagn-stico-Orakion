# Matriz de compatibilidade

Legenda: **V** = verificado nesta entrega por teste automatizado · **I** = implementado, não verificado em plataforma/hardware real · **N** = não suportado pela plataforma · **P** = pendente (não entregue).

Ambiente de verificação desta entrega: Linux x86-64, Node 22, Chromium (Playwright). Nenhum ELM327 físico.

## Interface (PWA)

| Plataforma | Navegador | Interface | Offline (SW) | Instalação PWA |
|---|---|---|---|---|
| Linux | Chromium/Chrome | V | V | I |
| Windows 10/11 | Chrome/Edge | I | I | I |
| macOS | Chrome/Edge | I | I | I |
| macOS | Safari | I | I | I |
| Android | Chrome | I (layout móvel V em 390 px) | I | I |
| iOS/iPadOS | Safari | I | requer HTTPS confiável | I |

## Comunicação com o scanner (compatibilidade **física**, distinta da interface)

| Caminho | Windows | Linux | macOS | Android | iOS |
|---|---|---|---|---|---|
| Web Serial — USB | I | I | I | depende do navegador | N |
| Web Serial — Bluetooth SPP (ELM327 V1.5) | I | I | I | depende do navegador | N |
| Web Bluetooth — BLE | I | I | I | I | N (Safari) |
| Ponte Node — serial (`COMx`, `/dev/rfcomm*`, `/dev/cu.*`) | I | **V** (pseudo-terminal) | I | P (sem acesso BT no Termux) | — |
| Ponte Node — TCP (ELM327 Wi-Fi) | I | **V** (socket local) | I | I (Termux) | — |
| Acesso via Ponte (WebSocket) | I | **V** (Chromium) | I | I | I |
| Conector Android nativo (RFCOMM → WebSocket) | — | — | — | **P** | — |

## Protocolos (driver + parser)

| Protocolo | Estado |
|---|---|
| ISO 15765-4 CAN 11 bits 500/250 k | V (simulador; 25 perfis × 6 variantes) |
| ISO 15765-4 CAN 29 bits | V (simulador) |
| ISO 9141-2 | V (simulador, cabeçalho 3 bytes + checksum) |
| ISO 14230-4 KWP | I (mesmo caminho do ISO 9141-2) |
| SAE J1850 PWM/VPW | I (mesmo caminho do ISO 9141-2) |
| ISO-TP multi-quadro | V (incl. quadro perdido e fora de ordem) |
| UDS | Somente infraestrutura somente-leitura (19/22/3E, desativada por padrão). **Nenhum identificador proprietário incluído.** |

## Serviços OBD-II

| Modo | Estado |
|---|---|
| 01 dados atuais | V (≈70 PIDs SAE com fórmulas) |
| 02 Freeze Frame | V (quadro 0) |
| 03 / 07 / 0A DTCs | V |
| 04 apagar | **Bloqueado** (V em 212 cenários) |
| 05 sondas (não-CAN) | P — em CAN é informado como não aplicável |
| 06 monitores (CAN) | V (tabela UAS parcial; IDs não mapeados mostrados como brutos) |
| 09 VIN / CALID / CVN / nome da ECU | V |

## Veículo de homologação

| Item | Estado |
|---|---|
| Jeep Compass Longitude 2.0 Flex 2019 | **Não testado fisicamente** |
| Protocolo esperado | Não presumido — será detectado (`ATSP0` + `ATDPN`) |
| Security Gateway | Presença não verificada; leitura OBD genérica normalmente não é bloqueada; nenhuma tentativa de contorno |
| Central GNV | Não acessível por ELM327 (declarado) |
