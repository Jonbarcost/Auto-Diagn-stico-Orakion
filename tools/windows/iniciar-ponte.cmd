@echo off
REM ORAKION - Ponte Universal no Windows. Uso: iniciar-ponte.cmd COM5
REM Descubra a porta: Painel de Controle > Dispositivos Bluetooth > ELM327 > Propriedades > Hardware/Serviços (porta COM de saída)
if "%1"=="" (
  echo Uso: iniciar-ponte.cmd COMx
  node "%~dp0..\..\bridge\orakion-bridge.mjs" --list
  exit /b 1
)
node "%~dp0..\..\bridge\orakion-bridge.mjs" --serial %1
