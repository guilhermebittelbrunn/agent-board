---
slug: flow-metrics
title: Números do fluxo para medir os gates
task: -
spec: flow-metrics
branch: feat/flow-metrics
epic: -
updated: 2026-12-05 17:52
---

# Pipeline: números do fluxo para medir os gates

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-05 17:52 | analyze/plan.md | Página Números por board (7 ou 30 dias, papel `view`): chegada a Aguardando PR, concluídas, intervenções e dias sem intervenção, respostas e aprovações à parte, falhas por etapa e motivo, novas tentativas e tempo médio; cálculo puro em `@repo/kanban-contract`, `GET /boards/:id/metrics` sob demanda com teto por consulta, três índices compostos (`run`, `cardEvent`, `card`) e nada gravado |
| develop | pending | -                | -               | -                |
| review  | pending | -                | -               | -                |
| test    | pending | -                | -               | -                |
| observe | pending | -                | -               | - (opcional)     |

## Notas
- Duas perguntas de produto em aberto no plano: se aprovações e descarte de spec contam como intervenção, e se ciclo iniciado à mão e pausa de disparos contam. O plano segue a recomendação de cada uma até haver resposta.
- Publicar em produção os índices `run (boardId, finishedAt desc)`, `cardEvent (boardId, type, createdAt desc)` e `card (boardId, lane, movedAt desc)` (entra em `docs/PRE-PRODUCTION.md` no `/develop`).
