# Handoff: tirar e reordenar tarefas de um ciclo em andamento

Implementado conforme [`analyze/plan.md`](../analyze/plan.md), com as 14 decisões da seção 12. Nada foi commitado e o
índice está vazio. Não subi o app nem abri browser: o que depende de tela renderizada está em "A verificar no `/test`".

Caminhos abreviados: `API/` = `apps/api/(shared)/`, `B/` =
`apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/`.

## Blueprint → arquivos

| Blueprint | Arquivos |
|-----------|----------|
| 10.1 contrato | `packages/kanban-contract/src/cycle.ts` |
| 10.2 SDK | `packages/sdk/src/types/board/cycle.ts`, `packages/sdk/src/actions/boardCycle/action.ts` |
| 10.3 mapper e detalhe | `API/mappers/cycle.mapper.ts`, `API/lib/cycle-detail.ts` |
| 10.3 repositório | `API/repositories/cycle.repository.ts` (`editQueue`, `writeAdvance`, `notDrivingRefusal`, `cycleBusySlugs` na criação) |
| 10.3 orquestrador | `API/lib/orchestrator/cycle.ts` (`editQueue`, `finishAdvance` no lugar do laço, `removedBy: null`) |
| 10.3 rota e schema | `apps/api/app/(routes)/boards/[id]/cycles/[cycleId]/queue/route.ts`, `API/validation/cycle.schema.ts` |
| 3.2 ocupado e total | `API/lib/orchestrator/cycle-schedule.ts`, `API/lib/board-notifications.ts` |
| 10.4 fila na tela | `B/(components)/CycleQueue.tsx`, `CycleQueueActions.tsx`, `RemoveCycleItemDialog.tsx`, `cycleDependents.ts`, `CycleProgressTable.tsx`, `cycleProgress.ts`, `CycleActivity.tsx`, `B/(hooks)/useBoardCycleCrud.tsx`, `CycleDetailClient.tsx` |
| 10.4 totais | `B/(components)/CycleSummary.tsx`, `boardSearchItems.ts`, `BoardCyclesClient.tsx`, `NewCycleClient.tsx` |
| 10.5 i18n | `translations/apps/app/pages/common/boards.ts`, `translations/packages/shared/utils.ts` |
| 10.6 documentação | `docs/board/ARCHITECTURE.md`, `docs/board/SCREENS.md` |

`apps/runner`, `kit/` e `apps/e2e` não mudaram. Sem env, índice ou regra nova.

## Contrato

`CycleItemStatus` ganha `removed`. Entram `CycleItemDTO.removedByLogin`, `CycleDetailDTO.queueChanges`,
`CycleQueueChangeDTO`, `EditCycleQueueRequest` e `boardCycle.editQueue`. Os consumidores são os da tabela 3.2 do
plano; `userId` de quem tirou não sai no DTO (`cycleMapper.test.ts`).

## Códigos de erro novos

`CYCLE_ITEM_NOT_FOUND` (404), `CYCLE_ITEM_STARTED`, `CYCLE_ITEM_LEFT` e `CYCLE_ORDER_CHANGED` (409). Os quatro têm
texto em `apiErrors` (`pnpm --filter api test apiErrorCodes`: 2 passando).

## Tela

Ciclo, tabela de andamento: coluna "Fila" só com `trigger`, ciclo `running` ou `paused` e pendente; reusa `Button`,
`Tooltip`, `AlertDialog` e os tokens; sem animação de linha; a linha tirada fica sem número e com o título apagado.
Os estados de carregando e erro são os que a tela já tinha. Ficaram de fora arraste e menu.

## Comportamento medido

| Afirmação | Instrumento |
|-----------|-------------|
| Subir e descer trocam só entre pendentes; `over` divergente e estado errado recusam; tirada vai para o fim | `packages/kanban-contract/__tests__/cycle.test.ts` (975 passando no pacote) |
| Rota: 200 nas duas ações, cada código novo, 400, 403, ciclo na fila, terminado e inexistente; tirar a última sem nada rodando conclui, avisa uma vez e chama o próximo da fila | `apps/api/__tests__/boardCyclesRoutes.test.ts`, com repositório em memória |
| `removedBy` e `queueChanges` sobrevivem ao Firestore; o ciclo pausado conclui, solta `pausedCycleId` e o próximo passa a segurar o board | `orchestratorRuns.emulator.test.ts` contra o emulador (222 passando) |
| Card da tirada fora de `cards`; 10 entradas de agente preservadas | `cycleDetail.test.ts` |
| Coluna por papel e status, `aria-disabled` no topo e no fim, corpo enviado, texto de dependente, anúncio, atividade, total | `apps/app/__tests__/cycleDetailClient.test.tsx` (jsdom) |
| Foco volta ao botão ao cancelar e vai para "Andamento" ao tirar | o mesmo arquivo, só em jsdom |
| Cache atualizado com a resposta; recusa mostra o texto e invalida o detalhe | `useBoardCycleCrud.test.tsx` |

## Desvios e decisões tomadas na implementação

- Mover ignora um segundo clique enquanto a edição anterior não respondeu. O segundo mandaria a vizinha velha e
  voltaria como `CYCLE_ORDER_CHANGED`. Sem mudança visual.
- O foco depois do diálogo é devolvido pelo `CycleQueue`, nos dois casos. O plano supunha que o Radix devolveria ao
  botão no cancelar, mas sem `AlertDialogTrigger` ele não tem para onde voltar.
- O diálogo não fecha por Esc nem por "Manter no ciclo" enquanto a requisição corre, como em `DiscardProposalDialog`.
- Os três botões têm tooltip com atraso de 300 ms; o de tirar usa o ícone `CircleMinus`.
- No teste de emulador, a primeira tarefa sai por `needs_input`, não por sucesso: com o ciclo pausado, a etapa seguinte
  dela fica na fila e a tarefa não terminaria.
- `writeAdvance` recebe `queueChanges` como parâmetro próprio, no lugar do `extra` do blueprint.

## Validação

- `JAVA_HOME=<zulu-21> pnpm turbo run lint typecheck test test:emulator`: 28 de 28 tasks. api 2774, emulador 222, app
  2188, kanban-contract 975, runner 466, sdk 16, internationalization 33. O `java` padrão da máquina é o 17, então o
  emulador precisa do `JAVA_HOME`.
- `pnpm check`: 1733 arquivos, sem erro.

## A verificar no `/test`

Os seis itens da seção 8 do plano continuam abertos, nenhum foi medido em browser:

1. Foco no botão da mesma tarefa depois de subir e de descer (Chromium; o React move o nó).
2. Foco em "Andamento" depois de tirar e de volta ao botão ao cancelar, na página e no painel sobreposto.
3. Em 390 px a coluna "Fila" aparece sem rolar e os três alvos não se cruzam.
4. Contraste do título e do selo da linha tirada, claro e escuro.
5. A mudança da fila na hora certa entre as entradas dos agentes.
6. Cliques seguidos em "Subir" sem recusa.

Também os fluxos F1 a F8 da mesma seção, e o tooltip que abre quando o foco volta ao botão depois de cancelar.

## Riscos e lacunas

- Rollback da API com um ciclo ativo que tenha tarefa tirada a devolve à fila (seção 13 do plano). Publique a API antes
  do app.
- O repositório em memória de `boardCyclesRoutes.test.ts` repete a regra de `editQueue`; a transação real só é coberta
  pelo teste de emulador, no caminho feliz.
- A agenda pegar a tarefa tirada está coberta em `cycleScheduleRun.test.ts`; nenhum teste disputa edição e avanço em
  paralelo.
