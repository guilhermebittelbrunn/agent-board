# Plano: previsão de duração da etapa e do ciclo (`stage-duration-forecast`)

- **Spec:** `specs/features/stage-duration-forecast.md` (aprovada no board). Problema, evidência e corte de MVP vêm dela.
- **Branch:** `feat/stage-duration-forecast`
- **Depende de:** nada novo. Usa `runDurationMs` (`flow-metrics`) e a tela do ciclo (`cycle-runs`), ambos entregues.
- **Fase do roadmap:** 3 (frontmatter da spec).
- **Modo:** ciclo do board, sem perguntas. As decisões estão em "Decisões tomadas sem você", no fim.

## Resumo

O diálogo de disparo mostra, para a etapa escolhida, a faixa "costuma levar X–Y min" (mediana–p80 das
últimas 20 runs com sucesso daquela etapa). A tela do ciclo mostra a previsão de término do ciclo em
andamento, somando o tempo típico das etapas que faltam a cada tarefa, uma depois da outra. Etapa com menos
de 5 amostras não tem faixa, e o ciclo que depende dela não mostra previsão.

A regra (filtro das runs, mediana, p80, mínimo de amostras e soma do ciclo) fica em
`@repo/kanban-contract`. A API ganha uma rota de leitura, `GET /boards/:id/stage-estimates`, que faz uma
única consulta das 200 runs terminadas mais recentes do board com o índice que já existe e agrupa em
memória. O app lê essa rota com cache de 5 minutos, compartilhado entre o diálogo e a tela do ciclo. Nada
é gravado e não há índice novo.

---

## Etapa 1: análise

### 1. Contexto

**Objetivo.** Dar a quem dispara uma etapa ou acompanha um ciclo uma referência de quanto aquilo costuma
levar, no lugar onde a decisão acontece: o diálogo de disparo e a tela do ciclo.

**Fora de escopo** (da spec): previsão pelo tamanho da spec e alerta de run mais lenta que o normal. Também
fica fora, por decisão deste plano: faixa no card que está rodando (o quadro), previsão em ciclo pausado ou
na fila, ajuste pela concorrência do ciclo (a spec pede soma sequencial) e retrabalho na soma (a spec já
registra que ele não entra).

**Corte de MVP.**

1. Regra pura no contrato: estimativa por etapa e previsão do ciclo.
2. Rota `GET /boards/:id/stage-estimates`, papel `view`.
3. Linha "Duração típica" no diálogo de disparo.
4. Linha "Previsão de término" no bloco Andamento da tela do ciclo.
5. Textos no dicionário.

**Apps impactados:** `packages/kanban-contract`, `packages/sdk`, `apps/api`, `apps/app`,
`packages/internationalization`. Nenhuma mudança em `apps/runner`, `firestore.indexes.json` ou
`firestore.rules`.

**Papel no board.** `view`. A tela do ciclo é aberta por qualquer membro (`cycles/[cycleId]/route.ts`
usa `requireBoardApi("view", ...)`), e a estimativa não revela nada além do que a página Números já mostra
para o mesmo papel (`metrics/route.ts:8`). O diálogo de disparo só abre para quem pode disparar, mas a rota
não precisa ser mais restrita que o dado.

**Env nova:** nenhuma. **Dependência nova:** nenhuma.

### 1.1 Fontes

A spec, `packages/kanban-contract/src/run.ts`, `flowMetrics.ts`, `cycle.ts`, a rota e a lib das métricas,
o repositório de runs, o diálogo de disparo, a tela do ciclo e as features `flow-metrics`,
`firestore-read-budget`, `cycle-runs`, `cycle-controls` e `cycle-schedule`. Não há link externo nem print.
**Referências não lidas:** nenhuma.

### 1.2 O que existe e de onde sai cada dado

| Dado | Origem real | Evidência |
|------|-------------|-----------|
| Duração de uma run | `runDurationMs`: de `claimedAt` (ou `startedAt`) a `finishedAt`, piso 0, `null` sem início ou fim | `packages/kanban-contract/src/run.ts:83` |
| Runs terminadas do board, mais recentes primeiro | `runRepository.listFinishedSince(boardId, since, limit)`: `boardId ==`, `finishedAt >= since`, `orderBy finishedAt desc`, `limit` | `apps/api/(shared)/repositories/run.repository.ts:368-381` |
| Índice dessa consulta | `run (boardId asc, finishedAt desc)`, declarado desde `flow-metrics`; a publicação em produção ainda está desmarcada no checklist, como pendência da página Números | `firestore.indexes.json` (bloco `run`), `docs/PRE-PRODUCTION.md:708` |
| Média por etapa hoje | `tallyRun` soma duração das runs `success`; `averageDurationMs` divide | `flowMetrics.ts:238`, `flowMetrics.ts:303` |
| Onde a etapa do card começou a rodar | `card.activeRun.claimedAt` / `startedAt`, preservados no DTO do card | `run.ts:222` (`CardActiveRun`), `card.mapper.ts:398` (`toActiveRun`), `cycle-detail.ts:79-82` (`toCardDTO`) |
| Etapa onde o ciclo para | `cycleHoldStageKey(config, until)`: `testing` para na etapa antes da PR; `pull_request` devolve `null` e o card entra na etapa da PR | `packages/kanban-contract/src/cycle.ts:108` |
| Primeira etapa de um item do ciclo | `startItem` dispara sempre `stages[0]` | `apps/api/(shared)/lib/orchestrator/cycle.ts:214` |
| O que o diálogo lê hoje | `StageRunDialogs` usa `useListBoardCycles` e `useFindBoardExecutorOptions` (`enabled: trigger !== null`, `staleTime: 0`, `gcTime: 0`, papel `trigger`) | `StageRunDialogs.tsx:79-89`, `useFindBoardExecutorOptions.tsx`, `executor-options/route.ts:4` |
| O que a tela do ciclo lê hoje | `useFindBoardById` + `useFindBoardCycleById`, este com `refetchInterval` a cada 15 s enquanto o ciclo está vivo | `CycleDetailClient.tsx:152-161`, `useFindBoardCycleById.tsx` |
| Formatação de duração existente | `formatRunDuration` tem precisão de segundos ("12 min 4 s"), boa para uma run, ruim para faixa | `cardRunLabels.ts:13` |
| Formatação de horário no fuso de exibição | `useFormatDisplayTime`, `useFormatDisplayDateTime` | `apps/app/shared/lib/formatDisplayDateTime.ts:52`, `:61` |

**Lacuna confirmada no código.** A duração típica só existe como média, num relatório por período. O
diálogo e a tela do ciclo não recebem nenhum dado de duração.

### 1.3 Regra da estimativa por etapa

Uma run entra na amostra da etapa quando:

- `kind === "card"` (descoberta, auditoria e preparo do repositório ficam fora);
- `outcome === "success"` (o que a spec chama de "bem-sucedida");
- `stageKey` é uma etapa atual do `board.yml` (etapa renomeada ou removida não conta);
- `trigger` não está em `pr_comment`, `pr_conflict`, `pr_checks`, `continue` e `discard`. Os três
  primeiros rodam outro comando na etapa da PR (`/mediate`, `/resolve-conflicts`, `/fix-checks`), `continue`
  é só o resto de uma sessão que bateu no limite de turnos e `discard` roda a etapa de registro do descarte;
- `runDurationMs(run) !== null`;
- `deletedAt === null` (filtrado na API antes de chamar o contrato, porque o tipo do contrato não carrega
  esse campo).

Por etapa, as amostras são ordenadas por `finishedAt` desc (a função ordena por conta própria, sem
depender da ordem da consulta) e ficam as **20** primeiras. Com **menos de 5**, `medianMs` e `p80Ms` são
`null`. Com 5 ou mais:

- percentil pelo método **nearest-rank**: ordena as durações em ordem crescente, `rank = ceil(p / 100 × n)`,
  valor = `sorted[rank - 1]`;
- `medianMs` = percentil 50, `p80Ms` = percentil 80.

Com nearest-rank os dois valores são sempre durações que aconteceram e `p80Ms >= medianMs`. Exemplos:
n = 5 → mediana é a 3.ª, p80 é a 4.ª; n = 20 → mediana é a 10.ª, p80 é a 16.ª.

### 1.4 Regra da previsão do ciclo

Entrada: as etapas do board, `cycle.options.until`, os itens do ciclo com o card de cada um (por slug), as
estimativas e `now`.

1. **Última etapa que o ciclo roda (`endIndex`).** Com `until: "testing"`, o índice de
   `cycleHoldStageKey`. Com `until: "pull_request"`, o índice da etapa da PR (o card entra nela e roda o
   comando de entrada, `/observe` neste repositório); sem etapa de PR, a última etapa.
2. **Itens que contam:** `pending` e `running`. `done`, `waiting_input`, `failed`, `skipped` e `stopped` já
   saíram do ciclo e somam 0.
3. **Etapas que faltam a um item:**
   - `pending`, ou `running` sem card em `lane: "stage"`: todas, de `0` a `endIndex` (o ciclo sempre
     começa pela primeira etapa);
   - card em `lane: "done"`, ou numa etapa depois de `endIndex`: nenhuma;
   - card em `lane: "stage"` na etapa `i` com `state: "idle"`: a etapa já terminou e a próxima vai entrar
     na fila, então contam `i + 1` a `endIndex`;
   - card na etapa `i` com outro estado (`queued`, `running`, `failed` à espera de nova tentativa):
     `i` a `endIndex`, e a etapa `i` conta como `max(0, estimativa − decorrido)`, com
     `decorrido = now − (activeRun.claimedAt ?? activeRun.startedAt)`. Sem `activeRun` ou sem início
     (fila), a etapa conta inteira.
4. **Soma** sequencial, separada para mediana e para p80, de todas as etapas que faltam a todos os itens.
5. **Sem previsão (`null`)** quando nenhum item conta ou quando alguma etapa necessária não tem estimativa.

A saída é `{ remainingMedianMs, remainingP80Ms }`. O app converte em horário: término entre
`now + remainingMedianMs` e `now + remainingP80Ms`.

**Quando aparece.** Só com o ciclo em `running`. Em `queued` a tela já mostra o `EmptyState` no lugar do
Andamento (`CycleDetailClient.tsx:197-201`); em `paused` o relógio não anda para o ciclo; em `finished` e
`stopped` não há o que prever.

**Por que horário e não duração restante.** A pergunta da spec é "volto em uma hora ou em um dia". O
horário responde direto. O contador "rodando até agora" do resumo já mostra a duração decorrida
(`CycleSummary.tsx`, `CycleCounterGrid`). Se o término não cai no dia de hoje (no fuso de exibição), o
texto leva data e hora.

### 2. Dados (Firestore)

#### 2.1 Coleção e documento

Nenhuma coleção nova, nenhum campo novo, nada gravado. A estimativa é calculada a cada leitura.

#### 2.2 Consulta e custo de leitura

Uma consulta por chamada da rota, reaproveitando o método e o índice que já existem:

```ts
runRepository.listFinishedSince(board.id, new Date(0), STAGE_ESTIMATE_READ_LIMIT) // 200
```

- `finishedAt >= new Date(0)` deixa de fora as runs vivas (`finishedAt: null`), como o comentário do
  método já diz (`run.repository.ts:368`). Não há janela de tempo: a spec pede as últimas 20 por etapa, não
  as de um período.
- **Por que 200.** Num board de 5 etapas, 20 amostras por etapa são 100 runs com sucesso. As 200 mais
  recentes dão folga para falhas, comandos da etapa da PR e runs de descoberta e auditoria. Se uma etapa
  rara ficar com menos de 20 dentro dessas 200, a estimativa usa as que tiver, e com menos de 5 não mostra.
- **Custo.** No máximo 200 leituras por chamada (consulta vazia cobra 1). O app guarda a resposta por 5
  minutos numa chave única por board, compartilhada entre o diálogo e a tela do ciclo, sem
  `refetchInterval`. Abrir o diálogo dez vezes em 5 minutos custa uma leitura de até 200 documentos. Para
  comparação, a página Números lê até 2.500 documentos por carga (`flow-metrics.ts:16`) com o mesmo
  `staleTime`.
- **Por que não uma consulta por etapa.** Daria exatamente 20 × etapas leituras, mas precisaria do índice
  composto `run (boardId, stageKey, outcome, finishedAt desc)`, um deploy de índice e uma consulta por
  etapa, e o filtro de `trigger` continuaria em memória. Fica registrado como caminho se o teto de 200
  se mostrar curto.
- **Por que não pendurar na resposta do ciclo ou do board.** O detalhe do ciclo é relido a cada 15 s
  enquanto o ciclo está vivo, e a lista de cards do board também tem polling. Somar até 200 leituras a cada
  poll quebraria o orçamento que a `firestore-read-budget` montou. A spec pede o campo "na resposta que o
  disparo e o ciclo já consomem"; o desvio está registrado nas decisões.

#### 2.3 Dados existentes

Runs antigas já têm `claimedAt`, `startedAt`, `finishedAt`, `outcome`, `trigger` e `kind` (o mapper aplica
padrão para `kind` e `trigger` ausentes, `run.mapper.ts:238` e `:252`). Não há backfill.

### 3. Contrato `@repo/sdk`

- Tipos novos no contrato (`StageDurationEstimate`, `StageEstimates`), reexportados no SDK como
  `BoardStageEstimatesDTO`.
- Action nova `apiClient.boardStageEstimates.find(boardId)`, registrada no `Client`.
- Nenhum tipo existente muda. Ninguém quebra.

### 4. API

#### 4.1 Rota e guard

`GET /boards/:id/stage-estimates`, `requireBoardApi("view", ...)`. O guard resolve o papel efetivo (regra
13) e entrega `ctx.board` com o `config`. Não há id de recurso além do board, então o escopo é o próprio
`boardId` da consulta.

#### 4.2 Validação

Sem corpo e sem query string. Nada a validar além do `:id`, que o guard já resolve.

#### 4.3 Persistência

Lib nova `apps/api/(shared)/lib/stage-estimates.ts` com `loadStageEstimates(board, now)`: lê, filtra
`deletedAt`, chama `computeStageEstimates`. Sem método novo no repositório.

#### 4.4 Erros

| `error.code` | Status | Quando |
|--------------|--------|--------|
| `STAGE_ESTIMATES_INDEX_MISSING` | 503 | A consulta falha por índice ausente (`isMissingIndexError`), mesmo padrão de `FLOW_METRICS_INDEX_MISSING` em `metrics/route.ts:15-24` |
| `FIRESTORE_QUOTA_EXCEEDED` | 503 | Já tratado de forma global pela `firestore-read-budget` |
| (do guard) | 401/403/404 | Sem sessão, sem papel, board inexistente |

O app não mostra erro dessa rota: a estimativa é informação auxiliar, então qualquer erro esconde a faixa e
a previsão. O texto em `apiErrors` existe porque todo código novo precisa dele
(`__tests__/apiErrorCodesTranslated.test.ts`).

### 5. Front (`apps/app`)

#### 5.1 Rotas e renderização

Nenhuma rota nova. Mudam dois componentes cliente que já existem: `TriggerStageDialog` (aberto por
`StageRunDialogs`, no quadro e no detalhe do card) e `CycleProgressTable` (na tela do ciclo e no detalhe
embutido). Sem prefetch RSC: o diálogo só lê quando abre, e a previsão não é o conteúdo principal da tela
do ciclo.

#### 5.2 Dados

- Hook novo `useFindBoardStageEstimates(boardId, { enabled })` + `findBoardStageEstimates(boardId)` no
  mesmo arquivo, com `useAuthorizedQuery`, `staleTime: 300_000`, sem `refetchInterval`.
- `queryKeys.boards.stageEstimates(id)`.
- `StageRunDialogs` chama o hook com `enabled: trigger !== null` e passa
  `estimate={stageEstimateOf(estimates, trigger.stageKey)}` ao diálogo.
- `CycleDetailClient` chama o hook com `enabled: detail?.cycle.status === "running"` e calcula a previsão
  com um helper do app (`cycleForecastOf`) que monta a entrada de `cycleForecast` a partir do ciclo, dos
  cards e do board.

#### 5.3 Telas

Direção visual: nenhuma peça nova. As duas linhas usam o que já existe na mesma tela (o `dl` de detalhes do
diálogo e o texto secundário `text-muted-foreground` do bloco Andamento). Sem motion novo. Sem referência
visual externa (o MCP da Uizze não foi usado).

```
Tela · Diálogo de disparo · objeto: a etapa a disparar · estados: carregando (linha ausente), vazio (< 5 amostras: linha ausente), erro (linha ausente), cheio (linha "Duração típica")
Componentes: o <dl> existente de runDetails (TriggerStageDialog.tsx:451); nenhum componente novo do @repo/design-system.

Tela · Ciclo (bloco Andamento) · objeto: o ciclo em andamento · estados: carregando (linha ausente), vazio (sem previsão: linha ausente), erro (linha ausente), cheio (linha "Previsão de término" + dica)
Componentes: o <section> e o <h2> de CycleProgressTable.tsx:100; texto secundário; nenhum componente novo.
```

**Diálogo.** Um quinto item no `dl` de `runDetails`, depois de "Limite":
`Duração típica` → `costuma levar 30–42 min`, com a nota `Mediana e p80 das últimas 20 execuções com
sucesso.` (o número é `samples`, que vai de 5 a 20). O item só entra com estimativa. Enquanto carrega,
nada aparece: a linha surge quando a resposta chega, e nas aberturas seguintes já vem do cache.

**Ciclo.** Abaixo do `h2` "Andamento", um parágrafo: `Previsão de término: entre 15:10 e 16:05`, e uma dica
menor: `Soma o tempo típico das etapas que faltam, uma tarefa depois da outra. Com dois runners termina
antes, e uma volta de retrabalho atrasa.` O horário segue o fuso de exibição. Sem `aria-live`: o detalhe do
ciclo é relido a cada 15 s e o horário mudaria a cada leitura.

**Formato da duração** (helper `formatEstimate`, novo, em `(components)/stageEstimateText.ts`):

- minutos arredondados, piso 1: `Math.max(1, Math.round(ms / 60_000))`;
- abaixo de 60 min: `{m} min`; a partir de 60: `{h} h` quando os minutos dão 0, senão `{h} h {m} min`;
- faixa com as duas pontas abaixo de 60 min: `costuma levar {from}–{to} min` (só números nas pontas);
- faixa com alguma ponta a partir de 60 min: `costuma levar {from} a {to}`, cada ponta com unidade;
- pontas iguais depois do arredondamento: `costuma levar cerca de {value}`.

Exemplos: 30 min e 42 min → `costuma levar 30–42 min`; 50 min e 1 h 10 min → `costuma levar 50 min a 1 h
10 min`; 20 s e 40 s → `costuma levar cerca de 1 min`.

**Previsão do ciclo:** `entre {from} e {to}`, ou `por volta de {time}` quando os dois horários coincidem no
minuto. Cada horário usa `useFormatDisplayTime` quando cai no mesmo dia que `now` no fuso de exibição
(`zonedDateKey`, `flowMetrics.ts`), senão `useFormatDisplayDateTime`.

#### 5.4 i18n e a11y

Textos novos em `packages/internationalization/translations/apps/app/pages/common/boards.ts`, nos blocos
`trigger` e `cycles.detail.progress` (árvore em §10.5). A linha do diálogo entra no `dl` com `dt`/`dd`, como
as outras. Unidades com `tabular-nums`, igual aos vizinhos.

### 6. Autorização e segurança

- A rota exige papel `view` no board, com o papel efetivo limitado pela permissão no GitHub.
- A resposta só tem chaves de etapa, contagens e durações. Nenhum segredo, login ou conteúdo de card.
- Autorização espelhada: o diálogo já só abre para quem pode disparar, e a API repete o guard de papel.
- Sem entrada do cliente além do `:id`. Sem superfície nova de escrita.

### 7. Testes

| Nível | Arquivo | O que prova |
|-------|---------|-------------|
| Unidade (contrato) | `packages/kanban-contract/__tests__/stageEstimate.test.ts` (novo) | `percentileNearestRank` (n = 1, 5, 20); mediana e p80 com 5 e 20 amostras; janela pega as 20 mais recentes por `finishedAt` mesmo com entrada fora de ordem; com 4 amostras devolve `null`; filtros: `failed`, `needs_rework`, `pr_comment`, `pr_checks`, `pr_conflict`, `continue`, `discard`, `kind: "discovery"`, duração `null` e etapa fora do `board.yml` não entram; etapas saem na ordem do `board.yml` |
| Unidade (contrato) | mesmo arquivo, `cycleForecast` | item `pending` soma de 0 a `endIndex`; `until: "testing"` para na etapa antes da PR; `until: "pull_request"` inclui a etapa da PR; board sem etapa de PR usa a última; card `running` desconta o decorrido com piso 0; card `queued` sem início conta a etapa inteira; card `idle` conta só as seguintes; card `done` ou depois de `endIndex` soma 0; itens `done`/`failed`/`waiting_input`/`skipped`/`stopped` não somam; etapa necessária sem estimativa → `null`; nenhum item aberto → `null` |
| Rota (`vi.mock` do guard e do repositório) | `apps/api/__tests__/stageEstimatesRoute.test.ts` (novo) | guard pedido com `"view"`; `listFinishedSince` chamado com `new Date(0)` e limite 200; run com `deletedAt` fica fora; resposta `{ data: { computedAt, stages } }`; índice ausente → 503 `STAGE_ESTIMATES_INDEX_MISSING` |
| Unidade (app) | `apps/app/__tests__/stageEstimateText.test.ts` (novo) | os cinco formatos de §5.3, incluindo o piso de 1 min e a virada para horas |
| Unidade (app) | `apps/app/__tests__/cycleForecastOf.test.ts` (novo) | monta a entrada certa a partir de ciclo, cards por slug e board; devolve `null` fora de `running` e sem estimativas |
| Componente | `apps/app/__tests__/triggerStageDialog.test.tsx` (existente, casos novos) | com `estimate` cheio a linha "Duração típica" aparece com o texto formatado; com `estimate` `null`/ausente não aparece |
| Componente | `apps/app/__tests__/cycleDetailClient.test.tsx` (existente, casos novos) | ciclo `running` com estimativas mostra "Previsão de término"; sem estimativa de alguma etapa, ou ciclo `paused`, não mostra |

Os testes que montam `StageRunDialogs` e `CycleDetailClient` mockam cada hook por módulo. Eles precisam de
um `vi.mock` do hook novo, senão o hook real procura o `QueryClient`:
`stageRunDialogs.test.tsx`, `stageRunDialogsExecutorChoice.test.tsx`,
`useStageRunDialogsContinue.test.tsx`, `useStageRunDialogsRunNow.test.tsx` e `cycleDetailClient.test.tsx`.

Nenhum teste de emulador. A consulta é a mesma de `listFinishedSince`, já provada contra o índice em
`apps/api/__tests__/flowMetricsQueries.emulator.test.ts`; a única diferença é o valor de `since`.

### 8. O que o `/test` vai percorrer

Fluxos, em light, dark e 390 px:

1. **Board sem histórico** (emulador recém-semeado: `pnpm seed` não cria runs). Arrastar um card para
   Análise: o diálogo abre sem a linha "Duração típica". Abrir um ciclo em andamento: sem "Previsão de
   término".
2. **Board com histórico.** Produzir pelo menos 5 runs `success` por etapa. Dois caminhos: rodar as etapas
   com o executor de teste (`fake`), que gera durações de segundos e deve mostrar `costuma levar cerca de
   1 min`; ou um script temporário que grava documentos `run` terminados no emulador com `claimedAt` e
   `finishedAt` escolhidos (ex.: 25, 30, 32, 35, 50 min), apagado no fim da etapa. Conferir no diálogo o
   texto exato contra o cálculo nearest-rank (para essas cinco: `costuma levar 32–35 min`).
3. **Uma etapa abaixo do mínimo.** Deixar 4 amostras numa etapa do meio: o diálogo daquela etapa não mostra
   a faixa, e o ciclo que ainda precisa dela não mostra previsão. Com a quinta amostra (após os 5 min de
   cache, ou recarregando a página), as duas aparecem.
4. **Ciclo em andamento.** Com estimativas em todas as etapas, iniciar um ciclo de 2 specs: a linha
   "Previsão de término: entre … e …" aparece abaixo de "Andamento" e o horário bate com a soma das
   etapas que faltam. Pausar o ciclo: a linha some. Retomar: volta.
5. **Faixa acima de 60 min.** Com durações de 50 a 80 min gravadas, o texto usa `a` e horas
   (`costuma levar 50 min a 1 h 10 min`).
6. **Papel `view`.** Um membro só com `view` abre a tela do ciclo e vê a previsão.

Estados sem caminho fácil de produzir no app: erro da rota (`STAGE_ESTIMATES_INDEX_MISSING`) fica provado
no teste de rota; no app, o efeito esperado é a linha ausente.

### 9. Critérios de aceite

Ver a seção "Critérios de aceite" no fim deste plano.

---

## Etapa 2: blueprint técnico

### 10.1 Contrato: `packages/kanban-contract/src/stageEstimate.ts` (novo)

```ts
import type { BoardConfig } from "./boardConfig";
import { findPullRequestStage } from "./boardConfig";
import type { CardLane } from "./boardLanes";
import type { CardState, StageOutcome } from "./cardState";
import { type CycleItemStatus, type CycleUntil, cycleHoldStageKey } from "./cycle";
import { type CardActiveRun, type RunKind, type RunTrigger, runDurationMs } from "./run";

export const STAGE_ESTIMATE_WINDOW = 20;
export const STAGE_ESTIMATE_MIN_SAMPLES = 5;
const MEDIAN = 50;
const P80 = 80;

/** Runs of another command on the stage, or the tail of a session that hit its turn limit. */
const NOT_A_STAGE_RUN: ReadonlySet<RunTrigger> = new Set([
    "pr_comment",
    "pr_conflict",
    "pr_checks",
    "continue",
    "discard",
]);

export type StageEstimateRun = {
    kind: RunKind;
    stageKey: string;
    trigger: RunTrigger;
    outcome: StageOutcome | null;
    claimedAt: string | null;
    startedAt: string | null;
    finishedAt: string | null;
};

export type StageDurationEstimate = {
    stageKey: string;
    /** Successful runs used, at most `STAGE_ESTIMATE_WINDOW`. */
    samples: number;
    /** `null` below `STAGE_ESTIMATE_MIN_SAMPLES`. */
    medianMs: number | null;
    p80Ms: number | null;
};

export type StageEstimates = {
    computedAt: string;
    stages: StageDurationEstimate[];
};

/** Nearest-rank percentile of ascending values: always one of the values. */
export function percentileNearestRank(sorted: readonly number[], percentile: number): number {
    const rank = Math.max(1, Math.ceil((percentile / 100) * sorted.length));
    return sorted[rank - 1] ?? 0;
}

export function computeStageEstimates(input: {
    now: Date;
    stageKeys: readonly string[];
    runs: readonly StageEstimateRun[];
}): StageEstimates {
    // por etapa: filtra (kind card, success, etapa conhecida, trigger fora de NOT_A_STAGE_RUN,
    // duração != null), ordena por finishedAt desc, corta em STAGE_ESTIMATE_WINDOW,
    // ordena as durações asc e aplica percentileNearestRank(50) e (80) quando samples >= MIN
}

export function stageEstimateOf(
    estimates: Pick<StageEstimates, "stages"> | undefined,
    stageKey: string
): StageDurationEstimate | null {
    const found = estimates?.stages.find((stage) => stage.stageKey === stageKey);
    return found && found.medianMs !== null ? found : null;
}

export type CycleForecastItem = {
    status: CycleItemStatus;
    card: {
        lane: CardLane;
        stageKey: string | null;
        state: CardState;
        activeRun?: Pick<CardActiveRun, "claimedAt" | "startedAt"> | null;
    } | null;
};

export type CycleForecast = { remainingMedianMs: number; remainingP80Ms: number };

/** Sequential sum of the stages each open item still runs; `null` when one of them has no estimate. */
export function cycleForecast(input: {
    config: Pick<BoardConfig, "stages">;
    until: CycleUntil;
    items: readonly CycleForecastItem[];
    estimates: readonly StageDurationEstimate[];
    now: Date;
}): CycleForecast | null {
    // endIndex: §1.4 passo 1 (cycleHoldStageKey / findPullRequestStage / última)
    // por item aberto: lista de etapas que faltam e o desconto da etapa corrente (§1.4 passo 3)
    // soma mediana e p80; qualquer etapa sem medianMs → null; nenhum item aberto → null
}
```

Reexportar em `packages/kanban-contract/src/index.ts` (`export * from "./stageEstimate";`, em ordem
alfabética entre `specStatus` e `stageResult`). Não reaproveitar `flowMetrics.ts`: a média do relatório
continua como está.

### 10.2 SDK

`packages/sdk/src/types/board/stageEstimates.ts` (novo):

```ts
import type { StageEstimates } from "@repo/kanban-contract";

export type BoardStageEstimatesDTO = StageEstimates;
```

Exportar em `packages/sdk/src/types/board/index.ts` (`export * from "./stageEstimates";`).

`packages/sdk/src/actions/boardStageEstimates/action.ts` (novo), espelhando `boardMetrics/action.ts`:

```ts
const stageEstimatesPath = (boardId: string) =>
    `/boards/${encodeURIComponent(boardId)}/stage-estimates`;

export default class BoardStageEstimatesActions {
    // biome-ignore lint/style/noParameterProperties: SDK client pattern
    constructor(private readonly client: Client) {
        this.client = client;
    }

    async find(boardId: string): Promise<BoardStageEstimatesDTO> {
        const { data } = await this.client.request<Response<BoardStageEstimatesDTO>>({
            url: stageEstimatesPath(boardId),
            method: "GET",
        });
        return data.data;
    }
}
```

Registrar em `packages/sdk/src/client/index.ts` (import, campo `boardStageEstimates!` e
`this.boardStageEstimates = new BoardStageEstimatesActions(this);`, ao lado de `boardMetrics`, linhas 16,
38 e 62).

### 10.3 API

`apps/api/(shared)/lib/stage-estimates.ts` (novo):

```ts
export const STAGE_ESTIMATE_READ_LIMIT = 200;
const ALL_FINISHED = new Date(0);

export async function loadStageEstimates(
    board: Pick<BoardDTO, "id" | "config">,
    now: Date = new Date()
): Promise<StageEstimates> {
    const runs = await runRepository.listFinishedSince(board.id, ALL_FINISHED, STAGE_ESTIMATE_READ_LIMIT);
    return computeStageEstimates({
        now,
        stageKeys: board.config.stages.map((stage) => stage.key),
        runs: runs.filter((run) => run.deletedAt === null),
    });
}
```

`apps/api/app/(routes)/boards/[id]/stage-estimates/route.ts` (novo), espelhando `metrics/route.ts`:

```ts
export const GET = requireBoardApi("view", async (_req, ctx) => {
    try {
        return Response.json({ data: await loadStageEstimates(ctx.board) });
    } catch (error) {
        if (isMissingIndexError(error)) {
            logEvent("stage-estimates", "index-missing");
            return Response.json(
                { error: { code: "STAGE_ESTIMATES_INDEX_MISSING" } },
                { status: HTTP_STATUS.SERVICE_UNAVAILABLE }
            );
        }
        throw error;
    }
});
```

Resposta de exemplo:

```json
{
  "data": {
    "computedAt": "2026-12-20T13:40:00.000Z",
    "stages": [
      { "stageKey": "analyze", "samples": 20, "medianMs": 1080000, "p80Ms": 1500000 },
      { "stageKey": "develop", "samples": 12, "medianMs": 1980000, "p80Ms": 2520000 },
      { "stageKey": "review", "samples": 9, "medianMs": 1320000, "p80Ms": 1740000 },
      { "stageKey": "test", "samples": 4, "medianMs": null, "p80Ms": null },
      { "stageKey": "pr", "samples": 7, "medianMs": 180000, "p80Ms": 240000 }
    ]
  }
}
```

| `error.code` | Status |
|--------------|--------|
| `STAGE_ESTIMATES_INDEX_MISSING` | 503 |

### 10.4 App

Árvore (todos em `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/`):

```
(hooks)/useFindBoardStageEstimates.tsx        novo
(components)/stageEstimateText.ts             novo  formatEstimate(estimate, copy) e forecastText
(components)/cycleForecastOf.ts               novo  monta a entrada de cycleForecast; null fora de running
(components)/CycleForecast.tsx                novo  a linha e a dica abaixo de "Andamento" (usa os formatadores de horário)
(components)/TriggerStageDialog.tsx           muda  prop estimate; item novo em runDetails
(components)/StageRunDialogs.tsx              muda  chama o hook e passa estimate
(components)/CycleProgressTable.tsx           muda  prop forecast; renderiza <CycleForecast> abaixo do h2
(pages)/[id]/cycles/[cycleId]/CycleDetailClient.tsx  muda  chama o hook e passa forecast
apps/app/shared/lib/queryKeys.ts              muda  stageEstimates(id)
```

Hook:

```ts
const STAGE_ESTIMATES_STALE_MS = 300_000;

export async function findBoardStageEstimates(
    boardId: string | undefined
): Promise<BoardStageEstimatesDTO | undefined> {
    if (!boardId) {
        return;
    }
    return await apiClient.boardStageEstimates.find(boardId);
}

/** Read when the trigger dialog opens or a running cycle is on screen; never polled. */
export function useFindBoardStageEstimates(
    boardId: string | undefined,
    { enabled }: { enabled: boolean }
) {
    const { data, isLoading, error } = useAuthorizedQuery({
        queryKey: queryKeys.boards.stageEstimates(boardId ?? ""),
        queryFn: () => findBoardStageEstimates(boardId),
        enabled: Boolean(boardId) && enabled,
        staleTime: STAGE_ESTIMATES_STALE_MS,
    });
    return { data, isLoading, error };
}
```

`queryKeys.ts`, ao lado de `executorOptions` (linha 36):

```ts
stageEstimates: (id: string) =>
    [...queryKeys.boards.all, "stage-estimates", id] as const,
```

`StageRunDialogs.tsx`:

```diff
+    const { data: stageEstimates } = useFindBoardStageEstimates(boardId, {
+        enabled: trigger !== null,
+    });
 ...
             <TriggerStageDialog
                 board={board}
                 boardsDictionary={boardsDictionary}
                 cards={cards}
                 cycles={cycles}
+                estimate={
+                    trigger === null
+                        ? null
+                        : stageEstimateOf(stageEstimates, trigger.stageKey)
+                }
```

`TriggerStageDialog.tsx`:

```diff
 type TriggerStageDialogProps = {
     ...
+    /** The stage's usual duration; `null` while it loads, on error or with too few runs. */
+    estimate?: StageDurationEstimate | null;
 };

 function runDetails({ request, stage, config, boardsDictionary, chosen,
+    estimate,
 }) {
     return [
         ...comando, modelo, branch, limite,
+        ...(estimate
+            ? [{
+                  label: triggerCopy.estimate.label,
+                  value: formatEstimate(estimate, boardsDictionary),
+                  note: fillMessage(triggerCopy.estimate.note, { count: estimate.samples }),
+                  mono: false,
+              }]
+            : []),
     ];
 }
```

`CycleDetailClient.tsx`:

```diff
+    const isRunning = detail?.cycle.status === "running";
+    const { data: stageEstimates } = useFindBoardStageEstimates(id, { enabled: isRunning });
 ...
                     <CycleProgressTable
                         boardsDictionary={boardsDictionary}
                         cardUrl={(slug) => routes.boards.card(id, slug).url}
+                        forecast={cycleForecastOf({
+                            cycle: detail.cycle,
+                            cards: detail.cards,
+                            config: board.config,
+                            estimates: stageEstimates,
+                            now: new Date(),
+                        })}
                         rows={cycleProgress(detail.cycle, detail.cards, stages)}
                         stages={stages}
                     />
```

`cycleForecastOf` devolve `{ fromIso, toIso } | null`: `null` se o ciclo não está em `running`, se
`estimates` é `undefined` ou se `cycleForecast` devolve `null`; senão `now + remainingMedianMs` e
`now + remainingP80Ms` em ISO.

`CycleProgressTable.tsx`:

```diff
 type CycleProgressTableProps = {
     ...
+    forecast?: { fromIso: string; toIso: string } | null;
 };
 ...
-            <h2 className="font-semibold text-base tracking-tight">
-                {progressCopy.title}
-            </h2>
+            <div className="flex flex-col gap-1">
+                <h2 className="font-semibold text-base tracking-tight">
+                    {progressCopy.title}
+                </h2>
+                {forecast ? (
+                    <CycleForecast boardsDictionary={boardsDictionary} forecast={forecast} />
+                ) : null}
+            </div>
```

### 10.5 i18n

Em `packages/internationalization/translations/apps/app/pages/common/boards.ts`:

```ts
trigger: {
    // ...chaves existentes
    estimate: {
        label: "Duração típica",
        rangeMinutes: "costuma levar {from}–{to} min",
        range: "costuma levar {from} a {to}",
        about: "costuma levar cerca de {value}",
        note: "Mediana e p80 das últimas {count} execuções com sucesso.",
        units: {
            minutes: "{m} min",
            hours: "{h} h",
            hoursMinutes: "{h} h {m} min",
        },
    },
},
cycles: {
    detail: {
        progress: {
            // ...chaves existentes
            forecast: {
                range: "Previsão de término: entre {from} e {to}",
                about: "Previsão de término: por volta de {time}",
                hint: "Soma o tempo típico das etapas que faltam, uma tarefa depois da outra. Com dois runners termina antes, e uma volta de retrabalho atrasa.",
            },
        },
    },
},
```

Em `packages/internationalization/translations/packages/shared/utils.ts` (`apiErrors`, ao lado de
`FLOW_METRICS_INDEX_MISSING`, linha 319):

```ts
STAGE_ESTIMATES_INDEX_MISSING:
    "A duração típica das etapas está indisponível no momento. Tente de novo em instantes.",
```

### 10.6 Docs a atualizar no `/develop`

- `docs/board/CONTRACT.md` ou `docs/board/README.md`: nenhuma mudança (não é ferramenta de agente nem regra
  de transição).
- `docs/PRE-PRODUCTION.md`: acrescentar, no item da linha 708, que a rota `stage-estimates` também depende do índice `run (boardId, finishedAt desc)`. Sem índice novo e sem env.

### 10.7 Ordem de implementação e commits

Um commit por pacote, na ordem de dependência:

1. `feat(kanban-contract): add stage duration estimate and cycle forecast rules` (`stageEstimate.ts`,
   `index.ts`, teste).
2. `feat(sdk): add board stage estimates action` (tipo, action, registro no `Client`).
3. `feat(api): add stage estimates route` (lib, rota, teste de rota).
4. `feat(app): show typical stage duration in the trigger dialog` (hook, `queryKeys`,
   `stageEstimateText.ts`, `StageRunDialogs`, `TriggerStageDialog`, testes do diálogo e mocks do hook nos
   testes existentes).
5. `feat(app): show cycle finish forecast` (`cycleForecastOf.ts`, `CycleForecast.tsx`,
   `CycleProgressTable`, `CycleDetailClient`, testes).
6. `feat(internationalization): add stage estimate and cycle forecast copy` (dicionário e `apiErrors`).
7. `docs(features): stage-duration-forecast` (por último).

Como o app não compila sem as chaves de i18n, o `/develop` implementa tudo antes de rodar os gates; a
separação acima é do plano de commits.

### 10.8 Env e config

Nenhuma variável nova, nenhum índice novo, nada no repositório importado.

### 10.9 Rollback

Reverter os commits. Nada foi gravado no Firestore, então não há dado a limpar.

---

## Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **Estimativa por etapa com mediana e p80 nearest-rank**
  Para cada etapa do `board.yml`, a estimativa usa as runs com `kind: "card"` e `outcome: "success"`,
  ordenadas por `finishedAt` da mais recente para a mais antiga, e fica com as 20 primeiras. A mediana é o
  percentil 50 e o p80 é o percentil 80, ambos por nearest-rank (`rank = ceil(p/100 × n)` sobre as
  durações em ordem crescente). Com 5 amostras, a mediana é a 3.ª menor e o p80 a 4.ª; com 20, a 10.ª e a
  16.ª. A ordem em que as runs chegam não muda o resultado.

- [ ] **Menos de 5 amostras não gera faixa**
  Etapa com 0 a 4 runs válidas volta com `samples` igual à contagem e `medianMs`/`p80Ms` `null`. Isso vale
  também para etapa nova do `board.yml`, que aparece na resposta com `samples: 0`. Com a 5.ª run válida, a
  estimativa passa a existir.

- [ ] **Runs que não medem a etapa ficam fora da amostra**
  Não entram: runs com outro resultado (`failed`, `needs_input`, `needs_rework`, `discarded`, `null`), runs
  com `trigger` `pr_comment`, `pr_conflict`, `pr_checks`, `continue` ou `discard`, runs de descoberta,
  auditoria ou preparo (`kind` diferente de `card`), runs sem início ou sem fim, runs de etapa que não está
  mais no `board.yml` e runs com `deletedAt`. Uma run com `trigger: "retry"`, `"rerun"`, `"answer"` ou
  `"cycle"` e sucesso entra normalmente.

- [ ] **Rota de estimativas com papel `view` e uma consulta só**
  `GET /boards/:id/stage-estimates` responde `{ data: { computedAt, stages } }` para qualquer membro com
  `view`, com as etapas na ordem do `board.yml`. A rota faz uma única consulta de até 200 runs terminadas,
  reaproveitando o índice `run (boardId, finishedAt desc)`, sem índice novo. Sem sessão ou sem papel, o
  guard responde como nas demais rotas do board; com o índice ausente, responde 503 com
  `STAGE_ESTIMATES_INDEX_MISSING`.

- [ ] **Faixa no diálogo de disparo**
  Com estimativa para a etapa, o diálogo de disparo (arrastar, rodar de novo e aprovar, no quadro e no
  detalhe do card) mostra o item "Duração típica" com `costuma levar X–Y min` e a nota com o número de
  execuções usadas. Sem estimativa, enquanto a rota carrega ou se ela falhar, o item não aparece e nenhum
  erro é mostrado. O resto do diálogo (comando, modelo, branch, limite, executor) não muda.

- [ ] **Formato da duração**
  Os minutos são arredondados, com piso de 1 min. Com as duas pontas abaixo de 60 min, o texto é
  `costuma levar 30–42 min`; com alguma ponta a partir de 60 min, `costuma levar 50 min a 1 h 10 min`, e
  uma hora cheia aparece como `1 h`. Quando as duas pontas dão o mesmo valor depois do arredondamento, o
  texto é `costuma levar cerca de 1 min`. Todos os textos vêm do dicionário.

- [ ] **Leitura com cache e sem polling**
  O diálogo só pede as estimativas quando abre, e a tela do ciclo só quando o ciclo está em `running`. A
  resposta fica válida por 5 minutos numa chave por board, compartilhada entre o diálogo e a tela do ciclo:
  reabrir o diálogo nesse intervalo não chama a API de novo. O polling de 15 s do detalhe do ciclo não
  dispara nova leitura das estimativas.

- [ ] **Previsão de término do ciclo**
  Com o ciclo em `running` e estimativa em todas as etapas que faltam, o bloco Andamento mostra
  `Previsão de término: entre HH:mm e HH:mm`, somando, uma tarefa depois da outra, as medianas (início da
  faixa) e os p80 (fim da faixa) das etapas que faltam a cada item `pending` ou `running`. Abaixo vem a dica
  de que a soma é sequencial e não conta retrabalho. Se o término cai em outro dia no fuso de exibição, o
  horário leva a data; se os dois horários coincidem no minuto, o texto é `por volta de HH:mm`.

- [ ] **Etapas que faltam a cada item do ciclo**
  Item `pending` conta da primeira etapa até a última que o ciclo roda: a etapa antes da PR com "até
  Testando", a etapa da PR com "até a PR" e a última etapa quando o board não tem etapa de PR. Item com o
  card rodando conta a etapa atual descontando o tempo já decorrido desde `claimedAt` (piso 0), mais as
  seguintes; card ainda na fila conta a etapa inteira; card parado (`idle`) conta só as seguintes. Itens
  `done`, `waiting_input`, `failed`, `skipped` e `stopped` não somam.

- [ ] **Previsão some quando falta dado**
  A linha de previsão não aparece quando alguma etapa que ainda falta a algum item tem menos de 5
  amostras, quando nenhum item está aberto, quando a rota falha ou ainda carrega, e com o ciclo `queued`,
  `paused`, `finished` ou `stopped`. Ao retomar um ciclo pausado, a linha volta.

- [ ] **Membro só com `view` vê a previsão**
  Um membro com papel `view` abre a tela do ciclo e vê a mesma previsão que o dono do board. A rota repete
  a checagem de papel no servidor; quem não é membro recebe o erro do guard e não vê nada.

- [ ] **Light, dark e mobile**
  A linha do diálogo e a linha de previsão do ciclo ficam legíveis em tema claro e escuro, com o texto
  secundário no contraste dos vizinhos. Em 390 px, o item "Duração típica" ocupa uma coluna como os outros
  itens do `dl`, e a previsão quebra linha sem rolagem horizontal da página.

---

## Decisões tomadas sem você

1. **Rota própria em vez de campo numa resposta existente.** O detalhe do ciclo é relido a cada 15 s e a
   lista do board também tem polling; somar até 200 leituras em cada poll estouraria o orçamento de
   leituras. A rota nova, lida sob demanda e guardada por 5 min, segue o padrão de `executor-options` e
   `metrics`. Desvia do texto da spec ("campo na resposta que o disparo e o ciclo já consomem").
   Regra: `least_impact`. `product: false`.
2. **Uma consulta das 200 runs terminadas mais recentes, agrupadas em memória.** Reaproveita
   `listFinishedSince` e o índice `run (boardId, finishedAt desc)`, que já está no arquivo, sem índice novo. A consulta por
   etapa daria leitura exata, mas pediria índice composto novo. Regra: `least_impact`. `product: false`.
3. **Percentil nearest-rank para mediana e p80.** O valor é sempre uma duração que aconteceu e o p80 nunca
   fica abaixo da mediana. A spec recomenda mediana com p80 e não fixa o método. Regra: `spec`.
   `product: false`.
4. **Amostra só com run `success` de `kind: "card"`, sem `pr_comment`, `pr_conflict`, `pr_checks`,
   `continue` e `discard`.** Esses gatilhos rodam outro comando ou só o resto de uma sessão, e misturariam
   durações que não são da etapa. `retry`, `rerun` e `answer` entram. Regra: `repo_pattern` (mesma família
   de `SAME_STAGE_TRIGGERS` em `flowMetrics.ts`). `product: false`.
5. **Etapa que está rodando conta a estimativa menos o tempo decorrido, com piso 0.** Usa o mesmo início
   de `runDurationMs` (`claimedAt` ou `startedAt`). Contar a mediana inteira faria o horário de término
   andar para frente enquanto a etapa roda. Regra: `least_impact`. `product: false`.
6. **Previsão como horário de término (faixa mediana–p80), não como duração restante.** Responde a
   pergunta da spec ("volto em uma hora ou em um dia") e não repete o contador "rodando até agora". Com
   término em outro dia, mostra data e hora. Regra: `spec`. `product: true`.
7. **Previsão só com o ciclo em `running`.** Em `queued` a tela não mostra o Andamento; em `paused` o
   horário não teria base; encerrado não há o que prever. Regra: `least_impact`. `product: true`.
8. **Soma sequencial mesmo com concorrência 2, com dica na tela.** A spec define a soma sequencial e
   aceita a superestimativa; a dica avisa que dois runners terminam antes e que retrabalho atrasa.
   Regra: `spec`. `product: true`.
9. **Item pendente conta desde a primeira etapa; "até a PR" inclui a etapa da PR.** O ciclo sempre dispara
   `stages[0]` (`orchestrator/cycle.ts:214`) e, com "até a PR", o card entra na etapa da PR e roda o
   comando de entrada antes de segurar para o merge. Regra: `repo_pattern`. `product: false`.
10. **Textos visíveis.** "Duração típica", "costuma levar X–Y min", nota "Mediana e p80 das últimas N
    execuções com sucesso", "Previsão de término: entre A e B" e a dica da soma sequencial. Segue o texto
    da spec para a faixa e o tom dos vizinhos no resto. Regra: `spec`. `product: true`.
11. **Minutos arredondados com piso de 1 min; acima de 60 min em horas.** Faixa de segundos não ajuda a
    decidir e a spec pede minutos e horas. Regra: `spec`. `product: true`.
12. **Erro da rota não aparece na tela.** A estimativa é informação auxiliar: qualquer erro esconde a faixa
    e a previsão. O código `STAGE_ESTIMATES_INDEX_MISSING` (503) existe para o log e para manter o padrão
    de `FLOW_METRICS_INDEX_MISSING`. Regra: `repo_pattern`. `product: false`.
13. **Papel `view` na rota.** A tela do ciclo é aberta por qualquer membro, e a página Números já mostra
    durações por etapa para o mesmo papel. Regra: `repo_pattern`. `product: false`.
14. **Sem teste de emulador.** A consulta é a de `listFinishedSince`, já provada contra o índice em
    `flowMetricsQueries.emulator.test.ts`; os testes novos são de contrato, rota com `vi.mock` e
    componente. Regra: `policy` (teste mais barato que prova o comportamento). `product: false`.

## Perguntas em aberto

Nenhuma. As decisões de produto acima (`product: true`) seguem a recomendação da spec ou o menor impacto e
podem ser revistas no board.
