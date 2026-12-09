---
slug: discard-pr-copy
title: Textos da PR de um card em descarte
task: -
spec: discard-pr-copy
branch: feat/discard-pr-copy
epic: -
updated: 2026-12-09 02:40
---

# Pipeline: Textos da PR de um card em descarte

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-09 02:10 | analyze/plan.md | Com `isDiscarding(card)`, o próximo passo (`nextStepOf`), a nota do painel e a confirmação do merge (`CardPullRequest`) usam três chaves novas com sufixo `Discard` que dizem Descartados; selo "PR aberta" inalterado; testes de unidade e componente nos arquivos de hoje |
| develop | done    | 2026-12-09 02:20 | develop/handoff.md | Três textos da PR dizem Descartados com `isDiscarding(card)`; 5 testes novos; check, typecheck e testes verdes |
| review  | done    | 2026-12-09 02:30 | review/review.md | Sem achado bloqueante: `isDiscarding` equivale a `discard?.pending`, `discard: null` volta aos textos de hoje; typecheck e check limpos; três nits mantidos |
| test    | done    | 2026-12-09 02:40 | test/report.md  | Testes e gates verdes (app 1730, root 14/14); 2 testes novos; copy confirmada por teste; validação visual não executada (card em descarte com PR não montável local), layout/temas 🔒 |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Análise feita em modo board, dentro de um ciclo, sem perguntas. As decisões estão na seção 11 do plano.
- A spec aponta o primeiro texto para `CardTurnBadge.tsx:123`, mas o texto com Concluído é o
  `cardDetail.nextStep.pullRequestOpen`, mostrado pelo `nextStepOf.ts`. O selo diz só "PR aberta" e fica
  fora do corte (decisão D1).
- Sem índice, regra do Firestore, variável de ambiente ou mudança na API e no SDK.
