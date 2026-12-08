# Handoff do develop: card-discard

Plano: `analyze/plan.md`. Branch `feat/card-discard`, nada commitado.

## Blueprint para arquivos

**`packages/kanban-contract`**
- `src/boardLanes.ts`, `src/run.ts`, `src/cardEvent.ts`: raia `discarded`, gatilho `discard`, eventos `discarded` e `reopened`.
- `src/cardState.ts`: outcome `discarded`, `resolveDiscard` (plano §10.1), `TransitionResult.discard`, `discarding` na entrada.
- `src/boardConfig.ts`, `src/boardConfigIssues.ts`: bloco `discard { byAgent, via }`, regra `discard_via_invalid`, `findDiscardStage`.
- `src/cardDiscard.ts` (novo): tipos, schemas do corpo, `cardDiscardRefusal`, `cardReopenRefusal`, `reopenPlacement`, `discardReasonFromSummary`.
- `src/pullRequest.ts`: `resolvePullRequestClosure` devolve `discarded` para card com descarte pendente.
- `src/agentResults.ts`: `card.discard` e `run.trigger` no `AgentCardView`.
- `src/kit.ts`: `KIT_VERSION = 5`.

**`kit/` e `.kanban/`**: bullet de `discarded` em `kit/.claude/rules/board-mode.md`, bloco `# discard:` comentado em `kit/.kanban/board.yml`, `kit-version` 5 (kit e raiz). `.claude/rules/board-mode.md` deste repo foi atualizado pelo `apply.mjs`.

**`packages/sdk`**: `CardDTO.discard`, `DiscardCardRequest`, `ReopenCardRequest`, eventos `discarded`/`reopened`, `toLane` de notificação como `CardLane`, ações `boardCard.discard` e `boardCard.reopen`.

**`apps/api`**
- Mappers: `card.mapper.ts` (`discard`, `discardDocument`), `card-event.mapper.ts` (`reason`, `via`, `target`).
- Repositórios: `card.repository.ts` (`discard`, `reopen`, `finishDiscard`, transacionais), `run.repository.ts` (`applyCompletion` grava o descarte).
- `lib/card-discard.ts`, `card-discard-rules.ts`, `card-discard-events.ts` (novos), `card-order.ts`, `card-move.ts`.
- Orquestrador: `decide.ts` (`planTrigger` com gatilho `discard`, `planDiscardCompletion`), `orchestrator.ts` (`triggerStage`, `completeRun`, `settlePullRequest`, `recordCompletionDiscard`), `fake-executor.ts`.
- Contrato dos agentes: `agent-tools.ts`, `agent-card-view.ts`, `mcp.ts`.
- `validation/card.schema.ts`: `parseDiscardCard`, `parseReopenCard`.
- Rotas novas: `boards/[id]/cards/[slug]/discard/route.ts` e `reopen/route.ts`, ambas com `requireBoardApi("trigger")`.

**`packages/internationalization`**: `apiErrors` (abaixo), `lanes.discarded` em notificações e blocos `board.columns`, `board.discardDialog`, `board.reopenDialog`, `board.card`, `cardDetail.discard`, `cardDetail.timeline`, `outcome.discarded` e `issues.discardViaInvalid` em `boards.ts`.

**`apps/app`** (base `app/[locale]/(authenticated)/(common)/(pages)/boards/`)
- Hooks e validação: `(hooks)/useBoardCardCrud.tsx` (`discardMutation`, `reopenMutation`), `(validations)/discardCardFormSchema.ts`.
- Componentes novos: `DiscardedColumn`, `DiscardCardDialog`, `ReopenCardDialog`, `CardDiscardBanner`, `useCardDiscardDialogs`.
- Alterados: `groupCardsByColumn`, `BoardColumn`, `BoardColumns`, `BoardListView`, `BoardCardItem`, `CardMoveMenu` (`cardMenuAccess`, itens Descartar e Reabrir), `CardEventItem`, `groupCardEvents`, `CardTimeline`, `boardColumnTitle`, `emptyHintOf`, `boardSearchItems`, `boardConfigIssueMessage`, `(pages)/[id]/BoardClient.tsx`, `(pages)/[id]/cards/[slug]/CardDetailClient.tsx`.

**Docs e e2e**: `docs/board/CONTRACT.md`, `ARCHITECTURE.md`, `SCREENS.md`; `FakeOutcome` ganhou `discarded` em `apps/e2e/support/fakeExecutor.ts`.

## Contrato e consumidores

- `CardDTO.discard` e a raia `discarded` chegam a API, app e notificações. `AgentCardView` ganha `card.discard` e `run.trigger`, lidos pelo runner e pelos agentes.
- `STAGE_OUTCOMES` e `RUN_TRIGGERS` cresceram: quem faz `switch` exaustivo nesses tipos já foi ajustado (o typecheck dos cinco workspaces passa).
- O `board.yml` aceita `discard`. Repositórios importados precisam do kit 5.

## Códigos de erro novos

`AGENT_DISCARD_NOT_ALLOWED`, `CARD_ALREADY_DISCARDED`, `CARD_NOT_DISCARDED`, `CARD_NOT_DISCARDABLE`, `CARD_HAS_OPEN_PULL_REQUEST`. Os cinco estão em `apiErrors` (`translations/packages/shared/utils.ts`) e o teste `apiErrorCodesTranslated` passa.

## Decisões tomadas sem pergunta

- Eventos de descarte e reabertura usam `appendAgentEvent`, não `appendPersonAction`, porque ação de pessoa expira (regra: padrão do repo, menor impacto).
- A coluna Descartados aparece sempre, vazia ou não, depois de Concluído, recolhida por padrão e só na tela (regra: spec).
- `hasCardOnBoard` não mudou: card descartado conta como card no quadro (menor impacto).
- Run de descoberta ou auditoria que reporta `discarded` vira `failed` e a ferramenta responde 403 `AGENT_DISCARD_NOT_ALLOWED` (padrão do repo: recusar sem rodar de novo).
- Quando uma transição de descarte é planejada, o seguimento de comentário de PR é pulado.
- A reabertura oferece só Tarefas quando a etapa de origem saiu do `board.yml`, com aviso no diálogo.
- Refatorei seis funções que passaram do limite de complexidade do Biome em vez de silenciá-las (não há `biome-ignore` no repo): `planTrigger`, `planCompletion`, `completeRun`, `callAgentTool`, `cardEventDocument`, `applyCompletion`, mais `BoardClient`, `ListCardRow`, `headline` e a refinação de `boardConfig`.

## Desvios do plano

- Não há `reopenCardFormSchema`: o diálogo de reabrir só tem um radio com valor padrão, então não há o que validar.
- `CompletionPlan.card.discard` é tipado como `CardDiscard` e convertido por `discardDocument` na hora de gravar, em vez de carregar `CardDiscardDocument`.
- A linha do tempo mostra a chave da etapa (`event.via`, `event.stageKey`) no lugar do nome da coluna, porque `CardEventItem` não recebe o config. O banner do card usa o nome da coluna.

## Validação (comandos rodados)

- `pnpm --filter <ws> typecheck` para `app`, `api`, `@repo/kanban-contract`, `@repo/sdk`, `@repo/internationalization`: zero erros de TS em todos.
- `pnpm check`: saiu 0 depois dos ajustes de complexidade.
- Testes: kanban-contract 677 em 35 arquivos; sdk 16 em 3; internationalization 33 em 4; api 2273 em 168 (inclui `apiErrorCodesTranslated` e o novo `cardDiscardRoutes.test.ts`); app 1669 em 195.
- Testes novos ou ampliados: `cardDiscard.test.ts`, `cardState`, `boardConfig`, `boardConfigIssues`, `pullRequest`, `agentContract`, `kitSync` (digest do kit 5) no contrato; `cardDiscardRoutes` e ampliações de `cardSync`, `cardMove`, `cardMapper`, `cardEventMapper`, `orchestratorDecide`, `orchestratorPullRequest`, `agentToolsRoutes` na API; `discardCardFormSchema.test.ts` e a coluna Descartados em `groupCardsByColumn.test.ts` no app. As colunas esperadas em `boardListView` e `boardRenderCounts` ganharam Descartados.

## A verificar no /test

Nada abaixo foi medido nem visto na tela; nenhum servidor subiu.

- Coluna Descartados recolhida e aberta, diálogos Descartar e Reabrir, banner do motivo no card: claro, escuro e celular. Repro: descartar um card de Tarefas pelo menu "⋯" e abrir a página dele.
- Foco volta ao botão certo ao abrir e recolher a coluna; Esc fecha os diálogos.
- Fluxo sem `discard.via`: card vai direto a Descartados. Fluxo com `via`: card fica na etapa com "Descartando", e o merge (ou a PR fechada sem merge, com o aviso `notRecorded`) o leva a Descartados. Precisa do GitHub falso do emulador (`feat/qa-pr-merged`, `feat/qa-pr-closed`).
- Descarte pelo agente com o executor falso (`FakeOutcome` `discarded`), com e sem `byAgent`.
- Papel `viewer` não vê Descartar nem Reabrir, e a API responde 403 (`curl` com cookie de viewer nas duas rotas).
- `get_card` expõe `card.discard` e `run.trigger` numa run de gatilho `discard`.
- Na página de detalhe de um card descartado, conferir se algum controle de execução (próximo passo, rodar etapa) ainda aparece: não olhei `CardRunRow` e `CardNextStep` para esse caso.
- Reabrir para a etapa de origem e para Tarefas: `retries` e `reworkLoops` zerados, card parado.

## Lacunas de teste conhecidas

- A recusa de `discarded` em run de descoberta e de auditoria não tem teste.
- Nenhum teste com emulador: consulta real das transações de `discard`, `reopen` e `finishDiscard` roda só contra o repositório falso.
- Sem teste de componente para `DiscardedColumn`, os diálogos e o banner.

## Pendências

- O repositório idea-lab precisa aplicar o kit 5 e declarar `discard: { byAgent: true, via: graduate }` no `board.yml` para usar o descarte pelo agente. É trabalho fora deste repo.
