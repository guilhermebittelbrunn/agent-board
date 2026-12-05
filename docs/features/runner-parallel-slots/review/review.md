# Revisão: um runner roda mais de uma etapa ao mesmo tempo

## Branch

`feat/runner-parallel-slots`, reutilizada. É a branch do card, com o nome dado pelo board (`branchPattern`
`feat/<slug>`), e em modo board a revisão não renomeia nem cria branch. Base `origin/main`, já mergeada
sem conflito. O nome passou no regex do padrão (`branch OK: feat/runner-parallel-slots`).

Escopo revisado: `git diff origin/main...HEAD`, 47 arquivos (runner, API, app, `@repo/kanban-contract`,
`@repo/sdk`, i18n e docs).

## Revisão: runner-parallel-slots

Nenhum achado bloqueante. Nada exige reimplementação. Os dois ajustes que fiz estão no working tree.

### 🔴 Bloqueante

Nenhum.

### 🟡 Atenção

- `apps/runner/src/leftovers.ts:110` (`ownedByLiveRunner`): a run viva deste processo só era reconhecida
  quando o pid file dela existia e era deste processo. Sem pid file (entre o `rm` do `runDir` no fim do
  `runJob` e a remoção do worktree, ou antes do `writeRunnerPid`), a decisão caía na janela de
  `MISSING_PID_GRACE_MS`. Hoje a serialização por branch do `createSlotPool` evita que o
  `releaseBranchWorktrees` alcance essa janela, mas a garantia ficava em outro arquivo. **Corrigido:** um
  `runId` presente em `liveRuns` conta como vivo antes de qualquer leitura de pid.
- `apps/runner/src/run-job.ts:666`: um job já aceito na hora do Ctrl+C/SIGTERM (o que espera a run anterior
  da mesma branch, ou o que o `claim` acabou de entregar) seguia para a varredura de sobras, clone/`git fetch`
  e criação do worktree, e só depois via o `signal` abortado. Isso atrasa o encerramento e pode segurar a
  trava do repositório até 300 s enquanto o processo deveria estar saindo. **Corrigido:** o `runJob` confere o
  `signal` antes da varredura e de novo depois do `prepareWorktree` (helper `assertNotInterrupted`). O
  resultado continua `interrupted`, reportado ao board com `complete_stage` e `finish`.

### 🟢 Sugestão / nit

- `apps/runner/src/poll.ts:238` e `:270`: cada volta do laço passa a mesma promise `aborted`, que nunca
  resolve enquanto o runner roda, para um `Promise.race` novo. Cada chamada deixa uma reação presa nela até
  o encerramento. No ritmo ocioso (120 s) são umas 720 por dia, então só pesa num serviço que fica semanas de
  pé. Dá para trocar por `AbortSignal.any([options.signal, wake.signal])` no `pause`. Não mexi: é otimização
  fora do corte.
- `apps/app/.../boards/(components)/RunnerList.tsx:114` e `apps/app/shared/components/runners/RunnersStatus.tsx:104`:
  a `key` de cada run é `run.cardId || run.boardId`, porque o `RunnerCurrentRunDTO` não traz o `runId`. Só
  colide com duas descobertas do mesmo board ao mesmo tempo no mesmo runner, o que a API não deixa acontecer
  hoje. Se isso mudar, o DTO precisa do `runId`.
- `packages/kanban-contract/src/runner.ts:196`: `slots` acima de `RUNNER_MAX_SLOTS` faz o `claim` responder
  400, ao contrário do `health`, que usa `.catch(undefined)`. Um runner futuro com teto maior falando com uma
  API mais velha ficaria em backoff para sempre. Para hoje está certo (o teto é o mesmo nos dois lados e um
  teste do runner prende a cópia `MAX_SLOTS`). Fica registrado para quando o teto subir.
- `packages/internationalization/.../shared/runners.ts:5`: o resumo do popover ("{online} online · {busy} em
  uso") conta runners, não vagas. Um runner de 2 vagas com 1 run lê "1 em uso" e o tom fica `free`. É
  coerente, mas pode confundir quem roda um runner só com `--slots`.

### ✅ OK

- Claim (`apps/api/(shared)/repositories/runner.repository.ts:348`): `activeRunIds` lê cada run de
  `currentRunIds` dentro da transação, antes de qualquer escrita, e recusa com `active.length >= report.slots`.
  O limite vale no servidor, não só no CLI, e a contenção na leitura do documento do runner serializa dois
  `claim` simultâneos. A lista é regravada só quando muda ou quando o documento ainda é legado (sem array),
  então não há escrita extra a cada poll. `slots` entra no `reportPatch` e só é gravado quando muda.
- Retrocompatibilidade: runner antigo não manda `slots` e conta 1 (`runnerClaimSchema` e `LEGACY_REPORT`). O
  mapper lê `currentRunId` singular quando `currentRunIds` não é array, prefere a lista quando os dois
  existem e normaliza `slots` fora de 1..4 para 1 (`runner.mapper.ts:61` e `:71`). O campo antigo nunca é
  apagado, e isso não causa problema, porque a lista vence.
- `finishRun` (`runner.repository.ts:676`) tira só o próprio id da lista. Um id que ficou para trás (finish
  que não chegou) sai no próximo `claim`, porque o filtro é pelo `active` da run.
- Laço de vagas (`apps/runner/src/poll.ts`): cada vaga faz o seu `claim`; a falha de uma run cai no `.catch`
  da promise dela e não derruba as outras; o heartbeat é por run, dentro do `superviseAgent` de cada uma; o
  abort espera todas com `Promise.allSettled`; o `killAgentsNow` do segundo Ctrl+C percorre o conjunto de
  grupos (`supervisor.ts:49`), então mata todos os agentes. Duas etapas do mesmo card não rodam juntas:
  `lastOnBranch` encadeia a run seguinte da mesma branch à anterior, e um card só tem uma run ativa na API.
- Trava de repositório: clone/fetch, `releaseBranchWorktrees` e `git worktree add` rodam dentro do
  `withRepoLock`, e a remoção do worktree no fim também. O `mkdir` como trava funciona entre vagas do mesmo
  processo.
- Limpeza de sobras: o `sweepLeftoverRuns` recebe `liveRuns` e não mata o grupo do agente nem apaga o
  `mcp.json` e o worktree de uma vaga irmã.
- Ciclo "Até 2": `onlineSlotCount` (`apps/api/(shared)/lib/orchestrator/cycle.ts:51`) e `onlineSlots` no app
  somam `slots` dos runners disponíveis. A copy de `CYCLE_RUNNERS_UNAVAILABLE` foi atualizada.
- UI: linha "{busy} de {slots} vagas ocupadas" só com `slots > 1` e runner online, `tabular-nums`, uma linha
  por run, tudo pelo dicionário. Não há animação nova no diff (o `pulse` do `Badge` já existia), então a
  `review-animations` não teve o que avaliar. Nada novo de foco ou `aria-*`: as linhas são texto e os links do
  popover são os mesmos de antes.
- Segurança (`security-audit` em modo guidance): o principal é o dono do runner. `slots` só lhe dá mais runs
  dele mesmo, com teto de 4 validado no servidor. Cada run tem token próprio no `mcp.json` do seu `runDir`
  (0700). A saída do `environment.install` agora passa pelo `log` do runner em vez de `stdio: inherit`, e vai
  para o mesmo destino de antes. Não achei fronteira de confiança nova.
- Contrato primeiro: `RUNNER_MAX_SLOTS`/`RUNNER_DEFAULT_SLOTS` vivem em `@repo/kanban-contract`, e o
  `RunnerDTO` do SDK acompanha. Não sobrou consumidor de `currentRun`/`currentRunId` fora do mapper legado
  (`rg` em `apps/` e `packages/`).

### 👁 Verificar no `/test`

Começar pelo item 3, porque ele sustenta a promessa de "Ctrl+C não deixa nada para trás".

1. Duas etapas de specs diferentes do mesmo repositório rodando juntas com `--slots 2`, em worktrees
   distintos e com commit na branch certa. Repro: `pnpm stack:up`, `agent-board-runner start --slots 2
   --repo-base file://… --agent-command …`, disparar dois cards; conferir `ls ~/.agent-board-runner/worktrees`
   e o `git log` de cada branch.
2. Terceiro card espera com as duas vagas ocupadas e começa quando uma libera. Repro: o mesmo do item 1 com
   três cards; o terceiro fica em "aguardando runner" até um dos dois terminar.
3. Ctrl+C com duas etapas: as duas viram falha `interrupted` no board, `ps -o pid,pgid,command` sem agente
   sobrando e worktrees removidos. Repetir com um segundo Ctrl+C depois de 1 s (`onForce`). Repetir também
   com Ctrl+C logo depois de um `claim`, para medir o atalho novo do `assertNotInterrupted` (a run sai como
   `interrupted` sem clonar).
4. Sequência de etapas do mesmo card com `--slots 2`: a etapa seguinte, entregue enquanto a anterior ainda
   limpa o worktree, espera e depois cria o worktree da branch sem erro de "already checked out".
5. `service install --slots 2` grava `--slots 2` no plist/unit; sem a opção, o arquivo sai igual ao de antes.
   Só o `serviceProgram` tem teste. Repro: instalar num `--home` temporário e ler o arquivo gerado.
6. Emulador: `pnpm stack:run pnpm --filter api test:emulator`, com os três `claim` simultâneos de
   `runnerClaim.emulator.test.ts` e o `runnerLost.emulator.test.ts` usando `currentRunIds`. O handoff diz que
   não rodou.
7. Documento legado no Firestore real (emulador): runner com `currentRunId` de uma run ativa continua ocupado
   até ela terminar, e o primeiro `claim` grava `currentRunIds` uma vez só (o segundo poll não escreve).
   Repro: semear o documento sem `currentRunIds` e contar as escritas.
8. UI em claro, escuro e 375 px: "2 de 3 vagas ocupadas" e uma linha por run em "Minhas credenciais"; runner
   de 1 vaga sem a linha; dois links no popover; aviso do ciclo "Até 2" some com um runner online de 2 vagas.
   Repro: semear o runner com `slots` e `currentRunIds`.
9. Medição pedida pela spec: duas pilhas do `/test` em worktrees diferentes sem conflito de porta
   (`apps/e2e/scripts/stackPorts.ts`). O handoff diz que não foi feita.

## Correções aplicadas

| Arquivo | O que mudou |
|---------|-------------|
| `apps/runner/src/leftovers.ts` | `ownedByLiveRunner` devolve `true` para qualquer `runId` em `liveRuns` antes de ler o pid; o caminho do pid volta a ser `pid !== process.pid && isAlive(pid)`. |
| `apps/runner/src/run-job.ts` | Helper `assertNotInterrupted`, chamado antes da varredura de sobras e depois do `prepareWorktree` (substitui o `if` que existia só no segundo ponto). |

Antes e depois do `ownedByLiveRunner`:

```ts
// antes
const pid = await readPid(path.join(runDir, RUNNER_PID_FILE));
if (pid === null) { /* janela de MISSING_PID_GRACE_MS */ }
if (pid === process.pid) { return liveRuns.has(path.basename(runDir)); }
return isAlive(pid);

// depois
if (liveRuns.has(path.basename(runDir))) { return true; }
const pid = await readPid(path.join(runDir, RUNNER_PID_FILE));
if (pid === null) { /* janela de MISSING_PID_GRACE_MS */ }
return pid !== process.pid && isAlive(pid);
```

## Raio de impacto

- `runnerClaimSchema` (`@repo/kanban-contract`) ganhou `slots`. Consumidores: `parseRunnerClaim` em
  `apps/api/(shared)/validation/run.schema.ts`, `claimNext` e o `claimRequest` do runner. Um runner novo
  falando com a API antiga funciona, porque o `z.object` sem `.strict()` descarta a chave. A ordem de deploy
  segura é API antes dos runners.
- `RunnerDTO` (`@repo/sdk`): `currentRun` virou `currentRuns[]` e entrou `slots`. Consumidores: `GET /runners`,
  `runnerAvailability`, `CardNextStep` (via `runnerAvailability`), `RunnersStatus`, `RunnerList`,
  `BoardCredentialsClient`, `NewCycleClient`. Todos atualizados; o typecheck do app passa.
- `RunnerRecord.currentRunId` virou `currentRunIds`. O documento no Firestore muda de forma na primeira
  chamada de `claim` de cada runner.

## Lacunas de teste

Do handoff:

- Integração do `runJob` com duas runs reais no mesmo clone (trava entre vagas do mesmo processo e
  `releaseBranchWorktrees` com `liveRuns`): **continua aberta**.
- Remoção de worktree dentro do `withRepoLock`: **continua aberta**.
- `installService` com `slots > 1` ponta a ponta: **continua aberta** (item 5 da lista acima).

Novas, desta revisão:

- `leftovers.test.ts`: um `runId` em `liveRuns` **sem** pid file e com `runDir` velho (fora da janela de
  graça) não pode ser limpo; o mesmo vale para `releaseBranchWorktrees`. Cobre a correção do
  `ownedByLiveRunner`. Aberta.
- `runJob.test.ts`: com o `signal` já abortado na entrada, o `runJob` não chama `git` nem
  `sweepLeftoverRuns`, fecha a etapa com `runnerExit: "interrupted"` e chama `finish`. Cobre o
  `assertNotInterrupted`. Aberta.
- `runnerClaimTransaction.test.ts`: `finishRun` com dois ids em `currentRunIds` tira só o próprio. Hoje só o
  emulador cobre o `finishRun`, e com uma run. Aberta.

## Decisões em aberto

Nenhuma. Em modo board, as duas correções são técnicas e com recomendação clara, então foram aplicadas e
estão registradas acima.

## Gates estáticos

| Comando | Resultado |
|---------|-----------|
| `pnpm --filter runner typecheck` | sem erro (depois das correções) |
| `pnpm --filter api typecheck` | sem erro |
| `pnpm --filter app typecheck` | sem erro (o erro de `zustand` citado no handoff não aparece mais) |
| `pnpm --filter @repo/kanban-contract typecheck` | sem erro |
| `pnpm --filter @repo/sdk typecheck` | sem erro |
| `pnpm --filter @repo/internationalization typecheck` | sem erro |
| `pnpm check` | 1359 arquivos, nenhum problema |
| `pnpm --filter api test apiErrorCodes` | 1 arquivo, 2 testes passando |

A suíte de testes não foi rodada aqui; isso é do `/test`.

## Plano de commits

1. `fix(runner): treat this process's live runs as alive before reading their pid file`
   `apps/runner/src/leftovers.ts`
2. `fix(runner): stop a claimed stage before cloning once the runner is shutting down`
   `apps/runner/src/run-job.ts`
3. `docs(features): runner-parallel-slots review`
   `docs/features/runner-parallel-slots/review/review.md`, `docs/features/runner-parallel-slots/STATE.md`

## Commits realizados

- `80b66f2a` fix(runner): treat this process's live runs as alive before reading their pid file
- `37a6607b` fix(runner): stop a claimed stage before cloning once the runner is shutting down
- `docs(features): runner-parallel-slots review`, com este arquivo e o `STATE.md`

Os três commits foram enviados para `origin/feat/runner-parallel-slots` no fim da etapa, em modo board.
