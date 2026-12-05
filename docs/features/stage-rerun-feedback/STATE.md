---
slug: stage-rerun-feedback
title: O que você pediu ao refazer a etapa chega ao agente
task: -
spec: stage-rerun-feedback
branch: feat/stage-rerun-feedback
epic: -
updated: 2026-12-05 00:32
---

# Pipeline: o que você pediu ao refazer a etapa chega ao agente

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-04 18:51 | analyze/plan.md | Pedido opcional no diálogo de refazer e de devolver, gravado como `comment` com `runId` na mesma transação da run; `get_card.feedback` com o pedido (herdado por `retry`/`answer`) e os comentários desde o fim da última run da etapa; pedido não editável; regra do modo board trata `feedback` como dado |
| develop | done    | 2026-12-04 23:15 | develop/handoff.md | Merge com `origin/main` resolvido; textarea e diálogo com altura máxima e rolagem; diálogo só fecha em sucesso para o texto do pedido sobreviver ao disparo recusado |
| review  | done    | 2026-12-05 00:32 | review/review.md | Segunda rodada: merge com `origin/main` sem perda dos dois lados; correções do diálogo (altura máxima e rolagem, fecha só em sucesso) conferidas; sem bloqueante; 🟡 novo corrigido: `feedback.comments` agora só traz comentário de membro ativo com `canTriggerStages`, e o de `viewer` fica fora |
| test    | blocked | 2026-12-04 22:58 | test/criterios-aceite.md | Suítes verdes (root `pnpm test` exit 0, emulador 176/176 após corrigir 1 teste); e2e derrubou o layout: diálogo com texto longo estoura a viewport (10 linhas em 577 px, 12 em 390x844) e o texto some quando o disparo é recusado; `test/report.md` não gravado (a ferramenta Write recusou), conteúdo no retorno do `/test`; `get_card` com token real fica 🔒 |
| observe | pending | -                | -               | - (opcional)     |

## Notas
- Planejado em modo board dentro de um ciclo: as decisões estão em "Decisões tomadas sem você" no plano, sem perguntas pendentes.
