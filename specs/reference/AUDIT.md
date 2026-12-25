# Registro de auditoria do backlog

O `/spec --sync` registra aqui achados, gates, deriva e decisões estacionadas, no mesmo formato do core. A
fila, para decidir, fica no [`BACKLOG.md`](../BACKLOG.md).

## Última rodada

**2026-12-09**, `/spec --sync` completo disparado pelo agent-board (auditoria do backlog), na branch
`specs/backlog-audit-2026-12-10-au56PID6`, criada de `origin/main` em `498c2332` (merge da PR #73). A auditoria completa
anterior é de 2026-12-03, na `feat/ui-ux-polish`. Depois dela entraram em `main` as PRs #39 a #42, #44 a #66 e #68 a
#74. As que trouxeram spec própria e rodaram o fechamento na branch já chegaram arquivadas; nove features mergearam
sem o fechamento, e o `BACKLOG.md` ainda dizia "Estado de `main` depois da PR #38".

Verificadas as 13 specs que estavam em `specs/features/`. Resultado:

- Nove → `done` e arquivadas com `git mv`, cada uma com uma seção "Entrega": `melhorar-os-elementos-visuais-no` (PR #39),
  `preciso-que-voce-faca-melhorias` (PR #42, com ressalva), `board-dispatch-pause` (PR #45), `run-session-log` (PR #46),
  `melhorias-na-ui-1-melhorias` (PR #47), `runner-repo-deny-rules` (PR #52), `runner-corrigindo-pipiline-hoje-ja`
  (PR #53), `pr-checks-autofix` (PRs #35 e #53) e `runner-secret-scan` (PR #54).
- `cycle-schedule` segue `proposed`, agora com as duas dependências em `main`. Ganhou `contends_on` e teve uma âncora
  corrigida (ver "Deriva").
- `clickup-import` (`rejected`), `github-actions-runner` e `schedules-and-budgets` (`superseded`) ficam onde estão. As
  duas que as substituem existem: `cloud-routines-runner` arquivada, `cycle-schedule` viva.
- Tarefas diretas: 3, 22, 24 e 25 saíram da fila (ver "Tarefas diretas entregues"); 4, 7, 16 e 23 mudaram de texto; a
  27 é nova.
- Achados: A15, A16, A17, A47, A49, A54 e A56 reconferidos; A65 a A67 são novos.
- Links: os nove `analyze/plan.md` das specs movidas, o da `cycle-controls` e os links internos das specs movidas
  passaram a apontar para os caminhos novos. O link morto da `preciso-que-voce-faca-melhorias` para
  `adicionar-uma-barra-de-pesquisa.md`, quebrado desde 2026-12-03, foi corrigido no movimento. Também foram corrigidos
  links mortos deixados por fechamentos anteriores: dois na spec arquivada da `pr-merge-without-checks` e o link da spec
  de origem nos `analyze/plan.md` de `melhoras-gerais-em-ui-ux`, `stage-executor-choice`, `backlog-sync-audit`,
  `artifact-preview`, `discard-pr-copy` e `artifacts-by-stage`. Menções em texto corrido a `specs/features/<id>.md` em
  `review.md`, no plano da `pr-checks-autofix` e nos achados A49 e A56 são histórico e ficam como estão.
- A seção "Entregues" do `BACKLOG.md` passou de 51 para 60 linhas, e as 15 que diziam "sem PR ainda" ou só a branch
  ganharam o número da PR.

## Fechamento de `board-card-filters` (2026-12-20)

Fechada na branch `feat/board-card-filters` pelo `/test`. Spec arquivada em `docs/features/board-card-filters/spec.md`.

- Corte de MVP: barra de filtros nas duas visões, filtro na query string, contagem por coluna com botão de limpar e `filterCards` em `@repo/kanban-contract`. Os quatro itens estão no código.
- `/test`: 17 de 17 critérios aprovados; 2138 testes no app, 936 no contrato, 33 em i18n. O `pnpm test` da raiz parou no `test:emulator` porque outro Java ocupava a porta 8080; o `pnpm turbo run test` passou com 13 de 13 tarefas.
- 🔒: "Sua vez" por membro, sem board com mais de um membro para medir.
- Deriva: nenhuma.

## Rodada de 2026-12-09: PRs #39 a #74

PRs que mudaram o backlog desde 2026-12-03:

| PR | merge | o que entregou | efeito no backlog |
|----|-------|----------------|-------------------|
| #39 | `932a2ff`, 2026-12-03 | `melhorar-os-elementos-visuais-no` | arquivada nesta rodada; fecha o A16 e o A56 |
| #40 | `4be2018`, 2026-12-03 | deploy só da branch `production`, runner com disco cheio | nenhum item de corte |
| #41 | `d06f758`, 2026-12-03 | `ui-ux-polish` e `runner-sandbox`, já arquivadas na branch | linha em "Entregues" ganha a PR |
| #42 | `2b39acf`, 2026-12-03 | `preciso-que-voce-faca-melhorias` | arquivada nesta rodada, com ressalva (A65, A66) |
| #45 | `5ad9885`, 2026-12-03 | `board-dispatch-pause` | arquivada nesta rodada; fecha o A49 |
| #46 | `42da309`, 2026-12-03 | `run-session-log` | arquivada nesta rodada |
| #47 | `2e5ae77`, 2026-12-03 | `melhorias-na-ui-1-melhorias` | arquivada nesta rodada |
| #49 | `2c271d4`, 2026-12-04 | `runner-parallel-slots`, já arquivada | sem mudança |
| #52 | `5ba32d3`, 2026-12-07 | `runner-repo-deny-rules` | arquivada nesta rodada; fecha o A37 |
| #53 | `643689c`, 2026-12-05 | `runner-corrigindo-pipiline-hoje-ja` | arquivada nesta rodada; completa a `pr-checks-autofix` e fecha o A54 |
| #54 | `d20d198`, 2026-12-07 | `runner-secret-scan` | arquivada nesta rodada |
| #57 a #62, #65, #66, #69, #71 a #74 | 2026-12-07 a 2026-12-09 | treze specs já arquivadas na própria branch | linhas em "Entregues" ganham a PR |

As PRs #44, #48 e #56 levaram `main` para `production`; #50, #51, #55, #63, #64, #68 e #70 mexeram só em
documentação, specs e regras. Nenhuma delas entrega item de corte.

Os nove `STATE.md` trazem `spec: <id>`. Oito têm `analyze`, `develop`, `review` e `test` em `done`; a
`preciso-que-voce-faca-melhorias` tem `test` em `blocked` (ver abaixo). Nenhuma das nove rodou o fechamento na branch.

Conferência no código de `498c2332`, item a item:

| spec | corte | evidência principal |
|------|-------|---------------------|
| `melhorar-os-elementos-visuais-no` | 10 de 10 | `turnActor.ts:6-11`, `TurnActorIcon.tsx:8-9` (`aria-hidden`), `CardTurnBadge.tsx:73-120`, `CycleProgressTable.tsx:71`, `SpecDraftDetail.tsx:179`, `cardCycleMark.ts:22-37`, `CycleBadge.tsx:20`, `:41-44` (link), `TriggerStageDialog.tsx:170-190`, `boards.ts:434-436`, `:614` |
| `preciso-que-voce-faca-melhorias` | 17 de 17, um refeito depois e um com texto novo fora da regra | `DetailModeSwitch.tsx:42-71`, `detailOpenPreference.ts:13-35`, `DetailOverlay.tsx:147-183`, `BoardDetailOverlayProvider.tsx:47-66`, `CardContentTabs.tsx:41-54`, `ActivityPanel.tsx:6-58`, `CycleDecisionTabs.tsx:41-50`, `DecidedProposalList.tsx:39-116`, `newSpecDraftStorage.ts:1`, `NewSpecDialog.tsx:110-136`, `InviteMemberForm.tsx:69-97`, `SectionMenuLayout.tsx:29-80`, `SettingsHelp.tsx:31-39` |
| `board-dispatch-pause` | 6 de 6 | `pause/route.ts:10` e `resume/route.ts:8` com `requireBoardApi("pauseDispatches")` (`roles.ts:52-53`), `orchestrator.ts:724-726`, `decide.ts:981-983`, `cardTurnStatus.ts:85-86`, `PauseDispatchesDialog.tsx:36-96`, `dispatch-pause.ts:39-75`, `BoardDispatchPauseBanner.tsx:18-57`, `board.repository.ts:102-105`, `:138-140` |
| `run-session-log` | 4 de 4 | `CardContentTabs.tsx:52-53`, `CardRuns.tsx:49-82`, `runs/route.ts:84-106`, `apps/runner/src/session-log.ts:93-151`, `run-job.ts:576-583`, `run-session.repository.ts:61`, `:90`, `sessionLog.ts:4-120` (contrato), `firestore.indexes.json:149-153`, `runs/[runId]/session/route.ts:20-38`, `apps/runner/src/secret-mask.ts:1-37` |
| `melhorias-na-ui-1-melhorias` | 25 de 25 | `BoardClient.tsx:280-296`, `BoardBreadcrumb.tsx:46`, `BoardSyncButton.tsx:50-56`, `useFillViewport.ts:7-17`, `Navbar.tsx:32-42`, `MobileNavMenu.tsx:41-80`, `NewSpecDialog.tsx:275-286`, `DetailOverlay.tsx:75-151`, `DetailHistoryAside.tsx:15-43`, `RequestPanel.tsx:30`, `columnColors.ts:5-49` (contrato), `stage-settings/route.ts:17-61`, `BoardSettingsClient.tsx:324-332`, `help/HelpClient.tsx:30-44`, `help.ts:8-53`, `ProfileDropdown.tsx:104-106` |
| `runner-repo-deny-rules` | 4 de 4 | `apps/runner/src/session.ts:166-178`, `:378-410`, `run-job.ts:352-379`; medição M1, M2 e M5 no `test/report.md` da feature |
| `runner-corrigindo-pipiline-hoje-ja` | 10 de 10 | `.claude/commands/fix-checks.md`, `kit/.claude/commands/fix-checks.md:28-86`, `agentContract.ts:105-119`, `:183-195`, `decide.ts:690-704`, `orchestrator.ts:156-171`, `github-rest-client.ts:565-574`, `pull-request-head-checks.ts:12-29`, `pull-request-webhook.ts:248-249`, `kit/apply.mjs:23`, `apps/runner/src/session.ts:44-49`, `.kanban/board.yml:61`, `kit/.kanban/board.yml:63`, `kit/README.md:118-130`, `CardDetailClient.tsx:469-483`, `CardPullRequest.tsx:600-601` |
| `pr-checks-autofix` | 6 de 6 (4 pela PR #35, 2 pela PR #53) | `boardConfig.ts:123`, `:235-240`, `pull-request-checks.ts:106-226`, `pullRequest.ts:415-450`, `agent-card-view.ts:311-335`, `kit/.claude/commands/fix-checks.md:63-75`, `kit/apply.mjs:23` |
| `runner-secret-scan` | 5 de 5 | `apps/runner/src/protected-branch-hook.ts:98-157`, `secret-scan.ts:198-202`, `:257-325`, `:495-536`, `boardConfig.ts:65-69`, `:252`, `runner-job.ts:48`, `run-job.ts:459-502`, `report.ts:79-85` |

Os caminhos do app ficam em `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/`, os do i18n em
`packages/internationalization/translations/apps/app/pages/common/`.

**`preciso-que-voce-faca-melhorias` arquivada com `test` em `blocked`.** A rodada 3 do `/test` não achou defeito alto e
deixou um 🟡 (campo de comentário abaixo da dobra a 1280x700, na página inteira) e dois 🟢 (foco e Esc; nome acessível
do menu). A PR #42 foi mergeada assim, e a PR #47 foi construída em cima dela. O corte está no código; o 🟡 não foi
remedido e, pela leitura, pode continuar, porque a coluna lateral do histórico da PR #47 vale só para o Modal e a
página inteira manteve `lg:max-h-[calc(100dvh-10rem)]` e `min-h-80` (`ActivityPanel.tsx:7`). O nome acessível existe
hoje (`MobileNavMenu.tsx:40`). O 🟡 virou a tarefa direta 27 (A65). O `STATE.md` da feature continua com `blocked`;
mudar a etapa é do pipeline.

**`pr-checks-autofix` como `done`, não `superseded`.** As notas do `STATE.md` e do plano da
`runner-corrigindo-pipiline-hoje-ja` previam marcar a `pr-checks-autofix` como `superseded`. A skill manda arquivar quando
todos os itens do corte estão implementados, e estão: quatro pela PR #35, dois pela PR #53. `superseded` deixaria em
`specs/` uma spec já entregue. A relação entre as duas ficou escrita na "Entrega" de cada uma.

Specs que ficam em `specs/`, sem entrega por tabela: nenhum `crons` em `apps/api/vercel.json` nem em
`apps/app/vercel.json`, nenhuma rota ou campo de agenda em `apps/api`, `apps/app` ou `packages/kanban-contract/src`
(`cycle-schedule`); nada de ClickUp nem de GitHub Actions como executor.

## Triagem de 2026-12-04: specs sem ação em "Não prontas"

Não é auditoria completa: o cabeçalho "Última rodada" segue o de 2026-12-03. O usuário apontou seis specs paradas em
"Não prontas", sem botão no board, e decidiu o destino de cada uma. Conferido no código de `main` em `94839a8`, na branch
`claude/upbeat-tu-3db7e1`.

Por que travavam: o board só dá ação a spec `proposed` (Aprovar) e a spec com o `readyStatus` (vira card em Tarefas).
`in-progress`, `deferred`, `rejected` e `superseded` caem em "Status fora do fluxo" (`status_blocked`,
`notReadyGroups.ts:29-30`), e spec com `depends_on` não entregue cai em "Dependências não entregues".

| spec | antes | depois | evidência |
|------|-------|--------|-----------|
| `cycle-runs` | `in-progress` | `done`, arquivada em `docs/features/cycle-runs/spec.md` | fatia 1 no código (seção "Entrega" da spec); fatia 2 ausente: `CYCLE_STATUSES` sem pausa (`cycle.ts:8-13`), `CycleDecisions.tsx` sem ação, `cycleCandidates.ts` sem `depends_on` |
| `cycle-controls` | não existia | `proposed` | a fatia 2 da `cycle-runs`, com a pergunta de `onFailure: stop` que estava em "Precisam de decisão" |
| `cycle-schedule` | `proposed`, presa pela `cycle-runs` | `proposed`, depende da `cycle-controls` | nenhuma agenda no código (`crons` ausente em `apps/*/vercel.json`) |
| `flow-metrics` | `deferred` | `proposed` | a dependência `board-activity-log` saiu na PR #37; nenhuma rota de números em `boards/[id]/` |
| `github-actions-runner` | `deferred` | `superseded` pela `cloud-routines-runner` | `board.yml` aceita `github-actions` (`boardConfig.ts:51`), mas nenhum executor usa o valor |
| `clickup-import` | `deferred` | `rejected`, por decisão do usuário | nenhum `clickup` em `apps/`, `packages/` ou `kit/` |
| `schedules-and-budgets` | `superseded` | sem mudança | a `cycle-schedule`, que a substitui, segue viva |

A triagem corrigiu os links para `specs/features/cycle-runs.md` em `runner-parallel-slots`, `schedules-and-budgets`,
`board-dispatch-pause`, `melhorar-os-elementos-visuais-no` (duas menções, que agora dizem que nenhuma spec cobre reordenar
ou tirar spec de um ciclo), `cycle-schedule`, no `analyze/plan.md` da própria feature, na spec da
`melhora-na-etapa-de-testes` e no `docs/board/ROADMAP.md`.

Visto de passagem: `main` recebeu as PRs #39, #40, #41, #42, #44, #45, #46, #47 e #49 depois da auditoria de
2026-12-03. Cinco specs `in-progress` dessas PRs (`board-dispatch-pause`, `melhorar-os-elementos-visuais-no`,
`melhorias-na-ui-1-melhorias`, `preciso-que-voce-faca-melhorias` e `runner-parallel-slots`) estão em `specs/features/`
sem linha no `BACKLOG.md`. Esta triagem não as conferiu; é trabalho da próxima auditoria completa.

## Rodada de 2026-12-03: PRs #26 e #32 a #38

Cabeçalho da rodada, como foi registrado:

**2026-12-03**, `/spec --sync` completo no começo de um `/cycle`, na branch `feat/ui-ux-polish` (HEAD `c56d7d1`, que
contém `origin/main` em `a55d0de`, merge da PR #38, mais os commits da `ui-ux-polish`, ainda sem PR). A auditoria
anterior é de 2026-12-02, em `4f2b49e`. Depois dela entraram em `main` as PRs #26, #32, #33, #34, #35, #36, #37 e #38;
nenhuma rodou o fechamento na branch, e o `BACKLOG.md` continuava dizendo "Estado de `main` depois da PR #31".

Verificadas as 16 specs que estavam em `specs/features/`. Resultado:

- Seis → `done` e arquivadas com `git mv`, cada uma com uma seção "Entrega": `adicionar-uma-barra-de-pesquisa` (PR #33),
  `melhoras-na-visualizacao-do-board` (PR #26), `web-push-notifications` (PR #34), `board-activity-log` (PR #37),
  `usage-limit-pause` (PR #36) e `runner-health-check` (PR #38).
- `pr-checks-autofix` segue `in-progress`: a PR #35 entregou quatro dos seis itens do corte, mas o comando
  `/fix-checks` não existe em lugar nenhum (A54). A spec ganhou a seção "Entrega parcial".
- `cycle-runs` segue `in-progress`, com a fatia 2 inteira ausente e sem feature aberta.
- As duas `approved`, as duas `proposed`, as três `deferred` e a `superseded` seguem sem entrega por tabela. A
  `flow-metrics` perdeu o motivo do adiamento (a `board-activity-log` saiu); a volta dela a `proposed` é decisão do
  usuário.
- Âncoras corrigidas em seis specs vivas e `contends_on` completado em duas (ver "Deriva").
- Achados reconferidos um a um: A21, A22 e A38 resolvidos, A31 resolvido pela própria rodada; A49 a A57 são novos.
- Gates remedidos com `--force`: 27 de 27 tarefas, nenhuma do cache.
- Links: os seis `analyze/plan.md` das specs movidas e outros dezesseis de rodadas anteriores (fase 1, `spec-authoring`,
  `app-cleanup`, `pr-flow`, `execution-credentials`, `backlog-approval`, `ui-ux-polish`) ainda apontavam para
  `specs/features/<id>.md`; passaram a apontar para `../spec.md`. Os links de `melhoras-na-visualizacao-do-board` para
  `backlog-approval` e `melhorar-a-organizacao-de-status`, mortos desde 2026-11-29, foram corrigidos no movimento.

| PR | merge | o que entregou | efeito no backlog |
|----|-------|----------------|-------------------|
| #26 | `78a3ac6`, 2026-12-02 | `melhoras-na-visualizacao-do-board` | arquivada nesta rodada; fecha o A31 |
| #32 | `cfaa23e`, 2026-12-02 | `board-e2e-flow`, `run-heartbeat-lease`, `webhook-delivery-dedup`, `protected-branch-guard` e `runner-service`, já arquivadas em 2026-12-02 (`a5cd265`) | as cinco passam a satisfazer `depends_on` em `main` |
| #33 | `a3947ba`, 2026-12-02 | `adicionar-uma-barra-de-pesquisa` | arquivada nesta rodada |
| #34 | `998fa9e`, 2026-12-02 | `web-push-notifications` | arquivada nesta rodada |
| #35 | `66ccbee`, 2026-12-02 | `pr-checks-autofix`, quatro de seis itens | segue `in-progress` (A54) |
| #36 | `50b609f`, 2026-12-02 | `usage-limit-pause` | arquivada nesta rodada |
| #37 | `72a12ba`, 2026-12-02 | `board-activity-log` | arquivada nesta rodada; a `flow-metrics` perde o motivo do adiamento |
| #38 | `a55d0de`, 2026-12-02 | `runner-health-check` | arquivada nesta rodada; fecha o A38 |

Todas as features têm `STATE.md` com `spec: <id>` e `analyze`, `develop`, `review` e `test` em `done`. O detalhe de
cada corte está em "Entregues" e na seção "Entrega" de cada spec arquivada.

Conferência das specs vivas no código de `c56d7d1`:

| spec | situação | evidência |
|------|----------|-----------|
| `pr-checks-autofix` | 4 de 6; falta o comando de correção no kit e o resultado da run na linha do tempo | nenhum `fix-checks*` em `.claude/commands/`, `kit/.claude/commands/` ou `kit/commands/`; `kit/apply.mjs:17` copia só `resolve-conflicts.md` |
| `cycle-runs` | fatia 1 entregue; fatia 2 ausente | `CYCLE_STATUSES` (`cycle.ts:8-13`) sem pausa; só `stop/` em `boards/[id]/cycles/[cycleId]/`; `CycleDecisions.tsx:72-96` só mostra; `cycleCandidates.ts:4-11` não lê `dependsOn` |
| `runner-sandbox` | ausente | nenhum `sandbox`, `denyRead`, `failIfUnavailable` ou `allowedDomains` em `apps/`, `packages/` ou `kit/`; `hookSettings` (`session.ts:308-326`) só grava hooks |
| `run-session-log` | ausente | `cards/[slug]/runs/route.ts` só tem `POST`; `runnerHeartbeatSchema` (`runner.ts:212-214`) só com `turns` |
| `kit-updates` | ausente | nenhum `kitVersion`; `insertSection` (`apply.mjs:53-68`) não atualiza seção existente |
| `cycle-schedule` | ausente | nenhum `crons` em `apps/*/vercel.json`, nenhuma rota de agenda |
| `flow-metrics` | ausente | nenhuma rota de números em `boards/[id]/` |
| `clickup-import` | ausente | nenhum `clickup` em `apps/`, `packages/`, `kit/` |
| `github-actions-runner` | ausente | `STAGE_EXECUTOR_KINDS` (`run.ts:161`) só com `fake`, `local` e `cloud`; o valor `github-actions` aceito no `board.yml` (`boardConfig.ts:29`) é só rótulo |
| `schedules-and-budgets` | `superseded` | aponta para a `cycle-schedule`, que existe e está `proposed` |

Fora de `main`: a PR #39 (`feat/melhorar-os-elementos-visuais-no`, rascunho) traz uma spec própria que `main` não
conhece (A56), e a branch `origin/feat/board-dispatch-pause` tem só um rascunho de spec (A49).

## Rodada de 2026-12-02: PRs #30 e #31

Cabeçalho da rodada, como foi registrado:

**2026-12-02**, `/spec --sync` completo no começo de um `/cycle`, na branch `guilhermebittelbrunn/chore-claude-run-cycle`,
com HEAD igual a `origin/main` em `4f2b49e` (merge da PR #31). A auditoria anterior é de 2026-12-01; depois dela
entraram em `main` a PR #30 (a própria auditoria de 2026-12-01 e as 11 specs da descoberta, merge `c167e21`) e a
PR #31 (correções do runner, merge `4f2b49e`).

Verificadas 16 specs em `specs/features/`. Resultado:

- Nenhuma transição de status. As sete `approved` seguem sem entrega por tabela; as quatro `proposed`, as três
  `deferred` e a `superseded` também. `cycle-runs` segue `in-progress`, com a fatia 2 sem feature aberta.
- A PR #31 não entrega nenhum item de corte. Ela muda `apps/runner/src/run-job.ts` (declarado no `contends_on` da
  `run-session-log`), cria `apps/runner/src/stage-command.ts` e exporta `MAX_RUNNER_VERSION_LENGTH` em
  `packages/kanban-contract/src/runner.ts:71`, sem deslocar as linhas citadas pelas specs.
- As seis specs arquivadas na rodada anterior estão em `origin/main` desde a PR #30; as 23 arquivadas têm
  `docs/features/<slug>/spec.md` em `origin/main`.
- Âncoras `arquivo:linha` corrigidas em oito specs e `contends_on` completado em seis (ver "Deriva", rodada de
  2026-12-02). O status de nenhuma mudou.
- Achados e pendências reconferidos um a um, com veredito. A10 fechou em parte; A31 é novo.

| PR | o que mudou | efeito no backlog |
|----|-------------|-------------------|
| #30 · `c167e21` | 11 specs da descoberta, seis specs arquivadas, `BACKLOG.md` e este arquivo | Nenhum item de corte; as arquivadas passam a satisfazer `depends_on` em `main` |
| #31 · `4f2b49e` | `apps/runner/src/stage-command.ts` (novo), `run-job.ts:269-292` e `:347-349`, `api.ts`, `kanban-contract/src/runner.ts:71` | Nenhum item de corte; toca arquivo do `contends_on` da `run-session-log`, sem conflito com o texto da spec |

Conferência das `approved` no código de `4f2b49e`, item a item, com resultado **ausente** em todas:

| spec | o que se procurou | evidência da ausência |
|------|-------------------|-----------------------|
| `board-e2e-flow` | spec Playwright de board | `apps/e2e/tests/` só com `signIn`, `githubSignIn`, `accountSettings`, `a11yDark` e `global.setup.ts` |
| `run-heartbeat-lease` | horário do último heartbeat e motivo novo | `heartbeat/route.ts:23-28` só chama `recordTurns`; `RUN_END_REASONS` (`run.ts:19`) sem motivo de runner perdido; nenhum `lastHeartbeat` em `apps/` ou `packages/` |
| `webhook-delivery-dedup` | registro de entregas | `x-github-delivery` só em log (`github/webhook/route.ts:64`, `:70-95`); nenhuma coleção de entregas |
| `protected-branch-guard` | `protectedBranches` no job e hook do runner | `RunnerJob` (`runner.ts:132`) sem a lista; `protectedBranches` só em `boardConfig.ts`, no resumo da tela e em testes; `session.ts` não passa `--settings` |
| `runner-service` | subcomando `service` e notificação de runner fora do ar | `cli.ts:73-83` sem `service`; nenhum `launchd`/`systemd` em `apps/runner/src`; `NOTIFICATION_TYPES` (`notification.ts:1-12`) sem o tipo |
| `runner-sandbox` | bloco de sandbox e leitura negada | nenhum `sandbox` nem `denyRead` em `apps/runner`, `apps/api`, `packages/kanban-contract` ou `kit/` |
| `run-session-log` | lista de execuções e resumo da sessão | `cards/[slug]/runs/route.ts` só tem `POST` (disparo); nenhuma rota de leitura de run nem seção de execuções no card |

`proposed`, `deferred` e `superseded`: nenhum `pushManager` ou VAPID, nenhuma versão do kit, nenhum registro de
atividade do board, nenhuma agenda, nada de ClickUp ou GitHub Actions como executor. `CYCLE_STATUSES`
(`cycle.ts:8-13`) continua sem pausa e `boards/[id]/cycles/[cycleId]/` só tem `stop`. `schedules-and-budgets`
aponta para `cycle-schedule`, que existe e está `proposed`.

Cruzamento com o pipeline: nenhum `docs/features/*/STATE.md` novo em `main`. Fora de `main`, a PR #26 tem uma feature
completa com spec própria que nunca passou por `specs/` de `main` (A31).

## Rodada de 2026-12-01: PRs #19 a #29

Cabeçalho da rodada, como foi registrado:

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

Medidos em 2026-12-09 na branch `specs/backlog-audit-2026-12-10-au56PID6`, base `498c2332`.

| Gate | Resultado |
|------|-----------|
| CI de `main` em `498c2332` (run `48373845340`) | `success`. |
| `specFrontmatter.test.ts` do `@repo/kanban-contract`, depois das edições | 81 testes, nenhuma falha; leu as 4 specs vivas e as 60 arquivadas, inclusive o `contends_on` novo da `cycle-schedule`. |
| `lint`, `typecheck`, `test`, `test:emulator`, `pnpm e2e`, local | Não rodados: a rodada mudou só markdown, e o CI de `498c2332` mediu o código. |

Gates anteriores, de 2026-12-03 na `feat/ui-ux-polish` (HEAD `c56d7d1`): CI de `a55d0de` com sucesso em todos os jobs;
`pnpm turbo run lint typecheck test --force` com 27 de 27 tarefas em 6 min 32 s; frontmatter com 458 testes e `pnpm check`
limpo.

## Lotes paralelos

Calculados em 2026-12-09 com o `status` reconferido e o `contends_on` lido do disco. Elegível (`proposed` ou
`approved` com `depends_on` arquivado em `origin/main`): só a `cycle-schedule`. `cycle-controls` e
`execution-credentials` têm `docs/features/<slug>/spec.md` em `origin/main` (`git cat-file -e`). Fora do cálculo:
`clickup-import` (`rejected`), `github-actions-runner` e `schedules-and-budgets` (`superseded`). Não há spec
`in-progress`.

| Lote | Specs | O que toca | Por que não colide |
|------|-------|------------|--------------------|
| 1 | `cycle-schedule` | `tick-safely.ts` e `cycle.ts` do orquestrador, `BoardSettingsClient.tsx` | é a única elegível |

Nenhuma spec ficou fora do lote 1, nem por colisão nem pelo teto de 3. O teto de 3 specs por lote continua como
decisão: acima disso, o custo de token e a revisão humana no dia seguinte deixam de compensar.

Nota de processo: só um workspace roda a auditoria (`--audit-only`); os demais usam `--no-audit`. Sem isso, o
`BACKLOG.md` é reescrito por vários agents ao mesmo tempo.

Ressalva: `contends_on` disjunto reduz conflito, não elimina. O `contends_on` da `cycle-schedule` foi escrito nesta
rodada a partir do corte, sem plano; o `/analyze` pode achar outros arquivos, como o contrato do ciclo
(`packages/kanban-contract/src/cycle.ts`) e o `vercel.json` da API.

### Rodada de 2026-12-03

Elegíveis na época: `runner-sandbox`, `run-session-log` e `kit-updates`. Lote 1 com `runner-sandbox` e `kit-updates`;
lote 2 com `run-session-log`, que colidia com a `runner-sandbox` em `runner.ts`, `run-job.ts` e `run.mapper.ts`. As
três foram entregues depois (PRs #41, #46 e #57).

### Sequência numa branch só, como pedido para a noite de 2026-12-03

O usuário autorizou rodar a fila em sequência, todas as specs na mesma branch e numa PR só. Aí o `contends_on` não
impede nada: cada spec começa do código que a anterior deixou. O que muda é a separação dos commits no dia seguinte.
Arquivos que mais de uma spec da fila vai tocar e que pedem `git add -p`:

- `packages/kanban-contract/src/runner.ts` e `run.ts`, `apps/runner/src/run-job.ts` e `session.ts`: `runner-sandbox`
  e `run-session-log`;
- `kit/apply.mjs` e `kit/README.md`: fatia 2 da `pr-checks-autofix` e `kit-updates`;
- `packages/internationalization/translations/apps/app/pages/common/boards.ts`: quase todas;
- `docs/PRE-PRODUCTION.md`, `specs/BACKLOG.md` e este arquivo, que cada `/spec --sync <slug>` edita.

Na sequência numa branch só, `depends_on` conta como satisfeito quando a dependência foi entregue e fechada antes, na
mesma branch: é o caso da `cycle-schedule` depois da fatia 2 da `cycle-runs`.

Nota de processo: só um workspace roda a auditoria (`--audit-only`); os demais usam `--no-audit`. Numa branch só vale
o mesmo: a auditoria completa roda uma vez, no começo.

Ressalva: `contends_on` disjunto reduz conflito, não elimina. Nesta rodada as duas `approved` tinham `contends_on`
menor do que o corte pedia (ver "Deriva"), e a PR #39, aberta, mexe em `BoardCardItem.tsx`, `BoardListView.tsx`,
`BoardClient.tsx` e `boards.ts`, que nenhuma spec viva declara.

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

Acrescentado em 2026-12-03, pelo `docs/PRE-PRODUCTION.md` e pelos `/test` das PRs #33 a #38:

- `board-activity-log`: o deploy de `firestore:indexes` passa a levar o índice `boardActivity (boardId, createdAt
  desc)`; sem ele a Atividade responde 503 `PAGINATION_INDEX_MISSING` (item da linha 215). TTL em
  `boardActivity.expiresAt` e `cardEvent.expiresAt` ativos no console (linha 224).
- `web-push-notifications`: `WEB_PUSH_VAPID_PRIVATE_KEY` e `WEB_PUSH_SUBJECT` na Vercel da API e teste em aparelho
  real (linhas 473 a 480). Sem a chave, o push fica desligado e a API avisa no boot.
- `pr-checks-autofix`, `usage-limit-pause` e `runner-health-check` não acrescentaram item; os 🔒 delas estão no A55.
- Itens ainda desmarcados: 107, 112, 115, 120, 123, 129, 133, 222, 394 e 523. A PR #40, aberta, marca o 107
  (`Contents: Read and write`) e o 115 (`Pull requests`).

Acrescentado em 2026-12-09, pelo `docs/PRE-PRODUCTION.md` e pelas features arquivadas nesta rodada:

- `runner-secret-scan`: Gitleaks no `PATH` de cada máquina com runner (linha 592). Sem ele, a etapa segue sem
  varredura, com aviso no card.
- `runner-corrigindo-pipiline-hoje-ja`: permissão `Commit statuses: Read-only` e evento `Status` no GitHub App
  (linha 613); `gh` autenticado na máquina do runner.
- `run-session-log`: política de TTL em `runSession.expiresAt` ativa no console (linha 231), declarada em
  `firestore.indexes.json:149-153`. Os três itens seguem desmarcados.

## Dependências

Conferidas em 2026-12-09 com `git cat-file -e origin/main:docs/features/<slug>/spec.md`. As 51 specs arquivadas até
2026-12-09 estão em `origin/main`; as nove arquivadas nesta rodada só existem nesta branch até o merge, mas o código
delas já está em `main`.

| spec | `depends_on` | situação em `main` |
|------|--------------|--------------------|
| `cycle-schedule` | `cycle-controls`, `execution-credentials` | satisfeito (PR #60 e PR #12) |
| `clickup-import` | `card-backlog` | satisfeito; `rejected` |
| `github-actions-runner` | `orchestrator`, `agent-contract` | satisfeito; `superseded` |
| `schedules-and-budgets` | `orchestrator`, `execution-credentials` | satisfeito; `superseded` |

## Deriva

### Rodada de 2026-12-09

Deriva de entrega nas nove arquivadas, registrada na seção "Entrega" de cada uma. Nenhuma tira item do corte; em
todos os casos a implementação escolheu outro caminho com a decisão no plano, ou uma feature posterior mudou a tela.

| spec | especificado | implementado | leitura |
|------|--------------|--------------|---------|
| `board-dispatch-pause` | faixa fixa no topo | faixa no topo do conteúdo, rola com a página; botão só com ícone no celular | aceita; sem achado |
| `run-session-log` | máscara e tipo no contrato | tipo em `sessionLog.ts`; o runner usa cópia da máscara, vigiada por teste, e a API mascara de novo | decisão do plano; aceita |
| `runner-repo-deny-rules` | regra no `allow` e no `deny` fica negada | comparação por texto exato | aceita; a CLI aplica o `deny` do arquivo por conta própria (medido no `/test`) |
| `runner-secret-scan` | toda sessão do runner varre | só sessões de card; erro na varredura falha aberto | aceita; descoberta e auditoria não fazem commit de código de produto |
| `pr-checks-autofix`, `runner-corrigindo-pipiline-hoje-ja` | linha do tempo com o resultado de cada correção | o board grava sozinho só "nada corrigível"; com push, o resultado vem do `post_update` e do relatório do agente | a implementação desviou com o plano; decisão estacionada (A67) |
| `preciso-que-voce-faca-melhorias` | faixa do Board com status, busca e ações | refeita pela `melhorias-na-ui-1-melhorias`: busca e ações, status fora | mudança posterior, aceita |
| `preciso-que-voce-faca-melhorias` | "tarefa" em todo texto visível | três textos do aviso de sincronização, da `backlog-sync-audit`, dizem "spec" | texto posterior fora da regra (A66) |
| `melhorias-na-ui-1-melhorias` | breadcrumb no lugar da linha de resumo | breadcrumb no cabeçalho da página, não na barra global | aceita |
| `melhorar-os-elementos-visuais-no` | robô ou pessoa em todo selo | "Board pausado" e "PR aberta" com ícones próprios; "Ciclo pausado" novo | features posteriores; aceita |

Deriva de referência na spec viva, corrigida sem mudar status, valor, esforço nem corte:

| spec | correção |
|------|----------|
| `cycle-schedule` | `orchestrator.ts:712` → `tick` em `orchestrator.ts:963`, chamado por `tickSafely` (`tick-safely.ts:15`); `cycle-controls` passou de spec a entregue (PR #60), e a spec cita `createCycle` (`cycle.ts:143`); `contends_on` vazio → `tick-safely.ts`, `cycle.ts` do orquestrador e `BoardSettingsClient.tsx` |

### Rodada de 2026-12-03

Deriva de entrega nas seis arquivadas, registrada na seção "Entrega" de cada uma. Em todos os casos a implementação
foi além do texto ou escolheu outro caminho com a decisão registrada no plano, e o `/review` aceitou:

| spec | especificado | implementado | leitura |
|------|--------------|--------------|---------|
| `adicionar-uma-barra-de-pesquisa` | campo na `BoardSectionNav`, "presente em todas as telas" | a navegação não existe no detalhe do card, no detalhe do ciclo e em Novo ciclo; ali só o atalho (D2 do plano) | a spec estava errada sobre a navegação; a falta de gatilho no celular nessas telas virou o A50 |
| `melhoras-na-visualizacao-do-board` | nenhuma chave nova | `notReadyHint` (`boards.ts:194`) | a spec previa a exceção; aceita |
| `web-push-notifications` | chave VAPID pública no `keys.ts` do app | chaves só na API, pública servida no `GET`; protocolo escrito com `node:crypto` | decisão do plano (sem dependência nova); aceita |
| `board-activity-log` | sete ações do card | mais "aprovou a etapa" e o convite de membro; aprovar spec só no card | aceita |
| `usage-limit-pause` | trava por credencial | trava em todos os runners da pessoa, com adiamento do `notBefore`; selo sem data além de 24 h | aceita; o selo virou decisão (A52) |
| `runner-health-check` | login conferido | só pelo status local da CLI; `git`/`gh` ausentes são aviso | aceita; a contagem "online" virou o A53 |
| `pr-checks-autofix` (viva) | disparo com `summarizeChecks === "failure"`, teto na etapa | `failedChecks` sem `cancelled`, fusível diário, teto em `limits` | a implementação melhorou o texto; registrado na spec |

Deriva de referência nas specs vivas, todas com a spec errada e corrigida sem mudar status, valor, esforço nem corte:

| spec | correção |
|------|----------|
| `pr-checks-autofix` | `pullRequest.ts:206-216` → `:215-225`; `:289-307` → `:403-421`; `boardConfig.ts:59-74` → `:65-80`; `pruneConflictRuns` em `:284` e `canRunPrComment` em `:394-400`; `orchestrator.ts:329` → `:359` |
| `cycle-runs` | `cycle.ts:34-50` → `:34-59`; `session.ts:35` → `:37`; `agent-tools.ts:135` → `:142` |
| `kit-updates` | `apply.mjs:30-38` → `:29-37`; `:53-67` → `:53-68`; a afirmação de que as cópias do kit "batem, salvo uma linha em branco" deixou de valer (`kit/commands/mediate.md` tem uma frase a mais) |
| `runner-sandbox` | `run-job.ts:318-340` → `:321-343`; `session.ts:47-65` → `:49-68`; `:153-172` → `:154-177`; `:308-325` → `:308-326`; `cli.ts:164-166` → `:211-213`; `boardConfig.ts:113-177` → `:116-247` |
| `run-session-log` | `session.ts:107-147` → `:109-152`; `supervisor.ts:65`, `:106`, `:124` → `:96`, `:140`, `:164`; `run-job.ts:386` → `:424`; `turns.ts:49-57` → `:52-65`; `runner.ts:120-125` → `:217-222` |
| `flow-metrics` | `move/route.ts:58` → `:59` |

`contends_on` incompleto, corrigido a partir do corte:

| spec | acrescentado | por quê |
|------|--------------|---------|
| `runner-sandbox` | `run-job.ts`, `cli.ts` (runner), `run.mapper.ts` | o `run-job.ts` grava o `settings.json`, o `cli.ts` recusa `--dangerously-skip-permissions` com sandbox, a run guarda se rodou com sandbox |
| `run-session-log` | `turns.ts`, `api.ts` (runner), `runner.repository.ts`, `run.mapper.ts`, `firestore.indexes.json` | leitura do stream, envio em lote, gravação, leitura das runs e TTL |

A `cycle-schedule` não nomeava a fonte do relógio; a spec ganhou um risco com as opções do `docs/PRE-PRODUCTION.md`.

### Rodada de 2026-12-02

Nenhuma deriva de entrega: nada foi entregue nesta rodada. Houve deriva de referência, e em todos os casos a spec
estava errada. Foi corrigida, sem mudar status, valor, esforço nem corte.

| spec | o que estava errado | correção |
|------|---------------------|----------|
| `board-e2e-flow` | `executor.ts:30-60` apontava para o executor da nuvem | `:65-93`, onde o executor falso é montado |
| `run-heartbeat-lease` | `runner-claim.ts:57-68` passava do fim do arquivo; `run.ts:48-72` cortava a tabela de espera | `:57-67` e `:50-86`; citados `runner.repository.ts` (`recordTurns`) e `retry-events.ts:3-8` |
| `protected-branch-guard` | `session.ts:46-64` deslocado; faltava o `deniedTools`, que já vale no modo `skip` | `:47-65`; citados `session.ts:84-97`, `:128-133`, `runner.ts:132` (`RunnerJob`) e `runner-job.ts` |
| `runner-service` | `runner-claim.ts:57-68` passava do fim do arquivo; o fim com `no_runner` mora no tick | `:57-67`; citados `orchestrator.ts:678-690` e `board-notifications.ts:166-238` |
| `runner-sandbox` | `session.ts:46-64` e `cli.ts:164` deslocados | `:47-65` e `:164-166` |
| `run-session-log` | `supervisor.ts:108` não grava nada | `:65`, `:106` e `:124`, com o caminho do log em `run-job.ts:386` |
| `cycle-runs` | `session.ts:32`, `agent-tools.ts:132`, `agentContract.ts:80` e `cardState.ts:104` deslocados | `:35`, `:135`, `:94` e `cardState.ts:103`, `:124` (opção na linha 36) |
| `web-push-notifications` | `browserNotifications.ts:34-50` passava do fim do arquivo; `board-notifications.ts:44-133` cortava a emissão | `:30-48` e `:44-163` |

`contends_on` incompleto (mesmo caso do A26), corrigido a partir do próprio corte de cada spec:

| spec | acrescentado | por quê |
|------|--------------|---------|
| `run-heartbeat-lease` | `runner.repository.ts`, `retry-events.ts` | o heartbeat grava por `recordTurns`; motivo novo precisa de texto de tentativa anterior |
| `protected-branch-guard` | `kanban-contract/src/runner.ts`, `lib/runner/runner-job.ts` | "o job do claim leva `protectedBranches`" |
| `runner-service` | `lib/board-notifications.ts` | a notificação nasce onde as de fim de etapa nascem |
| `runner-sandbox` | `runner.ts`, `run.ts`, `runner-job.ts`, `kit/.kanban/board.yml` | config no job, motivo de falha e campo na run, exemplo no kit |
| `run-session-log` | rota do heartbeat, `apps/runner/src/supervisor.ts` | "em lotes junto do heartbeat" |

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

Reconferidos em 2026-12-09, no código de `498c2332`, só os achados que as PRs desde 2026-12-03 podiam ter mudado. Os
demais seguem com o veredito de 2026-12-03, na tabela logo abaixo.

| achado | veredito em 2026-12-09 | o que se mediu |
|--------|------------------------|----------------|
| A2 | mudou | abertas #4, #6, #20, #21, #43 e #75; o CI de cada uma não foi remedido |
| A15, A30 | mudou | `Contents` e `Pull requests` marcados no `PRE-PRODUCTION.md` (linhas 106, 107 e 115); seguem desmarcados os eventos (linha 120) e, desde a PR #53, `Commit statuses` com o evento `Status` (linha 613) |
| A16 | resolvido pela PR #39 | `cardCycleMark.ts:22-37`, selo "Ciclo · na fila" (`CycleBadge.tsx:20`) no quadro e na Lista |
| A17 | provavelmente resolvido, sem medida | o ponto usa `bg-success` (`BoardCardItem.tsx:38-42`); no escuro, `--success` é `oklch(0.74 0.14 160)` sobre `--card` `oklch(0.195 …)` (`globals.css:76`, `:92`). Pela luminosidade, a razão estimada passa de 3:1 com folga; falta medir no navegador |
| A37 | resolvido pela PR #52 | `readDenyList` soma o `deny` do repositório ao `--disallowedTools` (`apps/runner/src/session.ts:166-178`, `:378-410`) |
| A47 | continua aberto | `BoardListView.tsx:184` sem animação; o fade segue só em `BoardCardItem.tsx:185-189` |
| A49 | resolvido pela PR #45 | a spec virou feature e foi arquivada nesta rodada |
| A53 | continua aberto | o contador da barra (`RunnersStatus.tsx:225-227`), `NewCycleClient.tsx:217` e `BoardDiscoveriesClient.tsx:47` contam `runner.online` sem olhar a saúde (`runnerAvailability.ts:16`, `:30-33`) |
| A54 | resolvido pela PR #53 | `/fix-checks` em `.claude/commands/` e `kit/.claude/commands/`, copiado por `kit/apply.mjs:23`; `onChecksFailed` ligado nos dois `board.yml` |
| A56 | resolvido | a PR #39 entrou sem o fechamento; esta rodada arquivou a spec |
| A60 | resolvido pela PR #59 | `findUnclaimed` recebe `waitsForSlot` (`runner-claim.ts:126-144`), alimentado por `ownersWaitingForSlot` (`orchestrator.ts:935-941`) |
| A61 | continua aberto | `rejected` e `superseded` caem no grupo `status` (`notReadyGroups.ts:33-34`), que fica aberto; a PR #74 só deu a elas Descartar por linha e em lote (`NotReadyCards.tsx:99-106`, `:213-237`) |
| A62, A63 | resolvidos | viraram a `pr-merge-without-checks` (PR #71) e a `discard-pr-copy` (PR #73) |
| A64 | continua aberto | `releaseBranchWorktrees` (`apps/runner/src/leftovers.ts:185-218`, chamado em `run-job.ts:245-252`) só remove worktree sem run viva; se o `git worktree add` falhar, `run-job.ts:263-267` lança o erro sem nova tentativa |
| A40, A44 | continuam abertos | `runner-finish.ts:14` ainda diz "(Ctrl+C)"; não há `not-found.tsx` em `cycles/[cycleId]/` nem em `discoveries/[discoveryId]/` |

### Tarefas diretas entregues

| tarefa | entregue por | evidência |
|--------|--------------|-----------|
| 3, selo "Ciclo" no card pendente de ciclo (A16) | PR #39, `melhorar-os-elementos-visuais-no` | `cardCycleMark.ts:22-37`, `CycleBadge.tsx:20`, `BoardCardItem.tsx:244`, `BoardListView.tsx:131` |
| 22, run local com runners ocupados terminava `no_runner` (A60) | PR #59, `stage-executor-choice` | `runner-claim.ts:102-144`, `orchestrator.ts:935-941` |
| 24, repositório sem CI não liberava o merge (A62) | PR #71, `pr-merge-without-checks` | spec arquivada; conferência na seção "Entregues" |
| 25, card em descarte dizia Concluído (A63) | PR #73, `discard-pr-copy` | spec arquivada; conferência na seção "Entregues" |

Também saíram de "Precisam de decisão": o contraste do ponto de checks (A17, ver acima), o rascunho da
`board-dispatch-pause` (A49) e, dos três ajustes da `spec-authoring` (A19), o texto perdido ao clicar fora do diálogo,
resolvido pelo rascunho preservado da PR #42 (`newSpecDraftStorage.ts:1`, `NewSpecDialog.tsx:110-131`).

### Veredito de 2026-12-03

Reconferidos um a um em 2026-12-03, no código de `c56d7d1`, no GitHub e no `docs/PRE-PRODUCTION.md`. Veredito:

| achado | veredito em 2026-12-03 | o que se mediu |
|--------|------------------------|----------------|
| A2 | mudou | #3 e #22 fechadas sem merge em 2026-12-02; abertas: #4 (TypeScript 7.0.2, `verify` falha), #6 (jsdom 31, `verify` e `coverage` falham), #20 e #21 (verdes, sem merge) |
| A3 | fora de escopo | decisão registrada na spec da `fork-cleanup` |
| A4 | continua aberto | nada novo marcado no `PRE-PRODUCTION.md`; a PR #40, aberta, marca o `Contents` |
| A7 | continua aberto, aceito no MVP | `github-permission-cache.ts:3` (TTL de 5 min) e `:43` |
| A9 | continua aberto | `BoardCardItem.tsx:235` (`showBranch={position === null}`); a PR #39 só traz o selo de ciclo |
| A10 | continua aberto em parte | sem chamador fora de teste: `isEmptyStagesDiff` (`boardConfigDiff.ts:54`), `reloadCurrentUser` (`packages/auth/client.ts:208`), `useHealthCheck` (`useHealthCheck.ts:19`); `canRevoke` e `canGenerate` sempre verdadeiras (`BoardCredentialsClient.tsx:145`, `:152`) |
| A11 | continua aberto | "Agent SDK" em `docs/board/DECISIONS.md:142`, `docs/board/README.md:37` e `ROADMAP.md:65` |
| A12 | continua aberto | 11 `STATE.md` com `review` em `in-progress`: as dez da fase 1 e a `firestore-read-budget` |
| A13 | continua aberto | exige ler o Firestore de produção |
| A15, A30 | mudou | desmarcados: 107, 112, 115, 120, 123, 129 e 133 (112 e 129 entraram em 2026-11-30 e faltavam no registro anterior); a PR #40 marca 107 e 115 |
| A16 | continua aberto em `main`; a PR #39 resolve | `BoardCardItem.tsx:90` |
| A17 | fora de escopo | sem mudança |
| A18, A19 | continuam com o usuário | não reconferidos no código nesta rodada |
| A20 | fora de escopo | só ambiente real mede |
| A21 | resolvido | `CycleActivity.tsx:78-79` renderiza o título com `SpecInlineMarkdown` (commit `60e80df`) |
| A22 | resolvido | `boards.ts:221` com `countOne: "1 spec"`, usado em `NotReadyCards.tsx:115` (commit `41a07ac`) |
| A23 | continua aberto | `specFrontmatter.ts:59-70` |
| A24 | continua aberto | `boardConfig.ts:135-136`; `doneStatus` lido em `backlogApproval.ts:41` e `notReadyGroups.ts:18`, `deliveredStatus` em `card-sync.ts:514` |
| A27 | mudou | a linha duplicada da `execution-credentials` sumiu (`ROADMAP.md:75`); seguem fora das tabelas de fase as specs da descoberta de 2026-12-01 e as entregues depois de 2026-11-29 |
| A31 | resolvido nesta rodada | a PR #26 entrou em `main` (`78a3ac6`) e a spec foi arquivada; o mesmo padrão se repete na PR #39 (A56) |
| A32 | continua aberto | heartbeat só no `setInterval` da sessão (`supervisor.ts:168-179`); `findLost` em `runner-claim.ts:120` |
| A33 | continua aberto | `board-notifications.ts:176-210` não leva `endReason`; o único lido é `no_runner` (`:286`) |
| A34 | continua aberto | `firestoreRules.emulator.test.ts:30` só aceita o nome literal |
| A35 | continua aberto | `vitest.emulator.config.mts:51` sem o alias `board-config-yaml` (o `vitest.config.mts:22` tem) |
| A36 | resolvido | `cli.ts:429` trata `SIGTERM` |
| A37 | continua aberto | `session.ts:90-98`: o `deny` do repositório segue sem cópia |
| A38 | resolvido pela PR #38 | `docs/SETUP.md:604` e `apps/runner/src/health.ts:148`; 🔒 o launchd depois de reiniciar |
| A39 | continua aberto, não remedido | `RunnerRegistrationPanel.tsx:165-168` sem mudança |
| A40 | continua aberto | `runner-finish.ts:14`, "Interrompida no runner (Ctrl+C)." |
| A41 | continua aberto | `boards.ts:1364` e `:1372`, texto puro |
| A42 | continua aberto | `DiscardProposalDialog.tsx` sem `onCloseAutoFocus` |
| A43 | continua aberto | nenhum commit trata o foco quando o poll move o card |
| A44 | continua aberto | `cycles/[cycleId]/page.tsx:42` e `discoveries/[discoveryId]/page.tsx:43`, sem `not-found.tsx` próprio |
| A45 | continua aberto | ⌘K na 404 (`[id]/layout.tsx:17`); a ponta da barra (`CycleSummary.tsx:108`) e a rolagem de "Não prontas" pedem nova medida no browser |
| A46 | continua aberto | `biome.jsonc` sem `noRestrictedImports` |
| A47 | continua aberto | fade só em `BoardCardItem.tsx`; a PR #39 mexe em `BoardListView.tsx` |
| A48 | continua aberto | `packages/auth/provider.tsx:415-416` com `value` inline |


- **A1 — resolvido.** O login por e-mail e senha ficou só no emulador; seed, E2E e `/test` seguem funcionando.
- **A2 — CI vermelho nos PRs do Dependabot.** Em 2026-11-29: #3 (grupo de desenvolvimento), #4 (TypeScript
  7.0.2) e #6 (jsdom 31.0.1) seguem abertos com job falhando; #7 foi fechado em 2026-11-27; #13 (grupo de produção,
  18 pacotes) abriu depois e está verde. Causa das falhas não medida. Sem dono. Em 2026-12-02: #3, #4 e #6 seguem
  vermelhas; a #13 foi fechada sem merge em 2026-11-30 e a #22 (grupo de produção, 16 pacotes) tomou o lugar dela; a
  #20 (vitest 4.1.11), a #21 e a #22 estão verdes e abertas.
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
  único chamador passa as duas sempre verdadeiras (`BoardCredentialsClient.tsx:155`, `:162`). **Em 2026-12-02,
  fechado em parte:** a PR #29 deu chamador a `issueRunToken` e a `setToken` (o executor da nuvem,
  `orchestrator/executor.ts:46`). `isEmptyStagesDiff` está agora em `boardConfigDiff.ts:53`.
- **A11 — Doc diverge do código.** `docs/board/DECISIONS.md:141` (era 139), `docs/board/README.md:37` e a tabela da fase 1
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
- **A22 — Plural "1 specs" em "Não prontas".** `packages/internationalization/translations/apps/app/pages/common/boards.ts:182`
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
  `backlog-approval`, `melhorar-a-organizacao-de-status` nem `firestore-read-budget`. Doc, pequeno. Em 2026-12-02
  faltam também as 11 specs da descoberta de 2026-12-01 (nenhuma aparece nas tabelas de fase), e a tabela da fase 2
  repete a linha da `execution-credentials`.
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
- **A31 — Feature completa fora de `main`, com spec que `main` não conhece.** A PR #26
  (`feat/melhoras-na-visualizacao-do-board`, aberta em 2026-11-30, CI verde, `MERGEABLE`) traz a feature
  `melhoras-na-visualizacao-do-board` com `analyze`, `develop`, `review` e `test` em `done` e a spec em
  `specs/features/melhoras-na-visualizacao-do-board.md` como `in-progress`. O fechamento na branch (`/spec --sync <slug>`)
  não rodou, então o merge levaria para `main` uma spec viva de uma feature já entregue. Ela muda
  `BoardClient.tsx`, componentes de colunas e `translations/.../common/boards.ts`, que as specs da noite também
  tocam. Recomendação: rodar `/spec --sync melhoras-na-visualizacao-do-board` na branch da PR e fazer o merge antes de
  qualquer nova feature mexer em `boards.ts`.
- **A32 — Runner não confere a run ao acordar nem dá sinal durante a preparação.** Visto no fechamento da
  `run-heartbeat-lease`. O heartbeat só começa quando a sessão do Claude sobe (`apps/runner/src/supervisor.ts:129-140`);
  antes disso o runner clona e prepara o worktree (`run-job.ts:483`) e roda o `environment.install` (`run-job.ts:332`)
  sem sinal nenhum. Por isso o `findLost` espera o primeiro heartbeat, e um runner que morre na preparação só é
  fechado pelo prazo da etapa (45 min por padrão). O mesmo ponto deixa outro risco, aceito no `/review`: depois do
  `runner_lost`, a sessão antiga pode dar um push na branch nos segundos entre acordar e receber `active: false`. O
  card não muda (`409 AGENT_RUN_CLOSED`, `finish` sem nota). Conserto no `apps/runner`: heartbeat desde o claim e
  pergunta ao board antes de seguir depois de um salto de relógio. Com isso o `findLost` pode contar a janela desde
  o claim. Tarefa direta 11.
- **A33 — Notificação de fim de etapa sem o motivo `runner_lost`.** A notificação não carrega `endReason`
  (`apps/api/(shared)/lib/board-notifications.ts:162-178`), então a pessoa só vê o motivo ao abrir o card. Ficou de
  fora da `run-heartbeat-lease` porque o arquivo pertence à `web-push-notifications`. Recomendação: entrar no corte
  dela ou logo depois.
- **A34 — O teste de regras do Firestore não descobre pelo nome as coleções de nove repositórios.** Visto no
  `/review` da `webhook-delivery-dedup`. `discoverRepositoryCollections`
  (`apps/api/__tests__/firestoreRules.emulator.test.ts:29-33`) procura `super(db, "<literal>"` com o regex
  `COLLECTION_NAME_RE`, e quem passa uma constante fica de fora: `board-member`, `card-event`, `card`, `credential`,
  `cycle`, `discovery`, `run`, `runner` e `webhook-delivery`. As coleções continuam negadas pela regra
  `match /{document=**}` e pela sonda `rules-probe-<uuid>`, mas o teste não as lista. Conserto barato: aceitar
  também o nome de uma constante declarada no mesmo arquivo, ou ler o nome da instância exportada.
- **A35 — A config do Vitest de emulador da API não tem o alias `@repo/kanban-contract/board-config-yaml`.** Visto
  no `/test` da `webhook-delivery-dedup`. `apps/api/vitest.config.mts:22` declara o alias;
  `apps/api/vitest.emulator.config.mts:49-57` só tem o de `spec-frontmatter`. Um teste de emulador que importa a rota
  do webhook (ou qualquer módulo que chegue ao `board-config-yaml`) falha com `Unknown file extension ".ts"`. Nenhum
  teste atual cai nisso, e produção não é afetada. Conserto: copiar o alias para a config de emulador.

- **A36 — Runner parado com `SIGTERM` deixa a sessão `claude` órfã.** Visto no `/test` da `protected-branch-guard`.
  O runner só trata `SIGINT` (`apps/runner/src/cli.ts:343-357`), e o agente roda no próprio grupo de processos
  (`detached: true`, `apps/runner/src/supervisor.ts:70`), então o `SIGTERM` não chega até ele. No teste, o runner já tinha pegado a
  tentativa 2; o `claude` filho ficou com pai 1 e só saiu com `SIGKILL`, com o token da run ainda válido. `launchd`,
  `systemd` e `kill` sem opção mandam `SIGTERM`, o que pesa para a `runner-service`. Conserto no `apps/runner`: tratar
  `SIGTERM` como o primeiro Ctrl+C (abortar e reportar a etapa como interrompida) e, se o processo for sair, chamar
  `killAgentsNow` (`supervisor.ts:44-53`). Recomendação: entrar no corte da `runner-service`.
  **Fechado em 2026-12-02 pela `runner-service`:** o runner registra o mesmo handler do Ctrl+C para `SIGTERM`
  (`apps/runner/src/cli.ts:401-403`), com teste de processo em `apps/runner/__tests__/cli.test.ts:444`. No `/test`, um
  `service uninstall` com etapa em andamento reportou a etapa como interrompida em cerca de 1 s, sem processo do
  agente sobrando.
- **A37 — Em `acceptEdits`, o Claude Code ignorou o `permissions.allow` do repositório por falta de confiança no
  workspace.** Visto no `/test` da `protected-branch-guard`, numa sessão `claude -p` direta com o `settings.json` do
  hook: a mensagem foi "this workspace has not been trusted", e um `cd` liberado no `.claude/settings.json` do
  repositório foi negado. O worktree do runner nunca passa pelo diálogo de confiança. Nas sessões do runner o
  `permissions.allow` chega mesmo assim, porque o runner lê a lista (`apps/runner/src/session.ts:328-345`,
  `run-job.ts:270`) e a soma ao `--allowedTools` (`session.ts:141`). O que não foi medido é o resto da configuração
  de permissões do repositório (`deny`, `ask`) nessas sessões, que o runner não copia. Recomendação: medir num
  repositório de teste com uma regra `deny` antes de decidir; se ela também for ignorada, copiar as regras `deny`
  para o `--disallowedTools`.
- **A38 — O login do Claude Code expira em poucos dias, e o runner como serviço não avisa.** Visto no `/test` da
  `runner-service`: um `claude -p` dentro de um LaunchAgent respondeu sem pedir login, mas a CLI avisou que o login
  expira entre 8 e 11 de dezembro e recomendou `claude setup-token` para tarefas sem ninguém olhando. A seção do
  serviço em `docs/SETUP.md:591-604` não fala disso. Quando o login expirar, as etapas falham à noite sem ninguém para
  logar de novo. Conserto: uma linha na seção do serviço sugerindo `claude setup-token` antes do `service install`.
- **A39 — A página de credenciais rola na horizontal a 390 px quando já há runner registrado.** Pré-existente, medido
  no `/test` da `runner-service`: `scrollWidth` 439 contra 390. O relatório atribui o estouro ao botão "Primeira vez
  nesta máquina? Pré-requisitos e instalação" (`RunnerRegistrationPanel.tsx:160-168`, texto em
  `translations/apps/app/pages/common/boards.ts:1200-1201`), que não quebra linha apesar do `whitespace-normal`. O
  passo novo da `runner-service` não contribui, e sem runner registrado a página não estoura.
- **A40 — O card diz "Interrompida no runner (Ctrl+C)." também quando o runner parou por `SIGTERM`.** Visto no
  `/test` da `runner-service`, num `service uninstall`. O texto fixo está em
  `apps/api/(shared)/lib/runner/runner-finish.ts:14`. Conserto: "Interrompida no runner.", sem citar a tecla.
- **A41 — Comandos sem formatação de código no passo 5 e em "Atualizar o runner".** Visto no `/test` da
  `runner-service`: `--runner <id>`, `loginctl enable-linger` e `agent-board-runner service install` aparecem como
  texto comum em `translations/apps/app/pages/common/boards.ts:1224` e `:1232`. O dicionário guarda texto puro; o
  conserto passa por separar o comando em campo próprio ou renderizar trechos de código no `SetupStep`.
- **A42 — O diálogo "Descartar proposta" da descoberta deixa o foco no `body` depois de Esc.** Visto no `/test` da
  `ui-ux-polish`; o defeito não veio daquele diff. O conserto segue o do "Nova spec": guardar quem abriu e passar
  `onCloseAutoFocus` ao `DiscardProposalDialog`.
- **A43 — O foco do teclado cai no `body` quando o poll move o card focado.** Visto no reteste da `ui-ux-polish`,
  com o foco em "Parar: <card>" enquanto o executor de teste levava o card de Análise para Testando. Médio para quem
  usa teclado. Não foi comparado com `main`.
- **A44 — Ciclo ou descoberta inexistente mostra o 404 do board.** A página diz "Board não encontrado" e oferece
  "Voltar aos boards", num board que existe. Origem: `boards/(pages)/[id]/not-found.tsx` e a chave do board passada
  ao `notFoundIfMissing` em `cycles/[cycleId]/page.tsx:42` e em `discoveries/[discoveryId]/page.tsx:43`. Médio.
- **A45 — Achados baixos da `ui-ux-polish`.** Do `/test`: ⌘K abre a busca na página de 404 do board
  (`boards/(pages)/[id]/layout.tsx:17`); o link "‹ <pai>" tem 20 px de altura a 390 px (`Header.tsx`); a barra do
  ciclo com `rounded-full` perde a ponta em percentual baixo (`CycleSummary.tsx:108`); "Não prontas" tem rolagem
  própria e o título quebra em duas linhas (`NotReadyCards.tsx`). Do levantamento, continuam V15, V17, V19, V20 e
  V23. A seção 1.7 do `docs/features/ui-ux-polish/analyze/plan.md` guarda o resto da fila (V10, V13, V14, V16, V18,
  V21, V22, V24, V25, R12 a R14, crossfade do selo, landing), com duas candidatas a spec: alvos de toque no design
  system (V16, V18) e modo de exibição do quadro na URL (V25).
- **A46 — Nada impede que os barrels do design system voltem ao app.** A `ui-ux-polish` trocou os imports de
  `components/ui` e `components/form/hookform` por caminho direto para tirar o `react-day-picker` do chunk do quadro;
  o `optimizePackageImports` não resolveu. Uma regra do Biome (`noRestrictedImports` nos consumidores) trava isso.
- **A47 — O fade do card movido toca só no quadro.** A visão Lista também remonta a linha movida e ficou sem a
  animação, por decisão do `/develop` da `ui-ux-polish`.
- **A48 — R8: o valor do `AuthProvider` muda a cada render.** Ele carrega `signIn` e `signOut`, que são resultado de
  `useMutation` e mudam a cada render no TanStack Query 5.90, então um `useMemo` não ajuda. Resolver exige separar
  sessão e ações no contexto, o que muda o `useAuth` usado por `SignInForm`, `ApiAuthProvider`, `ProfileDropdown`,
  `useSignedInRedirect` e dois testes.

- **A49 — Rascunho de spec numa branch sem PR.** `origin/feat/board-dispatch-pause` tem dois commits só com
  `specs/features/board-dispatch-pause.md`, que diz esperar a pausa de ciclo da fatia 2 da `cycle-runs`. A spec não
  está em `main` nem no backlog. Recomendação: trazer para `specs/` como `proposed` numa PR de specs, ou apagar a
  branch.
- **A50 — Busca sem gatilho visível em três telas no celular.** Detalhe do card, detalhe do ciclo e Novo ciclo não têm a
  `BoardSectionNav`; no celular, sem teclado, não há como abrir a busca nessas telas. Decisão D2 do plano da
  `adicionar-uma-barra-de-pesquisa`. Pequeno.
- **A51 — Aviso de `node:crypto` no Edge Runtime no build da API.** O `import()` de `warnOnDisabledWebPush`
  (`apps/api/instrumentation.ts:95`) fica fora do bloco `NEXT_RUNTIME === "nodejs"` (`:151`). 🟡 do `/test` da
  `web-push-notifications`, sem commit depois. Pequeno.
- **A52 — Selo de limite de uso sem data quando o reset passa de 24 horas.** `CardTurnBadge.tsx:79` mostra só a hora;
  o detalhe do card (`nextStepOf.ts:68`) mostra data e hora. O `/review` da `usage-limit-pause` recomendou data e hora
  nesse caso e deixou para decisão.
- **A53 — Runner "Não pronto" contado como online.** O cabeçalho "Runners: N online" e as contagens em
  `NewCycleClient.tsx:157` e `BoardDiscoveriesClient.tsx:47` contam runner online e bloqueado como disponível. Só a copy
  erra; a API decide pelo `isRunnerAvailable`. Fora do corte pela decisão D10 da `runner-health-check`.
- **A54 — `/fix-checks` não existe, e o board de exemplo já liga o gatilho.** A PR #35 entregou o disparo `pr_checks`,
  mas nenhum repositório tem o comando: não está em `.claude/commands/`, `kit/.claude/commands/` nem `kit/commands/`, e
  `kit/apply.mjs:17` só copia `resolve-conflicts.md`. O `onChecksFailed` está comentado em `.kanban/board.yml:61` e
  `kit/.kanban/board.yml:63`, mas o repositório de exemplo do emulador liga o campo
  (`github-sample-repositories.ts:70`). O `/develop` e o `/test` daquela feature tiveram a escrita em `.claude/`
  recusada. É a fatia 2 da spec.
- **A55 — 🔒 sem registro no `PRE-PRODUCTION.md`.** `pr-checks-autofix`: o agente na nuvem precisa de `gh` com leitura de
  Actions (o próprio plano pedia o registro); ponta a ponta com PR e webhook reais. `usage-limit-pause`: o formato real
  da mensagem de limite da CLI. `runner-health-check`: o `503 RUN_EXECUTOR_UNAVAILABLE` literal e o launchd depois de
  reiniciar. Recomendação: o próximo `/spec --sync` ou `/test` que tocar esses arquivos acrescenta as linhas.
- **A56 — A PR #39 repete o padrão do A31.** Ela traz `specs/features/melhorar-os-elementos-visuais-no.md`, que `main`
  não conhece, e fecha o A16. Recomendação: rodar `/spec --sync melhorar-os-elementos-visuais-no` na branch dela antes
  do merge.
- **A57 — Cópias do kit já divergem.** `kit/commands/mediate.md` tem uma frase sobre a PR do `get_card` que
  `.claude/commands/mediate.md:8` não tem. Registrado na `kit-updates`, que é quem cria o teste de sincronia.
- **A58 — Achados baixos da `runner-sandbox`.** O relatório da etapa recusada repete "O board pede sandbox" em duas
  frases seguidas (`apps/runner/src/report.ts:20-21` e `run-job.ts:107-108`) e manda ver o log local, que nada acrescenta
  nessa recusa. A lista de domínios da Configuração usa `text-[13px]` e `break-all`
  (`BoardSandboxSummary.tsx:33`), que corta o domínio no meio a 390 px. A página `BoardSettingsClient` não tem teste
  com a seção nova; foi percorrida só no browser. Pequeno.
- **A59 — Brechas de leitura e de versão fora do corte da `runner-sandbox`.** Runner anterior ao sandbox pega o job de
  um board com sandbox e roda sem ele (`runner-job.ts:39-42` manda o bloco, e nada recusa o claim); o aviso aparece só
  na nota de fim (`runner-finish.ts:39`). O runner não confere a versão do Claude Code, e abaixo da 2.1.285 um
  `.claude/settings.json` do repositório soma `excludedCommands`, `allowWrite` e `allowedDomains` ao bloco do runner
  (registrado no `PRE-PRODUCTION.md`). `deniedReadPaths` (`apps/runner/src/sandbox.ts:95-108`) não cobre `repos/` e
  `worktrees/` de outros boards, nem `~/.claude/.credentials.json`, `~/.config/gh` e `~/.aws`; no Linux, com
  `github.com` liberado, a credencial da assinatura pode sair. Decisões em aberto 1, 2 e 4 do `review.md` da feature.
  Recomendação: uma spec só, antes de ligar o sandbox num board real.
- **A60 — Run local com os runners ocupados termina `no_runner`.** Desde a `runner-parallel-slots` (PR #49), o card
  diz que a etapa começa quando um runner terminar (`waitingRunnerBusy`,
  `packages/internationalization/translations/apps/app/pages/common/boards.ts:838`). A promoção conta o WIP da coluna,
  não as vagas dos runners (`pickPromotions`, `decide.ts:759`), e `findUnclaimed`
  (`apps/api/(shared)/lib/runner/runner-claim.ts:102-112`, chamado em `orchestrator.ts:709`) encerra com `no_runner` a
  run local que ninguém pegou em 4 minutos (`RUNNER_CLAIM_GRACE_MS`, `packages/kanban-contract/src/runner.ts:11` e
  `:26`), mesmo com o runner online e as vagas cheias. As duas retentativas padrão começam 30 s e 2 min depois
  (`run.ts:119-126`), e a etapa falha em cerca de 15 minutos. Lido no código em 2026-12-04, sem medição. Afeta o modo
  automático de hoje, e o aviso de "espera vaga" da `stage-executor-choice` depende da correção. Decisão de 2026-12-04:
  tarefa direta 22 do `BACKLOG.md`, antes da spec ou junto dela.
- **A61 — Specs sem ação continuam em "Não prontas".** `rejected` e `superseded` ficam em `specs/features/` como
  registro, para o `/spec` não repropor a mesma coisa, e o board mostra as duas em "Status fora do fluxo"
  (`notReadyGroups.ts:29-30`) sem nenhuma ação. Com três specs nesses status em 2026-12-04, a coluna parece travada.
  Decisão de 2026-12-04: tarefa direta 23 do `BACKLOG.md`, esconder ou recolher esses dois status.
- **A62 — Repositório sem CI nunca libera o merge pelo board.** `summarizeChecks`
  (`packages/kanban-contract/src/pullRequest.ts:494`) devolve `pending` quando o commit da cabeça não tem nenhum
  check, e `mergeRefusal` (`:659-666`) recusa o merge com `PULL_REQUEST_CHECKS_NOT_PASSING` enquanto o resumo não
  for `success`. O cliente do GitHub também descarta as suítes sem check run (`github-rest-client.ts:552`). Num
  repositório sem workflow, "Fazer merge" fica desabilitado para sempre e a etapa de PR não termina. Visto em
  2026-12-08 no idea-lab: a PR #9, aberta pela Graduação para registrar um descarte, parou ali; o idea-lab ganhou um
  workflow de check para contornar. Proposta: `pullRequest.requireChecks` no `board.yml`, com padrão `true`; com
  `false`, nenhum check conta como liberado, e um check que falha continua bloqueando. Tarefa direta 24 do
  `BACKLOG.md`; em 2026-12-08 virou a spec [`pr-merge-without-checks`](../../docs/features/pr-merge-without-checks/spec.md).
- **A63 — Card em descarte diz que vai para Concluído.** Na etapa de registro da `card-discard`, o card espera o
  merge da PR e, no merge, vai para Descartados (`finishDiscard`, `orchestrator.ts:514-522`). O detalhe do card
  continua com os textos da etapa de PR comum: "O card vai para Concluído depois do merge"
  (`packages/internationalization/translations/apps/app/pages/common/boards.ts:1095`), "Quando a PR for mergeada, o
  card vai para Concluído" (`:1153`) e a confirmação do merge (`:1179`). Visto em 2026-12-08 nos cards Cápsula do
  Tempo e Racha Casa do idea-lab. Os três textos precisam de uma versão para o card em descarte, que diga
  Descartados. Tarefa direta 25 do `BACKLOG.md`; em 2026-12-08 virou a spec
  [`discard-pr-copy`](../../docs/features/discard-pr-copy/spec.md).
- **A64 — Etapa seguinte falha porque o worktree da anterior ainda existe.** O agente chama `complete_stage` de
  dentro da sessão, e o board move o card e dispara a etapa seguinte na hora. Outro runner da mesma máquina, com o
  mesmo `worktrees/` (`apps/runner/src/config.ts:29`), pega o job antes de o primeiro remover o worktree, o que só
  acontece depois que a sessão termina (`apps/runner/src/run-job.ts:794-799`). O `worktreePlan`
  (`apps/runner/src/git.ts:23-59`) roda `git worktree prune`, que não remove worktree que ainda existe no disco, e
  o `git worktree add -B <branch>` recusa a branch: "fatal: 'idea/racha-casa' is already used by worktree". Visto em
  2026-12-08 no idea-lab: a Marca do Racha Casa falhou na primeira tentativa logo depois do SEO e passou na
  retentativa, 30 s depois. A pessoa vê "Falhou" na linha do tempo sem ter feito nada. Proposta: quando o `add`
  falhar por esse motivo e o worktree dono estiver no `worktrees/` deste runner sem job ativo, removê-lo e tentar
  de novo; com job ativo, esperar ele terminar. Tarefa direta 26 do `BACKLOG.md`.
- **A65 — Campo de comentário abaixo da dobra na página inteira do card.** 🟡 da rodada 3 do `/test` da
  `preciso-que-voce-faca-melhorias`, a 1280x700. A PR #47 pôs o histórico numa coluna lateral só no modo Modal; na
  página inteira, o bloco de atividade manteve `lg:sticky lg:top-4 lg:max-h-[calc(100dvh-10rem)]` e `min-h-80`
  (`ActivityPanel.tsx:7`), dentro do grid de `CardDetailClient.tsx:513-521`, com o campo no rodapé
  (`ActivityPanel.tsx:58`). Não remedido em 2026-12-09. Tarefa direta 27.
- **A66 — Aviso de sincronização do backlog diz "spec".** A `preciso-que-voce-faca-melhorias` trocou "spec" por
  "tarefa" em todo texto visível. A `backlog-sync-audit` (PR #62) trouxe depois três textos com "spec":
  `syncSummaryWithSuspects`, `syncSummaryWithOneSuspect` e o bloco `backlogAudit` (`title`, `titleOne`, `more`), em
  `packages/internationalization/translations/apps/app/pages/common/boards.ts:197-208`. O aviso fala de arquivos de
  `specs/`, que a regra deixou fora da troca, mas a pessoa lê "spec" na tela. Decisão com o usuário.
- **A67 — Resultado da correção de CI com push não tem registro próprio no card.** O `checksReport` com `pushed: true`
  chega à API, mas o app não o lê; o board grava sozinho só o caso "nada corrigível" (`orchestrator.ts:156-171`,
  `:293-294`). Quando há push, o resultado aparece pelo `post_update` e pelo relatório que o `/fix-checks` manda
  escrever (`kit/.claude/commands/fix-checks.md:76-86`). Decisão estacionada: esperar o primeiro uso real.

## Entregues

### `preciso-que-voce-melhore-a` — 2026-12-25

- **Como:** ciclo no board, com `analyze`, `develop`, `review` e `test` em
  `docs/features/preciso-que-voce-melhore-a/`; branch `feat/preciso-que-voce-melhore-a`, ainda sem PR. Spec arquivada em
  [`docs/features/preciso-que-voce-melhore-a/spec.md`](../../docs/features/preciso-que-voce-melhore-a/spec.md).
- **Conferido:** trilha única (`apps/app/shared/components/ui/PageTrail.tsx:44`, usada em `apps/app/shared/components/ui/Header.tsx:31`,
  `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardBreadcrumb.tsx:29` e `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/DetailOverlayTrail.tsx:45`, esta montada em `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/DetailOverlay.tsx:80`);
  esteira e colunas (`apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardColumns.tsx:368`, `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardColumn.tsx:204`); início no menu
  (`apps/app/shared/components/ui/MobileNavMenu.tsx:93`) e nome do app (`apps/app/shared/components/ui/Navbar.tsx:36`). `/test`: 15 critérios aprovados, nenhum
  reprovado.
- **Sem verificação:** erro 500 e esqueletos, gesto diagonal e barra de endereço em aparelho real, leitor de tela e
  arraste com mouse.
- **Deriva:** nenhuma no corte. Ficaram dois achados nos avisos do celular, de severidade média e baixa.
### `unattended-board-clock` — 2026-12-25

- **Como:** pipeline em modo board na branch `feat/unattended-board-clock`; arquivada com `git mv` em
  [`docs/features/unattended-board-clock/spec.md`](../../docs/features/unattended-board-clock/spec.md). PR ainda não aberta.
- **Corte conferido no código e no `/test`:** `claim` e heartbeat movem, em `after()`, os boards com execução ativa do
  dono do runner (`apps/api/app/(routes)/runner/claim/route.ts`, `runner/runs/[runId]/heartbeat/route.ts`); a trava de
  um minuto e a conferência de PRs ficam em `apps/api/(shared)/lib/orchestrator/board-clock.ts`; o cron de agendas
  varre os boards ativos (`apps/api/app/(routes)/cron/cycle-schedules/route.ts`).
- **`/test`:** 14 de 14 critérios aprovados, e2e 25 de 25. Os itens que só a produção mostra (`after()` na Vercel,
  painel do Firebase, cota esgotada) ficam 🔒.
- **Deriva:** um runner ocioso faz 3 leituras por consulta, uma acima do teto de 2 da `firestore-read-budget`, feita
  depois da resposta (2.160 por dia, calculado).
### `stage-verify-command` — 2026-12-25

- **Como:** pipeline em modo board na branch `feat/stage-verify-command`; arquivada com `git mv` em
  [`docs/features/stage-verify-command/spec.md`](../../docs/features/stage-verify-command/spec.md). PR ainda não aberta.
- **Corte conferido no código:** `verify` opcional por etapa (`packages/kanban-contract/src/boardConfig.ts:155`), comando
  congelado na execução pelo orquestrador (`apps/api/(shared)/lib/orchestrator/decide.ts:177`), rodado pelo runner no
  `complete_stage` (`apps/runner/src/stage-gate.ts`), com duas falhas virando `needs_rework` ou `failed`
  (`apps/api/(shared)/lib/agent-contract/stage-verification.ts:19`), resultado no relatório
  (`CardEventItem.tsx:329`) e comando na tabela de etapas (`BoardStagesTable.tsx:58`). Os sete itens estão no código.
- **Placar do `/test`:** 14 de 14 critérios; app 2178, api 2782, runner 494, kanban-contract 979, i18n 33,
  `test:emulator` 221 e e2e 25. Os critérios de 1 a 9 se apoiam na medição da primeira passada com runner e `claude -p`
  reais; o mascaramento de segredo só tem teste unitário.
- **🔒 sem medição:** nenhum critério. A duração do gate com duas vagas no mesmo runner não foi medida.
- **Deriva:** nenhuma no corte. A spec declarava `depends_on: [stage-push-check]`; a entrega não precisou dela, e ela
  segue sem construção.
### `stage-push-check` — 2026-12-25

- **Como:** pipeline em modo board na branch `feat/stage-push-check`; arquivada com `git mv` em
  [`docs/features/stage-push-check/spec.md`](../../docs/features/stage-push-check/spec.md). PR ainda não aberta.
- **Corte conferido no código e no `/test`:** o hook de `complete_stage` recusa `success` com commit ou arquivo fora do
  remoto e diz o que falta; depois de três recusas fecha com aviso, ou como `failed` em ciclo
  (`apps/runner/src/protected-branch-hook.ts:218`, `apps/runner/src/unpushed-work.ts:88`); só execução de card entra
  (`apps/runner/src/run-job.ts:470`); o aviso é guardado pela API (`apps/api/(shared)/lib/card-events.ts:135`) e
  aparece no relatório (`apps/app/.../boards/(components)/UnpushedWorkNotice.tsx`).
- **Placar do `/test`:** 20 critérios aprovados e nenhum reprovado; runner 492, api 2764, app 2175, kanban-contract
  967, `test:emulator` 221. `updatedInput` por HTTP e push com sandbox medidos com o CLI real.
- **🔒 sem medição:** runner novo com API antiga; sandbox em Linux.
- **Deriva:** o escopo ganhou `apps/app`, `packages/sdk` e `packages/internationalization`, já refletidos no `area` da
  spec. Fora do corte: o aviso aparece só no relatório, sem selo no quadro nem no painel da PR.
### `agent-config-from-base` — 2026-12-24

- **Como:** pipeline em modo board, dentro de um ciclo, na branch `feat/agent-config-from-base`; arquivada com `git mv`
  em [`docs/features/agent-config-from-base/spec.md`](../../docs/features/agent-config-from-base/spec.md). PR ainda não
  aberta.
- **Corte conferido no código, 6 de 6:** `allow` da base e `deny` somado dos dois lados (`resolvePermissions`,
  `apps/runner/src/run-job.ts`); `settings.json`, hooks e `.mcp.json` repostos da base e citados no log
  (`restoreAgentConfig`, `apps/runner/src/agent-config.ts`); lista de caminhos em
  `packages/kanban-contract/src/sensitivePaths.ts`; marca `sensitive` em
  `apps/api/(shared)/lib/branch-changes/branch-changes-present.ts`; aviso no card (`CardSensitiveChanges.tsx`) e na
  confirmação do merge (`CardPullRequest.tsx`).
- **Placar do `/test`, rodada 2:** 20 critérios aprovados, 0 reprovados; app 2197, api 2762, emulador 221, runner 493,
  kanban-contract 982, i18n 33, e2e 25. A rodada 1 reprovou a confirmação do merge em 390x667, corrigida antes desta.
- **🔒 sem medição:** rolagem por toque na confirmação do merge.
- **Deriva:** os arquivos são repostos a partir do merge-base, enquanto `allow` e `deny` são lidos da ponta da base.
- **Aberto:** com a confirmação rolada até o fim, a volta do Tab deixa o link focado fora da vista
  (`CardPullRequest.tsx`); o contorno de foco dos links sensíveis aparece cortado (`SensitiveChangesNotice.tsx`). Fora
  do corte: um comando do projeto com `allowed-tools: Bash` libera o Bash na sessão.
### `draft-revision-request` — 2026-12-24

- **Como:** pipeline em modo board, dentro de um ciclo, na branch `feat/draft-revision-request`; arquivada com `git mv` em
  [`docs/features/draft-revision-request/spec.md`](../../docs/features/draft-revision-request/spec.md). PR ainda não aberta.
- **Corte conferido no código e no `/test`:** "Pedir mudança" no rascunho pronto, só para quem dispara etapas
  (`cardRunActions.revise` em `packages/kanban-contract/src/run.ts`, `SpecDraftDetail.tsx`); texto obrigatório no diálogo
  de disparo (`TriggerStageDialog.tsx`); recusa `CARD_DRAFT_FEEDBACK_REQUIRED` (`draftFeedbackRefusal` em
  `apps/api/(shared)/lib/orchestrator/decide.ts`); trecho "Spec que já existe na branch" em `kit/commands/spec.md`.
- **Placar do `/test`:** api 2772, app 2179, kanban-contract 973, emulador 221, runner 466, e2e 25; typecheck e
  `pnpm check` sem erro. 16 critérios: 13 aprovados e 3 parciais, sem reprovado. A primeira passada reprovou o rótulo do
  Aprovar cortado no detalhe sobre o quadro; corrigido e medido de novo.
- **🔒 sem medição:** agente real editando a spec e seguindo a precedência do pedido; pedido herdado em rodada de limite
  de uso e "Continuar", aceite de proposta e rascunho de sugestão (só teste unitário).
- **Deriva:** além do corte, o pedido acompanha a rodada que volta do limite de uso ou continua a sessão. O "Rodar de
  novo" sem texto depois de uma rodada de pedido não leva o pedido anterior, por decisão do plano.
### `unblock-on-delivery` — 2026-12-24

- **Como:** pipeline em modo board, dentro de um ciclo, na branch `feat/unblock-on-delivery`; arquivada com `git mv` em
  [`docs/features/unblock-on-delivery/spec.md`](../../docs/features/unblock-on-delivery/spec.md). PR ainda não aberta.
- **Corte conferido no código e no `/test`:** o merge enfileira a entrega na mesma transação
  (`apps/api/(shared)/repositories/card.repository.ts`, `updatePullRequest`) e a fila relê o backlog, avisa
  `card_released` e dispara os cards marcados com o gatilho `dependency`
  (`apps/api/(shared)/lib/orchestrator/release.ts`); a aprovação também processa a fila
  (`apps/api/app/(routes)/boards/[id]/cards/[slug]/spec/approve/route.ts`); a marca exige a permissão de disparo
  (`apps/api/app/(routes)/boards/[id]/cards/[slug]/start-on-release/route.ts`) e a tela mostra quem marcou
  (`StartOnReleaseControl.tsx`, em `apps/app`).
- **Placar do `/test`:** api 2806, app 2190, kanban-contract 980, i18n 33, `test:emulator` 224, e2e 25; typecheck e
  `pnpm check` sem erro. Fluxo percorrido no produto em claro, escuro e 390 px.
- **🔒 sem medição:** evento `Pull request` do GitHub App em produção (`docs/PRE-PRODUCTION.md`), tempo da função na
  Vercel e a limpeza da marca ao mover, descartar ou reabrir.
- **Deriva:** nenhuma no corte. Aberto fora do corte: o quadro sem execução ativa não mostra mudança externa sem
  recarregar (`useListBoardCards.tsx`).
### `request-split-into-specs` — 2026-12-24

- **Como:** pipeline em modo board na branch `feat/request-split-into-specs`; arquivada com `git mv` em
  [`docs/features/request-split-into-specs/spec.md`](../../docs/features/request-split-into-specs/spec.md). PR ainda não
  aberta.
- **Corte conferido no código e no `/test`:** o critério de divisão está em `kit/commands/spec.md:66` (kit 10); o
  `complete_stage` recebe de 2 a 6 partes (`packages/kanban-contract/src/requestSplit.ts:13`,
  `apps/api/(shared)/lib/agent-contract/agent-tools.ts:203`); os rascunhos ligados saem de
  `apps/api/(shared)/lib/split-drafts.ts:180`, pela rota
  `apps/api/app/(routes)/boards/[id]/cards/[slug]/split/route.ts:24`, que exige `trigger`; o `depends_on` das partes é
  conferido com `apps/api/(shared)/lib/split-dependencies.ts:9`.
- **Placar do `/test`:** 19 critérios aprovados e 1 não verificado; api 2793, app 2189, emulador 223,
  kanban-contract 985, runner 466, i18n 33, sdk 16; e2e 25 de 25.
- **🔒:** o julgamento do agente sobre quando dividir (pedido pequeno sem pergunta) só se confere com um `claude -p`
  real.
- **Deriva:** nenhuma encontrada.
### `comment-attachments` — 2026-12-24

- **Como:** pipeline em modo board, dentro de um ciclo, na branch `feat/comment-attachments`; arquivada com `git mv` em
  [`docs/features/comment-attachments/spec.md`](../../docs/features/comment-attachments/spec.md). PR ainda não aberta.
- **Corte conferido no código e no `/test`:** até três imagens por comentário e por pedido de refazer
  (`packages/kanban-contract/src/commentAttachments.ts:5`); a rota de comentário exige a permissão de disparo para
  anexar e aceita só imagem (`apps/api/app/(routes)/boards/[id]/cards/[slug]/comments/route.ts:34-55`); `get_card`
  lista os anexos não expirados (`apps/api/(shared)/lib/agent-contract/agent-card-view.ts:145`) e `get_attachment`
  só acha os do card da execução (`apps/api/(shared)/lib/agent-contract/agent-tools.ts:203`); apagar o comentário
  apaga as imagens (`.../cards/[slug]/events/[eventId]/route.ts:105`); a retenção alcança card sem capa
  (`apps/api/(shared)/lib/artifact-retention.ts:97`); arquivo nunca ligado é removido pela rotina diária
  (`apps/api/(shared)/lib/upload-cleanup.ts:57`).
- **Placar do `/test`:** 20 de 20 critérios; api 2801, app 2189, `test:emulator` 223, i18n 33; typecheck e
  `pnpm check` sem erro; e2e 25 de 25 na segunda rodada (a primeira teve uma falha instável em
  `apps/e2e/tests/boardFlow.spec.ts:245`).
- **🔒 sem medição:** URL assinada e CSP do Storage real, colar e arrastar do sistema operacional, toque em aparelho
  físico.
- **Deriva:** a linha `kit/` do impacto por camada não foi entregue: a regra do modo board do kit e a deste
  repositório não citam as imagens do `feedback`, e o `KIT_VERSION` não subiu. O `docs/board/CONTRACT.md` foi
  atualizado. Não faz parte do corte.
### `pr-review-turn` — 2026-12-24

- **Como:** pipeline em modo board, dentro de um ciclo, na branch `feat/pr-review-turn`; arquivada com `git mv` em
  [`docs/features/pr-review-turn/spec.md`](../../docs/features/pr-review-turn/spec.md). PR ainda não aberta.
- **Corte conferido no código e no `/test`:** selo de review no quadro e na Lista (`PullRequestReviewBadge.tsx`, usado em
  `BoardCardItem.tsx:242` e `BoardListView.tsx:146`); vez da pessoa com mudanças pedidas
  (`packages/kanban-contract/src/run.ts`, `hasRequestedChanges`; `cardTurnStatus.ts`, motivo `review`); confirmação do
  merge nomeia quem pediu (`CardPullRequest.tsx`); aviso `pr_reviewed` sem o autor e sem bot, com preferência
  (`board-notifications.ts`, `notifyPullRequestReviewed`); linha do tempo uma vez por review
  (`pull-request-reviews.ts`, `recordPullRequestReview`).
- **Placar do `/test`:** 15 critérios verificados, nenhum falho; contrato 978, api 2776, app 2193, `test:emulator` 222,
  i18n 33, e2e 25. Claro, escuro e 390 px conferidos.
- **🔒 sem medição:** entrega real do GitHub (formato do payload) e app antigo com API nova. O evento
  `Pull request review` segue por assinar no GitHub App (`docs/PRE-PRODUCTION.md`, T4).
- **Deriva:** nenhuma no corte. Abertos, médios: na Lista o selo da spec "Aprovada" fica ao lado do selo da review
  "Aprovada"; os nomes da confirmação do merge ficam fora da descrição do diálogo.
### `cycle-queue-edit` — 2026-12-24

- **Como:** pipeline em modo board, dentro de um ciclo, na branch `feat/cycle-queue-edit`; arquivada com `git mv` em
  [`docs/features/cycle-queue-edit/spec.md`](../../docs/features/cycle-queue-edit/spec.md). PR ainda não aberta.
- **Corte conferido no código e no `/test`:** estado `removed` e regras de mover e tirar em
  `packages/kanban-contract/src/cycle.ts` (`editCycleQueue`, `keptCycleItems`, `cycleBusySlugs`); rota
  `POST /boards/:id/cycles/:cycleId/queue` com a permissão `trigger`
  (`apps/api/app/(routes)/boards/[id]/cycles/[cycleId]/queue/route.ts`), gravada na mesma transação do avanço
  (`apps/api/(shared)/repositories/cycle.repository.ts`); coluna "Fila" e confirmação com aviso de dependentes
  (`CycleQueue.tsx`, `RemoveCycleItemDialog.tsx`); atividade em `apps/api/(shared)/lib/cycle-detail.ts`; contadores e
  checagem de ocupado ignoram a tarefa tirada. Os oito itens do corte estão implementados.
- **Placar do `/test`:** 16 critérios aprovados; `pnpm test` do root verde (api 2775, emulador 224, app 2190,
  kanban-contract 975, runner 466, i18n 33, sdk 16); e2e com 25 cenários; claro, escuro e 390 px conferidos.
- **🔒 sem medição:** nenhum critério. Safari, Firefox, toque real e leitor de tela real ficaram sem conferência.
- **Deriva:** nenhuma no corte.
### `push-preferences` — 2026-12-24

- **Como:** pipeline em modo board, dentro de um ciclo, na branch `feat/push-preferences`; arquivada com `git mv` em
  [`docs/features/push-preferences/spec.md`](../../docs/features/push-preferences/spec.md). PR ainda não aberta.
- **Corte conferido no código e no `/test`:** preferência `push` por tipo e `quietHours` com fuso pelo nome
  (`packages/sdk/src/types/notification/notification.ts`); filtro por tipo e horário antes do envio
  (`apps/api/(shared)/lib/push-preferences.ts`, `board-notifications.ts`); título, corpo e link do push pelo mesmo
  `describeNotification` e `notificationPath` do sino (`push-notifications.ts`); início igual ao fim recusado
  (`apps/api/(shared)/validation/account.schema.ts`); duas chaves por tipo e os três estados da coluna na conta
  (`NotificationTypeSwitches.tsx`). Os sete itens estão implementados.
- **Placar do `/test`:** api 2815 e 221 de emulador, app 2189, kanban-contract 965, sdk 22, i18n 33, e2e 25, typecheck
  e `pnpm check` limpos. 26 critérios passaram.
- **🔒 sem medição:** push chegando num aparelho real e o toque abrindo o endereço.
- **Deriva:** nenhuma no corte. Aberto fora do corte: sem dispositivo, a descrição da seção de push cita uma coluna que
  ainda não está na tela.
### `delivery-revert` — 2026-12-24

- **Como:** pipeline em modo board, dentro de um ciclo, na branch `feat/delivery-revert`; arquivada com `git mv` em
  [`docs/features/delivery-revert/spec.md`](../../docs/features/delivery-revert/spec.md). PR ainda não aberta.
- **Corte conferido no código e no `/test`:** regra de quando a ação é oferecida, pedido repetido, motivo de até 300
  caracteres e dependentes declarados (`packages/kanban-contract/src/deliveryRevert.ts`); mutation `revertPullRequest`
  (`apps/api/(shared)/lib/github/github-rest-client.ts`); rotas `pull-request/revert`, `/merge` e `/sync`; painel da PR
  de revert, confirmação e selo "Revertida" no app; entrega revertida continua contada e marcada nos Números do fluxo
  (`packages/kanban-contract/src/flowMetrics.ts`); sync do backlog não move o card revertido.
- **Placar do `/test`:** api 2792, app 2190, kanban-contract 991, `test:emulator` 222, i18n 33, e2e 25/25; typecheck e
  `pnpm check` sem erro. 17 critérios aprovados.
- **🔒 sem medição:** permissões do App, erro de conflito e PR com `.github/workflows/` no GitHub real; segundo revert
  com a branch antiga. Pendência em `docs/PRE-PRODUCTION.md`.
- **Deriva:** nenhuma no corte. Aberto: o foco cai no `body` ao fechar o diálogo de confirmação.
### `run-steering` — 2026-12-23

- **Como:** pipeline em modo board na branch `feat/run-steering`; arquivada com `git mv` em
  [`docs/features/run-steering/spec.md`](../../docs/features/run-steering/spec.md). PR ainda não aberta.
- **Corte conferido no código:** os cinco itens estão implementados. Ação "Enviar ao agente agora" e selo de entrega
  (`CardActivityPanel.tsx:78-99`, `CommentDeliveryBadge.tsx`); heartbeat devolve as mensagens pendentes
  (`runner/runs/[runId]/heartbeat/route.ts:15-66`) e o runner as escreve na entrada da sessão
  (`apps/runner/src/live-messages.ts`, `session.ts:157-159`); o registro da sessão ganhou o evento `message`
  (`session-log.ts:235-242`); o envio ao vivo exige papel que dispara etapa
  (`boards/[id]/cards/[slug]/comments/route.ts:48-54`); o não entregue volta no `feedback.comments`
  (`agent-card-view.ts`, `feedbackOf`).
- **Placar do `/test`:** 17 de 17 critérios; api 2794, emulador 223, app 2185, runner 487, kanban-contract 965;
  e2e 25 de 25; envio real medido com `claude` 2.1.356.
- **🔒:** botão "Continuar" depois do limite de turnos com CLI real; envio por `viewer` e execução na nuvem ao vivo;
  anúncio por leitor de tela; contraste dos selos em número.
- **Deriva:** nenhuma no corte.
### `spec-overlap-warning` — 2026-12-23

- **Como:** pipeline em modo board, dentro de um ciclo, na branch `feat/spec-overlap-warning`; arquivada com `git mv` em
  [`docs/features/spec-overlap-warning/spec.md`](../../docs/features/spec-overlap-warning/spec.md). PR ainda não aberta.
- **Corte conferido no código e no `/test`:** `findSimilarSpecs` compara termos do título e do pedido
  (`packages/kanban-contract/src/similarSpecs.ts`, com teste em `packages/kanban-contract/__tests__/similarSpecs.test.ts`);
  o diálogo de nova tarefa lista até três cards com link em nova aba e não bloqueia a criação
  (`SimilarSpecs.tsx` e `NewSpecDialog.tsx` em `apps/app`).
- **Placar do `/test`:** app 2179, api 2761, kanban-contract 977, i18n 33, `test:emulator` 221; typecheck e `pnpm check`
  sem erro; e2e 25 de 25 na segunda rodada (a primeira teve uma falha em `boardFlow.spec.ts`, fora do diff). Claro,
  escuro e 390 px conferidos.
- **🔒 sem medição:** diálogo escondido para quem não pode disparar etapas, fala do leitor de tela, requisições com
  execução ativa.
- **Deriva:** a comparação é contra os cards do board, que já cobrem as specs do índice. Arquivo que o sync pulou não
  tem card e fica fora da lista.
### `failure-diagnosis` — 2026-12-23

- **Como:** pipeline em modo board, dentro de um ciclo, na branch `feat/failure-diagnosis`; arquivada com `git mv` em
  [`docs/features/failure-diagnosis/spec.md`](../../docs/features/failure-diagnosis/spec.md). PR ainda não aberta.
- **Corte conferido no código e no `/test`:** `describeFailure` mapeia motivo de fim e erro da CLI para causa e ação
  (`packages/kanban-contract/src/failure.ts`); o runner envia `cliError` no `complete_stage` (`apps/runner/src/run-job.ts`)
  e a API guarda o campo na execução e no `lastRun` (`apps/api/(shared)/mappers/run.mapper.ts`); o card falho mostra a
  faixa com a ação em destaque (`boards/(components)/CardFailureNotice.tsx`), e a lista de execuções repete a causa
  (`cardRunLabels.ts`).
- **Placar do `/test`:** 16 de 17 critérios; app 2195, api 2766, runner 474, kanban-contract 988, i18n 33,
  `test:emulator` 221; typecheck e `pnpm check` sem erro. Campo `error` medido com `claude` 2.1.356.
- **🔒 sem medição:** nenhum critério. Não foram rodados `pnpm e2e`, o `?run=` em `build && start` nem o caminho do
  runner até o card (coberto por teste unitário).
- **Deriva:** a spec falava em `subtype`; o erro vem no `error` da mensagem do assistente e ficou em `cliError`. Aberto:
  execução que morre antes de a sessão abrir (clone, instalação) ainda oferece "Ver registro da sessão"
  (`boards/(components)/cardFailure.ts`, `mayHaveSessionLog`).
### `chat-webhook-notifications` — 2026-12-23

- **Como:** pipeline em modo board na branch `feat/chat-webhook-notifications`; arquivada com `git mv` em
  [`docs/features/chat-webhook-notifications/spec.md`](../../docs/features/chat-webhook-notifications/spec.md). PR ainda não aberta.
- **Corte conferido no código e no `/test`:** quatro rotas com `configure` e registro na atividade
  (`apps/api/app/(routes)/boards/[id]/chat-webhook/route.ts`); só hosts do Discord
  (`packages/kanban-contract/src/chatWebhook.ts`); envio sem seguir redirecionamento, com limite de 5 s e menções
  desligadas (`apps/api/(shared)/lib/chat-webhook/discord-send.ts`); envio depois da resposta em
  `apps/api/(shared)/lib/board-notifications.ts`; seção na Configuração com eventos, teste e último erro.
- **Placar do `/test`:** 17 critérios aprovados, 1 não verificado; api 2828, app 2203, `test:emulator` 222,
  kanban-contract 986; typecheck e `pnpm check` sem erro.
- **🔒 sem medição:** efeito num webhook real do Discord.
- **Deriva:** a spec previa nenhum impacto em `packages/kanban-contract`; o schema da configuração foi para lá, hipótese
  que ela própria admitia.
### `board-health-view` — 2026-12-23

- **Como:** pipeline em modo board, dentro de um ciclo, na branch `feat/board-health-view`; arquivada com `git mv` em
  [`docs/features/board-health-view/spec.md`](../../docs/features/board-health-view/spec.md). PR ainda não aberta.
- **Corte conferido no código e no `/test`:** `stalledCards` no contrato calcula o último movimento, com limite de 1, 3,
  7 ou 14 dias e padrão 3 (`packages/kanban-contract/src/stalledCards.ts`); a página Números mostra "Cards sem
  movimento", agrupados por estado e com link para o card (`apps/app/.../boards/(components)/StalledCards.tsx`,
  `stalledCardGroups.ts`); só leitura, sem notificação, sem mudança em API ou SDK.
- **Placar do `/test`:** 12 critérios ✅ e 2 🔒; app 2195, api 2761, kanban-contract 974, runner 466, i18n 33,
  `test:emulator` 221; typecheck e `pnpm check` sem erro; claro, escuro e celular conferidos. `pnpm e2e` não rodado.
- **🔒 sem medição:** card saindo da lista com etapa disparada ao vivo e visão do papel de leitura.
- **Deriva:** nenhuma no corte. Abertos: título espremido com nome de coluna muito longo (`StalledCards.tsx:162`);
  troca de período perdida quando o limite é clicado durante a navegação (`BoardMetricsClient.tsx:144`); resposta sem
  disparo e escalada por checks não contam como movimento.

### `run-permission-denials` — 2026-12-20

- **Como:** pipeline em modo board na branch `feat/run-permission-denials`; arquivada com `git mv` em
  [`docs/features/run-permission-denials/spec.md`](../../docs/features/run-permission-denials/spec.md). PR ainda não aberta.
- **Corte conferido no código e no `/test`:** o runner envia cada negação da sessão principal e dos subagentes como
  evento `denial` (ferramenta, trecho mascarado, `blockedBy`, regra de `allow` exata), deduplicado por `tool_use_id`
  (`apps/runner/src/session-log.ts`, `apps/runner/src/permission-denial.ts`); a execução ganhou a contagem
  `permissionDenials` pelo heartbeat e pelo `finish`; a nota de fim e o `failureSummary` citam a contagem; o card mostra
  "Permissões negadas" com botão de copiar a regra, e o bloqueio do runner e do repositório aparece sem sugestão.
- **Placar do `/test`:** runner 466, app 2117, api 2754, kanban-contract 928, i18n 33, `test:emulator` 221 pela
  `pnpm stack:run`; typecheck sem erro. Formato real do `permission_denied` medido com `claude` 2.1.353; regra copiada
  liberou o comando; claro, escuro e 390 px conferidos.
- **🔒 sem medição:** execução viva com a frase "saíram do registro", nota de `finish` fora dos testes de rota, papel
  `viewer` na tela, sessão com mais de 600 eventos, subagente real.
- **Deriva:** nenhuma no corte. Aberto fora do corte: recusa por hook vira sugestão de regra que já estava no allow
  (`apps/runner/src/session-log.ts`).
### `stage-duration-forecast` — 2026-12-20

- **Como:** pipeline em modo board, dentro de um ciclo, na branch `feat/stage-duration-forecast`; arquivada com `git mv` em
  [`docs/features/stage-duration-forecast/spec.md`](../../docs/features/stage-duration-forecast/spec.md). PR ainda não aberta.
- **Corte conferido no código e no `/test`:** mediana e p80 (nearest-rank) das últimas 20 runs com sucesso por etapa, com
  mínimo de 5 amostras (`packages/kanban-contract/src/stageEstimate.ts`: `STAGE_ESTIMATE_MIN_SAMPLES`,
  `computeStageEstimates`, `cycleForecast`); rota `GET /boards/:id/stage-estimates`; faixa "costuma levar X–Y min" no diálogo
  de disparo; previsão de término no Andamento do ciclo, que some quando uma etapa pendente não tem amostras.
- **Placar do `/test`:** app 2136, api 2751, kanban-contract 944, i18n 33; `pnpm stack:run pnpm test` com `test:emulator`
  saiu 0; typecheck e `pnpm check` sem erro. Faixa e previsão conferidas na tela em claro, escuro e 390 px.
- **🔒 sem medição:** 503 `STAGE_ESTIMATES_INDEX_MISSING` na tela e papel `view` com segunda conta (só teste de rota).
  O índice `run (boardId, finishedAt desc)` segue por publicar em produção (`docs/PRE-PRODUCTION.md`).
- **Deriva:** a estimativa saiu numa rota própria, e não num campo da resposta do ciclo ou do board como a spec sugeria,
  para não somar até 200 leituras a cada poll.

### `followup-suggestions` — 2026-12-19

- **Como:** pipeline em modo board na branch `feat/followup-suggestions`; arquivada com `git mv` em
  [`docs/features/followup-suggestions/spec.md`](../../docs/features/followup-suggestions/spec.md). PR ainda não aberta.
- **Corte conferido no código e no `/test`:** `complete_stage` aceita até cinco `suggestions` com título e texto
  (`packages/kanban-contract/src/agentContract.ts`); o relatório mostra "Tarefas sugeridas" com "Criar rascunho" e
  "Dispensar", e a escolha entra na linha do tempo; as rotas `suggestions/draft` e `suggestions/dismiss` exigem
  `trigger` (leitor recebe `403 BOARD_ROLE_INSUFFICIENT`) e reservam a sugestão antes de criar o rascunho; o rascunho mostra
  o card de origem; `create_card` saiu do contrato; o kit passou para a versão 9.
- **Placar do `/test` (terceira rodada):** app 2085, api 2738, kanban-contract 918, i18n 33, `test:emulator` 218 pela
  `pnpm stack:run`; typecheck e `pnpm check` sem erro. A âncora do link de origem, que caía no fim da lista na rodada 2,
  chega ao relatório em dev, em 1280 e 390 px, nos dois temas.
- **🔒 sem medição:** âncora em build de produção, `get_card` e `complete_stage` com token de execução real, erro de
  rede numa decisão, um `/review` real terminando com sugestão no card.
- **Deriva:** nenhuma no corte. Abertas fora do corte: falha do `giveBack` dentro do `catch` de `draftFromSuggestion` e
  `decidedKeyRef` preso quando a mutação falha.

### `card-live-activity` — 2026-12-19

- **Como:** pipeline em modo board na branch `feat/card-live-activity`; arquivada com `git mv` em
  [`docs/features/card-live-activity/spec.md`](../../docs/features/card-live-activity/spec.md). PR ainda não aberta.
- **Corte conferido no código e no `/test`:** o heartbeat grava `lastAction` mascarado na execução, sem leitura extra por
  card (`run-session.repository.ts`, `card-live-activity.ts`); a lista de cards devolve `meta.liveActivity`; o Quadro e a
  Lista mostram a linha truncada com o tempo (`CardLiveActivity.tsx`); ação de subagente aparece marcada; a linha some ao
  fim ou ao parar a execução; nome acessível e layout íntegro a 390 px, em tema claro e escuro.
- **Placar do `/test`:** 13 critérios aprovados, nenhum defeito alto; api 2727, app 2072, i18n 33, kanban-contract 911;
  `test:emulator` 218.
- **🔒 Não verificado:** latência real com runner de duas vagas e mascaramento pela UI (precisam de runner real).
- **Deriva:** nenhuma.

### `board-repo-setup` — 2026-12-18

- **Como:** pipeline em modo board na branch `feat/board-repo-setup`, card único em quatro fatias; arquivada com `git mv`
  em [`docs/features/board-repo-setup/spec.md`](../../docs/features/board-repo-setup/spec.md). PR ainda não aberta.
- **Corte conferido no código e no `/test`:** o wizard aceita `owner/nome` ou link, consulta a instalação com o JWT do App
  e mostra "Instalar o App"; o passo 2 detecta o que falta, gera o `board.yml` validado com o schema do contrato e abre a
  PR de preparo em `chore/agent-board-setup` com o preset do ai-tooling e as skills; o andamento mostra a adaptação, a
  checagem de referências, "Ver a PR" e "Fazer merge"; maintain prepara e admin cria o board.
- **Placar do `/test` (terceira rodada):** app 2016 (2018 no turbo), api 2695, i18n 33; `test:emulator` 215 pela
  `pnpm stack:run`; typecheck e `pnpm check` sem erro. O defeito do timer de "Seguir sem adaptar" saiu: o aviso apareceu
  20 ms depois do prazo, sem recarregar.
- **🔒 sem medição:** adaptação real contra o GitHub e o `/adapt-pipeline` num repositório real, `truncated`, cota com
  polling de 3 s, árvores sem token, `get_card` no run de setup, criar o board depois do merge (o fake não aplica o
  merge), aba em segundo plano.
- **Deriva:** o indicador diz "Passo 2 de 3" para o admin que cria o board, e o título do andamento é igual em
  `adapting` e `ready`. O corte previa "Criar board" como passo 3 rotulado. Achados médios, sem bloqueio.

### `fila-de-runners-hoje-eu` — 2026-12-18

- **Como:** pipeline em modo board na branch `feat/fila-de-runners-hoje-eu`; arquivada com `git mv` em
  [`docs/features/fila-de-runners-hoje-eu/spec.md`](../../docs/features/fila-de-runners-hoje-eu/spec.md). PR ainda não aberta.
- **Corte conferido no código e no `/test`:** fila em `/runners/queue` com `GET/PUT /runners/queue`, posição
  gravada na execução e claim ordenado por ela; Runners e Tarefas agendadas na Configuração com redirect de
  Minhas credenciais; engrenagem e item no menu do usuário só dentro do board; notificação no modo escolhido;
  capa clicável; sem "Abrir em página inteira"; Mudanças acima de Atividade; troca de tema com View
  Transition; ícone de notificação por origem e nível.
- **`/test`:** 25 de 34 critérios ✅, 0 ❌, 9 🔒 (arraste com ponteiro real, leitor de tela, claim com runner
  de verdade, capa com imagem, notificação de outro board, Ctrl+clique, item de menu dentro do board, estado
  de erro da fila, navegador sem a API). Suítes: app 1999, api 2629, emulador 215.
- **Deriva:** a linha da fila mostra o slug do card e a chave da etapa, não o título e o nome da coluna. A
  implementação desviou da spec ("nome da tarefa"); fica como continuação, sem card ainda.

### `pr-preview-link` — 2026-12-14

- **Como:** pipeline em modo board na branch `feat/pr-preview-link`; arquivada com `git mv` em
  [`docs/features/pr-preview-link/spec.md`](../../docs/features/pr-preview-link/spec.md). PR ainda não aberta.
- **Corte, 3 de 3, conferido no código e no `/test`:** o webhook trata `deployment_status` pela cabeça de uma PR
  aberta e guarda um preview por ambiente, com estado e link (`environment_url`, com `target_url` como reserva); o
  card em Aguardando PR e o detalhe mostram link e estado, e um push troca o link; sem deployment, nada aparece.
- **Placar do `/test`:** api 2464 (7 testes novos), app 1870, kanban-contract 796, i18n 33; `test:emulator` 205 pela
  `pnpm stack:run`; `pnpm check` e typecheck sem erro. Os 12 critérios de aceite passam.
- **🔒 sem medição:** payload real de `deployment_status` de um provedor, `inactive` real com duas PRs no mesmo
  ambiente, clique abrindo a nova aba, papéis `viewer`, `operator` e `maintainer` na tela, foco por teclado no link do
  card.
- **Deriva:** `inactive` não apaga o preview, porque o GitHub o envia quando outra PR publica no mesmo ambiente.
  Fica de infra: assinar `Deployment status` e dar `Deployments: Read-only` ao GitHub App.
### `turn-limit-resume` — 2026-12-16

- **Como:** pipeline em modo board na branch `feat/turn-limit-resume`; arquivada com `git mv` em
  [`docs/features/turn-limit-resume/spec.md`](../../docs/features/turn-limit-resume/spec.md). PR ainda não aberta.
- **Corte, 5 de 5, conferido no código e no `/test`:** a execução guarda `sessionId` e `worktreeId` e o runner
  mantém o worktree em `turn_limit`; "Continuar" aparece ao lado de "Refazer" para quem dispara a etapa; a rota
  `continue` cria a execução presa ao runner com `--resume`; uma continuação por etapa, janela de 72 h, aplicadas
  no servidor; runner ou worktree ausente desabilita o botão com o motivo.
- **Placar do `/test`:** api 2475, runner 434, app 1873, kanban-contract 800, i18n 33; `test:emulator` 208 (via
  `stack:run`); typecheck e `pnpm check` sem erro. Quatro lacunas de teste fechadas.
- **🔒 sem medição:** `--resume` real do Claude, `--max-turns` na retomada, sandbox ligado, dois runners reais,
  prazo de 72 h com relógio real.
- **Deriva:** nenhuma no corte. Achados baixos: contraste do botão desabilitado em tema claro e falta de
  `aria-describedby`.
### `run-data-retention` — 2026-12-16

- **Como:** pipeline em modo board, dentro de um ciclo, na branch `feat/run-data-retention`; arquivada com `git mv`
  em [`docs/features/run-data-retention/spec.md`](../../docs/features/run-data-retention/spec.md). PR ainda não
  aberta.
- **Corte, 4 de 4, conferido no `/test`:** o cron diário `GET /cron/artifact-retention` apaga os prints de cards
  em Concluído e Descartados além do prazo, marca `artifact.expiredAt` e tira a capa; galeria e linha do tempo
  mostram "Print expirado"; `retention.imageDays` no `board.yml` (padrão 90, `0` desliga); card ainda no fluxo
  não perde nada.
- **Placar do `/test`:** app 1866, api 2466, kanban-contract 798, i18n 33; `test:emulator` 209 com
  `artifactRetention.emulator.test.ts` 4/4; `pnpm check` e typecheck sem erro. `pnpm test` na raiz parou em
  `api#test:emulator` por um emulador de Firestore alheio na porta 8080, sem defeito de código.
- **🔒 sem medição:** disparo do cron pela Vercel e exclusão em bucket real; miniatura de print vivo e capa na
  Lista (o CSP do app só libera imagem do Storage na porta 9199); prazo `0` só em teste unitário.
- **Deriva:** nenhuma no corte. Achado médio aberto: o nome acessível da miniatura expirada é "Ampliar", sem o
  estado.

### `melhora-na-visualizacao-dos-cards` — 2026-12-16

- **Como:** pipeline em modo board na branch `feat/melhora-na-visualizacao-dos-cards`; arquivada com `git mv` em
  [`docs/features/melhora-na-visualizacao-dos-cards/spec.md`](../../docs/features/melhora-na-visualizacao-dos-cards/spec.md).
  PR ainda não aberta.
- **Corte, 6 de 6, conferido no `/test`:** Lista sem miniatura; capa de 120 px no Kanban, sem espaço para card sem
  imagem; `coverImage` gravada só no primeiro upload elegível; setas ↑/↓ na ordem do Kanban; celular em página sem
  seletor; seletor que reabre o detalhe no modo escolhido.
- **Placar:** 14 critérios aprovados, nenhum reprovado; Vitest do app (1906) e da API (2475) verdes, emulador verde.
- **🔒:** ciclo e descoberta no navegador, Descartados, `POST /agent/artifacts` real, corrida de dois uploads.
- **Deriva:** nenhuma. Capa dos cards antigos fica como estava, sem migração, como a spec recomendava.

### `base-ci-after-merge` — 2026-12-16

- **Como:** pipeline em modo board na branch `feat/base-ci-after-merge`; arquivada com `git mv` em
  [`docs/features/base-ci-after-merge/spec.md`](../../docs/features/base-ci-after-merge/spec.md). PR ainda não
  aberta.
- **Corte, 5 de 5, conferido no `/test`:** o merge guarda `mergeCommitSha`; `check_suite` com falha na base, no
  mesmo sha e em até 24 horas, grava `baseCheckFailure`; o card concluído ganha selo `negative` e evento na
  linha do tempo; quem disparou a última etapa recebe notificação; "Abrir card de correção" abre o diálogo de
  rascunho preenchido, sem disparar etapa. Verde, outra branch, sha desconhecido e mais de 24 horas não mudam o
  card; entrega repetida gera um evento e uma notificação.
- **Placar do `/test`:** app 1873, api 2461, kanban-contract 798, i18n 33, sdk 16; `pnpm check` e typecheck sem
  erro; `test:emulator` 205 com pilha própria.
- **🔒 sem medição:** `sha` real da resposta de `PUT .../merge` (sem GitHub App); executor nulo e `triggeredBy`
  em tela. `pnpm test` na raiz falhou só em `api#test:emulator`, por um `java` alheio na porta 8080.
- **Deriva:** a suite da base com PR de release aberta (`pull_requests` preenchido) é ignorada; fica como decisão
  em aberto do review.

### `boards-waiting-overview` — 2026-12-14

- **Como:** pipeline em modo board na branch `feat/boards-waiting-overview`; arquivada com `git mv` em
  [`docs/features/boards-waiting-overview/spec.md`](../../docs/features/boards-waiting-overview/spec.md). PR ainda
  não aberta.
- **Corte, 5 de 5, conferido no `/test`:** três contagens por board no cartão de Meus boards, zero não aparece; clique
  no cartão ou no selo abre o board; `GET /boards/waiting` sob `requireSessionApi` com `count()` agregado; leitura ao
  abrir e ao voltar para a aba, sem polling (0 chamadas em 125 s); texto acessível do dicionário.
- **Placar do `/test`:** api 2453, app 1878, i18n 33, sdk 16; `stack:run pnpm test` 14/14; 14 de 15 critérios
  aprovados no navegador (o restante é 403 e 503 do guard compartilhado sem teste de rota).
- **🔒 sem medição:** índice das contagens em produção (R2).
- **Deriva:** board legado sem membro gravado fica sem contagem até a primeira checagem de acesso (D2).

### `ask-reply-from-notification` — 2026-12-16

- **Como:** pipeline em modo board, dentro de um ciclo, na branch `feat/ask-reply-from-notification`; arquivada com `git mv` em
  [`docs/features/ask-reply-from-notification/spec.md`](../../docs/features/ask-reply-from-notification/spec.md). PR ainda não aberta.
- **Corte, 5 de 5, conferido no código e no `/test`:** botão "Aceitar recomendação" só com uma pergunta e `recommended`
  (`packages/kanban-contract/src/notificationReply.ts`, `board-notifications.ts`); token `kbp_` de uso único com hash e validade
  de 24 h, consumido em transação (`push-reply-token.repository.ts`); `POST /push-replies` com papel efetivo reconferido e
  resposta pelo helper `answerCardQuestions`, o mesmo da rota `answers`; erros por código (`PUSH_REPLY_TOKEN_USED` e
  `CARD_QUESTIONS_NOT_PENDING`) com o `sw.js` abrindo o card; sem suporte a botões, a notificação segue como antes.
- **Placar do `/test`:** api 2491, app 1882, kanban-contract 801, i18n 33, `test:emulator` 207 (19 arquivos); `pnpm stack:run pnpm test`
  na raiz 14 tarefas ok.
- **🔒 sem medição:** clique real no Chrome, Firefox e celular, limite de taxa do relay (sem `ARCJET_KEY` local) e política de
  TTL de `pushReplyToken.expiresAt` publicada.
- **Deriva:** a spec previa nenhuma mudança no SDK; a entrega acrescentou `pushReply.accept`, porque o service worker chama
  um route handler na própria origem.

### `delivery-notes` — 2026-12-16

- **Como:** pipeline em modo board na branch `feat/delivery-notes`; arquivada com `git mv` em
  [`docs/features/delivery-notes/spec.md`](../../docs/features/delivery-notes/spec.md). PR ainda não aberta.
- **Corte, 4 de 4, conferido no `/test`:** `deliveries` na resposta das métricas, com título, slug, PR, data do
  merge e observação (`packages/kanban-contract/src/flowMetrics.ts:196`); seção "Entregas do período" abaixo dos
  números, em ordem de merge (`FlowDeliveries.tsx`); "Copiar como markdown" com o período no cabeçalho
  (`deliveryNotes.ts`, `formatDeliveryNotesMarkdown`); card da sincronização do backlog aparece sem link de PR.
- **Placar do `/test`:** kanban-contract 809, api 2447, app 1872, i18n 33; `pnpm test` na raiz 14/14; typecheck sem erro.
- **🔒 sem medição:** leitura do clipboard do sistema (o browser nega `readText`; o texto passado a `writeText` foi
  capturado); aviso de lista cortada com mais de 50 entregas só no unitário; foco por teclado nos links.
- **Deriva:** a PR sai como link `([#n](url))` em vez de `(#n)`, decisão registrada no plano.

### `infra-pending-checklist` — 2026-12-11

- **Como:** pipeline em modo board na branch `feat/infra-pending-checklist`; arquivada com `git mv` em
  [`docs/features/infra-pending-checklist/spec.md`](../../docs/features/infra-pending-checklist/spec.md). PR ainda
  não aberta.
- **Corte, 5 de 5, conferido no `/test`:** a regra do modo board (kit versão 7 e este repositório) pede
  `infraPending` em qualquer etapa; o relatório do card lista as pendências da etapa; o painel da PR lista as
  abertas do card, com "Marcar como feita" gravando quem e quando e registrando ação na timeline; a confirmação do
  merge mostra só as abertas e não bloqueia; a rota `infra-pending` exige `trigger` (viewer recebe 403).
- **Placar do `/test`:** app 1818, api 2338, kanban-contract 746, i18n 33; `test:emulator` 199, com
  `cardInfraPending.emulator.test.ts` 2/2; `pnpm test` na raiz 14/14; `pnpm check` e typecheck sem erro.
- **🔒 sem medição:** passada no navegador em claro, escuro e 390 px (CA12); painel aberto direto no detalhe sem
  piscar; estado de erro do toggle sem teste de componente; `kit/apply.mjs --update` com a regra nova.
- **Deriva:** nenhuma no corte. A tela do ciclo passou a usar a mesma marca de feito, como a spec recomendava.

### `card-branch-changes` — 2026-12-11

- **Como:** pipeline em modo board na branch `feat/card-branch-changes`; arquivada com `git mv` em
  [`docs/features/card-branch-changes/spec.md`](../../docs/features/card-branch-changes/spec.md). PR ainda não aberta.
- **Corte, 6 de 6, conferido no código e no `/test`:** rota `GET /boards/:id/cards/:slug/branch-changes` sob `view`,
  cache em `cardBranchChanges/{cardId}` pela sha da cabeça (com PR) ou por ETag (sem PR), seção "Mudanças" recolhida
  no detalhe com totais, lista, status, links para o GitHub, aviso de corte em 300 e estados vazio, carregando e erro.
- **Placar do `/test`:** 17 de 18 critérios verificados no emulador; suítes api 2411, app 1813, i18n 33;
  `pnpm stack:run pnpm test` 14/14.
- **🔒 sem medição:** 304 com ETag entre tokens da instalação, compare por branch com barra, âncora `#diff-` e corte
  real em 300 contra o GitHub; poll do card sem requisição.
- **Deriva:** sem PR, a segunda abertura faz uma requisição condicional (304) em vez de zero; com PR, a base é a da
  PR; a seção aparece para todo card com branch fora de Tarefas.

### `dispatch-model-override` — 2026-12-11

- **Como:** pipeline em modo board na branch `feat/dispatch-model-override`; arquivada com `git mv` em
  [`docs/features/dispatch-model-override/spec.md`](../../docs/features/dispatch-model-override/spec.md). PR ainda não
  aberta.
- **Corte, 4 de 4, conferido no código e no `/test`:** `modelOverride` na run e no evento de ação; `model` e `effort`
  opcionais em `POST .../runs`, validados pelos enums do contrato; seção recolhida no diálogo de disparo e de refazer;
  selo na linha do tempo e na aba Execuções; herança em `retry`, `usage_limit` e retomada; ciclos e disparos
  automáticos no padrão da etapa.
- **Placar do `/test`:** app 1810, api 2380, `test:emulator` 202, kanban-contract 767, i18n 33; `pnpm test` na raiz
  14/14. Achado de layout (selo transbordava o painel Atividade em 1440 px) corrigido depois da medição.
- **🔒:** 403 de `viewer` ao vivo (coberto por teste de rota) e runner real com `--model` e `--effort`.
### `stage-result-badge` — 2026-12-11

- **Como:** pipeline em modo board na branch `feat/stage-result-badge`; arquivada com `git mv` em
  [`docs/features/stage-result-badge/spec.md`](../../docs/features/stage-result-badge/spec.md). PR ainda não aberta.
- **Corte, 7 de 7, conferido no código e no `/test`:** `result` opcional (`label` até 40, `tone` em 4 valores) no
  `complete_stage` (`packages/kanban-contract/src/stageResult.ts`, `agentContract.ts`); último resultado por etapa
  em `stageResults`, gravado na transação do `finishOnCard`; selo do mais recente no quadro, inclusive em Concluído e
  Descartados; coluna de resultado na Lista, ordenada por `tone`; bloco por etapa no detalhe; kit 7.
- **Placar do `/test`:** app 1824, api 2379, `test:emulator` 203, kanban-contract 766, i18n 33; `pnpm test` na raiz
  14/14; contraste AA medido em claro e escuro.
- **🔒 sem medição:** papel `viewer`, `caution` no quadro, modal e Rascunhos, aviso de kit 6 na Configuração.
- **Deriva:** nenhuma. Desvio de layout médio: o selo não alinha em coluna exata na Lista em desktop.

### `cycle-schedule` — 2026-12-10

- **Como:** pipeline em modo board na branch `feat/cycle-schedule`; arquivada com `git mv` em
  [`docs/features/cycle-schedule/spec.md`](../../docs/features/cycle-schedule/spec.md). PR ainda não aberta. O
  `/test` bloqueou na primeira rodada (contraste do dia marcado e texto "1 hora"); o retrabalho fechou os dois.
- **Corte, 5 de 5, conferido no código e no `/test`:** agenda por board em `board.cycleSchedule` com horário, dias,
  fuso e número de specs, salva por `PUT /boards/:id/cycle-schedule` (maintainer+); vencimento puro em
  `packages/kanban-contract/src/cycleSchedule.ts`, reservado em transação (`claimCycleScheduleSlot`), disparado pelo
  `tickSafely` e por `GET /cron/cycle-schedules` com `CRON_SECRET`; ciclo manual ativo faz o agendado esperar na
  fila; dono rechecado no GitHub a cada disparo, com `owner_lost` e `refused` notificando; o ciclo passa por
  `createCycle`, então o `wipLimit` das colunas vale.
- **Placar do `/test`, rodada 2:** contraste do dia marcado 3,3:1 no pior caso (somente leitura, claro) e 16:1 ou mais
  no editável; texto "3 horas" na tela. Suítes: app 1802, api 2361, `test:emulator` 202, kanban-contract 760,
  i18n 33; `pnpm test` na raiz 14/14.
- **🔒 sem medição:** fila atrás de ciclo manual e `wipLimit` no navegador; `PUT` de operator com 403; `owner_lost`,
  `refused`, `missed` e `no_specs` fora de teste unitário; fuso divergente na tela; item do sino; janela de 3 h com
  o cron diário da Vercel em produção; índice de `cycleSchedule.enabled` em produção.
- **Deriva:** nenhuma no corte. A spec dizia só "cron"; a entrega usa o relógio da leitura do board mais a rota
  `GET /cron/cycle-schedules`, como a própria seção de riscos previa.

### Rodada de 2026-12-09, auditoria completa

As nove entraram em `main` pelas PRs #39, #42, #45, #46, #47, #52, #53 e #54 sem o fechamento na branch, e a auditoria
completa arquivou cada uma com `git mv`. A evidência por item está na "Rodada de 2026-12-09", no topo deste arquivo; os
desvios, na seção "Entrega" de cada spec.

| spec | PR · merge | arquivo | corte | `/test` | deriva |
|------|------------|---------|-------|---------|--------|
| `melhorar-os-elementos-visuais-no` | #39 · `932a2ff`, 2026-12-03 | [`spec.md`](../../docs/features/melhorar-os-elementos-visuais-no/spec.md) | 10 de 10 | app 1167; claro, escuro e 375 px; 🔒 viewer, falha do `GET /cycles`, selo de limite e rascunho no navegador | ícones próprios de features posteriores |
| `preciso-que-voce-faca-melhorias` | #42 · `2b39acf`, 2026-12-03 | [`spec.md`](../../docs/features/preciso-que-voce-faca-melhorias/spec.md) | 17 de 17, cabeçalho refeito pela #47 | `blocked` na rodada 3: app 1194, raiz 14/14; 🟡 comentário abaixo da dobra (A65) | faixa do Board sem status; "spec" no aviso de sync (A66) |
| `board-dispatch-pause` | #45 · `5ad9885`, 2026-12-03 | [`spec.md`](../../docs/features/board-dispatch-pause/spec.md) | 6 de 6 | suíte e emulador (JDK 21); claro, escuro e 390 px; 🔒 ciclo, webhook de PR, operador com `read` | faixa não fixa |
| `run-session-log` | #46 · `42da309`, 2026-12-03 | [`spec.md`](../../docs/features/run-session-log/spec.md) | 4 de 4 | app 1243, api 1954, runner 302, contrato 484, emulador 186; 🔒 viewer, executor de teste, poll de 15 s | cópia da máscara no runner; 50 runs |
| `melhorias-na-ui-1-melhorias` | #47 · `2e5ae77`, 2026-12-03 | [`spec.md`](../../docs/features/melhorias-na-ui-1-melhorias/spec.md) | 25 de 25 | rodada 2: app 1472, api 1987, contrato 481, i18n 33; quatro defeitos da rodada 1 corrigidos | breadcrumb no cabeçalho da página |
| `runner-repo-deny-rules` | #52 · `5ba32d3`, 2026-12-07 | [`spec.md`](../../docs/features/runner-repo-deny-rules/spec.md) | 4 de 4 | M1, M2 e M5 com `claude` 2.1.337; runner 362 | comparação por texto exato |
| `runner-corrigindo-pipiline-hoje-ja` | #53 · `643689c`, 2026-12-05 | [`spec.md`](../../docs/features/runner-corrigindo-pipiline-hoje-ja/spec.md) | 10 de 10 | 4 testes novos (18 casos), três modos; 🔒 `test:emulator` e `/fix-checks` real | resultado com push só pelo agente (A67) |
| `pr-checks-autofix` | #35 · `66ccbee` e #53 · `643689c` | [`spec.md`](../../docs/features/pr-checks-autofix/spec.md) | 6 de 6 | api 1779, app 1122, contrato 410 na fatia 1; fatia 2 no `/test` da #53 | `done` em vez de `superseded` |
| `runner-secret-scan` | #54 · `d20d198`, 2026-12-07 | [`spec.md`](../../docs/features/runner-secret-scan/spec.md) | 5 de 5 | runner 398, api 2026, contrato 523; 🔒 Gitleaks real numa sessão do `claude` | só sessões de card varrem |

### `discard-pr-copy` — 2026-12-09

- **Como:** pipeline em modo board na branch `feat/discard-pr-copy`; arquivada com `git mv` em
  [`docs/features/discard-pr-copy/spec.md`](../../docs/features/discard-pr-copy/spec.md). PR ainda não aberta.
- **Corte, 2 de 2, conferido no código e no `/test`:** com `isDiscarding(card)`, o próximo passo (`nextStepOf.ts`), a
  nota do painel e a confirmação do merge (`CardPullRequest.tsx`) usam três chaves novas com sufixo `Discard`, que
  dizem Descartados; `discard: null` e `pending: false` voltam aos textos com Concluído; testes em
  `cardNextStep.test.tsx` e `cardPullRequest.test.tsx`.
- **Placar do `/test`:** 8 critérios ✅, 1 🔒 (layout no mobile e nos dois temas: o login com GitHub do emulador não
  fechou no `agent-browser`). Suítes: app 1730, api 2318, runner 417, `test:emulator` 197, i18n 33.
- **Deriva:** a spec apontava o selo (`CardTurnBadge`) como o primeiro texto; o texto com Concluído era
  `cardDetail.nextStep.pullRequestOpen`, mostrado por `nextStepOf.ts`. O selo "PR aberta" não mudou. A spec estava
  errada; a tabela "Impacto por camada" ainda cita `CardTurnBadge`.
### `melhoras-gerais-em-ui-ux` — 2026-12-09

- **Como:** pipeline em modo board na branch `feat/melhoras-gerais-em-ui-ux`; arquivada com `git mv` em
  [`docs/features/melhoras-gerais-em-ui-ux/spec.md`](../../docs/features/melhoras-gerais-em-ui-ux/spec.md).
- **Corte, 11 de 11, conferido no código e no `/test` (`test/report.md`):** lista de runners sem cabeçalho com runner
  online e sem linha de versão; um selo de board por runner (`boardName` lido em `GET /runners`), de largura fixa;
  Descartar por linha e "Descartar todas" em "Status fora do fluxo", com motivo inicial editável, `discard.via` e
  resultado parcial no lote.
- **Placar do `/test`:** 0 ❌. Suítes: app 1743, api 2320, i18n 33, emulador 197.
- **🔒:** viewer sem `trigger` no app, anúncio do `<output>` em leitor de tela, lote acima de 60 cards com rate limit.
- **Aberto:** testes de unidade de `useCardDiscardDialogs` e do anúncio do lote.

### `pr-merge-without-checks` — 2026-12-09

- **Como:** pipeline em modo board, dentro de um ciclo, na branch `feat/pr-merge-without-checks`; arquivada com `git mv` em
  [`docs/features/pr-merge-without-checks/spec.md`](../../docs/features/pr-merge-without-checks/spec.md). PR ainda não aberta.
- **Corte, 5 de 5, conferido no código e no `/test` (`test/report.md`):** `stages[].pullRequest.requireChecks` no
  contrato, padrão `true`; com `false`, PR sem check libera o merge e check com falha ou em andamento continua
  recusando; mesma regra na rota, no botão e no "Sua vez"; "Sem checks" no bloco Checks; opção documentada em
  `docs/board/IMPORT.md` e `kit/.kanban/board.yml`.
- **Placar do `/test`:** 12 critérios, 0 ❌, 2 🔒. Suítes: contrato 732, api 2322, app 1727, i18n 33, emulador 197;
  `pnpm test` da raiz com 14 de 14 tarefas. Fluxo percorrido no browser até o merge, em claro, escuro e mobile.
- **🔒:** PR de registro de descarte (precisa de repositório real) e troca de `requireChecks` registrada na recarga da
  configuração (sha fixo no GitHub falso).
- **Deriva:** nenhuma. Baixo: o card do quadro mostra o ponto cinza de pendente enquanto o detalhe diz "Sem checks".

### `artifacts-by-stage` — 2026-12-09

- **Como:** pipeline em modo board na branch `feat/artifacts-by-stage`; arquivada com `git mv` em
  [`docs/features/artifacts-by-stage/spec.md`](../../docs/features/artifacts-by-stage/spec.md). PR ainda não aberta.
- **Corte, 5 de 5, conferido no código e no `/test` (`test/report.md`):** `summary` opcional de até 280 caracteres no
  `attachArtifactInputSchema` (`packages/kanban-contract/src/agentContract.ts:92`); regra do kit pede o resumo e a
  versão do kit sobe para 6; aba agrupada por etapa na ordem das colunas (`groupArtifactsByStage`,
  `latestArtifacts.ts:135`); prints no grupo da etapa e recolhido "Antes da reabertura"; `.html` em `iframe` com
  `sandbox=""` e `srcdoc` (`ArtifactContent.tsx:118`).
- **Placar do `/test`:** 14 critérios, 0 ❌, 3 com 🔒. Suítes: app 1739, api 2322, contrato 727, i18n 33, emulador 197;
  `pnpm test` da raiz fechou.
- **🔒:** contrato real com 281 caracteres e print em execução viva, papel `viewer`, HTML acima de 1 MiB em runtime.
- **Aberto:** anel de foco cortado na linha do grupo recolhido (achado médio); miniatura expirada dentro do grupo sem
  teste; o grupo de etapa removida mostra a chave crua.
- **Deriva:** a spec dizia que imagem e fonte externas carregam no `iframe`; a CSP do board as bloqueia. Nota na seção
  "Entrega" da spec.

### `sequential-flow` — 2026-12-08

- **Como:** pipeline em modo board na branch `feat/sequential-flow`; arquivada com `git mv` em
  [`docs/features/sequential-flow/spec.md`](../../docs/features/sequential-flow/spec.md). PR ainda não aberta.
- **Corte, 7 de 7, conferido no código e no `/test` (`test/report.md`):** regra `stageOrderRefusal` no contrato;
  `flow.order` com padrão `sequential`; `CARD_STAGE_OUT_OF_ORDER` (409) em `runs` e `move`; coluna apagada com o
  motivo no arraste; menu "Mover" só com destinos válidos; ciclo, PR e descarte fora da regra; kit documenta o campo.
- **Placar do `/test`:** 15 critérios, 0 ❌, 4 com ressalva 🔒. Suítes: app 1723, api 2318, contrato 718, i18n 33,
  emulador 197. `pnpm test` da raiz não fechou por um Firestore alheio na porta 8080.
- **🔒:** cursor "não permitido", nome de etapa longo real, rota `discard` com `discard.via`, `flow.order: free`
  pelo app.
- **Aberto:** `pnpm e2e` não rodado; o motivo da coluna bloqueada não aparece para quem usa o menu "Mover".
- **Corrigido no `/test`:** um teste de emulador de disparos simultâneos pedia `develop` a partir de Tarefas e
  quebraria com a regra nova.

### `artifact-preview` — 2026-12-08

- **Como:** pipeline em modo board na branch `feat/artifact-preview`; arquivada com `git mv` em
  [`docs/features/artifact-preview/spec.md`](../../docs/features/artifact-preview/spec.md). PR ainda não aberta.
- **Corte, 6 de 6, medido no app com emulador e nos testes (`test/report.md`):**
  - Rota `GET .../cards/[slug]/artifacts/[eventId]` lê no `commitSha` do evento; `?path=` fica preso ao mesmo commit.
  - Prévia em diálogo (página, janela e painel) com "Abrir no GitHub" e "Copiar link".
  - Markdown renderizado, texto monoespaçado, CSV até 200 linhas; outros tipos só com link.
  - Teto de 1 MiB com aviso e link.
  - Link relativo abre a prévia do outro arquivo no mesmo commit.
  - Sha curto, data e aviso de versão mais nova.
- **Placar do `/test`:** todos os critérios ✅, com ressalvas 🔒. 24 testes novos; `pnpm stack:run pnpm test`: 14 de 14 tarefas.
- **🔒:** `viewer` pela interface, Cmd+clique no app real, Contents API real acima de 1 MB, build de produção.
- **Aberto:** diálogo sem nome acessível com id inválido; SHA desalinhado na aba Artefatos.

### `card-discard` — 2026-12-08

- **Como:** pipeline em modo board, dentro de ciclo, na branch `feat/card-discard`; arquivada com `git mv` em
  [`docs/features/card-discard/spec.md`](../../docs/features/card-discard/spec.md). PR ainda não aberta.
- **Corte, 8 de 8, conferido no código e no emulador (`test/report.md`):** raia `discarded` e coluna recolhida;
  `outcome: "discarded"` do agente só com `discard.byAgent`; descarte pela pessoa com motivo de até 300
  caracteres; `discard.via` com etapa de registro; Reabrir; descarte guardado no card com eventos `discarded` e
  `reopened`; saída do ciclo; kit documenta o outcome.
- **Placar do `/test`:** 16 critérios, 0 ❌, 11 ✅ ao vivo ou por leitura e 5 ✅ só por unitário com 🔒 ao vivo.
  Suítes: app 1669, api 2275, contrato 677, i18n 33. `pnpm test` da raiz falhou só por processo de fora nas portas
  do emulador; passou em `pnpm stack:run pnpm test` (197 testes de emulador).
- **🔒:** `discard.via` com PR (merge e fechada sem merge), viewer, ciclo e `get_card` com agente real, sem
  board de QA com bloco `discard`.
- **Aberto:** `apps/api/scripts/fake-executor.mjs:19` não aceita `discarded`; o executor falso não passa por
  `agentDiscardRefusal`; coluna Descartados vazia sem frase de estado; testes de componente da coluna e dos
  diálogos.
- **Deriva:** nenhuma.

### `backlog-sync-audit` — 2026-12-07

- **Como:** pipeline em modo board na branch `feat/backlog-sync-audit`; arquivada com `git mv` em
  [`docs/features/backlog-sync-audit/spec.md`](../../docs/features/backlog-sync-audit/spec.md). PR ainda não aberta.
- **Corte, 6 de 6, conferido no emulador e nos testes (`test/report.md`):**
  - Detecção no sync: toast e aviso com a spec suspeita e o card que ela bloqueia (singular e plural).
  - Auditoria disparada do aviso, com executor falso: fila, rodando, PR aberta, relatório.
  - Uma por board: segundo disparo responde 409 `BACKLOG_AUDIT_ALREADY_ACTIVE`; merge da PR libera a trava.
  - Papéis: `trigger` dispara, `prioritize` vê o aviso; `qa-reader` recebe 403.
  - Caso da auditoria no `/spec` do repositório e do kit; kit antigo recusa com `BACKLOG_AUDIT_KIT_OUTDATED`.
  - Sem runner, o sync segue e o botão fica desabilitado com o motivo.
- **Placar do `/test`:** 18 critérios, 16 ✅, 0 ❌, 2 🔒. `pnpm test` do root: 14 de 14 tarefas.
- **🔒:** execução real (worktree, push, `claude -p`, PR no GitHub, arquivamento idempotente) pede runner, Claude e
  GitHub reais.
- **Aberto:** título do aviso cortado no plural a 390 px (`line-clamp-1` do `AlertTitle`); push restrito à branch da
  auditoria só vale no modo `acceptEdits`; o kit não distribui a skill `spec-audit`.
- **Deriva:** a spec previa o disparo "com suspeitas (ou a pedido)"; a ação existe só no aviso de suspeitas, por
  resposta dada no board em 2026-12-07. Registrada, sem mudança na spec.

### `cycle-controls` — 2026-12-07

- **Como:** pipeline em modo board na branch `feat/cycle-controls`, sem PR ainda. Fechada pelo `/test` e arquivada com
  `git mv` em [`docs/features/cycle-controls/spec.md`](../../docs/features/cycle-controls/spec.md).
- **Corte, 4 de 4:**
  - Pausar e retomar: `pauseCycleMutation` e `resumeCycleMutation` em `CycleDetailClient.tsx:142`; rotas `pause` e `resume`
    em `apps/api/app/(routes)/boards/[id]/cycles/[cycleId]/`; a promoção respeita `board.pausedCycleId`
    (`apps/api/(shared)/lib/orchestrator/orchestrator.ts:570`).
  - Concordo e Mudar: `reviewCycleDecision` e `applyDecisionChanges` (`apps/api/(shared)/lib/orchestrator/cycle-decisions.ts:47`, `:221`),
    com `ChangeDecisionDialog.tsx` e `CycleDecisionReview.tsx` no app.
  - Pendências de infraestrutura por spec: `infraPending` em `complete_stage` (`packages/kanban-contract/src/agentContract.ts:112`)
    e `CycleInfraPending.tsx`.
  - Aviso de dependência em Novo ciclo: `CycleDependencyWarnings.tsx`, a partir de `spec.dependsOn` no card.
- **`/test`:** 20 critérios, nenhum reprovado. `pnpm test` da raiz com emulador: app 1546, api 2093, emulador 192. 13 testes novos.
- **🔒:** leitura de `get_card.answers` na run seguinte a uma mudança (exige token de agente); tela como `viewer` no navegador;
  corrida de Pausar em paralelo com a promoção; card em Concluídas ou com run ativa e `onFailure: stop` com outra spec rodando,
  só por teste de serviço.
- **Deriva:** nenhuma. As duas perguntas em aberto seguiram a recomendação da spec (próximo ciclo espera a spec viva; "Mudar" no fim do ciclo).

### `stage-executor-choice` — 2026-12-07

- **Como:** pipeline em modo board na branch `feat/stage-executor-choice`, sem PR ainda. Fechada pelo `/test` e arquivada
  em [`docs/features/stage-executor-choice/spec.md`](../../docs/features/stage-executor-choice/spec.md).
- **Corte:** as cinco fatias do plano estão na branch: A60 (a run local espera vaga), `requestedExecutor` no contrato e
  na API com 409 `RUN_EXECUTOR_CHOICE_UNAVAILABLE`, seletor no disparo com herança e evento, plano gravado no ciclo e
  descoberta na nuvem com o prompt atual. Evidência por item em `docs/features/stage-executor-choice/develop/handoff.md`.
- **`/test`:** app 1533 testes, api 2092, `test:emulator` 189, kanban-contract 565, sdk 16, i18n 33; `pnpm check` limpo;
  validação visual em claro, escuro e 375 px. Relatório em `docs/features/stage-executor-choice/test/report.md`.
- **🔒 não verificado (precisa de runner e tarefa agendada reais):** disparo em Nuvem de verdade, descoberta na nuvem, o
  409 pela UI e a espera de vaga do A60.
- **Deriva:** no emulador o plano do Novo ciclo mostra "Nuvem" e o ciclo grava Automático (sem tarefa real); em produção
  as duas leituras coincidem.

### `flow-metrics` — 2026-12-07

- **Como:** pipeline em modo board na branch `feat/flow-metrics`, ainda sem PR. Arquivada com `git mv` em
  [`docs/features/flow-metrics/spec.md`](../../docs/features/flow-metrics/spec.md).
- **Corte:** página Números por board (`boards/[id]/metrics`) com período de 7 ou 30 dias e papel `view`; chegada a
  Aguardando PR, concluídas, intervenções e dias sem intervenção, respostas e aprovações à parte, falhas por etapa e
  motivo, novas tentativas e tempo médio das runs bem-sucedidas. Cálculo em `@repo/kanban-contract`
  (`src/flowMetrics.ts`), rota `GET /boards/:id/metrics` e três índices compostos em `firestore.indexes.json`.
- **`/test`:** aprovado, sem defeito de código. 17 de 18 critérios ✅ e 1 🔒; kanban-contract 555 testes, api 2058 mais
  193 no emulador (4 novos), app 1525. Interface conferida em claro, escuro e 390 px, com viewer e não membro. 🔒
  estados carregando, vazio e erro na tela, aviso de teto de leitura, board sem etapa de PR e os índices em produção.
- **Deriva:** nenhuma no corte. Mover direto da PR para Concluído não existe na interface, então "movimentos" dessa
  transição só tem prova no unit.

### `stage-rerun-feedback` — 2026-12-05

- **Como:** pipeline em modo board na branch `feat/stage-rerun-feedback`, sem PR ainda. Arquivada com `git mv` em
  [`docs/features/stage-rerun-feedback/spec.md`](../../docs/features/stage-rerun-feedback/spec.md).
- **Corte de MVP, conferido no código:** campo opcional "O que mudar" nos diálogos de refazer e de devolver
  (`TriggerStageDialog.tsx`); pedido gravado como `comment` com `runId` na transação da run
  (`runs/route.ts`, `run.repository.ts`); `feedback` no `get_card` (`agentResults.ts`, `agent-card-view.ts`
  `feedbackOf`); linha sobre `feedback` na regra do modo board do kit (`kit/.claude/rules/board-mode.md`);
  cabeçalho "pediu nesta execução" na linha do tempo (`CardEventItem.tsx`).
- **`/test`:** aprovado na segunda rodada; `pnpm test` da raiz com saída 0 (api 2067, app 1525, emulador 190/190).
  🔒 `get_card` com token real de execução, coberto por função pura e rota.
- **Deriva:** comentários escritos durante a execução anterior ficam fora da janela (`since` = fim da última
  execução); decisão de produto D3 do plano, a revisar no primeiro uso real.

### `kit-updates` — 2026-12-05

- **Como:** pipeline em modo board na branch `feat/kit-updates`, fechado antes da PR com o `/spec --sync kit-updates` e
  arquivado com `git mv` em [`docs/features/kit-updates/spec.md`](../../docs/features/kit-updates/spec.md).
- **Corte, 4 de 4, conferido no código da branch:**
  - Versão do kit no contrato, gravada pelo `apply.mjs`: `KIT_VERSION = 1` em
    `packages/kanban-contract/src/kit.ts`, `kit/.kanban/kit-version` e `.kanban/kit-version`.
  - Modo de atualização: `kit/apply.mjs --update` troca só o trecho entre os marcadores, mostra o diff e pede
    confirmação (`--yes` dispensa); `--check` confere sem gravar. Sem marcador de fim, troca até o segundo `## ` e avisa.
  - Teste de sincronia no CI: `packages/kanban-contract/__tests__/kitSync.test.ts` (kit × `.claude/`, digest por versão,
    comandos do `board.yml`) e `kitApply.test.ts` (o script por `spawnSync`); `turbo.json` lista `kit/**` e `.claude/**`
    como entradas da tarefa.
  - Aviso na Configuração: `kitVersion` lido na criação e em toda recarga (`board-import.ts`, `reload/route.ts`) e
    exibido por `BoardKitVersionNotice.tsx`.
- **`/test`:** sem defeito de código. `kanban-contract` 557, `api` 2066, `app` 1512, `internationalization` 33; `pnpm test`
  do root falhou só no `test:emulator` por emulador alheio nas portas fixas e passou em `pnpm stack:run` (189).
- **🔒:** lado `.claude/` do sinal de pronto (o Bash recusa escrita ali; o teste compara os dois lados), fluxo com
  repositório real no GitHub, "aviso some" depois do update, viewer/maintainer/operator no browser.
- **Deriva:** nenhuma. A divergência de `mediate.md` citada na spec foi alinhada pelo próprio `apply.mjs`.
- **Follow-ups:** `git --no-pager diff` no `--update` interativo; avaliar `role="status"` no aviso.

### `runner-parallel-slots` — 2026-12-04

- **Como:** pipeline em modo board na branch `feat/runner-parallel-slots`, PR #49, mergeada em `main` em 2026-12-04.
  Fechada pelo `/spec --sync runner-parallel-slots` depois do merge, numa branch que já tinha `main`, e arquivada com
  `git mv` em [`docs/features/runner-parallel-slots/spec.md`](../../docs/features/runner-parallel-slots/spec.md).
- **Corte, 7 de 7, conferido no código de `main`:**
  - `--slots` de 1 a 4, padrão 1, no `start` e no `service install`: `apps/runner/src/cli.ts:130-140` e `:150`,
    `apps/runner/src/service.ts:143` (só passa a flag com mais de uma vaga), teto `RUNNER_MAX_SLOTS`
    (`packages/kanban-contract/src/runner.ts:171-172`).
  - Vagas independentes: `createSlotPool` (`apps/runner/src/poll.ts:149-190`) roda cada job no próprio `runJob`, com
    heartbeat por run (`apps/runner/src/run-job.ts:499-508`); o erro de uma vaga só vira linha de log (`poll.ts:175-177`).
  - Mesmo card em sequência: chave por repositório e branch (`poll.ts:126-129`) encadeia a run nova na anterior
    (`poll.ts:167-171`). A trava de repositório cobre só a criação do worktree (`run-job.ts:266-268`).
  - O `claim` leva `slots` (`kanban-contract/src/runner.ts:196`), e a API recusa run nova quando as ativas chegam a esse
    número (`apps/api/(shared)/repositories/runner.repository.ts:379`), contando `currentRunIds` (`:566-572`, `:435`).
  - Ocupação em Minhas credenciais: "{busy} de {slots} vagas ocupadas" (`RunnerList.tsx:102-106`,
    `boards.ts:1485`).
  - Ctrl+C e `SIGTERM` no mesmo tratador (`apps/runner/src/cli.ts:480-483`); cada supervisor encerra sua run como
    `interrupted` (`apps/runner/src/supervisor.ts:194`).
  - Log com o id curto da run em cada linha (`apps/runner/src/run-job.ts:150`).
- **`/test`:** aprovado, sem defeito de código. Runner 349 testes, api 2025 e mais 189 no emulador, app 1506,
  `kanban-contract` 517; 4 testes novos. Runner real com `--slots 2`: duas etapas simultâneas, a terceira espera vaga,
  mesma branch em sequência sem "already checked out", `SIGINT` e `SIGTERM` com duas runs `interrupted`. UI conferida em
  claro, escuro e 375 px. 🔒 instalação real do serviço com `--slots 2`, segundo Ctrl+C ao vivo e duas pilhas de teste em
  worktrees diferentes.
- **Deriva, pequena e sem efeito no corte:** o runner informa o total de vagas e a API calcula as livres; a segunda etapa
  do mesmo card espera em vez de ser recusada; a linha de ocupação só aparece com mais de uma vaga (decisão do board no
  plano). Fora do corte, o Novo ciclo conta vagas online (`apps/api/(shared)/lib/orchestrator/cycle.ts:55`,
  `NewCycleClient.tsx:110`).
- **Efeito na fila:** a `stage-executor-choice` tinha `depends_on: [cloud-routines-runner, runner-parallel-slots]`; as
  duas estão entregues. Ela segue `proposed` e depende da aprovação; a tarefa direta 22 (A60) vem antes ou junto.

### `cycle-runs`, fatia 1 — 2026-12-04

Arquivada com o corte dividido, por decisão do usuário: o que a PR #12 entregou fica na spec arquivada, e o resto virou a
`cycle-controls`. Reconferida no código de `main` em `94839a8`, sem rodar o `/test` de novo.

| PR · merge | arquivo | corte | `/test` | deriva |
|------------|---------|-------|---------|--------|
| #12, 2026-11-27 | [`spec.md`](../../docs/features/cycle-runs/spec.md) | 8 itens marcados, dois deles sem a parte que foi para a `cycle-controls` (infra na tela, pausar); "Mudar" saiu do corte | 17 de 18 na PR #12; o selo do card pendente (A16) chegou pela PR #39 (`cardCycleMark.ts`), sem nova medição | corte dividido depois da entrega |

### Rodada de 2026-12-03, auditoria completa

As seis entraram em `main` pelas PRs #26 e #33 a #38 sem o fechamento na branch, e a auditoria completa arquivou cada uma
com `git mv`. O detalhe de cada item do corte, os 🔒 e os desvios estão na seção "Entrega" de cada spec.

| spec | PR · merge | arquivo | corte | `/test` | deriva |
|------|------------|---------|-------|---------|--------|
| `melhoras-na-visualizacao-do-board` | #26 · `78a3ac6`, 2026-12-02 | [`spec.md`](../../docs/features/melhoras-na-visualizacao-do-board/spec.md) | 9 de 9 | app 806, api 1232; 🔒 arraste real até o fim de Tarefas cheia; 🟡 desconto de 18rem curto com o aviso | `notReadyHint` (aceita) |
| `adicionar-uma-barra-de-pesquisa` | #33 · `a3947ba`, 2026-12-02 | [`spec.md`](../../docs/features/adicionar-uma-barra-de-pesquisa/spec.md) | 9 de 9 | app 1120; dez telas em claro, escuro e 390 px; 🔒 Firefox e teclado não latino | sem gatilho visível em três telas (A50) |
| `web-push-notifications` | #34 · `998fa9e`, 2026-12-02 | [`spec.md`](../../docs/features/web-push-notifications/spec.md) | 4 de 4 | api 1816, app 1112, emulador 175; 🔒 aparelho real; 🟡 aviso de `node:crypto` (A51) | VAPID só na API, protocolo próprio (aceitas) |
| `usage-limit-pause` | #36 · `50b609f`, 2026-12-02 | [`spec.md`](../../docs/features/usage-limit-pause/spec.md) | 5 de 5 | app 1132, api 1794, runner 254, emulador 175; 🔒 mensagem real da CLI | trava por pessoa; selo sem data além de 24 h (A52) |
| `board-activity-log` | #37 · `72a12ba`, 2026-12-02 | [`spec.md`](../../docs/features/board-activity-log/spec.md) | 4 de 4 | app 1155, api 1790, contrato 419, emulador 180; 🔒 índice e TTL reais | duas ações a mais (aceita) |
| `runner-health-check` | #38 · `a55d0de`, 2026-12-02 | [`spec.md`](../../docs/features/runner-health-check/spec.md) | 5 de 5 | suítes e `pnpm test` verdes; 🔒 `503` literal e launchd após reiniciar | contagem "online" (A53) |

Não arquivada: `pr-checks-autofix` (#35 · `66ccbee`), quatro de seis itens; ver a seção "Entrega parcial" da spec e o A54.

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

### `board-e2e-flow` — 2026-12-02

- **Como:** `/cycle` autônomo no working tree da branch `guilhermebittelbrunn/chore-claude-run-cycle`, junto de
  outras features da mesma noite; o `/review` propôs a branch `test/board-e2e-flow`, que ainda não existe. Fechada
  pelo `/spec --sync board-e2e-flow` e arquivada com `git mv` em
  [`docs/features/board-e2e-flow/spec.md`](../../docs/features/board-e2e-flow/spec.md). Até o merge, nada disso
  está em `main`.
- **Corte, 5 de 5,** em `apps/e2e/tests/boardFlow.spec.ts`: import e colunas (`:113-141`), caminho feliz até
  Aguardando PR com o relatório de cada etapa (`:143-158`), pergunta respondida pela tela (`:160-198`), `viewer` sem
  o menu de mover (`:200-227`), falha com nova tentativa e sem controles de execução para o `viewer` (`:229-267`).
  Apoio: comando `due` (`apps/api/scripts/fake-executor.mjs:7-25`) e polling por variável só no emulador
  (`hasActiveRun.ts:5-26`, `apps/e2e/support/stackEnv.ts:54`).
- **`/test`:** cinco rodadas verdes seguidas da `boardFlow`, pior caso 143 s contra o teto de 240 s; suíte E2E 25 de
  25; quebrar Revisando para Testando derruba o caminho feliz. 🔒 o tempo do job `e2e` no GitHub Actions (teto de
  8 min).
- **Deriva, a spec estava errada:** previa "Nenhum" em `apps/app`, mas acelerar o polling no emulador, que a própria
  spec recomendava, só se faz no app; o "seed de board" no `apps/api` virou o comando `due`. A spec foi corrigida.

### `run-heartbeat-lease` — 2026-12-02

- **Como:** `/cycle` autônomo no mesmo working tree da `board-e2e-flow`, na branch
  `guilhermebittelbrunn/chore-claude-run-cycle`; o `/review` propôs `feat/run-heartbeat-lease`, que ainda não existe.
  Fechada pelo `/spec --sync run-heartbeat-lease` e arquivada com `git mv` em
  [`docs/features/run-heartbeat-lease/spec.md`](../../docs/features/run-heartbeat-lease/spec.md). Até o merge, nada
  disso está em `main`.
- **Corte, 4 de 4:** `lastHeartbeatAt` gravado na escrita do `recordTurns` (`runner.repository.ts:470-479`);
  `findLost` (`runner-claim.ts:76-88`) com `RUN_HEARTBEAT_LOST_MS` de 180 s (`kanban-contract/src/run.ts:35`) e o
  tick fechando com `runner_lost` (`orchestrator.ts:654-705`), retentável (`run.ts:59`); copy no card
  (`cardRunReason.ts:85-86`, `boards.ts:251`), na descoberta (`boards.ts:652`) e no evento de nova tentativa
  (`retry-events.ts:8`); runner que volta recebe `active: false` e o `finish` não escreve no card
  (`finish/route.ts:54`).
- **`/test`:** 10 de 10 critérios. Runner real contra o emulador: install de 200 s sem derrubar a run, `kill -9`
  fechando com `runner_lost` em pouco mais de 3 min, `SIGSTOP`/`SIGCONT` com `active: false` e sem nota no card.
  Teste novo `apps/api/__tests__/runnerLost.emulator.test.ts` (4 casos); `pnpm stack:run pnpm test` 14 de 14.
  Lacuna aberta: o fechamento de uma descoberta real pelo tick; só o texto na tela foi medido.
- **Deriva, a implementação desviou (aceita no `/review`):** a spec pedia fechar a run "sem heartbeat há mais de uma
  janela"; a janela só conta depois do primeiro heartbeat, porque o runner liga o heartbeat ao subir a sessão e o
  install lento derrubava runs saudáveis. Runner que morre antes disso espera o prazo da etapa, como antes. Ver A32.
- **Deriva, a spec prometia mais que o corte:** a tabela de impacto citava o motivo "no card e na notificação"; a
  notificação de fim de etapa continua sem o motivo (P3 do plano). Ver A33.
- **Efeito na fila:** nenhuma spec tinha `depends_on` nesta. As que dividiam arquivos com ela (`runner-service`,
  `runner-sandbox`, `run-session-log`) saem do conflito depois do merge.

### `webhook-delivery-dedup` — 2026-12-02

- **Como:** `/cycle` autônomo no mesmo working tree da `board-e2e-flow` e da `run-heartbeat-lease`, na branch
  `guilhermebittelbrunn/chore-claude-run-cycle`; o `/review` propôs `api/feat/webhook-delivery-dedup`, que ainda não
  existe. Fechada pelo `/spec --sync webhook-delivery-dedup` e arquivada com `git mv` em
  [`docs/features/webhook-delivery-dedup/spec.md`](../../docs/features/webhook-delivery-dedup/spec.md). Até o merge,
  nada disso está em `main`.
- **Corte, 4 de 4:** repositório `webhookDelivery` com id igual ao `X-GitHub-Delivery`, `create()` que devolve
  `"duplicate"` e `expiresAt` em 7 dias (`webhook-delivery.repository.ts:10`, `:25-54`), TTL em
  `firestore.indexes.json:67-72`; a rota responde `200 { handled: false, repeated: true }` e registra
  `webhook-delivery-repeated` (`github/webhook/route.ts:78-88`); a gravação só acontece depois de processar com efeito
  (`route.ts:101-103`), então o 503 continua reenviável; testes de rota em
  `githubWebhookRoute.test.ts:307-442`.
- **`/test`:** aprovado. `api` 1737 testes, `test:emulator` 175 (2 novos em
  `webhookDeliveryRepository.emulator.test.ts`), `pnpm stack:run pnpm test` com 14 de 14 tasks. Medido no emulador com
  a rota e o orquestrador reais: a repetição não cria segunda run nem segundo evento. 🔒 o "Redeliver" pelo GitHub App
  de verdade e a política de TTL apagando documentos em produção (item do `docs/PRE-PRODUCTION.md`).
- **Deriva, a spec estava errada:** dizia que o GitHub reentrega sozinho quando a API responde erro ou demora. A
  documentação diz o contrário ("GitHub does not automatically redeliver failed deliveries"); a reentrega é manual e
  vale por 3 dias. O texto foi corrigido na spec arquivada; o corte não muda.
- **Deriva, a implementação desviou (aceita no `/review`):** falha ao ler a coleção responde 503
  `GITHUB_WEBHOOK_PROCESSING_FAILED` em vez de 500 (`route.ts:39-55`).
- **Limite conhecido:** duas entregas iguais simultâneas passam juntas pela checagem. Medido em 3 de 3 rodadas: uma
  run só, mas a segunda chamada grava `unhandledCommentAt` e o `prCommentFollowUp` dispara um segundo `/mediate`
  quando a primeira termina. Registrado na seção "Entrega" da spec; vira spec nova só se passar a importar.
- **Achados:** A34 (regex do teste de regras) e A35 (alias na config de emulador).
- **Efeito na fila:** nenhuma spec tinha `depends_on` nesta. Com ela, o lote 1 dos lotes paralelos está todo
  entregue neste working tree.

### `protected-branch-guard` — 2026-12-02

- **Como:** `/cycle` autônomo no mesmo working tree da `board-e2e-flow`, da `run-heartbeat-lease` e da
  `webhook-delivery-dedup`, na branch `guilhermebittelbrunn/chore-claude-run-cycle`; o `/review` propôs
  `feat/protected-branch-guard`, que ainda não existe. Fechada pelo `/spec --sync protected-branch-guard` e arquivada
  com `git mv` em [`docs/features/protected-branch-guard/spec.md`](../../docs/features/protected-branch-guard/spec.md).
  Até o merge, nada disso está em `main`.
- **Corte, 3 de 3:** `protectedBranches` no `RunnerJob` (`kanban-contract/src/runner.ts:147-148`), preenchido no claim
  (`lib/runner/runner-job.ts:31`) e validado no runner (`apps/runner/src/job.ts:25-35`), com a `baseBranch` como
  reserva (`session.ts:262-270`); `settings.json` por run com o hook `PreToolUse` (`run-job.ts:318-340`,
  `session.ts:308-325`) passado por `--settings` nos dois modos (`session.ts:131-138`); recusa de commit, envio e envio
  forçado (`protected-branch.ts:286-362`) com motivo para o agente (`:364-379`) e `post_update` no card
  (`protected-branch-hook.ts:46-71`, `:102-104`).
- **`/test`:** 14 de 14 critérios, sem defeito. Runner 168 testes (20 novos, com o hook rodando como processo), api
  1739, contrato 392, `pnpm stack:run pnpm test` 14 de 14 tasks. Sinal de pronto medido com o runner do checkout, a
  API na pilha isolada e o `claude` real: recusa do `git push origin HEAD:main`, nota na linha do tempo do card e
  `main` intacto. Custo do hook: uns 45 ms por chamada de `Bash`. Sem 🔒. Lacuna aberta: reinstalação do runner no
  meio de uma sessão.
- **Deriva, a implementação desviou do plano (aceita no `/review`):** o plano não mexia em `disableAllHooks`; o
  `/develop` mediu que `disableAllHooks: true` no repositório desliga também o hook do `--settings` e fixou
  `disableAllHooks: false` (`session.ts:310`). Efeito colateral: hooks que o repositório desligou voltam a rodar nas
  sessões do runner. Registrado no `docs/board/DECISIONS.md` (riscos e mitigações). O corte da spec não muda; a spec
  arquivada descreve o desvio em "Entrega".
- **Limites conhecidos do parser:** `sh -c`, `eval`, alias, `GIT_DIR`, variável no lugar do programa, `cd` depois de
  palavra reservada (`if cd x; then git push; fi`) e `cd` dentro de subshell. São da classe de "análise de texto" que
  a spec já aceitava; o ruleset do GitHub continua sendo a proteção do lado do servidor.
- **Achados:** A36 (`SIGTERM` deixa o `claude` órfão) e A37 (`permissions.allow` ignorado sem confiança no workspace).
- **Pendência operacional, não achado:** a instalação local do runner é anterior à feature; depois do merge, rodar
  `pnpm --filter runner install-bin`.
- **Efeito na fila:** nenhuma spec tinha `depends_on` nesta. A `runner-sandbox` dividia `session.ts`, `runner.ts` e
  `runner-job.ts` com ela e sai desse conflito depois do merge; continua em conflito com a `run-heartbeat-lease` em
  `run.ts` até o merge daquela. A `run-session-log` também deixa de colidir com ela em `runner.ts`. A referência da
  `runner-sandbox` a `session.ts`, que dizia "não passa `--settings`", foi corrigida: o `settings.json` por run é o
  lugar natural da chave `sandbox`.

### `runner-service` — 2026-12-02

- **Como:** `/cycle` autônomo no mesmo working tree das quatro anteriores da noite, na branch
  `guilhermebittelbrunn/chore-claude-run-cycle`; o `/review` propôs `feat/runner-service`, que ainda não existe.
  Fechada pelo `/spec --sync runner-service` e arquivada com `git mv` em
  [`docs/features/runner-service/spec.md`](../../docs/features/runner-service/spec.md). Até o merge, nada disso está
  em `main`.
- **Corte, 3 de 3:** subcomando `service install|uninstall|status` (`apps/runner/src/cli.ts:217-225`, `:557-620`;
  `service.ts:410`, `:460`, `:498`) com LaunchAgent (`service.ts:158-185`, `KeepAlive`) e unit `systemd --user`
  (`service.ts:219-240`, `Restart=always`, `KillMode=mixed`), log na pasta do runner; passo "Deixar rodando sozinho"
  em Minhas credenciais (`RunnerRegistrationPanel.tsx:249-254`, `runnerCommands.ts:9`); notificação `runner_offline`
  (`sdk/.../notification.ts:3`, `:36`, `:89`) criada em `runnerOfflineDraft` (`board-notifications.ts:264-285`) com o
  nome do runner e dedupe por board em balde de 6 h (`:246-253`).
- **Fora do corte, entrou por necessidade:** `SIGTERM` tratado como Ctrl+C (`cli.ts:401-403`). Fecha o A36.
- **`/test`:** todos os critérios cobertos passaram, sem defeito de produção. 15 testes novos (runner 220, api 1751),
  `pnpm stack:run pnpm test` 14 de 14 tasks. Launchd real em `HOME` temporário: reinstalação em 0,71 s, `uninstall`
  com etapa em andamento reportando interrupção em cerca de 1 s, `uninstall` de runner revogado, `claude -p` dentro do
  LaunchAgent sem pedir login, `bootout` sem bloquear (41 ms). Sino com "Runner fora do ar" no emulador. 🔒 systemd
  com `loginctl enable-linger` (sem Linux disponível) e reinício real da máquina.
- **Deriva, a implementação divergiu da recomendação da spec (decidida no plano):** a spec recomendava avisar quem
  disparou e, em ciclo agendado, todos os membros. O plano adotou só quem disparou: ciclo não tem agendamento e é
  iniciado por uma pessoa (`orchestrator/cycle.ts:132`), as runs dele levam o `triggeredBy` dela, e só o runner de quem
  disparou pega a run (`runner-claim.ts:43`). Revisitar quando a `cycle-schedule` existir. O corte não muda.
- **Achados:** A38 (login do `claude` expira; sugerir `claude setup-token`), A39 (rolagem horizontal a 390 px,
  pré-existente), A40 (copy "Ctrl+C" em `SIGTERM`) e A41 (comandos sem formatação de código no passo 5).
- **Efeito na fila:** nenhuma spec tinha `depends_on` nesta. A `web-push-notifications` (`proposed`) dividia
  `board-notifications.ts` com ela e sai desse conflito depois do merge de `feat/runner-service`. As `approved` que
  restam, `runner-sandbox` e `run-session-log`, não dividem arquivo com esta, mas colidem com as anteriores da noite
  (`session.ts`, `runner.ts`, `run.ts`, `runner-job.ts`, `run-job.ts`), ainda sem commit.

### `ui-ux-polish` — 2026-12-03

- **Como:** pipeline completo na branch `feat/ui-ux-polish`, com retrabalho depois do primeiro `/test` (foco do
  "Nova spec", commit `297d594`). Fechada pelo `/spec --sync ui-ux-polish` e arquivada com `git mv` em
  [`docs/features/ui-ux-polish/spec.md`](../../docs/features/ui-ux-polish/spec.md). Sem PR ainda; até o merge, nada
  disso está em `main`.
- **Corte, 8 de 8:** levantamento em `analyze/visual-baseline.md` (25 achados); auditoria de código e fila nas seções
  1.4 a 1.7 do `analyze/plan.md`; `zustand` em `apps/app/package.json:37` e quatro stores em `boards/(stores)/`
  (`boardDragStore.ts:23`, `boardAnnouncerStore.ts:9`, `stageRunDialogStore.ts:38`, `boardSearchStore.tsx:15`); cards
  com `memo` (`BoardColumns.tsx:173`) e colunas lendo por seletor (`BoardColumn.tsx:98`); convenção em
  `apps/app/CLAUDE.md:28-34` e `docs/review-checklist.md:117-122`; foco do "Nova spec" restaurado
  (`NewSpecDialogHost.tsx:28-29`, `NewSpecDialog.tsx:224`); copy em quatro arquivos de `packages/internationalization`.
- **`/test`:** 24 de 25 critérios passaram; 🔒 trocar de board no meio do arraste (um board só no emulador), e ainda
  "Rodar agora", logout, toque, VoiceOver e rede lenta. Renders de card antes e depois, medidos com o mesmo teste em
  `origin/main`: `dragstart` 50 → 1, `dragover` em três colunas 150 → 0, `drop` 50 → 1, poll 50 → 1. A busca passou de
  5 montagens dos itens em cinco teclas para 0. `react-day-picker` (49.758 B) fora do chunk do quadro. No reteste, app
  com 1286 testes e typecheck limpo.
- **Deriva, a implementação divergiu e o usuário aceitou:** as páginas de 404 respondem HTTP 200 com `noindex`,
  porque o `loading.tsx` começa o streaming antes do `notFound()`; o critério foi ajustado. O R8 não entrou (A48) e
  `packages/auth` ficou intocado, embora o plano previsse uma linha ali. O fade do card movido ficou só no quadro
  (A47).
- **Achados:** A42 a A48, que viraram as tarefas diretas 12 a 18 do `BACKLOG.md`. Nenhuma spec nova.
- **Efeito na fila:** nenhuma spec tinha `depends_on` nesta. Com o merge, `packages/design-system/styles/globals.css` e
  `apps/app/package.json` saem do `contends_on`, e quem mexer em busca, arraste ou diálogos do quadro passa a seguir a
  convenção de stores.

### `runner-sandbox` — 2026-12-03

- **Como:** pipeline completo pelo `/cycle` na branch `feat/ui-ux-polish`, com o código ainda no working tree no
  fechamento (o `/review` commita logo depois). Fechada pelo `/spec --sync runner-sandbox` e arquivada com `git mv` em
  [`docs/features/runner-sandbox/spec.md`](../../docs/features/runner-sandbox/spec.md). Sem PR ainda; até o merge,
  nada disso está em `main`.
- **Corte, 5 de 5:**
  1. Bloco opcional no `board.yml`: `sandboxConfigSchema` em `packages/kanban-contract/src/boardConfig.ts:39-47`,
     ligado no schema em `:209`, desligado por padrão. A API manda o bloco no job (`runner-job.ts:39-42`); o runner
     escreve `enabled`, `failIfUnavailable` e o resto em `sandboxSettings` (`apps/runner/src/sandbox.ts:131-162`) e o
     passa pelo `--settings` (`session.ts:316-320`, `run-job.ts:426-433`). Máquina sem suporte fecha a etapa com
     `sandbox_unavailable` antes de clonar (`run-job.ts:111-124`, `:549`, `:593`), com o motivo de `sandboxSupport`
     (`sandbox.ts:63-88`) e sem nova tentativa (`kanban-contract/src/runner.ts:73`, `:210`; `run.ts:32`).
  2. Leitura negada sempre: `readDenyRules` (`sandbox.ts:114-120`) entra em `--disallowedTools` em toda sessão,
     inclusive com `--dangerously-skip-permissions` (`session.ts:93-99`, `:142-144`); com sandbox, também em
     `filesystem.denyRead` (`sandbox.ts:152-153`). Cobre `runners/`, `runs/`, `logs/`, `config.json` e `~/.ssh`.
  3. Rede: `SANDBOX_BASE_DOMAINS` (GitHub e registro do npm) mais os domínios do `board.yml`
     (`boardConfig.ts:31-37`, `:283-288`); o runner soma o host da API (`sandbox.ts:143-151`).
  4. Registro: `sandboxed` no `finish` (`runner.ts:228`, `run-job.ts:520`, `:645-647`), na run
     (`run.mapper.ts:206-207`, `runner.repository.ts:625`, rota `finish/route.ts:50`) e no `RunDTO`
     (`packages/sdk/src/types/board/run.ts:39`). O card mostra na linha do tempo (`report.ts:69-71`,
     `runner-finish.ts:30-40`) e o motivo da recusa (`cardRunReason.ts:98-99`).
  5. Kit: bloco comentado em `kit/.kanban/board.yml:95-102`.
- **`/test`:** 9 de 10 critérios passaram e 1 ficou parcial. Suítes: kanban-contract 464, api 1944, runner 302, app
  1291, emulador 180. Seis sessões reais do `claude` 2.1.321 confirmaram leitura negada, rede recusada fora da lista,
  commit e push `file://` dentro do sandbox, `.git/config` e `hooks/` só leitura e que o repositório não desliga o
  sandbox. 🔒 push ao GitHub com o `gh`, `agent-board-upload` contra a API publicada, uma etapa `/develop` inteira com
  sandbox, home atrás de link simbólico no macOS e Linux sem `bwrap`/`socat` fora do unitário. Os três primeiros estão
  na seção "Sandbox das sessões do runner" do `PRE-PRODUCTION.md`.
- **Deriva, aceita no plano:** a recusa de `--dangerously-skip-permissions` com sandbox é por etapa
  (`run-job.ts:115-117`), não na partida do runner como a spec recomendava e como a seção "Deriva" de 2026-12-03 deste
  arquivo previa em `cli.ts`; um runner atende vários boards. O sandbox aparece na linha do tempo, não num selo da
  execução. A leitura negada e o bloco ficaram mais largos que o corte (`runs/`, `logs/`, `config.json`,
  `allowUnsandboxedCommands: false`, `strictAllowlist`, `denyWrite` no `.git` do clone), e a Configuração e o
  assistente ganharam o estado do sandbox (`BoardSandboxSummary.tsx`, `BoardRulesSummary.tsx:77-78`).
- **Depois do `/test`:** a copy da seção e do kit prometia que "ligado ou não" o agente não lê a pasta do runner; foi
  reescrita para dizer que, desligado, só as ferramentas de leitura ficam proibidas (`boards.ts:1237-1238`,
  `kit/.kanban/board.yml:95-99`).
- **Achados:** A58 (baixos, tarefa direta 9 do `BACKLOG.md`, no lugar da antiga "negar leitura de
  `~/.agent-board-runner`", que esta entrega cumpriu) e A59 (brechas fora do corte, em "Precisam de decisão"). Nenhuma
  spec nova.
- **Efeito na fila:** nenhuma spec tinha `depends_on` nesta. A `run-session-log` dividia `runner.ts`, `run-job.ts` e
  `run.mapper.ts` com ela e fica liberada depois do merge de `feat/ui-ux-polish`, ou em sequência na mesma branch.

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
