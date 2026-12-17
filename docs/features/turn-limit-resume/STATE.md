---
slug: turn-limit-resume
title: Etapa que bateu o limite de turnos continua de onde parou
task: -
spec: turn-limit-resume
branch: feat/turn-limit-resume
epic: -
updated: 2026-12-16 02:38
---

# Pipeline: etapa que bateu o limite de turnos continua de onde parou

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-16 01:37 | analyze/plan.md | Disparo `continue` no contrato; `sessionId`, `worktreeId` e `continuation` na execução; runner mantém o worktree em `turn_limit` e retoma com `--resume` na mesma pasta; claim preso ao runner; uma continuação por etapa, janela de 72 h; botão "Continuar" no card com motivo quando bloqueado |
| develop | done    | 2026-12-16 02:04 | develop/handoff.md | Contrato, SDK, API, runner (mantém worktree, `--resume`, varredura de 72 h), botão "Continuar" e i18n prontos; emulador e retomada real ficam para o /test |
| review  | done    | 2026-12-16 02:15 | review/review.md | Sem bloqueio; `planContinue` passa a manter o comando de PR da execução anterior; oito itens para medir no /test |
| test    | done    | 2026-12-16 02:38 | test/report.md  | Sem defeito de código; 4 lacunas de teste fechadas (api 2475, runner 434, emulador 208); tela medida em claro/escuro/390 px; `--resume` real, `--max-turns` e sandbox ficam 🔒 |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- A spec foi aprovada no board e passou a `in-progress` com `feature: turn-limit-resume`.
- Análise feita dentro de um ciclo, sem perguntas: as 16 decisões estão na seção 12 do plano, três delas de produto.
- Deploy: a API sobe antes do runner novo.
