# Plano: firestore-read-budget

Spec de origem: [`docs/features/firestore-read-budget/spec.md`](../spec.md)
(`approved`, valor alto, esforço M, sem dependências). Análise feita dentro de um `/cycle`, sem perguntas: as
decisões estão no fim do plano, com a regra usada em cada uma.

## Etapa 1: análise

### 1. Contexto

**Resumo.** O runner e as telas do board passam a ler o Firestore só quando algo pode ter mudado, e o app
mostra uma página própria quando a cota diária de leituras acaba, em vez de um 500 sem corpo.

**Objetivos** (o corte de MVP da spec, sem alteração):

Parte A, menos leituras:

1. O documento do board ganha um contador de revisão, que sobe em toda escrita em card ou ciclo e em todo evento
   de agente (`post_update`, `attach_artifact` e os demais). Heartbeat e escrita só no documento da run não sobem.
2. A lista de cards e o card por slug aceitam a revisão que o app conhece. Igual à atual: a API responde sem ler
   card nenhum.
3. Revisão diferente: a API devolve só os cards alterados desde a última leitura, inclusive os apagados (como
   removidos), e o app junta com o que tem.
4. O board guarda quantas runs ativas tem; o `tick` só consulta as runs quando o número é maior que zero.
5. Cache de 60 s por instância para sessão, usuário e membro, invalidado na própria instância quando a sessão é
   revogada, o membro sai ou o papel muda.
6. Runner: poll de 30 s, 120 s depois de 5 min sem trabalho, volta para 30 s ao pegar trabalho; token validado
   dentro da transação do `claimNext`; heartbeat de 30 s; janela de online maior que o maior intervalo de poll.
7. Tela: polling de 15 s em cards, card, ciclos e runners; pausa sem foco de janela, com a aba oculta e depois de
   5 min sem interação; leitura imediata na volta.

Parte B, serviço indisponível:

8. Qualquer rota que receba `RESOURCE_EXHAUSTED` do Firestore responde 503 `FIRESTORE_QUOTA_EXCEEDED`.
9. O app leva a pessoa para a página de serviço indisponível ao receber esse código, tanto numa chamada do
   navegador quanto no carregamento da página no servidor. A página diz o que aconteceu, quando a cota volta (no
   horário local), o efeito em cards e runners e o que fazer.
10. Outros 5xx continuam na página de erro genérica.
11. O runner escreve "cota do Firestore esgotada" no log ao receber o código.

**Fora de escopo** (da spec): acordar o runner na hora do disparo; `onSnapshot` no app; painel de consumo e alerta
de cota; mudar o projeto para o Blaze.

**Também fica fora** (decisão deste plano, ver D17 e D18): reduzir as leituras do MCP (continua em 3 por chamada)
e do `/auth/me` no carregamento de cada página; resposta "sem mudança" na lista de ciclos (ela só ganha o
intervalo de 15 s e a pausa por foco).

**Apps impactados:** `packages/kanban-contract`, `packages/sdk`, `apps/api`, `apps/runner`, `apps/app`,
`packages/internationalization`. Mais o `firestore.indexes.json` (índice novo) e a cópia de texto em
`docs/board/CONTRACT.md` e `docs/board/ARCHITECTURE.md`.

**Papel no board:** nada muda. As leituras novas passam pelo mesmo `requireBoardApi("view")`. A página de serviço
indisponível não mostra dado de board nem de pessoa, então abre para qualquer visitante.

**Dependências externas:** Firestore (cota e índice composto). Nenhuma variável de ambiente nova.

**Genérico ou específico:** o código de erro e a hora de retorno da cota ficam no contrato (`kanban-contract`),
porque API, app e runner precisam deles. O SDK ganha um gancho genérico de erro por código. O resto fica nos apps.

### 1.1 Fontes

- Spec lida por inteiro; os números da tabela de consumo foram conferidos contra o código (seção 1.2).
- Cotas do Firestore: <https://firebase.google.com/docs/firestore/quotas>. A cota gratuita zera à meia-noite do
  horário do Pacífico. Isso é 08:00 UTC no inverno (PST) e **07:00 UTC no horário de verão (PDT, de março a
  novembro)**. A spec fixa 08:00 UTC; o plano calcula a próxima meia-noite de `America/Los_Angeles` (D9).
- `focusManager` do React Query 5.90 (`node_modules/.pnpm/@tanstack+query-core@5.90.20/.../queryObserver.ts:402`):
  o intervalo só dispara quando `refetchIntervalInBackground` é verdadeiro ou `focusManager.isFocused()`.
- Retry do Admin SDK (`@google-cloud/firestore@7.11.6`): `build/src/transaction.js:593` trata `RESOURCE_EXHAUSTED`
  (código 8) como erro que a transação repete, com backoff no máximo (`:614`), e
  `build/src/v1/firestore_client_config.json` repete o código em `RunQuery`, `BatchGetDocuments` e `Commit`. É
  isso que explica os 8 a 11 s até o 500 que a spec relata.

### 1.2 Como o código está hoje

Custo por chamada, conferido:

| Chamada | Leituras | Onde |
|---|---|---|
| Guard de sessão | 2: sessão por id + usuário por consulta | `session-tracker.ts:110`, `session.ts:36`, `user.repository.ts:10` |
| Guard de board | 4: as 2 acima + board + membro (consulta) | `board-access.ts:132`, `:79` |
| `GET /boards/[id]/cards` | 5 + N: guard 4 + `tick` (mín. 1) + N cards | `cards/route.ts:8-9`, `orchestrator.ts:492`, `card.repository.ts:88` |
| `GET /boards/[id]/cards/[slug]` | 6: guard 4 + `tick` + card | `cards/[slug]/route.ts:12-16` |
| `POST /runner/claim` sem trabalho | 3: runner no guard + runner na transação + consulta candidata | `runner-guard.ts:44`, `runner.repository.ts:236`, `:249` |
| Heartbeat | 2 leituras + 1 escrita (`turns`) a cada 15 s | `runner-guard.ts:44`, `runner.repository.ts:310-315`, `supervisor.ts:37` |
| MCP / ferramenta | 3: run + board + card | `agent-guard.ts:52`, `:65-68` |

O que mais pesa na solução:

- **Escritas em card ficam em três repositórios.** `card.repository.ts` (`updatePullRequest:125`, `applySync:167`,
  `reorder:196`, `move:217`, `detachCycle:254`, `createDraft:279`, `approveDraft:299`, `approveBacklogSpec:335`,
  `discardDraft:369`), `card-event.repository.ts` (`appendAgentEvent:139`, que só toca o card numa pergunta, e
  `answer:182`) e `run.repository.ts` (`enqueueOnCard:204`, `finishOnCard:239`/`applyCompletion:302`,
  `stopOnCard:366`, `promote:440`). Nenhum outro arquivo escreve na coleção `card`: as libs (`card-sync.ts`,
  `spec-draft.ts`, `backlog-approval.ts`, orquestrador, PR) chamam esses métodos. Todas as escritas já gravam
  `updatedAt` como `Date` (`card-sync.ts:339,426,476,554,580`, `spec-draft.ts:243,350`, `backlog-approval.ts:53`,
  `decide.ts:202`).
- **Escritas em ciclo** ficam em `cycle.repository.ts` (`createOnBoard:112`, `applyAdvance:180`,
  `startNextQueued:229`, `stop:269`), já em transação que lê e escreve o documento do board (`runningCycleId`).
- **Runs ativas só mudam em `run.repository.ts`:** nascem em `enqueueOnCard:224` e `applyCompletion:323` e
  fecham em `finishOnCard:271` e `stopOnCard:407`. Os scripts de dev (`apps/api/scripts/fake-executor.mjs:63`,
  `agent-token.mjs:45`) escrevem em `run` direto.
- **`post_update` e `attach_artifact`** passam por `agent-tools.ts:37-48` → `appendAgentEvent`, que não toca o card
  quando o evento não é pergunta. Por isso a linha do tempo só relê quando `card.updatedAt` muda
  (`CardDetailClient.tsx:312-324`). O rascunho de spec usa a mesma regra para reler o arquivo do GitHub
  (`SpecDraftDetail.tsx:42-54`).
- **O `tick` engole erro** (`tick-safely.ts:7-14`) e o `trackSession` também engole a falha de leitura da sessão
  (`session-tracker.ts:114-117`). Com a cota esgotada, quem estoura é a leitura do usuário (`session.ts:36`) ou a do
  board: o erro sobe sem tratamento e o Next responde 500 vazio.
- **Route handler do Next não tem middleware de erro.** O `onRequestError` de `instrumentation.ts` só observa. O
  ponto comum são os guards: `requireSessionApi` (`session.ts:23`), `requireBoardApi` (montado sobre ele,
  `board.ts:33`), `requireRunnerApi` (`runner-guard.ts:28`) e `requireAgentApi` (`agent-guard.ts:36`). Seis rotas
  usam `export async function` sem guard: `auth/me`, `auth/sign-in`, `auth/sign-in/github`, `auth/session`,
  `runner/register` e `github/webhook`.
- **No app, toda página autenticada passa por `requireSession`** (`(authenticated)/layout.tsx:14`), que chama
  `/auth/me` e, em qualquer falha, devolve `null` e redireciona para o login (`authSession.ts:20-27,35`). Hoje a
  cota esgotada manda a pessoa para a tela de entrada. Os `prefetchQuery` das `page.tsx` engolem o erro, e o
  cliente refaz a consulta depois de hidratar.
- **O SDK já tem interceptor de resposta**, só para 401 e sem uso no app (`packages/sdk/src/client/base.ts:36-46`).
- **O proxy do app é default-deny** (`proxy.ts:91`) e manda quem tem sessão para fora das rotas públicas
  (`proxy.ts:246-259`). Uma página nova em `PUBLIC_PATHS` faria quem está logado voltar para `/boards`.
- **O runner não importa valores do contrato em tempo de execução** (`apps/runner/src/config.ts:41-48`): constantes
  são copiadas e um teste confere a igualdade (`apps/runner/__tests__/shortRunnerId.test.ts`).
- **A janela de "não pego" vale 2 min** (`RUNNER_CLAIM_GRACE_MS`, `kanban-contract/src/runner.ts:14`), igual ao
  novo intervalo máximo de poll. Sem mudança, um runner ocioso que pega a etapa aos 120 s chega depois de
  `findUnclaimed` (`runner-claim.ts:47-56`) ter fechado a run com `no_runner`. A spec não fala disso (D6).
- `useListRunners.tsx:20` não passa `refetchIntervalInBackground: false`, ao contrário do que a spec diz; o padrão
  do React Query já é `false`, então o comportamento é o mesmo.

### 2. Dados (Firestore)

#### 2.1 Documento `board` (existente)

| Campo | Tipo | Default | Ausente | Por quê |
|---|---|---|---|---|
| `revision` | number | ausente até a primeira escrita | sem revisão: a API sempre lê tudo | Gravado só com `FieldValue.increment(1)`; ausente começa em 1 na primeira escrita. Nome da spec. |
| `revisedAt` | Timestamp | ausente | ignorado | Diagnóstico; não entra em lógica |
| `activeRunCount` | number | ausente | o `tick` consulta as runs como hoje | `FieldValue.increment(±1)` nas transações de run. Alternativa descartada: `hasActiveRuns` booleano, que não sabe quando a última run fecha sem reler. |

Os três ficam fora do `BoardDTO`, como `runningCycleId` (`docs/board/ARCHITECTURE.md:88`). O guard passa a ler
`{ board, sync }` numa leitura só (§10.3).

#### 2.2 Coleção `card` (existente)

Nenhum campo novo. Muda o uso de `updatedAt`: todo evento de agente passa a gravar `updatedAt` no card, na mesma
transação do evento (D4). É o que faz o card entrar na leitura por diferença e a linha do tempo reler.

#### 2.3 Consultas

| Consulta | Onde | Índice |
|---|---|---|
| `card` where `boardId == X` and `updatedAt > T` (sem filtro de `deletedAt`, para trazer os apagados) | `cardRepository.listChangedSince` | **composto novo**: `card` (`boardId` ASC, `updatedAt` ASC) |
| board por id + `revision`/`activeRunCount` | guard | nenhum |
| runs ativas do board (existente) | `tick`, só com `activeRunCount > 0` ou ausente | nenhum (igualdade) |

Sem o índice, a consulta por diferença responde `FAILED_PRECONDITION` (código 9). O repositório trata esse código
caindo para a leitura completa e registra `card_changes_index_missing` no log (D12). O emulador aceita qualquer
consulta, então nenhum teste local acusa a falta do índice; `firestoreIndexes.test.ts` passa a cobrar a
declaração.

Regras do Firestore: nada muda (a API usa o Admin SDK).

#### 2.4 Dados existentes

- Board sem `revision`: a API responde com `revision: null` e o app continua pedindo a lista inteira até a
  primeira escrita naquele board. Sem backfill.
- Board sem `activeRunCount`: o `tick` consulta as runs. Quando a contagem lida diverge do campo (ausente, scripts
  de dev, run ativa de antes do deploy), o `tick` acerta o campo numa transação que relê as runs ativas (D5).
- Cards com `updatedAt` gravado como string não entram na consulta por intervalo. Não há escrita que grave string
  hoje (seção 1.2); o caso só existiria em documento gravado à mão.

### 3. Contrato

#### `@repo/kanban-contract`

- `runner.ts`: `RUNNER_POLL_MS = 30_000`, `RUNNER_IDLE_POLL_MS = 120_000`, `RUNNER_IDLE_AFTER_MS = 300_000`,
  `RUNNER_HEARTBEAT_MS = 30_000`; `RUNNER_ONLINE_WINDOW_MS` de 60 s para 180 s; `RUNNER_CLAIM_GRACE_MS` de 2 para
  4 min. `RUNNER_SEEN_WRITE_INTERVAL_MS` continua 30 s.
- `firestoreQuota.ts` (novo): `FIRESTORE_QUOTA_EXCEEDED`, `FIRESTORE_QUOTA_TIME_ZONE = "America/Los_Angeles"` e
  `nextFirestoreQuotaReset(now: Date): Date`.

#### `@repo/sdk`

- Tipos em `types/board/card.ts`: `CardListCursor`, `CardListMeta`, `CardChangesDTO`, `CardIfChangedDTO`.
- `BoardCardActions`: `listChanges(boardId, cursor | null)` e `findBySlugIfChanged(boardId, slug, revision | null)`.
  `list()` e `findBySlug()` continuam com a mesma assinatura e o mesmo retorno.
- `BaseClient.onErrorCode(code, callback): () => void` registra um interceptor que chama o callback quando a
  resposta traz aquele `error.code`, e devolve a função que o remove.

Quem quebra: ninguém. A resposta da lista ganha `meta` ao lado de `data`, e `data` continua `CardDTO[]` quando a
chamada não traz cursor. O detalhe do card também ganha `meta`. Os consumidores atuais (`page.tsx` do board e do
card, `NewCycleClient`, testes do e2e) leem só `data`.

### 4. API

#### 4.1 Rotas

| Método e path | Guard | Mudança |
|---|---|---|
| `GET /boards/[id]/cards?revision=&since=` | `requireBoardApi("view")` | resposta sem mudança, só alterados ou completa |
| `GET /boards/[id]/cards/[slug]?revision=` | `requireBoardApi("view")` | resposta sem mudança ou o card |
| `POST /runner/claim` | `requireRunnerToken` (novo, só lê o token) | runner lido e validado dentro da transação |
| todas | guards + `withFirestoreQuota` | 503 `FIRESTORE_QUOTA_EXCEEDED` |

#### 4.2 Validação

`parseCardListQuery(req)` e `parseCardDetailQuery(req)` em `card.schema.ts`, no molde de `parseBoardPreviewQuery`
(`board.schema.ts:49-59`): `revision` inteiro ≥ 0 opcional, `since` data ISO opcional. Valor inválido responde
`400 VALIDATION_FAILED`, como as outras rotas.

#### 4.3 Persistência

- `(shared)/repositories/board-revision.ts` (novo) é o ponto único da revisão: `boardRevisionPatch(now, { activeRuns? })`,
  `bumpBoardInTransaction`, `bumpBoardInBatch`. Os três repositórios de card, o de ciclo e o de run passam a
  usá-lo em toda escrita listada na seção 1.2. Um teste de varredura de código (molde de
  `firestoreDriver.test.ts`) reprova escrita em card fora desses repositórios e repositório de card sem o import.
- `boardRepository.findWithSync(id)`: uma leitura, devolve `{ board: BoardDTO, sync: { revision, activeRunCount } }`.
- `cardRepository.listChangedSince(boardId, since)`: `{ live: CardRecord[], removedSlugs: string[] }`.
- `runRepository.reconcileActiveCount(boardId)`: transação que relê as runs ativas e grava `activeRunCount`.
- `runnerRepository.claimNext` recebe o token e devolve `{ refused: "RUNNER_TOKEN_INVALID" | "RUNNER_REVOKED" }`,
  `null` ou a run. Grava `lastSeenAt` na própria transação quando passou de `RUNNER_SEEN_WRITE_INTERVAL_MS`.

#### 4.4 Erros novos

| `error.code` | Status | Quando |
|---|---|---|
| `FIRESTORE_QUOTA_EXCEEDED` | 503 | qualquer rota cujo acesso ao Firestore falhe com `RESOURCE_EXHAUSTED` |

Entra em `apiErrors`. O `apiErrorCodesTranslated.test.ts` só acha literais no código da API; como o código vem
da constante do contrato, o teste de rota confere a cópia explicitamente.

### 5. Front (`apps/app`)

- Rota nova `app/[locale]/(service)/unavailable/page.tsx`, fora de `(authenticated)`. O proxy ganha `OPEN_PATHS =
  ["/unavailable"]`: nem exige sessão nem manda quem tem sessão embora.
- `requireSession` redireciona para `/{locale}/unavailable` quando `/auth/me` responde
  `FIRESTORE_QUOTA_EXCEEDED`; qualquer outra falha continua indo para o login. `getAppSessionUser` (layout raiz)
  continua devolvendo `null`, para a própria página de indisponível abrir.
- `ServiceUnavailableRedirect` (client, montado no `ClientLayout`) registra `apiClient.onErrorCode(...)` e navega
  com `window.location.assign`, levando `?from=` com o caminho atual. Não age quando já está em `/unavailable`.
- Hooks `useListBoardCards` e `useFindBoardCardBySlug` guardam o cursor em `queryKeys.boards.cardsCursor(id)` e
  `queryKeys.boards.cardCursor(id, slug)` e juntam a resposta com `mergeCardChanges` (função pura).
- `page.tsx` do board e do card prefetcham pelas actions novas e já semeiam o cursor no `QueryClient` do servidor.
- `activityFocus.ts` (novo) + `QueryProvider`: `focusManager.setEventListener` com visibilidade, foco da janela e 5
  min sem interação. As consultas com polling ganham `refetchOnWindowFocus` que devolve `"always"` só enquanto o
  intervalo delas está ligado.
- Intervalos: `ACTIVE_RUN_REFETCH_MS`, `ACTIVE_CYCLE_REFETCH_MS` e `POLL_MS` de `useListRunners` passam a 15 s.

Página de serviço indisponível (uso interno, pode ser técnica), no molde visual de `app/global-error.tsx`
(`Card` centralizado, tokens do design system):

1. Título: "O board está fora do ar: a cota diária de leituras do Firestore acabou".
2. Quando volta: "A cota zera às {hora local} ({hora} UTC), meia-noite no horário do Pacífico", com
   `nextFirestoreQuotaReset(new Date())` formatado por `useFormatDisplayDateTime`.
3. Efeito: cards em execução podem não fechar; os runners seguem tentando até a cota voltar.
4. O que fazer: esperar o horário acima ou ativar o plano Blaze no console do Firebase (texto, sem link para
   projeto específico).
5. Botão "Tentar de novo" que navega para `from` (sanitizado por `postAuthRedirectTarget`) ou `/{locale}/boards`.

A página registra título em `PANEL_PAGE_TITLES` e exporta `generateMetadata`, como as demais.

### 6. i18n

Bloco `serviceUnavailable` em `translations/apps/app/pages/common/serviceUnavailable.ts`, registrado em
`common/index.ts`; `apiErrors.FIRESTORE_QUOTA_EXCEEDED`; título da aba em `routes`. Textos que mudam por causa dos
intervalos: `boards.ts:916` ("a cada 10 segundos") e `boards.ts:941` ("em até 15 segundos"). Árvore em §10.7.

### 7. Autorização e segurança

- Nenhuma rota perde guard. `requireRunnerToken` valida o token dentro da transação com o mesmo
  `matchesRunToken` e as mesmas respostas (401 `RUNNER_TOKEN_INVALID`/`RUNNER_REVOKED`).
- O cache do guard atrasa revogação de sessão, saída de membro e troca de papel em até 60 s nas outras instâncias
  (risco aceito pela spec). Na instância que fez a mudança, a invalidação é imediata. O cache guarda só resultado
  positivo: perfil ou membro ausente é relido sempre.
- O papel efetivo continua sendo recalculado a cada requisição a partir do membro em cache e do papel no GitHub
  (cache de 5 min já existente).
- A página `/unavailable` é aberta, mas não lê dado nenhum: só calcula um horário. O `from` passa pelo
  `postAuthRedirectTarget`, que já impede redirecionamento aberto.
- O 503 não leva mensagem do Firestore (o texto do erro do Admin SDK traz caminho de documento). O log grava só o
  nome do evento e a rota.

### 8. Testes

Nível mais barato que prova cada coisa. Contagem de leitura é medida contando chamadas aos métodos de repositório
mockados (rotas e guards) ou chamadas a `get` num `db` falso (transação do claim). `RESOURCE_EXHAUSTED` é simulado
com um helper `firestoreQuotaError()` em `apps/api/__tests__/firestoreFixtures.ts`:
`Object.assign(new Error("8 RESOURCE_EXHAUSTED: Quota exceeded."), { code: 8 })`, rejeitado pelo mock do
repositório. O emulador não produz esse erro, então nenhum teste de emulador cobre a Parte B.

| Camada | Arquivo | O que prova |
|---|---|---|
| contrato | `kanban-contract/__tests__/runner.test.ts` | `RUNNER_ONLINE_WINDOW_MS > RUNNER_IDLE_POLL_MS`; `RUNNER_CLAIM_GRACE_MS > RUNNER_IDLE_POLL_MS` |
| contrato | `__tests__/firestoreQuota.test.ts` (novo) | `nextFirestoreQuotaReset`: inverno → 08:00 UTC; verão → 07:00 UTC; exatamente na meia-noite → dia seguinte; dia da troca de horário |
| sdk | `packages/sdk/__tests__/onErrorCode.test.ts` (novo) | callback chamado para o código certo em qualquer status, não chamado para outro código nem para 500 sem corpo; a função devolvida remove o interceptor; o erro continua rejeitado para quem chamou |
| api | `__tests__/firestoreErrors.test.ts` | `isFirestoreQuotaError`: `code: 8`, `"resource-exhausted"`, `"RESOURCE_EXHAUSTED"`; `code: 9` e erro comum não |
| api | `__tests__/sessionGuard.test.ts` | usuário rejeita com quota → 503 + código, corpo sem mensagem; duas requisições seguidas leem sessão e usuário uma vez; `vi.advanceTimersByTime(60_001)` lê de novo; revogar na mesma instância invalida |
| api | `__tests__/boardAccess.test.ts` | membro lido uma vez em 60 s; `updateRole`/`remove` invalidam; `recordCheck` atualiza o cache e não grava de novo na requisição seguinte |
| api | `__tests__/boardCardsRoutes.test.ts` | **contagem**: com `revision` igual, `listByBoard`, `listChangedSince` e `listActiveByBoard` não são chamados (0 leitura além do board); com `activeRunCount: 1`, só `listActiveByBoard` (total 2 com o board); revisão diferente → `listChangedSince` com `since - 60 s`, removidos em `meta.removedSlugs`; sem cursor → completa com `meta.revision`; board sem revisão → completa; `since` inválido → 400; `FAILED_PRECONDITION` → completa; quota → 503 |
| api | `__tests__/cardRoute.test.ts` (novo, ou no arquivo de rotas existente) | card por slug com revisão igual → `data: null`, `unchanged: true`, sem `findBySlug`; diferente → card |
| api | `__tests__/orchestratorTick.test.ts` | `activeRunCount: 0` → `listActiveByBoard` não é chamado; ausente → chamado; contagem divergente → `reconcileActiveCount` |
| api | `__tests__/runnerRoutes.test.ts` | claim sem trabalho: **2 `get`** no `db` falso (runner + consulta); token errado → 401 `RUNNER_TOKEN_INVALID`; runner revogado → 401 `RUNNER_REVOKED`; `lastSeenAt` gravado na transação só quando passou de 30 s; quota → 503 |
| api | `__tests__/agentToolsRoutes.test.ts`, `mcpRoute.test.ts` | quota no guard de agente → 503 + código |
| api | `__tests__/routeQuotaCoverage.test.ts` (novo, varredura) | todo `export const <MÉTODO>` em `app/(routes)` usa um guard ou `withFirestoreQuota` (lista de exceção: `health`, `health/ready`, catch-all) |
| api | `__tests__/boardRevisionWriters.test.ts` (novo, varredura) | `CARD_TABLE` só aparece em `card.mapper`, `card.repository`, `card-event.repository`, `run.repository`; os três repositórios e o de ciclo importam `board-revision` |
| api | `__tests__/firestoreIndexes.test.ts` | declara `card` (`boardId`, `updatedAt`) |
| api (emulador) | `orchestratorRuns.emulator.test.ts` | disparo, promoção, fim, parada e evento de agente sobem `revision` em 1 por transação; `activeRunCount` vai a 1 no disparo, continua 1 quando a etapa encadeia a próxima e volta a 0 no fim e na parada; heartbeat não sobe `revision`. **O que o unitário não prova:** o `FieldValue.increment` dentro das transações reais, a atomicidade entre card e board e o documento de board que a transação precisa encontrar |
| api (emulador) | `runnerClaim.emulator.test.ts` | dois runners concorrentes continuam pegando uma run só com o token validado na transação; runner revogado recusado |
| api (emulador) | novo caso em `cardSyncRelocate.emulator.test.ts` | `listChangedSince` traz card alterado e card soft-deletado (ordenação de `Timestamp` real); sync em lote sobe a revisão uma vez por lote |
| runner | `apps/runner/__tests__/poll.test.ts` | 30 s ocioso até 5 min, depois 120 s; volta para 30 s ao pegar trabalho; backoff de erro limitado a 120 s; log "cota do Firestore esgotada" com 503 + código e "board fora do ar" com 500 |
| runner | `__tests__/supervisor.test.ts` | heartbeat padrão 30 s |
| runner | `__tests__/runnerConstants.test.ts` (novo, molde de `shortRunnerId.test.ts`) | cópias no runner iguais às do contrato (poll, ocioso, heartbeat, código de erro) |
| app | `__tests__/activityFocus.test.ts` (novo) | com fake timers: aba oculta → `false`; `blur` → `false`; 5 min sem evento → `false`; `pointerdown` depois disso → `true` |
| app | `__tests__/cardPolling.test.tsx` (novo) | `renderHook` com `QueryClient`: com `focusManager.setFocused(false)`, avançar 60 s não chama o SDK; voltar o foco chama uma vez na hora; com foco, uma chamada a cada 15 s enquanto há card rodando |
| app | `__tests__/mergeCardChanges.test.ts` (novo) | substitui pelo slug, acrescenta novo, tira removido, `unchanged` devolve o mesmo array |
| app | `__tests__/authSession.test.ts` (novo) | `/auth/me` com 503 `FIRESTORE_QUOTA_EXCEEDED` → `redirect("/pt-br/unavailable")`; 500 sem corpo ou 401 → login |
| app | `__tests__/proxy.test.ts` | `/pt-br/unavailable` abre sem sessão e com sessão, sem redirecionar |
| app | `__tests__/serviceUnavailablePage.test.tsx` (novo) | mostra os quatro blocos com o dicionário real e o horário formatado; "Tentar de novo" vai para `from` sanitizado |
| app | `__tests__/hasActiveRun.test.ts` | intervalo 15 s |

### 9. O que o `/test` vai percorrer

Ambiente: `pnpm emulators` + `pnpm seed` + `pnpm dev`, board do `sample-app`, usuário owner do seed, runner local
registrado (ou o executor fake do emulador).

| # | Fluxo | Resultado esperado | Como produzir |
|---|---|---|---|
| F1 | Board aberto com uma etapa rodando, sem mexer em nada por 1 min | Requisições de `GET .../cards` a cada 15 s; respostas com `meta.mode: "unchanged"` e `data: []` | DevTools/`agent-browser` lendo a rede |
| F2 | Durante F1, um `post_update` do agente | O card do board e a linha do tempo do card aberto atualizam sem recarregar | `apps/api/scripts/agent-token.mjs` + chamada da ferramenta |
| F3 | Trocar de aba e voltar; tirar o foco da janela; ficar 5 min parado | Nenhuma requisição de polling enquanto fora; uma leitura imediata na volta | `agent-browser` alternando abas e esperando |
| F4 | Mover um card | Resposta seguinte com `mode: "changes"` contendo só aquele card | arrastar no board |
| F5 | Descartar um rascunho | Some do board na próxima leitura (`removedSlugs`) | "Descartar" no rascunho |
| F6 | Abrir `/pt-br/unavailable` direto | Página com os quatro blocos, horário local e UTC | URL direta |
| F7 | Interceptar uma resposta da API como 503 `{ error: { code: "FIRESTORE_QUOTA_EXCEEDED" } }` | Navega para `/pt-br/unavailable?from=...`; "Tentar de novo" volta | rota interceptada no `agent-browser` |
| F8 | Interceptar como 500 sem corpo | Toast/página de erro genérica; não vai para `/unavailable` | idem |
| F9 | Credenciais com runner ocioso | Runner continua "online" depois de 5 min parado | runner registrado e ocioso |

Combinações: light, dark e mobile (375 px) para F6 e F7. A pausa por ociosidade (F3) precisa de espera real de 5
min; se o tempo apertar, a prova fica no teste de hook e o `/test` registra a escolha.

🔒 sem infra externa: o `RESOURCE_EXHAUSTED` real do Firestore e o índice composto em produção. O primeiro é coberto
pelos testes de rota com o erro simulado; o segundo só aparece no projeto de produção depois do deploy do índice.

### 9.1 Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **Checagem sem mudança custa no máximo 2 leituras**
  Com o cache do guard quente, `GET /boards/[id]/cards?revision=R&since=T` com `R` igual à revisão do board responde 200 com `data: []` e `meta.mode: "unchanged"`, lendo só o documento do board e, se houver run ativa, a consulta de runs ativas. Nenhuma leitura de card acontece. A prova é o teste de rota contando chamadas aos repositórios: zero chamada a `listByBoard`/`listChangedSince` e no máximo uma a `listActiveByBoard`.

- [ ] **Card por slug sem mudança não lê o card**
  `GET /boards/[id]/cards/[slug]?revision=R` com a revisão igual responde `data: null` e `meta.unchanged: true` sem ler o card. Com revisão diferente ou sem o parâmetro, responde o card como hoje, com `meta.revision`. Slug inexistente continua 404 `CARD_NOT_FOUND`.

- [ ] **Só os cards alterados quando a revisão muda**
  Com revisão diferente, a resposta traz `meta.mode: "changes"`, os cards cujo `updatedAt` passou de `since - 60 s` e os slugs dos cards apagados nesse intervalo em `meta.removedSlugs`. O app junta pelo slug: substitui o que mudou, acrescenta o novo e tira o removido. Um card que mudou duas vezes no intervalo aparece uma vez.

- [ ] **Sem cursor, board antigo ou parâmetro ausente: leitura completa**
  Sem `revision`, com board que ainda não tem `revision` ou com `since` ausente, a API devolve todos os cards vivos com `meta.mode: "full"` e `meta.revision` (que pode ser `null`). O app com `revision: null` continua pedindo a lista inteira até o board ganhar revisão. `since` ou `revision` em formato inválido responde 400 `VALIDATION_FAILED`.

- [ ] **Índice ausente não derruba a lista**
  Se a consulta por diferença falhar com `FAILED_PRECONDITION` (índice não publicado), a API faz a leitura completa, responde 200 com `meta.mode: "full"` e registra `card_changes_index_missing` no log.

- [ ] **Toda escrita em card ou ciclo sobe a revisão uma vez**
  Disparar, promover, concluir, parar, mover, reordenar, sincronizar, aprovar rascunho ou spec do backlog, descartar rascunho, responder pergunta, atualizar PR, criar, avançar ou parar ciclo sobem `revision` do board em 1 na mesma transação ou lote da escrita. O heartbeat, o `claim` e o fim do runner (`finishRun`) não sobem. Coberto pelo teste de emulador e pela varredura que reprova escrita em card fora dos repositórios.

- [ ] **Evento de agente atualiza a linha do tempo durante a etapa**
  `post_update` e `attach_artifact` gravam o evento, `updatedAt` no card e a revisão do board numa transação. Com o card aberto, o evento aparece na linha do tempo no próximo polling, sem recarregar. Um evento de uma run que já não é a do card continua recusado como hoje no caso da pergunta.

- [ ] **`tick` só consulta runs com run ativa**
  Com `activeRunCount: 0`, a leitura do board não consulta a coleção `run`. Com valor maior que zero ou ausente, consulta como hoje e continua fechando run com prazo vencido (`timeout`) e run local não pega (`no_runner`). Quando a contagem lida difere do campo, o `tick` acerta o campo numa transação.

- [ ] **Cache de 60 s do guard**
  Duas requisições da mesma pessoa à mesma instância dentro de 60 s leem sessão, usuário e membro uma vez. Revogar a sessão, remover o membro ou trocar o papel invalida a entrada na instância que fez a mudança, e a requisição seguinte já é recusada (401 `AUTH_INVALID_TOKEN`, 404 `BOARD_NOT_FOUND`, 403 `BOARD_ROLE_INSUFFICIENT`). Perfil ou membro ausente não fica em cache.

- [ ] **Runner ocioso: 2 leituras por poll e no máximo 30 polls por hora**
  O `claim` sem trabalho faz duas leituras (runner e consulta candidata) e valida o token dentro da transação. O runner consulta a cada 30 s, passa a 120 s depois de 5 min sem trabalho e volta a 30 s ao pegar uma etapa. Token errado responde 401 `RUNNER_TOKEN_INVALID`; runner revogado, 401 `RUNNER_REVOKED`.

- [ ] **Runner ocioso continua online e pega a etapa**
  Com poll de 120 s, o runner aparece online em "Minhas credenciais" e no disparo (janela de 180 s). Uma etapa disparada para ele é pega antes de `findUnclaimed` fechar a run, porque a janela de espera passa a 4 min.

- [ ] **Heartbeat a cada 30 s**
  Durante a etapa, o runner envia heartbeat a cada 30 s. "Parar" no board chega à máquina em até 30 s, e o texto de "Minhas credenciais" diz isso.

- [ ] **Tela pausa sem foco e depois de 5 min parada**
  Com a aba oculta, a janela sem foco ou 5 min sem interação (ponteiro, teclado, rolagem, toque), nenhuma requisição de polling sai. Na volta, cada consulta com polling ligado faz uma leitura imediata e retoma o intervalo de 15 s. Consulta sem card ou ciclo vivo não lê na volta.

- [ ] **Polling de 15 s**
  Cards, card, ciclos e runners consultam a cada 15 s enquanto o polling deles está ligado (card ou ciclo vivo, runner aguardando ou ocupado). Só a tela montada consulta.

- [ ] **Cota esgotada responde 503 com código**
  Qualquer rota cujo acesso ao Firestore falhe com `RESOURCE_EXHAUSTED` responde 503 com `{ "error": { "code": "FIRESTORE_QUOTA_EXCEEDED" } }`, sem mensagem do Firestore no corpo, e registra o evento no log. Vale para rotas de pessoa, de board, do runner, do agente e para as seis rotas sem guard. `/health` continua 200.

- [ ] **Página de serviço indisponível no carregamento da página**
  Abrir qualquer página autenticada com a cota esgotada leva a `/pt-br/unavailable`, e não ao login. Sem sessão, a página abre do mesmo jeito; com sessão, o proxy não manda a pessoa para os boards.

- [ ] **Página de serviço indisponível numa chamada do navegador**
  Uma chamada do SDK que receba `FIRESTORE_QUOTA_EXCEEDED` navega para `/pt-br/unavailable?from=<caminho>`. "Tentar de novo" volta ao caminho de origem; um `from` externo ou malformado cai em `/pt-br/boards`. Estando já na página, nada acontece.

- [ ] **Conteúdo da página**
  A página diz que a cota diária de leituras do Firestore acabou; mostra o horário em que ela zera, convertido para o fuso de quem vê e também em UTC (08:00 UTC no inverno, 07:00 UTC no horário de verão dos EUA); diz que cards em execução podem não fechar e que os runners seguem tentando; e orienta a esperar ou ativar o plano Blaze. Legível em light, dark e 375 px.

- [ ] **Outros erros não vão para a página nova**
  Um 500 sem corpo, um 503 com outro código (`GITHUB_UNAVAILABLE`, `RUN_EXECUTOR_UNAVAILABLE`) ou um 401 seguem o caminho atual: toast com a cópia do código, página de erro genérica ou login.

- [ ] **Log do runner**
  Com 503 `FIRESTORE_QUOTA_EXCEEDED`, o runner escreve "cota do Firestore esgotada; nova tentativa em N s". Com outro erro, mantém "board fora do ar (...)". O recuo de erro vai até 120 s.

---

## Etapa 2: blueprint técnico

### 10.1 Contrato (`packages/kanban-contract`)

```ts
// src/runner.ts (trechos)
/** Poll padrão; ocioso por RUNNER_IDLE_AFTER_MS, o runner passa a RUNNER_IDLE_POLL_MS. */
export const RUNNER_POLL_MS = 30_000;
export const RUNNER_IDLE_POLL_MS = 120_000;
export const RUNNER_IDLE_AFTER_MS = 300_000;
export const RUNNER_HEARTBEAT_MS = 30_000;
/** Maior que o poll ocioso, para o runner parado não aparecer offline. */
export const RUNNER_ONLINE_WINDOW_MS = 180_000;
/** Maior que o poll ocioso, para um runner online pegar a run antes de ela fechar com `no_runner`. */
export const RUNNER_CLAIM_GRACE_MS = 4 * MINUTE_MS;
```

```ts
// src/firestoreQuota.ts (novo)
export const FIRESTORE_QUOTA_EXCEEDED = "FIRESTORE_QUOTA_EXCEEDED";
/** A cota gratuita zera à meia-noite deste fuso (08:00 UTC no inverno, 07:00 UTC no verão dos EUA). */
export const FIRESTORE_QUOTA_TIME_ZONE = "America/Los_Angeles";

export function nextFirestoreQuotaReset(now: Date): Date {
    // Intl.DateTimeFormat com timeZone: acha a data local de Los Angeles, soma um dia,
    // e converte a meia-noite dessa data de volta para um instante UTC pelo offset do dia.
}
```

Registrado em `src/index.ts`.

### 10.2 SDK

```ts
// packages/sdk/src/types/board/card.ts
export type CardListCursor = { revision: number | null; since: string };

export type CardListMeta = {
    /** `null` enquanto o board não tem revisão: o app pede a lista inteira. */
    revision: number | null;
    /** Instante do servidor na leitura; volta como `since` na próxima. */
    at: string;
    mode: "full" | "changes" | "unchanged";
    removedSlugs: string[];
};

export type CardChangesDTO = { cards: CardDTO[]; meta: CardListMeta };

export type CardIfChangedDTO = {
    card: CardDTO | null; // null: igual ao que o app tem
    revision: number | null;
};
```

```ts
// packages/sdk/src/actions/boardCard/action.ts
async listChanges(boardId: string, cursor: CardListCursor | null): Promise<CardChangesDTO> {
    const { data } = await this.client.request<{ data: CardDTO[]; meta: CardListMeta }>({
        url: cardsPath(boardId),
        method: "GET",
        params: cursor?.revision == null ? {} : { revision: cursor.revision, since: cursor.since },
    });
    return { cards: data.data, meta: data.meta };
}

async findBySlugIfChanged(boardId: string, slug: string, revision: number | null): Promise<CardIfChangedDTO>
```

```ts
// packages/sdk/src/client/base.ts
onErrorCode(code: string, callback: () => void): () => void {
    const id = this.restClient.interceptors.response.use(
        (response) => response,
        (error) => {
            if (error?.response?.data?.error?.code === code) callback();
            return Promise.reject(error);
        }
    );
    return () => this.restClient.interceptors.response.eject(id);
}
```

### 10.3 API

**Erro de cota** (`(shared)/infra/firestore-errors.ts`, ao lado de `isAlreadyExistsError`):

```ts
const RESOURCE_EXHAUSTED = 8;
const FAILED_PRECONDITION = 9;

export function isFirestoreQuotaError(error: unknown): boolean {
    const code = (error as { code?: unknown } | null)?.code;
    return code === RESOURCE_EXHAUSTED || code === "resource-exhausted" || code === "RESOURCE_EXHAUSTED";
}
export const isIndexMissingError = (error: unknown) =>
    (error as { code?: unknown } | null)?.code === FAILED_PRECONDITION;
```

```ts
// (shared)/lib/firestore-quota.ts (novo)
export const firestoreQuotaResponse = () =>
    Response.json({ error: { code: FIRESTORE_QUOTA_EXCEEDED } }, { status: HTTP_STATUS.SERVICE_UNAVAILABLE });

export function withFirestoreQuota<A extends unknown[]>(handler: (...args: A) => Promise<Response>) {
    return async (...args: A): Promise<Response> => {
        try {
            return await handler(...args);
        } catch (error) {
            if (!isFirestoreQuotaError(error)) throw error;
            logEvent("firestore", "quota_exhausted", {});
            return firestoreQuotaResponse();
        }
    };
}
```

Aplicação: `requireSessionApi`, `requireRunnerApi`, `requireRunnerToken` e `requireAgentApi` devolvem
`withFirestoreQuota(async (req, route) => { ...corpo atual... })`; `requireBoardApi` herda pelo
`requireSessionApi`. As seis rotas sem guard viram `export const GET = withFirestoreQuota(async (req) => ...)`.

**Guard de board com revisão:**

```ts
// board-access.ts
const found = await boardRepository.findWithSync(input.boardId); // 1 leitura
// ... igual, com member vindo de guardCache.member antes de findMembership
return { ok: true, board: found.board, sync: found.sync, member: checked, access };

// board.ts: BoardAuthContext ganha `boardSync: BoardSyncState`
```

**Cache do guard** (`(shared)/lib/guard-cache.ts`, molde de `github-permission-cache.ts`):

```ts
export const GUARD_CACHE_TTL_MS = 60_000;
export function createTtlCache<V>(ttlMs: number, now = Date.now) {
    // get, set, delete, deleteWhere(predicate), clear
}
export const guardCache = {
    session: createTtlCache<SessionRecord>(GUARD_CACHE_TTL_MS), // chave `${uid}#${sessionKey}`
    profile: createTtlCache<UserDTO>(GUARD_CACHE_TTL_MS),       // chave uid
    member: createTtlCache<BoardMemberRecord>(GUARD_CACHE_TTL_MS), // chave `${boardId}#${githubId}`
};
export function resetGuardCache() { /* clear dos três, para os testes */ }
```

Onde lê: `trackSession` (sessão; depois de `touchSeen`, regrava a entrada com o `lastSeenAt` novo),
`requireSessionApi` (perfil), `findMembership` (membro; depois do `checked`, regrava a entrada).
Onde invalida, dentro dos próprios repositórios: `sessionRepository.revoke`/`revokeOthers` (todas as entradas do
`uid`), `userRepository.update`/`create` (aquele `uid`), `boardMemberRepository.updateRole`/`remove`/`activate`
(`deleteWhere` pelo id do membro). `apps/api/vitest.config.mts` ganha `setupFiles` com `beforeEach(resetGuardCache)`,
senão um teste herda o perfil em cache do anterior.

**Revisão do board** (`(shared)/repositories/board-revision.ts`):

```ts
export function boardRevisionPatch(now: Date, opts: { activeRuns?: number; revise?: boolean } = {}) {
    return {
        ...(opts.revise === false ? {} : { revision: FieldValue.increment(1), revisedAt: now }),
        ...(opts.activeRuns ? { activeRunCount: FieldValue.increment(opts.activeRuns) } : {}),
    };
}
export function bumpBoardInTransaction(tx: Transaction, db: Firestore, boardId: string, now: Date, opts?) {
    tx.update(db.collection(BOARD_TABLE).doc(boardId), boardRevisionPatch(now, opts));
}
export function bumpBoardInBatch(batch: WriteBatch, db: Firestore, boardId: string, now: Date) { /* idem */ }
```

Pseudo-diff dos pontos de escrita:

```diff
 // run.repository.ts enqueueOnCard
   transaction.set(runRef, newRunDocument(decided.run, now));
   transaction.update(cardRef, { ...decided.card, activeRunId: runRef.id });
+  bumpBoardInTransaction(transaction, this.db, decided.run.boardId, now, { activeRuns: 1 });

 // finishOnCard: run fecha (-1); applyCompletion cria a próxima (+1) e escreve o card (revisa)
+  // card ausente ou de outra run: só { activeRuns: -1, revise: false }
+  // senão: { activeRuns: next === null ? -1 : 0 } com revisão

 // stopOnCard: { activeRuns: runSnap.data()?.active === true ? -1 : 0 } com revisão
 // promote: junta revisão ao update de runsPumpedAt que já existe

 // card.repository.ts: cada transação/lote chama bumpBoard*; applySync uma vez por lote e uma por relocate aplicado;
 //   reorder uma vez por lote; métodos que não sabem o boardId leem do snapshot que a transação já lê
 //   (updatePullRequest, move, detachCycle, approveDraft, approveBacklogSpec, discardDraft) ou do documento (createDraft)

 // card-event.repository.ts appendAgentEvent: sempre escreve o card
-  if (opensAsk) { transaction.update(cardRef, { pendingAsk: ..., updatedAt: at }) }
+  transaction.update(cardRef, { ...(opensAsk ? { pendingAsk: ... } : {}), updatedAt: at });
+  bumpBoardInTransaction(transaction, this.db, write.boardId, at);
 // answer: + bumpBoardInTransaction(...)

 // cycle.repository.ts: createOnBoard, applyAdvance, startNextQueued, stop juntam a revisão ao update do board
```

`appendComment`, `editComment` e `removeComment` (comentário de pessoa) não tocam o card nem a revisão (D16).

**Lista de cards:**

```ts
// app/(routes)/boards/[id]/cards/route.ts
const CHANGES_OVERLAP_MS = 60_000;

export const GET = requireBoardApi("view", async (req, ctx) => {
    const query = parseCardListQuery(req);
    if (!query.ok) return query.response;
    await tickSafely(ctx.board, ctx.boardSync);
    const at = new Date();
    const revision = ctx.boardSync.revision;
    const meta = (mode, removedSlugs = []) => ({ revision, at: at.toISOString(), mode, removedSlugs });

    if (revision !== null && query.value.revision === revision) {
        return Response.json({ data: [], meta: meta("unchanged") });
    }
    if (revision !== null && query.value.revision !== undefined && query.value.since) {
        const changes = await cardRepository.listChangedSince(
            ctx.board.id, new Date(Date.parse(query.value.since) - CHANGES_OVERLAP_MS));
        if (changes !== null) { // null: índice ausente
            return Response.json({ data: changes.live.map(toCardDTO), meta: meta("changes", changes.removedSlugs) });
        }
    }
    const cards = await cardRepository.listByBoard(ctx.board.id);
    return Response.json({ data: sortCards(cards).map(toCardDTO), meta: meta("full") });
});
```

Exemplo, `GET /boards/b1/cards?revision=41&since=2026-11-29T20:10:00.000Z`:

```json
{ "data": [], "meta": { "revision": 41, "at": "2026-11-29T20:10:15.120Z", "mode": "unchanged", "removedSlugs": [] } }
```

```json
{
  "data": [{ "id": "b1__login-flow", "slug": "login-flow", "state": "running", "updatedAt": "2026-11-29T20:10:12.004Z" }],
  "meta": { "revision": 42, "at": "2026-11-29T20:10:30.002Z", "mode": "changes", "removedSlugs": ["old-draft"] }
}
```

**Card por slug:** com `revision` igual → `{ "data": null, "meta": { "revision": 41, "unchanged": true } }`; senão
`{ "data": <CardDTO>, "meta": { "revision": 41, "unchanged": false } }`.

**`tick`:**

```diff
-export async function tick(board: Board, now = new Date()): Promise<void> {
-    const runs = await runRepository.listActiveByBoard(board.id);
+export async function tick(board: Board, sync: BoardSyncState | null, now = new Date()): Promise<void> {
+    if (sync?.activeRunCount === 0) return;
+    const runs = await runRepository.listActiveByBoard(board.id);
+    if (sync && sync.activeRunCount !== runs.length) await runRepository.reconcileActiveCount(board.id);
     if (runs.length === 0) return;
```

`sync: null` mantém o comportamento atual para quem chama `tick` sem o guard de board.

**Claim:**

```ts
// runner-guard.ts
export function requireRunnerToken(handler: (req, ctx: { token: ParsedRunnerToken; now: Date }) => Promise<Response>)
// só parseRunnerToken; 401 RUNNER_TOKEN_INVALID quando não parseia; envolto em withFirestoreQuota

// runner.repository.ts claimNext({ runnerId, secret }, mint, now)
//   tx.get(runnerRef) (cru, inclui revogado)
//   ausente ou !matchesRunToken → { refused: "RUNNER_TOKEN_INVALID" }; deletedAt → { refused: "RUNNER_REVOKED" }
//   currentRunId ativo → null (como hoje)
//   consulta candidata (como hoje)
//   sem run: se lastSeenAt passou de RUNNER_SEEN_WRITE_INTERVAL_MS → tx.update(runnerRef, { lastSeenAt: now, updatedAt: now })
```

Heartbeat e fim continuam no `requireRunnerApi`.

**Tabela de erros**

| `error.code` | Status |
|---|---|
| `FIRESTORE_QUOTA_EXCEEDED` | 503 |
| `VALIDATION_FAILED` (existente, query inválida) | 400 |
| `RUNNER_TOKEN_INVALID`, `RUNNER_REVOKED` (existentes, agora decididos na transação) | 401 |

### 10.4 Forma do documento `board` (campos novos)

```jsonc
{
  // ...campos atuais
  "revision": 42,                 // FieldValue.increment(1); ausente em board antigo
  "revisedAt": "<Timestamp>",
  "activeRunCount": 1             // FieldValue.increment(±1); ausente em board antigo
}
```

`boardMapper.toDTO` não expõe; `toBoardSyncState(row)` devolve `{ revision: number | null, activeRunCount: number | null }`
(número inteiro ≥ 0, senão `null`).

`firestore.indexes.json`:

```json
{
  "collectionGroup": "card",
  "queryScope": "COLLECTION",
  "fields": [
    { "fieldPath": "boardId", "order": "ASCENDING" },
    { "fieldPath": "updatedAt", "order": "ASCENDING" }
  ]
}
```

### 10.5 Runner

```ts
// apps/runner/src/poll.ts
// cópias do contrato (não dá para importar valor do pacote em tempo de execução)
export const POLL_MS = 30_000;
export const IDLE_POLL_MS = 120_000;
export const IDLE_AFTER_MS = 300_000;
export const QUOTA_EXCEEDED_CODE = "FIRESTORE_QUOTA_EXCEEDED";

export const nextIdleWait = (idleForMs: number, baseMs: number): number =>
    idleForMs >= IDLE_AFTER_MS ? Math.max(baseMs, IDLE_POLL_MS) : baseMs;
```

```diff
 // pollForWork
+  let idleSince = Date.now();
   ...
-  const MAX_BACKOFF_MS = 60_000;
+  const MAX_BACKOFF_MS = IDLE_POLL_MS;
-  options.log(`board fora do ar (${(error as Error).message}); nova tentativa em ...`);
+  options.log(isQuotaExceeded(error)
+      ? `cota do Firestore esgotada; nova tentativa em ${s} s`
+      : `board fora do ar (${(error as Error).message}); nova tentativa em ${s} s`);
   if (job === null) {
-      await wait(options.pollIntervalMs, options.signal);
+      await wait(nextIdleWait(Date.now() - idleSince, options.pollIntervalMs), options.signal);
       continue;
   }
+  ... após runJob: idleSince = Date.now();
```

`api.ts`: `isQuotaExceeded(error)` = `error instanceof ApiError && error.code === QUOTA_EXCEEDED_CODE`.
`cli.ts:68`: `DEFAULT_POLL_SECONDS = 30`; a mensagem de início diz "a cada 30 s (120 s depois de 5 min sem
trabalho)". `supervisor.ts:37`: `DEFAULT_HEARTBEAT_MS = 30_000`.

### 10.6 Front: árvore de arquivos

```
apps/app/
  proxy.ts                                         ← OPEN_PATHS
  lib/server/authSession.ts                        ← quota → /unavailable
  shared/lib/activityFocus.ts                      ← novo (listener do focusManager)
  shared/lib/queryKeys.ts                          ← cardsCursor(id), cardCursor(id, slug)
  shared/providers/QueryProvider.tsx               ← registra activityFocus
  shared/components/ServiceUnavailableRedirect.tsx ← novo (onErrorCode)
  app/[locale]/clientLayout.tsx                    ← monta o componente acima
  app/[locale]/(service)/layout.tsx                ← novo (só children)
  app/[locale]/(service)/unavailable/page.tsx      ← novo (RSC + metadata)
  app/[locale]/(service)/unavailable/ServiceUnavailableClient.tsx ← novo (horário local)
  shared/lib/panelTitles.ts                        ← "/unavailable"
  app/[locale]/(authenticated)/(common)/(pages)/boards/
    (components)/hasActiveRun.ts                   ← 15 s
    (components)/cycleRefetch.ts                   ← 15 s
    (components)/mergeCardChanges.ts               ← novo
    (hooks)/useListBoardCards.tsx                  ← cursor + merge + refetchOnWindowFocus
    (hooks)/useFindBoardCardBySlug.tsx             ← cursor + refetchOnWindowFocus
    (hooks)/useListBoardCycles.tsx                 ← refetchOnWindowFocus
    (hooks)/useFindBoardCycleById.tsx              ← refetchOnWindowFocus
    (hooks)/useListRunners.tsx                     ← 15 s + refetchIntervalInBackground + refetchOnWindowFocus
    (pages)/[id]/page.tsx                          ← prefetch por listChanges + cursor
    (pages)/[id]/cards/[slug]/page.tsx             ← prefetch por findBySlugIfChanged + cursor
```

Hook da lista:

```ts
export async function fetchBoardCards(boardId: string | undefined, queryClient: QueryClient) {
    if (!boardId) return;
    const cached = queryClient.getQueryData<CardDTO[]>(queryKeys.boards.cards(boardId));
    const cursor = cached ? queryClient.getQueryData<CardListCursor>(queryKeys.boards.cardsCursor(boardId)) : undefined;
    const changes = await apiClient.boardCard.listChanges(boardId, cursor ?? null);
    queryClient.setQueryData(queryKeys.boards.cardsCursor(boardId), {
        revision: changes.meta.revision, since: changes.meta.at,
    });
    return mergeCardChanges(cached, changes);
}
```

```ts
// activityFocus.ts
export const IDLE_AFTER_MS = 300_000;
export function createActivityFocusListener(options?: { idleAfterMs?: number }) {
    return (setFocused: (focused: boolean) => void) => {
        // focused = document.visibilityState === "visible" && document.hasFocus() && !idle
        // visibilitychange, window focus/blur, pointerdown/keydown/wheel/touchstart/scroll (passive)
        // timer de idle reiniciado a cada atividade; ao sair do idle chama setFocused(true)
        return () => { /* remove listeners e timer */ };
    };
}
// QueryProvider: useEffect(() => { focusManager.setEventListener(createActivityFocusListener()); }, [])
```

`requireSession`:

```ts
const resolveAppSession = cache(async (): Promise<AppSessionUser | "unavailable" | null> => {
    // igual a hoje, mas no catch: apiErrorCodeOf(error) === FIRESTORE_QUOTA_EXCEEDED ? "unavailable" : null
});
export const getAppSessionUser = cache(async () => {
    const session = await resolveAppSession();
    return session === "unavailable" ? null : session;
});
export async function requireSession(locale: string) {
    const session = await resolveAppSession();
    if (session === "unavailable") redirect(`/${locale}/unavailable`);
    if (!session) redirect(`/${locale}/sign-in`);
    return session;
}
```

`apiErrorCodeOf` está em `apps/app/shared/lib/apiErrorCode.ts`; `lib/server` pode importar de `shared/lib`.

### 10.7 i18n

```ts
// translations/apps/app/pages/common/serviceUnavailable.ts
export const serviceUnavailablePageTranslations = {
    "pt-br": {
        title: "O board está fora do ar",
        cause: "A cota diária de leituras do Firestore deste projeto acabou. Toda chamada que lê o banco é recusada até ela zerar.",
        resetLabel: "Quando volta sozinho",
        resetAt: "A cota zera em {local} ({utc} UTC), meia-noite no horário do Pacífico.",
        effectLabel: "O que isso afeta",
        effect: "Cards em execução podem não fechar, porque o agente não consegue registrar o fim da etapa. Os runners seguem tentando até a cota voltar.",
        actionLabel: "O que fazer",
        action: "Espere o horário acima ou ative o plano Blaze no console do Firebase para tirar o limite diário.",
        retry: "Tentar de novo",
    },
};
```

```ts
// translations/packages/shared/utils.ts → apiErrors
FIRESTORE_QUOTA_EXCEEDED:
    "A cota diária de leituras do banco acabou. O board volta quando ela zerar.",
```

Também: título da aba (`routes`) "Serviço indisponível"; `boards.ts:916` "O runner consulta o board a cada 30
segundos, e a cada 2 minutos depois de 5 minutos sem trabalho, e só abre conexões de saída. ..."; `boards.ts:941`
"Uma etapa rodando nessa máquina para em até 30 segundos."

### 10.8 Docs

- `docs/board/CONTRACT.md:129` "contato no último minuto" → "nos últimos 3 minutos"; `:132` "2 minutos" → "4
  minutos"; `:134` "a cada 15 segundos" → "a cada 30 segundos"; a tabela das rotas do runner ganha a nota de que o
  `claim` valida o token na transação.
- `docs/board/ARCHITECTURE.md:88` (documento `board`): `revision`, `revisedAt`, `activeRunCount`, fora do `BoardDTO`.
- `docs/PRE-PRODUCTION.md`: item novo com o deploy do índice (§12).

### 10.9 Ordem de implementação e commits

1. `feat(kanban-contract): runner poll intervals, wider online and claim windows, firestore quota code and reset time` (+ testes)
2. `feat(sdk): card list changes, card if changed and error code hook` (+ teste)
3. `feat(api): answer 503 FIRESTORE_QUOTA_EXCEEDED from every route` (`firestore-errors.ts`, `firestore-quota.ts`, guards, seis rotas, varredura + testes)
4. `feat(api): board revision bumped by every card, cycle and agent event write` (`board-revision.ts`, repositórios, varredura, emulador)
5. `feat(api): unchanged and changed-only reads of cards` (rotas, schema, `listChangedSince`, `findWithSync`, índice, testes)
6. `feat(api): tick only reads runs while the board has active ones` (`activeRunCount`, `reconcileActiveCount`, testes)
7. `feat(api): cache session, profile and member for 60 s per instance` (`guard-cache.ts`, setup do vitest, testes)
8. `feat(api): validate the runner token inside the claim transaction` (`requireRunnerToken`, `claimNext`, testes)
9. `feat(runner): poll every 30 s, back off to 120 s when idle, heartbeat every 30 s and log the quota error` (+ testes)
10. `feat(app): service unavailable page and redirect on quota exceeded` (página, proxy, `authSession`, `ServiceUnavailableRedirect`, testes)
11. `feat(app): read only changed cards and pause polling without focus or activity` (hooks, `mergeCardChanges`, `activityFocus`, `QueryProvider`, prefetch, testes)
12. `feat(internationalization): service unavailable copy, quota error and runner timings`
13. `docs: runner timings, board revision and the card index`
14. `docs(features): firestore-read-budget`

Env nova: nenhuma.

### 10.10 Estimativa do cenário de 2026-11-29 depois da mudança

| Origem | Cálculo | Leituras |
|---|---|---|
| Runners parados | 25,6 h × ~30 polls/h × 2 | ~1,5 mil |
| Heartbeat | 3 h × 120/h × 2 | ~0,7 mil |
| MCP, claim e fim | sem mudança | ~0,6 mil |
| Board aberto, checagem sem mudança | 1,7 h × 240 polls/h × 2 | ~0,8 mil |
| Board aberto, leituras por diferença | ~22 etapas × ~10 escritas × ~3 | ~0,7 mil |
| Cache frio do guard | 1,7 h × 60 min × 3 | ~0,3 mil |
| **Total** | | **~4,6 mil** (spec: 4 a 6 mil) |

---

## 12. Pré-requisitos manuais de infra

| # | Passo | Onde | Quando | Sem ele |
|---|---|---|---|---|
| I1 | Publicar o índice composto `card` (`boardId` ASC, `updatedAt` ASC): `npx -y firebase-tools@latest deploy --only firestore:indexes --project <id>` | projeto de produção (`agent-board-prod-uluz`) | antes ou junto do deploy da API | a lista cai para a leitura completa a cada mudança (o ganho da leitura por diferença some, a tela continua funcionando) |

Nenhum outro passo. Conferido: nenhuma variável de ambiente nova, nenhuma regra do Firestore nova (a API usa o
Admin SDK), nenhum webhook, nenhum backfill (campo ausente tem comportamento definido). O `/cycle` registra o I1 em
`docs/PRE-PRODUCTION.md`, como item novo da seção 2. O índice leva alguns minutos para ficar pronto depois do
deploy. Ativar o Blaze continua fora do código e fora desta tarefa.

Rollback: reverter os commits. Os campos `revision`, `revisedAt` e `activeRunCount` ficam no documento do board sem
leitor, e o índice fica sem custo de leitura.

---

## Riscos

- **Escrita em card que esqueça a revisão** deixa o app sem ver a mudança até recarregar. Mitigação: as escritas
  estão concentradas em três repositórios, a varredura reprova escrita fora deles e o emulador confere cada
  transação.
- **Documento do board vira ponto quente de escrita.** Toda escrita em card escreve também no board. O Firestore
  aceita cerca de uma escrita por segundo sustentada por documento; em rajada (sync de dezenas de cards) as
  transações concorrentes no mesmo board podem repetir. Com o volume de uma ferramenta pessoal isso não deve
  aparecer; o sync sobe a revisão uma vez por lote.
- **`activeRunCount` errado para baixo** (0 com run viva) faria o `tick` parar de fechar etapa vencida. Só três
  transações mudam `active` e todas incrementam no mesmo commit; o acerto no `tick` cobre a divergência para cima e
  o campo ausente. Scripts de dev que escrevem `run` direto podem deixar o campo atrás até a próxima leitura com run
  ativa.
- **`updatedAt` subindo a cada evento de agente** faz o rascunho de spec reler o arquivo no GitHub a cada evento
  durante a rodada (`SpecDraftDetail.tsx:42-54`). Custa chamada ao GitHub, não ao Firestore.
- **Cache por instância** depende de a plataforma reaproveitar a instância. Em instância fria, a checagem sem
  mudança custa 5 leituras.
- **Mudança de mais de 60 s entre o relógio de duas instâncias** pode perder um card na leitura por diferença até a
  próxima mudança dele ou um recarregamento. A margem de 60 s cobre o atraso entre o `new Date()` da escrita e o
  commit da transação.
- **O Admin SDK repete `RESOURCE_EXHAUSTED`**, então o 503 continua chegando depois de 8 a 11 s. Reduzir isso exige
  mexer na política de retry do cliente e ficou fora.
- **Testes de rota existentes** podem passar a herdar cache entre casos; o `setupFiles` com `resetGuardCache` evita,
  e o `/develop` precisa rodar a suíte inteira da API.
- **`RUNNER_CLAIM_GRACE_MS` de 4 min** faz uma etapa disparada para um runner que acabou de cair esperar até 4 min
  antes de fechar com `no_runner` (hoje 2 min).

---

## Decisões tomadas

| # | Decisão | Regra | Por quê |
|---|---|---|---|
| D1 | Intervalos da spec: runner 30 s → 120 s após 5 min ocioso, heartbeat 30 s, tela 15 s, pausa após 5 min sem interação | spec | Recomendação da spec |
| D2 | Página fora do grupo autenticado, em `/{locale}/unavailable`, aberta no proxy por `OPEN_PATHS` | spec, menor impacto | Recomendação da spec. Pôr em `PUBLIC_PATHS` faria o proxy mandar quem está logado para `/boards` (`proxy.ts:246-259`) |
| D3 | Ponto único da revisão é um módulo de repositório (`board-revision.ts`) chamado pelos três repositórios de card, pelo de run e pelo de ciclo, com teste de varredura | repo_pattern | As escritas já estão concentradas nesses repositórios; a varredura segue `firestoreDriver.test.ts`. Descartado: um "CardWriter" que embrulhe todas as escritas, que reescreveria transações que hoje funcionam |
| D4 | Todo evento de agente grava `updatedAt` no card e sobe a revisão | spec, menor impacto | A spec pede revisão em `post_update`/`attach_artifact`; gravar `updatedAt` faz o card entrar na leitura por diferença e reaproveita a releitura da linha do tempo que existe. Descartado: campo novo `eventsAt` no card, que muda o `CardDTO` e ainda precisaria mexer em `updatedAt` para a consulta |
| D5 | `activeRunCount` com incremento nas transações de run e acerto no `tick` quando diverge | spec | A spec pede o número; o acerto cobre board antigo e script de dev |
| D6 | `RUNNER_CLAIM_GRACE_MS` sobe de 2 para 4 min e `RUNNER_ONLINE_WINDOW_MS` vai a 180 s | menor impacto | A spec pede a janela de online maior que 120 s mas não viu que a janela de "não pego" é exatamente 120 s (`runner.ts:14`); sem mudar, runner ocioso perde a etapa |
| D7 | Cursor por revisão + instante do servidor, com 60 s de sobreposição | least_impact | Sem revisão por card, o instante é o único filtro; a sobreposição só reenvia cards, e o app junta pelo slug |
| D8 | Resposta "sem mudança" e por diferença na mesma rota, com `meta` ao lado de `data`, e actions novas no SDK | repo_pattern, menor impacto | Mantém `list()`/`findBySlug()` e os consumidores atuais. Descartado: rota `/cards/changes`, que ficaria à sombra de um card com slug `changes` |
| D9 | Horário de retorno calculado como a próxima meia-noite de `America/Los_Angeles` | spec (corrigida) | A spec fixa 08:00 UTC, que só vale de novembro a março; no horário de verão é 07:00 UTC |
| D10 | Tradução para 503 nos quatro guards e num wrapper `withFirestoreQuota` para as seis rotas sem guard, com varredura | repo_pattern | Route handler do Next não tem middleware de erro, e o `onRequestError` só observa |
| D11 | Redirecionamento no servidor só em `requireSession` | menor impacto | Todo carregamento autenticado passa pelo layout, e os `prefetchQuery` engolem o erro e deixam o cliente refazer (aí o interceptor age). Descartado: checar o cache de cada `page.tsx` |
| D12 | Índice ausente cai para leitura completa com log, em vez de 500 | policy (modo degradado) | `.claude/cycle-policy.md` §3: feature que depende de infra degrada para o que existia antes |
| D13 | Cache do guard só com resultado positivo, invalidado dentro dos repositórios | repo_pattern | Mesmo molde de `github-permission-cache.ts`; invalidar no repositório cobre todo chamador |
| D14 | Constantes do runner copiadas, com teste de igualdade | repo_pattern | O runner não importa valor do contrato em tempo de execução (`config.ts:41-48`, `shortRunnerId.test.ts`) |
| D15 | Ociosidade do runner em degrau (30 s → 120 s), não dobrando | least_impact | Atende "no máximo 30 polls por hora depois de 5 min" com menos estado |
| D16 | Comentário de pessoa não sobe a revisão | menor impacto | A spec não pede; quem comentou já invalida a própria tela, e hoje os outros também só viam na próxima mudança do card |
| D17 | MCP e `/auth/me` continuam com o custo atual | spec | A tabela da spec põe o MCP em ~0,6 mil; o `/auth/me` não é polling |
| D18 | Lista de ciclos só ganha 15 s e pausa por foco, sem "sem mudança" | spec | O corte da spec põe a resposta sem mudança só em cards e card |
| D19 | `RESOURCE_EXHAUSTED` simulado em teste unitário pelo mock do repositório; no `/test`, pela interceptação da resposta no navegador | repo_pattern | O emulador não produz o código; nenhuma variável de ambiente nova só para teste |

## Perguntas em aberto

Nenhuma bloqueante. Duas decisões mudam comportamento visível e valem conferência no `/review`:

1. **Espera de um runner que caiu (D6).** Uma etapa disparada para um runner que acabou de ficar offline espera até
   4 min, em vez de 2, antes de fechar com `no_runner`.
   Opções: (a) 4 min, adotada, porque é o menor valor seguro acima do poll ocioso de 120 s; (b) manter 2 min e
   limitar o poll ocioso a 90 s, o que tira parte da economia do runner parado.
2. **Horário de retorno (D9).** A página mostra a meia-noite do Pacífico com o horário de verão, não 08:00 UTC fixo
   como a spec escreve.
   Opções: (a) calcular pelo fuso, adotada, porque é o horário correto o ano todo; (b) 08:00 UTC fixo, errado em uma
   hora de março a novembro.
