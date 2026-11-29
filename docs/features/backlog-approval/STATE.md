---
slug: backlog-approval
title: Ver no board todas as specs do backlog e aprovar pelo painel
task: -
spec: backlog-approval
branch: feat/backlog-approval
epic: -
updated: 2026-11-29 14:46
---

# Pipeline: ver no board todas as specs do backlog e aprovar pelo painel

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-11-28 20:34 | analyze/plan.md | Bloqueios do card no contrato (`frontmatter_invalid`, `status_blocked`, `dependency_*`), `approvableStatus`/`doneStatus` no `board.yml`, card para frontmatter quebrado casado pelo caminho, aprovação de backlog na rota existente com 8 `error.code`, arquivos fora do board em `board.backlogSync`, lista de não prontas agrupada |
| develop | done    | 2026-11-29 13:45 | develop/handoff.md | Bloqueios, aprovação de backlog pela rota existente (8 `error.code`), `skipped` persistido e lista agrupada implementados; typecheck, `pnpm check` e testes passam |
| review  | done    | 2026-11-29 13:54 | review/review.md | Sem bloqueante e sem correção de código; D3 confere com a spec; duas janelas transitórias (card sem `blockers` antes do primeiro sync, aprovação concorrente com o sync) vão para o `/test` |
| test    | done    | 2026-11-29 14:45 | test/report.md | Suítes passam; validação no app feita (light, dark, 375 px): criterios de tela aprovados; 🔒 só concorrência com o sync e `/analyze` real; 2 defeitos menores (plural "1 specs", linha do YAML +1) |
| observe | done    | 2026-11-29 14:46 | observacao.md   | Observação para o card: specs com erro no cabeçalho e bloqueios visíveis, aprovação pelo painel e lista de ignoradas persistente; aviso de sincronizar antes de aprovar |

## Notas

- Análise em modo board, sem perguntas. As 16 decisões estão no fim do plano; a D3 (dependência não
  entregue também tira do pronto a spec `approved` no arquivo) segue o texto da spec ("ganhar um bloqueio"
  tira o card do pronto) e muda o comportamento de boards existentes; vale conferir no `/review`.
- Revisão: a D3 está correta frente à spec (bloqueio por dependência vale para qualquer status). Neste
  repositório nenhum card muda com ela hoje. Depois do deploy, sincronize cada board antes de aprovar pelo
  painel, porque os cards antigos chegam sem `blockers` até o primeiro sync.
