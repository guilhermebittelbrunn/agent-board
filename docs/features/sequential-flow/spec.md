---
id: sequential-flow
title: Fluxo em ordem, sem pular etapa
status: done
value: alto
effort: M
audience: time
phase: 3
area: [packages/kanban-contract, apps/api, apps/app, packages/internationalization, kit]
depends_on: [card-discard]
contends_on: ["apps/api/(shared)/lib/orchestrator/decide.ts", "apps/api/(shared)/lib/card-move.ts", "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardColumns.tsx"]
feature: sequential-flow
updated: 2026-12-08
---

# Fluxo em ordem, sem pular etapa

> **Resumo**
> - **O quê:** o card só entra na primeira etapa a partir de Tarefas, e só passa para a etapa seguinte depois que a
>   atual terminou com sucesso. Voltar para uma etapa anterior continua livre. O board apaga as colunas que não
>   aceitam o card durante o arraste, e a API recusa o pedido fora de ordem.
> - **Por quê:** hoje dá para arrastar um card de Tarefas direto para qualquer coluna de etapa, e a etapa roda sem os
>   artefatos que pressupõe. A saída antecipada passa a ser o descarte da `card-discard`, que pode levar o card
>   à etapa de registro (`discard.via`) pulando as do meio.
> - **Status:** `in-progress` · valor alto · esforço M · time
> - **Próximo passo:** `/develop` (plano em `docs/features/sequential-flow/analyze/plan.md`)

## Problema

O `board.yml` define as etapas em ordem, e o orquestrador respeita essa ordem quando o agente termina uma etapa. A
pessoa, não: arrastar um card de Tarefas para Revisão dispara a revisão sem plano nem código, e no idea-lab dá para
mandar uma ideia de Tarefas direto para Decisão sem Triagem, Mercado e Monetização. A etapa roda, gasta runner e
limite de uso, falha ou produz um relatório sem base, e a linha do tempo do card deixa de contar a história do
trabalho.

## O que já existe no repo

- `apps/api/(shared)/lib/orchestrator/decide.ts:77`: `decideTrigger` confere se a etapa existe, se o card é
  rascunho, se está pronto e se tem branch válida. Não confere a ordem: de Tarefas, qualquer etapa vira um `drag`.
- `packages/kanban-contract/src/cardState.ts:76`: `resolveTransition` já é sequencial para o resultado do agente.
  `success` vai para a etapa seguinte (`nextStageKey`) e `needs_rework` volta para o `onRework`.
- `apps/app/.../boards/(components)/BoardColumns.tsx:59`: `canDropOn` aceita toda coluna de etapa para quem pode
  disparar.
- `apps/api/(shared)/lib/card-move.ts`: mover para Concluído é livre, de qualquer etapa sem run ativa.
- **Lacuna:** a ordem do `board.yml` vale para o orquestrador, mas não para a pessoa.

## Referências

- Colunas e gatilhos em [`docs/board/ARCHITECTURE.md`](../../board/ARCHITECTURE.md) e
  [`docs/board/DECISIONS.md`](../../board/DECISIONS.md).

## Proposta — corte de MVP

- [ ] Uma regra no `@repo/kanban-contract`, usada pela API e pelo app, diz para onde o card pode ir de onde está:
  - de Tarefas, só para a primeira etapa (ou para Concluído, para o que foi feito fora do board);
  - numa etapa, rodar a mesma de novo; seguir para a próxima só se a última run da etapa atual terminou com
    `success` (o card parado esperando aprovação, por exemplo); voltar para qualquer etapa anterior;
  - Concluído, de uma etapa, só a partir da última.
- [ ] `flow.order: sequential | free` no `board.yml`, com padrão `sequential`. `free` mantém o comportamento de
  hoje para quem precisa dele.
- [ ] A API recusa com `CARD_STAGE_OUT_OF_ORDER` (409) no `decideTrigger` e no `decideCardMove`.
- [ ] Durante o arraste, a coluna que não aceita o card fica apagada e não recebe o drop, com o motivo no
  tooltip ("Termine Triagem antes"). O menu "Mover", do celular, lista só os destinos válidos.
- [ ] O ciclo e os gatilhos de PR não mudam: o ciclo já anda em ordem, e os gatilhos rodam a etapa em que o card
  está.
- [ ] O descarte é a saída antecipada: quando a `card-discard` leva um card descartado à etapa `discard.via`,
  quem pula as etapas do meio é o board, e a regra de ordem não se aplica. A pessoa que quer tirar um card do
  meio do fluxo usa "Descartar", não o arraste.
- [ ] O `kit/.kanban/board.yml` documenta o `flow.order`.

### Fora do corte

- Etapa opcional, que se pode pular (`skippable: true` por etapa). Hoje a Simulação do idea-lab já se pula sozinha,
  dentro do próprio comando.
- Regra por papel (admin pula etapa).

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | a regra de destinos válidos e o `flow.order` no schema do `board.yml` |
| `packages/sdk` | nenhum DTO novo; os destinos válidos podem vir calculados no app a partir do card e do config |
| `apps/api` | `decideTrigger` e `decideCardMove` consultam a regra; código `CARD_STAGE_OUT_OF_ORDER` |
| `apps/app` | `canDropOn` e o menu "Mover" consultam a regra; tooltip com o motivo |
| `packages/internationalization` | texto do erro e dos tooltips |
| Infra/env | nenhuma |

## Riscos e trade-offs

- Muda o comportamento de boards existentes, inclusive deste: quem hoje arrasta uma tarefa pequena direto para
  Develop passa a ter de passar por Analyze. A saída é `flow.order: free`, e a mensagem de recusa diz por quê.
- O card que falhou na etapa N fica sem caminho para a frente até a etapa passar. É o comportamento pedido;
  "Rodar de novo" continua lá, e Descartados (`card-discard`) é a saída para quem desistiu.
- Vem depois da `card-discard`. Sem ela, a ideia reprovada do idea-lab só chega à Graduação, e à `main`, pulando
  colunas, o que esta spec proíbe; e as duas mexem nos mesmos arquivos do board e da movimentação. Se esta for
  feita antes, o idea-lab precisa declarar `flow.order: free` até a `card-discard` existir.

## Sinais de pronto

- Arrastar um card de Tarefas para a terceira coluna não dispara nada, e a coluna aparece bloqueada com o motivo.
- O mesmo pedido feito direto à API volta `CARD_STAGE_OUT_OF_ORDER`.
- Um card parado em Triagem com `success` segue para Mercado ao ser arrastado; um card com Triagem `failed`, não.
- Com `flow.order: free`, tudo funciona como hoje.
- Num board com `discard.via`, um card descartado em Triagem chega à etapa de registro sem a recusa
  `CARD_STAGE_OUT_OF_ORDER`.

## Perguntas em aberto

- Padrão `sequential` para todo board, inclusive este? — **recomendação:** sim. Este repositório também segue
  analyze → develop → review → test, e quem precisa do contrário declara `free`.
- Voltar para uma etapa anterior continua livre? — **recomendação:** sim; é o caminho para refazer.

## Entrega

Entregue na branch `feat/sequential-flow`, sem PR ainda. Corte de MVP, 7 de 7, conferido no código e no `/test`
(`test/report.md`):

- Regra pura `stageOrderRefusal` em `packages/kanban-contract/src/cardFlow.ts:90`, usada pela API e pelo app.
- `flow.order: sequential | free` no schema do `board.yml` (`packages/kanban-contract/src/boardConfig.ts:59`), padrão
  `sequential`.
- `CARD_STAGE_OUT_OF_ORDER` (409) em `decideTrigger` (`apps/api/(shared)/lib/orchestrator/decide.ts:111`) e em
  `decideCardMove` (`apps/api/(shared)/lib/card-move.ts:59`).
- Coluna apagada durante o arraste, com o motivo no tooltip (`BoardColumns.tsx`, `moveRefusal.ts`); o menu "Mover"
  lista só os destinos válidos (`CardMoveMenu.tsx:114`).
- Ciclo, gatilhos de PR e descarte ficam fora da regra.
- `kit/.kanban/board.yml` documenta o `flow.order`.

Placar do `/test`: 15 critérios, 0 ❌, 4 com ressalva 🔒 (cursor "não permitido", nome de etapa longo real, rota
`discard` com `discard.via`, `flow.order: free` pelo app). Ficam abertos o `pnpm e2e` e o `pnpm test` da raiz com a
porta 8080 livre.
