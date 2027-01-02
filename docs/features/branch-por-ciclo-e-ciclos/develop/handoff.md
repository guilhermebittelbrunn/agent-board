# Handoff do /develop: branch por ciclo e ciclos simultâneos

Estado em 2027-01-02: **parcial**. B1 a B7 e parte do B8 estão commitados e no remoto. O próximo
trabalho é o **resto do B8**, descrito em "O que falta do B8".

Nenhum ciclo recebe `branch` ainda (isso é do B14), então o produto se comporta como antes, com uma exceção
visível: o runner passa a anunciar o tipo de execução `cycle`, e a tela de runners já sabe nomeá-lo.

## Progresso

| bloco | status | commits | gate | observação |
|-------|--------|---------|------|------------|
| B1  | done | e14982c1, c8a654e4, 97658a31, 689e73fc, 95edca4c | contract, api, app, runner, sdk typecheck; testes contract e runner | campos e status novos do item ficaram para B4 e B8 |
| B2  | done | bf609654 | runner typecheck + test (590) | - |
| B3  | done | 2cc5ee0c, 149e6715 | runner typecheck + test (595) | - |
| B4  | done | 1b70e5b3, b36a70ac, eaed358f | api test (3229) + typecheck | listas do board e `lastCycleId` adiados |
| B5  | done | e82e7fa8, dcdef58b | api test (3227) + typecheck | - |
| B6  | done | e91da225, 030c0baa | api test (3233) + typecheck | sem teste próprio de `pullRequestOpen` com base do ciclo |
| B7  | done | e363f337, 873e3671, dc75e1aa | api test (3243), emulador (243) | resultado do runner só fecha a execução; os efeitos são do B8; sem coletor no `fake-executor` |
| B8  | parcial | fd4b4c96, e1cadc30, fcbe9728, 196ef337, 5e1e43ec, 3528032a | api (3248), contract (1229), typecheck, `pnpm check`; emulador (244) em fcbe9728 | falta a integração em si |
| B9  | pendente | - | - | - |
| B10 | pendente | - | - | - |
| B11 | pendente | - | - | - |
| B12 | pendente | - | - | - |
| B13 | pendente | - | - | - |
| B14 | pendente | - | - | liga o comportamento |
| B15 | pendente | - | - | - |
| B16 | pendente | - | - | - |
| B17 | pendente | - | - | - |
| B18 | pendente | - | - | - |
| B19 | pendente | - | - | inclui as listas de ciclos no board |
| B20 | pendente | - | - | - |
| B21 | pendente | - | - | - |
| B22 | pendente | - | - | inclui `runner.lastCycleId` |
| B23 | pendente | - | - | - |
| B24 | pendente | - | - | - |
| B25 | pendente | - | - | - |
| B26 | pendente | - | - | - |
| B27 | pendente | - | - | - |
| B28 | pendente | - | - | - |

## O que falta do B8

Já feito:

- cartão `integrated` não é descartado nem arrastado para Tarefas ou Concluído (`CARD_INTEGRATED_IN_CYCLE`),
  e a sincronização do backlog não move cartão `working` nem `integrated`;
- `integrationVerdict` (`packages/kanban-contract/src/cycleWork.ts`) decide, sem efeito nenhum, o que fazer
  com o resultado medido: mergear, voltar à fila, abrir sessão de correção ou tirar a tarefa. Ninguém a
  chama ainda;
- num ciclo com `branch`, o card não para antes da etapa de PR, e os gatilhos `cycle_conflict` e
  `cycle_gate` mantêm o card no ciclo.

Falta, e nada disso foi começado:

- status `integrating`, `integrated` e `withdrawn` do item, com os textos do app;
- colocar o item na fila quando o comando da etapa de PR termina com `success`;
- `onCycleWorkResult` aplicar o veredito: conferir as pontas, mergear pela API (`sha` e `method: "merge"`),
  adotar merge já feito, gravar item e card em `settleCycleRun`;
- a sessão de correção (`fixing`) e o retorno dela para a fila;
- trazer a `main` antes de cada tarefa;
- parar o ciclo durante `measuring` e aplicar `onFailure`;
- `pull-request-closure.ts`, `cycleGate` em `agent-card-view.ts` e `cycleIntegration.test.ts`.

Dois pontos para conferir antes do B14: `executorChoice.ts` e `stageEstimate.ts` chamam
`cycleHoldStageKey` sem saber se o ciclo tem `branch`; e `cardRepository.move` não repete, dentro da
transação, a recusa de cartão integrado que `decideCardMove` faz antes.

## Blueprint e arquivos

| bloco | arquivos |
|---|---|
| B1 | `packages/kanban-contract/src/{cycleBranch,cycleWork}.ts` (novos), `run.ts`, `runner.ts`, `index.ts`; `apps/runner/src/{job,session,run-job,protected-branch-hook}.ts`; `apps/api/(shared)/lib/runner/runner-job.ts`; `apps/app/shared/components/runners/RunnersStatus.tsx`; chave `runningCycle` em `translations/apps/app/shared/runners.ts` |
| B2 | `apps/runner/src/{job,run-job,session}.ts` (`workBaseOf(job)`) |
| B3 | `apps/runner/src/{cycle-work,measure}.ts` (novos), `stage-gate.ts`, `run-job.ts` (`runMechanicalJob`), `api.ts` (`reportCycleWork`), `job.ts` |
| B4 | `apps/api/(shared)/mappers/cycle-branch.mapper.ts` (novo), `{cycle,card,run}.mapper.ts`; `packages/sdk/src/types/board/cycle.ts` |
| B5 | `apps/api/(shared)/lib/github/{github-client,github-rest-client,github-fake-client}.ts`; `NO_CONTENT` em `packages/shared/utils/helpers/httpStatus.ts` |
| B6 | `lib/orchestrator/{decide,executor-choice}.ts`, `lib/runner/{runner-job,runner-claim}.ts`, `lib/agent-contract/agent-card-view.ts`, `lib/pull-request/pull-request-open.ts`, `lib/branch-changes/branch-changes-read.ts` |
| B7 | `lib/orchestrator/cycle-work.ts` (novo), `orchestrator.ts` (`endRun`), `repositories/run.repository.ts` (`enqueueCycleRun`, `settleCycleRun`), `app/(routes)/runner/runs/[runId]/cycle/route.ts`, `validation/runner.schema.ts` |

| B8 (parte) | `packages/kanban-contract/src/{cardDiscard,cycleBranch,cycleWork}.ts`; `apps/api/(shared)/lib/{card-move,card-sync}.ts`, `repositories/card.repository.ts`, `lib/orchestrator/decide.ts`; `translations/packages/shared/utils.ts` |

**Contrato.** `RUN_KINDS` ganhou `cycle`; `RUN_TRIGGERS`, `cycle_conflict`, `cycle_gate` e `cycle_work`;
`RunnerJob`, `repository.workBase`, `cycleWork` e `prepare`; `AgentCardView.repository`, `configBranch`.
`CycleDTO` ganhou `branch`, `startMode` e `startError`, opcionais. Quem consome: api, runner e, nos textos
de execução, o app.

**Códigos de erro novos:** `CARD_INTEGRATED_IN_CYCLE`, com copy em `apiErrors`. A rota do B7 responde
`RUNNER_RUN_MISMATCH` e `BOARD_NOT_FOUND`, que já existiam.

## O que foi medido

| Comando | Resultado |
|---|---|
| `pnpm turbo run lint typecheck test` (04:40Z, antes de `dc75e1aa`) | 25 de 27; falhou 1 teste de `apps/runner/__tests__/supervisor.test.ts` |
| `pnpm --filter runner test`, rodado de novo | 595 de 595, e 595 de 595 no filtro `supervisor` |
| `pnpm --filter api test` | 3243 de 3243 |
| `pnpm --filter @repo/kanban-contract test` | 1222 de 1222 |
| `pnpm --filter api test:emulator` com JDK 21 (`zulu-21`) | 243 de 243, já com o teste novo |
| `pnpm check` e typecheck de api depois do último commit | sem erro |

A falha do `supervisor.test.ts` (`writes nothing when a beat answers with a message after the result`) não se
repetiu. O `supervisor.ts` não mudou nesta branch. Pela medição, é um teste sensível à carga da máquina.

No B8, medido por volta de 04:57Z:

| Comando | Resultado |
|---|---|
| `pnpm --filter api test` | 3248 de 3248 |
| `pnpm --filter @repo/kanban-contract test` | 1229 de 1229 |
| `pnpm turbo run typecheck` e `pnpm check` | sem erro |
| `pnpm --filter api test:emulator` (JDK 21), depois de `fix(api): keep integrated cards in place` | 244 de 244 |

Comportamento coberto por teste:

- cartão integrado não é descartado (`cardDiscard.test.ts`), não vai para Tarefas nem Concluído (`cardMove.test.ts`) e a sincronização o deixa onde
  está (`cardSyncRelocate.emulator.test.ts`);
- a tabela de decisões da medição, com os dois limites (`cycleWork.test.ts` do contrato);
- num ciclo com branch, a tarefa passa para a etapa de PR mesmo com `until: testing`, e as sessões de
  correção mantêm o card no ciclo (`orchestratorDecide.test.ts`);

- a branch nova da tarefa nasce da `workBase`, e a sessão usa a configuração de agente da `main`
  (`runJob.test.ts`, com repositório git real);
- commit e push na branch do ciclo são recusados numa execução de card (`protectedBranch.test.ts`);
- integração no runner: merge limpo, conflito abortado, verificação vermelha sem push, push perdido como
  `stale`, repetição sem commit novo (`apps/runner/__tests__/cycleWork.test.ts`);
- duas chamadas simultâneas de `driveCycle` criam uma execução, e encerrar duas vezes não faz nada na
  segunda (`cycleWork.emulator.test.ts`);
- runner sem `cycle` não pega execução com `workBase` (`runnerClaim.test.ts`).

## Desvios do plano

- `CycleItemProgress` e os campos novos de ciclo, card e execução são opcionais no tipo; o mapper sempre os
  preenche. Campo obrigatório quebraria fixtures que não têm relação com a mudança.
- Os status `integrating`, `integrated` e `withdrawn` não entraram. Vão no B8, junto de quem os produz e dos
  textos do app.
- `applyCycleWorkResult` e `CycleWorkEffect` ficaram para o B8. `nextCycleWork` devolve só `integrate`,
  `finish` e `none`; `withdraw` e `discard` entram com o B24 ao B26.
- `runningCycleIds`, `pausedCycleIds`, `openCycleIds`, `openCyclePullRequests` e `cycleIdsOf` vão no B19;
  `runner.lastCycleId`, no B22; `waitsFor`, no B16.
- Campos que o plano não citava: `item.taskBranch` (a branch da tarefa, que a integração precisa) e
  `item.integration.queuedAt` (ordem da fila). Quem grava o `taskBranch` tem de ser o `startItems` do B14.
- Execução mecânica leva o comando `/cycle-work`, que não existe como comando do Claude: o runner exige o
  formato e não abre sessão nessas operações.
- `agent-guard.ts` não mudou. O token de uma execução `session` de ciclo cai no contexto de card e leva 404
  até o B10.
- O `fake-executor` não ganhou o coletor de `cycle`. No emulador a execução nasce `local` e ninguém responde.
- O runner só executa `integrate`, `finish` e `session`; o resto é recusado como runner desatualizado.

## Decisões tomadas

| Decisão | Regra | Produto |
|---|---|---|
| B8: resultado `error` do runner tira a tarefa com `CYCLE_ITEM_PULL_REQUEST_FAILED`; voltar à fila repetiria o mesmo erro sem fim | least_impact | não |
| B8: texto de `CARD_INTEGRATED_IN_CYCLE`: "Esta tarefa já está na branch de um ciclo. Para mexer nela, retire a tarefa do ciclo." | repo_pattern | sim |
| Rótulo do runner numa execução de ciclo: "Trabalhando na branch de um ciclo" | repo_pattern | sim |
| Campos novos opcionais nos tipos de record e DTO | least_impact | não |
| Status novos do item adiados para o B8 | least_impact | não |
| Listas do board, `lastCycleId`, `waitsFor` e `applyCycleWorkResult` entram com o primeiro consumidor | least_impact | não |
| `integration.queuedAt` e `item.taskBranch` acrescentados | least_impact | não |
| Prazo de execução mecânica: 10 min de instalação mais 2 vezes o `verify`; sem `verify`, 30 min | spec | não |
| `getMergeSettings` assume merge de commit permitido quando o GitHub não informa o campo; o merge real responde se não puder | least_impact | não |
| Fake do GitHub: `mergeBranch` responde `up_to_date`, ou `conflict` quando a base termina em `-conflict` | repo_pattern | não |

## Pendências de infraestrutura

- Publicar a API antes de atualizar os runners. O runner novo anuncia `cycle`, e a API antiga recusa o claim
  inteiro.

## A verificar no `/test`

Nada abaixo foi medido:

- Permissões do GitHub App em repositório real: `POST /merges`, `DELETE /git/refs`, `PATCH /pulls`,
  `GET /rules/branches/{branch}` e a presença de `allow_merge_commit` em `GET /repos` com o token da
  instalação.
- Push do runner recusado por regra do repositório vira `error`, não `stale`. A distinção é uma expressão
  sobre o stderr do git (`cycle-work.ts`, `PUSH_RACE`).
- Runner atualizado contra a API publicada: claim aceito e etapa comum rodando como antes.
- Tela de runners em light, dark e mobile, quando houver uma execução de ciclo para mostrar (depois do B14).

## Lacunas de teste

- `runMechanicalJob` (heartbeat, encerramento pelo board, limpeza do worktree) não tem teste de ponta a ponta;
  só `runCycleWork`.
- `pullRequestOpen.test.ts` sem o caso de base do ciclo.
- `agent-card-view` sem asserção de `baseBranch` e `configBranch` com `workBase`.
