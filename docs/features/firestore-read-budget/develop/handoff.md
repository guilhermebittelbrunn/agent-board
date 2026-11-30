# Handoff do develop: firestore-read-budget

Implementação do plano `analyze/plan.md` dentro de um `/cycle`, sem perguntas. Nada foi commitado. O índice do
git continua só com o rename que já estava preparado por outra etapa (`git diff --cached --stat` mostra só
`backlog-approval.md => docs/features/backlog-approval/spec.md`).

## Desvios do plano

1. A página `/unavailable` não entra em `PANEL_PAGE_TITLES`. O plano mandava registrar, mas
   `__tests__/panelTitles.test.ts` exige que o mapa tenha exatamente as telas de `(authenticated)/(common)/(pages)`,
   e a página fica fora desse grupo de propósito (D2). Registrar quebraria o teste. A página exporta o próprio
   `generateMetadata` com `routes.serviceUnavailable` ("Serviço indisponível").
2. `tick(board, now, sync)` em vez de `tick(board, sync, now)`. A ordem do plano quebraria as chamadas
   `tick(board, now)` dos testes de emulador, que não consigo rodar aqui. O terceiro argumento é opcional e `null`
   mantém o comportamento antigo.
3. A revisão do board é gravada com `set(..., { merge: true })`, não com `update`. Com `update`, uma escrita de card
   falharia inteira (NOT_FOUND) se o documento do board faltasse, e vários testes de emulador gravam cards sem board.
   O custo é que um card sem board cria um documento de board só com os contadores; em produção card sem board não
   existe. Também por isso, cada transação faz uma escrita só no board: o `runningCycleId` do ciclo e o
   `runsPumpedAt` da promoção vão no mesmo `set` da revisão (`extra` em `bumpBoardInTransaction`).
4. `tickSafely` relança `RESOURCE_EXHAUSTED` em vez de engolir. Antes, a cota esgotada no `tick` era engolida e a
   leitura seguinte da rota esperava outra rodada de retry do Admin SDK antes do 503. Qualquer outro erro do `tick`
   continua só no log.
5. `runRepository.promote` grava `activeRunCount = runs.length`. A transação já lê todas as runs ativas do board, e
   promover não muda a contagem, então o valor é exato e sai de graça. Não estava no plano.
6. `applySync` passou a receber o `boardId` (`applySync(boardId, writes)`), porque uma escrita `update`/`relocate`
   não carrega o board. O lote de sync usa 499 escritas de card para sobrar uma para a revisão.
7. O `claimNext` também grava `lastSeenAt` quando o runner está ocupado com uma run viva (antes quem gravava era o
   guard, em qualquer poll). Sem isso, um runner ocupado só apareceria online pelo heartbeat.

Nenhuma decisão do plano estava errada a ponto de reverter; os itens 1 e 2 corrigem detalhes do blueprint que
contradiziam testes existentes.

## Blueprint → arquivos

Contrato (`packages/kanban-contract`)
- `src/runner.ts`: `RUNNER_POLL_MS` 30 s, `RUNNER_IDLE_POLL_MS` 120 s, `RUNNER_IDLE_AFTER_MS` 5 min,
  `RUNNER_HEARTBEAT_MS` 30 s, `RUNNER_ONLINE_WINDOW_MS` 180 s, `RUNNER_CLAIM_GRACE_MS` 4 min.
- `src/firestoreQuota.ts` (novo, exportado no `index.ts`): `FIRESTORE_QUOTA_EXCEEDED`, `FIRESTORE_QUOTA_TIME_ZONE`,
  `nextFirestoreQuotaReset`.

SDK (`packages/sdk`)
- `types/board/card.ts`: `CardListCursor`, `CardListMeta`, `CardChangesDTO`, `CardIfChangedDTO`.
- `actions/boardCard/action.ts`: `listChanges`, `findBySlugIfChanged`. `list()` e `findBySlug()` sem mudança.
- `client/base.ts`: `onErrorCode(code, callback)`.

API (`apps/api`)
- Cota: `(shared)/infra/firestore-errors.ts` (`isFirestoreQuotaError`, `isIndexMissingError`),
  `(shared)/lib/firestore-quota.ts` (`withFirestoreQuota`). Aplicado em `requireSessionApi` (e por ele em
  `requireBoardApi`), `requireRunnerApi`, `requireRunnerToken` e `requireAgentApi`, e nas seis rotas sem guard
  (`auth/me`, `auth/sign-in`, `auth/sign-in/github`, `auth/session` GET e DELETE, `runner/register`,
  `github/webhook`).
- Revisão: `(shared)/repositories/board-revision.ts` (novo), chamado por `card.repository`, `card-event.repository`,
  `run.repository` e `cycle.repository`. `appendAgentEvent` sempre grava `updatedAt` no card.
- Leitura por diferença: `card.schema.ts` (`parseCardListQuery`, `parseCardDetailQuery`),
  `cardRepository.listChangedSince` (devolve `null` com `FAILED_PRECONDITION`), `boardRepository.findWithSync`,
  `board.mapper.ts` (`BoardSyncState`, `toBoardSyncState`), rotas `boards/[id]/cards` e `boards/[id]/cards/[slug]`.
  `firestore.indexes.json` declara `card` (`boardId`, `updatedAt`).
- `tick`: `orchestrator.ts` (`liveRunsOf`), `tick-safely.ts`, `runRepository.reconcileActiveCount`. A rota de ciclo
  também passa `ctx.boardSync`.
- Cache do guard: `(shared)/lib/guard-cache.ts` (novo); leitura em `session.ts` (perfil), `session-tracker.ts`
  (sessão) e `board-access.ts` (membro); invalidação em `session.repository` (`revoke`, `revokeOthers`,
  `purgeAllByUid`), `user.repository` (`create`, `update`) e `board-member.repository` (`activate`, `updateRole`,
  `remove`). `vitest.config.mts` e `vitest.emulator.config.mts` ganharam o setup `resetGuardCache.setup.ts`.
- Claim: `requireRunnerToken` em `runner-guard.ts`, `runnerRepository.claimNext({ runnerId, matches }, ...)`,
  rota `runner/claim`.

Runner (`apps/runner`)
- `src/poll.ts`: cópias `POLL_MS`/`IDLE_POLL_MS`/`IDLE_AFTER_MS`, `nextIdleWait`, `failureBackoff` (teto 120 s),
  `failureMessage`. `src/api.ts`: `isFirestoreQuotaExceeded`. `src/supervisor.ts`: heartbeat padrão 30 s.
  `src/cli.ts`: poll padrão 30 s e a mensagem de início com o recuo.

App (`apps/app`)
- `proxy.ts`: `OPEN_PATHS = ["/unavailable"]`.
- `lib/server/authSession.ts`: `requireSession` manda para `/{locale}/unavailable` com `FIRESTORE_QUOTA_EXCEEDED`;
  `getAppSessionUser` devolve `null`.
- `app/[locale]/(service)/layout.tsx`, `unavailable/page.tsx` (calcula o horário no servidor e lê `from` dos
  `searchParams`), `unavailable/ServiceUnavailableClient.tsx`.
- `shared/components/ServiceUnavailableRedirect.tsx`, montado no `clientLayout.tsx`.
- `shared/lib/activityFocus.ts` + `QueryProvider.tsx` (`focusManager.setEventListener`).
- `shared/lib/queryKeys.ts`: `cardsCursor`, `cardCursor`.
- Hooks `useListBoardCards`, `useFindBoardCardBySlug` (cursor), `useListBoardCycles`, `useFindBoardCycleById`,
  `useListRunners` (15 s e `refetchOnWindowFocus` só com polling ligado). `hasActiveRun.ts` e `cycleRefetch.ts` a
  15 s. `mergeCardChanges.ts` (novo). `page.tsx` do board e do card prefetcham pelas actions novas e semeiam o cursor.

i18n (`packages/internationalization`)
- `pages/common/serviceUnavailable.ts` (novo) registrado em `common/index.ts`; `routes.serviceUnavailable`;
  `apiErrors.FIRESTORE_QUOTA_EXCEEDED`; textos de runner em `boards.ts` (30 segundos e 2 minutos depois de 5
  minutos; "para em até 30 segundos").

Docs: `docs/board/CONTRACT.md` (janelas, heartbeat, claim) e `docs/board/ARCHITECTURE.md` (campos do board).
`docs/PRE-PRODUCTION.md` não foi editado por mim.

## Contrato e raio de impacto

- `GET /boards/[id]/cards` ganhou `meta` ao lado de `data`; sem cursor, `data` continua `CardDTO[]` completo.
  `GET /boards/[id]/cards/[slug]` ganhou `meta` e só devolve `data: null` quando o app manda `revision` igual.
  Consumidores que leem só `data` (página de novo ciclo, e2e) não mudam.
- `claimNext` mudou de assinatura e de retorno (`{ refused }`). Só a rota de claim e os testes chamam.
- `applySync` mudou de assinatura. Só a rota de sync e os testes chamam.
- `tick` ganhou o terceiro argumento opcional.

## Códigos de erro

`FIRESTORE_QUOTA_EXCEEDED` (503), novo, com copy em `apiErrors`. O scanner de `apiErrorCodesTranslated.test.ts` não
o vê porque vem da constante do contrato; `firestoreErrors.test.ts` confere a chave no arquivo de `apiErrors`.

## Validação (medida)

- `pnpm turbo run typecheck test --filter=@repo/kanban-contract --filter=@repo/sdk --filter=api --filter=runner
  --filter=app --filter=@repo/internationalization` → 18 tarefas ok. Testes: kanban-contract 279, sdk 12, api 1308
  (106 arquivos), runner 94, app 822 (104 arquivos), internationalization 33. Zero falha.
- `pnpm check` → "Checked 986 files ... No fixes applied", sem erro.
- Leituras contadas nos testes:
  - checagem sem mudança com cache quente: 1 chamada a `findWithSync`, 0 a `findByReferenceId`, 0 a `findActive`,
    0 a `listActiveByBoard`, 0 leitura de card (`cardReadBudget.test.ts`);
  - com `activeRunCount: 1`: uma chamada a `listActiveByBoard`, zero de card;
  - claim sem trabalho: `reads` do Firestore falso = `["runner/runnerA", "run?query"]`, nenhuma escrita
    (`runnerClaimTransaction.test.ts`);
  - poll ocioso do runner: 10 esperas de 30 s e depois 120 s (`poll.test.ts`).
- Índice ausente: `FAILED_PRECONDITION` (código 9) faz `listChangedSince` devolver `null`
  (`firestoreErrors.test.ts`), e a rota responde 200 com `mode: "full"` e registra
  `logEvent("request", "card_changes_index_missing", { boardId })` (`cardReadBudget.test.ts`).
- Board antigo sem `revision`/`activeRunCount`: rota responde `mode: "full"`, `revision: null`, consulta as runs e
  chama `reconcileActiveCount` (`cardReadBudget.test.ts`, `orchestratorTick.test.ts`).
- 503 simulado com `{ code: 8 }` em: guard de sessão, guard de board, `tick`, runner (heartbeat e claim), agente
  (tools e MCP), `auth/me`. Corpo igual a `{ error: { code: "FIRESTORE_QUOTA_EXCEEDED" } }` sem o texto do Firestore.
- Varreduras novas: `routeQuotaCoverage.test.ts` (todo handler que lê Firestore passa por guard ou
  `withFirestoreQuota`) e `boardRevisionWriters.test.ts` (só os três repositórios e o mapper tocam a coleção `card`;
  os quatro repositórios importam `board-revision`).

Não houve smoke local. O emulador da máquina pertence a outro checkout (portas 8080/9099/9199) e não pode ser usado
nem derrubado, então não subi app nem API.

## A verificar no /test

- Os testes de emulador alterados ou novos não rodaram aqui: `cardSyncRelocate.emulator.test.ts` (revisão uma vez
  por lote; `listChangedSince` com `Timestamp` real e card soft-deletado), `orchestratorRuns.emulator.test.ts`
  (contadores: disparo, evento de agente, heartbeat sem revisão, etapa encadeada, parada) e
  `runnerClaim.emulator.test.ts` (segredo errado e runner revogado recusados na transação). Rodar com
  `pnpm --filter api test:emulator` (JDK 21) ou no CI.
- F1 a F9 do plano, todos no navegador: requisições de 15 s com `meta.mode: "unchanged"`; `post_update` atualizando
  linha do tempo e card sem recarregar; pausa sem foco, com aba oculta e após 5 min parado; `mode: "changes"` ao
  mover; `removedSlugs` ao descartar rascunho; `/pt-br/unavailable` direto (light, dark, 375 px); interceptar 503
  `FIRESTORE_QUOTA_EXCEEDED` e conferir a navegação para `/pt-br/unavailable?from=...` e o "Tentar de novo";
  interceptar 500 sem corpo e conferir que não vai para a página nova; runner ocioso online após 5 min.
- Carregamento de página autenticada com `/auth/me` em 503: coberto só por `serverGuards.test.ts` com o client
  mockado. Falta ver o redirect real do layout.
- O texto do horário na página foi conferido em teste só com o fuso `America/Sao_Paulo` (contém "05:00" e
  "08:00 UTC"). O formato em outros fusos e a leitura em tela pequena ficam para o `/test`.

## Lacunas de teste conhecidas

- A atomicidade real de card + board numa transação e o `FieldValue.increment` só são provados pelos testes de
  emulador acima; os unitários usam um Firestore falso (`__tests__/fakeFirestore.ts`) que aplica as escritas em
  ordem e confere o incremento com `isEqual`.
- A invalidação do perfil em `userRepository.create/update` não tem teste próprio; o teste do guard chama
  `invalidateProfile` direto.
- `ServiceUnavailableRedirect` é testado com o `apiClient` mockado; a cadeia completa (interceptor do axios real +
  navegação) só no navegador.

## Dívidas e notas

- `docs/PRE-PRODUCTION.md`, seção do runner (linhas por volta de 328 a 353), ainda fala em poll padrão de 10 s e
  recomenda `--poll-interval 30`. Com o padrão novo esse conselho ficou desatualizado. Não editei porque o arquivo é
  do orquestrador.
- `trackSession` continua engolindo falha de leitura da sessão, inclusive a de cota; o 503 sai na leitura do perfil
  logo depois. Isso soma uma rodada de retry do Admin SDK ao tempo do 503 quando o cache está frio.
- Pré-requisito de infra I1 do plano: publicar o índice composto `card` (`boardId`, `updatedAt`) no projeto de
  produção. Sem ele a lista funciona e lê tudo a cada mudança.
