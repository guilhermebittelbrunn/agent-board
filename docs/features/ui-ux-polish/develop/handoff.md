# Handoff: ui-ux-polish

O plano tem quatro fatias (F1 a F4) que rodam em execuções separadas do `/develop`. Cada uma acrescenta a
sua seção aqui. Nada foi commitado nem há branch criada: as mudanças estão no working tree.

## F1 · Fundação Zustand e busca do quadro

Data: 2026-12-02. Plano: `analyze/plan.md`, seções 5 e 7 (F1).

### Blueprint → arquivos

Prefixo `B` = `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards`.

| item do blueprint | arquivos |
|---|---|
| dependência | `apps/app/package.json` (`zustand`), `pnpm-lock.yaml` |
| `boardDragStore` | `B/(stores)/boardDragStore.ts` (novo) |
| `boardSearchStore` (provider) | `B/(stores)/boardSearchStore.tsx` (novo) |
| `BoardSearchProvider` sem `createContext` | `B/(components)/BoardSearchProvider.tsx` |
| gatilho lê por seletor | `B/(components)/BoardSearchTrigger.tsx` |
| diálogo lê `open`/`setOpen` da store; itens separados do filtro (R5) | `B/(components)/BoardSearchDialog.tsx` |
| `BoardColumns` sem `useState` de arraste | `B/(components)/BoardColumns.tsx` |
| `BoardColumn` lê `isDropTarget` por seletor | `B/(components)/BoardColumn.tsx` |
| `isCardInColumn` aceita o card reduzido da store | `B/(components)/groupCardsByColumn.ts` (só o tipo do parâmetro) |
| `useCallback` nos hooks de formatação (R5) | `apps/app/shared/lib/formatDisplayDateTime.ts` |
| regra documentada (5.5) | `apps/app/CLAUDE.md` (seção "Estado de interface (Zustand)"), `docs/review-checklist.md` (três itens na seção 2) |
| testes | `apps/app/__tests__/boardDragStore.test.ts` (novo), `apps/app/__tests__/boardRenderCounts.test.tsx` (novo), `apps/app/__tests__/boardSearch.test.tsx` (estendido) |

### Contrato

Nenhum DTO, action do SDK ou rota da API mudou. A API pública que sai dos componentes mudou em três pontos,
todos dentro de `boards/`:

- `useBoardSearch` (exportado de `BoardSearchProvider.tsx`) deixou de existir. O único consumidor era o
  `BoardSearchTrigger`. O lugar novo é `useBoardSearchStore(selector)`, que devolve `null` fora do provider.
- `BoardSearchDialog` agora recebe só `boardId`; `open` e `onOpenChange` vêm da store.
- `BoardColumn` perdeu a prop `isDropTarget`; `ColumnCard` perdeu `isDragging` e `canDrop`. O único lugar
  que monta os dois é o `BoardColumns`.

### Códigos de erro novos

Nenhum. Nenhuma chave de i18n nova nesta fatia.

### Desvios do plano

- **`zustand` em `^5.1.0`, não `^5.0.8`.** O `pnpm --filter app add zustand@^5.0.8` resolveu a 5.1.0 e
  gravou `^5.1.0`. A faixa cobre a do plano; deixei como o pnpm escreveu para o especificador bater com o
  lockfile.
- **`canDropOn` ficou no próprio `BoardColumns.tsx`, sem `boardDrop.ts`.** O plano previa o arquivo novo
  porque `BoardColumn` e `ColumnCard` assinariam `canDrop` por seletor. Nenhum dos dois usa `canDrop` para
  desenhar: o valor só serve dentro do `onDragOver`. Pela própria convenção (5.1, "valor só usado num handler
  é lido com `getState()`"), o handler chama `canDropOn(useBoardDragStore.getState().dragging, grouped,
  canTrigger)` e ninguém assina. Efeito: começar um arraste não re-renderiza os cards de Tarefas, que
  assinariam `canDrop`. Com a função usada num só arquivo, um módulo à parte não se pagava.
- **`reset()` no cleanup do `BoardColumns`, não do `BoardClient`.** O `BoardColumns` é quem usa a store de
  arraste e desmonta quando o board muda. A F3 mexe no `BoardClient` para zerar as stores de anúncio e de
  diálogo e pode mover este `reset()` para lá se quiser um lugar só.
- **Card arrastado buscado na hora de soltar.** A store guarda só `id`, `slug`, `lane` e `stageKey`, como no
  plano. No `drop`, o `BoardColumns` procura o card completo em `columns` com `flatMap().find()`, sem o
  `useMemo` de `cardsById` do pseudo-diff: roda uma vez por soltura e não precisa de cache. Se o poll tirar o
  card do quadro no meio do arraste, soltar não faz nada.
- **Atalho ⌘K num componente `BoardSearchShortcut`** dentro de `BoardSearchProvider.tsx`. O efeito do teclado
  precisa da store, que só existe abaixo do `BoardSearchStoreProvider`.
- **Texto do vazio da busca usa `deferredQuery`.** Os grupos filtram por `deferredQuery`; se a frase "Nada
  encontrado para …" usasse `query`, ela poderia citar um texto diferente do que a lista filtrou por um
  frame.
- **Contagem de render por coluna com `Profiler`.** O plano previa embrulhar `BoardColumn` num `vi.mock` que
  incrementa um contador. Como a coluna agora assina a store por conta própria, ela re-renderiza sem o
  embrulho re-renderizar, e o contador marcaria zero. O `vi.mock` envolve a coluna real num `React.Profiler`
  com `id = column.id`, que conta todo commit dentro da coluna, incluindo o de um card dela. Por isso o
  cenário 1 conta a coluna Tarefas (o card arrastado é dela) e o cenário 3 conta Tarefas e Concluído. Os cards
  continuam contados pelo embrulho de `BoardCardItem`, porque quem assina `isDragging` é o `ColumnCard`, pai
  dele.
- **Mocks estáveis no `boardSearch.test.tsx`.** Os mocks de `useFormatDisplayDateTime` e `useFindBoardById`
  devolviam objeto ou função nova a cada render, o que invalidava o memo dos itens no teste (o React Query
  devolve `data` estável). Passaram a devolver o mesmo valor.

### Pendências e decisões em aberto

Nenhuma bloqueante. Para a F3: o cenário 4 do `boardRenderCounts.test.tsx` (poll com um card alterado)
ainda não existe, como previsto no plano.

### Validação

| gate | comando | resultado |
|---|---|---|
| typecheck | `pnpm --filter app typecheck` | sem erro |
| lint/format | `pnpm check` | `Checked 1247 files`, nenhum erro |
| testes do app | `pnpm --filter app test` | 142 arquivos, 1228 testes, todos passando |
| testes da fatia | `NODE_ENV=test npx vitest run boardDragStore boardRenderCounts boardSearch boardColumnsMove boardSectionNav` (em `apps/app`) | passando |
| `apiErrors` | não se aplica | nenhum `error.code` novo |

Contagens depois da mudança, com `RENDER_COUNT_REPORT=1 NODE_ENV=test npx vitest run boardRenderCounts` em
`apps/app` (6 colunas: Rascunhos, Não prontas, Tarefas, Análise, Executando, Concluído; 10 cards por coluna):

| cenário | renders de card | cards distintos | commits de coluna | colunas distintas |
|---|---|---|---|---|
| 1 `dragstart` num card de Tarefas | 1 | 1 | 1 | 1 (Tarefas) |
| 2 `dragover` em Análise, Executando, Concluído | 0 | 0 | 5 | 3 |
| 3 `drop` em Concluído | 1 | 1 | 2 | 2 (Tarefas, Concluído) |

A contagem de antes (em `origin/main`) não foi medida aqui; ela é do `/test` (plano, seção 5.4).

Busca: o teste "builds the items once and only filters them while typing" digita cinco valores e afirma zero
chamadas de `cardSearchItems` depois da abertura. Não rodei o mesmo teste no código antigo.

Skills de design: a F1 não muda marcação, classe nem copy de nenhuma tela; o JSX do quadro e da busca desenha
o mesmo de antes. Por isso `hallmark`, `frontend-design`, `ui-ux-pro-max`, `anti-ui-slop`, `emil-design-eng` e
`animation-vocabulary` não foram acionadas nesta fatia. `vercel-react-best-practices` guiou os seletores
(`rerender-defer-reads`, `rerender-derived-state`, `rerender-use-deferred-value`), e `ponytail` guiou os
desvios acima. Não subi o app.

### A verificar no `/test`

- Arrastar entre colunas, para Tarefas e dentro de Tarefas move e reordena como antes, com realce da
  coluna-alvo e card semitransparente. Repro: quadro com cards em Tarefas e numa etapa, arrastar com o mouse
  em claro, escuro e 390 px. Medido só em jsdom (`boardColumnsMove.test.tsx`, 17 testes passando).
- Soltar fora de uma coluna válida limpa o realce. Repro: arrastar sobre Análise e soltar fora do quadro. O
  `dragend` chama `end()`; não testei num browser real, onde a ordem `dragleave`/`dragend` é do navegador.
- ⌘K/Ctrl+K abre e fecha em todas as abas do board, o gatilho abre e Esc devolve o foco. Medido em jsdom
  (`boardSearch.test.tsx`, 22 testes); a passada por aba é do `/test`.
- Trocar de board no meio de um arraste não deixa realce no outro board. Repro: arrastar e navegar com o
  teclado (ou voltar no histórico) sem soltar. Não medido.
- Contagens de antes em `origin/main`, com o teste copiado e `RENDER_COUNT_REPORT=1`, para o `report.md`.

### Lacunas de teste conhecidas

- O `boardRenderCounts.test.tsx` não tem o cenário 4 (entra na F3).
- O `useCallback` de `useFormatDisplayDateTime` e `useFormatDisplayTime` não tem teste próprio; o teste da
  busca usa um mock desse hook, então ele não prova a estabilidade do hook real.
- `useBoardSearchStore` fora do provider é coberto só de forma indireta, pelo `boardSectionNav.test.tsx`
  (a nav sem provider continua sem o gatilho).

## F2 · Correções altas e médias do levantamento visual

Data: 2026-12-02. Plano: `analyze/plan.md`, seção 7 (F2), com as seis respostas consolidadas. Evidência de
entrada: `analyze/visual-baseline.md` (V1 a V9, V11 em parte, V12).

### Blueprint → arquivos

Prefixo `B` = `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards`; `S` = `apps/app/shared/components/ui`.

| item | arquivos |
|---|---|
| V1 largura única do cabeçalho | `S/Container.tsx`, `S/PageSkeleton.tsx`, `S/pageLayout.ts` (`PAGE_NARROW_CLASS` passou a incluir `flex flex-1 flex-col`) |
| V2 link de voltar no celular | `S/Header.tsx` (agora `"use client"`), `packages/internationalization/translations/components/ui/breadcrumb.ts` (`backTo`) |
| V3 404 de board e card | `apps/app/lib/server/notFoundIfMissing.ts` (novo), `S/NotFoundPage.tsx` (props `title`, `description`, `action`, `embedded`), `S/NotFoundAction.tsx` (novo), `B/(pages)/[id]/not-found.tsx` (novo), `B/(pages)/[id]/cards/[slug]/not-found.tsx` e `CardNotFoundAction.tsx` (novos), as 11 `page.tsx` de `B/(pages)/[id]`, `apps/app/CLAUDE.md` (seção 404) |
| V4 status traduzidos | `B/(components)/BoardColumnsPreview.tsx`, `B/(components)/cardBlockerMessage.ts` |
| V5 markdown inline na atividade do ciclo | `B/(components)/SpecMarkdown.tsx` (`SpecInlineMarkdown`), `B/(components)/CycleActivity.tsx` (prop `links`), `B/(pages)/[id]/cycles/[cycleId]/CycleDetailClient.tsx` |
| V6 vazio único | `S/EmptyState.tsx` (novo); consumidores `SpecDraftDetail`, `RunnerList`, `CycleSpecPicker`, `CycleDecisions`, `DiscoveryHistory`, `CycleActivity`, `CycleDetailClient` (aviso de ciclo na fila), `account/(components)/PushDeviceList`, `B/(pages)/[id]/activity/BoardActivityClient.tsx` (com título); copy nova do vazio de coluna e de Ciclos |
| V7 regra do ponto | `CardStateBadge`, `DiscoveryStatusBadge`, `ProposalCard`, `DecidedProposalList`, `RunnerList` (saúde), `CycleProgressTable` (estado da spec virou `Badge`), `DraftCardControls`; `cycles.status.finished` = "Concluído", `cycles.itemStatus` com maiúscula, `columns.doneHint` = "Depois do merge" |
| V8 PR aberta | `B/(components)/cardTurnStatus.ts` (`pull_request_open`), `CardTurnBadge.tsx`, `nextStepOf.ts`, `cardRunReason.ts` (sai o ramo do merge e a chave `runReason.awaitingMerge`) |
| V9 nome dos grupos da descoberta | `B/(components)/DiscoveryToggleField.tsx` |
| V11 contagem sem quebra | `B/(components)/NotReadyCards.tsx` |
| V12 novo ciclo sem zero specs | `B/(pages)/[id]/cycles/new/NewCycleClient.tsx` (`submitLabelOf`, botão desabilitado com zero) |
| i18n | `packages/internationalization/translations/apps/app/pages/common/boards.ts` (`notFound.board/card`, `columns.backlog.body`, `columns.empty.other`, `columns.doneHint`, `card.turn.pullRequestOpen`, `cardDetail.nextStep.pullRequestOpen`, `cycles.list.empty`, `cycles.status.finished`, `cycles.itemStatus.*`, `cycles.new.specs.hint`, `cycles.new.submitNone`; removida `card.runReason.awaitingMerge`) |
| testes | novos: `headerBreadcrumbs.test.tsx`, `emptyState.test.tsx`, `notFoundIfMissing.test.ts`; estendidos: `pageShell`, `notFoundPageHomeLink`, `cardBlockerMessage`, `cardNextStep`, `cycleDetailClient`, `newDiscoveryForm`, `newCycleClient`; ajustados à copy nova: `notReadyCards`, `cardPullRequest` |

### Contrato

Nenhum DTO, action do SDK, rota ou `error.code` mudou. Dentro do app mudaram estas assinaturas:

- `NotFoundPage` aceita props opcionais; sem props desenha o mesmo de antes (o `app/not-found.tsx` global não mudou).
- `CycleActivity` exige `links: SpecLinkBase`. O único consumidor é o `CycleDetailClient`.
- `CardTurnStatus` ganhou `{ kind: "pull_request_open" }`. Consumidores: `CardTurnBadge`, `nextStepOf` e `CardNextStep` (este só repassa).
- `cardRunReason` não devolve mais a frase de merge. Os consumidores já tratavam `null`.

### Códigos de erro novos

Nenhum. Sem entrada nova em `apiErrors`.

### Desvios do plano

- **`Header` lê o dicionário sozinho**, sem a prop `backLabel` montada em cada consumidor. O `Breadcrumb` do
  design system já chama `getDictionary()` do cliente, então o `Header` nunca foi componente de servidor; com
  `"use client"` explícito, os 12 consumidores com trilha ganham o link sem edição. O texto vem de
  `components.breadcrumb.backTo` com `replace("{page}", …)`, porque o `fillMessage` mora dentro de `boards/`
  e o `shared` não importa de feature.
- **`breadcrumb.ts` já existia** no i18n (o plano o tratava como novo). A chave `backTo` entrou nele.
- **`NotFoundPage` recebe `action: ReactNode`** em vez de `actionLabel` e `actionHref`. O 404 do card só sabe
  o id do board no cliente (`useParams`), e um `ReactNode` cobre os dois casos sem duas props a mais. O link
  com ícone virou `NotFoundAction`, usado pela página padrão, pelo 404 do board e pelo do card.
- **`notFoundIfMissing` roda antes do `return`**, fora do `if (client)`. Sem cliente não há estado no cache e
  a chamada não faz nada.
- **Selo de rascunho com ponto sempre** (`DraftCardControls`, `dot={status !== "idle"}` virou `dot`). Não
  estava na lista do V7, mas o critério pede ponto em todo estado de card e o rascunho parado ficava sem.
- **`EmptyState` também no aviso de ciclo na fila** do `CycleDetailClient`, que é a oitava nota tracejada
  listada no plano, mesmo não sendo um vazio.
- **Selo "PR aberta" leva ponto e ícone**, como o plano descreve. Fica registrado porque o ícone já marca o
  estado e o par pode parecer redundante na tela; o `/test` decide se pesa.

### Pendências e decisões em aberto

- Board inexistente aberto pela URL de um card cai no 404 do card ("Card não encontrado", "Voltar ao
  quadro"), porque o `not-found.tsx` mais próximo é o do segmento do card. O link leva ao board, que responde
  com o 404 do board. Corrigir pede saber, no 404 do card, qual das duas chaves falhou; deixei como está.
- `cyclesCopy.detail.notFound` e `discoveries.detail.notFound` continuam no dicionário: servem ao erro
  depois da carga (o ciclo some com a tela aberta).

### Validação

| gate | comando | resultado |
|---|---|---|
| typecheck do app | `pnpm --filter app typecheck` | sem erro |
| typecheck do i18n | `pnpm --filter @repo/internationalization typecheck` | sem erro |
| lint/format | `pnpm check` | `Checked 1256 files`, nenhum erro |
| testes do app | `pnpm --filter app test` | 145 arquivos, 1250 testes, todos passando |
| testes do i18n | `pnpm --filter @repo/internationalization test` | 4 arquivos, 33 testes, todos passando |
| `apiErrors` | não se aplica | nenhum `error.code` novo |

O que os testes medem, em jsdom: o cabeçalho fica fora do `max-w-4xl` com `width="narrow"` (Container e
esqueleto); o link de voltar existe com nome "Voltar para …" e classe `md:hidden`, e ancestrais e página
atual têm `hidden md:inline-flex`; `notFoundIfMissing` chama `notFound()` com erro axios 404 e não chama com
sucesso, 500 ou chave sem estado; os grupos da nova descoberta são achados por `getByRole("toolbar" |
"radiogroup", { name: <rótulo> })`; zero specs deixa o botão desabilitado com "Escolha ao menos uma spec";
a atividade do ciclo desenha `code`, `strong` e o link relativo resolvido para
`github.com/<owner>/<repo>/blob/<baseBranch>/…`; o estado da spec na tabela do ciclo é `Badge` com ponto.

Skills de design, uma linha por tela:

- Shell (Configuração, detalhe da descoberta, Novo ciclo, Conta): `hallmark` App screens sobre os tokens da
  `design-overhaul`; só o corpo fica estreito, nada de cor ou fonte nova; foco do link de voltar vem do
  `:focus-visible` global de `globals.css`.
- Trilha no celular: pai imediato como link com chevron `aria-hidden` e nome acessível do dicionário; o H1
  continua dizendo onde a pessoa está.
- 404 de board e card: reaproveita `NotFoundPage`; título, uma frase e uma ação, sem abas e sem código de
  requisição; `embedded` troca o `main` por `div` porque o shell do painel já tem o landmark.
- Vazios: `anti-ui-slop` (estados obrigatórios) e Floor do `hallmark` (sem card dentro de card, sem ícone
  grande centralizado); nota tracejada à esquerda, no topo da região; Ciclos segue no `emptyText` do `Table`.
- Selos: ponto só em estado; papel, contagem, "Fora do índice", "Concluído pela sincronização" e voltas de
  retrabalho ficam sem; pulso só em "Rodando".
- `emil-design-eng`, `frontend-design`, `ui-ux-pro-max` e `design-taste-frontend` não decidiram nada novo
  nesta fatia: não há motion, direção visual ou copy de marca em jogo, e a forma já estava fixada no brief do
  plano (seção 1.8). Não subi o app.

### A verificar no `/test`

- Configuração, descoberta, Novo ciclo e Conta com a navegação na mesma largura das abas largas, sem aba
  cortada, em claro e escuro a 1440 px; o título não pula ao trocar o esqueleto pela página. Medido só por
  classe em jsdom.
- A 390 px, "‹ <pai>" aparece em toda página com trilha e leva ao pai (no card, ao quadro); a lista de boards
  mostra o título. Repro: abrir card, configuração e novo ciclo a 390 px.
- `/pt-br/boards/nao-existe` responde HTTP 404 com o texto do board e "Voltar aos boards"; sem abas, trilha
  do board ou UUID. `/pt-br/boards/<id>/cards/nao-existe` mostra o texto do card e "Voltar ao quadro" com o
  `href` do board. Ciclo e descoberta inexistentes mostram o 404 do board. Repro: `curl -i` nas três URLs com
  o cookie de sessão e conferir o status, depois o browser. Não medido aqui: o `notFound()` foi testado com
  mock de `next/navigation`.
- Erro 500 no prefetch continua no `LoadErrorState`. Repro: derrubar a API depois do login e abrir o board.
- Prévia das colunas no novo board e "Não prontas" sem status em inglês ("Aprovada", "Adiada", "Proposta").
- Atividade do ciclo com `code` renderizado num ciclo real depois do disparo.
- Vazios de Atividade, decisões, histórico de descobertas, Credenciais sem runner, coluna de etapa vazia e
  Ciclos com a copy nova, no topo da região, em claro e escuro.
- Card do executor de teste em Aguardando PR com checks pendentes: selo "PR aberta" e a caixa "O que
  acontece agora" com a frase de espera, no card e no quadro, sem a linha "Aguardando o merge".
- Árvore de acessibilidade da nova descoberta com os grupos nomeados pelo rótulo; trilha cinza do tamanho das
  opções, quebrando a 390 px sem rolagem horizontal.
- "2 specs" numa linha só em "Não prontas".

### Lacunas de teste conhecidas

- Nenhum teste monta uma `page.tsx` do board para provar que o `notFoundIfMissing` está ligado às chaves
  certas nas 11 páginas; a ligação foi conferida lendo o diff (`grep -c notFoundIfMissing` dá 2 em cada uma:
  import e chamada).
- `CardNotFoundAction` e os dois `not-found.tsx` não têm teste próprio.
- O vazio da Atividade com título e o `EmptyState` nos oito consumidores são cobertos pelo teste do
  componente e pelos testes de tela que já existiam, não por um teste novo por tela.

## F3 · Renderização e bundle

Data: 2026-12-02. Plano: `analyze/plan.md`, seções 1.4, 5.2 e 7 (F3).

### Blueprint → arquivos

Prefixo `B` = `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards`.

| item | arquivos |
|---|---|
| `boardAnnouncerStore` (R3) | `B/(stores)/boardAnnouncerStore.ts` (novo), `B/(components)/BoardAnnouncer.tsx` (novo) |
| `stageRunDialogStore` (R4) | `B/(stores)/stageRunDialogStore.ts` (novo), `B/(components)/StageRunDialogs.tsx` (novo), `B/(components)/NewSpecDialogHost.tsx` (novo) |
| `useStageRunDialogs` fino | `B/(components)/useStageRunDialogs.tsx`: devolve só `onCommand`, com identidade estável; disparar e parar escrevem na store |
| `BoardClient` sem anúncio e sem diálogo no estado | `B/(pages)/[id]/BoardClient.tsx`: `renderRunControls`, `cardHref` e `approve` com `useCallback`; `StageRunDialogs` e `NewSpecDialogHost` como irmãos |
| `CardDetailClient` | `B/(pages)/[id]/cards/[slug]/CardDetailClient.tsx`: usa `StageRunDialogs` |
| cards com `memo` (R2) | `B/(components)/BoardColumns.tsx` (`ColumnCard` memorizado, callbacks que recebem o card), `B/(components)/BoardListView.tsx` (`ListCardRow` memorizado), `B/(components)/useScreenColumns.ts` (novo), `apps/app/shared/hooks/useLatest.ts` (novo) |
| `marked.lexer` memorizado (R6) | `B/(components)/SpecMarkdown.tsx` |
| credenciais sem relógio de 1 s (R7) | `B/(hooks)/useExpired.ts` (novo), `B/(pages)/[id]/credentials/BoardCredentialsClient.tsx` |
| runners só quando o `runKey` muda (R10) | `B/(components)/CardNextStep.tsx` |
| imports diretos do design system (R9) | `CardMoveMenu`, `BoardMembersTable`, `BoardStagesTable`, `cycles/BoardCyclesClient` (barrel `components/ui`); os 17 importadores do barrel `components/form/hookform` (ver desvios) |
| `fuse.js` fora (R11) | `apps/app/package.json`, `pnpm-lock.yaml` (`pnpm --filter app remove fuse.js`) |
| testes | novos: `stageRunDialogStore.test.ts`, `useExpired.test.ts`; estendidos: `boardRenderCounts.test.tsx` (cenário 4, anúncio, diálogo), `useStageRunDialogsRunNow.test.tsx`, `cardNextStep.test.tsx`, `newSpecDialog.test.tsx` |

### Contrato

Nenhum DTO, action do SDK, rota ou `error.code` mudou. Nenhum arquivo de `packages/` foi alterado nesta fatia, então não há consumidor fora do `apps/app` afetado. Dentro do app:

- `useStageRunDialogs({ boardId, boardsDictionary })` devolve `{ onCommand }`. Saíram `board`, `cards`, `onAnnounce`, `requestTrigger` e `dialogs`. Consumidores: `BoardClient` e `CardDetailClient`. Quem abre a confirmação de disparo chama `requestTrigger({ card, stageKey, kind })` da store.
- `StageRunDialogs` aceita `board` indefinido e não desenha nada nesse caso. Ele zera as duas stores (diálogo e anúncio) quando desmonta.
- `ColumnCard` e `ListCardRow` recebem `column` e `columnSize` no lugar de `grouped`, e callbacks que recebem o card (`onMoveCard`, `onReorderCard`, `onCardDragStart`, `onDropOnCard`). São internos aos dois arquivos.

### Códigos de erro novos

Nenhum. Nenhuma chave de i18n nova ou alterada.

### Desvios do plano

- **R8 (`useMemo` no valor do `AuthProvider`) não entrou.** O valor do contexto carrega `signIn` e `signOut`, que são o resultado de `useMutation`. No TanStack Query 5.90 esse resultado é um objeto novo a cada render (`useMutation.ts:68`, `return { ...result, mutate, mutateAsync: result.mutate }`). Um `useMemo` com essas dependências recalcula em todo render e não muda nada. Resolver exige outra forma de contexto (por exemplo, separar sessão e ações), o que muda a API do `useAuth` usada por `SignInForm`, `ApiAuthProvider`, `ProfileDropdown`, `useSignedInRedirect` e dois testes. Ficou como decisão em aberto. `packages/auth` não foi tocado.
- **`optimizePackageImports` em `packages/next-config` não entrou.** Cheguei a ligar a opção e rodar o build com o analisador: o barrel `@repo/design-system/components/form/hookform` continuou levando `react-day-picker` para o chunk do quadro. O app importa o design system sempre por subcaminho, e a opção não resolveu esse caso. Reverti a mudança e o teste dela.
- **Barrel do `hookform` trocado por imports diretos nos 17 arquivos que o usavam.** O plano listava só o barrel `components/ui`. Depois de corrigir os quatro imports dele, o analisador ainda mostrava `react-day-picker` (5,8 kB do `DayPicker` mais `date-fns`) num chunk de 143.980 bytes carregado pelo quadro e pelo card. A origem é o `HookFormDateInput`, que o barrel reexporta e nenhum arquivo do app usa. Sem a troca, o critério "chunk do quadro e do card sem `react-day-picker`" não passava.
- **Credenciais sem contagem regressiva.** A tela não mostra contagem: o painel diz "Vale até {hora}" e muda para expirado. O relógio de 1 s servia só para descobrir a expiração. Troquei por `useExpired(expiresAt)`, um `setTimeout` que dispara na hora da expiração. Nada re-renderiza por segundo. O `poll` continua num `useEffect`: ele depende da lista de runners, que vem do mesmo hook que recebe o `poll`, e derivar no render exigiria ler o cache do React Query por fora do hook.
- **`NewSpecDialog` continua montado, fechado, dentro do `NewSpecDialogHost`.** O Radix já não monta o conteúdo do diálogo fechado, então o `<form>` não existe no DOM (`newSpecDialog.test.tsx`, "draws no form while closed"). Desmontar o componente inteiro cortaria a animação de saída. O ganho de R4 vem de o host ser irmão do quadro: abrir e fechar não re-renderiza o `BoardClient`.
- **`BoardCardItem` sem `memo`.** Ele recebe `menu` e `runControls` como JSX criado pelo pai a cada render, então um `memo` nunca evitaria render. O `memo` está no `ColumnCard`, que é o pai.
- **`reset()` das stores de diálogo e anúncio no cleanup do `StageRunDialogs`**, não do `BoardClient`. O componente vive o mesmo tempo que a tela no quadro e no card, e um efeito a mais no `BoardClient` e no `CardDetailClient` estourava o limite de complexidade do Biome nos dois. O `reset()` do arraste continua no `BoardColumns`, como na F1.
- **Colunas estáveis por conteúdo (`useScreenColumns`).** `groupCardsByColumn` cria objetos de coluna novos a cada poll. Sem estabilizar a lista de colunas que o menu "⋯" recebe, o `memo` dos cards não acertaria. O hook compara pelo JSON das colunas (só id, lane, stage, título, comando, modelo e esforço).
- **Callbacks estáveis com `useLatest`** (ref atualizada num `useLayoutEffect`). `onMove`, `onReorder` e as colunas atuais são lidos dentro dos handlers, então o `BoardClient` não precisa estabilizar `moveCard` e `reorderCard`. O mesmo vale para o `isPending` do "Rodar agora" em `useStageRunDialogs`.
- **`stageRunDialogStore` guarda o `opener`** (card e elemento focado) para devolver o foco quando a confirmação fecha. `close()` não o apaga; `takeOpener()` entrega uma vez, no `onCloseAutoFocus`.

### Pendências e decisões em aberto

- R8: decidir se a sessão vale uma mudança na forma do contexto do `packages/auth`, ou se o item sai da fila. Hoje o `AuthProvider` re-renderiza pouco (mudança de usuário, token ou estado das mutations), e em todos esses casos o valor muda de verdade.
- Sem o `optimizePackageImports`, nada impede que os barrels voltem. Se alguém voltar a importar de `components/ui` ou `components/form/hookform`, o peso volta; uma regra de lint (`noBarrelFile` nos consumidores ou `noRestrictedImports`) seria o lugar de travar isso.

### Validação

| gate | comando | resultado |
|---|---|---|
| typecheck do app | `pnpm --filter app typecheck` | sem erro |
| lint/format | `pnpm check` | `Checked 1266 files`, nenhum erro |
| testes do app | `pnpm --filter app test` | 147 arquivos, 1272 testes, todos passando |
| build com analisador | `ANALYZE=true npx next build --webpack` (em `apps/app`) | build passa; ver abaixo |
| `apiErrors` | não se aplica | nenhum `error.code` novo |

Contagens depois da mudança, com `RENDER_COUNT_REPORT=1 NODE_ENV=test npx vitest run boardRenderCounts` em `apps/app` (mesmo quadro da F1: 6 colunas, 10 cards por coluna):

| cenário | renders de card | cards distintos | commits de coluna | colunas distintas |
|---|---|---|---|---|
| 1 `dragstart` | 1 | 1 | 1 | 1 |
| 2 `dragover` em três colunas | 0 | 0 | 5 | 3 |
| 3 `drop` | 1 | 1 | 2 | 2 |
| 4 poll com um card alterado (`b__analyze-4` vira `running`) | 1 | 1 | 7 | 6 |
| anúncio pela store | 0 | 0 | 0 | 0 |
| abrir a confirmação de disparo pela store | 0 | 0 | 0 | 0 |

No cenário 4 as seis colunas re-renderizam porque recebem filhos novos; os cards que não mudaram ficam de fora. O teste afirma que só `b__analyze-4` renderiza, uma vez.

Bundle, lido em `apps/app/.next/analyze/client.html` com um script que percorre os módulos de cada chunk:

- Com o barrel do `hookform` ainda em uso (primeiro build): `recharts` e `embla-carousel` ausentes de todos os chunks do cliente; `react-day-picker` presente em `static/chunks/7234-….js` (143.980 bytes), referenciado pelo quadro, pelo card e por outras onze páginas (entrada, conta e as outras abas do board).
- Depois dos imports diretos (segundo build): `recharts`, `embla-carousel`, `react-day-picker` e `fuse.js` ausentes de todos os chunks do cliente.
- Não medi o build de antes da F3 (com os quatro imports do barrel `components/ui`). O número de antes fica para o `/test`, numa worktree de `origin/main`.

Outros testes desta fatia: `stageRunDialogStore.test.ts` (5 testes: abrir, fechar, `takeOpener` uma vez, Nova spec, `reset`); `useExpired.test.ts` (3 testes, com timers falsos: nenhum render nos 599 s antes da expiração e um render quando expira); `useStageRunDialogsRunNow.test.tsx` (`onCommand` mantém a identidade quando `isPending` muda e ainda bloqueia o clique; parar e disparar abrem pela store); `cardNextStep.test.tsx` (montar, re-renderizar com o mesmo `runKey` e montar de novo não chamam `refetch`); `newSpecDialog.test.tsx` (fechado, sem `<form>` e sem `dialog`).

Skills: `vercel-react-best-practices` (`rerender-memo`, `rerender-defer-reads`, `bundle-barrel-imports`, `rerender-derived-state-no-effect`) e `ponytail` guiaram as escolhas e os desvios acima. A F3 não muda marcação, classe nem copy de nenhuma tela: o `<p aria-live>` do anúncio saiu do `BoardScreen` para o `BoardAnnouncer` com o mesmo elemento e a mesma classe. Por isso as skills de design não foram acionadas. Não subi o app.

### A verificar no `/test`

- Disparar, parar, "Rodar agora" e Nova spec no quadro, na Lista e no card: abrem, fecham e devolvem o foco ao card. Repro: abrir pelo menu "⋯" e pelos botões do card, fechar com Esc e com Cancelar, conferir o elemento focado. Medido só em jsdom, com a store e o `restoreRunDialogFocus` testados à parte; o fluxo inteiro num browser não foi percorrido.
- O leitor de tela anuncia mover, reordenar, disparar e parar com o mesmo texto de antes. Repro: árvore de acessibilidade ou VoiceOver depois de cada ação no quadro.
- Trocar de board com uma confirmação aberta não leva a confirmação para o outro board. Repro: abrir a confirmação de disparo e voltar no histórico.
- Com um run ativo, o poll atualiza o card alterado e os outros não piscam. Repro: React DevTools Profiler com "Highlight updates" durante o poll de cards.
- Credenciais: gerar um código, esperar a expiração e ver "expirado" aparecer na hora; o poll de runners liga com o código aberto e desliga quando o runner registra. Repro: gerar código no emulador e acompanhar a aba de rede.
- Abrir um card e voltar a ele sem mudança de run ou turno não busca `/runners` de novo; mudar o turno busca. Repro: aba de rede ao navegar entre quadro e card.
- Login e logout continuam funcionando (`packages/auth` não mudou nesta fatia).
- Contagens de antes em `origin/main` com `RENDER_COUNT_REPORT=1`, e o build com analisador em `origin/main`, para o `report.md`.

### Lacunas de teste conhecidas

- Nenhum teste monta o `BoardClient` inteiro; o anúncio e a confirmação "sem re-render do quadro" são provados no `boardRenderCounts.test.tsx` só para o `BoardColumns`. Que o `BoardClient` não assina as duas stores foi conferido lendo o código.
- `StageRunDialogs` e `NewSpecDialogHost` não têm teste próprio; o comportamento dos diálogos é coberto pelos testes de `TriggerStageDialog`, `newSpecDialog` e da store.
- `useScreenColumns` e `useLatest` são cobertos de forma indireta pelo cenário 4 e pelo teste de identidade do `onCommand`.
- A `ListCardRow` memorizada não tem contagem de render própria; `boardListView.test.tsx` continua passando.

## F4 · Motion e acessibilidade

Data: 2026-12-02. Plano: `analyze/plan.md`, seções 1.5, 1.6 e 7 (F4), com a resposta 6 (fade do card movido).

### Blueprint → arquivos

Prefixo `B` = `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards`; `DS` = `packages/design-system`.

| item | arquivos |
|---|---|
| M1 recolher e expandir com altura animada | `DS/styles/globals.css` (`--animate-collapsible-down/up` e keyframes sobre `--radix-collapsible-content-height`), `DS/components/ui/collapsible.tsx` (`overflow-hidden` e as duas animações no `CollapsibleContent`, que agora repassa `className`) |
| M2 reduced motion no switch e no ícone de tema | `DS/styles/globals.css` (bloco `prefers-reduced-motion`: `switch-thumb` e `mode-toggle-icon` só transicionam cor e opacidade; `collapsible-content` sem animação), `DS/components/ui/mode-toggle.tsx` (`data-slot="mode-toggle-icon"` nos dois ícones) |
| M3 um giro de chevron | `DS/components/ui/accordion.tsx`, `B/(components)/NotReadyCards.tsx`, `B/(components)/RunnerRegistrationPanel.tsx`; `BoardListView.tsx` já estava em `duration-150 ease-(--ease-out)` |
| M4 realce da coluna-alvo | `B/(components)/BoardColumn.tsx` (`transition-[background-color,outline-color] duration-150 ease-(--ease-out)`) |
| M5 barra de progresso por escala | `B/(components)/CycleSummary.tsx` (`scaleX` com `origin-left`, 200 ms) |
| M6 placeholder de imagem | `DS/components/ui/responsive-image.tsx` (`bg-muted motion-safe:animate-pulse`, fade de 200 ms) |
| Pergunta 6, card movido | `B/(stores)/boardDragStore.ts` (`arrived` e `arrive()`), `B/(components)/BoardColumns.tsx` (marca a chegada ao soltar e no menu "⋯"; `ColumnCard` lê `hasArrived` por seletor), `B/(components)/BoardCardItem.tsx` (prop `hasArrived`: `motion-safe:animate-in fade-in-0 zoom-in-98`, com a duração e a curva que o card já tinha, 150 ms e `--ease-out`) |
| A1 "Novo board" como link | `B/(pages)/(home)/BoardsListClient.tsx` (`Link` com `buttonVariants()`, sai o `useRouter`) |
| A2 `autocomplete` | `apps/app/app/[locale]/(authenticated)/(common)/(pages)/account/(components)/AccountProfileForm.tsx` |
| A3 regiões vivas | `B/(components)/DiscoveryDetailHeader.tsx`, `B/(components)/CycleSummary.tsx` |
| A4 foco no painel de aba | `DS/components/ui/tabs.tsx` |
| A6 foco no fechar | `DS/components/ui/dialog.tsx`, `DS/components/ui/sheet.tsx` |
| A7 `touch-action` | `DS/styles/globals.css` (camada base: `a`, `button`, `input`, `label`, `select`, `textarea`, `[role="button"]`) |
| A8 `title` no texto cortado | `B/(components)/BoardCardItem.tsx` (título do card), `B/(components)/BoardColumn.tsx` (título, chave de etapa removida e a linha comando · modelo · esforço), `apps/app/shared/components/ui/Header.tsx` (link de voltar, ancestrais e página atual) |
| A12 sem seleção de texto no arraste | `B/(components)/BoardCardItem.tsx` |
| A13 busca sem sugestão | `B/(components)/BoardSearchDialog.tsx` (`autoComplete="off"`, `spellCheck={false}`) |
| A15 reticências | `packages/internationalization/translations/components/ui/select.ts` (`"Buscar…"`), `.../apps/app/pages/common/account.ts` (`displayNamePlaceholder`) |
| testes | novos: `DS/__tests__/collapsibleMotion.test.tsx`, `DS/__tests__/tabsFocus.test.tsx`, `apps/app/__tests__/boardsList.test.tsx`, `apps/app/__tests__/accountProfileForm.test.tsx`, `apps/app/__tests__/liveStatusRegions.test.tsx`; estendidos: `boardColumnsMove.test.tsx` (entrada do card movido), `boardDragStore.test.ts` (`arrive`) |

### Contrato e raio de impacto

Nenhum DTO, action do SDK, rota ou `error.code` mudou.

O que muda em `packages/design-system` vale para todo consumidor. O único app que importa o design system é o `apps/app`:

- `CollapsibleContent` (ganhou `overflow-hidden` e as animações): `NotReadyCards`, `BoardListView`, `RunnerRegistrationPanel`.
- `TabsContent` (anel de foco): `CardDetailClient`, `AccountTabs`.
- Botão de fechar do `DialogContent`: os 12 diálogos do app (`StopCycleDialog`, `SpecDraftActions`, `NewSpecDialog`, `ArtifactImageGallery`, `DiscardProposalDialog`, `StopRunDialog`, `BoardSearchDialog`, `ScheduledTaskDialog`, `RemoveScheduledTaskDialog`, `ChangeMemberRoleDialog`, `TriggerStageDialog`, `RevokeRunnerDialog`) e o `command.tsx` do design system. Quem passa `showCloseButton={false}` não muda.
- `SheetContent`: só o `sidebar.tsx`, que o app não importa.
- `ModeToggle`: `Navbar`, a landing (`page.tsx`) e um `layout.tsx`.
- `ResponsiveImage`: só o `image-upload-input.tsx` (foto da conta) o importa.
- `AccordionTrigger`: nenhum consumidor no app.
- `globals.css`: `touch-action` vale para todo controle do app; as regras de reduced motion valem para todo `Switch` (inclusive o `HookFormSwitch`).

Dentro do app: `BoardCardItem` ganhou a prop opcional `hasArrived`; `boardDragStore` ganhou `arrived` e `arrive(cardId, columnId)`, e `end()` passou a limpar só `dragging` e `dropColumnId`.

### Códigos de erro novos

Nenhum. Sem entrada nova em `apiErrors`. Nenhuma chave de i18n nova: as regiões vivas reaproveitam o texto do `DiscoveryStatusBadge` e o rótulo do contador que a tela já mostra.

### Desvios do plano

- **Fade do card movido só no quadro, não na Lista.** A resposta 6 fala do card que chega numa coluna. A Lista também remonta a linha movida, mas é outra vista; ficou fora para não espalhar a store em mais um componente.
- **A chegada é marcada com a coluna de destino.** A store guarda `{ cardId, columnId }` e o `ColumnCard` só anima quando os dois batem. Sem a coluna, o card de origem ganharia a classe por um instante, antes do cache otimista tirá-lo dali, e piscaria a partir da opacidade zero. Pela mesma razão o card que o poll move não anima (teste "stays still when the poll moves a card").
- **`end()` não limpa mais a chegada.** O navegador dispara `dragend` depois do `drop`, e o card ainda pode estar montado na origem nesse momento; se `end()` zerasse a chegada, o soltar com o mouse nunca animaria. Quem limpa é o `reset()`, quando o quadro desmonta.
- **`select-none` sempre que o card é arrastável**, não só durante o arraste. A classe aplicada depois do `dragstart` chega tarde, porque a seleção começa no mesmo gesto. O custo é não selecionar o título do card no quadro para copiar; o título continua selecionável na página do card.
- **A3 na descoberta lê o selo, não o título.** O plano citava `DiscoveryDetailHeader.tsx:44`, que é o H1 com a data. A página de detalhe não mostra o status em lugar nenhum. A região viva `sr-only` desenha o mesmo `DiscoveryStatusBadge` da lista ("Pesquisando", "2 para decidir", nada quando termina sem pendência). A falha já sai num `role="alert"` (`DiscoveryNotices`).
- **A15 sem a terceira reticência.** O placeholder do motivo de descarte (`boards.ts`, "Por que esta proposta não entra?") termina em ponto de interrogação; reticência depois dele não cabe. Mudaram "Buscar…" e "Como você quer ser chamado…".
- **Testes de CSS no design system.** O plano estendia `boardThemeTokens.test.ts` (do app) para ler o `globals.css`. Os tokens moram no design system, então as asserções ficaram em `collapsibleMotion.test.tsx`, junto do componente, como o `themeContrast.test.ts` já faz.
- **`tabsFocus.test.tsx` cobre também o fechar do diálogo** (anel só com `focus-visible:`), que o plano não testava.
- **Testes a mais para as regiões vivas** (`liveStatusRegions.test.tsx`), também fora da tabela do plano.

### Decisões de motion

As skills de motion (`emil-design-eng`, `animation-vocabulary`, a lista de dez padrões de `.claude/skills/review-animations/SKILL.md`) conferiram cada animação. Os nomes usados abaixo vêm do `animation-vocabulary`.

| animação | nome | duração e curva | conferência |
|---|---|---|---|
| card que chega na coluna | scale in (fade com `scale` 0.98 → 1) | 150 ms, `--ease-out` | entrada com ease-out e escala acima de 0.9; keyframe roda uma vez na montagem, então não precisa ser interrompível; só `opacity` e `transform`; desligada com reduced motion por `motion-safe:` |
| recolher e expandir | accordion / collapse | 200 ms abre, 150 ms fecha, `--ease-out` | altura medida do Radix, a exceção aceita na regra 7; saída mais curta que a entrada; sem animação com reduced motion |
| chevron | rotate | 150 ms, `--ease-out` | uma só em quatro lugares |
| realce da coluna-alvo | transição de cor | 150 ms, `--ease-out` | só `background-color` e `outline-color`; cor não é movimento, continua com reduced motion |
| barra do ciclo | scale (`scaleX`, `origin-left`) | 200 ms, `--ease-out` | sai a animação de `width` |
| polegar do switch e ícone de tema com reduced motion | troca instantânea de posição | a cor e a opacidade continuam | segue o comentário do bloco: some deslocamento e escala, a opacidade fica |

Dois pontos ficaram contra a régua das skills e seguem a decisão do plano:

- A regra 8 do `review-animations` pede reduced motion "mais suave, não zero" (manter o fade). A resposta 6 manda desligar o fade do card com reduced motion, e foi o que entrou.
- A regra 2 pede nenhuma animação em ação iniciada pelo teclado. Mover pelo menu "⋯" com o teclado também anima o card que chega. A ação é ocasional (não é atalho repetido) e o fade ajuda a achar onde o card foi parar, que é o propósito da resposta 6. O `/test` pode julgar se incomoda.

Floor do `hallmark` (escopo de componente, sobre os tokens da `design-overhaul`): nenhuma cor ou fonte nova (`frontend-design`: paleta, fonte e acento iguais; o placeholder de imagem troca `gray-*` cru por `bg-muted`); nada de `transition: all`; o único `height` animado é o do collapsible, a exceção da altura medida; foco visível imediato no painel de aba e no fechar do diálogo; reduced motion em toda animação nova. `ui-ux-pro-max` (seções 1, 2 e 7) e `anti-ui-slop` fixaram o contrato desta fatia: anel de foco de 2 px no token `--ring`, `touch-action: manipulation`, `autocomplete` nos campos de pessoa, região viva `polite` só com o texto que muda, e `title` no texto cortado. Nada disso foi visto renderizado.

### Validação

| gate | comando | resultado |
|---|---|---|
| typecheck do app | `pnpm --filter app typecheck` | sem erro |
| typecheck do design system | `pnpm --filter @repo/design-system typecheck` | sem erro |
| typecheck do i18n | `pnpm --filter @repo/internationalization typecheck` | sem erro |
| lint/format | `pnpm check` | `Checked 1271 files`, nenhum erro |
| testes do app | `pnpm --filter app test` | 150 arquivos, 1279 testes, todos passando |
| testes do design system | `pnpm --filter @repo/design-system test` | 18 arquivos, 171 testes, todos passando |
| testes do i18n | `pnpm --filter @repo/internationalization test` | 4 arquivos, 33 testes, todos passando |
| `apiErrors` | não se aplica | nenhum `error.code` novo |

O que os testes medem, em jsdom: o `CollapsibleContent` troca `data-state` e tem as classes `overflow-hidden`, `data-[state=open]:animate-collapsible-down` e `data-[state=closed]:animate-collapsible-up`, e mantém a classe de quem chama; o `globals.css` declara as duas animações com 0.2s e 0.15s, cita os três `data-slot` dentro do bloco de reduced motion e tem `touch-action: manipulation`; o painel de aba tem `focus-visible:ring-2` e o fechar do diálogo não tem nenhuma classe `focus:`; "Novo board" é link com `href` `/pt-br/boards/new` e não existe botão com esse nome; nome, telefone e foto têm `autocomplete` `name`, `tel` e `url`, e a foto tem `autocapitalize="none"` e `spellcheck="false"`; a região viva da descoberta diz "Pesquisando" e depois "2 para decidir", e a do ciclo diz "1 / 3" com o rótulo do contador; depois de soltar um card de etapa em Tarefas, só ele ganha `motion-safe:animate-in` na coluna nova, e o card que o poll move não ganha. Os testes não veem a animação tocar: jsdom não roda CSS.

### A verificar no `/test`

- Recolher e expandir "Não prontas", as seções da Lista e os primeiros passos do runner: abre em 200 ms, fecha em 150 ms, sem cortar conteúdo nem saltar no fim. Repro: DevTools, painel Animations, em claro e escuro. Conferir também se o `overflow-hidden` corta o anel de foco de algum controle na borda dos primeiros passos do runner (as listas do quadro já tinham `overflow-hidden` próprio).
- Com `prefers-reduced-motion: reduce` (emulação do `agent-browser`): o collapsible abre sem animar altura; o polegar do switch e o ícone de tema trocam de lugar sem deslizar, e a cor muda; o card movido aparece sem fade.
- Card movido no quadro com o mouse (soltar em Tarefas e em Concluído) e pelo menu "⋯": o card aparece na coluna nova com o fade de 150 ms; os outros cards e o card que o poll move não animam. Repro: mover e acompanhar no painel Animations. Mover para uma etapa abre a confirmação; o fade só toca quando o card chega depois do disparo. Se a confirmação for cancelada, a chegada fica marcada até o quadro desmontar, e o card só animaria se o poll o levasse para aquela mesma etapa; não reproduzi.
- Realce da coluna-alvo aparecendo e sumindo em 150 ms no arraste; barra de progresso do ciclo crescendo por escala.
- Placeholder de imagem (foto da conta com rede lenta) com o fundo neutro nos dois temas.
- "Novo board" abre com clique, Cmd/Ctrl+clique e clique do meio em nova aba; leitor de tela anuncia link. A 390 px o texto continua `sr-only` e o ícone segue com o nome acessível.
- Foco por Tab: anel no painel das abas do card e da conta; o fechar de diálogo mostra anel só pelo teclado, não no clique. Em claro e escuro.
- VoiceOver na descoberta rodando: a mudança "Pesquisando" → "N para decidir" é anunciada uma vez; o poll sem mudança não repete. No ciclo, o avanço do contador é anunciado uma vez por mudança.
- Preenchimento automático do navegador em nome, telefone e foto; a busca do board sem histórico nem corretor.
- `title` com o texto completo no título do card cortado em três linhas, no título e no subtítulo da coluna e nos itens da trilha, passando o mouse.
- Arrastar um card não seleciona texto; no celular, botões e links respondem sem o atraso de duplo toque.

### Lacunas de teste conhecidas

- Nenhum teste prova o efeito visual de reduced motion: o teste só confere que os seletores estão no bloco.
- A entrada do card pelo menu "⋯" não tem teste próprio; o teste cobre a chegada por soltura e o `arrive()` é chamado do mesmo jeito nos dois caminhos.
- `title` em `BoardColumn`, `BoardCardItem` e `Header`, `select-none` e os chevrons não têm teste: são atributo e classe sem lógica.
- `ResponsiveImage`, `sheet.tsx` e `mode-toggle.tsx` não ganharam teste novo; o `modeToggle.test.tsx` existente continua passando.

### Fila

Entram na fila desta feature, além do que a seção 1.7 do plano já lista:

- **R8, `useMemo` no valor do `AuthProvider`.** Sai desta fatia por decisão do orquestrador. O valor carrega o resultado de `useMutation`, que é um objeto novo a cada render, então o `useMemo` sozinho não muda nada; resolver pede separar sessão e ações no contexto do `packages/auth` (ver F3).
- **Regra de lint contra os barrels do design system.** Tarefa à parte, por decisão do orquestrador. Sem ela, um import de `components/ui` ou `components/form/hookform` traz de volta `recharts`, `embla-carousel` e `react-day-picker` para o chunk do quadro (ver F3).
- **Fade do card movido na Lista.** Mesmo mecanismo da store, na `ListCardRow`.

## Resumo geral

As quatro fatias estão no working tree, sem commit e sem branch.

| fatia | o que entrou |
|---|---|
| F1 | Zustand, store do arraste, store da busca por provider, itens da busca construídos uma vez por abertura, convenção em `apps/app/CLAUDE.md` e `docs/review-checklist.md` |
| F2 | V1 a V9, V11 em parte e V12: cabeçalho em largura cheia, voltar no celular, 404 de board e card, status traduzidos, markdown na atividade do ciclo, `EmptyState`, regra do ponto nos selos, PR aberta, grupos da descoberta, novo ciclo sem zero specs |
| F3 | cards com `memo`, stores de anúncio e de diálogos, `marked` memorizado, credenciais sem relógio de 1 s, runners só quando o turno muda, imports diretos do design system, `fuse.js` fora; R8 e `optimizePackageImports` não entraram |
| F4 | M1 a M6, fade do card movido, A1 a A4, A6 a A8, A12, A13 e A15 |

Arquivos por app ou pacote, para o plano de commits (a lista de cada item está na tabela "Blueprint → arquivos" da fatia):

- `apps/app/package.json` e `pnpm-lock.yaml`: `zustand` entra (F1), `fuse.js` sai (F3).
- `packages/design-system`: só a F4 (`globals.css`, `collapsible`, `mode-toggle`, `accordion`, `responsive-image`, `tabs`, `dialog`, `sheet`, dois testes).
- `packages/internationalization`: F2 (`boards.ts`, `breadcrumb.ts`) e F4 (`select.ts`, `account.ts`). O app depende das chaves da F2 para compilar, então o commit de i18n vem antes dos commits do app que as usam ou junto do primeiro deles.
- `apps/app`: F1 a F4. Fora as listas das fatias, a F3 tocou os 17 importadores do barrel `components/form/hookform`.
- Docs: `apps/app/CLAUDE.md` (F1 e F2), `docs/review-checklist.md` (F1).
- `packages/auth` e `packages/next-config` não mudaram.

A verificar no `/test`, consolidado: as listas "A verificar no `/test`" de F1, F2, F3 e F4 acima, mais as contagens de render e o build com analisador em `origin/main` para o "antes" do `report.md` (plano, seção 5.4). Nenhuma afirmação visual ou temporal desta feature foi medida num browser; o app não subiu em nenhuma fatia.

Fila consolidada: a seção 1.7 do plano, mais R8, a regra de lint dos barrels e o fade na Lista (seção "Fila" da F4).
