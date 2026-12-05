---
slug: runner-parallel-slots
title: Um runner roda mais de uma etapa ao mesmo tempo
task: -
spec: runner-parallel-slots
branch: feat/runner-parallel-slots
epic: -
updated: 2026-12-03 22:11
---

# Pipeline: um runner roda mais de uma etapa ao mesmo tempo

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-03 19:47 | analyze/plan.md | `--slots 1..4` no `start` e no `service install`; `claim` conta runs ativos em `currentRunIds` na transação; limpeza de sobras respeita as runs vivas do processo; ocupação em "Minhas credenciais"; ciclo "Até 2" conta vagas |
| develop | done    | 2026-12-03 21:44 | develop/handoff.md | `--slots` no runner (laço de vagas, espera por branch, log por run), `claim` por `currentRunIds`, UI de ocupação e ciclo por vagas; emulador e ponta a ponta ficam para o `/test` |
| review  | done    | 2026-12-03 21:52 | review/review.md | Sem bloqueante; duas correções no runner (run viva fora da limpeza de sobras mesmo sem pid file, run aceita no Ctrl+C sai antes de clonar); gates estáticos limpos; nove itens para medir no `/test` |
| test    | done    | 2026-12-03 22:11 | test/report.md | Suítes e `pnpm test` da raiz passam (runner 349, api 2025 + emulador 189, app 1506); runner real com `--slots 2` e UI medidos; 4 testes novos; copy do passo 6 das credenciais corrigida |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Plano feito em modo board, sem ninguém no teclado. As decisões técnicas estão em "Decisões tomadas sem você".
- 2026-12-03: as duas perguntas de produto foram respondidas no board, ambas pela recomendação (linha de ocupação
  só com mais de 1 vaga; `--slots` aparece só numa frase da intro do registro). Estão em "Respostas do board" no
  plano, que não precisou mudar o blueprint. Próximo passo: `/develop`.
