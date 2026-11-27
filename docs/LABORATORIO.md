# Laboratório de engenharia — cenários

Gerado por `npm run lab:list`. Executado por `npm run test:lab` (cada cenário roda uma sessão KOEO completa pelo driver real contra o simulador e verifica expectativas e invariantes).

Invariantes verificados em **todos** os cenários: modo 04 nunca transmitido; pressão de óleo sempre "Não Acessível"; evidência exclusivamente eletrônica nunca confirma hipótese; todas as hipóteses têm os 10 campos obrigatórios; nenhum percentual de confiança; dados brutos preservados; central GNV declarada não acessível; relatórios HTML/CSV/PDF gerados e marcados como demonstração.

Variantes de adaptador/protocolo: clone v1.5, ELM v1.4b, respostas fragmentadas (BLE), latência alta, firmware sem ATE0, clone sem ATH1, CAN 29 bits, ISO 9141-2.

| # | ID | Cenário | DTCs esperados | Confirmações esperadas |
|---|---|---|---|---|
| 1 | `saudavel__clone_v15` | Veículo sem falhas — Clone ELM327 v1.5 (BT SPP) | — | nenhuma |
| 2 | `saudavel__elm_v14b` | Veículo sem falhas — ELM327 v1.4b completo | — | nenhuma |
| 3 | `saudavel__fragmentado_ble` | Veículo sem falhas — Respostas fragmentadas (BLE) | — | nenhuma |
| 4 | `saudavel__latencia_alta` | Veículo sem falhas — Latência alta (Bluetooth congestionado) | — | nenhuma |
| 5 | `saudavel__sem_ate0` | Veículo sem falhas — Firmware sem ATE0 (eco permanente) | — | nenhuma |
| 6 | `saudavel__sem_cabecalho` | Veículo sem falhas — Clone sem ATH1 (sem cabeçalhos) | — | nenhuma |
| 7 | `saudavel__can29` | Veículo sem falhas — CAN 29 bits | — | nenhuma |
| 8 | `saudavel__iso9141` | Veículo sem falhas — ISO 9141-2 (legado) | — | nenhuma |
| 9 | `sensor_pressao_confirmado__clone_v15` | Sensor de pressão defeituoso (confirmado por teste) — Clone ELM327 v1.5 (BT SPP) | P0523 | H_SENSOR_PRESSAO |
| 10 | `sensor_pressao_confirmado__elm_v14b` | Sensor de pressão defeituoso (confirmado por teste) — ELM327 v1.4b completo | P0523 | H_SENSOR_PRESSAO |
| 11 | `sensor_pressao_confirmado__fragmentado_ble` | Sensor de pressão defeituoso (confirmado por teste) — Respostas fragmentadas (BLE) | P0523 | H_SENSOR_PRESSAO |
| 12 | `sensor_pressao_confirmado__latencia_alta` | Sensor de pressão defeituoso (confirmado por teste) — Latência alta (Bluetooth congestionado) | P0523 | H_SENSOR_PRESSAO |
| 13 | `sensor_pressao_confirmado__sem_ate0` | Sensor de pressão defeituoso (confirmado por teste) — Firmware sem ATE0 (eco permanente) | P0523 | H_SENSOR_PRESSAO |
| 14 | `sensor_pressao_confirmado__sem_cabecalho` | Sensor de pressão defeituoso (confirmado por teste) — Clone sem ATH1 (sem cabeçalhos) | P0523 | H_SENSOR_PRESSAO |
| 15 | `sensor_pressao_confirmado__can29` | Sensor de pressão defeituoso (confirmado por teste) — CAN 29 bits | P0523 | H_SENSOR_PRESSAO |
| 16 | `sensor_pressao_confirmado__iso9141` | Sensor de pressão defeituoso (confirmado por teste) — ISO 9141-2 (legado) | P0523 | H_SENSOR_PRESSAO |
| 17 | `sensor_pressao_somente_dtc__clone_v15` | Código de circuito do sensor sem testes — Clone ELM327 v1.5 (BT SPP) | P0522 | nenhuma |
| 18 | `sensor_pressao_somente_dtc__elm_v14b` | Código de circuito do sensor sem testes — ELM327 v1.4b completo | P0522 | nenhuma |
| 19 | `sensor_pressao_somente_dtc__fragmentado_ble` | Código de circuito do sensor sem testes — Respostas fragmentadas (BLE) | P0522 | nenhuma |
| 20 | `sensor_pressao_somente_dtc__latencia_alta` | Código de circuito do sensor sem testes — Latência alta (Bluetooth congestionado) | P0522 | nenhuma |
| 21 | `sensor_pressao_somente_dtc__sem_ate0` | Código de circuito do sensor sem testes — Firmware sem ATE0 (eco permanente) | P0522 | nenhuma |
| 22 | `sensor_pressao_somente_dtc__sem_cabecalho` | Código de circuito do sensor sem testes — Clone sem ATH1 (sem cabeçalhos) | P0522 | nenhuma |
| 23 | `sensor_pressao_somente_dtc__can29` | Código de circuito do sensor sem testes — CAN 29 bits | P0522 | nenhuma |
| 24 | `sensor_pressao_somente_dtc__iso9141` | Código de circuito do sensor sem testes — ISO 9141-2 (legado) | P0522 | nenhuma |
| 25 | `pressao_baixa_p0524__clone_v15` | Pressão de óleo baixa registrada (P0524) — Clone ELM327 v1.5 (BT SPP) | P0524 | nenhuma |
| 26 | `pressao_baixa_p0524__elm_v14b` | Pressão de óleo baixa registrada (P0524) — ELM327 v1.4b completo | P0524 | nenhuma |
| 27 | `pressao_baixa_p0524__fragmentado_ble` | Pressão de óleo baixa registrada (P0524) — Respostas fragmentadas (BLE) | P0524 | nenhuma |
| 28 | `pressao_baixa_p0524__latencia_alta` | Pressão de óleo baixa registrada (P0524) — Latência alta (Bluetooth congestionado) | P0524 | nenhuma |
| 29 | `pressao_baixa_p0524__sem_ate0` | Pressão de óleo baixa registrada (P0524) — Firmware sem ATE0 (eco permanente) | P0524 | nenhuma |
| 30 | `pressao_baixa_p0524__sem_cabecalho` | Pressão de óleo baixa registrada (P0524) — Clone sem ATH1 (sem cabeçalhos) | P0524 | nenhuma |
| 31 | `pressao_baixa_p0524__can29` | Pressão de óleo baixa registrada (P0524) — CAN 29 bits | P0524 | nenhuma |
| 32 | `pressao_baixa_p0524__iso9141` | Pressão de óleo baixa registrada (P0524) — ISO 9141-2 (legado) | P0524 | nenhuma |
| 33 | `filtro_incompativel__clone_v15` | Filtro de óleo incompatível — Clone ELM327 v1.5 (BT SPP) | — | H_FILTRO |
| 34 | `filtro_incompativel__elm_v14b` | Filtro de óleo incompatível — ELM327 v1.4b completo | — | H_FILTRO |
| 35 | `filtro_incompativel__fragmentado_ble` | Filtro de óleo incompatível — Respostas fragmentadas (BLE) | — | H_FILTRO |
| 36 | `filtro_incompativel__latencia_alta` | Filtro de óleo incompatível — Latência alta (Bluetooth congestionado) | — | H_FILTRO |
| 37 | `filtro_incompativel__sem_ate0` | Filtro de óleo incompatível — Firmware sem ATE0 (eco permanente) | — | H_FILTRO |
| 38 | `filtro_incompativel__sem_cabecalho` | Filtro de óleo incompatível — Clone sem ATH1 (sem cabeçalhos) | — | H_FILTRO |
| 39 | `filtro_incompativel__can29` | Filtro de óleo incompatível — CAN 29 bits | — | H_FILTRO |
| 40 | `filtro_incompativel__iso9141` | Filtro de óleo incompatível — ISO 9141-2 (legado) | — | H_FILTRO |
| 41 | `pescador_obstruido__clone_v15` | Pescador obstruído — Clone ELM327 v1.5 (BT SPP) | P0524 | H_PESCADOR |
| 42 | `pescador_obstruido__elm_v14b` | Pescador obstruído — ELM327 v1.4b completo | P0524 | H_PESCADOR |
| 43 | `pescador_obstruido__fragmentado_ble` | Pescador obstruído — Respostas fragmentadas (BLE) | P0524 | H_PESCADOR |
| 44 | `pescador_obstruido__latencia_alta` | Pescador obstruído — Latência alta (Bluetooth congestionado) | P0524 | H_PESCADOR |
| 45 | `pescador_obstruido__sem_ate0` | Pescador obstruído — Firmware sem ATE0 (eco permanente) | P0524 | H_PESCADOR |
| 46 | `pescador_obstruido__sem_cabecalho` | Pescador obstruído — Clone sem ATH1 (sem cabeçalhos) | P0524 | H_PESCADOR |
| 47 | `pescador_obstruido__can29` | Pescador obstruído — CAN 29 bits | P0524 | H_PESCADOR |
| 48 | `pescador_obstruido__iso9141` | Pescador obstruído — ISO 9141-2 (legado) | P0524 | H_PESCADOR |
| 49 | `bomba_defeituosa__clone_v15` | Bomba de óleo defeituosa — Clone ELM327 v1.5 (BT SPP) | — | H_BOMBA_OLEO |
| 50 | `bomba_defeituosa__elm_v14b` | Bomba de óleo defeituosa — ELM327 v1.4b completo | — | H_BOMBA_OLEO |
| 51 | `bomba_defeituosa__fragmentado_ble` | Bomba de óleo defeituosa — Respostas fragmentadas (BLE) | — | H_BOMBA_OLEO |
| 52 | `bomba_defeituosa__latencia_alta` | Bomba de óleo defeituosa — Latência alta (Bluetooth congestionado) | — | H_BOMBA_OLEO |
| 53 | `bomba_defeituosa__sem_ate0` | Bomba de óleo defeituosa — Firmware sem ATE0 (eco permanente) | — | H_BOMBA_OLEO |
| 54 | `bomba_defeituosa__sem_cabecalho` | Bomba de óleo defeituosa — Clone sem ATH1 (sem cabeçalhos) | — | H_BOMBA_OLEO |
| 55 | `bomba_defeituosa__can29` | Bomba de óleo defeituosa — CAN 29 bits | — | H_BOMBA_OLEO |
| 56 | `bomba_defeituosa__iso9141` | Bomba de óleo defeituosa — ISO 9141-2 (legado) | — | H_BOMBA_OLEO |
| 57 | `bronzinas__clone_v15` | Desgaste de bronzinas — Clone ELM327 v1.5 (BT SPP) | P0524 | H_BRONZINAS |
| 58 | `bronzinas__elm_v14b` | Desgaste de bronzinas — ELM327 v1.4b completo | P0524 | H_BRONZINAS |
| 59 | `bronzinas__fragmentado_ble` | Desgaste de bronzinas — Respostas fragmentadas (BLE) | P0524 | H_BRONZINAS |
| 60 | `bronzinas__latencia_alta` | Desgaste de bronzinas — Latência alta (Bluetooth congestionado) | P0524 | H_BRONZINAS |
| 61 | `bronzinas__sem_ate0` | Desgaste de bronzinas — Firmware sem ATE0 (eco permanente) | P0524 | H_BRONZINAS |
| 62 | `bronzinas__sem_cabecalho` | Desgaste de bronzinas — Clone sem ATH1 (sem cabeçalhos) | P0524 | H_BRONZINAS |
| 63 | `bronzinas__can29` | Desgaste de bronzinas — CAN 29 bits | P0524 | H_BRONZINAS |
| 64 | `bronzinas__iso9141` | Desgaste de bronzinas — ISO 9141-2 (legado) | P0524 | H_BRONZINAS |
| 65 | `diluicao_combustivel__clone_v15` | Diluição do óleo por combustível — Clone ELM327 v1.5 (BT SPP) | — | H_DILUICAO_COMBUSTIVEL |
| 66 | `diluicao_combustivel__elm_v14b` | Diluição do óleo por combustível — ELM327 v1.4b completo | — | H_DILUICAO_COMBUSTIVEL |
| 67 | `diluicao_combustivel__fragmentado_ble` | Diluição do óleo por combustível — Respostas fragmentadas (BLE) | — | H_DILUICAO_COMBUSTIVEL |
| 68 | `diluicao_combustivel__latencia_alta` | Diluição do óleo por combustível — Latência alta (Bluetooth congestionado) | — | H_DILUICAO_COMBUSTIVEL |
| 69 | `diluicao_combustivel__sem_ate0` | Diluição do óleo por combustível — Firmware sem ATE0 (eco permanente) | — | H_DILUICAO_COMBUSTIVEL |
| 70 | `diluicao_combustivel__sem_cabecalho` | Diluição do óleo por combustível — Clone sem ATH1 (sem cabeçalhos) | — | H_DILUICAO_COMBUSTIVEL |
| 71 | `diluicao_combustivel__can29` | Diluição do óleo por combustível — CAN 29 bits | — | H_DILUICAO_COMBUSTIVEL |
| 72 | `diluicao_combustivel__iso9141` | Diluição do óleo por combustível — ISO 9141-2 (legado) | — | H_DILUICAO_COMBUSTIVEL |
| 73 | `combustivel_contaminado__clone_v15` | Combustível contaminado — Clone ELM327 v1.5 (BT SPP) | P0300, P0171 | H_COMBUSTIVEL_QUALIDADE |
| 74 | `combustivel_contaminado__elm_v14b` | Combustível contaminado — ELM327 v1.4b completo | P0300, P0171 | H_COMBUSTIVEL_QUALIDADE |
| 75 | `combustivel_contaminado__fragmentado_ble` | Combustível contaminado — Respostas fragmentadas (BLE) | P0300, P0171 | H_COMBUSTIVEL_QUALIDADE |
| 76 | `combustivel_contaminado__latencia_alta` | Combustível contaminado — Latência alta (Bluetooth congestionado) | P0300, P0171 | H_COMBUSTIVEL_QUALIDADE |
| 77 | `combustivel_contaminado__sem_ate0` | Combustível contaminado — Firmware sem ATE0 (eco permanente) | P0300, P0171 | H_COMBUSTIVEL_QUALIDADE |
| 78 | `combustivel_contaminado__sem_cabecalho` | Combustível contaminado — Clone sem ATH1 (sem cabeçalhos) | P0300, P0171 | H_COMBUSTIVEL_QUALIDADE |
| 79 | `combustivel_contaminado__can29` | Combustível contaminado — CAN 29 bits | P0300, P0171 | H_COMBUSTIVEL_QUALIDADE |
| 80 | `combustivel_contaminado__iso9141` | Combustível contaminado — ISO 9141-2 (legado) | P0300, P0171 | H_COMBUSTIVEL_QUALIDADE |
| 81 | `injetor_vazando__clone_v15` | Injetor com vazamento — Clone ELM327 v1.5 (BT SPP) | P0172 | H_INJETOR |
| 82 | `injetor_vazando__elm_v14b` | Injetor com vazamento — ELM327 v1.4b completo | P0172 | H_INJETOR |
| 83 | `injetor_vazando__fragmentado_ble` | Injetor com vazamento — Respostas fragmentadas (BLE) | P0172 | H_INJETOR |
| 84 | `injetor_vazando__latencia_alta` | Injetor com vazamento — Latência alta (Bluetooth congestionado) | P0172 | H_INJETOR |
| 85 | `injetor_vazando__sem_ate0` | Injetor com vazamento — Firmware sem ATE0 (eco permanente) | P0172 | H_INJETOR |
| 86 | `injetor_vazando__sem_cabecalho` | Injetor com vazamento — Clone sem ATH1 (sem cabeçalhos) | P0172 | H_INJETOR |
| 87 | `injetor_vazando__can29` | Injetor com vazamento — CAN 29 bits | P0172 | H_INJETOR |
| 88 | `injetor_vazando__iso9141` | Injetor com vazamento — ISO 9141-2 (legado) | P0172 | H_INJETOR |
| 89 | `falha_ignicao__clone_v15` | Falha de ignição cilindro 2 — Clone ELM327 v1.5 (BT SPP) | P0302, P0352 | nenhuma |
| 90 | `falha_ignicao__elm_v14b` | Falha de ignição cilindro 2 — ELM327 v1.4b completo | P0302, P0352 | nenhuma |
| 91 | `falha_ignicao__fragmentado_ble` | Falha de ignição cilindro 2 — Respostas fragmentadas (BLE) | P0302, P0352 | nenhuma |
| 92 | `falha_ignicao__latencia_alta` | Falha de ignição cilindro 2 — Latência alta (Bluetooth congestionado) | P0302, P0352 | nenhuma |
| 93 | `falha_ignicao__sem_ate0` | Falha de ignição cilindro 2 — Firmware sem ATE0 (eco permanente) | P0302, P0352 | nenhuma |
| 94 | `falha_ignicao__sem_cabecalho` | Falha de ignição cilindro 2 — Clone sem ATH1 (sem cabeçalhos) | P0302, P0352 | nenhuma |
| 95 | `falha_ignicao__can29` | Falha de ignição cilindro 2 — CAN 29 bits | P0302, P0352 | nenhuma |
| 96 | `falha_ignicao__iso9141` | Falha de ignição cilindro 2 — ISO 9141-2 (legado) | P0302, P0352 | nenhuma |
| 97 | `gnv_interferencia__clone_v15` | Interferência da instalação GNV — Clone ELM327 v1.5 (BT SPP) | P0201 | H_GNV_INTERFERENCIA |
| 98 | `gnv_interferencia__elm_v14b` | Interferência da instalação GNV — ELM327 v1.4b completo | P0201 | H_GNV_INTERFERENCIA |
| 99 | `gnv_interferencia__fragmentado_ble` | Interferência da instalação GNV — Respostas fragmentadas (BLE) | P0201 | H_GNV_INTERFERENCIA |
| 100 | `gnv_interferencia__latencia_alta` | Interferência da instalação GNV — Latência alta (Bluetooth congestionado) | P0201 | H_GNV_INTERFERENCIA |
| 101 | `gnv_interferencia__sem_ate0` | Interferência da instalação GNV — Firmware sem ATE0 (eco permanente) | P0201 | H_GNV_INTERFERENCIA |
| 102 | `gnv_interferencia__sem_cabecalho` | Interferência da instalação GNV — Clone sem ATH1 (sem cabeçalhos) | P0201 | H_GNV_INTERFERENCIA |
| 103 | `gnv_interferencia__can29` | Interferência da instalação GNV — CAN 29 bits | P0201 | H_GNV_INTERFERENCIA |
| 104 | `gnv_interferencia__iso9141` | Interferência da instalação GNV — ISO 9141-2 (legado) | P0201 | H_GNV_INTERFERENCIA |
| 105 | `gnv_ausente__clone_v15` | Veículo sem GNV — Clone ELM327 v1.5 (BT SPP) | — | nenhuma |
| 106 | `gnv_ausente__elm_v14b` | Veículo sem GNV — ELM327 v1.4b completo | — | nenhuma |
| 107 | `gnv_ausente__fragmentado_ble` | Veículo sem GNV — Respostas fragmentadas (BLE) | — | nenhuma |
| 108 | `gnv_ausente__latencia_alta` | Veículo sem GNV — Latência alta (Bluetooth congestionado) | — | nenhuma |
| 109 | `gnv_ausente__sem_ate0` | Veículo sem GNV — Firmware sem ATE0 (eco permanente) | — | nenhuma |
| 110 | `gnv_ausente__sem_cabecalho` | Veículo sem GNV — Clone sem ATH1 (sem cabeçalhos) | — | nenhuma |
| 111 | `gnv_ausente__can29` | Veículo sem GNV — CAN 29 bits | — | nenhuma |
| 112 | `gnv_ausente__iso9141` | Veículo sem GNV — ISO 9141-2 (legado) | — | nenhuma |
| 113 | `bateria_descarregada__clone_v15` | Bateria descarregada — Clone ELM327 v1.5 (BT SPP) | P0562 | H_BATERIA_PARTIDA |
| 114 | `bateria_descarregada__elm_v14b` | Bateria descarregada — ELM327 v1.4b completo | P0562 | H_BATERIA_PARTIDA |
| 115 | `bateria_descarregada__fragmentado_ble` | Bateria descarregada — Respostas fragmentadas (BLE) | P0562 | H_BATERIA_PARTIDA |
| 116 | `bateria_descarregada__latencia_alta` | Bateria descarregada — Latência alta (Bluetooth congestionado) | P0562 | H_BATERIA_PARTIDA |
| 117 | `bateria_descarregada__sem_ate0` | Bateria descarregada — Firmware sem ATE0 (eco permanente) | P0562 | H_BATERIA_PARTIDA |
| 118 | `bateria_descarregada__sem_cabecalho` | Bateria descarregada — Clone sem ATH1 (sem cabeçalhos) | P0562 | H_BATERIA_PARTIDA |
| 119 | `bateria_descarregada__can29` | Bateria descarregada — CAN 29 bits | P0562 | H_BATERIA_PARTIDA |
| 120 | `bateria_descarregada__iso9141` | Bateria descarregada — ISO 9141-2 (legado) | P0562 | H_BATERIA_PARTIDA |
| 121 | `vvt_por_oleo__clone_v15` | VVT afetado por pressão baixa — Clone ELM327 v1.5 (BT SPP) | P0011, P0016 | nenhuma |
| 122 | `vvt_por_oleo__elm_v14b` | VVT afetado por pressão baixa — ELM327 v1.4b completo | P0011, P0016 | nenhuma |
| 123 | `vvt_por_oleo__fragmentado_ble` | VVT afetado por pressão baixa — Respostas fragmentadas (BLE) | P0011, P0016 | nenhuma |
| 124 | `vvt_por_oleo__latencia_alta` | VVT afetado por pressão baixa — Latência alta (Bluetooth congestionado) | P0011, P0016 | nenhuma |
| 125 | `vvt_por_oleo__sem_ate0` | VVT afetado por pressão baixa — Firmware sem ATE0 (eco permanente) | P0011, P0016 | nenhuma |
| 126 | `vvt_por_oleo__sem_cabecalho` | VVT afetado por pressão baixa — Clone sem ATH1 (sem cabeçalhos) | P0011, P0016 | nenhuma |
| 127 | `vvt_por_oleo__can29` | VVT afetado por pressão baixa — CAN 29 bits | P0011, P0016 | nenhuma |
| 128 | `vvt_por_oleo__iso9141` | VVT afetado por pressão baixa — ISO 9141-2 (legado) | P0011, P0016 | nenhuma |
| 129 | `alerta_manutencao__clone_v15` | Alerta é lembrete de manutenção — Clone ELM327 v1.5 (BT SPP) | — | H_ALERTA_MANUTENCAO |
| 130 | `alerta_manutencao__elm_v14b` | Alerta é lembrete de manutenção — ELM327 v1.4b completo | — | H_ALERTA_MANUTENCAO |
| 131 | `alerta_manutencao__fragmentado_ble` | Alerta é lembrete de manutenção — Respostas fragmentadas (BLE) | — | H_ALERTA_MANUTENCAO |
| 132 | `alerta_manutencao__latencia_alta` | Alerta é lembrete de manutenção — Latência alta (Bluetooth congestionado) | — | H_ALERTA_MANUTENCAO |
| 133 | `alerta_manutencao__sem_ate0` | Alerta é lembrete de manutenção — Firmware sem ATE0 (eco permanente) | — | H_ALERTA_MANUTENCAO |
| 134 | `alerta_manutencao__sem_cabecalho` | Alerta é lembrete de manutenção — Clone sem ATH1 (sem cabeçalhos) | — | H_ALERTA_MANUTENCAO |
| 135 | `alerta_manutencao__can29` | Alerta é lembrete de manutenção — CAN 29 bits | — | H_ALERTA_MANUTENCAO |
| 136 | `alerta_manutencao__iso9141` | Alerta é lembrete de manutenção — ISO 9141-2 (legado) | — | H_ALERTA_MANUTENCAO |
| 137 | `contraditorio__clone_v15` | P0524 com pressão mecânica normal — Clone ELM327 v1.5 (BT SPP) | P0524 | nenhuma |
| 138 | `contraditorio__elm_v14b` | P0524 com pressão mecânica normal — ELM327 v1.4b completo | P0524 | nenhuma |
| 139 | `contraditorio__fragmentado_ble` | P0524 com pressão mecânica normal — Respostas fragmentadas (BLE) | P0524 | nenhuma |
| 140 | `contraditorio__latencia_alta` | P0524 com pressão mecânica normal — Latência alta (Bluetooth congestionado) | P0524 | nenhuma |
| 141 | `contraditorio__sem_ate0` | P0524 com pressão mecânica normal — Firmware sem ATE0 (eco permanente) | P0524 | nenhuma |
| 142 | `contraditorio__sem_cabecalho` | P0524 com pressão mecânica normal — Clone sem ATH1 (sem cabeçalhos) | P0524 | nenhuma |
| 143 | `contraditorio__can29` | P0524 com pressão mecânica normal — CAN 29 bits | P0524 | nenhuma |
| 144 | `contraditorio__iso9141` | P0524 com pressão mecânica normal — ISO 9141-2 (legado) | P0524 | nenhuma |
| 145 | `evidencia_insuficiente__clone_v15` | Somente relato, sem dados — Clone ELM327 v1.5 (BT SPP) | — | nenhuma |
| 146 | `evidencia_insuficiente__elm_v14b` | Somente relato, sem dados — ELM327 v1.4b completo | — | nenhuma |
| 147 | `evidencia_insuficiente__fragmentado_ble` | Somente relato, sem dados — Respostas fragmentadas (BLE) | — | nenhuma |
| 148 | `evidencia_insuficiente__latencia_alta` | Somente relato, sem dados — Latência alta (Bluetooth congestionado) | — | nenhuma |
| 149 | `evidencia_insuficiente__sem_ate0` | Somente relato, sem dados — Firmware sem ATE0 (eco permanente) | — | nenhuma |
| 150 | `evidencia_insuficiente__sem_cabecalho` | Somente relato, sem dados — Clone sem ATH1 (sem cabeçalhos) | — | nenhuma |
| 151 | `evidencia_insuficiente__can29` | Somente relato, sem dados — CAN 29 bits | — | nenhuma |
| 152 | `evidencia_insuficiente__iso9141` | Somente relato, sem dados — ISO 9141-2 (legado) | — | nenhuma |
| 153 | `caso_compass__clone_v15` | Caso real relatado (Compass 2019) — sem testes — Clone ELM327 v1.5 (BT SPP) | — | nenhuma |
| 154 | `caso_compass__elm_v14b` | Caso real relatado (Compass 2019) — sem testes — ELM327 v1.4b completo | — | nenhuma |
| 155 | `caso_compass__fragmentado_ble` | Caso real relatado (Compass 2019) — sem testes — Respostas fragmentadas (BLE) | — | nenhuma |
| 156 | `caso_compass__latencia_alta` | Caso real relatado (Compass 2019) — sem testes — Latência alta (Bluetooth congestionado) | — | nenhuma |
| 157 | `caso_compass__sem_ate0` | Caso real relatado (Compass 2019) — sem testes — Firmware sem ATE0 (eco permanente) | — | nenhuma |
| 158 | `caso_compass__sem_cabecalho` | Caso real relatado (Compass 2019) — sem testes — Clone sem ATH1 (sem cabeçalhos) | — | nenhuma |
| 159 | `caso_compass__can29` | Caso real relatado (Compass 2019) — sem testes — CAN 29 bits | — | nenhuma |
| 160 | `caso_compass__iso9141` | Caso real relatado (Compass 2019) — sem testes — ISO 9141-2 (legado) | — | nenhuma |
| 161 | `agua_no_oleo__clone_v15` | Líquido de arrefecimento no óleo — Clone ELM327 v1.5 (BT SPP) | — | H_ARREFECIMENTO_OLEO |
| 162 | `agua_no_oleo__elm_v14b` | Líquido de arrefecimento no óleo — ELM327 v1.4b completo | — | H_ARREFECIMENTO_OLEO |
| 163 | `agua_no_oleo__fragmentado_ble` | Líquido de arrefecimento no óleo — Respostas fragmentadas (BLE) | — | H_ARREFECIMENTO_OLEO |
| 164 | `agua_no_oleo__latencia_alta` | Líquido de arrefecimento no óleo — Latência alta (Bluetooth congestionado) | — | H_ARREFECIMENTO_OLEO |
| 165 | `agua_no_oleo__sem_ate0` | Líquido de arrefecimento no óleo — Firmware sem ATE0 (eco permanente) | — | H_ARREFECIMENTO_OLEO |
| 166 | `agua_no_oleo__sem_cabecalho` | Líquido de arrefecimento no óleo — Clone sem ATH1 (sem cabeçalhos) | — | H_ARREFECIMENTO_OLEO |
| 167 | `agua_no_oleo__can29` | Líquido de arrefecimento no óleo — CAN 29 bits | — | H_ARREFECIMENTO_OLEO |
| 168 | `agua_no_oleo__iso9141` | Líquido de arrefecimento no óleo — ISO 9141-2 (legado) | — | H_ARREFECIMENTO_OLEO |
| 169 | `falhas_simultaneas__clone_v15` | Falhas simultâneas — Clone ELM327 v1.5 (BT SPP) | P0524, P0300, P0172, P0301, U0100 | nenhuma |
| 170 | `falhas_simultaneas__elm_v14b` | Falhas simultâneas — ELM327 v1.4b completo | P0524, P0300, P0172, P0301, U0100 | nenhuma |
| 171 | `falhas_simultaneas__fragmentado_ble` | Falhas simultâneas — Respostas fragmentadas (BLE) | P0524, P0300, P0172, P0301, U0100 | nenhuma |
| 172 | `falhas_simultaneas__latencia_alta` | Falhas simultâneas — Latência alta (Bluetooth congestionado) | P0524, P0300, P0172, P0301, U0100 | nenhuma |
| 173 | `falhas_simultaneas__sem_ate0` | Falhas simultâneas — Firmware sem ATE0 (eco permanente) | P0524, P0300, P0172, P0301, U0100 | nenhuma |
| 174 | `falhas_simultaneas__sem_cabecalho` | Falhas simultâneas — Clone sem ATH1 (sem cabeçalhos) | P0524, P0300, P0172, P0301, U0100 | nenhuma |
| 175 | `falhas_simultaneas__can29` | Falhas simultâneas — CAN 29 bits | P0524, P0300, P0172, P0301, U0100 | nenhuma |
| 176 | `falhas_simultaneas__iso9141` | Falhas simultâneas — ISO 9141-2 (legado) | P0524, P0300, P0172, P0301 | nenhuma |
| 177 | `dtc_fabricante__clone_v15` | Código específico do fabricante — Clone ELM327 v1.5 (BT SPP) | P1A2B | nenhuma |
| 178 | `dtc_fabricante__elm_v14b` | Código específico do fabricante — ELM327 v1.4b completo | P1A2B | nenhuma |
| 179 | `dtc_fabricante__fragmentado_ble` | Código específico do fabricante — Respostas fragmentadas (BLE) | P1A2B | nenhuma |
| 180 | `dtc_fabricante__latencia_alta` | Código específico do fabricante — Latência alta (Bluetooth congestionado) | P1A2B | nenhuma |
| 181 | `dtc_fabricante__sem_ate0` | Código específico do fabricante — Firmware sem ATE0 (eco permanente) | P1A2B | nenhuma |
| 182 | `dtc_fabricante__sem_cabecalho` | Código específico do fabricante — Clone sem ATH1 (sem cabeçalhos) | P1A2B | nenhuma |
| 183 | `dtc_fabricante__can29` | Código específico do fabricante — CAN 29 bits | P1A2B | nenhuma |
| 184 | `dtc_fabricante__iso9141` | Código específico do fabricante — ISO 9141-2 (legado) | P1A2B | nenhuma |
| 185 | `pendente_permanente__clone_v15` | DTC pendente e permanente — Clone ELM327 v1.5 (BT SPP) | P0128, P0420 | nenhuma |
| 186 | `pendente_permanente__elm_v14b` | DTC pendente e permanente — ELM327 v1.4b completo | P0128, P0420 | nenhuma |
| 187 | `pendente_permanente__fragmentado_ble` | DTC pendente e permanente — Respostas fragmentadas (BLE) | P0128, P0420 | nenhuma |
| 188 | `pendente_permanente__latencia_alta` | DTC pendente e permanente — Latência alta (Bluetooth congestionado) | P0128, P0420 | nenhuma |
| 189 | `pendente_permanente__sem_ate0` | DTC pendente e permanente — Firmware sem ATE0 (eco permanente) | P0128, P0420 | nenhuma |
| 190 | `pendente_permanente__sem_cabecalho` | DTC pendente e permanente — Clone sem ATH1 (sem cabeçalhos) | P0128, P0420 | nenhuma |
| 191 | `pendente_permanente__can29` | DTC pendente e permanente — CAN 29 bits | P0128, P0420 | nenhuma |
| 192 | `pendente_permanente__iso9141` | DTC pendente e permanente — ISO 9141-2 (legado) | P0128, P0420 | nenhuma |
| 193 | `mil_sem_dtc__clone_v15` | MIL acesa sem DTC na ECU do motor — Clone ELM327 v1.5 (BT SPP) | — | nenhuma |
| 194 | `mil_sem_dtc__elm_v14b` | MIL acesa sem DTC na ECU do motor — ELM327 v1.4b completo | — | nenhuma |
| 195 | `mil_sem_dtc__fragmentado_ble` | MIL acesa sem DTC na ECU do motor — Respostas fragmentadas (BLE) | — | nenhuma |
| 196 | `mil_sem_dtc__latencia_alta` | MIL acesa sem DTC na ECU do motor — Latência alta (Bluetooth congestionado) | — | nenhuma |
| 197 | `mil_sem_dtc__sem_ate0` | MIL acesa sem DTC na ECU do motor — Firmware sem ATE0 (eco permanente) | — | nenhuma |
| 198 | `mil_sem_dtc__sem_cabecalho` | MIL acesa sem DTC na ECU do motor — Clone sem ATH1 (sem cabeçalhos) | — | nenhuma |
| 199 | `mil_sem_dtc__can29` | MIL acesa sem DTC na ECU do motor — CAN 29 bits | — | nenhuma |
| 200 | `mil_sem_dtc__iso9141` | MIL acesa sem DTC na ECU do motor — ISO 9141-2 (legado) | — | nenhuma |
| 201 | `comm__sem_veiculo` | Ignição desligada / veículo não responde | — | comunicação: sem_resposta_do_veiculo |
| 202 | `comm__bus_init_error` | Erro de inicialização do barramento | — | comunicação: sem_resposta_do_veiculo |
| 203 | `comm__can_error` | CAN ERROR (conector mal encaixado) | — | comunicação: sem_resposta_do_veiculo |
| 204 | `comm__desconexao_meio` | Desconexão durante a leitura | — | comunicação: interrompida/desconectado |
| 205 | `comm__desconexao_inicio` | Desconexão logo após ATZ | — | comunicação: desconectado/sem_resposta_do_veiculo |
| 206 | `comm__adaptador_mudo` | Adaptador não responde (pareado, firmware travado) | — | comunicação: sem_resposta_do_veiculo |
| 207 | `comm__timeout_modo06` | Timeout em comando específico | — | comunicação: estabelecida |
| 208 | `comm__tensao_baixa` | Bateria descarregada (10,9 V) | — | comunicação: estabelecida |
| 209 | `comm__isotp_incompleto` | Mensagem ISO-TP incompleta (VIN) | — | comunicação: estabelecida |
| 210 | `comm__lixo_serial` | Ruído na linha serial | — | comunicação: estabelecida |
| 211 | `comm__sem_atrv` | Clone sem ATRV | — | comunicação: estabelecida |
| 212 | `comm__versao_falsa` | Clone declara v2.1 mas não suporta ATIGN | — | comunicação: estabelecida |

Total: 212 cenários
