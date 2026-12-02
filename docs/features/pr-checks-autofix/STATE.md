---
slug: pr-checks-autofix
title: Agente corrige o CI que falhou na PR do card
task: -
spec: pr-checks-autofix
branch: feat/pr-checks-autofix
epic: -
updated: 2026-12-02 13:13
---

# Pipeline — Agente corrige o CI que falhou na PR do card

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-02 13:13 | analyze/plan.md | `onChecksFailed` opt-in na etapa de PR; com todos os checks da cabeça assentados em falha, o board dispara `/fix-checks` (gatilho `pr_checks`) uma vez por SHA, até 2 vezes por PR (zera no push de pessoa) e depois põe o card esperando você; `get_card` traz `failedChecks` |
| develop | pending | -                | -               | -                |
| review  | pending | -                | -               | -                |
| test    | pending | -                | -               | -                |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Análise rodada dentro de um ciclo: as 14 decisões adotadas sem pergunta estão em "Decisões tomadas sem você"
  do plano, com a regra usada.
- Para o diagnóstico completo, o `/fix-checks` precisa de `gh` autenticado com leitura de Actions no ambiente
  do agente; sem ele, o comando cai para os workflows versionados.
