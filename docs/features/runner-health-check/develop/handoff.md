# Handoff do develop: runner-health-check

Implementação do plano em `analyze/plan.md`, na ordem do contrato para o app. Nada foi commitado; tudo está no
working tree da branch `feat/runner-health-check`.

## Blueprint para arquivos

| Item do plano | Arquivos |
|---------------|----------|
| 10.1 Contrato | `packages/kanban-contract/src/runner.ts` (`runnerHealthSchema`, `runnerHealthIssues`, `runnerHealthBlocksWork`, `RUNNER_HEALTH_INTERVAL_MS`, `health` no `runnerClaimSchema`); teste em `packages/kanban-contract/__tests__/runner.test.ts` |
| 10.2 `health.ts` do runner | `apps/runner/src/health.ts` (novo): `loginOf`, `checkHealth`, `blocksWork`, `describeHealth`, `createHealthMonitor`; teste em `apps/runner/__tests__/health.test.ts` (novo) |
| 10.3 Runner, arquivos existentes | `src/api.ts` (`claimRequest` com `health`, `createRunnerApi` com `ClaimReport`), `src/poll.ts` (monitor antes de cada claim, `blockedReason`), `src/run-job.ts` (`blockedReason` vira `StepFailed`), `src/service.ts` (tipo de `exec` aceita timeout), `src/cli.ts` (`doctor`, `agentIsClaude`, monitor no `start`, `execQuietly` com timeout) |
| 10.4 API | `(shared)/lib/runner/runner-claim.ts` (`isRunnerAvailable`), `(shared)/lib/orchestrator/executor-choice.ts` e `cycle.ts` (passam a usar `isRunnerAvailable`), `(shared)/mappers/runner.mapper.ts` (`health`, `toHealth`), `(shared)/repositories/runner.repository.ts` (`sameHealth`, `reportPatch`, recusa no `claimNext`, `LEGACY_REPORT`) |
| SDK | `packages/sdk/src/types/board/runner.ts` (`RunnerDTO.health`) |
| 10.5 App | `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/RunnerList.tsx` (`HealthBadge`, `HealthDetails`) |
| 10.6 i18n | `packages/internationalization/translations/apps/app/pages/common/boards.ts` (`credentials.runners.health`), `translations/packages/shared/utils.ts` (`RUN_EXECUTOR_UNAVAILABLE`) |
| 10.7 Docs | `docs/SETUP.md` (comando `doctor`, parágrafo do `setup-token`, parágrafo da checagem), `docs/board/CONTRACT.md` (corpo do `claim` e regra de bloqueio) |
| Testes da seção 8 | Contrato, `health.test.ts`, `api.test.ts`, `poll.test.ts`, `runJob.test.ts`, `cli.test.ts`, `runnerConstants.test.ts` (runner); `runnerClaimTransaction`, `runnerClaim`, `executorChoice`, `runnersRoutes`, `runnerRoutes` (api); `runnerList.test.tsx` (app) |
| Fixtures | `apps/api/__tests__/runnerFixtures.ts`, `boardCyclesRoutes.test.ts`, `executorChoice.test.ts` (`health: null`); `runnersStatus.test.tsx`, `cardNextStep.test.tsx`, `runnerList.test.tsx` (app) |

## Contrato e raio de impacto

- `runnerClaimSchema` ganha `health` opcional com `.catch(undefined)`; a saída da transformação ganha
  `health: RunnerHealth | null`. Consumidores: `parseRunnerClaim` e a rota `runner/claim` (sem mudança de código),
  `runnerRepository.claimNext`.
- `RunnerDTO.health`: consumido por `RunnerList`. `toRunnerDTO` é o único lugar que monta o DTO.
- `RunnerRecord.health`: lido por `isRunnerAvailable` (escolha de executor e ciclo).
- Nenhum `error.code` novo. O texto de `RUN_EXECUTOR_UNAVAILABLE` em `apiErrors` mudou.

## Desvios do plano

- `createRunnerApi` recebe `report: { version, health }` (tipo `ClaimReport`) no lugar de dois parâmetros
  soltos, porque o Biome (`useMaxParams`) recusou cinco parâmetros. O teste existente de `createRunnerApi` foi
  ajustado à nova forma.
- `RunnerList.tsx`: o selo e as linhas de saúde estão em dois componentes pequenos (`HealthBadge`,
  `HealthDetails`) no mesmo arquivo, porque o JSX inline estourou o limite de complexidade do lint.
- O monitor do runner junta o aviso de bloqueio às linhas do `describeHealth` e imprime o conjunto de novo só
  quando ele muda; o plano falava em "quando o conjunto de problemas muda". A diferença: uma mudança só de versão
  também reimprime.
- `describeHealth` devolve só as cinco linhas. O aviso de bloqueio é `BLOCKED_NOTICE`, impresso pelo `doctor` e
  pelo monitor.

## Decisões tomadas sem você

- Texto do `doctor` e do terminal em português, na mesma voz das outras mensagens do runner (`repo_pattern`).
- Data do login interativo no `doctor` formatada com `toLocaleString("pt-BR")` (`least_impact`).
- `claude --version` com código de saída diferente de zero conta como Claude ausente, porque `execQuietly` não
  separa `ENOENT` de falha de execução (`least_impact`).
- Sem `claudeCommand` (modo de teste) a saúde sai com `claude.installed: true`, versão `null` e login `unknown`,
  para não bloquear (`spec`, decisão D12 do plano).
- Resto das decisões: as dezesseis da seção 13 do plano, sem mudança.

## Validação (comandos rodados)

- `pnpm check`: sem erros ao final (passou depois de extrair os componentes e as funções acima).
- `pnpm --filter <ws> typecheck` para `runner`, `app`, `api`, `sdk`, `@repo/kanban-contract` e
  `@repo/internationalization`: sem erros.
- `pnpm --filter <ws> test`: `@repo/kanban-contract` 25 arquivos (406 testes antes dos novos; todos verdes),
  `runner` 23 arquivos, `api` 133 arquivos (1761 testes), `app` 125 arquivos (1077 testes),
  `@repo/internationalization` 4 arquivos. Nenhuma falha.
- `apiErrorCodesTranslated` roda dentro do `pnpm --filter api test` e passou; não há código novo.
- Smoke do `doctor`: `pnpm --filter runner cli doctor` com o login normal da máquina listou as cinco linhas
  (login interativo com a data, gh autenticado) e saiu com 0. Com `CLAUDE_CONFIG_DIR=$(mktemp -d)` listou o aviso
  "sem login válido do Claude Code" e saiu com 1 (`Exit status 1` do pnpm). Nenhuma linha trouxe e-mail ou
  organização.

## Verificar no `/test`

- Tela "Minhas credenciais" em claro, escuro e 390 px: selos, cores `text-destructive` e `text-warning`, quebra de
  linha. Nenhuma medição visual foi feita.
- Poll real: `POST /runner/claim` com o runner ligado grava `health` no Firestore uma vez e não grava de novo
  (testado só com `db` falso). Repro: `pnpm emulators`, `pnpm seed`, `pnpm dev`, `pnpm --filter runner cli start`
  e olhar o documento `runner/<id>`.
- Recuperação em até 5 minutos: `start` com `CLAUDE_CONFIG_DIR=$(mktemp -d)` e depois sem a variável. Testei o
  monitor com relógio falso; o ciclo real fica para o QA.
- Disparo com runner bloqueado: arrastar um card para etapa local deve responder `503 RUN_EXECUTOR_UNAVAILABLE` com o
  texto novo (testado só com repositório mockado).
- Runner antigo: `POST /runner/claim` com `{}` segue entregando etapa e a tela mostra o texto de versão que não
  informa saúde.
- `start --repo-base file://… --agent-command "node …/stub-agent.mjs"` não roda `claude auth status`.
- Serviço launchd lendo o token do `settings.json` depois de reboot: fora do alcance local (🔒 no plano).

## Lacunas de teste conhecidas

- Sem teste de `cli.ts` para o `start` com monitor ligado; só `parseArgs` (`doctor`, `agentIsClaude`).
- `doctor` não tem teste automatizado de saída e código de saída; só o smoke manual acima.
- Nenhum teste contra o emulador do Firestore para a gravação de `health`.
