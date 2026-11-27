@echo off
REM ORAKION - Sessao KOEO pelo terminal. Uso: diagnostico-cli.cmd COM5
node "%~dp0..\..\tools\orakion-cli.mjs" --serial %1 --caso compass --out "%USERPROFILE%\Documents\ORAKION"
pause
