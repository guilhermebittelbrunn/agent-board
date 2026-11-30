# Handoff do develop: "Não prontas" vira coluna do board

Plano: `analyze/plan.md`. Contrato, SDK e API não mudaram. Nada foi commitado.

## Blueprint → arquivos

Pasta base: `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/`.

| Item do plano | Arquivos |
|---|---|
| Coluna derivada `NotReadyColumn` (`lane: "notReady"`), `isNotReadyColumn`, `hasCardOnBoard`, `moveTargetOf` nulo para ela | `(components)/groupCardsByColumn.ts` |
| Título da coluna | `(components)/boardColumnTitle.ts` |
| Subtítulo, tag do corpo (`div` para a coluna nova), altura máxima e rolagem (constante `COLUMN_MAX_HEIGHT`) | `(components)/BoardColumn.tsx` |
| Prop `notReady`, corpo da coluna com `NotReadyCards` | `(components)/BoardColumns.tsx` |
| Prop `notReady`, seção aberta com `NotReadyCards`; corpo extraído para `SectionBody` | `(components)/BoardListView.tsx` |
| `NotReadyCards` só com os grupos, `NotReadyActions` exportado, "1 spec" no singular | `(components)/NotReadyCards.tsx` |
| Seção de baixo removida, `notReady` passado às duas views, `hasCardOnBoard` pelo helper | `(pages)/[id]/BoardClient.tsx` |
| i18n: `columns.notReadyHint`, `notReady.countOne`; `notReady.hint` removido | `packages/internationalization/translations/apps/app/pages/common/boards.ts` |
| Docs | `docs/board/SCREENS.md` (linha do Quadro) |
| Testes | `apps/app/__tests__/groupCardsByColumn.test.ts`, `notReadyCards.test.tsx`, `boardColumnsMove.test.tsx`, `boardListView.test.tsx` |

## Contrato e raio de impacto

Nenhum DTO, action ou rota mexido. `BoardScreenColumn` ganhou uma variante; quem indexa por `lane`
(`boardColumnTitle`, `ColumnSubtitle`, `moveTargetOf`) passou a tratá-la, e o typecheck cobre o resto.
`CardDetailClient`, `CardMoveMenu`, `emptyHintOf` e `BoardBacklogEmpty` ficaram como estavam.

## Códigos de erro novos

Nenhum. `apiErrors` não mudou.

## Desvios

Nenhum de comportamento. Pequenos de forma: a coluna nova veio com `drafts` desestruturado de `boardColumns`,
e o corpo da seção do modo lista virou o componente `SectionBody` para evitar ternário aninhado.

## Decisões em aberto

Nenhuma. As 13 decisões do plano foram seguidas.

## Validação (instrumento)

- `pnpm --filter app typecheck`: sem erro.
- `pnpm --filter @repo/internationalization typecheck`: sem erro.
- `pnpm --filter app test`: 100 arquivos, 804 testes passando.
- `pnpm check`: sem erro em 959 arquivos.
- Testes novos cobrem (jsdom): ordem das colunas (Rascunhos, Não prontas, Tarefas), ausência sem card não pronto,
  `moveTargetOf` nulo, título "Não prontas", `hasCardOnBoard`, card sem `draggable` e sem menu, `dragOver`/`drop`
  sem destaque nem `onMove`/`onReorder`, menu sem "Mover para Não prontas", Aprovar chama `onApprove`, seção
  aberta no modo lista, "1 spec".
- Não rodei `pnpm --filter api test apiErrorCodes`: nenhum `error.code` novo.
- Não subi app nem browser.

## A verificar no `/test`

Nada abaixo foi medido; jsdom não calcula layout.

- Arrastar até o fim de Tarefas com a coluna cheia (1280×600): repro do plano, T6 e T7. Se a auto-rolagem
  nativa não acontecer e soltar no cabeçalho também falhar, o retorno é retrabalho com `onDragOver` que rola o corpo.
- Altura máxima `max(24rem, 100dvh - 18rem)` a partir de `md`: cabeçalho fixo e corpo rolando (T6); ver se o
  desconto de 18rem serve com avisos acima das colunas.
- Anel de foco do "⋯" e de Aprovar sem corte na área de rolagem (`md:p-0.5`), por Tab (T9).
- Layout da linha das não prontas na coluna de 18rem (quebra em duas ou três linhas), light e dark, 375px.
- Contraste do subtítulo e da contagem nos dois temas.
- Página de um card não pronto mostrando "Não prontas" em Coluna (T11) e viewer sem Aprovar (T12).

## Lacunas de teste conhecidas

Rolagem, altura e foco não são observáveis no jsdom. Não há teste do `BoardClient` (coluna junto do painel do
board vazio); o `hasCardOnBoard` tem teste unitário, a composição fica para o `/test`.
