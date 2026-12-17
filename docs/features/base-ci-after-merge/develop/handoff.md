# Handoff do develop: CI da base depois do merge

## Blueprint → arquivos

**Contrato** (`packages/kanban-contract/src/pullRequest.ts`)
- `BaseCheckFailure`, `mergeCommitSha` e `baseCheckFailure` em `CardPullRequest`; `mergeCommitSha` no evento `closed` e em `PullRequestSnapshot`.
- `closed` grava o sha; um `closed` repetido só preenche o sha que faltava, sem mexer em `closedByLogin`.
- Novos: `BASE_CHECKS_WATCH_MS`, `BaseCheckSuite`, `baseChecksWatching`, `applyBaseCheckFailure`, `isFixableConclusion`.
- `applyPullRequestSnapshot` mantém o sha guardado quando o snapshot não traz; `pullRequestSnapshotChanged` passou a comparar o sha.
- Testes: `packages/kanban-contract/__tests__/pullRequest.test.ts`.

**SDK**: `packages/sdk/src/types/notification/notification.ts` ganhou `base_checks_failed` (tipo, params e default `true`).

**API** (`apps/api`)
- `validation/github-webhook.schema.ts`: `merge_commit_sha`, `check_suite.id`, `check_suite.head_branch`.
- `lib/github/github-client.ts`, `github-rest-client.ts`, `github-fake-client.ts`: `GithubPullRequest.mergeCommitSha`; `mergePullRequest` devolve `{ sha }`.
- `lib/pull-request/pull-request-webhook.ts`: `parseCheckSuite` devolve `kind: "base"` quando a suite não tem PR e tem `head_branch`; `closed` leva o sha; o handler chama `recordBaseCheckSuite` depois de validar board e instalação.
- `lib/pull-request/pull-request-base-checks.ts` (novo): `recordBaseCheckSuite` e `baseCheckUrl`.
- `lib/pull-request/pull-request-actions.ts` (merge pelo botão) e `pull-request-sync.ts`: gravam o sha.
- `lib/pull-request/pull-request-events.ts`: `baseChecksFailed`. `lib/board-notifications.ts`: `notifyBaseChecksFailed`.
- `mappers/card.mapper.ts`: leitura e documento dos dois campos.
- `scripts/githubWebhookPayload.mjs`: o payload de `check_suite` ganhou `id`, porque o schema passou a exigir.
- Testes: `pullRequestWebhook`, `cardMapper`, `boardNotifications`, `githubRestClient`, `pullRequestActions`, `pullRequestSync`, `boardAccess`, `orchestratorRuns.emulator` (só tipo).

**App** (`apps/app`)
- `boards/(components)/CardBaseChecksFailure.tsx` (novo), montado em `CardPullRequest.tsx`.
- `NewSpecDialog.tsx`: prop `initialText`. Com ela o diálogo não lê, grava nem apaga o rascunho guardado.
- `BoardCardItem.tsx`: selo `destructive` também em Concluído.
- `shared/lib/notifications.ts` (tom `error`) e `AccountNotificationsForm.tsx` (tipo na lista).
- Testes: `cardBaseChecksFailure.test.tsx` (novo), `boardCardItem.test.tsx`, `notificationCopy.test.ts`.

**i18n**: `board.card.baseChecksFailed`, `cardDetail.pullRequest.baseChecks.*`, `shared/notifications.ts` e `account.ts` (`base_checks_failed`).

**Docs**: parágrafo em `docs/board/ARCHITECTURE.md`, na seção da etapa de PR.

## Contrato e raio de impacto

- `CardPullRequest` ganhou dois campos opcionais; `CardPullRequestDTO` os herda. Consumidores: `card.mapper.ts`, `CardPullRequest.tsx`, `BoardCardItem.tsx`.
- `PullRequestEvent.closed` e `PullRequestSnapshot` ganharam `mergeCommitSha` obrigatório; quem monta um dos dois precisa passá-lo (webhook, sync e testes).
- `GithubClient.mergePullRequest` agora devolve `{ sha }`; implementações: REST e fake.

## Códigos de erro

Nenhum `error.code` novo, nenhuma entrada nova em `apiErrors`.

## Desvios

- O plano mandava o bloco de falha "no topo" de `CardPullRequest`. Ficou logo acima dos detalhes da PR, dentro do mesmo fragmento, porque um segundo condicional estourava o limite de complexidade do Biome. Não muda o resultado na tela, mas a posição exata fica para o `/test` conferir.
- `notifyBaseChecksFailed` usa o `quietly` já existente. Uma falha na leitura da run é logada e não derruba o webhook.
- A "checagem antecipada" por `isFixableConclusion` ficou na API porque evita ler o board para suites verdes. `applyBaseCheckFailure` repete a checagem dentro da transação.
- Teste de schema isolado não foi criado: os testes do parser em `pullRequestWebhook.test.ts` passam pelo schema.

## Decisões em aberto e pendências

Nenhuma bloqueante. Decisões 1, 6, 7 e 12 do plano (produto) seguiram como registradas. Cards mergeados antes da entrega não têm `mergeCommitSha` e nunca casam.

## Validação (instrumentos)

- `pnpm check`: sem erros.
- Typecheck, 0 erros TS: `pnpm --filter api|app|runner|@repo/kanban-contract|@repo/sdk|@repo/internationalization typecheck`.
- `pnpm --filter api test`: 178 arquivos, 2458 testes passando.
- `pnpm --filter app test`: o último rodar completo estava com 1 falha (`notificationCopy`), corrigida depois; reroda isolada: 29 passando. Não repeti a suíte inteira do app depois da correção; o `/test` roda.
- `pnpm --filter @repo/kanban-contract test`: 798 passando. `@repo/sdk`: 16. `@repo/internationalization`: 33.
- `pnpm --filter api test apiErrorCodes`: 2 passando (sem código novo).
- Smoke local: não subi app nem emulador.

## A verificar no `/test`

- Selo "CI da base falhou" no board, em Concluído, em claro, escuro e 390px. Repro: gravar no emulador um card `done` com `pullRequest.state: "merged"`, `mergeCommitSha` e `baseCheckFailure`.
- Posição e aparência do bloco "CI da base" dentro do cartão da PR (sem card dentro de card), com link abrindo em nova aba.
- Botão "Abrir card de correção": abre o diálogo com o texto preenchido, cria o rascunho em Rascunhos e navega para o card novo; o rascunho guardado do diálogo normal continua intacto.
- Papel `read`/viewer e board sem executor: sem botão.
- Notificação no sino para quem disparou a última etapa, e só para ela. Repro: `check_suite` assinado com o segredo de dev, `head_branch` igual à base, sem `pull_requests`, `head_sha` igual ao `mergeCommitSha`.
- Entrega repetida do mesmo webhook: um evento e uma notificação. Coberto por teste com repositório falso; a transação real do Firestore não foi exercitada.
- Merge pelo botão contra o GitHub real: o campo `sha` da resposta de `PUT .../merge` só foi lido em teste com resposta simulada.

## Lacunas de teste conhecidas

- `reconcilePullRequests` com `mergeCommitSha` coberto só no caso de card mergeado; adoção de PR já mergeada não tem asserção do sha.
- Sem teste de componente para o bloco quando `board.executor` é nulo além do botão escondido; o link continua visível (coberto em `cardBaseChecksFailure.test.tsx`).
