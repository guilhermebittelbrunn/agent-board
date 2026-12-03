---
slug: board-dispatch-pause
title: Pausar todos os disparos do board com um botão
task: -
spec: board-dispatch-pause
branch: feat/board-dispatch-pause
epic: -
updated: 2026-12-03 10:18
---

# Pipeline: pausar todos os disparos do board com um botão

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-03 10:18 | analyze/plan.md | `board.dispatchPause` (quem e quando) lido no `pick` da transação de `promote`; rotas `POST /boards/:id/pause` e `/resume` para `operator`+; parada em lote com `stopRun`; um disparo por card para comentários acumulados; faixa, botão com confirmação e selo "Board pausado" |
| develop | pending | -                | -               | -                |
| review  | pending | -                | -               | -                |
| test    | pending | -                | -               | -                |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Análise em modo board, sem perguntas: as 14 decisões técnicas estão na seção 12 do plano.
- A `usage-limit-pause` já está em `main` (PR #36) e nesta branch; não há código a conciliar, só nomes, que não colidem.
