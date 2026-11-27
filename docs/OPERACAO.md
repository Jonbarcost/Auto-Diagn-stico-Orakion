# Manual de operação

## 1. Ambientes

- **REAL**: somente hardware real. Simulador indisponível; ponte em modo simulador é recusada. Banco `orakion-real`.
- **DEMONSTRAÇÃO**: faixa amarela em todas as telas; simulador disponível; banco `orakion-demo`; relatórios marcados.

Alternar em *Configurações*.

## 2. Procedimento KOEO para o Jeep Compass Longitude 2.0 Flex 2019

Objetivo: coletar todas as evidências eletrônicas **sem dar nova partida** no motor (há alerta de óleo e ruído).

1. **Não ligar o motor.** Veículo estacionado, freio de mão puxado.
2. Conectar o ELM327 ao conector OBD (sob o painel, lado do motorista).
3. Ligar a ignição (posição ON/RUN, painel aceso) **sem acionar o motor de partida**.
4. Abrir a ORAKION (ambiente REAL) → *Visão Geral* → **Carregar caso de homologação: Jeep Compass 2019** (registra o relato inicial como evidência do tipo `relato`).
5. *Conectar Scanner* → caminho disponível (Web Serial / Ponte). Opcional: **Avaliar adaptador** para ver cada comando AT suportado.
6. *Diagnóstico Completo* → **Iniciar sessão KOEO**. Duração típica: 30–90 s em Bluetooth.
7. Conferir em *Diagnóstico Completo* a avaliação do adaptador, o protocolo e a matriz de disponibilidade. Conferir *Códigos de Falha*, *Freeze Frame* e *Modo 06*.
8. Desligar a ignição ao terminar (evita descarregar a bateria). O adaptador deve ser removido se ficar no veículo.
9. Completar as informações ausentes indicadas pelas hipóteses, nesta ordem (todas sem partida):
   - Fotografar o painel com o alerta e registrar **qual** alerta (*Sistema de Lubrificação → "Qual alerta exatamente?"*).
   - Caracterizar a partida (giro lento × gira normal e demora).
   - Nota fiscal/OS da troca: óleo (marca, especificação, volume) e código do filtro; conferir com manual e catálogo.
   - Vareta com motor frio e veículo nivelado: nível, cheiro de combustível, aspecto.
   - Inspecionar conector/chicote do sensor de pressão.
   - Coletar amostra do óleo para laboratório (diluição, metais, água/glicol) e do combustível do tanque.
   - Teste de bateria.
10. Somente depois, e se o risco for aceito por um mecânico, medir a pressão com **manômetro** (motor funcionando pelo menor tempo possível) e registrar a especificação do fabricante **com a fonte**.
11. Gerar relatório em *Relatórios* (PDF/HTML/JSON/CSV) e compartilhar com o mecânico.

## 3. Interpretação

- **Sustentada** = há indícios, nada confirmado. **Confirmada** = teste/inspeção/laudo registrado satisfaz o critério de confirmação.
- **Em conflito** = evidências favoráveis e contrárias: o próximo teste deve desempatar.
- Contradições aparecem destacadas (ex.: alerta de pressão relatado sem DTC de pressão).
- "Não Suportado" = a ECU não declara o PID. "Não Acessível" = não obtido por limitação (sem padrão OBD, módulo fora do alcance, comunicação interrompida).

## 4. Telemetria

Disponível após uma sessão (PIDs suportados conhecidos). Com motor desligado os valores são estáticos. Não funcionar o motor apenas para telemetria enquanto houver suspeita de falha de lubrificação.

## 5. Histórico, reparos e aprendizado

*Histórico* lista as sessões; selecione duas para comparar DTCs e parâmetros (antes × depois de intervenção). Registre reparos/peças. Ao comprovar a causa, registre a **resolução** com a comprovação: o caso passa a ser consultado em diagnósticos futuros como "caso semelhante" (por características em comum, sem probabilidades).

## 6. CLI de campo

```
node tools/orakion-cli.mjs --serial /dev/rfcomm0 --caso compass [--verbose] [--out pasta] [--timeout 4000]
node tools/orakion-cli.mjs --serial COM5 --probe     # somente avaliação do adaptador
```
Gera `orakion-real-<data>.{json,html,csv,pdf,rawlog.txt}`. O `rawlog.txt` contém todas as trocas com o adaptador e é a evidência primária para auditoria.
