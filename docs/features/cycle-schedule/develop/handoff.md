# Handoff do develop: agenda de ciclos

Plano: `analyze/plan.md`. Tudo está no working tree, sem commit e sem branch nova (branch atual `feat/cycle-schedule`).

## Blueprint → arquivos

**`packages/kanban-contract`**
- `src/cycleSchedule.ts` (novo): schema da agenda, `zonedInstant`, `latestScheduleSlot`, `nextScheduleSlot`, `dueScheduleSlot` (puro, relógio injetado), janela de 3 h, padrões e `CYCLE_SCHEDULE_DAYS`.
- `src/roles.ts`: `canEditCycleSchedule` (maintainer+). `src/cycle.ts`: `CYCLE_ORIGINS`/`CycleOrigin`. `src/boardActivity.ts`: variante `cycle_schedule`. `src/index.ts`: export.
- Testes: `__tests__/cycleSchedule.test.ts` (novo), `roles.test.ts` e `boardActivity.test.ts` (casos acrescentados).

**`packages/sdk`**
- `types/board/board.ts`: `CycleScheduleDTO`, `CycleScheduleLastRunDTO`, `BoardDTO.cycleSchedule`, `UpdateBoardCycleScheduleRequest`.
- `types/board/cycle.ts`: `CycleDTO.origin`. `types/notification/notification.ts`: tipo `cycle_schedule_failed`, padrão `true`.
- `actions/board/action.ts`: `updateCycleSchedule` (`PUT /boards/:id/cycle-schedule`). A action já estava registrada no `Client` (é `BoardActions`).

**`apps/api`**
- `(shared)/mappers/board.mapper.ts`: `toCycleSchedule`, `toCycleScheduleOwner`; `cycleSchedule` fora do `BoardRecordInput`. `cycle.mapper.ts`: `origin` com padrão `manual`.
- `(shared)/repositories/board.repository.ts`: `saveCycleSchedule`, `listWithCycleScheduleOn`, `claimCycleScheduleSlot` (transação), `recordCycleScheduleRun`, `disableCycleSchedule`. `cycle.repository.ts`: `origin` em `NewCycle`.
- `(shared)/validation/cycle.schema.ts`: `parseCycleSchedule`. `(shared)/lib/board-access.ts`: capacidade `editCycleSchedule`.
- `(shared)/lib/orchestrator/cycle-schedule.ts` (novo): `runDueCycleSchedule`. `cycle.ts`: `createCycle` aceita `origin`, `isCycleCandidate` exportado. `tick-safely.ts`: roda a agenda depois do `tick`, em `try` próprio.
- `(shared)/lib/cron-secret.ts` (novo): `isBearer` com `timingSafeEqual`.
- Rotas: `app/(routes)/boards/[id]/cycle-schedule/route.ts` (`PUT`) e `app/(routes)/cron/cycle-schedules/route.ts` (`GET`, embrulhada em `withFirestoreQuota`).
- `env.ts` (`CRON_SECRET`, mínimo 32), `.env.example`, `vercel.json` (cron diário `0 1 * * *`).
- Testes novos: `boardCycleScheduleRoute`, `cronCycleSchedulesRoute`, `cycleScheduleRun`, `cycleSchedule.emulator`. Ajustados: `boardAccess`, `boardMapper`, `cycleMapper`, `tickSafely`, `cardReadBudget` (mock da agenda), `cycleReconcile` (fixture com `origin`).

**`apps/app`** (`boards/…`)
- `(validations)/cycleScheduleSchema.ts`, `(components)/BoardCycleScheduleForm.tsx`, `(components)/cycleScheduleStatus.ts` (novos).
- `(hooks)/useBoardCrud.tsx`: `updateCycleScheduleMutation` (`setQueryData` + toast, sem `invalidateQueries`).
- `settings/BoardSettingsClient.tsx`: item de menu "cycle" entre Fluxo e Descoberta; `useMyAccount` para o id de quem lê.
- `boardActivityText.ts` (atividade), `CycleSummary.tsx` ("Iniciado pela agenda de @login"), `shared/lib/notifications.ts` (nível `warning`, link para `/settings`, corpo de `owner_lost`), `AccountNotificationsForm.tsx` (switch do tipo novo).
- Testes novos: `cycleScheduleSchema`, `boardCycleScheduleForm`. Ajustados: `notificationCopy`, `boardSettingsClient`, `cycleDetailClient`, `newCycleClient`.

**`packages/internationalization`**: `boards.ts` (menu, help, `settings.cycle`, `cycles.origin`, atividade), `shared/notifications.ts`, `account.ts`, `packages/shared/utils.ts`.

**Docs**: `docs/PRE-PRODUCTION.md` (entrada "Relógio da agenda de ciclos" e ponteiro na entrada antiga), `docs/SETUP.md` (`CRON_SECRET`).

## Contrato

`BoardDTO.cycleSchedule` e `CycleDTO.origin` são campos obrigatórios novos no SDK. Quem monta esses DTOs à mão precisou do campo (fixtures de `cycleDetailClient`, `newCycleClient`, `cycleReconcile`, `boardMapper`, `boardSettingsClient`). Consumidores em produção: `toBoardView` (espalha o board), `toCycleDTO`, a tela de Configuração e `CycleSummary`.

## Códigos de erro novos

`CRON_NOT_CONFIGURED` (503) e `CRON_UNAUTHORIZED` (401), ambos em `apiErrors` (`translations/packages/shared/utils.ts`). Os códigos gravados em `lastRun.code` são os que `checkCycle` e o GitHub já emitiam, e já têm texto.

## Desvios do plano

- **Sem entrada em `paths.ts` nem em `PANEL_PAGE_TITLES`:** a agenda é uma seção da Configuração, não uma página nova.
- **`withFirestoreQuota` na rota de relógio:** o teste `routeQuotaCoverage` exige o wrapper em todo handler que lê Firestore. Com ele, um erro de cota responde 503 com o código de cota, em vez de propagar a exceção como o plano descrevia. O `try` por board continua relançando o erro de cota para o wrapper.
- **Corpo da notificação de recusa sem o motivo:** o plano usava `{reason}` no texto; a cópia de notificação não tem acesso ao `apiErrors`, então o corpo manda abrir a Configuração, onde a seção mostra o motivo traduzido.
- **Fuso exibido:** a linha "Horário de {fuso}" usa o fuso salvo na agenda ou o de exibição do provider; o fallback de `Intl` só é lido no submit, para não gerar diferença entre servidor e cliente na hidratação.
- **`startScheduledCycle` recebe um objeto** (regra `useMaxParams` do Biome).
- Arquivos de teste novos levam `biome-ignore-all lint/style/noMagicNumbers`, como `flowMetricsRoute.test.ts`; `cycleSchedule.ts` também (dias da semana e campos de relógio).

## Decisões em aberto

Nenhuma.

## Validação

Comandos e resultado:

- `pnpm --filter @repo/kanban-contract|@repo/sdk|@repo/internationalization|api|app typecheck`: sem erro.
- `pnpm check`: sem erro (depois de `pnpm fix`).
- `pnpm --filter @repo/kanban-contract test`: 760 passam. `pnpm --filter @repo/sdk test`: 16 passam.
- `pnpm --filter api test`: 2361 passam (174 arquivos). `pnpm --filter api test apiErrorCodes`: 2 passam.
- `pnpm --filter app test`: 1795 passam (207 arquivos).
- `cycleSchedule.emulator.test.ts` **não rodou**: o ambiente não tem `firebase` CLI (`node scripts/emulator-tests.mjs …` → `spawn firebase ENOENT`) e o JDK é 17. Ver "A verificar no `/test`".
- Nenhum app subido, nenhum screenshot.

## A verificar no `/test`

Nada abaixo foi medido por mim; o que os testes unitários cobrem é a lógica com mocks.

1. **Emulador Firestore:** `pnpm --filter api test:emulator` com JDK 21. Prova que duas chamadas simultâneas de `claimCycleScheduleSlot` deixam só uma vencer, que `recordCycleScheduleRun` ignora horário diferente do reservado e que `where("cycleSchedule.enabled","==",true)` acha o board sem índice composto.
2. **Disparo pela leitura:** salvar agenda com horário 1 a 2 min à frente, abrir o quadro e conferir em Ciclos o ciclo com as primeiras specs prontas e "Iniciado pela agenda de @…".
3. **Disparo pela rota:** `curl -i -H "Authorization: Bearer $CRON_SECRET" localhost:3002/cron/cycle-schedules` com horário vencido e board fechado; segunda chamada com `fired: 0`; sem header `401`; sem a variável `503`.
4. **Fila e limite de coluna:** ciclo manual rodando faz o agendado nascer `queued`; `wipLimit` 1 com concorrência 2 faz a segunda spec esperar.
5. **Papéis:** operator abre a seção sem botão e `PUT` direto devolve 403; outro maintainer vê o aviso de troca de dono ao abrir agenda ligada por outra pessoa.
6. **Estados difíceis:** `no_specs` (Tarefas sem spec pronta); `refused`, `missed` e `owner_lost` editando `board.cycleSchedule.lastRun`/`disabledReason` no emulador; `owner_lost` real rebaixando o dono a viewer em Membros e acionando a rota.
7. **Visual:** tema claro, escuro e 390 px (dias quebrando sem rolagem horizontal, `ToggleGroup` com `aria-label` por dia), foco visível, estados vazio e cheio da seção. A linha "Ciclo noturno" em Meus boards ficou fora do corte.
8. **Notificação:** `cycle_schedule_failed` aparece no sino com o link para a Configuração; o switch novo aparece em Conta › Notificações.
9. **Janela de 3 h com o cron da Vercel:** só observável em produção (ver `PRE-PRODUCTION.md`).

## Lacunas de teste conhecidas

- `CycleSummary` com `origin: "schedule"` e o texto de atividade `cycle_schedule` (`boardActivityText`) não têm teste dedicado.
- `saveCycleSchedule` e `disableCycleSchedule` só passam por mock; a transação de salvar mantendo o dono quando desligada não tem teste de emulador.
- `claimCycleScheduleSlot` com um board cujo mapa `cycleSchedule` está malformado: o mapper devolve `null` e a reserva é recusada, mas isso não tem teste.

## Retrabalho após o `/test`

- Os dias marcados da agenda agora usam o fundo e o texto do tema primário (`data-[state=on]`), o que deixa a
  seleção legível também em somente leitura. Instrumento: typecheck do app, `pnpm check` e
  `boardCycleScheduleForm.test` (13 passam). O contraste em si fica **a verificar no `/test`**.
- O texto da seção passou de "1 hora" para "3 horas", igual a `CYCLE_SCHEDULE_CATCH_UP_MS`.
