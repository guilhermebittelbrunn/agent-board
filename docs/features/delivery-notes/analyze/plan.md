# Plano: notas da entrega na página Números

Spec: [`specs/features/delivery-notes.md`](../../../../specs/features/delivery-notes.md) (aprovada no board; rodada dentro de um ciclo, sem perguntas).
Branch: `feat/delivery-notes`.

## 1. Contexto

A página Números (`boards/(pages)/[id]/metrics`) mostra quantos cards foram concluídos no período, mas não quais. Quem quer contar "o que saiu na semana" abre card por card ou monta a lista a partir das PRs, cujos títulos seguem `type(project): ...` e não dizem o que muda para quem usa. A observação de negócio que o `/observe` escreve por card responde isso, mas fica espalhada nos cards.

**Objetivo:** a resposta de `GET /boards/:id/metrics` passa a trazer a lista dos cards concluídos no período, e a página mostra essa lista com um botão "Copiar como markdown".

### Corte de MVP (dado pela spec)

- A resposta das métricas traz, por card concluído no período: título, slug, número e link da PR, data do merge e o resumo da observação de negócio, quando existir.
- A página lista esses cards abaixo do resumo numérico, em ordem de merge, com link para cada card.
- "Copiar como markdown" copia `- **Título** (#PR): observação`, com o período no cabeçalho.
- Card concluído pela sincronização do backlog (sem PR) aparece sem link de PR.

### Fora de escopo

- Publicar em GitHub Releases ou criar tag.
- Agrupar por tipo ou área.
- Usar o relatório do `/test` como substituto quando o card não tem observação (pergunta da spec, resposta "não").
- Gravar a observação no documento do card (desnormalizar). Ver decisão D1.
- Editar a observação pela página Números.

### Apps impactados e papel

| Camada | O que muda |
|--------|------------|
| `packages/kanban-contract` | tipos `FlowMetricsDoneCard` (campos a mais) e `FlowMetricsDelivery`; `FlowMetrics.deliveries` e `deliveriesTruncated`; módulo novo `deliveryNotes.ts` (texto da observação, escolha da observação, escape e markdown) |
| `packages/sdk` | nada a editar: `BoardFlowMetricsDTO = FlowMetrics` (`packages/sdk/src/types/board/metrics.ts:3`) herda os campos novos |
| `apps/api` | `loadFlowMetrics` completa as entregas com a observação; dois métodos novos de repositório |
| `apps/app` | seção "Entregas do período" na página Números; `isFlowMetricsEmpty` considera as entregas |
| `packages/internationalization` | bloco `metrics.deliveries` |
| Infra/env | nenhuma (consulta só com igualdades, sem índice composto novo) |

Papel: o mesmo da página hoje, `view` (`apps/api/app/(routes)/boards/[id]/metrics/route.ts:8`). A timeline do card, que já mostra a observação, também exige `view` (`apps/api/app/(routes)/boards/[id]/cards/[slug]/events/route.ts`), então nenhum texto passa a ser visto por quem não via antes.

### 1.1 Fontes

Lidas: a spec, `packages/kanban-contract/src/flowMetrics.ts`, `apps/api/(shared)/lib/flow-metrics.ts`, a rota de métricas, `packages/sdk/src/types/board/metrics.ts`, `BoardMetricsClient.tsx`, `pull-request-webhook.ts`, `pull-request-closure.ts`, `orchestrator.ts`, `.claude/commands/observe.md`, `kit/commands/observe.md`, `.kanban/board.yml`, `card-event.repository.ts`, `card-event.mapper.ts`, `card-events.ts`, `agent-tools.ts`, `card-sync.ts`. Nenhuma referência externa ficou sem leitura.

## 2. De onde vem cada campo

| Campo pedido | Origem real | Evidência |
|--------------|-------------|-----------|
| título, slug, id | documento `card`, já lido por `listDoneSince` (devolve o `CardRecord` inteiro) | `card.repository.ts:254-270` |
| número e link da PR | `card.pullRequest.number` e `.url` | `packages/kanban-contract/src/pullRequest.ts:63-66` |
| data do merge | `card.pullRequest.closedAt` quando `state === "merged"`; o webhook grava `closedAt: event.at` ao fechar | `pullRequest.ts:212-223`, `pull-request-webhook.ts:293-299` |
| card sem PR | `card.pullRequest === null`; a sincronização grava `doneBySync: true` e `movedAt: now` | `card-sync.ts:426-432` e `:557-560` |
| observação de negócio | **não existe como campo**. É um evento `cardEvent` do tipo `update`, escrito pelo `post_update` do agente na etapa que abre a PR | ver 2.1 |

### 2.1 Onde a observação fica guardada

1. No `.kanban/board.yml`, a etapa `pr` (a única com `pullRequest`) roda `/observe` com o agente `observador-tarefa`.
2. Em modo board, o `/observe` publica o texto com `post_update` e fecha com `complete_stage(success)` (`.claude/commands/observe.md`, bloco board-mode; `kit/commands/observe.md:9`). O arquivo `docs/features/<slug>/observacao.md` fica no repositório alvo; o board não o lê.
3. O `post_update` vira um `cardEvent` com `type: "update"`, `stageKey` da etapa, `author: { kind: "agent" }`, `markdown` e `runId` (`apps/api/(shared)/lib/card-events.ts:52-80`, `agent-tools.ts:49-72`).
4. A PR abre **antes** do comando da etapa rodar (`openPullRequestOnEntry`, `orchestrator.ts:471-498`). Depois disso, `/mediate`, `/fix-checks` e `/resolve-conflicts` rodam na mesma etapa e também publicam `post_update` (`.claude/commands/mediate.md:23`, `fix-checks.md:79`, `resolve-conflicts.md:58`). Esses runs têm `trigger` `pr_comment`, `pr_checks` e `pr_conflict` (`packages/kanban-contract/src/run.ts:43-58`).

Daí a regra: **a observação do card é o `update` mais recente de agente na etapa de PR cujo run não é de comando da PR** (`pr_comment`, `pr_conflict`, `pr_checks`, `discard`). Nem a data de abertura da PR nem "o primeiro update" separam os dois casos: a PR abre antes do `/observe`, e um "Rodar de novo" do `/observe` precisa substituir o texto anterior.

Custo por card entregue: uma consulta `cardEvent` com três igualdades (`cardId`, `type`, `stageKey`; o Firestore resolve com os índices de campo único, como já faz `listByCard`, `card-event.repository.ts:113-131`) e, para o conjunto todo, um `getAll` dos runs citados (padrão de `board.repository.ts:176-191`). Em geral são 2 a 5 leituras por card.

### 2.2 Dados (Firestore)

- Nenhum campo novo, nenhuma coleção nova, nada gravado.
- Consulta nova `cardEvent where cardId == ? and type == "update" and stageKey == ?`, sem `orderBy`, sem índice composto.
- Leitura em lote `run` por id (`db.getAll`).
- Teto: a lista mostra no máximo `MAX_FLOW_DELIVERIES = 50` entregas, as mais recentes. Isso limita as consultas de observação a 50 por carga (cerca de 300 leituras no pior caso). A consulta `listDoneSince` mantém o teto de 500 (`flow-metrics.ts:14-18`).
- Dados existentes: cards entregues antes desta mudança já têm o `update` do `/observe` gravado, então a lista sai preenchida desde o primeiro dia, sem migração.

## 3. Contrato (`@repo/kanban-contract` → `@repo/sdk`)

`FlowMetrics` ganha dois campos e `FlowMetricsDoneCard` ganha os campos do card. O SDK reexporta `FlowMetrics` como DTO, então nenhuma action muda. Quem quebra na compilação: os fixtures de `packages/kanban-contract/__tests__/flowMetrics.test.ts`, `apps/api/__tests__/flowMetricsRoute.test.ts` e `apps/app/__tests__/flowMetricsRows.test.ts` (objetos `FlowMetrics`/`doneCards` montados à mão).

## 4. API

- Rota: `GET /boards/:id/metrics`, sem mudança de assinatura, guard `requireBoardApi("view")`, mesma validação de query (`flow-metrics.schema.ts`).
- Nenhum `error.code` novo. A falha na busca das observações não derruba a página: a API registra `logEvent("flow-metrics", "observations-failed")` e devolve as entregas com `observation: null`. `FLOW_METRICS_INDEX_MISSING` continua valendo para as consultas que já existem.
- Board sem etapa de PR: nenhuma busca de observação; todas as entregas saem com `observation: null`.

## 5. Front

- Sem rota nova. A página `metrics` continua client (`BoardMetricsClient.tsx`), com o mesmo hook `useFindBoardFlowMetrics` e a mesma `queryKey` (`queryKeys.boards.metrics`, `apps/app/shared/lib/queryKeys.ts:70`). Sem prefetch novo.
- Componente novo `FlowDeliveries` em `boards/(components)/`, renderizado em `MetricsBody` logo depois de `FlowMetricsSummary` e antes do vazio e das tabelas.
- Tela · entregas do período · estados: carregando (o `Container` já mostra o skeleton da página), vazio ("Nenhum card concluído neste período.", botão de copiar desabilitado), erro (o `loadError` atual da página), cheio (lista + aviso quando cortada).
- Componentes reutilizados: `Button` (`variant="outline"`, `size="sm"`, ícone `CopyIcon` do `lucide-react`, como em `RunnerCommandLine.tsx`), `Alert`/`AlertDescription` (como o aviso `truncated` em `BoardMetricsClient.tsx:72-76`), `Link` do Next, `useAlert` do design system para o toast (`successAlert`/`errorAlert`), `useFormatDisplayDateTime` para a data.
- Layout de cada item, numa `ol` com borda e divisórias (mesma pele das tabelas da página):
  - linha 1: título como link para o card (`COMMON_ROUTES(...).boards.card(boardId, slug).url`, `paths.ts:34-39`), data à direita em `tabular-nums`;
  - linha 2, texto menor e esmaecido: "PR #123" como link externo (`target="_blank"`, `rel="noreferrer"`) ou "Concluído pela sincronização do backlog" ou "Sem PR";
  - linha 3: a observação, ou "Sem observação de negócio." esmaecido.
- Mobile (390 px): a data desce para baixo do título (`flex-col` → `sm:flex-row`); o botão de copiar fica ao lado do título da seção e quebra para baixo se faltar espaço.
- Direção visual: segue a `design-overhaul` sem mudar paleta, fonte ou acento. Sem motion novo; o toast já tem a animação do `sonner`. Não houve referência visual da Uizze (MCP não usado).

## 6. i18n

Bloco novo `metrics.deliveries` em `packages/internationalization/translations/apps/app/pages/common/boards.ts` (o bloco `metrics` está em `:1045-1102`). O cabeçalho do markdown copiado também vem do dicionário: o contrato recebe o cabeçalho pronto e não guarda texto de interface.

## 7. Autorização e segurança

- Guard e papel inalterados (`view`). Escopo do board: as consultas partem de `ctx.board.id` (`listDoneSince`) e as de observação usam os ids desses cards, nunca um id vindo do cliente.
- A observação é texto escrito por agente, tratado como dado. A página o mostra como texto puro (React escapa), sem renderizar markdown, então não há HTML injetável. No markdown copiado o título é escapado; a observação vai como está, achatada em uma linha.
- O link da PR vem de `pullRequest.url`, gravado pela API a partir do GitHub.

## 8. Testes

| Nível | Arquivo | O que prova |
|-------|---------|-------------|
| unit (contrato) | `packages/kanban-contract/__tests__/flowMetrics.test.ts` (+casos) | entregas no período (fora do período, apagado e card de outro dia ficam de fora; `doneBySync` entra); `deliveredAt` usa `closedAt` quando a PR foi mergeada e `movedAt` nos outros casos; ordem crescente; corte em 50 mantém as mais recentes e liga `deliveriesTruncated`; `doneCardsTruncated` liga `deliveriesTruncated`; `done` continua sem contar `doneBySync` |
| unit (contrato) | `packages/kanban-contract/__tests__/deliveryNotes.test.ts` (novo) | `deliveryObservationText`: tira `---`, títulos e linhas `⚠️`, junta parágrafos, corta em 500 caracteres na palavra com `…`, devolve `null` quando nada sobra; `pickDeliveryObservation`: ignora runs `pr_comment`/`pr_checks`/`pr_conflict`/`discard`, autor pessoa, run desconhecido e pega o mais recente; `escapeMarkdownInline`; `formatDeliveryNotesMarkdown` com e sem PR, com e sem observação, título com `*`, `_`, `[` e quebra de linha |
| rota (mock de repositório e guard) | `apps/api/__tests__/flowMetricsRoute.test.ts` (+casos) | entrega sai com a observação do run certo; board sem etapa de PR não chama `listStageUpdates`; erro na busca de observação responde 200 com `observation: null`; capability continua `view` |
| componente | `apps/app/__tests__/flowDeliveries.test.tsx` (novo) | lista com links para o card e para a PR; "Sem PR" e texto da sincronização; copiar chama `navigator.clipboard.writeText` com o markdown esperado e dispara `successAlert`; falha do clipboard dispara `errorAlert`; vazio desabilita o botão; aviso de lista cortada |
| unit (app) | `apps/app/__tests__/flowMetricsRows.test.ts` (+1) | `isFlowMetricsEmpty` é falso quando só há entregas (ex.: só cards da sincronização) |

Sem teste de emulador: a consulta nova só tem igualdades e não depende de índice composto, e o emulador não cobra índice de qualquer forma.

## 8.1 O que o `/test` vai percorrer

Como produzir os dados: o seed não cria card concluído com PR. O `analista-qa` grava no emulador, com um script descartável fora do repositório (`firebase-admin` com `FIRESTORE_EMULATOR_HOST`), no board do seed:

- card A em `done`, `movedAt` de hoje, `pullRequest` `merged` com `closedAt` de ontem, um run `trigger: "drag"` na etapa `pr` e um `cardEvent` `update` desse run com o texto no formato do `/observe` (`---`, `### Observação`, dois parágrafos e uma linha `⚠️`);
- card B igual ao A, mas o `update` mais recente vem de um run `pr_comment` (deve aparecer a observação do run do `/observe`, não o relatório do `/mediate`);
- card C em `done` sem PR e sem evento, com `doneBySync: true`;
- card D com título `Corrige *negrito* e [link]` e PR mergeada, sem observação.

Fluxos:

1. Números, 7 dias: a lista mostra C, A, B, D na ordem das datas; links de card abrem o card; "PR #n" abre a PR em nova aba; A mostra a observação sem o cabeçalho e sem o aviso `⚠️`; D mostra "Sem observação de negócio."; C mostra "Concluído pela sincronização do backlog".
2. Copiar como markdown: toast de sucesso; colar num editor (ou ler o clipboard pelo browser) dá o cabeçalho com o período e as quatro linhas, com o título de D escapado.
3. Trocar para 30 dias: a lista e o cabeçalho do markdown acompanham o período.
4. Vazio: board ou período sem card concluído mostra o texto de vazio e o botão desabilitado.
5. Viewer vê a lista inteira.
6. Light, dark e 390 px.

Fica 🔒 sem infra: o aviso de lista cortada no browser (exige mais de 50 entregas; coberto no unit) e a cópia em navegador que nega permissão de clipboard (coberto no teste de componente).

## 9. Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **A resposta das métricas traz as entregas do período**
  `GET /boards/:id/metrics` passa a devolver `deliveries` com `cardId`, `slug`, `title`, `deliveredAt`, `pullRequest` (`number`, `url`, `merged`) ou `null`, `doneBySync` e `observation`. Entram os cards em `done` cujo `movedAt` cai num dia do período, no fuso pedido, com `deletedAt` nulo; card apagado ou concluído fora do período não aparece. O contador `done` continua igual ao de hoje.

- [ ] **Ordem pela data do merge**
  A lista vem em ordem crescente de `deliveredAt`. Para card com PR mergeada, `deliveredAt` é o `closedAt` da PR; para card sem PR ou com PR não mergeada, é o `movedAt`. Empate desempata pelo slug, para a ordem não variar entre cargas.

- [ ] **A observação vem do `/observe`, não dos comandos da PR**
  A observação é o `update` de agente mais recente na etapa de PR cujo run não tem `trigger` `pr_comment`, `pr_conflict`, `pr_checks` ou `discard`. Um relatório do `/mediate` publicado depois não substitui a observação; um "Rodar de novo" do `/observe` substitui. Evento de pessoa e evento de outra etapa não contam.

- [ ] **Texto da observação limpo e curto**
  O texto exibido e copiado não traz a linha `---`, os títulos (`### Observação`) nem as linhas de aviso que começam com `⚠️`. Os parágrafos viram uma linha só, e textos acima de 500 caracteres são cortados no fim de uma palavra, com `…`. Uma observação que fica vazia depois da limpeza conta como ausente.

- [ ] **Card sem observação aparece só com título e PR**
  Na página, o item mostra "Sem observação de negócio." esmaecido. No markdown, a linha termina depois da PR, sem dois-pontos. Não se usa o relatório do `/test` no lugar.

- [ ] **Card sem PR**
  Card concluído pela sincronização do backlog aparece com "Concluído pela sincronização do backlog" e sem link de PR; card movido à mão para Concluído sem PR aparece com "Sem PR". No markdown, nenhum dos dois leva `([#n](url))`.

- [ ] **Link para o card e para a PR**
  O título de cada item leva à página do card no mesmo board. "PR #n" abre `pullRequest.url` em nova aba com `rel="noreferrer"`. O link da PR tem `aria-label` com o número.

- [ ] **Copiar como markdown**
  O botão copia `## Entregas de <início> a <fim>`, uma linha em branco e uma linha por entrega no formato `- **Título** ([#n](url)): observação`, na mesma ordem da tela. Sucesso mostra o toast "Lista copiada como markdown."; falha do clipboard mostra o toast de erro e não quebra a página. Clique repetido copia de novo o mesmo texto.

- [ ] **Título escapado no markdown**
  Caracteres `\`, `` ` ``, `*`, `_`, `[`, `]`, `<` e `>` do título saem escapados com `\`, e quebras de linha viram espaço, para o título não abrir negrito, link ou HTML ao colar. A observação vai como foi escrita.

- [ ] **Lista cortada avisa**
  Com mais de 50 entregas no período, a lista mostra as 50 mais recentes e um aviso dizendo isso; `deliveriesTruncated` vem `true`. O aviso também aparece quando a consulta de cards concluídos bateu o teto de 500.

- [ ] **Falha ao buscar observações não derruba a página**
  Se a busca dos eventos ou dos runs falhar, a rota responde 200 com as entregas e `observation: null` em todas, e registra o evento de log. Board sem etapa de PR não busca observação.

- [ ] **Vazio**
  Período sem entrega mostra "Nenhum card concluído neste período." e o botão de copiar desabilitado. A página só mostra o vazio geral ("Nada passou pelo board neste período.") quando também não há entregas.

- [ ] **Papel**
  Viewer vê a lista e copia. Conta sem acesso ao board recebe 404 do guard, como hoje.

- [ ] **Tema e responsivo**
  A seção fica legível em claro e escuro e em 390 px, sem rolagem horizontal; título longo e observação longa quebram linha.

## 10. Blueprint técnico

### 10.1 Contrato: `packages/kanban-contract/src/flowMetrics.ts`

```ts
import type { CardPullRequest } from "./pullRequest";

export const MAX_FLOW_DELIVERIES = 50;

export type FlowMetricsDoneCard = {
    id: string;
    slug: string;
    title: string;
    movedAt: string | null;
    doneBySync: boolean;
    deletedAt: string | null;
    pullRequest: Pick<CardPullRequest, "number" | "url" | "state" | "closedAt"> | null;
};

export type FlowMetricsDelivery = {
    cardId: string;
    slug: string;
    title: string;
    /** When the pull request was merged; when the card reached Done if there is no merged one. */
    deliveredAt: string;
    pullRequest: { number: number; url: string; merged: boolean } | null;
    doneBySync: boolean;
    /** Filled by the API from the stage that opens the pull request; `null` without one. */
    observation: string | null;
};

export type FlowMetrics = {
    // ...campos atuais
    deliveries: FlowMetricsDelivery[];
    /** The list kept only the most recent deliveries, or the read of done cards hit its ceiling. */
    deliveriesTruncated: boolean;
};

export type ComputeFlowMetricsInput = {
    // ...campos atuais
    doneCardsTruncated: boolean;
};
```

Dentro de `computeFlowMetrics` (`flowMetrics.ts:335`), reaproveitando `localDay`:

```ts
function flowDeliveries(doneCards, localDay) {
    const all = doneCards
        .filter((card) => card.deletedAt === null && localDay(card.movedAt) !== null)
        .map((card): FlowMetricsDelivery => {
            const merged = card.pullRequest?.state === "merged" && card.pullRequest.closedAt !== null;
            return {
                cardId: card.id,
                slug: card.slug,
                title: card.title,
                deliveredAt: merged ? card.pullRequest.closedAt : card.movedAt,
                pullRequest: card.pullRequest
                    ? { number: card.pullRequest.number, url: card.pullRequest.url, merged }
                    : null,
                doneBySync: card.doneBySync,
                observation: null,
            };
        })
        .sort((a, b) => a.deliveredAt.localeCompare(b.deliveredAt) || a.slug.localeCompare(b.slug));
    return { deliveries: all.slice(-MAX_FLOW_DELIVERIES), cut: all.length > MAX_FLOW_DELIVERIES };
}
```

### 10.2 Contrato: `packages/kanban-contract/src/deliveryNotes.ts` (novo, exportado em `src/index.ts`)

```ts
export const MAX_DELIVERY_OBSERVATION = 500;

/** Runs of the pull request stage that answer the pull request, not the stage command itself. */
export const PULL_REQUEST_COMMAND_TRIGGERS: ReadonlySet<RunTrigger> = new Set([
    "pr_comment", "pr_conflict", "pr_checks", "discard",
]);

export type DeliveryObservationEvent = {
    author: CardEventAuthor;
    markdown: string | null;
    runId: string | null;
    createdAt: string;
};

export function deliveryObservationText(markdown: string): string | null;
export function pickDeliveryObservation(
    events: readonly DeliveryObservationEvent[],
    runTriggers: ReadonlyMap<string, RunTrigger>
): string | null;
export function escapeMarkdownInline(text: string): string;
export function formatDeliveryNotesMarkdown(input: {
    heading: string;
    deliveries: readonly Pick<FlowMetricsDelivery, "title" | "pullRequest" | "observation">[];
}): string;
```

A função recebe o cabeçalho sem `#` e escreve `## <cabeçalho>`, uma linha em branco e uma linha por entrega. Exemplo de saída:

```markdown
## Entregas de 10 de dez. a 16 de dez.

- **Notas da entrega na página Números** ([#84](https://github.com/o/r/pull/84)): A página de números passa a listar o que foi entregue...
- **Sincronização do backlog**
- **Corrige \*negrito\* e \[link\]** ([#86](https://github.com/o/r/pull/86))
```

### 10.3 API

`apps/api/(shared)/repositories/card-event.repository.ts`:

```ts
/** Equality filters only, so no composite index; the stage holds a handful of updates. */
async listStageUpdates(cardId: string, stageKey: string): Promise<CardEventDTO[]> {
    const snapshot = await this.db.collection(this.table)
        .where("cardId", "==", cardId)
        .where("type", "==", "update")
        .where("stageKey", "==", stageKey)
        .get();
    return snapshot.docs.map((docSnap) => this.toDTO(docSnap.id, docSnap.data() as Record<string, unknown>));
}
```

`apps/api/(shared)/repositories/run.repository.ts`:

```ts
async findTriggers(ids: readonly string[]): Promise<Map<string, RunTrigger>> {
    const usable = [...new Set(ids)].filter(isUsableDocumentId);
    if (usable.length === 0) return new Map();
    const snapshots = await this.db.getAll(...usable.map((id) => this.db.collection(this.table).doc(id)));
    // existe e tem trigger → entra no mapa
}
```

`apps/api/(shared)/lib/delivery-observations.ts` (novo):

```ts
export async function loadDeliveryObservations(
    cardIds: readonly string[],
    stageKey: string | null
): Promise<Map<string, string>> {
    if (stageKey === null || cardIds.length === 0) return new Map();
    const updates = await Promise.all(cardIds.map((id) => cardEventRepository.listStageUpdates(id, stageKey)));
    const triggers = await runRepository.findTriggers(
        updates.flat().flatMap((event) => (event.runId ? [event.runId] : []))
    );
    const observations = new Map<string, string>();
    cardIds.forEach((id, index) => {
        const text = pickDeliveryObservation(updates[index] ?? [], triggers);
        if (text !== null) observations.set(id, text);
    });
    return observations;
}
```

`apps/api/(shared)/lib/flow-metrics.ts` (pseudo-diff):

```diff
-    return computeFlowMetrics({
+    const pullRequestStageKey = findPullRequestStage(board.config)?.key ?? null;
+    const metrics = computeFlowMetrics({
         now,
         ...query,
         stageKeys: board.config.stages.map((stage) => stage.key),
-        pullRequestStageKey: findPullRequestStage(board.config)?.key ?? null,
+        pullRequestStageKey,
         ...
+        doneCardsTruncated: doneCards.length >= FLOW_METRICS_READ_LIMIT.doneCards,
     });
+    const observations = await loadDeliveryObservations(
+        metrics.deliveries.map((delivery) => delivery.cardId),
+        pullRequestStageKey
+    ).catch(() => {
+        logEvent("flow-metrics", "observations-failed", { boardId: board.id });
+        return new Map<string, string>();
+    });
+    return {
+        ...metrics,
+        deliveries: metrics.deliveries.map((delivery) => ({
+            ...delivery,
+            observation: observations.get(delivery.cardId) ?? null,
+        })),
+    };
```

Resposta de exemplo (trecho novo):

```json
{
  "data": {
    "period": 7,
    "done": 2,
    "truncated": false,
    "deliveries": [
      {
        "cardId": "b1__sync-card",
        "slug": "sync-card",
        "title": "Sincronização do backlog",
        "deliveredAt": "2026-12-11T13:00:00.000Z",
        "pullRequest": null,
        "doneBySync": true,
        "observation": null
      },
      {
        "cardId": "b1__delivery-notes",
        "slug": "delivery-notes",
        "title": "Notas da entrega na página Números",
        "deliveredAt": "2026-12-15T18:20:00.000Z",
        "pullRequest": { "number": 84, "url": "https://github.com/o/r/pull/84", "merged": true },
        "doneBySync": false,
        "observation": "A página de números passa a listar o que foi entregue..."
      }
    ],
    "deliveriesTruncated": false
  }
}
```

`error.code` → status: sem mudança (`VALIDATION_FAILED` 400 da query, `FLOW_METRICS_INDEX_MISSING` 503, 404 do guard).

### 10.4 App

Arquivos:

```
apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/
  (components)/FlowDeliveries.tsx        novo
  (components)/flowMetricsRows.ts         isFlowMetricsEmpty considera deliveries
  (pages)/[id]/metrics/BoardMetricsClient.tsx   renderiza <FlowDeliveries> depois do resumo
apps/app/__tests__/flowDeliveries.test.tsx  novo
```

`FlowDeliveries` recebe `boardId`, `metrics`, `boardsDictionary` e `range: { from: string; to: string }` (o `MetricsBody` já formata `firstDay`/`lastDay` com `formatDay`, `BoardMetricsClient.tsx:43-49`; passa os dois textos prontos para não duplicar a função). Esqueleto:

```tsx
export function FlowDeliveries({ boardId, metrics, boardsDictionary, range }: FlowDeliveriesProps) {
    const deliveriesCopy = boardsDictionary.metrics.deliveries;
    const { successAlert, errorAlert } = useAlert();
    const formatDateTime = useFormatDisplayDateTime();
    const { dictionary, locale } = getDictionary();

    const copyMarkdown = async () => {
        const markdown = formatDeliveryNotesMarkdown({
            heading: fillMessage(deliveriesCopy.markdownHeading, range),
            deliveries: metrics.deliveries,
        });
        try {
            await navigator.clipboard.writeText(markdown);
            successAlert(deliveriesCopy.copied);
        } catch {
            errorAlert(deliveriesCopy.copyFailed);
        }
    };
    // <section> com h2 + Button; Alert quando metrics.deliveriesTruncated; ol ou texto de vazio
}
```

`flowMetricsRows.ts:96`:

```diff
 export function isFlowMetricsEmpty(metrics: BoardFlowMetricsDTO): boolean {
     return (
         metrics.done === 0 &&
+        metrics.deliveries.length === 0 &&
```

### 10.5 i18n (`boards.ts`, dentro de `metrics`)

```ts
deliveries: {
    title: "Entregas do período",
    copy: "Copiar como markdown",
    copied: "Lista copiada como markdown.",
    copyFailed: "Não foi possível copiar a lista.",
    empty: "Nenhum card concluído neste período.",
    truncated: "O período tem mais entregas do que a página lista. Aparecem as {count} mais recentes.",
    deliveredAt: "Concluído em {when}",
    pullRequest: "PR #{number}",
    pullRequestAria: "Abrir a PR #{number} no GitHub",
    noPullRequest: "Sem PR",
    doneBySync: "Concluído pela sincronização do backlog",
    noObservation: "Sem observação de negócio.",
    markdownHeading: "Entregas de {from} a {to}",
},
```

Nenhum código novo em `apiErrors`.

### 10.6 Ordem de implementação e commits

1. `feat(kanban-contract)`: tipos de entrega, `computeFlowMetrics` com `deliveries`, `deliveryNotes.ts` e testes.
2. `feat(api)`: `listStageUpdates`, `findTriggers`, `delivery-observations.ts`, `loadFlowMetrics` e testes da rota.
3. `feat(app)`: `FlowDeliveries`, `isFlowMetricsEmpty`, `BoardMetricsClient` e testes.
4. `feat(internationalization)`: bloco `metrics.deliveries`.
5. `docs(features): delivery-notes`.

O SDK não tem commit próprio: o DTO é um alias do tipo do contrato. Se o `docs/board/SCREENS.md:67` for atualizado para citar a seção nova, vai no commit de docs.

### 10.7 Env e config

Nenhuma variável nova, nenhum índice novo, nada a publicar.

## Decisões tomadas sem você

| # | Decisão | Regra | Produto |
|---|---------|-------|---------|
| D1 | A observação é lida dos eventos `update` de agente na etapa de PR, em tempo de leitura, sem gravar campo novo no card. Assim cards já entregues saem com observação, e o caminho de escrita dos agentes não muda. | `least_impact` | não |
| D2 | Para separar o `/observe` do `/mediate`, `/fix-checks` e `/resolve-conflicts`, a API lê o `trigger` do run de cada evento e descarta `pr_comment`, `pr_conflict`, `pr_checks` e `discard`; fica o mais recente. | `repo_pattern` (mesma ideia de `SAME_STAGE_TRIGGERS`) | não |
| D3 | A lista mostra no máximo 50 entregas, as mais recentes, com aviso próprio (`deliveriesTruncated`), para limitar as leituras de observação a cerca de 300 por carga. | `least_impact` | sim |
| D4 | Cards da sincronização (`doneBySync`) entram na lista, mesmo fora do contador "Concluídas", com o texto "Concluído pela sincronização do backlog". | `spec` | sim |
| D5 | Ordem crescente pela data do merge (a mais antiga no topo), como numa nota de versão lida de cima para baixo; data é `closedAt` da PR mergeada, senão `movedAt`. Entrada no período continua por `movedAt`, igual ao contador. | `spec` | sim |
| D6 | No markdown, a PR vai como link `([#84](url))` em vez de `(#84)` puro, para funcionar fora do GitHub. | `least_impact` | sim |
| D7 | A observação exibida é o texto do `/observe` sem `---`, títulos e linhas `⚠️`, numa linha, cortado em 500 caracteres. Os avisos `⚠️` são para quem faz o deploy, não para quem lê a nota. | `least_impact` | sim |
| D8 | A seção fica logo depois do resumo numérico, antes das tabelas de intervenção, etapa e falha. | `spec` ("abaixo dos números") | sim |
| D9 | Card sem observação mostra "Sem observação de negócio." na tela; no markdown, só título e PR. O relatório do `/test` não substitui. | `spec` | sim |
| D10 | Feedback do botão de copiar por toast (`useAlert`), o caminho de aviso padrão do app, em vez do rótulo que troca de texto usado no `RunnerCommandLine`. | `least_impact` | não |
| D11 | Falha na busca de observações devolve as entregas sem observação e registra log, em vez de responder 500. | `least_impact` | não |
| D12 | O markdown é montado no contrato (`formatDeliveryNotesMarkdown`, função pura testada com Vitest) e o cabeçalho vem do dicionário, para não pôr texto de interface no pacote. | `repo_pattern` | não |
| D13 | Só o título é escapado no markdown; a observação vai como o agente escreveu, porque já é markdown. | `least_impact` | não |
| D14 | Sem teste de emulador: a consulta nova só usa igualdades e não depende de índice. | `repo_pattern` | não |

## Riscos

- **Importar um board com muitas specs entregues** põe todas na lista da semana da importação, porque a sincronização grava `movedAt` no momento em que coloca o card em Concluído (`card-sync.ts:432`). A lista corta em 50 e avisa, mas a semana da importação fica poluída. Se incomodar, o ajuste é excluir `doneBySync` da lista, o que contraria a spec.
- **Leituras**: cada carga da página com entregas custa até uns 300 reads a mais (50 cards × consulta de updates + runs). O hook mantém `staleTime` de 5 min (`useFindBoardFlowMetrics.tsx:7`), então isso só pesa em quem troca de período ou recarrega muito.
- **Formato da observação**: a limpeza depende do formato do `/observe` (`---`, `### Observação`, `⚠️`). Repositório alvo que mude esse formato ainda funciona; só sai com o cabeçalho ou o aviso no texto.
- **Run apagado ou sem `trigger`**: o evento cujo run não é encontrado é ignorado. Se o `/observe` tiver rodado num run que sumiu, o card aparece sem observação.
