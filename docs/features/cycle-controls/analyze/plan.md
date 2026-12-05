# Plano: ciclo, pausar, revisar decisões e avisar dependências

- Spec: [`specs/features/cycle-controls.md`](../../../../specs/features/cycle-controls.md) (fatia 2 da [`cycle-runs`](../../cycle-runs/spec.md))
- Branch: `feat/cycle-controls` (do board)
- Análise em modo board, sem perguntas interativas. As decisões técnicas estão na seção 12; as de produto que
  dependem do dono, na seção 14.

## 1. Contexto

A fatia 1 leva várias specs da Análise à PR sem perguntar e grava as decisões que o agente tomou sozinho. A tela
do ciclo só lê essas decisões, não há como segurar o ciclo sem pará-lo de vez, as pendências de infraestrutura
ficam soltas no texto do relatório e Novo ciclo não olha `depends_on`.

Objetivo desta fatia, nos quatro itens do corte da spec:

1. Pausar depois da etapa atual e retomar de onde parou.
2. "Concordo" e "Mudar" em cada decisão; "Mudar" grava a nova resposta e devolve a spec à etapa da decisão quando
   o ciclo terminar.
3. Pendências de infraestrutura dos agentes na tela do ciclo, por spec.
4. Em Novo ciclo, aviso quando uma spec escolhida depende de outra que ainda não está em `main`.

Fora do corte (da spec, sem mudança): bloquear ou empilhar branches dependentes, reordenar ou tirar spec de ciclo
em andamento, agenda (`cycle-schedule`).

Também entram, porque a spec as deixou como perguntas com recomendação e o código confirma o problema:

- Com `onFailure: stop` e duas specs ao mesmo tempo, o próximo ciclo da fila espera a spec viva terminar a etapa.
- Card pendente de um ciclo que alguém dispara à mão antes da vez dele sai do ciclo como `skipped`, sem derrubar o
  ciclo inteiro (risco herdado listado na spec; ver 4.5.6).

### 1.1 Fontes

| Fonte | Lida | Observação |
|-------|------|------------|
| `specs/features/cycle-controls.md` | sim | corte de MVP e as duas perguntas com recomendação |
| `docs/features/cycle-runs/` (spec, plano, handoff, review, test) | sim | 🟡 do review sobre `onFailure: stop` (`review/review.md:27`) e do test sobre card pendente (`test/report.md:137`) |
| `docs/features/board-dispatch-pause/` + código já em `main` | sim | ver 1.3 |
| `docs/board/CONTRACT.md`, `SCREENS.md`, `.claude/rules/board-mode.md`, `.claude/cycle-policy.md` | sim | |
| Telas "Ciclo em andamento" e "Novo ciclo" (artifact claude.ai) | não | ver "Referências não lidas" |

### 1.2 Cada elemento exigido e a origem do dado

| Elemento | Origem hoje | Falta |
|----------|-------------|-------|
| Estado de pausa | `CYCLE_STATUSES` sem pausa (`packages/kanban-contract/src/cycle.ts:8-13`) | status `paused`, `pausedAt`, `pausedBy` no documento `cycle` |
| "Não dispara a próxima etapa" | a próxima etapa nasce como run `queued` com o `cycleId` do card (`apps/api/(shared)/repositories/run.repository.ts:604-616`) e só começa quando `pumpBoard` a promove (`apps/api/(shared)/lib/orchestrator/orchestrator.ts:551-575`) | a promoção ignorar as runs do ciclo pausado |
| Decisões | `decisions` no evento `report` (`apps/api/(shared)/mappers/card-event.mapper.ts:54`), lidas por `toCycleDetail` (`apps/api/(shared)/lib/cycle-detail.ts:25-35`) | revisão (`agree`/`change`) por decisão, persistida |
| Nova resposta chegando ao agente | `get_card.answers` vem dos eventos `answer` (`apps/api/(shared)/lib/agent-contract/agent-card-view.ts:52-67`, `:163`) | escrever um evento `answer` quando a mudança é aplicada |
| Pendências de infraestrutura | só como texto livre na linha "Pendências" do `summary` (`.claude/rules/board-mode.md`, §4) e no `docs/PRE-PRODUCTION.md` do `/cycle` | campo estruturado no `complete_stage` |
| `depends_on` da spec | lido na sincronização (`apps/api/(shared)/lib/card-sync.ts:103`) e usado só para `blockers`; não fica no card | `spec.dependsOn` no card |

Achado que muda o tamanho do item 4: um card sincronizado com dependência que não está `done` na base já ganha o
bloqueio `dependency_pending` (`packages/kanban-contract/src/backlogApproval.ts:56-66`), fica `ready: false`
(`packages/kanban-contract/src/boardLanes.ts:58-60`) e não entra em Novo ciclo (`cycleCandidates.ts`,
`apps/api/(shared)/lib/orchestrator/cycle.ts:43-49`). O caso que escapa é o rascunho escrito no board: a aprovação
grava `ready: true` e `blockers: []` sem ler o `depends_on` do arquivo (`apps/api/(shared)/lib/spec-draft.ts:315-359`).
O aviso continua necessário, mas na prática aparece para specs aprovadas no board e para dados de sincronização
desatualizados.

### 1.3 Sobreposição com `board-dispatch-pause`

A pausa do board já está em `main` (`apps/api/(shared)/lib/orchestrator/dispatch-pause.ts`, `pickPromotions` com
`paused` em `apps/api/(shared)/lib/orchestrator/decide.ts:784-797`). As duas pausas são camadas independentes que
se somam na mesma checagem:

| | Pausa do board | Pausa do ciclo (esta spec) |
|---|---|---|
| Escopo | toda run do board | só as runs com `cycleId` do ciclo pausado; o ciclo também não começa itens novos |
| Onde fica | `board.dispatchPause` | `cycle.status = "paused"` + `board.pausedCycleId` |
| Checagem | `pickPromotions({ paused })` | `pickPromotions({ heldCycleId })`, na mesma transação de `promote` |
| Estado do ciclo | não muda (continua `running`) | `paused` |

Retomar o ciclo com o board pausado deixa as runs na fila até o board voltar; o card mostra "Board pausado"
(`cardTurnStatus.ts`), que tem precedência sobre o selo do ciclo. Não há código a conciliar além de uma opção nova
em `pickPromotions` e do terceiro argumento do `pick` em `promote`.

## 2. Dados (Firestore)

### 2.1 Documento `cycle` (coleção existente)

| Campo | Tipo | Default | Por quê |
|-------|------|---------|---------|
| `status` | soma `"paused"` | | estado de pausa |
| `pausedAt` | `Timestamp \| null` | `null` | quando pausou; volta a `null` ao retomar |
| `pausedBy` | `RunPerson \| null` | `null` | quem pausou, para a linha "Pausado por" |

O mapper hoje cai em `"finished"` para status desconhecido (`apps/api/(shared)/mappers/cycle.mapper.ts:130`):
`"paused"` precisa entrar em `CYCLE_STATUSES` antes de qualquer gravação, senão um ciclo pausado é lido como
concluído.

### 2.2 Documento `board` (coleção existente)

| Campo | Tipo | Default | Por quê |
|-------|------|---------|---------|
| `pausedCycleId` | `string \| null` | ausente = `null` | lido dentro da transação de `promote`, ao lado do `runningCycleId` que já é a trava do ciclo (`cycle.repository.ts:55-58`). Não entra no `BoardDTO`. |

### 2.3 Documento `cardEvent` (coleção existente)

Todo documento tem todos os campos, `null` quando o tipo não usa (`card-event.mapper.ts:36-38`):

| Campo | Tipo | Default | Por quê |
|-------|------|---------|---------|
| `infraPending` | `string[] \| null` | `null`; `[]` em `report` sem pendência | pendências de infraestrutura do `complete_stage` |
| `decisionReviews` | `Record<string, DecisionReviewDocument> \| null` | `null` | revisão por índice da decisão (`"0"`..`"19"`), só em `report` |

```ts
type DecisionReviewDocument = {
    verdict: "agree" | "change";
    answer: string | null;          // só em "change"
    by: RunPerson;
    at: Timestamp;
    appliedAt: Timestamp | null;    // quando a spec voltou à etapa
    applyCode: string | null;       // error.code de quando não deu para aplicar
};
```

A revisão fica no próprio evento: a decisão é imutável e o evento tem no máximo 20 (`MAX_STAGE_DECISIONS`). A
identidade de uma decisão é `eventId` + `index`.

### 2.4 Documento `card` (coleção existente)

| Campo | Tipo | Default | Por quê |
|-------|------|---------|---------|
| `spec.dependsOn` | `string[]` | ausente = `[]` | aviso de dependência em Novo ciclo |

Gravado pela sincronização (`card-sync.ts`, `syncedFields`) e pela aprovação do rascunho (`spec-draft.ts:315`).
Cards existentes ficam com `[]` até a próxima sincronização; rascunhos aprovados antes desta entrega não ganham o
campo.

### 2.5 Consultas

Nenhuma consulta nova. O detalhe do ciclo continua em `cardEventRepository.listByCycle(cycleId, 200)`
(`card-event.repository.ts:88`); a aplicação das mudanças usa a mesma consulta. Limite herdado: um ciclo com mais
de 200 eventos perde as decisões e pendências mais antigas na tela e na aplicação. Com 10 specs isso já é possível;
fica registrado em Riscos, sem mudança aqui.

## 3. Contrato

### 3.1 `@repo/kanban-contract`

`src/cycle.ts`:

```ts
export const CYCLE_STATUSES = ["queued", "running", "paused", "finished", "stopped"] as const;

/** Running or paused: the cycle holds the board, and its cards keep the cycle's rules. */
export const isCycleDriving = (status: CycleStatus): boolean =>
    status === "running" || status === "paused";

export const isCycleActive = (status: CycleStatus): boolean =>
    status === "queued" || isCycleDriving(status);

/** A cycle that ended on a failure still holds the board while an item finishes its stage. */
export const holdsCycleLock = (cycle: Pick<CycleState, "status" | "items">): boolean =>
    isCycleDriving(cycle.status) || cycle.items.some((item) => item.status === "running");
```

`advanceCycle` (`cycle.ts:169`):

```diff
-    if (cycle.status !== "running") {
+    if (!isCycleDriving(cycle.status)) {
         return { cycle: { ...cycle, items: settled.items }, start: [], ended: false };
     }
     // failed + onFailure: "stop" continua igual, inclusive pausado
-    let slots = Math.max(0, cycle.options.concurrency - running);
+    let slots = cycle.status === "paused" ? 0 : Math.max(0, cycle.options.concurrency - running);
```

Pausado, o ciclo registra resultados, não começa item e termina `finished` quando nada fica aberto.

Revisão de decisão:

```ts
export const DECISION_VERDICTS = ["agree", "change"] as const;
export type DecisionVerdict = (typeof DECISION_VERDICTS)[number];
export const MAX_DECISION_ANSWER = 1000;

export const reviewCycleDecisionInputSchema = z.discriminatedUnion("verdict", [
    z.object({ verdict: z.literal("agree"), eventId: z.string().min(1).max(MAX_EVENT_ID), index: z.number().int().min(0).max(MAX_STAGE_DECISIONS - 1) }),
    z.object({ verdict: z.literal("change"), eventId: ..., index: ..., answer: z.string().trim().min(1).max(MAX_DECISION_ANSWER) }),
]);
export type ReviewCycleDecisionInput = z.infer<typeof reviewCycleDecisionInputSchema>;

/** The earliest of the stages, in board order; the card goes back there and redoes the rest. */
export function cycleReturnStageKey(config: Pick<BoardConfig, "stages">, stageKeys: readonly string[]): string | null;
```

Aviso de dependência:

```ts
export type CycleDependencyWarning = {
    slug: string;
    dependency: string;
    reason: "same_cycle" | "not_delivered" | "unknown";
};

/** In pick order; a dependency already delivered on the base branch warns nothing. */
export function cycleDependencyWarnings(input: {
    selected: readonly string[];
    cards: readonly { slug: string; spec: { status: string; dependsOn: readonly string[] } }[];
    backlog: Pick<BoardConfig["backlog"], "doneStatus">;
}): CycleDependencyWarning[];
```

Regra: para cada spec escolhida e cada dependência (sem repetir, ignorando a própria): sem card no board → `unknown`;
`spec.status === doneStatus` → nada; escolhida neste ciclo → `same_cycle`; senão `not_delivered`.

`src/agentContract.ts` (`completeStageInputSchema`, `:105-115`):

```ts
export const MAX_INFRA_PENDING = 10;
export const MAX_INFRA_PENDING_TEXT = 300;
// ...
infraPending: z.array(z.string().trim().min(1).max(MAX_INFRA_PENDING_TEXT)).max(MAX_INFRA_PENDING).optional(),
```

O JSON Schema do MCP sai do Zod (`mcp.ts:148`), então o servidor MCP já anuncia o campo.

### 3.2 `@repo/sdk`

`src/types/board/cycle.ts`:

```ts
export type CycleDTO = { /* ... */ pausedAt: string | null; pausedByLogin: string | null };

export type CycleDecisionReviewDTO = {
    verdict: DecisionVerdict;
    answer: string | null;
    byLogin: string;
    at: string;
    appliedAt: string | null;
    applyCode: string | null;
};

export type CycleDecisionDTO = StageDecision & {
    eventId: string;
    index: number;                         // novo
    slug: string;
    stageKey: string | null;
    at: string;
    review: CycleDecisionReviewDTO | null; // novo
};

export type CycleInfraPendingDTO = { eventId: string; slug: string; stageKey: string | null; text: string; at: string };

export type CycleDetailDTO = { /* ... */ infraPending: CycleInfraPendingDTO[] }; // mais nova primeiro

export type ReviewCycleDecisionRequest = ReviewCycleDecisionInput;
```

`src/types/board/cardEvent.ts`, membro `report`: `infraPending: string[]` e
`decisionReviews: Record<number, CycleDecisionReviewDTO>`.

`src/types/board/card.ts`, `CardSpecDTO`: `dependsOn: string[]`.

`src/actions/boardCycle/action.ts`:

```ts
async pause(boardId: string, cycleId: string): Promise<CycleDTO>          // POST .../pause
async resume(boardId: string, cycleId: string): Promise<CycleDTO>         // POST .../resume
async reviewDecision(boardId: string, cycleId: string, body: ReviewCycleDecisionRequest): Promise<CycleDecisionDTO> // POST .../decisions
```

Quem quebra: fixtures de teste que montam `CycleDTO`, `CycleDetailDTO`, `CardSpecDTO` e o evento `report`
(campos novos obrigatórios). `CycleStatusBadge` (`VARIANT` sem `paused`) e o dicionário `cycles.status` quebram no
typecheck até ganharem a chave.

## 4. API (`apps/api`)

### 4.1 Rotas

| Método | Rota | Guard | Resposta |
|--------|------|-------|----------|
| `POST` | `/boards/:id/cycles/:cycleId/pause` | `requireBoardApi("trigger")` | `{ data: CycleDTO }` |
| `POST` | `/boards/:id/cycles/:cycleId/resume` | `requireBoardApi("trigger")` | `{ data: CycleDTO }` |
| `POST` | `/boards/:id/cycles/:cycleId/decisions` | `requireBoardApi("trigger")` | `{ data: CycleDecisionDTO }` |

`"trigger"` é `canTriggerStages`, `operator` ou acima (`packages/kanban-contract/src/roles.ts:47`), o mesmo papel
de parar o ciclo (`cycles/[cycleId]/stop/route.ts:9`). O guard resolve o papel efetivo (regra de ouro 13). "Mudar"
dispara uma etapa, por isso o papel de disparar; "Concordo" usa o mesmo para não haver dois papéis numa linha só.

### 4.2 Erros

| `error.code` | Status | Quando | Novo |
|--------------|--------|--------|------|
| `VALIDATION_FAILED` | 400 / 413 | corpo inválido (`parseRequestJson`) | não |
| `CYCLE_NOT_FOUND` | 404 | ciclo de outro board ou inexistente | não |
| `CYCLE_NOT_ACTIVE` | 409 | pausar ou retomar ciclo `finished`/`stopped` | não |
| `CYCLE_NOT_STARTED` | 409 | pausar ciclo `queued` | sim |
| `CYCLE_DECISION_NOT_FOUND` | 404 | evento fora do ciclo/board, não é `report`, ou índice além das decisões | sim |
| `CYCLE_DECISION_ALREADY_APPLIED` | 409 | revisar decisão cuja mudança já foi aplicada | sim |
| `CYCLE_DECISION_STAGE_NOT_FOUND` | 422 | "Mudar" numa decisão sem etapa (`stageKey` nulo) ou cuja etapa saiu do `board.yml` | sim |
| `CYCLE_DECISION_CARD_DONE` | (gravado em `applyCode`) | card em Concluídas quando a mudança seria aplicada | sim |
| `CARD_RUN_ACTIVE`, `RUN_EXECUTOR_UNAVAILABLE`, `RUN_NO_CREDENTIAL_FOR_STAGE`, ... | (gravado em `applyCode`) | recusas do `triggerStage` na aplicação | não |

Pausar ciclo já pausado e retomar ciclo `running` respondem 200 sem mudar nada, como a pausa do board.

### 4.3 Validação

`apps/api/(shared)/validation/cycle.schema.ts`: `parseReviewCycleDecision(body)` com
`reviewCycleDecisionInputSchema`, no molde de `parseCreateCycle`. Pause e resume não têm corpo.

### 4.4 Persistência

`cycle.mapper.ts`: lê `pausedAt` (`instantOrNull`) e `pausedBy` (`toRunPerson`); `PERSISTED_KEYS` soma os dois;
`toCycleDTO` devolve `pausedAt` e `pausedByLogin`.

`cycle.repository.ts`:

- `createOnBoard` (`:146-150`) e `startNextQueued` (`:240`): a trava passa a ser `holdsCycleLock(stored)` em vez de
  `status === "running"`. Sem isso, criar um ciclo com outro pausado começa dois ao mesmo tempo.
- `applyAdvance` (`:207`): `releasesLock = !holdsCycleLock(decided.cycle) && board.runningCycleId === stored.id`;
  limpa `pausedCycleId` quando o ciclo deixa de estar `paused`. O `finishedAt` continua no `ended`.
- `stop` (`:291`): aceita `paused` (via `isCycleActive`), limpa `pausedCycleId`; `wasRunning` vira
  `isCycleDriving(stored.status)`.
- Novos `pause` e `resume`, transação com leitura do ciclo e do board:

```ts
async pause(input: { boardId; cycleId; by: RunPerson; now: Date }): Promise<
    OrchestratorRefusal | { ok: true; cycle: CycleRecord; changed: boolean }
> {
    // live(cycle) e boardId conferem → senão CYCLE_NOT_FOUND
    // queued → CYCLE_NOT_STARTED; finished|stopped → CYCLE_NOT_ACTIVE; paused → changed: false
    transaction.update(cycleRef, { status: "paused", pausedAt: now, pausedBy: by, updatedAt: now });
    bumpBoardInTransaction(transaction, this.db, boardId, { now, extra: { pausedCycleId: cycleId } });
}
// resume: paused → running, pausedAt/pausedBy null, pausedCycleId null; running → changed: false
```

`card-event.mapper.ts`: `infraPending` e `decisionReviews` no `CardEventDocument`, `CardEventWrite` e
`cardEventDocument`; no `toDTO` do `report`, `asInfraPending` (strings não vazias, até o limite) e
`asDecisionReviews` (descarta índice inválido e verdict desconhecido, normaliza `Timestamp`).

`card-event.repository.ts`:

```ts
/** Writes a person's review of one decision, refused once its change was applied. */
async reviewDecision(input: { boardId; cycleId; eventId; index; review: DecisionReviewDocument }):
    Promise<{ ok: true; event: CardEventDTO } | { ok: false; code: "CYCLE_DECISION_NOT_FOUND" | "CYCLE_DECISION_ALREADY_APPLIED" }>
// transação: lê o evento; confere boardId, cycleId, type report, index < decisions.length;
// review atual com appliedAt → ALREADY_APPLIED; regrava o mapa inteiro de decisionReviews; bump do board.

/** Marks pending changes of these decisions as applied; returns the ones it took. */
async claimDecisionChanges(refs: { eventId: string; index: number }[], now: Date): Promise<{ eventId; index }[]>
async releaseDecisionChanges(refs, code: string): Promise<void> // appliedAt volta a null, grava applyCode
```

O mapa é regravado inteiro (não por caminho `decisionReviews.<i>`) porque o campo nasce `null`.

`card-events.ts:116`: o `report` grava `infraPending: event.input.infraPending ?? []`.

`card.mapper.ts`: `spec.dependsOn` com `stringList`. `card-sync.ts` (`syncedFields`): `spec.dependsOn = spec.dependsOn`.
`spec-draft.ts` (`planSpecApproval`): `spec.dependsOn = parsed.spec.dependsOn`.

### 4.5 Orquestrador

#### 4.5.1 A pausa segura a próxima etapa

`decide.ts`, três trocas de `status === "running"` por `isCycleDriving`:

- `cycleTransition` (`:414`): pausado, o card continua pulando a aprovação e parando no `until`.
- `startsNothingInCycle` (`:545`): pausado não é "ciclo que acabou"; o card não vira `idle` na etapa que terminou.
- `planCompletion` (`:645`): `cycleStartsRuns` vale para pausado, então retentativa e espera de limite de uso
  também nascem como run na fila.

O resultado é que a etapa seguinte vira run `queued` com o `cycleId` do card (`run.repository.ts:604-616`), como
hoje. Quem segura é a promoção:

```diff
 export function pickPromotions(runs, stageSettings, options: {
     now?: Date;
     startsEarly?: (run: RunRecord) => boolean;
     paused?: boolean;
+    /** The paused cycle's runs wait in the queue; the running ones still count against the limit. */
+    heldCycleId?: string | null;
 } = {}) {
     ...
     const queued = inStage.filter((run) =>
         run.status === "queued" &&
+        (options.heldCycleId == null || run.cycleId !== options.heldCycleId) &&
         (!isWaiting(run, now) || startsEarly?.(run) === true));
```

`run.repository.ts` (`promote`, `:796`): o `pick` recebe um terceiro argumento lido do board na mesma transação,
`{ pausedCycleId: textOrNull(boardData.pausedCycleId) }`, e `pumpBoard` (`orchestrator.ts:562`) passa
`heldCycleId: held.pausedCycleId`. Lida dentro da transação, a pausa não perde para um `pumpBoard` iniciado um
instante antes (a pausa grava o documento do board e a transação de `promote` é refeita).

Run já promovida que espera o runner (`waiting_runner`) conta como em andamento e roda. Card com run `queued` do
ciclo pausado mostra o selo "Ciclo pausado" (5.4).

#### 4.5.2 Pausar e retomar

`apps/api/(shared)/lib/orchestrator/cycle.ts`:

```ts
export async function pauseCycle(input: { board; cycleId; by; now }): Promise<OrchestratorRefusal | { ok: true; cycle: CycleRecord }>
// cycleRepository.pause; não chama pumpBoard

export async function resumeCycle(input: { board; cycleId; now }): Promise<OrchestratorRefusal | { ok: true; cycle: CycleRecord }>
// cycleRepository.resume → advance(board, cycleId, [], now) para ocupar as vagas livres
// → pumpBoard(board, now) para soltar as runs seguradas. Chama os dois mesmo com changed: false,
// para concluir uma retomada que parou antes deles.
```

#### 4.5.3 Estados e transições

| De | Ação | Para | Observação |
|----|------|------|------------|
| `queued` | vez dele (`startNextQueued`) | `running` | |
| `queued` | Pausar | (recusa) | `CYCLE_NOT_STARTED` |
| `queued` | Parar | `stopped` | igual hoje |
| `running` | Pausar | `paused` | a etapa em andamento termina; a seguinte fica na fila |
| `paused` | Retomar | `running` | ocupa vagas e solta a fila |
| `paused` | Pausar / `running` Retomar | sem mudança | 200 |
| `running` ou `paused` | último item fecha | `finished` (`completed`) | pausa limpa no mesmo `applyAdvance` |
| `running` ou `paused` | item `failed` com `onFailure: stop` | `stopped` (`item_failed`) | trava solta só quando nenhum item está `running` (4.5.4) |
| `running` ou `paused` | Parar | `stopped` (`stopped`) | para as runs vivas e as seguradas (`stopRun` aceita run `queued`, `run.repository.ts:660-735`) |
| `finished` ou `stopped` | Pausar / Retomar | (recusa) | `CYCLE_NOT_ACTIVE` |

"Pausando" e "Pausado" são o mesmo status `paused`. A tela diz "Pausando" enquanto algum card de item do ciclo tem
etapa rodando (`card.state === "running"`) e "Pausado" quando nenhum tem. Não há gravação para essa troca.

#### 4.5.4 `onFailure: stop` com a spec viva

Hoje `advance` chama `startNextQueued` assim que o ciclo termina (`cycle.ts:242-245`), com a outra spec ainda na
etapa. Com `holdsCycleLock`:

```diff
         if (advanced.ended) {
             await notifyCycleFinished(board, advanced.cycle);
-            await startNextQueued(board, now);
         }
+        if (!holdsCycleLock(advanced.cycle)) {
+            await applyDecisionChanges(board, advanced.cycle, now);
+            await startNextQueued(board, now);
+        }
         return;
```

A trava só solta (4.4) quando nenhum item está `running`; a spec viva termina a etapa, o `completeRun` lê o ciclo
`stopped`, segura o card onde está (`haltedByCycle`, `decide.ts:396`) e o `onCycleItemSettled` desse fim chega
aqui com o último item fechado. `startNextQueued` e `applyDecisionChanges` são idempotentes.

`reconcileCycle` (`cycle.ts:334`): passa a tratar também ciclo `paused` e ciclo `stopped` com item `running`
(fecha os itens velhos); `hasIdleSlot` só vale para `running`.

#### 4.5.5 Aplicar as mudanças de decisão

Arquivo novo `apps/api/(shared)/lib/orchestrator/cycle-decisions.ts`:

```ts
/**
 * Sends each card back to the earliest stage among its pending decision changes, once the cycle
 * holds the board no more. A person's stop leaves the changes pending; they apply when reviewed again.
 */
export async function applyDecisionChanges(
    board: Board,
    cycle: CycleRecord,
    now: Date,
    options: { cardId?: string; includeStopped?: boolean } = {}
): Promise<void> {
    if (holdsCycleLock(cycle)) return;
    if (cycle.endReason === "stopped" && !options.includeStopped) return;
    const events = await cardEventRepository.listByCycle(cycle.id, MAX_CYCLE_EVENTS);
    // pendentes: report com review verdict "change" e appliedAt null; agrupa por cardId (filtra options.cardId)
    for (const [cardId, changes] of byCard) {
        const card = await cardRepository.findById(cardId);
        // card ausente → releaseDecisionChanges(changes, "CARD_NOT_FOUND")
        // card.lane === "done" → release(..., "CYCLE_DECISION_CARD_DONE")
        // card.activeRunId !== null → release(..., "CARD_RUN_ACTIVE")
        const claimed = await cardEventRepository.claimDecisionChanges(changes, now);
        if (claimed.length === 0) continue;
        const stageKey = cycleReturnStageKey(board.config, claimed.map(stageKeyOf));
        const by = latestReviewer(claimed); // RunPerson da revisão mais recente
        await cardEventRepository.appendDecisionAnswers(card, claimed, by); // um evento answer por report
        const started = await triggerStage({ board, slug: card.slug, stageKey, by, trigger: "answer", now });
        if (!started.ok) await cardEventRepository.releaseDecisionChanges(claimed, started.code);
    }
}
```

O evento `answer` usa o formato que o agente já lê em `get_card.answers`:

```json
{
  "type": "answer",
  "questionEventId": "<id do evento report da decisão>",
  "stageKey": "analyze",
  "author": { "kind": "person", "userId": "...", "login": "..." },
  "answers": [
    { "question": "<texto da decisão do agente>", "header": "decision", "choice": { "kind": "text", "text": "<nova resposta>" } }
  ]
}
```

Na linha do tempo ele aparece como "{login} respondeu" com a decisão e a resposta (`CardEventItem.tsx:256-273`),
sem depender de um evento `question`. O `trigger: "answer"` já existe (`run.ts:46`) e a run nasce fora do ciclo
(`decide.ts:189-191`), então nela o agente volta a poder perguntar.

O evento é escrito antes do `triggerStage` porque o executor de teste pode concluir a etapa no mesmo processo. Se o
disparo for recusado depois das checagens (sem executor, por exemplo), a resposta fica na linha do tempo e vale
para a próxima execução manual; a revisão volta a pendente com o `applyCode`.

Pontos de chamada:

- `advance`, quando o ciclo deixa de segurar o board (4.5.4), menos parada por pessoa.
- A rota de decisões, quando o ciclo já não segura o board: aplica na hora as mudanças daquele card, inclusive em
  ciclo parado por pessoa (`includeStopped: true`), porque aí o "Mudar" é o pedido explícito.

#### 4.5.6 Card pendente disparado à mão

Hoje o item pendente cujo card alguém disparou recebe `CARD_RUN_ACTIVE` em `startItem` (`cycle.ts:171`), vira
`failed`, e com `onFailure: stop` derruba o ciclo. Mudança: quando a recusa é `CARD_RUN_ACTIVE`, ou o card já não
está em Tarefas, o item fecha `skipped` com o `code`, e o ciclo segue. Outras recusas continuam `failed`.

### 4.6 Handlers

```ts
// cycles/[cycleId]/pause/route.ts
export const POST = requireBoardApi<CycleRouteParams>("trigger", async (_req, ctx) => {
    const result = await pauseCycle({
        board: ctx.board,
        cycleId: ctx.params.cycleId,
        by: { userId: ctx.profile.id, login: ctx.member.login },
        now: new Date(),
    });
    if (!result.ok) return Response.json({ error: { code: result.code } }, { status: result.status });
    return Response.json({ data: toCycleDTO(result.cycle) });
});
```

`resume/route.ts` no mesmo molde. `decisions/route.ts`:

```ts
export const POST = requireBoardApi<CycleRouteParams>("trigger", async (req, ctx) => {
    const body = await parseRequestJson(req);           // 400/413
    if (!body.ok) return body.response;
    const parsed = parseReviewCycleDecision(body.value); // 400
    if (!parsed.ok) return parsed.response;
    const result = await reviewCycleDecision({ board: ctx.board, cycleId: ctx.params.cycleId, input: parsed.value, by, now });
    // CYCLE_NOT_FOUND 404 · CYCLE_DECISION_NOT_FOUND 404 · CYCLE_DECISION_ALREADY_APPLIED 409 · CYCLE_DECISION_STAGE_NOT_FOUND 422
    return Response.json({ data: result.decision });
});
```

`reviewCycleDecision` (em `cycle-decisions.ts`): confere o ciclo no board; em `change`, confere que o `stageKey` do
evento existe no `board.yml` e não é a etapa de spec; grava; se `!holdsCycleLock(cycle)`, chama
`applyDecisionChanges(board, cycle, now, { cardId, includeStopped: true })`; relê o evento e monta o
`CycleDecisionDTO`.

Exemplo:

```http
POST /boards/b1/cycles/c1/decisions
{ "verdict": "change", "eventId": "ev9", "index": 2, "answer": "Use a tabela existente, sem coleção nova." }

200 { "data": { "eventId": "ev9", "index": 2, "slug": "billing-export", "stageKey": "analyze", "decision": "...",
  "rule": "least_impact", "product": true, "at": "...",
  "review": { "verdict": "change", "answer": "Use a tabela existente, sem coleção nova.", "byLogin": "dono",
              "at": "...", "appliedAt": null, "applyCode": null } } }
```

`toCycleDetail` (`cycle-detail.ts`): `index` vem da posição em `event.decisions`, `review` de
`event.decisionReviews[index] ?? null`; `infraPending` achata os `report` do ciclo, um item por texto, mais novo
primeiro.

## 5. Front-end (`apps/app`)

Base: `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/`.

### 5.1 Arquivos

```
(components)/
  CycleSummary.tsx            ← Pausar / Retomar ao lado de Parar; linha de pausa
  CycleStatusBadge.tsx        ← paused: variant "warning", sem pulse
  CycleDecisions.tsx          ← Concordo / Mudar e estado da revisão por linha
  CycleDecisionReview.tsx     ← novo: a linha de estado + botões de uma decisão
  ChangeDecisionDialog.tsx    ← novo: formulário da nova resposta + aviso da volta
  CycleInfraPending.tsx       ← novo: pendências por spec
  CycleDependencyWarnings.tsx ← novo: Alert em Novo ciclo
  cyclePauseState.ts          ← novo: "pausing" | "paused" | null a partir do ciclo e dos cards
  cycleDecisionReturn.ts      ← novo: etapa de volta e etapas refeitas, para o diálogo
  cycleDecisionFilters.ts     ← pendingReviewOf (produto sem revisão)
  cycleCounters.ts            ← review = produto sem revisão
  cycleRefetch.ts             ← isCycleLive soma paused
  cardCycleMark.ts            ← mark.paused
  CycleBadge.tsx              ← "Ciclo pausado" quando mark.paused
(hooks)/useBoardCycleCrud.tsx ← pauseCycleMutation, resumeCycleMutation, reviewDecisionMutation
(validations)/changeDecisionSchema.ts ← novo
(pages)/[id]/cycles/[cycleId]/CycleDetailClient.tsx ← liga tudo
(pages)/[id]/cycles/new/NewCycleClient.tsx           ← avisos de dependência
```

### 5.2 Dados

Sem `queryKeys` novo: `queryKeys.boards.cycle(id, cycleId)` fica sob `queryKeys.boards.cycles(id)`
(`shared/lib/queryKeys.ts:47-50`), então o `refreshBoard` de `useBoardCycleCrud` já invalida o detalhe. As três
mutações chamam `apiClient.boardCycle.pause/resume/reviewDecision`, mostram toast do dicionário e erro por
`handleClientError(new FormattedError(...))`. O polling de 15 s (`cycleRefetch.ts`) continua enquanto o ciclo está
`paused`, para a troca de "Pausando" para "Pausado" aparecer sozinha.

### 5.3 Telas

Tela · Ciclo em andamento · estados: carregando (o `loading.tsx` e o skeleton do `Container` que já existem),
vazio (ciclo na fila: `EmptyState` já existente; sem decisões; sem pendências), erro (`loadError` do `Container`),
cheio.

- Cabeçalho (`CycleSummary`): para `operator`+, `running` mostra "Pausar" (`Button` ghost, ícone `PauseIcon`) e
  `paused` mostra "Retomar" (`PlayIcon`), ao lado de "Parar o ciclo". Sem diálogo: a ação é reversível e o toast
  diz o efeito. Abaixo do resumo, quando pausado: "Pausando: {count} etapas em andamento terminam e nenhuma outra
  começa." ou "Pausado por {login} em {date}."
- Selo de status: "Pausado", `warning`.
- Decisões (as duas abas): cada linha ganha a área de revisão.
  - Sem revisão, `operator`+: botões "Concordo" (outline, pequeno) e "Mudar" (ghost). `viewer`: nada.
  - "Concordo": linha "Você concordou" ou "{login} concordou" + botão "Mudar" continua disponível.
  - "Mudar" pendente: "Mudança de {login}: {answer}" em texto puro e o estado: "Volta para {stage} quando o ciclo
    terminar." / "Voltou para {stage} em {date}." / "Não aplicada: {apiErrors[applyCode]}" / "Não aplicada porque o
    ciclo foi parado. Use Mudar para aplicar agora."
  - Mudança aplicada: sem botões (a API recusa com `CYCLE_DECISION_ALREADY_APPLIED`).
- `ChangeDecisionDialog`: `Dialog` + `Form` com `HookFormTextarea` ("Nova resposta", `error` do schema), a decisão
  original em texto puro, e o aviso antes de confirmar: "Quando o ciclo terminar, {spec} volta para {stage}." (ou
  "volta para {stage} agora." com o ciclo já encerrado), "Etapas que rodam de novo: {stages}." quando o card já
  passou dessa etapa, e "Outra mudança já leva {spec} de volta para {stage}, que vem antes." quando há mudança
  pendente mais cedo. As etapas vêm de `board.config.stages` (`stageColumnName`).
- Pendências de infraestrutura (`CycleInfraPending`): seção abaixo do Andamento, agrupada por spec (título do item),
  cada pendência com a etapa; vazio: "Nenhuma pendência de infraestrutura anotada." Texto do agente em texto puro,
  como `CycleDecisions` já faz.
- Contador e aba "Para revisar": decisões de produto ainda sem revisão. A lista continua mostrando todas as de
  produto, com a revisão de cada uma.

Tela · Novo ciclo · estados: os mesmos de hoje, mais o aviso.

- Abaixo do `CycleSpecPicker`, quando `cycleDependencyWarnings` devolve algo: `Alert` com título "Dependências fora
  da main" e uma linha por aviso. Não bloqueia o envio.

Tela · Quadro: o selo do ciclo no card (`CycleBadge`) diz "Ciclo pausado" quando o ciclo do card está `paused`
(`cardCycleMark` recebe os ciclos pausados a partir da lista que o `BoardClient` já carrega, `BoardClient.tsx:455`).

Componentes do `@repo/design-system` reutilizados: `Button`, `Badge`, `Dialog`, `Form`, `HookFormTextarea`, `Alert`,
`Tabs`; de `apps/app/shared/components/ui`: `EmptyState`, `Container`. A direção visual é a da
[`design-overhaul`](../../design-overhaul/spec.md): nada de cor, fonte ou acento novos. Não houve busca de
referência visual na Uizze (MCP não disponível nesta execução).

Motion: só o que os componentes já fazem (`Dialog`, transição do `Badge`). A troca Pausar/Retomar é troca de
botão, sem animação nova.

### 5.4 Formulário

`changeDecisionSchema.ts`: `z.object({ answer: z.string().trim().min(1, copy.required).max(MAX_DECISION_ANSWER, copy.max) })`,
mensagens do dicionário. Duplo clique: o botão de confirmar usa `loading` da mutação; a API é idempotente para o
mesmo veredito.

## 6. i18n (pt-br)

`packages/internationalization/translations/apps/app/pages/common/boards.ts`, bloco `cycles` (a copy diz "tarefa",
como o bloco existente):

```ts
status: { /* ... */ paused: "Pausado" },
detail: {
    pause: {
        button: "Pausar",
        resume: "Retomar",
        pausing: "Pausando: {count} etapas em andamento terminam e nenhuma outra começa.",
        pausingOne: "Pausando: a etapa em andamento termina e nenhuma outra começa.",
        pausedBy: "Pausado por {login} em {date}.",
        done: "Ciclo pausado. O que está rodando termina e nada novo começa.",
        resumed: "Ciclo retomado.",
    },
    decisions: {
        /* ... */
        review: {
            agree: "Concordo",
            change: "Mudar",
            agreedByYou: "Você concordou.",
            agreedBy: "{login} concordou.",
            changedBy: "Mudança de {login}:",
            pending: "Volta para {stage} quando o ciclo terminar.",
            applied: "Voltou para {stage} em {date}.",
            notApplied: "Não aplicada: {reason}",
            notAppliedStopped: "Não aplicada porque o ciclo foi parado. Use Mudar para aplicar agora.",
            agreedToast: "Decisão confirmada.",
            changedToast: "Mudança registrada.",
        },
    },
    changeDecision: {
        title: "Mudar a decisão",
        original: "Decisão do agente",
        answerLabel: "Nova resposta",
        answerPlaceholder: "O que o agente deve fazer no lugar",
        returnLater: "Quando o ciclo terminar, {spec} volta para {stage}.",
        returnNow: "{spec} volta para {stage} agora.",
        redo: "Etapas que rodam de novo: {stages}.",
        earlier: "Outra mudança já leva {spec} de volta para {stage}, que vem antes.",
        cancel: "Cancelar",
        confirm: "Mudar decisão",
        validation: { required: "Escreva a nova resposta.", max: "Use no máximo {max} caracteres." },
    },
    infra: {
        title: "Pendências de infraestrutura",
        description: "O que os agentes anotaram como trabalho fora do código: variável de ambiente, credencial, regra a publicar.",
        empty: "Nenhuma pendência de infraestrutura anotada.",
        where: "{stage}",
    },
},
new: {
    /* ... */
    dependencies: {
        title: "Dependências fora da main",
        same_cycle: "{spec} depende de {dependency}, que está neste ciclo. A branch de {spec} sai da main sem o código de {dependency}.",
        not_delivered: "{spec} depende de {dependency}, que ainda não está na main.",
        unknown: "{spec} depende de {dependency}, que não está no board.",
    },
},
```

Selo do card (bloco do card, ao lado de `cycleBadge`/`cycleBadgePending`): `cycleBadgePaused: "Ciclo pausado"`.

`apiErrors` (`translations/packages/shared/utils.ts`, junto dos `CYCLE_*`):

```ts
CYCLE_NOT_STARTED: "Este ciclo ainda está na fila.",
CYCLE_DECISION_NOT_FOUND: "Decisão não encontrada neste ciclo.",
CYCLE_DECISION_ALREADY_APPLIED: "A mudança desta decisão já foi aplicada.",
CYCLE_DECISION_STAGE_NOT_FOUND: "A etapa desta decisão não existe mais no board.",
CYCLE_DECISION_CARD_DONE: "A tarefa já está em Concluídas.",
```

`apiErrorCodesTranslated.test.ts` cobra os cinco.

## 7. Autorização e segurança

- As três rotas exigem `operator`+ no papel efetivo; `viewer` recebe 403 e a UI esconde os botões
  (`canTriggerStages`), sem depender da UI.
- Escopo: o ciclo é conferido no board da rota (`findInBoard`/transação), e a decisão tem de pertencer a um evento
  com o mesmo `boardId` e `cycleId`. Um `eventId` de outro board responde 404.
- A nova resposta e as pendências são dados do agente ou da pessoa: a UI mostra em texto puro (sem markdown nem
  HTML). A resposta chega ao agente como `answer`, um dado; a regra 16 do `CLAUDE.md` continua valendo e o texto
  da regra do modo board diz isso (7.1).
- `infraPending` tem teto de 10 itens de 300 caracteres, validado pelo schema do contrato na borda do agente.
- Nenhum segredo novo.

### 7.1 Regra do modo board e kit

O agente precisa saber de duas coisas. Texto a somar na §2.1 de `.claude/rules/board-mode.md` e da cópia
`kit/.claude/rules/board-mode.md` (hoje idênticas):

- Pendência de infraestrutura (variável de ambiente, credencial, bucket, regra a publicar) vai também em
  `complete_stage.infraPending`, uma por item, até 10.
- Uma resposta em `get_card.answers` cujo `questionEventId` aponta para um relatório é a revisão de uma decisão
  tomada num ciclo: siga a nova resposta no lugar da decisão original.

`docs/board/CONTRACT.md`: `infraPending?` na linha do `complete_stage` (`:83`) e a frase sobre a revisão de decisão
na linha do `get_card` (`:102`).

## 8. Testes

| Nível | Arquivo | O que prova |
|-------|---------|-------------|
| Unit (contrato) | `packages/kanban-contract/__tests__/cycle.test.ts` | `advanceCycle` pausado: registra, não começa item, fecha `finished` sem nada aberto, `failed` + `stop` ainda para; `holdsCycleLock` com item `running` em ciclo `stopped`; `isCycleActive("paused")`; `cycleReturnStageKey`; `cycleDependencyWarnings` (feita, mesmo ciclo, não feita, sem card, duplicada, a própria) ; `reviewCycleDecisionInputSchema` (sem `answer` em `change`, índice 20, texto vazio) |
| Unit (contrato) | `packages/kanban-contract/__tests__/agentContract.test.ts` | `infraPending`: 10 aceitos, 11 recusados, 301 caracteres recusado, ausente aceito |
| Unit (API) | `apps/api/__tests__/orchestratorDecide.test.ts` | `planCompletion` com ciclo `paused` enfileira a próxima etapa (não `halted`), pula a aprovação e respeita o `until`; `pickPromotions({ heldCycleId })` segura só as runs daquele ciclo e conta as `running` dele no WIP |
| Unit (API) | `apps/api/__tests__/cycleMapper.test.ts` | `paused`, `pausedAt`, `pausedBy` lidos; DTO com `pausedByLogin` |
| Unit (API) | `apps/api/__tests__/cycleDetail.test.ts` (novo) | `index`, `review` e `infraPending` em `toCycleDetail` |
| Unit (API) | `apps/api/__tests__/cycleDecisions.test.ts` (novo, `vi.mock` dos repositórios e do `triggerStage`) | volta para a etapa mais cedo; um `answer` por relatório com o texto certo; `by` = último a revisar; card em Concluídas grava `CYCLE_DECISION_CARD_DONE`; recusa do disparo devolve a pendente com o `code`; parada por pessoa não aplica, a não ser com `includeStopped` |
| Rota (API) | `apps/api/__tests__/boardCyclesRoutes.test.ts` | pause/resume: 200, idempotência, `CYCLE_NOT_STARTED`, `CYCLE_NOT_ACTIVE`, 403 de `viewer`; decisions: 400, 404 de evento de outro ciclo, 409 aplicada, 422 sem etapa, aplicação na hora com ciclo encerrado; `startItem` com `CARD_RUN_ACTIVE` fecha o item `skipped` |
| Unit (API) | `apps/api/__tests__/cardSync.test.ts`, `specDraft.test.ts` | `spec.dependsOn` gravado pela sincronização e pela aprovação do rascunho |
| Unit (API) | `apps/api/__tests__/agentToolsRoutes.test.ts` | `complete_stage` com `infraPending` grava no `report` |
| Emulador | `apps/api/__tests__/orchestratorRuns.emulator.test.ts` | (1) ciclo pausado: a próxima etapa fica `queued` pela transação real de `promote` lendo `board.pausedCycleId`, e retomar a promove; (2) ajuste do caso existente de `onFailure: stop` com `concurrency: 2`: o ciclo da fila só começa depois que a spec viva fecha. O unitário não prova a leitura do board dentro da transação nem a trava `runningCycleId` sob as transações reais. |
| Componente (app) | `apps/app/__tests__/cycleDetailClient.test.tsx` | Pausar só em `running`, Retomar só em `paused`, nada para `viewer`; linha "Pausando"/"Pausado" |
| Componente (app) | `apps/app/__tests__/cycleDecisionReview.test.tsx` (novo) | botões por papel; estados pendente/aplicada/não aplicada/parado; diálogo com a etapa de volta e as refeitas; validação do campo |
| Componente (app) | `apps/app/__tests__/newCycleClient.test.tsx` | aviso aparece e some ao desmarcar; envio não bloqueado |
| Hook (app) | `apps/app/__tests__/useBoardCycleCrud.test.tsx` | três mutações chamam o SDK e invalidam `cycles(boardId)` |
| Unit (app) | `apps/app/__tests__/cardCycleMark.test.ts`, `cyclePauseState.test.ts` (novo) | selo pausado; derivação "pausing"/"paused" |

## 9. O que o `/test` vai percorrer

Ambiente: `pnpm emulators` + `pnpm seed` + `pnpm dev`, executor de teste. Temas claro e escuro; viewports desktop
e 390 px.

1. Pausar com etapa rodando: criar ciclo de 2 specs, `concurrency: 1`; com a primeira em Análise, clicar Pausar.
   Ver "Pausando", depois "Pausado" quando a etapa acaba; o card fica na próxima coluna com selo "Ciclo pausado" e
   a run na fila; a segunda spec não começa. Retomar: a etapa começa e o ciclo segue.
2. Parar um ciclo pausado: as specs pendentes ficam `skipped`, a run segurada é parada.
3. Concordo e Mudar: com um ciclo que gravou decisões (o executor de teste grava `decisions` no relatório; se não
   gravar, semear um evento `report` com decisões), concordar numa, mudar outra. Conferir o aviso do diálogo,
   o estado "Volta para … quando o ciclo terminar" e, ao fim do ciclo, o card de volta à etapa com o evento
   "respondeu" na linha do tempo.
4. Mudar com o ciclo já encerrado: a volta é imediata.
5. Pendências de infraestrutura: semear `infraPending` num `report` (ou executor de teste) e ver a seção agrupada
   por spec; ciclo sem pendência mostra o vazio.
6. Novo ciclo com dependência: aprovar um rascunho do board com `depends_on` numa spec ainda não `done`, escolher no
   Novo ciclo e ver o aviso; escolher as duas e ver o texto de mesmo ciclo.
7. `viewer`: vê o estado de pausa e as revisões, não vê os botões; a API devolve 403 nas três rotas.

## 10. Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **Pausar termina a etapa atual e não dispara a seguinte**
  Com o ciclo `running`, Pausar grava `paused` e a etapa em andamento termina normalmente. A etapa seguinte do card
  nasce como run na fila e não começa enquanto o ciclo estiver pausado, mesmo com vaga na coluna; nenhum item
  pendente começa. Uma retentativa ou espera de limite de uso de um card do ciclo também fica na fila.

- [ ] **Estado de pausa visível**
  O selo do ciclo mostra "Pausado". Enquanto um card do ciclo tem etapa rodando, a tela diz "Pausando" com quantas
  etapas faltam terminar; sem nenhuma rodando, diz "Pausado por {login} em {data}". No quadro, o card com etapa
  segurada mostra o selo "Ciclo pausado".

- [ ] **Retomar continua de onde parou**
  Retomar volta o ciclo a `running`, solta as runs seguradas respeitando o WIP de cada coluna e começa os itens
  pendentes até a concorrência do ciclo. Retomar com o board pausado deixa as runs na fila até o board voltar.

- [ ] **Pausa e retomada idempotentes, com recusa clara**
  Pausar um ciclo já pausado e retomar um que está rodando respondem 200 sem mudar nada. Pausar um ciclo na fila
  responde 409 `CYCLE_NOT_STARTED`; pausar ou retomar um ciclo concluído ou parado responde 409 `CYCLE_NOT_ACTIVE`.
  Duplo clique não grava duas vezes nem dá erro.

- [ ] **Parar e concluir com o ciclo pausado**
  Parar um ciclo pausado funciona como hoje: as etapas vivas e as seguradas são paradas e os pendentes ficam
  `skipped`. Um ciclo pausado cujo último item fecha termina `finished`, e a pausa some do board no mesmo passo.

- [ ] **Um ciclo pausado segura a fila de ciclos**
  Com um ciclo pausado, um ciclo novo entra na fila e só começa quando o pausado terminar ou for parado. Dois ciclos
  nunca ficam `running` ao mesmo tempo.

- [ ] **`onFailure: stop` espera a spec viva**
  Com duas specs ao mesmo tempo e uma falhando, o ciclo fica `stopped` com "Parou porque uma tarefa falhou", a
  outra termina a etapa atual sem abrir outra, e o próximo ciclo da fila só começa depois disso.

- [ ] **Concordo persistido**
  "Concordo" numa decisão grava a revisão no evento da decisão, com quem e quando, e a linha passa a dizer quem
  concordou. A revisão sobrevive a recarregar a página e aparece para os outros membros. Concordar não dispara nada.

- [ ] **Mudar mostra até onde a spec volta antes de confirmar**
  O diálogo de "Mudar" mostra a decisão original, pede a nova resposta (vazia ou acima de 1000 caracteres é
  recusada no formulário e com 400 `VALIDATION_FAILED` na API) e diz para qual etapa a spec volta e quais etapas
  rodam de novo. Se outra mudança pendente da mesma spec volta para uma etapa anterior, o diálogo avisa.

- [ ] **Mudar aplica quando o ciclo termina**
  Com o ciclo rodando ou pausado, a mudança fica pendente ("Volta para {etapa} quando o ciclo terminar"). Quando o
  ciclo termina, cada card com mudança volta para a etapa mais cedo entre as suas mudanças, com um evento de
  resposta na linha do tempo que o agente recebe em `get_card.answers`, e a linha passa a "Voltou para {etapa} em
  {data}". Com o ciclo já encerrado, "Mudar" aplica na hora.

- [ ] **Mudança que não dá para aplicar**
  Se o card já está em Concluídas, tem etapa rodando ou o disparo é recusado, a mudança fica "Não aplicada" com o
  motivo traduzido do `error.code` (`CYCLE_DECISION_CARD_DONE`, `CARD_RUN_ACTIVE`, …) e "Mudar" continua disponível.
  Mudanças registradas antes de uma parada manual não disparam nada e mostram "Não aplicada porque o ciclo foi
  parado"; "Mudar" de novo aplica na hora.

- [ ] **Revisão com recusas da API**
  Revisar decisão de evento de outro ciclo ou board, ou índice inexistente, responde 404 `CYCLE_DECISION_NOT_FOUND`.
  Revisar uma decisão já aplicada responde 409 `CYCLE_DECISION_ALREADY_APPLIED`. "Mudar" numa decisão cuja etapa
  saiu do `board.yml` responde 422 `CYCLE_DECISION_STAGE_NOT_FOUND`.

- [ ] **"Para revisar" conta o que falta revisar**
  O contador e a aba "Para revisar" contam as decisões de produto ainda sem "Concordo" nem "Mudar"; a lista mostra
  todas as de produto com a revisão de cada uma. Ciclo sem decisões mostra o vazio de hoje.

- [ ] **Pendências de infraestrutura por spec**
  O `complete_stage` aceita `infraPending` com até 10 textos de até 300 caracteres (acima disso, 400
  `VALIDATION_FAILED`) e grava no relatório. A tela do ciclo lista as pendências agrupadas por spec, com a etapa, em
  texto puro; sem nenhuma, mostra "Nenhuma pendência de infraestrutura anotada". Relatório sem o campo continua
  aceito.

- [ ] **Aviso de dependência em Novo ciclo**
  Ao escolher uma spec cujo `depends_on` aponta para uma spec que não está `done` na base, Novo ciclo mostra o aviso
  com os dois nomes; se a dependência também foi escolhida, o texto diz que estão no mesmo ciclo; se não há card
  para ela, diz que não está no board. O aviso não impede iniciar o ciclo e some ao desmarcar a spec.

- [ ] **Card pendente disparado à mão não derruba o ciclo**
  Se alguém dispara à mão o card de um item ainda pendente, quando chega a vez dele o item fecha `skipped` com o
  `code` e o ciclo segue, mesmo com `onFailure: stop`.

- [ ] **Papel mínimo espelhado na API**
  Pausar, retomar, concordar e mudar exigem `operator` ou acima no papel efetivo. Um `viewer` vê o estado de pausa e
  as revisões, não vê os botões, e recebe 403 nas três rotas.

- [ ] **Telas em claro, escuro e celular**
  Ciclo em andamento (pausado, pausando, com revisões e pendências) e Novo ciclo (com aviso) ficam legíveis em tema
  claro e escuro e a 390 px, sem texto cortado nem botão fora da tela; todo texto vem do dicionário.

## 11. Ordem de implementação e commits

| # | Commit | Arquivos |
|---|--------|----------|
| 1 | `feat(kanban-contract): add the paused cycle state` | `cycle.ts` (status, `isCycleDriving`, `holdsCycleLock`, `advanceCycle`) + `cycle.test.ts` |
| 2 | `feat(kanban-contract): add decision reviews and infra pending to the agent contract` | `cycle.ts` (schema, `cycleReturnStageKey`), `agentContract.ts` + testes |
| 3 | `feat(kanban-contract): warn about cycle specs that depend on undelivered ones` | `cycle.ts` (`cycleDependencyWarnings`) + teste |
| 4 | `feat(sdk): add cycle pause, resume and decision review` | tipos e `boardCycle/action.ts` |
| 5 | `feat(api): pause and resume a cycle, holding its queued runs` | mapper, repositório, `decide.ts`, `promote`, `pumpBoard`, rotas pause/resume + testes + emulador (1) |
| 6 | `fix(api): keep the cycle lock until the last running item settles` | `holdsCycleLock` no repositório e em `advance`, `reconcileCycle`, `startItem` → `skipped` + testes + emulador (2) |
| 7 | `feat(api): review cycle decisions and send changed specs back` | `card-event` mapper/repositório, `cycle-decisions.ts`, rota decisions, `cycle-detail.ts` + testes |
| 8 | `feat(api): store infra pending and spec dependencies` | `card-events.ts`, `card.mapper.ts`, `card-sync.ts`, `spec-draft.ts` + testes |
| 9 | `feat(app): pause and resume a cycle` | `CycleSummary`, `CycleStatusBadge`, `cyclePauseState`, `cycleRefetch`, `cardCycleMark`, `CycleBadge`, hook + testes |
| 10 | `feat(app): review cycle decisions` | `CycleDecisions`, `CycleDecisionReview`, `ChangeDecisionDialog`, schema, filtros, contadores + testes |
| 11 | `feat(app): show infra pending and dependency warnings` | `CycleInfraPending`, `CycleDependencyWarnings`, `NewCycleClient` + testes |
| 12 | `feat(internationalization): add cycle controls copy` | `boards.ts`, `utils.ts` |
| 13 | `docs(board): document cycle pause, decision reviews and infra pending` | `docs/board/CONTRACT.md` |
| 14 | `chore(claude): send infra pending and read decision revisions in board mode` | `.claude/rules/board-mode.md`, `kit/.claude/rules/board-mode.md` |
| 15 | `docs(features): cycle-controls` | `docs/features/cycle-controls/` |

Sem env nova, sem índice novo, sem mudança em `firestore.rules`.

## 12. Decisões tomadas sem você

| # | Decisão | Regra |
|---|---------|-------|
| 1 | Pausa é um status gravado (`paused`); "Pausando" é derivado na tela de card com etapa rodando, sem segundo status | `least_impact` |
| 2 | A etapa seguinte nasce como run na fila e quem segura é a promoção, lendo `board.pausedCycleId` na transação de `promote`, como a pausa do board | `repo_pattern` |
| 3 | Ciclo pausado segura a trava do board; ciclo novo vai para a fila | `least_impact` |
| 4 | Parar com o ciclo pausado é permitido; concluir pausado acontece sozinho quando o último item fecha | `least_impact` |
| 5 | `onFailure: stop`: o próximo ciclo espera a spec viva terminar a etapa (`holdsCycleLock`) | `spec` |
| 6 | "Mudar" com o ciclo rodando aplica no fim; com o ciclo já encerrado, na hora | `spec` |
| 7 | A spec volta para a etapa do relatório que trouxe a decisão; com várias mudanças, para a mais cedo | `least_impact` |
| 8 | A nova resposta chega ao agente como evento `answer` com `questionEventId` do relatório, sem mudar o formato do `get_card` | `repo_pattern` |
| 9 | A revisão fica no próprio evento `report` (`decisionReviews`) | `least_impact` |
| 10 | O disparo da volta usa `trigger: "answer"` e a pessoa que fez a última mudança | `repo_pattern` |
| 11 | Pausar, retomar e revisar exigem `operator`+ (capacidade `trigger`), como Parar | `repo_pattern` |
| 12 | Pendências de infraestrutura entram como `complete_stage.infraPending` opcional; a regra do modo board e o kit pedem o campo | `least_impact` |
| 13 | `depends_on` passa a ficar no card (`spec.dependsOn`) e o aviso é calculado no app por função do contrato | `repo_pattern` |
| 14 | Item pendente cujo card alguém disparou fecha `skipped`, não `failed` | `least_impact` |
| 15 | Pausar e retomar sem diálogo de confirmação (ação reversível; o toast diz o efeito) | `least_impact` |

## 13. Riscos

- "Mudar" depois de várias etapas refaz trabalho já revisado; o diálogo mostra as etapas refeitas antes de
  confirmar.
- Limite de 200 eventos por ciclo (`MAX_CYCLE_EVENTS`): um ciclo grande pode perder decisões e pendências antigas na
  tela e na aplicação das mudanças. Herdado; não muda aqui.
- A resposta escrita antes do disparo fica na linha do tempo mesmo se o disparo for recusado depois das checagens;
  ela vale para a próxima execução manual.
- Cards existentes ganham `dependsOn` só na próxima sincronização; rascunhos aprovados antes desta entrega nunca.
- Repositório importado sem a regra nova do kit não manda `infraPending` nem sabe tratar a resposta a uma decisão
  como revisão; o primeiro caso só esvazia a seção, o segundo deixa o agente ler a resposta como resposta comum.
- Corrida entre Pausar e uma promoção em curso: coberta pela leitura do board dentro da transação de `promote`; o
  caso de emulador (1) mede.

## 14. Perguntas em aberto

Produto, escopo ou nome visível (o plano aplica a recomendação até haver resposta):

1. Mudanças registradas antes de uma parada manual: o que acontece com elas?
   - (a) Não disparam; ficam "Não aplicada porque o ciclo foi parado" e "Mudar" de novo aplica na hora. **Recomendada.**
   - (b) Aplicam ao parar, como no fim normal.
   - (c) São descartadas ao parar.
2. O que conta em "Para revisar" (contador e aba)?
   - (a) Só as decisões de produto ainda sem "Concordo" nem "Mudar". **Recomendada.**
   - (b) Todas as decisões de produto, como hoje.
3. Rótulo do botão de pausa:
   - (a) "Pausar", com o efeito dito no toast e na linha de estado. **Recomendada.**
   - (b) "Pausar depois da etapa atual".

Técnicas, já aplicadas (seção 12): nenhuma depende de resposta.

## Referências não lidas

- [Ciclo em andamento](https://claude.ai/artifact/HmEgc6dwaEXChE9y3ftSEt#artboard-CycleRun) e
  [Novo ciclo](https://claude.ai/artifact/HmEgc6dwaEXChE9y3ftSEt#artboard-CycleStart): artifacts do claude.ai, sem
  acesso nesta execução. A tela foi desenhada sobre os componentes atuais e sobre o mapa de
  [`docs/board/SCREENS.md`](../../../board/SCREENS.md) (§7). Se o artifact posicionar os botões ou as pendências em
  outro lugar, ajuste no `/develop` sem mudar o contrato.
