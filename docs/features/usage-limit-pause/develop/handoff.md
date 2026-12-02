# Handoff do develop: etapa espera o limite da assinatura voltar

Branch `feat/usage-limit-pause`, nada commitado. A ordem seguida foi contrato, SDK, API, runner, app, i18n e docs.

## Blueprint → arquivos

| Item do plano | Arquivos |
|---------------|----------|
| 10.1 Contrato | `packages/kanban-contract/src/run.ts` (`usage_limited`, `usage_limit`, `usageLimitResumeAt`, `waitsForUsageLimit`, `USAGE_LIMIT_MAX_WAIT_MS`, `CardActiveRun.waitsForUsageLimit`), `src/runner.ts` (`RUNNER_EXITS`, `endReasonOfRunnerExit`), `src/agentContract.ts` (`usageResetAt`). Testes em `__tests__/run.test.ts`, `runner.test.ts`, `agentContract.test.ts` |
| 10.2 SDK | `packages/sdk/src/actions/boardCard/action.ts` (`runNow`) |
| 10.3 API, plano de conclusão | `apps/api/(shared)/lib/orchestrator/decide.ts` (`planCompletion`, `planUsageLimitWait`, `resumeAt`, `RunClose.usageResetAt`) |
| 10.3 API, conclusão e nota | `lib/orchestrator/orchestrator.ts` (`completeRun`, `Board` exportado), `lib/orchestrator/retry-events.ts` (`usageLimitWaitText`, `waitText` com horas), `repositories/run.repository.ts` (`applyCompletion`, `queuedRun`, `promotedRun`, `startNow`) |
| 10.3 API, ferramentas do agente | `lib/runner/usage-hold.ts` (novo), `lib/agent-contract/agent-tools.ts`, `discovery-tools.ts` |
| 10.3 API, trava dos runners | `repositories/runner.repository.ts` (`holdForUsage`, `clearUsageHold`, adiamento no `claimNext`), `lib/runner/runner-claim.ts` (`activeUsageHold`, `deferForUsageHold`), `mappers/runner.mapper.ts`, `mappers/card.mapper.ts` |
| 10.3 API, rota `run-now` | `app/(routes)/boards/[id]/cards/[slug]/run-now/route.ts`, `lib/orchestrator/run-now.ts` (novo) |
| 10.3 API, notificação e finish | `lib/board-notifications.ts`, `lib/runner/runner-finish.ts` |
| 10.4 Runner | `apps/runner/src/usage-limit.ts` (novo), `turns.ts`, `supervisor.ts`, `run-job.ts`, `report.ts`, `activity.ts`, `scripts/stub-agent.mjs` (`STUB_USAGE_LIMIT`) |
| 10.5 App | `boards/(components)/cardTurnStatus.ts`, `CardTurnBadge.tsx`, `nextStepOf.ts`, `CardNextStep.tsx`, `CardRunControls.tsx`, `cardRunReason.ts`, `useStageRunDialogs.tsx`, `boards/(hooks)/useBoardCardCrud.tsx`, `apps/app/shared/lib/formatDisplayDateTime.ts` |
| 10.6 i18n | `packages/internationalization/translations/apps/app/pages/common/boards.ts`, `translations/packages/shared/utils.ts` (`apiErrors`) |
| 10.7 Docs | `docs/board/CONTRACT.md`, `docs/board/ARCHITECTURE.md` |

Testes novos ou alterados: `apps/api/__tests__/` (`orchestratorDecide`, `orchestratorRetry`, `boardNotifications`, `runnerClaim`, `runnerClaimTransaction`, `agentToolsRoutes`, `mcpRoute`, `cardRunsRoutes`, `runnerRoutes`, `cardMapper`, `runnerFixtures`, e os novos `runRepositoryStartNow` e `orchestratorRunNow`), `apps/runner/__tests__/` (`usageLimit` novo, `turns`, `supervisor`, `runJob`, `runnerConstants`), `apps/app/__tests__/` (`cardNextStep`, `cardRunActions`, `useBoardCardCrud`, `cardPullRequest`).

## Contrato

- `RunEndReason`, `RunTrigger` e `RunnerExit` ganham valores; `CardActiveRun` ganha `waitsForUsageLimit?`. Quem consome: `Record<RunnerExit, ...>` em `apps/runner/src/report.ts` e `runner-finish.ts` (ajustados), o dicionário de descobertas (`discoveries.detail.failed`, ajustado), `RunDTO` e `CardDTO` do SDK, que herdam os tipos.
- `completeStageInputSchema.usageResetAt` (ISO com fuso) é opcional.
- SDK: `boardCard.runNow(boardId, slug)` → `POST .../run-now`, consumido por `useBoardCardCrud.runNowMutation`.
- Raio de impacto da `Board` exportada em `orchestrator.ts`: só o tipo.

## Códigos de erro novos

`CARD_RUN_NOT_WAITING` (409) e `CARD_RUN_NOT_OWNED` (403), ambos em `apiErrors`. `apiErrorCodesTranslated` passa (rodou dentro de `pnpm test` da API: 1794 testes).

## Desvios do plano

1. `runWaitingStageNow` está em `lib/orchestrator/run-now.ts`, não em `orchestrator.ts`. Importar `runnerRepository` no orquestrador quebrava sete suítes que mockam os repositórios dele; o arquivo separado evita isso.
2. A trava dos runners sai de `lib/runner/usage-hold.ts` (`holdRunnersOnUsageLimit`), usada pelas ferramentas de card e de descoberta, em vez de duplicar o bloco nas duas.
3. Ciclo parado: o plano dizia que o card fica `waiting_input`. O código real, igual ao do retry de hoje, deixa o card `failed` e o item do ciclo `failed` (nenhuma run nova começa). O teste cobre isso.
4. Um `result` sem `is_error` mas com texto de limite não conta como limite. A decisão de não contar texto sem `is_error` não estava no plano.
5. Se o CLI escreve a mensagem de limite só como `assistant` sintético, sem linha `result`, e sai com código diferente de zero, o supervisor também fecha como `usage_limited`. É um reforço além do plano.
6. `nextStepOf` recebe `formatDateTime` como campo obrigatório, para não importar hook num módulo puro.
7. `USAGE_LIMIT_MAX_WAIT_MS` é copiado em `apps/runner/src/usage-limit.ts` (o runner não importa o contrato em tempo de execução), com teste de igualdade em `runnerConstants.test.ts`.

## Decisões tomadas sem você

| Decisão | Regra |
|---------|-------|
| Arquivo `run-now.ts` separado do orquestrador (desvio 1) | `repo_pattern`: o orquestrador não importa repositórios que as suítes não mockam |
| Helper `holdRunnersOnUsageLimit` compartilhado (desvio 2) | `least_impact` |
| Ciclo parado deixa o card `failed`, como o retry (desvio 3) | `repo_pattern` |
| Só `is_error: true` com texto de limite conta no `result` (desvio 4) | `least_impact`: evita falso positivo |
| Fallback do `assistant` sintético com saída não zero (desvio 5) | `least_impact` |
| Botão "Rodar agora" aparece com `activeRun.waitsForUsageLimit` e `notBefore` preenchidos, sem depender do relógio (recomendado pelo plano) | `spec` |
| Fixtures do parser são sintéticas; não havia log real à mão | `least_impact` |

## Pendências

- A fixture real de `~/.agent-board-runner/logs/<runId>.jsonl` não foi usada (não existe um log com limite nesta máquina). O formato exato que o `-p` emite no `stream-json` continua sendo o da descrição do plano.
- Referência 57096 não lida (decisão 14 do plano). O texto `out of extra usage` entra pelo padrão do plano.
- Ordem de deploy: API antes de instalar o runner novo.

## Validação (instrumentos)

| Afirmação | Instrumento |
|-----------|-------------|
| Lint e formato limpos | `pnpm check` → "Checked 1169 files. No fixes applied" |
| Typecheck dos workspaces tocados | `pnpm turbo run typecheck test --filter=app --filter=api --filter=runner --filter=@repo/kanban-contract --filter=@repo/sdk --filter=@repo/internationalization` → 18 tarefas, 0 falhas |
| Testes: contrato 402, API 1794, runner 253, app 1080, SDK 16, i18n 33 | mesmo comando, linhas "Tests ... passed" |
| `apiErrors` cobre os códigos novos | `apiErrorCodesTranslated.test.ts` dentro da suíte da API |
| Parser reconhece os oito textos e ignora throttle e spend limit | `apps/runner/__tests__/usageLimit.test.ts` |
| Runner fecha com `usage_limited` e manda `usageResetAt` | `runJob.test.ts` com o `stub-agent` e `STUB_USAGE_LIMIT` |
| Trava adia runs e entrega nada; trava vencida entrega | `runnerClaimTransaction.test.ts` com Firestore fake |
| `run-now` recusa dono diferente antes de soltar a trava | `orchestratorRunNow.test.ts` e `runRepositoryStartNow.test.ts` |

Não rodei `test:emulator` (exige JDK 21 e emulador). Não subi app nem browser.

## A verificar no `/test`

1. Selo "Limite do Claude · volta às HH:MM" no board e frase longa no detalhe, em claro e escuro, desktop e 390 px. Repro: semear no emulador `activeRun: { phase: "waiting_runner", notBefore: <agora + 2 h>, waitsForUsageLimit: true }` com a run `trigger: "usage_limit"`, `executor: "local"`, `runnerId: null`. Só testes de componente com `getByText` cobrem o texto; layout não foi medido.
2. "Rodar agora" na tela contra a API real: selo some, card passa a "Esperando runner". Dois cliques seguidos: o segundo mostra o texto de `CARD_RUN_NOT_WAITING`.
3. "Cancelar espera" abre o diálogo de parar e deixa o card "Parado por <login>".
4. Card `failed` com `lastRun.endReason: "usage_limited"` mostra o motivo novo; descoberta com o motivo novo mostra o texto de `discoveries.detail.failed.usage_limited`.
5. Ponta a ponta com o runner contra a API local e `agent.command` falso (`STUB_USAGE_LIMIT`): conferir a nota na linha do tempo, `usageLimitedUntil` nos runners e `notBefore` da run nova.
6. Runs de outra pessoa no mesmo board não são adiadas (coberto só com Firestore fake).

## Lacunas de teste conhecidas

- O índice do Firestore para a consulta de candidatos do `claimNext` não mudou, mas o emulador não rodou com a trava.
- `startNow` usa chaves com ponto (`activeRun.notBefore`) no `update` do card; o Firestore fake grava a chave literal, então o efeito real no documento só se prova no emulador.
- Nenhum teste de tela do botão "Rodar agora" disparando o `runNowMutation` pelo `useStageRunDialogs`.
