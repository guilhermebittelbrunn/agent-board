---
id: followup-suggestions
title: Agente sugere tarefas de acompanhamento ao fim da etapa
status: in-progress
value: médio
effort: M
audience: time
phase: 3
area: [packages/kanban-contract, apps/api, apps/app, packages/sdk, kit]
depends_on: []
contends_on: ["apps/api/(shared)/lib/agent-contract/agent-tools.ts", packages/kanban-contract/src/agentContract.ts, docs/board/CONTRACT.md]
feature: followup-suggestions
updated: 2026-12-19
---

# Agente sugere tarefas de acompanhamento ao fim da etapa

> **Resumo**
> - **O quê:** ao encerrar a etapa, o agente lista até cinco sugestões de tarefas fora do escopo. O card as mostra no relatório, e uma pessoa transforma cada uma em rascunho com um clique ou a dispensa.
> - **Por quê:** a revisão e o teste encontram bugs vizinhos, testes faltando e refatorações que não cabem na tarefa. Hoje isso vai para "Pendências", em texto livre, e ninguém transforma em card.
> - **Status:** `in-progress` · valor médio · esforço M · time
> - **Próximo passo:** `/develop` (plano em `docs/features/followup-suggestions/analyze/plan.md`)

## Problema

O revisor e o analista de QA leem o código ao redor da mudança e acham coisas que não são da tarefa: um bug em
outra tela, um teste que falta, um aviso de build. A regra "mudanças mínimas" manda não corrigir, e o achado vai
para a seção Pendências do relatório. O `infraPending` cobre o que é de infraestrutura e tem checklist. O resto
fica no texto do card que já saiu da fila. O `BACKLOG.md` mostra o efeito: as tarefas diretas T1 a T27 foram
recolhidas à mão, em auditorias, a partir desses relatórios.

## O que já existe no repo

- `apps/api/(shared)/lib/agent-contract/agent-tools.ts:264-268`: ferramentas fora da lista respondem
  `AGENT_TOOL_NOT_AVAILABLE`, inclusive `create_card`.
- `docs/board/CONTRACT.md:88`: `create_card` responde 501 porque um card sem arquivo de spec ficaria órfão.
- `apps/api/app/(routes)/boards/[id]/drafts/route.ts:25-28`: `createSpecDraft` cria um rascunho a partir de
  texto e enfileira a escrita da spec, com guard `trigger`.
- `docs/board/CONTRACT.md:84`: `complete_stage` já aceita listas estruturadas (`decisions`, `infraPending`), com
  limites de tamanho.
- `docs/board/DECISIONS.md:104-105`: a ideia de o agente quebrar trabalho em cards ligados está registrada.
- **Lacuna:** não há caminho estruturado do achado fora do escopo até um card.

## Referências

- Cline Kanban: o agente recebe instruções para "add tasks, link tasks" no board. https://github.com/cline/kanban
  (coletado em 2026-12-18)
- Prevalência: 1 das 6 ferramentas consultadas oferece isso; não confirmado em Copilot coding agent, Cursor,
  Codex cloud, Devin e Linear. Por isso o valor é médio.
- `docs/board/CONTRACT.md` (`complete_stage`, `create_card`) e a regra 14 do `CLAUDE.md`: transições só pelo
  orquestrador.

## Proposta — corte de MVP

- [ ] O contrato aceita, no fim da etapa, até cinco sugestões, cada uma com título e texto curto (limites no
      `@repo/kanban-contract`).
- [ ] O relatório da etapa no card mostra as sugestões, cada uma com "Criar rascunho" e "Dispensar". A escolha
      fica registrada na linha do tempo.
- [ ] "Criar rascunho" usa o fluxo de rascunho existente, com o texto da sugestão como pedido, e o rascunho novo
      mostra o card de origem.
- [ ] Só quem tem `trigger` cria ou dispensa, e a API confere.
- [ ] Os comandos do kit (`/review`, `/test`) passam a dizer quando usar sugestões, em vez de Pendências.

### Fora do corte

- Criar card sem clique: um agente abrindo execuções sozinho é custo sem dono.
- Dependência entre o card novo e o de origem (`depends_on`): a spec escrita pelo agente define isso, se precisar.
- Quebra de épico pelo `/analyze`: outra spec.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Schema das sugestões e seus limites; saída de `create_card` do contrato |
| `packages/sdk` | Ações de criar rascunho a partir da sugestão e de dispensar |
| `apps/api` | Guarda as sugestões no evento do relatório; rota que chama o fluxo de rascunho |
| `apps/app` | Bloco de sugestões no relatório da etapa |
| Infra/env | Versão nova do kit (`kit-updates`) para os comandos |

## Riscos e trade-offs

- Ruído: agentes tendem a sugerir demais. O teto de cinco e o texto do kit ("só o que você recomendaria virar
  tarefa") limitam.
- Dentro de um ciclo, ninguém clica durante a execução. As sugestões ficam no card para a revisão, sem bloquear.
- Cada rascunho criado dispara uma escrita de spec, que gasta uma execução. O clique é a autorização.

## Sinais de pronto

- Um `/review` que encontra um bug fora do escopo termina com a sugestão no card, e o clique em "Criar rascunho"
  produz um card em Rascunhos com link para a origem.
- Um `viewer` não vê os botões, e a API recusa a chamada dele.
- Uma etapa com seis sugestões recebe `VALIDATION_FAILED`.

## Perguntas em aberto

Nenhuma. As duas perguntas técnicas da proposta foram fechadas pela recomendação; o `/analyze` pode reabrir se
o código mostrar outro caminho:

- As sugestões entram como campo do `complete_stage`, como `infraPending`, e não numa ferramenta própria.
- `create_card` sai do contrato quando esta spec for entregue, para não haver duas portas para criar card.
