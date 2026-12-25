# Handoff: liberar e começar quando a dependência é entregue

Base: `git merge --no-edit origin/main` respondeu "Already up to date". Nada foi commitado.

## Blueprint → arquivos

Caminhos da API relativos a `apps/api`; os do app, a `apps/app`, e `(pages)/boards` abrevia
`app/[locale]/(authenticated)/(common)/(pages)/boards`.

**Contrato (`packages/kanban-contract`)**
- `src/startOnRelease.ts` (novo): schema da entrada, `isHeldByDependencies`, `isStartOnReleaseDue`, `releasedCards`.
- `src/index.ts`, `src/run.ts` (gatilho `dependency`), `__tests__/startOnRelease.test.ts` (novo).

**SDK (`packages/sdk`)**
- `src/types/board/card.ts`: `CardStartOnReleaseDTO` e `CardDTO.startOnRelease`.
- `src/actions/boardCard/action.ts`: `setStartOnRelease`.
- `src/types/notification/notification.ts`: tipo `card_released`, parâmetros e preferência ligada por padrão.

**API: extrações sem mudança de comportamento**
- `(shared)/lib/backlog-sync.ts` (novo, `syncBacklog`), `(shared)/lib/orchestrator/absent-trigger.ts` (novo),
  `(shared)/lib/run-after-response.ts` (novo).
- `(shared)/lib/orchestrator/cycle-schedule.ts` e `(shared)/lib/board-notifications.ts` passam a usar os dois
  últimos; `(shared)/lib/web-push/schedule-push.ts` saiu.

**API: marca no card**
- `app/(routes)/boards/[id]/cards/[slug]/start-on-release/route.ts` (novo, `requireBoardApi("trigger")`).
- `(shared)/lib/start-on-release.ts` (novo), `(shared)/validation/card.schema.ts`,
  `(shared)/mappers/card.mapper.ts`, `(shared)/repositories/card.repository.ts`, `(shared)/lib/card-sync.ts`,
  `(shared)/lib/orchestrator/decide.ts`.

**API: fila e liberação**
- `(shared)/lib/orchestrator/release.ts` e `release-events.ts` (novos).
- `(shared)/mappers/board.mapper.ts`, `(shared)/repositories/board.repository.ts`, `board-revision.ts`,
  `card.repository.ts`.
- Ligações: `(shared)/lib/pull-request/pull-request-closure.ts`, `(shared)/lib/orchestrator/tick-safely.ts`,
  `app/(routes)/boards/[id]/cards/sync/route.ts`, `.../spec/approve/route.ts`.

**API: GitHub falso**
- `(shared)/lib/github/github-fake-client.ts`: depois do merge de `feat/<slug>` na branch padrão, a spec é lida na
  base com `status: done`.
- `(shared)/lib/github/github-sample-repositories.ts`: spec `search-history`, que depende de `search-cards`.

**i18n (`packages/internationalization/translations`)**
- `packages/shared/utils.ts` (`apiErrors`), `apps/app/pages/common/boards.ts`, `apps/app/pages/common/account.ts`,
  `apps/app/shared/notifications.ts`.

**App**
- `(pages)/boards/(components)/StartOnReleaseControl.tsx` (novo) e `NotReadyCards.tsx`.
- `(pages)/boards/(hooks)/useBoardCardCrud.tsx` e `useSpecDraftCrud.tsx`.
- `(pages)/boards/(pages)/[id]/BoardClient.tsx` e `cards/[slug]/CardDetailClient.tsx`.
- `shared/lib/notifications.ts`, `app/[locale]/(authenticated)/(common)/(pages)/account/(components)/AccountNotificationsForm.tsx`.
- Testes: `__tests__/startOnReleaseControl.test.tsx` (novo), `notReadyCards.test.tsx`, `notificationCopy.test.ts`.

**Docs**: `docs/board/{ARCHITECTURE,CONTRACT,ACCESS,IMPORT}.md` e `docs/SETUP.md`.

## Contrato e quem consome

- `CardDTO.startOnRelease`: `NotReadyCards` e os detalhes do card. O mapper tira o `githubId` antes de responder.
- `boardCard.setStartOnRelease(boardId, slug, { enabled })`: `useBoardCardCrud`.
- `RUN_TRIGGERS` ganhou `dependency`; o `RunDTO` expõe o valor.
- `NotificationType` ganhou `card_released`: sino (`shared/lib/notifications.ts`) e preferências da conta.
- Firestore: `card.startOnRelease` e `board.releaseQueue`. Nenhuma coleção, índice ou regra mudou.

## Código de erro novo

`CARD_START_ON_RELEASE_UNAVAILABLE` (409), com texto em `apiErrors`.

## Telas e decisões de design

- Lista "Não prontas": `Button` e `Spinner` do design system, no estilo de texto da linha. Estados cobertos: sem
  marca, marcado esperando entrega, marcado esperando aprovação, gravando, só leitura e escondido. Sem motion nem
  token novo.
- Detalhes do card: o mesmo `StartOnReleaseControl`, abaixo da lista de propriedades e antes de "Aprovar".
- Enquanto grava, o botão usa `aria-busy` e `aria-disabled` em vez de `loading`, para não perder o foco do teclado.

## Desvios do plano

- `postponeReleaseQueue` devolve `boolean`: uma entrega que chega durante a tentativa não espera o backoff.
- `NotReadyCards` não recebe `canStart`; a ausência de `onToggleStart` já esconde o botão.
- O aviso de recusa usa a chave `<cardId>_<data da marca>`, para não duplicar se o processo cair entre avisar e
  limpar a marca. O de liberação usa `<cardId>_<sha do índice>`.
- `syncBacklog` devolve `summary` no lugar de `plan`.
- `schedule-push.ts` foi apagado em vez de mantido ao lado de `run-after-response.ts`.

## Limitações conhecidas

- Se o processo cair entre gravar a nota na linha do tempo e fechar a fila, a nota pode repetir.
- Se cair depois do sync e antes de emitir, o aviso de "liberada" se perde (já previsto no plano).
- Com duas marcações seguidas em linhas diferentes, o spinner aparece só na última.

## Validação

| Comando | Resultado |
|---|---|
| `pnpm turbo run lint typecheck test` | 27/27 tasks, sem cache |
| Biome (task `//:lint` do comando acima) | 1742 arquivos, sem correção |
| `pnpm --filter api test` | 210 arquivos, 2804 testes |
| `pnpm --filter api test:emulator` (JDK 21) | 24 arquivos, 222 testes, incluindo `releaseQueue.emulator.test.ts` |
| `pnpm --filter app test` | 243 arquivos, 2186 testes |
| `pnpm --filter @repo/kanban-contract test` | 46 arquivos, 980 testes |
| `pnpm --filter api test apiErrorCodes` | 2 testes |

A suíte de emulador rodou antes das edições em `docs/`; depois dela nenhum código da API mudou. Na primeira
execução da suíte da API, dois testes de `webPushConfig` falharam uma vez e passaram em todas as seguintes. A
mudança não toca nesse módulo.

Nenhum smoke local: nenhum servidor subiu e nenhum browser foi usado.

## A verificar no `/test`

Nada abaixo foi medido com o produto em execução.

- `after()` no webhook e no `GET` de cards: mergear pelo board a PR de `search-cards` com `search-history` marcado
  e ver a execução nascer sem clicar em nada. O limite de tempo da função na Vercel continua sem medição.
- Fluxos F1 a F10 da seção 8 do plano.
- Linha de "Não prontas" a 390 px com texto de bloqueio, selo, "Começar quando liberar" e "Aprovar" juntos, no
  quadro e na visão Lista.
- Claro, escuro e 390 px na lista e nos detalhes do card.
- Foco do teclado no botão durante e depois da gravação, em browser real.
- Tempo de resposta do "Aprovar" num card marcado, que agora espera o disparo.
- Recusa por falta de executor: o emulador tem executor falso; se não der para produzir, fica no teste unitário
  (`releaseCards.test.ts`).
- Só com infra real: o evento `Pull request` do GitHub App chegando em produção.

## Lacunas de teste

- Nenhum teste faz o caminho merge → sync → disparo com o emulador e o GitHub falso juntos. A fila tem teste de
  emulador e `releaseCards` tem teste com mocks.
- `tickSafely` e o webhook são testados com o processador da fila mockado.

## Decisões tomadas na implementação

As 17 decisões de produto e técnicas do plano (seção 11) foram mantidas. As daqui:

| Decisão | Regra | Produto |
|---|---|---|
| Entrega nova durante uma tentativa não espera o backoff | `least_impact` | não |
| Sem `canStart`; o callback ausente esconde o botão | `least_impact` | não |
| `aria-disabled` no lugar de `loading` | `least_impact` | não |
| Chave de dedupe da recusa pela data da marca | `least_impact` | não |
| `runAfterResponse` substitui `schedule-push.ts` | `repo_pattern` | não |
| Controle reusa `Button`, `Spinner` e o texto da linha | `repo_pattern` | não |

## Pendências

- Infra: assinar o evento `Pull request` no GitHub App de produção. Já registrado em `docs/PRE-PRODUCTION.md:120`
  e no `T4` de `specs/BACKLOG.md`.
- Fora do escopo: `planSpecApproval` (`apps/api/(shared)/lib/spec-draft.ts:317`) aprova o rascunho nascido no
  board com `ready: true` e `blockers: []` (linhas 345 e 363) sem olhar o `depends_on`. Esse card não aparece como
  bloqueado enquanto o slug não entra no índice da base, então também não oferece "Começar quando liberar".
