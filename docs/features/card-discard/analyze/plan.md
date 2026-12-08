# Plano: Descartados, a saída do fluxo que deixa o card voltar

- Spec: [`specs/features/card-discard.md`](../../../../specs/features/card-discard.md) (aprovada no board; o corte de MVP e o "Fora do corte" dela valem como estão)
- Branch: `feat/card-discard`
- Execução: modo board dentro de um ciclo. Não houve perguntas; as decisões estão na seção 12.

## 1. Contexto

Hoje um card só sai do fluxo arrastado para Concluído. A desistência fica igual à entrega, a ideia
reprovada na Triagem do idea-lab fica parada esperando uma aprovação que ninguém vai dar, e não há
caminho de volta quando a regra que matou a ideia muda.

A feature cria a raia `discarded` (coluna **Descartados**, recolhida, depois de Concluído) e três
caminhos até ela:

1. **O agente descarta**: `complete_stage` com `outcome: "discarded"`, motivo na primeira linha do
   `summary`, só se o `board.yml` tiver `discard.byAgent: true`.
2. **A pessoa descarta**: "Descartar" no menu do card (Tarefas ou etapa, sem run ativa, sem PR aberta),
   com motivo obrigatório de até 300 caracteres.
3. **Descarte com registro**: com `discard.via: <stageKey>`, qualquer descarte dispara antes essa etapa
   com o gatilho `discard`. Se ela tem `pullRequest`, o card espera o merge ali; o merge leva a
   Descartados (com registro) e a PR fechada sem merge também leva, sem registro, com evento dizendo isso.

"Reabrir" devolve o card à etapa de onde saiu, parado (alternativa: Tarefas), com branch e artefatos
intactos e retrabalho e tentativas zerados.

### Fora de escopo (da spec, não re-litigado)

Apagar a branch; descarte em lote; filtro por motivo; números de descarte por período (a `flow-metrics`
lê os eventos depois); descartar card de Concluído; `discard.byAgent` por etapa; merge automático da PR de
registro; a regra de ordem da `sequential-flow`.

### Corte de MVP deste plano

Tudo o que a spec lista no corte, numa fatia só, porque as partes dependem do mesmo campo (`card.discard`)
e da mesma raia. O que fica de fora por escolha técnica: registro do descarte no log de atividade do board
(`boardActivity`), notificação própria de descarte (a notificação `card_moved` existente cobre) e
persistência do estado aberto/recolhido da coluna.

### Apps e pacotes impactados

`packages/kanban-contract` · `packages/sdk` · `apps/api` · `apps/app` · `packages/internationalization` ·
`kit/` · `docs/board/`. O `apps/runner` não interpreta `outcome` nem raia: ele só ecoa o `outcome` no log
(`apps/runner/src/activity.ts:31-32`) e manda `failed` quando fecha a etapa sozinho
(`apps/runner/src/run-job.ts:757-771`). Nenhuma mudança no runner.

### Papel no board

Descartar e reabrir exigem a capability `trigger` (`canTriggerStages`, operator para cima,
`packages/kanban-contract/src/roles.ts:47`), a mesma da rota `runs` (`apps/api/app/(routes)/boards/[id]/cards/[slug]/runs/route.ts:27-28`).
Viewer vê a coluna, o motivo e a faixa, mas não vê as ações; a API recusa com o guard.

## 2. Mapa do que existe (evidência)

| Assunto | Onde está hoje |
|---|---|
| Raias | `packages/kanban-contract/src/boardLanes.ts:4` `CARD_LANES = ["drafts","tasks","stage","done"]` |
| Outcomes | `packages/kanban-contract/src/cardState.ts:12-17` `STAGE_OUTCOMES`; `resolveTransition` em `:75-130` |
| Único chamador de `resolveTransition` na API | `planCompletion` em `apps/api/(shared)/lib/orchestrator/decide.ts:653-766`; `stageKey === null` vira `lane: "done"` em `:725-740` |
| Escrita do resultado no card | `applyCompletion` em `apps/api/(shared)/repositories/run.repository.ts:796-893` (espalha `planned.card` no update, limpa `cycleId` quando `cycleItem !== null`) |
| Disparo de etapa | `triggerStage` em `apps/api/(shared)/lib/orchestrator/orchestrator.ts:95-147`; `planTrigger` em `decide.ts:179-244`; `decideTrigger` em `decide.ts:82-119` |
| Gatilhos | `RUN_TRIGGERS` em `packages/kanban-contract/src/run.ts:42-56` |
| `complete_stage` | schema em `packages/kanban-contract/src/agentContract.ts:107-121`; handler em `apps/api/(shared)/lib/agent-contract/agent-tools.ts:65-93` |
| Falha retentável | `isRetryableFailure` em `packages/kanban-contract/src/run.ts:71`; `"agent"` está entre os motivos retentáveis (`:60-66`) |
| `get_card` | tipo `AgentCardView` em `packages/kanban-contract/src/agentResults.ts:78-125` (sem `trigger`); montado em `apps/api/(shared)/lib/agent-contract/agent-card-view.ts:236-331` |
| Mover card | `decideCardMove` em `apps/api/(shared)/lib/card-move.ts:14-40`; rota `.../cards/[slug]/move/route.ts`; `cardRepository.move` em `card.repository.ts:370-408` |
| Descarte de rascunho | `.../cards/[slug]/spec/discard/route.ts` (sem motivo, soft delete) |
| Motivo de descarte | `DISCARD_REASON_MAX = 300` e `discardProposalSchema` em `packages/kanban-contract/src/discovery.ts:62,123-125` |
| Fechamento de PR | `resolvePullRequestClosure` em `packages/kanban-contract/src/pullRequest.ts:300-325` (merged → done, closed → tasks); aplicado por `settlePullRequest` em `orchestrator.ts:437-459`; webhook, sync e botão de merge passam por `recordPullRequestClosed` (`pull-request/pull-request-closure.ts:13-46`) |
| Uma etapa de PR, e ela é a última | `refinePullRequestStage` em `packages/kanban-contract/src/boardConfig.ts:111-140` |
| Ciclo | `onCycleItemSettled` em `apps/api/(shared)/lib/orchestrator/cycle.ts:320-342`; `advanceCycle` trata `stopped` como saída que não para o ciclo (`packages/kanban-contract/src/cycle.ts:170-176`); `planTrigger` tira o card do ciclo quando o gatilho não é `cycle` (`decide.ts:210-212`) |
| Sync do backlog | `backlogPlacement` em `boardLanes.ts:67-91` só mexe em `null`, `tasks` e `done`; chamado por `planSpecCard` em `apps/api/(shared)/lib/card-sync.ts:519-527` |
| Mapper do card | `apps/api/(shared)/mappers/card.mapper.ts`: `PERSISTED_KEYS` `:94-121`, `asLane` `:134-135` (raia desconhecida vira `tasks`), `keepsStageKey` `:519` |
| Eventos do card | `CARD_EVENT_TYPES` e `CARD_ACTIONS` em `packages/kanban-contract/src/cardEvent.ts:6-25`; DTO em `packages/sdk/src/types/board/cardEvent.ts:46-83`; mapper em `apps/api/(shared)/mappers/card-event.mapper.ts:147-164,266-322` |
| Texto que o board escreve na linha do tempo | `appendBoardUpdate` e `pullRequestEventText` em `apps/api/(shared)/lib/pull-request/pull-request-events.ts` |
| Rodar de novo | `cardRunActions`/`canRunAgain` em `packages/kanban-contract/src/run.ts:365-396`: card `idle` só mostra o botão sem `lastRun` ou com `lastRun` parado |
| Colunas na tela | `groupCardsByColumn` em `apps/app/.../boards/(components)/groupCardsByColumn.ts:55-125` (assume Concluído como última coluna em `:103`); `moveTargetOf` `:142-154` |
| Coluna só da tela (precedente) | "Não prontas": `NotReadyColumn` em `groupCardsByColumn.ts:17` |
| Diálogo com motivo (precedente) | `DiscardProposalDialog.tsx:37-125` + `(validations)/discardProposalSchema.ts:10-25` |
| Índice Firestore | `firestore.indexes.json:106` já tem `card (boardId ASC, lane ASC, movedAt DESC)`; a lista do board lê todos os cards (`cards/route.ts:55`, `listByBoard`) |

Records exaustivos que deixam de compilar ao somar a raia, o outcome ou os tipos de evento:
`LANE_RANK` (`apps/api/(shared)/lib/card-order.ts:10-15`), `SUMMARY` (`apps/api/(shared)/lib/orchestrator/fake-executor.ts:87-92`),
`OUTCOME_VARIANT`/`OUTCOME_DOT` (`apps/app/.../boards/(components)/CardEventItem.tsx:43-61`), `hintOf`
(`BoardColumn.tsx:76-84`), `toLane` (`packages/sdk/src/types/notification/notification.ts:41`), as cópias
`outcome`/`outcomes`/`types` do dicionário (`boards.ts:1194-1199`, `:1284-1292`, `:1316-1321`).

Condições que **caem em silêncio** no caminho errado (sem erro de compilação) e precisam de caso explícito:
`groupCardsByColumn.ts:81-99,146,161`, `boardColumnTitle.ts:19-28`, `emptyHintOf.ts:11-19`,
`columnColor.ts:28-38`, `boardSearchItems.ts:46-70`, `BoardListView.tsx:81,104,133-135,250,284`,
`BoardCardItem.tsx:56-131`, `BoardClient.tsx:120-123`, `CardDetailClient.tsx:214,434,520,538`,
`groupCardEvents.ts:19,32`, `CardTimeline.tsx:47-73`, `CardEventItem.tsx:63-120,231-270`
(o `default` do corpo assume evento de artefato), `card-event.mapper.ts:147-164` (`asType` desconhecido
vira `update`).

Condições que já tratam a raia nova certo e ganham só teste: `backlogPlacement` (devolve `null`),
`cycleCandidates.ts:7` e `cycle.ts:53-59` (só Tarefas), "Não prontas" (`groupCardsByColumn.ts:73-75`, só
Tarefas), `listDoneSince` (`card.repository.ts:244`, só `done`, então descartado não conta como entregue),
`flowMetrics.tallyRun` (`flowMetrics.ts:204-221`, conta só `success` e `failed`).

## 3. Dados (Firestore)

Coleção existente `card`. Campo novo no documento:

| Campo | Tipo | Default | `null`? | Por quê |
|---|---|---|---|---|
| `discard` | objeto (abaixo) | ausente | sim | Guarda o descarte: motivo, etapa de origem, autor, data, se ainda espera a etapa de registro e se o registro entrou. Ausente em todo documento antigo; o mapper devolve `null`. |

```ts
// packages/kanban-contract/src/cardDiscard.ts
export type CardDiscardBy =
    | { kind: "agent"; runId: string; stageKey: string }
    | { kind: "person"; userId: string; login: string };

export type CardDiscard = {
    reason: string;               // até DISCARD_REASON_MAX (300)
    /** A etapa de onde o card saiu; `null` quando saiu de Tarefas. Reabrir volta para ela. */
    stageKey: string | null;
    by: CardDiscardBy;
    at: string;                   // ISO no DTO, Timestamp no documento
    /** O card ainda está na etapa de `discard.via`, esperando ela terminar ou a PR fechar. */
    pending: boolean;
    /** `true` quando a etapa de registro terminou ou a PR dela foi mergeada; `false` quando a PR fechou sem merge; `null` sem `discard.via`. */
    recorded: boolean | null;
};
```

Na raia `discarded` o card grava `stageKey: null`, `state: "idle"`, `cycleId: null`, `pendingAsk: null`,
`doneBySync: false`. O mapper já descarta `stageKey` fora de `stage`/`drafts` (`card.mapper.ts:519`), então
a etapa de origem vive só em `discard.stageKey`. Enquanto o descarte espera a etapa de registro
("descartando"), o card continua `lane: "stage"` na etapa de `discard.via`, com `discard.pending: true`.

Eventos novos na coleção `cardEvent`: tipos `discarded` (`reason`, `via: string | null`) e `reopened`
(`target: "stage" | "tasks"`).

Consultas: nenhuma nova. A coluna agrupa no cliente a lista completa que o board já carrega. O índice
`(boardId, lane, movedAt)` que a spec menciona já existe (`firestore.indexes.json:106`). **Sem índice novo,
sem regra nova** (as `firestore.rules` não expõem `card` ao cliente). Sem backfill: documento sem `discard`
é card que nunca foi descartado.

## 4. Contrato `@repo/kanban-contract`

| Arquivo | Mudança |
|---|---|
| `boardLanes.ts` | `CARD_LANES` ganha `"discarded"`. `boardColumns` **não** muda: a coluna é da tela, como "Não prontas" (decisão D6). `backlogPlacement` não muda; ganha teste para `lane: "discarded"`. |
| `cardState.ts` | `STAGE_OUTCOMES` ganha `"discarded"`. `TransitionInput.discarding?: boolean`. Retorno passa a `TransitionResult = CardPosition & { discard?: "pending" \| "final" }`. Regras na seção 10.1. |
| `boardConfig.ts` | Bloco `discard: { byAgent: boolean (false), via?: stageKey }` com `.prefault({})`, como `sandboxConfigSchema` (`:39-47`). No `superRefine`, `via` que não é etapa vira issue `discard_via_invalid` com `path: ["discard","via"]`. Helper `findDiscardStage(config)`. |
| `boardConfigIssues.ts` | `discard_via_invalid` em `BOARD_CONFIG_ISSUE_RULES` (`:3-19`) e em `RULES_FROM_REFINEMENTS` (`:36-43`). |
| `cardDiscard.ts` (novo) | Tipos `CardDiscard`/`CardDiscardBy`; `discardCardSchema` (`reason` com `trim().min(1).max(DISCARD_REASON_MAX)`, reaproveitando a constante de `discovery.ts`); `CARD_REOPEN_TARGETS = ["stage","tasks"]` e `reopenCardSchema`; `discardReasonFromSummary(summary)`; `cardDiscardRefusal(card)`; `cardReopenRefusal(card)`; `reopenPlacement(card, config, target)`; `isDiscarding(card)`. |
| `run.ts` | `RUN_TRIGGERS` ganha `"discard"`. `cardRunActions` não muda (raia `discarded` já cai em `NO_ACTIONS` por `runsStages`). |
| `cardEvent.ts` | `CARD_EVENT_TYPES` ganha `"discarded"` e `"reopened"`. `CARD_ACTIONS` não muda, então `CARD_ACTION_GROUP` (`flowMetrics.ts:34`) não precisa de caso. |
| `pullRequest.ts` | `resolvePullRequestClosure` recebe `discard` do card: com `discard.pending`, merged vira `{ lane: "discarded", recorded: true }` e closed vira `{ lane: "discarded", recorded: false }`. |
| `agentResults.ts` | `AgentCardView.card.discard: { reason; stageKey; by: "agent" \| "person"; pending } \| null` e `AgentCardView.run.trigger: RunTrigger`. Aditivo. |
| `kit.ts` | `KIT_VERSION = 5` (o `board-mode.md` do kit muda). |
| `index.ts` | Exporta `cardDiscard`. |

## 5. Contrato `@repo/sdk`

```ts
// packages/sdk/src/types/board/card.ts
export type CardDiscardDTO = CardDiscard;          // reexport do contrato, datas em ISO
export type CardDTO = { /* ... */ discard: CardDiscardDTO | null; /* ... */ };
export type DiscardCardRequest = { reason: string };
export type ReopenCardRequest = { target?: CardReopenTarget }; // padrão "stage"
// MoveCardRequest não muda: Descartados não é destino de mover.

// packages/sdk/src/types/board/cardEvent.ts
| (CardEventBase & { type: "discarded"; reason: string; via: string | null })
| (CardEventBase & { type: "reopened"; target: CardReopenTarget })

// packages/sdk/src/types/notification/notification.ts:41
toLane: CardLane   // em vez da união escrita à mão
```

Ações em `packages/sdk/src/actions/boardCard/action.ts`, no molde de `stop` (`:251-258`):

```ts
discard(boardId: string, slug: string, body: DiscardCardRequest): Promise<CardDTO>
    // POST /boards/:id/cards/:slug/discard
reopen(boardId: string, slug: string, body: ReopenCardRequest): Promise<CardDTO>
    // POST /boards/:id/cards/:slug/reopen
```

Quem quebra: `CardDTO` ganha campo obrigatório, então fixtures de teste do app que montam `CardDTO`
precisam de `discard: null` (`rg "doneBySync:" apps/app/__tests__` mostra os pontos). `toLane` passa a
aceitar a raia nova.

## 6. API (`apps/api`)

### 6.1 Rotas

| Método e path | Guard | Body | Resposta |
|---|---|---|---|
| `POST /boards/[id]/cards/[slug]/discard` | `requireBoardApi("trigger")` | `DiscardCardRequest` | `200 { data: CardDTO }` |
| `POST /boards/[id]/cards/[slug]/reopen` | `requireBoardApi("trigger")` | `ReopenCardRequest` | `200 { data: CardDTO }` |

Escopo: `cardRepository.findBySlug(ctx.board.id, slug)` depois do guard de papel efetivo; card de outro
board responde 404.

### 6.2 Códigos de erro

| `error.code` | Status | Quando |
|---|---|---|
| `VALIDATION_FAILED` | 400 | motivo vazio, só espaços ou acima de 300; `target` fora de `stage`/`tasks` |
| `CARD_NOT_FOUND` | 404 | slug inexistente ou de outro board |
| `CARD_NOT_DISCARDABLE` (novo) | 409 | card em Rascunhos ou em Concluído |
| `CARD_ALREADY_DISCARDED` (novo) | 409 | descartar card já descartado ou descartando; mover, arrastar ou disparar outra etapa num card descartado ou descartando |
| `CARD_RUN_ACTIVE` | 409 | run ativa no descarte ou na reabertura |
| `CARD_HAS_OPEN_PULL_REQUEST` (novo) | 409 | descartar card com `pullRequest.state === "open"`; reabrir card descartando com PR aberta |
| `CARD_NOT_DISCARDED` (novo) | 409 | reabrir card que não está descartado nem descartando |
| `AGENT_DISCARD_NOT_ALLOWED` (novo) | 403 | agente manda `discarded` sem `discard.byAgent: true`, numa run de rascunho, de descoberta ou de auditoria |

Os cinco novos entram em `apiErrors` (`packages/internationalization/translations/packages/shared/utils.ts`);
o teste `apps/api/__tests__/apiErrorCodesTranslated.test.ts` falha sem eles.

### 6.3 Esqueleto das rotas

```ts
// apps/api/app/(routes)/boards/[id]/cards/[slug]/discard/route.ts
export const POST = requireBoardApi<CardRouteParams>("trigger", async (req, ctx) => {
    const body = await parseRequestJson(req);
    if (!body.ok) return body.response;
    const parsed = parseDiscardCard(body.value);          // card.schema.ts, usa discardCardSchema
    if (!parsed.ok) return parsed.response;
    const card = await cardRepository.findBySlug(ctx.board.id, ctx.params.slug);
    if (!card) return errorResponse("CARD_NOT_FOUND", HTTP_STATUS.NOT_FOUND);
    const result = await discardCardByPerson({            // (shared)/lib/card-discard.ts
        board: ctx.board, card, reason: parsed.value.reason,
        by: personOf(ctx), now: new Date(),
    });
    if (!result.ok) return errorResponse(result.code, result.status);
    return Response.json({ data: await presentCard(result.card) });
});
```

`discardCardByPerson`:

1. `cardDiscardRefusal(card)` (contrato) → recusa com o código da tabela.
2. Monta `discard = { reason, stageKey: card.lane === "stage" ? card.stageKey : null, by: person, at, pending, recorded }`.
3. Sem `discard.via` válido: `cardRepository.discard(card.id, { discard, movedByUserId })`, transação que
   relê o card e repete a recusa (run ativa e PR aberta podem ter chegado entre a leitura e a escrita) e grava
   `lane: "discarded"`, `stageKey: null`, `state: "idle"`, `cycleId: null`, `pendingAsk: null`,
   `doneBySync: false`, `discard: { ...discard, pending: false, recorded: null }`, `movedAt`,
   `movedByUserId`, `updatedAt`, e sobe a revisão do board.
4. Com `discard.via`: `triggerStage({ trigger: "discard", stageKey: via, discard: { ...discard, pending: true, recorded: null } })`.
   `planTrigger` repete `cardDiscardRefusal` dentro da transação de `enqueueOnCard`, pula a checagem
   `CARD_NOT_READY` (o descarte vale também para card não pronto) e grava o `discard` junto da posição. O
   `triggerStage` já abre a PR na entrada quando a etapa tem `pullRequest` (`orchestrator.ts:128-140`).
5. Evento `discarded` (autor: a pessoa; `via` preenchido ou `null`), gravado pelo `cardEventRepository`
   como os outros eventos da pessoa, e engolindo falha como `recordCardAction` faz
   (`apps/api/(shared)/lib/activity-log.ts:28-55`).
6. Se o card lido tinha `cycleId`, chama `onCycleItemSettled({ result: "stopped" })`. Hoje o
   `planTrigger` tira o card do ciclo sem fechar o item (só o `reconcileCycle` fecha); aqui o descarte
   fecha na hora, nos dois caminhos.

```ts
// apps/api/app/(routes)/boards/[id]/cards/[slug]/reopen/route.ts
export const POST = requireBoardApi<CardRouteParams>("trigger", async (req, ctx) => {
    // parseRequestJson + parseReopenCard (target padrão "stage")
    // findBySlug → 404
    // cardReopenRefusal(card) → CARD_NOT_DISCARDED | CARD_RUN_ACTIVE | CARD_HAS_OPEN_PULL_REQUEST
    // placement = reopenPlacement(card, ctx.board.config, target)
    //   stage: etapa de origem que ainda existe no board.yml; senão Tarefas
    // cardRepository.reopen(card.id, { placement, order, movedByUserId })
    //   grava lane, stageKey, state "idle", reworkLoops 0, retries 0, discard null, lastRun null,
    //   pendingAsk null, order (Tarefas: nextTasksOrder), movedAt, movedByUserId
    // evento reopened (target efetivo)
    // 200 { data: CardDTO }
});
```

`lastRun: null` na reabertura é o que faz o "Rodar de novo" aparecer: com o `lastRun` antigo, `canRunAgain`
recusa (`run.ts:377-386`) e, se o último run foi a etapa de registro, `isAwaitingApproval` mostraria
"Aprovar" (`run.ts:351-357`). O histórico de runs continua na coleção `run` e na linha do tempo.

Exemplos:

```json
// POST /boards/b1/cards/idea-foo/discard
{ "reason": "Nota 3 na Triagem: mercado pequeno demais." }
// 200
{ "data": { "slug": "idea-foo", "lane": "discarded", "stageKey": null, "state": "idle",
  "discard": { "reason": "Nota 3 na Triagem: mercado pequeno demais.", "stageKey": "triage",
    "by": { "kind": "person", "userId": "u1", "login": "octocat" },
    "at": "2026-12-08T10:00:00.000Z", "pending": false, "recorded": null } } }

// POST /boards/b1/cards/idea-foo/reopen
{}
// 200
{ "data": { "slug": "idea-foo", "lane": "stage", "stageKey": "triage", "state": "idle",
  "reworkLoops": 0, "retries": 0, "discard": null, "lastRun": null } }
```

### 6.4 Descarte pelo agente (`complete_stage`)

Em `agent-tools.ts:completeStage`, antes do `recordEvent`:

```ts
if (event.input.outcome === "discarded") {
    const refusal = agentDiscardRefusal({ config: ctx.board.config, run: ctx.run, card });
    // byAgent false, run de rascunho (stageKey "spec"), descoberta, auditoria → AGENT_DISCARD_NOT_ALLOWED
    // card com PR aberta e etapa atual ≠ discard.via → CARD_HAS_OPEN_PULL_REQUEST
    if (refusal !== null) {
        await recordEvent(withOutcome(event, "failed", refusalNote(refusal)), ctx);
        await completeRun({ ...comum, outcome: "failed", endReason: "agent", noRetry: true });
        return refuse(refusal.code, refusal.status);
    }
}
```

`noRetry` é um flag novo de `completeRun` → `planCompletion`: sem ele, `failed` com `endReason: "agent"`
é retentável (`run.ts:60-71`) e o board repetiria a etapa, que descartaria de novo. O `refusalNote` é uma
linha em pt-br no topo do relatório ("O board recusou o descarte: `discard.byAgent` está desligado neste
board."), no padrão de `pullRequestEventText`.

Com permissão, o `outcome: "discarded"` segue o caminho de sempre (`completeRun` → `finishOnCard` →
`planCompletion`), com duas entradas novas em `planCompletion`: `summary` (para o motivo) e `run.id`.

### 6.5 `planCompletion` e `applyCompletion`

- `resolveTransition` recebe `discarding: card.discard?.pending === true`.
- `resolved.discard === "pending"`: se o card ainda não tinha `discard`, cria um com `by: { kind: "agent", runId, stageKey: run.stageKey }`,
  `reason: discardReasonFromSummary(summary)`, `stageKey: run.stageKey`, `pending: true`. Se o resultado
  enfileira a etapa de `via`, `next = { stage: via, trigger: "discard" }`.
- `resolved.discard === "final"`: `card = { lane: "discarded", stageKey: null, state: "idle", ... }` e
  `discard = { ...existenteOuNovo, pending: false, recorded: existente?.pending ? true : null }`.
- Com descarte (`pending` novo ou `final`) dentro de um ciclo, `cycleItem = "stopped"`, o que faz
  `applyCompletion` limpar o `cycleId` e o próximo run (a etapa de registro) nascer fora do ciclo
  (`run.repository.ts:828-830`).
- `CompletionPlan.card.discard?: CardDiscardDocument` e `CompletionPlan.next.trigger` aceita `"discard"`.
  `applyCompletion` já espalha `planned.card` no update; `FinishResult` ganha
  `discard: "started" | "finished" | null` para o `completeRun` escrever a linha do tempo.
- `completeRun`: abre a PR na entrada também quando `next.trigger === "discard"` (hoje só `transition`,
  `orchestrator.ts:243-251`); `discard === "started"` grava o evento `discarded` (autor: o agente da run,
  `via` preenchido); `discard === "finished"` sem `discard.via` grava `discarded` (`via: null`); com
  registro sem PR, grava um update do board "Registro do descarte concluído; o card foi para Descartados.".

### 6.6 Merge e fechamento da PR de registro

`settlePullRequest` (`orchestrator.ts:437-459`) passa o card inteiro a `resolvePullRequestClosure`; quando
volta `lane: "discarded"`, chama `cardRepository.finishDiscard(card.id, { recorded })` (lane
`discarded`, `stageKey: null`, `state: "idle"`, `discard.pending: false`, `discard.recorded`) e grava um
update do board:

- merged: "Registro do descarte mergeado; o card foi para Descartados."
- closed: "PR fechada sem merge: o card foi para Descartados sem o registro."

O update de "PR mergeada/fechada" que `recordPullRequestClosed` já grava continua antes. Webhook, sync e
botão de merge passam todos por esse ponto (`pull-request-closure.ts:13-46`), então os três caminhos se
comportam igual.

### 6.7 Outros pontos da API

| Arquivo | Mudança |
|---|---|
| `(shared)/mappers/card.mapper.ts` | `"discard"` em `PERSISTED_KEYS`; `toDiscard` normaliza `at` com `normalizeFirestoreInstant`, valida `by.kind` e devolve `null` para forma inválida. |
| `(shared)/mappers/card-event.mapper.ts` | Campos `reason`, `via`, `target` no `CardEventDocument`; casos `discarded` e `reopened` em `asType` e no `switch` de `toDTO`. |
| `(shared)/lib/card-order.ts` | `LANE_RANK.discarded = 4`. |
| `(shared)/lib/card-move.ts` | Raia `discarded` ou `discard.pending` → `CARD_ALREADY_DISCARDED`. |
| `(shared)/lib/orchestrator/decide.ts` | `planTrigger`: card descartado → `CARD_ALREADY_DISCARDED`; card descartando só aceita gatilho na própria etapa (rodar de novo, PR) e recusa as outras com `CARD_ALREADY_DISCARDED`; gatilho `discard` como descrito em 6.3. |
| `(shared)/lib/orchestrator/fake-executor.ts` | `SUMMARY.discarded = "descartou o card"`. |
| `(shared)/lib/agent-contract/agent-card-view.ts` | Preenche `card.discard` e `run.trigger`. |
| `(shared)/lib/agent-contract/mcp.ts:85-100` | Descrição do `complete_stage` cita `discarded` e a dependência do `board.yml`. |
| `(shared)/lib/card-sync.ts` | Nenhuma mudança de lógica: `backlogPlacement` devolve `null` para a raia nova. Ganha teste. |
| `(shared)/validation/card.schema.ts` | `parseDiscardCard`, `parseReopenCard` (sobre os schemas do contrato). |
| `(shared)/repositories/card.repository.ts` | `discard`, `reopen`, `finishDiscard`, transacionais, no molde de `move` (`:370-408`). |
| `(shared)/lib/card-discard.ts` (novo) | `discardCardByPerson`, `agentDiscardRefusal`, textos do board (`discardEventText`). |

## 7. Front (`apps/app`)

Base: `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/`.

### 7.1 Telas

- **Board · coluna Descartados · estados: vazio (0), recolhida com contagem, aberta com lista.** Coluna só
  da tela (`DiscardedColumn = { id: "discarded"; lane: "discarded" }`), sempre a última, depois de
  Concluído. Recolhida por padrão: uma faixa estreita (largura de ícone) com o título na vertical e o
  `Badge` da contagem; clicar abre a coluna na largura normal, com a lista mais recente primeiro
  (`movedAt` desc) e um botão de recolher no cabeçalho. O estado aberto fica em `useState` local, sem
  persistir. Ninguém solta card ali (`moveTargetOf` → `null`).
- **Card no board e na Lista · motivo · estados: descartado, descartando.** No card descartado, uma linha
  com o motivo cortado em uma linha e o `title` com o texto inteiro. No card descartando (na etapa de
  registro), um `Badge` "Descartando" no lugar do selo de vez.
- **Menu do card (`CardMoveMenu`) · ações · estados: Tarefas/etapa, descartado.** Item "Descartar…" em
  Tarefas e em etapa, sem run ativa, sem PR aberta, com `canTrigger`. Item "Reabrir…" no card descartado e
  no descartando (sem run, sem PR aberta). Card descartado ou descartando não lista "Mover para".
- **Diálogo de descarte · formulário · estados: vazio, inválido, enviando, erro da API.** Copia
  `DiscardProposalDialog`: `HookFormTextarea` `reason` com contador e `maxLength`, submit destrutivo,
  `isPending` trava o duplo clique, o motivo fica no formulário se a API recusar. O texto explica o que
  acontece: "O card vai para Descartados." ou, com `discard.via`, "O board roda {etapa} antes para
  registrar o descarte.".
- **Diálogo de reabertura · escolha · estados: etapa de origem existe, não existe.** `HookFormRadioGroup`
  com "Voltar para {etapa}" (padrão) e "Voltar para Tarefas"; sem etapa de origem (saiu de Tarefas ou a
  etapa saiu do `board.yml`), só Tarefas, com o aviso do motivo.
- **Detalhe do card · faixa do descarte · estados: descartado, descartando, registro sem merge.** No topo de
  `main` (`CardDetailClient.tsx:457`), uma faixa no estilo de `BoardDispatchPauseBanner.tsx:34` com o
  motivo, quem descartou (login ou "o agente de {etapa}"), quando, e a ação "Reabrir". Descartando: "Descartando:
  o board está registrando em {etapa}.". `recorded: false`: "A PR de registro fechou sem merge.".
- **Linha do tempo · eventos `discarded` e `reopened`.** `discarded` mostra o motivo no corpo; `reopened` só a
  linha de título. Grupo novo "Descartados" em `groupCardEvents`.

Componentes do `@repo/design-system` reutilizados: `Dialog`, `Form`, `HookFormTextarea`,
`HookFormRadioGroup`, `Button`, `Badge`, `ActionsMenu`, `Collapsible` (Lista).

Direção visual: o sistema travado da [`design-overhaul`](../../design-overhaul/spec.md); nada de cor, fonte ou
acento novo. A coluna recolhida usa os tokens neutros (`muted`), sem cor de coluna (`cardColumnId` devolve
`null` para a raia). Não houve busca de referência visual da Uizze.

Motion: abrir e recolher a coluna troca a largura sem animação de layout (o board rola na horizontal, e
animar a largura empurraria as outras colunas a cada quadro). Os diálogos usam a animação que o `Dialog`
já tem. Nenhuma curva nova.

### 7.2 Arquivos

| Arquivo | Mudança |
|---|---|
| `(components)/groupCardsByColumn.ts` | `DiscardedColumn`, `isDiscardedColumn`; `cardsOf` com caso da raia; a coluna entra depois de `done`, que passa a ser achado por `lane` e não por `rest.at(-1)`; `moveTargetOf` devolve `null`. |
| `(components)/DiscardedColumn.tsx` (novo) | Faixa recolhida e coluna aberta sobre `BoardColumn`. |
| `(components)/BoardColumns.tsx` | Renderiza `DiscardedColumn` para a coluna; `ColumnCard` passa `canTrigger` ao menu para as ações novas. |
| `(components)/BoardColumn.tsx` | `hintOf.discarded`. |
| `(components)/boardColumnTitle.ts`, `emptyHintOf.ts`, `columnColor.ts`, `boardSearchItems.ts` | Caso da raia (título "Descartados", dica de vazio, sem cor, subtítulo na busca). |
| `(components)/BoardListView.tsx` | Seção Descartados com `defaultOpen={false}`; sem menu de mover; `RowBadges` com o motivo. |
| `(components)/BoardCardItem.tsx` | Linha do motivo e selo "Descartando". |
| `(components)/BoardClient.tsx` | `renderRunControls` devolve `null` para descartado. |
| `(components)/CardMoveMenu.tsx` | Itens "Descartar…" e "Reabrir…"; sem "Mover para" em card descartado ou descartando. |
| `(components)/DiscardCardDialog.tsx`, `ReopenCardDialog.tsx` (novos) | Os diálogos. |
| `(validations)/discardCardFormSchema.ts`, `reopenCardFormSchema.ts` (novos) | Factories `buildXFormSchema(dictionary)`, com `DISCARD_REASON_MAX` do contrato. |
| `(components)/CardDiscardBanner.tsx` (novo) | Faixa do detalhe. |
| `(pages)/[id]/cards/[slug]/CardDetailClient.tsx` | Monta a faixa e os diálogos; `ColumnChip` acha a coluna nova. |
| `(components)/CardEventItem.tsx` | `OUTCOME_VARIANT`/`OUTCOME_DOT` com `discarded`; `dotTone` e corpo para `discarded`/`reopened` (o `default` não pode cair no artefato). |
| `(components)/groupCardEvents.ts`, `CardTimeline.tsx` | Grupo `discarded`. |
| `(hooks)/useBoardCardCrud.tsx` | `discardMutation` e `reopenMutation` no molde de `stopMutation` (`:210-234`): chama o SDK, `storeCard`, `refreshEvents`, erro por `handleClientError(new FormattedError(...))`. |
| `apps/app/shared/lib/notifications.ts` | Nada além da cópia `lanes.discarded` no dicionário. |

`queryKeys`: nenhuma chave nova; as mutações escrevem em `boards.cards(id)` e `boards.card(id, slug)` e
invalidam `boards.cardEvents(id, slug)`.

## 8. i18n (pt-br)

`packages/internationalization/translations/apps/app/pages/common/boards.ts`:

```ts
board: {
    columns: {
        discarded: "Descartados",
        discardedHint: "Fora do fluxo",
        discardedExpand: "Mostrar descartados ({count})",
        discardedCollapse: "Recolher descartados",
        empty: { discarded: "Nenhum card descartado." },
    },
    card: {
        discard: "Descartar…",
        reopen: "Reabrir…",
        discarding: "Descartando",
        discardedReason: "Motivo: {reason}",
        discarded: "{title} foi para Descartados.",
        discardStarted: "O board vai rodar {stage} para registrar o descarte.",
        reopened: "{title} voltou para {column}.",
    },
    discardDialog: {
        title: "Descartar {title}",
        description: "O card sai do fluxo e vai para Descartados. Dá para reabrir depois.",
        descriptionVia: "Antes de ir para Descartados, o board roda {stage} para registrar o descarte.",
        reason: { label: "Motivo", placeholder: "Por que este card não deve seguir?",
                  required: "Escreva o motivo.", tooLong: "O motivo passa de {max} caracteres." },
        confirm: "Descartar",
        cancel: "Cancelar",
    },
    reopenDialog: {
        title: "Reabrir {title}",
        description: "A branch e os artefatos ficam como estão; retrabalho e tentativas voltam a zero.",
        target: { label: "Para onde", stage: "Voltar para {stage}, parado", tasks: "Voltar para Tarefas" },
        noStage: "A etapa de onde ele saiu não existe mais no board.yml; ele volta para Tarefas.",
        confirm: "Reabrir",
        cancel: "Cancelar",
    },
},
cardDetail: {
    discard: {
        title: "Descartado",
        pendingTitle: "Descartando",
        pending: "O board está registrando o descarte em {stage}.",
        byPerson: "Descartado por @{login} em {date}.",
        byAgent: "Descartado pelo agente de {stage} em {date}.",
        notRecorded: "A PR de registro fechou sem merge; o descarte não entrou na base.",
        reopen: "Reabrir",
    },
    timeline: {
        groups: { discarded: "Descartados" },
        types: { discarded: "Descarte", reopened: "Reabertura" },
        discarded: "{author} descartou o card",
        discardedVia: "{author} descartou o card; o registro roda em {stage}",
        reopened: "{author} reabriu o card em {column}",
        outcomes: { discarded: "Descartou" },
    },
    // e o mesmo "discarded" em cardDetail.*.outcome (boards.ts:1194-1199)
},
issues: { discardViaInvalid: "discard.via aponta para {target}, que não é uma etapa do board." },
```

`packages/internationalization/translations/apps/app/shared/notifications.ts:15-20`: `lanes.discarded: "Descartados"`.

`apiErrors` (`translations/packages/shared/utils.ts`):

```ts
AGENT_DISCARD_NOT_ALLOWED: "Este board não deixa o agente descartar cards (discard.byAgent no board.yml).",
CARD_ALREADY_DISCARDED: "Este card já foi descartado. Reabra para mexer nele.",
CARD_NOT_DISCARDED: "Este card não está descartado.",
CARD_NOT_DISCARDABLE: "Só dá para descartar um card em Tarefas ou numa etapa.",
CARD_HAS_OPEN_PULL_REQUEST: "Este card tem uma PR aberta. Feche a PR no GitHub antes de descartar.",
```

## 9. Kit e docs

| Arquivo | Mudança |
|---|---|
| `kit/.claude/rules/board-mode.md:123-127` | Bullet `discarded`: o card não deve seguir; só vale com `discard.byAgent: true`; sem isso o board recusa com `AGENT_DISCARD_NOT_ALLOWED` e a etapa fecha como `failed`; a primeira linha do `summary` é o motivo (até 300 caracteres). Parágrafo curto: com `discard.via`, a etapa de registro chega com `run.trigger: "discard"` e `card.discard.reason` no `get_card`. |
| `kit/.kanban/board.yml` | Bloco comentado `# discard:` com `byAgent` e `via`, como `# sandbox:`. |
| `packages/kanban-contract/src/kit.ts`, `kit/.kanban/kit-version`, `.kanban/kit-version` | 4 → 5, pelo roteiro de `kit/README.md:49-55`. |
| `packages/kanban-contract/__tests__/kitSync.test.ts:17-22` | Digest novo em `MANAGED_DIGESTS`. |
| `.claude/rules/board-mode.md` | Atualizado por `node kit/apply.mjs . --update --yes` (hoje é cópia do kit). |
| `docs/board/CONTRACT.md:83,89,107` | `discarded` na lista de `outcome`; `card.discard` e `run.trigger` no `get_card`. |
| `docs/board/ARCHITECTURE.md:36-67,120-122` | Raia `discarded`, regra de transição do outcome novo, etapa de registro e merge → Descartados, campo `discard`, gatilho `discard`, tipos de evento novos. |
| `docs/board/SCREENS.md` | Coluna Descartados, faixa e diálogos, apontando para esta spec. |
| `apps/e2e/support/fakeExecutor.ts:6-12` | `discarded` na união `FakeOutcome`. |

## 10. Blueprint das regras puras

### 10.1 `resolveTransition`

```ts
export type TransitionResult = CardPosition & { discard?: "pending" | "final" };

// dentro de resolveTransition, antes dos casos existentes
const via = findDiscardStage(config);                 // undefined sem discard.via ou etapa sumida
const onRecordStage = input.discarding || (outcome === "discarded" && via?.key === current.stageKey);

if (outcome === "discarded" && !onRecordStage) {
    return via === undefined
        ? { stageKey: null, state: "idle", reworkLoops: current.reworkLoops, retries: 0, discard: "final" }
        : { stageKey: via.key, state: "queued", reworkLoops: current.reworkLoops, retries: 0, discard: "pending" };
}
if (onRecordStage && (outcome === "success" || outcome === "discarded")) {
    return stage.pullRequest !== undefined
        ? { ...current, state: "idle", retries: 0, discard: "pending" }  // espera o merge
        : { stageKey: null, state: "idle", reworkLoops: current.reworkLoops, retries: 0, discard: "final" };
}
if (input.discarding && outcome === "needs_rework") {
    return { ...current, state: "waiting_input" };   // a etapa de registro não volta para trás
}
// needs_input e failed seguem as regras de hoje; o hold do ciclo não se aplica a quem está descartando
```

`discardReasonFromSummary`: primeira linha não vazia do `summary`, sem `#` e espaços do começo, cortada em
`DISCARD_REASON_MAX`; resumo vazio vira "Descartado pelo agente.".

### 10.2 `cardDiscardRefusal` e `cardReopenRefusal`

```ts
export function cardDiscardRefusal(card: Pick<..., "lane" | "activeRunId" | "pullRequest" | "discard">):
    "CARD_NOT_DISCARDABLE" | "CARD_ALREADY_DISCARDED" | "CARD_RUN_ACTIVE" | "CARD_HAS_OPEN_PULL_REQUEST" | null
// ordem: discarded/pending → ALREADY; drafts/done → NOT_DISCARDABLE; run → RUN_ACTIVE; PR open → HAS_OPEN_PR

export function cardReopenRefusal(card): "CARD_NOT_DISCARDED" | "CARD_RUN_ACTIVE" | "CARD_HAS_OPEN_PULL_REQUEST" | null
// nem discarded nem pending → NOT_DISCARDED; run → RUN_ACTIVE; pending com PR open → HAS_OPEN_PR

export function reopenPlacement(card, config, target): { lane: "stage"; stageKey: string } | { lane: "tasks" }
```

O app usa as mesmas funções para decidir o que o menu mostra; a API repete tudo.

### 10.3 `board.yml`

```yaml
discard:
  byAgent: true      # padrão false
  via: graduate      # opcional; precisa ser a key de uma etapa
```

## 11. Testes (Vitest)

| Nível | Arquivo | O que prova |
|---|---|---|
| contrato | `packages/kanban-contract/__tests__/cardState.test.ts` | `discarded` sem `via` → `final`; com `via` → etapa `via` `queued` com `pending`; na própria etapa de `via` com PR → `idle` `pending`; sem PR → `final`; `success` descartando sem PR → `final`; `needs_rework` descartando → `waiting_input`; `via` ausente do config → `final`; hold do ciclo ignorado. |
| contrato | `boardConfig.test.ts`, `boardConfigIssues.test.ts` | `discard` com default `byAgent: false`; `via` inexistente → issue `discard_via_invalid` com `path` `discard.via`. |
| contrato | `boardLanes.test.ts` | `backlogPlacement` com `lane: "discarded"` e `delivered` true ou false → `null`. |
| contrato | `pullRequest.test.ts` | Card descartando: merged → `discarded` `recorded: true`; closed → `recorded: false`; sem `pending`, comportamento de hoje. |
| contrato | `cardDiscard.test.ts` (novo) | `discardReasonFromSummary` (cabeçalho `###`, linha vazia, corte em 300); `cardDiscardRefusal` e `cardReopenRefusal` em cada raia; `reopenPlacement` com etapa removida. |
| contrato | `agentContract.test.ts` | `complete_stage` aceita `discarded`. |
| contrato | `kitSync.test.ts` | Digest do kit 5. |
| API, mapper | `apps/api/__tests__/cardMapper.test.ts`, `cardEventMapper.test.ts` | `discard` ausente → `null`; `at` Timestamp → ISO; forma inválida → `null`; eventos novos ida e volta. |
| API, lógica | `orchestratorDecide.test.ts` | `planCompletion` com `discarded`: posição, `discard` criado com motivo do resumo, `next.trigger: "discard"`, `cycleItem: "stopped"` dentro de ciclo; `planTrigger` com gatilho `discard` em card não pronto; card descartado recusado com `CARD_ALREADY_DISCARDED`; card descartando só roda a própria etapa. |
| API, lógica | `cardMove.test.ts` | Mover card descartado ou descartando → `CARD_ALREADY_DISCARDED`. |
| API, lógica | `cardSync.test.ts` | Card descartado com spec `approved` ou entregue não ganha `relocate`. |
| API, rota | `cardDiscardRoutes.test.ts` (novo) | Com `vi.mock` do repositório, do orquestrador e do guard: 200 sem `via`; 200 com `via` chama `triggerStage` com `trigger: "discard"`; 400 motivo vazio, só espaços e 301 caracteres; 404; 409 para cada código; ciclo fechado com `stopped`; reabrir para etapa, para Tarefas e com etapa removida; 409 `CARD_NOT_DISCARDED`. Viewer recusado pelo guard (passthrough que nega). |
| API, rota | `agentToolsRoutes.test.ts` | `complete_stage` `discarded` com `byAgent: false` → 403 `AGENT_DISCARD_NOT_ALLOWED` e run fechada `failed` sem retry; em run de rascunho → idem; permitido → `completeRun` com `discarded`. |
| API, lógica | `orchestratorPullRequest.test.ts` | `settlePullRequest` com card descartando: merge → `finishDiscard({ recorded: true })` + update; fechada → `recorded: false` + update. |
| API | `apiErrorCodesTranslated.test.ts` | Já existe; cobre os cinco códigos novos. |
| app | `apps/app/__tests__/groupCardsByColumn.test.ts`, `boardColumnsMove.test.ts` | Coluna Descartados é a última, recebe só a raia, não é destino; Concluído continua antes dela. |
| app | `boardListView.test.ts`, `boardSearchItems.test.ts`, `columnColor.test.ts`, `groupCardEvents.test.ts`, `cardEventItemAction.test.ts` | Seção recolhida, subtítulo "Descartados", sem cor, grupo da linha do tempo, render dos eventos novos. |
| app | `useBoardCardCrud.test.tsx` | `discard` e `reopen` gravam o card nas duas chaves e invalidam os eventos; erro passa por `handleClientError`. |
| app | `discardCardFormSchema.test.ts` (novo) | Vazio, só espaços, 300 e 301 caracteres com as mensagens do dicionário. |

Nenhum teste de emulador: nenhuma consulta nova nem regra nova; o objeto do teste não é a infra.

## 12. Decisões tomadas sem você

| # | Regra | Produto? | Decisão |
|---|---|---|---|
| D1 | spec | sim | Coluna Descartados recolhida no fim do board, sempre visível com a contagem (inclusive 0), abre ao clicar. |
| D2 | spec | não | `discard.byAgent` é por board (padrão `false`); por etapa fica para quando houver caso. |
| D3 | spec | não | Merge da PR de registro é manual, como as outras PRs do board; sem `discard.autoMerge`. |
| D4 | repo_pattern | não | `discard.via` que não é etapa é erro de config (issue `discard_via_invalid`), como `onRework` inválido; o `board.yml` não tem caminho de aviso que não recuse. |
| D5 | least_impact | não | Agente sem permissão: o relatório é gravado como `failed` com uma nota do board, a run fecha `failed` sem retry automático (flag `noRetry`), e a ferramenta responde 403 `AGENT_DISCARD_NOT_ALLOWED`. Vale também para run de rascunho, descoberta e auditoria. |
| D6 | least_impact | não | Descartados é coluna só da tela, como "Não prontas"; `boardColumns` do contrato não muda, então as configurações de cor e de etapa (`stage-settings`, `board.mapper.ts:224`) não ganham a coluna. A raia existe em `CARD_LANES`. |
| D7 | least_impact | não | Os eventos são tipos novos (`discarded` com motivo e `via`, `reopened` com destino), não `CardAction`, para o motivo aparecer na linha do tempo e a `flow-metrics` ler depois. |
| D8 | least_impact | sim | Card descartando (na etapa de registro) também mostra "Reabrir", desde que sem run e sem PR aberta; é a única saída dele além do merge. Mover, arrastar ou disparar outra etapa nele responde `CARD_ALREADY_DISCARDED`; rodar de novo a própria etapa continua valendo. |
| D9 | least_impact | não | Descartar Rascunhos ou Concluído responde `CARD_NOT_DISCARDABLE` (código novo, 409), já que nenhum código existente descreve o caso. |
| D10 | least_impact | não | Reabrir grava `lastRun: null`, para o card parado mostrar "Rodar de novo" e não "Aprovar"; o histórico de runs fica na coleção `run`. |
| D11 | least_impact | não | Descarte dentro de ciclo fecha o item como `stopped` (sai do ciclo sem parar os outros); a etapa de registro roda fora do ciclo. |
| D12 | least_impact | não | Agente que descarta com PR aberta fora da etapa de registro recebe `CARD_HAS_OPEN_PULL_REQUEST` e a run fecha `failed`, como a pessoa. |
| D13 | least_impact | não | `needs_rework` na etapa de registro não volta para `onRework`: o card fica esperando a pessoa. |
| D14 | repo_pattern | não | Motivo do agente: primeira linha não vazia do `summary`, sem `#`, cortada em 300; os textos que o board escreve na linha do tempo seguem o padrão de `pullRequestEventText`. |
| D15 | least_impact | não | Fora do corte técnico: entrada no log de atividade do board, notificação própria de descarte e estado da coluna persistido. A notificação `card_moved` já dispara quando o agente leva o card a Descartados. |
| D16 | spec | sim | Textos visíveis: coluna "Descartados", ações "Descartar…"/"Reabrir…", selo "Descartando". |

## 13. O que o `/test` vai percorrer

Ambiente: `pnpm emulators` + `pnpm seed` + `pnpm dev`, com o executor falso (`fake-executor.ts`) para
produzir `discarded` sem `claude -p`. Board de QA com `discard.byAgent: true` e `discard.via` numa etapa
com `pullRequest`, e outro board sem o bloco `discard`.

1. **Pessoa descarta sem `via`**: menu do card numa etapa → "Descartar…" → motivo vazio (erro), 301
   caracteres (erro), motivo válido → card some da etapa, contagem da coluna sobe, coluna aberta mostra o
   card com o motivo; detalhe mostra a faixa; linha do tempo mostra o evento.
2. **Pessoa descarta com `via`**: card vai para a etapa de registro com o selo "Descartando"; executor falso
   termina `success`; card espera o merge; merge pelo botão do board (ou PR fechada) leva a Descartados com
   o texto certo na linha do tempo.
3. **Agente descarta**: executor falso com `discarded` no board com permissão (vai para a etapa de registro
   sozinho) e no board sem permissão (card `failed`, relatório com a nota do board, sem retry).
4. **Reabrir**: para a etapa de origem (card parado com "Rodar de novo") e para Tarefas; etapa de origem
   removida do `board.yml` só oferece Tarefas.
5. **Recusas**: card com PR aberta (`CARD_HAS_OPEN_PULL_REQUEST`), card com run ativa (`CARD_RUN_ACTIVE`),
   arrastar card descartado (sem alvo de drop), viewer sem as ações.
6. **Lista e busca**: seção Descartados recolhida na visão Lista; busca acha o card com o subtítulo
   "Descartados".
7. Tema claro e escuro, desktop e mobile (390 px) na coluna recolhida e aberta, no diálogo e na faixa.

Fica 🔒 sem infra externa: PR real no GitHub e webhook de merge (o `/test` usa o merge do emulador/sync);
o primeiro consumidor real (idea-lab) só depois de o kit 5 ser aplicado lá.

## 14. Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **Coluna Descartados recolhida no fim do board**
  O board mostra Descartados depois de Concluído, recolhida, com a contagem visível mesmo quando é 0. Clicar
  abre a lista dos cards descartados, o mais recente primeiro, e o botão do cabeçalho recolhe de novo; o
  estado não persiste ao recarregar. Nenhum card pode ser solto na coluna, nem pelo arrasto nem pelo menu.

- [ ] **Card descartado fica fora do fluxo**
  Um card em Descartados não mostra controles de run, não aparece em "Não prontas", não entra como candidato
  de ciclo e não conta em Concluído nem nas métricas de entrega. Mover, arrastar ou disparar etapa nele pela
  API responde 409 `CARD_ALREADY_DISCARDED`.

- [ ] **Pessoa descarta com motivo**
  Operator ou acima vê "Descartar…" no menu de um card em Tarefas ou numa etapa, sem run ativa e sem PR
  aberta. O motivo é obrigatório: vazio ou só espaços mostra o erro do formulário e a API responde 400
  `VALIDATION_FAILED`; 300 caracteres passa, 301 não. Duplo clique no confirmar manda uma requisição só; se a
  API recusar, o motivo continua no campo.

- [ ] **Descarte recusado nos casos-limite**
  Card em Rascunhos ou Concluído responde 409 `CARD_NOT_DISCARDABLE`; card com run ativa responde 409
  `CARD_RUN_ACTIVE`; card com PR aberta responde 409 `CARD_HAS_OPEN_PULL_REQUEST` com a copy pedindo para
  fechar a PR no GitHub; card já descartado ou descartando responde 409 `CARD_ALREADY_DISCARDED`. Slug de
  outro board responde 404 `CARD_NOT_FOUND`, e viewer é recusado pelo guard.

- [ ] **Agente descarta só com permissão**
  Com `discard.byAgent: true`, `complete_stage` com `outcome: "discarded"` leva o card a Descartados (ou à
  etapa de registro), com o motivo tirado da primeira linha do `summary`, cortado em 300 caracteres. Sem a
  permissão, a ferramenta responde 403 `AGENT_DISCARD_NOT_ALLOWED`, o relatório aparece como `failed` com a
  nota do board, o card fica `failed` e o board não repete a etapa sozinho. Run de rascunho, descoberta ou
  auditoria recebe a mesma recusa.

- [ ] **Descarte com registro (`discard.via`)**
  Com `discard.via`, o descarte da pessoa ou do agente dispara a etapa de registro com `run.trigger:
  "discard"`, e o `get_card` traz `card.discard.reason`. O card aparece na etapa com o selo "Descartando" e a
  faixa no detalhe. Sem PR na etapa, o sucesso dela leva a Descartados com `recorded: true`; com PR, o card
  espera o merge, e o merge leva a Descartados, nunca a Concluído.

- [ ] **PR de registro fechada sem merge**
  Se a PR da etapa de registro fecha sem merge, o card vai para Descartados com `recorded: false`, a linha
  do tempo diz "PR fechada sem merge: o card foi para Descartados sem o registro." e a faixa do detalhe avisa
  que o descarte não entrou na base. O comportamento é o mesmo pelo webhook, pelo sync e pelo botão do board.

- [ ] **Reabrir volta para a etapa de origem, parado**
  "Reabrir" no card descartado devolve o card à etapa de onde saiu, `idle`, com `reworkLoops` e `retries` em
  0, a mesma branch e os artefatos na linha do tempo, e o botão "Rodar de novo" disponível. A alternativa
  Tarefas põe o card no fim da fila. Se a etapa de origem não existe mais no `board.yml` ou o card saiu de
  Tarefas, só Tarefas é oferecido e a API também cai em Tarefas.

- [ ] **Reabrir recusado nos casos-limite**
  Card que não está descartado nem descartando responde 409 `CARD_NOT_DISCARDED`; card descartando com run
  ativa responde 409 `CARD_RUN_ACTIVE`; card descartando com PR aberta responde 409
  `CARD_HAS_OPEN_PULL_REQUEST`. `target` fora de `stage` e `tasks` responde 400 `VALIDATION_FAILED`.

- [ ] **Card guarda e mostra o descarte**
  O card descartado guarda motivo, etapa de origem, autor (login da pessoa ou o agente da etapa) e data. O
  detalhe mostra a faixa no topo com esses dados enquanto ele está descartado ou descartando, e a faixa some
  depois de reabrir. A linha do tempo ganha o evento `discarded` com o motivo e o `reopened` com o destino, no
  grupo Descartados quando o card estava lá.

- [ ] **Ciclo**
  Descartar um card que estava num ciclo, pela pessoa ou pelo agente, fecha o item como `stopped` e o ciclo
  segue com os outros. A etapa de registro, quando existe, roda fora do ciclo.

- [ ] **Sync do backlog não mexe no descartado**
  Um card descartado cuja spec continua `approved` ou passou a entregue no índice fica em Descartados depois
  do sync; o sync atualiza título, spec e bloqueios, mas não muda a raia.

- [ ] **Config do board**
  `discard` ausente vale `byAgent: false` e sem `via`. `discard.via` com uma key que não é etapa recusa o
  `board.yml` com a mensagem traduzida de `discard_via_invalid`.

- [ ] **Lista, busca e notificação**
  A visão Lista tem a seção Descartados recolhida; a busca mostra o card com o subtítulo "Descartados"; a
  notificação de card movido diz "Descartados" quando o agente leva o card até lá.

- [ ] **Tema e responsivo**
  Coluna recolhida e aberta, diálogos e faixa legíveis em tema claro e escuro, no desktop e a 390 px, sem
  texto cortado no título vertical nem no motivo.

- [ ] **Kit documenta o outcome novo**
  O `board-mode.md` do kit (versão 5) e o deste repositório listam `discarded`, quando usar, que depende de
  `discard.byAgent` e onde vai o motivo; o `kit/.kanban/board.yml` traz o bloco `discard` comentado.

## 15. Ordem de implementação e commits

Um commit por pacote/app, pulverizado por assunto, na ordem de dependência de `.claude/rules/git-commits.md`:

1. `feat(kanban-contract): add discarded lane, outcome and discard config` (boardLanes, cardState, boardConfig, boardConfigIssues, run, cardEvent, testes)
2. `feat(kanban-contract): add card discard rules and pull request closure to discarded` (cardDiscard.ts, pullRequest.ts, agentResults.ts, index, testes)
3. `feat(sdk): expose card discard and reopen`
4. `feat(api): persist card discard and new card events` (mappers, card-order, repositório, testes de mapper)
5. `feat(api): discard and reopen card routes` (schemas, `card-discard.ts`, rotas, card-move, planTrigger, testes de rota)
6. `feat(api): let agents discard cards through complete_stage` (resolve no planCompletion, applyCompletion, completeRun, agent-tools, agent-card-view, mcp, fake-executor, testes)
7. `feat(api): send merged or closed record pull request to discarded` (settlePullRequest, finishDiscard, testes)
8. `feat(app): discarded column and lane handling on board, list and search`
9. `feat(app): discard and reopen dialogs, card menu and detail banner`
10. `feat(app): discard events on the card timeline`
11. `feat(internationalization): copy for discarded cards and new api errors`
12. `feat(claude): document discarded outcome in the board kit` (kit, KIT_VERSION 5, kit-version, digest, `.claude/rules/board-mode.md` via `apply.mjs`)
13. `docs(board): discarded lane and discard config`
14. `docs(features): card-discard`

## 16. Env e config

Nenhuma variável de ambiente nova, nenhum índice novo, nenhuma regra do Firestore. Repositórios importados
que quiserem o descarte pelo agente atualizam o kit para a versão 5 e declaram `discard` no
`.kanban/board.yml` (no idea-lab: `byAgent: true`, `via: graduate`).

## 17. Riscos

- **Raia nova em condição silenciosa.** A seção 2 lista os pontos; os testes do app que montam colunas
  (`groupCardsByColumn`, `boardListView`, `boardSearchItems`, `groupCardEvents`) são a rede.
- **Etapa de registro antes da última.** Sem PR, ela termina e o card vai direto a Descartados; a regra está
  em `resolveTransition`, não espalhada.
- **Agente descartando por engano.** Opt-in por board e "Reabrir" sem perda de branch.
- **Card descartando parado.** PR esquecida deixa o card na etapa de registro com a faixa; "Reabrir" (sem PR
  aberta) ou fechar a PR resolve.
- **Conflito entre PRs de registro** (índices como `LESSONS.md`): cai no `/resolve-conflicts` que o board já
  dispara; nada novo aqui.
- **`sequential-flow`**: a ordem de etapas dela não vai valer para o gatilho `discard`; o gatilho fica
  identificável em `run.trigger` para a regra dela ignorar.
