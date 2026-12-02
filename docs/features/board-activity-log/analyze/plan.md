# Plano: registro de quem fez o quê no board

- Spec: [`specs/features/board-activity-log.md`](../../../../specs/features/board-activity-log.md) (aprovada no board)
- Branch: `feat/board-activity-log`
- Ordem do slice: `packages/kanban-contract` → `packages/sdk` → `apps/api` → `apps/app` → `packages/internationalization`

## Etapa 1: análise

### 1. Contexto

**Resumo.** As ações de pessoas que mudam o rumo de um card passam a aparecer na linha do tempo do card, com autor e hora. As mudanças no board (configuração de etapa, fluxo e descoberta, membros e papéis, credenciais, recarga do `board.yml`) ganham uma página Atividade, paginada, que só `maintainer` ou acima vê.

**Problema (da spec, sem re-litigar).** Com operadores disparando pela própria credencial, uma etapa disparada por engano ou uma mudança de configuração custa a outra pessoa, e hoje não fica rastro. O card guarda só o último `movedByUserId` (`apps/api/app/(routes)/boards/[id]/cards/[slug]/move/route.ts:58`), a run guarda `triggeredByLogin` (`packages/sdk/src/types/board/run.ts:27`) que a tela não mostra, e as rotas de configuração, membros e credenciais não deixam registro. A única ação humana na timeline é a de PR (`apps/api/(shared)/lib/pull-request/pull-request-events.ts:15-26`).

**Usuários.** O dono e os mantenedores de um board pessoal com poucos membros. Operadores geram os eventos; mantenedores e o dono leem a Atividade.

**Corte de MVP (a menor fatia que entrega o "Sinal de pronto").**

1. Tipo de evento `action` na timeline do card para: mover (para Tarefas ou Concluído), disparar etapa, rodar de novo, aprovar a etapa, parar, aprovar a spec e descartar a spec.
2. Coleção `boardActivity` com uma linha por mudança no board, gravada nas rotas de `stage-settings`, `flow-settings`, `discovery-settings`, `reload`, `members` (convite), `members/[memberId]` (papel e remoção) e `credentials/scheduled-tasks/[stageKey]` (salvar e remover).
3. Rota `GET /boards/:id/activity` paginada por cursor (o `paginate` do `BaseRepository` já existe), com `requireBoardApi("manageMembers")`.
4. Página Atividade no app, aba nova na navegação do board, com "Carregar mais".
5. `expiresAt` de 180 dias nas duas gravações e política de TTL no `firestore.indexes.json`.

**Fora do corte** (da spec, mais o que ficou fora por não ser ação humana sobre card nem mudança de board):

- Exportação, filtro por pessoa, retenção configurável (fase 4).
- Ações dos agentes: já entram por `post_update` e `complete_stage`.
- Ações de PR (`pull-request/merge`, `ready`, `update-branch`, `resolve-conflicts`): já escrevem na timeline com o login (`pull-request-events.ts:19-26`).
- Responder perguntas e comentar: já são eventos `answer` e `comment` com autor.
- Ciclos (iniciar e parar) e descobertas: o ciclo já guarda `stoppedByLogin` (`packages/sdk/src/types/board/cycle.ts:31`) e mostra na tela (`CycleSummary.tsx:43-49`); a spec não lista essas rotas.
- Reordenar Tarefas (`cards/order`), sincronizar backlog (`cards/sync`) e criar rascunho (`drafts`): não mudam o rumo de um card já em andamento nem a configuração do board; a spec não lista.
- Recarga automática do `board.yml`: não existe; `applyReload` só é chamado pela rota `reload` (`apps/api/(shared)/repositories/board.repository.ts:161`, único chamador em `reload/route.ts:98`).

**Apps impactados.** `packages/kanban-contract`, `packages/sdk`, `apps/api`, `apps/app`, `packages/internationalization`. Infra: índice composto e duas políticas de TTL no `firestore.indexes.json`.

**Papel no board.**

| Quem | Timeline do card (eventos `action`) | Página Atividade |
|------|------------------------------------|------------------|
| `owner`, `maintainer` | vê (regra atual: `view`) | vê |
| `operator`, `viewer` | vê | `403 BOARD_ROLE_INSUFFICIENT`; aba oculta |
| sem acesso no GitHub | `403 BOARD_REPOSITORY_ACCESS_LOST` | idem |
| não membro | `404` (guard atual) | idem |

A capacidade `manageMembers` (`packages/kanban-contract/src/roles.ts:65-67`, mapeada em `apps/api/(shared)/lib/board-access.ts:44`) é exatamente "maintainer ou acima", como a spec recomenda.

**Dependências externas e env.** Nenhuma env nova. Firestore: um índice composto e duas políticas de TTL, publicadas pelo deploy de `firestore:indexes` (entra em `docs/PRE-PRODUCTION.md`).

**Genérico ou específico.** Domínio do board: tipos e regras no `@repo/kanban-contract` (regra de ouro 12), o resto em `apps/*`.

### 1.1 Fontes

- Spec lida por completo. Sem links externos acessíveis além do GitHub Docs citado só como referência de campos.
- Não há tela desenhada para a Atividade em `docs/design/` nem em `docs/board/SCREENS.md`. A página segue a linguagem da timeline do card (`CardEventItem.tsx`) e da lista de notificações (`NotificationsList.tsx`).

### 2. Dados (Firestore)

#### 2.1 Evento `action` em `cardEvent` (coleção existente)

O documento de evento tem todos os campos em todos os tipos, com `null` onde o tipo não usa (`apps/api/(shared)/mappers/card-event.mapper.ts:34-57`). Entram dois campos:

| Campo | Tipo | Default | `null`? | Justificativa |
|-------|------|---------|---------|---------------|
| `action` | `CardAction` (`"move" \| "trigger" \| "rerun" \| "approve_stage" \| "stop" \| "approve_spec" \| "discard_spec"`) | `null` | sim, fora do tipo `action` | Qual ação a pessoa fez. Alternativas de nome: `actionKind`, `humanAction`; `action` basta porque o `type` já diz que é ação. |
| `expiresAt` | `Date` | `null` | sim, fora do tipo `action` | TTL de 180 dias. O TTL do Firestore ignora documento com o campo `null` ou ausente, então comentário, pergunta e relatório continuam sem prazo. |

`stageKey` e `lane` do evento registram **onde o card ficou depois da ação**. É isso que põe o evento no grupo certo da timeline (`groupCardEvents.ts:17-74` agrupa por `stageKey`/`lane`) e dispensa payload extra: "moveu para Concluído" é `action: "move"` com `lane: "done"`. `cycleId` fica `null`, porque ação de pessoa tira o card do ciclo (`apps/api/(shared)/lib/orchestrator/decide.ts:186-188`). `author` usa o formato `person` que já existe (`packages/kanban-contract/src/cardEvent.ts:16-18`), com o login de `ctx.member.login`, o mesmo que as rotas passam ao orquestrador (`runs/route.ts:50`, `stop/route.ts:13`).

Documentos antigos não têm os campos: o mapper lê `action` só no `case "action"` e não expõe `expiresAt`. Sem backfill.

#### 2.2 Coleção nova `boardActivity`

Recurso **de um board**: toda leitura filtra por `boardId` depois do guard de papel.

```text
boardActivity/{autoId}
{
  boardId: string,
  actor: { userId: string, login: string },
  detail: BoardActivityDetail,      // união discriminada por `kind`, ver Etapa 2
  expiresAt: Timestamp,             // createdAt + 180 dias
  createdAt: Timestamp,
  updatedAt: Timestamp,             // igual a createdAt; o registro nunca muda
  deletedAt: null
}
```

- Sem soft delete na prática: o registro não é editado nem apagado pela API. Quem apaga é o TTL.
- **O que o registro guarda.** Campos que mudaram com valor antes e depois quando o valor é de configuração (limite de WIP, gate de aprovação, tentativas, resolução de conflitos, busca na web, papel), o login do membro afetado, a chave da etapa da credencial e o resumo do `diffBoardStages` na recarga. **Nunca** URL de disparo, token, `triggerIdLast4`, `tokenLast4` nem o `sealed` da credencial (`apps/api/(shared)/repositories/credential.repository.ts:89-98`).

#### 2.3 Consultas e o limite do `BaseRepository`

- Atividade: `where("boardId", "==", id)` + `paginate` (`apps/api/(shared)/repositories/base.repository.ts:91-127`), que ordena por `createdAt` desc e id desc, com cursor por id e `limit + 1`. Exige índice composto `boardActivity (boardId ASC, createdAt DESC)`, o mesmo formato do índice de notificações (`firestore.indexes.json:31-44`). Sem filtro `deletedAt`, como em `notification.repository.ts:37-54`, para não precisar de terceiro campo no índice.
- Timeline: nada muda. `listByCard` lê todos os eventos do card com igualdade, sem índice (`card-event.repository.ts:66-84`).
- Paginação: não precisa evoluir o `BaseRepository`. `paginate`, `encodeCursor`/`decodeCursor` (`apps/api/(shared)/lib/pagination.ts:29-53`), `parseListQuery` (`apps/api/(shared)/validation/pagination.schema.ts:24-67`) e o tratamento de `PaginationCursorError`/índice ausente (`apps/api/app/(routes)/notifications/route.ts:28-41`) já existem.

#### 2.4 TTL

Mesma forma das notificações (`apps/api/(shared)/lib/notifications.ts:8-33` grava `expiresAt`; `firestore.indexes.json:60-73` declara `ttl: true`):

```json
{ "collectionGroup": "boardActivity", "fieldPath": "expiresAt", "ttl": true, "indexes": [] },
{ "collectionGroup": "cardEvent", "fieldPath": "expiresAt", "ttl": true, "indexes": [] }
```

Regras do Firestore: nada muda; o `firestore.rules` nega todo acesso de cliente e a API usa o Admin SDK.

### 3. Contrato `@repo/sdk`

- `CardEventDTO` (`packages/sdk/src/types/board/cardEvent.ts:43-70`) ganha o membro `(CardEventBase & { type: "action"; action: CardAction })`.
- Tipo novo `BoardActivityDTO` em `packages/sdk/src/types/board/activity.ts`, reexportado em `types/board/index.ts`.
- Action nova `BoardActivityActions.list(boardId, query?: PageQuery): Promise<PageDTO<BoardActivityDTO>>`, registrada como `boardActivity` no `Client` (`packages/sdk/src/client/index.ts`, padrão das linhas 12, 27 e 44).

**Quem quebra.** A união nova falha a compilação em dois pontos do app, de propósito:
- `CardEventItem.tsx:264`: o `default` do `EventBody` assume `artifact` e lê `event.artifact.kind`;
- `CardEventItem.tsx:369`: `timelineCopy.types[event.type]` exige a chave nova no dicionário.

Os outros leitores de `event.type` comparam com um tipo só e não quebram: `latestArtifacts.ts:24,29`, `SpecDraftDetail.tsx:199`, `CardDetailClient.tsx:370`, `agent-card-view.ts:57,73`, `cycle-detail.ts:26,38`.

### 4. API

#### 4.1 Gravação nas rotas existentes

| Rota | Quando grava | O quê |
|------|--------------|-------|
| `POST cards/[slug]/move` | depois de `moved.ok` (`move/route.ts:60`); nada se `decision.unchanged` | evento `action: "move"` com o card movido |
| `POST cards/[slug]/runs` | depois de `result.ok` (`runs/route.ts:52`) | evento com `cardActionFromTrigger(result.run.trigger)`: `drag` → `trigger`, `rerun` → `rerun`, `approve` → `approve_stage` (`decide.ts:100-103`) |
| `POST cards/[slug]/stop` | depois de `result.ok` | evento `action: "stop"` |
| `POST cards/[slug]/spec/approve` | depois de `approved.ok`, nos dois ramos (`approve/route.ts:57` e `:124`) | evento `action: "approve_spec"` |
| `POST cards/[slug]/spec/discard` | depois de `refusal === null` (`discard/route.ts:31`) | evento `action: "discard_spec"` **e** linha `spec_discard` na Atividade (ver Decisões) |
| `PATCH stage-settings` | depois de `updated` | `stage_settings` com a lista de mudanças; nada se a lista sair vazia |
| `PATCH flow-settings` | depois de `updated` | `flow_settings`; nada se vazia |
| `PATCH discovery-settings` | depois de `updated` | `discovery_settings`; nada se o valor não mudou |
| `POST reload` | só no `outcome: "updated"` (`reload/route.ts:98-110`) | `config_reload` com o `sha` novo e o `diffBoardStages` |
| `POST members` | depois de `created` | `member_invite` com login e papel |
| `PATCH members/[memberId]` | depois de `updateRole` | `member_role` com login, antes e depois; nada se o papel é o mesmo |
| `DELETE members/[memberId]` | depois de `remove` | `member_remove` com login, papel e `status` (convite pendente ou membro ativo) |
| `PUT credentials/scheduled-tasks/[stageKey]` | depois de `saveScheduledTask` | `credential_save` com `stageKey` |
| `DELETE credentials/scheduled-tasks/[stageKey]` | depois de `removed` | `credential_remove` com `stageKey` |

As gravações ficam em `apps/api/(shared)/lib/activity-log.ts`, em duas funções que nunca derrubam a resposta: `recordCardAction` e `recordBoardActivity`. Seguem o `emitNotificationQuietly` (`notifications.ts:40-54`): `try/catch`, `logEvent` só com o nome do erro. A ação da pessoa já foi gravada quando o registro roda; responder 500 faria o app desfazer na tela uma mudança que aconteceu.

O evento de card é gravado numa transação que também atualiza o `updatedAt` do card e a revisão do board, como `appendAgentEvent` faz (`card-event.repository.ts:159-201`). Motivo: a tela do card relê a timeline quando o `updatedAt` do card muda (`CardDetailClient.tsx:376-389`). Se o evento entrasse depois da atualização do card sem mexer no `updatedAt`, quem estivesse olhando o card podia reler a timeline antes do evento existir e não ver mais a ação até a próxima mudança.

#### 4.2 Rota de leitura

`GET /boards/:id/activity?limit=&cursor=`, `requireBoardApi("manageMembers")`, mesma forma de `notifications/route.ts`.

#### 4.3 Validação

Sem body novo. A query usa `parseListQuery`. O `detail` é montado no servidor, mas o contrato traz `boardActivityDetailSchema` (Zod) para o mapper ler de volta com `safeParse`, como `asDecisions` faz com `stageDecisionSchema` (`card-event.mapper.ts:128-133`).

#### 4.4 Erros

Nenhum código novo. Todos já têm entrada em `apiErrors` (`packages/internationalization/translations/packages/shared/utils.ts:91,222,224`):

| `error.code` | Status | Quando |
|--------------|--------|--------|
| `BOARD_ROLE_INSUFFICIENT` | 403 | `operator`/`viewer` lendo a Atividade |
| `BOARD_REPOSITORY_ACCESS_LOST` | 403 | papel efetivo `null` |
| `BOARD_NOT_FOUND` | 404 | não membro ou board inexistente (guard) |
| `PAGINATION_CURSOR_INVALID` | 400 | cursor malformado ou que aponta para documento ausente |
| `PAGINATION_INDEX_MISSING` | 503 | índice `boardActivity (boardId, createdAt desc)` não publicado |
| `VALIDATION_FAILED` | 400 | `limit` não inteiro |

### 5. Front-end

- Rota nova `boards/(pages)/[id]/activity/` com `page.tsx` (RSC, prefetch), `ActivityClient.tsx` (`BoardActivityClient`), `loading.tsx`.
- Prefetch: `boards.detail(id)` + `prefetchInfiniteQuery` da primeira página com a mesma `queryKey` do hook. Não há precedente de `prefetchInfiniteQuery` no app; o hook de notificações não pré-carrega porque abre num popover. Se o servidor recebe 403, o `prefetch` não lança e a query errada não é desidratada, então o cliente mostra o erro pelo `loadError`.
- `queryKeys.boards.activity(id) = [...all, "activity", id]`.
- Hook `useListBoardActivity` + `fetchBoardActivity` no mesmo arquivo, com `useAuthorizedInfiniteQuery` (`apps/app/shared/hooks/useAuthorizedInfiniteQuery.ts:17-38`), espelhando `useListNotifications.ts:35-71`.
- Lista: `<ol>` no estilo da timeline (ponto, autor em destaque, frase, hora com `useFormatDisplayDateTime`), não `Table`: é um feed somente leitura sem busca nem ações, e o `Table` existe para CRUD com `searchFields`. "Carregar mais" como em `NotificationsList.tsx:108-121`.
- Estados: skeleton (`loading.tsx` com `PageSkeleton description` + lista de `Skeleton`), vazio (`Empty` com título e texto), erro (`Container loadError`), carregando mais (`Button loading`).
- Aba "Atividade" em `BoardSectionNav` (`BoardSectionNav.tsx:9-30`). Hoje a nav mostra todas as abas a todos os papéis, inclusive Configuração, que só o dono altera. Para seguir a spec ("visível para `maintainer` ou acima"), a aba só aparece quando quem chama passa o link: o tipo de `links` passa a aceitar `activity` opcional e a nav pula seção sem link. Os sete chamadores passam `activity` só quando `canManageMembers(board?.access.effectiveRole ?? null)`.
- Timeline: `CardEventItem.tsx` ganha o caso `action` no `dotTone` (ponto de pessoa), no `headline` (frase por ação com `{login}`) e no `EventBody` (`null`, a frase já diz tudo). A frase de `move` usa `timelineCopy.groups.tasks`/`groups.done` (`boards.ts` linhas 925-930) para o destino.
- Rótulo de coluna na Atividade: `stageKey` → `column` pela `config.stages` do board carregado; etapa que saiu do `board.yml` mostra a chave, como `groups.removedStage` faz na timeline.
- Título da aba: `PANEL_PAGE_TITLES["/boards/[id]/activity"]` (`apps/app/shared/lib/panelTitles.ts:21-45`) e `paths.ts` ganha `boards.activity(id)`.

### 6. i18n (pt-br)

Árvore completa na Etapa 2, seção 10.6. Resumo: `routes.platform.boards.activity`, `boards.nav.activity`, `boards.cardDetail.timeline.types.action`, `boards.cardDetail.timeline.actions.*` e o bloco novo `boards.activity`. Nenhum `apiErrors` novo.

### 7. Autorização e segurança

- Leitura da Atividade: guard `requireBoardApi("manageMembers")` na API (regra de ouro 4); a aba oculta no app é só conforto.
- Escopo: o repositório filtra por `ctx.board.id`. Um cursor forjado com id de registro de outro board não vaza nada: o `startAfter` usa só a posição (`createdAt`, id) do documento-âncora, e o filtro `boardId` continua na consulta. É o mesmo comportamento da lista de notificações.
- Ator: vem de `ctx.profile.id` e `ctx.member.login`, nunca do body.
- Segredo: o registro de credencial guarda só `stageKey`. Teste de mapper e de rota conferem que nenhum campo do `ScheduledTaskInput` (`fireUrl`, `token`) aparece no documento gravado.
- Rate limit: sem mudança; a rota é leitura paginada com teto de 100 itens (`PAGE_SIZE_MAX`).

### 8. Testes

| Nível | Arquivo | O que prova |
|-------|---------|-------------|
| Contrato (unit) | `packages/kanban-contract/__tests__/boardActivity.test.ts` | `diffStageSettings` (WIP mudou, gate mudou, etapa sem entrada conta como `null`/`false`, nada mudou → `[]`); `diffFlowOverrides` (override → `null` volta ao `board.yml`); `boardActivityDetailSchema` aceita cada `kind` e recusa campo de segredo (`.strict()`); `boardActivityExpiresAt` soma 180 dias |
| Contrato (unit) | `packages/kanban-contract/__tests__/cardEvent.test.ts` (estender) | `cardActionFromTrigger`: `drag`/`rerun`/`approve` mapeiam; `cycle`, `retry`, `answer`, `pr_comment` devolvem `null` |
| Mapper | `apps/api/__tests__/cardEventMapper.test.ts` (estender) | `type: "action"` lê `action`; valor desconhecido cai no default definido; `expiresAt` não vai para o DTO |
| Mapper | `apps/api/__tests__/boardActivityMapper.test.ts` | `Timestamp` → ISO; `detail` inválido vira `null`; ator sem login vira `""` |
| Lib | `apps/api/__tests__/activityLog.test.ts` | `recordCardAction` monta autor, `stageKey`/`lane` do card depois da ação, `cycleId: null`, `expiresAt`; erro do repositório não propaga e chama `logEvent` |
| Rota | `apps/api/__tests__/boardActivityRoute.test.ts` | 200 com `items` + `nextCursor` codificado; `maintainer` passa, `operator`/`viewer` 403 `BOARD_ROLE_INSUFFICIENT`; cursor inválido 400; `PaginationCursorError` 400; índice ausente 503 |
| Rotas (estender) | `cardRunsRoutes.test.ts`, `specApprovalRoutes.test.ts`, `boardFlowSettingsRoute.test.ts`, `boardMembersRoutes.test.ts`, `boardCredentialsRoutes.test.ts` | cada rota chama o registro com o `detail`/`action` certo no sucesso, não chama na recusa, e o PUT de credencial não passa `fireUrl` nem `token`. Esses testes hoje usam módulos reais além dos repositórios mockados; precisam de `vi.mock("@/(shared)/lib/activity-log")`, senão a gravação tenta o Firestore de verdade |
| Rotas novas de teste | `apps/api/__tests__/boardSettingsActivity.test.ts` | `stage-settings`, `discovery-settings` e `reload` (`updated` grava, `unchanged`/`missing`/`invalid` não) |
| Hook (app) | `apps/app/__tests__/useListBoardActivity.test.tsx` | primeira página, `fetchNextPage` com o cursor, `hasNextPage` falso quando `nextCursor` é `null` |
| Componente (app) | `apps/app/__tests__/boardActivityItem.test.tsx` | frase de cada `kind` com o dicionário real; `null` no WIP lê "sem limite"; override `null` lê "o do board.yml"; `detail: null` lê o texto genérico |
| Componente (app) | `apps/app/__tests__/cardEventItemAction.test.tsx` | frase de cada `action` na timeline com o login |
| Componente (app) | `apps/app/__tests__/boardSectionNav.test.tsx` | aba Atividade some sem link e aparece com link |
| Existente | `apps/app/__tests__/panelTitles.test.ts` | já reprova rota sem título; passa a cobrir `/boards/[id]/activity` |
| Existente | `apps/api/__tests__/apiErrorCodesTranslated.test.ts` | segue verde (nenhum código novo) |

Nenhum teste com emulador. A consulta nova é do mesmo formato da de notificações, já exercitada; a falta do índice é tratada e testada pela rota com `isMissingIndexError`. O índice e o TTL são publicação de infra e vão para `docs/PRE-PRODUCTION.md`.

### 8.1 O que o `/test` vai percorrer

Preparação: `pnpm emulators` + `pnpm seed` + `pnpm dev`, board de QA como no `/test` de `card-timeline` e `board-members` (o `apps/e2e` monta board e papéis no emulador). Os dois índices locais não são exigidos pelo emulador.

| Fluxo | Ação | Esperado |
|-------|------|----------|
| Sinal de pronto | como dono, mover um card de Tarefas para Concluído; depois, em Configuração, mudar o limite de WIP de uma etapa | o card mostra no grupo Concluído "<login> moveu para Concluído" com hora; Atividade mostra no topo "<login> mudou o limite de WIP de <coluna>: <antes> → <depois>" |
| Disparar, parar, rodar de novo | arrastar um card para uma etapa, parar, disparar de novo na mesma etapa | três eventos na timeline, no grupo da etapa, na ordem |
| Aprovar e descartar spec | aprovar um rascunho; descartar outro | evento "aprovou a spec" no grupo Tarefas; descarte aparece na Atividade com o título da spec |
| Membros | convidar, mudar papel, remover | três linhas na Atividade com o login do membro e os papéis |
| Credencial | salvar e remover a tarefa agendada de uma etapa | duas linhas na Atividade com a coluna; nenhum trecho de URL ou token na tela nem na resposta (`network`) |
| Recarga | recarregar `board.yml` sem mudança, e com mudança se o fixture permitir | sem linha no primeiro caso; linha com etapas adicionadas/removidas no segundo (🔒 se o fixture não tiver como mudar o arquivo) |
| Paginação | gerar mais de 20 linhas (ex.: alternar o toggle de busca na web) | "Carregar mais" traz a página seguinte sem repetir linha; some quando acaba |
| Papel | abrir a Atividade como `operator` ou `viewer` | aba ausente; URL direta mostra o erro traduzido de `BOARD_ROLE_INSUFFICIENT` |
| Vazio | board novo sem mudanças | estado vazio da Atividade |

Light, dark e mobile (390 px) na Atividade e na timeline com eventos `action`. Mobile: a aba nova cabe na faixa rolável da nav (`BoardSectionNav.tsx:98-104`).

Não observável sem infra: expiração real pelo TTL (o emulador não aplica TTL). Vira 🔒; a prova é o `expiresAt` gravado, conferido no documento pelo emulador ou no teste da lib.

### 9. Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **Mover um card deixa evento com autor e hora**
  Ao mover um card para Tarefas ou Concluído pela rota `move`, a timeline mostra no grupo de destino a frase "<login> moveu para <Tarefas|Concluído>" com a hora. Mover para a mesma posição (`decision.unchanged`) não grava evento. A recusa (`CARD_RUN_ACTIVE`, `CARD_DRAFT_NOT_APPROVED`, `CARD_NOT_FOUND`) também não.

- [ ] **Disparar, rodar de novo e aprovar a etapa viram eventos distintos**
  A rota `runs` grava `trigger` quando o card entra numa etapa, `rerun` quando roda de novo a mesma etapa e `approve_stage` quando aprova uma etapa que esperava aprovação. Disparos que não são de pessoa (ciclo, nova tentativa automática, retomada após resposta, comentário ou conflito de PR) não gravam evento `action`. Recusas (`CARD_RUN_ACTIVE`, `RUN_NO_CREDENTIAL_FOR_STAGE`, `RUN_EXECUTOR_UNAVAILABLE`) não gravam.

- [ ] **Parar uma etapa deixa evento**
  A rota `stop` grava "<login> parou a etapa" no grupo da etapa. Parar um card sem run ativa devolve o erro atual e não grava.

- [ ] **Aprovar e descartar spec deixam evento**
  Aprovar um rascunho ou uma spec do backlog grava "<login> aprovou a spec" no grupo Tarefas. Descartar um rascunho grava o evento no card e uma linha na Atividade com o título e o slug da spec, porque o card sai do board e a timeline dele deixa de abrir.

- [ ] **Mudança de limite de WIP e gate de aprovação aparece na Atividade**
  Salvar `stage-settings` grava uma linha com cada campo que mudou por etapa, com valor antes e depois. `wipLimit` `null` aparece como "sem limite". Salvar sem mudar nada não grava linha. Um `PATCH` recusado (`VALIDATION_FAILED`, `BOARD_ROLE_INSUFFICIENT`) não grava.

- [ ] **Mudança de fluxo e de descoberta aparece na Atividade**
  `flow-settings` grava `maxStageRetries` e `autoResolveConflicts` que mudaram; voltar ao valor do arquivo (`null`) aparece como "o valor do board.yml". `discovery-settings` grava a troca de `webSearch` só quando o valor muda.

- [ ] **Recarga do board.yml aparece na Atividade só quando muda o board**
  `reload` com `outcome: "updated"` grava uma linha com o sha curto e as etapas adicionadas, removidas e alteradas. `unchanged`, `missing`, `invalid` e `BOARD_RELOAD_STAGE_HAS_CARDS` não gravam.

- [ ] **Membros e papéis aparecem na Atividade**
  Convite grava login e papel. Mudança de papel grava login, papel anterior e novo, e não grava quando o papel enviado é o atual. Remoção grava login e papel, com texto diferente para convite pendente cancelado e membro ativo removido. Recusas (`BOARD_MEMBER_ALREADY_EXISTS`, `BOARD_MEMBER_CHANGE_FORBIDDEN`, `BOARD_MEMBER_ROLE_NOT_ALLOWED`, `BOARD_MEMBER_NOT_FOUND`) não gravam.

- [ ] **Credencial registrada sem segredo**
  Salvar ou remover a tarefa agendada de uma etapa grava só a chave da etapa e a ação. O documento gravado, a resposta da Atividade e a tela não contêm URL de disparo, token nem os últimos caracteres de nenhum dos dois. `CREDENTIALS_ENCRYPTION_NOT_CONFIGURED`, `CREDENTIAL_STAGE_NOT_FOUND`, `CREDENTIAL_STAGE_NOT_CLOUD`, `CREDENTIAL_FIRE_URL_INVALID` e `CREDENTIAL_NOT_FOUND` não gravam.

- [ ] **Atividade só para maintainer ou acima**
  `GET /boards/:id/activity` responde 200 para `owner` e `maintainer`, 403 `BOARD_ROLE_INSUFFICIENT` para `operator` e `viewer`, 403 `BOARD_REPOSITORY_ACCESS_LOST` para quem perdeu o repositório e 404 para quem não é membro. No app, a aba some para quem não pode ver; a URL digitada à mão mostra a mensagem traduzida do erro.

- [ ] **Atividade paginada da mais recente para a mais antiga**
  A primeira página traz até 20 linhas em ordem decrescente de criação, com `nextCursor` quando há mais. "Carregar mais" traz a seguinte sem repetir nem pular linha, inclusive com duas linhas gravadas no mesmo milissegundo. `limit` acima de 100 é reduzido a 100. Cursor malformado ou de documento apagado responde 400 `PAGINATION_CURSOR_INVALID`; sem o índice, 503 `PAGINATION_INDEX_MISSING`. Clicar duas vezes em "Carregar mais" não duplica a página.

- [ ] **Linha legível mesmo com a etapa removida ou o registro estranho**
  Coluna de uma etapa que saiu do `board.yml` aparece pela chave. Um `detail` que não passa no schema aparece com o autor, a hora e um texto genérico, sem quebrar a página.

- [ ] **Registro com prazo de expiração**
  Toda linha da Atividade e todo evento `action` gravam `expiresAt` 180 dias depois de `createdAt`. Comentários, perguntas, respostas, relatórios e atualizações continuam sem `expiresAt`. O `firestore.indexes.json` declara a política de TTL nas duas coleções.

- [ ] **Falha ao registrar não derruba a ação**
  Se a gravação do registro falhar, a ação da pessoa responde como antes (mesmo status e corpo) e a API loga o evento `activity-log` com o nome do erro, sem caminho de documento nem payload.

- [ ] **Outra tela aberta vê o evento novo**
  Com o card aberto em outra sessão, a ação feita por uma pessoa aparece na timeline da outra sem recarregar a página, pela mudança do `updatedAt` do card que a gravação do evento faz.

- [ ] **Tema e responsivo**
  A Atividade e os eventos `action` da timeline ficam legíveis em light e dark, e em 390 px a aba nova é alcançável pela rolagem da navegação e as linhas quebram sem rolagem horizontal.

## Etapa 2: blueprint técnico

### 10.1 Contrato (`@repo/kanban-contract`)

`packages/kanban-contract/src/cardEvent.ts`:

```ts
export const CARD_EVENT_TYPES = [
    "update", "question", "answer", "artifact", "report", "comment",
    "action",
] as const;

export const CARD_ACTIONS = [
    "move", "trigger", "rerun", "approve_stage", "stop",
    "approve_spec", "discard_spec",
] as const;
export type CardAction = (typeof CARD_ACTIONS)[number];

/** Only a person's own start of a stage is an action; starts the board makes on its own are not. */
export function cardActionFromTrigger(trigger: RunTrigger): CardAction | null {
    switch (trigger) {
        case "drag": return "trigger";
        case "rerun": return "rerun";
        case "approve": return "approve_stage";
        default: return null;
    }
}
```

Arquivo novo `packages/kanban-contract/src/boardActivity.ts` (exportado em `src/index.ts`):

```ts
export const BOARD_ACTIVITY_RETENTION_DAYS = 180;

export const BOARD_ACTIVITY_KINDS = [
    "stage_settings", "flow_settings", "discovery_settings", "config_reload",
    "member_invite", "member_role", "member_remove",
    "credential_save", "credential_remove", "spec_discard",
] as const;
export type BoardActivityKind = (typeof BOARD_ACTIVITY_KINDS)[number];

export type StageSettingChange =
    | { stageKey: string; field: "wipLimit"; before: number | null; after: number | null }
    | { stageKey: string; field: "approvalGate"; before: boolean; after: boolean };

export type FlowSettingChange =
    | { field: "maxStageRetries"; before: number | null; after: number | null }
    | { field: "autoResolveConflicts"; before: boolean | null; after: boolean | null };

export type BoardActivityDetail =
    | { kind: "stage_settings"; changes: StageSettingChange[] }
    | { kind: "flow_settings"; changes: FlowSettingChange[] }
    | { kind: "discovery_settings"; webSearch: { before: boolean; after: boolean } }
    | { kind: "config_reload"; sha: string; stages: BoardStagesDiff }
    | { kind: "member_invite"; login: string; role: InvitableBoardRole }
    | { kind: "member_role"; login: string; before: BoardRole; after: BoardRole }
    | { kind: "member_remove"; login: string; role: BoardRole; status: BoardMemberStatus }
    | { kind: "credential_save"; stageKey: string }
    | { kind: "credential_remove"; stageKey: string }
    | { kind: "spec_discard"; slug: string; title: string };

/** Each object is `.strict()`, so a write that slips in another field is refused, a secret included. */
export const boardActivityDetailSchema: z.ZodType<BoardActivityDetail>;

type StageSettingValues = { wipLimit: number | null; approvalGate: boolean };

/** A stage missing from either side reads as no limit and no gate. */
export function diffStageSettings(
    before: Record<string, StageSettingValues>,
    after: Record<string, StageSettingValues>
): StageSettingChange[];

/** `null` on either side is "as board.yml says". */
export function diffFlowOverrides(
    before: BoardFlowOverrides,
    after: BoardFlowOverrides
): FlowSettingChange[];

export function boardActivityExpiresAt(createdAt: Date): Date;
```

`BoardMemberStatus` só existe no SDK (`packages/sdk/src/types/board/member.ts:11`), e o contrato não importa do SDK. O `detail` declara `status: "pending" | "active"` no contrato; mover o tipo para o contrato fica fora desta tarefa.

`packages/kanban-contract/src/flowSettings.ts`: exportar `flowOverridesOf(settings: BoardFlowSettings): BoardFlowOverrides`, a partir do `overrideOf` privado (linhas 109-110), para a rota ter o "antes" sem duplicar a regra.

### 10.2 SDK

`packages/sdk/src/types/board/cardEvent.ts`:

```diff
     | (CardEventBase & {
           type: "comment";
           markdown: string;
           editedAt: string | null;
-      });
+      })
+    | (CardEventBase & { type: "action"; action: CardAction });
```

`packages/sdk/src/types/board/activity.ts` (novo):

```ts
import type { BoardActivityDetail } from "@repo/kanban-contract";

export type BoardActivityActorDTO = { userId: string; login: string };

export type BoardActivityDTO = {
    id: string;
    boardId: string;
    actor: BoardActivityActorDTO;
    /** `null` when the stored record no longer matches the contract. */
    detail: BoardActivityDetail | null;
    createdAt: string;
};
```

`packages/sdk/src/actions/boardActivity/action.ts` (novo):

```ts
const activityPath = (boardId: string) =>
    `/boards/${encodeURIComponent(boardId)}/activity`;

export default class BoardActivityActions {
    // biome-ignore lint/style/noParameterProperties: SDK client pattern
    constructor(private readonly client: Client) {
        this.client = client;
    }

    async list(boardId: string, query?: PageQuery): Promise<PageDTO<BoardActivityDTO>> {
        const { data } = await this.client.request<Response<PageDTO<BoardActivityDTO>>>({
            url: activityPath(boardId),
            method: "GET",
            params: {
                ...(query?.limit ? { limit: query.limit } : {}),
                ...(query?.cursor ? { cursor: query.cursor } : {}),
            },
        });
        return data.data;
    }
}
```

`packages/sdk/src/client/index.ts`: import, campo `boardActivity!: BoardActivityActions;` e `this.boardActivity = new BoardActivityActions(this);`.

### 10.3 API

#### Persistência

`apps/api/(shared)/mappers/card-event.mapper.ts`:

```diff
 export type CardEventDocument = {
     ...
     editedAt: Date | null;
+    action: CardAction | null;
+    expiresAt: Date | null;
 };
 export type CardEventWrite = ... Partial<Pick<CardEventDocument,
-    "markdown" | ... | "cycleId">>;
+    "markdown" | ... | "cycleId" | "action" | "expiresAt">>;

 export function cardEventDocument(write: CardEventWrite): CardEventDocument {
     return {
         ...
         editedAt: null,
+        action: write.action ?? null,
+        expiresAt: write.expiresAt ?? null,
     };
 }

+const asAction = (value: unknown): CardAction =>
+    CARD_ACTIONS.includes(value as CardAction) ? (value as CardAction) : "move";

         switch (asType(row.type)) {
+            case "action":
+                return { ...base, type: "action", action: asAction(row.action) };
```

`apps/api/(shared)/repositories/card-event.repository.ts`, método novo:

```ts
/**
 * Writes what a person did to the card. The card's `updatedAt` moves in the same
 * transaction, which is how a screen already showing the card learns of the event.
 */
async appendPersonAction(write: CardEventWrite & { type: "action" }): Promise<CardEventDTO> {
    const ref = this.db.collection(this.table).doc();
    const at = new Date();
    const document = {
        ...cardEventDocument(write),
        createdAt: at,
        updatedAt: at,
        deletedAt: null,
    };
    await this.db.runTransaction(async (transaction) => {
        transaction.set(ref, document);
        transaction.update(this.cardRef(write.cardId), { updatedAt: at });
        bumpBoardInTransaction(transaction, this.db, write.boardId, { now: at });
    });
    return this.toDTO(ref.id, document);
}
```

O `expiresAt` é calculado a partir do mesmo `at`; na implementação, receba `now` no `write` ou calcule dentro do método com `boardActivityExpiresAt(at)`, para `createdAt` e `expiresAt` saírem do mesmo instante.

`apps/api/(shared)/mappers/board-activity.mapper.ts` (novo):

```ts
export const BOARD_ACTIVITY_TABLE = "boardActivity";

class BoardActivityMapper extends Mapper<FirestoreDocumentRow, BoardActivityDTO> {
    toDTO(row: FirestoreDocumentRow): BoardActivityDTO {
        const actor = asRecord(row.actor);
        const detail = boardActivityDetailSchema.safeParse(row.detail);
        return {
            id: row.id,
            boardId: text(row.boardId),
            actor: { userId: text(actor.userId), login: text(actor.login) },
            detail: detail.success ? detail.data : null,
            createdAt: normalizeFirestoreInstant(row.createdAt),
        };
    }

    toPersistence(input) {
        // whitelist: boardId, actor, detail, expiresAt
    }
}
export const boardActivityMapper = new BoardActivityMapper();
```

`apps/api/(shared)/repositories/board-activity.repository.ts` (novo):

```ts
export type BoardActivityRecordInput = {
    boardId: string;
    actor: BoardActivityActorDTO;
    detail: BoardActivityDetail;
    now: Date;
};

class BoardActivityRepository extends BaseRepository<BoardActivityDTO> {
    constructor() {
        super(db, BOARD_ACTIVITY_TABLE, boardActivityMapper);
    }

    listByBoard(boardId: string, page: PageRequest): Promise<RepositoryPage<BoardActivityDTO>> {
        return this.paginate(
            this.db.collection(this.table).where("boardId", "==", boardId),
            page
        );
    }

    async append(input: BoardActivityRecordInput): Promise<void> {
        await this.db.collection(this.table).add({
            boardId: input.boardId,
            actor: input.actor,
            detail: input.detail,
            expiresAt: boardActivityExpiresAt(input.now),
            createdAt: input.now,
            updatedAt: input.now,
            deletedAt: null,
        });
    }
}
export const boardActivityRepository = new BoardActivityRepository();
```

#### Lib de gravação

`apps/api/(shared)/lib/activity-log.ts` (novo):

```ts
type Actor = { profile: UserDTO; member: Pick<BoardMemberRecord, "login"> };

const personOf = (actor: Actor) => ({
    userId: actor.profile.id,
    login: actor.member.login,
});

/** The card as it sits after the action: its lane and stage file the event under the right group. */
export async function recordCardAction(
    actor: Actor,
    card: Pick<CardRecord, "id" | "boardId" | "lane" | "stageKey">,
    action: CardAction,
    now: Date = new Date()
): Promise<void> {
    try {
        await cardEventRepository.appendPersonAction({
            boardId: card.boardId,
            cardId: card.id,
            stageKey: card.stageKey,
            lane: card.lane,
            type: "action",
            author: { kind: "person", ...personOf(actor) },
            action,
            expiresAt: boardActivityExpiresAt(now),
        });
    } catch (error) {
        // Only the error name: a Firestore message echoes document paths and payloads.
        logEvent("activity-log", "card-action-failed", {
            action,
            reason: error instanceof Error ? error.name : "unknown",
        });
    }
}

export async function recordBoardActivity(
    actor: Actor & { boardId: string },
    detail: BoardActivityDetail,
    now: Date = new Date()
): Promise<void> {
    try {
        await boardActivityRepository.append({
            boardId: actor.boardId,
            actor: personOf(actor),
            detail,
            now,
        });
    } catch (error) {
        logEvent("activity-log", "board-activity-failed", {
            kind: detail.kind,
            reason: error instanceof Error ? error.name : "unknown",
        });
    }
}
```

O `ctx` do `requireBoardApi` já tem `profile`, `member` e `board`, então as rotas chamam `recordCardAction(ctx, card, "move")` e `recordBoardActivity({ ...ctx, boardId: ctx.board.id }, detail)`.

#### Pseudo-diffs das rotas

`cards/[slug]/move/route.ts`:

```diff
         if (!moved.ok) {
             return errorResponse(moved.code, MOVE_REFUSAL_STATUS[moved.code]);
         }
+        await recordCardAction(ctx, moved.card, "move");
         return Response.json({ data: await presentCard(moved.card) });
```

`cards/[slug]/runs/route.ts`:

```diff
         if (!result.ok) {
             return errorResponse(result.code, result.status);
         }
+        const action = cardActionFromTrigger(result.run.trigger);
+        if (action) {
+            await recordCardAction(ctx, result.card, action);
+        }
```

`cards/[slug]/stop/route.ts`: `await recordCardAction(ctx, result.card, "stop")` depois do `if (!result.ok)`.

`cards/[slug]/spec/approve/route.ts`: nos dois sucessos, `await recordCardAction(ctx, approved.card, "approve_spec")`.

`cards/[slug]/spec/discard/route.ts`:

```diff
         const refusal = await cardRepository.discardDraft(card.id, new Date());
         if (refusal !== null) { ... }
+        await recordCardAction(ctx, card, "discard_spec");
+        await recordBoardActivity(
+            { ...ctx, boardId: ctx.board.id },
+            { kind: "spec_discard", slug: card.slug, title: card.title }
+        );
         return new Response(null, { status: NO_CONTENT });
```

`stage-settings/route.ts`:

```diff
     if (!updated) { ... }
+    const changes = diffStageSettings(ctx.board.stageSettings, stageSettings);
+    if (changes.length > 0) {
+        await recordBoardActivity(
+            { ...ctx, boardId: ctx.board.id },
+            { kind: "stage_settings", changes }
+        );
+    }
```

`flow-settings/route.ts`:

```diff
+    const before = flowOverridesOf(ctx.board.flowSettings);
+    const after = mergeFlowOverrides(ctx.board.flowSettings, parsed.value);
-    const updated = await boardRepository.updateFlowSettings(ctx.board.id, mergeFlowOverrides(ctx.board.flowSettings, parsed.value));
+    const updated = await boardRepository.updateFlowSettings(ctx.board.id, after);
     if (!updated) { ... }
+    const changes = diffFlowOverrides(before, after);
+    if (changes.length > 0) {
+        await recordBoardActivity({ ...ctx, boardId: ctx.board.id }, { kind: "flow_settings", changes });
+    }
```

`discovery-settings/route.ts`: se `ctx.board.discoverySettings.webSearch !== parsed.value.webSearch`, grava `{ kind: "discovery_settings", webSearch: { before, after } }`.

`reload/route.ts`, depois de `applyReload`:

```diff
     await boardRepository.applyReload(id, patch);
+    await recordBoardActivity(
+        { ...ctx, boardId: id },
+        { kind: "config_reload", sha: file.sha, stages: changes },
+        readAt
+    );
```

`members/route.ts` (POST): `{ kind: "member_invite", login: created.login, role: created.role }` antes do 201.

`members/[memberId]/route.ts`:

```diff
         await boardMemberRepository.updateRole(lookup.target.id, role);
+        if (lookup.target.role !== role) {
+            await recordBoardActivity({ ...ctx, boardId: ctx.board.id }, {
+                kind: "member_role",
+                login: lookup.target.login,
+                before: lookup.target.role,
+                after: role,
+            });
+        }
 ...
         await boardMemberRepository.remove(lookup.target.id);
+        await recordBoardActivity({ ...ctx, boardId: ctx.board.id }, {
+            kind: "member_remove",
+            login: lookup.target.login,
+            role: lookup.target.role,
+            status: lookup.target.status,
+        });
```

`credentials/scheduled-tasks/[stageKey]/route.ts`: depois do `logEvent("credential", "saved", …)`, `{ kind: "credential_save", stageKey: ctx.params.stageKey }`; depois do `logEvent("credential", "removed", …)`, `{ kind: "credential_remove", stageKey: ctx.params.stageKey }`. Nenhum campo de `parsed.value` entra.

#### Rota nova

`apps/api/app/(routes)/boards/[id]/activity/route.ts`:

```ts
export const GET = requireBoardApi("manageMembers", async (req, ctx) => {
    const parsedQuery = parseListQuery(req);
    if (!parsedQuery.ok) {
        return parsedQuery.response;
    }
    try {
        const page = await boardActivityRepository.listByBoard(ctx.board.id, parsedQuery.value);
        return Response.json({
            data: {
                items: page.items,
                nextCursor: page.nextCursorId ? encodeCursor(page.nextCursorId) : null,
            },
        });
    } catch (error) {
        if (error instanceof PaginationCursorError) {
            return Response.json({ error: { code: "PAGINATION_CURSOR_INVALID" } }, { status: HTTP_STATUS.BAD_REQUEST });
        }
        if (isMissingIndexError(error)) {
            return Response.json({ error: { code: "PAGINATION_INDEX_MISSING" } }, { status: HTTP_STATUS.SERVICE_UNAVAILABLE });
        }
        throw error;
    }
});
```

Resposta de exemplo (`GET /boards/b1/activity?limit=2`):

```json
{
  "data": {
    "items": [
      {
        "id": "a9",
        "boardId": "b1",
        "actor": { "userId": "u1", "login": "joao-pm" },
        "detail": {
          "kind": "stage_settings",
          "changes": [{ "stageKey": "develop", "field": "wipLimit", "before": 2, "after": 3 }]
        },
        "createdAt": "2026-12-02T15:40:00.000Z"
      },
      {
        "id": "a8",
        "boardId": "b1",
        "actor": { "userId": "u1", "login": "joao-pm" },
        "detail": { "kind": "credential_save", "stageKey": "review" },
        "createdAt": "2026-12-02T15:31:12.000Z"
      }
    ],
    "nextCursor": "eyJ2IjoxLCJpZCI6ImE4In0"
  }
}
```

Evento `action` de exemplo na timeline (`GET /boards/b1/cards/login-form/events`):

```json
{
  "id": "e42",
  "boardId": "b1",
  "cardId": "b1__login-form",
  "stageKey": null,
  "lane": "done",
  "author": { "kind": "person", "userId": "u1", "login": "joao-pm" },
  "runId": null,
  "type": "action",
  "action": "move",
  "createdAt": "2026-12-02T15:39:58.000Z",
  "updatedAt": "2026-12-02T15:39:58.000Z",
  "isOwn": false
}
```

`firestore.indexes.json`:

```diff
+    {
+      "collectionGroup": "boardActivity",
+      "queryScope": "COLLECTION",
+      "fields": [
+        { "fieldPath": "boardId", "order": "ASCENDING" },
+        { "fieldPath": "createdAt", "order": "DESCENDING" }
+      ]
+    }
   ],
   "fieldOverrides": [
     ...
+    { "collectionGroup": "boardActivity", "fieldPath": "expiresAt", "ttl": true, "indexes": [] },
+    { "collectionGroup": "cardEvent", "fieldPath": "expiresAt", "ttl": true, "indexes": [] }
   ]
```

### 10.4 Front

Árvore (`B` = `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards`):

```text
B/(pages)/[id]/activity/
  page.tsx                  RSC: metadata + prefetch de board.detail e da 1ª página
  BoardActivityClient.tsx   "use client": Header, nav, PageHeader, lista, carregar mais
  loading.tsx               PageSkeleton description + Skeleton das linhas
B/(hooks)/useListBoardActivity.tsx      useListBoardActivity + fetchBoardActivity
B/(components)/BoardActivityItem.tsx    uma linha (autor, frase, mudanças, hora)
B/(components)/boardActivityText.ts     detail → frase e linhas de mudança (puro, testável)
```

Alterações:

- `apps/app/shared/lib/queryKeys.ts`: `activity: (id: string) => [...queryKeys.boards.all, "activity", id] as const`.
- `apps/app/app/[locale]/(authenticated)/(common)/paths.ts`: `activity(id)` → `/boards/:id/activity`.
- `apps/app/shared/lib/panelTitles.ts`: `"/boards/[id]/activity"` → `routes.platform.boards.activity`.
- `B/(components)/BoardSectionNav.tsx`:

```diff
 export type BoardSection =
     | "board" | "cycles" | "discoveries" | "members" | "settings" | "credentials"
+    | "activity";

 type BoardSectionNavProps = {
     active: BoardSection;
-    links: Record<BoardSection, string>;
+    /** A section without a link is not shown; the activity link is only passed to who may read it. */
+    links: Record<Exclude<BoardSection, "activity">, string> & { activity?: string };
     boardsDictionary: BoardsDictionary;
 };

-const SECTIONS: BoardSection[] = ["board", "cycles", "discoveries", "members", "settings", "credentials"];
+const SECTIONS: BoardSection[] = ["board", "cycles", "discoveries", "members", "settings", "activity", "credentials"];
 ...
-                {SECTIONS.map((section) => {
+                {SECTIONS.filter((section) => links[section] !== undefined).map((section) => {
```

- Os sete chamadores (`BoardClient.tsx`, `BoardCyclesClient.tsx`, `BoardDiscoveriesClient.tsx`, `DiscoveryDetailClient.tsx`, `BoardMembersClient.tsx:87-98`, `BoardSettingsClient.tsx`, `BoardCredentialsClient.tsx:112-120`) e o cliente novo passam `activity: canManageMembers(role) ? routes.boards.activity(id).url : undefined`. Atualizar os testes que montam a nav (`boardSettingsClient.test.tsx`, `boardMembersChangeRole.test.tsx`) se o snapshot de links mudar.
- `B/(components)/CardEventItem.tsx`:

```diff
     switch (event.type) {
         ...
         case "comment":
         case "answer":
+        case "action":
             return PERSON_DOT;

 function headline(event, timelineCopy) {
     const login = authorName(event);
+    if (event.type === "action") {
+        return fillMessage(timelineCopy.actions[event.action], {
+            login,
+            lane: event.lane === "done" ? timelineCopy.groups.done : timelineCopy.groups.tasks,
+        });
+    }

 function EventBody(...) {
     switch (event.type) {
+        case "action":
+            return null;
```

Conferir na implementação se o contêiner do `EventBody` deixa espaço vazio quando o corpo é `null`; se deixar, renderizar o corpo condicionalmente.

- `BoardActivityClient.tsx`: `Container` com `header` (nav + `PageHeader` com título e subtítulo que cita os 180 dias via `BOARD_ACTIVITY_RETENTION_DAYS`), `loadError` de `handleClientError(new FormattedError(error, locale))`, lista e botão "Carregar mais" com `loading={isFetchingNextPage}` e `disabled` enquanto carrega.

Sem formulário: nenhum `HookForm*` nesta feature.

### 10.5 Rótulos das mudanças

| `detail` | Frase (com `{login}` em destaque) | Linhas de mudança |
|----------|-----------------------------------|-------------------|
| `stage_settings` | mudou a configuração das etapas | `Limite de WIP de {column}: {before} → {after}`; `Aprovação antes de {column}: {before} → {after}` |
| `flow_settings` | mudou o fluxo do board | `Novas tentativas por etapa: …`; `Resolver conflitos sozinho: …` |
| `discovery_settings` | ligou/desligou a busca na web das descobertas | (nenhuma) |
| `config_reload` | recarregou o board.yml ({sha}) | `Etapas adicionadas: …`, `removidas: …`, `alteradas: …`, `Ordem das colunas mudou` |
| `member_invite` | convidou {member} como {role} | |
| `member_role` | mudou o papel de {member}: {before} → {after} | |
| `member_remove` | removeu {member} ({role}) / cancelou o convite de {member} | |
| `credential_save` | salvou a tarefa agendada de {column} | |
| `credential_remove` | removeu a tarefa agendada de {column} | |
| `spec_discard` | descartou a spec "{title}" | |
| `null` | fez uma mudança que esta versão não sabe mostrar | |

Valores: `null` no WIP → "sem limite"; `null` no fluxo → "o valor do board.yml"; booleano → "ligado"/"desligado"; papel → `boards.roles.*` (`boards.ts:111-116`).

### 10.6 i18n (pt-br)

`packages/internationalization/translations/apps/app/pages/common/routes/index.ts`:

```ts
platform: { boards: { ..., activity: "Atividade" } }
```

`packages/internationalization/translations/apps/app/pages/common/boards.ts`:

```ts
nav: { ..., activity: "Atividade" },
cardDetail: {
    timeline: {
        types: { ..., action: "Ação" },
        actions: {
            move: "{login} moveu para {lane}",
            trigger: "{login} disparou a etapa",
            rerun: "{login} rodou a etapa de novo",
            approve_stage: "{login} aprovou a etapa",
            stop: "{login} parou a etapa",
            approve_spec: "{login} aprovou a spec",
            discard_spec: "{login} descartou a spec",
        },
    },
},
activity: {
    title: "Atividade",
    subtitle: "Mudanças de configuração, membros, credenciais e recargas do board.yml. Cada registro fica guardado por {days} dias.",
    loadError: "Não foi possível carregar a atividade.",
    loadMore: "Carregar mais",
    empty: {
        title: "Nenhuma mudança registrada",
        body: "Quando alguém mudar a configuração, os membros ou as credenciais deste board, aparece aqui.",
    },
    kinds: {
        stage_settings: "{login} mudou a configuração das etapas",
        flow_settings: "{login} mudou o fluxo do board",
        discovery_settings_on: "{login} ligou a busca na web das descobertas",
        discovery_settings_off: "{login} desligou a busca na web das descobertas",
        config_reload: "{login} recarregou o board.yml ({sha})",
        member_invite: "{login} convidou {member} como {role}",
        member_role: "{login} mudou o papel de {member}: {before} → {after}",
        member_remove: "{login} removeu {member} ({role})",
        member_cancel_invite: "{login} cancelou o convite de {member}",
        credential_save: "{login} salvou a tarefa agendada de {column}",
        credential_remove: "{login} removeu a tarefa agendada de {column}",
        spec_discard: "{login} descartou a spec \"{title}\"",
        unknown: "{login} fez uma mudança que esta versão não sabe mostrar",
    },
    fields: {
        wipLimit: "Limite de WIP de {column}",
        approvalGate: "Aprovação antes de {column}",
        maxStageRetries: "Novas tentativas por etapa",
        autoResolveConflicts: "Resolver conflitos sozinho",
        change: "{field}: {before} → {after}",
    },
    values: {
        noLimit: "sem limite",
        fromYml: "o valor do board.yml",
        on: "ligado",
        off: "desligado",
    },
    reload: {
        added: "Etapas adicionadas: {stages}",
        removed: "Etapas removidas: {stages}",
        changed: "Etapas alteradas: {stages}",
        moved: "A ordem das colunas mudou",
    },
},
```

`apiErrors`: nada novo.

### 10.7 Documentação

- `docs/board/ACCESS.md`: linha de `maintainer` passa a citar "ver a Atividade do board".
- `docs/board/SCREENS.md`: linha "Atividade (sem tela no desenho)" na seção de telas do board, apontando `board-activity-log`.
- `docs/PRE-PRODUCTION.md`, seção 10: índice `boardActivity (boardId, createdAt desc)` e as políticas de TTL em `boardActivity.expiresAt` e `cardEvent.expiresAt`, com o efeito de cada falta (503 `PAGINATION_INDEX_MISSING` na Atividade; sem TTL, os registros passam dos 180 dias e só o armazenamento cresce).

### 10.8 Ordem de implementação e commits

1. `feat(kanban-contract): card action event and board activity contract`: `cardEvent.ts`, `boardActivity.ts`, `flowSettings.ts` (`flowOverridesOf`), `index.ts`, testes do contrato.
2. `feat(sdk): board activity list and action card events`: tipos e action, registro no `Client`.
3. `feat(api): store card action events`: mapper, `appendPersonAction`, `activity-log.ts` (parte de card), rotas `move`, `runs`, `stop`, `spec/approve`, `spec/discard`, testes.
4. `feat(api): record board activity on settings, members and credentials`: repositório, mapper, `recordBoardActivity`, rotas de configuração, `reload`, membros, credenciais, testes.
5. `feat(api): list board activity`: rota `GET activity`, `firestore.indexes.json`, teste da rota.
6. `feat(app): show card actions on the timeline`: `CardEventItem.tsx`, teste.
7. `feat(app): board activity page`: rota, hook, componentes, nav, `paths.ts`, `queryKeys.ts`, `panelTitles.ts`, testes.
8. `feat(internationalization): copy for card actions and board activity`.
9. `docs(board): activity access, screen and pre-production steps`.
10. `docs(features): board-activity-log`.

Como o app não compila sem as chaves novas (o tipo `BoardsDictionary` vem do dicionário), o `/develop` implementa o i18n junto e o `/review` ordena os commits; os commits 6 a 8 podem precisar sair na ordem 8 → 6 → 7 para cada um compilar sozinho.

### 10.9 Env e configuração

Nenhuma env nova. Nenhum ajuste no kit nem no `.kanban/board.yml` dos repositórios importados. Produção: `firebase deploy --only firestore:indexes` e conferir no console as duas políticas de TTL.

### 10.10 Rollback

Reverter os commits. Os documentos de `boardActivity` e os eventos `action` ficam no banco sem leitor e somem pelo TTL se a política estiver ativa. Um app antigo lendo um evento `action` cai no `asType` padrão (`update`, `card-event.mapper.ts:115-118`) com markdown vazio, sem quebrar a timeline.

## Decisões tomadas sem você

| Decisão | Regra |
|---------|-------|
| Retenção de 180 dias, constante `BOARD_ACTIVITY_RETENTION_DAYS` no contrato | spec |
| Atividade visível para `maintainer` ou acima, pela capacidade `manageMembers` | spec |
| Eventos `action` do card também expiram em 180 dias (`expiresAt` só nesses eventos); comentários e eventos de agente seguem sem prazo | spec ("os registros têm prazo de expiração"; a `flow-metrics` conta essas ações no mesmo prazo) |
| Evento de card num tipo novo `action` com o campo `action`, posição do card depois da ação em `stageKey`/`lane`, sem payload extra | least_impact |
| Mudanças do board numa coleção nova `boardActivity`, não em `cardEvent` | repo_pattern (uma coleção por recurso; consulta por board com índice próprio, como `notification`) |
| Paginação com o `paginate` existente e índice `boardId + createdAt desc`; sem evoluir o `BaseRepository` | repo_pattern |
| Gravação do registro depois da ação, que nunca derruba a resposta (`try/catch` + `logEvent`) | repo_pattern (`emitNotificationQuietly`) |
| Evento de card gravado em transação que atualiza o `updatedAt` do card e a revisão do board | repo_pattern (`appendAgentEvent`) |
| Rotas incluídas além da lista da spec: `POST members` (convite) e o `approve` da rota `runs`, porque são "membros" e "aprovar" no texto da spec | spec |
| Rotas deixadas de fora: ciclos, descobertas, reordenar, sincronizar, criar rascunho e ações de PR (estas já registram autor) | least_impact |
| Descartar spec grava o evento no card **e** uma linha `spec_discard` na Atividade, porque o card descartado sai do board (`discardDraft` grava `deletedAt`, `card.repository.ts:525`) e a timeline dele não abre mais | least_impact (produto: o board pode revisar) |
| Credencial registra só a chave da etapa; nada de URL, token ou últimos caracteres | spec |
| PATCH de configuração sem mudança efetiva não gera linha | least_impact |
| Aba Atividade oculta para quem não pode ver, por `links.activity` opcional; a API continua recusando | spec + regra de ouro 4 |
| Lista da Atividade em `<ol>` no estilo da timeline com "Carregar mais", não `Table` | repo_pattern (`NotificationsList`) |
| Nenhum código de erro novo | repo_pattern |
| Nenhum teste com emulador | repo_pattern (consulta igual à de notificações; índice ausente tratado e testado na rota) |

## Perguntas em aberto

Nenhuma. As duas perguntas da spec (retenção e quem vê) foram decididas pela recomendação dela. A linha de descarte na Atividade é a única escolha visível que a spec não cobre; está registrada acima como decisão para revisar.

## Referências não lidas

Nenhuma. A spec não aponta Figma nem wiki; a Atividade não tem tela no canvas do Claude Design.
