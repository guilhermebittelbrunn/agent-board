# Plano: tarefa bloqueada é liberada e pode começar sozinha quando a dependência é entregue

Spec de origem: [`specs/features/unblock-on-delivery.md`](../../../../specs/features/unblock-on-delivery.md).
Branch: `feat/unblock-on-delivery`. Plano feito em modo board, dentro de um ciclo, sem perguntas: as decisões estão na
seção 11, com a regra usada.

Nos caminhos abaixo, `API` é `apps/api/(shared)` e `BOARDS` é
`apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards`.

## 1. Contexto

**Resumo.** O merge da PR de um card na base faz o board reler o backlog, regravar os bloqueios, avisar quais tarefas
ficaram livres e disparar a primeira etapa das que alguém marcou com "Começar quando liberar".

**Problema.** `dependency_pending` só é recalculado na rota do botão Sincronizar
(`apps/api/app/(routes)/boards/[id]/cards/sync/route.ts:16`). O fechamento da PR move só o próprio card
(`settlePullRequest`, `API/lib/orchestrator/orchestrator.ts:515`). A tarefa seguinte espera um Sincronizar e um arraste.

**Objetivos (corte de MVP da spec, sem alteração):**

1. O merge na base relê o backlog e regrava os bloqueios com a regra do Sincronizar.
2. Cada tarefa que ficou sem bloqueio gera um aviso com link para o card.
3. Card bloqueado só por dependência oferece "Começar quando liberar", mostra quem marcou e pode ser desfeito.
4. Liberado, o card marcado entra na primeira etapa com a credencial de quem marcou e respeita fila, limite da coluna e
   pausa do board.
5. Dependência entregue com a spec ainda `proposed`: o card sai do bloqueio, espera a aprovação, e o disparo vem depois
   do "Aprovar".
6. Disparo recusado: o card fica em Tarefas e o aviso diz o motivo.
7. A linha do tempo registra que o card começou por causa da entrega.
8. A liberação roda uma vez por entrega, mesmo com webhook repetido.
9. Marcar e desmarcar exigem a permissão de disparo, conferida na API.

**Fora do escopo** (da spec): PRs empilhadas; ligar a opção no board inteiro; editar `depends_on` pelo board; cards de
um ciclo em andamento.

**Apps impactados:** `packages/kanban-contract`, `packages/sdk`, `apps/api`, `apps/app`,
`packages/internationalization` e docs (`docs/board/ARCHITECTURE.md`, `CONTRACT.md`, `ACCESS.md`, `docs/SETUP.md`). O
runner não muda: `apps/runner/src` não lê o tipo do disparo.

**Papel no board.** Marcar e desmarcar: `operator` ou acima (`canTriggerStages`,
`packages/kanban-contract/src/roles.ts:47`). Ver quem marcou: qualquer membro.

**Dependências externas:** GitHub App (já usado). Nenhuma variável de ambiente, índice ou regra nova.

### 1.1 Correções à spec

| Afirmação da spec | O que o código mostra |
|---|---|
| "Sem o evento `Pull request` assinado, o merge feito no GitHub só chega ao board quando alguém atualiza a PR" | Não precisa de clique. `reconcilePullRequests` roda no `tickSafely` a cada leitura do board, no máximo uma vez por minuto e até 5 cards por vez (`API/lib/orchestrator/tick-safely.ts:62`, `docs/board/ARCHITECTURE.md:80-84`). Sem o evento, o merge chega quando alguém abre o board. Com ninguém olhando, não chega. |
| `recordPullRequestClosed` "já ignora a entrega repetida do GitHub na linha do tempo" | Certo, mas só para a linha do tempo e o aviso, via `wasOpen` (`API/lib/pull-request/pull-request-closure.ts:29-45`). O `settlePullRequest` roda sempre. Prender a liberação no `wasOpen` perderia a entrega se o processo morresse no meio: na reentrega, `wasOpen` já é `false`. |
| `orchestrator.ts:546` move o próprio card | A função é `settlePullRequest`, que começa na linha 515; o `move` está em 547. Sem efeito no plano. |
| Lista de `contends_on` | Faltam arquivos que este plano toca e outra tarefa em paralelo pode tocar: `card.repository.ts`, `tick-safely.ts`, `cycle-schedule.ts`, `CardDetailClient.tsx`. |

## 2. Dados (Firestore)

Sem coleção nova, consulta nova ou índice. `firestore.rules` nega todo acesso de cliente e não muda.

### 2.1 Campo no `card`

| Campo | Tipo | Default | Outros nomes avaliados |
|---|---|---|---|
| `startOnRelease` | `{ userId, login, githubId, at } \| null` | ausente lê como `null` | `autoStart` (parece configuração do board), `startWhenReady` (confunde com o campo `ready`) |

`githubId` é o que permite reconferir o papel sem sessão, como o dono da agenda de ciclos faz
(`API/lib/orchestrator/cycle-schedule.ts:87-91`). Ele não sai no DTO.

**Ciclo de vida da marca:**

| Momento | Efeito |
|---|---|
| Alguém com papel de disparo marca | grava quem e quando. Já marcada: mantém a primeira marca |
| Alguém com papel de disparo desfaz | `null` |
| Sync ou merge regrava bloqueios | preservada. `applySync` escreve só os campos do patch (`API/repositories/card.repository.ts:393`) |
| Aparece outro bloqueio | preservada, continua visível e pode ser desfeita |
| Qualquer disparo do card (automático, arraste ou ciclo) | consumida no patch de `planTrigger`, na mesma transação que cria a execução |
| Disparo automático recusado em definitivo | limpa depois do aviso |
| Card movido, descartado, reaberto, entregue pelo sync ou virou órfão | `null` |

### 2.2 Campo no `board`

`releaseQueue`: `{ slugs: string[], attempts: number, leaseUntil: Date | null, nextAttemptAt: Date | null }`, ausente
quando não há o que liberar. É interno: fica fora do `BoardDTO`, como `runningCycleId` e `activeRunCount`, e é exposto só
em `BoardSyncState` (`API/mappers/board.mapper.ts:63`), que o guard já lê sem custo adicional.

### 2.3 Documentos existentes

Sem backfill. Campo ausente lê como `null` nos dois casos. Rollback: reverter o código deixa os campos órfãos, sem
efeito.

## 3. Regras

### 3.1 O que conta como entregue

A regra é a do Sincronizar: a dependência está entregue quando o arquivo que o índice da base aponta tem
`status == backlog.doneStatus` (`packages/kanban-contract/src/backlogApproval.ts:59`). O merge sozinho não basta.

Neste repositório o `/test` com sucesso arquiva a spec na branch do card, então o próprio merge leva `done` para a base.
Num repositório que só arquiva depois, o merge não libera nada e a liberação vem num sync posterior. Esse limite entra
em `docs/board/IMPORT.md`, ao lado de `backlog.doneStatus` (linha 39).

Não contam como entrega: PR mergeada numa base diferente de `config.baseBranch` e PR de registro de descarte
(`card.discard !== null`).

### 3.2 Onde pendurar, idempotência e recuperação

Todo caminho que marca uma PR como mergeada escreve por `cardRepository.updatePullRequest`
(`card.repository.ts:358`): webhook (`pull-request-webhook.ts:344`), leitura do GitHub e PR adotada
(`pull-request-sync.ts:159`, `235`, `247`) e botão de merge (`pull-request-actions.ts:134`).

1. **Barreira.** Dentro da transação de `updatePullRequest`, quando o estado passa de diferente de `merged` para
   `merged`, o slug entra em `board.releaseQueue.slugs` (`arrayUnion`), pelo `extra` de `bumpBoardInTransaction`. O
   segundo webhook encontra a PR já `merged` e não enfileira. Enfileirar também zera `attempts` e `nextAttemptAt`: um
   merge novo não herda as tentativas gastas nem a espera de um merge anterior.
2. **Execução.** `recordPullRequestClosed`, com `merged: true`, agenda `processReleaseQueue(board.id)` depois da
   resposta. A leitura de até 200 arquivos (`BACKLOG_SYNC_MAX_FILES`) não cabe com folga nos 10 s que o GitHub espera
   por um webhook.
3. **Trava.** O processador pega um lease de 2 min em transação. Quem chega com o lease ocupado sai, e o slug dele fica
   na fila para o dono do lease. O claim também respeita `nextAttemptAt`, para um webhook repetido não gastar tentativa,
   e apaga a fila que já chegou ao teto de tentativas. Sem isso, um erro que se repete antes do fim do processamento
   seria retomado a cada 2 min, sem parar.
4. **Recuperação.** Se o processo morre, `tickSafely` vê a fila em `BoardSyncState` na próxima leitura do board e
   processa. Não há varredura agendada nova: os crons são diários, e o `tickSafely` é o que já faz o papel de agendador.
5. **Retentativa.** Falha transitória do GitHub, ou dependente ainda bloqueado pelo slug mergeado (leitura do GitHub
   atrasada ou spec não arquivada), espera `retryBackoffMs(attempt)`: 30 s, 2 min, 5 min
   (`packages/kanban-contract/src/run.ts:155`). São 4 tentativas no total; depois a fila é limpa com `logEvent`.
   Recusa permanente (`BOARD_BACKLOG_SOURCE_MANUAL`, `BOARD_BACKLOG_INDEX_NOT_FOUND`, App não configurado) encerra na
   primeira.

### 3.3 Ler o backlog só quando preciso

Depois de pegar o lease, o processador lista os cards do board e só chama o GitHub se algum card em Tarefas, não órfão,
tiver em `spec.dependsOn` um slug entregue. Sem dependente: uma transação, uma listagem, nenhuma chamada ao GitHub.

### 3.4 Quem começa

Um card está pronto para o disparo automático quando: `startOnRelease !== null`, faixa `tasks`, `ready`, não órfão, sem
execução ativa, sem `cycleId` e fora dos itens de um ciclo ativo. O item pendente de um ciclo tem `card.cycleId` nulo,
por isso a checagem usa `cycleRepository.listByBoard` com `isCycleActive`, como `cycle-schedule.ts:163-167`.

A regra olha o **estado** do card, não o evento. Merge, Sincronizar, Aprovar e recuperação chamam a mesma função, e uma
marca não fica presa num card já livre: qualquer desses caminhos a encontra. Isso responde ao risco do "Sincronizar
antes do merge" da spec: o Sincronizar libera, avisa e dispara; quando o merge chega, não há dependente bloqueado nem
marca, e nada se repete.

Ordem de disparo: a de Tarefas (`sortCards`).

### 3.5 O disparo

Para cada card pronto:

1. **Papel (regra 13).** Reconfere o papel efetivo de quem marcou: membro ativo por `githubId`,
   `getCollaboratorRole` no GitHub, `recordCheck`, `canTriggerStages(effectiveRoleOf(...))`. É o miolo de `checkOwner`
   (`cycle-schedule.ts:87-129`), extraído para um helper que os dois usam.
2. **Executor.** `chooseExecutorFor(mark.userId, now, etapa, escopo)`, igual à rota de disparo
   (`.../cards/[slug]/runs/route.ts:42-57`).
3. **Transação.** `triggerStage({ by: { userId, login }, trigger: "dependency", stageKey: config.stages[0].key })`. O
   `planTrigger` relê o card e recusa se ele saiu de Tarefas, se a marca sumiu ou se ela é de outra pessoa.

Fila, limite da coluna e pausa ficam com o `pumpBoard` (`orchestrator.ts:740`). Com o board pausado ou a coluna cheia, o
card entra na primeira etapa como `queued` e espera, igual a um arraste.

| Resultado | O que acontece |
|---|---|
| Começou | nota na linha do tempo; aviso "liberada e já começou" quando a liberação foi agora |
| Papel perdido ou sem executor | card fica em Tarefas; aviso com o motivo; nota na linha do tempo; marca limpa |
| Outra recusa (`CARD_BRANCH_INVALID`, `CARD_STAGE_NOT_FOUND`) | igual, com texto genérico |
| GitHub fora do ar na checagem do papel | marca mantida, nova tentativa pela fila. Na quarta falha, tratado como recusa |
| Corrida (outra pessoa arrastou, marca desfeita, execução ativa) | ignorado, sem aviso |

### 3.6 Spec ainda `proposed`

Com o bloqueio regravado para vazio, `isCardReady` continua `false` porque a spec não está aprovada
(`packages/kanban-contract/src/boardLanes.ts:56`). O card vai para o grupo "Aguardando aprovação"
(`BOARDS/(components)/notReadyGroups.ts:45`), e o "Aprovar", desabilitado enquanto havia bloqueio, fica disponível.

`approveBacklogSpec` (`card.repository.ts:712`) grava `ready: true` e a aprovação na mesma transação. Se o card estiver
marcado, essa transação também põe o slug dele em `releaseQueue`, e a rota chama o processador antes de responder. Não
há janela em que a marca se perde: morrendo o processo, o `tickSafely` retoma. O slug aprovado não tem PR mergeada, então
não provoca leitura do backlog.

A aprovação exige `prioritize`, o disparo usa a credencial de quem marcou. As duas capacidades pedem `operator` hoje
(`roles.ts:47` e `57`).

### 3.7 Avisos e linha do tempo

**Um tipo novo:** `card_released`. A spec fala em "tipo novo de aviso", no singular, e a recusa é um desfecho da mesma
liberação. O campo `outcome` escolhe o texto:

| `outcome` | Quando |
|---|---|
| `ready` | livre, sem marca (ou marca aguardando nova tentativa) |
| `approval` | livre, espera a aprovação; com `ownerLogin` preenchido o texto diz que começa ao aprovar |
| `started` | livre e já na primeira etapa |
| `role_lost` · `no_executor` · `refused` | livre, mas não começou |

- **Destinatários:** os membros do board que aceitam o tipo, como `pr_merged`. Vale também para a recusa: o card ficou
  livre e qualquer pessoa do time pode arrastá-lo.
- **Preferência:** ligada por padrão. O aviso é o objetivo da spec; `pr_merged` nasce desligado porque é informativo.
- **Web push:** não entra em `PUSH_NOTIFICATION_TYPES` (`packages/sdk/src/types/notification/push.ts:4`), reservado ao
  que espera uma ação da pessoa.
- **Aviso por card**, com `dedupeKey` `<cardId>_<sha do índice>` na liberação e `<cardId>_<at da marca>` na recusa que
  vem depois da aprovação. O id do documento já inclui tipo e pessoa (`API/lib/notifications.ts:20`).
- **Também no Sincronizar manual.** Se só o merge avisasse, um Sincronizar feito antes do webhook engoliria o aviso.
- **Card de ciclo ativo** não gera aviso nem disparo.

Linha do tempo, por `appendBoardUpdate` (autor "agent-board", `API/lib/pull-request/pull-request-events.ts`), com os
textos em `API/lib/orchestrator/release-events.ts`, no padrão de `pullRequestEventText`:

- começou: ``Começou sozinho: a dependência `a` foi entregue. @octo tinha marcado "Começar quando liberar".`` (com mais
  de uma: ``as dependências `a`, `b` foram entregues``);
- não começou: `Foi liberada, mas não começou: @octo não tem mais permissão para disparar etapas neste board.` ou
  `... : nenhum executor de @octo está disponível para a etapa Análise.`

Marcar e desfazer não geram evento: a tela mostra quem marcou e a nota do início cita a pessoa.

## 4. Contrato, consumidores e API

### 4.1 Consumidores de enumerados

**`RunTrigger` ganha `"dependency"`** (`packages/kanban-contract/src/run.ts:43`):

| Consumidor | Ação |
|---|---|
| `cardEvent.ts:41` `cardActionFromTrigger` | nada: `default: null`, "started by the board" |
| `flowMetrics.ts:73`, `stageEstimate.ts:23`, `executorChoice.ts:33` | nada: não repete etapa, é execução de etapa e não herda executor |
| `API/mappers/run.mapper.ts:277` | nada: valida por `RUN_TRIGGERS`. Uma API antiga leria como `drag` |
| `API/lib/orchestrator/decide.ts:297` `isPersonMove` | nada: não é gesto de pessoa. `planTrigger` ganha a recusa da seção 10.3 |
| `agent-card-view.ts:127` | nada: não continua execução anterior |
| Testes que iteram `RUN_TRIGGERS` (`runModel.test.ts:39`, `executorChoice.test.ts:147`) | rodar; ajustar se listarem exceções |
| `docs/board/ARCHITECTURE.md:133` | acrescentar à lista |

**`NotificationType` ganha `"card_released"`** (`packages/sdk/src/types/notification/notification.ts:3`):

| Consumidor | Ação |
|---|---|
| `NotificationParamsByType`, `DEFAULT_NOTIFICATION_PREFERENCES` | entrada nova (o tipo obriga) |
| `API/validation/account.schema.ts:12` | nada: deriva de `NOTIFICATION_TYPES` |
| `apps/app/shared/lib/notifications.ts:26` `LEVELS`, `:86` `ORIGINS` | `info` e `task` (o tipo obriga) |
| `apps/app/shared/lib/notifications.ts:165` `describeNotification` | escolher o corpo por `outcome` |
| `account/(components)/AccountNotificationsForm.tsx:28` `TYPE_ORDER` | acrescentar depois de `pr_conflict`. **É um array: o TypeScript não acusa a falta** |
| i18n `shared/notifications.ts` e `pages/common/account.ts` | textos |
| `apps/app/__tests__/notificationCopy.test.ts` | casos novos |

`CARD_ACTIONS` e `CARD_BLOCKER_REASONS` não mudam.

### 4.2 Rota nova

`POST /boards/:id/cards/:slug/start-on-release`, guard `requireBoardApi("trigger")`, corpo `{ "enabled": boolean }`,
resposta `200 { data: CardDTO }`. Mesmo formato de `infra-pending`, que recebe `{ done }`.

| `error.code` | Status | Quando | Novo |
|---|---|---|---|
| `VALIDATION_FAILED` | 400 | corpo inválido | não |
| `BOARD_ROLE_INSUFFICIENT` | 403 | abaixo de `operator` | não |
| `CARD_NOT_FOUND` | 404 | slug inexistente ou de outro board | não |
| `CARD_START_ON_RELEASE_UNAVAILABLE` | 409 | marcar um card que não está bloqueado só por dependência | **sim** |

Copy do código novo em `apiErrors`: "Só dá para marcar uma tarefa bloqueada apenas por dependência. Atualize a página e
confira o card."

Idempotência: marcar um card já marcado devolve o card com a primeira marca. Desfazer sem marca devolve o card. Desfazer
vale em qualquer estado do card.

### 4.3 Rotas que mudam

- `POST .../cards/sync`: o miolo vira `syncBacklog`; depois chama `releaseCards`. Falha da liberação não derruba o sync.
  Se algum card começou, a resposta relê a lista.
- `POST .../spec/approve`: com marca, processa a fila e responde com o card relido.

## 5. Front

Nenhuma rota, página ou `queryKey` nova. Sem formulário. Direção visual travada em
[`design-overhaul`](../../design-overhaul/spec.md): tokens e componentes que já existem, sem motion novo.

**Componente `BOARDS/(components)/StartOnReleaseControl.tsx`**, usado nos dois lugares:

- `Tela · linha de "Não prontas" (quadro e lista) · estados: sem marca, marcada, salvando, só leitura`. Entra em
  `NotReadyRow` (`NotReadyCards.tsx:46`), antes do "Aprovar". Reusa `Button` e o texto auxiliar da própria linha.
- `Tela · Detalhes do card (página e painel) · estados: os mesmos`. Entra em `CardDetails`
  (`CardDetailClient.tsx:212`), logo abaixo da lista `dl`, junto do `BacklogApproveButton`.

| Situação | Com permissão de disparo | Sem permissão |
|---|---|---|
| Bloqueado só por dependência, sem marca | botão `outline` "Começar quando liberar" | nada |
| Marcado, ainda bloqueado | texto "Começa quando liberar · @login" e botão `ghost` "Desfazer" | só o texto |
| Liberado, espera aprovação, marcado | texto "Começa ao ser aprovada · @login" e "Desfazer" | só o texto |
| Outro bloqueio (status, frontmatter), marcado | texto e "Desfazer" | só o texto |
| Outro bloqueio, órfão, entregue ou fora de Tarefas, sem marca | nada | nada |
| Salvando | botão com `loading` | - |

Regras de implementação:

- Um único elemento `Button` troca rótulo e variante. Dois botões condicionais perderiam o foco do teclado no clique.
- `aria-label` com o título do card, porque a lista repete o botão.
- A marca de outra pessoa mostra o login dela. Qualquer `operator` pode desfazer.
- O botão marca com a credencial de quem clica. O texto de apoio no detalhe diz isso: "Usa a sua credencial."
- `canStart` e `onToggleStart` passam por `NotReadyActions` (`BoardClient.tsx:180`), que já chega a `BoardColumns` e
  `BoardListView`.

**Hook:** `startOnReleaseMutation` em `BOARDS/(hooks)/useBoardCardCrud.tsx`, com `storeCard` no `onSuccess` e
`showError` no `onError`, sem otimismo nem toast.

**Aprovação:** `useSpecDraftCrud.tsx:64` diz sempre "Tarefa aprovada. O card está em Tarefas.". Com `approved.lane ===
"stage"` o texto passa a ser "Tarefa aprovada. O card já começou.".

**Sinal ao vivo:** nenhum trabalho. As escritas no card movem a revisão do board, e a lista recebe os alterados.

## 6. Autorização e segurança

- Marcar é autorizar o uso da própria assinatura. Por isso a marca guarda a pessoa da sessão, nunca um id vindo do
  corpo.
- O papel é reconferido no GitHub na hora do disparo. Quem saiu do board ou perdeu `write` não paga execução.
- `githubId` e `releaseQueue` ficam na API. O DTO leva `userId`, `login` e `at`.
- `spec.dependsOn` é texto livre do frontmatter (`packages/kanban-contract/src/specFrontmatter.ts:179`). A nota da linha
  do tempo só cita dependências de um card já liberado, e um card só é liberado quando cada uma delas é o `id` de uma
  spec aceita pelo sync. Não use `dependsOn` na nota de um card que ainda tem bloqueio.
- Nenhum texto da spec entra no disparo: `triggerStage` recebe só etapa, pessoa e gatilho (regra 16).
- Quem mergeia não dispara nada em nome próprio: a decisão de gasto é de quem marcou.

## 7. Testes

Tudo em Vitest, sem emulador, salvo o último item.

| Arquivo | Nível | O que prova |
|---|---|---|
| `packages/kanban-contract/__tests__/startOnRelease.test.ts` | função pura | quem pode marcar (cada blocker, faixa, órfão), quem está pronto para começar, quais cards foram liberados entre duas listas |
| `apps/api/__tests__/cardMapper.test.ts` | mapper | campo ausente lê `null`; `githubId` não sai no DTO |
| `apps/api/__tests__/boardMapper.test.ts` | mapper | `releaseQueue` ausente, válida e malformada |
| `apps/api/__tests__/orchestratorDecide.test.ts` | função pura | `planTrigger` com `dependency`: recusa sem marca, com marca de outra pessoa e fora de Tarefas; qualquer disparo zera a marca |
| `apps/api/__tests__/releaseCards.test.ts` (novo) | unit com repositórios mockados | cada desfecho da tabela 3.5; ordem; card de ciclo ativo pulado; textos e `dedupeKey` |
| `apps/api/__tests__/releaseQueue.test.ts` (novo) | unit com mocks | sem dependente não chama o GitHub; base diferente e descarte ignorados; retentativa, desistência e recusa permanente; lease ocupado; erro repetido para no teto |
| `apps/api/__tests__/startOnReleaseRoute.test.ts` (novo) | rota com guard mockado | 200 marcar e desfazer, idempotência, 400, 404, 409 |
| `apps/api/__tests__/pullRequestWebhook.test.ts`, `pullRequestSync.test.ts`, `pullRequestActions.test.ts` | rota/unit | merge agenda a fila; fechar sem merge não |
| `apps/api/__tests__/boardCardsRoutes.test.ts` | rota | Sincronizar libera e dispara; falha na liberação não derruba o sync |
| `apps/api/__tests__/backlogApproval.test.ts` ou o teste da rota de aprovação | rota | aprovar card marcado devolve o card já na etapa |
| `apps/api/__tests__/tickSafely.test.ts` | unit | fila vencida processa; fila ausente não custa leitura |
| `apps/api/__tests__/cycleScheduleRun.test.ts` | unit | continua verde depois da extração do helper de papel, sem editar as asserções |
| `apps/api/__tests__/githubFakeClient.test.ts` | unit | merge no cliente falso entrega a spec do slug |
| `apps/app/__tests__/notReadyCards.test.tsx` e `startOnReleaseControl.test.tsx` (novo) | componente | cada linha da tabela da seção 5; foco preservado ao marcar |
| `apps/app/__tests__/notificationCopy.test.ts` | função pura | um caso por `outcome` |
| `apps/api/__tests__/releaseQueue.emulator.test.ts` (novo) | **emulador** | `arrayUnion` com `merge` dentro da transação do card, dois merges da mesma PR gerando um slug, dois `claim` concorrentes com um só vencedor, slug novo zerando tentativas e espera. Com mock, a transação e o merge de mapa aninhado seriam a coisa mockada |

`pullRequestWebhook.test.ts:74` e `pullRequestSync.test.ts:83` mockam o orquestrador sem `triggerStage`. Eles precisam
mockar também `lib/orchestrator/release`, senão o import novo de `pull-request-closure.ts` quebra as duas suítes.

`cardSyncRelocate.emulator.test.ts` e `boardRevisionWrites.test.ts` precisam continuar verdes.

## 8. O que o `/test` vai percorrer

**Preparação.** O GitHub falso não altera arquivos ao mergear (`github-fake-client.ts`, `mergePullRequest`), então hoje
nenhuma dependência chega a `done`. A implementação acrescenta ao cliente falso: mergear `feat/<slug>` faz
`specs/features/<slug>.md` da base responder com `status: done`. O backlog de exemplo ganha `search-history` (`approved`,
`depends_on: [search-cards]`); `cycle-alerts` (`proposed`, depende de `slack-alerts`) já serve ao caso da aprovação.

| Fluxo | Passos | Esperado |
|---|---|---|
| F1. Começa sozinha | marcar `search-history`; levar `search-cards` até a PR com o executor falso; mergear pelo board | `search-history` entra em Análise; nota na linha do tempo; um aviso no sino, com link |
| F2. Sem marca | igual, sem marcar | card sai de "Não prontas"; aviso "liberada"; nenhuma execução |
| F3. Espera aprovação | marcar `cycle-alerts`; aprovar e entregar `slack-alerts`; aprovar `cycle-alerts` | vai para "Aguardando aprovação" com "Começa ao ser aprovada"; ao aprovar, entra em Análise e o toast diz que começou |
| F4. Entrega repetida | depois do F1, `scripts/github-webhook.mjs` com o evento de merge, duas vezes, uma com o mesmo `--delivery` | nenhuma execução, aviso ou nota a mais |
| F5. Merge só pelo webhook | em outro card, evento de merge pelo script, sem o botão | o arquivo continua sem `done`: card segue bloqueado, e a fila some depois das 4 tentativas |
| F6. Pausa e limite | F1 com o board pausado; F1 com a coluna Análise cheia | card entra como na fila e só roda ao retomar ou abrir vaga |
| F7. Papéis | `viewer` e segundo `operator` | `viewer` só lê; o segundo `operator` vê o login do primeiro e consegue desfazer |
| F8. Recusa | rebaixar no emulador o membro que marcou e entregar a dependência | card em Tarefas, aviso com o motivo, marca limpa |
| F9. Sincronizar antes | entregar no cliente falso e clicar em Sincronizar antes de o merge ser processado | uma liberação só |
| F10. Preferência | desligar "Tarefa liberada" na conta e repetir F2 | sem aviso |

Combinações: claro, escuro e 390 px na lista "Não prontas" (quadro e visão Lista) e nos detalhes do card.

**Verificar no `/test`** (a leitura do código não fecha):

- `after()` dentro do webhook e do `GET` de cards roda até o fim no ambiente local. O limite de tempo da função na
  Vercel não foi medido; o lease e o `tickSafely` cobrem o corte.
- Linha de "Não prontas" com texto de bloqueio, selo, "Começar quando liberar" e "Aprovar" juntos em 390 px.
- Recusa por falta de executor: no emulador há executor falso. Se não houver como produzir, fica no unitário.
- Latência do "Aprovar" num card marcado, que agora espera o disparo.

**Só com infra real (🔒):** o evento `Pull request` do GitHub App chegando sozinho em produção.

## 9. Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **Merge recalcula os bloqueios**
  Mergear na base a PR de um card de que outra tarefa depende relê o backlog e regrava os bloqueios com o mesmo resultado
  do Sincronizar. Vale para o merge pelo board, pelo webhook e pela leitura periódica da PR. PR fechada sem merge,
  mergeada em outra base ou de registro de descarte não provoca leitura.

- [ ] **Sem dependente, sem leitura**
  Mergear a PR de um card de que ninguém depende não chama o GitHub para ler o backlog. A fila de liberação do board
  termina vazia.

- [ ] **Aviso de tarefa liberada**
  Cada tarefa que perdeu o último bloqueio gera um aviso por membro com a preferência ligada, com link para o card. Quem
  desligou o tipo não recebe. Uma tarefa que ainda tem outra dependência pendente não gera aviso.

- [ ] **Oferta de "Começar quando liberar"**
  A opção aparece só no card em Tarefas bloqueado apenas por dependência (pendente ou ausente do índice). Não aparece
  com status fora do fluxo, frontmatter inválido, card órfão, rascunho ou card já pronto. Forçar a chamada nesses casos
  devolve 409 `CARD_START_ON_RELEASE_UNAVAILABLE`, com texto traduzido.

- [ ] **Quem marcou e desfazer**
  Depois de marcada, a linha e os detalhes mostram o login de quem marcou para qualquer membro. Outra pessoa com
  permissão de disparo pode desfazer. Marcar de novo um card já marcado mantém a primeira pessoa, e duplo clique não
  gera erro.

- [ ] **Permissão conferida na API**
  `viewer` não vê o botão, e a chamada direta devolve 403 `BOARD_ROLE_INSUFFICIENT`. `operator` do board com `read` no
  GitHub conta como `viewer`. Slug inexistente ou de outro board devolve 404 `CARD_NOT_FOUND`; corpo sem `enabled`
  booleano devolve 400 `VALIDATION_FAILED`.

- [ ] **Card marcado começa sozinho**
  Com B dependente de A e marcada, mergear a PR da A põe a B na primeira etapa sem clique. A execução usa a credencial de
  quem marcou, mesmo que outra pessoa tenha mergeado. A marca some do card.

- [ ] **Fila, limite e pausa**
  Com o board pausado ou a coluna no limite, o card liberado entra na primeira etapa na fila e não roda. Ele roda ao
  retomar o board ou ao abrir vaga, na ordem da fila.

- [ ] **Spec ainda proposta**
  Entregue a dependência, o card `proposed` sai de "Dependências não entregues" e vai para "Aguardando aprovação", com a
  marca visível. Ao aprovar, ele entra na primeira etapa, e o toast diz que começou. Sem a marca, o "Aprovar" se comporta
  como antes.

- [ ] **Disparo recusado**
  Se quem marcou perdeu o papel ou não tem executor, o card fica pronto em Tarefas, o aviso e a linha do tempo dizem o
  motivo e a marca é limpa. Um disparo manual depois funciona. Falha temporária do GitHub não conta como papel perdido:
  a marca fica e o board tenta de novo.

- [ ] **Linha do tempo**
  O card que começou sozinho tem uma nota com as dependências entregues e quem marcou. A nota aparece uma vez.

- [ ] **Uma vez por entrega**
  Repetir o webhook de merge, com o mesmo id ou com outro, não cria execução, aviso nem nota. Dois processos ao mesmo
  tempo geram um disparo só.

- [ ] **Recuperação**
  Se o processo cair depois de registrar o merge e antes de liberar, a próxima leitura do board termina o trabalho.
  Nenhum clique é necessário.

- [ ] **Sincronizar manual antes do merge**
  O Sincronizar que encontra a dependência já entregue libera, avisa e dispara as marcadas. O merge que chega depois não
  repete nada, e nenhuma marca fica num card pronto e parado.

- [ ] **Card de ciclo ativo**
  Um card que é item de um ciclo na fila ou rodando não é disparado nem avisado por esta função. O ciclo segue a ordem
  dele.

- [ ] **Ação manual vence a marca**
  Arrastar o card marcado depois de liberado, descartá-lo ou movê-lo limpa a marca. Ele não começa de novo ao voltar para
  Tarefas.

- [ ] **Comportamento anterior preservado**
  O resumo e a resposta do Sincronizar não mudam. A agenda de ciclos continua desligando e avisando quando o dono perde o
  papel. Cards sem o campo novo carregam normalmente.

- [ ] **Tema, celular e teclado**
  A linha de "Não prontas" e os detalhes funcionam em claro, escuro e 390 px, sem rolagem horizontal. Marcar pelo teclado
  mantém o foco no botão, e o nome acessível traz o título do card.

## 10. Blueprint técnico

### 10.1 `packages/kanban-contract`

`src/run.ts`: `"dependency"` em `RUN_TRIGGERS`.

`src/startOnRelease.ts` (novo, exportado no `index.ts`):

```ts
export const startOnReleaseInputSchema = z.object({ enabled: z.boolean() });
export type StartOnReleaseInput = z.infer<typeof startOnReleaseInputSchema>;

type ReleaseCard = {
    lane: CardLane;
    orphan: boolean;
    ready: boolean;
    activeRunId: string | null;
    cycleId: string | null;
    blockers: readonly CardBlocker[];
};

/** Só dependência segura o card: pelo menos um bloqueio, e todos de dependência. */
export function isHeldByDependencies(
    card: Pick<ReleaseCard, "lane" | "orphan" | "blockers">
): boolean;

export function isStartOnReleaseDue(
    card: ReleaseCard & { startOnRelease?: object | null }
): boolean;

/** Os cards que estavam presos só por dependência em `before` e não têm bloqueio em `after`. */
export function releasedCards<T extends { id: string } & ReleaseCard>(
    before: readonly T[],
    after: readonly T[]
): T[];
```

Comentários e JSDoc do código vão em inglês, como no resto do pacote.

### 10.2 `packages/sdk`

```ts
// types/board/card.ts
export type CardStartOnReleaseDTO = { userId: string; login: string; at: string };
// em CardDTO, opcional como activeRun e coverImage, para não quebrar fixtures
startOnRelease?: CardStartOnReleaseDTO | null;

// actions/boardCard/action.ts
async setStartOnRelease(boardId: string, slug: string, input: StartOnReleaseInput): Promise<CardDTO>
// POST `${cardPath(boardId, slug)}/start-on-release`

// types/notification/notification.ts
card_released: CardParams & {
    outcome: "ready" | "approval" | "started" | "role_lost" | "no_executor" | "refused";
    /** Quem marcou; `null` quando o card não estava marcado. */
    ownerLogin: string | null;
};
// DEFAULT_NOTIFICATION_PREFERENCES.card_released = true
```

### 10.3 `apps/api`

**Persistência**

- `mappers/card.mapper.ts`: `CardRecord.startOnRelease?: { userId; login; githubId; at } | null`, leitura no padrão de
  `toSpecApproval` (`:313`), chave em `PERSISTED_KEYS`; `toCardDTO` (`:810`) devolve sem `githubId`.
- `mappers/board.mapper.ts`: `BoardSyncState.releaseQueue: ReleaseQueue | null`. Lista vazia ou forma inválida lê `null`.
- `repositories/card.repository.ts`:

```ts
// updatePullRequest, dentro da transação
const current = this.toDTO(snapshot.id, data);
const patch = update(current);
...
const delivered =
    current.pullRequest?.state !== "merged" &&
    patch.pullRequest?.state === "merged";
bumpBoardInTransaction(transaction, this.db, boardIdOf(data), {
    now: new Date(),
    ...(delivered ? { extra: releaseQueueEntry(current.slug) } : {}),
});

// releaseQueueEntry, em board-revision.ts
{ releaseQueue: { slugs: FieldValue.arrayUnion(slug), attempts: 0, nextAttemptAt: null } }
```

`approveBacklogSpec`: o mesmo `extra` quando `data.startOnRelease != null`. `move`, `discard`, `reopen`:
`startOnRelease: null`. Novos métodos `setStartOnRelease(id, decide)` (transação, só escreve e move a revisão se mudou) e
`clearStartOnRelease(id, at)` (limpa só se a marca ainda for a de `at`).

- `lib/card-sync.ts`: `startOnRelease: null` no patch de `relocate` (`:550`) e no de `writeOrphans` (`:343`). Nos demais
  patches o campo não aparece.
- `repositories/board.repository.ts`:

```ts
/**
 * Pega o lease e soma uma tentativa. null quando a fila está vazia, outro processo a tem, nextAttemptAt não venceu ou
 * as tentativas acabaram; neste último caso, apaga a fila e registra com logEvent.
 */
claimReleaseQueue(boardId: string, now: Date): Promise<{ board: BoardDTO; slugs: string[]; attempt: number } | null>;
/** Tira os slugs feitos e zera tentativas e lease; sem sobra, apaga o campo. Responde se sobrou algum. */
finishReleaseQueue(boardId: string, slugs: string[]): Promise<boolean>;
/** Solta o lease e marca a próxima tentativa. */
postponeReleaseQueue(boardId: string, nextAttemptAt: Date): Promise<void>;
/** Para o Sincronizar que não conseguiu conferir o papel. */
requestRelease(boardId: string, slug: string): Promise<void>;
```

Nenhuma dessas quatro move a `revision`: a fila não aparece na tela.

**Biblioteca**

- `lib/run-after-response.ts`: o corpo atual de `schedulePush`, que passa a chamá-lo.
- `lib/backlog-sync.ts`: `syncBacklog(client, board, now)`, o miolo de `cards/sync/route.ts:21-57`. Devolve
  `{ ok: false, response } | { ok: true, before, cards, plan, skipped, backlogSync, indexSha }`.
- `lib/orchestrator/absent-trigger.ts`: `checkAbsentTrigger(board, githubId, now)` devolve
  `{ ok: true, login } | { ok: false, reason: "role_lost" } | { ok: false, reason: "unavailable", code }`. `checkOwner` de
  `cycle-schedule.ts` passa a usá-lo; o desligamento da agenda continua lá.
- `lib/orchestrator/decide.ts`, em `planTrigger`, antes de `decideTrigger`:

```ts
if (
    input.trigger === "dependency" &&
    (card.lane !== "tasks" || card.startOnRelease?.userId !== input.by.userId)
) {
    return refuse("CARD_NOT_READY", HTTP_STATUS.CONFLICT);
}
// patch do card
startOnRelease: null,
```

Sem essa recusa, um card já arrastado para a primeira etapa cairia em `sameStage` e rodaria de novo.

- `lib/orchestrator/release.ts` (novo):

```ts
/** Dispara os marcados que estão livres e avisa. Chamado por merge, sync, aprovação e recuperação. */
export async function releaseCards(input: {
    board: Board & Pick<BoardDTO, "name">;
    cards: CardRecord[];
    /** Vazio quando nenhum sync rodou agora (aprovação, nova tentativa). */
    released: CardRecord[];
    indexSha: string | null;
    lastAttempt: boolean;
    now: Date;
}): Promise<{ started: number; postponed: CardRecord[] }>;

export async function processReleaseQueue(boardId: string): Promise<void>;
```

```ts
// processReleaseQueue
const claim = await boardRepository.claimReleaseQueue(boardId, now);
if (claim === null) return;
let cards = await cardRepository.listByBoard(boardId);
const delivered = deliveredSlugs(cards, claim.slugs, claim.board.config.baseBranch);
let released: CardRecord[] = [];
let retry = false;
if (hasDependents(cards, delivered)) {
    const synced = await syncBacklog(client, claim.board, now);
    if (synced.ok) {
        released = releasedCards(synced.before, synced.cards);
        cards = synced.cards;
        retry = hasBlockedBy(cards, delivered);
    } else if (!isPermanent(synced.response.status)) {
        retry = true;
    }
}
const result = await releaseCards({ ... });
retry ||= result.postponed.length > 0;
if (retry && claim.attempt < RELEASE_MAX_ATTEMPTS) {
    await boardRepository.postponeReleaseQueue(boardId, new Date(now.getTime() + retryBackoffMs(claim.attempt)));
    return;
}
if (await boardRepository.finishReleaseQueue(boardId, claim.slugs)) {
    await processReleaseQueue(boardId);
}
```

Dentro de `releaseCards`, por card, na ordem: disparo, nota na linha do tempo, avisos em lote
(`emitBoardNotifications`), e só então `clearStartOnRelease` dos recusados. Aviso antes da limpeza: se o processo cair no
meio, a nova tentativa repete a recusa e o `dedupeKey` segura a duplicata. `cycleRepository.listByBoard` só é lido quando
há card liberado ou pronto.

`processReleaseQueue` captura e registra erros com `logEvent("orchestrator", "release_failed", ...)`; o lease vence e o
`tickSafely` retoma. `isPermanent`: 409 e 422.

**Ligações**

```ts
// pull-request-closure.ts, no fim de recordPullRequestClosed
await settlePullRequest(board, card.id);
if (closure.merged) {
    runAfterResponse(() => processReleaseQueue(board.id));
}

// tick-safely.ts, depois de reconcilePullRequests
if (sync !== null && isReleaseDue(sync.releaseQueue, now)) {
    runAfterResponse(() => processReleaseQueue(board.id));
}

// spec/approve/route.ts, em approveBacklogCard
const marked = approved.card.startOnRelease != null;
await recordCardAction(ctx, approved.card, "approve_spec");
if (marked) await processReleaseQueue(ctx.board.id);
const latest = marked ? await cardRepository.findById(card.id) : null;
return Response.json({ data: await presentCard(latest ?? approved.card) });
```

`release.ts` importa `triggerStage`, e `pull-request-closure.ts` importa `release.ts`. O módulo já convive com ciclos de
import desse tipo entre funções (`closure` importa `orchestrator`); nada pode ser usado no topo do módulo.

**Rota** `app/(routes)/boards/[id]/cards/[slug]/start-on-release/route.ts`:

```ts
export const POST = requireBoardApi<CardRouteParams>("trigger", async (req, ctx) => {
    // parseRequestJson -> parseStartOnRelease -> findBySlug (404)
    const result = await cardRepository.setStartOnRelease(card.id, (current) =>
        planStartOnRelease(current, parsed.value.enabled, {
            userId: ctx.profile.id,
            login: ctx.member.login,
            githubId: ctx.member.githubId ?? ctx.profile.github?.id ?? "",
            at: new Date(),
        })
    );
    // 409 CARD_START_ON_RELEASE_UNAVAILABLE | 200 { data: await presentCard(result.card) }
});
```

Exemplo de resposta (trecho):

```json
{ "data": { "slug": "search-history", "lane": "tasks", "ready": false,
  "startOnRelease": { "userId": "u1", "login": "octo", "at": "2026-12-24T13:00:00.000Z" } } }
```

**Ambiente local:** `github-fake-client.ts` guarda os slugs mergeados por repositório e responde a spec deles com
`status: done`; `github-sample-repositories.ts` ganha `search-history`. Isso muda as listas esperadas em
`boardCardsRoutes.test.ts:304` e na descrição de `docs/SETUP.md:510`. A suíte Playwright não mergeia PR e usa
`search-cards` e `keyboard-shortcuts` pelo título, então não deve mudar; confirmar no CI.

### 10.4 `apps/app`

```
BOARDS/(components)/StartOnReleaseControl.tsx        novo
BOARDS/(components)/NotReadyCards.tsx                props canStart, startingSlug, onToggleStart
BOARDS/(hooks)/useBoardCardCrud.tsx                  startOnReleaseMutation
BOARDS/(hooks)/useSpecDraftCrud.tsx                  toast por faixa
BOARDS/(pages)/[id]/BoardClient.tsx                  liga as props em notReady
BOARDS/(pages)/[id]/cards/[slug]/CardDetailClient.tsx  controle em CardDetails
shared/lib/notifications.ts                          LEVELS, ORIGINS, corpo por outcome
account/(components)/AccountNotificationsForm.tsx    TYPE_ORDER
```

`describeNotification`: `typeCopy.outcomes?.[params.outcome] ?? typeCopy.body`; com `outcome: "approval"` e `ownerLogin`
preenchido, usa a variante `approvalMarked`.

### 10.5 `packages/internationalization`

```
apps/app/pages/common/boards.ts
  board.startOnRelease.mark          "Começar quando liberar"
  board.startOnRelease.markAria      "Começar {title} quando liberar"
  board.startOnRelease.undo          "Desfazer"
  board.startOnRelease.undoAria      "Não começar {title} sozinha"
  board.startOnRelease.waiting       "Começa quando liberar · @{login}"
  board.startOnRelease.waitingApproval "Começa ao ser aprovada · @{login}"
  board.startOnRelease.hint          "Usa a sua credencial."
  drafts.detail.approvedStarted      "Tarefa aprovada. O card já começou."
apps/app/shared/notifications.ts  types.card_released
  title                              "Tarefa liberada"
  body                               "{cardTitle} não depende de mais nada, no board {boardName}."
  outcomes.approval                  "{cardTitle} não depende de mais nada e espera a aprovação, no board {boardName}."
  outcomes.approvalMarked            "{cardTitle} não depende de mais nada e começa quando for aprovada, no board {boardName}."
  outcomes.started                   "{cardTitle} foi liberada e já começou, no board {boardName}."
  outcomes.role_lost                 "{cardTitle} foi liberada, mas não começou: @{ownerLogin} não pode mais disparar etapas no board {boardName}."
  outcomes.no_executor               "{cardTitle} foi liberada, mas não começou: @{ownerLogin} não tem executor disponível, no board {boardName}."
  outcomes.refused                   "{cardTitle} foi liberada, mas o board não conseguiu começar a primeira etapa, no board {boardName}."
apps/app/pages/common/account.ts  types.card_released
  label                              "Tarefa liberada"
  description                        "Uma tarefa que esperava dependência ficou livre, com ou sem início automático."
packages/shared/utils.ts  apiErrors.CARD_START_ON_RELEASE_UNAVAILABLE
```

### 10.6 Ordem de implementação e commits

1. `feat(kanban-contract)`: `startOnRelease.ts`, gatilho `dependency` e testes.
2. `feat(sdk)`: DTO, action e tipo de aviso.
3. `refactor(api)`: `syncBacklog`, `checkAbsentTrigger` e `runAfterResponse` extraídos, sem mudança de comportamento.
4. `feat(api)`: marca no card (mapper, repositório, rota, `planTrigger`).
5. `feat(api)`: `releaseQueue`, `release.ts` e ligações em merge, sync, aprovação e `tickSafely`.
6. `test(api)`: merge no cliente falso e spec de exemplo.
7. `feat(internationalization)`: textos e `apiErrors`.
8. `feat(app)`: controle, hook, avisos e preferência.
9. `docs`: `ARCHITECTURE.md` (campos `startOnRelease` e `releaseQueue`, gatilho, fluxo do merge), `CONTRACT.md` (rota),
   `ACCESS.md` (papel `operator`), `IMPORT.md` (quando a entrega libera), `SETUP.md`.

A i18n vem antes do app porque o app não compila sem as chaves. `docs/board/ACCESS.md`, `CONTRACT.md` e `IMPORT.md` são
documentação do board, fora de `docs/features/`.

**Env e config:** nenhuma.

## 11. Decisões tomadas sem você

| # | Decisão | Regra | Produto |
|---|---|---|---|
| 1 | Entregue é a regra do Sincronizar: spec com `doneStatus` na base. O merge sem spec arquivada não libera | `spec` | não |
| 2 | Só conta merge em `config.baseBranch`; PR de registro de descarte não conta | `spec` | não |
| 3 | A barreira é uma fila no documento do board, escrita na transação que marca a PR como mergeada. `wasOpen` sozinho perderia a entrega se o processo caísse | `repo_pattern` | não |
| 4 | O recálculo roda depois da resposta do webhook, e o `tickSafely` recupera o que ficou para trás. Sem cron novo | `repo_pattern` | não |
| 5 | 4 tentativas (na hora, 30 s, 2 min, 5 min) e desistência com log. O próximo merge ou Sincronizar retoma | `repo_pattern` | não |
| 6 | O Sincronizar manual que libera um card marcado também avisa e dispara | `spec` | sim |
| 7 | Um tipo de aviso (`card_released`) com desfechos, em vez de um para liberada e outro para recusada | `spec` | sim |
| 8 | Aviso ligado por padrão, para todos os membros, inclusive na recusa; fora do web push | `least_impact` | sim |
| 9 | Marcar um card já marcado mantém a primeira pessoa; qualquer `operator` pode desfazer | `least_impact` | sim |
| 10 | Recusa definitiva limpa a marca, para o board não tentar de novo a cada sync. Falha temporária do GitHub mantém | `least_impact` | sim |
| 11 | Dependência ausente do índice também permite marcar; ela é um bloqueio de dependência | `spec` | sim |
| 12 | Qualquer início do card, inclusive arraste, consome a marca; mover e descartar também limpam | `least_impact` | não |
| 13 | Card de ciclo ativo não é disparado nem avisado, e a marca fica | `spec` | não |
| 14 | Marcar e desfazer não entram na linha do tempo; a nota do início cita quem marcou | `least_impact` | sim |
| 15 | Com a primeira etapa cheia ou o board pausado, o card entra na coluna e espera na fila, como no arraste | `repo_pattern` | não |
| 16 | Nomes visíveis: "Começar quando liberar" (da spec), "Desfazer", "Tarefa liberada" | `spec` | sim |
| 17 | O GitHub falso passa a entregar a spec no merge, com uma spec de exemplo nova, para o `/test` percorrer o fluxo | `least_impact` | não |

A `cycle-policy.md` não cobre nenhuma dessas; ela só reforça mudança mínima e nenhuma dependência nova.

## 12. Riscos e pendências

- **Leitura repetida em repositório que não arquiva a spec na branch.** Cada merge com dependente custa até 4 leituras do
  backlog. Sem dependente, zero.
- **Aviso perdido.** Se o processo cair depois de regravar os bloqueios e antes de emitir, a nova tentativa não sabe mais
  quem foi liberado agora. O disparo acontece, o aviso não. Avisos já são melhor esforço no repositório.
- **Retomada depende de alguém ler o board**, como toda a manutenção do `tickSafely`.
- **Sincronizar e merge ao mesmo tempo** podem gravar leituras de momentos diferentes. A corrida já existe entre dois
  Sincronizar, e o próximo sync corrige. O disparo não duplica, porque passa pela transação do card.
- **Ordem do deploy:** contrato, API e depois app. Um app antigo mostra `card_released` com o texto genérico de aviso.
- **Infra pendente:** assinar o evento `Pull request` no GitHub App de produção. Já está em `docs/PRE-PRODUCTION.md:120` e
  em `T4` do `specs/BACKLOG.md`; não precisa de item novo.

**Fora do escopo, vale outra tarefa:** `planSpecApproval` (`apps/api/(shared)/lib/spec-draft.ts`) aprova rascunho nascido
no board com `ready: true` e `blockers: []`, sem olhar o `depends_on` da spec. Esse card nunca aparece como bloqueado
enquanto o slug não entra no índice da base, então também não oferece "Começar quando liberar".

## 13. Referências não lidas

Nenhuma. O README do Cline Kanban, citado na spec, é referência de mercado de uma decisão já tomada e não foi reaberto.
