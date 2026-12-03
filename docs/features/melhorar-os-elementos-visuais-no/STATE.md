---
slug: melhorar-os-elementos-visuais-no
title: Ícone de quem age no selo de status e selo de ciclo nos cards pendentes
task: -
spec: melhorar-os-elementos-visuais-no
branch: feat/melhorar-os-elementos-visuais-no
epic: -
updated: 2026-12-02 20:30
---

# Pipeline: ícone de quem age no selo de status e selo de ciclo nos cards pendentes

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-02 16:40 | analyze/plan.md | Só `apps/app` e i18n: `turnActor` puro com robô/pessoa em `CardTurnBadge`, `CardStateBadge` e selos de rascunho; "Ciclo · na fila" derivado de `useListBoardCycles` no cliente, como link para o ciclo; aviso no `TriggerStageDialog` |
| develop | done    | 2026-12-02 17:45 | develop/handoff.md | Robô/pessoa nos selos de card e rascunho via `turnActor`, selo "Ciclo · na fila" derivado de `useListBoardCycles`, aviso no `TriggerStageDialog`; typecheck, `pnpm check` e 1154 testes do app passam |
| review  | done    | 2026-12-02 19:47 | review/review.md | Nenhum bloqueante; ajustes pós-merge de `usage_limit` (robô no selo, mock no teste) conferidos; um nit corrigido em `SpecDraftDetail`; typecheck e `pnpm check` limpos |
| test    | done    | 2026-12-02 20:30 | test/report.md | 1167 testes do app, 33 de i18n e `pnpm test` da raiz passam; selos conferidos no browser em claro, escuro e 375 px; sem defeito de código. Sem medição: papel viewer, falha de `GET /cycles`, selo `usage_limit` e rascunho no browser. Upload dos prints ao board falhou (`STORAGE_NOT_CONFIGURED`) |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Card disparado pelo board: as decisões técnicas estão em "Decisões tomadas sem você" no plano. Nenhuma pergunta em aberto.
- A página do board passa a ler a lista de ciclos. O custo e o gatilho para filtrar por status no `GET /cycles` estão em "Riscos".
