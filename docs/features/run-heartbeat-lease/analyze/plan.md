# Plano: etapa encerrada quando o runner para de dar sinal

Spec de origem: [`spec.md`](../spec.md) (approved em 2026-12-01).
Planejado dentro de um `/cycle` autônomo: as decisões abertas foram tomadas pela política
(`.claude/cycle-policy.md`), pela recomendação da spec, pelo padrão do repo e pelo menor raio de impacto, e
estão registradas em "Perguntas em aberto".

## Etapa 1: análise

### 1. Contexto

Hoje uma run local que perde o runner no meio da etapa (notebook dormiu, processo morreu) fica `running` até o
`deadlineAt`. O tick só fecha a run pelo prazo (`decide.ts:715-723`, `findExpired`, chamado em
`orchestrator.ts:667-676` com `endReason: "timeout"`). O prazo é `stageTimeoutMinutes`, 45 min por padrão
(`decide.ts:730-735`). Antes do claim já existe a tolerância de 4 min que fecha com `no_runner`
(`runner-claim.ts:57-67`, `orchestrator.ts:679-691`). Depois do claim não existe nada equivalente.

O heartbeat chega a cada 30 s (`RUNNER_HEARTBEAT_MS`, `packages/kanban-contract/src/runner.ts:16`). A rota
(`apps/api/app/(routes)/runner/runs/[runId]/heartbeat/route.ts:14-37`) chama `runnerRepository.recordTurns`, que
grava `{ turns, updatedAt }` sempre que a run está ativa (`runner.repository.ts:452-477`). A run não guarda o
horário do último heartbeat como campo próprio (`run.mapper.ts:27-69`).

**Objetivo:** a run local que fica 3 minutos sem heartbeat é encerrada no próximo tick com o motivo
`runner_lost`, que admite nova tentativa como `no_runner`. O card mostra "o runner parou de responder" e um runner
que volta depois disso não escreve nada no card.

**Corte de MVP (o da spec, sem mudança):**

1. A run guarda `lastHeartbeatAt`, gravado na mesma escrita que o heartbeat já faz.
2. O tick encerra a run `running` local, já pega por um runner, sem sinal há mais de `RUN_HEARTBEAT_LOST_MS`
   (3 min), com `endReason: "runner_lost"`, que entra em `RETRYABLE_END_REASONS`.
3. O card (motivo da falha e evento de nova tentativa) mostra o texto próprio em vez de "tempo esgotado".
4. Um runner que volta recebe `active: false` no heartbeat (já acontece) e o aviso de fim dele não gera nota
   no card.

**Fora de escopo:** janela configurável no `board.yml`; retomar a sessão com `--resume`; texto do motivo
dentro da notificação (ver P3); mudança no runner (`apps/runner`); scheduler fora da leitura do board.

**Apps impactados:** `packages/kanban-contract`, `apps/api`, `apps/app`, `packages/internationalization`.
`packages/sdk` não muda de arquivo: `RunDTO.endReason` e `DiscoveryDTO.endReason` já são `RunEndReason`
importado do contrato (`packages/sdk/src/types/board/run.ts:4,33`, `discovery.ts:10,44`), então o motivo novo
chega sozinho.

**Papel no board:** N/A. Nada novo é exposto a pessoas; quem fecha a run é o tick, que já roda dentro das
leituras do board.

**Dependências externas e env:** nenhuma.

### 1.1 Fontes

- Spec lida por completo. A referência do GitHub Docs que ela cita serve de paralelo, não de número; não foi
  relida.
- Divergência de número de linha: a spec cita `orchestrator.ts:670-679` para o `timeout`; hoje o trecho está em
  `orchestrator.ts:667-676`, e a condição em `decide.ts:715-723`.

### 2. Dados (Firestore)

Coleção existente `run` (`RUN_TABLE`, `run.mapper.ts:22`). Campo novo:

| Campo | Tipo | Default | `null`? | Justificativa |
|-------|------|---------|---------|---------------|
| `lastHeartbeatAt` | `Timestamp` no documento, ISO no `RunRecord` | `null` em `newRunDocument` | sim, até o primeiro heartbeat | Último sinal do runner, separado de `updatedAt`, que outras escritas também mexem. Nome espelha `lastSeenAt` do runner. Alternativa considerada: `heartbeatAt`. |

- Ownership: a run é de um board; o tick já filtra por board (`liveRunsOf`, `orchestrator.ts:637-649`).
- Consultas: nenhuma nova. O tick já lê as runs ativas do board (`runRepository.listActiveByBoard`) e filtra
  em memória, como `findExpired` e `findUnclaimed` fazem. **Sem índice novo.**
- Documentos antigos: runs criadas antes do deploy não têm o campo. O mapper lê ausente como `null`. Para não
  derrubar uma run que estava viva no momento do deploy, o último sinal é
  `max(claimedAt, lastHeartbeatAt ?? updatedAt)`. Hoje cada heartbeat já escreve `updatedAt`
  (`runner.repository.ts:470`), então `updatedAt` é um substituto fiel para essas runs.
- Escrita: o campo entra no `transaction.update` que `recordTurns` já faz. Nenhuma escrita a mais por
  heartbeat (ver P2).

### 3. Contrato (`@repo/kanban-contract` e `@repo/sdk`)

- `RUN_END_REASONS` ganha `"runner_lost"` (`run.ts:19-30`).
- `RETRYABLE_END_REASONS` ganha `"runner_lost"` (`run.ts:50-55`).
- Constante nova `RUN_HEARTBEAT_LOST_MS = 180_000` em `run.ts`, com o valor literal. Ela não pode importar
  `RUNNER_ONLINE_WINDOW_MS` de `runner.ts`: `runner.ts:3` já importa `RUN_KINDS` de `run.ts`, e o import de
  volta criaria ciclo. O arquivo `runner.ts` também é de outra spec nesta rodada.
- SDK: sem arquivo alterado (ver acima). Quem quebra: todo `Record<RunEndReason, …>` exaustivo. Só há um, o
  dicionário `failed` da descoberta, indexado por `endReason` em `DiscoveryNotices.tsx:30`; ele precisa da
  chave nova para o typecheck passar.

### 4. API

#### 4.1 Rotas

Nenhuma rota nova. Duas rotas existentes mudam de comportamento sem mudar de contrato:

- `POST /runner/runs/[runId]/heartbeat`: sem mudança no handler; o repositório passa a gravar
  `lastHeartbeatAt`. Resposta continua `{ data: { active } }`. Para uma run já fechada por `runner_lost`,
  `active: false`, e o runner já para a sessão ao ver isso (`apps/runner/src/supervisor.ts:129-140`).
- `POST /runner/runs/[runId]/finish`: hoje, com `recorded: true` e `kind: "card"`, anexa uma nota `update` na
  linha do tempo do card (`finish/route.ts` trecho `appendAgentEvent`). Para uma run cujo `endReason` é
  `runner_lost`, a nota deixa de ser escrita. O resto continua: grava `runnerFinishedAt`, libera o runner e
  responde `{ data: { recorded } }`.

#### 4.2 Validação

N/A. Sem input novo.

#### 4.3 Persistência

- `run.mapper.ts`: `RunRecord.lastHeartbeatAt: string | null`; `newRunDocument` grava `null`; `toDTO` lê com
  `instantOrNull`. `toRunDTO` não expõe o campo.
- `runner.repository.ts` `recordTurns`: `transaction.update(ref, { turns, lastHeartbeatAt: now, updatedAt: now })`
  quando `run.active`; devolve a run com `lastHeartbeatAt: now.toISOString()`.

#### 4.4 Orquestrador

- `runner-claim.ts`: função nova `findLost(runs, now)`, ao lado de `findUnclaimed`, mesmo estilo.
- `orchestrator.ts` `tick`: depois do laço de `findUnclaimed`, um laço igual para `findLost` que pula ids já
  encerrados e chama `endRun({ outcome: "failed", endReason: "runner_lost" })`. `endRun` já despacha card ou
  descoberta (`orchestrator.ts:244-262`); o card passa por `completeRun` → `planCompletion`, que agenda a nova
  tentativa via `isRetryableFailure` (`decide.ts:563-565`).
- `retry-events.ts`: `PREVIOUS_FAILURE.runner_lost = "o runner parou de responder na execução anterior"`.
  Esse texto vai para o evento "Tentativa N de M" da linha do tempo do card.

#### 4.5 Erros

Nenhum `error.code` novo. Nenhuma entrada nova em `apiErrors`.

### 5. Front (`apps/app`)

- `cardRunReason.ts` `failureReason`: ramo `runner_lost` → `reasonCopy.runnerLost`. O motivo aparece quando o
  card fica `failed` (tentativas esgotadas). Durante as tentativas, o card mostra a fila e o evento de nova
  tentativa traz o texto do `retry-events.ts`.
- `DiscoveryNotices.tsx`: sem mudança de código; lê `copy.failed[endReason]`, que ganha a chave.
- Sem rota, hook, `queryKey`, formulário ou tabela novos.

### 5.4 i18n

Arquivo `packages/internationalization/translations/apps/app/pages/common/boards.ts`. Não dá para ficar num
bloco próprio: os dois textos vivem em blocos existentes, indexados pelo código. São duas linhas novas, nada
mais é tocado.

```
board.card.runReason.runnerLost: "O runner parou de responder no meio da etapa. Confira se a máquina está ligada e rode de novo."
discoveries.detail.failed.runner_lost: "O runner parou de responder no meio da descoberta. Confira se a máquina está ligada e comece de novo."
```

(O caminho exato do segundo é o bloco `failed` em `boards.ts:645-664`.)

### 6. Autorização e segurança

- O token da run fechada: o guard do agente já recusa toda ferramenta com `409 AGENT_RUN_CLOSED` quando
  `!ctx.run.active`, e trata `complete_stage` repetido como `{ ignored: true }` (`agent-tools.ts:186-195`;
  `discovery-tools.ts:146`; upload de artefato em `card-event.repository.ts:234`). Então uma sessão do Claude que
  acorda depois da janela não escreve no card. O único caminho que ainda escrevia era a nota do `finish` do
  runner, coberta em 4.1.
- O `tokenHash` não é apagado ao fechar (ver P4).
- Corrida entre o tick e um heartbeat atrasado: `finishOnCard` é transacional e ignora um segundo fechamento;
  `recordTurns` só grava em run ativa. O pior caso é um runner vivo com rede ruim perder a run, risco aceito pela
  spec e mitigado pela janela de 6 heartbeats.
- Risco operacional registrado: depois do `runner_lost`, a nova tentativa pode ser pega por outro runner na
  mesma branch enquanto a sessão antiga, se voltou, ainda não viu o `active: false` (até 30 s). A sessão antiga
  pode dar push nesse intervalo. Não muda o card; fica para o `/review` avaliar se vale tratar depois.

### 7. Testes

Todos unitários, sem emulador: o comportamento novo é lógica pura (filtro de runs, mapa de motivos) ou
handler com repositório mockado.

| Nível | Arquivo | O que prova |
|-------|---------|-------------|
| contrato | `packages/kanban-contract/__tests__/run.test.ts` | `runner_lost` é retentável; entra na lista do `it` de `isRetryableFailure` (`:167-190`). |
| mapper | `apps/api/__tests__/runMapper.test.ts` | Run nova lê `lastHeartbeatAt: null`; `Timestamp` vira ISO; documento antigo sem o campo lê `null`. |
| lógica | `apps/api/__tests__/runnerClaim.test.ts` | `findLost`: pega run local pega e sem sinal há 3 min + 1 ms; ignora run com heartbeat recente, sem `runnerId`, de executor `fake`/`cloud`, inativa ou `queued`; usa `updatedAt` quando `lastHeartbeatAt` é `null`; respeita `claimedAt` recente. |
| orquestrador | `apps/api/__tests__/orchestratorTick.test.ts` | O tick fecha com `runner_lost` só a run silenciosa e não fecha duas vezes uma run que também venceu o prazo. Segue o caso `no_runner` de `:185-202`. |
| retry | `apps/api/__tests__/orchestratorRetry.test.ts` | O evento de nova tentativa traz o texto de `runner_lost`. |
| rota | `apps/api/__tests__/runnerRoutes.test.ts` | `finish` de run com `endReason: "runner_lost"` responde `recorded: true` e não chama `appendAgentEvent`. |
| app | `apps/app/__tests__/cardRunActions.test.tsx` | `cardRunReason` devolve `runReason.runnerLost` para card `failed` com esse motivo (ao lado do caso `runnerOutdated`, `:216`). |
| fixtures | `apps/api/__tests__/runnerFixtures.ts`, `orchestratorDecide.test.ts`, `cardRunsRoutes.test.ts`, `runMapper.test.ts` | Ganham `lastHeartbeatAt: null` para continuar tipando como `RunRecord`. |

A gravação de `lastHeartbeatAt` dentro da transação de `recordTurns` não ganha teste novo no emulador: é uma
chave a mais num `update` que já tem cobertura em `orchestratorRuns.emulator.test.ts:840`. Se o
`desenvolvedor` quiser, uma asserção nesse teste existente prova a serialização do `Timestamp`, que o
unitário do mapper não prova.

### 8. O que o `/test` vai percorrer

O diff de UI é só copy num texto que já existe. Uma passada curta:

- **Motivo no card:** card em `failed` com `lastRun.endReason = "runner_lost"` mostra o texto novo na coluna
  e na página do card, light, dark e mobile. Como produzir: rodar o runner local contra o emulador
  (`pnpm emulators`, `pnpm seed`, `pnpm dev`, runner registrado), disparar uma etapa, matar o processo do runner
  depois do claim e ler o board 3 minutos depois. Para chegar a `failed` sem esperar todas as tentativas,
  ajustar `maxStageRetries` para 0 na configuração do board.
- **Nova tentativa:** com tentativas disponíveis, a linha do tempo mostra "Tentativa 2 de N: o runner parou de
  responder na execução anterior" e o card volta para a fila.
- **Runner que volta:** reiniciar o runner depois do fechamento; a linha do tempo não ganha a nota de fim dele.
- **Sem browser:** os casos de API são cobertos pelos unitários acima.

### 9. Critérios de aceite (rascunho para o `/test`)

- Run local pega por um runner e sem heartbeat há mais de 3 min sai de `running` no próximo tick com
  `outcome: failed` e `endReason: runner_lost`.
- Run com heartbeat há menos de 3 min continua rodando, mesmo com o prazo longe ou perto.
- Run ainda não pega continua seguindo a regra de `no_runner` (4 min), sem mudança.
- Runs `fake` e `cloud` nunca fecham por `runner_lost`.
- Com tentativas restantes, o card volta para a fila com a espera de `retryBackoffMs` e o evento traz o texto
  novo; sem tentativas, o card fica `failed` com o motivo traduzido.
- Run que vence o prazo e também está silenciosa fecha uma vez, com `timeout`.
- Heartbeat de run fechada responde `active: false` e não grava nada; o `finish` desse runner responde 200 e
  não escreve nota no card; ferramentas do agente com o token antigo recebem `409 AGENT_RUN_CLOSED`.
- Run que estava rodando no deploy (sem `lastHeartbeatAt`) não fecha enquanto `updatedAt` estiver fresco.
- Descoberta local que perde o runner termina com o texto novo em "A descoberta não terminou".

## Etapa 2: blueprint

### 10.1 Contrato

```ts
// packages/kanban-contract/src/run.ts
export const RUN_END_REASONS = [
    "agent",
    "timeout",
    "dispatch_failed",
    "stopped",
    "no_runner",
    "no_credential",
    "turn_limit",
    "runner_outdated",
    "cloud_unauthorized",
    "cloud_rate_limited",
+   "runner_lost",
] as const;

+const HEARTBEAT_LOST_MINUTES = 3;
+/** A claimed run with no heartbeat for this long lost its runner; six heartbeats fit in it. */
+export const RUN_HEARTBEAT_LOST_MS = HEARTBEAT_LOST_MINUTES * 60_000;

const RETRYABLE_END_REASONS: ReadonlySet<RunEndReason> = new Set([
    "agent",
    "dispatch_failed",
    "timeout",
    "no_runner",
+   "runner_lost",
]);
```

### 10.2 Persistência

Documento `run/{id}` depois do primeiro heartbeat (só o que muda):

```json
{
  "status": "running",
  "executor": "local",
  "runnerId": "runnerA",
  "claimedAt": "<Timestamp 2026-12-02T03:00:00Z>",
  "turns": 12,
  "lastHeartbeatAt": "<Timestamp 2026-12-02T03:06:30Z>",
  "updatedAt": "<Timestamp 2026-12-02T03:06:30Z>"
}
```

Depois do fechamento: `status: "finished"`, `active: false`, `outcome: "failed"`, `endReason: "runner_lost"`.

```ts
// apps/api/(shared)/mappers/run.mapper.ts
 export type RunRecord = {
     ...
     turns: number | null;
+    /** The last heartbeat of the runner on this run; `null` before the first one. */
+    lastHeartbeatAt: string | null;
     runnerId: string | null;
 ...
 // newRunDocument
         turns: null,
+        lastHeartbeatAt: null,
 ...
 // toDTO
             turns: typeof record.turns === "number" ? record.turns : null,
+            lastHeartbeatAt: instantOrNull(record.lastHeartbeatAt),
```

```ts
// apps/api/(shared)/repositories/runner.repository.ts, recordTurns
                 if (run.active) {
-                    transaction.update(ref, { turns, updatedAt: now });
+                    transaction.update(ref, {
+                        turns,
+                        lastHeartbeatAt: now,
+                        updatedAt: now,
+                    });
                 }
-                return { ok: true, run: { ...run, turns } };
+                return {
+                    ok: true,
+                    run: { ...run, turns, lastHeartbeatAt: now.toISOString() },
+                };
```

### 10.3 Orquestrador

```ts
// apps/api/(shared)/lib/runner/runner-claim.ts
+import { RUN_HEARTBEAT_LOST_MS, ... } from "@repo/kanban-contract";
+
+/** Runs written before `lastHeartbeatAt` existed got `updatedAt` on every heartbeat. */
+const lastSignalOf = (
+    run: Pick<RunRecord, "claimedAt" | "lastHeartbeatAt" | "updatedAt">
+): number =>
+    Math.max(
+        Date.parse(run.claimedAt as string),
+        Date.parse(run.lastHeartbeatAt ?? run.updatedAt)
+    );
+
+/** Claimed local runs whose runner stopped sending heartbeats: the machine slept or the process died. */
+export function findLost(runs: RunRecord[], now: Date): RunRecord[] {
+    return runs.filter(
+        (run) =>
+            run.active &&
+            run.status === "running" &&
+            run.executor === "local" &&
+            run.runnerId !== null &&
+            run.claimedAt !== null &&
+            now.getTime() - lastSignalOf(run) > RUN_HEARTBEAT_LOST_MS
+    );
+}
```

```ts
// apps/api/(shared)/lib/orchestrator/orchestrator.ts, tick
-import { findUnclaimed } from "@/(shared)/lib/runner/runner-claim";
+import { findLost, findUnclaimed } from "@/(shared)/lib/runner/runner-claim";
 ...
     for (const run of findUnclaimed(runs, now)) {
         ...
     }
+    for (const run of findLost(runs, now)) {
+        if (expiredIds.has(run.id)) {
+            continue;
+        }
+        expiredIds.add(run.id);
+        await endRun({
+            board,
+            run,
+            outcome: "failed",
+            endReason: "runner_lost",
+            now,
+        });
+    }
```

O `docstring` do `tick` (`orchestrator.ts:653-657`) passa a citar runs sem sinal do runner ao lado das runs
vencidas.

```ts
// apps/api/(shared)/lib/orchestrator/retry-events.ts
     no_runner: "nenhum runner pegou a execução anterior",
+    runner_lost: "o runner parou de responder na execução anterior",
```

### 10.4 Rota `finish`

```ts
// apps/api/app/(routes)/runner/runs/[runId]/finish/route.ts
     const { run } = finished;
     if (finished.recorded) {
-        if (run.kind === "card") {
+        if (run.kind === "card" && run.endReason !== "runner_lost") {
             await cardEventRepository.appendAgentEvent(...)
         }
```

Exemplo, runner que volta depois do fechamento:

```http
POST /runner/runs/run1/heartbeat   { "turns": 40 }
200 { "data": { "active": false } }

POST /runner/runs/run1/finish      { "turns": 40, "durationMs": 900000, "exit": "stopped" }
200 { "data": { "recorded": true } }        // sem nota no card
```

| `error.code` | status | quando |
|--------------|--------|--------|
| (nenhum novo) | | `RUNNER_RUN_MISMATCH` 403 continua valendo para run de outro runner |

### 10.5 Front

```ts
// apps/app/.../boards/(components)/cardRunReason.ts, failureReason
     if (lastRun.endReason === "no_runner") {
         return reasonCopy.noRunner;
     }
+    if (lastRun.endReason === "runner_lost") {
+        return reasonCopy.runnerLost;
+    }
```

### 10.6 i18n

```ts
// packages/internationalization/translations/apps/app/pages/common/boards.ts
                 runReason: {
                     ...
                     noRunner: "...",
+                    runnerLost:
+                        "O runner parou de responder no meio da etapa. Confira se a máquina está ligada e rode de novo.",
 ...
                 failed: {
                     ...
                     no_runner: "...",
+                    runner_lost:
+                        "O runner parou de responder no meio da descoberta. Confira se a máquina está ligada e comece de novo.",
```

### 10.7 Documentação

- `docs/board/CONTRACT.md:208-209`: depois da frase do `no_runner` em 4 minutos, acrescentar: "Um `run` local já
  pego que fica 3 minutos sem heartbeat termina com `runner_lost` e volta para a fila como nova tentativa; o
  runner que voltar depois disso recebe `active: false` e o aviso de fim dele não entra na linha do tempo."
- `docs/board/ARCHITECTURE.md:104` (linha da coleção `run`): a lista de motivos do fim ganha `runner_lost` (e os
  que já faltam ali: `turn_limit`, `runner_outdated`, `cloud_unauthorized`, `cloud_rate_limited`), e a lista de
  campos ganha "último heartbeat (`lastHeartbeatAt`)".

### 10.8 Lista fechada de arquivos

Produção:

1. `packages/kanban-contract/src/run.ts`
2. `apps/api/(shared)/mappers/run.mapper.ts`
3. `apps/api/(shared)/repositories/runner.repository.ts` (só `recordTurns`)
4. `apps/api/(shared)/lib/runner/runner-claim.ts`
5. `apps/api/(shared)/lib/orchestrator/orchestrator.ts` (só `tick` e o import)
6. `apps/api/(shared)/lib/orchestrator/retry-events.ts`
7. `apps/api/app/(routes)/runner/runs/[runId]/finish/route.ts`
8. `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/cardRunReason.ts`
9. `packages/internationalization/translations/apps/app/pages/common/boards.ts` (duas linhas, nos blocos
   `board.card.runReason` e `discoveries.detail.failed`)

Testes:

10. `packages/kanban-contract/__tests__/run.test.ts`
11. `apps/api/__tests__/runnerFixtures.ts`
12. `apps/api/__tests__/runMapper.test.ts`
13. `apps/api/__tests__/runnerClaim.test.ts`
14. `apps/api/__tests__/orchestratorTick.test.ts`
15. `apps/api/__tests__/orchestratorRetry.test.ts`
16. `apps/api/__tests__/runnerRoutes.test.ts`
17. `apps/api/__tests__/orchestratorDecide.test.ts` (fixture)
18. `apps/api/__tests__/cardRunsRoutes.test.ts` (fixture)
19. `apps/app/__tests__/cardRunActions.test.tsx`

Docs:

20. `docs/board/CONTRACT.md`
21. `docs/board/ARCHITECTURE.md`

Não tocar (outras specs ou trabalho em andamento nesta rodada): `apps/e2e/**`, `hasActiveRun.ts`,
`apps/app/env.ts`, `apps/app/.env.example`, `apps/api/scripts/fake-executor.mjs`, `docs/SETUP.md`, `specs/**`,
`github/webhook/route.ts`, `apps/runner/src/session.ts`, `packages/kanban-contract/src/runner.ts`,
`lib/runner/runner-job.ts`, `apps/runner/src/cli.ts`, `packages/sdk/**/notification.ts`,
`lib/board-notifications.ts`. Nenhum arquivo da lista fechada coincide com esses.

A e2e (`apps/e2e`) usa o executor `fake` e não passa pelo heartbeat; `findLost` filtra `executor === "local"`,
então a suíte não muda.

### 10.9 Ordem de implementação e commits

1. `feat(kanban-contract): end a claimed run whose runner stopped sending heartbeats` (run.ts + run.test.ts)
2. `feat(api): record the last heartbeat on the run` (mapper, recordTurns, fixtures, runMapper.test)
3. `feat(api): close runs whose runner went silent and retry them` (runner-claim, tick, retry-events, testes)
4. `feat(api): keep a lost runner's finish off the card timeline` (finish route + runnerRoutes.test)
5. `feat(app): explain a stage that lost its runner` (cardRunReason + cardRunActions.test)
6. `feat(internationalization): copy for a runner that stopped responding` (boards.ts)
7. `docs: describe the runner_lost end reason` (CONTRACT.md, ARCHITECTURE.md)
8. `docs(features): run-heartbeat-lease`

Os commits 1 e 6 quebram typecheck isolados (o dicionário `failed` da descoberta precisa da chave assim que o
contrato muda). Se o revisor quiser cada commit verde, junte a linha de `discoveries.detail.failed` ao commit
1 ou reordene i18n antes do app; o padrão do repo põe i18n por último e aceita isso.

### 10.10 Env e infra

Nenhuma variável nova. Nenhum índice novo (o tick filtra em memória as runs ativas que já lê). Nenhuma mudança em
`firestore.rules`. Nenhuma pendência para `docs/PRE-PRODUCTION.md`.

## Perguntas em aberto

Todas foram decididas sem você, por estar num `/cycle`. Cada uma fica aqui para revisão.

**P1. Tamanho da janela.** Opções: 3 min (igual a `RUNNER_ONLINE_WINDOW_MS`); 5 min; configurável no
`board.yml`. **Adotada:** 3 min, como constante `RUN_HEARTBEAT_LOST_MS` em `run.ts`. Regra: recomendação da
spec, e configurável está em "Fora do corte". Descartei 5 min porque a spec já mediu que 3 min cabe 6
heartbeats e casa com a janela de online.

**P2. Limitar a escrita do heartbeat.** Opções: gravar `lastHeartbeatAt` na escrita que já existe (uma por
heartbeat, como hoje); pular a escrita quando `turns` não muda e o último sinal tem menos de 60 s. **Adotada:**
a primeira. Regra: menor raio de impacto. A escrita a cada 30 s já existe por causa de `turns`, então o campo
novo não custa escrita a mais. Descartei o throttle porque muda quando `turns` é gravado e o problema de
cota registrado é de leitura, não de escrita.

**P3. Motivo na notificação.** A spec lista "texto do motivo no card e na notificação". A notificação de fim de
etapa não carrega `endReason` hoje (`board-notifications.ts:238-262`), e esse arquivo e o tipo de notificação do
SDK pertencem a outra spec nesta rodada. **Adotada:** o motivo aparece no card (`cardRunReason`) e no evento de
nova tentativa da linha do tempo (`retry-events.ts`); a notificação continua dizendo só que a etapa falhou.
Regra: menor raio de impacto, mais a restrição de arquivos. Descartei mexer na notificação porque exigiria
parâmetro novo no tipo de notificação e copy nova em `notifications`, em arquivo de outra spec. Se quiser o
motivo na notificação, vira item de backlog depois de `web-push-notifications`.

**P4. "O token da run encerrada deixa de valer".** Opções: apagar `tokenHash` ao fechar por `runner_lost`;
manter o token e contar com a recusa que o guard já faz para run inativa. **Adotada:** manter. Regra: padrão
do repo. `agent-tools.ts:186-195` já recusa toda ferramenta com `409 AGENT_RUN_CLOSED` e ignora `complete_stage`
repetido; apagar o hash faria o `complete_stage` do runner que volta receber 401 em vez de `{ ignored: true }`,
um caminho que o runner hoje não trata. A única escrita que ainda chegava ao card era a nota do `finish`,
fechada em 10.4.

**P5. Run que estava viva no deploy.** Opções: só `lastHeartbeatAt ?? claimedAt`; usar `updatedAt` quando o
campo falta. **Adotada:** `max(claimedAt, lastHeartbeatAt ?? updatedAt)`. Regra: menor raio de impacto. Sem o
`updatedAt`, um tick entre o deploy e o próximo heartbeat fecharia uma run saudável pega há mais de 3 min.

**P6. Nome do motivo e do campo.** Opções para o motivo: `runner_lost`, `runner_silent`, `heartbeat_lost`.
Para o campo: `lastHeartbeatAt`, `heartbeatAt`. **Adotados:** `runner_lost` (a spec sugere "runner perdido") e
`lastHeartbeatAt` (espelha `lastSeenAt` do runner). Não aparecem para a pessoa; o texto visível é a copy em
10.6.

**P7. Copy visível.** "O runner parou de responder no meio da etapa. Confira se a máquina está ligada e rode de
novo." A frase-base vem da spec; o complemento segue o tom de `noRunner`. Regra: recomendação da spec. Ajuste
de texto não exige mudança de código.

## Referências não lidas

- GitHub Docs, "Self-hosted runners reference": citada pela spec com data de coleta; não relida porque não
  define número para este plano.
