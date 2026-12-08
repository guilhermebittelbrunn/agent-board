---
slug: card-discard
title: Descartados, a saída do fluxo que deixa o card voltar
task: -
spec: card-discard
branch: feat/card-discard
epic: -
updated: 2026-12-08 00:15
---

# Pipeline: Descartados, a saída do fluxo que deixa o card voltar

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-07 23:18 | analyze/plan.md | Raia `discarded` e outcome `discarded` no contrato, campo `card.discard`, rotas `discard` e `reopen` com capability `trigger`, `discard.byAgent`/`discard.via` no `board.yml` com gatilho `discard` e merge (ou PR fechada) da etapa de registro levando a Descartados, coluna recolhida só da tela, eventos `discarded`/`reopened` e kit 5 |
| develop | done    | 2026-12-07 23:50 | develop/handoff.md | Raia, outcome, gatilho e eventos de descarte no contrato, rotas `discard`/`reopen`, coluna Descartados, diálogos e banner no app, kit 5; typecheck, `pnpm check` e testes verdes, visual a verificar no `/test` |
| review  | done    | 2026-12-07 23:57 | review/review.md | Sem bloqueante; três correções no working tree (descarte do agente na etapa de registro, aviso errado ao reabrir card vindo de Tarefas, anúncio com a chave da etapa); gates estáticos verdes |
| test    | done    | 2026-12-08 00:15 | test/criterios-aceite.md | Suítes verdes (app 1669, api 2275, contrato 677, i18n 33; `pnpm test` da raiz só na pilha dedicada); visual feito (claro, escuro, 390 px); via/PR/viewer/ciclo só em unitário; `test/report.md` não gravado pelo harness, relatório foi no retorno |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Análise feita dentro de um ciclo, sem perguntas. As decisões estão na seção 12 do plano; as de produto são
  D1, D8 e D16, todas pela recomendação da spec ou pelo menor impacto.
- Sem índice, regra ou variável de ambiente nova. Repositórios importados precisam do kit 5 e do bloco
  `discard` no `board.yml` para usar o descarte pelo agente.
