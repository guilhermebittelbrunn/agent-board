---
slug: melhorar-a-organizacao-de-status
title: Status traduzidos, specs entregues em Concluído e modo lista no board
task: -
spec: melhorar-a-organizacao-de-status
branch: feat/melhorar-a-organizacao-de-status
epic: -
updated: 2026-11-29 14:04
---

# Pipeline: status traduzidos, specs entregues em Concluído e modo lista

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-11-28 20:54 | analyze/plan.md | `backlog.deliveredStatus` e `backlogPlacement` no contrato; sync move spec entregue para Concluído com `doneBySync` e escrita em transação; selo de status com tokens `--spec-*`; "Não prontas" por grupo; modo lista com cookie lido no servidor |
| develop | done    | 2026-11-29 13:37 | develop/handoff.md | Contrato, sync com `relocate` e `doneBySync`, selo `SpecStatusBadge`, "Não prontas" agrupada e modo lista com cookie; typecheck, `pnpm check` e testes verdes; emulador escrito mas não rodado (JDK 17) |
| review  | done    | 2026-11-29 13:46 | review/review.md | Sem bloqueante; transação do `relocate` passou a exigir `doneBySync` para devolver card de Concluído; typecheck (6 workspaces), `pnpm check` e `apiErrorCodes` verdes; emulador segue sem rodar |
| test    | done    | 2026-11-29 14:04 | test/report.md  | 781 app, 1205 api, 250 contrato, 145 emulador (JDK 21) e `pnpm test` verdes; caso de emulador acrescentado; browser: lista, selos, Concluído, cookie, contraste 14,5 a 16,6; viewer e segundo board 🔒 |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Card disparado pelo board dentro de um ciclo: as decisões foram tomadas pela escada da política e estão em "Decisões tomadas sem você" no plano; nenhuma pergunta em aberto.
- Contende com `backlog-approval`, que deve reusar `deliveredStatus`, `isSpecDelivered` e `SPEC_STATUSES` e tirar do próprio corte o grupo de entregues em "Não prontas".
