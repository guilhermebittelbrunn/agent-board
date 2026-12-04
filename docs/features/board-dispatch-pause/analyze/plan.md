# Plano: pausar todos os disparos do board com um botão

- Spec de origem: `specs/features/board-dispatch-pause.md` (aprovada no board; problema, corte de MVP e respostas da triagem já decididos).
- Branch: `feat/board-dispatch-pause` (já mesclada com `origin/main`, que inclui a `usage-limit-pause` via PR #36).
- Slice de referência lido: `boardMember` (rota, repositório, mapper, schema, SDK, hooks e i18n listados na seção 0 do `docs/feature-analysis-guide.md`). Precedentes mais próximos desta tarefa: a rota `flow-settings` (configuração do board com `toBoardView` e `recordBoardActivity`), `stopCycle` (parada em lote reaproveitando `stopRun`) e `run-now.ts` (ação do orquestrador fora de `orchestrator.ts`).

## 1. Contexto

**Resumo.** Um interruptor por board que deixa na fila toda run nova até alguém retomar e, se a pessoa marcar a opção, para as execuções em andamento.

**Objetivo.** Dar um freio geral quando os agentes erram em série, a base está quebrada ou alguém vai mexer no repositório à mão. Hoje só dá para parar card a card, e enquanto isso retentativas, comentários de PR e itens de ciclo continuam abrindo execuções.

**Corte de MVP (da spec, sem alteração):**

1. Botão "Pausar disparos" no cabeçalho do board, com confirmação, para `operator` ou acima. A API recusa pausar e retomar vindos de papel menor.
2. Com o board pausado, nenhuma run sai da fila. Todos os gatilhos continuam criando a run (`drag`, `rerun`, `approve`, `answer`, `transition`, `pr_comment`, `pr_conflict`, `pr_checks`, `cycle`, `retry`, `discovery`, `usage_limit`), e o orquestrador não promove nenhuma. O card que espera mostra "Board pausado" no lugar do estado de fila.
3. Na confirmação, a opção "Parar também as execuções em andamento", desmarcada. Marcada, tem o mesmo efeito de parar cada card que está rodando ou esperando o runner.
4. Faixa no topo do board enquanto pausado, com quem pausou e quando, para todos os membros, `viewer` incluído. O botão "Retomar" fica na faixa, só para `operator` ou acima.
5. Retomar libera a fila na ordem normal, dentro do WIP de cada coluna. Retentativa com `notBefore` já vencido sai na hora; comentários de PR acumulados viram um disparo por card.
6. Pausar um board já pausado, ou retomar um que não está, não muda nada e não dá erro.

**Fora de escopo:** pausa agendada (`cycle-schedule`), pausa por runner, por credencial ou por coluna, retomada automática, recusa de disparo durante a pausa, selo de pausa na lista "Meus boards", faixa nas telas de Ciclos e Descobertas, e parar descoberta em andamento (não existe rota de parada de descoberta hoje; ver Decisão D7).

**Apps impactados:** `packages/kanban-contract`, `packages/sdk`, `apps/api`, `apps/app`, `packages/internationalization`, `docs/board`.

**Papel no board:** ver a pausa, qualquer membro (`view`); pausar e retomar, `operator` ou acima, limitado pela permissão no GitHub (`resolveEffectiveRole`, `packages/kanban-contract/src/roles.ts:30`).

**Dependências externas e env:** nenhuma.

**Genérico × específico:** o tipo da pausa e o papel mínimo são domínio do board e ficam em `@repo/kanban-contract` (regra de ouro 12). A promoção da fila mora em `apps/api` (`pickPromotions`, `apps/api/(shared)/lib/orchestrator/decide.ts:759`).

### 1.1 Fontes

Só a spec e o código. A spec não aponta Figma nem print; a faixa segue o aviso amarelo que o board já usa para "nenhum runner online" (`BoardClient.tsx:104-120`). Nenhuma referência não lida.

### 1.2 Mapa de cada elemento exigido à origem do dado

| Elemento | Origem hoje | O que falta |
|----------|-------------|-------------|
| Estado de pausa (quem, quando) | não existe | campo `dispatchPause` no documento `board`, no `BoardDTO` e no mapper |
| Checagem antes de promover | `runRepository.promote` já lê o documento do board dentro da transação e passa o `BoardDTO` para `pick` (`run.repository.ts:794-804`) | `pick` passa a devolver `[]` com o board pausado |
| Papel mínimo | `canTriggerStages` (`roles.ts:47`) | `canPauseDispatches` ao lado, e a capacidade `pauseDispatches` no guard |
| Parar o que está rodando | `stopRun` por card (`orchestrator.ts:412`), usado em lote por `stopCycle` (`cycle.ts:290-313`) | laço sobre as runs `running` de card do board |
| Retomar | `pumpBoard` (`orchestrator.ts:507`) já respeita WIP e `notBefore` (`decide.ts:759-789`) | chamar `pumpBoard` com o board já retomado |
| "Board pausado" no card | `cardTurnStatus` (`cardTurnStatus.ts:56-70`) decide entre `retry`, `usage_limit`, `queued` e `waiting_runner` | novo `kind` para a run `queued` com o board pausado |
| A pausa chegar a quem já está com o board aberto | `useFindBoardById` lê o board uma vez, sem polling (`useFindBoardById.tsx:15-22`); a lista de cards faz polling enquanto há run ativa (`useListBoardCards.tsx:48`, `hasActiveRun.ts:42-44`) | `dispatchPause` no `meta` da lista de cards, copiado para o cache do board |
| Registro de quem pausou e retomou | `boardActivity` (`packages/kanban-contract/src/boardActivity.ts:18-29`) | dois `kind` novos |

## 2. Dados (Firestore)

### 2.1 Documento `board` (coleção existente)

Campo novo `dispatchPause`, ausente ou `null` quando o board não está pausado:

```ts
// gravado pela API (firebase-admin)
dispatchPause: {
    pausedAt: Timestamp;          // quando pausou
    pausedBy: { userId: string; login: string };  // quem pausou
} | null
```

- Nome: `dispatchPause` (alternativas consideradas: `pause`, `dispatchesPausedAt` + `dispatchesPausedBy`). Fica `dispatchPause` porque separa de "pausa do ciclo" (fatia 2 de `cycle-runs`) e da espera por limite de uso (`waitsForUsageLimit`, `usageLimitedUntil`), e mantém quem e quando num objeto só, que vira `null` ao retomar.
- `pausedBy` repete o formato de `RunPerson` (`run.ts:164`).
- Documentos antigos não têm o campo: o mapper lê ausência e valor malformado como `null`. Não precisa de backfill.
- Escopo: recurso do board. Toda escrita passa pelo guard de papel do board.
- Sem índice novo. Sem mudança em `firestore.rules`: nenhum cliente lê o Firestore direto (`firestore.rules`, negação padrão).
- Não move `revision`: a revisão acompanha cards e ciclos (`board-revision.ts:21-24`), e a pausa não muda nenhum card.

### 2.2 Consultas

- Pausar com parada: `runRepository.listActiveByBoard(boardId)` (consulta que já existe, `run.repository.ts:239`), filtrando `status === "running"` e `kind === "card"` em memória.
- Retomar: nenhuma consulta nova; `pumpBoard` já faz a dele.

## 3. Contrato

### 3.1 `@repo/kanban-contract`

Arquivo novo `packages/kanban-contract/src/dispatchPause.ts`, exportado em `index.ts`:

```ts
import type { RunPerson } from "./run";

/** Who paused the board's dispatches and when; `null` while dispatches flow. */
export type BoardDispatchPause = { pausedAt: string; pausedBy: RunPerson };
```

Em `roles.ts`, ao lado de `canTriggerStages`:

```ts
/** Pausing and resuming hold every stage of the board, so it takes the role that triggers one. */
export function canPauseDispatches(role: BoardRole | null): boolean {
    return role !== null && boardRank(role) >= boardRank("operator");
}
```

Em `boardActivity.ts`, dois `kind` novos em `BOARD_ACTIVITY_KINDS`, em `BoardActivityDetail` e no `boardActivityDetailSchema` (cada objeto `.strict()`, como os demais):

```ts
| { kind: "dispatch_pause"; stoppedRuns: number }
| { kind: "dispatch_resume" }
```

`stoppedRuns` é `z.number().int().min(0)`; `0` quando a opção veio desmarcada.

### 3.2 `@repo/sdk`

`packages/sdk/src/types/board/board.ts`:

```ts
export type BoardDispatchPauseDTO = BoardDispatchPause;   // reexport do contrato

export type BoardDTO = {
    // ...
    /** `null` while the board dispatches; set while every new run waits in the queue. */
    dispatchPause: BoardDispatchPauseDTO | null;
    // ...
};

export type PauseBoardDispatchesRequest = { stopRuns: boolean };
```

`packages/sdk/src/types/board/card.ts`, em `CardListMeta`:

```ts
/** The board's pause as of this read, so an open board learns about it while it polls. */
dispatchPause: BoardDispatchPauseDTO | null;
```

`packages/sdk/src/actions/board/action.ts`, dois métodos novos no `BoardActions` (já registrado no `Client`):

```ts
async pauseDispatches(id: string, body: PauseBoardDispatchesRequest): Promise<BoardViewDTO>
    // POST /boards/:id/pause
async resumeDispatches(id: string): Promise<BoardViewDTO>
    // POST /boards/:id/resume
```

**Quem quebra:** campo obrigatório novo no `BoardDTO`. Fixtures tipadas como `BoardDTO`/`BoardViewDTO` precisam do campo: `apps/api/__tests__/boardMapper.test.ts`, `apps/api/__tests__/discoveryRoute.test.ts`, `apps/app/__tests__/newDiscoveryForm.test.tsx`, `apps/app/__tests__/boardSettingsClient.test.tsx` (busca por `discoverySettings:`). O `typecheck` aponta qualquer outra.

## 4. API (`apps/api`)

### 4.1 Rotas

| Método e path | Guard | Corpo | Resposta |
|---------------|-------|-------|----------|
| `POST /boards/:id/pause` | `requireBoardApi("pauseDispatches")` | `{ stopRuns: boolean }` | 200 `{ data: BoardViewDTO }` |
| `POST /boards/:id/resume` | `requireBoardApi("pauseDispatches")` | nenhum | 200 `{ data: BoardViewDTO }` |

As duas são idempotentes e respondem 200 nos dois casos. O guard novo entra em `apps/api/(shared)/lib/board-access.ts:30-50` como capacidade `pauseDispatches` → `canPauseDispatches`.

### 4.2 Erros

Nenhum código novo. Os que já existem e cobrem os casos:

| `error.code` | Status | Quando | Em `apiErrors` |
|--------------|--------|--------|----------------|
| `BOARD_ROLE_INSUFFICIENT` | 403 | `viewer` (ou `operator` com `read` no GitHub) tenta pausar ou retomar | já existe (`translations/packages/shared/utils.ts:91`) |
| `BOARD_REPOSITORY_ACCESS_LOST` | 403 | perdeu o repositório | já existe |
| `BOARD_NOT_FOUND` | 404 | board inexistente, sem acesso, ou apagado entre o guard e a escrita | já existe |
| `VALIDATION_FAILED` | 400/413 | corpo do `pause` ausente, malformado, `stopRuns` não booleano ou chave extra | já existe |

### 4.3 Validação

`apps/api/(shared)/validation/board.schema.ts` (arquivo existente):

```ts
const pauseDispatchesSchema = z.object({ stopRuns: z.boolean() }).strict();

export function parsePauseDispatches(body: unknown): Parsed<PauseBoardDispatchesRequest> { ... }
```

Mesma assinatura de união discriminada de `parseFlowSettings` (`run.schema.ts:66-73`). `stopRuns` é obrigatório: o app sempre envia o valor do checkbox, e um corpo vazio não deve parar execução nenhuma por acaso.

### 4.4 Persistência

`board.mapper.ts`, em `toDTO` (`board.mapper.ts:211-252`):

```ts
dispatchPause: toDispatchPause(record.dispatchPause),
```

`toDispatchPause` devolve `null` quando o valor não é objeto, quando falta `pausedAt` ou quando `pausedBy.userId`/`pausedBy.login` não são string; `pausedAt` passa por `normalizeFirestoreInstant`. `toPersistence` não muda: a pausa tem escrita própria, como `flowSettings` (`board.repository.ts:205-214`), e não entra em `PERSISTED_KEYS`.

`board.repository.ts`, dois métodos em transação (precedente: `claimPullRequestCheck`, `board.repository.ts:61-83`):

```ts
/** Leaves an already paused board as it is, so who paused and when stay the first ones. */
async pauseDispatches(id: string, by: RunPerson, now: Date):
    Promise<{ board: BoardDTO; changed: boolean } | null>
// tx: lê o board; ausente ou deletedAt → null; dispatchPause != null → { board, changed: false };
//     senão update { dispatchPause: { pausedAt: now, pausedBy: by }, updatedAt: now } → { board, changed: true }

async resumeDispatches(id: string, now: Date):
    Promise<{ board: BoardDTO; changed: boolean } | null>
// tx: lê o board; ausente → null; dispatchPause == null → { board, changed: false };
//     senão update { dispatchPause: null, updatedAt: now } → { board: { ...board, dispatchPause: null }, changed: true }
```

A transação garante que dois cliques em "Pausar" não reescrevam quem pausou, e que só a primeira chamada registre atividade.

### 4.5 Orquestrador

**Checagem dentro da transação que promove.** `pumpBoard` (`orchestrator.ts:507-533`) já passa um `pick` que recebe o board lido dentro da transação de `promote` (`run.repository.ts:794-804`). A pausa entra em `pickPromotions` como opção:

```ts
// decide.ts
export function pickPromotions(runs, stageSettings, options: {
    now?: Date;
    startsEarly?: (run: RunRecord) => boolean;
    /** A paused board promotes nothing; its runs wait in the queue until it resumes. */
    paused?: boolean;
} = {}): RunRecord[] {
    if (options.paused === true) {
        return [];
    }
    // ...resto igual
}

// orchestrator.ts, dentro de pumpBoard
pick: (runs, stored) =>
    pickPromotions(runs, stored.stageSettings, {
        now,
        paused: stored.dispatchPause !== null,
        startsEarly: ...,
    }).filter((run) => choices.has(run.id)),
```

Isso fecha a corrida da spec. A pausa grava no documento do board, e `promote` lê esse mesmo documento na transação: se a pausa grava antes, `promote` vê o board pausado e não promove; se `promote` grava antes, as runs dele já estão `running` e entram na parada em lote (ver abaixo), porque a pausa lista as runs depois de gravar.

**Curto-circuito.** No começo de `pumpBoard`, antes de `listActiveByBoard` e de `executorsForRuns`:

```ts
if (board.dispatchPause) {
    return;
}
```

É só economia de leitura (a consulta das runs e a escolha de executor, que lê runners). Um `board` desatualizado não pausado cai na checagem da transação; um desatualizado ainda pausado deixa de bombear, e quem retoma chama `pumpBoard` com o board novo. O tipo `Board` (`orchestrator.ts:56-60`) ganha `Partial<Pick<BoardDTO, "dispatchPause">>`, como já faz com `flowSettings`.

Todos os caminhos que disparam terminam em `pumpBoard`: `triggerStage` (`orchestrator.ts:118`), `completeRun` (`:225`), `completeDiscoveryRun` (`:269`), `stopRun` (`:431`), `tick` (`:775-777`), a rota de descoberta (`discoveries/route.ts:66`) e `runWaitingStageNow` (`run-now.ts:58-60`). Nenhum deles precisa mudar.

**Arquivo novo `apps/api/(shared)/lib/orchestrator/dispatch-pause.ts`** (mesmo formato de `run-now.ts`):

```ts
export async function pauseDispatches(input: {
    board: Board;
    by: RunPerson;
    stopRuns: boolean;
    now?: Date;
}): Promise<OrchestratorRefusal | { ok: true; board: BoardDTO; changed: boolean; stoppedRuns: number }> {
    const now = input.now ?? new Date();
    const paused = await boardRepository.pauseDispatches(input.board.id, input.by, now);
    if (paused === null) return { ok: false, code: "BOARD_NOT_FOUND", status: HTTP_STATUS.NOT_FOUND };
    let stoppedRuns = 0;
    if (input.stopRuns) {
        // depois de gravar a pausa: nada promovido a partir daqui escapa da lista
        const inProgress = (await runRepository.listActiveByBoard(input.board.id))
            .filter((run) => run.kind === "card" && run.status === "running");
        for (const run of inProgress) {
            const stopped = await stopRun({ board: paused.board, slug: run.slug, by: input.by, now });
            if (stopped.ok) stoppedRuns += 1;   // CARD_RUN_NOT_ACTIVE: terminou entre a lista e a parada
        }
    }
    return { ok: true, board: paused.board, changed: paused.changed, stoppedRuns };
}

export async function resumeDispatches(input: { board: Board; now?: Date }):
    Promise<OrchestratorRefusal | { ok: true; board: BoardDTO; changed: boolean }> {
    const now = input.now ?? new Date();
    const resumed = await boardRepository.resumeDispatches(input.board.id, now);
    if (resumed === null) return { ok: false, code: "BOARD_NOT_FOUND", status: HTTP_STATUS.NOT_FOUND };
    await pumpBoard(resumed.board, now);   // também quando changed = false: recupera uma retomada que caiu antes de bombear
    return { ok: true, board: resumed.board, changed: resumed.changed };
}
```

`stopRun` com o board pausado: fecha a run, cancela no executor, chama `pumpBoard` (que sai no curto-circuito) e avisa o ciclo com `stopped` (`orchestrator.ts:432-439`). O item sai do ciclo, o próximo item é disparado e fica na fila. Com `onFailure: stop` o ciclo não encerra, porque só `failed` conta (`packages/kanban-contract/src/cycle.ts:166-193`). Run `waiting_runner` é `status: "running"` com executor `local` ainda sem `claimedAt` (`decide.ts:817-823`), então entra no mesmo filtro.

**Retomar.** `pumpBoard` promove as runs `queued` por ordem de entrada, até o WIP de cada coluna (`decide.ts:770-787`). Retentativa com `notBefore` vencido é promovida (`decide.ts:776-779`); com `notBefore` ainda à frente, espera como hoje (ou é entregue antes ao runner local, `startsEarly`). Isso já acontece; não falta nada.

**Comentários de PR acumulados.** Aqui falta um ajuste. Com o card parado durante a pausa, o primeiro comentário abre uma run `pr_comment` (`orchestrator.ts:381-392`), que fica na fila e zera `unhandledCommentAt` na hora do enfileiramento (`decide.ts:289-301`). Os comentários seguintes encontram `activeRunId` preenchido e marcam `unhandledCommentAt` (`orchestrator.ts:394-403`). Na retomada roda a run da fila e, quando ela termina, `prCommentFollowUp` (`decide.ts:331-356`) abre uma segunda. Resultado: dois disparos por card, e a spec pede um. A run da fila ainda não começou, então o agente dela vai ler todos os comentários da PR quando rodar. O ajuste em `onPullRequestComment`:

```ts
// antes de marcar unhandledCommentAt
if (card.activeRunId !== null && card.activeRun?.phase === "queued") {
    const live = await runRepository.findById(card.activeRunId);
    if (live?.trigger === "pr_comment" && live.status === "queued") {
        return;   // a run que ainda vai começar lê este comentário junto com os outros
    }
}
```

O ajuste vale também fora da pausa (run `pr_comment` esperando vaga de WIP), com o mesmo raciocínio. Custa uma leitura de run só nesse caminho. O gatilho já está no `RunRecord` (`trigger`, `run.mapper.ts:42`).

**Webhook de PR durante a pausa.** Estado, checks e conflito continuam sendo aplicados ao card; só o disparo espera, porque `triggerStage` enfileira sem olhar a pausa (`orchestrator.ts:90-101`). Sem mudança.

### 4.6 Handlers

```ts
// apps/api/app/(routes)/boards/[id]/pause/route.ts
export const POST = requireBoardApi("pauseDispatches", async (req, ctx) => {
    const body = await parseRequestJson(req);
    if (!body.ok) return body.response;
    const parsed = parsePauseDispatches(body.value);
    if (!parsed.ok) return parsed.response;
    const result = await pauseDispatches({
        board: ctx.board,
        by: { userId: ctx.profile.id, login: ctx.member.login },
        stopRuns: parsed.value.stopRuns,
    });
    if (!result.ok) return Response.json({ error: { code: result.code } }, { status: result.status });
    if (result.changed || result.stoppedRuns > 0) {
        await recordBoardActivity({ ...ctx, boardId: ctx.board.id },
            { kind: "dispatch_pause", stoppedRuns: result.stoppedRuns });
    }
    return Response.json({
        data: toBoardView(result.board, ctx.access,
            await resolveExecutorFor(ctx.profile.id, new Date(), ctx.board.id)),
    });
});

// apps/api/app/(routes)/boards/[id]/resume/route.ts
export const POST = requireBoardApi("pauseDispatches", async (_req, ctx) => {
    const result = await resumeDispatches({ board: ctx.board });
    if (!result.ok) return Response.json({ error: { code: result.code } }, { status: result.status });
    if (result.changed) {
        await recordBoardActivity({ ...ctx, boardId: ctx.board.id }, { kind: "dispatch_resume" });
    }
    return Response.json({ data: toBoardView(result.board, ctx.access, await resolveExecutorFor(...)) });
});
```

`GET /boards/:id/cards` (`cards/route.ts:27-32`) passa a incluir `dispatchPause: ctx.board.dispatchPause` no `meta`. O guard já lê o board em toda requisição (`board-access.ts:166`), então isso não custa leitura.

**Exemplo:**

```http
POST /boards/b1/pause
{ "stopRuns": true }

200
{ "data": { "id": "b1", "...": "...", "dispatchPause": { "pausedAt": "2026-12-03T13:20:00.000Z", "pausedBy": { "userId": "u1", "login": "octo" } }, "access": { "...": "..." }, "executor": "local", "storageAvailable": true } }
```

```http
POST /boards/b1/pause      (papel viewer)
403 { "error": { "code": "BOARD_ROLE_INSUFFICIENT" } }
```

## 5. Front-end (`apps/app`)

### 5.1 Arquivos

```
boards/(hooks)/useBoardCrud.tsx                  ← pauseDispatchesMutation, resumeDispatchesMutation
boards/(hooks)/useListBoardCards.tsx             ← copia meta.dispatchPause para o cache do board
boards/(hooks)/useBoardDispatchPause.tsx         ← novo: lê dispatchPause do cache de useFindBoardById
boards/(components)/BoardDispatchPauseBanner.tsx ← novo: faixa (quem, quando, Retomar)
boards/(components)/PauseDispatchesDialog.tsx    ← novo: confirmação com o checkbox
boards/(components)/cardTurnStatus.ts            ← kind "dispatch_paused"
boards/(components)/CardTurnBadge.tsx            ← selo "Board pausado"
boards/(components)/nextStepOf.ts                ← frase do "O que acontece agora"
boards/(components)/CardNextStep.tsx             ← passa a pausa para cardTurnStatus
boards/(components)/boardActivityText.ts         ← dispatch_pause e dispatch_resume
boards/(pages)/[id]/BoardClient.tsx              ← botão no cabeçalho, faixa, diálogo
```

### 5.2 Dados

- Mutations em `useBoardCrud` (padrão de `updateFlowSettingsMutation`, `useBoardCrud.tsx:109-121`): `mutationFn` chama `apiClient.board.pauseDispatches(id, { stopRuns })` ou `resumeDispatches(id)`; `onSuccess` faz `setQueryData(queryKeys.boards.detail(id), board)`, `successAlert` e `invalidateQueries(queryKeys.boards.cards(id))` (a parada muda cards, e a retomada promove runs); `onError` com `errorAlert(handleClientError(new FormattedError(error, locale)))`.
- `fetchBoardCards` (`useListBoardCards.tsx:16-40`): depois de ler `changes.meta`, se o board estiver no cache e `pausedAt` diferir do `meta.dispatchPause`, `setQueryData` no `detail` com o valor novo. Isso leva a pausa a quem está com o board aberto enquanto a lista faz polling, que é o caso que importa: com o board pausado, os cards esperando têm run ativa e a lista continua lendo a cada 15 s.
- `useBoardDispatchPause(boardId)`: `useFindBoardById(boardId).data?.dispatchPause ?? null`. O selo do card usa esse hook com `card.boardId`, em vez de passar a pausa por props por `BoardColumns → BoardColumn → BoardCardItem`, `BoardListView`, `CardRunControls` e `CardDetailClient`. A chave é a mesma da página, então o react-query não faz outra requisição. Precedente: `BoardSearchDialog.tsx:111` lê o board do mesmo jeito.

### 5.3 Cabeçalho, diálogo e faixa

- **Botão "Pausar disparos"** (`Button` `variant="outline"`, ícone `PauseIcon`) entra em `headerActions` (`BoardClient.tsx:291-308`) quando `canPauseDispatches(board.access.effectiveRole)` e `board.dispatchPause === null`. Aparece mesmo sem card no board (descoberta também dispara); `headerActions` passa a receber o botão e só devolve `null` quando nada aparece.
- **`PauseDispatchesDialog`** segue `StopCycleDialog.tsx` (`Dialog`, `DialogHeader`, `DialogFooter`). Corpo: descrição do que a pausa faz e um `Checkbox` do design system com `Label` (`id`/`htmlFor`), desmarcado ao abrir e reposto ao fechar. Abaixo do checkbox, quando houver, a contagem de execuções em andamento (`countRuns(cards).running`, `hasActiveRun.ts:54-62`). Botões: "Cancelar" (`outline`) e "Pausar disparos" (`loading={isPending}`, que bloqueia o duplo clique). Com o checkbox marcado, o botão de confirmar usa `variant="destructive"`. Não é formulário RHF: um único checkbox controlado, sem validação, como o confirmar de `StopCycleDialog`.
- **`BoardDispatchPauseBanner`** é a primeira coisa de `BoardScreen` (antes do aviso de "nenhum runner", `BoardClient.tsx:104`), com o mesmo estilo (`rounded-md border border-warning/30 bg-warning/10`, ícone `PauseIcon` em `text-warning`). Texto: "Disparos pausados por {login} em {date}. As etapas novas esperam na fila até alguém retomar." com `useFormatDisplayDateTime`. O `login` vai com `translate="no"`. Botão "Retomar" (`size="sm"`, `loading`) à direita, só para `canPauseDispatches`. Tem `role="status"` para o leitor de tela anunciar quando aparece pelo polling. Não fecha e não some enquanto o board estiver pausado.
- Celular: a faixa quebra em duas linhas (`flex-wrap`), botão abaixo do texto; o botão do cabeçalho entra no `flex-wrap` que já existe.

### 5.4 Card

`cardTurnStatus(card, now, options?: { dispatchPaused?: boolean })`. Em `waitingRunnerStatus` (`cardTurnStatus.ts:56-70`), antes das outras regras:

```ts
if (dispatchPaused && run?.phase === "queued") {
    return { kind: "dispatch_paused" };
}
```

Vale para toda run `queued`, inclusive retentativa e espera por limite de uso: enquanto o board está pausado, nenhuma delas começa, nem depois do `notBefore`. Runs `waiting_runner` e `running` mantêm o estado de hoje, porque já saíram da fila.

- `CardTurnBadge`: `case "dispatch_paused"` → `Badge variant="warning"` com `PauseIcon` e "Board pausado". `data-card-turn="dispatch_paused"`.
- `nextStepOf`: `case "dispatch_paused"` → tom `waiting`, "Os disparos deste board estão pausados. {column} começa quando alguém retomar."
- `CardNextStep` (`CardNextStep.tsx:72`) usa o mesmo hook e passa a opção.

"Rodar agora" (limite de uso) continua aparecendo para quem disparou; com o board pausado ele só tira o `notBefore`, e o selo segue "Board pausado". Os demais botões do card não mudam, porque disparar continua permitido.

### 5.5 Atividade

`boardActivityText.ts` ganha os dois casos: `dispatch_pause` com `stoppedRuns === 0` → "{login} pausou os disparos do board"; com `stoppedRuns > 0` → "{login} pausou os disparos e parou {count} execuções"; `dispatch_resume` → "{login} retomou os disparos do board". A tela de atividade é de `maintainer` ou acima (`activity/route.ts:8`), sem mudança.

## 6. i18n (pt-br)

`packages/internationalization/translations/apps/app/pages/common/boards.ts`:

```ts
board: {
    // ...
    dispatchPause: {
        pause: "Pausar disparos",
        resume: "Retomar",
        banner: "Disparos pausados por {login} em {date}. As etapas novas esperam na fila até alguém retomar.",
        paused: "Disparos pausados.",
        resumed: "Disparos retomados.",
        dialog: {
            title: "Pausar os disparos deste board?",
            description: "Nada novo começa enquanto o board estiver pausado: arrastos, novas tentativas, comentários de PR e ciclos entram na fila e esperam você retomar.",
            stopRuns: "Parar também as execuções em andamento",
            stopRunsHint: "{count} rodando agora. Elas param como se você parasse cada card.",
            cancel: "Cancelar",
            confirm: "Pausar disparos",
        },
    },
    card: {
        turn: {
            // ...
            dispatchPaused: "Board pausado",
        },
    },
},
cardDetail: {
    nextStep: {
        // ...
        dispatchPaused: "Os disparos deste board estão pausados. {column} começa quando alguém retomar.",
    },
},
activity: {
    kinds: {
        // ...
        dispatch_pause: "{login} pausou os disparos do board",
        dispatch_pause_stopped: "{login} pausou os disparos e parou {count} execuções",
        dispatch_resume: "{login} retomou os disparos do board",
    },
},
```

Nenhuma entrada nova em `apiErrors`. Usar `/i18n-sync`.

## 7. Autorização e segurança

- A regra de papel fica no servidor: capacidade `pauseDispatches` no `requireBoardApi`, resolvida por `resolveEffectiveRole` antes do handler. O app esconde botão e "Retomar" de quem não tem o papel, mas a API recusa do mesmo jeito.
- O corpo só aceita `stopRuns` (`.strict()`). Quem pausou vem da sessão (`ctx.profile.id`, `ctx.member.login`), nunca do corpo.
- O DTO expõe `userId` e `login` de quem pausou a todos os membros, como `RunPerson` já aparece em `triggeredBy`. Nenhum segredo.
- A parada em lote só alcança runs do board do guard (`listActiveByBoard(ctx.board.id)`).

## 8. Testes

| Nível | Arquivo | O que prova |
|-------|---------|-------------|
| Unit (contrato) | `packages/kanban-contract/__tests__/roles.test.ts` | `canPauseDispatches`: `viewer` e `null` não; `operator`, `maintainer`, `owner` sim |
| Unit (contrato) | `packages/kanban-contract/__tests__/boardActivity.test.ts` | schema aceita `dispatch_pause` com `stoppedRuns` inteiro ≥ 0 e `dispatch_resume`; recusa campo extra e `stoppedRuns` negativo |
| Unit | `apps/api/__tests__/orchestratorDecide.test.ts` | `pickPromotions` com `paused: true` devolve `[]` mesmo com vaga e retentativa vencida; sem a opção, nada muda |
| Unit | `apps/api/__tests__/boardMapper.test.ts` | `dispatchPause` ausente, `null` e malformado → `null`; válido → `pausedAt` ISO e `pausedBy` |
| Unit (orquestrador com mocks) | `apps/api/__tests__/orchestratorDispatchPause.test.ts` (novo, setup de `orchestratorTick.test.ts`) | `pumpBoard` com board pausado não lista runs; com board desatualizado não pausado e `stored.dispatchPause` preenchido, `promote` não promove nada; `pauseDispatches` com `stopRuns` grava a pausa antes de listar, para só runs `card` `running` e conta só as paradas `ok`; sem `stopRuns` não lista runs; `resumeDispatches` chama `pumpBoard` com o board retomado |
| Unit (orquestrador com mocks) | `apps/api/__tests__/orchestratorPullRequest.test.ts` | comentário com run `pr_comment` ainda `queued` no card não marca `unhandledCommentAt`; com run `running`, marca como hoje |
| Rota com mocks | `apps/api/__tests__/boardDispatchPauseRoutes.test.ts` (novo, setup de `boardFlowSettingsRoute.test.ts`) | `viewer` → 403 `BOARD_ROLE_INSUFFICIENT` nas duas rotas; corpo sem `stopRuns`, com tipo errado ou chave extra → 400 `VALIDATION_FAILED`; pausa nova registra `dispatch_pause`; pausa repetida sem parada não registra e responde 200; retomar sem pausa responde 200 sem registro; refusal `BOARD_NOT_FOUND` vira 404 |
| Rota com mocks | `apps/api/__tests__/` do `GET cards` (arquivo existente da rota, se houver; senão no novo) | `meta.dispatchPause` reflete `ctx.board.dispatchPause` nos modos `full`, `changes` e `unchanged` |
| Emulador | `apps/api/__tests__/orchestratorRuns.emulator.test.ts` (um caso) | board pausado pelo `boardRepository.pauseDispatches`: `triggerStage` deixa a run `queued`; segunda pausa não troca `pausedBy`; retomar promove respeitando WIP 1. Prova o que os mocks não provam: que o campo gravado pela transação da pausa é o que a transação de `promote` lê no documento real, com `Timestamp` e mapper de verdade |
| Unit (app) | `apps/app/__tests__/cardNextStep.test.tsx` (ou o teste existente de `cardTurnStatus`) | run `queued` com pausa → `dispatch_paused`, inclusive com `notBefore` futuro e `waitsForUsageLimit`; `waiting_runner` e `running` com pausa não mudam; `nextStepOf` devolve a frase nova |
| Hook | `apps/app/__tests__/useBoardCrud.test.tsx` | pausar e retomar gravam o `detail` no cache, invalidam os cards e alertam; erro chama `errorAlert` |
| Hook | teste de `fetchBoardCards` (`useListBoardCards`) | `meta.dispatchPause` diferente do cache atualiza o `detail`; igual não reescreve |
| Componente | `apps/app/__tests__/boardDispatchPause.test.tsx` (novo) | faixa mostra login e data para qualquer papel; "Retomar" só para `operator`+; diálogo abre com checkbox desmarcado e confirma com `{ stopRuns: false }`; marcado envia `{ stopRuns: true }`; botão de confirmar desabilitado em `isPending` |
| Unit (app) | teste de `boardActivityText` existente | os dois `kind` novos, com e sem execuções paradas |

## 9. O que o `/test` vai percorrer

Ambiente: emulador + seed + executor `fake` (o board roda as etapas sozinho) com `NEXT_PUBLIC_BOARD_REFETCH_MS` baixo para ver a mudança em segundos. Papéis: conta `operator` (ou `owner`) e conta `viewer` no mesmo board.

1. **Pausar sem parar.** Como `operator`, com um card rodando: "Pausar disparos" → diálogo com checkbox desmarcado → confirmar. Faixa aparece com o login e a hora; o card que rodava continua rodando; arrastar outro card para uma etapa move o card e mostra "Board pausado" no selo e em "O que acontece agora".
2. **Pausar parando.** Com dois cards rodando: marcar a opção (botão vira destrutivo, contagem "2 rodando agora") → confirmar. Os dois param, ficam parados com quem parou; nenhum card novo começa.
3. **Retomar.** "Retomar" na faixa: a faixa some, os cards "Board pausado" começam na ordem da fila sem passar do WIP da coluna (configurar WIP 1 antes).
4. **Viewer.** Com o board pausado, entrar como `viewer`: vê a faixa e o selo, não vê "Pausar disparos" nem "Retomar". `POST /boards/:id/pause` com a sessão do viewer → 403 `BOARD_ROLE_INSUFFICIENT` (verificar pela rede ou com o SDK no console).
5. **Outra aba.** Com o board aberto numa aba e cards na fila, pausar em outra: a faixa aparece na primeira no próximo polling, sem recarregar.
6. **Ciclo.** Com um ciclo rodando, pausar: o ciclo segue `running` na tela de Ciclos; retomar e ver o item seguir.
7. **Idempotência e duplo clique.** Clicar duas vezes rápido em confirmar e em "Retomar": uma ação só, sem erro na tela.
8. **Atividade.** Como `maintainer`/`owner`, a tela Atividade mostra "pausou os disparos", "pausou os disparos e parou 2 execuções" e "retomou os disparos".

Temas e tamanhos: faixa, diálogo e selo em claro, escuro e 390 px.

Fora do alcance sem infra externa (🔒): retentativa real de runner local, comentário de PR vindo de webhook do GitHub e limite de uso do Claude. Os testes de unidade cobrem esses caminhos.

## 10. Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **Pausar exige `operator` ou acima, na API**
  `POST /boards/:id/pause` e `POST /boards/:id/resume` vindos de `viewer`, ou de `operator` cujo papel no GitHub é só `read`, respondem 403 com `BOARD_ROLE_INSUFFICIENT` e não mudam o board. Quem não é membro recebe 404 `BOARD_NOT_FOUND`, sem revelar que o board existe. Esconder o botão na tela não é a única proteção.

- [ ] **Board pausado não promove nenhuma run**
  Com o board pausado, arrasto, "Rodar de novo", aprovação, resposta a pergunta, transição, comentário, conflito e checks de PR, ciclo, retentativa, descoberta e espera de limite de uso criam a run como hoje e ela fica `queued`. Nenhum gatilho é recusado e não existe `error.code` de disparo recusado. A checagem acontece dentro da transação de `promote`, então um `pumpBoard` que começou antes da pausa também não promove nada depois que ela grava.

- [ ] **Card esperando mostra "Board pausado"**
  Todo card com run `queued` num board pausado mostra o selo "Board pausado" no quadro, na lista e no detalhe, no lugar de "Na fila", "Nova tentativa em…" ou "Limite do Claude · volta às…". "O que acontece agora" diz que a coluna começa quando alguém retomar. Card com run `waiting_runner` ou `running` mantém o estado de hoje.

- [ ] **Confirmação com a opção de parar, desmarcada**
  "Pausar disparos" abre um diálogo com "Parar também as execuções em andamento" desmarcado toda vez que abre. Confirmar sem marcar pausa e deixa rodando o que já roda. Cancelar não muda nada. O botão de confirmar fica em carregamento durante a requisição e um segundo clique não dispara outra.

- [ ] **Parar em lote tem o efeito de parar cada card**
  Com a opção marcada, toda run de card `running` ou `waiting_runner` do board é parada como pelo botão "Parar": o card fica parado na coluna, `lastRun` registra quem parou, o executor recebe o cancelamento. Runs `queued` continuam na fila. A parada só acontece depois que a pausa está gravada, então nenhuma vaga liberada promove a próxima run.

- [ ] **Ciclo durante a pausa**
  Um ciclo `running` continua `running` com o board pausado e retoma junto com o board. Com a opção de parar marcada, o item do ciclo que rodava sai como `stopped`, os outros esperam a retomada e o ciclo não encerra, mesmo com `onFailure: stop`.

- [ ] **Faixa visível para todos os membros**
  Enquanto pausado, o topo do quadro mostra a faixa com o login de quem pausou e a data e hora, para qualquer papel, `viewer` incluído. "Retomar" aparece na faixa só para `operator` ou acima, e "Pausar disparos" some do cabeçalho. A faixa não pode ser fechada. Quem está com o board aberto e cards na fila vê a faixa aparecer e sumir no próximo polling, sem recarregar.

- [ ] **Retomar libera a fila respeitando o WIP**
  Ao retomar, as runs da fila começam por ordem de entrada até o limite de WIP de cada coluna; o resto espera vaga como hoje. Retentativa com `notBefore` vencido sai na hora; com `notBefore` à frente, espera o horário. A faixa some e os selos voltam ao estado normal.

- [ ] **Comentários acumulados viram um disparo por card**
  Vários comentários na PR de um card parado durante a pausa resultam em uma run `pr_comment` na fila e, depois de retomar, em um único disparo do comando de comentário. A run da fila não deixa `unhandledCommentAt` marcado para uma segunda execução. Card que já rodava quando os comentários chegaram mantém o comportamento de hoje: uma execução de acompanhamento quando a atual termina.

- [ ] **Pausar e retomar são idempotentes**
  Pausar um board já pausado responde 200, mantém quem pausou e quando, e não grava atividade nova (a menos que a opção de parar tenha parado alguma execução). Retomar um board que não está pausado responde 200 e não grava atividade. Dois cliques rápidos no mesmo botão resultam numa ação só.

- [ ] **Validação do corpo da pausa**
  `POST /boards/:id/pause` sem corpo, com JSON inválido, com `stopRuns` diferente de booleano ou com chave a mais responde 400 `VALIDATION_FAILED` e não pausa. Corpo acima de 100 KiB responde 413.

- [ ] **Webhook de PR durante a pausa**
  Estado, checks e conflito da PR continuam sendo aplicados ao card com o board pausado. Só o disparo do comando espera a retomada.

- [ ] **Registro na Atividade**
  Pausar grava "pausou os disparos do board" ou "pausou os disparos e parou N execuções"; retomar grava "retomou os disparos do board", com quem fez e quando, visível na tela Atividade para `maintainer` ou acima.

- [ ] **Board antigo sem o campo**
  Board gravado antes da feature, sem `dispatchPause` no documento, lê como não pausado e dispara normalmente. Valor malformado no documento também lê como não pausado.

- [ ] **Tema e responsivo**
  Faixa, botão do cabeçalho, diálogo e selo "Board pausado" ficam legíveis e com contraste em claro e escuro, e em 390 px a faixa quebra em linhas sem cortar o botão "Retomar".

## 11. Blueprint: ordem de implementação e commits

| # | Commit | Arquivos |
|---|--------|----------|
| 1 | `feat(kanban-contract): add board dispatch pause type, role and activity kinds` | `src/dispatchPause.ts`, `src/index.ts`, `src/roles.ts`, `src/boardActivity.ts`, `__tests__/roles.test.ts`, `__tests__/boardActivity.test.ts` |
| 2 | `feat(sdk): add board dispatch pause to the board and pause/resume actions` | `src/types/board/board.ts`, `src/types/board/card.ts`, `src/actions/board/action.ts` |
| 3 | `feat(api): store board dispatch pause and skip promotions while paused` | `mappers/board.mapper.ts`, `repositories/board.repository.ts`, `lib/orchestrator/decide.ts`, `lib/orchestrator/orchestrator.ts` (tipo `Board`, curto-circuito, `pick`), testes de mapper, decide e orquestrador, caso no emulador |
| 4 | `feat(api): add pause and resume routes with batch stop` | `lib/board-access.ts`, `validation/board.schema.ts`, `lib/orchestrator/dispatch-pause.ts`, `app/(routes)/boards/[id]/pause/route.ts`, `.../resume/route.ts`, `cards/route.ts` (`meta`), testes de rota |
| 5 | `fix(api): let a queued comment run cover later pull request comments` | `lib/orchestrator/orchestrator.ts` (`onPullRequestComment`), `__tests__/orchestratorPullRequest.test.ts` |
| 6 | `feat(app): pause and resume board dispatches from the board header` | `useBoardCrud.tsx`, `useListBoardCards.tsx`, `useBoardDispatchPause.tsx`, `BoardDispatchPauseBanner.tsx`, `PauseDispatchesDialog.tsx`, `BoardClient.tsx`, testes de hook e componente |
| 7 | `feat(app): show board paused on waiting cards and in activity` | `cardTurnStatus.ts`, `CardTurnBadge.tsx`, `nextStepOf.ts`, `CardNextStep.tsx`, `boardActivityText.ts`, testes |
| 8 | `feat(internationalization): add board dispatch pause copy` | `translations/apps/app/pages/common/boards.ts` |
| 9 | `docs(board): describe board dispatch pause` | `docs/board/ARCHITECTURE.md` (campo `dispatchPause` na tabela `board`; parágrafo no ciclo do card), `docs/board/ACCESS.md` (linha `operator`: pausar e retomar disparos), `docs/board/SCREENS.md` (spec na linha Quadro) |

Fixtures que quebram com o campo novo do `BoardDTO` vão no commit do workspace delas. Env nova: nenhuma. Índice novo: nenhum.

## 12. Decisões tomadas sem você

| # | Decisão | Regra |
|---|---------|-------|
| D1 | Estado em `board.dispatchPause = { pausedAt, pausedBy: { userId, login } } \| null`, escrito por transação própria no repositório, fora do `toPersistence` | `repo_pattern` (`flowSettings`, `claimPullRequestCheck`) |
| D2 | A regra "pausado não promove" fica em `pickPromotions` (`apps/api/.../decide.ts`), não no contrato: `pickPromotions` mora na API, não no `kanban-contract` como a spec supunha. O contrato leva o tipo, o papel e os `kind` de atividade | `repo_pattern` |
| D3 | Checagem autoritativa no `pick` da transação de `promote`, que já lê o documento do board; curto-circuito em `pumpBoard` só para poupar leituras | `spec` (risco de corrida) |
| D4 | Papel com função própria `canPauseDispatches` (operator+) e capacidade `pauseDispatches` no guard, em vez de reusar `trigger` | `spec` |
| D5 | Rotas `POST /boards/:id/pause` (`{ stopRuns }` obrigatório) e `POST /boards/:id/resume`, respondendo `BoardViewDTO`; nenhum `error.code` novo, porque `BOARD_ROLE_INSUFFICIENT` já cobre papel insuficiente | `repo_pattern` (`cycles/:id/stop`, `flow-settings`) |
| D6 | Parada em lote grava a pausa primeiro e depois chama `stopRun` para cada run de card `running` (inclui `waiting_runner`), como `stopCycle`; sem registro "parou" na linha do tempo de cada card, só a atividade do board com a contagem | `repo_pattern` (`stopCycle`) |
| D7 | Descoberta em andamento não é parada pela opção: não existe caminho de parada de descoberta, e criar um sai do corte. Descoberta nova fica na fila como qualquer run | `least_impact` |
| D8 | `onPullRequestComment` não marca `unhandledCommentAt` quando a run do card é `pr_comment` ainda `queued`, para cumprir "um disparo por card" | `spec` |
| D9 | A pausa chega a quem já está com o board aberto por `meta.dispatchPause` na lista de cards (sem leitura extra), copiado para o cache do board | `least_impact` |
| D10 | O selo lê a pausa do cache de `useFindBoardById` por um hook pequeno, em vez de passar props por cinco componentes | `least_impact` |
| D11 | "Board pausado" substitui todo estado de run `queued` (fila, nova tentativa, limite de uso); `waiting_runner` e `running` ficam como estão | `spec` |
| D12 | Pausa e retomada registram em `boardActivity` (`dispatch_pause` com `stoppedRuns`, `dispatch_resume`), só quando mudam algo | `repo_pattern` (`flow_settings`, `spec_discard`) |
| D13 | Retomar chama `pumpBoard` mesmo quando o board já não estava pausado, para recuperar uma retomada que caiu antes de bombear | `least_impact` |
| D14 | Diálogo com `Checkbox` controlado e sem RHF (um campo, sem validação), botão de confirmar destrutivo só com a opção marcada | `repo_pattern` (`StopCycleDialog`) |

## 13. Riscos

- **Conflito com specs em paralelo.** A `usage-limit-pause` já está em `main` (PR #36) e nesta branch, então não há código para conciliar; o arquivo `specs/features/usage-limit-pause.md` ainda está `in-progress` porque falta o `/spec --sync`, o que não afeta esta tarefa. Os nomes não colidem: a espera por limite usa `waitsForUsageLimit`, `usageLimitedUntil`, `clearUsageHold` e `run-now`; esta feature usa `dispatchPause`, `pauseDispatches`, `resumeDispatches` e o `kind` `dispatch_paused`. A fatia 2 da `cycle-runs` prevê "pausa do ciclo": se for feita depois, deve evitar `pause` sem qualificador. `orchestrator.ts` é ponto de contenção declarado na spec; as mudanças aqui são localizadas (tipo `Board`, início de `pumpBoard`, `pick`, `onPullRequestComment`).
- **Run promovida cedo para o runner local** (`startsEarly`, `decide.ts:776-779`) já está `running` e o runner a inicia quando o `notBefore` chegar, mesmo com o board pausado. É "em andamento" pela spec; a opção de parar alcança.
- **Aba aberta sem nada na fila** não faz polling (`hasActiveRun.ts:42-44`), então só vê a pausa ao recarregar ou ao surgir uma run. Na próxima visita a faixa aparece.
- **"Rodar agora" com o board pausado** só tira a espera do limite de uso; a run continua na fila e o selo continua "Board pausado".

## 14. Perguntas em aberto

Nenhuma. A spec e a triagem resolveram produto, escopo e os textos que importam; as decisões técnicas estão na seção 12.
