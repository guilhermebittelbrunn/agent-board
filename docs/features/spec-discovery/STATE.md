---
slug: spec-discovery
title: Descobrir specs novas pelo board
task: -
spec: spec-discovery
branch: feat/spec-discovery
epic: -
updated: 2026-11-30 12:38
---

# Pipeline: Descobrir specs novas pelo board

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-11-30 12:38 | analyze/plan.md | Coleção `discovery` com propostas embutidas, `run` com `kind: "discovery"` rodando `/spec --board <id>` no runner de quem pediu sem escrever no repositório, ferramentas `get_discovery` e `propose_spec`, aceite que cria rascunho em Rascunhos, descarte com motivo, recusa de proposta repetida e chave de pesquisa na web na Configuração |
| develop | pending | -                | -               | -                |
| review  | pending | -                | -               | -                |
| test    | pending | -                | -               | -                |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Análise feita dentro de um ciclo do board, sem perguntas. As 18 decisões tomadas pela escada do ciclo estão em "Perguntas em aberto" do plano, com a regra usada e as de produto marcadas.
