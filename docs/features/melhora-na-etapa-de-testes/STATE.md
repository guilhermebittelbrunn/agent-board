---
slug: melhora-na-etapa-de-testes
title: Etapa de testes com portas próprias e nova tentativa automática
task: -
spec: melhora-na-etapa-de-testes
branch: feat/melhora-na-etapa-de-testes
epic: -
updated: 2026-11-30 10:39
---

# Pipeline — Etapa de testes com portas próprias e nova tentativa automática

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-11-30 09:20 | analyze/plan.md | `pnpm stack:up`/`stack:down`/`stack:run` em `apps/e2e/scripts/stack.ts` com reserva atômica de porta e `firebase.test-stack.json` por worktree; `limits.maxStageRetries` (padrão 1) com `retries` no card, `isRetryableFailure` e trigger `retry` no orquestrador; `runnerExit` no `complete_stage` para não repetir limite de turnos; selo "Tentativa N de M"; regra nova no `kit` |
| develop | done    | 2026-11-30 09:55 | develop/handoff.md | Contrato, API, runner, app e i18n com nova tentativa automática (`maxStageRetries`, `retries`, trigger `retry`, `runnerExit`); comando `stack:up`/`down`/`run` em `apps/e2e/scripts`; regras do QA e do kit atualizadas; typecheck, lint e testes verdes, boot real a verificar no /test |
| review  | done    | 2026-11-30 10:03 | review/review.md | Sem bloqueante; 3 correções no orquestrador (nova tentativa fora de ciclo parado, repete o comando que falhou, comentário de PR zera `retries`) e 1 no `stack:run`; gates estáticos verdes; 10 itens para medir no /test |
| test    | done    | 2026-11-30 10:40 | test/report.md | 15 de 17 critérios PASS medidos com pilha própria (duas pilhas, porta trocada, nova tentativa e selo em light/dark/390 px); corrigidos 1 teste dependente de ambiente e 1 de emulador desatualizado; `stack:run pnpm test` 14/14 e `stack:run pnpm e2e` 20/20 |
| observe | done    | 2026-11-30 10:39 | observacao.md   | Observação final com o problema (disputa de endereços entre testes), a nova execução isolada e a repetição automática de uma vez, e um aviso ao CTO sobre o ambiente de teste que sobra ao apagar uma cópia |

## Notas

- Análise feita em modo board, sem perguntas. A segunda passada (fora do ciclo) trouxe o `main` para a
  branch e ajustou o plano aos contadores de execução do board e ao `Badge` do `design-overhaul`. As 13 decisões adotadas estão em "Decisões
  tomadas sem você" do plano; D1, D6, D7 e D8 mexem em nome ou texto visível.
- Pendência fora do corte: nada derruba a pilha de um worktree que o runner removeu sem `stack:down`. Vale
  uma spec para o runner derrubar a pilha antes de apagar o worktree.
