# Plano: tirar e reordenar tarefas de um ciclo em andamento

Spec: [`cycle-queue-edit`](../../../../specs/features/cycle-queue-edit.md) · branch `feat/cycle-queue-edit` · fase 3 ·
esforço M

Caminhos abreviados neste plano:

- `C/` = `packages/kanban-contract/src/`
- `API/` = `apps/api/(shared)/`
- `B/` = `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/`

## 1. Contexto

### 1.1 Problema e valor

A fila de um ciclo é decidida na criação. Quem muda de ideia na terceira de oito tarefas só pode parar o ciclo e montar
outro. A entrega deixa a pessoa reordenar as pendentes e tirar as que não quer mais, com o ciclo rodando ou pausado.

### 1.2 Corte de MVP (da spec, sem mudança)

1. "Subir", "Descer" e "Tirar do ciclo" em cada tarefa pendente de um ciclo `running` ou `paused`.
2. A ordem nova vale na próxima vaga; o que roda não é interrompido.
3. "Tirar do ciclo" pede confirmação e cita as tarefas do ciclo que dependem da que sai.
4. A tarefa tirada fica listada com "Tirada por <login>", fora do total e das falhas, e livre para outro ciclo na hora.
5. A API recusa a edição de uma tarefa que já começou, e a tela mostra o estado novo.
6. Tirar a última pendente, sem nada rodando, encerra o ciclo como concluído.
7. A atividade do ciclo registra cada mudança. O guard é o mesmo de pausar e parar (`trigger`).

### 1.3 Fora de escopo

Editar ciclo na fila (`queued`), acrescentar tarefas, arrastar, "mover para o topo", mudar opções do ciclo, desfazer uma
retirada.

### 1.4 Impacto

| Camada | Mudança |
|--------|---------|
| `packages/kanban-contract` | Estado `removed`, `editCycleQueue`, `pendingNeighbors`, `keptCycleItems`, `cycleBusySlugs`, schema do corpo |
| `packages/sdk` | `removedByLogin` no item, `queueChanges` no detalhe, `boardCycle.editQueue` |
| `apps/api` | `POST /boards/:id/cycles/:cycleId/queue`, transação, mapper, detalhe, aviso, criação e agenda |
| `apps/app` | Coluna "Fila" na tabela, confirmação, contadores, busca, lista, Novo ciclo, atividade |
| `packages/internationalization` | Textos de tela e quatro `apiErrors` |
| `apps/runner`, `kit/`, `apps/e2e` | Nenhum. O runner só recebe `cycleId` do disparo (`apps/runner/src/session.ts`) e não lê itens |
| Infra/env | Nenhum índice, regra ou variável |

Papel: quem tem `trigger` (`operator` ou acima), sem precisar ter iniciado o ciclo. As etapas seguem com a credencial de
quem iniciou (`startItems` usa `advanced.cycle.startedBy`, `API/lib/orchestrator/cycle.ts:288`).

### 1.5 Fontes

Lidas: a spec, `cycle-controls`, `cycle-runs`, `cycle-contention-aware`, `board-activity-log`, `firestore-read-budget`,
`docs/board/` no que cita ciclos e `docs/design/screens/CycleRun.dc.html`. O artboard não desenha controles de fila;
a tela segue os componentes existentes. Referências não lidas: nenhuma.

As linhas citadas na spec conferem com o código, com dois ajustes de leitura:

- `cycle.repository.ts:204` é `applyAdvance`, a transação que a edição precisa compartilhar.
- `cycle-detail.ts:61-76` monta a atividade e corta em `MAX_ACTIVITY = 10` (linha 11).

## 2. Dados (Firestore)

### 2.1 Coleção `cycle`, forma nova

| Campo | Tipo | Ausente lê como | Por quê |
|-------|------|-----------------|---------|
| `items[].status` | ganha o valor `removed` | n/a | Estado próprio. `skipped` já significa "o ciclo parou antes" ou "alguém rodou o card à mão" (`C/cycle.ts:163-171`, `cycle.ts:295`) e `stopped` significa execução interrompida |
| `items[].removedBy` | `RunPerson \| null` | `null` | Quem tirou, no formato de `stoppedBy` e `pausedBy` |
| `items[].endedAt` | já existe | n/a | Quando foi tirada. Não precisa de campo novo |
| `queueChanges[]` | `{ kind: "move", slug, from, to, by, at }` ou `{ kind: "remove", slug, by, at }` | `[]` | Registro das edições, até 20, a mais antiga sai primeiro |

Nomes considerados: `removed` (escolhido) e `withdrawn`; `queueChanges` (escolhido) e `edits`.

A tarefa tirada vai para o **fim** do array `items`. Assim a posição mostrada continua `index + 1` para quem ficou, e a
vizinha de cima ou de baixo na tela é a vizinha real.

⚠️ `applyAdvance` regrava `items` inteiro a partir do que o mapper leu (`cycle.repository.ts:226`). Se `toItem`
(`API/mappers/cycle.mapper.ts:147-167`) não ler `removedBy`, o próximo avanço do ciclo apaga o nome.

⚠️ `toCycleDTO` faz `({ cardId: _cardId, ...item }) => item` (`cycle.mapper.ts:240`). `removedBy` tem `userId`, então
precisa sair no destructuring e virar `removedByLogin`.

### 2.2 Consultas e leituras

Nenhuma consulta nova. A edição lê dois documentos na transação (ciclo e board), como `applyAdvance`, mais o guard. O
detalhe não ganha leitura, porque `queueChanges` vem no documento do ciclo que ele já lê.

### 2.3 Onde gravar as mudanças na atividade

| Opção | Leitura a mais | Na mesma transação | Problema |
|-------|----------------|--------------------|----------|
| **A. `queueChanges` no documento do ciclo (escolhida)** | 0 | sim, no mesmo `update` | Array com teto de 20 |
| B. `cardEvent` do tipo `action` com `cycleId` | 1 por evento no detalhe (`listByCycle`, `card-event.repository.ts:208`) | só com escrita extra na transação | Aparece na linha do tempo do card, onde "subiu uma posição" é ruído. Divide o teto de 200 eventos com as decisões, que `applyDecisionChanges` também lê (`cycle-decisions.ts:59-62`) |
| C. `boardActivity` | 1 consulta por leitura do detalhe | não | Só `maintainer` lê, e filtrar por ciclo pede índice composto, que a spec não prevê |

O item tirado guarda autor e hora fora desse teto. Só reordenações antigas podem sair do registro.

Na tela, as mudanças não disputam lugar com as dez entradas de agente. Levar a quinta tarefa ao topo gera quatro
mudanças, e um teto comum esconderia o que os agentes acabaram de relatar. O painel já rola (`ActivityPanel.tsx`).

### 2.4 Dados existentes

Ciclos antigos não têm `removedBy` nem `queueChanges`, e o mapper devolve `null` e `[]`. Sem backfill.

Versão antiga da API lendo um ciclo novo: `oneOf` cai em `pending` para status desconhecido (`cycle.mapper.ts:157-161`),
e a tarefa tirada voltaria para a fila. Só acontece num rollback com um ciclo ativo que tenha tarefa tirada (seção 13).

## 3. Contrato

### 3.1 `C/cycle.ts`

- `CYCLE_ITEM_STATUSES` (linha 26) ganha `"removed"`.
- `CycleItemResult` (linha 70) passa a excluir também `"removed"`: nenhuma etapa devolve esse resultado. Sem isso,
  `CycleEvent` aceitaria tirar uma tarefa por `advanceCycle`.
- `advanceCycle`, `pickCycleStarts`, `cycleContentions` e `stopCycleItems` ficam como estão. Todos selecionam por
  `pending` ou `running`, e `removed` não é nenhum dos dois. O fim por "nada aberto" (linhas 224-239) já serve.
- Funções novas: seção 10.1.

O contrato devolve o motivo da recusa (`not_found`, `started`, `left`, `order_changed`) e a API o traduz para
`error.code`. O teste que cobra texto para cada código só varre literais em `apps/api`
(`apps/api/__tests__/apiErrorCodesTranslated.test.ts:6-8,17`), então um código escrito só no contrato escaparia dele.

### 3.2 Consumidores do item e do total

| Lugar | Hoje | Muda para |
|-------|------|-----------|
| `C/stageEstimate.ts:158` (previsão) | só `pending` e `running` | nada |
| `API/lib/board-notifications.ts:491` | `total: items.length` | `keptCycleItems(items).length` |
| `API/lib/cycle-detail.ts:79` | card de todo item | card dos itens que ficaram |
| `API/lib/cycle-detail.ts:40` (título por card) | todos | nada |
| `API/repositories/cycle.repository.ts:158` | ocupa todo item de ciclo ativo | `cycleBusySlugs` |
| `API/lib/orchestrator/cycle-schedule.ts:164` | idem | `cycleBusySlugs` |
| `B/(pages)/[id]/cycles/new/NewCycleClient.tsx:202` | idem | `cycleBusySlugs` |
| `API/lib/orchestrator/cycle.ts:137` (`newItem`) | n/a | `removedBy: null` |
| `API/lib/orchestrator/cycle.ts:445-502` (reconcile, vaga ociosa) | só `running` e `pending` | nada |
| `B/(components)/CycleSummary.tsx:35,110` | `items.length` | `keptCycleItems(...)` |
| `B/(pages)/[id]/cycles/BoardCyclesClient.tsx:81-84` | `items.length` | `keptCycleItems(...)` |
| `B/(components)/boardSearchItems.ts:137-147` | títulos, slugs e total de todos | só dos que ficaram |
| `B/(components)/cycleProgress.ts:86-93` | `position: index + 1` | `null` para tirada, mais vizinhas e `removedByLogin` |
| `B/(components)/CycleProgressTable.tsx:21` | `Record` exaustivo de status | entrada `removed: "neutral"` |
| `itemStatus` em `boards.ts:923` | sete textos | `removed: "Tirada por {login}"` |
| `B/(components)/cycleCounters.ts:29` | conta `done` | nada |
| `B/(components)/cardCycleMark.ts:31` (selo e filtro do quadro) | só `pending` | nada |
| `CycleActivity.tsx:48`, `CycleDecisions.tsx:46`, `ChangeDecisionDialog.tsx:83` | slug para título | nada: a tirada precisa continuar achável |
| `CycleInfraPending.tsx:30` | itens com pendência | nada: tarefa pendente nunca rodou |
| `C/flowMetrics.ts:165` | só `createdAt` do ciclo | nada |

`detail.cards` deixa de trazer o card da tarefa tirada. Isso resolve três casos de uma vez, quando a pessoa roda à mão a
tarefa que tirou: a PR dela não conta em "tarefas com PR aberta" (`cycleCounters.ts:27`), a execução dela não faz o ciclo
dizer "Pausando" (`cyclePauseState.ts:18`), e a linha mostra traços no lugar das etapas de um trabalho que não é do
ciclo (`cycleProgress.ts:28-35`).

### 3.3 Ciclos na fila

`isCycleActive` inclui `queued` (`C/cycle.ts:311`), então as tarefas de um ciclo na fila seguem ocupadas nos três
lugares. Editar um ciclo na fila é recusado com `CYCLE_NOT_STARTED`, o código que pausar já usa
(`cycle.repository.ts:63-69`). Uma tarefa tirada do ciclo rodando pode entrar num ciclo novo na fila na hora:
`isCycleCandidate` olha `card.cycleId`, que fica `null` até a primeira etapa (`cycle.ts:55-63`).

### 3.4 `@repo/sdk`

`CycleItemDTO.removedByLogin`, `CycleQueueChangeDTO`, `CycleDetailDTO.queueChanges`, `EditCycleQueueRequest` e
`boardCycle.editQueue` (seção 10.2).

`queueChanges` fica fora de `activity`. Uma aba aberta com o app antigo chama `entry.markdown.split`
(`CycleActivity.tsx:28-31`) e quebraria com uma entrada sem `markdown`; um campo que ela não conhece é ignorado.

## 4. API

### 4.1 Rota

`POST /boards/:id/cycles/:cycleId/queue`, `requireBoardApi<CycleRouteParams>("trigger", …)`, igual a
`pause/route.ts:8` e `stop/route.ts:8`. O corpo é uma união por `action`, como `decisions` faz com `verdict`
(`C/cycle.ts:335`).

Uma rota só, porque as duas ações têm o mesmo guard, a mesma transação e as mesmas recusas. Mandar a lista inteira na
ordem nova foi descartado: uma tela velha recolocaria na fila o que já começou.

### 4.2 O que "Subir" e "Descer" fazem

"Subir" troca a tarefa de lugar com a pendente mais próxima acima dela; "Descer", com a mais próxima abaixo. Quem está
rodando ou terminou fica no lugar. Exemplo com concorrência 2: em `[A pendente, B rodando, C pendente]`, subir C resulta
em `[C, B, A]`. A tarefa tirada está no fim do array e nunca é vizinha.

Contra tela velha, o corpo leva em `over` a slug da vizinha que a pessoa viu. A API recalcula a vizinha dentro da
transação e, se for outra, recusa com `CYCLE_ORDER_CHANGED`. Isso cobre outra pessoa ter reordenado, a vizinha ter
começado e a vizinha ter saído. Comparar `updatedAt` recusaria edições válidas, porque ele muda em todo avanço do ciclo.

### 4.3 Transação e avanço

`cycleRepository.editQueue` faz tudo numa transação:

1. lê ciclo e board, e confere `boardId`;
2. recusa ciclo na fila ou terminado;
3. aplica a edição;
4. roda `advanceCycle(cycle, null, at)` sobre o resultado;
5. grava pelo mesmo código de `applyAdvance`, com `queueChanges` junto.

O avanço e a edição escrevem o mesmo documento, então o Firestore os serializa: ou a tarefa começou antes e a edição é
recusada, ou saiu antes e o avanço não a vê.

Em regime normal o passo 4 não inicia nada: uma pendente que coubesse numa vaga já teria começado. Ele inicia algo só
quando o processo caiu antes do primeiro avanço, o caso que `hasIdleSlot` recupera (`cycle.ts:490-502`). Por isso o
resultado passa por `startItems`, sem descartar `start`.

### 4.4 Fim do ciclo

O caminho atual é `advance` → `closeAdvance` (`cycle.ts:303-315`):

| Efeito | Onde |
|--------|------|
| `status: finished`, `endReason: completed`, `finishedAt` | `C/cycle.ts:230-239`, `cycle.repository.ts:223-229` |
| Solta `runningCycleId` e `pausedCycleId` do board | `cycle.repository.ts:231-243` |
| Aviso de fim | `notifyCycleFinished` em `cycle.ts:309` |
| "Mudar" das decisões volta o card à etapa | `applyDecisionChanges` em `cycle.ts:312` |
| Começa o próximo ciclo da fila | `startNextQueued` em `cycle.ts:313` |
| Agenda: o próximo horário deixa de dar `previous_active` | `isCycleActive` em `cycle-schedule.ts:156-162` |

`editCycleQueue` chama a segunda metade de `advance`, extraída como `finishAdvance`. Todos os efeitos saem do mesmo
código, na mesma ordem. O aviso também vai para quem tirou a última tarefa: só o fim por `stopped` o cala
(`board-notifications.ts:482`).

### 4.5 Erros

| `error.code` | Status | Quando | Texto |
|--------------|--------|--------|-------|
| `VALIDATION_FAILED` | 400 | corpo inválido | existe |
| `BOARD_FORBIDDEN` | 403 | sem `trigger` | existe |
| `CYCLE_NOT_FOUND` | 404 | id inválido ou de outro board | existe |
| `CYCLE_NOT_STARTED` | 409 | ciclo na fila | existe |
| `CYCLE_NOT_ACTIVE` | 409 | ciclo terminado ou parado | existe |
| `CYCLE_ITEM_NOT_FOUND` | 404 | slug fora do ciclo | **novo** |
| `CYCLE_ITEM_STARTED` | 409 | tarefa rodando | **novo** |
| `CYCLE_ITEM_LEFT` | 409 | tarefa terminada, pulada ou já tirada | **novo** |
| `CYCLE_ORDER_CHANGED` | 409 | a vizinha não é a que a tela mostrava | **novo** |

Precedência: ciclo, depois item, depois ordem.

## 5. Front-end

### 5.1 Tela

`Ciclo · a fila de tarefas · estados: carregando (já existe), sem pendentes (sem coluna "Fila"), erro (toast e tabela
atualizada), cheio (até 10 tarefas)`. Reusa `Button`, `Tooltip`, `Badge` e `AlertDialog` do `@repo/design-system`.

A tabela ganha a coluna "Fila", logo depois da coluna da tarefa, quando a pessoa tem `trigger`, o ciclo está `running` ou
`paused` e existe ao menos uma pendente. Cada pendente tem três botões de ícone (`ghost`, `icon-sm`): subir, descer e
tirar. As outras linhas têm a célula vazia.

| Alternativa | Por que não |
|-------------|-------------|
| Botões dentro da coluna da tarefa | Ela é `th scope="row"`; os rótulos dos botões entrariam no cabeçalho que o leitor de tela repete em cada célula |
| Coluna no fim da tabela | No celular ficaria fora da tela, depois da rolagem |
| `ActionsMenu` por linha | Reabrir o menu a cada posição para levar a quinta ao topo |

No celular a primeira coluna é fixa em 160 px (`CycleProgressTable.tsx:143`), e a coluna "Fila" cabe ao lado dela em 390
px sem rolar. O `Button` amplia o alvo 6 px por lado em ponteiro grosso (`button.tsx:8`), então o grupo usa
`pointer-coarse:gap-3` para os alvos não se cruzarem.

Linha tirada: sem número, título em `text-muted-foreground`, selo neutro "Tirada por <login>", no fim da tabela.

### 5.2 Desabilitado, foco e anúncio

- Primeira pendente: "Subir" desabilitado. Última: "Descer". Única: os dois. "Tirar do ciclo" fica sempre ativo.
- Desabilitado com `aria-disabled`, as classes `aria-disabled:pointer-events-none aria-disabled:opacity-50` (já usadas em
  `sidebar.tsx:503`) e guarda no `onClick`. O atributo `disabled` tiraria o foco de quem chegou ao topo pelo teclado.
- `key={row.slug}` já existe (linha 140) e deve continuar: o foco acompanha a tarefa quando a linha muda de lugar.
- Depois de mover: anúncio num `<p aria-live="polite" className="sr-only">`, como em `RunnerQueueClient.tsx:47,93-99`, com
  a posição que veio na resposta. Sem toast.
- Depois de tirar: toast "saiu do ciclo". O botão que abriu o diálogo some, então o foco vai para o título "Andamento"
  (`tabIndex={-1}`). Ao cancelar, volta ao botão.
- Sem animação de linha: a pessoa repete o clique, e a transição atrasaria a leitura.

### 5.3 Confirmação

`AlertDialog` com `Button` de confirmar em `variant="destructive"` e `loading`. O diálogo só fecha com a resposta.

Dependentes: `cycleDependencyWarnings` recebe as tarefas abertas do ciclo (`pending` e `running`) e
`detail.cards`, filtrado por `warning.dependency === slug`. Quem já terminou não entra. Dependência já entregue na base
não avisa, regra da própria função (`C/cycle.ts:387`). O texto de Novo ciclo (`new.dependencies.same_cycle`) diz "que
está neste ciclo" e não serve; a confirmação tem o seu.

### 5.4 Dados

`editCycleQueueMutation` em `useBoardCycleCrud`:

- `onMutate`: `cancelQueries` do detalhe, para uma leitura em voo não trazer a ordem velha.
- `onSuccess`: grava `cycle` no cache do detalhe com `setQueryData`. Depois invalida `queryKeys.boards.cycles(boardId)`,
  que cobre lista e detalhe (`queryKeys.ts:72-75`). Ao tirar, invalida também os cards (`refreshBoard`). As
  invalidações não são aguardadas, para o botão voltar logo.
- `onError`: `showError` e `refreshBoard()`, que é o que faz a tela mostrar o estado novo depois da recusa.

Cada edição provoca uma releitura do detalhe, igual a um polling de 15 s (`cycleRefetch.ts:5`).

## 6. Autorização e segurança

- Guard `trigger` no servidor; a coluna some para `viewer`, sem ser a proteção.
- Ciclo de outro board responde 404 (confere `stored.boardId`, como `cycle.repository.ts:338`).
- `slug` e `over` passam pela regex de slug e só são comparados com itens do ciclo.
- `userId` de quem tirou não sai no DTO.
- Nada muda em `firestore.rules`, CORS ou rate limit.

## 7. Testes

| Nível | Arquivo | O que prova |
|-------|---------|-------------|
| Contrato | `packages/kanban-contract/__tests__/cycle.test.ts` | Subir e descer entre pendentes com rodando e terminada no meio; topo, fim e única; `over` divergente; motivo por estado; tirada vai para o fim com `endedAt`; `from`/`to`; `pickCycleStarts` segue a ordem nova e respeita `contendsOn`; `advanceCycle` encerra ciclo `running` e `paused` só com `removed` e `done`; `cycleBusySlugs` com `queued`, `paused` e terminado; schema recusa ação desconhecida e `over` ausente |
| Mapper | `apps/api/__tests__/cycleMapper.test.ts` | Ciclo antigo lê `null` e `[]`; ida e volta de `removedBy` e `queueChanges`; DTO sem `removedBy` nem `cardId` |
| Detalhe | `apps/api/__tests__/cycleDetail.test.ts` | Card da tirada fora de `cards`; `queueChanges` com login e sem `userId`; dez entradas de agente preservadas |
| Rota | `apps/api/__tests__/boardCyclesRoutes.test.ts` | 200 nas duas ações; cada código da seção 4.5; 403 para `viewer`; quem não iniciou edita; tirar a última com nada rodando termina, avisa uma vez e chama o próximo da fila, rodando e pausado; com uma rodando, não termina; tirada entra em ciclo novo na hora |
| Aviso | `apps/api/__tests__/boardNotifications.test.ts` | `total` sem a tirada |
| Agenda | `apps/api/__tests__/cycleScheduleRun.test.ts` | A agenda pega a tirada de um ciclo ativo e continua sem pegar a de um ciclo na fila |
| Emulador | `apps/api/__tests__/orchestratorRuns.emulator.test.ts` (um teste) | Mover, tirar a última pendente depois que a primeira termina, e o ciclo seguinte começar |
| Hook | `apps/app/__tests__/useBoardCycleCrud.test.tsx` | Cache atualizado com a resposta; recusa mostra o texto e invalida |
| App, puro | `cycleProgress.test.ts`, `boardSearchItems.test.ts`, `cardCycleMark.test.ts` | Posição `null`, vizinhas, busca e selo sem a tirada |
| App, tela | `cycleDetailClient.test.tsx`, `newCycleClient.test.tsx` | Coluna só com `trigger`, ciclo editável e pendente; `aria-disabled` no topo e no fim; corpo enviado; diálogo cita dependente; anúncio; total; tirada aparece em Novo ciclo |

O teste no emulador se justifica porque o repositório é mock em todos os outros: só ele prova que `removedBy` e
`queueChanges[].at` sobrevivem ao `Timestamp` e à regravação do avanço, e que a trava do board solta na mesma transação.

Fixtures que deixam de compilar com os campos obrigatórios novos: `cardCycleMark`, `cycleProgress`, `cycleDetailClient`,
`newCycleClient` e `changeDecisionDialog` no app; `cycleReconcile`, `cycleDecisions`, `cycleDetail` e
`boardCyclesRoutes` na API. O mock de `createOnBoard` (`boardCyclesRoutes.test.ts:195-210`) reimplementa a regra de
ocupado sem `paused`; troque por `cycleBusySlugs`.

## 8. O que o `/test` percorre

Preparo: emulador, `pnpm seed`, sincronizar o backlog do `sample-app` (`search-cards`, `keyboard-shortcuts` e
`dark-theme` ficam prontas). O roteiro `silent` do `fake-executor` segura a primeira etapa rodando; pausar o ciclo segura
as pendentes.

| Fluxo | Como produzir | Esperado |
|-------|---------------|----------|
| F1. Reordenar | Ciclo de 3, primeira em `silent`; descer a segunda e depois subir | Troca de linha, posição nova, botão certo desabilitado |
| F2. Ordem vale na próxima vaga | F1, depois `fake-executor expire` na primeira | Começa a que ficou no topo |
| F3. Tirar com dependente | Gravar `dependsOn` num card do emulador | Diálogo cita a dependente; linha "Tirada por", total menor, quadro sem selo |
| F4. Outro ciclo na hora | Novo ciclo logo depois de F3 | A tirada aparece e entra |
| F5. Última pendente | Pausar, esperar a que roda, tirar as restantes | "Concluído", aviso com o total certo, próximo da fila começa |
| F6. Tela velha | Duas abas; reordenar numa, clicar na outra antes do polling | Toast `CYCLE_ORDER_CHANGED` e tabela atualizada |
| F7. Começou no meio | Diálogo aberto; a tarefa começa por outra aba | Toast `CYCLE_ITEM_STARTED`, selo "Rodando", sem botões |
| F8. Papel | `qa-reader` | Sem coluna; `POST` direto responde 403 |

Claro, escuro e 390 px em F1 e F3; tela cheia e painel sobreposto (`DetailOverlay`) em F3.

### Verificar no `/test`

1. O foco fica no botão da mesma tarefa depois de subir e de **descer**, no Chromium. O React move o nó no DOM e restaura
   o foco; isso não se prova em jsdom.
2. O foco vai para "Andamento" depois de tirar e volta ao botão ao cancelar, na página e no painel sobreposto.
3. Em 390 px a coluna "Fila" aparece sem rolar e os três alvos não se cruzam.
4. Contraste do título e do selo da linha tirada, claro e escuro.
5. O painel de atividade mostra a mudança na hora certa entre as entradas dos agentes.
6. Cliques seguidos em "Subir" não produzem recusa por leitura em voo.

## 9. Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **Ações só nas pendentes de um ciclo editável**
  Com o ciclo `running` ou `paused`, cada tarefa pendente mostra "Subir", "Descer" e "Tirar do ciclo". Tarefas rodando,
  terminadas ou tiradas não mostram nenhuma, e ciclo na fila, concluído ou parado não tem a coluna "Fila".

- [ ] **Subir e descer**
  "Subir" troca com a pendente mais próxima acima, e "Descer" com a mais próxima abaixo, sem mover quem roda ou terminou. O
  primeiro não sobe, o último não desce, e a única pendente não faz nenhum dos dois.

- [ ] **A ordem nova vale na próxima vaga**
  Subir a quinta até o topo faz com que ela seja a próxima a começar. Se ela disputa arquivos com a que roda, a vaga vai
  para a seguinte livre e a linha continua dizendo por quem espera. O que já roda não é interrompido.

- [ ] **Tirar pede confirmação**
  O diálogo nomeia a tarefa e diz que o card fica onde está. Cancelar não chama a API e devolve o foco ao botão. O botão de
  confirmar fica bloqueado enquanto a requisição corre, então clique duplo envia uma vez.

- [ ] **Dependentes citadas**
  Se uma tarefa pendente ou rodando do mesmo ciclo depende da que sai, o diálogo cita pelo título. Com várias, cita
  todas. Se a dependência já está entregue na base, ou a dependente já terminou, não há aviso. O aviso não impede tirar.

- [ ] **Card livre na hora**
  O card não muda de coluna nem de posição e perde o selo do ciclo. Ele aparece em Novo ciclo, `POST /cycles` o aceita sem
  `CYCLE_SPEC_BUSY`, e a agenda pode escolhê-lo, com o ciclo de origem ainda ativo. Tarefa de ciclo na fila segue
  ocupada.

- [ ] **Tarefa tirada listada, fora das contas**
  Ela aparece no fim da tabela, sem número, com "Tirada por <login>". Resumo, contador, lista de ciclos, busca e aviso de fim
  usam o total sem ela. Se a pessoa rodar esse card à mão e ele abrir PR, o contador do ciclo não muda.

- [ ] **Recusa quando a tarefa já começou**
  `POST …/queue` com a slug de uma tarefa rodando responde 409 `CYCLE_ITEM_STARTED`; terminada, pulada ou já tirada, 409
  `CYCLE_ITEM_LEFT`. Nada é gravado, o toast traz o texto traduzido e a tabela é relida.

- [ ] **Clique com tela velha não move a tarefa errada**
  Se a vizinha mudou desde a leitura, a API responde 409 `CYCLE_ORDER_CHANGED` e mantém a ordem. Duas pessoas movendo ao
  mesmo tempo produzem uma edição aceita e uma recusada, ou duas aceitas quando não se cruzam.

- [ ] **Ciclo não editável e corpo inválido**
  Ciclo na fila responde 409 `CYCLE_NOT_STARTED`; terminado, 409 `CYCLE_NOT_ACTIVE`; de outro board, 404 `CYCLE_NOT_FOUND`.
  Slug fora do ciclo responde 404 `CYCLE_ITEM_NOT_FOUND`. Ação desconhecida, slug vazia ou `over` ausente em `move`, 400
  `VALIDATION_FAILED`.

- [ ] **Tirar a última pendente encerra**
  Sem nada rodando, o ciclo fica "Concluído" com `endReason: completed`, inclusive se estava pausado. O aviso de fim sai uma
  vez, as mudanças de decisão são aplicadas e o próximo ciclo da fila começa. Com uma tarefa rodando, o ciclo só termina
  quando ela terminar.

- [ ] **Atividade**
  Cada edição aceita entra na atividade com quem fez, a hora, a tarefa e, na reordenação, de qual para qual posição.
  Recusas não entram. As dez entradas mais recentes dos agentes continuam visíveis.

- [ ] **Autorização**
  `operator`, `maintainer` e `owner` editam, mesmo sem ter iniciado o ciclo. `viewer` não vê a coluna e recebe 403
  `BOARD_FORBIDDEN` se chamar a API; sem sessão, 401.

- [ ] **Ciclos antigos**
  Um ciclo gravado antes desta entrega abre, avança e pode ser editado. A atividade dele fica igual enquanto ninguém mexer
  na fila.

- [ ] **Teclado, leitor de tela, tema e celular**
  Os três botões têm nome com o título da tarefa e funcionam por teclado. A posição nova é anunciada e o foco acompanha a
  tarefa. Claro, escuro e 390 px sem corte nem rolagem lateral da página.

## 10. Blueprint técnico

### 10.1 `C/cycle.ts`

```ts
export type CycleItemResult = Exclude<
    CycleItemStatus,
    "pending" | "running" | "removed"
>;

const slugSchema = z.string().regex(SLUG);

export const CYCLE_MOVE_DIRECTIONS = ["up", "down"] as const;
export type CycleMoveDirection = (typeof CYCLE_MOVE_DIRECTIONS)[number];
export const MAX_CYCLE_QUEUE_CHANGES = 20;

export const cycleQueueEditSchema = z.discriminatedUnion("action", [
    z.object({
        action: z.literal("move"),
        slug: slugSchema,
        direction: z.enum(CYCLE_MOVE_DIRECTIONS),
        /** The pending item the person saw next to this one; another one there refuses the move. */
        over: slugSchema,
    }),
    z.object({ action: z.literal("remove"), slug: slugSchema }),
]);
export type CycleQueueEdit = z.infer<typeof cycleQueueEditSchema>;

/** Positions count from 1, as the cycle screen shows them. */
export type CycleQueueChange =
    | { kind: "move"; slug: string; from: number; to: number }
    | { kind: "remove"; slug: string };

export type CycleQueueRefusal = "not_found" | "started" | "left" | "order_changed";

export type CycleQueueEditResult<Item extends CycleItemState> =
    | { ok: false; reason: CycleQueueRefusal }
    | { ok: true; items: Item[]; change: CycleQueueChange };

export const keptCycleItems = <Item extends Pick<CycleItemState, "status">>(
    items: readonly Item[]
): Item[] => items.filter((item) => item.status !== "removed");

/** Slugs an active cycle still holds; no other cycle may take them. */
export const cycleBusySlugs = (
    cycles: readonly {
        status: CycleStatus;
        items: readonly Pick<CycleItemState, "slug" | "status">[];
    }[]
): Set<string> =>
    new Set(
        cycles
            .filter((cycle) => isCycleActive(cycle.status))
            .flatMap((cycle) => keptCycleItems(cycle.items))
            .map((item) => item.slug)
    );

export function pendingNeighbors(
    items: readonly Pick<CycleItemState, "slug" | "status">[],
    slug: string
): Record<CycleMoveDirection, string | null> {
    const pending = items.filter((item) => item.status === "pending");
    const index = pending.findIndex((item) => item.slug === slug);
    return index === -1
        ? { up: null, down: null }
        : {
              up: pending[index - 1]?.slug ?? null,
              down: pending[index + 1]?.slug ?? null,
          };
}

export function editCycleQueue<Item extends CycleItemState>(
    items: readonly Item[],
    edit: CycleQueueEdit,
    at: string
): CycleQueueEditResult<Item> {
    const index = items.findIndex((item) => item.slug === edit.slug);
    const item = items[index];
    if (item === undefined) {
        return { ok: false, reason: "not_found" };
    }
    if (item.status !== "pending") {
        return { ok: false, reason: item.status === "running" ? "started" : "left" };
    }
    if (edit.action === "remove") {
        return {
            ok: true,
            items: [
                ...items.filter((other) => other !== item),
                { ...item, status: "removed" as const, endedAt: at },
            ],
            change: { kind: "remove", slug: item.slug },
        };
    }
    const target = items.findIndex((other) => other.slug === edit.over);
    const neighbor = items[target];
    if (
        neighbor === undefined ||
        pendingNeighbors(items, item.slug)[edit.direction] !== edit.over
    ) {
        return { ok: false, reason: "order_changed" };
    }
    const moved = [...items];
    moved[target] = item;
    moved[index] = neighbor;
    return {
        ok: true,
        items: moved,
        change: { kind: "move", slug: item.slug, from: index + 1, to: target + 1 },
    };
}
```

### 10.2 SDK

```ts
// types/board/cycle.ts
export type CycleItemDTO = {
    // …
    /** Who took the item out of the cycle; `null` for every other status. */
    removedByLogin: string | null;
};
// CycleDTO.items: "In the order they run; the ones taken out come last."

export type CycleQueueChangeDTO = CycleQueueChange & { byLogin: string; at: string };

export type CycleDetailDTO = {
    // …
    /** The latest changes people made to the queue, oldest first. */
    queueChanges: CycleQueueChangeDTO[];
};
export type EditCycleQueueRequest = CycleQueueEdit;

// actions/boardCycle/action.ts
editQueue(boardId: string, cycleId: string, body: EditCycleQueueRequest): Promise<CycleDTO>
// POST `${cyclePath(boardId, cycleId)}/queue`
```

### 10.3 API: mapper, repositório e orquestrador

```ts
// mappers/cycle.mapper.ts
export type CycleItemRecord = CycleItemState & {
    cardId: string;
    title: string;
    removedBy: RunPerson | null;
};
export type CycleQueueChangeRecord = CycleQueueChange & { by: RunPerson; at: string };
// CycleRecord.queueChanges: CycleQueueChangeRecord[]; PERSISTED_KEYS ganha "queueChanges"
// toItem: removedBy: toRunPerson(item.removedBy)
// toQueueChange: descarta entrada sem slug, autor, instante ou kind válido
export const cycleQueueChangesDocument = (changes: CycleQueueChangeRecord[]) =>
    changes.map((change) => ({ ...change, at: new Date(change.at) }));
// toCycleDTO: ({ cardId: _cardId, removedBy, ...item }) =>
//     ({ ...item, removedByLogin: removedBy?.login ?? null })
```

```ts
// repositories/cycle.repository.ts
// pauseRefusal vira notDrivingRefusal: pausar, retomar e editar usam a mesma regra.
// O trecho 223-255 de applyAdvance vira writeAdvance(transaction, { stored, boardSnap, advanced, now, extra }).

export type QueueEditDecision =
    | OrchestratorRefusal
    | { ok: true; advanced: CycleAdvance<CycleItemRecord>; change: CycleQueueChange };

async editQueue(input: {
    boardId: string;
    cycleId: string;
    by: RunPerson;
    now: Date;
    decide: (cycle: CycleRecord) => QueueEditDecision;
}): Promise<OrchestratorRefusal | ({ ok: true } & CycleAdvanceResult)> {
    if (!isUsableDocumentId(input.cycleId)) {
        return notFound();
    }
    const cycleRef = this.db.collection(this.table).doc(input.cycleId);
    return await this.db.runTransaction(async (transaction) => {
        const stored = this.live(await transaction.get(cycleRef));
        const boardSnap = await transaction.get(this.boardRef(input.boardId));
        if (stored === null || stored.boardId !== input.boardId) {
            return notFound();
        }
        const decided = notDrivingRefusal(stored) ?? input.decide(stored);
        if (!decided.ok) {
            return decided;
        }
        const queueChanges = [
            ...stored.queueChanges,
            { ...decided.change, by: input.by, at: input.now.toISOString() },
        ].slice(-MAX_CYCLE_QUEUE_CHANGES);
        return {
            ok: true,
            ...this.writeAdvance(transaction, {
                stored,
                boardSnap,
                advanced: decided.advanced,
                now: input.now,
                extra: { queueChanges: cycleQueueChangesDocument(queueChanges) },
            }),
        };
    });
}
```

```ts
// lib/orchestrator/cycle.ts
async function advance(board, cycleId, events, now) {
    const advanced = await cycleRepository.applyAdvance(
        cycleId,
        (cycle) => advanceAll(cycle, events, now.toISOString()),
        now
    );
    if (advanced !== null) {
        await finishAdvance(board, advanced, now);
    }
}

/** Starts what an advance picked; an item that could not start comes back as a result and advances again. */
async function finishAdvance(board, advanced, now) {
    const failures = await startItems(board, advanced, now);
    if (failures.length > 0) {
        await advance(board, advanced.cycle.id, failures, now);
        return;
    }
    await closeAdvance(board, advanced, now);
}

const QUEUE_REFUSALS: Record<CycleQueueRefusal, OrchestratorRefusal> = {
    not_found: refuse("CYCLE_ITEM_NOT_FOUND", HTTP_STATUS.NOT_FOUND),
    started: refuse("CYCLE_ITEM_STARTED", HTTP_STATUS.CONFLICT),
    left: refuse("CYCLE_ITEM_LEFT", HTTP_STATUS.CONFLICT),
    order_changed: refuse("CYCLE_ORDER_CHANGED", HTTP_STATUS.CONFLICT),
};

function decideQueueEdit(cycle, edit, by, at): QueueEditDecision {
    const edited = editCycleQueue(cycle.items, edit, at);
    if (!edited.ok) {
        return QUEUE_REFUSALS[edited.reason];
    }
    const items =
        edit.action === "remove"
            ? edited.items.map((item) =>
                  item.slug === edit.slug ? { ...item, removedBy: by } : item
              )
            : edited.items;
    return {
        ok: true,
        change: edited.change,
        advanced: advanceCycle({ ...cycle, items }, null, at),
    };
}

export async function editQueue({ board, cycleId, edit, by, now }) {
    const edited = await cycleRepository.editQueue({
        boardId: board.id,
        cycleId,
        by,
        now,
        decide: (cycle) => decideQueueEdit(cycle, edit, by, now.toISOString()),
    });
    if (!edited.ok) {
        return edited;
    }
    await finishAdvance(board, edited, now);
    const stored = await cycleRepository.findById(edited.cycle.id);
    return { ok: true, cycle: stored ?? edited.cycle };
}
```

A recursão termina pelo motivo do laço de hoje: cada item é disparado uma vez, e um ciclo tem no máximo dez.

`toCycleDetail`: `cards` percorre `keptCycleItems(cycle.items)`, e `queueChanges` sai como
`({ by, ...change }) => ({ ...change, byLogin: by.login })`.

Rota `app/(routes)/boards/[id]/cycles/[cycleId]/queue/route.ts`: cópia de `decisions/route.ts`, com `parseCycleQueueEdit`
(em `validation/cycle.schema.ts`) e resposta `{ data: toCycleDTO(result.cycle) }`, 200.

```json
{ "action": "move", "slug": "dark-theme", "direction": "up", "over": "keyboard-shortcuts" }
{ "action": "remove", "slug": "dark-theme" }
```

```json
{ "data": { "id": "c1", "status": "running", "items": [
  { "slug": "search-cards", "status": "running", "removedByLogin": null },
  { "slug": "keyboard-shortcuts", "status": "pending", "removedByLogin": null },
  { "slug": "dark-theme", "status": "removed", "endedAt": "2026-12-24T12:00:00.000Z", "removedByLogin": "octo" }
] } }
```

### 10.4 App

```
B/(components)/CycleQueue.tsx              novo: mutation, diálogo, anúncio e foco em volta da tabela
B/(components)/CycleQueueActions.tsx       novo: os três botões de uma linha
B/(components)/RemoveCycleItemDialog.tsx   novo
B/(components)/cycleDependents.ts          novo: títulos das abertas que dependem da que sai
B/(components)/CycleProgressTable.tsx      coluna "Fila", status removed, headingRef, renderActions
B/(components)/cycleProgress.ts            position null, removedByLogin, neighbors
B/(components)/CycleActivity.tsx           mescla activity e queueChanges por `at`
B/(components)/CycleSummary.tsx            total
B/(components)/boardSearchItems.ts         total, títulos e slugs
B/(hooks)/useBoardCycleCrud.tsx            editCycleQueueMutation
B/(pages)/[id]/cycles/BoardCyclesClient.tsx            total
B/(pages)/[id]/cycles/new/NewCycleClient.tsx           cycleBusySlugs
B/(pages)/[id]/cycles/[cycleId]/CycleDetailClient.tsx  usa CycleQueue no lugar da tabela
```

```ts
// cycleProgress.ts
export type CycleProgressRow = {
    // …
    /** `null` for an item taken out of the cycle. */
    position: number | null;
    removedByLogin: string | null;
    neighbors: Record<CycleMoveDirection, string | null>;
};

// cycleDependents.ts
export function cycleDependents({ slug, cycle, cards, backlog }): string[] {
    const open = cycle.items.filter(
        (item) => item.status === "pending" || item.status === "running"
    );
    const dependents = new Set(
        cycleDependencyWarnings({
            selected: open.map((item) => item.slug),
            cards,
            backlog,
        })
            .filter((warning) => warning.dependency === slug)
            .map((warning) => warning.slug)
    );
    return open
        .filter((item) => dependents.has(item.slug))
        .map((item) => item.title);
}

// useBoardCycleCrud.tsx
const editCycleQueueMutation = useMutation({
    mutationFn: ({ cycleId, edit }: { cycleId: string; edit: EditCycleQueueRequest }) =>
        apiClient.boardCycle.editQueue(boardId, cycleId, edit),
    onMutate: ({ cycleId }) =>
        queryClient.cancelQueries({ queryKey: queryKeys.boards.cycle(boardId, cycleId) }),
    onSuccess: (cycle, { edit }) => {
        queryClient.setQueryData<CycleDetailDTO>(
            queryKeys.boards.cycle(boardId, cycle.id),
            (detail) => (detail ? { ...detail, cycle } : detail)
        );
        if (edit.action === "remove") {
            refreshBoard();
            return;
        }
        queryClient.invalidateQueries({ queryKey: queryKeys.boards.cycles(boardId) });
    },
    onError: (error) => {
        showError(error);
        refreshBoard();
    },
});
```

Foco do diálogo: `CycleQueue` marca um ref ao confirmar. Em `onCloseAutoFocus`, com o ref marcado, chama
`event.preventDefault()` e foca o título; sem ele, o Radix devolve o foco ao botão. O diálogo fecha em `onSettled`, para
a recusa também cair no título, já que os botões daquela linha vão sumir.

O diálogo guarda a slug e o título, sem copiar a linha: um polling pode trocar o estado da tarefa enquanto ele está
aberto, e quem decide é a API.

### 10.5 i18n (`boards.ts`, bloco `cycles`)

```ts
itemStatus: { removed: "Tirada por {login}" },
detail: {
    progress: {
        queue: {
            column: "Fila",
            up: "Subir",
            down: "Descer",
            remove: "Tirar do ciclo",
            upAria: "Subir {title}",
            downAria: "Descer {title}",
            removeAria: "Tirar {title} do ciclo",
            moved: "{title} agora está na posição {position}.",
            removed: "{title} saiu do ciclo.",
        },
    },
    removeItem: {
        title: "Tirar {title} do ciclo?",
        description:
            "O card fica onde está e pode entrar em outro ciclo. As outras tarefas seguem na mesma ordem.",
        dependentOne: "{list} depende dela e continua no ciclo.",
        dependentMany: "{list} dependem dela e continuam no ciclo.",
        cancel: "Manter no ciclo",
        confirm: "Tirar do ciclo",
    },
    activity: {
        whereQueue: "{time} · {spec}",
        queueMove: "{login} mudou da {from}ª para a {to}ª posição.",
        queueRemove: "{login} tirou do ciclo.",
    },
},
```

`apiErrors` (`translations/packages/shared/utils.ts:220`):

```ts
CYCLE_ITEM_NOT_FOUND: "Esta tarefa não está neste ciclo.",
CYCLE_ITEM_STARTED: "Esta tarefa já começou a rodar.",
CYCLE_ITEM_LEFT: "Esta tarefa já saiu da fila deste ciclo.",
CYCLE_ORDER_CHANGED: "A ordem da fila mudou. Confira a ordem atual e tente de novo.",
```

### 10.6 Documentação

- `docs/board/ARCHITECTURE.md:139`: status `paused` (falta hoje) e `removed`, `removedBy`, `queueChanges` e a edição da
  fila entre as transações.
- `docs/board/SCREENS.md:74`: acrescentar `cycle-queue-edit` à tela "Ciclo em andamento".

### 10.7 Ordem de implementação e commits

1. `feat(kanban-contract): add removed cycle items and queue edits` (com testes)
2. `feat(sdk): add cycle queue edit action`
3. `feat(api): store who removed a cycle item and queue changes` (mapper, `newItem`, detalhe e testes)
4. `feat(api): add cycle queue edit route` (repositório, orquestrador, schema, rota e testes, com o de emulador)
5. `fix(api): ignore removed items in busy specs and cycle totals` (criação, agenda e aviso)
6. `feat(app): reorder and remove pending cycle items` (hook, coluna, diálogo e atividade)
7. `fix(app): ignore removed items in cycle totals and new cycle` (resumo, lista, busca e Novo ciclo)
8. `feat(internationalization): add cycle queue edit copy`
9. `docs(board): describe cycle queue edits`
10. `docs(features): cycle-queue-edit`

Implemente a i18n antes do app, porque os tipos do dicionário são usados na tela. O commit dela vem depois, na ordem de
`git-commits.md`. Gates: `pnpm turbo run lint typecheck test test:emulator`.

### 10.8 Env

Nenhuma.

## 11. Pendências de infraestrutura

Nenhuma. Publique a API antes do app: o app novo lê `queueChanges`, que a API antiga não devolve.

## 12. Decisões tomadas sem você

| # | Decisão | Regra | Produto |
|---|---------|-------|---------|
| D1 | Estado novo `removed`, com `removedBy` no item e `endedAt` como hora, em vez de reusar `skipped` ou `stopped` | `spec` | não |
| D2 | A tarefa tirada vai para o fim da tabela, sem número, com o selo "Tirada por <login>" | `least_impact` | sim |
| D3 | Subir e descer trocam com a pendente mais próxima; quem roda ou terminou não sai do lugar | `least_impact` | sim |
| D4 | Uma rota só, `POST …/queue`, com `action: move \| remove` e guard `trigger` | `repo_pattern` | não |
| D5 | O clique leva em `over` a vizinha que a pessoa viu; se mudou, 409 `CYCLE_ORDER_CHANGED` | `spec` | não |
| D6 | Quatro códigos novos; ciclo na fila e ciclo terminado reusam `CYCLE_NOT_STARTED` e `CYCLE_NOT_ACTIVE` | `repo_pattern` | não |
| D7 | Mudanças gravadas em `queueChanges` no documento do ciclo, com teto de 20, sem leitura nem índice novos | `least_impact` | não |
| D8 | Na atividade, as mudanças da fila somam às dez entradas dos agentes, sem tirar o lugar delas | `least_impact` | sim |
| D9 | A edição roda o avanço na mesma transação e fecha o ciclo pelo código atual, então o aviso de fim também vai para quem tirou a última | `spec` | não |
| D10 | O detalhe não devolve o card da tarefa tirada, e o que ela rodar depois não conta no ciclo | `spec` | não |
| D11 | Só `removed` libera a slug; os outros estados de um ciclo ativo seguem ocupados | `least_impact` | não |
| D12 | Botões de ícone numa coluna "Fila" ao lado da tarefa, no desktop e no celular, sem menu e sem arraste | `spec` | sim |
| D13 | O aviso de dependentes cita só as pendentes e as rodando, com texto próprio, e não impede tirar | `spec` | sim |
| D14 | Mover anuncia a posição ao leitor de tela, sem toast; tirar mostra toast e leva o foco ao título da tabela | `repo_pattern` | não |

## 13. Riscos

- **Rollback da API com ciclo ativo que tem tarefa tirada.** A versão antiga lê `removed` como `pending` e pode iniciar a
  tarefa. Antes de reverter, confira os ciclos ativos e pare os que tiverem tarefa tirada.
- **`finishAdvance` mexe no caminho de todos os ciclos.** Trocar o laço por duas funções não deve mudar o comportamento. Os
  testes de rota e de emulador existentes precisam passar sem edição de asserção.
- **Lista de abas antigas.** Uma aba com o app antigo mostra a tarefa tirada com o selo vazio até recarregar, sem quebrar.
- **Todas as tarefas tiradas.** Só é possível se o processo cair antes do primeiro avanço do ciclo. O total fica 0, a barra
  já trata a divisão (`CycleSummary.tsx:117`) e o resultado da busca fica sem título.

## 14. Perguntas em aberto

Nenhuma.
