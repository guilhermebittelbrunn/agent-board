# Handoff do /develop: Frente B (notificações)

Escopo: itens B.1 a B.6 do plano. A central de notificações removida no `app-cleanup` voltou a partir do
histórico (`b1f02d2`, `2fa5a69`, `0316fa5`, `138f2b5`), adaptada ao código atual: guard `requireSessionApi`
no lugar do antigo `requireCommonPanelApi`, sem impersonação, tipos novos ligados ao board e preferência por
pessoa. Nada foi commitado. A branch em que o trabalho ficou é a do working tree no momento
(`guilhermebittelbrunn/chore-review-pasted-attachments`, segundo `git rev-parse --abbrev-ref HEAD`), não a
`guilhermebittelbrunn/cetacean` citada no pedido; eu não troquei de branch.

## Blueprint → arquivos

B.1, a central restaurada:

- SDK: `packages/sdk/src/types/notification/{index,notification}.ts`,
  `packages/sdk/src/types/pagination/{index,pagination}.ts`, `packages/sdk/src/actions/notification/action.ts`,
  `packages/sdk/src/types/index.ts` (exporta os dois módulos) e `packages/sdk/src/client/index.ts`
  (`notification` registrado no `Client`).
- API: `apps/api/(shared)/mappers/notification.mapper.ts`, `apps/api/(shared)/repositories/notification.repository.ts`
  (sem `findAllByUserId` e `purgeAllByUserId`, que serviam à exportação e ao apagamento de conta do core e não
  têm chamador aqui), `apps/api/(shared)/validation/pagination.schema.ts`, `apps/api/(shared)/lib/notifications.ts`
  e as rotas `apps/api/app/(routes)/notifications/{route,unread-count/route,read-all/route,[id]/read/route}.ts`.
- App: `apps/app/shared/hooks/{useAuthorizedInfiniteQuery,useListNotifications,useNotificationActions,useUnreadNotificationsCount}.ts`,
  `apps/app/shared/components/notifications/{NotificationsBell,NotificationsList,NotificationItem}.tsx`,
  `apps/app/shared/lib/notifications.ts`, `apps/app/shared/lib/queryKeys.ts` (bloco `notifications`) e
  `apps/app/shared/components/ui/Navbar.tsx` (sino antes do `ModeToggle`, no mesmo `div` da direita; a Frente D
  pode pôr o selo de runners ali como mais um filho).
- Índice e TTL: `firestore.indexes.json` (os dois índices de `notification` de volta, mais `fieldOverrides` com
  `ttl: true` em `notification.expiresAt` e sem índice nesse campo), `apps/api/__tests__/firestoreIndexes.test.ts`
  (o teste de ausência virou teste de presença dos dois índices e da política de TTL) e a seção 10 de
  `docs/PRE-PRODUCTION.md`.

B.2, os tipos: `NOTIFICATION_TYPES` em `packages/sdk/src/types/notification/notification.ts`, com os dez tipos
do plano. `NotificationParamsByType` descreve os parâmetros de cada um: `boardId`, `boardName`, e conforme o
tipo `cardSlug`, `cardTitle`, `stageKey`, `stageTitle`, `toStageTitle`, `toLane`, `attempt`, `maxAttempts`,
`prNumber`, `discoveryId`, `cycleId`, `proposals`, `done`, `total` e `failed`.

B.3, a emissão: `apps/api/(shared)/lib/board-notifications.ts`. `emitBoardNotifications(board, drafts)` recebe o
board que o chamador já tem e todos os avisos de uma ocorrência, lê os membros uma vez, lê os perfis de uma vez
com `userRepository.findManyByIds` (`getAll`, método novo em `user.repository.ts`) e grava cada aviso para quem
tem o tipo ligado. O board só é lido quando o objeto recebido não traz `name`. Entram os membros `active` com
`userId`; fica de fora quem teve o acesso ao repositório conferido e perdido (`githubRole` preenchido e
`effectiveRole` nulo). Um membro nunca conferido, como o dono de um board recém-criado, continua recebendo. Os
pontos de chamada são estes:

| Tipo | Onde é chamado |
|------|----------------|
| `stage_failed`, `stage_finished`, `waiting_input`, `retry_scheduled`, `card_moved` | `completeRun` em `orchestrator.ts`, via `notifyStageResult`, depois do `finishOnCard`; lê só o card, e a etapa que rodou sai de `card.lastRun` |
| `discovery_finished` | `completeDiscoveryRun` em `orchestrator.ts`, via `notifyDiscoveryFinished` |
| `cycle_finished` | `advance` em `cycle.ts`, quando `advanced.ended`, via `notifyCycleFinished` (ciclo parado por alguém não avisa) |
| `pr_opened` | `ensurePullRequest` em `pull-request-open.ts`, depois de gravar a PR aberta ou adotada |
| `pr_conflict` | `syncStoredPullRequest` em `pull-request-sync.ts`, quando a mergeabilidade passa a `conflict` |
| `pr_merged` | `recordPullRequestClosed` em `pull-request-closure.ts`, que é o fim comum do webhook, da sincronização e do botão de merge |

Toda chamada passa por um `try/catch` que só registra `logEvent("notifications", ...)` com o nome do erro, então
a operação principal não cai por causa de notificação. O id do documento é `<tipo>_<dedupeKey>_<userId>`, gravado
com `create()`: uma segunda gravação para a mesma pessoa e a mesma ocorrência volta `ALREADY_EXISTS` e conta
como repetida. A `dedupeKey` é o `runId` nos tipos de etapa, `<cardId>_<número da PR>` em `pr_opened` e
`pr_merged`, `<cardId>_<número>_<headSha>` em `pr_conflict`, o `discoveryId` e o `cycleId`.

B.4, preferências: `user.preferences.notifications` é opcional e parcial no documento
(`packages/sdk/src/types/user/user.ts`); `AccountDTO.preferences.notifications` sai sempre completo, resolvido por
`resolveNotificationPreferences` com os padrões de `DEFAULT_NOTIFICATION_PREFERENCES` (ligados: `stage_failed`,
`waiting_input`, `pr_opened`, `pr_conflict`, `discovery_finished`, `cycle_finished`; desligados: os outros quatro
e `browser`). Arquivos: `apps/api/(shared)/validation/account.schema.ts` (`notificationPreferencesSchema`, estrito
e parcial), `apps/api/(shared)/lib/account-avatar.ts`, `apps/api/app/(routes)/account/route.ts` (o `PUT` junta os
interruptores enviados aos já salvos e mantém os salvos quando só o tema muda) e, no app, a aba nova em
`account/(components)/AccountNotificationsForm.tsx`, `AccountTabs.tsx`, `accountTabRouting.ts`,
`(hooks)/useAccountMutations.tsx` (`updateNotificationsMutation`), `(validations)/accountFormSchema.ts` e a
entrada `account.notifications` em `paths.ts`.

B.5, aviso do navegador: `apps/app/shared/lib/browserNotifications.ts` e `apps/app/shared/hooks/useBrowserNotifications.ts`.
O sino passa `latestCount` (o valor só existe depois da primeira resposta) e a preferência `browser` da conta. A
primeira leitura vira a base; quando a contagem sobe, o hook lista no máximo
`min(quantas chegaram, 3)` notificações e mostra `new Notification(título, { body, tag: id })` para as não lidas.
O clique foca a janela e navega para o link. A aba de preferências tem o botão "Permitir no navegador", que só
aparece com permissão `default`, e o interruptor fica desabilitado quando o navegador não tem a API. Não há
service worker.

B.6, testes: ver "Validação".

## Contrato

- `@repo/sdk`: tipos novos (`NotificationDTO`, `NotificationType`, `NotificationParamsByType`,
  `NotificationPreferences`, `DEFAULT_NOTIFICATION_PREFERENCES`, `resolveNotificationPreferences`,
  `NOTIFICATION_UNREAD_COUNT_CAP`, `PageDTO`, `PageQuery`) e `apiClient.notification`
  (`list`, `unreadCount`, `markRead`, `markAllRead`).
- `UserPreferences` ganhou `notifications?` parcial. `AccountDTO.preferences` virou
  `Omit<UserPreferences, "notifications"> & { notifications: NotificationPreferences }` e
  `UpdateAccountRequest.preferences` aceita `notifications` parcial. Quem consome: `account/route.ts`,
  `account-avatar.ts`, `AccountPreferencesForm` (só lê `theme`, sem mudança) e o sino (lê `browser`).
- `@repo/shared`: `LogScope` ganhou `"notifications"`.
- API interna: `userRepository.findManyByIds(ids)` (lê os perfis com `getAll`, pula os apagados) e as funções de
  `board-notifications.ts` recebem o board do chamador (`notifyPullRequest(tipo, board, card, pr)`,
  `notifyCycleFinished(board, ciclo)`, `notifyDiscoveryFinished({ board, ... })`).

## Códigos de erro

Voltaram `PAGINATION_CURSOR_INVALID`, `PAGINATION_INDEX_MISSING`, `NOTIFICATION_NOT_FOUND` e
`NOTIFICATIONS_INDEX_MISSING`, com copy em `apiErrors`
(`packages/internationalization/translations/packages/shared/utils.ts`). O
`apiErrorCodesTranslated.test.ts` passa na suíte inteira da API (ver abaixo).

## i18n

`packages/internationalization/translations/apps/app/shared/notifications.ts` (arquivo novo, ligado em
`shared/index.ts`) tem título e corpo por tipo, `failedBody` para descoberta e ciclo, nomes das raias para o
`card_moved` que sai das etapas e o texto genérico de tipo desconhecido. O bloco `notifications` de
`pages/common/account.ts` tem a aba, os rótulos e descrições de cada interruptor, a permissão do navegador e a
mensagem de sucesso. Não mexi em `boards.ts`.

## Desvios em relação ao plano

- O pedido apontava o `recordEvent` de `apps/api/(shared)/lib/card-events.ts` como ponto central. Esse arquivo
  não tem `recordEvent`; o `recordEvent` que existe fica em `agent-contract/agent-tools.ts` e só vê eventos de
  ferramenta do agente. Falha por timeout ou `no_runner`, nova tentativa, mudança de coluna e PR não passam por
  ele. Por isso o ponto central é `board-notifications.ts`, chamado de onde cada resultado é decidido
  (`completeRun`, `completeDiscoveryRun`, `advance` do ciclo e os três pontos de PR).
- O link não é gravado na notificação. O app monta o caminho a partir de `boardId`, `cardSlug`,
  `discoveryId` e `cycleId` (`notificationHref`), como a central antiga fazia, para que nenhuma URL viaje no
  documento.
- `notifyStageResult` recebe `maxStageRetries` de quem chama. Em `completeRun` passo
  `effectiveLimits(board).maxStageRetries`, o mesmo valor que a Frente A usa no texto da nova tentativa.
- Em `card_moved`, `stageTitle` é a coluna que rodou (lida do run) e `toStageTitle` a coluna de destino; fora
  das etapas, `toStageTitle` vem nulo e o app usa o nome da raia (`toLane`).

## Decisões em aberto

- `pr_opened` também dispara quando o board adota uma PR que já existia. Se o aviso deve ser só para PR aberta
  pelo board, o filtro é `opened.openedByBoard` em `pull-request-open.ts`.
- Quem disparou a ação também recebe a notificação (não excluo o autor). Para um board pessoal isso é o
  esperado; num board com equipe pode incomodar.

## Validação

| Verificação | Comando | Resultado |
|-------------|---------|-----------|
| Testes da API | `cd apps/api && NODE_ENV=test npx vitest run` | 1672 de 1673 depois do ajuste de custo; a falha é `orchestratorDecide.test.ts` ("pull request conflict runs"), arquivo da Frente A |
| Testes do app | `cd apps/app && NODE_ENV=test npx vitest run` | 978 de 979; a falha é `cardRunActions.test.tsx` ("Tentativa 2 de 2"), texto de nova tentativa da Frente A/D |
| Testes do SDK | `pnpm --filter @repo/sdk test` | 15 passando |
| Typecheck SDK e i18n | `pnpm --filter @repo/sdk typecheck`, `pnpm --filter @repo/internationalization typecheck` | sem erro |
| Typecheck API | `pnpm --filter api typecheck` | erros só em `__tests__/executorChoice.test.ts` (Frente A); nenhum nos meus arquivos |
| Typecheck app | `pnpm --filter app typecheck` | 6 erros, em `cycleProgress.test.ts`, `discoveryHistory.test.tsx`, `runnerList.test.tsx` e `DiscoveryNotices.tsx` (Frentes A e D); nenhum nos meus arquivos |
| Lint | `pnpm biome check <meus arquivos>` | 78 arquivos sem pendência; `orchestratorRetry.test.ts` tem um `noMagicNumbers` na linha 144, em teste da Frente A |

Testes novos ou restaurados: `boardNotificationsReadBudget` (contagem de leituras), `notificationMapper`, `notificationRepository` (inclui a mesma chave para outra
pessoa não ser tratada como repetida), `notificationsRoute` (inclui 401 sem sessão e 404 para notificação de
outra pessoa), `boardNotifications` (filtro por preferência e por status do membro, membro nunca conferido recebe,
board lido só sem nome, membros e perfis lidos uma vez para vários avisos, nenhuma leitura sem aviso, falha de
um membro não para os outros, erro não sobe, classificação do resultado da etapa, tentativa N de M,
`card_moved`, descoberta e ciclo), `accountSchema`, `accountRoute` e `accountAvatar` (preferências), `firestoreIndexes` e dois casos em
`pullRequestSync` (conflito avisado uma vez em duas sincronizações iguais; merge avisado). No app:
`notificationsBell`, `notificationCopy` (todo tipo interpola sem sobrar `{chave}`, o dicionário tem exatamente
os tipos do SDK, links por tipo), `useNotifications` (restaurado), `browserNotifications` e
`accountNotificationsForm`.

Doze suítes da API que mockam cada dependência do orquestrador passaram a mockar também
`@/(shared)/lib/board-notifications`, porque o módulo puxa repositórios que carregam o Firebase Admin
(`server-only`): `boardCyclesRoutes`, `cardReadBudget`, `githubWebhookScript`, `orchestratorPullRequest`,
`orchestratorResumeAfterAnswer`, `orchestratorRetry`, `orchestratorTick`, `pullRequestActionRoutes`,
`pullRequestActions`, `pullRequestOpen`, `pullRequestSync` e `pullRequestWebhook`. O teste do Navbar em
`focusNotObscuredScrollPadding.test.tsx` mocka o sino. As contas `accountTabs` e `accountTabRouting` foram
atualizadas para a terceira aba.

## Custo de leitura no Firestore

A contagem de não lidas usa `count()` com teto de 100 (`NOTIFICATION_UNREAD_COUNT_CAP`). O sino consulta a cada
60 s só com a aba visível (`refetchIntervalInBackground: false`), ao focar a janela (`refetchOnWindowFocus: true`,
não `"always"`, então o foco só busca de novo quando o valor tem mais de 30 s) e ao trocar de rota com o valor
velho. O `useNotifications.test.tsx` confere essas três opções. Cada consulta custa o guard mais a agregação. A
lista só é lida com o popover aberto, 10 por página.

Do lado da emissão, uma etapa encerrada lê o card (1), a consulta de membros (N documentos) e os perfis em um
`getAll` (N documentos), e grava uma notificação por pessoa e por aviso aceito. Num board com N membros são
1 + 2N leituras por etapa, com `card_moved` incluído, e o board não é lido quando o chamador já o tem com nome.
A primeira versão lia card e run e depois relia board, membros e perfis a cada aviso, de 8 a 10 leituras com
dois membros. O `boardNotificationsReadBudget.test.ts` roda os repositórios reais contra o `fakeFirestore` e
confere a lista exata: `card/b1__login`, `boardMember?query`, `user/u1`, `user/u2`. O fake registra a consulta
como uma entrada, mas o Firestore cobra um documento por membro devolvido. Descoberta lê ainda o documento da
descoberta para contar propostas (1). O `cardReadBudget.test.ts` mede as leituras do card com o notificador
mockado, então esse custo não entra na conta dele.

A emissão continua dentro da resposta ao agente (`complete_stage`). Tirá-la do caminho da resposta, com
`after()` do Next, fica em aberto: exigiria escopo de requisição em todos os chamadores de `completeRun`, inclusive
o `tick`.

## A verificar no `/test`

Nada abaixo foi medido; não subi app nem navegador.

- O sino aparece antes do botão de tema, com badge, em claro, escuro e celular. Repro: abrir `/pt-br/boards`
  com uma notificação não lida no emulador.
- Uma etapa que falha gera notificação para o dono do board. Repro: no emulador, fazer o executor fake falhar uma
  etapa e conferir o documento `notification` com id `stage_failed_<runId>_<userId>` e o badge.
- A aba "Notificações" em `/pt-br/account?tab=notifications` salva e volta com os valores após recarregar.
- O aviso do navegador aparece quando a contagem sobe, com permissão concedida e `browser` ligado, e o clique
  leva ao card. Repro: conceder a permissão na aba, deixar o painel aberto e falhar uma etapa em outra aba.
- `PAGINATION_INDEX_MISSING` e `NOTIFICATIONS_INDEX_MISSING` só aparecem num projeto real sem os índices; o
  emulador aceita qualquer consulta.

## Lacunas de teste conhecidas

- Nenhum teste confere que `completeRun`, `completeDiscoveryRun` e `advance` chamam o notificador (as suítes do
  orquestrador o mockam sem afirmar a chamada); o comportamento de `notifyStageResult` em si está coberto.
- Não há teste de emulador para a consulta `userId + readAt == null` com `count()`, nem para a paginação contra
  o índice.

## Pendências de produção

Estão na seção 10 de `docs/PRE-PRODUCTION.md`: `firebase deploy --only firestore:indexes` com os dois índices de
`notification`, e conferir no console que a política de TTL em `notification.expiresAt` ficou ativa (o deploy
envia o `fieldOverrides` com `ttl: true`, mas o Firestore leva um tempo para criar a política). Os documentos
antigos de `notification` do core continuam no banco; com tipo desconhecido, a lista mostra o texto genérico.

O `STATE.md` desta feature não foi alterado: as três frentes rodam em paralelo e o orquestrador consolida.
