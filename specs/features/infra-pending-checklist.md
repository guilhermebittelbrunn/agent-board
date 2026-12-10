---
id: infra-pending-checklist
title: Pendências de infraestrutura no card, marcáveis e lembradas antes do merge
status: in-progress
value: médio
effort: M
audience: time
phase: 3
area: [packages/kanban-contract, packages/sdk, apps/api, apps/app, packages/internationalization, kit]
depends_on: []
contends_on: [kit/.claude/rules/board-mode.md, "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardPullRequest.tsx", "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardEventItem.tsx"]
feature: infra-pending-checklist
updated: 2026-12-10
---

# Pendências de infraestrutura no card, marcáveis e lembradas antes do merge

> **Resumo**
> - **O quê:** as pendências de infraestrutura que o agente informa ao fechar uma etapa (variável de ambiente, credencial, regra a publicar) aparecem no card de qualquer etapa, cada uma pode ser marcada como feita, e a confirmação do merge lista as que seguem abertas.
> - **Por quê:** hoje o board só mostra essas pendências na tela de um ciclo. Fora do ciclo elas ficam no texto do relatório, e nada lembra delas na hora do merge, que é quando a falta de uma variável vira um deploy quebrado.
> - **Status:** `in-progress` · valor médio · esforço M · time · feature [`infra-pending-checklist`](../../docs/features/infra-pending-checklist/analyze/plan.md)
> - **Próximo passo:** `/develop infra-pending-checklist`

## Problema

Uma feature que precisa de uma variável nova, de um índice do Firestore ou de uma permissão no GitHub App passa
nos testes e chega à PR com o código certo. O que falta está fora do código, e o board só registra isso de forma
estruturada dentro de ciclos. Num card disparado à mão, a pendência vai para a seção "Pendências" do relatório,
em texto livre, misturada com achados de revisão. Ninguém marca o que já foi feito, e o merge pelo board acontece
sem lembrar de nada. Neste repositório, a lista manual em `docs/PRE-PRODUCTION.md` já tem 73 linhas de itens,
escritas pelos próprios agentes e marcadas à mão.

## O que já existe no repo

- `packages/kanban-contract/src/agentContract.ts:108-124`: o `complete_stage` aceita `infraPending` (até 10 textos de
  até 300 caracteres) em qualquer etapa.
- `apps/api/(shared)/lib/card-events.ts:118`: a API grava `infraPending` no evento `report` do card.
- `apps/api/(shared)/lib/cycle-detail.ts:48-57` e `apps/app/.../boards/(components)/CycleInfraPending.tsx:60-69`: só a
  tela do ciclo lista as pendências, em texto, sem ação.
- `apps/app/.../boards/(components)/CardEventItem.tsx:281-288`: o relatório no card mostra o resultado e o markdown
  do resumo; `infraPending` não é exibido.
- `kit/.claude/rules/board-mode.md:63` e `.claude/rules/board-mode.md:63`: a regra pede `infraPending` só "dentro de
  um ciclo"; fora dele, a pendência vai só no texto do `summary`.
- `docs/PRE-PRODUCTION.md`: a lista manual que o `/cycle` e o modo board alimentam neste repositório.
- **Lacuna:** o dado estruturado existe no contrato, mas só é pedido e mostrado no ciclo; não há estado de feito
  nem lembrete no merge.

## Referências

- [`docs/board/CONTRACT.md`](../../docs/board/CONTRACT.md): `infraPending` descrito como "trabalho fora do código,
  como variável de ambiente, credencial ou regra a publicar".
- [`DECISIONS.md`](../../docs/board/DECISIONS.md#decisões-tomadas): merge nunca automático, sempre por uma pessoa
  com papel `operator` ou acima. A confirmação do merge é o ponto em que a pessoa já para e confere.
- Prevalência em ferramentas de agente: não levantada nesta rodada. A evidência desta spec é o uso no próprio
  repositório (a lista manual de 73 linhas).

## Proposta — corte de MVP

- [ ] A regra do modo board, no kit e neste repositório, pede `infraPending` em toda etapa que encontrar trabalho
  fora do código, não só no ciclo.
- [ ] O relatório da etapa no card mostra a lista de pendências daquela etapa.
- [ ] O painel da PR do card lista as pendências abertas do card inteiro, cada uma com "Marcar como feita"; a
  marca grava quem e quando e aparece na timeline do card.
- [ ] A confirmação de "Fazer merge" mostra as pendências abertas. O merge continua liberado.
- [ ] Marcar exige a capacidade de disparo (`trigger`), checada na API.

### Fora do corte

- Página do board com as pendências de todos os cards: próxima fatia, se houver muitas pendências espalhadas.
- Bloquear o merge com pendência aberta: muda a regra de merge de `DECISIONS.md` e trava casos em que a pendência
  é só em produção.
- Transformar uma pendência em spec: pendência de infraestrutura é, por definição, trabalho fora do código.
- Ler ou escrever o `docs/PRE-PRODUCTION.md` do repositório importado.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Estado de feito por pendência (quem, quando); ação nova na timeline |
| `packages/sdk` | Ação para marcar e desmarcar uma pendência |
| `apps/api` | Rota sob `requireBoardApi("trigger")`; leitura das pendências do card no detalhe |
| `apps/app` | Lista no relatório, no painel da PR e na confirmação do merge |
| `packages/internationalization` | Textos da lista, da marca e da confirmação |
| `kit/` e `.claude/` | Regra do modo board pede `infraPending` fora do ciclo; o teste de sincronia do kit cobre a mudança |
| Infra/env | Nenhuma |

## Riscos e trade-offs

- Pendência é texto escrito por um agente que leu conteúdo não confiável. A tela renderiza como texto e o board
  não executa nada a partir dela.
- Repositórios importados com o kit antigo seguem mandando pendências só no ciclo até atualizar o kit (o aviso de
  kit desatualizado da `kit-updates` já existe).
- A mesma pendência pode vir de duas etapas com textos diferentes. O MVP não tenta juntar; a pessoa marca as duas.

## Sinais de pronto

- Num card disparado fora de ciclo, a etapa que precisou de variável nova mostra a pendência no relatório e no
  painel da PR.
- Marcar uma pendência registra o autor na timeline; a confirmação do merge passa a mostrar só as abertas.
- Um `viewer` vê a lista e não vê o botão de marcar; a API recusa a marca vinda dele.

## Perguntas em aberto

- A confirmação do merge só lista, ou pede um segundo clique quando há pendência aberta? **Recomendação:** só
  lista; a regra de merge fica como está.
- A tela do ciclo passa a usar a mesma marca de feito? **Recomendação:** sim, com a mesma lista, para não haver
  dois estados.
