# Handoff do /develop: executor na nuvem

A etapa implementou as seções 1 a 10 do plano na ordem contrato, API, app, i18n e docs. Nada foi commitado.
O `/review` define os commits.

## Blueprint para arquivos

**Contrato (`packages/kanban-contract`)**
- `src/run.ts`: executor `cloud`, `endReason` `cloud_unauthorized` e `cloud_rate_limited`, `StageDispatchFailure`
  e `endReason` opcional em `StageDispatchResult`, `baseBranch` em `StageDispatch`. `RETRYABLE_END_REASONS` ficou
  como estava.
- `src/credential.ts`: `chooseStageExecutor` aceita `hasCloudTask`; a nuvem vem depois do runner local e do fake do
  emulador, e antes das recusas.
- `src/scheduledTask.ts` (novo, exportado no `index.ts`): `buildScheduledTaskFireText` e `SCHEDULED_TASK_PROMPT`.
- Testes: `credential.test.ts`, `run.test.ts`, `scheduledTask.test.ts` (novo).

**API (`apps/api`)**
- `env.ts` e `.env.example`: `API_PUBLIC_URL` opcional (`z.url()`, vazio vira `undefined`).
- `(shared)/lib/orchestrator/cloud-config.ts` (novo): `cloudSettings()` devolve a chave e a URL, ou `null`.
- `(shared)/lib/orchestrator/cloud-executor.ts` (novo): adapter. O header beta, a versão da API e o timeout de 10 s
  moram só aí. `toDispatchResult` é exportada.
- `executor.ts`: `getStageExecutor("cloud")` devolve o adapter ou `null` sem chave ou sem `API_PUBLIC_URL`.
- `executor-mode.ts` e `executor-choice.ts`: `hasCloudTask` chega ao contrato. `chooseExecutorFor` ganhou o
  parâmetro `scope` (`boardId`, `stageKey`); `resolveExecutorFor` ganhou `boardId`; `executorsForRuns` ganhou
  `boardId`. A leitura de `listOwned` é uma por pessoa, só para quem não tem runner capaz online e só para run de
  card. Sem chave ou sem URL, nenhuma leitura.
- Chamadores com escopo: `cards/[slug]/runs/route.ts`, `drafts/route.ts` (etapa `spec`), `orchestrator.ts`
  (`resumeAfterAnswer` e `pumpBoard`), `cycle.ts`, `pull-request-actions.ts`. Fora do plano, passei o escopo
  também em `pull-request-conflict.ts` (o auto-resolve de conflito escolhe executor da mesma forma). Descobertas
  ficam sem escopo.
- `resolveExecutorFor(…, boardId)`: `boards/[id]/route.ts`, `reload`, `stage-settings`, `discovery-settings` e,
  fora do plano, `flow-settings`. A lista de boards não mudou.
- `decide.ts`: `toStageDispatch` leva `baseBranch` e recebe `config`; novo `promotedPhase`, que dá `running` para
  `fake` e `cloud` e `waiting_runner` para o resto.
- `orchestrator.ts` (`pumpBoard`): grava `sessionUrl` e fecha o run com o `endReason` do resultado.
- `credential.repository.ts`: `openScheduledTask`, `recordCheck`. `run.repository.ts`: `setSessionUrl` e
  `promotedRun` usa `promotedPhase`.
- Rota `credentials/scheduled-tasks/[stageKey]/route.ts`: resolve a etapa por `stageRunnersOf`, então `spec` vale.
- Testes: `cloudExecutor.test.ts` (novo), `executorChoice.test.ts`, `orchestratorTick.test.ts`,
  `orchestratorDecide.test.ts`, `boardCredentialsRoutes.test.ts`, e ajustes de argumento em `cardRunsRoutes`,
  `specDraftRoutes`, `orchestratorResumeAfterAnswer` e `fakeExecutor`.

**App (`apps/app`, em `boards/(components)`)**
- `ScheduledTaskTable.tsx`: linha "Rascunhos" antes das etapas; badge "Recusada" com a data da conferência.
- `ScheduledTaskGuide.tsx` (novo): `<details>` com os passos, o host de `NEXT_PUBLIC_API_URL` e o prompt com
  botão de copiar. `RunnerCommandLine.tsx` ganhou a prop `multiline`.
- `ScheduledTaskSection.tsx` recebe `apiUrl`; `BoardCredentialsClient.tsx` passa `API_URL`.
- `cardRunReason.ts`: casos `cloud_unauthorized` e `cloud_rate_limited` com o nome da coluna.
- Testes: `scheduledTaskSection.test.tsx`, `cardRunActions.test.tsx`.

**i18n**: `boards.ts` ganhou `runReason.cloudUnauthorized`/`cloudRateLimited`, `cloud.status.rejected`,
`cloud.tokenRejected`, o bloco `cloud.guide` e a nova `description` (sem a frase "só no runner local"). O mapa
`discoveries.detail.failed` também ganhou os dois motivos, porque o tipo é indexado por `RunEndReason`.

**Docs e kit**: `.claude/rules/board-mode.md` e `kit/.claude/rules/board-mode.md` (caminho HTTP das ferramentas na
nuvem), `kit/README.md`, `docs/board/CONTRACT.md` (seção "Disparo da nuvem"), `docs/board/ARCHITECTURE.md`,
`docs/SETUP.md`, `docs/PRE-PRODUCTION.md`.

## Contrato e raio de impacto

- `StageDispatch.baseBranch` é campo novo e obrigatório. Quem monta um `StageDispatch` fora de `toStageDispatch`
  (hoje só o teste do fake executor) precisa preencher.
- `executorsForRuns` ganhou um 4º argumento obrigatório (`boardId`); o único chamador é o `pumpBoard`.
- `RunEndReason` ganhou dois valores. Todo mapa indexado por ele precisa cobri-los (o typecheck apontou só
  `discoveries.detail.failed`).
- Sem mudança no SDK.

## Códigos de erro

Nenhum `error.code` HTTP novo. `pnpm --filter api test apiErrorCodes`: 2 testes passando.

## Decisões tomadas

- Seguiu-se o plano, incluindo D1 a D19. Nada ficou em aberto.
- `cloudSettings()` vive em arquivo próprio para que `executor-mode.ts` e os testes que não mockam `@/env` não
  carreguem o env.
- `recordCheck` falho não derruba o disparo: o `/fire` já saiu, e retentar dispararia duas sessões. O erro vira
  uma linha de log com `boardId`, `runId` e `stageKey`.
- Descoberta de specs não recebe escopo de nuvem e `executorsForRuns` só considera a nuvem para `kind === "card"`
  (D12 e D16).
- `promotedPhase` ficou em `decide.ts` (função pura) em vez de dentro do repositório, para ter teste sem Firestore.

## Desvios do plano

- `pull-request-conflict.ts` e `flow-settings/route.ts` entraram no escopo da escolha do executor (o plano não os
  listava, mas usam as mesmas funções).
- `baseBranch` veio do `board.config.baseBranch` dentro de `toStageDispatch`, como o plano descreve em 10.3; a
  porta `baseBranchOf` do rascunho 4.1 não existe.
- O teste do `promotedRun` está em `orchestratorDecide.test.ts` (sobre `promotedPhase`), não em
  `orchestratorTick.test.ts`, porque o tick mocka `promote`.

## Validação (o que foi medido)

| Afirmação | Instrumento |
|-----------|-------------|
| Tipos fecham nos workspaces afetados | `pnpm turbo run typecheck test`: 26 tarefas, todas com sucesso |
| Lint e formato limpos | `pnpm check`: "Checked 1144 files", sem erros |
| Contrato | `pnpm --filter @repo/kanban-contract test`: 25 arquivos, 381 testes antes dos novos; depois de adicionar, o turbo passou |
| API | `pnpm --filter api test`: 130 arquivos, 1702 testes passando (rodada completa antes do ajuste de lint) |
| App | `pnpm --filter app test`: 125 arquivos, 1042 testes passando |
| `apiErrors` cobre os códigos | `pnpm --filter api test apiErrorCodes`: 2 passando |
| Adapter manda `Authorization`, `anthropic-beta`, `anthropic-version`, corpo `{ text }` e guarda a URL da sessão | `__tests__/cloudExecutor.test.ts` com `fetch` simulado |
| 401, 403 e 404 viram `cloud_unauthorized` e marcam `rejected`; 429 vira `cloud_rate_limited` sem tocar a credencial; 5xx, rede e timeout viram `dispatch_failed` | mesmo arquivo |
| Fire URL e tokens não vão para o log | mesmo arquivo, asserção sobre `logEvent` |
| `pumpBoard` grava `sessionUrl` e fecha com o `endReason` do resultado | `__tests__/orchestratorTick.test.ts`, bloco "dispatch of a cloud run" |
| Uma leitura de `listOwned` por pessoa sem runner; nenhuma com runner online, sem chave ou para descoberta | `__tests__/executorChoice.test.ts` |
| `PUT …/scheduled-tasks/spec` salva com `cloud` em `specAuthoring.runners`, responde 409 sem ele, 404 para chave desconhecida | `__tests__/boardCredentialsRoutes.test.ts` |
| Tabela mostra "Rascunhos" primeiro, badge "Recusada" e o guia com host e botão de copiar | `__tests__/scheduledTaskSection.test.tsx` |
| Textos dos dois motivos novos com o nome da coluna | `__tests__/cardRunActions.test.tsx` |

Não subi app, emulador nem browser.

## A verificar no /test

1. Disparo real na nuvem (sinal de pronto da spec): exige API pública com `API_PUBLIC_URL`, conta claude.ai e
   tarefa criada pelo guia. Nenhum teste chamou a Anthropic; o formato da resposta e o header beta vêm só da
   documentação. Repro: runner offline, tarefa cadastrada numa etapa, arrastar o card, conferir `run.executor`,
   `run.sessionUrl` e o commit na branch.
2. Se a sessão obedece ao `SCHEDULED_TASK_PROMPT` (lê só os campos listados, faz push só na branch do card, chama
   as ferramentas por HTTP). Só o disparo real mostra.
3. Aparência da tela, em light, dark, desktop e mobile: linha "Rascunhos", badge "Recusada", guia aberto e
   fechado, bloco do prompt com rolagem (`max-h-64`). Os testes de componente conferem texto, não layout.
4. Cartões com `lastRun.endReason` `cloud_unauthorized` e `cloud_rate_limited` gravados no emulador mostram o
   texto do motivo.
5. No emulador, com tarefa cadastrada, o fake continua atendendo e nada chama a Anthropic (coberto por teste de
   unidade do contrato, não por execução).
6. Em produção, sem `API_PUBLIC_URL`, a API sobe e a etapa só-nuvem termina com `no_credential`.

## Lacunas de teste conhecidas

- `openScheduledTask` e `recordCheck` (repositório) não têm teste: usam Firestore, e o plano não pediu emulador.
  A lógica de decifrar e validar é a mesma já coberta por `secretBox` e `scheduledTaskInputSchema`.
- `getStageExecutor("cloud")` e `cloudSettings()` não têm teste próprio.
- O mapper de `run` já lê `cloud` pelo `oneOf(STAGE_EXECUTOR_KINDS, …)`; não escrevi teste novo para isso.
