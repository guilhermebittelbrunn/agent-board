---
slug: board-health-view
title: Cards parados e saúde do board numa lista só
task: -
spec: board-health-view
branch: feat/board-health-view
epic: -
updated: 2026-12-23 01:59
---

# Pipeline: Cards parados e saúde do board numa lista só

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-23 01:12 | analyze/plan.md | Seção "Cards sem movimento" na página Números: `stalledCards` no contrato calcula o último movimento sem usar `updatedAt`; só Rascunhos e etapas, agrupados por estado; limite de 1, 3, 7 ou 14 dias em `?stalled=`; sem API, SDK nem índice |
| develop | done    | 2026-12-23 01:15 | develop/handoff.md | Seção "Cards sem movimento" no contrato, no app e no dicionário; typecheck, `pnpm check` e testes passam; tela não conferida no navegador |
| review  | done    | 2026-12-23 01:27 | review/review.md | Sem bloqueante; execução que nenhum runner pegou passou de "Rodando" para "Na fila"; typecheck, `pnpm check` e `apiErrorCodes` passam; 7 itens a medir no `/test` |
| test    | done    | 2026-12-23 01:56 | test/report.md  | Aprovado no navegador e nos testes; um defeito médio (título espremido com nome de coluna muito longo a 640 px) e um baixo (período se perde em cliques seguidos); 2 critérios sem verificação completa |
| observe | done    | 2026-12-23 01:59 | observacao.md   | Observação para o card: página Números ganha "Cards sem movimento" com limite de 1 a 14 dias; aviso de layout do título em telas de 640 px |

## Notas

- Análise em modo board, dentro de um ciclo, sem perguntas. As 12 decisões estão na seção 11 do plano; D1, D2, D3, D4, D8, D9, D10 e D11 mudam o que a pessoa vê e valem conferência.
- O plano cita `arquivo:linha` de `origin/main` em `e793f5d9`. A base já entrou na branch (`3c846570`), sem mudança de código.
- Sem pendência de infraestrutura.
