---
slug: stage-duration-forecast
title: Previsão de duração da etapa e do ciclo
task: -
spec: stage-duration-forecast
branch: feat/stage-duration-forecast
epic: -
updated: 2026-12-20 11:38
---

# Pipeline: previsão de duração da etapa e do ciclo

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-20 10:46 | analyze/plan.md | Mediana e p80 (nearest-rank) das últimas 20 runs com sucesso por etapa, mínimo de 5, em `@repo/kanban-contract`; `GET /boards/:id/stage-estimates` (papel `view`) com uma consulta de até 200 runs no índice que já existe; faixa "costuma levar X–Y min" no diálogo de disparo e previsão de término no Andamento do ciclo em `running`, com cache de 5 min e sem índice novo |
| develop | done    | 2026-12-20 11:06 | develop/handoff.md | Contrato, SDK, rota `stage-estimates`, linha "Duração típica" no diálogo e previsão de término no ciclo, com testes e i18n; gates verdes, validação visual fica para o `/test` |
| review  | done    | 2026-12-20 11:15 | review/review.md | Nada bloqueante; corrigido o item `pending` da previsão do ciclo, que agora soma desde a primeira etapa como o orquestrador faz; gates estáticos verdes |
| test    | done    | 2026-12-20 11:50 | test/report.md  | Suítes verdes (app 2136, api 2751, contrato 944, i18n 33; `pnpm test` na pilha própria com JDK 21); faixa do diálogo e previsão do ciclo medidas no app em claro, escuro e 390 px; 503 real e papel `view` ficam sem verificação na tela |
| observe | done    | 2026-12-20 11:38 | observacao.md   | Faixa "costuma levar X–Y min" no diálogo de disparo e previsão de término no Andamento do ciclo; aviso ao CTO para publicar a consulta de execuções em produção |

## Notas

- Análise feita dentro de um ciclo do board, sem perguntas. As 14 decisões tomadas sem você estão no fim do plano, cada uma com a regra usada; as de produto (`product: true`) aparecem no board em "Para revisar".
- A estimativa vem de uma rota própria, e não de um campo na resposta do ciclo ou do board como a spec sugeria: as duas respostas têm polling, e somar até 200 leituras a cada poll estouraria o orçamento de leituras do Firestore.
- Nenhum índice novo nem env nova. A consulta usa o índice `run (boardId, finishedAt desc)`, declarado desde `flow-metrics`; a publicação dele em produção continua desmarcada em `docs/PRE-PRODUCTION.md:708` e agora também vale para esta rota. Sem ele, a rota responde 503 `STAGE_ESTIMATES_INDEX_MISSING` e a tela só esconde a faixa e a previsão.
