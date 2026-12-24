---
slug: conflict-free-spec-closing
title: Fechar uma spec sem gerar conflito no BACKLOG.md
task: -
spec: conflict-free-spec-closing
branch: feat/conflict-free-spec-closing
epic: -
updated: 2026-12-24 16:14
---

# Pipeline: fechar uma spec sem gerar conflito no BACKLOG.md

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-24 15:45 | analyze/plan.md | Sincronização acha specs pelas pastas (`specLocator` + sha na árvore), índice só ordena; arquivo sem mudança é reaproveitado do card (`specReadVersion`); árvore cortada volta ao índice sem órfão errado; fechamento grava `## Entrega` no `spec.md` e não toca em `BACKLOG.md`/`AUDIT.md`; kit 10 |
| develop | done    | 2026-12-24 15:55 | develop/handoff.md | Leitura do backlog por pastas em `backlog-read.ts`, sha na árvore, `specReadVersion`, kit 10 e regra nova nos comandos e docs; 27/27 tarefas do turbo |
| review  | done    | 2026-12-24 16:01 | review/review.md | Sem bloqueante; o plano de escrita voltou a usar os cards lidos depois do GitHub, regex de `{slug}` repetido e três trechos do `TASK-PIPELINE.md` corrigidos; duas decisões registradas, sem mudar código |
| test    | done    | 2026-12-24 16:14 | test/report.md  | 22 critérios ✅, 1 🔒 (queda de conflitos, só com o tempo); `pnpm test` com emulador verde; sem UI; sobra baixa em `.claude/cycle-policy.md` |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Análise em modo board, dentro de um ciclo, sem perguntas. As 14 decisões estão na seção 11 do plano; cinco são de
  produto (D2 a D5 e D12).
- Não há UI: o `/test` não abre browser. A lista do que medir está na seção 9 do plano.
- A API precisa ir ao ar antes de um board usar o fechamento novo (seção 12 do plano).
- O fechamento desta spec, no fim do `/test`, já segue a regra nova.
