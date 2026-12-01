# Registro de auditoria do backlog

O `/spec --sync` registra aqui achados, gates, deriva e decisões estacionadas, no mesmo formato do core. A
fila, para decidir, fica no [`BACKLOG.md`](../BACKLOG.md).

## Última rodada

**2026-12-01**, `/spec --sync` completo na branch `specs/docs/backlog-discovery-and-sync` (aberta como
`guilhermebittelbrunn/specs-discover-backlog-items` e renomeada na revisão, antes do primeiro commit), em duas
passadas. A primeira rodou em `3915bac` (merge da PR #28) e leu o código da PR #29 direto de `origin/main`. Depois
das decisões do usuário, a branch recebeu a `main` por fast-forward e está em `9053558`, merge da PR #29; a segunda
passada conferiu a `cloud-routines-runner` no working tree e aplicou as decisões. A auditoria anterior era de
2026-11-29, depois da PR #18. Desde então entraram em `main` as PRs #19, #23, #24, #25, #27, #28 e #29.

O working tree trazia, sem commit, as 11 specs da descoberta de 2026-12-01 e o `BACKLOG.md` reescrito por ela. As 11
foram conferidas contra o código e nenhuma tem entrega por tabela; o status delas não mudou.

Verificadas 22 specs em `specs/features/`. Resultado:

- `design-overhaul`, `melhora-na-etapa-de-testes`, `fluxo-de-criacao-de-pr`, `spec-discovery` e
  `cloud-routines-runner` → `done`, arquivadas com `git mv` em `docs/features/<slug>/spec.md`, cada uma com uma
  "Nota de entrega".
- `melhorar-a-organizacao-de-status` → `done` e arquivada depois da decisão do usuário: "Não prontas" fica agrupada
  por motivo, como está no código. O corte foi reescrito para isso e a deriva ficou registrada (A25 resolvido).
- Decisão do usuário sobre o status de entregue: fica `deliveredStatus`, com `doneStatus` aceito como sinônimo por
  um tempo. Juntar os dois continua como tarefa direta (A24). Nenhum código mudou.
- `cycle-runs` segue `in-progress`: `CYCLE_STATUSES` sem pausa e nenhuma rota além de `stop` em
  `boards/[id]/cycles/[cycleId]/`. A fatia 2 não tem feature aberta (entrega parcial órfã, já conhecida).
- `firestore-read-budget` entrou em `main` pela PR #23 (`89b7c12`); a spec já estava arquivada desde a rodada
  anterior.
- `board-flow-reliability` (PR #28), como `runner-reliability` (PR #15), tem `STATE.md` com `spec: -` e não casa
  com nenhuma spec do backlog: foi pedido direto na conversa.

Links corrigidos: os de saída das seis specs movidas, `docs/board/ROADMAP.md:44`, `:79` e `:87` e
`docs/design/README.md:27`. O usuário corrigiu os dois que estavam fora do escopo desta auditoria (A28 resolvido), e a revisão corrigiu um
terceiro, `docs/features/melhorar-a-organizacao-de-status/analyze/plan.md:3`.
Nenhum link relativo em `specs/` nem nas specs arquivadas está quebrado.

## Rodada de 2026-12-01: PRs #19 a #29

| spec | itens do corte | situação | evidência principal |
|------|----------------|----------|---------------------|
| `design-overhaul` | 13 de 13 | arquivada | `apps/app/app/layout.tsx:24` (`themeColor`), `globals.css` com `--signal`, `design-system/components/ui/table.tsx` (`<table>` nativo), `ui/action-menu.tsx`, `hooks/useAlert.ts:3` (`sonner`), `index.tsx:7`; nenhum `antd`, `react-toastify`, `react-icons` ou `@radix-ui/react-icons` em `package.json` nem em import |
| `melhora-na-etapa-de-testes` | 13 de 13 | arquivada | `package.json:22-24` (`stack:up`/`down`/`run`), `apps/e2e/scripts/stack.ts`, `stackPorts.ts`, `.claude/agents/analista-qa.md:281`, `:305`, `kit/commands/test.md:9`, `boardConfig.ts:147` (`maxStageRetries`), `run.ts:43` (`retry`), `orchestrator/decide.ts` (`isRetryableFailure`), `boards.ts:239` |
| `fluxo-de-criacao-de-pr` | 13 de 13 | arquivada | `pull-request-sync.ts:209-220`, `:376`, rotas `cards/[slug]/pull-request/{sync,ready,update-branch,merge,resolve-conflicts}`, `pull-request-actions.ts:246`, `pullRequest.ts:20`, `:72`, `boardConfig.ts:58`, `:74`, `run.ts:41` (`pr_conflict`), `.kanban/board.yml:57`, `kit/.claude/commands/resolve-conflicts.md`, `boards.ts:790-791` |
| `spec-discovery` | 6 de 6 | arquivada | `agentContract.ts:141-142`, `discovery.ts:13`, `:70-79`, `:126`, `:129`, `discovery-proposals.ts:63-69` (`AGENT_PROPOSAL_REPEATED`), `discovery.mapper.ts:277`, `DiscoveryHistory.tsx`, `apps/runner/src/session.ts:32`, `:50`, rotas `discoveries/.../accept`, `discard` e `discovery-settings` |
| `cloud-routines-runner` | 5 de 5 | arquivada | `run.ts:28-29` (`cloud_unauthorized`, `cloud_rate_limited`), `:197` (`sessionUrl`), `orchestrator/cloud-executor.ts:40`, `:56`, `scheduledTask.ts:25`, `:47`, `credentials/scheduled-tasks/[stageKey]/route.ts:28` (`stageRunnersOf`), `ScheduledTaskGuide.tsx`, `boards.ts:659-661` |
| `melhorar-a-organizacao-de-status` | 14 de 14, com o agrupamento reescrito | arquivada | os mesmos da rodada de 2026-11-29, mais `notReadyGroups.ts:4-11` (agrupamento por motivo aceito) |

Cruzamento com o pipeline: os seis `STATE.md` trazem `spec: <id>` e `analyze`, `develop`, `review` e `test` em
`done` (o `analyze` da `design-overhaul` foi `skipped`, com a spec como plano). Nenhum fechamento na branch rodou nas
PRs #17, #19, #24, #25, #27 e #29; por isso a auditoria completa arquivou as seis.

Specs da descoberta de 2026-12-01 sem entrega por tabela: o webhook só registra `x-github-delivery` em log
(`github/webhook/route.ts:64`); `run.ts` não tem motivo de heartbeat perdido; `apps/runner/src` não cita `launchd`,
`systemd` nem `sandbox`; nenhum `pushManager` ou VAPID em `apps/` e `packages/`; `apps/e2e/tests/` não tem fluxo de
board.

## Rodada de 2026-11-29: PRs #17 e #18

| spec | itens do corte | situação | evidência principal |
|------|----------------|----------|---------------------|
| `backlog-approval` | 8 de 8 | arquivada | `packages/kanban-contract/src/backlogApproval.ts:5-61`, `apps/api/(shared)/lib/card-sync.ts:88-101`, `:362-368`, `apps/api/(shared)/lib/backlog-approval.ts:11-20`, `spec/approve/route.ts:32`, `agent-card-view.ts:127`, `boards/[id]/cards/sync/route.ts:36`, `BacklogApproveButton.tsx`, `BoardSyncSkipped.tsx` |
| `melhorar-a-organizacao-de-status` | 12 de 14 | `in-progress` | `SpecStatusBadge.tsx`, `specStatus.ts:13`, `boardConfig.ts:119`, `boardLanes.ts:74` (`backlogPlacement`), `card-sync.ts:511-560`, `BoardCardItem.tsx:107-119`, `BoardListView.tsx:175`, `apps/app/shared/lib/boardViewPreference.ts:7-12` |

Itens da `melhorar-a-organizacao-de-status` ausentes em `main`: o agrupamento de "Não prontas" por status na ordem
do ciclo de vida e o grupo próprio de `rejected` e `superseded`. O `groupNotReadyByStatus` da PR #17 sumiu no merge
`14ddce0` (de `main` na branch da `backlog-approval`), trocado pelo agrupamento por motivo
(`notReadyGroups.ts:4-11`). Nenhum chamador restou.

Cruzamento com o pipeline: os dois `STATE.md` trazem `spec: <id>` e `analyze`, `develop`, `review` e `test` em
`done`. As duas rodaram com o card do board em modo board (a `melhorar-a-organizacao-de-status` dentro de um ciclo).
`runner-reliability` (PR #15) tem `STATE.md` sem `spec:` e não casa com nenhuma spec do backlog: foi correção pedida
na conversa.

Specs vivas sem entrega por tabela: nenhum código de `cloud-routines-runner` além do tipo `scheduled_task`
(`credential.ts:10`), e a rota `credentials/scheduled-tasks/[stageKey]/route.ts` ainda só aceita etapas de
`config.stages`, então a linha para a etapa `spec` continua faltando; nada de `propose_spec`, agenda,
ClickUp ou GitHub Actions em `apps/` e `packages/`; `CYCLE_STATUSES` (`cycle.ts:8-13`) sem pausa.

## Rodada noturna de 2026-11-27: implementadas, na PR #12 (mergeada em 2026-11-27)

Cada item do corte de MVP foi procurado no código da branch. Nenhum dos itens do corte das quatro specs completas
está ausente; a `cycle-runs` tem quatro itens deixados de propósito para a fatia 2.

| spec | itens do corte | evidência principal | `/test` |
|------|----------------|---------------------|---------|
| `spec-authoring` | 8 de 8 | `packages/kanban-contract/src/specAuthoring.ts`, `agentContract.ts:101` (`get_attachment`), `apps/api/app/(routes)/boards/[id]/drafts/route.ts`, `boards/[id]/attachments/route.ts`, `cards/[slug]/spec/approve/route.ts`, `cards/[slug]/spec/discard/route.ts`, `SpecDraftDetail.tsx`, `kit/commands/spec.md` | 18 ✅, 1 🔒 (PDF via MCP) |
| `app-cleanup` | 8 de 8 | `apps/app/app/[locale]/(authenticated)/(common)/(pages)/` só com `account` e `boards`; `apps/app/app/[locale]/(landing)/`; `apps/app/public/landing/`; `apps/api/app/(guards)/` só com `session.ts` e `board.ts`; nenhum `isImpersonating`, `requireAdminApi` ou `requireCommonPanelApi` em `apps/` e `packages/` | 20 ✅ |
| `pr-flow` | 4 de 4 | `apps/api/(shared)/lib/pull-request/pull-request-open.ts`, `pull-request-webhook.ts:74-77`, `:258`, `orchestrator.ts:235` (`onPrComment`), `CardPullRequest.tsx` | aprovado na rodada 2; GitHub real 🔒 |
| `execution-credentials` | 5 de 5 | `apps/api/(shared)/lib/credentials/secret-box.ts`, `credentials-key.ts`, `boards/[id]/credentials/route.ts`, `credentials/scheduled-tasks/[stageKey]/route.ts`, `packages/kanban-contract/src/run.ts:21` (`no_credential`), `roles.ts:48` | 17 ✅ |
| `cycle-runs` (fatia 1) | 5 de 9 | `packages/kanban-contract/src/cycle.ts`, `agentContract.ts:80` (`decisions`), `AGENT_ASK_IN_CYCLE` em `agent-tools.ts`, `apps/runner/src/session.ts:24`, `boards/[id]/cycles/**`, `CycleProgressTable.tsx`, `CycleDecisions.tsx`, `StopCycleDialog.tsx` | 17 ✅, 1 🟡 |

Itens da `cycle-runs` que faltam (fatia 2): pausar depois da etapa atual (só parar existe), "Mudar" uma decisão,
pendências de infraestrutura na tela do ciclo e o aviso de spec dependente. `cycle.ts` não tem estado de pausa.

Cruzamento com o pipeline: os cinco `docs/features/<slug>/STATE.md` trazem `spec: <id>` e `analyze`, `develop`,
`review` e `test` em `done`. O campo `branch` está `-` em quatro deles e com a branch da noite na
`spec-authoring`. O `/test` da `cycle-runs` apontou mensagens de commit deslocadas em um; a branch atual já tem os
commits refeitos (`aef2c4e` leva o domínio do ciclo no contrato, `eb1b3e8` é o `docs(board)`).

## Entregas conferidas da fase 1

Cada item do corte de MVP das dez specs foi procurado no código. Nenhum item está ausente. Os itens que
ficaram diferentes do texto estão em "Deriva"; nenhum deles deixa de entregar o que o item pedia.

| spec | itens do corte | evidência principal |
|------|----------------|---------------------|
| `github-app-integration` | 6 de 6 | `apps/api/(shared)/lib/github/github-rest-client.ts:242-319`, `github-installation-tokens.ts:13-39`, `apps/api/app/(routes)/github/webhook/route.ts:44-78` |
| `github-sign-in` | 5 de 5 | `apps/api/app/(routes)/auth/sign-in/github/route.ts:63-77`, `apps/api/(shared)/lib/user-merge.ts:111-134`, `packages/auth/sign-in-method.ts:7-20`, `SignInForm.tsx:99-109` |
| `board-import` | 5 de 5 | `apps/api/(shared)/lib/board-import.ts:136-212`, `packages/kanban-contract/src/boardConfigIssues.ts:27-94`, `apps/api/app/(routes)/boards/[id]/reload/route.ts:36-116` |
| `board-members` | 6 de 6 | `apps/api/app/(guards)/board.ts:25-55`, `apps/api/(shared)/lib/board-access.ts:139-214`, `packages/kanban-contract/src/roles.ts:65-106`, `boards/[id]/members/**` |
| `card-backlog` | 7 de 7 | `apps/api/(shared)/lib/card-sync.ts:97-337`, `boards/[id]/cards/order/route.ts:13-40`, `boards/[id]/cards/[slug]/spec/route.ts:38-47`, `BoardColumns.tsx:250-324` |
| `theme-toggle` | 3 de 3 | `packages/design-system/components/ui/mode-toggle.tsx:23-34`, `apps/app/shared/components/ui/Navbar.tsx:43`, `apps/app/__tests__/boardThemeTokens.test.ts:31` |
| `card-timeline` | 6 de 6 | `packages/kanban-contract/src/cardEvent.ts:5-116`, `boards/[id]/cards/[slug]/answers/route.ts:26-50`, `CardQuestions.tsx:74-135`, `CardArtifacts.tsx:52-83` |
| `orchestrator` | 8 de 8 | `apps/api/(shared)/lib/orchestrator/decide.ts:44-310`, `orchestrator.ts:86-332`, `run.repository.ts:145-225`, `CardRunControls.tsx:35-64` |
| `agent-contract` | 6 de 6 | `apps/api/app/(routes)/agent/tools/[tool]/route.ts:9`, `apps/api/app/(routes)/mcp/route.ts:11`, `agent-card-view.ts:83-128`, `agent-tools.ts:99-136`, `apps/api/__tests__/agentToolsRoutes.test.ts:280-304` |
| `local-runner` | 5 de 5 | `apps/runner/src/cli.ts:141-254`, `poll.ts:23-59`, `run-job.ts:92-348`, `supervisor.ts:116-140`, `apps/api/(shared)/repositories/runner.repository.ts:255-278` |

Cruzamento com o pipeline: os dez `docs/features/<slug>/STATE.md` trazem `spec: <id>` e `test: done`; todos
ainda mostram `review: in-progress` porque o `/cycle` não commita, e os commits só entraram depois, na PR #8
(96 commits, um `docs(features): <slug>` por feature). Ver A12.

As 2 `deferred` (`clickup-import`, `github-actions-runner`) não foram entregues por tabela. A `superseded`
(`schedules-and-budgets`) aponta para `cycle-schedule`, que existe e está `proposed`. `fork-cleanup`
(arquivada) sem regressão.


## Gates

Medidos em 2026-12-01 no working tree em `9053558`, só com `specs/`, `docs/` e `CLAUDE.md` alterados.

| Gate | Resultado |
|------|-----------|
| `pnpm --filter @repo/kanban-contract test` | 25 arquivos, 392 testes, nenhuma falha (medido de novo na revisão). O `specFrontmatter.test.ts` (56 casos) leu as 16 specs de `specs/features/` e as 23 arquivadas em `docs/features/*/spec.md`. |
| Demais gates | Não rodados nesta rodada: a auditoria mudou só markdown. A rodada de 2026-11-29 tem a última medida completa; os `/test` das PRs #19 a #29 registram as suítes de cada entrega. |

## Lotes paralelos

Calculados em 2026-12-01 com o `status` corrigido e o `contends_on` lido do disco. Elegíveis (`proposed` ou
`approved` com `depends_on` arquivado em `origin/main`), na ordem do backlog: as sete `approved` da descoberta e as
três `proposed` sem dependência (`web-push-notifications`, `kit-updates`, `board-activity-log`). Fora do cálculo:
`cycle-runs` (`in-progress`),
`cycle-schedule` (depende da `cycle-runs`), `deferred` e `superseded`.

| Lote | Specs | O que cada uma toca (`contends_on`) | Por que não colidem |
|------|-------|-------------------------------------|---------------------|
| 1 | `board-e2e-flow`, `run-heartbeat-lease`, `webhook-delivery-dedup` | `.github/workflows/ci.yml` · `orchestrator.ts`, `kanban-contract/src/run.ts`, `runner/runs/[runId]/heartbeat/route.ts` · `github/webhook/route.ts` | Conjuntos disjuntos |
| 2 | `protected-branch-guard`, `runner-service`, `run-session-log` | `apps/runner/src/session.ts` · `apps/runner/src/cli.ts`, `sdk/src/types/notification/notification.ts` · `kanban-contract/src/runner.ts`, `apps/runner/src/run-job.ts`, `CardDetailClient.tsx` | Conjuntos disjuntos |
| 3 | `runner-sandbox`, `web-push-notifications`, `kit-updates` | `apps/runner/src/session.ts`, `kanban-contract/src/boardConfig.ts` · `apps/api/(shared)/lib/board-notifications.ts`, `apps/app/shared/lib/browserNotifications.ts` · `kit/apply.mjs` | Conjuntos disjuntos |
| 4 | `board-activity-log` | `kanban-contract/src/cardEvent.ts` | Sobra do teto |

Fora do lote 1, nominalmente:

- `protected-branch-guard`, `runner-service` e `run-session-log` não colidem com o lote 1; ficaram fora só pelo
  teto de 3.
- `runner-sandbox` não entra no lote 2 porque divide `apps/runner/src/session.ts` com a `protected-branch-guard`.
- `web-push-notifications`, `kit-updates` e `board-activity-log` estão `proposed`: sem aprovação, não rodam,
  qualquer que seja o lote.

Nota de processo: só um workspace roda a auditoria (`--audit-only`); os demais usam `--no-audit`. Sem isso, o
`BACKLOG.md` é reescrito por mais de um agente ao mesmo tempo.

Ressalva: `contends_on` disjunto reduz conflito, não elimina. No lote 1, `run-heartbeat-lease` e
`board-e2e-flow` mexem as duas no ciclo de vida do `run` (uma no código, outra no teste que o percorre); no lote 2,
`runner-service` e `run-session-log` mexem no runner por arquivos diferentes; `runner-service` e
`web-push-notifications` passam pelas notificações por camadas diferentes. A PR #18 e a PR #17 declaravam arquivos
em comum, rodaram em paralelo, e a resolução do merge descartou um item do corte da #17 sem ninguém registrar a
decisão (A25).

## Pré-condições de infra

Conferidas no `docs/PRE-PRODUCTION.md` em 2026-11-29 (o arquivo registra o que foi feito; o ambiente de produção não
foi lido):

- `firestore.indexes.json` e `firestore.rules` publicados (item 2, marcados).
- GitHub App: a permissão `Pull requests: Read and write` e a assinatura dos eventos `Pull request`,
  `Pull request review`, `Issue comment` e `Check suite` seguem desmarcadas (item 5), assim como o teste de ponta a
  ponta até Aguardando PR.
- `CREDENTIALS_ENCRYPTION_KEY`: o guia existe; o arquivo não diz se foi definida.
- Repositórios importados precisam da §2.1 da regra do modo board (decisões dentro do ciclo); sem ela, a API recusa
  o `ask` e a spec sai do ciclo.
- Depois do deploy da `backlog-approval`, cada board precisa de uma sincronização antes de aprovar pelo painel:
  cards antigos chegam sem `blockers` até o primeiro sync.

## Dependências

Conferidas em 2026-12-01 com `git cat-file -e origin/main:docs/features/<slug>/spec.md`.

| spec | `depends_on` | situação |
|------|--------------|----------|
| `cycle-runs` | `orchestrator`, `agent-contract`, `pr-flow` | satisfeito; `in-progress` (fatia 2) |
| `cycle-schedule` | `cycle-runs`, `execution-credentials` | espera a `cycle-runs` |
| `flow-metrics` | `board-activity-log` | espera; `deferred` |
| as sete `approved` da descoberta, `web-push-notifications`, `kit-updates`, `board-activity-log` | — | satisfeito |
| `clickup-import` | `card-backlog` | satisfeito; `deferred` |
| `github-actions-runner` | `orchestrator`, `agent-contract` | satisfeito; `deferred` |

As seis specs arquivadas nesta rodada só existem em `docs/features/` nesta branch; em `origin/main` elas ainda estão
em `specs/features/` até o merge. Nenhuma spec viva depende delas.

## Deriva

### Rodada de 2026-12-01

| spec | especificado | implementado | leitura |
|------|--------------|--------------|---------|
| `melhora-na-etapa-de-testes` | 1 tentativa extra por padrão | `DEFAULT_MAX_STAGE_RETRIES = 2` (`boardConfig.ts:9`) | Mudança posterior e deliberada da PR #28 (`875d933`); registrada na nota de entrega, sem ação |
| `fluxo-de-criacao-de-pr` | "Resolver conflitos" só por clique | A PR #28 acrescentou a resolução automática, uma vez, quando a PR entra em conflito (`boardConfig.ts:59`) | Capacidade extra fora do corte; aceitável |
| `cloud-routines-runner` | Tarefa agendada com o connector MCP `kanban` | A sessão fala com o board por HTTP, com o token de execução no texto de disparo, que leva também `apiUrl`, `runToken`, `command`, `baseBranch`, `effort` e `cycleId` | Decidido pelo usuário na pergunta P1 do plano; spec atualizada na nota de entrega |
| `melhorar-a-organizacao-de-status` | "Não prontas" agrupada por status | Agrupada por motivo (`notReadyGroups.ts:4-11`) | Aceito pelo usuário em 2026-12-01; corte reescrito (A25) |
| `spec-discovery`, `design-overhaul` | — | — | Sem deriva no corte |

### Rodada de 2026-11-29

| spec | especificado | implementado | leitura |
|------|--------------|--------------|---------|
| `backlog-approval` | "Status de entregue (padrão `done`)" no bloco `backlog` | `doneStatus`, ao lado do `deliveredStatus` da outra spec, os dois com padrão `done` (`boardConfig.ts:118-119`) | Implementação desviou: a nota do `STATE.md` da `melhorar-a-organizacao-de-status` pedia reaproveitar o campo (A24) |
| `melhorar-a-organizacao-de-status` | "Não prontas" agrupada por status, na ordem do ciclo de vida | Agrupada por motivo de bloqueio, pela `backlog-approval` | Implementação desviou no merge `14ddce0`; decisão com o usuário (A25) |
| `melhorar-a-organizacao-de-status` | Escolha de modo no `localStorage` | Cookie `x-board-view` lido no servidor (`boardViewMode.ts:1`) | Pergunta da spec resolvida no `/analyze`; mesmo efeito, sem piscar no primeiro paint |

### Rodada noturna

Detalhe na "Nota de andamento" de cada spec e nas "Perguntas em aberto" de cada `analyze/plan.md`.

| spec | especificado | implementado | leitura |
|------|--------------|--------------|---------|
| `spec-authoring` | Anexos como dados do card | Ferramenta `get_attachment`; imagem, PDF ou texto até 3 MB; slug gerado pela API | Spec imprecisa |
| `spec-authoring` | Perguntas da escrita no bloco do card | `needs_rework` na etapa `spec` deixa o card `failed` | Decisão de implementação, coerente com "Rodar de novo" |
| `app-cleanup` | Guard de sessão deixa de ler `x-role` | Guard novo `session.ts` (`requireSessionApi`); `common-panel.ts` saiu | Spec imprecisa; `contends_on` corrigido |
| `pr-flow` | `/mediate` a cada comentário | Com limite por hora | Implementação acrescentou limite; aceitável |
| `pr-flow` | Linha do tempo traduzida | Textos em pt-br gravados pela API (decisão 5 do plano) | Implementação desviou, com motivo registrado no `review.md` |
| `execution-credentials` | `run` registra a credencial usada | Registra `triggeredBy`, tipo de executor e `runnerId`; o id da credencial da nuvem fica para o adapter | Spec imprecisa |
| `execution-credentials` | Sem nenhuma credencial, recusa | `no_runner` quando a etapa aceita runner local, `no_credential` quando não aceita | Implementação refinou o texto; melhor que o especificado |
| `cloud-routines-runner` | Pergunta aberta recomendava uma tarefa única por repositório | `execution-credentials` gravou uma credencial por etapa | Recomendação da spec atualizada para "por etapa" |
| `cycle-runs` | Selo do ciclo nos cards do ciclo | Selo só aparece quando a etapa do card dispara | Implementação desviou (A16) |
| `cycle-runs` | Ciclo para na falha | Com duas specs, o próximo ciclo da fila começa antes de a spec viva terminar | Decisão Q6 do plano; com o usuário |

### Fase 1

Cada spec arquivada ganhou uma seção "Nota de entrega" com o detalhe. Resumo:

| spec | especificado | implementado | leitura |
|------|--------------|--------------|---------|
| `github-app-integration` | Webhook registra o evento e invalida o cache | Só log; cache de permissão em memória do processo | Implementação desviou (A7) |
| `github-sign-in` | Provedor em `packages/auth` | Em `apps/app/shared/lib/githubSignInApi.ts`; contrato ganhou `identity.ts` | Spec imprecisa |
| `board-import` | Lê o `board.yml` da branch base; contrato sem impacto | Lê do branch padrão; parse, issues e diff no contrato; um board por repositório | Spec imprecisa |
| `board-members` | Só o dono dispara no MVP | `operator` já dispara (`roles.ts:47`) | Implementação desviou (A8) |
| `card-backlog` | Mover sem disparo; card com selo e branch | Soltar numa etapa dispara; Tarefas sem selo nem branch | O primeiro é esperado com o orquestrador; o segundo é corte silencioso (A9) |
| `theme-toggle` | Botão no cabeçalho do board | Na Navbar do painel | Spec imprecisa; a `app-cleanup` cria o cabeçalho |
| `card-timeline` | Coleção `events` | Coleção de topo `cardEvent`, `pendingAsk` no card, edição de comentário | Spec imprecisa |
| `orchestrator` | WIP no `board.yml`; fila com cron ou Cloud Functions | `board.stageSettings`; `tick` nas leituras | Pergunta em aberto resolvida no `/analyze` |
| `agent-contract` | Token do orquestrador, revogado no fim | Token do claim do runner; aceito até o prazo, só repete `complete_stage` | Mesmo efeito; código morto (A10) |
| `local-runner` | `packages/runner` com Agent SDK | `apps/runner` com `claude -p` | Implementação desviou; docs ainda dizem Agent SDK (A11) |

## Achados e pendências

Reconferidos um a um em 2026-11-29. Em 2026-12-01 foram reconferidos no código A11, A16, A18, A22, A23 e A24,
que seguem abertos; os que mudaram trazem a data.

- **A1 — resolvido.** O login por e-mail e senha ficou só no emulador; seed, E2E e `/test` seguem funcionando.
- **A2 — CI vermelho nos PRs do Dependabot.** Em 2026-11-29: #3 (grupo de desenvolvimento), #4 (TypeScript
  7.0.2) e #6 (jsdom 31.0.1) seguem abertos com job falhando; #7 foi fechado em 2026-11-27; #13 (grupo de produção,
  18 pacotes) abriu depois e está verde. Causa das falhas não medida. Sem dono.
- **A3 — `fork-cleanup` não tem `STATE.md`.** Entregue fora do pipeline, por decisão registrada na spec.
- **A4 — Credenciais de produção.** GitHub App e OAuth App no Firebase seguem no `docs/PRE-PRODUCTION.md`; os
  sinais de pronto contra repositório real continuam sem medida.
- **A5 — resolvido.** O parser `yaml` entrou como dependência de `@repo/kanban-contract`.
- **A6 — resolvido.** O `focusNotObscured.spec.ts` saiu com a `app-cleanup` e está fora de `apps/e2e/tests/` em
  `main` desde a PR #12.
- **A7 — Cache de permissão em memória.** `github-permission-cache.ts:3` (`PERMISSION_TTL_MS = 300_000`) e `:54`. Em serverless, o webhook `member` só
  invalida a instância que o recebeu; as outras esperam o TTL de 5 minutos. Aceitável no MVP.
- **A8 — resolvido.** A `execution-credentials` está arquivada em `main`; `operator` dispara (`roles.ts:48`), como
  o roadmap põe na fase 2.
- **A9 — Cards de Tarefas sem selo nem branch.** `BoardCardItem.tsx`. Pequeno; sem dono. Ver também A16.
- **A10 — Código morto.** `issueRunToken` (`apps/api/(shared)/lib/agent-contract/run-token.ts:51`) e
  `runRepository.setToken` (`run.repository.ts:173`) só aparecem em testes; `isEmptyStagesDiff`
  (`packages/kanban-contract/src/boardConfigDiff.ts:43`) também. Herdados do core: `reloadCurrentUser`
  (`packages/auth/client.ts:208`) e `apps/app/shared/hooks/useHealthCheck.ts`, sem chamador. Somam-se as props
  `canRevoke` e `canGenerate` de `RunnerList` e `RunnerRegistrationPanel`, que a `app-cleanup` deixou sem função: o
  único chamador passa as duas sempre verdadeiras (`BoardCredentialsClient.tsx:154`, `:161`).
- **A11 — Doc diverge do código.** `docs/board/DECISIONS.md:139`, `docs/board/README.md:37` e a tabela da fase 1
  do `ROADMAP.md` (linha 65) ainda dizem que o runner usa o Agent SDK; o código chama `claude -p` (`apps/runner/src/session.ts`).
- **A12 — `STATE.md` desatualizados.** As dez features da fase 1 mostram `review: in-progress`, mas os commits
  estão em `main` desde a PR #8. O ajuste da etapa é do pipeline.
- **A13 — G2 não medido.** Em 2026-11-29, `backlog-approval` e `melhorar-a-organizacao-de-status` rodaram com o
  card do board em modo board e chegaram a PR mergeada. O G2 pede três features de Análise a Concluído no board sem
  ninguém destravar etapa; falta uma terceira e a conferência, no board de produção, de que os cards chegaram a
  Concluído sem intervenção. Não medido nesta rodada: ler o Firestore de produção gasta a cota que acabou no mesmo
  dia (ver `firestore-read-budget`).
- **A14 — resolvido.** A PR #12 foi mergeada em 2026-11-27 (`7b119a6`), com o nome de branch fora do padrão
  aceito pelo usuário naquela noite.
- **A15 — Infra pendente das specs da noite.** Em 2026-11-29, pelo `docs/PRE-PRODUCTION.md`: índices e rules
  publicados (item 2); permissão de pull requests, os quatro eventos do GitHub App e o teste até Aguardando PR seguem
  desmarcados (item 5); o arquivo não registra se `CREDENTIALS_ENCRYPTION_KEY` foi definida.
- **A16 — Card pendente de ciclo sem selo.** `BoardCardItem.tsx:88` só mostra o selo quando `card.cycleId` existe,
  e o `cycleId` entra no card quando a etapa dispara. Com `concurrency: 1`, a segunda spec fica em Tarefas sem
  indicação, e ninguém mediu o que o ciclo faz se a pessoa arrastar esse card para fora. 🟡 do `/test` da
  `cycle-runs`.
- **A17 — Contraste do ponto de checks no escuro.** O ponto verde de CI passando mede 2,82:1 no tema escuro. 🟢
  aceito no `/test` da `pr-flow`, sem correção.
- **A18 — `DELETE` de credencial exige `trigger`.** `credentials/scheduled-tasks/[stageKey]/route.ts:68`. Quem
  cadastrou como `operator` e virou `viewer` vê a própria linha e não consegue apagar o segredo. Decisão de produto,
  com o usuário.
- **A19 — Ajustes de produto da `spec-authoring` não feitos.** O assistente de criação do quadro não mostra
  Rascunhos, clicar fora do diálogo Nova spec descarta o texto e arquivos pequenos aparecem como "1 kB". O
  `review.md` deixou para decisão de produto.
- **A20 — Pendências 🔒 que só um ambiente real mede.** PDF lido pelo modelo via MCP (`spec-authoring`); PR real
  com autor `[bot]`, 403 e 422 do GitHub e entrega real dos eventos (`pr-flow`); oferta do Chrome para salvar o
  token (`execution-credentials`); tick no `deadline` com runner real (`cycle-runs`).
- **A21 — Atividade do ciclo com crases literais.** `CycleActivity` mostra a primeira linha do markdown como texto
  ("Executor de teste: \`/develop dark-theme\` iniciado…"). 🟢 do `/test` da `cycle-runs`. Em 2026-11-29,
  `activityHeadline` (`CycleActivity.tsx:19-25`) só tira as marcas de título; as crases continuam.
- **A22 — Plural "1 specs" em "Não prontas".** `packages/internationalization/translations/apps/app/pages/common/boards.ts:178`
  tem só `"{count} specs"`. 🟢 do `/test` da `backlog-approval`, sem correção. Sem dono.
- **A23 — Linha do erro de YAML uma acima.** `lineOf` (`packages/kanban-contract/src/specFrontmatter.ts:59`) conta a
  partir de um ponto que deixa a linha mostrada uma depois da linha quebrada ("linha 5" para o erro da linha 4).
  🟢 do `/test` da `backlog-approval`. Sem dono.
- **A24 — `doneStatus` e `deliveredStatus` duplicados.** `packages/kanban-contract/src/boardConfig.ts:132-133`, os
  dois com padrão `done`. `doneStatus` decide se a dependência foi entregue e o grupo "Entregues" de "Não prontas"
  (`backlogApproval.ts:41`, `notReadyGroups.ts:18`); `deliveredStatus` decide quem vai para Concluído
  (`card-sync.ts:511`). Repositório que configure só um vê as duas regras discordarem. Com os padrões, o grupo
  "Entregues" quase nunca aparece, porque o sync já leva a spec entregue para Concluído. **Decidido em 2026-12-01:**
  fica `deliveredStatus`, com `doneStatus` aceito como sinônimo por um tempo. Falta a tarefa direta que junta os
  dois no contrato; sem dono.
- **A25 — resolvido em 2026-12-01.** O usuário aceitou o agrupamento por motivo; a spec foi corrigida e arquivada.
  Registro original: **merge descartou o agrupamento por status da `melhorar-a-organizacao-de-status`.** O merge `14ddce0`
  trocou `groupNotReadyByStatus` (PR #17) pelo agrupamento por motivo da `backlog-approval`. A spec da #17 não pode
  ser arquivada até a decisão: aceitar o agrupamento por motivo e corrigir a spec, ou restaurar o agrupamento por
  status. Com o usuário.
- **A26 — `contends_on` da `firestore-read-budget` incompleto.** O corte sobe a revisão do board em toda escrita de
  card, em `post_update` e em `attach_artifact`, e muda a rota `boards/[id]/cards`; o `contends_on` só declara
  `runner-guard.ts`, `runner.repository.ts` e `QueryProvider.tsx`. **Fechado em 2026-11-29 pela entrega:** a spec
  foi arquivada e sai do cálculo de lotes. A entrega mexeu em 69 arquivos de `apps/` e `packages/` fora dos testes,
  entre eles os repositórios de card, evento, run, ciclo, board, sessão, membro e usuário, os guards de sessão,
  runner e agente, o orquestrador e a rota de cards. A colisão prevista com a `spec-discovery` em
  `apps/api/(shared)/lib/agent-contract/agent-tools.ts` não aconteceu: o arquivo ficou intacto (a revisão sobe em
  `card-event.repository.ts`). Quem rodar em paralelo com a branch `feat/firestore-read-budget` antes do merge dela
  deve contar com conflito em qualquer repositório de `apps/api/(shared)/repositories/`.
- **A27 — `ROADMAP.md` não lista as specs novas da fase 2.** A tabela da fase 2 de `docs/board/ROADMAP.md` não cita
  `backlog-approval`, `melhorar-a-organizacao-de-status` nem `firestore-read-budget`. Doc, pequeno.
- **A28 — resolvido em 2026-12-01.** O usuário corrigiu os dois links. Registro original: **links quebrados pelo
  arquivamento de 2026-12-01, fora do escopo da auditoria.** `CLAUDE.md:180` aponta
  para `specs/features/design-overhaul.md` e `docs/features/spec-discovery/analyze/plan.md:3` para
  `specs/features/spec-discovery.md`. Os alvos novos são `docs/features/design-overhaul/spec.md` e `../../spec.md`. A
  auditoria só escreve em `specs/` e no `spec.md` arquivado, então os dois ficaram como tarefa direta. Menções em
  crase nos `review.md` antigos são histórico e ficam como estão.
- **A29 — resolvido em 2026-12-01.** A branch recebeu a `main` e a spec foi arquivada. Registro original:
  **`cloud-routines-runner` entregue em `main` e não arquivada.** A PR #29 (`9053558`) mergeou o corte inteiro
  e a versão `in-progress` da spec, mas esta branch parou em `3915bac`. Arquivar aqui criaria conflito de
  modificação contra remoção no merge. Recomendação: `git merge --ff-only origin/main` e `/spec --sync
  cloud-routines-runner`. O `/test` deixou 🔒 o disparo real na Anthropic, sem credencial.
- **A30 — Pré-condição de infra nova.** A `fluxo-de-criacao-de-pr` pede GitHub App com `Contents: Read and write`;
  sem ela, merge e atualização respondem `GITHUB_APP_PERMISSION_MISSING`. Somada à tarefa direta do GitHub App (A15).

## Entregues

### Rodada de 2026-12-01, auditoria completa

As seis foram arquivadas com `git mv` pela auditoria completa, porque nenhuma rodou o fechamento na branch. O
detalhe de cada item do corte está na "Nota de entrega" de cada spec.

| spec | PR · merge | arquivo | corte | `/test` | deriva |
|------|------------|---------|-------|---------|--------|
| `melhorar-a-organizacao-de-status` | #17 · `1bc952b`, 2026-11-29 | [`spec.md`](../../docs/features/melhorar-a-organizacao-de-status/spec.md) | 14 de 14, agrupamento reescrito | 781 app, 1205 api, 250 contrato, 145 emulador; 🔒 viewer e segundo board | "Não prontas" por motivo (aceita) |
| `design-overhaul` | #19 · `b5b328d`, 2026-11-29 | [`spec.md`](../../docs/features/design-overhaul/spec.md) | 13 de 13 | 20 ✅, 5 defeitos corrigidos; `pnpm e2e` 20/20 | nenhuma |
| `melhora-na-etapa-de-testes` | #24 · `8fd5370`, 2026-11-30 | [`spec.md`](../../docs/features/melhora-na-etapa-de-testes/spec.md) | 13 de 13 | 15 de 17; 🔒 Ctrl+C no `stack:run`, PIDs mortos, saída após 3 tentativas | padrão de tentativas 2 (PR #28) |
| `fluxo-de-criacao-de-pr` | #25 · `1d9a0c2`, 2026-11-30 | [`spec.md`](../../docs/features/fluxo-de-criacao-de-pr/spec.md) | 13 de 13 | app 847, api 1429, contrato 319; 🔒 GitHub App real, webhook `closed`, conflito ponta a ponta, duas abas | resolução automática (PR #28) |
| `spec-discovery` | #27 · `254ec9e`, 2026-11-30 | [`spec.md`](../../docs/features/spec-discovery/spec.md) | 6 de 6 | aprovado na 2.ª rodada; 🔒 `claude` real, `WebSearch`, canvas | nenhuma |
| `cloud-routines-runner` | #29 · `9053558`, 2026-12-01 | [`spec.md`](../../docs/features/cloud-routines-runner/spec.md) | 5 de 5 | app 1044, api 1711, contrato 381; 🔒 disparo real na Anthropic | HTTP no lugar do MCP (P1) |

### `firestore-read-budget` — 2026-11-29

- **Como:** `/cycle` sem perguntas na branch `feat/firestore-read-budget`. Fechada pelo `/spec --sync
  firestore-read-budget` no working tree, antes de o plano de 19 commits do `/review` ser executado (o `review`
  segue `in-progress` no `STATE.md` só por isso). Arquivada com `mv` simples, porque a spec nunca foi rastreada pelo
  git, em [`docs/features/firestore-read-budget/spec.md`](../../docs/features/firestore-read-budget/spec.md). Até o
  merge, nada disso está em `main`.
- **Corte, 11 de 11:** revisão e `activeRunCount` no board (`repositories/board-revision.ts:25-35`), com
  `appendAgentEvent` gravando `updatedAt` em todo evento (`card-event.repository.ts:163-177`) e sem subir no
  heartbeat (`runner.repository.ts:374`); resposta sem mudança (`cards/route.ts:35-37`, `cards/[slug]/route.ts:18-22`);
  só os alterados com `removedSlugs` (`card.repository.ts:113-140`, `mergeCardChanges.ts:12-19`,
  `firestore.indexes.json:22-26`); `tick` só com run ativa (`orchestrator.ts:492-496`); cache de 60 s do guard
  (`lib/guard-cache.ts:9`, `:62-80`, invalidado nos repositórios de membro, sessão e usuário); runner 30 s/120 s,
  heartbeat 30 s, janela de online 180 s (`kanban-contract/src/runner.ts:11-22`, `apps/runner/src/poll.ts:14-38`,
  `supervisor.ts:38`) e token validado na transação (`runner.repository.ts:284-300`); tela a 15 s com pausa por
  foco, aba e ociosidade (`apps/app/shared/lib/activityFocus.ts`, `QueryProvider.tsx:41`); 503
  `FIRESTORE_QUOTA_EXCEEDED` (`infra/firestore-errors.ts:3-16`, `lib/firestore-quota.ts:6-17`); página
  `/{locale}/unavailable` com redirecionamento pelo SDK e pelo layout (`ServiceUnavailableRedirect.tsx:28-32`,
  `apps/app/lib/server/authSession.ts:27`, `:49`, `proxy.ts:97`); outros 5xx sem redirecionar; log do runner
  (`apps/runner/src/poll.ts:46`).
- **`/test`:** 20 critérios sem defeito de produção; `pnpm turbo run lint typecheck test` 27 de 27 tarefas (api
  1312, app 824); emulador 150 de 150 em portas próprias; F1 a F9 no navegador. 🔒 o `RESOURCE_EXHAUSTED` real do
  Firestore, que o emulador não produz.
- **Deriva:** espera do claim de 2 para 4 min e janela de online em 180 s (D6), que a spec não previa; retorno da
  cota pela meia-noite de `America/Los_Angeles`, não 08:00 UTC fixo (D9). O plano também corrigiu afirmações
  factuais da spec (horário fixo, `refetchIntervalInBackground` em `useListRunners.tsx`, janela do claim). Fora por
  decisão do plano: MCP e `/auth/me` (D17) e resposta sem mudança na lista de ciclos (D18). A26 fechado.
- **Infra:** publicar o índice composto `card` (`boardId`, `updatedAt`) em produção (`docs/PRE-PRODUCTION.md`).

### `backlog-approval` — 2026-11-29

- **Como:** pipeline completo em modo board na branch `feat/backlog-approval`, PR #18, merge `1044ed8` em `main`
  em 2026-11-29. Arquivada pela auditoria completa de 2026-11-29 (o fechamento na branch não rodou) em
  [`docs/features/backlog-approval/spec.md`](../../docs/features/backlog-approval/spec.md).
- **Corte, 8 de 8:** card para toda spec do índice, inclusive frontmatter quebrado (`card-sync.ts:88-101`);
  bloqueios (`backlogApproval.ts:5-18`, `:39-61`); botão Aprovar (`BacklogApproveButton.tsx`); aprovação no card
  com sha e card no fim de Tarefas (`backlog-approval.ts:26`, `spec/approve/route.ts:32`); oito `error.code` com 409
  (`backlog-approval.ts:11-20`); aprovação preservada no sync (`card-sync.ts:362-368`); `get_card` com
  `specApproval` (`agent-card-view.ts:127`) e `/analyze` (`.claude/commands/analyze.md:25`,
  `kit/commands/analyze.md:13`); arquivos fora do board em `board.backlogSync` (`cards/sync/route.ts:36`,
  `board.repository.ts:132`).
- **`/test`:** segunda passada com emuladores e `agent-browser` em light, dark e 375 px, aprovada; seis dos oito
  `error.code` vistos ao vivo; 🔒 aprovação concorrente com o sync e `/analyze` real em modo board.
- **Deriva e pendências:** A22, A23, A24 e A25.

### Rodada noturna, fechamento na branch — 2026-11-27

`spec-authoring`, `app-cleanup`, `pr-flow` e `execution-credentials`, arquivadas pelo `/spec --sync <slug>` na
branch `guilhermebittelbrunn/chore-overnight-cycle-specs` (PR #12, CI verde em `26eaf1f`, aguardando merge). Até
o merge, nenhuma delas está em `main` e o `depends_on` de quem depende delas continua sem satisfazer. A `cycle-runs`
passou pelo mesmo fechamento e não foi arquivada: entregou a fatia 1 de 2.

Pré-condições conferidas nas cinco: `docs/features/<slug>/STATE.md` com `spec: <id>` (linha 5) e `analyze`,
`develop`, `review` e `test` em `done`; nenhum `docs/features/<slug>/spec.md` existia antes do movimento.

#### `spec-authoring`

- **Corte, 8 de 8:** faixa `drafts` (`packages/kanban-contract/src/boardLanes.ts:3`); `POST boards/[id]/drafts`
  (`drafts/route.ts:28`) e `POST boards/[id]/attachments` (`attachments/route.ts:15`); `get_attachment`
  (`agentContract.ts:101`); `draftStatus` com `waiting` para `pendingAsk` (`specAuthoring.ts:88`); rascunho no card
  (`SpecDraftDetail.tsx:101`); `specDraftPath` (`specAuthoring.ts:61`) e commit por rodada
  (`kit/commands/spec.md:18`); aprovar com `checkDraftApprovable` (`apps/api/(shared)/lib/spec-draft.ts:288`,
  `spec/approve/route.ts:32`); descartar (`spec/discard/route.ts:17`); `specAuthoringConfigSchema`
  (`boardConfig.ts:31`, `:121`).
- **`/test`:** 18 ✅, 1 🔒 (PDF lido pelo modelo via MCP, só com runner real).
- **Deriva:** slug gerado pela API; anexos pela ferramenta `get_attachment`, não embutidos no card (spec
  imprecisa); `needs_rework` na escrita deixa o card `failed`; aprovação fica no card (`specApproval`), sem gravar
  `status: approved` no arquivo. A19 segue aberto.

#### `app-cleanup`

- **Corte, 8 de 8:** `(authenticated)/(common)/(pages)/` só com `account` e `boards`; pós-login para `/boards`
  (`postLoginNavigation.ts:89`); `(common)/layout.tsx:35` só com `Navbar`; menu com Perfil e Preferências
  (`(common)/paths.ts:79-86`); `apps/api/app/(guards)/` só com `session.ts` (`requireSessionApi`, linha 23) e
  `board.ts`; `grep` por `isImpersonating`, `requireAdminApi` e `requireCommonPanelApi` vazio em `apps/` e
  `packages/`, e `x-role` só em `apps/api/__tests__/sessionGuard.test.ts:93`; rotas da API sem `entities`,
  `notifications` e `users`; landing em `apps/app/app/[locale]/(landing)/page.tsx:22`, `:71-91` com os vídeos em
  `apps/app/public/landing/`; `apps/e2e/tests/` sem `focusNotObscured`; referência viva `boardMember` no
  `CLAUDE.md:85`.
- **`/test`:** 20 critérios, 19 ✅ e 1 ✅ com ressalva (WebM baixado com `prefers-reduced-motion`, 🟡);
  `pnpm e2e` 20/20.
- **Deriva:** `session.ts` no lugar do `common-panel.ts` (spec imprecisa); `docs/AUTH-PANEL.md` virou página curta.
  Props sem função continuam em A10.

#### `pr-flow`

- **Corte, 4 de 4:** etapa marcada com `pullRequest` (`boardConfig.ts:61`) e `openPullRequestOnEntry`
  (`orchestrator.ts:167`), PR em rascunho com recaída (`pull-request-open.ts:94-123`); `onPullRequestComment` com
  limite por hora (`orchestrator.ts:228`, `:235`); webhook de review, comentário e checks
  (`pull-request-webhook.ts:27-29`, `:212-216`) e bloco no card (`CardPullRequest.tsx:119`, `:150`);
  `settlePullRequest` (`orchestrator.ts:197`) a partir do `closed` com `merged` (`pull-request-webhook.ts:71-77`).
- **`/test`:** aprovado na rodada 2; 🔒 PR com autor `[bot]`, 403 e 422 do GitHub e entrega real dos eventos.
- **Deriva:** `/mediate` com limite por hora; textos da linha do tempo da PR gravados em pt-br pela API. A17 segue
  aceito.

#### `execution-credentials`

- **Corte, 5 de 5:** tipos de credencial (`packages/kanban-contract/src/credential.ts:10`); AES-256-GCM
  (`secret-box.ts:3`) com `CREDENTIALS_ENCRYPTION_KEY` (`credentials-key.ts:40`) e só `tokenLast4` no app
  (`credential.mapper.ts:27`); `GET credentials` (`credentials/route.ts:9`) e `PUT`/`DELETE` por etapa
  (`scheduled-tasks/[stageKey]/route.ts:18`, `:68`), tela `BoardCredentialsClient.tsx`; `chooseStageExecutor`
  (`credential.ts:66`), `RUN_NO_CREDENTIAL_FOR_STAGE` (`cards/[slug]/runs/route.ts:36`) e `no_credential`
  (`run.ts:21`); `operator` dispara (`roles.ts:48`); `triggeredBy` no run (`run.ts:71`).
- **`/test`:** 17 de 17; 🔒 a oferta do Chrome para salvar o token.
- **Deriva:** o run não grava o id da credencial da nuvem (spec imprecisa, fica com a `cloud-routines-runner`);
  recusa em `no_runner` ou `no_credential` conforme a etapa; cadastro da etapa `spec` foi para a
  `cloud-routines-runner`. A18 segue com o usuário.

#### `cycle-runs`, não arquivada

- **Fatia 1: 6 de 9 itens completos, 2 parciais (tela do ciclo sem infra; parar sem pausar), 1 ausente ("Mudar"):** opções e fila (`packages/kanban-contract/src/cycle.ts:8-13`, `:34-50`, `:169`);
  `--cycle` no runner (`apps/runner/src/session.ts:24`) e `AGENT_ASK_IN_CYCLE`
  (`apps/api/(shared)/lib/agent-contract/agent-tools.ts:132`); `decisions` (`agentContract.ts:80`); aprovação do
  plano pulada no ciclo (`cardState.ts:32`); tela do ciclo e parar (`CycleDetailClient.tsx`,
  `cycles/[cycleId]/stop/route.ts`, `StopCycleDialog.tsx`).
- **Ausente, fatia 2:** pausar e retomar (`CYCLE_STATUSES` é `queued`, `running`, `finished`, `stopped`), "Mudar"
  e "Concordo", pendências de infra na tela e aviso de `depends_on`.
- **`/test`:** 17 de 18, 🟡 do selo no card pendente (A16). Fica `in-progress`, com a nota atualizada na spec.

### Fase 1 — 2026-11-27

`github-app-integration`, `github-sign-in`, `board-import`, `board-members`, `card-backlog`, `theme-toggle`,
`card-timeline`, `orchestrator`, `agent-contract` e `local-runner`.

- **Como:** `/cycle` noturno em 2026-11-25 e 2026-11-26, com `analyze`, `develop`, `review` e `test` em
  `docs/features/<slug>/`; commits na PR #8 (`guilhermebittelbrunn/chore-cycle-three-tasks`, merge `a19ece1` em
  2026-11-26). Specs arquivadas em `docs/features/<slug>/spec.md`.
- **Conferido:** corte de MVP item a item (tabela de "Entregas conferidas"); CI da PR #8 verde; `test` de cada
  feature com `pnpm e2e` 31/31 na última passada.
- **Deriva:** tabela "Deriva" acima e a "Nota de entrega" de cada spec.

### `fork-cleanup` — 2026-11-25

- **Como:** direto na PR #1 (`chore/bootstrap-agent-board`), sem as etapas do pipeline; spec arquivada em
  [`docs/features/fork-cleanup/spec.md`](../../docs/features/fork-cleanup/spec.md).
- **Conferido:** typecheck dos 12 workspaces, `pnpm check` e Vitest de todos os workspaces, verdes.
- **Deriva:** organizações e trilha de auditoria saíram, embora a spec as deixasse fora do corte; `entity` e
  upload passaram a ser escopados por pessoa (`userId`). O resto do boilerplate (admin, notificações, `entity`)
  sai na `app-cleanup`.

## Feito na criação do repositório (fora do backlog)

- `packages/kanban-contract`: schema do `board.yml`, papéis × permissão do GitHub, estados e transições do
  card, payloads das ferramentas dos agentes, com testes.
- `kit/` e a regra `.claude/rules/board-mode.md`, aplicados neste repositório e prontos para o
  next-boilerplate.
- Resíduos de CLI do core (`package.json`, `tsup.config.ts`, `.autorc`, `CHANGELOG.md`, `.firebaserc`) e
  remoto `upstream` apontando para o next-boilerplate.
