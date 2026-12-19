# Handoff do develop: última ação do agente no card

Implementado seguindo o plano sem desvio de desenho. O resumo da última ferramenta fica em `run.lastAction`,
sai na `meta.liveActivity` da lista de cards e o app o copia para `CardDTO.liveActivity`.

## Blueprint para arquivos

| Item do plano | Arquivos |
|---------------|----------|
| Contrato (`RunLastAction`, `CardLiveActivity`, `lastToolAction`) | `packages/kanban-contract/src/sessionLog.ts`, teste em `packages/kanban-contract/__tests__/sessionLog.test.ts` |
| SDK | `packages/sdk/src/types/board/run.ts` (`CardLiveActivityDTO`), `packages/sdk/src/types/board/card.ts` (`CardDTO.liveActivity`, `CardListMeta.liveActivity`) |
| Heartbeat grava `lastAction` | `apps/api/(shared)/repositories/run-session.repository.ts` (`writeSessionInTransaction` devolve `{ lastSeq, lastAction }`), `apps/api/(shared)/repositories/runner.repository.ts` (`recordTurns` escreve a sessão antes do update da execução; helpers `writeHeartbeatSession` e `lastActionUpdate`, extraídos para ficar no limite de complexidade do Biome) |
| Mapper da execução | `apps/api/(shared)/mappers/run.mapper.ts` (`RunRecord.lastAction`, `toLastAction`, `newRunDocument` com `null`) |
| Limpeza ao fechar | `apps/api/(shared)/repositories/run.repository.ts` (`finishOnCard` e `stop` gravam `lastAction: null`) |
| `tick` e `tickSafely` devolvem as execuções | `apps/api/(shared)/lib/orchestrator/orchestrator.ts`, `apps/api/(shared)/lib/orchestrator/tick-safely.ts` |
| `meta.liveActivity` | `apps/api/(shared)/lib/card-live-activity.ts` (novo), `apps/api/app/(routes)/boards/[id]/cards/route.ts` |
| App: junção | `boards/(components)/mergeCardChanges.ts` (`applyLiveActivity`), `boards/(hooks)/useListBoardCards.tsx`, `boards/(pages)/[id]/page.tsx` |
| App: linha | `boards/(components)/CardLiveActivity.tsx` (novo, com `liveActivityAgo`), `BoardCardItem.tsx`, `BoardListView.tsx` |
| i18n | `packages/internationalization/translations/apps/app/pages/common/boards.ts`, bloco `board.card.liveActivity` |

Testes: `apps/api/__tests__/{cardLiveActivity,tickSafely,orchestratorTick,runMapper,cardReadBudget,runSession.emulator}.test.ts`,
fixtures `runnerFixtures.ts` e `orchestratorDecide.test.ts`; `apps/app/__tests__/{mergeCardChanges,cardLiveActivity,boardCardItem,boardListView}.test.ts(x)`.

## Contrato e raio de impacto

- `writeSessionInTransaction` mudou de retorno (`number | null` para objeto). Dois chamadores, ambos em
  `runner.repository.ts`; `finishRun` ignora o retorno.
- `tick` passou a devolver `RunRecord[]` e `tickSafely` `RunRecord[] | null`. Os outros chamadores ignoram o retorno.
- `RunRecord` ganhou `lastAction`; fixtures de teste que montam `RunRecord` inteiro precisaram do campo.
- `CardDTO.liveActivity` e `CardListMeta.liveActivity` são opcionais; `toRunDTO` e `toCardRunDTO` não levam o campo.

## Códigos de erro novos

Nenhum. Nada em `apiErrors`.

## Desvios

- `recordTurns` ficou com dois helpers de módulo (`writeHeartbeatSession`, `lastActionUpdate`) para não passar
  de 15 de complexidade cognitiva. Comportamento igual ao blueprint.
- `boardRenderCounts.test.tsx` não foi alterado. A garantia de que um poll sem mudança não re-renderiza card vem
  da identidade do array e dos objetos em `applyLiveActivity` (testada em `mergeCardChanges.test.ts`); o contador
  de render real fica para o `/test`.
- O caso de emulador cobre o segredo mascarado e o heartbeat só com `text`. `finishOnCard` deixando `lastAction:
  null` não foi coberto no emulador (precisa semear card e estágio).
- `cardReadBudget.test.ts` ganhou `ownersWaitingForSlot` no mock de `executor-choice`: sem ele, o `tick` real
  falhava ao fechar uma execução e os testes de `meta.liveActivity` viam `null`.

## UI: o que as skills de design decidiram

Linha de texto única, fonte mono 11 px em tom apagado, tokens existentes, sem cor nova nem animação (o selo
"Rodando" já pulsa). Estados: sem linha antes da primeira ferramenta, linha cheia truncada com `title`, linha
mantida quando o `tick` falha. `CardLiveActivity` tem o próprio `useNow(30_000)`, então o relógio re-renderiza a
linha e não o card. Componente do design system novo: nenhum. Isso não é validação visual.

## Validação (instrumentos)

- `pnpm check`: sem erros (1687 arquivos).
- `pnpm --filter <app|api|@repo/sdk|@repo/kanban-contract|@repo/internationalization> typecheck`: 0 erros.
- `pnpm --filter api test`: 202 arquivos, 2727 testes passando. `pnpm --filter app test`: 232 arquivos, 2063
  passando. `pnpm --filter @repo/kanban-contract test`: 43 arquivos, 911 passando.
- `pnpm --filter api test apiErrorCodes`: 2 testes passando (sem código novo).
- Medido por teste unitário: `meta.liveActivity` em `full`, `changes` e `unchanged` com `tickSafely` real e
  `listActive` mockado, e `cardReads() === 0` no `unchanged` (`cardReadBudget.test.ts`); `null` com a resposta 200
  quando `listActive` falha; `lastToolAction`, `toLastAction`, `cardLiveActivityOf`, `applyLiveActivity` e
  `liveActivityAgo` nos limites de 59 s, 60 s, 59 min e 60 min; render da linha no Quadro e na Lista com
  `useFakeTimers` ("há 2 min", "subagente ·", `title` inteiro, "Última ação:" em `sr-only`).
- Não rodei: `pnpm --filter api test:emulator` (o ambiente tem JDK 17, o suite pede 21, e há um emulador
  Firestore sozinho de pé). Não subi app nem browser.

## A verificar no `/test`

1. Emulador (JDK 21): `runSession.emulator.test.ts`, caso novo "keeps the masked last tool...": prova a ordem das
   escritas na transação real e o `Timestamp` no campo. Também gravar `lastAction` e fechar com `finishOnCard` e
   `stop`, e conferir `lastAction: null` no documento.
2. F1 a F4 do plano: duas etapas rodando, linha muda sem recarregar (heartbeat de 30 s mais poll de 15 s), linha
   na Lista, "subagente ·" e sumiço da linha ao terminar. Sem runner, gravar `lastAction` pelo emulador.
3. F5: `TOKEN=abc12345678 pnpm ...` como `detail` aparece com `***` no card e no documento.
4. F6: pela aba de rede, `meta.mode` continua `unchanged` entre mudanças de card com duas etapas rodando.
5. F7: 390 px, claro e escuro: linha em uma linha com reticências, tempo visível, menu do card sem empurrar.
   Nada disso foi medido; só o JSX e as classes (`min-w-0 flex-1 truncate`, `shrink-0`) sustentam a expectativa.
6. Contagem de render real: `boardRenderCounts.test.tsx` com um poll `unchanged` com a mesma `liveActivity`.

## Lacunas de teste conhecidas

- Sem teste do `fetchBoardCards` ligando `applyLiveActivity` à `meta` (só a função isolada) nem do prefetch RSC.
- Sem teste de que o card mantém a linha quando `meta.liveActivity` vem `null` ponta a ponta (a função devolve o
  mesmo array, testado; a ligação não).
