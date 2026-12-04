# Revisão: pausa dos disparos do board

Escopo: `git diff origin/main...HEAD` na branch `feat/board-dispatch-pause` (contrato, SDK, API, app, i18n e
`docs/board`), lido contra o `develop/handoff.md` e o corte de MVP de `specs/features/board-dispatch-pause.md`.
Revisão em modo board, sem perguntas.

## Branch

- Nome: `feat/board-dispatch-pause`, reutilizada. No modo board quem nomeia a branch é o board, então não
  houve criação nem renomeação. Base: `origin/main`.
- Validação do nome com o regex de `.claude/rules/git-commits.md`: `branch OK: feat/board-dispatch-pause`.
- A branch está atrás de `origin/main`. O merge da base conflita em `BoardClient.tsx`, `CardTurnBadge.tsx` e
  `packages/internationalization/translations/apps/app/pages/common/boards.ts`, porque a `main` refatorou o
  `BoardClient` (`BoardAnnouncer`, `useBoardAnnouncerStore`, `StageRunDialogs`, `NewSpecDialogHost`). O merge
  foi abortado antes desta revisão e continua pendente.

## Revisão — board-dispatch-pause

### 🔴 Bloqueante

Nenhum.

### 🟡 Atenção

- `apps/app/.../boards/(components)/boardActivityText.ts:195` e `PauseDispatchesDialog.tsx:71`: com uma run
  parada, a atividade dizia "parou 1 execuções" e o diálogo dizia "1 rodando agora. Elas param como se você
  parasse cada card." (regra: copy de UI correta no singular, padrão `errorCountOne`/`commitsOne` do repo).
  Corrigido: chaves `dispatch_pause_stopped_one` e `board.dispatchPause.dialog.stopRunsHintOne` no dicionário, escolhidas
  quando a contagem é 1.
- Base desatualizada (ver "Branch"). Na resolução do conflito do `BoardClient.tsx`, a faixa
  `BoardDispatchPauseBanner` usa `<output>`, que tem `role="status"` implícito e é uma região viva própria. A
  `main` centralizou os anúncios do board no `BoardAnnouncer` (`useBoardAnnouncerStore`). Recomendação: na
  resolução, manter a faixa visível como está e, se a mudança de estado precisar ser anunciada (pausa feita
  por outra pessoa, vista pelo polling), passar o anúncio pelo `announce` da `main` em vez de manter uma
  segunda região viva. O `<p aria-live>` em `BoardClient.tsx:114` não é da feature: é o anúncio de
  movimentação que já existia, e a `main` já o trocou pelo `BoardAnnouncer`.

### 🟢 Sugestão / nit

- `apps/api/(shared)/lib/orchestrator/dispatch-pause.ts:43`: o laço de `stopRun` é sequencial e sem
  `try/catch`. Se um `cancel` do executor lançar no meio, a pausa já está gravada, a rota responde 500 e a
  atividade não é registrada. Repetir a pausa resolve (`changed: false` com `stoppedRuns > 0` registra), então
  ficou como está.
- `apps/api/(shared)/lib/orchestrator/orchestrator.ts:522`: o curto-circuito de `pumpBoard` lê o board da
  requisição. Uma requisição que carregou o board antes de uma retomada pula a promoção; o próximo `tick` ou
  gatilho promove. Não há promoção indevida no sentido inverso, porque a transação de `promote` relê a pausa.
- `apps/app/.../boards/(hooks)/useBoardDispatchPause.tsx:8`: cada `CardTurnBadge` e `CardNextStep` vira um
  observador de `boards.detail`. Com `staleTime` de 60 s (`shared/providers/QueryProvider.tsx:12`), um card
  montado depois disso (troca de visão, card novo) dispara um `GET /boards/:id`, que roda o `tick`. As
  requisições são deduplicadas, mas vale contar no `/test`.

### ✅ OK

- Corrida pausa × pump: a pausa é lida dentro da transação de `promote`. `runRepository.promote` lê o documento
  do board na transação (`run.repository.ts:795-800`) e o `pick` de `pumpBoard` passa
  `paused: Boolean(stored.dispatchPause)` (`orchestrator.ts:538`), que faz `pickPromotions` devolver `[]`
  (`decide.ts:770`). A pausa grava o mesmo documento em transação (`board.repository.ts:95`). `promote` é o único
  caminho que leva uma run de `queued` a `running` (busca por `.promote(` e `status: "running"` em `apps/api`).
- Guard: `pause/route.ts:10` e `resume/route.ts:8` usam `requireBoardApi("pauseDispatches", …)`, mapeado para
  `canPauseDispatches` (`operator` ou acima) em `board-access.ts`. O app esconde botão e "Retomar" com a mesma
  função, então a regra é a mesma nos dois lados.
- Idempotência: as duas operações rodam em transação no repositório e devolvem `changed: false` sem escrever
  quando o estado já é o pedido (`board.repository.ts:102` e `:137`). A segunda pausa mantém `pausedBy` e
  `pausedAt`. As rotas só registram atividade quando algo mudou ou alguma run parou.
- Parada em lote: reaproveita `stopRun` com o board já pausado (`dispatch-pause.ts:44`), então o `pumpBoard`
  interno de `stopRun` não promove a próxima run. O filtro (`kind === "card"`, `status === "running"`) cobre a
  run promovida que ainda espera o runner, como a spec pede.
- Retomada: `resumeDispatches` chama `pumpBoard` com o board retomado, e o WIP vem de `pickPromotions`, o mesmo
  de quando uma coluna libera vaga. Comentários de PR: `isCommentRunStillQueued` (`orchestrator.ts:355`) não
  marca `unhandledCommentAt` quando a run do card já é uma `pr_comment` na fila; como o card só tem uma run
  ativa, a retomada dispara uma vez por card.
- `error.code`: nenhum novo. `BOARD_NOT_FOUND`, `BOARD_ROLE_INSUFFICIENT` e `VALIDATION_FAILED` já existem em
  `apiErrors`. O corpo da pausa passa por `parseRequestJson` e por um schema Zod `.strict()`.
- DTO: `dispatchPause` expõe `pausedAt`, `pausedBy.userId` e `pausedBy.login`, no mesmo formato de
  `BoardActivityActorDTO` e `requestedBy`. Nenhum segredo. O mapper lê ausente ou malformado como `null`, e
  `BoardRecordInput` omite o campo, então board criado não grava a chave.
- Contrato e SDK: o tipo `BoardDispatchPause` vive em `@repo/kanban-contract` e o SDK só o reexporta; as
  actions novas ficam na `BoardActions` já registrada e propagam o erro cru.
- i18n: nenhum texto solto; variáveis do dicionário com nome descritivo (`pauseCopy`, `dialogCopy`).
- Comentários: só os de porquê, sem referência ao fluxo.
- Corte de MVP: os seis itens da spec estão implementados. Única divergência: a tabela de impacto da spec
  previa a regra "board pausado não promove" em `kanban-contract`, ao lado de `pickPromotions`, mas
  `pickPromotions` vive em `apps/api/(shared)/lib/orchestrator/decide.ts`, e a regra ficou lá. A spec estava
  imprecisa sobre onde a função mora.

### 👁 Verificar no `/test`

1. A transação da pausa grava o que a transação de `promote` lê no documento real. O caso novo de
   `orchestratorRuns.emulator.test.ts` não rodou (JDK 17). Repro: `pnpm stack:run pnpm --filter api
   test:emulator` com JDK 21.
2. Retomada com WIP 1 e duas runs na fila: só uma começa; uma retentativa com `notBefore` vencido sai na hora.
   Repro: emulador + seed + executor `fake`, pausar, arrastar dois cards para uma coluna com WIP 1, retomar e
   contar as runs `running`.
3. Comentários acumulados viram um disparo por card. Repro: com o board pausado, mandar três eventos
   `issue_comment` para a PR de um card; conferir uma run `pr_comment` na fila e `unhandledCommentAt` vazio;
   retomar e conferir uma run só.
4. 403 do `viewer` pela rede (os testes de rota mocam o guard). Repro: `POST /boards/:id/pause` com sessão de
   `viewer` → `BOARD_ROLE_INSUFFICIENT`; repetir com um `operator` cuja permissão no GitHub é `read`.
5. Parar em lote dentro de um ciclo: o item sai `stopped`, o seguinte fica na fila e o ciclo segue `running`
   com `onFailure: stop`. Coberto só por leitura e mocks.
6. Texto no singular corrigido nesta revisão: pausar parando uma run mostra "pausou os disparos e parou 1
   execução" na Atividade, e o diálogo com uma run em andamento mostra "1 rodando agora. Ela para como se você
   parasse o card."
7. Tela: tema claro, escuro e 390 px da faixa, do diálogo e do selo "Board pausado"; botão "Retomar" quebra
   para baixo do texto sem cortar; foco do diálogo ao abrir, fechar e confirmar.
8. Board aberto sem run ativa não faz polling: a faixa só aparece em outra aba ao recarregar ou quando surge
   uma run. Confirmar e registrar como comportamento conhecido.
9. Requisições a `GET /boards/:id`: alternar Colunas/Lista depois de 60 s com o board aberto e contar as
   chamadas na aba Network (achado 🟢 do `useBoardDispatchPause`).

## Correções aplicadas

- `packages/internationalization/translations/apps/app/pages/common/boards.ts`: chaves
  `board.dispatchPause.dialog.stopRunsHintOne` e `activity.kinds.dispatch_pause_stopped_one`.
- `apps/app/.../boards/(components)/boardActivityText.ts`: `dispatch_pause` escolhe o texto pela contagem
  (0, 1 ou mais).
- `apps/app/.../boards/(components)/PauseDispatchesDialog.tsx`: com uma run em andamento, o aviso usa
  `stopRunsHintOne`.

## Raio de impacto

- `BoardDTO.dispatchPause` (obrigatório): construído só por `board.mapper.ts`; lido por `useBoardDispatchPause`,
  `BoardClient` e a faixa. `BoardViewDTO` herda o campo, e toda rota que devolve `toBoardView` passa a levá-lo.
- `CardListMeta.dispatchPause` (obrigatório): `cards/route.ts` e `fetchBoardCards`.
- `BOARD_ACTIVITY_KINDS` e `boardActivityDetailSchema` ganharam dois tipos; a tela de Atividade tem `default`,
  e nenhum outro consumidor faz `switch` exaustivo.
- `pickPromotions` ganhou a opção `paused`, com padrão `false`; os outros chamadores não mudam.
- `onPullRequestComment` mudou para todo board, pausado ou não: comentário que chega com uma run
  `pr_comment` ainda na fila deixa de marcar `unhandledCommentAt`. Isso evita um segundo disparo depois da
  run, que já lê todos os comentários.
- `runner` e `e2e` não importam nada que mudou.

## Lacunas de teste

- Teste do `BoardClient` inteiro (botão só para `operator`+, some com o board pausado, faixa no topo):
  continua aberta. O QA cobre pela tela.
- `stopRun` em lote contra o Firestore: continua aberta. O laço é testado com `stopRun` mockado; o caso de
  emulador cobre a pausa e a retomada, não a parada em lote.
- Texto no singular (uma run parada, uma run em andamento): aberta, nasceu desta revisão.
  `boardActivityItem.test.tsx` e `boardDispatchPause.test.tsx` cobrem só 0 e 2.

## Decisões tomadas sem perguntar

- Copy no singular: corrigida, seguindo o padrão `*One` do dicionário (`repo_pattern`).
- `stopRun` sem `try/catch` no laço da pausa: mantido. Repetir a pausa recupera, e tratar erro por run mudaria
  o contrato de resposta (`least_impact`).
- Observador por card de `boards.detail`: mantido e enviado para medição no `/test`, porque trocar por leitura
  sem assinatura faria o selo não reagir à pausa (`least_impact`).

## Gates

| O que | Comando | Resultado |
|-------|---------|-----------|
| Typecheck | `pnpm turbo run typecheck --filter=api --filter=app --filter=@repo/kanban-contract --filter=@repo/sdk --filter=@repo/internationalization` | 5 de 5 sem erro |
| Lint e formato | `pnpm check` | `Checked 1253 files in 2s. No fixes applied.` |
| Cobertura do `apiErrors` | `pnpm --filter api test apiErrorCodes` | 1 arquivo, 2 testes passando |

A suíte não foi rodada nesta etapa.

## Plano de commits

1. `fix(app): use singular copy when a board dispatch pause stops one run`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/boardActivityText.ts`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/PauseDispatchesDialog.tsx`
2. `fix(internationalization): add singular board dispatch pause copy`
   - `packages/internationalization/translations/apps/app/pages/common/boards.ts`
3. `docs(features): board-dispatch-pause`
   - `docs/features/board-dispatch-pause/review/review.md`
   - `docs/features/board-dispatch-pause/STATE.md`

## Commits realizados

- `e43a5d37` fix(app): use singular copy when a board dispatch pause stops one run
- `ae4ac5d5` fix(internationalization): add singular board dispatch pause copy
- `docs(features): board-dispatch-pause`, com este arquivo e o `STATE.md`

Os três commits foram enviados para `origin/feat/board-dispatch-pause`, junto com os commits do `/develop`. A
`origin/main` não entrou na branch: o merge conflitou em `BoardClient.tsx`, `CardTurnBadge.tsx` e `boards.ts` e foi
abortado.
