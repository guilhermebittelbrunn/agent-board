---
slug: cycle-controls
title: Ciclo, pausar, revisar decisões e avisar dependências
task: -
spec: cycle-controls
branch: feat/cycle-controls
epic: -
updated: 2026-12-07 14:58
---

# Pipeline: ciclo, pausar, revisar decisões e avisar dependências

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-05 17:51 | analyze/plan.md | Status `paused` com a próxima etapa segurada na fila (`board.pausedCycleId` lido em `promote`); Concordo/Mudar gravados no `report`, volta à etapa mais cedo no fim do ciclo via evento `answer` e `trigger: "answer"`; `complete_stage.infraPending`; `spec.dependsOn` no card e aviso em Novo ciclo; trava do ciclo mantida até a spec viva terminar com `onFailure: stop` |
| develop | done    | 2026-12-07 10:50 | develop/handoff.md | Pausa de ciclo, revisão de decisões (Concordo/Mudar), `infraPending`, aviso de dependência e trava do ciclo implementados; typecheck, lint e testes verdes, emulador rodado direto no Firestore existente |
| review  | done    | 2026-12-07 10:53 | review/review.md | Sem bloqueante; corrigidos o código de retomar ciclo na fila (`CYCLE_NOT_STARTED`) e o texto "volta agora" do diálogo de Mudar, que passa a seguir `holdsCycleLock`; gates estáticos verdes |
| test    | done    | 2026-12-07 14:58 | test/report.md | Pausar, retomar, parar, Concordo/Mudar, infraPending e aviso de dependência medidos no app (claro, escuro, 390 px); `pnpm test` da raiz verde (app 1546, api 2093, emulador 192); 13 testes novos; sem defeito de código |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Análise em modo board, sem perguntas interativas: 15 decisões técnicas na seção 12 do plano e 3 perguntas de
  produto na seção 14, com a recomendação já aplicada.
- As duas perguntas em aberto da spec seguiram a recomendação dela: o próximo ciclo espera a spec viva, e "Mudar"
  aplica no fim do ciclo.
- A `board-dispatch-pause` já está em `main`; a pausa do ciclo soma uma opção em `pickPromotions`, sem conflito.
- Sem env nova, índice novo nem mudança em `firestore.rules`. A regra do modo board muda (§2.1) e precisa chegar aos
  repositórios importados pelo kit.
