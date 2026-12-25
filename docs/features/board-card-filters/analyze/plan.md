# Plano: filtros do quadro por vez, estado e ciclo

Spec de origem: [`specs/features/board-card-filters.md`](../../../../specs/features/board-card-filters.md).
Branch: `feat/board-card-filters`. Planejado dentro de um ciclo do board, sem perguntas: cada decisão em aberto
foi tomada pela escada `.claude/cycle-policy.md` → spec → padrão do repo → menor impacto e está registrada na
seção 11.

## 1. Contexto

O quadro já sabe de quem é a vez de cada card (`cardTurn`, `packages/kanban-contract/src/run.ts:349`) e mostra
isso no selo de cada card (`CardTurnBadge`, via `cardTurnStatus` em `boards/(components)/cardTurnStatus.ts:79`).
O que falta é recortar: com dezenas de cards, achar os que esperam por você, os que falharam ou os de um ciclo
exige olhar coluna por coluna. A busca ⌘K (`BoardSearchDialog.tsx`) só acha por texto.

Esta tarefa põe uma barra de filtros acima das colunas, valendo para o quadro e para a lista, com três campos:
vez (você, runner), estado (rodando, aguardando, falhou, PR aberta) e ciclo. O filtro mora na query string, cada
coluna mostra quantos cards sobraram do total, e um botão limpa tudo. A regra de quem passa no filtro é uma
função pura em `@repo/kanban-contract`, usada pelas duas visões.

### 1.1 Corte de MVP (da spec, não re-litigado)

Entra:

- barra de filtros no quadro e na lista: vez, estado e ciclo;
- filtro na query string, de modo que recarregar ou colar o link mantém o recorte;
- contagem filtrada por coluna e botão de limpar;
- `filterCards(cards, filter)` em `@repo/kanban-contract`.

Fica fora: visões salvas por pessoa, filtro por texto livre (a busca ⌘K cobre) e qualquer tratamento de mobile
além de algo simples. Também fica fora ligar os selos de `BoardWaitingCounts` da lista de boards a um link
filtrado; é um passo natural depois, mas a spec não pede.

### 1.2 Apps e camadas

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | módulo novo `cardFilter.ts` (tipo do filtro, `filterCards`, `normalizeCardFilter`, `isCardFilterActive`) + export no barril |
| `packages/sdk` | nenhum. O `CardDTO` já traz `state`, `pendingAsk`, `activeRunId`, `activeRun`, `pullRequest` e `cycleId` (`packages/sdk/src/types/board/card.ts:120-141`) |
| `apps/api` | nenhum. O filtro roda sobre os cards que `useListBoardCards` já carrega inteiros |
| `apps/app` | barra de filtros, leitura e escrita da URL, contagem filtrada nas colunas e seções, bloqueio de reordenar com filtro ativo |
| `packages/internationalization` | bloco `board.filters` e chaves de contagem filtrada em `boards.ts` |
| Infra/env | nenhuma |

### 1.3 Papel no board

Qualquer papel que vê o quadro usa o filtro: ele só esconde o que já chegou ao navegador e não abre dado novo.
Nada muda na autorização. O guard da rota de cards (`requireBoardApi`) continua sendo a única porta para os
dados, e o filtro não manda nada para a API.

### 1.4 Fontes

A spec cita a documentação de filtros do GitHub Projects (campos diferentes combinam em E, valores do mesmo
campo em OU). O canvas de design não tem tela de filtro: o `Main.dc.html` e o `MBoard.dc.html` não mencionam
filtro, então a barra segue os primitivos do design system e o estilo do `BoardViewToggle`. Não houve busca de
referência visual na Uizze (MCP opcional, não usado).

## 2. Dados (Firestore)

N/A. Nenhum campo, coleção, índice ou regra nova. A rota de cards devolve tudo numa chamada
(`card.repository.ts` `listByBoard`, comentário "A board holds tens of specs, and the board screen needs all of
them at once"), então o recorte no cliente vê todos os cards vivos do board.

## 3. Contrato `@repo/sdk`

N/A. Nenhum tipo novo. O card do SDK já é aceito pelas funções do contrato que leem vez e estado:
`cardTurnStatus` passa o `CardDTO` direto para `cardTurn` (`cardTurnStatus.ts:79-84`), e `filterCards` vai pedir
o mesmo formato mais `cycleId`.

## 4. API

N/A.

## 5. Front-end (`apps/app`)

### 5.1 Onde a barra entra

`BoardClient.tsx` monta as duas visões a partir de `grouped` (`BoardClient.tsx:467-470`) e escolhe entre
`BoardListView` e `BoardColumns` (`BoardClient.tsx:226-262`). A barra entra em `BoardScreen`, logo antes da
`<section aria-label={columnsLabel}>`, e só aparece quando o board tem card (`hasCardOnBoard`), a mesma
condição do `BoardViewToggle` (`BoardClient.tsx:561`). Assim, a barra é uma só e vale para as duas visões.

O cabeçalho já está cheio no celular (busca, alternância de visão, sincronizar, pausar, nova spec), por isso a
barra não vai para `headerActions`.

### 5.2 Forma da barra

Componente `BoardCardFilters` (client), uma linha com `flex flex-wrap items-center gap-2`:

```
[Vez ▾] [Estado ▾] [Ciclo ▾]   12 de 40 cards   [Limpar filtros]
```

- Cada campo é um `DropdownMenu` do design system com um `Button variant="outline" size="sm"` como gatilho e
  um `DropdownMenuCheckboxItem` por valor. O item chama `event.preventDefault()` no `onSelect` para o menu
  continuar aberto enquanto a pessoa marca mais de um valor.
- Com valores marcados, o gatilho mostra a quantidade num `Badge` (`Estado 2`) e ganha
  `aria-label` "Estado, 2 selecionados".
- O campo Ciclo só aparece quando há ciclo para escolher (ver 5.5).
- O texto de contagem e o botão Limpar só aparecem com filtro ativo. A contagem fica num `<p role="status">`
  para o leitor de tela anunciar a mudança.
- Com zero resultados, a contagem vira "Nenhum card corresponde aos filtros." e o botão Limpar continua ao lado.

No celular a mesma linha quebra; três gatilhos curtos cabem em 360 px. Não há sheet: a spec põe o sheet como
teto, não como piso, e a barra com quebra de linha já resolve (decisão D6).

Motion: nenhuma animação nova. O `DropdownMenu` já tem a entrada do design system.

Linha de tela (hallmark, escopo App screens):

`Quadro · cards do board filtrados · estados: carregando (barra oculta, o Container mostra o skeleton), vazio
(board sem card: barra oculta, BoardBacklogEmpty como hoje), erro (LoadErrorState, barra oculta), cheio
(barra + colunas com "N de M")` · componentes: `DropdownMenu`, `DropdownMenuCheckboxItem`, `Button`, `Badge`
do `@repo/design-system`.

### 5.3 URL

O app usa nomes de parâmetro em inglês hoje (`?period=` em `metrics/BoardMetricsClient.tsx:117`,
`?section=` em `SectionMenuLayout.tsx:29`, `?tab=` em `AccountTabs.tsx:55`). A spec, porém, fixa o sinal de
pronto como `?vez=voce&estado=falhou`, e a URL é algo que a pessoa vê e cola. A spec vence o padrão do repo na
escada, então os parâmetros ficam em português (decisão D1). Os nomes no código continuam em inglês; só os
tokens da URL são pt-br, mapeados num módulo do app.

| Parâmetro | Valores na URL | Valor no contrato |
|-----------|----------------|-------------------|
| `vez` | `voce`, `runner` | `you`, `runner` |
| `estado` | `rodando`, `aguardando`, `falhou`, `pr-aberta` | `running`, `waiting`, `failed`, `pull_request_open` |
| `ciclo` | id do ciclo | id do ciclo |

Vários valores do mesmo campo vão separados por vírgula (`?estado=falhou,pr-aberta`). O parser também aceita a
chave repetida (`?estado=falhou&estado=pr-aberta`), porque é o que um link montado à mão costuma ter. Token
desconhecido é ignorado; valor repetido entra uma vez. Ao escrever, a ordem é a canônica do contrato, e um
campo vazio some da URL. Os outros parâmetros que estiverem na URL (ex.: `?artifact=` de
`artifactPreviewLink.ts:24`) são preservados.

Escrita: `window.history.replaceState(null, "", href)`, o mesmo do `AccountTabs.tsx:61-67`. O Next mantém o
`useSearchParams` em sincronia com a History API, e a troca não dispara navegação nem refaz o prefetch RSC da
página do board (`page.tsx`). `replaceState` em vez de `pushState`: marcar um filtro não deve encher o histórico
do botão Voltar (decisão D7).

Leitura: `useSearchParams()` em `BoardClient`, com `parseBoardCardFilter(searchParams)` dentro de um `useMemo`.
A página é dinâmica (lê cookie em `resolvePreferredBoardView`), então o SSR já renderiza o recorte certo e não
há diferença de hidratação.

O overlay de detalhe do card (`BoardDetailOverlayProvider.tsx:48-59`) faz `pushState` para a URL do card e
`history.back()` ao fechar, então voltar do card devolve a entrada do quadro com o filtro.

### 5.4 Mapeamento de cada filtro

A vez segue `cardTurn` sem reinterpretar. "Você" em `cardTurn` quer dizer "uma pessoa", não o usuário logado
(`run.ts:345-347`), e é o mesmo critério do selo "Sua vez". Por isso o filtro não precisa do usuário atual nem
do papel.

| Filtro | Casa quando | Por quê |
|--------|-------------|---------|
| vez = você | `cardTurn(card, { requireChecks }) === "you"` | mesmo critério do selo "Sua vez" |
| vez = runner | `cardTurn(...)` é `"runner"` ou `"waiting_runner"` | o selo trata as duas como vez do agente (`turnActor.ts:13-17`); quem filtra "runner" quer ver também o que está na fila esperando runner |
| estado = rodando | `cardTurn(...) === "runner"` | um runner pegou a execução; é o selo "Rodando em …" (`cardTurnStatus.ts:85-86`). Fica distinto de "vez = runner", que inclui a fila |
| estado = aguardando | `displayCardState(card) === "waiting_input"` | pergunta pendente ou `waiting_input`; é o estado "Aguardando você" do selo (`cardEvent.ts:163`) e a contagem `waitingInput` da lista de boards |
| estado = falhou | `displayCardState(card) === "failed"` | card falhou sem pergunta pendente; com pergunta, ele aparece como aguardando |
| estado = PR aberta | `card.pullRequest?.state === "open"` | `PULL_REQUEST_STATES` é `open`, `merged`, `closed` (`pullRequest.ts:6`); PR em rascunho também está `open` e entra |
| ciclo = X | `cycleIdOf(card) === X` | por padrão `card.cycleId`; o app passa o mesmo resolvedor do selo de ciclo (ver 5.5) |

`requireChecks` vem de `pullRequestRequiresChecks(board.config)` (`boardConfig.ts:344`), como já faz o
`CardNextStep.tsx:60`. Sem ele, um card pronto para merge sem checks seria classificado diferente do selo.

Combinação: campos diferentes em E, valores do mesmo campo em OU, campo vazio não restringe (decisão D2, da
referência do GitHub citada na spec).

### 5.5 Ciclo

Ciclo não tem nome: a lista de ciclos o identifica pela data de início (`BoardCyclesClient.tsx:68-72`). O
`BoardClient` já carrega os ciclos (`useListBoardCycles`, `BoardClient.tsx:440`) e já calcula a marca de ciclo de
cada card, inclusive dos que estão na fila de um ciclo ativo com `cycleId` ainda `null`
(`cardCycleMark.ts:41-55`). O filtro usa esse mesmo resolvedor: `cycleIdOf = (card) => cardCycleMark(card,
pendingCycles, pausedCycles)?.cycleId ?? null`. Assim o filtro mostra exatamente os cards que têm o selo daquele
ciclo (decisão D4).

As opções do campo são os ciclos que aparecem em algum card carregado, do mais recente para o mais antigo,
rotuladas "Ciclo de {data}" com `useFormatDisplayDateTime` sobre `startedAt` (ou "Ciclo na fila desde {data}"
sobre `createdAt` quando ainda não começou, como a lista de ciclos faz). Um id que está na URL mas não aparece
em card nenhum (ciclo já encerrado, `cycleId` limpo pela API em `run.repository.ts:1052`) continua marcado e
aparece como "Ciclo encerrado", para a pessoa conseguir desmarcar; ele casa com zero cards. Sem nenhuma opção
nem id na URL, o gatilho Ciclo não aparece.

### 5.6 Contagem por coluna e estado vazio

O filtro é aplicado depois do agrupamento, coluna a coluna, num helper do app `filterGroupedBoard`. Quando o
filtro está inativo ele devolve o mesmo objeto `grouped`, para não quebrar a memoização que o
`boardRenderCounts.test.tsx` mede ("a poll that changes one card re-renders only that card"). Ativo, cada
`GroupedColumn` ganha `total` (cards antes do filtro) e `cards` passa a ser o recorte.

`BoardBacklogEmpty` e `hasCardOnBoard` continuam olhando o `grouped` sem filtro: um filtro sem resultado não pode
mostrar o painel de board vazio.

Todas as colunas continuam na tela com filtro ativo, inclusive as que zeraram; o layout não pula (decisão D5).

| Onde | Sem filtro | Com filtro |
|------|-----------|-----------|
| Cabeçalho da coluna no quadro (`BoardColumn.tsx:160-173`) | `10` visível, "10 cards" no `sr-only` | `3 de 10` visível, "3 de 10 cards" no `sr-only` |
| Seção da lista (`BoardListView.tsx:411-423`) | idem | idem |
| Faixa de Descartados (`DiscardedColumn.tsx:60-68`) | contagem total | contagem filtrada (o rótulo "Mostrar descartados (N)" usa a filtrada) |
| Coluna vazia no quadro (`BoardColumn.tsx:195-203`) | dica da coluna (`emptyHintOf`) | "Nenhum card neste filtro." |
| Seção vazia na lista (`BoardListView.tsx:343-353`) | dica da coluna | "Nenhum card neste filtro." |
| Barra | sem contagem | "12 de 40 cards" ou "Nenhum card corresponde aos filtros." |

Na lista, `SectionBody` testa `isNotReadyColumn` antes de `cards.length === 0` (`BoardListView.tsx:333-354`).
Com filtro, a seção Não prontas pode ficar vazia e `NotReadyCards` receberia lista vazia. A ordem dos dois
testes inverte: sem filtro a coluna Não prontas só existe quando tem card (`groupCardsByColumn.ts:117-119`),
então a mudança não altera o comportamento atual.

### 5.7 Reordenar com filtro ativo

`reorderTo` calcula a nova fila com `reorderedSlugs` sobre os cards da coluna Tarefas que a visão recebeu
(`BoardColumns.tsx:266-279`, e o mesmo em `BoardListView.tsx:479-493`). Com filtro, essa lista é um recorte, e o
índice da tela não corresponde à posição real na fila: a chamada mandaria só os slugs visíveis. Hoje isso só
aconteceria com o filtro de ciclo, porque card em Tarefas não tem execução nem falha, mas o risco é real.

Decisão D8: com filtro ativo, reordenar Tarefas fica bloqueado. As visões recebem `reorderLocked`; com ele,
`queue` do `CardMoveMenu` vai `null` (some "Subir/Descer na fila", `CardMoveMenu.tsx:83-104`), e soltar um card
de Tarefas dentro de Tarefas não faz nada (`BoardColumns.tsx:297-302`). Mover entre colunas continua igual,
porque usa o card e a coluna de destino, não índices.

### 5.8 Atualização ao vivo

Os cards chegam por polling (`useListBoardCards`). Um card que sai do recorte (ex.: termina de rodar com filtro
"rodando") some da tela na próxima leitura. É o esperado e vai para o roteiro do `/test`.

## 6. i18n (pt-br)

Arquivo `packages/internationalization/translations/apps/app/pages/common/boards.ts`, dentro de `board`:

```ts
columns: {
    // ...existentes (countOne/countOther em boards.ts:480-481)
    countFiltered: "{count} de {total}",
    countFilteredLabel: "{count} de {total} cards",
    empty: {
        // ...existentes
        filtered: "Nenhum card neste filtro.",
    },
},
filters: {
    label: "Filtros do quadro",
    selected: "{field}, {count} selecionados",
    selectedOne: "{field}, 1 selecionado",
    showing: "{count} de {total} cards",
    none: "Nenhum card corresponde aos filtros.",
    clear: "Limpar filtros",
    turn: {
        label: "Vez",
        you: "Sua vez",
        runner: "Vez do runner",
    },
    status: {
        label: "Estado",
        running: "Rodando",
        waiting: "Aguardando você",
        failed: "Falhou",
        pullRequestOpen: "PR aberta",
    },
    cycle: {
        label: "Ciclo",
        startedAt: "Ciclo de {date}",
        queuedAt: "Ciclo na fila desde {date}",
        ended: "Ciclo encerrado",
    },
},
```

Os rótulos de estado repetem as palavras que o card já mostra ("Rodando", "Aguardando você", "Falhou",
"PR aberta" em `boards.ts:694-711`), para o filtro e o selo falarem a mesma língua. Nenhum `error.code` novo,
então nada em `apiErrors`.

## 7. Autorização e segurança

Nada muda no servidor. O filtro é uma visão sobre dado que o guard já liberou. Manipular a URL (`?ciclo=<id de
outro board>`) só produz zero resultados: o filtro nunca busca nada pelo id, só compara com o `cycleId` dos cards
já carregados. Token estranho na URL é descartado no parse e nunca vai para o DOM como texto.

## 8. Testes (Vitest)

Todos no nível de unidade ou componente com jsdom. Nenhum precisa de emulador nem de app de pé.

| Arquivo | Nível | O que prova |
|---------|-------|-------------|
| `packages/kanban-contract/__tests__/cardFilter.test.ts` | unidade | filtro vazio devolve todos na mesma ordem; cada valor de vez e de estado; `waiting_runner` entra em vez = runner e não em estado = rodando; OU dentro de um campo (`falhou` + `pr-aberta`); E entre campos (vez = você E estado = falhou exclui o card que só falhou ou só é sua vez porque espera merge); E com ciclo; `cycleIdOf` sobrescreve `card.cycleId`; `requireChecks` muda o resultado de vez = você para card pronto para merge sem checks; `normalizeCardFilter` deduplica, ordena e descarta valor desconhecido; `isCardFilterActive` |
| `apps/app/__tests__/boardCardFilterParams.test.ts` | unidade | `?vez=voce&estado=falhou` vira `{ turns: ["you"], statuses: ["failed"], cycleIds: [] }`; vírgula e chave repetida; token desconhecido ignorado; serializar preserva `artifact` e remove campo vazio; ida e volta estável |
| `apps/app/__tests__/filterGroupedBoard.test.ts` | unidade | filtro inativo devolve a mesma referência; ativo põe `total` e recorta `cards`; soma `matched`/`total` |
| `apps/app/__tests__/boardCardFilters.test.tsx` | componente | marcar "Falhou" chama `history.replaceState` com `?estado=falhou`; segundo valor vira `falhou,pr-aberta`; "Limpar filtros" remove os três parâmetros e mantém os outros; contagem "N de M cards" e o texto de nenhum resultado; gatilho Ciclo some sem opção; opção "Ciclo encerrado" para id só da URL |
| `apps/app/__tests__/boardColumnsMove.test.tsx` (estender) | componente | com `reorderLocked`, o menu do card de Tarefas não oferece subir/descer e soltar dentro de Tarefas não chama `onReorder` |
| `apps/app/__tests__/boardListView.test.tsx` (estender) | componente | seção com `total` mostra "3 de 10"; seção Não prontas vazia com filtro mostra "Nenhum card neste filtro." |

`boardRenderCounts.test.tsx` deve continuar passando sem mudança; é ele que prova que o caminho sem filtro não
perdeu memoização.

## 9. O que o `/test` vai percorrer

Seed do emulador (`pnpm emulators` + `pnpm seed`) com um board que tenha, no mínimo, um card falho, um com
pergunta pendente, um com PR aberta e um num ciclo. Se o seed não tiver todos, o `analista-qa` produz os estados
pelo runner `fake` ou registra como não verificado o que não conseguir.

Fluxos:

1. Abrir `/{locale}/boards/<id>?vez=voce&estado=falhou` direto: só cards que são sua vez e falharam, nas duas
   visões (alternar quadro e lista sem perder o filtro). É o sinal de pronto da spec.
2. Marcar Estado → Falhou e depois PR aberta pela barra: a URL vira `?estado=falhou,pr-aberta`, as colunas
   mostram "N de M", recarregar mantém o recorte.
3. Filtrar por ciclo e conferir que os cards com o selo daquele ciclo, inclusive os "na fila", aparecem.
4. Combinação sem resultado (ex.: `?estado=rodando` com nada rodando): "Nenhum card corresponde aos filtros.",
   colunas com "Nenhum card neste filtro.", o painel de board vazio não aparece; "Limpar filtros" volta ao
   quadro inteiro.
5. Com filtro ativo, abrir o menu de um card em Tarefas: sem "Subir/Descer na fila". Mover entre colunas continua
   funcionando.
6. Abrir um card pelo quadro filtrado e fechar o overlay: o filtro continua na URL e na tela.
7. URL manipulada: `?estado=xyz&vez=` e `?ciclo=inexistente`. A primeira mostra o quadro inteiro; a segunda
   mostra "Ciclo encerrado" marcado e zero cards.

Temas e tamanhos: claro, escuro e celular (360 px). No celular, conferir que a barra quebra sem rolagem
horizontal e que o menu de checkbox abre e fecha pelo toque.

Não observável sem infra externa: nenhum item. PR aberta depende de um card com `pullRequest`, que o seed ou o
runner `fake` precisam produzir; se não houver, o critério vira não verificado.

## 10. Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **Link com filtro abre o recorte nas duas visões**
  Abrir a página do board com `?vez=voce&estado=falhou` mostra só os cards cuja vez é de uma pessoa e cujo estado
  exibido é falhou, tanto no quadro quanto na lista. Alternar a visão pelo `BoardViewToggle` não perde o filtro,
  porque ele está na URL e a visão está no cookie.

- [ ] **E entre campos, OU dentro do campo**
  `?estado=falhou,pr-aberta` mostra cards que falharam ou têm PR aberta. `?vez=runner&estado=pr-aberta` mostra só os
  que satisfazem os dois. Campo ausente ou vazio não restringe nada, e o teste de unidade do contrato cobre as
  duas combinações.

- [ ] **Vez segue o selo do card**
  "Sua vez" casa exatamente com os cards que exibem o selo "Sua vez" ou "Falhou" (pergunta, falha, aprovação ou
  merge pendente). "Vez do runner" inclui cards rodando e cards na fila esperando runner. Um card pronto para merge
  num board com `pullRequestRequiresChecks` desligado segue a mesma regra do selo.

- [ ] **Estado usa o estado exibido**
  "Aguardando você" inclui card com pergunta pendente mesmo que o `state` gravado seja outro. "Falhou" exclui card
  falho que tem pergunta pendente, que aparece em aguardando. "Rodando" não inclui card só na fila.

- [ ] **PR aberta só com PR em `open`**
  Card com PR em rascunho aberta entra; PR `merged` ou `closed` não entra; card sem `pullRequest` não entra.

- [ ] **Ciclo casa com o selo de ciclo**
  Filtrar um ciclo mostra os cards que rodam nele e os que estão na fila dele ainda sem `cycleId`. As opções são
  rotuladas pela data do ciclo. Um id de ciclo que só existe na URL aparece como "Ciclo encerrado", marcado, e
  resulta em zero cards. Sem ciclo em card nenhum e sem id na URL, o gatilho Ciclo não aparece.

- [ ] **URL é a fonte do filtro**
  Marcar e desmarcar valores atualiza a URL sem recarregar a página e sem criar entrada nova no histórico.
  Recarregar ou colar o link reproduz o mesmo recorte. Parâmetros alheios ao filtro, como `artifact`, são
  preservados. Token desconhecido, valor repetido ou parâmetro vazio são ignorados sem erro.

- [ ] **Contagem por coluna**
  Com filtro ativo, o cabeçalho de cada coluna (quadro) e de cada seção (lista) mostra "N de M", e o leitor de
  tela ouve "N de M cards". Sem filtro, a contagem volta ao formato atual. A faixa de Descartados mostra a contagem
  filtrada.

- [ ] **Estado vazio do filtro**
  Quando o filtro não acha nada, a barra diz "Nenhum card corresponde aos filtros.", cada coluna mostra "Nenhum card
  neste filtro." e o painel de board vazio (`BoardBacklogEmpty`) não aparece. A seção Não prontas da lista também
  mostra a mensagem em vez de uma lista vazia.

- [ ] **Limpar filtros**
  O botão aparece só com filtro ativo, remove `vez`, `estado` e `ciclo` da URL e devolve o quadro inteiro. Clicar
  duas vezes seguidas não gera erro nem entrada de histórico.

- [ ] **Reordenar bloqueado com filtro**
  Com qualquer filtro ativo, cards em Tarefas não oferecem subir ou descer na fila, e arrastar dentro de Tarefas
  não chama a API de reordenar. Mover um card para outra coluna continua funcionando, inclusive o disparo de etapa.

- [ ] **Atualização ao vivo respeita o filtro**
  Um card que deixa de casar com o filtro depois do polling some da coluna e a contagem "N de M" se ajusta, sem
  recarregar.

- [ ] **Overlay do card preserva o filtro**
  Abrir um card a partir do quadro filtrado e fechar o overlay volta ao quadro com o mesmo filtro na URL e na tela.

- [ ] **Sem filtro, nada muda**
  Sem os parâmetros, o quadro e a lista renderizam como antes: contagens no formato atual, dicas de coluna
  originais, reordenar liberado e a mesma quantidade de renderizações medida em `boardRenderCounts.test.tsx`.

- [ ] **Tema e tamanho**
  A barra, os menus de checkbox e o selo de quantidade ficam legíveis no claro e no escuro. No celular (360 px) a
  barra quebra em linhas sem rolagem horizontal e os menus abrem pelo toque.

- [ ] **Sem chamada nova à API**
  Aplicar ou limpar filtros não dispara requisição além do polling normal de cards e ciclos.

## 11. Decisões tomadas sem pergunta

| # | Decisão | Regra | Produto |
|---|---------|-------|---------|
| D1 | Parâmetros da URL em pt-br: `vez` (`voce`, `runner`), `estado` (`rodando`, `aguardando`, `falhou`, `pr-aberta`), `ciclo` (id). Diverge de `period`/`tab`/`section` do app, mas a spec fixa `?vez=voce&estado=falhou` como sinal de pronto. Código e contrato em inglês; o mapeamento fica em `boardCardFilterParams.ts` | spec | sim |
| D2 | E entre campos, OU dentro de um campo; campo vazio não restringe | spec | não |
| D3 | Vez segue `cardTurn` sem olhar o usuário logado; "runner" = `runner` + `waiting_runner`. Estado: rodando = `cardTurn` `runner`; aguardando = `displayCardState` `waiting_input`; falhou = `displayCardState` `failed`; PR aberta = `pullRequest.state === "open"` | repo_pattern | sim |
| D4 | Ciclo usa o resolvedor do selo (`cardCycleMark`), incluindo cards na fila do ciclo; opções derivadas dos ciclos que aparecem nos cards, rotuladas pela data; nada de endpoint novo | repo_pattern | não |
| D5 | Colunas zeradas continuam na tela; contagem "N de M" no cabeçalho; vazio por coluna "Nenhum card neste filtro." e aviso na barra | least_impact | sim |
| D6 | Mesma barra no celular, com quebra de linha; sem sheet | least_impact | sim |
| D7 | Escrita da URL com `history.replaceState`, como `AccountTabs`; marcar filtro não cria entrada no histórico | repo_pattern | não |
| D8 | Com filtro ativo, reordenar Tarefas fica bloqueado (`reorderLocked`), porque a fila recortada mandaria só os slugs visíveis | least_impact | não |
| D9 | Barra com `DropdownMenu` + `DropdownMenuCheckboxItem` + `Badge` do design system, acima das colunas; nada novo no design system | repo_pattern | não |
| D10 | Lógica no contrato (`cardFilter.ts`), parse e escrita da URL no app; SDK e API sem mudança | spec | não |

## 12. Blueprint técnico (Etapa 2)

### 12.1 Contrato: `packages/kanban-contract/src/cardFilter.ts` (novo)

```ts
import { displayCardState } from "./cardEvent";
import { type CardTurnInput, type CardTurnOptions, cardTurn } from "./run";

export const CARD_FILTER_TURNS = ["you", "runner"] as const;
export type CardFilterTurn = (typeof CARD_FILTER_TURNS)[number];

export const CARD_FILTER_STATUSES = [
    "running",
    "waiting",
    "failed",
    "pull_request_open",
] as const;
export type CardFilterStatus = (typeof CARD_FILTER_STATUSES)[number];

/** Fields combine with AND; values of one field combine with OR; an empty field does not restrict. */
export type CardFilter = {
    turns: CardFilterTurn[];
    statuses: CardFilterStatus[];
    cycleIds: string[];
};

export const EMPTY_CARD_FILTER: CardFilter = { turns: [], statuses: [], cycleIds: [] };

export type CardFilterTarget = CardTurnInput & { cycleId: string | null };

export type CardFilterOptions<Card extends CardFilterTarget> = CardTurnOptions & {
    /** The cycle a card belongs to; absent means `card.cycleId`. */
    cycleIdOf?: (card: Card) => string | null;
};

export function normalizeCardFilter(input: {
    turns?: readonly string[];
    statuses?: readonly string[];
    cycleIds?: readonly string[];
}): CardFilter { /* keeps known values once, in CARD_FILTER_* order; cycleIds trimmed, deduped, non-empty */ }

export const isCardFilterActive = (filter: CardFilter): boolean =>
    filter.turns.length + filter.statuses.length + filter.cycleIds.length > 0;

export function cardMatchesFilter<Card extends CardFilterTarget>(
    card: Card,
    filter: CardFilter,
    options: CardFilterOptions<Card> = {}
): boolean { /* turn → cardTurn; status → tabela 5.4; cycle → cycleIdOf ?? card.cycleId */ }

export function filterCards<Card extends CardFilterTarget>(
    cards: readonly Card[],
    filter: CardFilter,
    options: CardFilterOptions<Card> = {}
): Card[] {
    if (!isCardFilterActive(filter)) {
        return [...cards];
    }
    return cards.filter((card) => cardMatchesFilter(card, filter, options));
}
```

`cardTurn` é calculado uma vez por card dentro de `cardMatchesFilter` e reaproveitado por vez e por "rodando".
`CardFilterTarget` reusa `CardTurnInput` (`run.ts:322`), então o `CardDTO` entra sem tipo paralelo (regra de ouro
12).

`packages/kanban-contract/src/index.ts`: `export * from "./cardFilter";` em ordem alfabética, depois de
`./cardEvent`.

### 12.2 App: arquivos

Base: `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/`.

| Arquivo | Ação |
|---------|------|
| `(components)/boardCardFilterParams.ts` | novo: `parseBoardCardFilter(searchParams)`, `boardCardFilterHref(pathname, searchParams, filter)`, mapa token pt-br ↔ valor do contrato |
| `(components)/filterGroupedBoard.ts` | novo: `filterGroupedBoard(grouped, filter, options)` → `{ grouped, matched, total }` |
| `(components)/cardFilterCycles.ts` | novo: `cycleFilterOptions(cards, cycles, cycleIdOf, selectedIds)` → `{ id, startedAt, createdAt, known }[]`, mais recente primeiro |
| `(components)/BoardCardFilters.tsx` | novo: a barra (client) |
| `(components)/groupCardsByColumn.ts` | `GroupedColumn` ganha `total?: number` |
| `(components)/BoardColumn.tsx` | prop `total?: number`; contagem "N de M"; `emptyHint` já chega certo do pai |
| `(components)/BoardColumns.tsx` | repassa `total`; dica filtrada; prop `reorderLocked` |
| `(components)/DiscardedColumn.tsx` | sem mudança de código se `count` já chega filtrado; aceita `total` sem usar |
| `(components)/BoardListView.tsx` | contagem "N de M" em `ListSection`; dica filtrada; inverte a ordem dos testes em `SectionBody`; prop `reorderLocked` |
| `(pages)/[id]/BoardClient.tsx` | lê a URL, monta opções do filtro, aplica `filterGroupedBoard`, renderiza a barra, passa `reorderLocked` |
| `docs/board/SCREENS.md` | linha Quadro (`SCREENS.md:28`): acrescentar "barra de filtros e contagem filtrada de `board-card-filters`" |

### 12.3 Pseudo-diffs

`boardCardFilterParams.ts`

```ts
import { type CardFilter, normalizeCardFilter } from "@repo/kanban-contract";

const TURN_PARAM = "vez";
const STATUS_PARAM = "estado";
const CYCLE_PARAM = "ciclo";

const TURN_TOKENS = { you: "voce", runner: "runner" } as const;
const STATUS_TOKENS = {
    running: "rodando",
    waiting: "aguardando",
    failed: "falhou",
    pull_request_open: "pr-aberta",
} as const;

const valuesOf = (params: URLSearchParams, key: string) =>
    params.getAll(key).flatMap((value) => value.split(",")).map((value) => value.trim());

export function parseBoardCardFilter(params: Pick<URLSearchParams, "getAll">): CardFilter { … }

/** Rewrites only the filter params; every other param stays as it was. */
export function boardCardFilterHref(
    pathname: string,
    params: Pick<URLSearchParams, "toString">,
    filter: CardFilter
): string { … }
```

`filterGroupedBoard.ts`

```ts
export function filterGroupedBoard(
    grouped: GroupedBoard,
    filter: CardFilter,
    options: CardFilterOptions<CardDTO>
): { grouped: GroupedBoard; matched: number; total: number } {
    const total = grouped.columns.reduce((sum, { cards }) => sum + cards.length, 0);
    if (!isCardFilterActive(filter)) {
        return { grouped, matched: total, total };
    }
    const columns = grouped.columns.map(({ column, cards }) => ({
        column,
        cards: filterCards(cards, filter, options),
        total: cards.length,
    }));
    return {
        grouped: { ...grouped, columns },
        matched: columns.reduce((sum, { cards }) => sum + cards.length, 0),
        total,
    };
}
```

`BoardClient.tsx`

```diff
+import { usePathname, useSearchParams } from "next/navigation";
+import { isCardFilterActive, pullRequestRequiresChecks, type CardFilter } from "@repo/kanban-contract";
+import { BoardCardFilters } from "../../(components)/BoardCardFilters";
+import { boardCardFilterHref, parseBoardCardFilter } from "../../(components)/boardCardFilterParams";
+import { filterGroupedBoard } from "../../(components)/filterGroupedBoard";
 ...
+    const searchParams = useSearchParams();
+    const pathname = usePathname();
+    const filter = useMemo(() => parseBoardCardFilter(searchParams), [searchParams]);
+    const changeFilter = (next: CardFilter) =>
+        window.history.replaceState(null, "", boardCardFilterHref(pathname, searchParams, next));
 ...
+    const cycleIdOf = useCallback(
+        (card: CardDTO) => cardCycleMark(card, pendingCycles, pausedCycles)?.cycleId ?? null,
+        [pendingCycles, pausedCycles]
+    );
+    const filtered = useMemo(
+        () => grouped && board
+            ? filterGroupedBoard(grouped, filter, {
+                  requireChecks: pullRequestRequiresChecks(board.config),
+                  cycleIdOf,
+              })
+            : null,
+        [grouped, board, filter, cycleIdOf]
+    );
```

`BoardScreen` recebe `filterBar: ReactNode`, `visible: GroupedBoard` (o filtrado) e `filterActive: boolean`.
`hasCardOnBoard` e `BoardBacklogEmpty` continuam com `grouped`; `BoardListView`/`BoardColumns` passam a receber
`visible.columns`, `reorderLocked={filterActive}` e `filterActive` (para escolher a dica de coluna vazia).

```diff
             ) : null}
+            {hasCardOnBoard ? filterBar : null}
             <section aria-label={boardsDictionary.board.columnsLabel}>
```

`BoardColumns.tsx`

```diff
                     <ColumnShell
                         count={cards.length}
+                        total={total}
                         emptyHint={
-                            emptyHintOf(column, column.id === firstStageId, canPrioritize, boardsDictionary)
+                            filterActive
+                                ? boardsDictionary.board.columns.empty.filtered
+                                : emptyHintOf(column, column.id === firstStageId, canPrioritize, boardsDictionary)
                         }
 ...
-            if (column.lane === "tasks" && card.lane === "tasks") {
+            if (column.lane === "tasks" && card.lane === "tasks") {
+                if (latest.current.reorderLocked) {
+                    return;
+                }
 ...
-                queue={isTasks && canMove ? { index, size: columnSize } : null}
+                queue={isTasks && canMove && !reorderLocked ? { index, size: columnSize } : null}
```

`BoardColumn.tsx`

```diff
-                        <span aria-hidden className="font-normal text-xs tabular-nums opacity-85">
-                            {count}
-                        </span>
-                        <span className="sr-only">{count === 1 ? countOne : fillMessage(countOther, { count })}</span>
+                        <span aria-hidden className="font-normal text-xs tabular-nums opacity-85">
+                            {total === undefined ? count : fillMessage(columnsCopy.countFiltered, { count, total })}
+                        </span>
+                        <span className="sr-only">
+                            {total === undefined
+                                ? (count === 1 ? columnsCopy.countOne : fillMessage(columnsCopy.countOther, { count }))
+                                : fillMessage(columnsCopy.countFilteredLabel, { count, total })}
+                        </span>
```

Para não repetir o ternário em `BoardColumn` e `ListSection`, o desenvolvedor pode extrair `columnCountText` em
`boardColumnTitle.ts` (mesma pasta), devolvendo `{ visible, label }`.

`BoardListView.tsx`

```diff
 function SectionBody(...) {
-    if (isNotReadyColumn(column)) {
-        return <NotReadyCards … />;
-    }
     if (cards.length === 0) {
         return (
             <div …>
-                {emptyHintOf(column, isFirstStage, canPrioritize, boardsDictionary)}
+                {filterActive
+                    ? boardsDictionary.board.columns.empty.filtered
+                    : emptyHintOf(column, isFirstStage, canPrioritize, boardsDictionary)}
             </div>
         );
     }
+    if (isNotReadyColumn(column)) {
+        return <NotReadyCards … />;
+    }
```

Mais `queue={isTasks && canMove && !reorderLocked ? … : null}` em `ListCardRow` (`BoardListView.tsx:282-286`) e a
contagem "N de M" em `ListSection` (`BoardListView.tsx:411-423`).

`BoardCardFilters.tsx` (esqueleto)

```tsx
"use client";

type BoardCardFiltersProps = {
    filter: CardFilter;
    cycles: CycleFilterOption[];
    matched: number;
    total: number;
    boardsDictionary: BoardsDictionary;
    onChange: (next: CardFilter) => void;
};

export function BoardCardFilters({ filter, cycles, matched, total, boardsDictionary, onChange }: BoardCardFiltersProps) {
    const filtersCopy = boardsDictionary.board.filters;
    const formatDateTime = useFormatDisplayDateTime();
    const active = isCardFilterActive(filter);
    return (
        <div aria-label={filtersCopy.label} className="flex flex-wrap items-center gap-2" role="group">
            <FilterMenu field={filtersCopy.turn.label} options={…CARD_FILTER_TURNS} selected={filter.turns}
                onToggle={(value) => onChange(normalizeCardFilter({ ...filter, turns: toggle(filter.turns, value) }))} />
            <FilterMenu … statuses />
            {cycles.length > 0 ? <FilterMenu … cycleIds /> : null}
            {active ? (
                <>
                    <p className="text-muted-foreground text-xs tabular-nums" role="status">
                        {matched === 0 ? filtersCopy.none : fillMessage(filtersCopy.showing, { count: matched, total })}
                    </p>
                    <Button onClick={() => onChange(EMPTY_CARD_FILTER)} size="sm" type="button" variant="ghost">
                        {filtersCopy.clear}
                    </Button>
                </>
            ) : null}
        </div>
    );
}
```

`FilterMenu` é uma função local do mesmo arquivo: `DropdownMenu` → `DropdownMenuTrigger asChild` com `Button
variant="outline" size="sm"` (rótulo + `Badge variant="neutral"` com a quantidade quando houver) →
`DropdownMenuContent align="start"` → um `DropdownMenuCheckboxItem` por opção com `checked`,
`onCheckedChange` e `onSelect={(event) => event.preventDefault()}`. Os gatilhos seguem a altura `h-8` do
`BoardViewToggle`.

### 12.4 Ordem de implementação e commits

Não há SDK nem API. A ordem segue a dependência:

1. `feat(kanban-contract): card filter by turn, status and cycle` com `cardFilter.ts`, o export no barril e
   `__tests__/cardFilter.test.ts`.
2. `feat(app): read and write the board card filter in the URL` com `boardCardFilterParams.ts`,
   `filterGroupedBoard.ts`, `cardFilterCycles.ts` e os dois testes de unidade.
3. `feat(app): filter bar and filtered counts on the board` com `BoardCardFilters.tsx`, `BoardClient.tsx`,
   `BoardColumns.tsx`, `BoardColumn.tsx`, `BoardListView.tsx`, `groupCardsByColumn.ts` e os testes de componente
   (inclusive o bloqueio de reordenar).
4. `feat(internationalization): board filter copy` com as chaves da seção 6. O app só compila com elas, então o
   `/develop` escreve o i18n junto, mas o commit fica separado.
5. `docs(board): map board filters to the board screen` com `docs/board/SCREENS.md`.
6. `docs(features): board-card-filters` com `docs/features/board-card-filters/`, sempre por último.

### 12.5 Env e configuração

Nenhuma. Repositório importado não precisa ajustar `board.yml` nem kit.

## 13. Riscos

- O filtro vale só para os cards carregados. Se a rota de cards paginar um dia, o recorte fica incompleto e o
  filtro precisa ir para a API (risco já registrado na spec).
- Com filtro ativo, cada leitura do polling recria as listas das colunas e as colunas re-renderizam; os cards
  continuam memoizados porque a referência de cada `CardDTO` se mantém. Sem filtro, nada muda.
- `history.replaceState` com estado `null` depende da integração do Next com a History API, a mesma que o
  `AccountTabs` já usa. Se o `useSearchParams` não reagir, o `/test` pega no fluxo 2.
- A URL em pt-br destoa de `period`, `tab` e `section`. Se um dia o app padronizar nomes de parâmetro, este é o
  lugar a migrar, mantendo os tokens antigos no parse.
