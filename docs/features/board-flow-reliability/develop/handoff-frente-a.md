# Handoff da Frente A: orquestração, runner e retries

Escopo: itens A.1 a A.8 do plano (`analyze/plan.md`). Nada foi commitado. Este arquivo não atualiza o `STATE.md`,
porque as frentes B e C escrevem na mesma pasta ao mesmo tempo; o orquestrador consolida.

## Blueprint → arquivos

### A.1 Versão e capacidades do runner no claim

- Contrato (`packages/kanban-contract/src/runner.ts`): `runnerClaimSchema` (`{ version?, kinds? }`, transforma em
  `{ version: string | null, kinds: RunKind[] }`), `RunnerClaimRequest`, `RunnerClaimInput` e
  `LEGACY_RUNNER_KINDS = ["card"]`. Corpo vazio vira `kinds: ["card"]`.
- API: `app/(routes)/runner/claim/route.ts` lê o corpo com `parseRequestJson` + `parseRunnerClaim`
  (`(shared)/validation/run.schema.ts`) e passa o resultado ao `runnerRepository.claimNext(..., report)`.
  `claimNext` grava `version` e `kinds` no runner só quando mudam (um poll igual ao anterior não escreve) e filtra os
  candidatos pelos `kinds` informados. `pickClaimable` (`(shared)/lib/runner/runner-claim.ts`) recebe o runner com
  `kinds`.
- `runner.mapper.ts`: `RunnerRecord` e `RunnerDTO` ganham `version` e `kinds`.
- Runner: `apps/runner/src/api.ts` exporta `claimRequest(version)` e `createRunnerApi(apiUrl, token, fetch, version)`;
  o corpo usa a cópia local de `RUN_KINDS` (`job.ts`), que o teste `runnerConstants.test.ts` já compara com o
  contrato. `cli.ts` passa `runnerVersion()`.

### A.2 Recusa explícita

- Contrato: `RUNNER_EXITS` ganha `"rejected"`, `RUN_END_REASONS` ganha `"runner_outdated"`, e
  `endReasonOfRunnerExit(runnerExit)` faz o mapeamento (`rejected` → `runner_outdated`, `turn_limit` →
  `turn_limit`, o resto → `agent`).
- Runner: `run-job.ts` lança `JobRejected` quando `isSafeJob` recusa, e a etapa fecha com `runnerExit: "rejected"`
  antes de qualquer git. `report.ts` tem o texto do motivo, que manda rodar `pnpm --filter runner install-bin`.
- API: `agent-tools.ts` e `discovery-tools.ts` usam `endReasonOfRunnerExit`. `runner-finish.ts` tem a nota de
  `exit: "rejected"` na linha do tempo. `runner_outdated` fica fora de `isRetryableFailure`.

### A.3 Motivo da falha

- `discovery.mapper.ts`: `DiscoveryDTO.failureSummary`, que é o `summary` gravado, cortado por `truncateRunSummary`,
  e só aparece com `status: "failed"`.
- Card: `CardLastRun.summary?` (contrato), preenchido por `lastRunOf(run, close, now, summary)` em `decide.ts`, que
  corta em `LAST_RUN_SUMMARY_MAX = 280`. `completeRun` recebe `summary` do `complete_stage` (`agent-tools.ts`) e o
  repassa a `runRepository.finishOnCard`.
- App: `cardRunReason.ts`, com `endReason "agent"`, devolve `runSummaryHeadline(lastRun.summary)` (primeira linha sem
  `#`); com `runner_outdated`, devolve `runReason.runnerOutdated`. `DiscoveryNotices.tsx` mostra `failureSummary`
  abaixo do motivo, em fonte mono.

### A.4 Retries com espera

- Contrato: `isRetryableFailure` aceita `agent`, `dispatch_failed`, `timeout` e `no_runner`. Padrão de
  `limits.maxStageRetries` passa a 2 (`DEFAULT_MAX_STAGE_RETRIES`, exportado; máximo `MAX_STAGE_RETRIES = 3`).
  `retryBackoffMs(attempt)`: 30 s, 2 min e 5 min, e 5 min daí em diante.
- `run.mapper.ts`: `RunRecord.notBefore`; `newRunDocument(run, now, notBefore)`.
- `run.repository.ts` `applyCompletion`: a run de retry nasce com `notBefore = now + retryBackoffMs(retries)` e o
  resultado traz `nextNotBefore`.
- `decide.ts`: `pickPromotions(runs, stageSettings, { now, startsEarly })` segura run com `notBefore` no futuro, a não
  ser que `startsEarly` diga que o executor espera sozinho. `startOf(run, now)` faz o prazo da etapa contar a partir
  do `notBefore`. `promote` calcula o prazo por run.
- `orchestrator.ts` `pumpBoard`: `startsEarly` é `true` quando o executor escolhido é `local`. `completeRun` usa
  `effectiveConfig(board)` no `planCompletion`, e o evento "Tentativa N de M" (`retry-events.ts`) diz o motivo e
  quando a etapa volta ("em 30 s").
- `runner-claim.ts`: `pickClaimable` ignora run antes do `notBefore`; `findUnclaimed` conta os 4 minutos a partir do
  maior entre `startedAt` e `notBefore`.

### A.4 (cont.) Override por board

- Contrato (`flowSettings.ts`, novo): `boardFlowSettingsSchema` (estrito, ao menos uma chave; `null` limpa o
  override), `BoardFlowOverrides`, `FlowSettingView<T> = { value, source: "yml" | "board", yml }`,
  `BoardFlowSettings`, `resolveFlowSettings`, `mergeFlowOverrides`, `effectiveLimits`, `effectiveConfig`,
  `autoResolvesConflicts`, `NO_FLOW_OVERRIDES`.
- API: `board.mapper.ts` monta `BoardDTO.flowSettings` com `toFlowOverrides(record.flowSettings)`;
  `boardRepository.updateFlowSettings`; rota nova `app/(routes)/boards/[id]/flow-settings/route.ts`
  (`PATCH`, `requireBoardApi("configure")`, Zod via `parseFlowSettings`, responde o `BoardViewDTO`).
- SDK: `BoardDTO.flowSettings: BoardFlowSettingsDTO`, `UpdateBoardFlowSettingsRequest` e
  `apiClient.board.updateFlowSettings(id, body)`. A action fica em `BoardActions`, então o `client/index.ts` não mudou.

### A.5 Quem está com a vez

- Contrato: `CARD_RUN_PHASES = ["queued", "waiting_runner", "running"]`, `CardActiveRun = { id, phase, runnerName,
  claimedAt, startedAt, notBefore }`, `CARD_TURNS` e `cardTurn(card)` → `"runner" | "waiting_runner" | "you" |
  "none"`. `you` cobre pergunta pendente, `failed`, `waiting_input`, aprovação pendente e PR pronta para merge
  (`pullRequestActionRefusal("merge")` nulo). Sem `activeRun`, o `cardTurn` cai no `state` do card.
- Escritas do `activeRun` no card: `enqueueOnCard` (`queued`), `applyCompletion` (`queued` com `notBefore` na retry,
  `null` sem próxima run), `stopOnCard` (`null`), `promote` (`waiting_runner` para local, `running` para o executor
  fake) e `claimNext` (`running` com `runnerName` e `claimedAt`, lendo o card na transação e movendo a revisão do
  board). O mapper só aceita o `activeRun` cujo `id` é o `activeRunId`, então um resto de run antiga lê como `null`.
- `card.mapper.ts` exporta `activeRunDocument` (instantes como `Date`).
- `boardRevisionWriters.test.ts`: `runner.repository.ts` entrou na lista de quem escreve card.

### A.6 Conflito automático

- Contrato: `stagePullRequestSchema.autoResolveConflicts` (padrão `true`), comparado no `boardConfigDiff`.
  `CardPullRequest.conflictAttemptSha?` e `autoConflictHead(...)`, que devolve o head a tentar ou `null`.
- API: `(shared)/lib/pull-request/pull-request-conflict.ts` (novo) com `resolveConflictsAutomatically(board, card,
  now)`. Ele ignora card de ciclo, confere executor (`chooseExecutorFor` de quem abriu a PR), marca
  `conflictAttemptSha` numa transação e chama `triggerStage(..., trigger: "pr_conflict")`. Sem runner, não marca
  nada e a próxima checagem tenta de novo.
- `reconcilePullRequests` agora devolve os cards checados (`CardRecord[]`), e `tick-safely.ts` passa cada um para
  `resolveConflictsAutomatically`. Fica fora do `pull-request-sync.ts` para não puxar `executor-choice` (e o
  `server-only` do `@repo/auth/emulator`) para o grafo dos testes do sync.
- `pull-request-events.ts`: texto `conflictAuto`.
- `card.mapper.ts` lê e grava `conflictAttemptSha`.

### A.7 Base no começo das etapas

- `.claude/rules/board-mode.md` e `kit/.claude/rules/board-mode.md` (§3, cópias idênticas): em `/develop`,
  `/review` e `/test`, depois do `git pull --ff-only`, `git fetch origin <baseBranch>` + `git merge --no-edit
  origin/<baseBranch>`. Conflito trivial (lockfile, documentação, índices) é resolvido; qualquer outro leva a
  `git merge --abort` e a um registro em Pendências.

### Documentação e yml

- `.kanban/board.yml` e `kit/.kanban/board.yml`: `maxStageRetries: 2` com as esperas no comentário, e
  `pullRequest.autoResolveConflicts: true` documentado.
- `docs/board/ARCHITECTURE.md` (retries), `docs/board/IMPORT.md` (tabela do yml) e `docs/board/CONTRACT.md` (corpo do
  claim, fase do card, `notBefore`, `rejected`).

### Correções da revisão independente

- Permissões do runner (`apps/runner/src/session.ts`, `boardModeTools`, só em etapa de card): libera os comandos
  exatos que o board-mode §3 e o `/resolve-conflicts` mandam rodar, com a base do job (`job.repository.baseBranch`,
  já validada pelo `isSafeJob`): `git pull --ff-only`, `git fetch origin`, `git fetch origin <base>`,
  `git merge --no-edit origin/<base>` e `git merge --abort`. Não há `git merge:*`, então a sessão não consegue
  fazer merge de outra branch. Sem isso, em `acceptEdits`, o passo da base e o `/resolve-conflicts` eram recusados
  e queimavam tentativas. O `/resolve-conflicts` (`.claude/commands/` e `kit/.claude/commands/`, cópias iguais)
  passou a usar `git merge --no-edit origin/<base>` no lugar de `--no-ff --no-commit`, e o texto diz o que fazer
  quando o merge entra sem conflito (o commit já existe) ou quando o gate falha depois dele (não dar push; o runner
  descarta o worktree). O `git reset --merge` saiu.
- Runner desatualizado numa descoberta: `chooseStageExecutor` (contrato) ganhou `hasOutdatedRunner` e a recusa
  `runner_outdated`. `executorsForRuns` só conta runner online cujo `kinds` inclui o `kind` da run; com runner
  online mas nenhum capaz, a recusa vira `runner_outdated`, e o `pumpBoard` fecha a run com esse `endReason`
  (mapa `REFUSAL_END_REASON`). A descoberta termina na hora com o texto que pede para atualizar o runner e não
  repete.
- Teto do conflito automático: `CardPullRequest.conflictRunsAt?`, `MAX_AUTO_CONFLICT_RUNS = 3` em 24 h
  (`pruneConflictRuns`), checado em `autoConflictHead({ ..., now })` e de novo dentro da transação que marca o head
  e conta a run. O disparo com `trigger: "pr_conflict"`, manual ou automático, grava `conflictAttemptSha` no plano
  do `planTrigger` (`planPrConflictRun`), então o automático não repete o head que uma pessoa já tentou.
  `conflictRunsAt` não sai no DTO.

## Contrato e quem consome

| Mudança | Consumidores |
|---|---|
| `RunEndReason` + `runner_outdated` | `cardRunReason.ts`, `DiscoveryNotices.tsx` (`copy.failed`), mappers de run/card/discovery |
| `CardLastRun.summary?` | `cardRunReason.ts`; `CycleSummary.tsx` lê `lastRun`, sem mudança |
| `CardDTO.activeRun?` | nenhum consumidor no app ainda (Frente D) |
| `BoardDTO.flowSettings` | `CardRunControls.tsx` (via `effectiveLimits`), Frente D |
| `DiscoveryDTO.failureSummary` | `DiscoveryNotices.tsx` |
| `RunnerDTO.version`, `kinds` | `RunnerList.tsx` não usa ainda (Frente D) |
| `stagePullRequestSchema.autoResolveConflicts` | `boardConfigDiff`, `resolveFlowSettings` |
| `RUNNER_EXITS` + `rejected` | `runner-finish.ts`, `report.ts` do runner |

`activeRun` e `CardLastRun.summary` são opcionais no tipo para não quebrar as dezenas de fixtures de `CardDTO` que
as outras frentes também estão editando. O mapper sempre preenche os dois.

## O que a Frente D consome

- Vez de quem: `cardTurn(card)` de `@repo/kanban-contract` (aceita o `CardDTO` direto) e `card.activeRun`
  (`phase`, `runnerName`, `claimedAt`, `startedAt`, `notBefore`).
- Configuração, seção Fluxo: `board.flowSettings.maxStageRetries` e `board.flowSettings.autoResolveConflicts`, cada
  um `{ value, source, yml }`; gravar com `apiClient.board.updateFlowSettings(boardId, { maxStageRetries?: number |
  null, autoResolveConflicts?: boolean | null })`. `null` volta ao valor do yml. Faixa: `MAX_STAGE_RETRIES` (3).
  A rota exige `configure`, que hoje é só o dono (`canConfigureBoard`), não "admin" como diz o plano.
- Limites efetivos: `effectiveLimits(board)`. `BoardRulesSummary.tsx` ainda lê `config.limits.maxStageRetries` e
  mostra o valor do yml; troque por `effectiveLimits(board)` ou `board.flowSettings`.
- Descobertas: `discovery.failureSummary` (já aparece em `DiscoveryNotices`) e `copy.failed.runner_outdated`.
- Runners: `RunnerDTO.version` e `RunnerDTO.kinds` para apontar runner desatualizado.
- Copy nova: `board.card.runReason.runnerOutdated` e `discoveries.detail.failed.runner_outdated`.

## Códigos de erro novos

Nenhum. A rota nova responde `VALIDATION_FAILED` e `BOARD_NOT_FOUND`; o claim, `VALIDATION_FAILED`. O teste
`apiErrorCodesTranslated` passou (`pnpm --filter api exec vitest run apiErrorCodes` → 2 testes verdes).

## Desvios do plano

- Retry de executor local é promovido antes do `notBefore`: o card fica em `waiting_runner` com o `notBefore` e o
  `pickClaimable` segura a entrega até a hora. Pelo plano, a promoção esperaria o `notBefore`, mas a promoção só roda
  numa leitura do board (ou no `finish` de outro runner). Com ninguém olhando o board, uma retry de `agent` ficaria
  parada. Sem runner online (o caso `no_runner`), a run continua na fila até o `notBefore`, para não gastar as
  tentativas na hora.
- `autoResolveConflicts` do yml fica em `stages[].pullRequest.autoResolveConflicts`, porque o bloco `pullRequest` do
  `board.yml` é por etapa; não existe `pullRequest` na raiz.
- `CardActiveRun.phase` tem também `queued` (fila de WIP ou espera de retry); o `cardTurn` trata `queued` como
  `waiting_runner`. `CardActiveRun` ganhou `notBefore` para a faixa "o que acontece agora" dizer quando volta.
- `CardRunControls.tsx` passou a mostrar "Tentativa N de M" com `effectiveLimits(board)`. Com o padrão novo, o M
  vindo do yml ficaria errado quando o board tem override.
- O disparo automático de conflito pula card que está num ciclo: `triggerStage` com `pr_conflict` tira o card do
  ciclo.

## Validação

| Comando | Resultado |
|---|---|
| `pnpm --filter @repo/kanban-contract typecheck` | sem erro |
| `pnpm --filter @repo/sdk typecheck` | sem erro |
| `pnpm --filter @repo/internationalization typecheck` | sem erro |
| `pnpm --filter api typecheck` | sem erro |
| `pnpm --filter runner typecheck` | sem erro |
| `pnpm --filter app typecheck` | sem erro |
| `vitest run` em `packages/kanban-contract` | 24 arquivos, 371 testes verdes |
| `vitest run` em `packages/sdk` | 3 arquivos, 15 testes verdes |
| `vitest run` em `apps/api` | 127 arquivos, 1666 testes verdes |
| `vitest run` em `apps/runner` | 108 testes verdes |
| `vitest run` em `apps/app` | 119 arquivos, 981 testes verdes |
| `pnpm biome check <arquivos da frente>` | sem erro |
| Depois das correções da revisão: contrato 373, runner 111, sdk 16, app 1025, api 1674 (128 arquivos) | verdes |
| `pnpm --filter api test:emulator` (JDK 21), depois das correções | 10 arquivos, 169 testes verdes |

Durante o trabalho, 14 suítes da API caíram no import por `server-only`, vindo de
`(shared)/lib/board-notifications.ts` da Frente B, e `cardTimelineFixture.test.ts` falhou pelo `kind: "file"` da
Frente C. Rodei essas suítes com uma config temporária que mockava os dois módulos (apagada depois) e elas passaram. Na
última rodada a suíte inteira passou sem a config.

Testes novos ou alterados: contrato (`flowSettings.test.ts` novo; `cardTurn`, `retryBackoffMs`, resumos,
`runnerClaimSchema`, `endReasonOfRunnerExit`, `autoConflictHead`, diff de `autoResolveConflicts`), API
(`boardFlowSettingsRoute.test.ts` e `pullRequestConflict.test.ts` novos; claim com `kinds` e escrita do card em
`runnerClaimTransaction.test.ts`; corpo do claim em `runnerRoutes.test.ts`; `rejected` em `agentToolsRoutes.test.ts`;
`notBefore` em `runnerClaim.test.ts` e `orchestratorDecide.test.ts`; texto da tentativa em `orchestratorRetry.test.ts`;
`activeRun` e `summary` em `cardMapper.test.ts`; `flowSettings` em `boardMapper.test.ts`; `failureSummary` em
`discoveryMapper.test.ts`; repasse em `tickSafely.test.ts`), runner (`api.test.ts` novo, recusa em `runJob.test.ts`) e
app (`runnerOutdated` e resumo em `cardRunActions.test.tsx`).

## A verificar no `/test`

- Emulador (`pnpm --filter api test:emulator`, JDK 21): rodei depois das quatro frentes, 10 arquivos e 169 testes
  verdes. Quatro testes afirmavam o comportamento antigo; nenhum era defeito de código:
  - "fails a silent run on its deadline": `timeout` agora repete. O teste ganhou `flowSettings.maxStageRetries: 0`
    no board, para manter a falha final, e um caso novo prova a retry (card `queued` com `activeRun.notBefore`,
    continua `queued` 1 ms antes e roda no horário).
  - Ciclo com `onFailure: "stop"`: o ciclo estava `running`, então a primeira falha repete, como manda a regra. Só
    que a retry agora espera 30 s e o teste lia o ciclo antes disso. O board do teste fixa `maxStageRetries: 1` (as
    duas falhas do script esgotam a cota) e o relógio avança até a retry rodar. A outra spec, que vence o prazo
    depois do ciclo parado, continua sem retry.
  - Contadores com run repetida: o card fica `queued` (com `notBefore`) em vez de `running`, porque o executor de
    teste não é promovido antes da hora. O board fixa `maxStageRetries: 1` para a segunda falha esgotar a cota.
  - `activeRunCount` depois de `no_runner`: o 1 era a retry na fila, e o contador batia com as runs vivas. O teste
    original fixa `maxStageRetries: 0` para voltar a zero, e um caso novo confere que o contador é igual à consulta
    de runs ativas (1, a retry `queued`).
- Retry com espera, ponta a ponta: runner local ligado, fazer o agente falhar (`complete_stage` com `failed`). Esperar
  o card em "Tentativa 2 de 3 ... em 30 s", `activeRun.phase = "waiting_runner"` com `notBefore`, e o runner pegando
  a run só depois de 30 s (log do runner mostra `pegou`).
- `no_runner`: com o runner desligado, disparar uma etapa e esperar 4 min. A tentativa nova fica `queued` até o
  `notBefore` e só é promovida numa leitura do board depois disso.
- Runner antigo: um runner que manda `{}` no claim não recebe descoberta. Com só ele online, a descoberta termina
  na hora como `runner_outdated`, com o texto de atualizar o runner na tela, e não repete.
- Conflito: depois de um clique manual em "Resolver conflitos" que falhou, o automático não dispara de novo no mesmo
  head; com três runs automáticas em 24 h, para de disparar.
- Conflito automático: PR do card em conflito, runner online, `autoResolveConflicts` ligado. Na próxima leitura do
  board depois do intervalo de 60 s, sai um evento "o board disparou a resolução"; se a run falhar sem mudar o head,
  nada é disparado de novo.
- `PATCH /boards/<id>/flow-settings` com sessão de dono e de operador (`curl -i ...`), esperando 200 e 403.

## Pendências e decisões em aberto

- A rota de flow-settings segue o guard `configure` (só dono). O plano fala em papel `admin`, que não existe nos
  papéis do board. Se a intenção era abrir para outro papel, a regra muda em `canConfigureBoard` e vale para as outras
  telas de configuração também.
- Runner novo contra API antiga: `runnerExit: "rejected"` não passa no schema antigo do `complete_stage`, e a etapa
  só fecha pelo prazo. A API precisa subir antes do `install-bin` do runner.
- `BoardRulesSummary.tsx` ainda mostra o `maxStageRetries` do yml (Frente D).
- Mudei `maxStageRetries` de 1 para 2 no `.kanban/board.yml` deste repositório. O board deste repo passa a repetir
  duas vezes no próximo reload do yml.
