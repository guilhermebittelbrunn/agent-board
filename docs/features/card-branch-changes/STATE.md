---
slug: card-branch-changes
title: Arquivos alterados da branch no detalhe do card
task: -
spec: card-branch-changes
branch: feat/card-branch-changes
epic: -
updated: 2026-12-11 12:47
---

# Pipeline — Arquivos alterados da branch no detalhe do card

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-10 17:17 | analyze/plan.md | Rota `GET .../cards/{slug}/branch-changes` sob `view`, cache em `cardBranchChanges/{cardId}` pela sha da cabeça (com PR) ou por ETag (sem PR), PR mergeada lida pela própria PR, seção "Mudanças" recolhida no detalhe; nenhum `error.code` novo |
| develop | done    | 2026-12-11 08:33 | develop/handoff.md | Rota `branch-changes`, cache `cardBranchChanges`, cliente GitHub (compare, arquivos e totais da PR), seção "Mudanças" recolhida e textos pt-br; sem `error.code` novo |
| review  | done    | 2026-12-11 08:47 | review/review.md | Sem bloqueante; corrigida a sha gravada com PR (o cache não acertava acima de 250 commits nem no emulador), whitelist no mapper e `h2` no gatilho da seção |
| test    | done    | 2026-12-11 12:44 | test/report.md | 18 critérios (17 verificados, 1 🔒 GitHub real); testes api 2411, app 1813, root 14/14 via stack:run; 4 testes novos; 8 itens do review verificados no emulador (7 confirmados, 1 em parte, GitHub real 🔒); sem defeito de código |
| observe | done    | 2026-12-11 12:47 | observacao.md   | Seção de fechamento para QA/PO/CTO: o que era, a seção "Mudanças" no detalhe do card e o aviso de 3 pontos a medir com GitHub real |

## Notas

- Sem PR, o board não conhece a sha da cabeça (não recebe webhook de `push`). A segunda abertura de um card sem PR faz
  uma requisição condicional que o GitHub responde com 304, fora da cota primária; com PR, não faz nenhuma. Decisão D1
  do plano.
- A validação com GitHub real (ETag/304, âncora `#diff-`, compare por nome de branch com barra) não é observável no
  emulador e fica como 🔒 no `/test`.
