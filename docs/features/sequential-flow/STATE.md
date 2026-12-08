---
slug: sequential-flow
title: Fluxo em ordem, sem pular etapa
task: -
spec: sequential-flow
branch: feat/sequential-flow
epic: -
updated: 2026-12-08 11:58
---

# Pipeline: Fluxo em ordem, sem pular etapa

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-08 10:05 | analyze/plan.md | `flow.order` (`sequential` por padrão) no `board.yml`, regra pura `stageOrderRefusal` no contrato, `CARD_STAGE_OUT_OF_ORDER` (409) nas entradas de pessoa (`runs` e `move`), colunas apagadas com o motivo durante o arraste e menu "Mover" só com destinos válidos; descarte, ciclo e gatilhos de PR fora da regra |
| develop | done    | 2026-12-08 11:24 | develop/handoff.md | `flow.order` e `stageOrderRefusal` no contrato, 409 `CARD_STAGE_OUT_OF_ORDER` em `runs` e `move`, coluna apagada com motivo e menu só com destinos válidos; typecheck, `pnpm check` e testes verdes |
| review  | done    | 2026-12-08 11:32 | review/review.md | Sem bloqueante; copy de `CARD_STAGE_OUT_OF_ORDER` corrigida para todos os casos e motivo da coluna bloqueada truncado; gates estáticos limpos |
| test    | done    | 2026-12-08 12:10 | test/report.md | Sem defeito de código; 15 critérios aprovados (4 com ressalva 🔒); teste de emulador desatualizado corrigido; `pnpm test` da raiz só não fecha por Firestore alheio na 8080 |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Análise feita em modo board, sem perguntas: as duas perguntas da spec já vieram decididas na aprovação
  (padrão `sequential` para todo board, retrocesso livre). As decisões técnicas estão na seção 11 do plano.
- Sem índice, regra do Firestore, variável de ambiente ou `KIT_VERSION` novos. O idea-lab não precisa
  declarar `flow.order: free`, porque a `card-discard` já entregou o `discard.via`.
