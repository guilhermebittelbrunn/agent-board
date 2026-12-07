---
slug: stage-executor-choice
title: Escolher onde a etapa roda no disparo, no ciclo e na descoberta
task: -
spec: stage-executor-choice
branch: feat/stage-executor-choice
epic: -
updated: 2026-12-07 11:00
---

# Pipeline: escolher onde a etapa roda no disparo, no ciclo e na descoberta

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-05 17:53 | analyze/plan.md | Cinco fatias: A60 (run local espera vaga, prazo conta do `claim`); `requestedExecutor` no contrato com `choice_unavailable`, opções por etapa e plano do ciclo; disparo avulso com seletor, 409 `RUN_EXECUTOR_CHOICE_UNAVAILABLE`, herança e evento; ciclo com plano gravado; descoberta na nuvem com o prompt atual |
| develop | done    | 2026-12-05 18:33 | develop/handoff.md | Fatias 0 a 4 prontas: A60, `requestedExecutor` no contrato e na API (409 `RUN_EXECUTOR_CHOICE_UNAVAILABLE`), seletor no disparo, plano no ciclo e descoberta na nuvem; gates verdes, `test:emulator` não rodou |
| review  | done    | 2026-12-07 10:21 | review/review.md | Sem bloqueante; quatro ajustes pequenos (JSDoc fora do lugar, JSDoc desatualizado, opções lidas por `viewer` no Novo ciclo, esqueleto sem papel). Em aberto: descoberta na nuvem sem as travas do runner |
| test    | done    | 2026-12-07 10:45 | test/report.md | Testes verdes (app 1533, api 2092, emulador 189); visual feita em claro, escuro e 375 px; nuvem real, 409 pela UI, A60 e descoberta na nuvem 🔒 sem runner/tarefa reais |
| observe | done    | 2026-12-07 11:00 | observacao.md   | Observação final em 3 parágrafos para o card: escolha de executor no disparo, ciclo e descoberta, espera por vaga e pendência de medir a nuvem real |

## Notas

- Plano feito em modo board, dentro de um ciclo, sem ninguém no teclado. As decisões estão em "Decisões tomadas sem
  você" no plano; as de produto (9, 12 e 13) vão para "Para revisar".
- A tarefa direta 22 do `BACKLOG.md` (A60) não foi feita antes e entrou como fatia 0.
- A tarefa agendada da etapa `spec` serve a descoberta sem trocar o prompt (seção 1.3 do plano). O guia de Minhas
  credenciais não muda.
- Próximo passo: `/test`, começando pela lista "Verificar no `/test`" do `review/review.md`.
