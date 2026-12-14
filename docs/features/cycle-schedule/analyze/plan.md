# Plano: agenda de ciclos

Spec: [`specs/features/cycle-schedule.md`](../../../../specs/features/cycle-schedule.md) (aprovada no board; o corte
de MVP dela não é rediscutido aqui). Análise feita em modo board, sem perguntas interativas: as decisões técnicas
estão na seção 12, com a regra usada em cada uma.

## 1. Contexto

Hoje um ciclo só começa quando alguém abre Novo ciclo e escolhe as specs
(`apps/api/app/(routes)/boards/[id]/cycles/route.ts:15`). Para o backlog andar à noite, o board precisa criar o
ciclo sozinho, em dias e horário escolhidos, com as primeiras specs de Tarefas.

**Objetivo:** um board com agenda às 22:00 e 3 specs por ciclo amanhece com as PRs em rascunho e o relatório do
ciclo, sem ninguém ter clicado em nada.

**Corte de MVP (da spec):**

1. Na Configuração do board, ligar a agenda e escolher horário, dias da semana e quantas specs por ciclo.
2. No horário, o board cria um ciclo com as primeiras specs de Tarefas e as opções de ciclo da agenda.
3. Com um ciclo rodando, o agendado entra na fila e espera.
4. O ciclo roda com a credencial de quem ligou a agenda. Sem credencial válida, não começa e o board avisa.
5. Os limites de cards por coluna valem para o ciclo agendado.

**Fora do corte (da spec):** mais de um horário por dia; agenda por coluna.

**Fora do corte (desta análise):**

- A linha "Ciclo noturno às 22:00" em Meus boards (aparece no desenho, não está no checklist da spec). O dado
  vai estar no `BoardDTO`, então é um acréscimo de uma linha depois.
- Usar as opções da agenda como padrão do formulário Novo ciclo. O desenho põe "Como todo ciclo roda" na mesma
  seção, mas a spec só pede o ciclo agendado.
- Rodar o `tick` de todos os boards pela rota de relógio (prazos de execução à noite). A rota nasce pronta para
  isso, mas o corte é a agenda.
- Avisar por notificação um horário perdido (`missed`): fica registrado na seção, sem notificação, para não
  virar ruído diário num board esquecido.

### 1.1 Fontes

- A spec, lida por inteiro.
- Desenho da Configuração (`docs/design/screens/Settings.dc.html`, aba "Ciclo e agenda"): bloco "Rodar um ciclo
  sozinho" com Horário, Specs por ciclo, Dias (Seg a Dom) e o texto "Pega as primeiras specs de Tarefas, na
  ordem do board. Se já houver um ciclo rodando, espera ele terminar."; abaixo, "Como todo ciclo roda" (Até onde
  vai, Quantas specs ao mesmo tempo, Se uma spec falhar). Tomado como requisito de conteúdo e ordem, não de estilo.
- `docs/board/ACCESS.md:46` (maintainer edita "a agenda de ciclos") e `:68` a `:86` (credencial de quem disparou;
  uso próprio da assinatura).
- `docs/PRE-PRODUCTION.md:321` a `:342` (sem worker; opções de relógio externo; Hobby da Vercel uma vez por dia,
  ±59 min).
- `docs/features/cycle-runs` e `docs/features/cycle-controls` (spec, plano, handoff).

### 1.2 Dependências conferidas em `main`

- `cycle-controls`: mergeada (`git log origin/main`: `b86375c6 Merge pull request #60 from .../feat/cycle-controls`).
  Status `paused`, `pausedCycleId` e as rotas `cycles/[cycleId]/pause|resume|stop` estão no código.
- `execution-credentials`: arquivada em `specs/BACKLOG.md:165`; rota `boards/[id]/credentials` e
  `executorContextFor` (`apps/api/(shared)/lib/orchestrator/cycle.ts:86`) em uso.

### 1.3 Cada elemento exigido e a origem do dado

| Elemento | Origem hoje | O que falta |
|----------|-------------|-------------|
| Ligar/desligar, horário, dias, specs por ciclo | não existe | campo `cycleSchedule` no documento `board` |
| Fuso do horário | `useDisplayTimeZone()` (`apps/app/shared/providers/DisplayTimeZoneProvider.tsx:62`) no app; `zonedDateKey` (`packages/kanban-contract/src/flowMetrics.ts:85`) no contrato | gravar o IANA na agenda e converter hora local em instante |
| Opções do ciclo (até onde, concorrência, falha) | `cycleOptionsSchema` (`packages/kanban-contract/src/cycle.ts:46`); padrões do app em `NEW_CYCLE_DEFAULTS` (`.../(validations)/newCycleSchema.ts:25`) | guardar as opções na agenda |
| "Primeiras specs de Tarefas" | `isCycleCandidate` (`cycle.ts:53`, interno) + ordem de `sortCards` (`apps/api/(shared)/lib/card-order.ts:36`) | exportar o predicado e escolher N |
| Esperar o ciclo em andamento | `createOnBoard` grava `queued` quando a trava está tomada (`cycle.repository.ts:178`) e `startNextQueued` inicia no fim (`cycle.ts:310`) | nada; só não empilhar dois agendados |
| Credencial de quem ligou | `checkCycle` usa `by.userId` (`cycle.ts:86`) e os itens disparam como `cycle.startedBy` (`cycle.ts:281`) | passar o dono da agenda como `by` |
| Recusa sem credencial | `checkCycle` devolve `RUN_EXECUTOR_UNAVAILABLE`, `RUN_NO_CREDENTIAL_FOR_STAGE`, `RUN_EXECUTOR_CHOICE_UNAVAILABLE`, `CYCLE_RUNNERS_UNAVAILABLE` (`executor-refusal.ts`, `cycle.ts:128`) | gravar o código e avisar |
| Limites de coluna | `pickPromotions` aplica `wipLimit` por etapa (`apps/api/(shared)/lib/orchestrator/decide.ts:998`) | nada: o ciclo agendado dispara pelo mesmo `triggerStage` |
| Papel do dono no momento do disparo | `resolveBoardAccess` faz isso com sessão (`board-access.ts:197`); `getCollaboratorRole` usa o token de instalação | uma checagem sem sessão para o dono |
| Relógio | só leituras do board (`orchestrator.ts:958`, `tick-safely.ts`) | rota protegida por segredo + gancho nas leituras |
| Aviso | notificações por tipo (`packages/sdk/src/types/notification/notification.ts:3`) | tipo `cycle_schedule_failed` |

## 2. Dados (Firestore)

### 2.1 Documento `board` (coleção existente): campo novo `cycleSchedule`

A agenda é do board e o guard já lê o documento `board` em toda rota (`board-access.ts:180`). Guardar ali custa
zero leitura extra para saber se está vencida.

| Campo | Tipo | Default | `null`? | Por quê |
|-------|------|---------|---------|---------|
| `enabled` | boolean | `false` | não | liga a agenda |
| `time` | string `HH:mm` | `"22:00"` | não | hora local do disparo |
| `days` | number[] (1 = seg … 7 = dom) | `[1,2,3,4,5]` | não | dias da semana, ISO |
| `specCount` | number 1..`MAX_CYCLE_SPECS` (10) | `3` | não | specs por ciclo |
| `timeZone` | string IANA | fuso de quem salvou | não | sem ele "22:00" não é um instante |
| `options` | `{ until, concurrency, onFailure }` | `pull_request`, `1`, `skip` | não | opções do ciclo criado |
| `owner` | `{ userId, login, githubId }` | quem salvou ligada | sim, antes do primeiro "ligar" | credencial e checagem de papel |
| `armedAt` | Timestamp | instante do save | não | horário anterior ao save não dispara |
| `disabledReason` | `"owner_lost"` | `null` | sim | por que a API desligou sozinha |
| `lastRun` | `{ slot, outcome, code, cycleId, at }` | `null` | sim | idempotência e o que a tela mostra |
| `updatedAt` | Timestamp | — | não | auditoria |

`lastRun.outcome` ∈ `pending | started | queued | no_specs | previous_active | refused | owner_lost | missed`.
`lastRun.slot` é o instante UTC do horário vencido; ele é a chave de idempotência.

Board antigo sem o campo lê como `null` no mapper (agenda desligada).

### 2.2 Documento `cycle` (coleção existente): campo novo `origin`

`origin: "manual" | "schedule"`, default `"manual"` no mapper para ciclos antigos. Serve para não empilhar dois
agendados e para a tela do ciclo dizer que veio da agenda.

### 2.3 Consultas

- Rota de relógio: `board.where("cycleSchedule.enabled", "==", true)`. Igualdade num campo de mapa usa o índice
  automático de campo único; nenhum índice composto. `deletedAt` filtrado em memória, como no resto do repo.
- Disparo: `cardRepository.listByBoard` e `cycleRepository.listByBoard` (já existem; um board tem dezenas de
  ciclos, `cycle.repository.ts:117`).
- Volume: ferramenta pessoal, poucos boards. Sem paginação na varredura; se passar de algumas dezenas, a rota
  processa em sequência com `try` por board e o limite de tempo da função é o teto real (registrado em Riscos).

### 2.4 `firestore.rules`

Nada muda: a API usa o Admin SDK e o app nunca lê o Firestore direto.

## 3. Contrato

### 3.1 `@repo/kanban-contract` — `src/cycleSchedule.ts` (novo) e `roles.ts`

```ts
export const CYCLE_SCHEDULE_DAYS = [1, 2, 3, 4, 5, 6, 7] as const;
export const CYCLE_SCHEDULE_CATCH_UP_MS = 3 * 60 * 60 * 1000;
export const DEFAULT_CYCLE_SCHEDULE_OPTIONS = {
    until: "pull_request",
    concurrency: 1,
    onFailure: "skip",
} as const satisfies CycleScheduleOptions;

export const CYCLE_SCHEDULE_OUTCOMES = [
    "pending", "started", "queued", "no_specs",
    "previous_active", "refused", "owner_lost", "missed",
] as const;
export type CycleScheduleOutcome = (typeof CYCLE_SCHEDULE_OUTCOMES)[number];

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export const cycleScheduleOptionsSchema = cycleOptionsSchema.omit({ requestedExecutor: true });
export type CycleScheduleOptions = z.infer<typeof cycleScheduleOptionsSchema>;

export const cycleScheduleInputSchema = z.object({
    enabled: z.boolean(),
    time: z.string().regex(TIME),
    days: z.array(z.number().int().min(1).max(7)).min(1).max(7)
        .refine((days) => new Set(days).size === days.length),
    specCount: z.number().int().min(1).max(MAX_CYCLE_SPECS),
    timeZone: z.string().min(1).max(64).refine(isIanaTimeZone),
    options: cycleScheduleOptionsSchema,
}).strict();
export type CycleScheduleInput = z.infer<typeof cycleScheduleInputSchema>;

export type CycleScheduleClock = Pick<CycleScheduleInput, "time" | "days" | "timeZone">;

/** The instant of `HH:mm` on `dateKey` (YYYY-MM-DD) in `timeZone`. */
export function zonedInstant(dateKey: string, time: string, timeZone: string): Date;

/** The latest scheduled instant at or before `now`, looking back a week. */
export function latestScheduleSlot(clock: CycleScheduleClock, now: Date): Date | null;

/** The first scheduled instant after `now`. */
export function nextScheduleSlot(clock: CycleScheduleClock, now: Date): Date | null;

export type CycleScheduleDue = { kind: "fire" | "missed"; slot: Date } | null;

/**
 * Pure. Only the latest slot counts: one at or after `armedAt`, newer than `lastSlot`.
 * Up to `CYCLE_SCHEDULE_CATCH_UP_MS` late it fires; later than that it is recorded as missed.
 */
export function dueScheduleSlot(input: {
    schedule: CycleScheduleClock & { enabled: boolean; armedAt: string };
    lastSlot: string | null;
    now: Date;
}): CycleScheduleDue;
```

`zonedInstant` sem biblioteca: parte do instante "ingênuo" `Date.UTC(...)`, lê o deslocamento do fuso nesse
instante com `Intl.DateTimeFormat(..., { timeZone, hourCycle: "h23", ... }).formatToParts` e corrige uma segunda
vez para atravessar mudança de horário de verão. O dia da semana sai da própria chave de data
(`new Date(\`${key}T00:00:00Z\`).getUTCDay()`), reaproveitando `zonedDateKey`. `isIanaTimeZone` é o mesmo teste de
`isValidIanaTimeZone` (`packages/shared/utils/helpers/auth-request-headers.ts:6`); o contrato não depende de
`@repo/shared`, então a função de três linhas é repetida lá (a de `shared` vira candidata a importar dela num
refactor à parte).

`roles.ts`:

```ts
/** The schedule starts cycles on its owner's credential, so editing it takes the role that manages the board's people. */
export function canEditCycleSchedule(role: BoardRole | null): boolean {
    return role !== null && boardRank(role) >= boardRank("maintainer");
}
```

`cycle.ts`: `export const CYCLE_ORIGINS = ["manual", "schedule"] as const;`.

`boardActivity.ts`: variante `{ kind: "cycle_schedule"; enabled: boolean }` no tipo e no
`boardActivityDetailSchema`.

### 3.2 `@repo/sdk`

`packages/sdk/src/types/board/board.ts`:

```ts
export type CycleScheduleLastRunDTO = {
    slot: string;
    outcome: CycleScheduleOutcome;
    /** The API error code that kept the cycle from starting, on `refused`. */
    code: string | null;
    cycleId: string | null;
    at: string;
};

export type CycleScheduleDTO = CycleScheduleInput & {
    ownerUserId: string | null;
    ownerLogin: string | null;
    armedAt: string;
    disabledReason: "owner_lost" | null;
    lastRun: CycleScheduleLastRunDTO | null;
    /** Computed on read; `null` while the schedule is off. */
    nextRunAt: string | null;
    updatedAt: string;
};

export type BoardDTO = { /* ... */ cycleSchedule: CycleScheduleDTO | null };
export type UpdateBoardCycleScheduleRequest = CycleScheduleInput;
```

`types/board/cycle.ts`: `CycleDTO.origin: CycleOrigin`.

`types/notification/notification.ts`: `"cycle_schedule_failed"` em `NOTIFICATION_TYPES`, default `true` em
`DEFAULT_NOTIFICATION_PREFERENCES`, e

```ts
cycle_schedule_failed: BoardParams & {
    reason: "refused" | "owner_lost";
    code: string | null;
    ownerLogin: string;
};
```

Action em `actions/board/action.ts`, ao lado de `updateFlowSettings` (`:109`):

```ts
async updateCycleSchedule(id: string, body: UpdateBoardCycleScheduleRequest): Promise<BoardViewDTO> {
    const { data } = await this.client.request<Response<BoardViewDTO>>({
        url: `/boards/${encodeURIComponent(id)}/cycle-schedule`,
        method: "PUT",
        data: body,
    });
    return data.data;
}
```

Quem quebra: quem monta `BoardDTO` à mão nos testes (fixtures do app e da API) precisa do campo novo; o mapper
devolve `null` por padrão. `CycleDTO.origin` idem.

## 4. API (`apps/api`)

### 4.1 Rotas

| Método e caminho | Guard | Papel | O que faz |
|------------------|-------|-------|-----------|
| `PUT /boards/[id]/cycle-schedule` | `requireBoardApi("editCycleSchedule")` | maintainer+ | grava a agenda; ligada, o dono vira quem salvou |
| `GET /cron/cycle-schedules` | segredo `CRON_SECRET` no `Authorization: Bearer` | — | dispara as agendas vencidas de todos os boards |

`GET` porque é o método que o cron da Vercel chama, com `Authorization: Bearer $CRON_SECRET` quando a variável
existe no projeto. Um agendador externo chama do mesmo jeito.

### 4.2 Erros

| `error.code` | Status | Quando |
|--------------|--------|--------|
| `VALIDATION_FAILED` | 400 | corpo fora do `cycleScheduleInputSchema` (hora, dia, fuso, contagem) |
| `BOARD_ROLE_INSUFFICIENT` | 403 | operator ou viewer salvando (existente) |
| `BOARD_REPOSITORY_ACCESS_LOST` | 403 | existente, pelo guard |
| `BOARD_NOT_FOUND` | 404 | existente |
| `CRON_NOT_CONFIGURED` | 503 | `CRON_SECRET` ausente: a rota não roda sem segredo |
| `CRON_UNAUTHORIZED` | 401 | header ausente ou diferente |

Os dois `CRON_*` entram em `apiErrors` mesmo sem tela, porque o teste `apiErrorCodesTranslated` cobra todo código
emitido. Os códigos guardados em `lastRun.code` são os já existentes de `checkCycle` e já têm texto.

### 4.3 Validação

`apps/api/(shared)/validation/cycle.schema.ts`: `parseCycleSchedule(value)` sobre `cycleScheduleInputSchema`, no
mesmo molde de `parseCreateCycle`.

### 4.4 Persistência

`board.mapper.ts`: `toCycleSchedule(value, now)` lê o mapa com defesa (valor fora do schema vira `null`, como
`toFlowOverrides` em `:288`), normaliza `armedAt`, `lastRun.slot`, `lastRun.at`, `updatedAt` com
`normalizeFirestoreInstant` e calcula `nextRunAt` com `nextScheduleSlot`. `"cycleSchedule"` entra no `Omit` de
`BoardRecordInput` (`:31`).

`board.repository.ts`, métodos novos:

```ts
/** Saving it on is turning it on again: the owner becomes whoever saved, and earlier slots never fire. */
async saveCycleSchedule(id: string, input: CycleScheduleInput, by: ScheduleOwner, now: Date): Promise<BoardDTO | null>;

/** The boards whose schedule is on; equality on one field, so no composite index. */
async listWithCycleScheduleOn(): Promise<BoardDTO[]>;

/**
 * Takes the slot in a transaction: `null` when the schedule is off or the slot was already taken.
 * Writes `lastRun = { slot, outcome: "pending" }` before anything else runs, so two clocks never start two cycles.
 */
async claimCycleScheduleSlot(id: string, slot: Date, now: Date): Promise<StoredCycleSchedule | null>;

/** Writes the result only while the stored `lastRun.slot` is still `slot`. */
async recordCycleScheduleRun(id: string, slot: Date, result: ScheduleRunResult, now: Date): Promise<void>;

async disableCycleSchedule(id: string, reason: "owner_lost", now: Date): Promise<void>;
```

`saveCycleSchedule` grava `owner = by` e `armedAt = now` só quando `input.enabled`; desligada, mantém o dono
anterior (não roda nada) e zera `disabledReason`. Comparação em `claim`: `lastRun?.slot` como instante
(`>= slot` → recusa).

`cycle.repository.ts` `NewCycle` ganha `origin`; `cycle.mapper.ts` lê `origin ?? "manual"` e `toCycleDTO`
repassa.

### 4.5 Orquestrador — `apps/api/(shared)/lib/orchestrator/cycle-schedule.ts` (novo)

```ts
export type CycleScheduleBoard = Board & Pick<BoardDTO, "cycleSchedule" | "name">;

/** Runs the board's schedule when a slot is due. Costs no read while nothing is due. */
export async function runDueCycleSchedule(board: CycleScheduleBoard, now: Date): Promise<CycleScheduleOutcome | null> {
    const schedule = board.cycleSchedule;
    if (schedule === null) return null;
    const due = dueScheduleSlot({ schedule, lastSlot: schedule.lastRun?.slot ?? null, now });
    if (due === null) return null;
    const claimed = await boardRepository.claimCycleScheduleSlot(board.id, due.slot, now);
    if (claimed === null) return null;
    const outcome = due.kind === "missed"
        ? { outcome: "missed" as const }
        : await startScheduledCycle(board, claimed, now);
    await boardRepository.recordCycleScheduleRun(board.id, due.slot, outcome, now);
    return outcome.outcome;
}
```

`startScheduledCycle`, em ordem:

1. **Dono ainda pode disparar** (`checkScheduleOwner`): `boardMemberRepository.findActive(board.id, owner.githubId)`;
   sem membro ativo → perdeu. Com membro, `getGithubClient().getCollaboratorRole(board.repository, member.login)` e
   `effectiveRoleOf(member.role, githubRole)`; `canTriggerStages` falso → perdeu. Perdeu:
   `disableCycleSchedule(board.id, "owner_lost")`, notificação `cycle_schedule_failed` com `reason: "owner_lost"`
   para os membros com `canEditCycleSchedule`, resultado `owner_lost`. Falha do GitHub (rede, App sem
   configuração) **não** desliga: resultado `refused` com o código de `githubErrorResponse`/`GITHUB_APP_NOT_CONFIGURED`.
   A checagem grava `boardMemberRepository.recordCheck` como o guard faz (`board-access.ts:132`), para a tela de
   membros refletir a perda.
2. **Não empilhar agendados:** algum ciclo do board com `origin === "schedule"` e `isCycleActive(status)` →
   `previous_active`.
3. **Escolher as specs:** cards de `listByBoard`, `sortCards`, filtro `isCycleCandidate` (exportado de `cycle.ts`)
   e fora dos slugs de ciclos ativos (um ciclo manual na fila ainda não marcou `card.cycleId`; sem esse filtro o
   `createOnBoard` recusaria com `CYCLE_SPEC_BUSY`). Pega `specCount`. Zero → `no_specs`.
4. **Criar:** `createCycle({ board, input: { slugs, options: { ...schedule.options, requestedExecutor: "auto" } },
   by: { userId: owner.userId, login: member.login }, origin: "schedule", now })`. A mesma `checkCycle` de um ciclo
   manual decide a credencial do dono; recusa → `refused` com o código, mais a notificação para o dono
   (`recipientIds: [owner.userId]`). Sucesso → `started` ou `queued` conforme `cycle.status`, com `cycleId`.

`createCycle` (`cycle.ts:143`) ganha o parâmetro `origin` (default `"manual"`) e repassa ao `createOnBoard`.

Com o board em pausa de disparos, o ciclo é criado e as runs esperam na fila (`pumpBoard` sai cedo,
`orchestrator.ts:724`), igual a um ciclo manual.

### 4.6 Onde o relógio roda

- **Leituras do board:** `tickSafely` (`tick-safely.ts:15`) chama `runDueCycleSchedule(board, now)` num `try`
  próprio depois do `tick`, com o mesmo tratamento de cota. Toda leitura com o board aberto (5 s de polling) passa
  ali; sem agenda vencida, a função para no cálculo puro e não lê nada.
- **Rota de relógio** `apps/api/app/(routes)/cron/cycle-schedules/route.ts`:

```ts
export async function GET(req: NextRequest): Promise<Response> {
    const secret = env.CRON_SECRET;
    if (!secret) {
        return Response.json({ error: { code: "CRON_NOT_CONFIGURED" } }, { status: HTTP_STATUS.SERVICE_UNAVAILABLE });
    }
    if (!isBearer(req.headers.get("authorization"), secret)) {
        return Response.json({ error: { code: "CRON_UNAUTHORIZED" } }, { status: HTTP_STATUS.UNAUTHORIZED });
    }
    const now = new Date();
    const boards = await boardRepository.listWithCycleScheduleOn();
    let fired = 0;
    for (const board of boards) {
        try {
            if ((await runDueCycleSchedule(board, now)) !== null) fired += 1;
        } catch (error) {
            if (isFirestoreQuotaError(error)) throw error;
            logEvent("orchestrator", "cycle_schedule_failed", { boardId: board.id, name: error instanceof Error ? error.name : "unknown" });
        }
    }
    return Response.json({ data: { boards: boards.length, fired } });
}
```

`isBearer` em `apps/api/(shared)/lib/cron-secret.ts`: compara com `timingSafeEqual` sobre buffers de mesmo
tamanho, no molde de `run-token.ts:32`. A resposta traz só contagens, nunca ids de board.

- **`vercel.json` da API:** `"crons": [{ "path": "/cron/cycle-schedules", "schedule": "0 1 * * *" }]`. No Hobby, a
  Vercel aceita no máximo uma execução por dia e roda dentro da hora indicada; 01:00 UTC é 22:00 em São Paulo.
  Horário diferente por board precisa de um agendador mais frequente (ver `PRE-PRODUCTION.md`, seção 4.8 abaixo).

### 4.7 Handler da configuração

```ts
export const PUT = requireBoardApi("editCycleSchedule", async (req, ctx) => {
    const body = await parseRequestJson(req);
    if (!body.ok) return body.response;
    const parsed = parseCycleSchedule(body.value);
    if (!parsed.ok) return parsed.response;
    const now = new Date();
    const updated = await boardRepository.saveCycleSchedule(ctx.board.id, parsed.value, {
        userId: ctx.profile.id,
        login: ctx.member.login,
        githubId: ctx.member.githubId ?? ctx.profile.github?.id ?? "",
    }, now);
    if (!updated) return Response.json({ error: { code: "BOARD_NOT_FOUND" } }, { status: HTTP_STATUS.NOT_FOUND });
    if ((ctx.board.cycleSchedule?.enabled ?? false) !== parsed.value.enabled) {
        await recordBoardActivity({ ...ctx, boardId: ctx.board.id }, { kind: "cycle_schedule", enabled: parsed.value.enabled });
    }
    return Response.json({ data: toBoardView(updated, ctx.access, await resolveExecutorFor(ctx.profile.id, now, ctx.board.id)) });
});
```

`board-access.ts`: `"editCycleSchedule"` em `BoardCapability` e `CAPABILITY_CHECK` → `canEditCycleSchedule`.

Exemplo de corpo e resposta:

```json
// PUT /boards/b1/cycle-schedule
{ "enabled": true, "time": "22:00", "days": [1,2,3,4,5], "specCount": 3,
  "timeZone": "America/Sao_Paulo", "options": { "until": "pull_request", "concurrency": 1, "onFailure": "skip" } }

// 200 → data.cycleSchedule
{ "enabled": true, "time": "22:00", "days": [1,2,3,4,5], "specCount": 3, "timeZone": "America/Sao_Paulo",
  "options": { "until": "pull_request", "concurrency": 1, "onFailure": "skip" },
  "ownerUserId": "u1", "ownerLogin": "octocat", "armedAt": "2026-12-08T22:40:00.000Z",
  "disabledReason": null, "lastRun": null, "nextRunAt": "2026-12-09T01:00:00.000Z", "updatedAt": "2026-12-08T22:40:00.000Z" }
```

### 4.8 Env e infraestrutura

- `apps/api/env.ts`: `CRON_SECRET: z.string().min(32).optional()` (servidor) e `runtimeEnv` com `|| undefined`.
- `.env.example` da API: bloco comentado explicando que sem ela a rota responde `CRON_NOT_CONFIGURED` e que a
  Vercel envia o header sozinha quando a variável existe no projeto.
- `docs/PRE-PRODUCTION.md`: entrada nova "Relógio da agenda de ciclos" com: gerar `CRON_SECRET`
  (`openssl rand -hex 32`) na Vercel; no Hobby, o cron diário de `vercel.json` cobre um horário noturno único
  (agendas devem usar um horário igual ou até 3 h antes da execução do cron); para horários diferentes por board,
  um agendador externo gratuito chamando `GET /cron/cycle-schedules` a cada 15 min com o header, ou Vercel Pro.
  A entrada existente de `:321` passa a apontar para esta.

## 5. Front-end (`apps/app`)

### 5.1 Arquivos

```
boards/(components)/BoardCycleScheduleForm.tsx      novo: seção "Ciclo e agenda"
boards/(components)/cycleScheduleStatus.ts          novo: texto do último disparo e do próximo
boards/(validations)/cycleScheduleSchema.ts         novo: schema do form + conversões
boards/(hooks)/useBoardCrud.tsx                     + updateCycleScheduleMutation
boards/(pages)/[id]/settings/BoardSettingsClient.tsx + item de menu "cycle" e o conteúdo
boards/(components)/boardActivityText.ts            + kind "cycle_schedule"
boards/(components)/CycleSummary.tsx                + "Iniciado pela agenda de {login}" quando origin = schedule
shared/lib/notifications.ts                         + cycle_schedule_failed (tom "warning", link para a configuração do board)
account/(components)/AccountNotificationsForm.tsx   + switch do tipo novo (se a lista não for gerada a partir de NOTIFICATION_TYPES)
```

### 5.2 Dados

Sem query nova: a agenda vem em `useFindBoardById` (`board.cycleSchedule`). A mutation segue
`updateFlowSettingsMutation` (`useBoardCrud.tsx:109`): `apiClient.board.updateCycleSchedule`, `setQueryData` no
board por id e toast `settings.cycle.saved`.

### 5.3 Tela

`Tela · a agenda de ciclos do board · estados: carregando, vazio, erro, cheio`

- **carregando:** o `Container` da Configuração já cobre (`loading.tsx` existente).
- **vazio:** `cycleSchedule === null` → formulário com os padrões (desligada, 22:00, seg a sex, 3 specs, opções
  de `DEFAULT_CYCLE_SCHEDULE_OPTIONS`) e nenhuma linha de status.
- **erro:** erro do save pelo toast da mutation; recusa de carga pelo `loadError` existente.
- **cheio:** formulário preenchido + bloco de status.

Ordem do conteúdo, como no desenho, dentro de um `SettingsSection` (ícone `CalendarClockIcon`, título
"Rodar um ciclo sozinho"), com `SettingsHelp`:

1. `HookFormSwitch` `enabled` — "Rodar um ciclo sozinho".
2. `FormContainer` com `HookFormInput type="time"` `time` ("Horário") e `HookFormInput type="number"` `specCount`
   ("Specs por ciclo", 1 a 10).
3. "Dias": `FormField` + `FormControl` com `ToggleGroup type="multiple"` do design system (sete itens, Seg a Dom).
   Não há `HookFormToggleGroup`; criar um no design system para um uso só iria contra a regra de não abstrair antes
   do segundo caso, então o campo fica local, já com `FormField`/`FormControl`/`FormMessage` para o leitor de tela.
4. Texto fixo: "Pega as primeiras specs de Tarefas, na ordem do board. Se já houver um ciclo rodando, espera ele
   terminar." e "Horário de {timeZone}."
5. Subtítulo "Como o ciclo agendado roda" com três `HookFormRadioGroup` (`until`, `concurrency`, `onFailure`),
   usando os mesmos textos de `cycles.new` (`NewCycleClient.tsx:344`).
6. Status (só leitura): "Roda com a credencial de @{ownerLogin}."; "Próximo ciclo: {data}" (`nextRunAt` com
   `useFormatDisplayDateTime`); a linha do último disparo por `outcome`; com `disabledReason: "owner_lost"`, aviso
   em `text-warning`: "Desligada porque @{login} perdeu o papel no board. Ligue de novo para rodar com a sua
   credencial."
7. Com a agenda ligada e outro dono, acima do botão: "Ao salvar, o ciclo agendado passa a rodar com a sua
   credencial." (compara `ownerUserId` com o id do perfil já disponível no app).
8. Com o leitor sendo o dono e `board.executor === null`: "Você não tem runner online nem tarefa agendada para a
   primeira etapa agora. Sem isso, o ciclo agendado não começa."
9. `Footer` `sticky={false}`, "Salvar agenda", desabilitado sem `isDirty`.

Sem permissão (`!canEditCycleSchedule(role)`): campos `disabled`, sem `Footer`, descrição com "Só maintainer ou
owner muda a agenda.", como o `BoardFlowSettingsForm` faz com `readOnly`.

Menu: item `{ key: "cycle", label: settingsCopy.menu.cycle, icon: <CalendarClockIcon aria-hidden /> }` entre
"Fluxo" e "Descoberta".

### 5.4 Formulário

```ts
export type CycleScheduleFormValues = {
    enabled: boolean;
    time: string;
    specCount: string;
    days: string[];            // "1".."7" para o ToggleGroup
    until: CycleUntil;
    concurrency: "1" | "2";
    onFailure: CycleOnFailure;
};
buildCycleScheduleSchema(dictionary)              // mensagens do dicionário
cycleScheduleFormValues(schedule | null)          // padrões quando null
toCycleScheduleRequest(values, timeZone)          // timeZone = useDisplayTimeZone() ?? Intl...resolvedOptions().timeZone, lido no submit
```

O fuso é lido no submit (evento do cliente), então não há diferença entre servidor e cliente na hidratação.

Motion: nenhum. A seção troca de estado sem transição nova; não houve auditoria de motion porque nada anima. Sem
referência visual da Uizze (MCP não disponível); a forma vem do desenho do repositório e da seção Fluxo vizinha.

## 6. i18n (pt-br)

`translations/apps/app/pages/common/boards.ts`:

```
settings.menu.cycle: "Ciclo e agenda"
settings.help.cycle.short / .full
settings.cycle:
  title: "Rodar um ciclo sozinho"
  description: "No horário, o board cria um ciclo com as primeiras specs de Tarefas."
  readOnly: "Só maintainer ou owner muda a agenda."
  enabled: "Rodar um ciclo sozinho"
  time: "Horário"
  timeZone: "Horário de {timeZone}."
  specCount: "Specs por ciclo"
  specCountHint: "De 1 a {max}."
  days: { label: "Dias", "1": "Seg", "2": "Ter", "3": "Qua", "4": "Qui", "5": "Sex", "6": "Sáb", "7": "Dom" }
  daysAria: { "1": "Segunda-feira", ... "7": "Domingo" }
  picks: "Pega as primeiras specs de Tarefas, na ordem do board. Se já houver um ciclo rodando, espera ele terminar."
  optionsTitle: "Como o ciclo agendado roda"
  owner: "Roda com a credencial de @{login}."
  ownerChange: "Ao salvar, o ciclo agendado passa a rodar com a sua credencial."
  noExecutor: "Você não tem runner online nem tarefa agendada para a primeira etapa agora. Sem isso, o ciclo agendado não começa."
  next: "Próximo ciclo: {date}."
  late: "Pode começar até 1 hora depois do horário."
  ownerLost: "Desligada porque @{login} perdeu o papel no board. Ligue de novo para rodar com a sua credencial."
  last:
    pending: "Último horário ({date}): começando."
    started: "Último horário ({date}): ciclo iniciado."
    queued: "Último horário ({date}): ciclo na fila, atrás do que estava rodando."
    no_specs: "Último horário ({date}): nenhuma spec pronta em Tarefas."
    previous_active: "Último horário ({date}): o ciclo agendado anterior ainda não tinha terminado."
    refused: "Último horário ({date}): não começou. {reason}"
    owner_lost: "Último horário ({date}): @{login} perdeu o papel no board."
    missed: "Último horário ({date}): perdido, ninguém acionou o relógio a tempo."
  viewCycle: "Ver ciclo"
  validation: { time, days, specCount }
  save: "Salvar agenda"
  saved: "Agenda salva."
cycles.origin.schedule: "Iniciado pela agenda de @{login}"
activity.cycle_schedule: { on: "ligou a agenda de ciclos", off: "desligou a agenda de ciclos" }
```

`translations/apps/app/shared/notifications.ts`: `cycle_schedule_failed` com `title: "Ciclo agendado não
começou"`, `body: "O ciclo agendado do board {boardName} não começou. {reason}"`, `ownerLostBody: "A agenda de
ciclos do board {boardName} foi desligada: @{ownerLogin} perdeu o papel no board."`.

`translations/apps/app/pages/common/account.ts`: rótulo do switch "Ciclo agendado que não começou".

`translations/packages/shared/utils.ts` (`apiErrors`): `CRON_NOT_CONFIGURED`, `CRON_UNAUTHORIZED`.

Usar a skill `/i18n-sync`.

## 7. Autorização e segurança

- Editar a agenda: `canEditCycleSchedule` (maintainer+) no guard da API, espelhando `ACCESS.md:46`. O app só
  desabilita os campos; a recusa real é 403 `BOARD_ROLE_INSUFFICIENT`.
- Uso próprio da assinatura: o ciclo agendado roda com `by = dono`, e ligar a agenda é o ato de disparo do dono.
  Outro maintainer que salva a agenda ligada vira o dono, com aviso na tela antes de salvar. Ninguém roda nada com
  a credencial de outra pessoa sem que ela tenha salvo a agenda ligada.
- Papel do dono rechecado a cada disparo, com a permissão do GitHub pelo token de instalação, porque não há
  sessão às 22:00. Perdeu (`canTriggerStages` falso ou membro removido) → desliga.
- Rota de relógio: segredo obrigatório; sem variável ela não roda (503), nunca fica aberta. Comparação em tempo
  constante. Resposta sem ids nem dados de board. Não passa pelo orçamento estrito do proxy (é `GET`); com o
  segredo como credencial, o volume de chamadas legítimas é baixo e uma chamada sem segredo custa só a comparação.
- Segredos: `CRON_SECRET` só no servidor (`env.ts`, bloco `server`); credenciais de execução continuam lidas só
  por `executorContextFor`, nada novo vai ao `BoardDTO` além de login e id do dono.
- Conteúdo de card continua dado: a agenda escolhe slugs, o disparo é o mesmo `triggerStage` com `trigger: "cycle"`.

## 8. Testes

Nível mais barato que prova cada comportamento.

| Arquivo | Nível | O que prova |
|---------|-------|-------------|
| `packages/kanban-contract/__tests__/cycleSchedule.test.ts` | unit puro | `zonedInstant` em `America/Sao_Paulo`, `UTC` e `America/New_York` nos dois lados da troca de horário; `latestScheduleSlot` pula dia fora de `days` e volta até uma semana; `nextScheduleSlot`; `dueScheduleSlot`: desligada, antes de `armedAt`, já disparado (`lastSlot` igual), `fire` dentro de 3 h, `missed` depois; schema: hora `24:00`, `7:5`, dias vazios ou repetidos, `specCount` 0 e 11, fuso inválido, chave extra |
| `packages/kanban-contract/__tests__/roles.test.ts` (existente) | unit | `canEditCycleSchedule` por papel |
| `apps/api/__tests__/boardCycleScheduleRoute.test.ts` | rota com `vi.mock` do guard e do repositório | 200 grava dono = quem salvou e devolve a view; 400 `VALIDATION_FAILED`; 404 quando o repositório devolve `null`; atividade só quando `enabled` muda |
| `apps/api/__tests__/boardAccess.test.ts` (existente) | unit | `editCycleSchedule` recusa operator com 403 |
| `apps/api/__tests__/cronCycleSchedulesRoute.test.ts` | rota com `vi.mock` | 503 sem segredo; 401 sem header, com header errado e com tamanho diferente; 200 com contagens; um board que lança não impede os outros; erro de cota propaga |
| `apps/api/__tests__/cycleScheduleRun.test.ts` | unit com `vi.mock` de repositórios, GitHub e `createCycle` | não vencida → nenhuma leitura; `claim` nulo → nada; `missed`; dono sem membro e dono rebaixado a viewer → desliga e notifica; falha do GitHub não desliga; agendado anterior ativo → `previous_active`; escolhe as N primeiras de Tarefas na ordem, pula card não pronto, órfão, com run, e slug de ciclo manual na fila; zero → `no_specs`; recusa → `refused` com código e notificação ao dono; sucesso `started` e `queued` |
| `apps/api/__tests__/tickSafely.test.ts` (existente) | unit | a agenda roda depois do `tick` e um erro dela não derruba a leitura |
| `apps/api/__tests__/boardMapper.test.ts` / `cycleMapper.test.ts` (existentes) | unit | `cycleSchedule` ausente → `null`; valor malformado → `null`; `nextRunAt`; `origin` default `manual` |
| `apps/api/__tests__/cycleSchedule.emulator.test.ts` | emulador Firestore | duas chamadas simultâneas de `claimCycleScheduleSlot` para o mesmo horário: só uma vence, e `listWithCycleScheduleOn` acha o board pela igualdade no campo do mapa. Prova a semântica da transação e do índice automático, que um mock não prova |
| `apps/app/__tests__/cycleScheduleSchema.test.ts` | unit | schema com o dicionário real; conversões de/para o request |
| `apps/app/__tests__/boardCycleScheduleForm.test.tsx` | componente | padrões com `null`; corpo enviado com o fuso; somente leitura para operator; aviso de troca de dono; aviso sem executor; linha do último disparo por `outcome` |
| `apps/app/__tests__/notificationCopy.test.ts` (existente) | unit | cópia do tipo novo |

## 9. O que o `/test` vai percorrer

Ambiente: `pnpm emulators` + `pnpm seed` + `pnpm dev`, com `CRON_SECRET` de 32+ caracteres no `.env.local` da
API (valor descartável, fora de qualquer arquivo versionado).

1. **Configuração › Ciclo e agenda como owner:** ligar, 22:00, seg a sex, 3 specs, salvar. Toast, "Roda com a
   credencial de @…", "Próximo ciclo". Tema claro, escuro e 390 px.
2. **Disparo pela leitura:** salvar com horário 1 a 2 minutos à frente, esperar, abrir o quadro. Um ciclo com as 3
   primeiras specs prontas de Tarefas aparece em Ciclos com "Iniciado pela agenda de @…"; o executor de teste do
   emulador roda as etapas.
3. **Disparo pela rota:** `curl -H "Authorization: Bearer $CRON_SECRET" localhost:3002/cron/cycle-schedules`
   com um horário vencido e o board fechado; segunda chamada no mesmo horário não cria outro ciclo. Sem header →
   401; sem a variável → 503.
4. **Esperar o ciclo em andamento:** com um ciclo manual rodando, o agendado nasce na fila e começa quando o
   manual termina.
5. **Limite de coluna:** com `wipLimit` 1 na primeira etapa e concorrência 2, a segunda spec espera a vaga.
6. **Operator:** a seção abre só leitura, sem botão; `PUT` direto responde 403.
7. **Outro maintainer:** abre a agenda ligada por outra pessoa e vê o aviso de troca de dono.
8. **Estados de status difíceis de produzir pela UI** (`refused`, `owner_lost`, `missed`, `no_specs`): `no_specs`
   com Tarefas sem spec pronta; os outros editando `board.cycleSchedule.lastRun`/`disabledReason` no Firestore do
   emulador (UI em `localhost:4000`). `owner_lost` real: rebaixar o dono a viewer em Membros e acionar a rota.

🔒 Sem infra externa não dá para observar: o cron da Vercel chamando a rota em produção e a precisão de ±59 min.

## 10. Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **Ligar a agenda na Configuração**
  Um maintainer ou owner abre Configuração › Ciclo e agenda, liga "Rodar um ciclo sozinho", escolhe horário, dias e
  specs por ciclo e salva. A resposta traz a agenda com o dono igual a quem salvou, `armedAt` no instante do save e
  `nextRunAt` no próximo dia marcado; a tela mostra a credencial e o próximo ciclo sem recarregar.

- [ ] **Validação dos campos**
  Hora fora de `00:00`–`23:59`, nenhum dia marcado, dia repetido, specs por ciclo 0 ou acima de 10, fuso que não é
  IANA ou campo desconhecido são recusados com 400 `VALIDATION_FAILED`. No app, o formulário mostra a mensagem no
  campo antes de enviar; nada é gravado.

- [ ] **Só maintainer ou owner edita**
  Operator e viewer veem a seção com os campos desabilitados e sem botão de salvar. Um `PUT` direto deles responde
  403 `BOARD_ROLE_INSUFFICIENT`; quem perdeu o repositório recebe 403 `BOARD_REPOSITORY_ACCESS_LOST`.

- [ ] **No horário, o ciclo começa com as primeiras specs de Tarefas**
  Com a agenda ligada e o horário vencido há menos de 3 horas, a primeira leitura do board ou a chamada da rota de
  relógio cria um ciclo com as N primeiras specs prontas de Tarefas, na ordem do board. Cards não prontos, órfãos,
  com etapa rodando ou já em outro ciclo (inclusive um ciclo na fila) são pulados. O ciclo usa as opções da agenda
  e `origin: "schedule"`.

- [ ] **Nunca duas vezes no mesmo horário**
  Duas leituras simultâneas, ou a rota e uma leitura ao mesmo tempo, criam no máximo um ciclo para o mesmo horário.
  Uma segunda chamada da rota no mesmo horário responde 200 com `fired: 0`. Salvar a agenda depois do horário de
  hoje não dispara o horário de hoje.

- [ ] **Horário perdido**
  Se ninguém leu o board nem chamou a rota até 3 horas depois do horário, o horário é registrado como perdido e
  nenhum ciclo começa fora de hora. A seção mostra "perdido"; o próximo horário segue normal.

- [ ] **Espera o ciclo em andamento**
  Com um ciclo manual rodando ou pausado, o ciclo agendado entra na fila (`queued`) e começa quando o anterior
  termina. Se o ciclo agendado anterior ainda estiver ativo, o novo horário não cria outro e registra
  `previous_active`.

- [ ] **Limites de coluna valem**
  As etapas do ciclo agendado respeitam o limite de cards de cada coluna, como um ciclo manual: uma spec espera na
  fila até a vaga. Com o board em pausa de disparos, o ciclo é criado e as etapas esperam a retomada.

- [ ] **Credencial de quem ligou**
  As etapas do ciclo agendado registram como disparador o dono da agenda e rodam no executor dele. Se outro
  maintainer salvar a agenda ligada, a tela avisa antes e ele passa a ser o dono.

- [ ] **Sem credencial válida, não começa e avisa**
  Sem runner online nem tarefa agendada que sirva à primeira etapa, nenhum ciclo é criado; a seção mostra o motivo
  traduzido do código (`RUN_EXECUTOR_UNAVAILABLE`, `RUN_NO_CREDENTIAL_FOR_STAGE` ou
  `CYCLE_RUNNERS_UNAVAILABLE`) e o dono recebe a notificação "Ciclo agendado não começou". A agenda continua ligada
  para o próximo horário.

- [ ] **Dono perde o papel, a agenda desliga**
  Se no horário o dono não é mais membro ativo, ou o papel efetivo dele não dispara etapas (viewer ou sem acesso no
  GitHub), a agenda é desligada com `disabledReason: "owner_lost"`, nenhum ciclo começa e os maintainers e o owner
  são notificados. Uma falha temporária do GitHub não desliga: registra `refused` e tenta no próximo horário.

- [ ] **Sem specs prontas**
  Com Tarefas vazia ou sem spec pronta, o horário registra `no_specs` e nenhum ciclo é criado, sem notificação.

- [ ] **Rota de relógio protegida**
  Sem `CRON_SECRET` configurado, `GET /cron/cycle-schedules` responde 503 `CRON_NOT_CONFIGURED`. Sem o header ou com
  segredo errado, 401 `CRON_UNAUTHORIZED`. A resposta de sucesso traz só contagens.

- [ ] **Leitura do board sem custo extra**
  Uma leitura do board sem agenda vencida não faz nenhuma leitura ou escrita a mais no Firestore. Um erro da agenda
  não derruba a leitura do board.

- [ ] **Origem visível no ciclo**
  A tela do ciclo criado pela agenda mostra "Iniciado pela agenda de @login"; ciclos antigos e manuais não mudam.

- [ ] **Atividade do board**
  Ligar ou desligar a agenda aparece na Atividade do board com quem fez. Mudar só horário ou dias não gera entrada.

- [ ] **Tema e responsivo**
  A seção funciona em tema claro e escuro e em 390 px, com os dias da semana quebrando sem rolagem horizontal e
  com rótulo acessível em cada dia.

## 11. Ordem de implementação e commits

1. `feat(kanban-contract): add cycle schedule clock, roles and origin` — `cycleSchedule.ts`, `roles.ts`,
   `cycle.ts` (`CYCLE_ORIGINS`), `boardActivity.ts`, testes.
2. `feat(sdk): add cycle schedule to the board and its update action` — tipos, `CycleDTO.origin`, notificação,
   action.
3. `feat(api): store the cycle schedule and save it from settings` — mapper, repositório, schema, rota `PUT`,
   capacidade no guard, testes.
4. `feat(api): start scheduled cycles from board reads and the cron route` — `cycle-schedule.ts`, `createCycle`
   com `origin`, `tickSafely`, rota de relógio, `cron-secret.ts`, `env.ts`, `.env.example`, `vercel.json`, testes
   (inclui o emulador).
5. `feat(app): add the cycle schedule section to board settings` — form, schema, mutation, menu, testes.
6. `feat(app): show the schedule origin on cycles and the new notification` — `CycleSummary`, atividade,
   notificações, preferências.
7. `feat(internationalization): add cycle schedule copy and cron api errors`.
8. `docs: add the cycle schedule clock to pre-production` — `docs/PRE-PRODUCTION.md`.
9. `docs(features): cycle-schedule` (último).

## 12. Decisões tomadas sem você

| # | Decisão | Regra |
|---|---------|-------|
| 1 | Agenda num campo `cycleSchedule` do documento `board`, não em coleção própria: o guard já lê o board, então saber se venceu custa zero leitura | `least_impact` |
| 2 | Fuso IANA gravado na agenda, vindo do fuso de exibição de quem salva; a tela mostra "Horário de {fuso}" | `repo_pattern` (`useDisplayTimeZone`, `zonedDateKey`) |
| 3 | Dias em ISO (1 = seg … 7 = dom), ordem igual à do desenho | `repo_pattern` (desenho) |
| 4 | Só o horário mais recente conta; até 3 h de atraso ele dispara, depois vira `missed` sem ciclo. Cobre os ±59 min do Hobby e um agendador a cada 15 min sem começar um ciclo "noturno" de manhã | `least_impact` |
| 5 | Idempotência por `lastRun.slot` gravado numa transação antes de criar o ciclo; horário anterior a `armedAt` nunca dispara. Se o processo cair entre a reserva e o ciclo, o horário fica `pending` e não repete | `least_impact` |
| 6 | Relógio duplo: gancho em `tickSafely` (gratuito, cobre o board aberto) e `GET /cron/cycle-schedules` com `CRON_SECRET` (cobre a noite). `vercel.json` traz um cron diário às 01:00 UTC (22:00 em São Paulo); agendador mais frequente fica em `PRE-PRODUCTION.md` | `spec` (Riscos) + `least_impact` |
| 7 | `GET` na rota de relógio porque é o que o cron da Vercel chama; nome `CRON_SECRET` porque a Vercel envia esse header sozinha | `repo_pattern` do provedor |
| 8 | Dono = quem salvou a agenda ligada; outro maintainer que salva vira dono, com aviso antes. Desligar não troca o dono | `spec` (recomendação "trocar de dono exige ligar de novo") |
| 9 | Editar a agenda exige maintainer+ (`canEditCycleSchedule`), não owner-only como as outras seções | `repo_pattern` (`ACCESS.md:46`) |
| 10 | No disparo, o dono precisa ainda poder disparar etapas (`canTriggerStages`, operator+); membro removido, viewer ou sem acesso no GitHub desliga a agenda. Falha do GitHub não desliga | `spec` (Riscos) |
| 11 | Ciclo com um ciclo manual rodando entra na fila pelo `createOnBoard` existente; um agendado anterior ainda ativo faz o novo horário registrar `previous_active` em vez de empilhar | `spec` + `least_impact` |
| 12 | Opções do ciclo (até onde, concorrência, falha) guardadas na agenda, com padrão igual ao Novo ciclo; executor sempre `auto` | `least_impact` (o board não tem "opções padrão" hoje) |
| 13 | Aviso de recusa por notificação nova `cycle_schedule_failed` ao dono; `owner_lost` vai a maintainers e owner; `no_specs`, `previous_active` e `missed` só na seção | `least_impact` |
| 14 | Campo `origin` no ciclo para não empilhar agendados e mostrar "Iniciado pela agenda" | `least_impact` |
| 15 | Dias com `FormField` + `ToggleGroup` no componente, sem criar `HookFormToggleGroup` para um uso | `repo_pattern` (não abstrair antes do segundo caso) |
| 16 | Testes no nível unitário, com um único teste de emulador para a transação de reserva e a consulta por campo de mapa | `repo_pattern` (`write-tests`) |
| 17 | Linha "Ciclo noturno às 22:00" em Meus boards e `tick` de todos os boards pela rota ficam fora do corte | `spec` (checklist) |

## 13. Riscos

- **Hobby da Vercel:** um cron por dia, dentro da hora. Board com horário fora dessa hora só dispara com o board
  aberto ou com um agendador externo. Documentado em `PRE-PRODUCTION.md`; a seção avisa "Pode começar até 1 hora
  depois do horário".
- **Tempo da função:** a rota dispara os boards em sequência; cada disparo cria um ciclo e a primeira etapa. Com
  poucos boards cabe no limite da função; se crescer, a rota pode cortar por tempo e o horário seguinte pega o
  resto (os não reservados continuam vencidos dentro das 3 h).
- **`pending` preso:** um processo que cai entre a reserva e o ciclo perde aquele horário. Preferível a disparar
  duas vezes; a seção mostra "começando" com a data, o que deixa o caso visível.
- **Mudança de horário de verão:** um horário que cai no buraco da troca vira o instante deslocado pelo
  `Intl`; coberto por teste com `America/New_York`.

## 14. Perguntas em aberto

Nenhuma. A única pergunta da spec (dono do ciclo agendado) seguiu a recomendação dela (decisão 8).

## Referências não lidas

- Links `claude.ai/artifact/...#artboard-Settings` e `#artboard-Boards` da spec: não abertos; o conteúdo foi lido
  das cópias versionadas em `docs/design/screens/Settings.dc.html` e `Boards.dc.html`.
- Página da Vercel sobre limites de cron: não consultada de novo; o limite usado é o registrado em
  `docs/PRE-PRODUCTION.md:326` (consultado em 2026-11-26).
