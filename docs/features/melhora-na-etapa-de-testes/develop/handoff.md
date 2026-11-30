# Handoff do develop: etapa de testes com portas próprias e nova tentativa automática

Nada foi commitado. Tudo está no working tree da branch `feat/melhora-na-etapa-de-testes`.

## Blueprint → arquivos

1. **kanban-contract (regras de transição)**: `packages/kanban-contract/src/boardConfig.ts`
   (`limits.maxStageRetries`, 0 a 3, padrão 1), `cardState.ts` (`retries` na posição, `retryable`,
   `canRetryStage`, helper `afterFailure`), `run.ts` (`turn_limit`, trigger `retry`, `isRetryableFailure`).
   Testes: `__tests__/cardState.test.ts`, `run.test.ts`, `boardConfig.test.ts`.
2. **kanban-contract (`runnerExit`)**: `src/agentContract.ts`; teste em `__tests__/agentContract.test.ts`.
3. **sdk**: `packages/sdk/src/types/board/card.ts` (`CardDTO.retries`).
4. **api (orquestrador)**: `(shared)/lib/orchestrator/decide.ts` (`planCompletion` recebe `endReason`,
   repete etapa normal e etapa `spec`; `planTrigger` zera `retries`; helpers `planSpecCompletion`,
   `planUnknownStage`, `planCommentFollowUp`), `orchestrator.ts` (evento da tentativa; PR só em
   `transition`), `retry-events.ts` (novo), `repositories/run.repository.ts` (`FinishResult` com `lane` e
   `retries`), `mappers/card.mapper.ts`, `lib/card-sync.ts`, `lib/spec-draft.ts`. Testes:
   `orchestratorDecide.test.ts`, `orchestratorRetry.test.ts` (novo), `cardMapper.test.ts`.
5. **api (`runnerExit`)**: `(shared)/lib/agent-contract/agent-tools.ts`; teste em `agentToolsRoutes.test.ts`.
6. **api (emuladores)**: `scripts/emulator-tests.mjs` (`resolveFirebaseConfigPath`, `--config`),
   `vitest.emulator.config.mts`; teste em `__tests__/emulatorTestRun.test.ts`.
7. **runner**: `src/run-job.ts` manda `runnerExit` no `complete_stage` de falha; teste em
   `__tests__/runJob.test.ts`.
8. **app**: `boards/(components)/CardRunControls.tsx` (selo), `cardRunReason.ts` (`turn_limit`, com helper
   `failureReason`), `BoardRulesSummary.tsx`. Testes em `apps/app/__tests__/cardRunActions.test.tsx`; fixtures
   de `CardDTO` ganharam `retries: 0`.
9. **i18n**: `packages/internationalization/translations/apps/app/pages/common/boards.ts`
   (`stageRetries`, `stageRetriesValue`, `retryAttempt`, `runReason.turnLimit`).
10. **e2e (comando)**: `apps/e2e/scripts/stack.ts`, `stackPorts.ts`, `stackConfig.ts` (novos),
    `tsconfig.json` (`allowImportingTsExtensions`), `package.json` (`stack`). Testes: `__tests__/stackPorts.test.ts`,
    `stackConfig.test.ts`.
11. **e2e (suíte)**: `support/urls.ts` (hosts do config gerado), `support/stackEnv.ts` (opção `emulators`,
    imports com extensão), `playwright.config.ts`; teste em `__tests__/stackEnv.test.ts`.
12. **raiz**: `package.json` (`stack:up`, `stack:down`, `stack:run`), `.gitignore`.
13. **docs/.claude**: `.claude/agents/analista-qa.md`, `.claude/commands/test.md`, `docs/review-checklist.md`.
14. **kit**: `kit/commands/test.md` e o espelho `.claude/commands/test.md` (linha "Nunca reutilize uma porta
    ocupada"), `.kanban/board.yml`, `kit/.kanban/board.yml`.
15. **docs**: `docs/SETUP.md`, `docs/board/ARCHITECTURE.md`, `CONTRACT.md`, `IMPORT.md`.

## Contrato

`CardDTO.retries` (novo, obrigatório) é lido por `apps/app` e `toCardDTO`. `CardPosition.retries` obriga todo
chamador de `resolveTransition` a passar o campo. `complete_stage` ganha `runnerExit` opcional. Nenhuma rota,
action ou `error.code` novo; `apiErrors` não mudou.

## Decisões tomadas sem você

- `stack:up` também roda o seed dos emuladores (`apps/api/scripts/seed-emulator.mjs`, o mesmo do
  `global.setup.ts`) depois de o Auth responder, senão o login no emulador não funciona. Falha do seed conta
  como falha de boot (serviço `seed`). Regra: `least_impact`.
- `stack:run` grava o config em `firebase.test-stack.run-<pid>.json`, não em `firebase.test-stack.json`, para
  não pisar na pilha que um `stack:up` do mesmo worktree está usando. O `.gitignore` usa
  `/firebase.test-stack*.json`.
- `stack:run` executa o comando no diretório de onde o `pnpm` foi chamado (`INIT_CWD`), não em `apps/e2e`.
- Emuladores sobem por `pnpm exec firebase emulators:start ...`; o PID registrado é o do `pnpm`, e o
  `SIGINT` vai para o grupo inteiro.
- `EMULATOR_UI_URL` virou `string | null` (nulo no config gerado, que desliga a UI). Ninguém a usava.
- Trava de porta sem `owner.json` com mais de 30 s é tratada como abandonada (crash entre `mkdir` e a
  escrita do dono).
- `stack:up` nas mensagens do CLI usa português, como o texto do plano.
- Refatoração de `planCompletion` em helpers e de `cardRunReason` em `failureReason`, só para caber no limite
  de complexidade do Biome.

## Desvios do plano

- Nenhum teste de `applyCompletion` conferindo `activeRuns: 0` na nova tentativa: o único teste desse trecho é
  de emulador (`orchestratorRuns.emulator.test.ts`), que não rodei. Ver lacunas.
- O teste do selo vive em `cardRunActions.test.tsx` (já cobria `CardRunControls`).

## Validação (comandos e números)

- `pnpm --filter <pkg> typecheck` para kanban-contract, sdk, api, app, runner, e2e, internationalization: sem erro.
- `pnpm check`: `Checked 998 files ... No fixes applied`, sem erro.
- `pnpm --filter <pkg> test`: kanban-contract 293, api 1332, app 826, runner 94, e2e 39 testes verdes.
- `pnpm --filter api test apiErrorCodes`: 2 testes verdes.
- Smoke curto do `stack.ts`: `pnpm stack:down` sem estado → "não havia pilha", código 0;
  `pnpm stack:run echo ok` e `pnpm stack:run -- sh -c '...'` imprimem as portas e o caminho do config, e o
  config e as travas somem no fim; `TEST_STACK_PORT_RANGE=41000-41003` → código 1 com a mensagem que cita a
  variável; faixa `41000-41009` entregou `E2E_APP_PORT`/`E2E_API_PORT` dentro dela.

## A verificar no /test

Nada abaixo foi medido por mim.

1. `pnpm stack:up` de verdade: emuladores, API e app respondem nas portas impressas, CORS aceita o app,
   login com conta do seed funciona. Instrumento: saída do comando, `.test-stack/state.json`, `curl`.
2. Duas pilhas ao mesmo tempo (dois worktrees): portas disjuntas; `stack:down` de uma não derruba a outra
   (`lsof -iTCP -sTCP:LISTEN -P`).
3. Com `pnpm dev` em 3000/3002 em outro checkout, `stack:up` sobe em outras portas e `stack:down` não toca nelas.
   Risco do plano: Next 16 pode recusar um segundo `next dev` na mesma pasta.
4. Porta tomada depois da escolha e faixa toda ocupada: troca de porta, depois saída 1 com mensagem que
   nomeia o serviço e o log.
5. `stack:down`: o `SIGINT` via `pnpm exec firebase` derruba o Java dos emuladores; as 8 portas fecham.
6. `pnpm stack:run pnpm test` e `pnpm stack:run pnpm e2e` verdes com as portas fixas ocupadas; `firebase
   emulators:exec --config` aceita o config gerado. Sem a variável, `pnpm emulators`, `pnpm e2e` e
   `test:emulator` seguem nas portas de hoje (suíte de emulador exige JDK 21).
7. Nova tentativa no board com executor `fake`: falha → volta para a fila com "Tentativa 2 de 2" na linha do
   tempo; segunda falha deixa `failed`; `timeout` não repete.
8. Selo "Tentativa N de M" e motivo de limite de turnos em light, dark e 390 px.
9. Memória com duas pilhas juntas.

## Lacunas de teste conhecidas

- `applyCompletion` com nova tentativa (`activeRuns: 0`, revisão do board subindo) só se prova no emulador.
- `stack.ts` (boot, derrubada, sinais) não tem teste automatizado; só `stackPorts` e `stackConfig`.
- O mapeamento `runnerExit: "turn_limit"` → `endReason` de ponta a ponta (runner → API) não tem teste de
  integração; há teste do runner (campo enviado) e da rota (campo traduzido).
