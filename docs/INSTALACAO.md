# Manual de instalação

Pré-requisito comum: **Node.js 20 ou superior** (para a ponte e a CLI). A interface PWA não exige instalação: abre em qualquer navegador moderno.

Não há dependências npm. Opcional: `npm install serialport` melhora o acesso serial no Windows.

## Windows 10/11

**Caminho A — direto no navegador (sem ponte):**
1. Parear o ELM327 em Configurações → Bluetooth (PIN usual `1234` ou `0000`).
2. Servir a interface localmente: `node bridge/orakion-bridge.mjs --sim --code 000000` não é necessário; qualquer servidor estático em `localhost` funciona, ou use a própria ponte com o dispositivo real (caminho B).
3. Abrir em Chrome/Edge → *Conectar Scanner* → *Bluetooth Classic (SPP) / USB — Web Serial* → escolher a porta.

**Caminho B — ponte (recomendado; também atende iPhone):**
1. Descobrir a porta COM de saída do ELM327: Painel de Controle → Dispositivos e Impressoras → ELM327 → Propriedades → Hardware.
2. `tools\windows\iniciar-ponte.cmd COM5`
3. Abrir `http://localhost:8327` e informar o código de pareamento exibido.

**CLI:** `tools\windows\diagnostico-cli.cmd COM5` (salva relatórios em Documentos\ORAKION).

## Linux (Ubuntu e derivados)

1. Parear: `bluetoothctl` → `scan on` → `pair AA:BB:..` → `trust AA:BB:..`.
2. Associar a porta: `sudo tools/linux/elm327-bluetooth.sh AA:BB:CC:DD:EE:FF 0` (cria `/dev/rfcomm0`). O comando `rfcomm` pode exigir o pacote de ferramentas legadas do BlueZ.
3. Permissão: `sudo usermod -aG dialout $USER` (sair e entrar novamente).
4. `node bridge/orakion-bridge.mjs --serial /dev/rfcomm0` ou `node tools/orakion-cli.mjs --serial /dev/rfcomm0 --caso compass`.
5. Adaptador USB: use `/dev/ttyUSB0` ou `/dev/ttyACM0`. Listar: `node bridge/orakion-bridge.mjs --list`.

## macOS

1. Parear em Ajustes do Sistema → Bluetooth. A porta aparece como `/dev/cu.<nome>` (nem todos os clones expõem SPP no macOS recente).
2. `node bridge/orakion-bridge.mjs --serial /dev/cu.OBDII-SPPDev` (nome varia; `--list` mostra candidatos).
3. Alternativa: Chrome → Web Serial.

## Android

| Adaptador | Caminho |
|---|---|
| ELM327 **BLE** | Chrome Android → interface → *Web Bluetooth* (sem ponte). |
| ELM327 **Wi-Fi** | Termux: `pkg install nodejs` → `node bridge/orakion-bridge.mjs --tcp 192.168.0.10:35000`; abrir `http://localhost:8327`. |
| ELM327 **Bluetooth Classic (V1.5 típico)** | Se o Chrome do aparelho expuser Web Serial (detectado em *Configurações → Recursos deste navegador*), usar diretamente. Caso contrário **é necessário um conector nativo Android (RFCOMM → WebSocket), ainda NÃO entregue** — ver docs/AUDITORIA.md. Use computador com a ponte. |

## iPhone / iPad (iOS/iPadOS)

O iOS não permite que navegadores acessem Bluetooth Classic nem serial. Use a **Ponte Universal**:

1. Computador (ou Android compatível) ligado ao ELM327 executa a ponte.
2. iPhone na mesma rede Wi-Fi abre `http://<IP-da-ponte>:8327` no Safari.
3. *Conectar Scanner* → *Ponte Universal* → código de pareamento.
4. Para tráfego cifrado: `tools/gerar-certificado.sh <IP>` e iniciar a ponte com `--tls-cert certs/cert.pem --tls-key certs/key.pem`; instalar e confiar no certificado no iOS. Sem HTTPS o Safari não registra o service worker (sem modo offline nessa origem), mas o diagnóstico funciona.

## Instalação como aplicativo (PWA)

Em origem segura (`https://` ou `http://localhost`) o navegador oferece "Instalar aplicativo" / "Adicionar à Tela de Início". O service worker armazena toda a interface para uso offline.

## Pacote de distribuição

`npm run package` → `dist/orakion-auto-diagnostic-0.1.0.zip`, contendo app, ponte, ferramentas, testes e documentação.
