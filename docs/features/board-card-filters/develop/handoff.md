# Handoff do develop: filtros do quadro

## Blueprint → arquivos

| Item do plano | Arquivos |
|---------------|----------|
| 12.1 Contrato | `packages/kanban-contract/src/cardFilter.ts` (novo), export em `src/index.ts`, `__tests__/cardFilter.test.ts` |
| 12.2 Params da URL | `apps/app/.../boards/(components)/boardCardFilterParams.ts` (novo) |
| 12.2 Recorte por coluna | `.../filterGroupedBoard.ts` (novo); `groupCardsByColumn.ts` (`GroupedColumn.total?`) |
| 12.2 Opções de ciclo | `.../cardFilterCycles.ts` (novo) |
| 12.2 Barra | `.../BoardCardFilters.tsx` (novo) |
| 12.2 Contagem "N de M" | `boardColumnTitle.ts` (`columnCountText`), `BoardColumn.tsx`, `BoardListView.tsx` |
| 12.2 Vazio filtrado e reordenar bloqueado | `BoardColumns.tsx`, `BoardListView.tsx` (prop `filterActive`) |
| 12.2 Ligação | `(pages)/[id]/BoardClient.tsx` |
| 6 i18n | `packages/internationalization/translations/apps/app/pages/common/boards.ts` (`board.filters`, `columns.countFiltered*`, `columns.empty.filtered`) |
| 12.2 Docs | `docs/board/SCREENS.md` (linha Quadro) |
| 8 Testes | `apps/app/__tests__/boardCardFilterParams.test.ts`, `filterGroupedBoard.test.ts`, `boardCardFilters.test.tsx` (novos); `boardColumnsMove.test.tsx` e `boardListView.test.tsx` (estendidos) |

SDK e API sem mudança, como no plano.

## Contrato

`@repo/kanban-contract` ganhou `CardFilter`, `EMPTY_CARD_FILTER`, `normalizeCardFilter`, `isCardFilterActive`,
`cardMatchesFilter` e `filterCards`. Só o app consome. `CardDTO` entra direto como `CardFilterTarget`.

Nenhum `error.code` novo, nada em `apiErrors`.

## Desvios do plano

- `reorderLocked` não virou prop separada: as duas visões usam `filterActive` para bloquear o reordenar e para
  escolher a dica de coluna vazia. O `ColumnCard`/`ListCardRow` internos recebem `reorderLocked`. Menos props.
- `DiscardedColumn.tsx` não mudou: ele repassa as props ao `BoardColumn` e usa `count`, que já chega filtrado.
- A barra usa `<fieldset aria-label>` e `<output>` em vez de `div role="group"` e `p role="status"`, porque o
  Biome (`useSemanticElements`) recusa os papéis explícitos. `<output>` tem papel `status` implícito.
- Gatilhos dos menus no tamanho padrão do `Button` (`h-8`), sem `size="sm"`, para bater com a altura do
  `BoardViewToggle`.
- Sem smoke local: não subi o app. Nada do comportamento visual foi olhado.

## Pendências e decisões em aberto

Nenhuma. As decisões D1 a D10 do plano foram seguidas.

## Validação

- `pnpm --filter @repo/kanban-contract test`: 922 testes passam (inclui `cardFilter.test.ts`).
- `pnpm --filter app test`: 234 arquivos, 2077 testes passam, inclusive `boardRenderCounts.test.tsx` sem mudança.
- `pnpm --filter app typecheck`, `pnpm --filter @repo/kanban-contract typecheck` e
  `pnpm --filter @repo/internationalization typecheck`: sem erro.
- `pnpm check`: limpo (após `pnpm fix`).

## A verificar no `/test`

Nada abaixo foi medido; os testes de unidade e de componente cobrem lógica e markup em jsdom, não o navegador.

1. `?vez=voce&estado=falhou` aberto direto filtra quadro e lista; alternar a visão mantém o filtro.
2. Marcar Estado → Falhou e PR aberta muda a URL para `?estado=falhou,pr-aberta` sem recarregar e sem entrada
   nova no histórico; recarregar mantém o recorte. É a aposta do `replaceState` com `useSearchParams`.
3. Filtro de ciclo mostra também cards na fila do ciclo (`cycleId` nulo).
4. Zero resultado: aviso na barra, "Nenhum card neste filtro." nas colunas, `BoardBacklogEmpty` ausente, Limpar volta tudo.
5. Com filtro, o menu de card em Tarefas sem Subir/Descer; mover entre colunas segue funcionando.
6. Abrir e fechar o overlay de um card preserva o filtro.
7. `?estado=xyz&vez=` mostra o quadro inteiro; `?ciclo=inexistente` mostra "Ciclo encerrado" marcado e zero cards.
8. Claro, escuro e 360 px: barra quebra sem rolagem horizontal, menu de checkbox abre pelo toque, selo de quantidade legível.
9. Polling: card que sai do recorte some e o "N de M" se ajusta.
10. Nenhuma chamada nova à API ao filtrar (aba Network).

## Lacunas de teste conhecidas

- Nenhum teste monta o `BoardClient` com `useSearchParams` real; a ligação URL ↔ filtro só passa pelo `/test`.
- O menu do filtro de ciclo com ciclos conhecidos (rótulos "Ciclo de {data}") não tem teste de componente; só o caso "Ciclo encerrado".
