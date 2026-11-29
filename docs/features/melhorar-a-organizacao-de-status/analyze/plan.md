# Plano: status traduzidos, specs entregues em Concluído e modo lista no board

Spec de origem: [`specs/features/melhorar-a-organizacao-de-status.md`](../../../../specs/features/melhorar-a-organizacao-de-status.md).
O card veio do board dentro de um ciclo, então `proposed` vale como `approved`. Problema, corte de MVP e as
quatro perguntas respondidas na spec são decisão de produto e não foram reabertos aqui. Este plano parte de
`main` em `80e9c15`.

Contende com [`backlog-approval`](../../../../specs/features/backlog-approval.md), que planeja o mesmo
"status de entregue (padrão `done`)" no bloco `backlog`. O campo, a função `isSpecDelivered` e a lista de
status de spec nascem aqui no `@repo/kanban-contract` com nomes que aquela spec pode usar sem mudança (ver
"Riscos").

## Etapa 1: análise

### 1. Contexto

Quem abre o board vê o status da spec como texto cru do frontmatter, sempre cinza e em fonte monoespaçada
(`NotReadyCards.tsx:70-75`, `BoardBacklogEmpty.tsx:79-81`, `CardDetailClient.tsx:140-144`). Spec `done`
vira card não pronto e cai em "Não prontas" porque a sincronização cria todo card em `tasks`
(`card-sync.ts:262`) e só compara o status com o `readyStatus` (`boardLanes.ts:46-51`). E o kanban põe as
colunas lado a lado com rolagem horizontal a partir de `md` (`BoardColumns.tsx:251`), sem outra forma de ver
o board.

Objetivos, na ordem da spec:

1. Selo de status de spec traduzido e com tom de cor por status, usado em "Não prontas", na página do card,
   na prévia do board vazio e no modo lista. Status desconhecido aparece com o texto do arquivo e tom neutro.
2. `backlog.deliveredStatus` (padrão `done`) no `board.yml`. A sincronização põe em Concluído o card novo ou
   em Tarefas cuja spec tem esse status; card em etapa fica onde está.
3. Card que entrou em Concluído pela sincronização volta para Tarefas se o status deixar de ser o de
   entregue. Card que chegou em Concluído pelo pipeline ou por uma pessoa nunca volta sozinho.
4. "Não prontas" agrupada por status, na ordem do ciclo de vida, com rótulo e contagem por grupo.
5. Alternância Kanban/Lista no topo do board, salva no navegador para todos os boards. No modo lista, cada
   coluna vira uma seção recolhível; Concluído começa recolhida.

Fora do escopo (da spec): filtro e busca no modo lista, preferência de modo na conta, modo por board,
lembrar seções recolhidas, status configurável além de pronto e entregue, aprovar spec pelo painel. Também
fica fora o corte por quantidade na coluna Concluído do kanban (a spec cita como risco, não como item).

Corte de MVP: o da spec, inteiro. A menor fatia que já entrega valor é o par contrato + sync (spec entregue
sai de "Não prontas"), mas o selo, os grupos e o modo lista são baratos e independentes; não vale dividir em
duas entregas.

Apps impactados: `packages/kanban-contract`, `packages/sdk` (um campo no `CardDTO`), `apps/api`,
`apps/app`, `packages/internationalization`, `kit/`. Docs: `docs/board/IMPORT.md`.

Papel no board: nada muda. Sincronizar continua exigindo `prioritize` (`cards/sync/route.ts:11`); mover pelo
menu, `prioritize` (`move/route.ts:22-24`); disparar etapa, o papel da rota de runs. O modo lista só muda a
apresentação e reusa as mesmas ações.

Dependências externas e env: nenhuma. Nenhuma dependência nova.

Genérico ou específico: a regra de raia e a lista de status são do domínio do board, então vão para o
`@repo/kanban-contract` (regra de ouro 12). Os tons de cor dos status são do produto e ficam no
`apps/app/app/styles.css`, não no `@repo/design-system` (`packages/CLAUDE.md`: genérico no pacote,
específico no app).

### 1.1 Fontes lidas

- A spec inteira e a `backlog-approval`.
- `docs/feature-analysis-guide.md`, `.claude/cycle-policy.md`, `apps/app/CLAUDE.md` (regra "estado de UI
  persistido no browser tem de ser resolvido no servidor"), `packages/CLAUDE.md`.
- Código citado em cada seção abaixo.
- Referências não lidas: nenhuma. Não há desenho do modo lista em `docs/design/`; a direção visual está na
  seção 5.4.

### 2. Dados (Firestore)

Coleção `card` (`card.mapper.ts:38`). Um campo novo:

| campo | tipo | default | `null`? | por quê |
|-------|------|---------|---------|---------|
| `doneBySync` | boolean | `false` | não | Distingue "entrou em Concluído pela sincronização" de "chegou lá pelo pipeline, pelo merge da PR ou por uma pessoa". É o que decide se a sync pode devolver o card a Tarefas e se a tela mostra "Entregue no repositório" |

Por que um campo e não uma derivação: os caminhos até `done` hoje são o orquestrador ao terminar a última
etapa (`decide.ts:449-462`), o merge da PR (`pullRequest.ts:216-229`, gravado por `cardRepository.move`
com `movedByUserId: null`, `card.repository.ts:22-23`) e a pessoa pelo menu (`move/route.ts:55-59`).
Derivar "veio da sync" de `lastRun === null && pullRequest === null && movedByUserId === null` falha para
um card que voltou a Tarefas depois de uma PR fechada (tem `lastRun` e `pullRequest`) e depois foi
entregue fora do board. O campo explícito é uma linha no mapper e não tem esse buraco.

Ciclo de vida do campo:

- A sync grava `true` quando cria o card em Concluído ou move um card de Tarefas para lá, e `false` quando
  devolve o card a Tarefas.
- Toda saída de Concluído por outro caminho zera: `cardRepository.move` (`card.repository.ts:187-195`) e o
  patch de disparo de etapa em `planTriggerRun` (`decide.ts:192-206`). Sem isso, um card entregue pela sync,
  arrastado para uma etapa e concluído pelo pipeline continuaria marcado, e a sync poderia devolvê-lo.
- O orquestrador ao concluir (`run.repository.ts:341-351`) não precisa zerar: o card só chega numa etapa
  pelo disparo, que já zerou.

Documentos antigos: ausência vira `false` no mapper (`record.doneBySync === true`). Sem backfill. Cards de
spec entregue que hoje estão em Tarefas vão para Concluído na primeira sincronização depois do deploy.

Configuração do board: `board.mapper.ts:68-70` reparsa o `config` guardado a cada leitura, então boards já
importados ganham `deliveredStatus: "done"` pelo default do schema, sem migração.

Consultas: nenhuma nova. A sync já lê todos os cards do board (`cards/sync/route.ts:22`). Índice composto:
nenhum. `firestore.rules`: sem mudança (a coleção `card` só é escrita pelo Admin SDK).

### 3. Contrato `@repo/sdk`

- `CardDTO` (`packages/sdk/src/types/board/card.ts:54-90`) ganha `doneBySync: boolean`. Não há DTO novo nem
  action nova; `BoardViewDTO.config` já carrega o `BoardConfig` inteiro, então `backlog.deliveredStatus`
  chega ao app sem mudança de tipo no SDK.
- Quem quebra: fixtures que montam `CardDTO`/`CardRecord` literal ficam sem o campo obrigatório e param no
  `typecheck`. Lista medida com `rg "pullRequestError: null"`:
  `apps/app/__tests__/{useCardEventCrud.test.tsx, groupCardsByColumn.test.ts, runCardFixtures.ts, boardColumnsMove.test.tsx, useBoardCardCrud.test.tsx}`,
  `apps/api/__tests__/{orchestratorRuns.emulator.test.ts, orchestratorDecide.test.ts}` e
  `apps/api/(shared)/lib/pull-request/pull-request-open.ts`. Adicionar `doneBySync: false` em cada um.

### 4. API (`apps/api`)

Nenhuma rota nova, nenhum `error.code` novo.

#### 4.1 Sync (`(shared)/lib/card-sync.ts`)

`planBacklogSync` (`card-sync.ts:286-355`) passa a decidir a raia com `backlogPlacement` do contrato:

| card hoje | spec entregue? | resultado |
|-----------|----------------|-----------|
| não existe | sim | cria em `done`, `doneBySync: true`, `movedAt: now` |
| não existe | não | cria em `tasks` (como hoje) |
| `tasks`, sem ciclo | sim | move para `done`, `doneBySync: true` |
| `tasks`, sem ciclo | não | só os campos sincronizados (como hoje) |
| `tasks` com `cycleId` | qualquer | só os campos sincronizados; o ciclo é dono do card |
| `done`, `doneBySync: true` | não | volta para `tasks` no fim da fila, `doneBySync: false` |
| `done`, `doneBySync: true` | sim | só os campos sincronizados |
| `done`, `doneBySync: false` | qualquer | só os campos sincronizados; nunca sai |
| `stage` | qualquer | só os campos sincronizados; quem move é o orquestrador |
| `drafts` | qualquer | intocado (como hoje, `card-sync.ts:301-304`) |

Card que sai do índice (órfão, `card-sync.ts:332-352`) continua onde está, em qualquer raia. Isso cobre o
caso do fluxo deste repositório, que arquiva a spec entregue e a tira do índice: o card entregue pela sync
fica em Concluído como "Spec removida".

Mover exige escrita condicional. Hoje a sync nunca muda `lane`, por isso aplica tudo num `batch.update` cego
(`card.repository.ts:135-148`). Uma mudança de raia que corre junto com um disparo de etapa feito entre a
leitura e a escrita arrastaria um card em execução para Concluído. Então:

- `CardSyncWrite` (`card.repository.ts:14-16`) ganha a variante
  `{ kind: "relocate"; id; expectedLane: "tasks" | "done"; patch }`.
- `applySync` aplica as `create`/`update` em batch como hoje e cada `relocate` numa transação que relê o
  card e só grava se `lane === expectedLane`, `activeRunId` não estiver vivo, `cycleId == null` e
  `deletedAt == null`. Senão, ignora (a próxima sync decide de novo). O padrão é o de `move`
  (`card.repository.ts:172-205`).
- `fakeCardRepository.ts:78-88` aplica `relocate` com a mesma checagem de `lane`.

O resumo da sync conta o card movido em `updated` e o criado em Concluído em `created`. O `CardSyncResultDTO`
não muda.

#### 4.2 Zerar o marcador nas outras saídas

- `cardRepository.move`: `doneBySync: false` no `transaction.update` (`card.repository.ts:187-195`).
- `planTriggerRun`: `doneBySync: false` no objeto `card` (`decide.ts:192-206`).

#### 4.3 Mapper (`(shared)/mappers/card.mapper.ts`)

- `PERSISTED_KEYS` (`:63-87`) ganha `"doneBySync"`.
- `toDTO` (`:316-353`): `doneBySync: record.doneBySync === true`.

#### 4.4 Repositório de exemplo do GitHub falso

`github-sample-repositories.ts:214-222` já tem `fork-cleanup` com `status: done` no índice, então a sync do
`sample-app` passa a pôr esse card em Concluído. Para o `/test` ver o grupo "Adiada" sem editar nada, o
plano acrescenta uma spec `offline-mode` com `status: deferred` ao índice e aos arquivos. Isso muda
`SAMPLE_SPEC_COUNT` de 5 para 6 (`boardCardsRoutes.test.ts:104`) e os `specCount: 5` do mesmo teste
(`:285`, `:289`).

### 5. Front-end (`apps/app`)

Pasta base: `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/`.

#### 5.1 Selo de status da spec

`(components)/SpecStatusBadge.tsx`, no molde de `CardStateBadge.tsx` (mapa por valor) e de
`draftCardStatus.ts`:

- Status conhecido (`isKnownSpecStatus`): rótulo de `board.specStatus[status]`, ponto colorido
  (`aria-hidden`) e fundo tingido do tom do status. Texto sempre `text-foreground`.
- Desconhecido: o texto do arquivo, `variant="secondary"`, sem ponto e sem `font-mono`.
- Exporta também `specStatusLabel(status, boardsDictionary)`, usado onde o status entra numa frase
  (`notReady.hint`, `emptyBacklog.body`).

Onde troca: `NotReadyCards.tsx:70-75`, `BoardBacklogEmpty.tsx:79-81`, `CardDetailClient.tsx:140-144` e a
linha do modo lista. O cartão do kanban não ganha o selo (a spec não pede).

Tons (decisão de visual, ver "Decisões"): sete variáveis `--spec-*` em `apps/app/app/styles.css`, com valor
para `:root` e `.dark`, expostas como `--color-spec-*` num `@theme inline`. O teste
`__tests__/boardThemeTokens.test.ts` só varre `boards/**`, então a cor fica no CSS e a tela usa classes de
token (`bg-spec-proposed/15`, `border-spec-proposed/40`, `bg-spec-proposed`).

| status | rótulo | tom | base |
|--------|--------|-----|------|
| `proposed` | Proposta | violeta | novo |
| `approved` | Aprovada | azul | novo |
| `in-progress` | Em andamento | ciano | novo |
| `done` | Concluída | verde | `var(--success)` no claro; mais claro no escuro |
| `deferred` | Adiada | âmbar | `var(--warning)` |
| `rejected` | Rejeitada | vermelho | `var(--destructive)` |
| `superseded` | Substituída | ardósia | `var(--muted-foreground)` |
| outro | texto do arquivo | neutro | `secondary`, sem ponto |

Contraste: o texto é `foreground` sobre fundo com 15% do tom, então fica muito acima de 4.5:1 nos dois
temas. O ponto é decorativo (o rótulo carrega o significado). O `/test` mede o contraste.

#### 5.2 Card entregue pela sincronização

- `BoardCardItem.tsx:149-163`: em `done`, hoje só aparece algo se o card é órfão. Passa a mostrar o selo
  `board.card.doneBySync` ("Entregue no repositório") quando `card.doneBySync`.
- `CardDetailClient.tsx:103-127`: ao lado do selo da coluna, o mesmo selo; na linha "Estado", com
  `card.doneBySync`, o texto `cardDetail.doneBySync` no lugar de `CardRunControls`. Sem botão de rodar:
  `cardRunActions` já devolve nada fora de `stage`/`drafts` (`run.ts:166-169`), e o board já não desenha
  controles em `done` (`BoardClient.tsx:141-143`).

#### 5.3 "Não prontas" agrupada

- `(components)/notReadyGroups.ts` (função pura): `groupNotReadyByStatus(cards)` devolve
  `{ key: SpecStatus | "other" | "orphan"; cards }[]`, só grupos não vazios, na ordem de `SPEC_STATUSES`,
  depois `other`, depois `orphan`. Órfão vai para `orphan` qualquer que seja o status. Dentro do grupo, a
  ordem que já vem de `groupCardsByColumn` (`byOrder`).
- `NotReadyCards.tsx`: dentro do `CollapsibleContent`, um bloco por grupo com título (rótulo do status,
  `notReady.groups.other` ou `notReady.groups.orphan`) e contagem, depois a lista do grupo. A dica usa
  `specStatusLabel(readyStatus)` em vez do valor cru. O contador geral continua.
- A spec entregue some de "Não prontas" sem mudar o filtro: ela passa a estar em `done`, e `notReady` só pega
  `tasks` (`groupCardsByColumn.ts:101-103`).

#### 5.4 Modo lista

Preferência (decisão: cookie, resolvido no servidor, seguindo `apps/app/CLAUDE.md` e
`lib/server/displayTimeZone.ts`):

- `apps/app/shared/lib/boardViewMode.ts`: `BOARD_VIEW_COOKIE = "x-board-view"`,
  `BOARD_VIEW_MODES = ["kanban", "list"] as const`, `resolveBoardViewMode(value)` (qualquer coisa fora da
  lista vira `"kanban"`) e `storeBoardViewMode(mode)` com `setCookie(..., PREFERENCE_COOKIE_TTL_SECONDS)`
  (`themePreference.ts:5-8`). O cookie tem `path=/` (`cookies.ts:41-48`), então vale para todos os boards.
- `apps/app/lib/server/boardViewMode.ts`: `resolvePreferredBoardView()` lê `cookies()`.
- `(pages)/[id]/page.tsx` resolve o modo e passa `initialView` ao `BoardClient`. `(pages)/[id]/loading.tsx`
  vira `async`, lê o mesmo cookie e desenha um esqueleto de lista quando o modo é lista, para o carregamento
  não mostrar colunas antes das seções.
- Só o cookie; sem `localStorage`. Com uma casa só não há o que dessincronizar.

Componentes:

- `(components)/BoardViewToggle.tsx`: `ToggleGroup type="single"` do design system
  (`packages/design-system/components/ui/toggle-group.tsx`), dois itens com ícone (`KanbanIcon`,
  `ListIcon`) e rótulo visível, `aria-label` do grupo `board.view.label`. Valor vazio (clicar no item ativo)
  é ignorado.
- `(components)/BoardListView.tsx`: recebe as mesmas props de `BoardColumns` menos o arrastar. Uma `section`
  por `GroupedColumn`, na ordem de `grouped.columns` (Rascunhos, Tarefas, etapas, etapas removidas,
  Concluído). Cada seção é um `Collapsible` com `defaultOpen={column.lane !== "done"}`; o título é um
  `h2` com o `CollapsibleTrigger` dentro (título + contagem + chevron), visível também recolhido. Lista
  `ol` em Tarefas, `ul` no resto, como `BoardColumn.tsx:76`. Seção vazia mostra o mesmo `emptyHint` do
  kanban.
- Linha (`ListCardRow`, no mesmo arquivo): posição em Tarefas, título com link, `SpecStatusBadge`, estado de
  execução (`CardStateBadge` com `displayCardState`) e o `CardMoveMenu` com as mesmas regras de
  `ColumnCard` (`BoardColumns.tsx:98-113`: só com `prioritize`, sem execução viva, fora de Rascunhos; `queue`
  só em Tarefas). Rascunho mostra o selo de `draftStatusBadge` no lugar dos dois selos. Card entregue pela
  sync mostra "Entregue no repositório" no lugar do estado.
- Foco depois de mover pelo menu: o efeito de `BoardColumns.tsx:182-206` vira o hook
  `(components)/useMovedCardMenuFocus.ts`, usado pelos dois modos.
- `BoardClient.tsx`: `useState(initialView)`; ao trocar, `setView` + `storeBoardViewMode`. O controle vai em
  `headerActions` (`:274-289`), antes de "Nova spec", e só aparece quando há card no board
  (`hasCardOnBoard`), como o botão de sincronizar. `BoardScreen` (`:130-167`) escolhe `BoardListView` ou
  `BoardColumns` com as mesmas props; "Não prontas" continua embaixo nos dois modos.

Mover, reordenar e disparar no modo lista passam pelos mesmos `onMove`/`onReorder` de hoje
(`BoardClient.tsx:354-382`); disparar etapa continua abrindo o diálogo de `useStageRunDialogs`.

Responsivo: no celular a lista é a mesma; a linha quebra em duas (título em cima, selos e menu embaixo) com
`flex-wrap`.

#### 5.5 Estados

| estado | como aparece |
|--------|--------------|
| board sem card | `BoardBacklogEmpty` como hoje; sem o controle de modo |
| seção vazia no modo lista | título, contagem 0 e o `emptyHint` da coluna |
| Concluído com muitos cards | recolhida na lista; no kanban, a coluna cresce (corte por quantidade fora do MVP) |
| erro ao mover | o `onError` do `moveMutation` atual |
| cookie com valor inválido | Kanban |

### 6. i18n (pt-br)

Arquivo: `packages/internationalization/translations/apps/app/pages/common/boards.ts`. Chaves novas na seção
10.4. Nenhum `error.code` novo, então `apiErrors` não muda.

### 7. Autorização e segurança

- Nenhuma rota nova. A sync continua atrás de `requireBoardApi("prioritize")`.
- A escrita de raia da sync relê o card em transação (4.1), para não tirar de uma etapa um card que acabou
  de ser disparado.
- O cookie `x-board-view` guarda só `kanban` ou `list`; o servidor descarta qualquer outro valor.
- O status da spec vem do repositório importado e é dado: o selo o mostra como texto (React escapa) e nunca
  o usa como classe (o tom sai de um mapa fixo pelo status conhecido).

### 7.1 Testes

| teste | nível | arquivo | prova |
|-------|-------|---------|-------|
| `deliveredStatus` default `done` e valor lido do YAML | unit | `packages/kanban-contract/__tests__/boardConfig.test.ts` | schema |
| `backlogPlacement`: as linhas da tabela 4.1 | unit | `packages/kanban-contract/__tests__/boardLanes.test.ts` | regra de raia |
| `isKnownSpecStatus`, `isSpecDelivered` | unit | novo `packages/kanban-contract/__tests__/specStatus.test.ts` | lista de status |
| `planBacklogSync`: cria em Concluído; move de Tarefas; não move em etapa (com spec virando `done`); não move com `cycleId`; devolve só `doneBySync`; não devolve o que veio do pipeline; órfão fica em Concluído; `rejected`/`superseded` ficam em Tarefas | unit | `apps/api/__tests__/cardSync.test.ts` | sync (o teste "never writes state, lane or stage key" em `:237` passa a valer só para card em etapa) |
| mapper lê `doneBySync` ausente como `false` e persiste o campo | unit | `apps/api/__tests__/cardMapper.test.ts` | mapper |
| `move` e `planTriggerRun` zeram `doneBySync` | unit | `apps/api/__tests__/cardMove.test.ts` / `orchestratorDecide.test.ts` | ciclo de vida do campo |
| rota de sync com o repositório de exemplo: `fork-cleanup` em `done` com `doneBySync`, `offline-mode` em Tarefas não pronta | rota com `vi.mock` (já existe) | `apps/api/__tests__/boardCardsRoutes.test.ts:240-292` | ponta a ponta da sync sem GitHub |
| `relocate` não escreve quando o card mudou de raia entre a leitura e a escrita | emulador | novo `apps/api/__tests__/cardSyncRelocate.emulator.test.ts` | a releitura dentro da transação do Firestore; o fake não tem transação, então só o emulador prova a corrida. Precedente: `specDraftRepository.emulator.test.ts` |
| `groupNotReadyByStatus`: ordem, órfão em grupo próprio, status desconhecido em "outros", grupos vazios omitidos | unit | novo `apps/app/__tests__/notReadyGroups.test.ts` | agrupamento |
| `resolveBoardViewMode` e `storeBoardViewMode` | unit (jsdom) | novo `apps/app/__tests__/boardViewMode.test.ts` | preferência |
| `SpecStatusBadge`: rótulo traduzido, desconhecido com texto cru e sem ponto | componente | novo `apps/app/__tests__/specStatusBadge.test.tsx` | selo |
| `BoardListView`: ordem das seções, Concluído recolhida, menu move e reordena | componente | novo `apps/app/__tests__/boardListView.test.tsx`, no molde de `boardColumnsMove.test.tsx` | modo lista |
| sem cor fixa nos arquivos novos | já existe | `apps/app/__tests__/boardThemeTokens.test.ts` | tokens |

### 8. O que o `/test` vai percorrer

Ambiente: emulador + seed + `pnpm dev`, board importado do `sample-app` (GitHub falso), sincronizado.

1. Board em Kanban, sincronizar: `fork-cleanup` em Concluído com "Entregue no repositório"; "Não prontas" com
   os grupos Proposta (`slack-alerts`) e Adiada (`offline-mode`), rótulos em português, tons diferentes, sem
   fonte monoespaçada.
2. Abrir `fork-cleanup`: coluna Concluído, selo do repositório, sem botões de rodar, status "Concluída".
3. Abrir um card de Tarefas: status "Aprovada" com selo.
4. Trocar para Lista, recarregar: abre em Lista sem mostrar colunas antes (observar o primeiro paint e o
   esqueleto de carregamento). Abrir outro board: continua em Lista.
5. Na lista: seções na ordem do kanban, Concluído recolhida e com contagem; expandir e recolher pelo título
   (teclado também).
6. Pelo menu de um card de Tarefas: subir, descer, mover para a primeira etapa (abre o diálogo de disparo).
   O foco volta para o menu do card depois de mover.
7. Light, dark e 390 px nos passos 1, 4 e 5. Medir contraste do texto dos sete selos nos dois temas.
8. Viewer (sem `prioritize`): lista sem menu, controle de modo presente.

Fica com prova só em teste unitário (o GitHub falso não troca o status de uma spec em tempo de execução):
card em etapa cuja spec vira `done` continua na etapa; card entregue pela sync volta a Tarefas quando o status
deixa de ser `done`; card concluído pelo pipeline não volta. O `/test` marca esses como verificados por
`cardSync.test.ts`, não pelo browser.

### 9. Critérios de aceite (resumo; o `/test` escreve no formato 9.1)

1. Sete status com rótulo em português e tom próprio; status desconhecido com texto cru e tom neutro.
2. O mesmo selo em "Não prontas", na prévia do board vazio, na página do card e no modo lista.
3. Spec com o status de entregue vira card em Concluído na sync (novo ou vindo de Tarefas).
4. Card em etapa não muda de coluna na sync, qualquer que seja o status.
5. `rejected` e `superseded` ficam em "Não prontas", cada um no seu grupo.
6. Card entregue pela sync mostra "Entregue no repositório", sem estado de execução e sem botão de rodar.
7. Card entregue pela sync volta a Tarefas quando o status deixa de ser o de entregue; card concluído pelo
   pipeline, pelo merge ou por uma pessoa não volta.
8. "Não prontas" agrupada na ordem do ciclo de vida, com rótulo e contagem; órfãos em "Spec removida".
9. Controle Kanban/Lista no topo do board; a escolha vale depois de recarregar e em outro board; sem cookie,
   Kanban; cookie inválido, Kanban.
10. Modo lista: seções na ordem do kanban, título e contagem visíveis recolhidas, Concluído começa recolhida.
11. No modo lista, mover, reordenar e disparar etapa pelo menu; viewer não vê o menu.
12. Light, dark e mobile sem regressão no kanban.

## Etapa 2: blueprint técnico

### 10.1 Contrato (`packages/kanban-contract`)

`src/boardConfig.ts:112-118`:

```ts
backlog: z
    .object({
        source: z.enum(["specs", "manual"]).default("specs"),
        index: z.string().min(1).default("specs/BACKLOG.md"),
        readyStatus: z.string().min(1).default("approved"),
        deliveredStatus: z.string().min(1).default("done"),
    })
    .prefault({}),
```

Novo `src/specStatus.ts` (exportado no barril `src/index.ts`):

```ts
/** The statuses of `specs/README.md`, in the order of a spec's life. */
export const SPEC_STATUSES = [
    "proposed",
    "approved",
    "in-progress",
    "done",
    "deferred",
    "rejected",
    "superseded",
] as const;
export type SpecStatus = (typeof SPEC_STATUSES)[number];

export const isKnownSpecStatus = (status: string): status is SpecStatus =>
    (SPEC_STATUSES as readonly string[]).includes(status);

export const isSpecDelivered = (status: string, deliveredStatus: string): boolean =>
    status === deliveredStatus;
```

`src/boardLanes.ts`, depois de `isCardReady`:

```ts
export type BacklogPlacement = { lane: "tasks" | "done"; doneBySync: boolean };

/**
 * Where the sync puts a backlog card, `null` to leave it where it is. Only a new card or one
 * still in Tasks follows the spec status; a card leaves Done on its own only when the sync
 * itself put it there.
 */
export function backlogPlacement(input: {
    lane: CardLane | null;
    doneBySync: boolean;
    delivered: boolean;
}): BacklogPlacement | null {
    const { lane, doneBySync, delivered } = input;
    if (lane === null) {
        return delivered
            ? { lane: "done", doneBySync: true }
            : { lane: "tasks", doneBySync: false };
    }
    if (lane === "tasks" && delivered) {
        return { lane: "done", doneBySync: true };
    }
    if (lane === "done" && doneBySync && !delivered) {
        return { lane: "tasks", doneBySync: false };
    }
    return null;
}
```

O card de Tarefas com `cycleId` fica de fora na API (4.1), não na função: o ciclo é estado da execução, não
do backlog.

### 10.2 SDK

`packages/sdk/src/types/board/card.ts`, depois de `orphan`:

```ts
    /** The sync put the card in Done because its spec already had the delivered status. */
    doneBySync: boolean;
```

### 10.3 API

`(shared)/repositories/card.repository.ts:14-16`:

```ts
export type CardSyncWrite =
    | { kind: "create"; id: string; document: Record<string, unknown> }
    | { kind: "update"; id: string; patch: Record<string, unknown> }
    | {
          kind: "relocate";
          id: string;
          expectedLane: "tasks" | "done";
          patch: Record<string, unknown>;
      };
```

`applySync` (`:135-148`), esqueleto:

```ts
async applySync(writes: CardSyncWrite[]): Promise<void> {
    const batched = writes.filter((write) => write.kind !== "relocate");
    // batch atual sobre `batched`
    for (const write of writes) {
        if (write.kind !== "relocate") continue;
        const ref = this.db.collection(this.table).doc(write.id);
        await this.db.runTransaction(async (transaction) => {
            const data = (await transaction.get(ref)).data();
            if (
                !data ||
                data.deletedAt != null ||
                data.lane !== write.expectedLane ||
                isLiveRun(data.activeRunId) ||
                data.cycleId != null
            ) {
                return;
            }
            transaction.update(ref, write.patch);
        });
    }
}
```

`(shared)/lib/card-sync.ts`, no laço de `planBacklogSync` (`:299-330`):

```ts
const fields = syncedFields(spec, card, config);
const delivered = isSpecDelivered(spec.status, config.backlog.deliveredStatus);
const placement =
    card?.cycleId == null
        ? backlogPlacement({
              lane: card?.lane ?? null,
              doneBySync: card?.doneBySync ?? false,
              delivered,
          })
        : null;

if (!card) {
    // newCardDocument recebe `placement` (sempre definido para card novo):
    // lane: placement.lane, doneBySync: placement.doneBySync,
    // movedAt: placement.lane === "done" ? now : null
} else if (placement && placement.lane !== card.lane) {
    writes.push({
        kind: "relocate",
        id: card.id,
        expectedLane: card.lane as "tasks" | "done",
        patch: {
            ...fields,
            lane: placement.lane,
            doneBySync: placement.doneBySync,
            stageKey: null,
            state: "idle",
            movedAt: now,
            movedByUserId: null,
            ...(placement.lane === "tasks" ? { order: nextOrder++ } : {}),
            syncedAt: now,
            updatedAt: now,
        },
    });
    summary.updated += 1;
} else if (sameFields(card, fields)) {
    summary.unchanged += 1;
} else {
    // update como hoje
}
```

`newCardDocument` (`:245-274`) ganha `doneBySync` e usa a raia e o `movedAt` do `placement`. Card novo em
Concluído não consome posição da fila (`nextOrder` só avança para `tasks`).

`card.repository.ts:187-195` (`move`) e `orchestrator/decide.ts:192-206` (`planTriggerRun`): acrescentar
`doneBySync: false` ao objeto gravado.

`card.mapper.ts`: `"doneBySync"` em `PERSISTED_KEYS`; `doneBySync: record.doneBySync === true` em `toDTO`.

`github-sample-repositories.ts`: no índice, a linha
``| 7 | [`offline-mode`](features/offline-mode.md) | Offline mode |`` e o arquivo:

```md
---
id: offline-mode
title: Modo offline
status: deferred
---

# Modo offline

Adiada até o board ter uso fora da rede local.
```

Resposta da sync com o repositório de exemplo, depois da mudança (trecho):

```json
{
  "data": {
    "created": 6,
    "updated": 0,
    "orphaned": 0,
    "unchanged": 0,
    "cards": [
      { "slug": "search-cards", "lane": "tasks", "ready": true, "doneBySync": false },
      { "slug": "offline-mode", "lane": "tasks", "ready": false, "spec": { "status": "deferred" } },
      { "slug": "fork-cleanup", "lane": "done", "ready": false, "doneBySync": true, "spec": { "status": "done" } }
    ],
    "backlogSync": { "indexPath": "specs/BACKLOG.md", "specCount": 6 }
  }
}
```

Tabela `error.code` → status: sem códigos novos.

Forma do documento `card` (só o que muda):

```ts
{
  lane: "done",          // agora também gravado pela sync
  doneBySync: true,      // novo; ausente em documentos antigos = false
  movedAt: Timestamp,    // a sync grava ao mover
  movedByUserId: null,
}
```

### 10.4 Front

Árvore:

```
apps/app/
  app/styles.css                                   (+ tokens --spec-*)
  shared/lib/boardViewMode.ts                      (novo)
  lib/server/boardViewMode.ts                      (novo)
  app/[locale]/(authenticated)/(common)/(pages)/boards/
    (components)/SpecStatusBadge.tsx               (novo)
    (components)/notReadyGroups.ts                 (novo)
    (components)/BoardViewToggle.tsx               (novo)
    (components)/BoardListView.tsx                 (novo)
    (components)/useMovedCardMenuFocus.ts          (novo, extraído de BoardColumns)
    (components)/BoardColumns.tsx                  (usa o hook)
    (components)/BoardCardItem.tsx                 (selo "Entregue no repositório")
    (components)/NotReadyCards.tsx                 (grupos + selo)
    (components)/BoardBacklogEmpty.tsx             (selo + specStatusLabel na frase)
    (pages)/[id]/page.tsx                          (initialView)
    (pages)/[id]/loading.tsx                       (esqueleto por modo)
    (pages)/[id]/BoardClient.tsx                   (estado do modo, toggle, troca de vista)
    (pages)/[id]/cards/[slug]/CardDetailClient.tsx (selo + doneBySync)
```

`queryKeys`: sem mudança. Sem formulário.

`app/styles.css` (valores de partida; o `/test` mede o contraste e o `/develop` pode ajustar a luminosidade):

```css
:root {
    --spec-proposed: oklch(0.56 0.19 295);
    --spec-approved: oklch(0.55 0.18 255);
    --spec-in-progress: oklch(0.6 0.11 200);
    --spec-done: var(--success);
    --spec-deferred: var(--warning);
    --spec-rejected: var(--destructive);
    --spec-superseded: var(--muted-foreground);
}

.dark {
    --spec-proposed: oklch(0.72 0.15 295);
    --spec-approved: oklch(0.72 0.14 255);
    --spec-in-progress: oklch(0.75 0.11 200);
    --spec-done: oklch(0.72 0.14 160);
}

@theme inline {
    --color-spec-proposed: var(--spec-proposed);
    /* um por status */
}
```

`SpecStatusBadge.tsx`, esqueleto:

```tsx
const TONE_OF: Record<SpecStatus, { badge: string; dot: string }> = {
    proposed: { badge: "border-spec-proposed/40 bg-spec-proposed/15", dot: "bg-spec-proposed" },
    // um por status
};

export function specStatusLabel(status: string, boardsDictionary: BoardsDictionary): string {
    return isKnownSpecStatus(status) ? boardsDictionary.board.specStatus[status] : status;
}

export function SpecStatusBadge({ status, boardsDictionary }: Props) {
    if (!isKnownSpecStatus(status)) {
        return <Badge variant="secondary">{status}</Badge>;
    }
    const tone = TONE_OF[status];
    return (
        <Badge className={cn("text-foreground", tone.badge)} variant="outline">
            <span aria-hidden className={cn("size-1.5 rounded-full", tone.dot)} />
            {boardsDictionary.board.specStatus[status]}
        </Badge>
    );
}
```

`page.tsx`:

```tsx
const [initialView] = await Promise.all([resolvePreferredBoardView(), /* prefetches */]);
// ...
<BoardClient initialView={initialView} />
```

`BoardClient.tsx`, pseudo-diff:

```diff
-export function BoardClient() {
+export function BoardClient({ initialView }: { initialView: BoardViewMode }) {
+    const [view, setView] = useState(initialView);
+    const changeView = (next: BoardViewMode) => {
+        setView(next);
+        storeBoardViewMode(next);
+    };
 ...
-                        actions={headerActions(specDrafts.button, syncButton, hasCardOnBoard)}
+                        actions={headerActions(
+                            hasCardOnBoard ? <BoardViewToggle boardsDictionary={boardsDictionary} onChange={changeView} value={view} /> : null,
+                            specDrafts.button,
+                            syncButton,
+                            hasCardOnBoard
+                        )}
 ...
-                <BoardColumns ... />
+                {view === "list" ? <BoardListView ... /> : <BoardColumns ... />}
```

`NotReadyCards.tsx`, pseudo-diff:

```diff
-                <ul className="flex flex-col divide-y ...">
-                    {cards.map((card) => ( ... <Badge className="font-mono" variant="secondary">{card.spec.status}</Badge> ... ))}
-                </ul>
+                {groupNotReadyByStatus(cards).map((group) => (
+                    <section aria-labelledby={...} key={group.key}>
+                        <h3>{groupTitle(group.key)} <span>{group.cards.length}</span></h3>
+                        <ul ...>{group.cards.map((card) => (... <SpecStatusBadge status={card.spec.status} />))}</ul>
+                    </section>
+                ))}
```

Dentro do grupo "Spec removida" a linha mostra o selo `orphan` como hoje, e nos outros o `SpecStatusBadge`.

Chaves de i18n (`boards.ts`, dentro de `board`):

```ts
specStatus: {
    proposed: "Proposta",
    approved: "Aprovada",
    "in-progress": "Em andamento",
    done: "Concluída",
    deferred: "Adiada",
    rejected: "Rejeitada",
    superseded: "Substituída",
},
view: {
    label: "Modo de exibição do quadro",
    kanban: "Kanban",
    list: "Lista",
},
notReady: {
    // title, count: como hoje
    // hint: texto atual; só o valor de {readyStatus} passa a ser o rótulo traduzido
    groups: {
        other: "Outros status",
        orphan: "Spec removida",
    },
},
card: {
    // ...
    doneBySync: "Entregue no repositório",
},
```

E em `cardDetail`:

```ts
doneBySync: "A spec já estava entregue no repositório quando o backlog foi sincronizado. Nenhuma etapa rodou no board.",
```

`emptyBacklog.body` e `emptyBacklog.neverSyncedBody` também passam a receber `specStatusLabel(readyStatus)`.
Com o rótulo, "cria um card para cada spec {readyStatus}" viraria "cada spec Aprovada", então as duas chaves
mudam para "cada spec com o status {readyStatus}".

A contagem de cada grupo e de cada seção da lista reusa `board.columns.countOne`/`countOther` no `sr-only`,
como `BoardColumn.tsx:108-121`.

### 10.5 `kit/` e docs

`kit/.kanban/board.yml:12-15`:

```yaml
backlog:
  source: specs # specs | manual
  index: specs/BACKLOG.md
  readyStatus: approved
  # Spec com este status entra direto em Concluído na sincronização.
  # deliveredStatus: done
```

`docs/board/IMPORT.md:27`, nova linha depois de `readyStatus`:
`| backlog.deliveredStatus | done | Status da spec entregue: o card vai para Concluído na sincronização |`.

### 10.6 Ordem de implementação e commits

| # | commit | arquivos |
|---|--------|----------|
| 1 | `feat(kanban-contract): add delivered status and backlog placement rule` | `boardConfig.ts`, `boardLanes.ts`, `specStatus.ts`, `index.ts`, testes do pacote |
| 2 | `feat(sdk): flag cards the backlog sync put in done` | `types/board/card.ts` |
| 3 | `feat(api): move delivered specs to done on backlog sync` | `card-sync.ts`, `card.repository.ts`, `card.mapper.ts`, `decide.ts`, `fakeCardRepository.ts`, `cardSync.test.ts`, `cardMapper.test.ts`, `cardMove.test.ts`, `orchestratorDecide.test.ts`, fixtures, emulador novo |
| 4 | `test(api): add a deferred spec to the sample repository` | `github-sample-repositories.ts`, `boardCardsRoutes.test.ts`, `githubFakeClient.test.ts` se precisar |
| 5 | `feat(app): show translated spec status badges and group not ready cards` | `styles.css`, `SpecStatusBadge.tsx`, `notReadyGroups.ts`, `NotReadyCards.tsx`, `BoardBacklogEmpty.tsx`, `CardDetailClient.tsx`, `BoardCardItem.tsx`, testes |
| 6 | `feat(app): add a list view to the board, remembered per browser` | `boardViewMode.ts` (x2), `BoardViewToggle.tsx`, `BoardListView.tsx`, `useMovedCardMenuFocus.ts`, `BoardColumns.tsx`, `BoardClient.tsx`, `page.tsx`, `loading.tsx`, fixtures do app, testes |
| 7 | `feat(internationalization): add spec status, view mode and delivered card copy` | `boards.ts` |
| 8 | `docs: document the delivered status in board.yml` + `chore(kit): ...` | `docs/board/IMPORT.md`; `kit/.kanban/board.yml` em commit próprio |
| 9 | `docs(features): melhorar-a-organizacao-de-status` | `docs/features/melhorar-a-organizacao-de-status/` |

O commit 2 quebra o `typecheck` dos fixtures até o 3 e o 6. Se o `/review` quiser cada commit verde, as
fixtures entram no commit 2 (commit misto registrado na mensagem, como a política aceita).

### 10.7 Env e configuração

Nenhuma env nova. Repositórios importados não precisam mudar nada: o default `done` vale sem editar o
`board.yml`. Quem usa outro nome para entregue declara `backlog.deliveredStatus`.

## Riscos

- Neste repositório, o `BACKLOG.md` linka 15 specs entregues (`rg -c "docs/features/.*/spec.md"
  specs/BACKLOG.md`). Na primeira sync depois do deploy, as 15 entram em Concluído. No kanban a coluna fica
  longa; na lista começa recolhida. Corte por quantidade fica para depois.
- Uma pessoa que move de volta a Tarefas um card cuja spec ainda está `done` vê o card voltar para Concluído
  na próxima sync. É o que a spec pede ("o card que ainda está em Tarefas" vai para Concluído), mas pode
  surpreender.
- `readyStatus` igual a `deliveredStatus` num `board.yml` mal escrito: o card vai para Concluído e nunca fica
  pronto. O schema não recusa a combinação; validar exigiria uma regra nova em `boardConfigIssues` com copy
  própria, e não vale para um erro que o dono do repositório vê na primeira sync.
- `backlog-approval`: deve reusar `deliveredStatus`, `isSpecDelivered` e `SPEC_STATUSES`, e tirar do corte
  dela o "grupo de entregues recolhido" em "Não prontas", porque as entregues passam a ficar em Concluído. A
  regra de dependência dela ("conta como entregue quando o card tem o status de entregue") usa
  `isSpecDelivered(card.spec.status, config.backlog.deliveredStatus)`.
- As duas specs tocam `card-sync.ts` e `NotReadyCards.tsx` (`contends_on`). Quem entrar depois resolve o
  conflito em cima desta.
- O tom violeta/azul/ciano em `styles.css` é cor nova no produto. Se o `/test` medir contraste abaixo de
  4.5:1 em algum selo, o ajuste é de luminosidade no CSS, sem mexer em componente.

## Decisões tomadas sem você

| # | decisão | regra | produto? |
|---|---------|-------|----------|
| 1 | Campo novo `doneBySync` no card para saber que a sync o pôs em Concluído; zerado por `move` e pelo disparo de etapa. Derivar de `lastRun`/`pullRequest`/`movedByUserId` falha para card que voltou de uma PR fechada. | least_impact | não |
| 2 | Só card novo ou em Tarefas sem ciclo vai para Concluído. Card com `cycleId` fica: o ciclo é dono dele. | least_impact | não |
| 3 | Card entregue pela sync volta a Tarefas (fim da fila) quando o status deixa de ser o de entregue; o que veio do pipeline, do merge ou de uma pessoa nunca volta. | spec | sim |
| 4 | Card entregue pela sync cuja spec sai do índice fica em Concluído como órfão. O fluxo deste repositório arquiva a spec entregue e tira do índice. | least_impact | não |
| 5 | Mudança de raia da sync em transação que relê `lane`, execução viva e ciclo, para não arrastar um card disparado entre a leitura e a escrita. | repo_pattern | não |
| 6 | Preferência de modo só em cookie `x-board-view` lido no servidor (página e `loading.tsx`), sem `localStorage`: é a regra de `apps/app/CLAUDE.md` para estado de UI persistido e evita a piscada. | repo_pattern | não |
| 7 | Tons dos status como tokens `--spec-*` em `apps/app/app/styles.css`, reusando `success`, `warning`, `destructive` e `muted-foreground`; texto do selo sempre `foreground` sobre fundo tingido, ponto colorido decorativo. | repo_pattern | sim |
| 8 | Mapa de tons: Proposta violeta, Aprovada azul, Em andamento ciano, Concluída verde, Adiada âmbar, Rejeitada vermelho, Substituída ardósia, desconhecido neutro sem ponto. | least_impact | sim |
| 9 | Grupos de "Não prontas" seguem a ordem completa do ciclo de vida (`proposed, approved, in-progress, done, deferred, rejected, superseded`), depois "Outros status", depois "Spec removida"; grupo vazio não aparece. Contém a ordem da spec. | spec | não |
| 10 | Controle Kanban/Lista nas ações do cabeçalho, antes de "Nova spec", e só quando o board tem card. | least_impact | sim |
| 11 | Linha da lista: título, selo da spec, estado de execução e menu, como a spec lista. Sem os botões Rodar de novo/Parar/Aprovar e seguir; ficam no kanban e na página do card. Rascunho mostra o status do rascunho. | spec | sim |
| 12 | Rótulos: "Entregue no repositório" no card, "Outros status" e "Spec removida" nos grupos, "Kanban"/"Lista" no controle. | least_impact | sim |
| 13 | Spec `offline-mode` (`deferred`) no repositório de exemplo, para o `/test` ver o grupo Adiada; `SAMPLE_SPEC_COUNT` vai a 6. | least_impact | não |
| 14 | O schema não recusa `readyStatus` igual a `deliveredStatus`; o entregue vence. | least_impact | não |
| 15 | O efeito de foco após mover sai de `BoardColumns` para um hook usado pelos dois modos, em vez de duplicar. | repo_pattern | não |

## Perguntas em aberto

Nenhuma que bloqueie. As decisões marcadas com produto na tabela acima ficam para revisão em "Para revisar".
