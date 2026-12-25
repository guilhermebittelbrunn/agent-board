---
slug: unattended-board-clock
title: O board segue andando sem ninguém com ele aberto
task: -
spec: unattended-board-clock
branch: feat/unattended-board-clock
epic: -
updated: 2026-12-25 04:26
---

# Pipeline: o board segue andando sem ninguém com ele aberto

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-25 03:24 | analyze/plan.md | `claim` e heartbeat movem, em `after()`, os boards com execução ativa em que o dono do runner é membro; trava de 1 min em `clockMovedAt` somando telas e runners; varredura no cron de agendas; runner ocioso passa de 2 para 3 leituras por consulta |
| develop | done    | 2026-12-25 03:40 | develop/handoff.md | Relógio movido por `claim`, heartbeat e cron, com trava de 1 min; unitários e emulador (224) verdes; `pnpm e2e` e smoke ficam para o `/test` |
| review  | done    | 2026-12-25 03:46 | review/review.md | Sem bloqueio; corrigido o ritmo do relógio (pela leitura do código, andaria a cada 120 s com heartbeat de 30 s) e a documentação de leituras; 8 itens para medir no `/test` |
| test    | done    | 2026-12-25 04:24 | test/report.md | Sem defeito; 2793 testes na `api`, 224 no emulador e e2e 25/25; runner perdido, fila, trava e cron provados por HTTP no emulador com runners simulados; 2.160 leituras/dia por runner ocioso |
| observe | done    | 2026-12-25 04:26 | observacao.md   | Board anda com a máquina do dono ligada (no máximo 1 min); nuvem recebe atualização diária; CTO confere leituras no Firebase após o deploy |

## Notas

- Plano feito em modo board, dentro de um ciclo, sem perguntas: as 11 decisões estão na seção 12 do plano, com a regra
  usada. A D5 é de produto: com a trava, a tela pode mostrar um prazo vencido até cerca de 75 s depois, contra 15 s hoje.
- O teto de 2 leituras por consulta ociosa já estava todo usado pelo `claim`. O plano o ultrapassa em 1 leitura, feita
  depois da resposta (720 por dia por runner), e explica por quê na seção 3.1.
- Sem índice, variável de ambiente ou regra nova para publicar.
