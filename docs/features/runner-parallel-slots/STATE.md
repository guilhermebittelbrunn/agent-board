---
slug: runner-parallel-slots
title: Um runner roda mais de uma etapa ao mesmo tempo
task: -
spec: runner-parallel-slots
branch: feat/runner-parallel-slots
epic: -
updated: 2026-12-03 20:35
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

- Plano feito em modo board, sem ninguém no teclado. As decisões técnicas estão em "Decisões tomadas sem você".
- 2026-12-03: as duas perguntas de produto foram respondidas no board, ambas pela recomendação (linha de ocupação
  só com mais de 1 vaga; `--slots` aparece só numa frase da intro do registro). Estão em "Respostas do board" no
  plano, que não precisou mudar o blueprint. Próximo passo: `/develop`.
