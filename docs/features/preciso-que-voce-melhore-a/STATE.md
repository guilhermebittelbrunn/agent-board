---
slug: preciso-que-voce-melhore-a
title: Breadcrumb em todas as páginas, kanban preso à tela e volta aos boards
task: -
spec: preciso-que-voce-melhore-a
branch: feat/preciso-que-voce-melhore-a
epic: -
updated: 2026-12-25 06:18
---

# Pipeline: Breadcrumb em todas as páginas, kanban preso à tela e volta aos boards

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-25 04:37 | analyze/plan.md | Só front: `PageTrail` única em toda página, no modal e no painel; altura do kanban por cadeia flex no lugar de `useFillViewport`, um eixo de rolagem por área; avisos numa linha no celular; item de início no menu |
| develop | done    | 2026-12-25 04:57 | develop/handoff.md | Trilha em toda página e no detalhe, kanban preso à janela, avisos numa linha no celular e início no menu; 2191 testes do app passam e o smoke e2e de altura passou |
| review  | done    | 2026-12-25 05:08 | review/review.md | Nada bloqueia; corrigida a largura da trilha no painel estreito; 13 pontos para medir no `/test` e três defeitos anteriores para outras tarefas |
| test    | done    | 2026-12-25 06:16 | test/report.md | Nenhum critério falhou; 2 achados não bloqueantes nos avisos do celular; 500, esqueletos, leitor e gesto em aparelho real sem verificação |
| observe | done    | 2026-12-25 06:18 | observacao.md   | Resumo para o card: trilha em toda página, kanban preso à janela e início no menu; exceção: ciclo ou descoberta inexistente ainda diz "Board não encontrado" |

Spec arquivada em `spec.md`. Próximo passo: `/observe preciso-que-voce-melhore-a`.

## Notas

- Análise em modo board, dentro de um ciclo, sem perguntas: as quatro decisões de produto já vinham respondidas na spec. As decisões tomadas pela escada do ciclo estão na seção 11 do plano.
- Sem SDK, API, código de erro, índice, regra do Firestore ou variável de ambiente.
- O gesto diagonal e a barra de endereço do navegador só se confirmam num aparelho real.
