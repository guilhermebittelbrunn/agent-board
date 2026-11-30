# Revisão: firestore-read-budget

Revisão feita dentro de um `/cycle`, sem perguntas. Li o diff inteiro contra `docs/review-checklist.md`, conferi as
afirmações do `develop/handoff.md` no código e rodei só os gates estáticos. Não subi app, não rodei a suíte e não
abri navegador.

## Branch

- `feat/firestore-read-budget`, criada com `git switch -c` a partir de `guilhermebittelbrunn/fix-runner-mcp-get`
  (HEAD `1044ed8`, o mesmo de `main`). A branch de origem não tinha remoto nem commit próprio e o nome dela estava
  fora do padrão; o working tree e o rename já preparado no índice vieram junto.
- O diff cruza contrato, SDK, API, runner, app e i18n, então o projeto fica omitido (`feat/<title>`), como manda
  `.claude/rules/git-commits.md` para vários apps.
- Regex de validação do nome: `branch OK: feat/firestore-read-budget`.

## Revisão: firestore-read-budget

### 🔴 Bloqueante

Nenhum.

### 🟡 Atenção

- `apps/app/shared/lib/queryKeys.ts:36-40` e `apps/app/shared/providers/QueryProvider.tsx:22-37`: o cursor da
  lista e o do card ficam em queries que só recebem `setQueryData` e nunca têm observador. No TanStack Query 5.90 o
  gc dessas queries é agendado uma vez, na criação (`query.ts:192`), e `setData` não reagenda. Com o `gcTime` de
  5 min do provider, o cursor sumia 5 min depois da primeira gravação, a leitura seguinte saía sem cursor e o board
  lia todos os cards de novo, uma vez a cada 5 min por aba aberta. **Corrigido**: `queryKeys.boards.cardsCursors()`
  agrupa os dois cursores e o `QueryProvider` registra `setQueryDefaults(..., { gcTime: Infinity })` ao criar o
  client, antes da hidratação. Os dados dos cards continuam com o gc normal, e o hook já ignora o cursor quando a
  lista não está em cache.
- `apps/api/app/(routes)/boards/[id]/cards/route.ts:24-26`: o instante `at`, que volta como `since` na leitura
  seguinte, era tirado depois do `tick`. O guard lê a revisão antes do `tick`, e o `tick` pode demorar (fecha runs,
  promove, abre PR). Cada segundo de `tick` saía dos 60 s de sobreposição que protegem contra card perdido.
  **Corrigido**: `at` é tirado antes do `tick`, e o JSDoc da constante explica o motivo.

### 🟢 Sugestão / nit

- `apps/api/(shared)/lib/session-tracker.ts:83-98`: quando a entrada do cache já existe e o `lastSeenAt` venceu, o
  toque regrava a entrada e renova os 60 s. Numa instância que não fez a revogação, uma sessão revogada pode durar
  até perto de 120 s no pior caso, e não 60 s como diz o comentário de `GUARD_CACHE_TTL_MS`. Não mudei: o toque
  ocorre no máximo uma vez por janela de atividade e o efeito é pequeno. Se quiser o teto exato, basta não regravar
  a entrada que veio do cache.
- `apps/api/(shared)/lib/orchestrator/orchestrator.ts:488-499`: num board antigo, sem `activeRunCount`, o primeiro
  incremento parte do zero e não conta as runs que já estavam vivas. Se uma delas fechar antes de qualquer leitura do
  board com contador, a soma chega a 0 com uma run viva, e o `tick` deixa de procurar timeout naquele board até a run
  fechar. A janela é estreita: a primeira leitura da tela depois do deploy encontra o campo ausente e reconcilia, e o
  disparo sai de uma tela que acabou de ler o board. Não mudei.
- `apps/api/app/(routes)/account/route.ts:94`: o `catch` genérico transforma cota esgotada em 500
  `ACCOUNT_UPDATE_FAILED`. É código anterior, num caminho de escrita, fora do corte da spec.
- `apps/app/shared/lib/activityFocus.ts`: até o primeiro evento de foco, blur, visibilidade ou o fim do timer de
  ociosidade, o `focusManager` usa o padrão (aba visível conta como foco). Uma aba aberta já sem foco continua
  consultando até um desses eventos.
- `docs/PRE-PRODUCTION.md:377`: dizia que a consulta "ordena por `updatedAt`"; ela filtra por intervalo de
  `updatedAt`. **Corrigido** o texto.

### ✅ OK

- Escrita em card passa pelo `board-revision.ts`. A varredura (`boardRevisionWriters.test.ts`) procura `CARD_TABLE`
  e `collection("card")`, e conferi método a método: toda escrita em card de `card.repository`,
  `card-event.repository` e `run.repository`, e toda escrita de ciclo em `cycle.repository`, chama
  `bumpBoardInTransaction` ou `bumpBoardInBatch`. Ninguém usa o `update`/`create` herdado do `BaseRepository` em
  `cardRepository`, e nenhum caminho monta `card/<id>` como string. Comentário de pessoa não sobe revisão (D16).
- Heartbeat não sobe revisão: `recordTurns` só escreve em `run` e `runner`, e `runner.repository.ts` não importa
  `board-revision`. O claim também não toca o card.
- `activeRunCount` acompanha `run.active`: +1 no `enqueueOnCard`; 0 no fim com etapa encadeada (fecha uma, abre
  outra); −1 no fim sem próxima, inclusive `timeout` e `no_runner`, que passam por `finishOnCard`; −1 sem revisão
  quando o card já não aponta para a run; −1 no `stopOnCard` só se a run ainda estava viva; valor absoluto no
  `promote` e no `reconcileActiveCount`, os dois dentro de transação que lê o board e a consulta. Valor negativo ou
  ausente vira `null` no mapper e força consulta e reconciliação.
- Cache do guard: só guarda resultado positivo. Invalida em `revoke`, `revokeOthers`, `purgeAllByUid`,
  `activate`, `updateRole`, `remove`, `userRepository.create/update`. O papel no GitHub continua sendo resolvido a
  cada requisição, fora desse cache. O board não entra em cache (`findWithSync` toda vez). `resetGuardCache` roda em
  `beforeEach` nas duas configs do Vitest.
- `withFirestoreQuota` cobre os quatro guards e as seis rotas sem guard. Mapeei os 47 `route.ts`: os únicos sem
  wrapper são `health`, `health/ready` (já responde 503 próprio), o `GET`/`DELETE` do MCP e o catch-all, todos sem
  leitura de Firestore no caminho. O wrapper relança qualquer outro erro, então nada além de `RESOURCE_EXHAUSTED`
  vira 503.
- App: `requireSession` só manda para `/unavailable` com `FIRESTORE_QUOTA_EXCEEDED`; outro erro continua indo
  para o login. O interceptor do SDK compara o código exato. `/unavailable` fica fora do grupo autenticado, entra em
  `OPEN_PATHS` no proxy e não chama `requireSession`; o layout raiz usa `getAppSessionUser`, que devolve `null` sob
  cota, sem redirect. O `from` passa por `postAuthRedirectTarget`.
- i18n: nenhum texto solto na página nova nem no redirect; `apiErrors.FIRESTORE_QUOTA_EXCEEDED` existe; textos de
  runner em `boards.ts` batem com 30 s, 120 s e 5 min. As mensagens do CLI do runner seguem o padrão do CLI, sem
  dicionário.
- Comentários: nenhum cita artefato do fluxo, ID ou etapa. Os JSDoc novos explicam restrição externa (limite de
  500 escritas, gc do Admin SDK, relógio da escrita).
- Intervalos do runner coerentes: poll 30 s, 120 s depois de 5 min ocioso, recuo de falha com teto de 120 s;
  `RUNNER_ONLINE_WINDOW_MS` 180 s e `RUNNER_CLAIM_GRACE_MS` 4 min, ambos acima do poll ocioso.
- Merge da lista: `removedSlugs` sai da lista, cards alterados entram pelo slug, novos vão para o fim. A ordem na
  tela vem de `groupCardsByColumn`/`notReadyGroups`, que ordenam por `order`, então a posição no array não importa.
  Os `setQueryData` otimistas de `useBoardCardCrud` só trocam cards por id, sem card provisório que o merge deixaria
  para trás.
- Prefetch das páginas de board e card usa a mesma `queryKey` dos hooks e semeia o cursor.

### 👁 Verificar no `/test`

- Os três testes de emulador que não rodaram em lugar nenhum: `cardSyncRelocate.emulator.test.ts`,
  `orchestratorRuns.emulator.test.ts`, `runnerClaim.emulator.test.ts`. Repro: `pnpm --filter api test:emulator`
  com JDK 21, ou o job do CI. São a única prova de atomicidade card + board e do `FieldValue.increment`.
- Cursor depois de 5 min (correção desta revisão): abrir um board com uma etapa rodando, mexer na página por 6 min e
  conferir no DevTools que as chamadas a `/boards/<id>/cards` continuam levando `revision` e `since` e voltando
  `meta.mode: "unchanged"` ou `"changes"`, nunca `"full"` depois da primeira.
- `activeRunCount` volta a 0 no documento do board depois de disparar e parar uma etapa, e depois de uma etapa que
  termina com `no_runner` (runner desligado, esperar 4 min). Repro: emulador + leitura do documento `board/<id>`.
- Timeout continua sendo detectado: com uma run viva e prazo vencido, a próxima leitura da lista fecha a run com
  `timeout`.
- F1 a F9 do plano, como o handoff lista (polling de 15 s com `unchanged`, `post_update` atualizando card e linha do
  tempo, pausa sem foco, com aba oculta e após 5 min parado, `changes` ao mover, `removedSlugs` ao descartar
  rascunho, `/pt-br/unavailable` em light, dark e 375 px, 503 interceptado levando a `/pt-br/unavailable?from=...` e
  "Tentar de novo" voltando, 500 sem corpo sem redirect, runner ocioso online depois de 5 min).
- Cota esgotada no meio de uma ferramenta do MCP, não só no guard: interceptar ou mockar `RESOURCE_EXHAUSTED` numa
  leitura feita pelo handler da ferramenta e conferir 503 com o corpo do código, não um erro JSON-RPC.
- Redirect real do layout autenticado com `/auth/me` em 503 (hoje só `serverGuards.test.ts` com client mockado).
- Texto do horário de retorno em outro fuso que não `America/Sao_Paulo` e em tela pequena.
- Decisão da spec que muda uso: a tela para de consultar quando a janela perde o foco. Quem acompanha o board num
  segundo monitor enquanto trabalha no editor deixa de ver as atualizações até voltar à janela. Vale registrar como
  o comportamento se apresenta na prática.

## Correções aplicadas

| arquivo | o que mudou |
|---|---|
| `apps/app/shared/lib/queryKeys.ts` | `cardsCursors()` novo; `cardsCursor` e `cardCursor` passam a derivar dele (mesmas chaves de antes) |
| `apps/app/shared/providers/QueryProvider.tsx` | `setQueryDefaults(queryKeys.boards.cardsCursors(), { gcTime: Number.POSITIVE_INFINITY })` na criação do client |
| `apps/api/app/(routes)/boards/[id]/cards/route.ts` | `at` calculado antes do `tickSafely`; JSDoc de `CHANGES_OVERLAP_MS` diz por quê |
| `docs/PRE-PRODUCTION.md` | "ordena por `updatedAt`" → "por intervalo de `updatedAt`" |

## Raio de impacto

- `GET /boards/[id]/cards` e `GET /boards/[id]/cards/[slug]` ganharam `meta`; sem `revision` na query, `data`
  continua igual. `list()` e `findBySlug()` do SDK não mudaram, então a página de novo ciclo e o e2e seguem iguais.
- `claimNext` (só a rota de claim e testes), `applySync(boardId, writes)` (só a rota de sync e testes) e
  `tick(board, now, sync)` (terceiro argumento opcional) mudaram de assinatura. Não há outro chamador.
- `BoardAuthContext` ganhou `boardSync`; as rotas que não usam o campo não mudam.
- `@repo/kanban-contract` exporta `firestoreQuota` e as constantes novas do runner; o runner usa cópias com teste de
  igualdade.

## Divergências da spec

- `RUNNER_CLAIM_GRACE_MS` sobe de 2 para 4 min (D6). A spec não previa, mas sem isso um runner ocioso em poll de
  120 s perderia a etapa.
- O horário de retorno da cota segue a meia-noite de `America/Los_Angeles` (D9), e não 08:00 UTC fixo como a spec
  escreve. No horário de verão americano a cota volta às 07:00 UTC.

## Lacunas de teste

- Atomicidade card + board e `FieldValue.increment` só nos testes de emulador: continua aberta, para o `/test` ou o
  CI.
- Invalidação do perfil em `userRepository.create/update` sem teste próprio: continua aberta.
- `ServiceUnavailableRedirect` só com `apiClient` mockado: continua aberta, cobre-se no navegador.
- Nova: nenhum teste prova que o cursor sobrevive ao gc. Um teste com `QueryClient` criado como no provider e
  `vi.advanceTimersByTime` acima de 5 min fecharia.
- Nova, baixa: nada prova que `at` vem antes do `tick`. Um mock de `tickSafely` que avança o relógio fecharia.

## Decisões em aberto

Nenhuma que precise de pergunta. As notas 🟢 de sessão revogada até ~120 s e da janela de migração do contador
ficam registradas sem mudança; a recomendação é manter como está.

## Gates

- `pnpm check`: "Checked 986 files in 429ms. No fixes applied."
- `pnpm turbo run typecheck` em `@repo/kanban-contract`, `@repo/sdk`, `api`, `runner`, `app` e
  `@repo/internationalization`: 6/6 ok (4 do cache, `api` e `app` rodaram depois das correções).
- Cobertura do `apiErrors` e arquivos ligados às correções, rodados um a um:
  `pnpm --filter api exec vitest run apiErrorCodes firestoreErrors cardReadBudget` → 3 arquivos, 25 testes ok;
  `pnpm --filter app exec vitest run cardPolling mergeCardChanges` → 2 arquivos, 9 testes ok.
- Varredura de segredo em `docs/features/firestore-read-budget/`, `specs/` e nas docs alteradas: nada encontrado. O
  único identificador de ambiente é o id do projeto de produção no comando de deploy de índices do
  `docs/PRE-PRODUCTION.md`. É um nome de projeto, não uma credencial, e o comando exige login no Firebase.

## Plano de commits

Antes do primeiro: `git diff --cached --stat` mostra só o rename de `backlog-approval`, que pertence ao commit 1.

1. `docs(specs): archive backlog-approval`
   - `specs/features/backlog-approval.md` → `docs/features/backlog-approval/spec.md` (já no índice)
   - `specs/BACKLOG.md`, `specs/reference/AUDIT.md`
   - `specs/features/cloud-routines-runner.md`, `specs/features/cycle-runs.md`, `specs/features/cycle-schedule.md`,
     `specs/features/melhorar-a-organizacao-de-status.md`, `specs/features/spec-discovery.md`,
     `specs/features/firestore-read-budget.md`
   - `docs/features/melhorar-a-organizacao-de-status/analyze/plan.md`
2. `feat(kanban-contract): add runner poll intervals and the firestore quota code`
   - `packages/kanban-contract/src/runner.ts`, `packages/kanban-contract/src/firestoreQuota.ts`,
     `packages/kanban-contract/src/index.ts`
   - `packages/kanban-contract/__tests__/runner.test.ts`, `packages/kanban-contract/__tests__/firestoreQuota.test.ts`
3. `feat(sdk): read board cards and a card only when the board revision changed`
   - `packages/sdk/src/actions/boardCard/action.ts`, `packages/sdk/src/types/board/card.ts`
4. `feat(sdk): add an error code listener to the client`
   - `packages/sdk/src/client/base.ts`, `packages/sdk/__tests__/onErrorCode.test.ts`
5. `feat(api): answer 503 FIRESTORE_QUOTA_EXCEEDED when the firestore quota runs out`
   - `apps/api/(shared)/infra/firestore-errors.ts`, `apps/api/(shared)/lib/firestore-quota.ts`,
     `apps/api/(shared)/lib/agent-contract/agent-guard.ts`
   - `apps/api/app/(routes)/auth/me/route.ts`, `apps/api/app/(routes)/auth/session/route.ts`,
     `apps/api/app/(routes)/auth/sign-in/route.ts`, `apps/api/app/(routes)/auth/sign-in/github/route.ts`,
     `apps/api/app/(routes)/github/webhook/route.ts`, `apps/api/app/(routes)/runner/register/route.ts`
   - `apps/api/__tests__/firestoreErrors.test.ts`, `apps/api/__tests__/firestoreFixtures.ts`,
     `apps/api/__tests__/routeQuotaCoverage.test.ts`, `apps/api/__tests__/agentToolsRoutes.test.ts`,
     `apps/api/__tests__/mcpRoute.test.ts`, `apps/api/__tests__/authMeRoute.test.ts`
6. `feat(api): move the board revision and live run count with every card and cycle write`
   - `apps/api/(shared)/repositories/board-revision.ts`, `apps/api/(shared)/repositories/card.repository.ts`,
     `apps/api/(shared)/repositories/card-event.repository.ts`, `apps/api/(shared)/repositories/run.repository.ts`,
     `apps/api/(shared)/repositories/cycle.repository.ts`, `apps/api/app/(routes)/boards/[id]/cards/sync/route.ts`
   - `apps/api/__tests__/boardRevisionWriters.test.ts`, `apps/api/__tests__/boardRevisionWrites.test.ts`,
     `apps/api/__tests__/fakeFirestore.ts`, `apps/api/__tests__/cardSyncRelocate.emulator.test.ts`,
     `apps/api/__tests__/orchestratorRuns.emulator.test.ts`
7. `feat(api): cache session and profile reads in the session guard for 60 seconds`
   - `apps/api/(shared)/lib/guard-cache.ts`, `apps/api/app/(guards)/session.ts`,
     `apps/api/(shared)/lib/session-tracker.ts`, `apps/api/(shared)/repositories/session.repository.ts`,
     `apps/api/(shared)/repositories/user.repository.ts`, `apps/api/(shared)/repositories/board-member.repository.ts`
   - `apps/api/vitest.config.mts`, `apps/api/vitest.emulator.config.mts`, `apps/api/__tests__/resetGuardCache.setup.ts`
   - `apps/api/__tests__/sessionGuard.test.ts`, `apps/api/__tests__/sessionTracker.test.ts`,
     `apps/api/__tests__/sessionRepository.test.ts`
8. `feat(api): read board counters and cache the member in the board guard`
   - `apps/api/(shared)/mappers/board.mapper.ts`, `apps/api/(shared)/repositories/board.repository.ts`,
     `apps/api/(shared)/lib/board-access.ts`, `apps/api/app/(guards)/board.ts`
   - `apps/api/__tests__/boardAccess.test.ts`, `apps/api/__tests__/boardCredentialsRoutes.test.ts`,
     `apps/api/__tests__/boardMembersRoutes.test.ts`, `apps/api/__tests__/boardsRoutes.test.ts`,
     `apps/api/__tests__/cardEventsRoutes.test.ts`, `apps/api/__tests__/cardRunsRoutes.test.ts`,
     `apps/api/__tests__/specApprovalRoutes.test.ts`, `apps/api/__tests__/specDraftRoutes.test.ts`
9. `feat(api): skip the run query in tick when the board has no live run`
   - `apps/api/(shared)/lib/orchestrator/orchestrator.ts`, `apps/api/(shared)/lib/orchestrator/tick-safely.ts`,
     `apps/api/app/(routes)/boards/[id]/cycles/[cycleId]/route.ts`
   - `apps/api/__tests__/orchestratorTick.test.ts`
10. `feat(api): answer card reads with nothing or only the changed cards`
    - `apps/api/(shared)/validation/card.schema.ts`, `apps/api/app/(routes)/boards/[id]/cards/route.ts`,
      `apps/api/app/(routes)/boards/[id]/cards/[slug]/route.ts`, `firestore.indexes.json`
    - `apps/api/__tests__/cardReadBudget.test.ts`, `apps/api/__tests__/boardCardsRoutes.test.ts`,
      `apps/api/__tests__/firestoreIndexes.test.ts`, `apps/api/__tests__/fakeCardRepository.ts`
11. `feat(api): check the runner token inside the claim transaction`
    - `apps/api/(shared)/lib/runner/runner-guard.ts`, `apps/api/(shared)/repositories/runner.repository.ts`,
      `apps/api/app/(routes)/runner/claim/route.ts`
    - `apps/api/__tests__/runnerClaim.test.ts`, `apps/api/__tests__/runnerClaim.emulator.test.ts`,
      `apps/api/__tests__/runnerClaimTransaction.test.ts`, `apps/api/__tests__/runnerRoutes.test.ts`
12. `feat(runner): poll every 30 seconds and back off to 2 minutes when idle`
    - `apps/runner/src/api.ts`, `apps/runner/src/cli.ts`, `apps/runner/src/poll.ts`, `apps/runner/src/supervisor.ts`
    - `apps/runner/__tests__/poll.test.ts`, `apps/runner/__tests__/session.test.ts`,
      `apps/runner/__tests__/runnerConstants.test.ts`
13. `feat(app): poll every 15 seconds and pause without focus or activity`
    - `apps/app/shared/lib/activityFocus.ts`
    - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/hasActiveRun.ts`,
      `.../boards/(components)/cycleRefetch.ts`, `.../boards/(hooks)/useListBoardCycles.tsx`,
      `.../boards/(hooks)/useFindBoardCycleById.tsx`, `.../boards/(hooks)/useListRunners.tsx`
    - `apps/app/__tests__/activityFocus.test.ts`, `apps/app/__tests__/hasActiveRun.test.ts`
14. `feat(app): read only the cards that changed since the last read`
    - `apps/app/shared/lib/queryKeys.ts`, `apps/app/shared/providers/QueryProvider.tsx`
    - `.../boards/(components)/mergeCardChanges.ts`, `.../boards/(hooks)/useListBoardCards.tsx`,
      `.../boards/(hooks)/useFindBoardCardBySlug.tsx`, `.../boards/(pages)/[id]/page.tsx`,
      `.../boards/(pages)/[id]/cards/[slug]/page.tsx`
    - `apps/app/__tests__/mergeCardChanges.test.ts`, `apps/app/__tests__/cardPolling.test.tsx`
15. `feat(app): show the service unavailable page when the firestore quota runs out`
    - `apps/app/proxy.ts`, `apps/app/lib/server/authSession.ts`, `apps/app/app/[locale]/clientLayout.tsx`,
      `apps/app/shared/components/ServiceUnavailableRedirect.tsx`, `apps/app/app/[locale]/(service)/` (layout,
      `unavailable/page.tsx`, `unavailable/ServiceUnavailableClient.tsx`)
    - `apps/app/__tests__/serviceUnavailablePage.test.tsx`, `apps/app/__tests__/proxy.test.ts`,
      `apps/app/__tests__/serverGuards.test.ts`, `apps/app/__tests__/authHeaderOwnership.test.tsx`
16. `feat(internationalization): add the service unavailable copy and the new runner intervals`
    - `packages/internationalization/translations/apps/app/pages/common/serviceUnavailable.ts`,
      `.../pages/common/index.ts`, `.../pages/common/routes/index.ts`, `.../pages/common/boards.ts`,
      `packages/internationalization/translations/packages/shared/utils.ts`
17. `docs(board): document runner intervals, the claim and the board counters`
    - `docs/board/CONTRACT.md`, `docs/board/ARCHITECTURE.md`
18. `docs: record the card changes index and the new runner read budget`
    - `docs/PRE-PRODUCTION.md`
19. `docs(features): firestore-read-budget`
    - `docs/features/firestore-read-budget/`

`.../boards/` abrevia `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/`. Título de PR sugerido:
`feat: cut firestore reads and add the service unavailable page`.

### Commits realizados

Branch `feat/firestore-read-budget`, a partir de `1044ed8`. O rename da `backlog-approval` entrou no primeiro commit, e a nota de entrega que a auditoria escreveu na spec arquivada ficou fora dele; foi para um commit próprio, sem reescrever o histórico. Este arquivo entra no commit `docs(features): firestore-read-budget`, o último da lista.

- `f692b77` docs(specs): archive backlog-approval
- `4b21901` feat(kanban-contract): add runner poll intervals and the firestore quota code
- `369d4af` feat(sdk): read board cards and a card only when the board revision changed
- `ea23fe2` feat(sdk): add an error code listener to the client
- `8c0f088` feat(api): answer 503 FIRESTORE_QUOTA_EXCEEDED when the firestore quota runs out
- `ebf5056` feat(api): move the board revision and live run count with every card and cycle write
- `5dadd4f` feat(api): cache session and profile reads in the session guard for 60 seconds
- `dea0efe` feat(api): read board counters and cache the member in the board guard
- `9ed29f1` feat(api): skip the run query in tick when the board has no live run
- `2eaf870` feat(api): answer card reads with nothing or only the changed cards
- `b3e1280` feat(api): check the runner token inside the claim transaction
- `5f756d0` feat(runner): poll every 30 seconds and back off to 2 minutes when idle
- `49059e4` feat(app): poll every 15 seconds and pause without focus or activity
- `a5cb83f` feat(app): read only the cards that changed since the last read
- `2c0c462` feat(app): show the service unavailable page when the firestore quota runs out
- `7416f3b` feat(internationalization): add the service unavailable copy and the new runner intervals
- `4bce4ea` docs(board): document runner intervals, the claim and the board counters
- `9d57b51` docs: record the card changes index and the new runner read budget
- `0ba157b` docs(specs): add the delivery note to the archived backlog-approval spec
