---
id: melhoras-na-visualizacao-do-board
title: '"Não prontas" vira coluna do board'
status: proposed
value: médio
effort: P
audience: time
phase: 2
area: [apps/app, packages/internationalization]
depends_on: []
contends_on: ["apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/groupCardsByColumn.ts", "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/NotReadyCards.tsx", "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/[id]/BoardClient.tsx"]
feature: null
updated: 2026-11-29
---

# "Não prontas" vira coluna do board

> **Resumo**
> - **O quê:** as specs do backlog que ainda não entram na fila passam a ter uma coluna própria no kanban e uma seção própria no modo lista, em vez de uma seção recolhida embaixo do board.
> - **Por quê:** com muitos cards, as colunas crescem e "Não prontas" vai parar no fim da página, onde ninguém rola até ver. Quem precisa aprovar uma spec não sabe que ela está esperando.
> - **Status:** `proposed` · valor médio · esforço P · time
> - **Próximo passo:** aguardando as respostas das perguntas em aberto

## Problema

"Não prontas" fica depois de todas as colunas, recolhida. Quando Tarefas ou Concluído têm dezenas de cards, a
página fica comprida e a seção só aparece rolando até o fim. Nem a contagem fica à vista. As specs
`proposed` que a pessoa poderia aprovar pelo painel, as que esperam dependência e as de frontmatter quebrado
ficam escondidas justo quando o backlog está mais cheio.

O resto do board é organizado por coluna: cada etapa tem a sua, com título e contagem no topo. "Não prontas"
é a única parte do backlog que foge disso, e por isso é a primeira a sumir.

## O que já existe no repo

- `apps/app/.../boards/(components)/groupCardsByColumn.ts:101` — "Não prontas" é todo card com
  `lane === "tasks"` e `ready === false`. Esses cards não entram em nenhuma coluna; vão para a lista
  `notReady`, separada.
- `apps/app/.../boards/(pages)/[id]/BoardClient.tsx:179` — a seção `NotReadyCards` aparece depois do
  `section` das colunas, tanto no kanban quanto no modo lista.
- `apps/app/.../boards/(components)/NotReadyCards.tsx:125` — `Collapsible` fechado por padrão, com os grupos
  por motivo (Aguardando aprovação, Dependências não entregues, Frontmatter inválido, Status fora do fluxo,
  Fora do índice e Entregues, este último recolhido) e o botão Aprovar em cada linha.
- `apps/app/.../boards/(components)/notReadyGroups.ts` — o agrupamento por motivo, já testado em
  `apps/app/__tests__/notReadyGroups.test.ts`.
- `packages/kanban-contract/src/boardLanes.ts:27` (`boardColumns`) — as colunas do board são Rascunhos,
  Tarefas, uma por etapa do `board.yml` e Concluído. Não há coluna para card não pronto.
- `apps/app/.../boards/(components)/groupCardsByColumn.ts:9` (`RemovedStageColumn`) — já existe uma coluna
  que só a tela conhece, sem raia própria no contrato: a da etapa que saiu do `board.yml`. É o precedente
  para uma coluna derivada.
- `apps/app/.../boards/(components)/BoardColumns.tsx:199` — as colunas ficam lado a lado a partir de `md` e
  crescem com o número de cards, sem altura máxima.
- `apps/app/.../boards/(components)/BoardListView.tsx` — o modo lista mostra uma seção recolhível por
  coluna, na mesma ordem do kanban.
- `apps/app/.../boards/(pages)/[id]/cards/[slug]/CardDetailClient.tsx:77` (`columnTitleOf`) — na página do
  card, o nome da coluna de um card não pronto cai no título "Não prontas".
- `apps/app/.../boards/(components)/BoardBacklogEmpty.tsx` — com o board vazio, o painel já mostra uma prévia
  dos não prontos. Esse caso não tem o problema.
- **Lacuna:** "Não prontas" visível no topo do board, como as outras colunas, com a contagem sempre à vista.

## Referências

- Specs fora da fila e aprovação pelo painel: [`backlog-approval`](backlog-approval.md).
- Modo lista e agrupamento das não prontas: [`melhorar-a-organizacao-de-status`](melhorar-a-organizacao-de-status.md).
- Regra de prontidão: [`docs/board/IMPORT.md`](../../docs/board/IMPORT.md), passo 6.
- Referência visual do board: [`docs/design/README.md`](../../docs/design/README.md) e
  [`docs/board/SCREENS.md`](../../docs/board/SCREENS.md).

## Proposta — corte de MVP

- [ ] No kanban, "Não prontas" é uma coluna entre Rascunhos e Tarefas, com título e contagem no topo, como as
      outras. *(posição depende da pergunta 1)*
- [ ] A seção recolhida embaixo do board deixa de existir.
- [ ] Dentro da coluna, os cards seguem agrupados por motivo, na ordem de hoje, com o grupo Entregues
      recolhido. *(depende da pergunta 4)*
- [ ] Cada card da coluna mostra título, selo do status da spec, o motivo do bloqueio e, quando a spec pode
      ser aprovada e a pessoa tem permissão, o botão Aprovar. Aprovar leva o card para o fim de Tarefas, como
      hoje.
- [ ] Ninguém arrasta card para dentro ou para fora da coluna, e o menu do card não oferece mover nem
      reordenar. A saída é aprovar a spec ou corrigir o arquivo no repositório e sincronizar.
- [ ] Sem card não pronto, a coluna não aparece. *(depende da pergunta 2)*
- [ ] No modo lista, "Não prontas" vira uma seção na mesma posição da coluna, aberta, com os mesmos grupos.
- [ ] A página do card mostra "Não prontas" como coluna do card não pronto, como já faz.
- [ ] No kanban, cada coluna tem altura máxima e rola por dentro, para o título e a contagem de todas
      ficarem à vista com o board cheio. *(depende da pergunta 3)*

### Fora do corte

- Raia nova no contrato (`CardLane`): o card não pronto continua em `tasks` com `ready: false`. A coluna é
  derivada na tela, como a da etapa removida, e não exige migração nem mudança na sincronização.
- Recolher a coluna inteira numa faixa estreita e lembrar essa escolha.
- Filtro ou busca dentro da coluna.
- Mudar o painel do board vazio, que já mostra os não prontos.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Nenhum. A prontidão (`isCardReady`) e as raias ficam como estão |
| `packages/sdk` | Nenhum. O `CardDTO` já traz `lane`, `ready`, `blockers` e `spec.status` |
| `apps/api` | Nenhum. O `409 CARD_NOT_READY` continua barrando mover card não pronto |
| `apps/app` | Coluna "Não prontas" no kanban e seção no modo lista; fim da seção recolhida embaixo; altura máxima das colunas, se a pergunta 3 confirmar |
| `packages/internationalization` | Dica de coluna vazia, se a pergunta 2 escolher mostrar; o resto reaproveita o bloco `board.notReady` |
| Infra/env | Nenhuma |

## Riscos e trade-offs

- Uma coluna a mais aumenta a rolagem lateral no notebook. O modo lista existe para isso, e a coluna some
  quando não há card nela.
- Os grupos dentro de uma coluna estreita ocupam espaço vertical. Com altura máxima e rolagem por coluna,
  isso fica contido na própria coluna.
- Rolagem dentro da coluna e arrastar card convivem mal em alguns navegadores: o arraste precisa rolar a
  coluna quando chega na borda. O `/test` confere arrastar um card para o fim de Tarefas com a coluna cheia.
- A coluna é só da tela. Se um dia o orquestrador precisar saber de "não pronto" como raia, a regra sai de
  `groupCardsByColumn` e vai para o contrato.

## Sinais de pronto

- Num board com 30 cards em Tarefas e 5 specs `proposed`, a coluna "Não prontas" aparece no topo com
  "5 specs", sem rolar a página.
- Aprovar uma spec pela coluna tira o card dela e põe no fim de Tarefas, e a contagem cai para 4.
- Arrastar um card de "Não prontas" para uma etapa não é possível, e o menu do card não oferece essa opção.
- No modo lista, a seção "Não prontas" aparece entre Rascunhos e Tarefas.
- Não há mais nenhuma seção "Não prontas" embaixo do board.

## Perguntas em aberto

Enviadas ao board em 2026-11-29. Cada item diz a parte do corte que depende da resposta.

1. Onde fica a coluna? **Recomendação:** entre Rascunhos e Tarefas, porque é o caminho da spec (rascunho,
   aguardando, na fila). Afeta a posição no kanban e no modo lista.
2. Coluna sem card: esconder ou mostrar vazia com uma dica? **Recomendação:** esconder, para não gastar
   largura quando o backlog está todo pronto. Afeta a regra de visibilidade e a chave de tradução nova.
3. Entra no corte a altura máxima das colunas com rolagem por dentro? **Recomendação:** sim. É o que mantém
   título e contagem de todas as colunas à vista com o board cheio, que é a queixa do pedido. Afeta o último
   item do corte e o risco de arrastar.
4. Dentro da coluna, manter os grupos por motivo ou uma lista única com o motivo em cada card?
   **Recomendação:** manter os grupos, com Entregues recolhido, porque já existem e separam o que dá para
   aprovar do que está bloqueado. Afeta o terceiro item do corte.
