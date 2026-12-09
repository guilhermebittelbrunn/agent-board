# Plano: lista de runners mais enxuta, com o board de cada um, e descarte das tarefas com status fora do fluxo

- Spec: [`specs/features/melhoras-gerais-em-ui-ux.md`](../../../../specs/features/melhoras-gerais-em-ui-ux.md)
- Branch: `feat/melhoras-gerais-em-ui-ux`
- Modo: board, dentro de um ciclo. As decisões em aberto foram tomadas pela escada
  `cycle-policy` → spec → padrão do repo → menor impacto e estão na seção 11.

## 1. Contexto

A tarefa tem duas partes independentes, que tocam arquivos diferentes e podem ser commitadas em separado.

1. **Lista de runners da barra superior** (`RunnersStatus`): o cabeçalho com título e explicação só aparece
   quando a pessoa não tem runner cadastrado ou nenhum está online; a linha de versão sai de cada runner; cada
   runner online com execução mostra, abaixo do selo de status, um selo por board distinto em que está rodando.
2. **Grupo "Status fora do fluxo" de Não prontas**: cada linha ganha a ação Descartar e o título do grupo
   ganha "Descartar todas". As duas abrem o diálogo de descarte que o menu do card já usa, com o motivo
   preenchido e editável, e só aparecem para quem tem o papel `trigger`.

### Corte de MVP (da spec, não re-litigado)

- Título e explicação da lista só sem runner cadastrado ou com todos offline.
- Sai a linha de versão (`version` e `versionUnknown`). O aviso "Desatualizado" e o comando de atualizar ficam.
- Selo de board abaixo do selo de status, um por board distinto, com a mesma largura do selo de status, nome
  cortado com reticências e inteiro na dica e no nome acessível. Runner parado ou offline não mostra selo.
- Descartar por linha e "Descartar todas" no título do grupo `status`, no kanban e na visão Lista, só para
  o papel `trigger`.
- Motivo preenchido e editável: "Status <status> fora do fluxo do board" na linha; um texto sem status no
  lote. O motivo continua obrigatório.
- Regras de descarte de hoje (`discard.via`, recusas traduzidas). No lote, uma recusa não desfaz os
  descartes anteriores, e o aviso final diz quantos foram e quais ficaram, com o motivo de cada recusa.

### Fora de escopo

- Descartar a partir dos outros grupos de Não prontas.
- Descarte automático pela sincronização.
- Mudar o arquivo da spec no repositório ao descartar (além do que `discard.via` já faz).
- A lista de runners em Minhas credenciais (`RunnerList.tsx`).
- Rota nova de descarte em lote (decisão D4).

### Apps e pacotes impactados

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Nenhum. |
| `packages/sdk` | `RunnerCurrentRunDTO` ganha `boardName: string \| null`. |
| `apps/api` | `GET /runners` lê os boards das execuções ativas num único `getAll` e preenche `boardName`. |
| `apps/app` | `RunnersStatus`; helper `runnerBoards`; `NotReadyCards` com as duas ações; `DiscardCardDialog` e `useCardDiscardDialogs` aceitam vários cards e motivo inicial; `useBoardCardCrud` ganha `discardManyMutation`; `BoardClient` repassa os callbacks. |
| `packages/internationalization` | Saem `runners.version` e `runners.versionUnknown`; entram as chaves da seção 8. |
| Infra/env | Nenhuma. Nenhum índice, regra do Firestore ou variável nova. |

### Papel no board

- Lista de runners: recurso da pessoa (`requireSessionApi`), sem papel de board.
- Descarte: `requireBoardApi("trigger", ...)` em
  `apps/api/app/(routes)/boards/[id]/cards/[slug]/discard/route.ts:15-17`. No app, `useCardDiscardDialogs`
  devolve os callbacks só com `canTrigger` (`useCardDiscardDialogs.tsx:76-77`), e o `BoardClient` calcula
  `canTrigger` pelo papel efetivo (`BoardClient.tsx:295-301`, `canTriggerStages(board.access.effectiveRole)`).
  As duas ações novas dependem desses mesmos callbacks: quem não pode disparar não as vê, e a API recusa a
  chamada direta.

## 2. Mapa do que existe (evidência)

### 2.1 Lista de runners

- `apps/app/shared/components/runners/RunnersStatus.tsx:250-255`: cabeçalho fixo com `runnersCopy.title` e
  `runnersCopy.description`, sempre renderizado.
- `RunnersStatus.tsx:157-161`: linha de versão (`version` / `versionUnknown`). `:162-164`: aviso
  "Desatualizado", que fica.
- `RunnersStatus.tsx:136-150`: linha do nome com o `Badge` de status (`dot`, `pulse` quando há execução,
  `success`/`neutral`).
- `RunnersStatus.tsx:200-201`: `availability.tone === "offline"` quando nenhum runner está online
  (`shared/lib/runnerAvailability.ts:15-27`). É a condição "nenhum online" que a spec pede.
- `packages/sdk/src/types/board/runner.ts:3-9`: `RunnerCurrentRunDTO` sem nome de board.
- `apps/api/app/(routes)/runners/route.ts:6-22`: lista os runners (`listByUser`), lê as execuções em lote
  (`findRunsByIds`, um `getAll`) e monta o DTO com `toRunnerDTO`.
- `apps/api/(shared)/mappers/runner.mapper.ts:120-146`: `toRunnerDTO` filtra `run.active` e monta
  `currentRuns`.
- `apps/api/(shared)/repositories/board.repository.ts:147-162`: `listByIds(ids)` já existe. Ele deduplica os
  ids, ignora id inválido, lê tudo num único `db.getAll` e pula board apagado (`deletedAt != null`) ou
  inexistente. Com lista vazia, devolve `[]` sem ler nada.
- O run não guarda o nome do board (`run.mapper.ts:31-81`). Guardar exigiria mexer em toda escrita de run e
  ainda tratar runs antigos; a leitura em lote resolve com custo baixo (seção 3).
- O runner só recebe execuções que o próprio dono disparou (`runner.repository.ts:345` e o filtro
  `triggeredBy.userId` em `:396`). Ou seja, o nome exposto é de um board em que a pessoa disparou a etapa.
- Polling: 120 s com a lista fechada e 15 s com ela aberta (`RunnersStatus.tsx:26-27`).

### 2.2 Não prontas e descarte

- `.../boards/(components)/notReadyGroups.ts:16-37`: o grupo `status` reúne cards com
  `blockers[0].reason === "status_blocked"`; o bloqueio traz o `status` cru
  (`packages/kanban-contract/src/backlogApproval.ts:44-48`).
- `.../boards/(components)/NotReadyCards.tsx:37-89`: linha com título, motivo, selo de status e Aprovar.
  `:101-120`: `GroupTitle`. `:159-168`: grupos não colapsáveis renderizam um `h3` com o título.
- `NotReadyCards.tsx:30-33`: `NotReadyActions` é `Omit<NotReadyCardsProps, "cards" | "boardsDictionary" |
  "cardHref">`. `BoardColumns.tsx:392-397` e `BoardListView.tsx:287-294` fazem `{...notReady}`. Prop opcional
  nova em `NotReadyCardsProps` chega às duas visões sem tocar nesses dois arquivos.
- `BoardClient.tsx:162-167`: monta o objeto `notReady`. `:496-500`: `useCardDiscardDialogs`. `:595`: passa
  `discardDialogs.onDiscard` ao `BoardScreen`.
- `useCardDiscardDialogs.tsx:32-55`: estado `discarding: CardDTO | null`; `discard` chama
  `discardMutation.mutateAsync` e anuncia `discarded` ou `discardStarted`.
- `DiscardCardDialog.tsx:50-60`: `defaultValues: { reason: "" }` e reset para `""` ao fechar. Não aceita motivo
  inicial. `:88-92`: descrição com `descriptionVia` quando o board tem `discard.via`.
- `useBoardCardCrud.tsx:231-242`: `discardMutation` chama `apiClient.boardCard.discard`, guarda o card no cache
  e mostra o erro em toast pelo `onError`.
- `packages/sdk/src/actions/boardCard/action.ts:281-293`: `discard(boardId, slug, { reason })` → `CardDTO`.
- `apps/api/(shared)/lib/card-discard.ts:28-97`: `discardCardByPerson` checa `cardDiscardRefusal`, grava direto
  ou chama `triggerStage` com `trigger: "discard"`. Na fila, `triggerStage` não recusa por falta de vaga: a
  execução espera (`orchestrator.ts:99-135`).
- `packages/kanban-contract/src/cardDiscard.ts:71-87`: `cardDiscardRefusal` aceita a raia `tasks` e recusa
  card com execução ativa (`CARD_RUN_ACTIVE`) ou PR aberto (`CARD_HAS_OPEN_PULL_REQUEST`). Os códigos já
  estão em `apiErrors` (`translations/packages/shared/utils.ts:113-140`).
- `CardMoveMenu.tsx:136-143`: o menu só oferece Descartar quando `cardDiscardRefusal(card) === null`.
- `packages/kanban-contract/src/boardLanes.ts:80-98`: `backlogPlacement` devolve `null` para card em
  `discarded`, então a sincronização deixa o card onde está.
- `apps/api/proxy.ts:39-70`: toda mutação conta no orçamento padrão de 60 por minuto por endereço e ator. Um
  lote acima disso recebe `AUTH_RATE_LIMITED` nas últimas chamadas, e o relatório parcial mostra essa recusa.

## 3. Dados (Firestore)

Nenhum campo, coleção ou índice novo. A única mudança é uma leitura a mais em `GET /runners`:

| Situação | Leituras antes | Leituras depois |
|----------|----------------|-----------------|
| Nenhum runner rodando | runners | runners (o `listByIds([])` não lê nada) |
| 1 execução | runners + 1 run | runners + 1 run + 1 board |
| 2 execuções no mesmo board | runners + 2 runs | runners + 2 runs + 1 board |
| 2 execuções em 2 boards | runners + 2 runs | runners + 2 runs + 2 boards |

O teto é `RUNNER_MAX_SLOTS` (4, `packages/kanban-contract/src/runner.ts:171`) boards distintos por runner.
Com a lista fechada, o poll é a cada 120 s: 30 leituras por hora por board em uso. Com a lista aberta, 240
por hora. O polling para sem foco e sem interação (`firestore-read-budget`). O custo só existe enquanto há
etapa rodando, e cada etapa já gasta leituras de run em todo poll.

## 4. Contrato `@repo/sdk`

```ts
// packages/sdk/src/types/board/runner.ts
export type RunnerCurrentRunDTO = {
    kind: RunKind;
    boardId: string;
    /** `null` when the board is gone or could not be read. */
    boardName: string | null;
    cardId: string;
    slug: string;
    stageKey: string;
};
```

Campo obrigatório e anulável, como os outros do DTO. Quem constrói o tipo à mão: os testes
`apps/app/__tests__/runnersStatus.test.tsx:42-48,198-204`, `runnerList.test.tsx:71,102` e os fixtures que
`cardNextStep.test.tsx` e `runnerListStatusIcons.test.tsx` usarem. O `typecheck` do app aponta cada um. Sem
action nova.

## 5. API (`apps/api`)

### 5.1 `GET /runners`

Mesma rota, mesmo guard (`requireSessionApi`), mesmo formato `{ data: RunnerDTO[] }`.

```ts
// apps/api/app/(routes)/runners/route.ts
export const GET = requireSessionApi(async (_req, ctx) => {
    const now = new Date();
    const runners = await runnerRepository.listByUser(ctx.profile.id);
    const runs = await runnerRepository.findRunsByIds(
        runners.flatMap((runner) => runner.currentRunIds)
    );
+   const boards = await boardRepository.listByIds(
+       [...runs.values()].filter((run) => run.active).map((run) => run.boardId)
+   );
+   const boardNames = new Map(boards.map((board) => [board.id, board.name]));
    const data = runners
        .sort(...)
        .map((runner) =>
            toRunnerDTO(
                runner,
                runner.currentRunIds.flatMap((runId) => runs.get(runId) ?? []),
-               now
+               now,
+               boardNames
            )
        );
    return Response.json({ data });
});
```

```ts
// apps/api/(shared)/mappers/runner.mapper.ts
export function toRunnerDTO(
    runner: RunnerRecord,
    runs: RunRecord[],
-   now: Date
+   now: Date,
+   boardNames: ReadonlyMap<string, string>
): RunnerDTO {
    ...
        currentRuns: runs
            .filter((run) => run.active)
            .map((run) => ({
                kind: run.kind,
                boardId: run.boardId,
+               boardName: boardNames.get(run.boardId) ?? null,
                cardId: run.cardId,
                ...
```

Resposta de exemplo (trecho):

```json
{
  "data": [
    {
      "id": "r1",
      "name": "mac-studio",
      "online": true,
      "slots": 2,
      "currentRuns": [
        { "kind": "card", "boardId": "acme--app", "boardName": "acme/app", "cardId": "acme--app__login", "slug": "login", "stageKey": "develop" },
        { "kind": "audit", "boardId": "acme--api", "boardName": null, "cardId": "", "slug": "", "stageKey": "audit" }
      ]
    }
  ]
}
```

### 5.2 Códigos de erro

Nenhum código novo. O descarte em lote reusa `POST /boards/[id]/cards/[slug]/discard` card a card, com os
códigos de hoje (`CARD_NOT_FOUND` 404, `CARD_ALREADY_DISCARDED`/`CARD_NOT_DISCARDABLE`/`CARD_RUN_ACTIVE`/
`CARD_HAS_OPEN_PULL_REQUEST` 409, `VALIDATION_FAILED` 400, `AUTH_RATE_LIMITED` 429, o 403 do guard e as
recusas de `triggerStage` com `discard.via`).

### 5.3 O que não muda

A rota de descarte, `discardCardByPerson`, o contrato e as regras de colocação na sincronização.

## 6. Front (`apps/app`)

### 6.1 Telas

- `Tela · lista de runners (popover da barra superior) · estados: carregando (nada renderizado até a primeira
  resposta, como hoje), vazio (título + explicação + "nenhum runner registrado"), erro (nada renderizado, como
  hoje), cheio (runners sem cabeçalho, com selos de board nos que rodam)`. Reusa `Popover`, `Badge`, `Button`.
- `Tela · grupo "Status fora do fluxo" em Não prontas (kanban e Lista) · estados: carregando (skeleton do board,
  inalterado), vazio (grupo some), erro (toast da recusa num card só; relatório no diálogo no lote), cheio
  (linhas com Descartar e título com "Descartar todas")`. Reusa `Button`, `Dialog`, `HookFormTextarea`.

Nenhuma animação nova. O popover, o diálogo e o selo `pulse` mantêm o motion que já têm, então a auditoria
de motion não se aplica. Sem referência visual externa (sem MCP da Uizze); a direção é a da `design-overhaul`,
sem troca de paleta, fonte ou acento.

### 6.2 Lista de runners

Helper puro novo, `apps/app/shared/lib/runnerBoards.ts`:

```ts
import type { RunnerDTO } from "@repo/sdk/src/types";

export type RunnerBoard = { boardId: string; boardName: string };

/** The distinct boards an online runner is running on, in run order; none for an idle or offline runner. */
export function runnerBoards(runner: RunnerDTO): RunnerBoard[] {
    if (!runner.online) {
        return [];
    }
    const boards = new Map<string, string>();
    for (const run of runner.currentRuns) {
        if (run.boardName !== null && !boards.has(run.boardId)) {
            boards.set(run.boardId, run.boardName);
        }
    }
    return [...boards].map(([boardId, boardName]) => ({ boardId, boardName }));
}
```

Pseudo-diff de `RunnersStatus.tsx`:

```tsx
+const STATUS_COLUMN_CLASS = "w-24";

 function RunnerRow(...) {
+    const boards = runnerBoards(runner);
     return (
-        <li className="flex flex-col gap-1 px-4 py-3">
-            <div className="flex items-center justify-between gap-2">
-                <span ...>{runner.name}</span>
-                <Badge dot pulse=... variant=...>...</Badge>
-            </div>
-            <RunnerActivity ... />
-            <p className="text-muted-foreground text-xs">{version...}</p>
-            {takesDiscoveries(runner) ? null : <p ...>{outdated}</p>}
-        </li>
+        <li className="flex items-start justify-between gap-3 px-4 py-3">
+            <div className="flex min-w-0 flex-col gap-1">
+                <span ...>{runner.name}</span>
+                <RunnerActivity ... />
+                {takesDiscoveries(runner) ? null : <p ...>{outdated}</p>}
+            </div>
+            <div className={cn("flex shrink-0 flex-col gap-1", STATUS_COLUMN_CLASS)}>
+                <Badge className="w-full" dot pulse=... variant=...>...</Badge>
+                {boards.map((board) => (
+                    <Badge className="w-full justify-start" key={board.boardId} title={board.boardName} variant="outline">
+                        <span className="sr-only">{fill(runnersCopy.boardBadge, { name: board.boardName })}</span>
+                        <span aria-hidden className="min-w-0 truncate">{board.boardName}</span>
+                    </Badge>
+                ))}
+            </div>
+        </li>
     );
 }

 export default function RunnersStatus() {
     ...
+    const showIntro = ordered.length === 0 || isOffline;
     ...
-                <div className="flex flex-col gap-0.5 border-b px-4 py-3">
-                    <p className="font-semibold text-sm">{runnersCopy.title}</p>
-                    <p className="text-muted-foreground text-xs">{runnersCopy.description}</p>
-                </div>
+                {showIntro ? (
+                    <div className="flex flex-col gap-0.5 border-b px-4 py-3"> ...igual... </div>
+                ) : null}
```

Pontos de atenção:

- `Badge` tem `w-fit` na base (`packages/design-system/components/ui/badge.tsx:7`); o `cn` com `tailwind-merge`
  troca por `w-full`. O `Badge` já tem `overflow-hidden` e `whitespace-nowrap`; o `truncate` no `span` interno
  com `min-w-0` corta com reticências.
- O nome completo fica no `title` (dica ao passar o ponteiro) e no `span` `sr-only` ("No board <nome>"). O
  texto visível cortado é `aria-hidden` para o leitor não ler o nome duas vezes.
- A lista dentro do popover já tem `max-h-80 overflow-y-auto` (`RunnersStatus.tsx:261`); quatro selos por
  runner cabem nela.
- O selo de status continua com o mesmo conteúdo; só ganha largura fixa de `w-24` (decisão D6).
- Com o cabeçalho escondido, a borda inferior dele some junto. A lista começa direto no primeiro runner.

### 6.3 Ações em "Status fora do fluxo"

Helpers puros novos em `notReadyGroups.ts` (o teste dele já existe):

```ts
/** The cards of a not-ready group the API would let a person discard right now. */
export function discardableCards(group: NotReadyGroup): CardDTO[] {
    return group.cards.filter((card) => cardDiscardRefusal(card) === null);
}

/** The status the backlog blocked the card on, as written in its spec. */
export function blockedStatusOf(card: CardDTO): string {
    const [blocker] = card.blockers;
    return blocker?.reason === "status_blocked" ? blocker.status : (card.spec.status ?? "");
}
```

Pseudo-diff de `NotReadyCards.tsx`:

```tsx
 type NotReadyCardsProps = {
     ...
     onApprove: (card: CardDTO) => void;
+    /** Absent for who cannot trigger; the status group then draws no discard action. */
+    onDiscard?: (card: CardDTO, initialReason: string) => void;
+    onDiscardAll?: (cards: CardDTO[], initialReason: string) => void;
 };

 function NotReadyRow({ ..., card, discardable, onDiscard }) {
     ...
                 <BacklogApproveButton ... />
+                {discardable && onDiscard ? (
+                    <Button
+                        aria-label={fillMessage(notReadyCopy.discardAria, { title: card.title })}
+                        onClick={() => onDiscard(card, fillMessage(notReadyCopy.discardReason, { status: blockedStatusOf(card) }))}
+                        size="sm" type="button" variant="outline"
+                    >
+                        {notReadyCopy.discard}
+                    </Button>
+                ) : null}
 }
```

- A linha recebe `discardable` calculado no `GroupList`: `group.key === "status" && cardDiscardRefusal(card)
  === null`. O mesmo filtro do `CardMoveMenu.tsx:136`, para o botão não aparecer num card que a API recusaria.
- No grupo `status`, o `section` passa a ter um cabeçalho em linha:

```tsx
<section className="flex flex-col gap-2" key={group.key}>
    <div className="flex flex-wrap items-center justify-between gap-2 px-2">
        <h3 className="flex items-center gap-2 font-medium text-sm">
            <GroupTitle ... />
        </h3>
        {group.key === "status" && onDiscardAll && discardableCards(group).length > 0 ? (
            <Button
                aria-label={fillMessage(notReadyCopy.discardAllAria, { count: discardableCards(group).length })}
                onClick={() => onDiscardAll(discardableCards(group), notReadyCopy.discardAllReason)}
                size="sm" type="button" variant="ghost"
            >
                {notReadyCopy.discardAll}
            </Button>
        ) : null}
    </div>
    <GroupList ... />
</section>
```

  O botão fica fora do `h3`, então o nome acessível do título não muda e o teste
  `notReadyCards.test.tsx` que procura o heading pelo nome continua valendo.
- O `px-2` passa do `h3` para o `div`, para o alinhamento atual se manter.

### 6.4 Diálogo e hook

`DiscardCardDialog` passa a receber um pedido com um ou mais cards e o motivo inicial:

```ts
export type DiscardRefusal = { card: CardDTO; message: string };
export type DiscardOutcome = { discarded: number; total: number; refused: DiscardRefusal[] };
export type DiscardRequest = {
    cards: CardDTO[];
    initialReason: string;
    /** Set after a batch with refusals; the dialog then lists what stayed and why. */
    outcome: DiscardOutcome | null;
};

type DiscardCardDialogProps = {
-   card: CardDTO | null;
+   request: DiscardRequest | null;
    board: Pick<BoardViewDTO, "config">;
    isPending: boolean;
    boardsDictionary: BoardsDictionary;
-   onConfirm: (card: CardDTO, reason: string) => Promise<unknown>;
+   onConfirm: (cards: CardDTO[], reason: string) => Promise<unknown>;
    onCancel: () => void;
};
```

- `open={request !== null}`. O efeito de reset passa a
  `form.reset({ reason: request?.initialReason ?? "" })` sempre que `request` muda. O motivo vem preenchido e
  continua editável; o schema (`discardCardFormSchema.ts`) segue exigindo texto depois do `trim`, então campo
  apagado não confirma.
- Um card: título `discardDialog.title` com o título do card e descrição de hoje (`description` /
  `descriptionVia`).
- Dois ou mais: título `discardDialog.titleMany` com `{count}`; descrição `descriptionMany` ou, com
  `discard.via`, `descriptionViaMany` com `{stage}` e `{count}`, que diz quantas execuções serão disparadas.
- Com `outcome`, um bloco acima do formulário (`role="status"`, borda e fundo `warning` como o aviso de
  `BoardClient.tsx:182`) mostra `discardDialog.partial` (`{discarded}` de `{total}`) e uma lista
  `refusedItem` com título e motivo de cada card que ficou. O formulário fica para os que ficaram: a pessoa
  tenta de novo ou cancela.

`useCardDiscardDialogs`:

```ts
const [discarding, setDiscarding] = useState<DiscardRequest | null>(null);
const { discardMutation, discardManyMutation, reopenMutation } = useBoardCardCrud(boardId);
const recordStage = board ? findDiscardStage(board.config) : undefined;

const openDiscard = (cards: CardDTO[], initialReason = "") =>
    setDiscarding({ cards, initialReason, outcome: null });

const discard = async (cards: CardDTO[], reason: string) => {
    if (cards.length === 1) {
        ... o corpo atual de `discard`, com `cards[0]` ...
        return;
    }
    const outcome = await discardManyMutation.mutateAsync({ cards, reason });
    if (outcome.discarded > 0) {
        announce(fillMessage(recordStage ? cardCopy.discardStartedMany : cardCopy.discardedMany, {
            count: outcome.discarded, stage: recordStage?.column ?? "",
        }));
    }
    setDiscarding(outcome.refused.length === 0 ? null : {
        cards: outcome.refused.map((refusal) => refusal.card),
        initialReason: reason,
        outcome,
    });
};

return {
    onDiscard: canTrigger ? (card: CardDTO, initialReason?: string) => openDiscard([card], initialReason) : undefined,
    onDiscardAll: canTrigger ? openDiscard : undefined,
    onReopen: ...,
    dialogs: ... isPending={discardMutation.isPending || discardManyMutation.isPending} ...
};
```

O `onDiscard` mantém a assinatura `(card) => void` para quem já usa (`BoardColumns`, `BoardListView`,
`CardMoveMenu`); o segundo parâmetro é opcional.

Lógica do lote num helper puro, `.../boards/(components)/discardCards.ts`, para testar sem React Query:

```ts
/** Discards one card at a time; a refusal is kept and the next card still goes. */
export async function discardInOrder(
    cards: CardDTO[],
    discardOne: (card: CardDTO) => Promise<CardDTO>,
    describeError: (error: unknown) => string
): Promise<{ stored: CardDTO[]; outcome: DiscardOutcome }> {
    const stored: CardDTO[] = [];
    const refused: DiscardRefusal[] = [];
    for (const card of cards) {
        try {
            stored.push(await discardOne(card));
        } catch (error) {
            refused.push({ card, message: describeError(error) });
        }
    }
    return { stored, outcome: { discarded: stored.length, total: cards.length, refused } };
}
```

Sequencial de propósito: respeita o orçamento de 60 mutações por minuto melhor do que um disparo paralelo e
mantém a ordem da fila na timeline. A regra `noAwaitInLoops` está desligada no Ultracite
(`node_modules/ultracite/config/core/biome.jsonc:281`).

`useBoardCardCrud`, mutation nova ao lado de `discardMutation`:

```ts
export type DiscardManyInput = { cards: CardDTO[]; reason: string };

const discardManyMutation = useMutation({
    mutationFn: async ({ cards, reason }: DiscardManyInput) => {
        const { stored, outcome } = await discardInOrder(
            cards,
            (card) => apiClient.boardCard.discard(boardId, card.slug, { reason }),
            (error) => handleClientError(new FormattedError(error, locale))
        );
        for (const card of stored) {
            storeCard(card);
        }
        return outcome;
    },
    onSuccess: async (outcome) => {
        if (outcome.refused.length > 0) {
            await queryClient.invalidateQueries({ queryKey: cardsKey });
        }
    },
    onError: showError,
});
```

O `onError` só dispara em falha fora das chamadas (as recusas ficam no `outcome`). O motivo de cada recusa é o
texto do `apiErrors`, pelo mesmo `FormattedError` + `handleClientError` do toast de hoje.

### 6.5 `BoardClient.tsx`

```tsx
 type BoardScreenProps = {
     ...
     onDiscard?: (card: CardDTO) => void;
+    onDiscardAll?: (cards: CardDTO[], initialReason: string) => void;
     onReopen?: (card: CardDTO) => void;
 };

     const notReady: NotReadyActions = {
         backlog: board.config.backlog,
         canApprove: canPrioritize,
         approvingSlug,
         onApprove: onApproveSpec,
+        onDiscard,
+        onDiscardAll,
     };
 ...
+                        onDiscardAll={discardDialogs.onDiscardAll}
```

O `onDiscard` que chega ao `BoardScreen` passa a ter o tipo `(card, initialReason?) => void`.
`BoardColumns.tsx` e `BoardListView.tsx` não mudam.

## 7. Autorização e segurança

- A rota de descarte já exige `trigger` com papel efetivo (`requireBoardApi`), e cada chamada do lote passa
  por ela. O app esconde as ações sem `canTrigger`, mas a API é quem decide.
- `GET /runners` continua só com os runners da pessoa. O nome do board vem de execuções que a própria pessoa
  disparou. Ela já via o `boardId` e o slug do card nesse mesmo DTO, então o nome não amplia o que é visível.
- Nenhum segredo novo no DTO.

## 8. i18n (pt-br)

`packages/internationalization/translations/apps/app/shared/runners.ts`:

```ts
-        version: "Versão {version}",
-        versionUnknown: "Versão antiga, sem relatório de versão",
+        boardBadge: "No board {name}",
```

`version` e `versionUnknown` só são lidas em `RunnersStatus.tsx:159-160` (grep em `apps/` e `packages/`). O
`CardNextStep.tsx:54` usa outras chaves do mesmo bloco.

`packages/internationalization/translations/apps/app/pages/common/boards.ts`:

```ts
discardDialog: {
    ...
+   titleMany: "Descartar {count} tarefas",
+   descriptionMany: "As tarefas saem do fluxo e vão para Descartados, todas com o mesmo motivo. Dá para reabrir cada uma depois.",
+   descriptionViaMany: "Antes de ir para Descartados, o board roda {stage} uma vez por tarefa: serão {count} execuções de agente.",
+   partial: "{discarded} de {total} foram para Descartados. Estas ficaram:",
+   refusedItem: "{title}: {reason}",
},
notReady: {
    ...
+   discard: "Descartar",
+   discardAria: "Descartar {title}",
+   discardAll: "Descartar todas",
+   discardAllAria: "Descartar as {count} tarefas com status fora do fluxo",
+   discardReason: "Status {status} fora do fluxo do board",
+   discardAllReason: "Status fora do fluxo do board",
},
card: {
    ...
+   discardedMany: "{count} tarefas foram para Descartados.",
+   discardStartedMany: "O board vai rodar {stage} para registrar o descarte de {count} tarefas.",
},
```

Nenhum código novo em `apiErrors`.

## 9. Testes (Vitest)

| Nível | Arquivo | O que prova |
|-------|---------|-------------|
| Mapper | `apps/api/__tests__/runnerMapper.test.ts` | `toRunnerDTO` preenche `boardName` pelo mapa e põe `null` quando o board não está nele. |
| Rota | `apps/api/__tests__/runnersRoutes.test.ts` (mock de `boardRepository.listByIds`) | `listByIds` é chamado uma vez com os `boardId` das execuções ativas; não lê board de execução inativa; com dois runs no mesmo board, os dois saem com o mesmo nome; board ausente vira `boardName: null`. Os `toEqual` de `currentRuns` existentes ganham o campo. |
| Helper | `apps/app/__tests__/runnerBoards.test.ts` (novo) | Dedupe por `boardId` na ordem das execuções; runner offline e runner sem execução devolvem `[]`; execução com `boardName: null` não gera selo. |
| Componente | `apps/app/__tests__/runnersStatus.test.tsx` | Sem título e explicação com um runner online; com eles sem runner e com todos offline; nenhuma "Versão ..." (os dois testes que esperam o texto passam a esperar a ausência); um selo com `title` igual ao nome completo; dois selos para dois boards, um para duas execuções no mesmo board; nenhum selo para runner parado. |
| Helper | `apps/app/__tests__/notReadyGroups.test.ts` | `blockedStatusOf` lê o status do bloqueio; `discardableCards` tira card com execução ativa ou PR aberto. |
| Componente | `apps/app/__tests__/notReadyCards.test.tsx` | Descartar só no grupo `status` e só com `onDiscard`; o clique chama `onDiscard(card, "Status deferred fora do fluxo do board")`; "Descartar todas" chama `onDiscardAll(cards, "Status fora do fluxo do board")` com os cards descartáveis; sem callbacks, nenhum botão. O heading do grupo mantém o nome. |
| Helper | `apps/app/__tests__/discardCards.test.ts` (novo) | `discardInOrder` chama na ordem, segue depois de uma recusa, conta descartados e total e guarda a mensagem de cada recusa. |
| Componente | `apps/app/__tests__/discardCardDialog.test.tsx` (novo) | Abre com o motivo inicial no campo; apagado o texto, confirmar mostra "Escreva o motivo." e não chama `onConfirm`; com dois cards e `discard.via`, a descrição diz "serão 2 execuções"; com `outcome`, lista os cards que ficaram e o motivo. |

Nenhum teste de emulador: a mudança de dados é uma leitura em lote por id que o `listByIds` já faz em outras
rotas, sem índice nem regra nova.

## 10. O que o `/test` vai percorrer

Com `agent-browser`, em tema claro, escuro e viewport mobile (popover com `calc(100vw - 1.5rem)`).

1. **Lista de runners sem runner online.** Sem runner ou com todos offline: título, explicação, comando de
   iniciar e link de credenciais como hoje.
2. **Runner online e parado.** A lista abre direto no runner, sem título nem explicação, sem linha de versão e
   sem selo de board.
3. **Runner rodando uma etapa.** Abaixo de "Online", um selo com o nome do board, da mesma largura do selo de
   status (medir as duas larguras no DOM). Com um board de nome longo, o selo corta com reticências e o `title`
   traz o nome inteiro.
4. **Runner de duas vagas em dois boards** e **duas etapas no mesmo board**: dois selos e um selo.
   Produzir o estado sem runner de verdade: no emulador, gravar um doc em `runner` com `lastSeenAt` recente,
   `slots: 2` e `currentRunIds` apontando para docs `run` com `active: true` em boards do seed. Se não der para
   montar, o critério fica 🔒 e o teste de componente cobre a lógica.
5. **Descartar uma tarefa `rejected`.** Num board do seed, uma spec com status `rejected` no índice (ou um card
   com `blockers: [{ reason: "status_blocked", status: "rejected" }]` gravado no emulador): a linha tem
   Descartar; o diálogo abre com "Status rejected fora do fluxo do board"; apagado o motivo, não confirma;
   confirmado, o card sai de Não prontas, aparece em Descartados e continua lá depois de Sincronizar.
   Repetir na visão Lista.
6. **Descartar todas com três tarefas.** As três vão para Descartados com o mesmo motivo e o grupo some.
7. **Lote com recusa.** Um dos cards com execução ativa ou PR aberto não mostra o botão da linha e fica fora
   do lote. Para ver o relatório parcial, deixar um card mudar entre abrir e confirmar (por exemplo, disparar
   uma etapa nele por outra aba): o diálogo mostra "2 de 3 foram para Descartados" e o card que ficou com o
   motivo traduzido.
8. **Board com `discard.via`**: a descrição do lote diz quantas execuções vai disparar. Se o seed não tiver
   board com `discard.via`, fica 🔒 e o teste do diálogo cobre o texto.
9. **Papel sem `trigger`** (viewer): nenhuma das duas ações. A recusa direta da API já é coberta pelos testes
   da rota de descarte (`requireBoardApi("trigger")`).

## 11. Decisões tomadas sem você

| # | Regra | Produto? | Decisão |
|---|-------|----------|---------|
| D1 | spec | não | O nome do board vem pela API, num `boardRepository.listByIds` dos boards das execuções ativas: um único `getAll`, deduplicado, que não lê nada quando ninguém está rodando. Nada de denormalizar no run nem de buscar boards no app. |
| D2 | least_impact | sim | Board apagado ou ilegível: `boardName: null` e nenhum selo para aquela execução. A linha "Rodando ..." continua com o link; mostrar o id seria um texto sem sentido para a pessoa. |
| D3 | spec | não | Selo só para runner online com execução; dedupe por `boardId`, na ordem das execuções. Helper puro `runnerBoards` em `shared/lib/`. |
| D4 | least_impact | não | Lote no cliente, card a card e em sequência, pela rota de descarte de hoje. Atende recusas traduzidas, `discard.via` e resultado parcial sem rota nova; a resposta única de uma rota de lote não compensa o código novo na API para um grupo que costuma ser pequeno. |
| D5 | repo_pattern | não | `DiscardCardDialog` e `useCardDiscardDialogs` passam a aceitar vários cards e um motivo inicial, em vez de um diálogo novo, porque a spec pede o mesmo diálogo do menu. `onDiscard` mantém a assinatura antiga com o motivo opcional. |
| D6 | spec | sim | Selo de status e selos de board numa coluna de largura fixa (`w-24`). O selo de status fica um pouco mais largo que hoje, para os dois terem a mesma largura e o nome do board ter espaço para cerca de 12 caracteres. |
| D7 | least_impact | sim | O relatório parcial do lote aparece dentro do próprio diálogo, com o formulário para os cards que ficaram (tentar de novo ou cancelar). Toast não comporta uma lista de motivos. Sucesso total fecha o diálogo e anuncia pelo `BoardAnnouncer`, como o descarte de um card. |
| D8 | repo_pattern | sim | "Descartar todas" leva só os cards que passam em `cardDiscardRefusal`, o mesmo filtro do menu do card e do botão da linha, e aparece sempre que houver ao menos um. Card com execução ativa ou PR aberto fica fora do lote e sem botão. |
| D9 | spec | sim | Motivo da linha com o status cru do arquivo ("Status rejected fora do fluxo do board"), como nos sinais de pronto da spec; motivo do lote "Status fora do fluxo do board". |
| D10 | least_impact | sim | Botão da linha `outline` `sm` "Descartar", ao lado do selo de status; "Descartar todas" `ghost` `sm` à direita do título do grupo, fora do `h3`. |
| D11 | repo_pattern | não | Selo de board com o texto visível `aria-hidden`, o nome completo num `sr-only` ("No board <nome>") e no `title`. |

## 12. Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **Lista de runners abre direto nos runners quando há algum online**
  Com ao menos um runner online, o popover da barra superior não mostra "Seus runners" nem a explicação, e a
  lista começa no primeiro runner. Vale para runner online parado e para runner rodando. A borda do cabeçalho
  some junto.

- [ ] **Título e explicação continuam sem runner ou com todos offline**
  Sem nenhum runner cadastrado, aparecem título, explicação e "Você ainda não registrou nenhum runner.". Com
  runners cadastrados e todos offline, aparecem título, explicação, os runners offline, o comando de iniciar e,
  dentro de um board, o link para Minhas credenciais, como hoje.

- [ ] **Sem linha de versão**
  Nenhum runner mostra "Versão <hash>" nem "Versão antiga, sem relatório de versão", tenha `version` preenchido
  ou `null`. O aviso "Desatualizado: não pega descobertas de tarefas" e o bloco com o comando de atualizar
  continuam para runner sem `discovery` em `kinds`.

- [ ] **Selo de board para runner rodando**
  Um runner online com uma execução mostra, abaixo do selo "Online", um selo com o nome do board da execução,
  vindo de `currentRuns[].boardName`. A linha "Rodando <slug> · <etapa>" com o link continua igual. Execuções
  de descoberta e de auditoria também geram o selo do board delas.

- [ ] **Um selo por board distinto**
  Runner com duas execuções em boards diferentes mostra dois selos, um abaixo do outro, na ordem das
  execuções. Duas execuções no mesmo board geram um selo só. Execução cujo board foi apagado (`boardName:
  null`) não gera selo, e a linha "Rodando" dela continua.

- [ ] **Largura e corte do selo de board**
  Cada selo de board tem a mesma largura do selo de status (coluna `w-24`). Nome mais longo que a largura é
  cortado com reticências; o nome inteiro aparece na dica (`title`) e no nome acessível ("No board <nome>").
  Conferir em tema claro, escuro e no mobile.

- [ ] **Runner parado ou offline sem selo**
  Runner online sem execução e runner offline não mostram selo de board, mesmo que um runner offline ainda
  tenha `currentRuns` (a linha "Rodando" dele continua como hoje).

- [ ] **API preenche o nome do board com uma leitura em lote**
  `GET /runners` chama `boardRepository.listByIds` uma vez, com os boards das execuções ativas; sem execução
  ativa, nenhum board é lido. O formato continua `{ data: RunnerDTO[] }`, só com o runner da própria pessoa e
  sem token nem `userId`.

- [ ] **Descartar uma tarefa da linha**
  No grupo "Status fora do fluxo", no kanban e na visão Lista, cada linha de card descartável tem o botão
  "Descartar" (nome acessível "Descartar <título>"). O clique abre o diálogo "Descartar <título>" com o motivo
  "Status <status> fora do fluxo do board", usando o status do arquivo (ex.: `rejected`). Confirmado, o card
  sai de Não prontas e aparece em Descartados.

- [ ] **Motivo editável e obrigatório**
  O texto preenchido pode ser alterado antes de confirmar, e o motivo gravado é o que estiver no campo.
  Apagado o texto (ou só espaços), confirmar mostra "Escreva o motivo." e nada é enviado. Acima de
  `DISCARD_REASON_MAX` caracteres, aparece a mensagem de limite de hoje.

- [ ] **Descartar todas**
  O título do grupo tem "Descartar todas" (nome acessível "Descartar as <n> tarefas com status fora do
  fluxo"). O diálogo abre com o título "Descartar <n> tarefas" e o motivo "Status fora do fluxo do board",
  editável. Confirmado, todas vão para Descartados com o mesmo motivo e o grupo some de Não prontas.
  Duplo clique não dispara dois lotes, porque o botão de confirmar fica em carregamento.

- [ ] **Cards que a API recusaria ficam fora**
  Card do grupo com execução ativa ou PR aberto não tem o botão da linha e não entra no lote, pelo mesmo
  `cardDiscardRefusal` do menu do card. Se nenhum card do grupo for descartável, "Descartar todas" não
  aparece.

- [ ] **Resultado parcial no lote**
  Se a API recusar um card no meio do lote (ex.: `CARD_RUN_ACTIVE` 409, `AUTH_RATE_LIMITED` 429), os cards já
  descartados continuam em Descartados e os seguintes ainda são tentados. O diálogo fica aberto com "<x> de
  <n> foram para Descartados. Estas ficaram:" e a lista "<título>: <motivo traduzido>". O formulário segue para
  os que ficaram, com o motivo usado; cancelar fecha.

- [ ] **`discard.via` respeitado**
  Num board com `discard.via`, o descarte de um card mostra a descrição de hoje ("Antes de ir para Descartados,
  o board roda <etapa>..."). No lote, a descrição diz "serão <n> execuções de agente". Cada card vai para a
  etapa de registro, e o anúncio diz "O board vai rodar <etapa> para registrar o descarte de <n> tarefas.".

- [ ] **Card descartado continua em Descartados**
  Depois de Sincronizar, o card descartado segue em Descartados mesmo com a spec ainda `rejected` no índice, e
  pode ser reaberto pelo menu como qualquer card descartado.

- [ ] **Só para o papel `trigger`**
  Quem não pode disparar etapas (viewer, ou papel limitado pela permissão no GitHub) não vê "Descartar" nem
  "Descartar todas". Chamada direta a `POST /boards/<id>/cards/<slug>/discard` sem o papel recebe o 403 do
  guard.

- [ ] **Outros grupos sem as ações**
  "Aguardando aprovação", "Dependências não entregues", "Frontmatter inválido", "Fora do índice" e "Entregues"
  não ganham Descartar nem "Descartar todas". O botão Aprovar continua igual onde já existia.

## 13. Ordem de implementação e commits

1. `feat(sdk): add board name to the runner current run` (`packages/sdk/src/types/board/runner.ts`).
2. `feat(api): fill the board name of each runner run` (rota `runners`, `runner.mapper.ts`, testes de mapper e
   rota).
3. `feat(app): slim down the runners list and show the board of each run` (`RunnersStatus.tsx`,
   `shared/lib/runnerBoards.ts`, testes `runnerBoards`, `runnersStatus` e fixtures de `runnerList`).
4. `feat(app): discard several cards from the discard dialog` (`DiscardCardDialog.tsx`,
   `useCardDiscardDialogs.tsx`, `discardCards.ts`, `useBoardCardCrud.tsx`, testes do diálogo e do helper).
5. `feat(app): discard out-of-flow tasks from not-ready` (`NotReadyCards.tsx`, `notReadyGroups.ts`,
   `BoardClient.tsx`, testes de Não prontas).
6. `feat(internationalization): runners list and out-of-flow discard copy` (`runners.ts`, `boards.ts`).
7. `docs(features): melhoras-gerais-em-ui-ux`.

O i18n vem depois do app pela regra de commits, mas o `typecheck` do app só passa com as chaves novas: o
`/develop` implementa tudo antes de qualquer gate.

## 14. Env e config

Nenhuma variável, índice, regra do Firestore, mudança de kit ou de `KIT_VERSION`.

## 15. Riscos

- Lote acima de 60 cards bate no orçamento de mutações (`proxy.ts:39-70`); os excedentes voltam com
  `AUTH_RATE_LIMITED` e aparecem no relatório parcial. Num backlog real o grupo costuma ser pequeno.
- Com `discard.via`, cada card do lote enfileira uma execução de agente. A descrição do diálogo diz quantas;
  a fila respeita as vagas da coluna.
- O selo de status fica mais largo (D6). Se ficar estranho no mobile, o `/test` registra e a largura muda num
  único ponto (`STATUS_COLUMN_CLASS`).
- Descartar não muda o arquivo da spec: se a spec voltar para `proposed`, o card continua em Descartados até
  ser reaberto. Comportamento já descrito na spec.

## Perguntas em aberto

Nenhuma bloqueante. Todas as decisões foram tomadas pela escada do ciclo e estão na seção 11, com a regra e a
marcação de produto.
