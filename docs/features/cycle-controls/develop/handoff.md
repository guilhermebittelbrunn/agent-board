# Handoff do develop: ciclo, pausar, revisar decisões e avisar dependências

Plano: `analyze/plan.md`. Branch `feat/cycle-controls`, nada commitado. Respostas de produto dadas pelo dono às três perguntas da seção 14: (1) uma mudança pendente não é aplicada quando o ciclo é parado, e "Mudar" de novo aplica na hora; (2) o contador e a aba "Para revisar" contam só decisões de produto sem resposta; (3) o botão se chama "Pausar".

## Blueprint para arquivos

Contrato (`packages/kanban-contract`)
- `src/cycle.ts`: status `paused`, `isCycleDriving`, `holdsCycleLock`, `advanceCycle` sem vagas quando pausado, `reviewCycleDecisionInputSchema`, `cycleReturnStageKey`, `cycleDependencyWarnings`.
- `src/agentContract.ts`: `infraPending` (até 10 textos de até 300 caracteres) em `complete_stage`.
- Testes: `__tests__/cycle.test.ts`, `__tests__/agentContract.test.ts`.

SDK (`packages/sdk`)
- `src/types/board/cycle.ts`, `cardEvent.ts`, `card.ts`: `pausedAt`, `pausedByLogin`, `index` e `review` na decisão, `infraPending` no detalhe e no `report`, `decisionReviews`, `spec.dependsOn`.
- `src/actions/boardCycle/action.ts`: `pause`, `resume`, `reviewDecision`.

API (`apps/api`)
- Rotas novas em `app/(routes)/boards/[id]/cycles/[cycleId]/`: `pause`, `resume`, `decisions`, todas com `requireBoardApi("trigger")`.
- `(shared)/repositories/cycle.repository.ts`: `pause`/`resume` (`setPaused`), trava por `holdsCycleLock` em `createOnBoard`, `applyAdvance` e `startNextQueued`, `stop` aceita ciclo pausado, `board.pausedCycleId` gravado e limpo.
- `(shared)/repositories/run.repository.ts` e `lib/orchestrator/orchestrator.ts`: `promote` lê `pausedCycleId` na transação e passa ao `pick`; `pumpBoard` repassa como `heldCycleId`.
- `lib/orchestrator/decide.ts`: três pontos de `status === "running"` viraram `isCycleDriving`; `pickPromotions` aceita `heldCycleId`.
- `lib/orchestrator/cycle.ts`: `pauseCycle`, `resumeCycle` (avança o ciclo e chama `pumpBoard`), `advance` só inicia o próximo ciclo e aplica mudanças quando `!holdsCycleLock`, `reconcileCycle` cobre ciclo pausado e ciclo parado com item rodando, item cujo card já tem run ativa (`CARD_RUN_ACTIVE`) fecha `skipped`.
- `lib/orchestrator/cycle-decisions.ts` (novo): `applyDecisionChanges` e `reviewCycleDecision`.
- `(shared)/repositories/card-event.repository.ts`: `reviewDecision`, `claimDecisionChanges`, `releaseDecisionChanges`.
- Mappers: `cycle.mapper.ts` (`pausedAt`, `pausedBy`), `card-event.mapper.ts` (`infraPending`, `decisionReviews`), `card.mapper.ts` (`spec.dependsOn`).
- `lib/cycle-detail.ts`: `index`, `review`, `infraPending`. `lib/card-events.ts`: `report` grava `infraPending`. `lib/card-sync.ts` e `lib/spec-draft.ts`: gravam `spec.dependsOn`; a sincronização também compara `dependsOn` para preencher cards antigos.
- `(shared)/validation/cycle.schema.ts`: `parseReviewCycleDecision`.

App (`apps/app/.../boards`)
- `(components)`: `CycleSummary` (Pausar/Retomar, linha "Pausando/Pausado por"), `CycleStatusBadge`, `cyclePauseState`, `cycleRefetch` (polling também pausado), `cardCycleMark` e `CycleBadge` ("Ciclo pausado"), `CycleDecisionReview`, `ChangeDecisionDialog`, `cycleDecisionReturn`, `cycleDecisionFilters`/`cycleCounters` (só decisões sem revisão), `CycleInfraPending`, `CycleDependencyWarnings`.
- `(hooks)/useBoardCycleCrud.tsx`: `pauseCycleMutation`, `resumeCycleMutation`, `reviewDecisionMutation`.
- `(validations)/changeDecisionSchema.ts`.
- Páginas: `CycleDetailClient.tsx`, `NewCycleClient.tsx`, `BoardClient.tsx` (marca de ciclo pausado).

i18n (`packages/internationalization`)
- `boards.ts`: `cycles.status.paused`, `detail.pause`, `detail.decisions.review`, `detail.changeDecision`, `detail.infra`, `new.dependencies`, `board.card.cycleBadgePaused`.
- `translations/packages/shared/utils.ts` (`apiErrors`): `CYCLE_NOT_STARTED`, `CYCLE_DECISION_NOT_FOUND`, `CYCLE_DECISION_ALREADY_APPLIED`, `CYCLE_DECISION_STAGE_NOT_FOUND`, `CYCLE_DECISION_CARD_DONE`.

Regra do modo board e docs
- `.claude/rules/board-mode.md` e `kit/.claude/rules/board-mode.md` (§2.1, ainda idênticos): `infraPending` e resposta a relatório lida como revisão de decisão.
- `docs/board/CONTRACT.md`: `infraPending?` em `complete_stage` e a frase da revisão em `get_card.answers`.

## Contrato e raio de impacto

DTOs que ganharam campo obrigatório: `CycleDTO`, `CycleDecisionDTO`, `CycleDetailDTO`, `CardSpecDTO`, membro `report` de `CardEventDTO`. Consumidores: `apps/api` (mappers, `cycle-detail`), `apps/app` (telas do ciclo, quadro) e os fixtures de teste dos dois (ajustados). O runner e o e2e não usam esses tipos; `pnpm turbo run typecheck` passou neles.

## Códigos de erro novos

`CYCLE_NOT_STARTED` (409), `CYCLE_DECISION_NOT_FOUND` (404), `CYCLE_DECISION_ALREADY_APPLIED` (409), `CYCLE_DECISION_STAGE_NOT_FOUND` (422), `CYCLE_DECISION_CARD_DONE` (só gravado em `applyCode`). Todos têm copy em `apiErrors`.

## Desvios do plano

1. A aba "Para revisar" lista só as decisões de produto sem revisão (resposta 2 do dono). O plano dizia que a lista continuava mostrando todas as de produto com a revisão; essa lista completa fica na aba "Decisões", que mostra a revisão de qualquer decisão.
2. "Concordo" e "Mudar" aparecem em toda decisão, de produto ou não (a spec diz "cada decisão"). Só as de produto entram no contador.
3. `agreedByYou` ("Você concordou.") ficou de fora: a tela não sabe o login de quem está logado. Sempre aparece "{login} concordou."
4. Item pendente com card fora de Tarefas: só `CARD_RUN_ACTIVE` fecha o item como `skipped`. O plano também citava "o card já não está em Tarefas", mas o `triggerStage` não devolve código próprio para isso e não mexi na regra dele.
5. `claimDecisionChanges` devolve também resposta, pessoa e instante da revisão, porque o DTO público só tem `byLogin` e o disparo precisa do `userId`.
6. O executor de teste (`fake-executor`) não grava `infraPending`. O plano não pedia; a seção de pendências só se enche por agente real ou por evento semeado.
7. As skills de design (hallmark, anti-ui-slop, emil-design-eng) não foram invocadas. Reusei `Button`, `Dialog`, `Alert`, `Badge`, `EmptyState` e `HookFormTextarea`, sem token, cor ou motion novos.

## Decisões em aberto e pendências

Nenhuma decisão de produto pendente. O limite de 200 eventos por ciclo continua valendo para decisões, pendências e aplicação das mudanças (risco herdado, sem mudança).

## Validação, com o instrumento

- `pnpm turbo run lint typecheck test`: 27 tarefas, todas verdes (api 2086 testes, app 1540, kanban-contract 543).
- `pnpm check`: sem erros (corrigi complexidade cognitiva em `cycle.ts`, `cycle-decisions.ts`, `card-event.repository.ts`, `cycle.repository.ts`, `run.repository.ts`).
- `pnpm --filter api test apiErrorCodes`: 2 testes passando.
- Emulador: `pnpm test:emulator` recusou subir (já havia um Firestore em 8080 sem Storage, e o JDK local é o 17). Rodei direto contra esse Firestore: `FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 NODE_ENV=test pnpm vitest run --config vitest.emulator.config.mts __tests__/orchestratorRuns.emulator.test.ts` (15 passando, incluindo o caso novo de ciclo pausado e o `onFailure: stop` ajustado) e `__tests__/cycleDecisions.emulator.test.ts` (2 passando). Não derrubei o emulador que já estava de pé.
- O caso `onFailure: stop` do emulador mudou de comportamento esperado: o ciclo da fila agora só começa depois que a spec viva fecha a etapa.
- Sem smoke local com o app de pé nem navegador.

## A verificar no /test

1. Pausar com etapa rodando: criar ciclo de 2 specs com `concurrency: 1`, clicar Pausar na Análise. Esperado: "Pausando", depois "Pausado por …"; card na próxima coluna com "Ciclo pausado", run `queued`, segunda spec sem começar; Retomar começa a etapa. Instrumento: agent-browser, mais `GET /boards/:id/cycles/:cycleId`.
2. Parar um ciclo pausado: pendentes `skipped`, run segurada parada (`GET` do ciclo e do card).
3. Concordo e Mudar no executor de teste (grava `decisions` em `/analyze` dentro de ciclo): diálogo mostra etapa de volta e etapas refeitas; ao fim do ciclo o card volta à etapa e a linha do tempo mostra o evento "respondeu". Conferir também `get_card.answers` da run seguinte.
4. Mudar com ciclo já encerrado aplica na hora; Mudar com ciclo parado por pessoa mostra "Não aplicada porque o ciclo foi parado" e Mudar de novo aplica.
5. Mudança com card em Concluídas ou com run ativa mostra o motivo traduzido.
6. Pendências de infraestrutura: semear `infraPending` num `report` (o executor de teste não grava) e ver a seção agrupada por spec; sem pendência mostra o vazio.
7. Novo ciclo com dependência: aprovar rascunho do board com `depends_on` numa spec não `done`, escolher no Novo ciclo e ver o aviso; escolher as duas e ver "neste ciclo". Cards antigos só ganham `dependsOn` na próxima sincronização.
8. Papéis: `viewer` vê estado de pausa e revisões sem botões; `POST` de pause, resume e decisions devolve 403 (`curl` com cookie de viewer).
9. Layout em tema claro e escuro e a 390 px: cabeçalho com Pausar/Retomar/Parar, linhas de revisão, diálogo, seção de pendências, aviso de dependência. Nada disso foi olhado renderizado.
10. Corrida: Pausar durante uma promoção em curso. O emulador mede a leitura do board dentro de `promote`, mas não o paralelismo real.
11. Dois cliques seguidos em Pausar/Retomar (esperado 200 sem segundo efeito).

## Lacunas de teste conhecidas

- Não há teste do `reconcileCycle` para ciclo pausado nem para ciclo `stopped` com item `running`.
- `decisions/route` tem teste de 400, 404 de ciclo e 403; os 404/409/422 do fluxo completo estão em `cycleDecisions.test.ts` (serviço) e `cycleDecisions.emulator.test.ts` (repositório), não pela rota.
- Não há teste de componente para `CycleInfraPending` com mais de uma spec nem para o aviso de `unknown` além do caso em `newCycleClient.test.tsx`.
