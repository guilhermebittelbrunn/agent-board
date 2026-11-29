---
slug: backlog-approval
title: Ver no board todas as specs do backlog e aprovar pelo painel
task: -
spec: backlog-approval
branch: feat/backlog-approval
epic: -
updated: 2026-11-29 13:45
---

# Pipeline: ver no board todas as specs do backlog e aprovar pelo painel

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-11-28 20:34 | analyze/plan.md | Bloqueios do card no contrato (`frontmatter_invalid`, `status_blocked`, `dependency_*`), `approvableStatus`/`doneStatus` no `board.yml`, card para frontmatter quebrado casado pelo caminho, aprovação de backlog na rota existente com 8 `error.code`, arquivos fora do board em `board.backlogSync`, lista de não prontas agrupada |
| develop | done    | 2026-11-29 13:45 | develop/handoff.md | Bloqueios, aprovação de backlog pela rota existente (8 `error.code`), `skipped` persistido e lista agrupada implementados; typecheck, `pnpm check` e testes passam |
| review  | pending | -                | -               | -                |
| test    | pending | -                | -               | -                |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Análise em modo board, sem perguntas. As 16 decisões estão no fim do plano; a D3 (dependência não
  entregue também tira do pronto a spec `approved` no arquivo) segue o texto da spec ("ganhar um bloqueio"
  tira o card do pronto) e muda o comportamento de boards existentes; vale conferir no `/review`.
