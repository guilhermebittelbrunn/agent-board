---
id: spec-discovery
title: Descobrir specs novas pelo board
status: done
value: médio
effort: M
audience: time
phase: 3
area: [packages/kanban-contract, packages/sdk, apps/api, apps/app, kit]
depends_on: [spec-authoring]
contends_on: [packages/kanban-contract/src/agentContract.ts]
feature: spec-discovery
updated: 2026-12-01
---

# Descobrir specs novas pelo board

> **Resumo**
> - **O quê:** pedir ao board uma rodada de descoberta: um agente lê o código e o backlog, olha ferramentas parecidas e devolve propostas de spec, cada uma com evidência.
> - **Por quê:** o `/spec` já faz isso no terminal; no board, as propostas ficam junto do backlog e viram rascunho com um clique.
> - **Status:** `done` · valor médio · esforço M · time · entregue pela PR #27 (merge em 2026-11-30), arquivada pela auditoria de 2026-12-01
> - **Próximo passo:** nenhum; spec arquivada junto da feature

## Nota de entrega

Conferida no código em 2026-12-01 pela auditoria completa. A PR #27 entrou em `main` em 2026-11-30 e o fechamento na branch não rodou.

- Página Descobertas com fontes, foco, contexto e quantidade: `boards/(pages)/[id]/discoveries/BoardDiscoveriesClient.tsx`, schema em `packages/kanban-contract/src/discovery.ts:13`, `:70-79`.
- A descoberta roda no runner de quem pediu, como `run` de tipo `discovery`: `apps/runner/src/session.ts:32`, `:50`.
- `get_discovery` e `propose_spec` no contrato (`agentContract.ts:141-142`) e na API (`apps/api/(shared)/lib/agent-contract/discovery-tools.ts`).
- Aceitar, aceitar com refinamento e descartar com motivo: `acceptProposalSchema` (`discovery.ts:126`), rotas `discoveries/[discoveryId]/proposals/[proposalId]/accept` e `discard`.
- Histórico com contagem por situação (`discovery.mapper.ts:277`, `DiscoveryHistory.tsx`) e recusa da proposta repetida com `AGENT_PROPOSAL_REPEATED` (`discovery-proposals.ts:63-69`).
- Pesquisa na web ligada ou desligada na Configuração: `discoverySettingsSchema` (`discovery.ts:129`) e rota `boards/[id]/discovery-settings`.

O `/test` aprovou na segunda rodada, depois de corrigir o CLI do runner. Ficaram 🔒 a descoberta real com `claude`, as permissões de `WebSearch` na sessão e a comparação com o canvas de `docs/design/`. Sem deriva no corte.

## Problema

Achar o que falta construir depende de rodar `/spec` sem argumento no terminal, escolher o foco e triar o
lote na conversa. O resultado fica nos arquivos e na conversa, e quem acompanha pelo board não vê as
propostas nem participa da triagem.

## O que já existe no repo

- `.claude/commands/spec.md` — modo descoberta: pergunta o foco (produto, dx, confiança ou equilibrado) e
  o tamanho do lote, e aciona o `estrategista-produto`, que pesquisa com `WebSearch`/`WebFetch` e cita
  cada fonte com a data de coleta. A skill `market-research` do core saiu no `fork-cleanup`; a pesquisa
  ficou nas instruções do próprio agente (`.claude/agents/estrategista-produto.md`).
- `packages/kanban-contract/src/agentContract.ts` — `create_card`, que já deixa um agente criar card no
  backlog.
- Spec `spec-authoring` — coluna Rascunhos e aprovação de spec.
- **Lacuna:** disparo da descoberta pelo board, um lugar para as propostas e a decisão sobre cada uma.

## Referências

- Telas: [Descobrir specs](https://claude.ai/artifact/HmEgc6dwaEXChE9y3ftSEt#artboard-Discover) ·
  [Propostas de uma descoberta](https://claude.ai/artifact/HmEgc6dwaEXChE9y3ftSEt#artboard-DiscoverResults)
  · aba Specs da [Configuração](https://claude.ai/artifact/HmEgc6dwaEXChE9y3ftSEt#artboard-Settings). Mapa
  completo em [`docs/board/SCREENS.md`](../../board/SCREENS.md).

## Proposta — corte de MVP

- [ ] Página Descobertas: escolher onde procurar (código, backlog, web), o foco (as mesmas opções do
      `/spec`), um contexto livre e quantas propostas.
- [ ] A descoberta roda `/spec --board <descoberta>` no runner de quem pediu e não escreve no repositório.
- [ ] Ferramenta nova no contrato, `propose_spec`: título, spec em markdown, valor, esforço, dependências e
      evidências (no código, no backlog ou em fonte externa com URL).
- [ ] Cada proposta pode ser aceita (vira card em Rascunhos com a spec pronta para aprovar), aceita com
      refinamento (vira rascunho e o agente pergunta antes) ou descartada com motivo.
- [ ] Histórico das descobertas do board, com quantas propostas foram aceitas e descartadas. Proposta
      descartada não volta nas descobertas seguintes.
- [ ] A configuração do board liga ou desliga a pesquisa na web.

### Fora do corte

- Descoberta agendada.
- Votação entre membros.
- Juntar duas propostas numa só.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Schema de `propose_spec` e de evidência |
| `kit/` | Modo board no `/spec` sem argumento: foco e lote vêm do disparo, sem `AskUserQuestion` |
| `packages/sdk` | Recurso `discoveries` |
| `apps/api` | Coleção `discoveries` com as propostas e a decisão de cada uma; aceitar cria card em Rascunhos |
| `apps/app` | Páginas Descobertas e Propostas |

## Riscos e trade-offs

- Fonte externa é conteúdo não confiável. A proposta mostra a URL, e o texto da página não entra como
  instrução em nenhum agente.
- Proposta sem evidência é palpite. A API recusa proposta sem ao menos uma evidência.

## Sinais de pronto

- Uma descoberta no agent-board devolve propostas com evidência, e aceitar uma cria o card em Rascunhos.
- Uma proposta descartada não reaparece na descoberta seguinte.

## Perguntas em aberto

- Proposta aceita deve ser escrita de volta no `BACKLOG.md` da base? — **recomendação:** não; a ordem vale
  no board, como em `card-backlog`.
