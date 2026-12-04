# Backlog do agent-board

A fila das specs em `specs/`, para decidir o que entra. **Esta é a fonte da ordem**; o arquivo de cada spec é
a fonte do conteúdo. Contrato e frontmatter: [`README.md`](README.md). Que tela cada spec constrói:
[`docs/board/SCREENS.md`](../docs/board/SCREENS.md). Evidência, gates e dependências da última auditoria:
[`reference/AUDIT.md`](reference/AUDIT.md).

## Ordem recomendada

Estado de `main` depois da PR #38, mergeada em 2026-12-02, mais a `ui-ux-polish` e a `runner-sandbox` na branch `feat/ui-ux-polish`. A
auditoria de 2026-12-03 arquivou seis specs entregues pelas PRs #26 e #33 a #38.

| # | spec | o quê | status | valor · esforço | próximo comando |
|---|------|-------|--------|-----------------|-----------------|
| 1 | [`run-session-log`](features/run-session-log.md) | Execuções do card com o resumo da sessão (30 dias) | `in-progress` | alto · M | `/develop run-session-log` |
| 2 | [`pr-checks-autofix`](features/pr-checks-autofix.md) (fatia 2) | O comando `/fix-checks` no kit e o resultado da correção na linha do tempo | `in-progress` | alto · M (fatia 2 pequena) | `/analyze pr-checks-autofix` |
| 3 | [`cycle-runs`](features/cycle-runs.md) (fatia 2) | Pausar e retomar, "Mudar"/"Concordo", infra na tela, aviso de `depends_on` | `in-progress` | alto · G | `/analyze cycle-runs` |

`run-session-log` altera os mesmos arquivos do runner e do contrato que a `runner-sandbox` mudou: está liberada depois
do merge de `feat/ui-ux-polish`, ou na mesma branch, em sequência ([lotes no `AUDIT.md`](reference/AUDIT.md#lotes-paralelos)).

## Em andamento

| spec | o quê | situação |
|------|-------|----------|
| [`pr-checks-autofix`](features/pr-checks-autofix.md) | CI vermelho da PR dispara uma correção | Gatilho, teto e checks no `get_card` em `main` desde a PR #35; falta o `/fix-checks`, sem feature aberta |
| [`cycle-runs`](features/cycle-runs.md) | Várias specs da Análise à PR sem parar | Fatia 1 em `main` desde a PR #12; a fatia 2 não tem feature aberta |

## Aguardando triagem

| spec | o quê | quem colhe | fase | valor · esforço | bloqueada por |
|------|-------|-----------|------|-----------------|---------------|
| [`kit-updates`](features/kit-updates.md) | Kit com versão, atualização e teste de sincronia | dx | 2 | médio · M | nada; falta aprovar |
| [`cycle-schedule`](features/cycle-schedule.md) | O ciclo começa sozinho à noite. Gate 4 | time | 3 | médio · P | fatia 2 da `cycle-runs`; em produção, um relógio externo |
| [`stage-executor-choice`](features/stage-executor-choice.md) | Quem dispara escolhe onde a etapa, o ciclo ou a descoberta roda: automático, runner local ou nuvem | time | 2 | médio · G | arquivar a `runner-parallel-slots`, já em `main` pela PR #49; a tarefa direta 22 vem antes ou junto; falta aprovar |

## Adiadas e substituídas

| spec | status | motivo |
|------|--------|--------|
| [`flow-metrics`](features/flow-metrics.md) | `deferred` | Esperava a `board-activity-log`, entregue em 2026-12-02. Falta decidir se volta a `proposed`. |
| [`clickup-import`](features/clickup-import.md) | `deferred` | A fonte do backlog é `specs/`; reavaliar depois da fase 2. |
| [`github-actions-runner`](features/github-actions-runner.md) | `deferred` | Runner local e nuvem cobrem o MVP. |
| [`schedules-and-budgets`](features/schedules-and-budgets.md) | `superseded` | Custos e orçamento saíram do escopo; a agenda virou [`cycle-schedule`](features/cycle-schedule.md). |

## Tarefas diretas

1. Linha do erro de YAML uma acima, em "Não prontas". Ver [A23](reference/AUDIT.md#achados-e-pendências).
2. Juntar os dois campos do status de entregue em `deliveredStatus`, aceitando `doneStatus` como sinônimo por um
   tempo (decisão de 2026-12-01). Ver [A24](reference/AUDIT.md#achados-e-pendências).
3. Selo "Ciclo" no card pendente de um ciclo em andamento: está na PR #39, aberta. Ver
   [A16 e A56](reference/AUDIT.md#achados-e-pendências).
4. GitHub App: conferir `Pull requests: Read and write` e `Contents: Read and write`, assinar os quatro eventos e
   levar um card de teste até Aguardando PR. A PR #40 marca as duas permissões. Ver
   [A15](reference/AUDIT.md#achados-e-pendências).
5. Marcar `review` como `done` no `STATE.md` das dez features da fase 1 e da `firestore-read-budget`. Ver
   [A12](reference/AUDIT.md#achados-e-pendências).
6. Corrigir as menções ao Agent SDK em `docs/board/` e pôr as specs da fase 2 e da fase 3 nas tabelas do
   `ROADMAP.md`. Ver [A11 e A27](reference/AUDIT.md#achados-e-pendências).
7. PRs do Dependabot #4 e #6 seguem vermelhas; #20 e #21 estão verdes e esperam merge. Ver
   [A2](reference/AUDIT.md#achados-e-pendências).
8. Ligar o CodeQL na configuração padrão do GitHub: o repositório é público, e a licença só é exigida em
   repositório privado.
9. Achados baixos da `runner-sandbox`: frase repetida no relatório da recusa por sandbox, `text-[13px]` e `break-all`
   na lista de domínios da Configuração, teste da página com a seção nova. Ver [A58](reference/AUDIT.md#achados-e-pendências).
10. Runner pergunta ao board se a run segue ativa ao acordar e manda heartbeat durante o clone e o install. Ver
   [A32](reference/AUDIT.md#achados-e-pendências).
11. Diálogo "Descartar proposta" da descoberta devolve o foco a quem abriu. Ver
   [A42](reference/AUDIT.md#achados-e-pendências).
12. Foco do teclado se perde quando o poll move o card focado para outra coluna. Ver
   [A43](reference/AUDIT.md#achados-e-pendências).
13. 404 de ciclo e de descoberta com texto próprio e "Voltar" para o board. Ver
   [A44](reference/AUDIT.md#achados-e-pendências).
14. Achados baixos da `ui-ux-polish`: ⌘K na página de 404, link de voltar com 20 px a 390 px, ponta da barra do ciclo,
   "Não prontas" com rolagem própria, e V15, V17, V19, V20 e V23 do levantamento. Ver
   [A45](reference/AUDIT.md#achados-e-pendências).
15. Regra de lint que impeça importar os barrels `components/ui` e `components/form/hookform` do design system no app.
   Ver [A46](reference/AUDIT.md#achados-e-pendências).
16. Fade do card movido também na visão Lista, depois do merge da PR #39. Ver
   [A47](reference/AUDIT.md#achados-e-pendências).
17. R8: separar sessão e ações no contexto do `AuthProvider`. Ver [A48](reference/AUDIT.md#achados-e-pendências).
18. Busca do board com gatilho visível no detalhe do card, no detalhe do ciclo e em Novo ciclo, para quem está no
   celular. Ver [A50](reference/AUDIT.md#achados-e-pendências).
19. Tirar o aviso de `node:crypto` no Edge Runtime do build da API. Ver [A51](reference/AUDIT.md#achados-e-pendências).
20. Contar como disponível só o runner pronto no cabeçalho de runners, em Novo ciclo e em Descobertas. Ver
   [A53](reference/AUDIT.md#achados-e-pendências).
21. Texto "Interrompida no runner" sem "Ctrl+C" quando o runner parou por `SIGTERM`, e os comandos do passo 5 com
   formatação de código. Ver [A40 e A41](reference/AUDIT.md#achados-e-pendências).
22. Run local com os runners ocupados termina `no_runner` depois de 4 minutos, embora o card diga que ela espera vaga.
   Vem antes da `stage-executor-choice` ou junto dela (decisão de 2026-12-04). Ver
   [A60](reference/AUDIT.md#achados-e-pendências).

## Precisam de decisão

- Quem virou `viewer` pode apagar a própria credencial? Hoje o `DELETE` exige `trigger`. **Recomendação:** liberar
  o `DELETE` da própria linha para qualquer membro.
- Ciclo parado por falha: com `onFailure: stop` e duas specs ao mesmo tempo, o próximo ciclo da fila começa antes de
  a spec viva terminar a etapa. **Recomendação:** rever na fatia 2 da `cycle-runs`.
- Contraste de 2,82:1 do ponto verde de checks no tema escuro. **Recomendação:** corrigir junto com a PR #39.
- Três ajustes vistos na `spec-authoring`: o assistente de criação do quadro não mostra Rascunhos, clicar fora do
  diálogo Nova spec descarta o texto e arquivos pequenos aparecem como "1 kB". **Recomendação:** corrigir o segundo
  como tarefa direta.
- Selo de limite de uso com reset além de 24 horas mostra só a hora. **Recomendação:** data e hora nesse caso, como o
  detalhe do card já faz ([A52](reference/AUDIT.md#achados-e-pendências)).
- `flow-metrics` volta a `proposed`? A dependência foi entregue. **Recomendação:** sim, com a nota de que as ações de
  pessoas estão no `cardEvent` e a contagem pede um índice novo.
- Brechas que ficaram fora da `runner-sandbox`: runner anterior ao sandbox roda sem ele num board que pede (o aviso só
  vem na nota de fim); o runner não confere a versão do Claude Code (abaixo da 2.1.285 o repositório afrouxa o
  sandbox); no Linux a sessão lê `~/.claude/.credentials.json`, `~/.config/gh` e `~/.aws`; `repos/` e `worktrees/` de
  outros boards seguem legíveis. **Recomendação:** juntar numa spec só, escrita antes de ligar o sandbox num board real
  ([A59](reference/AUDIT.md#achados-e-pendências)).
- Rascunho `board-dispatch-pause` parado numa branch sem PR. **Recomendação:** trazer para `specs/` como `proposed`
  ([A49](reference/AUDIT.md#achados-e-pendências)).

## Decisões de 2026-12-01

- "Não prontas" fica agrupada por motivo, como está no código; a `melhorar-a-organizacao-de-status` foi corrigida e
  arquivada.
- O status de entregue no `board.yml` fica `deliveredStatus`, com `doneStatus` aceito como sinônimo por um tempo
  (tarefa direta 2).

## Entregues

36 specs arquivadas em `docs/features/<slug>/spec.md`. O board lê esta tabela para saber que uma dependência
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
| `board-e2e-flow` | 2026-12-02 | [`docs/features/board-e2e-flow/spec.md`](../docs/features/board-e2e-flow/spec.md) (PR #32) |
| `run-heartbeat-lease` | 2026-12-02 | [`docs/features/run-heartbeat-lease/spec.md`](../docs/features/run-heartbeat-lease/spec.md) (PR #32) |
| `webhook-delivery-dedup` | 2026-12-02 | [`docs/features/webhook-delivery-dedup/spec.md`](../docs/features/webhook-delivery-dedup/spec.md) (PR #32) |
| `protected-branch-guard` | 2026-12-02 | [`docs/features/protected-branch-guard/spec.md`](../docs/features/protected-branch-guard/spec.md) (PR #32) |
| `runner-service` | 2026-12-02 | [`docs/features/runner-service/spec.md`](../docs/features/runner-service/spec.md) (PR #32) |
| `ui-ux-polish` | 2026-12-03 | [`docs/features/ui-ux-polish/spec.md`](../docs/features/ui-ux-polish/spec.md) (branch `feat/ui-ux-polish`, sem PR ainda) |
| `runner-sandbox` | 2026-12-03 | [`docs/features/runner-sandbox/spec.md`](../docs/features/runner-sandbox/spec.md) (branch `feat/ui-ux-polish`, sem PR ainda) |
| `melhoras-na-visualizacao-do-board` | 2026-12-03 | [`docs/features/melhoras-na-visualizacao-do-board/spec.md`](../docs/features/melhoras-na-visualizacao-do-board/spec.md) (PR #26) |
| `adicionar-uma-barra-de-pesquisa` | 2026-12-03 | [`docs/features/adicionar-uma-barra-de-pesquisa/spec.md`](../docs/features/adicionar-uma-barra-de-pesquisa/spec.md) (PR #33) |
| `web-push-notifications` | 2026-12-03 | [`docs/features/web-push-notifications/spec.md`](../docs/features/web-push-notifications/spec.md) (PR #34) |
| `usage-limit-pause` | 2026-12-03 | [`docs/features/usage-limit-pause/spec.md`](../docs/features/usage-limit-pause/spec.md) (PR #36) |
| `board-activity-log` | 2026-12-03 | [`docs/features/board-activity-log/spec.md`](../docs/features/board-activity-log/spec.md) (PR #37) |
| `runner-health-check` | 2026-12-03 | [`docs/features/runner-health-check/spec.md`](../docs/features/runner-health-check/spec.md) (PR #38) |

## Contadores

`approved` 1 · `proposed` 3 · `in-progress` 2 · `deferred` 3 · `superseded` 1 · entregues 36. Última auditoria:
2026-12-03 ([`AUDIT.md`](reference/AUDIT.md)).
