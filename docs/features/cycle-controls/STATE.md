---
slug: cycle-controls
title: Ciclo, pausar, revisar decisões e avisar dependências
task: -
spec: cycle-controls
branch: feat/cycle-controls
epic: -
updated: 2026-12-05 17:51
---

# Pipeline: ciclo, pausar, revisar decisões e avisar dependências

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-05 17:51 | analyze/plan.md | Status `paused` com a próxima etapa segurada na fila (`board.pausedCycleId` lido em `promote`); Concordo/Mudar gravados no `report`, volta à etapa mais cedo no fim do ciclo via evento `answer` e `trigger: "answer"`; `complete_stage.infraPending`; `spec.dependsOn` no card e aviso em Novo ciclo; trava do ciclo mantida até a spec viva terminar com `onFailure: stop` |
| develop | pending | -                | -               | -                |
| review  | pending | -                | -               | -                |
| test    | pending | -                | -               | -                |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Análise em modo board, sem perguntas interativas: 15 decisões técnicas na seção 12 do plano e 3 perguntas de
  produto na seção 14, com a recomendação já aplicada.
- As duas perguntas em aberto da spec seguiram a recomendação dela: o próximo ciclo espera a spec viva, e "Mudar"
  aplica no fim do ciclo.
- A `board-dispatch-pause` já está em `main`; a pausa do ciclo soma uma opção em `pickPromotions`, sem conflito.
- Sem env nova, índice novo nem mudança em `firestore.rules`. A regra do modo board muda (§2.1) e precisa chegar aos
  repositórios importados pelo kit.
