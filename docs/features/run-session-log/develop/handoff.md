# Handoff do develop: registro da sessão e aba Execuções

## Blueprint para arquivos

| Item do plano | Arquivos |
|---------------|----------|
| Contrato (`sessionLog.ts`, schemas do runner) | `packages/kanban-contract/src/sessionLog.ts` (novo), `src/index.ts`, `src/runner.ts` (`session` opcional com `.catch(undefined)` no heartbeat e no finish; `sessionSeq?` no resultado) |
| SDK | `packages/sdk/src/types/board/run.ts` (`CardRunDTO`, `RunSessionDTO`, `RunSessionEventDTO`), `packages/sdk/src/actions/boardCard/action.ts` (`listRuns`, `findRunSession`) |
| API, persistência | `apps/api/(shared)/mappers/run-session.mapper.ts` e `repositories/run-session.repository.ts` (novos), `mappers/run.mapper.ts` (`runnerName`, `toCardRunDTO`), `repositories/run.repository.ts` (`listByCard`), `repositories/runner.repository.ts` (`recordTurns`, `finishRun`, `runnerName` no claim) |
| API, rotas | `runner/runs/[runId]/heartbeat/route.ts`, `runner/runs/[runId]/finish/route.ts`, `boards/[id]/cards/[slug]/runs/route.ts` (novo `GET`), `boards/[id]/cards/[slug]/runs/[runId]/session/route.ts` (novo) |
| TTL | `firestore.indexes.json` (TTL em `runSession.expiresAt` e índice desligado em `events`) |
| Runner | `apps/runner/src/secret-mask.ts`, `src/session-log.ts` (novos), `src/activity.ts` (exporta `clip` e `toolDetail`), `src/api.ts`, `src/run-job.ts`, `scripts/stub-agent.mjs` (`STUB_SESSION=1`) |
| App | hooks `useListCardRuns` e `useFindCardRunSessionById`, componentes `CardRuns`, `RunSessionLog`, `cardRunLabels.ts`, `runSessionRefetch.ts`, `hasActiveRun.ts` (exporta `activeRunRefetchMs`), `CardDetailClient.tsx` (aba e invalidação de `cardRuns`), `shared/lib/queryKeys.ts` |
| i18n | `translations/apps/app/pages/common/boards.ts` (`cardDetail.tabs.runs` e `cardDetail.runs`), `translations/packages/shared/utils.ts` (`RUN_NOT_FOUND`) |
| Docs | `docs/board/CONTRACT.md`, `docs/board/ARCHITECTURE.md`, `docs/PRE-PRODUCTION.md`, `docs/SETUP.md` |

## Contrato e raio de impacto

- `runnerHeartbeatSchema` e `runnerFinishSchema` ganharam `session`; consumidores: rotas `heartbeat` e `finish` da API e `apps/runner/src/api.ts`.
- `RunRecord` ganhou `runnerName` (gravado no claim). Fixtures de teste da API que montam `RunRecord` foram atualizadas.
- `runnerRepository.recordTurns` mudou de assinatura: `(runner, runId, { turns, session? }, now)`, para não passar de 4 parâmetros (regra `useMaxParams` do Biome). Chamadores: a rota do heartbeat e dois testes.
- `RunDTO` não mudou.

## Código de erro novo

`RUN_NOT_FOUND` (404). Entrada em `apiErrors`; `pnpm --filter api test apiErrorCodes` passa.

## Desvios do plano

- A rota `GET .../runs` e a do registro foram testadas em `apps/api/__tests__/cardRunsRoutes.test.ts`, que já existia (testa o `POST`). Os mocks de `run.repository` e `run-session.repository` entraram lá.
- `runSessionEmptyReason`: um run `queued` com `executor: null` devolve `waiting`, e não `notSent` como o plano dizia. Sem isso, um run que ainda espera runner diria que "não enviou registro".
- As chaves `runs.loadError` e `session.loadError` do plano não existem: o erro de leitura mostra a mensagem que `handleClientError` já traduz, como a linha do tempo faz.
- Os testes de dados puros (contrato, runner e emulador) levam `biome-ignore-all lint/style/noMagicNumbers` com justificativa: os números são o próprio fixture.
- Cada evento mostra a hora (`useFormatDisplayTime`), o que o plano não pedia.

## Decisões tomadas sem você

- Texto do agente guarda quebras de linha (corte sem achatar espaços) porque a tela usa `whitespace-pre-wrap`; o detalhe de ferramenta segue o `clip` do terminal, que achata.
- O runner confirma pelo `sessionSeq` devolvido; sem `sessionSeq` confirma o último `seq` enviado.
- Um `finish` sem documento e sem eventos não cria `runSession`.

## Decisões em aberto e bloqueios

Nenhuma. O teste de emulador (`apps/api/__tests__/runSession.emulator.test.ts`) foi escrito e passa no typecheck, mas não rodou: a máquina tem JDK 17 e o emulador exige 21.

## Validação (comandos)

- `pnpm --filter <ws> typecheck` em `app`, `api`, `runner`, `@repo/sdk`, `@repo/kanban-contract`, `@repo/internationalization`: todos sem erro.
- `pnpm check`: sem erros (1261 arquivos).
- `pnpm --filter @repo/kanban-contract test`: 484 passam. `pnpm --filter runner test`: 301 passam. `pnpm --filter api test`: 1954 passam (149 arquivos, fora a suíte de emulador). `pnpm --filter app test`: 1243 passam em 142 arquivos, depois do último ajuste de lint. Essa última rodada terminou com exit 1 por um erro não tratado do vitest (`Timeout starting forks runner`), num momento em que duas cópias da suíte rodavam juntas na máquina; nenhum teste falhou. Convém rodar de novo no `/review` com a máquina livre.
- `pnpm --filter api test apiErrorCodes`: 2 passam.
- Paridade contrato/runner: `apps/runner/__tests__/runnerConstants.test.ts` compara `maskSecrets` com `maskSessionSecrets` em 14 entradas e os cinco limites.

## A verificar no `/test`

Nada abaixo foi medido; não subi app, runner nem browser.

- F1: run ativa ao vivo (`STUB_SESSION=1 STUB_HANG=1 STUB_TURNS=3`): o registro aparece em até cerca de 45 s e cresce sem recarregar. O loop de heartbeat com `ack` dentro do `runJob` só tem cobertura de unidade (`createSessionLog`) e do corpo em `api.test.ts`; falta ver o ciclo completo com a API.
- F2: segredos como `***` na tela e no documento `runSession` (ler pelo emulador).
- F3: o último evento chega depois do fim, sem recarregar.
- F4 a F9 do plano: tentativas, vazio, run `fake`, texto literal, truncado a 600 eventos, papel viewer.
- Claro, escuro e mobile (390 px) em F1, F3 e F7; acordeão pelo teclado. Nenhuma medição visual foi feita.
- Teste de emulador `runSession.emulator.test.ts` com JDK 21: leitura antes de escrita na transação e concorrência de dois heartbeats.
- TTL de 30 dias só se confere em produção (pendência em `docs/PRE-PRODUCTION.md`).
- Contagem de leituras do poll (1 por 15 s) não foi medida.

## Lacunas de teste conhecidas

- `writeSessionInTransaction` e as mudanças de `recordTurns`/`finishRun` só têm teste de emulador, que não rodou.
- `CardDetailClient.tsx` (aba nova e invalidação de `cardRuns`) não tem teste próprio.
