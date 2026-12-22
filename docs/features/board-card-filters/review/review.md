# Revisão: filtros do quadro (`board-card-filters`)

Revisão feita dentro de um ciclo, sem perguntas. Escopo: `git diff origin/main...HEAD` (contrato, app, i18n e
`docs/board/SCREENS.md`), com o `develop/handoff.md` como ponto de partida.

## Branch

- `feat/board-card-filters`, reutilizada. O nome vem do board (`branchPattern`), e a revisão não renomeia nem
  cria branch no modo board. Base: `main` (o merge de `origin/main` entrou em `e62437e1`, sem conflito).
- Regex do padrão de `.claude/rules/git-commits.md`: `branch OK: feat/board-card-filters`. Forma sem
  `project`, aceita porque a feature toca mais de um workspace (`kanban-contract`, `app`, `internationalization`).

## Revisão: `packages/kanban-contract` + `apps/app` + i18n

### 🔴 Bloqueante

Nenhum. As correções abaixo bastam; nada exige reimplementar.

### 🟡 Atenção

- `apps/app/.../boards/(components)/BoardColumns.tsx:216` e `BoardListView.tsx:239`: com filtro ligado, o
  número de posição dos cards de Tarefas vinha do índice na lista recortada, não da fila real. O filtro de ciclo
  inclui os cards na fila do ciclo, que ficam em Tarefas, então um card 2º no backlog aparecia como "1" (com o
  `title` "Posição 1"). O próprio `filterGroupedBoard.test.ts` monta esse caso: `b` e `c` nas posições 2 e 3
  sairiam como 1 e 2. **Corrigido**: `filterGroupedBoard` devolve `sourceIndexes` (id do card → índice antes do
  recorte) e as duas visões passam esse índice ao card. Sem filtro, o campo não existe e nada muda. O índice
  só alimenta a posição exibida enquanto o filtro está ativo, porque o reordenar está bloqueado nesse estado
  (`reorderTo` e `onReorderCard` saem cedo e o menu perde Subir/Descer).
- `BoardCardFilters.tsx:66` e `:204`: os gatilhos dos menus ficavam com 32 px de altura no celular e o "Limpar
  filtros" com `size="sm"`. Os controles vizinhos da barra do quadro sobem para 44 px abaixo de `md`
  (`BoardViewToggle.tsx:33`, `max-md:h-11`; ordenação da lista em `BoardListView.tsx`). A D6 do plano diz que a
  barra é a mesma no celular. **Corrigido**: `max-md:h-11` nos gatilhos e no botão de limpar.
- `BoardCardFilters.tsx:206`: o botão "Limpar filtros" some ao ser acionado (só existe com filtro ativo), e o
  foco do teclado caía no `body`. **Corrigido**: antes de limpar, o foco vai para o primeiro gatilho da barra
  (`Vez`), que continua na tela.

### 🟢 Sugestão / nit

- `DiscardedColumn.tsx:68`: recolhida, a faixa de Descartados mostra só a contagem filtrada, sem o "de M". Ao
  abrir, o `BoardColumn` recebe o `total` pelo spread e mostra "N de M". Fica como está; vale olhar no `/test`.
- `cardFilterCycles.ts:45` e `BoardCardFilters.tsx:124`: todo ciclo sem dados carregados (id só na URL, ou
  ciclo de um card que não está em `useListBoardCycles`) recebe o rótulo "Ciclo encerrado". Dois ids assim
  viram duas opções iguais no menu. Caso raro; não mexi.
- `BoardColumns.tsx:187`: com filtro, arrastar um card de Tarefas sobre outro de Tarefas ainda mostra o cursor
  de soltar (`preventDefault` no `onDragOver`), mas soltar não faz nada. Comportamento correto, sinal visual
  enganoso. Sem correção: mexer no `canDropOn` muda o arraste sem filtro.

### ✅ OK

- Contrato primeiro (regra 12): `CardFilter`, `normalizeCardFilter`, `isCardFilterActive`,
  `cardMatchesFilter` e `filterCards` vivem em `packages/kanban-contract/src/cardFilter.ts`. Vez segue
  `cardTurn`, estado segue `displayCardState`, PR aberta é `pullRequest.state === "open"`. E entre campos, OU
  dentro de um campo, campo vazio não restringe. O switch de `statusMatches` cobre os quatro valores.
- Nenhum texto solto: rótulos, `aria-label`, contagens e avisos vêm de `board.filters` e `board.columns` em
  `boards.ts`. Variável do dicionário com nome descritivo (`filtersCopy`, `columnsCopy`).
- SDK e API sem mudança, nenhum `error.code` novo, nenhum `fetch` cru. O filtro roda sobre os cards já
  carregados por `useListBoardCards`.
- URL: `parseBoardCardFilter` descarta token desconhecido e nunca o leva ao DOM; `boardCardFilterHref`
  preserva os outros parâmetros. A escrita com `history.replaceState` segue o padrão do `AccountTabs.tsx`. A
  página é dinâmica (lê o cookie da visão), então o `useSearchParams` no `BoardClient` não exige `Suspense`.
- Sem filtro, `filterGroupedBoard` devolve o mesmo objeto `grouped`, o que preserva a memoização dos cards
  (`boardRenderCounts.test.tsx` passou sem mudança, segundo o handoff).
- A11y por leitura: `<fieldset aria-label>` agrupa a barra; `<output>` tem papel `status` implícito e anuncia
  "N de M cards"; o `aria-label` do gatilho começa pelo texto visível ("Estado, 2 selecionados"); ícones com
  `aria-hidden`; `onSelect` com `preventDefault` mantém o menu aberto para marcar vários valores; contagem com
  `tabular-nums`.
- Motion: o diff não adiciona animação. Os dez padrões da `review-animations` não se aplicam.
- Segurança: sem superfície. Não toca guard, sessão, token, webhook, contrato dos agentes nem regras. O id de
  ciclo vindo da URL só vira `key`/`value` de opção.
- Corte de MVP da spec atendido: barra com vez, estado e ciclo nas duas visões, filtro na query string,
  contagem por coluna, botão de limpar e função pura no contrato. Sem sheet no celular, como a spec deixa
  fora do corte.
- Comentários de código sem referência ao fluxo.

### 👁 Verificar no `/test`

Começar pelos itens 2, 3 e 6: sustentam a promessa "o link mantém o recorte".

1. `?vez=voce&estado=falhou` aberto direto filtra quadro e lista; alternar a visão mantém o filtro (handoff 1).
   Repro: colar a URL numa aba nova, conferir as duas visões.
2. Marcar Estado → Falhou e PR aberta grava `?estado=falhou,pr-aberta` sem recarregar e sem entrada nova no
   histórico; recarregar mantém o recorte (handoff 2). Depende de o Next sincronizar `useSearchParams` com o
   `replaceState`. Repro: marcar dois valores, olhar a barra de endereço, apertar Voltar (deve sair do quadro,
   não desfazer o filtro), recarregar. Marcar dois valores em sequência rápida e conferir que os dois ficam.
3. Abrir e fechar o overlay de um card preserva o filtro (handoff 6). Leitura do
   `BoardDetailOverlayProvider.tsx:56`: abrir faz `pushState` para a URL do card, sem a query, e fechar faz
   `history.back()`. Enquanto o overlay está aberto, o `useSearchParams` do quadro fica vazio, então o quadro
   atrás do overlay deve aparecer sem filtro. Repro: filtrar, abrir um card, observar o fundo, fechar com Esc e
   com Voltar, conferir URL e colunas.
4. Ciclo: o filtro mostra também os cards na fila do ciclo (`cycleId` nulo) (handoff 3). Repro: ciclo ativo
   com itens pendentes, filtrar por ele.
5. Posição em Tarefas com filtro de ciclo mostra a posição real da fila (correção desta revisão). Repro:
   backlog com 3+ cards, só o 2º e o 3º no ciclo; filtrar pelo ciclo e conferir "2" e "3".
6. Zero resultado: aviso na barra, "Nenhum card neste filtro." nas colunas, `BoardBacklogEmpty` ausente,
   Limpar volta tudo e o foco cai no gatilho "Vez" (handoff 4 + correção). Repro: `?estado=pr-aberta` num
   board sem PR aberta; Tab até "Limpar filtros", Enter.
7. Com filtro, o menu de card em Tarefas não tem Subir/Descer; mover entre colunas continua funcionando
   (handoff 5).
8. `?estado=xyz&vez=` mostra o quadro inteiro; `?ciclo=inexistente` mostra "Ciclo encerrado" marcado e zero
   cards (handoff 7).
9. Claro, escuro e 360 px: a barra quebra linha sem rolagem horizontal, os gatilhos têm 44 px, o menu abre pelo
   toque, o selo de quantidade fica legível (handoff 8).
10. Polling: card que sai do recorte some e o "N de M" se ajusta (handoff 9).
11. Nenhuma chamada nova à API ao filtrar, conferido na aba Network (handoff 10).
12. "Sua vez" segue `cardTurn` sem olhar quem está logado (D3, decisão de produto do plano). Num board com mais
    de um membro, confirmar que o rótulo não confunde.

## Correções aplicadas

| Arquivo | Mudança |
|---------|---------|
| `apps/app/.../boards/(components)/groupCardsByColumn.ts` | `GroupedColumn.sourceIndexes?` (id → índice antes do filtro) |
| `apps/app/.../boards/(components)/filterGroupedBoard.ts` | preenche `sourceIndexes` em cada coluna recortada |
| `apps/app/.../boards/(components)/BoardColumns.tsx` | `index={sourceIndexes?.get(card.id) ?? index}` no `ColumnCard` |
| `apps/app/.../boards/(components)/BoardListView.tsx` | `sourceIndexes` repassado ao `SectionBody`; mesmo cálculo de `index` no `ListCardRow` |
| `apps/app/.../boards/(components)/BoardCardFilters.tsx` | `max-md:h-11` nos gatilhos e no limpar; foco no primeiro gatilho antes de limpar (`useRef` no `fieldset`) |

## Raio de impacto

- `@repo/kanban-contract`: só exports novos (`cardFilter.ts` + linha no `index.ts`). Nenhum export existente
  mudou. Consumidores: só `apps/app` (`BoardCardFilters.tsx`, `boardCardFilterParams.ts`,
  `filterGroupedBoard.ts`, `BoardClient.tsx`). `apps/api` e `apps/runner` não importam nada novo; o typecheck
  do contrato pegaria colisão de nome no `export *`.
- `GroupedColumn` ganhou dois campos opcionais (`total`, `sourceIndexes`); quem não os passa continua igual.
- `BoardColumns` e `BoardListView` ganharam `filterActive?` com padrão `false`. A lista agora testa o vazio
  antes da coluna Não prontas; essa coluna só existe com cards, então o caminho novo só aparece com filtro.

## Lacunas de teste

- Nenhum teste monta o `BoardClient` com `useSearchParams` real (lacuna do handoff): **continua aberta**, coberta
  pelos itens 2 e 3 do `/test`.
- Menu de ciclo com ciclos conhecidos ("Ciclo de {data}") sem teste de componente (lacuna do handoff):
  **continua aberta**.
- Nova: nenhum teste confere a posição em Tarefas com filtro ativo. Sugestão: em `boardColumnsMove.test.tsx`,
  passar uma coluna de Tarefas recortada com `sourceIndexes` e conferir o número exibido; em
  `filterGroupedBoard.test.ts`, conferir `sourceIndexes`.
- Nova: o foco depois de "Limpar filtros" não tem teste. Sugestão: em `boardCardFilters.test.tsx`, clicar em
  limpar e conferir `document.activeElement`.

## Decisões tomadas sem pergunta

| Decisão | Regra |
|---------|-------|
| Posição em Tarefas com filtro mostra a posição real da fila, em vez de esconder o número (esconder mudaria o layout do card, que usa `position === null` para outros blocos) | `least_impact` + política §3 "defeito encontrado no caminho, corrija" |
| Gatilhos e limpar com 44 px no celular | `repo_pattern` (`BoardViewToggle`) |
| Foco vai para o primeiro gatilho ao limpar | `least_impact` |
| Nits de Descartados, rótulo repetido de ciclo e cursor de arraste ficam sem correção | `least_impact` |

## Decisões em aberto

Nenhuma.

## Gates

- `pnpm --filter app typecheck`: sem erro.
- `pnpm --filter @repo/kanban-contract typecheck`: sem erro.
- `pnpm check`: 1708 arquivos, nenhuma correção.
- `apiErrorCodes`: não rodado; o diff não toca `apiErrors` nem cria `error.code`.
- Testes: não rodados nesta etapa (são do `/test`). O handoff registrou 922 no contrato e 2077 no app. As
  correções não mudam nada que os testes existentes conferem, mas o `/test` precisa rodar a suíte de novo.

## Plano de commits

1. `fix(app): show the real queue position of filtered tasks cards`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/groupCardsByColumn.ts`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/filterGroupedBoard.ts`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardColumns.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardListView.tsx`
2. `fix(app): enlarge filter bar controls on mobile and keep focus on clear`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardCardFilters.tsx`
3. `docs(features): board-card-filters`
   - `docs/features/board-card-filters/review/review.md`
   - `docs/features/board-card-filters/STATE.md`

## Commits realizados

- `61d7a75` fix(app): show the real queue position of filtered tasks cards
- `8ee1f714` fix(app): enlarge filter bar controls on mobile and keep focus on clear
- `docs(features): board-card-filters`, com este arquivo e o `STATE.md`

Antes de commitar, o orquestrador rodou os quatro arquivos de teste que usam as estruturas alteradas
(`filterGroupedBoard`, `boardCardFilters`, `boardColumnsMove`, `boardListView`): 55 testes, todos passando.
Os três commits foram enviados para `origin/feat/board-card-filters`.
