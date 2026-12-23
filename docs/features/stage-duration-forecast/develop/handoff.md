# Handoff do develop: previsão de duração da etapa e do ciclo

Implementação do plano em `analyze/plan.md`, sem commit (as mudanças estão no working tree da branch `feat/stage-duration-forecast`).

## Blueprint → arquivos

**`packages/kanban-contract`** (§10.1)
- `src/stageEstimate.ts` (novo): `computeStageEstimates`, `percentileNearestRank`, `stageEstimateOf`, `cycleForecast` e os tipos.
- `src/index.ts`: reexporta o módulo entre `specStatus` e `stageResult`.
- `__tests__/stageEstimate.test.ts` (novo, 20 casos).

**`packages/sdk`** (§10.2)
- `src/types/board/stageEstimates.ts` (novo, `BoardStageEstimatesDTO`) e export em `src/types/board/index.ts`.
- `src/actions/boardStageEstimates/action.ts` (novo) e registro em `src/client/index.ts` como `boardStageEstimates`.

**`apps/api`** (§10.3)
- `(shared)/lib/stage-estimates.ts` (novo): `loadStageEstimates`, uma chamada a `listFinishedSince(board.id, new Date(0), 200)`.
- `app/(routes)/boards/[id]/stage-estimates/route.ts` (novo): `requireBoardApi("view")`, 503 `STAGE_ESTIMATES_INDEX_MISSING`.
- `__tests__/stageEstimatesRoute.test.ts` (novo, 3 casos).

**`apps/app`** (§10.4), em `app/[locale]/(authenticated)/(common)/(pages)/boards/`
- `(hooks)/useFindBoardStageEstimates.tsx` (novo), `shared/lib/queryKeys.ts` (`boards.stageEstimates`).
- `(components)/stageEstimateText.ts`, `cycleForecastOf.ts`, `CycleForecast.tsx` (novos).
- `(components)/TriggerStageDialog.tsx` (prop `estimate`, item "Duração típica" no `dl`), `StageRunDialogs.tsx` (chama o hook com `enabled: trigger !== null`), `CycleProgressTable.tsx` (prop `forecast`), `(pages)/[id]/cycles/[cycleId]/CycleDetailClient.tsx` (hook com `enabled` em `running`).
- Testes novos: `__tests__/stageEstimateText.test.ts`, `__tests__/cycleForecastOf.test.ts`. Casos novos em `triggerStageDialog.test.tsx` e `cycleDetailClient.test.tsx`. `vi.mock` do hook novo em `stageRunDialogs`, `stageRunDialogsExecutorChoice`, `useStageRunDialogsContinue` e `useStageRunDialogsRunNow`.

**`packages/internationalization`** (§10.5)
- `translations/apps/app/pages/common/boards.ts`: `trigger.estimate` e `cycles.detail.progress.forecast`.
- `translations/packages/shared/utils.ts`: `apiErrors.STAGE_ESTIMATES_INDEX_MISSING`.

**Docs** (§10.6): `docs/PRE-PRODUCTION.md`, novo item no bloco "Índices da página Números" dizendo que a rota `stage-estimates` usa o mesmo índice `run (boardId, finishedAt desc)`.

## Contrato

- Tipos novos em `@repo/kanban-contract`: `StageEstimates`, `StageDurationEstimate`, `CycleForecast`. Nenhum tipo existente mudou.
- `GET /boards/:id/stage-estimates` → `{ data: StageEstimates }`. Consumidor: `useFindBoardStageEstimates` (diálogo de disparo e tela do ciclo).
- Raio de impacto: só leitura, nada gravado no Firestore, sem índice novo, sem env.

## Códigos de erro novos

`STAGE_ESTIMATES_INDEX_MISSING` (503). Entrada em `apiErrors` feita; `pnpm --filter api test apiErrorCodes` passa.

## Desvios do plano

1. **Escopo de log.** `LogScope` é uma lista fechada e não tem `stage-estimates`. A rota usa `logEvent("flow-metrics", "stage-estimates-index-missing")` em vez de abrir escopo novo no pacote `shared`. Se o revisor preferir escopo próprio, é uma linha em `packages/shared/utils/helpers/log.ts`.
2. **Item sem etapa a rodar não conta como "item aberto".** O plano diz `null` quando nenhum item conta. Implementei assim: se todos os itens abertos já passaram da última etapa do ciclo (ou o card está em `done`), a soma seria 0 e a função devolve `null`, em vez de "término agora".
3. **Card numa etapa que saiu do `board.yml`** soma 0 (não estava no plano; evita prever em cima de etapa que não existe).
4. `CycleForecast` recebe `now` opcional (padrão `new Date()`), só para o teste poder fixar o dia. Na tela ninguém passa.
5. `cycleForecast` foi dividida em `remainingStages` (etapa inicial de cada item) e o laço de soma, para caber no limite de complexidade do Biome.

## Decisões em aberto / pendências

Nenhuma bloqueante. Decisões técnicas seguiram as do plano (rota própria, 200 runs, nearest-rank, `view`).

## Validação (comandos e contagens)

- `pnpm --filter <ws> typecheck` para `@repo/kanban-contract`, `@repo/sdk`, `api`, `app` e `@repo/internationalization`: 0 erros em cada um.
- `pnpm check`: "Checked 1696 files", sem erros.
- `pnpm --filter @repo/kanban-contract test`: 44 arquivos, 929 testes passando (20 novos em `stageEstimate.test.ts`).
- `pnpm --filter api test`: 202 arquivos, 2720 testes passando (3 novos em `stageEstimatesRoute.test.ts`).
- `pnpm --filter app test`: 233 arquivos, 2074 testes passando.
- `pnpm --filter @repo/sdk test`: 16 passando.
- `pnpm --filter api test apiErrorCodes`: 1 arquivo, 2 testes passando.
- Comportamento coberto por teste (instrumento: os arquivos acima): nearest-rank com 5 e 20 amostras, janela das 20 mais recentes com entrada fora de ordem, corte abaixo de 5, filtros de `outcome`/`trigger`/`kind`/etapa removida, soma do ciclo (até Testando, até a PR, sem etapa de PR, desconto do decorrido com piso 0, fila, `idle`, `done`), rota chamando `listFinishedSince` com `new Date(0)` e limite 200 e papel `view`, 503 no índice ausente, textos `30–42 min`, `50 min a 1 h 10 min`, `cerca de 1 min`, linha "Duração típica" presente e ausente, previsão presente com ciclo `running` e ausente em `paused`, com etapa sem estimativa e sem resposta da rota.

## A verificar no `/test`

Nada abaixo foi medido em app rodando.

1. **Cache de 5 min compartilhado.** Abrir o diálogo duas vezes em menos de 5 min e conferir no Network uma única chamada a `/stage-estimates`; conferir que o polling de 15 s do ciclo não dispara a rota.
2. **Linha no diálogo e na previsão com dados reais**, em light, dark e 390 px (contraste do texto secundário, quebra de linha da previsão sem rolagem horizontal). Repro: gravar 5 runs `success` por etapa no emulador e abrir o diálogo (`costuma levar 32–35 min` para 25, 30, 32, 35, 50 min).
3. **Horário e fuso.** O texto do horário (`entre HH:mm e HH:mm`, data quando cai noutro dia) usa o fuso de exibição; só os formatadores foram testados indiretamente (regex no teste do ciclo). Conferir o valor numérico contra a soma das etapas.
4. **Papel `view`** abrindo a tela do ciclo e vendo a previsão.
5. **Etapa abaixo do mínimo** (4 amostras): diálogo e ciclo sem faixa, e com a quinta amostra a faixa aparece.
6. **503 real** sem o índice publicado (o emulador não exige índice, então só o teste de rota com mock cobre isso).

## Lacunas de teste conhecidas

- `CycleForecast` (escolha entre hora e data+hora, "por volta de") não tem teste próprio: o teste do ciclo só confere o padrão do texto. Cobrir com `now` fixo no `/test` se o revisor achar necessário.
- Nenhum teste de emulador, como decidido no plano (a consulta é a de `listFinishedSince`).
