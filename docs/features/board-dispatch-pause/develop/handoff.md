# Handoff do develop: pausa dos disparos do board

Implementação da seção 11 do plano, na ordem contrato, SDK, API, app, i18n, docs. Nada foi commitado.
Não há `error.code` novo: `BOARD_ROLE_INSUFFICIENT`, `BOARD_NOT_FOUND` e `VALIDATION_FAILED` já estão em `apiErrors`.

## Blueprint → arquivos

| # | Item | Arquivos |
|---|------|----------|
| 1 | Contrato | `packages/kanban-contract/src/dispatchPause.ts` (novo), `src/index.ts`, `src/roles.ts` (`canPauseDispatches`), `src/boardActivity.ts` (`dispatch_pause`, `dispatch_resume`); testes em `__tests__/roles.test.ts` e `__tests__/boardActivity.test.ts` |
| 2 | SDK | `packages/sdk/src/types/board/board.ts` (`BoardDTO.dispatchPause`, `BoardDispatchPauseDTO`, `PauseBoardDispatchesRequest`), `types/board/card.ts` (`CardListMeta.dispatchPause`), `actions/board/action.ts` (`pauseDispatches`, `resumeDispatches`) |
| 3 | API: pausa e fila | `(shared)/mappers/board.mapper.ts` (`toDispatchPause`), `(shared)/repositories/board.repository.ts` (`pauseDispatches`, `resumeDispatches` em transação), `(shared)/lib/orchestrator/decide.ts` (`pickPromotions` com `paused`), `(shared)/lib/orchestrator/orchestrator.ts` (tipo `Board`, curto-circuito e `pick` em `pumpBoard`) |
| 4 | API: rotas | `(shared)/lib/board-access.ts` (capacidade `pauseDispatches`), `(shared)/validation/board.schema.ts` (`parsePauseDispatches`), `(shared)/lib/orchestrator/dispatch-pause.ts` (novo), `app/(routes)/boards/[id]/pause/route.ts` e `resume/route.ts` (novos), `cards/route.ts` (`meta.dispatchPause`) |
| 5 | Comentário de PR | `orchestrator.ts` (`isCommentRunStillQueued`, usada em `onPullRequestComment`) |
| 6 | App: pausar e retomar | `(hooks)/useBoardCrud.tsx`, `(hooks)/useListBoardCards.tsx` (`syncDispatchPause`), `(hooks)/useBoardDispatchPause.tsx` (novo), `(components)/BoardDispatchPauseBanner.tsx` (novo), `(components)/PauseDispatchesDialog.tsx` (novo), `(pages)/[id]/BoardClient.tsx` (hook local `useDispatchPauseControls`, faixa, botão) |
| 7 | App: selo e atividade | `cardTurnStatus.ts` (`dispatch_paused`), `CardTurnBadge.tsx`, `CardNextStep.tsx`, `nextStepOf.ts`, `boardActivityText.ts` |
| 8 | i18n | `packages/internationalization/translations/apps/app/pages/common/boards.ts` (`board.dispatchPause`, `board.card.turn.dispatchPaused`, `cardDetail.nextStep.dispatchPaused`, `activity.kinds.dispatch_*`) |
| 9 | Docs | `docs/board/ARCHITECTURE.md`, `docs/board/ACCESS.md`, `docs/board/SCREENS.md` |

## Contrato e raio de impacto

- `BoardDTO.dispatchPause` é campo obrigatório novo. Consumidores: `board.mapper.ts` (único construtor real), `useBoardDispatchPause`, `BoardClient`.
- `CardListMeta.dispatchPause` é obrigatório. Consumidores: `cards/route.ts` e `fetchBoardCards`. Três testes do app montavam `meta` à mão e ganharam `dispatchPause: null` (`cardPolling`, `cardsCursorRetention`, `mergeCardChanges`).
- `cardTurnStatus` ganhou o terceiro argumento opcional `{ dispatchPaused }` e o `kind` `dispatch_paused`. `CardTurnBadge` e `CardNextStep` passaram a chamar `useBoardDispatchPause(card.boardId)`, que lê o cache de `useFindBoardById`. Qualquer teste que renderize esses dois componentes sem `QueryClientProvider` precisa mockar o hook: cinco arquivos existentes ganharam o `vi.mock` (`boardColumnsMove`, `boardListView`, `cardPullRequest`, `cardRunActions`, `newDiscoveryForm`).

## Desvios do plano

1. **`pick` usa `Boolean(stored.dispatchPause)` e não `!== null`.** Os mocks de `promote` em `orchestratorTick.test.ts` passam um board parcial sem o campo; `undefined !== null` leria como pausado. O mapper real sempre devolve `null` ou o objeto, então o comportamento em produção é o mesmo.
2. **Testes de `pumpBoard` com board pausado ficaram em `orchestratorTick.test.ts`**, não em `orchestratorDispatchPause.test.ts`. `dispatch-pause.ts` importa `pumpBoard` e `stopRun` do mesmo módulo, então o teste de `pauseDispatches`/`resumeDispatches` mocka o orquestrador inteiro, e o de `pumpBoard` precisa do orquestrador real. Um mock por arquivo.
3. **Teste do `GET cards` no arquivo existente `cardReadBudget.test.ts`**, que já cobre os três modos da rota.
4. **Hook `useDispatchPauseControls` dentro de `BoardClient.tsx`**, não em arquivo próprio. O lint (`noExcessiveCognitiveComplexity`, `useMaxParams`) obrigou a tirar a lógica do componente; `headerActions` passou a receber um objeto.
5. **Faixa com `<output>`** no lugar de `<div role="status">`, por causa da regra `useSemanticElements` do Biome. `<output>` tem `role="status"` implícito.
6. **Faixa quebra o texto em volta do `{login}`** (`banner.split("{login}")`) para pôr `translate="no"` só no login, sem concatenar frase fora do dicionário.
7. Comentário de PR (`isCommentRunStillQueued`): o plano descrevia a checagem inline; virou função própria no `orchestrator.ts`, com o mesmo critério (`activeRun.phase === "queued"`, depois `trigger === "pr_comment"` e `status === "queued"` na run lida).
8. Docstrings de exemplo do plano: mantive só os que passam na regra de comentários (porquê, 1 a 3 linhas).

## Decisões em aberto e bloqueios

Nenhuma. O emulador não rodou (ver abaixo), e isso é limite de ambiente, não pendência de decisão.

## Validação (instrumentos)

| O que | Comando | Resultado |
|-------|---------|-----------|
| Typecheck | `pnpm --filter <ws> typecheck` para `@repo/kanban-contract`, `@repo/sdk`, `@repo/internationalization`, `api`, `app` | sem erro nos cinco |
| Lint e formato | `pnpm check` | `Checked 1253 files ... No fixes applied`, 0 erros |
| Testes `@repo/kanban-contract` | `pnpm --filter @repo/kanban-contract test` | 26 arquivos, 464 testes passando |
| Testes `api` | `pnpm --filter api test` | 150 arquivos, 1975 testes passando |
| Testes `app` | `pnpm --filter app test` | 141 arquivos, 1244 testes passando |
| Testes `@repo/sdk` e `@repo/internationalization` | `pnpm --filter <ws> test` | 16 e 33 testes passando |
| `apiErrorCodes` | não rodado | nenhum `error.code` novo |

Testes novos ou estendidos, por comportamento:

- Papel: `canPauseDispatches` recusa `null` e `viewer`, aceita `operator`, `maintainer`, `owner` (`roles.test.ts`).
- Atividade: schema aceita `dispatch_pause` com inteiro ≥ 0 e `dispatch_resume`; recusa negativo, fracionário e chave extra (`boardActivity.test.ts`).
- Fila: `pickPromotions` com `paused: true` devolve `[]` mesmo com retentativa vencida (`orchestratorDecide.test.ts`).
- Mapper: ausente, `null`, não objeto, sem `pausedAt`, sem `pausedBy` e `login` não string leem `null`; válido devolve ISO e `pausedBy` sem campos extras (`boardMapper.test.ts`).
- `pumpBoard`: board pausado não lista runs nem escolhe executor; board desatualizado com documento pausado chama `promote` e nada começa; sem pausa a run começa (`orchestratorTick.test.ts`).
- `pauseDispatches` e `resumeDispatches`: ordem `pause` → `list` → `stop`; só run `card` `running`; conta só as paradas `ok`; sem `stopRuns` não lista; `resume` chama `pumpBoard` com o board retomado, também quando `changed` é `false` (`orchestratorDispatchPause.test.ts`).
- Comentário de PR: run `pr_comment` `queued` não marca `unhandledCommentAt`; run `queued` de outro gatilho e run `running` marcam como antes (`orchestratorPullRequest.test.ts`).
- Rotas: `viewer` recebe 403 nas duas; corpo ausente, JSON inválido, `stopRuns` ausente, não booleano ou chave extra dão 400 e não pausam; pausa nova e pausa repetida que parou runs registram atividade; pausa repetida sem parada e retomada sem pausa respondem 200 sem registro; `BOARD_NOT_FOUND` vira 404 (`boardDispatchPauseRoutes.test.ts`).
- `GET cards`: `meta.dispatchPause` presente nos modos `unchanged`, `changes` e `full` (`cardReadBudget.test.ts`).
- Hooks: pausar e retomar gravam o `detail`, invalidam os cards e chamam `successAlert`; erro chama `errorAlert` e não mexe no cache (`useBoardCrud.test.tsx`); `fetchBoardCards` copia a pausa para o `detail`, não reescreve quando igual e ignora board fora do cache (`cardPolling.test.tsx`).
- Selo e frase: run `queued` com pausa vira `dispatch_paused`, inclusive com `notBefore` futuro e com espera por limite de uso; `waiting_runner` e `running` não mudam; `nextStepOf` devolve a frase nova; `CardTurnBadge` mostra "Board pausado" e `data-card-turn="dispatch_paused"` (`cardNextStep.test.tsx`).
- Faixa e diálogo: faixa mostra login e data sem papel; "Retomar" só com `canResume`; diálogo abre com o checkbox desmarcado, confirma `false` ou `true`, desabilita a confirmação em `isPending`, zera o checkbox ao fechar (`boardDispatchPause.test.tsx`).
- Atividade na tela: os três textos (`boardActivityItem.test.tsx`).

## A verificar no `/test`

Nenhum item abaixo foi medido; só os testes acima rodaram.

1. **Caso de emulador escrito, não executado.** O caso novo de `orchestratorRuns.emulator.test.ts` (pausa pelo repositório, segunda pausa mantém `pausedBy`, `triggerStage` deixa as duas runs `queued`, retomar promove uma com WIP 1) não rodou: a máquina tem JDK 17 e o `test:emulator` exige 21. Repro: `pnpm --filter api test:emulator` com JDK 21. É o único teste que prova que o campo gravado pela transação da pausa é o que a transação de `promote` lê no documento real.
2. **Critérios 1 a 8 da seção 9 do plano na tela**, com emulador, seed e executor `fake`: pausar sem parar, pausar parando (botão destrutivo e contagem), retomar com WIP 1, `viewer` sem botões, outra aba vendo a faixa pelo polling, ciclo durante a pausa, duplo clique, tela de Atividade.
3. **403 do `viewer` pela rede.** Os testes de rota mocam o guard. Repro: `POST /boards/:id/pause` com a sessão de um `viewer` e conferir `BOARD_ROLE_INSUFFICIENT`; e com um `operator` cujo papel no GitHub é `read`, para exercitar `resolveEffectiveRole` de verdade.
4. **Tema claro, escuro e 390 px** da faixa, do diálogo e do selo. Nenhuma medição visual foi feita. O `<output>` da faixa usa `flex-wrap`; conferir se o botão "Retomar" quebra para baixo do texto sem cortar.
5. **Foco do diálogo** ao abrir, fechar e confirmar (o `StopCycleDialog` serve de comparação).
6. **Board aberto sem run na fila** não faz polling (risco registrado no plano): a faixa só aparece ao recarregar ou quando surgir uma run.
7. **`stopRun` com o board pausado dentro de um ciclo**: o item sai como `stopped`, o próximo fica na fila e o ciclo segue `running` com `onFailure: stop`. Coberto só por leitura de código e pelos mocks.

## Lacunas de teste conhecidas

- Não há teste do `BoardClient` inteiro (botão no cabeçalho aparece só para `operator`+ e some com o board pausado, faixa no topo). A lógica está em `useDispatchPauseControls` e no JSX de `BoardScreen`; o QA cobre pela tela.
- Não há teste de integração do `stopRun` em lote contra o Firestore: o laço é testado com `stopRun` mockado.
