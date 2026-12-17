---
slug: boards-waiting-overview
title: Meus boards mostra o que espera você em cada board
task: -
spec: boards-waiting-overview
branch: feat/boards-waiting-overview
epic: -
updated: 2026-12-14 15:45
---

# Pipeline: Meus boards mostra o que espera você em cada board

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-14 15:06 | analyze/plan.md | `GET /boards/waiting` sob `requireSessionApi`, filtrado pelo papel efetivo gravado no membro; três `count()` por board só com igualdade (sem índice composto); baldes disjuntos pelo `state` (Aguardando PR só `idle`, falha na etapa da PR conta em falha); selos no `BoardCard` com texto acessível no singular e no plural |
| develop | done    | 2026-12-14 15:20 | develop/handoff.md | `GET /boards/waiting` + `countWaiting`, selos no `BoardCard`, hook com `staleTime: 0` e refetch no foco; testes da API e do app verdes, sem smoke |
| review  | done    | 2026-12-14 15:24 | review/review.md | Sem bloqueante; filtro com `canViewBoard` e nome de coluna longo truncado no selo; 9 itens para o `/test` medir |
| test    | done    | 2026-12-14 15:42 | test/report.md | 8 de 9 itens do review confirmados no navegador (1 🔒 índice em produção); testes verdes (api 2453, app 1878); 2 testes novos; 14 de 15 critérios aprovados; sem defeito |
| observe | done    | 2026-12-14 15:45 | observacao.md | Observação final no formato do card; única pendência: conferir em produção as contagens |

## Notas

- Análise em modo board, dentro de um ciclo, sem perguntas. As 12 decisões estão na seção 11 do plano; D3, D4, D5, D7 e D10 mudam o que a pessoa vê e valem conferência.
- Sem pendência de infraestrutura. Fica um risco: o emulador não cobra índice, então só a produção confirma que as contagens dispensam índice composto (R2 do plano).
