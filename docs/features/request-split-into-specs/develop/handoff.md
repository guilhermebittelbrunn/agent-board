# Handoff: dividir um pedido grande em várias tarefas ligadas

Plano: [`analyze/plan.md`](../analyze/plan.md). Nada foi commitado.

`BOARDS` = `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards`; `API` = `apps/api/(shared)`.

## Blueprint e arquivos

| Item | Arquivos |
|---|---|
| Contrato (10.1) | `packages/kanban-contract/src/`: `requestSplit.ts` (novo), `agentContract.ts`, `agentResults.ts`, `cardDiscard.ts`, `cardEvent.ts`, `flowMetrics.ts`, `specAuthoring.ts`, `index.ts`, `kit.ts` |
| SDK (10.2) | `packages/sdk/src/types/board/card.ts`, `actions/boardCard/action.ts` |
| Fechar a rodada com partes (4.1, 4.2) | `API/lib/agent-contract/agent-tools.ts`, `mcp.ts`, `API/lib/orchestrator/orchestrator.ts`, `API/repositories/run.repository.ts`, `API/mappers/card.mapper.ts` |
| `depends_on` e `get_card` (3.3, 4.5) | `API/lib/split-dependencies.ts` (novo), `agent-card-view.ts`, `agent-tools.ts` |
| Criar rascunhos (4.3, 4.4) | `apps/api/app/(routes)/boards/[id]/cards/[slug]/split/route.ts` (novo), `API/lib/split-drafts.ts` (novo), `API/validation/card-split.schema.ts` (novo), `API/lib/spec-draft.ts`, `API/repositories/card.repository.ts` |
| App (10.4) | `BOARDS/(components)/`: `SplitPartsPanel.tsx`, `SplitResultList.tsx`, `SplitOrigin.tsx` (novos), `SpecDraftDetail.tsx`, `RequestPanel.tsx`, `DraftCardControls.tsx`, `draftCardStatus.ts`, `turnActor.ts`, `groupCardsByColumn.ts`; `BOARDS/(hooks)/useSpecDraftCrud.tsx`; `CardDetailClient.tsx` |
| i18n | `translations/apps/app/pages/common/boards.ts`, `translations/packages/shared/utils.ts` |
| Kit (10.5) | `kit/commands/spec.md`, `.claude/commands/spec.md`, os dois `board-mode.md`, `kit/README.md`, `kit/.kanban/kit-version`, `.kanban/kit-version`, digest 10 em `kitSync.test.ts` |
| Docs | `docs/board/`: `CONTRACT.md`, `ARCHITECTURE.md`, `DECISIONS.md`, `SCREENS.md` |

## Contrato

- `complete_stage.split` é opcional. Consumidores: MCP e HTTP da API e o kit 10.
- `CardDTO.split` e `CardRequestDTO.split` são opcionais. `SpecDraftStatus` ganhou `split` e `CARD_ACTIONS` ganhou `spec_split`.
- `boardCard.createSplitDrafts` é consumido só por `useSpecDraftCrud`.

## Códigos de erro novos

`AGENT_SPLIT_NOT_ALLOWED`, `AGENT_SPLIT_NOT_CONFIRMED`, `AGENT_SPLIT_INVALID`, `CARD_SPLIT_NOT_READY`, `CARD_SPLIT_CHANGED`, `CARD_SPLIT_ALREADY_DECIDED` e `CARD_SPLIT_NOT_REOPENABLE` estão em `apiErrors` (`apiErrorCodesTranslated.test.ts` passa).

## Desvios

- `splitDocument` e `toSplit` ficaram no mapper, como previsto. O "slug tomado" volta do repositório como `code: null`: um literal `SLUG_TAKEN` faria `apiErrorCodesTranslated` exigir texto para um código que nunca sai da API.
- Chave nova `drafts.split.readOnlyDescription`: a descrição do plano manda marcar partes, e o viewer não tem caixas.
- `KIT_VERSION` 10 foi aplicado editando os dois lados à mão, sem rodar `kit/apply.mjs`. `kitSync.test.ts` passa.
- Três testes da API (`agentCardFeedback`, `auditTools`, `setupTools`) ganharam `vi.mock` de `card.repository`, porque `get_card` agora importa esse repositório.

## Design

Só a skill `anti-ui-slop` foi carregada (além de `humanizer` para este arquivo); `hallmark`, `frontend-design`, `ui-ux-pro-max`, `emil-design-eng` e `ponytail` não. O desenho segue a seção 5 do plano com `Card`, `Checkbox`, `Label`, `Alert`, `Collapsible`, `Badge` e `Button` existentes, sem animação nova.

## Validação

| Comando | Resultado |
|---|---|
| `pnpm turbo run lint typecheck test` | 27 de 27 tasks; api 2777 testes, app 2183, kanban-contract 985 |
| `pnpm exec biome check` | 1739 arquivos, sem correção |
| `pnpm --filter api test:emulator` (JDK 21) | 23 arquivos passaram, inclusive a corrida de `splitDraft` |

Não houve smoke com o app de pé.

## A verificar no `/test`

Os itens abaixo não foram medidos com o produto rodando.

- Roteiro da seção 8.1 do plano, inteiro.
- O foco vai ao título de "O pedido virou estas tarefas" depois de criar (`openedPendingSplit` em `CardDetailClient.tsx`). Criar só com teclado e conferir também se a aba "Tarefa" está visível nesse momento.
- "Reabrir" some do card e do menu do quadro num card dividido. A regra está em `cardReopenRefusal` e tem teste; as duas telas não foram abertas.
- Card dividido não mostra a linha da spec nem "spec não encontrada".
- Claro, escuro, 1280 px e 390 px com seis partes de texto longo.
- Duração de `POST .../split` com seis partes (seis `triggerStage` em sequência).
- Com um `claude -p` real: o agente pergunta num pedido de três assuntos e não pergunta num pequeno.

## Lacunas de teste

- `POST .../spec/approve` e `.../reopen` com card dividido não têm teste de rota; a regra está coberta no contrato.
- `SpecDraftDetail`, `RequestPanel`, `SplitResultList` e `SplitOrigin` não têm teste de componente.
- `request.split` no `get_card` não tem teste próprio; `liveSplitDependencies` é coberta pelo `complete_stage`.

## Pendências

Nenhuma de infraestrutura. A API precisa ir ao ar antes de outro repositório atualizar para o kit 10.
