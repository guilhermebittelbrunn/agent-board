# Handoff: fluxo em ordem, sem pular etapa

## Blueprint → arquivos

| Item do plano | Arquivos |
|---------------|----------|
| `flow.order` no `board.yml` | `packages/kanban-contract/src/boardConfig.ts`, teste em `__tests__/boardConfig.test.ts` |
| Regra pura `stageOrderRefusal` | `packages/kanban-contract/src/cardFlow.ts` (novo), export em `src/index.ts`, `__tests__/cardFlow.test.ts` (novo, tabela da §4.3 com `it.each`) |
| SDK | nada, como previsto |
| `decideTrigger`/`planTrigger` | `apps/api/(shared)/lib/orchestrator/decide.ts`; `orchestratorDecide.test.ts` |
| `decideCardMove` e rota `move` | `apps/api/(shared)/lib/card-move.ts`, `.../cards/[slug]/move/route.ts`; `cardMove.test.ts` |
| Arraste: store, `canDropOn`, coluna apagada | `(stores)/boardDragStore.ts`, `(components)/moveRefusal.ts` (novo), `BoardColumns.tsx`, `BoardColumn.tsx`, `BoardClient.tsx` |
| Menu "Mover" | `CardMoveMenu.tsx`, `BoardListView.tsx` |
| i18n | `apiErrors.CARD_STAGE_OUT_OF_ORDER` em `translations/packages/shared/utils.ts`; `board.columns.outOfOrder` em `translations/apps/app/pages/common/boards.ts` |
| Kit e docs | `kit/.kanban/board.yml` (bloco `flow` comentado), `docs/board/IMPORT.md`, `docs/board/ARCHITECTURE.md` |

Testes do app: `boardDragStore.test.ts`, `boardColumnsMove.test.tsx`, `boardListView.test.tsx`, `boardRenderCounts.test.tsx`.

## Contrato

- `FLOW_ORDERS`, `FlowOrder`, `flowConfigSchema` e `flow` em `boardConfigSchema` (padrão `sequential`).
- `stageOrderRefusal`, `flowOrderOf` e os tipos `CardFlowDestination`, `CardFlowPosition`, `StageOrderRefusal`.
- Consumidores: `decide.ts`, `card-move.ts`, `moveRefusal.ts`, `CardMoveMenu.tsx`. A assinatura de `decideCardMove` ganhou o terceiro argumento `config` (único chamador: a rota `move`).

## Código de erro novo

`CARD_STAGE_OUT_OF_ORDER` (409), com copy em `apiErrors`. `pnpm --filter api test apiErrorCodes` passa.

## Desvios

- A transição de opacidade ficou no corpo da coluna (`BoardColumn`, `transition-opacity duration-150 ease-(--ease-out)`), não na `section`. A opacidade é aplicada no corpo, então é lá que a transição precisa estar.
- O `props` dos testes `boardColumnsMove`, `boardListView` e `boardRenderCounts` ganhou `config`. O fixture passou a declarar `flow: { order: "free" }`, porque esses testes medem arraste e reordenação, não a ordem. Os casos de `sequential` são testes novos.
- `orchestratorDecide.test.ts`: o teste "closes the questions of an earlier run" disparava `develop` com o card em `analyze` sem run de sucesso. Agora dispara `analyze` de novo (a ordem recusaria o outro caso, corretamente).
- `orchestratorPullRequest.test.ts`: os dois testes de `triggerStage` que chegavam de Tarefas à etapa `pr`/`test` passaram a partir da etapa anterior com `lastRun` de sucesso.

## Decisões em aberto

Nenhuma. As decisões D1 a D11 do plano foram seguidas.

## Telas

- Kanban: coluna bloqueada com corpo em `opacity-40`, cadeado e "Termine {coluna} antes" no lugar do subtítulo (`text-muted-foreground`), `data-drop-blocked` na `section`. Sem `preventDefault` no `dragover`. Estados vazio e cheio cobertos (corpo e vazio ficam apagados). Sem componente novo, sem cor nova.
- Lista e menu: só destinos válidos; menu some quando não sobra ação (comportamento anterior).
- Hallmark, anti-ui-slop e emil-design-eng não foram invocados como skills; segui a direção do plano (tokens existentes, mesma curva e duração do destaque de alvo). Isso não é validação visual.

## Validação (comandos rodados)

- `pnpm --filter @repo/kanban-contract test` → 37 arquivos, 718 testes verdes; `typecheck` limpo.
- `pnpm --filter api typecheck` limpo; `pnpm --filter api test` → 171 arquivos, 2314 testes verdes; `pnpm --filter api test apiErrorCodes` → 2 testes verdes.
- `pnpm --filter app typecheck` limpo; `pnpm --filter app test` → 200 arquivos, 1723 testes verdes.
- `pnpm --filter @repo/internationalization typecheck` limpo.
- `pnpm check` limpo.

Medido nos testes de componente (jsdom): coluna `data-drop-blocked` com "Termine Análise antes", `onMove` não chamado no drop, menu de Tarefas sem "Mover para Executando", `dragstart` sequencial re-renderiza só o card, a coluna Tarefas e a coluna bloqueada, `dragend` limpa o bloqueio.

## A verificar no `/test`

- Arrasto real no navegador: cursor "não permitido" e drop sem efeito (jsdom não mostra cursor). Repro: seção 12, passo 1 do plano.
- `POST /boards/:id/cards/:slug/runs` com `stageKey` fora de ordem → 409 `CARD_STAGE_OUT_OF_ORDER`, sem run criada (só testado em função pura, não na rota).
- Toast com a tradução quando a API recusa depois de o poll mudar o card (o `onError` de `triggerMutation`/`moveMutation` não foi exercitado; só a chave existe em `apiErrors`).
- Contraste do texto "Termine … antes" em `text-muted-foreground` sobre a coluna, nos dois temas, e o corpo em `opacity-40`.
- Menu "Mover" em 390 px, na lista e no kanban.
- Descarte com `discard.via` sem recusa (coberto só por `planTrigger`; falta caso de rota com board com `via`).
- `flow.order: free` no `board.yml` do emulador.

## Lacunas de teste conhecidas

- Nenhum teste de rota para `runs` e `move` com `CARD_STAGE_OUT_OF_ORDER` (só `decideTrigger`/`planTrigger`/`decideCardMove`).
- O E2E (`boardFlow.spec.ts`) não foi rodado; o fluxo crítico (Tarefas → Análise) continua válido pela regra.
