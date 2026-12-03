# Plano: um runner roda mais de uma etapa ao mesmo tempo

Spec de origem: [`specs/features/runner-parallel-slots.md`](../../../../specs/features/runner-parallel-slots.md)
(aprovada no board, valor médio, esforço M, fase 3). Plano feito em modo board, sem ninguém no teclado. O problema,
o corte de MVP e as duas decisões da spec (padrão de 1 vaga no `service install`; `/test` em paralelo permitido,
apoiado na busca de porta livre) não são rediscutidos aqui. As decisões técnicas que este plano tomou estão em
"Decisões tomadas sem você"; o que é de produto está em "Perguntas em aberto".

## Etapa 1: análise

### 1. Contexto

O runner pede uma etapa, espera ela terminar e só então pede a próxima: `pollForWork` aguarda o `runJob`
antes do próximo `claim` (`apps/runner/src/poll.ts:50-91`, o `await runJob` está em `:84`). O board reforça a mesma
regra: o runner tem um único `currentRunId` (`apps/api/(shared)/mappers/runner.mapper.ts:28-29`) e o `claim` não
entrega nada enquanto esse run estiver ativo (`isBusy`, `apps/api/(shared)/repositories/runner.repository.ts:438-450`).
Para rodar duas etapas ao mesmo tempo hoje, a pessoa registra dois runners e abre dois terminais ou dois serviços
(`docs/SETUP.md:607-611`).

Com vagas, um processo só pega até N etapas, cada uma no próprio worktree, com heartbeat próprio. É o que faz um
ciclo com `concurrency: 2` andar numa máquina com um runner só, e serve ao G4 do roadmap
(`docs/board/ROADMAP.md:20`, fase 3).

**Corte de MVP** (o da spec, mantido):

1. `--slots <n>` no `start` e no `service install`, padrão 1, teto 4.
2. Cada vaga faz `claim` e roda a etapa de forma independente, com heartbeat próprio; a falha de uma não derruba
   as outras.
3. Duas etapas do mesmo card nunca rodam juntas. Cards diferentes do mesmo repositório rodam em worktrees separados,
   e a trava de repositório cobre só a preparação git (clone, fetch, worktree).
4. O poll informa as vagas, e o board entrega no máximo esse número de runs ativos ao runner.
5. A página de credenciais mostra a ocupação por runner ("2 de 3 vagas ocupadas").
6. Ctrl+C e `SIGTERM` interrompem todas as vagas e reportam cada etapa como interrompida.
7. O log do runner identifica a run de cada linha.

**Entra no corte por consequência** (sem isso a entrega fica incoerente):

- O ciclo com duas specs ao mesmo tempo passa a contar vagas online, não runners online. Hoje ele recusa com
  `CYCLE_RUNNERS_UNAVAILABLE` quando há menos de dois runners online (`apps/api/(shared)/lib/orchestrator/cycle.ts:51-54`
  e `:96-102`), e o formulário avisa o mesmo (`NewCycleClient.tsx:77-110`, contagem em `:157`). Sem mudar isso, quem
  usa `--slots 2` com um runner continua impedido de criar o ciclo que motivou a spec.
- Textos que ficam falsos: "uma de cada vez" na intro do registro (`packages/internationalization/translations/apps/app/pages/common/boards.ts:1200`)
  e no popover de runners (`translations/apps/app/shared/runners.ts:9`), "dois runners" em `CYCLE_RUNNERS_UNAVAILABLE`
  (`translations/packages/shared/utils.ts:166-167`) e em `concurrency.runnersWarning` (`boards.ts:473`).
- `docs/board/CONTRACT.md` (protocolo do runner, `:192-203`) e `docs/SETUP.md` (seção do runner, `:584-612`).

**Fora do escopo** (da spec): balancear entre runners de máquinas diferentes; limite por CPU ou memória. **Fora
também, por decisão deste plano:** entregar mais de um job por chamada de `claim` (cada vaga faz o próprio
`claim`); mostrar no `service status` quantas vagas o serviço usa; pausa por limite de uso (não existe no código,
ver 1.3).

**Apps impactados:** `packages/kanban-contract`, `packages/sdk` (tipo `RunnerDTO`), `apps/api`, `apps/runner`,
`apps/app`, `packages/internationalization`. Sem env nova, sem índice novo, sem regra do Firestore nova.

**Guard e papel:** nada muda. As rotas do runner seguem com `requireRunnerToken`/`requireRunnerApi`
(`apps/api/(shared)/lib/runner/runner-guard.ts`); `GET /runners` segue com `requireSessionApi` e devolve só os
runners da pessoa (`apps/api/app/(routes)/runners/route.ts:6-8`). O runner é da pessoa, não do board.

#### 1.1 O que já existe e serve

| Peça | Onde | Uso neste plano |
|------|------|-----------------|
| Uma etapa ativa por card | `card.activeRunId` gravado na transação de `enqueueOnCard` (`apps/api/(shared)/repositories/run.repository.ts:276-311`); disparo recusa com `CARD_RUN_ACTIVE` (`apps/api/(shared)/lib/orchestrator/decide.ts:170-172`) | O board nunca tem dois runs ativos do mesmo card. O runner só precisa cobrir a sobreposição local da seção 1.2. |
| Heartbeat e finish por `runId` | `apps/api/app/(routes)/runner/runs/[runId]/heartbeat/route.ts:14-37`, `finishRun` em `runner.repository.ts:488-531` | Já são independentes por run; cada vaga usa os seus. |
| Supervisor por sessão | `apps/runner/src/supervisor.ts:60-181` (timer de heartbeat, prazo e abort próprios) | Uma instância por vaga, sem mudança. |
| Grupos de agente vivos | `liveGroups` e `killAgentsNow`, `supervisor.ts:41-53` | O segundo Ctrl+C já mata todos os grupos. |
| Trava de repositório | `withRepoLock`, `apps/runner/src/repo-lock.ts:28-65`, usada só em `prepareWorktree` (`run-job.ts:185-205`) | Já cobre só a preparação git, não a sessão. Funciona entre vagas do mesmo processo porque o `mkdir` falha com `EEXIST`. |
| Fetch com nova tentativa | `fetchOrigin`, `apps/runner/src/git.ts:112-139` | Trata o "cannot lock ref" quando o push de uma vaga encontra o fetch de outra. |
| Worktree por run | `run-job.ts:488-493` (`worktrees/<runId>`, `runs/<runId>`, `logs/<runId>.jsonl`) | Cada vaga já tem pastas próprias. |
| Abort gracioso por `SIGINT` e `SIGTERM` | `apps/runner/src/cli.ts:387-403` | Um `AbortController` para todas as vagas. |
| Busca de porta livre do `/test` | `apps/e2e/scripts/stackPorts.ts` (`TEST_STACK_PORT_RANGE` opcional, `:20`; trava por worktree) | Base da decisão da spec sobre `/test` em paralelo. Nada muda no runner. |
| Transação do `claim` | `claimNext`, `runner.repository.ts:310-401`, com teste no emulador de dois runners disputando um run (`apps/api/__tests__/runnerClaim.emulator.test.ts:191`) | O mesmo ponto de serialização (o documento do runner) passa a proteger a contagem de vagas. |

#### 1.2 O que quebra com vagas (achados no código)

1. **A limpeza de sobras mataria a vaga vizinha.** `runJob` chama `sweepLeftoverRuns` no começo de toda run
   (`apps/runner/src/run-job.ts:504`), e `ownedByLiveRunner` considera sobra qualquer run escrita pelo próprio pid
   (`apps/runner/src/leftovers.ts:105-119`: `return pid !== process.pid && isAlive(pid)`). Com duas vagas, a segunda
   run mataria o grupo do agente da primeira, apagaria o worktree dela e mandaria `complete_stage` como falha. Mesma
   regra em `releaseBranchWorktrees` (`leftovers.ts:176-205`). Correção: o processo passa a manter o conjunto de
   runs vivas dele e a checagem do próprio pid consulta esse conjunto.
2. **Sobreposição do mesmo card dentro da máquina.** O board libera o card quando o run fica inativo (parada no
   board, `runner_lost`, prazo), mas a vaga antiga só descobre no heartbeat seguinte (até 30 s) e ainda tem 10 s de
   graça para matar o agente (`supervisor.ts:38-39`). Se a pessoa dispara de novo, ou se o board enfileira a nova
   tentativa do `runner_lost`, outra vaga pode pegar o run novo do mesmo card nesse intervalo. Git recusa a mesma
   branch em dois worktrees, e `releaseBranchWorktrees` removeria o worktree da vaga antiga. Correção: a vaga nova
   espera terminar a vaga local que está na mesma branch do mesmo repositório antes de preparar o worktree.
3. **Saída do `environment.install` sem identificação.** `runShell` usa `stdio: "inherit"` (`run-job.ts:92-106`),
   então a saída do `pnpm install` de duas vagas se mistura no terminal sem prefixo. Correção: `runShell` passa a
   ler stdout e stderr e mandar cada linha pelo `log` da run.
4. **Remoção de worktree fora da trava.** O fim da run roda `git worktree remove` e `prune` no clone compartilhado
   (`run-job.ts:556-559`) sem trava. Com vagas, duas remoções no mesmo clone podem se cruzar. Correção: a remoção
   entra no `withRepoLock`, como a criação.

#### 1.3 Pausa por limite de uso: o código não tem

A spec diz que o repositório "ainda não tem pausa por limite de uso", e o código confirma: não há
`usage_limited`, `usageResetAt` nem `usage-limit` em `apps/` ou `packages/` (busca por `rg` nesta análise);
`RUNNER_EXITS` tem `exited`, `interrupted`, `turn_limit`, `deadline`, `stopped`, `error` e `rejected`
(`packages/kanban-contract/src/runner.ts:60-68`); não existe spec `usage-limit-pause` em `specs/features/`. O risco
da spec vale como está: duas sessões dividem a assinatura, e as vagas extras terminam em `failed` quando o limite
chega. Fica registrado em Riscos, sem mudança de código.

### 2. Dados (Firestore)

#### 2.1 Coleção `runner` (existente)

| Campo | Tipo | Default | `null`? | Justificativa |
|-------|------|---------|---------|---------------|
| `currentRunIds` (novo) | `string[]` | `[]` | não | Runs que o runner pegou e ainda não terminou. Até `slots` itens. Substitui `currentRunId`. |
| `slots` (novo) | `number` (1 a 4) | 1 (mapper) | não | Vagas que o runner informou no último poll. Gravado só quando muda, como `version` e `kinds` (`reportPatch`, `runner.repository.ts:98-107`). |
| `currentRunId` (legado) | `string \| null` | - | sim | Deixa de ser escrito. O mapper lê o valor só quando `currentRunIds` não existe no documento. |

Ownership (`userId`) e soft delete (`deletedAt`) não mudam. A coleção `run` não muda.

#### 2.2 Consultas

Nenhuma consulta nova. O `claim` passa a ler, dentro da transação, o documento de cada id em `currentRunIds`
(até 4 leituras por documento, em vez de 1 em `isBusy`). A consulta de candidatos (`runner.repository.ts:341-348`)
fica igual.

Custo: com `--slots 1` nada muda, porque o runner ocupado não faz poll. Com vagas e ao menos uma livre, o runner
continua o poll a cada 30 s enquanto roda; cada poll custa 1 leitura do runner, 1 por run ativo e a consulta de
candidatos (mínimo 1). Com 4 vagas e 3 ocupadas, cerca de 5 leituras a cada 30 s, contra 2 de um runner parado
(`docs/board/CONTRACT.md:216-217`). Fica dentro da escala de uso pessoal; registrado em Riscos.

#### 2.3 Dados existentes

Documentos de runner gravados antes da mudança têm `currentRunId` e não têm `currentRunIds` nem `slots`. O mapper
converte: `currentRunIds = Array.isArray(row.currentRunIds) ? row.currentRunIds : (currentRunId ? [currentRunId] : [])`
e `slots = inteiro entre 1 e 4, senão 1`. O primeiro `claim` depois do deploy grava `currentRunIds`, e daí em
diante o legado é ignorado. Sem script de migração.

### 3. Contrato

**`@repo/kanban-contract`** (`packages/kanban-contract/src/runner.ts`):

- `RUNNER_MAX_SLOTS = 4` e `RUNNER_DEFAULT_SLOTS = 1`.
- `runnerClaimSchema` ganha `slots: z.number().int().min(1).max(RUNNER_MAX_SLOTS).optional()`; a transformação
  devolve `slots: input.slots ?? RUNNER_DEFAULT_SLOTS`. Runner antigo manda `{}` ou `{ version, kinds }` e conta
  como 1 vaga.
- `RunnerJob`, `RunnerClaimResult` (um job por chamada), heartbeat e finish não mudam.

**`@repo/sdk`** (`packages/sdk/src/types/board/runner.ts`): `RunnerDTO.currentRun: RunnerCurrentRunDTO | null`
vira `currentRuns: RunnerCurrentRunDTO[]`, e entra `slots: number`. Não há action nova (`GET /runners` já existe).

**Quem quebra com o DTO:** `apps/api/(shared)/mappers/runner.mapper.ts:83-107`,
`apps/api/app/(routes)/runners/route.ts`, `apps/app/shared/lib/runnerAvailability.ts`,
`apps/app/shared/components/runners/RunnersStatus.tsx:62` e `:112`, `boards/(components)/RunnerList.tsx:20-56` e
`:102`, `boards/(pages)/[id]/credentials/BoardCredentialsClient.tsx:73`, e os testes
`apps/api/__tests__/runnersRoutes.test.ts`, `apps/app/__tests__/runnerList.test.tsx`, `runnersStatus.test.tsx`,
`cardNextStep.test.tsx`.

### 4. API (`apps/api`)

#### 4.1 Rotas e guard

Nenhuma rota nova. Mudam por dentro:

| Rota | Guard | Mudança |
|------|-------|---------|
| `POST /runner/claim` | `requireRunnerToken` | Lê `slots` do corpo; entrega um run se os runs ativos do runner forem menos que `slots`. |
| `POST /runner/runs/<runId>/finish` | `requireRunnerApi` | Tira o `runId` de `currentRunIds`, não zera o campo inteiro. |
| `GET /runners` | `requireSessionApi` | Lê os runs de todos os `currentRunIds` e devolve `currentRuns` e `slots`. |
| `POST /boards/<id>/cycles` (via `checkCycle`) | `requireBoardApi` | `concurrency: 2` exige soma de `slots` dos runners online ≥ 2. |

#### 4.2 Validação na borda

`parseRunnerClaim` (`apps/api/(shared)/validation/run.schema.ts:75-80`) já usa `runnerClaimSchema`; ganha o campo
sem mudar a função. `slots: 0`, `5`, `2.5` ou `"2"` respondem `400` com o código de validação que a rota já usa.

#### 4.3 Persistência

`RunnerRepository` (`runner.repository.ts`):

- `LEGACY_REPORT` ganha `slots: 1`; `reportPatch` compara `slots` junto com `version` e `kinds`.
- `isBusy` sai. Entra `activeRunIds(transaction, stored)`: lê cada id de `stored.currentRunIds` com
  `transaction.get` (o fake de testes não tem `transaction.getAll`, `apps/api/__tests__/fakeFirestore.ts:242-257`)
  e devolve os que estão `active`.
- `claimNext`: todas as leituras antes de qualquer escrita (runner, runs ativos, candidatos, card). Se
  `ativos.length >= report.slots`, só toca o runner (com `currentRunIds: ativos` quando a lista mudou) e devolve
  `null`. Senão, segue como hoje e grava `currentRunIds: [...ativos, run.id]` no lugar de `currentRunId`.
- `finishRun`: lê `currentRunIds` do runner já lido na transação e grava a lista sem o `runId` quando ele estava lá.
- `registerWithCode` grava `currentRunIds: []` (`:244`); `revokeOwned` grava `currentRunIds: []` (`:280`).

Concorrência: duas vagas do mesmo runner chamando `claim` ao mesmo tempo leem e escrevem o mesmo documento do
runner na transação. O Firestore serializa as duas: a segunda repete e vê a lista já com o run da primeira. É a
mesma garantia que hoje impede dois runners de pegarem o mesmo run (`runnerClaim.emulator.test.ts:191`).

Mapper (`runner.mapper.ts`): `RunnerRecord` troca `currentRunId` por `currentRunIds: string[]` e ganha
`slots: number`, com a leitura do legado da seção 2.3. `toRunnerDTO(runner, runs: RunRecord[], now)` devolve
`currentRuns` só com os runs `active`, na ordem de `currentRunIds`, e `slots`.

Ciclo (`apps/api/(shared)/lib/orchestrator/cycle.ts`): `onlineRunnerCount` vira `onlineSlotCount`, soma de `slots`
dos runners online; `MIN_RUNNERS_FOR_TWO` vira `MIN_SLOTS_FOR_TWO`. O código de erro continua
`CYCLE_RUNNERS_UNAVAILABLE`; muda só a copy.

#### 4.4 Erros

Nenhum `error.code` novo. Muda a copy de `CYCLE_RUNNERS_UNAVAILABLE` (seção 5.4).

### 5. Front-end (`apps/app`)

#### 5.1 Rotas

Nenhuma rota nova. Telas tocadas: "Minhas credenciais" do board (`boards/(pages)/[id]/credentials/`), o popover
de runners da navbar (`shared/components/runners/RunnersStatus.tsx`) e o novo ciclo
(`boards/(pages)/[id]/cycles/new/NewCycleClient.tsx`).

#### 5.2 Dados

`useListRunners` não muda (mesma query key, mesmo polling). `runnerAvailability`
(`apps/app/shared/lib/runnerAvailability.ts:12-22`) passa a separar:

- `busy`: runners online com ao menos um run (o "em uso" do resumo da navbar continua contando runners);
- `tone: "busy"` só quando nenhum runner online tem vaga livre (`currentRuns.length >= slots` em todos).

Nova função `onlineSlots(runners)` no mesmo arquivo, usada pelo formulário de ciclo.

`BoardCredentialsClient.tsx:73`: `busy = runners.some((runner) => runner.currentRuns.length > 0)`.

#### 5.3 Listas

`RunnerList.tsx` (credenciais):

- Com `slots > 1`: uma linha "{busy} de {slots} vagas ocupadas" e, abaixo, uma linha por run em andamento com a
  copy que já existe (`busy` / `busyDiscovery`). Sem run, a linha de ocupação mostra "0 de {slots} vagas
  ocupadas" se online; offline mantém "Sem contato desde {date}".
- Com `slots = 1`: igual a hoje, sem a linha de ocupação (pergunta 1 em aberto; o blueprint segue a recomendação).
- O `Badge` pulsa quando há ao menos um run.

`RunnersStatus.tsx` (navbar): `RunnerActivity` vira uma lista de links, um por run, com as copies `running` e
`runningDiscovery` que já existem. Sem linha de ocupação aqui (a spec pede só na página de credenciais).

`NewCycleClient.tsx`: `onlineRunners` vira `onlineSlots`; o aviso aparece quando `onlineSlots < 2`.

#### 5.4 i18n e a11y

Chaves novas e alteradas, todas pt-br:

| Arquivo | Chave | Texto |
|---------|-------|-------|
| `translations/apps/app/pages/common/boards.ts` (`credentials.runners`) | `slotsBusy` (nova) | `"{busy} de {slots} vagas ocupadas"` |
| idem (`credentials.register`) | `intro` (alterada) | `"O runner é seu, não do board: ele roda as etapas que você disparar em qualquer um dos seus boards, uma de cada vez, ou até 4 ao mesmo tempo com --slots. Os comandos abaixo rodam no terminal da máquina que vai executar as etapas."` |
| idem (`cycles.new.concurrency`) | `runnersWarning` (alterada) | `"Duas specs ao mesmo tempo precisam de duas vagas de runner online: dois runners, ou um iniciado com --slots 2. Agora você tem {count}."` |
| `translations/apps/app/shared/runners.ts` | `description` (alterada) | `"Rodam as etapas que você dispara, em qualquer board seu. Cada runner roda quantas etapas ao mesmo tempo tiver de vagas."` |
| `translations/packages/shared/utils.ts` (`apiErrors`) | `CYCLE_RUNNERS_UNAVAILABLE` (alterada) | `"Duas specs ao mesmo tempo precisam de duas vagas de runner online: dois runners, ou um iniciado com --slots 2."` |

A linha de ocupação é texto puro dentro do `<li>` do runner; o leitor de tela lê na ordem visual. `tabular-nums`
no número, como as datas da mesma lista.

### 6. Autorização e segurança

- O teto de 4 vagas vale no servidor (schema do `claim`), não só na CLI. Um runner adulterado que mande `slots: 50`
  recebe `400`.
- O board continua sendo quem limita: a contagem de runs ativos sai do Firestore, na transação. O runner que mente
  sobre vagas livres não consegue mais runs do que `slots`, e `slots` tem teto.
- Cada run continua com o próprio token (`kbr_`), com prazo da etapa; nada de token compartilhado entre vagas.
- Nenhum dado novo sai para o app além de `slots` e da lista de runs que já saía (um por runner, agora até 4).

### 7. Testes (Vitest)

| Nível | Arquivo | O que prova |
|-------|---------|-------------|
| Schema | `packages/kanban-contract/__tests__/runner.test.ts` | `slots` ausente vira 1; 1 e 4 passam; 0, 5, 2.5 e `"2"` falham. |
| Mapper | `apps/api/__tests__/runnerMapper.test.ts` (novo) | `currentRunIds` lido como lista; legado `currentRunId` vira lista de um; ausente vira `[]`; `slots` fora de 1..4 vira 1; `toRunnerDTO` só leva runs ativos. |
| Repositório (fake) | `apps/api/__tests__/runnerClaimTransaction.test.ts` | `slots: 2` com um run ativo entrega o segundo; com dois ativos devolve `null`; id de run inativo sai da lista; documento legado com `currentRunId` ativo conta como ocupado; `slots` só é gravado quando muda; `finishRun` tira só o próprio id. |
| Rota | `apps/api/__tests__/runnersRoutes.test.ts` | `GET /runners` devolve `currentRuns` (dois runs) e `slots`. |
| Rota | `apps/api/__tests__/boardCyclesRoutes.test.ts` | `concurrency: 2` aceito com um runner online de `slots: 2`; recusado com `CYCLE_RUNNERS_UNAVAILABLE` com um runner de `slots: 1`. |
| Emulador | `apps/api/__tests__/runnerClaim.emulator.test.ts` | Mesmo runner com `slots: 2`, três runs na fila e três `claim` disparados juntos: exatamente dois runs ficam com o runner e o terceiro segue sem dono. O fake roda transações em série; só o Firestore real prova que a disputa no documento do runner não deixa passar um terceiro. |
| Unit runner | `apps/runner/__tests__/poll.test.ts` | Com `slots: 2` e `run` injetado, dois jobs ficam em andamento ao mesmo tempo; com as duas vagas ocupadas não há `claim`; a falha de um job não para o outro; abort espera os dois terminarem; revogação no `claim` espera as vagas em andamento antes de devolver `refused`; job da mesma branch espera a vaga anterior. |
| Unit runner | `apps/runner/__tests__/leftovers.test.ts` | Run do próprio pid que está no conjunto de vivas não é varrida; run do próprio pid fora do conjunto é varrida (como hoje); `releaseBranchWorktrees` respeita o conjunto. |
| Unit runner | `apps/runner/__tests__/cli.test.ts` | `--slots` ausente vira 1; `2` passa; `0`, `5`, `x` dão erro de uso; `service install --slots 3` chega ao `ServiceOptions`. |
| Unit runner | `apps/runner/__tests__/service.test.ts` | `serviceProgram` sem `--slots` com 1 vaga (plist e unit iguais aos de hoje) e com `--slots 3` com 3. |
| Unit runner | `apps/runner/__tests__/api.test.ts` | `claimRequest` manda `slots`. |
| Unit runner | `apps/runner/__tests__/runJob.test.ts` | Linhas do log da run saem com o prefixo; saída do `install` chega pelo `log`, linha a linha. |
| Unit runner | `apps/runner/__tests__/runnerConstants.test.ts` | Cópia local de `RUNNER_MAX_SLOTS` igual à do contrato. |
| Hook/lib | `apps/app/__tests__/runnerAvailability.test.ts` (novo) | `tone` livre com um runner de 2 vagas e 1 run; `busy` com todas as vagas cheias; `onlineSlots` soma só os online. |
| Componente | `apps/app/__tests__/runnerList.test.tsx` | Linha "2 de 3 vagas ocupadas" e uma linha por run; runner de 1 vaga sem a linha de ocupação. |
| Componente | `apps/app/__tests__/runnersStatus.test.tsx`, `cardNextStep.test.tsx`, `newCycleClient.test.tsx` | Fixtures com `currentRuns`/`slots`; um link por run no popover; aviso de ciclo some com um runner de 2 vagas. |

### 8. O que o `/test` vai percorrer

**Runner de ponta a ponta** (o objeto principal; é o "Sinais de pronto" da spec): emulador + `pnpm dev`, um runner
registrado e iniciado com `agent-board-runner start --slots 2` (pode usar `--repo-base file://…` e
`--agent-command` com um agente falso, como os testes do runner já fazem). Dois cards de specs diferentes do mesmo
repositório disparados juntos:

1. As duas etapas aparecem "rodando" ao mesmo tempo no board, cada uma num worktree diferente em
   `~/.agent-board-runner/worktrees/<runId>`; o log tem as linhas de cada run com prefixo próprio.
2. As duas terminam com commit na branch certa (`git log` de cada branch no remoto de teste).
3. Com três cards e `--slots 2`, o terceiro fica "esperando runner" até uma vaga liberar.
4. Ctrl+C com duas etapas em andamento: as duas ficam como falha (interrompida) no card, nenhum processo `claude`
   (ou o agente falso) sobra (`ps`), e os worktrees somem.
5. `service install --slots 2` grava `--slots 2` no plist ou na unit; sem a opção, o arquivo é igual ao de hoje.

**UI** (light, dark e mobile 375 px):

- "Minhas credenciais": runner com `slots: 3` e dois runs mostra "2 de 3 vagas ocupadas" e as duas linhas; runner
  de 1 vaga continua como hoje. Estado produzido com o runner real acima ou semeando o documento `runner` no
  emulador com `currentRunIds` e `slots`.
- Popover de runners na navbar: dois links, um por run; o ponto fica verde enquanto há vaga.
- Novo ciclo com "Até 2": sem aviso com um runner online de 2 vagas; com aviso e a copy nova com um runner de 1.

**Medição da spec:** `/test` paralelo com duas vagas. A spec pede medir antes de mudar qualquer padrão. O `/test`
deste card registra se duas pilhas (`pnpm e2e` ou o stack do `apps/e2e`) sobem juntas em worktrees diferentes sem
conflito de porta, usando `apps/e2e/scripts/stackPorts.ts`. Se não houver tempo ou máquina para isso, vira
pendência com dono, sem bloquear a entrega.

### 9. Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **Opção `--slots` no `start`**
  `agent-board-runner start --slots <n>` aceita inteiros de 1 a 4 e, sem a opção, roda com 1 vaga, igual a hoje.
  Valores fora da faixa ou não numéricos (`0`, `5`, `2.5`, `x`) encerram com código de uso (2) e a mensagem
  "--slots precisa ser um número inteiro de 1 a 4", sem registrar trava de runner nem fazer poll. A linha de
  partida do log diz quantas vagas o runner usa.

- [ ] **Opção `--slots` no `service install`**
  `agent-board-runner service install --slots <n>` grava `--slots <n>` nos argumentos do LaunchAgent ou da unit
  systemd quando `n > 1`; com 1 ou sem a opção, o arquivo fica idêntico ao gerado hoje. Reinstalar com outro número
  reescreve o arquivo e reinicia o serviço pelo caminho que já existe, e a etapa em andamento é reportada como
  interrompida. `status` e `uninstall` ignoram a opção.

- [ ] **Cada vaga roda de forma independente**
  Com `--slots 2`, o runner pega um segundo trabalho enquanto o primeiro roda, cada um no próprio worktree, com
  heartbeat próprio a cada 30 s. Uma etapa que falha (instalação quebrada, erro de git, sessão que sai com erro)
  fecha só o próprio card e libera só a própria vaga; a outra segue até o fim. A limpeza de sobras no começo de
  cada run não toca as runs vivas do mesmo processo.

- [ ] **O board entrega no máximo `slots` runs ativos**
  O `claim` conta os runs ativos do runner dentro da transação e devolve `{ job: null }` quando eles chegam a
  `slots`. Três `claim` simultâneos de um runner com 2 vagas e três runs na fila deixam exatamente dois runs com
  ele. Run que ficou inativo (parado, `runner_lost`, prazo) deixa de contar no `claim` seguinte. `slots` fora de 1..4
  responde `400`.

- [ ] **Runner antigo continua com uma vaga**
  Um runner que manda `{}` ou `{ version, kinds }` sem `slots` é tratado como 1 vaga e recebe um run por vez, como
  hoje. Um documento de runner gravado antes da mudança, com `currentRunId` de um run ativo, conta como ocupado até
  o run terminar; depois disso o `claim` grava `currentRunIds` e o legado deixa de ser lido.

- [ ] **Duas etapas do mesmo card nunca rodam juntas**
  O board continua recusando um segundo disparo no card com `CARD_RUN_ACTIVE` enquanto há run ativo. Se o board
  libera o card (parada, `runner_lost`) e uma vaga pega o run novo do mesmo card enquanto outra vaga ainda encerra o
  antigo na mesma máquina, a vaga nova espera a antiga terminar antes de criar o worktree; o worktree da vaga antiga
  não é removido por ela.

- [ ] **Cards diferentes do mesmo repositório em paralelo**
  Duas etapas de cards diferentes do mesmo repositório usam worktrees separados do mesmo clone. Clone, fetch,
  criação e remoção de worktree passam pela trava do repositório, uma vaga por vez; a sessão do agente roda fora da
  trava. As duas terminam com commit na branch do próprio card.

- [ ] **Interrupção de todas as vagas**
  O primeiro Ctrl+C ou `SIGTERM` para o poll e encerra todas as sessões; cada etapa é reportada ao board como falha
  com `runnerExit: "interrupted"`, cada `finish` é enviado e cada worktree é removido. O runner só sai depois que
  todas as vagas terminaram. O segundo Ctrl+C (depois da janela de 1 s) mata todos os grupos de agente na hora. Não
  sobra processo de agente depois da saída.

- [ ] **Log identifica a run de cada linha**
  Toda linha que o runner escreve sobre uma run leva um prefixo com a run (slug, ou "descoberta", e o id curto da
  run), inclusive a saída do `environment.install` e o stderr da sessão. Linhas do runner que não são de uma run
  (partida, poll, erro de rede) seguem só com o id do runner.

- [ ] **Ocupação na página de credenciais**
  Um runner com mais de uma vaga mostra "{ocupadas} de {vagas} vagas ocupadas" e uma linha por etapa em andamento,
  com o nome da coluna quando a etapa é deste board e a chave da etapa quando é de outro. Runner de 1 vaga aparece
  como hoje. Runner offline mostra "Sem contato desde {data}"; a lista atualiza sozinha enquanto houver run.

- [ ] **Navbar e ciclo contam vagas**
  O popover de runners lista um link por etapa em andamento, e o ponto só fica amarelo quando nenhum runner online
  tem vaga livre. O ciclo com "Até 2" aceita uma pessoa com um runner online de 2 vagas; com uma vaga só, a API
  recusa com `CYCLE_RUNNERS_UNAVAILABLE` e a tela mostra o aviso com a copy nova.

## Etapa 2: blueprint técnico

### 10.1 Contrato

```ts
// packages/kanban-contract/src/runner.ts
/** How many stages one runner process may run at once; also enforced by the board on claim. */
export const RUNNER_MAX_SLOTS = 4;
export const RUNNER_DEFAULT_SLOTS = 1;

export const runnerClaimSchema = z
    .object({
        version: z.string().trim().min(1).max(MAX_RUNNER_VERSION_LENGTH).optional(),
        kinds: z.array(z.enum(RUN_KINDS)).min(1).max(MAX_REPORTED_KINDS).optional(),
        slots: z.number().int().min(1).max(RUNNER_MAX_SLOTS).optional(),
    })
    .transform((input) => ({
        version: input.version ?? null,
        kinds: [...new Set(input.kinds ?? LEGACY_RUNNER_KINDS)],
        slots: input.slots ?? RUNNER_DEFAULT_SLOTS,
    }));
```

```ts
// packages/sdk/src/types/board/runner.ts
export type RunnerDTO = {
    id: string;
    name: string;
    online: boolean;
    lastSeenAt: string;
    createdAt: string;
    tokenLast4: string;
    version: string | null;
    kinds: RunKind[];
    /** How many stages it runs at once, as reported on its last poll; 1 for a runner that never said. */
    slots: number;
    currentRuns: RunnerCurrentRunDTO[];
};
```

### 10.2 Rota `POST /runner/claim`

Handler sem mudança de forma (`apps/api/app/(routes)/runner/claim/route.ts:23-65`); o `report.value` passa a
levar `slots` para `claimNext`.

Corpo de exemplo (runner novo):

```json
{ "version": "a1b2c3d (feat/runner-parallel-slots)", "kinds": ["card", "discovery"], "slots": 2 }
```

Respostas:

```json
{ "data": { "job": { "runId": "Xk2…", "kind": "card", "slug": "spec-a", "stageKey": "develop", "...": "..." } } }
```

```json
{ "data": { "job": null } }
```

| `error.code` | Status | Quando |
|--------------|--------|--------|
| código de validação atual de `parseRunnerClaim` | 400 | `slots` fora de 1..4 ou não inteiro |
| `RUNNER_TOKEN_INVALID` | 401 | igual a hoje |
| `RUNNER_REVOKED` | 401 | igual a hoje |
| `BOARD_NOT_FOUND` | 404 | igual a hoje |

`GET /runners`, resposta de exemplo:

```json
{
  "data": [
    {
      "id": "r1", "name": "macbook", "online": true, "lastSeenAt": "2026-12-03T19:40:00.000Z",
      "createdAt": "2026-11-20T10:00:00.000Z", "tokenLast4": "a9f2", "version": "a1b2c3d",
      "kinds": ["card", "discovery"], "slots": 3,
      "currentRuns": [
        { "kind": "card", "boardId": "b1", "cardId": "b1__spec-a", "slug": "spec-a", "stageKey": "develop" },
        { "kind": "card", "boardId": "b1", "cardId": "b1__spec-b", "slug": "spec-b", "stageKey": "analyze" }
      ]
    }
  ]
}
```

### 10.3 Persistência

Documento `runner/<id>` depois da mudança:

```json
{
  "userId": "u1", "name": "macbook", "tokenHash": "…", "tokenLast4": "a9f2",
  "lastSeenAt": "<Timestamp>", "version": "a1b2c3d", "kinds": ["card", "discovery"],
  "slots": 3, "currentRunIds": ["run1", "run2"],
  "createdAt": "<Timestamp>", "updatedAt": "<Timestamp>", "deletedAt": null
}
```

Pseudo-diff de `runner.repository.ts`:

```diff
 const LEGACY_REPORT: RunnerClaimInput = {
     version: null,
     kinds: [...LEGACY_RUNNER_KINDS],
+    slots: RUNNER_DEFAULT_SLOTS,
 };

 function reportPatch(stored, report) {
-    return stored.version === report.version && sameKinds(stored.kinds, report.kinds)
+    return stored.version === report.version &&
+        sameKinds(stored.kinds, report.kinds) &&
+        stored.slots === report.slots
         ? {}
-        : { version: report.version, kinds: report.kinds };
+        : { version: report.version, kinds: report.kinds, slots: report.slots };
 }

+const sameIds = (left: readonly string[], right: readonly string[]) =>
+    left.length === right.length && left.every((id, index) => right[index] === id);

 async claimNext(credential, mint, now, report = LEGACY_REPORT) {
     ...
         const stored = this.toDTO(credential.runnerId, claiming.data);
         const reported = reportPatch(stored, report);
-        if (await this.isBusy(transaction, stored)) {
-            touchInTransaction(transaction, runnerRef, { stored, now, extra: reported });
+        const active = await this.activeRunIds(transaction, stored);
+        const pruned = sameIds(active, stored.currentRunIds) ? {} : { currentRunIds: active };
+        if (active.length >= report.slots) {
+            touchInTransaction(transaction, runnerRef, { stored, now, extra: { ...reported, ...pruned } });
             return null;
         }
         const candidates = await transaction.get(/* igual */);
         const run = pickClaimable(...);
         if (run === null || run.deadlineAt === null) {
-            touchInTransaction(..., { extra: { ...reported, ...(stored.currentRunId === null ? {} : { currentRunId: null }) } });
+            touchInTransaction(transaction, runnerRef, { stored, now, extra: { ...reported, ...pruned } });
             return null;
         }
         ...
         transaction.update(runnerRef, {
             ...reported,
-            currentRunId: run.id,
+            currentRunIds: [...active, run.id],
             lastSeenAt: now,
             updatedAt: now,
         });

-/** A runner still on a live run gets nothing: one run at a time is kept here, not only in the CLI. */
-private async isBusy(transaction, stored): Promise<boolean> { ... }
+/** The runs this runner holds that are still live; the runner gets a new one only below its slots. */
+private async activeRunIds(transaction: Transaction, stored: RunnerRecord): Promise<string[]> {
+    const runs = await Promise.all(
+        stored.currentRunIds.map(async (runId) => this.toRun(await transaction.get(this.runRef(runId))))
+    );
+    return runs.filter((run): run is RunRecord => run?.active === true).map((run) => run.id);
+}

 async finishRun(runner, runId, write, now) {
     ...
-        if (runnerData?.currentRunId === runId) {
-            transaction.update(runnerRef, { currentRunId: null, updatedAt: now });
+        const held = runnerData ? runnerMapper.toDTO({ id: runner.id, ...runnerData }).currentRunIds : [];
+        if (held.includes(runId)) {
+            transaction.update(runnerRef, { currentRunIds: held.filter((id) => id !== runId), updatedAt: now });
         }
```

`registerWithCode` (`:244`) e `revokeOwned` (`:280`): `currentRunId: null` vira `currentRunIds: []`.

Mapper (`runner.mapper.ts`):

```diff
 export type RunnerRecord = {
     ...
-    /** The run this runner claimed and has not finished; one at a time. */
-    currentRunId: string | null;
+    /** The runs this runner claimed and has not finished, at most `slots`. */
+    currentRunIds: string[];
+    slots: number;
     ...
 };

+function toCurrentRunIds(record: Record<string, unknown>): string[] {
+    if (Array.isArray(record.currentRunIds)) {
+        return record.currentRunIds.filter((id): id is string => typeof id === "string" && id.length > 0);
+    }
+    const legacy = textOrNull(record.currentRunId);
+    return legacy === null ? [] : [legacy];
+}
+
+function toSlots(value: unknown): number {
+    return Number.isInteger(value) && (value as number) >= 1 && (value as number) <= RUNNER_MAX_SLOTS
+        ? (value as number)
+        : RUNNER_DEFAULT_SLOTS;
+}

-export function toRunnerDTO(runner, currentRun: RunRecord | null, now): RunnerDTO {
+export function toRunnerDTO(runner: RunnerRecord, runs: RunRecord[], now: Date): RunnerDTO {
     return {
         ...
+        slots: runner.slots,
-        currentRun: currentRun?.active ? { ... } : null,
+        currentRuns: runs.filter((run) => run.active).map((run) => ({
+            kind: run.kind, boardId: run.boardId, cardId: run.cardId, slug: run.slug, stageKey: run.stageKey,
+        })),
     };
 }
```

`GET /runners` (`apps/api/app/(routes)/runners/route.ts`):

```diff
-    const runs = await runnerRepository.findRunsByIds(
-        runners.map((runner) => runner.currentRunId).filter((runId): runId is string => runId !== null)
-    );
+    const runs = await runnerRepository.findRunsByIds(runners.flatMap((runner) => runner.currentRunIds));
     ...
-        toRunnerDTO(runner, runner.currentRunId === null ? null : (runs.get(runner.currentRunId) ?? null), now)
+        toRunnerDTO(
+            runner,
+            runner.currentRunIds.flatMap((runId) => runs.get(runId) ?? []),
+            now
+        )
```

Ciclo (`apps/api/(shared)/lib/orchestrator/cycle.ts`):

```diff
-const MIN_RUNNERS_FOR_TWO = 2;
+const MIN_SLOTS_FOR_TWO = 2;

-async function onlineRunnerCount(userId: string, now: Date): Promise<number> {
+async function onlineSlotCount(userId: string, now: Date): Promise<number> {
     const runners = await runnerRepository.listByUser(userId);
-    return runners.filter((runner) => isRunnerOnline(runner, now)).length;
+    return runners
+        .filter((runner) => isRunnerOnline(runner, now))
+        .reduce((total, runner) => total + runner.slots, 0);
 }
 ...
-        (await onlineRunnerCount(by.userId, now)) < MIN_RUNNERS_FOR_TWO
+        (await onlineSlotCount(by.userId, now)) < MIN_SLOTS_FOR_TWO
```

Fixtures de teste que montam `RunnerRecord` (`apps/api/__tests__/runnerFixtures.ts:70`,
`runnerClaimTransaction.test.ts:36`, `runnerClaim.emulator.test.ts:145`, `runnerLost.emulator.test.ts:135` e `:342`)
trocam `currentRunId` por `currentRunIds` (e `slots` quando o teste precisa).

### 10.4 Runner (`apps/runner`)

Arquivos afetados:

```
apps/runner/src/
  api.ts            claimRequest(version, slots)
  cli.ts            --slots em start e service; log de partida; mensagem do Ctrl+C; USAGE
  poll.ts           laço com vagas, conjunto de runs vivas, espera por branch
  run-job.ts        log com prefixo, runShell com pipe, sweep com runs vivas, remoção de worktree na trava
  leftovers.ts      ownedByLiveRunner/sweepLeftoverRuns/releaseBranchWorktrees recebem as runs vivas
  service.ts        ServiceSpec.slots e serviceProgram
```

`poll.ts`:

```ts
/** Copy of `RUNNER_MAX_SLOTS` from `@repo/kanban-contract` (see `config.ts`). A test keeps them equal. */
export const MAX_SLOTS = 4;

export type PollOptions = Omit<JobContext, "signal" | "liveRuns"> & {
    api: RunnerApi;
    pollIntervalMs: number;
    slots: number;
    signal: AbortSignal;
    now?: () => number;
    sleep?: (ms: number, signal: AbortSignal) => Promise<unknown>;
    run?: typeof runJob;
};

/** A run of a card waits for the slot still closing the previous run on the same branch. */
const branchKey = (job: RunnerJob) =>
    job.kind === "discovery" ? null : `${job.repository.owner}/${job.repository.name}#${job.branch}`;

export async function pollForWork(options: PollOptions): Promise<PollEnd> {
    const running = new Map<string, Promise<JobResult>>();
    const byBranch = new Map<string, Promise<unknown>>();
    const liveRuns = new Set<string>();
    let revoked = false;
    let refused: PollEnd | null = null;
    // ...
    while (!(options.signal.aborted || revoked || refused)) {
        if (running.size >= options.slots) {
            await Promise.race([...running.values(), abortedPromise(options.signal)]);
            continue;
        }
        // claim igual a hoje (backoff, 401 → refused e break, null → pausa)
        // job recebido:
        //   liveRuns.add(job.runId)
        //   const previous = byBranch.get(key) ?? Promise.resolve();
        //   const task = previous.catch(() => null).then(() => run(job, { ...options, liveRuns }))
        //       .then((result) => { if (result.revoked) revoked = true; return result; })
        //       .finally(() => { running.delete(job.runId); liveRuns.delete(job.runId); idleSince = now(); });
        //   running.set(job.runId, task); byBranch.set(key, task)
        //   sem pausa: volta ao topo para preencher a próxima vaga
    }
    await Promise.allSettled(running.values());
    if (revoked) return { reason: "refused", code: "RUNNER_REVOKED" };
    return refused ?? { reason: "stopped" };
}
```

`idleSince` só conta tempo ocioso quando `running.size === 0`; com vagas ocupadas e uma livre, a pausa entre
polls é `pollIntervalMs`.

`run-job.ts`:

```diff
 export type JobContext = {
     ...
+    /** Runs this process is running now; the leftover sweep never touches them. */
+    liveRuns: ReadonlySet<string>;
 };

 export async function runJob(job, parent) {
+    const ctx = { ...parent, log: runLog(parent.log, job) };
     ...
-        await reportLeftovers(await sweepLeftoverRuns(paths), ctx);
+        await reportLeftovers(await sweepLeftoverRuns(paths, ctx.liveRuns), ctx);
     ...
     if (!ctx.keepWorktrees && repoDir !== null) {
-        await runGitSteps(removeWorktreePlan(repoDir, dirs.worktreeDir));
+        await withRepoLock(`${repoDir}.lock`, () => runGitSteps(removeWorktreePlan(repoDir, dirs.worktreeDir)))
+            .catch(() => null);
         await rm(dirs.worktreeDir, { recursive: true, force: true });
     }

+/** Lines of every run carry its card and short run id, so slots running at once read apart. */
+export const runLog = (log: (line: string) => void, job: Pick<RunnerJob, "runId" | "kind" | "slug">) => {
+    const tag = `${job.kind === "discovery" ? "descoberta" : job.slug} · ${job.runId.slice(0, RUN_TAG_LENGTH)}`;
+    return (line: string) => log(`[${tag}] ${line}`);
+};

-function runShell(command, cwd, env): Promise<number> {
-    ... stdio: "inherit" ...
+function runShell(command, cwd, env, log): Promise<number> {
+    // stdio: ["ignore", "pipe", "pipe"], readline em stdout e stderr, cada linha não vazia em log(`  ${linha}`)
```

`addWorktree` passa `liveRuns` para `releaseBranchWorktrees`.

`leftovers.ts`:

```diff
-async function ownedByLiveRunner(runDir: string): Promise<boolean> {
+async function ownedByLiveRunner(runDir: string, liveRuns: ReadonlySet<string>): Promise<boolean> {
     const pid = await readPid(path.join(runDir, RUNNER_PID_FILE));
     if (pid === null) { /* igual */ }
-    return pid !== process.pid && isAlive(pid);
+    if (pid === process.pid) {
+        return liveRuns.has(path.basename(runDir));
+    }
+    return isAlive(pid);
 }

-export async function sweepLeftoverRuns(paths): Promise<Leftover[]> {
+export async function sweepLeftoverRuns(paths, liveRuns: ReadonlySet<string> = new Set()): Promise<Leftover[]> {
```

O doc-comment de `ownedByLiveRunner` (`leftovers.ts:105-109`, "this process runs one job at a time") é reescrito
para a regra nova.

`cli.ts`:

```diff
 export type StartOptions = {
     ...
+    slots: number;
 };
 export type ServiceOptions = {
     ...
+    /** Only `install` writes it into the service. */
+    slots: number;
 };

+function parseSlots(flags: Flags): number | null {
+    const raw = flags.text("--slots");
+    if (raw === undefined) return DEFAULT_SLOTS;
+    const slots = Number(raw);
+    return Number.isInteger(slots) && slots >= 1 && slots <= MAX_SLOTS ? slots : null;
+}
// parseStart e o ramo service: null → error(`--slots precisa ser um número inteiro de 1 a ${MAX_SLOTS}`)

-    "encerrando; uma etapa em andamento vai ser reportada como interrompida (Ctrl+C de novo sai na hora)"
+    "encerrando; as etapas em andamento vão ser reportadas como interrompidas (Ctrl+C de novo sai na hora)"

-    `buscando trabalho em ${config.apiUrl} a cada …`
+    `buscando trabalho em ${config.apiUrl} com ${options.slots} ${options.slots === 1 ? "vaga" : "vagas"} a cada …`

 const api = createRunnerApi(config.apiUrl, config.token, fetch, runnerVersion(), options.slots);
 await pollForWork({ ..., slots: options.slots });
```

`USAGE` ganha `[--slots <1-4>]` no `start` e no `service install`, e a linha final troca "cada start, num
terminal novo, roda o próximo livre" por um texto que cita as duas formas (runners separados ou `--slots`).

`service.ts`:

```diff
 export type ServiceSpec = ServiceTarget & {
     ...
+    /** Written into the service only when above 1, so a default install keeps the file it had. */
+    slots: number;
 };

 export function serviceProgram(spec: ServiceSpec): string[] {
     return [
         spec.nodePath, ...NODE_FLAGS, spec.cliPath, "start",
         "--runner", spec.runnerId, "--home", spec.home,
+        ...(spec.slots > 1 ? ["--slots", String(spec.slots)] : []),
     ];
 }
```

`SERVICE_STOP_TIMEOUT_S = 60` (`service.ts:43`) basta: as vagas param em paralelo, cada uma com os mesmos 10 s de
graça, e os avisos ao board saem em paralelo.

### 10.5 App (`apps/app`)

Nenhum arquivo novo de página. Arquivos afetados:

```
apps/app/shared/lib/runnerAvailability.ts                  tone por vaga livre; onlineSlots()
apps/app/shared/components/runners/RunnersStatus.tsx       lista de runs por runner; pulse por currentRuns
apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/
  (components)/RunnerList.tsx                              linha de ocupação + uma linha por run
  (pages)/[id]/credentials/BoardCredentialsClient.tsx      busy por currentRuns
  (pages)/[id]/cycles/new/NewCycleClient.tsx               onlineSlots no aviso de "Até 2"
```

`runnerAvailability.ts`:

```ts
export type RunnerAvailability = { online: number; busy: number; tone: RunnerAvailabilityTone };

const hasFreeSlot = (runner: RunnerDTO) => runner.currentRuns.length < runner.slots;

export function runnerAvailability(runners: RunnerDTO[]): RunnerAvailability {
    const online = runners.filter((runner) => runner.online);
    const busy = online.filter((runner) => runner.currentRuns.length > 0).length;
    let tone: RunnerAvailabilityTone = "free";
    if (online.length === 0) {
        tone = "offline";
    } else if (!online.some(hasFreeSlot)) {
        tone = "busy";
    }
    return { online: online.length, busy, tone };
}

/** How many stages the person's online runners can run at once. */
export function onlineSlots(runners: RunnerDTO[]): number {
    return runners.filter((runner) => runner.online).reduce((total, runner) => total + runner.slots, 0);
}
```

`RunnerList.tsx` (esboço do trecho que muda):

```tsx
function RunnerActivity({ runner, board, boardsDictionary, formatDateTime }) {
    const runnersCopy = boardsDictionary.credentials.runners;
    const lines = runner.currentRuns.map((run) =>
        run.kind === "discovery"
            ? runnersCopy.busyDiscovery
            : fillMessage(runnersCopy.busy, { slug: run.slug, stage: stageLabel(run, board, boardsDictionary) })
    );
    return (
        <>
            {runner.slots > 1 && runner.online ? (
                <p className="text-sm tabular-nums">
                    {fillMessage(runnersCopy.slotsBusy, { busy: runner.currentRuns.length, slots: runner.slots })}
                </p>
            ) : null}
            {lines.length > 0
                ? lines.map((line) => <p className="text-sm" key={line}>{line}</p>)
                : <p className="text-sm">{runner.online ? runnersCopy.idle : fillMessage(runnersCopy.offlineSince, ...)}</p>}
        </>
    );
}
```

A `key` usa `run.cardId` (ou `run.boardId` na descoberta), não o texto; o esboço simplifica.

### 10.6 i18n

Árvore (só o que muda):

```
apps.app.pages.common.boards
  credentials.runners.slotsBusy             (nova)  "{busy} de {slots} vagas ocupadas"
  credentials.register.intro                (texto) seção 5.4
  cycles.new.concurrency.runnersWarning     (texto) seção 5.4
apps.app.shared.runners.description         (texto) seção 5.4
packages.shared.utils.apiErrors.CYCLE_RUNNERS_UNAVAILABLE  (texto) seção 5.4
```

Rodar a skill `/i18n-sync` para conferir as chaves.

### 10.7 Documentação

- `docs/board/CONTRACT.md:192`: corpo do `claim` vira `{ version?, kinds?, slots? }`.
- `CONTRACT.md:195`: "Libera o runner" vira "libera a vaga do runner".
- `CONTRACT.md:203`: "um de cada vez" vira "no máximo `slots` runs ativos (1 a 4; runner que não informa conta 1)",
  mantendo que a contagem roda dentro da transação do `claim`.
- `docs/SETUP.md:584-612`: exemplo `agent-board-runner start --slots 2` e `service install --slots 2`; o parágrafo
  "Para rodar duas etapas ao mesmo tempo, registre dois runners" passa a citar `--slots` como o caminho mais
  simples e explica que o log marca cada linha com a run; o parágrafo das linhas do terminal (`:614-617`) ganha o
  prefixo da run.

### 10.8 Ordem de implementação e commits

1. `packages/kanban-contract`: `RUNNER_MAX_SLOTS`, `RUNNER_DEFAULT_SLOTS`, `slots` no `runnerClaimSchema` + teste.
   `feat(kanban-contract): report runner slots on claim`
2. `packages/sdk`: `RunnerDTO.slots` e `currentRuns`. `feat(sdk): runner slots and current runs`
3. `apps/api`: mapper + repositório + `GET /runners` + testes (fake, rota, emulador).
   `feat(api): hand a runner up to its slots of live runs`
4. `apps/api`: ciclo conta vagas + teste. `feat(api): count runner slots for two specs at once`
5. `apps/runner`: `leftovers.ts` com runs vivas + teste. `fix(runner): keep the leftover sweep off live runs of the same process`
6. `apps/runner`: `poll.ts` com vagas, `run-job.ts` (prefixo, `runShell`, remoção na trava), `api.ts` + testes.
   `feat(runner): run several stages at once with --slots`
7. `apps/runner`: `cli.ts` e `service.ts` + testes. `feat(runner): --slots on start and service install`
8. `apps/app`: `runnerAvailability`, `RunnersStatus`, `BoardCredentialsClient`, `RunnerList`, `NewCycleClient` +
   testes. `feat(app): show runner slot occupancy`
9. `packages/internationalization`: chaves da seção 5.4. `feat(internationalization): runner slots copy`
10. `docs`: CONTRACT e SETUP. `docs(board): runner slots in the runner protocol`

Os commits 2, 3 e 8 dependem um do outro para o typecheck passar (a troca de `currentRun` por `currentRuns`);
cada um compila no fim da sequência, não isolado. Se o revisor preferir commits que compilam sozinhos, 2 e 3
podem manter `currentRun` por um commit (primeiro item de `currentRuns`) e removê-lo no 8.

### 10.9 Env e config

Nenhuma variável nova. O `.kanban/board.yml` não muda (`limits.maxConcurrent`, se existir, é do board e segue
valendo do lado do orquestrador).

## Riscos

- **Limite de uso da assinatura:** duas a quatro sessões consomem o limite mais cedo. Sem pausa por limite de uso
  (seção 1.3), as vagas extras terminam em `failed`. O padrão de 1 vaga evita a surpresa para quem não pediu.
- **Portas no `/test` paralelo:** a busca de porta livre do `apps/e2e` (`stackPorts.ts`) cobre o stack deste
  repositório; outro repositório importado precisa ter a sua. A spec pede medir antes de mudar o padrão
  (seção 8).
- **Disco:** cada worktree tem o próprio `node_modules` (o store do pnpm é compartilhado, os links não).
- **Git no clone compartilhado:** pushes de vagas diferentes escrevem refs diferentes em `refs/remotes/origin`,
  mas o `packed-refs` é um arquivo só; uma colisão rara aparece como falha de push dentro da sessão do agente, que
  tenta de novo. Fetch já repete em "cannot lock ref" (`git.ts:112-139`).
- **Leituras do Firestore:** runner parcialmente ocupado faz poll a cada 30 s (seção 2.2).
- **Ordem do deploy:** API antes do runner. Runner novo contra API antiga manda `slots`, que o Zod do schema
  antigo descarta (objeto não estrito), e recebe um run por vez; a vaga extra só fica ociosa. API nova contra
  runner antigo conta 1 vaga.

## Decisões tomadas sem você

1. **Um job por `claim`; cada vaga faz o próprio.** O runner manda o total de vagas (`slots`) e o board compara com
   os runs ativos que ele mesmo registrou. Mantém `RunnerClaimResult` e o handler como estão. Regra:
   menor impacto.
2. **Contagem pelo documento do runner (`currentRunIds`), não por consulta em `run`.** O documento do runner já é
   lido e escrito na transação do `claim`, e é ele que serializa duas vagas disputando ao mesmo tempo. Regra:
   padrão do repo.
3. **Legado `currentRunId` lido pelo mapper, sem migração.** Regra: menor impacto.
4. **Teto de 4 também no servidor** (`RUNNER_MAX_SLOTS` no contrato, cópia no runner com teste de igualdade, como
   `POLL_MS`). Regra: padrão do repo (`runnerConstants.test.ts`).
5. **`RunnerDTO.currentRun` vira `currentRuns[]` + `slots`**, em vez de manter os dois. O app e a API sobem
   juntos. Regra: menor impacto no longo prazo, sem campo duplicado.
6. **Ciclo com "Até 2" conta vagas online.** Sem isso, a feature não serve ao caso da spec. Regra: spec.
7. **Vaga nova espera a vaga local na mesma branch** (sobreposição do mesmo card depois de parada ou
   `runner_lost`). Regra: spec ("duas etapas do mesmo card nunca rodam juntas").
8. **Limpeza de sobras respeita as runs vivas do próprio processo.** Defeito que a feature criaria
   (`leftovers.ts:118`). Regra: política, "defeito encontrado no caminho, corrija".
9. **Prefixo do log: `[<slug ou descoberta> · <6 primeiros caracteres do runId>]`**, em toda linha de run, também
   com 1 vaga; saída do `environment.install` passa pelo mesmo log. Regra: spec.
10. **Remoção de worktree entra na trava do repositório.** Regra: menor impacto.
11. **`service install` só grava `--slots` quando passa de 1**; `status` e `uninstall` ignoram a opção. Regra:
    spec (padrão 1 sem mudar quem já usa).
12. **Navbar lista as runs, sem linha de ocupação; ponto amarelo só sem vaga livre.** Regra: spec (ocupação só na
    página de credenciais).
13. **Copies que ficam falsas são corrigidas com o vocabulário "vagas" da spec** (textos na seção 5.4). Regra:
    spec.
14. **Revogação ou recusa no `claim` com vagas em andamento:** o runner para de pedir trabalho, espera as vagas
    terminarem (o heartbeat de cada uma recebe a revogação) e só então sai. Regra: padrão do repo (hoje o runner
    também só sai depois da run).

## Perguntas em aberto

### Produto

1. **Runner de 1 vaga mostra a linha de ocupação em "Minhas credenciais"?**
   - (a) Não: a linha "X de N vagas ocupadas" só aparece quando o runner tem mais de 1 vaga; com 1, a tela fica
     como hoje. **Recomendada**: não muda nada para quem não usa `--slots`.
   - (b) Sim, sempre: "1 de 1 vaga ocupada" / "0 de 1 vaga ocupada" em todo runner online.
   - (c) Só quando há etapa em andamento, para qualquer número de vagas.

2. **Como a página de credenciais apresenta o `--slots`?**
   - (a) Só uma frase na intro do registro ("uma de cada vez, ou até 4 ao mesmo tempo com --slots"), sem mudar os
     comandos mostrados. **Recomendada**: corrige o texto que ficaria falso sem aumentar o painel.
   - (b) A frase e mais um comando copiável, `agent-board-runner start --slots 2`, no passo de iniciar.
   - (c) Nada na tela; o `--slots` fica só no `USAGE` da CLI e no `docs/SETUP.md`.

## Referências não lidas

Nenhuma. A spec não aponta link externo.
