---
slug: flow-metrics
title: Números do fluxo para medir os gates
task: -
spec: flow-metrics
branch: feat/flow-metrics
epic: -
updated: 2026-12-07 16:26
---

# Pipeline: números do fluxo para medir os gates

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-07 15:10 | analyze/plan.md | Página Números por board (7 ou 30 dias, papel `view`): chegada a Aguardando PR, concluídas, intervenções e dias sem intervenção, respostas e aprovações à parte, falhas por etapa e motivo, novas tentativas e tempo médio; cálculo puro em `@repo/kanban-contract`, `GET /boards/:id/metrics` sob demanda com teto por consulta, três índices compostos (`run`, `cardEvent`, `card`) e nada gravado |
| develop | done    | 2026-12-07 15:51 | develop/handoff.md | Contrato, SDK, rota `GET /boards/:id/metrics`, página Números, i18n, índices e docs; teste de emulador pendente (sem JDK 21) |
| review  | done    | 2026-12-07 16:05 | review/review.md | Sem bloqueante; chegada à PR deixa de contar `retry`/`usage_limit`/`rerun`/`answer`, formatter de data único, rótulo sem etapa de PR e vazio corrigidos; gates estáticos limpos |
| test    | done    | 2026-12-07 16:26 | test/report.md | Sem defeito; consultas provadas no emulador (4 testes novos), números conferidos no app (light, dark, 390 px, viewer, 404); estados carregando/vazio/erro e board sem etapa de PR sem prova visual |
| observe | pending | -                | -               | - (opcional)     |

## Notas
- As duas perguntas de produto foram respondidas no board em 2026-12-05, com a opção recomendada: aprovar etapa, aprovar spec e descartar spec contam à parte, fora das intervenções; ciclo iniciado à mão conta como intervenção, e pausar ou retomar disparos não conta. O plano já reflete as respostas.
- Quando a `cycle-schedule` for entregue, o ciclo agendado precisa de um campo que o separe do manual, senão passa a contar como intervenção.
- Publicar em produção os índices `run (boardId, finishedAt desc)`, `cardEvent (boardId, type, createdAt desc)` e `card (boardId, lane, movedAt desc)` (entra em `docs/PRE-PRODUCTION.md` no `/develop`).
