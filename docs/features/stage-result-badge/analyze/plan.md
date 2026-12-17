# Plano: resultado da etapa no card

> Spec: [`stage-result-badge`](../../../../specs/features/stage-result-badge.md) (aprovada no board).
> Branch: `feat/stage-result-badge`. Análise feita em modo board, sem ninguém no teclado: nenhuma pergunta ao
> usuário. As decisões estão na seção 11, com a regra usada em cada uma.

## 1. Contexto

Hoje o resultado de uma etapa ("Reprovada · 23/35", "2 achados críticos") só aparece no `summary` do
`complete_stage`, na linha do tempo do card, e no `summary` dos artefatos. O card fechado não mostra nada disso,
e quem compara 15 ideias no idea-lab abre 15 cards.

Esta tarefa acrescenta um `result` opcional ao `complete_stage` (`label` curto + `tone`), guarda no card o
último resultado de cada etapa e mostra esse resultado como selo no quadro, na Lista e no detalhe.

### Corte de MVP (da spec, não re-litigado)

1. `complete_stage` aceita `result`, opcional: `label` (texto, até 40 caracteres) e `tone` (`positive`,
   `caution`, `negative` ou `neutral`). Sem `result`, nada muda.
2. A API guarda no card o último resultado de cada etapa (etapa, `label`, `tone`, data). Um `complete_stage`
   novo da mesma etapa substitui o anterior; uma etapa sem `result` não apaga o da etapa anterior.
3. O card fechado, no quadro, mostra o resultado mais recente como selo, com a cor do `tone` e o nome da etapa
   no `title` e no leitor de tela ("Triagem: Reprovada · 23/35"). O texto do selo diz o resultado, então a cor
   nunca é o único sinal.
4. A visão Lista ganha a coluna "Resultado", com o mesmo selo, ordenável pelo `tone`.
5. O detalhe do card mostra, no topo, o último resultado de cada etapa que mandou um, na ordem das colunas.
6. O selo aparece também em Concluído e Descartados.
7. Kit 7: a regra do modo board documenta o `result` e quando mandar, e o `KIT_VERSION` sobe.

As duas perguntas em aberto da spec já vinham com recomendação e foram adotadas (D9 e D8): no card fechado só o
resultado mais recente, no detalhe todos; quatro cores, uma por `tone`, com os tokens de estado do design system.

### Fora de escopo (da spec)

- Filtro do quadro por resultado.
- Nota numérica estruturada (`score`, `max`, `min`) e gráfico de notas.
- Resultado mandado pelo `attach_artifact`.

Também fica fora, por decisão desta análise: o `result` no evento `report` da linha do tempo (D5), no `get_card`
dos agentes e no bloco do detalhe de um card em Rascunhos (D12). Cards existentes não ganham selo até a próxima
etapa rodar (risco aceito na spec).

### Apps e pacotes impactados

| Camada | O que muda |
|--------|------------|
| `packages/kanban-contract` | Módulo novo `stageResult.ts` (tones, schema, tipos); `result` no `completeStageInputSchema`; `result?` no `ExecutorReport`; `KIT_VERSION` 6 → 7 |
| `packages/sdk` | `stageResults?: CardStageResultDTO[]` no `CardDTO` |
| `apps/api` | `completeStage` repassa o `result`; `completeRun` → `finishOnCard` → `applyCompletion` grava `stageResults.<etapa>`; mapper lê o mapa; descrição da ferramenta no MCP; executor de teste manda resultados |
| `apps/app` | `StageResultBadge` no card do quadro (todas as colunas), slot e ordenação na Lista, bloco `CardStageResults` no detalhe |
| `packages/internationalization` | Prefixo do leitor de tela, `title`, rótulos da ordenação e título do bloco do detalhe |
| `kit` + `.claude` + `.kanban` | `board-mode.md` documenta o `result`; `kit-version` 7 e digest novo |
| docs | `docs/board/CONTRACT.md` |

### Papel no board

Sem mudança. Quem escreve o `result` é só o agente, pelo token da execução, e o token só alcança o card e a
etapa do próprio `run` (`apps/api/(shared)/lib/agent-contract/agent-scope.ts:18`). A leitura vem junto com o
card, nas rotas que já usam `requireBoardApi("view")`, então o papel `viewer` vê os selos e ninguém de fora do
board vê.

## 2. Mapa do que existe (evidência)

| Ponto | Onde | O que faz hoje |
|-------|------|----------------|
| Schema da ferramenta | `packages/kanban-contract/src/agentContract.ts:110` | `completeStageInputSchema`: `outcome`, `summary`, `decisions?`, `infraPending?`, `checksReport?`, `runnerExit?`, `usageResetAt?` |
| Precedente de texto curto do agente | `agentContract.ts:86-93` | `summary` do `attach_artifact`: `z.string().trim().max(280).optional()`; acima do limite volta 400 |
| Schema no MCP | `apps/api/(shared)/lib/agent-contract/mcp.ts:149` | `z.toJSONSchema(AGENT_CONTRACT_TOOLS[name])`: campo novo aparece sozinho em `tools/list` |
| Descrição no MCP | `mcp.ts:94` | texto do `complete_stage` sem menção a resultado |
| Validação e escopo | `agent-tools.ts:300-310` | `safeParse` do contrato (falha → 400 `VALIDATION_FAILED`); `stage` tem de ser a etapa do `run` |
| Tratamento do `complete_stage` | `agent-tools.ts:149-197` | grava o evento `report`, segura runners no limite de uso e chama `completeRun` com `outcome`, `summary` e `checksReport` |
| Descarte recusado | `agent-tools.ts:85-110` | reescreve o relatório como `failed` e chama `completeRun` sem `checksReport` |
| Evento do relatório | `apps/api/(shared)/lib/card-events.ts` (`complete_stage`) | grava `outcome`, `decisions`, `infraPending`; não espalha o input inteiro |
| `completeRun` | `apps/api/(shared)/lib/orchestrator/orchestrator.ts:214-314` | chama `runRepository.finishOnCard` e depois os efeitos (PR, descarte, notificação, ciclo) |
| Executor de teste | `orchestrator.ts:1018-1031` e `orchestrator/fake-executor.ts:120-145` | `fakeReport` monta o relatório; `completeRun` recebe só `outcome` |
| Escrita no card | `apps/api/(shared)/repositories/run.repository.ts:758-919` | transação: lê `run` e card; se o card ainda tem esse `run` ativo, `applyCompletion` faz `transaction.update` do card com `lastRun`, posição e `updatedAt`, e sobe a revisão do board |
| Corrida com outro `run` | `run.repository.ts:798-814` | card sem esse `run` ativo: nada é escrito no card |
| Reabertura | `apps/api/(shared)/repositories/card.repository.ts:500-515` | zera `lastRun`, `discard`, `pendingAsk`; não toca em campo que ela não lista |
| Sync do backlog | `card.repository.ts:333-345` | `batch.set` só na criação; atualização é `batch.update(patch)` com chaves de `PERSISTED_KEYS` |
| Mapper do card | `apps/api/(shared)/mappers/card.mapper.ts:305-327` (`toLastRun`), `:550-610` (`toDTO`), `:653-687` (`toCardDTO`) | normaliza cada campo; `Timestamp` → ISO com `normalizeFirestoreInstant` |
| Chave de etapa | `packages/kanban-contract/src/boardConfig.ts:4` | `^[a-z][a-z0-9-]*$`; `spec` para Rascunhos (`:77`) |
| DTO do card | `packages/sdk/src/types/board/card.ts:89-139` | `coverImage?` e `activeRun?` já são opcionais para não quebrar fixture e documento antigo |
| Leitura incremental | `card.repository.ts:229` (`where("updatedAt", ">", since)`) | `applyCompletion` grava `updatedAt: now`, então o polling da Lista e do quadro já traz o card com o campo novo |
| Firestore no cliente | `firestore.rules` | não expõe a coleção `card`; nenhuma regra a mudar |
| Card do quadro | `apps/app/.../boards/(components)/BoardCardItem.tsx:89-122` e `:159-255` | `CardStatusBadges` some num card comum de Concluído e quando há `runControls`; o card de Descartados mostra o motivo (`:234-243`) |
| Quem desenha o card | `BoardColumns.tsx:168-207` | `ColumnCard` usa `BoardCardItem` em todas as colunas, Descartados inclusive (`DiscardedColumn.tsx` só embrulha `BoardColumn`) |
| Lista | `apps/app/.../boards/(components)/BoardListView.tsx:161-253` (linha), `:275-339` (seção), `:397-475` (vista) | uma seção recolhível por coluna, sem cabeçalho de coluna nem ordenação; reordenar Tarefas usa o índice da linha (`:240-247`) |
| Detalhe | `apps/app/.../boards/(pages)/[id]/cards/[slug]/CardDetailClient.tsx:400-524` | `CardPageBody`: em Rascunhos desenha `SpecDraftDetail`; nos outros, `main` com banner de descarte, `CardDetails`, PR, perguntas e abas |
| Nome e ordem das colunas | `apps/app/.../boards/(components)/stageColumnName.ts` | `stageColumnName` (`spec` → Rascunhos; etapa fora do `board.yml` → `null`) e `stageKeysInColumnOrder` (Rascunhos e depois o `board.yml`) |
| Etapa fora do `board.yml` | `CardArtifacts.tsx:150-151` | cai na chave crua da etapa |
| Selo | `packages/design-system/components/ui/badge.tsx` | variantes `success`, `warning`, `destructive`, `neutral` sobre `--success`, `--warning`, `--destructive`, `--muted` (claro e escuro em `styles/globals.css:29-34` e `:88-93`); `whitespace-nowrap overflow-hidden` |
| Data | `apps/app/shared/lib/formatDisplayDateTime.ts` | `useFormatDisplayDateTime()` |
| Regra do kit | `kit/.claude/rules/board-mode.md:125-136` (igual em `.claude/rules/board-mode.md`) | lista os `outcome` do `complete_stage`; não fala de resultado |
| Versão do kit | `packages/kanban-contract/src/kit.ts:1` (`KIT_VERSION = 6`), `kit/.kanban/kit-version`, `.kanban/kit-version` | `kitSync.test.ts:18-25` guarda o digest de cada versão; `:68-89` confere `kit-version` e o `.claude` deste repositório contra o kit |
| `apply.mjs` | `kit/apply.mjs:269-352` | copia `kit-version` e os trechos gerenciados; não precisa mudar, só rodar `--update` |

## 3. Dados (Firestore)

Coleção `card`, campo novo `stageResults`: um mapa com uma entrada por chave de etapa.

```ts
// documento card/<boardId>__<slug>
stageResults: {
    triagem: { label: "Reprovada · 23/35", tone: "negative", at: Timestamp },
    decisao: { label: "Aprovada com ajuste · 25/35", tone: "positive", at: Timestamp },
}
```

| Campo | Tipo | Default | `null`? | Por quê |
|-------|------|---------|---------|---------|
| `stageResults` | mapa `stageKey → { label, tone, at }` | ausente | não; ausente vira `[]` no DTO | A chave da etapa já garante "um por etapa": a escrita da mesma etapa substitui a entrada, e as outras ficam como estão |
| `.label` | string, 1 a 40 caracteres, aparada | - | não | o texto que o agente mandou |
| `.tone` | `positive` · `caution` · `negative` · `neutral` | - | não | a cor do selo e a ordem da Lista |
| `.at` | `Timestamp` | `now` do fechamento | não | "mais recente" e a data no detalhe |

- Escrita: só em `applyCompletion`, dentro da transação que já atualiza o card, com o caminho
  `stageResults.<run.stageKey>`. A chave de etapa casa com `^[a-z][a-z0-9-]*$`, então o caminho com ponto é
  seguro (sem `.`, `` ` ``, `~`, `*`, `/`, `[` ou `]`). Um `complete_stage` sem `result` não toca no mapa.
- Leitura: o mapper descarta entrada com `tone` desconhecido ou `label` vazio, corta o `label` em 40 por defesa
  e devolve um array ordenado por `at` crescente.
- Reabertura e sync não tocam no campo: a reabertura só zera o que lista (`card.repository.ts:500-515`) e o sync
  atualiza por `PERSISTED_KEYS`, que não inclui `stageResults`.
- Sem índice, sem regra nova, sem leitura a mais: o campo vem junto com o card que a Lista e o quadro já leem.
  O limite do `BaseRepository` não entra em jogo, porque nada consulta por resultado.

## 4. Contrato `@repo/kanban-contract`

### 4.1 Módulo novo `src/stageResult.ts`

```ts
import { z } from "zod";

export const STAGE_RESULT_TONES = ["positive", "caution", "negative", "neutral"] as const;
export type StageResultTone = (typeof STAGE_RESULT_TONES)[number];

export const STAGE_RESULT_LABEL_MAX = 40;

export const stageResultSchema = z.object({
    label: z.string().trim().min(1).max(STAGE_RESULT_LABEL_MAX),
    tone: z.enum(STAGE_RESULT_TONES),
});
export type StageResult = z.infer<typeof stageResultSchema>;

/** The last result a stage reported on the card. */
export type CardStageResult = StageResult & { stageKey: string; at: string };
```

Exportado no barril `src/index.ts`, ao lado dos outros módulos.

### 4.2 `agentContract.ts`

```ts
export const completeStageInputSchema = z.object({
    ...stageRef,
    outcome: z.enum(STAGE_OUTCOMES),
    summary: z.string().min(1).max(MAX_MARKDOWN),
    result: stageResultSchema.optional(),
    // demais campos sem mudança
});
```

`label` vazio, só com espaços, acima de 40 caracteres depois do `trim`, ou `tone` fora da lista: 400
`VALIDATION_FAILED`, como qualquer campo fora do schema. O código já existe, então não há entrada nova em
`apiErrors`. O JSON Schema do MCP passa a ter `result.properties.label.maxLength: 40` e o `enum` do `tone`, e o
agente vê o limite antes de chamar.

### 4.3 `run.ts`

```ts
export type ExecutorReport = {
    runId: string;
    outcome: StageOutcome;
    summary: string;
    questions?: Question[];
    decisions?: StageDecision[];
    result?: StageResult;
};
```

### 4.4 `kit.ts`

`KIT_VERSION = 7`.

## 5. SDK `@repo/sdk`

`packages/sdk/src/types/board/card.ts`:

```ts
import type { CardStageResult } from "@repo/kanban-contract";

export type CardStageResultDTO = CardStageResult;

export type CardDTO = {
    // ...
    lastRun: CardLastRunDTO | null;
    /** The last result each stage reported, oldest first; absent on a card written before results existed. */
    stageResults?: CardStageResultDTO[];
    // ...
};
```

Opcional pelo mesmo motivo de `coverImage?` e `activeRun?`: 14 arquivos de teste montam `CardDTO` à mão
(`grep pullRequestSyncedAt: apps/app/__tests__ apps/api/__tests__`), e o app lê `card.stageResults ?? []`. Nenhuma
action nova; quem quebra: ninguém.

## 6. API

Nenhuma rota nova. Fluxo do `result`:

```
POST /agent/tools/complete_stage  |  MCP tools/call complete_stage
  → callAgentTool (safeParse com completeStageInputSchema, escopo do token)
  → completeStage (agent-tools.ts)
  → completeRun({ ..., stageResult: event.input.result })
  → runRepository.finishOnCard({ ..., stageResult })
  → applyCompletion: transaction.update(card, { ..., "stageResults.<stageKey>": { label, tone, at: now } })
```

Exemplo de chamada (HTTP):

```json
POST /agent/tools/complete_stage
Authorization: Bearer <runToken>
{
  "cardId": "b1__ideia-x",
  "stage": "triagem",
  "outcome": "success",
  "summary": "### Triagem: reprovada\n\n...",
  "result": { "label": "Reprovada · 23/35", "tone": "negative" }
}
```

Resposta igual à de hoje: `200 { "data": { "ignored": false } }`.

| `error.code` | Status | Quando |
|--------------|--------|--------|
| `VALIDATION_FAILED` | 400 | `label` vazio, só espaços, acima de 40 depois do `trim`; `tone` fora da lista |
| demais | como hoje | nada muda no resto do `complete_stage` |

### 6.1 Pseudo-diffs

`apps/api/(shared)/lib/agent-contract/agent-tools.ts` (`completeStage`, `:183`):

```diff
     const result = await completeRun({
         board: ctx.board,
         runId: ctx.run.id,
         outcome: event.input.outcome,
         endReason: closing.endReason,
         usageResetAt: closing.usageResetAt,
         summary: event.input.summary,
         checksReport: event.input.checksReport,
+        stageResult: event.input.result,
         trigger: ctx.run.trigger,
         now: ctx.now,
     });
```

`refuseDiscard` não repassa o `result`: o descarte foi recusado e a etapa fecha como `failed` (D4).

`apps/api/(shared)/lib/orchestrator/orchestrator.ts` (`completeRun`):

```diff
 export async function completeRun(input: {
     ...
     checksReport?: ChecksReport;
+    /** The short result the stage reported; the card keeps the last one of each stage. */
+    stageResult?: StageResult;
     ...
 }) {
     ...
     const result = await runRepository.finishOnCard({
         runId: input.runId,
         close: { ... },
         summary: input.summary ?? null,
+        stageResult: input.stageResult ?? null,
         config: board.config,
         plan: ...,
         now,
     });
```

E no executor de teste (`orchestrator.ts:1025`):

```diff
             await completeRun({
                 board,
                 runId: run.id,
                 outcome: report.outcome,
                 endReason: "agent",
+                stageResult: report.result,
                 now,
             });
```

`apps/api/(shared)/repositories/run.repository.ts` (`finishOnCard` e `applyCompletion`):

```diff
     async finishOnCard(input: {
         runId: string;
         close: RunClose;
         summary?: string | null;
+        stageResult?: StageResult | null;
         ...
                 return this.applyCompletion(transaction, {
                     ...
                     summary: input.summary ?? null,
+                    stageResult: input.stageResult ?? null,
                     ...
                 });

     private applyCompletion(transaction, input: {
         ...
         summary: string | null;
+        stageResult: StageResult | null;
         ...
     }) {
         ...
         transaction.update(this.cardRef(card.id), {
             ...position,
             ...
             lastRun: lastRunOf(run, input.close, now, input.summary),
+            ...(input.stageResult === null
+                ? {}
+                : {
+                      [`stageResults.${run.stageKey}`]: stageResultDocument(
+                          input.stageResult,
+                          now
+                      ),
+                  }),
             ...
             updatedAt: now,
         });
```

`apps/api/(shared)/mappers/card.mapper.ts`:

```ts
/** The stored shape of one stage result: the instant as a `Date`, kept as a `Timestamp`. */
export function stageResultDocument(result: StageResult, at: Date): Record<string, unknown> {
    return { label: result.label, tone: result.tone, at };
}

function toStageResults(value: unknown): CardStageResult[] {
    return Object.entries(asRecord(value))
        .map(([stageKey, entry]) => {
            const stored = asRecord(entry);
            const label = textOrNull(stored.label)?.trim().slice(0, STAGE_RESULT_LABEL_MAX);
            const tone = STAGE_RESULT_TONES.find((candidate) => candidate === stored.tone);
            if (!(label && tone) || stored.at == null) {
                return null;
            }
            return { stageKey, label, tone, at: normalizeFirestoreInstant(stored.at) };
        })
        .filter((result): result is CardStageResult => result !== null)
        .sort((left, right) => left.at.localeCompare(right.at) || left.stageKey.localeCompare(right.stageKey));
}

// em toDTO:
            lastRun: toLastRun(record.lastRun),
+           stageResults: toStageResults(record.stageResults),
```

`toCardDTO` não precisa mudar: o campo passa pelo `...dto`. `stageResults` não entra em `PERSISTED_KEYS`, porque
só o `applyCompletion` escreve nele.

`apps/api/(shared)/lib/agent-contract/mcp.ts:94`:

```diff
     complete_stage:
-        "Report the stage result with the summary; the board decides where the card goes. Outcome discarded ...",
+        "Report the stage result with the summary; the board decides where the card goes. When the stage gives a verdict or a score, also send result: a plain-text label of up to 40 characters a person understands without opening the card, and a tone; the board shows it as a badge on the card. Outcome discarded ...",
```

`apps/api/(shared)/lib/orchestrator/fake-executor.ts` (`fakeReport`): um resultado por desfecho, para o QA
produzir os estados sem agente de verdade (D13):

```ts
const FAKE_RESULTS: Partial<Record<StageOutcome, StageResult>> = {
    success: { label: "Teste · 30/35", tone: "positive" },
    needs_input: { label: "Teste · aguarda resposta", tone: "caution" },
    needs_rework: { label: "Teste · 12/35", tone: "negative" },
};
// failed não manda resultado: prova que uma etapa sem result não apaga o anterior.
```

Os rótulos começam com "Teste" para não colidir com "Aprovada" e "Reprovada", que já aparecem no selo de status
da spec na Lista.

Execuções de descoberta e de auditoria aceitam o `result` no schema e o ignoram: não há card (D7).

## 7. Front (`apps/app`)

Base: `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/`.

### 7.1 Telas

- Tela · card do quadro (Kanban, todas as colunas, Concluído e Descartados inclusive) · o selo do resultado mais
  recente · estados: carregando (o esqueleto do quadro de hoje), vazio (card sem resultado: nada aparece, sem
  placeholder), erro (o `LoadErrorState` do quadro de hoje), cheio (um selo abaixo do título).
- Tela · Lista · o selo na linha e a ordenação por resultado · estados: carregando e erro como hoje, vazio (slot
  vazio que mantém o alinhamento), cheio (selo no slot; com "Resultado" ligado, as seções saem ordenadas pelo
  `tone`).
- Tela · detalhe do card · o bloco "Resultados" no topo · estados: carregando (`CardDetailSkeleton` de hoje),
  vazio (o bloco não aparece), erro (o `LoadErrorState` de hoje), cheio (uma linha por etapa, na ordem das
  colunas).

Componentes do `@repo/design-system` reutilizados: `Badge` (variantes `success`, `warning`, `destructive`,
`neutral`), `ToggleGroup`/`ToggleGroupItem` (mesmo desenho do `BoardViewToggle`). Nada novo no design system,
nenhuma troca de paleta, fonte ou acento (direção travada em `design-overhaul`). Não houve busca de referência
visual (sem o MCP da Uizze); a forma segue o selo e o alternador que o board já usa. Sem motion novo: o selo entra
com o card, que já tem a entrada de `hasArrived`.

### 7.2 Árvore de arquivos

```
boards/(components)/
  stageResults.ts          novo: latestStageResult, stageResultsInColumnOrder, sortByStageResult
  StageResultBadge.tsx     novo: o selo (tone → variante, prefixo sr-only, title)
  CardStageResults.tsx     novo: bloco "Resultados" do detalhe
  BoardCardItem.tsx        prop config; selo abaixo do título
  BoardColumns.tsx         repassa config ao BoardCardItem
  BoardListView.tsx        slot do selo na linha; alternador de ordem; ordenação das seções
boards/(pages)/[id]/cards/[slug]/
  CardDetailClient.tsx     CardStageResults no topo de main (fora de Rascunhos)
```

Sem hook, `queryKeys`, rota, formulário ou store novos: os dados vêm no `CardDTO` que `useListBoardCards` e
`useFindBoardCardBySlug` já buscam.

### 7.3 `stageResults.ts`

```ts
import type { BoardConfig, StageResultTone } from "@repo/kanban-contract";
import type { CardDTO, CardStageResultDTO } from "@repo/sdk/src/types";
import { stageKeysInColumnOrder } from "./stageColumnName";

const TONE_RANK: Record<StageResultTone, number> = { positive: 0, caution: 1, negative: 2, neutral: 3 };
const WITHOUT_RESULT = 4;

/** The newest result of the card, by when the stage reported it. */
export function latestStageResult(card: Pick<CardDTO, "stageResults">): CardStageResultDTO | null;

/** One result per stage, in the order of the board's columns; stages gone from board.yml go last, oldest first. */
export function stageResultsInColumnOrder(
    results: CardStageResultDTO[],
    config: Pick<BoardConfig, "stages">
): CardStageResultDTO[];

/** Positive, caution, negative, neutral, then cards without a result; ties keep the newest result first, then the board's order. */
export function sortByStageResult(cards: CardDTO[]): CardDTO[];
```

`sortByStageResult` devolve um array novo (não muta a lista do React Query) e usa a estabilidade do
`Array.prototype.sort` para manter a ordem do quadro no empate total.

### 7.4 `StageResultBadge.tsx`

```tsx
const VARIANT_OF = {
    positive: "success",
    caution: "warning",
    negative: "destructive",
    neutral: "neutral",
} as const;

export function StageResultBadge({ result, stageName, boardsDictionary, className }: {
    result: CardStageResultDTO;
    stageName: string;
    boardsDictionary: BoardsDictionary;
    className?: string;
}) {
    const resultCopy = boardsDictionary.board.card.result;
    return (
        <Badge
            className={cn("min-w-0 max-w-full", className)}
            title={fillMessage(resultCopy.title, { stage: stageName, label: result.label })}
            variant={VARIANT_OF[result.tone]}
        >
            <span className="sr-only">{fillMessage(resultCopy.stagePrefix, { stage: stageName })}</span>
            <span className="truncate">{result.label}</span>
        </Badge>
    );
}
```

- `stageName` = `stageColumnName(config, result.stageKey, boardsDictionary) ?? result.stageKey`, como faz
  `CardArtifacts.tsx:150-151`.
- O `label` vai como nó de texto. Nada de markdown, `dangerouslySetInnerHTML` ou link: o React escapa o conteúdo
  (regra de ouro 16).
- 40 caracteres em `text-xs` cabem quase sempre na largura do card; quando não cabem, o `truncate` corta com
  reticências e o `title` mostra o texto inteiro.

### 7.5 `BoardCardItem.tsx`

```diff
 type BoardCardItemProps = {
     card: CardDTO;
+    config: Pick<BoardConfig, "stages">;
     ...
 };
 ...
             </div>
+            <CardResult boardsDictionary={boardsDictionary} card={card} config={config} />
             {position === null && !runControls ? (
                 <CardStatusBadges ... />
```

`CardResult` (função local do arquivo) pega `latestStageResult(card)` e desenha o `StageResultBadge`, ou nada.
O selo fica fora de `CardStatusBadges` de propósito: aquele bloco some num card comum de Concluído (`:99-101`) e
quando há `runControls`, e o selo precisa aparecer nos dois casos. Em Tarefas ele também aparece (um card
reaberto pode ter resultado). `BoardColumns.tsx:168` passa `config={config}`.

### 7.6 `BoardListView.tsx`

1. Slot do resultado em `ListCardRow`, entre o título e `RowBadges`:

```tsx
<div className="flex min-w-0 md:w-44 md:shrink-0">
    {latest ? <StageResultBadge ... /> : null}
</div>
```

   A largura fixa no `md+` alinha o selo entre as linhas de uma seção, o que dá o efeito de coluna; no mobile a
   linha quebra como hoje.

2. Alternador de ordem acima das seções, com o desenho do `BoardViewToggle`:

```tsx
const [order, setOrder] = useState<"board" | "result">("board");
<ToggleGroup aria-label={sortCopy.label} type="single" value={order} onValueChange={...}>
    <ToggleGroupItem value="board">{sortCopy.board}</ToggleGroupItem>
    <ToggleGroupItem value="result">{sortCopy.result}</ToggleGroupItem>
</ToggleGroup>
```

   Só aparece quando algum card do quadro tem resultado, para não pôr controle sem efeito na tela.

3. Ordenação: com `order === "result"`, cada seção recebe `sortByStageResult(cards)`, menos Tarefas (a fila tem
   prioridade, e "Mover para o topo/Subir/Descer" usa o índice da linha) e a seção de não prontos (desenhada por
   `NotReadyCards`). Estado local da vista, sem persistir (D11).

### 7.7 Detalhe: `CardStageResults.tsx`

```tsx
<section aria-labelledby={titleId} className="flex flex-col gap-2">
    <h2 id={titleId} className="font-semibold text-sm tracking-tight">{detailCopy.stageResults.title}</h2>
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-1.5 text-sm">
        {ordered.map((result) => (
            <Fragment key={result.stageKey}>
                <dt className="text-muted-foreground">{stageName}</dt>
                <dd className="flex min-w-0 flex-wrap items-center gap-2">
                    <StageResultBadge ... />
                    <time className="text-muted-foreground text-xs" dateTime={result.at}>{formatDateTime(result.at)}</time>
                </dd>
            </Fragment>
        ))}
    </dl>
</section>
```

Sem resultado, o componente devolve `null`. Entra como primeiro filho de `main` em `CardPageBody`
(`CardDetailClient.tsx:461`), antes do `CardDiscardBanner`, e vale para a página e para o detalhe embutido. Em
Rascunhos (`SpecDraftDetail`) não entra (D12).

## 8. i18n (pt-br)

`packages/internationalization/translations/apps/app/pages/common/boards.ts`:

```ts
board: {
    view: {
        // existentes...
        sort: {
            label: "Ordem da lista",
            board: "Ordem do quadro",
            result: "Resultado",
        },
    },
    card: {
        // existentes...
        result: {
            stagePrefix: "Resultado de {stage}:",
            title: "{stage}: {label}",
        },
    },
},
cardDetail: {
    // existentes...
    stageResults: {
        title: "Resultados",
    },
},
```

O leitor de tela lê "Resultado de Triagem: Reprovada · 23/35"; o `title` mostra "Triagem: Reprovada · 23/35". Os
nomes dos `tone` não viram copy: o selo mostra o texto do agente, e o `tone` só escolhe a cor e a ordem. Sem
`apiErrors` novo.

## 9. Kit e docs

- `kit/.claude/rules/board-mode.md`, logo depois da lista de `outcome` do `complete_stage` (`:125-136`), um item
  novo:

  ```markdown
  - Quando a etapa dá um veredito ou uma nota, mande também `result`: `label` com um rótulo curto que a pessoa
    entende sem abrir o card (texto puro, até 40 caracteres, ex.: `Reprovada · 23/35`, `2 achados críticos`,
    `3 de 12 critérios falharam`) e `tone` ∈ `positive` · `caution` · `negative` · `neutral`. O board mostra o
    rótulo como selo no card, com a cor do `tone`. Sem veredito, não mande: o selo da etapa anterior continua.
  ```

- `KIT_VERSION = 7` em `packages/kanban-contract/src/kit.ts`, `7` em `kit/.kanban/kit-version`, digest novo em
  `MANAGED_DIGESTS[7]` (`kitSync.test.ts:18`; o teste mostra o valor recebido quando falha) e
  `node kit/apply.mjs . --update --yes` na raiz, que leva a mudança a `.claude/rules/board-mode.md` e grava `7` em
  `.kanban/kit-version` deste repositório. O `apply.mjs` não muda.
- `kit/README.md`: nada a mudar; o procedimento de "Mudar um trecho gerenciado" é o que esta tarefa segue.
- `docs/board/CONTRACT.md:84`: na linha do `complete_stage`, `result?` (`label` até 40 caracteres, aparado;
  `tone` ∈ `positive` · `caution` · `negative` · `neutral`). Na coluna do efeito: o card guarda o último
  resultado de cada etapa e mostra o mais recente como selo; em descoberta e auditoria o campo é ignorado.

Repositórios com o kit antigo continuam funcionando: o campo é opcional, os cards ficam sem selo e o aviso de
versão atrasada aparece na Configuração (`BoardKitVersionNotice.tsx`).

## 10. Autorização e segurança

- Escrita: só pelo token do `run`, que só alcança o card e a etapa dele (`agent-scope.ts:18`). A etapa gravada é
  `run.stageKey`, nunca um campo livre do input.
- Um `complete_stage` repetido depois do fechamento volta `{ ignored: true }` sem efeito (`agent-tools.ts:313-319`),
  e um `run` que já não é o ativo do card não escreve no card (`run.repository.ts:798`).
- Leitura: junto com o card, sob `requireBoardApi("view")`. Nada muda nos papéis.
- Conteúdo: `label` é dado do agente. Tamanho limitado na borda (Zod) e de novo no mapper; desenhado como texto.
  Não volta para agente nenhum (não entra no `get_card`).

## 11. Decisões tomadas sem você

| # | Decisão | Regra | Produto? |
|---|---------|-------|----------|
| D1 | `stageResults` é um mapa por chave de etapa no documento do card, escrito com o caminho `stageResults.<etapa>` na transação que já fecha o `run`. A substituição da mesma etapa e a preservação das outras saem de graça, sem ler e reescrever o mapa. | least_impact | não |
| D2 | O DTO expõe `stageResults?: CardStageResultDTO[]`, opcional e ordenado por data, como `coverImage?` e `activeRun?`. Evita mexer em 14 fixtures de teste. | repo_pattern | não |
| D3 | `label` acima de 40 caracteres é recusado (400 `VALIDATION_FAILED`), não cortado. Todo texto do contrato dos agentes recusa o que passa do limite, e o `maxLength` aparece no JSON Schema do MCP. Um corte no schema exigiria `transform`, que o `z.toJSONSchema` não representa. O mapper corta em 40 só como defesa, e a tela usa `truncate` + `title`. | repo_pattern | não |
| D4 | O resultado é gravado com qualquer `outcome`, sob `run.stageKey`, só quando o fechamento vale para o `run` ativo do card. Descarte recusado não grava resultado: a etapa fecha como `failed`. | least_impact | não |
| D5 | O resultado fica só no card; o evento `report` da linha do tempo não ganha o campo. | spec | não |
| D6 | Reabrir o card e sincronizar o backlog não apagam `stageResults`. Só a mesma etapa, rodando de novo com `result`, substitui o dela. | spec | não |
| D7 | Execuções de descoberta e de auditoria aceitam e ignoram o `result`. | least_impact | não |
| D8 | Quatro cores, uma por `tone`, com as variantes do `Badge`: `positive` → `success`, `caution` → `warning`, `negative` → `destructive`, `neutral` → `neutral`. | spec | sim |
| D9 | No card do quadro e na Lista, só o resultado mais recente (por `at`); no detalhe, o último de cada etapa, na ordem das colunas, com as etapas que saíram do `board.yml` no fim, pela chave crua. | spec | sim |
| D10 | A Lista ganha um slot de largura fixa (`md+`) para o selo e um alternador "Ordem do quadro · Resultado". A ordem por resultado é positivo, atenção, negativo, neutro e sem resultado; no empate, o resultado mais novo primeiro, depois a ordem do quadro. Tarefas e não prontos mantêm a fila. A spec pede "ordenável pelo `tone`" sem dizer a ordem; "positivo primeiro" atende o sinal de pronto (separar aprovadas de reprovadas). | spec | sim |
| D11 | A escolha de ordem da Lista vive no estado da vista e volta para "Ordem do quadro" ao recarregar. | least_impact | não |
| D12 | O bloco "Resultados" do detalhe não entra na tela de Rascunhos. | least_impact | não |
| D13 | O executor de teste manda um resultado por desfecho (`success` positivo, `needs_input` atenção, `needs_rework` negativo, `failed` nenhum), com rótulos que começam com "Teste", para o QA produzir os estados. | repo_pattern | não |
| D14 | O texto visível do selo é só o `label`; o nome da etapa vai no `title` e num prefixo `sr-only`. | spec | sim |
| D15 | Tipos e schema do resultado moram num módulo novo do `@repo/kanban-contract` (`stageResult.ts`), não na API nem no SDK. | repo_pattern | não |
| D16 | A descrição do `complete_stage` no MCP passa a citar o `result`. | repo_pattern | não |
| D17 | `KIT_VERSION` sobe para 7, porque o texto do `board-mode.md` do kit muda. | spec | não |

## 12. Testes

Todos no nível mais barato que prova o comportamento, com uma exceção justificada.

| Arquivo | Nível | O que prova |
|---------|-------|-------------|
| `packages/kanban-contract/__tests__/agentContract.test.ts` | schema | `result` opcional; `label` de 40 aceito e de 41 recusado; vazio e só espaços recusados; `label` aparado; `tone` fora da lista recusado |
| `packages/kanban-contract/__tests__/kitSync.test.ts` | existente | versão 7 com digest novo; `.claude` e `.kanban` em dia com o kit |
| `apps/api/__tests__/cardMapper.test.ts` | mapper | mapa → array ordenado por `at`; `Timestamp` → ISO; entrada com `tone` desconhecido ou `label` vazio descartada; `label` acima de 40 cortado; documento sem o campo → `[]` |
| `apps/api/__tests__/agentToolsRoutes.test.ts` | rota com `vi.mock` | `completeRunMock` recebe `stageResult` quando há `result` e `undefined` sem ele; descarte recusado não repassa; `label` de 41 → 400 `VALIDATION_FAILED` e `completeRun` não é chamado |
| `apps/api/__tests__/agentMcp.test.ts` | rota | `tools/list` traz `result` no `inputSchema` do `complete_stage`, com `maxLength: 40` e o `enum` do `tone` |
| `apps/api/__tests__/fakeExecutor.test.ts` | unitário | `fakeReport` manda o resultado de cada desfecho e nenhum em `failed` |
| `apps/api/__tests__/orchestratorRuns.emulator.test.ts` | emulador | Um caso novo: etapa A fecha com resultado, etapa B fecha sem resultado e A continua lá, A roda de novo com outro resultado e substitui o anterior; o `at` volta como ISO. Prova o que o unitário não alcança: o caminho `stageResults.<etapa>` com hífen dentro de uma transação real e a ida e volta do `Timestamp` |
| `apps/app/__tests__/stageResults.test.ts` | função pura | mais recente por `at`; ordem das colunas com etapa fora do `board.yml` no fim; ordenação por `tone` com empates e cards sem resultado no fim; não muta a entrada |
| `apps/app/__tests__/stageResultBadge.test.tsx` | componente | variante por `tone`; prefixo `sr-only` e `title` com o nome da etapa; `label` com `<b>` aparece como texto |
| `apps/app/__tests__/boardCardItem.test.tsx` (novo) | componente | card de Concluído e de Descartados mostram o selo do resultado mais recente; card sem resultado não mostra nada |
| `apps/app/__tests__/boardListView.test.tsx` | componente | linha mostra o selo; alternador só aparece com resultado no quadro; "Resultado" reordena Concluído e não mexe em Tarefas |
| `apps/app/__tests__/cardStageResults.test.tsx` (novo) | componente | ordem das colunas, data, etapa removida pela chave crua; sem resultado → nada |

Fixture que monta `BoardCardItem` direto (`boardRenderCounts.test.tsx`, `cycleBadge.test.tsx`) ganha `config`.

## 13. O que o `/test` vai percorrer

Ambiente: emulador + `pnpm seed` + `pnpm dev`, com o executor de teste.

1. Produzir estados: `node apps/api/scripts/fake-executor.mjs script <boardId> <slug> success needs_rework
   failed` em um card e disparar as etapas pelo board. O primeiro fechamento grava "Teste · 30/35" (positivo); o
   segundo, "Teste · 12/35" (negativo) da etapa seguinte; o terceiro, `failed`, não grava nada e o selo da etapa
   anterior fica. Para `neutral` e para o limite de 40, usar `node apps/api/scripts/agent-token.mjs <boardId>
   <slug>` com um `run` ativo e chamar `POST /agent/tools/complete_stage` à mão (41 caracteres devem voltar 400).
2. Quadro: o card mostra só o selo mais recente, com a cor do `tone`; `title` "Etapa: rótulo"; leitor de tela lê
   o prefixo. Descartar um card com resultado e abrir Descartados: o selo continua, junto com o motivo. Levar
   um card a Concluído: o selo continua.
3. Lista: o selo aparece alinhado na mesma posição em todas as linhas de uma seção (`md+`); "Resultado" ordena
   Concluído e as colunas de etapa (positivo, atenção, negativo, neutro, sem resultado) e não mexe em Tarefas;
   "Ordem do quadro" volta.
4. Detalhe: o bloco "Resultados" aparece no topo, com uma linha por etapa na ordem das colunas e a data; um
   card sem resultado não mostra o bloco.
5. Temas claro e escuro: contraste AA do texto do selo nas quatro variantes. A 390 px: selo truncado com
   reticências quando não cabe, nada rola na horizontal, a Lista quebra a linha.
6. Papel `viewer`: vê selos, Lista e detalhe.

## 14. Critérios de aceite

- [ ] **`complete_stage` aceita `result` opcional**
  Uma chamada com `result: { label, tone }` válido fecha a etapa como hoje e grava o resultado no card. Sem
  `result`, o card fica exatamente como ficaria antes desta mudança. `label` vazio, só com espaços ou com mais de
  40 caracteres depois do `trim`, e `tone` fora de `positive` · `caution` · `negative` · `neutral`, voltam 400
  `VALIDATION_FAILED` e a etapa continua aberta para o agente corrigir.

- [ ] **Último resultado por etapa**
  Um novo `complete_stage` com `result` da mesma etapa substitui o anterior dela. Um `complete_stage` sem
  `result`, de qualquer etapa, não apaga nenhum resultado. Reabrir o card e sincronizar o backlog também não
  apagam. Um `complete_stage` repetido depois do fechamento (`ignored: true`) não muda nada.

- [ ] **Selo no card do quadro**
  O card mostra o resultado mais recente (pela data do fechamento) como selo abaixo do título, com a cor do
  `tone`. O texto visível é o rótulo; o `title` é "Etapa: rótulo" e o leitor de tela lê "Resultado de Etapa:
  rótulo". Card sem resultado não mostra selo nem espaço vazio.

- [ ] **Selo em Concluído e Descartados**
  Um card comum em Concluído e um card em Descartados mostram o selo, mesmo sem os outros selos de status. Em
  Descartados o selo aparece junto do motivo do descarte.

- [ ] **Coluna e ordenação na Lista**
  Cada linha da Lista tem o selo no mesmo lugar, alinhado entre as linhas no desktop. O alternador "Ordem do
  quadro · Resultado" só aparece quando algum card tem resultado. Com "Resultado", as seções de etapa, Concluído
  e Descartados ficam na ordem positivo, atenção, negativo, neutro e sem resultado, com o mais novo primeiro no
  empate; Tarefas e não prontos mantêm a ordem da fila, e mover na fila continua funcionando.

- [ ] **Bloco de resultados no detalhe**
  O detalhe do card (página e modal) mostra no topo "Resultados", com o último resultado de cada etapa na ordem
  das colunas e a data. Uma etapa que saiu do `board.yml` aparece no fim, pela chave. Card sem resultado não
  mostra o bloco; Rascunhos não mostra o bloco.

- [ ] **Rótulo é texto puro**
  Um `label` com `<b>`, `**` ou um link aparece literalmente, sem HTML nem markdown. Um rótulo longo demais para
  a largura do card é cortado com reticências, e o `title` mostra o texto inteiro.

- [ ] **Kit 7**
  `kit/.claude/rules/board-mode.md` e `.claude/rules/board-mode.md` documentam o `result` e quando mandar;
  `KIT_VERSION` é 7, `kit/.kanban/kit-version` e `.kanban/kit-version` são 7 e `kitSync.test.ts` passa. Um
  repositório com kit 6 continua fechando etapas sem `result`, e o board mostra o aviso de kit atrasado.

- [ ] **MCP expõe o campo**
  `tools/list` traz `result` no `inputSchema` do `complete_stage`, com `maxLength: 40` no `label` e o `enum` do
  `tone`, e a descrição da ferramenta cita o `result`.

- [ ] **Tema e tela pequena**
  Nos temas claro e escuro, o texto do selo nas quatro variantes tem contraste AA. A 390 px, quadro, Lista e
  detalhe não rolam na horizontal e o selo trunca em vez de estourar o card.

- [ ] **Leitura com papel `viewer`**
  Quem tem `viewer` vê os selos no quadro, na Lista e no detalhe. Quem não é membro continua recebendo 404
  `BOARD_NOT_FOUND` nas rotas do card, como hoje.

## 15. Ordem de implementação e commits

1. `feat(kanban-contract): accept a stage result on complete_stage` (`stageResult.ts`, `index.ts`,
   `agentContract.ts`, `run.ts`, teste do schema).
2. `feat(sdk): add stage results to the card`.
3. `feat(api): keep the last result of each stage on the card` (`agent-tools.ts`, `orchestrator.ts`,
   `run.repository.ts`, `card.mapper.ts`, `mcp.ts`, testes de rota, mapper, MCP e o caso do emulador).
4. `test(api): report stage results from the fake executor` (`fake-executor.ts` + teste).
5. `feat(app): show the stage result badge on board cards` (`stageResults.ts`, `StageResultBadge.tsx`,
   `BoardCardItem.tsx`, `BoardColumns.tsx` e testes).
6. `feat(app): sort the list view by stage result` (`BoardListView.tsx` + teste).
7. `feat(app): list stage results on the card detail` (`CardStageResults.tsx`, `CardDetailClient.tsx` + teste).
8. `feat(internationalization): copy for stage results`.
9. `feat(claude): document the stage result for agents` (kit, `.claude`, `.kanban/kit-version`,
   `kit/.kanban/kit-version`). O `KIT_VERSION` e o digest moram em `packages/kanban-contract`; se o revisor
   quiser um commit por pacote, eles vão num `chore(kanban-contract): bump kit version to 7` logo depois.
10. `docs(board): document the stage result on complete_stage`.
11. `docs(features): stage-result-badge`.

## 16. Env e config

Nenhuma variável nova, nenhum índice, nenhuma regra do Firestore, nenhuma mudança de CSP.

## 17. Riscos

- **Agente que passa de 40 caracteres.** A chamada volta 400 e a etapa fica aberta até o agente corrigir. O
  limite aparece no JSON Schema e na regra do kit; o `VALIDATION_FAILED` não diz qual campo falhou, o que é
  comportamento existente para todos os campos.
- **Kit desatualizado nos repositórios importados.** Até atualizarem, os cards ficam sem selo. O aviso de versão
  na Configuração cobre isso.
- **Rótulo enganoso.** O agente escolhe texto e `tone`; o board não confere coerência entre os dois. A spec aceita
  isso ao deixar a nota em texto livre.
- **Cards antigos sem selo.** Aceito na spec: reconstruir a partir dos `summary` antigos não vale o custo.
