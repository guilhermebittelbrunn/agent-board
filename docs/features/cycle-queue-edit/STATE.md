---
slug: cycle-queue-edit
title: Tirar e reordenar tarefas de um ciclo em andamento
task: -
spec: cycle-queue-edit
branch: feat/cycle-queue-edit
epic: -
updated: 2026-12-24 06:30
---

# Pipeline: tirar e reordenar tarefas de um ciclo em andamento

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-24 05:06 | analyze/plan.md | Estado `removed` com `removedBy` no item; `POST …/cycles/:cycleId/queue` (`move` com a vizinha vista em `over`, ou `remove`) na mesma transação do avanço; `queueChanges` no documento do ciclo para a atividade; coluna "Fila" com três botões; `cycleBusySlugs` e `keptCycleItems` nos contadores e nos três lugares de ocupado |
| develop | done    | 2026-12-24 05:31 | develop/handoff.md | Slice completo (contrato, SDK, rota `queue`, coluna "Fila", i18n); `turbo run lint typecheck test test:emulator` 28/28 com JDK 21; tela ainda não vista em browser |
| review  | done    | 2026-12-24 05:45 | review/review.md | Sem bloqueante; três correções no app (aviso de dependentes na descrição do diálogo, foco ao cancelar, selo longo no celular); 13 itens para o `/test` |
| test    | done    | 2026-12-24 06:15 | test/report.md  | Sem defeito; 16 critérios passam; `pnpm test` e e2e (25) verdes; fluxo visto no Chromium em claro, escuro e 390 px |
| observe | done    | 2026-12-24 06:30 | observacao.md   | Texto para o card: tirar e subir/descer tarefas pendentes num ciclo ativo; aviso ao CTO sobre ordem de publicação e rollback |

## Notas

- Análise em modo board dentro de um ciclo, sem perguntas. As 14 decisões estão na seção 12 do plano; D2, D3, D8, D12 e
  D13 são de produto.
- Sem env, índice nem regra nova. A API vai ao ar antes do app (seção 11).
- Rollback da API com um ciclo ativo que tenha tarefa tirada pode reiniciar essa tarefa (seção 13).
