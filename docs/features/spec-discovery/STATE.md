---
slug: spec-discovery
title: Descobrir specs novas pelo board
task: -
spec: spec-discovery
branch: feat/spec-discovery
epic: -
updated: 2026-11-30 13:45
---

# Pipeline: Descobrir specs novas pelo board

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-11-30 12:38 | analyze/plan.md | Coleção `discovery` com propostas embutidas, `run` com `kind: "discovery"` rodando `/spec --board <id>` no runner de quem pediu sem escrever no repositório, ferramentas `get_discovery` e `propose_spec`, aceite que cria rascunho em Rascunhos, descarte com motivo, recusa de proposta repetida e chave de pesquisa na web na Configuração |
| develop | done    | 2026-11-30 13:16 | develop/handoff.md | Descobertas implementadas de ponta a ponta (contrato, SDK, API, runner, app, i18n, kit e docs); gates verdes, exceto 7 testes de CLI do runner que dependem do Node local |
| review  | done    | 2026-11-30 13:22 | review/review.md | Rotas, guards e contrato conferidos; corrigido o runner, que não liberava `WebSearch`/`WebFetch` na descoberta com fonte web; gates estáticos verdes |
| test    | blocked | 2026-11-30 13:45 | test/criterios-aceite.md | Defeito: `apps/runner/src/job.ts:1` importa `RUN_KINDS` do contrato em tempo de execução e quebra o CLI do runner (7 testes de `cli`/`installBin` falham, não é o Node); `pnpm test` da raiz falha por isso. Resto passou: app 898, api 1534, contrato 346, emulador 151, fluxo e2e no emulador em dark/light/390 px |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Análise feita dentro de um ciclo do board, sem perguntas. As 18 decisões tomadas pela escada do ciclo estão em "Perguntas em aberto" do plano, com a regra usada e as de produto marcadas.
