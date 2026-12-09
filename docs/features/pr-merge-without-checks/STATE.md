---
slug: pr-merge-without-checks
title: Merge pelo board em repositório sem CI
task: -
spec: pr-merge-without-checks
branch: feat/pr-merge-without-checks
epic: -
updated: 2026-12-09 00:52
---

# Pipeline: Merge pelo board em repositório sem CI

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-09 00:34 | analyze/plan.md | `stages[].pullRequest.requireChecks` (padrão `true`) no contrato; com `false`, PR sem check na cabeça mergeia; a mesma regra na rota, no botão e no "Sua vez"; "Sem checks" no bloco Checks; branch `feat/qa-pr-no-checks` no GitHub falso para o QA |
| develop | done    | 2026-12-09 00:45 | develop/handoff.md | `requireChecks` no contrato, rota, botão, "Sua vez" e bloco Checks; branch `feat/qa-pr-no-checks` no GitHub falso; kit e docs; testes de contrato, API e app |
| review  | done    | 2026-12-09 00:52 | review/review.md | Sem achado bloqueante nem correção; regra igual na rota, no botão e no "Sua vez", padrão `true` preservado; seis itens para o `/test` medir |
| test    | pending | -                | -               | -                |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Análise feita em modo board, dentro de um ciclo, sem perguntas. A pergunta da spec veio decidida (opção
  no bloco `pullRequest` da etapa). As decisões técnicas estão na seção 12 do plano.
- Sem índice, regra do Firestore, variável de ambiente ou `KIT_VERSION` novos.
