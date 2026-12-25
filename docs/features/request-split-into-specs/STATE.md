---
slug: request-split-into-specs
title: Dividir um pedido grande em várias tarefas ligadas
task: -
spec: request-split-into-specs
branch: feat/request-split-into-specs
epic: -
updated: 2026-12-24 12:54
---

# Pipeline: dividir um pedido grande em várias tarefas ligadas

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-24 11:34 | analyze/plan.md | Campo `split` no `complete_stage` (2 a 6 partes) guardado no card; estado `split` no rascunho; `POST .../split` cria os rascunhos e leva o original a Descartados numa transação só; `depends_on` com slugs finais conferido pela API; painel de partes no app; kit 10 |
| develop | done    | 2026-12-24 11:50 | develop/handoff.md | Blueprint implementado (contrato, SDK, API, app, i18n, kit 10, docs); lint, typecheck, testes e emulador passam; sem smoke com o app de pé |
| review  | done    | 2026-12-24 12:09 | review/review.md | Nada bloqueante; oito achados, sete corrigidos (foco depois de criar, aviso anunciado, texto longo em 390 px, dependência repetida, textos); lint e typecheck passam |
| test    | done    | 2026-12-24 12:54 | test/report.md  | 19 critérios passaram e CA18 ficou 🔒 (julgamento do agente real); pilha, suítes e e2e passam; três achados visuais baixos |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Plano feito em modo board, sem perguntas: as 19 decisões estão na seção 13 do plano, com a regra usada.
- A API precisa ir ao ar antes do kit 10 (seção 10.6 do plano).
- O julgamento do agente sobre quando dividir só se confere com um `claude -p` real (seção 8.1 do plano).
