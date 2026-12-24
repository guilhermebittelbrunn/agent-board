---
slug: cycle-queue-edit
title: Tirar e reordenar tarefas de um ciclo em andamento
task: -
spec: cycle-queue-edit
branch: feat/cycle-queue-edit
epic: -
updated: 2026-12-24 05:06
---

# Pipeline: tirar e reordenar tarefas de um ciclo em andamento

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-24 05:06 | analyze/plan.md | Estado `removed` com `removedBy` no item; `POST …/cycles/:cycleId/queue` (`move` com a vizinha vista em `over`, ou `remove`) na mesma transação do avanço; `queueChanges` no documento do ciclo para a atividade; coluna "Fila" com três botões; `cycleBusySlugs` e `keptCycleItems` nos contadores e nos três lugares de ocupado |
| develop | pending | -                | -               | -                |
| review  | pending | -                | -               | -                |
| test    | pending | -                | -               | -                |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Análise em modo board dentro de um ciclo, sem perguntas. As 14 decisões estão na seção 12 do plano; D2, D3, D8, D12 e
  D13 são de produto.
- Sem env, índice nem regra nova. A API vai ao ar antes do app (seção 11).
- Rollback da API com um ciclo ativo que tenha tarefa tirada pode reiniciar essa tarefa (seção 13).
