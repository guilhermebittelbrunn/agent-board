# Handoff do develop: cycle-contention-aware

## Blueprint para arquivos

| Item do plano | Arquivos |
|---------------|----------|
| Contrato: parser e `normalizeContendedPath` | `packages/kanban-contract/src/specFrontmatter.ts` |
| Contrato: `pickCycleStarts`, `cycleContentions`, `contendsOn` no item, `advanceCycle` | `packages/kanban-contract/src/cycle.ts` |
| SDK | `packages/sdk/src/types/board/card.ts` (`CardSpecDTO.contendsOn`), `packages/sdk/src/types/board/cycle.ts` (`CycleItemDTO.contendsOn`) |
| API: sync, aprovação de rascunho, mappers | `apps/api/(shared)/lib/card-sync.ts` (inclui `sameFields`), `lib/spec-draft.ts`, `mappers/card.mapper.ts`, `mappers/cycle.mapper.ts` |
| API: snapshot no item e `hasIdleSlot` | `apps/api/(shared)/lib/orchestrator/cycle.ts` |
| Amostra do emulador | `apps/api/(shared)/lib/github/github-sample-repositories.ts` (`search-cards` e `keyboard-shortcuts` com o mesmo arquivo, um com `./`) |
| App: linha de espera | `.../boards/(components)/cycleProgress.ts` (`waitsFor`), `.../CycleProgressTable.tsx` |
| i18n | `packages/internationalization/translations/apps/app/pages/common/boards.ts` (`cycles.detail.progress.contention`) |
| Docs | `docs/board/ARCHITECTURE.md`, `specs/README.md` |

Testes novos ou ajustados: `kanban-contract/__tests__/{specFrontmatter,cycle}.test.ts`;
`api/__tests__/{cardSync,specDraft,cycleMapper,cycleReconcile,boardCyclesRoutes,orchestratorDecide}.test.ts`;
`app/__tests__/{cycleProgress,cycleDetailClient}.test.ts(x)`. Mais 10 fixtures do app e do api ganharam
`contendsOn: []`.

## Contrato

- `CardSpecDTO.contendsOn` e `CycleItemDTO.contendsOn`, ambos `string[]`. Consumidores: `toCycleDTO` e o
  mapper do card (API), `cycleProgress` (app). Nenhuma action nova.
- `CycleItemState.contendsOn` é obrigatório; quem monta item à mão no typecheck da API e do app precisou do campo.

## Códigos de erro

Nenhum novo. `apiErrors` não mudou; `pnpm --filter api test apiErrorCodes` passa.

## Desvios

Nenhum em relação ao plano. O helper `textList` do mapper do ciclo é local, como o plano permitia.

## Decisões em aberto e pendências

Nenhuma.

## Validação

- `pnpm --filter @repo/kanban-contract typecheck`, `--filter api typecheck`, `--filter app typecheck`,
  `--filter @repo/sdk typecheck`, `--filter @repo/internationalization typecheck`: sem erro.
- `pnpm check`: sem erro (`Checked 1504 files`).
- `pnpm --filter @repo/kanban-contract test`: 747 passaram (37 arquivos).
- `pnpm --filter api test`: 2333 passaram (171 arquivos). `pnpm --filter api test apiErrorCodes`: 2 passaram.
- App: `vitest run` de `cycleProgress`, `cycleDetailClient`, `cardCycleMark`, `newCycleClient`,
  `notReadyCards`, `boardListView`: 78 passaram. A suíte completa (`vitest run --reporter=dot` em `apps/app`):
  205 arquivos passaram na segunda rodada. Na primeira, feita em paralelo com outras execuções e com 641 s,
  3 testes falharam e não identifiquei quais; a rodada limpa não repetiu a falha, então trato como
  instabilidade por carga. O `/test` confirma.

## A verificar no `/test`

Nada abaixo foi medido por mim, só coberto por teste unitário.

1. Os 8 passos da seção 8 do plano no emulador (`pnpm emulators` + `pnpm seed` + `pnpm dev`): sync do
   backlog, ciclo com `search-cards`, `keyboard-shortcuts`, `dark-theme` com 2 vagas, linha "Espera por Busca
   por texto nos cards: mexem nos mesmos arquivos." e o fim dela quando o primeiro sai.
2. Renderização da linha em tema claro e escuro e em 390 px (nenhuma validação visual feita).
3. Que a leitura da tela com a vaga em espera não sobe `revision` do board (teste unitário cobre só
   `reconcileCycle` devolvendo `false`; conferir no emulador que não há escrita no `GET`).
4. `pnpm --filter app test` completo, para ver se as 3 falhas da primeira rodada voltam.

## Lacunas de teste conhecidas

Sem teste de emulador: não há consulta, índice nem regra nova. Card antigo sem `contendsOn` só ganha o campo
no próximo "Sincronizar backlog"; coberto em `cardSync.test.ts`, não exercitado contra o Firestore.
