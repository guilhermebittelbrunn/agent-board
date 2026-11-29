# Handoff do develop: status traduzidos, entregues em Concluído e modo lista

Implementado o plano inteiro (seções 2 a 10.5), sem commit e sem branch nova. Cada item abaixo diz onde mexi.
Caminhos do app são relativos a `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/`.

## Blueprint para arquivos

| Item do plano | Arquivos |
|---|---|
| 10.1 Contrato | `packages/kanban-contract/src/boardConfig.ts` (`backlog.deliveredStatus`, default `done`), `src/boardLanes.ts` (`backlogPlacement`), novo `src/specStatus.ts` (`SPEC_STATUSES`, `isKnownSpecStatus`, `isSpecDelivered`), `src/index.ts` |
| 10.2 SDK | `packages/sdk/src/types/board/card.ts`: `CardDTO.doneBySync` |
| 4.1 Sync | `apps/api/(shared)/lib/card-sync.ts`, `(shared)/repositories/card.repository.ts` (variante `relocate` e `applySync` com transação) |
| 4.2 Zerar o marcador | `card.repository.ts` (`move`) e `(shared)/lib/orchestrator/decide.ts` (`planTriggerRun`) gravam `doneBySync: false` |
| 4.3 Mapper | `(shared)/mappers/card.mapper.ts` (`PERSISTED_KEYS` e `toDTO`) |
| 4.4 Repositório de exemplo | `(shared)/lib/github/github-sample-repositories.ts`: spec `offline-mode` (`deferred`) |
| 5.1 Selo | `(components)/SpecStatusBadge.tsx` (novo), tokens `--spec-*` em `apps/app/app/styles.css`; usado em `NotReadyCards.tsx`, `BoardBacklogEmpty.tsx`, `CardDetailClient.tsx` e na linha da lista |
| 5.2 Entregue pela sync | `BoardCardItem.tsx`, `(pages)/[id]/cards/[slug]/CardDetailClient.tsx` |
| 5.3 "Não prontas" agrupada | `(components)/notReadyGroups.ts` (novo), `NotReadyCards.tsx` |
| 5.4 Modo lista | `apps/app/shared/lib/boardViewMode.ts`, `shared/lib/boardViewPreference.ts`, `apps/app/lib/server/boardViewMode.ts`, `(components)/BoardViewToggle.tsx`, `BoardListView.tsx`, `useMovedCardMenuFocus.ts`, `emptyHintOf.ts`, `BoardColumns.tsx`, `(pages)/[id]/BoardClient.tsx`, `page.tsx`, `loading.tsx` |
| 6 i18n | `packages/internationalization/translations/apps/app/pages/common/boards.ts` |
| 10.5 Kit e docs | `kit/.kanban/board.yml`, `docs/board/IMPORT.md` |

Fixtures com `doneBySync: false`: `apps/app/__tests__/{useCardEventCrud.test.tsx, groupCardsByColumn.test.ts, runCardFixtures.ts, boardColumnsMove.test.tsx, useBoardCardCrud.test.tsx}` e `apps/api/__tests__/{orchestratorRuns.emulator.test.ts, orchestratorDecide.test.ts}`.

## Contrato

- `CardDTO.doneBySync` é novo e obrigatório. Quem consome: o mapper da API, o app (selo e lista) e os fixtures acima.
- `BoardConfig.backlog.deliveredStatus` chega ao app pelo `BoardViewDTO.config`, sem mudar tipo do SDK.
- `CardSyncWrite` ganhou a variante `relocate`; só `card-sync.ts`, `card.repository.ts` e o `fakeCardRepository` a conhecem.

Códigos de erro novos: nenhum. `apiErrors` não mudou.

## Desvios do plano

1. `pull-request-open.ts` estava na lista de fixtures da §3, mas a linha 280 é um patch de `updatePullRequest`, não um `CardRecord`. Não mexi nele.
2. Card novo criado em Concluído grava `order: 0`, não o `nextOrder`. Com o valor da fila, `nextTasksOrder` (máximo sobre todas as raias) subia uma posição por card entregue e o teste "volta para o fim da fila" de `boardCardsRoutes.test.ts` passou a esperar 6 em vez de 5.
3. `planBacklogSync` foi dividido em `planSpecCard` (helper novo em `card-sync.ts`) porque o Biome recusou a complexidade cognitiva 28. Mesmo comportamento da tabela 4.1.
4. `BoardCardItem` ganhou o componente interno `CardStatusBadges` pelo mesmo motivo (complexidade 17).
5. `storeBoardViewMode` ficou em `shared/lib/boardViewPreference.ts` (`"use client"`), separado de `shared/lib/boardViewMode.ts`. O servidor importa `resolveBoardViewMode` e o nome do cookie; num módulo `"use client"` eles virariam referências de cliente.
6. O texto de `emptyBacklog.body`/`neverSyncedBody` mudou para "cada spec com o status {readyStatus}", como o plano previa; `notReady.hint` ficou como estava.
7. Extra: `emptyHintOf` saiu de `BoardColumns.tsx` para `(components)/emptyHintOf.ts`, para os dois modos usarem a mesma dica de coluna vazia.

## Decisões em aberto

Nenhuma bloqueante. Os tons de cor (violeta, azul, ciano) continuam com os valores de partida do plano.

## Validação

- `pnpm check`: sem erros (rodado depois de `pnpm fix`).
- `pnpm --filter {api,app,@repo/sdk,@repo/kanban-contract,@repo/internationalization} typecheck`: sem erros.
- `pnpm --filter api test`: 98 arquivos, 1205 testes passando.
- `pnpm --filter app test`: 97 arquivos, 781 testes passando (inclui `boardThemeTokens.test.ts` sobre os arquivos novos).
- `pnpm --filter @repo/kanban-contract test`: 19 arquivos, 250 testes passando.
- `apiErrorCodes`: não rodei, não há `error.code` novo.
- Emulador: **não rodei** `cardSyncRelocate.emulator.test.ts`. A máquina tem JDK 17 (`java -version`) e o `test:emulator` exige 21. O arquivo foi escrito e passa no typecheck e no lint.
- Não subi app nem servidor; nenhuma verificação no browser.

Testes escritos: `boardConfig`/`boardLanes`/`specStatus` (contrato), `cardSync` (nove casos novos), `cardMapper`, `orchestratorDecide` (`doneBySync: false` no disparo), `boardCardsRoutes` (`fork-cleanup` em `done` com `doneBySync`, `offline-mode` em Tarefas), `notReadyGroups`, `boardViewMode`, `specStatusBadge`, `boardListView`, e o emulador novo (relocação, corrida de raia, ciclo, execução viva e zerar o marcador no `move`).

## A verificar no `/test`

Nada abaixo foi medido por mim no browser.

1. Primeiro paint em Lista sem mostrar colunas antes, e esqueleto de `loading.tsx` em lista quando o cookie `x-board-view=list` está presente. Repro: trocar para Lista, recarregar, olhar a rede e o primeiro quadro.
2. A escolha de modo vale em outro board (cookie com `path=/`). Repro: abrir um segundo board.
3. Contraste do texto dos sete selos em claro e escuro, e a aparência dos tons novos. Repro: medir com o `agent-browser` nos dois temas.
4. Layout em 390 px da linha da lista (quebra em duas linhas) e da seção Concluído recolhida.
5. Seção da lista abre e fecha pelo teclado no título; foco volta ao menu do card depois de mover (o hook foi extraído de `BoardColumns`; os testes do kanban continuam passando, mas o caminho da lista só tem teste de menu, não de foco).
6. Sync real contra o GitHub falso: `fork-cleanup` em Concluído com "Entregue no repositório", grupos Proposta e Adiada em "Não prontas". A rota com `vi.mock` já prova a resposta; falta ver na tela.
7. Viewer sem `prioritize`: lista sem menu, controle de modo presente. O teste de componente cobre o menu; o controle de modo só se vê na tela.
8. `ToggleGroup` com Radix: clicar no item ativo não deve trocar o modo.

## Lacunas de teste conhecidas

- O emulador novo não foi executado.
- `useMovedCardMenuFocus` na lista não tem teste de foco.
- `BoardViewToggle` e `BoardClient` (troca de vista gravando o cookie) não têm teste de componente.
- `loading.tsx` assíncrono (leitura do cookie) não tem teste.
- Os casos "volta a Tarefas" e "card em etapa com spec `done`" têm prova só em `cardSync.test.ts`, como o plano previa.
