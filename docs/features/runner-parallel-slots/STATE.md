---
slug: runner-parallel-slots
title: Um runner roda mais de uma etapa ao mesmo tempo
task: -
spec: runner-parallel-slots
branch: feat/runner-parallel-slots
epic: -
updated: 2026-12-03 19:47
---

# Pipeline: um runner roda mais de uma etapa ao mesmo tempo

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-03 19:47 | analyze/plan.md | `--slots 1..4` no `start` e no `service install`; `claim` conta runs ativos em `currentRunIds` na transação; limpeza de sobras respeita as runs vivas do processo; ocupação em "Minhas credenciais"; ciclo "Até 2" conta vagas |
| develop | pending | -                | -               | -                |
| review  | pending | -                | -               | -                |
| test    | pending | -                | -               | -                |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Plano feito em modo board, sem ninguém no teclado. Duas perguntas de produto ficaram em "Perguntas em aberto" do
  plano, cada uma com a recomendação que o blueprint já segue; as decisões técnicas estão em "Decisões tomadas sem
  você".
