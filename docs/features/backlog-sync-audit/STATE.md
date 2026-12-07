---
slug: backlog-sync-audit
title: Sincronizar o backlog com auditoria das specs entregues
task: -
spec: backlog-sync-audit
branch: feat/backlog-sync-audit
epic: -
updated: 2026-12-07 17:25
---

# Pipeline: sincronizar o backlog com auditoria das specs entregues

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-07 14:44 | analyze/plan.md | Sync grava as specs suspeitas (card em Concluído com PR mergeada e spec fora do `doneStatus`) em `backlogSync.suspects`; coleção `backlogAudit` e run `kind: "audit"` rodam `/spec --sync --board <id>` no runner local numa branch própria, com trava de uma por board até a PR fechar, recusa de kit antigo por marcador e PR aberta pela API no `complete_stage` |
| develop | done    | 2026-12-07 16:55 | develop/handoff.md | Contrato, SDK, API (sync com suspeitas, coleção `backlogAudit`, rota, PR no `complete_stage`), runner, aviso no quadro, i18n, kit e `/spec` implementados; typecheck, `pnpm check` e testes passam; aviso e auditoria ponta a ponta ficam para o `/test` |
| review  | done    | 2026-12-07 17:05 | review/review.md | Sem bloqueante; corrigidos o botão de auditar desabilitado com executor falso, o rótulo e o link da auditoria nas listas de runners e o toast do sync no singular; push fora de `acceptEdits` e kit sem `spec-audit` ficam em aberto |
| test    | done    | 2026-12-07 17:25 | test/criterios-aceite.md | 1 defeito médio de layout (título do aviso cortado no plural a 390 px), sem bloqueio; auditoria ponta a ponta, 409, kit antigo, papel e trava conferidos no emulador; runner real, `claude -p` e arquivamento idempotente ficam 🔒; `test/report.md` foi devolvido no retorno do QA porque a gravação foi recusada |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- As três perguntas de produto foram respondidas no board em 2026-12-07, todas pela recomendação: ação de
  auditar só no aviso de suspeitas, PR pronta para revisão e card em Concluído não libera dependência. O
  blueprint não mudou.
- A PR #55 só trouxe documentação; a `stage-executor-choice` segue `proposed`. A auditoria escolhe executor
  como a descoberta, sem nuvem.
