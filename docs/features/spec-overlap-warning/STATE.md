---
slug: spec-overlap-warning
title: Aviso de sobreposição ao criar uma spec
task: -
spec: spec-overlap-warning
branch: feat/spec-overlap-warning
epic: -
updated: 2026-12-23 05:52
---

# Pipeline: Aviso de sobreposição ao criar uma spec

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-23 05:31 | analyze/plan.md | `findSimilarSpecs` no contrato e bloco "Tarefas parecidas" no diálogo de nova tarefa, com até três cards em nova aba; sem mudança em SDK e API |
| develop | done    | 2026-12-23 05:45 | develop/handoff.md | Comparação no contrato e bloco "Tarefas parecidas" no diálogo; lint, typecheck e test verdes; falta medir a tela no `/test` |
| review  | done    | 2026-12-23 05:52 | review/review.md | Nada bloqueante; pedido idêntico passa à frente de semelhança parcial; typecheck, lint e `apiErrors` verdes; suíte do contrato a rodar no `/test` |
| test    | pending | -                | -               | -                |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- O plano cita linhas de `origin/main` em `e793f5d9`. A base foi mergeada em `264bfc8f` antes da implementação.
- Os limiares da comparação saíram de uma calibração sobre 86 specs (seção 5.2 do plano). Mudar um deles pede refazer a conta.
