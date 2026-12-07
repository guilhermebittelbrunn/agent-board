---
slug: backlog-sync-audit
title: Sincronizar o backlog com auditoria das specs entregues
task: -
spec: backlog-sync-audit
branch: feat/backlog-sync-audit
epic: -
updated: 2026-12-07 15:40
---

# Pipeline: sincronizar o backlog com auditoria das specs entregues

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-07 14:44 | analyze/plan.md | Sync grava as specs suspeitas (card em Concluído com PR mergeada e spec fora do `doneStatus`) em `backlogSync.suspects`; coleção `backlogAudit` e run `kind: "audit"` rodam `/spec --sync --board <id>` no runner local numa branch própria, com trava de uma por board até a PR fechar, recusa de kit antigo por marcador e PR aberta pela API no `complete_stage` |
| develop | pending | -                | -               | -                |
| review  | pending | -                | -               | -                |
| test    | pending | -                | -               | -                |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- As três perguntas de produto foram respondidas no board em 2026-12-07, todas pela recomendação: ação de
  auditar só no aviso de suspeitas, PR pronta para revisão e card em Concluído não libera dependência. O
  blueprint não mudou.
- A PR #55 só trouxe documentação; a `stage-executor-choice` segue `proposed`. A auditoria escolhe executor
  como a descoberta, sem nuvem.
