# Handoff do /develop: stage-rerun-feedback

Branch `feat/stage-rerun-feedback`. Nada foi commitado. O blueprint do plano foi seguido sem desvio de comportamento.

## Blueprint → arquivos

| Item | Arquivos |
|------|----------|
| Contrato | `packages/kanban-contract/src/cardEvent.ts` (`stageFeedbackSchema`), `src/agentResults.ts` (`AgentFeedbackItem`, `AgentCardFeedback`, `AgentCardView.feedback`), teste em `__tests__/cardEvent.test.ts` |
| SDK | `packages/sdk/src/types/board/run.ts` (`TriggerStageRequest.feedback?`) |
| API, validação e rota | `apps/api/(shared)/validation/run.schema.ts`, `app/(routes)/boards/[id]/cards/[slug]/runs/route.ts` (repassa `parsed.value.feedback \|\| null`) |
| API, persistência | `(shared)/lib/orchestrator/orchestrator.ts` (`triggerStage` aceita `feedback`), `(shared)/repositories/run.repository.ts` (`enqueueOnCard` grava o evento na mesma transação; `listByCard` nova), `(shared)/mappers/card-event.mapper.ts` (`isOwnComment` exige `runId === null`) |
| API, `get_card` | `(shared)/lib/agent-contract/agent-card-view.ts` (`feedbackOf`, `buildAgentCardView`), `(shared)/lib/agent-contract/mcp.ts` (descrição) |
| App | `boards/(components)/stageFeedback.ts` (novo), `TriggerStageDialog.tsx`, `useStageRunDialogs.tsx`, `CardEventItem.tsx`, `boards/(hooks)/useBoardCardCrud.tsx`, `boards/(validations)/cardEventSchemas.ts` |
| i18n | `packages/internationalization/translations/apps/app/pages/common/boards.ts` (`trigger.feedbackLabel`, `feedbackDescription`, `feedbackTooLong`; `cardDetail.timeline.requested`) |
| Regra do modo board | `kit/.claude/rules/board-mode.md` e `.claude/rules/board-mode.md` (idênticos, `diff` sem saída), `docs/board/CONTRACT.md` |

## Contrato e raio de impacto

- `TriggerStageRequest` ganhou campo opcional: ninguém quebra. `AgentCardView` só é montado em `buildAgentCardView`.
- `feedback` é sempre um objeto no `get_card` (`request` pode ser `null`, `comments` pode ser vazio).
- `isOwnComment` mudou: todo consumidor (`toCardEventView`, `findOwnComment` nas rotas de eventos) passa a tratar o pedido como não editável.
- `enqueueOnCard` ganhou terceiro parâmetro com default `null`; os outros chamadores não mudam.

## Códigos de erro

Nenhum novo. Cobertura do `apiErrors` conferida com `pnpm --filter api test apiErrorCodes` (2 testes passando).

## Decisões tomadas sem você

As D1 a D10 do plano foram aplicadas como estavam. Duas escolhas de implementação:

- A origem da run em `feedbackOf` volta pela lista de runs anteriores da mesma etapa enquanto o gatilho for `retry` ou `answer`. Se a run atual não estiver na lista, `buildAgentCardView` usa a própria run recebida.
- O formulário do diálogo reinicia por `useEffect` quando `request` volta a `null`, porque `onOpenChange` do Radix não dispara quando o pai muda a prop `open`.

Também extraí `runDetails` e `RunNotices` do `TriggerStageDialog` para ficar abaixo do limite de complexidade cognitiva do Biome. É só movimentação de código.

## Validação

| Comando | Resultado |
|---------|-----------|
| `pnpm --filter api typecheck` | sem erros |
| `pnpm --filter app typecheck` | sem erros |
| `pnpm --filter @repo/sdk typecheck` | sem erros |
| `pnpm --filter @repo/internationalization typecheck` | sem erros |
| `pnpm check` | `Checked 1165 files … No fixes applied`, sem erro |
| `pnpm --filter api test` | 134 arquivos, 1763 testes passando |
| `pnpm --filter app test` | 126 arquivos, 1079 testes passando |
| `pnpm --filter @repo/kanban-contract test` | 25 arquivos, 395 testes passando |
| `pnpm --filter api test apiErrorCodes` | 2 testes passando |

Testes novos ou alterados: schema (`cardEvent.test.ts`), rota de runs (`cardRunsRoutes.test.ts`: repasse de `feedback`, `null` para só espaços, 400 acima de 20.000, viewer recusado), `get_card` (`agentToolsRoutes.test.ts`, com `listByCard` no mock), função pura (`agentCardFeedback.test.ts`: pedido da run, herança por `retry` e `answer`, `since` por etapa e por qualquer etapa, `since: null`, run ausente da lista), mapper (`cardEventMapper.test.ts`), componente (`triggerStageDialog.test.tsx`: campo em rerun e arraste para trás, ausente em approve, arraste à frente e Tasks, texto aparado, erro de tamanho), função pura do app (`stageFeedback.test.ts`).

## A verificar no `/test`

1. **Caso de emulador não executado.** Escrevi `orchestratorRuns.emulator.test.ts` ("stores the request with the run it starts…"), mas a máquina tem JDK 17 e o `test:emulator` exige 21. Ele nunca rodou aqui. Repro: `pnpm --filter api test:emulator`. Ele deve provar evento e run na mesma transação com o id real da run, evento ausente quando o disparo é recusado (`CARD_RUN_ACTIVE`), e `runRepository.listByCard` com dois filtros de igualdade sem índice composto.
2. **Tela.** Nada foi aberto no browser. A verificar nos fluxos do plano, em tema claro, escuro e mobile 390 px: campo no "Rodar de novo" e no arraste para trás, ausência no arraste à frente e em "Aprovar e seguir", erro de 20.001 caracteres sem requisição, cabeçalho "{login} pediu nesta execução" no grupo da etapa e sem menu de editar.
3. **`PATCH`/`DELETE` no pedido → `403 CARD_EVENT_NOT_EDITABLE`.** Só o mapper tem teste; a rota não foi exercitada. Repro: `curl -X PATCH` no evento com `runId` preenchido.
4. **`get_card` com token real.** O teste de rota usa mocks. Repro: disparar um rerun com pedido, ler `POST /agent/tools/get_card` com o token da run e conferir `feedback.request`, `comments` e `since`.
5. **Foco e reinício do formulário.** Abrir o diálogo, digitar, cancelar e reabrir: o campo deve vir vazio. O teste unitário não cobre a reabertura.

## Lacunas de teste conhecidas

- Sem teste de `useStageRunDialogs` e `useBoardCardCrud` (o corpo `{ stageKey, feedback }` enviado ao SDK).
- Sem teste de `CardEventItem` para o cabeçalho `timeline.requested`.
- Janela de comentários escritos durante a run anterior não chega à seguinte (D3, decisão de produto registrada no plano).
