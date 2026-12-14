---
slug: cycle-schedule
title: Agenda de ciclos
task: -
spec: cycle-schedule
branch: feat/cycle-schedule
epic: -
updated: 2026-12-10 00:55
---

# Pipeline: agenda de ciclos

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-08 19:34 | analyze/plan.md | Agenda em `board.cycleSchedule` (hora, dias ISO, fuso IANA, specs, opções, dono); vencimento puro no contrato com janela de 3 h e idempotência por `lastRun.slot` reservado em transação; relógio pelo `tickSafely` e por `GET /cron/cycle-schedules` com `CRON_SECRET` (cron diário no Hobby); dono rechecado no GitHub a cada disparo e desligado se perder o papel; recusa de credencial notifica o dono |
| develop | done    | 2026-12-09 23:58 | develop/handoff.md | Agenda em `board.cycleSchedule` com vencimento puro no contrato, reserva do horário em transação, `PUT /boards/:id/cycle-schedule`, `GET /cron/cycle-schedules` com `CRON_SECRET`, gancho no `tickSafely`, aba Ciclo e agenda na Configuração; typecheck, `pnpm check` e testes verdes, teste de emulador escrito mas não executado (sem `firebase` CLI) |
| review  | done    | 2026-12-10 00:39 | review/review.md | Segunda revisão, do retrabalho: os dois bloqueios do `/test` resolvidos no código (dia marcado com `bg-primary`/`text-primary-foreground`; texto "3 horas" igual a `CYCLE_SCHEDULE_CATCH_UP_MS`); sem correção nova; contraste em só leitura (~3,3:1 estimado no claro) a medir no `/test`; typecheck do app, `pnpm check` e `apiErrorCodes` verdes |
| test    | done    | 2026-12-10 00:55 | test/report.md, test/criterios-aceite.md | Reteste: os dois defeitos fechados (dia marcado 16,0:1 escuro e 17,0:1 claro editável; 4,8:1 e 3,3:1 em somente leitura; copy "3 horas" na tela); app 1802, i18n 33, `pnpm test` 14/14; itens de fila, papéis em execução, `owner_lost`/`refused`/`missed` e sino seguem 🔒 |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Análise em modo board, sem perguntas interativas: 17 decisões técnicas na seção 12 do plano e nenhuma pergunta
  em aberto. A pergunta da spec sobre o dono seguiu a recomendação dela.
- `cycle-controls` e `execution-credentials` conferidas em `main` antes de planejar.
- Env nova: `CRON_SECRET` na API. Sem índice novo nem mudança em `firestore.rules`. A entrada de relógio do
  `docs/PRE-PRODUCTION.md` precisa ser escrita no `/develop`.
