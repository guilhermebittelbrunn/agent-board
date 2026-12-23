---
id: spec-overlap-warning
title: Aviso de sobreposição ao criar uma spec
status: done
value: médio
effort: M
audience: time
phase: 3
area: [apps/app, apps/api, packages/kanban-contract]
depends_on: []
contends_on: []
feature: spec-overlap-warning
updated: 2026-12-23
---

# Aviso de sobreposição ao criar uma spec

> **Resumo**
> - **O quê:** O diálogo de nova spec lista cards e specs com título ou pedido parecido antes de enviar.
> - **Por quê:** Spec duplicada gasta uma etapa de agente e gera PRs que se atropelam nos mesmos arquivos.
> - **Status:** `done` · valor médio · esforço M · time
> - **Próximo passo:** entregue na branch `feat/spec-overlap-warning`

## Problema

A descoberta já recusa proposta repetida (`AGENT_PROPOSAL_REPEATED`), mas o rascunho escrito por uma pessoa não passa por nenhuma checagem.

## O que já existe no repo

- `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/NewSpecDialog.tsx` — criação de rascunho, sem checagem.
- `apps/api/(shared)/lib/discovery/discovery-proposals.ts:68` — a descoberta recusa proposta repetida com `AGENT_PROPOSAL_REPEATED`.
- `packages/kanban-contract/src/discovery.ts:64` — `proposalSlugSchema`, a validação do slug de proposta.
- `packages/kanban-contract/src/specAuthoring.ts` — contrato do rascunho.
- **Lacuna:** a checagem de repetição vale só para propostas do agente.

## Referências

- [`specs/features/cycle-contention-aware.md`](../../../specs/features/cycle-contention-aware.md) — o ciclo já evita rodar specs que mexem nos mesmos arquivos.

## Proposta — corte de MVP

- [x] Comparação por tokens do título e do pedido contra cards e specs do board.
- [x] Até 3 parecidos listados no diálogo, com link; criar mesmo assim continua possível.
- [x] Função pura no contrato, testada.

### Fora do corte

- Embeddings ou busca semântica.
- Bloquear a criação.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| kanban-contract | `findSimilarSpecs(text, cards)`. |
| sdk | nenhum se rodar no cliente. |
| api | nenhuma |
| app | lista de parecidos no diálogo. |
| Infra/env | nenhuma |

## Riscos e trade-offs

- Falso positivo irrita; o aviso nunca bloqueia.

## Sinais de pronto

- Digitar o título de um card existente mostra o card no diálogo.

## Perguntas em aberto

- Rodar no cliente ou na API? — **recomendação:** cliente, sobre os cards já carregados.
