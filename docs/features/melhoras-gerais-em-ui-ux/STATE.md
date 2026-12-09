---
slug: melhoras-gerais-em-ui-ux
title: Lista de runners mais enxuta, com o board de cada um, e descarte das tarefas com status fora do fluxo
task: -
spec: melhoras-gerais-em-ui-ux
branch: feat/melhoras-gerais-em-ui-ux
epic: -
updated: 2026-12-09 03:21
---

# Pipeline: Lista de runners mais enxuta e descarte das tarefas com status fora do fluxo

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-09 02:35 | analyze/plan.md | `boardName` em `RunnerCurrentRunDTO` lido com um `listByIds` em `GET /runners`; lista de runners sem cabeçalho quando há runner online, sem linha de versão e com um selo por board; Descartar e "Descartar todas" em "Status fora do fluxo", pelo diálogo de hoje com motivo inicial e lote card a card no cliente com relatório parcial |
| develop | done    | 2026-12-09 03:05 | develop/handoff.md | `boardName` via `listByIds` em `GET /runners`; lista de runners sem cabeçalho, sem versão e com selo de board; Descartar e "Descartar todas" em Status fora do fluxo, lote card a card no cliente; typecheck, `pnpm check` e testes de app e api passando |
| review  | done    | 2026-12-09 02:55 | review/review.md | Sem bloqueante; corrigidos o rótulo acessível de "Descartar todas" (rótulo no nome) e o plural dos anúncios do lote; `GET /runners` só expõe nome de board em que a pessoa disparou a execução; typecheck e `pnpm check` limpos |
| test    | done    | 2026-12-09 03:21 | test/report.md | Sem defeito: runners (selo, sem cabeçalho, sem versão) e descarte por linha e em lote medidos no app em claro, escuro e mobile; suíte da raiz verde (app 1743, api 2320, emulador 197) |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Análise em modo board, dentro de um ciclo, sem perguntas: a spec já trazia as decisões de produto. As
  decisões técnicas e as de produto tomadas pela escada do ciclo estão na seção 11 do plano.
- Sem rota nova, código de erro, índice, regra do Firestore ou variável de ambiente.
