---
slug: pr-review-turn
title: Revisão da PR aparece no card e muda de quem é a vez
task: -
spec: pr-review-turn
branch: feat/pr-review-turn
epic: -
updated: 2026-12-24 09:15
---

# Pipeline: revisão da PR aparece no card e muda de quem é a vez

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-24 06:39 | analyze/plan.md | `cardTurn` passa a olhar `reviewsSummary` e o próximo passo ganha o motivo `review`; selo na linha da PR e na Lista; `reviewId` guardado para barrar entrega repetida ou atrasada; evento e aviso `pr_reviewed` com id da review, sem o autor, sem bot e sem push; confirmação do merge nomeia quem pediu mudanças |
| develop | done    | 2026-12-24 07:06 | develop/handoff.md | selo, vez da pessoa, evento e aviso `pr_reviewed` e confirmação do merge implementados; um desvio na guarda de review atrasada; gates verdes, sem smoke no navegador |
| review  | done    | 2026-12-24 07:23 | review/review.md | sem bloqueante; corrigidos o aviso de review já substituída e a dispensa por id; dois riscos de entrega fora de ordem ou com falha aceitos |
| test    | done    | 2026-12-24 09:15 | test/report.md  | 15 critérios verificados, 2 dependem do GitHub real ou de duas versões publicadas; nenhum defeito alto, 2 achados médios de interface; 3 testes novos |
| observe | done    | 2026-12-24 09:15 | observacao.md | resumo para QA, PO e CTO; aviso de infra do GitHub App (evento `Pull request review`) e ordem de publicação |

## Notas

- Spec aprovada no board; o arquivo passou de `proposed` a `in-progress`.
- Plano feito em modo board, dentro de um ciclo, sem perguntas: as 14 decisões estão na seção 11 do plano.
- A documentação do GitHub não foi lida (sem permissão de acesso à web). Os campos do payload da review estão marcados
  como não conferidos na seção 1.3 do plano.
- Infra pendente, já registrada em `docs/PRE-PRODUCTION.md:120` e na T4 do backlog: evento `Pull request review` assinado
  no GitHub App.
