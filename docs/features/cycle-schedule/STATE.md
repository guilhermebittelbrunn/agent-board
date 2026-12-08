---
slug: cycle-schedule
title: Agenda de ciclos
task: -
spec: cycle-schedule
branch: feat/cycle-schedule
epic: -
updated: 2026-12-08 19:34
---

# Pipeline: agenda de ciclos

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-08 19:34 | analyze/plan.md | Agenda em `board.cycleSchedule` (hora, dias ISO, fuso IANA, specs, opções, dono); vencimento puro no contrato com janela de 3 h e idempotência por `lastRun.slot` reservado em transação; relógio pelo `tickSafely` e por `GET /cron/cycle-schedules` com `CRON_SECRET` (cron diário no Hobby); dono rechecado no GitHub a cada disparo e desligado se perder o papel; recusa de credencial notifica o dono |
| develop | pending | -                | -               | -                |
| review  | pending | -                | -               | -                |
| test    | pending | -                | -               | -                |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Análise em modo board, sem perguntas interativas: 17 decisões técnicas na seção 12 do plano e nenhuma pergunta
  em aberto. A pergunta da spec sobre o dono seguiu a recomendação dela.
- `cycle-controls` e `execution-credentials` conferidas em `main` antes de planejar.
- Env nova: `CRON_SECRET` na API. Sem índice novo nem mudança em `firestore.rules`. A entrada de relógio do
  `docs/PRE-PRODUCTION.md` precisa ser escrita no `/develop`.
