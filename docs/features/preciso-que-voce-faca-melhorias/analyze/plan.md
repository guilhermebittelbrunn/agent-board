# Plano: usabilidade do board, detalhe em modal ou painel e "tarefa" no lugar de "spec"

- **Spec:** [`specs/features/preciso-que-voce-faca-melhorias.md`](../../../../specs/features/preciso-que-voce-faca-melhorias.md) (problema, evidência e corte de MVP já decididos; as quatro respostas do card valem).
- **Branch:** `feat/preciso-que-voce-faca-melhorias`, uma PR só, commits por fatia.
- **Camadas:** `apps/app` e `packages/internationalization`; um ajuste pequeno em `packages/design-system` (`SheetContent` sem overlay). Nada em `@repo/kanban-contract`, `@repo/sdk`, `apps/api`, Firestore ou env.

Caminhos abaixo são relativos a `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/`, salvo indicação. `B/` = essa pasta.

---

## Etapa 1 — Análise

### 1. Contexto e objetivo

Oito ajustes de usabilidade no app do board. O principal: abrir o detalhe de tarefa, ciclo e descoberta em página inteira, modal ou painel lateral, com a escolha guardada no navegador. O resto reorganiza o detalhe da tarefa (abas + atividade em bloco de conversa), dá links diretos no ciclo e na descoberta, troca "spec" por "tarefa" nos textos, preserva o rascunho de "Nova tarefa", enxuga o cabeçalho e põe menu lateral em Configuração e Credenciais.

**Fora de escopo** (da spec): modo por tipo de entidade, preferência na conta (Firestore), mais de um painel, renomear "spec" em código/rotas/`board.yml`/`docs`, persistir anexos do rascunho, menu lateral em Membros/Ciclos/Descobertas.

### 2. Fatias de entrega (ordem da spec)

| Fatia | Itens | Risco | Depende de |
|-------|-------|-------|------------|
| A | 3 (textos), 4 (rascunho), 6 (Convidar) | baixo | — |
| B | 5 (cabeçalho) | médio | — |
| C | 2 (conteúdo dos detalhes) | médio | — |
| D | 1 (modo de abrir o detalhe) | alto | C (o detalhe precisa caber em modal/painel) |
| E | 7 e 8 (menu lateral, ajuda por ícone) | baixo | — |

Uma branch, uma PR, commits separados por fatia e por pacote (i18n sempre no seu commit, por último dentro da fatia). Se a etapa de develop ficar sem tempo, as fatias já entregues ficam coerentes sozinhas.

### 3. Apps e autorização

Nenhuma rota nova na API, nenhum guard novo. Toda ação continua passando pelos guards que já existem (`requireBoardApi` nas rotas de card/ciclo/descoberta). O modo de detalhe é só apresentação: o painel e o modal usam os mesmos hooks e as mesmas mutations da página inteira, então o papel efetivo continua decidido na API. O link novo no ciclo e na descoberta aponta para a URL que já existe (`COMMON_ROUTES(...).boards.card`, `(common)/paths.ts`).

### 4. Dados

N/A para Firestore. O filtro da descoberta (item 2c) não precisa de API: `DiscoveryProposalDTO.cardSlug` (`packages/sdk/src/types/board/discovery.ts:36`) dá o slug e o estado do card vem de `useListBoardCards(boardId)` (`B/(hooks)/useListBoardCards.tsx`), a mesma query `queryKeys.boards.cards(id)` que o board já carrega e a busca já usa. `CardDTO.lane` ∈ `drafts | tasks | stage | done` (`packages/kanban-contract/src/boardLanes.ts:4`). "Já iniciada" = card encontrado com `lane !== "drafts"`. Card não encontrado (rascunho descartado) fica visível: a regra só esconde o que tem prova de ter saído de Rascunhos.

### 5. Contrato `@repo/sdk`

Nenhuma mudança.

### 6. Front

#### 6.1 Item 1 — modo de abrir o detalhe

**Estrutura real.** `B/(pages)/[id]/layout.tsx` já envolve todas as telas do board com `BoardSearchProvider`. As páginas de detalhe (`cards/[slug]/page.tsx`, `cycles/[cycleId]/page.tsx`, `discoveries/[discoveryId]/page.tsx`) prefetcham no servidor e renderizam um `*DetailClient` que lê `useParams()` e monta `Header` + `Container` + corpo. O arrastar do board é HTML5 nativo (`draggable`, `onDragStart`… em `B/(components)/BoardCardItem.tsx:18-27,185-196`), sem biblioteca.

**Comparação.**

| Critério | Rotas interceptadas (`@modal` + `(.)`) | Estado do cliente + `history.pushState` |
|----------|----------------------------------------|------------------------------------------|
| URL muda / reload = página inteira | sim | sim (o servidor renderiza a rota real) |
| Respeitar "Página inteira" | difícil: o Next intercepta toda navegação suave, não há como desligar por preferência; seria preciso navegação dura (`location.assign`) ou renderizar o slot "como página", ambos piores que hoje | trivial: em "page" o `Link` navega como hoje |
| Origem em qualquer tela (board, listas, ciclo, busca) | exige `(.)`/`(..)` por origem, `default.tsx` e catch-all para limpar o slot; ciclo dentro do modal abrindo tarefa = interceptação aninhada | um provider no `layout.tsx` de `[id]` serve as dez telas |
| Voltar fecha | sim | sim, via `popstate` (o Next 14.1+ integra `pushState` ao router: `usePathname` acompanha e o voltar restaura a árvore atual) |
| Custo | alto, muitos arquivos de rota | um provider, um hook, três "views" extraídas |

**Recomendação: estado do cliente com `history.pushState`.** É o caminho que a spec já aceita como alternativa e o único que respeita o modo "Página inteira" sem gambiarra.

**Peças.**

- `apps/app/shared/lib/detailOpenPreference.ts` — `type DetailOpenMode = "page" | "modal" | "panel"`, chave `agent-board:detail-open-mode`, `readDetailOpenMode()` (valor inválido ou ausente → `"page"`), `storeDetailOpenMode(mode)` que grava e dispara um evento local, e `useDetailOpenMode()` com `useSyncExternalStore` (snapshot do servidor `"page"`, assina `storage` + o evento local). Assim não há leitura de `localStorage` em `useState`, que a regra de hidratação do `apps/app/CLAUDE.md` proíbe; o servidor sempre pinta "page", que é o que ele entrega mesmo.
- `B/(components)/BoardDetailOverlayProvider.tsx` (client), montado em `B/(pages)/[id]/layout.tsx` por fora do `BoardSearchProvider`. Estado `target: DetailTarget | null` com `DetailTarget = { kind: "card"; slug } | { kind: "cycle"; cycleId } | { kind: "discovery"; discoveryId }`.
  - `open(target, href)`: se já há overlay aberto, `history.replaceState({ ...history.state, boardDetail: target }, "", href)` (troca o conteúdo e um voltar ainda fecha); senão `history.pushState(...)`. Guarda o `href`.
  - `close()`: `history.back()` (a entrada foi criada pelo provider).
  - `popstate`: `setTarget(event.state?.boardDetail ?? null)` — voltar fecha, avançar reabre.
  - Efeito em `usePathname()`: se o pathname deixou de ser o `href` do overlay (a pessoa clicou num link de seção, por exemplo), fecha sem mexer no histórico.
  - Renderiza `DetailOverlay` com o modo atual.
- `B/(components)/useOpenDetail.ts` — **ponto único de abertura**. Devolve `onDetailClick(target, href) => (event: MouseEvent) => void`: sai cedo (deixa o `Link` navegar) se o modo é `"page"`, se `event.button !== 0` ou se há `metaKey/ctrlKey/shiftKey/altKey` (nova aba continua funcionando); senão `event.preventDefault()` e `open(target, href)`. Também exporta `openDetail(target, href)` para quem navega por código (busca). Fora do provider (não deve acontecer, mas defensivo) cai em `router.push`.
- `B/(components)/DetailOverlay.tsx` —
  - **Modal:** `Dialog` do design system; `DialogContent` largo (`sm:max-w-5xl`, `max-h-[90dvh] overflow-y-auto`); abaixo de `md`, `inset-0 h-dvh max-w-none rounded-none`. Clicar fora, `Esc` e o X chamam `close()`. Como o board fica montado atrás e só a URL mudou, a rolagem é a mesma.
  - **Painel:** `Sheet` com `modal={false}` e `SheetContent side="right" showOverlay={false}`, largura `w-full md:w-[min(44rem,60vw)] md:max-w-none`. `onInteractOutside` e `onFocusOutside` com `preventDefault()` (clicar no board não fecha; arrastar, rolar e abrir menus continuam). `onEscapeKeyDown`: fecha só se o foco está dentro do painel. Abaixo de `md`, tela toda.
  - Cabeçalho próprio do overlay: título da entidade, `DetailModeSwitch`, link "Abrir em página inteira" (ícone `Maximize2`, `href` real) e o botão de fechar.
  - Corpo: `<CardDetailView>`, `<CycleDetailView>` ou `<DiscoveryDetailView>` com `presentation="overlay"`.
- `B/(components)/DetailModeSwitch.tsx` — `ToggleGroup` de três ícones (`lucide-react`: `Maximize2` página inteira, `AppWindow` modal, `PanelRight` painel), cada item com `aria-label` e `Tooltip`; mesmo primitivo do `BoardViewToggle` (`B/(components)/BoardViewToggle.tsx`). Mudar para `"page"` com overlay aberto: fecha o estado e `router.replace(href)` (a URL já é a do detalhe; o Next carrega a página inteira e o voltar continua indo para a origem). Mudar entre modal e painel re-renderiza o mesmo overlay.
- **Onde fica o seletor:** na página inteira, em `actions` do `PageHeader` dos três detalhes (canto superior direito); no overlay, no cabeçalho do overlay.
- `packages/design-system/components/ui/sheet.tsx` — `SheetContent` ganha `showOverlay = true`; com `false` não renderiza `<SheetOverlay />`. Compatível com todos os usos atuais.

**Extração das views** (pré-requisito, feita na fatia C para o detalhe já nascer em dois contextos):

| Hoje | Passa a ser |
|------|-------------|
| `cards/[slug]/CardDetailClient.tsx` (lê `useParams`, monta `Header`+`Container`+`CardPageBody`) | `B/(components)/CardDetailView.tsx` recebe `boardId`, `slug`, `presentation: "page" \| "overlay"`; o `CardDetailClient` fica com `Header`/`Container` e passa os params |
| `cycles/[cycleId]/CycleDetailClient.tsx` | `B/(components)/CycleDetailView.tsx` + client fino |
| `discoveries/[discoveryId]/DiscoveryDetailClient.tsx` | `B/(components)/DiscoveryDetailView.tsx` + client fino |

`onDiscarded` do card (`CardDetailClient.tsx:691`, hoje `router.push(board)`) vira: no overlay, `close()`; na página, o comportamento atual. Os diálogos de execução (`useStageRunDialogs`) vão junto para a view.

**Entradas que passam pelo `useOpenDetail`:**

| Entrada | Arquivo |
|---------|---------|
| Card do kanban | `B/(components)/BoardCardItem.tsx:208` (`Link`) |
| Card da lista | `B/(components)/BoardListView.tsx:136` (`Link`) |
| Linha da lista de ciclos | `B/(pages)/[id]/cycles/BoardCyclesClient.tsx:60` |
| Linha da lista de descobertas | `B/(pages)/[id]/discoveries/BoardDiscoveriesClient.tsx:101` |
| Resultado da busca | `B/(components)/BoardSearchDialog.tsx:174` (`select` → `openDetail` quando o item é card/ciclo/descoberta; `href` já vem de `:124-129`) |
| Título da linha do ciclo (novo) | `B/(components)/CycleProgressTable.tsx` (`th` da linha) |
| Título e selo da proposta aceita (novo) | `B/(components)/DecidedProposalList.tsx:31,40` |

Ficam como navegação normal: criar tarefa (`BoardClient.tsx:280`, abre a tarefa recém-criada; usar `openDetail` também, para o rascunho recém-criado respeitar o modo) e o `router.push` de `useBoardCycleCrud.tsx:43` (iniciar ciclo vem de `cycles/new`, página de formulário; mantém página inteira).

#### 6.2 Item 2 — conteúdo dos detalhes

**2a. Tarefa** (`CardDetailView`, a partir de `CardPageBody` em `CardDetailClient.tsx:525` e `CardActivity` em `:395`):

```
presentation="page", >= lg                         overlay ou < lg
┌──────────────────────────────┬──────────────┐    ┌───────────────────────┐
│ CardNextStep                 │ PR           │    │ NextStep / Run / Qs   │
│ CardRunRow                   │ Detalhes     │    │ Abas                  │
│ CardQuestions (pendentes)    │──────────────│    │ PR + Detalhes         │
│ [Tarefa][Pedido][Artefatos]  │ Atividade    │    │ Atividade (chat)      │
│ conteúdo da aba              │ (chat, max-h)│    └───────────────────────┘
└──────────────────────────────┴──────────────┘
```

- Abas: **Tarefa** (padrão; `SpecSection` atual), **Pedido** (só quando o card tem pedido; reaproveita `RequestPanel` de `B/(components)/SpecDraftDetail.tsx:134`, exportado), **Artefatos** (`CardArtifacts`). O `ArtifactsPanel` da lateral (`:591`) sai.
- `CardQuestions` sai de dentro de `CardActivity` e sobe para a coluna principal, acima das abas.
- `CardActivityPanel` (novo, `B/(components)/CardActivityPanel.tsx`): bloco com borda, título "Atividade", lista com `overflow-y-auto` e campo de comentário fixo no pé. Altura: `max-h-[calc(100dvh-10rem)] min-h-80` na lateral (sticky `top-4`); no overlay e abaixo de `lg`, `max-h-[70dvh] min-h-80`. O `min-h` evita o risco da spec (campo de comentário escondido em tela baixa).
- Ordem cronológica, mais recente embaixo: hoje `groupCardEvents` inverte grupos e eventos (`B/(components)/groupCardEvents.ts:69,72`). `CardTimeline` só é usado no detalhe, então a ordem muda para cronológica e o `CommentForm` (`B/(components)/CardTimeline.tsx:78,229`) passa a ficar depois da lista, fora da área rolável. Ao carregar os eventos pela primeira vez, `scrollTop = scrollHeight` (ref + efeito que roda uma vez quando `events` deixa de ser `undefined`); depois de comentar, rola de novo até o fim.
- `presentation === "overlay"` ou largura `< lg` → atividade desce para baixo das abas (classes de grid, sem JS; no overlay a grid não tem segunda coluna).

**Rascunho** (`SpecDraftDetail.tsx:180`, grid em `:268`): mesmo arranjo. As abas viram Tarefa (`DraftSpecPanel`, `:57`) / Pedido (`RequestPanel`) / Artefatos, controles do rascunho acima, atividade à direita. `CardActivity` com `showSpecTab` (`CardDetailClient.tsx:399`) deixa de existir: as abas moram na view, a atividade no painel.

**2b. Ciclo** (`CycleDetailView`, a partir de `CycleDetailClient.tsx:75-140`):
- `CycleProgressTable`: o título da linha vira `Link` com `onClick` do `useOpenDetail` (alvo `{ kind: "card", slug: row.slug }`).
- Abaixo da tabela, `Tabs` **Decisões (n)** / **Para revisar (n)**, contagens de `detail.decisions` com os mesmos filtros que `CycleDecisions` usa em `variant="all"` e `"review"` (extrair os filtros para `B/(components)/cycleDecisionFilters.ts` se ainda estiverem inline).
- `CycleActivity` vai para o mesmo bloco de conversa (componente de casca compartilhado `ActivityPanel` com título, área rolável e pé opcional; o ciclo não tem campo de comentário).

**2c. Descoberta** (`DiscoveryDetailView` + `DecidedProposalList`):
- Título da proposta aceita com `cardSlug` vira link (mesmo `onClick`); o selo continua link.
- `Switch` "Ocultar tarefas já iniciadas", desligado, estado local (não persiste). `DecidedProposalList` recebe `startedSlugs: ReadonlySet<string>` calculado na view a partir de `useListBoardCards(boardId)`; filtro puro em `B/(components)/hideStartedProposals.ts` (testável). Com o filtro ligado e a lista vazia, mostrar o texto de lista vazia do filtro.

#### 6.3 Item 3 — "tarefa" no lugar de "spec"

Ocorrências medidas (`grep -ci '\bspecs\?\b'`): `translations/apps/app/pages/common/boards.ts` 74 linhas, `translations/packages/shared/utils.ts` 16 (`apiErrors`), `translations/apps/app/shared/runners.ts` 2, `translations/apps/app/shared/notifications.ts` 2, `translations/apps/app/pages/common/account.ts` 1, `translations/apps/app/pages/landing/index.ts` 1.

Estratégia:
1. Trocar só **valores**; chaves (`newSpec`, `tabs.spec`, `progress.spec`…) e `error.code` ficam.
2. Revisar linha a linha, não com `sed`: concordância muda ("a spec" → "a tarefa", "esta spec" → "esta tarefa", "specs aprovadas" → "tarefas aprovadas"), e há casos em que "spec" é o arquivo no repositório (ex.: `CARD_SPEC_DRAFT_MISSING`, "O rascunho da spec não está na branch") — aí vira "o arquivo da tarefa" ou "o texto da tarefa".
3. Regra da coluna: "Tarefas" mantém o nome; texto que fala da coluna diz "tarefas aprovadas" (ex.: `CARD_SPEC_STATUS_NOT_APPROVABLE`, `CYCLE_SPECS_INVALID` "não está pronta em Tarefas" → "não está aprovada em Tarefas").
4. Strings fora do dicionário: conferir `grep -rn "[Ss]pec" apps/app --include=*.tsx | grep -v import` por texto literal em JSX (não deve haver, pela regra de ouro 2).
5. Gate do critério: `grep -niE '\bspecs?\b' translations/**/*.ts` só pode sobrar em chave, comentário ou valor que não é texto visível. Vale também para `en`/`es` se existirem arquivos paralelos (o app só tem pt-br; confirmar com `ls translations`).

Testes afetados (Vitest, `apps/app/__tests__`), os que têm texto literal com "spec": `boardListView`, `cycleDetailClient`, `draftCardControls`, `specDraftDetail`, `boardColumnsMove`, `newCycleClient`, `notReadyCards`, `runnersStatus`, `boardSyncSkipped`. Os demais que citam "spec" usam chaves do dicionário ou nomes de código (`newSpecDialog`, `specDraftActions`, `useSpecDraftCrud`, `cycleProgress`, `boardSearch*`…), mas o `/develop` roda a suíte inteira do app depois da troca e corrige o que cair. E2E (`apps/e2e/tests/boardFlow.spec.ts`, `apps/e2e/support/board.ts`) seleciona por chave do dicionário (`boardsCopy.board.sync`, `inviteCopy.submit`), então não depende do texto; quebra por estrutura é tratada na fatia B (ver 6.5).

#### 6.4 Item 4 — rascunho em "Nova tarefa"

`B/(components)/NewSpecDialog.tsx`:
- Novo `B/(components)/newSpecDraftStorage.ts`: chave `agent-board:new-task-draft:<boardId>`, `readDraftText(boardId)`, `storeDraftText(boardId, text)` (texto vazio remove a chave), `clearDraftText(boardId)`. `try/catch` em volta do `localStorage` (modo privado/quota) devolvendo `null`.
- Ao abrir (`open` vira `true`): `form.reset({ text: readDraftText(board.id) ?? "" })`. Leitura no efeito, nunca em `useState`.
- Ao digitar: `form.watch("text")` + gravação com debounce curto (300 ms) para não escrever a cada tecla.
- Ao fechar (`onOpenChange` em `:210`): **não** chama `reset()` do texto; grava o texto atual e limpa só os anexos. Se havia anexo, `toast` informativo "Os anexos não ficam guardados; o texto sim." (o diálogo já fechou quando o aviso aparece, por isso toast e não texto no diálogo).
- Botão "Descartar rascunho" (`variant="ghost"`, à esquerda no rodapé do diálogo, visível só com texto): limpa o campo, os anexos e a chave.
- Sucesso (`:203`): `clearDraftText` antes de `reset()`.

#### 6.5 Item 5 — cabeçalho

Hoje: `Header` (barra de 48 px, `apps/app/shared/components/ui/Header.tsx`) com breadcrumb; abaixo, no `Container`, `BoardSectionNav` (com a busca, `B/(components)/BoardSectionNav.tsx:96`) e o `PageHeader` com o nome do board como `h1` (`BoardClient.tsx:212-231`). A nav aparece em sete telas (as seis seções + detalhe da descoberta).

Proposta:
- `Header` ganha a prop opcional `center?: ReactNode`. Com ela, a barra vira `grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]` (breadcrumb à esquerda, centro, `sideElement` à direita); sem ela, o layout atual. Nenhuma outra tela muda.
- `B/(components)/BoardTopbar.tsx` (client): envolve o `Header` com o breadcrumb da tela, `center={<BoardSectionNav variant="topbar" />}` e, fora da seção Board, `sideElement={<BoardSearchTrigger compact />}` (lupa só com ícone, para a busca continuar à mão nas outras seções). A seção ativa vem de `usePathname()` (`/cards/` → board, `/cycles` → cycles, `/discoveries` → discoveries…), e os `links` saem de `COMMON_ROUTES` dentro do componente, o que remove o objeto `links` repetido em sete clientes.
- `BoardSectionNav` perde a busca e ganha o modo compacto: em `< md`, um `DropdownMenu` com o nome da seção ativa e ícone `ChevronDown`; em `md+`, os links atuais sem a borda inferior.
- Usar `BoardTopbar` nas dez telas sob `[id]` (seis seções + três detalhes + `cycles/new`), cumprindo "em todas as seções".
- `BoardClient`: sai o `PageHeader` com `title={board.name}`. Entra `BoardStatusStrip` (`B/(components)/BoardStatusStrip.tsx`) logo abaixo da barra: `BoardSummaryLine` à esquerda, `BoardSearchTrigger` (campo) ao centro, `headerActions` à direita (Kanban/Lista, Sincronizar, Nova tarefa); `flex-wrap` em telas pequenas.
- **`h1`**: a regra do `apps/app/CLAUDE.md` pede um `h1` por tela. Nas seções sem `PageHeader` de título (Board), manter um `h1` com `sr-only` ("Board <nome>"); nas outras seções o `PageHeader` continua com o título da seção (Membros, Configuração…), que não é o nome do board, então segue visível. O que sai é o nome do board como título grande.
- O E2E precisa ser conferido: `apps/e2e/support/board.ts:37-54` busca `button`/`region`/`listitem` por nome, não `heading`; o `/develop` roda `grep -n "heading" apps/e2e` antes de mexer e atualiza o que procurar o título do board.

#### 6.6 Item 6 — Convidar

`B/(components)/InviteMemberForm.tsx:89`: tirar `md:mt-[1.375rem]`. O botão vai numa coluna com um rótulo invisível feito com o mesmo componente `Label` do design system e o mesmo espaçamento do `FormItem` (`<span aria-hidden className="invisible">` com o texto do rótulo de papel), de modo que a altura acompanha o rótulo real se a tipografia mudar. A grade continua `items-start`, então uma mensagem de erro embaixo do campo não desloca o botão. Alternativa descartada: `items-end`, que desalinha quando aparece erro de validação.

#### 6.7 Itens 7 e 8 — menu lateral, ícones e ajuda

- `apps/app/shared/components/ui/SectionMenuLayout.tsx` (novo, usado pelas duas telas): props `items: { key; label; icon }[]`, `active`, `onSelect`, `children`. `md+`: `nav` lateral (`grid-cols-[14rem_minmax(0,1fr)]`) com links `aria-current`; `< md`: `Select` do design system no topo com rótulo "Categoria".
- Categoria na URL: search param `?section=<key>`, lido com `useSearchParams()`; inválido ou ausente → primeira categoria. Troca com `router.replace(\`?section=${key}\`, { scroll: false })`. O padrão já existe na conta (`/account?tab=profile`, `(common)/paths.ts`).
- **Configuração** (`B/(pages)/[id]/settings/BoardSettingsClient.tsx:117-218`): categorias `source` (Arquivo do board, `FileCode2`), `stages` (Etapas, `Layers`, junta a tabela e `BoardStageSettingsForm`), `flow` (Fluxo, `Workflow`), `discovery` (Descoberta, `Telescope`). Só a ativa é renderizada.
- **Credenciais** (`B/(pages)/[id]/credentials/BoardCredentialsClient.tsx:134-238`): `runners` (Runners, `Cpu`: lista + registro), `execution` (Como as execuções rodam, `KeyRound`: os blocos `howItRuns` e `secrets` do `aside` de hoje), `scheduled` (Tarefas agendadas, `CalendarClock`). O `RevokeRunnerDialog` fica fora do switch de categoria.
- Ícone em cada título: `SettingsSection` (`apps/app/shared/components/ui/SettingsSection.tsx`) ganha prop opcional `icon`. Linhas de status e botões principais com ícone `lucide-react` (ex.: `RefreshCw` no recarregar, `Plus` em gerar registro).
- `SettingsHelp` (`B/(components)/SettingsHelp.tsx`): passa a receber `summary` (frase curta, visível) e `children` (texto completo). Renderiza a frase + botão-ícone `CircleHelp` (`aria-label` "Mais sobre esta seção") com `Tooltip`; o Radix abre o tooltip com foco do teclado. Usos: `BoardSettingsClient`, `BoardStageSettingsForm`, `BoardFlowSettingsForm`, `BoardDiscoverySettingsForm`; nas credenciais, os parágrafos de descrição (`runners.description` etc.) seguem o mesmo componente.
- Cada `help.*` atual vira `help.<x>.full` (o texto de hoje) + `help.<x>.short` (frase nova).

### 7. i18n (pt-br, `packages/internationalization/translations/apps/app/pages/common/boards.ts`)

Chaves novas (nomes; textos finais no `/develop`, via `/i18n-sync`):

```
detailMode: { label, page, modal, panel, openFullPage, close }
cardDetail.tabs: { task, request, artifacts }        // "spec" e "timeline" saem
cardDetail.activity: { title, empty }
cycles.detail.tabs: { decisions, review }            // "Decisões ({count})", "Para revisar ({count})"
cycles.detail.activityTitle
discoveries.detail.hideStarted, discoveries.detail.hideStartedEmpty
drafts.newSpec: { discardDraft, attachmentsNotKept }
nav: { menuLabel }                                    // rótulo do menu compacto
board.statusStrip: { label }, board.srTitle
settings.menu: { label, source, stages, flow, discovery }
settings.help.<x>: { short, full }
credentials.menu: { label, runners, execution, scheduled }
credentials.help: { more }
```

Mais a troca de valores do item 3 em `boards.ts`, `utils.ts` (`apiErrors`), `runners.ts`, `notifications.ts`, `account.ts` e `landing/index.ts`.

### 8. Segurança

Sem superfície nova. O `localStorage` guarda a preferência de modo e o texto do rascunho no próprio navegador (o texto já seria enviado à API ao criar). O `history.state` leva só `{ kind, slug|cycleId|discoveryId }`. Links novos reusam URLs que já passam pelos guards.

### 9. Testes (do mais barato que prova o comportamento)

| Nível | Arquivo | Prova |
|-------|---------|-------|
| unit | `__tests__/detailOpenPreference.test.ts` | padrão `"page"`, valor inválido → `"page"`, grava e notifica |
| unit | `__tests__/newSpecDraftStorage.test.ts` | por board, texto vazio remove, falha do storage não lança |
| unit | `__tests__/hideStartedProposals.test.ts` | esconde só aceita com card fora de Rascunhos; recusada, pendente, aceita em Rascunhos e card ausente ficam |
| unit | `__tests__/groupCardEvents.test.ts` (atualizar) | ordem cronológica |
| componente | `__tests__/useOpenDetail.test.tsx` | modo page não previne; modal/painel previne e chama `pushState`; Ctrl/Cmd/botão do meio não previne |
| componente | `__tests__/boardDetailOverlay.test.tsx` | `popstate` sem estado fecha; segundo `open` usa `replaceState`; painel renderiza sem overlay (`[data-slot=sheet-overlay]` ausente) |
| componente | `__tests__/newSpecDialog.test.tsx` (atualizar) | fechar e reabrir mantém texto; Descartar limpa; criar limpa a chave |
| componente | `__tests__/decidedProposalList.test.tsx` | título é link; interruptor desligado mostra tudo |
| componente | `__tests__/settingsSectionMenu.test.tsx` | `?section=flow` mostra só Fluxo; param inválido cai na primeira |
| componente | `__tests__/settingsHelp.test.tsx` | frase visível, texto completo no tooltip ao focar o ícone |
| componente | os nove da lista do item 3 | textos novos |

Nenhum teste com emulador: nada aqui toca infra.

### 10. O que o `/test` percorre (agent-browser; claro, escuro, 390 px e ≥ 1280 px)

| Fluxo | Como produzir o estado |
|-------|------------------------|
| Modo Painel: abrir card, arrastar outro card no board com o painel aberto, clicar outro card (troca o conteúdo) | `pnpm seed`; escolher Painel no seletor de qualquer detalhe |
| Modo Modal: rolar o board, abrir card, clicar fora; rolagem igual | board com cards suficientes para rolar |
| Recarregar com modal aberto → página inteira; voltar do navegador fecha; Ctrl+clique abre nova aba em página inteira | — |
| Fechar e reabrir o navegador mantém o modo | `localStorage` |
| Detalhe da tarefa: aba Tarefa padrão; atividade à direita rolada até o fim; comentário fixo no pé; janela de 700 px de altura não esconde o campo | card com várias mensagens na linha do tempo |
| Rascunho com o mesmo arranjo | criar uma tarefa nova |
| Ciclo: título da linha abre a tarefa no modo; abas com contagem | ciclo do seed |
| Descoberta: título da aceita é link; interruptor esconde só as iniciadas | descoberta com uma aceita aprovada e uma aceita em Rascunhos |
| Busca (`Ctrl+K`) abre o resultado no modo escolhido | — |
| Nenhum "spec" visível; coluna "Tarefas" | percorrer board, detalhe, ciclo, nova tarefa, configuração |
| Nova tarefa: escrever, clicar fora, reabrir; anexo + fechar mostra o aviso | board com storage |
| Cabeçalho: nav na barra superior em todas as telas; faixa só no Board; menu compacto em 390 px | — |
| Convidar alinhado em `sm`, `md`, `lg`, com e sem erro de validação | — |
| Configuração e Credenciais: menu lateral, `?section=` na URL, Select em 390 px, ajuda por hover e por Tab | — |

---

## Etapa 2 — Blueprint técnico

### Contrato e API

Sem mudança. Payloads e `error.code` iguais. Nenhuma env nova.

### Preferência de modo

```ts
// apps/app/shared/lib/detailOpenPreference.ts
"use client";
export type DetailOpenMode = "page" | "modal" | "panel";
const STORAGE_KEY = "agent-board:detail-open-mode";
const CHANGE_EVENT = "agent-board:detail-open-mode-change";
const MODES: readonly DetailOpenMode[] = ["page", "modal", "panel"];

export function readDetailOpenMode(): DetailOpenMode {
    try {
        const stored = window.localStorage.getItem(STORAGE_KEY);
        return MODES.find((mode) => mode === stored) ?? "page";
    } catch {
        return "page";
    }
}
export function storeDetailOpenMode(mode: DetailOpenMode): void { /* setItem + dispatchEvent(new Event(CHANGE_EVENT)) */ }
function subscribe(onChange: () => void) { /* storage + CHANGE_EVENT */ }
export function useDetailOpenMode(): DetailOpenMode {
    return useSyncExternalStore(subscribe, readDetailOpenMode, () => "page");
}
```

### Provider e hook

```tsx
// B/(components)/BoardDetailOverlayProvider.tsx
type DetailTarget =
    | { kind: "card"; slug: string }
    | { kind: "cycle"; cycleId: string }
    | { kind: "discovery"; discoveryId: string };

type OverlayState = { target: DetailTarget; href: string } | null;

export function BoardDetailOverlayProvider({ boardId, children }) {
    const [overlay, setOverlay] = useState<OverlayState>(null);
    const pathname = usePathname();

    const open = useCallback((target: DetailTarget, href: string) => {
        const state = { ...window.history.state, boardDetail: { target, href } };
        if (overlay) window.history.replaceState(state, "", href);
        else window.history.pushState(state, "", href);
        setOverlay({ target, href });
    }, [overlay]);

    const close = useCallback(() => window.history.back(), []);

    useEffect(() => {
        const onPop = (event: PopStateEvent) =>
            setOverlay(event.state?.boardDetail ?? null);
        window.addEventListener("popstate", onPop);
        return () => window.removeEventListener("popstate", onPop);
    }, []);

    useEffect(() => {
        if (overlay && !hrefMatchesPath(overlay.href, pathname)) setOverlay(null);
    }, [overlay, pathname]);

    return (
        <BoardDetailOverlayContext value={{ open, close, overlay }}>
            {children}
            <DetailOverlay boardId={boardId} overlay={overlay} onClose={close} />
        </BoardDetailOverlayContext>
    );
}
```

```tsx
// B/(components)/useOpenDetail.ts
export function useOpenDetail() {
    const mode = useDetailOpenMode();
    const context = use(BoardDetailOverlayContext);
    const router = useRouter();

    const openDetail = (target: DetailTarget, href: string) => {
        if (mode === "page" || !context) return router.push(href);
        context.open(target, href);
    };
    const onDetailClick = (target: DetailTarget, href: string) =>
        (event: MouseEvent<HTMLAnchorElement>) => {
            if (mode === "page" || !context || isModifiedClick(event)) return;
            event.preventDefault();
            context.open(target, href);
        };
    return { openDetail, onDetailClick };
}
```

### Pseudo-diffs

```diff
// B/(pages)/[id]/layout.tsx
-        <BoardSearchProvider boardId={id} isApplePlatform={isApplePlatform}>
-            {children}
-        </BoardSearchProvider>
+        <BoardDetailOverlayProvider boardId={id}>
+            <BoardSearchProvider boardId={id} isApplePlatform={isApplePlatform}>
+                {children}
+            </BoardSearchProvider>
+        </BoardDetailOverlayProvider>
```

O overlay fica por fora porque o `BoardSearchProvider` renderiza o `BoardSearchDialog` depois de `children` (`B/(components)/BoardSearchProvider.tsx:62-63`), e o `select` da busca precisa do contexto do overlay.

```diff
// packages/design-system/components/ui/sheet.tsx
 function SheetContent({
   className, children, side = "right", showCloseButton = true,
+  showOverlay = true,
   ...props
 }: ... & { side?: ...; showCloseButton?: boolean; showOverlay?: boolean }) {
   ...
     <SheetPortal>
-      <SheetOverlay />
+      {showOverlay ? <SheetOverlay /> : null}
```

```diff
// B/(components)/BoardCardItem.tsx (e BoardListView.tsx, BoardCyclesClient, BoardDiscoveriesClient)
+    const { onDetailClick } = useOpenDetail();
     <Link
         href={href}
+        onClick={onDetailClick({ kind: "card", slug: card.slug }, href)}
```

```diff
// B/(components)/BoardSearchDialog.tsx:174
     const select = (item: BoardSearchItem) => {
         onClose();
-        if (item.href !== pathname) {
-            router.push(item.href);
-        }
+        if (item.href === pathname) return;
+        const target = detailTargetOf(item);
+        if (target) openDetail(target, item.href);
+        else router.push(item.href);
     };
```

```diff
// B/(components)/NewSpecDialog.tsx:210
         onOpenChange={(next) => {
-            if (!(next || isBusy)) {
-                reset();
-            }
+            if (!(next || isBusy)) {
+                storeDraftText(board.id, form.getValues("text"));
+                if (attachments.length > 0) toast(newSpecCopy.attachmentsNotKept);
+                setAttachments([]);
+            }
```

```diff
// B/(components)/InviteMemberForm.tsx:89
-                        <Button className="justify-self-start md:mt-[1.375rem]" ...>
+                        <div className="flex flex-col gap-2">
+                            <Label aria-hidden className="invisible hidden md:block">{inviteCopy.role}</Label>
+                            <Button className="justify-self-start" ...>
+                        </div>
```

(O `gap` do wrapper tem de ser o mesmo do `FormItem` usado pelo `HookFormInput`; conferir em `packages/design-system/components/form`.)

```diff
// apps/app/shared/components/ui/Header.tsx
-export const Header = ({ breadcrumbs, page, children, sideElement }: HeaderProps) => (
-    <header className={cn(PAGE_TOPBAR_CLASS, "justify-between")}>
+export const Header = ({ breadcrumbs, page, children, sideElement, center }: HeaderProps) => (
+    <header className={cn(PAGE_TOPBAR_CLASS, center ? "grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]" : "justify-between")}>
         <Breadcrumb .../>
+        {center ? <div className="flex justify-center">{center}</div> : null}
         {sideElement && (<div className="flex shrink-0 items-center justify-end gap-2">...)}
```

### Árvore de arquivos

```
apps/app/shared/lib/detailOpenPreference.ts                    novo
apps/app/shared/components/ui/Header.tsx                        prop center
apps/app/shared/components/ui/SectionMenuLayout.tsx             novo
apps/app/shared/components/ui/SettingsSection.tsx               prop icon
B/(pages)/[id]/layout.tsx                                       provider
B/(pages)/[id]/BoardClient.tsx                                  topbar + faixa, sem h1 visível
B/(pages)/[id]/cards/[slug]/CardDetailClient.tsx                fino → CardDetailView
B/(pages)/[id]/cycles/[cycleId]/CycleDetailClient.tsx           fino → CycleDetailView
B/(pages)/[id]/discoveries/[discoveryId]/DiscoveryDetailClient.tsx  fino → DiscoveryDetailView
B/(pages)/[id]/{cycles,discoveries,members,settings,credentials}/*Client.tsx, cycles/new/NewCycleClient.tsx  BoardTopbar
B/(pages)/[id]/settings/BoardSettingsClient.tsx                 menu lateral
B/(pages)/[id]/credentials/BoardCredentialsClient.tsx           menu lateral
B/(components)/BoardDetailOverlayProvider.tsx                   novo
B/(components)/DetailOverlay.tsx                                novo
B/(components)/DetailModeSwitch.tsx                             novo
B/(components)/useOpenDetail.ts                                 novo
B/(components)/CardDetailView.tsx                               novo (de CardDetailClient)
B/(components)/CardActivityPanel.tsx                            novo
B/(components)/ActivityPanel.tsx                                novo (casca compartilhada)
B/(components)/CycleDetailView.tsx                              novo
B/(components)/DiscoveryDetailView.tsx                          novo
B/(components)/hideStartedProposals.ts                          novo
B/(components)/newSpecDraftStorage.ts                           novo
B/(components)/BoardTopbar.tsx                                  novo
B/(components)/BoardStatusStrip.tsx                             novo
B/(components)/BoardSectionNav.tsx                              sem busca, variante topbar, menu compacto
B/(components)/BoardSearchTrigger.tsx                           variante compacta (só ícone)
B/(components)/BoardSearchDialog.tsx                            openDetail
B/(components)/BoardCardItem.tsx, BoardListView.tsx             onDetailClick
B/(components)/CycleProgressTable.tsx                           título vira link
B/(components)/DecidedProposalList.tsx                          título link + filtro
B/(components)/CardTimeline.tsx, groupCardEvents.ts             ordem cronológica, form no pé
B/(components)/SpecDraftDetail.tsx                              abas + atividade à direita; exporta RequestPanel
B/(components)/NewSpecDialog.tsx                                rascunho
B/(components)/InviteMemberForm.tsx                             alinhamento
B/(components)/SettingsHelp.tsx (+ 3 forms de settings)         frase + ícone com Tooltip
packages/design-system/components/ui/sheet.tsx                  showOverlay
packages/internationalization/translations/...                  item 3 + chaves novas
```

### Ordem de implementação e commits

Sem SDK nem API. Dentro de cada fatia: `design-system` → `app` → `internationalization`.

1. **A** — `feat(app): keep the new task draft per board` · `fix(app): align the invite button without a magic margin` · `feat(internationalization): call specs tasks in the app copy` (+ testes atualizados vão no commit do app que os quebra; a troca de copy e os nove testes de texto vão juntos se o teste depender só do dicionário — caso contrário, um `test(app)` logo depois).
2. **B** — `feat(app): move board section nav to the top bar` · `feat(app): board status strip under the top bar` · `feat(internationalization): top bar and status strip copy`.
3. **C** — `refactor(app): extract card, cycle and discovery detail views` · `feat(app): card detail tabs and chat-style activity` · `feat(app): cycle tabs and task links` · `feat(app): hide started tasks in discovery` · i18n.
4. **D** — `feat(design-system): optional sheet overlay` · `feat(app): detail open mode preference` · `feat(app): open details in a modal or side panel` · i18n.
5. **E** — `feat(app): side menu layout for settings and credentials` · `feat(app): help tooltips and section icons` · i18n.
6. `docs(features): preciso-que-voce-faca-melhorias`.

### Decisões tomadas sem você

| # | Decisão | Regra |
|---|---------|-------|
| D1 | Uma branch, uma PR, commits por fatia (A→E). | spec |
| D2 | Modo de detalhe por estado do cliente + `history.pushState`, provider no `layout.tsx` de `[id]`; rotas interceptadas descartadas porque não deixam honrar "Página inteira" sem navegação dura e exigem interceptação por origem. | least_impact |
| D3 | Painel = `Sheet` com `modal={false}` e `showOverlay={false}` (prop nova, opcional, no design system); clique fora não fecha; `Esc` fecha só com foco dentro. | spec + least_impact |
| D4 | Abrir outro detalhe com o overlay aberto usa `replaceState`: um voltar sempre fecha. | spec |
| D5 | Preferência lida com `useSyncExternalStore` (servidor = `"page"`), sem cookie: o modo só afeta o clique. | repo_pattern |
| D6 | Filtro da descoberta sem API: `cardSlug` da proposta × `lane` de `useListBoardCards`; card ausente continua visível. | least_impact |
| D7 | Linha do tempo passa a cronológica (só o detalhe usa `CardTimeline`). | spec |
| D8 | Nav no `Header` via prop `center`; busca vira lupa compacta nas seções sem a faixa; `h1` `sr-only` na seção Board. | repo_pattern |
| D9 | Categoria de Configuração/Credenciais em `?section=`, como `?tab=` da conta. | repo_pattern |
| D10 | Aviso de anexos perdidos é `toast` ao fechar. | least_impact |
| D11 | Botão Convidar alinhado com rótulo invisível do mesmo `Label`, grade `items-start`. | least_impact |
| D12 | Criar tarefa abre a recém-criada respeitando o modo; iniciar ciclo continua em página inteira. | least_impact |

## Perguntas em aberto

Nenhuma de produto. A spec respondeu as quatro que havia. As decisões acima são técnicas ou de menor impacto e podem ser revistas no `/review`.

## Referências não lidas

- https://nextjs.org/docs/app/building-your-application/routing/intercepting-routes — não consultada nesta etapa; a comparação usa o comportamento conhecido das rotas interceptadas e do `pushState` integrado ao router desde o Next 14.1. O `/test` mede o voltar do navegador, que é o ponto de risco.
