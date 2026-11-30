# Plano: "Não prontas" vira coluna do board

Spec de origem: [`specs/features/melhoras-na-visualizacao-do-board.md`](../../../../specs/features/melhoras-na-visualizacao-do-board.md).
O card veio do board dentro de um ciclo, então `proposed` vale como `approved`. O problema, o corte de MVP, o
"Fora do corte" e as quatro decisões respondidas na spec são decisão de produto e não foram reabertos aqui.
Este plano parte de `feat/melhoras-na-visualizacao-do-board` em `83a7d1d`.

## Etapa 1: análise

### 1. Contexto

"Não prontas" é hoje uma seção recolhida depois de todas as colunas
(`BoardClient.tsx:179-189`, `NotReadyCards.tsx:125`). As colunas do kanban crescem com o número de cards,
sem altura máxima (`BoardColumns.tsx:199`, `BoardColumn.tsx:83`), então com Tarefas ou Concluído cheios a
seção só aparece rolando até o fim da página, e nem a contagem fica à vista.

Objetivo, na ordem da spec:

1. Coluna "Não prontas" entre Rascunhos e Tarefas no kanban, com título e contagem no topo como as outras.
2. A seção recolhida embaixo do board deixa de existir.
3. Dentro da coluna, os grupos por motivo continuam na ordem atual (`notReadyGroups.ts:4-11`), com
   Entregues recolhido.
4. Cada card da coluna mostra título, selo do status, motivo do bloqueio e o botão Aprovar quando cabe.
   Aprovar põe o card no fim de Tarefas, como hoje.
5. Ninguém arrasta card para dentro ou para fora da coluna, e nenhum menu oferece mover para ela ou
   reordenar dentro dela.
6. Sem card não pronto, a coluna não aparece.
7. No modo lista, uma seção "Não prontas" na mesma posição, aberta, com os mesmos grupos.
8. A página do card continua mostrando "Não prontas" como coluna do card não pronto.
9. No kanban, toda coluna tem altura máxima e rola por dentro.

Fora do escopo (da spec): raia nova no contrato, recolher a coluna inteira e lembrar a escolha, filtro ou
busca na coluna, mudar o painel do board vazio.

Corte de MVP: o da spec, inteiro. É uma fatia só de tela: uma coluna derivada em `groupCardsByColumn`, o
mesmo caminho da `RemovedStageColumn` (`groupCardsByColumn.ts:8-14`), e uma regra de altura no
`BoardColumn`.

Apps impactados: só `apps/app` e `packages/internationalization`, mais uma linha em `docs/board/SCREENS.md`.
Conferido:

| Camada | Impacto | Evidência |
|--------|---------|-----------|
| `packages/kanban-contract` | Nenhum | `boardColumns` (`boardLanes.ts:27`) e `isCardReady` (`boardLanes.ts:50`) ficam como estão; a coluna nova não entra no contrato |
| `packages/sdk` | Nenhum | O `CardDTO` já traz `lane`, `ready`, `blockers`, `orphan` e `spec.status`; `MoveCardRequest` continua `{ lane: "tasks" } \| { lane: "done" }` (`packages/sdk/src/types/board/card.ts:141`) |
| `apps/api` | Nenhum | Mover card não pronto continua barrado com `409 CARD_NOT_READY` (`card-move.ts:35`, `orchestrator/decide.ts:86`); aprovar segue pela rota existente (`useSpecDraftCrud.tsx:61-70`) |
| `apps/app` | Coluna derivada, coluna no kanban e seção no modo lista, fim da seção de baixo, altura máxima com rolagem | ver §5 |
| `packages/internationalization` | Uma chave nova de subtítulo, uma de contagem no singular e a remoção do `hint` longo | ver §6 |

Papel no board: nada muda. Todo papel vê a coluna; Aprovar aparece para quem pode priorizar
(`canPrioritizeCards`, `BoardClient.tsx:236`), igual à seção de hoje (`BoardClient.tsx:184`). A API continua
sendo a barreira real (regra de ouro 4).

Dependências externas e env: nenhuma.

### 1.1 Fontes lidas

- A spec inteira, incluindo "Decisões" (respondidas em 2026-11-29).
- Código citado pela spec: `groupCardsByColumn.ts`, `BoardClient.tsx`, `NotReadyCards.tsx`,
  `notReadyGroups.ts`, `BoardColumns.tsx`, `BoardColumn.tsx`, `BoardListView.tsx`,
  `CardDetailClient.tsx:77-87`, `BoardBacklogEmpty.tsx`, `boardLanes.ts`; e também `CardMoveMenu.tsx`,
  `boardColumnTitle.ts`, `emptyHintOf.ts`, `BoardCardItem.tsx`, `BacklogApproveButton.tsx`,
  `useMovedCardMenuFocus.ts`, `Container.tsx`, `Navbar.tsx`.
- Bloco `board.notReady` e `board.columns` de
  `packages/internationalization/translations/apps/app/pages/common/boards.ts:146-190`.
- `docs/design/README.md`, `docs/board/SCREENS.md` e `docs/design/screens/Main.dc.html`: o desenho do Quadro
  não tem "Não prontas" nem altura máxima de coluna, então vale a spec (regra do próprio README, "Quando a
  tela não fecha com o código").
- Features anteriores da área: `docs/features/melhorar-a-organizacao-de-status/` e
  `docs/features/backlog-approval/` (formato do plano e roteiro de QA com o GitHub fake).
- Testes afetados: `groupCardsByColumn.test.ts`, `notReadyCards.test.tsx`, `boardColumnsMove.test.tsx`,
  `boardListView.test.tsx`. `notReadyGroups.test.ts` não muda. A suíte Playwright (`apps/e2e/tests/`) não
  cobre o board.

Referências não lidas: o canvas privado do Claude Design. A cópia em `docs/design/screens/` foi lida.

### 2. Dados (Firestore)

N/A. Nenhum campo, coleção, consulta ou índice novo. A coluna é derivada de `lane === "tasks"` e
`ready === false`, que já existem em todo card.

### 3. Contrato `@repo/sdk`

N/A. Nenhum tipo ou action muda.

### 4. API (`apps/api`)

N/A. Nenhuma rota, guard ou `error.code` novo.

### 5. Front-end (`apps/app`)

#### 5.1 Como o arraste funciona hoje

- Arrastar usa o drag and drop nativo do navegador, sem biblioteca (`BoardColumns.tsx:130-134`). O card é
  `draggable` quando a pessoa pode priorizar, não há execução viva e o card não está em Rascunhos
  (`BoardColumns.tsx:75`).
- A coluna (`section` do `BoardColumn`) é a zona de soltar. Ela só chama `preventDefault` no `dragover`
  quando `canDropOn` permite (`BoardColumns.tsx:190-195`, `225-232`), e `canDropOn` exige
  `moveTargetOf(column) !== null`. Coluna com alvo `null` recusa o arraste sem código extra; é assim que
  Rascunhos e a etapa removida recusam hoje (`groupCardsByColumn.ts:116-124`).
- Soltar em qualquer ponto da coluna Tarefas que não seja um card manda o card para o fim da fila
  (`dropOn(grouped, null)` → `tasksQueue.length - 1`, `BoardColumns.tsx:176-178`). Soltar sobre um card
  usa o índice dele (`BoardColumns.tsx:255`).
- O menu "⋯" (`CardMoveMenu`) monta os destinos percorrendo as colunas e pulando as de alvo `null`
  (`CardMoveMenu.tsx:80-88`); reordenar só aparece para card com `queue`, que é só o de Tarefas
  (`BoardColumns.tsx:85`, `BoardListView.tsx:135-139`).

Consequência para o plano: uma coluna cujo `moveTargetOf` devolve `null` e cujos cards não são renderizados
com `ColumnCard` já fica fora de todo arraste e de todo menu.

#### 5.2 Coluna derivada em `groupCardsByColumn`

Tipo novo ao lado da `RemovedStageColumn`:

```ts
export type NotReadyColumn = { id: "not-ready"; lane: "notReady" };
export type BoardScreenColumn = BoardColumn | RemovedStageColumn | NotReadyColumn;
```

O `lane` recebe um valor que não é `CardLane` de propósito. Com `lane: "tasks"` e uma flag (o formato da
`RemovedStageColumn`), todos os testes `column.lane === "tasks"` pegariam a coluna nova, e ela vem antes de
Tarefas: `tasksQueue` (`BoardColumns.tsx:150`, `BoardListView.tsx:250`) acharia a coluna errada, e
`isTasks` (`BoardColumns.tsx:73`, `BoardListView.tsx:97`) daria número de posição e menu de reordenar.
Com um valor próprio, o TypeScript obriga a tratar a coluna nos três lugares que indexam pelo `lane`:
`boardColumnTitle` (o `return column.title` final não compila), `ColumnSubtitle` (`hintOf[column.lane]`,
`BoardColumn.tsx:50-57`) e `moveTargetOf` (`{ lane: column.lane }` não cabe em `MoveCardRequest`).
`isCardInColumn` devolve `false` para todo card nela, porque nenhum card tem `lane === "notReady"`.

`groupCardsByColumn` põe a coluna logo depois de Rascunhos, só quando há card não pronto, com os cards em
`byOrder`. O campo `notReady` do `GroupedBoard` continua, porque o `BoardBacklogEmpty` usa
(`BoardClient.tsx:123`).

Helpers novos no mesmo arquivo:

- `isNotReadyColumn(column)`: type guard, no molde de `isRemovedStage`.
- `hasCardOnBoard(grouped)`: `true` quando alguma coluna que não seja "Não prontas" tem card. Substitui as
  duas contas iguais de hoje (`BoardClient.tsx:92-94` e `347-348`). Ignorar a coluna nova mantém o painel do
  board vazio, a alternância Kanban/Lista e o botão Sincronizar do cabeçalho como estão.

`CardDetailClient.columnTitleOf` (`CardDetailClient.tsx:77-87`) não muda: com a coluna derivada, o
`groupCardsByColumn([card])` de um card não pronto devolve a coluna "Não prontas" com o card, e
`boardColumnTitle` passa a responder "Não prontas" para ela. O fallback continua lá e deixa de ser usado.

#### 5.3 Kanban

- `BoardColumns` ganha a prop `notReady: NotReadyActions` (`backlog`, `canApprove`, `approvingSlug`,
  `onApprove`), a mesma que a seção recebe hoje (`BoardClient.tsx:180-188`). Para a coluna "Não prontas" os
  filhos do `BoardColumn` são `<NotReadyCards cards={cards} … />` em vez da lista de `ColumnCard`. Nenhum card
  dali é `draggable` e nenhum tem menu.
- `BoardColumn`:
  - o corpo deixa de ser sempre `ol`/`ul`: para "Não prontas" é uma `div`, porque o conteúdo são grupos
    (seções com `h3` e listas). Um helper `columnBodyTag(column)` escolhe a tag, sem ternário aninhado
    (Biome);
  - subtítulo da coluna nova: `columns.notReadyHint`;
  - altura máxima e rolagem a partir de `md` (§5.5).
- O título da coluna é `h2` (como as outras) e cada grupo fica num `h3`, o que mantém a hierarquia de
  títulos.

#### 5.4 Modo lista

- `BoardListView` recebe a mesma prop `notReady`. Para a coluna nova, o `ListSection` usa o mesmo cabeçalho
  recolhível (título, contagem e sr-only), aberto por padrão (`defaultOpen={column.lane !== "done"}`,
  `BoardListView.tsx:175`, já dá `true`), e o corpo é `<NotReadyCards … />` em vez das `ListCardRow`.
- A ordem das seções segue `grouped.columns`, então "Não prontas" fica entre Rascunhos e Tarefas sem
  código extra.

#### 5.5 Altura máxima e rolagem

- Só a partir de `md`, quando as colunas ficam lado a lado (`BoardColumns.tsx:199`). No celular as colunas
  continuam empilhadas e sem altura máxima: rolagem dentro de rolagem prende o dedo, e lá mover é pelo menu.
- `section` da coluna: `md:max-h-[max(24rem,calc(100dvh-18rem))]`. O desconto de 18rem cobre a barra do
  app (`h-16`, `Navbar.tsx:24`), o `Header` (`h-16`), a navegação do board, o `PageHeader` e os espaçamentos
  do `Container`. O piso de 24rem evita coluna minúscula em tela baixa. O valor vai numa constante no
  `BoardColumn`, para o `/test` ajustar num lugar só.
- `header` da coluna: `shrink-0`. Corpo: `md:min-h-0 md:flex-1 md:overflow-y-auto` e `md:p-0.5`, para o
  anel de foco do menu "⋯" e do botão Aprovar não ser cortado pela borda da área de rolagem.
- O estado vazio (`count === 0`) não muda.

Arraste com coluna cheia: o drag and drop nativo rola a área sob o ponteiro quando ele chega perto da borda,
e a roda do mouse também funciona durante o arraste no Chromium e no Firefox. Não entra código de
auto-rolagem. Dois caminhos não dependem disso: soltar em qualquer ponto da coluna Tarefas (o cabeçalho
inclusive) manda o card para o fim da fila (§5.1), e o menu tem "Mover para baixo". Se o `/test` medir que
a auto-rolagem nativa não acontece no Chromium, o achado volta como retrabalho com um `onDragOver` que rola o
corpo quando o ponteiro está a menos de 40px da borda (ver "Riscos").

Foco: `useMovedCardMenuFocus` chama `focus()` no botão do menu (`useMovedCardMenuFocus.ts:40`), e o
navegador rola a área da coluna até ele. Nada a mudar.

#### 5.6 `NotReadyCards`

O arquivo e o nome ficam. O componente perde o `Collapsible` de fora e o parágrafo de dica
(`NotReadyCards.tsx:125-150`) e passa a devolver só os grupos, numa `div` com `flex flex-col gap-4`. O grupo
Entregues continua num `Collapsible` fechado (`NotReadyCards.tsx:152-176`). A linha (`NotReadyRow`) mantém o
layout atual: `flex-wrap` com `justify-between` põe tudo numa linha no modo lista e quebra em duas ou três
na coluna de 18rem. Não há variante por modo.

A contagem do grupo passa a ter singular: "1 spec" em vez de "1 specs", defeito registrado no relatório de
teste de `backlog-approval` e fixado hoje em `notReadyCards.test.tsx:137`.

O tipo `NotReadyActions = Omit<NotReadyCardsProps, "cards" | "boardsDictionary" | "cardHref">` é exportado
daqui e usado por `BoardColumns`, `BoardListView` e `BoardClient`.

#### 5.7 `BoardClient`

- Apaga o bloco `NotReadyCards` depois da `section` (`BoardClient.tsx:179-189`) e o import.
- Passa `notReady={{ backlog: board.config.backlog, canApprove: canPrioritize, approvingSlug, onApprove: onApproveSpec }}`
  para `BoardColumns` e `BoardListView`.
- Troca as duas contas de `hasCardOnBoard` pelo helper.

A coluna aparece também quando o board não tem card pronto: o painel `BoardBacklogEmpty` continua em cima,
sem mudança, e a coluna embaixo traz o botão Aprovar que o painel não tem. Hoje, nesse caso, a seção some
(`BoardClient.tsx:179`, condição `hasCardOnBoard`).

#### 5.8 Estados

| Estado | Kanban | Lista |
|--------|--------|-------|
| Sem card não pronto | Coluna não existe | Seção não existe |
| Só não prontas (board sem card pronto) | Painel do board vazio em cima e a coluna entre Rascunhos e Tarefas | Alternância escondida, como hoje |
| Aprovando | Botão com `loading` na linha (`BacklogApproveButton.tsx:59`) | Igual |
| Coluna com mais cards que a altura | Cabeçalho fixo, corpo rola | N/A |
| Celular | Colunas empilhadas, "Não prontas" em segundo, sem rolagem interna | Igual ao desktop |
| Viewer | Vê grupos e motivos, sem Aprovar | Igual |

### 6. i18n (pt-br)

Em `packages/internationalization/translations/apps/app/pages/common/boards.ts`:

- `board.columns.notReadyHint`: "Specs fora da fila de Tarefas". O `hint` longo tem cerca de 130 caracteres
  e ocuparia três linhas num cabeçalho em que os outros subtítulos ocupam uma (`tasksHint`, linha 151).
- `board.notReady.countOne`: "1 spec".
- Remove `board.notReady.hint`: o único uso é o parágrafo que sai de `NotReadyCards.tsx:143-150`.
- O título da coluna reusa `board.notReady.title` ("Não prontas"), que a página do card já usa.

Nenhum `error.code` novo, nenhuma entrada em `apiErrors`.

### 7. Autorização e segurança

Nada muda no servidor. Arrastar e o menu deixam de oferecer a coluna, e a API continua recusando mover card
não pronto com `409 CARD_NOT_READY` (`card-move.ts:35`). Aprovar continua passando pela rota existente, que
valida papel e bloqueio.

### 7.1 Testes

Todos unitários no `apps/app` (Vitest + jsdom). Nenhum precisa de emulador. Rolagem e altura não são
observáveis no jsdom e ficam com o `/test`.

| Arquivo | Nível | O que prova |
|---------|-------|-------------|
| `groupCardsByColumn.test.ts` | helper puro | Coluna `not-ready` entre `drafts` e `tasks`, com os cards em `order`; ausente sem card não pronto (o primeiro caso existente continua igual); `moveTargetOf` dela é `null`; `hasCardOnBoard` é `false` quando só há não prontas e `true` com um card pronto; `boardColumnTitle` dela é "Não prontas". O caso "keeps cards that are not ready out of the columns" passa a conferir a coluna nova e `grouped.notReady` |
| `notReadyCards.test.tsx` | componente | Sem o clique de abrir (a seção não é mais recolhida); "1 spec" no grupo Entregues; os casos de Aprovar, botão desabilitado e sem permissão continuam |
| `boardColumnsMove.test.tsx` | componente | Títulos `h2` na ordem Rascunhos, Não prontas, Tarefas, …; card não pronto sem `draggable` e sem "Ações de"; `dragOver` de um card de Tarefas sobre "Não prontas" não marca a coluna e o `drop` não chama `onMove` nem `onReorder`; o menu de um card de etapa não lista "Mover para Não prontas"; Aprovar chama `onApprove`; sem card não pronto, nenhum título "Não prontas". O `draw` passa a receber `notReady` |
| `boardListView.test.tsx` | componente | Seção "Não prontas" entre Rascunhos e Tarefas, aberta (`aria-expanded="true"`), com o título do grupo visível e sem menu nas linhas. O `draw` passa a receber `notReady` |

Comandos: `pnpm --filter app test`, `pnpm --filter app typecheck`, `pnpm check`.

### 8. O que o `/test` vai percorrer

Ambiente: `pnpm emulators` + `pnpm seed` + `pnpm dev` com o GitHub fake, board do `sample-app`
(`apps/api/(shared)/lib/github/github-sample-repositories.ts`), usuário owner do seed. Sincronizar uma vez.
O fake tem 3 specs `approved` e 7 fora da fila (`proposed`, `deferred`, `done` e frontmatter quebrado),
então a coluna nasce com grupos. Para encher Tarefas, aprove pela coluna as `proposed` sem bloqueio e use a
janela de 1280×600: o piso de 24rem fica abaixo da altura de seis cards.

| # | Fluxo | Resultado esperado |
|---|-------|--------------------|
| T1 | Abrir o board no kanban (1280×800) | "Não prontas" entre Rascunhos e Tarefas, com título, contagem e "Specs fora da fila de Tarefas"; grupos na ordem Aguardando aprovação, Dependências não entregues, Frontmatter inválido, Status fora do fluxo, Fora do índice, Entregues (este fechado, com "1 spec"); nada de "Não prontas" embaixo das colunas |
| T2 | Aprovar `slack-alerts` pela coluna | Some da coluna, a contagem cai em 1, aparece por último em Tarefas |
| T3 | Tentar arrastar uma linha de "Não prontas" | Não arrasta (sem `draggable`) |
| T4 | Arrastar um card de Tarefas sobre "Não prontas" | Sem destaque de destino; soltar não move nada |
| T5 | Abrir o "⋯" de um card de Tarefas e de um de etapa | Nenhuma opção "Mover para Não prontas"; as linhas de "Não prontas" não têm "⋯" |
| T6 | Tarefas cheia (1280×600) | Cabeçalho de todas as colunas visível; o corpo de Tarefas rola por dentro; a página não cresce com os cards |
| T7 | Com Tarefas rolada até o topo, arrastar o primeiro card até o fim da fila | Funciona soltando no cabeçalho ou na área vazia da coluna; anotar se a auto-rolagem nativa aconteceu ao chegar na borda de baixo |
| T8 | Arrastar de Tarefas rolada para Análise | Abre o diálogo de disparo, como hoje |
| T9 | Navegar por Tab dentro de uma coluna cheia | O foco entra na área de rolagem e ela rola até o elemento; o anel de foco do "⋯" e de Aprovar não aparece cortado |
| T10 | Modo lista | Seção "Não prontas" entre Rascunhos e Tarefas, aberta, com os mesmos grupos; Aprovar funciona |
| T11 | Página de um card não pronto | Campo Coluna com "Não prontas" |
| T12 | Viewer do seed (`SAMPLE_COLLABORATOR_ROLES`) | Vê a coluna e os motivos, sem Aprovar |

Combinações: T1, T6 e T10 em light e dark; T1 e T10 em 375px (colunas empilhadas, "Não prontas" em segundo,
sem rolagem interna, Aprovar alcançável). Contraste do subtítulo e da contagem nos dois temas.

Cobertos por unitário, sem precisar de estado no fake: coluna ausente quando não há card não pronto (o fake
sempre tem specs bloqueadas) e coluna junto do painel do board vazio (o fake tem specs `approved`).

### 9. Critérios de aceite (resumo; o `/test` escreve no formato 9.1)

1. "Não prontas" é coluna do kanban entre Rascunhos e Tarefas, com título, contagem e subtítulo.
2. Não existe mais seção "Não prontas" embaixo do board, em nenhum modo.
3. Grupos na ordem de `NOT_READY_GROUPS`, grupo vazio ausente, Entregues fechado com contagem.
4. Cada linha mostra título (link para o card), selo de status ou "Fora do índice", motivo e Aprovar quando
   a spec é aprovável e a pessoa pode priorizar; desabilitado com `aria-describedby` no motivo quando há
   bloqueio.
5. Aprovar tira o card da coluna, reduz a contagem e põe o card no fim de Tarefas; duplo clique não dispara
   duas vezes (o botão fica em `loading`).
6. Nenhum arraste entra ou sai da coluna; nenhum menu oferece mover para ela; as linhas dela não têm menu.
7. Sem card não pronto, a coluna e a seção da lista não aparecem.
8. Com o board sem card pronto, o painel do board vazio continua igual e a coluna aparece embaixo.
9. Modo lista: seção na mesma posição, aberta, com os mesmos grupos e Aprovar.
10. Página do card não pronto mostra "Não prontas" em Coluna.
11. A partir de `md`, toda coluna tem altura máxima e rola por dentro, com o cabeçalho fixo; arrastar para o
    fim de Tarefas cheia funciona.
12. No celular as colunas ficam empilhadas, sem rolagem interna.
13. Light, dark e 375px sem texto cortado nem contraste abaixo de 4,5:1.

## Etapa 2: blueprint técnico

### 10.1 Contrato, SDK, API, persistência

N/A (§2 a §4).

### 10.2 Front: arquivos

```
apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/
  (components)/groupCardsByColumn.ts   alterar: NotReadyColumn, isNotReadyColumn, hasCardOnBoard, moveTargetOf
  (components)/boardColumnTitle.ts     alterar: título da coluna nova
  (components)/BoardColumn.tsx         alterar: subtítulo, tag do corpo, altura máxima e rolagem
  (components)/BoardColumns.tsx        alterar: prop notReady, corpo da coluna nova
  (components)/BoardListView.tsx       alterar: prop notReady, corpo da seção nova
  (components)/NotReadyCards.tsx       alterar: só os grupos, NotReadyActions, contagem no singular
  (pages)/[id]/BoardClient.tsx         alterar: tira a seção de baixo, passa notReady, usa hasCardOnBoard
apps/app/__tests__/
  groupCardsByColumn.test.ts           alterar
  notReadyCards.test.tsx               alterar
  boardColumnsMove.test.tsx            alterar
  boardListView.test.tsx               alterar
packages/internationalization/translations/apps/app/pages/common/boards.ts   alterar
docs/board/SCREENS.md                                                        alterar
```

Sem rota, hook, `queryKey`, formulário ou `loading.tsx` novo. `CardDetailClient.tsx`, `CardMoveMenu.tsx`,
`emptyHintOf.ts` e `BoardBacklogEmpty.tsx` não mudam: `emptyHintOf` cai no ramo final para a coluna nova,
mas ela nunca está vazia na tela.

### 10.3 Pseudo-diffs

`groupCardsByColumn.ts`

```ts
+/** Tasks cards whose spec is not ready yet: a column only the screen has, which nobody drops into. */
+export type NotReadyColumn = { id: "not-ready"; lane: "notReady" };
-export type BoardScreenColumn = BoardColumn | RemovedStageColumn;
+export type BoardScreenColumn = BoardColumn | RemovedStageColumn | NotReadyColumn;

+export const isNotReadyColumn = (column: BoardScreenColumn): column is NotReadyColumn =>
+    column.lane === "notReady";

 export function groupCardsByColumn(cards, config): GroupedBoard {
     …
+    const notReady = cards
+        .filter((card) => card.lane === "tasks" && !card.ready)
+        .sort(byOrder);
     const cardsOf = (column: BoardScreenColumn): CardDTO[] => {
+        if (isNotReadyColumn(column)) {
+            return notReady;
+        }
         …
     };
-    const done = columns.at(-1) as BoardColumn;
-    const ordered: BoardScreenColumn[] = [
-        ...columns.slice(0, -1),
+    const [drafts, ...rest] = columns;   // drafts sempre vem primeiro em boardColumns
+    const done = rest.at(-1) as BoardColumn;
+    const ordered: BoardScreenColumn[] = [
+        drafts,
+        ...(notReady.length > 0 ? [{ id: "not-ready", lane: "notReady" } as const] : []),
+        ...rest.slice(0, -1),
         ...removedStages.map(…),
         done,
     ];
     return {
         columns: ordered.map((column) => ({ column, cards: cardsOf(column) })),
-        notReady: cards.filter(…).sort(byOrder),
+        notReady,
     };
 }

+/** Whether a column other than "Não prontas" has a card; the empty board panel shows otherwise. */
+export const hasCardOnBoard = (grouped: GroupedBoard): boolean =>
+    grouped.columns.some(({ column, cards }) => !isNotReadyColumn(column) && cards.length > 0);

 export function moveTargetOf(column: BoardScreenColumn): ColumnTarget | null {
-    if (isRemovedStage(column) || column.lane === "drafts") {
+    if (isRemovedStage(column) || isNotReadyColumn(column) || column.lane === "drafts") {
         return null;
     }
```

O desenvolvedor escolhe a forma de separar Rascunhos (desestruturar ou `slice`), desde que o resultado seja
Rascunhos, "Não prontas" (se houver), Tarefas, etapas, etapas removidas, Concluído. Atualize o JSDoc de
`moveTargetOf` para citar a coluna nova.

`boardColumnTitle.ts`

```ts
     if (isRemovedStage(column)) {
         return columnsCopy.removedStage;
     }
+    if (isNotReadyColumn(column)) {
+        return boardsDictionary.board.notReady.title;
+    }
```

`BoardColumn.tsx`

```tsx
+const COLUMN_MAX_HEIGHT = "md:max-h-[max(24rem,calc(100dvh-18rem))]";
+
+function columnBodyTag(column: BoardScreenColumn): "div" | "ol" | "ul" {
+    if (isNotReadyColumn(column)) return "div";
+    return column.lane === "tasks" ? "ol" : "ul";
+}

     const hintOf = {
         drafts: columnsCopy.draftsHint,
         tasks: columnsCopy.tasksHint,
         done: columnsCopy.doneHint,
+        notReady: columnsCopy.notReadyHint,
     } as const;

-    const ListTag = column.lane === "tasks" ? "ol" : "ul";
+    const BodyTag = columnBodyTag(column);
     <section className={cn(
-        "flex min-w-0 flex-col gap-3 rounded-xl p-1 md:w-72 md:shrink-0",
+        "flex min-w-0 flex-col gap-3 rounded-xl p-1 md:w-72 md:shrink-0",
+        COLUMN_MAX_HEIGHT,
         isDropTarget && "bg-accent ring-2 ring-primary")}>
-        <header className="relative flex flex-col gap-0.5 border-border border-b px-1 pb-2">
+        <header className="relative flex shrink-0 flex-col gap-0.5 border-border border-b px-1 pb-2">
         …
-        <ListTag className="flex flex-col gap-2">{children}</ListTag>
+        <BodyTag className="flex flex-col gap-2 md:min-h-0 md:flex-1 md:overflow-y-auto md:p-0.5">
+            {children}
+        </BodyTag>
```

`BoardColumns.tsx`

```tsx
 type BoardColumnsProps = {
     …
+    notReady: NotReadyActions;
 };

                     >
-                        {cards.map((card, index) => (
-                            <ColumnCard … />
-                        ))}
+                        {isNotReadyColumn(column) ? (
+                            <NotReadyCards
+                                boardsDictionary={boardsDictionary}
+                                cardHref={cardHref}
+                                cards={cards}
+                                {...notReady}
+                            />
+                        ) : (
+                            cards.map((card, index) => <ColumnCard … />)
+                        )}
                     </BoardColumn>
```

Se o `map` do `BoardColumns` passar do limite de complexidade do Biome, extraia o corpo para um
`ColumnBody` no mesmo arquivo.

`BoardListView.tsx`

```tsx
 function ListSection({ grouped, …, notReady }) {
     …
                 <CollapsibleContent>
-                    {count === 0 ? (…) : (<ListTag …>{rows}</ListTag>)}
+                    {isNotReadyColumn(column) ? (
+                        <NotReadyCards boardsDictionary={boardsDictionary} cardHref={cardHref} cards={cards} {...notReady} />
+                    ) : count === 0 ? (…) : (<ListTag …>{rows}</ListTag>)}
```

Sem ternário aninhado no código final: extraia um `SectionBody` com retornos antecipados.

`NotReadyCards.tsx`

```tsx
+export type NotReadyActions = Omit<NotReadyCardsProps, "cards" | "boardsDictionary" | "cardHref">;

 function GroupTitle({ boardsDictionary, group }) {
+    const count = group.cards.length;
     …
-                {fillMessage(notReadyCopy.count, { count: group.cards.length })}
+                {count === 1 ? notReadyCopy.countOne : fillMessage(notReadyCopy.count, { count })}
 }

 export function NotReadyCards({ cards, backlog, boardsDictionary, ...row }: NotReadyCardsProps) {
-    const notReadyCopy = boardsDictionary.board.notReady;
     const groups = groupNotReadyCards(cards, backlog);
     const rowProps = { backlog, boardsDictionary, ...row };
-    return (
-        <Collapsible className="flex flex-col gap-3">
-            <CollapsibleTrigger …>{title}{count}<ChevronDownIcon /></CollapsibleTrigger>
-            <CollapsibleContent className="flex flex-col gap-4">
-                <p …>{hint}</p>
-                {groups.map(…)}
-            </CollapsibleContent>
-        </Collapsible>
-    );
+    return <div className="flex flex-col gap-4">{groups.map(…)}</div>;
 }
```

`specStatusLabel` deixa de ser importado aqui se não sobrar outro uso no arquivo.

`BoardClient.tsx`

```tsx
-import { NotReadyCards } from "../../(components)/NotReadyCards";
+import type { NotReadyActions } from "../../(components)/NotReadyCards";
+import { hasCardOnBoard as boardHasCard, … } from "../../(components)/groupCardsByColumn";

 function BoardScreen({ … }) {
-    const hasCardOnBoard = grouped.columns.some((column) => column.cards.length > 0);
+    const hasCardOnBoard = boardHasCard(grouped);
+    const notReady: NotReadyActions = {
+        backlog: board.config.backlog,
+        canApprove: canPrioritize,
+        approvingSlug,
+        onApprove: onApproveSpec,
+    };
     …
-                    <BoardListView … />
+                    <BoardListView … notReady={notReady} />
     …
-                    <BoardColumns … />
+                    <BoardColumns … notReady={notReady} />
             </section>
-            {hasCardOnBoard && grouped.notReady.length > 0 ? (<NotReadyCards … />) : null}
         </div>

 export function BoardClient(…) {
-    const hasCardOnBoard = grouped?.columns.some((column) => column.cards.length > 0) ?? false;
+    const hasCardOnBoard = grouped ? boardHasCard(grouped) : false;
```

O alias evita sombrear a variável local `hasCardOnBoard`; o desenvolvedor pode preferir renomear a variável.

### 10.4 i18n

```ts
 columns: {
     …
     tasksHint: "Specs aprovadas, na ordem do board",
+    notReadyHint: "Specs fora da fila de Tarefas",
     …
 },
 notReady: {
     title: "Não prontas",
+    countOne: "1 spec",
     count: "{count} specs",
-    hint: "Specs do backlog fora da fila de Tarefas. Uma spec {approvableStatus} sem bloqueio pode ser aprovada aqui e entra no fim da fila.",
     groups: { … },
     approve: "Aprovar",
     approveAria: "Aprovar {title}",
 },
```

### 10.5 Docs

`docs/board/SCREENS.md`, linha do Quadro (seção 2): acrescentar "coluna Não prontas e altura das colunas de
`melhoras-na-visualizacao-do-board`". `docs/board/IMPORT.md:12` continua correto ("aparecem em 'Não
prontas'") e não muda.

### 10.6 Ordem de implementação e commits

Branch: `feat/melhoras-na-visualizacao-do-board` (do board; não renomear). Ordem do
[`git-commits.md`](../../../../.claude/rules/git-commits.md), um commit por pacote:

1. `feat(app): derive the not-ready column from the board cards`: `groupCardsByColumn.ts`,
   `boardColumnTitle.ts` e `groupCardsByColumn.test.ts`.
2. `feat(app): show not-ready specs as a board column with scrolling columns`: `NotReadyCards.tsx`,
   `BoardColumn.tsx`, `BoardColumns.tsx`, `BoardListView.tsx`, `BoardClient.tsx` e os três testes de
   componente.
3. `feat(internationalization): add the not-ready column copy`: `boards.ts`.
4. `docs(board): map the not-ready column on the board screen`: `SCREENS.md`.
5. `docs(features): melhoras-na-visualizacao-do-board`: o histórico da feature.

Os commits 1 e 2 usam chaves que só existem depois do 3, então `typecheck` só fecha no fim da série. É o
mesmo arranjo da ordem padrão (app antes de i18n) usada nas features anteriores.

### 10.7 Env e configuração

Nenhuma.

## Riscos

- **Auto-rolagem nativa.** O `/test` roda no Chromium do `agent-browser`, e arraste sintético por CDP pode
  não disparar a auto-rolagem que um mouse real dispara. T7 aceita soltar no cabeçalho ou na área vazia
  (fim da fila) como prova de que o fim de Tarefas é alcançável. Se nem isso funcionar, a correção é um
  `onDragOver` no corpo da coluna que soma `scrollTop` perto das bordas.
- **Altura fixa por cálculo.** O desconto de 18rem é estimado a partir dos componentes do cabeçalho. Avisos
  acima das colunas (sem executor, arquivos ignorados pelo sync, painel do board vazio) empurram as colunas
  para baixo, e aí o fim delas pode passar da tela no carregamento. O cabeçalho de todas continua visível,
  que é o que a spec pede. O valor está numa constante.
- **Barra de rolagem clássica (Windows).** Ocupa uns 15px dos 288px da coluna quando há rolagem. Aceitável;
  fica como observação no `/test`.
- **Uma coluna a mais em largura.** Já está na spec; a coluna some quando vazia.

## Decisões tomadas sem você

| # | decisão | regra | produto? |
|---|---------|-------|----------|
| 1 | "Não prontas" é uma coluna derivada em `groupCardsByColumn` (`NotReadyColumn`), entre Rascunhos e Tarefas, só quando há card não pronto. Sem raia no contrato e sem mudança em SDK ou API. | spec | não |
| 2 | A coluna usa `lane: "notReady"`, fora de `CardLane`, em vez de `lane: "tasks"` com flag. Com `tasks`, `tasksQueue`, `isTasks` e a tag `ol` pegariam a coluna errada; com valor próprio o TypeScript obriga a tratar título, subtítulo e alvo de soltar. | least_impact | não |
| 3 | A coluna aparece também quando o board não tem card pronto, abaixo do painel do board vazio, que não muda. A spec só esconde a coluna quando ela está vazia, e assim o Aprovar fica alcançável nesse caso. | spec | sim |
| 4 | `hasCardOnBoard` ignora a coluna nova, então painel do board vazio, alternância Kanban/Lista e Sincronizar no cabeçalho se comportam como hoje. | least_impact | não |
| 5 | Altura máxima e rolagem interna só a partir de `md`. No celular as colunas seguem empilhadas sem rolagem interna, para evitar rolagem dentro de rolagem; lá mover é pelo menu. | least_impact | sim |
| 6 | Altura máxima `max(24rem, calc(100dvh - 18rem))`, numa constante do `BoardColumn`, com cabeçalho fixo e corpo rolando. | least_impact | não |
| 7 | Sem código de auto-rolagem no arraste: o drag and drop nativo rola a área sob o ponteiro, soltar em qualquer ponto de Tarefas já manda para o fim, e o menu tem "Mover para baixo". Código entra só se o `/test` reprovar. | repo_pattern | não |
| 8 | Subtítulo da coluna com chave nova curta `columns.notReadyHint` ("Specs fora da fila de Tarefas"); o `notReady.hint` longo sai do dicionário porque não cabe no cabeçalho e perde o único uso. | spec | sim |
| 9 | A contagem no topo segue as outras colunas: número visível e "N cards" para leitor de tela. "N specs" fica nos títulos dos grupos. O item do corte diz "como as outras". | spec | sim |
| 10 | A linha das não prontas mantém o layout atual (quebra sozinha na coluna estreita), sem variante por modo; `NotReadyCards` perde só o `Collapsible` de fora e a dica. | least_impact | não |
| 11 | Corrige "1 specs" para "1 spec" com `notReady.countOne`; o teste que fixava o defeito é ajustado. | policy | não |
| 12 | As ações de aprovar chegam a `BoardColumns` e `BoardListView` num único prop obrigatório `notReady: NotReadyActions`, o mesmo conjunto que a seção recebe hoje. | repo_pattern | não |
| 13 | `CardDetailClient.columnTitleOf` não muda: a coluna derivada já responde "Não prontas" pelo `boardColumnTitle`. | least_impact | não |

## Perguntas em aberto

Nenhuma.
