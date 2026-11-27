#!/usr/bin/env bash
# ORAKION — associa um ELM327 Bluetooth Classic (SPP) a /dev/rfcommN no Linux.
# Uso: sudo ./elm327-bluetooth.sh AA:BB:CC:DD:EE:FF [N]
# Requer BlueZ. Em distribuições recentes, o comando "rfcomm" está no pacote bluez-deprecated-tools/bluez (varia).
set -euo pipefail
MAC="${1:-}"; N="${2:-0}"
if [[ -z "$MAC" ]]; then
  echo "Dispositivos pareados:"; bluetoothctl devices Paired 2>/dev/null || bluetoothctl paired-devices
  echo; echo "Para parear: bluetoothctl -> scan on -> pair <MAC> (PIN usual 1234) -> trust <MAC>"
  echo "Uso: sudo $0 <MAC> [N]"; exit 1
fi
command -v rfcomm >/dev/null || { echo "Comando rfcomm ausente. Instale o pacote de ferramentas BlueZ que o contém."; exit 2; }
rfcomm release "$N" 2>/dev/null || true
rfcomm bind "$N" "$MAC" 1
ls -l "/dev/rfcomm$N"
echo "Pronto. Exemplos:"
echo "  node tools/orakion-cli.mjs --serial /dev/rfcomm$N --caso compass"
echo "  node bridge/orakion-bridge.mjs --serial /dev/rfcomm$N"
echo "Permissão: adicione seu usuário ao grupo 'dialout' (ou equivalente) para acessar /dev/rfcomm$N sem sudo."
