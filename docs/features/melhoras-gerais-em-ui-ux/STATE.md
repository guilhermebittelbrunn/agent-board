---
slug: melhoras-gerais-em-ui-ux
title: Lista de runners mais enxuta, com o board de cada um, e descarte das tarefas com status fora do fluxo
task: -
spec: melhoras-gerais-em-ui-ux
branch: feat/melhoras-gerais-em-ui-ux
epic: -
updated: 2026-12-09 03:05
---

# Pipeline: Lista de runners mais enxuta e descarte das tarefas com status fora do fluxo

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-09 02:35 | analyze/plan.md | `boardName` em `RunnerCurrentRunDTO` lido com um `listByIds` em `GET /runners`; lista de runners sem cabeçalho quando há runner online, sem linha de versão e com um selo por board; Descartar e "Descartar todas" em "Status fora do fluxo", pelo diálogo de hoje com motivo inicial e lote card a card no cliente com relatório parcial |
| develop | done    | 2026-12-09 03:05 | develop/handoff.md | `boardName` via `listByIds` em `GET /runners`; lista de runners sem cabeçalho, sem versão e com selo de board; Descartar e "Descartar todas" em Status fora do fluxo, lote card a card no cliente; typecheck, `pnpm check` e testes de app e api passando |
| review  | pending | -                | -               | -                |
| test    | pending | -                | -               | -                |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Análise em modo board, dentro de um ciclo, sem perguntas: a spec já trazia as decisões de produto. As
  decisões técnicas e as de produto tomadas pela escada do ciclo estão na seção 11 do plano.
- Sem rota nova, código de erro, índice, regra do Firestore ou variável de ambiente.
