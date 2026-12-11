---
slug: cycle-contention-aware
title: Ciclo não roda em paralelo duas specs que mexem nos mesmos arquivos
task: -
spec: cycle-contention-aware
branch: feat/cycle-contention-aware
epic: -
updated: 2026-12-11 11:10
---

# Pipeline: ciclo não roda em paralelo duas specs que mexem nos mesmos arquivos

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-10 17:12 | analyze/plan.md | Parser lê `contends_on` (normalizado, até 20); card e item do ciclo guardam `contendsOn` (snapshot na criação); `pickCycleStarts` escolhe as vagas e `hasIdleSlot` passa a usá-lo; tela do ciclo deriva "Espera por …" com `cycleContentions`; sem leitura, índice nem env novos |
| develop | done    | 2026-12-11 08:32 | develop/handoff.md | Parser, `pickCycleStarts`, snapshot no item, `hasIdleSlot` e linha de espera na tela; typecheck, `pnpm check`, contract e api verdes; suíte do app passou numa rodada limpa |
| review  | done    | 2026-12-11 08:54 | review/review.md | Sem bloqueante; merge de `spec-draft.ts` e ciclo agendado conferidos (o snapshot `contendsOn` passa por `createCycle`); um comentário reorganizado; typecheck 13/13, `pnpm check` e `apiErrorCodes` verdes |
| test    | done    | 2026-12-11 11:10 | test/report.md  | 5 itens do review confirmados no emulador (espera por arquivo, 390 px, claro/escuro, GET sem escrita); suítes e typecheck verdes; teste novo do mapper do card; `test:emulator` com 3 falhas de Storage fora do diff |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Análise em modo board dentro de um ciclo: nenhuma pergunta aberta. As 12 decisões estão na seção 12 do
  plano; D5, D9 e D12 são de produto (só item rodando impede outro, texto da espera, sem aviso em Novo
  ciclo).
- Sem pendência de infraestrutura. Cards sincronizados antes do deploy só ganham `contendsOn` no próximo
  "Sincronizar backlog".
- A `cycle-schedule` também declara `apps/api/(shared)/lib/orchestrator/cycle.ts` em `contends_on`.
