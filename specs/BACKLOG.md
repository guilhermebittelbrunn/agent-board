# Backlog do agent-board

A fila das specs em `specs/`, para decidir o que entra. **Esta é a fonte da ordem**; o arquivo de cada spec é
a fonte do conteúdo. Contrato e frontmatter: [`README.md`](README.md). Que tela cada spec constrói:
[`docs/board/SCREENS.md`](../docs/board/SCREENS.md). Evidência, gates e dependências da última auditoria:
[`reference/AUDIT.md`](reference/AUDIT.md).

## Ordem recomendada

Estado de `main` depois da PR #18, mergeada em 2026-11-29.

| # | spec | o quê | status | valor · esforço | próximo comando |
|---|------|-------|--------|-----------------|-----------------|
| 1 | [`melhorar-a-organizacao-de-status`](features/melhorar-a-organizacao-de-status.md) | Status traduzidos, entregues em Concluído e modo lista; falta decidir o agrupamento de "Não prontas" | `in-progress` | médio · M | decidir (ver "Precisam de decisão") e depois `/spec --sync melhorar-a-organizacao-de-status` |
| 2 | [`cycle-runs`](features/cycle-runs.md) (fatia 2) | Pausar e retomar, "Mudar"/"Concordo", infra na tela, aviso de `depends_on` | `in-progress` | alto · G | `/analyze cycle-runs` |
| 3 | [`cloud-routines-runner`](features/cloud-routines-runner.md) | Etapas com o notebook fechado. Gate 3 | `proposed` | médio · M | aprovar → `/analyze cloud-routines-runner` |
| 4 | [`spec-discovery`](features/spec-discovery.md) | Propostas de spec com evidência, triadas no board | `proposed` | médio · M | aprovar → `/analyze spec-discovery` |
| 5 | [`cycle-schedule`](features/cycle-schedule.md) | O ciclo começa sozinho à noite. Gate 4 | `proposed` | médio · P | bloqueada pela fatia 2 da `cycle-runs` |

## Em andamento

| spec | o quê | situação |
|------|-------|----------|
| [`melhorar-a-organizacao-de-status`](features/melhorar-a-organizacao-de-status.md) | Status, Concluído e modo lista | Em `main` pela PR #17; o merge da PR #18 tirou o agrupamento por status de "Não prontas" |
| [`cycle-runs`](features/cycle-runs.md) | Várias specs da Análise à PR sem parar | Fatia 1 de 2 em `main` desde a PR #12 |
| [`design-overhaul`](features/design-overhaul.md) | Sistema visual próprio e passada em todas as telas; sai antd e react-toastify | Em implementação na branch `feat/design-overhaul` |

## Aguardando triagem

| spec | o quê | fase | valor · esforço | bloqueada por |
|------|-------|------|-----------------|---------------|
| [`cloud-routines-runner`](features/cloud-routines-runner.md) | Etapas com o notebook fechado. Gate 3 | 2 | médio · M | nada; falta aprovar |
| [`spec-discovery`](features/spec-discovery.md) | Propostas de spec com evidência, triadas no board | 3 | médio · M | nada; falta aprovar |
| [`cycle-schedule`](features/cycle-schedule.md) | O ciclo começa sozinho à noite. Gate 4 | 3 | médio · P | `cycle-runs` inteira |

## Adiadas e substituídas

| spec | status | motivo |
|------|--------|--------|
| [`clickup-import`](features/clickup-import.md) | `deferred` | A fonte do backlog é `specs/`; reavaliar depois da fase 2. |
| [`github-actions-runner`](features/github-actions-runner.md) | `deferred` | Runner local e nuvem cobrem o MVP. |
| [`schedules-and-budgets`](features/schedules-and-budgets.md) | `superseded` | Custos e orçamento saíram do escopo; a agenda virou [`cycle-schedule`](features/cycle-schedule.md). |

## Tarefas diretas

1. Plural "1 specs" e linha do erro de YAML uma acima, em "Não prontas". Ver [A22 e A23](reference/AUDIT.md#achados-e-pendências).
2. Juntar `doneStatus` e `deliveredStatus` num campo só, depois da decisão abaixo. Ver [A24](reference/AUDIT.md#achados-e-pendências).
3. Selo "Ciclo" no card pendente de um ciclo em andamento. Ver [A16](reference/AUDIT.md#achados-e-pendências).
4. GitHub App: conferir `Pull requests: Read and write`, assinar os quatro eventos e levar um card de teste até
   Aguardando PR (item 5 do `docs/PRE-PRODUCTION.md`). Ver [A15](reference/AUDIT.md#achados-e-pendências).
5. Marcar `review` como `done` no `STATE.md` das dez features da fase 1. Ver [A12](reference/AUDIT.md#achados-e-pendências).
6. Corrigir as menções ao Agent SDK em `docs/board/` e pôr as specs novas na tabela da fase 2 do `ROADMAP.md`. Ver
   [A11 e A27](reference/AUDIT.md#achados-e-pendências).
7. PRs do Dependabot #3, #4 e #6 seguem vermelhas; a #13 está verde. Ver [A2](reference/AUDIT.md#achados-e-pendências).

## Precisam de decisão

- "Não prontas" agrupada por motivo (como ficou depois do merge da PR #18) ou por status (como a
  `melhorar-a-organizacao-de-status` pedia)? **Recomendação:** ficar com o agrupamento por motivo, que diz o que
  falta para a spec andar e já mostra o selo de status em cada linha; corrigir a spec e arquivá-la.
- Qual nome fica no `board.yml` para o status de entregue, `doneStatus` ou `deliveredStatus`? **Recomendação:**
  `deliveredStatus`, o que a sincronização usa para levar a Concluído, aceitando `doneStatus` como sinônimo por um
  tempo para não quebrar repositório que já configurou.
- Quem virou `viewer` pode apagar a própria credencial? Hoje o `DELETE` exige `trigger`. **Recomendação:** liberar
  o `DELETE` da própria linha para qualquer membro; apagar segredo próprio não gasta nada.
- Ciclo parado por falha: com `onFailure: stop` e duas specs ao mesmo tempo, o próximo ciclo da fila começa antes de
  a spec viva terminar a etapa. **Recomendação:** rever na fatia 2 da `cycle-runs`.
- Contraste de 2,82:1 do ponto verde de checks no tema escuro, aceito no `/test` da `pr-flow`. **Recomendação:**
  corrigir junto com a tarefa direta 3, que mexe no mesmo card.
- Três ajustes de produto vistos na `spec-authoring` e não feitos: o assistente de criação do quadro não mostra
  Rascunhos, clicar fora do diálogo Nova spec descarta o texto e arquivos pequenos aparecem como "1 kB".
  **Recomendação:** corrigir o segundo como tarefa direta; os outros dois podem esperar.

## Entregues

| spec | data | onde |
|------|------|------|
| `fork-cleanup` | 2026-11-25 | [`docs/features/fork-cleanup/spec.md`](../docs/features/fork-cleanup/spec.md) (PR #1, fase 0) |
| `github-app-integration` | 2026-11-27 | [`docs/features/github-app-integration/spec.md`](../docs/features/github-app-integration/spec.md) (PR #8) |
| `github-sign-in` | 2026-11-27 | [`docs/features/github-sign-in/spec.md`](../docs/features/github-sign-in/spec.md) (PR #8) |
| `board-import` | 2026-11-27 | [`docs/features/board-import/spec.md`](../docs/features/board-import/spec.md) (PR #8) |
| `board-members` | 2026-11-27 | [`docs/features/board-members/spec.md`](../docs/features/board-members/spec.md) (PR #8) |
| `card-backlog` | 2026-11-27 | [`docs/features/card-backlog/spec.md`](../docs/features/card-backlog/spec.md) (PR #8) |
| `theme-toggle` | 2026-11-27 | [`docs/features/theme-toggle/spec.md`](../docs/features/theme-toggle/spec.md) (PR #8) |
| `card-timeline` | 2026-11-27 | [`docs/features/card-timeline/spec.md`](../docs/features/card-timeline/spec.md) (PR #8) |
| `orchestrator` | 2026-11-27 | [`docs/features/orchestrator/spec.md`](../docs/features/orchestrator/spec.md) (PR #8) |
| `agent-contract` | 2026-11-27 | [`docs/features/agent-contract/spec.md`](../docs/features/agent-contract/spec.md) (PR #8) |
| `local-runner` | 2026-11-27 | [`docs/features/local-runner/spec.md`](../docs/features/local-runner/spec.md) (PR #8) |
| `spec-authoring` | 2026-11-27 | [`docs/features/spec-authoring/spec.md`](../docs/features/spec-authoring/spec.md) (PR #12) |
| `app-cleanup` | 2026-11-27 | [`docs/features/app-cleanup/spec.md`](../docs/features/app-cleanup/spec.md) (PR #12) |
| `pr-flow` | 2026-11-27 | [`docs/features/pr-flow/spec.md`](../docs/features/pr-flow/spec.md) (PR #12) |
| `execution-credentials` | 2026-11-27 | [`docs/features/execution-credentials/spec.md`](../docs/features/execution-credentials/spec.md) (PR #12) |
| `backlog-approval` | 2026-11-29 | [`docs/features/backlog-approval/spec.md`](../docs/features/backlog-approval/spec.md) (PR #18) |
| `firestore-read-budget` | 2026-11-29 | [`docs/features/firestore-read-budget/spec.md`](../docs/features/firestore-read-budget/spec.md) (branch `feat/firestore-read-budget`, sem PR ainda) |

## Contadores

`proposed` 3 · `approved` 0 · `in-progress` 2 · `deferred` 2 · `superseded` 1 · entregues 17. Última auditoria:
2026-11-29, depois do merge da PR #18 ([`AUDIT.md`](reference/AUDIT.md)). A `firestore-read-budget` foi fechada na
própria branch e só chega a `main` com o merge dela.
