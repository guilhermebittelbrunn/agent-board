# Revisão: previsão de duração da etapa e do ciclo

Revisão do diff `origin/main...HEAD` da branch `feat/stage-duration-forecast`, sem os arquivos que vieram de `main` no merge `3f681867`. Execução no modo board, dentro de um ciclo: sem perguntas, decisões técnicas pela escada `.claude/cycle-policy.md` → spec → padrão do repo → menor impacto.

## Branch

- `feat/stage-duration-forecast`, reutilizada. É a branch do card; no modo board quem nomeia a branch é o board, então a revisão não criou nem renomeou nada.
- Base: `origin/main`, já mesclada em `3f681867`.
- Regex do nome: `branch OK: feat/stage-duration-forecast` (forma sem `project`, aceita para mudança em vários apps).

## Achados

| Severidade | Arquivo:linha | Problema | Ação |
|---|---|---|---|
| 🟡 | `packages/kanban-contract/src/stageEstimate.ts:161-171` (antes da correção) | Item `pending` com o card numa coluna de etapa somava a partir da etapa do card (ou da seguinte, com o card `idle`). O orquestrador começa todo item pela primeira etapa, onde quer que o card esteja (`apps/api/(shared)/lib/orchestrator/cycle.ts:214`, `startItem` dispara `stages[0]`), e o plano diz o mesmo. Uma tarefa rodada à mão antes de chegar a vez dela no ciclo deixava a previsão curta. | Corrigido: item `pending` conta de `0` até a última etapa do ciclo; card em `done` continua somando 0. |
| 🟡 | `apps/app/__tests__/cycleForecastOf.test.ts:49-59` | O caso "matches each item to its card by slug" usava item `pending` com card `idle` em `develop` e esperava só a etapa `review`, ou seja, fixava o comportamento do achado acima. | Ajustado: o item do caso passa a ser `running`, que é o que o caso quer provar (casar item e card pelo slug). O valor esperado (5 e 10 min) não mudou. |
| 🟢 | `apps/api/app/(routes)/boards/[id]/stage-estimates/route.ts:12` | Log com escopo `flow-metrics`, porque `LogScope` é lista fechada em `packages/shared`. | Mantido (desvio 1 do develop). Abrir escopo novo mexeria em outro pacote por um evento de log; a rota lê as mesmas runs da página Números. |
| 🟢 | `apps/api/(shared)/lib/stage-estimates.ts:15-19` | As 200 runs mais recentes valem para todas as etapas e todos os gatilhos. Num board com muito retrabalho ou muitas runs de PR, uma etapa rara pode ficar abaixo de 5 amostras mesmo com histórico antigo suficiente. | Sem mudança. É o limite decidido no plano para caber no orçamento de leituras; o efeito é só esconder a faixa. |

Nada bloqueante.

### Conferido e conforme (✅)

- Rota: `export const GET = requireBoardApi("view", …)`. O guard resolve o papel efetivo (`resolveBoardAccess` → `effectiveRoleOf`, `apps/api/(shared)/lib/board-access.ts:152`) e recusa com 404/403 antes do handler. A consulta usa o `board.id` do guard, não o parâmetro da URL.
- Erro por código: `STAGE_ESTIMATES_INDEX_MISSING` com 503 via `HTTP_STATUS.SERVICE_UNAVAILABLE`, entrada em `apiErrors` (`packages/internationalization/translations/packages/shared/utils.ts:325`). Outros erros sobem para o tratamento padrão, sem mensagem interna na resposta.
- Leituras do Firestore: uma consulta por chamada, até 200 documentos (`listFinishedSince(board.id, new Date(0), 200)`), no índice `run (boardId, finishedAt desc)` que já está em `firestore.indexes.json`. Runs apagadas são filtradas depois da leitura e contam no orçamento.
- SDK: `BoardStageEstimatesActions` segue o padrão (classe default, `request<Response<T>>`, `data.data`, erro cru), registrada no `Client`. O DTO é alias do tipo do contrato, sem schema paralelo.
- Raio de impacto: tipos e símbolos novos, nenhum existente mudou. `TriggerStageDialog` ganhou a prop opcional `estimate`; o outro consumidor (`runDialogFocus.test.tsx`) não precisa passá-la. `CycleProgressTable` ganhou `forecast` opcional e só tem um consumidor (`CycleDetailClient`).
- Hook `useFindBoardStageEstimates` + `findBoardStageEstimates` no mesmo arquivo, com `useAuthorizedQuery`, `enabled` coerente e `staleTime` de 5 min. A chave `boards.stageEstimates(id)` não é invalidada por nenhuma mutation (nada invalida `queryKeys.boards.all`).
- i18n: nenhum texto solto em JSX; chaves em `trigger.estimate` e `cycles.detail.progress.forecast`. Horário formatado com `Intl.DateTimeFormat` pelos formatadores do app, no fuso de exibição.
- Segurança (skill `security-audit`, modo guidance, só leitura): a rota é de leitura, o único dado do cliente é o `id` do board, que passa pelo guard de papel, e a resposta traz só chaves de etapa e durações. Não toca sessão, token, segredo, webhook, runner nem regra do Firestore. Nenhum achado.
- UI (`web-design-guidelines`, só leitura): `tabular-nums` na previsão, faixa com travessão tipográfico, dica em `text-muted-foreground`, nenhum estado interativo novo. A previsão só aparece depois que a consulta responde no cliente, então não há risco de divergência de hidratação.
- Motion (`review-animations`): o diff não tem animação nem transição. Nada a revisar.
- Comentários: nenhum cita o fluxo. O único que a revisão acrescentou explica a regra do orquestrador.
- Corte da spec: as quatro caixas do MVP estão cobertas. Há uma divergência já registrada no `STATE.md`: a spec sugeria um campo na resposta que o disparo e o ciclo já consomem, e a entrega usa a rota própria `GET /boards/:id/stage-estimates`, porque as duas respostas existentes têm polling e somariam até 200 leituras a cada poll.

## Correções aplicadas

- `packages/kanban-contract/src/stageEstimate.ts`: `remainingStages` devolve `{ first: 0, runningIndex: -1 }` para todo item `pending` cujo card não está em `done`, com um comentário de uma linha sobre a regra do orquestrador. Antes, o item `pending` com card numa coluna de etapa seguia o mesmo cálculo do item `running`.
- `apps/app/__tests__/cycleForecastOf.test.ts`: o caso de casamento por slug usa item `running` (cast `as CycleDTO["items"]`, como o resto do arquivo já faz com o ciclo).

## Decisões tomadas sem pessoa no teclado

1. Item `pending` sempre recomeça na primeira etapa; card em `done` soma 0. Regra: `repo_pattern` (o `startItem` do orquestrador) e o plano. Técnica.
2. Manter o escopo de log `flow-metrics` na rota nova. Regra: `least_impact`. Técnica.
3. Ajustar o caso de teste em vez de reverter a correção, porque o caso fixava o comportamento errado. Regra: `.claude/cycle-policy.md` §3 ("defeito encontrado no caminho, corrija"). Técnica.

## Verificar no `/test`

As afirmações do handoff abaixo dependem de execução. A primeira e a sexta sustentam o corte de leituras e o modo degradado.

1. **Cache de 5 min e nenhuma chamada no polling.** Repro: abrir o diálogo de disparo duas vezes em menos de 5 min e contar uma única chamada a `/stage-estimates` no Network; deixar a tela do ciclo aberta por 1 min e conferir que o polling de 15 s não chama a rota.
2. **Faixa no diálogo com dados reais**, em tema claro, escuro e 390 px. Repro: gravar no emulador 5 runs `success` de uma etapa com 25, 30, 32, 35 e 50 min e abrir o diálogo; esperado "Duração típica: costuma levar 32–35 min" e a nota "Mediana e p80 das últimas 5 execuções com sucesso.".
3. **Horário da previsão e fuso.** Repro: ciclo em `running` com um item `pending` e estimativas conhecidas; conferir que o horário mostrado é `agora + soma das medianas` e `agora + soma dos p80` no fuso de exibição, e que aparece data quando o fim cai noutro dia.
4. **Papel `view`** abrindo a tela do ciclo e vendo a previsão.
5. **Mínimo de amostras.** Repro: etapa com 4 runs `success`; diálogo sem a linha "Duração típica" e ciclo sem previsão. Gravar a quinta e conferir que as duas aparecem (respeitando o cache de 5 min).
6. **503 sem o índice.** O emulador não exige índice; só o teste de rota com mock cobre o caminho. Repro possível: conferir no teste de rota e, se houver projeto sem o índice, chamar a rota e ver a tela sem faixa e sem previsão, sem toast de erro.
7. **Correção desta revisão.** Repro: ciclo em `running` com um item `pending` cujo card foi rodado à mão até `develop` (`idle`); a previsão deve somar desde a primeira etapa.

## Lacunas de teste

- Nova, aberta: `cycleForecast` com item `pending` e card numa coluna de etapa (`idle` e `queued`) somando desde a etapa 0, em `packages/kanban-contract/__tests__/stageEstimate.test.ts`.
- Do handoff, continua aberta: `CycleForecast` sem teste próprio para a escolha entre hora e data+hora e para o texto "por volta de". O teste do ciclo só confere o padrão do texto.
- Do handoff, fora de escopo: teste de emulador da consulta. A consulta é a de `listFinishedSince`, já usada pela página Números, e o plano decidiu não cobrir de novo.
- O `/test` precisa rodar as suítes de `@repo/kanban-contract` e `app`: a revisão mudou a regra e um caso de teste sem rodar nenhuma das duas.

## Gates estáticos

- `pnpm turbo run typecheck` em `@repo/kanban-contract`, `@repo/sdk`, `api`, `app` e `@repo/internationalization`: 5 de 5 com sucesso, 0 erros. Depois do ajuste do teste, `pnpm --filter app typecheck` de novo: 0 erros.
- `pnpm check`: "Checked 1712 files", sem correções.
- `pnpm --filter api test apiErrorCodes`: 1 arquivo, 2 testes passando.
- Varredura de segredo em `docs/features/stage-duration-forecast/`: nada encontrado.

## Plano de commits

1. `fix(kanban-contract): start pending cycle items from the first stage in the forecast`
   - `packages/kanban-contract/src/stageEstimate.ts`
2. `test(app): match forecast items to cards with a running cycle item`
   - `apps/app/__tests__/cycleForecastOf.test.ts`
3. `docs(features): stage-duration-forecast review`
   - `docs/features/stage-duration-forecast/review/review.md`
   - `docs/features/stage-duration-forecast/STATE.md`

## Commits realizados

- `9fc5033b` fix(kanban-contract): start pending cycle items from the first stage in the forecast
- `beb8c96a` test(app): match forecast items to cards with a running cycle item
- `docs(features): stage-duration-forecast review`, com este arquivo e o `STATE.md`

Antes dos commits, o orquestrador rodou as duas suítes que a correção toca: `stageEstimate.test.ts` (20 testes) e `cycleForecastOf.test.ts` (7 testes), todos passando. Os commits foram enviados para `origin/feat/stage-duration-forecast` junto com o merge de `origin/main` (`3f681867`).
