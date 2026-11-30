# Plano: etapa de testes com portas próprias e nova tentativa automática

- Slug: `melhora-na-etapa-de-testes`
- Spec de origem: `specs/features/melhora-na-etapa-de-testes.md` (problema, corte de MVP e decisões 1 a 3 já
  tomados; este plano trata só do como)
- Branch: `feat/melhora-na-etapa-de-testes`
- Execução: modo board. A primeira passada rodou dentro de um ciclo; a segunda, fora dele, trouxe o `main`
  para a branch (merge `3d36c47`, que inclui `firestore-read-budget` e `design-overhaul`) e conferiu o plano
  contra o código novo. Nenhuma pergunta foi feita: as decisões de nome e texto saem da spec ou do padrão do
  repositório e estão em "Decisões tomadas sem você".

## 1. Contexto

Duas etapas de teste ao mesmo tempo na mesma máquina disputam as portas fixas 3000, 3002, 9099, 8080, 9199
e 4001. A regra atual do `analista-qa` manda reutilizar porta ocupada (`.claude/agents/analista-qa.md:272-290`,
repetida em `.claude/commands/test.md:144` e em `docs/review-checklist.md:210-226`), então o segundo agente
testa o app de outro worktree e o primeiro derruba o ambiente do segundo ao terminar. Quando a etapa falha, o
card fica em `failed` (`packages/kanban-contract/src/cardState.ts:66`) e só sai com "Rodar de novo"
(`packages/kanban-contract/src/run.ts:141`).

### Objetivo

1. Um comando sobe a pilha de teste (emuladores, API e app) em portas livres reservadas, só para aquele
   worktree, e outro derruba exatamente o que ele subiu.
2. `test:emulator` e `pnpm e2e` saem das portas fixas quando rodam por esse comando.
3. O board redispara sozinho uma etapa que termina em falha, até `limits.maxStageRetries` vezes (padrão 1).
4. A linha do tempo e o card mostram "tentativa N de M".
5. O `kit` ganha a regra "nunca reutilize porta ocupada".

### Fora de escopo (da spec)

Porta livre para o `pnpm dev` manual; emulador compartilhado com contagem de referência; repetir etapa que
caiu por `timeout` ou limite de turnos; repetir em `no_runner`/`no_credential`; o runner entregar faixa de
portas; levar o comando para o `kit`; fila ou limite de testes por máquina.

### Corte de MVP

O da spec, sem alteração. Este plano acrescenta uma peça que a spec não nomeia mas exige: hoje a falha por
limite de turnos chega à API como `complete_stage` com `outcome: failed` enviado pelo runner
(`apps/runner/src/run-job.ts:426-440`, `apps/runner/src/report.ts:21-23`), igual a uma falha comum. Para não
repetir essa falha, o runner passa a dizer a causa num campo opcional (ver 3.1 e a decisão D4).

### Apps impactados

| Camada | O que muda |
|--------|------------|
| `packages/kanban-contract` | `limits.maxStageRetries`; `retries` na posição do card; `resolveTransition` com nova tentativa; `isRetryableFailure`; `RUN_END_REASONS` ganha `turn_limit`; `RUN_TRIGGERS` ganha `retry`; `complete_stage` aceita `runnerExit` opcional |
| `packages/sdk` | `CardDTO.retries: number` |
| `apps/api` | `planCompletion` passa a decidir a nova tentativa (inclusive na etapa `spec`); mapper do card lê/grava `retries`; `planTrigger` zera `retries`; `completeRun` escreve o evento da tentativa; `completeStage` traduz `runnerExit`; `emulator-tests.mjs` e `vitest.emulator.config.mts` leem o `firebase.json` gerado |
| `apps/app` | Selo "Tentativa N de M" em `CardRunControls`; motivo `turn_limit` em `cardRunReason`; linha do limite em `BoardRulesSummary` |
| `packages/internationalization` | Chaves `retryAttempt`, `runReason.turnLimit`, `rules.stageRetries`/`stageRetriesValue` |
| `apps/runner` | Uma linha: manda `runnerExit` no `complete_stage` que ele mesmo envia |
| `apps/e2e` | Comando `stack` (up/down/run); `urls.ts` lê portas dos emuladores do config gerado; `playwright.config.ts` passa `--config` ao emulador |
| raiz | `pnpm stack:up` / `stack:down` / `stack:run`; `.gitignore` |
| `.claude` / `kit` / `docs` | `analista-qa.md`, `test.md`, `review-checklist.md` §portas, bloco board-mode do `test.md` (repo e kit), `docs/SETUP.md`, `docs/board/{ARCHITECTURE,CONTRACT,IMPORT}.md`, `.kanban/board.yml` e `kit/.kanban/board.yml` |

Guard e papel: nenhuma rota nova. `complete_stage` continua atrás do token da execução
(`apps/api/(shared)/lib/agent-contract/agent-tools.ts:62-79`).

## 2. Dados (Firestore)

Coleção `card` (documento existente), campo novo:

| Campo | Tipo | Default | `null`? | Por quê |
|-------|------|---------|---------|---------|
| `retries` | `number` (int ≥ 0) | `0` | não | Quantas novas tentativas automáticas a etapa atual já teve. Mesmo papel do `reworkLoops`. |

- Leitura de documento antigo sem o campo: `asCount(record.retries)` devolve 0, como já faz com
  `reworkLoops` (`apps/api/(shared)/mappers/card.mapper.ts:394`). Sem migração.
- Entra em `PERSISTED_KEYS` (`card.mapper.ts:70-96`).
- Criação de card grava `retries: 0` onde hoje grava `reworkLoops: 0`
  (`apps/api/(shared)/lib/card-sync.ts:420`, `apps/api/(shared)/lib/spec-draft.ts:227`).
- Coleção `run`: `trigger` aceita `retry` e `endReason` aceita `turn_limit`. O mapper já valida contra as
  listas do contrato (`apps/api/(shared)/mappers/run.mapper.ts:162`), então basta ampliar as listas.
- Sem consulta nova, sem índice novo.

## 3. Contrato

### 3.1 `@repo/kanban-contract`

`boardConfig.ts` (bloco `limits`, `:125-151`):

```ts
const DEFAULT_MAX_STAGE_RETRIES = 1;
const MAX_STAGE_RETRIES = 3;

maxStageRetries: z.number().int().min(0).max(MAX_STAGE_RETRIES).default(DEFAULT_MAX_STAGE_RETRIES),
```

`run.ts`:

```ts
export const RUN_END_REASONS = [
    "agent", "timeout", "dispatch_failed", "stopped", "no_runner", "no_credential", "turn_limit",
] as const;

export const RUN_TRIGGERS = [
    "drag", "rerun", "approve", "answer", "transition", "pr_comment", "cycle", "retry",
] as const;

const RETRYABLE_END_REASONS: ReadonlySet<RunEndReason> = new Set(["agent", "dispatch_failed"]);

/**
 * A failure the board runs again on its own. A timeout or a turn limit would spend the same budget
 * and stop at the same place; a missing runner or credential fails again until a person acts.
 */
export function isRetryableFailure(outcome: StageOutcome, endReason: RunEndReason): boolean {
    return outcome === "failed" && RETRYABLE_END_REASONS.has(endReason);
}
```

`stopped` nunca chega aqui com `outcome: failed` (`stopOnCard` fecha com `outcome: null`), e `needs_input`
e `needs_rework` não são `failed`. Então "quais nunca contam" sai da própria regra.

`cardState.ts`:

```ts
export type CardPosition = {
    stageKey: string | null;
    state: CardState;
    reworkLoops: number;
    retries: number;
};

export type TransitionInput = {
    // ...campos atuais
    /** The failure is one the board may run again; read only when `outcome` is `failed`. */
    retryable?: boolean;
};

export function canRetryStage(retries: number, config: Pick<BoardConfig, "limits">): boolean {
    return retries < config.limits.maxStageRetries;
}
```

Em `resolveTransition`:

```ts
if (outcome === "failed") {
    if (input.retryable && canRetryStage(current.retries, config)) {
        return { ...current, state: "queued", retries: current.retries + 1 };
    }
    return { ...current, state: "failed" };
}
```

Nos demais retornos: `needs_input` mantém `retries` (o mesmo spread de hoje); `needs_rework` com volta e
`success` que muda de etapa zeram `retries`; `success` que fica na etapa (`idle` por ciclo ou PR) também zera.
Regra: o contador só sobrevive enquanto o card falha em sequência na mesma etapa ou espera resposta nela.

`agentContract.ts` (`completeStageInputSchema`, `:76-81`):

```ts
/** Sent by the runner when it closes the stage for the agent; tells a turn limit from other failures. */
runnerExit: z.enum(RUNNER_EXITS).optional(),
```

`RUNNER_EXITS` vem de `runner.ts`, que só importa tipos de `boardConfig`; não cria ciclo de import.

### 3.2 `@repo/sdk`

`packages/sdk/src/types/board/card.ts:90`, ao lado de `reworkLoops`:

```ts
/** Automatic runs the current stage got after failing; 0 when it did not fail. */
retries: number;
```

Nenhuma action nova. Quem quebra: fixtures de `CardDTO` nos testes do app e da API que montam o objeto
inteiro (o `tsc` aponta).

## 4. API (`apps/api`)

Nenhuma rota nova, nenhum `error.code` novo, nenhuma entrada nova em `apiErrors`.

### 4.1 `lib/orchestrator/decide.ts`

`planCompletion` recebe `endReason` e calcula `retryable` uma vez:

```ts
export function planCompletion(input: {
    card: Pick<CardRecord, "state" | "reworkLoops" | "retries" | "pullRequest">;
    run: Pick<RunRecord, "stageKey">;
    outcome: StageOutcome;
    endReason: RunEndReason;
    // ...resto igual
}): CompletionPlan {
    const retryable = isRetryableFailure(input.outcome, input.endReason);
```

- Ramo da etapa `spec` (`:349-365`): rascunho não passa por `resolveTransition`. Se
  `retryable && canRetryStage(card.retries, config)`, devolve `state: "queued"`, `retries + 1` e
  `next: { stage: findStageConfig(config, SPEC_STAGE_KEY), trigger: "retry" }`. Senão, o comportamento de hoje
  com `retries: 0` quando o resultado não é `failed`.
- Ramo de etapa desconhecida (`:367-383`): continua `failed`, sem nova tentativa.
- Chamada a `resolveTransition`: passa `retryable` e `retries: card.retries` em `current`.
- Ciclo parado (`haltedByCycle`): a nova tentativa sai `queued`, então um ciclo que já não está `running`
  segura o card como hoje (`waiting_input`). Não há caso novo.
- `prCommentFollowUp` só roda quando o card assenta em `idle`/`failed`; com nova tentativa o card fica
  `queued` e o comentário pendente espera o fim da nova execução, como espera hoje durante uma execução.
- Decisão do `next`: hoje `position.state === "queued"` leva a `trigger: "transition"`. Passa a ser
  `trigger: position.stageKey === run.stageKey ? "retry" : "transition"`. O tipo de `CompletionPlan.next.trigger`
  vira `"transition" | "pr_comment" | "retry"`.
- `CompletionPlan.card` ganha `retries`; `haltedByCycle` repassa `position.retries`.
- `planTrigger` (`:198-217`): todo disparo feito por pessoa ou pelo ciclo grava `retries: 0` no card.
  "Rodar de novo" depois do limite recomeça a contagem.
- `newRunFor` não muda: a nova execução herda `triggeredBy` e `cycleId` da anterior em
  `applyCompletion` (`apps/api/(shared)/repositories/run.repository.ts:322-339`), o que mantém a execução no
  runner do mesmo dono.

### 4.2 `lib/orchestrator/orchestrator.ts`

`completeRun` (`:108-159`):

1. Passa `endReason: input.endReason` ao `planCompletion`.
2. Abre a PR só quando `result.next?.trigger === "transition"` (hoje `!== "pr_comment"`; com a nova trigger as
   duas formas divergem e a nova tentativa não é entrada na etapa).
3. Depois do `finishOnCard`, quando `result.next?.trigger === "retry"`, escreve o evento do board:

```ts
await appendBoardUpdate(
    { id: result.cardId, boardId: board.id, lane: result.lane, stageKey: result.next.stageKey },
    stageRetryText(result.retries + 1, board.config.limits.maxStageRetries + 1, input.endReason)
);
```

`FinishResult` (`run.repository.ts:61-69`) ganha `lane` e `retries` do card escrito, lidos de
`planned.card` em `applyCompletion`. O texto mora junto de `pullRequestEventText`
(`apps/api/(shared)/lib/pull-request/pull-request-events.ts:7-21`), que já é o padrão para eventos escritos
pelo board. Arquivo novo `apps/api/(shared)/lib/orchestrator/retry-events.ts`:

```ts
const PREVIOUS_FAILURE: Partial<Record<RunEndReason, string>> = {
    agent: "a execução anterior terminou em falha",
    dispatch_failed: "não foi possível iniciar a execução anterior",
};

export const stageRetryText = (attempt: number, max: number, endReason: RunEndReason) =>
    `Tentativa ${attempt} de ${max}: ${PREVIOUS_FAILURE[endReason] ?? "a execução anterior falhou"}. O board disparou a etapa de novo.`;
```

Contadores do board (vindos do `main`): `applyCompletion` já faz
`bumpBoardInTransaction(..., { activeRuns: nextRunId === null ? -1 : 0 })`
(`run.repository.ts:385-388`). A nova tentativa cria `nextRunId`, então o `activeRunCount` do board fica
igual e a revisão sobe, o que basta para o app ler o card com `retries` novo pela leitura incremental. Não
crie caminho de escrita do card fora dessa transação: um `update` solto não move a revisão e o app não
veria a mudança. O teste de `applyCompletion` que cobre a nova tentativa confere `activeRuns: 0`.

O detalhe da falha anterior já está na linha do tempo logo acima, no `report` do `complete_stage` (do agente
ou do runner, com o motivo do runner em `failureSummary`). O evento da tentativa diz o número e a categoria.

### 4.3 `lib/agent-contract/agent-tools.ts`

`completeStage` (`:62-79`):

```ts
endReason: event.input.runnerExit === "turn_limit" ? "turn_limit" : "agent",
```

Os outros valores de `runnerExit` (`error`, `exited`, `interrupted`) continuam `agent` e contam como falha.

### 4.4 Emuladores em portas do ambiente

`apps/api/scripts/emulator-tests.mjs`:

- `readEmulatorPorts` lê `process.env.TEST_STACK_FIREBASE_CONFIG || path.join(repoRoot, "firebase.json")`.
- O ramo `start` passa `--config <arquivo>` ao `firebase emulators:exec` quando a variável existe.
- Exporta `resolveFirebaseConfigPath(env)` puro, para o teste.

`apps/api/vitest.emulator.config.mts:5-7`: lê o mesmo caminho (mesma regra, `||` porque string vazia é
ausência).

Sem a variável, nada muda: mesmas portas de hoje.

## 5. Front-end (`apps/app`)

Sem rota, hook ou formulário novo. O card já chega com `retries` pelo DTO.

- `boards/(components)/CardRunControls.tsx:79-86`: ao lado do selo de retrabalho, com o mesmo `Badge` e as
  mesmas classes que ele tem depois do `design-overhaul` (`variant="neutral"`, `tabular-nums`):

```tsx
{card.retries > 0 && card.activeRunId !== null ? (
    <Badge className="tabular-nums" variant="neutral">
        {fillMessage(cardCopy.retryAttempt, {
            attempt: card.retries + 1,
            max: board.config.limits.maxStageRetries + 1,
        })}
    </Badge>
) : null}
```

  O selo só aparece enquanto a nova tentativa está na fila ou rodando. Depois do limite, o card mostra
  `failed` e o motivo, como hoje.
- `boards/(components)/cardRunReason.ts:48-65`: `endReason === "turn_limit"` devolve
  `fillMessage(reasonCopy.turnLimit, { turns: config.limits.maxTurnsPerStage })`.
- `boards/(components)/BoardRulesSummary.tsx:16-45`: linha `rulesCopy.stageRetries` com
  `fillMessage(rulesCopy.stageRetriesValue, { count: config.limits.maxStageRetries })`.

Estados: nada novo de vazio/erro/carregando.

## 6. i18n

`packages/internationalization/translations/apps/app/pages/common/boards.ts`:

```ts
// wizard.rules (perto de :93)
stageRetries: "Novas tentativas",
stageRetriesValue: "até {count} por etapa que falhar",

// board.card (perto de :233)
retryAttempt: "Tentativa {attempt} de {max}",

// board.card.runReason (perto de :238)
turnLimit: "A sessão passou do limite de {turns} turnos.",
```

Os textos da linha do tempo escritos pelo board (4.2) ficam na API, como os de PR. Eles são dado do evento,
não copy de UI.

## 7. Comando da pilha de teste (Parte 1)

### 7.1 Onde mora e como roda

`apps/e2e/scripts/stack.ts`, rodado com `node --experimental-strip-types --disable-warning=ExperimentalWarning`
(mesma forma do runner, `apps/runner/package.json:9`). Fica em `apps/e2e` para importar `buildStackEnv`
(`apps/e2e/support/stackEnv.ts:117`) em vez de duplicá-lo.

Para o Node resolver os imports sem bundler, `apps/e2e/support/{stackEnv,urls,paths}.ts` passam a importar
com extensão (`./paths.ts`, `./urls.ts`) e `apps/e2e/tsconfig.json` ganha `"allowImportingTsExtensions": true`
(o `noEmit: true` já está lá). O Playwright e o Vitest aceitam o import com extensão.

Scripts:

```jsonc
// apps/e2e/package.json
"stack": "node --experimental-strip-types --disable-warning=ExperimentalWarning scripts/stack.ts"

// package.json (raiz)
"stack:up": "pnpm --filter e2e stack up",
"stack:down": "pnpm --filter e2e stack down",
"stack:run": "pnpm --filter e2e stack run --"
```

### 7.2 Subcomandos

| Comando | O que faz |
|---------|-----------|
| `pnpm stack:up` | Reserva 8 portas, gera o config do emulador, sobe emuladores → API → app em background, espera cada um responder, grava o estado e imprime as URLs e as variáveis. Sai com 0 e deixa os processos rodando. |
| `pnpm stack:down` | Lê o estado do worktree, derruba os grupos de processo que ele registrou, confere que as portas pararam de responder, libera as reservas e apaga o config e o estado. Sem estado, sai com 0 e diz que não havia pilha. |
| `pnpm stack:run -- <cmd>` | Reserva as portas e gera o config, roda `<cmd>` com as variáveis de porta no ambiente, libera tudo no fim (inclusive se `<cmd>` falhar ou receber SIGINT/SIGTERM). Não sobe app nem API: serve ao `pnpm e2e` e ao `test:emulator`, que sobem os seus. |

### 7.3 Portas

Oito por pilha: `app`, `api`, `auth`, `firestore`, `firestoreWebsocket`, `storage`, `hub`, `logging`. A UI do
emulador fica desligada no config gerado (`ui.enabled: false`): o QA não usa e ela custaria mais uma porta e
memória.

Escolha:

- Com `TEST_STACK_PORT_RANGE=<início>-<fim>` no ambiente, procura só nessa faixa, a partir de um deslocamento
  aleatório (duas execuções que começam juntas não testam as mesmas portas na mesma ordem).
- Sem a variável, pede ao sistema uma porta efêmera (`listen(0)`), fecha e tenta reservá-la.
- Faixa inválida (texto malformado, início > fim, menos de 8 portas) falha antes de subir qualquer coisa,
  com mensagem que cita a variável.

Reserva (mesmo desenho de `apps/runner/src/repo-lock.ts:27-66`):

```
<os.tmpdir()>/agent-board-stack-ports/<porta>.lock/   ← mkdir atômico
    owner.json   { pid, worktree, service, reservedAt }   ← escrito ao lado e renomeado para dentro
```

1. `mkdir` do diretório da porta. `EEXIST` → lê `owner.json`; se o `pid` morreu (`process.kill(pid, 0)`,
   como `isAlive` em `apps/runner/src/lock.ts:11-18`) **ou** o `worktree` não existe mais **e** a porta não
   responde, apaga a trava e tenta de novo; senão, pula a porta.
2. Com a trava, testa se a porta está livre de fato (bind em `::` e em `127.0.0.1`). Ocupada por processo
   fora do registro (o `pnpm dev` da pessoa, por exemplo) → solta a trava e pula.
3. O dono gravado no início é o `pid` do `stack:up`. Depois do `spawn`, o `owner.json` é regravado com o
   `pid` do processo do serviço (emuladores: o do `firebase`; API e app: o do `pnpm exec next dev`), porque o
   `stack:up` termina e o serviço continua.

A função de escolha e a de reserva recebem `probe`, `isAlive`, `lockRoot` e `random` por parâmetro, para o
teste unitário não abrir socket nem tocar em `/tmp`.

### 7.4 Config do emulador por execução

Arquivo `firebase.test-stack.json` na raiz do worktree, gerado a partir do `firebase.json`:

```json
{
  "firestore": { "rules": "firestore.rules", "indexes": "firestore.indexes.json" },
  "storage": { "rules": "storage.rules" },
  "emulators": {
    "auth": { "host": "127.0.0.1", "port": 41231 },
    "firestore": { "host": "127.0.0.1", "port": 41232, "websocketPort": 41233 },
    "storage": { "host": "127.0.0.1", "port": 41234 },
    "hub": { "host": "127.0.0.1", "port": 41235 },
    "logging": { "host": "127.0.0.1", "port": 41236 },
    "ui": { "enabled": false },
    "singleProjectMode": true
  }
}
```

Fica na raiz porque o `firebase` resolve os caminhos das rules a partir da pasta do config. Comando:
`firebase emulators:start --only auth,firestore,storage --project demo-next-boilerplate --config firebase.test-stack.json`.
Cada worktree tem o seu arquivo, então duas execuções não se sobrescrevem.

`.gitignore` ganha:

```
# Test stack started by `pnpm stack:up` / `stack:run`
/firebase.test-stack.json
/.test-stack/
```

### 7.5 Ambiente cruzado

`buildStackEnv` hoje usa hosts de emulador fixos (`stackEnv.ts:27-32`, vindos de `urls.ts:19-20`). Passa a
aceitar `emulators` nas opções:

```ts
type BuildStackEnvOptions = {
    appsRoot?: string;
    urls?: StackUrls;
    emulators?: { auth: string; firestore: string; storage: string };
};
```

Sem a opção, usa os hosts de hoje. O bloco passa a incluir `FIREBASE_STORAGE_EMULATOR_HOST` quando
`emulators.storage` vem. `assertEmulatorTarget` continua rodando no fim, então a pilha nunca sobe apontando
para um projeto real.

### 7.6 Boot, prazo e nova tentativa

Por tentativa:

1. Reserva as 8 portas e gera o config.
2. Sobe emuladores (`spawn` com `detached: true`, stdout/stderr para `.test-stack/logs/emulators.log`); espera
   `http://127.0.0.1:<auth>/` responder (o Auth sobe depois do Firestore, mesmo critério de
   `apps/e2e/playwright.config.ts:69`).
3. Sobe a API (`pnpm --filter api exec next dev -p <api>`, env de `buildStackEnv("api", …)`); espera
   `<api>/health/ready`.
4. Sobe o app (`pnpm --filter app exec next dev -p <app>`); espera `<app>/pt-br/sign-in`.

Prazo por serviço: 180 s, com sondagem a cada 1 s. Processo que sai antes de responder (porta tomada entre a
escolha e o boot, `EADDRINUSE`) conta como falha na hora, sem esperar o prazo.

Falha em qualquer serviço → derruba o que essa tentativa subiu, solta todas as reservas, escolhe portas novas e
recomeça do passo 1. Até 3 tentativas. Esgotou → sai com código 1 e a mensagem:

```
stack:up: <serviço> não respondeu em <url> depois de 3 tentativas (última: <motivo>). Log: .test-stack/logs/<serviço>.log
```

A pilha inteira recomeça porque API e app guardam a URL um do outro (`CORS_ORIGIN` e `NEXT_PUBLIC_API_URL`);
trocar só a porta de um exigiria reiniciar o outro.

### 7.7 Estado e saída

`.test-stack/state.json`:

```json
{
  "worktree": "/abs/path",
  "startedAt": "2026-11-29T19:00:00.000Z",
  "attempt": 1,
  "ports": { "app": 41237, "api": 41238, "auth": 41231, "firestore": 41232, "firestoreWebsocket": 41233, "storage": 41234, "hub": 41235, "logging": 41236 },
  "pids": { "emulators": 81234, "api": 81240, "app": 81251 },
  "urls": { "app": "http://localhost:41237", "api": "http://localhost:41238" },
  "firebaseConfig": "firebase.test-stack.json"
}
```

`.test-stack/env` (para `source`) e a saída padrão trazem as mesmas linhas:

```
STACK_APP_URL=http://localhost:41237
STACK_API_URL=http://localhost:41238
E2E_APP_PORT=41237
E2E_API_PORT=41238
TEST_STACK_FIREBASE_CONFIG=/abs/path/firebase.test-stack.json
FIRESTORE_EMULATOR_HOST=127.0.0.1:41232
FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:41231
FIREBASE_STORAGE_EMULATOR_HOST=127.0.0.1:41234
```

`stack:up` com estado existente: se os `pids` estão vivos, imprime a pilha que já existe e sai com 0 (é do
próprio worktree). Se estão mortos, limpa e sobe de novo.

### 7.8 Derrubar

Para cada `pid` do estado: `process.kill(-pid, "SIGINT")` nos emuladores (o `firebase-tools` derruba o Java
destacado só com SIGINT, como anota `apps/e2e/playwright.config.ts:72-75`) e `SIGTERM` no grupo de cada
`next dev`. Espera até 15 s; quem sobrar leva `SIGKILL` no grupo. Depois confere que nenhuma das 8 portas
responde e apaga só as travas cujo `owner.json` aponta para este worktree. Nunca mata por nome de processo.

### 7.9 `pnpm e2e` e `test:emulator` com portas próprias

- `apps/e2e/support/urls.ts`: `FIRESTORE_EMULATOR_HOST`, `AUTH_EMULATOR_HOST` e `EMULATOR_UI_URL` passam a vir
  do arquivo em `TEST_STACK_FIREBASE_CONFIG` quando a variável existe; sem ela, os valores de hoje.
- `apps/e2e/playwright.config.ts:63`: o comando do emulador vira
  `pnpm emulators` ou, com a variável, `firebase emulators:start --only auth,firestore,storage --project demo-next-boilerplate --config <arquivo>`.
  `reuseExistingServer: true` fica: numa porta recém-reservada não há o que reaproveitar.
- `stack:run` exporta `E2E_APP_PORT`, `E2E_API_PORT` e `TEST_STACK_FIREBASE_CONFIG`. Uso no `/test`:
  `pnpm stack:run pnpm e2e` e `pnpm stack:run pnpm test`.
- `turbo.json`: `test:emulator` já não usa cache e roda em `envMode: loose`, então a variável chega ao script.
  Não precisa mudar.

## 8. Regras do agente (`.claude`, `kit`, `docs`)

- `.claude/agents/analista-qa.md:272-322`: a seção "Subir e derrubar o ambiente do e2e" troca os passos 1 a 4
  por `pnpm stack:up` (ler as URLs da saída ou de `.test-stack/env`), dirigir o app só nessas URLs, e
  `pnpm stack:down` no fim, inclusive em falha ou aborto. Remove "porta ocupada = ambiente do usuário,
  reutilize". Mantém o aviso do JDK 21 e o "nunca `pkill`". Suíte de emulador e e2e: `pnpm stack:run pnpm test`
  e `pnpm stack:run pnpm e2e`. Se `stack:up` esgotar as 3 tentativas, a etapa termina `failed` com a
  mensagem do comando no `summary`. O `report.md` registra as portas da saída do `stack:up` e a confirmação do
  `stack:down`. Seção "Ambiente do e2e" (`:256-257`) troca "o que reutilizou do usuário" por "portas usadas".
- `.claude/commands/test.md:134-146`: mesma troca na instrução ao agente.
- `docs/review-checklist.md:210-226`: a lista "Portas" passa a cobrar `stack:up`/`stack:down` e "nunca
  reutilizou porta ocupada".
- Bloco `board-mode` de `.claude/commands/test.md:19-30` e de `kit/commands/test.md` (idênticos; o
  `kit/apply.mjs` copia o bloco): uma linha nova:
  `- Nunca reutilize uma porta ocupada: suba a sua própria pilha em portas livres e derrube só o que você subiu.`
- `docs/SETUP.md:297-308`: parágrafo curto sobre `pnpm stack:up`/`stack:down`/`stack:run` e
  `TEST_STACK_PORT_RANGE`.
- `docs/board/ARCHITECTURE.md:53-54`: `failed` → nova tentativa automática até `limits.maxStageRetries`;
  `timeout`, limite de turnos, `no_runner` e `no_credential` não repetem.
- `docs/board/CONTRACT.md:57`: `complete_stage` ganha `runnerExit?` (preenchido pelo runner).
- `docs/board/IMPORT.md:47-48`: linha `limits.maxStageRetries | 1 | 0–3; 0 desliga`.
- `.kanban/board.yml` e `kit/.kanban/board.yml`: `maxStageRetries: 1 # novas tentativas automáticas por etapa que falha; 0 desliga`.

## 9. Runner (`apps/runner`)

`apps/runner/src/run-job.ts:427-439`: o `complete_stage` que o runner envia passa a levar
`runnerExit: outcome.exit`. Nada mais muda no runner (a faixa de portas por execução está fora do corte).

## 10. Autorização e segurança

- `runnerExit` só reduz novas tentativas: um agente que o preencha à toa só deixa de ganhar a nova tentativa.
  Não abre nenhuma ação.
- A nova tentativa herda `triggeredBy` da execução anterior, então roda com o executor e a credencial da
  mesma pessoa (`pumpBoard` escolhe por `triggeredBy`, `orchestrator.ts:360-385`). Não há escalada.
- O config gerado e o estado ficam no worktree e no `.gitignore`; não carregam segredo. `buildStackEnv` zera as
  credenciais do Firebase e força o projeto `demo-` (`stackEnv.ts:39-53`, `:139`).
- As travas ficam em `os.tmpdir()`, que no macOS é por usuário. Runners da mesma máquina rodam com o mesmo
  usuário.

## 11. Testes

Todos unitários, no nível mais barato. Nenhum novo exige emulador.

| Arquivo | Nível | O que prova |
|---------|-------|-------------|
| `packages/kanban-contract/__tests__/cardState.test.ts` | função pura | `failed` + `retryable` abaixo do limite → `queued` na mesma etapa com `retries + 1`; no limite → `failed`; `maxStageRetries: 0` → `failed`; `retryable` ausente → `failed`; `success`/`needs_rework` zeram `retries`; `needs_input` mantém |
| `packages/kanban-contract/__tests__/run.test.ts` | função pura | `isRetryableFailure` verdadeiro só para `failed` com `agent`/`dispatch_failed`; falso para `timeout`, `turn_limit`, `no_runner`, `no_credential`, `stopped` e para `needs_input`/`needs_rework`/`success` |
| `packages/kanban-contract/__tests__/boardConfig.test.ts` | schema | `limits.maxStageRetries` ausente → 1; 0 aceito; 4 e -1 recusados |
| `packages/kanban-contract/__tests__/agentContract.test.ts` | schema | `complete_stage` com e sem `runnerExit`; valor fora de `RUNNER_EXITS` recusado |
| `apps/api/__tests__/orchestratorDecide.test.ts` | função pura | `planCompletion` com `endReason: "agent"` → `next.trigger: "retry"` e `card.retries: 1`; `timeout`/`no_runner` → `failed` sem `next`; etapa `spec` repete; ciclo `running` continua (`cycleItem: null`); `planTrigger` grava `retries: 0` |
| `apps/api/__tests__/orchestratorTick.test.ts` | rota/orquestrador com repositório mockado | `completeRun` de uma nova tentativa grava o evento "Tentativa 2 de 2" e não chama `openPullRequestOnEntry` |
| `apps/api/__tests__/agentToolsRoutes.test.ts` | rota com `vi.mock` | `complete_stage` com `runnerExit: "turn_limit"` chega a `completeRun` com `endReason: "turn_limit"`; sem o campo, `agent` |
| `apps/api/__tests__/emulatorTests.test.ts` (novo, ou junto do existente de `planEmulatorRun`) | função pura | `resolveFirebaseConfigPath` com variável, sem variável e com string vazia |
| teste do mapper do card (o que já cobre `reworkLoops`) | mapper | documento sem `retries` → 0; com 2 → 2 |
| `apps/app/__tests__/cardRunReason.test.ts` (ou o existente) | função pura | `turn_limit` devolve o texto com o limite de turnos |
| `apps/app/__tests__/CardRunControls.test.tsx` (se existir; senão o selo fica para o `/test`) | componente | selo aparece com `retries > 0` e execução ativa; some sem execução ativa |
| `apps/e2e/__tests__/stackPorts.test.ts` (novo) | função pura com `probe`/`isAlive`/`lockRoot` injetados | faixa parseada e recusada; duas reservas simultâneas nunca pegam a mesma porta; trava de `pid` morto é retomada; trava de dono vivo é pulada; porta ocupada fora do registro é pulada |
| `apps/e2e/__tests__/stackConfig.test.ts` (novo) | função pura | config gerado copia rules/indexes, troca as 6 portas, desliga a UI |
| `apps/e2e/__tests__/stackEnv.test.ts` (existente) | função pura | `emulators` nas opções muda os hosts; sem a opção, hosts de hoje |
| `apps/runner/__tests__` (o que cobre `runJob`/`failureSummary`) | função pura/mocks | `complete_stage` do runner leva `runnerExit` |

O boot real (subir duas pilhas, porta tomada à força) não tem teste automatizado: o objeto é processo
externo, e o `/test` mede isso como critério (seção 12).

## 12. O que o `/test` vai percorrer

Diff com superfície de runtime em `apps/app` (selo e motivo) e tooling de execução.

1. Duas pilhas: `pnpm stack:up` em dois worktrees (ou dois cards em Testando ao mesmo tempo). Registrar as
   portas das duas saídas, abrir `STACK_APP_URL` de cada uma, fazer login no emulador, e confirmar com
   `pnpm stack:down` + `lsof -iTCP -sTCP:LISTEN -P` que nenhuma das 16 portas sobra.
2. Pilha do usuário de pé: com `pnpm dev` em 3000/3002 em outro checkout, `pnpm stack:up` sobe em outras
   portas e `stack:down` não derruba 3000/3002.
3. Porta tomada: com `TEST_STACK_PORT_RANGE` estreita e um `nc -l` ocupando uma porta dela depois da escolha
   (ou um processo escutando na primeira porta da faixa), o comando troca de porta e sobe.
4. Falha definitiva: faixa com todas as portas ocupadas → saída 1 com a mensagem que nomeia o serviço.
5. `pnpm stack:run pnpm test` e `pnpm stack:run pnpm e2e` verdes com as portas fixas ocupadas.
6. Sem variável: `pnpm emulators`, `pnpm e2e` e `pnpm --filter api test:emulator` nas portas de hoje.
7. Nova tentativa no board: com o executor `fake` (`pnpm --filter api fake-executor` ou o modo de teste
   do orquestrador), uma etapa que termina `failed` volta para a fila; a linha do tempo mostra "Tentativa 2 de 2"
   e o card mostra o selo enquanto roda; a segunda falha deixa `failed` com "Rodar de novo". Repetir com
   `timeout` e conferir que não há nova tentativa.
8. Selo e motivo em light, dark e 390 px.

## 13. Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **Pilha de teste sobe em portas livres e devolve as URLs**
  `pnpm stack:up` reserva oito portas livres, gera `firebase.test-stack.json` na raiz do worktree, sobe
  emuladores, API e app nessa ordem e só termina quando os três respondem. A saída e `.test-stack/env` trazem
  `STACK_APP_URL`, `STACK_API_URL`, as portas `E2E_*` e os hosts dos emuladores; `.test-stack/state.json` traz
  portas e PIDs. O app consegue falar com a API (CORS aceita a origem do app) e o login no emulador funciona
  com o projeto `demo-next-boilerplate`.

- [ ] **Faixa de portas pelo ambiente**
  Com `TEST_STACK_PORT_RANGE=<início>-<fim>`, todas as portas escolhidas ficam dentro da faixa. Faixa
  malformada, invertida ou com menos de oito portas faz o comando sair com código 1 antes de subir qualquer
  processo, com mensagem que cita a variável. Sem a variável, o comando usa portas efêmeras do sistema.

- [ ] **Duas execuções simultâneas nunca pegam a mesma porta**
  A reserva usa `mkdir` atômico em `<tmpdir>/agent-board-stack-ports/<porta>.lock`. Duas execuções que
  começam no mesmo segundo terminam com conjuntos de portas disjuntos. Uma trava cujo dono morreu é retomada;
  uma trava de dono vivo é pulada; uma porta ocupada por processo fora do registro (como o `pnpm dev` da
  pessoa) é pulada.

- [ ] **Troca de porta e nova tentativa no boot**
  Se um serviço sai antes de responder ou não responde em 180 s, o comando derruba o que aquela tentativa
  subiu, solta as reservas, escolhe portas novas e tenta de novo, até três vezes. Depois da terceira, sai com
  código 1 e a mensagem nomeia o serviço, a URL esperada, o último motivo e o caminho do log.

- [ ] **Derrubar libera tudo e só o que é do worktree**
  `pnpm stack:down` encerra os grupos de processo registrados (SIGINT nos emuladores, SIGTERM no `next dev`,
  SIGKILL depois de 15 s), confere que as oito portas pararam de responder, apaga só as travas deste worktree,
  o config gerado e o estado. Sem estado, sai com 0 e diz que não havia pilha. A pilha de outro worktree e o
  `pnpm dev` da pessoa continuam de pé.

- [ ] **Pilha já existente no mesmo worktree**
  `pnpm stack:up` com estado de PIDs vivos imprime a pilha existente e sai com 0, sem subir outra. Com estado
  de PIDs mortos, limpa e sobe uma pilha nova.

- [ ] **`stack:run` para e2e e suíte de emulador**
  `pnpm stack:run pnpm e2e` e `pnpm stack:run pnpm test` rodam com app, API e emuladores em portas reservadas,
  passam com 3000, 3002, 8080, 9099 e 9199 ocupadas, e liberam reservas e config no fim, inclusive quando o
  comando falha ou recebe Ctrl+C.

- [ ] **Sem o comando novo, tudo nas portas de hoje**
  Sem `TEST_STACK_FIREBASE_CONFIG`, `pnpm dev`, `pnpm emulators`, `pnpm e2e` e `test:emulator` usam 3000,
  3002, 9099, 8080, 9199 e 4001. A suíte e2e e o `test:emulator` continuam passando no CI sem mudança de
  workflow.

- [ ] **Config gerado fora do git**
  `firebase.test-stack.json` e `.test-stack/` estão no `.gitignore`; `git status` depois de `stack:up` não
  mostra nenhum dos dois.

- [ ] **`analista-qa` e `/test` usam a pilha própria**
  As instruções do agente e do comando não mandam mais reutilizar porta ocupada. O `report.md` de um `/test`
  registra as portas usadas e a confirmação do `stack:down`. Se `stack:up` esgota as tentativas, a etapa
  termina `failed` com a mensagem do comando.

- [ ] **Limite de novas tentativas no `board.yml`**
  `limits.maxStageRetries` aceita 0 a 3 e vale 1 quando ausente; valor fora da faixa é recusado pelo schema
  como os outros limites. A tela de regras do board mostra o valor.

- [ ] **Etapa que falha volta sozinha para a fila**
  Quando qualquer etapa (`spec`, análise, desenvolvimento, revisão, teste, PR) termina com `failed` informado
  pelo agente, pelo runner em nome dele (erro, saída sem `complete_stage`, Ctrl+C no runner) ou por falha de
  despacho, e `retries < maxStageRetries`, o card fica na mesma etapa em `queued`, `retries` sobe em 1 e uma
  execução nova é criada com `trigger: retry`, o mesmo `triggeredBy` e o mesmo ciclo. Dentro de um ciclo, o
  item continua `running`.

- [ ] **Falhas que nunca repetem**
  `timeout`, limite de turnos (`runnerExit: turn_limit` → `endReason: turn_limit`), `no_runner` e
  `no_credential` deixam o card em `failed` sem nova tentativa. Parada pelo board (`stopped`), `needs_input` e
  `needs_rework` seguem as regras de hoje e não mexem no contador.

- [ ] **Depois do limite, `failed` como hoje**
  Esgotadas as novas tentativas, o card fica `failed` com o motivo da última execução e o botão "Rodar de
  novo". Rodar de novo zera `retries`. Com `maxStageRetries: 0`, o comportamento é idêntico ao atual.

- [ ] **Linha do tempo mostra cada tentativa**
  Cada nova tentativa grava um evento do autor `agent-board` com "Tentativa N de M" e a categoria da falha
  anterior, logo depois do relatório da execução que falhou. Duas falhas seguidas com limite 1 deixam dois
  relatórios e um evento de tentativa.

- [ ] **Card mostra a tentativa em curso**
  Enquanto a nova tentativa está na fila ou rodando, o card mostra o selo "Tentativa N de M" ao lado do selo de
  retrabalho, em light, dark e 390 px. Sem execução ativa, o selo some. O motivo "A sessão passou do limite de
  {turns} turnos." aparece num card `failed` por limite de turnos.

- [ ] **Regra do `kit`**
  O bloco `board-mode` de `kit/commands/test.md` (e o espelho em `.claude/commands/test.md`) diz para nunca
  reutilizar porta ocupada, subir a própria pilha e derrubar só o que subiu.

## 14. Blueprint: ordem de implementação e commits

Um commit por pacote/app, na ordem de dependência. Testes vão no commit que cobrem.

1. `feat(kanban-contract): add automatic stage retries to the transition rules`
   `boardConfig.ts` (`maxStageRetries`), `cardState.ts` (`retries`, `retryable`, `canRetryStage`), `run.ts`
   (`turn_limit`, `retry`, `isRetryableFailure`) e testes.
2. `feat(kanban-contract): let the runner report its exit on complete_stage`
   `agentContract.ts` (`runnerExit`) e teste.
3. `feat(sdk): expose stage retries on the card`
   `types/board/card.ts`.
4. `feat(api): retry failed stages from the orchestrator`
   `decide.ts`, `orchestrator.ts`, `retry-events.ts`, `run.repository.ts` (`FinishResult`), `card.mapper.ts`,
   `card-sync.ts`, `spec-draft.ts`, testes de decide/tick/mapper.
5. `feat(api): map the runner turn limit to its own end reason`
   `agent-tools.ts` e teste de rota.
6. `feat(api): read emulator ports from the generated firebase config`
   `emulator-tests.mjs`, `vitest.emulator.config.mts` e teste.
7. `feat(runner): send the session exit with the stage report`
   `run-job.ts` e teste.
8. `feat(app): show the automatic retry on the card`
   `CardRunControls.tsx`, `cardRunReason.ts`, `BoardRulesSummary.tsx` e testes.
9. `feat(internationalization): add retry and turn limit copy`
   `boards.ts`.
10. `feat(e2e): start an isolated test stack on reserved ports`
    `scripts/stack.ts` e módulos auxiliares (`scripts/stackPorts.ts`, `scripts/stackConfig.ts`), extensões
    de import em `support/*.ts`, `tsconfig.json`, `package.json`, testes.
11. `feat(e2e): run the suite against the generated emulator config`
    `support/urls.ts`, `support/stackEnv.ts` (opção `emulators`), `playwright.config.ts`.
12. `chore: expose the test stack commands and ignore their files`
    `package.json` raiz, `.gitignore`.
13. `docs(claude): make the QA agent use its own test stack`
    `.claude/agents/analista-qa.md`, `.claude/commands/test.md`, `docs/review-checklist.md`.
14. `docs(kit): forbid reusing busy ports in the test stage`
    `kit/commands/test.md`, `kit/.kanban/board.yml`, `.kanban/board.yml`.
15. `docs: document test stack ports and stage retries`
    `docs/SETUP.md`, `docs/board/ARCHITECTURE.md`, `docs/board/CONTRACT.md`, `docs/board/IMPORT.md`.
16. `docs(features): melhora-na-etapa-de-testes`

Env nova (nenhuma em produção):

| Variável | Quem lê | Default |
|----------|---------|---------|
| `TEST_STACK_PORT_RANGE` | `apps/e2e/scripts/stack.ts` | ausente → portas efêmeras |
| `TEST_STACK_FIREBASE_CONFIG` | `stack.ts` (escreve), `emulator-tests.mjs`, `vitest.emulator.config.mts`, `apps/e2e/support/urls.ts`, `playwright.config.ts` | ausente → `firebase.json` |

## 15. Riscos

- Memória: duas pilhas são dois `next dev` duplos e dois JVM de emulador. O `/test` mede o pico com dois
  cards juntos e registra no `report.md`.
- Processo órfão: se o agente não chamar `stack:down` (sessão morta, runner apaga o worktree), os processos
  ficam escutando e as travas continuam com dono vivo. A trava é retomada quando o `pid` morre ou quando o
  worktree some e a porta para de responder, mas nada mata o processo órfão. Fica como pendência para o runner
  (derrubar a pilha do worktree antes de removê-lo), fora deste corte.
- `next dev` duas vezes no mesmo diretório: o Next 16 (`apps/app/package.json:31`) pode recusar um segundo
  `next dev` na mesma pasta de app. O runner usa um worktree por execução, então o caso do board não é
  afetado. Rodar `/test` à mão no mesmo checkout em que o `pnpm dev` da pessoa está de pé pode falhar no boot
  da API ou do app; a mensagem de falha do `stack:up` aponta o log. O `/test` verifica esse caso
  (seção 12, item 2, feito a partir de outro checkout).
- `--experimental-strip-types` imprime aviso e exige imports com extensão; o runner já roda assim.
- Nova tentativa esconde falha intermitente: cada tentativa deixa o relatório da execução e o evento
  "Tentativa N de M" na linha do tempo.
- Repetir uma etapa que já fez commit e push parte do estado novo da branch, como o "Rodar de novo" de hoje.

## Decisões tomadas sem você

| # | Decisão | Regra | Produto/nome visível |
|---|---------|-------|----------------------|
| D1 | Chave do limite `limits.maxStageRetries`, 0 a 3, padrão 1 (o teto 3 segue o estilo de `maxReworkLoops`, que tem teto 5). | spec (padrão 1, 0 desliga) + repo_pattern | sim (chave do `board.yml`) |
| D2 | Contador `retries` no documento do card e no `CardDTO`, ao lado de `reworkLoops`; zera em sucesso, retrabalho e em todo disparo feito por pessoa ou ciclo. | repo_pattern | não |
| D3 | Contam como falha: `outcome: failed` com `endReason` `agent` (agente ou runner em nome dele, inclusive erro e Ctrl+C no runner) ou `dispatch_failed`. Não contam: `timeout`, `turn_limit`, `no_runner`, `no_credential`, `stopped`, `needs_input`, `needs_rework`. | spec | não |
| D4 | O runner manda `runnerExit` opcional no `complete_stage` e a API traduz `turn_limit` para um `endReason` novo. Sem isso, a falha por limite de turnos seria repetida, contra o "fora do corte". | least_impact | não |
| D5 | Nova trigger `retry` na execução repetida; abrir PR só em `transition`. | repo_pattern | não |
| D6 | Texto da tentativa na linha do tempo escrito pela API, autor `agent-board`, como os eventos de PR: "Tentativa N de M: <categoria>. O board disparou a etapa de novo." | repo_pattern | sim (texto na linha do tempo) |
| D7 | Selo "Tentativa N de M" no card só enquanto a nova tentativa está ativa, ao lado do selo "Volta N de M"; motivo novo para `turn_limit`; linha "Novas tentativas" nas regras do board. | repo_pattern | sim (copy de UI) |
| D8 | Comando em `apps/e2e/scripts/stack.ts`, rodado com `--experimental-strip-types`, para reaproveitar `buildStackEnv`; atalhos `pnpm stack:up`, `stack:down`, `stack:run` na raiz. | repo_pattern (runner) | sim (nome do comando) |
| D9 | Variáveis `TEST_STACK_PORT_RANGE` (faixa `início-fim`) e `TEST_STACK_FIREBASE_CONFIG` (caminho do config gerado, lido por e2e e `test:emulator`). | least_impact | não |
| D10 | Reserva por `mkdir` atômico em `os.tmpdir()/agent-board-stack-ports/<porta>.lock` com `owner.json` e retomada de dono morto, copiando o desenho de `repo-lock.ts`. | spec + repo_pattern | não |
| D11 | Config do emulador gerado em `firebase.test-stack.json` na raiz do worktree (as rules resolvem relativo ao config), UI do emulador desligada, hub/logging/websocket com porta própria. | least_impact | não |
| D12 | Falha de boot recomeça a pilha inteira com portas novas (até 3 vezes), porque API e app guardam a URL um do outro. Prazo de 180 s por serviço. | least_impact | não |
| D13 | `stack:up` num worktree que já tem pilha viva devolve a pilha existente em vez de recusar. | least_impact | não |

## Perguntas em aberto

Nenhuma.

## Referências não lidas

Nenhuma. As duas referências externas da spec (Playwright `webServer`, portas do Firebase Emulator Suite)
não foram abertas; as decisões apoiadas nelas foram conferidas no código (`playwright.config.ts`, `firebase.json`).
