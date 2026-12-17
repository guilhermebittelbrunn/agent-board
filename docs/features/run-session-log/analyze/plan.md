# Plano: execuções do card com o registro da sessão do agente

- **Spec de origem:** [`specs/features/run-session-log.md`](../../../../specs/features/run-session-log.md) (`approved`, sem dependências)
- **Branch:** `feat/run-session-log`
- **Ordem de implementação:** `packages/kanban-contract` → `packages/sdk` → `apps/api` → `apps/runner` → `apps/app` → `packages/internationalization` → docs

O problema, a evidência e o corte de MVP vêm da spec e não foram rediscutidos aqui. Este plano responde como
entregar o corte. As decisões já tomadas pelo usuário na spec valem como entrada: `tool_result` fora, TTL de 30
dias, nenhum custo na tela, nada de SSE ou `onSnapshot` (o card continua no polling que já existe) e execuções da
nuvem sem registro de sessão.

---

## Etapa 1: análise

### 1. Contexto

**Em uma frase:** o card ganha a aba "Execuções", com uma linha por run (etapa, tentativa, runner, início, duração,
turnos e motivo do fim), e cada run abre o registro resumido da sessão do agente, enviado pelo runner local junto do
heartbeat e mascarado antes de sair da máquina.

**Objetivo:** quem acompanha pelo board, inclusive pelo celular, entende por que uma etapa falhou ou demorou sem
abrir `logs/<runId>.jsonl` na máquina do runner.

**Corte de MVP (da spec):**

1. Aba Execuções no detalhe do card, da run mais recente para a mais antiga.
2. Runner resume o `stream-json` (nome da ferramenta com um trecho do argumento; texto do agente principal), mascara
   segredos e envia em lotes no heartbeat.
3. API guarda o resumo por run, com teto de tamanho e TTL de 30 dias; o card mostra o resumo ao abrir uma run e o
   atualiza no intervalo de polling do card (15 s) enquanto a run está ativa.
4. O tipo do evento resumido e a máscara vivem em `@repo/kanban-contract`.

**Fora do escopo (da spec, mais o que esta análise acrescenta):**

- `tool_result`, o transcript completo e o texto dos subagentes.
- SSE e `onSnapshot`.
- Registro de sessão das execuções na nuvem (a lista mostra essas runs, sem registro).
- Custo (`total_cost_usd` continua só no terminal do runner, `run-job.ts:448-452`).
- Negações de permissão (`system/permission_denied`) e erros de ferramenta: o primeiro é um evento novo que a spec não
  pediu, o segundo vem de `tool_result`. Ficam anotados como próximo passo, depois de medir o tamanho real do resumo.
- Leitura incremental do registro (`?after=<seq>`). O documento inteiro cabe numa leitura; ver a seção 2.4.

**Apps impactados:** `packages/kanban-contract`, `packages/sdk`, `apps/api`, `apps/runner`, `apps/app`,
`packages/internationalization`, `firestore.indexes.json` e docs (`docs/board/CONTRACT.md`,
`docs/board/ARCHITECTURE.md`, `docs/PRE-PRODUCTION.md`).

**Papel no board:** ver a aba e o registro é capacidade `view` (todo papel efetivo, viewer incluso), como a linha do
tempo (`apps/api/app/(routes)/boards/[id]/cards/[slug]/events/route.ts:11-13`). Nada aqui dispara ou altera.

**Dependências externas e env:** nenhuma env nova. Uma política de TTL nova no Firestore (`runSession.expiresAt`),
declarada no `firestore.indexes.json` como as quatro que já existem (`firestore.indexes.json:74-98`).

**Genérico ou específico:** o tipo do evento, os limites, a máscara e as funções puras de junção ficam no contrato
(regra 12 do `CLAUDE.md`). Rotas, repositório e UI ficam nos apps.

### 1.1 Fontes e conferência das linhas citadas na spec

Não há link externo além das referências da spec, já coletadas por ela. A referência visual existe: o desenho do
detalhe do card já tem a aba "Execuções" (`docs/design/screens/CardDetail.dc.html:140`,
`docs/design/README.md:129`), mas sem conteúdo desenhado dentro dela.

Linhas da spec conferidas no código desta branch:

| Spec diz | Código hoje |
|----------|-------------|
| `session.ts:107-147` chama `claude -p` com `stream-json` | `buildAgentArgs` em `apps/runner/src/session.ts:109-152`; `--output-format stream-json --verbose` em `:122-124` |
| `supervisor.ts:65`, `:106`, `:124` gravam o log | o stream do arquivo nasce em `apps/runner/src/supervisor.ts:98`, stdout é gravado em `:150` e stderr em `:174`; `onLine` (`:33-34`, chamado em `:153`) já entrega cada linha a quem chama |
| caminho do log em `run-job.ts:386` | `apps/runner/src/run-job.ts:394` (mensagem) e `:428` (`logFile`) |
| `activity.ts` resume no terminal | confirmado; `toolDetail` (`activity.ts:46-79`) e `clip` (`:17-20`) são privados e servem ao resumo novo |
| `turns.ts:49-57` lê `total_cost_usd` | `resultEvent` em `apps/runner/src/turns.ts:52-65` (custo em `:55-58`) |
| `runnerFinishSchema` em `runner.ts:120-125` | `packages/kanban-contract/src/runner.ts:217-222`; heartbeat em `:212-214` |
| heartbeat grava `turns` em `route.ts:14-37` | confirmado; a escrita é `runnerRepository.recordTurns` (`apps/api/(shared)/repositories/runner.repository.ts:566-600`) |
| a coleção `run` já guarda o que a lista precisa | em parte. Não existe campo `attempt` nem `durationMs`: o `finish` recebe `durationMs` e `exit` mas grava só `turns` e `runnerFinishedAt` (`runner.repository.ts:626-630`). O nome do runner também não fica no run, só no `activeRun` do card durante a execução (`runner.repository.ts:519-531`) |

### 2. Dados (Firestore)

#### 2.1 Escolha do modelo

Três formas foram comparadas para guardar o resumo:

| Opção | Escrita por heartbeat | Leitura por poll da tela (15 s) | Problema |
|-------|-----------------------|----------------------------------|----------|
| A. Array dentro do documento `run` | 0 a mais (a escrita do run já existe) | 1 | O `run` é lido pelo claim, pelo orquestrador e pelo guard do agente em transações; carregar até centenas de KB em cada uma dessas leituras, e no `RunRecord`, piora todo o fluxo e mistura dado de diagnóstico com estado |
| B. Subcoleção `run/{runId}/sessionEvents`, um doc por lote | +1 escrita | N docs (um por lote, ~90 numa etapa de 45 min) ou consulta com cursor e índice | Cada poll leria todos os lotes, ou exigiria índice composto e um cursor no cliente |
| **C. Coleção `runSession`, um doc por run (id = `runId`), array com teto** | +1 leitura e +1 escrita, só quando há eventos novos | **1** | Teto do documento (1 MiB): resolvido com limite de eventos e de bytes (2.4) |

**Escolhida: C.** Um poll custa uma leitura, o `run` continua do tamanho que é e a política de TTL atua num
documento por run.

#### 2.2 Documento `runSession/{runId}` (coleção nova)

| Campo | Tipo | Default | `null`? | Por quê |
|-------|------|---------|---------|---------|
| `runId` | string | id do run | não | redundante com o id; facilita script e leitura |
| `boardId` | string | do run | não | a rota de leitura confere o board sem ler o run |
| `cardId` | string | do run | não | idem, para o card |
| `slug` | string | do run | não | a rota recebe o slug na URL e confere aqui |
| `stageKey` | string | do run | não | contexto ao ler o documento solto |
| `events` | `RunSessionEvent[]` | `[]` | não | o resumo, em ordem de `seq` |
| `lastSeq` | number | 0 | não | maior `seq` aceito; torna o reenvio idempotente |
| `droppedCount` | number | 0 | não | quantos eventos saíram por teto ou por lacuna de `seq` |
| `truncated` | boolean | false | não | `droppedCount > 0`; a tela avisa |
| `closedAt` | Timestamp | null | sim | gravado no `finish` do runner; depois disso nenhuma escrita entra |
| `createdAt`, `updatedAt` | Timestamp | agora | não | padrão do repo |
| `deletedAt` | Timestamp | null | sim | padrão do `BaseRepository`; ninguém preenche, o TTL apaga |
| `expiresAt` | Timestamp | `createdAt + 30 dias` | não | campo da política de TTL (decisão do usuário na spec) |

**Evento (`RunSessionEvent`, no contrato):**

```ts
type RunSessionToolEvent = {
    seq: number;          // inteiro ≥ 1, crescente dentro da run
    at: string;           // ISO, relógio do runner ao ler a linha
    kind: "tool";
    name: string;         // ≤ 100, ex. "Bash", "mcp__kanban__complete_stage"
    detail: string;       // ≤ 200, mascarado; pode ser ""
    subagent: boolean;    // true quando a linha tem parent_tool_use_id
};
type RunSessionTextEvent = {
    seq: number;
    at: string;
    kind: "text";
    text: string;         // ≤ 500, mascarado, só do agente principal
};
type RunSessionEvent = RunSessionToolEvent | RunSessionTextEvent;
```

**Ownership e escopo:** recurso de board. A leitura passa por `requireBoardApi("view")` e confere
`session.boardId === ctx.board.id` e `session.slug === params.slug`; divergência responde 404 `RUN_NOT_FOUND`, sem
revelar que o run existe em outro board.

**Campo novo no `run`:** `runnerName: string | null`, gravado na mesma `transaction.update` do claim
(`runner.repository.ts:400-406`), sem escrita extra. Runs antigos ficam com `null` e a tela mostra o id curto
(`shortRunnerId(runnerId)`). `newRunDocument` (`run.mapper.ts:93-123`) ganha `runnerName: null`; o mapper lê com
`textOrNull`.

#### 2.3 Consultas

| Consulta | Forma | Índice |
|----------|-------|--------|
| Runs de um card | `run where cardId == X`, filtro de `boardId` e `deletedAt` em memória, ordenação por `queuedAt` desc em memória, até `CARD_RUN_LIST_MAX = 50` | nenhum (igualdade simples), como `listActiveByBoard` (`run.repository.ts:239-248`) |
| Registro de uma run | `runSession/{runId}` por id | nenhum |
| Run por id (só quando não existe registro, para diferenciar 404 de "sem registro") | `run/{runId}` por id | nenhum |

O limite do `BaseRepository` (sem `orderBy` fora do `paginate`) não pesa aqui: um card acumula poucas runs (as quatro
etapas, novas tentativas, PR e checks), e a ordenação em memória sobre essas dezenas de documentos é o mesmo padrão
de `cardEventRepository.listByCard` (`card-event.repository.ts:71-85`). O teto de 50 limita a resposta; a leitura
continua proporcional às runs do card. Se um card passar de algumas centenas de runs, a troca é para
`cardId + queuedAt desc` com índice composto e `limit`, registrada como risco.

#### 2.4 Tetos, cálculo de escritas e leituras

**Tetos (no contrato, `sessionLog.ts`):**

| Constante | Valor | Motivo |
|-----------|-------|--------|
| `RUN_SESSION_TEXT_MAX` | 500 | uma mensagem do agente costuma caber; o terminal corta em 160 (`activity.ts:5`) |
| `RUN_SESSION_TOOL_DETAIL_MAX` | 200 | o terminal corta em 120 (`activity.ts:4`) |
| `RUN_SESSION_TOOL_NAME_MAX` | 100 | nomes de ferramenta MCP são longos |
| `RUN_SESSION_BATCH_MAX` | 100 | eventos por requisição; um corpo fica abaixo de ~100 KB |
| `RUN_SESSION_MAX_EVENTS` | 600 | por run |
| `RUN_SESSION_MAX_BYTES` | 700_000 | por run, medido em UTF-8 sobre o JSON de `events`; margem para o 1 MiB do documento mesmo com texto cheio de acento ou emoji (600 × 500 caracteres de 4 bytes passaria de 1 MiB sem esse teto) |
| `RUN_SESSION_RETENTION_DAYS` | 30 | decisão do usuário |

**Ao bater o teto:** a API descarta os eventos **mais antigos** até caber nos dois limites, soma em `droppedCount` e
marca `truncated: true`. O "sinal de pronto" da spec pede a última ferramenta antes de parar, então a cauda é o que
importa guardar. O runner também segura no máximo 600 eventos pendentes quando a API não responde, descartando os
mais antigos; a lacuna de `seq` que isso cria chega à API e entra em `droppedCount`.

**Escritas e leituras novas (fontes: cotas gratuitas de 50 mil leituras, 20 mil escritas e 20 mil exclusões por dia,
conforme <https://firebase.google.com/docs/firestore/quotas> citado na `firestore-read-budget`; o valor de escritas e
exclusões não foi reconferido nesta análise):**

Hoje cada heartbeat custa 1 leitura do runner no guard (`runner-guard.ts:52-54`), 1 leitura e 1 escrita do run
(`runner.repository.ts:576-590`), e no máximo 1 escrita de `lastSeenAt` a cada 30 s. O plano acrescenta, **só quando
o lote tem eventos**, 1 leitura e 1 escrita em `runSession` dentro da mesma transação. Heartbeat sem eventos não muda
nada.

| Cenário | Leituras novas | Escritas novas |
|---------|----------------|----------------|
| Uma etapa de 45 min (90 heartbeats, quase todos com eventos) + `finish` | até 91 | até 91 |
| Dia pesado medido em 2026-11-29 (22 etapas), supondo 20 min em média | ~880 (1,8% de 50 mil) | ~880 (4,4% de 20 mil) |
| Pior caso: 30 etapas de 45 min num dia | ~2.700 (5,4%) | ~2.700 (13,5%) |
| Tela com uma run ativa aberta: 1 leitura por poll de 15 s | 4 por minuto, 180 em 45 min | 0 |
| Abrir a aba Execuções | 1 (card por slug) + N (runs do card, tipicamente 5 a 15) | 0 |
| TTL | 0 | 1 exclusão por run (cota própria de 20 mil exclusões) |

A escrita em `runSession` não sobe a revisão do board nem toca no card, como o heartbeat hoje
(`firestore-read-budget`, item "Revisão do board"). Assim o board aberto não relê cards por causa do registro.

**Armazenamento:** 30 dias × 30 runs × ~370 KB no pior caso dá ~330 MB; o típico (dezenas de KB por run) fica em
poucas dezenas de MB. Abaixo de 1 GiB gratuito.

#### 2.5 Dados existentes

- Runs antigos sem `runnerName`: o mapper devolve `null`; a tela usa o id curto.
- Runs sem `runSession` (antigas, da nuvem, do executor `fake` no emulador, expiradas pelo TTL ou ainda sem lote):
  a rota responde 200 com `recorded: false` e a tela explica o motivo (seção 5).
- Nenhum backfill.

### 3. Contrato `@repo/sdk`

Tipos novos em `packages/sdk/src/types/board/run.ts`. `RunDTO` (`run.ts:16-38`) não muda, então nenhum consumidor
quebra (`rg RunDTO` lista `drafts`, `discoveries/.../accept` e `cards/[slug]/runs` POST).

```ts
export type RunSessionEventDTO = RunSessionEvent; // de @repo/kanban-contract

export type CardRunDTO = {
    id: string;
    stageKey: string;
    command: string;
    trigger: RunTrigger;
    attempt: number;              // 1 na primeira; +1 a cada run de trigger "retry" na mesma etapa
    executor: StageExecutorKind | null;
    status: RunStatus;
    outcome: StageOutcome | null;
    endReason: RunEndReason | null;
    runnerName: string | null;
    runnerShortId: string | null; // shortRunnerId(runnerId)
    queuedAt: string;
    startedAt: string | null;     // claimedAt ?? startedAt
    finishedAt: string | null;
    durationMs: number | null;    // finishedAt - startedAt; null enquanto não terminou
    turns: number | null;
};

export type RunSessionDTO = {
    runId: string;
    recorded: boolean;            // false: não existe documento de registro
    events: RunSessionEventDTO[];
    truncated: boolean;
    droppedCount: number;
    closed: boolean;              // o runner já mandou o finish
    expiresAt: string | null;
};
```

Actions novas em `BoardCardActions` (`packages/sdk/src/actions/boardCard/action.ts`), ao lado de `listEvents`
(`:141-155`), sem registrar action nova no `Client`:

```ts
async listRuns(boardId: string, slug: string): Promise<CardRunDTO[]>;                       // GET  .../cards/:slug/runs
async findRunSession(boardId: string, slug: string, runId: string): Promise<RunSessionDTO>; // GET  .../cards/:slug/runs/:runId/session
```

O contrato do runner também muda (`packages/kanban-contract/src/runner.ts`): `runnerHeartbeatSchema` e
`runnerFinishSchema` ganham `session` opcional, e `RunnerHeartbeatResult` ganha `sessionSeq?: number`. As duas pontas
continuam compatíveis com versões antigas (seção 4.2).

### 4. API (`apps/api`)

#### 4.1 Rotas

| Método e path | Guard | O que faz |
|---------------|-------|-----------|
| `POST /runner/runs/[runId]/heartbeat` (existente) | `requireRunnerApi` | aceita `{ turns, session? }`; grava turnos como hoje e, com `session`, junta os eventos no `runSession`; responde `{ active, sessionSeq? }` |
| `POST /runner/runs/[runId]/finish` (existente) | `requireRunnerApi` | aceita `session?`; grava os últimos eventos e `closedAt` na mesma transação do `finishRun`; finish repetido não grava nada (como hoje) |
| `GET /boards/[id]/cards/[slug]/runs` (novo `GET` no arquivo que já tem o `POST`) | `requireBoardApi("view")` | lista as runs do card |
| `GET /boards/[id]/cards/[slug]/runs/[runId]/session` (novo) | `requireBoardApi("view")` | devolve o registro da run |

O papel efetivo já é resolvido pelo `requireBoardApi` (`apps/api/app/(guards)/board.ts:25-53`), regra 13.

#### 4.2 Validação e compatibilidade

- `session` entra como `runnerSessionBatchSchema.optional().catch(undefined)`, o mesmo recurso que o `claim` usa para
  `health` (`runner.ts:189`). Um lote malformado vira `undefined` e o heartbeat segue respondendo `active`: o registro
  nunca derruba o stop do board.
- `runnerSessionBatchSchema`: `{ events: RunSessionEvent[] }` com 1 a `RUN_SESSION_BATCH_MAX` itens, `seq`
  estritamente crescente (`superRefine`), tamanhos máximos da tabela 2.4 e `at` em ISO (`z.iso.datetime()`).
- **Runner novo com API antiga:** o `z.object` da API antiga descarta `session` e não devolve `sessionSeq`; o runner
  trata a falta de `sessionSeq` como confirmação e não reenvia para sempre.
- **Runner antigo com API nova:** manda `{ turns }`, nada muda.
- A API reaplica `maskSessionSecrets` em `detail` e `text` antes de gravar, como defesa contra deriva entre a cópia
  do runner e o contrato.

#### 4.3 Persistência

- **Mapper** `apps/api/(shared)/mappers/run-session.mapper.ts`: `RUN_SESSION_TABLE = "runSession"`,
  `RunSessionRecord`, `toDTO` com `normalizeFirestoreInstant` nas datas e cada evento validado por
  `runSessionEventSchema.safeParse` (evento inválido some da leitura); `toPersistence` com whitelist; função
  `toRunSessionDTO(record | null, runId)`.
- **Repositório** `apps/api/(shared)/repositories/run-session.repository.ts`: `RunSessionRepository extends
  BaseRepository<RunSessionRecord>` com `super(db, RUN_SESSION_TABLE, runSessionMapper)`. Leitura por `findById`
  herdado. Exporta também `writeSessionInTransaction(transaction, db, input)`, usado pelo `runnerRepository` para
  gravar dentro da transação que já confere o dono do run (mesmo padrão de `bumpBoardInTransaction`).
- **`runnerRepository.recordTurns`** (`runner.repository.ts:566-600`) recebe `session?`. Na transação, lê o run e, se
  houver lote, lê `runSession/{runId}` antes de qualquer escrita (o Firestore exige todas as leituras antes das
  escritas). Regras:
  - run inexistente ou de outro runner: `RUNNER_RUN_MISMATCH` como hoje;
  - run ativa: grava `turns`/`lastHeartbeatAt` como hoje;
  - lote presente e `runnerFinishedAt === null` e sessão sem `closedAt`: junta com `appendSessionEvents` e grava,
    **mesmo com a run já inativa** (o agente chama `complete_stage` antes de a sessão terminar, e os últimos eventos
    chegam depois);
  - devolve `sessionSeq` = `lastSeq` gravado (ou o atual, quando nada entrou).
- **`runnerRepository.finishRun`** (`:602-650`) recebe `session?` em `write`. Lê o `runSession` junto do run e do
  runner; se `runnerFinishedAt === null`, junta os eventos (se houver) e grava `closedAt`. Sem documento e sem
  eventos, não cria nada.
- **`runRepository.listByCard(cardId)`** novo em `run.repository.ts`, no formato de `listActiveByBoard`.
- **`runAttempts`** e **`toCardRunDTO(run, attempt)`** montam o DTO; a duração usa `claimedAt ?? startedAt`.

#### 4.4 Erros

| `error.code` | Status | Quando |
|--------------|--------|--------|
| `CARD_NOT_FOUND` (existente) | 404 | `GET .../runs` com slug que não existe no board |
| `RUN_NOT_FOUND` (novo) | 404 | `GET .../session` com run inexistente, de outro board, de outro card, ou id que não é id válido (`isUsableDocumentId`) |
| `RUNNER_RUN_MISMATCH` (existente) | 403 | heartbeat e finish de run de outro runner, como hoje |
| `FIRESTORE_QUOTA_EXCEEDED` (existente) | 503 | já tratado por `withFirestoreQuota` nos dois guards |

`RUN_NOT_FOUND` precisa de entrada em `apiErrors`
(`packages/internationalization/translations/packages/shared/utils.ts`).

### 5. Front-end (`apps/app`)

- **Onde:** nova aba `runs` ("Execuções") no `CardActivity` de `CardDetailClient.tsx:395-519`, depois de Spec (ou de
  Artefatos, no card de rascunho). O `TabsContent` do Radix só monta a aba ativa, então a lista só é lida quando a
  pessoa abre a aba.
- **Prefetch RSC:** não. A aba é client e opcional; a página já faz prefetch só do card.
- **`queryKeys`** (`apps/app/shared/lib/queryKeys.ts:30-42`):
  `cardRuns: (id, slug) => [...cards(id), "runs", slug]` e
  `cardRunSession: (id, slug, runId) => [...cardRuns(id, slug), runId]`.
- **Hooks:**
  - `boards/(hooks)/useListCardRuns.tsx`: `fetchCardRuns` + `useListCardRuns`, `useAuthorizedQuery`,
    `enabled: Boolean(boardId && slug)`. Sem `refetchInterval` próprio.
  - `boards/(hooks)/useFindCardRunSessionById.tsx`: `findCardRunSessionById` + `useFindCardRunSessionById(boardId,
    slug, runId, run)`, `enabled: Boolean(boardId && slug && runId)`, `refetchInterval` de
    `runSessionRefetchInterval`, `refetchIntervalInBackground: false`.
- **Quando recarrega:**
  - a lista recarrega quando o card muda: `useRefetchEventsWhenCardChanges` (`CardDetailClient.tsx:377-389`) passa a
    invalidar também o prefixo `cardRuns`, o que leva junto os registros. O card muda no claim, em `post_update`,
    no `complete_stage` e no `finish` do runner (que grava a nota de duração na linha do tempo,
    `finish/route.ts:53-69`);
  - o registro aberto faz poll a cada `activeRunRefetchMs` (15 s, `hasActiveRun.ts:5`; exportar a constante já
    resolvida em `:24-27`) enquanto a run está `queued`/`running`, ou terminou há menos de 5 minutos e o registro
    ainda não está `closed`. Isso cobre os eventos finais, que chegam no `finish` depois do `complete_stage` e
    depois de o polling do card parar. Fora disso, nenhum poll.
- **Componentes novos em `boards/(components)/`:**
  - `CardRuns.tsx`: estados carregando (skeleton de 3 linhas), erro (`LoadErrorState` com
    `handleClientError(new FormattedError(error, locale))`), vazio e a lista em `Accordion type="single"
    collapsible`. Cada item: etapa (`stageColumnName(config, stageKey, dict) ?? stageKey`), "Tentativa N", status ou
    motivo do fim, runner, início (`useFormatDisplayDateTime`), duração e turnos. O item aberto monta
    `RunSessionLog`, então só a run aberta é lida.
  - `RunSessionLog.tsx`: eventos em lista, mais recentes embaixo como no terminal; ferramenta em `font-mono` com o
    nome e o detalhe; texto do agente com `whitespace-pre-wrap`; chamada de subagente recuada e com rótulo
    "subagente". **Tudo como texto do React**: nada de `SpecMarkdown`, `dangerouslySetInnerHTML` ou link
    automático. Aviso de truncado com a contagem. Estado vazio pelo motivo (abaixo).
  - `cardRunLabels.ts` (funções puras): `formatRunDuration(ms, copy)`, `runOutcomeLabel(run, copy)` (cobre os 12
    `RUN_END_REASONS` e os status vivos), `runRunnerLabel(run, copy)` e `runSessionEmptyReason(run, session, now)`:
    `cloud` → "execuções na nuvem não enviam registro"; `fake` ou `executor === null` → "esta execução não enviou
    registro"; run ativa local → "aguardando o primeiro lote do runner (a cada 30 s)"; terminou há mais de 30 dias →
    "o registro expirou"; demais → "nenhum registro para esta execução".
  - `runSessionRefetch.ts` (função pura): `runSessionRefetchInterval(run, session, now)`.
- **Formulários:** N/A.

### 6. i18n (pt-br)

Árvore nova em `packages/internationalization/translations/apps/app/pages/common/boards.ts`, dentro de
`cardDetail` (o bloco `tabs` está em `:887-892`):

```ts
tabs: { ..., runs: "Execuções" },
runs: {
    empty: "Nenhuma execução neste card ainda.",
    loadError: "Não deu para carregar as execuções.",
    attempt: "Tentativa {n}",
    runner: "Runner {name}",
    runnerUnknown: "Runner {id}",
    noRunner: "Sem runner",
    startedAt: "Início {date}",
    notStarted: "Não começou",
    duration: "{value}",
    turns: "{count} turnos",
    turnsOne: "1 turno",
    durationUnits: { seconds: "{s} s", minutes: "{m} min {s} s", hours: "{h} h {m} min" },
    status: { queued: "Na fila", running: "Rodando" },
    outcome: { success: "Concluída", failed: "Falhou", needs_input: "Parou com perguntas", needs_rework: "Pediu retrabalho" },
    endReason: {
        agent: "Fechada pelo agente", timeout: "Passou do prazo", dispatch_failed: "Não deu para disparar",
        stopped: "Parada no board", no_runner: "Nenhum runner pegou", no_credential: "Sem credencial",
        turn_limit: "Limite de turnos", runner_outdated: "Runner desatualizado",
        cloud_unauthorized: "Nuvem sem autorização", cloud_rate_limited: "Limite da nuvem",
        runner_lost: "Runner parou de responder", usage_limited: "Limite de uso do Claude",
    },
    session: {
        title: "Registro da sessão",
        loadError: "Não deu para carregar o registro.",
        subagent: "subagente",
        truncated: "Os {count} eventos mais antigos saíram do registro para caber no limite.",
        live: "Atualiza a cada 15 s enquanto a etapa roda.",
        empty: {
            cloud: "Execuções na nuvem não enviam registro da sessão.",
            notSent: "Esta execução não enviou registro da sessão.",
            waiting: "Aguardando o primeiro lote do runner, enviado a cada 30 s.",
            expired: "O registro desta execução expirou: ele fica guardado por 30 dias.",
            none: "Nenhum registro para esta execução.",
        },
    },
},
```

`apiErrors`: `RUN_NOT_FOUND: "Execução não encontrada neste card."`. Use a skill `/i18n-sync`. Os rótulos
definitivos ficam com o `/develop`, desde que nenhum texto apareça solto no JSX.

### 7. Autorização e segurança

- **Leitura:** `requireBoardApi("view")` nas duas rotas novas; o registro é conferido contra board e slug do contexto
  (404, sem vazar existência). Nenhum id do corpo é confiado.
- **Escrita:** só o runner dono do run (`requireRunnerApi` + `run.runnerId === runner.id` dentro da transação,
  `runner.repository.ts:578-580`). Depois do `finish` (`runnerFinishedAt`/`closedAt`), nada mais entra.
- **Segredos (regra 15):** o resumo passa por `maskSessionSecrets` no runner antes de sair da máquina e de novo na
  API. Padrões:
  - `kbl_…` (token do runner), `kbr_…` (token da run, `run-token-format.ts:1-10`);
  - GitHub: `gh[pousr]_` + 36 ou mais alfanuméricos, `github_pat_` + 22 ou mais;
  - Anthropic/OpenAI: `sk-` (inclui `sk-ant-`, `sk-proj-`) + 20 ou mais;
  - AWS: `AKIA`/`ASIA` + 16; Google: `AIza` + 35; Slack: `xox[abprs]-…`;
  - JWT (`eyJ….….…`), `Bearer <20+ caracteres>`;
  - bloco `-----BEGIN … PRIVATE KEY-----` (mascara dali até o fim do texto);
  - atribuições `password|passwd|secret|token|api[_-]?key|access[_-]?key|private[_-]?key` seguidas de `=` ou `:`
    e de um valor de 8 ou mais caracteres: mantém o nome e mascara o valor (cobre `FOO_TOKEN=…`, `?token=…`).
  - Substituição: `***`.
- **Ordem:** mascarar o texto inteiro **antes** de cortar. Cortar antes deixaria um prefixo de token mais curto que o
  mínimo do padrão, e ele passaria.
- **Caminho da pasta do usuário:** o runner aplica `redactHome` (`report.ts:72-74`) em `detail` e `text`, pelo mesmo
  motivo do relatório: o card é lido por todo membro do board.
- **Conteúdo não confiável:** o agente leu arquivos e a spec, que são dados. A tela renderiza como texto puro.
- **Firestore rules:** a negação padrão cobre a coleção nova (`firestore.rules`); nada muda.
- **Rate limit:** sem mudança; o heartbeat continua a cada 30 s.

### 8. Testes (Vitest)

Todos no nível mais barato que prova o comportamento.

| Nível | Arquivo | O que prova |
|-------|---------|-------------|
| Unit (contrato) | `packages/kanban-contract/__tests__/sessionLog.test.ts` | `maskSessionSecrets` para cada padrão da seção 7 (tokens montados em tempo de execução, ver nota), texto sem segredo intacto, mascarar antes de cortar; `appendSessionEvents`: só entra `seq > lastSeq`, reenvio idêntico não duplica, lacuna soma em `droppedCount`, teto de eventos e de bytes descarta os mais antigos e marca `truncated`; `runnerSessionBatchSchema` recusa `seq` fora de ordem, lote vazio e acima de 100, texto acima do teto; `runAttempts` (primeira = 1, `retry` soma, outro trigger recomeça, etapas separadas); `runSessionExpiresAt` |
| Unit (contrato) | `packages/kanban-contract/__tests__/runner.test.ts` | heartbeat/finish com `session` malformado viram `session: undefined` sem recusar `turns` |
| Unit (runner) | `apps/runner/__tests__/sessionLog.test.ts` | `createSessionLog` lê linhas reais de `stream-json`: `tool_use` do agente principal e de subagente (`subagent: true`), texto só do principal, `tool_result` ignorado, linha não JSON ignorada, `redactHome`, corte nos tetos, `pending`/`ack`/`tail`, buffer de 600 descarta os mais antigos |
| Unit (runner) | `apps/runner/__tests__/runnerConstants.test.ts` (estender) | cópia da máscara e dos tetos igual ao contrato: mesma saída de `maskSecrets` e `maskSessionSecrets` numa tabela de entradas; constantes iguais |
| Unit (runner) | `apps/runner/__tests__/api.test.ts` e `runJob.test.ts` (estender) | heartbeat manda `session` só com eventos pendentes; `sessionSeq` confirma; resposta sem `sessionSeq` também confirma; `finish` leva a cauda; falha de heartbeat mantém os eventos para o próximo |
| Rota (API, `vi.mock` do repositório e do guard) | `apps/api/__tests__/runnerRoutes.test.ts` (estender) | heartbeat repassa `session` e devolve `sessionSeq`; lote malformado não quebra o heartbeat; finish repassa `session` |
| Rota (API) | `apps/api/__tests__/cardRunsRoutes.test.ts` (novo) | `GET .../runs`: ordem, `attempt`, `durationMs`, `runnerName`/id curto, 404 `CARD_NOT_FOUND`; `GET .../session`: registro do board, 404 `RUN_NOT_FOUND` para outro board, outro slug, id inválido; run sem registro → `recorded: false`; papel viewer passa (guard mockado com `view`) |
| Mapper (API) | `apps/api/__tests__/runSessionMapper.test.ts` (novo) e `runMapper.test.ts` (estender) | `Timestamp` → ISO, evento inválido descartado na leitura, `runnerName` ausente → `null` |
| Transação real (emulador) | `apps/api/__tests__/runSession.emulator.test.ts` (novo) | `recordTurns` e `finishRun` com lote gravam o `runSession` dentro da transação, dois heartbeats concorrentes com eventos sobrepostos não duplicam, nada entra depois do `finish`, `expiresAt` grava como `Timestamp`. Prova o que o mock não prova: a regra do Firestore de ler tudo antes de escrever na transação e a contenção real entre duas transações |
| Hook (app) | `apps/app/__tests__/cardRuns.test.tsx` (novo) | `useListCardRuns` e `useFindCardRunSessionById` com `enabled` coerente; `runSessionRefetchInterval` (ativa → 15 s; terminada e não fechada há < 5 min → 15 s; fechada ou antiga → `false`) |
| Componente (app) | mesmo arquivo | `RunSessionLog` renderiza `<script>` e markdown como texto literal; aviso de truncado; cada motivo de vazio; `CardRuns` nos estados carregando, erro e vazio |
| Unit (app) | `apps/app/__tests__/cardRunLabels.test.ts` (novo) | `formatRunDuration` (0, 59 s, 61 s, 1 h), rótulo para cada `RUN_END_REASONS` (o teste percorre a lista do contrato, então um motivo novo sem rótulo reprova) |

**Nota sobre tokens de teste:** literais como `ghp_` + 36 caracteres podem acionar o secret scanning e a proteção de
push do GitHub. Testes e o agente de teste montam os tokens em tempo de execução
(`"gh" + "p_" + "A".repeat(36)`).

### 9. O que o `/test` vai percorrer

Pilha local: `pnpm emulators` + `pnpm seed` + `pnpm dev`, e um runner local com o agente de teste, como em
`docs/SETUP.md:575-589`. O agente de teste (`apps/runner/scripts/stub-agent.mjs:77-94`) hoje emite `tool_use` sem
`input` e sem texto; o `/develop` acrescenta `STUB_SESSION=1`, que passa a emitir em cada turno um bloco de texto,
um `Bash` com `description`, uma chamada de subagente (`parent_tool_use_id`) e, num dos textos, um token `kbr_`, um
`ghp_` e uma linha `API_KEY=…` montados em tempo de execução.

| Fluxo | Como produzir | Esperado |
|-------|---------------|----------|
| F1. Run ativa ao vivo | `STUB_SESSION=1 STUB_HANG=1 STUB_TURNS=3`, arrastar o card para uma etapa, abrir a aba Execuções e a run | linha "Rodando" com runner e início; registro aparece em até ~45 s (30 s do heartbeat + 15 s do poll) e cresce sem recarregar a página |
| F2. Máscara | mesmo F1 | os três segredos aparecem como `***`; nenhum `kbr_`/`ghp_` no texto da tela nem no documento `runSession` (ler pelo emulador) |
| F3. Fim e cauda | parar a run no board (ou `STUB_HANG` desligado) | a linha passa a mostrar motivo do fim, duração e turnos; o último evento do registro aparece depois do fim, sem recarregar |
| F4. Novas tentativas | `STUB_OUTCOME=failed`, deixar o board tentar de novo | três linhas da mesma etapa, "Tentativa 1/2/3", mais recente em cima |
| F5. Vazio | card que nunca rodou | estado vazio da lista |
| F6. Sem registro | run do executor `fake` (emulador sem runner) | "Esta execução não enviou registro da sessão." |
| F7. Texto como texto | `STUB_SESSION` com um texto contendo `<b>x</b>` e `**y**` | aparece literal |
| F8. Truncado | `STUB_TURNS` alto o bastante para passar de 600 eventos | aviso com a contagem; o último evento está presente |
| F9. Papel | membro viewer do board | vê a aba e o registro |

Combinações: claro, escuro e mobile (390 px) em F1, F3 e F7. Não dá para observar localmente: a política de TTL
apagando o documento depois de 30 dias (o emulador não aplica TTL), então esse item vira 🔒 e pendência em
`docs/PRE-PRODUCTION.md`.

### 9.1 Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **Aba Execuções lista as runs do card**
  O detalhe do card mostra a aba "Execuções" ao lado de Linha do tempo e Spec (ou Artefatos, no rascunho). Ela
  lista uma linha por run do card, da mais recente para a mais antiga, com etapa, tentativa, runner, início, duração,
  turnos e status ou motivo do fim. Card sem runs mostra o estado vazio; falha de leitura mostra o erro traduzido,
  com o resto da página funcionando.

- [ ] **Tentativa, duração e runner corretos**
  A primeira run de uma etapa é "Tentativa 1", e cada run disparada como nova tentativa automática (`retry`) soma
  um; uma run disparada de outro jeito recomeça em 1. A duração vai do claim (ou do início, sem claim) até o fim, e
  fica vazia enquanto a run está na fila ou rodando. Runs gravadas antes desta mudança, sem nome de runner, mostram o
  id curto do runner; runs sem runner mostram "Sem runner".

- [ ] **Registro da sessão ao abrir uma run**
  Abrir uma run local mostra as ferramentas chamadas (nome e um trecho do argumento) e as mensagens do agente
  principal, na ordem em que aconteceram. Chamadas de subagente aparecem marcadas como "subagente"; o texto dos
  subagentes e os resultados de ferramenta (`tool_result`) não aparecem. Só a run aberta é lida.

- [ ] **Atualização enquanto a run roda**
  Com a run em andamento e o registro aberto, novos eventos aparecem sem recarregar, em no máximo cerca de 45 s
  (heartbeat de 30 s mais poll de 15 s). Depois que a run termina e o runner manda o fim, o poll para; os eventos
  enviados no fim aparecem mesmo que cheguem depois do `complete_stage`. Com a aba fechada ou a janela em segundo
  plano, nenhuma leitura extra acontece.

- [ ] **Segredos mascarados antes de sair da máquina**
  Tokens `kbl_`/`kbr_`, tokens do GitHub, chaves `sk-`, chaves AWS e Google, JWT, `Bearer` e valores de
  `password`/`token`/`api_key` em atribuições aparecem como `***` no registro gravado e na tela. A máscara roda no
  runner antes do envio e de novo na API. O caminho da pasta do usuário aparece como `~`. Um token cortado no
  meio pelo limite de tamanho não escapa, porque a máscara roda antes do corte.

- [ ] **Teto de tamanho**
  Uma run guarda no máximo 600 eventos e 700 KB; textos param em 500 caracteres e detalhes em 200. Ao passar do
  teto, os eventos mais antigos saem, o registro mostra quantos saíram, e o último evento antes do fim continua lá.

- [ ] **Reenvio não duplica**
  Se um heartbeat falhar ou chegar duas vezes, os mesmos eventos não aparecem repetidos: a API aceita só eventos com
  número de sequência maior que o último gravado. Depois do fim da run no runner, nenhum evento novo entra.

- [ ] **Heartbeat continua confiável**
  Um lote malformado ou grande demais é descartado sem recusar o heartbeat: o runner continua recebendo `active` e
  "Parar" no board continua encerrando a sessão. Um runner antigo, sem registro, segue funcionando; um runner novo
  falando com uma API antiga não fica reenviando o mesmo lote.

- [ ] **Run sem registro explica o motivo**
  Run da nuvem diz que execuções na nuvem não enviam registro; run do executor de teste ou antiga diz que não houve
  registro; run local ativa sem lote ainda diz que está aguardando o primeiro lote; run terminada há mais de 30 dias
  diz que o registro expirou. Nenhum desses casos mostra erro.

- [ ] **Autorização e escopo**
  Qualquer papel efetivo no board, viewer incluso, vê a aba e o registro. Pedir o registro de uma run de outro board
  ou de outro card, trocando o `runId` na URL da API, responde 404 `RUN_NOT_FOUND` com o texto traduzido, sem revelar
  que a run existe; slug inexistente responde 404 `CARD_NOT_FOUND`. Sem sessão, a API responde como as demais rotas
  de board.

- [ ] **Conteúdo renderizado como texto**
  HTML, markdown e links no texto do agente ou no argumento de uma ferramenta aparecem literais, sem formatação e
  sem link clicável. Nada do registro passa por renderizador de markdown.

- [ ] **Retenção de 30 dias**
  Cada registro grava `expiresAt` 30 dias depois de criado, e o `firestore.indexes.json` declara a política de TTL em
  `runSession.expiresAt`. A lista de runs não expira. O emulador não aplica TTL, então a exclusão em produção fica
  como pendência no `docs/PRE-PRODUCTION.md`.

- [ ] **Sem custo e sem efeito no polling do board**
  Nenhuma tela mostra custo. Gravar o registro não muda a revisão do board nem o card, então o board aberto não relê
  cards por causa dele.

- [ ] **Tema e responsivo**
  A aba, a lista e o registro ficam legíveis em claro, escuro e mobile (390 px): linhas longas de comando quebram sem
  rolagem horizontal da página, e o acordeão abre e fecha pelo teclado.

---

## Etapa 2: blueprint técnico

### 10.1 Contrato (`packages/kanban-contract/src/sessionLog.ts`, novo, exportado no `index.ts`)

```ts
import { z } from "zod";
import type { RunTrigger } from "./run";

export const RUN_SESSION_RETENTION_DAYS = 30;
export const RUN_SESSION_MAX_EVENTS = 600;
export const RUN_SESSION_MAX_BYTES = 700_000;
export const RUN_SESSION_BATCH_MAX = 100;
export const RUN_SESSION_TEXT_MAX = 500;
export const RUN_SESSION_TOOL_DETAIL_MAX = 200;
export const RUN_SESSION_TOOL_NAME_MAX = 100;
export const SECRET_MASK = "***";

const base = { seq: z.number().int().min(1), at: z.iso.datetime() };
export const runSessionEventSchema = z.discriminatedUnion("kind", [
    z.object({ ...base, kind: z.literal("tool"), name: z.string().min(1).max(RUN_SESSION_TOOL_NAME_MAX),
               detail: z.string().max(RUN_SESSION_TOOL_DETAIL_MAX), subagent: z.boolean() }),
    z.object({ ...base, kind: z.literal("text"), text: z.string().min(1).max(RUN_SESSION_TEXT_MAX) }),
]);
export type RunSessionEvent = z.infer<typeof runSessionEventSchema>;

export const runnerSessionBatchSchema = z.object({
    events: z.array(runSessionEventSchema).min(1).max(RUN_SESSION_BATCH_MAX),
}).superRefine(/* seq estritamente crescente */);
export type RunnerSessionBatch = z.infer<typeof runnerSessionBatchSchema>;

export function maskSessionSecrets(text: string): string;
export function runSessionExpiresAt(createdAt: Date): Date;

export type StoredSession = { events: RunSessionEvent[]; lastSeq: number; droppedCount: number };
export function appendSessionEvents(stored: StoredSession, incoming: RunSessionEvent[]):
    StoredSession & { truncated: boolean; appended: number };

export function runAttempts(
    runs: { id: string; stageKey: string; trigger: RunTrigger; queuedAt: string }[]
): Map<string, number>;
```

`runner.ts` (pseudo-diff):

```diff
 export const runnerHeartbeatSchema = z.object({
     turns: z.number().int().min(0),
+    session: runnerSessionBatchSchema.optional().catch(undefined),
 });
 export const runnerFinishSchema = z.object({
     turns: z.number().int().min(0),
     durationMs: z.number().int().min(0),
     exit: z.enum(RUNNER_EXITS),
     sessionId: z.string().regex(SESSION_ID).optional(),
+    session: runnerSessionBatchSchema.optional().catch(undefined),
 });
-export type RunnerHeartbeatResult = { active: boolean };
+/** `sessionSeq`: the last session event the board kept; an API without it ignored the batch. */
+export type RunnerHeartbeatResult = { active: boolean; sessionSeq?: number };
```

Atenção: com `.catch`, o tipo de entrada (`z.input`) aceita qualquer coisa em `session`; o runner tipa o corpo que
envia com `RunnerSessionBatch`.

### 10.2 SDK

Tipos da seção 3 em `packages/sdk/src/types/board/run.ts`; actions em `boardCard/action.ts`:

```ts
async listRuns(boardId: string, slug: string): Promise<CardRunDTO[]> {
    const { data } = await this.client.request<Response<CardRunDTO[]>>({
        url: `${cardPath(boardId, slug)}/runs`, method: "GET",
    });
    return data.data;
}

async findRunSession(boardId: string, slug: string, runId: string): Promise<RunSessionDTO> {
    const { data } = await this.client.request<Response<RunSessionDTO>>({
        url: `${cardPath(boardId, slug)}/runs/${encodeURIComponent(runId)}/session`, method: "GET",
    });
    return data.data;
}
```

### 10.3 API

**Heartbeat** (`apps/api/app/(routes)/runner/runs/[runId]/heartbeat/route.ts`):

```diff
     const checked = await runnerRepository.recordTurns(
         ctx.runner,
         ctx.params.runId,
         parsed.value.turns,
-        ctx.now
+        ctx.now,
+        parsed.value.session
     );
 ...
-    const data: RunnerHeartbeatResult = { active: checked.run.active };
+    const data: RunnerHeartbeatResult = {
+        active: checked.run.active,
+        ...(checked.sessionSeq === null ? {} : { sessionSeq: checked.sessionSeq }),
+    };
```

**Finish:** `finishRun(ctx.runner, runId, { turns, session: parsed.value.session }, ctx.now)`.

**`recordTurns` (esqueleto):**

```ts
return await this.db.runTransaction(async (transaction) => {
    const run = this.toRun(await transaction.get(ref));
    if (run === null || run.runnerId !== runner.id) return { ok: false, code: "RUNNER_RUN_MISMATCH" };
    const sessionRef = session && run.runnerFinishedAt === null ? runSessionRef(this.db, runId) : null;
    const storedSession = sessionRef ? await transaction.get(sessionRef) : null; // leituras antes das escritas
    if (run.active) transaction.update(ref, { turns, lastHeartbeatAt: now, updatedAt: now });
    const sessionSeq = sessionRef
        ? writeSessionInTransaction(transaction, sessionRef, { run, stored: storedSession, events: session.events, now })
        : null;
    return { ok: true, run: { ...run, turns }, sessionSeq };
});
```

`writeSessionInTransaction` reaplica `maskSessionSecrets`, chama `appendSessionEvents`, faz `transaction.set` com
`runId`, `boardId`, `cardId`, `slug`, `stageKey`, `events`, `lastSeq`, `droppedCount`, `truncated`, `updatedAt` e, na
criação, `createdAt`, `expiresAt = runSessionExpiresAt(now)`, `closedAt: null`, `deletedAt: null`. Sessão com
`closedAt` não recebe mais nada. No `finishRun`, a mesma função recebe `close: true` e grava `closedAt`.

**Claim** (`runner.repository.ts:400-406`):

```diff
 transaction.update(this.runRef(run.id), {
     runnerId: stored.id,
+    runnerName: stored.name,
     claimedAt: now,
```

**`GET /boards/[id]/cards/[slug]/runs`** (no `runs/route.ts` existente):

```ts
export const GET = requireBoardApi<CardRouteParams>("view", async (_req, ctx) => {
    const card = await cardRepository.findBySlug(ctx.board.id, ctx.params.slug);
    if (!card) return errorResponse("CARD_NOT_FOUND", HTTP_STATUS.NOT_FOUND);
    const runs = (await runRepository.listByCard(card.id))
        .filter((run) => run.boardId === ctx.board.id);
    const attempts = runAttempts(runs);
    return Response.json({
        data: runs
            .sort(byQueuedAtDesc)
            .slice(0, CARD_RUN_LIST_MAX)
            .map((run) => toCardRunDTO(run, attempts.get(run.id) ?? 1)),
    });
});
```

**`GET /boards/[id]/cards/[slug]/runs/[runId]/session`** (novo arquivo):

```ts
type RunRouteParams = { id: string; slug: string; runId: string };

export const GET = requireBoardApi<RunRouteParams>("view", async (_req, ctx) => {
    const { runId, slug } = ctx.params;
    if (!isUsableDocumentId(runId)) return notFound();
    const session = await runSessionRepository.findById(runId);
    if (session) {
        return session.boardId === ctx.board.id && session.slug === slug
            ? Response.json({ data: toRunSessionDTO(session, runId) })
            : notFound();
    }
    const run = await runRepository.findById(runId);
    if (!run || run.boardId !== ctx.board.id || run.slug !== slug) return notFound();
    return Response.json({ data: toRunSessionDTO(null, runId) });
});
// notFound = () => Response.json({ error: { code: "RUN_NOT_FOUND" } }, { status: HTTP_STATUS.NOT_FOUND })
```

`runRepository.findById` vem do `BaseRepository` com o `runMapper` (`run.repository.ts:214`); o filtro de
`deletedAt` fica na rota, como em `liveRow` (`runner.repository.ts:69-75`).

**Exemplos:**

```json
// POST /runner/runs/r9Xa/heartbeat
{ "turns": 12, "session": { "events": [
  { "seq": 41, "at": "2026-12-03T13:20:05.120Z", "kind": "tool", "name": "Bash", "detail": "Rodar os testes da api", "subagent": false },
  { "seq": 42, "at": "2026-12-03T13:20:31.004Z", "kind": "text", "text": "Os testes passaram; sigo para o app." }
] } }
// 200
{ "data": { "active": true, "sessionSeq": 42 } }

// GET /boards/b1/cards/run-session-log/runs
{ "data": [ { "id": "r9Xa", "stageKey": "develop", "command": "/develop", "trigger": "retry", "attempt": 2,
  "executor": "local", "status": "finished", "outcome": "failed", "endReason": "turn_limit",
  "runnerName": "macbook", "runnerShortId": "aB12cD", "queuedAt": "2026-12-03T13:00:00.000Z",
  "startedAt": "2026-12-03T13:00:41.000Z", "finishedAt": "2026-12-03T13:44:10.000Z",
  "durationMs": 2609000, "turns": 151 } ] }

// GET /boards/b1/cards/run-session-log/runs/r9Xa/session
{ "data": { "runId": "r9Xa", "recorded": true, "events": [ … ], "truncated": false, "droppedCount": 0,
  "closed": true, "expiresAt": "2027-01-02T13:00:41.000Z" } }
```

**Forma do documento no Firestore:**

```json
runSession/r9Xa = {
  "runId": "r9Xa", "boardId": "b1", "cardId": "c7", "slug": "run-session-log", "stageKey": "develop",
  "events": [ { "seq": 1, "at": "…", "kind": "tool", "name": "mcp__kanban__get_card", "detail": "", "subagent": false } ],
  "lastSeq": 1, "droppedCount": 0, "truncated": false, "closedAt": null,
  "createdAt": Timestamp, "updatedAt": Timestamp, "expiresAt": Timestamp, "deletedAt": null
}
```

**`firestore.indexes.json`** (em `fieldOverrides`):

```json
{ "collectionGroup": "runSession", "fieldPath": "expiresAt", "ttl": true, "indexes": [] }
```

`"indexes": []` também desliga a indexação automática do campo; a do array `events` pode ser desligada da mesma
forma se o `/develop` quiser economizar entradas de índice (`{ "collectionGroup": "runSession", "fieldPath":
"events", "indexes": [] }`), já que ninguém consulta por ele. Recomendado, porque cada evento do array geraria
entradas de índice sem uso.

### 10.4 Runner

Arquivos:

- `apps/runner/src/secret-mask.ts` (novo): `maskSecrets(text)`, cópia de `maskSessionSecrets` (o CLI não importa o
  contrato em tempo de execução, `config.ts:41-47`). Também as cópias dos tetos.
- `apps/runner/src/activity.ts`: exportar `toolDetail` e `clip`, sem mudar comportamento.
- `apps/runner/src/session-log.ts` (novo):

```ts
export type SessionLog = {
    observe(line: string, now?: Date): void;   // chamada no onLine
    pending(): RunnerSessionBatch | null;       // os mais antigos pendentes, até 100
    tail(): RunnerSessionBatch | null;          // os mais recentes pendentes, até 100 (para o finish)
    ack(seq: number | undefined, sent: RunnerSessionBatch): void; // undefined: API antiga, confirma o que foi enviado
};
export function createSessionLog(input: { worktreeDir: string; home?: string }): SessionLog;
```

  Para cada linha `assistant`: cada `tool_use` vira `kind: "tool"` (`subagent = parent_tool_use_id != null`,
  `detail = clip(maskSecrets(redactHome(toolDetail(...))), 200)`); cada bloco `text` do agente principal vira
  `kind: "text"` (`clip(maskSecrets(redactHome(text)), 500)`). Linhas `user` (`tool_result`), `system` e `result`
  não geram evento. Buffer de pendentes com no máximo 600, descartando os mais antigos. Mensagens repetidas com o
  mesmo `message.id` (o CLI divide uma mensagem por bloco, `turns.ts:112-115`) não duplicam blocos, porque cada linha
  traz blocos diferentes.

- `apps/runner/src/api.ts`:

```diff
-    heartbeat(runId: string, turns: number): Promise<RunnerHeartbeatResult>;
+    heartbeat(runId: string, turns: number, session?: RunnerSessionBatch | null): Promise<RunnerHeartbeatResult>;
 ...
-        { turns }
+        session ? { turns, session } : { turns }
```

- `apps/runner/src/run-job.ts`:
  - `runJob` cria `const sessionLog = createSessionLog({ worktreeDir: dirs.worktreeDir })` e passa a `runSession`;
  - em `onLine` (`:430-434`), além do `activity.describe`, chama `sessionLog.observe(line)`;
  - no `heartbeat` (`:408-427`): `const batch = sessionLog.pending(); const answer = await
    ctx.api.heartbeat(job.runId, current, batch); if (batch) sessionLog.ack(answer.sessionSeq, batch);`. Em erro, nada
    é confirmado e o lote volta no próximo heartbeat;
  - no `finish` (`:599-608`): `...(tail === null ? {} : { session: tail })` com `const tail = sessionLog.tail()`.
- `apps/runner/src/supervisor.ts`: sem mudança. O gancho `onLine` já existe.
- `apps/runner/scripts/stub-agent.mjs`: `STUB_SESSION=1` como descrito na seção 9, com os tokens montados em tempo de
  execução e o comentário de uso no cabeçalho (`:13-15`) atualizado.

### 10.5 App: árvore de arquivos

```
apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/
  (hooks)/useListCardRuns.tsx                 novo
  (hooks)/useFindCardRunSessionById.tsx       novo
  (components)/CardRuns.tsx                   novo
  (components)/RunSessionLog.tsx              novo
  (components)/cardRunLabels.ts               novo
  (components)/runSessionRefetch.ts           novo
  (components)/hasActiveRun.ts                exportar activeRunRefetchMs
  (pages)/[id]/cards/[slug]/CardDetailClient.tsx   aba runs + invalidação de cardRuns
apps/app/shared/lib/queryKeys.ts              cardRuns, cardRunSession
```

`CardDetailClient.tsx` (pseudo-diff):

```diff
     queryClient.invalidateQueries({
         queryKey: queryKeys.boards.cardEvents(boardId, card.slug),
     });
+    queryClient.invalidateQueries({
+        queryKey: queryKeys.boards.cardRuns(boardId, card.slug),
+    });
 ...
                     )}
+                    <TabsTrigger className="flex-none" value="runs">
+                        {detailCopy.tabs.runs}
+                    </TabsTrigger>
                 </TabsList>
 ...
+                <TabsContent className="pt-5" value="runs">
+                    <CardRuns board={board} boardsDictionary={boardsDictionary} card={card} />
+                </TabsContent>
```

### 10.6 Docs

- `docs/board/CONTRACT.md:194-195`: heartbeat `{ turns, session? }` → `{ active, sessionSeq? }`; finish com
  `session?`; um parágrafo sobre o registro (o que entra, máscara, teto, retenção).
- `docs/board/ARCHITECTURE.md:111`: `runnerName` no `run`; linha nova para a coleção `runSession`.
- `docs/PRE-PRODUCTION.md` §10 (`:217-240`): política de TTL em `runSession.expiresAt` ativa no console, pelo mesmo
  deploy de `firestore:indexes`; sem ela, os registros passam dos 30 dias e só o armazenamento cresce.
- `docs/SETUP.md:582-585`: `STUB_SESSION` na lista de variáveis do agente de teste.

### 10.7 Ordem de implementação e de commits

1. `feat(kanban-contract): add the run session event, limits and secret mask` (com `sessionLog.test.ts` e o teste
   dos schemas do runner).
2. `feat(sdk): list card runs and read a run session`.
3. `feat(api): keep the run session sent with the runner heartbeat and finish` (mapper, repositório, `recordTurns`,
   `finishRun`, `runnerName` no claim, `firestore.indexes.json`, testes de rota e o de emulador).
4. `feat(api): list a card's runs and read a run session` (duas rotas `GET`, `listByCard`, `toCardRunDTO`, testes).
5. `feat(runner): send a masked summary of the session with the heartbeat` (`secret-mask.ts`, `session-log.ts`,
   `api.ts`, `run-job.ts`, `activity.ts`, testes).
6. `test(runner): emit text, tool input and secrets from the stub agent` (`stub-agent.mjs`).
7. `feat(app): show the card's runs and the session log` (hooks, componentes, `queryKeys`, `CardDetailClient.tsx`,
   testes).
8. `feat(internationalization): add the runs tab copy and RUN_NOT_FOUND`.
9. `docs: describe the run session log in the contract, architecture and pre-production`.
10. `docs(features): run-session-log`.

### 10.8 Env e configuração

Nenhuma env nova. Em produção: `firebase deploy --only firestore:indexes` publica a política de TTL (pendência no
`PRE-PRODUCTION.md`). Um repositório importado não precisa mudar nada; o runner precisa ser atualizado
(`pnpm --filter runner install-bin`) para mandar o registro, e até lá a aba lista as runs sem registro.

### 10.9 Rollback

Reverter os commits. Documentos em `runSession` ficam órfãos, sem leitor, e o TTL os apaga em até 30 dias. O campo
`runnerName` no `run` fica sem leitor e não atrapalha.

### 10.10 Riscos

- **Card com muitas runs:** a lista lê todas as runs do card. Se passar de algumas centenas, trocar por consulta
  com índice composto `cardId + queuedAt desc` e `limit`.
- **Máscara não é garantia:** um segredo fora dos padrões passa. O corte deixa `tool_result` de fora, que é onde
  aparece conteúdo de arquivo; o detalhe de `Bash` prefere `description` a `command` (`activity.ts:51-52`), o que
  reduz o risco. Padrões novos entram no contrato e na cópia do runner, com o teste de paridade acusando deriva.
- **Payload do poll:** o registro inteiro volta a cada 15 s. No pior caso são ~370 KB por resposta; no típico,
  dezenas de KB. Se pesar no celular, o próximo passo é `?after=<seq>`, sem mudança de modelo.
- **Contenção:** heartbeat e finish disputam o mesmo documento só no fim da run; a transação repete, e a junção por
  `seq` torna a repetição inofensiva.

---

## 11. Decisões tomadas sem você

| # | Decisão | Regra |
|---|---------|-------|
| 1 | Registro numa coleção própria, `runSession/{runId}`, um documento por run com array de eventos e teto. Um poll da tela custa 1 leitura e o `run`, lido em várias transações do orquestrador, não cresce. | least_impact |
| 2 | Lote enviado no próprio heartbeat (e a cauda no `finish`), sem rota irmã: evita 2 leituras de guard por lote e segue a spec ("em lotes junto do heartbeat"). | spec |
| 3 | Idempotência por `seq` crescente por run: a API só acrescenta `seq > lastSeq` e devolve `sessionSeq`; o runner só descarta o que foi confirmado. Resposta sem `sessionSeq` (API antiga) também confirma. | least_impact |
| 4 | Teto de 600 eventos e 700 KB por run; ao passar, saem os mais antigos, com `truncated` e `droppedCount`. Guardar a cauda atende o sinal de pronto da spec (a última ferramenta antes de parar). | spec |
| 5 | Cortes: texto 500, detalhe 200, nome de ferramenta 100, lote de 100 eventos. | least_impact |
| 6 | Máscara canônica no contrato, cópia no runner (que não importa o contrato em tempo de execução) com teste de paridade, e a API reaplica a máscara antes de gravar. A máscara roda antes do corte. | repo_pattern |
| 7 | Subagentes: só as chamadas de ferramenta, marcadas como subagente, sem o texto deles (recomendação da spec). | spec |
| 8 | Negações de permissão e erros de ferramenta ficam fora: não estão no corte e o segundo vem de `tool_result`. | spec |
| 9 | Tentativa calculada na API a partir das runs do card (`retry` soma, outro trigger recomeça), sem campo novo no `run`. | least_impact |
| 10 | Duração = fim − (claim ou início); o `durationMs` do `finish` segue sem ser gravado. | least_impact |
| 11 | `runnerName` gravado no `run` dentro da escrita do claim que já existe; runs antigas mostram o id curto. | least_impact |
| 12 | Lista sem índice novo: igualdade em `cardId`, ordenação em memória e teto de 50 na resposta. | repo_pattern |
| 13 | A rota do registro lê só o documento de sessão (que guarda `boardId` e `slug`) e lê o `run` apenas quando não há registro. | least_impact |
| 14 | "Execuções" vira a terceira aba do detalhe do card, como no desenho em `docs/design/screens/CardDetail.dc.html`. | repo_pattern |
| 15 | Registro renderizado como texto puro, sem markdown, inclusive o texto do agente. | spec |
| 16 | Poll do registro a 15 s só com a run viva ou nos 5 min após o fim enquanto o runner não fechou o registro; a lista recarrega quando o card muda. | spec |
| 17 | TTL declarado em `fieldOverrides` do `firestore.indexes.json` e pendência no `PRE-PRODUCTION.md`, como as quatro políticas existentes. | repo_pattern |
| 18 | Runs da nuvem aparecem na lista (o dado já existe no `run`), com o aviso de que não enviam registro. | least_impact |
| 19 | Agente de teste ganha `STUB_SESSION=1`; tokens de teste montados em tempo de execução para não acionar o secret scanning do GitHub. | least_impact |
| 20 | Gravar o registro não sobe a revisão do board nem toca no card. | repo_pattern |

## 12. Perguntas em aberto

Nenhuma. O corte, a retenção, o tratamento de subagentes e o que fica de fora vieram da spec; o nome visível da aba
vem do desenho; os demais pontos são técnicos e estão na seção 11.

## 13. Referências não lidas

Nenhuma. As três referências externas da spec foram coletadas por ela em 2026-12-01 e não mudam o "como".
