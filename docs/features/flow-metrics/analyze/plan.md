# Plano: números do fluxo para medir os gates (`flow-metrics`)

- **Spec:** `specs/features/flow-metrics.md` (aprovada no board). Problema, evidência e corte de MVP vêm dela.
- **Branch:** `feat/flow-metrics`
- **Depende de:** `board-activity-log`, entregue (`docs/features/board-activity-log/STATE.md`).
- **Fase do roadmap:** 3, Automação. É a feature que produz o número do G4 (`docs/board/ROADMAP.md:94`).

## Resumo

Uma página **Números** em cada board, aberta a qualquer membro com `view`. Ela mostra, para os últimos 7 ou
30 dias, quantas specs chegaram a Aguardando PR e a Concluído, quantas vezes uma pessoa interveio (e em
quantos dias do período ninguém interveio), as falhas por etapa e por motivo, as novas tentativas que deram
certo e o tempo médio de cada etapa nas runs que terminaram com sucesso. A API calcula tudo na hora, a partir
de `run`, `cardEvent`, `card` e `cycle`, com um teto de leitura por consulta. Nada é gravado.

---

## Etapa 1: análise

### 1. Contexto

**Objetivo.** Ter no board o número que prova cada gate (G2: features de ponta a ponta; G3: chegada a
Aguardando PR; G4: dias sem intervenção), sem contar commits nem ler timeline à mão.

**Fora de escopo** (da spec): gráficos e séries históricas, comparação entre boards, exportação, custo e
tokens. Também fica fora, por decisão deste plano: gravar agregado no fim da run, ações na PR feitas pelo
board (merge, marcar pronta, atualizar com a base, resolver conflitos), comentários e o "começar agora" de
uma nova tentativa. Nenhuma dessas ações grava hoje um evento de pessoa, e gravar seria escopo novo (ver
§1.2).

**Corte de MVP.** Uma rota de leitura, uma função pura de cálculo no contrato e uma página com três blocos:
resumo do período, tabela por etapa e tabela de falhas por motivo, mais a contagem de intervenções por tipo.
Sem cache no servidor, sem backfill, sem coleção nova.

**Apps impactados:** `packages/kanban-contract`, `packages/sdk`, `apps/api`, `apps/app`,
`packages/internationalization`, `firestore.indexes.json` e `docs/PRE-PRODUCTION.md`.

**Papel no board.** Qualquer papel com `view` (`canViewBoard`, capacidade `view` em
`apps/api/(shared)/lib/board-access.ts:32`). A página não tem ação, então não há segundo papel.

**Genérico ou específico.** A regra do que conta como intervenção e o cálculo ficam em
`@repo/kanban-contract` (regra 12, e a spec pede que API e app usem a mesma definição). Leitura e tela ficam
nos apps.

**Env nova:** nenhuma. **Dependência nova:** nenhuma.

### 1.1 Fontes

A spec, `docs/board/ROADMAP.md` (G2 a G4 e "Quando revisar este arquivo"), `docs/board/DECISIONS.md#quanto-custa-rodar`
(40 features por mês como volume de referência) e `docs/PRE-PRODUCTION.md:385-406` (cota grátis de 50 mil
leituras por dia, estourada em 2026-11-29). Não há link externo nem print. **Referências não lidas:**
nenhuma.

### 1.2 De onde sai cada número

A spec já avisava, e o código confirma: as ações de pessoa estão no `cardEvent` com `type: "action"`, e não
no `boardActivity`. O `boardActivity` guarda só mudanças de configuração, membros, credenciais, recarga,
descarte de spec e pausa de disparos (`packages/kanban-contract/src/boardActivity.ts:19-32`).

| Número | Origem real | Evidência |
|---|---|---|
| Chegaram a Aguardando PR | runs da etapa com `pullRequest` (`findPullRequestStage`) terminadas no período, sem os gatilhos de acompanhamento da PR (`pr_comment`, `pr_conflict`, `pr_checks`), contadas por card distinto | `packages/kanban-contract/src/boardConfig.ts:277-281`, `run.ts:44-58` |
| Concluídas | cards com `lane == "done"`, `movedAt` no período e `doneBySync == false` | `card.mapper.ts:94-121` (`movedAt`, `doneBySync`); o merge leva o card a Concluído por `settlePullRequest` → `cardRepository.move` (`orchestrator.ts:359-383`), que grava `movedAt` (`card.repository.ts:372`) |
| Intervenções | `cardEvent` `type: "action"` com `action` ∈ `move`, `trigger`, `rerun`, `stop`, mais os ciclos iniciados à mão (`cycle.createdAt`) | `cardEvent.ts:16-25`; gravação em `move/route.ts:64`, `runs/route.ts:63-67`, `stop/route.ts:22`; `cycle.mapper.ts:39` (`startedBy`) |
| Respostas | `cardEvent` `type: "answer"` (autor pessoa) | `card-event.repository.ts:292` (`answer`) |
| Aprovações e descartes | `cardEvent` `action` ∈ `approve_stage`, `approve_spec`, `discard_spec`, contados à parte (§1.3) | `spec/approve/route.ts:58,126`, `spec/discard/route.ts:41`, `runs/route.ts` (`approve` → `approve_stage`) |
| Dias sem intervenção | dias do período, no fuso de quem lê, sem nenhuma intervenção | derivado |
| Falhas por etapa e motivo | runs terminadas no período com `outcome == "failed"`, agrupadas por `stageKey` × `endReason` | `run.ts:20-34`, `run.mapper.ts` (`outcome`, `endReason`) |
| Novas tentativas que deram certo | runs com `trigger == "retry"` terminadas no período: total e quantas com `outcome == "success"` | `run.ts:44-58`, `isRetryableFailure` (`run.ts:69-74`) |
| Tempo médio por etapa | runs com `outcome == "success"`; duração = `(claimedAt ?? startedAt) → finishedAt`, a mesma regra que a aba Execuções já mostra | `run.mapper.ts:273-279` (`runDurationMs`) |

Pontos de dado que o plano assume:

- Toda run fechada tem `finishedAt`: o fim normal (`run.repository.ts:546`), a parada (`:707`) e o fim de
  descoberta (`:475`, `:489`) gravam o campo. Run ativa tem `finishedAt: null`, e um filtro `>=` sobre o campo
  já a deixa de fora.
- Runs de descoberta (`kind == "discovery"`, sem card) ficam fora de todos os números. Elas não são etapa de
  card.
- Runs da etapa `spec` (Rascunhos) entram na tabela por etapa, com o nome da coluna Rascunhos
  (`stageColumnName`, `boards/(components)/stageColumnName.ts`).
- Eventos de ação de pessoa expiram em 180 dias (`boardActivityExpiresAt`, `card-event.repository.ts:211-221`).
  O período máximo é 30 dias, então o TTL não afeta a página.
- Run com `outcome == "failed"` e `endReason == null` (documento antigo) conta como motivo `agent`, o mesmo
  fallback que `runOutcomeLabel` usa (`cardRunLabels.ts:33-48`).

### 1.3 Definição de intervenção

A spec lista "respostas, movimentos manuais, rodar de novo, paradas" e pergunta se responder conta. O
`ROADMAP.md:94-95` responde: "Perguntas no card continuam valendo: o gate mede se nada travou, não se nada
foi perguntado". Aprovações, descarte de spec, ciclo manual e pausa de disparos foram decididos no board em
2026-12-05 (ver "Perguntas respondidas"). A definição aplicada é:

| Grupo | Ações | Entra em "dias sem intervenção"? |
|---|---|---|
| Intervenção | `move` (levar a Tarefas ou Concluído), `trigger` (arrastar para uma etapa), `rerun`, `stop` | sim |
| Resposta | evento `answer` | não, contado à parte |
| Aprovação e descarte | `approve_stage`, `approve_spec`, `discard_spec` | não, contado à parte (resposta 1) |
| Ciclo iniciado à mão | `cycle.createdAt` | sim (resposta 2) |
| Pausar e retomar disparos | `boardActivity` `dispatch_pause` / `dispatch_resume` | não (resposta 2) |

`trigger` conta porque o G4 é "uma semana em que o backlog anda sem você arrastar card", e arrastar para uma
etapa grava exatamente `trigger` (`cardActionFromTrigger`, `cardEvent.ts:29-40`). Os disparos que o board faz
sozinho (`transition`, `cycle`, `retry`, `answer`, gatilhos de PR) não gravam evento de pessoa, então não
entram.

A tabela vira um `Record<CardAction, ...>` no contrato. Acrescentar uma ação nova a `CARD_ACTIONS` quebra a
compilação até alguém classificá-la, e é isso que impede o número do G4 de mentir em silêncio.

**Dia.** Dia de calendário no fuso de exibição de quem lê (`useDisplayTimeZone`, cookie `x-timezone`), o
mesmo fuso que o app já usa para datas (`apps/app/shared/providers/DisplayTimeZoneProvider.tsx`). O período
de 7 dias são os 7 dias de calendário que terminam hoje, contando hoje até agora. A tela diz isso abaixo do
número.

### 2. Dados (Firestore)

**Coleção nova:** nenhuma. **Campo novo:** nenhum. **Backfill:** nenhum. Os documentos antigos já têm os
campos lidos; o mapper de cada coleção trata a ausência.

**Consultas novas** (todas filtram por `boardId` depois do guard, recurso de board):

| Coleção | Consulta | Índice composto novo |
|---|---|---|
| `run` | `boardId ==`, `finishedAt >= since`, `orderBy finishedAt desc`, `limit 1000` | `run (boardId ASC, finishedAt DESC)` |
| `cardEvent` | `boardId ==`, `type in ["action","answer"]`, `createdAt >= since`, `orderBy createdAt desc`, `limit 1000` | `cardEvent (boardId ASC, type ASC, createdAt DESC)` |
| `card` | `boardId ==`, `lane == "done"`, `movedAt >= since`, `orderBy movedAt desc`, `limit 500` | `card (boardId ASC, lane ASC, movedAt DESC)` |
| `cycle` | `cycleRepository.listByBoard` (já existe, só igualdade) e filtro em memória por `createdAt` | nenhum |

`since = now − (período + 1) dias`. A janela de 24 horas a mais cobre o início do primeiro dia em qualquer fuso.
O cálculo descarta, pela data local, o que caiu antes do primeiro dia. Assim a API não precisa converter
meia-noite local em instante.

`deletedAt` não entra nas consultas, para não pesar nos índices. Card apagado é filtrado em memória; runs e
eventos de ação ou resposta nunca são apagados (só comentário usa `removeComment`).

O `BaseRepository.paginate` não serve aqui: ele ordena por `createdAt` e pagina com cursor. As quatro
consultas são métodos novos dos repositórios que já existem, no mesmo estilo de `listActiveByBoard`
(`run.repository.ts:239-249`).

**Regras do Firestore:** sem mudança. A leitura é pela API, com o Admin SDK.

#### 2.1 Leitura sob demanda com teto, e não agregado gravado

A spec pede "calculados sob demanda com teto de leitura" no corte de MVP. O plano segue esse corte, pelos
números abaixo.

Estimativa para o volume de `DECISIONS.md` (40 features por mês), período de 30 dias:

| Fonte | Conta | Leituras |
|---|---|---|
| runs terminadas | ~7 runs por feature (5 etapas, novas tentativas, `/mediate`) × 40 | ~280 a 400 |
| eventos de pessoa | ~5 por feature (disparo, aprovação, respostas) × 40 | ~200 |
| cards concluídos | 40 | ~40 |
| ciclos do board | todos os ciclos, poucas dezenas | ~30 |
| guard (sessão, membro, board) | já existe em toda rota | ~3 |
| **Total por abertura sem cache** | | **~600 (1,2% da cota diária)** |

No pior caso, com as três consultas no teto (1000 + 1000 + 500) e os ciclos, a página lê cerca de 2.550
documentos, ou 5% da cota. Para isso não se repetir, o hook usa `staleTime` de 5 minutos, não faz polling
e não relê ao voltar o foco (o padrão do `QueryProvider` já é `refetchOnWindowFocus: false`).

Por que não gravar agregado no fim de cada run:

- a gravação entraria na transação de `finishOnCard` (`run.repository.ts:509`), que é o caminho crítico do
  orquestrador, e cobriria só runs; movimentos, respostas e Concluído viriam de outros pontos de escrita;
- o agregado congelaria a definição de intervenção do dia em que foi gravado. A definição é de produto e
  pode mudar quando o uso mostrar outra coisa; com cálculo na hora, mudar a regra corrige o histórico inteiro;
- precisaria de backfill para os dias anteriores à entrega.

Quando uma consulta bate no teto, a resposta vem com `truncated: true` e a tela avisa que os números podem
estar abaixo do real. Reavaliar o agregado se o uso medido mostrar `truncated` com frequência ou se a aba de
uso do Firestore passar de 40 mil leituras num dia (o gatilho de 80% que `PRE-PRODUCTION.md` já usa).

### 3. Contrato `@repo/sdk`

- Tipo novo `BoardFlowMetricsDTO = FlowMetrics`, reexportado do contrato (o tipo do domínio mora em
  `@repo/kanban-contract`, regra de anti-padrão do `CLAUDE.md`).
- Action nova `BoardMetricsActions.find(boardId, query)` → `GET /boards/:id/metrics`, registrada no `Client`
  como `boardMetrics`, no molde de `boardActivity` (`packages/sdk/src/actions/boardActivity/action.ts`).
- Nenhum consumidor existente muda.

### 4. API

| Item | Valor |
|---|---|
| Rota | `GET /boards/:id/metrics?period=7|30&timeZone=<IANA>` |
| Guard | `requireBoardApi("view")` |
| Validação | `parseFlowMetricsQuery(req)`: `period` opcional, padrão 7, só 7 ou 30; `timeZone` opcional, padrão `UTC`, até 64 caracteres e válido por `isValidIanaTimeZone` (`packages/shared/utils/helpers/auth-request-headers.ts:6`) |
| Resposta | `200 { data: FlowMetrics }` |
| Erros | `VALIDATION_FAILED` 400 (já existe); `FLOW_METRICS_INDEX_MISSING` 503 (novo, entra em `apiErrors`) |

O índice ausente é detectado com `isMissingIndexError` (`apps/api/(shared)/lib/pagination.ts:59`), como na
rota de atividade. Código próprio, e não `PAGINATION_INDEX_MISSING`, porque a cópia deste último fala de
"listagem"; o precedente é `NOTIFICATIONS_INDEX_MISSING`.

### 5. Front (`apps/app`)

- Rota `boards/(pages)/[id]/metrics/` com `page.tsx` (RSC, prefetch do board e dos números),
  `loading.tsx` e `BoardMetricsClient.tsx`.
- O período fica na URL (`?period=30`), para o prefetch do servidor usar a mesma chave e o link poder ser
  copiado. O fuso vem do cookie no servidor (`resolvePreferredTimeZone`) e de `useDisplayTimeZone` no
  cliente, os dois com `FALLBACK_DISPLAY_TIME_ZONE` quando faltam. Na primeira visita, sem cookie, o
  servidor calcula em UTC e o cliente refaz uma vez no fuso do navegador.
- Entrada **Números** no `BoardSectionNav`, entre Descobertas e Configuração, visível para todo papel. Entra
  também no menu móvel, que reaproveita o mesmo componente (`MobileNavMenu.tsx:65`).
- `queryKeys.boards.metrics(id, period, timeZone)`.
- Hook `useFindBoardFlowMetrics` + `findBoardFlowMetrics` no mesmo arquivo, `enabled: Boolean(boardId)`.
- Sem formulário. Tabelas com o `Table` do design system.

**Tela · os números do período do board · estados: carregando, vazio, erro, cheio.** Componentes
reaproveitados: `PageHeader`, `Container` (com `loadError`), `BoardBreadcrumb`, `BoardSearchTrigger`,
`ToggleGroup` (no molde de `BoardViewToggle`), `Table`, `Empty` e `Alert` do `@repo/design-system`,
`PageSkeleton` + `TableSkeleton` no `loading.tsx`. A tela segue a direção travada da
[`design-overhaul`](../../design-overhaul/spec.md): nenhum token, fonte ou acento novo. Não houve referência
visual da Uizze; os skills de design (`impeccable`, `hallmark`) não foram acionados porque a tela é composição
de peças que o board já usa na página de Ciclos. Sem motion novo.

Layout, de cima para baixo:

1. Cabeçalho: breadcrumb, título "Números", descrição e, nas ações, o seletor 7 dias / 30 dias.
2. Linha de contexto: "De 29 nov a 5 dez · calculado às 17:52". Aviso de teto (`Alert`) quando `truncated`.
3. Resumo: grade de seis números (`<dl>`), duas colunas no celular e três no desktop. Chegaram a
   Aguardando PR (com o nome da coluna vindo do `board.yml`), Concluídas, Intervenções, Dias sem intervenção
   ("5 de 7", com a nota de que conta hoje), Respostas a perguntas, Aprovações e descartes.
4. Intervenções por tipo: tabela com tipo e quantidade.
5. Por etapa: tabela com Etapa, Com sucesso, Falhas, Novas tentativas que deram certo ("1 de 2") e Tempo
   médio. Uma linha por etapa do `board.yml`, em ordem, mais as chaves que aparecerem nas runs e não estão
   mais no arquivo.
6. Falhas por motivo: tabela com Etapa, Motivo e Quantidade, da maior para a menor.

Estados: skeleton no carregamento; erro pelo `Container` com o texto de `apiErrors`; período sem nenhuma run
e nenhum evento mostra os zeros e o `Empty` "Nada passou pelo board neste período."; tabela de falhas vazia
mostra `emptyText`.

### 5.1 i18n

Bloco novo `metrics` em `translations/apps/app/pages/common/boards.ts`, chave `nav.metrics`, chave
`routes.platform.boards.metrics` e `FLOW_METRICS_INDEX_MISSING` em `apiErrors`. Os motivos de fim e o formato
de duração reaproveitam `cardDetail.runs.endReason` e `formatRunDuration` (`cardRunLabels.ts:13-29`). Árvore
na §10.

### 6. Autorização e segurança

- A regra entra no guard da API (`requireBoardApi("view")`), que resolve o papel efetivo (regra 13). Quem não
  é membro recebe 404 `BOARD_NOT_FOUND`, como em toda rota de board. O `apps/app/proxy.ts` só redireciona
  sem sessão.
- `timeZone` é entrada não confiável: só formata datas, nunca decide acesso. Fica validado contra o `Intl`.
- A resposta não leva login, id de pessoa nem texto de card: só contagens, chaves de etapa e motivos.
- Sem rate limit novo. O custo de uma chamada tem teto.

### 7. Testes

| Nível | Arquivo | O que prova |
|---|---|---|
| unit (contrato) | `packages/kanban-contract/__tests__/flowMetrics.test.ts` | classificação de cada `CardAction` e de `answer`; dias do período em `America/Sao_Paulo` com evento às 02:30Z contando no dia anterior; dias sem intervenção, hoje incluso; chegada à PR por card distinto, sem `pr_comment`/`pr_conflict`/`pr_checks`; board sem etapa de PR → `null`; runs de descoberta fora; falha com `endReason: null` → `agent`; novas tentativas (total e sucesso); média só com `success` e sem duração `null`; `doneBySync` e card apagado fora; chave de etapa fora do `board.yml` no fim da lista; registros antes do primeiro dia descartados; `truncated` repassado |
| unit (contrato) | `packages/kanban-contract/__tests__/run.test.ts` | `runDurationMs` movido para o contrato: `claimedAt` antes de `startedAt`, `null` sem início ou fim, nunca negativo |
| rota (API) | `apps/api/__tests__/flowMetricsRoute.test.ts` | com `vi.mock` dos repositórios e do guard: 200 com a forma de `FlowMetrics`; o guard pedido é `view`; `period` ausente vira 7; `period=14` e `timeZone=Mars/Base` → 400 `VALIDATION_FAILED`; erro de índice → 503 `FLOW_METRICS_INDEX_MISSING`; os repositórios recebem `since = now − (período + 1) dias` e o teto |
| emulador (API) | `apps/api/__tests__/flowMetricsQueries.emulator.test.ts` | as quatro consultas reais contra o Firestore: a combinação `in` + intervalo + `orderBy` é aceita, `finishedAt >= since` deixa de fora a run ativa (`null`), comparação de `Timestamp` em `movedAt`/`createdAt`, o `limit` corta pelos mais recentes. O unitário com mock não prova nada disso. Não prova o índice: o emulador não exige índice composto |
| hook (app) | `apps/app/__tests__/useFindBoardFlowMetrics.test.tsx` | chave com período e fuso; `enabled` falso sem board; chama `apiClient.boardMetrics.find` com os parâmetros |
| unit (app) | `apps/app/__tests__/flowMetricsRows.test.ts` | nome da etapa pelo `board.yml`, `spec` → Rascunhos, chave desconhecida → a própria chave; "1 de 2" nas novas tentativas; duração `null` → texto de sem dado |
| componente (app) | `apps/app/__tests__/boardSectionNav.test.tsx` (existente) | a seção `metrics` aparece e `boardSectionOf(".../boards/x/metrics")` devolve `metrics` |

`apps/api/__tests__/apiErrorCodesTranslated.test.ts` pega `FLOW_METRICS_INDEX_MISSING`
se a entrada em `apiErrors` faltar.

### 8. O que o `/test` vai percorrer

Ambiente: `pnpm emulators` + `pnpm seed` + `pnpm dev`, executor falso (`apps/api/scripts/fake-executor.mjs`).

1. **Navegação.** No board semeado, a entrada Números aparece no cabeçalho (desktop) e no menu móvel (390 px)
   para owner e viewer. Clicar abre `/boards/<id>/metrics` com 7 dias marcado.
2. **Período.** Trocar para 30 dias muda a URL para `?period=30`, recarrega os números e mantém a escolha ao
   recarregar a página.
3. **Produzir dados e conferir as contas** (tudo cai em hoje):
   - arrastar um card para Análise (+1 intervenção, tipo disparo);
   - `fake-executor script <board> <slug> failed success`: a primeira run falha com nova tentativa
     automática e a segunda dá certo (+1 falha em Análise com motivo "Fechada pelo agente"; novas tentativas
     "1 de 1"; tempo médio de Análise preenchido);
   - `needs_input` e responder no card (+1 resposta, intervenções sem mudança);
   - parar uma run (+1 intervenção, tipo parada); "Rodar de novo" (+1, tipo rodar de novo);
   - mover um card para Concluído pelo menu (+1 Concluídas, +1 intervenção, tipo movimento);
   - "Dias sem intervenção" mostra 6 de 7 (só hoje teve intervenção).
4. **Vazio.** Um board recém-importado, sem runs, mostra os zeros e "Nada passou pelo board neste período.".
5. **Temas e tamanhos.** Light, dark e 390 px nas telas dos passos 1, 3 e 4. Conferir que as tabelas rolam
   na horizontal no celular sem quebrar a página.
6. **Papéis.** viewer vê a página inteira (não há ação para esconder).

Não observável sem infra externa (vira 🔒, não reprova): **chegada a Aguardando PR** pelo app, porque a etapa
de PR abre a PR no GitHub antes da run (coberta pelo unitário do contrato); **índice ausente** (503), porque o
emulador não exige índice composto (coberto pelo teste de rota); **teto** (`truncated`), que pede mais de mil
runs (coberto pelo unitário e pelo teste de emulador com `limit` baixo).

---

## Etapa 2: blueprint técnico

### 10.1 Contrato: `packages/kanban-contract/src/flowMetrics.ts` (novo)

```ts
import type { CardAction, CardEventType } from "./cardEvent";
import type { StageOutcome } from "./cardState";
import type { RunEndReason, RunKind, RunStatus, RunTrigger } from "./run";
import { runDurationMs } from "./run";

export const FLOW_METRICS_PERIODS = [7, 30] as const;
export type FlowMetricsPeriod = (typeof FLOW_METRICS_PERIODS)[number];
export const DEFAULT_FLOW_METRICS_PERIOD: FlowMetricsPeriod = 7;

export function isFlowMetricsPeriod(value: unknown): value is FlowMetricsPeriod;

export const INTERVENTION_KINDS = ["move", "trigger", "rerun", "stop", "cycle_start"] as const;
export type InterventionKind = (typeof INTERVENTION_KINDS)[number];

/** Every card action is classified; a new action does not compile until it is. */
const CARD_ACTION_GROUP: Record<CardAction, "intervention" | "approval"> = {
    move: "intervention",
    trigger: "intervention",
    rerun: "intervention",
    stop: "intervention",
    approve_stage: "approval",
    approve_spec: "approval",
    discard_spec: "approval",
};

export type PersonEventGroup = "intervention" | "answer" | "approval";
export function personEventGroup(event: {
    type: CardEventType;
    action: CardAction | null;
}): PersonEventGroup | null;

const PULL_REQUEST_FOLLOW_UP_TRIGGERS: ReadonlySet<RunTrigger> = new Set([
    "pr_comment",
    "pr_conflict",
    "pr_checks",
]);

/** `YYYY-MM-DD` of the instant in the zone. */
export function zonedDateKey(instant: Date, timeZone: string): string;
/** The calendar days of the period in the zone, oldest first, ending today. */
export function flowMetricsDays(now: Date, period: FlowMetricsPeriod, timeZone: string): string[];
/** One day more than the period, so the first local day starts after it in any zone. */
export function flowMetricsQueryStart(now: Date, period: FlowMetricsPeriod): Date;

export type FlowMetricsRun = {
    kind: RunKind;
    cardId: string;
    stageKey: string;
    trigger: RunTrigger;
    status: RunStatus;
    outcome: StageOutcome | null;
    endReason: RunEndReason | null;
    claimedAt: string | null;
    startedAt: string | null;
    finishedAt: string | null;
};
export type FlowMetricsPersonEvent = { type: CardEventType; action: CardAction | null; createdAt: string };
export type FlowMetricsDoneCard = { movedAt: string | null; doneBySync: boolean; deletedAt: string | null };
export type FlowMetricsCycleStart = { createdAt: string };

export type FlowStageMetrics = {
    stageKey: string;
    succeeded: number;
    failed: number;
    retries: number;
    retriesSucceeded: number;
    /** `null` when no successful run of the stage has a duration in the period. */
    averageDurationMs: number | null;
};

export type FlowFailureMetrics = { stageKey: string; endReason: RunEndReason; count: number };

export type FlowMetrics = {
    period: FlowMetricsPeriod;
    timeZone: string;
    firstDay: string;
    lastDay: string;
    computedAt: string;
    /** A query hit its read ceiling: the counts may be below the real ones. */
    truncated: boolean;
    /** `null` when the board has no pull request stage. */
    reachedPullRequest: number | null;
    done: number;
    interventions: { total: number; byKind: Record<InterventionKind, number> };
    answers: number;
    approvals: number;
    daysWithoutIntervention: number;
    days: number;
    stages: FlowStageMetrics[];
    failures: FlowFailureMetrics[];
};

export function computeFlowMetrics(input: {
    now: Date;
    period: FlowMetricsPeriod;
    timeZone: string;
    stageKeys: readonly string[];
    pullRequestStageKey: string | null;
    runs: readonly FlowMetricsRun[];
    personEvents: readonly FlowMetricsPersonEvent[];
    doneCards: readonly FlowMetricsDoneCard[];
    cycleStarts: readonly FlowMetricsCycleStart[];
    truncated: boolean;
}): FlowMetrics;
```

Regras do `computeFlowMetrics`, nesta ordem:

1. `days = flowMetricsDays(now, period, timeZone)`; um registro entra só se `zonedDateKey(at)` estiver em
   `days` (`at` = `finishedAt`, `createdAt` ou `movedAt`).
2. Runs com `kind !== "card"` saem.
3. `reachedPullRequest`: `null` sem `pullRequestStageKey`; senão, o número de `cardId` distintos com run da
   etapa de PR cujo `trigger` não está em `PULL_REQUEST_FOLLOW_UP_TRIGGERS`.
4. `done`: cards com `doneBySync === false` e `deletedAt === null`.
5. `interventions.byKind`: as ações do grupo `intervention` mais `cycle_start` por ciclo. `answers` e
   `approvals` pelos outros grupos. Os dias com intervenção são as chaves locais dessas datas;
   `daysWithoutIntervention = days.length − dias com intervenção`.
6. `stages`: uma linha por `stageKeys`, na ordem, mais as chaves vistas nas runs e ausentes de `stageKeys`
   (ordem alfabética, no fim). `failed` conta `outcome === "failed"`; `retries` conta `trigger === "retry"`;
   `retriesSucceeded`, as que têm `outcome === "success"`; a média arredonda para ms inteiros.
7. `failures`: `outcome === "failed"` agrupado por `stageKey` × `endReason ?? "agent"`, por contagem
   decrescente e, no empate, pela ordem das etapas.

`run.ts` ganha `runDurationMs`, movido de `apps/api/(shared)/mappers/run.mapper.ts:273-279` sem mudança de
regra; o mapper passa a importar do contrato. `index.ts` ganha `export * from "./flowMetrics";`.

### 10.2 SDK

```ts
// packages/sdk/src/types/board/metrics.ts
import type { FlowMetrics, FlowMetricsPeriod } from "@repo/kanban-contract";

export type BoardFlowMetricsDTO = FlowMetrics;
export type BoardFlowMetricsQuery = { period?: FlowMetricsPeriod; timeZone?: string };
```

```ts
// packages/sdk/src/actions/boardMetrics/action.ts
const metricsPath = (boardId: string) => `/boards/${encodeURIComponent(boardId)}/metrics`;

export default class BoardMetricsActions {
    // biome-ignore lint/style/noParameterProperties: SDK client pattern
    constructor(private readonly client: Client) {
        this.client = client;
    }

    async find(boardId: string, query?: BoardFlowMetricsQuery): Promise<BoardFlowMetricsDTO> {
        const { data } = await this.client.request<Response<BoardFlowMetricsDTO>>({
            url: metricsPath(boardId),
            method: "GET",
            params: {
                ...(query?.period ? { period: query.period } : {}),
                ...(query?.timeZone ? { timeZone: query.timeZone } : {}),
            },
        });
        return data.data;
    }
}
```

`types/board/index.ts`: `export * from "./metrics";`. `client/index.ts`: `boardMetrics!: BoardMetricsActions;`
e a instância no construtor, ao lado de `boardActivity`.

### 10.3 API

**Validação:** `apps/api/(shared)/validation/flow-metrics.schema.ts`

```ts
const TIME_ZONE_MAX = 64;

const flowMetricsQuerySchema = z.object({
    period: z.coerce
        .number()
        .refine(isFlowMetricsPeriod)
        .default(DEFAULT_FLOW_METRICS_PERIOD),
    timeZone: z
        .string()
        .max(TIME_ZONE_MAX)
        .refine(isValidIanaTimeZone)
        .default("UTC"),
});

export function parseFlowMetricsQuery(
    req: Request
): { ok: true; value: { period: FlowMetricsPeriod; timeZone: string } } | { ok: false; response: Response };
```

Parâmetro vazio na URL conta como ausente (`params.get(...) || undefined`, como `parseListQuery`).

**Repositórios** (métodos novos nas classes existentes):

```ts
// run.repository.ts
/** Ordered by `finishedAt`, which needs the composite index on `boardId` + `finishedAt`; live runs have none and stay out. */
async listFinishedSince(boardId: string, since: Date, limit: number): Promise<RunRecord[]>;

// card-event.repository.ts
/** Person actions and answers since `since`, newest first, up to `limit`. */
async listPersonEventsSince(boardId: string, since: Date, limit: number): Promise<CardEventDTO[]>;

// card.repository.ts
async listDoneSince(boardId: string, since: Date, limit: number): Promise<CardRecord[]>;
```

**Cálculo:** `apps/api/(shared)/lib/flow-metrics.ts`

```ts
export const FLOW_METRICS_READ_LIMIT = { runs: 1000, personEvents: 1000, doneCards: 500 } as const;

export async function loadFlowMetrics(
    board: Pick<BoardDTO, "id" | "config">,
    query: { period: FlowMetricsPeriod; timeZone: string },
    now: Date = new Date()
): Promise<FlowMetrics> {
    const since = flowMetricsQueryStart(now, query.period);
    const [runs, events, doneCards, cycles] = await Promise.all([
        runRepository.listFinishedSince(board.id, since, FLOW_METRICS_READ_LIMIT.runs),
        cardEventRepository.listPersonEventsSince(board.id, since, FLOW_METRICS_READ_LIMIT.personEvents),
        cardRepository.listDoneSince(board.id, since, FLOW_METRICS_READ_LIMIT.doneCards),
        cycleRepository.listByBoard(board.id),
    ]);
    return computeFlowMetrics({
        now,
        ...query,
        stageKeys: board.config.stages.map((stage) => stage.key),
        pullRequestStageKey: findPullRequestStage(board.config)?.key ?? null,
        runs,
        personEvents: events.map((event) => ({
            type: event.type,
            action: event.type === "action" ? event.action : null,
            createdAt: event.createdAt,
        })),
        doneCards,
        cycleStarts: cycles.map((cycle) => ({ createdAt: cycle.createdAt })),
        truncated:
            runs.length >= FLOW_METRICS_READ_LIMIT.runs ||
            events.length >= FLOW_METRICS_READ_LIMIT.personEvents ||
            doneCards.length >= FLOW_METRICS_READ_LIMIT.doneCards,
    });
}
```

A leitura de `cycle` existe só para contar o ciclo iniciado à mão como intervenção (resposta 2). Hoje todo
ciclo é manual; quando a `cycle-schedule` chegar, o ciclo agendado precisa de um campo que o separe, e
`cycleStarts` passa a filtrar por ele.

**Rota:** `apps/api/app/(routes)/boards/[id]/metrics/route.ts`

```ts
export const GET = requireBoardApi("view", async (req, ctx) => {
    const query = parseFlowMetricsQuery(req);
    if (!query.ok) {
        return query.response;
    }
    try {
        return Response.json({ data: await loadFlowMetrics(ctx.board, query.value) });
    } catch (error) {
        if (isMissingIndexError(error)) {
            logEvent("flow-metrics", "index-missing", {});
            return Response.json(
                { error: { code: "FLOW_METRICS_INDEX_MISSING" } },
                { status: HTTP_STATUS.SERVICE_UNAVAILABLE }
            );
        }
        throw error;
    }
});
```

**Exemplo:** `GET /boards/b1/metrics?period=7&timeZone=America/Sao_Paulo`

```json
{
  "data": {
    "period": 7,
    "timeZone": "America/Sao_Paulo",
    "firstDay": "2026-11-29",
    "lastDay": "2026-12-05",
    "computedAt": "2026-12-05T20:52:00.000Z",
    "truncated": false,
    "reachedPullRequest": 3,
    "done": 2,
    "interventions": {
      "total": 4,
      "byKind": { "move": 1, "trigger": 2, "rerun": 1, "stop": 0, "cycle_start": 0 }
    },
    "answers": 5,
    "approvals": 3,
    "daysWithoutIntervention": 4,
    "days": 7,
    "stages": [
      { "stageKey": "analyze", "succeeded": 4, "failed": 1, "retries": 1, "retriesSucceeded": 1, "averageDurationMs": 612000 },
      { "stageKey": "develop", "succeeded": 3, "failed": 0, "retries": 0, "retriesSucceeded": 0, "averageDurationMs": 1835000 },
      { "stageKey": "pr", "succeeded": 3, "failed": 0, "retries": 0, "retriesSucceeded": 0, "averageDurationMs": 95000 }
    ],
    "failures": [{ "stageKey": "analyze", "endReason": "no_runner", "count": 1 }]
  }
}
```

| `error.code` | Status | Quando |
|---|---|---|
| `VALIDATION_FAILED` | 400 | `period` fora de 7/30, `timeZone` inválido ou longo demais |
| `FLOW_METRICS_INDEX_MISSING` | 503 | algum dos três índices compostos ainda não existe no projeto |
| `BOARD_NOT_FOUND` / `BOARD_ROLE_INSUFFICIENT` | 404 / 403 | já devolvidos pelo guard |

**Índices** (`firestore.indexes.json`, em `indexes`):

```json
{ "collectionGroup": "run", "queryScope": "COLLECTION", "fields": [
  { "fieldPath": "boardId", "order": "ASCENDING" },
  { "fieldPath": "finishedAt", "order": "DESCENDING" } ] },
{ "collectionGroup": "cardEvent", "queryScope": "COLLECTION", "fields": [
  { "fieldPath": "boardId", "order": "ASCENDING" },
  { "fieldPath": "type", "order": "ASCENDING" },
  { "fieldPath": "createdAt", "order": "DESCENDING" } ] },
{ "collectionGroup": "card", "queryScope": "COLLECTION", "fields": [
  { "fieldPath": "boardId", "order": "ASCENDING" },
  { "fieldPath": "lane", "order": "ASCENDING" },
  { "fieldPath": "movedAt", "order": "DESCENDING" } ] }
```

`docs/PRE-PRODUCTION.md` ganha a seção "Índices da página Números (spec `flow-metrics`)": publicar com
`npx -y firebase-tools@latest deploy --only firestore:indexes`; sem os índices, a página responde
`FLOW_METRICS_INDEX_MISSING` (503) e o resto do board segue igual; conferir em Firestore → Índices e pela
ausência de `index-missing` no log da API.

### 10.4 App

```
apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/
  (pages)/[id]/metrics/
    page.tsx                  RSC: prefetch board + números (período da URL, fuso do cookie)
    loading.tsx               PageSkeleton + TableSkeleton
    BoardMetricsClient.tsx    "use client": período pela URL, fuso por useDisplayTimeZone
  (hooks)/useFindBoardFlowMetrics.tsx
  (components)/FlowMetricsPeriodToggle.tsx
  (components)/FlowMetricsSummary.tsx
  (components)/FlowMetricsTables.tsx      intervenções por tipo, por etapa, falhas por motivo
  (components)/flowMetricsRows.ts         linhas das tabelas (puro, testável)
apps/app/shared/components/ui/BoardSectionNav.tsx   + "metrics"
apps/app/app/[locale]/(authenticated)/(common)/paths.ts   + boards.metrics(id)
apps/app/shared/lib/panelTitles.ts        + "/boards/[id]/metrics"
apps/app/shared/lib/queryKeys.ts          + boards.metrics(id, period, timeZone)
```

```ts
// (hooks)/useFindBoardFlowMetrics.tsx
const FLOW_METRICS_STALE_MS = 300_000;

export async function findBoardFlowMetrics(
    boardId: string | undefined,
    period: FlowMetricsPeriod,
    timeZone: string
): Promise<BoardFlowMetricsDTO | undefined> {
    if (!boardId) {
        return;
    }
    return await apiClient.boardMetrics.find(boardId, { period, timeZone });
}

export function useFindBoardFlowMetrics(boardId: string | undefined, period: FlowMetricsPeriod, timeZone: string) {
    const { data, isLoading, error } = useAuthorizedQuery({
        queryKey: queryKeys.boards.metrics(boardId ?? "", period, timeZone),
        queryFn: () => findBoardFlowMetrics(boardId, period, timeZone),
        enabled: Boolean(boardId),
        staleTime: FLOW_METRICS_STALE_MS,
    });
    return { data, isLoading, error };
}
```

```ts
// queryKeys.ts
metrics: (id: string, period: number, timeZone: string) =>
    [...queryKeys.boards.all, "metrics", id, period, timeZone] as const,
```

```tsx
// page.tsx (trecho)
const { id } = await params;
const period = isFlowMetricsPeriod(Number((await searchParams).period))
    ? Number((await searchParams).period)
    : DEFAULT_FLOW_METRICS_PERIOD;
const timeZone = (await resolvePreferredTimeZone()) ?? FALLBACK_DISPLAY_TIME_ZONE;
// prefetch de queryKeys.boards.detail(id) e queryKeys.boards.metrics(id, period, timeZone)
```

O seletor de período troca a URL com `router.replace(`?period=${next}`, { scroll: false })`; o cliente lê o
período por `useSearchParams` com o mesmo fallback do servidor.

```diff
// BoardSectionNav.tsx
-export type BoardSection = "board" | "cycles" | "discoveries" | "settings" | "credentials";
+export type BoardSection = "board" | "cycles" | "discoveries" | "metrics" | "settings" | "credentials";
 const SECTIONS: BoardSection[] = [
     "board",
     "cycles",
     "discoveries",
+    "metrics",
     "settings",
     "credentials",
 ];
 const SECTION_SEGMENTS: Record<string, BoardSection> = {
     cycles: "cycles",
     discoveries: "discoveries",
+    metrics: "metrics",
     settings: "settings",
     credentials: "credentials",
 };
 ...
+        metrics: boardRoutes.metrics(boardId).url,
```

```diff
// apps/api/(shared)/mappers/run.mapper.ts
-function runDurationMs(run: RunRecord): number | null { ... }
+import { runDurationMs } from "@repo/kanban-contract";
```

### 10.5 i18n

```ts
// routes/index.ts → platform.boards
metrics: "Números",

// boards.ts → nav
metrics: "Números",

// boards.ts → bloco novo, depois de `discoveries`
metrics: {
    title: "Números",
    description:
        "O que passou pelo board no período: entregas, quantas vezes alguém precisou intervir, falhas e tempo de cada etapa.",
    loadError: "Não foi possível carregar os números.",
    period: { label: "Período", days7: "7 dias", days30: "30 dias" },
    range: "De {from} a {to} · calculado às {time}",
    truncated:
        "O período tem mais registros do que a página lê de uma vez. Os números podem estar abaixo do real.",
    empty: "Nada passou pelo board neste período.",
    summary: {
        label: "Resumo do período",
        reachedPullRequest: "Chegaram a {column}",
        noPullRequestStage: "Este board não tem etapa de PR.",
        done: "Concluídas",
        interventions: "Intervenções",
        daysWithoutIntervention: "Dias sem intervenção",
        daysOf: "{count} de {total}",
        todayIncluded: "Conta o dia de hoje até agora.",
        answers: "Respostas a perguntas",
        approvals: "Aprovações e descartes",
    },
    interventions: {
        title: "Intervenções por tipo",
        columns: { kind: "Tipo", count: "Quantidade" },
        kind: {
            move: "Movimentos manuais",
            trigger: "Etapas disparadas à mão",
            rerun: "Rodar de novo",
            stop: "Paradas",
            cycle_start: "Ciclos iniciados à mão",
        },
    },
    stages: {
        title: "Por etapa",
        columns: {
            stage: "Etapa",
            succeeded: "Com sucesso",
            failed: "Falhas",
            retries: "Novas tentativas que deram certo",
            averageDuration: "Tempo médio",
        },
        retriesValue: "{succeeded} de {total}",
        noDuration: "Sem dado",
        empty: "Nenhuma execução no período.",
    },
    failures: {
        title: "Falhas por motivo",
        columns: { stage: "Etapa", reason: "Motivo", count: "Quantidade" },
        empty: "Nenhuma falha no período.",
    },
},

// translations/packages/shared/utils.ts → apiErrors
FLOW_METRICS_INDEX_MISSING:
    "Os números estão indisponíveis no momento. Tente de novo em instantes.",
```

### 10.6 Docs a atualizar no `/develop`

- `docs/PRE-PRODUCTION.md`: índices (§10.3).
- `docs/board/SCREENS.md`: linha "Números" → `boards/(pages)/[id]/metrics` → `flow-metrics`.
- `docs/GLOSSARY.md`: termo "intervenção" com a definição da §1.3.

### 10.7 Ordem de implementação e commits

1. `feat(kanban-contract)`: `flowMetrics.ts`, `runDurationMs` em `run.ts`, testes.
2. `feat(sdk)`: tipo `BoardFlowMetricsDTO`, `BoardMetricsActions`, registro no `Client`.
3. `refactor(api)`: `run.mapper.ts` passa a usar `runDurationMs` do contrato.
4. `feat(api)`: métodos novos dos repositórios, `flow-metrics.ts`, schema, rota, índices e testes (rota e
   emulador).
5. `feat(app)`: `queryKeys`, hook e teste do hook.
6. `feat(app)`: página, componentes, `paths.ts`, `panelTitles.ts`, `BoardSectionNav` e testes.
7. `feat(internationalization)`: bloco `metrics`, `nav.metrics`, rota e `apiErrors`.
8. `docs`: `PRE-PRODUCTION.md`, `SCREENS.md`, `GLOSSARY.md`.
9. `docs(features)`: `flow-metrics`.

**Env/config nova:** nenhuma. **Publicação:** os três índices em produção. **Repositório importado:** nada a
mudar no kit nem no `board.yml`.

### 10.8 Rollback

Reverter os commits. Nada é gravado, então não sobra dado órfão; os índices sem uso ficam no projeto sem
custo de leitura.

---

## Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **Página Números acessível pela navegação do board**
  A entrada "Números" aparece no cabeçalho do board, entre Descobertas e Configuração, e no menu móvel. Ela
  leva a `/boards/<id>/metrics` e fica marcada como seção atual (`aria-current="page"`). Owner, maintainer,
  operator e viewer veem a entrada e a página, porque a página só lê.

- [ ] **Autorização espelhada na API**
  `GET /boards/:id/metrics` passa por `requireBoardApi("view")`. Sem sessão a API responde 401; uma pessoa que
  não é membro do board, ou cujo acesso no GitHub foi retirado, recebe 404 `BOARD_NOT_FOUND`, sem revelar se o
  board existe. Trocar o id do board na URL por um board alheio leva ao mesmo 404, e a tela mostra o
  "não encontrado" do board.

- [ ] **Período de 7 ou 30 dias, guardado na URL**
  A página abre em 7 dias quando a URL não traz `period`. Trocar para 30 dias muda a URL para `?period=30`
  sem rolar a página, refaz o cálculo e mantém a escolha ao recarregar. Um `?period=14` ou `?period=abc`
  digitado à mão abre em 7 dias na tela; direto na API, `period=14` responde 400 `VALIDATION_FAILED`.

- [ ] **Dias de calendário no fuso de quem lê**
  Os dias do período são os N dias de calendário que terminam hoje, no fuso de exibição do navegador, e a
  linha de contexto mostra o primeiro e o último dia e a hora do cálculo. Uma intervenção às 23:30 de
  Brasília (02:30 UTC do dia seguinte) conta no dia de Brasília. `timeZone` inválido ou com mais de 64
  caracteres na API responde 400 `VALIDATION_FAILED`; sem `timeZone`, a API usa UTC.

- [ ] **Specs que chegaram a Aguardando PR**
  O número conta cards distintos com run terminada no período na etapa que tem `pullRequest` no `board.yml`.
  Runs de comentário, conflito ou CI da PR (`pr_comment`, `pr_conflict`, `pr_checks`) não contam como
  chegada, e duas runs do mesmo card no período contam uma vez. Em board sem etapa de PR, o lugar do número
  mostra "Este board não tem etapa de PR." em vez de zero. O rótulo usa o nome da coluna vindo do
  `board.yml`.

- [ ] **Specs concluídas**
  Conta os cards que entraram em Concluído no período, pelo merge ou movidos à mão. Cards que a sincronização
  do backlog pôs em Concluído (`doneBySync`) e cards apagados ficam de fora. Um card movido para Concluído
  pelo menu soma 1 aqui e 1 em intervenções (movimento).

- [ ] **Intervenções e o que fica à parte**
  Intervenção é mover card para Tarefas ou Concluído, arrastar card para uma etapa, rodar de novo e parar,
  mais os ciclos iniciados à mão. Responder pergunta do agente soma em
  "Respostas a perguntas" e não em intervenções; aprovar etapa, aprovar spec e descartar spec somam em
  "Aprovações e descartes". Pausar e retomar os disparos do board não conta. Disparos que o board faz sozinho (transição, nova
  tentativa automática, ciclo, PR) não contam em nada. A tabela "Intervenções por tipo" mostra cada tipo,
  zeros inclusive.

- [ ] **Dias sem intervenção**
  O número é "X de N", em que N é o número de dias do período e X os dias sem nenhuma intervenção, contando
  hoje até agora (a tela avisa). Um dia com só respostas ou só aprovações conta como dia sem intervenção. Num
  board em que a única intervenção dos últimos 7 dias foi hoje, o número é "6 de 7".

- [ ] **Falhas por etapa e por motivo**
  A tabela por etapa mostra quantas runs terminaram com falha em cada etapa; a tabela de falhas por motivo
  agrupa por etapa e motivo de fim, da maior contagem para a menor, com o texto de motivo que a aba Execuções
  já usa. Run parada por uma pessoa não é falha. Falha antiga sem motivo gravado aparece como "Fechada pelo
  agente". Sem falhas no período, a tabela mostra "Nenhuma falha no período.".

- [ ] **Novas tentativas que deram certo**
  Para cada etapa, a coluna mostra "S de T", com T as novas tentativas automáticas terminadas no período e S
  as que terminaram com sucesso. "Rodar de novo" feito por uma pessoa não entra aqui: entra em intervenções.
  Etapa sem nova tentativa mostra "0 de 0".

- [ ] **Tempo médio por etapa**
  A média usa só runs com sucesso, medindo do momento em que o runner pegou a run (ou do início, quando não
  houve runner) até o fim, a mesma duração da aba Execuções. Runs sem início ou sem fim ficam de fora da
  média. Etapa sem nenhuma run com sucesso mostra "Sem dado". O formato é o da aba Execuções (s, min, h).

- [ ] **Linhas de etapa**
  A tabela por etapa tem uma linha por etapa do `board.yml`, na ordem do arquivo, mesmo com zeros. Runs de uma
  etapa que saiu do arquivo aparecem no fim com a chave da etapa como nome; runs da etapa de escrita de spec
  aparecem como Rascunhos. Runs de descoberta não aparecem em nenhum número.

- [ ] **Teto de leitura**
  Cada consulta lê no máximo o teto (1000 runs, 1000 eventos, 500 cards concluídos), dos mais recentes para
  os mais antigos. Quando uma delas chega ao teto, a resposta traz `truncated: true` e a tela mostra o aviso
  de que os números podem estar abaixo do real. Abaixo do teto, o aviso não aparece.

- [ ] **Sem leituras repetidas**
  Abrir a página faz uma chamada à rota (o prefetch do servidor), e o cliente reaproveita o resultado por 5
  minutos. Voltar o foco à aba não refaz a chamada, e a página não faz polling. Trocar de período faz uma
  chamada nova; voltar ao período anterior dentro de 5 minutos usa o cache.

- [ ] **Índice ausente**
  Com qualquer dos três índices compostos ausente no projeto, a rota responde 503
  `FLOW_METRICS_INDEX_MISSING` e a tela mostra "Os números estão indisponíveis no momento. Tente de novo em
  instantes.". O resto do board continua funcionando. A API registra `index-missing` no log, sem caminho de
  documento.

- [ ] **Estados da tela**
  Durante o carregamento aparece o skeleton de página com tabela. Período sem nenhuma run e nenhum evento
  mostra os zeros e "Nada passou pelo board neste período.". Erro de carga aparece no lugar do conteúdo com o
  texto traduzido do `error.code`, nunca uma mensagem interna.

- [ ] **Tema e tamanho de tela**
  A página fica legível em light e dark, com contraste dos números e rótulos dentro dos tokens do design
  system. Em 390 px o resumo vira duas colunas e as tabelas rolam na horizontal sem estourar a largura da
  página.

- [ ] **Nada muda fora da página**
  Mover, disparar, responder, aprovar e parar continuam gravando os mesmos eventos de antes; nenhuma rota de
  escrita ganha leitura ou gravação nova. A aba Execuções do card mostra as mesmas durações depois de
  `runDurationMs` ir para o contrato.

---

## Decisões tomadas sem você

| Decisão | Regra |
|---|---|
| Responder pergunta não conta como intervenção; fica num número à parte. O `ROADMAP.md:94-95` diz que o G4 mede se nada travou, não se nada foi perguntado. | spec |
| Cálculo sob demanda com teto por consulta (1000/1000/500) e `staleTime` de 5 min no cliente, sem agregado gravado e sem cache no servidor. Motivos na §2.1. | spec |
| Arrastar card para uma etapa (`trigger`) conta como intervenção: é o "arrastar card" do G4. | spec |
| Ações na PR pelo board, comentários e "começar agora" ficam fora: não gravam evento de pessoa hoje. | least_impact |
| Dia de calendário no fuso de exibição do navegador, contando hoje; consulta com um dia a mais e corte pela data local. | repo_pattern |
| Chegada a Aguardando PR pelas runs da etapa com `pullRequest`, por card distinto, sem os gatilhos de acompanhamento da PR. | least_impact |
| Concluídas por `card.lane == "done"` + `movedAt`, sem `doneBySync`. | least_impact |
| Runs de descoberta fora de todos os números. | least_impact |
| `runDurationMs` sai do mapper da API para o contrato, para API e cálculo usarem a mesma duração. | repo_pattern |
| Código de erro próprio `FLOW_METRICS_INDEX_MISSING` (503), como `NOTIFICATIONS_INDEX_MISSING`. | repo_pattern |
| Página própria na navegação do board, com o nome "Números" que a spec dá, aberta a todo papel com `view`. | spec |
| Período na URL (`?period=`) para o prefetch do servidor usar a mesma chave. | repo_pattern |

## Perguntas respondidas

Respondidas no board em 2026-12-05, as duas com a opção recomendada. Não há pergunta em aberto.

1. **Aprovar etapa (o plano), aprovar spec e descartar spec contam como intervenção?**
   Não. As três somam em "Aprovações e descartes", fora do número do G4. O board pediu a decisão, como numa
   pergunta, e dentro de um ciclo nenhuma aprovação segura o card.

2. **Ações fora do card contam como intervenção: iniciar ciclo à mão e pausar ou retomar disparos?**
   Iniciar ciclo à mão conta; pausar e retomar não. O G4 pressupõe ciclo agendado, e um ciclo iniciado à mão
   todo dia faria a semana parecer limpa. Isso custa a leitura dos ciclos do board (poucas dezenas de
   documentos). Quando a `cycle-schedule` for entregue, o ciclo agendado precisa ser distinguível do manual,
   senão passa a contar como intervenção.
