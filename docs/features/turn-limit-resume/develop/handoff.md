# Handoff do develop: turn-limit-resume

A etapa que para no limite de turnos agora pode continuar: o runner guarda o worktree e a sessão, o card
mostra "Continuar" e a API cria uma execução presa ao mesmo runner, que roda `claude -p --resume`.
Nada foi commitado. As duas partes do develop estão no working tree.

## Blueprint → arquivos

**10.1 Contrato (`packages/kanban-contract`)**: `src/run.ts` (gatilho `continue`, `CardLastRunContinuation`,
`MAX_STAGE_CONTINUATIONS`, `RUN_CONTINUE_WINDOW_MS`, `cardContinueRefusal`), `src/runner.ts` (`worktreeKept` no
finish, `RunnerJob.resume`), `src/cardEvent.ts` e `src/flowMetrics.ts` (ação `continue_stage`). Testes em
`run.test.ts`, `runner.test.ts`, `cardEvent.test.ts`, `flowMetrics.test.ts`.

**10.2 SDK**: `packages/sdk/src/actions/boardCard/action.ts` (`continueStage`).

**10.3 API (`apps/api`)**:
- `(shared)/mappers/run.mapper.ts`, `card.mapper.ts`: `sessionId`, `worktreeId`, `continuation`.
- `(shared)/repositories/runner.repository.ts` (`finishRun`) e `app/(routes)/runner/runs/[runId]/finish/route.ts`.
- `(shared)/lib/runner/runner-finish.ts`, `runner-claim.ts`, `runner-job.ts`.
- `(shared)/lib/orchestrator/decide.ts` (`planContinue`, sem `retry` para `continue`), `executor-choice.ts`,
  `orchestrator.ts` (espera de vaga), `continue-stage.ts` (novo).
- Rota nova `app/(routes)/boards/[id]/cards/[slug]/continue/route.ts`.
- Testes: `orchestratorDecide`, `orchestratorContinue`, `boardCardContinueRoute`, `runnerClaim`,
  `runnerClaimTransaction`, `runnerJob`, `runnerRoutes`, `runnerToken`, `executorChoice`, `runnerFixtures`,
  `runSession.emulator`, `runFinishContinuation.emulator` (novo).

**10.4 Runner (`apps/runner`)**:
- `src/config.ts`: `kept` em `runnerPaths` e `KEPT_WORKTREE_TTL_MS` (72 h, cópia da janela do contrato).
- `src/job.ts`: `isSafeResume`; `resume` só vale em job de card.
- `src/session.ts`: `CONTINUE_PROMPT`, `buildPrompt` e `--resume <sessionId>` logo depois do prompt.
- `src/leftovers.ts`: `markKeptWorktree`, `unmarkKeptWorktree`, `sweepKeptWorktrees`, `worktreeId` no `run.json`.
- `src/run-job.ts`: `resumeWorktree`, `removeWorktree` (exportado), `keptRepoDirOf`, `settleWorktree`,
  `sweepBeforeRun`, `openWorktree`; sem `install` na continuação; `worktreeKept: true` no finish.
- `src/report.ts`: `startNote` diz "continuou a sessão de" quando há `resume`.
- `src/cli.ts`: varredura de worktrees vencidos ao iniciar.
- Testes: `session`, `job`, `leftovers`, `runJob`. O `runJob.test.ts` usa o `stub-agent` com `maxTurns: 2` e
  `STUB_HANG=1` para bater o limite de verdade.

**10.5 App (`apps/app`)**, em `app/[locale]/(authenticated)/(common)/(pages)/boards/`:
`(components)/CardRunControls.tsx` (botão "Continuar" antes de "Rodar de novo", desabilitado com limite ou
prazo), `(components)/useStageRunDialogs.tsx` (comando `continue`, ignora clique com a mutação pendente),
`(components)/cardRunReason.ts` (frase de continuação no motivo de `turn_limit`), `(hooks)/useBoardCardCrud.tsx`
(`continueMutation`). Testes: `cardRunActions.test.tsx` (bloco "Continuar"), `useStageRunDialogsContinue.test.tsx`
(novo), `cardEventItemAction.test.tsx`.

**10.6 i18n**: `boards.ts` (`board.card.continued`, `runReason.continueOn/continueLimit/continueExpired`,
`runActions.continue/continueAria`, `actions.continue_stage`, `interventions.kind.continue_stage`) e os cinco
`CARD_CONTINUE_*` em `translations/packages/shared/utils.ts`.

**10.7 Docs**: `docs/board/CONTRACT.md` (finish, rota `continue`, job com `resume`, fim do worktree) e
`docs/SETUP.md` (pasta `kept/` e prazo de 72 h; é o doc do runner que descreve os worktrees).

## Contrato e raio de impacto

- `RunnerJob.resume` e `runnerFinishSchema.worktreeKept` são opcionais. API antiga ignora `worktreeKept`; runner
  antigo não manda a chave e não recebe `resume`.
- `Record<CardAction, …>` e `byKind` em `flowMetrics.ts` ganharam `continue_stage`. Consumidores: API (rota,
  `recordCardAction`), app (linha do tempo, métricas).
- `failureReason` em `cardRunReason.ts` agora recebe o `card` (função interna ao arquivo).

## Códigos de erro novos

`CARD_CONTINUE_UNAVAILABLE`, `CARD_CONTINUE_LIMIT_REACHED`, `CARD_CONTINUE_EXPIRED`, `CARD_CONTINUE_NOT_OWNED`,
`CARD_CONTINUE_RUNNER_UNAVAILABLE`. Os cinco estão em `apiErrors`.

## Desvios do plano

- `removeWorktree` virou função exportada de `run-job.ts` e o `cli.ts` a usa na varredura inicial; o plano só
  citava o código inline.
- O Biome pediu complexidade menor em `runJob`; por isso as funções auxiliares `sweepBeforeRun`,
  `openWorktree`, `keptRepoDirOf` e `settleWorktree`. Sem mudança de comportamento.
- Sem teste de `cardRunReason` em arquivo separado: os casos ficaram em `cardRunActions.test.tsx`, como o plano
  permitia.

## Decisões em aberto e pendências

- Se `resumeWorktree` recusa porque a pasta está em outra branch, a pasta continua em disco sem marca (a marca
  foi apagada antes). Só `releaseBranchWorktrees` ou a limpeza manual a removem. Caso raro (job adulterado ou
  worktree mexido à mão); não tratei.
- Nenhuma pergunta de produto pendente.

## Validação (comandos rodados)

| Comando | Resultado |
|---------|-----------|
| `pnpm --filter runner typecheck` | sem erro |
| `pnpm --filter runner test` | 29 arquivos, 431 testes passando |
| `pnpm --filter app typecheck` | sem erro |
| `pnpm --filter app test` | 213 arquivos, 1873 testes passando |
| `pnpm --filter api test` | 180 arquivos, 2472 testes passando (emuladores fora) |
| `pnpm --filter api test apiErrorCodes` | 2 testes passando |
| `pnpm --filter @repo/kanban-contract test` | 39 arquivos, 800 testes passando |
| `pnpm --filter @repo/internationalization typecheck` | sem erro |
| `pnpm check` | sem erro (1554 arquivos) |

`pnpm --filter api typecheck` também foi rodado no fim desta parte.

## A verificar no `/test`

- **Teste de emulador não rodou.** `apps/api/__tests__/runFinishContinuation.emulator.test.ts` (e o
  `runSession.emulator.test.ts` alterado) precisam de JDK 21 e do emulador; esta máquina não os tinha. Falta provar
  que `finishRun` escreve `lastRun.continuation` só quando `card.lastRun.id === run.id` e `endReason === "turn_limit"`.
  Repro: `pnpm --filter api test:emulator`.
- **Retomar uma sessão cortada no meio.** O supervisor mata o processo no teto, talvez no meio de uma ferramenta.
  Nada mediu o `--resume` nesse estado com o Claude real. Repro: board com `maxTurnsPerStage: 3`, rodar
  `/develop`, clicar "Continuar" e ler o log da sessão (`logs/<runId>.jsonl`).
- **`--max-turns` na retomada.** O plano assume que o teto conta só os turnos da invocação nova. Medir no mesmo
  repro: turnos reportados na continuação contra `maxTurnsPerStage`.
- **Fluxo ponta a ponta.** `turn_limit` → card `failed` com "Continuar" → clique → execução presa ao runner →
  `complete_stage`; segunda continuação recusada com `CARD_CONTINUE_LIMIT_REACHED`; runner parado devolve
  `CARD_CONTINUE_RUNNER_UNAVAILABLE`; outra pessoa com papel de disparo recebe `CARD_CONTINUE_NOT_OWNED`.
- **Tela.** Fileira de botões em tema claro, escuro e 390 px, no board e no detalhe do card. Não subi o app nem
  olhei a tela: a única afirmação sobre a UI é a dos testes de componente (`cardRunActions.test.tsx`: botão
  presente, desabilitado, oculto e texto do motivo).
- **Limpeza por prazo no runner real.** Os testes cobrem `sweepKeptWorktrees` com relógio injetado; falta ver a
  pasta `kept/` e o worktree sumirem depois de 72 h numa máquina de verdade (ou com `keptAt` editado à mão).

## Lacunas de teste conhecidas

- `runJob` com `keepWorktrees: true` combinado com continuação não tem teste.
- O comando `cli.ts` que chama `sweepKeptWorktrees` ao iniciar não tem teste próprio; só a função tem.
