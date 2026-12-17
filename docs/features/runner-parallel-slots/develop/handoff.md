# Handoff do develop: um runner roda mais de uma etapa ao mesmo tempo

Nada foi commitado. As mudanças estão no working tree da branch `feat/runner-parallel-slots`.

## Blueprint → arquivos

| Item | Arquivos |
|------|----------|
| Contrato: `RUNNER_MAX_SLOTS`, `RUNNER_DEFAULT_SLOTS`, `slots` no `runnerClaimSchema` | `packages/kanban-contract/src/runner.ts`, `packages/kanban-contract/__tests__/runner.test.ts` |
| SDK: `RunnerDTO.slots` e `currentRuns` (no lugar de `currentRun`) | `packages/sdk/src/types/board/runner.ts` |
| API: mapper com `currentRunIds`/`slots` e leitura do legado `currentRunId` | `apps/api/(shared)/mappers/runner.mapper.ts` |
| API: repositório, `claimNext` por vagas, `finishRun` tira só o próprio id, `activeRunIds` no lugar de `isBusy` | `apps/api/(shared)/repositories/runner.repository.ts` |
| API: `GET /runners` | `apps/api/app/(routes)/runners/route.ts` |
| API: ciclo conta vagas online | `apps/api/(shared)/lib/orchestrator/cycle.ts` |
| Testes da API | `apps/api/__tests__/runnerMapper.test.ts` (novo), `runnerClaimTransaction.test.ts`, `runnerRoutes.test.ts`, `runnersRoutes.test.ts`, `boardCyclesRoutes.test.ts`, `runnerClaim.emulator.test.ts`, `runnerLost.emulator.test.ts`, `runnerFixtures.ts` |
| Runner: limpeza de sobras respeita as runs vivas do processo | `apps/runner/src/leftovers.ts`, `apps/runner/__tests__/leftovers.test.ts` |
| Runner: laço de vagas, espera por branch, `createSlotPool`/`createClaimer` | `apps/runner/src/poll.ts`, `apps/runner/__tests__/poll.test.ts` |
| Runner: log com prefixo, `runShell` com pipe, remoção de worktree na trava, `liveRuns` | `apps/runner/src/run-job.ts`, `apps/runner/__tests__/runJob.test.ts` |
| Runner: `slots` no corpo do `claim` | `apps/runner/src/api.ts`, `apps/runner/__tests__/api.test.ts` |
| Runner: `--slots` no `start` e no `service install` | `apps/runner/src/cli.ts`, `apps/runner/src/service.ts`, `apps/runner/__tests__/cli.test.ts`, `service.test.ts`, `runnerConstants.test.ts` |
| App: disponibilidade, `onlineSlots`, navbar, credenciais, novo ciclo | `apps/app/shared/lib/runnerAvailability.ts`, `apps/app/shared/components/runners/RunnersStatus.tsx`, `boards/(components)/RunnerList.tsx`, `boards/(pages)/[id]/credentials/BoardCredentialsClient.tsx`, `boards/(pages)/[id]/cycles/new/NewCycleClient.tsx` |
| Testes do app | `apps/app/__tests__/runnerList.test.tsx`, `runnersStatus.test.tsx`, `cardNextStep.test.tsx`, `runnerListStatusIcons.test.tsx`, `newCycleClient.test.tsx` |
| i18n | `packages/internationalization/translations/apps/app/pages/common/boards.ts` (`slotsBusy` nova, `intro` e `runnersWarning` alteradas), `translations/apps/app/shared/runners.ts`, `translations/packages/shared/utils.ts` (`CYCLE_RUNNERS_UNAVAILABLE`) |
| Docs | `docs/board/CONTRACT.md`, `docs/SETUP.md` |

## Contrato e raio de impacto

- `runnerClaimSchema` ganha `slots` (inteiro de 1 a 4, opcional, vira 1). Consumidores: rota `POST /runner/claim`, `claimNext`, `claimRequest` do runner.
- `RunnerDTO.currentRun` virou `currentRuns[]` e entrou `slots`. Consumidores: `GET /runners`, `runnerAvailability`, `RunnersStatus`, `RunnerList`, `BoardCredentialsClient`, `NewCycleClient`.
- `RunnerRecord.currentRunId` virou `currentRunIds: string[]`, com `slots`. O mapper lê o campo antigo quando `currentRunIds` não existe no documento.

## Códigos de erro novos

Nenhum. Só a copy de `CYCLE_RUNNERS_UNAVAILABLE` mudou em `apiErrors`.

## Desvios do plano

1. **Código do repositório divergia do plano.** O plano foi escrito antes do merge da `main` com saúde do runner, `usageLimitedUntil` e `usage_limited`. O `claimNext` real tem `isUnavailable` (busy + saúde) e `activeUsageHold`. Mantive esses dois caminhos e troquei só a contagem de runs ativos. Por isso a seção 1.3 do plano (sem pausa por limite de uso) não vale mais; não mexi nisso.
2. **`createRunnerApi` recebe `slots` dentro de `ClaimReport`**, não como 5º argumento, porque o código real já usava um objeto `{ version, health }`. `slots` é opcional ali e vira 1.
3. **`PollOptions.slots` é opcional** (padrão 1) para não quebrar os chamadores de teste.
4. **Reescrita pontual da migração do legado no `claimNext`.** O documento antigo é regravado com `currentRunIds` uma vez, quando o campo ainda não é um array. Não uso a presença de `currentRunId` como gatilho, porque o campo antigo nunca é apagado e geraria uma escrita a cada poll.
5. **Copy**: mantive "tarefas" onde o código já dizia isso ("Duas tarefas ao mesmo tempo…"), em vez de "specs" do plano.
6. **Docs**: `docs/SETUP.md` ganhou também o aviso de que paralelo consome o limite de uso mais rápido.
7. **`poll.ts` foi dividido** em `createSlotPool` e `createClaimer` para passar a regra de complexidade do Biome; o comportamento é o do plano.

## Decisões em aberto / pendências

- Nenhuma pergunta de produto. O `service status` não mostra as vagas (fora do corte, como no plano).
- Os testes `*.emulator.test.ts` não foram executados aqui (exigem JDK 21 e emuladores). O caso novo de três `claim` simultâneos com `slots: 2` está escrito e passa no typecheck.

## Validação

| Comando | Resultado |
|---------|-----------|
| `pnpm --filter @repo/kanban-contract typecheck`, `api`, `runner`, `@repo/internationalization`, `@repo/sdk` | sem erro |
| `pnpm --filter app typecheck` | só os erros que já existem no ambiente: `zustand` não está instalado (TS2307 e TS7006 em consequência). Nenhum erro nos arquivos tocados |
| `pnpm --filter api test` | 152 arquivos, 2024 testes passando (inclui `apiErrorCodesTranslated`) |
| `pnpm --filter runner test` | 26 arquivos, 347 testes passando |
| `pnpm --filter @repo/kanban-contract test` | 28 arquivos, 517 testes passando |
| `pnpm --filter @repo/internationalization test` | 4 arquivos, 33 testes passando |
| `pnpm --filter app test` | 171 arquivos passando, 1433 testes passando; 8 arquivos falham ao importar `zustand` (módulo ausente no `node_modules`, sem relação com a mudança) |
| `npx biome check --write .` | sem erros restantes |

Afirmações de comportamento medidas pelos testes acima: `claimNext` entrega o segundo run com `slots: 2` e nada com as vagas cheias, tira run inativo da lista, mantém ocupado o documento legado e grava `slots` só quando muda (`runnerClaimTransaction.test.ts`); `slots` fora de 1..4 responde 400 (`runnerRoutes.test.ts`, `runner.test.ts`); duas vagas rodam ao mesmo tempo, a falha de uma não para a outra, o abort espera as duas, a revogação espera as vagas e a mesma branch espera a anterior (`poll.test.ts`); a limpeza de sobras poupa run do próprio pid que está no conjunto vivo (`leftovers.test.ts`); prefixo de log e saída do `install` por linha (`runJob.test.ts`); `--slots` válido e inválido, `service install --slots` e plist/unit só com `--slots` acima de 1 (`cli.test.ts`, `service.test.ts`).

## A verificar no `/test`

Nada abaixo foi medido por mim.

1. **Runner de ponta a ponta com `--slots 2`**: dois cards de specs diferentes do mesmo repositório rodam juntos em worktrees distintos (`ls ~/.agent-board-runner/worktrees`), com commit na branch certa. Repro: emulador + `pnpm dev`, `agent-board-runner start --slots 2 --repo-base file://… --agent-command …`.
2. **Terceiro card espera** com `--slots 2` até uma vaga liberar.
3. **Ctrl+C com duas etapas**: as duas viram falha "interrompida", `ps` sem agente sobrando, worktrees removidos. Não testei a janela de 1 s do segundo Ctrl+C com várias vagas.
4. **`service install --slots 2`** grava `--slots 2` no plist/unit e, sem a opção, o arquivo fica igual ao de antes (só a função `serviceProgram` foi testada, não a instalação real).
5. **Emulador**: `pnpm --filter api test:emulator` com o caso de três `claim` simultâneos (`runnerClaim.emulator.test.ts`) e o `runnerLost.emulator.test.ts` com `currentRunIds`.
6. **UI** em claro, escuro e 375 px: "2 de 3 vagas ocupadas" e uma linha por run em "Minhas credenciais"; runner de 1 vaga sem a linha; dois links no popover; aviso do ciclo "Até 2" some com um runner online de 2 vagas. Semear o documento `runner` com `currentRunIds` e `slots`.
7. **Medição pedida pela spec**: duas pilhas do `/test` em worktrees diferentes sem conflito de porta (`apps/e2e/scripts/stackPorts.ts`). Não foi feita.
8. **Documento legado em produção**: um runner com `currentRunId` de um run ativo continua ocupado até o run terminar (coberto no fake, não em Firestore real).

## Lacunas de teste conhecidas

- Sem teste de integração do `runJob` com duas runs reais no mesmo clone (trava de repositório entre vagas do mesmo processo e `releaseBranchWorktrees` com `liveRuns`).
- Sem teste da remoção de worktree dentro do `withRepoLock`.
- `service.ts`: sem teste de `installService` com `slots > 1` ponta a ponta além da geração do plist/unit.
