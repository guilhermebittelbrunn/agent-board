# Plano: branch por ciclo e ciclos simultâneos

Spec: [`specs/features/branch-por-ciclo-e-ciclos.md`](../../../../specs/features/branch-por-ciclo-e-ciclos.md). A entrega
é única e cobre as quatro partes. Referências `spec:NNN` apontam para a linha da spec. Caminhos abreviados:

| Sigla | Caminho |
|---|---|
| `K/` | `packages/kanban-contract/src/` |
| `A/` | `apps/api/(shared)/` |
| `O/` | `apps/api/(shared)/lib/orchestrator/` |
| `PR/` | `apps/api/(shared)/lib/pull-request/` |
| `RT/` | `apps/api/app/(routes)/` |
| `R/` | `apps/runner/src/` |
| `B/` | `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/` |
| `I/` | `packages/internationalization/translations/` |

**Como retomar.** Leia as seções 1 a 9 uma vez e vá para a seção 11, "Ordem de execução". Cada bloco termina com o
repositório verde e commitado. Uma execução que para no meio recomeça pelo primeiro bloco sem commit, lido na tabela de
progresso de `develop/handoff.md` (formato na seção 11).

---

## 1. Visão de produto

Hoje cada tarefa de um ciclo nasce da `main` e abre a própria PR, então a segunda tarefa não enxerga o código da
primeira e a pessoa faz N merges. O ciclo com duas ou mais tarefas passa a ter uma branch própria. O board integra cada
tarefa nela e abre uma PR só para a `main`. Até três ciclos rodam juntos.

**Apps e pacotes:** `kanban-contract`, `sdk`, `api`, `runner`, `app`, `internationalization`, `kit/`, `.claude/`,
`.github/`, `docs/`.

**Papéis:** ver o ciclo e a PR dele pede `view`. Criar, iniciar, parar, retirar, reverter, abrir PR e mergear pedem
`trigger`, como as ações de ciclo e de PR de hoje. Toda rota usa `requireBoardApi`, que aplica `resolveEffectiveRole`.

**Fora do escopo** (além de `spec:229`): converter ciclos em andamento, mover a tarefa integrada para uma coluna nova,
rodar a integração na nuvem, retomar com `--resume` uma sessão aberta na branch do ciclo.

### Medido antes do plano (2027-01-02)

| Medida | Valor | Consequência |
|---|---|---|
| `pnpm turbo run lint typecheck test --force` | 5 min 32 s, 27 tasks (app 251 s, runner 210 s) | um ciclo de N tarefas gasta no pior caso 5,5 min × (N+1) só na fila |
| `verify.timeoutMinutes` do `.kanban/board.yml` | 10 | a fila usa o mesmo teto, sem limite novo |
| Merges permitidos no repositório | merge, squash e rebase; `delete_branch_on_merge: false` | squash na PR do ciclo é possível pelo GitHub (`spec:219`) |
| Rulesets | um, só em `main` | `cycle/*` não tem regra aqui |

---

## 2. Modelo de dados

### 2.1 Contrato novo (`K/cycleBranch.ts`, exportado no `index.ts`)

```ts
export const CYCLE_BRANCH_PHASES = [
    "active", "finishing", "ready", "pull_request", "merged", "discarding", "discarded",
] as const;

export type CycleMerge = { number: number; sha: string };      // PR pequena e o commit de merge dela
export type CycleBranchRequest = {                              // o que a pessoa pediu e ainda não rodou
    kind: "finish" | "withdraw" | "discard";
    slugs: string[];
    by: string;                                                 // userId
    at: string;
};
export type CycleBranch = {
    name: string;                                               // cycle/2027-01-02-<id curto>
    phase: CycleBranchPhase;
    activeRunId: string | null;                                 // no máximo uma run de ciclo viva
    request: CycleBranchRequest | null;
    gateFailures: number;                                       // gates do fim; zera quando a ponta muda
    conflictRuns: number;
    pullRequest: CardPullRequest | null;                        // mesmo tipo do card
    error: { code: string; at: string; slugs: string[] } | null;
    isolatedRevert: boolean | null;                             // null antes do merge, false após squash ou rebase
    revert: CardDeliveryRevert | null;                          // revert do ciclo inteiro; tipo de DeliveryRevert
    log: CycleBranchLogEntry[];                                 // últimos 50, { kind, params, at }
};
```

`CycleItemState` ganha os campos abaixo. O mapper preenche o default em documento antigo.

| Campo | Tipo | Default | Uso |
|---|---|---|---|
| `status` | + `integrating`, `integrated`, `withdrawn` | n/a | `running` e `integrating` ocupam vaga |
| `dependsOn` | `string[]` | `[]` | copiado do frontmatter na criação, como `contendsOn` |
| `files` | `string[]` (máx. 300) | `[]` | arquivos mudados, informados pelo runner na integração |
| `merges` | `CycleMerge[]` | `[]` | um por integração; dois depois de "Mudar" |
| `reverts` | `string[]` | `[]` | shas dos commits de revert de "Retirar" |
| `integration` | `{ step: "queued"\|"measuring"\|"fixing"; gateFailures; conflictRuns; headSha; cycleSha; error } \| null` | `null` | só durante `integrating` ou redo |
| `redo` | `"working" \| "integrating" \| null` | `null` | tarefa integrada que voltou à etapa por "Mudar" |
| `waitsFor` | `CycleWait[]` | `[]` | gravado no avanço, para a tela |

O ciclo ganha `branch: CycleBranch | null`, `startMode: "now" | "queue"` e `startError: { code, at } | null`.
`CYCLE_STATUSES` não muda.

**`branch: null` é o interruptor da regra antiga.** Vale para ciclo criado antes da atualização, ciclo de uma tarefa e
board sem etapa de PR (`findPullRequestStage(config) === undefined`). Ciclo antigo em `queued` na atualização começa pela
regra nova, porque a branch é decidida no início. Ciclo antigo em `running` ou `paused` termina como hoje.

### 2.2 Card, run e board

| Documento | Campo | Regra |
|---|---|---|
| `card` | `cycleWork: { cycleId, branch, state: "working"\|"integrated"\|"left"\|"withdrawn"\|"delivered"\|"reverted", merges, reverts, deliveredAt, reapply: string[] } \| null` | sobrevive ao ciclo; `cycleId` continua com o sentido de hoje (execução sob as regras do ciclo) e é limpo ao integrar ou sair |
| `run` | `workBase: string \| null` | copiado no enfileiramento; `null` significa `config.repository.baseBranch` |
| `run` | `cycleWork: CycleWorkOp \| null` | só em `kind: "cycle"` |
| `board` | `runningCycleIds: string[]`, `pausedCycleIds: string[]`, `openCycleIds: string[]`, `openCyclePullRequests: { cycleId, number }[]` | campos só da API (`BoardSyncState`); lidos com queda para `runningCycleId`/`pausedCycleId` |
| `runner` | `lastCycleId: string \| null` | rodízio (seção 7.4) |

`openCycleIds` contém os ciclos cuja branch não foi mergeada nem descartada, mais os que estão rodando sem branch. Sai
da lista quem termina. `runningCycleId` e `pausedCycleId` continuam sendo gravados com o primeiro da lista até o fim da
Parte 3, para um rollback da API não abrir dois ciclos. O último bloco da Parte 3 remove a escrita.

**Índices:** nenhum novo. As consultas usam igualdade em `boardId` ou leitura por id.

### 2.3 Transações

Toda escrita de ciclo passa por `bumpBoardInTransaction` (`A/repositories/board-revision.ts`), que lê e escreve o
documento do board. Duas transações do mesmo board sempre colidem nele, e é isso que serializa dois ciclos avançando
juntos. Leituras vêm antes de escritas, como o Firestore exige.

| Transação | Lê (nesta ordem) | Escreve |
|---|---|---|
| `createOnBoard` (`A/repositories/cycle.repository.ts:155`) | board, ciclos do board | ciclo `queued` ou `running`; listas do board |
| `startOnBoard(cycleId, branchName)` (nova; substitui o corpo de `startNextQueued`, `:350`) | board, ciclos do board | `status: running`, `branch`, listas do board |
| `applyAdvance` (`writeAdvance`, `:268`) | board, ciclo, demais ciclos de `openCycleIds` (`getAll` por id), cards dos pendentes com dependência fora do ciclo | ciclo, cards que mudaram de `cycleWork`, listas do board |
| `enqueueCycleRun(cycleId, op)` (nova em `A/repositories/run.repository.ts`, molde `enqueueRepoSetup`, `:930`) | board, ciclo | run `kind: "cycle"`, `branch.activeRunId` |
| `settleCycleRun(runId, result)` (nova, molde `finishBacklogAudit`, `:868`) | run, board, ciclo, cards afetados | run encerrada, `branch.activeRunId: null`, item, cards |
| `deliverCycle(cycleId, closure)` (nova) | board, ciclo, cards integrados e que saíram | `phase: "merged"`, cards em Concluído, `releaseQueue` uma vez com todos os slugs |

**Início único por tarefa.** O item passa de `pending` a `running` dentro de `applyAdvance`. Só quem gravou a transição
chama `startItems`. `enqueueOnCard` (`run.repository.ts:604`) continua recusando card com run ativa. Com dois ciclos, um
slug não está nos dois: `createOnBoard` recusa com `CYCLE_SPEC_BUSY` quem aparece em `cycleBusySlugs` de qualquer ciclo
ativo ou tem `cycleWork.state` em `working`/`integrated`. Item `pending` cuja run não foi criada (processo morto entre a
transação e o enfileiramento) é recuperado por `reconcileCycle` (`O/cycle.ts:513`), como hoje.

**Branch antes da transação.** `cycleBranchName(cycle.id, createdAt)` é determinística. O board cria o ref, confere com
`getBranchHead` quando a resposta é `exists`, e só então roda `startOnBoard`. Se a transação perder a corrida e o ciclo
não estiver rodando, o ref é apagado (falha ao apagar só vira log).

---

## 3. Quem executa o quê

| Trabalho | Quem | Por quê |
|---|---|---|
| Criar e apagar `cycle/*`; fechar, reapontar e mergear PR; ler shas | API, token da instalação do App | não precisa de checkout |
| Trazer a `main` antes de cada tarefa | API, `POST /repos/{o}/{r}/merges` | sem sessão e sem runner; conflito é 409 |
| Integrar tarefa, atualizar e medir no fim, retirar, reverter, transplantar | runner local do criador | precisa de worktree e do comando `verify` |
| Resolver conflito ou gate vermelho **de uma tarefa** | run de card na branch da tarefa, com sessão | usa `onConflict`/`onChecksFailed` |
| Resolver conflito, gate, CI ou comentário **do ciclo** | run `cycle` com sessão na branch do ciclo | o card não é dono dessa branch |

### 3.1 Run `kind: "cycle"`

`RUN_KINDS` (`K/run.ts:45`) ganha `"cycle"`. A run não tem card e usa `cardlessParentRef`, como descoberta e auditoria.

```ts
// K/cycleWork.ts
export const cycleWorkOpSchema = z.discriminatedUnion("op", [
    z.object({ op: z.literal("integrate"), slug, taskBranch, cycleBranch }),
    z.object({ op: z.literal("finish"), cycleBranch, base }),
    z.object({ op: z.literal("withdraw"), cycleBranch, slugs, shas }),       // shas já em ordem reversa
    z.object({ op: z.literal("revert"), slug, sha, base, newBranch }),
    z.object({ op: z.literal("transplant"), slug, base, newBranch, source }), // source: merges ou range da branch
    z.object({ op: z.literal("session"), cycleBranch, base, reason, command }),
]);
// reason: "conflict" | "gate" | "pr_conflict" | "pr_checks" | "pr_comment"

export const cycleWorkResultSchema = z.discriminatedUnion("status", [
    z.object({ status: z.literal("ready"), headSha, baseSha, files: z.array(z.string()).max(300),
               verification: stageVerificationSchema.nullable() }),
    z.object({ status: z.literal("conflict"), files: z.array(z.string()).max(50) }),
    z.object({ status: z.literal("gate_failed"), verification: stageVerificationSchema }),
    z.object({ status: z.literal("stale") }),                                 // a ponta andou durante o push
    z.object({ status: z.literal("error"), message: z.string().max(500) }),
]);
```

| Aspecto | Regra |
|---|---|
| Nascimento | `enqueueCycleRun`, na mesma transação que grava `branch.activeRunId`. Recusa se já houver um. Nasce `running`, `executor: "local"`, sem passar por `promote`, como `enqueueRepoSetup` |
| `stageKey` | `CYCLE_WORK_STAGE_KEY = "cycle_work"`. O sublinhado fica fora do formato aceito em `board.yml` (`STAGE_KEY`, `K/boardConfig.ts:4`), então a chave não coincide com a de uma etapa do repositório. `pickPromotions` (`O/decide.ts:1138`) limita por etapa, e a run não toma vaga de nenhuma |
| Reserva | `pickClaimable` (`A/lib/runner/runner-claim.ts`) já exige `runner.kinds.includes(run.kind)`. Só o runner de `triggeredBy` (criador do ciclo) pega |
| Espera por runner | `kind: "cycle"` fica fora de `findUnclaimed` (carência de 4 min). A run espera sem prazo e a tela diz que falta runner. `findExpired` já ignora run local sem runner, e `claimDeadline` conta o tempo a partir da reserva |
| Heartbeat e duração | o heartbeat de hoje. `timeoutMinutes` = instalação + `verify.timeoutMinutes` × 2; para `session`, o `timeoutMinutes` da etapa de PR |
| Runner perdido | `endRunsWithoutRunner` encerra com `runner_lost` e reenfileira a mesma operação, sem contar tentativa (`spec:148`) |
| Timeout ou `error` | reenfileira até `limits.maxStageRetries`; depois trata como gate falho |
| Resultado mecânico | `POST /runner/runs/[runId]/cycle` com `cycleWorkResultSchema`, e depois `/finish`. A API trata o resultado antes de encerrar a run, como a auditoria faz |
| Resultado com sessão | `complete_stage` do MCP |
| Fila | entra em `runnerQueueKey` como as outras e aparece na tela de runners com rótulo próprio |
| Pausa | ciclo pausado ou `dispatchPause` do board: nenhuma run nova; a que está rodando termina |
| Emulador | `O/fake-executor.ts` ganha um coletor que responde `ready`, com cenário por nome de slug (`*-conflict`, `*-red`) |

### 3.2 Credenciais e hook

O push usa a credencial git da máquina da pessoa, como hoje. `protectedBranchesOf` (`R/session.ts:358`) inclui
`cycleBranch` em toda run de card com `workBase`. Nas runs `cycle`, a lista não inclui a branch do ciclo, e a base de
configuração continua protegida. Push forçado segue recusado em qualquer branch (`R/protected-branch.ts`). O comparador
de `protected-branch.ts` é por nome exato, e o nome da branch do ciclo vem pronto no job.

### 3.3 Gate

```ts
/** A última etapa com `verify`; com sandbox não há medição, como no resto do board. */
export function cycleGateOf(config: BoardConfig):
    | { kind: "on"; stageKey: string; verify: StageVerify }
    | { kind: "off"; reason: "no_verify" | "sandbox" };
```

A extração de `R/stage-gate.ts` (`startCommand`, máscara de segredos, corte em 8000) vira `measureCommand(spec, opts)`,
usada pela etapa e pela integração. Cada run `integrate` ou `finish` roda o comando uma vez. Limite de falhas:
`STAGE_VERIFICATION_MAX_FAILURES` (2), contado em `item.integration.gateFailures` ou `branch.gateFailures`. Falhas não
zeram com nova sessão. O runner roda `environment.install` antes de medir.

---

## 4. Duas bases

- **Base de configuração** = `config.repository.baseBranch`. Permissões, hooks, MCP, comandos, `verify`, `board.yml`.
- **Base de trabalho** = `run.workBase ?? config.repository.baseBranch`. De onde a branch nasce, para onde a PR vai, com
  o que o diff compara.

`RunnerJob.repository.baseBranch` continua sendo a base de configuração. Entra `repository.workBase` (opcional).

| Uso | Arquivo | Base |
|---|---|---|
| Worktree da branch nova | `R/git.ts:27` `worktreePlan` | trabalho |
| Trabalho não publicado | `R/unpushed-work.ts`, `R/run-job.ts:574` `unpushedWorkScope` | trabalho |
| Comandos de merge liberados | `R/session.ts` `baseMergeTools(base)` | trabalho |
| `agentConfigOf`, `resolveBase`, `resolvePermissions`, restauração de arquivos de agente | `R/run-job.ts:464-534` | configuração |
| Comando da etapa que falta na branch | `R/stage-command.ts` | configuração |
| `baseConfigPrompt` | `R/session.ts:161` | configuração |
| Branches protegidas | `R/session.ts:358` | as duas, mais a do ciclo |
| `toStageDispatch` e bloco da nuvem | `O/decide.ts:1219` | trabalho |
| `repository.baseBranch` do `get_card` | `A/lib/agent-contract/agent-card-view.ts:355` | trabalho; `repository.configBranch` novo informa a outra |
| `specRef` | `agent-card-view.ts:302` | configuração (o backlog mora na `main`) |
| Base da PR do card | `PR/pull-request-open.ts:273` | trabalho |
| Mudanças da branch | `A/lib/branch-changes/branch-changes-read.ts:155` | `pullRequest.baseRef ?? cycleWork.branch ?? configuração` |
| Backlog, rascunhos, setup, kit, auditoria | `backlog-read.ts`, `spec-draft*.ts`, `setup-writer.ts` | configuração |
| `deliveredSlugs` | `O/release.ts:274` | configuração, mais `cycleWork.state === "delivered"` |

**Configuração de agente no ciclo.** `agentConfigOf` compara a ponta da branch com o merge-base contra a base de
configuração e restaura o que mudou. Como a branch da tarefa contém os commits das anteriores, uma mudança em
`.claude/settings.json` feita pela tarefa 1 também é restaurada na sessão da tarefa 2. O teste do sinal de pronto
"`.claude/settings.json` não muda a tarefa seguinte" fica em B2.

**Como o board sabe que o runner separa as bases.** `kinds` no claim inclui `"cycle"`. Não há leitura de versão.
`isSafeJob` (`R/job.ts`) valida `workBase` com a mesma regra de nome de `baseBranch`. Run de card com `workBase` só é
entregue a runner com `kinds.includes("cycle")`:

```ts
// K/runner.ts
export const canRunWork = (runner: { kinds: readonly RunKind[] }, run: { kind: RunKind; workBase: string | null }) =>
    runner.kinds.includes(run.kind) && (run.workBase === null || runner.kinds.includes("cycle"));
```

`executorsForRuns`, `pickClaimable`, `findUnclaimed` e `runnersKeepQueueWaiting` usam `canRunWork`. Sem runner capaz, a
run de card termina com `runner_outdated`, que já existe e já tem texto.

O runner novo contra API antiga teria `kinds` recusado pelo schema. A API sobe primeiro; depois a pessoa atualiza o
runner.

---

## 5. Máquinas de estado

### 5.1 Item

| De | Evento | Para | Efeito |
|---|---|---|---|
| `pending` | vaga livre, sem espera | `running` | traz a `main` (se nenhuma run de ciclo viva); `triggerStage("cycle")` com `workBase` |
| `running` | passa na etapa anterior à de PR | `running` | entra na etapa de PR, abre PR pequena (nunca rascunho), roda o comando da etapa |
| `running` | comando da etapa de PR termina com `success` | `integrating`, `step: queued` | entra no fim da fila de integração |
| `running` | `failed`, `waiting_input` ou parada | como hoje | card vira `cycleWork.state: "left"` |
| `integrating: queued` | é o primeiro, sem run de ciclo viva | `measuring` | `enqueueCycleRun({ op: "integrate" })` |
| `measuring` | `ready`, pontas conferem | `integrated` | merge pela API; guarda `merges`; card `idle` na coluna de PR; libera a vaga |
| `measuring` | `ready`, ponta andou, ou `stale` | `queued` | volta ao início da fila, sem contar falha |
| `measuring` | `conflict` e `conflictRuns < 2` e há `onConflict` | `fixing` | run de card, gatilho `cycle_conflict` |
| `measuring` | `gate_failed`, `gateFailures < 2` já contando esta falha, e há `onChecksFailed` | `fixing` | run de card, gatilho `cycle_gate` |
| `measuring` | limite atingido ou comando ausente | `failed` com `CYCLE_ITEM_CONFLICT` ou `CYCLE_ITEM_GATE_FAILED` | branch guardada, PR pequena continua aberta contra o ciclo, `onFailure` aplicado |
| `fixing` | sessão com `success` | `queued` | |
| `fixing` | qualquer outro fim | `failed` | o motivo da sessão vai para o card |
| `pending` | dependência saiu sem integrar | `skipped` com `CYCLE_DEPENDENCY_LEFT` | transitivo |
| `pending` | só restam esperas | `skipped` com `CYCLE_ITEM_RETURNED` | o card nunca saiu de Tarefas; nada a mover |
| `integrated` | "Mudar" aplicado | `integrated`, `redo: working` | usa `workBase`; terminou, `redo: integrating` e novo merge em `merges` |
| `integrated` | redo falha | `integrated`, `redo: null` | fica a versão já integrada e o card mostra o erro |
| `integrated` | retirada | `withdrawn` | card em Tarefas |

A fila de integração é ordenada pelo fim do comando da etapa de PR. Enquanto o primeiro está em `measuring` ou `fixing`,
ninguém passa na frente: integrar outro mudaria a ponta e obrigaria a medir de novo.

### 5.2 Ciclo e branch

| Situação | `status` | `branch.phase` | Ocupa lugar |
|---|---|---|---|
| Rodando tarefas | `running` ou `paused` | `active` | sim |
| Última tarefa saiu da fila, `until: pull_request` | `running` | `finishing` | sim |
| PR aberta | `finished` | `pull_request` | não |
| Última tarefa integrada, `until: testing` | `finished` | `ready` | não |
| Parado pela pessoa ou por `onFailure: stop`, com tarefa integrada | `stopped` | `ready` | não (salvo item ainda `running`, como hoje em `holdsCycleLock`) |
| Gate ou conflito do fim sem solução | `finished` | `ready` com `error` | não |
| "Abrir PR" em `ready` | `finished` ou `stopped` | `finishing` e depois `pull_request` | não |
| Nenhuma integrada (as PRs pequenas abertas passam a apontar para a `main`, depois o ref é apagado) | `finished` ou `stopped` | `discarded` | não |
| PR mergeada | sem mudança | `merged` | não |
| PR fechada sem merge | sem mudança | `ready` | não |
| "Descartar" | sem mudança | `discarding` e depois `discarded` | não |

"Parar" cancela a run de ciclo viva. O item em `integrating` cujo merge ainda não aconteceu sai como `stopped`.

### 5.3 Escolha do próximo trabalho

```ts
// K/cycleWork.ts
export type CycleNextWork =
    | { kind: "none" }
    | { kind: "integrate"; slug: string }
    | { kind: "finish" }
    | { kind: "withdraw"; slugs: string[] }
    | { kind: "discard" }
    | { kind: "drop_branch" };            // nada integrado: apagar
export function nextCycleWork(cycle: CycleWorkState): CycleNextWork;
export function applyCycleWorkResult(cycle: CycleWorkState, op: CycleWorkOp, result: CycleWorkResult,
    at: string): { cycle: CycleWorkState; effects: CycleWorkEffect[] };
```

Ordem de prioridade: pausa ou run viva → `none`; `request: discard` → `discard`; `request: withdraw` → `withdraw`; fila
não vazia → `integrate`; `finishing` → `finish`. Toda transição termina chamando `driveCycle(board, cycleId)`, que
calcula o próximo trabalho e o enfileira. `driveCycle` também roda em `reconcileCycle` e no `tick`, então um passo perdido
é refeito.

### 5.4 Repetição segura de cada efeito no GitHub

| Efeito | Como repetir sem duplicar |
|---|---|
| Criar `cycle/*` | nome determinístico; `exists` confirmado por `getBranchHead` |
| `main` → ciclo | `POST /merges` responde 204 quando já está contido |
| Abrir PR pequena ou do ciclo | `openOrAdopt` (`PR/pull-request-open.ts:110`) adota a aberta do mesmo head e base |
| Merge da PR pequena | antes de mergear, `getPullRequest`: se já está `merged`, adota `mergeCommitSha`; o merge leva `sha` |
| Push do runner | só `ff`; rejeitado vira `stale` |
| Retirar | trailer `Agent-Board-Revert: <sha>` no commit; o runner pula sha já revertido em `origin/<cycle>` |
| Reaplicar | trailer `Agent-Board-Reapply: <sha>` na branch da tarefa |
| Branch de revert ou transplante | nome com sufixo estável (`revert/<slug>-<sha7>`, `<branch>-2`); existente e com o mesmo conteúdo é adotada |
| Fechar PR, trocar base, editar corpo | `PATCH` com o valor final |
| Apagar ref | 422 ou 404 conta como feito |
| Entrega do ciclo | `deliverCycle` só age em `phase: "pull_request"`; segunda chamada não faz nada |

### 5.5 Integração, passo a passo

1. Runner: `fetch`; worktree em `feat/<slug>`; `git merge --no-edit origin/<cycle>`. Conflito: `merge --abort` e
   `conflict { files }`.
2. Runner: instala, mede com `cycleGateOf`. Vermelho: `gate_failed`.
3. Runner: `git push origin HEAD:<branch>` sem força; `ready { headSha, baseSha: <ponta do ciclo usada>, files }`.
   `files` = `git diff --name-only <baseSha>...<headSha>`.
4. API: confere `getBranchHead(cycle) === baseSha` e `getPullRequest().headSha === headSha`. Diferente: volta à fila.
5. API: `mergePullRequest(n, { sha: headSha, method: "merge" })`. Ignora `mergeMethod` do board (`spec:142`). Merge
   recusado com 405 (regra do repositório) tira a tarefa com `CYCLE_ITEM_PULL_REQUEST_FAILED`; 409 volta à fila.
6. API: grava `merges`, `files`, card `cycleWork.state: "integrated"` e chama `driveCycle`.

Só o board escreve na branch do ciclo, uma run por vez, então nada entra entre os passos 4 e 5. Se uma pessoa empurrar
um commit nesse intervalo, o merge ainda vale para o `headSha` medido e a ponta diferente é coberta pelos gates do fim.

### 5.6 Fim do ciclo

`finish` faz na branch do ciclo o que `integrate` faz na da tarefa, com `base` = `main` da configuração. `ready` leva a
API a montar a descrição (`cyclePullRequestBody`, com `fitPullRequestBody`) e abrir a PR com `draft` da etapa de PR.
`conflict` e `gate_failed` abrem run `session` com `onConflict`/`onChecksFailed` e os mesmos limites da tarefa. Sem comando
ou sem solução, `phase: "ready"` com `CYCLE_FINISH_FAILED`, e "Abrir PR" tenta de novo.

---

## 6. PR do ciclo sem duplicar código

`K/pullRequest.ts` já trabalha sobre `CardPullRequest` e não sabe de card. O que amarra ao card é a camada `PR/`. Um
adaptador resolve:

```ts
// PR/pull-request-host.ts
export type PullRequestHost = {
    kind: "card" | "cycle";
    id: string;                                   // cardId ou cycleId
    pullRequest: CardPullRequest;
    activeRunId: string | null;
    dispatchAs: RunAuthor;                        // movedBy do card; criador do ciclo
    title: string;
    update(fn: (pr: CardPullRequest) => CardPullRequest | null): Promise<CardPullRequest | null>;
    note(event: PullRequestNote): Promise<void>;  // evento no card; branch.log no ciclo
    trigger(reason: "pr_conflict" | "pr_checks" | "pr_comment", by: RunAuthor): Promise<TriggerOutcome>;
    close(closure: PullRequestClosure): Promise<void>;
};
export const cardHost: (board: BoardRecord, card: CardRecord) => PullRequestHost;
export const cycleHost: (board: BoardRecord, cycle: CycleRecord) => PullRequestHost;
```

As funções atuais mantêm assinatura e viram invólucros de `cardHost`. Os testes existentes não mudam, e isso é o critério
da refatoração.

| Ponto | Hoje | Com ciclo |
|---|---|---|
| Webhook, PR sem card | ignorada (`PR/pull-request-webhook.ts:355`) | procura `cycleRepository.findByPullRequest(boardId, n)` via `openCyclePullRequests` |
| Conflito automático | ignora card com `cycleId` (`PR/pull-request-conflict.ts:40`) | segue ignorando a PR pequena; a do ciclo usa `autoConflictHead` com os limites de hoje |
| CI automático | ignora card com `cycleId` (`PR/pull-request-checks.ts:226`) | idem, com `autoChecksDecision` |
| PR pequena | n/a | sem conflito, CI ou comentário automático e sem botão de merge. O filtro é `pullRequest.baseRef !== config.repository.baseBranch`, porque `cycleId` é limpo quando a tarefa integra ou sai |
| Comentários | `onPullRequestComment` (`O/orchestrator.ts:586`) | `cycleHost.trigger("pr_comment")`; guardado se acima do limite ou com run viva; drenado no fim da run |
| Merge | método da etapa (`PR/pull-request-actions.ts:121`) | sempre `merge`; recusa com `CYCLE_ITEMS_RUNNING` se algum item tem `redo` |
| `syncCardPullRequest`, `reconcilePullRequests` | 5 cards por 60 s (`PR/pull-request-sync.ts:310`) | até 2 dos 5 lugares são de ciclos, pela `openCyclePullRequests` |
| Fechamento de PR pequena | n/a | `recordPullRequestClosed` não manda o card a Concluído nem enfileira liberação quando `baseRef !== config.baseBranch`. Mergeada pela pessoa no GitHub durante a fila: adotada como integração. Fechada pela pessoa: item sai |
| Merge na `main` | por card | `deliverCycle`: cards em Concluído, `deliveredAt` = `closedAt` da PR do ciclo |
| Squash ou rebase | n/a | após o merge, `getCommitParents(mergeCommitSha)` da PR do ciclo: dois pais, com a `headSha` da PR entre eles, é commit de merge e `isolatedRevert: true`. Um pai só é squash ou rebase e `isolatedRevert: false` |
| Checks da base | um aviso por card (`PR/pull-request-base-checks.ts:28`) | um por ciclo, dedupe `cycle_<id>_<sha>`; cards `delivered` ficam fora do laço |
| Revert da entrega | `revertPullRequest` (GraphQL) | ciclo inteiro: a mesma mutação na PR do ciclo, estado em `branch.revert`. Uma tarefa: seção 8 |

`get_card` numa run `session` devolve a mesma forma `AgentCardView`, com `slug: cycle-<id curto>`, `branch` do ciclo,
`repository.baseBranch: main`, `pullRequest` do ciclo e as specs integradas em `cycle.items`. `/resolve-conflicts`,
`/fix-checks` e `/mediate` funcionam sem saber que é um ciclo. `ask` é recusado com `AGENT_ASK_IN_CYCLE`, `post_update`
escreve em `branch.log` e `attach_artifact` é recusado com `AGENT_TOOL_NOT_AVAILABLE`.

O gate vermelho local chega a `/fix-checks` em `cycleGate: { command, output }` no `get_card`. O comando (e a cópia do
kit) ganha um passo: se `cycleGate` existe, a falha é essa, sem `gh run view`.

---

## 7. Regras puras (`@repo/kanban-contract`)

### 7.1 Esperas (Partes 2 e 3)

```ts
export type CycleWait =
    | { slug: string; kind: "dependency"; on: string; cycleId: string | null }   // null: mesma fila
    | { slug: string; kind: "files"; on: string; cycleId: string | null };
export function cycleWaits(input: {
    cycle: CycleState;
    others: { id: string; merged: boolean; items: CycleItemState[] }[];
    delivered: ReadonlySet<string>;          // já na main
}): CycleWait[];
```

| Regra | Espera? |
|---|---|
| Depende de item do mesmo ciclo que não está `integrated` | sim |
| Depende de item de outro ciclo aberto (não mergeado nem descartado) | sim, com `cycleId` |
| Depende de tarefa em `delivered` | não |
| Arquivo em comum com item `running`/`integrating` do mesmo ciclo | sim (regra `contends_on` de hoje) |
| Arquivo em comum com item `running`/`integrating`/`integrated` de outro ciclo aberto | sim |
| Arquivo em comum com item `pending` de outro ciclo | não: quem começa primeiro leva |

### 7.2 Avanço

`advanceCycle(cycle, event, at, context?: { waits: CycleWait[] })`. Sem `context`, o comportamento é o de hoje, e os
testes atuais de `cycle.test.ts` passam sem mudança. Com `context`:

1. Dependência que terminou sem integrar pula as dependentes, até estabilizar (`CYCLE_DEPENDENCY_LEFT`).
2. `pickCycleStarts` ignora quem está em `waits`.
3. Se nada está `running` ou `integrating`, nada começou e o ciclo não está pausado, todo `pending` vira `skipped`:
   `CYCLE_ITEM_RETURNED`.

O passo 3 não lê o estado do outro ciclo, só o fato de que não há como avançar agora. Ele também encerra um laço de
dependência dentro do mesmo ciclo.

### 7.3 Lugares e início

```ts
export const MAX_RUNNING_CYCLES = 1;                 // vira 3 no último bloco da Parte 3
export function cyclePlaces(cycles: Pick<CycleState, "status" | "items">[]): { used: number; free: number };
export function nextQueuedCycle(cycles: QueuedCycle[], eligible: ReadonlySet<string>): string | null;
// null se algum ciclo ocupa lugar; senão o primeiro por createdAt que esteja em `eligible`
```

### 7.4 Rodízio de runners (Parte 3)

```ts
export function pickFairRun<Run extends { queueRank: number | null; cycleId: string | null }>(
    ordered: readonly Run[], lastCycleId: string | null): Run | null;
```

`ordered` já vem de `compareRunnerQueue`. Se alguma run reservável tem `queueRank`, devolve a primeira (ordem da
pessoa). Senão, devolve a primeira cujo `cycleId` difere de `lastCycleId`, ou a primeira se não houver. Run fora de ciclo
conta como um grupo (`null`).

### 7.5 Retirada

```ts
export function withdrawImpact(items: readonly CycleItemState[], slug: string):
    { dependents: string[]; sameFiles: string[]; group: string[] };
```

`dependents` é transitivo entre integradas. `sameFiles` usa `files` e cai para `contendsOn` quando `files` está vazio.
`group` é o slug mais as duas listas, na ordem de merge.

### 7.6 Casos de teste obrigatórios

| Arquivo | Casos |
|---|---|
| `cycleBranch.test.ts` | nome determinístico e válido para `git check-ref-format`; `usesCycleBranch` com 1 tarefa, 2 tarefas, sem etapa de PR |
| `cycleWork.test.ts` | cada linha de 5.1 e 5.2; prioridade de 5.3; pausa devolve `none`; `onFailure: stop` com uma tarefa em `measuring`; resultado repetido não muda nada |
| `cycleWaits.test.ts` | cada linha de 7.1; A espera B e B espera A em ciclos diferentes: ambas voltam; laço dentro do ciclo; transitividade com três níveis; ciclo pausado não devolve ninguém |
| `cyclePlaces.test.ts` | PR aberta não ocupa; `stopped` com item rodando ocupa; fila por chegada pulando inelegível |
| `runnerQueue.test.ts` | alternância A, B, A; `queueRank` vence; um ciclo só; run fora de ciclo entre dois ciclos |
| `withdrawImpact.test.ts` | dependente transitivo; `files` vazio; nenhuma relação |

---

## 8. Sair, retirar, reverter e reabrir

| Ação | Onde | Passos |
|---|---|---|
| Tarefa sai do ciclo (falha, parada) | API | `cycleWork.state: "left"`; a branch fica e a PR pequena, se existir, continua aberta. Fechá-la mandaria o card para Tarefas pela regra atual de PR fechada, e ele tem de mostrar o motivo onde parou. A etapa corrigida pela pessoa roda com `workBase` enquanto o ciclo está aberto |
| Voltar ao ciclo (`rejoin`) | API | permitido com `branch.phase` em `active`, `ready` ou `pull_request` e card `left` com a branch viva. O item vira `pending`; `phase: pull_request` usa `redo` |
| Depois do merge do ciclo | API | `deliverCycle` aponta a PR do card para `main` (`PATCH base`) e limpa `workBase`. Com squash detectado, transplanta |
| Descartar | runner, `transplant` por tarefa | `git cherry-pick` dos commits da tarefa, sem merges, para `<branch>-2`, nascida da `main`. Integrada: `M^1..M^2` de cada merge `M`. Que saiu: `origin/<cycle>..<branch>`. Nos dois, `^origin/<main>`. O card passa a usar a branch nova; integradas voltam para Tarefas. Depois fecha PRs pequenas e a do ciclo, e só então apaga `cycle/*` |
| Transplante com conflito | runner | a branch nova não é publicada, o card fica com a branch antiga e o motivo, e a branch do ciclo **não** é apagada enquanto alguém depender dela |
| Retirar | runner, `withdraw` | `git revert -m 1 --no-edit` dos `merges` em ordem reversa; gate; push `ff`. Conflito ou gate: nada publicado, `branch.error` com `slugs` = `withdrawImpact().group` |
| Reverter uma entrega | runner, `revert` | branch `revert/<slug>-<sha7>` da `main`; `git revert -m 1`; gate; push. API abre a PR e grava em `card.deliveryRevert`; merge, sync e webhook são os de `PR/delivery-revert.ts` |
| Reverter o ciclo | API | `revertPullRequest` na PR do ciclo; ao mergear, todo card `delivered` vira `reverted` |
| Reabrir retirada ou revertida | runner, antes da sessão | `RunnerJob.prepare: { kind: "reapply"; shas }`: a branch recebe a base de trabalho e depois `git revert` dos commits de revert. Conflito encerra a etapa como `failed` com o motivo. Commit com dois pais leva `-m 1` |
| Última integrada retirada | API | fecha a PR do ciclo e apaga a branch |

`reapply` exige runner local: a primeira etapa depois de reabrir ignora a nuvem. `cycleWork.reapply` é limpo quando o
runner confirma o push.

Não há botão novo para reabrir. Card revertido sai de Concluído pela rota `move` ou por uma etapa (`runs`), como hoje;
card retirado já está em Tarefas. A rota `reopen` é só para descartados. Nos dois casos, o que liga o `reapply` é
`cycleWork.reapply` não vazio na primeira run criada.

| Como a tarefa saiu | `reapply` |
|---|---|
| Retirada do ciclo | os `reverts` dela; `workBase` continua sendo o ciclo enquanto ele estiver aberto, porque é lá que o revert existe |
| Entrega revertida sozinha | `deliveryRevert.pullRequest.mergeCommitSha` |
| Ciclo descartado | vazio: a branch nova já tem os commits |
| Ciclo inteiro revertido | vazio, e o card mostra que o caminho é reverter o revert do ciclo (`spec:229`, fora do corte) |

---

## 9. API, SDK, erros e telas

### 9.1 Rotas

Guard `requireBoardApi` em todas, em `RT/boards/[id]/cycles/`.

| Método e caminho | Papel | Entrada | Resposta |
|---|---|---|---|
| `POST /` | `trigger` | `CreateCycleRequest & { start?: "now" \| "queue" }` (ausente: `now`) | `CycleDTO` |
| `GET /preflight` | `view` | nada | `CyclePreflightDTO` |
| `POST /[cycleId]/start` | `trigger` | nada | `CycleDTO` |
| `POST /[cycleId]/pull-request` | `trigger` | nada; "Abrir PR" e "tentar de novo" | `CycleDTO` |
| `POST /[cycleId]/discard` | `trigger` | nada | `CycleDTO` |
| `POST /[cycleId]/pull-request/{ready,update-branch,merge,resolve-conflicts,revert}` | `trigger` | `merge: { headSha }` | `CycleDetailDTO` |
| `POST /[cycleId]/pull-request/sync` | `view` | nada | `CycleDetailDTO` |
| `POST /[cycleId]/pull-request/revert/{sync,merge}` | `view`, `trigger` | nada | `CycleDetailDTO` |
| `GET /[cycleId]/items/[slug]/impact` | `view` | nada | `{ dependents, sameFiles, group }` |
| `POST /[cycleId]/withdraw` | `trigger` | `{ slugs: string[] }` (1 a 10) | `CycleDetailDTO` |
| `POST /[cycleId]/items/[slug]/rejoin` | `trigger` | nada | `CycleDTO` |
| `POST /runner/runs/[runId]/cycle` | token do runner (`requireRunnerApi`) | `cycleWorkResultSchema` | `{ accepted: boolean }` |

`POST /boards/[id]/cards/[slug]/pull-request/revert` continua a mesma rota e escolhe o caminho por `card.cycleWork`. No
caminho do ciclo, `DeliveryRevert` ganha `runId: string | null`: com run viva, `deliveryRevertStatus` responde
`requesting` mesmo depois de `DELIVERY_REVERT_CLAIM_MS` (120 s), que mede só a chamada ao GitHub.

```ts
export type CyclePreflightDTO = {
    places: { used: number; max: number };
    runner: "ready" | "offline" | "outdated";
    gate: "on" | "no_verify" | "sandbox";
    /** null: o GitHub não respondeu. Só avisa, nunca bloqueia. */
    github: { mergeCommitAllowed: boolean; linearHistory: boolean } | null;
    runningCount: number;
};
```

`CycleDTO` ganha `branch: CycleBranchDTO | null`, `startMode`, `startError` e os campos novos do item. `CardDTO` ganha
`cycleWork`. Exemplo de resposta de `POST /cycles`:

```json
{ "data": { "id": "c1", "status": "running", "startMode": "now", "startError": null,
  "branch": { "name": "cycle/2027-01-02-c1", "phase": "active", "pullRequest": null, "error": null },
  "items": [ { "slug": "a", "status": "running", "dependsOn": [], "waitsFor": [], "merges": [] },
             { "slug": "b", "status": "pending", "dependsOn": ["a"],
               "waitsFor": [{ "slug": "b", "kind": "dependency", "on": "a", "cycleId": null }], "merges": [] } ] } }
```

### 9.2 Códigos de erro e textos (`I/packages/shared/utils.ts`, `apiErrors`)

| Código | Status | Texto |
|---|---|---|
| `CYCLE_SLOTS_FULL` | 409 | Já há três ciclos rodando. Coloque este na fila. |
| `CYCLE_RUNNER_REQUIRED` | 409 | Um ciclo com duas ou mais tarefas precisa do seu runner local ligado. Ligue o runner ou coloque o ciclo na fila. |
| `CYCLE_RUNNER_OUTDATED` | 409 | Seu runner não conhece a branch do ciclo. Atualize o runner para começar. |
| `CYCLE_BRANCH_REJECTED` | 422 | O GitHub recusou criar a branch do ciclo. Confira as regras de branch do repositório. |
| `CYCLE_NOT_QUEUED` | 409 | Este ciclo já saiu da fila. |
| `CYCLE_BRANCH_NOT_READY` | 409 | A branch deste ciclo não está pronta para isso. Recarregue a página. |
| `CYCLE_WORK_PENDING` | 409 | O ciclo está terminando outra operação. Tente de novo em instantes. |
| `CYCLE_ITEM_NOT_INTEGRATED` | 409 | Esta tarefa não está integrada no ciclo. |
| `CYCLE_ITEM_CANNOT_REJOIN` | 409 | Esta tarefa não pode mais voltar ao ciclo. |
| `CYCLE_ITEMS_RUNNING` | 409 | Uma tarefa do ciclo está sendo refeita. Espere ela terminar para fazer o merge. |
| `CYCLE_REVERT_NOT_ISOLATED` | 409 | O merge deste ciclo foi feito com squash ou rebase. Só dá para reverter o ciclo inteiro. |
| `CARD_INTEGRATED_IN_CYCLE` | 409 | Esta tarefa está integrada num ciclo. Retire a tarefa do ciclo primeiro. |
| `CYCLE_ITEM_CONFLICT` | item | O conflito com a branch do ciclo não foi resolvido. |
| `CYCLE_ITEM_GATE_FAILED` | item | A verificação falhou depois de juntar a tarefa ao ciclo. |
| `CYCLE_ITEM_PULL_REQUEST_FAILED` | item | O GitHub recusou o merge da tarefa na branch do ciclo. |
| `CYCLE_DEPENDENCY_LEFT` | item | A tarefa de que ela depende saiu do ciclo. |
| `CYCLE_ITEM_RETURNED` | item | Só restavam tarefas em espera, e ela voltou para Tarefas. |
| `CYCLE_WITHDRAW_CONFLICT` | fase | Retirar só esta tarefa gera conflito. Nada mudou. |
| `CYCLE_WITHDRAW_GATE_FAILED` | fase | A verificação falhou sem esta tarefa. Nada mudou. |
| `CYCLE_FINISH_FAILED` | fase | O ciclo terminou, mas a branch não passou na verificação final. |

`B12` inclui o teste que percorre os códigos do contrato e confere a chave em `apiErrors`.

### 9.3 Telas

Reutilizam os componentes e tokens do board. Sem paleta, fonte ou acento novos. Motion: nenhuma transição nova além das
dos componentes `Dialog` e `Collapsible` do design system.

| Tela | Objeto principal | Estados | Componentes |
|---|---|---|---|
| Novo ciclo (`B/(pages)/[id]/cycles/new/NewCycleClient.tsx`) | a lista ordenada de tarefas | carregando, sem tarefas, com dependência interna, cheio (10), erro | `Table` existente; `ConcurrencyField` (`:129`) como molde de `StartModeField`; `CyclePreflightNotices` novo |
| Ciclos (`BoardCyclesClient.tsx`) | os ciclos rodando, até 3, e a fila abaixo | carregando, vazio, 1 a 3 rodando, fila esperando runner, erro | cartões atuais; selo de fase; "Começar agora" na linha da fila |
| Ciclo (`[cycleId]/CycleDetailClient.tsx`) | a fila de tarefas com o passo da integração | rodando, integrando, esperando runner, terminando, pronta sem PR, com PR, erro no fim, mergeada, revertida, descartada, ciclo antigo | `CycleQueue`, `CycleProgressTable`; `CycleBranchPanel` e `CyclePullRequestPanel` novos; `PullRequestDetails` (`CardPullRequest.tsx:217`) |
| Retirar do ciclo (diálogo) | o que mais é afetado | carregando impacto, sem relação, com grupo, conflito na tentativa anterior | estrutura de `RevertDeliveryDialog.tsx:86` |
| Card | selo "Integrada no ciclo" com link para o ciclo | trabalhando, integrada, saiu, retirada, entregue pelo ciclo, revertida | `CycleBadge.tsx`, `cardCycleMark.ts`; `CardPullRequest.tsx` mostra a PR pequena sem botões de merge |
| Runners | a fila de execuções | inclui "Integração do ciclo" | `RunnerList.tsx:57`, `RunnerQueueClient.tsx:54` |

Separar de `CardPullRequest.tsx` a parte de ações (`:477`, `:572-661`) em `PullRequestActionsView` com callbacks por
props, usada pelo card e pelo ciclo.

Consultas: `queryKeys.ts:80-82` ganha `boardCyclePreflight(boardId)` e `boardCycleImpact(boardId, cycleId, slug)`. Hooks
em `B/(hooks)/useBoardCycleCrud.tsx`. `cycleRefetch.ts` mantém 15 s enquanto houver `activeRunId`, fase `finishing` ou
`discarding`, ou PR aberta com checks pendentes.

Textos novos em `I/apps/app/pages/common/boards.ts`, bloco `cycles`, subárvores `start`, `preflight`, `branch`,
`pullRequest`, `withdraw`, `discard`, `waits`, `steps`. Textos que hoje supõem um ciclo só ou uma PR por tarefa:
linhas 1007, 1056, 1058, 1059, 1092, 1099, 1123, 1166, 1205, 1220, 2537, 2551 e 2555. Exemplos:

| Chave | Texto |
|---|---|
| `start.now` / `start.queue` | Começar agora / Entrar na fila |
| `start.queueHint` | Começa sozinho quando nenhum outro ciclo estiver rodando. |
| `preflight.noGate` | O `board.yml` não tem comando de verificação. As tarefas vão ser juntadas sem teste. |
| `preflight.sandbox` | Com o sandbox ligado, o board não roda a verificação. As tarefas vão ser juntadas sem teste. |
| `preflight.mergeCommit` | Este repositório não aceita commit de merge. O merge da PR do ciclo vai ser recusado até isso mudar no GitHub. |
| `branch.waitingRunner` | Esperando seu runner local para juntar a próxima tarefa. |
| `waits.dependency` | Espera por {task}, do ciclo {cycle}. |
| `waits.files` | Muda um arquivo que {task}, do ciclo {cycle}, também muda. |
| `badge.integrated` | Integrada no ciclo |
| `withdraw.title` | Retirar {task} do ciclo? |

---

## 10. Efeitos em outras partes

| Parte | O que muda | Bloco |
|---|---|---|
| Liberação por dependência (`O/release.ts:274`) | `deliveredSlugs` aceita `cycleWork.state === "delivered"`; a fila recebe todos os slugs do ciclo numa escrita | B11 |
| Números do fluxo (`K/flowMetrics.ts:372`) | `deliveredAt` = `cycleWork.deliveredAt ?? pullRequest.closedAt ?? movedAt` | B11 |
| Notas de entrega (`K/deliveryNotes.ts:8`, `:85`) | `cycle_conflict` e `cycle_gate` em `PULL_REQUEST_COMMAND_TRIGGERS`; link para a PR do ciclo | B11 |
| Notificações (`A/lib/board-notifications.ts:444`, `:486`, `:541`) | PR pequena não notifica; PR do ciclo usa `notifyPullRequest`; fim do ciclo diz se há PR, branch pronta ou erro | B9, B11 |
| Base quebrada | um aviso por ciclo | B11 |
| Auditoria do backlog (`K/backlogAudit.ts:54`) | card `delivered` conta como PR mergeada | B11 |
| Sincronização (`A/lib/card-sync.ts:379`, `A/repositories/card.repository.ts` `canRelocate`) | card com `cycleWork.state` em `working` ou `integrated` não é movido, mesmo sem `cycleId`. A spec só aparece arquivada na `main` depois do merge | B8 |
| Descarte (`A/lib/card-discard.ts:89`) e arrastar para Tarefas ou Concluído (`decideCardMove`, rota `move`) | tarefa integrada: `CARD_INTEGRATED_IN_CYCLE` | B8 |
| "Mudar" (`O/cycle-decisions.ts`) | `applyDecisionChanges` com card integrado dispara com `workBase` e marca `redo` | B11 |
| Retenção (`A/lib/artifact-retention.ts`) | sem mudança: é por evento de card. `branch.log` é limitado a 50 | n/a |
| Agendamento (`O/cycle-schedule.ts:127`) | `previous_active` continua; fila quando falta lugar ou runner | B20 |

**Orçamento de leitura do Firestore.** `applyAdvance` passa de 2 para no máximo 2 + ciclos abertos + dependências
externas dos pendentes, e só roda quando um item muda. A run `cycle` conta em `activeRunCount` como as outras, então o
`tick` continua saindo cedo quando não há run viva e, com um ciclo esperando runner, move o relógio no máximo uma vez por
`BOARD_CLOCK_INTERVAL_MS` (`O/tick-safely.ts`). O claim do runner não ganha consulta: `waitingRunsQuery`
(`runner.repository.ts:331`) já traz toda run local sem runner. Uma tela aberta num ciclo não faz leitura nova além do detalhe de hoje. `reconcilePullRequests`
mantém o teto de 5 leituras no GitHub por 60 s.

---

## 11. Ordem de execução

### Regras para o `/develop`

- Um bloco por vez, na ordem, com commit e push ao fechar. Marque a linha na tabela de `develop/handoff.md`:

  ```markdown
  | bloco | status | commits | gate | observação |
  |-------|--------|---------|------|------------|
  | B1    | done   | abc1234 | contract test+typecheck | - |
  ```

- Gate do bloco: `pnpm --filter <workspace> typecheck && pnpm --filter <workspace> test -- <arquivos>` e
  `pnpm check`. Bloco que muda o contrato roda também o typecheck de `api`, `app` e `runner`.
- Gate completo (`pnpm turbo run lint typecheck test test:emulator`) só no fim de cada parte.
- Até B14, nenhum ciclo recebe `branch`: o código novo existe e é testado, mas o produto se comporta como hoje.
- **Os 28 blocos não cabem numa execução** (200 turnos, 90 min). Perto de 160 turnos ou 75 minutos, feche o bloco
  corrente, grave a tabela de progresso, faça commit e push e encerre com `complete_stage(failed)`, dizendo no `summary`
  o próximo bloco. Não abra outro bloco e não deixe o limite chegar: o board repete sozinho uma etapa que o agente
  encerrou com `failed`, até `limits.maxStageRetries` vezes (`isRetryableFailure`, `K/run.ts:81`), mas `turn_limit` não
  se repete e tira a tarefa do ciclo.
- `success` só com os 28 blocos prontos. Entregar metade como `success` manda código incompleto para o `/review`.
- A execução seguinte é uma sessão nova. Ela lê o `handoff.md`, confere com `git log` e segue do primeiro bloco aberto.
- Blocos da mesma letra de grupo na coluna "Paralelo" não tocam os mesmos arquivos.

| Parte | Blocos | Paralelo depois da dependência |
|---|---|---|
| 1 | B1 a B15 | B2+B3 (runner), B4, B5 depois de B1 |
| 2 | B16 a B18 | n/a |
| 3 | B19 a B23 | B22 junto com B20 |
| 4 | B24 a B28 | B24 (runner) junto com B25 |

### Parte 1

**B1. Contrato: tipos, run e resultado.**
Arquivos: `K/cycleBranch.ts`, `K/cycleWork.ts` (novos), `K/cycle.ts`, `K/run.ts`, `K/runner.ts`, `K/index.ts`.
Mudança: seção 2.1, 3.1, 3.3, 5.3; `canRunWork`; gatilhos `cycle_conflict`, `cycle_gate`, `cycle_work` em
`RUN_TRIGGERS`; `RunnerJob` com `repository.workBase?`, `cycleWork?`, `prepare?`. `runnerClaimSchema.kinds` aceita
`"cycle"`. `RUN_KINDS` é copiado em `R/job.ts:12-17` e comparado por `runnerConstants.test.ts`: atualize a cópia e, em
`R/api.ts` `claimRequest`, filtre `"cycle"` até B3. Preencha os `switch`/mapas por `kind` que o typecheck apontar
(`A/lib/card-live-activity.ts:12`, `O/executor.ts:71`, `RunnerList.tsx:57`, `R/run-job.ts`, `R/session.ts:53`).
Testes: `cycleBranch.test.ts`, `cycleWork.test.ts`.
Commits: `feat(kanban-contract): describe the cycle branch and its work`, `chore(runner): mirror the cycle run kind`.

**B2. Runner: duas bases.**
Arquivos: `R/git.ts`, `R/run-job.ts`, `R/session.ts`, `R/unpushed-work.ts`, `R/job.ts`.
Mudança: `workBaseOf(job) = job.repository.workBase ?? job.repository.baseBranch`, aplicada conforme a seção 4.
`protectedBranchesOf` inclui `workBase`.
Testes: em `git.test.ts`, branch nova nasce de `workBase`; em `runJob.test.ts`, com repositório real de
`gitFixtures.ts`, a tarefa 1 muda `.claude/settings.json` na branch do ciclo e a sessão da tarefa 2 usa o da `main`; em
`protectedBranch.test.ts`, commit e push em `cycle/x` recusados; sem `workBase`, nada muda.
Commit: `feat(runner): split the work base from the config base`.

**B3. Runner: operações mecânicas e gate.**
Arquivos: `R/cycle-work.ts`, `R/measure.ts` (novos), `R/stage-gate.ts`, `R/run-job.ts`, `R/api.ts`.
Mudança: `runCycleWork(job, deps): Promise<CycleWorkResult>` para `integrate` e `finish` (5.5, passos 1 a 3); `session`
segue o caminho normal de `runJob` com worktree na branch do ciclo. `reportCycleWork(runId, result)` no cliente.
`claimRequest` passa a anunciar `"cycle"`.
Testes: `cycleWork.test.ts` no runner, com git real em diretório temporário: merge limpo, conflito abortado sem sujeira,
gate vermelho sem push, push rejeitado vira `stale`, repetir depois do push não cria commit. Comando de gate falso.
Commits: `refactor(runner): share the command measurement`, `feat(runner): integrate a task into its cycle branch`.

**B4. API: mappers, repositórios e listas do board.**
Arquivos: `A/mappers/{cycle,card,run,board,runner}.mapper.ts`, `A/repositories/cycle.repository.ts`,
`A/repositories/board-revision.ts`, `packages/sdk/src/types/board/{cycle,card}.ts`.
Mudança: campos da seção 2 com defaults; `cycleIdsOf(board)` lê listas com queda para os campos antigos; escrita das
listas junto com os campos antigos.
Testes: `cycleMapper.test.ts` e `boardMapper.test.ts`: documento antigo sem campo nenhum; ida e volta com `branch`.
Commits: `feat(sdk): expose the cycle branch`, `feat(api): store the cycle branch`.

**B5. API: cliente do GitHub.**
Arquivos: `A/lib/github/github-client.ts`, `github-rest-client.ts` (verbos `PATCH` e `DELETE` em `send`, `:388`),
`github-fake-client.ts`.
Mudança: `deleteBranchRef(repo, branch)`, `mergeBranch(repo, { base, head })` → `merged | up_to_date | conflict |
refused`, `updatePullRequest(repo, n, { state?, base?, body? })`, `getMergeSettings(repo)`,
`getBranchRules(repo, branch)` → `string[]`, `getCommitParents(repo, sha)`. No fake, `compareBehindBy` passa a respeitar
a base e o merge de `feat/<slug>` numa base que não é a `main` deixa de marcar a spec como `done` (`:923-931`).
Testes: um por método no cliente REST com `fetch` falso (status 201, 204, 409, 403, 422); fake com a base do ciclo.
Commit: `feat(api): merge, retarget and delete branches through the app`.

**B6. API: base de trabalho nas execuções.**
Arquivos: `A/repositories/run.repository.ts`, `O/decide.ts`, `O/executor-choice.ts`, `A/lib/runner/{runner-job,runner-claim}.ts`,
`A/lib/agent-contract/agent-card-view.ts`, `PR/pull-request-open.ts`, `A/lib/branch-changes/branch-changes-read.ts`.
Mudança: `workBaseOf(card) = card.cycleWork && state ∈ {working, integrated, left, withdrawn} ? card.cycleWork.branch : null`;
`newRunFor` copia para `run.workBase`; demais pontos da seção 4. `protectedBranches` do job recebe a branch do ciclo.
Testes: `runnerJob.test.ts`, `runnerClaim.test.ts` (runner sem `"cycle"` não pega), `orchestratorDecide.test.ts` (dispatch),
`pullRequestOpen.test.ts` (base do ciclo).
Commit: `feat(api): run cycle tasks against their work base`.

**B7. API: fila de runs de ciclo.**
Arquivos: `run.repository.ts` (`enqueueCycleRun`, `settleCycleRun`), `O/cycle-work.ts` (novo: `driveCycle`,
`onCycleWorkResult`), `O/orchestrator.ts` (`endRun`, `tick`), `A/lib/runner/runner-claim.ts` (isenção em
`findUnclaimed`), `A/lib/agent-contract/agent-guard.ts`, `RT/runner/runs/[runId]/cycle/route.ts`,
`O/fake-executor.ts`.
Testes: `cycleWork.emulator.test.ts` (duas chamadas simultâneas de `enqueueCycleRun` criam uma run; precisa do emulador
porque o objeto é a transação); `runnerRoutes.test.ts` (resultado repetido, runner de outra pessoa, schema inválido);
`orchestratorTick.test.ts` (`runner_lost` reenfileira sem contar; run sem runner não expira).
Commit: `feat(api): queue the cycle's own runs`.

**B8. API: integração.**
Arquivos: `O/cycle-work.ts`, `O/cycle.ts`, `O/orchestrator.ts` (`completeRun`, `openPullRequestOnEntry`,
`settlePullRequest`), `O/decide.ts` (`cycleTransition`, `cycleIdAfter` mantém o ciclo em `cycle_conflict` e
`cycle_gate`), `PR/pull-request-closure.ts`, `card-sync.ts`, `card-discard.ts`, `decideCardMove`, `agent-card-view.ts` (`cycleGate`).
Mudança: tabela 5.1 e seção 5.5. `cycleHoldStageKey` devolve `null` para ciclo com branch nos dois `until`. Trazer a
`main` antes de cada tarefa.
Testes: `cycleIntegration.test.ts` com fake do GitHub: caminho feliz, ponta andou, conflito até o limite, gate até o
limite, `onFailure: stop`, sem `onConflict`, merge já feito é adotado, parar durante `measuring`; `cardSyncRelocate` com
card integrado.
Commits: `feat(api): integrate tasks into the cycle branch`, `fix(api): keep integrated cards in place`.

**B9. API: fim do ciclo.**
Arquivos: `O/cycle-work.ts`, `PR/cycle-pull-request-body.ts` (novo), `O/cycle.ts` (`stopCycle`, `closeAdvance`),
`board-notifications.ts`.
Mudança: seção 5.6 e 5.2. Corpo da PR: integradas (nome, link do card, resumo, `#n`, sha), as que saíram e o motivo,
pendências de infra, decisões. Corta primeiro as decisões, depois os resumos.
Testes: `cyclePullRequestBody.test.ts` (ordem, corte, texto de agente escapado para não mencionar `@login` nem fechar
issue), `cycleFinish.test.ts` (rascunho, `testing`, parado, nenhuma integrada apaga a branch, falha no fim).
Commit: `feat(api): close a cycle with one pull request`.

**B10. API: PR do ciclo viva.**
Arquivos: `PR/pull-request-host.ts` (novo), `pull-request-{webhook,sync,conflict,checks,actions}.ts`, `O/orchestrator.ts`
(`onPullRequestComment`), `A/lib/agent-contract/{agent-context,agent-cycle-view,agent-tools}.ts`.
Mudança: seção 6. Faça em dois commits: primeiro o adaptador só com `cardHost`, com os testes atuais intactos.
Testes: `cyclePullRequest.test.ts`: webhook de PR do ciclo, conflito dispara, CI dispara e respeita o teto, comentário
acima do limite guardado e drenado, sem `onPrComment` nada dispara, merge sempre `merge`; PR pequena não dispara nada.
Commits: `refactor(api): detach pull request upkeep from the card`, `feat(api): keep the cycle pull request up to date`.

**B11. API: entrega e efeitos.**
Arquivos: `O/cycle-delivery.ts` (novo), `O/release.ts`, `PR/pull-request-base-checks.ts`, `O/cycle-decisions.ts`,
`K/{flowMetrics,deliveryNotes,backlogAudit}.ts`.
Mudança: `deliverCycle`, detecção de squash, seção 10, `redo`.
Testes: `cycleDelivery.emulator.test.ts` (webhook e sync ao mesmo tempo entregam uma vez, um só `releaseQueue`);
unitários de métricas, notas, auditoria e de um aviso de base por ciclo.
Commits: `feat(kanban-contract): date deliveries by the cycle merge`, `feat(api): deliver every task of a merged cycle`.

**B12. SDK, rotas e textos de erro.**
Arquivos: `packages/sdk/src/actions/boardCycle/action.ts`, tipos, rotas `pull-request/*`, `discard` (só o caso sem
tarefa a transplantar; o resto responde `CYCLE_BRANCH_NOT_READY` até B26), `preflight`, `start`, `I/packages/shared/utils.ts`.
Testes: `boardCyclesRoutes.test.ts` (papel, corpo, cada código), cobertura de `apiErrors`.
Commits: `feat(sdk): add the cycle branch actions`, `feat(api): expose the cycle branch`, `feat(internationalization): explain the cycle branch errors`.

**B13. App: detalhe do ciclo e selo.**
Arquivos: `CycleDetailClient.tsx`, `CycleBranchPanel.tsx`, `CyclePullRequestPanel.tsx`, `PullRequestActionsView.tsx`,
`CardPullRequest.tsx`, `cycleProgress.ts`, `cardCycleMark.ts`, `CycleBadge.tsx`, `BoardCardItem.tsx`, runners, hooks.
Testes: `cycleDetailClient.test.tsx` por estado da tabela 9.3 ("Descartar" só aparece a partir de B27), `cardPullRequest.test.tsx` sem regressão e sem botão de
merge na PR pequena.
Commits: `refactor(app): share the pull request actions`, `feat(app): show the cycle branch and its pull request`, `feat(internationalization): add the cycle branch copy`.

**B14. Ligar: Novo ciclo e criação da branch.**
Arquivos: `O/cycle.ts` (`createCycle`, `startCycle`), `O/cycle-preflight.ts` (novo), `cycle.repository.ts`
(`startOnBoard`), `O/cycle-schedule.ts` (usa o mesmo `startCycle`), `NewCycleClient.tsx`, `CyclePreflightNotices.tsx`.
Mudança: `usesCycleBranch(config, slugs.length)` cria o ref e começa. Exige runner do criador. "Entrar na fila" já vale
aqui, com um lugar só. Recusa do GitHub com "Começar agora": o ciclo não é criado e volta `CYCLE_BRANCH_REJECTED`; na
fila: `startError`, e a próxima passada tenta de novo. `startItems` grava `cycleWork: working` no card.
Testes: `cycleStart.test.ts` (1 tarefa sem branch, 2 com branch, sem runner, runner antigo, recusa, corrida que perde a
transação apaga o ref), `newCycleClient.test.tsx` (botão desabilitado com motivo, avisos de gate e de commit de merge).
Commits: `feat(api): start cycles on their own branch`, `feat(app): warn before a cycle starts`.

**B15. CI, kit, comandos e docs da Parte 1.** Seção 13. Gate completo.
Commits: `ci: run only on pull requests to protected branches`, `docs(claude): work from the card's base branch`,
`docs(board): describe the cycle branch`, e `chore(kanban-contract): bump the kit version`.

### Parte 2

**B16. Regras de espera.** `K/cycleWaits.ts`, `K/cycle.ts` (`advanceCycle` com `context`), `cycleDependencyWarnings`.
Testes: 7.1 e 7.2 no escopo do mesmo ciclo. Commit: `feat(kanban-contract): hold tasks until their dependency lands`.

**B17. API: dependências no ciclo.** `O/cycle.ts` (`isCycleCandidate` aceita card aprovado cujos bloqueios são todos
`dependency_pending` em slugs escolhidos), `O/decide.ts` (`decideTrigger` com `skipReadiness` para o início do ciclo,
depois da transação confirmar a dependência), `cycle.repository.ts` (`waitsFor`, vaga com `integrating`).
Testes: aceita `b` com `a` no mesmo ciclo, recusa com dependência fora; `b` só começa após `a` integrada; `a` sai, `b` e
`c` pulados; concorrência 2 não abre a vaga durante `integrating`; `contends_on` ainda segura.
Commit: `feat(api): accept tasks that depend on each other in one cycle`.

**B18. App: espera na tela.** `NewCycleClient.tsx`, `CycleQueue.tsx`, textos `waits`. Reordenar que põe a dependente
antes mostra o aviso de hoje, sem bloquear. Gate completo.
Commits: `feat(app): show what a cycle task waits for`, `feat(internationalization): add the cycle wait copy`.

### Parte 3

**B19. Vários ciclos, trava por lugar.** `cycle.repository.ts` (`createOnBoard`, `writeAdvance`, `setPaused`, `stop`),
`run.repository.ts` (`pausedCycleIdOf` vira `pausedCycleIdsOf`, `:318`; `promote`, `:1367`), `O/decide.ts`
(`pickPromotions` com `heldCycleIds`), `K/cyclePlaces.ts`.
Testes no emulador: dois `createOnBoard` simultâneos respeitam o teto; dois ciclos avançando juntos disparam cada tarefa
uma vez; pausar A não segura a run de B; slug em dois ciclos recusado. `MAX_RUNNING_CYCLES` injetável no teste.
Commits: `feat(kanban-contract): count the places running cycles take`, `feat(api): track several running cycles`.

**B20. Início, fila e agendamento.** `O/cycle.ts` (`startNextQueued` por `nextQueuedCycle`), `O/cycle-schedule.ts`,
rota `start`. Elegibilidade (runner do criador) calculada antes da transação. Gatilhos: fim de ciclo, `tick-safely.ts` e
o primeiro claim de um runner que estava offline.
Testes: fila pula inelegível e guarda `CYCLE_RUNNER_REQUIRED` em `startError`; com ciclo rodando a fila não anda sozinha;
"Começar agora" na fila com e sem lugar; agendado com as três saídas.
Commit: `feat(api): start queued cycles by arrival and runner`.

**B21. Espera entre ciclos.** `K/cycleWaits.ts` com `others`, `applyAdvance` lendo `openCycleIds`, avanço dos demais
ciclos quando um é entregue, descartado ou integra tarefa.
Testes: cada linha de 7.1 com `cycleId`; dois ciclos que esperam um pelo outro terminam; no emulador, início simultâneo
de tarefas com arquivo em comum em ciclos diferentes deixa uma só começar.
Commits: `feat(kanban-contract): wait across cycles`, `feat(api): hold tasks another cycle already touches`.

**B22. Rodízio.** `K/runnerQueue.ts` (`pickFairRun`), `A/repositories/runner.repository.ts:507` (`claimNext` grava
`lastCycleId` no documento do runner, já lido e escrito ali).
Testes: 7.4 e `runnerClaimTransaction.test.ts`. Commits: `feat(kanban-contract): alternate runs between cycles`,
`feat(api): rotate runners across cycles`.

**B23. App com três ciclos, e ligar.** `BoardCyclesClient.tsx`, `NewCycleClient.tsx:211` (o `find` de ciclo ativo vira
lista), `QueuedNotice`, `BoardCycleScheduleForm.tsx:131`, `cardCycleMark.ts`, textos. `MAX_RUNNING_CYCLES = 3`; para de
gravar `runningCycleId`/`pausedCycleId`. Docs da parte. Gate completo.
Commits: `feat(app): run up to three cycles side by side`, `feat(kanban-contract): allow three running cycles`,
`docs(board): describe concurrent cycles`.

### Parte 4

**B24. Runner: retirar, reverter, transplantar e reaplicar.** `R/cycle-work.ts`, `R/prepare.ts` (novo), `R/run-job.ts`.
Testes com git real: `revert -m 1` de dois merges em ordem reversa; conflito não deixa nada publicado; repetir depois do
push não cria commit; transplante leva só os commits da tarefa; reaplicar traz de volta o arquivo revertido.
Commits: `feat(runner): revert a task out of its cycle`, `feat(runner): bring back reverted work`.

**B25. API: retirar, voltar e reabrir.** `K/withdrawImpact.ts`, `O/cycle-withdraw.ts`, rotas `withdraw`, `impact`,
`rejoin`, `card.cycleWork.reapply` em `newRunFor`.
Testes: impacto; grupo proposto após conflito; última tarefa retirada fecha a PR; `rejoin` recusado após merge; primeira
etapa com `prepare` e sem nuvem.
Commits: `feat(kanban-contract): list what a withdrawal touches`, `feat(api): withdraw a task from its cycle`.

**B26. API: reverter entrega, reverter ciclo e descartar.** `PR/delivery-revert.ts`, `K/deliveryRevert.ts`
(`deliveryRevertRefusal` com `isolatedRevert === false`), `O/cycle-discard.ts`, rotas.
Testes: revert isolado abre PR só com ela; squash recusa com `CYCLE_REVERT_NOT_ISOLATED`; revert do ciclo marca todos;
descarte transplanta, fecha as PRs e só então apaga; transplante com conflito preserva a branch do ciclo; depois do
merge, a PR de quem saiu passa a apontar para a `main`.
Commits: `feat(api): revert one task of a merged cycle`, `feat(api): discard a cycle and keep its work`.

**B27. App: diálogos.** `WithdrawTaskDialog.tsx`, `DiscardCycleDialog.tsx`, `RevertCycleDialog.tsx`,
`CardDeliveryRevert.tsx:122`, `RevertDeliveryDialog.tsx:86`, textos.
Testes: por estado da tabela 9.3; foco volta ao botão; ação indisponível com motivo após squash.
Commits: `feat(app): withdraw, revert and discard cycle work`, `feat(internationalization): add the withdrawal copy`.

**B28. Docs finais e gate completo.** Revisão de `docs/board/*`, glossário, `handoff.md`.
Commit: `docs(board): describe how work leaves a cycle`.

---

## 12. Critério da spec, bloco e teste

| `spec:` | Critério | Blocos | Teste |
|---|---|---|---|
| 117 | branch criada, recusa com motivo | B5, B14 | `cycleStart.test.ts` |
| 119 | `feat/<slug>` nasce da ponta do ciclo | B2, B6 | `git.test.ts`, `runnerJob.test.ts` |
| 120 | `main` trazida antes de cada tarefa | B5, B8 | `cycleIntegration.test.ts` |
| 122 | base de trabalho × configuração | B2, B6 | `runJob.test.ts`, `runnerJob.test.ts` |
| 124 | runner antigo não recebe | B1, B6, B14 | `runnerClaim.test.ts`, `cycleStart.test.ts` |
| 126 | hook protege a branch do ciclo | B2, B6 | `protectedBranch.test.ts` |
| 128 | uma tarefa: como hoje | B1, B14 | `cycleBranch.test.ts`, `cycleStart.test.ts` |
| 130 | exige runner do criador | B14 | `cycleStart.test.ts`, `newCycleClient.test.tsx` |
| 136 | PR pequena e fila | B6, B8 | `pullRequestOpen.test.ts`, `cycleIntegration.test.ts` |
| 138 | integra uma por vez, sessão só se precisar | B3, B7, B8 | `cycleWork.test.ts` (runner e contrato) |
| 140 | recomeça se algo mudou | B3, B8 | `cycleIntegration.test.ts` |
| 142 | commit de merge, sha guardado | B8 | `cycleIntegration.test.ts` |
| 143 | gate da última etapa com `verify`, aviso | B1, B3, B14 | `cycleWork.test.ts`, `newCycleClient.test.tsx` |
| 146 | sai do ciclo com motivo, `onFailure` | B8 | `cycleIntegration.test.ts` |
| 148 | queda do runner | B7, B9, B13 | `orchestratorTick.test.ts`, `cycleDetailClient.test.tsx` |
| 151 | selo e Concluído no merge | B8, B11, B13 | `cycleDelivery.emulator.test.ts` |
| 156 | fim: `main`, gates, PR | B3, B9 | `cycleFinish.test.ts` |
| 158 | "até Testando" | B8, B9, B12, B13 | `cycleFinish.test.ts` |
| 161 | descrição da PR | B9 | `cyclePullRequestBody.test.ts` |
| 163 | PR na tela, merge manual com commit de merge | B10, B12, B13 | `cyclePullRequest.test.ts`, `cycleDetailClient.test.tsx` |
| 165 | conflito e CI disparam no ciclo | B10 | `cyclePullRequest.test.ts` |
| 166 | comentário dispara com limite | B10 | `cyclePullRequest.test.ts` |
| 169 | CI só em `main` e `production`; kit | B15 | leitura do workflow; `/test` mede numa PR real |
| 171 | nenhuma integrada apaga a branch | B9 | `cycleFinish.test.ts` |
| 172 | parado no meio: abrir ou descartar | B9, B12, B13, B26 | `cycleFinish.test.ts`, `cycleDiscard.test.ts` |
| 176 | paralelas, vaga após integração | B1, B17 | `cycle.test.ts` |
| 178 | `contends_on` | B17 | `cycle.test.ts` (casos atuais) |
| 179 | dependência interna aceita | B16, B17, B18 | `cycleWaits.test.ts`, `boardCyclesRoutes.test.ts` |
| 181 | dependentes puladas | B16, B17 | `cycleWaits.test.ts` |
| 186 | até três ciclos | B19, B23 | `cyclePlaces.test.ts`, emulador |
| 188 | começar agora ou fila | B14, B20, B23 | `newCycleClient.test.tsx` |
| 190 | fila por chegada | B20 | `cyclePlaces.test.ts`, `cycleStart.test.ts` |
| 192 | fila espera runner sem segurar | B20 | `cyclePlaces.test.ts` |
| 194 | agendado | B20 | `cycleScheduleRun.test.ts` |
| 196 | rodízio | B22 | `runnerQueue.test.ts` |
| 198 | tarefa num ciclo só | B19 | `boardCyclesRoutes.test.ts` |
| 199 | espera entre ciclos | B21 | `cycleWaits.test.ts` |
| 202 | só restam esperas | B16, B21 | `cycleWaits.test.ts` |
| 204 | pausa e parada isoladas | B19 | `orchestratorRuns.emulator.test.ts` |
| 205 | disparo único | B19, B21 | emulador |
| 209 | retirar | B24, B25, B27 | runner `cycleWork.test.ts`, `cycleWithdraw.test.ts` |
| 212 | reverter entrega | B24, B26, B27 | `deliveryRevert.test.ts` |
| 214 | lista de afetadas | B25, B27 | `withdrawImpact.test.ts` |
| 215 | conflito não muda nada, propõe grupo | B24, B25 | `cycleWithdraw.test.ts` |
| 216 | reabrir reverte o revert | B24, B25 | runner `prepare.test.ts` |
| 218 | reverter ciclo inteiro | B26 | `deliveryRevert.test.ts` |
| 219 | squash detectado | B11, B26, B27 | `cycleDelivery`, `deliveryRevert.test.ts` |
| 224 | volta ao ciclo | B25 | `cycleWithdraw.test.ts` |
| 225 | segue sozinha após o merge | B26 | `cycleDiscard.test.ts` |
| 226 | descarte transplanta | B24, B26 | runner `cycleWork.test.ts`, `cycleDiscard.test.ts` |

---

## 13. Docs, kit, `.claude/` e CI

| Arquivo | Mudança | Bloco |
|---|---|---|
| `.github/workflows/ci.yml:4` | `pull_request: { branches: [main, production] }` | B15 |
| `.claude/rules/board-mode.md:78,81` e `kit/.claude/rules/board-mode.md` | `<baseBranch>` é `repository.baseBranch` do `get_card`, não o do `board.yml`; commit na branch do ciclo só em run do ciclo | B15 |
| `.claude/agents/analista-qa.md:87`, `code-reviewer.md:36`, `revisor-codigo.md:98` | trocar `origin/main` fixo por "a base do card; `origin/main` fora do board" | B15 |
| `.claude/commands/{review.md:20,test.md:29,resolve-conflicts.md:28,37}` e cópias em `kit/` | mesma troca | B15 |
| `.claude/commands/fix-checks.md` e cópia do kit | passo do `cycleGate` | B15 |
| `kit/README.md` | filtro de CI por branch, PR do ciclo, runner atualizado | B15 |
| `K/kit.ts:1` e `kit/.kanban/kit-version` | `KIT_VERSION` 14 → 15 | B15 |
| `docs/board/DECISIONS.md:115,133,142-145` | "avisar" vira "branch por ciclo"; quantos ciclos | B15, B23 |
| `docs/board/ARCHITECTURE.md:30,41,83,127,172-182` | run `cycle`, duas bases, trava por lugar | B15, B23 |
| `docs/board/CONTRACT.md:25,84,130,154,347,434` | `workBase`, `configBranch`, `cycleGate`, rota do runner | B15 |
| `docs/board/ACCESS.md:54-56`, `SCREENS.md:73-74`, `IMPORT.md`, `docs/GLOSSARY.md`, `docs/SECURITY.md` | papéis, telas, termos, por que o agente da tarefa não escreve no ciclo | B15, B28 |
| `docs/PRE-PRODUCTION.md` | pendências da seção 17 | B15 |

O `/test` arquiva a spec. `specs/BACKLOG.md` fica para a auditoria.

---

## 14. Segurança

- Resultado do runner é dado: `cycleWorkResultSchema` limita tamanho, a API confere pontas e sha no GitHub antes de
  mergear e não confia em `ready` sozinho.
- Só o runner dono da run escreve em `/runner/runs/[runId]/cycle`.
- Título, resumo e decisões de agente entram na descrição da PR escapados (sem `@menção`, sem `closes #n`).
- Nomes de branch e shas passam por regex no contrato e em `isSafeJob`. O runner chama git com `execFile`, sem shell.
- `verify` vem da base de configuração, nunca da branch do ciclo.
- Saída do gate vai mascarada ao card, como hoje.

## 15. Riscos

| Risco | Tratamento |
|---|---|
| A refatoração de B10 mexe em código de PR em uso | dois commits; testes atuais sem alteração no primeiro |
| Tarefa passa sozinha e quebra junto com outra | gate mede a soma na branch da tarefa antes do merge |
| Runner desligado por dias com ciclo `running` | ocupa um lugar e segura o agendamento; a tela diz o motivo e "Parar" libera |
| Documento do ciclo cresce (`files`, `log`) | tetos de 300 arquivos por tarefa e 50 entradas; 10 tarefas ficam bem abaixo de 1 MiB |
| Revert conflita com correção feita na branch do ciclo | nada é publicado e o board propõe o grupo |
| `POST /merges` traz a `main` e quebra a ponta sem gate | a tarefa seguinte mede a soma; os gates do fim repetem |
| `develop` não cabe em três execuções (a primeira e duas repetições, com `maxStageRetries: 2`) | blocos pequenos, tabela de progresso, nada ligado até B14. Aumentar os limites antes de a etapa esgotar as tentativas (seção 17). Sem isso, a tarefa sai do ciclo com a branch guardada, e "Rodar de novo" continua do bloco aberto |
| Transplante perde o que foi resolvido dentro de um commit de merge (`cherry-pick` pula merges) | a tarefa volta a Tarefas e passa de novo pelas etapas, com a branch antiga guardada para consulta |

## 16. Critérios de Aceite (Checklist)

- [ ] **Ciclo com três tarefas termina em uma PR**
  O board cria `cycle/<data>-<id>`, integra as três tarefas com três commits de merge e abre uma única PR para a `main`.
  A descrição lista nome, card, resumo, PR pequena e sha de cada uma; nenhuma PR de tarefa aponta para a `main`.

- [ ] **A segunda tarefa usa o código da primeira**
  Com concorrência 1, a branch da segunda nasce da ponta do ciclo e contém o commit de merge da primeira, sem mudança na
  `main`. Com concorrência 2, a vaga só abre depois da integração, não quando o agente termina.

- [ ] **Configuração de agente continua vindo da `main`**
  Uma tarefa que altera `.claude/settings.json` é integrada com essa mudança, mas a tarefa seguinte roda com as
  permissões da `main`. O `get_card` mostra `repository.baseBranch` com a branch do ciclo e `configBranch` com a `main`.

- [ ] **Ciclo de uma tarefa não muda**
  Não há branch de ciclo, exigência de runner local nem painel de branch na tela. A PR da tarefa aponta para a `main`.
  Um ciclo criado com duas tarefas que perde uma na fila antes de começar também segue essa regra.

- [ ] **Começar exige runner do criador**
  Sem runner online, "Começar agora" fica desabilitado com o motivo visível e "Entrar na fila" funciona. Pela API, a
  recusa é `CYCLE_RUNNER_REQUIRED`; com runner antigo, `CYCLE_RUNNER_OUTDATED`, com a instrução de atualizar.

- [ ] **GitHub recusa a branch**
  Com "Começar agora", nenhum ciclo é criado e a tela mostra `CYCLE_BRANCH_REJECTED`. Na fila, o ciclo continua em
  espera com o motivo, e repetir depois de corrigir a regra funciona.

- [ ] **Gate vermelho tira a tarefa**
  Depois de duas falhas, a tarefa sai com `CYCLE_ITEM_GATE_FAILED`, a branch fica e o card mostra a saída do comando.
  Com "pular", a PR abre com as outras; com "parar", o ciclo para e oferece "Abrir PR" e "Descartar".

- [ ] **Conflito de integração abre sessão**
  A sessão roda na branch da tarefa com o comando `onConflict`, e a tarefa volta à fila. Sem `onConflict`, ou depois de
  duas tentativas, ela sai com `CYCLE_ITEM_CONFLICT` e nada é publicado na branch do ciclo.

- [ ] **Commit novo durante a integração**
  Se alguém empurra na branch da tarefa entre a medição e o merge, a integração recomeça e mede de novo. O sha do merge
  guardado no card é o do commit medido.

- [ ] **Runner cai e volta**
  Com o runner desligado durante a integração ou nos gates do fim, a tela diz que falta o runner e nenhuma tarefa sai.
  Ao religar, o ciclo termina sem clique e sem merge repetido.

- [ ] **Ciclo "até Testando"**
  As tarefas ficam integradas, na coluna de PR com o selo "Integrada no ciclo", e não há PR para a `main`. "Abrir PR"
  traz a `main`, mede e abre; clicar duas vezes abre uma só.

- [ ] **Nenhuma tarefa integrada**
  O ciclo termina sem PR, a branch é apagada no GitHub e a tela diz isso. As branches das tarefas que falharam
  continuam existindo.

- [ ] **Merge da PR do ciclo**
  Quem tem papel `viewer` vê a PR sem botão. O merge usa commit de merge mesmo com `mergeMethod: squash`, leva todos os
  cards a Concluído com a mesma data de entrega e libera as tarefas dependentes uma vez.

- [ ] **Conflito, CI e comentário na PR do ciclo**
  Cada um dispara o comando configurado e gera commit na branch do ciclo, com os limites atuais. Comentário durante
  outra execução fica guardado e roda depois; sem `onPrComment`, nada dispara.

- [ ] **Dependência no mesmo ciclo**
  Novo ciclo aceita a dependente quando a outra está selecionada e volta a recusar quando ela é desmarcada. Na tela, a
  dependente mostra por quem espera; se a primeira falha, a dependente e as que dependem dela são puladas com o motivo.

- [ ] **Três ciclos ao mesmo tempo**
  Três rodam com branches próprias; o quarto só entra na fila (`CYCLE_SLOTS_FULL` pela API). Abrir a PR de um libera o
  lugar, mas a fila só anda sozinha quando nenhum está rodando.

- [ ] **Pausar e parar um ciclo**
  Pausar um ciclo segura só as tarefas dele, inclusive as já enfileiradas. Parar encerra as execuções dele e não muda
  nada no outro.

- [ ] **Espera entre ciclos não trava**
  Dois ciclos com uma tarefa dependendo do outro terminam, e as duas tarefas voltam para Tarefas. A tela diz por qual
  ciclo cada uma esperava.

- [ ] **Rodízio de runners**
  Com um runner de uma vaga e dois ciclos, as execuções se alternam. Se alguém reordena a fila à mão, a ordem da pessoa
  vale.

- [ ] **Retirar uma tarefa**
  O diálogo lista dependentes e tarefas com arquivo em comum, ou diz que não há. Confirmado, a PR fica com as outras e
  gates verdes, a descrição muda e o card volta para Tarefas. Com conflito, nada muda e o board propõe o grupo.

- [ ] **Reverter uma entrega do ciclo**
  Abre uma PR só com o revert daquela tarefa; depois do merge manual, o card segue em Concluído com "Revertida". Reabrir
  traz o trabalho antigo para a branch antes da primeira etapa.

- [ ] **PR do ciclo mergeada com squash no GitHub**
  O revert isolado some e a tela diz que só dá para reverter o ciclo inteiro; a API recusa com
  `CYCLE_REVERT_NOT_ISOLATED`. Reverter o ciclo marca todas as tarefas como revertidas.

- [ ] **Descartar o ciclo**
  Cada tarefa fica com uma branch nova a partir da `main`, só com os commits dela, e as integradas voltam para Tarefas.
  Se o transplante de uma conflita, a branch do ciclo não é apagada e a tela diz qual tarefa impede.

- [ ] **Ciclo que já rodava na atualização**
  Um ciclo sem `branch` termina pela regra antiga, com uma PR por tarefa. A tela dele não mostra painel de branch nem
  erro por campo ausente.

- [ ] **CI só nas PRs para `main` e `production`**
  A PR pequena não dispara o workflow. A PR do ciclo dispara uma rodada por push.

## 17. Verificar no `/test` e pendências de infraestrutura

**Exige GitHub de verdade** (o fake não prova):

1. PR pequena não dispara o CI; PR do ciclo dispara (filtro `branches` pela base).
2. O App cria, mergeia e apaga `cycle/*`, inclusive com mudança em `.github/workflows` (ele não tem a permissão
   `Workflows`, `docs/board/ACCESS.md:14-23`).
3. Estado de uma PR pequena aberta quando a base é apagada. O board fecha antes, então o teste só confirma.
4. `GET /repos/{o}/{r}/rules/branches/{branch}` responde com as permissões do App. Se não, `preflight.github` é `null`.
5. Ruleset de histórico linear e repositório sem commit de merge: o aviso aparece e o merge é recusado com código.
6. A mutação `revertPullRequest` na PR do ciclo (já anotada como não medida em `ACCESS.md:41-43`).

**Exige runner local:** queda e volta durante a integração; duas bases com `.claude/settings.json`; `reapply`.

**Visual, claro, escuro e móvel:** Novo ciclo com avisos; Ciclos com três rodando e fila; Ciclo em cada fase; diálogos de
retirar e descartar; card com selo; fila de runners. Estados pelo emulador com os cenários do fake (`*-conflict`, `*-red`).

**Pendências de infraestrutura**

1. Para o `/develop` desta tarefa: subir as novas tentativas por etapa em Configuração de 2 para 3, que é o máximo
   (`K/boardConfig.ts:10`), e, no `.kanban/board.yml` da `main`, `maxTurnsPerStage` e `stageTimeoutMinutes` (hoje 200 e
   90; o prazo aceita até 240).
2. Publicar a API antes de atualizar os runners; depois atualizar o runner local de cada pessoa.
3. Conferir que nenhum ruleset dos repositórios importados alcança `cycle/*`.
4. Atualizar o kit para a versão 15 nos repositórios já importados e restringir o CI deles por branch.

## 18. Decisões tomadas

| # | Decisão | Regra | Produto |
|---|---|---|---|
| 1 | Nova run `kind: "cycle"` para integrar, medir, retirar e transplantar, em vez de reaproveitar run de card | `repo_pattern` | não |
| 2 | `branch: null` separa a regra antiga da nova; ciclo em fila na atualização começa pela nova | `spec` | não |
| 3 | O runner prova que conhece as duas bases anunciando `"cycle"` em `kinds`, sem comparar versão | `repo_pattern` | não |
| 4 | Board sem etapa de PR não usa branch de ciclo | `least_impact` | sim |
| 5 | Ciclo com falha nos gates finais termina sem PR, com "Abrir PR" para tentar de novo | `least_impact` | sim |
| 6 | Conflito abre até duas sessões com `onConflict`. Gate vermelho abre uma com `onChecksFailed`, e a segunda falha tira a tarefa. Sem o comando, ela sai direto | `repo_pattern` | sim |
| 7 | A primeira da fila de integração segura as outras enquanto é corrigida | `least_impact` | não |
| 8 | Etapas da tarefa ainda podem rodar na nuvem; integração, retirada e a primeira etapa ao reabrir são locais | `spec` | sim |
| 9 | PR pequena nunca é rascunho e não notifica | `least_impact` | sim |
| 10 | Aviso de histórico linear ou de commit de merge desligado não bloqueia o início | `least_impact` | sim |
| 11 | "Mudar" com falha mantém a versão já integrada; o merge do ciclo espera o redo terminar | `least_impact` | sim |
| 12 | Descartar cria `<branch>-2`, porque a regra do repositório proíbe push forçado | `repo_pattern` | não |
| 13 | Conflito ao descartar preserva a branch do ciclo até a pessoa resolver | `least_impact` | sim |
| 14 | Tarefa integrada não pode ser descartada; é preciso retirar antes | `least_impact` | sim |
| 15 | PR do ciclo fechada sem merge volta a "pronta", com "Abrir PR" e "Descartar" | `least_impact` | sim |
| 16 | Quem sai do ciclo mantém a PR pequena aberta; depois do merge ou sem nenhuma integrada, ela passa a apontar para a `main` | `least_impact` | sim |
| 17 | Papel `trigger` para retirar, reverter e descartar | `repo_pattern` | não |

`.claude/cycle-policy.md` não cobre nenhum desses pontos.

## 19. Perguntas em aberto

Nenhuma. As dúvidas viraram decisões na seção 18.

## 20. Afirmações da spec conferidas no código

| Spec | Código |
|---|---|
| Cita `origin/main` fixo em `analista-qa.md` | há mais dois: `.claude/agents/code-reviewer.md:36` e `revisor-codigo.md:98`. O de `analista-qa.md` está na linha 87 |
| "limites que hoje valem por PR" para conflito e CI | valem, mas cards dentro de ciclo são ignorados hoje (`PR/pull-request-conflict.ts:40`, `PR/pull-request-checks.ts:226`). Como `cycleId` é limpo na integração, o filtro novo olha o `baseRef` da PR |
| Concluído vem de qualquer merge, sem olhar a base | certo para o card; a liberação de dependentes já filtra pela base (`O/release.ts:274`) |

## 21. Referências não lidas

Documentação do GitHub: as ferramentas web estavam sem permissão nesta sessão. Os três pontos de `spec:279` continuam sem
confirmação em fonte. O desenho não depende da resposta: o board fecha as PRs pequenas antes de apagar a branch, lê as
opções de merge do repositório para avisar, e o filtro do CI é medido na seção 17.
