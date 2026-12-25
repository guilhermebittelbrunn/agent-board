---
slug: stage-push-check
title: A etapa só fecha como concluída com o trabalho na branch do remoto
task: -
spec: stage-push-check
branch: feat/stage-push-check
epic: -
updated: 2026-12-25 02:31
---

# Pipeline: a etapa só fecha como concluída com o trabalho na branch do remoto

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-25 02:01 | analyze/plan.md | Hook `PreToolUse` em `complete_stage` recusa `success` com commit ou arquivo fora do remoto; depois de três recusas fecha com aviso, ou `failed` em ciclo; `unpushedWork` viaja no próprio `complete_stage` e aparece no relatório do card |
| develop | done    | 2026-12-25 02:24 | develop/handoff.md | Conferência no hook de `complete_stage`, campo `unpushedWork` e aviso no relatório; typecheck, testes e `pnpm check` passaram; F6 medido por stdio |
| review  | done    | 2026-12-25 02:31 | review/review.md | Sem bloqueante; título próprio para a conferência sem resposta, limites da conferência documentados; `updatedInput` por HTTP e push com sandbox ficam para o `/test` |
| test    | pending | -                | -               | -                |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Plano feito em modo board, dentro de um ciclo, sem perguntas: as 12 decisões estão na seção 11 do plano, com a regra
  usada.
- F6 medido no develop, por stdio: o `updatedInput` aceita a chave nova numa ferramenta MCP, nos dois modos de permissão.
  Falta medir por HTTP.
- A API precisa ir ao ar antes do runner atualizado (seção 4 do plano).
