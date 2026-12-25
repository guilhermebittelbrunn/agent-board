---
slug: delivery-revert
title: Reverter uma entrega direto do card concluído
task: -
spec: delivery-revert
branch: feat/delivery-revert
epic: -
updated: 2026-12-24 03:25
---

# Pipeline: reverter uma entrega direto do card concluído

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-24 00:24 | analyze/plan.md | Mapa `deliveryRevert` no card com a PR de revert em formato `CardPullRequest`; mutation `revertPullRequest`; rotas `pull-request/revert`, `/merge` e `/sync`; webhook desviado antes dos efeitos da etapa de PR; sync e suspeitas ignoram card revertido; painel "PR de revert", selo "Revertida" e marca em Números do fluxo |
| develop | done    | 2026-12-24 01:00 | develop/handoff.md | Blueprint implementado; `turbo lint typecheck test` e `pnpm check` verdes; contrato GraphQL, GitHub real e telas a verificar no `/test` |
| review  | done    | 2026-12-24 01:15 | review/review.md | Nenhum bloqueante; 3 correções (leitura atrasada reabria revert mergeado, limite de tempo da mutation, linha vazia no aviso da base); 11 itens a medir no `/test` |
| test    | done    | 2026-12-24 03:01 | test/report.md  | Aprovado sem bloqueante; `pnpm test` e e2e verdes; fluxo percorrido no emulador; GitHub real não verificado; 1 achado médio de foco no diálogo |
| observe | done    | 2026-12-24 03:25 | observacao.md   | Resumo de entrega para o card: revert pelo board, selo Revertida, pendência do GitHub App em aberto |

## Notas

- Plano feito em modo board, dentro de um ciclo, sem perguntas: as 18 decisões estão na seção 11 do plano, com a regra
  usada.
- A documentação do GitHub não foi lida, porque o acesso à web foi recusado neste ambiente. O `/develop` começa
  conferindo o input e o payload de `revertPullRequest` (seção 1.1).
- Permissões do App, erro de conflito, nome da branch e PR com `.github/workflows/` só se provam com GitHub real
  (seção 8).
- O `/develop` também não conseguiu conferir: o repo não tem o schema GraphQL do GitHub instalado. O item está no
  handoff, em "A verificar no `/test`".
