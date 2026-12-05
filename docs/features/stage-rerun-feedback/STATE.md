---
slug: stage-rerun-feedback
title: O que você pediu ao refazer a etapa chega ao agente
task: -
spec: stage-rerun-feedback
branch: feat/stage-rerun-feedback
epic: -
updated: 2026-12-05 00:55
---

# Pipeline: o que você pediu ao refazer a etapa chega ao agente

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-04 18:51 | analyze/plan.md | Pedido opcional no diálogo de refazer e de devolver, gravado como `comment` com `runId` na mesma transação da run; `get_card.feedback` com o pedido (herdado por `retry`/`answer`) e os comentários desde o fim da última run da etapa; pedido não editável; regra do modo board trata `feedback` como dado |
| develop | done    | 2026-12-04 23:15 | develop/handoff.md | Merge com `origin/main` resolvido; textarea e diálogo com altura máxima e rolagem; diálogo só fecha em sucesso para o texto do pedido sobreviver ao disparo recusado |
| review  | done    | 2026-12-05 00:32 | review/review.md | Segunda rodada: merge com `origin/main` sem perda dos dois lados; correções do diálogo (altura máxima e rolagem, fecha só em sucesso) conferidas; sem bloqueante; 🟡 novo corrigido: `feedback.comments` agora só traz comentário de membro ativo com `canTriggerStages`, e o de `viewer` fica fora |
| test    | done    | 2026-12-05 00:55 | test/report.md | Diálogo cabe em 1280x577 e 390x844 (claro e escuro), disparo recusado mantém o texto, base dentro; `pnpm stack:run pnpm test` exit 0 (emulador 190/190); corrigido `mcpRoute.test.ts`; `get_card` com token real fica 🔒 |
| observe | done    | 2026-12-05 00:55 | observacao.md | Resumo final em 2 parágrafos: o campo "O que mudar" ao refazer ou devolver a etapa chega ao agente junto com os comentários recentes |

## Notas
- Planejado em modo board dentro de um ciclo: as decisões estão em "Decisões tomadas sem você" no plano, sem perguntas pendentes.
