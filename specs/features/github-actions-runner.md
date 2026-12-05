---
id: github-actions-runner
title: Executor no GitHub Actions
status: superseded
value: baixo
effort: M
audience: time
phase: 4
area: [apps/api, kit]
depends_on: [orchestrator, agent-contract]
contends_on: []
feature: null
updated: 2026-12-04
---

# Executor no GitHub Actions

> **Resumo**
> - **O quê:** rodar etapas no GitHub Actions.
> - **Por quê:** rodar uma etapa sem depender da máquina de quem dispara.
> - **Status:** `superseded` · substituída por [`cloud-routines-runner`](../../docs/features/cloud-routines-runner/spec.md)
> - **Próximo passo:** nenhum

## Por que saiu

Estava adiada desde 2026-11-25: o runner local e as tarefas agendadas cobriam o MVP. O adapter previsto
(`workflow_dispatch` + `anthropics/claude-code-action`) só valeria se o time preferisse rodar etapas no CI com os
segredos do repositório. Referência: [Claude Code GitHub Actions](https://code.claude.com/docs/en/github-actions).

Em 2026-12-04 o usuário decidiu marcá-la como substituída. A
[`cloud-routines-runner`](../../docs/features/cloud-routines-runner/spec.md), entregue pela PR #29, já roda etapas
fora da máquina de quem dispara, numa tarefa agendada do Claude Code acionada pela API do board, e está configurada
em produção.

Ficou no código: o `board.yml` ainda aceita `github-actions` como tipo de runner
(`packages/kanban-contract/src/boardConfig.ts:51`), mas nenhum executor usa esse valor; os executores são `fake`,
`local` e `cloud`.
