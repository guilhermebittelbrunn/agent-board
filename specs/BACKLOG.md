# Backlog do agent-board

A fila das specs em `specs/`, para decidir o que entra. **Esta é a fonte da ordem**; o arquivo de cada spec é
a fonte do conteúdo. Contrato e frontmatter: [`README.md`](README.md). Que tela cada spec constrói:
[`docs/board/SCREENS.md`](../docs/board/SCREENS.md). Evidência, gates e dependências da última auditoria:
[`reference/AUDIT.md`](reference/AUDIT.md).

## Ordem recomendada

Estado de `main` depois da PR #73, mergeada em 2026-12-09 (`498c2332`). A auditoria de 2026-12-09 arquivou nove specs
entregues pelas PRs #39, #42, #45, #46, #47, #52, #53 e #54.

| # | spec | o quê | quem colhe | fase | valor · esforço | bloqueada por |
|---|------|-------|-----------|------|-----------------|---------------|

A fila está vazia: a `run-permission-denials` foi entregue na branch `feat/run-permission-denials`.

## Em andamento

Nenhuma.

## Aguardando triagem

| spec | o quê | quem colhe | fase | valor · esforço | bloqueada por |
|------|-------|-----------|------|-----------------|---------------|

## Rejeitadas e substituídas

| spec | status | motivo |
|------|--------|--------|
| [`clickup-import`](features/clickup-import.md) | `rejected` | Valor baixo; o `/analyze` já aceita o ID do ClickUp. Decisão de 2026-12-04. |
| [`github-actions-runner`](features/github-actions-runner.md) | `superseded` | A nuvem ([`cloud-routines-runner`](../docs/features/cloud-routines-runner/spec.md)) já roda etapas fora da máquina de quem dispara. Decisão de 2026-12-04. |
| [`schedules-and-budgets`](features/schedules-and-budgets.md) | `superseded` | Custos e orçamento saíram do escopo; a agenda virou [`cycle-schedule`](../docs/features/cycle-schedule/spec.md). |

## Tarefas diretas

O número de cada tarefa não muda quando outra sai da lista, porque o `AUDIT.md` cita as tarefas pelo número. As que
saíram nesta rodada (3, 22, 24 e 25) estão em "Tarefas diretas entregues" no `AUDIT.md`.

- `T1` Linha do erro de YAML uma acima, em "Não prontas". Ver [A23](reference/AUDIT.md#achados-e-pendências).
- `T2` Juntar os dois campos do status de entregue em `deliveredStatus`, aceitando `doneStatus` como sinônimo por um
  tempo (decisão de 2026-12-01). Ver [A24](reference/AUDIT.md#achados-e-pendências).
- `T4` GitHub App: `Contents` e `Pull requests` já estão em leitura e escrita. Faltam assinar os eventos `Pull request`,
  `Pull request review`, `Issue comment`, `Check suite` e `Status`, conferir `Commit statuses: Read-only` e levar um card
  de teste até Aguardando PR. Ver [A15](reference/AUDIT.md#achados-e-pendências).
- `T5` Marcar `review` como `done` no `STATE.md` das dez features da fase 1 e da `firestore-read-budget`. Ver
  [A12](reference/AUDIT.md#achados-e-pendências).
- `T6` Corrigir as menções ao Agent SDK em `docs/board/` e pôr as specs da fase 2 e da fase 3 nas tabelas do
  `ROADMAP.md`. Ver [A11 e A27](reference/AUDIT.md#achados-e-pendências).
- `T7` PRs do Dependabot abertas: #4, #6, #20, #21, #43 e #75. Ver [A2](reference/AUDIT.md#achados-e-pendências).
- `T8` Ligar o CodeQL na configuração padrão do GitHub: o repositório é público, e a licença só é exigida em
  repositório privado.
- `T9` Achados baixos da `runner-sandbox`: frase repetida no relatório da recusa por sandbox, `text-[13px]` e `break-all`
  na lista de domínios da Configuração, teste da página com a seção nova. Ver [A58](reference/AUDIT.md#achados-e-pendências).
- `T10` Runner pergunta ao board se a run segue ativa ao acordar e manda heartbeat durante o clone e o install. Ver
  [A32](reference/AUDIT.md#achados-e-pendências).
- `T11` Diálogo "Descartar proposta" da descoberta devolve o foco a quem abriu. Ver
  [A42](reference/AUDIT.md#achados-e-pendências).
- `T12` Foco do teclado se perde quando o poll move o card focado para outra coluna. Ver
  [A43](reference/AUDIT.md#achados-e-pendências).
- `T13` 404 de ciclo e de descoberta com texto próprio e "Voltar" para o board. Ver
  [A44](reference/AUDIT.md#achados-e-pendências).
- `T14` Achados baixos da `ui-ux-polish`: ⌘K na página de 404, link de voltar com 20 px a 390 px, ponta da barra do
  ciclo, "Não prontas" com rolagem própria, e V15, V17, V19, V20 e V23 do levantamento. Ver
  [A45](reference/AUDIT.md#achados-e-pendências).
- `T15` Regra de lint que impeça importar os barrels `components/ui` e `components/form/hookform` do design system no
  app. Ver [A46](reference/AUDIT.md#achados-e-pendências).
- `T16` Fade do card movido também na visão Lista. Ver [A47](reference/AUDIT.md#achados-e-pendências).
- `T17` R8: separar sessão e ações no contexto do `AuthProvider`. Ver [A48](reference/AUDIT.md#achados-e-pendências).
- `T18` Busca do board com gatilho visível no detalhe do card, no detalhe do ciclo e em Novo ciclo, para quem está no
  celular. Ver [A50](reference/AUDIT.md#achados-e-pendências).
- `T19` Tirar o aviso de `node:crypto` no Edge Runtime do build da API. Ver [A51](reference/AUDIT.md#achados-e-pendências).
- `T20` Contar como disponível só o runner pronto no contador de runners da barra, em Novo ciclo e em Descobertas. Ver
  [A53](reference/AUDIT.md#achados-e-pendências).
- `T21` Texto "Interrompida no runner" sem "Ctrl+C" quando o runner parou por `SIGTERM`, e os comandos do passo 5 com
  formatação de código. Ver [A40 e A41](reference/AUDIT.md#achados-e-pendências).
- `T23` Em "Não prontas", esconder ou recolher as specs `rejected` e `superseded`. A PR #74 deu a elas o botão
  Descartar, mas o grupo continua aberto. Ver [A61](reference/AUDIT.md#achados-e-pendências).
- `T26` Etapa seguinte falha na primeira tentativa porque o worktree da etapa anterior ainda existe na mesma máquina:
  o runner que pega o job recusa a branch que outro worktree usa. Ver [A64](reference/AUDIT.md#achados-e-pendências).
- `T27` Na página inteira do card, a 1280x700, o campo de comentário fica abaixo da dobra. Ver
  [A65](reference/AUDIT.md#achados-e-pendências).

## Precisam de decisão

- Quem virou `viewer` pode apagar a própria credencial? Hoje o `DELETE` exige `trigger`. **Recomendação:** liberar
  o `DELETE` da própria linha para qualquer membro.
- Dois ajustes vistos na `spec-authoring` seguem abertos: o assistente de criação do quadro não mostra Rascunhos, e
  arquivos pequenos aparecem como "1 kB". O terceiro (clicar fora do diálogo descartava o texto) saiu com o rascunho
  preservado da PR #42. **Recomendação:** corrigir o "1 kB" como tarefa direta e deixar o assistente como está.
- Selo de limite de uso com reset além de 24 horas mostra só a hora. **Recomendação:** data e hora nesse caso, como o
  detalhe do card já faz ([A52](reference/AUDIT.md#achados-e-pendências)).
- Brechas que ficaram fora da `runner-sandbox`: runner anterior ao sandbox roda sem ele num board que pede (o aviso só
  vem na nota de fim); o runner não confere a versão do Claude Code (abaixo da 2.1.285 o repositório afrouxa o
  sandbox); no Linux a sessão lê `~/.claude/.credentials.json`, `~/.config/gh` e `~/.aws`; `repos/` e `worktrees/` de
  outros boards seguem legíveis. **Recomendação:** juntar numa spec só, escrita antes de ligar o sandbox num board real
  ([A59](reference/AUDIT.md#achados-e-pendências)).
- O aviso de sincronização do backlog diz "spec" em três textos, embora a interface tenha passado a dizer "tarefa".
  **Recomendação:** trocar por "tarefa", como no resto do app ([A66](reference/AUDIT.md#achados-e-pendências)).
- Resultado da correção de CI com push: chega ao card só pelo `post_update` e pelo relatório do agente, e o app não
  mostra o `checksReport`. **Recomendação:** deixar como está até o primeiro uso real mostrar que falta algo
  ([A67](reference/AUDIT.md#achados-e-pendências)).

## Entregues

74 specs arquivadas em `docs/features/<slug>/spec.md`. O board lê esta tabela para saber que uma dependência
foi entregue, então toda spec arquivada precisa de uma linha com link. Detalhes da conferência no
[`AUDIT.md`](reference/AUDIT.md).

| spec | arquivada em | onde |
|------|--------------|------|
| `chat-webhook-notifications` | 2026-12-23 | [`docs/features/chat-webhook-notifications/spec.md`](../docs/features/chat-webhook-notifications/spec.md) (branch `feat/chat-webhook-notifications`; PR ainda não aberta) |
| `run-permission-denials` | 2026-12-20 | [`docs/features/run-permission-denials/spec.md`](../docs/features/run-permission-denials/spec.md) (branch `feat/run-permission-denials`; PR ainda não aberta) |
| `stage-duration-forecast` | 2026-12-20 | [`docs/features/stage-duration-forecast/spec.md`](../docs/features/stage-duration-forecast/spec.md) (branch `feat/stage-duration-forecast`; PR ainda não aberta) |
| `followup-suggestions` | 2026-12-19 | [`docs/features/followup-suggestions/spec.md`](../docs/features/followup-suggestions/spec.md) (branch `feat/followup-suggestions`; PR ainda não aberta) |
| `board-repo-setup` | 2026-12-18 | [`docs/features/board-repo-setup/spec.md`](../docs/features/board-repo-setup/spec.md) (branch `feat/board-repo-setup`; PR ainda não aberta) |
| `run-data-retention` | 2026-12-16 | [`docs/features/run-data-retention/spec.md`](../docs/features/run-data-retention/spec.md) (branch `feat/run-data-retention`; PR ainda não aberta) |
| `melhora-na-visualizacao-dos-cards` | 2026-12-16 | [`docs/features/melhora-na-visualizacao-dos-cards/spec.md`](../docs/features/melhora-na-visualizacao-dos-cards/spec.md) (branch `feat/melhora-na-visualizacao-dos-cards`; PR ainda não aberta) |
| `base-ci-after-merge` | 2026-12-16 | [`docs/features/base-ci-after-merge/spec.md`](../docs/features/base-ci-after-merge/spec.md) (branch `feat/base-ci-after-merge`; PR ainda não aberta) |
| `ask-reply-from-notification` | 2026-12-16 | [`docs/features/ask-reply-from-notification/spec.md`](../docs/features/ask-reply-from-notification/spec.md) (branch `feat/ask-reply-from-notification`; PR ainda não aberta) |
| `delivery-notes` | 2026-12-16 | [`docs/features/delivery-notes/spec.md`](../docs/features/delivery-notes/spec.md) (branch `feat/delivery-notes`; PR ainda não aberta) |
| `pr-preview-link` | 2026-12-14 | [`docs/features/pr-preview-link/spec.md`](../docs/features/pr-preview-link/spec.md) (branch `feat/pr-preview-link`; PR ainda não aberta) |
| `infra-pending-checklist` | 2026-12-11 | [`docs/features/infra-pending-checklist/spec.md`](../docs/features/infra-pending-checklist/spec.md) (branch `feat/infra-pending-checklist`; PR ainda não aberta) |
| `card-branch-changes` | 2026-12-11 | [`docs/features/card-branch-changes/spec.md`](../docs/features/card-branch-changes/spec.md) (branch `feat/card-branch-changes`) |
| `dispatch-model-override` | 2026-12-11 | [`docs/features/dispatch-model-override/spec.md`](../docs/features/dispatch-model-override/spec.md) (branch `feat/dispatch-model-override`) |
| `boards-waiting-overview` | 2026-12-14 | [`docs/features/boards-waiting-overview/spec.md`](../docs/features/boards-waiting-overview/spec.md) (branch `feat/boards-waiting-overview`; PR ainda não aberta) |
| `stage-result-badge` | 2026-12-11 | [`docs/features/stage-result-badge/spec.md`](../docs/features/stage-result-badge/spec.md) (branch `feat/stage-result-badge`) |
| `turn-limit-resume` | 2026-12-16 | [`docs/features/turn-limit-resume/spec.md`](../docs/features/turn-limit-resume/spec.md) (branch `feat/turn-limit-resume`; PR ainda não aberta) |
| `cycle-schedule` | 2026-12-10 | [`docs/features/cycle-schedule/spec.md`](../docs/features/cycle-schedule/spec.md) (PR #78) |
| `board-dispatch-pause` | 2026-12-09 | [`docs/features/board-dispatch-pause/spec.md`](../docs/features/board-dispatch-pause/spec.md) (PR #45; arquivada na auditoria) |
| `melhorar-os-elementos-visuais-no` | 2026-12-09 | [`docs/features/melhorar-os-elementos-visuais-no/spec.md`](../docs/features/melhorar-os-elementos-visuais-no/spec.md) (PR #39; arquivada na auditoria) |
| `preciso-que-voce-faca-melhorias` | 2026-12-09 | [`docs/features/preciso-que-voce-faca-melhorias/spec.md`](../docs/features/preciso-que-voce-faca-melhorias/spec.md) (PR #42, com ressalva; arquivada na auditoria) |
| `melhorias-na-ui-1-melhorias` | 2026-12-09 | [`docs/features/melhorias-na-ui-1-melhorias/spec.md`](../docs/features/melhorias-na-ui-1-melhorias/spec.md) (PR #47; arquivada na auditoria) |
| `run-session-log` | 2026-12-09 | [`docs/features/run-session-log/spec.md`](../docs/features/run-session-log/spec.md) (PR #46; arquivada na auditoria) |
| `runner-corrigindo-pipiline-hoje-ja` | 2026-12-09 | [`docs/features/runner-corrigindo-pipiline-hoje-ja/spec.md`](../docs/features/runner-corrigindo-pipiline-hoje-ja/spec.md) (PR #53; arquivada na auditoria) |
| `pr-checks-autofix` | 2026-12-09 | [`docs/features/pr-checks-autofix/spec.md`](../docs/features/pr-checks-autofix/spec.md) (PRs #35 e #53; arquivada na auditoria) |
| `runner-repo-deny-rules` | 2026-12-09 | [`docs/features/runner-repo-deny-rules/spec.md`](../docs/features/runner-repo-deny-rules/spec.md) (PR #52; arquivada na auditoria) |
| `runner-secret-scan` | 2026-12-09 | [`docs/features/runner-secret-scan/spec.md`](../docs/features/runner-secret-scan/spec.md) (PR #54; arquivada na auditoria) |
| `discard-pr-copy` | 2026-12-09 | [`docs/features/discard-pr-copy/spec.md`](../docs/features/discard-pr-copy/spec.md) (PR #73) |
| `melhoras-gerais-em-ui-ux` | 2026-12-09 | [`docs/features/melhoras-gerais-em-ui-ux/spec.md`](../docs/features/melhoras-gerais-em-ui-ux/spec.md) (PR #74) |
| `pr-merge-without-checks` | 2026-12-09 | [`docs/features/pr-merge-without-checks/spec.md`](../docs/features/pr-merge-without-checks/spec.md) (PR #71) |
| `artifacts-by-stage` | 2026-12-09 | [`docs/features/artifacts-by-stage/spec.md`](../docs/features/artifacts-by-stage/spec.md) (PR #72) |
| `sequential-flow` | 2026-12-08 | [`docs/features/sequential-flow/spec.md`](../docs/features/sequential-flow/spec.md) (PR #69) |
| `artifact-preview` | 2026-12-08 | [`docs/features/artifact-preview/spec.md`](../docs/features/artifact-preview/spec.md) (PR #66) |
| `card-discard` | 2026-12-08 | [`docs/features/card-discard/spec.md`](../docs/features/card-discard/spec.md) (PR #65) |
| `backlog-sync-audit` | 2026-12-07 | [`docs/features/backlog-sync-audit/spec.md`](../docs/features/backlog-sync-audit/spec.md) (PR #62) |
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
| `board-e2e-flow` | 2026-12-02 | [`docs/features/board-e2e-flow/spec.md`](../docs/features/board-e2e-flow/spec.md) (PR #32) |
| `run-heartbeat-lease` | 2026-12-02 | [`docs/features/run-heartbeat-lease/spec.md`](../docs/features/run-heartbeat-lease/spec.md) (PR #32) |
| `webhook-delivery-dedup` | 2026-12-02 | [`docs/features/webhook-delivery-dedup/spec.md`](../docs/features/webhook-delivery-dedup/spec.md) (PR #32) |
| `protected-branch-guard` | 2026-12-02 | [`docs/features/protected-branch-guard/spec.md`](../docs/features/protected-branch-guard/spec.md) (PR #32) |
| `runner-service` | 2026-12-02 | [`docs/features/runner-service/spec.md`](../docs/features/runner-service/spec.md) (PR #32) |
| `ui-ux-polish` | 2026-12-03 | [`docs/features/ui-ux-polish/spec.md`](../docs/features/ui-ux-polish/spec.md) (PR #41) |
| `runner-sandbox` | 2026-12-03 | [`docs/features/runner-sandbox/spec.md`](../docs/features/runner-sandbox/spec.md) (PR #41, junto com a `ui-ux-polish`) |
| `melhoras-na-visualizacao-do-board` | 2026-12-03 | [`docs/features/melhoras-na-visualizacao-do-board/spec.md`](../docs/features/melhoras-na-visualizacao-do-board/spec.md) (PR #26) |
| `adicionar-uma-barra-de-pesquisa` | 2026-12-03 | [`docs/features/adicionar-uma-barra-de-pesquisa/spec.md`](../docs/features/adicionar-uma-barra-de-pesquisa/spec.md) (PR #33) |
| `web-push-notifications` | 2026-12-03 | [`docs/features/web-push-notifications/spec.md`](../docs/features/web-push-notifications/spec.md) (PR #34) |
| `usage-limit-pause` | 2026-12-03 | [`docs/features/usage-limit-pause/spec.md`](../docs/features/usage-limit-pause/spec.md) (PR #36) |
| `board-activity-log` | 2026-12-03 | [`docs/features/board-activity-log/spec.md`](../docs/features/board-activity-log/spec.md) (PR #37) |
| `runner-health-check` | 2026-12-03 | [`docs/features/runner-health-check/spec.md`](../docs/features/runner-health-check/spec.md) (PR #38) |
| `cycle-runs` | 2026-12-04 | [`docs/features/cycle-runs/spec.md`](../docs/features/cycle-runs/spec.md) (PR #12, fatia 1; a fatia 2 virou a `cycle-controls`) |
| `cycle-controls` | 2026-12-07 | [`docs/features/cycle-controls/spec.md`](../docs/features/cycle-controls/spec.md) (PR #60) |
| `runner-parallel-slots` | 2026-12-04 | [`docs/features/runner-parallel-slots/spec.md`](../docs/features/runner-parallel-slots/spec.md) (PR #49) |
| `kit-updates` | 2026-12-05 | [`docs/features/kit-updates/spec.md`](../docs/features/kit-updates/spec.md) (PR #57) |
| `flow-metrics` | 2026-12-07 | [`docs/features/flow-metrics/spec.md`](../docs/features/flow-metrics/spec.md) (PR #61) |
| `stage-executor-choice` | 2026-12-07 | [`docs/features/stage-executor-choice/spec.md`](../docs/features/stage-executor-choice/spec.md) (PR #59; inclui a tarefa direta 22, A60) |
| `stage-rerun-feedback` | 2026-12-05 | [`docs/features/stage-rerun-feedback/spec.md`](../docs/features/stage-rerun-feedback/spec.md) (PR #58) |
| `fila-de-runners-hoje-eu` | 2026-12-18 | [`docs/features/fila-de-runners-hoje-eu/spec.md`](../docs/features/fila-de-runners-hoje-eu/spec.md) (branch `feat/fila-de-runners-hoje-eu`) |
| `card-live-activity` | 2026-12-19 | [`docs/features/card-live-activity/spec.md`](../docs/features/card-live-activity/spec.md) (branch `feat/card-live-activity`) |
| `board-card-filters` | 2026-12-20 | [`docs/features/board-card-filters/spec.md`](../docs/features/board-card-filters/spec.md) (branch `feat/board-card-filters`) |

## Contadores

`approved` 0 · `proposed` 0 · `in-progress` 0 · `deferred` 0 · `rejected` 1 · `superseded` 2 · entregues 77 (chat-webhook-notifications + run-permission-denials + stage-duration-forecast + board-card-filters + card-live-activity + board-repo-setup + fila-de-runners-hoje-eu + turn-limit-resume + 60 da auditoria de 2026-12-09 + ask-reply-from-notification + run-data-retention + base-ci-after-merge + cycle-schedule + stage-result-badge + card-branch-changes + dispatch-model-override + infra-pending-checklist + melhora-na-visualizacao-dos-cards + delivery-notes), contados
disco em 2026-12-10. Última auditoria: 2026-12-09 ([`AUDIT.md`](reference/AUDIT.md)).
