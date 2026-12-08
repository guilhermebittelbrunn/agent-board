# Plano: fluxo em ordem, sem pular etapa

> Spec: [`specs/features/sequential-flow.md`](../../../../specs/features/sequential-flow.md) (aprovada no board).
> Depende de [`card-discard`](../../card-discard/spec.md), já entregue.
> Branch: `feat/sequential-flow`.

## 1. Contexto

Hoje a pessoa arrasta um card de Tarefas para qualquer coluna de etapa e a etapa roda sem os artefatos
que pressupõe. O orquestrador anda em ordem quando o agente termina uma etapa (`resolveTransition`), mas a
pessoa não. Esta tarefa leva a ordem do `board.yml` para os movimentos da pessoa, na API e na tela, com
uma regra só no `@repo/kanban-contract`.

### Corte de MVP (da spec, não re-litigado)

- Uma regra pura no contrato diz se o card pode ir de onde está para um destino:
  - de Tarefas, só para a primeira etapa ou para Concluído;
  - numa etapa, rodar a mesma de novo, voltar para qualquer etapa anterior (ou para Tarefas) e seguir
    para a próxima só se a última run da etapa atual terminou com `success`;
  - Concluído, a partir de uma etapa, só da última.
- `flow.order: sequential | free` no `board.yml`, padrão `sequential`. `free` mantém o comportamento atual.
- A API recusa com `CARD_STAGE_OUT_OF_ORDER` (409) no `decideTrigger` e no `decideCardMove`.
- No arraste, a coluna que não aceita o card fica apagada, não recebe o drop e mostra o motivo
  ("Termine Análise antes"). O menu "Mover" lista só os destinos válidos.
- Ciclo, gatilhos de PR, resposta a perguntas, retentativa e descarte (`discard.via`) não passam pela regra.
- O `kit/.kanban/board.yml` documenta o `flow.order`.

### Fora de escopo

- Etapa que se pode pular (`skippable`) e exceção por papel (admin pula etapa), como a spec diz.
- Override do `flow.order` na tela de Configuração (`flowSettings`). O valor vem só do `board.yml`.
- Mostrar o `flow.order` no resumo de regras do board (`BoardRulesSummary`). Fica como melhoria se alguém
  pedir; a mensagem de recusa já explica o motivo.

### Decisões de produto já tomadas pela spec aprovada

- Padrão `sequential` para todo board, inclusive este.
- Voltar para uma etapa anterior continua livre.

### Apps e pacotes impactados

| Camada | O que muda |
|--------|-----------|
| `packages/kanban-contract` | `flow.order` no schema; módulo novo `cardFlow.ts` com a regra |
| `packages/sdk` | nada (o `BoardDTO.config` já é o `BoardConfig` do contrato, `packages/sdk/src/types/board/board.ts:37`) |
| `apps/api` | `decideTrigger`/`planTrigger` e `decideCardMove` consultam a regra; rota `move` passa o config |
| `apps/app` | `canDropOn`, drop, store de arraste, `BoardColumn` (coluna apagada com motivo), `CardMoveMenu` |
| `packages/internationalization` | `apiErrors.CARD_STAGE_OUT_OF_ORDER` e o texto do motivo na coluna |
| `kit/` e `docs/board/` | bloco comentado do `flow` no kit; `IMPORT.md` e `ARCHITECTURE.md` |
| Infra/env | nenhuma |

### Papel no board

Sem guard novo. Entrar numa etapa continua exigindo `trigger` (`apps/api/app/(routes)/boards/[id]/cards/[slug]/runs/route.ts:27`);
mover para Tarefas ou Concluído continua exigindo `prioritize` (`.../move/route.ts:23`). A regra de ordem
vale para todo papel, sem exceção.

## 2. Mapa do que existe (evidência)

| Onde | O que faz hoje | Nota |
|------|----------------|------|
| `apps/api/(shared)/lib/orchestrator/decide.ts:88` | `decideTrigger` confere etapa, rascunho, prontidão e branch; decide `drag`/`approve`/`rerun` | A spec cita a linha 77; a função começa na 88. Não confere a ordem. |
| `apps/api/(shared)/lib/orchestrator/decide.ts:202` | `planTrigger` chama `decideTrigger` (linha 227) com `skipReadiness` só no gatilho `discard` | Único chamador de `decideTrigger`. |
| `apps/api/(shared)/lib/orchestrator/orchestrator.ts:99` | `triggerStage` passa `input.trigger` para `planTrigger` | |
| `apps/api/app/(routes)/boards/[id]/cards/[slug]/runs/route.ts:54` | Única entrada de pessoa: chama `triggerStage` **sem** `trigger` | É aqui que arrastar, "Rodar de novo" e "Aprovar" chegam. |
| `apps/api/(shared)/lib/card-discard.ts:68` | Descarte com `discard.via` chama `triggerStage` com `trigger: "discard"` | Pula as etapas do meio; não pode ser recusado. |
| `apps/api/(shared)/lib/orchestrator/cycle.ts:207` | Ciclo dispara `stages[0]` com `trigger: "cycle"` | |
| `apps/api/(shared)/lib/orchestrator/cycle-decisions.ts:154` | Revisão de decisão do ciclo volta a uma etapa com `trigger: "answer"` | Pode ir para uma etapa anterior ou sair de Concluído. |
| `apps/api/(shared)/lib/orchestrator/orchestrator.ts:576`, `pull-request-actions.ts:225`, `pull-request-checks.ts:152`, `pull-request-conflict.ts:94` | Gatilhos `pr_comment`/`pr_conflict`/`pr_checks` na etapa em que o card está | |
| `apps/api/app/(routes)/boards/[id]/drafts/route.ts:85`, `discovery-accept.ts:118` | `trigger: "drag"` na etapa `spec`, com o card em Rascunhos | A regra não olha a faixa `drafts`. |
| `apps/api/(shared)/lib/card-move.ts:15` | `decideCardMove` recusa descartado, rascunho, run ativa e card não pronto; Concluído é livre | Não recebe o config. |
| `apps/api/app/(routes)/boards/[id]/cards/[slug]/move/route.ts:44` | Chama `decideCardMove(card, target)` | `ctx.board.config` está à mão. |
| `packages/kanban-contract/src/cardState.ts:130` | `resolveTransition`: `success` vai para a próxima etapa (`nextStageKey`, linha 66), `queued` ou `idle` se exige aprovação (linhas 180-187) | A spec cita a linha 76. |
| `packages/kanban-contract/src/run.ts:183` | `CardLastRun` (`stageKey`, `status`, `outcome`) fica no card | É o dado que a regra lê, no servidor e no app (`CardDTO.lastRun`, `packages/sdk/src/types/board/card.ts:125`). |
| `packages/kanban-contract/src/run.ts:350` | `isAwaitingApproval`: card `idle` na etapa N+1 com `lastRun` de N `success` | O card que espera aprovação **já está** na etapa seguinte. |
| `packages/kanban-contract/src/boardConfig.ts:167` | `boardConfigSchema`; `discard` com `.prefault({})` (linhas 49-54, 239) | Mesmo molde para `flow`. |
| `apps/api/(shared)/mappers/board.mapper.ts:124` | `toBoardConfig` reparseia o config guardado e preenche os padrões novos | Board antigo ganha `flow.order: sequential` na leitura, sem migração. Config que o schema atual recusa volta cru, sem `flow`. |
| `apps/app/.../boards/(components)/BoardColumns.tsx:68` | `canDropOn` aceita toda coluna de etapa para quem dispara | A spec cita a linha 59. |
| `apps/app/.../boards/(components)/BoardColumns.tsx:259` | `dropOn` repete a checagem antes de `onMove` | |
| `apps/app/.../boards/(components)/CardMoveMenu.tsx:104` | O menu oferece toda coluna com `moveTargetOf` não nulo | Usado no kanban (`BoardColumns.tsx:139`) e na lista (`BoardListView.tsx:219`). |
| `apps/app/.../boards/(stores)/boardDragStore.ts:4` | `DraggedCard` guarda `id`, `slug`, `lane`, `stageKey` | |
| `apps/app/.../boards/(components)/BoardColumn.tsx:106` | Destaque de alvo por seletor `dropColumnId === column.id` | |
| `apps/app/.../boards/(components)/groupCardsByColumn.ts:160` | `moveTargetOf(column)` devolve `{ lane: "tasks" | "done" }` ou `{ lane: "stage", stageKey }` | Mesmo formato do destino que a regra vai receber. |
| `packages/internationalization/translations/packages/shared/utils.ts:108-150` | Bloco `CARD_*` do `apiErrors` | |
| `kit/apply.mjs:149` | `planModel` não toca num `board.yml` que já existe | Documentar o `flow` no kit não exige subir o `KIT_VERSION`; o digest do `kitSync.test.ts` não inclui o `board.yml`. |

### Idea-lab e boards de exemplo

O idea-lab não está neste repositório; o seed (`apps/api/scripts/seed-emulator.mjs`) e a suíte E2E usam o
`sample-app`, cujo fluxo crítico arrasta de Tarefas para Análise (`apps/e2e/tests/boardFlow.spec.ts:87`),
que continua válido. Como a `card-discard` já entregou o `discard.via`, o idea-lab não precisa declarar
`flow.order: free`: a ideia reprovada vai à Graduação pelo descarte. A Simulação que se pula sozinha
termina com `success` dentro do próprio comando, então o card segue em ordem.

## 3. Dados (Firestore)

Nada novo. A regra lê `lane`, `stageKey` e `lastRun` do card, que já existem no documento e no DTO. O
`flow.order` vive dentro do `config` do board, que já é guardado inteiro e reparseado na leitura
(`board.mapper.ts:124`). Sem índice, regra de segurança ou migração.

## 4. Contrato `@repo/kanban-contract`

### 4.1 `board.yml`

```ts
// packages/kanban-contract/src/boardConfig.ts
export const FLOW_ORDERS = ["sequential", "free"] as const;
export type FlowOrder = (typeof FLOW_ORDERS)[number];

export const flowConfigSchema = z
    .object({
        order: z.enum(FLOW_ORDERS).default("sequential"),
    })
    .prefault({});

// dentro de boardConfigSchema, ao lado de discard:
        flow: flowConfigSchema,
```

Valor inválido (`order: random`) cai na issue genérica `not_allowed` de `boardConfigIssues.ts:127`, que o
painel já traduz. Nenhuma regra de refinamento nova.

### 4.2 A regra: `cardFlow.ts` (módulo novo)

```ts
// packages/kanban-contract/src/cardFlow.ts
import type { BoardConfig, FlowOrder } from "./boardConfig";
import type { CardLane } from "./boardLanes";
import type { CardLastRun } from "./run";

export type CardFlowDestination =
    | { lane: "tasks" }
    | { lane: "done" }
    | { lane: "stage"; stageKey: string };

export type CardFlowPosition = {
    lane: CardLane;
    stageKey: string | null;
    lastRun: Pick<CardLastRun, "stageKey" | "status" | "outcome"> | null;
};

export type StageOrderRefusal = {
    code: "CARD_STAGE_OUT_OF_ORDER";
    /** The stage the card has to finish before going there. */
    pendingStageKey: string;
};

type FlowConfig = Pick<BoardConfig, "stages"> & Partial<Pick<BoardConfig, "flow">>;

/** A stored config the schema no longer accepts may lack `flow`; the default stands in. */
export function flowOrderOf(config: Partial<Pick<BoardConfig, "flow">>): FlowOrder {
    return config.flow?.order ?? "sequential";
}

function finishedWithSuccess(card: CardFlowPosition): boolean {
    return (
        card.lastRun?.stageKey === card.stageKey &&
        card.lastRun.status === "finished" &&
        card.lastRun.outcome === "success"
    );
}

/**
 * How far forward the card may go: Tasks reaches the first stage; a stage reaches itself, or the
 * next one once its last run succeeded. `null` for a lane outside the stage order (Drafts, Done,
 * Discarded) and for a stage that left `board.yml`.
 */
function reachOf(card: CardFlowPosition, stages: BoardConfig["stages"]): number | null {
    if (card.lane === "tasks") {
        return 0;
    }
    if (card.lane !== "stage" || card.stageKey === null) {
        return null;
    }
    const index = stages.findIndex((stage) => stage.key === card.stageKey);
    if (index === -1) {
        return null;
    }
    return finishedWithSuccess(card) ? index + 1 : index;
}

function destinationIndex(
    destination: CardFlowDestination,
    stages: BoardConfig["stages"]
): number | null {
    if (destination.lane === "tasks") {
        return -1;
    }
    if (destination.lane === "done") {
        return stages.length;
    }
    const index = stages.findIndex((stage) => stage.key === destination.stageKey);
    return index === -1 ? null : index;
}

function isLastStage(card: CardFlowPosition, stages: BoardConfig["stages"]): boolean {
    return card.lane === "stage" && stages.at(-1)?.key === card.stageKey;
}

/**
 * Whether the stage order of `board.yml` lets a person take the card there. Going back, to Tasks
 * or to an earlier stage, is always allowed; so is running the same stage again. Done takes a card
 * from Tasks (work done outside the board) or from the last stage.
 */
export function stageOrderRefusal(
    card: CardFlowPosition,
    destination: CardFlowDestination,
    config: FlowConfig
): StageOrderRefusal | null {
    if (flowOrderOf(config) === "free") {
        return null;
    }
    const { stages } = config;
    const reach = reachOf(card, stages);
    const target = destinationIndex(destination, stages);
    if (reach === null || target === null || target <= reach) {
        return null;
    }
    if (destination.lane === "done" && (card.lane === "tasks" || isLastStage(card, stages))) {
        return null;
    }
    const pending = stages[reach];
    return pending === undefined
        ? null
        : { code: "CARD_STAGE_OUT_OF_ORDER", pendingStageKey: pending.key };
}
```

Exportar em `packages/kanban-contract/src/index.ts` (`export * from "./cardFlow";`, em ordem alfabética,
depois de `./cardEvent`).

Os comentários em inglês acima são os únicos que o código precisa (regra de negócio não evidente). O
`desenvolvedor` pode enxugar, sem citar este plano.

### 4.3 Tabela de casos (é a tabela do teste)

Board de quatro etapas `a → b → c → d`, `sequential`. `ok` = `null`; `a`/`b`/... = `pendingStageKey`.

| Card | lastRun | Destino | Resultado |
|------|---------|---------|-----------|
| Tarefas | qualquer | `a` | ok |
| Tarefas | qualquer | `b`, `c`, `d` | `a` |
| Tarefas | qualquer | Concluído | ok |
| etapa `b` | `b` `finished`/`success` | `c` | ok |
| etapa `b` | `b` `finished`/`success` | `d` | `c` |
| etapa `b` | `b` `finished`/`failed`, `needs_input`, `needs_rework` | `c` | `b` |
| etapa `b` | `b` `stopped` | `c` | `b` |
| etapa `b` | `null` (card reaberto, por exemplo) | `c` | `b` |
| etapa `b` | qualquer | `b` (rodar de novo / aprovar) | ok |
| etapa `c` | qualquer | `a`, `b`, Tarefas | ok |
| etapa `b` esperando aprovação (`lastRun` de `a` `success`) | | `b` | ok (aprovar) |
| etapa `b` esperando aprovação | | `c` | `b` |
| etapa `b` | `b` `success` | Concluído | `c` |
| etapa `d` (última) | qualquer, inclusive `failed` | Concluído | ok |
| Concluído | qualquer | `a`..`d`, Tarefas | ok (voltar) |
| etapa `x` removida do `board.yml` | qualquer | qualquer | ok |
| Rascunhos / Descartados | | qualquer | ok aqui; as outras recusas da API valem |
| `flow.order: free` | qualquer | qualquer | ok |
| config sem `flow` (guardado antes, recusado pelo schema atual) | | `c` a partir de Tarefas | `a` (padrão `sequential`) |

`run.status` do `lastRun` só pode ser `finished` ou `stopped`; enquanto há run ativa, a recusa
`CARD_RUN_ACTIVE` vem antes da regra (`decide.ts:224`, `card-move.ts:39`).

## 5. Contrato `@repo/sdk`

Nada. A tela calcula os destinos válidos a partir do `CardDTO` (`lane`, `stageKey`, `lastRun`) e do
`BoardDTO.config`, que já chegam ao app. Nenhuma action, DTO ou request muda.

## 6. API (`apps/api`)

### 6.1 Rotas

Nenhuma rota nova. Duas mudam de comportamento:

| Rota | Guard | Antes | Depois |
|------|-------|-------|--------|
| `POST /boards/:id/cards/:slug/runs` | `requireBoardApi("trigger")` | Entra em qualquer etapa | Recusa fora de ordem com `CARD_STAGE_OUT_OF_ORDER` (409) |
| `POST /boards/:id/cards/:slug/move` | `requireBoardApi("prioritize")` | Concluído livre | Concluído só de Tarefas ou da última etapa; senão 409 |

### 6.2 Códigos de erro

| `error.code` | Status | Quando |
|--------------|--------|--------|
| `CARD_STAGE_OUT_OF_ORDER` (novo) | 409 | `stageOrderRefusal` não nulo numa entrada de pessoa em etapa ou num movimento para Concluído |

Ordem das checagens no `decideTrigger`: etapa existe → rascunho → pronto (`CARD_NOT_READY`) → **ordem** →
branch. No `decideCardMove`: descartado → rascunho → run ativa → pronto → **ordem**. Um card que não está
pronto continua recebendo `CARD_NOT_READY`, que diz mais que a ordem.

### 6.3 Pseudo-diff `decide.ts`

```ts
// apps/api/(shared)/lib/orchestrator/decide.ts
import { ..., stageOrderRefusal } from "@repo/kanban-contract";

export function decideTrigger(
    card: CardRecord,
    stageKey: string,
    config: BoardConfig,
    options: { skipReadiness?: boolean; enforceOrder?: boolean } = {}
): TriggerDecision {
    // ... etapa, rascunho e prontidão como hoje
    if (
        options.enforceOrder &&
        stageOrderRefusal(card, { lane: "stage", stageKey }, config) !== null
    ) {
        return refuse("CARD_STAGE_OUT_OF_ORDER", HTTP_STATUS.CONFLICT);
    }
    const branch = branchOf(card, config);
    // ...
}

// planTrigger
    const decision = decideTrigger(card, input.stageKey, input.config, {
        skipReadiness: discarding,
        enforceOrder: isPersonMove(input.trigger),
    });

/**
 * The stage order binds only the moves a person makes: the board's own starts (cycle, answer,
 * pull request, discard record) already follow it or skip stages on purpose.
 */
const isPersonMove = (trigger: RunTrigger | undefined): boolean =>
    trigger === undefined || trigger === "drag";
```

`trigger === "drag"` explícito só aparece hoje na etapa `spec` de um rascunho (`drafts/route.ts:85`,
`discovery-accept.ts:118`), que a regra ignora pela faixa. Incluir o `drag` protege um chamador futuro que
passe o gatilho de propósito.

### 6.4 Pseudo-diff `card-move.ts` e rota `move`

```ts
// apps/api/(shared)/lib/card-move.ts
import { type BoardConfig, isDiscardedOrDiscarding, stageOrderRefusal } from "@repo/kanban-contract";

export function decideCardMove(
    card: Pick<CardRecord, "lane" | "ready" | "activeRunId" | "stageKey" | "lastRun"> &
        Partial<Pick<CardRecord, "discard">>,
    target: MoveCardRequest,
    config: Pick<BoardConfig, "stages"> & Partial<Pick<BoardConfig, "flow">>
): CardMoveDecision {
    // ... recusas atuais, na mesma ordem
    if (stageOrderRefusal(card, target, config) !== null) {
        return { ok: false, code: "CARD_STAGE_OUT_OF_ORDER", status: HTTP_STATUS.CONFLICT };
    }
    return { ok: true, unchanged: card.lane === target.lane };
}
```

```ts
// apps/api/app/(routes)/boards/[id]/cards/[slug]/move/route.ts:44
        const decision = decideCardMove(card, target, ctx.board.config);
```

O comentário de `decideCardMove` (linhas 10-14) ganha uma frase: Concluído vem de Tarefas ou da última
etapa quando o board segue a ordem.

### 6.5 O que não muda (confirmado no código)

- **Descarte com `discard.via`**: `trigger: "discard"` (`card-discard.ts:68`) não passa por `isPersonMove`;
  o card em Triagem chega à etapa de registro. O descarte pelo agente vai por `resolveTransition`
  (`cardState.ts:96-111`), que não passa por `planTrigger`.
- **Reabrir** (`reopenPlacement`, `cardDiscard.ts:114`) recoloca o card parado na etapa de origem sem
  disparar nada; não é movimento de pessoa entre colunas.
- **Ciclo**: começa em `stages[0]` (`cycle.ts:207`) e anda por `resolveTransition`.
- **Gatilhos de PR, resposta e retentativa**: rodam a etapa em que o card está ou uma anterior.
- **Aprovar**: card esperando aprovação já está na etapa seguinte (`run.ts:350`); aprovar é a mesma etapa.

## 7. Front (`apps/app`)

### 7.1 Tela

`Board (kanban) · o card sendo arrastado e as colunas que o aceitam · estados: carregando (sem mudança),
vazio (sem mudança), erro (toast com apiErrors), cheio (colunas apagadas durante o arraste)`.

`Board (lista) · o menu "Mover" de cada card · estados: menu com só os destinos válidos; sem nenhum, o menu
some como hoje (CardMoveMenu.tsx:140)`.

Componentes reutilizados: `ActionsMenu` (`@repo/design-system/components/ui/action-menu`), ícone
`LockIcon` do `lucide-react` (já é dependência do app). Sem componente novo no design system. Direção da
[`design-overhaul`](../../design-overhaul/spec.md) mantida: sem cor nova, só opacidade e o token
`text-muted-foreground`. Não houve referência visual da Uizze (MCP não disponível nesta execução).

**Por que o motivo não vai num tooltip.** Durante o arraste nativo do HTML5 o navegador não dispara hover:
nem o `title` nem o `Tooltip` do design system aparecem. O motivo vira texto visível na coluna apagada,
o que atende o "com o motivo" da spec.

Desenho da coluna bloqueada, enquanto o card é arrastado:

- O corpo da coluna (lista de cards) fica com `opacity-40`; o cabeçalho continua legível.
- No lugar do subtítulo da coluna (`ColumnSubtitle`, `BoardColumn.tsx:43`), aparece
  `<LockIcon className="size-3" aria-hidden /> Termine {coluna} antes`, em `text-xs text-muted-foreground`.
- A coluna não recebe `preventDefault` no `dragover`, então o cursor mostra "não permitido" e o drop não
  acontece.
- `data-drop-blocked` na `section`, para o teste e o QA acharem a coluna.
- Motion: a classe atual `transition-[background-color,outline-color] duration-150 ease-(--ease-out)`
  (`BoardColumn.tsx:117`) ganha `opacity` na lista de propriedades. Mesma curva e duração do destaque de
  alvo. Com `prefers-reduced-motion`, o `globals.css` do design system (linha 310) mantém fade de opacidade
  e só remove deslocamento e escala, então não há nada a desligar aqui.

### 7.2 Estado do arraste

O cálculo acontece uma vez, no início do arraste, e cada coluna lê só a própria entrada. Assim, só as
colunas bloqueadas renderizam de novo no `dragstart` e no `dragend`.

```ts
// apps/app/.../boards/(stores)/boardDragStore.ts
type BoardDragState = {
    dragging: DraggedCard | null;
    /** Columns the dragged card may not enter, with the column title of the stage it must finish first. */
    blockedColumns: Readonly<Record<string, string>>;
    // ...
    start: (card: CardDTO, blockedColumns?: Readonly<Record<string, string>>) => void;
};

const initialState = { dragging: null, dropColumnId: null, arrived: null, blockedColumns: {} };
// start grava blockedColumns; end e reset voltam a {}
```

```ts
// apps/app/.../boards/(components)/moveRefusal.ts  (novo)
import { type BoardConfig, stageOrderRefusal, type StageOrderRefusal } from "@repo/kanban-contract";
import type { CardDTO } from "@repo/sdk/src/types";
import { type BoardScreenColumn, moveTargetOf } from "./groupCardsByColumn";

export function moveRefusalOf(
    card: Pick<CardDTO, "lane" | "stageKey" | "lastRun">,
    column: BoardScreenColumn,
    config: BoardConfig
): StageOrderRefusal | null {
    const target = moveTargetOf(column);
    return target === null ? null : stageOrderRefusal(card, target, config);
}

/** Column id → title of the stage to finish first, for every column the card may not enter. */
export function blockedColumnsOf(
    card: Pick<CardDTO, "lane" | "stageKey" | "lastRun">,
    columns: readonly BoardScreenColumn[],
    config: BoardConfig
): Record<string, string> {
    const blocked: Record<string, string> = {};
    for (const column of columns) {
        const refusal = moveRefusalOf(card, column, config);
        if (refusal !== null) {
            blocked[column.id] =
                config.stages.find((stage) => stage.key === refusal.pendingStageKey)?.column ??
                refusal.pendingStageKey;
        }
    }
    return blocked;
}
```

### 7.3 Pseudo-diffs

```tsx
// BoardColumns.tsx
type BoardColumnsProps = { ...; config: BoardConfig; };

function canDropOn(state: Pick<BoardDragState, "dragging" | "blockedColumns">, column, canTrigger) {
    return (
        state.dragging !== null &&
        moveTargetOf(column) !== null &&
        !(column.id in state.blockedColumns) &&
        (column.lane !== "stage" || canTrigger) &&
        (column.lane === "tasks" || !isCardInColumn(state.dragging, column))
    );
}
// as duas chamadas (linhas 169 e 353) passam useBoardDragStore.getState()

const latest = useLatest({ columns, canTrigger, onMove, onReorder, config });

// onCardDragStart
start(card, blockedColumnsOf(card, screenColumns, latest.current.config));

// dropOn, antes de arrive/move: repete a regra com o card mais novo do poll
if (target && moveRefusalOf(card, column, configNow) === null && ...) { ... }

// ColumnCard repassa config ao CardMoveMenu
```

```tsx
// BoardColumn.tsx
const blockedBy = useBoardDragStore((state) => state.blockedColumns[column.id] ?? null);
// section: data-drop-blocked, classe do corpo com opacity-40 quando blockedBy !== null
// ColumnSubtitle recebe blockedBy e mostra o motivo no lugar do subtítulo
```

```tsx
// CardMoveMenu.tsx: prop nova config: BoardConfig
for (const column of columns) {
    const target = moveTargetOf(column);
    if (
        !target ||
        isCardInColumn(card, column) ||
        (target.lane === "stage" && !canTrigger) ||
        stageOrderRefusal(card, target, config) !== null
    ) {
        continue;
    }
    // ...
}
```

`BoardListView.tsx` recebe `config` e repassa ao `CardMoveMenu` (linhas 219 e 318). `BoardClient.tsx`
passa `config={board.config}` às duas visões (linhas 224 e 239). A referência do config vem do cache do
React Query, então não quebra o `memo` do `ColumnCard`.

### 7.4 Erro vindo da API

Se o poll mudou o card entre o arraste e a confirmação, a API recusa com `CARD_STAGE_OUT_OF_ORDER`. O
diálogo de disparo (`triggerMutation`, `useBoardCardCrud.tsx:182`) e a de mover (`moveMutation`, linha
149) já tratam o erro pelo `rollback`/`showError` do hook (linha 75), que passa pelo `apiErrors`; só falta a
tradução. O `desenvolvedor` confirma que o `onError` das duas chega ao toast com o código novo.

## 8. i18n (pt-br)

```ts
// packages/internationalization/translations/packages/shared/utils.ts, bloco CARD_*
CARD_STAGE_OUT_OF_ORDER:
    "Este card ainda não pode ir para essa coluna. Termine a etapa atual antes de seguir; voltar para uma etapa anterior continua livre.",
```

```ts
// packages/internationalization/translations/apps/app/pages/common/boards.ts, board.columns (linha 286)
outOfOrder: "Termine {column} antes",
```

Rodar a skill `/i18n-sync`; o `apps/api/__tests__/apiErrorCodesTranslated.test.ts` cobra a chave nova.

## 9. Kit e docs

- `kit/.kanban/board.yml`, depois do bloco `discard`:

  ```yaml
  # Ordem das etapas. sequential (padrão): o card só entra na primeira etapa a partir de Tarefas e só segue
  # para a próxima quando a atual terminou com sucesso; voltar para uma etapa anterior é livre, e Concluído
  # só vem de Tarefas ou da última etapa. O descarte com discard.via não passa por essa regra.
  # free deixa arrastar o card para qualquer coluna.
  # flow:
  #   order: sequential
  ```

  Sem subir `KIT_VERSION`: o `board.yml` é modelo (`kit/apply.mjs:149` não sobrescreve o que existe) e
  fica fora do digest do `kitSync.test.ts`.
- `.kanban/board.yml` deste repositório: sem mudança (o padrão já é `sequential`).
- `docs/board/IMPORT.md`, tabela de campos: linha `flow.order` | `sequential` | `sequential` ou `free`; com
  `sequential`, a pessoa só leva o card para a etapa seguinte depois que a atual terminou com sucesso.
- `docs/board/ARCHITECTURE.md`, depois das regras de transição: um parágrafo com a regra da pessoa
  (mesmo texto do kit, mais o código `CARD_STAGE_OUT_OF_ORDER` e as entradas que não passam pela regra).

## 10. Testes (Vitest)

Todos no nível unitário; nenhum precisa de emulador, porque nada de consulta, índice ou regra do Firestore
muda.

| Nível | Arquivo | O que prova |
|-------|---------|-------------|
| contrato | `packages/kanban-contract/__tests__/cardFlow.test.ts` (novo) | A tabela da §4.3 inteira com `it.each`, mais `flowOrderOf` com `flow` ausente |
| contrato | `packages/kanban-contract/__tests__/boardConfig.test.ts` | `flow.order` padrão `sequential`; aceita `free`; recusa outro valor com issue `not_allowed` |
| API (função pura) | `apps/api/__tests__/orchestratorDecide.test.ts` | `planTrigger` sem `trigger` de Tarefas para a segunda etapa → `CARD_STAGE_OUT_OF_ORDER`/409; com `discard` para a etapa `via` a partir da primeira → ok; `cycle`, `answer`, `pr_comment` não recusam; o teste existente "runs the same stage again" (linha 162) continua passando porque chama `decideTrigger` sem `enforceOrder` |
| API (função pura) | `apps/api/__tests__/cardMove.test.ts` | Todas as chamadas ganham o config; Concluído recusado de etapa do meio, aceito de Tarefas e da última; `free` aceita tudo |
| app (componente) | `apps/app/__tests__/boardColumnsMove.test.tsx` | Menu de card em Tarefas sem "Mover para Executando"; drop de Tarefas na segunda etapa não chama `onMove` e a coluna tem `data-drop-blocked` com "Termine Análise antes"; card com `lastRun` `success` na etapa oferece a seguinte. Os testes das linhas 296 e 321 mudam de lista esperada, ou passam a usar um config `free` onde o assunto é a reordenação |
| app (store) | `apps/app/__tests__/boardDragStore.test.ts` | `start` grava `blockedColumns`; `end` e `reset` limpam |
| app (render) | `apps/app/__tests__/boardRenderCounts.test.tsx` | O fixture passa a declarar `flow: { order: "free" }` nos cenários 1 a 4, que medem o arraste em si; cenário novo com `sequential`: no `dragstart` renderizam só o card arrastado, a coluna de origem e as colunas bloqueadas, nenhum outro card |

## 11. Decisões tomadas sem você

| # | Decisão | Regra |
|---|---------|-------|
| D1 | A regra só vale para entrada de pessoa: `trigger` ausente (rota `runs`) ou `drag`. Ciclo, resposta, PR, retentativa e `discard` ficam de fora pelo gatilho, não por exceção espalhada. | spec + menor impacto |
| D2 | "Esperando aprovação" é o card já na etapa seguinte (`isAwaitingApproval`, `run.ts:350`). Aprovar é rodar a mesma coluna; pular dela para a outra é recusado até ela rodar. A frase da spec "o card parado esperando aprovação, por exemplo" descreve o mesmo comportamento do ponto de vista da pessoa. | padrão do repo |
| D3 | Concluído a partir da última etapa vale para qualquer resultado da última run, como a spec diz ("só a partir da última"), sem exigir `success`. | spec |
| D4 | Concluído é posterior a toda etapa: dele o card pode voltar a qualquer etapa ou a Tarefas. | spec (retrocesso livre) |
| D5 | Card numa etapa que saiu do `board.yml` não tem ordem a cumprir: a regra não recusa. | menor impacto |
| D6 | Card sem `lastRun` na etapa atual (reaberto, por exemplo) pode rodar a etapa ou voltar, mas não avançar. | padrão do repo |
| D7 | O motivo aparece como texto na coluna apagada, não em tooltip, porque o arraste nativo não dispara hover. Mesmo texto para todo caso: "Termine {coluna} antes", com a coluna da etapa que falta. | spec (motivo visível) + padrão do repo |
| D8 | O menu "Mover" esconde os destinos inválidos no kanban e na lista, no desktop e no celular, porque é o mesmo componente. | spec |
| D9 | `flow.order` fica só no `board.yml`; sem override na Configuração e sem linha nova no resumo de regras. | menor impacto |
| D10 | Sem `KIT_VERSION` novo: só o modelo comentado do `board.yml` muda. | padrão do repo |
| D11 | O `boardRenderCounts` mede o arraste com `free` e ganha um cenário próprio para `sequential`, em vez de afrouxar as contagens existentes. | padrão do repo |

## 12. O que o `/test` vai percorrer

Ambiente: `pnpm emulators` + `pnpm seed` + `pnpm dev`, board `sample-app` com o executor `fake`. Temas claro
e escuro; desktop (1440 px) e celular (390 px).

1. **Tarefas → terceira coluna (desktop).** Arrastar um card pronto de Tarefas: Análise aceita (destaque
   tracejado); Executando, Revisando, Testando e Aguardando PR ficam apagadas com "Termine Análise antes";
   soltar numa delas não abre o diálogo de disparo. Concluído aceita.
2. **API direta.** `POST /boards/:id/cards/:slug/runs` com `stageKey: "review"` para um card em Tarefas,
   pela aba de rede ou `curl` com o cookie da sessão de dev → 409 `CARD_STAGE_OUT_OF_ORDER`.
3. **Etapa com `success`.** Levar um card por Análise com a aprovação do plano ligada no board: ele para em
   Executando esperando aprovação. Arrastar: Executando é a própria coluna (aprovar pelo botão), Revisando
   fica apagada com "Termine Executando antes". Aprovar, esperar o fake terminar e ver o card avançar.
4. **Etapa `failed`.** Forçar falha no executor fake (o mesmo recurso do teste E2E
   `boardFlow.spec.ts:229`): a coluna seguinte fica apagada; Tarefas e etapas anteriores aceitam.
5. **Concluído.** Card numa etapa do meio: Concluído apagado. Card em Aguardando PR: Concluído aceita.
6. **Menu "Mover" (390 px).** O menu de um card em Tarefas lista só "Mover para Análise" e "Mover para
   Concluído" (além de reordenar e descartar).
7. **`flow.order: free`.** Declarar no `board.yml` do `sample-app` no emulador, recarregar a configuração e
   repetir o passo 1: nenhuma coluna apagada.
8. **Descarte com `discard.via`.** Num board com `discard: { via: <última etapa> }`, descartar um card na
   primeira etapa: o card vai para a etapa de registro sem `CARD_STAGE_OUT_OF_ORDER`. Se o seed não tiver um
   board com `via`, o QA registra que este caso ficou coberto só pelo teste de `planTrigger`.
9. **Contraste.** O texto "Termine … antes" em `text-muted-foreground` sobre a coluna, nos dois temas,
   medido (WCAG AA para texto pequeno).

## 13. Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **De Tarefas, só a primeira etapa ou Concluído**
  Com `flow.order` ausente ou `sequential`, um card pronto em Tarefas entra só na primeira etapa do
  `board.yml` ou vai para Concluído. Arrastar para qualquer outra etapa não abre o diálogo de disparo, e a
  coluna aparece apagada com "Termine {primeira etapa} antes" enquanto o card é arrastado. Um card que não
  está pronto continua recebendo `CARD_NOT_READY` antes da regra de ordem.

- [ ] **A API recusa a entrada fora de ordem**
  `POST /boards/:id/cards/:slug/runs` para uma etapa depois da que o card alcança responde 409 com
  `{ error: { code: "CARD_STAGE_OUT_OF_ORDER" } }`, sem criar run nem mudar o card. O mesmo vale para
  `POST .../move` com `lane: "done"` a partir de uma etapa que não é a última. O app mostra a tradução do
  `apiErrors` quando a recusa vem da API (por exemplo, se o card mudou depois do início do arraste).

- [ ] **Seguir para a próxima só depois de `success`**
  Um card cuja última run na etapa atual terminou com `success` (`status: finished`) aceita ir para a etapa
  seguinte, e só para ela. Com a última run `failed`, `needs_input`, `needs_rework`, parada pela pessoa ou
  sem run nenhuma na etapa atual, a etapa seguinte fica apagada com "Termine {etapa atual} antes". Duas
  etapas à frente sempre são recusadas.

- [ ] **Rodar de novo e voltar continuam livres**
  O card pode rodar a mesma etapa de novo ("Rodar de novo" e "Aprovar" não mudam) e ir para qualquer etapa
  anterior ou para Tarefas, seja qual for o resultado da última run. De Concluído, o card pode voltar para
  qualquer etapa ou para Tarefas. O card com run ativa continua preso com `CARD_RUN_ACTIVE`.

- [ ] **Card esperando aprovação**
  O card que terminou a etapa N com `success` e para na etapa N+1 esperando aprovação aprova pela própria
  coluna (gatilho `approve`). Arrastá-lo para N+2 é recusado com "Termine {N+1} antes", porque N+1 ainda não
  rodou.

- [ ] **Concluído só da última etapa**
  A partir de uma etapa, Concluído aceita o card só quando ele está na última etapa do `board.yml`, com
  qualquer resultado da última run. De Tarefas, Concluído continua aceitando (trabalho feito fora do board).
  De etapa do meio, o pedido volta `CARD_STAGE_OUT_OF_ORDER` e a coluna aparece apagada.

- [ ] **`flow.order: free` mantém o comportamento atual**
  Com `flow: { order: free }` no `board.yml`, nenhuma coluna fica apagada, o menu oferece todas as colunas
  como hoje e a API não recusa por ordem. Um valor diferente de `sequential` e `free` aparece como problema
  do `board.yml` no painel (regra `not_allowed`). Board importado antes desta mudança passa a valer como
  `sequential` sem migração.

- [ ] **O descarte com `discard.via` pula as etapas do meio**
  Num board com `discard.via`, descartar um card numa etapa anterior à de registro leva o card a ela sem a
  recusa `CARD_STAGE_OUT_OF_ORDER`, pela pessoa (`POST .../discard`) e pelo agente (`outcome: discarded`).
  Reabrir um card descartado o recoloca na etapa de origem sem passar pela regra.

- [ ] **Ciclo e gatilhos de PR não mudam**
  O ciclo continua puxando o card de Tarefas para a primeira etapa e andando por `resolveTransition`; a
  revisão de uma decisão do ciclo volta à etapa indicada. `pr_comment`, `pr_conflict` e `pr_checks`
  continuam rodando na etapa de PR, e as retentativas automáticas seguem iguais.

- [ ] **Menu "Mover" só com destinos válidos**
  No kanban e na lista, em desktop e em 390 px, o menu "Mover" de cada card lista só as colunas que a regra
  aceita, além de reordenar, descartar e reabrir quando cabem. Um card sem nenhum destino válido e sem
  outra ação não mostra o menu, como hoje.

- [ ] **Coluna bloqueada legível nos dois temas**
  Durante o arraste, a coluna bloqueada mostra o corpo apagado, o cabeçalho legível e o motivo com ícone de
  cadeado no lugar do subtítulo, em tema claro e escuro. O cursor indica que o drop não é permitido e soltar
  ali não faz nada. Ao terminar o arraste (drop ou Esc), todas as colunas voltam ao normal.

- [ ] **Sem render a mais no arraste**
  No `dragstart`, só o card arrastado, a coluna de origem e as colunas bloqueadas renderizam de novo; os
  cards das outras colunas não. As contagens do `boardRenderCounts.test.tsx` para `free` continuam as de
  hoje.

## 14. Ordem de implementação e commits

1. `feat(kanban-contract): add flow.order to board.yml` (`boardConfig.ts` + teste)
2. `feat(kanban-contract): add stage order rule for person moves` (`cardFlow.ts`, `index.ts`, `cardFlow.test.ts`)
3. `feat(api): refuse out-of-order stage starts` (`decide.ts` + `orchestratorDecide.test.ts`)
4. `feat(api): restrict moves to Done to the last stage` (`card-move.ts`, rota `move`, `cardMove.test.ts`)
5. `feat(app): block out-of-order columns while dragging` (`boardDragStore.ts`, `moveRefusal.ts`, `BoardColumns.tsx`, `BoardColumn.tsx`, `BoardClient.tsx` + testes do store, das colunas e de render)
6. `feat(app): list only valid destinations in the move menu` (`CardMoveMenu.tsx`, `BoardListView.tsx` + teste do menu)
7. `feat(internationalization): add out-of-order copy` (`apiErrors` + `board.columns.outOfOrder`)
8. `docs(claude): document flow.order in the board kit` (`kit/.kanban/board.yml`)
9. `docs(board): describe the stage order rule` (`docs/board/IMPORT.md`, `docs/board/ARCHITECTURE.md`)
10. `docs(features): sequential-flow` (artefatos do fluxo, por último)

O app compila só depois do commit 7 se o `BoardColumn` ler `board.columns.outOfOrder`; se o revisor
preferir commits que compilam um a um, o 7 sobe antes do 5.

## 15. Env e config

Nenhuma variável nova. O único config novo é `flow.order` no `board.yml`, com padrão.

## 16. Riscos

- Muda o comportamento deste board e dos importados: quem arrastava direto para Executando passa por
  Análise. A saída é `flow.order: free`, e a mensagem de recusa explica.
- O card que falha numa etapa fica sem caminho para a frente até ela passar. "Rodar de novo" e "Descartar"
  continuam lá.
- O estado bloqueado é calculado no início do arraste. Se o poll mudar o card no meio, a tela pode aceitar
  um drop que a API recusa (toast com o motivo) ou apagar uma coluna que já aceitaria. O `dropOn` repete a
  regra com o card mais novo para reduzir a janela.
