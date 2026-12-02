# Revisão: run-heartbeat-lease

Revisão feita dentro de um `/cycle` autônomo, sem perguntas. Escopo: só os arquivos desta feature. O working tree
também carrega `board-e2e-flow` e a auditoria em `specs/`, que ficaram de fora, e o índice não foi tocado.

## Branch

- Atual: `guilhermebittelbrunn/chore-claude-run-cycle`. O regex do padrão reprova esse nome (`BRANCH INVALIDA`).
  Ela empilha várias features do ciclo, então não foi renomeada nem trocada: a instrução do ciclo proíbe mexer na
  branch.
- Proposta para esta feature: `feat/run-heartbeat-lease` (toca `kanban-contract`, `api`, `app` e
  `internationalization`, por isso sem `project`). Regex: `branch OK`. Criar a partir da branch atual na hora de
  commitar; fica em "Decisões em aberto".

## Achados

| Sev. | Arquivo:linha | Problema | Ação |
|------|---------------|----------|------|
| 🔴 | `apps/api/(shared)/lib/runner/runner-claim.ts:76` (antes da correção) | `findLost` contava a janela de 3 min a partir do `claimedAt`. O runner só liga o heartbeat quando a sessão do Claude sobe (`apps/runner/src/supervisor.ts:129`, `setInterval`, primeiro envio 30 s depois do spawn). Antes disso ele prepara o worktree (`apps/runner/src/run-job.ts:483`) e roda o `environment.install` (`run-job.ts:332`; neste repo, `pnpm install --frozen-lockfile`). Clone e install acima de 2 min e 30 s fechavam uma run saudável com `runner_lost`, e o primeiro heartbeat depois disso matava a sessão. | Corrigido: a run só conta como perdida depois do primeiro heartbeat. |
| 🟡 | `apps/runner/src/supervisor.ts:129-140` | Risco aceito no plano: depois do `runner_lost`, a sessão antiga pode dar push na branch por até 30 s enquanto outro runner pega a nova tentativa. | Registrado como backlog (ver abaixo). |
| 🟢 | `docs/board/CONTRACT.md:211` | O texto dizia "já pego que fica 3 minutos sem heartbeat", que deixa de ser verdade com a correção. | Corrigido. |
| ✅ | `orchestrator.ts:654-705` | `endRunsWithoutRunner` mantém a ordem `timeout` → `no_runner` → `runner_lost` e pula ids já fechados. Os filtros de `findUnclaimed` e `findLost` são disjuntos pelo `runnerId`. | Nenhuma. |
| ✅ | `finish/route.ts:54` | A nota do runner que volta não entra no card; `runnerFinishedAt` e a liberação do runner continuam. | Nenhuma. |
| ✅ | `runner.repository.ts` `isBusy` | Um runner com `currentRunId` apontando para a run fechada não fica preso: `isBusy` lê `active` da run, e o próximo `claim` sem trabalho limpa o campo. | Nenhuma. |

Nenhum `error.code` novo, nenhuma string solta, nenhum `Record<RunEndReason, …>` exaustivo além do bloco `failed`
da descoberta, que já tem a chave. O SDK pega o motivo novo pelo tipo do contrato.

## Correções aplicadas

- `apps/api/(shared)/lib/runner/runner-claim.ts`: `findLost` exige `lastHeartbeatAt !== null` e mede a janela só a
  partir dele. Saíram o helper `lastSignalOf`, o `max(claimedAt, …)` e o fallback para `updatedAt`. O comentário da
  função diz por que a janela espera o primeiro heartbeat.
- `apps/api/__tests__/runnerClaim.test.ts`: os casos "falls back to the last update" e "counts the window from a
  claim newer than the last signal" descreviam o comportamento removido. No lugar deles entrou um caso que mantém
  viva uma run pega há 10 min sem nenhum heartbeat.
- `docs/board/CONTRACT.md`: a regra passa a dizer que antes do primeiro heartbeat só o prazo da etapa vale.

Efeito no corte da spec: uma run cujo runner morre antes do primeiro heartbeat (durante o clone ou o install) não
fecha com `runner_lost`; ela segue para o `timeout` como antes desta feature, ou é fechada pelo `reportLeftovers`
quando o runner reinicia na mesma máquina. A P5 do plano (run viva no deploy) fica resolvida de outro jeito: sem
`lastHeartbeatAt`, ela simplesmente espera o próximo heartbeat, que grava o campo.

Por que corrigir aqui e não perguntar: o defeito derruba runs saudáveis em todo repositório com install lento,
inclusive este. A alternativa completa (heartbeat durante a preparação) muda `apps/runner`, que o plano deixou fora
de escopo. A correção escolhida tem o menor raio: um filtro a mais na API.

## Risco do push da sessão antiga: backlog, não corte

Decisão: registrar como item de backlog, sem mudança nesta feature.

- Quem dispara: máquina que dormiu ou perdeu rede e volta depois que o tick fechou a run. O `setInterval` do
  supervisor (`supervisor.ts:129`) dispara assim que o processo acorda, então a janela real costuma ser bem menor
  que 30 s.
- Quem pega a nova tentativa: só um runner do mesmo usuário (`pickClaimable` filtra por `triggeredBy.userId`), e
  depois do `retryBackoffMs` (30 s na primeira, `packages/kanban-contract/src/run.ts:73`). O runner antigo está
  ocupado com a sessão velha, então precisa ser outra máquina da mesma pessoa.
- O que pode acontecer: um push da sessão velha na branch. Sem `--force` (bloqueado pelo hook), o pior caso é um
  commit a mais na branch ou um push rejeitado por não ser fast-forward, que a sessão nova resolve com pull. O card
  não muda: as ferramentas do agente respondem `409 AGENT_RUN_CLOSED` e a nota do `finish` não entra.
- O conserto real é no runner: perguntar ao board se a run segue ativa antes de deixar a sessão continuar depois de
  um salto de relógio, ou antes do push. Isso é `apps/runner`, fora do corte.

Item sugerido para o backlog: "runner confere a run ao acordar", com referência a `apps/runner/src/supervisor.ts:129-140`.
O mesmo item pode cobrir o heartbeat durante a preparação (`run-job.ts:483` e `:332`), que permitiria contar a
janela desde o claim.

## Raio de impacto

- `RunEndReason` ganhou `runner_lost`. Consumidores: `card.mapper.ts:279` e `discovery.mapper.ts:200` validam pela
  lista, então aceitam o valor; `cardRunReason.ts` e `DiscoveryNotices.tsx` (pelo bloco `failed`) têm a copy;
  `retry-events.ts` tem o texto da nova tentativa; `packages/kanban-contract/src/runner.ts:108` devolve motivos e não
  precisa do novo; o SDK reexporta o tipo.
- `RunRecord.lastHeartbeatAt` é novo e não sai no `RunDTO`.

## Verificar no `/test`

1. Run que demora no install não fecha. Repro: board com `environment.install` lento (por exemplo
   `sleep 240 && pnpm install --frozen-lockfile`), disparar a etapa com o runner local, ler o board aos 4 min. A
   run tem de seguir `running`, sem `runner_lost`. É o caso que motivou a correção.
2. Fechamento real. Mesmo setup sem o sleep: esperar o primeiro heartbeat (`lastHeartbeatAt` preenchido no
   documento `run/{id}` do emulador), matar o runner com `kill -9`, ler o board depois de 3 min. Esperado:
   `outcome: failed`, `endReason: runner_lost`.
3. `lastHeartbeatAt` gravado como `Timestamp` a cada heartbeat (leitura do documento no emulador).
4. Copy no card `failed` com `maxStageRetries: 0`, em light, dark e mobile.
5. Evento "Tentativa 2 de N: o runner parou de responder na execução anterior." com tentativas sobrando.
6. Runner que volta: heartbeat responde `active: false` e a linha do tempo não ganha a nota de fim.
7. Descoberta local que perde o runner mostra o texto novo em "A descoberta não terminou".

O item do handoff "run viva no deploy não fecha" deixou de precisar de medição: sem `lastHeartbeatAt`, `findLost`
não olha a run.

## Lacunas de teste

- Serialização do `Timestamp` de `lastHeartbeatAt` contra o emulador: continua aberta. Candidato: uma asserção no
  teste de heartbeat de `orchestratorRuns.emulator.test.ts`.
- Heartbeat de run fechada seguido de `finish`, em sequência: continua aberta; cada parte tem cobertura isolada.
- Fallback para `updatedAt` em run antiga: saiu de escopo, o comportamento foi removido.

## Decisões em aberto

1. Branch: criar `feat/run-heartbeat-lease` a partir da branch atual para os commits desta feature, ou commitar na
   branch do ciclo. Recomendação: criar, porque o nome atual reprova no regex.
2. Correção do 🔴 muda o corte: run que perde o runner antes do primeiro heartbeat fica no `timeout`.
   Recomendação: manter e abrir o item de backlog do runner.

## Gates

| Gate | Resultado |
|------|-----------|
| `pnpm check` | 1151 arquivos, nenhum erro |
| `pnpm --filter api typecheck` | sem erro |
| `pnpm --filter api test apiErrorCodes` | 2 de 2 |
| typecheck de `app`, `kanban-contract`, `internationalization`, `sdk`, `runner` | não remedido: a correção não tocou esses pacotes; o handoff registra todos sem erro |

Sem `--force`. A suíte não rodou aqui; é do `/test`, que precisa rodar `runnerClaim.test.ts` com os casos novos.

## Plano de commits

O índice já tem preparado o rename `specs/features/board-e2e-flow.md -> docs/features/board-e2e-flow/spec.md`, de
outra feature. Commitar com caminhos explícitos (`git commit -- <arquivos>`) ou tirar o rename do índice antes.

A ordem põe `internationalization` logo depois do contrato: o bloco `failed` da descoberta é um
`Record<RunEndReason, …>`, então o contrato sem a chave quebra o typecheck do app. Assim cada commit fica verde.

1. `feat(kanban-contract): end a claimed run whose runner stopped sending heartbeats`
   `packages/kanban-contract/src/run.ts`, `packages/kanban-contract/__tests__/run.test.ts`
2. `feat(internationalization): copy for a runner that stopped responding`
   `packages/internationalization/translations/apps/app/pages/common/boards.ts`
3. `feat(api): record the last heartbeat on the run`
   `apps/api/(shared)/mappers/run.mapper.ts`, `apps/api/(shared)/repositories/runner.repository.ts`,
   `apps/api/__tests__/runnerFixtures.ts`, `apps/api/__tests__/orchestratorDecide.test.ts`,
   `apps/api/__tests__/runMapper.test.ts`
4. `feat(api): close runs whose runner went silent and retry them`
   `apps/api/(shared)/lib/runner/runner-claim.ts`, `apps/api/(shared)/lib/orchestrator/orchestrator.ts`,
   `apps/api/(shared)/lib/orchestrator/retry-events.ts`, `apps/api/__tests__/runnerClaim.test.ts`,
   `apps/api/__tests__/orchestratorTick.test.ts`, `apps/api/__tests__/orchestratorRetry.test.ts`
5. `feat(api): keep a lost runner's finish off the card timeline`
   `apps/api/app/(routes)/runner/runs/[runId]/finish/route.ts`, `apps/api/__tests__/runnerRoutes.test.ts`
6. `feat(app): explain a stage that lost its runner`
   `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/cardRunReason.ts`,
   `apps/app/__tests__/cardRunActions.test.tsx`
7. `docs: describe the runner_lost end reason`
   `docs/board/CONTRACT.md`, `docs/board/ARCHITECTURE.md`
8. `docs(features): run-heartbeat-lease`
   `docs/features/run-heartbeat-lease/`

Título de PR sugerido: `feat: end a stage when its runner stops sending heartbeats`.

Commits realizados: (preenchido pelo orquestrador)
