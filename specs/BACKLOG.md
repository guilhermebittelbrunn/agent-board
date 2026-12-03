# Backlog do agent-board

A fila das specs em `specs/`, para decidir o que entra. **Esta é a fonte da ordem**; o arquivo de cada spec é
a fonte do conteúdo. Contrato e frontmatter: [`README.md`](README.md). Que tela cada spec constrói:
[`docs/board/SCREENS.md`](../docs/board/SCREENS.md). Evidência, gates e dependências da última auditoria:
[`reference/AUDIT.md`](reference/AUDIT.md).

## Ordem recomendada

Estado de `main` depois da PR #31, mergeada em 2026-12-01. A auditoria de 2026-12-02 conferiu as PRs #30 e #31: nenhuma
entrega um item de corte, e a fila não mudou.

| # | spec | o quê | status | valor · esforço | próximo comando |
|---|------|-------|--------|-----------------|-----------------|
| 6 | [`runner-sandbox`](features/runner-sandbox.md) | Sandbox do Claude Code, opt-in no `board.yml` | `approved` | alto · M | `/analyze runner-sandbox` |
| 7 | [`run-session-log`](features/run-session-log.md) | Execuções do card com o resumo da sessão (30 dias) | `approved` | alto · M | `/analyze run-session-log` |
| 8 | [`cycle-runs`](features/cycle-runs.md) (fatia 2) | Pausar e retomar, "Mudar"/"Concordo", infra na tela, aviso de `depends_on` | `in-progress` | alto · G | `/analyze cycle-runs` |

O lote 1 do [`AUDIT.md`](reference/AUDIT.md#lotes-paralelos) (`board-e2e-flow`, `run-heartbeat-lease` e
`webhook-delivery-dedup`), a `protected-branch-guard` e a `runner-service` foram entregues neste working tree e estão
em "Entregues"; a numeração da fila foi mantida.
Em sequência, no mesmo working tree e sem commit entre elas, as de número 1 a 5 cabem juntas; `runner-sandbox` e
`run-session-log` dividem arquivos com elas e ficam para depois
([sequência no `AUDIT.md`](reference/AUDIT.md#sequência-no-mesmo-working-tree-sem-commit-entre-as-specs)). Com a
`protected-branch-guard` entregue, a `runner-sandbox` sai do conflito com ela depois do merge de
`feat/protected-branch-guard`. Com a `runner-service`, a sequência de 1 a 5 terminou. As duas `approved` que restam
dividem arquivos ainda sem commit neste working tree e esperam o merge das branches da noite.

## Em andamento

| spec | o quê | situação |
|------|-------|----------|
| [`cycle-runs`](features/cycle-runs.md) | Várias specs da Análise à PR sem parar | Fatia 1 em `main` desde a PR #12; a fatia 2 não tem feature aberta |

## Aguardando triagem

| spec | o quê | quem colhe | fase | valor · esforço | bloqueada por |
|------|-------|-----------|------|-----------------|---------------|
| [`web-push-notifications`](features/web-push-notifications.md) | Push no celular e com a aba fechada | time | 3 | médio · M | nada; falta aprovar |
| [`kit-updates`](features/kit-updates.md) | Kit com versão, atualização e teste de sincronia | dx | 2 | médio · M | nada; falta aprovar |
| [`board-activity-log`](features/board-activity-log.md) | Quem moveu, disparou e mudou a configuração | confianca | 2 | médio · M | nada; falta aprovar |
| [`cycle-schedule`](features/cycle-schedule.md) | O ciclo começa sozinho à noite. Gate 4 | time | 3 | médio · P | fatia 2 da `cycle-runs` |

## Adiadas e substituídas

| spec | status | motivo |
|------|--------|--------|
| [`clickup-import`](features/clickup-import.md) | `deferred` | A fonte do backlog é `specs/`; reavaliar depois da fase 2. |
| [`github-actions-runner`](features/github-actions-runner.md) | `deferred` | Runner local e nuvem cobrem o MVP. |
| [`flow-metrics`](features/flow-metrics.md) | `deferred` | Aguarda `board-activity-log`, que grava as ações humanas que ela conta. |
| [`schedules-and-budgets`](features/schedules-and-budgets.md) | `superseded` | Custos e orçamento saíram do escopo; a agenda virou [`cycle-schedule`](features/cycle-schedule.md). |

## Tarefas diretas

1. Plural "1 specs" e linha do erro de YAML uma acima, em "Não prontas". Ver [A22 e A23](reference/AUDIT.md#achados-e-pendências).
2. Juntar os dois campos do status de entregue em `deliveredStatus`, aceitando `doneStatus` como sinônimo por um
   tempo (decisão de 2026-12-01). Ver [A24](reference/AUDIT.md#achados-e-pendências).
3. Selo "Ciclo" no card pendente de um ciclo em andamento. Ver [A16](reference/AUDIT.md#achados-e-pendências).
4. GitHub App: conferir `Pull requests: Read and write` e `Contents: Read and write`, assinar os quatro eventos e
   levar um card de teste até Aguardando PR (item 5 do `docs/PRE-PRODUCTION.md`). Ver [A15](reference/AUDIT.md#achados-e-pendências).
5. Marcar `review` como `done` no `STATE.md` das dez features da fase 1. Ver [A12](reference/AUDIT.md#achados-e-pendências).
6. Corrigir as menções ao Agent SDK em `docs/board/` e pôr as specs da fase 2 na tabela do `ROADMAP.md`. Ver
   [A11 e A27](reference/AUDIT.md#achados-e-pendências).
7. PRs do Dependabot #3, #4 e #6 seguem vermelhas; #20, #21 e #22 estão verdes e esperam merge. Ver
   [A2](reference/AUDIT.md#achados-e-pendências).
8. Ligar o CodeQL na configuração padrão do GitHub: o repositório é público, e a licença só é exigida em
   repositório privado.
9. Fechar a PR #26 (`melhoras-na-visualizacao-do-board`): rodar `/spec --sync melhoras-na-visualizacao-do-board` na
   branch dela e fazer o merge. Ver [A31](reference/AUDIT.md#achados-e-pendências).
10. Negar leitura de `~/.agent-board-runner` na sessão do agente, nas regras de permissão do runner. Item
   antecipado da [`runner-sandbox`](features/runner-sandbox.md), que não depende do sandbox.
11. Runner pergunta ao board se a run segue ativa ao acordar e manda heartbeat durante o clone e o install. Ver
   [A32](reference/AUDIT.md#achados-e-pendências).
12. Diálogo "Descartar proposta" da descoberta devolve o foco a quem abriu, como o "Nova spec" já faz. Ver
   [A42](reference/AUDIT.md#achados-e-pendências).
13. Foco do teclado se perde quando o poll move o card focado para outra coluna. Ver
   [A43](reference/AUDIT.md#achados-e-pendências).
14. 404 de ciclo e de descoberta com texto próprio e "Voltar" para o board, em vez da copy do 404 do board. Ver
   [A44](reference/AUDIT.md#achados-e-pendências).
15. Achados baixos da `ui-ux-polish`: ⌘K na página de 404, link de voltar com 20 px a 390 px, ponta da barra do ciclo,
   "Não prontas" com rolagem própria, e V15, V17, V19, V20 e V23 do levantamento. Ver
   [A45](reference/AUDIT.md#achados-e-pendências).
16. Regra de lint que impeça importar os barrels `components/ui` e `components/form/hookform` do design system no app.
   Ver [A46](reference/AUDIT.md#achados-e-pendências).
17. Fade do card movido também na visão Lista. Ver [A47](reference/AUDIT.md#achados-e-pendências).
18. R8: separar sessão e ações no contexto do `AuthProvider` para o valor ficar estável. Ver
   [A48](reference/AUDIT.md#achados-e-pendências).

## Precisam de decisão

- Quem virou `viewer` pode apagar a própria credencial? Hoje o `DELETE` exige `trigger`. **Recomendação:** liberar
  o `DELETE` da própria linha para qualquer membro.
- Ciclo parado por falha: com `onFailure: stop` e duas specs ao mesmo tempo, o próximo ciclo da fila começa antes de
  a spec viva terminar a etapa. **Recomendação:** rever na fatia 2 da `cycle-runs`.
- Contraste de 2,82:1 do ponto verde de checks no tema escuro. **Recomendação:** corrigir junto com a tarefa direta 3.
- Três ajustes vistos na `spec-authoring`: o assistente de criação do quadro não mostra Rascunhos, clicar fora do
  diálogo Nova spec descarta o texto e arquivos pequenos aparecem como "1 kB". **Recomendação:** corrigir o segundo
  como tarefa direta.

## Decisões de 2026-12-01

- "Não prontas" fica agrupada por motivo, como está no código; a `melhorar-a-organizacao-de-status` foi corrigida e
  arquivada.
- O status de entregue no `board.yml` fica `deliveredStatus`, com `doneStatus` aceito como sinônimo por um tempo
  (tarefa direta 2).

## Entregues

29 specs arquivadas em `docs/features/<slug>/spec.md`. O board lê esta tabela para saber que uma dependência
foi entregue, então toda spec arquivada precisa de uma linha com link. Detalhes da conferência no
[`AUDIT.md`](reference/AUDIT.md).

| spec | arquivada em | onde |
|------|--------------|------|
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
| `firestore-read-budget` | 2026-11-29 | [`docs/features/firestore-read-budget/spec.md`](../docs/features/firestore-read-budget/spec.md) (PR #23) |
| `melhorar-a-organizacao-de-status` | 2026-12-01 | [`docs/features/melhorar-a-organizacao-de-status/spec.md`](../docs/features/melhorar-a-organizacao-de-status/spec.md) (PR #17) |
| `design-overhaul` | 2026-12-01 | [`docs/features/design-overhaul/spec.md`](../docs/features/design-overhaul/spec.md) (PR #19) |
| `melhora-na-etapa-de-testes` | 2026-12-01 | [`docs/features/melhora-na-etapa-de-testes/spec.md`](../docs/features/melhora-na-etapa-de-testes/spec.md) (PR #24) |
| `fluxo-de-criacao-de-pr` | 2026-12-01 | [`docs/features/fluxo-de-criacao-de-pr/spec.md`](../docs/features/fluxo-de-criacao-de-pr/spec.md) (PR #25) |
| `spec-discovery` | 2026-12-01 | [`docs/features/spec-discovery/spec.md`](../docs/features/spec-discovery/spec.md) (PR #27) |
| `cloud-routines-runner` | 2026-12-01 | [`docs/features/cloud-routines-runner/spec.md`](../docs/features/cloud-routines-runner/spec.md) (PR #29) |
| `board-e2e-flow` | 2026-12-02 | [`docs/features/board-e2e-flow/spec.md`](../docs/features/board-e2e-flow/spec.md) (branch `test/board-e2e-flow`, sem PR ainda) |
| `run-heartbeat-lease` | 2026-12-02 | [`docs/features/run-heartbeat-lease/spec.md`](../docs/features/run-heartbeat-lease/spec.md) (branch `feat/run-heartbeat-lease`, sem PR ainda) |
| `webhook-delivery-dedup` | 2026-12-02 | [`docs/features/webhook-delivery-dedup/spec.md`](../docs/features/webhook-delivery-dedup/spec.md) (branch `api/feat/webhook-delivery-dedup`, sem PR ainda) |
| `protected-branch-guard` | 2026-12-02 | [`docs/features/protected-branch-guard/spec.md`](../docs/features/protected-branch-guard/spec.md) (branch `feat/protected-branch-guard`, sem PR ainda) |
| `runner-service` | 2026-12-02 | [`docs/features/runner-service/spec.md`](../docs/features/runner-service/spec.md) (branch `feat/runner-service`, sem PR ainda) |
| `ui-ux-polish` | 2026-12-03 | [`docs/features/ui-ux-polish/spec.md`](../docs/features/ui-ux-polish/spec.md) (branch `feat/ui-ux-polish`, sem PR ainda) |

## Contadores

`approved` 2 · `proposed` 4 · `in-progress` 1 · `deferred` 3 · `superseded` 1 · entregues 29. Última auditoria:
2026-12-02 ([`AUDIT.md`](reference/AUDIT.md)).
