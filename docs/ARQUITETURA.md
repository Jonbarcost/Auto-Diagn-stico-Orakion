# Arquitetura

```
app/                       ← servido como site estático (PWA); também importado pelo Node
├─ index.html, styles.css, manifest.webmanifest, sw.js, sw-assets.js, icons/
├─ ui/                     ← interface (vanilla JS, sem build)
│  ├─ app.js               roteador + 18 telas
│  ├─ store.js             IndexedDB (bancos orakion-real / orakion-demo)
│  └─ chart.js             gráfico canvas
└─ core/                   ← núcleo isomórfico (navegador + Node), sem dependências
   ├─ elm327.js            driver ELM327
   ├─ obd/frames.js        parser de quadros, ISO-TP, multi-ECU
   ├─ obd/pids.js          PIDs SAE J1979 e fórmulas
   ├─ obd/dtc.js           DTC SAE J2012
   ├─ obd/mode06.js        Modo 06 (MID/TID/UAS)
   ├─ obd/services.js      modos 01/02/03/06/07/09/0A
   ├─ session.js           sessão KOEO, matriz de disponibilidade, módulos, telemetria
   ├─ diagnosis/           evidências, fatos, hipóteses, catálogo de testes, motor
   ├─ knowledge/           DTCs genéricos e base de conhecimento com fontes
   ├─ report/              HTML, JSON, CSV, PDF (gerador próprio)
   ├─ transports/          webserial, webbluetooth, websocket (navegador); node (TCP/serial)
   └─ sim/                 simulador ELM327 + 212 cenários
bridge/                    ← Ponte Universal (Node, sem dependências): HTTP + WebSocket RFC 6455
tools/                     ← CLI de campo, build, empacotamento, scripts Linux/Windows
test/                      ← node:test (protocolo, integração, laboratório, E2E Playwright)
```

## Camada de transporte

Todo transporte expõe a mesma interface mínima: `open()`, `write(string)`, evento `data(string)`, evento `close`, `close()`. O driver ELM327 não sabe se fala com Web Serial, BLE, WebSocket, TCP, serial ou o simulador.

| Transporte | Onde roda | Hardware |
|---|---|---|
| `WebSerialTransport` | Chrome/Edge desktop (Android quando o navegador suportar) | USB-serial; Bluetooth SPP via `allowedBluetoothServiceClassIds` |
| `WebBluetoothTransport` | Chrome desktop/Android | Somente adaptadores **BLE** (GATT write + notify) |
| `WebSocketBridgeTransport` | Qualquer navegador, inclusive Safari iOS | Qualquer hardware ligado à ponte |
| `TcpTransport` (Node) | Ponte/CLI | ELM327 Wi-Fi (padrão 192.168.0.10:35000) |
| `SerialTransport` (Node) | Ponte/CLI | `/dev/rfcomm*`, `/dev/ttyUSB*`, `/dev/cu.*`, `COMx`; usa `serialport` se instalado, senão `fs` + `stty` |

## Driver ELM327

- Fila estritamente serial; uma resposta termina no prompt `>`.
- Timeout por comando; após timeout o driver **ressincroniza** (aguarda prompt tardio ou envia `ATI`) para que uma resposta atrasada não seja atribuída ao próximo comando.
- Eco removido por software mesmo que `ATE0` falhe.
- Erros classificados conforme datasheet (`NO DATA`, `UNABLE TO CONNECT`, `BUS INIT: ...ERROR`, `CAN ERROR`, `BUFFER FULL`, `<DATA ERROR`, `LV RESET`, `STOPPED`, `?`…).
- `ATH1` obrigatório para separar ECUs; sem ele o adaptador é marcado como não plenamente utilizável e o parser usa o formato `ATH0` como contingência.
- `rawLog` preserva toda transmissão/recepção com horário e latência — exportado no JSON e no `.rawlog.txt` da CLI.
- Guarda somente-leitura: modos 01/02/03/05/06/07/09/0A permitidos; 04 e serviços de escrita/controle/segurança bloqueados antes de chegar ao transporte.

## Motor de diagnóstico

Evidências tipadas: `eletronica`, `mecanica`, `inspecao`, `laboratorial`, `relato`, `manutencao`. Cada hipótese é uma regra explícita que retorna favoráveis, contrárias e ausentes. O status é **qualitativo** (`confirmada`, `sustentada`, `em_conflito`, `aberta`, `enfraquecida`, `descartada`). Confirmação e descarte exigem resultados de teste registrados pelo operador. Relações causa→consequência (ex.: bronzinas como consequência de lubrificação deficiente) geram notas explícitas. O plano de testes prioriza: sem partida → não invasivo → menor custo → mais hipóteses atendidas.

## Ponte Universal

`bridge/orakion-bridge.mjs` serve a PWA e um WebSocket `/ws`. Pareamento: código de 6 dígitos exibido no console → `POST /api/pair` → token de 12 h. Proteções: comparação em tempo constante, bloqueio de 60 s após 5 tentativas, sessão OBD **exclusiva** (um cliente por vez), tamanho máximo de mensagem, sem internet. Com `--tls-cert/--tls-key` o tráfego é cifrado; sem TLS ele é autenticado, mas **não cifrado** (o console avisa).
