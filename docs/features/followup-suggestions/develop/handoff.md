# Handoff do develop: sugestões de acompanhamento

O agente manda até cinco `suggestions` no `complete_stage`. Elas ficam no evento `report`, e quem tem `trigger` cria o rascunho ou dispensa cada uma. `create_card` saiu do contrato. Tudo está no working tree, sem commit.

## Blueprint para arquivos

**Contrato (`packages/kanban-contract`)**
- `src/agentContract.ts`: `MAX_STAGE_SUGGESTIONS`, `MAX_SUGGESTION_TITLE`, `MAX_SUGGESTION_BODY`, `stageSuggestionSchema`, `StageSuggestion`, campo `suggestions` no `completeStageInputSchema`. Saíram `createCardInputSchema`, `create_card` de `AGENT_CONTRACT_TOOLS` e o `MAX_TITLE` solto.
- `src/cardEvent.ts`: ações `suggestion_drafted` e `suggestion_dismissed`, `SUGGESTION_STATUSES`, `suggestionTargetSchema`.
- `src/flowMetrics.ts`: as duas ações com `null`. `src/agentResults.ts`: `AgentCardRequest.followup`. `src/kit.ts`: `KIT_VERSION = 9`.
- Testes: `agentContract.test.ts`, `cardEvent.test.ts`, `flowMetrics.test.ts`, `kitSync.test.ts` (digest 9).

**SDK (`packages/sdk`)**
- `types/board/cardEvent.ts`: `SuggestionStateDTO`, `suggestions` e `suggestionStates` no `report`, `suggestion` no `action`, `SuggestionTargetRequest`, `DraftSuggestionResultDTO`.
- `types/board/card.ts`: `CardRequestDTO.followup`. `actions/boardCard/action.ts`: `draftSuggestion` e `dismissSuggestion`.

**API (`apps/api`)**
- `(shared)/mappers/card-event.mapper.ts`: campos `suggestions`, `suggestionStates`, `suggestion`; `asSuggestions`, `asSuggestionStates`, `asActionSuggestion`.
- `(shared)/mappers/card.mapper.ts`: `toRequestFollowup`. `(shared)/lib/agent-contract/agent-card-view.ts`: `followup` sem `eventId` para o agente.
- `(shared)/lib/card-events.ts`: grava `suggestions` no `report`. `(shared)/lib/activity-log.ts`: `detail.suggestion`.
- `(shared)/repositories/card-event.repository.ts`: `updateSuggestionState` (transação, uma função para reservar, devolver, ligar e dispensar).
- `(shared)/lib/suggestion-draft.ts` (novo): `draftFromSuggestion`. `(shared)/lib/spec-draft.ts`: parâmetro `followup`.
- `(shared)/validation/card-event.schema.ts`: `parseSuggestionTarget`.
- Rotas novas: `app/(routes)/boards/[id]/cards/[slug]/suggestions/draft/route.ts` e `.../dismiss/route.ts`, ambas com `requireBoardApi("trigger")`.
- `create_card` fora: `agent-scope.ts` (ramo e `boardId` do tipo), `agent-tools.ts` (só o cast), `mcp.ts` (descrição do `complete_stage` cita `suggestions`).

**App (`apps/app`, em `boards/`)**
- `(components)/SuggestionList.tsx` e `FollowupOrigin.tsx` (novos). `CardEventItem.tsx` (relatório extraído para `ReportEventBody` por causa da complexidade; título e link na ação), `CardActivityPanel.tsx`, `SpecDraftDetail.tsx`, `RequestPanel.tsx`.
- `(hooks)/useCardEventCrud.tsx`: `draftSuggestionMutation` e `dismissSuggestionMutation`.

**i18n**: `boards.ts` (`cardDetail.suggestions`, `timeline.actions.suggestion_*`, `drafts.detail.followupFrom`) e `apiErrors` com `CARD_SUGGESTION_NOT_FOUND` e `CARD_SUGGESTION_ALREADY_DECIDED`.

**Kit e docs**: `kit/.claude/rules/board-mode.md` e `.claude/rules/board-mode.md` (item de `suggestions` em §4 e molde do `summary`), `kit/commands/{review,test}.md` e `.claude/commands/{review,test}.md`, `kit/.kanban/kit-version` e `.kanban/kit-version` = 9 (o segundo veio do `node kit/apply.mjs . --update --yes`). `docs/board/CONTRACT.md` e `docs/board/DECISIONS.md`.

## Contrato e raio de impacto

- `CardEventDTO` (`report` e `action`) e `CardRequestDTO` ganharam campos obrigatórios: quem monta fixtures dessas formas quebra na compilação. Já ajustei as de `apps/app/__tests__` e `apps/api/__tests__`.
- `AgentContractTool` perdeu `create_card`; só `agent-scope.ts` e testes o citavam.
- `AgentCardRequest.followup` é novo no `get_card`; o runner não define schema de `complete_stage`, então nada mudou lá.

## Códigos de erro novos

`CARD_SUGGESTION_NOT_FOUND` (404) e `CARD_SUGGESTION_ALREADY_DECIDED` (409), os dois em `apiErrors`.

## Desvios do plano

- `executorRefusal` ficou duplicado na rota `draft` (o plano deixava a extração opcional); não mexi em `drafts/route.ts` nem na rota de proposta.
- O status do 404/409 de `CARD_SUGGESTION_*` sai da lib (`draftFromSuggestion`) e, no `dismiss`, de um ternário na rota. O repositório devolve só o `code`.
- Não escrevi o caso "`agentEventFromTool` grava `suggestions`" em `cardEvents.test.ts`: o teste de `agentToolsRoutes.test.ts` passa pelo mesmo caminho e prova o mesmo.
- O teste de rota usa o guard mockado (`canTriggerStages`), no molde de `discoveryAcceptRoute.test.ts`, em vez de subir os fakes de membros. O 403 do viewer é a simulação do guard, não o guard real.
- Skills de design: usei só `Button`, `Link` e os tokens (`text-muted-foreground`, `text-signal`, `border-t`) já presentes em `InfraPendingList` e `CardEventItem`. Estados cobertos no código: sem sugestão (bloco oculto), pendente com botões, pendente só leitura, enviando (`loading` e botões desabilitados), criada com link, dispensada. O erro é o toast mais a recarga dos eventos. Não rodei hallmark, anti-ui-slop nem emil-design-eng de forma separada; não há motion nova.

## Decisões em aberto

Nenhuma nova. Nada bloqueou.

## Validação

| Comando | Resultado |
|---|---|
| `pnpm --filter @repo/kanban-contract typecheck` e `test` | sem erro; 918 testes passando |
| `pnpm --filter @repo/sdk typecheck` | sem erro |
| `pnpm --filter api typecheck` e `test` | sem erro; 203 arquivos, 2738 testes passando |
| `pnpm --filter api test apiErrorCodes` | 2 testes passando |
| `pnpm --filter app typecheck` | sem erro |
| `pnpm --filter app test` | passou dentro do `pnpm turbo run typecheck test` |
| `pnpm --filter @repo/internationalization typecheck` | sem erro |
| `pnpm check` | sem achados |
| `pnpm turbo run typecheck test` | 23 de 26 tarefas, só `runner#test` falhou nessa passada. Rodei `pnpm --filter runner test` logo depois: 437 passando. Tratei como falha intermitente sob carga; o runner não foi tocado |

## A verificar no `/test`

- `cardSuggestions.emulator.test.ts` está escrito e passa no typecheck, mas **não rodou**: só há JDK 17 aqui, e o emulador exige 21. Rodar `pnpm --filter api test:emulator`. É o único teste que prova a transação real (duas reservas concorrentes, `Timestamp` voltando como ISO).
- Duplo clique real em "Criar rascunho": um rascunho só e a segunda chamada 409. Nos testes de rota isso passa contra o fake, não contra o Firestore.
- Roteiro da §8.1 do plano de ponta a ponta no emulador (relatório com sugestões, criar, dispensar, viewer sem botões, `create_card` 404).
- Visual: claro, escuro e 390 px no bloco de sugestões (par de botões e texto longo sem estourar). Não abri a tela; `flex-wrap` e `break-words` estão no código, sem medição.
- Âncora do link de origem: `FollowupOrigin` aponta para `#card-event-<eventId>`; confirmar no navegador que a página do card rola até o relatório.
- `get_card` de uma run real de rascunho devolvendo `request.followup` (testado só com fixture).

## Lacunas de teste conhecidas

- Sem teste de componente para `FollowupOrigin` isolado (coberto via `SpecDraftDetail`; o `RequestPanel` não tem teste novo).
- Sem teste do `kit/apply.mjs` em repositório importado com kit 8 (o aviso de kit desatualizado não foi tocado).

## Rework: âncora no clique (rodada 2 do `/test`)

O `ActivityPanel` guardava só o hash pendente. O StrictMode do servidor de desenvolvimento roda o efeito duas
vezes com a mesma `scrollKey`: a primeira usava o hash e a segunda caía no fim da lista. Agora o painel guarda
a chave e o alvo em que aplicou o hash e, se o efeito repetir com a mesma chave, rola de novo até o mesmo alvo.

- Teste novo em `activityPanel.test.tsx` com `StrictMode`: `scrollIntoView` chamado duas vezes e `scrollTop` 0.
- `pnpm check` sem achados, `pnpm --filter app typecheck` sem erro, `activityPanel.test.tsx` com 10 testes passando.
- A verificar no `/test`: clique em "Sugerida no card" no servidor de desenvolvimento deve terminar com o relatório visível. Build de produção segue sem medição.
