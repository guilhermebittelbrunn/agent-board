# Handoff do develop: pendências de infraestrutura marcáveis

Nada foi commitado. As mudanças estão no working tree da branch `feat/infra-pending-checklist`.

## Blueprint → arquivos

| Item | Arquivos |
|---|---|
| 10.1 Contrato | `packages/kanban-contract/src/cardEvent.ts` (duas ações novas, `markInfraPendingInputSchema`), `src/flowMetrics.ts` (`CARD_ACTION_GROUP` aceita `null`) |
| 10.2 SDK | `packages/sdk/src/types/board/cardEvent.ts`, `types/board/cycle.ts`, `actions/boardCard/action.ts` (`markInfraPending`) |
| 10.3 API | `apps/api/(shared)/mappers/card-event.mapper.ts`, `(shared)/repositories/card-event.repository.ts` (`setInfraPendingDone`), `(shared)/lib/activity-log.ts`, `(shared)/lib/cycle-detail.ts`, `(shared)/validation/card-event.schema.ts`, `app/(routes)/boards/[id]/cards/[slug]/infra-pending/route.ts` (novo) |
| 10.4 App | `boards/(components)/infraPendingOf.ts` e `InfraPendingList.tsx` (novos), `CardEventItem.tsx`, `CardPullRequest.tsx`, `CycleInfraPending.tsx`, `(hooks)/useBoardCardCrud.tsx` (`markInfraPendingMutation`), `(pages)/[id]/cycles/[cycleId]/CycleDetailClient.tsx` |
| 6 i18n | `packages/internationalization/translations/apps/app/pages/common/boards.ts`, `translations/packages/shared/utils.ts` (`CARD_INFRA_PENDING_NOT_FOUND`) |
| 10.5 Kit | `kit/.claude/rules/board-mode.md` e `.claude/rules/board-mode.md` (mesmo texto), `packages/kanban-contract/src/kit.ts` (7), `kit/.kanban/kit-version` e `.kanban/kit-version` (7), digest 7 em `kitSync.test.ts`, `docs/board/CONTRACT.md` |

## Contrato

- `CardEventDTO` `report` ganha `infraPendingDone`; `action` ganha `infraPendingText`. `CycleInfraPendingDTO` ganha `index` e `done`.
- Consumidores: `CardEventItem`, `CardPullRequest`, `CycleInfraPending`, `toCycleDetail`, fixtures de teste.
- `CARD_ACTIONS` ganha duas ações; `Record<CardAction, ...>` no dicionário e em `CARD_ACTION_GROUP` exigem as chaves.

## Códigos de erro novos

`CARD_INFRA_PENDING_NOT_FOUND` (404). Copy em `apiErrors`; `pnpm --filter api test apiErrorCodes` passa.

## Desvios do plano

- `markInfraPendingInputSchema` está em `cardEvent.ts`, não em `agentContract.ts`: `MAX_EVENT_ID` mora lá (não exportado) e `cardEvent.ts` já importa `agentContract`.
- Teste de rota escrito como bloco novo em `apps/api/__tests__/cardEventsRoutes.test.ts`, não em `cardInfraPendingRoute.test.ts`: o arquivo já tem guard, board, membros e GitHub falso montados. O fake `fakeCardEventRepository.ts` ganhou `setInfraPendingDone` e `appendPersonAction`; o teste mocka `board-activity.repository`.
- `recordCardAction` só grava `infraPending` no evento quando há texto, para não mudar o payload das ações antigas.
- Não foi pedido, mas o `.kanban/kit-version` da raiz também foi para 7 (o teste de sincronia com o kit exige).
- O relatório na linha do tempo não mostra o nome da etapa por item, porque o `CardEventItem` não recebe o `config`. O painel da PR e o ciclo mostram.
- `pnpm install --frozen-lockfile` rodou porque o ambiente não tinha `node_modules`.

## Decisões em aberto / pendências

Nenhuma bloqueando. O teste de emulador `apps/api/__tests__/cardInfraPending.emulator.test.ts` foi escrito e não foi executado (sem JDK 21 no ambiente).

## Validação (instrumento)

- Typecheck dos 13 workspaces: `pnpm turbo run typecheck` passou.
- Lint: `pnpm check` sem erros.
- Testes: `pnpm turbo run typecheck test --filter=app --filter=api --filter=@repo/sdk --filter=@repo/kanban-contract --filter=@repo/internationalization` passou (app 1785 testes; kanban-contract inclui o digest 7 e a sincronia do kit).
- `apiErrors`: `pnpm --filter api test apiErrorCodes` passou.
- Rota (fake do repositório e guard real contra GitHub falso): 200 marca e grava ação com texto, segunda marca igual não grava ação, desmarcar grava `infra_pending_reopened`, 404 `CARD_NOT_FOUND`, 404 `CARD_INFRA_PENDING_NOT_FOUND` (índice fora, evento desconhecido, evento que não é `report`, evento de outro card), 400 `VALIDATION_FAILED`, 403 `BOARD_ROLE_INSUFFICIENT` para viewer (`cardEventsRoutes.test.ts`).
- Componentes (jsdom): lista e botões no painel da PR para operator e sem botão para viewer, diálogo do merge só com abertas, confirmar ainda chama o merge (`cardPullRequest.test.tsx`); relatório com pendências e ação com texto (`cardEventItem*.test.tsx`); ciclo (`cycleInfraPending.test.tsx`).

## A verificar no `/test`

Nada abaixo foi visto numa tela nem contra o Firestore.

1. Escrita real: rodar `pnpm --filter api test:emulator` (JDK 21) e conferir `cardInfraPending.emulator.test.ts`: mapa regravado sem perder chaves, `Timestamp` voltando como ISO.
2. CA1 a CA6 ponta a ponta no emulador: relatório com duas pendências (via `complete_stage` com `infraPending` fora de ciclo), marcar no painel da PR, linha do tempo ganha a ação com o texto, marcar de novo não duplica, reabrir, diálogo do merge lista só abertas e o merge funciona.
3. CA7: viewer não vê o botão; `curl -i -X POST .../cards/<slug>/infra-pending` com sessão de viewer deve dar 403.
4. CA9: a marca feita no card aparece na tela do ciclo e o botão de lá funciona.
5. CA12: claro, escuro e 390 px; diálogo do merge com lista de 10 itens de 300 caracteres não estoura a largura (a lista tem `max-h-60` e rolagem).
6. Painel da PR carrega eventos por `useListCardEvents`: conferir que a seção aparece quando o painel abre direto no detalhe do card, sem flash.
7. Aviso de kit desatualizado aparece num repositório importado com kit 6.

## Lacunas de teste conhecidas

- Sem teste de componente para o estado de erro do toggle na UI (o hook é coberto: toast e recarga dos eventos).
- Sem teste do `kit/apply.mjs --update` aplicando a regra nova a um repositório importado.

## Design (uma linha por tela)

Painel da PR, relatório na linha do tempo e ciclo: sem tela nova; reutilizam `Card`, `Button` ghost, `AlertDialog` e os tons `text-muted-foreground`. Estados cobertos: sem pendência (seção oculta), abertas, todas feitas, erro no toggle (toast). Texto da pendência sempre como texto puro. Sem skill de design rodada além do plano; sem motion nova.
