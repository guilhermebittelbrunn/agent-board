---
slug: stage-push-check
title: A etapa só fecha como concluída com o trabalho na branch do remoto
task: -
spec: stage-push-check
branch: feat/stage-push-check
epic: -
updated: 2026-12-25 02:01
---

# Pipeline: a etapa só fecha como concluída com o trabalho na branch do remoto

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-25 02:01 | analyze/plan.md | Hook `PreToolUse` em `complete_stage` recusa `success` com commit ou arquivo fora do remoto; depois de três recusas fecha com aviso, ou `failed` em ciclo; `unpushedWork` viaja no próprio `complete_stage` e aparece no relatório do card |
| develop | pending | -                | -               | -                |
| review  | pending | -                | -               | -                |
| test    | pending | -                | -               | -                |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Plano feito em modo board, dentro de um ciclo, sem perguntas: as 12 decisões estão na seção 11 do plano, com a regra
  usada.
- Falta medir com um `claude -p` real se o `updatedInput` aceita a chave nova numa ferramenta MCP (fluxo F6 da seção 8).
- A API precisa ir ao ar antes do runner atualizado (seção 4 do plano).
