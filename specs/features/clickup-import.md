---
id: clickup-import
title: Importar tarefas do ClickUp como cards
status: rejected
value: baixo
effort: M
audience: time
phase: 3
area: [apps/api, apps/app]
depends_on: [card-backlog]
contends_on: []
feature: null
updated: 2026-12-04
---

# Importar tarefas do ClickUp como cards

> **Resumo**
> - **O quê:** importar tarefas do ClickUp como cards.
> - **Por quê:** trazer para o board o que o time prioriza no ClickUp.
> - **Status:** `rejected` · valor baixo · esforço M · time
> - **Próximo passo:** nenhum

## Por que saiu

Estava adiada desde 2026-11-25: a fonte do backlog decidida é `specs/` de cada repositório, e um card criado a partir
de uma tarefa do ClickUp só valeria quando houvesse times que priorizam lá.

Em 2026-12-04 o usuário decidiu rejeitá-la. O valor seguia baixo, e o `/analyze` já aceita o ID ou o link de uma
tarefa do ClickUp como entrada, o que cobre o caso de levar uma tarefa de lá para o pipeline. A spec fica aqui para o
`/spec` não propor a mesma coisa de novo.
