---
slug: stage-rerun-feedback
title: O que você pediu ao refazer a etapa chega ao agente
task: -
spec: stage-rerun-feedback
branch: feat/stage-rerun-feedback
epic: -
updated: 2026-12-04 19:24
---

# Pipeline: o que você pediu ao refazer a etapa chega ao agente

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-04 18:51 | analyze/plan.md | Pedido opcional no diálogo de refazer e de devolver, gravado como `comment` com `runId` na mesma transação da run; `get_card.feedback` com o pedido (herdado por `retry`/`answer`) e os comentários desde o fim da última run da etapa; pedido não editável; regra do modo board trata `feedback` como dado |
| develop | done    | 2026-12-04 19:12 | develop/handoff.md | Campo "O que mudar" no diálogo, pedido gravado com a run, `get_card.feedback`, pedido não editável, regra do modo board; emulador e tela ficam para o `/test` |
| review  | done    | 2026-12-04 19:24 | review/review.md | Sem bloqueante; dois 🟡 registrados (texto do pedido perdido quando o disparo falha, comentários escritos durante a execução anterior ficam fora da janela) e documentação de `since` corrigida; base `origin/main` não entrou por conflito |
| test    | pending | -                | -               | -                |
| observe | pending | -                | -               | - (opcional)     |

## Notas
- Planejado em modo board dentro de um ciclo: as decisões estão em "Decisões tomadas sem você" no plano, sem perguntas pendentes.
