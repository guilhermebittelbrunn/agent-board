---
slug: cloud-routines-runner
title: Executor na nuvem com tarefas agendadas do Claude Code
task: -
spec: cloud-routines-runner
branch: feat/cloud-routines-runner
epic: -
updated: 2026-11-30 14:57
---

# Pipeline: Executor na nuvem com tarefas agendadas do Claude Code

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | needs_input | 2026-11-30 14:57 | analyze/plan.md | Executor `cloud` escolhido quando não há runner online e existe tarefa agendada da etapa; adapter chama o `/fire` com texto de campos fixos e header beta isolado, grava `run.sessionUrl`; 401 e 429 viram `cloud_unauthorized` e `cloud_rate_limited` no card; cadastro da etapa `spec` por `stageRunnersOf`; guia com prompt padrão em Minhas credenciais |
| develop | pending | -                | -               | -                |
| review  | pending | -                | -               | -                |
| test    | pending | -                | -               | -                |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Análise no modo board. Quinze decisões técnicas aplicadas pela recomendação estão no plano, com a regra
  usada. Fica uma pergunta de escopo (P1): a sessão na nuvem fala com o board por HTTP com o token de
  execução (recomendado) ou por connector MCP com OAuth, como a spec previa.
