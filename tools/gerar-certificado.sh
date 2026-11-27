#!/usr/bin/env bash
# Gera certificado TLS autoassinado para a ponte (comunicação cifrada na rede local).
# Uso: ./tools/gerar-certificado.sh 192.168.0.50
set -euo pipefail
IP="${1:?Informe o IP local da ponte}"
mkdir -p certs
openssl req -x509 -newkey rsa:2048 -nodes -days 825 -keyout certs/key.pem -out certs/cert.pem \
  -subj "/CN=ORAKION Bridge" -addext "subjectAltName=IP:${IP},DNS:localhost" -addext "extendedKeyUsage=serverAuth"
echo "Gerado certs/cert.pem e certs/key.pem"
echo "Inicie: node bridge/orakion-bridge.mjs --serial ... --tls-cert certs/cert.pem --tls-key certs/key.pem"
echo "iPhone/iPad: instale certs/cert.pem como perfil e habilite confiança total em Ajustes > Geral > Sobre > Confiança de Certificados."
