# Handoff do develop: escolher onde a etapa roda

Cinco fatias do plano implementadas, todas no working tree, sem commit. Ordem seguida: contrato, SDK, API, app, i18n.

## Blueprint para arquivos

**Fatia 0, A60 (run local espera vaga)**
- `apps/api/(shared)/lib/runner/runner-claim.ts`: `runnersAllBusy`, `findUnclaimed(runs, now, waitsForSlot)`, `claimDeadline`.
- `apps/api/(shared)/repositories/runner.repository.ts`: o `claimNext` empurra `deadlineAt` e `tokenExpiresAt` pelo tempo de espera.
- `apps/api/(shared)/lib/orchestrator/orchestrator.ts` e `executor-choice.ts`: `endRunsWithoutRunner` deixa de encerrar a run cujo dono tem todos os runners capazes online e cheios (`ownersWaitingForSlot`).

**Fatia 1, contrato**
- `packages/kanban-contract/src/requestedExecutor.ts` (novo): `REQUESTED_EXECUTORS`, `requestedExecutorSchema`. Separado de `cycle.ts` para evitar import circular.
- `src/executorChoice.ts` (novo): `stageExecutorOptions`, `showsExecutorPicker`, `inheritedExecutor`, `cycleStageKeys`, `planCycleExecutors`, `plannedExecutor`.
- `src/credential.ts`: recusa `choice_unavailable` e `chooseRequestedExecutor`.
- `src/cycle.ts`, `src/discovery.ts`, `src/run.ts` (`StageDispatch.discoveryId`), `src/scheduledTask.ts` (descoberta manda o id em `cardId`), `src/index.ts`.
- SDK: `types/board/{run,cycle,discovery,cardEvent,executorOptions}.ts`, `actions/boardExecutorOptions/action.ts`, `client/index.ts`.

**Fatias 2 a 4, API**
- `lib/orchestrator/`: `executor-mode.ts`, `executor-refusal.ts` (novo, recusa para 409), `executor-choice.ts` (`executorContextFor`, `executorOptionsFor`, `chooseExecutorFor` com `requested` dentro de `scope`), `decide.ts` (herança), `orchestrator.ts` (promoção), `cycle.ts` (plano gravado).
- `repositories/run.repository.ts` (`cyclePlanOf`), `cycle.repository.ts`; mappers `run`, `cycle`, `discovery`, `card-event`; `lib/discovery/discovery-start.ts`, `lib/activity-log.ts`, `validation/run.schema.ts`.
- Rotas: `cards/[slug]/runs/route.ts` (aceita `requestedExecutor`, 409 na recusa), `boards/[id]/discoveries/route.ts`, `boards/[id]/executor-options/route.ts` (nova, guard `trigger`).

**App**
- `boards/(hooks)/useFindBoardExecutorOptions.tsx` (novo), `useBoardCardCrud.tsx`, `shared/lib/queryKeys.ts`.
- `boards/(components)/`: `executorChoiceOptions.ts`, `cycleExecutorState.ts` e `CycleExecutorPlan.tsx` (novos); `TriggerStageDialog.tsx`, `StageRunDialogs.tsx` (no 409 o diálogo fica aberto, a escolha volta a Automático e as opções são relidas), `cardRunLabels.ts`, `CardEventItem.tsx`, `CycleSummary.tsx`, `NewDiscoveryForm.tsx`, `DiscoveryDetailHeader.tsx`.
- `(validations)/newCycleSchema.ts`, `newDiscoverySchema.ts`; `NewCycleClient.tsx`, `CycleDetailClient.tsx`.

**i18n**
- `translations/packages/shared/utils.ts`: `RUN_EXECUTOR_CHOICE_UNAVAILABLE`.
- `translations/apps/app/pages/common/boards.ts`: `executorChoice`, `trigger.cloudExecutor`, `cycles.new.executor`, `cycles.detail.executor`, `discoveries.new.runsOnCloud`, `discoveries.detail.executor`, `cardDetail.runs.cloud/fake`, `timeline.actionsOn`. O rodapé de Novo ciclo ficou mais curto.

**Docs**: parágrafo novo em `docs/board/ACCESS.md` e linha em `docs/board/DECISIONS.md` (a pergunta "Runner padrão de cada board" saiu de "Em aberto").

## Contrato e consumidores

- `requestedExecutor` (`auto|local|cloud`) entra em `CreateCycleRequest`, `CreateDiscoveryRequest`, no disparo de etapa e no DTO de run, ciclo, descoberta e evento. Consumidores: API (rotas, mappers), app (diálogo, ciclo, descoberta, linha do tempo) e runner (só lê `executor`, que não mudou).
- `GET /boards/[id]/executor-options` é novo; `client.boardExecutorOptions` no SDK.
- `SCHEDULED_TASK_FIRE_TEXT_VERSION` continua 1: a descoberta na nuvem reusa o prompt atual, que já manda `cardId = discoveryId` e `slug ""`.

## Código de erro novo

`RUN_EXECUTOR_CHOICE_UNAVAILABLE` (409), com copy em `apiErrors`. `apiErrorCodesTranslated` passa dentro da suíte da API.

## Desvios do plano

- `requestedExecutor` foi para dentro de `scope` em `chooseExecutorFor` (regra `useMaxParams` do Biome).
- `ownersWaitingForSlot` mora em `executor-choice.ts`, não em `orchestrator.ts`: importar `runnerRepository` no orquestrador quebrava dezenas de testes que o importam em contexto de cliente. As suítes `orchestratorTick` e `discoveryRun` o mockam.
- `requestedExecutor.ts` à parte para cortar o import circular entre `cycle.ts` e `executorChoice.ts`.
- `boardCyclesRoutes.test.ts` passou a mockar `executorContextFor`, porque `cycle.ts` não chama mais `chooseExecutorFor`.

## Decisões tomadas sem você

- Opções de executor vêm de `GET /boards/[id]/executor-options`, lidas uma vez ao abrir o diálogo (recomendação do plano).
- `showsExecutorPicker` só é verdadeiro com local e nuvem possíveis; com um só, o diálogo mostra o executor sem escolha.
- Herança: `retry` e `usage_limit` mantêm a escolha; os outros gatilhos voltam a Automático. Dentro de ciclo vale o `executorPlan` gravado.
- Escolha explícita não faz fallback; a API key do board só serve ao Automático.
- Descoberta só na nuvem passa a ser permitida (antes exigia runner).
- Decisões de produto, para você revisar: nomes "Automático", "Runner local" e "Nuvem" na UI, descoberta só na nuvem, e a ausência de executor padrão por board.

## Validação

| Comando | Resultado |
|---|---|
| `pnpm check` | limpo (1375 arquivos) |
| `pnpm --filter <ws> typecheck` para `@repo/kanban-contract`, `@repo/sdk`, `api`, `app`, `@repo/internationalization` | sem erro |
| `pnpm --filter api test` | 155 arquivos, 2092 testes |
| `pnpm --filter app test` | 180 arquivos, 1533 testes |
| `pnpm --filter @repo/kanban-contract test` | 29 arquivos, 565 testes |
| `pnpm --filter @repo/sdk test` | 3 arquivos, 16 testes |
| `pnpm --filter @repo/internationalization test` | 4 arquivos, 33 testes |

`test:emulator` não rodou (sem JDK 21 nesta sessão); `orchestratorRuns.emulator.test.ts` e `runSession.emulator.test.ts` foram só ajustados para os campos novos e checados por typecheck.

## A verificar no `/test`

Nada abaixo foi medido no navegador nem no emulador.
- Seletor no `TriggerStageDialog` com emulador (executor fake faz as duas opções aparecerem): escolher Nuvem e Runner local, conferir o `requestedExecutor` na run em `GET /boards/:id/cards/:slug/runs`.
- 409 ao disparar com a escolha indisponível (derrubar o runner entre abrir e confirmar): diálogo aberto, toast com a copy de `apiErrors`.
- Novo ciclo: plano por etapa na tela de detalhe, com o texto de `no_cloud_task` quando falta tarefa agendada.
- Descoberta na nuvem: criar com "rodar na nuvem" e conferir o disparo da tarefa agendada com `cardId = discoveryId`.
- A60: com `slots: 1` e duas runs locais do mesmo dono, a segunda não encerra como `no_runner` e começa quando a primeira termina, com o prazo contado do `claim`.
- Layout do seletor em tema claro, escuro e mobile.

## Lacunas de teste conhecidas

- Sem teste de emulador para a transação do `claimNext` com o prazo movido (coberta só com Firestore falso em `runnerClaimTransaction.test.ts`).
- Sem teste de componente do `CycleExecutorPlan` isolado; ele é exercido via `cycleDetailClient.test.tsx`.
