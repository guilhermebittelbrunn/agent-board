---
slug: fila-de-runners-hoje-eu
title: "Fila de runners e ajustes de navegação"
task: -
spec: fila-de-runners-hoje-eu
branch: feat/fila-de-runners-hoje-eu
epic: -
updated: 2026-12-18 12:57
---

# Pipeline: Fila de runners e ajustes de navegação

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-17 23:20 | analyze/plan.md | Fila por pessoa em `/runners/queue` com `queueRank` na execução, ordem em memória no `pickClaimable`, prazo contado do claim e `PUT /runners/queue` com 409 `RUNNER_QUEUE_STALE`; Runners e Tarefas agendadas na Configuração com redirect de credenciais; engrenagem; notificação no modo escolhido via store-ponte; capa clicável; Mudanças com Atividade; tema com View Transition; ícone por origem |
| develop | done    | 2026-12-18 09:30 | develop/handoff.md | Fila em `/runners/queue` (contrato, claim por posição, `GET/PUT /runners/queue`, tela), Runners e Tarefas agendadas na Configuração, engrenagem, notificação no modo escolhido, capa clicável, Mudanças com Atividade, tema com View Transition e ícone por origem; gates verdes, nada visto no navegador |
| review  | done    | 2026-12-18 12:57 | review/review.md | Re-revisão do retrabalho 1: a linha da fila empilha abaixo de `sm` e resolve o nome espremido; recuo da segunda linha removido e setas à direita; teste do teto usa `RUNNER_QUEUE_MAX`; gates limpos; defeito 2 (título do card) fica em aberto; re-medição em 390 px no `/test` |
| test    | done    | 2026-12-18 13:25 | test/report.md | Re-teste do retrabalho 1: fila legível em 390 px, claro e escuro; suítes passam (app 1999, api 2629, emulador 215); 25 de 34 critérios ✅, 9 🔒; defeito 2 (título do card) segue como continuação |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Análise em modo board, dentro de um ciclo, sem perguntas: as decisões de produto P1 a P4 vieram da spec,
  e as que a spec deixou para a análise estão na seção 12 do plano, com a regra usada.
- Plano único com cinco fases (fila em três, configuração e navegação, ajustes de detalhe/notificação/tema).
- Sem índice novo, regra do Firestore ou variável de ambiente: a ordem da fila é calculada em memória depois
  da consulta por igualdade que o claim já faz.
