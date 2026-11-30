---
slug: spec-discovery
title: Descobrir specs novas pelo board
task: -
spec: spec-discovery
branch: feat/spec-discovery
epic: -
updated: 2026-11-30 14:10
---

# Pipeline: Descobrir specs novas pelo board

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-11-30 12:38 | analyze/plan.md | Coleção `discovery` com propostas embutidas, `run` com `kind: "discovery"` rodando `/spec --board <id>` no runner de quem pediu sem escrever no repositório, ferramentas `get_discovery` e `propose_spec`, aceite que cria rascunho em Rascunhos, descarte com motivo, recusa de proposta repetida e chave de pesquisa na web na Configuração |
| develop | done    | 2026-11-30 13:50 | develop/handoff.md | Descobertas implementadas de ponta a ponta (contrato, SDK, API, runner, app, i18n, kit e docs); depois do `/test`, o runner guarda a própria cópia de `RUN_KINDS` e o CLI volta a carregar |
| review  | done    | 2026-11-30 13:47 | review/review.md | Re-revisão do retrabalho: a cópia local de `RUN_KINDS` resolve o `ERR_MODULE_NOT_FOUND` do CLI e o teste compara a cópia com o contrato; sem mudança de código, gates estáticos verdes |
| test    | done    | 2026-11-30 14:10 | test/report.md | Runner corrigido e remedido: CLI sobe, runner 105/105 e `pnpm test` da raiz verde; itens que exigem `claude` real seguem 🔒 |
| observe | done    | 2026-11-30 14:10 | observacao.md   | Observação para o card: página Descobertas dentro do board, aceitar, refinar, descartar com motivo e pesquisa na web desligável; aviso ao QA para a descoberta real e o layout |

## Notas

- Análise feita dentro de um ciclo do board, sem perguntas. As 18 decisões tomadas pela escada do ciclo estão em "Perguntas em aberto" do plano, com a regra usada e as de produto marcadas.
