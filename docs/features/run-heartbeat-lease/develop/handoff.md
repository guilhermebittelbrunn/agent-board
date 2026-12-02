# Handoff do develop: run-heartbeat-lease

Implementação feita dentro de um `/cycle` autônomo, sem commit. O working tree também carrega `board-e2e-flow` e a
auditoria em `specs/`, que não pertencem a esta feature. O índice não foi tocado: o único item preparado é o rename
`specs/features/board-e2e-flow.md -> docs/features/board-e2e-flow/spec.md`, que já estava lá.

## Blueprint e arquivos

| Item do plano | Arquivos |
|---------------|----------|
| 10.1 Contrato | `packages/kanban-contract/src/run.ts` (`runner_lost` em `RUN_END_REASONS` e `RETRYABLE_END_REASONS`, `RUN_HEARTBEAT_LOST_MS = 180_000`) |
| 10.2 Persistência | `apps/api/(shared)/mappers/run.mapper.ts` (`RunRecord.lastHeartbeatAt`, `null` em `newRunDocument`, `instantOrNull` no `toDTO`); `apps/api/(shared)/repositories/runner.repository.ts` (`recordTurns` grava `lastHeartbeatAt` na mesma `transaction.update`) |
| 10.3 Orquestrador | `apps/api/(shared)/lib/runner/runner-claim.ts` (`findLost`, `lastSignalOf`); `apps/api/(shared)/lib/orchestrator/orchestrator.ts` (helper `endRunsWithoutRunner`, chamado no `tick`); `apps/api/(shared)/lib/orchestrator/retry-events.ts` |
| 10.4 Rota `finish` | `apps/api/app/(routes)/runner/runs/[runId]/finish/route.ts` (sem nota no card quando `endReason === "runner_lost"`) |
| 10.5 Front | `apps/app/.../boards/(components)/cardRunReason.ts` |
| 10.6 i18n | `packages/internationalization/translations/apps/app/pages/common/boards.ts`: `board.card.runReason.runnerLost` e `discoveries.detail.failed.runner_lost`. Nada mais no arquivo mudou. |
| 10.7 Docs | `docs/board/CONTRACT.md` (item novo depois do `no_runner`); `docs/board/ARCHITECTURE.md` (motivos do fim completos e `lastHeartbeatAt` na linha da coleção `run`) |
| Testes | `packages/kanban-contract/__tests__/run.test.ts`, `apps/api/__tests__/{runnerFixtures.ts, orchestratorDecide.test.ts, runMapper.test.ts, runnerClaim.test.ts, orchestratorTick.test.ts, orchestratorRetry.test.ts, runnerRoutes.test.ts}`, `apps/app/__tests__/cardRunActions.test.tsx` |

## Contrato

`RunEndReason` ganhou `runner_lost`, e o contrato exporta `RUN_HEARTBEAT_LOST_MS`. O SDK não mudou de arquivo:
`RunDTO.endReason` e `DiscoveryDTO.endReason` usam o tipo do contrato. O único `Record<RunEndReason, …>` exaustivo
fora da API é o bloco `failed` da descoberta, lido por `DiscoveryNotices.tsx`, e ele ganhou a chave. O typecheck de
`apps/runner` passa sem mudança.

## Códigos de erro

Nenhum `error.code` novo e nenhuma entrada nova em `apiErrors`. `npx vitest run __tests__/apiErrorCodes` na `apps/api`
passou com 2 de 2 testes.

## Desvios do plano

1. **O `tick` não ganhou um segundo laço.** Com o laço do `findLost` copiado ao lado do `findUnclaimed`, o Biome
   reprovou o `tick` por `noExcessiveCognitiveComplexity` (16, máximo 15). Os dois laços viraram um helper,
   `endRunsWithoutRunner(board, runs, closed, now)`, que fecha primeiro as runs do `findUnclaimed` com `no_runner` e
   depois as do `findLost` com `runner_lost`, pulando os ids já fechados pelo prazo. O comportamento é o do plano. Os
   dois filtros são disjuntos (`runnerId === null` contra `runnerId !== null`).
2. **`RUN_HEARTBEAT_LOST_MS` é o literal `180_000`.** O blueprint 10.1 tinha `HEARTBEAT_LOST_MINUTES * 60_000`, e o
   Biome reprova o `60_000` como número mágico. A seção 3 do próprio plano já pedia o valor literal, como fazem as
   esperas de retry no mesmo arquivo.
3. **`lastSignalOf` trata `claimedAt === null` como 0** em vez do `as string` do blueprint. O `findLost` já exige
   `claimedAt !== null` antes de chamar a função, então isso só tira o cast.
4. **`recordTurns` usa early return** para run inativa, e o resultado é o mesmo do blueprint.
5. **`cardRunsRoutes.test.ts` ficou como estava.** O plano o listava como fixture, mas o objeto ali não é tipado como
   `RunRecord` e o typecheck passa sem a chave.
6. **Sem asserção nova no `orchestratorRuns.emulator.test.ts`.** O plano deixava opcional, e a serialização do
   `Timestamp` de `lastHeartbeatAt` contra o documento real fica sem teste (ver lacunas).

## Decisões em aberto

Nenhuma nova. As P1 a P7 do plano continuam como decididas. O risco operacional da seção 6 do plano (a sessão antiga
pode dar push na branch em até 30 s depois do `runner_lost`, enquanto outro runner já pegou a nova tentativa) segue
sem tratamento, para o `/review` avaliar.

## Validação

| Gate | Comando | Resultado |
|------|---------|-----------|
| Lint | `pnpm check` | 1151 arquivos, nenhum erro |
| Typecheck | `pnpm --filter {api,app,@repo/kanban-contract,@repo/internationalization,@repo/sdk,runner} typecheck` | todos sem erro |
| Testes contrato | `pnpm --filter @repo/kanban-contract test` | 392 de 392, 25 arquivos |
| Testes API | `pnpm --filter api test` | 1721 de 1721, 131 arquivos |
| Testes app | `pnpm --filter app test` | 1052 de 1052, 125 arquivos |
| Testes runner | `pnpm --filter runner test` | 117 de 117, 19 arquivos |
| Testes novos isolados | `npx vitest run` nos 5 arquivos da API com `-t "findLost\|runner_lost\|silent\|lost\|heartbeat"` | 13 passaram |
| App isolado | `npx vitest run __tests__/cardRunActions.test.tsx -t "stopped responding"` | 1 passou |

Nenhum comando usou `--force`. O `test:emulator` não rodou. Não subi app, API nem emulador, e não houve smoke.

O que os unitários provam:

- `findLost` fecha a run com 3 min + 1 ms de silêncio e mantém a de 3 min exatos.
- `findLost` ignora runs não pegas, `fake`, `cloud`, encerradas e `queued`.
- Sem `lastHeartbeatAt`, a função usa `updatedAt`, e conta a janela a partir de um `claimedAt` mais novo que o último
  sinal.
- O `tick` fecha só a run silenciosa, com `runner_lost`. Uma run silenciosa que também venceu o prazo fecha uma vez,
  com `timeout`.
- O evento de nova tentativa traz "o runner parou de responder na execução anterior."
- O `finish` de run com `runner_lost` responde 200 `{ recorded: true }` sem chamar `appendAgentEvent`.
- O mapper lê `lastHeartbeatAt` ausente como `null` e converte `Timestamp` para ISO.
- `cardRunReason` devolve `runReason.runnerLost`.

## A verificar no `/test`

- **Fechamento real depois de 3 min.** Com emulador, seed, `pnpm dev` e runner registrado: disparar uma etapa, matar o
  runner depois do claim, esperar mais de 3 min e ler o board. O esperado é a run com `outcome: failed` e
  `endReason: runner_lost`.
- **Gravação de `lastHeartbeatAt` no Firestore** como `Timestamp`, a cada heartbeat. Ler o documento `run/{id}` no
  emulador durante a etapa.
- **Copy no card.** Card `failed` com `lastRun.endReason = "runner_lost"` (`maxStageRetries` 0) mostra o texto novo em
  light, dark e mobile.
- **Nova tentativa na linha do tempo.** Com tentativas sobrando, o evento diz "Tentativa 2 de N: o runner parou de
  responder na execução anterior" e o card volta para a fila.
- **Runner que volta.** Depois do fechamento, o heartbeat responde `active: false` e a linha do tempo não ganha a nota
  de fim.
- **Descoberta local que perde o runner** mostra o texto novo em "A descoberta não terminou".
- **Run viva no deploy** (sem `lastHeartbeatAt`, `updatedAt` fresco) não fecha. Coberto em unitário; sem instrumento
  contra documento real.

## Lacunas de teste conhecidas

- Nenhum teste prova a serialização do `Timestamp` de `lastHeartbeatAt` contra o emulador. O candidato é uma asserção
  no teste existente de heartbeat em `orchestratorRuns.emulator.test.ts`.
- Nenhum teste percorre heartbeat de run fechada e `finish` em sequência; cada um é coberto isolado.
